// Rotations for 3 stations x 3 units, plus adding a 4th station through the real UI. Demo roster only.
const puppeteer = require("/tmp/claude-0/s/964090565871/scratchpad/audit/node_modules/puppeteer-core");
const fs = require("fs"); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let bad = 0; const ok = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) bad++; };
(async () => {
  const seed = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
  const b = await puppeteer.launch({ executablePath: "/usr/bin/google-chrome", headless: "new", args: ["--no-sandbox"] });
  const page = await b.newPage(); await page.evaluateOnNewDocument(() => { try { localStorage.setItem("hhfd_ui_shift_table","1"); } catch {} });  await page.setViewport({ width: 1280, height: 1000 });
  const errs = []; page.on("pageerror", (e) => errs.push(String(e))); page.on("console", (m) => m.type() === "error" && errs.push(m.text()));
  await page.goto("http://localhost:4173/", { waitUntil: "networkidle0" });
  const today = new Date(); const ds = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  await page.evaluate((seed, ds) => { Object.entries(seed.data).forEach(([k, v]) => localStorage.setItem(k, JSON.stringify(v))); localStorage.setItem("hhfd_active_unit", '"2"'); localStorage.setItem("hhfd_v3_anchor", JSON.stringify({ date: ds, unit: "2" })); }, seed, ds);
  await page.reload({ waitUntil: "networkidle0" });
  const clickBtn = (re) => page.evaluate((src) => { const el = [...document.querySelectorAll("button")].find((x) => x.offsetParent && new RegExp(src, "i").test(x.innerText.trim())); if (el) el.click(); return !!el; }, re);
  const opts = () => page.evaluate(() => [...document.querySelectorAll('select[aria-label="Station"] option')].map((o) => o.textContent));
  await clickBtn("Rotations"); await sleep(300);
  const o1 = await opts(); ok(o1.length === 3, "three stations listed out of the box: " + o1.join(" | "));
  ok(await page.evaluate(() => [...document.querySelectorAll("button[aria-pressed]")].filter((x) => x.offsetParent && /Unit [123]/.test(x.innerText)).length === 3), "three unit buttons");
  // the Add link jumps to Apparatus
  ok(await page.evaluate(() => !!document.querySelector("[data-add-station]")), "+ Add a station link is on the Rotations tab");
  await page.evaluate(() => document.querySelector("[data-add-station]").click()); await sleep(300);
  ok(await page.evaluate(() => [...document.querySelectorAll("button")].some((x) => x.offsetParent && /\+ Add Station/.test(x.innerText))), "link opens the Apparatus tab");
  // create Station 31 with Engine 31 (2 seats) through the real forms
  await clickBtn("\\+ Add Station"); await sleep(250);
  await page.type('input[placeholder="Station XX"]', "Station 31"); await page.type('input[placeholder="22"]', "31");
  await clickBtn("^Save$"); await sleep(300);
  const hint0 = await page.evaluate(() => document.body.innerText.includes("Station 31"));
  ok(hint0, "Station 31 saved on the Apparatus tab");
  // Add apparatus inside Station 31 (its card is the last one)
  await page.evaluate(() => { const btns = [...document.querySelectorAll("button")].filter((x) => x.offsetParent && /\+ Add Apparatus/.test(x.innerText)); btns[btns.length - 1].click(); }); await sleep(250);
  await page.type('input[placeholder="Engine 22"]', "Engine 31");
  await clickBtn("\\+ Add Position"); await sleep(150); await clickBtn("\\+ Add Position"); await sleep(150);
  const pos = await page.$$('input[placeholder="Position label"]'); await pos[0].type("Officer"); await pos[1].type("Driver");
  await clickBtn("^Save$"); await sleep(300);
  await clickBtn("Rotations"); await sleep(300);
  const o2 = await opts(); ok(o2.length === 4 && o2.includes("Station 31"), "new station now in the Rotations station list: " + o2.join(" | "));
  // enter something for each of the 3 units on Station 31 and on Station 25
  const emps = seed.data.hhfd_v3_roster; const pickCell = (unitText, station, who) => page.evaluate(async (unitText, station, who) => {
    const unitBtn = [...document.querySelectorAll("button[aria-pressed]")].find((x) => x.offsetParent && x.innerText.includes(unitText)); unitBtn.click(); await new Promise((r) => setTimeout(r, 150));
    const sel = document.querySelector('select[aria-label="Station"]'); const opt = [...sel.options].find((o) => o.textContent === station);
    const set = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set; set.call(sel, opt.value); sel.dispatchEvent(new Event("change", { bubbles: true })); await new Promise((r) => setTimeout(r, 150));
    const cell = [...document.querySelectorAll("select[data-cell]")].find((c) => c.offsetParent); const o = [...cell.options].find((x) => x.textContent.includes(who));
    set.call(cell, o.value); cell.dispatchEvent(new Event("change", { bubbles: true })); await new Promise((r) => setTimeout(r, 150)); return cell.dataset.cell;
  }, unitText, station, who);
  const picks = [["Unit 1", "Station 31", "Simpson"], ["Unit 2", "Station 31", "Burns"], ["Unit 3", "Station 31", "Flanders"], ["Unit 1", "Station 25", "Simpson"], ["Unit 2", "Station 25", "Burns"], ["Unit 3", "Station 25", "Flanders"]];
  const cells = []; for (const p of picks) cells.push(await pickCell(...p));
  const doc = await page.evaluate(() => JSON.parse(localStorage.getItem("hhfd_v3_rotations")));
  const st = Object.keys(doc.byStation); const stations = await page.evaluate(() => JSON.parse(localStorage.getItem("hhfd_v3_stations")));
  const id31 = stations.find((s) => s.label === "Station 31").id;
  ok(st.includes(id31) && st.includes("s25"), "rotation doc holds both Station 31 and Station 25: " + st.join(","));
  const countFor = (id) => Object.values(doc.byStation[id] || {}).reduce((n, d) => n + Object.keys(d).length, 0), dates = (id) => Object.keys(doc.byStation[id] || {}).length;
  ok(dates(id31) === 3 && dates("s25") === 3, "three different shift dates each (one per unit): 31=" + dates(id31) + " 25=" + dates("s25"));
  ok(countFor(id31) === 3 && countFor("s25") === 3, "one entry per unit per station, no cross-station bleed");
  ok(!st.includes("s22"), "Station 22 untouched");
  ok(errs.length === 0, "no console errors" + (errs.length ? ": " + errs.join(" ; ") : ""));
  await b.close(); console.log(bad ? "FAILURES: " + bad : "ALL STATION CHECKS PASSED"); process.exit(bad ? 1 : 0);
})();
