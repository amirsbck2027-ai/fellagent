/** Everything stored, and the small helpers the rest of the worker shares. */
export interface Env {
  DB: any; ASSETS: { fetch(r: Request): Promise<Response> };
  LIMIT_IN?: { limit(o: { key: string }): Promise<{ success: boolean }> }; LIMIT_LOGIN?: { limit(o: { key: string }): Promise<{ success: boolean }> };
  OWNER_KEY?: string; DEEPSEEK_API_KEY?: string; VERCEL_TOKEN?: string; AI_MODEL?: string; AI_URL?: string; APP_URL?: string; /** Where drafts are shown. */ SITES_URL?: string; /** Fella's own public repository, to see that its lookout still runs. */ REPO?: string;
  /** Making websites. The first two start one scheduled task in Claude Code and can do nothing else. */ CLAUDE_TASK_URL?: string; /** A web search with a free allowance. Optional. */ TAVILY_API_KEY?: string; CLAUDE_TASK_TOKEN?: string; /** Reaches the client sites' repositories only, never this one. */ SITES_TOKEN?: string; CLOUDFLARE_SITES_TOKEN?: string; CLOUDFLARE_SITES_ACCOUNT?: string; VERCEL_SITES_TOKEN?: string; VERCEL_SITES_TEAM?: string; /** Stand-ins, on one's own computer only. */ LOCAL_APIS?: string; LOCAL_SITES?: string;
  /** Fella's own computer: one durable object that keeps files and drives the browser. */
  AGENT?: { idFromName(n: string): any; get(id: any): { fetch(r: Request | string, i?: RequestInit): Promise<Response> } }; BROWSER?: { fetch(r: string, i?: RequestInit): Promise<Response> }; AI?: any; BROWSER_MINUTES?: string;
  /** Tests stand in for Telegram here. */
  TELE?: unknown;
  /** Tests point this at a real Chrome. */
  CDP?: () => Promise<{ ws: any; close(): Promise<unknown> }>;
  LIMIT_ASK?: { limit(o: { key: string }): Promise<{ success: boolean }> };
  /** Starts the second task, which works on Fella's own code and nothing else. */ CLAUDE_UP_URL?: string; CLAUDE_UP_TOKEN?: string; /** Which version is running. */ VERSION?: { id: string };
  CODE_TOKEN?: string; TWILIO_SID?: string; TWILIO_TOKEN?: string; TWILIO_FROM?: string; CALL_TO?: string;
  /** The app keys from my.telegram.org and the longer browser. Both can be typed in Settings instead. */
  TELEGRAM_API_ID?: string; TELEGRAM_API_HASH?: string; KERNEL_API_KEY?: string;
}
export const agent = (env: Env, path: string, init?: RequestInit) => env.AGENT!.get(env.AGENT!.idFromName("fella")).fetch(new Request(`https://agent${path}`, init));
/** A plain-worded reason from the durable object, fit to show the owner. */
export class Told extends Error {}
export const tell = async (env: Env, path: string, body: unknown = {}): Promise<any> => { const r = await agent(env, path, { method: "POST", body: JSON.stringify(body) }), j: any = await r.json().catch(() => ({})); if (!r.ok) throw new Told(j.error ?? "Something went wrong on my side."); return j; };
export type Level = "critical" | "important" | "normal";
export type Site = {
  id: string; name: string; url: string; private: number; level: "all" | "important" | "down" | "off"; muted_until: number; every: number; keyword: string; extra_url: string; link: string;
  vercel_project: string; vercel_team: string; secret: string; pubkey: string; state: "new" | "up" | "slow" | "down"; fails: number; slows: number; slow_ms: number;
  last_at: number; last_ms: number; last_code: number; last_error: string; down_since: number; heard_at: number; beat_at: number; cert_at: number; domain_at: number; facts_at: number; deploy_id: string; deploy_state: string; deploy_at: number;
  pic: string; full: string; tag: string; web_day: string; web_n: number; repo: string; client_id: string | null; created_at: number; /** Taken down on purpose. */ off: number;
};
export type Settings = { tz: string; quiet: boolean; quietFrom: number; quietTo: number; summary: boolean; summaryHour: number; cap: number; autoExplain: boolean; hands: boolean; calls: string; nag: boolean; forms: boolean; voice: string; /** The website maker. */ maker: boolean; /** Work he does by himself, in the background. */ jobs: boolean; /** Builds a day from the owner's Claude plan. */ builds: number; /** May use one build a night without asking first. */ buildNight: boolean; /** Heavy work waits for the cheap hours. */ nightWork: boolean; /** Telegram and the Share button. */ reach: boolean; /** Fixes mistakes on a copy before asking. */ heals: boolean; /** Learns jobs by watching the owner do them. */ learns: boolean; /** Looks for ideas at night. */ /** Up to three helpers on a big job. */ team: boolean; /** One goal a night. */ nights: boolean; /** A photo of a shop front. */ snap: boolean; /** The feel of a page the owner likes. */ styles: boolean; /** Mini apps for shops. */ apps: boolean; /** He may build new things into himself, one at a time, with a yes before each step. */ upgrades: boolean; ideas: boolean };
export const DEFAULTS: Settings = { tz: "Asia/Singapore", quiet: false, quietFrom: 23, quietTo: 7, summary: true, summaryHour: 9, cap: 0.1, autoExplain: true, hands: true, calls: "all", nag: true, forms: false, voice: "arcas", maker: false, jobs: true, builds: 2, buildNight: false, nightWork: true, reach: true, heals: true, learns: true, ideas: true, team: true, nights: true, snap: true, styles: true, apps: true, upgrades: false };

