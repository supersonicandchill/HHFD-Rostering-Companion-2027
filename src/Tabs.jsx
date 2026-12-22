import React, { useState, useMemo, useRef, useEffect } from "react";
import * as K from "./lib/core.js";
import { CERT_DEFS, UNIT_DEFS, RANKS, RULES, ABSENCE_DEFS, unitDef, absenceDef, certDef, meetsReq, uid, todayStr, daysBetween, getShiftUnit, getMonthShifts, fmtDateLong, fmtDateShort, emptyDay, escapeHtml, buildSlotMeta, emptyCerts, withRankCerts, assignDisplayNames, sortRoster } from "./lib/core.js";
import { C, Btn, base, SectionTitle, CertChips, UnitBadge, AbsenceBadge, Modal, Confirm, FilterPill, NotesPanel, RecurringDutiesPanel } from "./ui.jsx";

import DayBoard from "./DayBoard.jsx";
import { dutyCount, fmtCount } from "./lib/bullpen.js";
function CalibrateCard({ onSet }) {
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
              background:u.bg,color:u.text,border:`2px solid ${u.color}`}}>{u.label}</button>
        ))}
      </div>
    </div>
  );
}

function addDaysStr(ds, n) { const [y,m,d]=ds.split("-").map(Number); const t=new Date(y,m-1,d+n); return `${t.getFullYear()}-${String(t.getMonth()+1).padStart(2,"0")}-${String(t.getDate()).padStart(2,"0")}`; }

function TodayTab({ roster, stations, dayState, onChange, anchor, duties, thresholds, weeklyDuties, setAnchor, rotations, plannerDays, setPlannerDays }) {
  const real = todayStr();
  const [viewDate, setViewDate] = useState(null);           // null = today
  if(!anchor) return <div style={{padding:14}}><CalibrateCard onSet={setAnchor}/></div>;
  const date = viewDate && viewDate !== real ? viewDate : real;
  const away = date !== real;
  // Today is the live board. Any other date uses the same saved day as the Planner tab, so both always agree.
  const planned = away ? ((plannerDays||[]).find(d=>d.date===date) || { date, ...emptyDay() }) : null;
  const boardState = away ? planned : dayState;
  const boardChange = away
    ? (st)=>{ const list=plannerDays||[]; const next=list.some(d=>d.date===date) ? list.map(d=>d.date===date?{...st,date}:d) : [...list,{...st,date}]; setPlannerDays(next); }
    : onChange;
  const go = (ds)=>{ if(/^\d{4}-\d{2}-\d{2}$/.test(ds)) setViewDate(ds===real?null:ds); };
  const shiftUnit = getShiftUnit(anchor, date);
  const shiftUD   = unitDef(shiftUnit);
  const arrow = {minWidth:44,minHeight:44,borderRadius:10,border:`1px solid ${C.border}`,background:C.bg1,color:C.navy,fontWeight:900,fontSize:18,cursor:"pointer"};
  return (
    <div style={{padding:14}}>
      <div style={{display:"flex",alignItems:"center",gap:10,marginBottom:away?8:14,flexWrap:"wrap"}}>
        <button type="button" data-date-prev="1" aria-label="Previous day" onClick={()=>go(addDaysStr(date,-1))} style={arrow}>◀</button>
        <label data-date-pick="1" style={{position:"relative",flex:1,minWidth:170,cursor:"pointer",borderRadius:10,border:`1px solid ${C.borderHi}`,background:C.bg1,padding:"6px 12px",display:"block"}}>
          <div style={{fontSize:14,fontWeight:800,color:C.text}}>{fmtDateLong(date)} <span style={{color:C.textMuted,fontSize:12}}>▾</span></div>
          <div style={{fontSize:11,color:shiftUD?.text,fontWeight:700,marginTop:2}}>{shiftUD?.label}</div>
          <input type="date" data-date-input="1" aria-label="Choose a date" value={date} onChange={e=>go(e.target.value)}
            style={{position:"absolute",inset:0,width:"100%",height:"100%",opacity:0,cursor:"pointer"}}/>
        </label>
        <button type="button" data-date-next="1" aria-label="Next day" onClick={()=>go(addDaysStr(date,1))} style={arrow}>▶</button>
        {away && <Btn onClick={()=>setViewDate(null)} variant="secondary" size="sm" data-date-today="1">Back to today</Btn>}
        {(()=>{ const n=dutyCount(boardState,roster), ok=n>=(thresholds?.min??16)&&n<=(thresholds?.max??20);
          return <span style={{fontSize:12,fontWeight:900,borderRadius:8,padding:"5px 10px",
            background:ok?C.greenDim:C.redDim,color:ok?C.green:C.red,border:`1px solid ${ok?C.greenBorder:C.redBorder}`}}>
            {fmtCount(n)} on duty {ok?"✓":"⚠"}</span>; })()}
        {shiftUD&&<UnitBadge unitKey={shiftUnit}/>}
      </div>
      {away && (
        <div data-date-away="1" style={{marginBottom:12,padding:"8px 12px",borderRadius:8,background:C.amberDim,border:`1px solid ${C.amberBorder}`,color:C.text,fontSize:12,fontWeight:700,lineHeight:1.45}}>
          This is not today. You are planning {fmtDateLong(date)}. It is the same saved day you see on the Planner tab.
        </div>
      )}
      <DayBoard roster={roster} stations={stations} dayState={boardState} onChange={boardChange}
        shiftUnitKey={shiftUnit} duties={duties} thresholds={thresholds} weeklyDuties={weeklyDuties}
        rotationDoc={rotations} rotationDate={date}/>
    </div>
  );
}

