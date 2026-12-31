/** Home: what matters now, the day so far, and your sites with their own faces. */
import { useMemo, useEffect, useState } from "preact/hooks";
import { Phone, ChevronRight, CreditCard, Eye, MessageCircle, Play, Plus, Search, Settings, UserPlus } from "lucide-preact";
import { callHim } from "./call";
import { ago, Btn, Count, Fav, go, IB, link, money, Page, Section, secs, Shot, Since, useLoad, Wait, since } from "./kit";
import { pushState } from "./device";
import { Eyes, Fella } from "./fella";
import { answer } from "./card";
import { IdeaLine } from "./ideas";
import { JobLine } from "./jobs";
import { DropLine } from "./reach";
import { EventRow, ICON, light, plain, SAY, type Light } from "./news";

/** The last 24 hours as one line of small pills: tall and dark where something was wrong. */
export function Beat({ day, now, tone }: { day: number[][]; now: number; tone: string }) {
  const last = Math.floor(now / 1800000), by = new Map(day.map((d) => [d[0], d])); return <span class={`beat ${tone}`} aria-hidden="true">{Array.from({ length: 24 }, (_, i) => { const two = [by.get(last - 47 + i * 2), by.get(last - 46 + i * 2)], none = !two[0] && !two[1], gone = two.some((d) => d && !d[1]), slow = two.some((d) => d && d[2] > 4000); return <i key={i} class={none ? "n" : gone ? "b" : slow ? "s" : ""} />; })}</span>;
}
/** Everything that happened in the last 12 hours, in order. */
function DayLine({ l, now }: { l: any[]; now: number }) {
  const span = 12 * 36e5, x = l.filter((e) => now - e.at < span).slice(0, 7).reverse(); if (!x.length) return null; let edge = -20;
  const at = x.map((e) => (edge = Math.max(edge + 13.5, 100 - ((now - e.at) / span) * 100))), over = Math.max(0, edge - 95), t = (n: number) => new Date(n).toLocaleTimeString("en-SG", { hour: "numeric" });
  return <div class="dayl"><div class="track"><i />{x.map((e, i) => { const I = ICON[e.kind] ?? MessageCircle, to = e.issue_id ? `/issue/${e.issue_id}` : e.kind === "message" ? `/message/${e.id}` : e.kind === "request" ? `/request/${e.id}` : `/site/${e.site_id}`; return <a key={e.id} class={["down", "urgent"].includes(e.kind) ? "bad" : e.kind === "error" ? "warn" : ""} style={{ left: `${Math.max(3, at[i] - over)}%` }} aria-label={e.title} title={e.title} {...link(to)}><I size={17} strokeWidth={2} /></a>; })}</div><div class="axis"><span>{t(now - span)}</span><span>Now</span></div></div>;
}
/** A site: its own front page, and his eyes on it. */
export function SiteCard({ s, l, now }: { s: any; l: Light; now: number }) {
  return <a class={`sitec ${l}`} {...link(`/site/${s.id}`)}><Shot id={s.pic} name={s.name} state={l === "red" ? "dead" : ""}><Eyes l={l} size={34} say={SAY[l]} /></Shot><span class="nm">{s.name}</span><Beat day={s.day} now={now} tone={l} /><small class={l === "red" ? "bad" : l === "amber" ? "warn" : ""}>{l === "red" ? `Down ${ago(s.down_since)}` : l === "amber" ? "Needs a look" : secs(s.last_ms)}</small></a>;
}
export function Home() {
  const { d, err, load } = useLoad("home"), [push, setPush] = useState("on"); useEffect(() => { pushState().then(setPush); }, []);
  const lights = useMemo(() => (d ? d.sites.map((s: any) => [s, light(s, d.issues)] as const).sort((a: any, b: any) => "red amber none green".indexOf(a[1]) - "red amber none green".indexOf(b[1])) : []), [d]), right = <><IB icon={Phone} label="Call Fella" onClick={callHim} /><IB icon={Settings} label="Settings" onClick={() => go("/settings")} /></>, left = <IB icon={Search} label="Search" onClick={() => go("/find")} />;
  if (!d) return <Page tab k="home" title={err ? "I lost the line." : "One moment."} left={left} right={right}><Wait err={err} /></Page>;
  const red = lights.filter((x: any) => x[1] === "red"), amber = lights.filter((x: any) => x[1] === "amber"), stale = d.beat && d.now - d.beat > 6 * 60000, n = d.sites.length, names = Object.fromEntries(d.sites.map((s: any) => [s.id, s])), urgent = d.issues.find((i: any) => i.kind === "urgent"), first = urgent ?? d.issues.find((i: any) => i.kind === "down") ?? d.issues[0], owed = d.clients.filter((c: any) => !c.paid && c.price), w = d.waiting[0];
  const head = !n ? "Nothing to watch yet." : urgent ? `Someone needs help on ${names[urgent.site_id].name}.` : red.length ? (red.length > 1 ? `${red.length} sites are down.` : `${red[0][0].name} is down.`) : amber.length ? (amber.length > 1 ? `${amber.length} sites need a look.` : `${amber[0][0].name} needs a look.`) : w ? "One thing needs your yes." : n === 1 ? `${d.sites[0].name} is fine.` : `All ${n} sites are fine.`;
  const sub = !n ? "Paste an address and I'll start." : stale ? <Since pre="My last check was " t={d.beat} /> : <Since pre="Checked " t={Math.max(...d.sites.map((s: any) => s.last_at))} />;
  const need = () => {
    if (!n) return <Btn icon={Plus} onClick={() => go("/site/new")}>Add your first site</Btn>;
    if (first) { const s = names[first.site_id], bad = first.kind === "down" || first.kind === "urgent"; return <a class={`need big ${bad ? "bad" : "warn"}`} {...link(bad ? `/alarm/${first.id}` : `/issue/${first.id}`)}><Shot id={first.pic ?? s.pic} name={s.name} state={bad ? "dead" : ""}><Eyes l={bad ? "red" : "amber"} size={38} /></Shot><span><small>{s.name}, {since(first.last_at)}</small><b>{plain(first)}</b><em>{bad ? "See what happened" : "Fix it"}<ChevronRight size={18} /></em></span></a>; }
    if (w) return <div class="need yes"><a class="top1" {...link("/ask")}><Shot id={w.pic ?? w.before} name="" /><span><small>I'd like to do this</small><b>{w.say}</b></span></a><div class="two">{w.type !== "remind" && <Btn onClick={() => answer(w.id, true, load)}>Yes</Btn>}<Btn kind={w.type === "remind" ? "" : "ghost"} onClick={() => go("/ask")}>Show me</Btn></div></div>;
    if (push === "off" || push === "install") return <a class="need line" {...link("/alerts")}><Fella size={58} feel="call" /><span><b>Let me reach you</b><small>Turn on notifications</small></span><ChevronRight size={20} /></a>; return null;
  };
  const day = d.now ? new Date(d.now).getHours() : 9;
  return <Page tab k="home" title={head} lead={sub} right={right} left={left}>
    {need()}<DropLine l={d.drops} /><IdeaLine n={d.ideas} /><JobLine j={d.jobs} />
    {n > 0 && <div class="stats">{([[Eye, d.visits?.today ?? 0, "Visitors", "/visits"], [MessageCircle, d.today.message ?? 0, "Messages", "/inbox"], [UserPlus, d.today.signup ?? 0, "Sign-ups", "/activity"], [CreditCard, d.today.payment ?? 0, "Payments", "/activity"]] as const).map(([I, v, l, to]) => <a key={l} {...link(to)}><I size={20} strokeWidth={2} /><b><Count n={v} /></b><span>{l}</span></a>)}</div>}
    {n > 0 && <DayLine l={d.recent} now={d.now} />}
    {n > 0 && <Section title="Your sites" action={<button class="tx" onClick={() => go("/sites")}>See all</button>}><div class="shelf">{lights.map(([s, l]: any) => <SiteCard key={s.id} s={s} l={l} now={d.now} />)}<button class="sitec add" onClick={() => go("/site/new")}><span class="shotp"><Plus size={26} /></span><span class="nm">Add a site</span></button></div></Section>}
    {d.note && <a class="briefc" {...link("/brief")}><Fella size={66} feel="carry" live={false} /><span><b>{day < 12 ? "Your morning" : day < 18 ? "Your day so far" : "Your evening"} in 4 cards</b><small>{d.note.text.split(". ")[0]}.</small></span><i><Play size={18} fill="currentColor" /></i></a>}
    <div class="cols"><div>{owed.length > 0 && <Section title="Not paid yet" action={<button class="tx" onClick={() => go("/clients")}>Clients</button>}>{owed.slice(0, 3).map((c: any) => { const s = d.sites.find((x: any) => x.client_id === c.id); return <a key={c.id} class="row" {...link(`/client/${c.id}`)}><Fav id={s?.pic} name={c.name} size={46} /><span class="t"><div>{c.name}</div><p>{money(c.price)}</p></span><button class="btn ghost sm" onClick={(e) => { e.preventDefault(); e.stopPropagation(); go(`/invoice/${c.id}`); }}>Remind</button></a>; })}</Section>}</div>
    <div>{n > 0 && d.recent.length > 0 && <Section title="Latest" action={<button class="tx" onClick={() => go("/activity")}>See all</button>}>{d.recent.slice(0, 5).map((e: any) => <EventRow key={e.id} e={e} site={names[e.site_id]} />)}</Section>}</div></div>
  </Page>;
}
