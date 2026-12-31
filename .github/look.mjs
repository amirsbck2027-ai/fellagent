// Pictures of the changed screens, with made-up data: as they are now, and as they would be. Usage: look.mjs <now> <new> <out>
// It runs new code nobody has checked yet, so it is given no key, and nothing it makes is trusted further than being a picture.
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
const [now, next, out] = process.argv.slice(2).map((x) => resolve(x)), id = /^claude\/up-(\d+)$/.exec(process.env.UP ?? "")?.[1], { chromium } = createRequire(join(process.env.LOOK, "x.js"))("playwright-core"), KEY = "made up for the pictures", wait = (ms) => new Promise((r) => setTimeout(r, ms));
mkdirSync(out, { recursive: true }); const note = join(next, `upgrade/${id}.json`); if (!id || !existsSync(note)) { console.log("Nothing to look at yet"); writeFileSync(join(out, "about.json"), "{}"); process.exit(0); }
let pages = []; try { pages = (JSON.parse(readFileSync(note, "utf8")).screens ?? []).filter((x) => typeof x === "string" && /^\/[\w/-]{0,60}$/.test(x)).slice(0, 3); } catch {}
const count = (dir) => { try { const t = execFileSync("npx", ["vitest", "list", "--json"], { cwd: dir, encoding: "utf8", maxBuffer: 1e8, stdio: ["ignore", "pipe", "ignore"] }); return JSON.parse(t.slice(t.indexOf("["))).length; } catch { return 0; } };
async function run(dir, port, name) {
  writeFileSync(join(dir, "look.jsonc"), readFileSync(join(dir, "wrangler.jsonc"), "utf8").replace(/^\s*"(ai|browser|version_metadata)":.*\n/gm, "").replace(/"APP_URL": "[^"]*"/, `"APP_URL": "http://localhost:${port}"`)); writeFileSync(join(dir, ".dev.vars"), `OWNER_KEY=${KEY}\n`);
  execFileSync("npx", ["vite", "build"], { cwd: dir, stdio: "inherit" }); const w = spawn("npx", ["wrangler", "dev", "-c", "look.jsonc", "--port", String(port), "--persist-to", join(dir, ".look")], { cwd: dir, stdio: "ignore", detached: true, env: { ...process.env, CI: "1" } }), at = `http://localhost:${port}`;
  try {
    for (let i = 0; ; i++) { if (await fetch(`${at}/api/me`).then((r) => r.ok, () => false)) break; if (i > 60) throw new Error(`${name} didn't start`); await wait(1000); } let cookie = "";
    const api = async (p, b) => { const r = await fetch(`${at}/api/${p}`, { method: "POST", headers: { cookie, origin: at, "content-type": "application/json" }, body: JSON.stringify(b) }), c = r.headers.get("set-cookie"); if (c) cookie = c.split(";")[0]; return r.json(); };
    await api("login", { key: KEY }); const mk = async (n, u) => (await api("site", { name: n, url: u })).id, a = await mk("Corner Bakery", "https://example.com"), b = await mk("Harbour Physio", "https://example.org"), d = await mk("Old Town Tailor", "https://example.net");
    for (const [n, person, price, cycle, paid, s] of [["Corner Bakery", "Sam", 120, "month", true, a], ["Harbour Physio", "Robin", 900, "year", true, b], ["Old Town Tailor", "Kim", 80, "month", false, d]]) await api("client", { name: n, person, price, cycle, paid, renews: "2030-01-08", sites: [s] });
    const br = await chromium.launch({ channel: process.env.CHROME ? undefined : "chrome", executablePath: process.env.CHROME || undefined }), cx = await br.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 1.5, reducedMotion: "reduce" }), [k, v] = cookie.split(/=(.*)/s); await cx.addCookies([{ name: k, value: v, domain: "localhost", path: "/", secure: true, httpOnly: true, sameSite: "Strict" }]); const p = await cx.newPage();
    for (const [i, path] of pages.entries()) { await p.goto(at + path).catch(() => 0); await wait(2500); await p.screenshot({ path: join(out, `${name}-${i}.jpg`), type: "jpeg", quality: 72 }).catch(() => 0); } await br.close();
  } finally { try { process.kill(-w.pid); } catch {} }
}
const was = count(now), is = count(next); for (const [d, p, n] of [[now, 8801, "now"], [next, 8802, "new"]]) await run(d, p, n).catch((e) => console.log(String(e)));
writeFileSync(join(out, "about.json"), JSON.stringify({ sha: process.env.SHA, pages, tests: { n: is, fresh: Math.max(0, is - was) } })); console.log(`${pages.length} pictures, ${is} tests`); process.exit(0);
