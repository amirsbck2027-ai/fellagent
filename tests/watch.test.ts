/** The watcher: GitHub's lookout, a quiet lookout, and coming back after a gap. */
import { describe, expect, it, vi } from "vitest";
vi.mock("../worker/db", async (real) => { const m: any = await real(); return { ...m, prepare: async (env: any) => { await (env.made ??= m.build(env)); } }; });
import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { phone, world } from "./world";
const MIN = 60000, HOUR = 60 * MIN;

/** The real script, with a pretend Fella and a pretend GitHub that remembers its issues. */
function lookout() {
  const d = mkdtempSync(join(tmpdir(), "look-")), sh = (n: string, t: string) => { writeFileSync(join(d, n), t); chmodSync(join(d, n), 0o755); }; writeFileSync(join(d, "issues.json"), "[]"); writeFileSync(join(d, "log"), "");
  sh("gh", `#!/usr/bin/env node
const fs = require("fs"), a = process.argv.slice(3), f = "${d}/issues.json", l = JSON.parse(fs.readFileSync(f)), x = a[0] === "-X" ? a[2] : a[0], v = Object.fromEntries(a.flatMap((y, i) => a[i - 1] === "-f" ? [[y.slice(0, y.indexOf("=")), y.slice(y.indexOf("=") + 1)]] : [])); fs.appendFileSync("${d}/log", x + " " + JSON.stringify(v) + "\\n");
if (fs.existsSync("${d}/ghdown")) process.exit(1);
if (x.includes("?")) console.log(JSON.stringify(l.filter((i) => i.state === "open")));
else if (x.endsWith("/issues")) { l.push({ number: l.length + 1, state: "open", created_at: new Date(Date.now() - 19 * 60000).toISOString(), ...v }); fs.writeFileSync(f, JSON.stringify(l)); }
else if (v.state) { l[Number(x.split("/").pop()) - 1].state = v.state; fs.writeFileSync(f, JSON.stringify(l)); }`);
  sh("curl", `#!/usr/bin/env bash\nn=$(cat ${d}/n 2>/dev/null || echo 0); echo $((n+1)) > ${d}/n; sed -n "$((n+1))p" ${d}/answers | tr -d '\\n'`);
  return { run: (...answers: string[]) => { writeFileSync(join(d, "answers"), answers.join("\n") + "\n"); writeFileSync(join(d, "n"), "0"); const r = spawnSync("bash", [".github/watch.sh"], { env: { ...process.env, PATH: `${d}:${process.env.PATH}`, PAUSE: "0", REPO: "me/app", OWNER: "me" }, encoding: "utf8" }); return r.status; }, issues: () => JSON.parse(readFileSync(join(d, "issues.json"), "utf8")), log: () => readFileSync(join(d, "log"), "utf8"), ghDown: () => writeFileSync(join(d, "ghdown"), "") };
}
const OK = '{"ok":true}', NO = '{"ok":false}';
describe("GitHub's lookout", () => {
  it("opens one issue and closes it once", () => {
    const w = lookout(); expect(w.run(OK)).toBe(0); expect(w.issues()).toEqual([]);
    expect(w.run(NO, "", NO)).toBe(1); expect(w.run(NO, NO, NO)).toBe(1); expect(w.issues().length).toBe(1); expect(w.issues()[0].body).toMatch(/^@me Fella isn't answering/);
    expect(w.run(OK)).toBe(0); expect(w.issues()[0].state).toBe("closed"); expect(w.log()).toMatch(/answers again, after about 19 minutes/); expect(w.run(OK)).toBe(0); expect(w.log().match(/answers again, after/g)!.length).toBe(1);
  });
  it("one slow answer isn't an outage, and GitHub's own trouble opens nothing", () => { const w = lookout(); expect(w.run("", NO, OK)).toBe(0); expect(w.issues()).toEqual([]); w.ghDown(); expect(w.run(NO, NO, NO)).toBe(1); expect(w.issues()).toEqual([]); });
  it("may write issues and nothing else, and has no key", () => { const y = readFileSync(".github/workflows/watch.yml", "utf8"); expect(y).not.toMatch(/secrets\./); expect(y.match(/: write/g)).toEqual([": write"]); });
});

describe("Fella's side", () => {
  const at = (s: string) => Date.parse(s), push = async (w: any) => { const p = await phone(); await w.api("push", p.sub); const got: any[] = []; w.net.set("https://web.push.apple.com", async (r: Request) => { got.push(await p.read(new Uint8Array(await r.arrayBuffer()))); return new Response("", { status: 201 }); }); return got; };
  it("says once that GitHub went quiet, forgets it when GitHub is back, and doesn't guess when GitHub gives no answer", async () => {
    const w = await world({ REPO: "me/app" } as any); await w.signIn(); const got = await push(w); let ran = at("2026-12-31T02:00:00Z"), code = 200; w.net.set("https://api.github.com/repos/me/app/actions/workflows/watch.yml", () => Response.json({ workflow_runs: [{ updated_at: new Date(ran).toISOString() }] }, { status: code }));
    const hour = async (s: string) => { const t = at(s); await w.tick(t); }; await hour("2026-12-31T03:13:00Z"); expect(got.length).toBe(0);
    await hour("2026-12-31T05:13:00Z"); expect(got.map((x) => x.title)).toEqual(["My lookout went quiet"]); await hour("2026-12-31T06:13:00Z"); expect(got.length).toBe(1);
    code = 403; await hour("2026-12-31T07:13:00Z"); expect(got.length).toBe(1); code = 200; ran = at("2026-12-31T08:10:00Z"); await hour("2026-12-31T08:13:00Z"); await hour("2026-12-31T11:13:00Z"); expect(got.length).toBe(2);
  });
  it("after a gap he checks every site at once and says only what he knows", async () => {
    const w = await world(); await w.signIn(); const got = await push(w), hits: string[] = []; for (const u of ["https://a.test", "https://b.test"]) w.net.set(u, () => { hits.push(u); return new Response("fine"); });
    const a = await w.add({ name: "Aa", url: "https://a.test", every: 60 }), b = await w.add({ name: "Bb", url: "https://b.test", every: 60 }); hits.length = 0; const t = Date.now(); await w.tick(t); expect(hits).toEqual([]); expect((await w.api("gone")).to).toBe(0);
    await w.tick(t + 4 * MIN, true); expect(hits).toEqual([]); // four minutes is not a gap
    w.db.prepare("update sites set beat_at = ? where id = ?").run(t + 3 * MIN, a.id); w.db.prepare("insert into meta (k, v) values (?, '1')").run(`heard:web:${b.id}`);
    await w.tick(t + 23 * MIN, true); expect([...hits].sort()).toEqual(["https://a.test", "https://b.test"]); expect(got.map((x) => [x.title, x.url])).toContainEqual(["I'm back", "/back"]); expect(got.at(-1).body).toMatch(/19 minutes/); await w.tick(t + 23 * MIN + 1000); // the test database takes one batch at a time
    let g = await w.api("gone"); expect(g.to - g.from).toBe(19 * MIN); expect(g.sites.map((s: any) => [s.name, s.looked, s.counts, s.again, s.maybe])).toEqual([["Aa", true, true, false, false], ["Bb", true, false, false, true]]);
    w.db.prepare("update sites set beat_at = ? where id = ?").run(t + 24 * MIN, a.id); g = await w.api("gone"); expect(g.sites[0].again).toBe(true); await w.tick(t + 24 * MIN); expect(got.filter((x) => x.title === "I'm back").length).toBe(1);
  });
  it("the address for the second lookout is made once, stays the same, and only the owner sees it", async () => { const w = await world(); expect((await w.api("lookouts")).status).toBe(401); await w.signIn(); const x = await w.api("lookouts"); expect(x.address).toMatch(/^https:\/\/fella\.test\/api\/up\/[\w-]{30,}$/); expect((await w.api("lookouts")).address).toBe(x.address); });
});
describe("the page for when he's down", () => {
  it("has rules of its own, runs only its own file, and is kept on the phone", () => { const h = readFileSync("public/_headers", "utf8"), page = readFileSync("public/down.html", "utf8"); expect(h.split("/down\n")[0]).toMatch(/connect-src 'self';/); expect(h.match(/! Content-Security-Policy/g)!.length).toBe(2); expect(page).not.toMatch(/<style|style=|onclick|<script>/); expect(readFileSync("public/sw.js", "utf8")).toMatch(/"\/down", "\/down\.css", "\/down\.js"/); });
});
