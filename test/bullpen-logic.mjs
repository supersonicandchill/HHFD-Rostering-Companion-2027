// Pure-logic checks for the Float Bullpen. Run: node test/bullpen-logic.mjs
import * as B from "../src/lib/bullpen.js";
let bad = 0; const ck = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) bad++; };
const cert = (o) => ({ officer: false, operator: false, tillerman: false, paramedic: false, emt: false, ...o });
const roster = [
  { id: "a", name: "A", certs: cert({ officer: true, paramedic: true, emt: true }) }, { id: "b", name: "B", certs: cert({ operator: true }) },
  { id: "c", name: "C", certs: cert({ emt: true }) }, { id: "d", name: "D", certs: cert({}) }, { id: "x", name: "X", certs: cert({}), absence: "sick" },
];
const stations = [{ id: "s1", units: [{ id: "u1", slots: [{ id: "o", requiredCert: "officer" }, { id: "p", requiredCert: "operator" }, { id: "f", requiredCert: null }, { id: "g", requiredCert: null }] }] }];
let d = { onDuty: ["a", "b", "c", "d"], assignments: { o: "a" }, notes: "n" };
ck(B.dutyCount(d, roster) === 4, "count = seated + bullpen (4)");
ck(B.bullpenList(d, roster).map((e) => e.id).join() === "b,c,d", "bullpen = on duty, not seated");
d = B.toggleFloat(d, "d"); d = B.toggleFloat(d, "c");
ck(B.bullpenList(d, roster).map((e) => e.id).join() === "d,c,b", "floats sort first in the order flagged (Float 1 = D)");
d = B.moveFloat(d, "c", -1);
ck(B.bullpenList(d, roster).map((e) => e.id).join() === "c,d,b", "moving a float up changes priority");
ck(B.moveFloat(d, "c", -1) === d || B.moveFloat(d, "c", -1).floats.join() === "c,d", "moving the first float up does nothing");
d = B.cycleHalf(d, "b"); ck(d.half.b === "first" && B.dutyCount(d, roster) === 3.5, "half shift counts 0.5 (3.5)");
d = B.cycleHalf(d, "b"); ck(d.half.b === "second", "cycle: second half"); d = B.cycleHalf(d, "b"); ck(!d.half.b && B.dutyCount(d, roster) === 4, "cycle: back to full");
ck(B.toggleFloat({ onDuty: [], assignments: {} }, "a").floats === undefined, "cannot flag a float who is off duty");
// fill from floats: Float 1 = C (EMT only), Float 2 = D. Empty seats: p (operator), f, g.
let r = B.fillFromFloats(d, roster, stations);
ck(r.placed.map((p) => p.empId + ">" + p.slotId).join() === "c>f,d>g", "floats seat in priority order into first seat each qualifies for: " + r.placed.map((p) => p.empId + ">" + p.slotId));
ck(r.next.assignments.o === "a" && !r.next.assignments.p, "existing seats untouched; operator seat stays empty (no qualified float)");
ck(B.bullpenList(r.next, roster).map((e) => e.id).join() === "b", "after fill only B (not a float) waits in the bullpen");
ck(B.dutyCount(r.next, roster) === 4, "count unchanged by seating");
d = { onDuty: ["x", "d"], assignments: {}, floats: ["x", "d"] }; r = B.fillFromFloats(d, roster, stations);
ck(r.left.join() === "x" && r.placed.length === 1, "absent float is not seated");
// send to bullpen / remove from duty
d = { onDuty: ["a", "b"], assignments: { o: "a", p: "b" }, floats: ["b"], half: { b: "first" } };
let s = B.sendToBullpen(d, "a"); ck(!s.assignments.o && s.onDuty.includes("a") && B.bullpenList(s, roster).some((e) => e.id === "a"), "dragging off a seat: stays on duty, lands in bullpen");
s = B.removeFromDuty(d, "b"); ck(!s.onDuty.includes("b") && !s.assignments.p && !(s.floats || []).includes("b") && !s.half.b && B.dutyCount(s, roster) === 1, "remove from duty clears seat, float, half; count drops");
ck(d.onDuty.length === 2 && d.assignments.p === "b", "inputs never mutated");
s = B.addToDuty(s, "d"); ck(B.dutyCount(s, roster) === 2 && B.addToDuty(s, "d") === s, "add to duty raises the count; adding twice is a no-op");
// ---- split seats: two riders share one seat, seat counts 1
{
  let q = { onDuty: ["a", "b", "c"], assignments: { o: "a", p: "b" }, notes: "" };
  q = B.splitSeat(q, "o");
  ck(B.dutyCount(q, roster) === 2.5, "split with no 2nd rider: primary counts 0.5 (a .5 + b 1 + c 1 = 2.5)");
  q = B.setSecondRider(q, "o", "c");
  ck(q.split.o.id2 === "c" && B.dutyCount(q, roster) === 2, "2nd rider added: the seat counts 1 in total (a .5 + c .5 + b 1 = 2)");
  ck(B.bullpenList(q, roster).length === 0 && B.seatedIds(q).has("c"), "both riders are seated, bullpen empty");
  q = B.setSplitNote(q, "o", "a first half"); ck(q.split.o.note === "a first half", "note saved");
  const q2 = B.sendToBullpen(q, "a"); ck(!q2.split.o && q2.assignments.o == null && B.bullpenList(q2, roster).map((e) => e.id).sort().join() === "a,c", "primary leaves: split ends, 2nd rider goes to the bullpen");
  const q3 = B.removeFromDuty(q, "c"); ck(q3.split.o && q3.split.o.id2 == null && q3.split.o.note === "a first half", "2nd rider off duty: seat stays split with the slot open, note kept");
  const q4 = B.setSecondRider(q, "o", "b"); ck(q4.split.o.id2 === "b" && q4.assignments.p == null && B.bullpenList(q4, roster).map((e) => e.id).join() === "c", "choosing a seated person as 2nd rider moves them out of their old seat");
  ck(B.setSecondRider(q, "o", "a") === q, "the primary cannot be their own 2nd rider");
  ck(B.normalizeSplit({ onDuty: ["a"], assignments: {}, split: { o: { id2: "a", note: "x" } } }).split.o === undefined, "a split with no seated primary is dropped");
  const q5 = B.unsplitSeat(q, "o"); ck(!q5.split.o && B.dutyCount(q5, roster) === 3 && B.bullpenList(q5, roster).map((e) => e.id).join() === "c", "back to one rider: 2nd rider to bullpen, count 3");
  ck(B.splitSeat({ onDuty: [], assignments: {} }, "o").split === undefined, "an empty seat cannot be split");
}
console.log(bad ? "FAILURES: " + bad : "ALL BULLPEN LOGIC CHECKS PASSED"); process.exit(bad ? 1 : 0);
