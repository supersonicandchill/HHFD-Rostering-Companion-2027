import React, { useState, useEffect } from "react";
import {
  UNIT_DEFS, unitDef, load, save, onSaveError, setRules, setAbsences, DEFAULT_RULES, DEFAULT_ABSENCES, DEFAULT_STATIONS,
  DEFAULT_THRESHOLDS, DEFAULT_DUTIES, DEFAULT_WEEKLY_DUTIES, emptyDay, stripBackup,
} from "./lib/core.js";
import { preloadLogo, getLogoSync } from "./lib/logo.js";
import { C, Btn, base, GlobalStyles, Modal } from "./ui.jsx";
import { TodayTab, PlannerTab } from "./Tabs.jsx";
import { RosterTab } from "./RosterTab.jsx";
import { StationsTab } from "./Apparatus.jsx";
import { SettingsTab } from "./Settings.jsx";
import { HelpButton } from "./Help.jsx";
import { RotationsTab } from "./Rotations.jsx";
import { normalizeRotations } from "./lib/rotation.js";
import UnderTheHood from "./Hood.jsx";
import ImportWizard from "./ImportWizard.jsx";
import { SyncPill, ConnectFlow, useSyncStatus } from "./Sync.jsx";
import { start as syncStart, pushKey, onRemoteData, readJoinLink } from "./lib/sync.js";

const P = "hhfd_v3_";

function UnitSelector({ onSelect, logo }) {
  return (
    <div style={{ background: C.bg0, minHeight: "100vh", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: 24 }}>
      {logo && <img src={logo} alt="HHFD" style={{ width: 96, height: 96, marginBottom: 14 }} />}
      <div style={{ fontWeight: 900, fontSize: 26, color: C.navy, letterSpacing: 5 }}>HHFD</div>
      <div style={{ fontSize: 12, color: C.textSub, fontWeight: 700, letterSpacing: 2, marginBottom: 36, textTransform: "uppercase" }}>Daily Staffing</div>
      <div style={{ fontSize: 18, fontWeight: 800, color: C.text, marginBottom: 8, textAlign: "center" }}>Which unit are you?</div>
      <div style={{ fontSize: 12, color: C.textSub, marginBottom: 26, textAlign: "center", maxWidth: 360, lineHeight: 1.6 }}>
        Each unit keeps its own day board and planner. The roster and settings are shared on this device.
      </div>
      <div style={{ display: "flex", gap: 14, flexWrap: "wrap", justifyContent: "center" }}>
        {UNIT_DEFS.map((u) => (
          <button key={u.key} onClick={() => onSelect(u.key)}
            style={{ background: u.bg, color: u.text, border: `2px solid ${u.color}`, borderRadius: 14, padding: "24px 34px", cursor: "pointer",
              fontSize: 19, fontWeight: 900, minWidth: 130, display: "flex", flexDirection: "column", alignItems: "center", gap: 8 }}>
            <span style={{ width: 22, height: 22, borderRadius: "50%", background: u.color, display: "block" }} />
            <span>{u.label}</span>
          </button>
        ))}
      </div>
      <div style={{ marginTop: 36, fontSize: 11, color: C.textMuted, textAlign: "center", maxWidth: 360, lineHeight: 1.6 }}>
        You can switch units any time with the button in the top-right corner.
      </div>
    </div>
  );
}

export default function App() {
  const [activeUnit, setActiveUnit] = useState(() => load("hhfd_active_unit", null));
  const [logoTick, setLogoTick] = useState(0);
  useEffect(() => { preloadLogo().then(() => setLogoTick((t) => t + 1)); }, []);
  const [joinCfg, setJoinCfg] = useState(() => readJoinLink()); // opened from a "join" link someone sent
  useEffect(() => { const h = () => { const c = readJoinLink(); if (c) setJoinCfg(c); }; window.addEventListener("hashchange", h); return () => window.removeEventListener("hashchange", h); }, []);
  return (
    <div>
      <GlobalStyles />
      {joinCfg && <ConnectFlow cfg={joinCfg} onClose={() => setJoinCfg(null)} />}
      {!activeUnit && <HelpButton tab="start" />}
      {!activeUnit
        ? <UnitSelector logo={getLogoSync()} onSelect={(u) => { save("hhfd_active_unit", u); setActiveUnit(u); }} />
        : <AppShell key={activeUnit} unitKey={activeUnit} logoTick={logoTick} bumpLogo={() => setLogoTick((t) => t + 1)}
            onSwitchUnit={() => { save("hhfd_active_unit", null); setActiveUnit(null); }} />}
    </div>
  );
}

