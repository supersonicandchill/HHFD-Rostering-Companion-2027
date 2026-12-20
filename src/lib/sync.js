import { mergeRotations } from "./rotation.js";
// ─── SHARED DATA SYNC ───────────────────────────────────────────────────────────
// Plain-language summary:
//  * The app still saves everything on the device first. Sync is an extra copy in a shared database.
//  * Every saved item (roster, rotations, each unit's board ...) has a revision number on the server.
//  * A device only sends a change if it started from the newest revision. If someone else saved first,
//    their version wins and this device is told ("conflict"), so nothing is silently overwritten.
//    The rotation is the exception: it is merged seat by seat, so two stations editing at once keep both edits.
//  * View passcode = this device only reads. Edit passcode = reads and writes.
//  * If the network is down, changes are kept on the device and sent when it comes back.
// The database side is docs/shared-setup.sql (two locked functions: hhfd_pull and hhfd_push).
const P = "hhfd_v3_";
export const SYNC_KEYS = ["roster", "vacancies", "stations", "thresholds", "duties", "weekly", "anchor", "rules", "absences", "rotations",
  ...["1", "2", "3"].flatMap((u) => [`today_u${u}`, `planner_u${u}`])];
const CFG = "hhfd_sync_cfg", REVS = "hhfd_sync_revs", DIRTY = "hhfd_sync_dirty", ROLE = "hhfd_sync_role", DEV = "hhfd_sync_device";
const BASE = "hhfd_sync_base_rotations"; // the last rotation copy this device agreed on with the server (needed to merge)
const POLL_MS = 20000, DEBOUNCE_MS = 700, RETRY_MS = 15000, TIMEOUT_MS = 12000;

const rd = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } };
const wr = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
const shortKey = (full) => (full && full.startsWith(P) ? full.slice(P.length) : null);

let status = { state: "off", role: null, lastSync: null, error: "", pending: 0 };
const subs = new Set();
const dataSubs = new Set();
let timer = null, retryTimer = null, started = false, busy = false;
const debounces = {};

export const getConfig = () => rd(CFG, null);
export const getStatus = () => status;
export function subscribe(fn) { subs.add(fn); return () => subs.delete(fn); }
export function onRemoteData(fn) { dataSubs.add(fn); return () => dataSubs.delete(fn); }
function setStatus(p) { status = { ...status, ...p, pending: (rd(DIRTY, []) || []).length }; subs.forEach((f) => f(status)); }
const deviceName = () => { let d = rd(DEV, null); if (!d) { d = "dev-" + Math.random().toString(36).slice(2, 7); wr(DEV, d); } return d; };

export const cleanUrl = (u) => String(u || "").trim().replace(/\/+$/, "").replace(/\/rest\/v1$/, "");
export function validateConfig(c) {
  if (!c || !/^(https:\/\/[A-Za-z0-9.-]+|http:\/\/(localhost|127\.0\.0\.1)(:\d+)?)$/.test(cleanUrl(c.url))) return "The project URL should look like https://abcd1234.supabase.co";
  if (!c.key || String(c.key).trim().length < 20) return "The public (publishable) key is missing or too short.";
  if (/secret|service_role/i.test(String(c.key))) return "That looks like a SECRET key. Never put it in the app. Use the publishable key.";
  if (!c.code || String(c.code).length < 8) return "The passcode is too short.";
  return "";
}

async function rpc(cfg, fn, body) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  const key = String(cfg.key).trim();
  const headers = { "Content-Type": "application/json", apikey: key };
  if (key.startsWith("eyJ")) headers.Authorization = "Bearer " + key; // old-style (JWT) keys also want this header
  try {
    const r = await fetch(`${cleanUrl(cfg.url)}/rest/v1/rpc/${fn}`, { method: "POST", headers, body: JSON.stringify(body), signal: ctl.signal });
    if (!r.ok) { let m = ""; try { m = (await r.json()).message || ""; } catch { /* ignore */ } throw Object.assign(new Error(m || `Server answered ${r.status}`), { http: r.status }); }
    return await r.json();
  } finally { clearTimeout(t); }
}

