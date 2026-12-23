// Real mouse drag on a desktop-size screen: holding a name near the top or bottom edge must scroll the page,
// and the drop must still land. Uses the browser's own drag (setDragInterception), not synthetic events.
const puppeteer = require("/tmp/claude-0/s/964090565871/scratchpad/audit/node_modules/puppeteer-core");
const fs = require("fs"); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let bad = 0; const ok = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) bad++; };
(async () => {
  const seed = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
  const b = await puppeteer.launch({ executablePath: "/usr/bin/google-chrome", headless: "new", args: ["--no-sandbox"] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1280, height: 700 });
  const errs = []; pg.on("pageerror", (e) => errs.push(e.message));
  await pg.goto("http://localhost:4173/", { waitUntil: "networkidle0" });
  await pg.evaluate((seed) => {
    localStorage.clear(); Object.entries(seed.data).forEach(([k, v]) => localStorage.setItem(k, JSON.stringify(v)));
    const d = new Date(); const ds = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    localStorage.setItem("hhfd_active_unit", '"2"'); localStorage.setItem("hhfd_v3_anchor", JSON.stringify({ date: ds, unit: "2" }));
    const r = JSON.parse(localStorage.getItem("hhfd_v3_roster"));
    localStorage.setItem("hhfd_v3_today_u2", JSON.stringify({ onDuty: r.slice(0, 10).map((e) => e.id), assignments: {}, notes: "" }));
  }, seed);
  await pg.reload({ waitUntil: "networkidle0" }); await sleep(500);
  await pg.setDragInterception(true);
  const rowPos = () => pg.evaluate(() => { const r = document.querySelector("[data-bullpen-row]").getBoundingClientRect(); return { x: r.x + 60, y: r.y + r.height / 2 }; });
  const sy = () => pg.evaluate(() => window.scrollY);
  const maxY = await pg.evaluate(() => document.documentElement.scrollHeight - innerHeight);
  ok(maxY > 300, "page is taller than the screen (" + maxY + "px to scroll)");
  // pick a name up at the top of the page, hold near the bottom edge: page must scroll down
  await pg.evaluate(() => window.scrollTo(0, 0)); await sleep(200); // the first waiting name is on screen here
  let a = await rowPos(); const mid = await sy();
  // Chrome keeps firing dragover while a name is held; hold = repeat dragover at one spot, as a browser does
  let data = await pg.mouse.drag({ x: a.x, y: a.y }, { x: a.x + 5, y: a.y + 20 });
  const hold = async (x, y, ms) => { await pg.mouse.dragEnter({ x, y }, data); const t = Date.now(); while (Date.now() - t < ms) { await pg.mouse.dragOver({ x, y }, data); await sleep(40); } };
  await hold(640, 690, 900);
  const down = await sy(); ok(down > mid + 20, `held near bottom edge, page scrolled down (${mid} -> ${down})`);
  const hdr = await pg.evaluate(() => { const h = document.querySelector(".hdr"); return h ? h.getBoundingClientRect().bottom : 0; });
  await hold(640, hdr + 15, 900);
  const up = await sy(); ok(up < down - 20, `held near top edge, page scrolled up (${down} -> ${up})`);
  await hold(640, 350, 200); const s1 = await sy(); await hold(640, 350, 500); const s2 = await sy();
  ok(s1 === s2, `held mid-screen, page stays still (${s1} / ${s2})`);
  // drop must land on a seat
  const seat = await pg.evaluate(() => { const e = [...document.querySelectorAll("[data-seat]")].find((x) => { const r = x.getBoundingClientRect(); return r.y > 150 && r.y < 600; }); const r = e.getBoundingClientRect(); return { id: e.getAttribute("data-seat"), x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  await hold(seat.x, seat.y, 250); await pg.mouse.drop({ x: seat.x, y: seat.y }, data); await sleep(400);
  const asg = await pg.evaluate(() => JSON.parse(localStorage.getItem("hhfd_v3_today_u2")).assignments);
  ok(!!asg[seat.id], "drop landed on the seat " + seat.id);
  const s3 = await sy(); await sleep(600); ok(s3 === await sy(), "no scrolling after the drop");
  ok(errs.length === 0, "no page errors " + errs.join("|"));
  await b.close(); process.exit(bad ? 1 : 0);
})();
