// Multi-device test: 4 separate browser profiles (separate storage) against a mock server running the real SQL.
const puppeteer = require("/tmp/claude-0/s/964090565871/scratchpad/audit/node_modules/puppeteer-core");
const fs = require("fs"); const mock = require("./mockserver.cjs"); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const check = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) fails++; };
const VIEW = "view-pass-12345", EDIT = "edit-pass-67890";
(async () => {
  const srv = await mock.start(); const b = await puppeteer.launch({ executablePath: "/usr/bin/google-chrome", headless: "new", args: ["--no-sandbox"] });
  const seed = JSON.parse(fs.readFileSync(process.argv[2], "utf8")); const errs = [];
  const T = new Date(); const ds = `${T.getFullYear()}-${String(T.getMonth() + 1).padStart(2, "0")}-${String(T.getDate()).padStart(2, "0")}`;
  const device = async (name, withSeed) => {
    const ctx = await b.createBrowserContext(); const page = await ctx.newPage(); await page.evaluateOnNewDocument(() => { try { localStorage.setItem("hhfd_ui_shift_table","1"); } catch {} });  await page.setViewport({ width: 1200, height: 1000 });
    page.on("pageerror", (e) => errs.push(name + ": " + e.message)); page.on("console", (m) => m.type() === "error" && !/503|Failed to load resource/.test(m.text()) && errs.push(name + ": " + m.text()));
    await page.goto("http://localhost:4173/", { waitUntil: "networkidle0" });
    await page.evaluate((seed, ds, withSeed) => { if (withSeed) Object.entries(seed.data).forEach(([k, v]) => localStorage.setItem(k, JSON.stringify(v))); localStorage.setItem("hhfd_active_unit", JSON.stringify("2")); localStorage.setItem("hhfd_v3_anchor", JSON.stringify({ date: ds, unit: "2" })); }, seed, ds, withSeed);
    await page.reload({ waitUntil: "networkidle0" });
    return page;
  };
  const click = (p, re, sel = "button") => p.evaluate((src, sel) => { const el = [...document.querySelectorAll(sel)].find((x) => x.offsetParent && new RegExp(src, "i").test(x.innerText)); if (el) el.click(); return !!el; }, re, sel);
  const txt = (p) => p.evaluate(() => document.body.innerText);
  const ls = (p, k) => p.evaluate((k) => JSON.parse(localStorage.getItem(k)), k);
  const sync = (p) => p.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))).then(() => sleep(900));
  const rows = async () => (await srv.db.query("select k, rev, updated_by from public.hhfd_data order by k")).rows;

  // ── A: edit device, has the data. Connect through Under the Hood.
  const A = await device("A", true);
  await click(A, "Under the Hood"); await sleep(300);
  check(/Shared data \(all devices\)/i.test(await txt(A)), "Under the Hood has the Shared data section");
  const typeInto = async (p, ph, val) => { const h = await p.$(`input[placeholder*="${ph}"]`); await h.focus(); await h.type(val); };
  await typeInto(A, "supabase.co", srv.url); await typeInto(A, "sb_publishable", "WRONG-KEY-0123456789abc");
  await A.evaluate(() => { const i = [...document.querySelectorAll('input[type="password"]')].find((x) => x.offsetParent); i.focus(); }); await A.keyboard.type(EDIT);
  await click(A, "^Connect$"); await sleep(1500);
  check(/Invalid API key|Server answered 401/.test(await txt(A)), "wrong public key is reported: " + ((await txt(A)).match(/Invalid API key|Server answered 401/) || [""])[0]);
  await click(A, "^Close$"); await sleep(200);
  // fix key
  const kbox = await A.$('input[placeholder*="sb_publishable"]'); await kbox.focus(); await A.keyboard.down("Control"); await A.keyboard.press("a"); await A.keyboard.up("Control"); await A.keyboard.type(srv.key);
  // wrong passcode first
  const pw = async (p, v) => { await p.evaluate(() => { const i = [...document.querySelectorAll('input[type="password"]')].find((x) => x.offsetParent); i.value = ""; i.focus(); }); await p.keyboard.down("Control"); await p.keyboard.press("a"); await p.keyboard.up("Control"); await p.keyboard.type(v); };
  await pw(A, "totally-wrong-pass"); await click(A, "^Connect$"); await sleep(2200);
  if (process.env.DBG) console.log("DBG after wrong pw:", JSON.stringify((await txt(A)).slice(0, 900)), JSON.stringify(await A.evaluate(() => [...document.querySelectorAll("input")].filter(i=>i.offsetParent).map(i=>i.placeholder+"="+i.value))));
  check(/passcode was not accepted/.test(await txt(A)), "wrong passcode is reported"); await click(A, "^Close$"); await sleep(200);
  await pw(A, EDIT); await click(A, "^Connect$"); await sleep(1500);
  check(/Connected with the edit passcode/.test(await txt(A)) && /Nothing has been shared yet/.test(await txt(A)), "edit passcode accepted, server empty");
  check(await click(A, "Upload this device's data"), "upload button"); await sleep(3500);
  await A.waitForSelector("nav", { timeout: 8000 }).catch(() => {}); await click(A, "Under the Hood"); await sleep(400);
  let r = await rows(); check(r.some((x) => x.k === "roster") && r.some((x) => x.k === "stations" || x.k === "anchor"), "server now holds A's data: " + r.map((x) => x.k).join(","));
  check(/Shared · editing/.test(await txt(A)), "A header pill: Shared · editing");
  const serverRoster = (await srv.db.query("select jsonb_array_length(v) n from public.hhfd_data where k='roster'")).rows[0].n; check(serverRoster === 62, "62 people stored on server (fictional roster)");
  check(!(JSON.stringify((await srv.db.query("select * from public.hhfd_codes")).rows)).includes("pass-"), "passcodes are not stored in clear text");

  // ── join links: edit link and view link made from A
  const link = (code) => A.evaluate(async (code) => { const m = await import("/assets/" + [...document.scripts].map((s) => s.src).join("").split("/assets/").pop()).catch(() => null); return null; }, code);
  // build links the same way the app does (same encoding)
  const mkLink = (code) => { const b64 = Buffer.from(JSON.stringify({ u: srv.url, k: srv.key, c: code }), "utf8").toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); return `http://localhost:4173/#join=${b64}`; };
  // also verify the app's own "Copy join link" produces a link that decodes to the same config
  await A.evaluate(() => { window.__clip = null; navigator.clipboard.writeText = (t) => { window.__clip = t; return Promise.resolve(); }; });
  await A.evaluate(() => { const i = [...document.querySelectorAll('input[placeholder*="Passcode for the link"]')][0]; i.focus(); }); await A.keyboard.type(VIEW); await click(A, "Copy join link"); await sleep(300);
  const appLink = await A.evaluate(() => window.__clip); check(appLink && appLink === mkLink(VIEW), "app's 'Copy join link' makes the expected view-passcode link");

  // ── B: brand-new empty device joins with the VIEW link
  const B = await (async () => { const ctx = await b.createBrowserContext(); const page = await ctx.newPage(); await page.evaluateOnNewDocument(() => { try { localStorage.setItem("hhfd_ui_shift_table","1"); } catch {} });  await page.setViewport({ width: 1200, height: 1000 }); page.on("pageerror", (e) => errs.push("B: " + e.message)); await page.goto("http://localhost:4173/", { waitUntil: "networkidle0" }); await page.evaluate(() => localStorage.setItem("hhfd_active_unit", JSON.stringify("1"))); await page.goto(appLink, { waitUntil: "networkidle0" }); await page.reload({ waitUntil: "networkidle0" }).catch(() => {}); return page; })();
  // reload dropped the hash, so open the link again properly
  await B.goto("about:blank"); await B.goto(appLink, { waitUntil: "networkidle0" }); await sleep(1500);
  check(/Connected with the view-only passcode/.test(await txt(B)), "B opens the view link and sees the connect dialog");
  check(!/#join=/.test(await B.evaluate(() => location.href)), "passcode link is removed from the address bar");
  check(await click(B, "Load shared data onto this device"), "B loads shared data"); await sleep(2500);
  check((await ls(B, "hhfd_v3_roster"))?.length === 62, "B now has the 62-person roster");
  check(/Shared · view only/.test(await txt(B)) && /View only\. You can look, print and copy/.test(await txt(B)), "B shows view-only pill and banner");

  // ── C: second edit device (empty) joins with the EDIT link
  const C = await (async () => { const ctx = await b.createBrowserContext(); const page = await ctx.newPage(); await page.evaluateOnNewDocument(() => { try { localStorage.setItem("hhfd_ui_shift_table","1"); } catch {} });  await page.setViewport({ width: 1200, height: 1000 }); page.on("pageerror", (e) => errs.push("C: " + e.message)); await page.goto("http://localhost:4173/", { waitUntil: "networkidle0" }); await page.evaluate(() => localStorage.setItem("hhfd_active_unit", JSON.stringify("3"))); await page.goto(mkLink(EDIT), { waitUntil: "networkidle0" }); await sleep(1500); return page; })();
  check(await click(C, "Load shared data onto this device"), "C loads shared data"); await sleep(2500);
  check((await ls(C, "hhfd_v3_roster"))?.length === 62 && /Shared · editing/.test(await txt(C)), "C has the roster and is editing");

  // ── live edit: A enters a person in one rotation cell -> appears on B and C (the rotation is now name-by-date entries)
  const idOf = (n) => seed.data.hhfd_v3_roster.find((e) => e.name === n).id;
  const setCell = (p, name) => p.select("select[data-cell]", idOf(name));
  await click(A, "Rotations"); await sleep(300);
  const cellKey = await A.evaluate(() => document.querySelector("select[data-cell]").dataset.cell); const [cDate, cSlot] = cellKey.split("|");
  const serverCell = async () => (await srv.db.query("select v #>> $1::text[] c from public.hhfd_data where k='rotations'", [`{byStation,s22,${cDate},${cSlot}}`])).rows[0]?.c;
  const cellOn = async (p) => (await ls(p, "hhfd_v3_rotations"))?.byStation?.s22?.[cDate]?.[cSlot];
  await setCell(A, "Flintstone"); await sleep(1800);
  r = await rows(); const rotRow = r.find((x) => x.k === "rotations"); check(!!rotRow && rotRow.rev >= 1, "A's new rotation entry reached the server (rev " + rotRow?.rev + ", by " + rotRow?.updated_by + ")");
  check((await serverCell()) === idOf("Flintstone"), "the server holds Flintstone in that seat on that date");
  await sync(B); await sync(C);
  check((await cellOn(B)) === idOf("Flintstone") && (await cellOn(C)) === idOf("Flintstone"), "B and C received the rotation entry after a sync");
  await click(B, "Rotations"); await sleep(300); await click(B, "^Unit 2$"); await sleep(300);
  check((await B.evaluate((k) => document.querySelector(`select[data-cell="${k}"]`)?.value, cellKey)) === idOf("Flintstone"), "B's Rotations tab shows the entry (screen refreshed from shared data)");
  check(await B.evaluate(() => [...document.querySelectorAll("select[data-cell]")].every((x) => x.disabled)), "view-only device B: every rotation cell is disabled");
  check(/View only\. Only the edit passcode/.test(await txt(B)), "view-only device B is told only the edit passcode can change rotations");

  // ── view-only device cannot write
  const before = (await rows()).find((x) => x.k === "roster").rev;
  await B.evaluate(() => { const r = JSON.parse(localStorage.getItem("hhfd_v3_roster")); r[0].name = "HACKED"; localStorage.setItem("hhfd_v3_roster", JSON.stringify(r)); });
  const direct = await B.evaluate(async (u, k) => { const cfg = JSON.parse(localStorage.getItem("hhfd_sync_cfg")); const r = await fetch(u + "/rest/v1/rpc/hhfd_push", { method: "POST", headers: { apikey: k, "Content-Type": "application/json" }, body: JSON.stringify({ p_code: cfg.code, p_k: "roster", p_v: [], p_base: 1, p_who: "b" }) }); return r.json(); }, srv.url, srv.key);
  check(direct.ok === false && direct.error === "view_only", "server rejects a write using the view passcode");
  check((await rows()).find((x) => x.k === "roster").rev === before, "roster on the server is unchanged");

  // ── conflict: C edits rotation from a stale base after A saved first
  await setCell(A, "Duck"); await sleep(1800);
  check((await serverCell()) === idOf("Duck"), "A's second edit is on the server");
  await click(C, "Rotations"); await sleep(300); await click(C, "^Unit 2$"); await sleep(300);
  await C.select(`select[data-cell="${cellKey}"]`, idOf("Zoidberg")); await sleep(2200);   // the SAME seat A just changed
  check((await serverCell()) === idOf("Duck"), "C's stale edit did NOT overwrite A's newer save");
  check(/Someone else saved first/.test(await txt(C)), "C is told someone else saved first");
  check((await cellOn(C)) === idOf("Duck"), "C now holds the newer version");

  // ── two people edit DIFFERENT seats at nearly the same time (Station 22 and Station 23 officers): nobody's edit is lost
  const nth = async (p, i) => p.evaluate((i) => document.querySelectorAll("select[data-cell]")[i].dataset.cell, i);
  const setNth = async (p, i, name) => { const k = await nth(p, i); await p.select(`select[data-cell="${k}"]`, idOf(name)); return k; };
  const srvAt = async (k) => { const [d, sl] = k.split("|"); return (await srv.db.query("select v #>> $1::text[] c from public.hhfd_data where k='rotations'", [`{byStation,s22,${d},${sl}}`])).rows[0]?.c; };
  await sleep(14500);   // let the earlier notice clear
  await click(A, "Rotations"); await sleep(300);
  const kA = await setNth(A, 1, "Hibbert"); await sleep(1800);
  check((await srvAt(kA)) === idOf("Hibbert"), "A's edit to seat 2 is on the server");
  const kC = await setNth(C, 2, "Pickles"); await sleep(3500);   // C has not polled yet, so its copy is stale
  check((await srvAt(kA)) === idOf("Hibbert") && (await srvAt(kC)) === idOf("Pickles"), "C's edit to a DIFFERENT seat merged in: the server holds both edits");
  const cRot = await ls(C, "hhfd_v3_rotations").then((r) => r.byStation.s22);
  const [dA, sA] = kA.split("|"), [dC, sC] = kC.split("|");
  check(cRot[dA][sA] === idOf("Hibbert") && cRot[dC][sC] === idOf("Pickles"), "C's own screen shows both edits");
  check(!/Someone else saved first/.test(await txt(C)), "no 'someone else saved first' warning, because nothing was lost");
  await sync(A); check((await ls(A, "hhfd_v3_rotations")).byStation.s22[dC][sC] === idOf("Pickles"), "A receives C's edit after its next sync");

  // ── offline: server down, A edits, comes back
  srv.state.down = true; await setCell(A, "Zoidberg"); await sleep(2500);
  check(/Offline/.test(await txt(A)) && /to send/.test(await txt(A)), "A shows Offline with changes waiting");
  check((await cellOn(A)) === idOf("Zoidberg"), "the edit is still saved on A's device");
  srv.state.down = false; await A.evaluate(() => window.dispatchEvent(new Event("online"))); await sleep(2500);
  check((await serverCell()) === idOf("Zoidberg"), "after reconnect, A's edit reached the server");
  check(/Shared · editing/.test(await txt(A)), "A back to Shared · editing");

  // ── persistence of unsent changes across reload while offline
  srv.state.down = true; await click(A, "Rotations"); await sleep(300); await setCell(A, "Hibbert"); await sleep(2000);
  await A.reload({ waitUntil: "networkidle0" }); srv.state.down = false; await A.evaluate(() => window.dispatchEvent(new Event("online"))); await sleep(2500);
  check((await serverCell()) === idOf("Hibbert"), "an unsent change survives a reload and is sent later");

  // ── backup import is pushed too
  // ── Disconnect
  await click(A, "Under the Hood"); await sleep(300); await click(A, "Disconnect this device"); await sleep(200); await click(A, "^Disconnect$"); await sleep(400);
  check(!(await A.evaluate(() => localStorage.getItem("hhfd_sync_cfg"))) && !/Shared · /.test(await txt(A)), "disconnect clears sharing on A");
  check((await ls(A, "hhfd_v3_roster")).length === 62, "A keeps its data after disconnect");
  check(errs.length === 0, "no page errors: " + errs.join(" | "));
  await b.close(); await srv.close(); console.log(fails ? "FAILURES: " + fails : "ALL SYNC CHECKS PASSED"); process.exit(fails ? 1 : 0);
})();
