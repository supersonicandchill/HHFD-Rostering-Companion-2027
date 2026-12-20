// The Float Bullpen: people who are ON DUTY but not seated. They count toward staffing.
// All functions are pure. A "day" is { onDuty:[ids], assignments:{slotId:id|null}, notes, floats?:[ids], half?:{id:"first"|"second"} }.
//   floats = the people flagged as floats, in PRIORITY order (first = Float 1).
//   half   = people working only part of the shift. They count as 0.5.
import { meetsReq } from "./core.js";

const floatsOf = (d) => d.floats || [];
const halfOf = (d) => d.half || {};
const clearSeats = (assignments, id) => { const a = { ...assignments }; Object.keys(a).forEach((k) => { if (a[k] === id) a[k] = null; }); return a; };

// 7 -> "7", 7.5 -> "7.5"
export const fmtCount = (n) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

const splitOf = (d) => d.split || {};

// A SPLIT SEAT has two riders who together cover the 24 hours. d.split = { [slotId]: { id2: empId|null, note: "who rides when" } }.
// The seat counts as 1 in total, so each rider counts 0.5. A split only means anything while its seat has a primary rider.
// Everyone in a seat, including second riders.
export function seatedIds(d) {
  const s = new Set(Object.values(d.assignments || {}).filter(Boolean));
  Object.entries(splitOf(d)).forEach(([slot, v]) => { if ((d.assignments || {})[slot] && v && v.id2) s.add(v.id2); });
  return s;
}

// Everyone who shares a seat (primary and second rider of a split seat).
export function splitRiderIds(d) {
  const out = new Set();
  Object.entries(splitOf(d)).forEach(([slot, v]) => { const p = (d.assignments || {})[slot]; if (p && v) { out.add(p); if (v.id2) out.add(v.id2); } });
  return out;
}

// Clean up a day after any change: a split needs a seated primary; a second rider must be on duty, not the primary, and not seated alone elsewhere.
export function normalizeSplit(d) {
  const sp = splitOf(d);
  if (!Object.keys(sp).length) return d;
  const a = d.assignments || {}, on = new Set(d.onDuty || []);
  const primaries = new Set(Object.values(a).filter(Boolean));
  const next = {}, used = new Set();
  Object.entries(sp).forEach(([slot, v]) => {
    if (!a[slot] || !v) return;
    let id2 = v.id2 || null;
    if (id2 && (id2 === a[slot] || !on.has(id2) || primaries.has(id2) || used.has(id2))) id2 = null;
    if (id2) used.add(id2);
    next[slot] = { id2, note: v.note || "" };
  });
  return { ...d, split: next };
}

export function splitSeat(d, slotId) {
  if (!(d.assignments || {})[slotId]) return d;
  return { ...d, split: { ...splitOf(d), [slotId]: splitOf(d)[slotId] || { id2: null, note: "" } } };
}
// Back to one rider. The second rider stays on duty, in the bullpen.
export function unsplitSeat(d, slotId) { const sp = { ...splitOf(d) }; delete sp[slotId]; return { ...d, split: sp }; }
export function setSecondRider(d, slotId, id) {
  const a = { ...(d.assignments || {}) };
  if (!a[slotId] || a[slotId] === id) return d;
  Object.keys(a).forEach((k) => { if (a[k] === id) a[k] = null; });
  const sp = { ...splitOf(d) };
  Object.keys(sp).forEach((k) => { if (sp[k]?.id2 === id) sp[k] = { ...sp[k], id2: null }; });
  sp[slotId] = { id2: id, note: (sp[slotId] || {}).note || "" };
  const onDuty = (d.onDuty || []).includes(id) ? d.onDuty : [...(d.onDuty || []), id];
  return normalizeSplit({ ...d, onDuty, assignments: a, split: sp });
}
export function clearSecondRider(d, slotId) { const v = splitOf(d)[slotId]; return v ? { ...d, split: { ...splitOf(d), [slotId]: { ...v, id2: null } } } : d; }
export function setSplitNote(d, slotId, note) { const v = splitOf(d)[slotId]; return v ? { ...d, split: { ...splitOf(d), [slotId]: { ...v, note } } } : d; }

