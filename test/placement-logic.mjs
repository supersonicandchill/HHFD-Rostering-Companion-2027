import { placementMap, seatTagOf, setSeatTag, pruneTags, SEAT_TAGS, tagLabel } from "../src/lib/placement.js";
import { scrollStep, EDGE, MAX_STEP } from "../src/lib/autoscroll.js";
let bad = 0; const ok = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) bad++; };
const stations = [{ units: [{ label: "Engine 22", slots: [{ id: "a", label: "Officer" }, { id: "b", label: "Driver" }] }, { label: "Medic 22", slots: [{ id: "c", label: "Medic A" }] }] }];
const day = { onDuty: ["p1", "p2", "p3", "p4"], assignments: { a: "p1", b: "p2", c: null }, split: { b: { id2: "p3", note: "" } } };
const m = placementMap(day, stations);
ok(m.p1 === "Engine 22 · Officer" && m.p2 === "Engine 22 · Driver", "placementMap names unit and seat");
ok(m.p3 === "Engine 22 · Driver (2nd rider)", "second rider is marked");
ok(m.p4 === undefined, "an on-duty person with no seat has no placement");
ok(Object.keys(placementMap({}, stations)).length === 0 && Object.keys(placementMap(day, undefined)).length === 0, "empty day / no stations are safe");
// split with no primary: the second rider does not count as placed
ok(placementMap({ assignments: {}, split: { b: { id2: "p3" } } }, stations).p3 === undefined, "second rider of an empty seat is not placed");
// tags
let d = setSeatTag(day, "a", "ot");
ok(seatTagOf(d, "a") === "ot" && tagLabel("ot") === "OT", "tag set and read back");
ok(day.tags === undefined, "setSeatTag does not change the original day");
ok(setSeatTag(day, "c", "ot").tags === undefined, "no tag on an empty seat");
ok(setSeatTag(day, "a", "bogus").tags === undefined, "unknown tag key is refused");
d = setSeatTag(d, "a", null);
ok(d.tags === undefined, "clearing the last tag removes the tags field entirely");
d = setSeatTag(day, "a", "trade");
const moved = { ...d, assignments: { ...d.assignments, a: "p4" } };
ok(seatTagOf(moved, "a") === null, "tag goes quiet when someone else sits in the seat");
ok(pruneTags(moved).tags === undefined, "prune drops the stale tag");
ok(pruneTags(d) === d, "prune returns the same day when nothing is stale");
ok(pruneTags(day) === day, "prune on a day with no tags returns the same object");
ok(SEAT_TAGS.length === 3 && SEAT_TAGS.every((t) => t.label), "three tags: Trade, OT, Swap");
// auto-scroll step
ok(scrollStep(300, 0, 800) === 0, "mid-screen: no scroll");
ok(scrollStep(10, 0, 800) < 0 && scrollStep(790, 0, 800) > 0, "top edge scrolls up, bottom edge scrolls down");
ok(Math.abs(scrollStep(0, 0, 800)) === MAX_STEP && scrollStep(800, 0, 800) === MAX_STEP, "very edge is the top speed");
ok(Math.abs(scrollStep(EDGE - 5, 0, 800)) >= 1, "just inside the zone still moves at least 1px");
ok(scrollStep(250 + EDGE - 1, 250, 800) < 0 && scrollStep(250 + EDGE + 1, 250, 800) === 0, "zone starts below the sticky header (top = 250)");
ok(Math.abs(scrollStep(5, 0, 800)) > Math.abs(scrollStep(60, 0, 800)), "speed ramps up toward the edge");
console.log(bad ? `FAILURES: ${bad}` : "ALL PLACEMENT LOGIC CHECKS PASSED"); process.exit(bad ? 1 : 0);
