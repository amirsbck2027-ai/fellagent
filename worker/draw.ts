/** Draws a whole website from checked facts, clean photos and one of three ideas. Plain HTML, CSS and a little JavaScript, with nothing from anywhere else. */
export type Item = { name: string; price: string; note: string; /** Sold out for now. */ out?: boolean };
export type Look = { kind: "object" | "photo" | "words"; title: string; why: string; head: string; line: string; tint: string; /** 0 to 100. */ move: number; words: number; feel?: Feel };
/** The feel of a style the owner likes. What isn't there stays as the shop's own look has it. */
export type Feel = { style: number; near: number; face?: "thin" | "serif" | "chunky" | "tall" | "text"; round?: number; air?: number; big?: number; slow: number; /** The page itself is dark, or nearly white. */ ground?: "dark" | "pale" };
/** Everything the owner or the business may change later without a new design. */
export type Content = { name: string; does: string; head: string; line: string; where: string; hours: string; buy: string; famous: string; items: Item[]; words: string[]; photos: { id: string; w: number; h: number; tint: string }[]; parts: string[] };

export const esc = (s: unknown) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
/* Colour */
type Hsl = [number, number, number];
export function hsl(x: string): Hsl { const [r, g, b] = [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16) / 255), a = Math.max(r, g, b), z = Math.min(r, g, b), l = (a + z) / 2, d = a - z; if (!d) return [0, 0, l]; return [((a === r ? (g - b) / d + 6 : a === g ? (b - r) / d + 2 : (r - g) / d + 4) % 6) * 60, d / (1 - Math.abs(2 * l - 1)), l]; }
export function hex([h, s, l]: Hsl) { const k = (n: number) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l); return `#${[0, 8, 4].map((n) => Math.round((l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1))) * 255).toString(16).padStart(2, "0")).join("")}`; }
const lum = (x: string) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
/** One colour that fills the screen, one that supports it, and one sharp accent. Words on each always have enough contrast. */
export function colours(tint: string, kind: Look["kind"], y?: Feel) {
  const [h, s] = hsl(tint), dull = s < 0.12, hue = h, sat = dull ? 0.06 : Math.max(y ? s : 0.42, Math.min(0.86, s)), [, , l0] = hsl(tint);
  const field = y?.ground === "pale" && kind !== "photo" ? hex([hue, Math.min(0.16, s), 0.84]) : kind === "photo" || y?.ground === "dark" ? hex([hue, dull ? 0.04 : Math.min(0.5, sat), 0.13]) : kind === "object" ? (dull ? tint : hex([hue, Math.max(s, y ? 0 : 0.35), Math.max(0.3, Math.min(0.8, l0))])) : hex([hue, dull ? 0.08 : sat, 0.6]);
  const dark = hex([hue, dull ? 0.05 : Math.min(0.55, sat), 0.11]), pale = hex([hue, dull ? 0.08 : Math.min(0.5, sat), 0.95]), on = (c: string) => (contrast(c, dark) >= contrast(c, "#ffffff") ? dark : "#ffffff"); // The accent is a colour people already see next to that one: crimson by yellow, yellow by green and pink, orange by blue.
  const ah = dull ? 14 : hue >= 20 && hue < 75 ? 350 : hue >= 170 && hue < 270 ? 24 : 46; let acc = y?.ground === "pale" ? tint : hex([ah, y ? Math.min(0.88, s + 0.3) : 0.88, ah === 350 ? 0.44 : 0.56]);
  // Middling colours read badly with black or white on them, so they are moved until the words are clear.
  let f = field; for (let i = 0, [a, b, c] = hsl(field); i < 20 && contrast(f, on(f)) < 5; i++) f = hex([a, b, (c += on(f) === dark ? 0.02 : -0.02)]); if (contrast(acc, f) < 1.7) acc = lum(f) > 0.3 ? dark : pale; { const [a, b, c0] = hsl(acc); for (let i = 0, c = c0; i < 20 && contrast(acc, on(acc)) < 4.6; i++) acc = hex([a, b, (c += on(acc) === dark ? 0.02 : -0.02)]); } return { field: f, ink: on(f), dark, pale, acc, accInk: on(acc) };
}

