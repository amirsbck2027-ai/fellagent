/** Looking after a finished website: its menu and photos, what really protects it, a copy to keep, handing it over, and deleting it properly. */
import { callHim } from "./clients";
import { agent, all, DAY, HOUR, one, owner, run, settings, short, tell, token, type Env, type Site } from "./db";
import { keepCode } from "./build";
import { keepIt, refresh, saveVersion, text, version, type Ref, type Refs, type Version } from "./drafts";
import { REGIONS, type Content, type File1, type Item } from "./draw";
import { cleanJpeg } from "./links";
import { dropLogins } from "./locked/vault";
import { door, goLive, holdsFella, locks, removeHost, safe, upOf } from "./live";
import { csv, zip } from "./make";
import { make, touch, type Make } from "./maker";
import { send } from "./push";

const bad = (error: string, status = 400) => Response.json({ error }, { status, headers: { "cache-control": "no-store" } }), ok = (x: object = {}) => Response.json({ ok: true, ...x }, { headers: { "cache-control": "no-store" } });
const KEEP = 30 * DAY, plain = (v: unknown, n: number) => short(String(v ?? "").replace(/https?:\S+|[<>]/g, "").replace(/\s+/g, " "), n), money = (s: string) => plain(s, 24);
/** A change that is on its way up. Until it is there, this is what the lists show. */
const coming = (m: Make) => { const u = upOf(m); return m.live > 0 && (u.state === "going" || (u.state === "checking" && !u.steps.made)) ? u.n : 0; };
const up1 = (m: Make) => m.live > 0 && upOf(m).state !== "off", base = (m: Make) => (up1(m) ? m.live : m.version);
const contentOf = async (env: Env, v: Version | null): Promise<Content | null> => { if (!v) return null; const t = await text(env, (JSON.parse(v.files) as Refs)["content.json"]); try { return t ? JSON.parse(t) : null; } catch { return null; } };
const shown = (v: Version | null) => [...new Set(Object.values(v ? (JSON.parse(v.files) as Refs) : {}).flatMap((r) => (r.pic ? [r.pic.replace(/-[bms]$/, "")] : [])))];

export async function careView(env: Env, id: string) {
  const m = await make(env, id); if (!m) return null; const wait = coming(m), v = await version(env, id, wait || base(m)), c = await contentOf(env, v), site = m.site_id ? await one<Site>(env, "select id, name, state, last_at, pic, full from sites where id = ?", m.site_id) : null, d = await one(env, "select token, at, used_at from doors where make_id = ?", id);
  return { name: m.name, address: m.address, host: m.host, repo: m.repo, live: m.live, now: m.version, from: wait || base(m), busy: wait > 0, state: upOf(m).state, up: up1(m), gone: m.gone_at, ends: m.gone_at ? m.gone_at + KEEP : 0, title: v?.title ?? "", list: c && { items: c.items, hours: c.hours, where: c.where, buy: c.buy }, on: shown(v), pics: await all(env, "select * from make_pics where make_id = ? order by at", id), site, waiting: site ? (await one<{ n: number }>(env, "select count(*) n from events where site_id = ? and kind = 'message' and read = 0", site.id))!.n : 0, versions: (await one<{ n: number }>(env, "select count(*) n from versions where make_id = ? and state = 'kept'", id))!.n, door: d && { url: `${(env.APP_URL ?? "").replace(/\/$/, "")}/m/${d.token}`, at: d.at, used: d.used_at } };
}

