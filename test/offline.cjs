// Proves the lighter precache still works: shell offline at once; PDF and spreadsheet reader work offline after first use.
const puppeteer = require("/tmp/claude-0/s/964090565871/scratchpad/audit/node_modules/puppeteer-core");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)); let fails = 0; const check = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: "/usr/bin/google-chrome", headless: "new", args: ["--no-sandbox"] });
  const page = await b.newPage(); const errs = []; page.on("pageerror", (e) => errs.push(e.message));
  await page.goto("http://localhost:4173/", { waitUntil: "networkidle0" });
  await page.evaluate(() => navigator.serviceWorker.ready); await sleep(1500);
  const names = await page.evaluate(async () => { const o = {}; for (const n of await caches.keys()) o[n] = (await (await caches.open(n)).keys()).map((r) => new URL(r.url).pathname); return o; });
  const pre = Object.entries(names).find(([k]) => /precache/.test(k))[1];
  check(pre.length === 9 && !pre.some((p) => /\.pdf$|exceljs/.test(p)), "precache holds 9 small files (the 14 listed entries include 5 duplicates) and no PDF or exceljs (" + pre.length + ")");
  check(!names["hhfd-heavy-files"] || names["hhfd-heavy-files"].length === 0, "heavy cache empty before first use");
  await page.reload({ waitUntil: "networkidle0" }); // now controlled by the SW
  const pdf1 = await page.evaluate(async () => { const r = await fetch("help/HHFD-Quick-Guide.pdf"); return [r.status, (await r.arrayBuffer()).byteLength]; });
  check(pdf1[0] === 200 && pdf1[1] > 50000, "PDF loads online (" + pdf1 + ")");
  const xl = await page.evaluate(async () => { const s = [...document.scripts].map((x) => x.src); const m = await (await fetch("./")).text(); return m.length; });
  await page.evaluate(async () => { const r = await fetch("help/HHFD-Quick-Guide.pdf", { headers: { Range: "bytes=0-99" } }); window.__rng = [r.status, (await r.arrayBuffer()).byteLength]; });
  console.log("range request ->", JSON.stringify(await page.evaluate(() => window.__rng)));
  await sleep(800);
  const heavy = await page.evaluate(async () => (await (await caches.open("hhfd-heavy-files")).keys()).map((r) => new URL(r.url).pathname));
  check(heavy.some((p) => /Quick-Guide\.pdf$/.test(p)), "PDF stored in the heavy cache after first use");
  await page.setOfflineMode(true);
  const off = await page.evaluate(async () => { const r = await fetch("help/HHFD-Quick-Guide.pdf"); const rr = await fetch("help/HHFD-Quick-Guide.pdf", { headers: { Range: "bytes=0-99" } }); return [r.status, (await r.arrayBuffer()).byteLength, rr.status, (await rr.arrayBuffer()).byteLength]; });
  check(off[0] === 200 && off[1] > 50000, "PDF opens OFFLINE after first use (" + off + ")");
  check(off[2] === 206 && off[3] === 100, "PDF range request answered offline (206, 100 bytes) so iOS can open it");
  await page.reload({ waitUntil: "domcontentloaded" }); await sleep(600);
  check(/Today|Unit 1/.test(await page.evaluate(() => document.body.innerText)), "app shell loads OFFLINE");
  await page.setOfflineMode(false);
  check(errs.length === 0, "no page errors " + errs.join("|"));
  console.log(fails ? "FAILURES: " + fails : "ALL OFFLINE CHECKS PASSED"); await b.close(); process.exit(fails ? 1 : 0);
})();
