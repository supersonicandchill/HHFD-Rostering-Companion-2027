// Placement hints (picker + roster), roster summary, seat tags (screen, storage, print), Planner short count.
const puppeteer = require("/tmp/claude-0/s/964090565871/scratchpad/audit/node_modules/puppeteer-core");
const fs = require("fs"); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let bad = 0; const ok = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) bad++; };
(async () => {
  const seed = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
  const b = await puppeteer.launch({ executablePath: "/usr/bin/google-chrome", headless: "new", args: ["--no-sandbox"] });
  const page = await b.newPage(); await page.setViewport({ width: 1280, height: 1000 });
  const errs = []; page.on("pageerror", (e) => errs.push(e.message)); page.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });
  await page.goto("http://localhost:4173/", { waitUntil: "networkidle0" });
  const ids = await page.evaluate((seed) => {
    localStorage.clear(); Object.entries(seed.data).forEach(([k, v]) => localStorage.setItem(k, JSON.stringify(v)));
    const d = new Date(); const ds = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    localStorage.setItem("hhfd_active_unit", '"2"'); localStorage.setItem("hhfd_v3_anchor", JSON.stringify({ date: ds, unit: "2" }));
    const r = JSON.parse(localStorage.getItem("hhfd_v3_roster")); const f = (n) => r.find((e) => e.name === n).id;
    const o = { fl: f("Flintstone"), hi: f("Hibbert"), pi: f("Pickles"), ds };
    localStorage.setItem("hhfd_v3_today_u2", JSON.stringify({ onDuty: [o.fl, o.hi, o.pi], assignments: { sl_e22f: o.fl }, notes: "" }));
    return o;
  }, seed);
  await page.reload({ waitUntil: "networkidle0" }); await sleep(400);
  const txt = (sel) => page.evaluate((s) => { const e = document.querySelector(s); return e ? e.innerText.replace(/\s+/g, " ").trim() : null; }, sel);
  const click = (sel) => page.evaluate((s) => { const e = [...document.querySelectorAll(s)].find((x) => x.offsetParent !== null || x.getClientRects().length); if (!e) return false; e.click(); return true; }, sel);
  const clickText = (tag, re) => page.evaluate((tag, re) => { const e = [...document.querySelectorAll(tag)].reverse().find((x) => new RegExp(re).test(x.innerText.trim()) && x.getClientRects().length); if (!e) return false; e.click(); return true; }, tag, re);
  const today = () => page.evaluate(() => JSON.parse(localStorage.getItem("hhfd_v3_today_u2")));
  // roster summary + per-person placement
  ok(/3 on duty · 1 seated · 2 waiting for a seat/.test(await txt("[data-roster-summary]")), "roster summary: 3 on duty · 1 seated · 2 waiting: " + await txt("[data-roster-summary]"));
  ok(/Engine 22 · Firefighter/.test(await txt(`[data-placed-at="${ids.fl}"]`) || ""), "roster row shows where Flintstone sits");
  ok(/waiting for a seat/.test(await txt(`[data-placed-at="${ids.hi}"]`) || ""), "roster row shows Hibbert waiting");
  // picker hints
  ok(await click('[data-seat="sl_l23f"]'), "opened the Ladder 23 Firefighter seat picker"); await sleep(250);
  ok(/Engine 22 · Firefighter/.test(await txt(`[data-picker-place="${ids.fl}"]`) || ""), "picker says where Flintstone already sits: " + await txt(`[data-picker-place="${ids.fl}"]`));
  ok(/waiting/.test(await txt(`[data-picker-place="${ids.hi}"]`) || ""), "picker says Hibbert is waiting");
  ok((await txt("[data-tag-row]")) === null, "no tag row when the seat is empty");
  await clickText("button", "^Cancel$"); await sleep(200);
  // tag a seated person OT
  await click('[data-seat="sl_e22f"]'); await sleep(250);
  ok((await txt("[data-tag-row]")) !== null, "tag row shows for an occupied seat");
  await clickText("button", "^OT$"); await sleep(300);
  ok((await txt('[data-seat-tag="sl_e22f"]')) === "OT", "seat shows an OT badge");
  let d = await today(); ok(d.tags && d.tags.sl_e22f && d.tags.sl_e22f.tag === "ot" && d.tags.sl_e22f.empId === ids.fl, "tag saved with the person and the seat");
  // print shows the tag, escaped
  await page.evaluate(() => { window.__html = ""; window.open = () => ({ document: { write: (h) => { window.__html += h; }, close() {} }, focus() {}, print() {}, addEventListener() {} }); });
  await clickText("button", "Print"); await sleep(500);
  const html = await page.evaluate(() => window.__html);
  ok(/Flintstone[^<]*<span[^>]*>\[OT\]<\/span>/.test(html), "printout shows [OT] after the name");
  // reload keeps it
  await page.reload({ waitUntil: "networkidle0" }); await sleep(400);
  ok((await txt('[data-seat-tag="sl_e22f"]')) === "OT", "tag survives a reload");
  // toggle off by tapping the same pill
  await click('[data-seat="sl_e22f"]'); await sleep(250); await clickText("button", "^OT$"); await sleep(300);
  ok((await txt('[data-seat-tag="sl_e22f"]')) === null && !(await today()).tags, "tapping OT again clears it and removes the tags field");
  // tag again, then replace the person: tag must disappear
  await click('[data-seat="sl_e22f"]'); await sleep(250); await clickText("button", "^Swap$"); await sleep(300);
  ok((await txt('[data-seat-tag="sl_e22f"]')) === "Swap", "Swap tag set");
  await click('[data-seat="sl_e22f"]'); await sleep(250); await clickText("button", "^Pickles"); await sleep(300);
  d = await today(); ok(d.assignments.sl_e22f === ids.pi, "Pickles now in the seat");
  ok((await txt('[data-seat-tag="sl_e22f"]')) === null && !d.tags, "tag is gone from screen and storage after someone else takes the seat");
  // Planner: short count
  const pd = { date: ids.ds, onDuty: [ids.fl, ids.hi, ids.pi], assignments: {}, notes: "", floats: [], half: {} };
  await page.evaluate((pd) => localStorage.setItem("hhfd_v3_planner_u2", JSON.stringify([pd])), pd);
  await page.reload({ waitUntil: "networkidle0" }); await sleep(400);
  await clickText("button", "Planner"); await sleep(500);
  ok(/^13 short$/.test(await txt("[data-short-count]") || ""), "Planner day card says 13 short of 16: " + await txt("[data-short-count]"));
  ok(errs.length === 0, "no console or page errors" + (errs.length ? ": " + errs.slice(0, 3).join(" | ") : ""));
  await b.close(); console.log(bad ? `\n${bad} FAILED` : "\nALL PASSED"); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error("CRASH", e); process.exit(2); });
