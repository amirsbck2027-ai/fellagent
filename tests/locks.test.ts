/** The locks: who may write what, a deploy that shows no key to a branch, and a bad version that goes back by itself. */
import { beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("../worker/db", async (real) => { const m: any = await real(); return { ...m, prepare: async (env: any) => { await (env.made ??= m.build(env)); } }; });
import { chmodSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { world } from "./world";
import { needYes, answerCard } from "../worker/locked/cards";
import { forgetUp, up } from "../worker/up";

const code = readdirSync("worker").filter((f) => f.endsWith(".ts")).map((f) => [f, readFileSync(`worker/${f}`, "utf8")] as const);
describe("only worker/locked may touch the locks", () => {
  it("no other file writes sign-ins, logins, yes cards, spending or settings", () => {
    const bad = code.flatMap(([f, s]) => [...s.matchAll(/\b(insert\s+(?:or\s+\w+\s+)?into|replace\s+into|update|delete\s+from)\s+["'`]?(sessions|passkeys|logins|actions|usage|ledger)\b/gi)].map((m) => `${f}: ${m[0]}`)
      .concat([...s.matchAll(/setMeta\(\s*[\w.]+,\s*["'`]settings["'`]|values\s*\(\s*'settings'/g)].map((m) => `${f}: ${m[0]}`)));
    expect(bad).toEqual([]);
  });
  it("no other file sees the owner key, or builds a table's name for a write out of a list with a locked table in it", () => {
    expect(code.filter(([f, s]) => f !== "db.ts" && /OWNER_KEY(?! isn't set)/.test(s)).map(([f]) => f)).toEqual([]);
    for (const [f, s] of code) for (const m of s.matchAll(/\[((?:"\w+",?\s*)+)\]\.map\(\(t\) => env\.DB\.prepare\(`delete/g)) expect(m[1], f).not.toMatch(/"(sessions|passkeys|logins|actions|usage|ledger)"/);
  });
  it("a card nobody knows can't be made, and an answer counts once", async () => {
    const w = await world(); await w.signIn(); await expect(needYes(w.env, { type: "wipe" as any, target: "x", say: "x" })).rejects.toThrow(/no such card/);
    const id = await needYes(w.env, { type: "mute", target: "x", say: "Quiet" }); expect(w.row("select state from actions where id = ?", id).state).toBe("waiting");
    expect(await answerCard(w.env, id, true)).toBeTruthy(); expect(await answerCard(w.env, id, true)).toBeNull(); expect(await answerCard(w.env, 999, true)).toBeNull();
  });
});

describe("the deploy file", () => {
  const y = readFileSync(".github/workflows/deploy.yml", "utf8"), [head, live] = y.split(/^  live:$/m);
  it("the job that runs on every branch sees no key at all", () => { expect(head).toMatch(/^  test:$/m); expect(head).not.toMatch(/secrets\.|environment:/); });
  it("the job with the keys runs only on the live branch, after the tests", () => { expect(live).toMatch(/needs: test/); expect(live).toMatch(/if: github\.ref_name == github\.event\.repository\.default_branch/); expect(live).toMatch(/environment: live/); expect(live.split("steps:")[0]).not.toMatch(/secrets\./); });
});

/** The real script, with a pretend wrangler and a pretend internet. */
function golive(answers: { now: string; tried?: string; back?: string; deploy?: number; before?: string; rollback?: number }) {
  const d = mkdtempSync(join(tmpdir(), "live-")), log = join(d, "log"), sh = (n: string, t: string) => { writeFileSync(join(d, n), `#!/usr/bin/env bash\n${t}`); chmodSync(join(d, n), 0o755); }; writeFileSync(log, "");
  sh("npx", `shift; echo "$1 $2 $3" >> ${log}\ncase "$1" in deployments) if [ -f ${d}/new ]; then echo '{"versions":[{"version_id":"new-1","percentage":100}]}'; exit; fi; echo '${answers.before ?? '{"versions":[{"version_id":"old-1","percentage":100}]}'}';; deploy) touch ${d}/new; exit ${answers.deploy ?? 0};; rollback) touch ${d}/back; exit ${answers.rollback ?? 0};; esac`);
  sh("curl", `u="\${@: -1}"; case "$u" in */api/me) echo '{"ready":true}';; */api/tried) echo '${answers.tried ?? '{"v":"new-1","ok":true}'}';; *) if [ -f ${d}/back ]; then echo '${answers.back ?? '{"ok":true}'}'; else echo '${answers.now}'; fi;; esac`);
  const r = spawnSync("bash", [".github/live.sh", "keys.json"], { env: { ...process.env, PATH: `${d}:${process.env.PATH}`, PAUSE: "0", TRIES: "6" }, encoding: "utf8" }); return { code: r.status, out: r.stdout, did: readFileSync(log, "utf8") };
}
describe("going live", () => {
  it("a good version stays", () => { const r = golive({ now: '{"ok":true}' }); expect(r.code).toBe(0); expect(r.did).not.toMatch(/rollback/); expect(r.out).toMatch(/Live at https/); });
  it("a broken one goes back by itself, and the run fails so the owner hears", () => { const r = golive({ now: '{"ok":false}' }); expect(r.code).toBe(1); expect(r.did).toMatch(/rollback old-1 -y/); expect(r.out).toMatch(/one before is live again/); });
  it("says so when going back didn't help, failed, or wasn't possible", () => {
    expect(golive({ now: "", back: "" }).out).toMatch(/still doesn't answer well/); expect(golive({ now: "", rollback: 1 }).out).toMatch(/going back failed/); const r = golive({ now: "", before: "nothing" }); expect(r.did).not.toMatch(/rollback/); expect(r.code).toBe(1);
  });
  it("goes back when the first minute goes badly, when it never comes, and doesn't take the old version's word for it", () => { for (const tried of ['{"v":"new-1","ok":false}', '{"v":"new-1","ok":null}', '{"v":"old-1","ok":true}', ""]) { const r = golive({ now: '{"ok":true}', tried }); expect(r.code, tried).toBe(1); expect(r.did).toMatch(/rollback old-1 -y/); } });
  it("a deploy that never happened changes nothing", () => { const r = golive({ now: "", deploy: 1 }); expect(r.code).toBe(1); expect(r.did).not.toMatch(/rollback/); });
});

describe("/api/up", () => {
  beforeEach(forgetUp);
  const see = async (w: any, p = "up") => { const r = await w.raw(`/api/${p}`); return { status: r.status, text: await r.text(), cache: r.headers.get("cache-control") }; };
  it("is well only when the database answers and the timer ran", async () => {
    const w = await world(); await w.signIn(); expect((await see(w)).status).toBe(503); forgetUp(); await w.tick(); expect(await see(w)).toEqual({ status: 200, text: '{"ok":true}', cache: "no-store" });
    w.db.prepare("update meta set v = ? where k = 'beat'").run(String(Date.now() - 5 * 60000)); expect((await see(w)).status).toBe(200); forgetUp(); expect(await see(w)).toEqual({ status: 503, text: '{"ok":false}', cache: "no-store" });
  });
  it("a database that fails or takes too long is a no, and nothing about why is said", async () => {
    const w = await world(); await w.signIn(); await w.tick(); const real = w.env.DB; w.env.DB = { prepare: () => { throw new Error("secret detail"); } }; expect(await see(w)).toMatchObject({ status: 503, text: '{"ok":false}' });
    forgetUp(); w.env.DB = { prepare: () => ({ bind: () => ({ first: () => new Promise(() => {}) }) }) }; expect((await up(w.env, undefined, 30)).status).toBe(503); w.env.DB = real;
  });
  it("the lookout's own address notes the look, once a minute, and a wrong one looks the same as none", async () => {
    const w = await world(); await w.signIn(); await w.tick(); w.db.prepare("insert into meta (k, v) values ('lookout', 'right-token')").run(); const plain = await see(w), wrong = await see(w, "up/wrong"); expect(wrong).toEqual(plain); expect(w.row("select v from meta where k = 'looked'")).toBeUndefined();
    expect(await see(w, "up/right-token")).toEqual(plain); const at = w.row("select v from meta where k = 'looked'").v; expect(Number(at)).toBeGreaterThan(0); await see(w, "up/right-token"); expect(w.row("select v from meta where k = 'looked'").v).toBe(at);
  });
});
