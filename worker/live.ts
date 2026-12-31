/** Putting a website live, and connecting it to Fella. Only the exact version the owner approved goes out, only after its own yes,
 *  and "live" is said only once a visitor would really see it and one marked test of each thing has come back. */
import { agent, all, getMeta, hex, MIN, one, run, setMeta, sha, short, token, type Env, type Site } from "./db";
import { at, inspect } from "./build";
import { text, version, wrong, type Refs, type Version } from "./drafts";
import { make, touch, type Make } from "./maker";
import { formDone, began } from "./forms";
import { queue } from "./looks";
import { send } from "./push";
import { check } from "./watch";

export type Host = "cloudflare" | "vercel";
export type Up = { state: "" | "going" | "checking" | "part" | "live" | "no" | "off"; n: number; at: number; /** Its name at the host. "claimed" means the name was free when it was taken, so whatever is there now is this site. */ script: string; claimed?: boolean; project?: string; /** Changes with every upload, and comes back from the live address. */ rel: string; steps: Record<string, number>; tries: number; tested: number; /** Only a price, a time or a photo changed. */ small?: boolean; /** When the last test was sent. */ asked?: number; why: string; by: string };
const NONE: Up = { state: "", n: 0, at: 0, script: "", rel: "", steps: {}, tries: 0, tested: 0, why: "", by: "" };
export const upOf = (m: Make): Up => (m.up ? { ...NONE, ...JSON.parse(m.up) } : { ...NONE });
const keep = (env: Env, m: Make, up: Up, more: Partial<Make> = {}) => { m.up = JSON.stringify(up); Object.assign(m, more); return touch(env, m.id, { up: m.up, ...more }); };
/** What the browser on Fella's side can do for this. Null means it is busy or switched off. */
export interface Tester { test(site: Site, code: string, form: boolean): Promise<{ form: "sent" | "none" | "hard" | number } | null> }

