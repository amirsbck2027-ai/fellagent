/** Fella himself. Two eyes, two hands and whatever he is holding, so you can tell what he's doing without reading. */
import { useEffect, useRef, useState } from "preact/hooks";
export type Feel = "rest" | "wave" | "think" | "read" | "work" | "happy" | "worry" | "listen" | "sleep" | "wow" | "call" | "rain" | "fix" | "carry" | "point" | "off" | "speak";
const INK = "#16161a", RED = "#c8102e";
const HOLD: Record<string, any> = {
  read: <g class="p-lens"><path d="M84 81l13 15" stroke={INK} stroke-width="7" stroke-linecap="round" /><circle cx="74" cy="67" r="17" fill="#d9effb" stroke={INK} stroke-width="5" /><rect class="big" x="67" y="54" width="14" height="27" rx="7" fill={INK} /><path d="M62 62q3-7 9-8" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" /></g>,
  work: <g><path d="M30 84h60l5 24H25z" fill="#3a3a42" /><path d="M30 84h60l1.5 7h-63z" fill="#63636d" /><rect x="21" y="107" width="78" height="6" rx="3" fill={INK} /></g>,
  call: <g class="p-tel"><rect x="93" y="42" width="17" height="33" rx="4.5" fill={INK} /><rect x="95.5" y="46" width="12" height="24" rx="2" fill="#8cc8f0" /><path class="r1" d="M115 47q7 11 0 23" fill="none" stroke={RED} stroke-width="3.5" stroke-linecap="round" /><path class="r2" d="M121 41q11 17 0 35" fill="none" stroke={RED} stroke-width="3.5" stroke-linecap="round" /></g>,
  rain: <g class="p-umb"><path d="M99 85V20" stroke={INK} stroke-width="4" stroke-linecap="round" /><path d="M99 85q0 9-8 9-6 0-6-6" fill="none" stroke={INK} stroke-width="4" stroke-linecap="round" /><path d="M10 27Q18-15 62-15t52 42q-9-8-17.5 0-9-8-17.5 0-9-8-17.5 0-9-8-17.5 0-9-8-17.5 0Q18 19 10 27z" fill={RED} /><path d="M62-15q-24 4-35 42 8.5-8 17.5 0Q46-2 62-15z" fill="#e2384f" /><path d="M62-15v-5" stroke={INK} stroke-width="4" stroke-linecap="round" /></g>,
  fix: <g class="p-span"><path d="M101 82l-9-31" stroke="#85858f" stroke-width="8" stroke-linecap="round" /><path d="M82 45a12.5 12.5 0 1 1 18-9l-10 1-3-8 7-7a12.5 12.5 0 0 0-12 23z" fill="#a9a9b4" /></g>,
  carry: <g><rect x="35" y="78" width="50" height="33" rx="5" fill="#fff" stroke={INK} stroke-width="3.5" /><path d="M37 82l23 16 23-16" fill="none" stroke={INK} stroke-width="3.5" stroke-linejoin="round" /><circle cx="60" cy="98" r="5.5" fill={RED} /></g>,
  off: <g><path d="M96 88q14 2 16 11" fill="none" stroke={INK} stroke-width="4" stroke-linecap="round" /><rect x="104" y="98" width="16" height="12" rx="3" fill={INK} /><path d="M108.5 110v6M115.5 110v6" stroke={INK} stroke-width="3" stroke-linecap="round" /></g>,
};
/** Where each hand rests. Left, then right. */
const HANDS: Record<string, [number, number, number, number]> = { wave: [22, 84, 104, 44], think: [24, 86, 73, 97], read: [24, 86, 97, 96], work: [44, 102, 76, 102], happy: [17, 42, 103, 42], worry: [31, 80, 89, 80], call: [24, 88, 98, 74], rain: [23, 86, 98, 80], fix: [24, 86, 101, 82], carry: [35, 95, 85, 95], point: [24, 86, 108, 58], listen: [23, 87, 101, 50], sleep: [32, 98, 88, 98], off: [22, 88, 96, 88], speak: [20, 78, 102, 70] };
const Ball = ({ id }: { id: string }) => <radialGradient id={id} cx=".36" cy=".24" r=".95"><stop offset="0" stop-color="#fff" /><stop offset=".6" stop-color="#f4f1ea" /><stop offset="1" stop-color="#cdc9c4" /></radialGradient>;
const BITS: [string, number, number][] = [["#8cc8f0", -34, -46], [RED, 30, -52], ["#2f9e5b", -52, -20], ["#dd9a2c", 52, -24], ["#8cc8f0", 10, -62], ["#dd9a2c", -14, -60]];

