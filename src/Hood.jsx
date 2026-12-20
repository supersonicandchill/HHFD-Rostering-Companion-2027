import React, { useState } from "react";
import { CERT_DEFS, RANKS, DEFAULT_RULES, DEFAULT_ABSENCES, withRankCerts, uid } from "./lib/core.js";
import { SyncPanel } from "./Sync.jsx";
import { buildExport, downloadJSON, parseBackup, applyBackup, wipeAll } from "./lib/backup.js";
import { setCustomLogo, clearCustomLogo, hasCustomLogo, getLogoSync } from "./lib/logo.js";
import { C, Btn, base, SectionTitle, Modal, Confirm } from "./ui.jsx";
import { RotationModal } from "./Tabs.jsx";

const Card = ({ children }) => <div style={{ ...base.card, marginBottom: 14 }}>{children}</div>;
const Check = ({ checked, onChange, title, desc }) => (
  <label style={{ display: "flex", gap: 10, alignItems: "flex-start", cursor: "pointer", padding: "6px 0" }}>
    <input type="checkbox" checked={!!checked} onChange={(e) => onChange(e.target.checked)} style={{ marginTop: 3, width: 18, height: 18, flexShrink: 0 }} />
    <span><b style={{ fontSize: 13, color: C.text }}>{title}</b>{desc && <><br /><span style={{ fontSize: 12, color: C.textSub }}>{desc}</span></>}</span>
  </label>
);