/* Menu, prices, hours */
const same = (a: Item, b: Item) => a.name === b.name && a.price === b.price && a.note === b.note && !a.out === !b.out;
/** What changed, in a few words. */
export function differs(a: Pick<Content, "items" | "hours" | "where" | "buy">, b: Pick<Content, "items" | "hours" | "where" | "buy">): string[] {
  const o: string[] = [], old = new Map(a.items.map((x) => [x.name, x])), now = new Set(b.items.map((x) => x.name)); for (const x of b.items) { const y = old.get(x.name); if (!y) o.push(`${x.name} is new`); else if (!same(x, y)) { if (!x.out !== !y.out) o.push(x.out ? `${x.name} is sold out` : `${x.name} is back`); if (x.price !== y.price) o.push(x.price ? `${x.name} is ${x.price}` : `${x.name} has no price`); if (x.note !== y.note) o.push(`${x.name} has a new note`); } } for (const x of a.items) if (!now.has(x.name)) o.push(`${x.name} is off the menu`);
  if (!o.length && a.items.map((x) => x.name).join("\n") !== b.items.map((x) => x.name).join("\n")) o.push("the menu is in a new order"); if (a.hours !== b.hours) o.push("the hours changed"); if (a.where !== b.where) o.push("the address changed"); if (a.buy !== b.buy) o.push("how people buy changed"); return o;
}
const brief = (l: string[]) => { const t = l.slice(0, 2).join(", ") + (l.length > 2 ? ` and ${l.length - 2} more` : ""); return t[0].toUpperCase() + t.slice(1); };
/** One yes puts one change on the site. The draft gets the same change, so a later version doesn't bring the old price back. */
async function putOn(env: Env, m: Make, by: string, from: number, n: number, redo: (from: number) => Promise<number>) {
  if (up1(m)) { await run(env, "update versions set approved_at = ? where make_id = ? and n = ?", Date.now(), m.id, n); try { await goLive(env, m, { yes: true, n }, by, true); } catch (e) { await run(env, "update versions set state = 'old', approved_at = 0 where make_id = ? and n = ?", m.id, n); throw e; } }
  await keepIt(env, m, m.version === from ? n : await redo(m.version).catch(() => n)); if (m.repo) await keepCode(env, (await make(env, m.id))!).catch((e) => console.error("repo", String(e))); return { n };
}
function open(m: Make, b: any) { if (b.yes !== true) throw new Error("That needs your yes."); if (m.gone_at) throw new Error("It's deleted. Bring it back first."); if (coming(m)) throw new Error("The last change is still on its way. Try again in a minute."); if (+b.from !== base(m)) throw new Error("It changed since you opened it. Go back and look again."); }
export async function setList(env: Env, m: Make, b: any, by = "you"): Promise<{ n: number; say: string }> {
  open(m, b); const from = base(m), v = await version(env, m.id, from), c = await contentOf(env, v); if (!v || !c) throw new Error("This site has no list I can change. Tell me what to change instead.");
  const d = { items: c.items, hours: c.hours, where: c.where, buy: c.buy }, names = new Set<string>(); if (Array.isArray(b.items)) d.items = b.items.slice(0, 60).map((x: any) => ({ name: plain(x?.name, 60), price: money(x?.price), note: plain(x?.note, 90), ...(x?.out === true ? { out: true } : {}) })).filter((x: Item) => x.name && !names.has(x.name) && names.add(x.name)); if (typeof b.hours === "string") d.hours = plain(b.hours, 160); if (by === "you") { if (typeof b.where === "string") d.where = plain(b.where, 160); if (typeof b.buy === "string") d.buy = plain(b.buy, 160); }
  if (c.items.length && !d.items.length) throw new Error("Leave at least one thing on the menu."); const l = differs(c, d); if (!l.length) throw new Error("It says that already.");
  const refs: Refs = JSON.parse(v.files), pages = (await Promise.all(Object.entries(refs).filter(([, r]) => r.type === "text/html").map(([, r]) => text(env, r)))).join(""), can = (k: (typeof REGIONS)[number]) => pages.includes(`<!--${k}-->`); if ((d.items !== c.items && !d.items.every((x, i) => c.items[i] && same(x, c.items[i])) && !can("items")) || (d.hours !== c.hours && !can("hours")) || (d.where !== c.where && !can("where")) || (d.buy !== c.buy && !can("buy"))) throw new Error(by === "you" ? "That isn't on the page yet. Tell me where to put it instead." : "That isn't on the page yet. Ask for it with a message instead.");
  const say = brief(l), go = (at: number) => refresh(env, m, at, d, say, by === "you" ? "you" : "client", "kept"); return { ...(await putOn(env, m, by, from, await go(from), go)), say };
}

