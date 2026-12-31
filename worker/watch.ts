/** The part that never sleeps. Runs every minute from one cron trigger, in plain code. */
import { oldUps, watchUps } from "./locked/upgrade";
import { oldApps } from "./apps";
import { oldStyles } from "./styles";
import { oldSessions } from "./locked/auth"; import { oldCards } from "./locked/cards";
import { askGitHub, wasGone } from "./lookout";
import { makerMinute } from "./maker";
import { jobTick, nightTold, oldJobs } from "./jobs";
import { oldShops } from "./shops";
import { oldBot } from "./bot";
import { pickFix, watchFixes } from "./heal";
import { betterAtNight, endWatch } from "./ways";
import { finishIdeas, ideasAtNight, morning } from "./ideas";
import { oldDrops } from "./drops";
import { oldLedger } from "./locked/purse";
import { own, runs } from "./own";
import { answer } from "./calls";
import { tell, agent, ago, all, DAY, local, meta, MIN, one, run, setMeta, settings, type Env, type Site } from "./db";
import { oldVoice } from "./voice";
import { chase, chasing } from "./calls";
import { lateBills, nudges } from "./clients";
import { plan } from "./forms";
import { nightly, pictures, queue, stalePics } from "./looks";
import { forgetVisits } from "./visits";
import { flush, notify, tidy } from "./notify";
import { raise, settle } from "./ingest";
import { summary } from "./ai";

