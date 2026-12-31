/** Mini apps for shops: each kind is made once and dressed for the shop. They run on the drafts address and keep their own data.
 *  Fella holds the rules, the owner's yes and the counts. Names, messages and orders never come here. */
import { hm, type Hours, type Kind, type Rules } from "../sites/rules";
import type { Wear } from "../sites/pages";
import { all, DAY, hex, HOUR, local, one, plural, run, settings, sha, short, token, type Env, type Site } from "./db";
import { version } from "./drafts";
import { colours, faceOf, type Look } from "./draw";
import { closed } from "./locked/personal";
import { lockUp, lookIn } from "./locked/vault";
import { factsOf, make } from "./maker";
import { payload } from "./paynow";
import { send } from "./push";

export type AppRow = { id: string; make_id: string; site_id: string; name: string; kind: Kind; rules: string; look: string; state: "draft" | "live" | "off" | "gone"; token: string; code: string; try_id: string; try_ends: number; tried: string; trial: string; counts: string; seen_at: number; hits: number; hits_day: string; big_day: string; robot: number; at: number; live_at: number };
export const KINDS: Record<Kind, string> = { queue: "Queue", bookings: "Bookings", stamps: "Stamp card", orders: "Orders", list: "Waiting list" };
const base = (env: Env) => (env.SITES_URL ?? "").replace(/\/$/, ""), A = "abcdefghijkmnpqrstuvwxyz23456789", rand = (n: number) => [...crypto.getRandomValues(new Uint8Array(n))].map((x) => A[x % 32]).join(""), num = (v: unknown, lo: number, hi: number, d: number) => (Number.isFinite(Number(v)) && v !== "" && v !== null && v !== undefined ? Math.max(lo, Math.min(hi, Math.round(Number(v)))) : d), line = (v: unknown, n: number) => short(String(v ?? "").replace(/[<>]/g, " ").replace(/\s+/g, " "), n);
const sig = async (r: string, look: string) => hex(await sha(`${r}\n${look}`)).slice(0, 16), rulesOf = (a: AppRow): Rules => JSON.parse(a.rules);
const FACE: Record<string, number> = { "thin.woff2": 300, "serif.woff2": 400, "chunky.woff2": 400, "tall.woff2": 800, "text.woff2": 700 };
export function wear(l: Pick<Look, "tint" | "kind" | "feel">): Wear { const k = colours(l.tint, l.kind, l.feel), f = faceOf(l as Look).file; return { ...k, face: f, weight: FACE[f] ?? 600 }; }

const DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"], clockOf = (h: string, m: string | undefined, ap: string | undefined, late: boolean) => { let x = Number(h); if (ap) x = (x % 12) + (/p/i.test(ap) ? 12 : 0); else if (late && x < 12 && x <= 11) x += 12; return x * 60 + Number(m ?? 0); };
/** Opening hours as a shop writes them. Only when there is one simple pattern, otherwise the owner fills it in. */
export function readHours(s: string): Hours | null {
  const t = s.toLowerCase().replace(/[–—]/g, "-").replace(/\bto\b/g, "-").replace(/\bnoon\b/g, "12pm"), span = [...t.matchAll(/(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)?\s*-\s*(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)?/g)]; if (span.length !== 1) return null; const m = span[0], to = clockOf(m[4], m[5], m[6], !m[6] && Number(m[4]) < 12), from = clockOf(m[1], m[2], m[3] ?? (m[6] && Number(m[1]) < 12 && /p/.test(m[6]) && Number(m[1]) < Number(m[4]) && Number(m[1]) < 7 ? "pm" : undefined), false); if (!(from < to) || to > 1440) return null;
  const d = (x: string) => DAYS.findIndex((y) => x.startsWith(y)), r = /\b(sun|mon|tue|wed|thu|fri|sat)\w*\s*-\s*(sun|mon|tue|wed|thu|fri|sat)\w*/.exec(t); let days: number[] = []; if (r) { for (let i = d(r[1]), n = 0; n < 7; i = (i + 1) % 7, n++) { days.push(i); if (i === d(r[2])) break; } } else days = [...new Set([...t.matchAll(/\b(sun|mon|tue|wed|thu|fri|sat)/g)].map((x) => d(x[1])))]; const shut = /clos\w*(?: on)?\s+(sun|mon|tue|wed|thu|fri|sat)/.exec(t); if (shut) days = (r ? days : [0, 1, 2, 3, 4, 5, 6]).filter((x) => x !== d(shut[1])); if (!days.length) { if (/[a-z]{3,}/.test(t.replace(/daily|every ?day|open|am|pm|hours/g, ""))) return null; days = [0, 1, 2, 3, 4, 5, 6]; } return { days: days.sort((a, b) => a - b), from, to };
}
const cents = (s: unknown) => { const m = /(\d{1,4})(?:[.,](\d{1,2}))?/.exec(String(s ?? "").replace(/,(?=\d{3})/g, "")); return m ? Number(m[1]) * 100 + Number((m[2] ?? "0").padEnd(2, "0")) : 0; };
/** Everything is put in range here, whatever was sent. */
export function tidy(b: any, was: Rules): Rules {
  const h = b.hours ?? was.hours, days = [...new Set<number>((Array.isArray(h.days) ? h.days : was.hours.days).map(Number).filter((x: number) => x >= 0 && x <= 6 && Number.isInteger(x)))].sort((x, y) => x - y), from = num(h.from, 0, 1380, was.hours.from), to = num(h.to, 60, 1440, was.hours.to); if (!days.length) throw new Error("Pick at least one day."); if (to <= from) throw new Error("It has to close after it opens.");
  let pay = "paynow" in b ? String(b.paynow ?? "").replace(/[\s+-]/g, "").toUpperCase() : was.paynow; if (/^\d{8}$/.test(pay)) pay = `65${pay}`; if (pay) try { payload(pay, 100, "A", 2026); } catch { throw new Error("That isn't a Singapore mobile number or a business number (UEN)."); }
  const names = new Set<string>(), items = Array.isArray(b.items) ? b.items.slice(0, 40).map((x: any) => ({ name: line(x?.name, 60), cents: num(x?.cents, 0, 100000, 0) })).filter((x: any) => x.name && x.cents > 0 && !names.has(x.name) && names.add(x.name)) : was.items;
  return { hours: { days, from, to }, chairs: num(b.chairs, 1, 12, was.chairs), mins: num(b.mins, 5, 240, was.mins), stop: num(b.stop, 0, 180, was.stop), askName: typeof b.askName === "boolean" ? b.askName : was.askName, ahead: num(b.ahead, 1, 28, was.ahead), need: num(b.need, 3, 12, was.need), gift: line(b.gift ?? was.gift, 60) || "anything on the menu", gap: num(b.gap, 1, 24, was.gap), paynow: pay, items, ready: num(b.ready, 5, 120, was.ready) };
}
const NONE: Rules = { hours: { days: [1, 2, 3, 4, 5, 6], from: 600, to: 1200 }, chairs: 1, mins: 30, stop: 30, askName: false, ahead: 14, need: 9, gift: "anything on the menu", gap: 3, paynow: "", items: [], ready: 15 };
/** A connected site that holds personal details never gets one. */
async function owns(env: Env, a: { make?: string; site?: string }): Promise<{ make: string; site: string; name: string }> {
  if (a.make) { const m = await make(env, a.make); if (!m || m.gone_at) throw new Error("That website is gone."); const s = m.site_id ? await one<Site>(env, "select * from sites where id = ?", m.site_id) : null; if (s && closed(s)) throw new Error("That site holds personal details, so I leave it alone."); return { make: m.id, site: m.site_id ?? "", name: m.name }; }
  if (a.site) { const s = await one<Site>(env, "select * from sites where id = ?", a.site); if (!s) throw new Error("That site is gone."); if (closed(s)) throw new Error("That site holds personal details, so I leave it alone."); return { make: "", site: s.id, name: s.name }; } return { make: "", site: "", name: "" };
}
export async function startApp(env: Env, b: any): Promise<{ id: string }> {
  const kind = b.kind as Kind; if (!KINDS[kind]) throw new Error("Pick one of them."); const o = await owns(env, b), name = line(b.name, 50) || o.name; if (!name) throw new Error("What's the shop called?"); if (((await one<{ n: number }>(env, "select count(*) n from apps where state <> 'gone'"))?.n ?? 0) >= 60) throw new Error("That's 60 mini apps. Delete one you don't use first.");
  const r: Rules & { known?: string[] } = structuredClone(NONE), known: string[] = []; let look: any = { tint: "#2f6fb2", kind: "words" };
  if (o.make) { const m = (await make(env, o.make))!, f = factsOf(m), h = f.f.hours && readHours(f.f.hours.v); if (h) { r.hours = h; known.push("hours"); } r.items = f.items.filter((x) => cents(x.price)).slice(0, 40).map((x) => ({ name: line(x.name, 60), cents: cents(x.price) })); if (r.items.length) known.push("items"); const v = m.version ? await version(env, m.id, m.version) : null; if (v?.look) { const l = JSON.parse(v.look) as Look; look = { tint: l.tint, kind: l.kind, ...(l.feel ? { feel: l.feel } : {}) }; known.push("look"); } }
  const id = rand(10); await run(env, "insert into apps (id, make_id, site_id, name, kind, rules, look, at) values (?, ?, ?, ?, ?, ?, ?, ?)", id, o.make, o.site, name, kind, JSON.stringify(tidy({}, r)), JSON.stringify({ ...look, known }), Date.now()); return { id };
}
export const appRow = (env: Env, id: string) => one<AppRow>(env, "select * from apps where id = ? and state <> 'gone'", id);
const need = async (env: Env, id: string) => { const a = await appRow(env, id); if (!a) throw new Error("That mini app is gone."); return a; };
const J = (s: string) => { try { return s ? JSON.parse(s) : null; } catch { return null; } };
/** Counts, and nothing that says who. */
export const brief = (kind: Kind, c: any): string => (!c ? "Nobody yet" : kind === "queue" ? `${c.waiting} waiting now, ${c.today} today` : kind === "bookings" ? `${c.today} today, ${c.ahead} ahead` : kind === "stamps" ? `${plural(c.cards, "card")}, ${c.free} free this month` : kind === "orders" ? `${c.open} open, ${c.today} today` : `${c.waiting} on the list`);
const small = (a: AppRow) => ({ id: a.id, name: a.name, kind: a.kind, label: KINDS[a.kind], state: a.state, say: a.state === "draft" ? "Not live yet" : a.state === "off" ? "Off" : brief(a.kind, J(a.counts)), make: a.make_id, site: a.site_id });
export async function appsView(env: Env, q: { make?: string; site?: string }) { const l = await all<AppRow>(env, "select * from apps where state <> 'gone' order by state = 'live' desc, at desc limit 60"), of = q.make ? await owns(env, { make: q.make }).catch(() => null) : q.site ? await owns(env, { site: q.site }).catch(() => null) : { name: "" }; return { on: (await settings(env)).apps, name: of?.name ?? "", closed: !of, apps: l.filter((a) => (q.make ? a.make_id === q.make : q.site ? a.site_id === q.site : true)).map(small), host: !!base(env) }; }
export async function appView(env: Env, id: string) {
  const a = await appRow(env, id); if (!a) return null; const look = JSON.parse(a.look), s = await sig(a.rules, JSON.stringify({ ...look, known: undefined })), t = J(a.trial), day = local(Date.now(), "UTC").day;
  return { app: { ...small(a), rules: rulesOf(a), look, wear: wear(look), counts: J(a.counts), seen: a.seen_at, hits: a.hits_day === day ? a.hits : 0, live_at: a.live_at, known: look.known ?? [] }, sig: s, tried: a.tried === s, trial: t?.sig === s ? t : null, robot: !!a.robot, url: a.live_at ? `${base(env)}/a/${a.id}` : "", shop: a.live_at ? `${base(env)}/a/${a.id}/shop/${a.token}` : "", code: a.live_at && a.code ? ((await lookIn<{ c: string }>(env, `app:${a.id}`, a.code))?.c ?? "") : "", hours: `${hm(rulesOf(a).hours.from)} to ${hm(rulesOf(a).hours.to)}`, host: !!base(env) };
}
const fresh = async (env: Env, id: string) => { const c = String(100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000)); await run(env, "update apps set token = ?, code = ? where id = ?", rand(24), await lockUp(env, `app:${id}`, { c }), id); };
export async function appPost(env: Env, id: string, sub: string, b: any): Promise<object> {
  if (!id) return startApp(env, b); const a = await need(env, id), look = JSON.parse(a.look), at = Date.now(), yes = () => { if (b.yes !== true) throw new Error("That needs your yes."); };
  if (sub === "rules") {
    if (a.state === "live") yes(); const r = JSON.stringify(tidy(b, rulesOf(a))), l = { ...look, known: (look.known ?? []).filter((k: string) => !(k in b)) }; if (/^#[0-9a-f]{6}$/.test(String(b.tint))) { l.tint = b.tint; l.known = l.known.filter((x: string) => x !== "look"); } if (["object", "photo", "words"].includes(b.face)) l.kind = b.face; const name = "name" in b ? line(b.name, 50) || a.name : a.name;
    await run(env, "update apps set rules = ?, look = ?, name = ? where id = ?", r, JSON.stringify(l), name, id); return {};
  }
  if (sub === "try") { if (!base(env)) throw new Error("The address for mini apps isn't connected yet."); if (a.kind === "orders" && !rulesOf(a).items.length) throw new Error("Add something people can order first."); let t = a.try_id; if (!t || a.try_ends < at + 10 * 60000) { t = rand(24); await run(env, "update apps set try_id = ?, try_ends = ? where id = ?", t, at + 2 * HOUR, id); } return { url: `${base(env)}/t/${t}` }; }
  if (sub === "live") {
    yes(); if (!base(env)) throw new Error("The address for mini apps isn't connected yet."); await owns(env, { make: a.make_id, site: a.make_id ? "" : a.site_id }); const s = await sig(a.rules, JSON.stringify({ ...look, known: undefined })); if (b.sig !== s) throw new Error("It changed since you looked. Have another look first."); if (a.tried !== s) throw new Error("Try it as a customer and as the shop first."); if (!a.token) await fresh(env, id);
    await run(env, "update apps set state = 'live', live_at = case when live_at = 0 then ? else live_at end where id = ?", at, id); return {};
  }
  if (sub === "off") { yes(); await run(env, "update apps set state = 'off' where id = ? and state = 'live'", id); return {}; }
  if (sub === "on") { yes(); if (a.state !== "off" || !a.live_at) throw new Error("It isn't live yet."); await owns(env, { make: a.make_id, site: a.make_id ? "" : a.site_id }); await run(env, "update apps set state = 'live' where id = ?", id); return {}; }
  if (sub === "code") { yes(); if (!a.live_at) throw new Error("It isn't live yet."); await fresh(env, id); return {}; }
  if (sub === "delete") { yes(); await run(env, "update apps set state = 'gone', at = ?, rules = '{}', look = '{}', token = '', code = '', counts = '', trial = '', name = '' where id = ?", at, id); return {}; }
  throw new Error("Unknown action.");
}

/* The one door the other address comes through. */
const dark = (status: number) => new Response("Not here", { status, headers: { "cache-control": "no-store" } });
/** Only numbers get in, and only the ones each kind may count. */
const COUNT: Record<Kind, string[]> = { queue: ["waiting", "today", "longest"], bookings: ["today", "ahead"], stamps: ["cards", "free"], orders: ["open", "today"], list: ["waiting"] };
export async function appDoor(req: Request, env: Env, id: string): Promise<Response> {
  const trial = id.length === 24, now = Date.now(), a = await one<AppRow>(env, trial ? "select * from apps where try_id = ?" : "select * from apps where id = ?", id); if (!a) return dark(trial ? 410 : 404); if (a.state === "gone" || (trial && a.try_ends < now)) return dark(410); if (!trial && !a.live_at) return dark(404); const look = JSON.parse(a.look), S = await settings(env);
  if (req.method === "GET") { const code = a.code && !trial ? ((await lookIn<{ c: string }>(env, `app:${a.id}`, a.code))?.c ?? "") : ""; return Response.json({ id, name: a.name, kind: a.kind, rules: rulesOf(a), tz: S.tz, state: trial || (a.state === "live" && S.apps) ? "live" : "off", wear: wear(look), token: trial ? "" : a.token, code: code ? hex(await sha(`${id}:${code}`)) : "", ...(trial ? { trial: true, try: true, frame: env.APP_URL ?? "" } : {}) }, { headers: { "cache-control": "no-store" } }); }
  if (req.method !== "POST") return dark(405); const b: any = await req.json().catch(() => ({})), n = (v: unknown) => Math.max(0, Math.min(1e6, Math.round(Number(v)) || 0)), day = local(now, "UTC").day, hits = (a.hits_day === day ? a.hits : 0) + n(b.hits);
  if (trial) { if (b.trial) { const s = await sig(a.rules, JSON.stringify({ ...look, known: undefined })), ok = b.trial.ok === true && b.trial.back === true; await run(env, "update apps set trial = ?, tried = ?, robot = ? where id = ?", JSON.stringify({ sig: s, many: n(b.trial.many), ok: b.trial.ok === true, back: b.trial.back === true, why: ok ? "" : line(b.trial.why, 120) }), ok ? s : "", b.robot === true ? 1 : 0, a.id); } return Response.json({ ok: true }); }
  const c = Object.fromEntries(COUNT[a.kind].map((k) => [k, n(b.counts?.[k])])); await run(env, "update apps set counts = ?, seen_at = ?, hits = ?, hits_day = ?, robot = ? where id = ?", JSON.stringify(c), now, hits, day, b.robot === true ? 1 : 0, a.id);
  // The free plan has 100,000 requests a day for everything together.
  if (hits >= 10000 && a.big_day !== day && (await run(env, "update apps set big_day = ? where id = ? and big_day <> ?", day, a.id, day)).meta.changes) await send(env, { title: `${a.name}: a very busy ${KINDS[a.kind].toLowerCase()}`, body: `${hits.toLocaleString("en")} requests today. All your sites together get 100,000 a day for free.`, url: `/app/${a.id}`, tag: `app:${a.id}` }).catch(() => 0);
  return Response.json({ ok: true });
}
/** A deleted one is remembered for 40 days, so its place on the other address has long emptied itself. */
export const oldApps = (env: Env, now: number) => run(env, "delete from apps where state = 'gone' and at < ?", now - 40 * DAY);