export const SCHEMA = [
  `create table if not exists meta (k text primary key, v text not null)`,
  `create table if not exists sites (id text primary key, name text not null, url text not null, private integer not null default 0, level text not null default 'all', muted_until integer not null default 0, every integer not null default 5, keyword text not null default '', extra_url text not null default '', link text not null default '', vercel_project text not null default '', vercel_team text not null default '', secret text not null, pubkey text not null, state text not null default 'new', fails integer not null default 0, slows integer not null default 0, slow_ms integer not null default 3000, last_at integer not null default 0, last_ms integer not null default 0, last_code integer not null default 0, last_error text not null default '', down_since integer not null default 0, heard_at integer not null default 0, beat_at integer not null default 0, cert_at integer not null default 0, domain_at integer not null default 0, facts_at integer not null default 0, deploy_id text not null default '', deploy_state text not null default '', deploy_at integer not null default 0, web_day text not null default '', web_n integer not null default 0, client_id text, created_at integer not null)`,
  `create table if not exists checks (site_id text not null, at integer not null, ms integer not null, ok integer not null, primary key (site_id, at)) without rowid`,
  `create table if not exists days (site_id text not null, day text not null, n integer not null default 0, ok integer not null default 0, ms integer not null default 0, worst integer not null default 0, primary key (site_id, day)) without rowid`,
  `create table if not exists events (id integer primary key, site_id text, kind text not null, level text not null, title text not null, body text not null default '', who text not null default '', contact text not null default '', link text not null default '', n integer not null default 1, at integer not null, issue_id integer, read integer not null default 0, ref text)`,
  `create index if not exists events_at on events (at)`,
  `create index if not exists events_site on events (site_id, at)`,
  `create index if not exists events_kind on events (kind, at)`,
  `create unique index if not exists events_ref on events (site_id, ref) where ref is not null`,
  `create table if not exists issues (id integer primary key, site_id text not null, kind text not null, print text not null, title text not null, detail text not null default '', place text not null default '', n integer not null default 1, first_at integer not null, last_at integer not null, state text not null default 'open', notified_at integer not null default 0, explain text not null default '', unique (site_id, print))`,
  `create index if not exists issues_state on issues (state, last_at)`,
  `create table if not exists pushed (k text primary key, at integer not null)`,
  `create table if not exists held (id integer primary key, k text not null, title text not null, body text not null, url text not null, n integer not null, after integer not null)`,
  `create table if not exists subs (endpoint text primary key, p256dh text not null, auth text not null, label text not null, at integer not null, fails integer not null default 0)`,
  `create table if not exists sessions (hash text primary key, label text not null, at integer not null, seen integer not null)`,
  `create table if not exists passkeys (id text primary key, key text not null, label text not null, at integer not null)`,
  `create table if not exists challenges (c text primary key, exp integer not null)`,
  `create table if not exists clients (id text primary key, name text not null, person text not null default '', email text not null default '', phone text not null default '', price integer not null default 0, cycle text not null default 'month', paid integer not null default 0, renews text not null default '', notes text not null default '', token text not null, created_at integer not null)`,
  `create table if not exists chats (id integer primary key, role text not null, text text not null, at integer not null, free integer not null default 0, action_id integer)`,
  `create table if not exists actions (id integer primary key, type text not null, target text not null, hours integer not null default 0, say text not null, state text not null default 'waiting', result text not null default '', at integer not null)`,
  `create table if not exists usage (day text primary key, calls integer not null default 0, tin integer not null default 0, hit integer not null default 0, tout integer not null default 0, micro integer not null default 0)`,
  `create table if not exists cache (k text primary key, v text not null, at integer not null)`,
  `create table if not exists summaries (day text primary key, text text not null, at integer not null)`,
];
/** Added after the first version went live. Each one is skipped if it is already there. */
const LATER = [
  // Version 19: mini apps for shops. Only their rules and counts.
  // Version 20: what he was taught to do himself. "files" says what every file was before and after, so a version can be put back.
  `create table if not exists upgrades (id integer primary key, ask text not null, title text not null default '', plan text not null default '', state text not null default 'plan', why text not null default '', link text not null default '', saved text not null default '', sha text not null default '', checks text not null default '', files text not null default '', did text not null default '', pics text not null default '', tests text not null default '', pull integer not null default 0, merged text not null default '', back text not null default '', at integer not null, asked_at integer not null default 0, heard_at integer not null default 0, live_at integer not null default 0, done_at integer not null default 0)`,
  `create table if not exists apps (id text primary key, make_id text not null default '', site_id text not null default '', name text not null, kind text not null, rules text not null, look text not null, state text not null default 'draft', token text not null default '', code text not null default '', try_id text not null default '', try_ends integer not null default 0, tried text not null default '', trial text not null default '', counts text not null default '', seen_at integer not null default 0, hits integer not null default 0, hits_day text not null default '', big_day text not null default '', robot integer not null default 0, at integer not null, live_at integer not null default 0)`,
  `create index if not exists apps_try on apps (try_id)`,
  `alter table sites add column repo text not null default ''`, `alter table chats add column files text not null default ''`, `alter table chats add column steps text not null default ''`,
  `alter table actions add column data text not null default ''`, `alter table actions add column done_at integer not null default 0`, `alter table usage add column web integer not null default 0`,
  `create table if not exists files (id text primary key, name text not null, type text not null, size integer not null, by text not null, text text not null default '', ready integer not null default 0, at integer not null)`,
  `create table if not exists logins (id text primary key, site_id text not null, role text not null, box text not null, url text not null default '', safe integer not null default 0, made integer not null default 0, state text not null default 'new', at integer not null, used_at integer not null default 0)`,
  `create table if not exists calls (id text primary key, issue_id integer, say text not null, tries integer not null default 0, state text not null default 'waiting', next_at integer not null, at integer not null)`,
  `create table if not exists routines (id integer primary key, say text not null, hour integer not null, days text not null default '', active integer not null default 1, last_day text not null default '')`,
  // Version 7: websites Fella makes. "spent" and "cap" are millionths of a dollar.
  `create table if not exists makes (id text primary key, name text not null default '', state text not null default 'reading', facts text not null default '', parts text not null default '', want text not null default '', look text not null default '', allow text not null default '', plan text not null default '', spent integer not null default 0, cap integer not null default 1000000, version integer not null default 0, live integer not null default 0, host text not null default '', address text not null default '', repo text not null default '', site_id text not null default '', client_id text not null default '', gone_at integer not null default 0, at integer not null, created_at integer not null)`,
  `create table if not exists sources (id integer primary key, make_id text not null, kind text not null, ref text not null, title text not null default '', sub text not null default '', state text not null default 'wait', why text not null default '', orders text not null default '', facts text not null default '', at integer not null)`,
  `create index if not exists sources_make on sources (make_id)`,
  `create table if not exists make_pics (id text primary key, make_id text not null, source_id integer not null default 0, came text not null default '', state text not null default 'raw', w integer not null default 0, h integer not null default 0, sharp real not null default 0, person integer not null default -1, tint text not null default '', used integer not null default 0, allowed integer not null default 0, allowed_by text not null default '', allowed_at integer not null default 0, at integer not null)`,
  `create index if not exists make_pics_make on make_pics (make_id)`,
  `create table if not exists versions (id integer primary key, make_id text not null, n integer not null, title text not null, files text not null, look text not null default '', by text not null default 'fella', state text not null default 'kept', pic text not null default '', at integer not null, approved_at integer not null default 0)`,
  `create index if not exists versions_make on versions (make_id, n)`,
  `create table if not exists builds (id integer primary key, make_id text not null, job text not null, part text not null default '', state text not null default 'asked', link text not null default '', why text not null default '', saved text not null default '', sha text not null default '', checks text not null default '', at integer not null, heard_at integer not null default 0, done_at integer not null default 0)`,
  `create table if not exists shares (make_id text primary key, token text not null unique, code text not null, ends_at integer not null, fails integer not null default 0, locked_until integer not null default 0, opens integer not null default 0, opened_at integer not null default 0, off integer not null default 0)`,
  `create table if not exists peeks (id text primary key, make_id text not null, who text not null, version integer not null default 0, ends_at integer not null)`,
  `create table if not exists said (id integer primary key, make_id text not null, say text not null, part text not null default '', state text not null default 'new', at integer not null)`,
  // Version 8: what a build was asked and given, and how a website goes live.
  `alter table builds add column say text not null default ''`, `alter table builds add column given text not null default ''`, `alter table builds add column n integer not null default 0`, `alter table makes add column going text not null default ''`,
  // Version 9: a website that went live, and a site that was taken down on purpose, so nobody is woken for it.
  `alter table makes add column up text not null default ''`, `alter table sites add column off integer not null default 0`,
  // Version 10: a business's own link to its menu.
  `create table if not exists doors (make_id text primary key, token text not null unique, at integer not null, used_at integer not null default 0)`,
  // Version 11: jobs in small parts, and one book for everything that costs.
  `create table if not exists jobs (id integer primary key, kind text not null, say text not null, plan text not null default '', state text not null default 'planned', night integer not null default 0, cap_micro integer not null default 0, builds integer not null default 0, from_at integer not null default 0, until_at integer not null default 0, at integer not null, why text not null default '', result text not null default '', url text not null default '', done_at integer not null default 0, seen_at integer not null default 0)`,
  `create table if not exists parts (id integer primary key, job_id integer not null, who text not null default '', does text not null, owns text not null default '', needs text not null default '', state text not null default 'waiting', tries integer not null default 0, notes text not null default '', out text not null default '', at integer not null)`,
  `create index if not exists parts_job on parts (job_id)`,
  `create table if not exists ledger (id integer primary key, job_id integer not null default 0, kind text not null, day text not null, held integer not null default 0, spent integer not null default 0, at integer not null)`,
  `create index if not exists ledger_day on ledger (day, kind)`, `create index if not exists ledger_job on ledger (job_id)`,
  // Version 16: who holds what, what helpers found out, and shops with no website.
  `create table if not exists claims (thing text primary key, job_id integer not null, part_id integer not null, at integer not null)`,
  `create table if not exists facts (id integer primary key, job_id integer not null, part_id integer not null, about text not null, key text not null, value text not null, source text not null default '', rank integer not null default 0, seen_at integer not null default 0, chosen integer not null default 0)`, `create index if not exists facts_about on facts (job_id, about)`,
  `create table if not exists shops (id integer primary key, job_id integer not null, osm text not null, name text not null, place text not null default '', away integer not null default 0, link text not null default '', social text not null default '', why text not null default '', state text not null default 'look', make_id text not null default '', v integer not null default 0, lead_id text not null default '', at integer not null)`,
  // Version 17: a shop that came from a photo.
  `alter table shops add column pic text not null default ''`, `alter table shops add column faces integer not null default 0`, `alter table shops add column picks text not null default ''`,
  // Version 18: the feel of things the owner likes.
  `create table if not exists styles (id integer primary key autoincrement, name text not null, via text not null, ref text not null default '', pic text not null default '', mood text not null, mark text not null, says text not null, liked text not null default '', at integer not null, used_at integer not null default 0)`,
  // Version 15: ideas to swipe, and a fix that comes from one.
  `create table if not exists ideas (id integer primary key, site_id text not null, sign text not null, tags text not null default '[]', title text not null, why text not null default '', ops text not null default '[]', path text not null default '/', was text not null default '', now text not null default '', state text not null default 'new', odd integer not null default 0, reason text not null default '', swiped_at integer not null default 0, fix_id integer not null default 0, at integer not null)`, `create index if not exists ideas_state on ideas (state, at)`,
  // Version 14: jobs he learned by watching. Labels only.
  `create table if not exists ways (id integer primary key, site_id text not null, login text not null default '', wide integer not null default 0, name text not null default '', how text not null default '', next text not null default '', before text not null default '', tried text not null default '', seen integer not null default 0, uses integer not null default 0, ms integer not null default 0, log text not null default '', stuck text not null default '', state text not null default 'seeing', began integer not null default 0, at integer not null, used_at integer not null default 0)`, `create index if not exists ways_site on ways (site_id, state)`,
  // Version 13: mistakes he fixes on a copy, before he asks.
  `create table if not exists fixes (id integer primary key, issue_id integer not null, site_id text not null, job_id integer not null default 0, state text not null default 'working', title text not null default '', why text not null default '', plan text not null default '', sha text not null default '', branch text not null default '', copy text not null default '', proof text not null default '', tries integer not null default 0, live_at integer not null default 0, back_sha text not null default '', at integer not null)`, `create index if not exists fixes_issue on fixes (issue_id, state)`, `alter table fixes add column idea text not null default ''`,
  // Version 12: what the owner sends in from other apps, and the buttons in Telegram.
  `create table if not exists drops (id integer primary key, kind text not null, ref text not null, note text not null default '', via text not null default 'share', at integer not null, state text not null default 'new')`,
  `create table if not exists taps (id integer primary key, word text not null, what text not null, at integer not null, used integer not null default 0)`, `create table if not exists ups (id integer primary key, at integer not null)`,
  // Version 5: people who want to try the app.
  `create table if not exists waitlist (id integer primary key, name text not null, email text not null unique, site text not null default '', at integer not null, told_at integer not null default 0)`,
  // Version 4: the longer browser.
  `alter table usage add column far integer not null default 0`,
  // Version 3: pictures, visitors, requests from clients, bills, leads and the nightly form test.
  `alter table sites add column pic text not null default ''`, `alter table sites add column full text not null default ''`, `alter table sites add column tag text not null default ''`,
  `alter table issues add column pic text not null default ''`, `alter table issues add column good text not null default ''`,
  `alter table routines add column last integer not null default 0`, `alter table routines add column path text not null default ''`,
  `create table if not exists looks (id integer primary key, site_id text not null, day text not null, at integer not null, pic text not null, was text not null default '', words text not null default '', diff text not null default '', ok integer not null default 0)`,
  `create index if not exists looks_site on looks (site_id, at)`,
  `create table if not exists shots (id integer primary key, site_id text not null, why text not null, ref integer not null default 0, tries integer not null default 0, at integer not null, unique (site_id, why, ref))`,
  `create table if not exists seen (site_id text not null, day text not null, h text not null, at integer not null, primary key (site_id, day, h)) without rowid`,
  `create table if not exists visits (site_id text not null, day text not null, what text not null, k text not null, n integer not null default 0, primary key (site_id, day, what, k)) without rowid`,
  `create table if not exists requests (id integer primary key, client_id text not null, site_id text not null, event_id integer, say text not null, x real, y real, pic text not null default '', photo text not null default '', state text not null default 'new', note text not null default '', at integer not null, done_at integer not null default 0)`,
  `create index if not exists requests_client on requests (client_id, at)`,
  `create table if not exists bills (n integer primary key, client_id text not null, what text not null, amount integer not null, due text not null, remind integer not null default 1, token text not null unique, at integer not null, paid_at integer not null default 0, reminded_at integer not null default 0)`,
  `create table if not exists income (id integer primary key, client_id text not null, amount integer not null, at integer not null, bill integer)`,
  `create table if not exists leads (id text primary key, name text not null, who text not null default '', phone text not null default '', note text not null default '', stage text not null default 'ask', at integer not null, next_at integer not null default 0)`,
  `create table if not exists notes (id integer primary key, text text not null, at integer not null)`, `alter table chats add column refs text not null default ''`, `alter table chats add column next text not null default ''`,
  `create table if not exists forms (site_id text primary key, code text not null default '', state text not null default '', why text not null default '', at integer not null default 0, ms integer not null default 0, day text not null default '')`,
];
const VERSION = "20";
let ready: Promise<void> | null = null;
export async function build(env: Env) {
  await env.DB.batch(SCHEMA.map((s) => env.DB.prepare(s)));
  for (const s of LATER) await env.DB.prepare(s).run().catch((e: unknown) => { if (!/duplicate column/i.test(String(e))) throw e; });
}
/** Creates the tables on first use, so a deploy never needs a separate database step. */
export function prepare(env: Env): Promise<void> {
  return (ready ??= (async () => {
    try { if ((await env.DB.prepare("select v from meta where k = 'schema'").first("v")) === VERSION) return; } catch {}
    await build(env);
    await env.DB.prepare("insert or replace into meta (k, v) values ('schema', ?)").bind(VERSION).run();
  })().catch((e) => { ready = null; throw e; }));
}

