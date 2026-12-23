import React from "react";
import { CERT_DEFS, unitDef, absenceDef } from "./lib/core.js";

// ─── DESIGN SYSTEM (cream / navy) ────────────────────────────────────────────
// bg0 page, bg1 cards, headers navy, amber accent used sparingly (borders/active),
// red ONLY for danger. Names kept from v2 so every screen picks the theme up.
export const C = {
  bg0: "#F5F4EF", bg1: "#FFFFFF", bg2: "#EFEDE4", bg3: "#E6E3D7", bg4: "#DCD8C9",
  border: "#D8D4C5", borderHi: "#BDB8A5", borderBright: "#8F8A76",
  text: "#1A1A2E", textSub: "#444B5F", textMuted: "#5F6475",
  navy: "#2B3A52", teal: "#3D7A6F",
  accent: "#D4860B", accentHov: "#B8740A", accentDim: "#F6E3BD",
  green: "#2F6F63", greenDim: "#E4F0EC", greenBorder: "#A7CCC3", greenGlow: "#2F6F6320",
  red: "#C0392B", redDim: "#FAE6E3", redBorder: "#E2A9A2",
  amber: "#8A5500", amberDim: "#FBF0D9", amberBorder: "#E5C07B",
  staffedBg: "#E4F0EC", staffedBorder: "#A7CCC3",
  staffedGlow: "0 0 0 1px #A7CCC3",
};

export const GLOBAL_CSS = `
*, *::before, *::after { box-sizing: border-box; }
html { color-scheme: light only !important; background: #F5F4EF !important; }
/* Touch drag: the library first drops the dragged copy half its own width too far right, which made the page wider than the phone, so the browser zoomed out and jumped the scroll (the dragged name then sat far from the finger). Clipping sideways overflow, with body as the anchor for the copy, stops that. */
html, body { overflow-x: clip; }
body { position: relative; }
body { margin: 0; background: #F5F4EF !important; color: #1A1A2E; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif; -webkit-text-size-adjust: 100%; }
button, input, select, textarea { font-family: inherit; }
@keyframes fadeSlideIn { from { opacity:0; transform:translateY(4px); } to { opacity:1; transform:translateY(0); } }
.fade-in { animation: fadeSlideIn .18s ease; }
input:focus, textarea:focus, select:focus { border-color:#D4860B !important; box-shadow: 0 0 0 2px #D4860B33; }
::-webkit-scrollbar { width:8px; height:8px; }
::-webkit-scrollbar-thumb { background:#BDB8A5; border-radius:4px; }
/* touch-drag ghost image from the mobile drag-drop polyfill */
.dnd-poly-drag-image { opacity: .9 !important; }
@media (max-width: 820px) {
  .board-grid { grid-template-columns: 1fr !important; }
  .board-right { order: 1; }  /* on phones the apparatus board comes first, the roster list second */
  .board-left  { order: 2; }
}
/* Touch screens only (phone, iPad): fingers need about 44px targets. Mouse layouts are untouched. */
@media (pointer: coarse) {
  button, select { min-height: 44px !important; box-sizing: border-box; }
  button { min-width: 44px !important; }
  input:not([type="checkbox"]):not([type="radio"]) { min-height: 44px; box-sizing: border-box; }
  [data-seat] { min-height: 44px !important; box-sizing: border-box; }
  /* keep the remove-from-duty X a clear gap away from the float and half-shift buttons */
  [data-offduty-btn] { margin-left: 12px !important; }
}
/* Tabs need ~960px beside the status pills; below that the tab row gets its own line */
@media (max-width: 1200px) {
  .hdr { flex-wrap: wrap !important; padding-top: 8px !important; }
  .hdr-nav { order: 3; flex: 0 0 100% !important; min-width: 0; padding: 2px 0 8px !important; }
}
`;

export function GlobalStyles() {
  return <style dangerouslySetInnerHTML={{ __html: GLOBAL_CSS }} />;
}

