// Pure-logic tests for src/lib/rotation.js. Run: node test/rotation-logic.mjs
import * as R from "../src/lib/rotation.js";
import { DEFAULT_STATIONS, getShiftUnit } from "../src/lib/core.js";
let fails = 0; const ck = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) fails++; };
const st = DEFAULT_STATIONS, anchor = { date: "2026-12-20", unit: "2" };
const E = (id, o = {}) => ({ id, name: id, rank: "FF", certs: { officer: false, operator: false, tillerman: false, paramedic: false, emt: false }, ...o });
const roster = [E("a", { certs: { officer: true, operator: true, paramedic: true, emt: true, tillerman: false } }), E("b", { certs: { operator: true } }), E("c"), E("d", { absence: "sick", certs: { paramedic: true } })];

// normalize / legacy
ck(R.isRotationDoc(R.emptyRotations()), "empty doc is a valid v2 doc");
ck(R.normalizeRotations([]).legacy === null && R.isRotationDoc(R.normalizeRotations([]).doc), "empty old array -> new empty doc, nothing to keep");
const old = [{ id: "x", positions: [], crew: [] }];
const n = R.normalizeRotations(old); ck(n.legacy === old && R.isRotationDoc(n.doc) && !Object.keys(n.doc.byStation).length, "old-style array -> legacy copy returned, new doc empty (never deleted)");
ck(R.normalizeRotations(null).legacy === null, "null -> empty doc");
const d0 = R.setEntry(R.emptyRotations(), "s22", "2026-12-20", "sl_e22o", "a");
ck(R.normalizeRotations(d0).doc === d0, "v2 doc passes through unchanged");

// set / get / immutability / cleanup
const d1 = R.setEntry(d0, "s22", "2026-12-20", "sl_e22p", "b");
ck(R.getEntry(d1, "s22", "2026-12-20", "sl_e22p") === "b" && R.getEntry(d0, "s22", "2026-12-20", "sl_e22p") === null, "setEntry returns a new doc; old doc untouched");
const d2 = R.setEntry(R.setEntry(d1, "s22", "2026-12-20", "sl_e22o", ""), "s22", "2026-12-20", "sl_e22p", null);
ck(JSON.stringify(d2.byStation) === "{}", "clearing the last seat removes the empty date and station");

// shift dates every 3rd day, unit 2 first
const ds = R.unitShiftDates(anchor, "2", "2026-12-21", 4);
ck(ds.length === 4 && ds.every((d) => getShiftUnit(anchor, d) === "2"), "unit 2 dates all fall on unit 2: " + ds.join(","));
ck(ds[0] === "2026-12-23" && ds[1] === "2026-12-26", "dates are 3 days apart, first on/after the start");
ck(R.unitShiftDates(null, "2", "2026-12-21", 4).length === 0, "no shift calendar -> no dates");

// assign across stations; duplicates; backup ignored; stale seat ignored
let doc = R.emptyRotations(); const D = "2026-12-20";
doc = R.setEntry(doc, "s22", D, "sl_e22o", "a"); doc = R.setEntry(doc, "s22", D, "sl_e22p", "b");
doc = R.setEntry(doc, "s23", D, "sl_l23f", "a");       // same person again at another station
doc = R.setEntry(doc, "s22", D, "sl_gone", "c");       // seat that no longer exists
const r = R.rotationAssignFor(doc, D, st);
ck(r.assign.sl_e22o === "a" && r.assign.sl_e22p === "b", "seats from the rotation are returned");
ck(!("sl_l23f" in r.assign) && r.duplicates.length === 1, "a person listed twice keeps the earlier seat; the later one is reported");
ck(!("sl_m24a" in r.assign) && !("sl_gone" in r.assign), "deleted seats are ignored");
ck(R.duplicatesOnDate(doc, D, st).has("a"), "duplicatesOnDate finds the person listed twice");

