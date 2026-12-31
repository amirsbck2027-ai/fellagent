/** Home: the weather, what needs you, the day so far, and your sites as pictures. */
import { useEffect, useMemo, useState } from "preact/hooks";
import { Phone, ChevronRight, CreditCard, Eye, MessageCircle, Play, Plus, Search, Settings, UserPlus } from "lucide-preact";
import { callHim } from "./call";
import { ago, Btn, Count, Fav, go, IB, link, money, Page, Section, secs, Shot, useLoad, Wait, since } from "./kit";
import { pushState } from "./device";
import { hour, Sky } from "./sky";
import { Fella } from "./fella";
import { answer } from "./card";
import { EventRow, ICON, light, plain, SAY, type Light } from "./news";

/** The heartbeat of the last 24 hours, drawn as one line. */
export function Beat({ day, now, tone }: { day: number[][]; now: number; tone: string }) {
  const last = Math.floor(now / 1800000), by = new Map(day.map((d) => [d[0], d])), step = 100 / 24; let p = "M0 12";
  for (let i = 0; i < 24; i++) { const a = by.get(last - 47 + i * 2), b = by.get(last - 46 + i * 2), x = i * step, gone = [a, b].some((d) => d && !d[1]), slow = [a, b].some((d) => d && d[2] > 4000), h = !a && !b ? 0 : gone ? 0 : slow ? 10 : 3.5; p += `L${(x + step * 0.3).toFixed(1)} 12L${(x + step * 0.5).toFixed(1)} ${12 - h}L${(x + step * 0.7).toFixed(1)} ${12 + h * 0.6}L${(x + step).toFixed(1)} 12`; }
  return <svg class={`beat ${tone}`} viewBox="0 0 100 24" preserveAspectRatio="none" aria-hidden="true"><path d={p} /></svg>;
}
/** Everything that happened in the last 12 hours, in order, on one line. */
function DayLine({ l, now }: { l: any[]; now: number }) {
  const span = 12 * 36e5, x = l.filter((e) => now - e.at < span).slice(0, 7).reverse(); if (!x.length) return null; let edge = -20;
  const at = x.map((e) => (edge = Math.max(edge + 13.5, 100 - ((now - e.at) / span) * 100))), over = Math.max(0, edge - 95), t = (n: number) => new Date(n).toLocaleTimeString("en-SG", { hour: "numeric" });
  return <div class="dayl"><div class="track"><i />{x.map((e, i) => { const I = ICON[e.kind] ?? MessageCircle, to = e.issue_id ? `/issue/${e.issue_id}` : e.kind === "message" ? `/message/${e.id}` : e.kind === "request" ? `/request/${e.id}` : `/site/${e.site_id}`; return <a key={e.id} class={["down", "urgent"].includes(e.kind) ? "bad" : e.kind === "error" ? "warn" : ""} style={{ left: `${Math.max(3, at[i] - over)}%`, "--i": i }} aria-label={e.title} title={e.title} {...link(to)}><I size={17} strokeWidth={2} /></a>; })}</div><div class="axis"><span>{t(now - span)}</span><span>Now</span></div></div>;
}
export function SiteCard({ s, l, now }: { s: any; l: Light; now: number }) {
  return <a class={`sitec ${l}`} {...link(`/site/${s.id}`)}><Shot id={s.pic} name={s.name} state={l === "red" ? "dead" : ""} /><span class="nm"><i class={`dot ${l}`} role="img" aria-label={SAY[l]} />{s.name}</span><Beat day={s.day} now={now} tone={l} /><small class={l === "red" ? "bad" : l === "amber" ? "warn" : ""}>{l === "red" ? `Down ${ago(s.down_since)}` : l === "amber" ? "Needs a look" : secs(s.last_ms)}</small></a>;
}
export function Home() {
  const { d, err, load } = useLoad("home", 30000), [push, setPush] = useState("on"); useEffect(() => { pushState().then(setPush); }, []);
  const lights = useMemo(() => (d ? d.sites.map((s: any) => [s, light(s, d.issues)] as const).sort((a: any, b: any) => "red amber none green".indexOf(a[1]) - "red amber none green".indexOf(b[1])) : []), [d]);
  if (!d) return <Page tab title="Home" hero={<div class="sky"><Sky mood={hour()} feel={err ? "worry" : "listen"} /><div class="say">{err ? <h1>I lost the line.</h1> : <><i class="skel" style={{ width: "78%", height: 40 }} /><i class="skel" style={{ width: "44%", height: 18, marginTop: 14 }} /></>}</div></div>}><Wait err={err} /></Page>;
  const red = lights.filter((x: any) => x[1] === "red"), amber = lights.filter((x: any) => x[1] === "amber"), stale = d.beat && d.now - d.beat > 6 * 60000, n = d.sites.length;
  const mood = red.length ? "storm" : amber.length || stale ? "cloud" : hour(), names = Object.fromEntries(d.sites.map((s: any) => [s.id, s])), urgent = d.issues.find((i: any) => i.kind === "urgent"), first = urgent ?? d.issues.find((i: any) => i.kind === "down") ?? d.issues[0], owed = d.clients.filter((c: any) => !c.paid && c.price), w = d.waiting[0];
  const head = !n ? "Nothing to watch yet." : urgent ? `Someone needs help on ${names[urgent.site_id].name}.` : red.length ? (red.length > 1 ? `${red.length} sites are down.` : `${red[0][0].name} is down.`) : amber.length ? (amber.length > 1 ? `${amber.length} sites need a look.` : `${amber[0][0].name} needs a look.`) : w ? "One thing needs your yes." : n === 1 ? `${d.sites[0].name} is fine.` : `All ${n} sites are fine.`;
  const seen = n ? ago(Math.max(...d.sites.map((s: any) => s.last_at))) : "", sub = !n ? "Paste an address and I'll start." : stale ? `My last check was ${since(d.beat)}.` : `Checked ${seen === "now" ? "just now" : `${seen} ago`}`;
  const need = () => {
    if (!n) return <div class="need"><Btn icon={Plus} onClick={() => go("/site/new")}>Add your first site</Btn></div>;
    if (first) { const s = names[first.site_id], bad = first.kind === "down" || first.kind === "urgent"; return <a class={`need big ${bad ? "bad" : "warn"}`} {...link(bad ? `/alarm/${first.id}` : `/issue/${first.id}`)}><Shot id={first.pic ?? s.pic} name={s.name} state={bad ? "dead" : ""}><Fella size={74} feel={bad ? "worry" : "read"} /></Shot><span><small>{s.name}, {since(first.last_at)}</small><b>{plain(first)}</b><em>{bad ? "See what happened" : "Fix it"}<ChevronRight size={18} /></em></span></a>; }
    if (w) return <div class="need yes"><a class="top" {...link("/ask")}><Shot id={w.pic ?? w.before} name="" /><span><small>I'd like to do this</small><b>{w.say}</b></span></a><div class="two">{w.type !== "remind" && <Btn onClick={() => answer(w.id, true, load)}>Yes</Btn>}<Btn kind={w.type === "remind" ? "" : "ghost"} onClick={() => go("/ask")}>Show me</Btn></div></div>;
    if (push === "off" || push === "install") return <a class="need line" {...link("/alerts")}><Fella size={58} feel="call" /><span><b>Let me reach you</b><small>Turn on notifications</small></span><ChevronRight size={20} /></a>; return null;
  };
  const day = d.now ? new Date(d.now).getHours() : 9;
  return <Page tab title="Home" right={<><IB icon={Phone} label="Call Fella" onClick={callHim} /><IB icon={Settings} label="Settings" onClick={() => go("/settings")} /></>} left={<IB icon={Search} label="Search" onClick={() => go("/find")} />} hero={<div class="sky"><Sky mood={mood} /><div class="say"><h1>{head}</h1><p>{sub}</p></div></div>}>
    {need()}
    {n > 0 && <div class="stats">{([[Eye, d.visits?.today ?? 0, "Visitors", "/visits"], [MessageCircle, d.today.message ?? 0, "Messages", "/inbox"], [UserPlus, d.today.signup ?? 0, "Sign-ups", "/activity"], [CreditCard, d.today.payment ?? 0, "Payments", "/activity"]] as const).map(([I, v, l, to]) => <a key={l} {...link(to)}><I size={20} strokeWidth={1.9} /><b><Count n={v} /></b><span>{l}</span></a>)}</div>}
    {n > 0 && <DayLine l={d.recent} now={d.now} />}
    {n > 0 && <Section title="Sites" action={<button class="tx" onClick={() => go("/sites")}>See all</button>}><div class="shelf">{lights.map(([s, l]: any) => <SiteCard key={s.id} s={s} l={l} now={d.now} />)}<button class="sitec add" onClick={() => go("/site/new")}><span class="shotp"><Plus size={26} /></span><span class="nm">Add a site</span></button></div></Section>}
    <div class="cols"><div>
    {d.note && <a class="briefc" {...link("/brief")}><Fella size={64} feel="carry" /><span><b>{day < 12 ? "Your morning" : day < 18 ? "Your day so far" : "Your evening"} in 4 cards</b><small>{d.note.text.split(". ")[0]}.</small></span><i><Play size={18} fill="currentColor" /></i></a>}
    {owed.length > 0 && <Section title="Not paid yet" action={<button class="tx" onClick={() => go("/clients")}>Clients</button>}>{owed.slice(0, 3).map((c: any) => { const s = d.sites.find((x: any) => x.client_id === c.id); return <a key={c.id} class="row" {...link(`/client/${c.id}`)}><Fav id={s?.pic} name={c.name} /><span class="t"><div>{c.name}</div><p>{money(c.price)}</p></span><button class="btn ghost sm" onClick={(e) => { e.preventDefault(); e.stopPropagation(); go(`/invoice/${c.id}`); }}>Remind</button></a>; })}</Section>}
    </div><div>
    {n > 0 && d.recent.length > 0 && <Section title="Latest" action={<button class="tx" onClick={() => go("/activity")}>See all</button>}>{d.recent.slice(0, 5).map((e: any) => <EventRow key={e.id} e={e} site={names[e.site_id]} />)}</Section>}
    </div></div>
  </Page>;
}
