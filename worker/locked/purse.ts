/** The daily spending limits. Money is in millionths of a dollar. Everything that costs is held here before it starts, so two jobs can't both spend the last cent. */
import { local, one, run, settings, type Env } from "../db";
/** What he does by himself may use this much of the day. The rest stays for the owner's questions. */
export const ALONE = 0.7;
const today = async (env: Env, at: number) => { const s = await settings(env); return { cap: Math.round(s.cap * 1e6), day: local(at, s.tz).day, builds: s.builds }; };
export async function purse(env: Env, at = Date.now()): Promise<{ used: number; held: number; cap: number }> { const { cap, day } = await today(env, at); const x = await one<{ u: number; h: number }>(env, "select coalesce((select micro from usage where day = ?1), 0) u, coalesce((select sum(held) from ledger where day = ?1 and kind = 'ai'), 0) h", day); return { used: x?.u ?? 0, held: x?.h ?? 0, cap }; }
export type Who = { /** The job this is for. */ job?: number; /** The most that job may use. */ cap?: number; /** Nobody asked for it just now. */ alone?: boolean };
/** Sets aside the most something could cost. Returns 0 when it doesn't fit, and then nothing may start. One statement does the sum and the writing, so nothing can come in between. */
export async function hold(env: Env, most: number, w: Who = {}, at = Date.now()): Promise<number> {
  const { cap, day } = await today(env, at), r = await run(env, `insert into ledger (job_id, kind, day, held, spent, at) select ?1, 'ai', ?2, ?3, 0, ?4 where ?3 + coalesce((select micro from usage where day = ?2), 0) + coalesce((select sum(held) from ledger where day = ?2 and kind = 'ai'), 0) <= ?5 and (?6 = 0 or ?3 + coalesce((select sum(held + spent) from ledger where job_id = ?1 and kind = 'ai'), 0) <= ?6)`, w.job ?? 0, day, Math.max(1, Math.ceil(most)), at, Math.floor(cap * (w.alone ? ALONE : 1)), w.cap ?? 0);
  return r.meta.changes ? r.meta.last_row_id : 0;
}
/** Writes down what an answer from the AI really cost, and lets go of the rest. It counts for the day it began. */
export async function spend(env: Env, id: number, u: { hit: number; miss: number; out: number; micro: number }, at: number) {
  await env.DB.batch([env.DB.prepare("update ledger set held = 0, spent = ? where id = ?").bind(u.micro, id), env.DB.prepare("insert into usage (day, calls, tin, hit, tout, micro) values (?, 1, ?, ?, ?, ?) on conflict (day) do update set calls = calls + 1, tin = tin + excluded.tin, hit = hit + excluded.hit, tout = tout + excluded.tout, micro = micro + excluded.micro").bind((await today(env, at)).day, u.hit + u.miss, u.hit, u.out, u.micro)]);
}
/** Nothing was used after all. Only for an answer that says so: after a silence it stays counted. */
export const letGo = (env: Env, id: number) => run(env, "delete from ledger where id = ? and spent = 0", id);
/** One build from the owner's Claude plan. Only the number of builds is known, never what the plan has left. */
export async function holdBuild(env: Env, job = 0, at = Date.now()): Promise<number> { const { day, builds } = await today(env, at), r = await run(env, "insert into ledger (job_id, kind, day, held, spent, at) select ?1, 'build', ?2, 0, 1, ?3 where (select count(*) from ledger where day = ?2 and kind = 'build') < ?4", job, day, at, builds); return r.meta.changes ? r.meta.last_row_id : 0; }
export const dropBuild = (env: Env, id: number) => run(env, "delete from ledger where id = ? and kind = 'build'", id);
export async function buildsToday(env: Env, at = Date.now()) { const { day, builds } = await today(env, at); return { n: (await one<{ n: number }>(env, "select count(*) n from ledger where day = ? and kind = 'build'", day))!.n, of: builds }; }
export const jobSpent = async (env: Env, job: number) => (await one<{ n: number }>(env, "select coalesce(sum(held + spent), 0) n from ledger where job_id = ? and kind = 'ai'", job))!.n;
export const oldLedger = (env: Env, before: number) => env.DB.prepare("delete from ledger where at < ?").bind(before);
/** Seconds of browser time. "far" is the longer browser. */
export async function browsed(env: Env, col: "web" | "far", seconds: number) { await run(env, col === "far" ? "insert into usage (day, far) values (?, ?) on conflict (day) do update set far = far + excluded.far" : "insert into usage (day, web) values (?, ?) on conflict (day) do update set web = web + excluded.web", (await today(env, Date.now())).day, seconds); }
