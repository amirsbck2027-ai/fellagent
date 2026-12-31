/** What a client sees from the link they were sent: their own site, one tap for where, a few words for what. No app and no sign-in. */
import { useEffect, useRef, useState } from "preact/hooks";
import { Camera, Check, X } from "lucide-preact";
import { api, Btn, toast } from "./kit";
import { Fella } from "./fella";
/** Phone photos are far too big to send as they are. */
async function small(f: File): Promise<string> { const u = URL.createObjectURL(f), i = new Image(); i.src = u; try { await i.decode(); } finally { URL.revokeObjectURL(u); } const k = Math.min(1, 1600 / Math.max(i.naturalWidth, i.naturalHeight)), c = document.createElement("canvas"); c.width = Math.round(i.naturalWidth * k); c.height = Math.round(i.naturalHeight * k); c.getContext("2d")!.drawImage(i, 0, 0, c.width, c.height); return c.toDataURL("image/jpeg", 0.82); }
const SAY: Record<string, string> = { new: "Sent", doing: "Working on it", done: "Done", no: "Not this time" };
const day = (t: number) => new Date(t).toLocaleDateString("en-SG", { day: "numeric", month: "short" });
export function ClientAsk({ token }: { token: string }) {
  const [d, set] = useState<any>(null), [err, setErr] = useState(""), [on, setOn] = useState(""), [at, setAt] = useState<[number, number] | null>(null), [say, setSay] = useState(""), [photo, setPhoto] = useState(""), [sent, setSent] = useState(false), file = useRef<HTMLInputElement>(null);
  const load = () => api(`c/${token}`).then((x) => { set(x); setErr(""); }, (e) => setErr(e.message)); useEffect(() => { document.title = "Ask for a change"; load(); }, []);
  if (!d) return <main class="scr cask mid0">{err ? <div class="empty"><Fella size={150} feel="worry" /><h1 class="title">That didn't open</h1><p class="mu">{err}</p><div class="ec"><Btn kind="ghost" onClick={load}>Try again</Btn></div></div> : <div class="wait"><div class="skel" style={{ height: 420, borderRadius: 22 }} /></div>}</main>;
  const s = d.sites.find((x: any) => x.id === on) ?? d.sites[0], again = () => { setSent(false); setAt(null); setSay(""); setPhoto(""); load(); document.querySelector(".scr")?.scrollTo(0, 0); };
  if (sent) return <main class="scr cask mid0"><div class="empty"><Fella size={170} feel="happy" /><h1 class="title">Sent to {d.by}</h1><p class="mu">Open this link again any time to see when it's done.</p><div class="ec"><Btn kind="ghost" onClick={again}>Ask for something else</Btn></div></div></main>;
  if (!s) return <main class="scr cask mid0"><div class="empty"><Fella size={150} feel="rest" /><h1 class="title">Almost ready</h1><p class="mu">Your website isn't linked here yet. Ask {d.by} to add it.</p></div></main>;
  return <main class="scr cask"><div class="crown"><div class="tt"><h1>What should change?</h1><p>{s.pic ? "Tap the place on your site, then say what you'd like." : "Say what you'd like changed on your site."}</p></div><span class="him0"><Fella size={92} feel={say ? "happy" : at ? "listen" : "point"} onTap={() => {}} /></span></div><div class="sheet0">
    {d.sites.length > 1 && <div class="caps cs">{d.sites.map((x: any) => <button key={x.id} class={x.id === s.id ? "on" : ""} aria-pressed={x.id === s.id} onClick={() => { setOn(x.id); setAt(null); }}>{x.name}</button>)}</div>}
    {s.pic && <div class="tallp"><button class="tapme" aria-label="Tap the place that should change" onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); setAt([((e.clientX - r.left) / r.width) * 100, ((e.clientY - r.top) / r.height) * 100]); }}><img src={`/api/c/${token}/pic/${s.pic}`} alt={s.name} />{at && <i class="mark" key={at.join()} style={{ left: `${at[0]}%`, top: `${at[1]}%` }} />}</button></div>}
    <textarea class="code" rows={3} aria-label="What should change" placeholder={at ? "What should change here?" : "For example: change the opening hours to 9 am"} value={say} maxLength={1200} onInput={(e) => setSay(e.currentTarget.value)} />
    <input ref={file} type="file" accept="image/*" hidden onChange={async (e) => { const f = e.currentTarget.files?.[0]; e.currentTarget.value = ""; if (f) try { setPhoto(await small(f)); } catch { toast("I couldn't open that photo. Try another one."); } }} />
    {photo ? <div class="ph"><img src={photo} alt="Your photo" /><button aria-label="Take the photo out" onClick={() => setPhoto("")}><X size={18} /></button></div> : <Btn kind="ghost" icon={Camera} onClick={() => file.current?.click()}>Add a photo</Btn>}
    <Btn disabled={say.trim().length < 3} onClick={async () => { await api(`c/${token}`, { site: s.id, say, ...(at ? { x: at[0], y: at[1] } : {}), ...(photo ? { photo } : {}) }); setSent(true); document.querySelector(".scr")?.scrollTo(0, 0); }}>Send</Btn>
    {d.asks.length > 0 && <section class="sec"><h2 class="h2">What you've asked for</h2><div class="list">{d.asks.map((a: any) => <div class="row" key={a.id}><span class="t"><div>{a.say}</div><p class={a.state === "done" ? "good" : ""}>{SAY[a.state] ?? "Sent"}{a.state === "done" && a.done_at ? ` ${day(a.done_at)}` : `, ${day(a.at)}`}{a.note ? `. ${a.note}` : ""}</p></span>{a.state === "done" && <i class="mk ok"><Check size={15} strokeWidth={3} /></i>}</div>)}</div></section>}
  </div></main>;
}
