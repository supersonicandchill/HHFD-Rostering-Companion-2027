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
// Seats that no longer exist on the apparatus (it was edited) are ignored. Backup units (Medic 24) are never filled.
// Stations are read in their on-screen order, so if one person is listed twice the earlier seat wins.
export function rotationAssignFor(doc, date, stations) {
  const out = {}, dup = [];
  const seen = new Set();
  (stations || []).forEach((st) => st.units.forEach((u) => {
    if (u.backup) return;
    u.slots.forEach((sl) => {
      const empId = getEntry(doc, st.id, date, sl.id);
      if (!empId) return;
      if (seen.has(empId)) { dup.push({ slotId: sl.id, empId }); return; }
      seen.add(empId); out[sl.id] = empId;
    });
  }));
  return { assign: out, duplicates: dup };
}

// People listed in more than one seat on one date (for the warning on the entry screen).
export function duplicatesOnDate(doc, date, stations) {
  const count = {};
  (stations || []).forEach((st) => st.units.forEach((u) => { if (!u.backup) u.slots.forEach((sl) => { const e = getEntry(doc, st.id, date, sl.id); if (e) count[e] = (count[e] || 0) + 1; }); }));
  return new Set(Object.keys(count).filter((k) => count[k] > 1));
}

// Seat the rotation entries onto a day board. PURE: returns a new dayState and a report.
//  * Every entered seat is filled, even if the person is absent or lacks the cert.
//    Those seats are reported in `flags` so the screen can show a warning. Nothing is blocked.
//  * Absent people are NOT added to the on-duty list (they are not working), so the on-duty count stays honest.
//  * A person already sitting in a different seat is moved to the rotation seat.
//  * Seats the rotation says nothing about, notes and everyone else are left exactly as they were.
export function applyRotation(dayState, assign, roster, stations) {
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
    Object.keys(assignments).forEach((sid) => { if (assignments[sid] === empId && sid !== slotId && !meta[sid]?.backup && !(sid in assign)) assignments[sid] = null; });
    if (assignments[slotId] && assignments[slotId] !== empId) replaced++;
    assignments[slotId] = empId; filled++;
    if (emp.absence) flags.push({ kind: "absent", slotId, seat: lab.text, name: emp.name, why: absenceDef(emp.absence)?.label || emp.absence });
    else if (!onDuty.includes(empId)) onDuty.push(empId);
    if (lab.cert && !meetsReq(emp, lab.cert)) flags.push({ kind: "lacks", slotId, seat: lab.text, name: emp.name, why: certDef(lab.cert)?.label || lab.cert });
  });
  return { next: { ...dayState, onDuty, assignments }, flags, filled, replaced };
}

// Would applying this change a seat that is already filled by someone else?
export function wouldReplace(dayState, assign) {
  return Object.entries(assign).filter(([sid, eid]) => dayState.assignments?.[sid] && dayState.assignments[sid] !== eid).length;
}

