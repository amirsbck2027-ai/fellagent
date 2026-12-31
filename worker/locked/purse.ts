/** The daily spending limit. Money is in millionths of a dollar. */
import { local, one, run, settings, type Env } from "../db";
const today = async (env: Env, at: number) => { const s = await settings(env); return { cap: s.cap * 1e6, day: local(at, s.tz).day }; };
export async function purse(env: Env, at = Date.now()): Promise<{ used: number; cap: number }> { const { cap, day } = await today(env, at); return { used: (await one<{ micro: number }>(env, "select micro from usage where day = ?", day))?.micro ?? 0, cap }; }
/** Writes down what one answer from the AI cost. */
export async function spend(env: Env, u: { hit: number; miss: number; out: number; micro: number }, at: number) { await run(env, "insert into usage (day, calls, tin, hit, tout, micro) values (?, 1, ?, ?, ?, ?) on conflict (day) do update set calls = calls + 1, tin = tin + excluded.tin, hit = hit + excluded.hit, tout = tout + excluded.tout, micro = micro + excluded.micro", (await today(env, at)).day, u.hit + u.miss, u.hit, u.out, u.micro); }
/** Seconds of browser time. "far" is the longer browser. */
export async function browsed(env: Env, col: "web" | "far", seconds: number) { await run(env, col === "far" ? "insert into usage (day, far) values (?, ?) on conflict (day) do update set far = far + excluded.far" : "insert into usage (day, web) values (?, ?) on conflict (day) do update set web = web + excluded.web", (await today(env, Date.now())).day, seconds); }
