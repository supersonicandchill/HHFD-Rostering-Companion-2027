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

export function seatedIds(d) { return new Set(Object.values(d.assignments || {}).filter(Boolean)); }

// On-duty count: seated people + the bullpen. A half-shift person counts 0.5.
export function dutyCount(d, roster) {
  const on = new Set(d.onDuty || []), half = halfOf(d);
  return roster.reduce((n, e) => n + (on.has(e.id) ? (half[e.id] ? 0.5 : 1) : 0), 0);
}

// The bullpen: on duty and not seated. Floats first in priority order, then everyone else in the order they went on duty.
export function bullpenList(d, roster) {
  const on = d.onDuty || [], seated = seatedIds(d), byId = new Map(roster.map((e) => [e.id, e]));
  const waiting = on.filter((id) => !seated.has(id) && byId.has(id));
  const fl = floatsOf(d).filter((id) => waiting.includes(id));
  return [...fl, ...waiting.filter((id) => !fl.includes(id))].map((id) => byId.get(id));
}

export function addToDuty(d, id) { return (d.onDuty || []).includes(id) ? d : { ...d, onDuty: [...(d.onDuty || []), id] }; }

// Take a seated person out of their seat. They stay on duty, in the bullpen.
export function sendToBullpen(d, id) { return addToDuty({ ...d, assignments: clearSeats(d.assignments || {}, id) }, id); }

// Take a person off today's duty list altogether. They stay on the roster.
export function removeFromDuty(d, id) {
  const half = { ...halfOf(d) }; delete half[id];
  return { ...d, onDuty: (d.onDuty || []).filter((x) => x !== id), assignments: clearSeats(d.assignments || {}, id), floats: floatsOf(d).filter((x) => x !== id), half };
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
