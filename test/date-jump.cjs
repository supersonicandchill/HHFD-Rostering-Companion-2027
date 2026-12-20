// Today tab: tap the date, pick any date, step with the arrows, fill from rotation on that date, come back. Demo roster only.
// Run: node test/date-jump.cjs test/demo-roster.json   (app served on :4173)
const puppeteer = require("/tmp/claude-0/s/964090565871/scratchpad/audit/node_modules/puppeteer-core");
const fs = require("fs"); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let bad = 0; const ok = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) bad++; };
const fmt = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const plus = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return fmt(d); };
(async () => {
  const seed = JSON.parse(fs.readFileSync(process.argv[2], "utf8")); const R = seed.data.hhfd_v3_roster; const id = (n) => R.find((e) => e.name === n).id;
  const D0 = plus(0), D3 = plus(3), DM3 = plus(-3);
  const b = await puppeteer.launch({ executablePath: "/usr/bin/google-chrome", headless: "new", args: ["--no-sandbox"] });
  const page = await b.newPage(); await page.setViewport({ width: 1280, height: 1100 });
  const errs = []; page.on("pageerror", (e) => errs.push(String(e))); page.on("console", (m) => m.type() === "error" && errs.push(m.text())); page.on("dialog", (d) => { errs.push("DIALOG " + d.message()); d.dismiss(); });
  await page.goto("http://localhost:4173/", { waitUntil: "networkidle0" });
  await page.evaluate((seed, D0, D3, f, k) => {
    Object.entries(seed.data).forEach(([a, v]) => localStorage.setItem(a, JSON.stringify(v)));
    localStorage.setItem("hhfd_active_unit", '"2"'); localStorage.setItem("hhfd_v3_anchor", JSON.stringify({ date: D0, unit: "2" }));
    localStorage.setItem("hhfd_v3_today_u2", JSON.stringify({ onDuty: [f], assignments: { sl_b22: f }, notes: "TODAY-NOTE" }));
    localStorage.removeItem("hhfd_v3_planner_u2");
    localStorage.setItem("hhfd_v3_rotations", JSON.stringify({ v: 2, byStation: { s22: { [D3]: { sl_e22o: k } } } }));
  }, seed, D0, D3, id("Duck"), id("Flintstone"));
  await page.reload({ waitUntil: "networkidle0" }); await sleep(300);
  const ls = (k) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || "null"), k);
  const text = () => page.evaluate(() => document.body.innerText);
  const clickSel = (s) => page.evaluate((s) => { const el = [...document.querySelectorAll(s)].find((x) => x.offsetParent); if (el) el.click(); return !!el; }, s);
  const clickText = (re) => page.evaluate((src) => { const el = [...document.querySelectorAll("button")].find((x) => x.offsetParent && new RegExp(src, "i").test(x.innerText)); if (el) el.click(); return !!el; }, re);
  const setDate = (v) => page.evaluate((v) => { const i = document.querySelector("[data-date-input]"); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set; set.call(i, v); i.dispatchEvent(new Event("input", { bubbles: true })); i.dispatchEvent(new Event("change", { bubbles: true })); }, v);
  const big = () => page.evaluate(() => { const el = [...document.querySelectorAll("span")].filter((x) => x.offsetParent).find((x) => /^\d+(\.\d)?$/.test(x.innerText.trim()) && getComputedStyle(x).fontSize === "42px"); return el ? parseFloat(el.innerText) : null; });
  const pill = () => page.evaluate(() => (document.querySelector("[data-date-pick]").parentElement.innerText.match(/(\d+(\.\d)?) on duty/) || [])[1]);

  // the date is a real tap target
  const hit = await page.evaluate(() => { const l = document.querySelector("[data-date-pick]"); const r = l.getBoundingClientRect(); const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { tag: e && e.tagName, type: e && e.type, w: r.width, h: r.height }; });
  ok(hit.tag === "INPUT" && hit.type === "date" && hit.w > 150 && hit.h >= 40, "tapping the date lands on a date picker: " + JSON.stringify(hit));
  ok(!(await page.$("[data-date-away]")), "starts on today with no 'not today' banner");
  ok((await big()) === 1 && /TODAY-NOTE/.test(await page.evaluate(() => [...document.querySelectorAll("textarea")].map((t) => t.value).join("|"))), "today's board shows today's data (1 on duty, today's note)");

  // step with the arrows
  await clickSel("[data-date-next]"); await sleep(200);
  ok(!!(await page.$("[data-date-away]")) && (await big()) === 0, "next arrow: banner shows, board is a blank planning day (0)");
  await clickSel("[data-date-prev]"); await sleep(200);
  ok(!(await page.$("[data-date-away]")) && (await big()) === 1, "previous arrow brings back today's real board");

  // pick a date (three days ahead: same unit works it) and fill from the rotation
  await setDate(D3); await sleep(250);
  ok(!!(await page.$("[data-date-away]")) && (await text()).includes("Back to today"), "picking a future date shows the 'not today' banner and Back to today");
  ok(/1 seat entered for this date/.test(await text()), "Fill button sees the rotation seats for THAT date");
  await page.evaluate(() => document.querySelector("[data-fill-rotation]").click()); await sleep(300);
  if (/Filled from rotation/.test(await text())) await clickText("^OK$");
  let pl = await ls("hhfd_v3_planner_u2"); const day3 = (pl || []).find((d) => d.date === D3);
  ok(day3 && day3.assignments.sl_e22o === id("Flintstone") && day3.onDuty.includes(id("Flintstone")), "filling there saved Flintstone into the planner day for " + D3);
  const t = await ls("hhfd_v3_today_u2");
  ok(t.notes === "TODAY-NOTE" && t.assignments.sl_b22 === id("Duck") && !t.assignments.sl_e22o, "today's real board was NOT touched");
  ok((await big()) === 1, "the screen shows that day's count (1)");

  // a person added on that date stays on that date only
  await setDate(DM3); await sleep(250);
  ok((await big()) === 0 && !!(await page.$("[data-date-away]")), "a past date opens its own blank day");
  await setDate(D3); await sleep(250);
  ok((await big()) === 1, "going back to " + D3 + " shows what was saved");

  // the Planner tab shows the same saved day
  await clickText("Planner"); await sleep(300);
  pl = await ls("hhfd_v3_planner_u2");
  ok(!!(pl || []).find((d) => d.date === D3 && d.assignments.sl_e22o), "same saved day is what the Planner tab reads");
  await clickText("Today"); await sleep(250);
  ok(await clickText("Back to today"), "Back to today works"); await sleep(250);
  ok(!(await page.$("[data-date-away]")) && (await big()) === 1 && /TODAY-NOTE/.test(await page.evaluate(() => [...document.querySelectorAll("textarea")].map((t) => t.value).join("|"))), "back on today: real board, banner gone");

  // junk input is ignored
  await setDate(""); await sleep(150);
  ok(!(await page.$("[data-date-away]")), "clearing the picker does nothing odd");
  ok(errs.length === 0, "no console errors or dialogs" + (errs.length ? ": " + errs.join(" || ") : ""));
  await b.close(); console.log(bad ? `\n${bad} FAILED` : "\nALL PASSED"); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error("CRASH", e); process.exit(2); });
