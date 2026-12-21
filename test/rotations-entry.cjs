// Iteration 1: Rotations = entry spot (name-by-date) + "Fill from rotation" on the day board. Demo roster only.
// Run: node test/rotations-entry.cjs test/demo-roster.json   (app served on :4173)
const puppeteer = require("/tmp/claude-0/s/964090565871/scratchpad/audit/node_modules/puppeteer-core");
const fs = require("fs"); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const check = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) fails++; };
const fmt = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
(async () => {
  const seed = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
  const T = new Date(); const D1 = fmt(T); const T3 = new Date(T); T3.setDate(T.getDate() + 3); const D2 = fmt(T3);
  // test people: one absent (Fry), one with an HTML-looking name (Krabs) to prove print escaping
  const roster = seed.data.hhfd_v3_roster.map((e) => e.name === "Fry" ? { ...e, absence: "sick" } : e.name === "Krabs" ? { ...e, name: "<img src=x onerror=alert(1)>Krabs" } : e);
  const id = (n) => seed.data.hhfd_v3_roster.find((e) => e.name === n).id; // look people up by their ORIGINAL names
  const oldRot = [{ id: "old1", name: "Old builder rotation", cycleDays: 3, startDate: D1, stepDays: 1, positions: [{ id: "p1", label: "Seat 1", slotId: null }], crew: [{ id: "c1", empId: null, label: "X" }] }];
  const b = await puppeteer.launch({ executablePath: "/usr/bin/google-chrome", headless: "new", args: ["--no-sandbox"] });
  const page = await b.newPage(); await page.evaluateOnNewDocument(() => { try { localStorage.setItem("hhfd_ui_shift_table","1"); } catch {} });  const errs = [], reqs = [];
  page.on("pageerror", (e) => errs.push(e.message)); page.on("console", (m) => m.type() === "error" && errs.push(m.text()));
  page.on("request", (r) => { if (!/^(http:\/\/localhost|data:|blob:)/.test(r.url())) reqs.push(r.url()); });
  await page.setViewport({ width: 1280, height: 1000 });
  await page.goto("http://localhost:4173/", { waitUntil: "networkidle0" });
  await page.evaluate((seed, roster, ds, oldRot) => {
    localStorage.setItem("hhfd_v3_roster", JSON.stringify(roster)); localStorage.setItem("hhfd_v3_vacancies", JSON.stringify(seed.data.hhfd_v3_vacancies));
    localStorage.setItem("hhfd_active_unit", JSON.stringify("2")); localStorage.setItem("hhfd_v3_anchor", JSON.stringify({ date: ds, unit: "2" }));
    localStorage.setItem("hhfd_v3_rotations", JSON.stringify(oldRot));
  }, seed, roster, D1, oldRot);
  await page.reload({ waitUntil: "networkidle0" });
  const click = (re, sel = "button") => page.evaluate((src, sel) => { const el = [...document.querySelectorAll(sel)].find((x) => x.offsetParent && new RegExp(src, "i").test(x.innerText)); if (el) el.click(); return !!el; }, re, sel);
  const txt = () => page.evaluate(() => document.body.innerText);
  const ls = (k) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), k);
  const pick = (date, slot, empId) => page.select(`select[data-cell="${date}|${slot}"]`, empId);

  // ── migration: old builder data is kept, screen starts clean
  check(JSON.stringify(await ls("hhfd_v3_rotations_legacy")) === JSON.stringify(oldRot), "old builder rotations copied to rotations_legacy (nothing deleted)");
  await click("Rotations"); await sleep(300);
  check(/Rotations/.test(await txt()) && !/Create first rotation|New Rotation|Crew \(drag/.test(await txt()), "the old builder is gone from the Rotations tab");
  const cells = await page.evaluate(() => document.querySelectorAll("select[data-cell]").length);
  const heads = await page.evaluate(() => [...document.querySelector("select[data-cell]").closest("table").querySelectorAll("thead th")].map((t) => t.innerText));
  check(heads.length === 11 && heads[0] === "Date" && !heads.some((h) => /Medic 24/.test(h)), "Station 22 table: Date + 8 seats + 2 floats, Medic 24 (backup) not offered: " + heads.slice(1).join(" | "));
  check(cells === 100, "10 shifts x 10 positions = 100 cells (" + cells + ")");
  const firstDate = await page.evaluate(() => document.querySelector("select[data-cell]").dataset.cell.split("|")[0]);
  check(firstDate === D1, "first row is today (Unit 2 is on duty today): " + firstDate);
  check(await page.evaluate(() => [...document.querySelectorAll('button[aria-pressed="true"]:not([data-tabs-toggle])')].map((x) => x.innerText).join() === "Unit 2"), "Unit 2 button is selected (the unit chosen at start)");

  // ── nothing changes on the board while entering
  const entries = [["sl_e22o", "Flintstone"], ["sl_e22p", "Hibbert"], ["sl_e22f", "Pickles"], ["sl_m22a", "Krabs"], ["sl_m22b", "Fry"], ["sl_s22a", "Burns"]];
  for (const [slot, name] of entries) { await pick(D1, slot, id(name)); await sleep(60); }
  await sleep(400);
  const doc = await ls("hhfd_v3_rotations");
  check(doc && doc.v === 2 && doc.byStation.s22[D1].sl_e22o === id("Flintstone") && Object.keys(doc.byStation.s22[D1]).length === 6, "6 entries saved as a v2 doc under station s22 / today");
  check(!(await ls("hhfd_v3_today_u2")), "Today's board storage is untouched while entering a rotation (nothing saved for it)");
  const warns = await page.evaluate((d) => [...document.querySelectorAll("tbody tr")].find((r) => r.querySelector(`select[data-cell^="${d}|"]`)).querySelectorAll("span[title]").length, D1);
  check(warns === 1, "exactly one ⚠ on the entry row: Burns lacks Paramedic for Squad 22 (" + warns + ")");
  await page.reload({ waitUntil: "networkidle0" }); await click("Rotations"); await sleep(300);
  check((await page.evaluate((k) => document.querySelector(`select[data-cell="${k}"]`).value, D1 + "|sl_e22o")) === id("Flintstone"), "entries are still there after a reload");

  // ── Today: untouched until the button is tapped
  await click("^\\s*\\S*\\s*Today\\s*$"); await sleep(300);
  check(/0 on duty/.test(await txt()), "Today still shows 0 on duty before tapping anything");
  check(await page.evaluate(() => { const b = [...document.querySelectorAll("button")].find((x) => x.offsetParent && /Fill from rotation/.test(x.innerText)); return !!b && !b.disabled; }), "Fill from rotation button is on Today and enabled");
  await click("Fill from rotation"); await sleep(500);
  let t = await txt();
  check(/Filled from rotation/.test(t) && /6 seats filled/.test(t), "report says 6 seats filled");
  check(/Fry/.test(t) && /absent \(Sick\)\. Seated, but not counted on duty/.test(t), "report flags Fry as absent (Sick), seated but not counted");
  check(/Burns/.test(t) && /does not hold the Paramedic cert/.test(t), "report flags Burns as lacking Paramedic for Squad 22");
  await click("^OK$"); await sleep(300);
  const day = await ls("hhfd_v3_today_u2");
  check(day.assignments.sl_e22o === id("Flintstone") && day.assignments.sl_m22b === id("Fry") && day.assignments.sl_s22a === id("Burns"), "all 6 seats filled, including the absent and the uncertified person");
  check(day.onDuty.length === 5 && !day.onDuty.includes(id("Fry")), "5 on duty: the absent person is NOT counted");
  check(/5 on duty/.test(await txt()), "the header count shows 5 on duty");
  check((await page.evaluate(() => document.querySelectorAll('[data-seat-warning="1"]').length)) === 2, "2 seats show a ⚠ on the board (absent + lacks cert)");
  check(JSON.stringify(await ls("hhfd_v3_rotations")) === JSON.stringify(doc), "filling the board did not change the rotation entries");

  // ── replace confirm
  await click("Rotations"); await sleep(300); await pick(D1, "sl_e22o", id("Duck")); await sleep(300);
  await click("^\\s*\\S*\\s*Today\\s*$"); await sleep(300); await click("Fill from rotation"); await sleep(400);
  t = await txt(); check(/1 seat\(s\) already hold someone different/.test(t), "when a seat holds someone else, it asks before replacing");
  await click("^Cancel$"); await sleep(300);
  check((await ls("hhfd_v3_today_u2")).assignments.sl_e22o === id("Flintstone"), "Cancel leaves the board as it was");
  await click("Fill from rotation"); await sleep(400); await click("^Fill from rotation$", ".fade-in button, button"); await sleep(500);
  t = await txt(); check(/Filled from rotation/.test(t) && /1 replaced/.test(t), "confirming replaces the seat and says 1 replaced");
  await click("^OK$"); await sleep(300);
  check((await ls("hhfd_v3_today_u2")).assignments.sl_e22o === id("Duck"), "Engine 22 Officer is now Duck");

  // ── Planner: another shift date, disabled when nothing is entered
  await click("Rotations"); await sleep(300); await pick(D2, "sl_e22o", id("Flintstone")); await sleep(300);
  await click("^\\s*\\S*\\s*Planner\\s*$"); await sleep(400);
  const openDay = async (dateStr) => { const day = Number(dateStr.slice(8)); const mon = Number(dateStr.slice(5, 7)); if (mon !== T.getMonth() + 1) { await click("^›$"); await sleep(300); }
    await page.evaluate((day) => { const el = [...document.querySelectorAll("div")].filter((d) => d.offsetParent && d.style.cursor === "pointer" && d.firstChild && d.firstChild.textContent === String(day) && /Unit 2/.test(d.innerText))[0]; el && el.click(); }, day); await sleep(500); };
  await openDay(D2);
  const btnState = () => page.evaluate(() => { const b = [...document.querySelectorAll("button")].find((x) => x.offsetParent && /Fill from rotation/.test(x.innerText)); return b ? !b.disabled : null; });
  check((await btnState()) === true, "Planner day with an entry: Fill from rotation is enabled");
  await click("Fill from rotation"); await sleep(500); await click("^OK$"); await sleep(300);
  const planner = await ls("hhfd_v3_planner_u2");
  check(planner?.find((x) => x.date === D2)?.assignments?.sl_e22o === id("Flintstone"), "Planner day filled from the rotation for that date: " + D2);
  check(!planner.find((x) => x.date === D1), "other dates were not touched");
  await click("^✕$"); await sleep(300);
  const other = new Date(T); other.setDate(T.getDate() + 6); await openDay(fmt(other));
  check((await btnState()) === false, "Planner day with no entry: Fill from rotation is disabled");
  await click("^✕$"); await sleep(300);

  // ── copy / csv / print safety
  await click("Rotations"); await sleep(300);
  await page.evaluate(() => { Object.defineProperty(navigator, "clipboard", { value: { writeText: (t) => { window.__clip = t; return Promise.resolve(); } }, configurable: true });
    const o = URL.createObjectURL; URL.createObjectURL = (bl) => { window.__blob = bl; return o.call(URL, bl); };
    window.open = () => ({ document: { write: (h) => { window.__print = h; }, close() {} } }); });
  await click("^Copy Table$"); await sleep(300);
  const clip = await page.evaluate(() => window.__clip || ""); check(clip.split("\n").length === 11 && clip.split("\n")[0].split("\t").length === 12, "Copy Table: 1 header + 10 rows, tab separated, 12 columns");
  await click("^Export CSV$"); await sleep(300);
  const csv = await page.evaluate(async () => (window.__blob ? await window.__blob.text() : "")); check(csv.split("\r\n").length === 11 && /Flintstone/.test(csv), "Export CSV: 11 lines and contains the entered names");
  await click("Print"); await sleep(300);
  const pr = await page.evaluate(() => window.__print || "");
  check(/&lt;img src=x onerror=alert\(1\)&gt;Krabs/.test(pr) && !/<img src=x/.test(pr), "print view escapes HTML in names");
  check(!/fonts\.googleapis|fonts\.gstatic/.test(pr), "print view loads no Google Fonts");

  // ── phone width, then clear
  await page.setViewport({ width: 390, height: 800, isMobile: true, hasTouch: true }); await sleep(600);
  await click("Rotations"); await sleep(400);
  check(await page.evaluate(() => !!document.querySelector("select[data-cell]")?.offsetParent), "phone width: the Rotations table is on screen");
  check(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), "phone width, Rotations tab: no page-level sideways scroll (the table scrolls inside its own box)");
  await page.setViewport({ width: 1280, height: 1000 }); await sleep(600); // Puppeteer reloads the page when isMobile changes, so go back to the tab
  await click("Rotations"); await sleep(400);
  await click("^Clear this table$"); await sleep(300); await click("^Clear$"); await sleep(400);
  const left = JSON.stringify((await ls("hhfd_v3_rotations")).byStation);
  check(left === "{}", "Clear this table removes this unit's entries for the station (all dates, even off screen)" + (left === "{}" ? "" : " -- LEFT: " + left + " | visible buttons: " + (await page.evaluate(() => [...document.querySelectorAll("button")].filter((x) => x.offsetParent).map((x) => x.innerText).filter((t) => /clear|cancel/i.test(t)).join(",")))));
  check(reqs.length === 0, "no outside network requests: " + reqs.join(","));
  check(errs.length === 0, "no console errors " + errs.join(" | "));
  console.log(fails ? "FAILURES: " + fails : "ALL ROTATION ENTRY CHECKS PASSED");
  await b.close(); process.exit(fails ? 1 : 0);
})();
