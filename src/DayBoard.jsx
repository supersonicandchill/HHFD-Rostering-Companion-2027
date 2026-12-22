import React, { useState, useMemo, useRef, useEffect } from "react";
import * as K from "./lib/core.js";
import { CERT_DEFS, UNIT_DEFS, RANKS, RULES, ABSENCE_DEFS, unitDef, absenceDef, certDef, meetsReq, uid, todayStr, daysBetween, getShiftUnit, getMonthShifts, fmtDateLong, fmtDateShort, emptyDay, escapeHtml, buildSlotMeta, emptyCerts, withRankCerts, assignDisplayNames, sortRoster } from "./lib/core.js";
import { C, Btn, base, SectionTitle, CertChips, UnitBadge, AbsenceBadge, Modal, Confirm, FilterPill, NotesPanel, RecurringDutiesPanel } from "./ui.jsx";

import { rotationAssignFor, applyRotation, wouldReplace } from "./lib/rotation.js";
import { dutyCount, bullpenList, addToDuty, sendToBullpen, removeFromDuty, toggleFloat, moveFloat, cycleHalf, halfLabel, fillFromFloats, fmtCount, seatedIds, normalizeSplit, splitSeat, unsplitSeat, setSecondRider, clearSecondRider, setSplitNote } from "./lib/bullpen.js";
import { SEAT_TAGS, tagLabel, placementMap, seatTagOf, setSeatTag, pruneTags } from "./lib/placement.js";
import { getLogoSync } from "./lib/logo.js";
// Did the drag really leave this zone? The touch-drag library does not set relatedTarget, so fall back to the pointer position.
// (Clearing the hover on every move between child elements made the drop flicker and fail on touch screens.)
function leftZone(ev) {
  const z = ev.currentTarget, rt = ev.relatedTarget;
  if (rt) return !z.contains(rt);
  const x = ev.clientX, y = ev.clientY;
  if (x || y) { const r = z.getBoundingClientRect(); return x < r.left || x > r.right || y < r.top || y > r.bottom; }
  return false;
}

