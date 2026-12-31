/** The other address. Drafts are shown here and never on Fella's own, so nothing in one can reach the app.
 *  It has no keys, no database and one door: Fella's "Drafts", which only hands out drafts that someone may see. */
interface Env { FELLA: { fetch(r: Request): Promise<Response> } }
export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const u = new URL(req.url), safe = { "x-robots-tag": "noindex, nofollow, noarchive", "x-content-type-options": "nosniff", "content-type": "text/plain" };
    if (u.pathname === "/robots.txt") return new Response("User-agent: *\nDisallow: /\n", { headers: safe });
    if (!/^\/[pv]\/[\w-]{20,}/.test(u.pathname)) return new Response("Nothing here", { status: 404, headers: safe });
    const r = await env.FELLA.fetch(req);
    // A draft without its own locks is never passed on.
    if (u.pathname.startsWith("/v/") && r.status < 300 && !/^sandbox allow-scripts/.test(r.headers.get("content-security-policy") ?? "")) return new Response("Nothing here", { status: 500, headers: safe });
    return r;
  },
};
