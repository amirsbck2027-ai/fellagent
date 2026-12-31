/** One owner. They sign in with the owner key once, then with Face ID. */
import { b64u, bytes, DAY, hex, MIN, one, run, same, sha, short, token, unb64u, type Env } from "../db";
const COOKIE = "__Host-fella";
export const keyReady = (env: Env) => (env.OWNER_KEY ?? "").length >= 12;
export async function signedIn(req: Request, env: Env): Promise<string | null> {
  const t = req.headers.get("cookie")?.match(/(?:^|;\s*)__Host-fella=([\w-]+)/)?.[1]; if (!t) return null;
  const h = hex(await sha(t)), s = await one(env, "select seen from sessions where hash = ?", h), now = Date.now(); if (!s || now - s.seen > 90 * DAY) return null;
  if (now - s.seen > DAY) await run(env, "update sessions set seen = ? where hash = ?", now, h); return h;
}
export const device = (ua: string) => (/iPhone/.test(ua) ? "iPhone" : /iPad/.test(ua) ? "iPad" : /Android/.test(ua) ? "Android phone" : /Mac/.test(ua) ? "Mac" : /Windows/.test(ua) ? "Windows laptop" : "Browser");
export async function start(req: Request, env: Env): Promise<Response> { const t = token(32), now = Date.now(); await run(env, "insert into sessions (hash, label, at, seen) values (?, ?, ?, ?)", hex(await sha(t)), device(req.headers.get("user-agent") ?? ""), now, now); return Response.json({ ok: true }, { headers: { "set-cookie": `${COOKIE}=${t}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=7776000` } }); }
export const bye = () => Response.json({ ok: true }, { headers: { "set-cookie": `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0` } });
export const keyRight = (env: Env, k: unknown) => keyReady(env) && typeof k === "string" ? same(k.trim(), env.OWNER_KEY!.trim()) : Promise.resolve(false);

export async function challenge(env: Env) { const c = token(32); await run(env, "insert into challenges (c, exp) values (?, ?)", c, Date.now() + 5 * MIN); return c; }
/** Every challenge works once. */
async function clientData(env: Env, raw: string, type: string, origin: string) { const b = unb64u(raw), d = JSON.parse(new TextDecoder().decode(b)); if (d.type !== type || d.origin !== origin) throw new Error("wrong origin"); const r = await run(env, "delete from challenges where c = ? and exp > ?", d.challenge, Date.now()); if (!r.meta.changes) throw new Error("old challenge"); return b; }
export async function addPasskey(env: Env, req: Request, b: any) {
  await clientData(env, b.clientData, "webauthn.create", new URL(req.url).origin); if (b.alg !== -7) throw new Error("unsupported key");
  await crypto.subtle.importKey("spki", unb64u(b.key) as BufferSource, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
  await run(env, "insert or replace into passkeys (id, key, label, at) values (?, ?, ?, ?)", short(b.id, 500), b.key, device(req.headers.get("user-agent") ?? ""), Date.now());
}
/** WebAuthn signatures are DER; WebCrypto wants the two numbers side by side. */
export function raw(der: Uint8Array) { const o = new Uint8Array(64); let i = 2; for (const end of [32, 64]) { const len = der[i + 1]; let v = der.slice(i + 2, i + 2 + len); while (v.length > 32) v = v.slice(1); o.set(v, end - v.length); i += 2 + len; } return o; }
export async function checkPasskey(env: Env, req: Request, b: any): Promise<boolean> {
  const url = new URL(req.url), k = await one<{ key: string }>(env, "select key from passkeys where id = ?", String(b.id)); if (!k) return false;
  const cd = await clientData(env, b.clientData, "webauthn.get", url.origin), ad = unb64u(b.authData); if (b64u(ad.slice(0, 32)) !== b64u(await sha(bytes(url.hostname))) || (ad[32] & 5) !== 5) return false; // present and verified
  const signed = new Uint8Array(ad.length + 32); signed.set(ad); signed.set(await sha(cd), ad.length);
  const key = await crypto.subtle.importKey("spki", unb64u(k.key) as BufferSource, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]); return crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, key, raw(unb64u(b.signature)) as BufferSource, signed as BufferSource);
}
export const signOut = (env: Env, hash: string) => run(env, "delete from sessions where hash = ?", hash);
export const signOutOthers = (env: Env, hash: string) => run(env, "delete from sessions where hash <> ?", hash);
export const dropPasskey = (env: Env, id: string) => run(env, "delete from passkeys where id = ?", id);
/** Sign-ins nobody has used for three months. */
export const oldSessions = (env: Env, now: number) => env.DB.prepare("delete from sessions where seen < ?").bind(now - 90 * DAY);
