/**
 * Fella himself. He is built from plain boxes instead of one drawing, so the phone's graphics chip moves him
 * and he stays smooth while a page is loading or scrolling. What he holds is a still drawing.
 */
import type { ComponentChildren } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
export type Feel = "rest" | "wave" | "think" | "read" | "work" | "happy" | "worry" | "listen" | "sleep" | "wow" | "call" | "rain" | "fix" | "carry" | "point" | "off" | "speak" | "dizzy";
const INK = "#16161a", RED = "#d3152f";
const Prop = ({ c, children }: { c: string; children: ComponentChildren }) => <svg class={`fp ${c}`} viewBox="0 0 120 120" aria-hidden="true">{children}</svg>;
const HOLD: Partial<Record<Feel, any>> = {
  read: <Prop c="p-lens"><path d="M84 81l13 15" stroke={INK} stroke-width="7" stroke-linecap="round" /><circle cx="74" cy="67" r="17" fill="#d9effb" stroke={INK} stroke-width="5" /><rect x="67" y="54" width="14" height="27" rx="7" fill={INK} /><path d="M62 62q3-7 9-8" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" /></Prop>,
  work: <Prop c="p-lap"><path d="M30 84h60l5 24H25z" fill="#3a3a42" /><path d="M30 84h60l1.5 7h-63z" fill="#63636d" /><rect x="21" y="107" width="78" height="6" rx="3" fill={INK} /></Prop>,
  call: <Prop c="p-tel"><rect x="93" y="42" width="17" height="33" rx="4.5" fill={INK} /><rect x="95.5" y="46" width="12" height="24" rx="2" fill="#8cc8f0" /><path d="M115 47q7 11 0 23" fill="none" stroke={RED} stroke-width="3.5" stroke-linecap="round" /><path d="M121 41q11 17 0 35" fill="none" stroke={RED} stroke-width="3.5" stroke-linecap="round" /></Prop>,
  rain: <Prop c="p-umb"><path d="M99 85V20" stroke={INK} stroke-width="4" stroke-linecap="round" /><path d="M99 85q0 9-8 9-6 0-6-6" fill="none" stroke={INK} stroke-width="4" stroke-linecap="round" /><path d="M10 27Q18-15 62-15t52 42q-9-8-17.5 0-9-8-17.5 0-9-8-17.5 0-9-8-17.5 0-9-8-17.5 0Q18 19 10 27z" fill={RED} /><path d="M62-15q-24 4-35 42 8.5-8 17.5 0Q46-2 62-15z" fill="#ea3c55" /><path d="M62-15v-5" stroke={INK} stroke-width="4" stroke-linecap="round" /></Prop>,
  fix: <Prop c="p-span"><path d="M101 82l-9-31" stroke="#85858f" stroke-width="8" stroke-linecap="round" /><path d="M82 45a12.5 12.5 0 1 1 18-9l-10 1-3-8 7-7a12.5 12.5 0 0 0-12 23z" fill="#a9a9b4" /></Prop>,
  carry: <Prop c="p-let"><rect x="35" y="78" width="50" height="33" rx="7" fill="#fff" stroke={INK} stroke-width="3.5" /><path d="M37 82l23 16 23-16" fill="none" stroke={INK} stroke-width="3.5" stroke-linejoin="round" /><circle cx="60" cy="98" r="5.5" fill={RED} /></Prop>,
  off: <Prop c="p-plug"><path d="M96 88q14 2 16 11" fill="none" stroke={INK} stroke-width="4" stroke-linecap="round" /><rect x="104" y="98" width="16" height="12" rx="3" fill={INK} /><path d="M108.5 110v6M115.5 110v6" stroke={INK} stroke-width="3" stroke-linecap="round" /></Prop>,
};
/** Where each hand rests. Left, then right, on a 120 by 120 square. */
const HANDS: Partial<Record<Feel, [number, number, number, number]>> = { wave: [22, 84, 104, 44], think: [24, 86, 73, 97], read: [24, 86, 97, 96], work: [44, 102, 76, 102], happy: [17, 42, 103, 42], wow: [17, 48, 103, 48], worry: [31, 80, 89, 80], call: [24, 88, 98, 74], rain: [23, 86, 98, 80], fix: [24, 86, 101, 82], carry: [35, 95, 85, 95], point: [24, 86, 108, 58], listen: [23, 87, 101, 50], sleep: [32, 98, 88, 98], off: [22, 88, 96, 88], speak: [20, 78, 102, 70] };
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches, SPRING = "cubic-bezier(.3,1.6,.5,1)";
const FREE: Feel[] = ["rest", "listen", "wave", "rain", "carry", "point", "speak"];
/** Small unplanned things, so he never looks like a loop: a blink, a glance, a stretch, a little hop. */
function useLife(ref: { current: HTMLElement | null }, on: boolean, feel: Feel) {
  useEffect(() => {
    const el = ref.current; if (!on || !el?.animate || calm() || ["sleep", "happy", "dizzy", "off"].includes(feel)) return; let id: any = 0, seen = true;
    const eyes = [...el.querySelectorAll<HTMLElement>(".ey")], look = el.querySelector<HTMLElement>(".fg")!, body = el.querySelector<HTMLElement>(".fj")!, blink = () => eyes.forEach((e) => e.animate([{ transform: "none" }, { transform: "scaleY(.08)" }, { transform: "none" }], { duration: 170, easing: "ease-in-out" }));
    const next = () => { id = setTimeout(() => { if (seen && !document.hidden) { const r = Math.random();
      if (r < 0.6 || !FREE.includes(feel)) blink(); else if (r < 0.7) { blink(); setTimeout(blink, 230); }
      else if (r < 0.88) { const x = `${(Math.random() < 0.5 ? -1 : 1) * 9}%`; look.animate([{ transform: "none" }, { transform: `translate3d(${x},0,0)`, offset: 0.18 }, { transform: `translate3d(${x},0,0)`, offset: 0.8 }, { transform: "none" }], { duration: 1500, easing: "cubic-bezier(.4,0,.2,1)" }); setTimeout(blink, 90); }
      else if (r < 0.95) body.animate([{ transform: "none" }, { transform: "scale(1.07,.9)", offset: 0.25 }, { transform: "translate3d(0,-13%,0) scale(.96,1.05)", offset: 0.55 }, { transform: "scale(1.04,.96)", offset: 0.82 }, { transform: "none" }], { duration: 620, easing: "ease-out" });
      else body.animate([{ transform: "none" }, { transform: "scale(.93,1.09)", offset: 0.5 }, { transform: "none" }], { duration: 1100, easing: "ease-in-out" }); } next(); }, 1700 + Math.random() * 2900); };
    const io = typeof IntersectionObserver === "undefined" ? null : new IntersectionObserver(([e]) => { seen = e.isIntersecting; }); io?.observe(el); next(); return () => { clearTimeout(id); io?.disconnect(); };
  }, [on, feel]);
}
/** His eyes follow a finger or the mouse. One listener for everyone, once a frame. */
const eyes = new Set<HTMLElement>(); let point: PointerEvent | null = null, queued = 0;
const aim = () => { queued = 0; const e = point; if (!e) return; const l = [...eyes].map((g) => [g, g.parentElement!.getBoundingClientRect()] as const); for (const [g, r] of l) { if (!r.width) continue; const x = e.clientX - r.left - r.width / 2, y = e.clientY - r.top - r.height / 2, d = Math.hypot(x, y) || 1, k = Math.min(1, d / 160); g.style.transform = `translate3d(${((x / d) * 8 * k).toFixed(1)}%,${((y / d) * 6 * k).toFixed(1)}%,0)`; } };
const saw = (e: PointerEvent) => { point = e; if (!queued) queued = requestAnimationFrame(aim); };
if (typeof addEventListener !== "undefined") { addEventListener("pointermove", saw, { passive: true }); addEventListener("pointerdown", saw, { passive: true }); }

