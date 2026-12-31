/** Work that Fella does by himself, in small parts. Every part is saved when it's done, so a restart loses a minute and not the night. */
import { askJson, Stop } from "./ai";
import { all, DAY, dayStart, local, MIN, getMeta, one, run, setMeta, settings, short, type Env } from "./db";
import { jobSpent } from "./locked/purse";
import { cheapFrom } from "./route";
import { send } from "./push";
import type { Web } from "./web";
import { KINDS } from "./kinds";
import { claim, free, freeJob } from "./team";
import { LINKS, SPELLING } from "./rounds";

/** planned: waits for a yes. waiting: its turn or its hour hasn't come. yours: it needs the owner. */
export type JobState = "planned" | "waiting" | "going" | "yours" | "done" | "stopped" | "failed";
export type Job = { id: number; kind: string; say: string; plan: string; state: JobState; night: number; cap_micro: number; builds: number; from_at: number; until_at: number; at: number; why: string; result: string; url: string; done_at: number; seen_at: number };
export type Part = { id: number; job_id: number; who: string; does: string; owns: string; needs: string; state: "waiting" | "going" | "done" | "failed" | "stopped"; tries: number; notes: string; out: string; at: number };
export type NewPart = { who?: string; does: string; owns?: string; /** Which of the parts before it, counted from 0, must have ended first. */ needs?: number[]; notes?: string };
/** What a part may use. There is no other way to the AI from here. */
export type Tools = { ask(rules: string, text: string, max: number): Promise<any>; stopped(): Promise<boolean>; now: number; /** His browser, and somewhere to keep a picture. Missing when it is switched off. */ web?: Hands };
export type Hands = { left(): Promise<number>; attempt: Web["attempt"]; keep(jpg: string): Promise<string>; sees: Web["sees"]; half: Web["half"] };
export type Kind = { name: string; /** The owner can't pick it from the list. */ hidden?: boolean; /** Waits for the cheap hours when the owner wants that. */ heavy?: boolean; /** Parts at the same time, three at most. */ side?: number; /** Can be split among up to three helpers, when the owner has switched that on. */ team?: boolean; parts(env: Env, j: Job): Promise<NewPart[]>; run(env: Env, j: Job, p: Part, t: Tools): Promise<{ notes?: string; out?: unknown; /** More parts, found while working. */ more?: NewPart[] }>; end(env: Env, j: Job, parts: Part[]): Promise<{ say: string; url?: string; yours?: boolean; quiet?: boolean }> };
KINDS.links = LINKS; KINDS.spelling = SPELLING;
export { KINDS };
/** Money ran out. The part goes back as it was, and nothing counts as failed. */
export class Broke extends Error {}
/** Something outside isn't ready. The part is looked at again after this long, and that isn't a failed try. */
/** No use trying again. The part is left out at once. */
export class Enough extends Error {}
export class Later extends Error { constructor(public ms = MIN) { super("later"); } }

const OPEN = "('waiting', 'going')";
/** Puts a job in the line. It starts at its turn, or at its hour. */
export async function startJob(env: Env, o: { kind: string; say: string; plan?: string; night?: boolean; cap?: number; from?: number; until?: number; planned?: boolean }, now = Date.now()): Promise<number> {
  const k = KINDS[o.kind]; if (!k) throw new Error("I don't know that kind of job."); const s = await settings(env); if (!s.jobs) throw new Error("Jobs are switched off in Settings.");
  const from = o.from ?? (k.heavy && s.nightWork ? cheapFrom(now) : 0), id = (await run(env, "insert into jobs (kind, say, plan, state, night, cap_micro, from_at, until_at, at) values (?, ?, ?, 'planned', ?, ?, ?, ?, ?)", o.kind, short(o.say, 400), o.plan ?? "", o.night ? 1 : 0, o.cap ?? 0, from, o.until ?? 0, now)).meta.last_row_id, j = (await job(env, id))!;
  await addParts(env, id, await k.parts(env, j), now); if (!o.planned) await run(env, "update jobs set state = 'waiting' where id = ? and state = 'planned'", id); return id;
}
export const job = (env: Env, id: number) => one<Job>(env, "select * from jobs where id = ?", id);
export const partsOf = (env: Env, id: number) => all<Part>(env, "select * from parts where job_id = ? order by id", id);
export async function addParts(env: Env, id: number, l: NewPart[], now: number) { const ids: number[] = []; for (const p of l) ids.push((await run(env, "insert into parts (job_id, who, does, owns, needs, notes, at) values (?, ?, ?, ?, ?, ?, ?)", id, short(p.who, 60), short(p.does, 200), short(p.owns, 200), (p.needs ?? []).map((n) => ids[n]).filter(Boolean).join(","), short(p.notes, 2000), now)).meta.last_row_id); return ids; }
/** Stops at once. What a part brings back after this is thrown away. */
export async function stopJob(env: Env, id: number, now = Date.now(), why = "You stopped it.") { const r = await run(env, "update jobs set state = 'stopped', why = ?, done_at = ? where id = ? and state in ('planned', 'waiting', 'going', 'yours')", why, now, id); await run(env, "update parts set state = 'stopped' where job_id = ? and state in ('waiting', 'going')", id); await freeJob(env, id); return !!r.meta.changes; }

