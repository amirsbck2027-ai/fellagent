/** Connecting a site: its pages, its database and its server. Fella knows how each one stands, adds what he can himself, and leaves one paste for the rest. */
import { DAY, meta, setMeta, type Env, type Site } from "./db";
import { code, planFix, type Fix } from "./code";
import { heard, own } from "./own";

export type Part = { k: "web" | "db" | "server"; title: string; state: "on" | "quiet" | "off" | "none"; at: number; say: string; can: "me" | "paste" | "code" | "" };
export const tag = (origin: string, s: Site) => `<script src="${origin}/fella.js" data-site="${s.id}" data-key="${s.pubkey}" defer></script>`;
/** What a site is made of, read from its code once a day: does it have a database, does it have a server? */
async function made(env: Env, s: Site): Promise<{ db: boolean | null; server: boolean | null; page: string }> {
  if (!s.repo || !env.CODE_TOKEN) return { db: null, server: null, page: "" }; const k = `made:${s.id}`, had = await meta(env, k); if (had) { const x = JSON.parse(had); if (Date.now() - x.at < DAY && x.repo === s.repo) return x; }
  try {
    const l = (await code(env, s, { do: "list", all: true })).split("\n"), pkg = l.includes("package.json") ? await code(env, s, { do: "read", path: "package.json" }).catch(() => "") : "";
    const page = ["index.html", "app/layout.tsx", "src/app/layout.tsx", "app/layout.jsx", "app/layout.js", "src/app/layout.js", "pages/_document.tsx", "pages/_document.js", "public/index.html", "src/index.html", "src/layouts/Layout.astro"].find((p) => l.includes(p)) ?? l.find((p) => /(^|\/)index\.html$/.test(p)) ?? "";
    const x = { at: Date.now(), repo: s.repo, page, db: /supabase/i.test(pkg) || l.some((p) => /^supabase\//.test(p)), server: l.some((p) => /^(src\/)?(api|pages\/api|app\/api|functions|worker|server)\/|^(src\/)?server\.[jt]s$/.test(p)) }; await setMeta(env, k, JSON.stringify(x)); return x;
  } catch { return { db: null, server: null, page: "" }; }
}
/** How the three stand, in words the owner can act on. */
export async function parts(env: Env, s: Site): Promise<Part[]> {
  const now = Date.now(), mine = (await own(env))?.id === s.id, m = await made(env, s), sent = await heard(env, s.id, "server"), fresh = (t: number) => t > now - 2 * DAY, web = mine ? now : Math.max(await heard(env, s.id, "web"), s.beat_at || sent ? 0 : s.heard_at), can = s.repo && env.CODE_TOKEN ? "me" : "code";
  const one = (k: Part["k"], title: string, at: number, on: string, off: string, how: Part["can"]): Part => ({ k, title, at, state: fresh(at) ? "on" : at ? "quiet" : "off", say: fresh(at) ? on : at ? "It went quiet" : off, can: fresh(at) ? "" : how });
  const l = [s.private ? { k: "web" as const, title: "Website", state: "none" as const, at: 0, say: "Not used here, because this site holds personal details", can: "" as const } : one("web", "Website", web, mine ? "Built in" : "Errors, messages and visitors come in", "One line in the page tells me about errors, messages and visitors", can), one("db", "Supabase", s.beat_at, "New rows are counted", "One paste, and I'm told about every new row", "paste"), one("server", "Server", sent, "Its events come in", "For payments and orders that happen on the server", can)];
  if (mine) l[2] = { ...l[2], state: "on", at: now, say: "Built in", can: "" }; if (m.db === false && l[1].state === "off") l[1] = { ...l[1], state: "none", say: "This site doesn't use Supabase", can: "" }; if (m.server === false && l[2].state === "off") l[2] = { ...l[2], state: "none", say: "This site has no server of its own", can: "" }; return l;
}
/** Adds the line to the site's own page. No AI is needed for this, so it costs nothing. */
export async function addWeb(env: Env, s: Site, origin: string): Promise<Fix> {
  if (s.private) throw new Error("This site holds personal details, so its pages stay out of it. Use Supabase or Server."); const { page } = await made(env, s); if (!page) throw new Error(s.repo ? `I can't find the page that every other page is built on in ${s.name}'s code. Tell me which file it is.` : `Tell me ${s.name}'s GitHub repository first, in its settings.`);
  const text = await code(env, s, { do: "read", path: page }); if (text.includes("/fella.js")) throw new Error(`The line is already in ${page}. Once the newest version is live, I'll hear from it.`);
  return planFix(env, s, { title: `Connect ${s.name}'s pages to Fella`, edits: [{ path: page, find: "</body>", put: `${tag(origin, s)}\n</body>` }] });
}
/** Adds the small helper file, and the places where the site calls it. Its two keys go straight to the host after the yes, never through the AI. */
export async function addServer(env: Env, s: Site, calls: { path: string; find: string; put: string }[]): Promise<Fix & { keys: boolean }> {
  const helper = await (await env.ASSETS.fetch(new Request("https://assets/connect/server.js"))).text(), f = await planFix(env, s, { title: `Connect ${s.name}'s server to Fella`, edits: [{ path: "lib/fella.js", put: helper }, ...calls] }); return { ...f, keys: true };
}
export async function putKeys(env: Env, s: Site, origin: string): Promise<string> {
  const by = "I couldn't reach its host, so put FELLA_URL and FELLA_SECRET there yourself. Both are on its Connect page."; if (!env.VERCEL_TOKEN || !s.vercel_project) return by;
  const r = await fetch(`https://api.vercel.com/v10/projects/${encodeURIComponent(s.vercel_project)}/env?upsert=true${s.vercel_team ? `&teamId=${encodeURIComponent(s.vercel_team)}` : ""}`, { method: "POST", headers: { authorization: `Bearer ${env.VERCEL_TOKEN}`, "content-type": "application/json" }, signal: AbortSignal.timeout(15000), body: JSON.stringify([{ key: "FELLA_URL", value: `${origin}/api/in/${s.id}`, type: "encrypted", target: ["production"] }, { key: "FELLA_SECRET", value: s.secret, type: "encrypted", target: ["production"] }]) }); return r.ok ? "Its two keys are set on Vercel." : by;
}
/** What the AI is told. It never sees a key. */
export async function about(env: Env, s: Site): Promise<string> { const l = await parts(env, s), how = { me: "you can add it: connect with do add", paste: "the owner pastes once in Supabase, and the Connect page has a button that copies it and opens the right place", code: "you need the site's GitHub repository first, on its Edit page", "": "" }; return `${s.name}'s connections\n${l.map((p) => `${p.title}: ${p.state === "on" ? "working" : p.state === "none" ? "not needed" : p.state === "quiet" ? "went quiet" : "not added"}. ${p.say}.${p.can ? ` (${how[p.can]})` : ""}`).join("\n")}`; }
