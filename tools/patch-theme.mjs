import { patcher } from "./patchlib.mjs";
const p = patcher("src/DayBoard.jsx");
p.rep("? `linear-gradient(135deg,${C.greenDim} 0%,#033d28 100%)`\n          : `linear-gradient(135deg,${C.redDim} 0%,#3d0a18 100%)`,", "? C.greenDim\n          : C.redDim,");
p.rep("textShadow:countOK?`0 0 20px ${C.green}50`:`0 0 20px ${C.red}50` }}", "}}");
p.rep(`<span key={c.key} style={{ background:c.color+"20", color:c.color,
                  border:\`1px solid \${c.color}40\`, borderRadius:6, padding:"3px 8px",`, `<span key={c.key} style={{ background:"#FFFFFF", color:c.color,
                  border:\`1px solid \${c.color}70\`, borderRadius:6, padding:"3px 8px",`);
p.rep("background:`linear-gradient(135deg,${C.amberDim},#241807)`,", "background:C.amberDim,");
p.rep(": C.bg1,\n                border:`1px solid ${allUnitsOK?C.staffedBorder:station.color+\"50\"}`,", ": C.bg1,\n                border:`1px solid ${allUnitsOK?C.staffedBorder:station.color+\"60\"}`,");
p.rep("? `linear-gradient(135deg,${C.staffedBg} 0%,#033d28 100%)`", "? C.staffedBg");
p.rep(`boxShadow: ok ? "0 0 12px #34d39918" : "none",`, `boxShadow: "none",`);
p.rep(`(assigned?"#38bdf8":(ud?ud.text:C.green))`, `(assigned?C.navy:(ud?ud.text:C.green))`);
p.rep(`"0 8px 40px #00000090, 0 0 0 1px #7f1d1d"`, `"0 8px 30px #1A1A2E40, 0 0 0 1px #E2A9A2"`);
p.rep(`boxShadow: hovering ? \`0 0 0 3px \${C.accent}30,0 4px 12px \${C.accent}20\` : emp ? "none" : "inset 0 1px 4px #00000030",`, `boxShadow: hovering ? \`0 0 0 3px \${C.accent}30\` : "none",`);
p.rep(`boxShadow: allUnitsOK ? C.staffedGlow : \`0 0 0 1px \${station.color}20\` }}>`, `boxShadow: "none" }}>`);
p.rep(`flexShrink:0, boxShadow:\`0 0 8px \${station.color}60\` }}/>`, `flexShrink:0 }}/>`);
p.done();
