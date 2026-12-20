// Hide / show the tab buttons other than Today and Planner. Run: node test/tabs-toggle.cjs test/demo-roster.json (app on :4173)
const puppeteer = require("/tmp/claude-0/s/964090565871/scratchpad/audit/node_modules/puppeteer-core");
const fs = require("fs"); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let bad = 0; const ok = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) bad++; };
(async () => {
  const seed = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
  const b = await puppeteer.launch({ executablePath: "/usr/bin/google-chrome", headless: "new", args: ["--no-sandbox"] });
  const page = await b.newPage(); await page.setViewport({ width: 1280, height: 900 });
  const errs = []; page.on("pageerror", (e) => errs.push(String(e))); page.on("console", (m) => m.type() === "error" && errs.push(m.text()));
  await page.goto("http://localhost:4173/", { waitUntil: "networkidle0" });
  await page.evaluate((seed) => { localStorage.clear(); Object.entries(seed.data).forEach(([k, v]) => localStorage.setItem(k, JSON.stringify(v))); localStorage.setItem("hhfd_active_unit", '"2"'); }, seed);
  await page.reload({ waitUntil: "networkidle0" }); await sleep(300);
  const tabs = () => page.evaluate(() => [...document.querySelectorAll("nav.hdr-nav button")].filter((x) => !x.dataset.tabsToggle).map((x) => x.innerText.replace(/^\S+\s/, "")));
  const click = (re) => page.evaluate((s) => { const el = [...document.querySelectorAll("nav.hdr-nav button")].find((x) => new RegExp(s).test(x.innerText)); if (el) el.click(); return !!el; }, re);
  const tog = () => page.evaluate(() => document.querySelector("[data-tabs-toggle]").innerText);
  let t = await tabs(); ok(t.join(",") === "Today,Planner,Rotations,Roster,Apparatus,Settings,Under the Hood", "starts with all 7 tabs: " + t.join(", "));
  ok(await click("Hide extra tabs"), "tapped Hide extra tabs"); await sleep(150);
  t = await tabs(); ok(t.join(",") === "Today,Planner" && /More tabs/.test(await tog()), "only Today and Planner remain, toggle now says More tabs");
  ok(await page.evaluate(() => localStorage.getItem("hhfd_ui_all_tabs")) === "0", "choice saved on this device");
  await page.reload({ waitUntil: "networkidle0" }); await sleep(300);
  t = await tabs(); ok(t.join(",") === "Today,Planner", "choice survives a reload");
  ok(await click("More tabs"), "tapped More tabs"); await sleep(150); t = await tabs(); ok(t.length === 7, "all 7 tabs back");
  await click("Rotations"); await click("Hide extra tabs"); await sleep(150);
  t = await tabs(); ok(t.join(",") === "Today,Planner,Rotations", "hiding while on Rotations keeps that one button so you can see where you are: " + t.join(", "));
  await click("Today"); await sleep(150); t = await tabs(); ok(t.join(",") === "Today,Planner", "leave it and it hides");
  ok(!(await page.evaluate(() => localStorage.getItem("hhfd_v3_ui_all_tabs"))) && !(await page.evaluate(() => Object.keys(localStorage).some((k) => k.startsWith("hhfd_v3_") && /all_tabs/.test(k)))), "the setting is not in the shared data keys");
  ok(errs.length === 0, "no console errors" + (errs.length ? ": " + errs.join("|") : ""));
  await b.close(); console.log(bad ? `\n${bad} FAILED` : "\nALL PASSED"); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error("CRASH", e); process.exit(2); });