/* Photos */
/** Puts one photo in another's place, under a new name, so nobody sees the old one from their phone's memory. */
export async function swap(env: Env, m: Make, b: any) {
  open(m, b); const from = base(m), old = String(b.old), p = await one(env, "select * from make_pics where id = ? and make_id = ? and state = 'clean'", String(b.id), m.id); if (!p || p.id === old) throw new Error("Pick another photo."); if (p.person > 0 && b.asked !== true) throw new Error("Someone is in that photo. Ask them first."); if (up1(m) && !p.allowed) throw new Error("Nobody has said yes to that photo yet.");
  const go = async (at: number) => { const v = await version(env, m.id, at); if (!v || !shown(v).includes(old)) throw new Error("That photo isn't on the site any more."); const refs: Refs = JSON.parse(v.files), files: Record<string, File1 | Ref> = {}, names: [string, string][] = []; for (const [k, r] of Object.entries(refs)) { if (r.pic?.replace(/-[bms]$/, "") !== old) { files[k] = r; continue; } const nk = k.includes(old) ? k.replace(old, p.id) : k.replace(/(\.\w+)$/, `-${p.id.slice(0, 6)}$1`); names.push([k, nk]); files[nk] = { ...r, pic: `${p.id}${r.pic.slice(-2)}` }; }
    const s = Math.min(1, 1600 / Math.max(p.w, p.h)), w = Math.round(p.w * s), h = Math.round(p.h * s); for (const [k, r] of Object.entries(refs)) if (r.id && /^text\/(html|css|javascript)$/.test(r.type)) { const was = await text(env, r); let t = r.type === "text/html" ? was.replace(/<img\b[^>]*>/g, (x) => (names.some(([a]) => x.includes(a)) ? x.replace(/\swidth="\d+"/, ` width="${w}"`).replace(/\sheight="\d+"/, ` height="${h}"`) : x)) : was; for (const [a, z] of names) t = t.split(a).join(z); if (t !== was) files[k] = { text: t, type: r.type }; }
    const c = await contentOf(env, v); if (c) files["content.json"] = { text: JSON.stringify({ ...c, photos: c.photos.map((x) => (x.id === old ? { id: p.id, w: p.w, h: p.h, tint: p.tint } : x)) }, null, 1), type: "application/json" }; return saveVersion(env, m.id, "Another photo", files, { look: v.look ? JSON.parse(v.look) : null, by: "you", state: "kept" }); };
  const r = await putOn(env, m, "you", from, await go(from), go); await run(env, "update make_pics set used = case when id = ? then 1 when id = ? then 0 else used end where make_id = ?", p.id, old, m.id); return r;
}

