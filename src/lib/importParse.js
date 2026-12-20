// ─── Spreadsheet import: parse + plan ────────────────────────────────────────
// Layout this understands (your "Shift Assignment" sheet):
//   • A row containing "Unit 1 / UNIT 2 / UNIT 3" marks the start of three side-by-side blocks.
//   • In each block: a name column, then a badge-number column right beside it.
//   • "STATION 22/23/25" cells inside a block set the home station for the rows below.
//   • Rank is the text prefix of the name cell: Captain, LT, FFIC, FF/PM, FF/EMT, FF, BC.
//   • "(1)", "(2)", "(3)" = vacancy markers. Alone on a row = an open position.
//     Next to a name = that person is a projected vacancy.
//   • Rows above the unit row (a captain, chiefs, etc.) are headquarters people.
// Font colors are NOT needed: unit comes from the column block, so a missing or odd
// color can never put someone in the wrong unit.

import { RANKS, assignDisplayNames, withRankCerts, emptyCerts, uid, isOfficerRank } from "./core.js";

const RANK_MAP = [
  [/^(battalion\s+chief|bc)$/i, "BC"],
  [/^(captain|capt)$/i, "Captain"],
  [/^(lieutenant|lt)$/i, "LT"],
  [/^ffic$/i, "FFIC"],
  [/^ff\/pm$/i, "FF/PM"],
  [/^ff\/emt$/i, "FF/EMT"],
  [/^ff$/i, "FF"],
];
const RANK_PREFIX = /^(battalion\s+chief|captain|capt|lieutenant|lt|ffic|ff\/pm|ff\/emt|ff|bc)\.?\s+(.*)$/i;
const RANK_ONLY = /^(battalion\s+chief|captain|capt|lieutenant|lt|ffic|ff\/pm|ff\/emt|ff|bc)\.?$/i;
const PARTICLES = new Set(["van", "von", "de", "di", "da", "del", "la", "le", "st", "st.", "mc", "mac"]);

function normRank(txt) {
  for (const [re, r] of RANK_MAP) if (re.test(txt.trim())) return r;
  return null;
}

function cellText(row, col) {
  const c = row.getCell(col);
  let v = c.value;
  if (v == null) return "";
  if (typeof v === "object") {
    if (v.richText) v = v.richText.map((t) => t.text).join("");
    else if (v.result != null) v = v.result;
    else if (v.text != null) v = v.text;
    else v = "";
  }
  return String(v).replace(/\s+/g, " ").trim();
}

function splitName(rest) {
  const toks = rest.split(" ").filter(Boolean);
  if (!toks.length) return { first: "", last: "" };
  if (toks.length === 1) return { first: "", last: toks[0] };
  // keep particles with the last name: "Van Dyne", "De Fluri"
  let li = toks.length - 1;
  while (li > 0 && PARTICLES.has(toks[li - 1].toLowerCase())) li--;
  return { first: toks.slice(0, li).join(" "), last: toks.slice(li).join(" ") };
}

function parseBadge(txt) {
  const m = String(txt || "").match(/\b(\d{3,5})\b/);
  return m ? m[1] : "";
}

// ws = an ExcelJS worksheet. Returns { people, vacancies, ignored, warnings }.
export function parseShiftWorksheet(ws) {
  const people = [], vacancies = [], ignored = [], warnings = [];
  const maxRow = ws.rowCount, maxCol = Math.max(ws.columnCount, 8);

  // 1) find the "Unit N" header row and the blocks
  let unitRow = 0, blocks = [];
  for (let r = 1; r <= Math.min(maxRow, 60) && !unitRow; r++) {
    const row = ws.getRow(r);
    const found = [];
    for (let c = 1; c <= maxCol; c++) {
      const m = cellText(row, c).match(/^unit\s*([123])$/i);
      if (m) found.push({ unit: m[1], nameCol: c, badgeCol: c + 1, station: null });
    }
    if (found.length >= 2) { unitRow = r; blocks = found; }
  }
  if (!unitRow) {
    warnings.push('Could not find the "Unit 1 / Unit 2 / Unit 3" header row. Nothing was imported.');
    return { people, vacancies, ignored, warnings };
  }

  // 2) rows above: headquarters people (a captain, chiefs)
  for (let r = 1; r < unitRow; r++) {
    const t = cellText(ws.getRow(r), 1);
    if (!t) continue;
    const bm = t.match(/^(.*?)\s+(\d{3,5})\s*$/);
    const body = bm ? bm[1] : t;
    const badge = bm ? bm[2] : "";
    if (/^(captain|capt)\s+/i.test(body)) {
      const rest = body.replace(/^(captain|capt)\s+/i, "");
      const { first, last } = splitName(rest);
      if (/tbd/i.test(rest)) { ignored.push(t); continue; }
      people.push({ rank: "Captain", first, last, badge, unit: null, station: "HQ", projected: false });
    } else {
      ignored.push(t); // Fire Chief, Assistant Chiefs, admin BC TBD: out of scope
    }
  }

  // 3) rows below: the three blocks
  for (let r = unitRow + 1; r <= maxRow; r++) {
    const row = ws.getRow(r);
    for (const b of blocks) {
      const txt = cellText(row, b.nameCol);
      if (!txt) continue;
      const sm = txt.match(/^station\s*(\d+)/i);
      if (sm) { b.station = sm[1]; continue; }
      let rank = null, rest = "";
      const pm = txt.match(RANK_PREFIX);
      if (pm) { rank = normRank(pm[1]); rest = pm[2]; }
      else if (RANK_ONLY.test(txt)) { rank = normRank(txt); rest = ""; }
      else { warnings.push(`Row ${r}: could not read "${txt}" (no rank prefix). Skipped.`); continue; }

      const marker = (rest.match(/\((\d+)\)/) || [])[1] || null;
      rest = rest.replace(/\(\d+\)/g, "").replace(/\s+/g, " ").trim();
      const badge = parseBadge(cellText(row, b.badgeCol));
      const station = rank === "BC" ? "BC" : b.station;

      if (!rest) {
        vacancies.push({ id: uid(), unit: b.unit, station: station || "", rank, marker: marker || "" });
        continue;
      }
      const { first, last } = splitName(rest);
      people.push({ rank, first, last, badge, unit: b.unit, station: station || "", projected: !!marker, marker });
    }
  }

  // 4) duplicate badge numbers: the first one keeps it, later ones are blanked and reported
  const seen = new Map();
  for (const p of people) {
    if (!p.badge) continue;
    if (seen.has(p.badge)) {
      const o = seen.get(p.badge);
      warnings.push(`Badge ${p.badge} is listed for both ${o.last} and ${p.last}. Kept it on ${o.last}; ${p.last}'s badge was left blank. Fix it on the Roster tab.`);
      p.badge = ""; p.badgeConflict = true;
    } else seen.set(p.badge, p);
  }
  return { people, vacancies, ignored, warnings };
}

