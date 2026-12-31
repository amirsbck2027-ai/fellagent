/** Fella looks after his own app too: the same page script, minus the visitor count, and faults on the server. */
import { all, DAY, meta, one, scrub, type Env, type Site } from "./db";
import { clean, record } from "./ingest";
export const own = async (env: Env) => (env.APP_URL ? one<Site>(env, "select * from sites where private = 0 and rtrim(url, '/') = ?", env.APP_URL.replace(/\/$/, "")) : null);
/** What is linked for one site, in words the owner can act on. Asked for only when they open the page. */
export async function linked(env: Env, s: Site): Promise<{ k: string; title: string; ok: boolean; say: string; fix?: string }[]> {
  const mine = (await own(env))?.id === s.id, now = Date.now(), out = [{ k: "up", title: "Uptime", ok: true, say: `Checked every ${s.every} min` }] as { k: string; title: string; ok: boolean; say: string; fix?: string }[];
  out.push({ k: "says", title: "Errors and activity", ok: s.heard_at > now - 2 * DAY, say: mine ? "Built in" : s.heard_at > now - 2 * DAY ? (s.beat_at > now - 2 * DAY ? "The site's own database reports" : "The site reports by itself") : s.heard_at ? "It went quiet" : "Not added yet" });
  if (!s.repo) out.push({ k: "code", title: "Code", ok: false, say: "No GitHub repository yet", fix: "edit" }); else {
    const st = env.CODE_TOKEN ? (await github(env, `/repos/${s.repo}`).catch(() => null))?.status ?? 0 : -1; out.push({ k: "code", title: "Code", ok: st === 200, say: st === 200 ? s.repo : st < 0 ? "Add CODE_TOKEN in GitHub" : st === 401 ? "The GitHub key has run out" : st === 0 ? "GitHub didn't answer" : "My GitHub key can't open it", ...(st === 200 || !st ? {} : { fix: "token" }) });
  }
  const live = s.vercel_project ? (env.VERCEL_TOKEN ? "Vercel" : "") : s.deploy_id ? "GitHub" : ""; out.push({ k: "new", title: "New versions", ok: !!live && !!s.deploy_at, say: live ? `Watched on ${live}` : "Not linked yet", ...(live ? {} : { fix: "edit" }) }); return out;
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
