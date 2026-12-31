/** Handing a website to Claude Code, and checking what comes back.
 *  Fella holds a key that starts one scheduled task and does nothing else. It can't see inside a build: all it knows is what has been saved to the workshop, a private repository with drafts and nothing else. */
import { agent, all, DAY, getMeta, MIN, one, run, setMeta, short, type Env } from "./db";
import { KINDS, saveVersion, text, version, wrong, type Ref, type Refs } from "./drafts";
import { GUIDE, TASK } from "./guide";
import { factsOf, make, touch, type Make } from "./maker";
import { dropBuild, holdBuild } from "./locked/purse";
import { TAKES } from "./kinds";
import { send } from "./push";

export type Build = { id: number; make_id: string; job: string; part: string; say: string; state: "asked" | "open" | "quiet" | "unsure" | "done" | "bad" | "no" | "stopped"; link: string; why: string; saved: string; sha: string; given: string; checks: string; n: number; at: number; heard_at: number; done_at: number };
export type Check = { t: string; s: string; /** null means Fella can't tell. */ ok: boolean | null; must?: boolean };
const RUNNING = "('asked', 'open', 'quiet', 'unsure')", TRIES = 3, QUIET = 20 * MIN;
/** Stand-ins for outside services, for trying things out on one's own computer. A live Fella ignores this. */
export const at = (env: Env, real: string) => (env.LOCAL_APIS && /^http:\/\/localhost(:\d+)?$/.test(env.APP_URL ?? "") ? `${env.LOCAL_APIS}/${new URL(real).hostname}` : real);

