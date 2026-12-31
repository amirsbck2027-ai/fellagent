/** Talking, the daily cards, finding things, and small first-time pages. */
import { useEffect, useRef, useState } from "preact/hooks";
import { Check, CircleX, CreditCard, Eye, MessageCircle, Mic, Plus, Search, Share, SquarePlus, UserPlus, X } from "lucide-preact";
import { api, back, Btn, Count, date, Empty, Fav, Field, go, link, money, Page, Row, Seg, Shot, sure, toast, useLoad, Wait } from "./kit";
import { Fella } from "./fella";
import { hour, Sky } from "./sky";
import { upload } from "./files";
import { EventRow, ICON } from "./news";

/** iPhone steps for the Home Screen, drawn instead of explained. */
export const AddHome = () => <ol class="pics3"><li><div class="ph1"><span class="sbar"><i /><b><Share size={19} /></b><i /></span></div><p>Tap <b>Share</b></p></li><li><div class="ph1"><span class="slist"><i /><i /><b><SquarePlus size={18} />Add to Home Screen</b><i /></span></div><p>Choose <b>Add to Home Screen</b></p></li><li><div class="ph1"><span class="sicons">{Array.from({ length: 8 }, (_, i) => i === 5 ? <img key={i} src="/icon.svg" alt="" /> : <i key={i} />)}</span></div><p>Open me from there</p></li></ol>;

/** Hold a conversation without typing. It is recorded, turned into words on the server, then answered in the chat. */
export function Talk() {
  const [on, set] = useState(true), rec = useRef<MediaRecorder | null>(null), bits = useRef<Blob[]>([]), [sec, setSec] = useState(0);
  useEffect(() => { let s: MediaStream | undefined, dead = false; navigator.mediaDevices?.getUserMedia({ audio: true }).then((m) => { if (dead) return m.getTracks().forEach((t) => t.stop()); s = m; const r = new MediaRecorder(m); rec.current = r; r.ondataavailable = (e) => bits.current.push(e.data); r.start(); }, () => { toast("Allow the microphone to talk to me."); back(); }); const id = setInterval(() => setSec((x) => x + 1), 1000); return () => { dead = true; clearInterval(id); s?.getTracks().forEach((t) => t.stop()); }; }, []);
  const end = async () => { set(false); const r = rec.current; if (!r) return go("/ask", true); await new Promise((ok) => { r.onstop = ok; r.stop(); }); try { const type = r.mimeType || "audio/mp4", f = await upload(new File(bits.current, `Voice note.${/webm/.test(type) ? "webm" : "m4a"}`, { type })); await api("chat", { text: "", files: [f.id] }); } catch (e) { toast((e as Error).message); } go("/ask", true); };
  return <div class="talkp1"><div class="sky"><Sky mood={hour()} quiet /></div><button class="ib shut" aria-label="Close" onClick={back}><X size={24} /></button><div class="who"><span class="halo" aria-hidden="true"><i /><i /></span><Fella size={230} feel={on ? "listen" : "think"} /></div><div class="tb1"><p class="num">{on ? `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}` : "Thinking"}</p><h1>{on ? "I'm listening" : "One moment"}</h1><div class={`wave ${on ? "" : "off"}`} aria-hidden="true">{Array.from({ length: 31 }, (_, i) => <i key={i} style={{ "--i": i, "--h": `${22 + Math.abs(Math.sin(i * 1.7) * 60) * (1 - Math.abs(i - 15) / 22)}%` }} />)}</div><button class="micb" aria-label="Done" onClick={end}>{on ? <Check size={30} strokeWidth={2.6} /> : <Mic size={28} />}</button></div></div>;
}

