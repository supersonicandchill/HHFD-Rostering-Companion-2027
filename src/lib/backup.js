// Backup / share. Only keys that start with "hhfd_v3_" are ever read or written here.
// "settings" = roster + rules + apparatus + duties (what you hand to another device).
// "full"     = everything, including each unit's day board and planner.
import { markDirty } from "./sync.js";
const P = "hhfd_v3_";
export const SHARE_KEYS = ["roster","stations","thresholds","duties","weekly","rules","absences","vacancies","anchor","rotations"].map((k) => P + k);
const allV3Keys = () => { const out = []; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith(P)) out.push(k); } return out; };

export function buildExport(kind) {
  const keys = kind === "full" ? allV3Keys() : SHARE_KEYS;
  const data = {};
  keys.forEach((k) => { const v = localStorage.getItem(k); if (v != null) { try { data[k] = JSON.parse(v); } catch {} } });
  return { format: "hhfd-staffing", version: 3, kind, exported: new Date().toISOString(), data };
}
export function downloadJSON(obj, filename) {
  const blob = new Blob([JSON.stringify(obj, null, 1)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
export function parseBackup(text) {
  let o; try { o = JSON.parse(text); } catch { throw new Error("That file is not a valid backup (it is not readable JSON)."); }
  if (!o || o.format !== "hhfd-staffing" || !o.data) throw new Error("That file is not an HHFD Staffing backup.");
  const keys = Object.keys(o.data).filter((k) => k.startsWith(P));
  if (!keys.length) throw new Error("The backup has no data in it.");
  return { kind: o.kind, exported: o.exported, keys, data: o.data, hasRoster: Array.isArray(o.data[P + "roster"]) ? o.data[P + "roster"].length : 0 };
}
export function applyBackup(b) {
  b.keys.forEach((k) => localStorage.setItem(k, JSON.stringify(b.data[k])));
  markDirty(b.keys.map((k) => k.slice(P.length))); // if sharing is on, an imported backup is sent to the shared copy
}
export function wipeAll() {
  allV3Keys().forEach((k) => localStorage.removeItem(k));
  ["hhfd_sync_cfg", "hhfd_sync_revs", "hhfd_sync_dirty", "hhfd_sync_role"].forEach((k) => localStorage.removeItem(k)); // erasing also disconnects sharing
}
