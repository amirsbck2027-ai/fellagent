/**
 * Moving around. The five main pages stay open behind each other, so going back to one is instant and it is where you left it.
 * Anything else slides over the top, and the page under it keeps its place. Only whole pages move, never what is on them.
 */
import { createContext } from "preact";
import { useContext, useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
export const ROOTS = ["/", "/inbox", "/ask", "/sites", "/clients"];
const path = (u: string) => u.split("?")[0], isRoot = (u: string) => ROOTS.includes(path(u));
/** Which main page a page belongs to. */
export const family = (u: string) => { const a = path(u).split("/")[1] ?? ""; return /^(site|sites|changed|visits|make|style|styles|app|apps)$/.test(a) ? "/sites" : /^(client|clients|invoice|lead|waitlist|snap)$/.test(a) ? "/clients" : /^(inbox|message|issue|activity|request)$/.test(a) ? "/inbox" : /^(ask|live|did|tasks|files|forms|talk|jobs|job|brain|fix|learned|ideas|tonight|shop)$/.test(a) ? "/ask" : "/"; };
/** Pages that come up from the bottom and cover everything. */
const RISE = /^\/(live|alarm|brief|talk)(\/|$)/;
type Lay = { k: number; u: string };
type Nav = { root: string; rootU: Record<string, string>; stack: Lay[]; out: Lay | null; how: "" | "push" | "pop" };
let key = 1, at = (history.state?.i as number) ?? 0; if (history.state?.i === undefined) history.replaceState({ i: 0 }, "");
const here = () => location.pathname + location.search, log: Lay[] = []; log[at] = { k: key++, u: here() };
let nav: Nav = undefined as any; nav = read("", null); const subs = new Set<() => void>(), tell = () => subs.forEach((f) => f());
function read(how: Nav["how"], out: Lay | null): Nav {
  const rootU = nav?.rootU ?? {}, stack: Lay[] = []; let root = "";
  for (let i = at; i >= 0; i--) { const l = log[i]; if (!l) break; if (isRoot(l.u)) { root = path(l.u); rootU[root] = l.u; break; } stack.unshift(l); }
  return { root: root || (nav && nav.stack.length ? nav.root : family(stack[0]?.u ?? "/")), rootU: { ...rootU }, stack, out, how };
}
export const wide = () => innerWidth >= 900;
export function go(u: string, replace = false) {
  const now = log[at].u; if (u === now) return void dispatchEvent(new Event("totop"));
  const swap = replace || (isRoot(u) && isRoot(now)); if (!swap) at++; log.length = at; log[at] = { k: key++, u }; history[swap ? "replaceState" : "pushState"]({ i: at }, "", u);
  const deep = nav.stack.length; nav = read("", null); nav.how = !isRoot(u) && nav.stack.length > deep ? "push" : ""; tell();
}
let tapped = false;
export const back = () => { if (at > 0) { tapped = true; history.back(); } else { const f = family(log[at].u); go(f === log[at].u ? "/" : f, true); } };
addEventListener("popstate", (e) => { const i = (e as PopStateEvent).state?.i ?? 0, was = nav.stack.at(-1) ?? null, down = i < at; at = i; log[at] ??= { k: key++, u: here() }; const deep = nav.stack.length, mine = tapped; tapped = false; nav = read("", null);
  // A swipe from the edge already slides the page on an iPhone, so only a tap on Back is animated here.
  if (down && mine && was && nav.stack.length < deep) { nav.how = "pop"; nav.out = was; } tell(); });
export function useNav() { const [, set] = useState(0); useEffect(() => { const f = () => set((n) => n + 1); subs.add(f); return () => { subs.delete(f); }; }, []); return nav; }
/** The address without what is after the question mark. */
export const spotNow = () => path(log[at].u);

/** Where a page is, and whether anyone can see it. Hidden pages don't fetch or move anything. */
export type Spot = { path: string; q: URLSearchParams; shown: boolean };
export const SpotBox = createContext<Spot>({ path: "/", q: new URLSearchParams(), shown: true });
export const useSpot = () => useContext(SpotBox);
const spot = (u: string, shown: boolean): Spot => ({ path: path(u), q: new URLSearchParams(u.split("?")[1] ?? ""), shown });
const EASE = "cubic-bezier(.32,.72,0,1)";
export function Stage({ page, roots, over }: { page: (path: string) => any; roots?: any; over?: any }) {
  const n = useNav(), box = useRef<HTMLDivElement>(null), seen = useRef(new Set<string>()), top = n.stack.at(-1), under = n.stack.at(-2); seen.current.add(n.root);
  const lays = [...n.stack, ...(n.out ? [n.out] : [])], el = (k: number | string) => box.current?.querySelector<HTMLElement>(`[data-k="${k}"]`);
  useLayoutEffect(() => {
    const how = n.how, who = how === "pop" ? n.out : top; if (!how || !who) return; const a = el(who.k), below = how === "pop" ? (top ? el(top.k) : el("root")) : under ? el(under.k) : el("root"), up = RISE.test(who.u) || wide(), done = () => { if (nav.out === who) { nav = { ...nav, out: null, how: "" }; tell(); } };
    if (!a?.animate || matchMedia("(prefers-reduced-motion: reduce)").matches) return done();
    const off = wide() ? "translate3d(0,14px,0)" : up ? "translate3d(0,100%,0)" : "translate3d(100%,0,0)", o = { duration: wide() ? 200 : 430, easing: EASE, fill: "backwards" as const }, x = [{ transform: off, ...(wide() ? { opacity: 0 } : {}) }, { transform: "none", ...(wide() ? { opacity: 1 } : {}) }], y = [{ transform: "none", opacity: 1 }, { transform: "translate3d(-27%,0,0)", opacity: 0.8 }];
    if (how === "push") { a.animate(x, o); if (!up) below?.animate(y, o); } else { const z = a.animate([...x].reverse(), { ...o, duration: o.duration * 0.86, fill: "both" }); z.onfinish = done; if (!up) below?.animate([...y].reverse(), { ...o, duration: o.duration * 0.86 }); setTimeout(done, 700); }
  }, [n]);
  const rootOn = !n.stack.length, covered = (k: Lay) => n.stack.indexOf(k) < n.stack.length - 2 && !n.out;
  return <div class="stage0" ref={box}><div class={`lay root0 ${rootOn ? "" : "under"}`} data-k="root" inert={!rootOn}>{roots}{ROOTS.filter((r) => seen.current.has(r)).map((r) => <section key={r} class="pane0" hidden={r !== n.root}><SpotBox.Provider value={spot(n.rootU[r] ?? r, rootOn && r === n.root)}>{page(r)}</SpotBox.Provider></section>)}</div>
    {lays.map((l) => <section key={l.k} data-k={l.k} class={`lay push0 ${RISE.test(l.u) ? "rise" : ""}`} hidden={covered(l)} inert={l !== top}><SpotBox.Provider value={spot(l.u, l === top)}>{page(path(l.u))}</SpotBox.Provider></section>)}{over}</div>;
}
/** Runs once each time a page comes into view. */
export function useShown(f: () => void) { const { shown } = useSpot(), keep = useRef(f); keep.current = f; useEffect(() => { if (shown) keep.current(); }, [shown]); }
