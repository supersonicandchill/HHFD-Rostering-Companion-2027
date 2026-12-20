const puppeteer = require("/tmp/claude-0/s/964090565871/scratchpad/audit/node_modules/puppeteer-core");
const fs = require("fs"); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const check = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: "/usr/bin/google-chrome", headless: "new", args: ["--no-sandbox"] });
  const page = await b.newPage(); const errs = []; page.on("pageerror", (e) => errs.push(e.message)); page.on("console", (m) => m.type() === "error" && errs.push(m.text()));
  await page.setViewport({ width: 1100, height: 900 });
  await page.goto("http://localhost:4173/", { waitUntil: "networkidle0" });
  const click = (re, sel = "button") => page.evaluate((s, sel) => { const e = [...document.querySelectorAll(sel)].find((x) => x.offsetParent && new RegExp(s, "i").test(x.innerText)); if (e) e.click(); return !!e; }, re, sel);
  // first screen (unit chooser)
  check(await page.evaluate(() => /Which unit are you/.test(document.body.innerText)), "first screen is the unit chooser");
  check(!!(await page.$('button[aria-label="Help"]')), "? button is on the very first screen");
  await page.click('button[aria-label="Help"]'); await sleep(250);
  let t = await page.evaluate(() => document.body.innerText);
  check(/First-time setup/.test(t) && /THIS SCREEN/.test(t), "first-screen help opens at First-time setup, marked THIS SCREEN");
  await page.keyboard.press("Escape"); await click("^\\s*✕\\s*$", ".fade-in button"); await sleep(200);
  const seed = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
  await page.evaluate((seed) => { Object.entries(seed.data).forEach(([k, v]) => localStorage.setItem(k, JSON.stringify(v))); localStorage.setItem("hhfd_v3_anchor", JSON.stringify({ date: new Date().toISOString().slice(0, 10), unit: "2" })); }, seed);
  await click("Unit 2", "button"); await sleep(500);
  const tabs = [["Today", "Start the day"], ["Planner", "Plan other days"], ["Rotations", "Rotations"], ["Roster", "Roster and absences"], ["Apparatus", "Stations and apparatus"], ["Settings", "Settings"], ["Under the Hood", "Under the Hood"]];
  for (const [tab, sec] of tabs) {
    await click("^\\s*\\S*\\s*" + tab + "\\s*$"); await sleep(250);
    check(!!(await page.$('button[aria-label="Help"]')), `? visible on ${tab}`);
    await page.click('button[aria-label="Help"]'); await sleep(250);
    const marked = await page.evaluate(() => { const el = [...document.querySelectorAll("button[aria-expanded]")].find((b) => /THIS SCREEN/.test(b.innerText)); return el ? el.innerText.replace(/THIS SCREEN/, "").trim().replace(/\s*[+–]$/, "") : null; });
    check(marked === sec, `help on ${tab} opens "${marked}" (expected "${sec}")`);
    await click("^\\s*✕\\s*$", ".fade-in button"); await sleep(150);
  }
  // toggle quick/full + persistence
  await page.click('button[aria-label="Help"]'); await sleep(200);
  const quickText = await page.evaluate(() => document.body.innerText);
  await click("^Full$"); await sleep(200);
  const fullText = await page.evaluate(() => document.body.innerText);
  check(fullText.length > quickText.length && /Open the full guide/.test(fullText), "Full toggle shows longer text and the full-guide PDF link");
  const hrefFull = await page.evaluate(() => [...document.querySelectorAll("a")].find((a) => /full guide/.test(a.innerText))?.href);
  await click("^Quick$"); await sleep(200);
  const hrefQuick = await page.evaluate(() => [...document.querySelectorAll("a")].find((a) => /cheat sheet/.test(a.innerText))?.href);
  check(/HHFD-Full-Guide\.pdf$/.test(hrefFull) && /HHFD-Quick-Guide\.pdf$/.test(hrefQuick), "PDF links: " + hrefQuick.split("/").pop() + " / " + hrefFull.split("/").pop());
  await click("^Full$"); await click("^Close$"); await sleep(150);
  await page.reload({ waitUntil: "networkidle0" }); await page.click('button[aria-label="Help"]'); await sleep(250);
  check(await page.evaluate(() => /Open the full guide/.test(document.body.innerText)), "Full/Quick choice is remembered after reload");
  // PDFs are really served as PDFs
  for (const u of [hrefQuick, hrefFull]) { const r = await page.evaluate(async (u) => { const x = await fetch(u); const buf = new Uint8Array(await x.arrayBuffer()); return { s: x.status, ct: x.headers.get("content-type"), head: String.fromCharCode(...buf.slice(0, 5)), n: buf.length }; }, u); check(r.s === 200 && /pdf/.test(r.ct) && r.head === "%PDF-", `${u.split("/").pop()} served: ${r.s} ${r.ct} ${r.head} ${r.n} bytes`); }
  // offline
  await page.evaluate(() => navigator.serviceWorker.ready); await sleep(1500);
  await page.setOfflineMode(true);
  const off = await page.evaluate(async (u) => { try { const x = await fetch(u); return x.status; } catch (e) { return "fail:" + e.message; } }, hrefFull);
  check(off === 200, "full guide PDF opens with the network OFF (offline cache): " + off);
  await page.setOfflineMode(false);
  // phone: button must not cover the page / no sideways scroll
  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  await page.reload({ waitUntil: "networkidle0" }); await page.click('button[aria-label="Help"]'); await sleep(300);
  const sw = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, w: innerWidth, modalW: document.querySelector(".fade-in").getBoundingClientRect().width }));
  check(sw.sw <= sw.w + 1 && sw.modalW <= 390, `phone: no sideways scroll, panel width ${Math.round(sw.modalW)}px`);
  await page.screenshot({ path: "test/shots/help-phone.png" });
  check(errs.length === 0, "no console/page errors " + errs.join(" ; "));
  await b.close(); console.log(fails ? "FAILED " + fails : "ALL HELP CHECKS PASSED"); process.exit(fails ? 1 : 0);
})();