export function Fella({ feel = "rest", size = 96, onTap, live }: { feel?: Feel; size?: number; onTap?: () => void; live?: boolean }) {
  const ref = useRef<HTMLSpanElement>(null), [hit, setHit] = useState<Feel | "">(""), taps = useRef<number[]>([]), now = hit || feel, h = HANDS[now] ?? [21, 82, 99, 82], on = live ?? (size >= 70 || !!onTap); useLife(ref, on, now);
  useEffect(() => { const g = ref.current!.querySelector<HTMLElement>(".fe")!; if (!on || !FREE.includes(now)) return; eyes.add(g); return () => { eyes.delete(g); g.style.transform = ""; }; }, [on, now]);
  useEffect(() => { if (!hit) return; const id = setTimeout(() => setHit(""), hit === "dizzy" ? 2100 : 1300); return () => clearTimeout(id); }, [hit]);
  const tap = () => { const t = Date.now(); taps.current = [...taps.current.filter((x) => t - x < 1600), t]; setHit(taps.current.length > 3 ? "dizzy" : "happy"); ref.current?.querySelector(".fj")?.animate?.([{ transform: "scale(1.16,.8)" }, { transform: "translate3d(0,-17%,0) scale(.94,1.09)", offset: 0.4 }, { transform: "scale(1.06,.93)", offset: 0.75 }, { transform: "none" }], { duration: 560, easing: "ease-out" }); navigator.vibrate?.(8); onTap?.(); };
  const at = (x: number, y: number) => ({ transform: `translate3d(calc(var(--z) * ${x}px),calc(var(--z) * ${y}px),0)` });
  const art = <span ref={ref} class={`fella f-${now} ${on ? "on" : ""}`} style={{ "--z": size / 120 }} aria-hidden="true"><i class="fj"><i class="fb">
    {now === "rain" && HOLD.rain}<i class="fo" /><i class="fe"><i class="fg"><i class="ey l" /><i class="ey r" /><i class="ha l" /><i class="ha r" /></i>{now === "speak" && <i class="mo" />}</i>{now !== "rain" && HOLD[now]}
    <i class="pw l" style={at(h[0], h[1])}><b /></i><i class="pw r" style={at(h[2], h[3])}><b /></i>
    {now === "worry" && <i class="sweat" />}{now === "think" && <i class="puff"><b /><b /><b /></i>}{now === "sleep" && <i class="doze">z</i>}</i></i></span>;
  return onTap ? <button class="fbtn" aria-label="Say hello to Fella" onClick={tap}>{art}</button> : art;
}
/** How a site is doing, said with his eyes: open when it's fine, half shut when it needs a look, shut when it's down. */
export type Light = "green" | "amber" | "red" | "none";
export const Eyes = ({ l, size = 24, say }: { l: Light; size?: number; say?: string }) => <i class={`eyes ${l}`} style={{ "--s": `${size}px` }} role={say ? "img" : undefined} aria-label={say} aria-hidden={say ? undefined : true}><b /><b /></i>;
export { SPRING };
