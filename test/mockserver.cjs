// Stand-in for Supabase's REST layer (PostgREST): POST /rest/v1/rpc/<fn> with named JSON params.
// It runs docs/shared-setup.sql on a real Postgres engine (PGlite) and calls the functions as the 'anon' role.
const http = require("http"); const fs = require("fs");
const { PGlite } = require("/tmp/claude-0/s/964090565871/scratchpad/pg/node_modules/@electric-sql/pglite");
const SIG = { hhfd_pull: ["p_code::text", "p_known::jsonb"], hhfd_push: ["p_code::text", "p_k::text", "p_v::jsonb", "p_base::bigint", "p_who::text"] };
async function start({ port = 54321, key = "sb_publishable_TESTKEY_0123456789", view = "view-pass-12345", edit = "edit-pass-67890" } = {}) {
  const db = new PGlite(); await db.exec("create role anon nologin; create role authenticated nologin;");
  await db.exec(fs.readFileSync(__dirname + "/../docs/shared-setup.sql", "utf8").replace("CHANGE-ME-VIEW-PASSCODE", view).replace("CHANGE-ME-EDIT-PASSCODE", edit));
  let q = Promise.resolve(); const state = { down: false, calls: [], badKey: 0 };
  const server = http.createServer((req, res) => {
    const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "apikey, authorization, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
    if (req.method === "OPTIONS") { res.writeHead(204, cors); return res.end(); }
    let body = ""; req.on("data", (c) => (body += c)); req.on("end", () => {
      if (state.down) { res.writeHead(503, cors); return res.end("{}"); }
      if (req.headers.apikey !== key) { state.badKey++; res.writeHead(401, { ...cors, "Content-Type": "application/json" }); return res.end(JSON.stringify({ message: "Invalid API key" })); }
      const fn = (req.url.match(/\/rest\/v1\/rpc\/(\w+)/) || [])[1];
      if (!SIG[fn]) { res.writeHead(404, { ...cors, "Content-Type": "application/json" }); return res.end(JSON.stringify({ message: "function not found" })); }
      const j = JSON.parse(body || "{}"); const names = SIG[fn].map((s) => s.split("::")[0]);
      const args = SIG[fn].map((s) => { const [n, t] = s.split("::"); const v = j[n]; return t === "jsonb" ? (v === undefined ? "{}" : JSON.stringify(v)) : v === undefined || v === null ? null : String(v); });
      state.calls.push({ fn, k: j.p_k, who: j.p_who });
      q = q.then(async () => {
        try { await db.exec("set role anon"); const r = await db.query(`select public.${fn}(${SIG[fn].map((s, i) => `$${i + 1}::${s.split("::")[1]}`).join(",")}) as r`, args); await db.exec("reset role");
          res.writeHead(200, { ...cors, "Content-Type": "application/json" }); res.end(JSON.stringify(r.rows[0].r)); }
        catch (e) { try { await db.exec("reset role"); } catch {} res.writeHead(400, { ...cors, "Content-Type": "application/json" }); res.end(JSON.stringify({ message: e.message })); }
      });
    });
  });
  await new Promise((r) => server.listen(port, r));
  return { db, state, key, url: `http://localhost:${port}`, close: () => new Promise((r) => server.close(r)) };
}
module.exports = { start };