// ════════════════════════════════════════════════════════════════════════════
// PLANNER TAB
// ════════════════════════════════════════════════════════════════════════════
function PlannerTab({ roster, stations, plannerDays, setPlannerDays, anchor, setAnchor, duties, thresholds, weeklyDuties, rotations }) {
  const now = new Date();
  const [viewYear,  setViewYear]  = useState(now.getFullYear());
  const [viewMonth, setViewMonth] = useState(now.getMonth());
  const [selected,  setSelected]  = useState(null);
  const [copyConf,  setCopyConf]  = useState(null);
  const [copyNoSrc, setCopyNoSrc] = useState(false);
  const [resetConf, setResetConf] = useState(null);
  const [editAnchor,setEditAnchor]= useState(false);

  const calDays = useMemo(()=>getMonthShifts(viewYear,viewMonth,anchor),[viewYear,viewMonth,anchor]);

  function getDayState(date) {
    return plannerDays.find(d=>d.date===date) || {date,...emptyDay()};
  }
  function updateDay(date, state) {
    const exists = plannerDays.find(d=>d.date===date);
    const next = exists ? plannerDays.map(d=>d.date===date?{...state,date}:d) : [...plannerDays,{...state,date}];
    setPlannerDays(next);
  }
  function resetDay(date) {
    setPlannerDays(plannerDays.filter(d=>d.date!==date));
    setResetConf(null); setSelected(null);
  }
  function copyToday(date) {
    const src = plannerDays.filter(d=>d.date<date&&d.onDuty.length>0).sort((a,b)=>b.date.localeCompare(a.date))[0];
    if(!src){ setCopyConf(null); setCopyNoSrc(true); return; }
    updateDay(date,{onDuty:[...src.onDuty],assignments:{...src.assignments},notes:src.notes??"",floats:[...(src.floats||[])],half:{...(src.half||{})},split:JSON.parse(JSON.stringify(src.split||{}))});
    setCopyConf(null);
  }

  const prevMonth=()=>{ if(viewMonth===0){setViewYear(y=>y-1);setViewMonth(11);}else setViewMonth(m=>m-1); };
  const nextMonth=()=>{ if(viewMonth===11){setViewYear(y=>y+1);setViewMonth(0);}else setViewMonth(m=>m+1); };
  const monthName=new Date(viewYear,viewMonth,1).toLocaleDateString("en-US",{month:"long",year:"numeric"});

  const selectedDayState = selected ? getDayState(selected) : null;
  const selectedUnit     = selected ? getShiftUnit(anchor, selected) : null;
  const tMin = thresholds?.min ?? 16;
  const tMax = thresholds?.max ?? 20;

  const firstDow   = new Date(viewYear,viewMonth,1).getDay();
  const totalCells = Math.ceil((firstDow + calDays.length)/7)*7;
  const cells = [];
  for(let i=0;i<totalCells;i++){
    const dayIdx=i-firstDow;
    cells.push(dayIdx>=0&&dayIdx<calDays.length ? calDays[dayIdx] : null);
  }

  if(!anchor) return <div style={{padding:14}}><CalibrateCard onSet={setAnchor}/></div>;
  return (
    <div style={{display:"flex",flexDirection:"column",minHeight:"calc(100vh - 62px)"}}>
      <div style={{padding:16,overflowY:"auto"}}>
        <div style={{display:"flex",alignItems:"center",gap:10,marginBottom:14}}>
          <Btn onClick={prevMonth} variant="secondary" size="sm">‹</Btn>
          <span style={{fontWeight:800,fontSize:16,flex:1,textAlign:"center"}}>{monthName}</span>
          <Btn onClick={nextMonth} variant="secondary" size="sm">›</Btn>
          <Btn onClick={()=>setEditAnchor(true)} variant="ghost" size="sm">⚙ Shift Calendar</Btn>
        </div>
        <div style={{display:"grid",gridTemplateColumns:"repeat(7,1fr)",gap:4,marginBottom:4}}>
          {["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].map(d=>(
            <div key={d} style={{textAlign:"center",fontSize:11,fontWeight:700,color:C.textMuted,padding:"4px 0"}}>{d}</div>
          ))}
        </div>
        <div style={{display:"grid",gridTemplateColumns:"repeat(7,1fr)",gap:4}}>
          {cells.map((day,i)=>{
            if(!day) return <div key={i}/>;
            const ud=unitDef(day.unit);
            const ds=getDayState(day.date);
            const hasData=ds.onDuty.length>0;
            const dn=dutyCount(ds,roster), countOK=dn>=tMin&&dn<=tMax;
            const hasNotes=!!(ds.notes&&ds.notes.trim());
            return (
              <div key={day.date} onClick={()=>setSelected(day.date)}
                style={{borderRadius:10,padding:"10px 8px",cursor:"pointer",minHeight:80,
                  background:ud?.bg||C.bg2,
                  border:`2px solid ${day.isToday?C.accent:(ud?.border||C.border)}`,
                  boxShadow:day.isToday?`0 0 0 2px ${C.accent}40`:"none",
                  transition:"all .12s",display:"flex",flexDirection:"column",gap:4,alignItems:"center"}}>
                <div style={{fontSize:13,fontWeight:800,color:day.isToday?C.navy:(ud?ud.text:C.textMuted)}}>{day.day}</div>
                <span style={{fontSize:10,fontWeight:800,color:ud?.text,background:ud?.color+"30",
                  border:`1px solid ${ud?.border}`,borderRadius:4,padding:"2px 6px"}}>{ud?.label}</span>
                {hasData
                  ? <><span style={{fontSize:10,fontWeight:700,color:countOK?C.green:C.amber}}>{fmtCount(dn)} on duty</span>{dn<tMin && <span data-short-count="1" style={{fontSize:9,fontWeight:800,color:C.amber}}>{fmtCount(tMin-dn)} short</span>}</>
                  : <span style={{fontSize:10,color:C.textMuted}}>tap to plan</span>}
                {hasNotes && <span style={{fontSize:9,color:C.accentHov}}>📝</span>}
              </div>
            );
          })}
        </div>
        <div style={{display:"flex",gap:14,marginTop:16,flexWrap:"wrap"}}>
          {UNIT_DEFS.map(u=>(
            <span key={u.key} style={{display:"flex",alignItems:"center",gap:5,fontSize:11,color:u.text}}>
              <span style={{width:10,height:10,borderRadius:2,background:u.color,display:"inline-block"}}/>
              {u.label}
            </span>
          ))}
          <span style={{fontSize:11,color:C.textMuted}}>📝 = has notes · Click any day to open full staffing board</span>
        </div>
      </div>

      {/* Full-screen day modal */}
      {selected && (
        <div style={{position:"fixed",inset:0,background:C.bg0,zIndex:450,
          display:"flex",flexDirection:"column"}}>
          <div style={{background:C.bg2,borderBottom:`1px solid ${C.border}`,
            padding:"12px 20px",display:"flex",alignItems:"center",gap:12,flexShrink:0,
            boxShadow:"0 2px 10px #1A1A2E20"}}>
            <div style={{flex:1}}>
              <div style={{fontWeight:900,fontSize:16,color:C.text}}>{fmtDateLong(selected)}</div>
              <div style={{fontSize:11,color:unitDef(selectedUnit)?.text,fontWeight:700,marginTop:2}}>
                {unitDef(selectedUnit)?.label}
              </div>
            </div>
            <div style={{display:"flex",gap:8,alignItems:"center"}}>
              <Btn onClick={()=>setCopyConf(selected)} variant="secondary" size="sm">📋 Copy Previous</Btn>
              <Btn onClick={()=>setResetConf(selected)} variant="danger" size="sm">↺ Reset</Btn>
              <Btn onClick={()=>setSelected(null)} variant="ghost" size="sm" style={{fontSize:18,padding:"4px 10px"}}>✕</Btn>
            </div>
          </div>
          <div style={{flex:1,overflowY:"auto",padding:16}}>
            <DayBoard roster={roster} stations={stations} dayState={selectedDayState}
              onChange={state=>updateDay(selected,state)} shiftUnitKey={selectedUnit}
              compact duties={duties} thresholds={thresholds} weeklyDuties={weeklyDuties}
              rotationDoc={rotations} rotationDate={selected}/>
          </div>
        </div>
      )}

      {editAnchor&&<RotationModal anchor={anchor} onSave={a=>{setAnchor(a);setEditAnchor(false);}} onClose={()=>setEditAnchor(false)}/>}
      {copyConf&&(
        <Confirm msg="Copy the most recently planned shift's roster and assignments to this day?"
          yesLabel="Copy" yesVariant="primary" onYes={()=>copyToday(copyConf)} onNo={()=>setCopyConf(null)}/>
      )}
      {copyNoSrc&&(
        <Modal title="Nothing to Copy" onClose={()=>setCopyNoSrc(false)} width={360}>
          <p style={{margin:"0 0 16px",color:C.textSub,lineHeight:1.7,fontSize:14}}>
            No previously planned shift found to copy from. Plan a shift on an earlier date first.
          </p>
          <div style={{display:"flex",justifyContent:"flex-end"}}>
            <Btn onClick={()=>setCopyNoSrc(false)} variant="primary">OK</Btn>
          </div>
        </Modal>
      )}
      {resetConf&&(
        <Confirm msg={`Reset all staffing for ${fmtDateShort(resetConf)}?`} yesLabel="Reset"
          onYes={()=>resetDay(resetConf)} onNo={()=>setResetConf(null)}/>
      )}
    </div>
  );
}
function RotationModal({ anchor, onSave, onClose }) {
  const [date, setDate] = useState(anchor?.date || todayStr());
  const [unit, setUnit] = useState(anchor?.unit || "1");
  return (
    <Modal title="⚙ Shift Calendar" onClose={onClose} width={380}>
      <p style={{color:C.textSub,fontSize:13,marginTop:0,lineHeight:1.6}}>
        Set a known reference point: pick a date and which unit was on duty that day at 0730.
      </p>
      <div style={{display:"flex",flexDirection:"column",gap:14}}>
        <div>
          <label style={base.lbl}>Reference Date</label>
          <input type="date" style={base.input} value={date} onChange={e=>setDate(e.target.value)}/>
        </div>
        <div>
          <label style={base.lbl}>Unit On Duty That Day</label>
          <div style={{display:"flex",gap:8}}>
            {UNIT_DEFS.map(u=>(
              <button key={u.key} onClick={()=>setUnit(u.key)}
                style={{flex:1,padding:"10px 8px",borderRadius:8,cursor:"pointer",fontWeight:800,fontSize:13,
                  background:unit===u.key?u.bg:"transparent",color:unit===u.key?u.text:u.color,
                  border:`2px solid ${unit===u.key?u.color:C.border}`}}>
                {u.label}
              </button>
            ))}
          </div>
        </div>
        <div style={{display:"flex",gap:10,justifyContent:"flex-end"}}>
          <Btn onClick={onClose} variant="ghost">Cancel</Btn>
          <Btn onClick={()=>onSave({date,unit})} variant="primary">Save</Btn>
        </div>
      </div>
    </Modal>
  );
}

export { TodayTab, PlannerTab, RotationModal, CalibrateCard };
