/** Web Push without a library: RFC 8291 encryption and a VAPID signature. */
import { all, b64u, bytes, one, run, unb64u, type Env } from "./db";
type B = BufferSource;
const cat = (...p: Uint8Array[]) => { const o = new Uint8Array(p.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of p) { o.set(x, i); i += x.length; } return o; };
async function hkdf(salt: Uint8Array, ikm: Uint8Array, info: Uint8Array, len: number) { const k = await crypto.subtle.importKey("raw", ikm as B, "HKDF", false, ["deriveBits"]); return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt: salt as B, info: info as B }, k, len * 8)); }

export async function encrypt(text: string, p256dh: string, auth: string) {
  const ua = unb64u(p256dh), pair = (await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"])) as CryptoKeyPair, mine = new Uint8Array((await crypto.subtle.exportKey("raw", pair.publicKey)) as ArrayBuffer);
  const theirs = await crypto.subtle.importKey("raw", ua as B, { name: "ECDH", namedCurve: "P-256" }, false, []), shared = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: theirs } as any, pair.privateKey, 256));
  const ikm = await hkdf(unb64u(auth), shared, cat(bytes("WebPush: info\0"), ua, mine), 32), salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey("raw", (await hkdf(salt, ikm, bytes("Content-Encoding: aes128gcm\0"), 16)) as B, "AES-GCM", false, ["encrypt"]), iv = await hkdf(salt, ikm, bytes("Content-Encoding: nonce\0"), 12);
  const body = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: iv as B }, key, cat(bytes(text), new Uint8Array([2])) as B));
  return cat(salt, new Uint8Array([0, 0, 16, 0, mine.length]), mine, body);
}
/** The key pair that identifies this app to Apple and Google. Made once, kept in the database. */
export async function vapid(env: Env): Promise<{ pub: string; jwk: JsonWebKey }> {
  const read = async () => { const v = await one<{ v: string }>(env, "select v from meta where k = 'vapid'"); return v && JSON.parse(v.v); };
  const had = await read(); if (had) return had;
  const pair = (await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"])) as CryptoKeyPair;
  const made = { pub: b64u((await crypto.subtle.exportKey("raw", pair.publicKey)) as ArrayBuffer), jwk: await crypto.subtle.exportKey("jwk", pair.privateKey) };
  await run(env, "insert or ignore into meta (k, v) values ('vapid', ?)", JSON.stringify(made)); return read();
}
export async function vapidHeader(v: { pub: string; jwk: JsonWebKey }, endpoint: string, sub = "https://fella.app") {
  const head = b64u(bytes('{"typ":"JWT","alg":"ES256"}')), claims = b64u(bytes(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 43200, sub })));
  const key = await crypto.subtle.importKey("jwk", v.jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]), sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, bytes(`${head}.${claims}`) as B);
  return `vapid t=${head}.${claims}.${b64u(sig)}, k=${v.pub}`;
}
const HOSTS = /(^|\.)(push\.apple\.com|googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com)$/;
export const pushHost = (u: string) => { try { const x = new URL(u); return x.protocol === "https:" && HOSTS.test(x.hostname); } catch { return false; } };

export type Note = { title: string; body: string; url: string; tag: string };
/** Sends to every phone and laptop that asked. Returns how many accepted it. */
export async function send(env: Env, note: Note, urgent = false): Promise<number> {
  const subs = await all(env, "select * from subs order by at desc limit 8"); if (!subs.length) return 0;
  const v = await vapid(env), badge = (await one<{ n: number }>(env, "select count(*) n from events where read = 0 and kind in ('message', 'urgent')"))?.n ?? 0, text = JSON.stringify({ ...note, badge });
  const done = await Promise.all(subs.map(async (s) => {
    try {
      const r = await fetch(s.endpoint, { method: "POST", headers: { authorization: await vapidHeader(v, s.endpoint, env.APP_URL), "content-encoding": "aes128gcm", "content-type": "application/octet-stream", ttl: "86400", urgency: urgent ? "high" : "normal" }, body: (await encrypt(text, s.p256dh, s.auth)) as BodyInit, signal: AbortSignal.timeout(10000) });
      if (r.status === 404 || r.status === 410) await run(env, "delete from subs where endpoint = ?", s.endpoint); else if (!r.ok) console.error("push refused", r.status, (await r.text()).slice(0, 200));
      return r.ok ? 1 : 0;
    } catch (e) { console.error("push failed", String(e)); return 0; }
  }));
  return done.reduce<number>((a, b) => a + b, 0);
}
