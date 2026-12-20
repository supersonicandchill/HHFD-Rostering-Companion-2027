import { patcher } from "./patchlib.mjs";
const p = patcher("src/Tabs.jsx");
// ── Today: no rotations; first-run calibration instead of a silent "Unit 2" guess
p.rep(`function TodayTab({ roster, stations, dayState, onChange, anchor, duties, thresholds, weeklyDuties, rotations }) {
  const today = todayStr();`, `function CalibrateCard({ onSet }) {
  const today = todayStr();
  return (
    <div style={{...base.card, maxWidth:520, margin:"10px auto"}}>
      <SectionTitle sub="The app needs one fact to know who is working every day: which unit is on duty today. You can change it later under Planner → Shift Calendar.">
        Set the shift calendar
      </SectionTitle>
      <div style={{fontSize:13,fontWeight:700,color:C.text,margin:"4px 0 12px"}}>Which unit is on duty today ({fmtDateLong(today)})?</div>
      <div style={{display:"flex",gap:8}}>
        {UNIT_DEFS.map(u=>(
          <button key={u.key} onClick={()=>onSet({date:today,unit:u.key})}
            style={{flex:1,padding:"16px 8px",borderRadius:10,cursor:"pointer",fontWeight:900,fontSize:15,
              background:u.bg,color:u.text,border:\`2px solid \${u.color}\`}}>{u.label}</button>
        ))}
      </div>
    </div>
  );
}

function TodayTab({ roster, stations, dayState, onChange, anchor, duties, thresholds, weeklyDuties, setAnchor }) {
  const today = todayStr();
  if(!anchor) return <div style={{padding:14}}><CalibrateCard onSet={setAnchor}/></div>;`);
p.rep(`      {rotations && rotations.length > 0 && (
        <DayRotationPanel rotations={rotations} roster={roster} stations={stations} date={today} anchor={anchor}/>
      )}
`, ``);
// ── Planner
p.rep(`anchor, setAnchor, duties, thresholds, rotations }) {`, `anchor, setAnchor, duties, thresholds, weeklyDuties }) {`);
p.rep(`  return (
    <div style={{display:"flex",flexDirection:"column",minHeight:"calc(100vh - 62px)"}}>`, `  if(!anchor) return <div style={{padding:14}}><CalibrateCard onSet={setAnchor}/></div>;
  return (
    <div style={{display:"flex",flexDirection:"column",minHeight:"calc(100vh - 62px)"}}>`);
p.regex(/                \{rotations && rotations\.length > 0 && \(\n                  <div style=\{\{display:"flex",gap:2[\s\S]*?\n                  <\/div>\n                \)\}\n/, ``);
p.regex(/            \{rotations && rotations\.length > 0 && \(\n              <DayRotationPanel[^\n]*\n            \)\}\n/, ``);
p.rep(`compact duties={duties} thresholds={thresholds}/>`, `compact duties={duties} thresholds={thresholds} weeklyDuties={weeklyDuties}/>`);
p.rep(`⚙ Rotation</Btn>`, `⚙ Shift Calendar</Btn>`);
p.rep(`color:day.isToday?C.accent:(ud?ud.text:C.textMuted)`, `color:day.isToday?C.navy:(ud?ud.text:C.textMuted)`);
p.rep(`background:"rgba(3,9,18,.92)"`, `background:C.bg0`);
p.rep(`,backdropFilter:"blur(4px)"}}>
          <div style={{background:C.bg2`, `}}>
          <div style={{background:C.bg2`);
p.rep(`boxShadow:"0 2px 16px #00000060"}}>`, `boxShadow:"0 2px 10px #1A1A2E20"}}>`);
// ── Shift calendar modal
p.rep(`  const [date, setDate] = useState(anchor.date);
  const [unit, setUnit] = useState(anchor.unit);`, `  const [date, setDate] = useState(anchor?.date || todayStr());
  const [unit, setUnit] = useState(anchor?.unit || "1");`);
p.rep(`title="⚙ Rotation Settings"`, `title="⚙ Shift Calendar"`);
p.rep(`Save Rotation</Btn>`, `Save</Btn>`);
p.rep(`background:unit===u.key?u.bg:"transparent",color:unit===u.key?u.text:u.color,
                  border:\`2px solid \${unit===u.key?u.color:C.border}\`,transition:"all .12s",
                  boxShadow:unit===u.key?\`0 0 12px \${u.color}40\`:"none"}}>`, `background:unit===u.key?u.bg:"transparent",color:unit===u.key?u.text:u.color,
                  border:\`2px solid \${unit===u.key?u.color:C.border}\`}}>`);
p.rep(`export { TodayTab, PlannerTab, RotationModal };`, `export { TodayTab, PlannerTab, RotationModal, CalibrateCard };`);
p.done();
