/** Everything Fella did or asked to do, with the page before and after, and a replay. */
import { useEffect, useRef, useState } from "preact/hooks";
import { Check, Pause, Play, X } from "lucide-preact";
import { ago, Empty, Fav, link, Page, Shot, shotSrc, useLoad, Wait, when, since } from "./kit";
import { Card } from "./card";
import { Fella } from "./fella";
export function Did() {
  const { d, err } = useLoad("actions"), home = useLoad("home").d; return <Page title="What he's done" feel="happy">{!d ? <Wait err={err} /> : !d.actions.length ? <Empty feel="sleep" title="Nothing yet" body="Every change I make lands here, with a before and an after." /> : <div class="list">{d.actions.map((a: any) => <a key={a.id} class="didr" {...link(`/did/${a.id}`)}><span class="pair">{a.before && a.state !== "no" ? <><Shot id={a.before} name="" /><Shot id={a.after} name="" /></> : <Shot id={a.before} name={a.site ?? "F"} state="grey" />}</span><span class="t"><b>{a.say}</b><small><Fav id={home?.sites.find((s: any) => s.name === a.site)?.pic} name={a.site ?? "F"} size={20} />{since(a.at)}</small></span><i class={`mk ${a.state === "done" ? "ok" : a.state === "failed" ? "bad" : "no"}`}>{a.state === "done" ? <Check size={15} strokeWidth={3} /> : <X size={15} strokeWidth={3} />}</i></a>)}</div>}</Page>;
}
/** Watch it again, step by step. */
export function Replay({ id }: { id: string }) {
  const { d, err, load } = useLoad("actions"), r = useLoad(`replay/${id}`).d, [i, set] = useState(0), [on, setOn] = useState(true), bar = useRef<HTMLDivElement>(null), a = d?.actions.find((x: any) => String(x.id) === id), f: any[] = r?.frames ?? [];
  useEffect(() => { if (!on || f.length < 2) return; const t = setTimeout(() => (i < f.length - 1 ? set(i + 1) : (setOn(false))), 1500); return () => clearTimeout(t); }, [i, on, f.length]); useEffect(() => { bar.current?.children[i]?.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" }); }, [i]);
  if (!a) return <Page title="Replay"><Wait err={err} /></Page>; const x = f[i];
  return <Page title={a.say} feel="work"><p class="from"><Fav id={a.before} name={a.site ?? "F"} size={34} />{a.site}<time>{when(a.at)}</time></p>
    {x ? <><div class="rep"><div class="glass"><img key={x.pic} src={shotSrc(x.pic)} alt="" />{x.x && <span class="hand" style={{ left: `${x.x}%`, top: `${x.y}%` }}><svg width="26" height="26" viewBox="0 0 26 26"><path d="M5 3l15.5 8.6-7 1.7-3.6 6.4z" fill="#16161a" stroke="#fff" stroke-width="2" stroke-linejoin="round" /></svg><em><Fella size={24} />{x.say}</em></span>}</div></div>
      <div class="scrub"><button class="play" aria-label={on ? "Pause" : "Play"} onClick={() => { if (!on && i === f.length - 1) set(0); setOn(!on); }}>{on ? <Pause size={20} fill="currentColor" /> : <Play size={20} fill="currentColor" />}</button><div class="film sm" ref={bar}>{f.map((y, k) => <button key={k} class={k === i ? "on" : ""} aria-label={y.say} onClick={() => { set(k); setOn(false); }}><img src={shotSrc(y.pic)} alt="" /></button>)}</div></div></> : null}
    <Card c={a} then={load} /></Page>;
}
