import type { ComponentChildren } from "preact";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "preact/hooks";
import { ArrowUp, ChevronRight, FileSpreadsheet, Globe, Phone, Plus, ScanSearch, Square, Trash2, Users } from "lucide-preact";
import { api, go, IB, Page, Shot, sure, toast, useLoad, Wait } from "./kit";
import { Card } from "./card";
import { callHim } from "./call";
import { Fella, type Feel } from "./fella";
import { Chip, Files, upload, type F } from "./files";
import { useNow } from "./live";
import { LiveCard, LiveView, mood, Trail } from "./screen";

/** Web addresses in an answer can be tapped. Short new answers arrive a word at a time; long ones all at once, which phones draw more smoothly. */
function Words({ t, fresh }: { t: string; fresh: boolean }) { let n = 0; if (t.length > 420) fresh = false; return <>{t.split(/(\s+)/).map((w, i): ComponentChildren => { if (!w.trim()) return w; const m = /^(https:\/\/[^\s<>"]+?)([.,)]*)$/.exec(w), x = m ? <><a href={m[1]} target="_blank" rel="noopener">{m[1].replace(/^https:\/\/(www\.)?/, "").slice(0, 44)}</a>{m[2]}</> : w; return fresh ? <span class="wd" key={i} style={{ animationDelay: `${Math.min(n++ * 22, 1500)}ms` }}>{x}</span> : x; })}</>; }
function Did({ l }: { l: string[] }) { const [open, set] = useState(false); if (!l.length) return null; return <div class="did"><button aria-expanded={open} onClick={() => set(!open)}><ChevronRight size={16} class={open ? "dn" : ""} />{l.length === 1 ? l[0] : `${l[0]}, and ${l.length - 1} more`}</button>{open && l.length > 1 && <ol>{l.map((s, i) => <li key={i} style={{ "--i": i }}>{s}</li>)}</ol>}</div>; }
export function Opener({ d, close, open }: { d: any; close: () => void; open: (site: string, login?: string) => Promise<void> }) {
  const ref = useRef<HTMLDialogElement>(null); useEffect(() => { ref.current?.showModal(); }, []);
  return <dialog class="sheet tall" ref={ref} onCancel={(e) => { e.preventDefault(); close(); }} onClick={(e) => { if (e.target === ref.current) close(); }}><i class="grab" /><h2 class="h2">Open a site</h2><div class="pick">{d.sites.map((s: any, i: number) => <div key={s.id} style={{ "--i": i }}><button class="pp" aria-label={`Open ${s.name} as a visitor`} onClick={() => open(s.id)}><Shot id={s.pic} name={s.name} /></button><div><b>{s.name}</b><div class="wrap"><button onClick={() => open(s.id)}>Visitor</button>{d.logins.filter((l: any) => l.site_id === s.id).map((l: any) => <button key={l.id} onClick={() => open(s.id, l.id)}>{l.role}</button>)}<button class="q" aria-label={`Add a login for ${s.name}`} onClick={() => { close(); go(`/site/${s.id}/logins`); }}><Plus size={18} /></button></div></div></div>)}</div></dialog>;
}
export function Ask() {
  const { d, err, load, set } = useLoad("chat"), [text, setText] = useState(""), [mine, setMine] = useState(false), [typing, setTyping] = useState(false), [tray, setTray] = useState<(F & { busy?: boolean; k: string })[]>([]), [pick, setPick] = useState(false), [glad, setGlad] = useState(false), [over, setOver] = useState(false), file = useRef<HTMLInputElement>(null), box = useRef<HTMLTextAreaElement>(null);
  const live = useNow(), { now } = live, busy = mine || now.busy, tabs = now.tabs.length > 0, chat: any[] = d?.chat ?? [], n = chat.length, seen = useRef<number | null>(null); if (seen.current === null && d) seen.current = n; const [wide, setWide] = useState(innerWidth >= 1180);
  useEffect(() => { const f = () => setWide(innerWidth >= 1180); addEventListener("resize", f); return () => removeEventListener("resize", f); }, []);
  useEffect(() => { if (d?.live && !live.on) live.set(d.live); }, [d]); const was = useRef(false); useEffect(() => { if (was.current && !now.busy) void load().then(() => setMine(false)); was.current = now.busy; }, [now.busy]);
  useEffect(() => { if (!mine || live.on) return; const id = setInterval(async () => { await load(); }, 2500); return () => clearInterval(id); }, [mine, live.on]); useEffect(() => { if (mine && !live.on && d && !d.live?.busy && chat.at(-1)?.role === "fella") setMine(false); }, [d]);
  /** The chat stays at its end, also while an answer grows or he is working. Scrolling up to read lets go, and coming back down or sending something takes hold again. */
  const hold = useRef(true), feet = useRef<HTMLDivElement>(null), body = useRef<HTMLDivElement>(null), toEnd = () => scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" });
  useLayoutEffect(() => { if (hold.current) toEnd(); }, [d, busy, now.steps.length, now.say]);
  useEffect(() => {
    let y = scrollY, tall = document.documentElement.scrollHeight, finger = false; const root = document.documentElement, low = () => root.scrollHeight - innerHeight - scrollY < 60;
    const moved = () => { const h = root.scrollHeight; if (low()) hold.current = true; else if (scrollY < y - 2 && h >= tall) hold.current = false; y = scrollY; tall = h; }, follow = () => { root.style.setProperty("--askh", `${feet.current?.offsetHeight ?? 0}px`); if (hold.current && !finger) toEnd(); }, down = () => { finger = true; }, up = () => { finger = false; };
    const o = new ResizeObserver(follow); if (feet.current) o.observe(feet.current); if (body.current) o.observe(body.current); let id: any; const keys = () => { follow(); clearTimeout(id); id = setTimeout(follow, 120); }; follow(); addEventListener("scroll", moved, { passive: true }); addEventListener("keys", keys); addEventListener("touchstart", down, { passive: true }); addEventListener("touchend", up); addEventListener("touchcancel", up);
    return () => { o.disconnect(); clearTimeout(id); root.style.removeProperty("--askh"); removeEventListener("scroll", moved); removeEventListener("keys", keys); removeEventListener("touchstart", down); removeEventListener("touchend", up); removeEventListener("touchcancel", up); };
  }, []);
  useEffect(() => { if (n > (seen.current ?? n) && chat.at(-1)?.role === "fella") { setGlad(true); const id = setTimeout(() => setGlad(false), 2600); return () => clearTimeout(id); } }, [n, busy]);
  useEffect(() => { document.documentElement.classList.toggle("typing", typing && innerWidth < 900); return () => document.documentElement.classList.remove("typing"); }, [typing]);
  useEffect(() => { const q = new URLSearchParams(location.search).get("q"); if (q) { history.replaceState(history.state, "", "/ask"); setText(q); box.current?.focus(); } }, []);
  const add = (l: Iterable<File>) => { for (const f of [...l].slice(0, 8 - tray.length)) { const k = Math.random().toString(36); setTray((t) => [...t, { k, id: "", name: f.name || "Picture.png", type: f.type, size: f.size, busy: true }]); upload(f).then((r) => setTray((t) => t.map((x) => (x.k === k ? { ...r, k } : x))), (e) => { toast(e.message); setTray((t) => t.filter((x) => x.k !== k)); }); } };
  const up = tray.some((f) => f.busy), send = async (q: string) => {
    q = q.trim(); const files = tray.filter((f) => f.id); if ((!q && !files.length) || busy || up) return; hold.current = true; setText(""); setTray([]); setMine(true); set({ ...d, chat: [...chat, { id: `t${Date.now()}`, role: "me", text: q, files, steps: [] }] });
    try { const r = await api("chat", { text: q, files: files.map((f) => f.id) }); if (!r.busy) { await load(); setMine(false); } } catch (e) { toast((e as Error).message); setText(q); setTray(files.map((f) => ({ ...f, k: f.id }))); setMine(false); await load(); }
  };
  /** Drawn again only when the chat changes, not at every step he takes. */
  const turns = useMemo(() => chat.map((c, i) => { const fresh = i >= (seen.current ?? 0); return <div key={c.role === "me" ? `m${i}` : c.id} class={`turn ${c.role} ${fresh ? "new" : ""}`}>{c.steps.length > 0 && <Did l={c.steps} />}{c.role === "me" && c.files.length > 0 && <Files list={c.files} />}{c.text && <div class={c.role === "me" ? "say-me" : "say-f"}><Words t={c.text} fresh={fresh && c.role !== "me"} /></div>}{c.role !== "me" && c.files.length > 0 && <Files list={c.files} />}{c.card && <Card c={c.card} then={load} />}</div>; }), [d]);
  const last = chat.at(-1), feel: Feel = busy ? (mood(now) === "rest" ? "think" : mood(now)) : last?.card?.state === "failed" ? "worry" : glad ? "happy" : typing || text ? "listen" : "rest", first = d?.sites?.[0]?.name;
  const ideas = !d ? [] : [[ScanSearch, first ? `Open ${first} and check it works` : "", "Check a site"], [Globe, "What broke today?", "What broke today?"], [Users, "Who signed up this week?", "New sign-ups"], [FileSpreadsheet, "Make a price list I can send", "Make a price list"]].filter((x) => x[1]) as [any, string, string][];
  return <Page tab plain title="Ask" right={<>{d?.hands && d.sites.length > 0 && <IB icon={Globe} label="Open a site" onClick={() => setPick(true)} />}{n > 0 && <IB icon={Trash2} label="Clear the chat" onClick={async () => { if (await sure({ title: "Clear this chat?", body: "Your sites, files and records stay as they are.", yes: "Clear it", danger: true })) { await api("chat/clear", {}); seen.current = 0; await load(); } }} />}</>}>
    <div ref={body} class={`desk ${tabs && wide ? "duo" : ""}`} onDragOver={(e) => { if (e.dataTransfer?.types.includes("Files")) { e.preventDefault(); setOver(true); } }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); if (e.dataTransfer) add(e.dataTransfer.files); }}>
      {over && <div class="drop"><Fella size={120} feel="carry" />Drop it here</div>}
      {!d ? <Wait err={err} /> : <div class="talk" aria-live="polite">
        {!n && !busy && <div class="hi"><Fella size={190} feel={feel === "rest" ? "wave" : feel} onTap={() => {}} /><h1 class="title">What shall I do?</h1><div class="tiles">{ideas.map(([I, q, l], i) => <button key={l} style={{ "--i": i }} onClick={() => send(q)}><I size={24} strokeWidth={1.8} />{l}</button>)}</div></div>}
        {turns}
        {busy && tabs && !wide ? <LiveCard /> : busy ? <div class="doing"><Fella size={76} feel={feel} />{now.steps.length ? <Trail now={{ ...now, steps: now.steps.at(-1) === now.say ? now.steps : [...now.steps, now.say || "Thinking"] }} /> : <b key={now.say}>{now.say || "Thinking"}</b>}</div> : n > 0 && <div class="idle"><Fella size={64} feel={feel} onTap={() => {}} /></div>}
        {!busy && n > 0 && !tray.length && !text && last?.card?.state !== "waiting" && <div class="chips">{ideas.map(([, q, l], i) => <button key={l} style={{ "--i": i }} onClick={() => send(q)}>{l}</button>)}</div>}
      </div>}
      {wide && tabs && <LiveView side add={() => setPick(true)} />}
    </div>
    <div class="ask" ref={feet}>{tray.length > 0 && <div class="tray">{tray.map((f) => <Chip key={f.k} f={f} busy={f.busy} onDrop={() => setTray((t) => t.filter((x) => x.k !== f.k))} />)}</div>}{tray.length > 0 && <p class="note">DeepSeek reads what you attach. Leave out students' and customers' private details.</p>}
      <form onSubmit={(e) => { e.preventDefault(); send(text); }}>{d?.hands && <><input ref={file} type="file" multiple hidden onChange={(e) => { add(e.currentTarget.files ?? []); e.currentTarget.value = ""; }} /><button type="button" class="plus" aria-label="Attach a file" onClick={() => file.current?.click()}><Plus size={23} /></button></>}
        <textarea ref={box} rows={1} aria-label="Ask something" placeholder="Ask or tell me anything" enterkeyhint="send" value={text} onInput={(e) => setText(e.currentTarget.value)} onPaste={(e) => { const f = [...(e.clipboardData?.files ?? [])]; if (f.length) { e.preventDefault(); add(f); } }} onFocus={() => setTyping(true)} onBlur={() => setTyping(false)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(text); } }} />
        {busy && d?.hands ? <button type="button" class="go stop" aria-label="Stop" onClick={() => live.send({ t: "stop" })}><Square size={16} fill="currentColor" /></button> : !text.trim() && !tray.length && d?.hands ? <button type="button" class="go mic" aria-label="Call Fella" onClick={callHim}><Phone size={20} /></button> : <button class="go" aria-label="Send" disabled={(!text.trim() && !tray.length) || busy || up} onPointerDown={(e) => e.preventDefault()}><ArrowUp size={22} /></button>}</form></div>
    {pick && d && <Opener d={d} close={() => setPick(false)} open={async (site, login) => { setPick(false); setMine(true); try { await api("open", { site, login }); } catch (e) { toast((e as Error).message); } setMine(false); }} />}
  </Page>;
}