// applyRotation
const day = { onDuty: ["c"], assignments: { sl_e22f: "c", sl_b22: "c" }, notes: "keep me" };
const out = R.applyRotation(day, { sl_e22o: "a", sl_e22p: "b", sl_m22a: "d", sl_l23t: "c" }, roster, st);
ck(out.next.assignments.sl_e22o === "a" && out.next.assignments.sl_e22p === "b" && out.filled === 4, "all four entered seats are filled");
ck(out.next.assignments.sl_m22a === "d", "absent person is still seated (fill the seat)");
ck(out.flags.some((f) => f.kind === "absent" && f.name === "d" && f.why === "Sick"), "absent person is flagged with the reason");
ck(!out.next.onDuty.includes("d"), "absent person is NOT added to on duty (count stays honest)");
ck(out.flags.some((f) => f.kind === "lacks" && f.name === "b" && f.why === "Officer") === false, "b in Operator seat has the cert: no flag");
const out2 = R.applyRotation({ onDuty: [], assignments: {}, notes: "" }, { sl_e22o: "c" }, roster, st);
ck(out2.flags.some((f) => f.kind === "lacks" && f.name === "c" && f.why === "Officer") && out2.next.assignments.sl_e22o === "c", "person without the cert is seated AND flagged");
ck(out.next.assignments.sl_e22f === "c" ? false : true, "moved person leaves their old seat (c moved from Firefighter seat to Ladder tillerman)");
ck(out.next.assignments.sl_b22 === "c" ? false : true, "...and from the Battalion seat too");
ck(out.next.notes === "keep me", "notes untouched");
ck(out.next.onDuty.includes("a") && out.next.onDuty.includes("b") && out.next.onDuty.includes("c"), "non-absent people are put on duty");
ck(day.assignments.sl_e22f === "c" && day.onDuty.length === 1, "original dayState was not modified");
const ghost = R.applyRotation({ onDuty: [], assignments: {}, notes: "" }, { sl_e22o: "zzz" }, roster, st);
ck(ghost.flags[0].kind === "missing" && ghost.filled === 0, "person deleted from roster -> flagged, seat left empty");
ck(R.wouldReplace({ assignments: { sl_e22o: "c" } }, { sl_e22o: "a", sl_e22p: "b" }) === 1, "wouldReplace counts only seats held by someone else");
ck(R.wouldReplace({ assignments: { sl_e22o: "a" } }, { sl_e22o: "a" }) === 0, "same person in same seat is not a replacement");
const cl = R.clearStation(R.setEntry(R.setEntry(R.emptyRotations(), "s22", "2026-12-20", "sl_e22o", "a"), "s22", "2026-12-21", "sl_e22o", "b"), "s22", anchor, "2");
ck(!R.getEntry(cl, "s22", "2026-12-20", "sl_e22o") && R.getEntry(cl, "s22", "2026-12-21", "sl_e22o") === "b", "clearStation for one unit removes only that unit's dates");
// ---- three-way merge of the shared rotation (two stations edited at the same time)
{
  const E = R.emptyRotations, S = R.setEntry, G = R.getEntry;
  const base = S(E(), "s22", "2026-12-20", "sl_e22o", "a");
  const mine = S(base, "s22", "2026-12-20", "sl_m22a", "m");                // I (Station 22) added a seat
  const theirs = S(base, "s23", "2026-12-20", "sl_l23o", "t");              // they (Station 23) added another station's seat
  let m = R.mergeRotations(base, mine, theirs);
  ck(G(m.doc, "s22", "2026-12-20", "sl_m22a") === "m" && G(m.doc, "s23", "2026-12-20", "sl_l23o") === "t" && G(m.doc, "s22", "2026-12-20", "sl_e22o") === "a" && !m.collided, "different stations: both edits kept, no collision");
  const m2 = R.mergeRotations(base, S(base, "s22", "2026-12-20", "sl_e22o", "x"), S(base, "s22", "2026-12-20", "sl_e22o", "y"));
  ck(G(m2.doc, "s22", "2026-12-20", "sl_e22o") === "y" && m2.collided, "same seat changed by both: the server's person wins and it is reported as a collision");
  const m3 = R.mergeRotations(base, S(base, "s22", "2026-12-20", "sl_e22o", "x"), S(base, "s22", "2026-12-20", "sl_e22o", "x"));
  ck(G(m3.doc, "s22", "2026-12-20", "sl_e22o") === "x" && !m3.collided, "both changed it to the same person: no collision");
  const m4 = R.mergeRotations(base, base, S(base, "s22", "2026-12-20", "sl_e22o", null));
  ck(!G(m4.doc, "s22", "2026-12-20", "sl_e22o"), "they cleared a seat I did not touch: it stays cleared");
  const m5 = R.mergeRotations(S(base, "s22", "2026-12-20", "sl_e22o", null), base, S(base, "s22", "2026-12-20", "sl_e22o", null));
  ck(G(m5.doc, "s22", "2026-12-20", "sl_e22o") === "a", "I changed it (cleared->a), they left it cleared: my edit is kept");
  ck(R.mergeRotations(null, mine, null).doc.byStation.s22["2026-12-20"].sl_m22a === "m", "no base and an empty server: my copy survives");
}
// ── rotating crew grid ──
{
  const { gridCells, applyGrid, emptyRotations, getEntry } = await import("../src/lib/rotation.js");
  const rows = [{ slotId: "D", empId: "A" }, { slotId: "J", empId: "B" }, { slotId: "M", empId: "C" }];
  const cells = gridCells(rows, ["d1", "d2", "d3", "d4"]);
  const at = (d, s) => cells.find((c) => c.date === d && c.slotId === s).empId;
  const ok = (n, v) => { if (!v) { console.log("FAIL", n); fails++; } else console.log("PASS", n); };
  ok("grid shift1 as typed", at("d1", "D") === "A" && at("d1", "J") === "B" && at("d1", "M") === "C");
  ok("grid shift2 steps down", at("d2", "D") === "C" && at("d2", "J") === "A" && at("d2", "M") === "B");
  ok("grid shift3 steps down", at("d3", "D") === "B" && at("d3", "J") === "C" && at("d3", "M") === "A");
  ok("grid wraps after R shifts", at("d4", "D") === "A" && at("d4", "M") === "C");
  const r = applyGrid(emptyRotations(), "s22", cells);
  ok("applyGrid writes", getEntry(r.doc, "s22", "d2", "J") === "A" && r.changed === 0);
  ok("applyGrid counts overwrites", applyGrid(r.doc, "s22", gridCells([{ slotId: "D", empId: "Z" }], ["d1"])).changed === 1);
  ok("blank position clears", getEntry(applyGrid(r.doc, "s22", gridCells([{ slotId: "D", empId: "" }], ["d1"])).doc, "s22", "d1", "D") === null);
}