/* What protects it. Every line is looked up, and nothing is claimed that can't be. */
export async function locksView(env: Env, id: string) {
  const m = await make(env, id); if (!m) return null; const v = await version(env, id, base(m)), l: { on: string; t: string; s: string; ok: boolean | null; k: string }[] = [], put = (on: string, k: string, t: string, ok: boolean | null, yes: string, no: string) => l.push({ on, k, t, ok, s: ok ? yes : no }); if (!v) return { list: l, up: false };
  const s = await safe(env, m, v); put("The site", "lock", "Nothing secret in the code", s.ok, s.s, s.s); if (up1(m)) {
    const r = await fetch(`${m.address}/`, { headers: { "user-agent": "Fella/1.0 (uptime check)" }, redirect: "manual", signal: AbortSignal.timeout(12000) }).catch(() => null), h = (k: string) => r?.headers.get(k) ?? "", csp = h("content-security-policy"), html = r?.ok ? await r.text().catch(() => "") : ""; if (!r?.ok) put("The site", "globe", "I couldn't open it just now", false, "", "So I can't say if the rest is on");
    else { const src = /script-src ([^;]*)/.exec(csp)?.[1] ?? ""; put("The site", "shield", "Only runs its own scripts", src.trim() === "'self'", "Anything slipped in is blocked", "The site isn't sending that rule"); put("The site", "frame", "Can't be shown inside another page", /frame-ancestors 'none'/.test(csp) || /deny/i.test(h("x-frame-options")), "So nobody can put a fake one around it", "The site isn't sending that rule"); put("The site", "https", "Private on the way", /max-age=\d{5}/.test(h("strict-transport-security")), "Phones only open it over a locked connection", "The site isn't sending that rule"); put("The site", "ban", "Camera, microphone and place are off", /camera=\(\)/.test(h("permissions-policy")), "The site can't ask for them", "The site isn't sending that rule");
      put("People", "cookie", "No cookies", !h("set-cookie"), "Visitors are only counted", "The site set one"); const form = /<form\b[^>]*data-fella="message"[\s\S]*?<\/form>/.exec(html)?.[0]; if (form) { const asks = [...form.matchAll(/name="(\w+)"/g)].map((x) => x[1]).filter((x) => x !== "website" && x !== "message"); put("People", "inbox", `The form asks for ${asks.length === 2 ? "two things" : `${asks.length} things`}`, asks.length <= 2, "A name and a way to reply. Wiped after 90 days", asks.join(", ")); put("People", "robot", "Robot check on the form", null, "", "Not connected yet. A hidden trap and a limit guard it for now"); } }
  }
  const on = shown(v), ok1 = new Set((await all<{ id: string }>(env, "select id from make_pics where make_id = ? and allowed = 1", id)).map((x) => x.id)); if (on.length) put("People", "image", "Every photo has a yes", on.every((x) => ok1.has(x)), `${on.length === 1 ? "The one photo" : `All ${on.length}`} on the site`, `${on.filter((x) => !ok1.has(x)).length} without one`);
  if (m.host === "cloudflare") { const f = await holdsFella(env); put("You", "key", "Its key opens client sites only", f === null ? null : !f, "It lives in an account of its own", f === null ? "I couldn't look just now" : "That key's account holds me too. A separate one is safer"); } put("You", "history", "You can go back", true, `${(await one<{ n: number }>(env, "select count(*) n from versions where make_id = ? and state = 'kept'", id))!.n} versions kept`, ""); return { list: l, up: up1(m) };
}

