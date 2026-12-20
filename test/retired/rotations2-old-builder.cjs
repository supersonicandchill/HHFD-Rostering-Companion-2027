// Tests the scheduler-style Rotations tab. Uses the FICTIONAL demo roster only.
const puppeteer = require("/tmp/claude-0/s/964090565871/scratchpad/audit/node_modules/puppeteer-core");
const fs = require("fs"); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const check = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: "/usr/bin/google-chrome", headless: "new", args: ["--no-sandbox"] });
  const page = await b.newPage(); const errs = []; const reqs = [];
  page.on("pageerror", (e) => errs.push(e.message)); page.on("console", (m) => m.type() === "error" && errs.push(m.text()));
  page.on("request", (r) => { if (!r.url().startsWith("http://localhost") && !r.url().startsWith("data:") && !r.url().startsWith("blob:")) reqs.push(r.url()); });
  await page.setViewport({ width: 1200, height: 1000 });
  await page.goto("http://localhost:4173/", { waitUntil: "networkidle0" });
  const seed = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
  const t = new Date(); const ds = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`;
  const old = [{ id: "old1", name: "Old style", color: "#D4860B", stationId: "", unitId: "", shiftDays: 3, anchorDate: ds, crew: [{ id: "c1", label: "X", empId: null }] }];
  await page.evaluate((seed, ds, old) => { Object.entries(seed.data).forEach(([k, v]) => localStorage.setItem(k, JSON.stringify(v))); localStorage.setItem("hhfd_active_unit", JSON.stringify("2")); localStorage.setItem("hhfd_v3_anchor", JSON.stringify({ date: ds, unit: "2" })); localStorage.setItem("hhfd_v3_rotations", JSON.stringify(old)); }, seed, ds, old);
  await page.reload({ waitUntil: "networkidle0" });
  const click = (re, sel = "button") => page.evaluate((src, sel) => { const r = new RegExp(src, "i"); const el = [...document.querySelectorAll(sel)].find((x) => x.offsetParent && r.test(x.innerText)); if (el) el.click(); return !!el; }, re, sel);
  const txt = () => page.evaluate(() => document.body.innerText);
  check(await click("Rotations"), "Rotations tab opens"); await sleep(300);
  check(await page.evaluate(() => !!localStorage.getItem("hhfd_v3_rotations_legacy")), "old-style rotation was kept in a legacy key, not deleted");
  check(/No rotations yet/.test(await txt()), "old-style rotation not shown; empty state shown");
  await click("Create first rotation"); await sleep(300);
  const nameBox = await page.$('input[placeholder*="Engine 22"]'); await nameBox.focus(); await nameBox.type("Engine 22 A");
  // add seats from apparatus
  await page.select("select", "u_e22"); await click("^Add seats$"); await sleep(200);
  let t1 = await txt();
  check(/Engine 22 · Officer\/FFIC/.test(t1) && /Engine 22 · Operator/.test(t1) && /Engine 22 · Firefighter/.test(t1), "3 seats added from Engine 22 apparatus");
  check(/3 seats · 0 crew/.test(t1) && /add 3 more crew/.test(t1), "status: need 3 crew");
  check(!(await page.evaluate(() => [...document.querySelectorAll("table")].some((x) => x.offsetParent))), "no table until crew = seats");
  // real DragEvent drag: roster -> crew zone
  const dragZone = (name) => page.evaluate((name) => { const dt = new DataTransfer(); const f = (el, ty) => el.dispatchEvent(new DragEvent(ty, { bubbles: true, cancelable: true, dataTransfer: dt }));
    const p = [...document.querySelectorAll('[draggable="true"]')].filter((e) => e.offsetParent).find((e) => e.innerText.trim().startsWith(name));
    const z = [...document.querySelectorAll("div")].find((d) => /^Drop a roster name here to add to the crew/.test(d.innerText.trim()) && d.style.border.includes("dashed"));
    if (!p || !z) return "missing"; f(p, "dragstart"); f(z, "dragenter"); f(z, "dragover"); f(z, "drop"); f(p, "dragend"); return "ok"; }, name);
  for (const n of ["Simpson", "Flanders", "Burns"]) { check((await dragZone(n)) === "ok", "drag " + n + " into crew"); await sleep(150); }
  t1 = await txt(); check(/3 seats · 3 crew ✓ ready/.test(t1), "status: ready");
  // read the table
  const grid = () => page.evaluate(() => { const tb = [...document.querySelectorAll("table")].find((x) => x.offsetParent); return tb ? [...tb.querySelectorAll("tbody tr")].map((r) => [...r.children].map((c) => c.innerText.replace(/\s*⚠/, "").trim())) : null; });
  let g = await grid();
  check(g && g.length === 12, "12 rows (default cycle)");
  // Latin square: rows 1..3: crew[j], then shifted by one each row (matches original scheduler: idx=(j-d) mod M)
  const exp = (d, j, crew) => crew[(((j - d) % 3) + 3) % 3];
  const crew = ["Simpson", "Flanders", "Burns"];
  let okLS = true; for (let d = 0; d < 12; d++) for (let j = 0; j < 3; j++) if (g[d][3 + j] !== exp(d, j, crew)) okLS = false;
  check(okLS, "every cell matches the rotation formula for all 12 rows");
  check(g.every((r) => new Set(r.slice(3, 6)).size === 3), "no person repeats within a row");
  check(!g.some((r) => r.some((c) => /undefined|^—$/.test(c))), "no 'undefined' or blank cells");
  const lacks = await page.evaluate(() => [...document.querySelectorAll("td")].filter((c) => /⚠/.test(c.innerText)).length);
  check(lacks > 0, "cert warnings (⚠) appear for seats the person lacks the cert for: " + lacks);
  // roster says Simpson is FF/PM with no officer cert → row1 Officer seat should be flagged
  // Simpson is a secondary FFIC in the demo roster, so Officer seat is NOT flagged for Simpson but IS for Burns (no officer cert)
  const rows1 = await page.evaluate(() => [...document.querySelectorAll("tbody tr")].filter((x) => x.offsetParent).map((r) => [...r.children].slice(3, 6).map((c) => c.innerText)));
  check(!/⚠/.test(rows1[0][0]) && rows1.some((r) => /Burns/.test(r[0]) && /⚠/.test(r[0])), "Officer seat: no flag for Simpson (secondary FFIC), flag for Burns (no officer cert)");
  check(!rows1.some((r) => /Flanders/.test(r[0]) && /⚠/.test(r[0])), "no flag for Flanders (LT, officer cert) in the Officer seat");
  // reorder crew with arrow: move Burns up
  await page.evaluate(() => { const row = [...document.querySelectorAll("div")].find((d) => d.children.length >= 6 && /Burns/.test(d.innerText) && d.querySelector('[aria-label="Move up"]') && d.innerText.length < 60); row.querySelector('[aria-label="Move up"]').click(); });
  await sleep(200); g = await grid(); check(g[0].slice(3, 6).join("|") === "Simpson|Burns|Flanders", "crew reorder changes row 1: " + g[0].slice(3, 6).join("|"));
  // reorder positions with ▶
  await page.evaluate(() => document.querySelector('[aria-label="Move right"]').click()); await sleep(200);
  g = await grid(); check(/Operator/.test(await page.evaluate(() => [...document.querySelectorAll("th")].filter((x) => x.offsetParent).map((x) => x.innerText).join("|").split("|")[3])), "seat reorder moves the column");
  // change cycle + step
  const nums = async () => (await page.$$('input[type="number"]')).filter(Boolean); const vis = async (min, max) => { for (const h of await nums()) { const ok = await h.evaluate((e, a, b) => !!e.offsetParent && e.min === a && e.max === b, min, max); if (ok) return h; } };
  const setNum = async (h, v) => { await h.focus(); await page.keyboard.down("Control"); await page.keyboard.press("a"); await page.keyboard.up("Control"); await page.keyboard.type(v); };
  await setNum(await vis("1", "60"), "5"); await sleep(200);
  g = await grid(); check(g.length === 5, "cycle length 5 gives 5 rows");
  await setNum(await vis("1", "30"), "3"); await sleep(200);
  g = await grid(); check(/U2/.test(g[0][2]) && g.every((r) => r[2] === "U2"), "3 days between rows keeps the same unit every row: " + g.map((r) => r[2]).join(","));
  // add a 4th seat -> crew mismatch -> table hidden
  await page.type('input[placeholder*="custom seat"]', "Rookie"); await click("^\\+ Add$"); await sleep(200);
  check(/4 seats · 3 crew/.test(await txt()) && (await grid()) === null, "adding a 4th seat hides the table until crew = 4");
  await page.evaluate(() => { const b = [...document.querySelectorAll('[aria-label="Remove Rookie"]')][0]; b.click(); }); await sleep(200);
  // PERSISTENCE: reload and everything is still there
  await page.reload({ waitUntil: "networkidle0" }); await click("Rotations"); await sleep(300);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("hhfd_v3_rotations")));
    check(saved.length === 1 && saved[0].name === "Engine 22 A" && saved[0].positions.length === 3 && saved[0].crew.length === 3 && String(saved[0].cycleDays) === "5" && String(saved[0].stepDays) === "3", "all edits persisted in hhfd_v3_rotations after reload");
  g = await grid(); check(g && g.length === 5, "table rebuilt from saved data after reload");
  // Copy table + CSV
  await page.evaluate(() => { window.__copied = null; navigator.clipboard.writeText = (t) => { window.__copied = t; return Promise.resolve(); }; });
  await click("^Copy Table$"); await sleep(300);
  const copied = await page.evaluate(() => window.__copied);
  check(copied && copied.split("\n").length === 6 && copied.split("\n")[0].startsWith("Day\tDate\tUnit\t"), "Copy Table puts a tab-separated 6-line table on the clipboard");
  await page.evaluate(() => { window.__csv = null; const o = URL.createObjectURL; URL.createObjectURL = (bl) => { bl.text().then((x) => (window.__csv = x)); return o.call(URL, bl); }; });
  await click("^Export CSV$"); await sleep(500);
  const csv = await page.evaluate(() => window.__csv); check(csv && csv.split("\r\n").length === 6 && csv.startsWith("Day,Date,Unit,"), "Export CSV builds 6 lines");
  // Load onto board (manual)
  await click("Put this row|→ Board"); await sleep(200);
  check(await click("^Load onto board$"), "confirm dialog opens"); await sleep(300);
  const board = await page.evaluate((ds) => JSON.parse(localStorage.getItem("hhfd_v3_today_u2")), ds);
  const assigned = Object.values(board.assignments || {}).filter(Boolean);
  check(assigned.length >= 1 && board.onDuty.length >= assigned.length, "→ Board assigned " + assigned.length + " seat(s) and marked them on duty");
  const rosterIds = await page.evaluate(() => JSON.parse(localStorage.getItem("hhfd_v3_roster")).filter((e) => ["Simpson", "Flanders", "Burns"].includes(e.name)).map((e) => e.id));
  check(assigned.every((id) => rosterIds.includes(id)), "assigned ids are the dragged people");
  await click("Today"); await sleep(400); check(/Simpson|Flanders|Burns/.test(await txt()), "board on Today shows them");
  // Print
  await click("Rotations"); await sleep(300); await click("Print"); await sleep(1200);
  const pp = (await b.pages()).pop(); const html = await pp.content();
  check(/Engine 22 A/.test(html) && /<table>/.test(html) && !/fonts\.googleapis/.test(html), "print window has the rotation table, no Google Fonts");
  await pp.close();
  // injection
  await click("Rotations"); await page.evaluate(() => { const r = JSON.parse(localStorage.getItem("hhfd_v3_rotations")); r[0].name = '<img src=x onerror=window.__x=1>'; r[0].crew[0].label = "<b>z</b>"; r[0].crew[0].empId = null; localStorage.setItem("hhfd_v3_rotations", JSON.stringify(r)); });
  await page.reload({ waitUntil: "networkidle0" }); await click("Rotations"); await sleep(300); await click("Print"); await sleep(1200);
  const p2 = (await b.pages()).pop(); const h2 = await p2.content();
  check(!(await p2.evaluate(() => window.__x)) && !/<img src=x/.test(h2) && !/<b>z<\/b>/.test(h2), "print escapes HTML"); await p2.close();
  // delete with confirm
  await click("Rotations"); await click("Delete rotation"); await sleep(200); check(/Delete rotation/.test(await txt()) && await click("^Delete$"), "delete asks first, then deletes"); await sleep(300);
  check(/No rotations yet/.test(await txt()), "empty state after delete");
  // phone width
  await page.setViewport({ width: 390, height: 800 }); await sleep(300);
  check(await page.evaluate(() => document.documentElement.scrollWidth <= 392), "phone width: no page-level horizontal scroll");
  check(reqs.length === 0, "no outside network requests: " + reqs.join(","));
  check(errs.length === 0, "no console errors " + errs.join(" | "));
  await b.close(); console.log(fails ? "FAILURES: " + fails : "ALL ROTATION CHECKS PASSED"); process.exit(fails ? 1 : 0);
})();