/** The day in four cards. Tap the right side for the next one. */
export function Brief() {
  const { d, err } = useLoad("home"), [i, set] = useState(+(new URLSearchParams(location.search).get("c") ?? 0)); if (!d) return <Page title="Today"><Wait err={err} /></Page>;
  const v = d.visits, owed = d.clients.find((c: any) => !c.paid && c.price), msg = d.recent.find((e: any) => ["message", "request"].includes(e.kind) && e.who && !e.read), names = Object.fromEntries(d.sites.map((s: any) => [s.id, s])), top = [...d.sites].sort((a: any, b: any) => (b.seen ?? 0) - (a.seen ?? 0))[0], bad = d.issues.length;
  const cards = [
    { bg: bad ? "#61788c" : "#2f78b7", feel: bad ? "read" : "happy", h: bad ? `${bad} thing${bad > 1 ? "s" : ""} to look at` : d.sites.length === 1 ? `${d.sites[0].name} is fine` : `All ${d.sites.length} are fine`, s: d.sites.length === 1 && !bad ? "All day" : "", b: <div class="fan">{d.sites.slice(0, 4).map((s: any, k: number) => <span key={s.id} style={{ "--k": k }}><Shot id={s.pic} name={s.name} /></span>)}</div> },
    v && v.today > 0 && { bg: "#17703c", feel: "point", h: <><Count n={v.today} /> {v.today === 1 ? "person" : "people"} came by</>, b: <div class="hrs tall w">{v.hours.map((n: number, k: number) => <i key={k} style={{ height: `${(n / Math.max(1, ...v.hours)) * 100}%`, "--i": k }} />)}</div>, s: d.sites.length > 1 && top?.seen ? `${top.name} had the most` : "" },
    msg && { bg: "#c8102e", feel: "carry", h: `${msg.who} is waiting`, b: <a class="bub big" {...link(`/${msg.kind}/${msg.id}`)}>{msg.body || msg.title}</a>, s: names[msg.site_id]?.name },
    owed && { bg: "#16161a", feel: "rest", h: `${money(owed.price)} is still out`, b: <div class="paper mini"><header><b>{owed.name}</b></header><div class="tot"><span>{owed.renews ? `Due ${date(owed.renews).replace(/ \d{4}$/, "")}` : "Not paid yet"}</span><b>{money(owed.price)}</b></div></div>, s: "Send the bill from their page" },
  ].filter(Boolean) as any[], c = cards[Math.min(i, cards.length - 1)];
  return <div class="brief" style={{ background: c.bg }}><div class="prog">{cards.map((_, k) => <i key={k} class={k < i ? "done" : k === i ? "on" : ""} />)}</div><button class="ib shut" aria-label="Close" onClick={back}><X size={24} /></button>
    <button class="half l" aria-label="Card before" onClick={() => set(Math.max(0, i - 1))} /><button class="half r" aria-label="Next card" onClick={() => (i < cards.length - 1 ? set(i + 1) : back())} />
    <div class="bc" key={i}><h1>{c.h}</h1>{c.s && <p>{c.s}</p>}<div class="bv">{c.b}</div><span class="bf"><Fella size={150} feel={c.feel} /></span></div></div>;
}

