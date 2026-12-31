/** A call with Fella: he hears you, answers aloud, works on your sites while you talk, and stops when you cut in. */
import { useEffect, useRef, useState } from "preact/hooks";
import { ChevronDown, Keyboard, Maximize2, MousePointer2, Plus, Mic, MicOff, Phone, PhoneOff, ArrowUp } from "lucide-preact";
import { api, back, Btn, go, toast, useLoad } from "./kit";
import { Card } from "./card";
import { Fella, type Feel } from "./fella";
import { useNow, useWatch } from "./live";
import { clock, setCall } from "./oncall";
import { isNo, isYes } from "./yes";
import { Line, ringtone, warm, wav } from "./line";
import { mood as doing, Peek, Win } from "./screen";
import { hour, Sky } from "./sky";

type Phase = "ring" | "join" | "hear" | "you" | "think" | "talk" | "no" | "bye";
const cut = (t: string) => { const l = t.replace(/\s*\n+\s*/g, " ").match(/[^.!?]+(?:[.!?]+(?=\s|$)|$)|[.!?]+/g)?.map((x) => x.trim()).filter(Boolean) ?? [], out: string[] = []; for (const s of l) { if (out.length && (out[out.length - 1].length < 24 || s.length < 12)) out[out.length - 1] += ` ${s}`; else out.push(s); } return out.slice(0, 8); };
const nap = (ms: number) => new Promise((r) => setTimeout(r, ms));
const SAY: Record<Phase, string> = { ring: "Fella is calling", join: "Connecting", hear: "Listening", you: "Listening", think: "Thinking", talk: "", no: "", bye: "Call ended" };