/** One round, from the minute clock: the next parts that are ready, and no more. */
export async function jobTick(env: Env, now = Date.now(), busy: () => boolean = () => false, web?: Hands): Promise<number> {
  const s = await settings(env); if (!s.jobs) return 0;
  // A part that was cut off gets one more go. The second time it is left out.
  await run(env, "update parts set state = case when tries >= 1 then 'failed' else 'waiting' end, tries = tries + 1, notes = case when tries >= 1 then 'It was cut off twice.' else notes end where state = 'going' and at < ?", now - 4 * MIN);
  for (const j of await all<Job>(env, `select * from jobs where state in ${OPEN} and until_at > 0 and until_at <= ?`, now)) { await run(env, "update parts set state = 'stopped' where job_id = ? and state in ('waiting', 'going')", j.id); await finish(env, j, now, "The night was over before I got through it all."); }
  await run(env, "update jobs set state = 'going', why = '' where id = (select id from jobs where state = 'waiting' and from_at <= ? and not exists (select 1 from jobs where state = 'going') order by id limit 1) and state = 'waiting'", now);
  const j = await one<Job>(env, "select * from jobs where state = 'going' order by id limit 1"); if (!j) return 0; const k = KINDS[j.kind]; if (!k) { await run(env, "update jobs set state = 'failed', why = 'I no longer know how to do this one.', done_at = ? where id = ?", now, j.id); return 0; }
  if (busy()) return 0; const l = await partsOf(env, j.id), going = l.filter((p) => p.state === "going").length, over = (p: Part) => !["waiting", "going"].includes(p.state), ready = l.filter((p) => p.state === "waiting" && p.at <= now && (p.needs ? p.needs.split(",").every((n) => { const x = l.find((y) => y.id === Number(n)); return !x || over(x); }) : true)), side = k.side ?? (k.team && s.team && (ready.length + going >= 3 || going > 0) ? 3 : 1), take = ready.slice(0, Math.max(0, Math.min(3, side) - going)); if (!take.length && ready.length) return 0;
  await Promise.all(take.map((p) => part(env, k, j, p, now, web))); const left = await partsOf(env, j.id), at = await job(env, j.id); if (at?.state === "going" && left.every(over)) await finish(env, at, now); return take.length;
}
async function part(env: Env, k: Kind, j: Job, p: Part, now: number, web?: Hands) {
  if (!(await run(env, "update parts set state = 'going', at = ? where id = ? and state = 'waiting'", now, p.id)).meta.changes) return;
  // One owner for each thing. Somebody else has it, so this one waits.
  if (k.team && p.owns && !(await claim(env, j.id, p.id, p.owns, now))) { await run(env, "update parts set state = 'waiting', at = ? where id = ? and state = 'going'", now + MIN, p.id); return; } const mine = "where id = ? and state = 'going' and exists (select 1 from jobs where id = parts.job_id and state = 'going')";
  const tools: Tools = { now, web, stopped: async () => (await job(env, j.id))?.state !== "going", ask: async (rules, text, max) => { if ((await job(env, j.id))?.state !== "going") throw new Error("stopped"); try { return await askJson(env, rules, text, max, undefined, { job: j.id, cap: j.cap_micro, alone: true }); } catch (e) { if (e instanceof Stop && e.why === "money") throw new Broke(e.message); throw e; } } };
  try { const r = await k.run(env, j, p, tools), put = await run(env, `update parts set state = 'done', notes = ?, out = ?, at = ? ${mine}`, short(r.notes ?? "", 2000), r.out === undefined ? "" : JSON.stringify(r.out), Date.now(), p.id); if (put.meta.changes && r.more?.length) await addParts(env, j.id, r.more, Date.now()); }
  catch (e) {
    if (e instanceof Broke) { await run(env, "update parts set state = 'waiting' where id = ? and state = 'going'", p.id); await outOfMoney(env, j, now); return; }
    if (e instanceof Later) { await run(env, "update parts set state = 'waiting', at = ? where id = ? and state = 'going'", now + e.ms, p.id); return; }
    if (e instanceof Enough) { await run(env, `update parts set state = 'failed', notes = ? ${mine}`, short(e.message, 300), p.id); return; }
    console.error("job", j.kind, String(e)); const why = short((e as Error).message, 200); await run(env, `update parts set state = case when tries >= 1 then 'failed' else 'waiting' end, tries = tries + 1, notes = ? ${mine}`, why, p.id);
  } finally { if (k.team) await free(env, p.id); }
}
/** The day's limit, or the job's own, is reached. What is done stays done. A night job ends there; any other goes on tomorrow. */
async function outOfMoney(env: Env, j: Job, now: number) {
  const s = await settings(env), own = j.cap_micro > 0 && (await jobSpent(env, j.id)) >= j.cap_micro * 0.8;
  if (j.night || own) { await run(env, "update parts set state = 'stopped' where job_id = ? and state in ('waiting', 'going')", j.id); return finish(env, j, now, own ? "I'd used what you gave me for this job, so I stopped." : "I'd used my share of today's AI money, so I stopped."); }
  await run(env, "update jobs set state = 'waiting', from_at = ?, why = 'money' where id = ? and state = 'going'", dayStart(now, s.tz) + DAY + MIN, j.id);
}
async function finish(env: Env, j: Job, now: number, early = "") {
  const k = KINDS[j.kind], l = await partsOf(env, j.id), bad = l.length > 0 && l.every((p) => p.state === "failed"); let r: Awaited<ReturnType<Kind["end"]>> = { say: "" }; try { r = await k.end(env, j, l); } catch (e) { console.error("job end", j.kind, String(e)); r = { say: "I got through it, but I couldn't write it up." }; }
  const state = bad ? "failed" : r.yours ? "yours" : "done", why = early || (bad ? l[0].notes || "Every part went wrong." : ""); if (!(await run(env, `update jobs set state = ?, result = ?, url = ?, why = ?, done_at = ? where id = ? and state in ${OPEN}`, state, short(r.say, 600), r.url ?? "", why, now, j.id)).meta.changes) return;
  await freeJob(env, j.id); if (j.night && !bad && local(now, (await settings(env)).tz).hour < 7) return; // The owner is asleep. It's told in the morning.
  if (!r.quiet) await send(env, { title: bad ? "I couldn't do that job" : early ? "I stopped early" : "Done", body: short(bad ? why : r.say || j.say, 160), url: r.url || `/job/${j.id}`, tag: `job:${j.id}` });
}

