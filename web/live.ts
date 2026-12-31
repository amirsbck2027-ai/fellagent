/** The line to Fella's computer: what he is doing, and what he sees. Only open while someone is looking. */
import { createContext } from "preact";
import { useContext, useEffect, useRef, useState } from "preact/hooks";
import { toast } from "./kit";
export type Tab = { id: number; title: string; url: string; host: string; site: string; name: string; as: string; wide: boolean; loading: boolean; hidden: boolean; /** A site with people's details. */ closed?: boolean; asleep?: boolean; stopped: number; ask: string };
/** Turns a picture into something that can be drawn at once. The phone unpacks it on the side, so nothing on the page waits for it. */
export const still = async (d: string): Promise<any> => await createImageBitmap(new Blob([Uint8Array.from(atob(d), (c) => c.charCodeAt(0))], { type: "image/jpeg" }));
export type Now = { busy: boolean; say: string; steps: string[]; tabs: Tab[]; on: number; left: number; roomy?: boolean };
export type RingIn = { issue: number; say: string; site: string };
export type Move = { tab: number; x: number; y: number; do: string; say: string; k: number };
/** What you pointed at, in percent of the page: left, top, width, height. */
export type Point = { tab: number; box: number[] };
const NONE: Now = { busy: false, say: "", steps: [], tabs: [], on: 0, left: 600 };
export function useLive(active: boolean, done: () => void) {
  const [now, set] = useState<Now>(NONE), [move, setMove] = useState<Move | null>(null), [on, setOn] = useState(false), [ring, setRing] = useState<RingIn | null>(null), ws = useRef<WebSocket | null>(null), pic = useRef<{ tab: number; d: string; at?: number } | null>(null), [pt, setPt] = useState<Point | null>(null), [learn, setLearn] = useState(0), calling = useRef(false), sent = useRef(false), paint = useRef<Set<() => void>>(new Set()), finish = useRef(done), looks = useRef<Set<{ n: number }>>(new Set()), words = useRef<{ t: string; f: Set<(t: string) => void> }>({ t: "", f: new Set() }), same = useRef(""), told = useRef(0); finish.current = done;
  const level = () => Math.max(0, ...[...looks.current].map((x) => x.n)), tell = () => { const n = level(); if ((n !== told.current || calling.current !== sent.current) && ws.current?.readyState === 1) { told.current = n; sent.current = calling.current; ws.current.send(JSON.stringify({ t: "see", n, call: sent.current })); } };
  useEffect(() => {
    if (!active) return; let dead = false, wait = 600, t: any = 0;
    const open = () => { if (dead || document.hidden || ws.current) return; const s = new WebSocket(`${location.origin.replace("http", "ws")}/api/live?see=${(told.current = level())}&call=${(sent.current = calling.current) ? 1 : 0}`); ws.current = s; s.onopen = () => { wait = 600; setOn(true); tell(); };
      s.onmessage = (e) => { const m = JSON.parse(e.data); if (m.t === "pic") { pic.current = m; paint.current.forEach((f) => f()); } else if (m.t === "text") { words.current.t = m.d; words.current.f.forEach((f) => f(m.d)); } else if (m.t === "state") { if (e.data !== same.current) { same.current = e.data; set(m); } if (!m.tabs.length) { pic.current = null; setMove(null); setPt(null); } } else if (m.t === "move") setMove({ ...m, k: Date.now() }); else if (m.t === "done") { words.current.t = ""; finish.current(); } else if (m.t === "pointed") { setPt(m.box ? m : null); if (m.say) toast(m.say); } else if (m.t === "learn") setLearn(m.tab); else if (m.t === "make") finish.current(); else if (m.t === "ring") setRing(m); else if (m.t === "oops") toast(m.say); };
      s.onclose = () => { if (ws.current === s) ws.current = null; setOn(false); if (!dead && !document.hidden) { t = setTimeout(open, wait); wait = Math.min(15000, wait * 2); } }; };
    const see = () => { if (document.hidden) { ws.current?.close(); ws.current = null; } else { clearTimeout(t); open(); finish.current(); } }; open(); document.addEventListener("visibilitychange", see);
    return () => { dead = true; clearTimeout(t); document.removeEventListener("visibilitychange", see); ws.current?.close(); ws.current = null; };
  }, [active]);
  /** Says how closely this page is watching: 2 for the live view, 1 for a small still. Pictures are only made and sent for what is on screen. */
  const watch = (n: number) => { const x = { n }; looks.current.add(x); queueMicrotask(tell); return () => { looks.current.delete(x); queueMicrotask(tell); }; };
  /** While you're on a call a page stays awake a little longer. */
  const call = (on: boolean) => { calling.current = on; tell(); };
  /** Points at a place on a page, or lets go of it. */
  const point = (p: { tab: number; x: number; y: number } | null) => { if (p) ws.current?.readyState === 1 ? ws.current.send(JSON.stringify({ t: "point", ...p })) : toast("Lost the connection for a moment. Try again."); else setPt((o) => { if (o && ws.current?.readyState === 1) ws.current.send(JSON.stringify({ t: "point", off: true })); return null; }); };
  return { learn, unlearn: () => { if (learn && ws.current?.readyState === 1) ws.current.send(JSON.stringify({ t: "unlearn", tab: learn })); setLearn(0); }, call, point, pt, watch, words, now, set, move, on, pic, paint, ring, quiet: () => setRing(null), send: (x: object) => { if (ws.current?.readyState === 1) ws.current.send(JSON.stringify(x)); else toast("Lost the connection for a moment. Try again."); } };
}
export type Live = ReturnType<typeof useLive>;
export const LiveBox = createContext<Live | null>(null);
/** Every page shares one line, so the bar at the bottom always knows what he is doing. */
export const useNow = () => useContext(LiveBox)!;
export function useWatch(live: Live, n: number) { useEffect(() => (n ? live.watch(n) : undefined), [n]); }
