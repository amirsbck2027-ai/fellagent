/** Is Fella himself well? Asked from outside by GitHub and a second lookout, so it needs no sign-in and says nothing but yes or no. */
import { getMeta, MIN, one, same, setMeta, type Env } from "./db";
let last = { at: 0, ok: false };
export const forgetUp = () => { last = { at: 0, ok: false }; };
const within = <T>(p: Promise<T>, ms: number) => Promise.race([p, new Promise<never>((_, no) => setTimeout(() => no(new Error("slow")), ms))]);
export async function up(env: Env, key?: string, wait = 3000): Promise<Response> {
  const now = Date.now(); if (now - last.at > 20_000 || now < last.at) { const ok = await within((async () => one<{ v: string }>(env, "select v from meta where k = 'beat'"))(), wait).then((b) => !!b && now - Number(b.v) < 4 * MIN, () => false); last = { at: now, ok }; }
  // The second lookout's own address also notes when it last looked. A wrong one gets the same answer as none.
  if (key && last.ok) try { const t = await getMeta(env, "lookout"); if (t && (await same(t, key)) && now - Number((await getMeta(env, "looked")) ?? 0) > MIN) await setMeta(env, "looked", String(now)); } catch {}
  return Response.json({ ok: last.ok }, { status: last.ok ? 200 : 503, headers: { "cache-control": "no-store" } });
}
