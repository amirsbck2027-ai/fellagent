/** The pieces every page is made of. */
import type { ComponentChildren, ComponentType } from "preact";
import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import { ChevronLeft, ChevronRight, RotateCw } from "lucide-preact";
import { Fella, type Feel } from "./fella";
import { back, go, useSpot } from "./nav";

/* Talking to the server */
declare const __V__: string;
/** Two bad answers in a row, and he says himself that he isn't well: the saved page for that opens. A phone without signal gets no answer at all, so it never comes here. */
let strikes = 0; const strike = async () => { if (++strikes < 2 || !known() || sessionStorage.getItem("saved")) return; strikes = 0; const r = await fetch("/api/up").catch(() => null); if (r && r.status >= 500) location.href = "/down"; }, known = () => { try { return !!localStorage.getItem("in"); } catch { return false; } };
export class Oops extends Error { constructor(m: string, public status: number) { super(m); } }
export async function api<T = any>(path: string, body?: unknown): Promise<T> {
  let r: Response; try { r = await fetch(`/api/${path}`, body === undefined ? {} : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }); } catch { throw new Oops("You're offline. Try again when you're connected.", 0); }
  if (r.status >= 500) strike(); else strikes = 0;
  const j = await r.json().catch(() => ({ error: "Something went wrong. Try again." })); if (r.status === 401 && path !== "login" && !path.startsWith("passkey")) dispatchEvent(new Event("signed-out")); if (!r.ok) throw new Oops(j.error ?? "Something went wrong. Try again.", r.status); return j;
}
type Got = { d: any; sig: string; at: number };
const mem = new Map<string, Got>(), subs = new Map<string, Set<(e: string) => void>>(), busy = new Map<string, Promise<void>>(), KEEP = ["home"];
for (const k of KEEP) try { const d = JSON.parse(localStorage.getItem(k)!); if (d) mem.set(k, { d, sig: "", at: 0 }); } catch {}
export const forget = () => { mem.clear(); for (const k of [...KEEP, "in", "down"]) try { localStorage.removeItem(k); } catch {} };
/** The time of the answer changes with every answer, so it doesn't count as news. */
const sign = (j: any) => JSON.stringify(j, (k, v) => (k === "now" || k === "beat" ? 0 : v));
function put(path: string, d: any, sig = sign(d)) { const was = mem.get(path); if (was && was.sig === sig) { was.at = Date.now(); if (d.now) { was.d.now = d.now; was.d.beat = d.beat; } return tellAll(path, ""); } mem.set(path, { d, sig, at: Date.now() }); if (KEEP.includes(path)) setTimeout(() => { try { localStorage.setItem(path, JSON.stringify(d)); } catch {} }, 300); if (path === "home") { dispatchEvent(new CustomEvent("home", { detail: d })); try { localStorage.setItem("down", JSON.stringify({ sites: d.sites.map((s: any) => ({ n: s.name, u: s.url })), at: Date.now(), v: __V__ })); } catch {} } tellAll(path, ""); }
const tellAll = (path: string, err: string) => subs.get(path)?.forEach((f) => f(err));
/** One request at a time for each thing, however many pages show it. */
export const refresh = (path: string): Promise<void> => { let p = busy.get(path); if (!p) busy.set(path, (p = api(path).then((d) => put(path, d), (e) => tellAll(path, (e as Error).message)).finally(() => busy.delete(path)))); return p; };
addEventListener("fresh", () => { for (const [k, l] of subs) if (l.size) void refresh(k); });
/** Shows what it had last time at once, then the fresh version. A page is only drawn again when something on it really changed. */
export function useLoad<T = any>(path: string, every = 0) {
  const { shown } = useSpot(), vis = useRef(shown), [, draw] = useState(0), [err, setErr] = useState(""), last = useRef<any>(undefined), got = mem.get(path); last.current = got?.d; vis.current = shown;
  useEffect(() => { const f = (e: string) => { if (!vis.current) return; setErr(e); if (mem.get(path)?.d !== last.current) draw((n) => n + 1); }; let l = subs.get(path); if (!l) subs.set(path, (l = new Set())); l.add(f); if (mem.get(path)?.d !== last.current) draw((n) => n + 1); return () => { l!.delete(f); }; }, [path]);
  useEffect(() => { if (!shown) return; if (mem.get(path)?.d !== last.current) draw((n) => n + 1); const age = Date.now() - (mem.get(path)?.at ?? 0); if (age > 4000) void refresh(path); const go = () => { if (!document.hidden) void refresh(path); }, id = every ? setInterval(go, every) : 0; document.addEventListener("visibilitychange", go); return () => { clearInterval(id); document.removeEventListener("visibilitychange", go); }; }, [path, shown, every]);
  return { d: (got?.d ?? null) as T | null, err, load: () => refresh(path), set: (d: T) => put(path, d) };
}
/** Starts fetching a page while the finger is still down, so it is often there before the page has slid in. */
const ahead = (to: string) => { const m = /^\/(site|client)\/([^/?]+)(?:$|\?|\/edit)/.exec(to); if (m && m[2] !== "new" && Date.now() - (mem.get(`${m[1]}/${m[2]}`)?.at ?? 0) > 15000) void refresh(`${m[1]}/${m[2]}`); };

