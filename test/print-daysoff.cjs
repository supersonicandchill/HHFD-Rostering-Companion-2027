// Daily printout lists days off for today's shift, and escapes the names.
const puppeteer = require("/tmp/claude-0/s/964090565871/scratchpad/audit/node_modules/puppeteer-core");
const fs = require("fs"); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let bad = 0; const ok = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) bad++; };
(async () => {
  const seed = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
  const b = await puppeteer.launch({ executablePath: "/usr/bin/google-chrome", headless: "new", args: ["--no-sandbox"] });
  const page = await b.newPage(); await page.setViewport({ width: 1280, height: 900 });
  await page.goto("http://localhost:4173/", { waitUntil: "networkidle0" });
  await page.evaluate((seed) => {
    localStorage.clear(); Object.entries(seed.data).forEach(([k, v]) => localStorage.setItem(k, JSON.stringify(v)));
    const d = new Date(); const ds = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    localStorage.setItem("hhfd_active_unit", '"2"'); localStorage.setItem("hhfd_v3_anchor", JSON.stringify({ date: ds, unit: "2" }));
    const r = JSON.parse(localStorage.getItem("hhfd_v3_roster")); const u2 = r.filter((e) => e.unit === "2");
    u2[0].absence = Object.keys({}).length ? null : (JSON.parse(localStorage.getItem("hhfd_v3_absences") || "[]")[0]?.key || "vacation"); u2[0].name = "Off <b>Guy</b>";
    localStorage.setItem("hhfd_v3_roster", JSON.stringify(r));
  }, seed);
  await page.reload({ waitUntil: "networkidle0" }); await sleep(400);
  await page.evaluate(() => { window.__html = ""; window.open = () => ({ document: { write: (h) => { window.__html += h; }, close() {} }, focus() {}, print() {}, addEventListener() {} }); const x = [...document.querySelectorAll("button")].find((e) => /Print/.test(e.innerText)); x.click(); });
  await sleep(500);
  const html = await page.evaluate(() => window.__html);
  ok(/Days Off/.test(html), "printout has a Days Off section");
  ok(html.includes("Off &lt;b&gt;Guy&lt;/b&gt;") && !html.includes("Off <b>Guy</b>"), "names are escaped in the Days Off list");
  await b.close(); console.log(bad ? `\n${bad} FAILED` : "\nALL PASSED"); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error("CRASH", e); process.exit(2); });