// On-duty count: seated people + the bullpen. A half-shift person counts 0.5.
export function dutyCount(d, roster) {
  const on = new Set(d.onDuty || []), half = halfOf(d), shared = splitRiderIds(normalizeSplit(d));
  return roster.reduce((n, e) => n + (on.has(e.id) ? (half[e.id] || shared.has(e.id) ? 0.5 : 1) : 0), 0);
}

// The bullpen: on duty and not seated. Floats first in priority order, then everyone else in the order they went on duty.
export function bullpenList(d, roster) {
  const on = d.onDuty || [], seated = seatedIds(normalizeSplit(d)), byId = new Map(roster.map((e) => [e.id, e]));
  const waiting = on.filter((id) => !seated.has(id) && byId.has(id));
  const fl = floatsOf(d).filter((id) => waiting.includes(id));
  return [...fl, ...waiting.filter((id) => !fl.includes(id))].map((id) => byId.get(id));
}

export function addToDuty(d, id) { return (d.onDuty || []).includes(id) ? d : { ...d, onDuty: [...(d.onDuty || []), id] }; }

// Take a seated person out of their seat. They stay on duty, in the bullpen.
const dropSecond = (d, id) => { const sp = {}; Object.entries(splitOf(d)).forEach(([k, v]) => { sp[k] = v && v.id2 === id ? { ...v, id2: null } : v; }); return sp; };
export function sendToBullpen(d, id) { return normalizeSplit(addToDuty({ ...d, assignments: clearSeats(d.assignments || {}, id), split: dropSecond(d, id) }, id)); }

// Take a person off today's duty list altogether. They stay on the roster.
export function removeFromDuty(d, id) {
  const half = { ...halfOf(d) }; delete half[id];
  return normalizeSplit({ ...d, onDuty: (d.onDuty || []).filter((x) => x !== id), assignments: clearSeats(d.assignments || {}, id), split: dropSecond(d, id), floats: floatsOf(d).filter((x) => x !== id), half });
}

export function toggleFloat(d, id) {
  if (!(d.onDuty || []).includes(id)) return d;
  const f = floatsOf(d);
  return { ...d, floats: f.includes(id) ? f.filter((x) => x !== id) : [...f, id] };
}

// Move a float up (-1) or down (+1) in priority.
export function moveFloat(d, id, dir) {
  const f = [...floatsOf(d)], i = f.indexOf(id), j = i + dir;
  if (i < 0 || j < 0 || j >= f.length) return d;
  [f[i], f[j]] = [f[j], f[i]];
  return { ...d, floats: f };
}

// none -> first half -> second half -> none
export function cycleHalf(d, id) {
  if (!(d.onDuty || []).includes(id)) return d;
  const half = { ...halfOf(d) }, cur = half[id];
  if (!cur) half[id] = "first"; else if (cur === "first") half[id] = "second"; else delete half[id];
  return { ...d, half };
}
export const halfLabel = (v) => (v === "first" ? "½ 1st half" : v === "second" ? "½ 2nd half" : "");

// Seat the floats, Float 1 first, each into the first EMPTY seat they qualify for (board order). Only runs when tapped.
export function fillFromFloats(d, roster, stations) {
  const byId = new Map(roster.map((e) => [e.id, e]));
  const assignments = { ...(d.assignments || {}) };
  const placed = [], left = [];
  const waiting = bullpenList(d, roster).map((e) => e.id);
  const floats = floatsOf(d).filter((id) => waiting.includes(id));
  floats.forEach((id) => {
    const emp = byId.get(id);
    if (!emp || emp.absence) { left.push(id); return; }
    let slotHit = null;
    for (const st of stations) { for (const u of st.units) { for (const sl of u.slots) {
      if (!slotHit && !(assignments[sl.id] && byId.has(assignments[sl.id])) && meetsReq(emp, sl.requiredCert)) slotHit = sl.id;
    } } }
    if (slotHit) { assignments[slotHit] = id; placed.push({ empId: id, slotId: slotHit }); } else left.push(id);
  });
  return { next: { ...d, assignments }, placed, left };
}