export function Fella({ feel = "rest", size = 96, onTap }: { feel?: Feel; size?: number; onTap?: () => void }) {
  const ref = useRef<SVGSVGElement>(null), [hit, setHit] = useState(0), now = hit ? "happy" : feel, h = HANDS[now] ?? [21, 82, 99, 82];
  useEffect(() => { // His eyes follow a finger or the mouse, unless he is busy looking at something else.
    if (!["rest", "listen", "wave", "rain", "carry"].includes(feel) || matchMedia("(prefers-reduced-motion: reduce)").matches) return; let raf = 0; const el = ref.current!;
    const f = (e: PointerEvent) => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { const r = el.getBoundingClientRect(), x = e.clientX - r.left - r.width / 2, y = e.clientY - r.top - r.height / 2, d = Math.hypot(x, y) || 1, k = Math.min(1, d / 180); el.style.setProperty("--ex", `${((x / d) * 9 * k).toFixed(1)}px`); el.style.setProperty("--ey", `${((y / d) * 7 * k).toFixed(1)}px`); }); };
    addEventListener("pointermove", f, { passive: true }); addEventListener("pointerdown", f, { passive: true }); return () => { cancelAnimationFrame(raf); removeEventListener("pointermove", f); removeEventListener("pointerdown", f); el.style.removeProperty("--ex"); el.style.removeProperty("--ey"); };
  }, [feel]);
  useEffect(() => { if (!hit) return; const id = setTimeout(() => setHit(0), 1500); return () => clearTimeout(id); }, [hit]);
  const art = <svg ref={ref} class={`fella ${now}`} width={size} height={size} viewBox="0 0 120 120" aria-hidden="true">
    <defs><Ball id="fl" /></defs>
    {now === "happy" && <g>{BITS.map(([c, x, y], i) => <rect class="bit" key={i} x="57" y="40" width="6" height="6" rx="1.5" fill={c} style={{ "--x": `${x}px`, "--y": `${y}px`, "--r": `${i * 70}deg` }} />)}</g>}
    <g class="fb">
      {now === "rain" && HOLD.rain}
      <circle cx="60" cy="64" r="39" fill="url(#fl)" />
      <g class="fe"><g class="fo"><rect class="fi l" x="44" y="52" width="9.5" height="21" rx="4.75" /><rect class="fi r" x="66.5" y="52" width="9.5" height="21" rx="4.75" /></g>
        <g class="fh" fill="none" stroke={INK} stroke-width="5.5" stroke-linecap="round"><path d="M42 67q7-11 14 0" /><path d="M64 67q7-11 14 0" /></g>
        <path class="fs" d="M42 66q7 5 14 0" fill="none" stroke={INK} stroke-width="5" stroke-linecap="round" />{now === "speak" && <ellipse class="mo" cx="60" cy="85" rx="7.5" ry="6" fill={INK} />}</g>
      {now !== "rain" && HOLD[now]}
      <g class="hl" style={{ transform: `translate(${h[0]}px, ${h[1]}px)` }}><circle r="8.5" fill="url(#fl)" /></g><g class="hr" style={{ transform: `translate(${h[2]}px, ${h[3]}px)` }}><circle r="8.5" fill="url(#fl)" /></g>
      {now === "worry" && <path class="drop" d="M97 34q8 11 0 15-8-4 0-15z" fill="#5fa9da" />}
      {now === "think" && <g class="puff" fill="#a9a9b4"><circle cx="93" cy="30" r="3" /><circle cx="101" cy="21" r="4.5" /><circle cx="111" cy="9" r="6" /></g>}
      {now === "sleep" && <path class="fz" d="M94 24h11l-11 12h11" fill="none" stroke="#a9a9b4" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round" />}
    </g>
  </svg>;
  return onTap ? <button class="fbtn" aria-label="Say hello to Fella" onClick={() => { setHit(Date.now()); onTap(); }}>{art}</button> : art;
}
/** Fella looking over the edge of something. */
export const Peek = ({ size = 74 }: { size?: number }) => <svg class="fella peek" width={size} height={size * 0.6} viewBox="8 24 104 62" aria-hidden="true"><defs><clipPath id="pk"><rect x="0" y="0" width="120" height="80" /></clipPath><Ball id="fp" /></defs><g clip-path="url(#pk)"><g class="fb"><circle cx="60" cy="68" r="39" fill="url(#fp)" /><g class="fo"><rect class="fi" x="44" y="50" width="9.5" height="20" rx="4.75" /><rect class="fi" x="66.5" y="50" width="9.5" height="20" rx="4.75" /></g></g></g><rect x="23" y="72" width="18" height="13" rx="6.5" fill="url(#fp)" /><rect x="79" y="72" width="18" height="13" rx="6.5" fill="url(#fp)" /></svg>;
