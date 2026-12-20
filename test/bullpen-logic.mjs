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
console.log(bad ? "FAILURES: " + bad : "ALL BULLPEN LOGIC CHECKS PASSED"); process.exit(bad ? 1 : 0);