/** One box that finds a site, a person, a file or a thing to do. */
export function Find() {
  const home = useLoad("home").d, files = useLoad("files").d, ev = useLoad("events").d, [q, set] = useState(new URLSearchParams(location.search).get("q") ?? ""), box = useRef<HTMLInputElement>(null); useEffect(() => { box.current?.focus({ preventScroll: true }); }, []);
  const m = (s?: string) => !!s && s.toLowerCase().includes(q.toLowerCase().trim()), S = (home?.sites ?? []).filter((s: any) => !q || m(s.name) || m(s.url)), C = q ? (home?.clients ?? []).filter((c: any) => m(c.name) || m(c.person)) : [], E = q ? (ev?.events ?? []).filter((e: any) => m(e.who) || m(e.body) || m(e.title)).slice(0, 4) : [], F = q ? (files?.files ?? []).filter((f: any) => m(f.name)).slice(0, 3) : [], by = Object.fromEntries((home?.sites ?? []).map((s: any) => [s.id, s]));
  return <Page plain title="Search"><div class="findb"><Search size={21} /><input ref={box} type="search" aria-label="Search" placeholder="Sites, people, files" value={q} onInput={(e) => set(e.currentTarget.value)} />{q && <button aria-label="Clear" onClick={() => set("")}><CircleX size={20} /></button>}</div>
    {S.length > 0 && <div class="shelf sm">{S.map((s: any) => <a key={s.id} class="sitec" {...link(`/site/${s.id}`)}><Shot id={s.pic} name={s.name} /><span class="nm">{s.name}</span></a>)}</div>}
    {q && <button class="askbar" onClick={() => go(`/ask?q=${encodeURIComponent(q)}`)}><Fella size={42} feel="think" /><span>Ask Fella “{q}”</span></button>}
    <div class="list">{C.map((c: any) => <Row key={c.id} left={<Fav id={(home?.sites ?? []).find((s: any) => s.client_id === c.id)?.pic} name={c.name} size={46} />} title={c.name} sub={c.person ? `Client, ${c.person}` : "Client"} to={`/client/${c.id}`} />)}{E.map((e: any) => <EventRow key={e.id} e={e} site={by[e.site_id]} />)}{F.map((f: any) => <Row key={f.id} icon={ICON.form} title={f.name} sub="File" to="/files" />)}</div>
    {q && !S.length && !C.length && !E.length && !F.length && <Empty feel="read" title="Nothing called that" body="Try fewer letters, or ask me." />}
    {!q && <div class="tiles two2">{([[Plus, "Add a site", "/site/new"], [UserPlus, "Add a client", "/client/new"], [CreditCard, "Send a bill", "/clients"], [Eye, "Visitors", "/visits"]] as const).map(([I, l, to], i) => <button key={l} style={{ "--i": i }} onClick={() => go(to)}><I size={23} strokeWidth={1.8} />{l}</button>)}</div>}</Page>;
}
export function LeadNew() { const [f, set] = useState({ name: "", who: "", phone: "", note: "" }), on = (k: keyof typeof f) => ({ value: f[k], onInput: (e: any) => set({ ...f, [k]: e.currentTarget.value }) }); return <Page title="Add a shop" foot={<Btn disabled={!f.name} onClick={async () => { await api("lead", f); toast("Added"); go("/clients?next", true); }}>Add it</Btn>}><Field label="Shop" {...on("name")} /><Field label="Who to ask" {...on("who")} /><Field label="Their WhatsApp" type="tel" {...on("phone")} /><Field label="Anything to remember" area {...on("note")} /></Page>; }
export const Gone = ({ retry }: { retry: () => unknown }) => <main class="page gone"><Fella size={190} feel="off" onTap={() => {}} /><h1 class="title">You're offline</h1><p class="lead">I'm still watching. Everything's here when you're back.</p><Btn onClick={retry}>Try again</Btn></main>;
const STAGES: [string, string][] = [["ask", "To ask"], ["wait", "Waiting"], ["talk", "Talking"], ["yes", "Yes"]];
/** One shop: where things stand, and the message to send next. */
export function LeadPage({ id }: { id: string }) {
  const { d, err, load } = useLoad("leads"), [f, set] = useState<any>(null), x = d?.leads.find((l: any) => l.id === id); if (!d) return <Page title="Shop"><Wait err={err} /></Page>; if (!x) return <Page title="Shop"><Empty title="It's gone" body="This shop isn't on your list any more." /></Page>;
  const v = f ?? x, on = (k: string) => ({ value: v[k], onInput: (e: any) => set({ ...v, [k]: e.currentTarget.value }), onChange: () => void api(`lead/${id}`, { [k]: v[k] }).then(load, (e) => toast(e.message)) });
  return <Page title={x.name}><Seg items={STAGES as any} value={x.stage} set={async (stage) => { await api(`lead/${id}`, { stage }); await load(); }} />
    {x.stage === "yes" ? <div style={{ marginTop: 22 }}><Btn icon={UserPlus} onClick={() => go("/client/new")}>Make them a client</Btn></div> : <div style={{ marginTop: 22 }}><p class="bub mine">{x.say}</p>{x.phone ? <a class="btn" href={`https://wa.me/${x.phone}?text=${encodeURIComponent(x.say)}`} target="_blank" rel="noopener" onClick={() => { void api(`lead/${id}`, { sent: true }).then(load); }}><MessageCircle size={20} />Send on WhatsApp</a> : <p class="small">Add their number and I can open WhatsApp for you.</p>}</div>}
    <div style={{ marginTop: 26 }}><Field label="Who to ask" {...on("who")} /><Field label="Their WhatsApp" type="tel" {...on("phone")} /><Field label="Anything to remember" area {...on("note")} /></div>
    <Btn kind="danger" onClick={async () => { if (await sure({ title: `Remove ${x.name}?`, body: "It goes off your list.", yes: "Remove", danger: true })) { await api(`lead/${id}/delete`, {}); go("/clients?next", true); } }}>Remove</Btn></Page>;
}
