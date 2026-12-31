/** Visitors, counted without cookies. A visitor is a scrambled mark that changes every day and can't be turned back into a person. */
import { all, DAY, hex, local, meta, MIN, one, run, setMeta, sha, short, token, type Env, type Site } from "./db";
const FROM: [RegExp, string][] = [[/(^|\.)google\./, "Google"], [/instagram\.com$/, "Instagram"], [/(facebook|fb)\.(com|me)$/, "Facebook"], [/tiktok\.com$/, "TikTok"], [/(whatsapp\.com|wa\.me)$/, "WhatsApp"], [/(t\.me|telegram\.(org|me))$/, "Telegram"], [/(youtube\.com|youtu\.be)$/, "YouTube"], [/(twitter|x|t)\.co(m)?$/, "X"], [/linkedin\.com$|lnkd\.in$/, "LinkedIn"], [/bing\.com$/, "Bing"]];
export function source(ref: unknown, own: string) { try { const h = new URL(String(ref)).host.replace(/^www\./, ""); if (!h || h === own) return "Straight there"; return FROM.find(([r]) => r.test(h))?.[1] ?? short(h, 40); } catch { return "Straight there"; } }
export const pageName = (p: string) => { const s = p.split(/[?#]/)[0].replace(/\/+$/, ""); if (!s) return "Front page"; const w = s.split("/").at(-1)!.replace(/\.\w+$/, "").replace(/[-_]+/g, " "); return short(w.replace(/^./, (c) => c.toUpperCase()), 40); };
async function salt(env: Env, day: string) { const v = await meta(env, "salt"); if (v.startsWith(`${day}|`)) return v; const s = `${day}|${token(18)}`; await setMeta(env, "salt", s); return s; }
const MOST = 3000;
/** One page opened by one visitor. */
export async function visit(env: Env, site: Site, req: Request, b: any, tz: string, now = Date.now()) {
  const { day, hour } = local(now, tz), ua = req.headers.get("user-agent") ?? ""; if (/bot|crawl|spider|headless|lighthouse|preview|fella/i.test(ua)) return;
  const h = hex(await sha(`${await salt(env, day)}|${site.id}|${req.headers.get("cf-connecting-ip") ?? ""}|${ua}`)).slice(0, 16), had = await one(env, "select 1 from seen where site_id = ? and day = ? and h = ?", site.id, day, h);
  if (!had && ((await one<{ n: number }>(env, "select n from visits where site_id = ? and day = ? and what = 'all' and k = ''", site.id, day))?.n ?? 0) >= MOST) return;
  const up = (what: string, k: string) => env.DB.prepare("insert into visits (site_id, day, what, k, n) values (?, ?, ?, ?, 1) on conflict (site_id, day, what, k) do update set n = n + 1").bind(site.id, day, what, k), page = pageName(String(b.place ?? "/").slice(0, 200));
  const full = !!(await one(env, "select 1 from visits where site_id = ? and day = ? and what = 'page' limit 1 offset 60", site.id, day)) && !(await one(env, "select 1 from visits where site_id = ? and day = ? and what = 'page' and k = ?", site.id, day, page));
  await env.DB.batch([env.DB.prepare("insert or replace into seen (site_id, day, h, at) values (?, ?, ?, ?)").bind(site.id, day, h, now), ...(full ? [] : [up("page", page)]), ...(had ? [] : [up("all", ""), up("hour", String(hour)), up("from", source(b.from, new URL(site.url).host.replace(/^www\./, "")))])]);
}
/** Today so far, for one site or all of them. Null until the first visitor ever. */
export async function visitors(env: Env, tz: string, site?: Pick<Site, "id" | "pic">, now = Date.now()) {
  const w = site ? " and site_id = ?" : "", a = site ? [site.id] : [], { day, hour } = local(now, tz), y = local(now - DAY, tz).day; if (!(await one(env, `select 1 from visits where 1 = 1${w} limit 1`, ...a))) return null;
  const [l, here] = await Promise.all([all(env, `select day, what, k, sum(n) n from visits where day in (?, ?)${w} group by day, what, k`, day, y, ...a), one<{ n: number }>(env, `select count(*) n from seen where day = ? and at > ?${w}`, day, now - 5 * MIN, ...a)]);
  const get = (d: string, what: string) => l.filter((x) => x.day === d && x.what === what).sort((p, q) => q.n - p.n), h = Object.fromEntries(get(day, "hour").map((x) => [x.k, x.n]));
  return { today: get(day, "all")[0]?.n ?? 0, yesterday: get(y, "all")[0]?.n ?? 0, now: here!.n, hours: Array.from({ length: hour + 1 }, (_, i) => h[i] ?? 0), from: get(day, "from").slice(0, 6).map((x) => [x.k, x.n]), pages: get(day, "page").slice(0, 6).map((x) => [x.k, x.n, x.k === "Front page" ? site?.pic ?? "" : ""]) };
}
export const forgetVisits = (env: Env, tz: string, now: number) => env.DB.batch([env.DB.prepare("delete from seen where day < ?").bind(local(now, tz).day), env.DB.prepare("delete from visits where day < ?").bind(local(now - 400 * DAY, tz).day), env.DB.prepare("delete from visits where day < ? and what <> 'all'").bind(local(now - 40 * DAY, tz).day)]);
