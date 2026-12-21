// Rotating crew grid: build from shift 1, check later shifts step down, fixed seats untouched.
const puppeteer = require("/tmp/claude-0/s/964090565871/scratchpad/audit/node_modules/puppeteer-core");
const fs = require("fs");
(async () => {
  const demo = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
  const b = await puppeteer.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
  const p = await b.newPage(); await p.setViewport({ width: 1200, height: 1400 });
  const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  let fail = 0; const ck = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) fail++; };
  await p.goto("http://localhost:4173/", { waitUntil: "networkidle0" });
  await p.evaluate((seed) => { localStorage.clear(); Object.entries(seed.data).forEach(([k, v]) => localStorage.setItem(k, JSON.stringify(v))); localStorage.setItem("hhfd_active_unit", '"2"'); const d=new Date(); const ds=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`; localStorage.setItem("hhfd_v3_anchor", JSON.stringify({ date: ds, unit: "2" })); }, demo);
  await p.reload({ waitUntil: "networkidle0" }); await new Promise((r) => setTimeout(r, 300));
  await p.evaluate(() => { const el = [...document.querySelectorAll("nav.hdr-nav button")].find((x) => /Rotations/.test(x.innerText)); el.click(); });
  await new Promise((r) => setTimeout(r, 400));
  ck(await p.$("[data-grid-panel]") !== null, "grid panel present");
  const flag = await p.$eval("[data-grid-flag]", (e) => e.textContent);
  ck(/exactly as the seat is named on the Today view/.test(flag), "wording reminder flag shown");
  for (let i = 0; i < 3; i++) await p.click("[data-grid-add]");
  const rows = await p.$$("[data-grid-row]"); ck(rows.length === 3, "3 positions added");
  for (let i = 0; i < 8; i++) await p.click("[data-grid-add]").catch(() => {});
  ck((await p.$$("[data-grid-row]")).length === 7, "capped at 7 positions");
  for (let i = 6; i >= 3; i--) await p.evaluate((i) => document.querySelectorAll("[data-grid-row]")[i].querySelector("button").click(), i);
  const info = await p.evaluate(() => {
    const r = document.querySelectorAll("[data-grid-row]")[0];
    const seatOpts = [...r.querySelector("[data-grid-seat]").options].map((o) => [o.value, o.textContent]).filter((o) => o[0]);
    const pOpts = [...r.querySelector("[data-grid-person]").options].map((o) => [o.value, o.textContent]).filter((o) => o[0]);
    return { seatOpts, pOpts };
  });
  const setSel = (i, sel, val) => p.evaluate((i, sel, val) => { const e = document.querySelectorAll("[data-grid-row]")[i].querySelector(sel); const set = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set; set.call(e, val); e.dispatchEvent(new Event("change", { bubbles: true })); }, i, sel, val);
  for (let i = 0; i < 3; i++) { await setSel(i, "[data-grid-seat]", info.seatOpts[i][0]); await setSel(i, "[data-grid-person]", info.pOpts[i][0]); }
  const lab0 = await p.$eval("[data-grid-row] [data-grid-label]", (e) => e.value);
  ck(lab0.length > 0, "picking a seat fills the position name: " + lab0);
  await p.click("[data-grid-build]"); await new Promise((r) => setTimeout(r, 500));
  const rot = await p.evaluate(() => JSON.parse(localStorage.getItem("hhfd_v3_rotations")));
  const st = Object.keys(rot.byStation)[0];
  const dates = Object.keys(rot.byStation[st]).sort();
  ck(dates.length === 26, "26 shifts built, got " + dates.length);
  const S = info.seatOpts.slice(0, 3).map((o) => o[0]), P = info.pOpts.slice(0, 3).map((o) => o[0]);
  const at = (k, i) => rot.byStation[st][dates[k]][S[i]];
  ck(at(0, 0) === P[0] && at(0, 1) === P[1] && at(0, 2) === P[2], "shift 1 as typed");
  ck(at(1, 0) === P[2] && at(1, 1) === P[0] && at(1, 2) === P[1], "shift 2 stepped down");
  ck(at(3, 0) === P[0], "wraps back on shift 4");
  ck(new Date(dates[1]) - new Date(dates[0]) === 3 * 86400000, "shifts are every 3rd day");
  await p.reload({ waitUntil: "networkidle0" }); await p.evaluate(() => { [...document.querySelectorAll("nav.hdr-nav button")].find((x) => /Rotations/.test(x.innerText)).click(); }); await new Promise((r) => setTimeout(r, 300));
  ck((await p.$$("[data-grid-row]")).length === 3, "positions remembered after reload");
  ck(errs.length === 0, "no page errors " + errs.join("|"));
  await b.close(); console.log(fail ? "GRID FAILURES " + fail : "ALL GRID CHECKS PASSED"); process.exit(fail ? 1 : 0);
})();
