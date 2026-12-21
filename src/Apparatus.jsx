import React, { useState, useMemo, useRef, useEffect } from "react";
import * as K from "./lib/core.js";
import { CERT_DEFS, UNIT_DEFS, RANKS, RULES, ABSENCE_DEFS, unitDef, absenceDef, certDef, meetsReq, uid, todayStr, daysBetween, getShiftUnit, getMonthShifts, fmtDateLong, fmtDateShort, emptyDay, escapeHtml, buildSlotMeta, emptyCerts, withRankCerts, assignDisplayNames, sortRoster } from "./lib/core.js";
import { getRemoved, pushRemoved, dropRemoved } from "./lib/trash.js";
import { standardRigs } from "./lib/restoreRigs.js";
import { C, Btn, base, SectionTitle, CertChips, UnitBadge, AbsenceBadge, Modal, Confirm, FilterPill, NotesPanel, RecurringDutiesPanel } from "./ui.jsx";

function StationsTab({ stations, setStations }) {
  const [editSt,   setEditSt]   = useState(null);
  const [editUnit, setEditUnit] = useState(null);
  const [confirm,  setConfirm]  = useState(null);
  const [removed,  setRemoved]  = useState(getRemoved);
  const [note,     setNote]     = useState("");

  function saveSt(st) {
    const next=stations.find(s=>s.id===st.id)?stations.map(s=>s.id===st.id?st:s):[...stations,st];
    setStations(next); setEditSt(null);
  }
  function delSt(id) {
    const st=stations.find(s=>s.id===id);
    if(st) setRemoved(pushRemoved({kind:"station",station:st}));
    setStations(stations.filter(s=>s.id!==id)); setConfirm(null);
  }
  function saveUnit(stId,unit) {
    const next=stations.map(s=>{
      if(s.id!==stId) return s;
      return {...s,units:s.units.find(u=>u.id===unit.id)?s.units.map(u=>u.id===unit.id?unit:u):[...s.units,unit]};
    });
    setStations(next); setEditUnit(null);
  }
  // Move a rig one place earlier (-1) or later (+1) inside its station. Today, Planner, Rotations and the printout all follow this order.
  function moveUnit(stId,uid2,dir) {
    setStations(stations.map(s=>{
      if(s.id!==stId) return s;
      const i=s.units.findIndex(u=>u.id===uid2), j=i+dir;
      if(i<0||j<0||j>=s.units.length) return s;
      const units=[...s.units]; [units[i],units[j]]=[units[j],units[i]];
      return {...s,units};
    }));
  }
  function delUnit(stId,uid2) {
    const st=stations.find(s=>s.id===stId), un=st?.units.find(u=>u.id===uid2);
    if(st&&un) setRemoved(pushRemoved({kind:"unit",stId,stLabel:st.label,unit:un}));
    setStations(stations.map(s=>s.id!==stId?s:{...s,units:s.units.filter(u=>u.id!==uid2)}));
    setConfirm(null);
  }

  // Put a removed rig or station back exactly as it was (same seats, same ids, so old day boards and rotation entries line up again).
  function restore(r) {
    if(r.kind==="station") {
      if(!stations.find(s=>s.id===r.station.id)) setStations([...stations,r.station]);
      setNote(`Restored ${r.station.label}.`);
    } else {
      const st=stations.find(s=>s.id===r.stId);
      if(!st) { setNote(`Restore ${r.stLabel} first (it was removed too), then restore ${r.unit.label}.`); return; }
      if(!st.units.find(u=>u.id===r.unit.id)) setStations(stations.map(s=>s.id!==r.stId?s:{...s,units:[...s.units,r.unit]}));
      setNote(`Restored ${r.unit.label} to ${st.label}.`);
    }
    setRemoved(dropRemoved(r.at));
  }

  return (
    <div style={{padding:14}}>
      <div style={{display:"flex",justifyContent:"flex-end",marginBottom:14}}>
        <Btn onClick={()=>setEditSt({id:uid(),label:"",code:"",color:"#3D7A6F",units:[]})} variant="primary">+ Add Station</Btn>
      </div>
      <div style={{display:"flex",flexDirection:"column",gap:14}}>
        {stations.map(st=>(
          <div key={st.id} data-station-card={st.label} style={{...base.card,borderColor:st.color+"60"}}>
            <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:12}}>
              <div style={{width:4,height:22,borderRadius:2,background:st.color,flexShrink:0}}/>
              <span style={{fontWeight:800,fontSize:15,flex:1}}>{st.label}</span>
              <Btn onClick={()=>setEditSt({...st,units:[...st.units]})} variant="secondary" size="sm">✎ Edit</Btn>
              <Btn onClick={()=>setConfirm({type:"station",id:st.id,label:st.label})} variant="danger" size="sm">✕</Btn>
            </div>
            <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(230px,1fr))",gap:8}}>
              {st.units.map((unit,ui)=>(
                <div key={unit.id} data-rig-card={unit.label} style={{background:C.bg1,border:`1px solid ${C.border}`,borderRadius:8,padding:10}}>
                  <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:6}}>
                    <span style={{fontWeight:700,fontSize:12}}>{unit.label}</span>
                    <div style={{display:"flex",gap:5}}>
                      <Btn data-rig-earlier={unit.label} aria-label={`Move ${unit.label} earlier`} disabled={ui===0} onClick={()=>moveUnit(st.id,unit.id,-1)} variant="secondary" size="sm">◂</Btn>
                      <Btn data-rig-later={unit.label} aria-label={`Move ${unit.label} later`} disabled={ui===st.units.length-1} onClick={()=>moveUnit(st.id,unit.id,1)} variant="secondary" size="sm">▸</Btn>
                      <Btn onClick={()=>setEditUnit({stId:st.id,unit:{...unit,slots:unit.slots.map(s=>({...s}))}})} variant="secondary" size="sm">✎</Btn>
                      <Btn onClick={()=>setConfirm({type:"unit",stId:st.id,unitId:unit.id,label:unit.label})} variant="danger" size="sm" style={{marginLeft:14}}>✕</Btn>
                    </div>
                  </div>
                  <div style={{fontSize:10,color:C.textMuted,marginBottom:6}}>
                    {`Min staffing: ${unit.minSlots}`}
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
            <div style={{marginTop:10,display:"flex",gap:8,flexWrap:"wrap"}}>
              {!st.units.length&&standardRigs(st.id)&&<Btn data-restore-rigs={st.id} onClick={()=>{ setStations(stations.map(x=>x.id!==st.id?x:{...x,units:standardRigs(st.id)})); setNote(`Restored the rigs at ${st.label}.`); }} variant="primary" size="sm">Restore {st.label}'s rigs</Btn>}
              <Btn onClick={()=>setEditUnit({stId:st.id,unit:{id:uid(),label:"",minSlots:1,slots:[]}})} variant="secondary" size="sm">+ Add Apparatus</Btn>
            </div>
          </div>
        ))}
      </div>
      <div data-removed-box="1" style={{...base.card,marginTop:14}}>
        <div style={{fontSize:14,fontWeight:900,color:C.navy,marginBottom:4}}>Recently removed</div>
        <div style={{fontSize:12,color:C.textSub,marginBottom:8,lineHeight:1.5}}>Rigs and stations you remove are kept here on this device so you can put them back. Restoring brings back the same seats.</div>
        {note&&<div data-removed-note="1" style={{fontSize:12,fontWeight:800,color:C.teal,marginBottom:6}}>{note}</div>}
        {!removed.length&&<div style={{fontSize:13,color:C.textSub}}>Nothing removed.</div>}
        <div style={{display:"flex",flexDirection:"column",gap:6}}>
          {removed.map(r=>(
            <div key={r.at} data-removed-row={r.at} style={{display:"flex",alignItems:"center",gap:8,flexWrap:"wrap",background:C.bg1,border:`1px solid ${C.border}`,borderRadius:8,padding:"7px 10px"}}>
              <span style={{fontWeight:800,fontSize:13,minWidth:120}}>{r.kind==="station"?r.station.label:r.unit.label}</span>
              <span style={{flex:1,fontSize:12,color:C.textSub}}>{r.kind==="station"?`Station with ${r.station.units.length} rig${r.station.units.length===1?"":"s"}`:`Rig at ${r.stLabel}, ${r.unit.slots.length} seat${r.unit.slots.length===1?"":"s"}`} · removed {new Date(r.at).toLocaleString("en-US",{month:"short",day:"numeric",hour:"numeric",minute:"2-digit"})}</span>
              <Btn data-restore={r.at} onClick={()=>restore(r)} variant="secondary" size="sm">Restore</Btn>
            </div>
          ))}
        </div>
      </div>
      {editSt&&<StModal st={editSt} onSave={saveSt} onClose={()=>setEditSt(null)}/>}
      {editUnit&&<UnitModal stId={editUnit.stId} unit={editUnit.unit} onSave={saveUnit} onClose={()=>setEditUnit(null)}/>}
      {confirm?.type==="station"&&<TypeConfirm label={confirm.label} what={`the station and all its apparatus`} onYes={()=>delSt(confirm.id)} onNo={()=>setConfirm(null)}/>}
      {confirm?.type==="unit"&&<TypeConfirm label={confirm.label} what={`the rig and its seats`} onYes={()=>delUnit(confirm.stId,confirm.unitId)} onNo={()=>setConfirm(null)}/>}
    </div>
  );
}

