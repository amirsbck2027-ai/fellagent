import type { ComponentChildren } from "preact";
import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import { ArrowUp, ChevronRight, FileSpreadsheet, Globe, HeartPulse, Phone, Plus, ScanSearch, Square, Trash2 } from "lucide-preact";
import { api, go, IB, link, Page, Shot, Sheet, sure, toast, useLoad, Wait, Fav } from "./kit";
import { Card } from "./card";
import { callHim } from "./call";
import { Eyes, Fella, type Feel } from "./fella";
import { Chip, Files, upload, type F } from "./files";
import { useNow } from "./live";
import { useSpot } from "./nav";
import { LiveCard, LiveView, mood, Trail } from "./screen";

/** Web addresses in an answer can be tapped. */
const Words = ({ t }: { t: string }) => <>{t.split(/(\s+)/).map((w, i): ComponentChildren => { const m = /^(https:\/\/[^\s<>"]+?)([.,)]*)$/.exec(w); return m ? <span key={i}><a href={m[1]} target="_blank" rel="noopener">{m[1].replace(/^https:\/\/(www\.)?/, "").slice(0, 44)}</a>{m[2]}</span> : w; })}</>;
function Did({ l }: { l: string[] }) { const [open, set] = useState(false); if (!l.length) return null; return <div class="did"><button aria-expanded={open} onClick={() => set(!open)}><ChevronRight size={16} class={open ? "dn" : ""} />{l.length === 1 ? l[0] : `${l[0]}, and ${l.length - 1} more`}</button>{open && l.length > 1 && <ol>{l.map((s, i) => <li key={i}>{s}</li>)}</ol>}</div>; }
/** What an answer is about, one tap away: the site, the message or the problem he just mentioned. */
const Refs = ({ l }: { l: any[] }) => <div class="refs">{l.map((r) => <a key={r.to} {...link(r.to)}>{r.light ? <Eyes l={r.light} size={26} /> : <Fav id={r.pic} name={r.say} size={26} />}<span>{r.say}</span><ChevronRight size={16} /></a>)}</div>;
export function Opener({ d, close, open }: { d: any; close: () => void; open: (site: string, login?: string) => Promise<void> }) {
  return <Sheet tall close={close}>{(shut) => <><h2 class="h2">Open a site</h2><div class="pick">{d.sites.map((s: any) => <div key={s.id}><button class="pp" aria-label={`Open ${s.name} as a visitor`} onClick={() => shut(() => open(s.id))}><Shot id={s.pic} name={s.name} /></button><div><b>{s.name}</b><div class="wrap"><button onClick={() => shut(() => open(s.id))}>Visitor</button>{d.logins.filter((l: any) => l.site_id === s.id).map((l: any) => <button key={l.id} onClick={() => shut(() => open(s.id, l.id))}>{l.role}</button>)}<button class="q" aria-label={`Add a login for ${s.name}`} onClick={() => shut(() => go(`/site/${s.id}/logins`))}><Plus size={18} /></button></div></div></div>)}</div></>}</Sheet>;
}
/** The answer as it is being written. It goes straight onto the page, so the rest of the chat isn't drawn again for every word. */
function Stream({ grew, on }: { grew: () => void; on: (yes: boolean) => void }) {
  const { words } = useNow(), el = useRef<HTMLDivElement>(null), was = useRef(false);
  useEffect(() => { const w = words.current, f = (t: string) => { if (!el.current) return; el.current.textContent = t; if (!!t !== was.current) { was.current = !!t; on(!!t); } if (t) grew(); }; f(w.t); w.f.add(f); return () => { w.f.delete(f); on(false); }; }, []);
  return <div class="say-f live0" ref={el} />;
}
const IDEAS = [[HeartPulse, "How is everything?", "broke"], [ScanSearch, "Check a site", ""], [Globe, "What needs me today?", "today"], [FileSpreadsheet, "Make a price list", ""]] as const;
export function Ask() {
  const { d, err, load, set } = useLoad("chat"), { q: query, shown } = useSpot(), [text, setText] = useState(""), [mine, setMine] = useState(false), [typing, setTyping] = useState(false), [talking, setTalking] = useState(false), [tray, setTray] = useState<(F & { busy?: boolean; k: string })[]>([]), [pick, setPick] = useState(false), [glad, setGlad] = useState(false), [over, setOver] = useState(false), file = useRef<HTMLInputElement>(null), box = useRef<HTMLTextAreaElement>(null);
  const live = useNow(), { now } = live, busy = mine || now.busy, tabs = now.tabs.length > 0, chat: any[] = d?.chat ?? [], n = chat.length, seen = useRef<number | null>(null); if (seen.current === null && d) seen.current = n; const [wide, setWide] = useState(innerWidth >= 1180);
  useEffect(() => { const f = () => setWide(innerWidth >= 1180); addEventListener("resize", f); return () => removeEventListener("resize", f); }, []);
  useEffect(() => { if (d?.live && !live.on) live.set(d.live); }, [d]); const was = useRef(false); useEffect(() => { if (was.current && !now.busy) void load().then(() => setMine(false)); was.current = now.busy; }, [now.busy]);
  useEffect(() => { if (!mine || live.on) return; const id = setInterval(() => void load(), 2500); return () => clearInterval(id); }, [mine, live.on]); useEffect(() => { if (mine && !live.on && d && !d.live?.busy && chat.at(-1)?.role === "fella") setMine(false); }, [d]);
  /** The chat stays at the newest words, whatever grows: an answer being written, a step, a picture arriving, the keyboard. Only your own finger can take it away from there, and sending something brings it back. */
  const near = useRef(true), hand = useRef(false), room = useRef<HTMLDivElement>(null), down = () => { const s = room.current?.closest<HTMLElement>(".scr"); if (s && near.current && !hand.current) s.scrollTop = s.scrollHeight; };
  useEffect(() => { const s = room.current?.closest<HTMLElement>(".scr"); if (!s) return; let late: any = 0; const at = () => s.scrollHeight - s.clientHeight - s.scrollTop < 60, touch = () => { hand.current = true; clearTimeout(late); }, let1 = () => { clearTimeout(late); late = setTimeout(() => { hand.current = false; near.current = at(); down(); }, 900); }, move = () => { if (hand.current) near.current = at(); else if (at()) near.current = true; }, wheel = () => { touch(); let1(); };
    s.addEventListener("touchstart", touch, { passive: true }); s.addEventListener("touchend", let1); s.addEventListener("touchcancel", let1); s.addEventListener("wheel", wheel, { passive: true }); s.addEventListener("scroll", move, { passive: true }); const ro = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(down); ro?.observe(room.current!); ro?.observe(s); return () => { clearTimeout(late); ro?.disconnect(); s.removeEventListener("touchstart", touch); s.removeEventListener("touchend", let1); s.removeEventListener("touchcancel", let1); s.removeEventListener("wheel", wheel); s.removeEventListener("scroll", move); }; }, []);
  useLayoutEffect(() => { down(); }); useEffect(() => { if (shown) { near.current = true; down(); } }, [shown]);
  useEffect(() => { if (n > (seen.current ?? n) && chat.at(-1)?.role === "fella") { setGlad(true); const id = setTimeout(() => setGlad(false), 1500); return () => clearTimeout(id); } }, [n, busy]);
  useEffect(() => { const q = query.get("q"); if (q) { go("/ask", true); setText(q); box.current?.focus(); } }, [query]);
  const add = (l: Iterable<File>) => { for (const f of [...l].slice(0, 8 - tray.length)) { const k = Math.random().toString(36); setTray((t) => [...t, { k, id: "", name: f.name || "Picture.png", type: f.type, size: f.size, busy: true }]); upload(f).then((r) => setTray((t) => t.map((x) => (x.k === k ? { ...r, k } : x))), (e) => { toast(e.message); setTray((t) => t.filter((x) => x.k !== k)); }); } };
  /** Buttons say exactly what they want, so code answers them for free. Anything typed goes to his head. */
  const up = tray.some((f) => f.busy), send = async (q: string, chip = "") => {
    q = q.trim(); const files = tray.filter((f) => f.id); if ((!q && !files.length) || busy || up) return; near.current = true; hand.current = false; setText(""); setTray([]); setMine(true); set({ ...d, chat: [...chat, { id: `t${Date.now()}`, role: "me", text: q, files, steps: [] }] });
    try { const r = await api("chat", { text: q, chip, files: files.map((f) => f.id) }); if (!r.busy) { await load(); setMine(false); } } catch (e) { toast((e as Error).message); setText(q); setTray(files.map((f) => ({ ...f, k: f.id }))); setMine(false); await load(); }
  };
  const last = chat.at(-1), feel: Feel = talking ? "speak" : busy ? (mood(now) === "rest" ? "think" : mood(now)) : last?.card?.state === "failed" ? "worry" : glad ? "happy" : typing || text ? "listen" : "rest", first = d?.sites?.[0]?.name, blank = !!d && !n && !busy;
  const tap = (l: string, chip: string) => l === "Check a site" ? setPick(true) : void send(l === "Make a price list" ? "Make a price list I can send" : l, chip);
  const foot = <div class="ask">{tray.length > 0 && <div class="tray">{tray.map((f) => <Chip key={f.k} f={f} busy={f.busy} onDrop={() => setTray((t) => t.filter((x) => x.k !== f.k))} />)}</div>}{tray.length > 0 && <p class="note">DeepSeek reads what you attach. Leave out students' and customers' private details.</p>}
    {!blank && <span class="sits"><Fella size={70} feel={feel} live onTap={() => {}} /></span>}
    <form onSubmit={(e) => { e.preventDefault(); send(text); }}>{d?.hands && <><input ref={file} type="file" multiple hidden onChange={(e) => { add(e.currentTarget.files ?? []); e.currentTarget.value = ""; }} /><button type="button" class="plus" aria-label="Attach a file" onClick={() => file.current?.click()}><Plus size={23} /></button></>}
      <textarea ref={box} rows={1} aria-label="Ask something" placeholder="Tell me anything" enterkeyhint="send" value={text} onInput={(e) => setText(e.currentTarget.value)} onPaste={(e) => { const f = [...(e.clipboardData?.files ?? [])]; if (f.length) { e.preventDefault(); add(f); } }} onFocus={() => setTyping(true)} onBlur={() => setTyping(false)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(text); } }} />
      {busy && d?.hands ? <button type="button" class="go stop" aria-label="Stop" onClick={() => live.send({ t: "stop" })}><Square size={16} fill="currentColor" /></button> : !text.trim() && !tray.length && d?.hands ? <button type="button" class="go mic" aria-label="Call Fella" onClick={callHim}><Phone size={20} /></button> : <button class="go" aria-label="Send" disabled={(!text.trim() && !tray.length) || busy || up} onPointerDown={(e) => e.preventDefault()}><ArrowUp size={22} /></button>}</form></div>;
  return <><Page tab k={`chat0 ${blank ? "blank0" : ""}`} title={blank ? "What shall I do?" : "Fella"} lead={blank ? "" : busy ? now.say || "Thinking" : "Here"} foot={foot} right={<>{d?.hands && d.sites.length > 0 && <IB icon={Globe} label="Open a site" onClick={() => setPick(true)} />}{n > 0 && <IB icon={Trash2} label="Clear the chat" onClick={async () => { if (await sure({ title: "Clear this chat?", body: "Your sites, files and what I've learned stay as they are.", yes: "Clear it", danger: true })) { await api("chat/clear", {}); seen.current = 0; await load(); } }} />}</>}>
    <div ref={room} class={`desk ${tabs && wide ? "duo" : ""}`} onDragOver={(e) => { if (e.dataTransfer?.types.includes("Files")) { e.preventDefault(); setOver(true); } }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); if (e.dataTransfer) add(e.dataTransfer.files); }}>
      {over && <div class="drop"><Fella size={120} feel="carry" />Drop it here</div>}
      {!d ? <Wait err={err} /> : <div class="talk" aria-live="polite">
        {blank && <div class="tiles">{IDEAS.map(([I, l, chip]) => <button key={l} onClick={() => tap(l, chip)}><I size={24} strokeWidth={2} />{l === "Check a site" && first ? "Look at a site" : l}</button>)}</div>}
        {chat.map((c, i) => { const fresh = i >= (seen.current ?? 0); return <div key={c.role === "me" ? `m${i}` : c.id} class={`turn ${c.role === "me" ? "me" : "fella0"} ${fresh ? "new" : ""}`}>{c.steps.length > 0 && <Did l={c.steps} />}{c.role === "me" && c.files.length > 0 && <Files list={c.files} />}{c.text && <div class={c.role === "me" ? "say-me" : "say-f"}><Words t={c.text} /></div>}{c.role !== "me" && c.files.length > 0 && <Files list={c.files} />}{c.card && <Card c={c.card} then={load} />}{c.refs?.length > 0 && !c.card && <Refs l={c.refs} />}</div>; })}
        {busy && (tabs && !wide ? <LiveCard /> : now.steps.length > 0 && !talking ? <div class="doing"><Trail now={{ ...now, steps: now.steps.at(-1) === now.say ? now.steps : [...now.steps, now.say || "Thinking"] }} /></div> : null)}{busy && shown && <Stream grew={down} on={setTalking} />}
        {!busy && n > 0 && !tray.length && !text && last?.card?.state !== "waiting" && last?.next?.length > 0 && <div class="nexts">{last.next.map((q: string) => <button key={q} onClick={() => send(q)}>{q}</button>)}</div>}
      </div>}
      {wide && tabs && <LiveView side add={() => setPick(true)} />}
    </div></Page>
    {pick && d && <Opener d={d} close={() => setPick(false)} open={async (site, login) => { setPick(false); setMine(true); try { await api("open", { site, login }); } catch (e) { toast((e as Error).message); } setMine(false); }} />}</>;
}
