/** The rules of the five mini apps. One shop's app runs in one place that does one thing at a time, so two people can't take the same number or slot.
 *  Nothing here talks to anyone: names and orders stay in the shop's own app, and Fella only ever gets counts. */
export type Kind = "queue" | "bookings" | "stamps" | "orders" | "list";
export type Hours = { days: number[]; from: number; to: number };
export type Rules = { hours: Hours; chairs: number; mins: number; stop: number; askName: boolean; ahead: number; need: number; gift: string; gap: number; paynow: string; items: { name: string; cents: number; out?: boolean }[]; ready: number; paused?: boolean };
export type Cfg = { id: string; name: string; kind: Kind; rules: Rules; tz: string; state: "live" | "off"; try?: boolean };
export type Sql = { exec(q: string, ...a: (string | number | null)[]): { toArray(): any[] } };
export class Say extends Error {}
export const MIN = 60000, HOUR = 60 * MIN, DAY = 24 * HOUR, KEEP = { bookings: 30, orders: 90, list: 30, stamps: 400 };
export const TABLES = [
  "create table if not exists q (id integer primary key autoincrement, day text not null, n integer not null, me text not null, name text not null default '', at integer not null, state text not null default 'wait', called_at integer not null default 0)",
  "create table if not exists b (id integer primary key autoincrement, day text not null, time integer not null, me text not null, name text not null, reach text not null, at integer not null, state text not null default 'on', key text not null unique)",
  "create table if not exists cards (me text primary key, n integer not null default 0, last integer not null default 0, used integer not null default 0, at integer not null)",
  "create table if not exists gifts (at integer not null)",
  "create table if not exists codes (code text primary key, me text not null, ends integer not null)",
  "create table if not exists orders (id integer primary key autoincrement, day text not null, n integer not null, me text not null, name text not null, reach text not null, items text not null, cents integer not null, at integer not null, state text not null default 'new', key text not null unique)",
  "create table if not exists l (id integer primary key autoincrement, me text not null, name text not null, reach text not null, what text not null default '', at integer not null, state text not null default 'wait')",
  "create table if not exists staff (id text primary key, ends integer not null)",
  "create table if not exists k (k text primary key, v text not null)",
];
/** The day and the minute of the day where the shop is. */
export function clock(now: number, tz: string): { day: string; mins: number; dow: number } { const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(now).map((x) => [x.type, x.value])), day = `${p.year}-${p.month}-${p.day}`; return { day, mins: +p.hour * 60 + +p.minute, dow: new Date(`${day}T12:00:00Z`).getUTCDay() }; }
/** The moment a clock on the shop's wall shows this. */
export function moment(day: string, mins: number, tz: string): number { let t = Date.parse(`${day}T00:00:00Z`) + mins * MIN; for (let i = 0; i < 2; i++) { const c = clock(t, tz); t += (Date.parse(`${day}T00:00:00Z`) + mins * MIN - (Date.parse(`${c.day}T00:00:00Z`) + c.mins * MIN)); } return t; }
export const later = (day: string, n: number) => new Date(Date.parse(`${day}T12:00:00Z`) + n * DAY).toISOString().slice(0, 10);
export const hm = (m: number) => `${((Math.floor(m / 60) + 11) % 12) + 1}${m % 60 ? `:${String(m % 60).padStart(2, "0")}` : ""} ${m % 1440 < 720 ? "am" : "pm"}`;
const line = (v: unknown, n: number) => String(v ?? "").replace(/[\u0000-\u001f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, n);
const key = (n = 24) => { const A = "abcdefghijkmnpqrstuvwxyz23456789", d = crypto.getRandomValues(new Uint8Array(n)); return [...d].map((x) => A[x % 32]).join(""); };

export class Book {
  constructor(public db: Sql, public cfg: Cfg, public now: number) {}
  private all(q: string, ...a: (string | number | null)[]): any[] { return this.db.exec(q, ...a).toArray(); }
  private one(q: string, ...a: (string | number | null)[]): any { return this.all(q, ...a)[0] ?? null; }
  private n(q: string, ...a: (string | number | null)[]): number { return Number(this.one(q, ...a)?.n) || 0; }
  get r() { return this.cfg.rules; }
  get t() { return clock(this.now, this.cfg.tz); }
  get(k: string) { return (this.one("select v from k where k = ?", k)?.v as string) ?? ""; }
  set(k: string, v: string) { this.db.exec("insert or replace into k (k, v) values (?, ?)", k, v); }
  /** Taking people right now? A pause ends by itself at midnight. */
  open(): { ok: boolean; why: string } {
    if (this.get("paused") === this.t.day) return { ok: false, why: "We've stopped for today" }; if (this.cfg.try || this.cfg.kind === "bookings" || this.cfg.kind === "list" || this.cfg.kind === "stamps") return { ok: true, why: "" };
    const { days, from, to } = this.r.hours, { mins, dow } = this.t; if (!days.includes(dow)) return { ok: false, why: "Closed today" }; if (mins < from) return { ok: false, why: `Opens at ${hm(from)}` }; const last = to - (this.cfg.kind === "queue" ? this.r.stop : 0); return mins >= last ? { ok: false, why: mins >= to ? "Closed for today" : "The line is closed for today" } : { ok: true, why: "" };
  }
  pause(on: boolean) { this.set("paused", on ? this.t.day : ""); }
  private who(b: any): { name: string; reach: string } { const name = line(b.name, 40).split(" ").slice(0, 2).join(" "), reach = line(b.reach, 80); if (!name) throw new Say("Type your first name."); if (!/^\+?[\d ()-]{7,20}$/.test(reach) && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(reach)) throw new Say("Type a phone number or an email, so the shop can reach you."); return { name, reach }; }

  /* Queue */
  mine(me: string) { return this.one("select * from q where day = ? and me = ? order by id desc limit 1", this.t.day, me); }
  waiting() { return this.all("select id, n, name, at from q where day = ? and state = 'wait' order by n", this.t.day); }
  serving() { return this.all("select id, n, name, called_at from q where day = ? and state = 'now' order by called_at, n", this.t.day); }
  join(me: string, b: any): number { const had = this.mine(me); if (had && ["wait", "now"].includes(had.state)) return had.n; const o = this.open(); if (!o.ok) throw new Say(`${o.why}.`); if (this.n("select count(*) n from q where day = ?", this.t.day) >= 400) throw new Say("That's everyone we can take today."); const name = this.r.askName ? line(b?.name, 24) : ""; if (this.r.askName && !name) throw new Say("Type your first name."); const n = this.n("select max(n) n from q where day = ?", this.t.day) + 1; this.db.exec("insert into q (day, n, me, name, at) values (?, ?, ?, ?, ?)", this.t.day, n, me, name, this.now); return n; }
  leave(me: string) { this.db.exec("update q set state = 'left' where day = ? and me = ? and state in ('wait', 'now')", this.t.day, me); }
  /** How many are before them, and about how long that takes. */
  wait(n = Infinity): { before: number; mins: number } { const before = this.waiting().filter((x) => x.n < n).length, free = Math.max(0, this.r.chairs - this.serving().length); return { before, mins: before < free ? 0 : Math.ceil((before - free + 1) / this.r.chairs) * this.r.mins }; }
  next(): number { const w = this.waiting()[0]; if (!w) throw new Say("Nobody is waiting."); const s = this.serving(); if (s.length >= this.r.chairs) this.db.exec("update q set state = 'done' where id = ?", s[0].id); this.db.exec("update q set state = 'now', called_at = ? where id = ? and state = 'wait'", this.now, w.id); return w.n; }
  mark(id: number, to: string) { if (!["done", "gone", "wait"].includes(to)) throw new Say("That didn't work."); const x = this.one("select state from q where id = ? and day = ?", id, this.t.day); if (!x || (to === "wait" ? x.state !== "gone" : x.state !== "now")) return; this.db.exec("update q set state = ?, called_at = case when ? = 'wait' then 0 else called_at end where id = ?", to, to, id); }
  missed() { return this.all("select id, n, name from q where day = ? and state = 'gone' order by called_at desc limit 3", this.t.day); }

  /* Bookings */
  days() { const o: { day: string; free: number }[] = []; for (let i = 0; i <= this.r.ahead; i++) { const day = later(this.t.day, i); if (this.r.hours.days.includes(new Date(`${day}T12:00:00Z`).getUTCDay())) o.push({ day, free: this.slots(day).filter((x) => x.free).length }); } return o; }
  slots(day: string) { const { from, to } = this.r.hours, o: { time: number; free: boolean }[] = [], taken = new Map(this.all("select time, count(*) n from b where day = ? and state in ('on', 'shut') group by time", day).map((x) => [x.time, x.n])), shut = new Set(this.all("select time from b where day = ? and state = 'shut'", day).map((x) => x.time)), t = this.t; for (let m = from; m + this.r.mins <= to; m += this.r.mins) o.push({ time: m, free: !shut.has(m) && (taken.get(m) ?? 0) < this.r.chairs && (day > t.day || (day === t.day && m > t.mins + 10)) }); return o; }
  /** Looked at and held in one step. */
  book(me: string, b: any): string { const o = this.open(); if (!o.ok) throw new Say(`${o.why}.`); const { name, reach } = this.who(b), day = String(b.day), time = Number(b.time); if (!this.days().some((x) => x.day === day)) throw new Say("Pick another day."); const s = this.slots(day).find((x) => x.time === time); if (!s) throw new Say("Pick a time first."); if (!s.free) throw new Say("Someone just took that one. Pick another time."); if (this.booked(me).length >= 3) throw new Say("You have three bookings already. Cancel one first."); const k = key(); this.db.exec("insert into b (day, time, me, name, reach, at, key) values (?, ?, ?, ?, ?, ?, ?)", day, time, me, name, reach, this.now, k); return k; }
  booked(me: string) { return this.all("select day, time, key from b where me = ? and state = 'on' and day >= ? order by day, time", me, this.t.day); }
  booking(k: string) { return this.one("select * from b where key = ? and state <> 'shut'", k); }
  cancel(k: string) { this.db.exec("update b set state = 'off' where key = ? and state = 'on'", k); }
  diary(day: string) { return this.all("select id, time, name, reach, key from b where day = ? and state = 'on' order by time, id", day); }
  shut(day: string, time: number) { if (this.one("select 1 from b where day = ? and time = ? and state = 'shut'", day, time)) this.db.exec("delete from b where day = ? and time = ? and state = 'shut'", day, time); else this.db.exec("insert into b (day, time, me, name, reach, at, state, key) values (?, ?, '', '', '', ?, 'shut', ?)", day, time, this.now, key()); }
  ics(k: string): string { const x = this.booking(k); if (!x || x.state !== "on") throw new Say("That booking is gone."); const z = (t: number) => new Date(t).toISOString().replace(/[-:]|\.\d+/g, ""), a = moment(x.day, x.time, this.cfg.tz); return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Mini app//EN", "BEGIN:VEVENT", `UID:${k.slice(0, 16)}@booking`, `DTSTAMP:${z(this.now)}`, `DTSTART:${z(a)}`, `DTEND:${z(a + this.r.mins * MIN)}`, `SUMMARY:${this.cfg.name.replace(/[\\;,\n\r]/g, " ")}`, "END:VEVENT", "END:VCALENDAR", ""].join("\r\n"); }

  /* Stamp card */
  card(me: string): { n: number; last: number } { const c = this.one("select n, last from cards where me = ?", me); return c ? { n: c.n, last: c.last } : { n: 0, last: 0 }; }
  /** A code for the counter. It works once and for five minutes, so a photo of it is worth nothing. */
  show(me: string): string { this.db.exec("delete from codes where me = ? or ends < ?", me, this.now); const c = key(6).toUpperCase(); this.db.exec("insert into codes (code, me, ends) values (?, ?, ?)", c, me, this.now + 5 * MIN); return c; }
  shown(me: string): string { return this.one("select code from codes where me = ? and ends > ?", me, this.now)?.code ?? ""; }
  peek(code: string) { const c = this.one("select me from codes where code = ? and ends > ?", String(code).toUpperCase(), this.now); return c ? { me: c.me as string, ...this.card(c.me) } : null; }
  stamp(code: string): { n: number; free: boolean } { const c = this.peek(code); if (!c) throw new Say("That code was used or is too old. Ask them to show it again."); const free = c.n >= this.r.need; if (!free && c.last && this.now - c.last < this.r.gap * HOUR) throw new Say(`They got a stamp ${Math.max(1, Math.round((this.now - c.last) / MIN))} minutes ago. One every ${this.r.gap} hours.`); this.db.exec("delete from codes where me = ?", c.me); const n = free ? 0 : c.n + 1; this.db.exec("insert into cards (me, n, last, used, at) values (?, ?, ?, ?, ?) on conflict (me) do update set n = excluded.n, last = excluded.last, used = used + excluded.used", c.me, n, free ? 0 : this.now, free ? 1 : 0, this.now); if (free) this.db.exec("insert into gifts (at) values (?)", this.now); return { n, free }; }

  /* Orders */
  order(me: string, b: any): string {
    const o = this.open(); if (!o.ok) throw new Say(`${o.why}.`); if (this.n("select count(*) n from orders where me = ? and state in ('new', 'paid')", me) >= 3) throw new Say("You have three orders open already."); const l: { name: string; cents: number; q: number }[] = []; let sum = 0; this.r.items.forEach((x, i) => { const q = Math.floor(Number(b[`i${i}`]) || 0); if (q < 1) return; if (x.out) throw new Say(`${x.name} is sold out.`); if (q > 30) throw new Say("That's a lot. Call the shop for a big order."); l.push({ name: x.name, cents: x.cents, q }); sum += q * x.cents; }); if (!l.length) throw new Say("Pick something first."); const { name, reach } = this.who(b), n = this.n("select max(n) n from orders where day = ?", this.t.day) + 1, k = key();
    this.db.exec("insert into orders (day, n, me, name, reach, items, cents, at, key) values (?, ?, ?, ?, ?, ?, ?, ?, ?)", this.t.day, n, me, name, reach, JSON.stringify(l), sum, this.now, k); return k;
  }
  ordered(me: string) { return this.all("select n, day, items, cents, state, key, at from orders where me = ? and (state in ('new', 'paid', 'ready') or at > ?) order by id desc limit 3", me, this.now - 6 * HOUR); }
  byKey(k: string) { return this.one("select * from orders where key = ?", k); }
  book2() { return this.all("select id, n, name, reach, items, cents, state, at from orders where state in ('new', 'paid', 'ready') order by id limit 60"); }
  setOrder(id: number, to: string) { const FROM: Record<string, string[]> = { paid: ["new"], ready: ["paid"], done: ["ready", "paid"], off: ["new", "paid"], new: ["paid"] }, x = this.one("select state from orders where id = ?", id); if (!x || !FROM[to]?.includes(x.state)) return; this.db.exec("update orders set state = ? where id = ?", to, id); }

  /* Waiting list */
  add(me: string, b: any) { const o = this.open(); if (!o.ok) throw new Say(`${o.why}.`); if (this.listed(me)) return; const { name, reach } = this.who(b); if (this.n("select count(*) n from l where state = 'wait'") >= 500) throw new Say("The list is full."); this.db.exec("insert into l (me, name, reach, what, at) values (?, ?, ?, ?, ?)", me, name, reach, line(b.what, 80), this.now); }
  listed(me: string) { const x = this.one("select id from l where me = ? and state = 'wait'", me); return x ? { place: this.n("select count(*) n from l where state = 'wait' and id <= ?", x.id) } : null; }
  names() { return this.all("select id, name, reach, what, at from l where state = 'wait' order by id limit 200"); }
  off(me: string) { this.db.exec("delete from l where me = ?", me); }
  tick(id: number) { this.db.exec("delete from l where id = ?", id); }

  /** Everything Fella may know: numbers. */
  counts(): Record<string, number> {
    const d = this.t.day, k = this.cfg.kind; if (k === "queue") return { waiting: this.waiting().length, today: this.n("select count(*) n from q where day = ?", d), longest: Math.round(this.n("select max(called_at - at) n from q where day = ? and called_at > 0", d) / MIN) };
    if (k === "bookings") return { today: this.n("select count(*) n from b where day = ? and state = 'on'", d), ahead: this.n("select count(*) n from b where day >= ? and state = 'on'", d) }; if (k === "stamps") return { cards: this.n("select count(*) n from cards"), free: this.n("select count(*) n from gifts where at > ?", this.now - 30 * DAY) }; if (k === "orders") return { open: this.n("select count(*) n from orders where state in ('new', 'paid')"), today: this.n("select count(*) n from orders where day = ? and state <> 'off'", d) }; return { waiting: this.n("select count(*) n from l where state = 'wait'") };
  }
  empty() { return !["q", "b", "cards", "orders", "l"].some((t) => this.one(`select 1 from ${t} limit 1`)); }
  /** What isn't needed any more goes. The line starts again every day. */
  clean() { const d = this.t.day; this.db.exec("delete from q where day < ?", d); this.db.exec("delete from b where day < ? or (state = 'off' and at < ?)", later(d, -KEEP.bookings), this.now - KEEP.bookings * DAY); this.db.exec("delete from orders where at < ?", this.now - KEEP.orders * DAY); this.db.exec("delete from l where at < ?", this.now - KEEP.list * DAY); this.db.exec("delete from cards where max(last, at) < ?", this.now - KEEP.stamps * DAY); this.db.exec("delete from gifts where at < ?", this.now - 60 * DAY); this.db.exec("delete from codes where ends < ?", this.now); this.db.exec("delete from staff where ends < ?", this.now); }

  /* The door to the shop's own page */
  /** The try is counted before the answer. Five wrong ones shut it for an hour. */
  knock(right: boolean): "in" | "no" | "shut" { const until = Number(this.get("shut")) || 0; if (until > this.now) return "shut"; const n = (until ? 0 : Number(this.get("wrong")) || 0) + 1; if (right) { this.set("wrong", "0"); this.set("shut", "0"); return "in"; } if (n >= 5) { this.set("wrong", "0"); this.set("shut", String(this.now + HOUR)); return "shut"; } if (until) this.set("shut", "0"); this.set("wrong", String(n)); return "no"; }
  /** Fifty people at once, and one slot asked for twice. The caller takes it all back afterwards. */
  trial(): Record<string, number | boolean> {
    const at = (i: number) => `trial-${i}`, w = { name: "A", reach: "81234567" }; this.set("paused", "");
    if (this.cfg.kind === "queue") { const n = Array.from({ length: 50 }, (_, i) => this.join(at(i), { name: "A" })), again = this.join(at(7), { name: "A" }), was = this.wait(n[49]).before; this.next(); return { many: 50, ok: new Set(n).size === 50, back: again === n[7] && this.wait(n[49]).before === was - 1 }; }
    if (this.cfg.kind === "bookings") { const d = this.days().find((x) => x.free); if (!d) return { many: 0, ok: true, back: true }; const t = this.slots(d.day).find((x) => x.free)!.time; let ok = 0, no = 0; for (let i = 0; i < 50; i++) try { this.book(at(i), { ...w, day: d.day, time: t }); ok++; } catch { no++; } return { many: 50, ok: ok <= this.r.chairs && ok + no === 50, back: this.booked(at(0)).length === 1 }; }
    if (this.cfg.kind === "stamps") { const c = this.show(at(1)); this.stamp(c); let twice = false, soon = false; try { this.stamp(c); } catch { twice = true; } try { this.stamp(this.show(at(1))); } catch { soon = true; } return { many: 2, ok: twice && soon, back: this.card(at(1)).n === 1 }; }
    if (this.cfg.kind === "orders") { const i = this.r.items.findIndex((x) => !x.out); if (i < 0) return { many: 0, ok: false, back: false }; const k = Array.from({ length: 50 }, (_, n) => this.order(at(n), { ...w, [`i${i}`]: 2 })), l = k.map((x) => this.byKey(x)); return { many: 50, ok: new Set(l.map((x) => x.n)).size === 50, back: l.every((x) => x.cents === this.r.items[i].cents * 2) }; }
    for (let i = 0; i < 50; i++) this.add(at(i), w); this.add(at(3), w); return { many: 50, ok: this.names().filter((x) => x.name === "A").length >= 50, back: !!this.listed(at(3)) };
  }
}
