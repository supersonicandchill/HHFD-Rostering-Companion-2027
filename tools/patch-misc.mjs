import { patcher } from "./patchlib.mjs";
let p = patcher("src/DayBoard.jsx");
p.rep(`color: hovering ? C.accent : C.textMuted,`, `color: hovering ? C.navy : C.textMuted,`);
p.done();
p = patcher("src/ImportWizard.jsx");
p.rep(`  const [done, setDone] = useState(null);`, `  const [done, setDone] = useState(null);
  const [showNew, setShowNew] = useState(null); // null = auto (collapsed when the list is long)`);
p.rep(`            {plan.added.map((a, i) => (
              <div key={i}`, `            {plan.added.length > 12 && showNew !== true && (
              <div style={{ background: C.bg0, border: \`1px solid \${C.border}\`, borderRadius: 10, padding: "12px 14px", marginBottom: 8 }}>
                <div style={{ fontSize: 13, color: C.text, lineHeight: 1.6 }}>
                  All {plan.added.length} are new to this device, so certs come from rank only (paramedic for anyone above firefighter, EMT for FF/EMT).
                  If you have a roster file with certs, import that first (Under the Hood → Data) and re-run this import.
                </div>
                <div style={{ marginTop: 8 }}><Btn size="sm" variant="secondary" onClick={() => setShowNew(true)}>Review certs one by one</Btn></div>
              </div>
            )}
            {(plan.added.length <= 12 || showNew === true) && plan.added.map((a, i) => (
              <div key={i}`);
p.done();
