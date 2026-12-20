import React, { useState, useEffect } from "react";
import { C, Btn, base, SectionTitle, Modal, Confirm } from "./ui.jsx";
import { probe, enable, disable, adoptRemote, uploadLocal, markDirty, pullNow, getConfig, getStatus, subscribe, makeJoinLink, cleanUrl, validateConfig } from "./lib/sync.js";

export function useSyncStatus() {
  const [s, setS] = useState(getStatus());
  useEffect(() => subscribe(setS), []);
  return s;
}

// Small pill in the header. Hidden when sharing is not set up.
export function SyncPill({ onClick }) {
  const s = useSyncStatus();
  if (s.state === "off") return null;
  const m = {
    live: s.role === "edit" ? { t: "☁ Shared · editing", bg: C.greenDim, fg: C.green, bd: C.greenBorder } : { t: "☁ Shared · view only", bg: C.amberDim, fg: C.amber, bd: C.amberBorder },
    connecting: { t: "☁ Connecting…", bg: C.bg2, fg: C.textSub, bd: C.border },
    offline: { t: s.pending ? `☁ Offline · ${s.pending} to send` : "☁ Offline", bg: C.amberDim, fg: C.amber, bd: C.amberBorder },
    error: { t: "☁ Check sharing", bg: C.redDim, fg: C.red, bd: C.redBorder },
  }[s.state] || { t: "☁", bg: C.bg2, fg: C.textSub, bd: C.border };
  return (
    <button onClick={onClick} title={s.error || "Shared data is on"} style={{ background: m.bg, color: m.fg, border: `1px solid ${m.bd}`, borderRadius: 8, padding: "5px 10px", fontSize: 11, fontWeight: 800, cursor: "pointer", whiteSpace: "nowrap" }}>{m.t}</button>
  );
}