/* Moving around */
export { back, go };
/** Phone photos are far too big to send as they are. Drawing one again also leaves its hidden details, like where it was taken, behind. */
export async function shrink(f: File, most = 1600, q = 0.84): Promise<string> { const u = await new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = no; r.readAsDataURL(f); }), i = new Image(); i.src = u; await i.decode(); const k = Math.min(1, most / Math.max(i.naturalWidth, i.naturalHeight)), c = document.createElement("canvas"); c.width = Math.round(i.naturalWidth * k); c.height = Math.round(i.naturalHeight * k); c.getContext("2d")!.drawImage(i, 0, 0, c.width, c.height); return c.toDataURL("image/jpeg", q); }
export const link = (to: string) => ({ href: to, onPointerDown: () => ahead(to), onClick: (e: MouseEvent) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); go(to); } });

/* Small messages */
export const toast = (t: string) => dispatchEvent(new CustomEvent("toast", { detail: t }));
export function Toasts() { const [t, set] = useState<{ t: string; k: number } | null>(null); useEffect(() => { let id: any; const f = (e: Event) => { set({ t: (e as CustomEvent).detail, k: Date.now() }); clearTimeout(id); id = setTimeout(() => set(null), 3200); }; addEventListener("toast", f); return () => removeEventListener("toast", f); }, []); return <div role="status" aria-live="polite">{t && <div class="toast" key={t.k}>{t.t}</div>}</div>; }
export const copy = async (t: string, say = "Copied") => { try { await navigator.clipboard.writeText(t); toast(say); } catch { toast("Couldn't copy. Press and hold the text instead."); } };