// ── connect (probe only: nothing on this device or the server changes yet)
export async function probe(cfg) {
  const bad = validateConfig(cfg); if (bad) throw new Error(bad);
  let r;
  try { r = await rpc(cfg, "hhfd_pull", { p_code: cfg.code, p_known: {} }); }
  catch (e) { throw new Error(e.name === "AbortError" ? "No answer from the server (timed out). Check the URL and your connection." : e.http === 404 ? "The setup script has not been run on this project (functions not found)." : e.message || "Could not reach the server."); }
  if (!r.ok) throw new Error(r.error === "bad_code" ? "That passcode was not accepted." : "The server refused the request: " + r.error);
  return { role: r.role, rows: r.rows, keys: r.keys };
}

// ── start/stop the background sync
export function enable(cfg, role) {
  wr(CFG, { url: cleanUrl(cfg.url), key: String(cfg.key).trim(), code: cfg.code }); wr(ROLE, role);
  setStatus({ state: "connecting", role, error: "" }); start(true);
}
export function disable() {
  stop(); try { [CFG, REVS, DIRTY, ROLE].forEach((k) => localStorage.removeItem(k)); } catch { /* ignore */ }
  setStatus({ state: "off", role: null, lastSync: null, error: "" });
}
function stop() { started = false; clearInterval(timer); clearTimeout(retryTimer); Object.values(debounces).forEach(clearTimeout); }
export function start(force) {
  const cfg = getConfig(); if (!cfg) { setStatus({ state: "off" }); return; }
  if (started && !force) return;
  started = true; clearInterval(timer);
  if (!status.role) status = { ...status, role: rd(ROLE, null) };
  setStatus({ state: status.state === "off" ? "connecting" : status.state });
  pullNow(); flushAll();
  timer = setInterval(() => { if (document.visibilityState === "visible") { pullNow(); flushAll(); } }, POLL_MS);
}
if (typeof window !== "undefined") {
  window.addEventListener("online", () => { if (started) { pullNow(); flushAll(); } });
  document.addEventListener("visibilitychange", () => { if (started && document.visibilityState === "visible") { pullNow(); flushAll(); } });
}

// ── pull (server -> this device)
export async function pullNow() {
  const cfg = getConfig(); if (!cfg || busy) return;
  busy = true;
  try {
    const role = status.role || rd(ROLE, null);
    const known = role === "view" && !status.lastSync ? {} : rd(REVS, {}); // a view-only device mirrors the server from scratch on first pull
    const r = await rpc(cfg, "hhfd_pull", { p_code: cfg.code, p_known: known });
    if (!r.ok) { setStatus({ state: "error", error: r.error === "bad_code" ? "The passcode no longer works. It may have been changed." : r.error }); clearInterval(timer); started = false; return; }
    wr(ROLE, r.role);
    if (r.role !== "edit") wr(DIRTY, []);                       // a view-only device never sends anything
    const dirty = new Set(rd(DIRTY, [])); const revs = rd(REVS, {}); const changed = [];
    for (const row of r.rows) {
      if (!SYNC_KEYS.includes(row.k)) continue;
      if (dirty.has(row.k) && r.role === "edit") continue;       // my own unsent change: the push will sort it out
      wr(P + row.k, row.v); revs[row.k] = row.rev; changed.push(row.k); if (row.k === "rotations") wr(BASE, row.v);
    }
    wr(REVS, revs);
    setStatus({ state: "live", role: r.role, lastSync: Date.now(), error: "" });
    if (changed.length) dataSubs.forEach((f) => f(changed));
  } catch (e) {
    setStatus({ state: "offline", error: e.name === "AbortError" ? "No answer from the server" : e.message });
  } finally { busy = false; }
}

