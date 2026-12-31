/** Pictures of every site: one after each update, and one when something breaks. Always the public page, never signed in. */
import { all, DAY, HOUR, local, one, plural, run, settings, short, tell, type Env, type Site } from "./db";
import { notify } from "./notify";
export type Marks = { h: string[]; b: string[]; i: number };
/** What a visitor would miss, in one line. Things that only moved or were added don't count. */
export function missing(a: Marks, b: Marks): string {
  const has = new Set([...b.h, ...b.b].map((x) => x.toLowerCase())), h = a.h.filter((x) => !has.has(x.toLowerCase())), k = a.b.filter((x) => !has.has(x.toLowerCase()) && !h.includes(x)), n = h.length + k.length;
  if (!b.h.length && !b.b.length && !b.i && n) return "The page looks empty now"; if (a.i - b.i >= 2 && b.i <= a.i / 2 && n < 3) return `${plural(a.i - b.i, "picture is", "pictures are")} gone`; if (!n) return ""; if (n > 6 && n > (a.h.length + a.b.length) * 0.6) return "Most of the page is different now";
  const first = k[0] ?? h[0]; return `“${short(first, 34)}” is gone${n > 1 ? `, and ${plural(n - 1, "other thing", "other things")}` : ""}`;
}
export const queue = (env: Env, site: string, why: "look" | "issue" | "form", ref = 0, at = Date.now()) => run(env, "insert into shots (site_id, why, ref, at) values (?, ?, ?, ?) on conflict (site_id, why, ref) do update set at = min(at, excluded.at)", site, why, ref, at);
/** Puts away what the browser saw and says if something disappeared. */
export async function saw(env: Env, site: Site, x: { pic: string; full: string; words: Marks; apart: number }, now = Date.now()) {
  const s = await settings(env), day = local(now, s.tz).day, last = await one(env, "select * from looks where site_id = ? order by at desc limit 1", site.id), old: Marks | null = last?.words ? JSON.parse(last.words) : null, gone = old ? missing(old, x.words) : "", diff = gone || (x.apart > 0.3 ? "It looks different" : "");
  await run(env, "update sites set pic = ?, full = ? where id = ?", x.pic, x.full, site.id);
  // The same page again: keep one picture a day.
  if (last && !diff && last.day === day) await run(env, "update looks set at = ?, pic = ?, words = ? where id = ?", now, x.pic, JSON.stringify(x.words), last.id);
  else await run(env, "insert into looks (site_id, day, at, pic, was, words, diff) values (?, ?, ?, ?, ?, ?, ?)", site.id, day, now, x.pic, last?.pic ?? "", JSON.stringify(x.words), diff);
  if (gone) await notify(env, { site, kind: "changed", level: "important", title: `${site.name} changed`, body: `${gone}. Have a look.`, url: `/changed/${site.id}` }, now);
}
/** One thing for the browser each minute, so it never gets in the way of the owner's own work. */
export async function pictures(env: Env, now = Date.now()) {
  const x = await one(env, "select * from shots where at <= ? order by why = 'look', at limit 1", now); if (!x) return; const site = await one<Site>(env, "select * from sites where id = ?", x.site_id);
  if (!site || x.tries >= 3 || now - x.at > DAY) return run(env, "delete from shots where id = ?", x.id);
  await run(env, "update shots set tries = tries + 1, at = ? where id = ?", now + (x.tries + 1) * 10 * 60000, x.id); const r = await tell(env, "/look", { site: site.id, why: x.why, ref: x.ref }); if (r.later) await run(env, "update shots set tries = tries - 1, at = ? where id = ?", now + 5 * 60000, x.id); else await run(env, "delete from shots where id = ?", x.id);
}
/** Once a night, a picture of every site that didn't get one today. */
export async function nightly(env: Env, day: string, now: number) { for (const s of await all(env, "select id from sites where off = 0 and id not in (select site_id from looks where day = ? and at > ?) limit 24", day, now - 20 * HOUR)) await queue(env, s.id, "look", 0, now); }
/** Pictures nothing points at any more. */
export async function stalePics(env: Env, now: number): Promise<string[]> {
  await run(env, "delete from looks where at < ? and id not in (select max(id) from looks group by site_id)", now - 45 * DAY);
  return (await all(env, `select f.id from files f where f.by = 'pic' and f.at < ? and not exists (select 1 from sites where pic = f.id or full = f.id or replace(pic, '-p', '-l') = f.id) and not exists (select 1 from looks where pic = f.id or was = f.id or replace(pic, '-p', '-l') = f.id) and not exists (select 1 from requests where pic = f.id or photo = f.id) and not exists (select 1 from issues where pic = f.id or good = f.id) order by f.at limit 60`, now - 30 * DAY)).map((x) => x.id);
}
