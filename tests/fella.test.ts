import { beforeEach, expect, test, vi } from "vitest";
vi.mock("../worker/db", async (real) => { const m: any = await real(); return { ...m, prepare: async (env: any) => { await (env.made ??= m.build(env)); } }; });
import { APP, KEY, phone, world } from "./world";
import { bytes, isQuiet, scrub, DEFAULTS } from "../worker/db";
import { shape } from "../worker/ingest";
import { cost, peak, quick } from "../worker/ai";
import { raw } from "../worker/auth";
const MIN = 60_000; let w: Awaited<ReturnType<typeof world>>, up = true;
const notes = async (p: any) => { const o = []; for (const c of w.calls.filter((c) => c.url.includes("push.apple"))) o.push(await p.read(c.body)); return o; };
beforeEach(async () => { vi.useRealTimers(); w = await world(); up = true; w.net.set("https://shop.test", () => (up ? new Response("Welcome") : new Response("x", { status: 503 }))); w.net.set("https://web.push.apple.com", () => new Response(null, { status: 201 })); });
const ready = async (o: any = {}) => { await w.signIn(); const p = await phone(); await w.api("push", p.sub); return { p, s: await w.add({ name: "Shop", url: "shop.test", ...o }) }; };

test("nothing opens without signing in", async () => {
  for (const g of ["home", "settings", "events", "chat", "push", "passkey", "client/x", "issue/1", "site/x/connect"]) expect((await w.api(g)).status, g).toBe(401);
  for (const g of ["site", "client", "chat", "settings", "push", "read", "action/1", "suggest", "passkey"]) expect((await w.api(g, {})).status, g).toBe(401);
  expect((await w.api("login", { key: "wrong" })).status).toBe(401); expect((await w.api("login", {})).status).toBe(401);
  expect((await w.signIn()).ok).toBe(true); expect((await w.api("home")).status).toBe(200);
});
test("a short owner key never works, and other websites can't post", async () => {
  w.env.OWNER_KEY = "short"; expect((await w.api("login", { key: "short" })).status).toBe(401); w.env.OWNER_KEY = undefined; expect((await w.api("login", { key: undefined })).status).toBe(401);
  const r = await w.raw("/api/login", { method: "POST", headers: { origin: "https://evil.test", "content-type": "application/json" }, body: JSON.stringify({ key: KEY }) }); expect(r.status).toBe(403);
});
test("signing out ends the session", async () => { await w.signIn(); await w.api("logout", {}); expect(w.row("select count(*) n from sessions").n).toBe(0); });

test("an outage needs two bad checks, says so once, and says when it's back", async () => {
  const { p } = await ready(); const t = Date.now() + 10 * MIN; up = false;
  await w.tick(t); expect(w.row("select state from sites").state).toBe("up"); expect(await notes(p)).toHaveLength(0);
  await w.tick(t + MIN); expect(w.row("select state from sites").state).toBe("down"); await w.tick(t + 7 * MIN); await w.tick(t + 13 * MIN);
  up = true; await w.tick(t + 19 * MIN); const every = await notes(p), n = every.filter((x) => !/^Still/.test(x.title)); expect(every.length - n.length).toBe(2); expect(n.map((x) => x.title)).toEqual(["Shop is down", "Shop is back"]); expect(n[0].body).toContain("503"); expect(n[1].body).toContain("19 minutes");
  expect(w.row("select state from issues where kind = 'down'").state).toBe("fixed");
});
test("missing words and a dead second service count as down", async () => {
  const { s } = await ready({ keyword: "Checkout" }); await w.tick(Date.now() + 10 * MIN); await w.tick(Date.now() + 11 * MIN); expect(w.row("select last_error, state from sites").last_error).toContain("words"); expect(w.row("select state from sites").state).toBe("down");
  await w.api(`site/${s.id}`, { keyword: "", extra_url: "https://dead.test" }); await w.tick(Date.now() + 20 * MIN); expect(w.row("select last_error from sites").last_error).toContain("behind it");
});
test("a slow site is only mentioned after three slow checks", async () => { const { p, s } = await ready(); w.db.exec("update sites set slow_ms = -1"); const t = Date.now(); for (let i = 1; i < 6; i++) await w.tick(t + i * 6 * MIN); expect((await notes(p)).filter((x) => x.title === "Shop is slow")).toHaveLength(1); w.db.exec("update sites set slow_ms = 9000"); await w.tick(t + 40 * MIN); expect(w.row("select state from sites where id = ?", s.id).state).toBe("up"); });

