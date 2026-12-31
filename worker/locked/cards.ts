/** The yes cards. Anything on this list happens only after the owner taps Yes on the card that says exactly what it is. */
import { DAY, one, run, short, type Env } from "../db";
export const NEEDS_YES = ["rollback", "redeploy", "mute", "fixed", "paid", "routine", "remind", "code", "web", "live"] as const;
export type Need = (typeof NEEDS_YES)[number];
/** Puts a card in front of the owner. Nothing has happened yet. */
export async function needYes(env: Env, c: { type: Need; target: string; say: string; data?: string | object; hours?: number }, now = Date.now()): Promise<number> {
  if (!NEEDS_YES.includes(c.type)) throw new Error("There's no such card."); const data = c.data === undefined ? "" : typeof c.data === "string" ? c.data : JSON.stringify(c.data);
  return (await run(env, "insert into actions (type, target, hours, say, at, data) values (?, ?, ?, ?, ?, ?)", c.type, c.target, c.hours ?? 0, short(c.say, 600), now, data)).meta.last_row_id;
}
/** The owner's answer. Only the first one counts, however often it is tapped. */
export async function answerCard(env: Env, id: number, yes: boolean): Promise<any | null> {
  const x = await one(env, "select * from actions where id = ?", id); if (!x) return null; const r = await run(env, "update actions set state = ? where id = ? and state = 'waiting'", yes ? "doing" : "no", id); return r.meta.changes ? x : null;
}
export const settle = (env: Env, id: number, state: string, result: string) => run(env, "update actions set state = ?, result = ?, done_at = ? where id = ?", state, result, Date.now(), id);
export const noteCard = (env: Env, id: number, data: object) => run(env, "update actions set data = ? where id = ?", JSON.stringify(data), id);
/** A card nobody answered for a day no longer works, and what it held is dropped after two months. */
export const oldCards = (env: Env, now: number) => [env.DB.prepare("update actions set state = 'old' where state = 'waiting' and at < ?").bind(now - DAY), env.DB.prepare("update actions set data = '' where at < ?").bind(now - 60 * DAY)];
