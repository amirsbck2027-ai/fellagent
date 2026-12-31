/**
 * The phone keyboard. An iPhone doesn't make the page smaller when the keyboard opens: it slides the whole page up and leaves a gap.
 * So the app itself is made exactly as tall as what is still visible, and moved to where that is. Everything inside it follows by itself.
 */
const NOT = /^(button|checkbox|radio|range|file|submit|reset|color|image|hidden)$/;
const typing = () => { const e = document.activeElement as HTMLInputElement | null; return !!e && (e.tagName === "TEXTAREA" || e.isContentEditable || (e.tagName === "INPUT" && !NOT.test(e.type))); };
export function watchKeyboard() {
  const v = window.visualViewport, r = document.documentElement; if (!v) return; let raf = 0, up = false, was = "";
  const look = () => {
    raf = 0; const open = typing() && Math.abs(v.scale - 1) < 0.02 && innerHeight - v.height > 110, k = open ? `${Math.round(v.height)}|${Math.round(Math.max(0, v.offsetTop))}` : ""; if (k === was) return; was = k;
    if (open) { r.style.setProperty("--vh", `${Math.round(v.height)}px`); r.style.setProperty("--vt", `${Math.round(Math.max(0, v.offsetTop))}px`); } else { r.style.removeProperty("--vh"); r.style.removeProperty("--vt"); }
    r.classList.toggle("keys", open); if (open !== up) { up = open; if (!open) scrollTo(0, 0); dispatchEvent(new CustomEvent("keys", { detail: open })); } if (open) show();
  };
  const soon = () => { if (!raf) raf = requestAnimationFrame(look); }; let late: any[] = [];
  /** A box further up the page: if it isn't in view once the app has its new size, the page inside moves just enough. */
  const show = () => { const e = document.activeElement as HTMLElement | null, s = e?.closest<HTMLElement>(".scr"); if (!e || !s) return; const b = e.getBoundingClientRect(), a = s.getBoundingClientRect(), d = b.bottom > a.bottom - 20 ? b.bottom - a.bottom + 28 : b.top < a.top + 66 ? b.top - a.top - 80 : 0; if (Math.abs(d) > 2) s.scrollBy({ top: d, behavior: "smooth" }); };
  /** The keyboard takes about a third of a second to slide, and not every step is announced. */
  const follow = () => { late.forEach(clearTimeout); late = [40, 120, 220, 340, 500, 720].map((t) => setTimeout(look, t)); soon(); };
  v.addEventListener("resize", soon); v.addEventListener("scroll", soon); addEventListener("resize", soon); addEventListener("orientationchange", follow);
  document.addEventListener("focusin", (e) => { follow(); const t = e.target as HTMLElement;
    // Safari doesn't slide the page towards a box it can't see, so a box in a bottom bar is see-through for the moment it decides.
    if (t.closest(".foot, .ask, .pad") && matchMedia("(pointer: coarse)").matches) { t.style.opacity = "0"; requestAnimationFrame(() => requestAnimationFrame(() => { t.style.opacity = ""; })); } });
  document.addEventListener("focusout", follow); look();
}
