// Where is everyone today, and seat tags (Trade / OT / Swap). Pure functions, unit tested.

export const SEAT_TAGS = [
  { key: "trade", label: "Trade" },
  { key: "ot", label: "OT" },
  { key: "swap", label: "Swap" },
];
export const tagLabel = (key) => (SEAT_TAGS.find((t) => t.key === key) || {}).label || "";

// { [empId]: "Engine 22 · Driver" } for everyone sitting in a seat, second riders marked "(2nd rider)".
export function placementMap(dayState, stations) {
  const m = {};
  const asg = (dayState && dayState.assignments) || {};
  const split = (dayState && dayState.split) || {};
  (stations || []).forEach((st) => (st.units || []).forEach((u) => (u.slots || []).forEach((sl) => {
    const id = asg[sl.id];
    if (!id) return;
    const where = `${u.label} · ${sl.label}`;
    if (!m[id]) m[id] = where;
    const v = split[sl.id];
    if (v && v.id2 && !m[v.id2]) m[v.id2] = where + " (2nd rider)";
  })));
  return m;
}

// The tag on a seat, but only while the same person is still sitting there. Move or swap the person and the tag goes quiet.
export function seatTagOf(dayState, slotId) {
  const t = dayState && dayState.tags && dayState.tags[slotId];
  if (!t || !t.tag) return null;
  const sitting = (dayState.assignments || {})[slotId];
  return sitting && sitting === t.empId && SEAT_TAGS.some((x) => x.key === t.tag) ? t.tag : null;
}

// Set or clear (tag = null) the tag on a seat that has someone in it.
export function setSeatTag(dayState, slotId, tag) {
  const empId = (dayState.assignments || {})[slotId];
  const tags = { ...(dayState.tags || {}) };
  if (!tag || !empId || !SEAT_TAGS.some((x) => x.key === tag)) delete tags[slotId];
  else tags[slotId] = { empId, tag };
  const next = { ...dayState };
  if (Object.keys(tags).length) next.tags = tags; else delete next.tags;
  return next;
}

// Drop tags whose person is no longer in that seat. Leaves the day untouched when there is nothing to drop.
export function pruneTags(dayState) {
  const tags = dayState && dayState.tags;
  if (!tags) return dayState;
  const keep = {};
  let changed = false;
  Object.entries(tags).forEach(([slotId, t]) => {
    if (t && (dayState.assignments || {})[slotId] === t.empId) keep[slotId] = t; else changed = true;
  });
  if (!changed) return dayState;
  const next = { ...dayState };
  if (Object.keys(keep).length) next.tags = keep; else delete next.tags;
  return next;
}
