/** Talking to Fella in Telegram. A bot of the owner's own, which hears one person and nobody else.
 *  Telegram can read what goes through a bot, so customers' names and words never do, and neither does anything about a site with personal details. */
import { askJson, Stop } from "./ai";
import { at } from "./build";
import { all, b64u, DAY, dayStart, getMeta, hex, MIN, one, plural, run, same, scrub, setMeta, settings, sha, short, token, type Env } from "./db";
import { setLead } from "./clients";
import { asSource, closedHost, drop, dropPhoto, dropWords, linksIn, setDrop } from "./drops";
import { jobsView, startJob, stopJob } from "./jobs";
import { closed, OPEN } from "./locked/personal";
import { lockUp, lookIn } from "./locked/vault";
import { makerPost } from "./maker";
import { tidy } from "./mind";
import { hear } from "./voice";

/** What isn't secret: its name, the last part of its address, a hash of the header, and who it listens to. */
type View = { name: string; path: string; head: string; owner: number; at: number };
type Btn = { text: string; do?: object; to?: string };
const view = async (env: Env): Promise<View | null> => { const v = await getMeta(env, "botview"); return v ? JSON.parse(v) : null; }, save = (env: Env, v: View) => setMeta(env, "botview", JSON.stringify(v));
async function tg(env: Env, method: string, body: object = {}, key?: string): Promise<any> {
  key ??= (await lookIn<{ key: string }>(env, "bot", (await getMeta(env, "bot")) ?? ""))?.key; if (!key) throw new Error("The bot isn't connected."); let r: Response; try { r = await fetch(`${at(env, "https://api.telegram.org")}/bot${key}/${method}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(15000) }); } catch { throw new Error("Telegram didn't answer. Try again in a minute."); }
  const j: any = await r.json().catch(() => ({})); if (!j.ok) throw new Error(r.status === 401 || r.status === 404 ? "Telegram didn't accept that key. Copy it again from BotFather." : `Telegram said no (${r.status}).`); return j.result;
}
export async function connect(env: Env, key: unknown) {
  const k = String(key ?? "").trim(); if (!/^\d{6,12}:[\w-]{30,60}$/.test(k)) throw new Error("That doesn't look like a bot key. It has numbers, a colon, then letters."); if (!env.APP_URL) throw new Error("I don't know my own address."); const me = await tg(env, "getMe", {}, k), path = token(24), head = b64u(crypto.getRandomValues(new Uint8Array(32)));
  await tg(env, "setWebhook", { url: `${env.APP_URL.replace(/\/$/, "")}/api/tg/${path}`, secret_token: head, allowed_updates: ["message", "callback_query"], drop_pending_updates: true, max_connections: 5 }, k);
  await setMeta(env, "bot", await lockUp(env, "bot", { key: k })); await save(env, { name: String(me.username ?? ""), path, head: hex(await sha(head)), owner: 0, at: Date.now() }); return botCode(env);
}
/** Six numbers, good for ten minutes and five tries. Whoever sends them to the bot is the one it listens to. */
export async function botCode(env: Env) { if (!(await view(env))) throw new Error("Paste the bot's key first."); const n = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000).padStart(6, "0"); await setMeta(env, "botpair", JSON.stringify({ h: hex(await sha(`pair ${n}`)), until: Date.now() + 10 * MIN, tries: 0 })); return { code: n }; }
export async function disconnect(env: Env) { await tg(env, "deleteWebhook", { drop_pending_updates: true }).catch((e) => console.error("bot off", String(e))); await run(env, "delete from meta where k in ('bot', 'botview', 'botpair')"); await run(env, "delete from taps"); }
export async function botView(env: Env) { const v = await view(env), p = JSON.parse((await getMeta(env, "botpair")) ?? "null"); return v ? { name: v.name, paired: v.owner > 0, waiting: !v.owner && p?.until > Date.now() && p.tries < 5, at: v.at } : null; }

/** Telegram's own door. It is answered at once and the work is done afterwards. */
export async function botApi(env: Env, req: Request, path: string, later: (p: Promise<unknown>) => void): Promise<Response> {
  const v = await view(env), gone = new Response("no", { status: 404 }); if (!v || !path || !(await same(path, v.path)) || !(await same(hex(await sha(req.headers.get("x-telegram-bot-api-secret-token") ?? "")), v.head))) return gone; if (Number(req.headers.get("content-length")) > 1e6) return new Response("ok");
  const u: any = await req.json().catch(() => null); if (u && Number.isInteger(u.update_id)) later(update(env, v, u).catch((e) => console.error("bot", String(e)))); return new Response("ok");
}
async function update(env: Env, v: View, u: any) {
  const m = u.message, cb = u.callback_query, from = (cb ?? m)?.from, chat = cb ? cb.message?.chat : m?.chat; if (!from || from.is_bot || chat?.type !== "private" || chat.id !== from.id) return;
  if (from.id !== v.owner || (m?.text && /^\d{6}$/.test(m.text.trim()) && (await getMeta(env, "botpair")))) { if (m?.text && !(m.forward_origin || m.forward_date)) await pair(env, v, from.id, String(m.text).trim()); return; }
  if (!(await run(env, "insert or ignore into ups (id, at) values (?, ?)", u.update_id, Date.now())).meta.changes) return;
  const say = (text: string, keys: Btn[] = []) => speak(env, v.owner, text, keys);
  try { if (cb) return await tapped(env, cb, say); await heard(env, m, say); } catch (e) { console.error("bot", String(e)); await say(e instanceof Stop || (e as Error).message?.length < 140 ? (e as Error).message : "Something went wrong on my side. Try again."); }
}
/** A stranger never gets an answer, not even a no. */
async function pair(env: Env, v: View, id: number, t: string) {
  const p = JSON.parse((await getMeta(env, "botpair")) ?? "null"); if (!p || p.until < Date.now() || p.tries >= 5 || !/^\d{6}$/.test(t)) return; if (!(await same(hex(await sha(`pair ${t}`)), p.h))) { await setMeta(env, "botpair", JSON.stringify({ ...p, tries: p.tries + 1 })); return; }
  await run(env, "delete from meta where k = 'botpair'"); await run(env, "delete from taps"); await save(env, { ...v, owner: id }); await speak(env, id, "Found you. From now on I listen to you here and to nobody else.\n\nSend me a link or a photo, or ask me something like \"did anyone message today\".", []);
}
async function speak(env: Env, to: number, text: string, keys: Btn[]) {
  const row = []; for (const k of keys) { if (k.to) { row.push({ text: k.text, url: `${env.APP_URL!.replace(/\/$/, "")}${k.to}` }); continue; } const word = token(9), id = (await run(env, "insert into taps (word, what, at) values (?, ?, ?)", hex(await sha(word)), JSON.stringify(k.do), Date.now())).meta.last_row_id; row.push({ text: k.text, callback_data: `${id}.${word}` }); }
  await tg(env, "sendMessage", { chat_id: to, text: short(text, 1500), link_preview_options: { is_disabled: true }, ...(row.length ? { reply_markup: { inline_keyboard: row.length > 2 ? row.map((x) => [x]) : [row] } } : {}) });
}
type Say = (t: string, k?: Btn[]) => Promise<void>;
const APP = (to: string): Btn => ({ text: "Open Fella", to });
/** Each button works once, for a day. */
async function tapped(env: Env, cb: any, say: Say) {
  const [id, word] = String(cb.data ?? "").split("."), h = hex(await sha(word ?? "")), t = await one(env, "select what from taps where id = ? and word = ?", Number(id) || 0, h), first = t && (await run(env, "update taps set used = 1 where id = ? and word = ? and used = 0 and at > ?", Number(id), h, Date.now() - DAY)).meta.changes;
  await tg(env, "answerCallbackQuery", { callback_query_id: cb.id, ...(first ? {} : { text: "That button has been used, or it's too old." }) }).catch(() => {}); if (!first) return; const w = JSON.parse(t.what);
  if (w.do === "keep") { await setDrop(env, w.drop, "kept"); return say("Kept. It's in the app when you need it."); }
  if (w.do === "draft") { const d = await drop(env, w.drop); if (!d || d.closed) return say("I can't start from that one."); if (!(await settings(env)).maker) return say("The website maker is switched off in Settings."); const r: any = await makerPost(env, "", "", await asSource(env, d)); await setDrop(env, w.drop, "used"); return say("I'm reading up on them. The draft stays private until you say otherwise.", [APP(`/make/${r.id}/read`)]); }
  if (w.do === "stop") return say((await stopJob(env, w.job)) ? "Stopped." : "That one had already ended.");
}
/** Things that need the owner's yes, or that show a secret, only ever happen inside the app. */
const INSIDE = /\b(go(es)? live|put\b.{0,40}\blive|publish|deploy|roll ?back|delete|remove|pay\b|refund|transfer|send\b.{0,30}\b(to|them|him|her|it)\b|e-?mail|whats?app|upgrade|update yourself|pass ?words?|log ?ins?|keys?\b|limit|budget|approve|say yes)\b/i;
async function heard(env: Env, m: any, say: Say) {
  const outside = !!(m.forward_origin || m.forward_date || m.forward_from || m.via_bot), words = String(m.text ?? m.caption ?? ""), doc = m.document, pic = Array.isArray(m.photo) ? m.photo.at(-1) : doc;
  if (pic) { if (pic.file_size > 20e6) return say("That's over 20 MB. Send it as a normal photo and it gets smaller."); return dropped(env, [await dropPhoto(env, await file(env, pic.file_id), words, "telegram")], say, "photo"); }
  let text = words; if (m.voice || m.audio) { const a = m.voice ?? m.audio; if (outside) return say("I only listen to your own voice here."); if (a.duration > 120) return say("That's a long one. Keep it under two minutes."); const t = await hear(env, await file(env, a.file_id), Math.max(1, a.duration)); if (t === null) return say("I've used up today's hearing. Type it to me instead."); if (!t) return say("I couldn't make that out. Say it again?"); text = t; }
  if (!text.trim()) return say("I can take links, words, photos and voice messages here."); if (/^\/start\b/.test(text)) return say("I'm here. Send me a link or a photo, or ask me something."); 
  // Somebody else's words are something to keep, never something to do.
  if (outside) { const l = linksIn(text)[0]; if (l && (await closedHost(env, l))) return say("That one stays inside the app.", [APP("/sites")]); return dropped(env, await dropWords(env, text, "telegram"), say, l ? "link" : "words"); }
  if (linksIn(text).length) { if (await closedHost(env, linksIn(text)[0])) return say("That one stays inside the app.", [APP("/sites")]); return dropped(env, await dropWords(env, text, "telegram"), say, "link"); }
  if (await aboutClosed(env, text)) return say("I don't talk about that one here, because it holds people's details. It's all in the app.", [APP("/")]);
  if (INSIDE.test(text)) return say("That needs you in the app, so I know it's you.", [APP("/ask")]);
  const known = await counts(env, text); if (known) return say(known);
  if (/^\s*(stop|cancel)\b/i.test(text)) { const v = await jobsView(env), j = v.going[0] ?? v.next[0]; return j ? say((await stopJob(env, j.id)) ? `Stopped: ${j.say}.` : "It had already ended.") : say("I'm not doing anything right now."); }
  const j = await askJson(env, RULES, `What I know right now:\n${await facts(env)}\n\nThe owner wrote:\n${scrub(short(text, 800))}`, 260);
  if (j.do === "lead" && short(j.name, 80)) { await setLead(env, "", { name: j.name, note: scrub(short(j.note, 300)) }); return say(`Kept ${short(j.name, 80)} as a lead.`, [APP("/clients")]); }
  if (j.do === "job" && ["links", "spelling"].includes(j.job)) { const id = await startJob(env, { kind: j.job, say: j.job === "links" ? "Follow every link" : "Look for spelling mistakes" }); return say("On it. I'll tell you what I find.", [{ text: "Stop", do: { do: "stop", job: id } }, APP(`/job/${id}`)]); }
  if (j.do === "app") return say(tidy(short(j.say, 300)) || "That needs you in the app.", [APP("/ask")]); return say(tidy(short(j.say, 700)) || "I didn't get that. Say it another way?");
}
const RULES = `You are Fella, a small friendly helper who looks after one person's websites. They are texting you in Telegram. Answer as JSON: {"do":"say","say":""} or {"do":"lead","name":"","note":""} or {"do":"job","job":"links"} or {"do":"app","say":""}.
say: a short answer in plain words, one to three sentences, from the facts given. Don't guess numbers.
lead: they tell you to keep a shop or business for later. Put the shop's name in name and why in note. Never a person's name, phone number or email.
job: links to follow every link on their sites, spelling to look for spelling mistakes.
app: anything that would change a website, send something, pay, delete, or show a login. You can't do that here, so say they can do it in the app.
No markdown, no emojis. The owner is a beginner and types fast, so read past typos.`;
async function dropped(env: Env, ids: number[], say: Say, what: string) {
  if (!ids.length) return say("There was nothing in it I could keep."); const id = ids[0], s = await settings(env); return say(`Got ${ids.length > 1 ? `all ${ids.length}` : what === "photo" ? "the photo" : what === "link" ? "the link" : "it"}. What's it for?`, [...(s.maker ? [{ text: "Start a private draft", do: { do: "draft", drop: id } }] : []), { text: "Just keep it", do: { do: "keep", drop: id } }, APP(`/drop/${id}`)]);
}
async function file(env: Env, id: string): Promise<Uint8Array> {
  const f = await tg(env, "getFile", { file_id: id }), key = (await lookIn<{ key: string }>(env, "bot", (await getMeta(env, "bot")) ?? ""))!.key; if (!f?.file_path || f.file_size > 20e6) throw new Error("That file is too big for me here."); const r = await fetch(`${at(env, "https://api.telegram.org")}/file/bot${key}/${String(f.file_path).replace(/\.\./g, "")}`, { signal: AbortSignal.timeout(30000) }); if (!r.ok) throw new Error("Telegram didn't give me the file. Send it again."); const d = new Uint8Array(await r.arrayBuffer()); if (d.length > 20e6) throw new Error("That file is too big for me here."); return d;
}
async function aboutClosed(env: Env, t: string) { const x = t.toLowerCase().replace(/[^a-z0-9]+/g, " "); return (await all(env, "select name, private from sites")).some((s) => closed(s) && String(s.name).toLowerCase().replace(/[^a-z0-9]+/g, " ").split(" ").some((w, _i, l) => (l.length > 1 && x.includes(l.join(" "))) || (w.length > 3 && !COMMON.has(w) && new RegExp(`\\b${w}\\b`).test(x)))); }
const COMMON = new Set("shop site website school club store bakery cafe clinic studio team page portal online home".split(" "));
/** Numbers and names of open sites only. */
async function facts(env: Env, now = Date.now()) {
  const l = await all(env, `select id, name, state from sites where ${OPEN} order by name`), from = dayStart(now, (await settings(env)).tz), n = await all(env, `select s.name, e.kind, sum(e.n) n from events e join sites s on s.id = e.site_id where s.${OPEN.replace("and off", "and s.off")} and e.kind in ('message', 'signup', 'payment') and e.at >= ? group by s.id, e.kind`, from), i = await all(env, `select s.name, count(*) n from issues i join sites s on s.id = i.site_id where s.${OPEN.replace("and off", "and s.off")} and i.state = 'open' group by s.id`), g = (await jobsView(env, now)).going;
  return [`Sites: ${l.map((s) => `${s.name} (${s.state === "down" ? "down" : "up"})`).join(", ") || "none"}`, `Today: ${n.map((x) => `${x.n} ${x.kind} on ${x.name}`).join(", ") || "nothing new"}`, `To look at: ${i.map((x) => `${x.n} on ${x.name}`).join(", ") || "nothing"}`, `I'm doing: ${g.map((x) => x.say).join(", ") || "nothing"}`].join("\n");
}
/** The usual questions, answered by counting. */
async function counts(env: Env, q: string, now = Date.now()): Promise<string | null> {
  const t = q.toLowerCase(); if (t.length > 80 || /\b(why|how do|write|draft|make|keep|add|put|send (it|them|him|her))\b/.test(t)) return null; const today = dayStart(now, (await settings(env)).tz), [from, to, when] = /yesterday/.test(t) ? [today - DAY, today, "yesterday"] : /week/.test(t) ? [now - 7 * DAY, now, "this week"] : [today, now, "today"], open = `s.${OPEN.replace("and off", "and s.off")}`;
  const tally = async (kind: string, one1: string, many: string, none: string, end = "") => { const l = await all(env, `select s.name, sum(e.n) n from events e join sites s on s.id = e.site_id where ${open} and e.kind = ? and e.at >= ? and e.at <= ? group by s.id order by n desc`, kind, from, to), n = l.reduce((a, x) => a + x.n, 0); return n ? `${n === 1 ? one1 : `${n} ${many}`} ${when}, ${l.length === 1 ? `${n > 2 ? "all" : n === 2 ? "both" : ""} on ${l[0].name}`.trim() : l.map((x) => `${x.n} on ${x.name}`).join(", ")}.${end}` : `${none} ${when}.`; };
  if (/\b(messages?|messaged|texted|wrote|inbox|enquir\w+|inquir\w+)\b/.test(t)) return tally("message", "One person wrote", "people wrote", "Nobody wrote", " I keep their words in the app."); if (/\b(sign ?ups?|signed ?up|joined|new (users?|members?|accounts?))\b/.test(t)) return tally("signup", "One person signed up", "people signed up", "Nobody signed up"); if (/\b(payments?|orders?)\b/.test(t)) return tally("payment", "One payment came in", "payments came in", "No payments came in");
  if (/\b(unpaid|owes?|owing)\b/.test(t)) { const n = (await one<{ n: number }>(env, "select count(*) n from clients where paid = 0 and price > 0"))!.n; return n ? `${plural(n, "client hasn't", "clients haven't")} paid yet. The names are in the app.` : "Everyone has paid."; }
  if (/\b(what are you doing|what'?re you (on|doing)|busy|working on)\b/.test(t)) { const v = await jobsView(env, now); return v.going.length || v.builds.length ? `${[...v.going.map((j) => `${j.say}, ${j.ok} of ${j.n} done`), ...v.builds.map((b) => `${b.part} for ${b.name}`)].join(". ")}.` : v.next.length ? `Nothing right now. ${plural(v.next.length, "job is", "jobs are")} waiting.` : "Nothing right now. Give me something."; }
  if (/\b(down|broken?|errors?|problems?|issues?|wrong|okay|ok|fine|up)\b/.test(t)) { const d = await all(env, `select name from sites s where ${open} and state = 'down'`), i = await all(env, `select s.name, count(*) n from issues i join sites s on s.id = i.site_id where ${open} and i.state = 'open' and i.kind <> 'down' group by s.id`); return `${d.length ? `${d.map((x) => x.name).join(" and ")} ${d.length > 1 ? "are" : "is"} down.` : "Everything's up."}${i.length ? ` There's something to look at on ${i.map((x) => x.name).join(" and ")}.` : ""}`; } return null;
}
export async function oldBot(env: Env, now: number) { await run(env, "delete from taps where at < ?", now - 2 * DAY); await run(env, "delete from ups where at < ?", now - 3 * DAY); }