/* The hosts */
class Slow extends Error {}
const call = async (url: string, init: RequestInit, ms = 45000): Promise<{ status: number; j: any }> => { let r: Response; try { r = await fetch(url, { ...init, signal: AbortSignal.timeout(ms) }); } catch { throw new Slow("It didn't answer in time."); } return { status: r.status, j: await r.json().catch(() => ({})) }; };
export const hosts = (env: Env) => ({ cloudflare: !!(env.CLOUDFLARE_SITES_TOKEN && env.CLOUDFLARE_SITES_ACCOUNT), vercel: !!env.VERCEL_SITES_TOKEN });
async function cf(env: Env, path: string, init: RequestInit = {}): Promise<any> {
  if (!hosts(env).cloudflare) throw new Error("Cloudflare isn't connected yet."); const h = new Headers(init.headers); if (!h.has("authorization")) h.set("authorization", `Bearer ${env.CLOUDFLARE_SITES_TOKEN}`); if (typeof init.body === "string") h.set("content-type", "application/json");
  const { status, j } = await call(`${at(env, "https://api.cloudflare.com")}/client/v4/accounts/${encodeURIComponent(env.CLOUDFLARE_SITES_ACCOUNT!)}${path}`, { ...init, headers: h }); if (status < 300 && j.success !== false) return j.result; if (status >= 500) throw new Slow("Cloudflare had a problem.");
  throw new Error(status === 401 || status === 403 ? "Cloudflare didn't accept CLOUDFLARE_SITES_TOKEN." : status === 429 ? "Cloudflare asked me to slow down. Try again in a few minutes." : `Cloudflare said: ${short(j.errors?.[0]?.message ?? `error ${status}`, 140)}`);
}
async function vc(env: Env, path: string, init: RequestInit = {}): Promise<any> {
  if (!hosts(env).vercel) throw new Error("Vercel isn't connected yet."); const u = `${at(env, "https://api.vercel.com")}${path}${env.VERCEL_SITES_TEAM ? `${path.includes("?") ? "&" : "?"}teamId=${encodeURIComponent(env.VERCEL_SITES_TEAM)}` : ""}`, { status, j } = await call(u, { ...init, headers: { authorization: `Bearer ${env.VERCEL_SITES_TOKEN}`, ...(typeof init.body === "string" ? { "content-type": "application/json" } : {}), ...(init.headers as any) } }); if (status < 300) return j; if (status === 404) return null; if (status >= 500) throw new Slow("Vercel had a problem.");
  throw new Error(status === 401 || status === 403 ? "Vercel didn't accept VERCEL_SITES_TOKEN." : `Vercel said: ${short(j.error?.message ?? `error ${status}`, 140)}`);
}
/** Stand-ins on the owner's own computer serve the finished site too. */
const local = (env: Env) => (at(env, "https://x.test") !== "https://x.test" ? env.LOCAL_SITES ?? "" : "");
const slug = (s: string) => s.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40).replace(/-+$/, "");
const TAKEN = new Set(["fella", "fella-sites", "www", "api", "admin", "app"]);
/** Picks where it will live. Nothing is made yet. A name that already exists there is never touched, because it belongs to something else. */
export async function setHost(env: Env, m: Make, b: any): Promise<object> {
  const up = upOf(m), h = b.host as Host; if (m.live && up.state !== "off") throw new Error("It's live already. Take it down first."); if (up.state === "going" || up.state === "checking") throw new Error("It's going live right now."); if (h !== "cloudflare" && h !== "vercel") throw new Error("Pick one of them."); if (!hosts(env)[h]) throw new Error(`${h === "cloudflare" ? "Cloudflare" : "Vercel"} isn't connected yet.`); if (h === "vercel" && b.pays !== true) throw new Error("Vercel costs money, so it needs your yes.");
  const n = slug(short(b.name, 60) || m.name); if (n.length < 3) throw new Error("Give it a name with at least three letters."); if (up.claimed && up.script === n && m.host === h) return { address: m.address }; if (up.claimed && m.live) throw new Error("It has an address already. Bring it back with that one."); if (TAKEN.has(n)) throw new Error("That name is taken. Try another."); let address = "";
  if (h === "cloudflare") { const [l, s] = await Promise.all([cf(env, "/workers/scripts"), cf(env, "/workers/subdomain").catch((e) => { if (e instanceof Slow) throw e; return null; })]); if (!s?.subdomain) throw new Error("That Cloudflare account has no free address yet. Open Workers there once, and it makes one."); if ((l as any[]).some((x) => x.id === n)) throw new Error("That name is taken. Try another."); address = local(env) || `https://${n}.${s.subdomain}.workers.dev`; }
  else { if (await vc(env, `/v9/projects/${n}`)) throw new Error("That name is taken. Try another."); address = local(env) || `https://${n}.vercel.app`; }
  if (await one(env, "select 1 from makes where id <> ? and address = ? and gone_at = 0", m.id, address)) throw new Error("That name is taken. Try another."); await keep(env, m, { ...NONE, script: n }, { host: h, address }); return { address };
}

/* Is it ready? */
const sound = new Map<number, { ok: boolean; s: string; look: string[] }>();
/** Reads every file of a version once. Versions never change, so the answer is kept. */
export async function safe(env: Env, m: Make, v: Version) {
  const had = sound.get(v.id); if (had) return had; const refs: Refs = JSON.parse(v.files), look: Record<string, { text?: string; size: number }> = {}, bad: string[] = []; for (const [k, r] of Object.entries(refs)) { if (r.pic || r.face || !/^(text\/|application\/json)/.test(r.type)) { look[k] = { size: r.size }; continue; } const t = await text(env, r); if (!t && r.size) bad.push(`I couldn't open ${k}.`); look[k] = { text: t, size: r.size }; bad.push(...wrong(k, t)); }
  if (!refs["index.html"]) bad.push("There's no front page."); const o = { ok: !bad.length, s: bad[0] ?? `${Object.keys(refs).length} files read, nothing hidden`, look: inspect(look, m).filter((c) => c.ok === false && !/keys/.test(c.t)).map((c) => `${c.t}: ${c.s}`) }; if (!bad.some((x) => x.startsWith("I couldn't"))) { if (sound.size > 40) sound.clear(); sound.set(v.id, o); } return o;
}
/** The photos this exact version shows, and how many of them nobody has said yes to. */
async function photos(env: Env, m: Make, v: Version) { const ids = [...new Set(Object.values(JSON.parse(v.files) as Refs).flatMap((r) => (r.pic ? [r.pic.replace(/-[bms]$/, "")] : [])))], ok = new Set((await all<{ id: string }>(env, "select id from make_pics where make_id = ? and allowed = 1", m.id)).map((x) => x.id)); return { n: ids.length, left: ids.filter((x) => !ok.has(x)).length }; }
export async function liveView(env: Env, id: string) {
  const m = await make(env, id); if (!m) return null; const v = m.version ? await version(env, id, m.version) : null, up = upOf(m), s = m.site_id ? await one<Site>(env, "select id, name, state, last_at, last_code, pic, heard_at from sites where id = ?", m.site_id) : null;
  return { up: { state: up.state, n: up.n, at: up.at, steps: { ...up.steps, ...(s?.pic && up.state === "live" ? { picture: up.steps.picture || 1 } : {}) }, why: up.why, script: up.script }, hosts: hosts(env), host: m.host, address: m.address, live: m.live, now: m.version, title: v?.title ?? "", approved: v?.approved_at ?? 0, photos: v ? await photos(env, m, v) : { n: 0, left: 0 }, safe: v ? await safe(env, m, v) : { ok: false, s: "Pick a look first", look: [] }, form: v ? await hasForm(env, v) : false, site: s, robot: false, suggest: slug(m.name), gone: m.gone_at };
}
const hasForm = async (env: Env, v: Version) => /data-fella="message"/.test(await text(env, (JSON.parse(v.files) as Refs)["index.html"]));
/** "They're happy with this one." It counts for this version only. */
export async function approve(env: Env, m: Make, b: any) { if (b.yes !== true) throw new Error("That needs your yes."); if (+b.n !== m.version) throw new Error("The draft changed since you looked. Look at it once more."); await run(env, "update versions set approved_at = ? where make_id = ? and n = ?", Date.now(), m.id, m.version); return {}; }

