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
  ck(await p.$("[data-grid-flag]") === null && await p.$("[data-grid-label]") === null, "no free-text position name box");
  // help button
  ck(/How to use this page/.test(await p.$eval("[data-rot-help]", (e) => e.textContent)), "prominent ? How to use this page button");
  ck(await p.$("[data-rot-help-body]") === null, "help closed at first");
  await p.click("[data-rot-help]"); await new Promise((r) => setTimeout(r, 100));
  const hb = await p.$eval("[data-rot-help-body]", (e) => e.textContent);
  ck(/Build rotation/.test(hb) && /shift 1/.test(hb), "help card shows the steps");
  await p.click("[data-rot-help]");
  ck(await p.$("[data-grid-why]") !== null, "says why Build is disabled");
  // seat editor folded away
  ck(await p.$("[data-rig-row]") === null, "rig/seat editor folded away until opened");
  // quick add a whole rig
  const rigs = await p.$eval("[data-grid-quick]", (e) => [...e.options].filter((o) => o.value).map((o) => [o.value, o.textContent]));
  const eng = rigs.find((r) => /Engine 22/.test(r[1])) || rigs[0];
  const selectVal = (sel, val, idx) => p.evaluate((sel, val, idx) => { const e = document.querySelectorAll(sel)[idx || 0]; Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set.call(e, val); e.dispatchEvent(new Event("change", { bubbles: true })); }, sel, val, idx);
  await selectVal("[data-grid-quick]", eng[0]);
  const nQuick = (await p.$$("[data-grid-row]")).length;
  ck(nQuick >= 2, "Add seats from a rig added " + nQuick + " positions (" + eng[1] + ")");
  // top up to 3 positions with + Add a position
  while ((await p.$$("[data-grid-row]")).length < 3) await p.click("[data-grid-add]");
  // seat list in the dropdown = exactly the Today-view header text
  const seatOpts = await p.$eval("[data-grid-seat]", (e) => [...e.options].filter((o) => o.value).map((o) => [o.value, o.textContent, o.disabled]));
  ck(await p.$eval("[data-grid-seat]", (e) => e.querySelectorAll("optgroup").length > 1), "position list is grouped by rig");
  ck(new Set(seatOpts.map((o) => o[1])).size === seatOpts.length, "every position name in the list is unique");
  ck(seatOpts.length > 3 && seatOpts.every((o) => / · /.test(o[1]) || /^Float [AB]$/.test(o[1])), "position dropdown lists seats as 'Rig · Seat'");
  const lastSeatOpts = await p.evaluate(() => { const rows = document.querySelectorAll("[data-grid-row]"); const last = rows[rows.length - 1].querySelector("[data-grid-seat]"); return [...last.options].filter((o) => o.value).map((o) => [o.value, o.disabled]); });
  const usedNow = await p.evaluate(() => [...document.querySelectorAll("[data-grid-row] [data-grid-seat]")].map((e) => e.value).filter(Boolean));
  ck(usedNow.slice(0, -1).every((u) => lastSeatOpts.find((o) => o[0] === u)?.[1] === true), "seats used by the other rows are disabled in this row");
  // cap at 7
  for (let i = 0; i < 8; i++) await p.click("[data-grid-add]").catch(() => {});
  ck((await p.$$("[data-grid-row]")).length <= 7, "capped at 7 positions");
  // reset to 3 rows
  while ((await p.$$("[data-grid-row]")).length > 3) await p.evaluate(() => { const r = document.querySelectorAll("[data-grid-row]"); r[r.length - 1].querySelector("button").click(); });
  const info = await p.evaluate(() => {
    const r = document.querySelectorAll("[data-grid-row]")[0];
    return { pOpts: [...r.querySelector("[data-grid-person]").options].map((o) => [o.value, o.textContent]).filter((o) => o[0]) };
  });
  const setSel = (i, sel, val) => p.evaluate((i, sel, val) => { const e = document.querySelectorAll("[data-grid-row]")[i].querySelector(sel); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set.call(e, val); e.dispatchEvent(new Event("change", { bubbles: true })); }, i, sel, val);
  const S = await p.evaluate(() => [...document.querySelectorAll("[data-grid-row] [data-grid-seat]")].map((e) => e.value));
  // fill any empty seat rows
  const allSeats = seatOpts.map((o) => o[0]);
  for (let i = 0; i < 3; i++) if (!S[i]) { const free = allSeats.find((x) => !S.includes(x)); S[i] = free; await setSel(i, "[data-grid-seat]", free); }
  const P = info.pOpts.slice(0, 3).map((o) => o[0]);
  for (let i = 0; i < 3; i++) await setSel(i, "[data-grid-person]", P[i]);
  ck(await p.$("[data-grid-why]") === null, "reason text gone once Build is possible");
  // live preview
  const pv = await p.$eval("[data-grid-preview]", (e) => e.innerText);
  const nPv = (await p.$$("[data-grid-preview] tbody tr")).length;
  ck(/preview/i.test(pv) && nPv === 3, "preview shows the 3 positions");
  const pvCell = (r, c) => p.evaluate((r, c) => document.querySelectorAll("[data-grid-preview] tbody tr")[r].querySelectorAll("td")[c].innerText, r, c);
  const nm = (id) => p.evaluate((id) => { const o = [...document.querySelector("[data-grid-person]").options].find((x) => x.value === id); return o.textContent; }, id);
  ck((await pvCell(0, 1)) === (await nm(P[0])) && (await pvCell(0, 2)) === (await nm(P[2])), "preview: shift 1 as typed, shift 2 stepped down");
  await p.click("[data-grid-build]"); await new Promise((r) => setTimeout(r, 500));
  const rot = await p.evaluate(() => JSON.parse(localStorage.getItem("hhfd_v3_rotations")));
  const st = Object.keys(rot.byStation)[0];
  const dates = Object.keys(rot.byStation[st]).sort();
  ck(dates.length === 26, "26 shifts built, got " + dates.length);
  const at = (k, i) => rot.byStation[st][dates[k]][S[i]];
  ck(at(0, 0) === P[0] && at(0, 1) === P[1] && at(0, 2) === P[2], "shift 1 as typed");
  ck(at(1, 0) === P[2] && at(1, 1) === P[0] && at(1, 2) === P[1], "shift 2 stepped down");
  ck(at(3, 0) === P[0], "wraps back on shift 4");
  ck(new Date(dates[1]) - new Date(dates[0]) === 3 * 86400000, "shifts are every 3rd day");
  // station switch must not show the other station's positions
  const stationOpts = await p.$eval('select[aria-label="Station"]', (e) => [...e.options].map((o) => o.value));
  await selectVal('select[aria-label="Station"]', stationOpts[1]); await new Promise((r) => setTimeout(r, 200));
  ck((await p.$$("[data-grid-row]")).length === 0, "switching station does not carry the other station's positions");
  await selectVal('select[aria-label="Station"]', stationOpts[0]); await new Promise((r) => setTimeout(r, 200));
  ck((await p.$$("[data-grid-row]")).length === 3, "switching back restores this station's positions");
  ck(await p.$("[data-seat-toggle]") === null && await p.$("[data-rig-row]") === null, "no rig editor on the Rotations page");
  ck(await p.$("select[data-cell]") === null, "the big date-by-seat table is hidden by default");
  ck(await p.$$eval("[data-grid-seat] option", (o) => ["Float A","Float B"].every((n) => o.some((x) => x.textContent === n))), "Float A and Float B are selectable positions");
  await p.reload({ waitUntil: "networkidle0" }); await p.evaluate(() => { [...document.querySelectorAll("nav.hdr-nav button")].find((x) => /Rotations/.test(x.innerText)).click(); }); await new Promise((r) => setTimeout(r, 300));
  ck((await p.$$("[data-grid-row]")).length === 3, "positions remembered after reload");
  ck(errs.length === 0, "no page errors " + errs.join("|"));
  await b.close(); console.log(fail ? "GRID FAILURES " + fail : "ALL GRID CHECKS PASSED"); process.exit(fail ? 1 : 0);
})();
