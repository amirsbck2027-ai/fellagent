/** The other address. Drafts and mini apps are shown here and never on Fella's own, so nothing in one can reach the app.
 *  It has no database and one door: Fella's "Drafts", which hands out drafts that someone may see, a mini app's rules, and takes its counts. */
import { App, type Env } from "./app";
import { SCRIPT } from "./pages";
export { App };
const safe = { "x-robots-tag": "noindex, nofollow, noarchive", "x-content-type-options": "nosniff", "content-type": "text/plain" }, no = (status = 404, t = "Nothing here") => new Response(t, { status, headers: safe });
export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const u = new URL(req.url); if (u.pathname === "/robots.txt") return new Response("User-agent: *\nDisallow: /\n", { headers: safe });
    if (u.pathname === "/app.js") return new Response(SCRIPT, { headers: { ...safe, "content-type": "text/javascript; charset=utf-8", "cache-control": "public, max-age=600" } });
    if (/^\/type\/(chunky|serif|tall|thin|text)\.woff2$/.test(u.pathname) && req.method === "GET") return env.FELLA.fetch(new Request(`https://fella${u.pathname}`));
    // Mini apps. Each one keeps its own data in one place that does one thing at a time.
    const a = /^\/(?:a\/([a-z2-9]{10})|t\/([a-z2-9]{24}))(\/|$)/.exec(u.pathname);
    if (a && env.APPS) {
      const id = a[1] ?? a[2], post = req.method !== "GET", limit = post ? env.LIMIT_POST : env.LIMIT_GET, ip = req.headers.get("cf-connecting-ip") ?? "local";
      if (limit && !(await limit.limit({ key: `${id}:${ip}` })).success) return no(429, "That was a lot at once. Wait a minute and try again.");
      return env.APPS.get(env.APPS.idFromName(`${a[1] ? "a" : "t"}:${id}`)).fetch(req);
    }
    if (!/^\/[pv]\/[\w-]{20,}/.test(u.pathname)) return no();
    const r = await env.FELLA.fetch(req);
    // A draft without its own locks is never passed on.
    if (u.pathname.startsWith("/v/") && r.status < 300 && !/^sandbox allow-scripts/.test(r.headers.get("content-security-policy") ?? "")) return no(500);
    return r;
  },
};