/* What goes out */
const app = (env: Env) => (env.APP_URL ?? "").replace(/\/$/, "");
export const locks = (env: Env, rel: string): Record<string, string> => ({
  "Content-Security-Policy": `default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self' ${new URL(app(env)).origin}; form-action 'self'; base-uri 'none'; frame-ancestors 'none'`,
  "Strict-Transport-Security": "max-age=31536000", "X-Content-Type-Options": "nosniff", "X-Frame-Options": "DENY", "Referrer-Policy": "strict-origin-when-cross-origin", "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()", "Cross-Origin-Opener-Policy": "same-origin", "X-Site-Version": rel });
const LOST = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Not here</title><link rel="stylesheet" href="/site.css"></head><body><main style="padding:18vh 24px"><h1 style="font-size:44px">That page isn't here</h1><p style="margin-top:18px"><a href="/">Go to the front page</a></p></main></body></html>`;
const attr = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;");
type Out = { path: string; data: Uint8Array; type: string };
/** The files as visitors get them: the approved ones, plus Fella's own small script from the site's own address. */
export async function pack(env: Env, v: Version, site: Pick<Site, "id" | "pubkey">): Promise<Out[]> {
  const refs: Refs = JSON.parse(v.files), out: Out[] = [], enc = new TextEncoder(), own = await env.ASSETS.fetch(new Request("https://assets/fella.js")); if (!own.ok) throw new Error("I couldn't find my own script."); out.push({ path: "/fella.js", data: new Uint8Array(await own.arrayBuffer()), type: "text/javascript; charset=utf-8" });
  const line = `<script src="/fella.js" data-site="${attr(site.id)}" data-key="${attr(site.pubkey)}" data-to="${attr(app(env))}" data-forms="off" defer></script>`;
  for (const [k, r] of Object.entries(refs)) {
    if (k === "content.json" || k === "fella.js" || k.startsWith("_") || k.includes("..")) continue; const path = `/${k}`;
    if (!r.pic && !r.face && /^(text\/|application\/json)/.test(r.type)) { let t = await text(env, r); if (!t && r.size) throw new Error(`I couldn't open ${k}, so nothing went out.`); const bad = wrong(k, t); if (bad.length) throw new Error(`${bad[0]} I stopped there.`); if (r.type === "text/html") { t = t.replace(/<meta\b[^>]*name="robots"[^>]*>/gi, ""); t = /<\/body>/i.test(t) ? t.replace(/<\/body>/i, () => `${line}\n</body>`) : t + line; } out.push({ path, data: enc.encode(t), type: `${r.type}; charset=utf-8` }); continue; }
    const x = r.face ? await env.ASSETS.fetch(new Request(`https://assets/type/${r.face}`)) : await agent(env, `/file/${r.pic ?? r.id}`); if (!x.ok) throw new Error(`I couldn't open ${r.pic ? "one of the photos" : k}, so nothing went out.`); out.push({ path, data: new Uint8Array(await x.arrayBuffer()), type: r.type });
  }
  const has = (p: string) => out.some((x) => x.path === p); if (!has("/404.html")) out.push({ path: "/404.html", data: enc.encode(LOST), type: "text/html; charset=utf-8" }); if (!has("/robots.txt")) out.push({ path: "/robots.txt", data: enc.encode("User-agent: *\nAllow: /\n"), type: "text/plain; charset=utf-8" }); return out;
}
const b64 = (d: Uint8Array) => { let s = ""; for (let i = 0; i < d.length; i += 32768) s += String.fromCharCode(...d.subarray(i, i + 32768)); return btoa(s); };
async function toCloudflare(env: Env, up: Up, files: Out[]) {
  const by = new Map<string, Out>(), manifest: Record<string, { hash: string; size: number }> = {}; for (const f of files) { const h = hex(await sha(new Uint8Array([...new TextEncoder().encode(`${f.type}\n`), ...f.data]))).slice(0, 32); by.set(h, f); manifest[f.path] = { hash: h, size: f.data.length }; }
  const s = `/workers/scripts/${encodeURIComponent(up.script)}`, open = await cf(env, `${s}/assets-upload-session`, { method: "POST", body: JSON.stringify({ manifest }) }), l: string[][] = open?.buckets ?? []; let jwt = open?.jwt as string; const pass = jwt; if (!pass) throw new Error("Cloudflare gave no place to put the files.");
  for (const [i, b] of l.entries()) { const form = new FormData(); for (const h of b) { const f = by.get(h); if (!f) throw new Error("Cloudflare asked for a file I don't have."); form.append(h, new File([b64(f.data)], h, { type: f.type }), h); } const r = await cf(env, "/workers/assets/upload?base64=true", { method: "POST", body: form, headers: { authorization: `Bearer ${pass}` } }); if (i === l.length - 1) { jwt = r?.jwt; if (!jwt) throw new Error("Cloudflare didn't get all the files. Try again."); } }
  const heads = `/*\n${Object.entries(locks(env, up.rel)).map(([k, v]) => `  ${k}: ${v}`).join("\n")}\n/type/*\n  Cache-Control: public, max-age=31536000, immutable\n/img/*\n  Cache-Control: public, max-age=31536000, immutable\n`, meta = new FormData(); meta.append("metadata", new File([JSON.stringify({ compatibility_date: "2026-12-01", assets: { jwt, config: { html_handling: "auto-trailing-slash", not_found_handling: "404-page", _headers: heads } } })], "metadata.json", { type: "application/json" }));
  await cf(env, s, { method: "PUT", body: meta }); await cf(env, `${s}/subdomain`, { method: "POST", body: JSON.stringify({ enabled: true, previews_enabled: false }) });
}
async function toVercel(env: Env, up: Up, files: Out[]) {
  const head = (source: string, h: Record<string, string>) => ({ source, headers: Object.entries(h).map(([key, value]) => ({ key, value })) }), forever = { "Cache-Control": "public, max-age=31536000, immutable" }, conf = JSON.stringify({ cleanUrls: true, headers: [head("/(.*)", locks(env, up.rel)), head("/type/(.*)", forever), head("/img/(.*)", forever)] }), list: object[] = [{ file: "vercel.json", data: conf }]; let sent = 0;
  // Small files travel inside the request. Bigger ones go up one by one, and there is only room for so many.
  for (const f of files) { if (f.data.length < 90_000) { list.push({ file: f.path.slice(1), data: b64(f.data), encoding: "base64" }); continue; } if (++sent > 40) throw new Error("There are too many big photos for one go. Use fewer."); const d = hex(await crypto.subtle.digest("SHA-1", f.data as BufferSource)); await vc(env, "/v2/files", { method: "POST", body: f.data as BodyInit, headers: { "content-type": "application/octet-stream", "x-vercel-digest": d } }); list.push({ file: f.path.slice(1), sha: d, size: f.data.length }); }
  const r = await vc(env, "/v13/deployments?skipAutoDetectionConfirmation=1", { method: "POST", body: JSON.stringify({ name: up.script, target: "production", files: list, projectSettings: { framework: null, buildCommand: null, installCommand: null, outputDirectory: null } }) }); if (r?.projectId) up.project = String(r.projectId);
}

