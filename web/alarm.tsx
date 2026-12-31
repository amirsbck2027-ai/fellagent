/** What opens when something can't wait. One look says what, since when, and what to press. */
import { useEffect, useState } from "preact/hooks";
import { BellOff, RotateCcw, ScanSearch } from "lucide-preact";
import { api, Btn, go, Page, Shot, sure, toast, useLoad, Wait } from "./kit";
import { Sky } from "./sky";
const clock = (ms: number) => { const s = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return h ? `${h} h ${m} min` : `${m}:${String(s % 60).padStart(2, "0")}`; };
export function Alarm({ id }: { id: string }) {
  const { d, err } = useLoad(`issue/${id}`, 15000), home = useLoad("home").d, [t, tick] = useState(Date.now()), i = d?.issue; useEffect(() => { const id = setInterval(() => tick(Date.now()), 1000); return () => clearInterval(id); }, []);
  if (!i) return <Page title="Problem"><Wait err={err} /></Page>; const s = home?.sites.find((x: any) => x.id === i.site_id), up = i.state !== "open";
  return <div class={`alarm ${up ? "up" : ""}`}><div class="sky"><Sky mood={up ? "day" : "storm"} feel={up ? "happy" : "call"} /></div>
    <div class="in"><p class="since num" role="timer">{up ? "Back" : clock(t - i.first_at)}</p><h1>{i.site} {up ? "is back" : i.kind === "urgent" ? "needs you" : "is down"}</h1><p>{i.detail || i.explain}</p>
      <div class="aw"><Shot wide id={i.pic ?? s?.pic} name={i.site} state={up ? "" : "dead"} /></div>
      <div class="stack">{home?.vercel && s?.vercel_project && !up && <Btn kind="white" icon={RotateCcw} onClick={async () => { if (await sure({ title: "Go back one version?", body: `Visitors to ${i.site} see the version before this one within seconds.`, yes: "Go back" })) toast((await api("suggest", { type: "rollback", site: i.site_id })).result); }}>Go back one version</Btn>}
        <div class="two"><Btn kind="glassy" icon={ScanSearch} onClick={() => go(`/ask?q=${encodeURIComponent(`Open ${i.site} and tell me what's wrong`)}`)}>Look into it</Btn><Btn kind="glassy" icon={BellOff} onClick={async () => { await api(`issue/${id}/seen`, {}); toast("I'll stop calling about this"); go(`/issue/${id}`, true); }}>I'm on it</Btn></div></div></div></div>;
}
