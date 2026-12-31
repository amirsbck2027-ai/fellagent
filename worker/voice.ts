/**
 * Hearing and speaking, for calls inside the app. Both run on Cloudflare's free daily allowance for AI, counted here so a call never ends because of it:
 * the good voice first, then a plainer one that costs almost nothing, and after that the phone's own voice.
 */
import { all, DAY, local, meta, one, owner, plural, run, settings, short, type Env } from "./db";
/** Cloudflare gives 10,000 "neurons" a day, starting again at midnight UTC. https://developers.cloudflare.com/workers-ai/platform/pricing/ */
const GOOD = 6500, MOST = 9500, k = () => `voice:${new Date().toISOString().slice(0, 10)}`;
export const VOICES = ["arcas", "orion", "luna", "athena"];
export const spent = async (env: Env) => Number(await meta(env, k())) || 0;
const spend = (env: Env, n: number) => run(env, "insert into meta (k, v) values (?, ?) on conflict (k) do update set v = cast(cast(v as real) + cast(excluded.v as real) as text)", k(), String(Math.ceil(n * 10) / 10));
export const oldVoice = (env: Env) => run(env, "delete from meta where k like 'voice:%' and k <> ?", k());
const b64 = (d: Uint8Array) => { let s = ""; for (let i = 0; i < d.length; i += 32768) s += String.fromCharCode(...d.subarray(i, i + 32768)); return btoa(s); };

/** What the owner said. Empty when it was only noise, null when the free allowance is used up. */
export async function hear(env: Env, wav: Uint8Array): Promise<string | null> {
  if (!env.AI || (await spent(env)) >= MOST) return null; const secs = Math.max(1, (wav.length - 44) / 32000), names = (await all<{ name: string }>(env, "select name from sites limit 12")).map((s) => s.name);
  let r: any; try { r = await env.AI.run("@cf/openai/whisper-large-v3-turbo", { audio: b64(wav), language: "en", vad_filter: true, condition_on_previous_text: false, initial_prompt: `A call with Fella about ${names.join(", ") || "websites"}.` }); } catch (e) { console.error("hear", String(e).slice(0, 200)); return null; }
  await spend(env, (secs / 60) * 46.63); const t = short(r?.text, 1500), seg: any[] = r?.segments ?? [];
  // With nothing to hear, the model makes up small polite phrases.
  if (!/[a-z0-9]/i.test(t) || (seg.length && seg.every((s) => s.no_speech_prob > 0.7)) || (secs < 1.6 && /^(thank you|thanks for watching|you|bye|okay)[.!]?$/i.test(t) && (seg[0]?.no_speech_prob ?? 0) > 0.35)) return ""; return t;
}
/** Text as it should be read out: no addresses, lists or symbols. */
export const spoken = (t: string) => short(t.replace(/https?:\/\/\S+/g, "the link in our chat").replace(/[*#_`“”]/g, "").replace(/\s*\n+\s*/g, ". ").replace(/([.!?:,])\.\s/g, "$1 "), 900);
export async function speak(env: Env, text: string, only?: "good" | "plain"): Promise<{ data: Uint8Array; type: string; by: string } | null> {
  const t = short(spoken(text), 420), used = await spent(env); if (!env.AI || !t || used >= MOST) return null; const kind = (d: Uint8Array) => (d[0] === 0x52 && d[1] === 0x49 ? "audio/wav" : "audio/mpeg");
  if (only !== "plain" && used < GOOD) try { const v = (await settings(env)).voice, r = await env.AI.run("@cf/deepgram/aura-1", { text: t, speaker: VOICES.includes(v) ? v : VOICES[0] }, { returnRawResponse: true }), d = new Uint8Array(await (r instanceof Response ? r : new Response(r)).arrayBuffer()); if ((r instanceof Response && !r.ok) || d.length < 400) throw new Error(new TextDecoder().decode(d.subarray(0, 200))); await spend(env, t.length * 1.364); return { data: d, type: kind(d), by: "good" }; } catch (e) { console.error("speak", String(e).slice(0, 200)); }
  if (only !== "good") try { const r = await env.AI.run("@cf/myshell-ai/melotts", { prompt: t, lang: "en" }), d = Uint8Array.from(atob(r.audio), (c) => c.charCodeAt(0)); if (d.length < 400) throw new Error("empty"); await spend(env, (t.length / 14 / 60) * 18.63 + 0.1); return { data: d, type: kind(d), by: "plain" }; } catch (e) { console.error("speak plain", String(e).slice(0, 200)); }
  return null;
}
const issueNow = (i: any) => { const t = short(i.explain || i.title, 240); return /[.!?…]$/.test(t) ? t : `${t}.`; };
/** The first thing he says when the line opens. Facts only, so it costs nothing. */
export async function hello(env: Env, about: number): Promise<string> {
  const now = Date.now(), name = (await owner(env)).name.split(" ")[0], hi = `Hi${name ? ` ${name}` : ""}`;
  if (about) { const i = await one(env, "select i.*, s.name site, s.private from issues i join sites s on s.id = i.site_id where i.id = ?", about); if (i) { const say = i.state !== "open" ? `${hi}. ${i.site} is fine again. ${issueNow(i)}` : `${hi}, it's about ${i.site}. ${issueNow(i)} It started ${plural(Math.max(1, Math.round((now - i.first_at) / 60000)), "minute")} ago. Shall I take a look?`; await run(env, "insert into chats (role, text, at, free) values ('fella', ?, ?, 1)", say, now); return say; } }
  const down = await all(env, "select name from sites where state = 'down'"), open = (await one<{ n: number }>(env, "select count(*) n from issues where state = 'open'"))!.n, msg = (await one<{ n: number }>(env, "select count(*) n from events where read = 0 and kind in ('message', 'request') and at > ?", now - 7 * DAY))!.n, h = local(now, (await settings(env)).tz).hour;
  return down.length ? `${hi}. ${down.map((s) => s.name).join(" and ")} ${down.length > 1 ? "are" : "is"} down right now. Want me to look?` : msg ? `${hi}. You've got ${plural(msg, "new message")} waiting. What do you need?` : open ? `${hi}. Everything's up, but ${plural(open, "thing needs", "things need")} a look. What do you need?` : `${hi}${h < 12 ? ", good morning" : ""}. Everything's running fine. What do you need?`;
}
/** Tries each part once after an update, so a fault shows in the log before it shows in a call. */
export async function tryVoice(env: Env): Promise<string> {
  const out: string[] = []; for (const w of ["good", "plain"] as const) { const t0 = Date.now(), r = await speak(env, "Hi, it's Fella. Everything is running fine.", w); out.push(r ? `${w} ${r.type} ${r.data.length} bytes ${Date.now() - t0} ms` : `${w} failed`); if (r && env.AI) try { const h = await env.AI.run("@cf/openai/whisper-large-v3-turbo", { audio: b64(r.data), language: "en" }); out.push(`heard "${short(h?.text, 80)}"`); } catch (e) { out.push(`hearing failed ${String(e).slice(0, 80)}`); } } return out.join("; ");
}
