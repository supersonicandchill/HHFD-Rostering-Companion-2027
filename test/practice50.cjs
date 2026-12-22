// 50 practice runs. Each run: a fresh browser page (phone, tablet or desktop), a random unit, ~12 random actions
// (tap people on duty, seat through the picker, clear seats, tag seats, split seats, float / half-shift flags, print,
// finger drags with auto-scroll on touch screens, tab hopping, reload). After EVERY action the saved day is checked
// against the rules, and the numbers on screen are checked against numbers worked out independently here.
// Usage: node test/practice50.cjs test/demo-roster.json [runs] [firstRun]
const puppeteer = require("/tmp/claude-0/s/964090565871/scratchpad/audit/node_modules/puppeteer-core");
const fs = require("fs"); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function rng(seed) { let a = seed * 2654435761 >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const PROFILES = [
  { name: "phone", w: 390, h: 844, touch: true, ua: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1" },
  { name: "tablet", w: 820, h: 1180, touch: true, ua: "Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1" },
  { name: "desktop", w: 1280, h: 900, touch: false, ua: null },
];
(async () => {
  const seed = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
  const RUNS = +process.argv[3] || 50, FIRST = +process.argv[4] || 1;
  const core = await import("../src/lib/core.js"); const bp = await import("../src/lib/bullpen.js");
  const SLOTS = core.DEFAULT_STATIONS.flatMap((st) => st.units.flatMap((u) => u.slots.map((sl) => ({ id: sl.id, req: sl.requiredCert, unit: u.label, label: sl.label }))));
  const b = await puppeteer.launch({ executablePath: "/usr/bin/google-chrome", headless: "new", args: ["--no-sandbox"] });
  const summary = []; let totalChecks = 0, totalActions = 0;
  for (let run = FIRST; run < FIRST + RUNS; run++) {
    const R = rng(run), pick = (a) => a[Math.floor(R() * a.length)];
    const prof = PROFILES[(run - 1) % 3], U = pick(["1", "2", "3"]);
    const log = [], fails = []; const errs = [];
    const page = await b.newPage();
    page.on("pageerror", (e) => errs.push("pageerror: " + String(e.stack || e.message).split("\n").slice(0, 4).map((l) => l.trim().replace(/https?:\/\/[^ )]*\//, "")).join(" / "))); page.on("console", (m) => { if (m.type() === "error") errs.push("console: " + m.text().slice(0, 160)); });
    if (prof.ua) await page.setUserAgent(prof.ua);
    await page.setViewport({ width: prof.w, height: prof.h, isMobile: prof.touch, hasTouch: prof.touch, deviceScaleFactor: 1 });
    try {
      await page.goto("http://localhost:4173/", { waitUntil: "networkidle0" });
      await page.evaluate((seed, U) => {
        localStorage.clear(); Object.entries(seed.data).forEach(([k, v]) => localStorage.setItem(k, JSON.stringify(v)));
        const d = new Date(); const ds = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
        localStorage.setItem("hhfd_active_unit", JSON.stringify(U)); localStorage.setItem("hhfd_v3_anchor", JSON.stringify({ date: ds, unit: U }));
        // make a few people absent so the absence rules get exercised
        const r = JSON.parse(localStorage.getItem("hhfd_v3_roster")); const abs = JSON.parse(localStorage.getItem("hhfd_v3_absences") || "null");
        const key = (abs && abs[0] && abs[0].key) || "vacation"; r.filter((_, i) => i % 11 === 3).forEach((e) => { e.absence = key; });
        localStorage.setItem("hhfd_v3_roster", JSON.stringify(r));
      }, seed, U);
      await page.reload({ waitUntil: "networkidle0" }); await sleep(350);
      const DK = `hhfd_v3_today_u${U}`;
      const state = () => page.evaluate((DK) => ({ d: JSON.parse(localStorage.getItem(DK) || "null") || { onDuty: [], assignments: {}, notes: "" }, r: JSON.parse(localStorage.getItem("hhfd_v3_roster")) }), DK);
      const bodyInfo = () => page.evaluate(() => {
        const big = [...document.querySelectorAll("span")].filter((x) => x.offsetParent).find((x) => /^\d+(\.\d)?$/.test(x.innerText.trim()) && getComputedStyle(x).fontSize === "42px");
        const sum = document.querySelector("[data-roster-summary]");
        return { big: big ? big.innerText.trim() : null, sum: sum ? sum.innerText.replace(/\s+/g, " ") : null, bad: /NaN|undefined|\[object/.test(document.body.innerText) };
      });
      async function check(label) {
        totalChecks++;
        const { d, r } = await state(); const byId = Object.fromEntries(r.map((e) => [e.id, withCerts(e)]));
        const asg = d.assignments || {}, split = d.split || {}, on = d.onDuty || [];
        const prim = Object.entries(asg).filter(([, v]) => v);
        const f = (m) => fails.push(`[${label}] ${m}`);
        if (new Set(prim.map(([, v]) => v)).size !== prim.length) f("a person sits in two seats");
        const seconds = Object.entries(split).filter(([s, v]) => v && v.id2).map(([s, v]) => [s, v.id2]);
        seconds.forEach(([s, id2]) => { if (!asg[s]) f("second rider " + id2 + " on an empty seat " + s); if (prim.some(([, v]) => v === id2)) f("second rider also sits as primary"); });
        if (new Set(seconds.map(([, v]) => v)).size !== seconds.length) f("a person is second rider twice");
        [...prim.map(([s, v]) => [s, v]), ...seconds.filter(([s]) => asg[s])].forEach(([s, id]) => {
          const e = byId[id]; const sl = SLOTS.find((x) => x.id === s);
          if (!e) return f("seated person not on roster " + id);
          if (!on.includes(id)) f(e.name + " is seated but not on duty");
          if (e.absence) f(e.name + " is seated but absent");
          if (sl && !core.meetsReq(e, sl.req)) f(e.name + " lacks " + sl.req + " for " + s);
        });
        Object.entries(d.tags || {}).forEach(([s, t]) => { if (asg[s] !== t.empId) f("stale tag left on " + s); });
        (d.floats || []).forEach((id) => { if (!on.includes(id)) f("float not on duty " + id); });
        Object.keys(d.half || {}).forEach((id) => { if (!on.includes(id)) f("half shift for someone off duty " + id); });
        if (new Set(on).size !== on.length) f("duplicate on duty");
        // on-screen numbers vs independently computed numbers
        const info = await bodyInfo(); const exp = bp.dutyCount(d, r);
        if (info.big !== null && Math.abs(parseFloat(info.big) - exp) > 0.01) f(`headline count ${info.big} but worked out ${exp}`);
        const seated = bp.seatedIds(bp.normalizeSplit(d)); const waiting = on.filter((id) => !seated.has(id)).length;
        const want = `${on.length} on duty · ${[...seated].filter((id) => on.includes(id)).length} seated · ${waiting} waiting for a seat`;
        if (info.sum && !info.sum.includes(want)) f(`roster summary "${info.sum}" but worked out "${want}"`);
        if (info.bad) f("NaN/undefined/[object] showing on screen");
        // every seated primary shows on its seat
        for (const [s, id] of prim) { const nm = byId[id] && byId[id].name; const t = await page.evaluate((s) => { const e = document.querySelector(`[data-seat="${s}"]`); return e ? e.innerText : null; }, s); if (t !== null && nm && !t.includes(nm)) f(`seat ${s} should show ${nm}`); }
      }
      function withCerts(e) { return core.withRankCerts(e); }
      const click = (sel) => page.evaluate((s) => { const e = document.querySelector(s); if (!e) return false; e.scrollIntoView({ block: "center" }); e.click(); return true; }, sel);
      const clickText = (re) => page.evaluate((re) => { const e = [...document.querySelectorAll("button")].reverse().find((x) => new RegExp(re).test(x.innerText.trim()) && x.getClientRects().length); if (!e) return false; e.click(); return true; }, re);
      const closePicker = async () => { await clickText("^Cancel$"); await sleep(120); };
      async function touchDrag(id, slotId) {
        const sel = `[data-roster-row="${id}"]`;
        const a = await page.evaluate((s) => { const e = document.querySelector(s); if (!e) return null; e.scrollIntoView({ block: "center" }); const r = e.getBoundingClientRect(); return { x: r.x + r.width * 0.4, y: r.y + r.height / 2 }; }, sel);
        if (!a) return "norow";
        const hdr = await page.evaluate(() => document.querySelector(".hdr").getBoundingClientRect().bottom);
        const H = prof.h; const seatPos = () => page.evaluate((s, hdr, H) => { const e = document.querySelector(`[data-seat="${s}"]`); const r = e.getBoundingClientRect(); return { x: r.x + Math.min(r.width / 2, 120), y: r.y + r.height / 2, vis: r.top > hdr + 8 && r.bottom < H - 8 }; }, slotId, hdr, H);
        await page.touchscreen.touchStart(a.x, a.y); await sleep(420);
        let cur = { x: a.x, y: a.y }; const moveTo = async (x, y, n = 6) => { for (let i = 1; i <= n; i++) { await page.touchscreen.touchMove(cur.x + (x - cur.x) * i / n, cur.y + (y - cur.y) * i / n); await sleep(35); } cur = { x, y }; };
        let sp = await seatPos(); const t0 = Date.now();
        while (!sp.vis && Date.now() - t0 < 14000) {
          const up = sp.y < hdr; const edge = up ? hdr + 22 : H - 22;
          await moveTo(cur.x, edge, 4); await page.touchscreen.touchMove(cur.x, edge + (Math.random() < .5 ? 1 : 0)); await sleep(120); sp = await seatPos();
        }
        if (!sp.vis) { await page.touchscreen.touchEnd(); return "never reached"; }
        // follow the seat like a person would: keep the finger on it while the page may still be scrolling, release once it is under the finger and still
        const overSeat = (x, y) => page.evaluate((x, y, s) => { const e = document.elementFromPoint(x, y); const c = e && e.closest("[data-seat]"); return !!c && c.getAttribute("data-seat") === s; }, cur.x, cur.y, slotId);
        let still = 0, lastSY = -1; const t1 = Date.now();
        while (still < 2 && Date.now() - t1 < 12000) {
          sp = await page.evaluate((s, hdr, H) => { const e = document.querySelector(`[data-seat="${s}"]`); const r = e.getBoundingClientRect(); return { x: r.x + Math.min(r.width / 2, 120), y: Math.min(Math.max(r.y + r.height / 2, hdr + 30), H - 30) }; }, slotId, hdr, H);
          await moveTo(sp.x, sp.y, 3); await page.touchscreen.touchMove(cur.x, cur.y + 1); await sleep(160);
          const sy = await page.evaluate(() => Math.round(window.scrollY)); const over = await overSeat();
          still = over && sy === lastSY ? still + 1 : 0; lastSY = sy;
        }
        await page.touchscreen.touchEnd(); await sleep(1300);
        const left = await page.evaluate(() => document.querySelectorAll(".dnd-poly-drag-image").length);
        return left ? "dragged copy left on screen" : "ok";
      }
      const ACTIONS = ["toggleDuty", "toggleDuty", "toggleDuty", "seatPicker", "seatPicker", "seatPicker", "clearSeat", "tagSeat", "tagSeat", "splitSeat", "floatHalf", "offDuty", "print", "tabHop", "reload"];
      if (prof.touch) ACTIONS.push("touchDrag", "touchDrag", "touchDrag");
      // start every run with a handful of people on duty so there is something to work with
      { const { r } = await state(); const pool = r.filter((e) => !e.absence); const n = 8 + Math.floor(R() * 10);
        for (let i = 0; i < n; i++) { const e = pool.splice(Math.floor(R() * pool.length), 1)[0]; await click(`[data-roster-row="${e.id}"]`); await sleep(60); }
        log.push("start: " + n + " on duty"); await check("start"); }
      const N = 12;
      for (let i = 0; i < N; i++) {
        const act = pick(ACTIONS); const { d, r } = await state(); const lab = `run${run}#${i + 1} ${act}`;
        totalActions++;
        const occupied = Object.entries(d.assignments || {}).filter(([, v]) => v).map(([s]) => s);
        const live = r.filter((e) => !e.absence);
        if (act === "toggleDuty") { const e = pick(live); await click(`[data-roster-row="${e.id}"]`); log.push(lab + " " + e.name); }
        else if (act === "seatPicker") { const sl = pick(SLOTS); if (!await click(`[data-seat="${sl.id}"]`)) { log.push(lab + " (no seat)"); continue; } await sleep(180);
          if (R() < .4) { await clickText("^Whole roster$"); await sleep(80); }
          const ids = await page.evaluate(() => [...document.querySelectorAll("[data-pick]")].map((x) => x.getAttribute("data-pick")));
          if (!ids.length) { await closePicker(); log.push(lab + " " + sl.id + " nobody"); continue; }
          const id = pick(ids); await page.evaluate((id) => document.querySelector(`[data-pick="${id}"]`).click(), id); await sleep(200);
          const s2 = await state(); if (s2.d.assignments[sl.id] !== id) fails.push(`[${lab}] picked ${id} for ${sl.id} but seat holds ${s2.d.assignments[sl.id]}`); log.push(`${lab} ${sl.id} <- ${s2.r.find((e) => e.id === id).name}`); }
        else if (act === "clearSeat") { if (!occupied.length) { log.push(lab + " (none)"); continue; } const s = pick(occupied); await page.evaluate((s) => { const b2 = document.querySelector(`[data-seat="${s}"] button[title^="Take out of this seat"]`); if (b2) b2.click(); }, s); await sleep(150); const s2 = await state(); if (s2.d.assignments[s]) fails.push(`[${lab}] seat ${s} still full`); log.push(lab + " " + s); }
        else if (act === "tagSeat") { if (!occupied.length) { log.push(lab + " (none)"); continue; } const s = pick(occupied); const tag = pick(["Trade", "OT", "Swap"]); await click(`[data-seat="${s}"]`); await sleep(180); await clickText(`^${tag}$`); await sleep(200);
          const s2 = await state(); const t = (s2.d.tags || {})[s]; const was = (d.tags || {})[s]; const wantTag = tag.toLowerCase(); if (!(t ? t.tag === wantTag : (was && was.tag === wantTag))) fails.push(`[${lab}] tag ${tag} on ${s} not as expected: ${JSON.stringify(t)} (was ${JSON.stringify(was)})`); log.push(`${lab} ${s} ${tag}`); }
        else if (act === "splitSeat") { if (!occupied.length) { log.push(lab + " (none)"); continue; } const s = pick(occupied); await click(`[data-split-btn="${s}"]`); await sleep(150);
          if (R() < .6) { const hasBlock = await page.evaluate((s) => !!document.querySelector(`[data-second-rider="${s}"]`), s); if (hasBlock) { await click(`[data-second-rider="${s}"]`); await sleep(180); const ids = await page.evaluate(() => [...document.querySelectorAll("[data-pick]")].map((x) => x.getAttribute("data-pick"))); if (ids.length) { await page.evaluate((id) => document.querySelector(`[data-pick="${id}"]`).click(), pick(ids)); await sleep(200); } else await closePicker(); } }
          log.push(lab + " " + s); }
        else if (act === "floatHalf") { const bp2 = await page.evaluate(() => [...document.querySelectorAll("[data-bullpen-row]")].filter((x) => x.offsetParent).map((x) => x.getAttribute("data-bullpen-row"))); if (!bp2.length) { log.push(lab + " (empty bullpen)"); continue; } const id = pick(bp2); await click(R() < .5 ? `[data-float-btn="${id}"]` : `[data-half-btn="${id}"]`); log.push(lab + " " + id); }
        else if (act === "offDuty") { const bp2 = await page.evaluate(() => [...document.querySelectorAll("[data-bullpen-row]")].filter((x) => x.offsetParent).map((x) => x.getAttribute("data-bullpen-row"))); if (!bp2.length) { log.push(lab + " (empty bullpen)"); continue; } await click(`[data-offduty-btn="${pick(bp2)}"]`); log.push(lab); }
        else if (act === "print") { await page.evaluate(() => { window.__html = ""; window.open = () => ({ document: { write: (h) => { window.__html += h; }, close() {} }, focus() {}, print() {}, addEventListener() {} }); }); const had = await clickText("Print"); await sleep(350); const html = await page.evaluate(() => window.__html);
          if (had && (html.length < 1500 || !/Daily Staffing Report/.test(html))) fails.push(`[${lab}] printout missing or short (${html.length} chars)`);
          const names = (await state()); const stale = Object.entries(names.d.tags || {}).length; if (had && stale && !/\[(Trade|OT|Swap)\]/.test(html)) fails.push(`[${lab}] tags on screen but not in printout`); log.push(lab + " " + html.length + " chars"); }
        else if (act === "tabHop") { await clickText("Planner"); await sleep(250); await clickText("Rotations"); await sleep(250); await clickText("Today"); await sleep(250); log.push(lab); }
        else if (act === "reload") { const before = JSON.stringify((await state()).d); await page.reload({ waitUntil: "networkidle0" }); await sleep(300); const after = JSON.stringify((await state()).d); if (before !== after) fails.push(`[${lab}] saved day changed across a reload`); log.push(lab); }
        else if (act === "touchDrag") { const cands = live.filter((e) => true); const sl = pick(SLOTS); const q = cands.filter((e) => core.meetsReq(core.withRankCerts(e), sl.req)); if (!q.length) { log.push(lab + " (no qualified)"); continue; } const e = pick(q);
          const res = await touchDrag(e.id, sl.id); const s2 = await state(); const seated = s2.d.assignments[sl.id] === e.id; if (res !== "ok" || !seated) fails.push(`[${lab}] drag ${e.name} -> ${sl.id}: ${res}, seat holds ${s2.d.assignments[sl.id]}`); log.push(`${lab} ${e.name} -> ${sl.id}: ${res}${seated ? "" : " NOT SEATED"}`); }
        await check(lab);
      }
      if (errs.length) fails.push("console/page errors: " + [...new Set(errs)].slice(0, 3).join(" | "));
    } catch (e) { fails.push("CRASH " + e.message); }
    await page.close();
    summary.push({ run, prof: prof.name, U, ok: fails.length === 0 });
    console.log(`${fails.length ? "FAIL" : "PASS"} run ${String(run).padStart(2)} ${prof.name.padEnd(7)} unit ${U} (${log.length} steps)`);
    if (fails.length) { fails.slice(0, 6).forEach((x) => console.log("     " + x)); console.log("     steps: " + log.slice(-6).join(" ; ")); }
  }
  await b.close();
  const bad = summary.filter((s) => !s.ok).length;
  console.log(`\n${summary.length} runs, ${totalActions} actions, ${totalChecks} rule checks. ${bad ? bad + " RUN(S) FAILED" : "ALL RUNS PASSED"}`);
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error("CRASH", e); process.exit(2); });
