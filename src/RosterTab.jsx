import React, { useState } from "react";
import { CERT_DEFS, UNIT_DEFS, RANKS, ABSENCE_DEFS, unitDef, absenceDef, uid, emptyCerts, withRankCerts, assignDisplayNames, sortRoster } from "./lib/core.js";
import { C, Btn, base, CertChips, UnitBadge, AbsenceBadge, Modal, Confirm, FilterPill, SectionTitle } from "./ui.jsx";

function RosterTab({ roster, setRoster, stations, vacancies, setVacancies, onImport }) {
  const [q, setQ] = useState("");
  const [certFilt, setCertFilt] = useState(null);
  const [unitFilt, setUnitFilt] = useState(null);
  const [absFilt, setAbsFilt] = useState(null);
  const [editing, setEditing] = useState(null);
  const [del, setDel] = useState(null);

  const filtered = roster.filter((e) => {
    if (q && !(e.name + " " + (e.badge || "")).toLowerCase().includes(q.toLowerCase())) return false;
    if (certFilt && !e.certs[certFilt]) return false;
    if (unitFilt && e.unit !== unitFilt) return false;
    if (absFilt === "absent" && !e.absence) return false;
    if (absFilt === "available" && e.absence) return false;
    return true;
  });

  function saveEmp(emp) {
    const exists = emp.id && roster.find((e) => e.id === emp.id);
    const list = exists ? roster.map((e) => (e.id === emp.id ? emp : e)) : [...roster, { ...emp, id: uid() }];
    setRoster(sortRoster(assignDisplayNames(list)));
    setEditing(null);
  }
  function delEmp(id) { setRoster(roster.filter((e) => e.id !== id)); setDel(null); }
  function quickAbsence(emp, absKey) {
    setRoster(roster.map((e) => (e.id === emp.id ? { ...e, absence: e.absence === absKey ? null : absKey } : e)));
  }
  const absentCount = roster.filter((e) => e.absence).length;
  const newPerson = () => ({ id: "", name: "", last: "", first: "", rank: "FF/EMT", badge: "", certs: withRankCerts({ rank: "FF/EMT", certs: emptyCerts() }).certs, unit: null, station: "", secondaryFFIC: false, absence: null });

  return (
    <div style={{ padding: 14 }}>
      <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", marginBottom: 14 }}>
        <input style={{ ...base.input, width: 210 }} placeholder="Search name or badge…" value={q} onChange={(e) => setQ(e.target.value)} />
        <div style={{ display: "flex", gap: 5, flex: 1, flexWrap: "wrap", alignItems: "center" }}>
          <FilterPill label={`All (${roster.length})`} active={!certFilt && !unitFilt && !absFilt} color={C.textSub} onClick={() => { setCertFilt(null); setUnitFilt(null); setAbsFilt(null); }} />
          <FilterPill label={`Available (${roster.length - absentCount})`} active={absFilt === "available"} color={C.green} onClick={() => { setAbsFilt((p) => (p === "available" ? null : "available")); setCertFilt(null); setUnitFilt(null); }} />
          <FilterPill label={`Absent (${absentCount})`} active={absFilt === "absent"} color={C.red} onClick={() => { setAbsFilt((p) => (p === "absent" ? null : "absent")); setCertFilt(null); setUnitFilt(null); }} />
          {CERT_DEFS.map((c) => <FilterPill key={c.key} label={c.label} active={certFilt === c.key} color={c.color} onClick={() => { setCertFilt((p) => (p === c.key ? null : c.key)); setUnitFilt(null); setAbsFilt(null); }} />)}
          {UNIT_DEFS.map((u) => <FilterPill key={u.key} label={u.label} active={unitFilt === u.key} color={u.color} onClick={() => { setUnitFilt((p) => (p === u.key ? null : u.key)); setCertFilt(null); setAbsFilt(null); }} />)}
        </div>
        <Btn onClick={onImport} variant="secondary">⬆ Import Spreadsheet</Btn>
        <Btn onClick={() => setEditing(newPerson())} variant="primary">+ Add</Btn>
      </div>

      {roster.length === 0 && (
        <div style={{ ...base.card, textAlign: "center", padding: 28, marginBottom: 14 }}>
          <div style={{ fontWeight: 900, fontSize: 16, color: C.navy, marginBottom: 6 }}>The roster is empty</div>
          <div style={{ fontSize: 13, color: C.textSub, lineHeight: 1.6, marginBottom: 14 }}>
            Import your shift assignment spreadsheet, or load a roster file under Under the Hood → Data.
          </div>
          <Btn onClick={onImport} variant="primary">⬆ Import Spreadsheet</Btn>
        </div>
      )}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(290px,1fr))", gap: 8 }}>
        {filtered.map((emp) => {
          const ud = unitDef(emp.unit);
          const ad = absenceDef(emp.absence);
          return (
            <div key={emp.id} style={{ ...base.card, display: "flex", gap: 8, padding: "10px 13px", borderColor: ad ? ad.color + "70" : ud ? ud.border : C.border, opacity: ad ? 0.8 : 1 }}>
              {ud && !ad && <div style={{ width: 4, minHeight: 38, borderRadius: 2, background: ud.color }} />}
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 800, fontSize: 14, color: C.text, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                  {emp.name}
                  <span style={{ fontSize: 10, fontWeight: 700, color: C.textSub, marginLeft: 7 }}>{emp.rank}</span>
                </div>
                <div style={{ fontSize: 11, color: C.textSub, marginTop: 1 }}>
                  {emp.badge ? `#${emp.badge}` : "no badge"}{emp.station ? ` · Sta ${emp.station}` : ""}
                  {emp.projected && <span style={{ color: C.amber, fontWeight: 700 }}> · projected vacancy</span>}
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 5, marginTop: 4, flexWrap: "wrap" }}>
                  {ad ? <AbsenceBadge absKey={emp.absence} /> : <CertChips certs={emp.certs} secondaryFFIC={emp.secondaryFFIC} />}
                  {ud && !ad && <UnitBadge unitKey={emp.unit} small />}
                </div>
                <div style={{ display: "flex", gap: 3, marginTop: 6, flexWrap: "wrap" }}>
                  {ABSENCE_DEFS.map((a) => (
                    <button key={a.key} onClick={() => quickAbsence(emp, a.key)}
                      style={{ background: emp.absence === a.key ? a.color : C.bg1, color: emp.absence === a.key ? "#fff" : a.color,
                        border: `1px solid ${a.color}70`, borderRadius: 4, padding: "3px 7px", fontSize: 10, cursor: "pointer", minHeight: 24 }}>
                      {a.icon} {a.label}
                    </button>
                  ))}
                </div>
              </div>
              <div style={{ display: "flex", gap: 5, flexShrink: 0, alignSelf: "flex-start" }}>
                <Btn onClick={() => setEditing({ ...emp, certs: { ...emp.certs } })} variant="secondary" size="sm">✎</Btn>
                <Btn onClick={() => setDel(emp)} variant="danger" size="sm">✕</Btn>
              </div>
            </div>
          );
        })}
      </div>

      {vacancies && vacancies.length > 0 && (
        <div style={{ ...base.card, marginTop: 16 }}>
          <SectionTitle sub="From the (1) (2) (3) markers on the sheet. These are open positions, not people.">Open / projected vacancies</SectionTitle>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            {vacancies.map((v) => (
              <span key={v.id} style={{ background: C.amberDim, border: `1px solid ${C.amberBorder}`, color: C.amber, borderRadius: 8, padding: "5px 10px", fontSize: 12, fontWeight: 700 }}>
                {v.rank} · Unit {v.unit} · Sta {v.station || "?"} {v.marker ? `(${v.marker})` : ""}
                <button onClick={() => setVacancies(vacancies.filter((x) => x.id !== v.id))} title="Filled / dismiss"
                  style={{ marginLeft: 8, background: "none", border: "none", cursor: "pointer", color: C.amber, fontWeight: 900 }}>✕</button>
              </span>
            ))}
          </div>
        </div>
      )}

      {editing && <EmpModal emp={editing} stations={stations} onSave={saveEmp} onClose={() => setEditing(null)} />}
      {del && <Confirm msg={`Remove ${del.name} from the roster? This cannot be undone.`} onYes={() => delEmp(del.id)} onNo={() => setDel(null)} />}
    </div>
  );
}