export function Btn({ children, onClick, variant = "secondary", size = "md", disabled = false, style: ex = {}, title, ...rest }) {
  const V = {
    primary:   { bg: "#2B3A52", text: "#F5F4EF", border: "#2B3A52", shadow: "0 1px 2px #2B3A5240" },
    secondary: { bg: "#FFFFFF", text: "#2B3A52", border: "#BDB8A5", shadow: "0 1px 2px #1A1A2E14" },
    danger:    { bg: "#FAE6E3", text: "#A93226", border: "#E2A9A2", shadow: "none" },
    success:   { bg: "#E4F0EC", text: "#2F6F63", border: "#A7CCC3", shadow: "none" },
    ghost:     { bg: "transparent", text: "#444B5F", border: "#D8D4C5", shadow: "none" },
  };
  const v = V[variant] || V.secondary;
  const pad = size === "sm" ? "6px 11px" : size === "lg" ? "12px 24px" : "9px 16px";
  const fs = size === "sm" ? 12 : size === "lg" ? 15 : 13;
  return (
    <button onClick={onClick} disabled={disabled} title={title} {...Object.fromEntries(Object.entries(rest).filter(([k]) => k.startsWith("data-")))}
      style={{ background: v.bg, color: v.text, border: `1px solid ${v.border}`, borderRadius: 8,
        padding: pad, fontSize: fs, fontWeight: 700, cursor: disabled ? "not-allowed" : "pointer",
        display: "inline-flex", alignItems: "center", gap: 5, whiteSpace: "nowrap", flexShrink: 0,
        boxShadow: v.shadow, opacity: disabled ? 0.45 : 1, letterSpacing: 0.2, minHeight: 34, ...ex }}>
      {children}
    </button>
  );
}

export const base = {
  app: { background: C.bg0, minHeight: "100vh", color: C.text },
  hdr: { background: C.navy, borderBottom: `3px solid ${C.accent}`, padding: "0 16px", display: "flex",
    alignItems: "center", gap: 12, minHeight: 62, position: "sticky", top: 0, zIndex: 300, flexShrink: 0,
    boxShadow: "0 2px 10px #1A1A2E30" },
  logo: { fontWeight: 900, fontSize: 16, color: "#F5F4EF", letterSpacing: 3 },
  card: { background: C.bg1, border: `1px solid ${C.border}`, borderRadius: 12, padding: 16 },
  input: { background: "#FFFFFF", border: `1px solid ${C.borderHi}`, borderRadius: 8, color: C.text,
    padding: "9px 12px", fontSize: 14, outline: "none", width: "100%", boxSizing: "border-box" },
  lbl: { fontSize: 11, fontWeight: 800, color: C.textSub, textTransform: "uppercase", letterSpacing: 1,
    display: "block", marginBottom: 6 },
};

export function SectionTitle({ children, sub }) {
  return (
    <div style={{ marginBottom: 10 }}>
      <div style={{ fontSize: 13, fontWeight: 900, color: C.navy, textTransform: "uppercase", letterSpacing: 1.2,
        borderLeft: `4px solid ${C.teal}`, paddingLeft: 8 }}>{children}</div>
      {sub && <div style={{ fontSize: 12, color: C.textSub, marginTop: 4, lineHeight: 1.5 }}>{sub}</div>}
    </div>
  );
}

export function CertChips({ certs, secondaryFFIC }) {
  const active = CERT_DEFS.filter((c) => certs[c.key]);
  if (!active.length && !secondaryFFIC) return null;
  return (
    <span style={{ display: "flex", gap: 3, flexWrap: "wrap" }}>
      {active.map((c) => (
        <span key={c.key} style={{ background: c.color + "16", color: c.color, border: `1px solid ${c.color}55`,
          borderRadius: 4, padding: "1px 5px", fontSize: 9, fontWeight: 800, letterSpacing: 0.5 }}>
          {c.key.slice(0, 3).toUpperCase()}
        </span>
      ))}
      {secondaryFFIC && (
        <span title="Secondary FFIC: can fill Officer/FFIC positions"
          style={{ background: C.accentDim, color: C.amber, border: `1px solid ${C.amberBorder}`,
            borderRadius: 4, padding: "1px 5px", fontSize: 9, fontWeight: 800 }}>2nd FFIC</span>
      )}
    </span>
  );
}