export async function parseShiftFile(arrayBuffer) {
  const { default: ExcelJS } = await import("exceljs");
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(arrayBuffer);
  const ws = wb.worksheets[0];
  if (!ws) return { people: [], vacancies: [], ignored: [], warnings: ["The workbook has no sheets."], sheetName: "" };
  const out = parseShiftWorksheet(ws);
  out.sheetName = ws.name;
  return out;
}

// ─── Matching + planning ─────────────────────────────────────────────────────
const norm = (s) => String(s || "").toLowerCase().replace(/[^a-z]/g, "");

function dist1(a, b) { // true when two names differ by at most one letter (typo / spelling variant)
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
  if (a === b || (a.length === 1 && b[0] === a) || (b.length === 1 && a[0] === b)) return true;
  return a.length >= 3 && b.length >= 3 && a.slice(0, 3) === b.slice(0, 3); // nicknames: Andy/Andrew, Tim/Timothy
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

// mode: "replace" | "merge" | "add"
//   replace = the sheet IS the roster (matched people keep certs/absence; others are dropped)
//   merge   = update matched people, add new ones, keep everyone not on the sheet
//   add     = only add people who are not already on the roster; touch nobody else
export function planImport(existing, parsed, rules) {
  const taken = new Set();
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
  });
  const missing = existing.filter((e) => !taken.has(e.id));
  const changes = matched.map(({ old, p, fuzzy }) => {
    const diff = [];
    if (fuzzy || norm(old.last) !== norm(p.last) || old.last !== p.last && fuzzy) diff.push(`name spelled ${old.last} → ${p.last}`);
    if ((old.unit || null) !== (p.unit || null)) diff.push(`unit ${old.unit || "none"} → ${p.unit || "none"}`);
    if ((old.station || "") !== (p.station || "")) diff.push(`station ${old.station || "none"} → ${p.station || "none"}`);
    if (old.rank !== p.rank) diff.push(`rank ${old.rank || "none"} → ${p.rank}`);
    if (p.badge && old.badge !== p.badge) diff.push(`badge ${old.badge || "none"} → ${p.badge}`);
    return { old, p, diff };
  });
  return { matched, added, missing, changes };
}

// Build the new roster. `addedCerts[i]` / `addedSec[i]` / `addedInclude[i]` come from the preview form.
// `removeMissing` = ids chosen for removal (replace mode only).
export function applyImport(existing, parsed, plan, mode, opts, rules) {
  const { addedInclude = {}, addedCerts = {}, addedSec = {}, addedFirst = {}, removeMissing = new Set() } = opts;
  const byId = new Map(existing.map((e) => [e.id, e]));
  if (mode !== "add") {
    plan.matched.forEach(({ old, p }) => {
      const upd = withRankCerts({
        ...old,
        rank: p.rank, unit: p.unit || null, station: p.station || "",
        badge: p.badge || old.badge || "",
        last: p.last || old.last, first: old.first || p.first, // the sheet is the authority on spelling
        projected: p.projected,
      }, rules);
      byId.set(old.id, upd);
    });
  }
  plan.added.forEach((a, i) => {
    if (addedInclude[i] === false) return;
    const p = a.p;
    const emp = withRankCerts({
      id: uid(), name: "", last: p.last, first: addedFirst[i] ?? p.first, rank: p.rank, badge: p.badge || "",
      unit: p.unit || null, station: p.station || "", projected: p.projected,
      certs: { ...emptyCerts(), ...(addedCerts[i] || a.certs) }, secondaryFFIC: !!addedSec[i], absence: null,
    }, rules);
    byId.set(emp.id, emp);
  });
  if (mode === "replace") plan.missing.forEach((m) => { if (removeMissing.has(m.id)) byId.delete(m.id); });
  const roster = assignDisplayNames([...byId.values()]);
  roster.sort((a, b) => a.name.localeCompare(b.name));
  return roster;
}

export { RANKS, isOfficerRank };
