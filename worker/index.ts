import { addPasskey, bye, challenge, checkPasskey, keyReady, keyRight, signedIn, start } from "./auth";
import { chat, draft, explain, Stop } from "./ai";
import { all, DAY, dayStart, DEFAULTS, HOUR, local, one, prepare, run, safeUrl, settings, short, token, type Env, type Settings, type Site } from "./db";
import { ingest } from "./ingest";
import { pushHost, send, vapid } from "./push";
import { report } from "./report";
import { act, check, minute } from "./watch";

const bad = (error: string, status = 400) => Response.json({ error }, { status }), ok = (x: object = {}) => Response.json({ ok: true, ...x }, { headers: { "cache-control": "no-store" } });
/** What the app may see. The signing secret is only given out on the connect page. */
const open = (s: Site) => { const { secret, pubkey, ...rest } = s; return rest; };
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 24) || "site";

function siteFields(b: any): Partial<Site> | string {
  const o: any = {};
  if ("name" in b) { o.name = short(b.name, 60); if (!o.name) return "Give the site a name."; }
  if ("url" in b) { const v = String(b.url).trim(); o.url = safeUrl(/^https?:\/\//.test(v) ? v : `https://${v}`); if (!o.url || !new URL(o.url).hostname.includes(".")) return "That address doesn't look right."; }
  for (const k of ["link", "extra_url"]) if (k in b) { o[k] = b[k] ? safeUrl(b[k]) : ""; if (b[k] && !o[k]) return "Links need to start with https://"; }
  for (const [k, n] of [["keyword", 120], ["vercel_project", 80], ["vercel_team", 80]] as const) if (k in b) o[k] = short(b[k], n);
  if ("private" in b) o.private = b.private ? 1 : 0; if ("level" in b) { if (!["all", "important", "down", "off"].includes(b.level)) return "Unknown alert level."; o.level = b.level; }
  if ("every" in b) o.every = Math.min(60, Math.max(1, Math.round(+b.every) || 5)); if ("slow_ms" in b) o.slow_ms = Math.min(15000, Math.max(500, Math.round(+b.slow_ms) || 3000));
  if ("client_id" in b) o.client_id = b.client_id ? String(b.client_id) : null; if ("mute" in b) o.muted_until = b.mute ? Date.now() + Math.min(72, Math.max(1, +b.mute)) * HOUR : 0; return o;
}
function clientFields(b: any): Record<string, unknown> | string {
  const o: any = {}; if ("name" in b) { o.name = short(b.name, 80); if (!o.name) return "Give the client a name."; }
  for (const [k, n] of [["person", 80], ["email", 120], ["phone", 40], ["notes", 2000]] as const) if (k in b) o[k] = short(b[k], n);
  if ("price" in b) { const p = Math.round(Number(b.price) * 100); if (!(p >= 0 && p < 1e10)) return "The price should be a number."; o.price = p; } if ("cycle" in b) o.cycle = ["once", "month", "year"].includes(b.cycle) ? b.cycle : "month";
  if ("paid" in b) o.paid = b.paid ? 1 : 0; if ("renews" in b) { if (b.renews && !/^\d{4}-\d\d-\d\d$/.test(b.renews)) return "That date doesn't look right."; o.renews = b.renews || ""; } return o;
}
/** Column names only ever come from the two lists above. */
const patch = (env: Env, table: "sites" | "clients", id: string, o: object) => { const k = Object.keys(o); return k.length ? run(env, `update ${table} set ${k.map((x) => `${x} = ?`).join(", ")} where id = ?`, ...Object.values(o), id) : null; };

async function home(env: Env) {
  const now = Date.now(), s = await settings(env), today = dayStart(now, s.tz);
  const [sites, issues, unread, counts, recent, checks, waiting, note, beat, clients, subs] = await Promise.all([
    all<Site>(env, "select * from sites order by name"), all(env, "select id, site_id, kind, title, explain, n, last_at from issues where state = 'open' order by last_at desc limit 50"), one<{ n: number }>(env, "select count(*) n from events where read = 0 and kind in ('message', 'urgent')"),
    all(env, "select kind, sum(n) n from events where at >= ? group by kind", today), all(env, "select id, site_id, kind, title, who, n, at, issue_id, read from events order by at desc limit 8"),
    all(env, "select site_id, at / 1800000 slot, min(ok) ok, max(ms) ms from checks where at > ? group by site_id, slot", now - DAY), all(env, "select * from actions where state = 'waiting' and at > ? order by id desc limit 3", now - DAY), one(env, "select day, text from summaries order by day desc limit 1"), one<{ v: string }>(env, "select v from meta where k = 'beat'"), all(env, "select id, name, price, cycle, paid, renews from clients order by name"), one<{ n: number }>(env, "select count(*) n from subs"),
  ]);
  return { now, sites: sites.map((x) => ({ ...open(x), day: checks.filter((c) => c.site_id === x.id).map((c) => [c.slot, c.ok, c.ms]) })), issues, unread: unread!.n, today: Object.fromEntries(counts.map((c) => [c.kind, c.n])), recent, waiting, note, beat: Number(beat?.v ?? 0), clients, phones: subs!.n, ai: !!env.DEEPSEEK_API_KEY, vercel: !!env.VERCEL_TOKEN };
}
async function site(env: Env, id: string) {
  const s = await one<Site>(env, "select * from sites where id = ?", id); if (!s) return null; const now = Date.now(), tz = (await settings(env)).tz;
  const [days, checks, issues, events] = await Promise.all([all(env, "select day, n, ok, ms from days where site_id = ? and day > ? order by day", id, local(now - 30 * DAY, tz).day), all(env, "select at, ms, ok from checks where site_id = ? and at > ? order by at", id, now - DAY), all(env, "select id, kind, title, explain, n, last_at, state from issues where site_id = ? order by state desc, last_at desc limit 10", id), all(env, "select id, site_id, kind, title, who, n, at, issue_id, read from events where site_id = ? order by at desc limit 12", id)]);
  return { site: open(s), days, checks, issues, events, today: local(now, tz).day };
}
/** Carries out something the owner has just agreed to. */
async function yes(env: Env, a: any): Promise<string> {
  if (a.type === "paid") { await run(env, "update clients set paid = 1 where id = ?", a.target); return "Marked as paid."; } if (a.type === "fixed") { await run(env, "update issues set state = 'fixed' where id = ?", Number(a.target)); return "Marked as fixed."; }
  const s = await one<Site>(env, "select * from sites where id = ?", a.target); if (!s) throw new Error("That site is gone."); if (a.type === "mute") { await run(env, "update sites set muted_until = ? where id = ?", Date.now() + a.hours * HOUR, s.id); return "Notifications are off for now."; }
  return act(env, s, a.type);
}

async function api(req: Request, env: Env, path: string[], later: (p: Promise<unknown>) => void): Promise<Response> {
  const [a, id, sub] = path, m = req.method, url = new URL(req.url); if (a === "in" && id) return ingest(req, env, id, later);
  if (m !== "GET" && (req.headers.get("origin") !== url.origin || !req.headers.get("content-type")?.startsWith("application/json"))) return bad("Open this from the app.", 403);
  const b: any = m === "GET" ? {} : await req.json().catch(() => ({})), me = await signedIn(req, env);
  if (a === "me") return ok({ in: !!me, ready: keyReady(env), passkeys: (await one<{ n: number }>(env, "select count(*) n from passkeys"))!.n });
  if (a === "login" || (a === "passkey" && !me)) {
    if (env.LIMIT_LOGIN && !(await env.LIMIT_LOGIN.limit({ key: req.headers.get("cf-connecting-ip") ?? "x" })).success) return bad("Too many tries. Wait a minute.", 429);
    if (a === "login" && m === "POST") return (await keyRight(env, b.key)) ? start(req, env) : bad(keyReady(env) ? "That isn't the right key." : "OWNER_KEY isn't set yet, or it's shorter than 12 characters.", 401);
    if (id === "options") return ok({ challenge: await challenge(env) }); if (id === "login" && m === "POST") return (await checkPasskey(env, req, b).catch(() => false)) ? start(req, env) : bad("Face ID didn't match. Use your owner key.", 401);
  }
  if (!me) return bad("Sign in first.", 401);

  switch (`${m} ${a}`) {
    case "POST logout": await run(env, "delete from sessions where hash = ?", me); return bye();
    case "GET passkey": return ok({ challenge: await challenge(env) });
    case "POST passkey": try { await addPasskey(env, req, b); return ok(); } catch { return bad("That didn't work. Try again."); }
    case "GET home": return ok(await home(env));
    case "GET site": { const s = await site(env, id); if (!s) return bad("That site is gone.", 404); if (sub === "connect") { const x = await one<Site>(env, "select id, secret, pubkey, private, beat_at, heard_at from sites where id = ?", id); return ok({ ...x, origin: url.origin }); } return ok(s); }
    case "POST site": {
      if (!id) { const o = siteFields(b); if (typeof o === "string") return bad(o); if (!o.name || !o.url) return bad("A name and an address are needed."); const n = `${slug(o.name)}-${token(3).toLowerCase().replace(/[^a-z0-9]/g, "x")}`; await run(env, "insert into sites (id, name, url, secret, pubkey, created_at) values (?, ?, ?, ?, ?, ?)", n, o.name, o.url, token(32), token(12), Date.now()); await patch(env, "sites", n, o); const s = await one<Site>(env, "select * from sites where id = ?", n); later(settings(env).then((x) => check(env, s!, x.tz))); return ok({ id: n }); }
      const s = await one<Site>(env, "select * from sites where id = ?", id); if (!s) return bad("That site is gone.", 404);
      if (sub === "check") return ok(await check(env, s, (await settings(env)).tz)); if (sub === "rotate") { await run(env, "update sites set secret = ?, pubkey = ? where id = ?", token(32), token(12), id); return ok(); }
      if (sub === "delete") { await env.DB.batch(["checks", "days", "events", "issues"].map((t) => env.DB.prepare(`delete from ${t} where site_id = ?`).bind(id)).concat(env.DB.prepare("delete from sites where id = ?").bind(id))); return ok(); }
      const o = siteFields(b); if (typeof o === "string") return bad(o); if (o.url && o.url !== s.url) Object.assign(o, { facts_at: 0, last_at: 0 }); await patch(env, "sites", id, o); return ok();
    }
    case "GET events": { const k = url.searchParams.get("kind"), before = Number(url.searchParams.get("before")) || Date.now() + DAY, l = await all(env, `select id, site_id, kind, title, body, who, n, at, issue_id, read from events where at < ?${k === "message" ? " and kind in ('message', 'urgent')" : ""} order by at desc limit 40`, before); return ok({ events: l.map((e) => ({ ...e, body: short(e.body, 160) })) }); }
    case "GET event": { const e = await one(env, "select e.*, s.name site, s.private, s.link site_link from events e left join sites s on s.id = e.site_id where e.id = ?", +id); if (!e) return bad("That message is gone.", 404); if (!e.read) await run(env, "update events set read = 1 where id = ?", +id); return ok({ event: e }); }
    case "POST event": if (sub === "draft") { try { return ok({ text: await draft(env, +id) }); } catch (e) { return bad(e instanceof Stop ? e.message : "Couldn't write one just now."); } } await run(env, "update events set read = ? where id = ?", b.read ? 1 : 0, +id); return ok();
    case "POST read": await run(env, "update events set read = 1 where read = 0"); return ok();
    case "GET issue": { const i = await one(env, "select i.*, s.name site, s.url, s.private, s.link site_link, s.vercel_project from issues i join sites s on s.id = i.site_id where i.id = ?", +id); if (!i) return bad("That problem is gone.", 404); await run(env, "update events set read = 1 where issue_id = ? and read = 0", +id); return ok({ issue: i }); }
    case "POST issue": if (sub === "explain") { try { return ok({ text: await explain(env, +id) }); } catch (e) { return bad(e instanceof Stop ? e.message : "Couldn't explain it just now."); } } await run(env, "update issues set state = ? where id = ?", b.open ? "open" : "fixed", +id); return ok();
    case "GET chat": return ok({ chat: (await all(env, "select c.*, a.say, a.state, a.result from chats c left join actions a on a.id = c.action_id order by c.id desc limit 60")).reverse() });
    case "POST chat": { if (id === "clear") { await run(env, "delete from chats"); return ok(); } const q = short(b.text, 600); if (!q) return bad("Type something first."); await chat(env, q); return ok(); }
    case "POST action": { const x = await one(env, "select * from actions where id = ?", +id), take = x && (await run(env, "update actions set state = ? where id = ? and state = 'waiting'", b.yes ? "doing" : "no", +id)); if (!take?.meta.changes) return bad("That's already been answered."); if (!b.yes) return ok(); let state = "done", result: string; try { result = await yes(env, x); } catch (e) { state = "failed"; result = short((e as Error).message, 200); } await run(env, "update actions set state = ?, result = ? where id = ?", state, result, +id); return ok({ state, result }); }
    case "POST suggest": { const t = String(b.type), s = await one<Site>(env, "select * from sites where id = ?", String(b.site)); if (!s || !["rollback", "redeploy"].includes(t)) return bad("Can't do that."); try { return ok({ result: await act(env, s, t as "rollback") }); } catch (e) { return bad(short((e as Error).message, 200)); } }
    case "GET client": { const c = await one(env, "select * from clients where id = ?", id); return c ? ok({ client: c, sites: await all(env, "select id, name, url, state from sites where client_id = ?", id), report: `${url.origin}/r/${c.token}` }) : bad("That client is gone.", 404); }
    case "POST client": {
      if (sub === "delete") { await env.DB.batch([env.DB.prepare("update sites set client_id = null where client_id = ?").bind(id), env.DB.prepare("delete from clients where id = ?").bind(id)]); return ok(); } if (sub === "newlink") { await run(env, "update clients set token = ? where id = ?", token(24), id); return ok(); }
      const o = clientFields(b); if (typeof o === "string") return bad(o); let c = id; if (!c) { if (!o.name) return bad("Give the client a name."); c = token(8); await run(env, "insert into clients (id, name, token, created_at) values (?, ?, ?, ?)", c, o.name, token(24), Date.now()); } await patch(env, "clients", c, o); if (Array.isArray(b.sites)) { await run(env, "update sites set client_id = null where client_id = ?", c); for (const s of b.sites.slice(0, 40)) await run(env, "update sites set client_id = ? where id = ?", c, String(s)); } return ok({ id: c });
    }
    case "GET settings": { const s = await settings(env), t = local(Date.now(), s.tz).day; return ok({ settings: s, usage: await all(env, "select * from usage where day > ? order by day", local(Date.now() - 30 * DAY, s.tz).day), today: t, phones: await all(env, "select endpoint, label, at from subs order by at desc"), passkeys: await all(env, "select id, label, at from passkeys order by at desc"), ai: !!env.DEEPSEEK_API_KEY, vercel: !!env.VERCEL_TOKEN, sessions: (await one<{ n: number }>(env, "select count(*) n from sessions"))!.n }); }
    case "POST settings": {
      if (id === "signout") { await run(env, "delete from sessions where hash <> ?", me); return ok(); } if (id === "passkeys") { await run(env, "delete from passkeys where id = ?", String(b.id)); return ok(); }
      const s: any = await settings(env); for (const k of Object.keys(DEFAULTS) as (keyof Settings)[]) if (k in b && typeof b[k] === typeof DEFAULTS[k]) s[k] = b[k]; for (const k of ["quietFrom", "quietTo", "summaryHour"]) s[k] = Math.min(23, Math.max(0, Math.round(s[k]))); s.cap = Math.min(5, Math.max(0, s.cap)); try { local(0, s.tz); } catch { s.tz = DEFAULTS.tz; } await run(env, "insert or replace into meta (k, v) values ('settings', ?)", JSON.stringify(s)); return ok({ settings: s });
    }
    case "GET push": return ok({ key: (await vapid(env)).pub });
    case "POST push": {
      if (id === "test") { const n = await send(env, { title: "It works", body: "You'll hear from me here when something happens.", url: "/", tag: "test" }, true); return n ? ok() : bad("No phone or laptop accepted it. Turn notifications off and on again."); } if (id === "remove") { await run(env, "delete from subs where endpoint = ?", String(b.endpoint)); return ok(); }
      if (!pushHost(b.endpoint) || !b.keys?.p256dh || !b.keys?.auth) return bad("This browser can't get notifications."); await run(env, "insert or replace into subs (endpoint, p256dh, auth, label, at) values (?, ?, ?, ?, ?)", b.endpoint, short(b.keys.p256dh, 200), short(b.keys.auth, 80), short(b.label, 40) || "Browser", Date.now()); return ok();
    }
  }
  return bad("Nothing here.", 404);
}

export default {
  async fetch(req: Request, env: Env, ctx: { waitUntil(p: Promise<unknown>): void }): Promise<Response> {
    const url = new URL(req.url), p = url.pathname.split("/").filter(Boolean).map((x) => { try { return decodeURIComponent(x); } catch { return x; } });
    try { if (p[0] === "api") { await prepare(env); return await api(req, env, p.slice(1), (x) => ctx.waitUntil(x.catch((e) => console.error("later", String(e))))); } if (p[0] === "r" && p[1]) { await prepare(env); return await report(env, p[1], url.searchParams.get("m")); } return env.ASSETS.fetch(req); }
    catch (e) { console.error(url.pathname, String((e as Error).stack ?? e)); return bad("Something went wrong on my side.", 500); }
  },
  async scheduled(_: unknown, env: Env, ctx: { waitUntil(p: Promise<unknown>): void }) { ctx.waitUntil(prepare(env).then(() => minute(env))); },
};
