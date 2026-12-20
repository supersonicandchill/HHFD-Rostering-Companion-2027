import { patcher } from "./patchlib.mjs";
const p = patcher("src/lib/importParse.js");
p.rep(`  return a === b || (a.length === 1 && b[0] === a) || (b.length === 1 && a[0] === b);`, `  if (a === b || (a.length === 1 && b[0] === a) || (b.length === 1 && a[0] === b)) return true;
  return a.length >= 3 && b.length >= 3 && a.slice(0, 3) === b.slice(0, 3); // nicknames: Andy/Andrew, Tim/Timothy`);
p.done();
