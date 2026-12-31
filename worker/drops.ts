/** The drop box: links, words and photos the owner sends in from another app. Whatever brings them can only put something in. */
import { agent, all, DAY, getMeta, hex, HOUR, one, run, same, setMeta, sha, short, token, type Env } from "./db";
import { address, cleanJpeg, picKind } from "./links";
import { closed } from "./locked/personal";
import { send } from "./push";
export type Drop = { id: number; kind: "link" | "words" | "photo"; ref: string; note: string; via: string; at: number; state: "new" | "kept" | "used" };
const MOST = 20_000_000, URLS = /https?:\/\/[^\s<>"']+/gi;
export const linksIn = (t: string) => [...new Set((t.match(URLS) ?? []).map((x) => x.replace(/[),.;!?]+$/, "")))];
const put = async (env: Env, kind: Drop["kind"], ref: string, note: string, via: string, now: number) => (await run(env, "insert into drops (kind, ref, note, via, at) values (?, ?, ?, ?, ?)", kind, ref, short(note, 500), via, now)).meta.last_row_id;
/** Words with a link in them become the link, with the rest as a note. An address inside someone's own network is refused. */
export async function dropWords(env: Env, text: string, via: string, now = Date.now()): Promise<number[]> {
  text = short(text, 4000); const l = linksIn(text).slice(0, 5); if (!l.length) return text.length > 1 ? [await put(env, "words", text, "", via, now)] : []; const note = l.reduce((t, x) => t.replace(x, " "), text).replace(/\s+/g, " ").trim(), out: number[] = []; const good = l.map((x) => address(x).href); for (const x of good) out.push(await put(env, "link", x, note, via, now)); return out;
}
/** A photo is known by its first bytes, never by its name. Where it was taken is cut out before it is kept. */
export async function dropPhoto(env: Env, d: Uint8Array, note: string, via: string, now = Date.now()): Promise<number> {
  if (d.length > MOST) throw new Error("That's over 20 MB."); const type = picKind(d); if (!type) throw new Error("I can take links, words and photos here."); if (!env.AGENT) throw new Error("I can't keep photos here."); const c = cleanJpeg(d)?.d ?? d, id = token(12);
  await run(env, "insert into files (id, name, type, size, by, at) values (?, 'Photo', ?, 0, 'drop', ?)", id, type, now); const r = await agent(env, `/file/${id}`, { method: "POST", body: c as BodyInit }); if (!r.ok) { await run(env, "delete from files where id = ?", id); throw new Error("I couldn't keep that photo."); } return put(env, "photo", id, note, via, now);
}
/** What came in as a file may still be words or a link: that depends on the app it was shared from. */
async function either(env: Env, d: Uint8Array, now: number): Promise<number[]> { if (picKind(d)) return [await dropPhoto(env, d, "", "share", now)]; if (d.length > 20000) throw new Error("I can take links, words and photos here."); const t = new TextDecoder().decode(d); if (/\u0000/.test(t)) throw new Error("I can take links, words and photos here."); const l = /<plist|<\?xml/.test(t) ? linksIn(t).filter((x) => !/apple\.com\/DTDs/i.test(x)) : []; return dropWords(env, l.length ? l.join("\n") : t, "share", now); }