function AppShell({ unitKey, onSwitchUnit, logoTick, bumpLogo }) {
  const U = (k) => `${P}${k}_u${unitKey}`; // per-unit keys: day board + planner
  const G = (k) => `${P}${k}`;             // shared on this device: roster, rules, apparatus…
  const ud = unitDef(unitKey);

  const [roster, setRosterS] = useState(() => load(G("roster"), []));
  const [vacancies, setVacS] = useState(() => load(G("vacancies"), []));
  const [stations, setStationsS] = useState(() => stripBackup(load(G("stations"), DEFAULT_STATIONS)));
  const [thresholds, setThrS] = useState(() => load(G("thresholds"), DEFAULT_THRESHOLDS));
  const [duties, setDutiesS] = useState(() => load(G("duties"), DEFAULT_DUTIES));
  const [weeklyDuties, setWeeklyS] = useState(() => load(G("weekly"), DEFAULT_WEEKLY_DUTIES));
  const [rotations, setRotationsS] = useState(() => {
    // Rotations are now name-by-date entries (lib/rotation.js). Older builder-style rotations (an array)
    // cannot be converted, so a copy is kept under rotations_legacy. Nothing is deleted.
    const { doc, legacy } = normalizeRotations(load(G("rotations"), null));
    if (legacy && !load(G("rotations_legacy"), null)) save(G("rotations_legacy"), legacy);
    return doc;
  });
  const [anchor, setAnchorS] = useState(() => load(G("anchor"), null));
  const [rules, setRulesS] = useState(() => ({ ...DEFAULT_RULES, ...load(G("rules"), {}), }));
  const [absences, setAbsS] = useState(() => load(G("absences"), DEFAULT_ABSENCES));
  const [todayState, setTodayS] = useState(() => load(U("today"), emptyDay()));
  const [plannerDays, setPlannerS] = useState(() => load(U("planner"), []));
  const [tab, setTab] = useState("today");
  // Show or hide the tab buttons other than Today and Planner. Kept on this device only (not shared).
  const [showAllTabs, setShowAllTabsS] = useState(() => { try { return localStorage.getItem("hhfd_ui_all_tabs") !== "0"; } catch { return true; } });
  const setShowAllTabs = (v) => { setShowAllTabsS(v); try { localStorage.setItem("hhfd_ui_all_tabs", v ? "1" : "0"); } catch { /* ignore */ } };
  const [confirmSwitch, setConfirmSwitch] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [saveError, setSaveError] = useState(false);

  // The live rules/absences are read by shared helpers (meetsReq, print, badges).
  setRules(rules); setAbsences(absences);
  useEffect(() => { onSaveError(() => setSaveError(true)); }, []);

  const [syncNote, setSyncNote] = useState("");
  const sync = useSyncStatus();
  // Shared data: when another device's change arrives, re-read everything from this device's storage.
  const reloadAll = () => {
    setRosterS(load(G("roster"), [])); setVacS(load(G("vacancies"), [])); setStationsS(stripBackup(load(G("stations"), DEFAULT_STATIONS)));
    setThrS(load(G("thresholds"), DEFAULT_THRESHOLDS)); setDutiesS(load(G("duties"), DEFAULT_DUTIES)); setWeeklyS(load(G("weekly"), DEFAULT_WEEKLY_DUTIES));
    setRotationsS(normalizeRotations(load(G("rotations"), null)).doc); setAnchorS(load(G("anchor"), null));
    setRulesS({ ...DEFAULT_RULES, ...load(G("rules"), {}) }); setAbsS(load(G("absences"), DEFAULT_ABSENCES));
    setTodayS(load(U("today"), emptyDay())); setPlannerS(load(U("planner"), []));
  };
  useEffect(() => {
    syncStart();
    return onRemoteData((keys, info) => {
      reloadAll();
      if (info?.conflict) { setSyncNote("Someone else saved first, so their version was loaded. If your change is missing, make it again."); setTimeout(() => setSyncNote(""), 14000); }
    });
  }, []);

  const mk = (setter, key) => (v) => { setter(v); if (save(key, v)) setSaveError(false); pushKey(key); };
  const setRoster = mk(setRosterS, G("roster"));
  const setVacancies = mk(setVacS, G("vacancies"));
  const setStations = mk(setStationsS, G("stations"));
  const setThresholds = mk(setThrS, G("thresholds"));
  const setDuties = mk(setDutiesS, G("duties"));
  const setWeeklyDuties = mk(setWeeklyS, G("weekly"));
  const setRotations = mk(setRotationsS, G("rotations"));
  const setAnchor = mk(setAnchorS, G("anchor"));
  const setRulesAll = mk(setRulesS, G("rules"));
  const setAbsencesAll = mk(setAbsS, G("absences"));
  const setToday = mk(setTodayS, U("today"));
  const setPlanner = mk(setPlannerS, U("planner"));

  const TABS = [
    { id: "today", label: "🗓 Today" },
    { id: "planner", label: "📅 Planner" },
    { id: "rotations", label: "🔄 Rotations" },
    { id: "roster", label: "👥 Roster" },
    { id: "stations", label: "🚒 Apparatus" },
    { id: "settings", label: "⚙ Settings" },
    { id: "hood", label: "🔧 Under the Hood" },
  ];
  const logo = getLogoSync();

  return (
    <div style={base.app}>
      <div className="hdr" style={base.hdr}>
        {logo && <img src={logo} alt="HHFD" style={{ width: 42, height: 42, flexShrink: 0 }} />}
                <nav className="hdr-nav" style={{ display: "flex", gap: 6, flex: 1, overflowX: "auto", padding: "8px 0" }}>
          {TABS.filter((t) => showAllTabs || t.id === "today" || t.id === "planner" || t.id === tab).map((t) => {
            const active = tab === t.id;
            return (
              <button key={t.id} onClick={() => setTab(t.id)}
                style={{ background: active ? "#F5F4EF" : "transparent", color: active ? C.navy : "#DCE2EE",
                  border: `1px solid ${active ? "#F5F4EF" : "#4C5C78"}`, borderBottom: `3px solid ${active ? C.accent : "transparent"}`,
                  borderRadius: 9, padding: "8px 14px", cursor: "pointer", fontSize: 13, fontWeight: 800, whiteSpace: "nowrap", flexShrink: 0, minHeight: 40 }}>
                {t.label}
              </button>
            );
          })}
          <button type="button" data-tabs-toggle="1" aria-pressed={showAllTabs} onClick={() => setShowAllTabs(!showAllTabs)}
            title={showAllTabs ? "Hide every tab except Today and Planner" : "Show all the tabs"}
            style={{ background: "transparent", color: "#DCE2EE", border: "1px dashed #4C5C78", borderRadius: 9, padding: "8px 12px", cursor: "pointer", fontSize: 12, fontWeight: 800, whiteSpace: "nowrap", flexShrink: 0, minHeight: 40, marginLeft: "auto" }}>
            {showAllTabs ? "◂ Hide extra tabs" : "More tabs ▸"}
          </button>
        </nav>
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
          <SyncPill onClick={() => setTab("hood")} />
          {ud && <span style={{ background: ud.bg, color: ud.text, border: `1px solid ${ud.color}`, borderRadius: 8, padding: "5px 11px", fontSize: 12, fontWeight: 800 }}>{ud.label}</span>}
          <button onClick={() => setConfirmSwitch(true)}
            style={{ background: "transparent", color: "#DCE2EE", border: "1px solid #4C5C78", borderRadius: 8, padding: "6px 11px", fontSize: 11, fontWeight: 700, cursor: "pointer", minHeight: 34 }}>
            Switch Unit
          </button>
        </div>
      </div>

      {saveError && tab !== "hood" && (
        <div style={{ background: C.redDim, color: C.red, borderBottom: `1px solid ${C.redBorder}`, padding: "8px 16px", fontSize: 13, fontWeight: 700 }}>
          This device could not save your last change. Open Under the Hood → Data and export a backup.
        </div>
      )}

      {sync.state !== "off" && sync.role === "view" && (
        <div style={{ background: C.amberDim, color: C.amber, borderBottom: `1px solid ${C.amberBorder}`, padding: "8px 16px", fontSize: 13, fontWeight: 700 }}>
          View only. You can look, print and copy. Changes made on this device are not sent to the shared copy.
        </div>
      )}
      {syncNote && (
        <div style={{ background: C.amberDim, color: C.amber, borderBottom: `1px solid ${C.amberBorder}`, padding: "8px 16px", fontSize: 13, fontWeight: 700 }}>{syncNote}</div>
      )}
      <HelpButton tab={tab} />
      <div style={{ display: tab === "today" ? "block" : "none" }}>
        <TodayTab roster={roster} stations={stations} dayState={todayState} onChange={setToday} anchor={anchor} setAnchor={setAnchor}
          duties={duties} thresholds={thresholds} weeklyDuties={weeklyDuties} rotations={rotations} plannerDays={plannerDays} setPlannerDays={setPlanner} />
      </div>
      <div style={{ display: tab === "planner" ? "block" : "none" }}>
        <PlannerTab roster={roster} stations={stations} plannerDays={plannerDays} setPlannerDays={setPlanner}
          anchor={anchor} setAnchor={setAnchor} duties={duties} thresholds={thresholds} weeklyDuties={weeklyDuties} rotations={rotations} />
      </div>
      <div style={{ display: tab === "rotations" ? "block" : "none" }}>
        <RotationsTab roster={roster} stations={stations} rotations={rotations} setRotations={setRotations} anchor={anchor}
          activeUnit={unitKey} readOnly={sync.state !== "off" && sync.role === "view"} onAddStation={() => setTab("stations")} setStations={setStations} />
      </div>
      <div style={{ display: tab === "roster" ? "block" : "none" }}>
        <RosterTab roster={roster} setRoster={setRoster} stations={stations} vacancies={vacancies} setVacancies={setVacancies} onImport={() => setImportOpen(true)} />
      </div>
      <div style={{ display: tab === "stations" ? "block" : "none" }}>
        <StationsTab stations={stations} setStations={setStations} />
      </div>
      <div style={{ display: tab === "settings" ? "block" : "none" }}>
        <SettingsTab thresholds={thresholds} setThresholds={setThresholds} duties={duties} setDuties={setDuties}
          weeklyDuties={weeklyDuties} setWeeklyDuties={setWeeklyDuties} />
      </div>
      <div style={{ display: tab === "hood" ? "block" : "none" }}>
        <UnderTheHood rules={rules} setRules={setRulesAll} stations={stations} setStations={setStations}
          thresholds={thresholds} setThresholds={setThresholds} absences={absences} setAbsences={setAbsencesAll}
          roster={roster} setRoster={setRoster} anchor={anchor} setAnchor={setAnchor} onLogoChange={bumpLogo} saveError={saveError} />
      </div>

      {importOpen && <ImportWizard roster={roster} setRoster={setRoster} setVacancies={setVacancies} onClose={() => setImportOpen(false)} />}

      {confirmSwitch && (
        <Modal title="Switch Unit?" onClose={() => setConfirmSwitch(false)} width={380}>
          <p style={{ margin: "0 0 6px", color: C.textSub, lineHeight: 1.6, fontSize: 14 }}>
            Your work is saved. You go back to the unit picker, and {ud?.label}'s board and planner stay exactly as you left them.
          </p>
          <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", marginTop: 16 }}>
            <Btn onClick={() => setConfirmSwitch(false)} variant="ghost">Stay Here</Btn>
            <Btn onClick={onSwitchUnit} variant="primary">Go to Unit Picker</Btn>
          </div>
        </Modal>
      )}
    </div>
  );
}
