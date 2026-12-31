/** The real worker on a real SQLite database, with a pretend internet around it. */
import { DatabaseSync } from "node:sqlite";
import worker from "../worker/index";
import { hmac, type Env } from "../worker/db";
import { minute } from "../worker/watch";
export const APP = "https://fella.test", KEY = "correct horse battery";
function d1() {
  const db = new DatabaseSync(":memory:"), prep = (sql: string, a: any[] = []): any => {
    const go = (f: "all" | "get" | "run") => { const st = db.prepare(sql), named = /\?\d/.test(sql); return named ? (st as any)[f](Object.fromEntries(a.map((v, i) => [`?${i + 1}`, v]).filter(([k]) => new RegExp(`\\${k}(?!\\d)`).test(sql)))) : (st as any)[f](...a); };
    return { bind: (...b: any[]) => prep(sql, b), all: async () => ({ results: go("all").map((x: any) => ({ ...x })) }), first: async (c?: string) => { const r = go("get"); return r ? (c ? r[c] : { ...r }) : null; }, run: async () => { if (/returning/i.test(sql)) { go("get"); return { meta: {} }; } const r = go("run"); return { meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } }; } };
  };
  let line: Promise<any> = Promise.resolve(); return { db, prepare: (s: string) => prep(s), batch: (l: any[]) => (line = line.catch(() => 0).then(async () => { db.exec("begin"); try { const o = []; for (const x of l) o.push(await x.run()); db.exec("commit"); return o; } catch (e) { db.exec("rollback"); throw e; } })) };
}
export async function world(extra: Partial<Env> = {}) {
  const db = d1(), env = { DB: db, ASSETS: { fetch: async () => new Response("app") }, OWNER_KEY: KEY, APP_URL: APP, ...extra } as Env, net = new Map<string, (r: Request) => Response | Promise<Response>>(), calls: { url: string; body: any; headers: Headers }[] = [];
  globalThis.fetch = (async (u: any, i: any) => { const r = new Request(u, i), key = [...net.keys()].find((k) => r.url.startsWith(k)), copy = r.clone(); calls.push({ url: r.url, body: r.method === "GET" ? null : new Uint8Array(await copy.arrayBuffer()), headers: r.headers }); if (!key) throw new TypeError("unreachable"); return net.get(key)!(r); }) as any;
  let cookie = ""; const wait: Promise<unknown>[] = [], idle = async () => { while (wait.length) await wait.shift(); };
  const raw = async (path: string, init: RequestInit = {}) => { const r = await worker.fetch(new Request(APP + path, init), env, { waitUntil: (p) => { wait.push(p); } }); await idle(); return r; };
  const api = async (path: string, body?: unknown) => { const r = await raw(`/api/${path}`, body === undefined ? { headers: { cookie } } : { method: "POST", headers: { cookie, origin: APP, "content-type": "application/json" }, body: JSON.stringify(body) }), c = r.headers.get("set-cookie"); if (c) cookie = c.split(";")[0]; return { status: r.status, ...((await r.json()) as any) }; };
  const signal = async (site: any, body: any, o: { secret?: string; time?: number } = {}) => { const t = String(o.time ?? Math.floor(Date.now() / 1000)), b = JSON.stringify(body); return raw(`/api/in/${site.id}`, { method: "POST", headers: { "x-fella-time": t, "x-fella-sign": await hmac(o.secret ?? site.secret, `${t}.${b}`) }, body: b }); };
  return { env, db: db.db, net, calls, api, raw, me: () => cookie, signal, /** A test that jumps ahead in time isn't an outage of the timer, unless it says so. */ tick: (now?: number, gap = false) => { if (!gap) db.db.prepare("update meta set v = ? where k = 'beat'").run(String((now ?? Date.now()) - 60000)); return minute(env, now); }, row: (sql: string, ...a: any[]) => db.db.prepare(sql).get(...a) as any, rows: (sql: string, ...a: any[]) => db.db.prepare(sql).all(...a) as any[], signIn: () => api("login", { key: KEY }), add: async (o: any) => { const r = await api("site", o); return db.db.prepare("select * from sites where id = ?").get(r.id) as any; }, setCookie: (c: string) => { cookie = c; } };
}
/** A phone that can read what it is sent. */
export async function phone() {
  const enc = new TextEncoder(), b64 = (b: ArrayBuffer | Uint8Array) => Buffer.from(b as any).toString("base64url"), pair = (await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"])) as CryptoKeyPair, pub = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey) as ArrayBuffer), auth = crypto.getRandomValues(new Uint8Array(16));
  const hkdf = async (salt: any, ikm: any, info: any, n: number) => new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]), n * 8));
  return { sub: { endpoint: "https://web.push.apple.com/abc", keys: { p256dh: b64(pub), auth: b64(auth) }, label: "iPhone" }, read: async (m: Uint8Array) => { const salt = m.slice(0, 16), len = m[20], from = m.slice(21, 21 + len), body = m.slice(21 + len), k = await crypto.subtle.importKey("raw", from, { name: "ECDH", namedCurve: "P-256" }, false, []), sh = await crypto.subtle.deriveBits({ name: "ECDH", public: k } as any, pair.privateKey, 256), ikm = await hkdf(auth, sh, Buffer.concat([enc.encode("WebPush: info\0"), pub, from]), 32), key = await crypto.subtle.importKey("raw", await hkdf(salt, ikm, enc.encode("Content-Encoding: aes128gcm\0"), 16), "AES-GCM", false, ["decrypt"]), out = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: await hkdf(salt, ikm, enc.encode("Content-Encoding: nonce\0"), 12) }, key, body)); return JSON.parse(new TextDecoder().decode(out.slice(0, out.lastIndexOf(2)))); } };
}
