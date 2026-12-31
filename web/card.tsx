/** What Fella wants to do, in exact steps, with a yes and a no. */
import { useState } from "preact/hooks";
import { Check, ChevronDown, CircleCheck, GitBranch, Globe, Keyboard, List, MousePointerClick, Paperclip, Rocket, SquareCheck, X, type LucideIcon } from "lucide-preact";
import { Btn, toast, api } from "./kit";
export type Deal = { id: number; type: string; say: string; state: string; result: string; at: number; done_at: number; lines?: string[]; as?: string; where?: string; url?: string; edits?: { path: string; lines: string[] }[]; site?: string };
const pic = (l: string): LucideIcon => (l.startsWith("Type") ? Keyboard : l.startsWith("Choose") ? List : /^(Un)?[Tt]ick/.test(l) ? SquareCheck : l.startsWith("Attach") ? Paperclip : MousePointerClick);
export function Diff({ e }: { e: { path: string; lines: string[] } }) { const [open, set] = useState(false), plus = e.lines.filter((l) => l[0] === "+").length, minus = e.lines.filter((l) => l[0] === "-").length; return <div class="diff"><button aria-expanded={open} onClick={() => set(!open)}><span>{e.path}</span><b class="good">+{plus}</b><b class="bad">-{minus}</b><ChevronDown size={17} class={open ? "up" : ""} /></button>{open && <pre>{e.lines.map((l, i) => <div key={i} class={l[0] === "+" ? "p" : l[0] === "-" ? "m" : ""}>{l || " "}</div>)}</pre>}</div>; }
export async function answer(id: number, yes: boolean, then: () => unknown) { try { const r = await api(`action/${id}`, { yes }); if (yes && location.pathname !== "/ask") toast(r.result); } catch (e) { toast((e as Error).message); } await then(); }
export function Card({ c, then }: { c: Deal; then: () => unknown }) {
  const wait = c.state === "waiting", I = c.type === "code" ? GitBranch : c.type === "live" ? Rocket : Globe, big = ["web", "code", "live"].includes(c.type);
  return <div class={`deal ${wait ? "wait" : ""} ${c.state}`}>
    {big && (c.where || c.as || c.type !== "web") && <p class="tagl"><I size={16} />{c.type === "web" ? `${c.where}${c.as ? `, signed in as ${c.as}` : ""}` : c.type === "code" ? "Goes to a separate copy first" : "Changes the live site"}</p>}
    <h3>{c.say}{wait ? "?" : ""}</h3>
    {c.lines && c.lines.length > 0 && !(c.lines.length === 1 && c.say.startsWith(c.lines[0])) && <ol class="stps">{c.lines.map((l, i) => { const S = pic(l); return <li key={i} style={{ "--i": i }}><S size={18} strokeWidth={1.9} />{l}</li>; })}</ol>}
    {c.edits?.map((e) => <Diff key={e.path} e={e} />)}{c.type === "live" && c.url && wait && <a class="btn ghost sm" style={{ marginBottom: 12 }} href={c.url} target="_blank" rel="noopener">See it on GitHub</a>}
    {wait ? <div class="two"><Btn icon={Check} onClick={() => answer(c.id, true, then)}>Yes</Btn><Btn kind="ghost" onClick={() => answer(c.id, false, then)}>No</Btn></div>
      : <p class={`end ${c.state === "failed" ? "bad" : c.state === "done" ? "good" : "mu"}`}>{c.state === "done" ? <CircleCheck size={18} /> : c.state === "no" || c.state === "failed" ? <X size={18} /> : null}<span>{c.state === "no" ? "You said no." : c.state === "old" ? "Too old now. Ask again if you still want it." : c.result || "Doing it now."}</span></p>}
  </div>;
}
