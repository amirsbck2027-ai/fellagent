/** What Fella wants to do, in exact steps, pinned to the place on the page, with a yes and a no. */
import { useState } from "preact/hooks";
import { Check, ChevronDown, CircleCheck, GitBranch, MessageCircle, Rocket, X } from "lucide-preact";
import { Btn, Compare, toast, api, Shot } from "./kit";
import { Fella } from "./fella";
export type Deal = { id: number; type: string; say: string; state: string; result: string; at: number; done_at: number; lines?: string[]; as?: string; where?: string; url?: string; text?: string; edits?: { path: string; lines: string[] }[]; site?: string; pic?: string; target?: string; pins?: (number[] | null)[]; before?: string; after?: string };
export function Diff({ e }: { e: { path: string; lines: string[] } }) { const [open, set] = useState(false), plus = e.lines.filter((l) => l[0] === "+").length, minus = e.lines.filter((l) => l[0] === "-").length; return <div class="diff"><button aria-expanded={open} onClick={() => set(!open)}><span>{e.path}</span><b class="good">+{plus}</b><b class="bad">-{minus}</b><ChevronDown size={17} class={open ? "up" : ""} /></button>{open && <pre>{e.lines.map((l, i) => <div key={i} class={l[0] === "+" ? "p" : l[0] === "-" ? "m" : ""}>{l || " "}</div>)}</pre>}</div>; }
export async function answer(id: number, yes: boolean, then: () => unknown) { try { const r = await api(`action/${id}`, { yes }); if (yes && !["/ask", "/talk"].includes(location.pathname)) toast(r.result); } catch (e) { toast((e as Error).message); } await then(); }
export function Card({ c, then }: { c: Deal; then: () => unknown }) {
  const wait = c.state === "waiting", done = c.state === "done", steps = c.lines && c.lines.length > 0 && !(c.lines.length === 1 && c.say.startsWith(c.lines[0]));
  return <div class={`deal ${wait ? "wait" : ""} ${c.state}`}>
    {wait && c.pic && <div class="where"><Shot id={c.pic} name={c.site ?? "S"}>{c.pins?.map((p, i) => p && <i key={i} class="pinn" style={{ left: `${p[0]}%`, top: `${p[1]}%`, "--i": i }}>{i + 1}</i>)}</Shot>{steps && <ol class="stps">{c.lines!.map((l, i) => <li key={i} style={{ "--i": i }}><i>{i + 1}</i>{l}</li>)}</ol>}</div>}
    {done && c.before && c.after && <Compare a={c.before} b={c.after} />}
    <div class="db"><h3>{c.say}{wait ? "?" : ""}</h3>
      {(c.type === "code" || c.type === "live") && wait && <p class="tagl">{c.type === "code" ? <><GitBranch size={16} />Goes to a separate copy first</> : <><Rocket size={16} />Changes the live site</>}</p>}
      {!c.pic && wait && steps && <ol class="stps">{c.lines!.map((l, i) => <li key={i} style={{ "--i": i }}><i>{i + 1}</i>{l}</li>)}</ol>}
      {c.edits?.map((e) => <Diff key={e.path} e={e} />)}{c.type === "live" && c.url && wait && <a class="btn ghost sm" style={{ marginBottom: 12 }} href={c.url} target="_blank" rel="noopener">See it on GitHub</a>}
      {c.text && wait && <p class="bub mine">{c.text}</p>}
      {wait && c.type === "remind" ? <div class="two">{c.url ? <a class="btn" href={c.url} target="_blank" rel="noopener" onClick={() => void answer(c.id, true, then)}><MessageCircle size={20} />Send it</a> : <Btn onClick={async () => { await navigator.clipboard.writeText(c.text ?? ""); await answer(c.id, true, then); }}>Copy it</Btn>}<Btn kind="ghost" onClick={() => answer(c.id, false, then)}>Not now</Btn></div> : wait ? <div class="two"><Btn icon={Check} onClick={() => answer(c.id, true, then)}>Yes, do it</Btn><Btn kind="ghost" onClick={() => answer(c.id, false, then)}>No</Btn></div>
        : <p class={`end ${c.state === "failed" ? "bad" : done ? "good" : "mu"}`}>{done ? <CircleCheck size={19} /> : c.state === "no" || c.state === "failed" ? <X size={19} /> : <Fella size={34} feel="work" />}<span>{c.state === "no" ? "You said no." : c.state === "old" ? "Too old now. Ask again if you still want it." : c.result || "Doing it now."}</span></p>}</div>
  </div>;
}