/* Regions: the parts of a page that come from content.json and can be drawn again without touching the design. */
const mark = (k: string, inner: string) => `<!--${k}-->${inner}<!--/${k}-->`;
export const REGIONS = ["items", "hours", "where", "buy", "name", "line"] as const;
const src = (p: { id: string }, n: number) => `img/${p.id}-${n}.jpg`;
export const img = (c: Content, i: number, sizes: string, cls = "", first = false) => { const p = c.photos[i]; if (!p) return ""; const k = Math.min(1, 1600 / Math.max(p.w, p.h)); return `<img${cls ? ` class="${cls}"` : ""} src="${src(p, 960)}" srcset="${src(p, 480)} 480w, ${src(p, 960)} 960w, ${src(p, 1600)} 1600w" sizes="${sizes}" width="${Math.round(p.w * k)}" height="${Math.round(p.h * k)}" alt="${esc(`Photo from ${c.name}`)}"${first ? ' fetchpriority="high"' : ' loading="lazy"'} decoding="async">`; };
const orders = (c: Content) => c.parts.includes("orders") || c.parts.includes("messages");
export function region(k: string, c: Content, kind: Look["kind"]): string {
  if (k === "name") return esc(c.name); if (k === "line") return esc(c.line); if (k === "hours") return esc(c.hours); if (k === "where") return esc(c.where); if (k === "buy") return esc(c.buy);
  return c.items.map((x, i) => { const body = `<span class="n">${esc(x.name)}${x.out ? "<small>Sold out</small>" : x.note ? `<small>${esc(x.note)}</small>` : ""}</span>${x.price ? `<b class="p">${esc(x.price)}</b>` : ""}`; return orders(c) && !x.out ? `<li style="--i:${i % 9}"><button type="button" class="it" data-item="${esc(x.name)}" aria-pressed="false">${body}<span class="q" aria-hidden="true"></span></button></li>` : `<li${x.out ? ' class="out"' : ""} style="--i:${i % 9}"><div class="it">${body}</div></li>`; }).join("");
}
/** Puts new content into a page. A page without the marks is left as it is, and says so. */
export function refill(html: string, c: Content, kind: Look["kind"], keys: readonly string[] = REGIONS): { html: string; done: string[] } { const done: string[] = []; for (const k of keys) { const r = new RegExp(`<!--${k}-->[\\s\\S]*?<!--/${k}-->`, "g"); if (!r.test(html)) continue; done.push(k); html = html.replace(r, () => mark(k, region(k, c, kind))); } return { html, done }; }

