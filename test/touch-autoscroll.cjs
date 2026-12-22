// Phone-size finger drag: a name from the roster (far down the page) is dragged up to a seat at the top.
// The page must scroll by itself while the finger rests near the top edge, the dragged name must stay under the finger,
// the drop must land on the seat, and no dragged copy may be left on screen afterwards.
const puppeteer = require("/tmp/claude-0/s/964090565871/scratchpad/audit/node_modules/puppeteer-core");
const fs = require("fs"); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: "/usr/bin/google-chrome", headless: "new", args: ["--no-sandbox"] });
  const page = await b.newPage(); const errs = [];
  page.on("pageerror", (e) => errs.push(String(e.stack || e.message).split("\n").slice(0, 3).join(" / ")));
  await page.setUserAgent("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1");
  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await page.goto("http://localhost:4173/", { waitUntil: "networkidle0" });
  const seed = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
  await page.evaluate((seed) => { Object.entries(seed.data).forEach(([k, v]) => localStorage.setItem(k, JSON.stringify(v))); localStorage.setItem("hhfd_active_unit", '"2"'); localStorage.setItem("hhfd_v3_anchor", JSON.stringify({ date: new Date().toISOString().slice(0, 10), unit: "2" })); }, seed);
  await page.reload({ waitUntil: "networkidle0" }); await sleep(400);
  const results = []; const ok = (c, m) => { results.push([c, m]); console.log((c ? "PASS " : "FAIL ") + m); };
  // pick a roster row far down the page and the first plain "Firefighter" seat
  const info = await page.evaluate(() => {
    const rows = [...document.querySelectorAll("[draggable=true]")].filter((x) => x.offsetParent && !x.hasAttribute("data-bullpen-row") && !x.closest("[data-seat]"));
    const el = rows[3]; el.scrollIntoView({ block: "center" });
    const r = el.getBoundingClientRect();
    const seat = [...document.querySelectorAll("[data-seat]")].find((s) => /Firefighter/.test(s.innerText) && !s.querySelector("[draggable=true]"));
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, name: el.innerText.split("\n")[0].replace(/(FF\/.*|LT|FFIC|Captain|BC|FF)$/, "").trim(), seatId: seat && seat.getAttribute("data-seat"), sy: window.scrollY };
  });
  ok(!!info.seatId, "found an empty Firefighter seat " + info.seatId + " and the roster row for " + info.name + " (page scrolled to " + Math.round(info.sy) + ")");
  const ghostGap = (fy) => page.evaluate((fy) => { const g = document.querySelector(".dnd-poly-drag-image"); if (!g) return null; const r = g.getBoundingClientRect(); return Math.abs((r.y + r.height / 2) - fy); }, fy);
  await page.touchscreen.touchStart(info.x, info.y); await sleep(450);
  // drag up to the top edge of the visible area (just under the sticky header)
  const hdr = await page.evaluate(() => document.querySelector(".hdr").getBoundingClientRect().bottom);
  const edgeY = hdr + 25;
  for (let i = 1; i <= 10; i++) { await page.touchscreen.touchMove(info.x, info.y + (edgeY - info.y) * i / 10); await sleep(40); }
  const s0 = await page.evaluate(() => window.scrollY);
  let maxGap = 0;
  for (let k = 0; k < 40; k++) { if (!process.env.STILL) await page.touchscreen.touchMove(info.x, edgeY + (k % 2)); await sleep(100); const g = await ghostGap(edgeY + (k % 2)); if (g !== null) maxGap = Math.max(maxGap, g); if (process.env.TRACE) console.log("  k", k, "gap", g === null ? null : Math.round(g), "scrollY", await page.evaluate(() => Math.round(window.scrollY))); const sy = await page.evaluate(() => window.scrollY); if (sy < 5) break; }
  const s1 = await page.evaluate(() => window.scrollY);
  ok(s1 < s0 - 200, `page scrolled up by itself while the finger rested at the top edge (${Math.round(s0)} -> ${Math.round(s1)})`);
  // the dragged name followed the page: gap measured while holding, allow the grab offset of the row (row is ~50px tall)
  ok(maxGap < 80, "dragged name stayed within 80px of the finger while the page scrolled (max gap " + Math.round(maxGap) + "px)");
  // now move onto the seat and release
  const seatPt = await page.evaluate((id) => { const el = document.querySelector(`[data-seat="${id}"]`); el.scrollIntoView({ block: "center" }); const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, info.seatId);
  // scrollIntoView moved the page, so move the finger in steps to the seat's new position
  for (let i = 1; i <= 8; i++) { await page.touchscreen.touchMove(info.x + (seatPt.x - info.x) * i / 8, edgeY + (seatPt.y - edgeY) * i / 8); await sleep(50); }
  await sleep(300); await page.touchscreen.touchEnd(); await sleep(1800);
  const after = await page.evaluate((id) => { const d = JSON.parse(localStorage.getItem("hhfd_v3_today_u2") || "{}"); const roster = JSON.parse(localStorage.getItem("hhfd_v3_roster")); const emp = roster.find((e) => e.id === (d.assignments || {})[id]); return { seated: emp && emp.name, ghost: !!document.querySelector(".dnd-poly-drag-image"), extra: document.querySelectorAll(".dnd-poly-drag-image").length }; }, info.seatId);
  ok(!!after.seated, "drop landed on the seat (seat now holds: " + after.seated + ")");
  ok(!after.ghost, "no dragged copy left on screen 1.8s after release");
  ok(errs.length === 0, "no page errors" + (errs.length ? ": " + errs.join(" | ") : ""));
  await b.close();
  const bad = results.filter((r) => !r[0]).length; console.log(bad ? "FAILED " + bad : "ALL PASSED"); process.exit(bad ? 1 : 0);
})().catch((e) => { console.log("FAIL error " + e.message); process.exit(1); });