function DayBoard({ roster, stations, dayState, onChange: onChangeRaw, shiftUnitKey, compact, duties, thresholds, weeklyDuties, rotationDoc, rotationDate }) {
  const dragEmpId = useRef(null);
  const [dragOver, setDragOver] = useState(null);

  const onChange = (d)=>onChangeRaw(pruneTags(normalizeSplit(d)));
  const { onDuty: onDutyIds, assignments, notes } = dayState;
  const splitMap = dayState.split || {};
  const tMin = thresholds?.min ?? 16;
  const tMax = thresholds?.max ?? 20;

  const slotMeta      = useMemo(()=>buildSlotMeta(stations),[stations]);
  const assignedSet   = useMemo(()=>seatedIds(normalizeSplit(dayState)),[dayState]);
  const placeOf       = useMemo(()=>placementMap(normalizeSplit(dayState), stations),[dayState,stations]);
  const onDutyList    = useMemo(()=>roster.filter(e=>onDutyIds.includes(e.id)),[roster,onDutyIds]);
  // The Float Bullpen: on duty, not seated. It counts toward staffing, same as seated people.
  const availableList = useMemo(()=>bullpenList(dayState, roster),[dayState,roster]);
  const halfMap = dayState.half || {};
  const floatIds = dayState.floats || [];

  const count    = dutyCount(dayState, roster);
  const countOK  = count>=tMin && count<=tMax;

  const [rosterQ,   setRosterQ]   = useState("");
  const [certFilt,  setCertFilt]  = useState(null);
  const [unitFilt,  setUnitFilt]  = useState(null);
  const [resetConf, setResetConf] = useState(false);

  const filteredRoster = roster.filter(e=>{
    if(rosterQ&&!e.name.toLowerCase().includes(rosterQ.toLowerCase())) return false;
    if(certFilt&&!e.certs[certFilt]) return false;
    if(unitFilt&&e.unit!==unitFilt) return false;
    return true;
  });

  function onDragStart(e, empId) {
    const emp=roster.find(r=>r.id===empId);
    if(emp?.absence) { e.preventDefault(); return; }
    dragEmpId.current = empId;
    e.dataTransfer.effectAllowed = "move";
  }
  function onSlotDragOver(e, slotId, slot) {
    e.preventDefault();
    const empId = dragEmpId.current;
    if(!empId) return;
    const emp = roster.find(r=>r.id===empId);
    if(!emp) return;
    if(slot.requiredCert && !meetsReq(emp, slot.requiredCert)) { e.dataTransfer.dropEffect="none"; return; }
    e.dataTransfer.dropEffect = "move";
    setDragOver(slotId);
  }
  // Seat a person. Seating them moves them out of any other seat.
  function assignToSlot(empId, slotId, slot) {
    const emp = roster.find(r=>r.id===empId);
    if(!emp || emp.absence) return;
    if(slot.requiredCert && !meetsReq(emp, slot.requiredCert)) return;
    const nextOnDuty = onDutyIds.includes(empId) ? onDutyIds : [...onDutyIds, empId];
    const nextAssign = {...assignments};
    Object.keys(nextAssign).forEach(k=>{
      if(nextAssign[k]===empId) nextAssign[k]=null;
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
  function setSecondRider0(empId) {
    const emp = roster.find(r=>r.id===empId);
    if(!emp || emp.absence || !picker) return;
    onChange(setSecondRider(dayState, picker.slotId, empId));
  }

  // ── Fill from rotation: seats the people typed in on the Rotations tab for THIS date. Only when tapped.
  // Each station keeps its own rotation, so Fill can run for ONE station or for all of them.
  const [rotScope, setRotScope] = useState("all");
  const scopeId = rotScope==="all" || stations.some(st=>st.id===rotScope) ? rotScope : "all";
  const scopeStations = useMemo(()=> scopeId==="all" ? stations : stations.filter(st=>st.id===scopeId), [stations, scopeId]);
  const rot = useMemo(()=> rotationDoc && rotationDate ? rotationAssignFor(rotationDoc, rotationDate, scopeStations) : { assign:{}, duplicates:[], floats:[] }, [rotationDoc, rotationDate, scopeStations]);
  const rotPerStation = useMemo(()=> stations.map(st=>({ st, n: rotationDoc && rotationDate ? (()=>{ const r=rotationAssignFor(rotationDoc, rotationDate, [st]); return Object.keys(r.assign).length + r.floats.length; })() : 0 })), [rotationDoc, rotationDate, stations]);
  const rotCount = Object.keys(rot.assign).length + rot.floats.length;
  const [rotConf, setRotConf] = useState(false);
  const [rotReport, setRotReport] = useState(null);
  function runRotation() {
    const res = applyRotation(dayState, rot.assign, roster, scopeStations, rot.floats);
    onChange(res.next); setRotConf(false);
    setRotReport({ ...res, dupNames: rot.duplicates.map(d=>roster.find(e=>e.id===d.empId)?.name||"someone") });
  }
  function requestRotation() { if(!rotCount) return; if(wouldReplace(dayState, rot.assign)>0) setRotConf(true); else runRotation(); }
  const scopeLabel = scopeId==="all" ? "all stations" : (stations.find(st=>st.id===scopeId)?.label || "this station");
  const rotTitle = rotCount ? `Seat the people entered on the Rotations tab for ${scopeLabel} on this date` : `Nothing is entered on the Rotations tab for ${scopeLabel} on this date`;
  function onDragEnd() { dragEmpId.current=null; setDragOver(null); }

  // Removing someone never asks to confirm: it only changes today's board, never the roster.
  function removeFromDutyNow(empId) { onChange(removeFromDuty(dayState, empId)); }
  function sendToBullpenNow(empId) { onChange(sendToBullpen(dayState, empId)); }
  function toggleOnDuty(empId) {
    const emp = roster.find(r=>r.id===empId);
    if(emp?.absence) return;
    if(onDutyIds.includes(empId)) removeFromDutyNow(empId);
    else onChange(addToDuty(dayState, empId));
  }
  const [floatReport, setFloatReport] = useState(null);
  function runFloatFill() {
    const res = fillFromFloats(dayState, roster, stations);
    if(res.placed.length) onChange(res.next);
    setFloatReport({ placed:res.placed.length, left:res.left.length });
  }
  // Dropping a name on the bullpen: a seated person leaves the seat (stays on duty); someone off duty goes on duty.
  function onBullpenDrop(e) {
    e.preventDefault(); setDragOver(null);
    const empId = dragEmpId.current; dragEmpId.current = null;
    const emp = roster.find(r=>r.id===empId);
    if(!emp || emp.absence) return;
    onChange(sendToBullpen(dayState, empId));
  }

  function updateNotes(val) {
    onChange({ ...dayState, notes: val });
  }

  function unitOK(unit) {
    return unit.slots.filter(sl => {
      const empId = assignments[sl.id];
      return empId && roster.find(e => e.id === empId);
    }).length >= unit.minSlots;
  }

  const certCounts = useMemo(()=>{
    const c={}; CERT_DEFS.forEach(cd=>{c[cd.key]=onDutyList.filter(e=>e.certs[cd.key]).length;});
    return c;
  },[onDutyList]);

  const shiftUD = unitDef(shiftUnitKey);

  function doPrint() {
    const w=window.open("","_blank");
    if(!w){ alert("Print blocked — please allow popups for this page and try again."); return; }

    const today      = rotationDate || todayStr();   // the date on screen (today, or the date picked on Today / the Planner)
    const dateLong   = fmtDateLong(today);
    const unitLabel  = shiftUD ? shiftUD.label : "";
    const logoSrc    = RULES.print?.logo === false ? null : getLogoSync();
    const logoHtml   = logoSrc ? `<img src="${logoSrc}" alt="" style="height:38px;width:38px;object-fit:contain"/>` : "";
    const ud0 = { color:"#222222", bg:"#ffffff", text:"#111111" };   // lines and text stay black
    const tint = shiftUD?.border || "#cccccc";   // only the apparatus title bands take the unit color: a light tint, so a black-and-white print still reads
    const generated  = new Date().toLocaleString("en-US",{month:"short",day:"numeric",year:"numeric",hour:"numeric",minute:"2-digit"});

    // Apparatus sections — each station is a row of unit cards
    let apparatusHtml = "";
    stations.forEach(st => {
      let unitCards = "";
      st.units.forEach(u => {
        const ok = unitOK(u);
        let rows = "";
        u.slots.forEach(sl => {
          const emp = roster.find(e => e.id === assignments[sl.id]);
          const spx = emp ? (dayState.split||{})[sl.id] : null;
          const emp2x = spx?.id2 ? roster.find(e => e.id === spx.id2) : null;
          const printTag = emp ? seatTagOf(dayState, sl.id) : null;
          const displayName = emp ? escapeHtml(emp.name) + (printTag ? ` <span style="font-size:8px;font-weight:700">[${escapeHtml(tagLabel(printTag))}]</span>` : "") + (spx ? " / " + (emp2x ? escapeHtml(emp2x.name) : "(2nd rider open)") : "") + (spx && spx.note ? `<div style="font-size:8px;color:#555">${escapeHtml(spx.note)}</div>` : "") : "";
          rows += `<tr class="${emp?'filled':'open-row'}">
            <td class="pos-label">${escapeHtml(sl.label)}</td>
            <td class="pos-name">${displayName || '<span class="dash">—</span>'}</td>
          </tr>`;
        });
        unitCards += `<div class="unit-card ${ok?"ok":"open"}">
          <div class="unit-hdr">
            <span class="unit-name">${escapeHtml(u.label)}</span>
            <span class="unit-pill ${ok?"pill-ok":"pill-open"}">${ok?"✓":"○"}</span>
          </div>
          <table><tbody>${rows}</tbody></table>
        </div>`;
      });
      apparatusHtml += `<div class="station-block">
        <div class="station-rule"><span class="station-name">${escapeHtml(st.label)}</span></div>
        <div class="unit-grid">${unitCards}</div>
      </div>`;
    });

    // Days off: people on this shift who are marked off on the Roster. The flag has no dates, so it is only
    // printed for TODAY's sheet (on another date it could be wrong).
    let daysOffHtml = "";
    if (today === todayStr() && shiftUnitKey) {
      const off = roster.filter(e => e.absence && e.unit === shiftUnitKey).sort((a,b)=>(a.name||"").localeCompare(b.name||""));
      if (off.length) {
        const pills = off.map(e => `<span class="name-pill">${escapeHtml(e.name)} · ${escapeHtml(absenceDef(e.absence)?.label || e.absence)}</span>`).join("");
        daysOffHtml = `<div class="bottom-section">
        <div class="bottom-label">Days Off &nbsp;<span class="bottom-count">${off.length}</span></div>
        <div class="name-pills">${pills}</div>
      </div>`;
      }
    }

    // Recurring duties
    let dutiesHtml = "";
    if (duties && duties.length > 0) {
      const rows = duties.map(d =>
        `<div class="duty-row">
          <span class="duty-title">${escapeHtml(d.title)}</span>
          ${d.assignedTo ? `<span class="duty-assign">${escapeHtml(d.assignedTo)}</span>` : ""}
        </div>`
      ).join("");
      dutiesHtml = `<div class="duties-block"><div class="duties-label">📋 Daily Duties</div>${rows}</div>`;
    }

    // Weekly duties
    const DOW_KEYS = ["sun","mon","tue","wed","thu","fri","sat"];
    const DOW_LABELS = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
    const todayDow = new Date(today+"T12:00:00").getDay(); // 0=Sun
    let weeklyHtml = "";
    if (weeklyDuties && DOW_KEYS.some(k => weeklyDuties[k]?.trim())) {
      const cells = DOW_KEYS.map((k, i) => {
        const isToday = i === todayDow;
        const val = weeklyDuties[k] || "";
        return `<div class="wd-cell ${isToday?"wd-today":""}">
          <div class="wd-dow">${DOW_LABELS[i]}</div>
          <div class="wd-val">${val ? escapeHtml(val) : '<span class="wd-empty">—</span>'}</div>
        </div>`;
      }).join("");
      weeklyHtml = `<div class="weekly-block"><div class="duties-label">📅 Weekly Duties</div><div class="wd-grid">${cells}</div></div>`;
    }

    // Shift notes print at the top of the Notes box; the rest of the box stays blank for handwriting
    let shiftNotesInBox = "";
    if (notes && notes.trim() && RULES.print?.notes !== false) {
      const noteLines = notes.split("\n").reduce((n, l) => n + Math.max(1, Math.ceil(l.length / 105)), 0);
      shiftNotesInBox = `<div class="notes-typed${noteLines > 12 ? " notes-long" : ""}">${escapeHtml(notes)}</div>`;
    }

    const h = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8"/>
<title>HHFD Staffing · ${escapeHtml(dateLong)}</title>
<style>
*{box-sizing:border-box;margin:0;padding:0;}
html,body{ background:#fff; }
body{ font-family:Arial,Helvetica,sans-serif; color:#111; font-size:12px; height:8.9in; overflow:hidden; display:flex; flex-direction:column; }
.page-header{ display:flex; justify-content:space-between; align-items:flex-end; border-bottom:2.5px solid ${ud0.color}; padding-bottom:6px; margin-bottom:8px; }
.dept{ font-size:17px; font-weight:800; letter-spacing:.4px; text-transform:uppercase; }
.doc-sub{ font-size:10px; letter-spacing:2px; text-transform:uppercase; color:#555; margin-top:2px; }
.hdr-right{ text-align:right; }
.hdr-date{ font-size:14px; font-weight:800; }
.hdr-unit{ display:inline-block; margin-top:2px; font-size:10px; font-weight:800; color:#111; border:1.5px solid #222; padding:0 8px; border-radius:9px; }
.hdr-count{ font-size:10px; color:#444; margin-top:2px; }
.station-block{ margin-bottom:7px; break-inside:avoid; }
.station-rule{ border-bottom:1.5px solid #999; margin-bottom:4px; }
.station-name{ font-size:11px; font-weight:800; letter-spacing:1.6px; text-transform:uppercase; color:#222; }
.unit-grid{ display:grid; grid-template-columns:repeat(3,1fr); gap:6px; }
.unit-card{ border:1.5px solid ${ud0.color}; border-radius:5px; overflow:hidden; break-inside:avoid; }
.unit-card.open{ border-style:dashed; }
.unit-hdr{ display:flex; justify-content:space-between; align-items:center; background:${tint}; border-bottom:1.5px solid ${ud0.color}; padding:3px 7px; }
.unit-name{ font-size:11px; font-weight:800; color:#000; }
.unit-pill{ font-size:9px; font-weight:800; color:${ud0.text}; }
.unit-card table{ width:100%; border-collapse:collapse; }
.unit-card td{ padding:3px 7px; font-size:11px; vertical-align:middle; border-bottom:1px solid #ddd; }
.unit-card tr:last-child td{ border-bottom:none; }
.pos-label{ width:42%; color:#555; font-size:9.5px; }
.pos-name{ font-weight:700; }
.dash{ color:#bbb; font-weight:400; }
.bottom-section{ margin-top:6px; padding-top:5px; border-top:1px solid #bbb; break-inside:avoid; }
.bottom-label{ font-size:10px; font-weight:800; letter-spacing:1.3px; text-transform:uppercase; color:#222; margin-bottom:3px; }
.bottom-count{ font-weight:600; color:#666; }
.name-pills{ display:flex; flex-wrap:wrap; gap:4px; }
.name-pill{ border:1px solid ${ud0.color}; border-radius:9px; padding:1px 8px; font-size:11px; font-weight:600; }
.notes-body{ font-size:11px; line-height:1.45; white-space:pre-wrap; border-left:3px solid ${ud0.color}; padding-left:7px; }
.duties-strip{ display:grid; grid-template-columns:1fr 1fr; gap:8px; margin-top:6px; break-inside:avoid; }
.duties-label{ font-size:10px; font-weight:800; letter-spacing:1px; text-transform:uppercase; margin-bottom:2px; }
.duties-block,.weekly-block{ border:1px solid #bbb; border-radius:5px; padding:4px 7px; font-size:10px; }
.duty-row:not(:last-child){ border-bottom:1px solid #ddd; padding-bottom:2px; margin-bottom:2px; }
.duty-title{ font-weight:700; }
.duty-assign{ color:#444; margin-left:4px; }
.wd-grid{ display:grid; grid-template-columns:repeat(7,1fr); gap:2px; }
.wd-cell{ border:1px solid #ccc; border-radius:3px; padding:1px 3px; text-align:center; }
.wd-today{ background:${ud0.color}; border-color:${ud0.color}; }
.wd-today .wd-dow,.wd-today .wd-val{ color:#fff; }
.wd-dow{ font-size:7px; font-weight:800; text-transform:uppercase; color:#555; }
.wd-val{ font-size:8px; font-weight:600; word-break:break-word; min-height:10px; }
.wd-empty{ color:#bbb; }
/* the notes area takes whatever page is left, ruled like paper */
.notes-area{ flex:1 1 0; min-height:0; margin-top:8px; display:flex; flex-direction:column; border:1.5px solid ${ud0.color}; border-radius:5px; overflow:hidden; }
.notes-area-hdr{ background:${ud0.bg}; border-bottom:1.5px solid ${ud0.color}; padding:3px 8px; font-size:10px; font-weight:800; letter-spacing:1.4px; text-transform:uppercase; color:${ud0.text}; }
.notes-typed{ font-size:11px; line-height:24px; white-space:pre-wrap; padding:0 8px; }
.notes-long{ font-size:9px; line-height:12px; }
.notes-lines{ flex:1; overflow:hidden; position:relative; }
.notes-rule{ height:24px; border-bottom:1px solid #c9c9c9; }
.page-footer{ margin-top:5px; display:flex; justify-content:space-between; font-size:8px; color:#888; }
@page{ margin:1in; size:letter portrait; }
@media print{ body{ height:8.9in; -webkit-print-color-adjust:exact; print-color-adjust:exact; } }
</style>
</head>
<body>

<div id="top">
<div class="page-header">
  <div style="display:flex;align-items:center;gap:9px">
    ${logoHtml}
    <div>
      <div class="dept">Huber Heights Division of Fire</div>
      <div class="doc-sub">Daily Staffing Report</div>
    </div>
  </div>
  <div class="hdr-right">
    <div class="hdr-date">${dateLong}</div>
    ${unitLabel ? `<div class="hdr-unit">${unitLabel}</div>` : ""}
    <div class="hdr-count">${count} Personnel On Duty</div>
  </div>
</div>

${apparatusHtml}
${daysOffHtml}
${(dutiesHtml || weeklyHtml) ? `<div class="duties-strip">${dutiesHtml || "<div></div>"}${weeklyHtml || "<div></div>"}</div>` : ""}
</div>



<div class="notes-area"><div class="notes-area-hdr">Notes</div><div class="notes-lines"><div style="position:absolute;inset:0">${"<div class=\"notes-rule\"></div>".repeat(40)}</div><div style="position:relative">${shiftNotesInBox}</div></div></div>

<div class="page-footer">
  <span>Huber Heights Division of Fire &nbsp;·&nbsp; Daily Staffing</span>
  <span>Generated ${generated}</span>
</div>

<script>
// One page, always. The Notes box takes whatever is left under the staffing. If the staffing grows so much that
// the box would drop below about 1.2 inches, shrink the staffing part a little until it fits.
window.onload=()=>{
  const top=document.getElementById("top"), box=document.querySelector(".notes-area"), foot=document.querySelector(".page-footer");
  const need=1.2*96; let z=1;
  const free=()=>document.body.clientHeight-top.getBoundingClientRect().height-foot.getBoundingClientRect().height-16;
  const typed=document.querySelector(".notes-typed"), lines=document.querySelector(".notes-lines");
  const clipped=()=>typed && typed.scrollHeight>lines.clientHeight+1;
  while((free()<need || clipped()) && z>0.55){ z-=0.03; top.style.zoom=z; }
  if(clipped()){ const m=document.createElement("span"); m.textContent="  (notes cut off: see them in the app)"; m.style.cssText="font-weight:400;letter-spacing:0;text-transform:none;color:#555"; document.querySelector(".notes-area-hdr").appendChild(m); }
  window.print();
};
<\/script>
<\/body>
<\/html>`;


    w.document.write(h); w.document.close();
  }

  return (
    <div className="board-grid" style={{ display:"grid", gridTemplateColumns:compact?"260px 1fr":"310px 1fr", gap:16, padding:compact?0:4 }}>
      {/* ── LEFT: Roster panel ── */}
      <div className="board-left" style={{ display:"flex", flexDirection:"column", gap:12 }}>
        {/* Status hero card */}
        <div style={{ background: countOK
          ? C.greenDim
          : C.redDim,
          border:`2px solid ${countOK?C.greenBorder:C.redBorder}`,
          borderRadius:14, padding:"14px 16px",
          boxShadow: countOK ? C.staffedGlow : "none" }}>
          <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:8 }}>
            <div>
              <div style={{ display:"flex", alignItems:"baseline", gap:6 }}>
                <span style={{ fontSize:42, fontWeight:900, color:countOK?C.green:C.red, lineHeight:1,
                  }}>{fmtCount(count)}</span>
                <span style={{ color:C.textMuted, fontSize:12, fontWeight:600 }}>on duty</span>
              </div>
              <div style={{ fontSize:10, color:C.textMuted, marginTop:2 }}>Target: {tMin} – {tMax}</div>
            </div>
            <div style={{ textAlign:"right", display:"flex", flexDirection:"column", gap:5, alignItems:"flex-end" }}>
              <div style={{ fontSize:13, fontWeight:800, color:countOK?C.green:C.red,
                background:countOK?C.greenDim:C.redDim, border:`1px solid ${countOK?C.greenBorder:C.redBorder}`,
                borderRadius:8, padding:"4px 10px" }}>
                {countOK ? "✓ VALID" : "⚠ INVALID"}
              </div>
              {shiftUD && <UnitBadge unitKey={shiftUnitKey}/>}
            </div>
          </div>
          {count>0 && (
            <div style={{ display:"flex", flexWrap:"wrap", gap:5 }}>
              {CERT_DEFS.map(c=>(
                <span key={c.key} style={{ background:"#FFFFFF", color:c.color,
                  border:`1px solid ${c.color}70`, borderRadius:6, padding:"3px 8px",
                  fontSize:11, fontWeight:700 }}>
                  {c.label} {certCounts[c.key]}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Float Bullpen: on duty, not seated. Counts toward staffing. */}
        <div data-bullpen="1" onDragEnter={e=>e.preventDefault()} onDragOver={e=>{e.preventDefault(); if(dragEmpId.current) setDragOver("bullpen");}} onDragLeave={ev=>{if(leftZone(ev))setDragOver(p=>p==="bullpen"?null:p);}} onDrop={onBullpenDrop}
          style={{ background:C.amberDim, border:`${dragOver==="bullpen"?2:1}px ${dragOver==="bullpen"?"dashed":"solid"} ${C.amberBorder}`, borderRadius:12, padding:"11px 13px" }}>
          <div style={{ display:"flex", alignItems:"center", gap:8, marginBottom:4 }}>
            <div style={{ fontSize:11, fontWeight:800, color:C.amber, letterSpacing:.8, flex:1 }}>
              FLOAT BULLPEN <span data-bullpen-count="1">({availableList.length})</span>
            </div>
            {floatIds.length>0 && availableList.length>0 && <Btn onClick={runFloatFill} variant="secondary" size="sm" title="Seat the floats, Float 1 first, into the first empty seat each one qualifies for">Seat floats</Btn>}
          </div>
          <div style={{ fontSize:10, color:C.textSub, marginBottom:8 }}>
            On duty, waiting for a seat. They count toward staffing. Drag a name here to take it off a seat; drag it onto a seat to place it. ⚑ marks a float; ▲▼ sets which float goes first.
          </div>
          {floatReport && <div data-float-report="1" style={{ fontSize:11, color:C.navy, marginBottom:6 }}>{floatReport.placed} float(s) seated{floatReport.left>0?`, ${floatReport.left} had no open seat they qualify for`:""}. <button type="button" onClick={()=>setFloatReport(null)} style={{ background:"none", border:"none", color:C.teal, textDecoration:"underline", cursor:"pointer", fontSize:11 }}>dismiss</button></div>}
          {availableList.length===0 && <div style={{ fontSize:11, color:C.textMuted, padding:"4px 0" }}>Empty. Add people from the roster below, or drag someone here.</div>}
          <div style={{ display:"flex", flexDirection:"column", gap:3 }}>
            {availableList.map(e=>{
              const ud=unitDef(e.unit); const fi=floatIds.indexOf(e.id); const isFloat=fi>=0; const hv=halfMap[e.id];
              const sm = { minWidth:30, minHeight:30, borderRadius:6, border:`1px solid ${C.border}`, background:C.bg1, color:C.textSub, fontWeight:800, fontSize:12, cursor:"pointer", padding:0 };
              return (
                <div key={e.id} data-bullpen-row={e.id} draggable onDragStart={ev=>onDragStart(ev,e.id)} onDragEnd={onDragEnd}
                  style={{ display:"flex", alignItems:"center", gap:5, padding:"5px 8px", borderRadius:7, cursor:"grab", userSelect:"none",
                    background:ud?ud.bg:C.bg3, border:`1px solid ${ud?ud.border:C.border}` }}>
                  {ud && <div style={{ width:3, height:20, borderRadius:2, background:ud.color, flexShrink:0 }}/>}
                  <span style={{ fontSize:12, fontWeight:600, color:ud?ud.text:C.text, flex:1, minWidth:0, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>
                    {isFloat && <b style={{ color:C.amber, marginRight:4 }}>F{fi+1}</b>}{e.name}{hv && <b style={{ color:C.amber, marginLeft:5, fontSize:10 }}>{halfLabel(hv)}</b>}
                  </span>
                  {isFloat && <button type="button" style={sm} title="Higher priority" aria-label={`Move ${e.name} up`} onClick={()=>onChange(moveFloat(dayState,e.id,-1))} disabled={fi===0}>▲</button>}
                  {isFloat && <button type="button" style={sm} title="Lower priority" aria-label={`Move ${e.name} down`} onClick={()=>onChange(moveFloat(dayState,e.id,1))} disabled={fi===floatIds.length-1}>▼</button>}
                  <button type="button" data-float-btn={e.id} style={{ ...sm, background:isFloat?C.amberDim:C.bg1, color:isFloat?C.amber:C.textMuted, borderColor:isFloat?C.amberBorder:C.border }} title={isFloat?"Not a float":"Flag as a float"} onClick={()=>onChange(toggleFloat(dayState,e.id))}>⚑</button>
                  <button type="button" data-half-btn={e.id} style={{ ...sm, background:hv?C.amberDim:C.bg1, color:hv?C.amber:C.textMuted, borderColor:hv?C.amberBorder:C.border }} title="Half shift: tap to cycle full, first half, second half" onClick={()=>onChange(cycleHalf(dayState,e.id))}>½</button>
                  <button type="button" data-offduty-btn={e.id} style={{ ...sm, color:C.red, borderColor:C.redBorder }} title="Take off today's duty list (stays on the roster)" aria-label={`Take ${e.name} off duty`} onClick={()=>removeFromDutyNow(e.id)}>✕</button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Full roster */}
        <div style={{ ...base.card, padding:13 }}>
          <div style={{ fontSize:11, fontWeight:800, color:C.textMuted, textTransform:"uppercase",
            letterSpacing:1.2, marginBottom:9 }}>
            Roster <span style={{ color:C.textMuted, fontWeight:400 }}>— click ✓ or drag to board</span>
          </div>
          <div data-roster-summary="1" style={{ fontSize:11, color:C.textSub, marginBottom:8 }}>
            {onDutyList.length} on duty · {onDutyList.filter(e=>placeOf[e.id]).length} seated · {availableList.length} waiting for a seat
          </div>
          <input style={{ ...base.input, marginBottom:9 }} placeholder="Search name…"
            value={rosterQ} onChange={e=>setRosterQ(e.target.value)}/>
          <div style={{ fontSize:9, fontWeight:800, color:C.textMuted, textTransform:"uppercase",
            letterSpacing:1, marginBottom:5 }}>Filter by Cert</div>
          <div style={{ display:"flex", gap:4, flexWrap:"wrap", marginBottom:8 }}>
            <FilterPill label="All" active={!certFilt&&!unitFilt} color={C.textSub}
              onClick={()=>{setCertFilt(null);setUnitFilt(null);}}/>
            {CERT_DEFS.map(c=>(
              <FilterPill key={c.key} label={c.label} active={certFilt===c.key} color={c.color}
                onClick={()=>{setCertFilt(p=>p===c.key?null:c.key);setUnitFilt(null);}}/>
            ))}
          </div>
          <div style={{ fontSize:9, fontWeight:800, color:C.textMuted, textTransform:"uppercase",
            letterSpacing:1, marginBottom:5 }}>Filter by Unit</div>
          <div style={{ display:"flex", gap:4, flexWrap:"wrap", marginBottom:9 }}>
            {UNIT_DEFS.map(u=>(
              <FilterPill key={u.key} label={u.label} active={unitFilt===u.key} color={u.color}
                onClick={()=>{setUnitFilt(p=>p===u.key?null:u.key);setCertFilt(null);}}/>
            ))}
          </div>
          <div style={{ maxHeight:compact?220:310, overflowY:"auto", display:"flex", flexDirection:"column", gap:3 }}>
            {filteredRoster.map(emp=>{
              const onDuty   = onDutyIds.includes(emp.id);
              const assigned = assignedSet.has(emp.id);
              const absent   = !!emp.absence;
              const ud       = unitDef(emp.unit);
              return (
                <div key={emp.id} data-roster-row={emp.id}
                  draggable={!absent}
                  onDragStart={ev=>onDragStart(ev,emp.id)}
                  onDragEnd={onDragEnd}
                  onClick={()=>!absent&&toggleOnDuty(emp.id)}
                  style={{ display:"flex", alignItems:"center", gap:7, padding:"6px 9px",
                    borderRadius:7, cursor:absent?"default":"pointer",
                    background: absent ? C.bg1 : onDuty ? (ud?ud.bg:C.greenDim) : C.bg1,
                    border:`1px solid ${absent?C.border:onDuty?(ud?ud.border:C.greenBorder):C.border}`,
                    opacity:absent?.4:1, transition:"background .12s,border .12s", userSelect:"none" }}>
                  {ud && !absent && <div style={{ width:3, height:24, borderRadius:2, background:ud.color }}/>}
                  <div style={{ flex:1, minWidth:0 }}>
                    <div style={{ fontSize:12, fontWeight:onDuty?700:400,
                      color:absent?C.textMuted:onDuty?(ud?ud.text:C.green):C.text,
                      whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis" }}>
                      {emp.name}{emp.rank && <span style={{ fontSize:9, fontWeight:600, color:C.textMuted, marginLeft:6 }}>{emp.rank}</span>}
                    </div>
                    <div style={{ marginTop:3 }}>
                      {absent ? <AbsenceBadge absKey={emp.absence}/> : <CertChips certs={emp.certs} secondaryFFIC={emp.secondaryFFIC}/>}
                    </div>
                    {!absent && onDuty && <div data-placed-at={emp.id} style={{ marginTop:3, fontSize:10, fontWeight:700, color:placeOf[emp.id]?C.navy:C.amber }}>{placeOf[emp.id] ? `📌 ${placeOf[emp.id]}` : "⏳ waiting for a seat"}</div>}
                  </div>
                  <div style={{ display:"flex", gap:4, alignItems:"center", flexShrink:0 }}>
                    {ud && !absent && <UnitBadge unitKey={emp.unit} small/>}
                    {!absent && (
                      <span style={{ fontSize:16, fontWeight:700,
                        color: onDuty ? (assigned?C.navy:(ud?ud.text:C.green)) : C.textMuted,
                        lineHeight:1 }}>
                        {onDuty ? (assigned ? "📌" : "✓") : "+"}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
            {filteredRoster.length===0 && (
              <div style={{ color:C.textMuted, fontSize:12, padding:"16px 0", textAlign:"center" }}>No results</div>
            )}
          </div>
        </div>

        {/* Action buttons */}
        {!compact && (
          <div style={{ display:"flex", gap:8, flexWrap:"wrap" }}>
            <Btn onClick={doPrint} variant="secondary" style={{ flex:1, justifyContent:"center" }}>🖨 Print</Btn>
            <Btn onClick={()=>setResetConf(true)} variant="danger" style={{ flex:1, justifyContent:"center" }}>↺ Reset</Btn>
          </div>
        )}
        {compact && (
          <div style={{ display:"flex", gap:8, flexWrap:"wrap" }}>
            <Btn onClick={doPrint} variant="secondary" size="sm">🖨 Print</Btn>
            <Btn onClick={()=>setResetConf(true)} variant="danger" size="sm">↺ Reset Day</Btn>
          </div>
        )}
      </div>

      {/* ── RIGHT: Apparatus + Notes ── */}
      <div className="board-right" style={{ display:"flex", flexDirection:"column", gap:16 }}>

        {/* Top right: the main action for the day */}
        <div style={{ display:"flex", justifyContent:"flex-end", alignItems:"center", gap:10, flexWrap:"wrap" }}>
          <span style={{ fontSize:12, color:C.textSub, fontWeight:600 }}>
            {rotCount ? `${rotCount} seat${rotCount===1?"":"s"} entered for this date` : "Nothing entered on the Rotations tab for this date"}
          </span>
          <select data-fill-scope="1" aria-label="Which station to fill" value={scopeId} onChange={e=>setRotScope(e.target.value)}
            style={{ ...base.input, width:"auto", minHeight:48, fontWeight:800, fontSize:14, paddingRight:28 }}>
            <option value="all">All stations ({rotPerStation.reduce((n,x)=>n+x.n,0)})</option>
            {rotPerStation.map(({st,n})=><option key={st.id} value={st.id}>{st.label} ({n})</option>)}
          </select>
          <button type="button" data-fill-rotation="1" onClick={requestRotation} disabled={!rotCount} title={rotTitle}
            style={{ display:"inline-flex", alignItems:"center", gap:8, padding:"12px 22px", minHeight:48, borderRadius:10,
              border:`2px solid ${rotCount?C.navy:C.border}`, background:rotCount?C.navy:C.bg2, color:rotCount?"#FFFFFF":C.textMuted,
              fontWeight:900, fontSize:15, letterSpacing:.3, cursor:rotCount?"pointer":"not-allowed" }}>
            📋 Fill {scopeId==="all" ? "from rotation" : (stations.find(st=>st.id===scopeId)?.label||"station")+" from rotation"}
          </button>
        </div>

        {onDutyIds.length===0 && shiftUnitKey && (
          <div style={{ background:C.amberDim, border:`1px solid ${C.amberBorder}`, borderRadius:12, padding:"12px 14px",
            display:"flex", alignItems:"center", gap:12, flexWrap:"wrap" }}>
            <div style={{ flex:1, minWidth:200 }}>
              <div style={{ fontWeight:800, fontSize:13, color:C.navy }}>Start the day</div>
              <div style={{ fontSize:12, color:C.textSub, marginTop:2 }}>
                Add people from the roster, or fill from the rotation you entered. You adjust from there.
              </div>
            </div>
          </div>
        )}
        {/* Recurring duties display */}
        <RecurringDutiesPanel duties={duties}/>

        {/* Apparatus drop zones */}
        {stations.map(station=>{
          const realUnits   = station.units;
          const allUnitsOK  = realUnits.every(u=>unitOK(u));
          const someUnitsOK = realUnits.some(u=>unitOK(u));
          return (
            <div key={station.id}
              className={allUnitsOK?"staffed-card":""}
              style={{ background: allUnitsOK
                ? C.staffedBg
                : C.bg1,
                border:`1px solid ${allUnitsOK?C.staffedBorder:station.color+"60"}`,
                borderRadius:14, padding:16,
                boxShadow: "none" }}>
              <div style={{ display:"flex", alignItems:"center", gap:10, marginBottom:14 }}>
                <div style={{ width:5, height:26, borderRadius:3, background:station.color,
                  flexShrink:0 }}/>
                <span style={{ fontWeight:900, fontSize:16, color:C.text, flex:1, letterSpacing:.2 }}>{station.label}</span>
                <span style={{ fontSize:11, fontWeight:800, padding:"4px 10px", borderRadius:8,
                  background: allUnitsOK ? C.greenDim : someUnitsOK ? C.amberDim : C.bg2,
                  color: allUnitsOK ? C.green : someUnitsOK ? C.amber : C.textMuted,
                  border:`1px solid ${allUnitsOK?C.greenBorder:someUnitsOK?C.amberBorder:C.border}` }}>
                  {allUnitsOK ? "✓ All Staffed" : someUnitsOK ? "Partial" : "Open"}
                </span>
              </div>
              <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fill,minmax(190px,1fr))", gap:10 }}>
                {station.units.map(unit=>{
                  const ok = unitOK(unit);
                  return (
                    <div key={unit.id}
                      style={{ background: ok ? C.staffedBg : C.bg0,
                        border:`1px solid ${ok?C.staffedBorder:C.border}`,
                        borderRadius:10, padding:12,
                        boxShadow: "none",
                        transition:"all .3s" }}>
                      <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:8 }}>
                        <span style={{ fontWeight:700, fontSize:12, color:ok?C.green:C.textSub }}>{unit.label}</span>
                        <span style={{ fontSize:10, fontWeight:800,
                          color:ok?C.green:C.textMuted,
                          background:ok?C.greenDim:C.bg2,
                          border:`1px solid ${ok?C.greenBorder:C.border}`,
                          borderRadius:6, padding:"2px 7px" }}>
                          {ok ? "✓ STAFFED" : "OPEN"}
                        </span>
                      </div>
                      <div style={{ display:"flex", flexDirection:"column", gap:5 }}>
                        {unit.slots.map(slot=>{
                          const empId   = assignments[slot.id];
                          const emp     = empId ? roster.find(e=>e.id===empId) : null; // null if deleted
                          const ud      = emp ? unitDef(emp.unit) : null;
                          const cd      = slot.requiredCert ? certDef(slot.requiredCert) : null;
                          const hovering = dragOver===slot.id;
                          const sp = emp ? splitMap[slot.id] : null;
                          const emp2 = sp?.id2 ? roster.find(e=>e.id===sp.id2) : null;
                          return (
                            <div key={slot.id} style={{ display:"flex", flexDirection:"column", gap:4 }}>
                            <div data-seat={slot.id} onClick={()=>setPicker({slotId:slot.id,slot,unitLabel:unit.label,empId:emp?.id||null})}
                              onDragEnter={ev=>ev.preventDefault()}
                              onDragOver={ev=>onSlotDragOver(ev,slot.id,slot)}
                              onDragLeave={ev=>{if(leftZone(ev))setDragOver(null);}}
                              onDrop={ev=>onSlotDrop(ev,slot.id,slot)}
                              style={{ display:"flex", alignItems:"center", gap:6 }}>
                              <div style={{ flex:1,
                                background: hovering ? C.bg4 : emp ? C.bg2 : C.bg1,
                                border:`2px ${hovering?"dashed":"solid"} ${hovering?C.accent:emp?C.borderHi:C.border}`,
                                borderRadius:8, padding:"7px 10px", minHeight:36,
                                display:"flex", alignItems:"center", justifyContent:"space-between",
                                transition:"all .12s",
                                boxShadow: hovering ? `0 0 0 3px ${C.accent}30` : "none",
                                cursor: emp ? "default" : "copy" }}>
                                {emp ? (
                                  <div draggable onDragStart={ev=>onDragStart(ev,emp.id)} onDragEnd={onDragEnd}
                                    style={{ display:"flex", alignItems:"center", flexWrap:"wrap", gap:"2px 6px", minWidth:0, cursor:"grab" }}>
                                    {ud && <div style={{ width:3, height:22, borderRadius:2, background:ud.color, flexShrink:0 }}/>}
                                    <span style={{ fontSize:12, fontWeight:600, color:C.text,
                                      whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis" }}>
                                      {emp.name}
                                    </span>
                                    {ud && <UnitBadge unitKey={emp.unit} small/>}
                                    {(()=>{ const warn = emp.absence ? `Absent: ${absenceDef(emp.absence)?.label||emp.absence}` : (slot.requiredCert && !meetsReq(emp, slot.requiredCert) ? `Lacks ${cd?.label||slot.requiredCert}` : null);
                                      return warn ? <span title={warn} data-seat-warning="1" style={{ flexShrink:0, fontSize:10, fontWeight:800, color:C.amber, background:C.amberDim, border:`1px solid ${C.amberBorder}`, borderRadius:5, padding:"1px 5px" }}>⚠ {warn}</span> : null; })()}
                                    {halfMap[emp.id] && !sp && <span data-half-tag="1" style={{ flexShrink:0, fontSize:10, fontWeight:800, color:C.amber, background:C.amberDim, border:`1px solid ${C.amberBorder}`, borderRadius:5, padding:"1px 5px" }}>{halfLabel(halfMap[emp.id])}</span>}
                                    {seatTagOf(dayState, slot.id) && <span data-seat-tag={slot.id} style={{ flexShrink:0, fontSize:10, fontWeight:800, color:C.navy, background:C.bg3||C.bg2, border:`1px solid ${C.borderHi}`, borderRadius:5, padding:"1px 5px" }}>{tagLabel(seatTagOf(dayState, slot.id))}</span>}
                                  </div>
                                ) : (
                                  <span style={{ position:"relative", fontSize:11, color: hovering ? C.navy : C.textMuted,
                                    fontWeight: hovering ? 700 : 400 }}>
                                    {/* The label and cert tag are NEVER swapped out while dragging: a touch drag tracks the element under the finger, and removing it cancels the drop. The hint is an overlay. */}
                                    <span style={{ opacity: hovering ? 0.2 : 1 }}>
                                      {slot.label}
                                      {cd && <span style={{ color:cd.color, marginLeft:5, fontSize:10, fontWeight:700 }}>[{cd.label}]</span>}
                                    </span>
                                    {hovering && <span style={{ position:"absolute", left:0, top:0, whiteSpace:"nowrap", pointerEvents:"none" }}>📥 Drop here</span>}
                                  </span>
                                )}
                              </div>
                              {emp && (
                                <button type="button" data-split-btn={slot.id} title={sp?"Back to one rider":"Split this seat between two riders (together they cover the 24 hours)"}
                                  onClick={(ev)=>{ev.stopPropagation();onChange(sp?unsplitSeat(dayState,slot.id):splitSeat(dayState,slot.id));}}
                                  style={{ marginRight:4, minWidth:32, minHeight:32, borderRadius:7, border:`1px solid ${sp?C.amberBorder:C.border}`, background:sp?C.amberDim:C.bg1, color:sp?C.amber:C.textMuted, fontWeight:800, fontSize:12, cursor:"pointer" }}>½</button>
                              )}
                              {emp && (
                                <Btn onClick={(ev)=>{ev.stopPropagation();sendToBullpenNow(emp.id);}} variant="danger" size="sm" title="Take out of this seat. They stay on duty in the Float Bullpen."
                                  style={{ padding:"5px 9px" }}>✕</Btn>
                              )}
                            </div>
                            {sp && (
                              <div data-split-block={slot.id} style={{ marginLeft:14, display:"flex", flexDirection:"column", gap:5, borderLeft:`3px solid ${C.amber}`, paddingLeft:8 }}>
                                <div style={{ display:"flex", alignItems:"center", gap:6 }}>
                                  <div data-second-rider={slot.id} role="button" tabIndex={0}
                                    onClick={()=>setPicker({slotId:slot.id,slot,unitLabel:unit.label,empId:sp.id2||null,second:true})}
                                    onDragEnter={ev=>ev.preventDefault()} onDragOver={ev=>ev.preventDefault()}
                                    onDrop={ev=>{ev.preventDefault();const id=dragEmpId.current;dragEmpId.current=null;const e2=roster.find(r=>r.id===id);if(e2&&!e2.absence)onChange(setSecondRider(dayState,slot.id,id));}}
                                    style={{ flex:1, border:`2px ${emp2?"solid":"dashed"} ${emp2?C.borderHi:C.amberBorder}`, background:emp2?C.bg2:C.amberDim, borderRadius:8, padding:"7px 10px", minHeight:36, fontSize:12, fontWeight:emp2?600:700, color:emp2?C.text:C.amber, cursor:"pointer", display:"flex", alignItems:"center" }}>
                                    {emp2 ? emp2.name : "＋ Add 2nd rider (needed to cover the 24 hours)"}
                                  </div>
                                  {emp2 && <Btn onClick={()=>onChange(clearSecondRider(dayState,slot.id))} variant="danger" size="sm" title="Take the 2nd rider out of this seat. They stay on duty in the Float Bullpen." style={{ padding:"5px 9px" }}>✕</Btn>}
                                </div>
                                <textarea data-split-note={slot.id} rows={2} style={{ ...base.input, fontSize:12, resize:"none", lineHeight:1.35, fontFamily:"inherit" }} maxLength={200}
                                  placeholder="Who rides when?"
                                  value={sp.note||""} onChange={ev=>onChange(setSplitNote(dayState,slot.id,ev.target.value))}/>
                              </div>
                            )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}

        {/* Notes panel — always at the bottom of the right column */}
        <NotesPanel notes={notes} onChange={updateNotes}/>

      </div>

      {picker && (
        <SlotPicker picker={picker} roster={roster} onDutyIds={onDutyIds} assignedSet={assignedSet} placeOf={placeOf} currentTag={picker.second?null:seatTagOf(dayState,picker.slotId)} onTag={(t)=>{ onChange(setSeatTag(dayState,picker.slotId,t)); setPicker(null); }}
          onClose={()=>setPicker(null)}
          onPick={(empId)=>{ if(picker.second) setSecondRider0(empId); else assignToSlot(empId, picker.slotId, picker.slot); setPicker(null); }}
          onClear={picker.second ? (picker.empId ? ()=>{ onChange(clearSecondRider(dayState, picker.slotId)); setPicker(null); } : null)
            : (picker.empId ? ()=>{ onChange({ ...dayState, assignments:{...assignments,[picker.slotId]:null} }); setPicker(null); } : null)}/>
      )}

      {/* Removal confirmation */}
      {rotConf && (
        <Confirm msg={`${wouldReplace(dayState, rot.assign)} seat(s) already hold someone different. Replace them with the people entered on the Rotations tab for ${fmtDateShort(rotationDate)}? Seats the rotation does not mention, and your notes, are left alone.`}
          yesLabel="Fill from rotation" yesVariant="primary" onYes={runRotation} onNo={()=>setRotConf(false)}/>
      )}
      {rotReport && (
        <Modal title="Filled from rotation" onClose={()=>setRotReport(null)} width={440}>
          <p style={{ margin:"0 0 8px", color:C.text, lineHeight:1.6, fontSize:14, fontWeight:700 }}>
            {rotReport.filled} seat{rotReport.filled===1?"":"s"} filled for {fmtDateShort(rotationDate)}.{rotReport.replaced>0 ? ` ${rotReport.replaced} replaced.` : ""}
          </p>
          {rotReport.flags.length>0 && (
            <div data-rotation-flags="1" style={{ background:C.amberDim, border:`1px solid ${C.amberBorder}`, borderRadius:9, padding:"9px 12px", marginBottom:8 }}>
              <div style={{ fontWeight:800, fontSize:13, color:C.amber, marginBottom:4 }}>Check these seats</div>
              {rotReport.flags.map((f,i)=>(
                <div key={i} style={{ fontSize:13, color:C.text, lineHeight:1.5 }}>
                  ⚠ <b>{f.name}</b> · {f.seat} · {f.kind==="absent" ? `absent (${f.why}). Seated, but not counted on duty.` : f.kind==="lacks" ? `does not hold the ${f.why} cert` : "seat left empty"}
                </div>
              ))}
            </div>
          )}
          {rotReport.dupNames.length>0 && <p style={{ margin:"0 0 8px", fontSize:12, color:C.textSub, lineHeight:1.5 }}>Listed in more than one seat on this date, so only the first seat was filled: {rotReport.dupNames.join(", ")}.</p>}
          <p style={{ margin:"0 0 12px", fontSize:12, color:C.textSub, lineHeight:1.5 }}>The rotation is a plan. You can change anything on this board without changing the rotation.</p>
          <div style={{ display:"flex", justifyContent:"flex-end" }}><Btn onClick={()=>setRotReport(null)} variant="primary">OK</Btn></div>
        </Modal>
      )}
      {resetConf && (
        <Confirm msg="Clear all on-duty selections and assignments for this day?"
          yesLabel="Reset Day" yesVariant="danger"
          onYes={()=>{ onChange({...emptyDay()}); setResetConf(false); }}
          onNo={()=>setResetConf(false)}/>
      )}
    </div>
  );
}

// Tap-to-assign: the touch-friendly twin of drag & drop.
function SlotPicker({ picker, roster, onDutyIds, assignedSet, placeOf, currentTag, onTag, onPick, onClear, onClose }) {
  const [all, setAll] = useState(false);
  const [q, setQ] = useState("");
  let list = roster.filter(e=>!e.absence && meetsReq(e, picker.slot.requiredCert));
  if(!all) list = list.filter(e=>onDutyIds.includes(e.id));
  if(q) list = list.filter(e=>e.name.toLowerCase().includes(q.toLowerCase()));
  list.sort((a,b)=>(assignedSet.has(a.id)-assignedSet.has(b.id)) || a.name.localeCompare(b.name));
  const cd = picker.slot.requiredCert ? certDef(picker.slot.requiredCert) : null;
  return (
    <Modal title={`${picker.unitLabel}: ${picker.slot.label}${picker.second?" (2nd rider)":""}`} onClose={onClose} width={420}>
      <div style={{ fontSize:12, color:C.textSub, marginBottom:10 }}>
        {cd ? `Showing people who qualify as ${cd.label}.` : "Anyone can fill this seat."} Unassigned people are listed first.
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
            <button key={e.id} data-pick={e.id} onClick={()=>onPick(e.id)}
              style={{ display:"flex", alignItems:"center", gap:8, padding:"9px 11px", borderRadius:8, cursor:"pointer",
                background:C.bg1, border:`1px solid ${e.id===picker.empId?C.accent:C.border}`, textAlign:"left" }}>
              {ud && <div style={{ width:3, height:22, borderRadius:2, background:ud.color }}/>}
              <span style={{ flex:1, fontSize:14, fontWeight:700, color:C.text }}>{e.name}
                <span style={{ fontSize:10, fontWeight:600, color:C.textMuted, marginLeft:6 }}>{e.rank}</span></span>
              {assignedSet.has(e.id)
                ? <span data-picker-place={e.id} style={{ fontSize:10, color:C.textMuted, textAlign:"right" }}>📌 {placeOf?.[e.id] || "seated"}</span>
                : onDutyIds.includes(e.id) && <span data-picker-place={e.id} style={{ fontSize:10, color:C.amber }}>⏳ waiting</span>}
              {!onDutyIds.includes(e.id) && <span style={{ fontSize:10, color:C.amber }}>off board</span>}
            </button>
          );
        })}
        {list.length===0 && <div style={{ color:C.textMuted, fontSize:13, padding:"14px 0", textAlign:"center" }}>Nobody qualifies{all?"":" on duty. Try Whole roster."}</div>}
      </div>
      {picker.empId && !picker.second && (
        <div data-tag-row="1" style={{ marginTop:12 }}>
          <div style={{ fontSize:11, fontWeight:800, color:C.textMuted, textTransform:"uppercase", letterSpacing:1, marginBottom:5 }}>Mark this seat today</div>
          <div style={{ display:"flex", gap:6, flexWrap:"wrap" }}>
            {SEAT_TAGS.map(t=><FilterPill key={t.key} label={t.label} active={currentTag===t.key} color={C.navy} onClick={()=>onTag(currentTag===t.key?null:t.key)}/>)}
            {currentTag && <FilterPill label="No mark" active={false} color={C.navy} onClick={()=>onTag(null)}/>}
          </div>
        </div>
      )}
      <div style={{ display:"flex", gap:8, justifyContent:"flex-end", marginTop:14 }}>
        {onClear && <Btn onClick={onClear} variant="danger">Clear seat</Btn>}
        <Btn onClick={onClose} variant="ghost">Cancel</Btn>
      </div>
    </Modal>
  );
}

export default DayBoard;