/** Everything on the page "What I'm on". */
export async function jobsView(env: Env, now = Date.now()) {
  const s = await settings(env), l = await all<Job & { n: number; ok: number }>(env, "select j.*, (select count(*) from parts where job_id = j.id) n, (select count(*) from parts where job_id = j.id and state in ('done', 'failed')) ok from jobs j where j.state in ('planned', 'waiting', 'going', 'yours') or j.at > ? order by j.id desc limit 40", now - 14 * DAY), light = (j: any) => ({ id: j.id, kind: j.kind, say: j.say, state: j.state, why: j.why, result: j.result, url: j.url, from: j.from_at, night: j.night, n: j.n, ok: j.ok, at: j.at, done_at: j.done_at, seen: j.seen_at > 0 });
  const builds = await all(env, "select b.id, b.make_id, b.state, b.saved, b.part, coalesce(m.name, '') name from builds b left join makes m on m.id = b.make_id where b.state in ('asked', 'open', 'quiet', 'unsure') order by b.id desc limit 4"), cards = await all(env, "select id, say from actions where state = 'waiting' and at > ? order by id desc limit 6", now - DAY);
  return { on: s.jobs, night: s.nights, now, kinds: Object.entries(KINDS).filter(([, k]) => !k.side && !k.hidden).map(([id, k]) => ({ id, name: k.name })), going: l.filter((j) => j.state === "going").map(light), next: l.filter((j) => j.state === "waiting" || j.state === "planned").reverse().map(light), yours: l.filter((j) => j.state === "yours").map(light), past: l.filter((j) => ["done", "stopped", "failed"].includes(j.state)).slice(0, 12).map(light), cards, builds: builds.map((b) => ({ id: b.make_id, name: b.name, part: b.part, state: b.state, saved: b.saved ? JSON.parse(b.saved).length : 0 })) };
}
export async function jobView(env: Env, id: number) {
  const j = await job(env, id); if (!j) return null; if (["done", "yours", "failed", "stopped"].includes(j.state) && !j.seen_at) await run(env, "update jobs set seen_at = ? where id = ?", Date.now(), id);
  return { ...j, from: j.from_at, name: KINDS[j.kind]?.name ?? "", spent: await jobSpent(env, id), parts: (await partsOf(env, id)).map((p) => ({ id: p.id, who: p.who, does: p.does, state: p.state, notes: p.notes, out: p.out ? JSON.parse(p.out) : null, at: p.at })) };
}
/** Seven in the morning: one word about the night. */
export async function nightTold(env: Env, now: number) { const s = await settings(env), h = local(now, s.tz); if (h.hour !== 7 || (await getMeta(env, "nightsaid")) === h.day) return; await setMeta(env, "nightsaid", h.day); const j = await one<Job>(env, "select * from jobs where night = 1 and state in ('done', 'yours') and seen_at = 0 and done_at > ? order by id desc limit 1", now - 9 * 60 * MIN); if (j) await send(env, { title: j.why ? "I stopped early last night" : "Last night's work is done", body: short(j.result || j.why, 160), url: `/job/${j.id}`, tag: `job:${j.id}` }); }
/** Results are kept for a month. What the parts said to each other goes after two weeks. */
export async function oldJobs(env: Env, now: number) { await run(env, "delete from parts where job_id in (select id from jobs where done_at > 0 and done_at < ?)", now - 14 * DAY); await run(env, "delete from jobs where done_at > 0 and done_at < ?", now - 30 * DAY); }