/* Pages */
const map = (w: string) => `https://www.google.com/maps/search/?api=1&amp;query=${encodeURIComponent(w)}`;
export function page(c: Content, l: Look): string {
  const m = (k: string) => mark(k, region(k, c, l.kind)), menu = c.parts.includes("menu") && c.items.length > 0, find = c.parts.includes("find") && !!(c.where || c.hours), talk = orders(c), P = c.photos.length, few = l.words < 34, more = l.words > 66, to = menu ? "#menu" : talk ? "#say" : "#find", act = menu ? (talk ? "Pick yours" : "See the menu") : talk ? "Send a message" : "Find us";
  const cta = menu || talk || find ? `<a class="go" href="${to}">${act}</a>` : "", h1 = `<h1>${l.kind === "photo" ? esc(c.head) : m("name")}</h1>`, line = `<p class="line">${m("line")}</p>`, quote = c.words[0] && !few ? `<section class="say r"><blockquote>${esc(c.words[0])}</blockquote></section>` : "";
  const hero = l.kind === "object" ? `<header class="hero"><div class="t">${h1}${line}</div>${P ? `<div class="obj">${img(c, 0, "(min-width: 900px) 60vw, 130vw", "", true)}</div>` : '<div class="disc" aria-hidden="true"><i></i></div>'}${cta}</header>`
    : l.kind === "photo" ? `<header class="hero">${P ? img(c, 0, "100vw", "bg", true) : ""}<div class="t"><p class="who">${m("name")}</p>${h1}${line}${cta}</div></header>`
    : `<header class="hero"><div class="t">${h1}${line}</div>${menu ? "" : cta}</header>`;
  const list = menu ? `<section class="menu" id="menu"><h2 class="${l.kind === "words" ? "vh" : "r"}">${c.items.length > 1 ? "What we make" : "Today"}</h2>${l.kind === "object" && P > 1 ? `<div class="side r">${img(c, 1, "(min-width: 900px) 42vw, 100vw")}</div>` : ""}<ul>${m("items")}</ul></section>` : "";
  const story = !few && (c.does || c.famous) ? `<section class="story"><div class="r"><p class="big">${esc(c.does)}</p>${more && c.famous ? `<p>${esc(c.famous)}</p>` : ""}</div>${l.kind !== "words" && P > 2 ? `<div class="pic r">${img(c, 2, "(min-width: 900px) 50vw, 100vw")}</div>` : ""}</section>` : "";
  const strip = P > 4 && l.kind !== "words" ? `<section class="strip" aria-label="Photos" tabindex="0">${c.photos.slice(3, 9).map((_, i) => img(c, i + 3, "(min-width: 900px) 34vw, 78vw")).join("")}</section>` : "";
  const where = find ? `<section class="find" id="find"><h2 class="r">Find us</h2><div class="r">${c.where ? `<p class="big">${m("where")}</p><a class="go2" href="${map(`${c.name} ${c.where}`)}" target="_blank" rel="noopener noreferrer">Open the map</a>` : ""}${c.hours ? `<p class="hrs">${m("hours")}</p>` : ""}</div></section>` : "";
  const form = talk ? `<section class="msg" id="say"><h2 class="r">${menu ? "Tell us what you'd like" : "Say hello"}</h2><form class="r" data-fella="message" data-title="Message from the website"><p class="bag" hidden></p><label>Your name<input name="name" autocomplete="name" required maxlength="80"></label><label>Phone or email<input name="contact" autocomplete="tel" required maxlength="120"></label><label class="trap" aria-hidden="true">Leave this empty<input name="website" tabindex="-1" autocomplete="off"></label><label>${menu ? "Anything else?" : "Your message"}<textarea name="message" rows="3" maxlength="1500"${menu ? "" : " required"}></textarea></label><button class="go">Send it</button><p class="after" role="status"></p></form>${c.buy ? `<p class="buy r">${m("buy")}</p>` : ""}</section>` : "";
  const { field } = colours(l.tint, l.kind, l.feel);
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(c.name)}</title>
<meta name="description" content="${esc(c.line || c.does)}">
<meta name="theme-color" content="${field}">
<link rel="preload" href="type/${faceOf(l).file}" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="site.css">
<script src="site.js" defer></script>
</head>
<body class="${l.kind}">
<a class="skip" href="#main">Skip to the page</a>
${hero}
<main id="main">
${[list, quote, story, strip, where, form].filter(Boolean).join("\n")}
</main>
<footer><b>${m("name")}</b>${c.hours && !find ? `<p>${m("hours")}</p>` : ""}</footer>
</body>
</html>
`;
}
export const FACE = { object: { file: "chunky.woff2", name: "Chunky" }, photo: { file: "serif.woff2", name: "Serif" }, words: { file: "tall.woff2", name: "Tall" } } as const;
const FACES = { thin: { file: "thin.woff2", name: "Thin", weight: 300, wide: 146, most: 25 }, serif: { file: "serif.woff2", name: "Serif", weight: 400, wide: 132, most: 21 }, chunky: { file: "chunky.woff2", name: "Chunky", weight: 400, wide: 104, most: 24 }, tall: { file: "tall.woff2", name: "Tall", weight: 800, wide: 172, most: 40 }, text: { file: "text.woff2", name: "Text", weight: 600, wide: 138, most: 22 } } as const;
export const faceOf = (l: Look): { file: string; name: string } => (l.feel?.face ? FACES[l.feel.face] : FACE[l.kind]);
/** How big the name can be before it breaks. The longest word decides. */
const fit = (s: string, wide: number, most: number, least: number) => { const n = Math.max(...s.split(/\s+/).map((w) => w.length), 1); return Math.round(Math.max(least, Math.min(most, wide / n)) * 10) / 10; };
export function style(c: Content, l: Look): string {
  const y = l.feel, z = y?.face ? FACES[y.face] : null, k = colours(l.tint, l.kind, y), f = faceOf(l), quick = 0.5 + l.move / 125, far = Math.round(10 + l.move * 0.34), big = l.kind === "photo" ? c.head : c.name, vw = z ? fit(big, z.wide, (l.kind === "photo" ? 0.72 : 1) * z.most * (y!.big ? 0.72 + y!.big / 240 : 1), 8.5) : fit(big, l.kind === "words" ? 172 : l.kind === "object" ? 104 : 150, l.kind === "words" ? 44 : l.kind === "object" ? 24 : 17, l.kind === "photo" ? 10 : 8.5);
  // A photo melts into its own colour. On another colour it would only glow, so there it is cut into a clean circle.
  const away = (a = "", b = "") => (a && b ? [1, 3, 5].reduce((s, i) => s + Math.abs(parseInt(a.slice(i, i + 2), 16) - parseInt(b.slice(i, i + 2), 16)), 0) : 0), cut = away(c.photos[0]?.tint, k.field) > 70;
  return `/* ${l.title.replace(/[*/]/g, "")} */
