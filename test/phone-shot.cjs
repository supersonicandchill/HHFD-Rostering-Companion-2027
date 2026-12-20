const puppeteer = require("/tmp/claude-0/s/964090565871/scratchpad/audit/node_modules/puppeteer-core");
const fs = require("fs");
(async () => {
  const b = await puppeteer.launch({ executablePath: "/usr/bin/google-chrome", headless: "new", args: ["--no-sandbox"] });
  const page = await b.newPage();
  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await page.goto("http://localhost:4173/", { waitUntil: "networkidle0" });
  const seed = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
  await page.evaluate((seed) => { Object.entries(seed.data).forEach(([k, v]) => localStorage.setItem(k, JSON.stringify(v))); localStorage.setItem("hhfd_active_unit", JSON.stringify("2")); localStorage.setItem("hhfd_v3_anchor", JSON.stringify({ date: new Date().toISOString().slice(0, 10), unit: "2" })); }, seed);
  await page.reload({ waitUntil: "networkidle0" });
  await page.evaluate(() => [...document.querySelectorAll("button")].find((x) => x.textContent.includes("Auto-fill Unit 2")).click());
  await new Promise((r) => setTimeout(r, 400));
  await page.screenshot({ path: "test/shots/m1-today.png" });
  const w = await page.evaluate(() => document.documentElement.scrollWidth);
  console.log("scrollWidth", w);
  await b.close();
})();