function EmpModal({ emp, stations, onSave, onClose }) {
  const [last, setLast] = useState(emp.last || "");
  const [first, setFirst] = useState(emp.first || "");
  const [rank, setRank] = useState(emp.rank || "FF");
  const [badge, setBadge] = useState(emp.badge || "");
  const [certs, setCerts] = useState({ ...emptyCerts(), ...emp.certs });
  const [unit, setUnit] = useState(emp.unit || null);
  const [station, setStation] = useState(emp.station || "");
  const [sec, setSec] = useState(!!emp.secondaryFFIC);
  const [absence, setAbsence] = useState(emp.absence || null);
  const toggle = (k) => setCerts((p) => ({ ...p, [k]: !p[k] }));
  function pickRank(r) { setRank(r); setCerts((p) => withRankCerts({ rank: r, certs: p }).certs); } // adds implied certs, never removes
  function submit() {
    if (!last.trim()) return;
    onSave({ ...emp, last: last.trim(), first: first.trim(), name: last.trim(), rank, badge: badge.trim(), certs, unit, station, secondaryFFIC: sec, absence });
  }
  const stCodes = [...new Set((stations || []).map((s) => s.code).filter(Boolean))];
  const pill = (active, onClick, children, color) => (
    <button onClick={onClick} style={{ padding: "8px 12px", borderRadius: 8, cursor: "pointer", fontWeight: 800, fontSize: 12,
      background: active ? (color || C.navy) : C.bg1, color: active ? "#fff" : (color || C.textSub), border: `2px solid ${active ? (color || C.navy) : C.border}` }}>{children}</button>
  );
  return (
    <Modal title={emp.id ? `Edit: ${emp.name}` : "Add Personnel"} onClose={onClose} width={460}>
      <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        <div style={{ display: "flex", gap: 10 }}>
          <div style={{ flex: 1 }}><label style={base.lbl}>Last name</label><input style={base.input} value={last} onChange={(e) => setLast(e.target.value)} /></div>
          <div style={{ flex: 1 }}><label style={base.lbl}>First name (optional)</label><input style={base.input} value={first} onChange={(e) => setFirst(e.target.value)} /></div>
        </div>
        <div style={{ fontSize: 11, color: C.textMuted, marginTop: -8 }}>Shown as the last name only. If two people share a last name, a first initial is added automatically.</div>
        <div style={{ display: "flex", gap: 10 }}>
          <div style={{ flex: 1 }}>
            <label style={base.lbl}>Rank</label>
            <select style={base.input} value={rank} onChange={(e) => pickRank(e.target.value)}>
              {RANKS.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
          </div>
          <div style={{ flex: 1 }}><label style={base.lbl}>Badge #</label><input style={base.input} inputMode="numeric" value={badge} onChange={(e) => setBadge(e.target.value)} /></div>
        </div>
        <div>
          <label style={base.lbl}>Unit (shift)</label>
          <div style={{ display: "flex", gap: 8 }}>
            {pill(!unit, () => setUnit(null), "None")}
            {UNIT_DEFS.map((u) => <React.Fragment key={u.key}>{pill(unit === u.key, () => setUnit(u.key), u.label, u.color)}</React.Fragment>)}
          </div>
        </div>
        <div>
          <label style={base.lbl}>Home station</label>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {pill(!station, () => setStation(""), "None")}
            {stCodes.map((c) => <React.Fragment key={c}>{pill(station === c, () => setStation(c), `Sta ${c}`)}</React.Fragment>)}
            {pill(station === "BC", () => setStation("BC"), "BC")}
            {pill(station === "HQ", () => setStation("HQ"), "HQ")}
          </div>
        </div>
        <div>
          <label style={base.lbl}>Absence / Status</label>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {pill(!absence, () => setAbsence(null), "None")}
            {ABSENCE_DEFS.map((a) => <React.Fragment key={a.key}>{pill(absence === a.key, () => setAbsence(a.key), `${a.icon} ${a.label}`, a.color)}</React.Fragment>)}
          </div>
        </div>
        <div>
          <label style={base.lbl}>Certifications</label>
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            {CERT_DEFS.map((c) => (
              <div key={c.key} onClick={() => toggle(c.key)}
                style={{ display: "flex", alignItems: "center", gap: 12, padding: "9px 13px", borderRadius: 9, cursor: "pointer",
                  background: certs[c.key] ? c.color + "14" : C.bg1, border: `1px solid ${certs[c.key] ? c.color + "80" : C.border}` }}>
                <div style={{ width: 20, height: 20, borderRadius: 5, background: certs[c.key] ? c.color : C.bg3, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                  {certs[c.key] && <span style={{ color: "#fff", fontSize: 12, fontWeight: 800 }}>✓</span>}
                </div>
                <span style={{ fontWeight: 700, fontSize: 13, color: certs[c.key] ? c.color : C.textSub }}>{c.label}</span>
              </div>
            ))}
            <div onClick={() => setSec(!sec)}
              style={{ display: "flex", alignItems: "center", gap: 12, padding: "9px 13px", borderRadius: 9, cursor: "pointer",
                background: sec ? C.accentDim : C.bg1, border: `1px solid ${sec ? C.amberBorder : C.border}` }}>
              <div style={{ width: 20, height: 20, borderRadius: 5, background: sec ? C.accent : C.bg3, display: "flex", alignItems: "center", justifyContent: "center" }}>
                {sec && <span style={{ color: "#fff", fontSize: 12, fontWeight: 800 }}>✓</span>}
              </div>
              <span style={{ fontWeight: 700, fontSize: 13, color: sec ? C.amber : C.textSub }}>Secondary FFIC (can fill Officer/FFIC positions)</span>
            </div>
          </div>
        </div>
        <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", paddingTop: 4 }}>
          <Btn onClick={onClose} variant="ghost">Cancel</Btn>
          <Btn onClick={submit} variant="primary" disabled={!last.trim()}>{emp.id ? "Save Changes" : "Add Personnel"}</Btn>
        </div>
      </div>
    </Modal>
  );
}

export { RosterTab, EmpModal };
