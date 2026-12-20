import { patcher } from "./patchlib.mjs";
const p = patcher("src/DayBoard.jsx");
p.rep('import { autoFillDay } from "./lib/autofill.js";', 'import { autoFillDay } from "./lib/autofill.js";\nimport { getLogoSync } from "./lib/logo.js";');
// 1 assigned set ignores backup seats
p.rep(`  const assignedSet   = useMemo(()=>new Set(Object.values(assignments).filter(Boolean)),[assignments]);`,
`  const slotMeta      = useMemo(()=>buildSlotMeta(stations),[stations]);
  // Backup seats (Medic 24) don't count as "assigned": those people stay in the unassigned list too.
  const assignedSet   = useMemo(()=>new Set(Object.entries(assignments).filter(([sid,v])=>v&&!slotMeta[sid]?.backup).map(([,v])=>v)),[assignments,slotMeta]);`);
// 2 drop -> assignToSlot (shared by drag/drop and tap picker)
p.rep(`  function onSlotDrop(e, slotId, slot) {
    e.preventDefault();
    setDragOver(null);
    const empId = dragEmpId.current;
    if(!empId) return;
    const emp = roster.find(r=>r.id===empId);
    if(!emp || emp.absence) return;
    if(slot.requiredCert && !meetsReq(emp, slot.requiredCert)) return;
    const nextOnDuty = onDutyIds.includes(empId) ? onDutyIds : [...onDutyIds, empId];
    const nextAssign = {...assignments};
    Object.keys(nextAssign).forEach(k=>{ if(nextAssign[k]===empId) nextAssign[k]=null; });
    nextAssign[slotId] = empId;
    onChange({ ...dayState, onDuty:nextOnDuty, assignments:nextAssign });
    dragEmpId.current = null;
  }`,
`  // Seat a person. A normal seat moves them out of any other normal seat.
  // A backup seat (Medic 24) never moves anyone: it only adds them there too.
  function assignToSlot(empId, slotId, slot) {
    const emp = roster.find(r=>r.id===empId);
    if(!emp || emp.absence) return;
    if(slot.requiredCert && !meetsReq(emp, slot.requiredCert)) return;
    const toBackup = !!slotMeta[slotId]?.backup;
    const nextOnDuty = onDutyIds.includes(empId) ? onDutyIds : [...onDutyIds, empId];
    const nextAssign = {...assignments};
    Object.keys(nextAssign).forEach(k=>{
      if(nextAssign[k]===empId && !!slotMeta[k]?.backup===toBackup) nextAssign[k]=null;
    });
    nextAssign[slotId] = empId;
    onChange({ ...dayState, onDuty:nextOnDuty, assignments:nextAssign });
  }
  function onSlotDrop(e, slotId, slot) {
    e.preventDefault();
    setDragOver(null);
    const empId = dragEmpId.current;
    if(!empId) return;
    assignToSlot(empId, slotId, slot);
    dragEmpId.current = null;
  }
  const [picker, setPicker] = useState(null);
  const [autoConf, setAutoConf] = useState(false);
  function runAutoFill() {
    if(!shiftUnitKey) return;
    onChange(autoFillDay(roster, stations, shiftUnitKey, notes));
    setAutoConf(false);
  }
  function requestAutoFill() { if(onDutyIds.length>0) setAutoConf(true); else runAutoFill(); }`);
// 3 unit status: backup units never block "all staffed"
p.rep(`  function unitOK(unit) {
    return unit.slots`, `  function unitOK(unit) {
    if(unit.backup) return true;
    return unit.slots`);
p.rep(`const allUnitsOK  = station.units.every(u=>unitOK(u));`, `const realUnits   = station.units.filter(u=>!u.backup);
          const allUnitsOK  = realUnits.every(u=>unitOK(u));`);
p.rep(`const someUnitsOK = station.units.some(u=>unitOK(u));`, `const someUnitsOK = realUnits.some(u=>unitOK(u));`);
// 4 print: names, escaping, backup units
p.rep(`          const lastName = emp ? emp.name.split(",")[0].trim() : "";
          const firstName = emp ? (emp.name.split(",")[1]||"").trim() : "";
          const displayName = emp ? (firstName ? \`\${lastName}, \${firstName}\` : lastName) : "";`,
`          const displayName = emp ? escapeHtml(emp.name) : "";`);
p.rep(`<td class="pos-label">\${sl.label}</td>`, `<td class="pos-label">\${escapeHtml(sl.label)}</td>`);
p.rep(`      st.units.forEach(u => {
        const ok = unitOK(u);`, `      st.units.forEach(u => {
        if (u.backup && !u.slots.some(sl => assignments[sl.id])) return; // backup unit prints only when someone is on it
        const ok = unitOK(u);`);
