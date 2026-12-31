/** A pretend GitHub and a pretend Claude Code task, small enough to read. Nothing here leaves the test. */
import { createHash } from "node:crypto";
type Commit = { sha: string; tree: Record<string, string>; message: string; parents: string[]; at: number };
export type Repo = { full_name: string; private: boolean; default_branch: string; owner: { login: string }; heads: Record<string, string>; permissions?: { push: boolean } };
export function hub() {
  const repos: Record<string, Repo> = {}, blobs: Record<string, Buffer> = {}, trees: Record<string, Record<string, string>> = {}, commits: Record<string, Commit> = {}, modes: Record<string, string> = {}, log: string[] = [], orgs = new Set(["studio-sites"]); let made = 0;
  const id = (s: string) => createHash("sha1").update(s).digest("hex"), blob = (d: Buffer) => { const sha = id(`blob ${d.length}\0${d.toString("latin1")}`); blobs[sha] = d; return sha; };
  const commit = (tree: Record<string, string>, message: string, parents: string[]) => { const sha = id(`${++made}${message}`); commits[sha] = { sha, tree, message, parents, at: Date.now() }; return sha; };
  const add = (full: string, o: Partial<Repo> = {}) => (repos[full.toLowerCase()] = { full_name: full, private: true, default_branch: "main", owner: { login: full.split("/")[0] }, heads: { main: commit({ "README.md": blob(Buffer.from("hi")) }, "first", []) }, permissions: { push: true }, ...o });
  /** What the builder does: saves some files to its branch. */
  const save = (full: string, branch: string, message: string, files: Record<string, string | Buffer | null>, odd: Record<string, string> = {}) => { const r = repos[full.toLowerCase()], was = commits[r.heads[branch]], t = { ...was.tree }; for (const [k, v] of Object.entries(files)) if (v === null) delete t[k]; else t[k] = blob(Buffer.from(v as string)); for (const [k, m] of Object.entries(odd)) modes[k] = m; return (r.heads[branch] = commit(t, message, [was.sha])); };
  const read = (full: string, branch: string, path: string) => { const c = commits[repos[full.toLowerCase()].heads[branch]]; return c?.tree[path] ? blobs[c.tree[path]].toString() : null; };
  async function answer(req: Request): Promise<Response> {
    const u = new URL(req.url), p = decodeURIComponent(u.pathname), b: any = req.method === "GET" || req.method === "DELETE" ? {} : await req.json(), ok = (x: object, status = 200) => Response.json(x, { status }), no = (status: number, message = "no") => Response.json({ message }, { status }); log.push(`${req.method} ${p}`);
    if (req.headers.get("authorization") !== "Bearer sites-key") return no(401); let m = /^\/users\/([^/]+)$/.exec(p); if (m) return ok({ type: orgs.has(m[1]) ? "Organization" : "User" });
    m = /^(?:\/orgs\/([^/]+)\/repos|\/user\/repos)$/.exec(p); if (m) { const full = `${m[1] ?? "someone"}/${b.name}`; if (repos[full.toLowerCase()]) return no(422, "name already exists"); return ok(add(full, { private: b.private }), 201); }
    m = /^\/repos\/([^/]+\/[^/]+)(\/.*)?$/.exec(p); const r = m && repos[m[1].toLowerCase()], rest = m?.[2] ?? ""; if (!r) return no(404); if (!rest) return ok(r);
    if (rest === "/git/blobs") return ok({ sha: blob(Buffer.from(b.content, "base64")) }, 201);
    if (rest === "/git/trees") { const t: Record<string, string> = {}; for (const x of b.tree) t[x.path] = x.sha ?? blob(Buffer.from(x.content)); const sha = id(JSON.stringify(t)); trees[sha] = t; return ok({ sha }, 201); } if (rest === "/git/commits") return ok({ sha: commit(trees[b.tree], b.message, b.parents) }, 201);
    if (rest === "/git/refs") { const h = b.ref.replace("refs/heads/", ""); if (r.heads[h]) return no(422, "Reference already exists"); r.heads[h] = b.sha; return ok({}, 201); }
    m = /^\/git\/refs?\/heads\/(.+)$/.exec(rest); if (m) { if (!r.heads[m[1]]) return no(404); if (req.method === "PATCH") r.heads[m[1]] = b.sha; if (req.method === "DELETE") { delete r.heads[m[1]]; return new Response(null, { status: 204 }); } return ok({ object: { sha: r.heads[m[1]] } }); }
    m = /^\/compare\/(\w+)\.\.\.(.+)$/.exec(rest); if (m) { const l: Commit[] = []; let c = commits[r.heads[m[2]]]; if (!c) return no(404); const tip = c; while (c && c.sha !== m[1]) { l.unshift(c); c = commits[c.parents[0]]; } const was = commits[m[1]].tree; return ok({ total_commits: l.length, commits: l.map((x) => ({ sha: x.sha, commit: { message: x.message, committer: { date: new Date(x.at).toISOString() } } })), files: Object.keys({ ...tip.tree, ...was }).filter((k) => tip.tree[k] !== was[k]).map((k) => ({ filename: k, status: !tip.tree[k] ? "removed" : was[k] ? "modified" : "added" })) }); }
    m = /^\/git\/trees\/(\w+)$/.exec(rest); if (m) return ok({ truncated: false, tree: Object.entries(commits[m[1]].tree).map(([path, sha]) => ({ path, sha, type: "blob", mode: modes[path] ?? "100644", size: blobs[sha].length })) }); m = /^\/git\/blobs\/(\w+)$/.exec(rest); if (m) return ok({ content: blobs[m[1]].toString("base64"), encoding: "base64" }); return no(404);
  }
  return { repos, orgs, log, add, save, read, answer };
}
