// ─── ROTATION ENTRIES (Iteration 1) ──────────────────────────────────────────
// A rotation is NOT built here. People type in what their rotation already IS:
// for one station, on one date, which person sits in which seat.
//
//   doc = { v: 2, byStation: { [stationId]: { [date "YYYY-MM-DD"]: { [slotId]: empId } } } }
//
// Which unit works on a date is not stored. It is worked out from the shift calendar
// (getShiftUnit), so one entry belongs to whichever unit is on duty that day.
// Nothing here touches the day board. Only the "Fill from rotation" button does, and only when tapped.
import { buildSlotMeta, meetsReq, absenceDef, certDef, getShiftUnit } from "./core.js";

export const ROTATION_VERSION = 2;

// Float A and Float B are positions in a rotation, but they are not seats on a rig.
// On a day board they become the first and second names in the Float Bullpen (on duty, unseated, priority order).
export const FLOAT_SLOTS = [
  { id: "float_a", label: "Float A", requiredCert: null },
  { id: "float_b", label: "Float B", requiredCert: null },
];
export const emptyRotations = () => ({ v: ROTATION_VERSION, byStation: {} });
export const isRotationDoc = (d) => !!d && !Array.isArray(d) && d.v === ROTATION_VERSION && !!d.byStation && typeof d.byStation === "object";

// Turn whatever is stored into { doc, legacy }.
// The old Rotations tab stored an ARRAY of scheduler-style rotations. Those cannot be converted
// into name-by-date entries, so they are handed back as `legacy` to be kept as a copy, never deleted.
export function normalizeRotations(raw) {
  if (isRotationDoc(raw)) return { doc: raw, legacy: null };
  if (Array.isArray(raw) && raw.length) return { doc: emptyRotations(), legacy: raw };
  return { doc: emptyRotations(), legacy: null };
}

export const getEntry = (doc, stationId, date, slotId) => doc?.byStation?.[stationId]?.[date]?.[slotId] || null;

// Returns a NEW doc (never edits the old one). empId null/"" clears the seat. Empty dates and stations are removed.
export function setEntry(doc, stationId, date, slotId, empId) {
  const byStation = { ...(doc.byStation || {}) };
  const dates = { ...(byStation[stationId] || {}) };
  const seats = { ...(dates[date] || {}) };
  if (empId) seats[slotId] = empId; else delete seats[slotId];
  if (Object.keys(seats).length) dates[date] = seats; else delete dates[date];
  if (Object.keys(dates).length) byStation[stationId] = dates; else delete byStation[stationId];
  return { ...doc, v: ROTATION_VERSION, byStation };
}

// Remove every entry for one station (optionally only one unit's shift dates).
export function clearStation(doc, stationId, anchor, unitKey) {
  const byStation = { ...(doc.byStation || {}) };
  if (!unitKey) { delete byStation[stationId]; return { ...doc, byStation }; }
  const dates = { ...(byStation[stationId] || {}) };
  Object.keys(dates).forEach((d) => { if (getShiftUnit(anchor, d) === unitKey) delete dates[d]; });
  if (Object.keys(dates).length) byStation[stationId] = dates; else delete byStation[stationId];
  return { ...doc, byStation };
}