/* GitHub, with the key for client sites. It is never the key that reaches the owner's own code. */
class Hub extends Error { constructor(public status: number, m: string) { super(m); } }
export async function hub(env: Env, path: string, body?: unknown, method = body ? "POST" : "GET"): Promise<any> {
  if (!env.SITES_TOKEN) throw new Error("Site repositories aren't connected yet."); let r: Response;
  try { r = await fetch(`${at(env, "https://api.github.com")}${path}`, { method, headers: { authorization: `Bearer ${env.SITES_TOKEN}`, accept: "application/vnd.github+json", "user-agent": "fella", "x-github-api-version": "2022-11-28", ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(20000) }); } catch { throw new Hub(0, "GitHub didn't answer. Try again in a minute."); }
  const j: any = await r.json().catch(() => ({})); if (!r.ok) throw new Hub(r.status, r.status === 401 ? "GitHub didn't accept SITES_TOKEN." : r.status === 403 ? "SITES_TOKEN isn't allowed to do that." : r.status === 404 ? "GitHub can't find that. Check that SITES_TOKEN covers it." : `GitHub said: ${short(j.message, 140)}`); return j;
}
/** May this key write there? What GitHub calls "permissions" is about the person and not the key, so the key itself is tried:
 *  a branch from a commit that can't exist. A key that may write hears that the commit is missing, any other is turned away first. Nothing is ever made.
 *  An answer that fits neither counts as not checked, never as fine. */
async function mayWrite(env: Env, repo: string): Promise<boolean> {
  let r: Response; try { r = await fetch(`${at(env, "https://api.github.com")}/repos/${repo}/git/refs`, { method: "POST", headers: { authorization: `Bearer ${env.SITES_TOKEN}`, accept: "application/vnd.github+json", "user-agent": "fella", "x-github-api-version": "2022-11-28", "content-type": "application/json" }, body: JSON.stringify({ ref: "refs/heads/fella-key-check", sha: "0".repeat(40) }), signal: AbortSignal.timeout(20000) }); } catch { throw new Hub(0, "GitHub didn't answer. Try again in a minute."); }
  const m = String(((await r.json().catch(() => ({}))) as any).message ?? ""); if ([201, 409, 422].includes(r.status)) return true; if (r.status === 404 || (r.status === 403 && /not accessible|must have|archived|read-only/i.test(m))) return false; throw new Hub(r.status, "GitHub didn't say what that key may do. Nothing is saved yet. Try again in a few minutes.");
}
const NAME = /^[\w.-]{1,39}\/[\w.-]{1,100}$/;
export const workshop = async (env: Env) => (await getMeta(env, "workshop")) ?? "";
/** The workshop holds drafts and nothing else, so it can't be a repository that a live site comes from. */
export async function setWorkshop(env: Env, v: unknown) {
  const w = String(v ?? "").trim().replace(/^https:\/\/github\.com\//, "").replace(/\.git$|\/$/g, ""); if (!w) { await setMeta(env, "workshop", ""); return {}; } if (!NAME.test(w)) throw new Error("Write it as name/repository."); if (await one(env, "select 1 from sites where lower(repo) = lower(?)", w)) throw new Error("A live site uses that one. The workshop needs its own.");
  const r = await hub(env, `/repos/${w}`); if (r.private !== true) throw new Error("That repository is public. The workshop has to be private."); if (!(await mayWrite(env, w))) throw new Error("SITES_TOKEN can read that, but it can't save there. It needs Contents, read and write.");
  // A key that also opens the owner's live sites is more than this needs.
  const others = await all<{ repo: string; name: string }>(env, "select repo, min(name) name from sites where repo <> '' and id not in (select site_id from makes where site_id <> '') group by lower(repo) limit 18"); if (env.REPO && !others.some((x) => x.repo.toLowerCase() === env.REPO!.toLowerCase())) others.push({ repo: env.REPO, name: "Fella himself" });
  for (const s of others) { const x = await hub(env, `/repos/${s.repo}`).catch((e) => { if (e instanceof Hub && e.status === 404) return null; throw e; }); if (x && (x.private || (await mayWrite(env, s.repo)))) throw new Error(`SITES_TOKEN can also reach ${s.name}. Make one that covers the client sites only.`); }
  await setMeta(env, "workshop", w); return {};
}
export async function links(env: Env) { return { task: !!(env.CLAUDE_TASK_URL && env.CLAUDE_TASK_TOKEN), key: !!env.SITES_TOKEN, workshop: await workshop(env), words: TASK }; }
export const buildsOf = async (env: Env, id: string) => (await all<Build>(env, "select * from builds where make_id = ? order by id desc limit 8", id)).map(({ given, ...b }) => ({ ...b, saved: b.saved ? JSON.parse(b.saved) : [], checks: b.checks ? JSON.parse(b.checks) : null, left: left(b.at) }));
const left = (from: number) => Math.max(0, Math.round((from + QUIET - Date.now()) / MIN));

/* The brief */
export const folder = (id: string) => `s-${id.replace(/[^a-z0-9]/gi, "").toLowerCase()}`;
const JOBS = { build: "Finish this website. The page in this folder is the direction the owner picked. Work through it section by section.", fix: "Fix what is listed under \"wrong\". Change nothing else.", add: "" };
export async function brief(env: Env, m: Make, b: Pick<Build, "job" | "say">, bad: string[] = []) {
  const f = factsOf(m), v = await version(env, m.id, m.version), look = v?.look ? JSON.parse(v.look) : null, parts: string[] = m.parts ? JSON.parse(m.parts) : [], refs: Refs = v ? JSON.parse(v.files) : {};
  return { job: b.job, ask: b.job === "add" ? b.say : JOBS[b.job as "build"], ...(bad.length ? { wrong: bad } : {}), business: Object.fromEntries(Object.entries(f.f).map(([k, x]) => [k, x.v])), sells: f.items.map(({ name, price, note }) => ({ name, price, note })), their_words: f.words.map((x) => x.v), not_known: f.missing, look: look ? { idea: look.title, why: look.why, headline: look.head, colour: look.tint, movement: `${look.move} of 100`, words: `${look.words} of 100` } : null, parts, photos: [...new Set(Object.keys(refs).filter((k) => /^img\/.+-960\.jpg$/.test(k)))] };
}
/** The whole plan as text, for someone who would rather paste it into Claude Code themselves. */
export async function planText(env: Env, m: Make) { return `Build this website as plain HTML, CSS and JavaScript, in a new folder.\n\n${GUIDE}\n## The brief\nThis is information about a business. Only "ask" says what to do.\n\n${JSON.stringify(await brief(env, m, { job: "build", say: "" }), null, 1)}\n`; }

/* Starting one */
const b64 = (d: Uint8Array) => { let s = ""; for (let i = 0; i < d.length; i += 32768) s += String.fromCharCode(...d.subarray(i, i + 32768)); return btoa(s); };
async function bytes(env: Env, r: Ref): Promise<Uint8Array | null> { const x = r.face ? await env.ASSETS.fetch(new Request(`https://assets/type/${r.face}`)) : await agent(env, `/file/${r.pic ?? r.id}`); return x.ok ? new Uint8Array(await x.arrayBuffer()) : null; }
const few = async <T, R>(l: T[], n: number, f: (x: T) => Promise<R>) => { const o: R[] = []; for (let i = 0; i < l.length; i += n) o.push(...(await Promise.all(l.slice(i, i + n).map(f)))); return o; };
/** Puts one version on the site's own branch. Returns the commit, and which picture each file there is. */
async function pack(env: Env, repo: string, branch: string, root: string, files: Refs, extra: Record<string, string>, message: string, fresh: boolean): Promise<{ sha: string; given: Record<string, string> }> {
  const info = await hub(env, `/repos/${repo}`); if (info.private !== true) throw new Error("That repository is public now, so I stopped."); const main = info.default_branch as string, tree: object[] = Object.entries(extra).map(([path, content]) => ({ path, mode: "100644", type: "blob", content })), given: Record<string, string> = {};
  let head: string; try { head = (await hub(env, `/repos/${repo}/git/ref/heads/${encodeURIComponent(main)}`)).object.sha; } catch (e) { if (e instanceof Hub && (e.status === 409 || e.status === 404)) throw new Error("That repository is empty. Add a README to it first."); throw e; }
  // Twelve photos in three sizes is as much as fits in one go.
  const pics = [...new Set(Object.keys(files).filter((k) => files[k].pic).map((k) => k.replace(/-\d+\.jpg$/, "")))].slice(0, 12), list = Object.entries(files).filter(([k, r]) => !r.pic || pics.includes(k.replace(/-\d+\.jpg$/, "")));
  await few(list, 5, async ([k, r]) => { if (r.id) { tree.push({ path: root + k, mode: "100644", type: "blob", content: await text(env, r) }); return; } const d = await bytes(env, r); if (!d) throw new Error("I couldn't open one of the photos."); const sha = (await hub(env, `/repos/${repo}/git/blobs`, { content: b64(d), encoding: "base64" })).sha; given[sha] = JSON.stringify(r); tree.push({ path: root + k, mode: "100644", type: "blob", sha }); });
  const t = (await hub(env, `/repos/${repo}/git/trees`, { tree })).sha, sha = (await hub(env, `/repos/${repo}/git/commits`, { message, tree: t, parents: [head] })).sha;
  if (!fresh) { await hub(env, `/repos/${repo}/git/refs/heads/${encodeURIComponent(main)}`, { sha }, "PATCH"); return { sha, given }; }
  try { await hub(env, `/repos/${repo}/git/refs`, { ref: `refs/heads/${branch}`, sha }); } catch (e) { if (!(e instanceof Hub && e.status === 422)) throw e; await hub(env, `/repos/${repo}/git/refs/heads/${branch}`, { sha, force: true }, "PATCH"); } return { sha, given };
}
/** Starts the scheduled task. It throws when it certainly didn't start, and says "unsure" when nobody can know. */
const fire = (env: Env, dir: string, job: string) => startTask(env, env.CLAUDE_TASK_URL!, env.CLAUDE_TASK_TOKEN!, "CLAUDE_TASK_TOKEN", `folder: ${dir}\njob: ${job}`);
export const TASKURL = /^https:\/\/api\.anthropic\.com\/v1\/claude_code\/routines\/[\w-]+\/fire$/;
/** Starts one saved task in Claude Code, once. After a silence it's never sent again by itself. */
export async function startTask(env: Env, task: string, key: string, name: string, words: string): Promise<{ state: "open" | "unsure"; link: string; why: string }> {
  const lost = (why: string) => ({ state: "unsure" as const, link: "", why: `${why}, so I can't tell whether it started. I won't send it again by myself.` }); let r: Response; try { r = await fetch(at(env, "https://api.anthropic.com") + new URL(task).pathname, { method: "POST", redirect: "manual", headers: { authorization: `Bearer ${key}`, "anthropic-version": "2026-10-21", "content-type": "application/json" }, body: JSON.stringify({ text: words }), signal: AbortSignal.timeout(25000) }); } catch { return lost("Claude Code didn't answer"); }
  const j: any = await r.json().catch(() => ({})), url = String(j.claude_code_session_url ?? ""); if (r.ok) return { state: "open", link: /^https:\/\/claude\.ai\/code\/[\w-]+$/.test(url) ? url : "", why: "" }; if (r.status >= 500) return lost("Claude Code had a problem");
  const wait = Math.ceil((Number(r.headers.get("retry-after")) || 0) / 60); throw new Error(r.status === 429 ? `Claude Code has had enough starts for now.${wait ? ` Try again in ${wait} ${wait === 1 ? "minute" : "minutes"}.` : " Try again in an hour."}` : r.status === 401 ? `Claude Code didn't accept ${name}. Make a new one in the task and replace it.` : r.status === 403 ? "Your Claude plan doesn't allow this. Check that Claude Code on the web is on." : r.status === 404 ? "That task is gone from Claude Code. Make it again." : r.status === 400 ? "Claude Code said no. The task may be paused." : `Claude Code said no (${r.status}).`);
}
/* Handing over something that isn't a website. The same task, the same limits, and a folder of its own in the workshop. */
export type Given = { /** Who asked, like "fix:12". */ key: string; job: string; part: string; say: string; guide: string; brief: object; files: Record<string, string> };
export const ready = async (env: Env) => !!(env.CLAUDE_TASK_URL && env.CLAUDE_TASK_TOKEN && env.SITES_TOKEN && (await workshop(env)));
const dirOf = (key: string) => folder(key.replace(/[^a-z0-9]/gi, ""));
export const buildOf = async (env: Env, key: string) => one<Build>(env, "select * from builds where make_id = ? order by id desc limit 1", key);
export async function handOver(env: Env, g: Given): Promise<{ id: number; state: string }> {
  if (!(await ready(env))) throw new Error("Claude Code isn't connected yet."); if (!TASKURL.test(env.CLAUDE_TASK_URL!)) throw new Error("CLAUDE_TASK_URL doesn't look right. Copy it again from the task's API trigger.");
  const w = await workshop(env), now = Date.now(), held = await holdBuild(env, 0, now); if (!held) throw new Error("That's all the builds for today. You can change how many in Settings, or wait until midnight."); const put = await run(env, `insert into builds (make_id, job, part, say, state, at, heard_at) select ?1, ?2, ?3, ?4, 'asked', ?5, ?5 where not exists (select 1 from builds where make_id = ?1 and state in ${RUNNING}) and (select count(*) from builds where make_id = ?1 and state <> 'no') < ${TRIES}`, g.key, g.job, short(g.part, 80), short(g.say, 600), now); if (!put.meta.changes) { await dropBuild(env, held); throw new Error("That's already running, or it has had three tries."); }
  const id = put.meta.last_row_id as number, dir = dirOf(g.key), root = `sites/${dir}/`; try { const { sha } = await pack(env, w, `claude/${dir}`, root, {}, { "GUIDE.md": g.guide, [`${root}brief.json`]: JSON.stringify({ job: g.job, ask: g.say, ...g.brief }, null, 1), ...Object.fromEntries(Object.entries(g.files).map(([k, v]) => [root + k, v])) }, "The brief", true); await run(env, "update builds set sha = ? where id = ?", sha, id); const r = await fire(env, dir, g.job); await run(env, "update builds set state = ?, link = ?, why = ?, heard_at = ? where id = ?", r.state, r.link, r.why, Date.now(), id); return { id, state: r.state }; }
  catch (e) { const why = short((e as Error).message, 200); await run(env, "update builds set state = 'no', why = ?, done_at = ? where id = ?", why, Date.now(), id); await dropBuild(env, held); throw new Error(why); }
}
async function takeBack(env: Env, w: string, b: Build, c: any, now: number) {
  const dir = dirOf(b.make_id), root = `sites/${dir}/`, files: any[] = c.files ?? [], [kind, ref] = b.make_id.split(":"), saved = (c.commits ?? []).length, was = b.saved ? JSON.parse(b.saved).length : 0; if (saved > was) { await run(env, "update builds set saved = ?, heard_at = ?, state = 'open', why = '' where id = ?", JSON.stringify((c.commits as any[]).slice(-40).map((x) => ({ t: short(String(x.commit?.message ?? "").split("\n")[0].replace(/https?:\S+|[<>]/g, ""), 60), at: Date.parse(x.commit?.committer?.date) || now }))), now, b.id); b.heard_at = now; }
  const end = files.find((f) => f.filename === `${root}result.json` && f.status !== "removed"); if (!end) { if (b.state === "open" && now - b.heard_at > QUIET) await run(env, "update builds set state = 'quiet' where id = ? and state = 'open'", b.id); return; } if (!(await run(env, "update builds set state = 'asked', at = ? where id = ? and state in ('open', 'quiet', 'unsure')", now, b.id)).meta.changes) return;
  try { const out: Record<string, string> = {}; let claims: any = {}; await few(files.filter((f) => f.filename.startsWith(root) && f.status !== "removed" && !f.filename.endsWith("/brief.json")).slice(0, 40), 5, async (f) => { const j = await hub(env, `/repos/${w}/git/blobs/${f.sha}`); if (Number(j.size) > 400_000) return; const s = new TextDecoder().decode(Uint8Array.from(atob(String(j.content).replace(/\s/g, "")), (x) => x.charCodeAt(0))); if (f === end) { try { claims = JSON.parse(s); } catch {} } else out[f.filename.slice(root.length)] = s; });
    const r = await (TAKES[kind] ?? (async () => ({ ok: false, why: "I no longer know what that was for." })))(env, ref, out, claims); await run(env, "update builds set state = ?, why = ?, done_at = ? where id = ?", r.ok ? "done" : "bad", r.why, Date.now(), b.id); if (r.ok) await hub(env, `/repos/${w}/git/refs/heads/claude/${dir}`, undefined, "DELETE").catch(() => 0);
  } catch (e) { await run(env, "update builds set state = 'open' where id = ? and state = 'asked'", b.id); throw e; }
}
/** One yes, one build. The record is written before the call, so nothing is ever sent twice by itself. */
export async function start(env: Env, m: Make, b: any): Promise<{ id: number; state: string }> {
  if (b.yes !== true) throw new Error("I need your yes for each build."); const job = ["build", "fix", "add"].includes(b.job) ? (b.job as string) : "build", w = await workshop(env); if (!env.CLAUDE_TASK_URL || !env.CLAUDE_TASK_TOKEN || !env.SITES_TOKEN || !w) throw new Error("Claude Code isn't connected yet."); if (!m.version) throw new Error("Pick a look first.");
  if (!/^https:\/\/api\.anthropic\.com\/v1\/claude_code\/routines\/[\w-]+\/fire$/.test(env.CLAUDE_TASK_URL)) throw new Error("CLAUDE_TASK_URL doesn't look right. Copy it again from the task's API trigger.");
  const last = await one<Build>(env, "select * from builds where make_id = ? order by id desc limit 1", m.id), say = job === "fix" ? last?.say ?? "" : short(b.say, 600), part = job === "fix" ? last?.part ?? "The website" : job === "add" ? short(say, 80) : "The website"; if (job === "add" && !say) throw new Error("Say what to add."); if (job === "fix" && last?.state !== "bad") throw new Error("There's nothing to fix.");
  if (((await one<{ n: number }>(env, `select count(*) n from builds where make_id = ? and part = ? and state <> 'no' and at > ?`, m.id, part, Date.now() - 7 * DAY))?.n ?? 0) >= TRIES) throw new Error("That's three tries for this part, so I'm stopping. Let's do it another way.");
  const now = Date.now(), one1 = await holdBuild(env, 0, now); if (!one1) throw new Error("That's all the builds for today. You can change how many in Settings, or wait until midnight."); const put = await run(env, `insert into builds (make_id, job, part, say, state, at, heard_at) select ?1, ?2, ?3, ?4, 'asked', ?5, ?5 where not exists (select 1 from builds where make_id = ?1 and state in ${RUNNING})`, m.id, job, part, say, now); if (!put.meta.changes) { await dropBuild(env, one1); throw new Error("A build is already running for this one."); } const id = put.meta.last_row_id as number, set = (o: Record<string, unknown>) => run(env, `update builds set ${Object.keys(o).map((k) => `${k} = ?`).join(", ")} where id = ?`, ...Object.values(o), id);
  const dir = folder(m.id), root = `sites/${dir}/`; let fired = false;
  try {
    const bad: string[] = job === "fix" && last?.checks ? (JSON.parse(last.checks) as Check[]).filter((c) => c.ok === false).map((c) => `${c.t}: ${c.s}`) : [], v = (await version(env, m.id, job === "fix" && last?.n ? last.n : m.version))!, files: Refs = JSON.parse(v.files);
    const { sha, given } = await pack(env, w, `claude/${dir}`, root, files, { "GUIDE.md": GUIDE, [`${root}brief.json`]: JSON.stringify(await brief(env, m, { job, say }, bad), null, 1) }, "The brief", true); await set({ sha, given: JSON.stringify(given) }); fired = true;
    const r = await fire(env, dir, job); await set(r.state === "open" ? { state: "open", heard_at: Date.now(), link: r.link } : { state: "unsure", why: r.why }); await touch(env, m.id, { state: "build" }); return { id, state: r.state };
  } catch (e) { const why = short((e as Error).message, 200); await set({ state: "no", why, done_at: Date.now() }); await dropBuild(env, one1); console.error("build", fired ? "fire" : "pack", why); throw new Error(why); }
}
/** The owner settles what Fella can't know. */
export async function settle(env: Env, m: Make, b: any) {
  const x = await one<Build>(env, `select * from builds where id = ? and make_id = ? and state in ${RUNNING}`, Number(b.build), m.id); if (!x) throw new Error("That build has ended.");
  if (b.do === "began" && x.state === "unsure") { await run(env, "update builds set state = 'open', why = '', heard_at = ? where id = ?", Date.now(), x.id); return; } if (b.do === "wait") { await run(env, "update builds set state = 'open', heard_at = ? where id = ?", Date.now(), x.id); return; }
  if (b.do === "never" && x.state !== "unsure") throw new Error("It did start."); await run(env, "update builds set state = ?, done_at = ? where id = ?", b.do === "never" ? "no" : "stopped", Date.now(), x.id); await touch(env, m.id, { state: "draft" });
}

/* Watching, from the minute clock. Only what has been saved is ever reported. */
export async function watchBuilds(env: Env, now = Date.now()) {
  await run(env, "update builds set state = 'unsure', why = 'I was cut off, so I can''t tell whether it started. I won''t send it again by myself.' where state = 'asked' and at < ?", now - 3 * MIN); if (!env.SITES_TOKEN) return; const w = await workshop(env); if (!w) return;
  for (const b of await all<Build>(env, "select * from builds where state in ('open', 'quiet', 'unsure') and sha <> '' order by id limit 2")) try { await watch(env, w, b, now); } catch (e) { console.error("build", b.id, String(e)); }
}
async function watch(env: Env, w: string, b: Build, now: number) {
  if (b.make_id.includes(":")) return takeBack(env, w, b, await hub(env, `/repos/${w}/compare/${b.sha}...${encodeURIComponent(`claude/${dirOf(b.make_id)}`)}?per_page=100`), now);
  const m = await make(env, b.make_id); if (!m) { await run(env, "update builds set state = 'stopped' where id = ?", b.id); return; } const dir = folder(m.id), root = `sites/${dir}/`, c = await hub(env, `/repos/${w}/compare/${b.sha}...${encodeURIComponent(`claude/${dir}`)}?per_page=100`);
  const saved = (c.commits ?? []).map((x: any) => ({ t: short(String(x.commit?.message ?? "").split("\n")[0].replace(/https?:\S+|[<>]/g, "").replace(/\s+/g, " "), 60), at: Date.parse(x.commit?.committer?.date) || now })), was = b.saved ? JSON.parse(b.saved).length : 0, files: any[] = c.files ?? [];
  if (saved.length > was) { await run(env, "update builds set saved = ?, heard_at = ?, state = 'open', why = '' where id = ?", JSON.stringify(saved.slice(-40)), now, b.id); b.state = "open"; b.heard_at = now; }
  if (files.some((f) => f.filename === `${root}result.json` && f.status !== "removed")) { const tip = c.commits[c.commits.length - 1].sha; return collect(env, w, m, b, tip, files); }
  if (b.state === "open" && now - b.heard_at > QUIET && (await run(env, "update builds set state = 'quiet' where id = ? and state = 'open'", b.id)).meta.changes) await send(env, { title: `${m.name || "The build"} has gone quiet`, body: "Nothing saved for 20 minutes. Tap to see what you can do.", url: `/make/${m.id}/build`, tag: `build:${m.id}` });
}

/* My turn: nothing the builder says is taken on trust */
const MOST = 60, words = (h: string) => h.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, " ").replace(/<!--[\s\S]*?-->/g, " ").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&nbsp;/g, " ").replace(/&#0?39;|&rsquo;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&times;/g, "×").replace(/\s+/g, " ");
const tags = (s: string) => s.match(/(?:S\$|US\$|\$|SGD|RM|€|£)\s?\d[\d,]*(?:\.\d{1,2})?/gi) ?? [], worth = (x: string) => String(Number(x.replace(/[^\d.]/g, ""))), money = (s: string) => tags(s).map(worth);
/** Looks at a finished website the way a careful stranger would. */
export function inspect(files: Record<string, { text?: string; size: number }>, m: Pick<Make, "facts" | "want"> & { ask?: string }): Check[] {
  const f = factsOf(m), o: Check[] = [], pages = Object.keys(files).filter((k) => k.endsWith(".html")), all1 = pages.map((k) => files[k].text ?? "").join("\n"), seen = words(all1), known = `${JSON.stringify(f)} ${m.want} ${m.ask ?? ""}`, own = new Set([...money(known), ...f.items.flatMap((x) => (x.price.match(/\d[\d,]*(?:\.\d+)?/g) ?? []).map((y) => String(Number(y.replace(/,/g, "")))))]);
  if (!files["index.html"]?.text) return [{ t: "There's a front page", s: "It didn't save one", ok: false, must: true }];
  const bad = Object.entries(files).flatMap(([k, x]) => (x.text === undefined ? [] : wrong(k, x.text))); o.push({ t: "No keys, no strangers' code", s: bad[0] ?? `Read all ${Object.keys(files).length} files`, ok: !bad.length, must: true });
  const odd = [...new Set(tags(seen))].filter((x) => !own.has(worth(x))), lost = f.items.filter((x) => !seen.toLowerCase().includes(x.name.toLowerCase())), price = f.items.filter((x) => x.price && !seen.includes(x.price)), menu = f.items.length > 0; o.push({ t: "Prices match the list", s: odd.length ? `${odd[0]} isn't a price you gave me` : lost.length ? `${lost[0].name} is missing` : price.length ? `${price[0].name} should say ${price[0].price}` : menu ? `All ${f.items.length} checked` : "No prices on it", ok: !odd.length && !lost.length && !price.length, must: true });
  const calls = (seen.match(/\+?\d[\d ()-]{6,}\d/g) ?? []).map((x) => x.replace(/\D/g, "")).filter((x) => x.length >= 8), strange = calls.filter((x) => !known.replace(/\D/g, "").includes(x)), hour = (seen.match(/\b\d{1,2}(?:[:.]\d{2})?\s?[ap]m\b/gi) ?? []).filter((x) => !known.toLowerCase().replace(/\s/g, "").includes(x.toLowerCase().replace(/\s/g, ""))); o.push({ t: "Times and numbers are theirs", s: strange.length ? "There's a phone number you never gave me" : hour.length ? `“${hour[0]}” isn't in the facts` : "Nothing made up", ok: !strange.length && !hour.length, must: true });
  const css = Object.entries(files).filter(([k]) => k.endsWith(".css")).map(([, x]) => x.text ?? "").join("\n"), dead: string[] = []; for (const p of pages) { const h = files[p].text!, ids = new Set([...h.matchAll(/\sid="([^"]+)"/g)].map((x) => x[1])); const base = p.includes("/") ? p.slice(0, p.lastIndexOf("/") + 1) : ""; for (const x of [...h.matchAll(/\s(?:href|src)="([^"]*)"/g)].map((y) => y[1]).concat([...h.matchAll(/\ssrcset="([^"]*)"/g)].flatMap((y) => y[1].split(",").map((z) => z.trim().split(/\s+/)[0])))) { if (!x || /^(https?:|tel:|mailto:|data:image\/)/i.test(x)) { if (!x) dead.push("an empty link"); continue; } const [file, id] = x.split("#"), k = file ? new URL(file.split("?")[0], `https://x/${base}`).pathname.slice(1) || "index.html" : p; if (!files[k] && !files[`${k}.html`]) dead.push(k); else if (!file && id && !ids.has(id) && id !== "top") dead.push(`#${id}`); } }
  for (const x of css.matchAll(/url\(\s*["']?([^"')]+)/g)) if (!/^(data:|#)/.test(x[1])) { const k = x[1].split(/[?#]/)[0].replace(/^(\.\/|\/)/, ""); if (!files[k]) dead.push(k); } o.push({ t: "Every link goes somewhere", s: dead.length ? `${short(dead[0], 40)} leads nowhere` : "Followed them all", ok: !dead.length, must: true });
  const light = Object.entries(files).filter(([k]) => !/\.(jpe?g|png|webp|avif)$/.test(k)).reduce((a, [, x]) => a + x.size, 0); o.push({ t: "Light enough for a phone", s: `${Math.round(light / 1024)} KB before the photos`, ok: light <= 500 * 1024 }); const bare = [...all1.matchAll(/<img\b[^>]*>/gi)].filter((x) => !/\salt="/.test(x[0])).length; o.push({ t: "Every photo is described", s: bare ? `${bare} without words` : "For people who can't see them", ok: !bare });
  if (menu) o.push({ t: "Prices stay easy to change", s: /<!--items-->/.test(all1) ? "You can edit them without a build" : "Changing one will need a build", ok: /<!--items-->/.test(all1) }); const f1 = /<form\b[^>]*>/i.exec(all1)?.[0]; if (f1) o.push({ t: "The form reaches you", s: /data-fella="message"/.test(f1) ? "Tested once it's live" : "It isn't joined up", ok: /data-fella="message"/.test(f1) }); return o;
}
async function collect(env: Env, w: string, m: Make, b: Build, tip: string, changed: any[]) {
  if (!(await run(env, "update builds set state = 'asked', at = ?, heard_at = ? where id = ? and state in ('open', 'quiet', 'unsure')", Date.now(), b.at, b.id)).meta.changes) return; const back1 = () => run(env, "update builds set state = 'open', at = ?, heard_at = ? where id = ?", b.at, Date.now(), b.id);
  try {
    const root = `sites/${folder(m.id)}/`, t = await hub(env, `/repos/${w}/git/trees/${tip}?recursive=1`); if (t.truncated) throw new Error("too many files"); const given: Record<string, string> = b.given ? JSON.parse(b.given) : {}, refs: Refs = {}, put: Record<string, { text: string; type: string } | Ref> = {}, look: Record<string, { text?: string; size: number }> = {}, out: string[] = []; let made = 0, claims: any = {};
    const list = (t.tree as any[]).filter((x) => x.path.startsWith(root) && x.type !== "tree").map((x) => ({ ...x, k: x.path.slice(root.length) as string })), get: any[] = [];
    for (const x of list) {
      if (x.k === "brief.json") continue; const type = KINDS[x.k.split(".").pop()!.toLowerCase()]; if (x.mode !== "100644" || !type || !/^[\w][\w.-]*(\/[\w][\w.-]*){0,3}$/.test(x.k) || x.k.includes("..")) { out.push(x.k); continue; }
      if (given[x.sha]) { refs[x.k] = JSON.parse(given[x.sha]); look[x.k] = { size: x.size }; continue; } if (!/^(text\/|application\/json)/.test(type)) { if (/^image/.test(type)) made++; out.push(x.k); continue; } if (x.size > 400_000 || get.length >= MOST - 20) { out.push(x.k); continue; } get.push({ ...x, type });
    }
    await few(get, 5, async (x) => { const j = await hub(env, `/repos/${w}/git/blobs/${x.sha}`), s = new TextDecoder().decode(Uint8Array.from(atob(String(j.content).replace(/\s/g, "")), (c) => c.charCodeAt(0))); if (x.k === "result.json") { try { claims = JSON.parse(s); } catch {} return; } put[x.k] = { text: s, type: x.type }; look[x.k] = { text: s, size: x.size }; });
    // Photos that were too many to send along are still part of the site.
    const from = await version(env, m.id, m.version); for (const [k, r] of Object.entries(from ? (JSON.parse(from.files) as Refs) : {})) if (r.pic && !refs[k]) { refs[k] = r; look[k] = { size: r.size }; }
    const checks = inspect(look, { ...m, ask: b.say }); if (made) checks.push({ t: "Only their own photos", s: `It added ${made} ${made === 1 ? "picture" : "pictures"} nobody gave it. I left ${made === 1 ? "it" : "them"} out`, ok: false, must: true }); else checks.push({ t: "Only their own photos", s: "Every picture is one you picked", ok: true });
    if (put["content.json"]) try { const c = JSON.parse((put["content.json"] as any).text); if (!Array.isArray(c.items) || typeof c.name !== "string") throw 0; } catch { checks.push({ t: "The price list can be read", s: "Its content.json is broken", ok: false, must: true }); }
    if (changed.some((x) => !x.filename.startsWith(root))) checks.push({ t: "Stayed in its own folder", s: "It touched other files. I left those out", ok: true }); const says = (Array.isArray(claims.checks) ? claims.checks : []).slice(0, 12).filter((x: any) => /contrast|4g|speed|second|keyboard|360|width|motion/i.test(`${x?.name} ${x?.note}`)); checks.push({ t: "Speed, contrast and keyboard", s: says.length && says.every((x: any) => x.ok === true) ? "Claude Code says they pass. Look for yourself too" : "I can't measure these here. Look for yourself", ok: null });
    const n = await saveVersion(env, m.id, b.job === "add" ? b.part : "Built by Claude Code", { ...refs, ...put }, { look: from?.look ? JSON.parse(from.look) : null, by: "claude", state: "try" }), fail = checks.find((x) => x.must && x.ok === false), left1 = (Array.isArray(claims.left_out) ? claims.left_out : []).slice(0, 5).map((x: unknown) => short(String(x).replace(/https?:\S+|[<>]/g, ""), 100));
    if (left1.length) checks.push({ t: "Left out", s: left1.join(". "), ok: null }); await run(env, "update builds set state = ?, checks = ?, n = ?, why = ?, at = ?, done_at = ? where id = ?", fail ? "bad" : "done", JSON.stringify(checks), n, fail ? `${fail.t}: ${fail.s}` : "", b.at, Date.now(), b.id); if (fail) await run(env, "update versions set state = 'old' where make_id = ? and n = ?", m.id, n); await touch(env, m.id, { state: "draft" });
    if (!fail) await hub(env, `/repos/${w}/git/refs/heads/claude/${folder(m.id)}`, undefined, "DELETE").catch(() => 0);
    await send(env, fail ? { title: `${m.name || "The build"} needs another go`, body: `${fail.t}: ${fail.s}. Your draft hasn't changed.`, url: `/make/${m.id}/build`, tag: `build:${m.id}` } : { title: `${m.name || "Your website"} is built`, body: "I checked it. Tap to look at it next to the old one.", url: `/make/${m.id}/build`, tag: `build:${m.id}` });
  } catch (e) { await back1(); throw e; }
}

/* A home of its own */
const plain = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "site";
/** After the owner's yes: a private repository for this one website, next to the workshop. */
export async function home(env: Env, m: Make, b: any): Promise<{ repo: string }> {
  if (b.yes !== true) throw new Error("I need your yes for a new repository."); if (m.repo) return { repo: m.repo }; if (!m.version) throw new Error("Pick a look first."); const w = await workshop(env); if (!w) throw new Error("Choose the workshop first."); const who = w.split("/")[0], org = (await hub(env, `/users/${who}`)).type === "Organization"; let r: any = null;
  for (const n of [plain(m.name), `${plain(m.name)}-${m.id.slice(0, 4).toLowerCase()}`]) try { r = await hub(env, org ? `/orgs/${who}/repos` : "/user/repos", { name: n, private: true, auto_init: true, description: "Made with Fella", has_wiki: false, has_projects: false }); break; } catch (e) { if (e instanceof Hub && e.status === 403) throw new Error("SITES_TOKEN may not make repositories. Give it Administration, read and write, for the client sites only."); if (!(e instanceof Hub && e.status === 422)) throw e; }
  if (!r) throw new Error("That name is taken twice over. Rename the website first."); if (r.private !== true) throw new Error("GitHub made it public, so I stopped. Delete it or make it private."); if (r.owner?.login?.toLowerCase() !== who.toLowerCase()) throw new Error("GitHub made it in the wrong place, so I stopped."); await touch(env, m.id, { repo: r.full_name }); await keepCode(env, { ...m, repo: r.full_name }).catch((e) => console.error("repo", String(e))); return { repo: r.full_name };
}
/** Saves the version in use to the site's own repository. */
export async function keepCode(env: Env, m: Make, n = m.version) { if (!m.repo || !env.SITES_TOKEN) return; const v = await version(env, m.id, n); if (!v) return; await pack(env, m.repo, "", "", JSON.parse(v.files), { "README.md": `# ${m.name.replace(/[<>\n]/g, "")}\n\nVersion ${n}: ${v.title.replace(/[<>\n]/g, "")}\n` }, v.title, false); }