/* Words for times and amounts */
/** The same, as part of a sentence. */
export const since = (t: number) => { const a = ago(t); return a === "now" ? "just now" : /\d (min|h|d)$/.test(a) ? `${a} ago` : a; };
export const ago = (t: number) => { if (!t) return "never"; const m = Math.round((Date.now() - t) / 60000); if (m < 1) return "now"; if (m < 60) return `${m} min`; if (m < 1440) return `${Math.round(m / 60)} h`; if (m < 10080) return `${Math.round(m / 1440)} d`; return new Date(t).toLocaleDateString("en-SG", { day: "numeric", month: "short" }); };
export const when = (t: number) => new Date(t).toLocaleString("en-SG", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
export const date = (s: string) => new Date(`${s}T12:00:00`).toLocaleDateString("en-SG", { day: "numeric", month: "short", year: "numeric" });
export const secs = (ms: number) => (ms < 950 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(1)} s`);
export const money = (c: number) => `$${(c / 100).toLocaleString("en-SG", { minimumFractionDigits: c % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;
export const host = (u: string) => { try { return new URL(u).host.replace(/^www\./, ""); } catch { return u; } };

/** Counts up to a number the first time it is seen. It writes the number itself, so nothing else is drawn again. */
export function Count({ n }: { n: number }) { const el = useRef<HTMLDataElement>(null), from = useRef(n > 3 ? Math.round(n * 0.6) : n); useEffect(() => { const a = from.current, t = el.current!; from.current = n; if (a === n || matchMedia("(prefers-reduced-motion: reduce)").matches) { t.textContent = String(n); return; } const t0 = performance.now(); let raf = 0; const f = (x: number) => { const k = Math.min(1, (x - t0) / 520); t.textContent = String(Math.round(a + (n - a) * (1 - (1 - k) ** 3))); if (k < 1) raf = requestAnimationFrame(f); }; raf = requestAnimationFrame(f); return () => cancelAnimationFrame(raf); }, [n]); return <data ref={el}>{n}</data>; }
/** A time such as "3 min ago" that keeps itself right. */
export function Since({ t, pre = "" }: { t: number; pre?: string }) { const el = useRef<HTMLDataElement>(null), say = () => `${pre}${since(t)}`; useEffect(() => { const f = () => { if (el.current && el.current.textContent !== say()) el.current.textContent = say(); }; f(); const id = setInterval(f, 20000); return () => clearInterval(id); }, [t, pre]); return <data ref={el}>{say()}</data>; }

/* Page */
export type Ic = ComponentType<any>;
type PageP = { title: string; lead?: ComponentChildren; tone?: string; children?: ComponentChildren; tab?: boolean; hero?: ComponentChildren; right?: ComponentChildren; left?: ComponentChildren; foot?: ComponentChildren; feel?: Feel | ""; k?: string };
/** Every page is Fella's sky with a white sheet lying over it. He looks over the edge, and the small title appears once the big one is gone. */
export function Page({ title, lead, tone, children, tab, hero, right, left, foot, feel = "rest", k = "" }: PageP) {
  const { shown } = useSpot(), scr = useRef<HTMLDivElement>(null), end = useRef<HTMLElement>(null), hd = useRef<HTMLElement>(null);
  useEffect(() => { if (shown) document.title = title === "Home" ? "Fella" : `${title} · Fella`; }, [title, shown]);
  useEffect(() => { if (typeof IntersectionObserver === "undefined") return; const io = new IntersectionObserver(([e]) => hd.current?.classList.toggle("solid", !e.isIntersecting && e.boundingClientRect.top < 200), { root: scr.current, rootMargin: "-56px 0px 0px 0px" }); io.observe(end.current!); return () => io.disconnect(); }, []);
  useEffect(() => { if (!shown) return; const f = () => scr.current?.scrollTo({ top: 0, behavior: "smooth" }); addEventListener("totop", f); return () => removeEventListener("totop", f); }, [shown]);
  usePull(scr, !!tab);
  return <><header class={`hd ${hero ? "over" : ""}`} ref={hd}>{left ?? (tab ? <span class="gap44" /> : <IB icon={ChevronLeft} label="Back" onClick={back} />)}<b aria-hidden="true">{title}</b>{right ?? <span class="gap44" />}</header>
    <main class={`scr ${k}`} ref={scr}>{hero ?? <div class={`crown ${tab ? "tab" : ""}`}><div class="tt"><h1>{title}</h1>{lead && <p class={tone}>{lead}</p>}</div>{!tab && feel && <span class="him0"><Fella size={92} feel={feel} live onTap={() => {}} /></span>}</div>}<i class="edge" ref={end} /><div class={`sheet0 ${tab ? "tab" : ""}`}>{children}</div></main>{foot && <div class="foot">{foot}</div>}</>;
}
/** Pull down on a main page and Fella stretches with it. Let go far enough and everything is checked again. */
function usePull(scr: { current: HTMLDivElement | null }, on: boolean) {
  useEffect(() => { const el = scr.current; if (!on || !el) return; let y0 = -1, far = 0, ready = false; const him = () => document.querySelector<HTMLElement>(".him .pull");
    const down = (e: TouchEvent) => { y0 = el.scrollTop <= 0 && !(e.target as Element).closest("input, textarea") ? e.touches[0].clientY : -1; far = 0; ready = false; };
    const move = (e: TouchEvent) => { if (y0 < 0) return; if (el.scrollTop > 2) { y0 = -1; return; } far = Math.max(0, e.touches[0].clientY - y0); const k = 1 - Math.exp(-far / 150), h = him(); if (h) h.style.transform = `translate3d(0,${(k * 26).toFixed(1)}px,0) scale(${(1 - k * 0.14).toFixed(3)},${(1 + k * 0.42).toFixed(3)})`; if (!ready && far > 118) { ready = true; navigator.vibrate?.(8); } else if (ready && far < 100) ready = false; };
    const up = () => { if (y0 < 0) return; y0 = -1; const h = him(); if (h?.style.transform) { const from = h.style.transform; h.style.transform = ""; h.animate?.([{ transform: from }, { transform: "translate3d(0,-14px,0) scale(1.1,.84)", offset: 0.4 }, { transform: "scale(.96,1.05)", offset: 0.7 }, { transform: "none" }], { duration: 460, easing: "ease-out" }); } if (ready) dispatchEvent(new Event("fresh")); };
    el.addEventListener("touchstart", down, { passive: true }); el.addEventListener("touchmove", move, { passive: true }); el.addEventListener("touchend", up); el.addEventListener("touchcancel", up);
    return () => { el.removeEventListener("touchstart", down); el.removeEventListener("touchmove", move); el.removeEventListener("touchend", up); el.removeEventListener("touchcancel", up); }; }, [on]);
}
export const IB = ({ icon: I, label, onClick }: { icon: Ic; label: string; onClick: () => void }) => <button class="ib" aria-label={label} title={label} onClick={onClick}><I size={22} strokeWidth={2.1} /></button>;
export const Section = ({ title, action, children }: { title: string; action?: ComponentChildren; children: ComponentChildren }) => <section class="sec"><header><h2 class="h2">{title}</h2>{action}</header>{children}</section>;
type RowP = { title: ComponentChildren; sub?: ComponentChildren; tone?: string; left?: ComponentChildren; icon?: Ic; right?: ComponentChildren; amount?: ComponentChildren; to?: string; onClick?: () => void; unread?: boolean; below?: ComponentChildren };
export function Row({ title, sub, tone, left, icon: I, right, amount, to, onClick, unread, below }: RowP) {
  const inner = <>{left ?? (I && <span class="ic"><I size={23} strokeWidth={1.9} /></span>)}<span class="t" style={{ display: "block" }}><div>{title}</div>{sub && <p class={tone}>{sub}</p>}{below}</span>{(amount != null || (right != null && typeof right !== "object")) ? <span class="r num">{amount != null && <b>{amount}</b>}{right}</span> : right}{(to || onClick) && amount == null && right == null && <ChevronRight class="go" size={18} />}</>, c = `row ${unread ? "unread" : ""}`;
  return to ? <a class={c} {...link(to)}>{inner}</a> : onClick ? <button class={c} onClick={onClick}>{inner}</button> : <div class={c}>{inner}</div>;
}
/** Waiting looks like his eyes, looking left and right. */
export const Dots = () => <span class="dots" aria-label="Working"><i /><i /></span>;
/** Waits for its own work, so nothing can be tapped twice. */
export function Btn({ children, onClick, kind = "", icon: I, disabled, submit }: { children: ComponentChildren; onClick?: () => unknown; kind?: string; icon?: Ic; disabled?: boolean; submit?: boolean }) { const [busy, set] = useState(false), live = useRef(true); useEffect(() => () => { live.current = false; }, []); return <button type={submit ? "submit" : "button"} class={`btn ${kind}`} disabled={disabled || busy} onClick={async () => { if (!onClick) return; set(true); try { await onClick(); } catch (e) { toast((e as Error).message); } if (live.current) set(false); }}>{busy ? <Dots /> : <>{I && <I size={20} strokeWidth={1.9} />}{children}</>}</button>; }
export const Toggle = ({ on, label, set, disabled }: { on: boolean; label: string; set: (v: boolean) => void; disabled?: boolean }) => <button class="tog" role="switch" disabled={disabled} aria-checked={on} aria-label={label} onClick={() => { navigator.vibrate?.(5); set(!on); }}><i><b /><b /></i></button>;
export function Field({ label, hint, area, ...p }: { label: string; hint?: string; area?: boolean; [k: string]: any }) { return <label class="field"><span>{label}</span>{p.children ? <select {...p} /> : area ? <textarea {...p} /> : <input {...p} />}{hint && <small>{hint}</small>}</label>; }
export function Seg<V extends string>({ items, value, set }: { items: [V, string][]; value: V; set: (v: V) => void }) { const i = Math.max(0, items.findIndex((x) => x[0] === value)); return <div class="seg" role="tablist"><i style={{ width: `calc((100% - 8px) / ${items.length})`, transform: `translateX(${i * 100}%)` }} />{items.map(([v, l]) => <button key={v} role="tab" aria-selected={v === value} class={v === value ? "on" : ""} onClick={() => set(v)}>{l}</button>)}</div>; }
export const Facts = ({ rows }: { rows: ([string, ComponentChildren] | false | null | undefined | 0 | "")[] }) => <dl class="facts">{(rows.filter(Boolean) as [string, ComponentChildren][]).map(([a, b]) => <div key={a}><dt>{a}</dt><dd>{b}</dd></div>)}</dl>;
/** Nothing here, something broke, or he is waiting: Fella says so himself. */
export const Empty = ({ title, body, children, feel = "rest" }: { title: string; body: string; children?: ComponentChildren; feel?: Feel }) => <div class="empty"><Fella size={128} feel={feel} onTap={() => {}} /><h2 class="h2">{title}</h2><p class="mu">{body}</p>{children && <div class="ec">{children}</div>}</div>;
export const Wait = ({ err, pics }: { err?: string; pics?: boolean }) => err ? <Empty feel="worry" title="Couldn't load this" body={err}><Btn kind="ghost sm" icon={RotateCw} onClick={() => dispatchEvent(new Event("fresh"))}>Try again</Btn></Empty> : <div class="wait" aria-label="Loading">{pics ? <div class="grid">{[0, 1, 2, 3].map((i) => <i key={i} class="skel pic" />)}</div> : [0, 1, 2, 3, 4].map((i) => <div key={i} class="wr"><i class="skel" /><span><b class="skel" /><em class="skel" /></span></div>)}</div>;

/* Pictures of sites */
/** Pictures come in the size they are shown at: "s" is a few kilobytes, for lists and marks. */
export const shotSrc = (id: string, size = "") => `/api/file/${id}${size && /-p$/.test(id) ? `?size=${size}` : ""}`;
/** A picture of a website. Until the first one is taken, its first letter stands in. */
export function Shot({ id, name, wide, state = "", children }: { id?: string; name: string; wide?: boolean; state?: string; children?: ComponentChildren }) { return <span class={`shotp ${wide ? "w" : ""} ${state}`}>{id ? <img src={shotSrc(wide ? id.replace(/-p$/, "-l") : id)} alt="" loading="lazy" decoding="async" draggable={false} /> : <b>{name[0]?.toUpperCase()}</b>}{children}</span>; }
/** Two pictures of the same page. Drag the line to see what changed. */
export function Compare({ a, b, la = "Before", lb = "After" }: { a: string; b: string; la?: string; lb?: string }) {
  const box = useRef<HTMLDivElement>(null); return <div class="cmp" ref={box} style={{ "--v": "50%" }}><img src={shotSrc(a)} alt={la} decoding="async" draggable={false} /><img class="top" src={shotSrc(b)} alt={lb} decoding="async" draggable={false} /><em class="la">{la}</em><em class="lb">{lb}</em><i><span><b /><b /></span></i><input type="range" min="0" max="100" defaultValue="50" aria-label={`${la} or ${lb}`} onInput={(e) => box.current!.style.setProperty("--v", `${e.currentTarget.value}%`)} /></div>;
}
/** A round button with its word underneath. */
export function Act({ icon: I, label, onClick, to, href, tone = "" }: { icon: Ic; label: string; onClick?: () => unknown; to?: string; href?: string; tone?: string }) { const x = <><span><I size={22} strokeWidth={1.9} /></span>{label}</>; return href ? <a class={`act1 ${tone}`} href={href} target="_blank" rel="noopener">{x}</a> : to ? <a class={`act1 ${tone}`} {...link(to)}>{x}</a> : <button class={`act1 ${tone}`} onClick={onClick}>{x}</button>; }
/** How much of something is used, as a ring that fills. */
export function Ring({ v, label, sub, tone = "" }: { v: number; label: ComponentChildren; sub: string; tone?: string }) { const c = 2 * Math.PI * 34, k = Math.min(1, Math.max(0.012, v)); return <div class={`ring1 ${tone}`}><div><svg width="84" height="84" viewBox="0 0 84 84" aria-hidden="true"><circle cx="42" cy="42" r="34" /><circle class="f" cx="42" cy="42" r="34" stroke-dasharray={`${(c * k).toFixed(1)} ${c.toFixed(1)}`} transform="rotate(-90 42 42)" /></svg><b>{label}</b></div><span>{sub}</span></div>; }
/** A small mark for a site: a corner of its own front page. */
export const Fav = ({ id, name, size = 40 }: { id?: string; name: string; size?: number }) => <i class="favp" style={{ width: size, height: size }}>{id ? <img src={shotSrc(id, "s")} alt="" loading="lazy" decoding="async" /> : name[0]?.toUpperCase()}</i>;

/** A sheet from the bottom. Drag it down, tap outside, or press Escape to put it away. */
export function Sheet({ close, children, tall }: { close: () => void; children: (shut: (then?: () => void) => void) => ComponentChildren; tall?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null), box = useRef<HTMLDivElement>(null), gone = useRef(false), d = useRef({ y: 0, t: 0, by: 0, on: false }), EASE = "cubic-bezier(.32,.72,0,1)", calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  useLayoutEffect(() => { ref.current?.showModal(); if (!calm()) box.current?.animate?.([{ transform: "translate3d(0,100%,0)" }, { transform: "none" }], { duration: 420, easing: EASE }); }, []);
  const shut = (then?: () => void) => { if (gone.current) return; gone.current = true; const end = () => { ref.current?.close(); close(); then?.(); }, b = box.current; if (!b?.animate || calm()) return end(); ref.current!.classList.add("bye"); b.animate([{ transform: `translate3d(0,${d.current.by}px,0)` }, { transform: "translate3d(0,105%,0)" }], { duration: 260, easing: "cubic-bezier(.4,0,1,1)", fill: "forwards" }).onfinish = end; };
  const move = (by: number) => { d.current.by = by; box.current!.style.transform = by ? `translate3d(0,${by}px,0)` : ""; };
  return <dialog class="sheet" ref={ref} onCancel={(e) => { e.preventDefault(); shut(); }} onClick={(e) => { if (e.target === ref.current) shut(); }}><div class={`sb0 ${tall ? "tall" : ""}`} ref={box}>
    <i class="grab" onPointerDown={(e) => { d.current = { y: e.clientY, t: e.timeStamp, by: 0, on: true }; e.currentTarget.setPointerCapture?.(e.pointerId); }} onPointerMove={(e) => { if (d.current.on) { const y = e.clientY - d.current.y; move(y > 0 ? y : y / 5); } }} onPointerUp={(e) => { const x = d.current; if (!x.on) return; x.on = false; const v = x.by / Math.max(1, e.timeStamp - x.t); if (x.by > 120 || v > 0.55) shut(); else { const from = x.by; move(0); box.current!.animate?.([{ transform: `translate3d(0,${from}px,0)` }, { transform: "none" }], { duration: 320, easing: EASE }); } }} />{children(shut)}</div></dialog>;
}

/* Asking before anything that can't be undone */
type Q = { title: string; body: string; yes: string; danger?: boolean; done: (v: boolean) => void };
let pop: (q: Q) => void = () => {};
export const sure = (q: Omit<Q, "done">) => new Promise<boolean>((done) => pop({ ...q, done }));
export function Asker() { const [q, set] = useState<Q | null>(null), said = useRef(false); pop = (x) => { said.current = false; set(x); }; return q ? <Sheet key={q.title + q.body} close={() => { q.done(said.current); set(null); }}>{(shut) => <><Fella size={84} feel={q.danger ? "worry" : "point"} /><h2 class="h2">{q.title}</h2><p>{q.body}</p><div class="stack"><button class={`btn ${q.danger ? "danger" : ""}`} onClick={() => { said.current = true; shut(); }}>{q.yes}</button><button class="btn ghost" onClick={() => shut()}>Not now</button></div></>}</Sheet> : null; }
