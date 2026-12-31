/** What he picked up by watching: each job, how it got shorter, and a way to make him forget. */
import { useState } from "preact/hooks";
import { Check, Eye, Hand, History, Layers, MessageCircle, Moon, Route, ShieldCheck, Trash2 } from "lucide-preact";
import { api, Btn, Empty, go, Page, Row, Section, sure, toast, Toggle, useLoad, Wait } from "./kit";

const times = (n: number) => (n === 1 ? "once" : n === 2 ? "twice" : `${n} times`), steps = (n: number) => `${n} ${n === 1 ? "step" : "steps"}`, clock = (ms: number) => { const s = Math.max(1, Math.round(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
export function Learned() {
  const { d, err, load } = useLoad("ways", 30000); if (!d) return <Page title="Things I've picked up"><Wait err={err} /></Page>;
  const set = async (on: boolean) => { try { await api("settings", { learns: on }); if (!on && (d.ways.length || d.habits) && (await sure({ title: "Forget it all too?", body: "I've stopped watching. I can also forget every job and habit I picked up.", yes: "Forget it all", danger: true }))) { await api("way/forgetall", {}); toast("All forgotten"); } } catch (e) { toast((e as Error).message); } await load(); };
  return <Page title="Things I've picked up" lead={d.on ? "By watching. Nothing for you to save" : "I'm not watching what you do"} feel="wave">
    {!d.ways.length && !d.habits && <Empty title="Nothing yet" body="Take control of a page and do something, like adding to a menu. Next time you can just ask me." />}
    {d.ways.map((w: any) => <Row key={w.id} icon={Route} title={w.name} sub={w.stuck ? "The page changed. Have a look with me" : `${w.site}, ${w.uses ? `done ${times(w.uses)}, ${steps(w.n)}` : `seen you do it ${times(w.seen)}`}`} to={`/learned/${w.id}`} />)}
    {d.habits && <Row icon={MessageCircle} title="How you write to shops" sub={d.habits[0].toUpperCase() + d.habits.slice(1)} />}
    <div class="xnote"><ShieldCheck size={22} /><div><b>What I never learn</b>What you type, passwords, or people's names and numbers{d.closed.length ? `. And nothing on ${d.closed.join(" or ")}, because of the personal details there` : ""}.</div></div>
    <Row icon={Eye} title="Learn from what I do" sub="On the live page, and in messages you send" right={<Toggle on={d.on} label="Learn from what I do" set={set} />} /></Page>;
}
const Bars = ({ log }: { log: any[] }) => <div class="agrow">{log.map((l, i) => <div key={l.at} class={i === log.length - 1 && l.who === "me" ? "on" : ""}><i>{Array.from({ length: Math.min(14, l.n) }, (_, k) => <u key={k} style={{ "--k": k } as any} />)}</i>{l.who === "you" ? "You" : new Date(l.at).toLocaleDateString([], { weekday: "short" })}<small>{clock(l.ms)}</small></div>)}</div>;
export function WayPage({ id }: { id: string }) {
  const { d, err, load } = useLoad(`way/${id}`), [all, setAll] = useState(false); if (!d) return <Page title="A job"><Wait err={err} /></Page>; const w = d.way, k = w.stuck, first = w.log[0]?.n ?? 0, n = w.steps.length;
  const act = async (what: string, say: string) => { try { const r = await api(`way/${id}/${what}`, {}); toast(say); if (r.card) go("/ask"); else await load(); } catch (e) { toast((e as Error).message); await load(); } }, forget = async () => { if (await sure({ title: "Forget this one?", body: "I won't know how to do it any more, until I see you do it again.", yes: "Forget it", danger: true })) { await api(`way/${id}/forget`, {}); go("/learned", true); } };
  const list = <ol class="astep">{w.steps.map((s: any, i: number) => <li key={i} class={k?.at === i ? "q" : ""}>{s.do === "press" ? `Press “${s.n}”` : s.do === "tick" ? `Tick ${s.n}` : s.n}{k?.at === i && <small>{k.two ? "There are two like that now" : k.now ? `The box is called “${k.now}” now` : "I can't find it any more"}</small>}</li>)}</ol>, show = () => go(`/site/${w.site.id}`);
  if (k) return <Page title="The page changed" lead={`So I stopped at step ${k.at + 1}`} feel="think" foot={k.now ? <Btn onClick={() => act("same", "Got it")}>It's the same</Btn> : <Btn icon={Hand} onClick={show}>Show me</Btn>}>{list}<p class="xlead">{k.now ? `I think “${k.now}” is the same box, but I'd rather ask than guess.` : "I don't want to guess which one you mean."} I didn't press anything after that.</p>{k.now && <Row icon={Check} title="Yes, it's the same" sub="I'll remember, and show you the steps again" onClick={() => act("same", "Got it")} />}{k.now && <Row icon={Hand} title="Show me" sub="Open the site, take control, and I'll watch" onClick={show} />}<Row icon={Trash2} title="Forget this one" onClick={forget} /></Page>;
  return <Page title={w.name} lead={first > n ? `${steps(n)}, it was ${first}` : steps(n)} feel="happy" foot={<Btn kind="ghost" onClick={forget}>Forget this one</Btn>}>
    {w.log.length > 1 ? <Bars log={w.log} /> : <p class="xlead">I saw you do this on {w.site.name}. Ask me in the chat next time, and I show you every step before I start.</p>}
    {first > n && <Row icon={Route} title="Goes straight to the page" sub="Instead of through the front page" right={<Check size={20} strokeWidth={2.6} class="okc" />} />}
    {w.quick && <Row icon={Layers} title="Fills it all in one go" sub="I check each box before I press the button" right={<Check size={20} strokeWidth={2.6} class="okc" />} />}
    {w.before > 0 && <Row icon={History} title="The old way is kept" sub="Tap to go back to it" onClick={() => act("older", "Back to the old way")} />}
    <Section title={w.as ? `The steps, as ${w.as}` : "The steps"}>{all || w.log.length < 2 ? list : <Row icon={Eye} title="Show the steps" sub="What goes in the boxes comes from you each time" onClick={() => setAll(true)} />}</Section>
    <div class="xnote"><Moon size={22} /><div><b>{w.next ? `I found a way with ${steps(w.next)}` : "I look for a better way at night"}</b>{w.next ? "I'll try it next time. If it fails, I go back to this one." : "Only when I've used it that day, and only by looking."}</div></div></Page>;
}
