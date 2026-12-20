import React, { useState, useMemo, useRef, useEffect } from "react";
import * as K from "./lib/core.js";
import { CERT_DEFS, UNIT_DEFS, RANKS, RULES, ABSENCE_DEFS, unitDef, absenceDef, certDef, meetsReq, uid, todayStr, daysBetween, getShiftUnit, getMonthShifts, fmtDateLong, fmtDateShort, emptyDay, escapeHtml, buildSlotMeta, emptyCerts, withRankCerts, assignDisplayNames, sortRoster } from "./lib/core.js";
import { C, Btn, base, SectionTitle, CertChips, UnitBadge, AbsenceBadge, Modal, Confirm, FilterPill, NotesPanel, RecurringDutiesPanel } from "./ui.jsx";

function StationsTab({ stations, setStations }) {
  const [editSt,   setEditSt]   = useState(null);
  const [editUnit, setEditUnit] = useState(null);
  const [confirm,  setConfirm]  = useState(null);

  function saveSt(st) {
    const next=stations.find(s=>s.id===st.id)?stations.map(s=>s.id===st.id?st:s):[...stations,st];
    setStations(next); setEditSt(null);
  }
  function delSt(id) { setStations(stations.filter(s=>s.id!==id)); setConfirm(null); }
  function saveUnit(stId,unit) {
    const next=stations.map(s=>{
      if(s.id!==stId) return s;
      return {...s,units:s.units.find(u=>u.id===unit.id)?s.units.map(u=>u.id===unit.id?unit:u):[...s.units,unit]};
    });
    setStations(next); setEditUnit(null);
  }
  function delUnit(stId,uid2) {
    setStations(stations.map(s=>s.id!==stId?s:{...s,units:s.units.filter(u=>u.id!==uid2)}));
    setConfirm(null);
  }

  return (
    <div style={{padding:14}}>
      <div style={{display:"flex",justifyContent:"flex-end",marginBottom:14}}>
        <Btn onClick={()=>setEditSt({id:uid(),label:"",code:"",color:"#3D7A6F",units:[]})} variant="primary">+ Add Station</Btn>
      </div>
      <div style={{display:"flex",flexDirection:"column",gap:14}}>
        {stations.map(st=>(
          <div key={st.id} style={{...base.card,borderColor:st.color+"60"}}>
            <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:12}}>
              <div style={{width:4,height:22,borderRadius:2,background:st.color,flexShrink:0}}/>
              <span style={{fontWeight:800,fontSize:15,flex:1}}>{st.label}</span>
              <Btn onClick={()=>setEditSt({...st,units:[...st.units]})} variant="secondary" size="sm">✎ Edit</Btn>
              <Btn onClick={()=>setConfirm({type:"station",id:st.id,label:st.label})} variant="danger" size="sm">✕</Btn>
            </div>
            <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(230px,1fr))",gap:8}}>
              {st.units.map(unit=>(
                <div key={unit.id} style={{background:C.bg1,border:`1px solid ${C.border}`,borderRadius:8,padding:10}}>
                  <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:6}}>
                    <span style={{fontWeight:700,fontSize:12}}>{unit.label}</span>
                    <div style={{display:"flex",gap:5}}>
                      <Btn onClick={()=>setEditUnit({stId:st.id,unit:{...unit,slots:unit.slots.map(s=>({...s}))}})} variant="secondary" size="sm">✎</Btn>
                      <Btn onClick={()=>setConfirm({type:"unit",stId:st.id,unitId:unit.id,label:unit.label})} variant="danger" size="sm">✕</Btn>
                    </div>
                  </div>
                  <div style={{fontSize:10,color:C.textMuted,marginBottom:6}}>
                    {unit.backup ? "Backup unit: never auto-fills, people may also be seated elsewhere" : `Min staffing: ${unit.minSlots}`}
                    {!unit.backup && unit.autoFill===false ? " · skipped by auto-fill" : ""}
                    {unit.onlyRanks?.length ? ` · only ${unit.onlyRanks.join("/")} auto-fill here` : ""}
                  </div>
                  {unit.slots.map(sl=>(
                    <div key={sl.id} style={{display:"flex",alignItems:"center",justifyContent:"space-between",fontSize:11,color:C.textSub,padding:"2px 0"}}>
                      <span>{sl.label}</span>
                      {sl.requiredCert&&<span style={{background:certDef(sl.requiredCert)?.color+"20",color:certDef(sl.requiredCert)?.color,borderRadius:3,padding:"1px 5px",fontSize:9,fontWeight:700}}>{sl.requiredCert}</span>}
                    </div>
                  ))}
                </div>
              ))}
            </div>
            <div style={{marginTop:10}}>
              <Btn onClick={()=>setEditUnit({stId:st.id,unit:{id:uid(),label:"",minSlots:1,slots:[]}})} variant="secondary" size="sm">+ Add Apparatus</Btn>
            </div>
          </div>
        ))}
      </div>
      {editSt&&<StModal st={editSt} onSave={saveSt} onClose={()=>setEditSt(null)}/>}
      {editUnit&&<UnitModal stId={editUnit.stId} unit={editUnit.unit} onSave={saveUnit} onClose={()=>setEditUnit(null)}/>}
      {confirm?.type==="station"&&<Confirm msg={`Delete "${confirm.label}" and all its apparatus?`} onYes={()=>delSt(confirm.id)} onNo={()=>setConfirm(null)}/>}
      {confirm?.type==="unit"&&<Confirm msg={`Delete "${confirm.label}"?`} onYes={()=>delUnit(confirm.stId,confirm.unitId)} onNo={()=>setConfirm(null)}/>}
    </div>
  );
}