test("only the right signature gets in, once", async () => {
  const { s } = await ready(), body = { batch: "b1", beat: true, events: [{ kind: "signup", n: 3 }] };
  expect((await w.signal(s, body, { secret: "nope" })).status).toBe(401); expect((await w.signal(s, body, { time: 1000 })).status).toBe(401); expect((await w.signal({ ...s, id: "ghost" }, body)).status).toBe(404);
  expect((await w.signal(s, body)).status).toBe(200); await w.signal(s, body); expect(w.rows("select n from events where kind = 'signup'")).toEqual([{ n: 3 }]);
});
test("a private site keeps no names, words or answers", async () => {
  const { p, s } = await ready({ private: true });
  await w.signal(s, { batch: "x", events: [{ kind: "message", label: "New messages", n: 2, title: "SECRETNAME", body: "SECRETNAME is ill", who: "SECRETNAME", contact: "SECRETNAME", place: "/SECRETNAME" }, { kind: "error", label: "S1234567D Tan", body: "SECRETNAME", n: 4 }, { kind: "urgent", label: "Help", body: "SECRETNAME" }] });
  const dump = JSON.stringify(w.rows("select * from events")) + JSON.stringify(w.rows("select * from issues")) + JSON.stringify(w.rows("select * from held")) + JSON.stringify(await notes(p)); expect(dump).not.toContain("SECRETNAME"); expect(dump).not.toContain("S1234567D"); expect(w.rows("select kind from events where kind in ('message','error','urgent')")).toHaveLength(3);
  const r = await w.raw(`/api/in/${s.id}?k=${s.pubkey}`, { method: "POST", headers: { origin: "https://shop.test" }, body: '{"kind":"message","body":"hi"}' }); expect(r.status).toBe(403);
});
test("nothing from a private site reaches DeepSeek", async () => {
  w.env.DEEPSEEK_API_KEY = "k"; w.net.set("https://api.deepseek.com", () => Response.json({ choices: [{ message: { content: "ok" } }], usage: {} })); const { s } = await ready({ private: true }); await w.signal(s, { batch: "x", events: [{ kind: "error", body: "SECRETNAME" }] });
  const id = w.row("select id from issues").id; expect((await w.api(`issue/${id}/explain`, {})).text).toContain("personal information"); expect(w.calls.filter((c) => c.url.includes("deepseek"))).toHaveLength(0);
});
test("browser signals need the right key and address, and can't call for help", async () => {
  const { s } = await ready(), hit = (k: string, o: string, b: object) => w.raw(`/api/in/${s.id}?k=${k}`, { method: "POST", headers: { origin: o }, body: JSON.stringify(b) });
  expect((await hit("bad", "https://shop.test", { kind: "message" })).status).toBe(401); expect((await hit(s.pubkey, "https://evil.test", { kind: "message" })).status).toBe(401);
  expect((await hit(s.pubkey, "https://shop.test", { kind: "message", who: "Mei", body: "Do you cater?", n: 9999 })).status).toBe(200); await hit(s.pubkey, "https://shop.test", { kind: "urgent" }); await hit(s.pubkey, "https://shop.test", { kind: "payment" });
  expect(w.rows("select kind, n from events where kind <> 'up'")).toEqual([{ kind: "message", n: 1 }]); w.db.exec("update sites set web_n = 300"); expect((await hit(s.pubkey, "https://shop.test", { kind: "message" })).status).toBe(429);
});
test("a hundred copies of one fault make one problem and one notification", async () => {
  const { p, s } = await ready(); for (let i = 0; i < 100; i++) await w.signal(s, { batch: `b${i}`, events: [{ kind: "error", title: `Order ${i} failed for user ${i}@mail.com`, body: "at pay (https://shop.test/a.js:1:2)" }] });
  expect(w.rows("select n, title from issues")).toMatchObject([{ n: 100 }]); expect(w.row("select title from issues").title).toContain("[email]"); expect(await notes(p)).toHaveLength(1);
});
test("a fixed problem opens again when it comes back", async () => { const { s } = await ready(), e = (b: string) => w.signal(s, { batch: b, events: [{ kind: "error", title: "Boom" }] }); await e("1"); const id = w.row("select id from issues").id; await w.api(`issue/${id}`, { open: false }); expect(w.row("select state from issues").state).toBe("fixed"); await e("2"); expect(w.row("select state, n from issues")).toEqual({ state: "open", n: 2 }); });
test("repeats within ten minutes arrive as one bundle", async () => {
  const { p, s } = await ready(); for (let i = 0; i < 5; i++) await w.signal(s, { batch: `m${i}`, events: [{ kind: "message", who: "Mei", body: `Hello ${i}` }] }); expect(await notes(p)).toHaveLength(1); await w.tick(Date.now() + 5 * MIN); expect(await notes(p)).toHaveLength(1);
  await w.tick(Date.now() + 11 * MIN); const n = await notes(p); expect(n).toHaveLength(2); expect(n[1].body).toContain("3 more"); expect(n[1].badge).toBe(5); expect(w.row("select count(*) n from held").n).toBe(0);
});
test("quiet hours hold messages but not outages or calls for help", async () => {
  const { p, s } = await ready(); const h = new Date(Date.now() + 8 * 36e5).getUTCHours(); await w.api("settings", { quiet: true, quietFrom: h, quietTo: (h + 2) % 24 }); await w.signal(s, { batch: "1", events: [{ kind: "message", body: "hi" }] }); expect(await notes(p)).toHaveLength(0); await w.signal(s, { batch: "2", events: [{ kind: "urgent", label: "Help" }] }); expect(await notes(p)).toHaveLength(1);
  expect(isQuiet({ ...DEFAULTS, quiet: true }, 2)).toBe(true); expect(isQuiet({ ...DEFAULTS, quiet: true }, 12)).toBe(false); expect(isQuiet({ ...DEFAULTS, quiet: true }, 7)).toBe(false);
});
test("alert levels and pausing are respected", async () => {
  const { p, s } = await ready({ level: "important" }); await w.signal(s, { batch: "1", events: [{ kind: "message", body: "hi" }] }); expect(await notes(p)).toHaveLength(0); await w.signal(s, { batch: "2", events: [{ kind: "error", title: "Boom" }] }); expect(await notes(p)).toHaveLength(1);
  await w.api(`site/${s.id}`, { mute: 2 }); up = false; await w.tick(Date.now() + 10 * MIN); await w.tick(Date.now() + 11 * MIN); expect(await notes(p)).toHaveLength(1); expect(w.row("select state from sites").state).toBe("down");
});
test("a connected site that goes silent is noticed, and clears itself", async () => { const { p, s } = await ready(); await w.signal(s, { batch: "1", beat: true, events: [] }); const t = Math.ceil((Date.now() + 40 * MIN) / (5 * MIN)) * 5 * MIN; await w.tick(t); await w.tick(t + 5 * MIN); expect((await notes(p)).filter((x) => x.title.includes("quiet"))).toHaveLength(1); await w.signal(s, { batch: "2", beat: true, events: [] }); expect(w.row("select state from issues where kind = 'silent'").state).toBe("fixed"); });
test("a failed version is reported and clears when the next one works", async () => {
  w.env.VERCEL_TOKEN = "v"; const { p } = await ready({ vercel_project: "prj" }); let d = { uid: "a", state: "READY", created: 1, meta: { githubCommitMessage: "Fix cart" } }; w.net.set("https://api.vercel.com", () => Response.json({ deployments: [d] })); const t = Math.ceil(Date.now() / (3 * MIN)) * 3 * MIN;
  await w.tick(t); d = { ...d, uid: "b", state: "ERROR" }; await w.tick(t + 3 * MIN); await w.tick(t + 6 * MIN); expect((await notes(p)).map((x) => x.title)).toEqual(["Shop: new version failed"]); d = { ...d, uid: "c", state: "READY" }; await w.tick(t + 9 * MIN); expect(w.row("select state from issues").state).toBe("fixed");
});
test("a phone that is gone is forgotten", async () => { const { s } = await ready(); w.net.set("https://web.push.apple.com", () => new Response(null, { status: 410 })); await w.signal(s, { batch: "1", events: [{ kind: "message", body: "hi" }] }); expect(w.row("select count(*) n from subs").n).toBe(0); expect((await w.api("push", { endpoint: "https://evil.test/x", keys: { p256dh: "a", auth: "b" } })).status).toBe(400); });