/* Going */
const FRESH = 4 * MIN;
/** The owner's yes for one version. Everything is checked again here, because the page they looked at may be old. */
export async function goLive(env: Env, m: Make, b: any, by = "you", /** A new price or photo on the site as it is. The draft may be further along. */ small = false): Promise<object> {
  if (b.yes !== true) throw new Error("Going live needs your yes."); if (m.gone_at) throw new Error("It's deleted. Bring it back first."); const v = await version(env, m.id, +b.n || 0); if (!v || (!small && +b.n !== m.version)) throw new Error("The draft changed since you looked. Look at it once more."); if (!v.approved_at) throw new Error("Nobody has said they're happy with this version yet."); if (!m.host || !m.address) throw new Error("Pick where it should live first."); if (!hosts(env)[m.host as Host]) throw new Error(`${m.host === "vercel" ? "Vercel" : "Cloudflare"} isn't connected yet.`); if (!app(env)) throw new Error("I don't know my own address, so it couldn't report to me.");
  const p = await photos(env, m, v); if (p.left) throw new Error(`${p.left === 1 ? "One photo has" : `${p.left} photos have`} no yes yet. Ask them first, or leave ${p.left === 1 ? "it" : "them"} out.`); const s = await safe(env, m, v); if (!s.ok) throw new Error(`${s.s} It can't go live like this.`);
  const was = upOf(m), now = Date.now(); if (was.state === "going" && now - was.at < FRESH) throw new Error("It's on its way already."); const up: Up = { ...was, state: "going", n: v.n, at: now, rel: `${v.n}.${token(6)}`, steps: {}, tries: 0, tested: 0, asked: 0, why: "", by, claimed: true, small }; /* What already came back stays: the form and the counter are the same ones. */ if (small) { for (const k of ["error", "message", "visit", "picture"]) if (was.steps[k]) up.steps[k] = was.steps[k]; }
  /* The name was free when it was picked. This looks again, so nothing that came since is written over. */ if (!was.claimed && (m.host === "cloudflare" ? ((await cf(env, "/workers/scripts")) as any[]).some((x) => x.id === up.script) : await vc(env, `/v9/projects/${up.script}`))) throw new Error("Someone took that name. Pick another.");
  // Two taps at once: only the first one gets to go.
  if (!(await run(env, "update makes set up = ?, at = ? where id = ? and up = ?", JSON.stringify(up), now, m.id, m.up)).meta.changes) throw new Error("It's on its way already."); m.up = JSON.stringify(up);
  try {
    const site = await row(env, m), files = await pack(env, v, site); if (m.host === "cloudflare") await toCloudflare(env, up, files); else await toVercel(env, up, files); up.state = "checking"; await keep(env, m, up);
  } catch (e) { const slow = e instanceof Slow; up.state = slow ? "checking" : "no"; up.why = slow ? "" : `${short((e as Error).message, 200)}${m.live && was.state !== "off" ? " The version before is still up." : ""}`; await keep(env, m, up); if (!slow) throw new Error(up.why); }
  return { state: up.state };
}
/** The site as Fella watches it. It stays switched off until a visitor could really see it. */
async function row(env: Env, m: Make): Promise<Site> {
  let s = m.site_id ? await one<Site>(env, "select * from sites where id = ?", m.site_id) : null; if (!s) { const id = `${slug(m.name).slice(0, 24) || "site"}-${token(3).toLowerCase().replace(/[^a-z0-9]/g, "x")}`; await run(env, "insert into sites (id, name, url, secret, pubkey, client_id, repo, off, created_at) values (?, ?, ?, ?, ?, ?, ?, 1, ?)", id, short(m.name, 60) || "New website", m.address, token(32), token(12), m.client_id || null, "", Date.now()); await touch(env, m.id, { site_id: id }); m.site_id = id; s = await one<Site>(env, "select * from sites where id = ?", id); }
  if (s!.url !== m.address) await run(env, "update sites set url = ? where id = ?", m.address, s!.id); return { ...s!, url: m.address };
}
const testKey = (site: string, what: string) => `golive:${site}:${what}`, WAY = ["error", "visit"] as const;
/** True when an error or a visit is only Fella's own test coming back. */
export async function cameBack(env: Env, site: string, what: "error" | "visit", said: unknown, now: number): Promise<boolean> { const code = /^FELLA-TEST-[A-Z0-9]{8}$/.exec(String(said ?? ""))?.[0]; if (!code) return false; const k = testKey(site, what); if ((await getMeta(env, k)) === code) await setMeta(env, k, `ok|${now}`); return true; }
const seen = async (env: Env, site: string, what: string) => { const v = (await getMeta(env, testKey(site, what))) ?? ""; return v.startsWith("ok|") ? Number(v.slice(3)) : 0; };
export const STEPS = ["made", "up", "versions", "error", "message", "visit", "picture"] as const;
const NAME: Record<string, string> = { made: "the new version", up: "the uptime check", versions: "new versions", error: "errors", message: "messages", visit: "visitors", picture: "the first picture" };
/** From the minute clock: looks at every site that is on its way, and ticks off only what really happened. */
export async function watchLive(env: Env, desk: Tester, tz: string, hands: boolean, now = Date.now()) { for (const m of await all<Make>(env, `select * from makes where up like '%"state":"checking"%' or up like '%"state":"going"%' order by at limit 3`)) await watch1(env, m, desk, tz, hands, now).catch((e) => console.error("live", String((e as Error).stack ?? e))); }
async function watch1(env: Env, m: Make, desk: Tester, tz: string, hands: boolean, now: number) {
  const up = upOf(m), v = await version(env, m.id, up.n); if (up.state === "going") { if (now - up.at < FRESH) return; /* It was cut off on the way. The address itself says whether it got there. */ up.state = "checking"; } const save = (more: Partial<Make> = {}) => keep(env, m, up, more), tick = (k: string) => { up.steps[k] ||= now; }; if (!v) return;
  if (!up.steps.made) {
    const r = await fetch(`${m.address}/?v=${now}`, { headers: { "cache-control": "no-cache", "user-agent": "Fella/1.0 (uptime check)" }, redirect: "manual", signal: AbortSignal.timeout(15000) }).catch(() => null); await r?.body?.cancel();
    if (r?.status !== 200 || r.headers.get("x-site-version") !== up.rel) { if (now - up.at > 12 * MIN) { up.state = "no"; up.why = m.live ? "The new version never showed up at its address. The version before is still there." : "It never showed up at its address."; await save(); await send(env, { title: `${m.name} didn't go live`, body: up.why, url: `/make/${m.id}/live`, tag: `live:${m.id}` }).catch(() => 0); } return; }
    tick("made"); const s = await row(env, m); await run(env, "update sites set off = 0, last_at = 0, fails = 0, deploy_id = ?, deploy_state = 'READY', deploy_at = ? where id = ?", up.rel, now, s.id); await run(env, "delete from issues where site_id = ? and kind = 'down'", s.id); for (const w of WAY) await setMeta(env, testKey(s.id, w), ""); await queue(env, s.id, "look", 0, now); await save({ live: up.n, state: "live" });
  }
  const site = await one<Site>(env, "select * from sites where id = ?", m.site_id); if (!site) return;
  if (!up.steps.up || !up.steps.versions) { const r = await check(env, site, tz, now); if (r.ok) { tick("up"); /* The host marks each version, and that mark is what tells Fella about the next one. */ if ("tag" in r && r.tag) tick("versions"); } await save(); }
  const form = await hasForm(env, v), want = [...WAY.filter((w) => !up.steps[w]), ...(form && !up.steps.message ? ["message"] : [])];
  if (up.steps.up && want.length && up.tested < 3 && hands && now - (up.asked ?? 0) > 2 * MIN) {
    const code = `FELLA-TEST-${token(16).toUpperCase().replace(/[^A-Z0-9]/g, "X").slice(0, 8)}`; for (const w of WAY) if (!up.steps[w]) await setMeta(env, testKey(site.id, w), code); if (want.includes("message")) { await run(env, "insert into forms (site_id, code, day) values (?1, ?2, '') on conflict (site_id) do update set code = ?2, state = ''", site.id, code); await began(env, site.id); }
    const r = await desk.test(site, code, want.includes("message")).catch((e) => { console.error("livetest", String(e)); return { form: "none" as const }; }); if (r) { up.tested++; up.asked = now; if (want.includes("message") && r.form !== "none") { await formDone(env, site, r.form); if ((await one(env, "select state from forms where site_id = ?", site.id))?.state === "ok") tick("message"); } }
  }
  for (const w of WAY) if (!up.steps[w] && (await seen(env, site.id, w))) tick(w);
  if (!up.steps.picture && (await one(env, "select 1 from looks where site_id = ? and at >= ?", site.id, up.steps.made))) tick("picture");
  const left = STEPS.filter((k) => !up.steps[k] && (k !== "message" || form));
  // The picture needs the most browser time, which can run out for the day. Everything a visitor or the owner relies on is there without it.
  const late = left.length === 1 && left[0] === "picture" && now - up.at > 15 * MIN; if (!left.length || late) { up.state = "live"; await save(); if (!up.small) await send(env, { title: `${m.name} is live`, body: late ? "Every test came back. Its first picture follows when my browser has time." : "Every check came back. Tap to see it.", url: `/make/${m.id}/live`, tag: `live:${m.id}` }).catch(() => 0); }
  else if (now - up.at > 40 * MIN || (up.tested >= 3 && left.every((k) => ["error", "visit", "message"].includes(k)))) { up.state = "part"; up.why = `It's up, but I haven't heard back from ${left.map((k) => NAME[k]).join(", ").replace(/, ([^,]*)$/, " and $1")}.${hands ? "" : " My browser is switched off in Settings."}`; await save(); await send(env, { title: `${m.name} is up, but not all connected`, body: up.why, url: `/make/${m.id}/live`, tag: `live:${m.id}` }).catch(() => 0); }
  else await save();
}
/** Tries the missing tests again. */
export async function again(env: Env, m: Make) { const up = upOf(m); if (up.state !== "part") throw new Error("There's nothing left to check."); up.state = "checking"; up.at = Date.now(); up.tested = 0; up.why = ""; delete up.asked; if (!up.steps.picture && m.site_id) await queue(env, m.site_id, "look"); await keep(env, m, up); return {}; }

