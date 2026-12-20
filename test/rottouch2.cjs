// Finger drags (iPad UA + touch polyfill) for the Float Bullpen: bullpen -> seat, then seat -> bullpen. Demo roster only.
const puppeteer = require("/tmp/claude-0/s/964090565871/scratchpad/audit/node_modules/puppeteer-core");
const fs = require("fs"); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: "/usr/bin/google-chrome", headless: "new", args: ["--no-sandbox"] });
  const page = await b.newPage(); await page.setUserAgent("Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1");
  await page.setViewport({ width: 1024, height: 1400, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
  await page.goto("http://localhost:4173/", { waitUntil: "networkidle0" });
  const seed = JSON.parse(fs.readFileSync(process.argv[2], "utf8")); const flint = seed.data.hhfd_v3_roster.find((e) => e.name === "Flintstone").id;
  await page.evaluate((seed, flint) => { Object.entries(seed.data).forEach(([k, v]) => localStorage.setItem(k, JSON.stringify(v))); localStorage.setItem("hhfd_active_unit", '"2"'); localStorage.setItem("hhfd_v3_anchor", JSON.stringify({ date: new Date().toISOString().slice(0, 10), unit: "2" })); localStorage.setItem("hhfd_v3_today_u2", JSON.stringify({ onDuty: [flint], assignments: {}, notes: "" })); }, seed, flint);
  await page.reload({ waitUntil: "networkidle0" }); await sleep(400);
  const rect = (fnSrc) => page.evaluate((src) => { const el = eval(src); el.scrollIntoView({ block: "center" }); const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, fnSrc);
  const finger = async (a, z) => { await page.touchscreen.touchStart(a.x, a.y); await sleep(450); for (let i = 1; i <= 12; i++) { await page.touchscreen.touchMove(a.x + (z.x - a.x) * i / 12, a.y + (z.y - a.y) * i / 12); await sleep(30); } await sleep(400); await page.touchscreen.touchEnd(); await sleep(500); };
  const day = () => page.evaluate(() => JSON.parse(localStorage.getItem("hhfd_v3_today_u2")));
  const seatSrc = `[...document.querySelectorAll("div")].filter((d)=>d.offsetParent&&d.style.minHeight==="36px"&&/^Officer\\/FFIC/.test(d.innerText.trim())&&d.closest("div[style*='gap']")&&/Engine 22/.test(d.parentElement.parentElement.parentElement.innerText))[0]`;
  const bullSrc = `document.querySelector("[data-bullpen-row='${flint}']")`;
  // pass 1: bullpen -> seat. Scroll so BOTH are visible: seat first, then re-measure the bullpen row (they are close on a 1400px screen).
  let z = await rect(seatSrc); let a = await rect(bullSrc); z = await page.evaluate((src) => { const r = eval(src).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, seatSrc);
  const both1 = a.y > 0 && a.y < 1400 && z.y > 0 && z.y < 1400;
  await finger(a, z); let d = await day(); const seated = d.assignments.sl_e22o === flint;
  // pass 2: seat -> bullpen
  const dragEl = `[...document.querySelectorAll("div")].filter((d)=>d.offsetParent&&d.style.minHeight==="36px"&&d.innerText.trim().startsWith("Flintstone"))[0].querySelector("[draggable=true]")`; a = await rect(dragEl); z = await page.evaluate(() => { const r = document.querySelector("[data-bullpen]").getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + 20 }; });
  const both2 = a.y > 0 && a.y < 1400;
  await finger(a, z); d = await day(); const back = !Object.values(d.assignments).includes(flint) && d.onDuty.includes(flint);
  const ok = both1 && both2 && seated && back;
  console.log((ok ? "PASS" : "FAIL") + ` bullpen->seat:${seated} seat->bullpen:${back} (onscreen ${both1}/${both2})`);
  await b.close(); process.exit(ok ? 0 : 1);
})().catch((e) => { console.log("FAIL error " + e.message); process.exit(1); });
