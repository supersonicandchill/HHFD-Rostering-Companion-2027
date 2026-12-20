import { patcher } from "./patchlib.mjs";
let p = patcher("src/DayBoard.jsx");
p.rep(`{/* ── LEFT: Roster panel ── */}
      <div style={{ display:"flex", flexDirection:"column", gap:12 }}>`, `{/* ── LEFT: Roster panel ── */}
      <div className="board-left" style={{ display:"flex", flexDirection:"column", gap:12 }}>`);
p.rep(`{/* ── RIGHT: Apparatus + Notes ── */}
      <div style={{ display:"flex", flexDirection:"column", gap:16 }}>`, `{/* ── RIGHT: Apparatus + Notes ── */}
      <div className="board-right" style={{ display:"flex", flexDirection:"column", gap:16 }}>`);
p.done();
p = patcher("src/ui.jsx");
p.rep(`@media (max-width: 820px) {
  .board-grid { grid-template-columns: 1fr !important; }
}`, `@media (max-width: 820px) {
  .board-grid { grid-template-columns: 1fr !important; }
  .board-right { order: 1; }  /* on phones the apparatus board comes first, the roster list second */
  .board-left  { order: 2; }
  .hdr { flex-wrap: wrap !important; padding-top: 8px !important; }
  .hdr-nav { order: 3; flex-basis: 100%; padding: 2px 0 8px !important; }
}`);
p.done();
p = patcher("src/App.jsx");
p.rep(`<div style={base.hdr}>`, `<div className="hdr" style={base.hdr}>`);
p.rep(`<nav style={{ display: "flex", gap: 6, flex: 1, overflowX: "auto", padding: "8px 0" }}>`, `<nav className="hdr-nav" style={{ display: "flex", gap: 6, flex: 1, overflowX: "auto", padding: "8px 0" }}>`);
p.rep(`<span style={{ ...base.logo, display: "none" }} className="hdr-title">HHFD</span>\n`, ``);
p.done();
p = patcher("src/Tabs.jsx");
p.rep(`        {shiftUD&&<UnitBadge unitKey={shiftUnit}/>}
      </div>`, `        {(()=>{ const n=dayState.onDuty.length, ok=n>=(thresholds?.min??16)&&n<=(thresholds?.max??20);
          return <span style={{fontSize:12,fontWeight:900,borderRadius:8,padding:"5px 10px",
            background:ok?C.greenDim:C.redDim,color:ok?C.green:C.red,border:\`1px solid \${ok?C.greenBorder:C.redBorder}\`}}>
            {n} on duty {ok?"✓":"⚠"}</span>; })()}
        {shiftUD&&<UnitBadge unitKey={shiftUnit}/>}
      </div>`);
p.done();