export const REASON = (code: number, err: string) => err === "timeout" ? "It took longer than 15 seconds to answer." : err === "keyword" ? "It opened, but the words it should show are missing." : err === "extra" ? "The page opens, but the service behind it isn't answering." : code >= 500 ? `Its server answered with error ${code}.` : code === 404 ? "The page is gone (404)." : code === 401 || code === 403 ? `It's refusing visitors (${code}).` : code >= 400 ? `It answered with error ${code}.` : "It can't be reached at all.";
export async function probe(site: Pick<Site, "url" | "keyword" | "extra_url">) {
  const t = Date.now(), get = (u: string) => fetch(u, { redirect: "follow", signal: AbortSignal.timeout(15000), headers: { "user-agent": "Fella/1.0 (uptime check)", "cache-control": "no-cache" } });
  try {
    const r = await get(site.url), ms = Date.now() - t; if (r.status >= 400) { r.body?.cancel(); return { ok: false, ms, code: r.status, err: "status", tag: "" }; }
    const tag = r.headers.get("etag") ?? r.headers.get("last-modified") ?? "";
    if (site.keyword) { if (!(await r.text()).includes(site.keyword)) return { ok: false, ms, code: r.status, err: "keyword" }; } else r.body?.cancel();
    if (site.extra_url) { try { const x = await get(site.extra_url); x.body?.cancel(); if (x.status >= 500) return { ok: false, ms, code: x.status, err: "extra" }; } catch { return { ok: false, ms, code: 0, err: "extra" }; } }
    return { ok: true, ms, code: r.status, err: "", tag };
  } catch (e) { return { ok: false, ms: Date.now() - t, code: 0, err: (e as Error).name === "TimeoutError" ? "timeout" : "unreachable" }; }
}
/** One bad answer is checked again a minute later. Two in a row is an outage. */
export async function check(env: Env, site: Site, tz: string, now = Date.now(), p?: Awaited<ReturnType<typeof probe>>) {
  p ??= await probe(site); const tag = p.ok && "tag" in p ? (p.tag as string) : "", newer = !!tag && !!site.tag && tag !== site.tag; const fails = p.ok ? 0 : site.fails + 1, slows = p.ok && p.ms > site.slow_ms ? site.slows + 1 : 0, was = site.state;
  const state: Site["state"] = !p.ok ? (fails >= 2 ? "down" : was) : slows >= 3 ? "slow" : "up", since = state === "down" ? site.down_since || now - MIN : 0, why = p.ok ? "" : REASON(p.code, p.err);
  await env.DB.batch([
    env.DB.prepare("update sites set state = ?, fails = ?, slows = ?, last_at = ?, last_ms = ?, last_code = ?, last_error = ?, down_since = ?, tag = case when ? <> '' then ? else tag end where id = ?").bind(state, fails, slows, now, p.ms, p.code, why, since, tag, tag, site.id),
    env.DB.prepare("insert or replace into checks (site_id, at, ms, ok) values (?, ?, ?, ?)").bind(site.id, now, p.ms, p.ok ? 1 : 0),
    env.DB.prepare("insert into days (site_id, day, n, ok, ms, worst) values (?1, ?2, 1, ?3, ?4, ?4) on conflict (site_id, day) do update set n = n + 1, ok = ok + excluded.ok, ms = ms + excluded.ms, worst = max(worst, excluded.worst)").bind(site.id, local(now, tz).day, p.ok ? 1 : 0, p.ok ? p.ms : 0),
  ]);
  const log = (kind: string, level: string, title: string, issue: number | null) => run(env, "insert into events (site_id, kind, level, title, at, issue_id, read) values (?, ?, ?, ?, ?, ?, 1)", site.id, kind, level, title, now, issue);
  // The page was put up again: take its picture, but not more than every six hours for pages that change by themselves.
  if (newer && env.AGENT && !(await one(env, "select 1 from looks where site_id = ? and at > ?", site.id, now - 6 * 60 * MIN))) await queue(env, site.id, "look", 0, now + 2 * MIN);
  if (state === "down" && was !== "down") {
    const i = await raise(env, site, { kind: "down", print: "down", title: `${site.name} is down`, detail: why }, now); await log("down", "critical", why, i.id);
    await notify(env, { site, kind: "down", level: "critical", title: `${site.name} is down`, body: why, url: `/alarm/${i.id}` }, now); if (env.AGENT && p.code) await queue(env, site.id, "issue", i.id, now); if (site.level !== "off") await chase(env, "down", i.id, `${site.name} is down.`, now);
  } else if (was === "down" && state !== "down") {
    const gone = ago(now - site.down_since); await settle(env, site.id, "down"); await log("up", "critical", `Back after ${gone}`, null);
    await notify(env, { site, kind: "up", level: "critical", title: `${site.name} is back`, body: `It was down for about ${gone}.`, url: `/site/${site.id}` }, now);
  }
  if (state === "slow" && was !== "slow") {
    const i = await raise(env, site, { kind: "slow", print: "slow", title: `${site.name} is slow`, detail: `Three checks in a row took over ${site.slow_ms / 1000} seconds.` }, now); await log("slow", "important", `Took ${(p.ms / 1000).toFixed(1)} seconds to open`, i.id);
    if (i.fresh) await notify(env, { site, kind: "slow", level: "important", title: `${site.name} is slow`, body: `It took ${(p.ms / 1000).toFixed(1)} seconds to open, three times in a row.`, url: `/issue/${i.id}` }, now);
  } else if (was === "slow" && state === "up") await settle(env, site.id, "slow");
  return { ...p, state };
}