/* Taking it down, and back up */
export async function door(env: Env, m: Make, open: boolean) {
  const up = upOf(m); if (!up.script || !up.claimed) return; if (m.host === "cloudflare") await cf(env, `/workers/scripts/${encodeURIComponent(up.script)}/subdomain`, { method: "POST", body: JSON.stringify({ enabled: open, previews_enabled: false }) }); else { const p = up.project || (await vc(env, `/v9/projects/${up.script}`))?.id; if (!p) throw new Error("I can't find it on Vercel."); await vc(env, `/v1/projects/${p}/${open ? "unpause" : "pause"}`, { method: "POST" }); }
  if (!open) { if (m.site_id) { await run(env, "update sites set off = 1 where id = ?", m.site_id); await run(env, "update issues set state = 'fixed' where site_id = ? and state = 'open'", m.site_id); } up.state = "off"; } else { up.state = "checking"; up.at = Date.now(); up.steps = {}; up.small = false; up.tested = 0; delete up.asked; } up.why = ""; await keep(env, m, up);
}
/** Does the key that puts client sites live also open the account Fella lives in? */
export async function holdsFella(env: Env): Promise<boolean | null> { try { return ((await cf(env, "/workers/scripts")) as any[]).some((x) => x.id === "fella"); } catch { return null; } }
/** Takes its place at the host away for good. Only ever for a name this site claimed itself. */
export async function removeHost(env: Env, m: Make) { const up = upOf(m); if (!up.script || !up.claimed) return; if (m.host === "vercel") { await vc(env, `/v9/projects/${up.project || up.script}`, { method: "DELETE" }); return; } try { await cf(env, `/workers/scripts/${encodeURIComponent(up.script)}?force=true`, { method: "DELETE" }); } catch (e) { if (!/not exist|not found/i.test((e as Error).message)) throw e; } }
export async function takeDown(env: Env, m: Make, b: any) { if (b.yes !== true) throw new Error("That needs your yes."); if (!m.live || upOf(m).state === "off") throw new Error("It isn't up."); try { await door(env, m, false); } catch (e) { throw new Error(e instanceof Slow ? "I can't tell if that worked. Try again in a minute." : (e as Error).message); } return {}; }
export async function bringBack(env: Env, m: Make, b: any) { if (b.yes !== true) throw new Error("That needs your yes."); const up = upOf(m); if (up.state !== "off" || !m.live) throw new Error("It isn't down."); if (m.gone_at) throw new Error("It's deleted. Bring it back first."); await door(env, m, true); return {}; }
