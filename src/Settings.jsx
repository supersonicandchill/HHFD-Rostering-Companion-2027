import React, { useState, useMemo, useRef, useEffect } from "react";
import * as K from "./lib/core.js";
import { CERT_DEFS, UNIT_DEFS, RANKS, RULES, ABSENCE_DEFS, unitDef, absenceDef, certDef, meetsReq, uid, todayStr, daysBetween, getShiftUnit, getMonthShifts, fmtDateLong, fmtDateShort, emptyDay, escapeHtml, buildSlotMeta, emptyCerts, withRankCerts, assignDisplayNames, sortRoster } from "./lib/core.js";
import { C, Btn, base, SectionTitle, CertChips, UnitBadge, AbsenceBadge, Modal, Confirm, FilterPill, NotesPanel, RecurringDutiesPanel } from "./ui.jsx";

function SettingsTab({ thresholds, setThresholds, duties, setDuties, weeklyDuties, setWeeklyDuties }) {
  const [tMin, setTMin] = useState(String(thresholds.min));
  const [tMax, setTMax] = useState(String(thresholds.max));
  const [saved, setSaved] = useState(false);

  // Duties editing
  const [editDuty,  setEditDuty]  = useState(null); // { id, title, assignedTo } or new
  const [delDuty,   setDelDuty]   = useState(null);

  function saveThresholds() {
    const mn = parseInt(tMin,10), mx = parseInt(tMax,10);
    if(isNaN(mn)||isNaN(mx)||mn<1||mx<mn) return;
    setThresholds({ min:mn, max:mx });
    setSaved(true);
    setTimeout(()=>setSaved(false),2000);
  }

  function saveDuty(duty) {
    if (!duty.title.trim()) return;
    const next = duty.id && duties.find(d=>d.id===duty.id)
      ? duties.map(d=>d.id===duty.id?duty:d)
      : [...duties, {...duty, id:uid()}];
    setDuties(next);
    setEditDuty(null);
  }

  function deleteDuty(id) {
    setDuties(duties.filter(d=>d.id!==id));
    setDelDuty(null);
  }

  function moveDuty(id, dir) {
    const idx = duties.findIndex(d=>d.id===id);
    if(idx<0) return;
    const next = [...duties];
    const swap = idx+dir;
    if(swap<0||swap>=next.length) return;
    [next[idx],next[swap]] = [next[swap],next[idx]];
    setDuties(next);
  }

  return (
    <div style={{padding:14,maxWidth:700}}>

      {/* ── Staffing Thresholds ── */}
      <div style={{...base.card,marginBottom:20}}>
        <div style={{fontSize:14,fontWeight:800,color:C.text,marginBottom:4}}>
          📊 Staffing Thresholds
        </div>
        <div style={{fontSize:12,color:C.textMuted,marginBottom:16,lineHeight:1.6}}>
          The "valid" range shown on the Today and Planner boards. Default is 16–20.
        </div>
        <div style={{display:"flex",gap:16,alignItems:"flex-end",flexWrap:"wrap"}}>
          <div>
            <label style={base.lbl}>Minimum Staffing</label>
            <input style={{...base.input,width:100}} type="number" min={1} max={50} value={tMin}
              onChange={e=>{setTMin(e.target.value);setSaved(false);}}/>
          </div>
          <div>
            <label style={base.lbl}>Maximum Staffing</label>
            <input style={{...base.input,width:100}} type="number" min={1} max={99} value={tMax}
              onChange={e=>{setTMax(e.target.value);setSaved(false);}}/>
          </div>
          <div style={{display:"flex",alignItems:"center",gap:10}}>
            <Btn onClick={saveThresholds} variant="primary">Save Thresholds</Btn>
            {saved && <span style={{color:C.green,fontSize:12,fontWeight:700}}>✓ Saved</span>}
          </div>
        </div>
        {/* Preview badge */}
        <div style={{marginTop:14,display:"flex",gap:10,alignItems:"center"}}>
          <span style={{fontSize:12,color:C.textMuted}}>Preview:</span>
          <span style={{background:C.greenDim,color:C.green,border:`1px solid ${C.greenBorder}`,
            borderRadius:8,padding:"4px 12px",fontSize:12,fontWeight:700}}>
            ✓ VALID — {tMin}–{tMax} on duty
          </span>
        </div>
      </div>

      {/* ── Recurring Duties ── */}
      <div style={{...base.card}}>
        <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:4}}>
          <div style={{fontSize:14,fontWeight:800,color:C.text}}>🔁 Recurring Duties</div>
          <Btn onClick={()=>setEditDuty({id:"",title:"",assignedTo:""})} variant="primary" size="sm">+ Add Duty</Btn>
        </div>
        <div style={{fontSize:12,color:C.textMuted,marginBottom:16,lineHeight:1.6}}>
          These duties auto-appear on every shift board and print on the staffing sheet.
          Use them for standing assignments, weekly tasks, or recurring reminders.
        </div>

        {duties.length===0 && (
          <div style={{background:C.bg2,border:`1px solid ${C.border}`,borderRadius:8,
            padding:"20px 0",textAlign:"center",color:C.textMuted,fontSize:13}}>
            No recurring duties yet. Add one above.
          </div>
        )}

        <div style={{display:"flex",flexDirection:"column",gap:8}}>
          {duties.map((d,i)=>(
            <div key={d.id} style={{display:"flex",gap:10,alignItems:"center",
              background:C.bg2,border:`1px solid ${C.border}`,borderRadius:10,padding:"10px 14px"}}>
              {/* Reorder controls */}
              <div style={{display:"flex",flexDirection:"column",gap:2,flexShrink:0}}>
                <button onClick={()=>moveDuty(d.id,-1)} disabled={i===0}
                  style={{background:"none",border:"none",color:i===0?C.textMuted:C.textSub,cursor:i===0?"default":"pointer",
                    fontSize:12,padding:"0 2px",lineHeight:1}}>▲</button>
                <button onClick={()=>moveDuty(d.id,1)} disabled={i===duties.length-1}
                  style={{background:"none",border:"none",color:i===duties.length-1?C.textMuted:C.textSub,
                    cursor:i===duties.length-1?"default":"pointer",fontSize:12,padding:"0 2px",lineHeight:1}}>▼</button>
              </div>
              <div style={{flex:1,minWidth:0}}>
                <div style={{fontSize:13,fontWeight:700,color:C.text}}>{d.title}</div>
                {d.assignedTo && (
                  <div style={{fontSize:11,color:C.textSub,marginTop:2}}>{d.assignedTo}</div>
                )}
              </div>
              <Btn onClick={()=>setEditDuty({...d})} variant="secondary" size="sm">✎</Btn>
              <Btn onClick={()=>setDelDuty(d)} variant="danger" size="sm">✕</Btn>
            </div>
          ))}
        </div>
      </div>

      {/* Duty editor modal */}
      {editDuty && (
        <Modal title={editDuty.id?"Edit Duty":"Add Recurring Duty"} onClose={()=>setEditDuty(null)} width={420}>
          <div style={{display:"flex",flexDirection:"column",gap:16}}>
            <div>
              <label style={base.lbl}>Duty Title</label>
              <input style={base.input} value={editDuty.title}
                onChange={e=>setEditDuty(p=>({...p,title:e.target.value}))}
                placeholder="e.g. Hose testing — Station 22"/>
            </div>
            <div>
              <label style={base.lbl}>Assigned To / Notes (optional)</label>
              <input style={base.input} value={editDuty.assignedTo ?? ""}
                onChange={e=>setEditDuty(p=>({...p,assignedTo:e.target.value}))}
                placeholder="e.g. Engine 22 crew, or leave blank"/>
            </div>
            <div style={{display:"flex",gap:10,justifyContent:"flex-end"}}>
              <Btn onClick={()=>setEditDuty(null)} variant="ghost">Cancel</Btn>
              <Btn onClick={()=>saveDuty(editDuty)} variant="primary" disabled={!editDuty.title.trim()}>
                {editDuty.id?"Save Changes":"Add Duty"}
              </Btn>
            </div>
          </div>
        </Modal>
      )}

      {delDuty && (
        <Confirm msg={`Remove "${delDuty.title}" from recurring duties?`}
          yesLabel="Remove" yesVariant="danger"
          onYes={()=>deleteDuty(delDuty.id)} onNo={()=>setDelDuty(null)}/>
      )}

      {/* ── Weekly Duties ── */}
      <div style={{...base.card, marginTop:20}}>
        <div style={{fontSize:14,fontWeight:800,color:C.text,marginBottom:4}}>📅 Weekly Duties</div>
        <div style={{fontSize:12,color:C.textMuted,marginBottom:16,lineHeight:1.6}}>
          Assign a recurring task to each day of the week. Shows on the print-out alongside daily duties,
          with today's day highlighted.
        </div>
        <div style={{display:"grid",gridTemplateColumns:"repeat(7,1fr)",gap:8}}>
          {["sun","mon","tue","wed","thu","fri","sat"].map((day,i) => {
            const labels = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
            const todayDow = new Date().getDay();
            const isToday = i === todayDow;
            return (
              <div key={day}>
                <label style={{...base.lbl,
                  color:isToday?C.accent:C.textMuted,
                  marginBottom:5,
                  display:"block",
                  textAlign:"center",
                }}>
                  {labels[i]}{isToday?" ●":""}
                </label>
                <textarea
                  value={weeklyDuties?.[day] ?? ""}
                  onChange={e=>setWeeklyDuties({...weeklyDuties,[day]:e.target.value})}
                  placeholder="—"
                  rows={3}
                  style={{...base.input, resize:"vertical", fontSize:11, lineHeight:1.5,
                    fontFamily:"inherit", textAlign:"center", padding:"6px 4px",
                    borderColor: isToday ? C.accent+"80" : undefined,
                  }}
                />
              </div>
            );
          })}
        </div>
        <div style={{marginTop:10,fontSize:11,color:C.textMuted}}>
          Changes save automatically.
        </div>
      </div>
    </div>
  );
}

export { SettingsTab };