export default function UnderTheHood({ rules, setRules, stations, setStations, thresholds, setThresholds, absences, setAbsences,
  roster, setRoster, anchor, setAnchor, onLogoChange, saveError }) {
  const [msg, setMsg] = useState("");
  const [confirm, setConfirm] = useState(null);
  const [pendingBackup, setPendingBackup] = useState(null);
  const [calOpen, setCalOpen] = useState(false);
  const [tMin, setTMin] = useState(String(thresholds.min));
  const [tMax, setTMax] = useState(String(thresholds.max));
  const flash = (t) => { setMsg(t); setTimeout(() => setMsg(""), 3500); };
  const upd = (patch) => setRules({ ...rules, ...patch });

  function saveThresholds() {
    const mn = parseInt(tMin, 10), mx = parseInt(tMax, 10);
    if (isNaN(mn) || isNaN(mx) || mn < 1 || mx < mn) { flash("Minimum must be at least 1 and not above the maximum."); return; }
    setThresholds({ min: mn, max: mx }); flash("Saved.");
  }
  function toggleRankCert(rank, cert) {
    const cur = rules.rankCerts[rank] || [];
    const next = cur.includes(cert) ? cur.filter((c) => c !== cert) : [...cur, cert];
    upd({ rankCerts: { ...rules.rankCerts, [rank]: next } });
  }
  function applyRankRules() {
    setRoster(roster.map((e) => withRankCerts(e, rules)));
    setConfirm(null); flash("Rank rules applied. Certs were added where a rank implies them. Nothing was removed.");
  }
  function setMin(stId, unitId, v) {
    const n = Math.max(0, Math.min(20, parseInt(v, 10) || 0));
    setStations(stations.map((s) => s.id !== stId ? s : { ...s, units: s.units.map((u) => u.id !== unitId ? u : { ...u, minSlots: n }) }));
  }
  function setReq(stId, unitId, slotId, v) {
    setStations(stations.map((s) => s.id !== stId ? s : { ...s, units: s.units.map((u) => u.id !== unitId ? u : { ...u, slots: u.slots.map((sl) => sl.id !== slotId ? sl : { ...sl, requiredCert: v || null }) }) }));
  }
  const updAbs = (key, patch) => setAbsences(absences.map((a) => (a.key === key ? { ...a, ...patch } : a)));
  function addAbs() { setAbsences([...absences, { key: "x" + uid(), label: "New status", color: "#475569", icon: "•" }]); }
  function delAbs(a) {
    const inUse = roster.filter((e) => e.absence === a.key).length;
    setConfirm({ msg: `Delete the "${a.label}" status?${inUse ? ` ${inUse} ${inUse === 1 ? "person has" : "people have"} it right now and will be marked present.` : ""}`,
      yes: () => { setRoster(roster.map((e) => (e.absence === a.key ? { ...e, absence: null } : e))); setAbsences(absences.filter((x) => x.key !== a.key)); setConfirm(null); } });
  }
  function onLogoFile(e) {
    const f = e.target.files?.[0]; if (!f) return;
    if (!/^image\//.test(f.type)) { flash("Please choose an image file (PNG or JPG)."); return; }
    const img = new Image(); const url = URL.createObjectURL(f);
    img.onload = () => {
      const max = 300, sc = Math.min(1, max / Math.max(img.width, img.height));
      const cv = document.createElement("canvas"); cv.width = Math.round(img.width * sc); cv.height = Math.round(img.height * sc);
      cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height);
      setCustomLogo(cv.toDataURL("image/png")); URL.revokeObjectURL(url); onLogoChange(); flash("Logo updated.");
    };
    img.onerror = () => { URL.revokeObjectURL(url); flash("That image could not be read."); };
    img.src = url; e.target.value = "";
  }
  async function onBackupFile(e) {
    const f = e.target.files?.[0]; if (!f) return;
    try { setPendingBackup(parseBackup(await f.text())); } catch (ex) { flash(ex.message); }
    e.target.value = "";
  }
  const stamp = new Date().toISOString().slice(0, 10);
  const th = { fontSize: 10, fontWeight: 800, color: C.textSub, textTransform: "uppercase", letterSpacing: 0.8, padding: "4px 6px", textAlign: "center" };

  return (
    <div style={{ padding: 14, maxWidth: 900, margin: "0 auto" }}>
      {msg && <div style={{ position: "sticky", top: 70, zIndex: 50, background: C.navy, color: "#F5F4EF", borderRadius: 8, padding: "9px 14px", fontSize: 13, fontWeight: 700, marginBottom: 10 }}>{msg}</div>}
      {saveError && <div style={{ background: C.redDim, border: `1px solid ${C.redBorder}`, color: C.red, borderRadius: 8, padding: "9px 14px", fontSize: 13, fontWeight: 700, marginBottom: 10 }}>This device could not save your last change (storage may be full or blocked). Export a backup below.</div>}

      <Card>
        <SectionTitle sub="The numbers the board checks against.">Staffing targets</SectionTitle>
        <div style={{ display: "flex", gap: 10, alignItems: "flex-end", flexWrap: "wrap" }}>
          <div><label style={base.lbl}>Minimum on duty</label><input style={{ ...base.input, width: 110 }} type="number" min={1} value={tMin} onChange={(e) => setTMin(e.target.value)} /></div>
          <div><label style={base.lbl}>Maximum on duty</label><input style={{ ...base.input, width: 110 }} type="number" min={1} value={tMax} onChange={(e) => setTMax(e.target.value)} /></div>
          <Btn variant="primary" onClick={saveThresholds}>Save</Btn>
        </div>
      </Card>

      <Card>
        <SectionTitle sub="Minimum people to call an apparatus staffed, and the certification each seat requires. Add or remove apparatus and seats on the Apparatus tab.">Apparatus minimums and seat requirements</SectionTitle>
        {stations.map((st) => (
          <div key={st.id} style={{ marginBottom: 12 }}>
            <div style={{ fontWeight: 900, fontSize: 13, color: st.color, marginBottom: 4 }}>{st.label}{st.code ? ` (home station ${st.code})` : ""}</div>
            {st.units.map((u) => (
              <div key={u.id} style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", padding: "6px 0", borderTop: `1px solid ${C.border}` }}>
                <div style={{ width: 150, fontSize: 13, fontWeight: 700, color: C.text }}>{u.label}</div>
                {u.backup ? <span style={{ fontSize: 11, color: C.amber, fontWeight: 700, width: 92 }}>backup unit</span> : (
                  <label style={{ fontSize: 11, color: C.textSub, display: "flex", alignItems: "center", gap: 5, width: 92 }}>min
                    <input type="number" min={0} max={20} value={u.minSlots} onChange={(e) => setMin(st.id, u.id, e.target.value)} style={{ ...base.input, width: 52, padding: "5px 6px" }} />
                  </label>
                )}
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", flex: 1 }}>
                  {u.slots.map((sl) => (
                    <label key={sl.id} style={{ fontSize: 11, color: C.textSub, display: "flex", flexDirection: "column", gap: 2 }}>{sl.label}
                      <select value={sl.requiredCert || ""} onChange={(e) => setReq(st.id, u.id, sl.id, e.target.value)} style={{ ...base.input, padding: "4px 6px", fontSize: 12, width: 112 }}>
                        <option value="">Anyone</option>
                        {CERT_DEFS.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
                      </select>
                    </label>
                  ))}
                </div>
              </div>
            ))}
          </div>
        ))}
      </Card>

      <Card>
        <SectionTitle sub="What the app assumes about people. Every change takes effect immediately.">Rules</SectionTitle>
        <Check checked={rules.pmSatisfiesEmt} onChange={(v) => upd({ pmSatisfiesEmt: v })} title="A paramedic can fill an EMT seat" desc="Off means EMT seats need someone with the EMT cert ticked." />
        <Check checked={rules.secondaryFFICSatisfiesOfficer} onChange={(v) => upd({ secondaryFFICSatisfiesOfficer: v })} title="Secondary FFICs can fill Officer/FFIC seats" desc="People flagged “2nd FFIC” on the Roster." />
        <Check checked={rules.autoFill?.officersFillOtherSlots} onChange={(v) => upd({ autoFill: { ...rules.autoFill, officersFillOtherSlots: v } })} title="Auto-fill may seat officers in non-officer seats" desc="Only when needed. Senior officers are kept for the Officer/FFIC seat first." />
        <div style={{ marginTop: 12, overflowX: "auto" }}>
          <div style={{ fontSize: 12, fontWeight: 800, color: C.navy, marginBottom: 4 }}>Certs a rank assumes</div>
          <div style={{ fontSize: 12, color: C.textSub, marginBottom: 6, lineHeight: 1.5 }}>Example: everyone above firefighter is assumed to be a paramedic. Used when you import or add someone and when you press Apply.</div>
          <table style={{ borderCollapse: "collapse", minWidth: 420 }}>
            <thead><tr><th style={{ ...th, textAlign: "left" }}>Rank</th>{CERT_DEFS.map((c) => <th key={c.key} style={{ ...th, color: c.color }}>{c.label}</th>)}</tr></thead>
            <tbody>{RANKS.map((r) => (
              <tr key={r} style={{ borderTop: `1px solid ${C.border}` }}>
                <td style={{ padding: "6px", fontWeight: 800, fontSize: 13 }}>{r}</td>
                {CERT_DEFS.map((c) => <td key={c.key} style={{ textAlign: "center" }}><input type="checkbox" checked={(rules.rankCerts[r] || []).includes(c.key)} onChange={() => toggleRankCert(r, c.key)} style={{ width: 18, height: 18 }} /></td>)}
              </tr>))}</tbody>
          </table>
          <div style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
            <Btn variant="secondary" onClick={() => setConfirm({ msg: "Add the certs these rules imply to everyone on the roster? Certs are only added, never removed.", yes: applyRankRules, label: "Apply", variant: "primary" })}>Apply rank rules to the roster</Btn>
            <Btn variant="ghost" onClick={() => setConfirm({ msg: "Reset all rules to their defaults?", yes: () => { setRules(DEFAULT_RULES); setConfirm(null); }, label: "Reset", variant: "danger" })}>Reset rules to defaults</Btn>
          </div>
        </div>
      </Card>

      <Card>
        <SectionTitle sub="The labels people can be marked with on the Roster.">Absence types</SectionTitle>
        {absences.map((a) => (
          <div key={a.key} style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 6, flexWrap: "wrap" }}>
            <input value={a.icon} onChange={(e) => updAbs(a.key, { icon: e.target.value })} style={{ ...base.input, width: 52, textAlign: "center" }} />
            <input value={a.label} onChange={(e) => updAbs(a.key, { label: e.target.value })} style={{ ...base.input, flex: 1, minWidth: 130 }} />
            <input type="color" value={a.color} onChange={(e) => updAbs(a.key, { color: e.target.value })} style={{ width: 40, height: 36, padding: 0, border: "none", background: "none" }} />
            <Btn variant="danger" size="sm" onClick={() => delAbs(a)}>✕</Btn>
          </div>
        ))}
        <div style={{ display: "flex", gap: 8, marginTop: 6 }}>
          <Btn variant="secondary" size="sm" onClick={addAbs}>+ Add status</Btn>
          <Btn variant="ghost" size="sm" onClick={() => setAbsences(DEFAULT_ABSENCES)}>Restore defaults</Btn>
        </div>
      </Card>

      <Card>
        <SectionTitle sub="Shown in the header and on the printout.">Logo and printout</SectionTitle>
        <div style={{ display: "flex", gap: 14, alignItems: "center", flexWrap: "wrap" }}>
          {getLogoSync() && <img src={getLogoSync()} alt="Current logo" style={{ width: 64, height: 64, objectFit: "contain" }} />}
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <label style={{ display: "inline-block" }}>
              <span style={{ display: "inline-flex", alignItems: "center", padding: "9px 16px", background: C.bg1, border: `1px solid ${C.borderHi}`, borderRadius: 8, fontWeight: 700, fontSize: 13, color: C.navy, cursor: "pointer" }}>Upload logo…</span>
              <input type="file" accept="image/*" onChange={onLogoFile} style={{ display: "none" }} />
            </label>
            {hasCustomLogo() && <Btn variant="ghost" onClick={async () => { await clearCustomLogo(); onLogoChange(); flash("Back to the HHFD badge."); }}>Use the HHFD badge</Btn>}
          </div>
        </div>
        <div style={{ marginTop: 10 }}>
          <Check checked={rules.print?.logo !== false} onChange={(v) => upd({ print: { ...rules.print, logo: v } })} title="Logo on the printout" />
          <Check checked={rules.print?.certStrip !== false} onChange={(v) => upd({ print: { ...rules.print, certStrip: v } })} title="Cert count strip on the printout" />
          <Check checked={rules.print?.unassigned !== false} onChange={(v) => upd({ print: { ...rules.print, unassigned: v } })} title="List unassigned on-duty people on the printout" />
          <Check checked={rules.print?.notes !== false} onChange={(v) => upd({ print: { ...rules.print, notes: v } })} title="Shift notes on the printout" />
        </div>
      </Card>

      <Card>
        <SectionTitle sub="Which unit works which day. Change it if the calendar is ever off.">Shift calendar</SectionTitle>
        <div style={{ fontSize: 13, color: C.textSub, marginBottom: 8 }}>{anchor ? `Reference: Unit ${anchor.unit} on duty ${anchor.date}.` : "Not set yet."}</div>
        <Btn variant="secondary" onClick={() => setCalOpen(true)}>Set reference day</Btn>
      </Card>

      <Card>
        <SyncPanel flash={flash} onDownloadSnapshot={() => { downloadJSON(buildExport("full"), `HHFD-snapshot-${stamp}.json`); flash("Downloaded. Save it in your OneDrive folder. It has names and badge numbers."); }} />
      </Card>

      <Card>
        <SectionTitle sub="Without shared data, everything is stored on THIS device only. To move it to another device, export from one and import on the other.">Data</SectionTitle>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 10 }}>
          <Btn variant="primary" onClick={() => { downloadJSON(buildExport("settings"), `HHFD-roster-and-settings-${stamp}.json`); flash("Downloaded. This file has names and badge numbers. Share it only with people who should have them."); }}>⬇ Export roster + settings</Btn>
          <Btn variant="secondary" onClick={() => { downloadJSON(buildExport("full"), `HHFD-full-backup-${stamp}.json`); flash("Downloaded the full backup."); }}>⬇ Full backup (incl. day boards)</Btn>
          <label>
            <span style={{ display: "inline-flex", alignItems: "center", padding: "9px 16px", background: C.bg1, border: `1px solid ${C.borderHi}`, borderRadius: 8, fontWeight: 700, fontSize: 13, color: C.navy, cursor: "pointer" }}>⬆ Import a backup file…</span>
            <input type="file" accept=".json,application/json" onChange={onBackupFile} style={{ display: "none" }} />
          </label>
        </div>
        <Btn variant="danger" size="sm" onClick={() => setConfirm({ msg: "Erase ALL HHFD Staffing data on this device (roster, settings, boards)? Export a backup first. This cannot be undone.", yes: () => { wipeAll(); try { localStorage.removeItem("hhfd_active_unit"); } catch {} window.location.reload(); }, label: "Erase everything" })}>Erase all data on this device</Btn>
      </Card>

      {calOpen && <RotationModal anchor={anchor} onSave={(a) => { setAnchor(a); setCalOpen(false); }} onClose={() => setCalOpen(false)} />}
      {confirm && <Confirm msg={confirm.msg} yesLabel={confirm.label || "Delete"} yesVariant={confirm.variant || "danger"} onYes={confirm.yes} onNo={() => setConfirm(null)} />}
      {pendingBackup && (
        <Modal title="Import this backup?" onClose={() => setPendingBackup(null)} width={420}>
          <p style={{ fontSize: 14, color: C.textSub, lineHeight: 1.7, marginTop: 0 }}>
            {pendingBackup.kind === "full" ? "Full backup" : "Roster + settings"} from {pendingBackup.exported?.slice(0, 10) || "unknown date"}
            {pendingBackup.hasRoster ? `, ${pendingBackup.hasRoster} people` : ""}. Importing <b>replaces</b> what this device has for the same items, then reloads the app.
          </p>
          <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
            <Btn variant="ghost" onClick={() => setPendingBackup(null)}>Cancel</Btn>
            <Btn variant="primary" onClick={() => { applyBackup(pendingBackup); window.location.reload(); }}>Import and reload</Btn>
          </div>
        </Modal>
      )}
    </div>
  );
}
