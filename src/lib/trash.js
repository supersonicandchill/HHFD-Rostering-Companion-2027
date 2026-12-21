// "Recently removed": rigs and stations taken off the Apparatus tab are kept here so they can be put back.
// Stored on THIS device only (key is not "hhfd_v3_", so it is never shared or synced). Newest first, last 30 kept.
const KEY = "hhfd_ui_removed";
export const getRemoved = () => { try { const a = JSON.parse(localStorage.getItem(KEY) || "[]"); return Array.isArray(a) ? a : []; } catch { return []; } };
const save = (a) => { try { localStorage.setItem(KEY, JSON.stringify(a)); } catch { /* storage full or blocked: the list just will not persist */ } return a; };
export const pushRemoved = (entry) => save([{ ...entry, at: Date.now() }, ...getRemoved()].slice(0, 30));
export const dropRemoved = (at) => save(getRemoved().filter((x) => x.at !== at));
