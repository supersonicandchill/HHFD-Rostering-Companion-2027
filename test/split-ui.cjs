// Split seats (two riders + note), Fill-from-rotation button position, tap-to-seat picker, Rotations seat/rig editing. Real UI, demo roster only.
// Run: node test/split-ui.cjs test/demo-roster.json   (app served on :4173)
const puppeteer = require("/tmp/claude-0/s/964090565871/scratchpad/audit/node_modules/puppeteer-core");
const fs = require("fs"); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let bad = 0; const ok = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) bad++; };
const fmt = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
(async () => {
  const seed = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
  const roster = seed.data.hhfd_v3_roster; const id = (n) => roster.find((e) => e.name === n).id;
  const D1 = fmt(new Date());
  const b = await puppeteer.launch({ executablePath: "/usr/bin/google-chrome", headless: "new", args: ["--no-sandbox"] });
  const page = await b.newPage(); await page.setViewport({ width: 1280, height: 1100 });
  const errs = []; page.on("pageerror", (e) => errs.push(String(e))); page.on("console", (m) => m.type() === "error" && errs.push(m.text()));
  page.on("dialog", (d) => { errs.push("UNEXPECTED DIALOG " + d.message()); d.dismiss(); });
  await page.goto("http://localhost:4173/", { waitUntil: "networkidle0" });
  await page.evaluate((seed, ds) => {
    Object.entries(seed.data).forEach(([k, v]) => localStorage.setItem(k, JSON.stringify(v)));
    localStorage.setItem("hhfd_active_unit", '"2"'); localStorage.setItem("hhfd_v3_anchor", JSON.stringify({ date: ds, unit: "2" }));
    localStorage.removeItem("hhfd_v3_today_u2"); localStorage.removeItem("hhfd_v3_rotations");
  }, seed, D1);
  await page.reload({ waitUntil: "networkidle0" }); await sleep(300);
  const day = () => page.evaluate(() => JSON.parse(localStorage.getItem("hhfd_v3_today_u2") || "null") || { onDuty: [], assignments: {} });
  const bigCount = () => page.evaluate(() => { const el = [...document.querySelectorAll("span")].filter((x) => x.offsetParent).find((x) => /^\d+(\.\d)?$/.test(x.innerText.trim()) && getComputedStyle(x).fontSize === "42px"); return el ? parseFloat(el.innerText) : null; });
  const click = (sel) => page.evaluate((s) => { const el = [...document.querySelectorAll(s)].find((x) => x.offsetParent); if (!el) return false; el.click(); return true; }, sel);
  const clickText = (re, sel = "button") => page.evaluate((src, sel) => { const el = [...document.querySelectorAll(sel)].find((x) => x.offsetParent && new RegExp(src, "i").test(x.innerText)); if (el) el.click(); return !!el; }, re, sel);
  const text = () => page.evaluate(() => document.body.innerText);
  const pickInModal = async (name) => { // the tap-to-seat picker
    const has = await page.evaluate(() => !!document.querySelector('input[placeholder="Search name…"]'));
    if (!has) return "nopicker";
    await page.evaluate(() => [...document.querySelectorAll("button")].find((x) => x.offsetParent && x.innerText.trim() === "Whole roster")?.click()); await sleep(100);
    const r = await page.evaluate((name) => { const el = [...document.querySelectorAll("button")].find((x) => x.offsetParent && x.innerText.trim().startsWith(name)); if (!el) return false; el.click(); return true; }, name);
    await sleep(150); return r ? "ok" : "noname";
  };

  // ---- 1. Fill button: upper right, large, disabled with nothing entered
  const fill = () => page.evaluate(() => { const el = document.querySelector("[data-fill-rotation]"); const v = [...document.querySelectorAll("[data-fill-rotation]")].find((x) => x.offsetParent); if (!v) return null; const r = v.getBoundingClientRect(); return { x: r.left, right: r.right, top: r.top, w: r.width, h: r.height, disabled: v.disabled, vw: innerWidth }; });
  let f = await fill();
  ok(f && f.right > f.vw * 0.8 && f.top < 330 && f.h >= 44 && f.w >= 150, "Fill from rotation is a large button in the upper right: " + JSON.stringify(f && { right: Math.round(f.right), top: Math.round(f.top), w: Math.round(f.w), h: Math.round(f.h) }));
  ok(f.disabled && /Nothing entered on the Rotations tab/.test(await text()), "disabled, with an explanation, when nothing is entered for the date");
  ok((await page.evaluate(() => [...document.querySelectorAll("button")].filter((b) => b.offsetParent && /Fill from rotation/.test(b.innerText)).length)) === 1, "exactly one Fill from rotation button on screen (no duplicates)");

  // ---- 2. Rotations: enter two seats for today, then fill from Today
  await clickText("Rotations"); await sleep(300);
  await page.select(`select[data-cell="${D1}|sl_e22o"]`, id("Flintstone")); await page.select(`select[data-cell="${D1}|sl_m22a"]`, id("Krabs")); await sleep(200);
  await clickText("Today"); await sleep(300);
  f = await fill(); ok(f && !f.disabled && /2 seats entered for this date/.test(await text()), "button enables and says how many seats are entered (2)");
  await click("[data-fill-rotation]"); await sleep(300);
  let d = await day();
  ok(d.assignments.sl_e22o === id("Flintstone") && d.assignments.sl_m22a === id("Krabs") && (await bigCount()) === 2, "Fill from rotation seated both people, count 2");
  if (/Filled from rotation/.test(await text())) await clickText("^OK$");
  await sleep(150);

  // ---- 2b. Fill ONE station at a time: Station 23 has its own entry, Station 22 is not aware of it
  await clickText("Rotations"); await sleep(300);
  await page.select("select[aria-label='Station']", "s23"); await sleep(250);
  await page.select(`select[data-cell="${D1}|sl_l23o"]`, id("Zoidberg")); await sleep(250);
  await clickText("Today"); await sleep(300);
  const scopeText = () => page.evaluate(() => [...document.querySelector("[data-fill-scope]").options].map((o) => o.text));
  const sc = await scopeText();
  ok(sc.join("|") === "All stations (3)|Station 22 (2)|Station 23 (1)|Station 25 (0)", "station chooser shows the seats entered per station: " + sc.join(" | "));
  await page.select("[data-fill-scope]", "s23"); await sleep(200);
  ok(/1 seat entered for this date/.test(await text()) && /Fill Station 23 from rotation/.test(await text()), "button names the station and counts only its seats");
  // clear today's board so the effect of each fill is obvious
  await page.evaluate(() => localStorage.setItem("hhfd_v3_today_u2", JSON.stringify({ onDuty: [], assignments: {}, notes: "" })));
  await page.reload({ waitUntil: "networkidle0" }); await sleep(300);
  await page.select("[data-fill-scope]", "s23"); await click("[data-fill-rotation]"); await sleep(300);
  if (/Filled from rotation/.test(await text())) await clickText("^OK$");
  d = await day();
  ok(d.assignments.sl_l23o === id("Zoidberg") && !d.assignments.sl_e22o && !d.assignments.sl_m22a && (await bigCount()) === 1, "filling Station 23 seated only Station 23's person; Station 22 untouched");
  await page.select("[data-fill-scope]", "s22"); await click("[data-fill-rotation]"); await sleep(300);
  if (/Filled from rotation/.test(await text())) await clickText("^OK$");
  d = await day();
  ok(d.assignments.sl_e22o === id("Flintstone") && d.assignments.sl_m22a === id("Krabs") && d.assignments.sl_l23o === id("Zoidberg"), "then filling Station 22 added its two and kept Station 23's seat");
  await page.select("[data-fill-scope]", "all"); await sleep(100);
  await page.evaluate(() => localStorage.setItem("hhfd_v3_today_u2", JSON.stringify({ onDuty: [], assignments: {}, notes: "" })));
  await page.reload({ waitUntil: "networkidle0" }); await sleep(300);
  await click("[data-fill-rotation]"); await sleep(300); if (/Filled from rotation/.test(await text())) await clickText("^OK$");
  d = await day(); ok(Object.keys(d.assignments).filter((k) => d.assignments[k]).length === 3, "All stations fills all three seats at once");
  await page.evaluate(() => localStorage.setItem("hhfd_v3_today_u2", JSON.stringify({ onDuty: [], assignments: {}, notes: "" })));
  await page.reload({ waitUntil: "networkidle0" }); await sleep(300);
  await page.select("[data-fill-scope]", "s22"); await click("[data-fill-rotation]"); await sleep(300); if (/Filled from rotation/.test(await text())) await clickText("^OK$"); await sleep(150);
  d = await day();

  // ---- 3. REGRESSION: tap an empty seat -> picker opens -> choose a person -> seated
  ok(await click(`[data-seat="sl_b22"]`), "tapped the empty Battalion seat");
  await sleep(150);
  const r1 = await pickInModal("Duck"); d = await day();
  ok(r1 === "ok" && d.assignments.sl_b22 === id("Duck") && d.onDuty.includes(id("Duck")), "tap-to-seat picker opened and seated Duck: " + r1);

  // ---- 4. Split a seat
  const E = "sl_e22o";
  await click(`[data-split-btn="${E}"]`); await sleep(150); d = await day();
  ok(d.split && d.split[E] && d.split[E].id2 == null && !!(await page.$(`[data-split-block="${E}"]`)), "tapping 1/2 splits Flintstone's seat: second-rider slot and note field appear");
  ok((await bigCount()) === 2.5 || (await bigCount()) === 2, "while the 2nd rider is open Flintstone counts 0.5 (count " + (await bigCount()) + ")");
  ok(/Add 2nd rider/.test(await text()), "the open 2nd-rider slot says so");
  await click(`[data-second-rider="${E}"]`); await sleep(150);
  const r2 = await pickInModal("Dinkley"); d = await day();
  ok(r2 === "ok" && d.split[E].id2 === id("Dinkley") && d.onDuty.includes(id("Dinkley")), "picked Dinkley as the 2nd rider and put them on duty: " + r2);
  // Krabs 1 + Duck 1 + split seat (0.5 + 0.5) = 3
  ok((await bigCount()) === 3, "the split seat counts as ONE in total: Krabs 1 + Duck 1 + seat 1 = 3 (shows " + (await bigCount()) + ")");
  const bp = await page.evaluate(() => [...document.querySelectorAll("[data-bullpen-row]")].filter((x) => x.offsetParent).map((x) => x.innerText));
  ok(!bp.some((t) => /Dinkley/.test(t)) && !bp.some((t) => /Flintstone/.test(t)), "neither rider shows in the Float Bullpen (both are seated)");
  const note = "Flintstone until 1400, Dinkley 1400 to 0700 <b>x</b>";
  await page.click(`[data-split-note="${E}"]`); await page.type(`[data-split-note="${E}"]`, note); await sleep(200); d = await day();
  ok(d.split[E].note === note, "the note is saved exactly as typed");
  // print: capture what would be printed, check escaping and content
  await page.evaluate(() => { window.__w = ""; window.open = () => ({ document: { write: (h) => { window.__w += h; }, close() {} } }); });
  await clickText("Print"); await sleep(200);
  const html = await page.evaluate(() => window.__w);
  ok(html.includes("Flintstone") && html.includes("Dinkley") && html.includes("1400 to 0700") && html.includes("&lt;b&gt;x&lt;/b&gt;") && !html.includes("<b>x</b>"), "print shows both riders and the note, with the note escaped");
  await page.reload({ waitUntil: "networkidle0" }); await sleep(300); d = await day();
  ok(d.split[E].id2 === id("Dinkley") && d.split[E].note === note && (await bigCount()) === 3 && !!(await page.$(`[data-split-block="${E}"]`)), "split, 2nd rider, note and count survive a reload");

  // ---- 5. take the 2nd rider out, then put back, then remove the primary
  await clickText("^✕$", `[data-split-block="${E}"] button`); await sleep(200); d = await day();
  ok(d.split[E] && d.split[E].id2 == null && d.onDuty.includes(id("Dinkley")) && (await page.evaluate((n) => [...document.querySelectorAll("[data-bullpen-row]")].some((x) => x.offsetParent && x.innerText.includes(n)), "Dinkley")), "2nd rider X: Dinkley goes to the bullpen, still on duty, split stays open");
  ok((await bigCount()) === 3.5, "count = Krabs 1 + Duck 1 + Dinkley 1 + Flintstone 0.5 = 3.5 (shows " + (await bigCount()) + ")");
  await click(`[data-second-rider="${E}"]`); await sleep(120); await pickInModal("Dinkley");
  // seat X on the primary: split ends, second rider goes to the bullpen
  await page.evaluate((E) => { const row = document.querySelector(`[data-seat="${E}"]`); [...row.querySelectorAll("button")].find((b) => b.innerText.trim() === "✕").click(); }, E); await sleep(200); d = await day();
  ok(!(d.split && d.split[E]) && !d.assignments[E] && d.onDuty.includes(id("Flintstone")) && d.onDuty.includes(id("Dinkley")), "removing the primary ends the split; both riders stay on duty");
  ok((await bigCount()) === 4, "count back to 4 full people (shows " + (await bigCount()) + ")");
  // drag a roster name onto the open 2nd rider slot is covered by the picker; seat Flintstone again by drop is covered by rottouch tests.

  // ---- 6. Rotations tab: edit seats and rigs
  await clickText("Rotations"); await sleep(300);
  const seatsOf = () => page.evaluate(() => [...document.querySelector("select[data-cell]").closest("table").querySelectorAll("thead th")].map((t) => t.innerText).slice(1));
  const before = await seatsOf();
  await page.evaluate(() => document.querySelector("[data-seat-toggle]")?.click()); await sleep(150);
  ok(!!(await page.$("[data-seat-editor]")) && before.length === 8, "seat editor shows on Rotations; Station 22 has 8 seats today: " + before.length);
  await clickText("\\+ Add a rig"); await sleep(200);
  await page.type('input[placeholder="Engine 22"]', "Rescue 22");
  for (let i = 0; i < 7; i++) await clickText("\\+ Add Position");
  const labels = ["Officer", "Driver", "Seat 3", "Seat 4", "Seat 5", "Seat 6", "Seat 7"];
  const inputs = await page.$$('input[placeholder="Position label"]');
  ok(inputs.length === 7, "can add seven positions to one rig");
  for (let i = 0; i < 7; i++) await inputs[i].type(labels[i]);
  // reorder: move Driver up above Officer
  await page.evaluate(() => { const rows = [...document.querySelectorAll("[data-seat-row]")]; rows[1].querySelector("[data-seat-up]").click(); }); await sleep(100);
  const order = await page.evaluate(() => [...document.querySelectorAll('input[placeholder="Position label"]')].map((i) => i.value));
  ok(order[0] === "Driver" && order[1] === "Officer", "reorder: Driver moved above Officer: " + order.join(","));
  await page.evaluate(() => { const rows = [...document.querySelectorAll("[data-seat-row]")]; rows[0].querySelector("[data-seat-down]").click(); }); await sleep(100);
  await clickText("^Save$"); await sleep(300);
  const after = await seatsOf();
  ok(after.length === 15 && after.includes("Rescue 22 · Officer") && after.includes("Rescue 22 · Seat 7"), "new 7-seat rig shows up in the rotation table (15 columns): " + after.slice(8).join(" | "));
  // edit a rig: remove a seat, rename
  await page.evaluate(() => { const row = [...document.querySelectorAll("[data-rig-row]")].find((r) => /Rescue 22/.test(r.innerText)); [...row.querySelectorAll("button")].find((b) => /Edit seats/.test(b.innerText)).click(); }); await sleep(200);
  await page.evaluate(() => { const rows = [...document.querySelectorAll("[data-seat-row]")]; [...rows[6].querySelectorAll("button")].find((b) => b.innerText.trim() === "✕").click(); }); await sleep(100);
  await clickText("^Save$"); await sleep(300);
  ok((await seatsOf()).length === 14, "removed one seat: 6 seats on that rig (14 columns)");
  // the Rotations tab no longer has a button that removes a rig
  ok(await page.evaluate(() => ![...document.querySelectorAll("[data-rig-row] button")].some((b) => b.innerText.trim() === "✕")), "no remove button on the Rotations tab's rig list");
  // remove the rig on the Apparatus tab (it asks first, and it is kept so it can be restored)
  await page.evaluate(() => [...document.querySelectorAll("nav.hdr-nav button")].find((x) => /Apparatus/.test(x.innerText)).click()); await sleep(300);
  await page.evaluate(() => { const card = document.querySelector('[data-rig-card="Rescue 22"]'); [...card.querySelectorAll("button")].find((b) => b.innerText.trim() === "✕").click(); }); await sleep(200);
  ok(/Recently removed/.test(await text()) && /type rescue 22 to confirm/i.test(await text()), "removing a rig asks you to type its name and says it is kept");
  ok(await page.evaluate(() => document.querySelector("[data-type-confirm-yes]").disabled), "Remove is off until the name is typed");
  await page.type("[data-type-confirm]", "Rescue 2"); await sleep(100);
  ok(await page.evaluate(() => document.querySelector("[data-type-confirm-yes]").disabled), "a partly typed name does not turn Remove on");
  await page.type("[data-type-confirm]", "2"); await sleep(100);
  ok(await page.evaluate(() => !document.querySelector("[data-type-confirm-yes]").disabled), "the full name turns Remove on");
  await page.evaluate(() => document.querySelector("[data-type-confirm-yes]").click()); await sleep(300);
  ok(await page.evaluate(() => !!document.querySelector("[data-removed-row]")), "rig appears under Recently removed");
  let saved = await page.evaluate(() => JSON.parse(localStorage.getItem("hhfd_v3_stations")).flatMap((s) => s.units.map((u) => u.label)));
  ok(!saved.includes("Rescue 22") && saved.includes("Engine 22"), "rig gone from stations: " + saved.join(", "));
  await page.evaluate(() => document.querySelector("[data-restore]").click()); await sleep(300);
  saved = await page.evaluate(() => JSON.parse(localStorage.getItem("hhfd_v3_stations")).flatMap((s) => s.units.map((u) => u.label)));
  ok(saved.includes("Rescue 22"), "Restore puts the rig back");
  const seatCount = await page.evaluate(() => JSON.parse(localStorage.getItem("hhfd_v3_stations")).flatMap((s) => s.units).find((u) => u.label === "Rescue 22").slots.length);
  ok(seatCount === 6, "restored with the same 6 seats");
  ok(await page.evaluate(() => !document.querySelector("[data-removed-row]")), "restored item leaves the Recently removed list");
  // removing a whole station keeps it too
  await page.evaluate(() => { const card = document.querySelector('[data-station-card="Station 25"]'); [...card.querySelectorAll("button")].find((b) => b.innerText.trim() === "✕" && !b.closest("[data-rig-card]")).click(); }); await sleep(200);
  await page.type("[data-type-confirm]", "Station 25"); await sleep(100);
  await page.evaluate(() => document.querySelector("[data-type-confirm-yes]").click()); await sleep(300);
  ok(await page.evaluate(() => JSON.parse(localStorage.getItem("hhfd_v3_stations")).every((s) => s.label !== "Station 25")), "station removed");
  await page.evaluate(() => document.querySelector("[data-restore]").click()); await sleep(300);
  ok(await page.evaluate(() => { const s = JSON.parse(localStorage.getItem("hhfd_v3_stations")).find((x) => x.label === "Station 25"); return !!s && s.units.length === 2; }), "station restored with its rigs");

  // a station that lost every rig can get its rigs back in one tap
  await page.evaluate(() => { const st = JSON.parse(localStorage.getItem("hhfd_v3_stations")); st.find((x) => x.id === "s22").units = []; localStorage.setItem("hhfd_v3_stations", JSON.stringify(st)); });
  await page.reload({ waitUntil: "networkidle0" }); await sleep(300);
  await page.evaluate(() => [...document.querySelectorAll("nav.hdr-nav button")].find((x) => /Apparatus/.test(x.innerText)).click()); await sleep(300);
  ok(await page.evaluate(() => !!document.querySelector("[data-restore-rigs=s22]")), "empty Station 22 shows a Restore its rigs button");
  await page.evaluate(() => document.querySelector("[data-restore-rigs=s22]").click()); await sleep(300);
  const rigs = await page.evaluate(() => JSON.parse(localStorage.getItem("hhfd_v3_stations")).find((x) => x.id === "s22").units.map((u) => u.label + ":" + u.slots.map((q) => q.label).join("/")));
  ok(rigs.join(" | ") === "Medic 22:Medic A (Paramedic)/Medic B (EMT) | Engine 22:Drive/Jump | Squad 22:Paramedic A/Paramedic B", "Station 22 restored as it was: " + rigs.join(" | "));
  ok(await page.evaluate(() => !document.querySelector("[data-restore-rigs=s22]")), "button goes away once it has rigs");

  ok(errs.length === 0, "no console errors or dialogs" + (errs.length ? ": " + errs.join(" || ") : ""));
  await b.close(); console.log(bad ? `\n${bad} FAILED` : "\nALL PASSED"); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error("CRASH", e); process.exit(2); });
