import React, { useState, useMemo } from "react";
import { unitDef, UNIT_DEFS, todayStr, getShiftUnit, fmtDateShort, escapeHtml, sortRoster, meetsReq, certDef } from "./lib/core.js";
import { getLogoSync } from "./lib/logo.js";
import { setEntry, getEntry, clearStation, unitShiftDates, duplicatesOnDate, gridCells, applyGrid } from "./lib/rotation.js";
import { C, Btn, base, SectionTitle, Confirm } from "./ui.jsx";
import { UnitModal } from "./Apparatus.jsx";
import { uid } from "./lib/core.js";

// ─── ROTATIONS = AN ENTRY SPOT, NOT A BUILDER ────────────────────────────────
// You type in what your rotation already IS: for one unit and one station, which person
// sits in which seat on each of that unit's shift dates. Nothing here changes a day board.
// On Today (and the Planner) the "Fill from rotation" button reads these entries, only when tapped.
// Data: { v: 2, byStation: { stationId: { date: { slotId: empId } } } }  (see lib/rotation.js)

const csvCell = (v) => { let s = String(v ?? ""); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };

function printTable(title, sub, matrix) {
  const w = window.open("", "_blank");
  if (!w) { alert("Print blocked — please allow popups for this page and try again."); return; }
  const logo = getLogoSync();
  const small = matrix.length > 26 || matrix[0].length > 8;
  const head = matrix[0].map((h) => `<th>${escapeHtml(h)}</th>`).join("");
  const body = matrix.slice(1).map((r) => `<tr>${r.map((c) => `<td>${escapeHtml(c)}</td>`).join("")}</tr>`).join("");
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(title)}</title><style>
    @page{size:letter landscape;margin:.5in}
    body{font-family:Arial,Helvetica,sans-serif;color:#111;background:#fff;margin:0;font-size:${small ? 8 : 10}pt}
    .top{display:flex;align-items:center;gap:10px;border-bottom:2px solid #111;padding-bottom:6px;margin-bottom:8px}
    h1{font-size:15pt;margin:0}.sub{font-size:9pt;color:#444}
    table{width:100%;border-collapse:collapse}th,td{border:1px solid #888;padding:${small ? 1 : 3}px 5px;text-align:left}
    th{background:#eee;font-size:${small ? 7.5 : 9}pt}.note{font-size:8pt;color:#444;margin-top:6px}
  </style></head><body>
    <div class="top">${logo ? `<img src="${logo}" alt="" style="height:36px;width:36px;object-fit:contain"/>` : ""}
      <div><h1>${escapeHtml(title)}</h1><div class="sub">${escapeHtml(sub)} · printed ${escapeHtml(new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" }))}</div></div></div>
    <table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>
    <div class="note">Planning reference only. It shows where people are expected to be, not where they are. Check ESO Rosters for the real schedule.</div>
    <script>window.onload=function(){setTimeout(function(){window.print()},250)}<\/script></body></html>`);
  w.document.close();
}

export function RotationsTab({ roster, stations, rotations, setRotations, anchor, activeUnit, readOnly, onAddStation, setStations }) {
  const realStations = useMemo(() => stations.filter((s) => s.units.length), [stations]);
  const [unit, setUnit] = useState(activeUnit || "1");
  const [stationId, setStationId] = useState(null);
  const [from, setFrom] = useState(todayStr());
  const [count, setCount] = useState(10);
  const [clearConf, setClearConf] = useState(false);
  const [gridState, setGridState] = useState({ key: null, rows: [] });
  const [helpOpen, setHelpOpen] = useState(false);
  const [seatsOpen, setSeatsOpen] = useState(false);
  const [gridStart, setGridStart] = useState("");
  const [gridN, setGridN] = useState(26);
  const [gridConf, setGridConf] = useState(null);
  const [editUnit, setEditUnit] = useState(null);
  const [delUnit, setDelUnit] = useState(null);
  const [msg, setMsg] = useState("");
  const flash = (t) => { setMsg(t); setTimeout(() => setMsg(""), 2500); };

  const station = realStations.find((s) => s.id === stationId) || realStations[0] || null;
  const seats = useMemo(() => (station ? station.units.flatMap((u) => u.slots.map((sl, i) => {
    // Two seats with the same name in one rig (e.g. two "Firefighter") get "(1 of 2)" so they can be told apart.
    const same = u.slots.filter((x) => x.label === sl.label);
    const tag = same.length > 1 ? ` (${same.indexOf(sl) + 1} of ${same.length})` : "";
    return { ...sl, unitLabel: u.label, header: `${u.label} · ${sl.label}${tag}` };
  })) : []), [station]);
  const dates = useMemo(() => unitShiftDates(anchor, unit, from || todayStr(), count), [anchor, unit, from, count]);
  const sorted = useMemo(() => sortRoster(roster), [roster]);
  const mine = sorted.filter((e) => e.unit === unit), others = sorted.filter((e) => e.unit !== unit);
  const ud = unitDef(unit);

  const th = { background: C.navy, color: "#F5F4EF", padding: "7px 10px", fontSize: 12, fontWeight: 800, textAlign: "left", border: `1px solid ${C.navy}`, whiteSpace: "nowrap" };
  const td = { padding: "4px 6px", fontSize: 13, color: C.text, border: `1px solid ${C.border}`, background: C.bg1, whiteSpace: "nowrap" };
  const sel = { ...base.input, padding: "6px 6px", fontSize: 13, minWidth: 128, maxWidth: 190 };

  if (!anchor) {
    return (
      <div style={{ padding: 14, maxWidth: 700 }}>
        <SectionTitle sub="Rotations need the shift calendar to know which dates belong to which unit.">🔄 Rotations</SectionTitle>
        <div style={base.card}><div style={{ fontSize: 13, color: C.textSub, lineHeight: 1.6 }}>Open the Today tab and tell the app which unit is on duty today. Then come back here.</div></div>
      </div>
    );
  }

  const pick = (date, slotId, empId) => { if (!readOnly) setRotations(setEntry(rotations, station.id, date, slotId, empId || null)); };
  const nameOf = (empId) => roster.find((e) => e.id === empId)?.name || "";
  const matrix = () => [["Date", "Unit", ...seats.map((s) => s.header)], ...dates.map((d) => [fmtDateShort(d), "Unit " + unit, ...seats.map((s) => nameOf(getEntry(rotations, station.id, d, s.id)))])];
  const copyTable = () => {
    const text = matrix().map((r) => r.join("\t")).join("\n");
    const fallback = () => { const t = document.createElement("textarea"); t.value = text; document.body.appendChild(t); t.select(); try { document.execCommand("copy"); flash("Copied to clipboard"); } catch { flash("Copy failed — use Export CSV"); } document.body.removeChild(t); };
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(text).then(() => flash("Copied to clipboard"), fallback); else fallback();
  };
  const exportCsv = () => {
    const csv = matrix().map((r) => r.map(csvCell).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const a = document.createElement("a"); a.href = url; a.download = `Rotation ${station.label} Unit ${unit}.csv`.replace(/[^A-Za-z0-9 ._-]/g, "");
    document.body.appendChild(a); a.click(); document.body.removeChild(a); setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const filledCount = dates.reduce((n, d) => n + seats.filter((s) => getEntry(rotations, station.id, d, s.id)).length, 0);

  const gridKey = `hhfd_ui_grid_${station?.id}_${unit}`;
  const loadGrid = () => { try { const g = JSON.parse(localStorage.getItem(gridKey) || "null"); return g && Array.isArray(g.rows) ? g.rows : []; } catch { return []; } };
  const rowsNow = gridState.key === gridKey ? gridState.rows : loadGrid();
  const saveRows = (rows) => { setGridState({ key: gridKey, rows }); try { localStorage.setItem(gridKey, JSON.stringify({ rows })); } catch { /* per-device convenience only */ } };
  const setRow = (i, patch) => saveRows(rowsNow.map((r, k) => (k === i ? { ...r, ...patch } : r)));
  const usedSlots = new Set(rowsNow.map((r) => r.slotId).filter(Boolean));
  const quickAdd = (unitId) => {
    const u = station.units.find((x) => x.id === unitId); if (!u) return;
    const room = 7 - rowsNow.length;
    const add = u.slots.filter((sl) => !usedSlots.has(sl.id)).slice(0, Math.max(room, 0)).map((sl) => ({ slotId: sl.id, empId: "" }));
    if (add.length) saveRows([...rowsNow, ...add]);
  };
  const startDates = unitShiftDates(anchor, unit, from || todayStr(), 8);
  const startDate = gridStart && startDates.includes(gridStart) ? gridStart : startDates[0];
  const previewDates = unitShiftDates(anchor, unit, startDate || todayStr(), 4);
  const previewRows = rowsNow.filter((r) => r.slotId);
  const previewCells = gridCells(previewRows, previewDates);
  const previewName = (d, slotId) => nameOf(previewCells.find((c) => c.date === d && c.slotId === slotId)?.empId);
  const seatHeader = (slotId) => seats.find((x) => x.id === slotId)?.header || "";
  const canBuild = rowsNow.some((r) => r.slotId && r.empId);
  const buildCells = () => gridCells(rowsNow.filter((r) => r.slotId), unitShiftDates(anchor, unit, startDate, gridN));
  const runGrid = (cells) => { const r = applyGrid(rotations, station.id, cells); setRotations(r.doc); setGridConf(null); flash(`Built ${gridN} shifts of rotation`); };
  const tryGrid = () => {
    const cells = buildCells();
    const used = rowsNow.filter((r) => r.slotId).map((r) => r.slotId);
    if (new Set(used).size !== used.length) { flash("Each position needs its own seat"); return; }
    const changed = applyGrid(rotations, station.id, cells).changed;
    if (changed) setGridConf({ cells, changed }); else runGrid(cells);
  };

  return (
    <div style={{ padding: 14, maxWidth: 1100 }}>
      <SectionTitle sub="Type in who sits where on each shift. This is a planning reference, not the real schedule. Nothing here changes a day board until you tap Fill from rotation on Today.">
        🔄 Rotations
      </SectionTitle>

      {readOnly && <div style={{ background: C.amberDim, color: C.amber, border: `1px solid ${C.amberBorder}`, borderRadius: 9, padding: "8px 12px", fontSize: 13, fontWeight: 700, marginBottom: 12 }}>View only. Only the edit passcode can change rotations.</div>}

      <div style={{ ...base.card, marginBottom: 14 }}>
        <div style={{ display: "flex", gap: 14, flexWrap: "wrap", alignItems: "flex-end" }}>
          <div>
            <label style={base.lbl}>Unit</label>
            <div style={{ display: "flex", gap: 6 }}>
              {UNIT_DEFS.map((u) => (
                <button key={u.key} onClick={() => setUnit(u.key)} aria-pressed={unit === u.key}
                  style={{ background: unit === u.key ? u.color : u.bg, color: unit === u.key ? "#fff" : u.text, border: `2px solid ${u.color}`, borderRadius: 9, padding: "8px 14px", fontWeight: 900, fontSize: 13, cursor: "pointer", minHeight: 40 }}>{u.label}</button>
              ))}
            </div>
          </div>
          <div>
            <label style={base.lbl}>Station</label>
            <select style={{ ...base.input, width: 200 }} value={station?.id || ""} onChange={(e) => setStationId(e.target.value)} aria-label="Station">
              {realStations.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
            </select>
            {onAddStation && <button type="button" data-add-station="1" onClick={onAddStation}
              style={{ display: "block", marginTop: 5, background: "none", border: "none", padding: 0, color: C.teal, fontWeight: 800, fontSize: 12, cursor: "pointer", textDecoration: "underline" }}>+ Add a station</button>}
          </div>
          <div>
            <label style={base.lbl}>Show shifts starting</label>
            <input style={{ ...base.input, width: 165 }} type="date" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="Start date" />
          </div>
          <div style={{ fontSize: 12, color: C.textSub, flex: 1, minWidth: 200 }}>
            Each row is a shift when <b style={{ color: ud?.text }}>{ud?.label}</b> is on duty (every third day). Pick a person for each seat. Leave a seat blank if the rotation does not say. Every station has its own table for each of the three units. A new station appears in the Station list once it has at least one apparatus.
          </div>
        </div>
      </div>


      {station && (
        <div style={{ ...base.card, marginBottom: 14 }} data-grid-panel="1">
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 4 }}>
            <div style={{ flex: 1, minWidth: 200, fontSize: 15, fontWeight: 900, color: C.navy }}>Rotating crew at {station.label} · {ud?.label}</div>
            <button type="button" data-rot-help aria-expanded={helpOpen} onClick={() => setHelpOpen(!helpOpen)}
              style={{ background: C.navy, color: "#F5F4EF", border: "none", borderRadius: 20, padding: "8px 16px", fontWeight: 900, fontSize: 14, cursor: "pointer" }}>
              <span style={{ display: "inline-block", width: 22, height: 22, lineHeight: "22px", borderRadius: 11, background: "#F5F4EF", color: C.navy, textAlign: "center", marginRight: 8 }}>?</span>How to use this page
            </button>
          </div>
          {helpOpen && (
            <div data-rot-help-body="1" style={{ background: C.bg1, border: `1px solid ${C.border}`, borderRadius: 9, padding: "10px 14px", margin: "8px 0 10px", fontSize: 13, color: C.text, lineHeight: 1.55 }}>
              <div style={{ fontWeight: 900, color: C.navy, marginBottom: 4 }}>Fill in shift 1. The app does the rest.</div>
              <ol style={{ margin: "0 0 6px 18px", padding: 0 }}>
                <li>Pick the unit and station at the top.</li>
                <li>In <b>Rotating crew</b>, add the riding positions that rotate. Use <b>Add seats from a rig</b> to add them all at once, or <b>+ Add a position</b> for one.</li>
                <li>For each position, pick the person who rides it on <b>shift 1</b>. The position names are the seat names from the Today view.</li>
                <li>Pick the date of shift 1 and how many shifts to build. Check the preview.</li>
                <li>Tap <b>Build rotation</b>. Everyone steps down one position each shift, and the last position wraps to the top.</li>
                <li>Change any single shift in the table below by hand if you need to. Build again later to extend it.</li>
              </ol>
              <div style={{ color: C.textSub }}>Leave non-rotating seats (battalion, truck officer, squad) out of the list. They are never touched. Nothing changes a day board until you tap <b>Fill from rotation</b> on Today.</div>
            </div>
          )}
          <div style={{ fontSize: 12, color: C.textSub, lineHeight: 1.5, marginBottom: 8 }}>Positions are the seats from the Today view, so the names always match. Up to 7 positions.</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 6, marginBottom: 8 }}>
            {rowsNow.map((r, i) => (
              <div key={i} data-grid-row={i} style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
                <span style={{ width: 18, fontSize: 12, fontWeight: 800, color: C.textSub }}>{i + 1}</span>
                <select data-grid-seat style={{ ...sel, minWidth: 210 }} value={r.slotId || ""} disabled={readOnly} aria-label={`Position ${i + 1} (seat name as on the Today view)`}
                  onChange={(e) => setRow(i, { slotId: e.target.value })}>
                  <option value="">Position (seat)…</option>
                  {station.units.map((u) => (
                    <optgroup key={u.id} label={u.label}>
                      {seats.filter((sl) => sl.unitLabel === u.label).map((sl) => <option key={sl.id} value={sl.id} disabled={usedSlots.has(sl.id) && sl.id !== r.slotId}>{sl.header}</option>)}
                    </optgroup>
                  ))}
                </select>
                <select data-grid-person style={sel} value={r.empId || ""} disabled={readOnly} aria-label={`Position ${i + 1} person on shift 1`} onChange={(e) => setRow(i, { empId: e.target.value })}>
                  <option value="">Who rides it on shift 1…</option>
                  {mine.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
                  {others.length > 0 && <optgroup label="Other units">{others.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}</optgroup>}
                </select>
                <Btn variant="danger" size="sm" disabled={readOnly} onClick={() => saveRows(rowsNow.filter((_, k) => k !== i))}>✕</Btn>
              </div>
            ))}
            {!rowsNow.length && <div style={{ fontSize: 13, color: C.textSub }}>No positions yet. Use <b>Add seats from a rig</b> or <b>+ Add a position</b>.</div>}
          </div>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "flex-end", marginBottom: 8 }}>
            <div><label style={base.lbl}>Add seats from a rig</label>
              <select data-grid-quick style={{ ...base.input, width: 190 }} value="" disabled={readOnly || rowsNow.length >= 7} aria-label="Add all seats of a rig" onChange={(e) => { if (e.target.value) quickAdd(e.target.value); }}>
                <option value="">Choose a rig…</option>
                {station.units.map((u) => <option key={u.id} value={u.id}>{u.label} ({u.slots.length})</option>)}
              </select></div>
            <Btn variant="secondary" size="sm" data-grid-add disabled={readOnly || rowsNow.length >= 7} onClick={() => saveRows([...rowsNow, { slotId: "", empId: "" }])}>+ Add a position</Btn>
          </div>
          {previewRows.length > 0 && (
            <div data-grid-preview="1" style={{ overflowX: "auto", marginBottom: 8 }}>
              <div style={{ fontSize: 11, fontWeight: 800, color: C.textSub, textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 3 }}>Preview: the first 4 shifts</div>
              <table style={{ borderCollapse: "collapse", fontSize: 12 }}>
                <thead><tr><th style={{ ...th, fontSize: 11 }}>Position</th>{previewDates.map((d) => <th key={d} style={{ ...th, fontSize: 11 }}>{fmtDateShort(d)}</th>)}</tr></thead>
                <tbody>{previewRows.map((r) => (
                  <tr key={r.slotId}><td style={{ ...td, fontWeight: 700 }}>{seatHeader(r.slotId)}</td>{previewDates.map((d) => <td key={d} style={td}>{previewName(d, r.slotId) || "—"}</td>)}</tr>
                ))}</tbody>
              </table>
            </div>
          )}
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "flex-end" }}>
            <div><label style={base.lbl}>Shift 1 is</label>
              <select data-grid-start style={{ ...base.input, width: 150 }} value={startDate || ""} onChange={(e) => setGridStart(e.target.value)} aria-label="Shift 1 date">
                {startDates.map((d) => <option key={d} value={d}>{fmtDateShort(d)}</option>)}
              </select></div>
            <div><label style={base.lbl}>Build</label>
              <select data-grid-n style={{ ...base.input, width: 130 }} value={gridN} onChange={(e) => setGridN(Number(e.target.value))} aria-label="How many shifts to build">
                {[13, 26, 52].map((n) => <option key={n} value={n}>{n} shifts</option>)}
              </select></div>
            <Btn data-grid-build variant="primary" disabled={readOnly || !canBuild} onClick={tryGrid}>Build rotation</Btn>
            {!canBuild && !readOnly && <span data-grid-why="1" style={{ fontSize: 12, color: C.textSub, paddingBottom: 9 }}>Pick a seat and a person for at least one position.</span>}
          </div>
          <div style={{ fontSize: 11, color: C.textSub, marginTop: 6 }}>This writes the shifts into the table below. You can still change any single shift by hand afterward. Build again later to extend it.</div>
        </div>
      )}

      {station && setStations && (
        <div style={{ ...base.card, marginBottom: 14 }} data-seat-editor="1">
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: seatsOpen ? 8 : 0 }}>
            <button type="button" data-seat-toggle aria-expanded={seatsOpen} onClick={() => setSeatsOpen(!seatsOpen)}
              style={{ flex: 1, textAlign: "left", background: "none", border: "none", padding: 0, fontSize: 14, fontWeight: 900, color: C.navy, cursor: "pointer" }}>{seatsOpen ? "▾" : "▸"} Edit the rigs and seats at {station.label} <span style={{ fontWeight: 600, fontSize: 12, color: C.textSub }}>(rarely needed)</span></button>
            {seatsOpen && <Btn onClick={() => setEditUnit({ stId: station.id, unit: { id: uid(), label: "", minSlots: 1, slots: [] } })} disabled={readOnly} variant="secondary" size="sm">+ Add a rig</Btn>}
          </div>
          {seatsOpen && (<>
          <div style={{ fontSize: 12, color: C.textSub, marginBottom: 8, lineHeight: 1.5 }}>Each rig can have any number of seats. Edit a rig to add or remove seats, rename them, set the cert a seat needs, or change the order. The table below follows this order.</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            {station.units.map((u) => (
              <div key={u.id} data-rig-row={u.id} style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", background: C.bg1, border: `1px solid ${C.border}`, borderRadius: 8, padding: "7px 10px" }}>
                <span style={{ fontWeight: 800, fontSize: 13, color: C.text, minWidth: 110 }}>{u.label}</span>
                <span style={{ flex: 1, fontSize: 12, color: C.textSub }}>{u.slots.length} seat{u.slots.length === 1 ? "" : "s"}: {u.slots.map((sl) => sl.label || "(no name)").join(", ") || "none yet"}</span>
                <Btn onClick={() => setEditUnit({ stId: station.id, unit: { ...u, slots: u.slots.map((sl) => ({ ...sl })) } })} disabled={readOnly} variant="secondary" size="sm">✎ Edit seats</Btn>
                <Btn onClick={() => setDelUnit({ stId: station.id, unitId: u.id, label: u.label })} disabled={readOnly} variant="danger" size="sm">✕</Btn>
              </div>
            ))}
          </div>
          </>)}
        </div>
      )}

      <div style={base.card}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 10 }}>
          <div style={{ flex: 1, fontSize: 15, fontWeight: 900, color: C.navy, borderLeft: `4px solid ${C.teal}`, paddingLeft: 9 }}>{station?.label} · {ud?.label}</div>
          {msg && <span style={{ fontSize: 12, fontWeight: 800, color: C.green }}>{msg}</span>}
          <Btn onClick={copyTable} disabled={!seats.length} variant="secondary" size="sm">Copy Table</Btn>
          <Btn onClick={exportCsv} disabled={!seats.length} variant="secondary" size="sm">Export CSV</Btn>
          <Btn onClick={() => printTable(`${station.label} · ${ud.label} rotation`, "Who sits where on each shift", matrix())} disabled={!seats.length} variant="secondary" size="sm">🖨 Print</Btn>
          <Btn onClick={() => setClearConf(true)} disabled={readOnly || !filledCount} variant="danger" size="sm">Clear this table</Btn>
        </div>

        {!dates.length && <div style={{ fontSize: 13, color: C.textSub }}>No shift dates to show. Check the start date and the shift calendar.</div>}
        {dates.length > 0 && (
          <div style={{ overflowX: "auto" }}>
            <table style={{ borderCollapse: "collapse", minWidth: "100%" }}>
              <thead><tr><th style={{ ...th, position: "sticky", left: 0, zIndex: 1 }}>Date</th>{seats.map((s) => <th key={s.id} style={th}>{s.header}</th>)}</tr></thead>
              <tbody>
                {dates.map((d) => {
                  const dup = duplicatesOnDate(rotations, d, stations);
                  const isToday = d === todayStr();
                  return (
                    <tr key={d}>
                      <td style={{ ...td, fontWeight: 800, background: C.bg2, position: "sticky", left: 0, boxShadow: isToday ? `inset 4px 0 0 ${C.accent}` : "none" }}>{fmtDateShort(d)}</td>
                      {seats.map((s) => {
                        const empId = getEntry(rotations, station.id, d, s.id);
                        const emp = empId ? roster.find((e) => e.id === empId) : null;
                        const lacks = !!(emp && s.requiredCert && !meetsReq(emp, s.requiredCert));
                        const twice = !!(empId && dup.has(empId));
                        return (
                          <td key={s.id} style={td}>
                            <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                              <select style={{ ...sel, borderColor: lacks || twice ? C.red : undefined }} disabled={readOnly} value={empId || ""} data-cell={`${d}|${s.id}`}
                                aria-label={`${s.header} on ${fmtDateShort(d)}`} onChange={(e) => pick(d, s.id, e.target.value)}>
                                <option value="">—</option>
                                {empId && !emp && <option value={empId}>(removed from roster)</option>}
                                {mine.length > 0 && <optgroup label={`${ud?.label} people`}>{mine.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}</optgroup>}
                                {others.length > 0 && <optgroup label="Other units">{others.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}</optgroup>}
                              </select>
                              {(lacks || twice) && <span title={twice ? "This person is also entered in another seat on this date" : `Does not hold the ${certDef(s.requiredCert)?.label || s.requiredCert} cert this seat asks for`} style={{ color: C.red, fontWeight: 900 }}>⚠</span>}
                            </div>
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <div style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap", alignItems: "center" }}>
          <Btn onClick={() => setCount(count + 10)} variant="ghost" size="sm">Show 10 more shifts</Btn>
          <span style={{ fontSize: 11, color: C.textSub }}>⚠ = does not hold the cert the seat asks for, or listed in two seats on one date. It is only a heads-up; nothing is blocked.</span>
        </div>
      </div>

      {editUnit && <UnitModal stId={editUnit.stId} unit={editUnit.unit} onClose={() => setEditUnit(null)}
        onSave={(stId, unit) => { setStations(stations.map((s) => s.id !== stId ? s : { ...s, units: s.units.find((x) => x.id === unit.id) ? s.units.map((x) => x.id === unit.id ? unit : x) : [...s.units, unit] })); setEditUnit(null); }} />}
      {delUnit && <Confirm msg={`Remove "${delUnit.label}" and its seats from the apparatus list? People already entered for its seats stay in the file but are no longer shown. This does not touch the roster.`} yesLabel="Remove"
        onYes={() => { setStations(stations.map((s) => s.id !== delUnit.stId ? s : { ...s, units: s.units.filter((x) => x.id !== delUnit.unitId) })); setDelUnit(null); }} onNo={() => setDelUnit(null)} />}
      {gridConf && <Confirm msg={`${gridConf.changed} seat(s) already hold a different person on those dates. Replace them with the rotation?`} onYes={() => runGrid(gridConf.cells)} onNo={() => setGridConf(null)} />}
      {clearConf && <Confirm msg={`Clear every entry for ${station.label} on ${ud.label}'s shifts, including dates not shown on screen? Other stations and units are not touched.`} yesLabel="Clear"
        onYes={() => { setRotations(clearStation(rotations, station.id, anchor, unit)); setClearConf(false); }} onNo={() => setClearConf(false)} />}
    </div>
  );
}
