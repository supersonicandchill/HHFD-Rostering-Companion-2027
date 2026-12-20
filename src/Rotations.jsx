import React, { useState, useRef } from "react";
import { unitDef, uid, todayStr, getShiftUnit, fmtDateShort, escapeHtml, sortRoster, meetsReq, certDef } from "./lib/core.js";
import { getLogoSync } from "./lib/logo.js";
import { C, Btn, base, SectionTitle, Confirm } from "./ui.jsx";

// ─── ROTATION MODEL (same idea as the standalone "Fire Rotation Scheduler") ──────────
// positions = the seats people ride (taken from the apparatus, or typed in)
// crew      = the people who rotate through them (dragged from the roster)
// The crew count must equal the position count. Row d (0 = first day): the person in
// crew slot k rides seat (k + d) mod N, so everyone moves one seat every row.
//   rotation = { id, name, cycleDays, startDate, stepDays,
//                positions:[{id,label,slotId}], crew:[{id,empId,label}] }
// This is a REFERENCE. It never touches the board unless you tap "→ Board" on a row.
export const DEFAULT_ROTATIONS = [];
export const isRotation = (r) => !!r && Array.isArray(r.positions) && Array.isArray(r.crew);

const addDays = (ds, n) => { const d = new Date(ds + "T12:00:00"); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const crewAt = (crew, d, j) => { const M = crew.length; return crew[(((j - d) % M) + M) % M]; }; // positive modulo
const personName = (m, roster) => (m.empId && roster.find((e) => e.id === m.empId)?.name) || m.label || "—";
const findSlot = (stations, slotId) => { for (const s of stations) for (const u of s.units) for (const sl of u.slots) if (sl.id === slotId) return sl; return null; };
const blankRotation = () => ({ id: uid(), name: "New rotation", cycleDays: 12, startDate: todayStr(), stepDays: 1, positions: [], crew: [] });

// Build the schedule once; the screen, copy, CSV, print and "→ Board" all read from it.
export function buildSchedule(rot, roster, stations, anchor) {
  const N = rot.positions.length;
  if (!N || rot.crew.length !== N) return null;
  const days = Math.max(1, Math.min(60, parseInt(rot.cycleDays, 10) || 1));
  const step = Math.max(1, parseInt(rot.stepDays, 10) || 1);
  const rows = [];
  for (let d = 0; d < days; d++) {
    const date = addDays(rot.startDate || todayStr(), d * step);
    const cells = rot.positions.map((p, j) => {
      const m = crewAt(rot.crew, d, j);
      const emp = m.empId ? roster.find((e) => e.id === m.empId) : null;
      const slot = p.slotId ? findSlot(stations, p.slotId) : null;
      const lacks = !!(emp && slot?.requiredCert && !meetsReq(emp, slot.requiredCert));
      return { name: personName(m, roster), empId: emp ? emp.id : null, slotId: slot ? p.slotId : null, lacks, need: lacks ? certDef(slot.requiredCert)?.label || slot.requiredCert : "" };
    });
    rows.push({ d, date, unit: getShiftUnit(anchor, date), cells });
  }
  return { headers: rot.positions.map((p) => p.label), rows };
}

const tableMatrix = (sch) => [["Day", "Date", "Unit", ...sch.headers], ...sch.rows.map((r) => [String(r.d + 1), fmtDateShort(r.date), r.unit ? "Unit " + r.unit : "", ...r.cells.map((c) => c.name)])];
const csvCell = (v) => { let s = String(v ?? ""); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };

function printSchedule(rot, sch) {
  const w = window.open("", "_blank");
  if (!w) { alert("Print blocked — please allow popups for this page and try again."); return; }
  const logo = getLogoSync();
  const small = sch.rows.length > 26 || sch.headers.length > 6;
  const head = ["Day", "Date", "Unit", ...sch.headers].map((h) => `<th>${escapeHtml(h)}</th>`).join("");
  const body = sch.rows.map((r) => `<tr><td>${r.d + 1}</td><td>${escapeHtml(fmtDateShort(r.date))}</td><td>${r.unit ? "U" + escapeHtml(r.unit) : ""}</td>${r.cells.map((c) => `<td>${escapeHtml(c.name)}${c.lacks ? " *" : ""}</td>`).join("")}</tr>`).join("");
  const anyLacks = sch.rows.some((r) => r.cells.some((c) => c.lacks));
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Rotation ${escapeHtml(rot.name)}</title><style>
    @page{size:letter landscape;margin:.5in}
    body{font-family:Arial,Helvetica,sans-serif;color:#111;background:#fff;margin:0;font-size:${small ? 8 : 10}pt}
    .top{display:flex;align-items:center;gap:10px;border-bottom:2px solid #111;padding-bottom:6px;margin-bottom:8px}
    h1{font-size:15pt;margin:0}.sub{font-size:9pt;color:#444}
    table{width:100%;border-collapse:collapse}th,td{border:1px solid #888;padding:${small ? 1 : 3}px 5px;text-align:left}
    th{background:#eee;font-size:${small ? 7.5 : 9}pt}.note{font-size:8pt;color:#444;margin-top:6px}
  </style></head><body>
    <div class="top">${logo ? `<img src="${logo}" alt="" style="height:36px;width:36px;object-fit:contain"/>` : ""}
      <div><h1>${escapeHtml(rot.name)}</h1><div class="sub">Crew rotation · everyone moves one position each row · printed ${escapeHtml(new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" }))}</div></div></div>
    <table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>
    ${anyLacks ? `<div class="note">* Does not hold the certification the seat asks for.</div>` : ""}
    <script>window.onload=function(){setTimeout(function(){window.print()},250)}<\/script></body></html>`);
  w.document.close();
}

export function RotationsTab({ roster, stations, rotations, setRotations, anchor, onLoadDay }) {
  const [activeId, setActiveId] = useState(null);
  const [del, setDel] = useState(null);
  const [loadRow, setLoadRow] = useState(null);
  const [msg, setMsg] = useState("");
  const [q, setQ] = useState("");
  const [unitPick, setUnitPick] = useState("");
  const [custom, setCustom] = useState("");
  const [over, setOver] = useState(null);
  const drag = useRef(null); // { kind: "emp"|"crew"|"pos", id }

  const rot = rotations.find((r) => r.id === activeId) || rotations[0] || null;
  const today = todayStr();
  const update = (patch) => setRotations(rotations.map((r) => (r.id === rot.id ? { ...r, ...patch } : r)));
  const flash = (t) => { setMsg(t); setTimeout(() => setMsg(""), 2500); };
  const create = () => { const r = blankRotation(); setRotations([...rotations, r]); setActiveId(r.id); };

  const sch = rot ? buildSchedule(rot, roster, stations, anchor) : null;
  const people = sortRoster(roster).filter((e) => !q || e.name.toLowerCase().includes(q.toLowerCase()));
  const used = new Set((rot?.crew || []).map((c) => c.empId).filter(Boolean));

  // ── positions
  const addSeats = (unitId) => {
    for (const s of stations) { const u = s.units.find((x) => x.id === unitId); if (u) { update({ positions: [...rot.positions, ...u.slots.map((sl) => ({ id: uid(), label: `${u.label} · ${sl.label}`, slotId: sl.id }))] }); return; } }
  };
  const addCustom = () => { const t = custom.trim(); if (!t) return; update({ positions: [...rot.positions, { id: uid(), label: t, slotId: null }] }); setCustom(""); };
  // ── crew
  const addEmp = (e) => update({ crew: [...rot.crew, { id: uid(), empId: e.id, label: e.name }] });
  const move = (key, id, dir) => { const arr = [...rot[key]]; const i = arr.findIndex((x) => x.id === id); const j = i + dir; if (i < 0 || j < 0 || j >= arr.length) return; [arr[i], arr[j]] = [arr[j], arr[i]]; update({ [key]: arr }); };
  const reorder = (key, fromId, toId) => { const arr = [...rot[key]]; const a = arr.findIndex((x) => x.id === fromId), b = arr.findIndex((x) => x.id === toId); if (a < 0 || b < 0 || a === b) return; const [m] = arr.splice(a, 1); arr.splice(b, 0, m); update({ [key]: arr }); };
  const remove = (key, id) => update({ [key]: rot[key].filter((x) => x.id !== id) });

  // ── drag and drop (mouse + touch polyfill; every drop target must cancel dragenter AND dragover)
  const start = (kind, id) => (ev) => { drag.current = { kind, id }; try { ev.dataTransfer.setData("text", id); ev.dataTransfer.effectAllowed = "move"; } catch { /* ignore */ } };
  const stop = () => { drag.current = null; setOver(null); };
  const ok = (ev) => ev.preventDefault();
  const hover = (id) => (ev) => { ev.preventDefault(); if (over !== id) setOver(id); };
  const leave = (ev) => { if (!ev.currentTarget.contains(ev.relatedTarget)) setOver(null); };
  const dropCrewZone = (ev) => { ev.preventDefault(); const d = drag.current; stop(); if (d?.kind === "emp") { const e = roster.find((x) => x.id === d.id); if (e) addEmp(e); } };
  const dropOnCrew = (cid) => (ev) => {
    ev.preventDefault(); const d = drag.current; stop(); if (!d) return;
    if (d.kind === "crew") reorder("crew", d.id, cid);
    else if (d.kind === "emp") { const e = roster.find((x) => x.id === d.id); if (e) update({ crew: rot.crew.map((c) => (c.id === cid ? { ...c, empId: e.id, label: e.name } : c)) }); }
  };
  const dropOnPos = (pid) => (ev) => { ev.preventDefault(); const d = drag.current; stop(); if (d?.kind === "pos") reorder("positions", d.id, pid); };

  // ── output
  const copyTable = () => {
    const text = tableMatrix(sch).map((r) => r.join("\t")).join("\n");
    const fallback = () => { const t = document.createElement("textarea"); t.value = text; document.body.appendChild(t); t.select(); try { document.execCommand("copy"); flash("Copied to clipboard"); } catch { flash("Copy failed — use Export CSV"); } document.body.removeChild(t); };
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(text).then(() => flash("Copied to clipboard"), fallback); else fallback();
  };
  const exportCsv = () => {
    const csv = tableMatrix(sch).map((r) => r.map(csvCell).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const a = document.createElement("a"); a.href = url; a.download = `${(rot.name || "rotation").replace(/[^A-Za-z0-9 _-]/g, "").trim() || "rotation"}.csv`;
    document.body.appendChild(a); a.click(); document.body.removeChild(a); setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const doLoad = () => {
    const assign = {}; loadRow.cells.forEach((c) => { if (c.slotId && c.empId) assign[c.slotId] = c.empId; });
    onLoadDay(loadRow.date, assign); flash(`Loaded ${fmtDateShort(loadRow.date)} onto the board`); setLoadRow(null);
  };

  const th = { background: C.navy, color: "#F5F4EF", padding: "7px 10px", fontSize: 12, fontWeight: 800, textAlign: "left", border: `1px solid ${C.navy}`, whiteSpace: "nowrap" };
  const td = { padding: "6px 10px", fontSize: 13, color: C.text, border: `1px solid ${C.border}`, background: C.bg1, whiteSpace: "nowrap" };
  const h2 = { margin: "0 0 10px", fontSize: 15, fontWeight: 900, color: C.navy, borderLeft: `4px solid ${C.teal}`, paddingLeft: 9 };
  const N = rot?.positions.length || 0, M = rot?.crew.length || 0;

  return (
    <div style={{ padding: 14, maxWidth: 1000 }}>
      <SectionTitle sub="Pick the seats, drag people in from the roster, and everyone shifts one seat each row. This is a reference. It never changes the board unless you tap → Board on a row.">
        🔄 Rotation Scheduler
      </SectionTitle>

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 14 }}>
        {rotations.map((r) => (
          <button key={r.id} onClick={() => setActiveId(r.id)} style={{ background: r.id === rot?.id ? C.navy : C.bg1, color: r.id === rot?.id ? "#F5F4EF" : C.navy, border: `1px solid ${r.id === rot?.id ? C.navy : C.borderHi}`, borderRadius: 8, padding: "7px 13px", fontSize: 13, fontWeight: 800, cursor: "pointer" }}>{r.name || "Untitled"}</button>
        ))}
        <Btn onClick={create} variant={rot ? "secondary" : "primary"}>+ New Rotation</Btn>
      </div>

      {!rot && (
        <div style={{ ...base.card, border: `2px dashed ${C.borderHi}`, textAlign: "center", padding: "32px 18px" }}>
          <div style={{ fontSize: 14, fontWeight: 800, color: C.text, marginBottom: 6 }}>No rotations yet</div>
          <div style={{ fontSize: 12, color: C.textSub, maxWidth: 460, margin: "0 auto 16px", lineHeight: 1.6 }}>
            Make one per unit or crew. Example: Engine 22 seats (Officer/FFIC, Operator, Firefighter) with three people rotating through them.
          </div>
          <Btn onClick={create} variant="primary">Create first rotation</Btn>
        </div>
      )}

      {rot && (
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          {/* SETUP */}
          <div style={base.card}>
            <h2 style={h2}>1 · Setup</h2>
            <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "flex-end" }}>
              <div style={{ flex: "2 1 220px" }}>
                <label style={base.lbl}>Rotation name</label>
                <input style={base.input} value={rot.name} onFocus={(e) => { if (e.target.value === "New rotation") e.target.select(); }} onChange={(e) => update({ name: e.target.value })} placeholder="e.g. Engine 22 · A crew" />
              </div>
              <div>
                <label style={base.lbl}>Cycle length (rows)</label>
                <input style={{ ...base.input, width: 110 }} type="number" min={1} max={60} value={rot.cycleDays} onChange={(e) => update({ cycleDays: e.target.value })} />
              </div>
              <div>
                <label style={base.lbl}>Row 1 date</label>
                <input style={{ ...base.input, width: 165 }} type="date" value={rot.startDate} onChange={(e) => update({ startDate: e.target.value })} />
              </div>
              <div>
                <label style={base.lbl}>Days between rows</label>
                <input style={{ ...base.input, width: 110 }} type="number" min={1} max={30} value={rot.stepDays} onChange={(e) => update({ stepDays: e.target.value })} />
              </div>
            </div>
            <div style={{ fontSize: 11, color: C.textSub, marginTop: 6 }}>Days between rows: 1 = every calendar day · 3 = one row per full 24/24/24 cycle (same unit each row) · 7 = weekly.</div>
          </div>

          {/* POSITIONS */}
          <div style={base.card}>
            <h2 style={h2}>2 · Positions (seats)</h2>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 10 }}>
              {rot.positions.map((p, i) => (
                <div key={p.id} onDragEnter={ok} onDragOver={hover("p" + p.id)} onDrop={dropOnPos(p.id)} onDragLeave={leave}
                  style={{ background: over === "p" + p.id ? C.accentDim : C.bg2, border: `1px solid ${over === "p" + p.id ? C.accent : C.border}`, borderRadius: 8, padding: "5px 8px", display: "flex", alignItems: "center", gap: 6, fontSize: 12, fontWeight: 700, color: C.text }}>
                  <span draggable onDragStart={start("pos", p.id)} onDragEnd={stop} title="Drag to reorder" style={{ cursor: "grab", color: C.textSub, fontSize: 15 }}>⠿</span>
                  <button onClick={() => move("positions", p.id, -1)} disabled={i === 0} aria-label="Move left" style={{ background: "none", border: "none", cursor: "pointer", color: C.textSub, padding: 0 }}>◀</button>
                  <span>{p.label}{p.slotId ? "" : " ✎"}</span>
                  <button onClick={() => move("positions", p.id, 1)} disabled={i === N - 1} aria-label="Move right" style={{ background: "none", border: "none", cursor: "pointer", color: C.textSub, padding: 0 }}>▶</button>
                  <button onClick={() => remove("positions", p.id)} aria-label={`Remove ${p.label}`} style={{ background: "none", border: "none", cursor: "pointer", color: C.red, fontWeight: 900, padding: "0 2px" }}>×</button>
                </div>
              ))}
              {!N && <div style={{ fontSize: 12, color: C.textMuted }}>No seats yet. Add an apparatus below.</div>}
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
              <select style={{ ...base.input, width: 250 }} value={unitPick} onChange={(e) => setUnitPick(e.target.value)}>
                <option value="">Add seats from an apparatus…</option>
                {stations.map((s) => (
                  <optgroup key={s.id} label={s.label}>
                    {s.units.filter((u) => u.slots.length).map((u) => <option key={u.id} value={u.id}>{u.label} ({u.slots.length} seats)</option>)}
                  </optgroup>
                ))}
              </select>
              <Btn onClick={() => { if (unitPick) { addSeats(unitPick); setUnitPick(""); } }} disabled={!unitPick} variant="secondary">Add seats</Btn>
              <input style={{ ...base.input, width: 200 }} value={custom} onChange={(e) => setCustom(e.target.value)} onKeyDown={(e) => e.key === "Enter" && addCustom()} placeholder="Or type a custom seat" />
              <Btn onClick={addCustom} disabled={!custom.trim()} variant="ghost">+ Add</Btn>
            </div>
          </div>

          {/* CREW */}
          <div style={base.card}>
            <h2 style={h2}>3 · Crew (drag from the roster)</h2>
            <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "flex-start" }}>
              <div style={{ flex: "1 1 240px", minWidth: 0 }}>
                <label style={base.lbl}>Roster · drag, or tap to add</label>
                <input style={{ ...base.input, marginBottom: 6 }} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name" />
                <div style={{ maxHeight: 300, overflowY: "auto", border: `1px solid ${C.border}`, borderRadius: 8, background: C.bg2, padding: 6, display: "flex", flexDirection: "column", gap: 4 }}>
                  {people.map((e) => {
                    const ud = e.unit ? unitDef(e.unit) : null;
                    return (
                      <div key={e.id} draggable onDragStart={start("emp", e.id)} onDragEnd={stop} onClick={() => addEmp(e)}
                        style={{ background: C.bg1, border: `1px solid ${used.has(e.id) ? C.greenBorder : C.border}`, borderRadius: 7, padding: "6px 9px", cursor: "grab", display: "flex", alignItems: "center", gap: 6, fontSize: 12, fontWeight: 700, color: C.text }}>
                        <span style={{ flex: 1 }}>{e.name}</span>
                        <span style={{ fontSize: 10, color: C.textSub }}>{e.rank}</span>
                        {ud && <span style={{ fontSize: 10, fontWeight: 800, color: ud.text }}>U{e.unit}</span>}
                        {used.has(e.id) && <span style={{ fontSize: 10, color: C.green }}>✓</span>}
                      </div>
                    );
                  })}
                  {!people.length && <div style={{ fontSize: 12, color: C.textMuted, padding: 8 }}>{roster.length ? "No match" : "Roster is empty. Import it on the Roster tab."}</div>}
                </div>
              </div>
              <div style={{ flex: "1.3 1 300px", minWidth: 0 }}>
                <label style={base.lbl}>Crew · starts in the seats in this order on row 1</label>
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  {rot.crew.map((m, i) => (
                    <div key={m.id} onDragEnter={ok} onDragOver={hover("c" + m.id)} onDrop={dropOnCrew(m.id)} onDragLeave={leave}
                      style={{ background: over === "c" + m.id ? C.accentDim : C.bg1, border: `1px solid ${over === "c" + m.id ? C.accent : C.border}`, borderRadius: 9, padding: "6px 9px", display: "flex", gap: 8, alignItems: "center" }}>
                      <span draggable onDragStart={start("crew", m.id)} onDragEnd={stop} title="Drag to reorder" style={{ cursor: "grab", color: C.textSub, fontSize: 16 }}>⠿</span>
                      <button onClick={() => move("crew", m.id, -1)} disabled={i === 0} aria-label="Move up" style={{ background: "none", border: "none", cursor: "pointer", color: C.textSub, padding: 0 }}>▲</button>
                      <button onClick={() => move("crew", m.id, 1)} disabled={i === M - 1} aria-label="Move down" style={{ background: "none", border: "none", cursor: "pointer", color: C.textSub, padding: 0 }}>▼</button>
                      <span style={{ fontSize: 12, fontWeight: 900, color: C.textSub, width: 16 }}>{i + 1}</span>
                      {m.empId
                        ? <span style={{ flex: 1, fontSize: 13, fontWeight: 800, color: C.text }}>{personName(m, roster)}</span>
                        : <input style={{ ...base.input, flex: 1, padding: "5px 8px", fontSize: 13 }} value={m.label} onChange={(e) => update({ crew: rot.crew.map((c) => (c.id === m.id ? { ...c, label: e.target.value } : c)) })} placeholder="Type a name" />}
                      <Btn onClick={() => remove("crew", m.id)} variant="danger" size="sm">✕</Btn>
                    </div>
                  ))}
                  <div onDragEnter={ok} onDragOver={hover("zone")} onDrop={dropCrewZone} onDragLeave={leave}
                    style={{ border: `2px dashed ${over === "zone" ? C.accent : C.borderHi}`, background: over === "zone" ? C.accentDim : C.bg2, borderRadius: 9, padding: "12px 8px", textAlign: "center", fontSize: 12, color: C.textSub }}>
                    Drop a roster name here to add to the crew
                    <div style={{ marginTop: 6 }}><Btn onClick={() => update({ crew: [...rot.crew, { id: uid(), empId: null, label: "" }] })} variant="ghost" size="sm">+ Typed name</Btn></div>
                  </div>
                </div>
              </div>
            </div>
            <div style={{ marginTop: 10, fontSize: 12, fontWeight: 800, color: N && N === M ? C.green : C.amber }}>
              {N} seat{N !== 1 ? "s" : ""} · {M} crew{" "}
              {!N ? "· add seats first" : N === M ? "✓ ready" : M < N ? `· add ${N - M} more crew` : `· remove ${M - N} crew`}
            </div>
          </div>

          {/* SCHEDULE */}
          <div style={base.card}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 10 }}>
              <h2 style={{ ...h2, margin: 0, flex: 1 }}>4 · Schedule</h2>
              {msg && <span style={{ fontSize: 12, fontWeight: 800, color: C.green }}>{msg}</span>}
              <Btn onClick={copyTable} disabled={!sch} variant="secondary" size="sm">Copy Table</Btn>
              <Btn onClick={exportCsv} disabled={!sch} variant="secondary" size="sm">Export CSV</Btn>
              <Btn onClick={() => printSchedule(rot, sch)} disabled={!sch} variant="secondary" size="sm">🖨 Print</Btn>
              <Btn onClick={() => setDel(rot)} variant="danger" size="sm">Delete rotation</Btn>
            </div>
            {!sch && <div style={{ fontSize: 13, color: C.textSub }}>The table appears when the number of crew equals the number of seats.</div>}
            {sch && (
              <div style={{ overflowX: "auto" }}>
                <table style={{ borderCollapse: "collapse", minWidth: "100%" }}>
                  <thead><tr><th style={th}>Day</th><th style={th}>Date</th><th style={th}>Unit</th>{sch.headers.map((h, i) => <th key={i} style={th}>{h}</th>)}<th style={th} aria-label="Load on board"></th></tr></thead>
                  <tbody>
                    {sch.rows.map((r) => {
                      const ud = r.unit ? unitDef(r.unit) : null;
                      const isToday = r.date === today;
                      const loadable = r.cells.some((c) => c.slotId && c.empId);
                      return (
                        <tr key={r.d}>
                          <td style={{ ...td, fontWeight: 800, boxShadow: isToday ? `inset 4px 0 0 ${C.accent}` : "none" }}>{r.d + 1}</td>
                          <td style={td}>{fmtDateShort(r.date)}</td>
                          <td style={{ ...td, fontWeight: 800, color: ud?.text }}>{r.unit ? "U" + r.unit : ""}</td>
                          {r.cells.map((c, j) => (
                            <td key={j} style={td} title={c.lacks ? `Does not hold the ${c.need} cert this seat asks for` : undefined}>
                              {c.name}{c.lacks && <span style={{ color: C.red, fontWeight: 900 }}> ⚠</span>}
                            </td>
                          ))}
                          <td style={{ ...td, padding: "3px 6px" }}>{loadable && onLoadDay && <Btn onClick={() => setLoadRow(r)} variant="ghost" size="sm">→ Board</Btn>}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            {sch && sch.rows.some((r) => r.cells.some((c) => c.lacks)) && <div style={{ fontSize: 11, color: C.textSub, marginTop: 8 }}>⚠ = that person does not hold the certification the seat asks for. It is only a heads-up; nothing is blocked.</div>}
          </div>
        </div>
      )}

      {del && <Confirm msg={`Delete rotation “${del.name}”?`} yesLabel="Delete" onYes={() => { const rest = rotations.filter((r) => r.id !== del.id); setRotations(rest); setActiveId(rest[0]?.id || null); setDel(null); }} onNo={() => setDel(null)} />}
      {loadRow && <Confirm msg={`Put this row on the board for ${fmtDateShort(loadRow.date)}? The people are assigned to their matching seats on this unit's board and marked on duty. Anyone already in another seat that day is moved.`} yesLabel="Load onto board" yesVariant="primary" onYes={doLoad} onNo={() => setLoadRow(null)} />}
    </div>
  );
}
