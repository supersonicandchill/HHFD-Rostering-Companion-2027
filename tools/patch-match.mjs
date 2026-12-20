import { patcher } from "./patchlib.mjs";
const p = patcher("src/lib/importParse.js");
p.regex(/\/\/ Find the existing roster member a parsed person corresponds to \(or null\)\.[\s\S]*?\n\}\n\n\/\/ mode:/, `function dist1(a, b) { // true when two names differ by at most one letter (typo / spelling variant)
  a = norm(a); b = norm(b);
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1 || a.length < 4) return false;
  let i = 0; while (i < a.length && i < b.length && a[i] === b[i]) i++;
  if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1);
  return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
}
// Two first names are compatible unless both are known and clearly different (initials count).
function firstOK(pf, ef) {
  if (!pf || !ef) return true;
  const a = norm(pf), b = norm(ef);
  return a === b || (a.length === 1 && b[0] === a) || (b.length === 1 && a[0] === b);
}

// Pass 1 = only clear-cut matches (badge, or a single same-last-name person whose first name fits).
// Pass 2 = whoever is left: the one remaining same-last-name person, or a spelling variant.
function findMatch(p, existing, taken, relaxed) {
  const free = existing.filter((e) => !taken.has(e.id));
  if (p.badge) {
    const b = free.filter((e) => e.badge && e.badge === p.badge);
    if (b.length === 1) return { e: b[0] };
  }
  let c = free.filter((e) => norm(e.last) === norm(p.last) && firstOK(p.first, e.first));
  if (c.length > 1 && p.first) {
    const f = c.filter((e) => e.first && firstOK(p.first, e.first));
    if (f.length) c = f;
  }
  if (c.length === 1 && (relaxed || p.first || free.filter((e) => norm(e.last) === norm(p.last)).length === 1)) return { e: c[0] };
  if (!relaxed) return null;
  if (c.length > 1) { const su = c.filter((e) => e.unit === p.unit); if (su.length === 1) return { e: su[0] }; return null; }
  const fz = free.filter((e) => dist1(e.last, p.last) && norm(e.last) !== norm(p.last) && firstOK(p.first, e.first));
  if (fz.length === 1) return { e: fz[0], fuzzy: true };
  return null;
}

// mode:`);
p.rep(`  const taken = new Set();
  const matched = [], added = [];
  for (const p of parsed.people) {
    const m = findMatch(p, existing, taken);
    if (m) { taken.add(m.id); matched.push({ old: m, p }); }
    else added.push({ p, certs: withRankCerts({ rank: p.rank, certs: emptyCerts() }, rules).certs, secondaryFFIC: false });
  }`, `  const taken = new Set();
  const found = new Array(parsed.people.length).fill(null);
  [false, true].forEach((relaxed) => {
    parsed.people.forEach((p, i) => {
      if (found[i]) return;
      const m = findMatch(p, existing, taken, relaxed);
      if (m) { taken.add(m.e.id); found[i] = m; }
    });
  });
  const matched = [], added = [];
  parsed.people.forEach((p, i) => {
    if (found[i]) matched.push({ old: found[i].e, p, fuzzy: !!found[i].fuzzy });
    else added.push({ p, certs: withRankCerts({ rank: p.rank, certs: emptyCerts() }, rules).certs, secondaryFFIC: false });
  });`);
p.rep(`  const changes = matched.map(({ old, p }) => {
    const diff = [];`, `  const changes = matched.map(({ old, p, fuzzy }) => {
    const diff = [];
    if (fuzzy || norm(old.last) !== norm(p.last) || old.last !== p.last && fuzzy) diff.push(\`name spelled \${old.last} → \${p.last}\`);`);
p.rep(`        last: old.last || p.last, first: old.first || p.first,`, `        last: p.last || old.last, first: old.first || p.first, // the sheet is the authority on spelling`);
p.done();