export const all = async <T = any>(env: Env, sql: string, ...a: unknown[]): Promise<T[]> => (await env.DB.prepare(sql).bind(...a).all()).results;
export const one = <T = any>(env: Env, sql: string, ...a: unknown[]): Promise<T | null> => env.DB.prepare(sql).bind(...a).first();
export const run = (env: Env, sql: string, ...a: unknown[]): Promise<{ meta: { changes: number; last_row_id: number } }> => env.DB.prepare(sql).bind(...a).run();

export async function settings(env: Env): Promise<Settings> { const v = await one<{ v: string }>(env, "select v from meta where k = 'settings'"); return { ...DEFAULTS, ...(v ? JSON.parse(v.v) : {}) }; }

/** Who the owner is to clients, and where they are paid and rung. Kept in the database only, never in the code. */
export type Me = { name: string; paynow: string; ring: string };
export async function owner(env: Env): Promise<Me> { const v = await one<{ v: string }>(env, "select v from meta where k = 'me'"); return { name: "", paynow: "", ring: "", ...(v ? JSON.parse(v.v) : {}) }; }
export const meta = async (env: Env, k: string) => (await one<{ v: string }>(env, "select v from meta where k = ?", k))?.v ?? "";
export const getMeta = async (env: Env, k: string) => (await one<{ v: string }>(env, "select v from meta where k = ?", k))?.v;
export const setMeta = (env: Env, k: string, v: string) => run(env, "insert or replace into meta (k, v) values (?, ?)", k, v);
/** A Singapore number without its country code gets one. */
export const intl = (s: unknown) => { const d = String(s ?? "").replace(/\D/g, ""); return d.length === 8 ? `65${d}` : d.length >= 9 && d.length <= 15 ? d : ""; };

