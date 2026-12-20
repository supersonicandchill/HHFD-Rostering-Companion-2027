import { patcher } from "./patchlib.mjs";
const p = patcher("src/DayBoard.jsx");
p.rep(`<div style={{ display:"grid", gridTemplateColumns:compact?"260px 1fr":"310px 1fr", gap:16, padding:compact?0:4 }}>`, `<div className="board-grid" style={{ display:"grid", gridTemplateColumns:compact?"260px 1fr":"310px 1fr", gap:16, padding:compact?0:4 }}>`);
p.done();