export function UnitBadge({ unitKey, small }) {
  const u = unitDef(unitKey); if (!u) return null;
  return (
    <span style={{ background: u.bg, color: u.text, border: `1px solid ${u.border}`, borderRadius: 5,
      padding: small ? "1px 6px" : "3px 9px", fontSize: small ? 9 : 11, fontWeight: 800, letterSpacing: 0.6, flexShrink: 0 }}>
      {u.label}
    </span>
  );
}

export function AbsenceBadge({ absKey }) {
  const a = absenceDef(absKey); if (!a) return null;
  return (
    <span style={{ background: a.color + "18", color: a.color, border: `1px solid ${a.color}55`, borderRadius: 5,
      padding: "2px 7px", fontSize: 10, fontWeight: 700, display: "inline-flex", alignItems: "center", gap: 4 }}>
      {a.icon} {a.label}
    </span>
  );
}

export function Modal({ title, onClose, children, width = 460 }) {
  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(26,26,46,.55)", zIndex: 500, display: "flex",
      alignItems: "center", justifyContent: "center", padding: 16 }}
      onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="fade-in" style={{ background: C.bg1, border: `1px solid ${C.borderHi}`, borderRadius: 14,
        width: "100%", maxWidth: width, maxHeight: "92vh", display: "flex", flexDirection: "column",
        boxShadow: "0 24px 60px #1A1A2E40" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "13px 18px",
          borderBottom: `1px solid ${C.border}`, flexShrink: 0, background: C.bg0, borderRadius: "14px 14px 0 0" }}>
          <b style={{ fontSize: 15, color: C.navy, fontWeight: 900 }}>{title}</b>
          <Btn onClick={onClose} variant="ghost" size="sm">✕</Btn>
        </div>
        <div style={{ padding: 18, overflowY: "auto", flex: 1 }}>{children}</div>
      </div>
    </div>
  );
}

export function Confirm({ msg, onYes, onNo, yesLabel = "Delete", yesVariant = "danger" }) {
  return (
    <Modal title="Confirm" onClose={onNo} width={380}>
      <p style={{ margin: "0 0 20px", color: C.textSub, lineHeight: 1.7, fontSize: 14 }}>{msg}</p>
      <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
        <Btn onClick={onNo} variant="ghost">Cancel</Btn>
        <Btn onClick={onYes} variant={yesVariant}>{yesLabel}</Btn>
      </div>
    </Modal>
  );
}

export function FilterPill({ label, active, color, onClick }) {
  return (
    <button onClick={onClick}
      style={{ background: active ? color : C.bg1, color: active ? "#fff" : color || C.textSub,
        border: `1px solid ${active ? color : C.borderHi}`, borderRadius: 20, padding: "5px 12px", cursor: "pointer",
        fontSize: 11, fontWeight: 700, whiteSpace: "nowrap", minHeight: 30 }}>
      {label}
    </button>
  );
}

export function NotesPanel({ notes, onChange }) {
  return (
    <div style={{ background: C.bg1, border: `1px solid ${C.border}`, borderRadius: 12, padding: "12px 14px" }}>
      <SectionTitle>📝 Shift Notes</SectionTitle>
      <textarea value={notes || ""} onChange={(e) => onChange(e.target.value)}
        placeholder="Add notes for this shift (special assignments, alerts, reminders)…" rows={4}
        style={{ ...base.input, resize: "vertical", lineHeight: 1.6, minHeight: 80 }} />
    </div>
  );
}

export function RecurringDutiesPanel({ duties }) {
  if (!duties || duties.length === 0) return null;
  return (
    <div style={{ background: C.bg1, border: `1px solid ${C.border}`, borderRadius: 12, padding: "12px 14px" }}>
      <SectionTitle>🔁 Recurring Duties</SectionTitle>
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        {duties.map((d) => (
          <div key={d.id} style={{ background: C.bg0, border: `1px solid ${C.border}`, borderRadius: 8, padding: "7px 10px" }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: C.text }}>{d.title}</div>
            {d.assignedTo && <div style={{ fontSize: 12, color: C.textSub, marginTop: 2 }}>{d.assignedTo}</div>}
          </div>
        ))}
      </div>
    </div>
  );
}