const fmts = new Map<string, Intl.DateTimeFormat>();
const fmt = (tz: string) => { let f = fmts.get(tz); if (!f) fmts.set(tz, (f = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }))); return f; };
/** The owner's local date and time. */
export function local(at: number, tz: string) { const p = Object.fromEntries(fmt(tz).formatToParts(at).map((x) => [x.type, x.value])); return { day: `${p.year}-${p.month}-${p.day}`, hour: +p.hour, minute: +p.minute }; }
/** When the owner's current day began. */
export function dayStart(at: number, tz: string) { const { hour, minute } = local(at, tz); return Math.floor(at / 60000) * 60000 - (hour * 60 + minute) * 60000; }
export const isQuiet = (s: Settings, hour: number) => s.quiet && s.quietFrom !== s.quietTo && (s.quietFrom < s.quietTo ? hour >= s.quietFrom && hour < s.quietTo : hour >= s.quietFrom || hour < s.quietTo);

export const MIN = 60_000, HOUR = 3_600_000, DAY = 86_400_000;
const enc = new TextEncoder();
export const bytes = (s: string) => enc.encode(s);
export const hex = (b: ArrayBuffer | Uint8Array) => [...new Uint8Array(b as ArrayBuffer)].map((x) => x.toString(16).padStart(2, "0")).join("");
export const b64u = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b as ArrayBuffer))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
export const unb64u = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
export const sha = async (s: string | Uint8Array) => new Uint8Array(await crypto.subtle.digest("SHA-256", (typeof s === "string" ? bytes(s) : s) as BufferSource));
export const token = (n = 24) => b64u(crypto.getRandomValues(new Uint8Array(n)));
export async function hmac(secret: string, text: string) { const k = await crypto.subtle.importKey("raw", bytes(secret) as BufferSource, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]); return hex(await crypto.subtle.sign("HMAC", k, bytes(text) as BufferSource)); }
/** Compares hashes, so timing says nothing about where two values differ. */
export async function same(a: string, b: string) { const [x, y] = await Promise.all([sha(a), sha(b)]); let d = 0; for (let i = 0; i < 32; i++) d |= x[i] ^ y[i]; return d === 0; }

