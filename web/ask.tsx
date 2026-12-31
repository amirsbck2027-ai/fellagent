import { useEffect, useRef, useState } from "preact/hooks";
import { ArrowUp, Trash2 } from "lucide-preact";
import { api, Btn, Dots, IB, Page, sure, toast, useLoad, Wait } from "./kit";
import { answer } from "./news";
const IDEAS = ["What broke today?", "Who signed up this week?", "Any unread messages?", "Is everything okay?", "Who hasn't paid?"];
export function Ask() {
  const { d, err, load, set } = useLoad("chat"), [text, setText] = useState(""), [busy, setBusy] = useState(false), [typing, setTyping] = useState(false), end = useRef<HTMLDivElement>(null), n = d?.chat.length, seen = useRef<number | null>(null); if (seen.current === null && d) seen.current = n;
  useEffect(() => { if (n) end.current?.scrollIntoView({ block: "end", behavior: seen.current === n ? "instant" : "smooth" }); }, [n, busy]); useEffect(() => { document.documentElement.classList.toggle("typing", typing && innerWidth < 900); return () => document.documentElement.classList.remove("typing"); }, [typing]);
  const send = async (q: string) => { q = q.trim(); if (!q || busy) return; setText(""); setBusy(true); set({ ...d, chat: [...(d?.chat ?? []), { id: `t${Date.now()}`, role: "me", text: q }] }); try { await api("chat", { text: q }); } catch (e) { toast((e as Error).message); setText(q); } await load(); setBusy(false); };
  return <Page tab plain title="Ask" right={n ? <IB icon={Trash2} label="Clear the chat" onClick={async () => { if (await sure({ title: "Clear this chat?", body: "Your sites and records stay as they are.", yes: "Clear it", danger: true })) { await api("chat/clear", {}); await load(); } }} /> : undefined}>
    {!d ? <Wait err={err} /> : <div class="talk">{!n && <><h1 class="title">Ask me about your sites</h1><p class="lead" style={{ margin: 0 }}>Everyday questions are answered from your own records and cost nothing. I only use DeepSeek for the harder ones.</p></>}
      {d.chat.map((c: any, i: number) => <div key={c.role === "me" ? `m${i}` : c.id} style={{ display: "contents" }}><div class={`${c.role === "me" ? "say-me" : "say-f"} ${i >= (seen.current ?? 0) ? "new" : ""}`}>{c.text}</div>{c.action_id && c.say && <div class="deal"><h3>{c.say}{c.state === "waiting" ? "?" : ""}</h3>{c.state === "waiting" ? <div class="two"><Btn onClick={() => answer(c.action_id, true, load)}>Yes</Btn><Btn kind="ghost" onClick={() => answer(c.action_id, false, load)}>No</Btn></div> : <p class={c.state === "failed" ? "bad" : "mu"}>{c.state === "no" ? "You said no." : c.result || "Working on it."}</p>}</div>}</div>)}
      {busy && <div class="say-f mu"><Dots /></div>}<div ref={end} style={{ scrollMarginBottom: 160 }} />
      {!busy && <div class="chips" style={{ marginTop: 8 }}>{IDEAS.map((q) => <button key={q} onClick={() => send(q)}>{q}</button>)}</div>}</div>}
    <div class="ask"><form onSubmit={(e) => { e.preventDefault(); send(text); }}><textarea rows={1} aria-label="Ask something" placeholder="Ask anything" enterkeyhint="send" value={text} onInput={(e) => setText(e.currentTarget.value)} onFocus={() => setTyping(true)} onBlur={() => setTyping(false)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(text); } }} /><button aria-label="Send" disabled={!text.trim() || busy} onPointerDown={(e) => e.preventDefault()}><ArrowUp size={22} /></button></form></div>
  </Page>;
}
