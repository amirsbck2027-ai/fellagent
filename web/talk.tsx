/** Talking to Fella next to the page: type, speak or point. It is the same conversation as on his own tab, and the same call. */
import { useEffect, useRef, useState } from "preact/hooks";
import { ArrowUp, Mic, MicOff, MousePointer2, Phone, PhoneOff, Square, X } from "lucide-preact";
import { api, toast, useLoad } from "./kit";
import { Card } from "./card";
import { Fella, type Feel } from "./fella";
import { useNow } from "./live";
import { Line, warm, wav } from "./line";
import { callHere, clock, useCall } from "./oncall";
import { mood, Trail } from "./screen";
const BARS = [9, 16, 24, 14, 28, 18, 10, 22, 30, 16, 8, 20, 26, 12, 18, 9, 14, 22, 11, 7];
const NOEARS = { t: "I can't hear you yet", s: "Allow the microphone for Fella in your phone's settings. Typing works now." };

export function CallButton() { const c = useCall(); return c ? <button class="rb red" aria-label="End the call" onClick={c.end}><PhoneOff size={21} /></button> : <button class="rb go" aria-label="Call Fella" onClick={callHere}><Phone size={21} /></button>; }

export function TalkBar({ pointing, point, col }: { pointing: boolean; point: (on: boolean) => void; col?: boolean }) {
  const live = useNow(), { now } = live, call = useCall(), { d, load } = useLoad("chat"), [text, setText] = useState(""), [mine, setMine] = useState(""), [rec, setRec] = useState(false), [words, setWords] = useState(""), [sending, setSending] = useState(false), [note, setNote] = useState<{ t: string; s: string } | null>(null);
  const line = useRef<Line | null>(null), wave = useRef<HTMLSpanElement>(null), got = useRef(""), wait = useRef<Promise<void>>(Promise.resolve()), room = useRef<HTMLDivElement>(null);
  const chat: any[] = d?.chat ?? [], last = chat.at(-1), start = useRef<number | null>(null); if (start.current === null && d) start.current = last?.id ?? 0; const busy = !!mine || now.busy, was = useRef(false);
  useEffect(() => { if (was.current && !now.busy) void load().then(() => setMine("")); was.current = now.busy; }, [now.busy]);
  useEffect(() => { if (!mine || live.on) return; const id = setInterval(() => void load(), 2500); return () => clearInterval(id); }, [mine, live.on]); useEffect(() => { if (mine && !now.busy && last?.role === "fella" && last.id !== start.current && !live.on) setMine(""); }, [last?.id]);
  const send = async (q: string) => { q = q.trim(); if (!q) return; point(false); if (call?.on) { setText(""); return call.ask(q); } if (busy) return; setText(""); setMine(q); try { const r = await api("chat", { text: q }); if (!r.busy) { await load(); setMine(""); } else live.point(null); } catch (e) { toast((e as Error).message); setText(q); setMine(""); } };
  /* Speaking: what you say is turned into words piece by piece, and nothing is sent until you tap send. */
  const quit = () => { line.current?.close(); line.current = null; setRec(false); setSending(false); };
  const hear = (p: Float32Array[]) => { wait.current = wait.current.then(async () => { const r: any = await fetch("/api/voice/hear", { method: "POST", headers: { "content-type": "audio/wav" }, body: wav(p) }).then((x) => x.json()).catch(() => ({ error: "I lost you for a second. Say that again?" })); if (r.out) { setNote({ t: "I've done my listening for today", s: "Typing still works." }); quit(); } else if (r.error) toast(r.error); else if (r.text) setWords((got.current = `${got.current} ${r.text}`.trim())); }); };
  const speak = async () => { warm(); setNote(null); setWords((got.current = "")); wait.current = Promise.resolve(); setRec(true); const l = (line.current = new Line(() => {}, hear)); try { await l.connect(); if (line.current !== l) return l.close(); l.open = true; } catch (e) { if (line.current !== l) return; const n = (e as Error).name; quit(); setNote(n === "NotAllowedError" ? NOEARS : { t: "I can't hear you here", s: n === "NotFoundError" ? "This device has no microphone. Typing works." : "Typing works now." }); } };
  const say = async () => { if (sending) return; setSending(true); line.current?.finish(); await wait.current; const q = got.current; quit(); setWords(""); if (q) void send(q); else toast("I didn't catch that. Try again."); };
  useEffect(() => () => { line.current?.close(); line.current = null; }, []); useEffect(() => { if (call) { if (rec) quit(); setNote(null); } }, [!!call]);
  useEffect(() => { if (!rec) return; let raf = 0, v = 0; const f = () => { v += (Math.min(1, (line.current?.mine ?? 0) * 9) - v) * 0.3; wave.current?.style.setProperty("--lv", v.toFixed(3)); raf = requestAnimationFrame(f); }; f(); const id = setTimeout(() => void say(), 60000); return () => { cancelAnimationFrame(raf); clearTimeout(id); }; }, [rec]);
  const deal = call ? call.deal : last?.card?.state === "waiting" && !busy ? last.card : null, shut = call?.phase === "no" ? { t: "I can't hear you yet", s: call.why.replace("I can't hear you yet. ", "") } : note, his = call?.on ? call.line : !busy && last?.role === "fella" && last.id !== start.current ? last.text : "";
  const feel: Feel = shut ? "worry" : call ? call.feel : rec ? "listen" : pointing || live.pt || deal ? "point" : busy ? (mood(now) === "rest" ? "think" : mood(now)) : text ? "listen" : "rest";
  useEffect(() => { const e = room.current; if (e) e.scrollTop = e.scrollHeight; });
  return <div class={`xbar ${col ? "col" : ""} ${deal ? "asks" : ""}`}>
    {col && call?.on && <div class="xon"><b class="num">On a call, {clock(call.sec)}</b><button aria-label={call.mute ? "Unmute" : "Mute"} aria-pressed={call.mute} disabled={call.deaf} onClick={call.hush}>{call.mute ? <MicOff size={20} /> : <Mic size={20} />}</button><button class="red" aria-label="End the call" onClick={call.end}><PhoneOff size={20} /></button></div>}
    {col && <div class="xfl" ref={room}>{chat.slice(-14).map((c) => c.text && <p key={c.id} class={c.role === "me" ? "say-me" : "say-f"}>{c.text}</p>)}{mine && last?.text !== mine && <p class="say-me">{mine}</p>}{call?.on && his && last?.text !== his && <p class="say-f">{his}</p>}</div>}
    <div class="xup">{shut ? <div class="xnote" role="status"><MicOff size={22} /><div><b>{shut.t}</b>{shut.s}{call && <span class="two"><button class="btn sm" onClick={call.again}>Try again</button><button class="btn ghost sm" onClick={call.end}>Not now</button></span>}</div></div>
      : deal ? <Card c={deal} then={async () => { if (call) await call.settled(deal.id); else await load(); }} />
      : rec && words ? <p class="xtext" aria-live="polite">{words}</p>
      : now.busy && !call ? <Trail now={now} max={3} /> : !col && his ? <p class="xhis" aria-live="polite">{his}</p> : !col && mine ? <p class="xhis me">{mine}</p> : null}</div>
    <span class="sit" aria-hidden="true"><Fella size={76} feel={feel} live={!pointing} /></span>
    {rec ? <div class="xbox rec"><span class="xwave" ref={wave} role="img" aria-label="Listening">{BARS.map((h, i) => <i key={i} style={{ height: h }} />)}</span><button aria-label="Cancel" onClick={() => { quit(); setWords(""); }}><X size={22} /></button><button class="k" aria-label="Send" disabled={sending} onClick={say}><ArrowUp size={22} /></button></div>
      : <form class="xbox" onSubmit={(e) => { e.preventDefault(); void send(text); }}><textarea rows={1} aria-label="Tell Fella what to change" placeholder={pointing ? "Tap something on the page" : live.pt ? "What about this?" : note ? "Type it instead" : busy ? "I'm on it" : call ? "Say it or type it" : "Tell me what to change"} enterkeyhint="send" value={text} onInput={(e) => setText(e.currentTarget.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); void send(text); } }} />
        <button type="button" class={pointing || live.pt ? "on" : ""} aria-label="Point at something" aria-pressed={pointing} onClick={() => point(!(pointing || live.pt))}><MousePointer2 size={21} /></button>
        {text.trim() ? <button class="k" aria-label="Send" disabled={busy && !call} onPointerDown={(e) => e.preventDefault()}><ArrowUp size={22} /></button> : call?.on ? <button type="button" class={`k ${call.mute ? "off" : ""}`} aria-label={call.mute ? "Unmute" : "Mute"} aria-pressed={call.mute} disabled={call.deaf} onClick={call.hush}>{call.mute ? <MicOff size={21} /> : <Mic size={21} />}</button> : busy ? <button type="button" class="k" aria-label="Stop" onClick={() => live.send({ t: "stop" })}><Square size={16} fill="currentColor" /></button> : <button type="button" class="k" aria-label="Speak" disabled={!!call} onClick={speak}><Mic size={22} /></button>}</form>}
  </div>;
}
