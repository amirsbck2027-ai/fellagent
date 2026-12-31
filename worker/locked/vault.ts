/** Logins for the sites. They are locked with a key made from OWNER_KEY, which is not in the database, so a copy of the database alone opens nothing. */
import { all, b64u, bytes, one, run, short, token, unb64u, type Env, type Site } from "../db";
export type Login = { id: string; site_id: string; role: string; box: string; url: string; safe: number; made: number; state: string; at: number; used_at: number };
async function key(env: Env) { const k = await crypto.subtle.importKey("raw", bytes(env.OWNER_KEY!) as BufferSource, "HKDF", false, ["deriveKey"]); return crypto.subtle.deriveKey({ name: "HKDF", hash: "SHA-256", salt: bytes("fella") as BufferSource, info: bytes("logins v1") as BufferSource }, k, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]); }
const bind = (site: string, id: string) => bytes(`${site}|${id}`) as BufferSource;
async function lock(env: Env, site: string, id: string, v: object) { const iv = crypto.getRandomValues(new Uint8Array(12)), c = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: bind(site, id) }, await key(env), bytes(JSON.stringify(v)) as BufferSource)); return `${b64u(iv)}.${b64u(c)}`; }
export async function unlock(env: Env, l: Login): Promise<{ user: string; pass: string }> { const [iv, c] = l.box.split("."); try { return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64u(iv), additionalData: bind(l.site_id, l.id) }, await key(env), unb64u(c)))); } catch { throw new Error(`I can't open the ${l.role} login any more, because OWNER_KEY changed. Type it in again.`); } }
/** The same lock for anything else that must not be readable from the database alone. */
export const lockUp = (env: Env, name: string, v: object) => lock(env, "fella", name, v);
export async function lookIn<T>(env: Env, name: string, box: string): Promise<T | null> { const [iv, c] = box.split("."); try { return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64u(iv), additionalData: bind("fella", name) }, await key(env), unb64u(c)))); } catch { return null; } }
/** Everything about a login except the password. */
export async function logins(env: Env, site: string) { return Promise.all((await all<Login>(env, "select * from logins where site_id = ? order by role", site)).map(async ({ box, ...l }) => ({ ...l, user: await unlock(env, { ...l, box }).then((x) => x.user, () => "") }))); }
export async function keep(env: Env, s: Site, b: { id?: string; role?: unknown; user?: unknown; pass?: unknown; url?: unknown; safe?: unknown }, made = 0): Promise<string> {
  const had = b.id ? await one<Login>(env, "select * from logins where id = ? and site_id = ?", b.id, s.id) : null, id = had?.id ?? token(8), role = short(b.role, 30) || had?.role; if (!role) throw new Error("Say who this login is, such as Teacher.");
  if (await one(env, "select 1 from logins where site_id = ? and lower(role) = ? and id <> ?", s.id, role.toLowerCase(), id)) throw new Error(`There's already a ${role} login for ${s.name}.`);
  const old = had && !(b.user && b.pass) ? await unlock(env, had) : { user: "", pass: "" }, user = String(b.user ?? "").trim().slice(0, 200) || old.user, pass = String(b.pass ?? "").slice(0, 300) || old.pass; if (!user || !pass) throw new Error("Both the username and the password are needed.");
  let url = had?.url ?? ""; if (b.url !== undefined) { url = ""; if (b.url) { let u: URL; try { u = new URL(String(b.url), s.url); } catch { throw new Error("That sign-in address doesn't look right."); } if (u.host !== new URL(s.url).host) throw new Error(`The sign-in page has to be on ${new URL(s.url).host}, so the password can't end up somewhere else.`); url = u.pathname + u.search; } }
  await run(env, "insert into logins (id, site_id, role, box, url, safe, made, state, at) values (?, ?, ?, ?, ?, ?, ?, 'new', ?) on conflict (id) do update set role = excluded.role, box = excluded.box, url = excluded.url, safe = excluded.safe, state = 'new'", id, s.id, role, await lock(env, s.id, id, { user, pass }), url, (b.safe ?? had?.safe) ? 1 : 0, made, Date.now());
  return id;
}
/** Long, random, and has every kind of character that sign-up forms ask for. */
export const password = () => `${token(15).replace(/[-_]/g, "x")}aA7!`;
export const dropLogin = (env: Env, site: string, id: string) => run(env, "delete from logins where id = ? and site_id = ?", id, site);
export const dropLogins = (env: Env, site: string) => env.DB.prepare("delete from logins where site_id = ?").bind(site);
export const usedLogin = (env: Env, id: string, ok: boolean) => run(env, "update logins set state = ?, used_at = ? where id = ?", ok ? "ok" : "bad", Date.now(), id);
