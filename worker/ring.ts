/** Connecting Fella's Telegram account, step by step, and ringing with it. Runs inside his durable object, which has the time Telegram needs. */
import { intl, meta, owner, run, setMeta, type Env } from "./db";
import { lockUp, lookIn } from "./locked/vault";
import type { Account, Where } from "./tele";
import type { Sent } from "./tele";
import { cells } from "./paynow";
export type View = { step: "code" | "password" | "ok" | "lost"; phone: string; at: number } & Partial<Sent>;
/** One sign-in by picture at a time. It lives only as long as the page that shows it keeps asking. */
let looking: { url: string; state: "wait" | "ok" | "password" | "failed"; why: string; stop: AbortController; asked: number } | null = null;
export async function teleView(env: Env): Promise<View | null> { const v = await meta(env, "teleview"); return v ? JSON.parse(v) : null; }
const put = async (env: Env, a: Account, step: View["step"], more: Partial<Sent> = {}) => { await setMeta(env, "tele", await lockUp(env, "tele", a)); await setMeta(env, "teleview", JSON.stringify({ step, phone: a.phone.slice(-4), at: Date.now(), ...more })); };
/** The two keys belong to the app, not to one account, so they are typed once and stay when an account is disconnected. */
export async function appKeys(env: Env): Promise<{ id: number; hash: string } | null> { if (env.TELEGRAM_API_ID && env.TELEGRAM_API_HASH) return { id: Number(env.TELEGRAM_API_ID), hash: env.TELEGRAM_API_HASH }; const v = await meta(env, "apptele"); if (v) return lookIn(env, "apptele", v); const t = await meta(env, "tele"), a = t ? await lookIn<Account>(env, "tele", t) : null; return a ? { id: a.id, hash: a.hash } : null; }
/** The picture as one drawn line, so it stays sharp at any size. */
function path(text: string) { const { n, on } = cells(text); let d = ""; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (on(y, x)) d += `M${x} ${y}h1v1h-1z`; return { n, d }; }
/** No letters or numbers that look alike, because it gets typed by hand. */
const ALPHA = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
/** Which account should ring, and the keys to sign it in with. */
async function wanted(env: Env, a: Account | null, b: any) {
  const { Say } = await import("./tele"), own = b.hash ? null : await appKeys(env), id = Number(own?.id ?? b.id), hash = String(own?.hash ?? b.hash ?? "").trim().toLowerCase(), n = intl(b.phone || a?.phone); if (!Number.isInteger(id) || id < 1) throw new Say("The API ID is a number, such as 12345678."); if (!/^[0-9a-f]{32}$/.test(hash)) throw new Say("The API hash is 32 letters and numbers. Copy the whole thing."); if (!n) throw new Say("Type the number of the account that should ring you.");
  if (n === intl((await owner(env)).ring)) throw new Say("That's your own number. It has to be the other account, the one that rings you."); return { id, hash, n };
}
/** Only the account the owner named may stay signed in, whoever scanned. Any other is signed out at once. */
async function mine(env: Env, t: typeof import("./tele"), w: Where, a: Account, want: string) {
  const got = intl(a.phone); if (got && got === intl((await owner(env)).ring)) { await t.leave(a, w); throw new t.Say("That was your own account. In Telegram, switch to the other account, the one that rings you, and scan again."); }
  if (want && got !== intl(want)) { await t.leave(a, w); throw new t.Say(`That was a different account. In Telegram, switch to the one ending ${want.slice(-4)} and scan again.`); }
}
export const forgetTele = (env: Env) => run(env, "delete from meta where k in ('tele', 'teleview', 'scanlink', 'telecalls')");
async function where(env: Env): Promise<Where> { if (env.TELE) return env.TELE as Where; return { wasm: ((await import("@mtcute/wasm/mtcute-simd.wasm")) as any).default }; }
export async function phone(env: Env, _store: unknown, b: any): Promise<object> {
  const t = await import("./tele"), box = await meta(env, "tele"), a = box ? await lookIn<Account>(env, "tele", box) : null, w = await where(env);
  if (a && !(await meta(env, "apptele"))) await setMeta(env, "apptele", await lockUp(env, "apptele", { id: a.id, hash: a.hash }));
  try {
    if (b.do === "reach") return { ok: await t.reach(w) };
    if (b.do === "off") { if (a?.session && !a.code) await t.leave(a, w); await forgetTele(env); return {}; }
    if (b.do === "unscan") { looking?.stop.abort(); looking = null; return {}; }
    if (b.do === "link") {
      const { id, hash, n } = await wanted(env, a, b); await setMeta(env, "apptele", await lockUp(env, "apptele", { id, hash })); const v = await teleView(env); if (!a || v?.step !== "code" || a.phone !== `+${n}`) await put(env, { id, hash, phone: `+${n}`, session: "" }, "code");
      let [code, until] = (await meta(env, "scanlink")).split("|"); if (!code || Number(until) < Date.now() + 5 * 60000) { code = [...crypto.getRandomValues(new Uint8Array(6))].map((x) => ALPHA[x % 32]).join(""); until = String(Date.now() + 20 * 60000); await setMeta(env, "scanlink", `${code}|${until}`); } return { code, until: Number(until) };
    }
    if (b.do === "scan") {
      const v = await teleView(env), want = a && (v?.step === "code" || v?.step === "password") ? a.phone : ""; if (b.code !== undefined) { const [code, until] = (await meta(env, "scanlink")).split("|"); if (!code || Number(until) < Date.now() || String(b.code).toUpperCase() !== code) return { scan: "gone" }; if (v?.step === "ok") return { scan: "ok" }; if (v?.step === "password") return { scan: "password" }; if (!want) return { scan: "gone" }; }
      if (b.start && !(looking?.state === "wait" && !looking.stop.signal.aborted)) {
        const k = b.hash ? { id: Number(b.id), hash: String(b.hash).trim().toLowerCase() } : await appKeys(env); if (!k || !Number.isInteger(k.id) || k.id < 1 || !/^[0-9a-f]{32}$/.test(k.hash)) throw new t.Say("I need the two Telegram app keys first."); const l = (looking = { url: "", state: "wait" as const, why: "", stop: new AbortController(), asked: Date.now() } as NonNullable<typeof looking>);
        const idle = setInterval(() => { if (Date.now() - l.asked > 25000) l.stop.abort(); }, 5000);
        void t.scan(k.id, k.hash, w, (u) => { l.url = u; }, l.stop.signal).then(async (r) => {
          if (l !== looking) return; if (!r.needs) await mine(env, t, w, r.account, want);
          await setMeta(env, "apptele", await lockUp(env, "apptele", k)); await put(env, { ...r.account, phone: r.account.phone || want }, r.needs ?? "ok"); l.state = r.needs ?? "ok";
        }).catch((e) => { if (!l.stop.signal.aborted) console.error("tele scan", String(e?.text ?? e?.message ?? e).slice(0, 160)); l.state = "failed"; l.why = l.stop.signal.aborted ? "" : t.plainly(e); }).finally(() => clearInterval(idle));
      }
      if (!looking) return { scan: "failed", why: "" }; looking.asked = Date.now(); for (let i = 0; i < 80 && looking && !looking.url && looking.state === "wait"; i++) await new Promise((r) => setTimeout(r, 200));
      const l = looking; if (!l) return { scan: "failed", why: "" }; return { scan: l.state, why: l.why, end: want.slice(-4), qr: l.url && l.state === "wait" ? path(l.url) : null };
    }
    if (b.do === "begin") {
      if (!b.phone && !b.hash && a?.code) { const v = await teleView(env); if (v?.next && v.next !== "none") try { const r = await t.again(a, w); await put(env, r.account, "code", r.sent); return { step: "code", ...r.sent }; } catch (e) { if (/FLOOD/.test(String((e as any)?.text ?? e))) throw e; } }
      const { id, hash, n } = await wanted(env, a, b); const { account: next, sent } = await t.begin(id, hash, `+${n}`, w); await setMeta(env, "apptele", await lockUp(env, "apptele", { id, hash })); await put(env, next, next.code ? "code" : "ok", sent); return { step: next.code ? "code" : "ok", ...sent };
    }
    if (!a) throw new t.Say("Connect the Telegram account first.");
    if (b.do === "code") { const code = String(b.code ?? "").replace(/\D/g, ""), pass = String(b.password ?? ""); if (!code && !pass) throw new t.Say("Type the code Telegram sent."); if (!pass && !a.code) throw new t.Say("Ask Telegram for a code first."); const r = await t.finish(a, code, pass, w); if (!r.needs) try { await mine(env, t, w, r.account, a.phone); } catch (e) { await put(env, { ...a, session: "", code: undefined }, "code"); throw e; } await put(env, r.account, r.needs ?? "ok"); return { step: r.needs ?? "ok" }; }
    if (b.do === "count") return { text: await t.countCalls(a, w) };
    if (b.do === "heard") {
      const to = (await owner(env)).ring; if (!to || a.code) return { rang: false }; const had = await meta(env, "telecalls"), since = had ? JSON.parse(had) : null, r = await t.rangMe(a, to, since, `I saw your call. I can't talk inside Telegram, so tap here and we talk: ${env.APP_URL ?? ""}/talk`, w);
      if (JSON.stringify(r.since) !== had) await setMeta(env, "telecalls", JSON.stringify(r.since)); if (r.account.to?.n !== a.to?.n) await setMeta(env, "tele", await lockUp(env, "tele", r.account)); return { rang: r.rang };
    }
    if (b.do === "ring") { const to = (await owner(env)).ring; if (!to) throw new t.Say("Add your own number first."); const r = await t.ringOn(a, to, String(b.say ?? "").slice(0, 400), w).catch(async (e) => { await setMeta(env, "lastring", String(e?.text ?? e?.message ?? e).slice(0, 120)); throw e; }); await setMeta(env, "lastring", r.how); await put(env, r.account, "ok"); return { how: r.how }; }
    throw new t.Say("I don't know how to do that.");
  } catch (e) { console.error("tele", b.do, String((e as any)?.text ?? (e as Error)?.message ?? e).slice(0, 160)); if (a && !a.code && t.lost(e)) await setMeta(env, "teleview", JSON.stringify({ step: "lost", phone: a.phone.slice(-4), at: Date.now() })); throw new Error(t.plainly(e)); }
}
