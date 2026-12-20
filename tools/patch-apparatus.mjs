import { patcher } from "./patchlib.mjs";
const p = patcher("src/Apparatus.jsx");
p.rep(`setEditSt({id:uid(),label:"",color:"#6366f1",units:[]})`, `setEditSt({id:uid(),label:"",code:"",color:"#3D7A6F",units:[]})`);
p.rep(`<div style={{fontSize:10,color:C.textMuted,marginBottom:6}}>Min staffing: {unit.minSlots}</div>`,
`<div style={{fontSize:10,color:C.textMuted,marginBottom:6}}>
                    {unit.backup ? "Backup unit: never auto-fills, people may also be seated elsewhere" : \`Min staffing: \${unit.minSlots}\`}
                    {!unit.backup && unit.autoFill===false ? " · skipped by auto-fill" : ""}
                    {unit.onlyRanks?.length ? \` · only \${unit.onlyRanks.join("/")} auto-fill here\` : ""}
                  </div>`);
// station modal: home-station code
p.rep(`  const [color,setColor]=useState(st.color);
  const PRESETS=["#dc2626","#2563eb","#059669","#d97706","#7c3aed","#db2777","#0891b2","#4f46e5"];`, `  const [color,setColor]=useState(st.color);
  const [code,setCode]=useState(st.code||"");
  const PRESETS=["#B3261E","#1D4ED8","#2F6F63","#D4860B","#7C3AED","#DB2777","#0E7490","#2B3A52"];`);
p.rep(`        <div>
          <label style={base.lbl}>Color</label>`, `        <div>
          <label style={base.lbl}>Station number (matches each person's Home station)</label>
          <input style={base.input} value={code} inputMode="numeric" onChange={e=>setCode(e.target.value.trim())} placeholder="22"/>
        </div>
        <div>
          <label style={base.lbl}>Color</label>`);
p.rep(`border:\`3px solid \${color===c?"#fff":"transparent"}\``, `border:\`3px solid \${color===c?"#1A1A2E":"transparent"}\``);
p.rep(`onSave({...st,label:label.trim(),color});`, `onSave({...st,label:label.trim(),code,color});`);
// unit modal: backup / auto-fill / rank restriction
p.rep(`  const [slots,setSlots]=useState(unit.slots.map(s=>({...s})));`, `  const [slots,setSlots]=useState(unit.slots.map(s=>({...s})));
  const [backup,setBackup]=useState(!!unit.backup);
  const [skipAuto,setSkipAuto]=useState(unit.autoFill===false);
  const [onlyBC,setOnlyBC]=useState(!!unit.onlyRanks?.includes("BC"));`);
p.rep(`onSave(stId,{...unit,label:label.trim(),minSlots:Number(minS),slots}); }`, `onSave(stId,{...unit,label:label.trim(),minSlots:backup?0:Number(minS),slots,backup,autoFill:(backup||skipAuto)?false:undefined,onlyRanks:onlyBC?["BC"]:undefined}); }`);
p.rep(`        <div>
          <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:8}}>
            <label style={base.lbl}>Positions</label>`, `        <div style={{display:"flex",flexDirection:"column",gap:8,background:C.bg0,border:\`1px solid \${C.border}\`,borderRadius:10,padding:"10px 12px"}}>
          {[
            [backup,setBackup,"Backup unit","Never auto-fills. People seated here can also stay on their regular seat (like Medic 24)."],
            [skipAuto,setSkipAuto,"Skip in Auto-fill","Auto-fill leaves this unit empty."],
            [onlyBC,setOnlyBC,"Battalion Chief seat","Auto-fill seats only a BC here, and never seats a BC anywhere else."],
          ].map(([v,set,t,d])=>(
            <label key={t} style={{display:"flex",gap:10,alignItems:"flex-start",cursor:"pointer"}}>
              <input type="checkbox" checked={v} onChange={e=>set(e.target.checked)} style={{marginTop:3,width:18,height:18}}/>
              <span><b style={{fontSize:13,color:C.text}}>{t}</b><br/><span style={{fontSize:11,color:C.textSub}}>{d}</span></span>
            </label>
          ))}
        </div>
        <div>
          <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:8}}>
            <label style={base.lbl}>Positions</label>`);
p.done();