@font-face { font-family: "${f.name}"; src: url("type/${f.file}") format("woff2"); font-weight: ${z ? (z.weight === 400 ? "400" : "100 900") : l.kind === "words" ? "100 900" : "400"}; font-display: swap; }
@font-face { font-family: "Text"; src: url("type/text.woff2") format("woff2"); font-weight: 300 900; font-display: swap; }
:root { --c: ${k.field}; --ink: ${k.ink}; --dark: ${k.dark}; --pale: ${k.pale}; --a: ${k.acc}; --ai: ${k.accInk}; --gap: 20px; --big: "${f.name}", "Text", system-ui, sans-serif; --out: cubic-bezier(.2,.8,.2,1); --spring: cubic-bezier(.3,1.5,.5,1); }
* { box-sizing: border-box; margin: 0; }
html { -webkit-text-size-adjust: 100%; scroll-behavior: smooth; background: var(--c); }
body { font: 400 17px/1.5 "Text", system-ui, sans-serif; color: var(--dark); background: var(--pale); overflow-wrap: break-word; -webkit-font-smoothing: antialiased; }
img { display: block; max-width: 100%; height: auto; } ul { list-style: none; padding: 0; } button, input, textarea { font: inherit; color: inherit; }
h1, h2, .big, blockquote { font-family: var(--big); font-weight: ${l.kind === "words" ? 800 : 400}; text-wrap: balance; }
:focus-visible { outline: 3px solid var(--a); outline-offset: 3px; }
.skip { position: absolute; left: 12px; top: -60px; z-index: 9; background: var(--dark); color: #fff; padding: 12px 18px; } .skip:focus { top: 12px; }
.vh, .trap { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
.go { display: inline-flex; align-items: center; justify-content: center; min-height: 54px; padding: 12px 26px; border: 0; background: var(--a); color: var(--ai); font-weight: 700; text-decoration: none; cursor: pointer; transition: transform .2s var(--spring); }
.go:active { transform: scale(.96); }
section { padding: 64px var(--gap); position: relative; }
h2 { font-size: clamp(34px, 9vw, 84px); line-height: 1; letter-spacing: -.02em; margin-bottom: 26px; }
.hero { position: relative; background: var(--c); color: var(--ink); min-height: 100svh; overflow: hidden; display: flex; flex-direction: column; }
.line { font-size: 19px; line-height: 1.35; max-width: 24em; }
.it { width: 100%; display: flex; align-items: center; gap: 14px; text-align: left; background: none; border: 0; color: inherit; padding: 16px 0; min-height: 60px; }
button.it { cursor: pointer; } .out .p { text-decoration: line-through; } .it .n { flex: 1; min-width: 0; } .it small { display: block; font: 400 15px/1.4 "Text", sans-serif; letter-spacing: 0; } .it .p { font-variant-numeric: tabular-nums; }
.q { display: grid; place-items: center; min-width: 34px; height: 34px; padding: 0 8px; border-radius: 17px; background: var(--a); color: var(--ai); font: 700 16px/1 "Text", sans-serif; transform: scale(0); transition: transform .24s var(--spring); } .q:empty { display: none; } .on .q { transform: none; }
.find .big { font-size: clamp(26px, 6.4vw, 54px); line-height: 1.12; max-width: 16em; } .go2 { display: inline-flex; min-height: 48px; align-items: center; color: inherit; font-weight: 700; text-underline-offset: 5px; } .hrs { font-size: 21px; line-height: 1.4; margin-top: 18px; max-width: 22em; }
form { display: grid; gap: 16px; max-width: 560px; } label { display: grid; gap: 6px; font-weight: 600; } input, textarea { width: 100%; min-height: 54px; padding: 13px 16px; border: 2px solid currentColor; background: transparent; border-radius: 0; font-weight: 400; resize: vertical; } .bag { font-weight: 700; font-size: 20px; line-height: 1.35; } .after:empty { display: none; } .buy { margin-top: 24px; max-width: 34em; }
footer { padding: 40px var(--gap) calc(40px + env(safe-area-inset-bottom)); background: var(--dark); color: #fff; } footer b { font: ${l.kind === "words" ? 800 : 400} 30px/1.1 var(--big); }
.strip { display: flex; gap: 8px; overflow-x: auto; scroll-snap-type: x mandatory; padding: 0; scrollbar-width: none; } .strip img { flex: none; width: 78vw; height: 104vw; max-height: 620px; object-fit: cover; scroll-snap-align: center; }
.js .r { opacity: 0; transform: translate3d(0, ${far}px, 0); transition: opacity ${quick.toFixed(2)}s var(--out), transform ${quick.toFixed(2)}s var(--out); } .js .r.in { opacity: 1; transform: none; }
${l.kind === "object" ? `
.go { border-radius: 30px; }
.hero .t { padding: calc(env(safe-area-inset-top) + 26px) var(--gap) 0; position: relative; z-index: 2; }
h1 { font-size: ${vw}vw; line-height: .88; letter-spacing: -.045em; margin-left: -.03em; } .hero .line { margin-top: 16px; font-weight: 600; }
.obj { flex: 1; min-height: 300px; position: relative; margin: ${cut ? "14px" : "-4vw"} -18vw ${cut ? "14px" : "0"}; } .obj img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; ${cut ? "clip-path: circle(closest-side at 50% 50%);" : "-webkit-mask-image: radial-gradient(closest-side, #000 52%, transparent 98%); mask-image: radial-gradient(closest-side, #000 52%, transparent 98%);"} }
.hero .go { position: relative; z-index: 2; margin: 0 var(--gap) calc(26px + env(safe-area-inset-bottom)); font-size: 18px; }
.disc { flex: 1; display: grid; place-items: center; } .disc i { width: min(74vw, 460px); aspect-ratio: 1; border-radius: 50%; background: var(--a); }
.menu { background: var(--dark); color: #fff; } .menu li + li { border-top: 2px solid rgb(255 255 255 / .16); } .menu .n { font: 400 clamp(22px, 6vw, 38px)/1.1 var(--big); letter-spacing: -.02em; } .menu .p { font-size: 20px; } .side { margin: 0 calc(var(--gap) * -1) 24px; } .side img { width: 100%; max-height: 74vh; object-fit: cover; }
.say { background: var(--a); color: var(--ai); } blockquote { font-size: clamp(38px, 11vw, 112px); line-height: .96; letter-spacing: -.035em; }
.story { background: var(--pale); padding-bottom: 0; } .story .big { font-size: clamp(28px, 7.4vw, 60px); line-height: 1.04; letter-spacing: -.02em; } .story .pic { margin: 36px calc(var(--gap) * -1) 0; } .story .pic img { width: 100%; max-height: 80vh; object-fit: cover; }
.find { background: var(--c); color: var(--ink); } .msg { background: var(--pale); }
@media (min-width: 900px) { :root { --gap: 48px; } section { padding: 120px var(--gap); } h1 { font-size: ${(vw * 0.62).toFixed(1)}vw; max-width: 8em; } .hero .line { font-size: 24px; } .obj { position: absolute; inset: 0 -6vw 0 36vw; margin: 0; } .hero .go { align-self: flex-start; margin: auto var(--gap) 48px; } .menu { display: grid; grid-template-columns: 1fr 1fr; gap: 0 64px; align-items: start; } .menu h2 { grid-column: 1 / -1; } .side { margin: 0; position: sticky; top: 48px; } .menu ul:only-of-type { min-width: 0; } .story { display: grid; grid-template-columns: 1fr 1fr; gap: 64px; padding-bottom: 120px; align-items: center; } .story .pic { margin: 0; } .find { display: grid; grid-template-columns: 1fr 2fr; } .msg { display: grid; grid-template-columns: 1fr 1fr; gap: 0 64px; } .buy { grid-column: 2; } }`
  : l.kind === "photo" ? `
.go { background: #fff; color: var(--dark); border-radius: 4px; }
.hero { justify-content: flex-end; } .hero .bg { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; } .hero::after { content: ""; position: absolute; inset: 0; background: linear-gradient(to top, var(--c) 6%, rgb(0 0 0 / .62) 40%, rgb(0 0 0 / .12) 74%, rgb(0 0 0 / .34)); } .hero .t { position: relative; z-index: 2; padding: calc(env(safe-area-inset-top) + 24px) var(--gap) calc(34px + env(safe-area-inset-bottom)); color: #fff; }
.who { font-weight: 700; font-size: 18px; margin-bottom: 14px; } h1 { font-size: ${vw}vw; line-height: 1; letter-spacing: -.02em; } .hero .line { margin: 16px 0 26px; }
.menu { background: var(--pale); } .menu li { border-bottom: 1px solid rgb(0 0 0 / .16); } .menu .n { font: 400 25px/1.2 var(--big); } .menu .p { font-weight: 500; }
.say { background: var(--c); color: var(--ink); } blockquote { font-size: clamp(34px, 9.4vw, 92px); line-height: 1.08; letter-spacing: -.02em; }
.story { background: #fff; } .story .big { font-size: clamp(27px, 7vw, 52px); line-height: 1.16; } .story .pic { margin: 36px 0 0 15vw; } .story .pic img { max-height: 84vh; object-fit: cover; }
.find { background: var(--c); color: var(--ink); } .msg { background: var(--pale); } .msg .go { background: var(--dark); color: #fff; } input, textarea { border-width: 0 0 2px; padding-inline: 0; }
@media (min-width: 900px) { :root { --gap: 72px; } section { padding: 130px var(--gap); } h1 { font-size: min(${(vw * 0.55).toFixed(1)}vw, 150px); max-width: 9em; } .hero .line { font-size: 22px; } .menu ul { display: grid; grid-template-columns: 1fr 1fr; gap: 0 72px; } .story { display: grid; grid-template-columns: 5fr 6fr; gap: 72px; align-items: center; } .story .pic { margin: 0; } .strip img { width: 34vw; height: 44vw; } .msg { display: grid; grid-template-columns: 1fr 1fr; gap: 0 72px; } .buy { grid-column: 2; } }`
  : `
.go { background: var(--dark); color: #fff; border-radius: 0; } .hero { min-height: auto; padding: calc(env(safe-area-inset-top) + 18px) var(--gap) 22px; } .hero:only-child { min-height: 100svh; }
h1 { font-size: ${vw}vw; line-height: .82; letter-spacing: -.02em; text-transform: uppercase; font-weight: 900; } .hero .line { margin: 18px 0 0; font-weight: 600; } .hero .go { align-self: flex-start; margin-top: 24px; }
.menu { padding: 0; background: var(--c); } .menu li { background: color-mix(in oklab, var(--c), var(--dark) calc(44% + var(--i) * 5%)); color: #fff; } .menu li:nth-child(9n+1) { background: var(--c); color: var(--ink); } .menu li:nth-child(9n+2) { background: color-mix(in oklab, var(--c), ${k.ink === "#ffffff" ? "var(--dark)" : "#fff"} 16%); color: var(--ink); }
.it { padding: 14px var(--gap); min-height: 84px; transition: transform .38s var(--out); } .it.on { transform: translate3d(14px, 0, 0); } .menu .n { font: 800 clamp(34px, 10.4vw, 92px)/.94 var(--big); text-transform: uppercase; } .menu .n small { text-transform: none; } .menu .p { font: 700 clamp(24px, 6.4vw, 54px)/1 var(--big); }
.say { background: var(--pale); } blockquote { font-size: clamp(54px, 17vw, 190px); line-height: .88; text-transform: uppercase; } .story { background: var(--dark); color: #fff; } .story .big { font-size: clamp(38px, 11vw, 104px); line-height: .96; }
h2 { font-size: clamp(50px, 16vw, 150px); line-height: .86; text-transform: uppercase; } .find { background: var(--a); color: var(--ai); } .find .go2, .find .hrs { color: inherit; } .msg { background: var(--pale); }
@media (min-width: 900px) { :root { --gap: 48px; } section { padding: 110px var(--gap); } .menu { padding: 0; } h1 { font-size: min(${(vw * 0.72).toFixed(1)}vw, 420px); } .hero .line { font-size: 24px; } .find, .msg { display: grid; grid-template-columns: 1fr 1fr; gap: 0 64px; } .buy { grid-column: 2; } }`}${y ? wear(y, z, l.kind) : ""}
@media (prefers-reduced-motion: reduce) { html { scroll-behavior: auto; } *, *::before, *::after { transition: none !important; animation: none !important; } .js .r { opacity: 1; transform: none; } }
`;
}
/** What a feel changes on top of the look: letters, corners, air and how long things take. */
const wear = (y: Feel, z: (typeof FACES)[keyof typeof FACES] | null, kind: Look["kind"]) => `
.js .r { transition-duration: ${Math.max(0.25, Math.min(1.4, y.slow || 0.3)).toFixed(2)}s; }${z ? `
h1, h2, .big, blockquote, .menu .n, footer b { font-weight: ${z.weight}; letter-spacing: ${z.name === "Thin" ? "-.035em" : "-.02em"};${z.name === "Tall" ? "" : " text-transform: none;"} }${z.name === "Tall" ? "" : `
h1 { line-height: ${z.name === "Thin" ? "1" : ".98"}; }${kind === "words" ? ` h2 { font-size: clamp(40px, 11vw, 104px); line-height: 1; } blockquote { font-size: clamp(38px, 10.5vw, 112px); line-height: 1.02; } .menu .n { font-size: clamp(27px, 7.6vw, 62px); line-height: 1.06; } .menu .p { font-family: var(--big); font-weight: ${z.weight}; } .story .big { font-size: clamp(30px, 8vw, 70px); line-height: 1.08; }` : ""}`}` : ""}${y.round !== undefined ? `
.go { border-radius: ${Math.min(30, y.round)}px; } .side img, .story .pic img { border-radius: ${Math.min(26, y.round)}px; }` : ""}${y.air !== undefined ? `
${kind === "words" ? "section:not(.menu):not(.strip)" : "section:not(.strip)"} { padding-block: ${Math.round(44 + y.air * 0.62)}px; }` : ""}`;
/** The same small script for every look: things come in once, taps pick things, and the form is sent. */
export const SCRIPT = `(function () {
  var d = document, calm = matchMedia("(prefers-reduced-motion: reduce)").matches, all = [].slice.call(d.querySelectorAll(".r"));
  if (!calm && "IntersectionObserver" in window) {
    d.documentElement.classList.add("js");
    var see = new IntersectionObserver(function (l) { l.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add("in"); see.unobserve(e.target); } }); }, { rootMargin: "0px 0px -8% 0px" });
    all.forEach(function (e) { see.observe(e); });
  }
  var bag = {}, out = d.querySelector(".bag"), form = d.querySelector("form[data-fella]");
  function text() { return Object.keys(bag).map(function (k) { return bag[k] + " × " + k; }).join(", "); }
  d.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("[data-item]"); if (!b) return;
    var k = b.dataset.item, n = ((bag[k] || 0) + 1) % 10, q = b.querySelector(".q"); if (n) bag[k] = n; else delete bag[k];
    if (q) q.textContent = n || ""; requestAnimationFrame(function () { b.classList.toggle("on", !!n); }); b.setAttribute("aria-pressed", String(!!n)); if (out) { out.hidden = !text(); out.textContent = text(); }
  });
  if (form) form.addEventListener("submit", function (e) {
    e.preventDefault(); var after = form.querySelector(".after"), go = form.querySelector("button"); if (form.website && form.website.value) return;
    if (!window.fella) { after.textContent = "This is a draft, so nothing was sent."; return; }
    var v = function (n) { return form.elements[n] ? form.elements[n].value : ""; }; go.disabled = true;
    window.fella("message", { who: v("name"), contact: v("contact"), body: [text(), v("message")].filter(Boolean).join("\\n"), title: form.dataset.title }).then(function (ok) { go.disabled = false; after.textContent = ok ? "Got it. We'll reply soon." : "That didn't send. Please try again."; if (ok) { form.reset(); bag = {}; if (out) out.hidden = true; [].forEach.call(d.querySelectorAll(".it.on"), function (b) { b.classList.remove("on"); b.setAttribute("aria-pressed", "false"); b.querySelector(".q").textContent = ""; }); } });
  });
})();
`;
export type File1 = { text?: string; pic?: string; type: string; face?: string };
/** Every file of one website. */
export function draw(c: Content, l: Look): Record<string, File1> {
  const o: Record<string, File1> = { "index.html": { text: page(c, l), type: "text/html" }, "site.css": { text: style(c, l), type: "text/css" }, "site.js": { text: SCRIPT, type: "text/javascript" }, "content.json": { text: JSON.stringify(c, null, 1), type: "application/json" }, [`type/${faceOf(l).file}`]: { face: faceOf(l).file, type: "font/woff2" }, "type/text.woff2": { face: "text.woff2", type: "font/woff2" } };
  for (const p of c.photos) for (const [n, k] of [[480, "s"], [960, "m"], [1600, "b"]] as const) o[`img/${p.id}-${n}.jpg`] = { pic: `${p.id}-${k}`, type: "image/jpeg" }; return o;
}