const vercel = (env: Env, path: string, site: Site, init?: RequestInit) => fetch(`https://api.vercel.com${path}${site.vercel_team ? `${path.includes("?") ? "&" : "?"}teamId=${encodeURIComponent(site.vercel_team)}` : ""}`, { ...init, headers: { authorization: `Bearer ${env.VERCEL_TOKEN}`, "content-type": "application/json" }, signal: AbortSignal.timeout(10000) });
/** The copy of a site that Vercel builds for one commit, and the project's own key for opening it when copies are locked. The key is used and never kept. */
export async function preview(env: Env, site: Site, sha: string): Promise<{ state: "none" | "building" | "ready" | "error"; url: string; key: string }> {
  const none = { state: "none" as const, url: "", key: "" }, r = await vercel(env, `/v6/deployments?projectId=${encodeURIComponent(site.vercel_project)}&limit=20`, site).catch(() => null); if (!r?.ok) return none; const d = (((await r.json()) as any).deployments ?? []).find((x: any) => x.meta?.githubCommitSha === sha); if (!d) return { ...none, state: "building" }; const st = String(d.readyState ?? d.state); if (/ERROR|CANCELED/.test(st)) return { ...none, state: "error" }; if (st !== "READY") return { ...none, state: "building" }; if (!/^[a-z0-9-]+\.vercel\.app$/i.test(d.url ?? "")) return none;
  const p: any = await vercel(env, `/v9/projects/${encodeURIComponent(site.vercel_project)}`, site).then((x) => (x.ok ? x.json() : {})).catch(() => ({})), key = Object.entries(p.protectionBypass ?? {}).find(([, v]: any) => v?.scope === "automation-bypass")?.[0] ?? ""; return { state: "ready", url: `https://${d.url}`, key: /^[\w-]{8,64}$/.test(key) ? key : "" };
}
export async function deploys(env: Env, site: Site, limit = 10): Promise<any[]> { const r = await vercel(env, `/v6/deployments?projectId=${encodeURIComponent(site.vercel_project)}&target=production&limit=${limit}`, site); if (!r.ok) throw new Error(`Vercel answered ${r.status}`); return ((await r.json()) as any).deployments ?? []; }
async function watchDeploy(env: Env, site: Site, now: number, from: (env: Env, site: Site) => Promise<any> = async () => (await deploys(env, site, 1))[0]) {
  const d = await from(env, site); if (!d) return; const state = String(d.state ?? d.readyState); if (d.uid === site.deploy_id && state === site.deploy_state) return;
  await run(env, "update sites set deploy_id = ?, deploy_state = ?, deploy_at = ? where id = ?", d.uid, state, d.created, site.id);
  const what = String(d.meta?.githubCommitMessage ?? "").split("\n")[0].slice(0, 120), put = (title: string, level: string, issue: number | null) => run(env, "insert into events (site_id, kind, level, title, body, link, at, issue_id, read) values (?, 'deploy', ?, ?, ?, ?, ?, ?, 1)", site.id, level, title, what, d.inspectorUrl ?? "", now, issue);
  if (state === "ERROR") {
    const i = await raise(env, site, { kind: "deploy", print: "deploy", title: `A new version of ${site.name} failed to go live`, detail: what && `The change was: ${what}`, place: d.inspectorUrl ?? "" }, now); await put("New version failed", "important", i.id);
    await notify(env, { site, kind: "deploy", level: "important", title: `${site.name}: new version failed`, body: "Visitors still see the last good one.", url: `/issue/${i.id}` }, now);
  } else if (state === "READY") { await settle(env, site.id, "deploy"); if (site.deploy_id) { await put("New version live", "normal", null); if (env.AGENT) await queue(env, site.id, "look", 0, now + 2 * MIN); } }
}
/** Puts the last good version back, or builds the current one again. Only ever called after the owner said yes. */
export async function act(env: Env, site: Site, what: "redeploy" | "rollback") {
  if (!env.VERCEL_TOKEN) throw new Error("Add VERCEL_TOKEN first."); if (!site.vercel_project) throw new Error("This site has no Vercel project set.");
  const good = (await deploys(env, site, 20)).filter((d) => (d.state ?? d.readyState) === "READY"), d = good[what === "rollback" ? 1 : 0]; if (!d) throw new Error("There's no earlier good version to use.");
  const r = what === "rollback" ? await vercel(env, `/v1/projects/${encodeURIComponent(site.vercel_project)}/rollback/${d.uid}`, site, { method: "POST" }) : await vercel(env, "/v13/deployments?forceNew=1", site, { method: "POST", body: JSON.stringify({ name: d.name, deploymentId: d.uid, target: "production" }) });
  if (!r.ok) throw new Error(((await r.json().catch(() => null)) as any)?.error?.message ?? `Vercel answered ${r.status}`);
  return what === "rollback" ? "The version before is live again." : "A fresh build has started.";
}