/* A copy, handing it over, and deleting */
const README = (m: Make, sent: number) => `${m.name}\n\nThis folder is the whole website. Open site/index.html to see it.\n\nTo put it on another account\n1. Make a free Cloudflare account in the business's own name.\n2. Go to Workers & Pages, create, and upload the "site" folder as static files.\n3. If they own a web address, connect it there under Domains.\n\nGood to know\n- The message form was connected to the studio that made this site. It stops when the site is handed over, and needs a new place to send to.\n- _headers holds the site's safety rules. Keep it next to index.html.\n${sent ? "- messages.csv holds what visitors sent, with their names and numbers. Keep it private, and delete it when you don't need it.\n" : ""}`;
/** Everything in one file: the site, its photos, its words, and what visitors sent. It is kept for a day. */
export async function copy(env: Env, m: Make): Promise<{ id: string }> {
  const v = await version(env, m.id, base(m)); if (!v) throw new Error("There's nothing to save yet."); const enc = new TextEncoder(), out: { name: string; data: Uint8Array }[] = []; for (const [k, r] of Object.entries(JSON.parse(v.files) as Refs)) { const x = r.face ? await env.ASSETS.fetch(new Request(`https://assets/type/${r.face}`)) : await agent(env, `/file/${r.pic ?? r.id}`); if (!x.ok) throw new Error(`I couldn't open ${k}, so I made no copy.`); out.push({ name: k === "content.json" ? k : `site/${k}`, data: new Uint8Array(await x.arrayBuffer()) }); }
  const rules = Object.entries(locks(env, `${v.n}`)).filter(([k]) => k !== "X-Site-Version").map(([k, x]) => `  ${k}: ${x.replace(/connect-src [^;]*/, "connect-src 'self'")}`).join("\n"); out.push({ name: "site/_headers", data: enc.encode(`/*\n${rules}\n`) }); const sent = m.site_id ? await all(env, "select at, who, contact, body from events where site_id = ? and kind = 'message' order by at", m.site_id) : [];
  if (sent.length) out.push({ name: "messages.csv", data: enc.encode(csv([["When", "Name", "Contact", "Message"], ...sent.map((e) => [new Date(e.at).toISOString(), e.who, e.contact, e.body])])) }); out.push({ name: "README.txt", data: enc.encode(README(m, sent.length)) }); const d = zip(out), id = `z${token(12).replace(/[-_]/g, "x")}`, name = `${m.name.replace(/[^\p{L}\p{N} ]+/gu, "").trim() || "Website"}.zip`;
  await run(env, "insert into files (id, name, type, size, by, at) values (?, ?, 'application/zip', 0, 'copy', ?)", id, name, Date.now()); const r = await agent(env, `/file/${id}`, { method: "POST", body: d as BodyInit }); if (!r.ok) { await run(env, "delete from files where id = ?", id); throw new Error(((await r.json()) as any).error); } return { id };
}
/** Closes it at once and ends every link to it. If the host can't be reached, nothing is deleted. */
export async function remove(env: Env, m: Make, b: any) {
  if (b.yes !== true) throw new Error("That needs your yes."); if (m.gone_at) return {}; const u = upOf(m); if (u.state === "going" && Date.now() - u.at < 4 * 60000) throw new Error("It's on its way up. Try again in a minute."); if (u.claimed && u.state !== "off") try { await door(env, m, false); } catch (e) { if (!/not exist|not found|can't find/i.test((e as Error).message)) throw new Error(`I couldn't close it, so nothing is deleted. ${(e as Error).message}`); if (m.site_id) await run(env, "update sites set off = 1 where id = ?", m.site_id); }
  await touch(env, m.id, { gone_at: Date.now() }); await run(env, "update shares set off = 1 where make_id = ?", m.id); await run(env, "delete from peeks where make_id = ?", m.id); await run(env, "delete from doors where make_id = ?", m.id); await run(env, "update sources set state = 'no' where make_id = ? and state in ('wait', 'reading')", m.id); return { ends: Date.now() + KEEP };
}
export async function restore(env: Env, m: Make) { if (!m.gone_at || m.gone_at < Date.now() - KEEP) throw new Error("It's too late for that one."); await touch(env, m.id, { gone_at: 0 }); return {}; }
/** Wipes one website's files and database rows. Used both by the 30-day timer and by deleting a draft straight away. */
async function wipeOne(env: Env, m: Make, burn: (ids: string[]) => Promise<void>) {
  const ids = new Set<string>(), s = m.site_id;
  for (const v of await all<{ files: string }>(env, "select files from versions where make_id = ?", m.id)) for (const r of Object.values(JSON.parse(v.files) as Refs)) if (r.id) ids.add(r.id);
  for (const p of await all<{ id: string; state: string }>(env, "select id, state from make_pics where make_id = ?", m.id)) for (const x of p.state === "raw" ? [""] : ["-b", "-m", "-s"]) ids.add(p.id + x);
  for (const x of await all<{ ref: string }>(env, "select ref from sources where make_id = ? and kind in ('photo', 'file')", m.id)) for (const i of x.ref.split(",")) ids.add(i);
  if (s) { for (const x of await all<{ a: string; b: string }>(env, "select pic a, was b from looks where site_id = ?1 union select pic, full from sites where id = ?1 union select pic, photo from requests where site_id = ?1 union select pic, good from issues where site_id = ?1", s)) for (const p of [x.a, x.b]) if (p) for (const k of ["-p", "-l", "-s", "-f"]) ids.add(p.replace(/-[plsf]$/, k)); }
  await burn([...ids].filter(Boolean));
  await env.DB.batch([
    ...["versions", "sources", "make_pics", "builds", "shares", "peeks", "said", "doors"].map((t) => env.DB.prepare(`delete from ${t} where make_id = ?`).bind(m.id)),
    env.DB.prepare("update shops set make_id = '', v = 0 where make_id = ?").bind(m.id),
    env.DB.prepare("update apps set make_id = '' where make_id = ?").bind(m.id),
    ...(s ? [
      env.DB.prepare("delete from calls where issue_id in (select id from issues where site_id = ?)").bind(s),
      ...["checks", "days", "events", "issues", "looks", "shots", "seen", "visits", "requests", "forms", "ways", "fixes", "ideas"].map((t) => env.DB.prepare(`delete from ${t} where site_id = ?`).bind(s)),
      dropLogins(env, s),
      env.DB.prepare("update apps set site_id = '' where site_id = ?").bind(s),
      env.DB.prepare("delete from meta where k like ?").bind(`golive:${s}:%`),
      env.DB.prepare("delete from sites where id = ?").bind(s),
    ] : []),
    env.DB.prepare("delete from makes where id = ?").bind(m.id),
  ]);
}
/** Deletes a draft or an already-binned site straight away, without waiting 30 days. */
export async function purge(env: Env, m: Make, b: any, burn: (ids: string[]) => Promise<void>) {
  if (b.yes !== true) throw new Error("That needs your yes.");
  const u = upOf(m);
  if (u.state === "going" && Date.now() - u.at < 4 * 60000) throw new Error("It's on its way up. Try again in a minute.");
  if (u.claimed) try { await removeHost(env, m); } catch (e) { if (!/not exist|not found|can't find/i.test((e as Error).message)) throw new Error(`I couldn't remove it from its host, so nothing is deleted. ${(e as Error).message}`); }
  await wipeOne(env, m, burn);
  return {};
}
/** Thirty days later everything goes: the closed address, files, photos, facts, messages and links. */
export async function wipe(env: Env, now: number, burn: (ids: string[]) => Promise<void>) {
  await burn((await all<{ id: string }>(env, "select id from files where by = 'copy' and at < ?", now - DAY)).map((x) => x.id));
  for (const m of await all<Make>(env, "select * from makes where gone_at > 0 and gone_at < ? order by gone_at limit 3", now - KEEP)) {
    try { await removeHost(env, m); } catch (e) { console.error("wipe", String(e)); if (m.gone_at > now - KEEP - 7 * DAY) continue; await send(env, { title: `Delete ${m.name} at ${m.host === "vercel" ? "Vercel" : "Cloudflare"}`, body: `I wiped my copy, but I can't reach ${upOf(m).script} there. It's closed.`, url: "/sites", tag: `wipe:${m.id}` }).catch(() => 0); }
    await wipeOne(env, m, burn);
  }
}

/* The business's own link. It opens the menu, the prices, the hours and a place for photos, and nothing else. */
export async function setDoor(env: Env, m: Make, b: any) { if (b.off) { await run(env, "delete from doors where make_id = ?", m.id); return {}; } if (b.yes !== true) throw new Error("That needs your yes."); if (!up1(m) || m.gone_at) throw new Error("Put it live first."); await run(env, "insert or replace into doors (make_id, token, at) values (?, ?, ?)", m.id, token(24), Date.now()); return {}; }
const photo = async (env: Env, m: Make, b: any) => {
  if (b.agree !== true) throw new Error("Tick the box first, please."); if ((await one<{ n: number }>(env, "select count(*) n from make_pics where make_id = ? and came = 'Their own link' and at > ?", m.id, Date.now() - DAY))!.n >= 10) throw new Error("That's plenty for one day. Send the rest tomorrow."); const d = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(String(b.photo)); let x = null; try { x = d && cleanJpeg(Uint8Array.from(atob(d[1]), (c) => c.charCodeAt(0))); } catch {} if (!x || Math.max(x.w, x.h) > 2000) throw new Error("I couldn't read that photo. Try another one.");
  const id = token(12).replace(/[-_]/g, "x"), now = Date.now(); await run(env, "insert into files (id, name, type, size, by, at) values (?, 'photo.jpg', 'image/jpeg', 0, 'raw', ?)", id, now); const r = await agent(env, `/file/${id}`, { method: "POST", body: x.d as BodyInit }); if (!r.ok) { await run(env, "delete from files where id = ?", id); throw new Error("There's no room for it just now."); } await run(env, "insert into make_pics (id, make_id, came, allowed, allowed_by, allowed_at, at) values (?, ?, 'Their own link', 1, 'The business, on their own link', ?, ?)", id, m.id, now, now);
  await run(env, "insert into said (make_id, say, part, at) values (?, 'They sent a photo', 'photos', ?)", m.id, now); await send(env, { title: `${m.name} sent a photo`, body: "Tap to put it on the site.", url: `/make/${m.id}/swap`, tag: `door:${m.id}` }).catch(() => 0); return {};
};
export async function doorPost(env: Env, id: string, b: any): Promise<object> {
  const m = await make(env, id); if (!m || !up1(m) || m.gone_at) throw new Error("This link has ended."); if (b.photo) return photo(env, m, b); if ((await one<{ n: number }>(env, "select count(*) n from versions where make_id = ? and by = 'client' and at > ?", id, Date.now() - DAY))!.n >= 20) throw new Error("That's a lot of changes for one day. Try again tomorrow.");
  const r = await setList(env, m, { yes: b.yes, from: b.from, items: b.items, hours: b.hours }, "their link"); await run(env, "insert into said (make_id, say, part, state, at) values (?, ?, 'menu', 'done', ?)", id, r.say, Date.now()); await send(env, { title: `${m.name} changed their menu`, body: `${r.say}. Tap if you want it back the way it was.`, url: `/make/${id}/care`, tag: `door:${id}` }).catch(() => 0); return { say: r.say };
}
export async function doorApi(env: Env, req: Request, tok: string, sub: string, id: string): Promise<Response> {
  if (env.LIMIT_ASK && !(await env.LIMIT_ASK.limit({ key: `${req.headers.get("cf-connecting-ip") ?? "x"}${req.method === "GET" ? ":see" : ""}` })).success) return bad("Too fast. Wait a minute, then try again.", 429); const d = tok.length >= 30 && (await settings(env)).maker ? await one(env, "select make_id, used_at from doors where token = ?", tok) : null, m = d && (await make(env, d.make_id)); if (!m || m.gone_at || !up1(m)) return bad("This link has ended. Ask for a new one.", 404); const wait = coming(m), v = await version(env, m.id, wait || m.live);
  if (req.method === "GET" && sub === "pic") { if (!shown(v).includes(id)) return bad("Not here.", 404); const r = await agent(env, `/file/${id}-s`); return r.ok ? new Response(r.body, { headers: { "content-type": "image/jpeg", "x-content-type-options": "nosniff", "cache-control": "private, max-age=3600", "content-security-policy": "default-src 'none'; sandbox" } }) : bad("Not here.", 404); }
  if (req.method === "GET") { if (Date.now() - d.used_at > HOUR) await run(env, "update doors set used_at = ? where make_id = ?", Date.now(), m.id); const c = await contentOf(env, v); return ok({ name: m.name, by: callHim((await owner(env)).name), address: m.address, from: wait || m.live, items: c?.items ?? [], hours: c?.hours ?? "", pics: shown(v).slice(0, 6), busy: wait > 0 }); }
  if (req.method !== "POST" || req.headers.get("origin") !== new URL(req.url).origin) return bad("Open this from your link.", 403); const t = await req.text(); if (t.length > 4_500_000) return bad("That photo is too big. Try a smaller one.", 413); let b: any; try { b = JSON.parse(t); } catch { return bad("That didn't arrive in one piece. Try again."); } try { return ok(await tell(env, "/maker", { do: "door", id: m.id, b })); } catch (e) { return bad((e as Error).message); }
}