/** Colours what lies behind the page, because an iPhone shows a strip of it under a full screen. */
export function useBehind(on: boolean, color: string) { useEffect(() => { if (!on) return; const l = [document.documentElement, document.body], m = [...document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')], was = m.map((x) => x.content); for (const x of l) x.style.background = color; m.forEach((x) => { x.content = color; }); return () => { for (const x of l) x.style.background = ""; m.forEach((x, i) => { x.content = was[i]; }); }; }, [on, color]); }

/** Holds the call, so it carries on while you look at other pages. */
export function CallHost({ path }: { path: string }) {
  const [on, set] = useState<{ k: number; about: number; now: boolean } | null>(null), { ring, quiet } = useNow(); useEffect(() => { if (path === "/talk" && !on) { const q = new URLSearchParams(location.search); set({ k: Date.now(), about: Number(q.get("about")) || 0, now: q.has("now") }); } }, [path]);
  useEffect(() => { if (on && ring) { toast(ring.say); quiet(); } }, [ring, !!on]); useEffect(() => { const f = () => set((o) => o ?? { k: Date.now(), about: 0, now: false }); addEventListener("call-here", f); return () => removeEventListener("call-here", f); }, []);
  return on ? <Call key={on.k} about={on.about} at={on.now} mini={path !== "/talk"} beside={path === "/live"} gone={() => set(null)} /> : <Incoming />;
}
function Call({ about, at: straight, mini, beside, gone }: { about: number; at: boolean; mini: boolean; /** The live page shows the call itself. */ beside: boolean; gone: () => void }) {
  const home = useLoad("home").d, live = useNow(), { now } = live, [aim, setAim] = useState(false), chat = useLoad("chat");
  const [phase, setPhase] = useState<Phase>(about && !straight ? "ring" : "join"), [said, setSaid] = useState(""), [his, setHis] = useState(""), [sec, setSec] = useState(0), [mute, setMute] = useState(false), [type, setType] = useState(false), [text, setText] = useState(""), [card, setCard] = useState<number | null>(null), [why, setWhy] = useState(""), [deaf, setDeaf] = useState(false);
  const el = useRef<HTMLDivElement>(null), box = useRef<HTMLInputElement>(null), S = useRef({ gen: 0, phase, mute: false, work: false, deaf: false, last: Date.now(), over: false, mini, card: 0, cut: false, twice: 0 }), line = useRef<Line | null>(null), st = S.current; st.mini = mini;
  const to = (p: Phase) => { st.phase = p; if (["hear", "you", "talk"].includes(p)) st.last = Date.now(); setPhase(p); }, still = (g: number) => g === st.gen && !st.over;
  const ears = () => { if (line.current) line.current.open = !st.mute && !st.deaf && !st.over && (["hear", "you", "talk"].includes(st.phase) || (st.phase === "think" && st.work)); };
  /** Says something a sentence at a time. The next one is fetched while the first is playing. */
  const say = async (t: string, g: number) => {
    const l = cut(t), get = (s: string) => fetch("/api/voice/say", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: s }) }).then((r) => (r.headers.get("content-type")?.startsWith("audio/") ? r.arrayBuffer() : null)).catch(() => null); if (!l.length) return; let next = get(l[0]);
    for (let i = 0; i < l.length && still(g); i++) { const a = await next; if (i + 1 < l.length) next = get(l[i + 1]); if (!still(g)) return; setHis(l[i]); to("talk"); ears(); try { if (a) await line.current!.play(a); else await line.current!.aloud(l[i]); } catch { if (still(g)) await line.current!.aloud(l[i]); } }
  };
  const rest = (g: number) => { if (!still(g)) return; to("hear"); ears(); };
  /** Settles the card on screen, by a tap or by voice, and says how it went. */
  const settle = async (id: number, g: number, yes?: boolean) => {
    st.card = 0; st.twice = 0; setHis(""); to("think"); let say1 = ""; if (yes !== undefined) try { const r = await api(`action/${id}`, { yes }); say1 = yes ? r.result : ""; } catch (e) { say1 = (e as Error).message; }
    const c = await api("chat").then((r) => r.chat.findLast?.((x: any) => x.card?.id === id)?.card).catch(() => null); setCard(null); void chat.load(); await say(c?.state === "no" ? "Okay, I won't." : c?.result || say1 || "Done.", g); rest(g);
  };
  const ask = async (t: string | null, g: number) => {
    if (t !== null && st.card) {
      const id = st.card, y = isYes(t), n = isNo(t), cut = st.cut; st.cut = false; setSaid(t); if (n) return settle(id, g, false);
      if (y) { const x = (await api("chat").catch(() => null))?.chat.findLast?.((c: any) => c.card?.id === id)?.card; if (!still(g)) return; if (x?.state === "waiting") { const live = ["live", "rollback", "redeploy"].includes(x.type); if (cut) { await say("Was that a yes?", g); return rest(g); } if (live && st.twice !== id) { st.twice = id; await say("This changes the live site for everyone. Say yes again and I'll do it.", g); return rest(g); } return settle(id, g, true); } st.card = 0; setCard(null); }
      else if (/^(ok|okay)[.!]?$/i.test(t.trim())) { await say("Is that a yes or a no?", g); return rest(g); } st.twice = 0;
    }
    if (t !== null) { setSaid(t); setHis(""); if (/^(ok(ay)?[, .]*|thanks[, .]*|thank you[, .]*)*(bye|goodbye|hang up|that's all|talk later)\b/i.test(t)) { await say("Okay, bye.", g); return end(); } } to("think"); st.work = false; ears(); let told = 0;
    try {
      let r = await api("voice/talk", t === null ? {} : { text: t }); while (r.later && still(g)) { st.work = true; ears(); if (told % 3 === 0) { await say(told ? "Still on it." : "Let me have a look.", g); if (!still(g)) break; to("think"); ears(); } told++; r = await api("voice/talk", {}); } if (!still(g)) return; st.work = false;
      if (r.card) { st.card = r.card; setCard(r.card); void chat.load(); } if (r.say) await say(r.card ? `${r.say.replace(/\s*(shall|should|want me to|do you want)[^.!?]*\?$/i, "")} Yes or no?` : r.say, g);
    } catch (e) { if (still(g)) await say((e as Error).message, g); } rest(g);
  };
  const heard = async (p: Float32Array[]) => {
    const g = ++st.gen, long = st.work; to("think"); st.work = long; ears();
    try { const r: any = await fetch("/api/voice/hear", { method: "POST", headers: { "content-type": "audio/wav" }, body: wav(p) }).then((x) => x.json()); if (!still(g)) return; if (r.error) throw new Error(r.error); if (r.out) { st.deaf = true; setDeaf(true); setType(true); ears(); return rest(g); }
      if (!r.text) return long ? void ask(null, g) : rest(g); await ask(r.text, g); } catch { if (still(g)) { setHis("I lost you for a second. Say that again?"); rest(g); } }
  };
  const begin = async () => {
    warm(); to("join"); setWhy(""); line.current?.close(); const l = (line.current = new Line(() => { st.cut = st.phase === "talk"; if (st.phase === "talk") { st.gen++; l.hush(); } to("you"); setHis(""); }, (p) => void heard(p)));
    let ok = false; try { ok = await l.connect(); } catch (e) { if (st.over || l.dead) return; const n = (e as Error).name; setWhy(n === "NotAllowedError" ? "I can't hear you yet. Allow the microphone for this app, then try again." : n === "NotFoundError" ? "This device has no microphone. You can still type." : (e as Error).message); return to("no"); }
    if (l.dead || st.over) return; if (!ok) return to("ring"); try { (navigator as any).wakeLock?.request("screen").catch(() => {}); } catch {} const g = ++st.gen; const r = await api("voice" + (about ? `?about=${about}` : "")).catch(() => ({ say: "Hi. What do you need?" })); if (about) void api(`issue/${about}/seen`, {}).catch(() => {}); if (still(g)) { await say(r.say, g); rest(g); }
  };
  useEffect(() => { live.call(true); return () => { live.call(false); setCall(null); }; }, []);
  const end = () => { if (st.over) return; st.over = true; st.gen++; line.current?.close(); setPhase("bye"); setTimeout(() => { if (!st.mini) history.length > 1 && !about ? back() : go("/ask", true); gone(); }, st.mini ? 500 : 900); };
  const fold = () => (history.length > 1 && !about ? back() : go("/"));
  useEffect(() => { if (!mini) document.title = "Call · Fella"; else if (st.phase === "ring" || st.phase === "no") gone(); }, [mini]);
  useEffect(() => { if (st.phase === "join") void begin(); return () => { st.over = true; st.gen++; line.current?.close(); }; }, []);
  useEffect(() => { let raf = 0, v = 0; const f = () => { const l = line.current; if (l && el.current) { const x = Math.min(1, (st.phase === "talk" ? l.level() * 5 : st.phase === "hear" || st.phase === "you" ? l.mine * 7 : 0)); v += (x - v) * (x > v ? 0.5 : 0.16); el.current.style.setProperty("--lv", v.toFixed(3)); } raf = requestAnimationFrame(f); }; f(); return () => cancelAnimationFrame(raf); }, []);
  const on = !["ring", "join", "no", "bye"].includes(phase); useEffect(() => { if (!on) return; const id = setInterval(() => { setSec((n) => n + 1); if (!st.mute && st.phase === "hear" && !st.deaf && Date.now() - st.last > 150000) { const g = ++st.gen; void say("I'll hang up now. Call me any time.", g).then(end); } }, 1000); return () => clearInterval(id); }, [on]);
  useEffect(() => { const f = () => { if (!document.hidden && st.phase !== "ring") warm(); }; document.addEventListener("visibilitychange", f); return () => document.removeEventListener("visibilitychange", f); }, []);
  useEffect(() => { if (type && !mini) box.current?.focus(); }, [type, mini]);
  const deal = card ? chat.d?.chat.findLast?.((c: any) => c.card?.id === card)?.card : null, tab = on ? now.tabs.find((t) => t.id === now.on) ?? now.tabs[0] : undefined, bad = home?.sites.some((s: any) => s.state === "down"), sky = bad ? "storm" : hour();
  const feel: Feel = phase === "ring" ? "call" : phase === "no" ? "off" : phase === "bye" ? "wave" : phase === "think" || phase === "join" ? (st.work && doing(now) !== "rest" ? doing(now) : "think") : phase === "talk" ? "speak" : "listen";
  const line1 = phase === "think" && now.busy && now.say && now.say !== "Thinking" ? now.say : phase === "hear" && mute ? "You're muted" : phase === "hear" && deaf ? "Type to me" : SAY[phase];
  useBehind(!mini, BEHIND[sky]); const hush = () => { st.mute = !mute; setMute(!mute); ears(); },  wants = deal?.state === "waiting", out = !!tab?.asleep && now.left <= 0, tell = (t: string) => { line.current?.hush(); const g = ++st.gen; void ask(t, g); }, tapped = async (id: number) => { const g = ++st.gen; line.current?.hush(); await settle(id, g); };
  useWatch(live, tab && mini && !beside ? 1 : 0); const words = phase === "talk" && his ? his : phase === "no" ? why : phase === "hear" && his && !mute ? his : line1;
  useEffect(() => { setCall({ on, phase, sec, mute, deaf, said, line: words, why, feel, deal: wants ? deal : null, ask: tell, hush, end, again: () => void begin(), settled: tapped }); });
  if (mini && beside) return null;
  if (mini) return <div class={`cpill is-${phase} ${wants ? "wants" : ""}`} ref={el}><button class="cpo" aria-label="Back to the call" onClick={() => go("/talk")}>{tab ? <Peek tab={tab} /> : <span class="cpf"><i aria-hidden="true" /><Fella size={44} feel={feel} /></span>}<span class="dt"><b>{wants ? "Yes or no?" : phase === "talk" && his ? his : line1 || "Fella"}</b><small class="num">{phase === "bye" ? "" : clock(sec)}{wants ? `, ${deal.say}` : tab ? `, ${tab.name}` : ""}</small></span></button><button class={mute ? "on" : ""} aria-label={mute ? "Unmute" : "Mute"} aria-pressed={mute} disabled={!on || deaf} onClick={hush}>{mute ? <MicOff size={20} /> : <Mic size={20} />}</button><button class="red" aria-label="End the call" onClick={end}><PhoneOff size={20} /></button></div>;
  // With a page open, the page is the biggest thing on the call, also while he waits for a yes.
  if (tab) return <div class={`call1 withp is-${phase} ${type ? "typing1" : ""}`} ref={el}><div class="sky"><Sky mood={sky} quiet /></div>
    <div class="xtop"><b>{tab.name}</b><span class="num">{clock(sec)}</span><span class="sp" /><button class="rb" aria-label="Open the live page" onClick={() => go("/live")}><Maximize2 size={20} /></button><button class="rb" aria-label="Minimize the call" onClick={fold}><ChevronDown size={24} /></button></div>
    <Win key={tab.id} tab={tab} pointing={aim} done={() => setAim(false)} deal={wants ? deal : undefined} />
    <div class="xsay"><span class="xface"><Fella size={78} feel={wants || aim || live.pt ? "point" : out && phase === "hear" ? "sleep" : feel} /></span><p aria-live="polite" class={words.length > 90 ? "sm" : ""}>{said && phase !== "you" && !wants && <small>You: {said}</small>}{wants ? (phase === "talk" ? words : "Say yes, or tap it.") : live.pt && phase === "hear" ? "What about this?" : words}</p></div>
    {wants && <div class="csheet"><Card c={deal} then={() => tapped(deal.id)} /></div>}
    {type && <form class="ctype" onSubmit={(e) => { e.preventDefault(); const t = text.trim(); if (!t) return; setText(""); tell(t); }}><input ref={box} aria-label="Type to Fella" placeholder="Type to me" enterkeyhint="send" value={text} onInput={(e) => setText(e.currentTarget.value)} /><button aria-label="Send" disabled={!text.trim()} onPointerDown={(e) => e.preventDefault()}><ArrowUp size={22} /></button></form>}
    <footer class="xrow"><Round icon={mute ? MicOff : Mic} on={mute} label={mute ? "Unmute" : "Mute"} disabled={deaf} onClick={hush} />{out ? <Round icon={Plus} label="More time" onClick={() => go("/settings/browser")} /> : <Round icon={MousePointer2} on={aim || !!live.pt} label="Point" onClick={() => { if (aim || live.pt) { setAim(false); live.point(null); } else setAim(true); }} />}<Round icon={Keyboard} on={type} label="Type" onClick={() => setType(!type)} /><Round red icon={PhoneOff} label="End" onClick={end} /></footer>
  </div>;
  return <div class={`call1 is-${phase} ${deal ? "dealt" : ""} ${type ? "typing1" : ""}`} ref={el}><div class="sky"><Sky mood={sky} quiet /></div>
    {on && <button class="ib fold" aria-label="Minimize the call" onClick={fold}><ChevronDown size={28} /></button>}<header><b>{phase === "ring" ? "Fella" : on ? "Fella" : ""}</b><span class="num">{on ? clock(sec) : ""}</span></header>
    <div class="cbody"><div class="cface"><span class="puls" aria-hidden="true"><i /><i /><i /></span><Fella size={deal ? 118 : 224} feel={feel} /></div>
      <div class="cwords" aria-live="polite">{said && phase !== "you" && on && <p class="cme">{said}</p>}<p class={`chis ${his.length > 80 && phase !== "think" ? "sm" : ""}`} key={his || line1}>{phase === "talk" && his ? his.split(" ").map((w, i) => <span key={i} style={{ "--i": i }}>{w} </span>) : phase === "no" ? why : phase === "hear" && his && !mute ? his : line1}</p>{on && phase === "hear" && his && !mute && !deaf && <p class="cst">Listening</p>}</div></div>
    {deal && deal.state === "waiting" && <div class="csheet"><Card c={deal} then={() => tapped(deal.id)} /></div>}
    {type && on && <form class="ctype" onSubmit={(e) => { e.preventDefault(); const t = text.trim(); if (!t) return; setText(""); tell(t); }}><input ref={box} aria-label="Type to Fella" placeholder="Type to me" enterkeyhint="send" value={text} onInput={(e) => setText(e.currentTarget.value)} /><button aria-label="Send" disabled={!text.trim()} onPointerDown={(e) => e.preventDefault()}><ArrowUp size={22} /></button></form>}
    {phase === "ring" ? <footer><Round red icon={PhoneOff} label="Not now" onClick={() => { st.over = true; gone(); go(about ? `/alarm/${about}` : "/", true); }} /><Round green icon={Phone} label="Answer" onClick={() => void begin()} /></footer>
    : phase === "no" ? <footer class="col"><Btn kind="white" onClick={() => void begin()}>Try again</Btn><Btn kind="glassy" onClick={() => { gone(); go("/ask", true); }}>Type instead</Btn></footer>
    : <footer><Round icon={mute ? MicOff : Mic} on={mute} label={mute ? "Unmute" : "Mute"} disabled={!on || deaf} onClick={hush} /><Round red icon={PhoneOff} label="End" onClick={end} /><Round icon={Keyboard} on={type} label="Type" disabled={!on} onClick={() => setType(!type)} /></footer>}
  </div>;
}
const Round = ({ icon: I, label, onClick, red, green, on, disabled }: { icon: any; label: string; onClick: () => void; red?: boolean; green?: boolean; on?: boolean; disabled?: boolean }) => <button class={`rnd ${red ? "red" : green ? "green" : on ? "on" : ""}`} aria-pressed={red || green ? undefined : !!on} disabled={disabled} onClick={onClick}><span><I size={28} strokeWidth={2} /></span>{label}</button>;
/** What shows under each sky on an iPhone: the sky's lower colour, as dark as the screen is there. */
const BEHIND: Record<string, string> = { dawn: "#7e7062", day: "#6b7e92", dusk: "#7c6a5b", night: "#303a5a", storm: "#57636e", cloud: "#6c7883" };
export const callHim = () => { (document.activeElement as HTMLElement | null)?.blur?.(); warm(); go("/talk"); };

/** He rings here first when the app is already open. */
function Incoming() {
  const { ring, quiet } = useNow(); useEffect(() => { if (!ring) return; const stop = ringtone(), id = setTimeout(quiet, 35000); return () => { stop(); clearTimeout(id); }; }, [ring]); useBehind(!!ring, BEHIND.storm); if (!ring || location.pathname === "/talk") return null;
  return <div class="call1 is-ring" role="alertdialog" aria-label="Fella is calling"><div class="sky"><Sky mood="storm" quiet /></div><header><b>Fella</b><span>is calling</span></header><div class="cbody"><div class="cface"><span class="puls" aria-hidden="true"><i /><i /><i /></span><Fella size={224} feel="call" /></div><div class="cwords"><p class="chis">{ring.say}</p></div></div>
    <footer><Round red icon={PhoneOff} label="Not now" onClick={() => { quiet(); if (ring.issue) go(`/alarm/${ring.issue}`); }} /><Round green icon={Phone} label="Answer" onClick={() => { warm(); quiet(); go(`/talk?about=${ring.issue}&now=1`); }} /></footer></div>;
}
