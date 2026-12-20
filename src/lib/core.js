// ─── CORE: definitions, rules, helpers, storage ──────────────────────────────
// Everything that is "a rule" lives in RULES so the Under the Hood tab can edit it.

export const CERT_DEFS = [
  { key: "officer",   label: "Officer",   color: "#B3261E" },
  { key: "operator",  label: "Operator",  color: "#1D4ED8" },
  { key: "tillerman", label: "Tillerman", color: "#2E7D32" },
  { key: "paramedic", label: "Paramedic", color: "#7C3AED" },
  { key: "emt",       label: "EMT",       color: "#B45309" },
];

export const UNIT_DEFS = [
  { key: "1", label: "Unit 1", color: "#2E7D32", bg: "#E8F3E8", border: "#9CC79F", text: "#1B5E20" },
  { key: "2", label: "Unit 2", color: "#1D4ED8", bg: "#E8EEFB", border: "#A3B8EE", text: "#1E3A8A" },
  { key: "3", label: "Unit 3", color: "#B3261E", bg: "#FBE9E7", border: "#E3A8A2", text: "#8C1D18" },
];

export const DEFAULT_ABSENCES = [
  { key: "vacation", label: "Vacation",        color: "#0E7490", icon: "🌴" },
  { key: "edo",      label: "EDO",             color: "#6D28D9", icon: "📅" },
  { key: "sick",     label: "Sick",            color: "#B3261E", icon: "🤒" },
  { key: "edu",      label: "EDU",             color: "#B45309", icon: "📚" },
  { key: "ltl",      label: "Long Term Leave", color: "#475569", icon: "🏥" },
];

// Ranks, highest first. "BC" is the top rank that matters for staffing.
export const RANKS = ["BC", "Captain", "LT", "FFIC", "FF/PM", "FF/EMT", "FF"];
export const rankPower = (r) => { const i = RANKS.indexOf(r); return i < 0 ? 0 : RANKS.length - i; };
export const isOfficerRank = (r) => ["BC", "Captain", "LT", "FFIC"].includes(r);

// ─── RULES (editable under the hood) ─────────────────────────────────────────
export const DEFAULT_RULES = {
  // Which certs a rank implies. Union only: it adds certs, never removes manual ones.
  rankCerts: {
    "BC":     ["officer", "paramedic"],
    "Captain":["officer", "paramedic"],
    "LT":     ["officer", "paramedic"],
    "FFIC":   ["officer", "paramedic"],
    "FF/PM":  ["paramedic"],
    "FF/EMT": ["emt"],
    "FF":     [],
  },
  pmSatisfiesEmt: true,             // a paramedic can fill an EMT position
  secondaryFFICSatisfiesOfficer: true, // flagged secondary FFICs can fill Officer/FFIC positions
  autoFill: {
    officersFillOtherSlots: true,   // let officers take non-officer seats if that is the only way to staff
  },
  print: { logo: true, unassigned: true, notes: true, certStrip: true },
  appTitle: "HHFD Daily Staffing",
};

// Mutable module-level copies. The app calls setRules / setAbsences when the user
// edits them, and the AppShell re-renders. (Plain-language: these are the "live
// settings" every part of the app reads from.)
export let RULES = DEFAULT_RULES;
export function setRules(r) { RULES = r; }
export let ABSENCE_DEFS = DEFAULT_ABSENCES;
export function setAbsences(a) { ABSENCE_DEFS = a; }

export const unitDef    = (k) => UNIT_DEFS.find((u) => u.key === k) || null;
export const absenceDef = (k) => ABSENCE_DEFS.find((a) => a.key === k) || null;
export const certDef    = (k) => CERT_DEFS.find((c) => c.key === k) || null;

export const emptyCerts = () => ({ officer: false, operator: false, tillerman: false, paramedic: false, emt: false });

// Does this person qualify for a position that requires `requiredCert`?
export function meetsReq(emp, requiredCert) {
  if (!requiredCert) return true;
  if (emp.certs && emp.certs[requiredCert]) return true;
  if (requiredCert === "emt" && RULES.pmSatisfiesEmt && emp.certs?.paramedic) return true;
  if (requiredCert === "officer" && RULES.secondaryFFICSatisfiesOfficer && emp.secondaryFFIC) return true;
  return false;
}

// Add the certs a rank implies. Never removes anything.
export function withRankCerts(emp, rules = RULES) {
  const add = rules.rankCerts?.[emp.rank] || [];
  const certs = { ...emptyCerts(), ...(emp.certs || {}) };
  add.forEach((k) => { certs[k] = true; });
  return { ...emp, certs };
}

