// Finger drag (iPad UA + touch polyfill) on the Rotations tab. Demo roster only.
const puppeteer = require("/tmp/claude-0/s/964090565871/scratchpad/audit/node_modules/puppeteer-core");
const fs = require("fs"); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: "/usr/bin/google-chrome", headless: "new", args: ["--no-sandbox"] });
  const page = await b.newPage(); await page.setUserAgent("Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1");
  await page.setViewport({ width: 1024, height: 1400, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
  await page.goto("http://localhost:4173/", { waitUntil: "networkidle0" });
  const seed = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
  await page.evaluate((seed) => { Object.entries(seed.data).forEach(([k, v]) => localStorage.setItem(k, JSON.stringify(v))); localStorage.setItem("hhfd_active_unit", JSON.stringify("2")); localStorage.setItem("hhfd_v3_anchor", JSON.stringify({ date: new Date().toISOString().slice(0, 10), unit: "2" })); }, seed);
  await page.reload({ waitUntil: "networkidle0" });
  const click = (re) => page.evaluate((src) => { const el = [...document.querySelectorAll("button")].find((x) => x.offsetParent && new RegExp(src, "i").test(x.innerText)); if (el) el.click(); return !!el; }, re);
  await click("Rotations"); await sleep(300); await click("Create first rotation"); await sleep(300);
  const pos = (sel) => page.evaluate(() => {
    const person = [...document.querySelectorAll('[draggable="true"]')].filter((e) => e.offsetParent).find((e) => e.innerText.trim().startsWith("Flanders"));
    const zone = [...document.querySelectorAll("div")].find((d) => /^Drop a roster name here to add to the crew/.test(d.innerText.trim()) && d.style.border.includes("dashed"));
    person.scrollIntoView({ block: "center" }); const a = person.getBoundingClientRect(), z = zone.getBoundingClientRect();
    return { a: { x: a.x + a.width / 2, y: a.y + a.height / 2 }, z: { x: z.x + z.width / 2, y: z.y + Math.min(z.height / 2, 20) }, zin: z.y > 0 && z.y < innerHeight };
  });
  const p = await pos();
  console.log("drop zone on screen:", p.zin);
  await page.touchscreen.touchStart(p.a.x, p.a.y); await sleep(450);
  for (let i = 1; i <= 12; i++) { await page.touchscreen.touchMove(p.a.x + (p.z.x - p.a.x) * i / 12, p.a.y + (p.z.y - p.a.y) * i / 12); await sleep(30); }
  await sleep(150); await page.touchscreen.touchEnd(); await sleep(500);
  const crew = await page.evaluate(() => JSON.parse(localStorage.getItem("hhfd_v3_rotations") || "[]")[0]?.crew || []);
  console.log("crew after finger drag:", JSON.stringify(crew.map((c) => c.label)));
  console.log(crew.length === 1 && crew[0].label === "Flanders" && crew[0].empId ? "PASS finger drag added Flanders and linked the roster person" : "FAIL finger drag");
  await b.close();
})();