export const short = (s: unknown, n: number) => { const t = String(s ?? "").replace(/[\u0000-\u0008\u000b-\u001f]/g, "").trim(); return t.length > n ? t.slice(0, n - 1) + "…" : t; };
/** Only web, mail and phone links may be stored; anything else becomes empty. */
export const safeUrl = (s: unknown) => { try { const u = new URL(String(s)); return u.protocol === "https:" || u.protocol === "http:" ? u.href : ""; } catch { return ""; } };
/** Takes personal details and keys out of text before it is kept as an error or shown to the AI. */
export const scrub = (s: string) => s
  .replace(/\beyJ[\w-]+\.[\w-]+\.[\w-]*/g, "[key]").replace(/\b(sk|pk|rk|sb|ghp|gho|xox[abp]|whsec|re)[-_][\w-]{12,}/g, "[key]").replace(/\bBearer\s+\S+/gi, "Bearer [key]")
  .replace(/([?&](?:token|key|code|secret|password|email|phone|name)=)[^&\s"']+/gi, "$1[hidden]").replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, "[email]").replace(/\b[STFGM]\d{7}[A-Z]\b/gi, "[id]").replace(/(?<![\w.:])\+?\d(?:[ -]?\d){7,14}(?![\w.:])/g, "[number]");
export const plural = (n: number, a: string, b = a + "s") => `${n} ${n === 1 ? a : b}`;
export const ago = (ms: number) => { const m = Math.max(1, Math.round(ms / MIN)); return m < 60 ? plural(m, "minute") : m < 2880 ? plural(Math.round(m / 60), "hour") : plural(Math.round(m / 1440), "day"); };
