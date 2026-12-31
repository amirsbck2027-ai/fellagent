/** Signals from the sites. Signed ones come from a site's server or database, unsigned ones from a visitor's browser. */
import { DAY, hex, hmac, local, MIN, one, plural, run, same, scrub, safeUrl, settings, sha, short, type Env, type Level, type Site } from "./db";
import { chase } from "./calls";
import { notify } from "./notify";
import { explain } from "./ai";
import { arrived } from "./forms";
import { cameBack } from "./live";
import { queue } from "./looks";
import { visit } from "./visits";
export const KINDS = { error: ["App error", "important"], message: ["New message", "normal"], signup: ["New sign-up", "normal"], form: ["Form sent", "normal"], payment: ["Payment", "normal"], urgent: ["Needs help now", "critical"], note: ["Note", "normal"] } as const satisfies Record<string, readonly [string, Level]>;
export type Kind = keyof typeof KINDS;
const BROWSER: Kind[] = ["error", "message", "signup", "form"];
const MANY: Record<Kind, [string, string]> = { error: ["app error", "app errors"], message: ["new message", "new messages"], signup: ["new sign-up", "new sign-ups"], form: ["form sent", "forms sent"], payment: ["payment", "payments"], urgent: ["request for help", "requests for help"], note: ["note", "notes"] };
export type Signal = { kind: Kind; title: string; body: string; who: string; contact: string; place: string; link: string; n: number; at: number };

/** Same fault, same print: numbers, ids and addresses are taken out before comparing. */
export const shape = (s: string) => s.toLowerCase().replace(/https?:\/\/\S+/g, "url").replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, "id").replace(/\b[0-9a-f]{12,}\b/g, "id").replace(/\d+/g, "0").replace(/\s+/g, " ").trim().slice(0, 300);
export const print = async (kind: string, title: string, place: string) => hex(await sha(`${kind}|${shape(title)}|${shape(place)}`)).slice(0, 20);

/** Turns whatever arrived into something safe to keep. A private site keeps only the type, a count, the time and a link. */
export function clean(raw: any, site: Pick<Site, "private" | "link">, now: number): Signal | null {
  const kind = raw?.kind as Kind; if (!Object.hasOwn(KINDS, kind)) return null;
  const n = Math.min(9999, Math.max(1, Math.floor(Number(raw.n) || 1))), t = Number(raw.at), at = t > now - 7 * DAY && t <= now + MIN ? Math.floor(t) : now, link = safeUrl(raw.link) || site.link;
  if (site.private) { const label = short(raw.label, 32); return { kind, n, at, link, title: /^[A-Za-z][A-Za-z -]*$/.test(label) ? label : KINDS[kind][0], body: "", who: "", contact: "", place: "" }; }
  const tidy = kind === "error" ? scrub : (s: string) => s;
  return { kind, n, at, link, title: tidy(short(raw.title, 160)) || short(raw.label, 60) || KINDS[kind][0], body: tidy(short(raw.body, kind === "error" ? 1500 : 4000)), who: short(raw.who, 80), contact: short(raw.contact, 120), place: tidy(short(raw.place, 200)) };
}

/** Adds to a problem or opens it. `fresh` means it is worth telling the owner. */
export async function raise(env: Env, site: Pick<Site, "id">, p: { kind: string; print: string; title: string; detail?: string; place?: string; n?: number }, now: number): Promise<{ id: number; fresh: boolean }> {
  const had = await one(env, "select id, state, notified_at from issues where site_id = ? and print = ?", site.id, p.print), fresh = !had || had.state !== "open" || now - had.notified_at > DAY;
  const row = await one<{ id: number }>(env, `insert into issues (site_id, kind, print, title, detail, place, n, first_at, last_at, notified_at) values (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?8, ?8)
    on conflict (site_id, print) do update set n = n + excluded.n, last_at = excluded.last_at, state = 'open', title = excluded.title, detail = case when excluded.detail <> '' then excluded.detail else detail end, notified_at = case when ?9 then excluded.notified_at else notified_at end returning id`, site.id, p.kind, p.print, p.title, p.detail ?? "", p.place ?? "", p.n ?? 1, now, fresh ? 1 : 0);
  return { id: row!.id, fresh };
}
export const settle = (env: Env, siteId: string, printed: string) => run(env, "update issues set state = 'fixed' where site_id = ? and print = ? and state = 'open'", siteId, printed);

