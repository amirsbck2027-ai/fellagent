/** One shop's mini app: its data, its door and its sleeping sockets. Fella is only asked for the rules and told the counts. */
import { cells, payload, png } from "../worker/paynow";
import { booking, customer, door, html, poster, staff, type See, type Wear } from "./pages";
import { Book, clock, DAY, HOUR, later, MIN, moment, Say, TABLES, type Cfg } from "./rules";
export type Got = Cfg & { wear: Wear; /** For the shop's own page. */ token: string; code: string; trial?: boolean; /** Fella's own address, the only place that may show a trial. */ frame?: string };
export interface Env { FELLA: { fetch(r: Request): Promise<Response> }; APPS?: any; LIMIT_GET?: any; LIMIT_POST?: any; TURNSTILE_KEY?: string; TURNSTILE_SECRET?: string }
const hash = async (s: string) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))].map((x) => x.toString(16).padStart(2, "0")).join(""), rand = (n = 24) => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(n)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const bare = (t: string, status = 404) => new Response(t, { status, headers: { "content-type": "text/plain", "cache-control": "no-store", "x-robots-tag": "noindex, nofollow" } }), UNDO = new Error("undo");
const svg = (t: string) => { const { n, on } = cells(t); let p = ""; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (on(y, x)) p += `M${x + 3} ${y + 3}h1v1h-1z`; return new Response(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n + 6} ${n + 6}" shape-rendering="crispEdges"><path fill="#fff" d="M0 0h${n + 6}v${n + 6}H0z"/><path d="${p}"/></svg>`, { headers: { "content-type": "image/svg+xml", "cache-control": "no-store", "content-security-policy": "default-src 'none'", "x-content-type-options": "nosniff" } }); };

export class App {
  private got: Got | null = null; private at = 0; private hits = 0; private asked: Promise<Got | null> | null = null;
  constructor(private ctx: any, private env: Env) { ctx.setWebSocketAutoResponse?.(new (globalThis as any).WebSocketRequestResponsePair("?", ".")); }
  private get sql() { return this.ctx.storage.sql; }
  /** Nothing is written for an address that isn't an app, so made-up addresses cost no space. */
  private made = false; private make() { if (!this.made) for (const t of TABLES) this.sql.exec(t); this.made = true; }
  private read(k: string): string { try { return this.sql.exec("select v from k where k = ?", k).toArray()[0]?.v ?? ""; } catch { return ""; } }
  private write(k: string, v: string) { this.sql.exec("insert or replace into k (k, v) values (?, ?)", k, v); }
  /** The rules, at most 20 seconds old. When Fella can't be reached the shop goes on with the last ones. */
  private async cfg(id: string): Promise<Got | null> {
    if (this.got && Date.now() - this.at < 20000) return this.got; return (this.asked ??= (async () => {
      try { const r = await this.env.FELLA.fetch(new Request(`https://fella/~app/${id}`)); if (r.status === 410) { await this.wipe(); return null; } if (r.status === 404) return null; if (!r.ok) throw new Error(String(r.status)); this.got = await r.json(); this.at = Date.now(); this.make(); const s = JSON.stringify(this.got); if (this.read("cfg") !== s) this.write("cfg", s); this.write("id", id); return this.got; }
      catch { const s = this.read("cfg"); if (!s) return null; this.make(); this.got = JSON.parse(s); this.at = Date.now() - 10000; return this.got; }
    })().finally(() => { this.asked = null; }));
  }
  /** The app was deleted in Fella, so everything in it goes. */
  private async wipe() { this.got = null; for (const w of this.ctx.getWebSockets()) try { w.close(1000, "gone"); } catch {} await this.ctx.storage.deleteAlarm(); await this.ctx.storage.deleteAll(); this.made = false; }
  private book(c: Got): Book { const out = new Set<string>(JSON.parse(this.read("out") || "[]")); return new Book(this.sql, { ...c, rules: { ...c.rules, items: c.rules.items.map((x) => (out.has(x.name) ? { ...x, out: !x.out } : x)) } }, Date.now()); }
  private async wake(ms: number) { const t = Date.now() + ms, was = await this.ctx.storage.getAlarm(); if (!was || was > t) await this.ctx.storage.setAlarm(t); }
  async alarm() {
    const id = this.read("id"); if (!id) return; this.at = 0; const c = await this.cfg(id); if (!c) return; const b = this.book(c); b.clean(); await this.tell(c, b); await this.push(c); if (b.empty()) return;
    if (c.trial) return void (await this.ctx.storage.setAlarm(Date.now() + HOUR)); const { day } = clock(Date.now(), c.tz); await this.ctx.storage.setAlarm(Math.max(Date.now() + MIN, moment(later(day, 1), 1, c.tz)));
  }
  /** Numbers only. */
  private async tell(c: Got, b: Book, more: object = {}) { const h = this.hits; this.hits = 0; try { const r = await this.env.FELLA.fetch(new Request(`https://fella/~app/${c.id}`, { method: "POST", body: JSON.stringify({ counts: b.counts(), hits: h, robot: !!(this.env.TURNSTILE_KEY && this.env.TURNSTILE_SECRET), ...more }) })); if (!r.ok) throw new Error(String(r.status)); } catch { this.hits += h; } }
  /** Everyone who is looking gets their own page again, without asking for it. */
  private async push(c: Got) { const b = this.book(c); for (const w of this.ctx.getWebSockets()) try { const a = w.deserializeAttachment(); if (a.staff && a.staff !== "try" && !this.sql.exec("select 1 from staff where id = ? and ends > ?", a.staff, Date.now()).toArray().length) { w.close(1008, "locked"); continue; } w.send(this.wrap(this.page(b, a))); } catch {} }
  private wrap = (s: See) => `<title>${s.title.replace(/[<>&]/g, "")}</title><main${s.live ? " data-live" : ""}>${s.main}</main>`;
  private page(b: Book, a: { base: string; at: string; me: string; staff: string }, no = ""): See { const [p, q] = a.at.split("?"), x = { b, base: a.base, me: a.me, no, q: new URLSearchParams(q ?? ""), robot: this.env.TURNSTILE_KEY && this.env.TURNSTILE_SECRET ? this.env.TURNSTILE_KEY : "" }; if (p.startsWith("/shop")) return staff(x); const m = /^\/b\/([a-z2-9]{24})$/.exec(p); return m ? booking(x, m[1]) : customer(x); }
  private async robot(f: URLSearchParams, ip: string): Promise<boolean> { if (!this.env.TURNSTILE_KEY || !this.env.TURNSTILE_SECRET) return true; const t = f.get("cf-turnstile-response"); if (!t) return false; try { const r = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body: new URLSearchParams({ secret: this.env.TURNSTILE_SECRET, response: t, ...(ip ? { remoteip: ip } : {}) }) }); return ((await r.json()) as any).success === true; } catch { return false; } }

  async fetch(req: Request): Promise<Response> {
    const u = new URL(req.url), [, w, id, ...rest] = u.pathname.split("/"), base = `/${w}/${id}`, at = rest.length ? `/${rest.join("/")}` : "", trial = w === "t"; this.hits++;
    const c = await this.cfg(id); if (!c || !!c.trial !== trial) return bare("This link has ended."); const now = Date.now(), jar = req.headers.get("cookie") ?? "", ck = (n: string) => new RegExp(`(?:^|; )${n}=([\\w-]{20,})`).exec(jar)?.[1] ?? "";
    let me = trial ? "try" : ck("__Secure-me"), b = this.book(c); const sid = ck("__Secure-shop"), inside = trial ? "try" : sid && this.sql.exec("select 1 from staff where id = ? and ends > ?", sid, now).toArray().length ? sid : "", shopPath = trial ? "/shop" : `/shop/${c.token}`, shop = at === "/shop" || at.startsWith("/shop/");
    if (shop && at !== shopPath) return bare("This link has ended."); const robot = !!(this.env.TURNSTILE_KEY && this.env.TURNSTILE_SECRET), show = (s: See, dark = false, status = 200, cookie = "") => html(s, c.wear, { dark, status, cookie, robot, origin: u.origin, frame: trial ? c.frame : "" }), look = { base, at: at + u.search, me, staff: shop ? inside : "" };

    if (at === "/live") { if (req.headers.get("upgrade") !== "websocket" || req.headers.get("origin") !== u.origin) return bare("Not here.", 400); const to = (u.searchParams.get("at") ?? "").slice(0, 200), path = to.split("?")[0], sh = path.startsWith("/shop"); if (sh && (path !== shopPath || !inside)) return bare("Not here.", 403); if (this.ctx.getWebSockets().length > 600) return bare("Busy.", 503); const p = new (globalThis as any).WebSocketPair(), a = { base, at: to, me, staff: sh ? inside : "" }; this.ctx.acceptWebSocket(p[1]); p[1].serializeAttachment(a); p[1].send(this.wrap(this.page(b, a))); return new Response(null, { status: 101, webSocket: p[0] } as any); }
    if (req.method === "GET") {
      // The first look at a trial also tries it hard, once for each set of rules.
      if (trial && !at) { const k = JSON.stringify(c.rules); if (this.read("checked") !== k) { this.write("checked", k); await this.check(c); b = this.book(c); } await this.wake(HOUR); }
      if (!at) return show(customer({ b, base, me, q: u.searchParams, robot: robot ? this.env.TURNSTILE_KEY : "" })); if (at === "/qr.svg") return svg(`${u.origin}${base}`); if (at === "/poster") return show(poster(b, base));
      if (shop) return inside ? show(staff({ b, base, me, q: u.searchParams }), true) : show(door(c.name), true); let m = /^\/b\/([a-z2-9]{24})(\.ics)?$/.exec(at);
      if (m) { if (!m[2]) return show(booking({ b, base, me, q: u.searchParams }, m[1])); try { return new Response(b.ics(m[1]), { headers: { "content-type": "text/calendar; charset=utf-8", "content-disposition": 'attachment; filename="booking.ics"', "cache-control": "no-store" } }); } catch { return bare("That booking is gone."); } }
      if ((m = /^\/c\/([A-Z2-9]{6})(\.svg)?$/.exec(at))) return m[2] ? svg(`${u.origin}${base}/c/${m[1]}`) : inside ? show(staff({ b, base, me, q: u.searchParams, code: m[1] }), true) : show(door(c.name, ""), true, 403);
      if ((m = /^\/o\/([a-z2-9]{24})\/qr\.png$/.exec(at))) { const x = b.byKey(m[1]); if (!x || x.state !== "new" || !c.rules.paynow) return bare("Not here."); return new Response((await png(payload(c.rules.paynow, x.cents, `Order ${x.n}`, new Date(now).getUTCFullYear()), 8)) as BodyInit, { headers: { "content-type": "image/png", "cache-control": "no-store", "x-content-type-options": "nosniff" } }); }
      return bare("Nothing here.");
    }
    if (req.method !== "POST" || req.headers.get("origin") !== u.origin) return bare("Not from here.", 403); if (Number(req.headers.get("content-length")) > 20000) return bare("Too much.", 413);
    const f = new URLSearchParams((await req.text()).slice(0, 20000)), o = Object.fromEntries(f), act = String(o.do ?? ""), back = (to: string, cookie = "") => new Response(null, { status: 303, headers: { location: `${u.origin}${base}${to}`, "cache-control": "no-store", ...(cookie ? { "set-cookie": cookie } : {}) } }), scan = /^\/c\/([A-Z2-9]{6})$/.exec(at)?.[1]; b = this.book(c);
    try {
      if ((shop || scan) && !inside) {
        if (act !== "knock") throw new Say("Type the code first."); const r = b.knock(!!c.code && (await hash(`${c.id}:${String(o.code ?? "").replace(/\D/g, "")}`)) === c.code); if (r !== "in") return show(door(c.name, r === "shut" ? "Too many tries. Come back in an hour." : "That isn't the code."), true, r === "shut" ? 429 : 403);
        const s = rand(); this.sql.exec("insert into staff (id, ends) values (?, ?)", s, now + 14 * HOUR); return back(at, `__Secure-shop=${s}; Path=${base}; Secure; HttpOnly; SameSite=Lax; Max-Age=${14 * 3600}`);
      }
      let to = at + (shop && o.day && /^[\d-]{10}$/.test(o.day) ? `?day=${o.day}` : ""), cookie = "";
      if (shop || scan) {
        const n = Number(o.id) || 0; if (act === "next") b.next(); else if (act === "done" && c.kind === "queue") b.mark(n, "done"); else if (act === "gone") b.mark(n, "gone"); else if (act === "back") b.mark(n, "wait"); else if (act === "walk") b.join(`door-${rand(9)}`, { name: "Walk-in" }); else if (act === "stop" || act === "open") b.pause(act === "stop"); else if (act === "cancel" && o.key) b.cancel(o.key); else if (act === "shut") b.shut(String(o.day), Number(o.time)); else if (act === "look") to = `/c/${String(o.code).toUpperCase().replace(/[^A-Z2-9]/g, "").padEnd(6, "2").slice(0, 6)}`; else if (act === "stamp") { const r = b.stamp(String(o.code)); to = `${shopPath}?ok=${r.free ? 0 : r.n}`; }
        else if (act === "sold") { const x = c.rules.items[Number(o.i)]; if (x) { const l = new Set<string>(JSON.parse(this.read("out") || "[]")); if (!l.delete(x.name)) l.add(x.name); this.write("out", JSON.stringify([...l])); } } else if (["paid", "ready", "done"].includes(act)) b.setOrder(n, act); else if (act === "cancel") b.setOrder(n, "off"); else if (act === "told") b.tick(n); else throw new Say("That didn't work. Try again.");
      } else {
        if (c.state !== "live") throw new Say("Not open right now."); if (["join", "book", "show", "order", "add"].includes(act)) { if (!(await this.robot(f, req.headers.get("cf-connecting-ip") ?? ""))) throw new Say("I couldn't check that you're a person. Try again, or ask at the counter."); if (!me) { me = rand(); cookie = `__Secure-me=${me}; Path=${base}; Secure; HttpOnly; SameSite=Lax; Max-Age=${400 * 86400}`; } b = this.book(c); }
        if (act === "join") b.join(me, o); else if (act === "leave" && me) b.leave(me); else if (act === "book") { b.book(me, o); to = ""; } else if (act === "cancel") { b.cancel(String(o.key)); to = `/b/${String(o.key).replace(/[^a-z2-9]/g, "")}`; } else if (act === "show") { b.show(me); to = "?show"; } else if (act === "order") b.order(me, o); else if (act === "add") b.add(me, o); else if (act === "off" && me) b.off(me); else throw new Say("That didn't work. Try again.");
      }
      await this.push(c); await this.wake(MIN); return back(to, cookie);
    } catch (e) { if (!(e instanceof Say)) { console.error(String(e)); } const no = e instanceof Say ? e.message : "That didn't work. Try again."; b = this.book(c); if ((shop || scan) && !inside) return show(door(c.name, no), true, 403); return show(scan ? staff({ b, base, me, q: u.searchParams, code: scan, no }) : this.page(b, look, no), shop || !!scan, 400); }
  }
  /** Tried hard on its own rules, and taken back as if it never happened. */
  private async check(c: Got) { let r: any = null; try { this.ctx.storage.transactionSync(() => { r = this.book(c).trial(); throw UNDO; }); } catch (e) { if (e !== UNDO) r = { ok: false, back: false, why: e instanceof Say ? e.message : "It broke." }; } await this.tell(c, this.book(c), { trial: r }); return r; }
  webSocketMessage() {} webSocketClose() {} webSocketError() {}
}
