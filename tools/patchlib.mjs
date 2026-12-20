import fs from "fs";
export function patcher(file) {
  let s = fs.readFileSync(file, "utf8"); let n = 0;
  return {
    rep(from, to, count = 1) {
      const parts = s.split(from);
      if (parts.length - 1 !== count) { console.error(`PATCH FAIL (${file}): expected ${count} match(es), found ${parts.length - 1} for:\n${from.slice(0, 140)}`); process.exit(1); }
      s = parts.join(to); n++;
    },
    regex(re, to, count = 1) {
      const m = s.match(re); const c = m ? m.length : 0;
      if (c !== count) { console.error(`REGEX FAIL (${file}): expected ${count}, found ${c} for ${re}`); process.exit(1); }
      s = s.replace(re, to); n++;
    },
    done() { fs.writeFileSync(file, s); console.log(`${file}: ${n} patches applied`); },
    get text() { return s; },
  };
}
