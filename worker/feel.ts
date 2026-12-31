/** What a page feels like, measured in plain code from a tiny picture and a few numbers. The app uses the same code for a screenshot, so that never has to leave the phone. */
import { hex, hsl, type Feel, type Look } from "./draw";
export const PW = 40, PH = 76, GW = 10, GH = 19;
export type Colour = { hex: string; share: number };
export type Face = NonNullable<Feel["face"]>;
/** The feel, and nothing of the thing itself. */
export type Mood = { colours: Colour[]; tint: string; dark: boolean; air: number; face: Face; big: number; round: number; slow: number; few: boolean };
/** Only for telling whether a draft came out too close. Words are kept as numbers that can't be read back. */
export type Mark = { grey: number[]; order: string[]; words: number[]; colours: string[] };
const far = (a: string, b: string) => Math.hypot(...[1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16) - parseInt(b.slice(i, i + 2), 16))), h2 = (n: number) => Math.round(n).toString(16).padStart(2, "0"), light = (x: string) => hsl(x)[2];
export const chroma = (x: string) => { const [, s, l] = hsl(x); return s * (1 - Math.abs(2 * l - 1)); };
/** Reads a picture of 40 by 76 dots, red, green and blue. */
export function readPix(p: ArrayLike<number>): { colours: Colour[]; dark: boolean; air: number; grey: number[] } {
  if (p.length !== PW * PH * 3) throw new Error("That picture came out broken."); const N = PW * PH, box = new Map<number, number[]>(), g = new Float32Array(N); let calm = 0;
  for (let i = 0; i < N; i++) { const [r, a, b] = [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]], k = ((r >> 5) << 6) | ((a >> 5) << 3) | (b >> 5), x = box.get(k) ?? [0, 0, 0, 0]; x[0] += r; x[1] += a; x[2] += b; x[3]++; box.set(k, x); g[i] = r * 0.3 + a * 0.59 + b * 0.11; }
  for (let i = 0; i < N; i++) { const right = i % PW < PW - 1 ? Math.abs(g[i] - g[i + 1]) : 0, down = i + PW < N ? Math.abs(g[i] - g[i + PW]) : 0; if (right < 8 && down < 8) calm++; }
  const l: Colour[] = []; for (const [r, a, b, n] of [...box.values()].sort((x, y) => y[3] - x[3])) { const c = `#${h2(r / n)}${h2(a / n)}${h2(b / n)}`, same = l.find((y) => far(y.hex, c) < 52); if (same) same.share += n / N; else if (l.length < 12) l.push({ hex: c, share: n / N }); } l.sort((x, y) => y.share - x.share); const main = l.slice(0, 2), pop = l.slice(2).filter((x) => x.share > 0.015).sort((x, y) => chroma(y.hex) * Math.sqrt(y.share) - chroma(x.hex) * Math.sqrt(x.share)).slice(0, 1);
  const grey: number[] = []; for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) { let s = 0; for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) s += g[(y * 4 + j) * PW + x * 4 + i]; grey.push(Math.round(s / 16)); }
  return { colours: [...main, ...pop].map((x) => ({ hex: x.hex, share: Math.round(x.share * 100) / 100 })), dark: light(l[0].hex) < 0.32, air: Math.round((calm / N) * 100), grey };
}
/** The colour that carries the mood: the strongest one that covers enough. */
export const moodTint = (c: Colour[]) => [...c].sort((a, b) => chroma(b.hex) * Math.min(b.share, 0.3) - chroma(a.hex) * Math.min(a.share, 0.3))[0]?.hex ?? "#8a8a8a";
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** Puts a feel on a shop's own look. "near" goes from a hint to about the same feel, and is never the same: their exact colours are always stepped away from. */
export function dressed(l: Look, m: Mood, id: number, near: number, turn = 0): Look {
  near = Math.max(0, Math.min(100, Math.round(near))); const t = Math.min(0.8, near / 100), [h, s, b] = hsl(l.tint), [sh, ss, sb] = hsl(m.tint), plain = chroma(m.tint) < 0.09; let H = !plain && near >= 50 ? (sh + 10 + turn * 26) % 360 : (h + turn * 26) % 360, B = mix(b, sb, t), tint = ""; const T = mix(s, plain ? Math.min(s, 0.14) : ss, t);
  for (let i = 0; i < 24; i++) { tint = hex([H, T, Math.max(0.08, Math.min(0.92, B))]); if (m.colours.every((c) => far(c.hex, tint) >= 34)) break; H = (H + 7) % 360; B += B > 0.5 ? -0.03 : 0.03; }
  const mid = near >= 34, close = near >= 67; return { ...l, tint, words: m.few && mid ? Math.min(l.words, 30) : l.words, feel: { style: id, near, slow: m.slow, ...(near >= 50 ? (m.dark ? { ground: "dark" as const } : m.colours[0].share > 0.5 && chroma(m.colours[0].hex) < 0.14 && light(m.colours[0].hex) > 0.6 ? { ground: "pale" as const } : {}) : {}), ...(mid ? { face: m.face, round: m.round } : {}), ...(close ? { air: m.air, big: m.big } : {}) } };
}
export const say = (t: string) => t.toLowerCase().normalize("NFKC").match(/[\p{L}\p{N}]+/gu) ?? [];
/** Every four words in a row, as a number. */
export function prints(t: string): number[] { const w = say(t), o = new Set<number>(); for (let i = 0; i + 4 <= w.length && o.size < 900; i++) { let h = 2166136261; for (const c of w.slice(i, i + 4).join(" ")) h = Math.imul(h ^ c.codePointAt(0)!, 16777619); o.add(h >>> 0); } return [...o]; }
/** How alike two small grey pictures are, from -1 to 1. Brightness alone doesn't count. */
export function alike(a: number[], b: number[]): number { if (a.length !== b.length || !a.length) return 0; const A = a.reduce((x, y) => x + y, 0) / a.length, B = b.reduce((x, y) => x + y, 0) / b.length; let n = 0, p = 0, q = 0; for (let i = 0; i < a.length; i++) { const x = a[i] - A, y = b[i] - B; n += x * y; p += x * x; q += y * y; } return p < a.length * 9 || q < a.length * 9 ? 0 : n / Math.sqrt(p * q); }
/** The longest run of sections both have in the same order. */
export function inOrder(a: string[], b: string[]): number { const d = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0)); for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = a[i - 1] === b[j - 1] ? d[i - 1][j - 1] + 1 : Math.max(d[i - 1][j], d[i][j - 1]); return d[a.length][b.length]; }
export type Close = { /** Null means it couldn't be compared. */ picture: boolean | null; order: boolean | null; colours: boolean; words: boolean | null };
export function compare(theirs: Mark, ours: { grey: number[] | null; order: string[]; words: number[]; colours: string[] }): Close {
  const live = theirs.colours.filter((c) => chroma(c) > 0.09), hit = live.filter((c) => ours.colours.some((x) => far(x, c) < 26)).length, both = ours.words.filter((x) => theirs.words.includes(x)).length, most = Math.max(theirs.order.length, ours.order.length);
  return { picture: ours.grey && theirs.grey.length ? alike(theirs.grey, ours.grey) > 0.8 : null, order: theirs.order.length < 4 ? (theirs.order.length ? false : null) : inOrder(theirs.order, ours.order) / most >= 0.85, colours: hit > 0 && hit >= Math.min(2, live.length), words: theirs.words.length ? both >= 3 : null };
}
export const tooClose = (c: Close) => [c.picture, c.order, c.colours, c.words].filter((x) => x === true).length >= 2;
