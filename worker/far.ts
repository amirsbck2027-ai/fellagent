/**
 * The longer browser: Kernel's free plan, US$5 of use each month with no card, which is about 83 hours of the small browser. https://www.kernel.sh/pricing
 * Fella stops himself at 75 hours, so it stays free. Sites that hold personal details never go through it.
 */
import { meta, one, run, setMeta, type Env } from "./db";
import { lockUp, lookIn } from "./locked/vault";
export const FAR_MONTH = 75 * 3600; const API = "https://api.onkernel.com/browsers";
export async function farKey(env: Env): Promise<string> { if (env.KERNEL_API_KEY) return env.KERNEL_API_KEY; const v = await meta(env, "far"); return v ? ((await lookIn<{ key: string }>(env, "far", v))?.key ?? "") : ""; }
export const farSpent = async (env: Env, month = new Date().toISOString().slice(0, 7)) => (await one<{ n: number }>(env, "select coalesce(sum(far), 0) n from usage where day like ?", `${month}%`))?.n ?? 0;
const ask = (key: string, path: string, init: RequestInit) => fetch(API + path, { ...init, headers: { authorization: `Bearer ${key}`, "content-type": "application/json" }, signal: AbortSignal.timeout(25000) });
async function make(key: string): Promise<{ id: string; ws: string }> {
  const r = await ask(key, "", { method: "POST", body: JSON.stringify({ headless: true, timeout_seconds: 120 }) }), j: any = await r.json().catch(() => ({})); if (r.ok && j.session_id && j.cdp_ws_url) return { id: j.session_id, ws: j.cdp_ws_url };
  console.error("kernel", r.status, String(j.code ?? "").slice(0, 80)); throw new Error(r.status === 401 || r.status === 403 ? "Kernel didn't accept that key. Copy it again." : r.status === 402 ? "Kernel says this month's free use is finished." : "Kernel isn't answering right now. Try again in a minute.");
}
const drop = (key: string, id: string) => ask(key, `/${encodeURIComponent(id)}`, { method: "DELETE" }).catch(() => {});
export async function farOpen(key: string): Promise<{ ws: any; close(): Promise<unknown> }> {
  const b = await make(key), close = () => drop(key, b.id); try { const up: any = await fetch(b.ws.replace(/^ws/, "http"), { headers: { Upgrade: "websocket" } }); if (!up.webSocket) throw new Error("no line"); up.webSocket.accept(); return { ws: up.webSocket, close }; } catch (e) { await close(); throw e; }
}
/** Checks a key by starting a browser and closing it again, then keeps it locked. An empty key disconnects. */
export async function farTry(env: Env, key: string) { key = key.trim(); if (!key) return void (await run(env, "delete from meta where k = 'far'")); if (!/^[\w.-]{16,400}$/.test(key)) throw new Error("That doesn't look like a Kernel key. It's one long word."); const b = await make(key); await drop(key, b.id); await setMeta(env, "far", await lockUp(env, "far", { key })); }