// ── push (this device -> server). Called after every local save.
export function pushKey(fullKey) {
  const k = shortKey(fullKey);
  if (!k || !SYNC_KEYS.includes(k) || !getConfig()) return;
  if ((status.role || rd(ROLE, null)) !== "edit") return;
  markDirty([k]);
  clearTimeout(debounces[k]); debounces[k] = setTimeout(() => flush(k), DEBOUNCE_MS);
}
export function markDirty(keys) {
  if (!getConfig()) return;
  const d = new Set(rd(DIRTY, [])); keys.forEach((k) => SYNC_KEYS.includes(k) && d.add(k)); wr(DIRTY, [...d]); setStatus({});
}
async function flushAll() { for (const k of rd(DIRTY, [])) await flush(k); }
async function flush(k, depth = 0) {
  const cfg = getConfig(); if (!cfg || (status.role || rd(ROLE, null)) !== "edit") return;
  const raw = localStorage.getItem(P + k); if (raw == null) { clearDirty(k); return; }
  try {
    const revs = rd(REVS, {});
    const r = await rpc(cfg, "hhfd_push", { p_code: cfg.code, p_k: k, p_v: JSON.parse(raw), p_base: revs[k] || 0, p_who: deviceName() });
    if (r.ok) { revs[k] = r.rev; wr(REVS, revs); if (k === "rotations") wr(BASE, JSON.parse(raw)); clearDirty(k); setStatus({ state: "live", lastSync: Date.now(), error: "" }); return; }
    if (r.error === "conflict" && k === "rotations" && depth < 3) {   // the rotation merges cell by cell, so nobody's edit is lost
      const m = mergeRotations(rd(BASE, null), JSON.parse(raw), r.v);
      wr(P + k, m.doc); revs[k] = r.rev; wr(REVS, revs); wr(BASE, r.v);
      dataSubs.forEach((f) => f([k], m.collided ? { conflict: true, merged: true } : { merged: true }));
      return flush(k, depth + 1);
    }
    if (r.error === "conflict") {            // someone saved first: their version wins, and we say so
      wr(P + k, r.v); revs[k] = r.rev; wr(REVS, revs); clearDirty(k);
      setStatus({ state: "live", error: "" }); dataSubs.forEach((f) => f([k], { conflict: true })); return;
    }
    clearDirty(k); setStatus({ state: "error", error: r.error === "view_only" ? "This passcode is view-only." : "Not saved to the shared copy: " + r.error });
  } catch (e) {
    setStatus({ state: "offline", error: e.message });
    clearTimeout(retryTimer); retryTimer = setTimeout(flushAll, RETRY_MS);
  }
}
function clearDirty(k) { wr(DIRTY, rd(DIRTY, []).filter((x) => x !== k)); setStatus({}); }

// ── first-time choices (always explicit; never automatic)
export function adoptRemote(probeResult, role) {            // "Load shared data onto this device"
  const revs = {}; probeResult.rows.forEach((row) => { if (SYNC_KEYS.includes(row.k)) { wr(P + row.k, row.v); revs[row.k] = row.rev; if (row.k === "rotations") wr(BASE, row.v); } });
  wr(REVS, revs); wr(DIRTY, []);
  const onServer = new Set(probeResult.rows.map((r) => r.k));
  const localOnly = SYNC_KEYS.filter((k) => !onServer.has(k) && localStorage.getItem(P + k) != null);
  return { revs, localOnly: role === "edit" ? localOnly : [] };
}
export async function uploadLocal(cfg, probeResult) {       // "Replace shared data with this device's data" (edit passcode only)
  const revs = {}; probeResult.rows.forEach((r) => { revs[r.k] = r.rev; });
  const failed = [];
  for (const k of SYNC_KEYS) {
    const raw = localStorage.getItem(P + k); if (raw == null) continue;
    const r = await rpc(cfg, "hhfd_push", { p_code: cfg.code, p_k: k, p_v: JSON.parse(raw), p_base: revs[k] || 0, p_who: deviceName() });
    if (r.ok) { revs[k] = r.rev; if (k === "rotations") wr(BASE, JSON.parse(raw)); } else failed.push(k + ": " + r.error);
  }
  wr(REVS, revs); wr(DIRTY, []);
  return failed;
}

// ── share link: the whole setup in one link (it contains the passcode, so share it like a key)
const b64 = (s) => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64 = (s) => decodeURIComponent(escape(atob(s.replace(/-/g, "+").replace(/_/g, "/"))));
export function makeJoinLink(cfg) {
  return `${location.origin}${location.pathname}#join=${b64(JSON.stringify({ u: cleanUrl(cfg.url), k: String(cfg.key).trim(), c: cfg.code }))}`;
}
export function readJoinLink() {
  const m = /[#&]join=([A-Za-z0-9_-]+)/.exec(location.hash || ""); if (!m) return null;
  try { history.replaceState(null, "", location.pathname + location.search); } catch { /* ignore */ }
  try { const o = JSON.parse(unb64(m[1])); return { url: o.u, key: o.k, code: o.c }; } catch { return null; }
}
