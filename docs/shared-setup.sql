-- HHFD Rostering Companion: shared data setup (run ONCE in the Supabase SQL Editor)
-- ---------------------------------------------------------------------------------
-- What this does, in plain terms:
--   * hhfd_data   = one row per saved item (roster, rotations, each unit's board ...)
--   * hhfd_codes  = your two passcodes, stored as salted hashes (never as plain text)
--   * The tables are LOCKED: the app's public key cannot read or write them directly.
--   * The app can only call two functions, hhfd_pull and hhfd_push. Each one checks the
--     passcode first. View passcode = read only. Edit passcode = read and write.
--
-- BEFORE YOU RUN IT: change the two lines marked  <<< CHANGE ME  to your own passcodes.
-- Use 12+ characters each (a short phrase is fine). The two must be different.
-- Do not commit this file with your real passcodes in it.

create table if not exists public.hhfd_codes (
  id        int primary key check (id = 1),
  salt      text not null,
  view_hash text not null,
  edit_hash text not null
);

create table if not exists public.hhfd_data (
  k          text primary key,
  v          jsonb not null,
  rev        bigint not null default 1,
  updated_at timestamptz not null default now(),
  updated_by text
);

alter table public.hhfd_codes enable row level security;   -- RLS on + no policies = nobody gets in directly
alter table public.hhfd_data  enable row level security;
revoke all on table public.hhfd_codes from public, anon, authenticated;
revoke all on table public.hhfd_data  from public, anon, authenticated;

-- ---- set the passcodes (safe to re-run later to change them) -------------------
do $$
declare s text := gen_random_uuid()::text;
begin
  insert into public.hhfd_codes (id, salt, view_hash, edit_hash) values (
    1, s,
    encode(sha256(convert_to(s || 'CHANGE-ME-VIEW-PASSCODE', 'UTF8')), 'hex'),   -- <<< CHANGE ME (view passcode)
    encode(sha256(convert_to(s || 'CHANGE-ME-EDIT-PASSCODE', 'UTF8')), 'hex')    -- <<< CHANGE ME (edit passcode)
  )
  on conflict (id) do update set salt = excluded.salt, view_hash = excluded.view_hash, edit_hash = excluded.edit_hash;
end $$;

-- ---- who is this passcode? returns 'edit', 'view' or null ----------------------
create or replace function public.hhfd_role(p_code text) returns text
language plpgsql stable security definer set search_path = '' as $$
declare h text; r text;
begin
  select case
           when encode(sha256(convert_to(c.salt || coalesce(p_code, ''), 'UTF8')), 'hex') = c.edit_hash then 'edit'
           when encode(sha256(convert_to(c.salt || coalesce(p_code, ''), 'UTF8')), 'hex') = c.view_hash then 'view'
         end into r
  from public.hhfd_codes c where c.id = 1;
  return r;
end $$;

-- ---- read: send what you already have (key -> rev); get back only what changed ---
create or replace function public.hhfd_pull(p_code text, p_known jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r text := public.hhfd_role(p_code); out jsonb;
begin
  if r is null then perform pg_sleep(1); return jsonb_build_object('ok', false, 'error', 'bad_code'); end if;  -- slows guessing
  select coalesce(jsonb_agg(jsonb_build_object('k', d.k, 'v', d.v, 'rev', d.rev, 'at', d.updated_at)), '[]'::jsonb)
    into out
  from public.hhfd_data d
  where (p_known ->> d.k) is distinct from d.rev::text;
  return jsonb_build_object('ok', true, 'role', r, 'rows', out, 'keys', (select coalesce(jsonb_agg(k), '[]'::jsonb) from public.hhfd_data));
end $$;

-- ---- write: edit passcode only; refuses if someone else saved first ------------
create or replace function public.hhfd_push(p_code text, p_k text, p_v jsonb, p_base bigint, p_who text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r text := public.hhfd_role(p_code); cur public.hhfd_data; newrev bigint;
begin
  if r is null then perform pg_sleep(1); return jsonb_build_object('ok', false, 'error', 'bad_code'); end if;
  if r <> 'edit' then return jsonb_build_object('ok', false, 'error', 'view_only'); end if;
  if p_k !~ '^(roster|vacancies|stations|thresholds|duties|weekly|anchor|rules|absences|rotations|today_u[123]|planner_u[123])$'
    then return jsonb_build_object('ok', false, 'error', 'bad_key'); end if;
  if p_v is null or octet_length(p_v::text) > 2000000
    then return jsonb_build_object('ok', false, 'error', 'too_big'); end if;

  select * into cur from public.hhfd_data where k = p_k for update;
  if not found then
    insert into public.hhfd_data (k, v, rev, updated_by) values (p_k, p_v, 1, left(p_who, 60))
    on conflict (k) do nothing;
    if found then return jsonb_build_object('ok', true, 'rev', 1); end if;
    select * into cur from public.hhfd_data where k = p_k for update;   -- someone inserted at the same instant
  end if;
  if cur.rev <> coalesce(p_base, 0) then
    return jsonb_build_object('ok', false, 'error', 'conflict', 'rev', cur.rev, 'v', cur.v);
  end if;
  newrev := cur.rev + 1;
  update public.hhfd_data set v = p_v, rev = newrev, updated_at = now(), updated_by = left(p_who, 60) where k = p_k;
  return jsonb_build_object('ok', true, 'rev', newrev);
end $$;

-- ---- lock the functions: only these two are callable by the app -----------------
revoke all on function public.hhfd_role(text)                         from public, anon, authenticated;
revoke all on function public.hhfd_pull(text, jsonb)                  from public, anon, authenticated;
revoke all on function public.hhfd_push(text, text, jsonb, bigint, text) from public, anon, authenticated;
grant execute on function public.hhfd_pull(text, jsonb)                  to anon;
grant execute on function public.hhfd_push(text, text, jsonb, bigint, text) to anon;
