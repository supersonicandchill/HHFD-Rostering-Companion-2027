// Measures load cost, tab-switch cost, storage cost. FICTIONAL demo roster only.
// usage: node test/perf.cjs <demo-roster.json> [cpuSlowdown]
const puppeteer = require("/tmp/claude-0/s/964090565871/scratchpad/audit/node_modules/puppeteer-core");
const fs = require("fs"); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const slow = Number(process.argv[3] || 1);
  const b = await puppeteer.launch({ executablePath: "/usr/bin/google-chrome", headless: "new", args: ["--no-sandbox"] });
  const page = await b.newPage(); await page.setViewport({ width: 1180, height: 820 });
  const c = await page.createCDPSession(); if (slow > 1) await c.send("Emulation.setCPUThrottlingRate", { rate: slow });
  let bytes = 0, reqs = 0; page.on("response", async (r) => { reqs++; try { const h = r.headers()["content-length"]; bytes += Number(h || 0); } catch { /* ignore */ } });
  await page.evaluateOnNewDocument(() => { window.__lt = []; try { new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__lt.push(Math.round(e.duration)))).observe({ entryTypes: ["longtask"] }); } catch { /* ignore */ } });
  await page.goto("http://localhost:4173/", { waitUntil: "networkidle0" });
  console.log("FIRST VISIT (empty): requests", reqs, "bytes(content-length)", bytes);
  const seed = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
  await page.evaluate((seed) => { Object.entries(seed.data).forEach(([k, v]) => localStorage.setItem(k, JSON.stringify(v))); localStorage.setItem("hhfd_active_unit", JSON.stringify("2")); }, seed);
  await page.evaluate(() => { window.__lt.length = 0; });
  const t0 = Date.now(); await page.reload({ waitUntil: "networkidle0" });
  const nav = await page.evaluate(() => { const n = performance.getEntriesByType("navigation")[0]; const p = performance.getEntriesByType("paint").map((x) => x.name + ":" + Math.round(x.startTime)).join(" "); return { dcl: Math.round(n.domContentLoadedEventEnd), load: Math.round(n.loadEventEnd), paint: p, longtasks: window.__lt.slice() }; });
  console.log("RELOAD WITH ROSTER (cpu x" + slow + "):", JSON.stringify(nav), "wall ms", Date.now() - t0);
  const heap = await page.evaluate(() => performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) + " MB" : "n/a"); console.log("JS heap", heap);
  const tabs = ["Planner", "Rotations", "Roster", "Apparatus", "Settings", "Under", "Today"];
  for (const t of tabs) {
    const ms = await page.evaluate(async (t) => { const el = [...document.querySelectorAll("button")].find((x) => x.offsetParent && new RegExp("^\\W*" + t, "i").test(x.innerText.trim())); if (!el) return -1; const s = performance.now(); el.click(); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); return Math.round(performance.now() - s); }, t);
    console.log("tab", t, ms, "ms to paint");
  }
  const st = await page.evaluate(() => { const out = []; let total = 0; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); const n = localStorage.getItem(k).length; total += n; out.push([k, n]); } out.sort((a, b) => b[1] - a[1]); const big = out[0]; const v = JSON.parse(localStorage.getItem(big[0])); const s = performance.now(); for (let i = 0; i < 50; i++) localStorage.setItem(big[0], JSON.stringify(v)); const per = (performance.now() - s) / 50; return { total, top: out.slice(0, 6), bigKey: big[0], writeMsEach: Math.round(per * 100) / 100 }; });
  console.log("STORAGE", JSON.stringify(st));
  const final = await page.evaluate(() => window.__lt.slice()); console.log("long tasks during session (ms):", JSON.stringify(final));
  await b.close();
})();
