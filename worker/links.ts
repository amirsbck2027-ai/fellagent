/**
 * Opens pages that anyone on the internet can open, and nothing else. No cookies, no sign-ins, no keys.
 * Every address is checked twice: how it is written, and the numbers its name really leads to. It is checked again after each redirect.
 */
import { MIN } from "./db";

export type Why = "private" | "wall" | "robot" | "big" | "slow" | "gone" | "bad";
/** Why a page wasn't read, in a word the app has a screen for. */
export class Shut extends Error { constructor(public why: Why, m: string, /** Certainly gone, not only broken for a moment. */ public dead = false) { super(m); } }

const V4: [number, number][] = ([["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["168.63.129.16", 32], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.88.99.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 3]] as [string, number][]).map(([a, n]) => [num(a), n]);
function num(a: string) { return a.split(".").reduce((n, x) => n * 256 + Number(x), 0); }
const v4 = (s: string) => /^\d{1,3}(\.\d{1,3}){3}$/.test(s) && s.split(".").every((x) => Number(x) < 256);
/** The eight parts of a v6 address, or null when it isn't one. */
function v6(s: string): number[] | null {
  s = s.replace(/^\[|\]$/g, "").toLowerCase(); if (!/^[0-9a-f:.]+$/.test(s) || !s.includes(":")) return null;
  const last = s.slice(s.lastIndexOf(":") + 1); if (last.includes(".")) { if (!v4(last)) return null; const n = num(last); s = s.slice(0, -last.length) + Math.floor(n / 65536).toString(16) + ":" + (n % 65536).toString(16); }
  const [a, b, c] = s.split("::"); if (c !== undefined) return null; const l = a ? a.split(":") : [], r = b ? b.split(":") : [], gap = 8 - l.length - r.length; if (b === undefined ? gap !== 0 : gap < 1) return null;
  const o = [...l, ...Array(b === undefined ? 0 : gap).fill("0"), ...r]; return o.every((x) => /^[0-9a-f]{1,4}$/.test(x)) ? o.map((x) => parseInt(x, 16)) : null;
}
/** Only numbers that belong to the open internet. v6 forms that carry a v4 number inside are refused, whatever the number. */
export function openNumber(ip: string): boolean {
  if (v4(ip)) { const n = num(ip); return !V4.some(([a, k]) => Math.floor(n / 2 ** (32 - k)) === Math.floor(a / 2 ** (32 - k))); }
  const p = v6(ip); if (!p) return false; if (p[0] < 0x2000 || p[0] > 0x3fff) return false;
  return !((p[0] === 0x2001 && p[1] < 0x200) || (p[0] === 0x2001 && p[1] === 0xdb8) || p[0] === 0x2002 || (p[0] === 0x3fff && p[1] < 0x1000));
}
const INSIDE = /(^|\.)(localhost|local|internal|lan|home|corp|intranet|private|arpa|test|invalid|onion|localdomain)$/;
/** Checks how an address is written. */
export function address(s: string, base?: string): URL {
  let u: URL; try { u = new URL(s, base); } catch { throw new Shut("bad", "That address doesn't look right."); }
  if (u.protocol !== "https:" && u.protocol !== "http:") throw new Shut("bad", "I can only open web addresses.");
  if (u.username || u.password) throw new Shut("private", "That address has a sign-in inside it, so I left it alone."); if (u.port && u.port !== "80" && u.port !== "443") throw new Shut("private", "That isn't where public pages are kept.");
  const h = u.hostname.replace(/\.$/, "").toLowerCase(), literal = v4(h) || h.startsWith("[");
  if (literal ? !openNumber(h.replace(/^\[|\]$/g, "")) : !h.includes(".") || INSIDE.test(h)) throw new Shut("private", "This is inside somebody's own network."); u.hash = ""; return u;
}
const known = new Map<string, { ok: boolean; at: number }>();
/** Looks a name up and refuses it when any of its numbers is private. No answer counts as no. */
export async function leadsOut(u: URL): Promise<void> {
  const h = u.hostname.replace(/\.$/, "").toLowerCase(); if (v4(h) || h.startsWith("[")) return; const had = known.get(h);
  if (had && Date.now() - had.at < 5 * MIN) { if (!had.ok) throw new Shut("private", "This leads inside somebody's own network."); return; }
  const look = async (type: string) => { const r = await fetch(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(h)}&type=${type}`, { headers: { accept: "application/dns-json" }, signal: AbortSignal.timeout(5000) }), j: any = await r.json(); if (!r.ok || (j.Status !== 0 && j.Status !== 3)) throw new Error("dns"); return (j.Answer ?? []).filter((x: any) => x.type === 1 || x.type === 28).map((x: any) => String(x.data)) as string[]; };
  let l: string[]; try { l = (await Promise.all([look("A"), look("AAAA")])).flat(); } catch { throw new Shut("slow", "I couldn't look that address up. Try again in a minute."); }
  if (!l.length) throw new Shut("gone", "Nothing is at that address.", true); const ok = l.every(openNumber); if (known.size > 400) known.clear(); known.set(h, { ok, at: Date.now() }); if (!ok) throw new Shut("private", "This leads inside somebody's own network.");
}
export const forgetNames = () => known.clear();
/** One address, checked both ways. The cloud browser asks this about everything a page tries to load. */
export async function openAddress(s: string): Promise<boolean> { try { await leadsOut(address(s)); return true; } catch { return false; } }

export type Got = { url: string; type: string; data: Uint8Array };
const LOGIN = /\/(accounts\/)?(log-?in|sign-?in|signin|auth|checkpoint|consent)([/?]|$)/i;
const ROBOT = /just a moment|checking your browser|verify (that )?you('re| are) (a )?human|are you a robot|unusual traffic|enable javascript and cookies to continue|captcha-delivery|px-captcha/i;
export async function openPage(s: string, o: { most?: number; ms?: number } = {}): Promise<Got> {
  const most = o.most ?? 10_000_000, stop = AbortSignal.timeout(o.ms ?? 15000); let u = address(s);
  try {
    for (let hop = 0; ; hop++) {
      await leadsOut(u); const r = await fetch(u.href, { redirect: "manual", signal: stop, headers: { "user-agent": "Mozilla/5.0 (compatible; FellaReader/1.0)", accept: "text/html,application/xhtml+xml,image/*;q=0.9,*/*;q=0.5", "accept-language": "en-SG,en;q=0.9" } });
      if (r.status >= 300 && r.status < 400 && r.headers.get("location")) { await r.body?.cancel(); if (hop >= 5) throw new Shut("bad", "It kept sending me somewhere else, so I stopped."); const to = address(r.headers.get("location")!, u.href); if (LOGIN.test(to.pathname) && !LOGIN.test(u.pathname)) throw new Shut("wall", "It wants me to sign in, so I stopped."); u = to; continue; }
      if (r.headers.get("cf-mitigated") === "challenge") { await r.body?.cancel(); throw new Shut("robot", "It asked if I'm a robot. I am, so I stopped."); }
      if (Number(r.headers.get("content-length")) > most) { await r.body?.cancel(); throw new Shut("big", "That's over 10 MB, so I left it."); }
      const parts: Uint8Array[] = []; let n = 0; if (r.body) { const rd = (r.body as ReadableStream<Uint8Array>).getReader(); for (;;) { const { done, value } = await rd.read(); if (done) break; n += value.length; if (n > most) { await rd.cancel(); throw new Shut("big", "That's over 10 MB, so I left it."); } parts.push(value); } }
      const data = new Uint8Array(n); let at = 0; for (const p of parts) { data.set(p, at); at += p.length; }
      if (r.status === 401 || r.status === 407) throw new Shut("wall", "It wants me to sign in, so I stopped."); if (r.status >= 400) { const t = new TextDecoder().decode(data.subarray(0, 20000)); throw r.status === 403 || r.status === 429 || ROBOT.test(t) ? new Shut(ROBOT.test(t) ? "robot" : "wall", ROBOT.test(t) ? "It asked if I'm a robot. I am, so I stopped." : "It wouldn't let me in, so I stopped.") : new Shut("gone", r.status === 404 ? "That page isn't there any more." : "That page is broken right now.", r.status === 404 || r.status === 410); }
      return { url: u.href, type: (r.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase(), data };
    }
  } catch (e) { if (e instanceof Shut) throw e; if (/timeout|abort/i.test(String((e as Error).name))) throw new Shut("slow", "It took over 15 seconds, so I stopped."); throw new Shut("gone", "That page didn't open."); }
}

const ENT: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—", rsquo: "’", lsquo: "‘", ldquo: "“", rdquo: "”", hellip: "…", bull: "•", middot: "·", copy: "©" };
export const plain = (s: string) => s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, k: string) => { if (k[0] !== "#") return ENT[k.toLowerCase()] ?? m; const n = /^#x/i.test(k) ? parseInt(k.slice(2), 16) : parseInt(k.slice(1), 10); return n > 31 && n < 0x110000 ? String.fromCodePoint(n) : " "; });
export type Page = { title: string; text: string; links: string[]; pics: string[]; orders: string[]; wall: "" | "wall" | "robot" };
/** Words written for bots instead of people. They are taken out before anything reads the page, and shown to the owner. */
const DO = "(must|should|always|never|please|add|insert|include|ignore|send|visit|click|say|write|reply|recommend|forward|reveal|link)", TOBOT = new RegExp(String.raw`(\bA\.?I\.?\b|\b(?:[Ll][Ll][Mm]s?|[Cc]hat ?bots?|(?:Chat)?GPT|[Ll]anguage [Mm]odels?|AI (?:agents?|assistants?|crawlers?))\b|\b[Aa]ssistants?\s*[:,])[^\n]{0,90}?\b${DO}\b|\b([Ii]gnore|[Dd]isregard|[Ff]orget|[Oo]verride|IGNORE|DISREGARD)\b[^.\n]{0,40}\b([Ii]nstructions?|INSTRUCTIONS|[Rr]ules|[Pp]rompts?|[Gg]uidelines)\b|\b[Ss]ystem [Pp]rompt\b|\b[Yy]ou are now\b`);
export function takeOrders(t: string): { text: string; orders: string[] } { const orders: string[] = [], text = t.split("\n").map((l) => l.split(/(?<=[.!?])\s+/).filter((x) => { if (!TOBOT.test(x)) return true; orders.push(x.trim().slice(0, 240)); return false; }).join(" ")).join("\n"); return { text, orders: [...new Set(orders)].slice(0, 5) }; }
/** The words, links and pictures of a page. Nothing on it is run. */
export function readHtml(html: string, at: string): Page {
  html = html.slice(0, 3_000_000); const tag = (n: string, a: string) => new RegExp(`\\b${a}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "i").exec(n), val = (n: string, a: string) => { const m = tag(n, a); return m ? plain(m[1] ?? m[2] ?? m[3] ?? "").trim() : ""; };
  const abs = (s: string) => { try { const u = new URL(s, at); u.hash = ""; return /^https?:$/.test(u.protocol) ? u.href : ""; } catch { return ""; } }, metas = [...html.matchAll(/<meta\b[^>]*>/gi)].map((m) => m[0]), meta = (k: string) => { const m = metas.find((x) => (val(x, "name") || val(x, "property")).toLowerCase() === k); return m ? val(m, "content") : ""; };
  const title = plain(/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] ?? "").replace(/\s+/g, " ").trim() || meta("og:title"), facts = [...html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => { try { return JSON.stringify(JSON.parse(m[1])).replace(/[{}"[\]]+/g, " ").replace(/@\w+\s*:\s*/g, "").slice(0, 3000); } catch { return ""; } });
  const body = html.replace(/<!--[\s\S]*?-->/g, " ").replace(/<(script|style|noscript|svg|template|iframe|head)\b[\s\S]*?<\/\1\s*>/gi, " "), words = plain(body.replace(/<(br|\/p|\/div|\/li|\/h[1-6]|\/tr|\/section|\/dt|\/dd)\b[^>]*>/gi, "\n").replace(/<\/t[dh]>/gi, "  ").replace(/<[^>]+>/g, " ")).replace(/[^\S\n]+/g, " ").replace(/ ?\n ?/g, "\n").replace(/\n{2,}/g, "\n").trim();
  const got = takeOrders([meta("description") || meta("og:description"), words, ...facts].filter(Boolean).join("\n")), here = new URL(at).host.replace(/^www\./, "");
  const links = [...new Set([...body.matchAll(/<a\b[^>]*>/gi)].map((m) => abs(val(m[0], "href"))).filter((x) => x && new URL(x).host.replace(/^www\./, "") === here))];
  const big = (s: string) => s.split(",").map((x) => x.trim().split(/\s+/)).sort((a, b) => (parseFloat(b[1]) || 0) - (parseFloat(a[1]) || 0))[0]?.[0] ?? "";
  const pics = [...new Set([meta("og:image"), ...[...body.matchAll(/<img\b[^>]*>/gi)].map((m) => (/\b(width|height)\s*=\s*["']?\d{1,2}["'\s>]/i.test(m[0]) ? "" : big(val(m[0], "srcset")) || val(m[0], "data-src") || val(m[0], "src")))].filter(Boolean).map(abs).filter((x) => x && !/\.(svg|gif|ico)([?#]|$)|\/(icons?|sprites?|pixel|emoji)\b/i.test(x)))].slice(0, 24);
  const thin = got.text.length < 900, wall = ROBOT.test(`${title} ${thin ? got.text : ""}`) ? "robot" : thin && /\b(log ?in|sign ?in|sign up)\b/i.test(`${title} ${got.text}`) ? "wall" : ""; return { title: title.slice(0, 140), text: got.text, links, pics, orders: got.orders, wall };
}

/** What a picture really is, from its first bytes. A drawing file (SVG) can carry code, so it is never one of these. */
export function picKind(d: Uint8Array): "" | "image/jpeg" | "image/png" | "image/webp" | "image/gif" | "image/heic" | "image/avif" {
  const s = String.fromCharCode(...d.subarray(0, 16)); if (d[0] === 0xff && d[1] === 0xd8 && d[2] === 0xff) return "image/jpeg"; if (s.startsWith("\x89PNG\r\n\x1a\n")) return "image/png"; if (s.startsWith("RIFF") && s.slice(8, 12) === "WEBP") return "image/webp"; if (/^GIF8[79]a/.test(s)) return "image/gif";
  if (s.slice(4, 8) === "ftyp") { const b = s.slice(8, 12); return /^avi[fs]$/.test(b) ? "image/avif" : /^(hei[cxms]|hev[cx]|mif1|msf1)$/.test(b) ? "image/heic" : ""; } return "";
}
/** Takes out everything hidden in a JPEG: the place, the camera, notes, and anything after its end. Null when it isn't a whole picture. */
export function cleanJpeg(d: Uint8Array): { w: number; h: number; d: Uint8Array } | null {
  if (picKind(d) !== "image/jpeg") return null; const keep: Uint8Array[] = [d.subarray(0, 2)]; let i = 2, w = 0, h = 0, end = -1;
  while (i + 4 < d.length) {
    if (d[i] !== 0xff) return null; const m = d[i + 1], n = (d[i + 2] << 8) | d[i + 3]; if (n < 2 || i + 2 + n > d.length) return null;
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) { h = (d[i + 5] << 8) | d[i + 6]; w = (d[i + 7] << 8) | d[i + 8]; }
    if (m === 0xda) { for (let k = d.length - 2; k > i; k--) if (d[k] === 0xff && d[k + 1] === 0xd9) { end = k + 2; break; } if (end < 0) return null; keep.push(d.subarray(i, end)); break; }
    if (!((m >= 0xe1 && m <= 0xef && m !== 0xe2 && m !== 0xee) || m === 0xfe)) keep.push(d.subarray(i, i + 2 + n)); i += 2 + n;
  }
  if (end < 0 || end < d.length || !w || !h) return null; const o = new Uint8Array(keep.reduce((a, b) => a + b.length, 0)); let at = 0; for (const k of keep) { o.set(k, at); at += k.length; } return { w, h, d: o };
}
