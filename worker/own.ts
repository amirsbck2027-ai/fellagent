/** Fella looks after his own app too: the same page script, minus the visitor count, and faults on the server. */
import { all, DAY, meta, one, run, scrub, type Env, type Site } from "./db";
import { clean, record } from "./ingest";
export const own = async (env: Env) => (env.APP_URL ? one<Site>(env, "select * from sites where private = 0 and rtrim(url, '/') = ?", env.APP_URL.replace(/\/$/, "")) : null);
type Way = "web" | "db" | "server"; export type Link = { k: string; title: string; ok: boolean; /** Nothing to do: this site has no use for it. */ na?: boolean; say: string; fix?: string };
export const heard = async (env: Env, site: string, way: Way) => Number(await meta(env, `heard:${way}:${site}`)) || 0;
/** What a site is built with, read from its code, so he only asks for the connections it can use. Kept for a day. */
async function built(env: Env, s: Site): Promise<{ db: boolean; server: boolean } | null> {
  if (!env.CODE_TOKEN || !s.repo) return null; const k = `built:${s.repo}`, had = await one<{ v: string; at: number }>(env, "select v, at from cache where k = ?", k); if (had && had.at > Date.now() - DAY) return JSON.parse(had.v);
  const r = await github(env, `/repos/${s.repo}/contents/`).catch(() => null); if (!r?.ok) return null; const l: any = await r.json(); if (!Array.isArray(l)) return null; const names = l.map((x: any) => String(x.name)), p = names.includes("package.json") ? await github(env, `/repos/${s.repo}/contents/package.json`).then((x) => x.json() as any).catch(() => null) : null; let deps = ""; try { const j = JSON.parse(atob(String(p.content).replace(/\s/g, ""))); deps = Object.keys({ ...j.dependencies, ...j.devDependencies }).join(" "); } catch {}
  const v = { db: names.includes("supabase") || /@supabase\//.test(deps), server: names.some((n) => /^(api|server|functions|worker|workers|server\.\w+|wrangler\.\w+)$/.test(n)) || /(^| )(next|express|hono|fastify|@remix-run\/\S+|@sveltejs\/kit|nuxt|astro)( |$)/.test(deps) }; await run(env, "insert or replace into cache (k, v, at) values (?, ?, ?)", k, JSON.stringify(v), Date.now()); return v;
}
/** What is linked for one site, in words the owner can act on. Asked for only when they open the page or ask about it. */
export async function linked(env: Env, s: Site): Promise<Link[]> {
  const mine = (await own(env))?.id === s.id, now = Date.now(), out: Link[] = [{ k: "up", title: "Uptime", ok: true, say: `Checked every ${s.every} min` }];
  const [web, sent, use] = await Promise.all([heard(env, s.id, "web"), heard(env, s.id, "server"), mine ? null : built(env, s)]), fresh = (t: number) => t > now - 2 * DAY, db = fresh(s.beat_at), quiet = "Linked before, but it went quiet";
  out.push({ k: "web", title: "Website", ...(mine ? { ok: true, say: "Built in. Errors and visitors" } : s.private ? { ok: false, na: true, say: "Kept off, because this site holds personal details" } : web || s.web_day ? { ok: true, say: "Errors, visitors and messages" } : { ok: false, say: "Not added yet. One line on the site", fix: "web" }) });
  out.push({ k: "db", title: "Supabase", ...(mine ? { ok: false, na: true, say: "Not needed. This app keeps its data in Cloudflare" } : db ? { ok: true, say: "Its database reports to me" } : s.beat_at ? { ok: false, say: quiet, fix: "db" } : use && !use.db ? { ok: false, na: true, say: "Not needed. This site doesn't use Supabase" } : { ok: false, say: use ? "Not linked yet. One paste in Supabase" : "Not linked yet. Only if the site uses it", fix: "db" }) });
  out.push({ k: "server", title: "Server", ...(mine ? { ok: true, say: "Built in. Faults reach me straight away" } : sent ? { ok: true, say: "Its server reports to me" } : db ? { ok: false, na: true, say: "Not needed. Supabase already reports for it" } : use && !use.server ? { ok: false, na: true, say: "Not needed. This site has no server" } : { ok: false, say: use ? "Not linked yet" : "Not linked yet. Only if the site has one", fix: "server" }) });
  if (!s.repo) out.push({ k: "code", title: "Code", ok: false, say: "No GitHub repository yet", fix: "edit" }); else {
    const st = env.CODE_TOKEN ? (await github(env, `/repos/${s.repo}`).catch(() => null))?.status ?? 0 : -1; out.push({ k: "code", title: "Code", ok: st === 200, say: st === 200 ? s.repo : st < 0 ? "Add CODE_TOKEN in GitHub" : st === 401 ? "The GitHub key has run out" : st === 0 ? "GitHub didn't answer" : "My GitHub key can't open it", ...(st === 200 || !st ? {} : { fix: "token" }) });
  }
  const live = s.vercel_project ? (env.VERCEL_TOKEN ? "Vercel" : "") : s.deploy_id ? "GitHub" : ""; out.push({ k: "new", title: "New versions", ok: !!live && !!s.deploy_at, say: live ? `Watched on ${live}` : "Not linked yet", ...(live ? {} : { fix: "edit" }) }); return out;
}
/** The same for the AI, with what it can do itself. The site's secret is never part of it. */
export async function tellLinks(env: Env, s: Site): Promise<string> {
  const l = await linked(env, s), app = (env.APP_URL ?? "").replace(/\/$/, ""), at = `${app}/site/${s.id}/connect`, code = l.find((x) => x.k === "code")!.ok, todo = l.filter((x) => x.fix);
  const how: Record<string, string> = {
    web: code ? `You can do this one: with code, find the page that holds </body>, then use edit to put this line right before it: <script src="${app}/fella.js" data-site="${s.id}" data-key="${s.pubkey}" defer></script> (this key is made to be public). The owner says yes to the change.` : `The owner opens ${at}, taps Website, copies the line and pastes it before </body>. If you could open the code you would do it for them.`,
    db: `Only the owner can do this one, because it runs inside their Supabase account: open ${at}, tap Supabase, tap Copy, then Open Supabase, paste it and press Run. That is all.`,
    server: `${code ? "You can add the helper file with edit if the site's own server code should report something. " : ""}The two settings hold a secret, so the owner copies them from ${at} under Server into the server's settings. Never ask to see them.`,
    edit: `The owner adds it on ${app}/site/${s.id}/edit.`, token: `The owner opens ${at} and follows "Let me into the code".` };
  return `${s.name}:\n${l.map((x) => `- ${x.title}: ${x.ok ? "linked" : x.na ? "not needed" : "MISSING"}. ${x.say}`).join("\n")}\n${todo.length ? `Left to do:\n${todo.map((x) => `- ${x.title}: ${how[x.fix!]}`).join("\n")}` : "Everything this site can use is linked. There is nothing left to set up."}`;
}
const github = (env: Env, path: string) => fetch(`https://api.github.com${path}`, { headers: { authorization: `Bearer ${env.CODE_TOKEN}`, "user-agent": "fella", accept: "application/vnd.github+json" }, signal: AbortSignal.timeout(10000) });
/** Sites that go live from GitHub instead of Vercel: the newest run of a workflow that puts them live, in the shape Vercel uses. */
export async function runs(env: Env, s: Site): Promise<any | null> {
  const about = await github(env, `/repos/${s.repo}`); if (!about.ok) return null; const main = ((await about.json()) as any).default_branch;
  const r = await github(env, `/repos/${s.repo}/actions/runs?event=push&per_page=15`); if (!r.ok) return null; const l: any[] = ((await r.json()) as any).workflow_runs ?? [], x = l.find((y) => /deploy|publish|release|pages|go.?live/i.test(`${y.name} ${y.path}`) && y.head_branch === main && !["cancelled", "skipped"].includes(y.conclusion)); if (!x) return null;
  return { uid: `gh${x.id}`, state: x.status !== "completed" ? "BUILDING" : x.conclusion === "success" ? "READY" : "ERROR", created: Date.parse(x.created_at), inspectorUrl: x.html_url, meta: { githubCommitMessage: x.head_commit?.message } };
}
/** After an update: can he reach each site's code, and does Telegram answer? Says so without showing any key. */
export async function links(env: Env, phone: (b: any) => Promise<any>): Promise<string> {
  const out = [`code key ${env.CODE_TOKEN ? "yes" : "no"}`, `vercel key ${env.VERCEL_TOKEN ? "yes" : "no"}`];
  if (env.CODE_TOKEN) for (const s of await all(env, "select name, repo from sites where repo <> ''")) out.push(`${s.name} code ${(await github(env, `/repos/${s.repo}`).catch(() => ({ status: 0 }))).status}`);
  try { const r = await phone({ do: "heard" }); return [...out, `telegram calls seen ${r.rang ? "and answered" : "ok"}`, (await phone({ do: "count" })).text, `last ring: ${await meta(env, "lastring")}`, `last trouble: ${await meta(env, "telerest")}`].join("; "); } catch (e) { out.push(`telegram calls: ${(e as Error).message}`); }
  try { const r = await phone({ do: "scan", start: true }); out.push(`telegram scan ${r.scan}${r.qr ? " with a code" : ""}${r.why ? ` ${r.why}` : ""}`); } catch (e) { out.push(`telegram scan failed: ${(e as Error).message}`); } finally { await phone({ do: "unscan" }).catch(() => {}); } return out.join("; ");
}
/** A fault on his own server, kept like any other site's. Only the kind of address is kept, because the rest can hold a client's private link. */
export async function fault(env: Env, path: string, e: Error) {
  const s = await own(env); if (!s) return; const place = path.startsWith("/api/") ? path.split("/").slice(0, 3).join("/") : `/${path.split("/")[1]}`, now = Date.now(), x = clean({ kind: "error", title: scrub(String(e.message)).slice(0, 160), body: scrub(String(e.stack ?? "")).slice(0, 1200), place }, s, now); if (x) await record(env, s, x, null, now, (p) => void p.catch(() => {}));
}
