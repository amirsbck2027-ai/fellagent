import { addPasskey, bye, challenge, checkPasskey, keyReady, dropPasskey, keyRight, signedIn, signOut, signOutOthers, start } from "./locked/auth";
import { chat, draft, explain, plainly, quick, Stop } from "./ai";
import { agent, all, DAY, dayStart, DEFAULTS, HOUR, intl, local, one, owner, prepare, run, safeUrl, getMeta, setMeta, settings, short, tell, Told, token, type Env, type Settings, type Site } from "./db";
import { FAR_MONTH, farKey, farSpent } from "./far";
import { hear, hello, speak, spent, VOICES } from "./voice";
import { fault, heard, linked, own } from "./own";
import { addWeb, parts } from "./connect";
import { join, waiting } from "./waitlist";
import { called, canCall, phoneOwner, seen, twilio } from "./calls";
import { billPage, billsOf, clientApi, leads, makeBill, money, paid, paidClient, preview, request, setLead, setRequest } from "./clients";
import { formList, plan } from "./forms";
import { queue } from "./looks";
import { appKeys, teleView } from "./ring";
import { visitors, visit } from "./visits";
import { isRepo } from "./code";
import { ingest } from "./ingest";
import { serveDraft } from "./drafts";
import { liveView } from "./live";
import { careView, doorApi, locksView } from "./care";
import { makerPost, makes, view } from "./maker";
import { pushHost, send, vapid } from "./push";
import { report } from "./report";
import { answerCard, needYes, settle } from "./locked/cards";
import { saveSettings } from "./locked/settings";
import { up } from "./up";
import { trial, triedView } from "./locked/trial";
import { needView, upPost, upsView, upView } from "./locked/upgrade";
import { ideaPost, ideasLine, ideasView, tasteView } from "./ideas";
import { sentInstead, wayPost, waysView, wayView } from "./ways";
import { beginFix, fixCard, fixLive, fixPost, fixView } from "./heal";
import { botApi, botCode, botView, connect, disconnect } from "./bot";
import { asSource, binDrop, drop, dropApi, dropKeyAt, drops, endDropKey, newDropKey, setDrop } from "./drops";
import { snapPost, snapStep } from "./snap";
import { appDoor, appPost, appsView, appView } from "./apps";
import { stylePost, styles, styleView } from "./styles";
import { agree, nightView, plan as planNight, rest, shopPost, shopView } from "./shops";
import { jobsView, jobView, KINDS, startJob, stopJob } from "./jobs";
import { buildsToday, purse } from "./locked/purse";
import { goneView, lookouts } from "./lookout";
import { dropLogin, dropLogins, keep, logins } from "./locked/vault";
import { ext, MIME } from "./make";
import { act, check, minute } from "./watch";
export { Agent } from "./agent";
/** The only door for the address that shows drafts. */
export const Drafts = { async fetch(req: Request, env: Env): Promise<Response> { await prepare(env); const a = /^\/~app\/([a-z2-9]{10}|[a-z2-9]{24})$/.exec(new URL(req.url).pathname); return a ? appDoor(req, env, a[1]) : serveDraft(req, env); } };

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
  if ("repo" in b) { o.repo = String(b.repo ?? "").trim().replace(/^https:\/\/github\.com\//, "").replace(/(\.git)?\/?$/, ""); if (o.repo && !isRepo(o.repo)) return "The repository should look like name/project."; }
  if ("private" in b) o.private = b.private ? 1 : 0; if ("level" in b) { if (!["all", "important", "down", "off"].includes(b.level)) return "Unknown alert level."; o.level = b.level; }
  if ("every" in b) o.every = Math.min(60, Math.max(1, Math.round(+b.every) || 5)); if ("slow_ms" in b) o.slow_ms = Math.min(15000, Math.max(500, Math.round(+b.slow_ms) || 3000));
  if ("client_id" in b) o.client_id = b.client_id ? String(b.client_id) : null; if ("mute" in b) o.muted_until = b.mute ? Date.now() + Math.min(72, Math.max(1, +b.mute)) * HOUR : 0; return o;
}
function clientFields(b: any): Record<string, unknown> | string {
  const o: any = {}; if ("name" in b) { o.name = short(b.name, 80); if (!o.name) return "Give the client a name."; }
  for (const [k, n] of [["person", 80], ["email", 120], ["phone", 40], ["notes", 2000]] as const) if (k in b) o[k] = short(b[k], n);
  if ("price" in b) { const p = Math.round(Number(b.price) * 100); if (!(p >= 0 && p < 1e10)) return "The price should be a number."; o.price = p; } if ("cycle" in b) o.cycle = ["once", "month", "year"].includes(b.cycle) ? b.cycle : "month";
  if ("renews" in b) { if (b.renews && !/^\d{4}-\d\d-\d\d$/.test(b.renews)) return "That date doesn't look right."; o.renews = b.renews || ""; } return o;
}
/** Column names only ever come from the two lists above. */
const patch = (env: Env, table: "sites" | "clients", id: string, o: object) => { const k = Object.keys(o); return k.length ? run(env, `update ${table} set ${k.map((x) => `${x} = ?`).join(", ")} where id = ?`, ...Object.values(o), id) : null; };

async function home(env: Env) {
  const now = Date.now(), s = await settings(env), today = dayStart(now, s.tz);
  const [sites, issues, unread, counts, recent, checks, waiting, note, beat, clients, subs, visits, by, forms] = await Promise.all([
    all<Site>(env, "select * from sites where off = 0 order by name"), all(env, "select id, site_id, kind, title, explain, n, last_at, pic from issues where state = 'open' order by last_at desc limit 50"), one<{ n: number }>(env, "select count(*) n from events where read = 0 and kind in ('message', 'urgent', 'request')"),
    all(env, "select kind, sum(n) n from events where at >= ? group by kind", today), all(env, "select id, site_id, kind, title, substr(body, 1, 160) body, who, n, at, issue_id, read from events order by at desc limit 8"),
    all(env, "select site_id, at / 1800000 slot, min(ok) ok, max(ms) ms from checks where at > ? group by site_id, slot", now - DAY), all(env, "select id, type, say, data from actions where state = 'waiting' and at > ? order by id desc limit 3", now - DAY), one(env, "select day, text from summaries order by day desc limit 1"), one<{ v: string }>(env, "select v from meta where k = 'beat'"), all(env, "select id, name, price, cycle, paid, renews from clients order by name"), one<{ n: number }>(env, "select count(*) n from subs"), visitors(env, s.tz, undefined, now), all(env, "select site_id, n from visits where day = ? and what = 'all'", local(now, s.tz).day), one<{ n: number }>(env, "select count(*) n from forms where state = 'bad'"),
  ]);
  const jobs = s.jobs ? { going: (await one<{ n: number }>(env, "select count(*) n from jobs where state = 'going'"))!.n, say: (await one<{ say: string }>(env, "select say from jobs where state = 'going' limit 1"))?.say ?? "", fresh: await all(env, "select id, kind, say, result, url, done_at from jobs where state in ('done', 'yours', 'failed') and seen_at = 0 and done_at > ? order by id desc limit 5", now - DAY) } : null;
  return { now, jobs, ideas: await ideasLine(env), drops: await all(env, "select id, kind, ref from drops where state = 'new' order by id desc limit 9"), sites: sites.map((x) => ({ ...open(x), seen: by.find((v) => v.site_id === x.id)?.n ?? 0, day: checks.filter((c) => c.site_id === x.id).map((c) => [c.slot, c.ok, c.ms]) })), issues, unread: unread!.n, today: Object.fromEntries(counts.map((c) => [c.kind, c.n])), recent, waiting: waiting.map(({ data, ...x }) => ({ ...x, pic: data && data[0] === "{" ? JSON.parse(data).pic : undefined })), visits, badForms: forms!.n, note, beat: Number(beat?.v ?? 0), clients, phones: subs!.n, ai: !!env.DEEPSEEK_API_KEY, vercel: !!env.VERCEL_TOKEN };
}
async function site(env: Env, id: string) {
  const s = await one<Site>(env, "select * from sites where id = ?", id); if (!s) return null; const now = Date.now(), tz = (await settings(env)).tz;
  const [days, checks, issues, events, looks, seen, lg] = await Promise.all([all(env, "select day, n, ok, ms from days where site_id = ? and day > ? order by day", id, local(now - 30 * DAY, tz).day), all(env, "select at, ms, ok from checks where site_id = ? and at > ? order by at", id, now - DAY), all(env, "select id, kind, title, explain, n, last_at, state, pic from issues where site_id = ? order by state desc, last_at desc limit 10", id), all(env, "select id, site_id, kind, title, who, n, at, issue_id, read from events where site_id = ? order by at desc limit 12", id), all(env, "select id, day, at, pic, was, diff, ok from (select * from looks where site_id = ? order by at desc limit 14) order by at", id), visitors(env, tz, s, now), one<{ n: number }>(env, "select count(*) n from logins where site_id = ?", id)]);
  return { site: open(s), days, checks, issues, events, looks, visits: seen, logins: lg!.n, today: local(now, tz).day };
}
/** Carries it out, and writes down how it went. */
async function agreed(env: Env, x: any) { let state = "done", result: string; try { result = await yes(env, x); } catch (e) { state = "failed"; result = short((e as Error).message, 260); } await settle(env, x.id, state, result); return { state, result }; }
/** Carries out something the owner has just agreed to. */
async function yes(env: Env, a: any): Promise<string> {
  if (a.type === "live") { const d = JSON.parse(a.data || "{}"); if (d.fix) return fixLive(env, d.fix, d.sha); }
  if (["web", "code", "live"].includes(a.type)) { const r = await tell(env, "/do", { id: a.id }); if (r.state === "failed") throw new Error(r.text); return r.text; }
  if (a.type === "routine") { await run(env, "insert into routines (say, hour, days) values (?, ?, ?)", a.target, a.hours, a.data); return "I'll do that from now on. It's listed in Settings."; }
  if (a.type === "paid") { await paidClient(env, a.target, true); return "Marked as paid."; } if (a.type === "remind") return "Opened in WhatsApp for you to send."; if (a.type === "fixed") { await run(env, "update issues set state = 'fixed' where id = ?", Number(a.target)); return "Marked as fixed."; }
  const s = await one<Site>(env, "select * from sites where id = ?", a.target); if (!s) throw new Error("That site is gone."); if (a.type === "mute") { await run(env, "update sites set muted_until = ? where id = ?", Date.now() + a.hours * HOUR, s.id); return "Notifications are off for now."; }
  return act(env, s, a.type);
}

const clean = (a: any) => { const d = a.data && a.data[0] === "{" ? JSON.parse(a.data) : {}; return { id: a.id, type: a.type, say: a.say, state: a.state, result: a.result, at: a.at, done_at: a.done_at, target: a.target, lines: d.lines, as: d.as, where: d.at, url: d.url, text: d.text, pic: d.pic, pins: d.pins, before: d.before, after: d.after, edits: d.edits?.map((e: any) => ({ path: e.path, lines: e.lines })) }; };
const NOPIC = /^(image\/(png|jpeg|gif|webp)|application\/pdf|audio\/|video\/)/;
async function api(req: Request, env: Env, path: string[], later: (p: Promise<unknown>) => void): Promise<Response> {
  const [a, id, sub] = path, m = req.method, url = new URL(req.url); if (a === "in" && id) return ingest(req, env, id, later);
  if (a === "tg" && id) return m === "POST" && (await settings(env)).reach ? botApi(env, req, id, later) : new Response("no", { status: 404 });
  if (a === "drop" && !id && m === "POST" && !req.headers.get("cookie")) return (await settings(env)).reach ? dropApi(env, req, later) : bad("Not here.", 404);
  if (a === "m" && id) return doorApi(env, req, id, sub ?? "", path[3] ?? "");
  if (a === "c" && id) return clientApi(env, req, id, sub ?? "", path[3] ?? "", later);
  if (a === "called" && m === "POST") return called(env, req, id, sub);
  if (a === "live") { if (req.headers.get("upgrade") !== "websocket" || req.headers.get("origin") !== url.origin) return bad("Open this from the app.", 403); if (!(await signedIn(req, env))) return bad("Sign in first.", 401); if (!env.AGENT) return bad("Not here.", 404); return agent(env, `/live?see=${/^[012]$/.test(url.searchParams.get("see") ?? "") ? url.searchParams.get("see") : 2}`, { headers: { upgrade: "websocket" } }); }
  if (a === "file" && m === "PUT") {
    if (req.headers.get("origin") !== url.origin || !req.headers.get("x-name")) return bad("Open this from the app.", 403); if (!(await signedIn(req, env))) return bad("Sign in first.", 401); if (!env.AGENT || !req.body) return bad("I can't take files here."); if (Number(req.headers.get("content-length")) > 25e6) return bad("That's over 25 MB. Try a smaller one.", 413);
    let name = "File"; try { name = short(decodeURIComponent(req.headers.get("x-name")!).replace(/[\\/:*?"<>|\n]/g, " "), 90) || name; } catch {} const f = token(12), type = MIME[ext(name)] ?? (/^[\w.+-]+\/[\w.+-]+$/.test(req.headers.get("content-type") ?? "") ? req.headers.get("content-type")! : "application/octet-stream"); await run(env, "insert into files (id, name, type, size, by, at) values (?, ?, ?, 0, 'me', ?)", f, name, type, Date.now());
    const r = await agent(env, `/file/${f}`, { method: "POST", body: req.body, duplex: "half" } as RequestInit), j: any = await r.json(); if (!r.ok) { await run(env, "delete from files where id = ?", f); return bad(j.error); } return ok({ file: { id: f, name, type, size: j.size, by: "me", at: Date.now() } });
  }
  if (a === "voice" && id === "hear" && m === "POST") {
    if (req.headers.get("origin") !== url.origin || req.headers.get("content-type") !== "audio/wav") return bad("Open this from the app.", 403); if (!(await signedIn(req, env))) return bad("Sign in first.", 401); if (Number(req.headers.get("content-length")) > 2.2e6) return bad("That was too long.", 413);
    const d = new Uint8Array(await req.arrayBuffer()); if (d.length < 3000 || d.length > 2.2e6) return ok({ text: "" }); const t = await hear(env, d); return ok(t === null ? { text: "", out: true } : { text: t });
  }
  if (m !== "GET" && (req.headers.get("origin") !== url.origin || !req.headers.get("content-type")?.startsWith("application/json"))) return bad("Open this from the app.", 403);
  const b: any = m === "GET" ? {} : await req.json().catch(() => ({})), me = await signedIn(req, env);
  if (a === "seen" && m === "POST") { if (env.LIMIT_IN && !(await env.LIMIT_IN.limit({ key: `seen ${req.headers.get("cf-connecting-ip") ?? "x"}` })).success) return ok(); const s = await own(env); if (s) await visit(env, s, req, { from: short(b.from, 300), place: b.place === "/join" ? "/join" : "/" }, (await settings(env)).tz); return ok(); }
  if (a === "waitlist" && id === "join" && m === "POST") { if (env.LIMIT_LOGIN && !(await env.LIMIT_LOGIN.limit({ key: `wait ${req.headers.get("cf-connecting-ip") ?? "x"}` })).success) return bad("Too many tries. Wait a minute.", 429); const why = await join(env, b, later); return why ? bad(why) : ok(); }
  if (a === "scan" && m === "POST") { // The sign-in picture on a borrowed screen. The code runs out, and only the account the owner named is accepted.
    const ip = req.headers.get("cf-connecting-ip") ?? "x"; if (env.LIMIT_IN && !(await env.LIMIT_IN.limit({ key: `scan ${ip}` })).success) return bad("Too many tries. Wait a minute.", 429); if (!env.AGENT || !/^[A-Za-z2-9]{6}$/.test(id ?? "")) return bad("That code isn't right.", 404);
    const r = await tell(env, "/tele", { do: "scan", code: id, start: !!b.start }); if (r.scan === "gone") { if (env.LIMIT_LOGIN && !(await env.LIMIT_LOGIN.limit({ key: `scan ${ip}` })).success) return bad("Too many tries. Wait a minute.", 429); return bad("That code has run out. Fella shows a new one on your phone.", 404); } return ok(r);
  }
  if (a === "me") return ok({ ...(me ? { self: await own(env).then((s) => (s ? { id: s.id, key: s.pubkey } : null)) } : {}), in: !!me, ready: keyReady(env), passkeys: (await one<{ n: number }>(env, "select count(*) n from passkeys"))!.n });
  if (a === "login" || (a === "passkey" && !me)) {
    if (env.LIMIT_LOGIN && !(await env.LIMIT_LOGIN.limit({ key: req.headers.get("cf-connecting-ip") ?? "x" })).success) return bad("Too many tries. Wait a minute.", 429);
    if (a === "login" && m === "POST") return (await keyRight(env, b.key)) ? start(req, env) : bad(keyReady(env) ? "That isn't the right key." : "OWNER_KEY isn't set yet, or it's shorter than 12 characters.", 401);
    if (id === "options") return ok({ challenge: await challenge(env) }); if (id === "login" && m === "POST") return (await checkPasskey(env, req, b).catch(() => false)) ? start(req, env) : bad("Face ID didn't match. Use your owner key.", 401);
  }
  if (!me) return bad("Sign in first.", 401);

  switch (`${m} ${a}`) {
    case "POST logout": await signOut(env, me); if (env.AGENT) await tell(env, "/off", { drop: true }); return bye();
    case "GET passkey": return ok({ challenge: await challenge(env) });
    case "POST passkey": try { await addPasskey(env, req, b); return ok(); } catch { return bad("That didn't work. Try again."); }
    case "GET home": return ok(await home(env));
    case "GET lookouts": return ok(await lookouts(env));
    case "GET gone": return ok(await goneView(env));
    case "GET jobs": { if (!id) return ok(await jobsView(env)); const j = await jobView(env, +id); return j ? ok({ job: j, now: Date.now(), ...(j.night || KINDS[j.kind]?.team ? { more: await nightView(env, j as any) } : {}) }) : bad("That job is gone.", 404); }
    case "POST night": try { return ok(await planNight(env, b)); } catch (e) { return bad((e as Error).message); }
    case "GET shop": { const s = await shopView(env, +id); return s ? ok({ shop: s }) : bad("That shop is gone from my list.", 404); }
    case "GET upgrades": return ok(id === "needs" ? await needView(env) : await upsView(env));
    case "GET upgrade": { const u = await upView(env, +id); return u ? ok(u) : bad("That one is gone.", 404); }
    case "POST upgrade": try { return ok(await upPost(env, +id || 0, sub ?? "", b)); } catch (e) { return bad(short((e as Error).message, 300)); }
    case "GET apps": return ok(await appsView(env, { make: url.searchParams.get("make") ?? "", site: url.searchParams.get("site") ?? "" }));
    case "GET app": { const a = await appView(env, id); return a ? ok(a) : bad("That mini app is gone.", 404); }
    case "POST app": { if (!(await settings(env)).apps) return bad("Mini apps are switched off in Settings."); try { return ok(await appPost(env, id ?? "", sub ?? "", b)); } catch (e) { return bad((e as Error).message); } }
    case "GET styles": return ok({ styles: await styles(env) });
    case "GET style": { const s = await styleView(env, +id); return s ? ok(s) : bad("That style is gone.", 404); }
    case "POST style": { if (!(await settings(env)).styles) return bad("Learning styles is switched off in Settings."); const look = (!id && b.url) || sub === "use"; if (look && !env.AGENT) return bad("My browser isn't switched on for this copy of Fella."); try { return ok(look ? await tell(env, "/style", { id: +id || 0, sub: sub ?? "", b }) : await stylePost(env, +id || 0, sub ?? "", b, { see: async () => { throw new Error("Not here."); }, mine: async () => { throw new Error("Not here."); } })); } catch (e) { return bad((e as Error).message); } }
    case "POST snap": try { return ok(await snapPost(env, id ?? "", b)); } catch (e) { return bad((e as Error).message); }
    case "POST shop": try { return ok((await snapStep(env, +id, sub ?? "", b)) ?? (await shopPost(env, +id, sub ?? "", b))); } catch (e) { return bad((e as Error).message); }
    case "POST jobs": try { if (sub === "yes") return ok(await agree(env, +id, b.now === true, Number(b.at))); if (sub === "rest") return ok(await rest(env, +id)); if (sub === "stop") { await stopJob(env, +id); return ok(); } if (sub === "delete") { const j = await one<{ state: string }>(env, "select state from jobs where id = ?", +id); if (!j) return ok(); if (j.state === "going") await stopJob(env, +id); await env.DB.batch([env.DB.prepare("delete from claims where job_id = ?").bind(+id), env.DB.prepare("delete from facts where job_id = ?").bind(+id), env.DB.prepare("delete from parts where job_id = ?").bind(+id), env.DB.prepare("delete from shops where job_id = ? and lead_id = ''").bind(+id), env.DB.prepare("update shops set job_id = 0 where job_id = ?").bind(+id), env.DB.prepare("delete from jobs where id = ?").bind(+id)]); return ok(); } if (sub === "now") { await run(env, "update jobs set from_at = 0, why = '' where id = ? and state = 'waiting'", +id); return ok(); } const k = KINDS[String(b.kind)]; if (!k || k.side) return bad("I don't know that kind of job."); return ok({ id: await startJob(env, { kind: String(b.kind), say: k.name }) }); } catch (e) { return bad((e as Error).message); }
    case "GET brain": { const s = await settings(env), now = Date.now(), p = await purse(env, now); return ok({ now, code: (await one<{ n: number }>(env, "select count(*) n from checks where at >= ?", dayStart(now, s.tz)))!.n, ai: { used: p.used, cap: p.cap, on: !!env.DEEPSEEK_API_KEY }, builds: { ...(await buildsToday(env, now)), on: !!(env.CLAUDE_TASK_URL && env.CLAUDE_TASK_TOKEN && env.SITES_TOKEN && (await getMeta(env, "workshop"))) }, waiting: (await one<{ n: number }>(env, "select count(*) n from jobs where state = 'waiting'"))!.n, settings: { cap: s.cap, builds: s.builds, buildNight: s.buildNight, nightWork: s.nightWork, jobs: s.jobs } }); }
    case "GET reach": return ok({ on: (await settings(env)).reach, bot: await botView(env), key: await dropKeyAt(env), address: `${url.origin}/api/drop` });
    case "POST reach": try { if (!(await settings(env)).reach) return bad("Switch it on first."); if (id === "bot") return ok(await connect(env, b.key)); if (id === "code") return ok(await botCode(env)); if (id === "off") { await disconnect(env); return ok(); } if (id === "key") return ok({ key: await newDropKey(env) }); if (id === "endkey") { await endDropKey(env); return ok(); } return bad("Nothing here."); } catch (e) { return bad((e as Error).message); }
    case "GET ideas": return ok(await ideasView(env));
    case "GET taste": return ok(await tasteView(env));
    case "POST idea": try { return ok(await ideaPost(env, id, sub, b)); } catch (e) { return bad((e as Error).message); }
    case "GET ways": return ok(await waysView(env));
    case "GET way": { const w = await wayView(env, +id); return w ? ok({ way: w }) : bad("I've forgotten that one.", 404); }
    case "POST way": try { return ok(await wayPost(env, +id || 0, id === "forgetall" ? id : sub, b)); } catch (e) { return bad((e as Error).message); }
    case "GET drops": return ok({ drops: await drops(env) });
    case "GET drop": { const d = await drop(env, +id); return d ? ok({ drop: d, maker: (await settings(env)).maker }) : bad("That's gone.", 404); }
    case "POST drop": { const d = await drop(env, +id); if (!d) return bad("That's gone.", 404); if (sub === "delete") { await binDrop(env, +id); return ok(); } if (sub === "draft") { if (d.closed) return bad("That site holds personal details, so I leave it alone."); if (!(await settings(env)).maker) return bad("The website maker is off."); try { const r = await makerPost(env, "", "", await asSource(env, d)); await setDrop(env, +id, "used"); return ok(r); } catch (e) { return bad((e as Error).message); } } await setDrop(env, +id, String(b.state)); return ok(); }
    case "GET waitlist": return ok({ list: await waiting(env) });
    case "POST waitlist": await run(env, sub === "delete" ? "delete from waitlist where id = ?" : "update waitlist set told_at = ? where id = ?", ...(sub === "delete" ? [+id] : [b.told ? Date.now() : 0, +id])); return ok();
    case "GET links": { const s = await one<Site>(env, "select * from sites where id = ?", id); return s ? ok({ links: await linked(env, s) }) : bad("That site is gone.", 404); }
    case "GET site": { const s = await site(env, id); if (!s) return bad("That site is gone.", 404); if (sub === "connect") { const x = await one<Site>(env, "select id, name, secret, pubkey, private, beat_at, heard_at from sites where id = ?", id); return ok({ ...x, origin: url.origin, mine: (await own(env))?.id === id, parts: await parts(env, (await one<Site>(env, "select * from sites where id = ?", id))!) }); } return ok({ ...s, counts: (await own(env))?.id === id || (await heard(env, id, "web")) > 0 }); }
    case "POST site": {
      if (!id) { const o = siteFields(b); if (typeof o === "string") return bad(o); if (!o.name || !o.url) return bad("A name and an address are needed."); const n = `${slug(o.name)}-${token(3).toLowerCase().replace(/[^a-z0-9]/g, "x")}`; await run(env, "insert into sites (id, name, url, secret, pubkey, created_at) values (?, ?, ?, ?, ?, ?)", n, o.name, o.url, token(32), token(12), Date.now()); await patch(env, "sites", n, o); const s = await one<Site>(env, "select * from sites where id = ?", n); later(settings(env).then((x) => check(env, s!, x.tz))); await queue(env, n, "look"); return ok({ id: n }); }
      const s = await one<Site>(env, "select * from sites where id = ?", id); if (!s) return bad("That site is gone.", 404);
      if (sub === "add") { try { const f = await addWeb(env, s, url.origin), card = await needYes(env, { type: "code", target: s.id, say: f.title, data: f }); await run(env, "insert into chats (role, text, at, free, action_id) values ('fella', ?, ?, 1, ?)", `I've written the line into ${s.name}'s page. Say yes and I'll put it on a separate copy first.`, Date.now(), card); return ok({ card }); } catch (e) { return bad(short((e as Error).message, 240)); } }
      if (sub === "check") return ok(await check(env, s, (await settings(env)).tz)); if (sub === "rotate") { await run(env, "update sites set secret = ?, pubkey = ? where id = ?", token(32), token(12), id); return ok(); }
      if (sub === "delete") { await env.DB.batch([env.DB.prepare("delete from calls where issue_id in (select id from issues where site_id = ?)").bind(id), ...["checks", "days", "events", "issues", "looks", "shots", "seen", "visits", "requests", "forms", "ways", "fixes", "ideas"].map((t) => env.DB.prepare(`delete from ${t} where site_id = ?`).bind(id)), dropLogins(env, id), env.DB.prepare("update makes set site_id = '' where site_id = ?").bind(id), env.DB.prepare("update apps set site_id = '' where site_id = ?").bind(id), env.DB.prepare("delete from meta where k like ?").bind(`golive:${id}:%`), env.DB.prepare("delete from sites where id = ?").bind(id)]); return ok(); }
      const o = siteFields(b); if (typeof o === "string") return bad(o); if (o.url && o.url !== s.url) Object.assign(o, { facts_at: 0, last_at: 0 }); await patch(env, "sites", id, o); if ("private" in o && o.private) await run(env, "delete from ways where site_id = ?", id); return ok();
    }
    case "GET events": { const k = url.searchParams.get("kind"), before = Number(url.searchParams.get("before")) || Date.now() + DAY, l = await all(env, `select id, site_id, kind, title, body, who, n, at, issue_id, read from events where at < ?${k === "message" ? " and kind in ('message', 'urgent', 'request')" : ""} order by at desc limit 40`, before); return ok({ events: l.map((e) => ({ ...e, body: short(e.body, 160) })) }); }
    case "GET event": { const e = await one(env, "select e.*, s.name site, s.private, s.link site_link from events e left join sites s on s.id = e.site_id where e.id = ?", +id); if (!e) return bad("That message is gone.", 404); if (!e.read) await run(env, "update events set read = 1 where id = ?", +id); return ok({ event: e }); }
    case "POST event": if (sub === "delete") { await env.DB.batch([env.DB.prepare("delete from requests where event_id = ?").bind(+id), env.DB.prepare("delete from events where id = ?").bind(+id)]); return ok(); } if (sub === "draft") { try { return ok({ text: await draft(env, +id) }); } catch (e) { return bad(e instanceof Stop ? e.message : "Couldn't write one just now."); } } await run(env, "update events set read = ? where id = ?", b.read ? 1 : 0, +id); return ok();
    case "POST fit": await setMeta(env, "fit", (Array.isArray(b.sizes) ? b.sizes : []).slice(0, 16).map((x: unknown) => Math.round(Number(x)) || 0).join(",")); return ok();
    case "POST read": await run(env, "update events set read = 1 where read = 0"); return ok();
    case "GET issue": { const i = await one(env, "select i.*, s.name site, s.url, s.private, s.link site_link, s.vercel_project from issues i join sites s on s.id = i.site_id where i.id = ?", +id); if (!i) return bad("That problem is gone.", 404); await seen(env, +id); await run(env, "update events set read = 1 where issue_id = ? and read = 0", +id); const from = dayStart(Date.now(), (await settings(env)).tz), l = await all(env, "select at, n from events where issue_id = ? and at >= ?", +id, from), now = new Date().getTime(), hours = Array.from({ length: Math.floor((now - from) / HOUR) + 1 }, () => 0); for (const e of l) hours[Math.min(hours.length - 1, Math.floor((e.at - from) / HOUR))] += e.n; const fx = await one(env, "select id, state from fixes where issue_id = ? order by id desc limit 1", +id), st = await settings(env); return ok({ issue: { ...i, fix: fx, heals: st.heals && st.jobs && st.hands && !i.private && i.kind === "error" && !!env.CODE_TOKEN && !!(await one(env, "select 1 from sites where id = ? and repo <> ''", i.site_id)), today: l.reduce((a, e) => a + e.n, 0), from, hours: l.length ? hours : null } }); }
    case "POST issue": if (sub === "delete") { await env.DB.batch([env.DB.prepare("delete from calls where issue_id = ?").bind(+id), env.DB.prepare("delete from fixes where issue_id = ?").bind(+id), env.DB.prepare("update events set issue_id = null where issue_id = ?").bind(+id), env.DB.prepare("delete from issues where id = ?").bind(+id)]); return ok(); } if (sub === "seen") { await seen(env, +id); return ok(); } if (sub === "heal") { try { return ok({ id: await beginFix(env, +id) }); } catch (e) { return bad((e as Error).message); } } if (sub === "explain") { try { return ok({ text: await explain(env, +id) }); } catch (e) { return bad(e instanceof Stop ? e.message : "Couldn't explain it just now."); } } await run(env, "update issues set state = ? where id = ?", b.open ? "open" : "fixed", +id); return ok();
    case "GET chat": {
      const l = (await all(env, "select c.*, a.type, a.say, a.state, a.result, a.data, a.target, a.id aid from chats c left join actions a on a.id = c.action_id order by c.id desc limit 60")).reverse(), ids = [...new Set(l.flatMap((c) => (c.files ? JSON.parse(c.files) : [])))].slice(0, 90) as string[], f = ids.length ? await all(env, `select id, name, type, size, by, at from files where id in (${ids.map(() => "?").join(",")})`, ...ids) : [];
      return ok({ chat: l.map((c) => ({ id: c.id, role: c.role, text: c.role === "me" ? c.text : plainly(c.text) || (c.text ? "I got stuck there. Ask me again." : ""), at: c.at, free: c.free, refs: c.refs ? JSON.parse(c.refs) : [], next: c.next ? JSON.parse(c.next) : [], steps: c.steps ? JSON.parse(c.steps) : [], files: (c.files ? JSON.parse(c.files) : []).map((x: string) => f.find((y) => y.id === x) ?? { id: x, name: "Deleted file", type: "", size: 0 }), card: c.aid ? clean({ ...c, id: c.aid }) : null })), hands: !!env.AGENT, ai: !!env.DEEPSEEK_API_KEY, live: env.AGENT ? await tell(env, "/state") : null, sites: await all(env, "select id, name, private, pic from sites order by name"), logins: await all(env, "select id, site_id, role from logins order by role") });
    }
    case "POST chat": {
      if (id === "clear") { await env.DB.batch(["delete from chats", "delete from meta where k = 'talked'"].map((x) => env.DB.prepare(x))); return ok(); } const q = short(b.text, 4000), files = (Array.isArray(b.files) ? b.files : []).map(String).slice(0, 8); if (!q && !files.length) return bad("Type something first.");
      const chip = ["broke", "today"].includes(b.chip) ? String(b.chip) : ""; if (!env.AGENT) { await chat(env, q, { chip }); return ok(); } if ((await tell(env, "/state")).busy) return bad("I'm still busy with the last thing. Tap stop if you want me to drop it.");
      const r = await run(env, "insert into chats (role, text, at, files) values ('me', ?, ?, ?)", q, Date.now(), files.length ? JSON.stringify(files) : ""), said = r.meta.last_row_id; if (!files.length && (!env.DEEPSEEK_API_KEY || chip)) { await chat(env, q, { said, chip }); return ok(); } await tell(env, "/run", { q: q || "Have a look at this.", said, files }); return ok({ busy: true });
    }
    case "POST open": if (!env.AGENT) return bad("My browser isn't switched on here."); await tell(env, "/open", { site: b.site, login: b.login, path: b.path, wide: b.wide }); return ok();
    case "GET files": return ok({ files: await all(env, "select id, name, type, size, by, at from files where ready = 1 and by not in ('pic', 'make', 'draft', 'raw', 'copy', 'drop', 'snap', 'style', 'up') order by at desc limit 200") });
    case "GET file": {
      // Lists and marks ask for the small picture, which is a few kilobytes instead of a hundred.
      const tiny = url.searchParams.get("size") === "s" ? await one(env, "select * from files where id = ? and ready = 1", id.replace(/-p$/, "-s")) : null; const f = tiny ?? (await one(env, "select * from files where id = ? and ready = 1", id)); if (!f || !env.AGENT) return bad("That file is gone.", 404); const r = await agent(env, `/file/${f.id}`); if (!r.ok) return bad("That file is gone.", 404); const see = NOPIC.test(f.type) && !url.searchParams.has("save");
      // Files never run as part of the app: anything that isn't a picture, PDF, sound or video can only be downloaded.
      return new Response(r.body, { headers: { "content-type": see ? f.type : "application/octet-stream", "content-disposition": `${see ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(f.name).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16)}`)}`, "content-length": String(f.size), "x-content-type-options": "nosniff", "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox", "cache-control": "private, max-age=86400" } });
    }
    case "POST file": if (sub === "delete" && env.AGENT) await agent(env, `/file/${id}`, { method: "DELETE" }); return ok();
    case "GET logins": return ok({ logins: await logins(env, id) });
    case "POST logins": { const s = await one<Site>(env, "select * from sites where id = ?", id); if (!s) return bad("That site is gone.", 404); if (sub === "delete") { await dropLogin(env, id, String(b.id)); if (env.AGENT) await tell(env, "/off"); return ok(); } try { return ok({ id: await keep(env, s, b) }); } catch (e) { return bad((e as Error).message); } }
    case "GET actions": return ok({ actions: (await all(env, "select a.*, s.name site from actions a left join sites s on s.id = a.target order by a.id desc limit 80")).map((x) => ({ ...clean(x), site: x.site })) });
    case "GET replay": { const x = await one(env, "select data from actions where id = ?", +id), d = x?.data?.[0] === "{" ? JSON.parse(x.data) : {}; return ok({ frames: d.frames ?? [] }); }
    case "GET request": { const r = await request(env, +id); if (!r) return bad("That request is gone.", 404); await run(env, "update events set read = 1 where id = ?", +id); return ok({ request: r, by: (await owner(env)).name, link: `${url.origin}/c/${(await one(env, "select token from clients where id = ?", r.client_id))?.token}` }); }
    case "POST request": await setRequest(env, +id, b); return ok();
    case "POST looks": await run(env, "update looks set ok = 1 where site_id = ?", id); return ok();
    case "GET forms": return ok(await formList(env));
    case "POST forms": { const s = "on" in b ? await saveSettings(env, { forms: !!b.on }) : await settings(env); if (b.on || b.now) { if (!s.forms) return bad("Turn the test on first."); await plan(env, Date.now(), true); } return ok(await formList(env)); }
    case "GET leads": return ok({ leads: await leads(env) });
    case "POST lead": if (sub === "delete") { await run(env, "delete from leads where id = ?", id); return ok(); } try { if (id && b.sent && typeof b.text === "string") { const x = (await leads(env)).find((l) => l.id === id); if (x) await sentInstead(env, x.say, b.text); } return ok({ id: await setLead(env, id, b) }); } catch (e) { return bad((e as Error).message); }
    case "GET money": return ok(await money(env));
    case "GET qr": return preview(env, Math.round(Number(id)));
    case "POST invoice": try { return ok(await makeBill(env, id, b, url.origin)); } catch (e) { return bad((e as Error).message); }
    case "POST bill": await paid(env, +id, !!b.paid); return ok();
    case "POST tele": if (!env.AGENT) return bad("Not here."); if (id === "ring") { const n = await phoneOwner(env, "test", "This is a test call from Fella. Nothing is wrong."); return n === "limit" ? bad("I've just called, or I've reached today's ten calls. Try again later.") : ok({ how: n }); } return ok(await tell(env, "/tele", { ...b, do: ["begin", "code", "link", "off", "scan", "unscan"].includes(id) ? id : "" }));
    case "POST owner": { const x = await owner(env); if ("name" in b) x.name = short(b.name, 60); for (const k of ["paynow", "ring"] as const) if (k in b) { const n = b[k] ? intl(b[k]) : ""; if (b[k] && !n) return bad("That number doesn't look right."); if (k === "paynow" && n && !/^65[3689]\d{7}$/.test(n)) return bad("PayNow needs a Singapore mobile number."); x[k] = n; } await setMeta(env, "me", JSON.stringify(x)); return ok({ me: x }); }
    case "GET routines": return ok({ routines: (await all(env, "select * from routines order by hour")).map((r) => ({ ...r, path: r.path ? JSON.parse(r.path) : [] })) });
    case "POST routine": { if (sub === "delete") { await run(env, "delete from routines where id = ?", +id); return ok(); } if (id) { await run(env, "update routines set active = ? where id = ?", b.active ? 1 : 0, +id); return ok(); } const t = short(b.say, 400); if (!t) return bad("Say what I should do."); await run(env, "insert into routines (say, hour, days) values (?, ?, ?)", t, Math.min(23, Math.max(0, Math.round(+b.hour) || 0)), String(b.days ?? "").replace(/[^0-6]/g, "")); return ok(); }
    case "POST call": if (!(await canCall(env))) return bad("Calls aren't set up yet."); try { await phoneOwner(env, "test", "This is a test call, and nothing is wrong."); return ok(); } catch (e) { return bad((e as Error).message); }
    case "GET fix": { const f = await fixView(env, +id); return f ? ok({ fix: f }) : bad("That one is gone.", 404); }
    case "POST fix": try { if (sub !== "live") return ok(await fixPost(env, +id, sub, b)); const x = await fixCard(env, +id, String(b.sha ?? "")), work = agreed(env, x); later(work); return ok(await work); } catch (e) { return bad((e as Error).message); }
    case "POST action": { const x = await answerCard(env, +id, !!b.yes); if (!x) return bad("That's already been answered."); if (!b.yes) return ok(); const work = agreed(env, x); later(work); return ok(await work); }
    case "GET makes": { const on = (await settings(env)).maker; return ok({ on, makes: on ? await makes(env) : [] }); }
    case "GET make": { if (!(await settings(env)).maker) return bad("The website maker is off.", 404); const v = sub === "live" ? await liveView(env, id) : sub === "care" ? await careView(env, id) : sub === "locks" ? await locksView(env, id) : await view(env, id); return v ? ok(v) : bad("That website is gone.", 404); }
    case "POST make": { if (!(await settings(env)).maker) return bad("The website maker is off."); try { return ok(env.AGENT && ["clean", "build", "repo", "keep", "golive", "down", "up", "list", "swap", "copy", "remove", "purge"].includes(sub ?? "") ? await tell(env, "/maker", { do: "post", id, sub, b }) : await makerPost(env, id ?? "", sub ?? "", b)); } catch (e) { if (e instanceof Told || e instanceof Stop) return bad(e.message === "LIMIT" ? "This website has reached its spending limit." : e.message); return bad(short((e as Error).message, 200)); } }
    case "GET voice": return ok({ say: await hello(env, Number(url.searchParams.get("about")) || 0) });
    case "POST voice": {
      if (id === "talk") { if (!env.AGENT) return bad("Not here."); return ok(await tell(env, "/talk", { text: b.text })); }
      if (id === "say") { const r = await speak(env, String(b.text ?? "")); return r ? new Response(r.data as BodyInit, { headers: { "content-type": r.type, "cache-control": "no-store", "x-voice": r.by } }) : ok({ none: true }); } return bad("Not here.", 404);
    }
    case "POST far": if (!env.AGENT) return bad("Not here."); await tell(env, "/far", { key: b.key }); return ok();
    case "POST suggest": { const t = String(b.type), s = await one<Site>(env, "select * from sites where id = ?", String(b.site)); if (!s || !["rollback", "redeploy"].includes(t)) return bad("Can't do that."); try { return ok({ result: await act(env, s, t as "rollback") }); } catch (e) { return bad(short((e as Error).message, 200)); } }
    case "GET client": { const c = await one(env, "select * from clients where id = ?", id); return c ? ok({ client: c, sites: await all(env, "select id, name, url, state from sites where client_id = ?", id), report: `${url.origin}/r/${c.token}`, invoices: await billsOf(env, id), requests: await all(env, "select event_id id, say, state, at from requests where client_id = ? order by at desc limit 5", id), by: (await owner(env)).name, paynow: !!(await owner(env)).paynow }) : bad("That client is gone.", 404); }
    case "POST client": {
      if (sub === "delete") { await env.DB.batch([env.DB.prepare("update sites set client_id = null where client_id = ?").bind(id), env.DB.prepare("delete from requests where client_id = ?").bind(id), env.DB.prepare("delete from bills where client_id = ?").bind(id), env.DB.prepare("delete from clients where id = ?").bind(id)]); return ok(); } if (sub === "newlink") { await run(env, "update clients set token = ? where id = ?", token(24), id); return ok(); }
      const o = clientFields(b); if (typeof o === "string") return bad(o); let c = id; if (!c) { if (!o.name) return bad("Give the client a name."); c = token(8); await run(env, "insert into clients (id, name, token, created_at) values (?, ?, ?, ?)", c, o.name, token(24), Date.now()); } await patch(env, "clients", c, o); if ("paid" in b) await paidClient(env, c, !!b.paid); if (Array.isArray(b.sites)) { await run(env, "update sites set client_id = null where client_id = ?", c); for (const s of b.sites.slice(0, 40)) await run(env, "update sites set client_id = ? where id = ?", c, String(s)); } return ok({ id: c });
    }
    case "GET settings": { const s = await settings(env), t = local(Date.now(), s.tz).day; return ok({ settings: s, usage: await all(env, "select * from usage where day > ? order by day", local(Date.now() - 30 * DAY, s.tz).day), today: t, phones: await all(env, "select endpoint, label, at from subs order by at desc"), passkeys: await all(env, "select id, label, at from passkeys order by at desc"), ai: !!env.DEEPSEEK_API_KEY, vercel: !!env.VERCEL_TOKEN, code: !!env.CODE_TOKEN, maker: { previews: !!env.SITES_URL, claude: !!(env.CLAUDE_TASK_URL && env.CLAUDE_TASK_TOKEN && (await getMeta(env, "workshop"))), repos: !!env.SITES_TOKEN, host: !!(env.CLOUDFLARE_SITES_TOKEN && env.CLOUDFLARE_SITES_ACCOUNT), vercel: !!env.VERCEL_SITES_TOKEN }, call: await canCall(env), twilio: twilio(env), tele: await teleView(env), me: await owner(env), agent: !!env.AGENT, web: Number(env.BROWSER_MINUTES) || 10, far: (await farKey(env)) ? { used: await farSpent(env), of: FAR_MONTH } : null, app: !!(await appKeys(env)), voice: await spent(env), check: (await one<{ v: string }>(env, "select v from meta where k = 'browser'"))?.v ?? "", routines: await all(env, "select * from routines order by hour"), sessions: (await one<{ n: number }>(env, "select count(*) n from sessions"))!.n }); }
    case "POST settings": {
      if (id === "signout") { await signOutOthers(env, me); if (env.AGENT) await tell(env, "/off", { drop: true }); return ok(); } if (id === "passkeys") { await dropPasskey(env, String(b.id)); return ok(); }
      const s = await saveSettings(env, b); if (!s.hands && env.AGENT) await tell(env, "/off"); return ok({ settings: s });
    }
    case "GET push": return ok({ key: (await vapid(env)).pub });
    case "POST push": {
      if (id === "test") { const n = await send(env, { title: "It works", body: "You'll hear from me here when something happens.", url: "/", tag: "test" }, true); return n ? ok() : bad("No phone or laptop accepted it. Turn notifications off and on again."); } if (id === "remove") { await run(env, "delete from subs where endpoint = ?", String(b.endpoint)); return ok(); }
      if (!pushHost(b.endpoint) || !b.keys?.p256dh || !b.keys?.auth) return bad("This browser can't get notifications."); await run(env, "insert or replace into subs (endpoint, p256dh, auth, label, at) values (?, ?, ?, ?, ?)", b.endpoint, short(b.keys.p256dh, 200), short(b.keys.auth, 80), short(b.label, 40) || "Browser", Date.now()); return ok();
    }
  }
  return bad("Nothing here.", 404);
}

const app = {
  async fetch(req: Request, env: Env, ctx: { waitUntil(p: Promise<unknown>): void }): Promise<Response> {
    const url = new URL(req.url), p = url.pathname.split("/").filter(Boolean).map((x) => { try { return decodeURIComponent(x); } catch { return x; } });
    try { if (p[0] === "api" && p[1] === "up" && req.method === "GET") return await up(env, p[2]); if (p[0] === "api" && p[1] === "tried" && req.method === "GET") return await triedView(env); if (p[0] === "api") { await prepare(env); return await api(req, env, p.slice(1), (x) => ctx.waitUntil(x.catch((e) => console.error("later", String(e))))); } if (p[0] === "r" && p[1]) { await prepare(env); return await report(env, p[1], url.searchParams.get("m"), p[2] === "pic" ? p[3] ?? "" : ""); }
      if (p[0] === "b" && p[1]) { await prepare(env); return await billPage(env, p[1], p[2] ?? ""); } return env.ASSETS.fetch(req); }
    catch (e) { if (e instanceof Told) return bad(e.message); console.error(url.pathname, String((e as Error).stack ?? e)); await fault(env, url.pathname, e as Error).catch(() => {}); return bad("Something went wrong on my side.", 500); }
  },
  async scheduled(_: unknown, env: Env, ctx: { waitUntil(p: Promise<unknown>): void }) { ctx.waitUntil(prepare(env).then(async () => { await trial(env, (r) => app.fetch(r, env, ctx)).catch((e) => console.error("trial", String(e))); await minute(env); })); },
};
export default app;