/* The Share button's own door */
const no = (say: string, status: number) => Response.json({ ok: false, say }, { status });
export async function dropApi(env: Env, req: Request, later: (p: Promise<unknown>) => void): Promise<Response> {
  const had = await getMeta(env, "drop"), given = req.headers.get("x-fella-key") ?? ""; if (env.LIMIT_IN && !(await env.LIMIT_IN.limit({ key: `drop ${req.headers.get("cf-connecting-ip") ?? "x"}` })).success) return no("Too many at once. Wait a minute.", 429); if (!had || !given || !(await same(hex(await sha(given)), had.split("|")[0]))) return no("That key doesn't work any more. Make a new one in Fella.", 401);
  const now = Date.now(); if (Number(req.headers.get("content-length")) > MOST + 200_000) return no("That's over 20 MB.", 413); if ((await one<{ n: number }>(env, "select count(*) n from drops where via = 'share' and at > ?", now - HOUR))!.n >= 30) return no("That's 30 in an hour. Try again a bit later.", 429);
  const ids: number[] = [], type = req.headers.get("content-type") ?? "";
  try {
    if (/multipart\/form-data|x-www-form-urlencoded/.test(type)) { let n = 0; for (const [, v] of (await req.formData()) as any) { if (++n > 10) break; ids.push(...(typeof v === "string" ? await dropWords(env, v, "share", now) : await either(env, new Uint8Array(await v.arrayBuffer()), now))); } }
    else if (/json/.test(type)) { const j: any = await req.json(); for (const v of Object.values(j ?? {}).flat().slice(0, 10)) if (typeof v === "string") ids.push(...(await dropWords(env, v, "share", now))); }
    else ids.push(...(await either(env, new Uint8Array(await req.arrayBuffer()), now)));
  } catch (e) { return no(short((e as Error).message, 120) || "I couldn't read that.", 400); }
  if (!ids.length) return no("There was nothing in it.", 400); later(send(env, { title: "Got it", body: ids.length > 1 ? `${ids.length} things. What are they for?` : "What's it for?", url: ids.length > 1 ? "/drops" : `/drop/${ids[0]}`, tag: "drop" })); return Response.json({ ok: true, say: "Got it. Open Fella to say what it's for." });
}
/** Only its hash is kept, so the key is shown once. A new one ends the one before. */
export async function newDropKey(env: Env) { const k = token(24); await setMeta(env, "drop", `${hex(await sha(k))}|${Date.now()}`); return k; }
export const endDropKey = (env: Env) => run(env, "delete from meta where k = 'drop'");
export const dropKeyAt = async (env: Env) => Number((await getMeta(env, "drop"))?.split("|")[1]) || 0;

/** A site that holds personal details stays inside the app, also when somebody shares its address. */
export async function closedHost(env: Env, url: string) { const h = (u: string) => { try { return new URL(u).host.replace(/^www\./, ""); } catch { return "-"; } }, x = h(url); return (await all(env, "select url, private from sites")).some((s) => closed(s) && h(s.url) === x); }
const light = async (env: Env, d: Drop) => ({ ...d, closed: d.kind === "link" && (await closedHost(env, d.ref)) });
export async function drops(env: Env) { return Promise.all((await all<Drop>(env, "select * from drops where state <> 'used' order by id desc limit 60")).map((d) => light(env, d))); }
export async function drop(env: Env, id: number) { const d = await one<Drop>(env, "select * from drops where id = ?", id); return d ? light(env, d) : null; }
export async function setDrop(env: Env, id: number, state: string) { if (!["new", "kept", "used"].includes(state)) return; await run(env, "update drops set state = ? where id = ?", state, id); }
export async function binDrop(env: Env, id: number) { const d = await one<Drop>(env, "select * from drops where id = ?", id); if (!d) return; if (d.kind === "photo" && env.AGENT && (await one(env, "select 1 from files where id = ? and by = 'drop'", d.ref))) await agent(env, `/file/${d.ref}`, { method: "DELETE" }); await run(env, "delete from drops where id = ?", id); }
/** What a new website is started from. A photo belongs to that website from then on. */
export async function asSource(env: Env, d: Drop): Promise<{ text: string; files: string[] }> { if (d.kind === "photo") { await run(env, "update files set by = 'me' where id = ? and by = 'drop'", d.ref); return { text: d.note, files: [d.ref] }; } return { text: [d.ref, d.note].filter(Boolean).join("\n"), files: [] }; }
export async function oldDrops(env: Env, now: number) { for (const d of await all<Drop>(env, "select * from drops where state <> 'kept' and at < ? limit 40", now - 30 * DAY)) await binDrop(env, d.id); }
