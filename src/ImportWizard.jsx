import React, { useState, useMemo } from "react";
import { CERT_DEFS, RULES, certDef } from "./lib/core.js";
import { parseShiftFile, planImport, applyImport } from "./lib/importParse.js";
import { C, Btn, base, Modal, SectionTitle } from "./ui.jsx";

const MODES = [
  { key: "replace", title: "Replace: the sheet is the new roster", desc: "Typical for a new month or a new roster. People already on your roster keep their certs and absences. Anyone not on the sheet is removed (you choose below)." },
  { key: "merge",   title: "Merge: update and add", desc: "Updates unit, station, rank and badge for people already here, adds new people, and keeps everyone who is not on the sheet." },
  { key: "add",     title: "Add only: new people only", desc: "Adds people who are not on your roster yet. Changes nobody who is already here." },
];

export default function ImportWizard({ roster, setRoster, setVacancies, onClose }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [parsed, setParsed] = useState(null);
  const [mode, setMode] = useState("replace");
  const [aInc, setAInc] = useState({});
  const [aCerts, setACerts] = useState({});
  const [aSec, setASec] = useState({});
  const [aFirst, setAFirst] = useState({});
  const [rm, setRm] = useState(null); // Set of ids to remove (replace mode)
  const [done, setDone] = useState(null);
  const [showNew, setShowNew] = useState(null); // null = auto (collapsed when the list is long)

  const plan = useMemo(() => (parsed ? planImport(roster, parsed, RULES) : null), [parsed, roster]);

  async function onFile(e) {
    const f = e.target.files?.[0];
    if (!f) return;
    setErr(""); setBusy(true);
    try {
      if (!/\.xlsx$/i.test(f.name)) throw new Error("Please choose an .xlsx file (Excel). Save older .xls files as .xlsx first.");
      const buf = await f.arrayBuffer();
      const out = await parseShiftFile(buf);
      if (!out.people.length) throw new Error(out.warnings[0] || "No people were found in that file.");
      out.fileName = f.name;
      setParsed(out);
      const p = planImport(roster, out, RULES);
      setRm(new Set(p.missing.map((m) => m.id)));
      setACerts(Object.fromEntries(p.added.map((a, i) => [i, { ...a.certs }])));
    } catch (ex) {
      setErr(ex.message || String(ex));
    } finally { setBusy(false); e.target.value = ""; }
  }

  function apply() {
    const next = applyImport(roster, parsed, plan, mode, {
      addedInclude: aInc, addedCerts: aCerts, addedSec: aSec, addedFirst: aFirst, removeMissing: rm,
    }, RULES);
    setRoster(next);
    setVacancies(parsed.vacancies);
    setDone({ total: next.length });
  }

  const sec = (t) => <div style={{ fontSize: 12, fontWeight: 900, color: C.navy, textTransform: "uppercase", letterSpacing: 1, margin: "16px 0 6px", borderLeft: `4px solid ${C.teal}`, paddingLeft: 8 }}>{t}</div>;
  const changed = plan ? plan.changes.filter((c) => c.diff.length) : [];

  return (
    <Modal title="Import roster spreadsheet" onClose={onClose} width={680}>
      {done ? (
        <div>
          <p style={{ fontSize: 15, color: C.text, lineHeight: 1.6 }}>Roster updated. It now has <b>{done.total}</b> people.</p>
          <div style={{ display: "flex", justifyContent: "flex-end" }}><Btn variant="primary" onClick={onClose}>Done</Btn></div>
        </div>
      ) : !parsed ? (
        <div>
          <p style={{ margin: "0 0 12px", fontSize: 13, color: C.textSub, lineHeight: 1.6 }}>
            Choose the shift assignment spreadsheet (.xlsx). The file is read on this device only. Nothing is uploaded anywhere.
            Unit comes from the three column blocks, station from the STATION headers, and rank from the text in front of each name.
          </p>
          <input type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={onFile} disabled={busy}
            style={{ ...base.input, padding: 10 }} />
          {busy && <div style={{ marginTop: 10, fontSize: 13, color: C.textSub }}>Reading file…</div>}
          {err && <div style={{ marginTop: 10, fontSize: 13, color: C.red, fontWeight: 700 }}>{err}</div>}
        </div>
      ) : (
        <div>
          <div style={{ fontSize: 13, color: C.textSub, lineHeight: 1.6 }}>
            <b style={{ color: C.text }}>{parsed.fileName}</b> · sheet “{parsed.sheetName}” · {parsed.people.length} people ·
            {" "}{parsed.vacancies.length} open position{parsed.vacancies.length === 1 ? "" : "s"}
          </div>
          {parsed.warnings.length > 0 && (
            <div style={{ marginTop: 10, background: C.amberDim, border: `1px solid ${C.amberBorder}`, borderRadius: 8, padding: "9px 12px" }}>
              {parsed.warnings.map((w, i) => <div key={i} style={{ fontSize: 12, color: C.amber, fontWeight: 600, lineHeight: 1.5 }}>⚠ {w}</div>)}
            </div>
          )}

          {sec("How should this combine with your current roster?")}
          <div style={{ fontSize: 12, color: C.textSub, marginBottom: 8 }}>
            {plan.matched.length} of {parsed.people.length} people on the sheet are already on your roster ({roster.length} people now).
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            {MODES.map((m) => (
              <label key={m.key} style={{ display: "flex", gap: 10, alignItems: "flex-start", padding: "10px 12px", borderRadius: 10, cursor: "pointer",
                background: mode === m.key ? C.bg0 : C.bg1, border: `2px solid ${mode === m.key ? C.navy : C.border}` }}>
                <input type="radio" name="mode" checked={mode === m.key} onChange={() => setMode(m.key)} style={{ marginTop: 3, width: 18, height: 18 }} />
                <span><b style={{ fontSize: 13, color: C.text }}>{m.title}</b><br /><span style={{ fontSize: 12, color: C.textSub }}>{m.desc}</span></span>
              </label>
            ))}
          </div>

          {plan.added.length > 0 && (<>
            {sec(`New people (${plan.added.length}): confirm certs`)}
            <div style={{ fontSize: 12, color: C.textSub, marginBottom: 8, lineHeight: 1.5 }}>
              The sheet has rank but not certifications. Rank fills in the obvious ones (paramedic for anyone above firefighter, and so on).
              Tick anything else each person holds, such as Operator or Tillerman.
            </div>
            {plan.added.length > 12 && showNew !== true && (
              <div style={{ background: C.bg0, border: `1px solid ${C.border}`, borderRadius: 10, padding: "12px 14px", marginBottom: 8 }}>
                <div style={{ fontSize: 13, color: C.text, lineHeight: 1.6 }}>
                  All {plan.added.length} are new to this device, so certs come from rank only (paramedic for anyone above firefighter, EMT for FF/EMT).
                  If you have a roster file with certs, import that first (Under the Hood → Data) and re-run this import.
                </div>
                <div style={{ marginTop: 8 }}><Btn size="sm" variant="secondary" onClick={() => setShowNew(true)}>Review certs one by one</Btn></div>
              </div>
            )}
            {(plan.added.length <= 12 || showNew === true) && plan.added.map((a, i) => (
              <div key={i} style={{ border: `1px solid ${C.border}`, borderRadius: 10, padding: "10px 12px", marginBottom: 8, opacity: aInc[i] === false ? 0.5 : 1 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <input type="checkbox" checked={aInc[i] !== false} onChange={(e) => setAInc({ ...aInc, [i]: e.target.checked })} style={{ width: 18, height: 18 }} title="Include" />
                  <b style={{ fontSize: 14, color: C.text }}>{a.p.last}</b>
                  <span style={{ fontSize: 11, color: C.textSub }}>{a.p.rank} · Unit {a.p.unit || "none"} · Sta {a.p.station || "none"} {a.p.badge ? `· #${a.p.badge}` : ""}</span>
                  <input placeholder="First name (optional)" value={aFirst[i] ?? a.p.first ?? ""} onChange={(e) => setAFirst({ ...aFirst, [i]: e.target.value })}
                    style={{ ...base.input, width: 150, padding: "5px 8px", fontSize: 12, marginLeft: "auto" }} />
                </div>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 8 }}>
                  {CERT_DEFS.map((c) => {
                    const on = !!aCerts[i]?.[c.key];
                    return (
                      <button key={c.key} onClick={() => setACerts({ ...aCerts, [i]: { ...aCerts[i], [c.key]: !on } })}
                        style={{ padding: "6px 10px", borderRadius: 7, cursor: "pointer", fontSize: 11, fontWeight: 800, minHeight: 32,
                          background: on ? c.color : C.bg1, color: on ? "#fff" : c.color, border: `1px solid ${c.color}` }}>{c.label}</button>
                    );
                  })}
                  <button onClick={() => setASec({ ...aSec, [i]: !aSec[i] })}
                    style={{ padding: "6px 10px", borderRadius: 7, cursor: "pointer", fontSize: 11, fontWeight: 800, minHeight: 32,
                      background: aSec[i] ? C.accent : C.bg1, color: aSec[i] ? "#fff" : C.amber, border: `1px solid ${C.amberBorder}` }}>2nd FFIC</button>
                </div>
              </div>
            ))}
          </>)}

          {mode !== "add" && changed.length > 0 && (<>
            {sec(`Changes to people already on the roster (${changed.length})`)}
            <div style={{ maxHeight: 150, overflowY: "auto", border: `1px solid ${C.border}`, borderRadius: 8, padding: "6px 10px" }}>
              {changed.map((c, i) => <div key={i} style={{ fontSize: 12, color: C.textSub, padding: "2px 0" }}><b style={{ color: C.text }}>{c.old.name}</b>: {c.diff.join(", ")}</div>)}
            </div>
          </>)}

          {mode === "replace" && plan.missing.length > 0 && (<>
            {sec(`Not on the sheet (${plan.missing.length}): removed when you apply`)}
            <div style={{ fontSize: 12, color: C.textSub, marginBottom: 6 }}>Untick anyone you want to keep.</div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
              {plan.missing.map((m) => {
                const on = rm?.has(m.id);
                return (
                  <label key={m.id} style={{ display: "flex", alignItems: "center", gap: 6, padding: "5px 9px", borderRadius: 7, cursor: "pointer", fontSize: 12, fontWeight: 600,
                    background: on ? C.redDim : C.bg1, border: `1px solid ${on ? C.redBorder : C.border}`, color: C.text }}>
                    <input type="checkbox" checked={!!on} onChange={(e) => { const n = new Set(rm); e.target.checked ? n.add(m.id) : n.delete(m.id); setRm(n); }} />
                    {m.name}
                  </label>
                );
              })}
            </div>
          </>)}

          {parsed.ignored.length > 0 && (
            <div style={{ marginTop: 14, fontSize: 11, color: C.textMuted, lineHeight: 1.5 }}>
              Skipped (above Battalion Chief or TBD): {parsed.ignored.join(" · ")}
            </div>
          )}

          <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", marginTop: 18, position: "sticky", bottom: -18, background: C.bg1, paddingTop: 10 }}>
            <Btn variant="ghost" onClick={() => setParsed(null)}>Choose different file</Btn>
            <Btn variant="primary" onClick={apply}>Apply import</Btn>
          </div>
        </div>
      )}
    </Modal>
  );
}