// Walks through the first connection. Nothing is changed until a button is pressed.
export function ConnectFlow({ cfg, onClose }) {
  const [st, setSt] = useState({ phase: "probing" });
  const [confirmReplace, setConfirmReplace] = useState(false);
  useEffect(() => { let off = false; probe(cfg).then((r) => !off && setSt({ phase: "ready", r }), (e) => !off && setSt({ phase: "error", msg: e.message })); return () => { off = true; }; }, [cfg]);

  const finish = (role, localOnly) => { enable(cfg, role); if (localOnly?.length) markDirty(localOnly); window.location.reload(); };
  const load = () => { const { localOnly } = adoptRemote(st.r, st.r.role); finish(st.r.role, localOnly); };
  const upload = async () => { setSt({ phase: "working" }); try { const failed = await uploadLocal(cfg, st.r); if (failed.length) { setSt({ phase: "error", msg: "Some items did not upload: " + failed.join("; ") }); return; } finish("edit", []); } catch (e) { setSt({ phase: "error", msg: e.message }); } };

  const empty = st.r && st.r.rows.length === 0;
  return (
    <Modal title="Connect to shared data" onClose={onClose} width={460}>
      {st.phase === "probing" && <p style={{ margin: 0, color: C.textSub }}>Checking the connection…</p>}
      {st.phase === "working" && <p style={{ margin: 0, color: C.textSub }}>Uploading this device's data…</p>}
      {st.phase === "error" && (<><p style={{ margin: "0 0 14px", color: C.red, fontWeight: 700, lineHeight: 1.6 }}>{st.msg}</p><Btn onClick={onClose} variant="secondary">Close</Btn></>)}
      {st.phase === "ready" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <div style={{ fontSize: 14, color: C.text, lineHeight: 1.6 }}>
            Connected with the <b>{st.r.role === "edit" ? "edit" : "view-only"}</b> passcode.{" "}
            {empty ? "Nothing has been shared yet." : `The shared copy already holds ${st.r.rows.length} saved item${st.r.rows.length !== 1 ? "s" : ""}.`}
          </div>
          {empty && st.r.role === "edit" && (<><div style={{ fontSize: 13, color: C.textSub, lineHeight: 1.6 }}>Upload this device's roster, rotations and boards so every other device can load them.</div>
            <Btn onClick={upload} variant="primary">Upload this device's data</Btn></>)}
          {empty && st.r.role === "view" && <div style={{ fontSize: 13, color: C.red, fontWeight: 700 }}>The view-only passcode cannot upload. Ask an editor to connect first.</div>}
          {!empty && (<>
            <div style={{ fontSize: 13, color: C.textSub, lineHeight: 1.6 }}>Loading the shared copy <b>replaces</b> the same items on this device (roster, rotations, boards). Export a backup first if this device has anything you want to keep.</div>
            <Btn onClick={load} variant="primary">Load shared data onto this device</Btn>
            {st.r.role === "edit" && <Btn onClick={() => setConfirmReplace(true)} variant="secondary">Replace the shared copy with this device's data</Btn>}
          </>)}
          <Btn onClick={onClose} variant="ghost">Cancel</Btn>
        </div>
      )}
      {confirmReplace && <Confirm msg="This overwrites the shared copy that everyone else uses with what is on THIS device. Only do this if this device has the correct data." yesLabel="Replace shared copy" onYes={() => { setConfirmReplace(false); upload(); }} onNo={() => setConfirmReplace(false)} />}
    </Modal>
  );
}

// Under the Hood section
export function SyncPanel({ flash, onDownloadSnapshot }) {
  const s = useSyncStatus();
  const cur = getConfig();
  const [url, setUrl] = useState(cur?.url || ""), [key, setKey] = useState(cur?.key || ""), [code, setCode] = useState("");
  const [flow, setFlow] = useState(null), [linkCode, setLinkCode] = useState(""), [confirmOff, setConfirmOff] = useState(false), [err, setErr] = useState("");
  const on = s.state !== "off" && cur;
  const connect = () => { const c = { url: cleanUrl(url), key: key.trim(), code }; const bad = validateConfig(c); if (bad) { setErr(bad); return; } setErr(""); setFlow(c); };
  const copyLink = () => {
    const c = { url: cur.url, key: cur.key, code: linkCode || cur.code };
    const link = makeJoinLink(c);
    const done = () => flash("Link copied. It contains a passcode, so send it only to people who should have access.");
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(link).then(done, () => flash("Could not copy automatically.")); else flash("Copy is not available here.");
  };
  const ago = s.lastSync ? `${Math.max(0, Math.round((Date.now() - s.lastSync) / 1000))}s ago` : "not yet";
  return (
    <div>
      <SectionTitle sub="One shared copy of the roster, rotations and every unit's board, so all devices see and edit the same thing.">Shared data (all devices)</SectionTitle>
      {!on && (
        <div style={{ display: "flex", flexDirection: "column", gap: 10, maxWidth: 520 }}>
          <div style={{ fontSize: 12, color: C.textSub, lineHeight: 1.6 }}>The shared copy lives in a small online database you create once (setup steps are in Help → Part 2). Enter its details from your setup, or open the join link someone sent you.</div>
          <div><label style={base.lbl}>Project URL</label><input style={base.input} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://abcd1234.supabase.co" autoCapitalize="off" autoCorrect="off" /></div>
          <div><label style={base.lbl}>Public (publishable) key</label><input style={base.input} value={key} onChange={(e) => setKey(e.target.value)} placeholder="sb_publishable_…" autoCapitalize="off" autoCorrect="off" /></div>
          <div><label style={base.lbl}>Passcode (view or edit)</label><input style={base.input} type="password" value={code} onChange={(e) => setCode(e.target.value)} autoComplete="off" /></div>
          {err && <div style={{ fontSize: 12, color: C.red, fontWeight: 700 }}>{err}</div>}
          <div><Btn onClick={connect} variant="primary">Connect</Btn></div>
        </div>
      )}
      {on && (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div style={{ fontSize: 13, color: C.text, lineHeight: 1.7 }}>
            Status: <b>{{ live: "Connected", connecting: "Connecting…", offline: "Offline (changes are kept here and sent later)", error: "Problem" }[s.state]}</b> · Access: <b>{s.role === "edit" ? "edit" : s.role === "view" ? "view only" : "…"}</b> · Last sync: {ago}
            {s.pending > 0 && <> · <b>{s.pending}</b> change{s.pending !== 1 ? "s" : ""} waiting to send</>}
            {s.error && <div style={{ color: C.red, fontWeight: 700 }}>{s.error}</div>}
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <Btn onClick={() => { pullNow(); flash("Checking for changes…"); }} variant="secondary">Sync now</Btn>
            <Btn onClick={() => setConfirmOff(true)} variant="danger" size="sm">Disconnect this device</Btn>
          </div>
          <div style={{ borderTop: `1px solid ${C.border}`, paddingTop: 10, maxWidth: 520 }}>
            <div style={{ fontSize: 12, fontWeight: 800, color: C.navy, marginBottom: 4 }}>Add another device</div>
            <div style={{ fontSize: 12, color: C.textSub, lineHeight: 1.6, marginBottom: 6 }}>Makes one link that fills in the connection on the other device. Type the passcode to put in it (leave blank to use this device's own). A link with the edit passcode lets whoever opens it change everything.</div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <input style={{ ...base.input, flex: 1, minWidth: 180 }} type="password" value={linkCode} onChange={(e) => setLinkCode(e.target.value)} placeholder="Passcode for the link (optional)" autoComplete="off" />
              <Btn onClick={copyLink} variant="secondary">Copy join link</Btn>
            </div>
          </div>
        </div>
      )}
      <div style={{ borderTop: `1px solid ${C.border}`, marginTop: 14, paddingTop: 10, fontSize: 12, color: C.textSub, lineHeight: 1.7, maxWidth: 560 }}>
        <b style={{ color: C.navy }}>OneDrive backup.</b> The online copy is the live one. For a second copy you control, download a snapshot and save it in your department OneDrive folder. Restore it any time with Import below.
        <div style={{ marginTop: 6 }}><Btn onClick={onDownloadSnapshot} variant="secondary" size="sm">⬇ Download snapshot for OneDrive</Btn></div>
      </div>
      {flow && <ConnectFlow cfg={flow} onClose={() => setFlow(null)} />}
      {confirmOff && <Confirm msg="Stop sharing on this device? Its data stays here but no longer sends or receives changes. The shared copy is not deleted." yesLabel="Disconnect" onYes={() => { disable(); setConfirmOff(false); flash("Disconnected."); }} onNo={() => setConfirmOff(false)} />}
    </div>
  );
}