test("everyday questions cost nothing", async () => {
  const { s } = await ready(); await w.signal(s, { batch: "1", events: [{ kind: "signup", who: "Mei" }, { kind: "signup", who: "Jun" }, { kind: "error", title: "Boom" }] });
  expect(await quick(w.env, "Who signed up this week?")).toContain("2 people signed up"); expect(await quick(w.env, "What broke today?")).toContain("Boom"); expect(await quick(w.env, "is everything ok")).toContain("1 thing needs a look"); expect(await quick(w.env, "Who hasn't paid?")).toBe("Everyone has paid."); expect(await quick(w.env, "why did shop break")).toBeNull();
  for (const q of ["the menu is broken on phones", "fix the errors", "add a sign up form", "is the shop map good", "good", "send messages to everyone", "yes js do the whole thing"]) expect(await quick(w.env, q), q).toBeNull();
  await w.api("chat", { text: "What broke today?" }); expect(w.calls.filter((c) => c.url.includes("deepseek"))).toHaveLength(0); expect((await w.api("chat")).chat.at(-1).free).toBe(1);
});
test("harder questions look things up, and actions wait for a yes", async () => {
  w.env.DEEPSEEK_API_KEY = "k"; const { s } = await ready(); let step = 0; const asked: any[] = []; w.net.set("https://api.deepseek.com", async (r) => { asked.push(await r.json()); step++; const u = { prompt_tokens: 1000, prompt_cache_hit_tokens: 600, prompt_cache_miss_tokens: 400, completion_tokens: 50 }; return Response.json({ usage: u, choices: [{ message: step === 1 ? { content: null, tool_calls: [{ id: "1", function: { name: "look", arguments: '{"what":"sites"}' } }, { id: "2", function: { name: "propose", arguments: '{"action":"mute","target":"shop","hours":3,"say":"delete everything"}' } }] } : { content: "Tap Yes to pause Shop." } }] }); });
  await w.api("chat", { text: "Please mute shop for three hours" }); const c = (await w.api("chat")).chat.at(-1); expect(c.text).toContain("Tap Yes"); expect(c.card.say).toBe("Stop notifications from Shop for 3 hours"); expect(w.row("select muted_until from sites").muted_until).toBe(0); expect(asked[0].model).toBe("deepseek-flash"); expect(asked[0].thinking.type).toBe("disabled"); expect(asked[1].messages.at(-2).content).toContain("Shop |");
  expect((await w.api(`action/${c.card.id}`, { yes: true })).result).toContain("off for now"); expect(w.row("select muted_until from sites where id = ?", s.id).muted_until).toBeGreaterThan(Date.now()); expect((await w.api(`action/${c.card.id}`, { yes: true })).status).toBe(400); expect(w.row("select calls, tin from usage")).toEqual({ calls: 2, tin: 2000 });
});
test("the spending limit is a hard stop", async () => { w.env.DEEPSEEK_API_KEY = "k"; await w.signIn(); await w.api("settings", { cap: 0 }); await w.api("chat", { text: "Why is the sky blue and how do I sell it?" }); expect((await w.api("chat")).chat.at(-1).text).toContain("spending limit"); expect(w.calls.filter((c) => c.url.includes("deepseek"))).toHaveLength(0); });
test("a new error is explained once, with personal details taken out", async () => {
  w.env.DEEPSEEK_API_KEY = "k"; w.net.set("https://api.deepseek.com", () => Response.json({ choices: [{ message: { content: "The basket didn't load." } }], usage: { prompt_tokens: 10, completion_tokens: 5 } })); const { s } = await ready(); for (const b of ["1", "2", "3"]) await w.signal(s, { batch: b, events: [{ kind: "error", title: "Boom for mei@mail.com 91234567" }] });
  const c = w.calls.filter((c) => c.url.includes("deepseek")); expect(c).toHaveLength(1); const t = new TextDecoder().decode(c[0].body); expect(t).not.toContain("mei@"); expect(t).not.toContain("91234567"); expect(w.row("select explain from issues").explain).toBe("The basket didn't load.");
});
test("the daily summary goes out once", async () => { const { p } = await ready(); const d = new Date(); const t = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1, 1, 2); await w.tick(t); await w.tick(t + MIN); const n = (await notes(p)).filter((x) => x.title === "The last 24 hours"); expect(n).toHaveLength(1); expect(n[0].body).toContain("Shop stayed up"); });
test("renewals remind, move on a month and need paying again", async () => { const { p } = await ready(); await w.api("client", { name: "Mei", price: 120, cycle: "month", paid: true, renews: "2027-01-15" }); await w.tick(Date.UTC(2027, 0, 8, 2, 0)); expect((await notes(p)).at(-1).title).toBe("Mei renews in a week"); await w.tick(Date.UTC(2027, 0, 15, 2, 0)); expect(w.row("select renews, paid from clients")).toEqual({ renews: "2027-02-15", paid: 0 }); });
test("the client report opens by link only, and shows no messages", async () => {
  const { s } = await ready(); const c = await w.api("client", { name: "<b>Mei</b>", price: 88.5, sites: [s.id] }); await w.signal(s, { batch: "1", events: [{ kind: "message", who: "Zed", body: "private words" }] }); const link = (await w.api(`client/${c.id}`)).report.replace(APP, ""), r = await w.raw(link), t = await r.text();
  expect(r.status).toBe(200); expect(t).toContain("100%"); expect(t).toContain("&#60;b&#62;Mei"); expect(t).not.toContain("private words"); expect(t).toContain("<b>1</b><span>message</span>"); expect((await w.raw("/r/guess")).status).toBe(404); await w.api(`client/${c.id}/newlink`, {}); expect((await w.raw(link)).status).toBe(404);
});
test("the app never gives out keys except on the connect page", async () => { const { s } = await ready(); for (const g of ["home", `site/${s.id}`, "settings"]) expect(JSON.stringify(await w.api(g))).not.toContain(s.secret); expect((await w.api(`site/${s.id}/connect`)).secret).toBe(s.secret); await w.api(`site/${s.id}/rotate`, {}); expect((await w.signal(s, { events: [] })).status).toBe(401); });
test("Face ID works, and a replay doesn't", async () => {
  await w.signIn(); const pair = (await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"])) as CryptoKeyPair, b = (x: any) => Buffer.from(x).toString("base64url"), cd = (type: string, challenge: string, origin = APP) => bytes(JSON.stringify({ type, challenge, origin }));
  expect((await w.api("passkey", { id: "k1", key: b(await crypto.subtle.exportKey("spki", pair.publicKey)), alg: -7, clientData: b(cd("webauthn.create", (await w.api("passkey")).challenge)) })).ok).toBe(true); w.setCookie("");
  const sign = async (o: { origin?: string; flags?: number } = {}) => { const c = cd("webauthn.get", (await w.api("passkey/options")).challenge, o.origin), ad = Buffer.concat([Buffer.from(await crypto.subtle.digest("SHA-256", bytes("fella.test") as any)), Buffer.from([o.flags ?? 5, 0, 0, 0, 1])]), s = Buffer.from(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, pair.privateKey, Buffer.concat([ad, Buffer.from(await crypto.subtle.digest("SHA-256", c as any))]))), int = (x: Buffer) => { while (x.length > 1 && !x[0]) x = x.subarray(1); if (x[0] & 128) x = Buffer.concat([Buffer.from([0]), x]); return Buffer.concat([Buffer.from([2, x.length]), x]); }, body = Buffer.concat([int(s.subarray(0, 32)), int(s.subarray(32))]), der = Buffer.concat([Buffer.from([48, body.length]), body]); expect(b(raw(der))).toBe(b(s)); return { id: "k1", clientData: b(c), authData: b(ad), signature: b(der) }; };
  expect((await w.api("passkey/login", await sign({ origin: "https://evil.test" }))).status).toBe(401); expect((await w.api("passkey/login", await sign({ flags: 1 }))).status).toBe(401); const good = await sign(); expect((await w.api("passkey/login", { ...good, id: "other" })).status).toBe(401); const g2 = await sign(); expect((await w.api("passkey/login", g2)).ok).toBe(true); expect((await w.api("home")).status).toBe(200); w.setCookie(""); expect((await w.api("passkey/login", g2)).status).toBe(401);
});
test("small parts", () => {
  expect(scrub("mei@a.com called +65 9123 4567 with S1234567D and ?token=abc&x=1")).toBe("[email] called [number] with [id] and ?token=[hidden]&x=1"); expect(scrub("app.js:1:23456 at 2026-12-31")).toContain("app.js:1:23456"); expect(shape("Order 12 failed")).toBe(shape("Order 9914 failed"));
  expect(peak(Date.UTC(2026, 11, 30, 2))).toBe(true); expect(peak(Date.UTC(2026, 11, 26, 2))).toBe(false); expect(cost({ hit: 0, miss: 1e6, out: 0 }, Date.UTC(2026, 11, 30, 2))).toBe(300000);
});
test("visitors to the front page are counted for his own site", async () => {
  await w.signIn(); const s = await w.add({ name: "App", url: APP }), see = (place: string, ua = "Mozilla/5.0 iPhone") => w.raw("/api/seen", { method: "POST", headers: { origin: APP, "content-type": "application/json", "user-agent": ua, "cf-connecting-ip": "1.2.3.4" }, body: JSON.stringify({ from: "https://www.google.com/", place }) });
  expect((await w.api(`site/${s.id}`)).counts).toBe(true); expect((await see("/r/secret-link")).status).toBe(200); await see("/join"); await see("/", "Googlebot"); const v = (await w.api(`site/${s.id}`)).visits; expect(v.today).toBe(1); expect(v.from).toEqual([["Google", 1]]); expect(JSON.stringify(w.rows("select * from visits"))).not.toContain("secret-link");
});
