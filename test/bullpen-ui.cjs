// Float Bullpen, floats, half shifts, no-confirm removal, Medic 24 gone, ladder seat, Auto-fill gone. Real UI, demo roster only.
const puppeteer = require("/tmp/claude-0/s/964090565871/scratchpad/audit/node_modules/puppeteer-core");
const fs = require("fs"); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let bad = 0; const ok = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) bad++; };
(async () => {
  const seed = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
  const roster = seed.data.hhfd_v3_roster; const id = (n) => roster.find((e) => e.name === n).id;
  const b = await puppeteer.launch({ executablePath: "/usr/bin/google-chrome", headless: "new", args: ["--no-sandbox"] });
  const page = await b.newPage(); await page.setViewport({ width: 1280, height: 1100 });
  const errs = []; page.on("pageerror", (e) => errs.push(String(e))); page.on("console", (m) => m.type() === "error" && errs.push(m.text()));
  page.on("dialog", (d) => { errs.push("UNEXPECTED DIALOG " + d.message()); d.dismiss(); });
  const T = new Date(), ds = `${T.getFullYear()}-${String(T.getMonth() + 1).padStart(2, "0")}-${String(T.getDate()).padStart(2, "0")}`;
  await page.goto("http://localhost:4173/", { waitUntil: "networkidle0" });
  // legacy stations that still hold the old backup unit (Medic 24) must be stripped on load
  const legacy = await page.evaluate(() => null);
  await page.evaluate((seed, ds) => {
    Object.entries(seed.data).forEach(([k, v]) => localStorage.setItem(k, JSON.stringify(v)));
    localStorage.setItem("hhfd_active_unit", '"2"'); localStorage.setItem("hhfd_v3_anchor", JSON.stringify({ date: ds, unit: "2" }));
  }, seed, ds);
  await page.reload({ waitUntil: "networkidle0" }); await sleep(300);
  const day = () => page.evaluate(() => JSON.parse(localStorage.getItem("hhfd_v3_today_u2") || "null") || { onDuty: [], assignments: {} });
  const bigCount = () => page.evaluate(() => { const el = [...document.querySelectorAll("span")].filter((x) => x.offsetParent).find((x) => /^\d+(\.\d)?$/.test(x.innerText.trim()) && getComputedStyle(x).fontSize === "42px"); return el ? parseFloat(el.innerText) : null; });
  const bullpenNames = () => page.evaluate(() => [...document.querySelectorAll("[data-bullpen-row]")].filter((x) => x.offsetParent).map((x) => x.innerText.replace(/[▲▼⚑½✕]/g, "").trim().split("\n")[0].replace(/^F\d/, "").trim()));
  const click = (sel) => page.evaluate((s) => { const el = [...document.querySelectorAll(s)].find((x) => x.offsetParent); if (!el) return false; el.click(); return true; }, sel);
  const text = () => page.evaluate(() => document.body.innerText);
  const rosterToggle = (name) => page.evaluate((name) => { // the roster row's ✓/+ control
    const rows = [...document.querySelectorAll("div")].filter((d) => d.offsetParent && d.style.cursor !== "grab" && d.innerText && d.innerText.trim().startsWith(name) && d.innerText.length < 80 && d.onclick === null && d.querySelector("span"));
    const row = rows.sort((a, b) => a.innerText.length - b.innerText.length)[0]; if (!row) return "norow";
    const clickable = [row, ...row.querySelectorAll("*")].find((x) => x.onclick) ; (clickable || row).click(); return "ok";
  }, name);

  // ---- 0. static facts about the new board
  let t = await text();
  ok(!/Medic 24/i.test(t) && !/BACKUP/.test(t), "Medic 24 and the backup label are gone from Today");
  ok(!/Auto-fill/i.test(t), "no Auto-fill button anywhere on Today");
  ok(/FLOAT BULLPEN/.test(t), "Float Bullpen panel is always shown, even when empty");
  const ladder = await page.evaluate(() => { const c = [...document.querySelectorAll("div")].filter((d) => d.offsetParent && /Ladder 23/.test(d.innerText) && /Officer\/FFIC/.test(d.innerText) && d.innerText.length < 400).sort((a, b) => a.innerText.length - b.innerText.length)[0]; return c ? c.innerText : ""; });
  ok((ladder.match(/Firefighter/g) || []).length === 2 && /Officer\/FFIC/.test(ladder) && /Tillerman/.test(ladder), "Ladder 23 has Officer, Tillerman and TWO Firefighter seats: " + ladder.replace(/\n/g, " | "));
  ok((await bigCount()) === 0, "count starts at 0");

  // ---- 1. put people on duty from the roster: they land in the bullpen and the count rises
  for (const n of ["Flintstone", "Hibbert", "Pickles", "Krabs"]) { const r = await rosterToggle(n); if (r !== "ok") ok(false, "could not find roster control for " + n + " (" + r + ")"); await sleep(120); }
  let d = await day();
  ok(d.onDuty.length === 4 && [..."0123"].every((_, i) => true), "4 people on duty in saved state: " + d.onDuty.length);
  ok((await bigCount()) === 4, "headline count shows 4");
  ok((await bullpenNames()).length === 4, "all 4 are in the bullpen (none seated): " + (await bullpenNames()).join(","));
  ok(/FLOAT BULLPEN \(4\)/.test(await text()), "bullpen header says (4)");

  // ---- 2. remove from duty: no confirmation, count drops, roster untouched
  ok(await click(`[data-offduty-btn="${id("Krabs")}"]`), "clicked the bullpen X for Krabs");
  await sleep(200); t = await text(); d = await day();
  ok(!/Remove from duty\?/.test(t) && !/Yes, Remove/.test(t), "NO confirmation dialog appeared");
  ok(!d.onDuty.includes(id("Krabs")) && d.onDuty.length === 3 && (await bigCount()) === 3, "Krabs is off duty; count is now 3");
  const rl = await page.evaluate(() => JSON.parse(localStorage.getItem("hhfd_v3_roster")).length);
  ok(rl === roster.length, "roster itself unchanged (" + rl + " people): removal never deletes someone from the app");
  await rosterToggle("Krabs"); await sleep(150); ok((await bigCount()) === 4, "adding Krabs back from the roster restores the count to 4");

  // ---- 3. floats: flag, order, priority
  await click(`[data-float-btn="${id("Pickles")}"]`); await sleep(100); await click(`[data-float-btn="${id("Hibbert")}"]`); await sleep(150);
  d = await day(); ok(d.floats && d.floats.join() === [id("Pickles"), id("Hibbert")].join(), "floats saved in the order flagged (Pickles = Float 1, Hibbert = Float 2)");
  let names = await bullpenNames(); ok(names.slice(0, 2).join() === "Pickles,Hibbert", "floats sort to the top of the bullpen in priority order: " + names.join(","));
  await page.evaluate((hid) => document.querySelector(`[data-bullpen-row="${hid}"] button[aria-label^="Move"]`).click(), id("Hibbert")); await sleep(150);
  d = await day(); ok(d.floats.join() === [id("Hibbert"), id("Pickles")].join(), "▲ on Hibbert makes him Float 1");
  ok((await bigCount()) === 4, "flagging and reordering floats does not change the count");

  // ---- 4. Seat floats: Float 1 = Hibbert (operator), Float 2 = Pickles. Empty seats exist everywhere.
  await click("button[title^='Seat the floats']"); await sleep(250);
  d = await day(); const seatOf = (e) => Object.keys(d.assignments).find((k) => d.assignments[k] === e);
  ok(!!seatOf(id("Hibbert")) && !!seatOf(id("Pickles")), "both floats were seated: Hibbert in " + seatOf(id("Hibbert")) + ", Pickles in " + seatOf(id("Pickles")));
  ok(seatOf(id("Hibbert")) === "sl_b22" ? false : true, "an operator was not put in the Battalion Chief seat");
  ok(/float\(s\) seated/.test(await text()), "a report says how many floats were seated");
  ok((await bigCount()) === 4, "seating does not change the count (4)");
  names = await bullpenNames(); ok(names.length === 2 && !names.includes("Hibbert") && !names.includes("Pickles"), "seated floats left the bullpen: " + names.join(","));

  // ---- 5. X on a seat sends the person to the bullpen (no confirm), still on duty
  const hSeat = seatOf(id("Hibbert"));
  const xr = await page.evaluate(() => { const seat = [...document.querySelectorAll("div")].filter((d) => d.offsetParent && d.style.minHeight === "36px" && d.innerText.trim().startsWith("Hibbert"))[0]; if (!seat) return "noseat"; const btn = [...seat.parentElement.querySelectorAll("button")].find((x) => x.innerText.trim() === "✕"); if (!btn) return "nobtn"; btn.click(); return "ok"; });
  ok(xr === "ok", "found the seat X for Hibbert (" + xr + ")");
  await sleep(200); d = await day(); t = await text();
  ok(!seatOf(id("Hibbert")) && d.onDuty.includes(id("Hibbert")), "seat X: Hibbert left seat " + hSeat + " but is still on duty");
  ok(!/Remove from slot\?/.test(t), "no confirmation for removing from a seat");
  ok((await bullpenNames()).includes("Hibbert") && (await bigCount()) === 4, "Hibbert is back in the bullpen; count still 4");

  // ---- 6. synthetic drag: drag a bullpen name onto a seat, then drag the seated name back onto the bullpen
  const dragDrop = (fromSel, toFn) => page.evaluate(async (fromSel, toFn) => {
    const from = eval(fromSel), to = eval(toFn); const dt = new DataTransfer(); const f = (el, type) => el.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt }));
    f(from, "dragstart"); await new Promise((r) => setTimeout(r, 30)); f(to, "dragenter"); f(to, "dragover"); await new Promise((r) => setTimeout(r, 30)); f(to, "drop"); f(from, "dragend"); return true;
  }, fromSel, toFn);
  const seatEl = (label) => `[...document.querySelectorAll("div")].filter((d)=>d.offsetParent&&d.style.minHeight==="36px"&&/^${label}/.test(d.innerText.trim()))[0]`;
  await dragDrop(`document.querySelector('[data-bullpen-row="${id("Hibbert")}"]')`, seatEl("Operator")); await sleep(250);
  d = await day(); ok(d.assignments.sl_e22p === id("Hibbert") || !!seatOf(id("Hibbert")), "dragging Hibbert onto an Operator seat seated him: " + seatOf(id("Hibbert")));
  await dragDrop(`[...document.querySelectorAll("div")].filter((d)=>d.offsetParent&&d.style.minHeight==="36px"&&d.innerText.trim().startsWith("Hibbert"))[0].querySelector("[draggable=true]")`, `document.querySelector('[data-bullpen="1"]')`); await sleep(250);
  d = await day(); ok(!seatOf(id("Hibbert")) && d.onDuty.includes(id("Hibbert")) && (await bullpenNames()).includes("Hibbert"), "dragging a seated name onto the bullpen sends it there (stays on duty)");
  ok((await bigCount()) === 4, "count still 4 after both drags");
  // a person who is off duty can be dropped into the bullpen to put them on duty
  await dragDrop(`[...document.querySelectorAll("[draggable=true]")].filter((d)=>d.offsetParent&&d.innerText.trim().startsWith("Simpson"))[0]`, `document.querySelector('[data-bullpen="1"]')`); await sleep(250);
  d = await day(); ok(d.onDuty.includes(id("Simpson")) && (await bigCount()) === 5, "dropping an off-duty roster name on the bullpen puts them on duty (count 5)");

  // ---- 7. half shift: bullpen button and seat button
  await click(`[data-half-btn="${id("Simpson")}"]`); await sleep(150); d = await day();
  ok(d.half && d.half[id("Simpson")] === "first" && (await bigCount()) === 4.5, "half shift (first half): count 4.5 and saved");
  ok(/½ 1st half/.test(await text()), "the row shows the label");
  await click(`[data-half-btn="${id("Simpson")}"]`); await sleep(120); d = await day(); ok(d.half[id("Simpson")] === "second", "second tap: second half");
  const pSeat = seatOf(id("Pickles")); await click(`[data-split-btn="${pSeat}"]`); await sleep(150); d = await day();
  ok(d.split && d.split[pSeat] && !d.split[pSeat].id2 && (await bigCount()) === 4, "splitting a SEATED person's seat (Pickles in " + pSeat + "): she counts 0.5 until a 2nd rider is added => 4.0");
  ok(await page.evaluate((s) => !!document.querySelector(`[data-split-block="${s}"]`), pSeat), "the seat shows the split block (2nd rider slot + note)");
  await click(`[data-split-btn="${pSeat}"]`); await sleep(120); d = await day(); ok(!(d.split && d.split[pSeat]) && (await bigCount()) === 4.5, "tapping 1/2 again goes back to one rider (count back to 4.5)");
  await click(`[data-split-btn="${pSeat}"]`); await sleep(120);
  await click(`[data-offduty-btn="${id("Simpson")}"]`); await sleep(150); d = await day();
  ok(!d.half[id("Simpson")] && (await bigCount()) === 3.5, "removing a half-shift person from duty also clears the half mark (count 3.5)");

  // ---- 8. survives a reload
  await page.reload({ waitUntil: "networkidle0" }); await sleep(300); d = await day();
  ok(d.floats.join() === [id("Hibbert"), id("Pickles")].join() && d.split && d.split[pSeat] && (await bigCount()) === 3.5, "floats, half marks and count survive a reload");

  // ---- 9. legacy data holding the old backup unit is cleaned on load
  await page.evaluate(() => { const st = JSON.parse(localStorage.getItem("hhfd_v3_stations") || "null") || null; return st; });
  await page.evaluate(() => { localStorage.setItem("hhfd_v3_stations", JSON.stringify([{ id: "s22", code: "22", label: "Station 22", color: "#B3261E", units: [{ id: "u_m22", label: "Medic 22", minSlots: 2, slots: [{ id: "sl_m22a", label: "A", requiredCert: null }] }, { id: "u_m24", label: "Medic 24 (Backup)", minSlots: 0, backup: true, slots: [{ id: "sl_m24a", label: "A", requiredCert: null }] }] }])); });
  await page.reload({ waitUntil: "networkidle0" }); await sleep(300); t = await text();
  ok(!/Medic 24/.test(t) && /Medic 22/.test(t), "an old saved station list holding Medic 24 loads WITHOUT it");

  // ---- the three places that show a count must agree (headline, top-right pill, Planner day card)
  await page.evaluate((seed, ds) => { Object.entries(seed.data).forEach(([k, v]) => localStorage.setItem(k, JSON.stringify(v))); localStorage.removeItem("hhfd_v3_stations"); }, seed, ds);
  const dd = { onDuty: ["Duck", "Krabs", "Fry", "Flintstone", "Hibbert", "Pickles", "Burns", "Zoidberg", "Simpson"].map(id), assignments: {}, notes: "", floats: [], half: { [id("Simpson")]: "first", [id("Krabs")]: "second" } };
  await page.evaluate((d) => localStorage.setItem("hhfd_v3_today_u2", JSON.stringify(d)), dd);
  await page.reload({ waitUntil: "networkidle0" }); await sleep(400);
  const pill = await page.evaluate(() => { const el = [...document.querySelectorAll("span")].filter((x) => x.offsetParent && /on duty\s*[✓⚠]/.test(x.innerText)).pop(); return el ? el.innerText.trim() : null; });
  ok((await bigCount()) === 8 && /^8 on duty/.test(pill || ""), "headline (8) and top-right pill agree with two half shifts among 9 people: pill=" + JSON.stringify(pill));
  // seed one Planner day (the unit-2 shift date this month) with 6 people, two on half shifts => 5
  const pd = { date: ds, onDuty: ["Duck", "Krabs", "Fry", "Flintstone", "Hibbert", "Pickles"].map(id), assignments: {}, notes: "", floats: [], half: { [id("Krabs")]: "first", [id("Fry")]: "second" } };
  await page.evaluate((pd) => localStorage.setItem("hhfd_v3_planner_u2", JSON.stringify([pd])), pd);
  await page.reload({ waitUntil: "networkidle0" }); await sleep(400);
  await page.evaluate(() => { const b = [...document.querySelectorAll("button")].find((x) => x.offsetParent && /Planner/.test(x.innerText)); b.click(); }); await sleep(500);
  const cards = await page.evaluate(() => [...document.querySelectorAll("span")].filter((x) => x.offsetParent && /^\d+(\.\d)? on duty$/.test(x.innerText.trim())).map((x) => x.innerText.trim()));
  ok(cards.length === 1 && cards[0] === "5 on duty", "Planner day card counts half shifts: 6 people, 2 halves => " + JSON.stringify(cards));
  await page.evaluate(() => { const b = [...document.querySelectorAll("button")].find((x) => x.offsetParent && /Today/.test(x.innerText)); b.click(); }); await sleep(300);
  // ---- screenshots for eyes-on review
  await page.evaluate((seed, ds) => { Object.entries(seed.data).forEach(([k, v]) => localStorage.setItem(k, JSON.stringify(v))); localStorage.removeItem("hhfd_v3_stations"); }, seed, ds);
  const demoDay = { onDuty: [id("Duck"), id("Krabs"), id("Fry"), id("Flintstone"), id("Hibbert"), id("Pickles"), id("Burns"), id("Zoidberg"), id("Simpson")], assignments: { sl_b22: id("Duck"), sl_m22a: id("Krabs"), sl_e22o: id("Flintstone") }, notes: "", floats: [id("Pickles"), id("Hibbert")], half: { [id("Simpson")]: "first", [id("Krabs")]: "second" } };
  await page.evaluate((d) => localStorage.setItem("hhfd_v3_today_u2", JSON.stringify(d)), demoDay);
  await page.reload({ waitUntil: "networkidle0" }); await sleep(400); await page.screenshot({ path: "/tmp/bp-desktop.png" });
  await page.setViewport({ width: 390, height: 1400, isMobile: true, hasTouch: true }); await sleep(400); await page.evaluate(() => document.querySelector("[data-bullpen]").scrollIntoView()); await sleep(200); await page.screenshot({ path: "/tmp/bp-phone.png" });
  ok(errs.length === 0, "no console errors, no unexpected dialogs" + (errs.length ? ": " + errs.slice(0, 3).join(" ; ") : ""));
  await b.close(); console.log(bad ? "FAILURES: " + bad : "ALL BULLPEN UI CHECKS PASSED"); process.exit(bad ? 1 : 0);
})();