p.rep(`<span class="unit-name">\${u.label}</span>
            <span class="unit-pill \${ok?"pill-ok":"pill-open"}">\${ok?"✓":"○"}</span>`,
`<span class="unit-name">\${escapeHtml(u.label)}</span>
            <span class="unit-pill \${ok?"pill-ok":"pill-open"}">\${u.backup?"BKP":ok?"✓":"○"}</span>`);
p.rep(`<span class="station-name">\${st.label}</span>`, `<span class="station-name">\${escapeHtml(st.label)}</span>`);
p.rep(`const pills = availableList.map(e => \`<span class="name-pill">\${e.name}</span>\`).join("");`, `const pills = availableList.map(e => \`<span class="name-pill">\${escapeHtml(e.name)}</span>\`).join("");`);
p.rep(`if (availableList.length) {`, `if (availableList.length && RULES.print?.unassigned !== false) {`);
p.rep(`<span class="duty-title">\${d.title}</span>
          \${d.assignedTo ? \`<span class="duty-assign">\${d.assignedTo}</span>\` : ""}`, `<span class="duty-title">\${escapeHtml(d.title)}</span>
          \${d.assignedTo ? \`<span class="duty-assign">\${escapeHtml(d.assignedTo)}</span>\` : ""}`);
p.rep(`<div class="wd-val">\${val || '<span class="wd-empty">—</span>'}</div>`, `<div class="wd-val">\${val ? escapeHtml(val) : '<span class="wd-empty">—</span>'}</div>`);
p.rep(`if (notes && notes.trim()) {`, `if (notes && notes.trim() && RULES.print?.notes !== false) {`);
p.rep(`const certSummary = CERT_DEFS`, `const certSummary = RULES.print?.certStrip === false ? "" : CERT_DEFS`);
p.rep(`\${count > 0 ? \`<div class="cert-strip">`, `\${count > 0 && certSummary ? \`<div class="cert-strip">`);
// 5 print: fonts offline + logo header + title
p.rep(`@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&display=swap');\n*{box-sizing`, `*{box-sizing`);
p.rep(`font-family:'Inter',Arial,sans-serif;`, `font-family:Arial,Helvetica,sans-serif;`);
p.rep(`<div class="page-header">
  <div>
    <div class="dept">Huber Heights Division of Fire</div>
    <div class="doc-sub">Daily Staffing Report</div>
  </div>`, `<div class="page-header">
  <div style="display:flex;align-items:center;gap:9px">
    \${logoHtml}
    <div>
      <div class="dept">Huber Heights Division of Fire</div>
      <div class="doc-sub">Daily Staffing Report</div>
    </div>
  </div>`);
p.rep(`    const generated  = new Date()`, `    const logoSrc    = RULES.print?.logo === false ? null : getLogoSync();
    const logoHtml   = logoSrc ? \`<img src="\${logoSrc}" alt="" style="height:38px;width:38px;object-fit:contain"/>\` : "";
    const generated  = new Date()`);
p.rep(`<title>HHFD Staffing · \${dateLong}</title>`, `<title>HHFD Staffing · \${escapeHtml(dateLong)}</title>`);
// 6 tap-to-assign + drag a filled seat
p.rep(`                            <div key={slot.id}
                              onDragOver={ev=>onSlotDragOver(ev,slot.id,slot)}`, `                            <div key={slot.id} onClick={()=>setPicker({slotId:slot.id,slot,unitLabel:unit.label,empId:emp?.id||null})}
                              onDragOver={ev=>onSlotDragOver(ev,slot.id,slot)}`);