const SHARED = /\.(vercel\.app|workers\.dev|pages\.dev|netlify\.app|github\.io|web\.app|onrender\.com|fly\.dev|framer\.website|webflow\.io|myshopify\.com)$/;
/** When the site's certificate and web address run out. Shared addresses like vercel.app are looked after by their owner. */
async function facts(env: Env, site: Site, now: number) {
  const host = new URL(site.url).hostname; let cert = 0, domain = 0;
  if (!SHARED.test(host)) {
    const get = async (u: string) => { const r = await fetch(u, { signal: AbortSignal.timeout(12000), headers: { accept: "application/json" } }); if (!r.ok) throw new Error(String(r.status)); return r.json() as any; };
    try { const l = await get(`https://api.certspotter.com/v1/issuances?domain=${host}&include_subdomains=false&match_wildcards=true`); cert = Math.max(0, ...l.filter((x: any) => !x.revoked).map((x: any) => Date.parse(x.not_after))); } catch { cert = site.cert_at; }
    const p = host.split("."), names = [p.slice(-2).join("."), ...(p.length > 2 ? [p.slice(-3).join(".")] : [])];
    for (const name of names.reverse()) try { const e = (await get(`https://rdap.org/domain/${name}`)).events?.find((x: any) => x.eventAction === "expiration"); if (e) { domain = Date.parse(e.eventDate); break; } } catch { domain = site.domain_at; }
  }
  await run(env, "update sites set cert_at = ?, domain_at = ?, facts_at = ? where id = ?", cert, domain, now, site.id);
  for (const [kind, at, days, title, detail] of [["cert", cert, 10, "The security certificate runs out soon", "It normally renews by itself. If it hasn't by now, look at the hosting settings."], ["domain", domain, 30, "The web address needs renewing", "Renew it where it was bought, or the site goes offline."]] as const) {
    if (!at || at - now > days * DAY) { await settle(env, site.id, kind); continue; }
    const left = at > now ? `${Math.ceil((at - now) / DAY)} days left` : "it has already run out", i = await raise(env, site, { kind, print: kind, title: `${title} (${left})`, detail }, now);
    if (i.fresh) await notify(env, { site, kind, level: "important", title: `${site.name}: ${left}`, body: `${title}.`, url: `/issue/${i.id}` }, now);
  }
}
/** A connected site checks in every ten minutes even when nothing happens. Silence means its database or server has stopped. */
async function silence(env: Env, now: number) {
  for (const s of await all<Site>(env, "select * from sites where beat_at > 0 and beat_at < ? and id not in (select site_id from issues where print = 'silent' and state = 'open') limit 5", now - 35 * MIN)) {
    const i = await raise(env, s, { kind: "silent", print: "silent", title: `${s.name} has gone quiet`, detail: "It normally checks in every ten minutes. Its database may be paused or its schedule may have stopped, so new messages and errors aren't reaching you." }, now);
    await notify(env, { site: s, kind: "silent", level: "important", title: `${s.name} has gone quiet`, body: "Its database hasn't checked in for over half an hour.", url: `/issue/${i.id}` }, now);
  }
}
async function renewals(env: Env, today: string, now: number) {
  const soon = new Date(Date.parse(today) + 7 * DAY).toISOString().slice(0, 10);
  for (const c of await all(env, "select id, name, renews from clients where renews <> '' and renews in (?, ?)", today, soon)) await notify(env, { kind: `renew-${c.id}`, level: "normal", title: `${c.name} renews ${c.renews === today ? "today" : "in a week"}`, body: "Open the client to see the price and whether they've paid.", url: `/client/${c.id}` }, now);
  // A new month or year has to be paid for again.
  await run(env, "update clients set paid = 0, renews = date(renews, case cycle when 'year' then '+1 year' else '+1 month' end) where renews <> '' and renews <= ? and cycle <> 'once'", today);
}
async function prune(env: Env, now: number, tz: string) {
  await env.DB.batch([
    env.DB.prepare("delete from checks where at < ?").bind(now - 8 * DAY), env.DB.prepare("delete from days where day < ?").bind(local(now - 400 * DAY, tz).day), env.DB.prepare("delete from events where at < ? and kind not in ('message', 'payment')").bind(now - 180 * DAY), env.DB.prepare("delete from events where at < ?").bind(now - 400 * DAY), env.DB.prepare("delete from events where kind = 'message' and at < ? and site_id in (select site_id from makes where site_id <> '')").bind(now - 90 * DAY),
    env.DB.prepare("update issues set state = 'fixed' where state = 'open' and kind in ('error', 'urgent') and last_at < ?").bind(now - 7 * DAY), env.DB.prepare("delete from issues where last_at < ?").bind(now - 180 * DAY), oldSessions(env, now), env.DB.prepare("delete from challenges where exp < ?").bind(now), env.DB.prepare("delete from cache where at < ?").bind(now - 30 * DAY), env.DB.prepare("delete from chats where at < ?").bind(now - 60 * DAY), env.DB.prepare("delete from calls where at < ?").bind(now - 30 * DAY), ...oldCards(env, now), oldLedger(env, now - 40 * DAY),
  ]); await oldJobs(env, now); await oldShops(env, now); await oldStyles(env, now); await oldApps(env, now); await oldUps(env, now); await oldDrops(env, now); await oldBot(env, now); if (env.AGENT) for (const f of [...(await all(env, "select id from files where at < ? and by not in ('pic', 'make', 'draft', 'snap', 'style', 'up') limit 40", now - 90 * DAY)), ...(await stalePics(env, now)).map((id) => ({ id }))]) await agent(env, `/file/${f.id}`, { method: "DELETE" }); if (env.AGENT) await tell(env, "/maker", { do: "wipe", now }).catch((e) => console.error("wipe", String(e))); await oldVoice(env); await tidy(env, now);
}
/** Tasks the owner asked for at a set hour. One at a time, so each gets its turn within the hour. */
async function routines(env: Env, t: { day: string; hour: number }, now: number) {
  const w = String(new Date(`${t.day}T12:00:00Z`).getUTCDay()), r = await one(env, "select * from routines where active = 1 and hour = ? and last_day <> ? and (days = '' or instr(days, ?) > 0) order by id limit 1", t.hour, t.day, w); if (!r || (await tell(env, "/state")).busy) return;
  await run(env, "update routines set last_day = ? where id = ?", t.day, r.id); const said = (await run(env, "insert into chats (role, text, at) values ('me', ?, ?)", r.say, now)).meta.last_row_id; await tell(env, "/run", { q: `${r.say}\n(This is a task the owner set up to run by itself. Say what you found.)`, said, routine: r.id });
}
/** Once per version, tries the browser on this account and notes how it went, so Settings can say so. */
const TRY = "2";
/** Once after an update, so a missing key or a broken link shows here before it shows to the owner. */
async function checkup(env: Env) { if ((await meta(env, "checkup")).startsWith("13|")) return; await setMeta(env, "checkup", "13|trying"); await setMeta(env, "checkup", `13|${await tell(env, "/try").then((r) => r.text, (e) => `failed: ${e.message}`)}; ${await tell(env, "/links").then((r) => r.text, (e) => `failed: ${e.message}`)}`); }
async function tryVoice(env: Env) { const had = await meta(env, "voiceok"); if (had.startsWith("4b|")) return; await setMeta(env, "voiceok", "4b|trying"); await setMeta(env, "voiceok", `4b|${await tell(env, "/voice").then((r) => r.text, (e) => `failed: ${e.message}`)}`); }
async function tryBrowser(env: Env) { const had = (await one<{ v: string }>(env, "select v from meta where k = 'browser'"))?.v ?? ""; if (had.startsWith(`${TRY}|`)) return; await run(env, "insert or replace into meta (k, v) values ('browser', ?)", `${TRY}|trying`); const text = await tell(env, "/check").then((r) => r.text, (e) => `failed: ${e.message}`); await run(env, "insert or replace into meta (k, v) values ('browser', ?)", `${TRY}|${text}`); }
/** Everything that happens in one minute. Each part fails on its own, so one bad site can't stop the rest. */
export async function minute(env: Env, now = Date.now()) {
  const s = await settings(env), t = local(now, s.tz), m = Math.floor(now / MIN), safe = (name: string, p: () => Promise<unknown>) => p().catch((e) => console.error(name, String(e)));
  const before = Number(await meta(env, "beat")); await setMeta(env, "beat", String(now)); await safe("gone", () => wasGone(env, before, now)); if (m % 60 === 13) await safe("lookout", () => askGitHub(env, now));
  // Free plan: 50 outside requests a minute. Twelve sites (24 at most) leaves room for the rest.
  const due = await all<Site>(env, "select * from sites where off = 0 and (last_at = 0 or fails = 1 or last_at <= ? - every * 60000 + 20000) order by last_at limit 12", now);
  await Promise.all(due.map((x) => safe(`check ${x.id}`, () => check(env, x, s.tz, now))));
  if (env.VERCEL_TOKEN && m % 3 === 0) for (const x of await all<Site>(env, "select * from sites where vercel_project <> '' order by id limit 6 offset ?", (Math.floor(m / 3) * 6) % Math.max(6, Math.ceil((await one<{ n: number }>(env, "select count(*) n from sites where vercel_project <> ''"))!.n / 6) * 6))) await safe(`deploy ${x.id}`, () => watchDeploy(env, x, now));
  if (env.CODE_TOKEN && m % 5 === 4) for (const x of await all<Site>(env, "select * from sites where vercel_project = '' and repo <> '' order by id limit 5")) await safe(`deploy ${x.id}`, () => watchDeploy(env, x, now, runs));
  if (m % 10 === 0) { const x = await one<Site>(env, "select * from sites where off = 0 and facts_at < ? order by facts_at limit 1", now - DAY); if (x) await safe(`facts ${x.id}`, () => facts(env, x, now)); }
  if (m % 5 === 0) await safe("silence", () => silence(env, now));
  if (env.AGENT) await safe("routines", () => routines(env, t, now)); if (env.AGENT && m % 5 === 1) await safe("browser", () => tryBrowser(env)); if (env.AGENT) await safe("checkup", () => checkup(env)); await safe("own", async () => { const s = await own(env); if (s) await run(env, "update sites set heard_at = ? where id = ?", now, s.id); }); if (env.AGENT && env.AI && m % 5 === 2) await safe("voice", () => tryVoice(env));
  await safe("upgrades", () => watchUps(env, now));
  if (s.maker) await safe("maker", () => makerMinute(env, now));
  await safe("answer", () => answer(env, now));
  await safe("flush", () => flush(env, now));
  if (s.summary && t.hour === s.summaryHour && t.minute < 10 && !(await one(env, "select 1 from summaries where day = ?", t.day))) await safe("summary", () => summary(env, t.day, now));
  if (t.hour === 10 && t.minute === 0) await safe("renewals", () => renewals(env, t.day, now));
  if (t.hour === 10 && t.minute === 5) { await safe("late", () => lateBills(env, t.day, now)); await safe("nudges", () => nudges(env, now)); }
  if (env.AGENT && t.hour === 3 && t.minute === 0) await safe("forms", () => plan(env, now)); if (env.AGENT && t.hour === 4 && t.minute === 10) await safe("nightly", () => nightly(env, t.day, now));
  if (t.hour === 4 && t.minute === 20) await safe("visits", () => forgetVisits(env, s.tz, now));
  // These two can take most of a minute, so everything else goes first.
  if (s.heals && m % 4 === 1) { await safe("fixes", () => watchFixes(env, now)); await safe("pick", () => pickFix(env, now)); }
  if (s.nights && m % 10 === 3) await safe("night", () => nightTold(env, now));
  if (s.ideas) { if (m % 10 === 7) { await safe("ideas", () => ideasAtNight(env, now)); await safe("morning", () => morning(env, now)); } await safe("finish", () => finishIdeas(env, now)); }
  if (s.learns) { await safe("learn", () => endWatch(env, now)); if (m % 10 === 5) await safe("better", () => betterAtNight(env, now)); }
  await Promise.all([safe("calls", () => chasing(env, now)), env.AGENT && s.hands ? safe("pictures", () => pictures(env, now)) : null, s.jobs ? safe("jobs", () => (env.AGENT ? tell(env, "/jobs", { now }) : jobTick(env, now))) : null]);
  if (t.hour === 4 && t.minute === 0) await safe("prune", () => prune(env, now, s.tz));
}
