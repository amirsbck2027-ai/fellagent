/** Who watches Fella. GitHub and a second lookout ask /api/up from outside; this keeps an eye on whether they still do, and says what was missed when he was gone. */
import { all, ago, getMeta, HOUR, MIN, one, run, setMeta, token, type Env } from "./db";
import { notify } from "./notify";
type Seen = { at: number; asked: number; told: number };
const read = async <T>(env: Env, k: string, none: T): Promise<T> => { try { return { ...none, ...JSON.parse((await getMeta(env, k)) ?? "{}") }; } catch { return none; } };
const QUIET = 2 * HOUR;
/** Asks GitHub when its lookout last ran. The repository is public, so this needs no key, but with one GitHub answers more often. */
export async function askGitHub(env: Env, now: number) {
  if (!env.REPO) return; const s = await read<Seen>(env, "github", { at: 0, asked: 0, told: 0 }), get = (key: boolean) => fetch(`https://api.github.com/repos/${env.REPO}/actions/workflows/watch.yml/runs?status=completed&per_page=1`, { headers: { "user-agent": "fella", accept: "application/vnd.github+json", ...(key ? { authorization: `Bearer ${env.CODE_TOKEN}` } : {}) }, signal: AbortSignal.timeout(10000) });
  let r = await get(!!env.CODE_TOKEN); if (!r.ok && env.CODE_TOKEN) r = await get(false); if (!r.ok) return; // No answer from GitHub says nothing about the lookout.
  const x = ((await r.json()) as any).workflow_runs?.[0], at = x ? Date.parse(x.updated_at) || 0 : 0, quiet = at > 0 && now - at > QUIET;
  if (quiet && !s.told) await notify(env, { kind: "lookout", level: "important", title: "My lookout went quiet", body: `GitHub hasn't looked in on me for ${ago(now - at)}. I'm fine, but nobody would notice if I wasn't.`, url: "/lookout/github" }, now);
  await setMeta(env, "github", JSON.stringify({ at, asked: now, told: quiet ? s.told || now : 0 }));
}
/** The timer stopped for a while: every site is checked again at once, and the owner hears what may be missing. */
export async function wasGone(env: Env, before: number, now: number) {
  if (!before || now - before <= 5 * MIN) return; await run(env, "update sites set last_at = 0 where off = 0"); await setMeta(env, "gone", JSON.stringify({ from: before, to: now }));
  await notify(env, { kind: "back", level: "important", title: "I'm back", body: `I was gone for ${ago(now - before)}. I'm looking at every site again now.`, url: "/back" }, now);
}
export async function lookouts(env: Env) {
  let key = await getMeta(env, "lookout"); if (!key) { key = token(24); await run(env, "insert or ignore into meta (k, v) values ('lookout', ?)", key); key = (await getMeta(env, "lookout"))!; }
  const g = await read<Seen>(env, "github", { at: 0, asked: 0, told: 0 }), now = Date.now(); return { now, address: `${(env.APP_URL ?? "").replace(/\/$/, "")}/api/up/${key}`, robot: Number(await getMeta(env, "looked")) || 0, github: g.at, quiet: g.at > 0 && now - g.at > QUIET, repo: env.REPO ?? "" };
}
/** What happened while he was gone. Sign-ups come back by themselves only from a site whose database reports to him: it keeps counting and sends again until he answers. */
export async function goneView(env: Env) {
  const g = await read(env, "gone", { from: 0, to: 0 }); if (!g.to) return { from: 0, to: 0 };
  const sites = await all(env, "select id, name, pic, state, last_at, beat_at from sites where off = 0 order by name"), web = await all<{ k: string }>(env, "select k from meta where k like 'heard:web:%'"), hears = new Set(web.map((x) => x.k.slice(10))), own = await one<{ id: string }>(env, "select id from sites where rtrim(url, '/') = ?", (env.APP_URL ?? "-").replace(/\/$/, ""));
  return { ...g, sites: sites.map((s) => ({ id: s.id, name: s.name, pic: s.pic, state: s.state, looked: s.last_at >= g.to, counts: s.beat_at > g.from - 30 * MIN, again: s.beat_at >= g.to, maybe: hears.has(s.id) && s.id !== own?.id })) };
}
