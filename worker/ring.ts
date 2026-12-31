/** Connecting Fella's Telegram account, step by step, and ringing with it. Runs inside his durable object, which has the time Telegram needs. */
import { intl, meta, owner, run, setMeta, type Env } from "./db";
import { lockUp, lookIn } from "./vault";
import type { Account, Where } from "./tele";
export type View = { step: "code" | "password" | "ok" | "lost"; phone: string; at: number };
export async function teleView(env: Env): Promise<View | null> { const v = await meta(env, "teleview"); return v ? JSON.parse(v) : null; }
const put = async (env: Env, a: Account, step: View["step"]) => { await setMeta(env, "tele", await lockUp(env, "tele", a)); await setMeta(env, "teleview", JSON.stringify({ step, phone: a.phone.slice(-4), at: Date.now() })); };
/** The two keys belong to the app, not to one account, so they are typed once and stay when an account is disconnected. */
export async function appKeys(env: Env): Promise<{ id: number; hash: string } | null> { if (env.TELEGRAM_API_ID && env.TELEGRAM_API_HASH) return { id: Number(env.TELEGRAM_API_ID), hash: env.TELEGRAM_API_HASH }; const v = await meta(env, "apptele"); if (v) return lookIn(env, "apptele", v); const t = await meta(env, "tele"), a = t ? await lookIn<Account>(env, "tele", t) : null; return a ? { id: a.id, hash: a.hash } : null; }
export const forgetTele = (env: Env) => run(env, "delete from meta where k in ('tele', 'teleview')");
async function where(env: Env): Promise<Where> { if (env.TELE) return env.TELE as Where; return { wasm: ((await import("@mtcute/wasm/mtcute-simd.wasm")) as any).default }; }
export async function phone(env: Env, _store: unknown, b: any): Promise<object> {
  const t = await import("./tele"), box = await meta(env, "tele"), a = box ? await lookIn<Account>(env, "tele", box) : null, w = await where(env);
  if (a && !(await meta(env, "apptele"))) await setMeta(env, "apptele", await lockUp(env, "apptele", { id: a.id, hash: a.hash }));
  try {
    if (b.do === "reach") return { ok: await t.reach(w) };
    if (b.do === "off") { if (a?.session && !a.code) await t.leave(a, w); await forgetTele(env); return {}; }
    if (b.do === "begin") {
      const own = b.hash ? null : await appKeys(env), id = Number(own?.id ?? b.id), hash = String(own?.hash ?? b.hash ?? "").trim().toLowerCase(), n = intl(b.phone || a?.phone); if (!Number.isInteger(id) || id < 1) throw new t.Say("The API ID is a number, such as 12345678."); if (!/^[0-9a-f]{32}$/.test(hash)) throw new t.Say("The API hash is 32 letters and numbers. Copy the whole thing."); if (!n) throw new t.Say("Type the number of the account that should ring you.");
      if (n === intl((await owner(env)).ring)) throw new t.Say("That's your own number. It has to be the other account, the one that rings you."); const next = await t.begin(id, hash, `+${n}`, w); await setMeta(env, "apptele", await lockUp(env, "apptele", { id, hash })); await put(env, next, next.code ? "code" : "ok"); return { step: next.code ? "code" : "ok" };
    }
    if (!a) throw new t.Say("Connect the Telegram account first.");
    if (b.do === "code") { const code = String(b.code ?? "").replace(/\D/g, ""), pass = String(b.password ?? ""); if (!code && !pass) throw new t.Say("Type the code Telegram sent."); const r = await t.finish(a, code, pass, w); await put(env, r.account, r.needs ?? "ok"); return { step: r.needs ?? "ok" }; }
    if (b.do === "ring") { const to = (await owner(env)).ring; if (!to) throw new t.Say("Add your own number first."); const r = await t.ringOn(a, to, String(b.say ?? "").slice(0, 400), w); await put(env, r.account, "ok"); return { how: r.how }; }
    throw new t.Say("I don't know how to do that.");
  } catch (e) { console.error("tele", b.do, String((e as any)?.text ?? (e as Error)?.message ?? e).slice(0, 160)); if (a && !a.code && t.lost(e)) await setMeta(env, "teleview", JSON.stringify({ step: "lost", phone: a.phone.slice(-4), at: Date.now() })); throw new Error(t.plainly(e)); }
}
