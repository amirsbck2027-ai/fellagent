/** Fella himself. Only eyes, so everything he feels has to come from how they move. */
import { useEffect, useRef, useState } from "preact/hooks";
export type Feel = "rest" | "think" | "read" | "work" | "happy" | "worry" | "listen" | "sleep" | "wow";
export function Fella({ feel = "rest", size = 96, onTap }: { feel?: Feel; size?: number; onTap?: () => void }) {
  const ref = useRef<SVGSVGElement>(null), [hit, setHit] = useState(0), now = hit ? "wow" : feel;
  useEffect(() => { // His eyes follow a finger or the mouse, unless he is busy looking at something else.
    if (!["rest", "listen", "happy"].includes(feel) || matchMedia("(prefers-reduced-motion: reduce)").matches) return; let raf = 0; const el = ref.current!;
    const f = (e: PointerEvent) => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { const r = el.getBoundingClientRect(), x = e.clientX - r.left - r.width / 2, y = e.clientY - r.top - r.height / 2, d = Math.hypot(x, y) || 1, k = Math.min(1, d / 180); el.style.setProperty("--ex", `${((x / d) * 9 * k).toFixed(1)}px`); el.style.setProperty("--ey", `${((y / d) * 7 * k).toFixed(1)}px`); }); };
    addEventListener("pointermove", f, { passive: true }); addEventListener("pointerdown", f, { passive: true }); return () => { cancelAnimationFrame(raf); removeEventListener("pointermove", f); removeEventListener("pointerdown", f); el.style.removeProperty("--ex"); el.style.removeProperty("--ey"); };
  }, [feel]);
  useEffect(() => { if (!hit) return; const id = setTimeout(() => setHit(0), 900); return () => clearTimeout(id); }, [hit]);
  const art = <svg ref={ref} class={`fella ${now}`} width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
    <defs><radialGradient id="fl" cx=".36" cy=".26" r=".95"><stop offset="0" stop-color="#fff" /><stop offset=".62" stop-color="#eef2f5" /><stop offset="1" stop-color="#bccad6" /></radialGradient></defs>
    <g class="fb"><circle cx="50" cy="50" r="42" fill="url(#fl)" /><g class="fe"><g class="fo"><rect class="fi" x="33" y="38" width="10" height="21" rx="5" /><rect class="fi" x="57" y="38" width="10" height="21" rx="5" /></g><g class="fh" fill="none" stroke="#16161a" stroke-width="6" stroke-linecap="round"><path d="M31 53q7-11 14 0" /><path d="M55 53q7-11 14 0" /></g></g></g>
    <g class="fz" fill="currentColor"><path d="M78 20h9l-9 10h9" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round" /></g>
  </svg>;
  return onTap ? <button class="fbtn" aria-label="Say hello to Fella" onClick={() => { setHit(Date.now()); onTap(); }}>{art}</button> : art;
}