// ─── DEFAULT APPARATUS ───────────────────────────────────────────────────────
// `code` = the station number people's home station is matched against.
// unit.backup      = never auto-fills; people may also be assigned elsewhere
// unit.autoFill    = false skips the unit during Auto-fill
// unit.onlyRanks   = only these ranks may be auto-filled here (Battalion = BC)
export const DEFAULT_STATIONS = [
  { id: "s22", code: "22", label: "Station 22", color: "#B3261E", units: [
    { id: "u_bat22", label: "Battalion 22", minSlots: 1, onlyRanks: ["BC"], slots: [{ id: "sl_b22", label: "Battalion Chief", requiredCert: "officer" }] },
    { id: "u_m22",   label: "Medic 22",     minSlots: 2, slots: [{ id: "sl_m22a", label: "Medic A (Paramedic)", requiredCert: "paramedic" }, { id: "sl_m22b", label: "Medic B (EMT)", requiredCert: "emt" }] },
    { id: "u_e22",   label: "Engine 22",    minSlots: 3, slots: [{ id: "sl_e22o", label: "Officer/FFIC", requiredCert: "officer" }, { id: "sl_e22p", label: "Operator", requiredCert: "operator" }, { id: "sl_e22f", label: "Firefighter", requiredCert: null }] },
    { id: "u_sq22",  label: "Squad 22",     minSlots: 2, slots: [{ id: "sl_s22a", label: "Paramedic A", requiredCert: "paramedic" }, { id: "sl_s22b", label: "Paramedic B", requiredCert: "paramedic" }] },
    { id: "u_m24",   label: "Medic 24 (Backup)", minSlots: 0, backup: true, autoFill: false, slots: [{ id: "sl_m24a", label: "Medic A (Paramedic)", requiredCert: "paramedic" }, { id: "sl_m24b", label: "Medic B (EMT)", requiredCert: "emt" }] },
  ] },
  { id: "s23", code: "23", label: "Station 23", color: "#1D4ED8", units: [
    { id: "u_m23",   label: "Medic 23",  minSlots: 2, slots: [{ id: "sl_m23a", label: "Medic A (Paramedic)", requiredCert: "paramedic" }, { id: "sl_m23b", label: "Medic B (EMT)", requiredCert: "emt" }] },
    { id: "u_lad23", label: "Ladder 23", minSlots: 3, slots: [{ id: "sl_l23o", label: "Officer/FFIC", requiredCert: "officer" }, { id: "sl_l23t", label: "Tillerman", requiredCert: "tillerman" }, { id: "sl_l23f", label: "Firefighter", requiredCert: null }] },
  ] },
  { id: "s25", code: "25", label: "Station 25", color: "#2F6F63", units: [
    { id: "u_m25", label: "Medic 25",  minSlots: 2, slots: [{ id: "sl_m25a", label: "Medic A (Paramedic)", requiredCert: "paramedic" }, { id: "sl_m25b", label: "Medic B (EMT)", requiredCert: "emt" }] },
    { id: "u_e25", label: "Engine 25", minSlots: 3, slots: [{ id: "sl_e25o", label: "Officer/FFIC", requiredCert: "officer" }, { id: "sl_e25p", label: "Operator", requiredCert: "operator" }, { id: "sl_e25f", label: "Firefighter", requiredCert: null }] },
  ] },
];

export const DEFAULT_THRESHOLDS = { min: 16, max: 20 };
export const DEFAULT_DUTIES = [];
export const DEFAULT_WEEKLY_DUTIES = { sun: "", mon: "", tue: "", wed: "", thu: "", fri: "", sat: "" };
export const emptyDay = () => ({ onDuty: [], assignments: {}, notes: "" });

// ─── STORAGE ─────────────────────────────────────────────────────────────────
// Everything is saved in this device's browser storage (localStorage).
// `save` now REPORTS failure instead of swallowing it (v2 hid quota errors).
let _saveErrorHandler = null;
export function onSaveError(fn) { _saveErrorHandler = fn; }
export function load(key, fallback) {
  try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; } catch { return fallback; }
}
export function save(key, val) {
  try { localStorage.setItem(key, JSON.stringify(val)); return true; }
  catch (e) { if (_saveErrorHandler) _saveErrorHandler(e); return false; }
}

// ─── UTILS ───────────────────────────────────────────────────────────────────
let _c = Date.now();
export function uid() { return "u" + (++_c).toString(36); }
export function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
export function daysBetween(a, b) {
  const da = new Date(a + "T12:00:00"), db = new Date(b + "T12:00:00");
  return Math.round((db - da) / (1000 * 60 * 60 * 24));
}
// 24/24/24: unit rotates every calendar day. `anchor` = { date, unit } says who worked on `date`.
// No anchor => null (the app asks the user to calibrate instead of guessing).
export function getShiftUnit(anchor, targetDate) {
  if (!anchor || !anchor.date || !anchor.unit) return null;
  const order = ["1", "2", "3"];
  const ai = order.indexOf(anchor.unit);
  if (ai < 0) return null;
  const diff = daysBetween(anchor.date, targetDate);
  if (Number.isNaN(diff)) return null;
  return order[(((ai + diff) % 3) + 3) % 3];
}
export function getMonthShifts(year, month, anchor) {
  const days = [];
  const n = new Date(year, month + 1, 0).getDate();
  for (let d = 1; d <= n; d++) {
    const ds = `${year}-${String(month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    days.push({ date: ds, day: d, unit: getShiftUnit(anchor, ds), isToday: ds === todayStr() });
  }
  return days;
}
export function fmtDateLong(s) {
  if (!s) return "";
  return new Date(s + "T12:00:00").toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" });
}
export function fmtDateShort(s) {
  if (!s) return "";
  return new Date(s + "T12:00:00").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
}
export function escapeHtml(s) {
  return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

// Map slotId -> { backup, unitId } so the board knows which seats allow double-booking.
export function buildSlotMeta(stations) {
  const m = {};
  stations.forEach((st) => st.units.forEach((u) => u.slots.forEach((sl) => {
    m[sl.id] = { backup: !!u.backup, unitId: u.id };
  })));
  return m;
}

// Display names: "Last" normally, "X Last" when two people share a last name.
export function displayName(p, all) {
  const same = all.filter((o) => o !== p && o.last && o.last.toLowerCase() === (p.last || "").toLowerCase());
  if (!same.length) return p.last;
  if (p.first) return `${p.first[0].toUpperCase()} ${p.last}`;
  return p.badge ? `${p.last} ${p.badge}` : p.last;
}
export function assignDisplayNames(list) {
  return list.map((p) => ({ ...p, name: displayName(p, list) }));
}
export const sortRoster = (r) => [...r].sort((a, b) => a.name.localeCompare(b.name));
