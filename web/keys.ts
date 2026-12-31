/**
 * The phone keyboard. An iPhone doesn't make the page smaller when the keyboard opens: it slides the whole page up and leaves a gap.
 * So the app itself is made exactly as tall as what is still visible, and moved to where that is. Everything inside it follows by itself.
 */
const NOT = /^(button|checkbox|radio|range|file|submit|reset|color|image|hidden)$/;
const typing = () => { const e = document.activeElement as HTMLInputElement | null; return !!e && (e.tagName === "TEXTAREA" || e.isContentEditable || (e.tagName === "INPUT" && !NOT.test(e.type))); };
export function watchKeyboard() {
  const v = window.visualViewport, r = document.documentElement; if (!v) return; let raf = 0, up = false, was = "";
  /** The full height for this width. innerHeight can't be used alone: on some iPhones it shrinks together with the keyboard, and then nothing seems covered. */
  let tall = 0, wide = 0, told = false; const full = () => { if (wide !== innerWidth) { wide = innerWidth; tall = 0; } return (tall = Math.max(tall, r.clientHeight, innerHeight, Math.round(v.height))); };
  const look = () => {
    raf = 0; const all = full(), slid = Math.max(0, v.offsetTop), gone = all - v.height, on = typing() && Math.abs(v.scale - 1) < 0.02, open = on && (gone > 40 || slid > 110);
    // Some versions only slide the page and never say that less of it is visible. How far it slid is then how much is covered.
    const high = Math.round(gone > 40 ? v.height : all - slid), k = open ? `${high}|${Math.round(slid)}` : ""; if (k === was) return; was = k;
    if (open) { r.style.setProperty("--vh", `${high}px`); r.style.setProperty("--vt", `${Math.round(slid)}px`); } else { r.style.removeProperty("--vh"); r.style.removeProperty("--vt"); }
    r.classList.toggle("keys", open); if (open !== up) { up = open; if (!open) scrollTo(0, 0); dispatchEvent(new CustomEvent("keys", { detail: open })); } if (open) show();
  };
  /** Once each time the app is opened, a few sizes go to the owner's own server, because a real phone's keyboard can't be tried anywhere else. Sizes only, never what is typed. */
  const tell = () => { if (told || !typing() || !matchMedia("(pointer: coarse)").matches || !document.querySelector(".stage0")) return; told = true; void fetch("/api/fit", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ sizes: [innerWidth, innerHeight, r.clientHeight, screen.height, v.height, v.offsetTop, v.pageTop, scrollY, v.scale, tall, up ? 1 : 0, document.querySelector(".app")?.getBoundingClientRect().top ?? -1, document.querySelector(".app")?.getBoundingClientRect().height ?? -1].map(Math.round) }) }).catch(() => {}); };
  const soon = () => { if (!raf) raf = requestAnimationFrame(look); }; let late: any[] = [];
  /** A box further up the page: if it isn't in view once the app has its new size, the page inside moves just enough. */
  const show = () => { const e = document.activeElement as HTMLElement | null, s = e?.closest<HTMLElement>(".scr"); if (!e || !s) return; const b = e.getBoundingClientRect(), a = s.getBoundingClientRect(), d = b.bottom > a.bottom - 20 ? b.bottom - a.bottom + 28 : b.top < a.top + 66 ? b.top - a.top - 80 : 0; if (Math.abs(d) > 2) s.scrollBy({ top: d, behavior: "smooth" }); };
  /** The keyboard takes about a third of a second to slide, and not every step is announced. */
  const follow = () => { late.forEach(clearTimeout); late = [40, 120, 220, 340, 500, 720, 1000].map((t) => setTimeout(look, t)); late.push(setTimeout(tell, 1300)); soon(); };
  v.addEventListener("resize", soon); v.addEventListener("scroll", soon); addEventListener("resize", soon); addEventListener("orientationchange", follow);
  document.addEventListener("focusin", (e) => { follow(); const t = e.target as HTMLElement;
    // Safari doesn't slide the page towards a box it can't see, so a box in a bottom bar is see-through for the moment it decides.
    if (t.closest(".foot, .ask, .pad, .xbox, .ctype") && matchMedia("(pointer: coarse)").matches) { t.style.opacity = "0"; requestAnimationFrame(() => requestAnimationFrame(() => { t.style.opacity = ""; })); } });
  document.addEventListener("focusout", follow); look();
}
