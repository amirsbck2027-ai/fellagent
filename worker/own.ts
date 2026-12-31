/** Fella looks after his own app too: the same page script, minus the visitor count, and faults on the server. */
import { all, one, scrub, type Env, type Site } from "./db";
import { clean, record } from "./ingest";
export const own = async (env: Env) => (env.APP_URL ? one<Site>(env, "select * from sites where private = 0 and rtrim(url, '/') = ?", env.APP_URL.replace(/\/$/, "")) : null);
/** After an update: can he reach each site's code, and does Telegram answer? Says so without showing any key. */
export async function links(env: Env, phone: (b: any) => Promise<any>): Promise<string> {
  const out = [`code key ${env.CODE_TOKEN ? "yes" : "no"}`, `vercel key ${env.VERCEL_TOKEN ? "yes" : "no"}`];
  if (env.CODE_TOKEN) for (const s of await all(env, "select name, repo from sites where repo <> ''")) out.push(`${s.name} code ${(await fetch(`https://api.github.com/repos/${s.repo}`, { headers: { authorization: `Bearer ${env.CODE_TOKEN}`, "user-agent": "fella", accept: "application/vnd.github+json" } }).catch(() => ({ status: 0 }))).status}`);
  try { const r = await phone({ do: "scan", start: true }); out.push(`telegram scan ${r.scan}${r.qr ? " with a code" : ""}${r.why ? ` ${r.why}` : ""}`); } catch (e) { out.push(`telegram scan failed: ${(e as Error).message}`); } finally { await phone({ do: "unscan" }).catch(() => {}); } return out.join("; ");
}
/** A fault on his own server, kept like any other site's. Only the kind of address is kept, because the rest can hold a client's private link. */
export async function fault(env: Env, path: string, e: Error) {
  const s = await own(env); if (!s) return; const place = path.startsWith("/api/") ? path.split("/").slice(0, 3).join("/") : `/${path.split("/")[1]}`, now = Date.now(), x = clean({ kind: "error", title: scrub(String(e.message)).slice(0, 160), body: scrub(String(e.stack ?? "")).slice(0, 1200), place }, s, now); if (x) await record(env, s, x, null, now, (p) => void p.catch(() => {}));
}
