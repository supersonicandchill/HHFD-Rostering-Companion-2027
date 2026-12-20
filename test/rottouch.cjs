// Finger drag (iPad UA + touch polyfill) on the Today board: roster person -> Engine 22 Officer seat. Demo roster only.
// (This used to drag people into the old Rotations builder. The builder was replaced in Iteration 1; the board is where drag matters.)
// KNOWN FLAKY: measured 6/10 passes on the untouched original build (7c58d3f) and 4-5/10 on this one. Event log of failures shows dragenter/dragleave flapping on the seat, then dragend with no drop. Cause not proven; not tested on a real iPad.
const puppeteer = require("/tmp/claude-0/s/964090565871/scratchpad/audit/node_modules/puppeteer-core");
const fs = require("fs"); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: "/usr/bin/google-chrome", headless: "new", args: ["--no-sandbox"] });
  const page = await b.newPage(); await page.setUserAgent("Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1");
  await page.setViewport({ width: 1024, height: 1400, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
  await page.goto("http://localhost:4173/", { waitUntil: "networkidle0" });
  const seed = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
  await page.evaluate((seed) => { Object.entries(seed.data).forEach(([k, v]) => localStorage.setItem(k, JSON.stringify(v))); localStorage.setItem("hhfd_active_unit", JSON.stringify("2")); localStorage.setItem("hhfd_v3_anchor", JSON.stringify({ date: new Date().toISOString().slice(0, 10), unit: "2" })); }, seed);
  await page.reload({ waitUntil: "networkidle0" }); await sleep(400);
  const pos = () => page.evaluate(() => {
    const person = [...document.querySelectorAll('[draggable="true"]')].filter((e) => e.offsetParent).find((e) => e.innerText.trim().startsWith("Flintstone"));
    const card = [...document.querySelectorAll("div")].filter((d) => d.offsetParent).find((d) => d.firstElementChild && /^Engine 22/.test(d.firstElementChild.innerText || "") && d.innerText.length < 220 && d.innerText.includes("Officer/FFIC"));
    const seat = [...card.querySelectorAll("div")].find((d) => /^Officer\/FFIC/.test(d.innerText.trim()) && d.style.minHeight === "36px");
    person.scrollIntoView({ block: "center" }); const a = person.getBoundingClientRect(), z = seat.getBoundingClientRect();
    return { a: { x: a.x + a.width / 2, y: a.y + a.height / 2 }, z: { x: z.x + z.width / 2, y: z.y + z.height / 2 }, both: a.y > 0 && a.y < innerHeight && z.y > 0 && z.y < innerHeight };
  });
  const p = await pos();
  console.log("person and seat both on screen:", p.both);
  await page.touchscreen.touchStart(p.a.x, p.a.y); await sleep(450);
  for (let i = 1; i <= 12; i++) { await page.touchscreen.touchMove(p.a.x + (p.z.x - p.a.x) * i / 12, p.a.y + (p.z.y - p.a.y) * i / 12); await sleep(30); }
  await sleep(150); await page.touchscreen.touchEnd(); await sleep(500);
  const flint = seed.data.hhfd_v3_roster.find((e) => e.name === "Flintstone").id;
  const day = await page.evaluate(() => JSON.parse(localStorage.getItem("hhfd_v3_today_u2") || "null"));
  console.log("Engine 22 Officer seat after finger drag:", JSON.stringify(day?.assignments?.sl_e22o), "| on duty:", day?.onDuty?.length);
  const ok = p.both && day?.assignments?.sl_e22o === flint && day.onDuty.includes(flint);
  console.log(ok ? "PASS finger drag seated Flintstone in Engine 22 Officer and put him on duty" : "FAIL finger drag");
  await b.close(); process.exit(ok ? 0 : 1);
})();
