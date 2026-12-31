/**
 * The phone keyboard. An iPhone doesn't make the page smaller when the keyboard opens: it slides the whole page up and leaves fixed things where they were.
 * So this measures how much the keyboard covers, and the page keeps its bars and boxes inside what is still visible. When nothing is being typed, every value is zero again.
 */
const NOT = /^(button|checkbox|radio|range|file|submit|reset|color|image|hidden)$/;
const typing = () => { const e = document.activeElement as HTMLInputElement | null; return !!e && (e.tagName === "TEXTAREA" || e.isContentEditable || (e.tagName === "INPUT" && !NOT.test(e.type))); };
/** Boxes that live in a bar at the bottom. They are lifted by this file, so the browser shouldn't move the page to reach them. */
const inBar = (e: Element | null) => !!e?.closest(".ask, .reply, .pad");
export function watchKeyboard() {
  const v = window.visualViewport, r = document.documentElement; if (!v) return; let raf = 0, up = false, y = 0;
  const set = (k: string, n: number) => r.style.setProperty(k, `${Math.round(n)}px`);
  const look = () => {
    raf = 0; const on = typing() && Math.abs(v.scale - 1) < 0.02, cover = on ? Math.max(0, innerHeight - v.height - v.offsetTop) : 0, open = on && innerHeight - v.height > 110;
    set("--kb", open ? cover : 0); set("--vt", open ? Math.max(0, v.offsetTop) : 0); set("--vh", open ? v.height : innerHeight); r.classList.toggle("keys", open);
    if (open !== up) { up = open; if (!open && inBar(last)) scrollTo({ top: Math.min(y, r.scrollHeight - innerHeight), behavior: "instant" }); dispatchEvent(new CustomEvent("keys", { detail: open })); }
  };
  const soon = () => { if (!raf) raf = requestAnimationFrame(look); }; let last: Element | null = null, late: any[] = [];
  /** A box in the page itself: if the keyboard still covers it once things have settled, move just enough to show it. */
  const show = () => { const e = document.activeElement; if (!up || !e || inBar(e) || e.closest("dialog")) return; const b = e.getBoundingClientRect(), top = v.offsetTop + 70, end = v.offsetTop + v.height - 24, d = b.bottom > end ? Math.min(b.bottom - end, b.top - top) : b.top < top - 50 ? b.top - top : 0; if (Math.abs(d) > 2) scrollBy({ top: d, behavior: "smooth" }); };
  /** The keyboard takes about a third of a second to slide, and not every step is announced. */
  const follow = () => { late.forEach(clearTimeout); late = [60, 160, 280, 420, 700].map((t) => setTimeout(look, t)); late.push(setTimeout(show, 460)); soon(); };
  v.addEventListener("resize", soon); v.addEventListener("scroll", soon); addEventListener("resize", soon); addEventListener("orientationchange", follow);
  document.addEventListener("focusin", (e) => {
    const t = e.target as HTMLElement; if (!up) y = scrollY; last = t; follow();
    // Safari doesn't slide the page towards a box it can't see, so the box is see-through for the moment it decides.
    if (inBar(t) && matchMedia("(pointer: coarse)").matches) { t.style.opacity = "0"; requestAnimationFrame(() => requestAnimationFrame(() => { t.style.opacity = ""; })); }
  });
  document.addEventListener("focusout", follow); look();
}
