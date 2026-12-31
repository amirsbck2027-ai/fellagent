/** Rings the owner's phone when something really can't wait, and keeps reminding until they have seen it. */
import { all, hmac, isQuiet, local, meta, MIN, one, owner, plural, run, same, setMeta, settings, short, tell, token, type Env } from "./db";
import { teleView } from "./ring";
import { send } from "./push";
import { spoken } from "./voice";
/** The phone network, if the owner added keys for it. Otherwise he rings on Telegram. */
export const twilio = (env: Env) => !!(env.TWILIO_SID && env.TWILIO_TOKEN && env.TWILIO_FROM && env.CALL_TO);
export const canCall = async (env: Env) => twilio(env) || (!!env.AGENT && (await teleView(env))?.step === "ok" && !!(await owner(env)).ring);
/** Telegram blocks accounts that call too much, so there is a limit whatever happens: ten a day, and two minutes between them. */
const A_DAY = 10, BETWEEN = 2 * MIN;
async function mayRing(env: Env, now: number) { const tz = (await settings(env)).tz, day = local(now, tz).day, v = JSON.parse((await one<{ v: string }>(env, "select v from meta where k = 'rang'"))?.v ?? "{}"), n = v.day === day ? v.n : 0; if (n >= A_DAY || now - (v.at ?? 0) < BETWEEN) return false; await setMeta(env, "rang", JSON.stringify({ day, n: n + 1, at: now })); return true; }
export type Rang = "picked" | "declined" | "missed" | "offline" | "limit" | "placed";
/** Rings the owner whichever way is set up. Picking up means they know. */
export async function phoneOwner(env: Env, id: string, say: string, now = Date.now(), issue = 0): Promise<Rang> {
  if (twilio(env)) { await ring(env, id, say); return "placed"; } if (!(await mayRing(env, now))) return "limit"; return (await tell(env, "/tele", { do: "ring", say: `${say}\nTap to talk to me: ${env.APP_URL ?? ""}/talk${issue ? `?about=${issue}` : ""}` })).how;
}
/** The owner rang him on Telegram. He can't speak there, so he answers with the way to talk, in Telegram and as a notification. */
export async function answer(env: Env, now = Date.now()) {
  if (!env.AGENT || (await teleView(env))?.step !== "ok" || Number((await meta(env, "telerest")).split("|")[0]) > now) return;
  try { if ((await tell(env, "/tele", { do: "heard" })).rang) await send(env, { title: "I saw your call", body: "Tap to talk to me.", url: "/talk", tag: "talk" }, true); }
  catch (e) { const why = short((e as Error).message, 120); await setMeta(env, "telerest", `${now + (/wait a while/.test(why) ? 60 : 3) * MIN}|${why}`); throw e; }
}
const xml = (s: string) => s.replace(/&/g, "and").replace(/[<>"']/g, " ");
const sign = (env: Env, id: string) => hmac(env.TWILIO_TOKEN!, `call|${id}`).then((x) => x.slice(0, 32));
/** Places one call. Pressing 1 says "I've got it", and nothing else can be done from the phone. */
export async function ring(env: Env, id: string, say: string) {
  const back = `${env.APP_URL}/api/called/${id}/${await sign(env, id)}`, t = xml(say), twiml = `<Response><Pause length="1"/><Gather input="dtmf speech" speechTimeout="auto" numDigits="1" timeout="6" action="${back}"><Say voice="Polly.Amy-Neural">Hi, it's Fella. ${t} Press 1 if you've got it, or just talk to me.</Say><Pause length="2"/><Say voice="Polly.Amy-Neural">Again. ${t} Press 1 if you've got it.</Say></Gather><Say voice="Polly.Amy-Neural">I'll try you again in a few minutes.</Say></Response>`;
  const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${env.TWILIO_SID}/Calls.json`, { method: "POST", headers: { authorization: `Basic ${btoa(`${env.TWILIO_SID}:${env.TWILIO_TOKEN}`)}`, "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ To: env.CALL_TO!, From: env.TWILIO_FROM!, Twiml: twiml, Timeout: "35" }), signal: AbortSignal.timeout(12000) });
  if (!r.ok) { const j: any = await r.json().catch(() => ({})); console.error("twilio", r.status, j.code); throw new Error(r.status === 401 ? "Twilio didn't accept the key. Check TWILIO_SID and TWILIO_TOKEN." : j.code === 21219 || j.code === 21608 ? "Twilio trial accounts can only call numbers you've verified with them." : j.code === 21215 ? "Twilio needs calls to your country switched on, under Voice, Settings, Geo permissions." : "Twilio couldn't place the call."); }
}
/** Starts chasing the owner about a problem: a call if that's set up, and reminders either way. */
export async function chase(env: Env, kind: "down" | "urgent", issue: number, say: string, now = Date.now()) {
  const s = await settings(env), call = s.calls !== "off" && (await canCall(env)) && (s.calls === "all" || s.calls === kind); if (!call && !s.nag) return; if (await one(env, "select 1 from calls where issue_id = ? and state = 'waiting'", issue)) return;
  if (env.AGENT && call) await tell(env, "/ring", { issue, say }).catch(() => {}); // If the app is open, he rings there at once.
  await run(env, "insert into calls (id, issue_id, say, next_at, at) values (?, ?, ?, ?, ?)", token(12), issue, say, now + 5 * MIN, now);
}
export const seen = (env: Env, issue: number) => run(env, "update calls set state = 'seen' where issue_id = ? and state = 'waiting'", issue);
/** Every minute: call or remind about anything the owner hasn't seen yet. Three calls and six reminders at most, the first after five minutes. */
export async function chasing(env: Env, now = Date.now()) {
  await run(env, "update calls set state = 'over' where state = 'waiting' and not exists (select 1 from issues i where i.id = calls.issue_id and i.state = 'open')");
  const l = await all(env, "select * from calls where state = 'waiting' and next_at <= ? order by at limit 3", now); if (!l.length) return; const s = await settings(env), call = s.calls !== "off" && (await canCall(env));
  for (const c of l) {
    const n = c.tries + 1; await run(env, "update calls set tries = ?, next_at = ?, state = case when ? >= 6 then 'over' else 'waiting' end where id = ?", n, now + 5 * MIN, n, c.id);
    if (s.nag && !(isQuiet(s, local(now, s.tz).hour) && n > 2)) await send(env, { title: "Still waiting for you", body: `${c.say} It's been ${plural(Math.max(1, Math.round((now - c.at) / MIN)), "minute")}.`, url: `/alarm/${c.issue_id}`, tag: `chase:${c.issue_id}:${n}` }, true);
    if (!call || n > 3) continue; const how = await phoneOwner(env, c.id, c.say, now, c.issue_id).catch((e) => { console.error("call", String(e)); return "missed" as Rang; });
    if (how === "picked") await run(env, "update calls set state = 'seen' where id = ?", c.id); else if (how === "declined") await run(env, "update calls set tries = max(tries, 3) where id = ?", c.id);
  }
}
/** Twilio tells us which key was pressed, or what was said. Talking works like a call in the app: it can look things up, and nothing is approved by voice. */
export async function called(env: Env, req: Request, id: string, sig: string): Promise<Response> {
  if (!env.TWILIO_TOKEN || !(await same(sig ?? "", await sign(env, id)))) return new Response("no", { status: 403 }); const f = new URLSearchParams(await req.text()), said = short(f.get("SpeechResult"), 600), wait = new URL(req.url).searchParams.has("wait"), at = `${env.APP_URL}/api/called/${id}/${sig}`, twiml = (x: string) => new Response(`<Response>${x}</Response>`, { headers: { "content-type": "text/xml" } }), says = (t: string) => `<Say voice="Polly.Amy-Neural">${xml(t)}</Say>`;
  if ((said || wait) && env.AGENT) {
    await run(env, "update calls set state = 'seen' where id = ?", id); if (/^(bye|goodbye|that's all|hang up)\b/i.test(said)) return twiml(`${says("Okay, bye.")}<Hangup/>`);
    const r = await Promise.race([tell(env, "/talk", { text: said }).catch((e) => ({ say: (e as Error).message })), new Promise<any>((ok) => setTimeout(() => ok({ later: true }), 11000))]); if (r.later) return twiml(`${says("One moment.")}<Pause length="2"/><Redirect>${at}?wait=1</Redirect>`);
    return twiml(`<Gather input="dtmf speech" speechTimeout="auto" numDigits="1" timeout="8" action="${at}">${says(`${spoken(r.say || "Sorry, I didn't catch that.")}${r.card ? " It's waiting for your yes in the app." : ""}`)}</Gather>${says("Okay, bye for now.")}`);
  }
  const ok = f.get("Digits") === "1"; if (ok) await run(env, "update calls set state = 'seen' where id = ?", id); return twiml(says(ok ? "Thanks. It's waiting for you in the app." : "Okay. I'll try you again in a few minutes."));
}
