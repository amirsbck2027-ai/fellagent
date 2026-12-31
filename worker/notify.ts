/** Decides whether something reaches the phone now, later in one bundle, or not at all. */
import { all, HOUR, isQuiet, local, MIN, one, run, settings, type Env, type Level, type Settings, type Site } from "./db";
import { send } from "./push";
export type Alert = { site?: Pick<Site, "id" | "level" | "muted_until" | "name"> | null; kind: string; level: Level; title: string; body: string; url: string; n?: number };
export const GAP = 10 * MIN;
export function allowed(a: Alert, now: number) {
  const s = a.site; if (!s) return true; if (s.level === "off") return false; if (a.kind === "urgent") return true; if (s.muted_until > now) return false;
  return s.level === "all" || a.level === "critical" || (s.level === "important" && a.level === "important");
}
/** The next moment quiet hours are over. */
export function quietEnds(s: Settings, now: number) { let t = Math.ceil(now / (15 * MIN)) * 15 * MIN; for (let i = 0; i < 97 && isQuiet(s, local(t, s.tz).hour); i++) t += 15 * MIN; return t; }
export async function notify(env: Env, a: Alert, now = Date.now()): Promise<"sent" | "held" | "skipped"> {
  if (!allowed(a, now)) return "skipped";
  const k = `${a.site?.id ?? "all"}:${a.kind}`, critical = a.level === "critical", hold = (after: number) => run(env, "insert into held (k, title, body, url, n, after) values (?, ?, ?, ?, ?, ?)", k, a.title, a.body, a.url, a.n ?? 1, after);
  if (!critical) {
    const s = await settings(env); if (isQuiet(s, local(now, s.tz).hour)) { await hold(quietEnds(s, now)); return "held"; }
    const last = (await one<{ at: number }>(env, "select at from pushed where k = ?", k))?.at ?? 0; if (now - last < GAP) { await hold(last + GAP); return "held"; }
  }
  await run(env, "insert or replace into pushed (k, at) values (?, ?)", k, now); await send(env, { title: a.title, body: a.body, url: a.url, tag: critical ? `${k}:${now}` : k }, critical); return "sent";
}
/** Called every minute: anything held long enough goes out as one notification per site and kind. */
export async function flush(env: Env, now = Date.now()) {
  const due = await all(env, "select k, count(*) c, sum(n) n, max(id) top, title, body, url from held where k in (select k from held where after <= ?) group by k limit 5", now);
  for (const d of due) {
    await run(env, "delete from held where k = ? and id <= ?", d.k, d.top); await run(env, "insert or replace into pushed (k, at) values (?, ?)", d.k, now);
    await send(env, { title: d.title, body: d.c > 1 ? `${d.body} And ${d.c - 1} more since then.` : d.body, url: d.c > 1 ? "/inbox" : d.url, tag: d.k });
  }
}
export const tidy = (env: Env, now: number) => run(env, "delete from pushed where at < ?", now - 48 * HOUR);
