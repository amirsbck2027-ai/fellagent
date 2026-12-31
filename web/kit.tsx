/** The pieces every page is made of. */
import type { ComponentChildren, ComponentType } from "preact";
import { flushSync } from "preact/compat";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import { ChevronLeft, ChevronRight } from "lucide-preact";

/* Talking to the server */
export class Oops extends Error { constructor(m: string, public status: number) { super(m); } }
export async function api<T = any>(path: string, body?: unknown): Promise<T> {
  let r: Response; try { r = await fetch(`/api/${path}`, body === undefined ? {} : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }); } catch { throw new Oops("You're offline. Try again when you're connected.", 0); }
  const j = await r.json().catch(() => ({ error: "Something went wrong. Try again." })); if (r.status === 401 && path !== "login" && !path.startsWith("passkey")) dispatchEvent(new Event("signed-out")); if (!r.ok) throw new Oops(j.error ?? "Something went wrong. Try again.", r.status); return j;
}
const mem = new Map<string, any>();
export const forget = () => { mem.clear(); try { localStorage.removeItem("home"); } catch {} };
/** Shows what it had last time at once, then the fresh version. */
export function useLoad<T = any>(path: string, every = 0) {
  const [d, set] = useState<T | null>(() => mem.get(path) ?? (path === "home" ? (() => { try { return JSON.parse(localStorage.getItem("home")!); } catch { return null; } })() : null)), [err, setErr] = useState("");
  const load = useCallback(async () => { try { const j = await api<T>(path); mem.set(path, j); set(j); setErr(""); if (path === "home") { try { localStorage.setItem("home", JSON.stringify(j)); } catch {} dispatchEvent(new CustomEvent("home", { detail: j })); } } catch (e) { setErr((e as Error).message); } }, [path]);
  useEffect(() => { load(); const go = () => { if (!document.hidden) load(); }, id = every ? setInterval(go, every) : 0; document.addEventListener("visibilitychange", go); addEventListener("fresh", go); return () => { clearInterval(id); document.removeEventListener("visibilitychange", go); removeEventListener("fresh", go); }; }, [load]);
  return { d, err, load, set };
}

/* Moving around */
let at = (history.state?.i as number) ?? 0; const spots: Record<number, number> = {}; if (history.state?.i === undefined) history.replaceState({ i: 0 }, "");
let draw: (p: string) => void = () => {};
const TABS = ["/", "/inbox", "/ask", "/clients"];
function move(kind: "fwd" | "back" | "none", then: () => void) { const calm = matchMedia("(prefers-reduced-motion: reduce)").matches || innerWidth >= 900, r = document.documentElement; if (kind === "none" || calm || !("startViewTransition" in document)) return then(); r.classList.remove("fwd", "back"); r.classList.add(kind); (document as any).startViewTransition(then).finished.finally(() => r.classList.remove(kind)); }
export function go(path: string, replace = false) { if (path === location.pathname + location.search) return scrollTo({ top: 0, behavior: "smooth" }); spots[at] = scrollY; const swap = replace || (TABS.includes(path) && TABS.includes(location.pathname)); if (!swap) at++; history[swap ? "replaceState" : "pushState"]({ i: at }, "", path); move(swap ? "none" : "fwd", () => { flushSync(() => draw(path)); scrollTo(0, 0); }); }
let tapped = false;
export const back = () => { if (at > 0) { tapped = true; history.back(); } else go("/", true); };
export function usePath() {
  const [p, set] = useState(location.pathname); draw = (x) => set(x.split("?")[0]);
  useEffect(() => { const f = (e: PopStateEvent) => { const i = e.state?.i ?? 0, was = at; spots[was] = scrollY; at = i; const kind = tapped && i < was ? "back" : "none"; tapped = false; move(kind, () => { flushSync(() => set(location.pathname)); scrollTo(0, spots[i] ?? 0); }); }; history.scrollRestoration = "manual"; addEventListener("popstate", f); return () => removeEventListener("popstate", f); }, []); return p;
}
export const link = (to: string) => ({ href: to, onClick: (e: MouseEvent) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); go(to); } });

/* Small messages */
export const toast = (t: string) => dispatchEvent(new CustomEvent("toast", { detail: t }));
export function Toasts() { const [t, set] = useState<{ t: string; k: number } | null>(null); useEffect(() => { let id: any; const f = (e: Event) => { set({ t: (e as CustomEvent).detail, k: Date.now() }); clearTimeout(id); id = setTimeout(() => set(null), 3200); }; addEventListener("toast", f); return () => removeEventListener("toast", f); }, []); return <div role="status" aria-live="polite">{t && <div class="toast" key={t.k}>{t.t}</div>}</div>; }
export const copy = async (t: string, say = "Copied") => { try { await navigator.clipboard.writeText(t); toast(say); } catch { toast("Couldn't copy. Press and hold the text instead."); } };

