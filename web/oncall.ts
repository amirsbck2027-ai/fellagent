/** What the call is doing right now, for the pages it carries on behind. */
import { useEffect, useState } from "preact/hooks";
import { warm } from "./line";
import type { Feel } from "./fella";
export type Calling = { on: boolean; phase: string; sec: number; mute: boolean; deaf: boolean; said: string; line: string; why: string; feel: Feel; deal: any; ask: (t: string) => void; hush: () => void; end: () => void; again: () => void; settled: (id: number) => Promise<void> };
let now: Calling | null = null; const subs = new Set<() => void>();
export const setCall = (c: Calling | null) => { now = c; subs.forEach((f) => f()); };
export function useCall() { const [, draw] = useState(0); useEffect(() => { const f = () => draw((n) => n + 1); subs.add(f); return () => { subs.delete(f); }; }, []); return now; }
/** Starts a call without leaving the page you're on. */
export const callHere = () => { (document.activeElement as HTMLElement | null)?.blur?.(); warm(); dispatchEvent(new Event("call-here")); };
export const clock = (n: number) => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, "0")}`;