// Removing apparatus is rare and a mis-tap is costly, so the person has to type the name before Remove turns on.
function TypeConfirm({ label, what, onYes, onNo }) {
  const [typed,setTyped]=useState("");
  const ok=typed.trim().toLowerCase()===String(label).trim().toLowerCase();
  return (
    <Modal title="Remove apparatus" onClose={onNo} width={400}>
      <p style={{margin:"0 0 10px",color:C.textSub,lineHeight:1.6,fontSize:14}}>This removes {what}. Day boards and rotations that use it will no longer show it. It is kept under <b>Recently removed</b> at the bottom of this tab, where you can restore it.</p>
      <label style={base.lbl}>Type <b>{label}</b> to confirm</label>
      <input data-type-confirm style={{...base.input,marginBottom:16}} value={typed} onChange={e=>setTyped(e.target.value)} autoComplete="off" autoCapitalize="off" spellCheck={false} aria-label={`Type ${label} to confirm`}/>
      <div style={{display:"flex",gap:10,justifyContent:"flex-end"}}>
        <Btn onClick={onNo} variant="ghost">Cancel</Btn>
        <Btn data-type-confirm-yes onClick={onYes} variant="danger" disabled={!ok}>Remove</Btn>
      </div>
    </Modal>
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
  function addSlot() { setSlots(p=>[...p,{id:uid(),label:"",requiredCert:null}]); }
  function remSlot(id) { setSlots(p=>p.filter(s=>s.id!==id)); }
  function moveSlot(id,dir) { setSlots(p=>{ const i=p.findIndex(s=>s.id===id), j=i+dir; if(i<0||j<0||j>=p.length) return p; const n=[...p]; [n[i],n[j]]=[n[j],n[i]]; return n; }); }
  function updSlot(id,f,v) { setSlots(p=>p.map(s=>s.id===id?{...s,[f]:v||null}:s)); }
  function submit() { if(!label.trim())return; onSave(stId,{...unit,label:label.trim(),minSlots:Number(minS),slots}); }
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
        <div>
          <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:8}}>
            <label style={base.lbl}>Positions</label>
            <Btn onClick={addSlot} variant="secondary" size="sm">+ Add Position</Btn>
          </div>
          {slots.length===0&&<div style={{fontSize:12,color:C.textMuted,padding:"4px 0"}}>No positions yet.</div>}
          <div style={{display:"flex",flexDirection:"column",gap:7}}>
            {slots.map((sl,si)=>(
              <div key={sl.id} data-seat-row="1" style={{display:"flex",gap:7,alignItems:"center"}}>
                <div style={{display:"flex",flexDirection:"column",gap:2}}>
                  <button type="button" aria-label="Move seat up" data-seat-up="1" disabled={si===0} onClick={()=>moveSlot(sl.id,-1)} style={{minWidth:30,minHeight:20,padding:0,fontSize:11,cursor:si===0?"default":"pointer"}}>▲</button>
                  <button type="button" aria-label="Move seat down" data-seat-down="1" disabled={si===slots.length-1} onClick={()=>moveSlot(sl.id,1)} style={{minWidth:30,minHeight:20,padding:0,fontSize:11,cursor:si===slots.length-1?"default":"pointer"}}>▼</button>
                </div>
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

export { StationsTab, UnitModal };