// Float A / Float B
{
  const d = "2026-12-20"; let doc = R.emptyRotations();
  doc = R.setEntry(doc, "s22", d, "float_b", "c"); doc = R.setEntry(doc, "s22", d, "float_a", "b");
  doc = R.setEntry(doc, "s22", d, "sl_e22o", "a");
  const r = R.rotationAssignFor(doc, d, st.filter((x) => x.id === "s22"));
  ck(JSON.stringify(r.floats) === '["b","c"]' && r.assign.sl_e22o === "a", "floats come back in order A then B, seats unaffected");
  const base = { onDuty: [], assignments: { sl_e22p: "b" }, notes: "" };
  const res = R.applyRotation(base, r.assign, roster, st, r.floats);
  ck(JSON.stringify(res.next.floats) === '["b","c"]' && res.next.onDuty.includes("b") && res.next.onDuty.includes("c"), "floats are on duty and first in the bullpen");
  ck(res.next.assignments.sl_e22p == null && res.next.assignments.sl_e22o === "a", "a float is lifted out of a seat they held");
  doc = R.setEntry(doc, "s22", d, "float_a", "a");
  ck(R.rotationAssignFor(doc, d, st.filter((x) => x.id === "s22")).duplicates.some((x) => x.slotId === "float_a"), "same person in a seat and as a float is flagged, seat wins");
}

console.log(fails ? "FAILURES: " + fails : "ALL ROTATION LOGIC CHECKS PASSED"); process.exit(fails ? 1 : 0);

