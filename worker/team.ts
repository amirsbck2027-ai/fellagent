/** What keeps helpers out of each other's way: one owner for each thing, and one sheet of facts. The lead decides, in plain code. */
import { all, MIN, one, run, short, type Env } from "./db";

/* One owner for each thing */
/** After this long without a sound, somebody else may have it. */
const QUIET = 10 * MIN;
/** True when this part has the thing now. One statement decides, so two can't both win. */
export async function claim(env: Env, job: number, part: number, thing: string, now = Date.now()): Promise<boolean> {
  return !!(await run(env, "insert into claims (thing, job_id, part_id, at) values (?1, ?2, ?3, ?4) on conflict (thing) do update set job_id = ?2, part_id = ?3, at = ?4 where claims.part_id = ?3 or claims.at < ?5", short(thing, 200), job, part, now, now - QUIET)).meta.changes;
}
export const free = (env: Env, part: number) => run(env, "delete from claims where part_id = ?", part);
export const freeJob = (env: Env, job: number) => run(env, "delete from claims where job_id = ?", job);

/* One sheet of facts */
/** Whose word counts more: what the owner said, then the shop itself, then anyone else. */
export const RANK = { you: 9, shop: 5, map: 1 } as const;
export type Row = { id: number; job_id: number; about: string; key: string; value: string; source: string; rank: number; seen_at: number; part_id: number; chosen: number };
export type Put = { about: string; key: string; value: string; source: string; rank: number; /** When the source itself was last changed. 0 when it doesn't say. */ seen?: number };
const flat = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
/** Helpers add. Nobody changes what another one wrote. */
export async function addFacts(env: Env, job: number, part: number, l: Put[]) { for (const f of l) if (f.value.trim()) await run(env, "insert into facts (job_id, part_id, about, key, value, source, rank, seen_at) select ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8 where not exists (select 1 from facts where job_id = ?1 and about = ?3 and key = ?4 and value = ?5 and source = ?6)", job, part, f.about, f.key, short(f.value, f.key === "items" ? 4000 : 200), short(f.source, 120), f.rank, f.seen ?? 0); }
export const factsAbout = (env: Env, job: number, about: string) => all<Row>(env, "select * from facts where job_id = ? and about = ? order by id", job, about);
/** The one that counts, or null when nobody can tell and the owner has to say. */
export function winner(l: Row[]): Row | null { const s = [...l].sort((a, b) => b.rank - a.rank || b.seen_at - a.seen_at || a.id - b.id), [a, ...rest] = s; if (!a) return null; const b = rest.find((x) => flat(x.value) !== flat(a.value)); return b && b.rank === a.rank && b.seen_at === a.seen_at ? null : a; }
/** Settles everything known about one thing. Only the lead calls this. */
export async function settle(env: Env, job: number, about: string): Promise<Record<string, Row>> {
  const l = await factsAbout(env, job, about), o: Record<string, Row> = {}; for (const k of new Set(l.map((x) => x.key))) { const w = l.find((x) => x.key === k && x.chosen === 2) ?? winner(l.filter((x) => x.key === k)); await run(env, "update facts set chosen = case when id = ?1 then max(chosen, 1) else 0 end where job_id = ?2 and about = ?3 and key = ?4", w?.id ?? 0, job, about, k); if (w) o[k] = w; } return o;
}
/** Where two sources say different things. "sure" is false when the owner has to choose. */
export async function clashes(env: Env, job: number) {
  const l = await all<Row>(env, "select * from facts where job_id = ? and key <> 'items' order by about, key, id", job), o: { about: string; key: string; sure: boolean; mine: boolean; all: { id: number; value: string; source: string; on: boolean }[] }[] = [];
  for (const k of new Set(l.map((x) => `${x.about}\n${x.key}`))) { const g = l.filter((x) => `${x.about}\n${x.key}` === k), by = new Map<string, Row>(); for (const x of g.sort((a, b) => b.chosen - a.chosen || b.rank - a.rank)) if (!by.has(flat(x.value))) by.set(flat(x.value), x); if (by.size < 2) continue; o.push({ about: g[0].about, key: g[0].key, sure: g.some((x) => x.chosen > 0), mine: g.some((x) => x.chosen === 2), all: [...by.values()].slice(0, 3).map((x) => ({ id: x.id, value: x.value, source: x.source, on: x.chosen > 0 })) }); } return o;
}
/** The owner's own word. It stays, whatever a helper finds later. */
export async function choose(env: Env, job: number, id: number): Promise<Row | null> { const f = await one<Row>(env, "select * from facts where id = ? and job_id = ?", id, job); if (!f) return null; await run(env, "update facts set chosen = case when id = ? then 2 else 0 end where job_id = ? and about = ? and key = ?", id, job, f.about, f.key); return f; }

/** The last look: every price, hour, name and address has to be the one on the sheet, letter by letter. Says what is off, or nothing. */
export function lastLook(c: { name: string; where: string; hours: string; buy: string; items: { name: string; price: string }[] }, text: string, known: { name: string; where: string; hours: string; buy: string; items: { name: string; price: string }[] }): string {
  for (const k of ["name", "where", "hours", "buy"] as const) if (c[k] !== known[k]) return `The ${{ name: "name", where: "address", hours: "opening hours", buy: "way to order" }[k]} didn't match.`;
  for (const x of c.items) if (!known.items.some((y) => y.name === x.name && y.price === x.price)) return `The price of ${x.name} didn't match.`;
  const nums = (s: string) => s.match(/\d+(?:[.,:]\d+)*/g) ?? [], ok = new Set(nums(`${known.name} ${known.where} ${known.hours} ${known.buy} ${known.items.map((x) => `${x.name} ${x.price}`).join(" ")} ${new Date().getUTCFullYear()}`)), odd = nums(text).find((x) => !ok.has(x)); return odd ? `It says ${odd}, and I don't know where that came from.` : "";
}