export async function record(env: Env, site: Site, s: Signal, ref: string | null, now: number, later: (p: Promise<unknown>) => void) {
  const level = KINDS[s.kind][1], put = await run(env, "insert or ignore into events (site_id, kind, level, title, body, who, contact, link, n, at, read, ref) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", site.id, s.kind, level, s.title, s.body, s.who, s.contact, s.link, s.n, s.at, s.kind === "message" || s.kind === "urgent" ? 0 : 1, ref);
  if (!put.meta.changes) return false;
  const id = put.meta.last_row_id;
  if (s.kind === "error" || s.kind === "urgent") {
    const i = await raise(env, site, { kind: s.kind, print: await print(s.kind, s.title, s.place), title: s.title, detail: s.body, place: s.place, n: s.n }, now); await run(env, "update events set issue_id = ? where id = ?", i.id, id);
    if (s.kind === "urgent") later(chase(env, "urgent", i.id, `Someone needs help on ${site.name}.`, now));
    if (s.kind === "urgent" || i.fresh) later(notify(env, { site, kind: s.kind, level, title: s.kind === "urgent" ? `${site.name} needs you` : `Something broke on ${site.name}`, body: site.private ? `${plural(s.n, ...MANY[s.kind])}. Open ${site.name} for the details.` : s.title, url: `/${s.kind === "urgent" ? "alarm" : "issue"}/${i.id}`, n: s.n }, now));
    if (s.kind === "error" && i.fresh && env.AGENT) await queue(env, site.id, "issue", i.id, now);
    if (s.kind === "error" && i.fresh && !site.private) later(explain(env, i.id, true).catch((e) => console.error("explain", String(e))));
  } else {
    const what = s.n > 1 ? `${plural(s.n, ...MANY[s.kind])}.` : site.private ? `${s.title}.` : s.kind === "message" ? `${s.who ? `${s.who}: ` : ""}${short(s.body || s.title, 140)}` : s.who ? `${s.who}. ${s.title}` : s.title;
    later(notify(env, { site, kind: s.kind, level, title: s.kind === "message" ? `Message on ${site.name}` : site.name, body: what, url: s.kind === "message" ? `/message/${id}` : `/site/${site.id}`, n: s.n }, now));
  }
  return true;
}

/** When each kind of connection was last heard: the page script, the site's own Supabase, or its server. Kept to a write every ten minutes. */
const hear = (env: Env, site: string, way: "web" | "db" | "server", now: number) => run(env, "insert into meta (k, v) values (?1, ?2) on conflict (k) do update set v = excluded.v where cast(excluded.v as integer) - cast(meta.v as integer) > 600000", `heard:${way}:${site}`, String(now));

const cors = (o: string) => ({ "access-control-allow-origin": o, vary: "origin", "access-control-allow-headers": "content-type", "access-control-max-age": "86400" });
export async function ingest(req: Request, env: Env, siteId: string, later: (p: Promise<unknown>) => void): Promise<Response> {
  const origin = req.headers.get("origin") ?? "", now = Date.now(), url = new URL(req.url), signed = req.headers.has("x-fella-sign");
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(origin || "*") });
  const head = signed ? {} : cors(origin || "*"), say = (status: number, error?: string) => Response.json(error ? { error } : { ok: true }, { status, headers: head });
  if (req.method !== "POST") return say(405, "Send a POST.");
  if (env.LIMIT_IN && !(await env.LIMIT_IN.limit({ key: `${siteId}:${req.headers.get("cf-connecting-ip") ?? ""}` })).success) return say(429, "Too many signals. Wait a minute.");
  const text = await req.text(); if (text.length > 32_000) return say(413, "Too big.");
  const site = await one<Site>(env, "select * from sites where id = ?", siteId); if (!site) return say(404, "No such site.");
  if (signed) {
    const t = Number(req.headers.get("x-fella-time")); if (!(Math.abs(now / 1000 - t) < 300)) return say(401, "The time on this signal is off.");
    if (!(await same(req.headers.get("x-fella-sign")!, await hmac(site.secret, `${t}.${text}`)))) return say(401, "The signature is wrong.");
  } else {
    if (site.private) return say(403, "This site only takes signed signals.");
    if (url.searchParams.get("k") !== site.pubkey || origin !== new URL(site.url).origin) return say(401, "Wrong key or address.");
  }
  let body: any; try { body = JSON.parse(text); } catch { return say(400, "That isn't JSON."); }
  if (!signed && body?.kind === "visit" && (await cameBack(env, site.id, "visit", body.from, now))) return say(200);
  if (!signed && body?.kind === "visit") { await hear(env, site.id, "web", now); await visit(env, site, req, body, (await settings(env)).tz, now); if (now - site.heard_at > 10 * MIN) await run(env, "update sites set heard_at = ? where id = ?", now, site.id); return say(200); }
  await hear(env, site.id, signed ? (body?.beat ? "db" : "server") : "web", now);
  const list = (Array.isArray(body?.events) ? body.events : body?.kind ? [body] : []).slice(0, signed ? 25 : 5);
  if (!signed) { // A visitor's browser can be made to lie, so it gets a small daily allowance.
    const day = local(now, (await settings(env)).tz).day, used = site.web_day === day ? site.web_n : 0; if (used >= 300) return say(429, "Daily limit reached.");
    await run(env, "update sites set web_day = ?, web_n = ?, heard_at = ? where id = ?", day, used + Math.max(1, list.length), now, site.id);
  } else await run(env, "update sites set heard_at = ?1, beat_at = case when ?2 then ?1 else beat_at end where id = ?3", now, body?.beat ? 1 : 0, site.id);
  const batch = signed ? short(body?.batch, 60) || req.headers.get("x-fella-sign")!.slice(0, 40) : null;
  for (let i = 0; i < list.length; i++) { const s = clean(list[i], site, now); if (s && ["message", "form"].includes(s.kind) && (await arrived(env, site.id, `${s.body} ${s.title} ${s.who}`, now))) continue; if (!signed && s?.kind === "error" && (await cameBack(env, site.id, "error", s.title, now))) continue; if (s && (signed || BROWSER.includes(s.kind))) await record(env, site, signed ? s : { ...s, n: 1, at: now }, batch && `${batch}:${i}`, now, later); }
  if (signed && body?.beat) await settle(env, site.id, "silent");
  return say(200);
}