p.rep(`                                  <div style={{ display:"flex", alignItems:"center", gap:6, minWidth:0 }}>
                                    {ud && <div style={{ width:3, height:22, borderRadius:2, background:ud.color, flexShrink:0 }}/>}`,
`                                  <div draggable onDragStart={ev=>onDragStart(ev,emp.id)} onDragEnd={onDragEnd}
                                    style={{ display:"flex", alignItems:"center", gap:6, minWidth:0, cursor:"grab" }}>
                                    {ud && <div style={{ width:3, height:22, borderRadius:2, background:ud.color, flexShrink:0 }}/>}`);
p.rep(`<Btn onClick={()=>requestClearSlot(slot.id, emp.name)} variant="danger" size="sm"`, `<Btn onClick={(ev)=>{ev.stopPropagation();requestClearSlot(slot.id, emp.name);}} variant="danger" size="sm"`);
p.rep(`{hovering ? "📥 Drop here" : (`, `{hovering ? "📥 Drop here" : (`);
// 7 backup label + station pills
p.rep(`{ok ? "✓ STAFFED" : "OPEN"}`, `{unit.backup ? "BACKUP" : ok ? "✓ STAFFED" : "OPEN"}`);
p.rep(`<span style={{ fontWeight:700, fontSize:12, color:ok?C.green:C.textSub }}>{unit.label}</span>`, `<span style={{ fontWeight:700, fontSize:12, color:ok&&!unit.backup?C.green:C.textSub }}>{unit.label}</span>`);
// 8 roster rows: rank + secondary FFIC
p.rep(`{emp.name}
                    </div>
                    <div style={{ marginTop:3 }}>
                      {absent ? <AbsenceBadge absKey={emp.absence}/> : <CertChips certs={emp.certs}/>}`, `{emp.name}{emp.rank && <span style={{ fontSize:9, fontWeight:600, color:C.textMuted, marginLeft:6 }}>{emp.rank}</span>}
                    </div>
                    <div style={{ marginTop:3 }}>
                      {absent ? <AbsenceBadge absKey={emp.absence}/> : <CertChips certs={emp.certs} secondaryFFIC={emp.secondaryFFIC}/>}`);
// 9 auto-fill buttons + empty-day banner
p.rep(`          <div style={{ display:"flex", gap:8 }}>
            <Btn onClick={doPrint} variant="secondary" style={{ flex:1, justifyContent:"center" }}>🖨 Print</Btn>`, `          <div style={{ display:"flex", gap:8, flexWrap:"wrap" }}>
            <Btn onClick={requestAutoFill} variant="primary" disabled={!shiftUnitKey} style={{ flexBasis:"100%", justifyContent:"center" }}
              title="Put this unit's people on duty and seat them by home station">⚡ Auto-fill {shiftUD?.label||""}</Btn>
            <Btn onClick={doPrint} variant="secondary" style={{ flex:1, justifyContent:"center" }}>🖨 Print</Btn>`);
p.rep(`{compact && <Btn onClick={()=>setResetConf(true)} variant="danger" size="sm">↺ Reset Day</Btn>}`, `{compact && (
          <div style={{ display:"flex", gap:8, flexWrap:"wrap" }}>
            <Btn onClick={requestAutoFill} variant="primary" size="sm" disabled={!shiftUnitKey}>⚡ Auto-fill {shiftUD?.label||""}</Btn>
            <Btn onClick={doPrint} variant="secondary" size="sm">🖨 Print</Btn>
            <Btn onClick={()=>setResetConf(true)} variant="danger" size="sm">↺ Reset Day</Btn>
          </div>
        )}`);
p.rep(`        {/* Recurring duties display */}`, `        {onDutyIds.length===0 && shiftUnitKey && (
          <div style={{ background:C.amberDim, border:\`1px solid \${C.amberBorder}\`, borderRadius:12, padding:"12px 14px",
            display:"flex", alignItems:"center", gap:12, flexWrap:"wrap" }}>
            <div style={{ flex:1, minWidth:200 }}>
              <div style={{ fontWeight:800, fontSize:13, color:C.navy }}>Start the day</div>
              <div style={{ fontSize:12, color:C.textSub, marginTop:2 }}>
                Loads {shiftUD?.label} onto the board by home station. You adjust from there.
              </div>
            </div>
            <Btn onClick={runAutoFill} variant="primary">⚡ Auto-fill {shiftUD?.label}</Btn>
          </div>
        )}
        {/* Recurring duties display */}`);