/* Words for times and amounts */
export const ago = (t: number) => { if (!t) return "never"; const m = Math.round((Date.now() - t) / 60000); if (m < 1) return "now"; if (m < 60) return `${m} min`; if (m < 1440) return `${Math.round(m / 60)} h`; if (m < 10080) return `${Math.round(m / 1440)} d`; return new Date(t).toLocaleDateString("en-SG", { day: "numeric", month: "short" }); };
export const when = (t: number) => new Date(t).toLocaleString("en-SG", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
export const date = (s: string) => new Date(`${s}T12:00:00`).toLocaleDateString("en-SG", { day: "numeric", month: "short", year: "numeric" });
export const secs = (ms: number) => (ms < 950 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(1)} s`);
export const money = (c: number) => `$${(c / 100).toLocaleString("en-SG", { minimumFractionDigits: c % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;
export const host = (u: string) => { try { return new URL(u).host.replace(/^www\./, ""); } catch { return u; } };

/** Counts up to a number the first time it is seen. */
export function Count({ n }: { n: number }) { const [v, set] = useState(0), from = useRef(0); useEffect(() => { if (matchMedia("(prefers-reduced-motion: reduce)").matches || n === from.current) { set(n); return; } const a = from.current, t0 = performance.now(); let raf = 0; const f = (t: number) => { const k = Math.min(1, (t - t0) / 650); set(Math.round(a + (n - a) * (1 - (1 - k) ** 3))); if (k < 1) raf = requestAnimationFrame(f); }; raf = requestAnimationFrame(f); from.current = n; return () => cancelAnimationFrame(raf); }, [n]); return <>{v}</>; }

/* Page */
export type Ic = ComponentType<any>;
type PageP = { title: string; lead?: string; children?: ComponentChildren; tab?: boolean; hero?: ComponentChildren; right?: ComponentChildren; foot?: ComponentChildren; plain?: boolean };
export function Page({ title, lead, children, tab, hero, right, foot, plain }: PageP) {
  const [solid, set] = useState(false), ref = useRef<HTMLDivElement>(null);
  useEffect(() => { document.title = title === "Home" ? "Fella" : `${title} · Fella`; const f = () => set(scrollY > (hero ? (ref.current?.offsetHeight ?? 380) - 90 : 40)); f(); addEventListener("scroll", f, { passive: true }); return () => removeEventListener("scroll", f); }, [title, !!hero]);
  return <><header class={`bar ${solid ? "solid" : ""} ${hero ? "over" : ""}`}>{tab ? <span class="gap44" /> : <IB icon={ChevronLeft} label="Back" onClick={back} />}<b aria-hidden={!solid}>{title}</b>{right ?? <span class="gap44" />}</header>
    <main class={`page ${tab ? "tab" : ""} ${hero ? "hero" : ""} ${foot ? "foot" : ""}`}>{hero ? <div ref={ref}>{hero}</div> : !plain && <><h1 class="title">{title}</h1>{lead && <p class="lead">{lead}</p>}</>}{children}</main>{foot && <div class="fixed"><div>{foot}</div></div>}</>;
}
export const IB = ({ icon: I, label, onClick }: { icon: Ic; label: string; onClick: () => void }) => <button class="ib" aria-label={label} title={label} onClick={onClick}><I size={24} strokeWidth={1.9} /></button>;
export const Section = ({ title, action, children }: { title: string; action?: ComponentChildren; children: ComponentChildren }) => <section class="sec"><header><h2 class="h2">{title}</h2>{action}</header>{children}</section>;
type RowP = { title: ComponentChildren; sub?: ComponentChildren; tone?: string; left?: ComponentChildren; icon?: Ic; right?: ComponentChildren; amount?: ComponentChildren; to?: string; onClick?: () => void; unread?: boolean; below?: ComponentChildren };
export function Row({ title, sub, tone, left, icon: I, right, amount, to, onClick, unread, below }: RowP) {
  const inner = <>{left ?? (I && <span class="ic"><I size={23} strokeWidth={1.9} /></span>)}<span class="t" style={{ display: "block" }}><div>{title}</div>{sub && <p class={tone}>{sub}</p>}{below}</span>{(amount != null || (right != null && typeof right !== "object")) ? <span class="r num">{amount != null && <b>{amount}</b>}{right}</span> : right}{(to || onClick) && amount == null && right == null && <ChevronRight class="go" size={18} />}</>, c = `row ${unread ? "unread" : ""}`;
  return to ? <a class={c} {...link(to)}>{inner}</a> : onClick ? <button class={c} onClick={onClick}>{inner}</button> : <div class={c}>{inner}</div>;
}
export const Dots = () => <span class="dots" aria-label="Working"><i /><i /><i /></span>;
/** Waits for its own work, so nothing can be tapped twice. */
export function Btn({ children, onClick, kind = "", icon: I, disabled, submit }: { children: ComponentChildren; onClick?: () => unknown; kind?: string; icon?: Ic; disabled?: boolean; submit?: boolean }) { const [busy, set] = useState(false), live = useRef(true); useEffect(() => () => { live.current = false; }, []); return <button type={submit ? "submit" : "button"} class={`btn ${kind}`} disabled={disabled || busy} onClick={async () => { if (!onClick) return; set(true); try { await onClick(); } catch (e) { toast((e as Error).message); } if (live.current) set(false); }}>{busy ? <Dots /> : <>{I && <I size={20} strokeWidth={1.9} />}{children}</>}</button>; }
export const Toggle = ({ on, label, set }: { on: boolean; label: string; set: (v: boolean) => void }) => <button class="tog" role="switch" aria-checked={on} aria-label={label} onClick={() => set(!on)} />;
export function Field({ label, hint, area, ...p }: { label: string; hint?: string; area?: boolean; [k: string]: any }) { return <label class="field"><span>{label}</span>{p.children ? <select {...p} /> : area ? <textarea {...p} /> : <input {...p} />}{hint && <small>{hint}</small>}</label>; }
export function Seg<V extends string>({ items, value, set }: { items: [V, string][]; value: V; set: (v: V) => void }) { const i = Math.max(0, items.findIndex((x) => x[0] === value)); return <div class="seg" role="tablist"><i style={{ width: `calc((100% - 8px) / ${items.length})`, transform: `translateX(${i * 100}%)` }} />{items.map(([v, l]) => <button key={v} role="tab" aria-selected={v === value} class={v === value ? "on" : ""} onClick={() => set(v)}>{l}</button>)}</div>; }
export const Facts = ({ rows }: { rows: ([string, ComponentChildren] | false | null | undefined | 0 | "")[] }) => <dl class="facts">{(rows.filter(Boolean) as [string, ComponentChildren][]).map(([a, b]) => <div key={a}><dt>{a}</dt><dd>{b}</dd></div>)}</dl>;
export const Empty = ({ title, body, children }: { title: string; body: string; children?: ComponentChildren }) => <div class="empty"><h2 class="h2">{title}</h2><p class="mu">{body}</p>{children && <div style={{ marginTop: 18 }}>{children}</div>}</div>;
export const Wait = ({ err, n = 4 }: { err?: string; n?: number }) => err ? <Empty title="Couldn't load this" body={err}><Btn kind="ghost sm" onClick={() => dispatchEvent(new Event("fresh"))}>Try again</Btn></Empty> : <div aria-label="Loading" style={{ display: "grid", gap: 14, paddingTop: 8 }}>{Array.from({ length: n }, (_, i) => <div key={i} class="skel" style={{ height: i ? 52 : 90 }} />)}</div>;

/* Asking before anything that can't be undone */
type Q = { title: string; body: string; yes: string; danger?: boolean; done: (v: boolean) => void };
let pop: (q: Q) => void = () => {};
export const sure = (q: Omit<Q, "done">) => new Promise<boolean>((done) => pop({ ...q, done }));
export function Asker() { const [q, set] = useState<Q | null>(null), ref = useRef<HTMLDialogElement>(null); pop = set; useLayoutEffect(() => { if (q) ref.current?.showModal(); }, [q]); const end = (v: boolean) => { ref.current?.close(); q?.done(v); set(null); }; return q ? <dialog class="sheet" ref={ref} onCancel={(e) => { e.preventDefault(); end(false); }} onClick={(e) => { if (e.target === ref.current) end(false); }}><h2 class="h2">{q.title}</h2><p>{q.body}</p><div class="stack"><button class={`btn ${q.danger ? "danger" : ""}`} onClick={() => end(true)}>{q.yes}</button><button class="btn ghost" onClick={() => end(false)}>Not now</button></div></dialog> : null; }