// The shift dates (every third day, 24/24/24) for one unit, starting on or after `from`.
export function unitShiftDates(anchor, unitKey, from, count) {
  if (!anchor || !anchor.date || !unitKey) return [];
  const add = (ds, n) => { const d = new Date(ds + "T12:00:00"); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
  let d = from, guard = 0;
  while (getShiftUnit(anchor, d) !== unitKey && guard++ < 4) d = add(d, 1);
  if (getShiftUnit(anchor, d) !== unitKey) return [];
  const out = [];
  for (let i = 0; i < count; i++) out.push(add(d, i * 3));
  return out;
}

// All seats entered for one date, across every station: { slotId: empId }.
// Seats that no longer exist on the apparatus (it was edited) are ignored.
// Stations are read in their on-screen order, so if one person is listed twice the earlier seat wins.
export function rotationAssignFor(doc, date, stations) {
  const out = {}, dup = [], floats = [];
  const seen = new Set();
  (stations || []).forEach((st) => st.units.forEach((u) => {
    u.slots.forEach((sl) => {
      const empId = getEntry(doc, st.id, date, sl.id);
      if (!empId) return;
      if (seen.has(empId)) { dup.push({ slotId: sl.id, empId }); return; }
      seen.add(empId); out[sl.id] = empId;
    });
  }));
  // Floats are read after every seat, so a person listed in a seat and as a float keeps the seat.
  (stations || []).forEach((st) => FLOAT_SLOTS.forEach((fs) => {
    const empId = getEntry(doc, st.id, date, fs.id);
    if (!empId) return;
    if (seen.has(empId)) { dup.push({ slotId: fs.id, empId }); return; }
    seen.add(empId); floats.push(empId);
  }));
  return { assign: out, duplicates: dup, floats };
}

// People listed in more than one seat on one date (for the warning on the entry screen).
export function duplicatesOnDate(doc, date, stations) {
  const count = {};
  (stations || []).forEach((st) => { st.units.forEach((u) => { u.slots.forEach((sl) => { const e = getEntry(doc, st.id, date, sl.id); if (e) count[e] = (count[e] || 0) + 1; }); }); FLOAT_SLOTS.forEach((fs) => { const e = getEntry(doc, st.id, date, fs.id); if (e) count[e] = (count[e] || 0) + 1; }); });
  return new Set(Object.keys(count).filter((k) => count[k] > 1));
}

// Seat the rotation entries onto a day board. PURE: returns a new dayState and a report.
//  * Every entered seat is filled, even if the person is absent or lacks the cert.
//    Those seats are reported in `flags` so the screen can show a warning. Nothing is blocked.
//  * Absent people are NOT added to the on-duty list (they are not working), so the on-duty count stays honest.
//  * A person already sitting in a different seat is moved to the rotation seat.
//  * Seats the rotation says nothing about, notes and everyone else are left exactly as they were.
export function applyRotation(dayState, assign, roster, stations, floatIds = []) {
  const meta = buildSlotMeta(stations);
  const slotLabel = {};
  stations.forEach((st) => st.units.forEach((u) => u.slots.forEach((sl) => { slotLabel[sl.id] = { text: `${u.label} · ${sl.label}`, cert: sl.requiredCert || null }; })));
  const assignments = { ...(dayState.assignments || {}) };
  const onDuty = [...(dayState.onDuty || [])];
  const flags = []; let filled = 0, replaced = 0;
  Object.entries(assign).forEach(([slotId, empId]) => {
    const emp = roster.find((e) => e.id === empId);
    const lab = slotLabel[slotId];
    if (!emp || !lab) { flags.push({ kind: "missing", slotId, seat: lab?.text || slotId, name: "(person no longer on the roster)" }); return; }
    Object.keys(assignments).forEach((sid) => { if (assignments[sid] === empId && sid !== slotId && !(sid in assign)) assignments[sid] = null; });
    if (assignments[slotId] && assignments[slotId] !== empId) replaced++;
    assignments[slotId] = empId; filled++;
    if (emp.absence) flags.push({ kind: "absent", slotId, seat: lab.text, name: emp.name, why: absenceDef(emp.absence)?.label || emp.absence });
    else if (!onDuty.includes(empId)) onDuty.push(empId);
    if (lab.cert && !meetsReq(emp, lab.cert)) flags.push({ kind: "lacks", slotId, seat: lab.text, name: emp.name, why: certDef(lab.cert)?.label || lab.cert });
  });
  // Floats: on duty, not seated, first in the Float Bullpen in the order the rotation gives (A then B).
  const rotFloats = [];
  floatIds.forEach((empId) => {
    const emp = roster.find((e) => e.id === empId);
    if (!emp) { flags.push({ kind: "missing", slotId: "float", seat: "Float Bullpen", name: "(person no longer on the roster)" }); return; }
    if (emp.absence) { flags.push({ kind: "absent", slotId: "float", seat: "Float Bullpen", name: emp.name, why: absenceDef(emp.absence)?.label || emp.absence }); return; }
    Object.keys(assignments).forEach((sid) => { if (assignments[sid] === empId && !(sid in assign)) assignments[sid] = null; });
    if (!onDuty.includes(empId)) onDuty.push(empId);
    rotFloats.push(empId); filled++;
  });
  const floats = rotFloats.length ? [...rotFloats, ...(dayState.floats || []).filter((x) => !rotFloats.includes(x))] : dayState.floats;
  const next = { ...dayState, onDuty, assignments };
  if (floats) next.floats = floats;
  return { next, flags, filled, replaced };
}

// Would applying this change a seat that is already filled by someone else?
export function wouldReplace(dayState, assign) {
  return Object.entries(assign).filter(([sid, eid]) => dayState.assignments?.[sid] && dayState.assignments[sid] !== eid).length;
}


// Three-way merge of the shared rotation, used when two devices saved at nearly the same time.
//   base   = the copy this device last agreed on with the server
//   local  = this device's copy (with its unsent edits)
//   server = the newest copy on the server
// Each CELL (station + date + seat) is merged on its own: a cell I changed keeps my value, a cell I did not change takes the
// server's value, and a cell BOTH of us changed takes the server's value (the earlier save wins, same rule as everywhere else).
// So someone at Station 22 and someone at Station 23 never overwrite each other.
export function mergeRotations(base, local, server) {
  const B = normalizeRotations(base).doc.byStation, L = normalizeRotations(local).doc.byStation, S = normalizeRotations(server).doc.byStation;
  const out = {}; let collided = false;
  const stations = new Set([...Object.keys(B), ...Object.keys(L), ...Object.keys(S)]);
  stations.forEach((st) => {
    const dates = new Set([...Object.keys(B[st] || {}), ...Object.keys(L[st] || {}), ...Object.keys(S[st] || {})]);
    dates.forEach((dt) => {
      const slots = new Set([...Object.keys(B[st]?.[dt] || {}), ...Object.keys(L[st]?.[dt] || {}), ...Object.keys(S[st]?.[dt] || {})]);
      slots.forEach((sl) => {
        const b = B[st]?.[dt]?.[sl] ?? null, l = L[st]?.[dt]?.[sl] ?? null, sv = S[st]?.[dt]?.[sl] ?? null;
        const v = l === b ? sv : sv === b ? l : sv;
        if (l !== b && sv !== b && l !== sv) collided = true; // we both changed this seat to different people: the server's choice wins, and the user is told
        if (v) { out[st] = out[st] || {}; out[st][dt] = out[st][dt] || {}; out[st][dt][sl] = v; }
      });
    });
  });
  return { doc: { v: 2, byStation: out }, collided };
}

// ─── ROTATING CREW GRID ──────────────────────────────────────────────────────
// rows = [{ slotId, empId }] in riding-position order. The rows hold who rides each position on SHIFT 1.
// Each following shift everyone steps down one position, and the last position wraps to the top:
//   shift k, position i  =  the person who rode position (i - k) on shift 1.
// Fixed seats (battalion, truck officer, squad) are simply not put in the grid. They are never touched.
export function gridCells(rows, dates) {
  const R = rows.length, out = [];
  if (!R) return out;
  dates.forEach((date, k) => rows.forEach((r, i) => {
    if (!r.slotId) return;
    const src = rows[(((i - k) % R) + R) % R];
    out.push({ date, slotId: r.slotId, empId: src.empId || null });
  }));
  return out;
}

// Writes the generated cells into the doc for one station. A blank position clears that cell.
// Returns { doc, changed } where changed = number of cells that already held a different person.
export function applyGrid(doc, stationId, cells) {
  let d = doc, changed = 0;
  cells.forEach((c) => {
    const cur = getEntry(d, stationId, c.date, c.slotId);
    if (cur && cur !== c.empId) changed++;
    d = setEntry(d, stationId, c.date, c.slotId, c.empId);
  });
  return { doc: d, changed };
}
