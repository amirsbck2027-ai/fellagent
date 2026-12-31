/** The line to Fella's computer: what he is doing, and what he sees. Only open while someone is looking. */
import { createContext } from "preact";
import { useContext, useEffect, useRef, useState } from "preact/hooks";
import { toast } from "./kit";
export type Tab = { id: number; title: string; url: string; host: string; site: string; name: string; as: string; wide: boolean; loading: boolean; hidden: boolean; stopped: number; ask: string };
export type Now = { busy: boolean; say: string; steps: string[]; tabs: Tab[]; on: number; left: number; roomy?: boolean };
export type RingIn = { issue: number; say: string; site: string };
export type Move = { tab: number; x: number; y: number; do: string; say: string; k: number };
const NONE: Now = { busy: false, say: "", steps: [], tabs: [], on: 0, left: 600 };
export function useLive(active: boolean, done: () => void) {
  const [now, set] = useState<Now>(NONE), [move, setMove] = useState<Move | null>(null), [on, setOn] = useState(false), [ring, setRing] = useState<RingIn | null>(null), ws = useRef<WebSocket | null>(null), pic = useRef<{ tab: number; d: string } | null>(null), paint = useRef<Set<() => void>>(new Set()), finish = useRef(done); finish.current = done;
  useEffect(() => {
    if (!active) return; let dead = false, wait = 600, t: any = 0;
    const open = () => { if (dead || document.hidden || ws.current) return; const s = new WebSocket(`${location.origin.replace("http", "ws")}/api/live`); ws.current = s; s.onopen = () => { wait = 600; setOn(true); };
      s.onmessage = (e) => { const m = JSON.parse(e.data); if (m.t === "pic") { pic.current = m; paint.current.forEach((f) => f()); } else if (m.t === "state") { set(m); if (!m.tabs.length) { pic.current = null; setMove(null); } } else if (m.t === "move") setMove({ ...m, k: Date.now() }); else if (m.t === "done") finish.current(); else if (m.t === "ring") setRing(m); else if (m.t === "oops") toast(m.say); };
      s.onclose = () => { if (ws.current === s) ws.current = null; setOn(false); if (!dead && !document.hidden) { t = setTimeout(open, wait); wait = Math.min(15000, wait * 2); } }; };
    const see = () => { if (document.hidden) { ws.current?.close(); ws.current = null; } else { clearTimeout(t); open(); finish.current(); } }; open(); document.addEventListener("visibilitychange", see);
    return () => { dead = true; clearTimeout(t); document.removeEventListener("visibilitychange", see); ws.current?.close(); ws.current = null; };
  }, [active]);
  return { now, set, move, on, pic, paint, ring, quiet: () => setRing(null), send: (x: object) => { if (ws.current?.readyState === 1) ws.current.send(JSON.stringify(x)); else toast("Lost the connection for a moment. Try again."); } };
}
export type Live = ReturnType<typeof useLive>;
export const LiveBox = createContext<Live | null>(null);
/** Every page shares one line, so the bar at the bottom always knows what he is doing. */
export const useNow = () => useContext(LiveBox)!;