// 10 modals: picker + auto-fill confirm
p.rep(`      {resetConf && (
        <Confirm msg="Clear all on-duty`, `      {picker && (
        <SlotPicker picker={picker} roster={roster} onDutyIds={onDutyIds} assignedSet={assignedSet}
          onClose={()=>setPicker(null)}
          onPick={(empId)=>{ assignToSlot(empId, picker.slotId, picker.slot); setPicker(null); }}
          onClear={picker.empId ? ()=>{ onChange({ ...dayState, assignments:{...assignments,[picker.slotId]:null} }); setPicker(null); } : null}/>
      )}
      {autoConf && (
        <Confirm msg={\`Replace the current on-duty list and seats with \${shiftUD?.label||"the shift unit"}'s roster, seated by home station? Notes are kept. Medic 24 (backup) is never filled.\`}
          yesLabel="Auto-fill" yesVariant="primary" onYes={runAutoFill} onNo={()=>setAutoConf(false)}/>
      )}
      {resetConf && (
        <Confirm msg="Clear all on-duty`);
p.rep(`\n\nexport default DayBoard;`, `

// Tap-to-assign: the touch-friendly twin of drag & drop.
function SlotPicker({ picker, roster, onDutyIds, assignedSet, onPick, onClear, onClose }) {
  const [all, setAll] = useState(false);
  const [q, setQ] = useState("");
  let list = roster.filter(e=>!e.absence && meetsReq(e, picker.slot.requiredCert));
  if(!all) list = list.filter(e=>onDutyIds.includes(e.id));
  if(q) list = list.filter(e=>e.name.toLowerCase().includes(q.toLowerCase()));
  list.sort((a,b)=>(assignedSet.has(a.id)-assignedSet.has(b.id)) || a.name.localeCompare(b.name));
  const cd = picker.slot.requiredCert ? certDef(picker.slot.requiredCert) : null;
  return (
    <Modal title={\`\${picker.unitLabel}: \${picker.slot.label}\`} onClose={onClose} width={420}>
      <div style={{ fontSize:12, color:C.textSub, marginBottom:10 }}>
        {cd ? \`Showing people who qualify as \${cd.label}.\` : "Anyone can fill this seat."} Unassigned people are listed first.
      </div>
      <input style={{ ...base.input, marginBottom:8 }} placeholder="Search name…" value={q} onChange={e=>setQ(e.target.value)}/>
      <div style={{ display:"flex", gap:6, marginBottom:10 }}>
        <FilterPill label="On duty" active={!all} color={C.navy} onClick={()=>setAll(false)}/>
        <FilterPill label="Whole roster" active={all} color={C.navy} onClick={()=>setAll(true)}/>
      </div>
      <div style={{ display:"flex", flexDirection:"column", gap:4, maxHeight:"46vh", overflowY:"auto" }}>
        {list.map(e=>{
          const ud = unitDef(e.unit);
          return (
            <button key={e.id} onClick={()=>onPick(e.id)}
              style={{ display:"flex", alignItems:"center", gap:8, padding:"9px 11px", borderRadius:8, cursor:"pointer",
                background:C.bg1, border:\`1px solid \${e.id===picker.empId?C.accent:C.border}\`, textAlign:"left" }}>
              {ud && <div style={{ width:3, height:22, borderRadius:2, background:ud.color }}/>}
              <span style={{ flex:1, fontSize:14, fontWeight:700, color:C.text }}>{e.name}
                <span style={{ fontSize:10, fontWeight:600, color:C.textMuted, marginLeft:6 }}>{e.rank}</span></span>
              {assignedSet.has(e.id) && <span style={{ fontSize:10, color:C.textMuted }}>📌 seated</span>}
              {!onDutyIds.includes(e.id) && <span style={{ fontSize:10, color:C.amber }}>off board</span>}
            </button>
          );
        })}
        {list.length===0 && <div style={{ color:C.textMuted, fontSize:13, padding:"14px 0", textAlign:"center" }}>Nobody qualifies{all?"":" on duty. Try Whole roster."}</div>}
      </div>
      <div style={{ display:"flex", gap:8, justifyContent:"flex-end", marginTop:14 }}>
        {onClear && <Btn onClick={onClear} variant="danger">Clear seat</Btn>}
        <Btn onClick={onClose} variant="ghost">Cancel</Btn>
      </div>
    </Modal>
  );
}

export default DayBoard;`);
p.done();
