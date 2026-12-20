import React, { useState, useEffect, useRef } from "react";
import { C, Btn, Modal } from "./ui.jsx";
import { PARTS, SECTIONS, TAB_TO_SECTION } from "./help/content.js";

const MODE_KEY = "hhfd_help_mode"; // per-viewer convenience only (not part of backups)
const readMode = () => { try { return localStorage.getItem(MODE_KEY) === "full" ? "full" : "quick"; } catch { return "quick"; } };
const base = import.meta.env.BASE_URL;

// Small, always-there "?" button. `tab` = which screen the person is on, so the panel opens at the matching section.
export function HelpButton({ tab }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)} aria-label="Help" title="Help"
        style={{ position: "fixed", right: 14, bottom: 14, zIndex: 400, width: 42, height: 42, borderRadius: "50%", cursor: "pointer",
          background: C.navy, color: "#F5F4EF", border: "2px solid #F5F4EF", fontSize: 20, fontWeight: 900, lineHeight: 1,
          boxShadow: "0 3px 10px #1A1A2E55" }}>?</button>
      {open && <HelpPanel tab={tab} onClose={() => setOpen(false)} />}
    </>
  );
}

function HelpPanel({ tab, onClose }) {
  const [mode, setMode] = useState(readMode);
  const target = TAB_TO_SECTION[tab] || "start";
  const [openId, setOpenId] = useState(target);
  const refs = useRef({});
  const pick = (m) => { setMode(m); try { localStorage.setItem(MODE_KEY, m); } catch { /* ignore */ } };
  useEffect(() => { const el = refs.current[openId]; if (el) el.scrollIntoView({ block: "start" }); }, [openId, mode]);
  const pdf = mode === "full" ? "help/HHFD-Full-Guide.pdf" : "help/HHFD-Quick-Guide.pdf";

  return (
    <Modal title="Help" onClose={onClose} width={620}>
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginBottom: 12 }}>
        <div role="group" aria-label="Detail level" style={{ display: "inline-flex", border: `1px solid ${C.borderHi}`, borderRadius: 999, overflow: "hidden" }}>
          {[["quick", "Quick"], ["full", "Full"]].map(([k, l]) => (
            <button key={k} onClick={() => pick(k)} aria-pressed={mode === k}
              style={{ padding: "7px 18px", border: "none", cursor: "pointer", fontWeight: 800, fontSize: 13,
                background: mode === k ? C.navy : C.bg1, color: mode === k ? "#F5F4EF" : C.navy }}>{l}</button>
          ))}
        </div>
        <span style={{ fontSize: 12, color: C.textSub, flex: 1 }}>{mode === "quick" ? "Just the steps." : "Steps with the details."}</span>
        <a href={base + pdf} target="_blank" rel="noreferrer"
          style={{ fontSize: 13, fontWeight: 800, color: C.navy, border: `1px solid ${C.borderHi}`, borderRadius: 8, padding: "7px 12px", textDecoration: "none", background: C.bg1 }}>
          📄 Open the {mode === "full" ? "full guide" : "cheat sheet"} (PDF)
        </a>
      </div>

      {PARTS.map((p) => (
        <div key={p.id} style={{ marginBottom: 14 }}>
          <div style={{ fontSize: 11, fontWeight: 900, color: C.teal, textTransform: "uppercase", letterSpacing: 1.2 }}>{p.title}</div>
          <div style={{ fontSize: 11, color: C.textSub, marginBottom: 6 }}>{p.sub}</div>
          {SECTIONS.filter((s) => s.part === p.id).map((s) => {
            const isOpen = openId === s.id;
            const lines = mode === "full" ? s.full : s.quick;
            return (
              <div key={s.id} ref={(el) => { refs.current[s.id] = el; }}
                style={{ border: `1px solid ${isOpen ? C.borderHi : C.border}`, borderLeft: `4px solid ${s.id === target ? C.accent : C.border}`, borderRadius: 9, marginBottom: 6, background: C.bg1 }}>
                <button onClick={() => setOpenId(isOpen ? null : s.id)} aria-expanded={isOpen}
                  style={{ width: "100%", textAlign: "left", background: "none", border: "none", cursor: "pointer", padding: "10px 12px", fontSize: 14, fontWeight: 800, color: C.text, display: "flex", justifyContent: "space-between" }}>
                  <span>{s.title}{s.id === target ? <span style={{ fontSize: 10, color: C.accent, marginLeft: 8, fontWeight: 900 }}>THIS SCREEN</span> : null}</span>
                  <span style={{ color: C.textSub }}>{isOpen ? "–" : "+"}</span>
                </button>
                {isOpen && (
                  <div style={{ padding: "0 14px 12px" }}>
                    {mode === "quick"
                      ? <ol style={{ margin: 0, paddingLeft: 20, fontSize: 13, lineHeight: 1.6, color: C.text }}>{lines.map((l, i) => <li key={i}>{l}</li>)}</ol>
                      : lines.map((l, i) => <p key={i} style={{ margin: "0 0 8px", fontSize: 13, lineHeight: 1.6, color: C.text }}>{l}</p>)}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ))}
      <div style={{ textAlign: "right" }}><Btn onClick={onClose} variant="secondary">Close</Btn></div>
    </Modal>
  );
}
