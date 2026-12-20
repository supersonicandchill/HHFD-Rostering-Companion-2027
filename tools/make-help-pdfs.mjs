// usage: node tools/make-help-pdfs.mjs <shots-dir> <out-dir>   (shots must be made from the FICTIONAL demo roster)
import fs from "fs"; import path from "path"; import { createRequire } from "module"; import { pathToFileURL } from "url";
const require = createRequire("/tmp/claude-0/s/964090565871/scratchpad/audit/");
const puppeteer = require("puppeteer-core");
const { PARTS, SECTIONS } = await import(pathToFileURL(path.resolve("src/help/content.js")).href);
const [SHOTS, OUT] = process.argv.slice(2); fs.mkdirSync(OUT, { recursive: true });
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const logo = "data:image/png;base64," + fs.readFileSync("public/logo.png").toString("base64");
const img = (id) => "data:image/png;base64," + fs.readFileSync(path.join(SHOTS, id + ".png")).toString("base64");
const CSS = `
@page{size:8.5in 11in;margin:0}
*{box-sizing:border-box}
html{background:#F5F4EF}
table.pg{width:100%;border-collapse:collapse}table.pg td{padding:0}.sp{height:1in}.in{padding:0 1in}
body{margin:0;font-family:Helvetica,Arial,sans-serif;color:#1A1A2E;background:#F5F4EF;-webkit-print-color-adjust:exact;print-color-adjust:exact}
h1{color:#2B3A52;margin:0;font-size:22pt;letter-spacing:.3px}
.top{display:flex;align-items:center;gap:12px;border-bottom:3px solid #D4860B;padding-bottom:8px;margin-bottom:12px}
.top img{width:46px;height:46px}.sub{color:#444B5F;font-size:10pt;margin-top:2px}
.part{color:#3D7A6F;font-weight:900;text-transform:uppercase;letter-spacing:1.2px;font-size:9.5pt;margin:10px 0 2px}
.part,.psub{break-after:avoid}
.psub{color:#444B5F;font-size:9pt;margin-bottom:6px}
h2{color:#2B3A52;font-size:11pt;margin:0 0 3px}
p{margin:0 0 3px;font-size:9pt;line-height:1.33}
.sec{break-inside:avoid;margin-bottom:6px;display:flex;gap:12px;align-items:flex-start}.sec .txt{flex:1;min-width:0}.sec .fig{width:2.6in;flex:none}.sec.noimg .txt{flex:1}
.shot{border:1px solid #BDB8A5;border-radius:6px;overflow:hidden;background:#fff}
.shot img{display:block;width:100%}
.cap{font-size:7.8pt;color:#444B5F;margin-top:3px;line-height:1.3}
/* quick sheet */
.q{column-count:2;column-gap:.3in;font-size:9.1pt}
.q .qs{break-inside:avoid;margin-bottom:6px}
.q h3{margin:0 0 2px;font-size:10pt;color:#2B3A52}
.q ol{margin:0;padding-left:14px}.q li{margin:0 0 1px;line-height:1.28}
.q .part{margin:2px 0 0;font-size:8.6pt}.q .psub{font-size:8.2pt;margin-bottom:5px}
.q .pb{break-inside:avoid}
.foot{margin-top:8px;font-size:8pt;color:#444B5F;border-top:1px solid #BDB8A5;padding-top:4px}
`;
const head = (t, s) => `<div class="top"><img src="${logo}"/><div><h1>${esc(t)}</h1><div class="sub">${esc(s)}</div></div></div>`;
const quick = `<!doctype html><html><head><meta charset="utf-8"><title>HHFD Rostering Companion - Quick Guide</title><style>${CSS}</style></head><body><table class="pg"><thead><tr><td><div class="sp"></div></td></tr></thead><tfoot><tr><td><div class="sp"></div></td></tr></tfoot><tbody><tr><td><div class="in">
${head("HHFD Rostering Companion", "Quick guide · the ? button in the app opens this too")}
<div class="q">${PARTS.map((p) => `<div class="pb"><div class="part">${esc(p.title)}</div><div class="psub">${esc(p.sub)}</div></div>` +
  SECTIONS.filter((s) => s.part === p.id).map((s) => `<div class="qs"><h3>${esc(s.title)}</h3><ol>${s.quick.map((l) => `<li>${esc(l)}</li>`).join("")}</ol></div>`).join("")).join("")}</div>
<div class="foot">Data stays on each device unless Shared data is on. Back up under Under the Hood → Data. Full guide: tap ? → Full.</div></div></td></tr></tbody></table></body></html>`;
const full = `<!doctype html><html><head><meta charset="utf-8"><title>HHFD Rostering Companion - Full Guide</title><style>${CSS}</style></head><body><table class="pg"><thead><tr><td><div class="sp"></div></td></tr></thead><tfoot><tr><td><div class="sp"></div></td></tr></tfoot><tbody><tr><td><div class="in">
${head("HHFD Rostering Companion", "Full guide · Part 1 daily use, Part 2 setup and admin")}
${PARTS.map((p) => `<div class="part">${esc(p.title)}</div><div class="psub">${esc(p.sub)}</div>` + SECTIONS.filter((s) => s.part === p.id).map((s) =>
  `<div class="sec${s.shot ? "" : " noimg"}"><div class="txt"><h2>${esc(s.title)}</h2>${s.full.map((l) => `<p>${esc(l)}</p>`).join("")}</div>${s.shot ? `<div class="fig"><div class="shot"><img src="${img(s.shot)}"/></div>${s.cap ? `<div class="cap">${esc(s.cap)}</div>` : ""}</div>` : ""}</div>`).join("")).join("")}
</div></td></tr></tbody></table></body></html>`;
const b = await puppeteer.launch({ executablePath: "/usr/bin/google-chrome", headless: "new", args: ["--no-sandbox"] });
for (const [name, html] of [["HHFD-Quick-Guide", quick], ["HHFD-Full-Guide", full]]) {
  const p = await b.newPage(); await p.setContent(html, { waitUntil: "load" });
  await p.pdf({ path: path.join(OUT, name + ".pdf"), preferCSSPageSize: true, printBackground: true }); await p.close(); console.log("wrote", name);
}
await b.close();