function StModal({ st, onSave, onClose }) {
  const [label,setLabel]=useState(st.label);
  const [color,setColor]=useState(st.color);
  const [code,setCode]=useState(st.code||"");
  const PRESETS=["#B3261E","#1D4ED8","#2F6F63","#D4860B","#7C3AED","#DB2777","#0E7490","#2B3A52"];
  return (
    <Modal title={st.label?"Edit Station":"New Station"} onClose={onClose} width={360}>
      <div style={{display:"flex",flexDirection:"column",gap:14}}>
        <div>
          <label style={base.lbl}>Station Name</label>
          <input style={base.input} value={label} onChange={e=>setLabel(e.target.value)} placeholder="Station XX"/>
        </div>
        <div>
          <label style={base.lbl}>Station number (matches each person's Home station)</label>
          <input style={base.input} value={code} inputMode="numeric" onChange={e=>setCode(e.target.value.trim())} placeholder="22"/>
        </div>
        <div>
          <label style={base.lbl}>Color</label>
          <div style={{display:"flex",gap:7,flexWrap:"wrap",alignItems:"center"}}>
            {PRESETS.map(c=><div key={c} onClick={()=>setColor(c)} style={{width:28,height:28,borderRadius:6,background:c,cursor:"pointer",border:`3px solid ${color===c?"#1A1A2E":"transparent"}`,transition:"border .1s"}}/>)}
            <input type="color" value={color} onChange={e=>setColor(e.target.value)} style={{width:32,height:32,padding:0,border:"none",background:"none",cursor:"pointer"}}/>
          </div>
        </div>
        <div style={{display:"flex",gap:10,justifyContent:"flex-end"}}>
          <Btn onClick={onClose} variant="ghost">Cancel</Btn>
          <Btn onClick={()=>{if(!label.trim())return;onSave({...st,label:label.trim(),code,color});}} variant="primary">Save</Btn>
        </div>
      </div>
    </Modal>
  );
}

function UnitModal({ stId, unit, onSave, onClose }) {
  const [label,setLabel]=useState(unit.label);
  const [minS, setMin]  =useState(unit.minSlots??1);
  const [slots,setSlots]=useState(unit.slots.map(s=>({...s})));
  const [backup,setBackup]=useState(!!unit.backup);
  const [skipAuto,setSkipAuto]=useState(unit.autoFill===false);
  const [onlyBC,setOnlyBC]=useState(!!unit.onlyRanks?.includes("BC"));
  function addSlot() { setSlots(p=>[...p,{id:uid(),label:"",requiredCert:null}]); }
  function remSlot(id) { setSlots(p=>p.filter(s=>s.id!==id)); }
  function updSlot(id,f,v) { setSlots(p=>p.map(s=>s.id===id?{...s,[f]:v||null}:s)); }
  function submit() { if(!label.trim())return; onSave(stId,{...unit,label:label.trim(),minSlots:backup?0:Number(minS),slots,backup,autoFill:(backup||skipAuto)?false:undefined,onlyRanks:onlyBC?["BC"]:undefined}); }
  return (
    <Modal title={unit.label?"Edit: "+unit.label:"New Apparatus"} onClose={onClose} width={500}>
      <div style={{display:"flex",flexDirection:"column",gap:14}}>
        <div style={{display:"flex",gap:10}}>
          <div style={{flex:1}}>
            <label style={base.lbl}>Unit Name</label>
            <input style={base.input} value={label} onChange={e=>setLabel(e.target.value)} placeholder="Engine 22"/>
          </div>
          <div style={{width:110}}>
            <label style={base.lbl}>Min to Staff</label>
            <input style={base.input} type="number" min={0} max={20} value={minS} onChange={e=>setMin(e.target.value)}/>
          </div>
        </div>
        <div style={{display:"flex",flexDirection:"column",gap:8,background:C.bg0,border:`1px solid ${C.border}`,borderRadius:10,padding:"10px 12px"}}>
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
            <label style={base.lbl}>Positions</label>
            <Btn onClick={addSlot} variant="secondary" size="sm">+ Add Position</Btn>
          </div>
          {slots.length===0&&<div style={{fontSize:12,color:C.textMuted,padding:"4px 0"}}>No positions yet.</div>}
          <div style={{display:"flex",flexDirection:"column",gap:7}}>
            {slots.map((sl)=>(
              <div key={sl.id} style={{display:"flex",gap:7,alignItems:"center"}}>
                <input style={{...base.input,flex:1}} value={sl.label} onChange={e=>updSlot(sl.id,"label",e.target.value)} placeholder="Position label"/>
                <select style={{...base.input,width:130}} value={sl.requiredCert||""} onChange={e=>updSlot(sl.id,"requiredCert",e.target.value)}>
                  <option value="">Any</option>
                  {CERT_DEFS.map(c=><option key={c.key} value={c.key}>{c.label}</option>)}
                </select>
                <Btn onClick={()=>remSlot(sl.id)} variant="danger" size="sm" style={{padding:"5px 9px"}}>✕</Btn>
              </div>
            ))}
          </div>
        </div>
        <div style={{display:"flex",gap:10,justifyContent:"flex-end"}}>
          <Btn onClick={onClose} variant="ghost">Cancel</Btn>
          <Btn onClick={submit} variant="primary" disabled={!label.trim()}>Save</Btn>
        </div>
      </div>
    </Modal>
  );
}

// ════════════════════════════════════════════════════════════════════════════

export { StationsTab };
