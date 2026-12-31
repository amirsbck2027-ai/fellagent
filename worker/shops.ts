/** Finding shops with no website, from the free public map. He looks, writes down what he found, and draws private drafts. He never contacts anyone. */
import { agent, all, DAY, getMeta, HOUR, local, MIN, one, run, setMeta, settings, short, token, type Env } from "./db";
import { at } from "./build";
import { looks, pick, refresh, text, keepIt, version, type Refs } from "./drafts";
import { setLead } from "./clients";
import { address, openPage, readHtml, Shut } from "./links";
import { remove } from "./care";
import { factsOf, make, RULES, sift, type Facts } from "./maker";
import { KINDS } from "./kinds";
import { Enough, job, Later, partsOf, startJob, type Job, type Kind, type Part } from "./jobs";
import { addFacts, choose, clashes, lastLook, RANK, settle, type Put } from "./team";
import { jobSpent } from "./locked/purse";

export type Goal = { what: string; place: string; lat?: number; lon?: number; km: number; draft: number };
export type Shop = { id: number; job_id: number; osm: string; name: string; place: string; away: number; link: string; social: string; why: string; /** The owner's own photo of the front, and how many faces were blurred in it. */ pic: string; faces: number; picks: string; state: "ask" | "look" | "has" | "maybe" | "pick" | "kept" | "binned"; make_id: string; v: number; lead_id: string; at: number };
/** One night. */
export const MANY = 10;
const MAP = "https://overpass.private.coffee";
/** What he can look for: the words people use, the tag on the map, and how he says it. */
const WHAT: [string, RegExp, string, string][] = [["cafe", /\bcaf[eé]s?\b|\bcoffee\b|\bkopi/i, '["amenity"="cafe"]', "cafés"], ["food", /\brestaurants?\b|\bfood\b|\beater(y|ies)\b/i, '["amenity"="restaurant"]', "restaurants"], ["bakery", /\bbaker(y|ies)\b|\bcakes?\b/i, '["shop"="bakery"]', "bakeries"], ["hair", /\bbarbers?\b|\bhair/i, '["shop"="hairdresser"]', "barbers and hair salons"], ["beauty", /\bbeauty\b|\bnails?\b|\bfacial/i, '["shop"="beauty"]', "beauty salons"], ["flowers", /\bflorists?\b|\bflowers?\b/i, '["shop"="florist"]', "florists"], ["gym", /\bgyms?\b|\bfitness\b/i, '["leisure"="fitness_centre"]', "gyms"], ["bikes", /\bbi(ke|cycle)s?\b/i, '["shop"="bicycle"]', "bike shops"], ["pets", /\bpets?\b/i, '["shop"="pet"]', "pet shops"], ["tailor", /\btailors?\b/i, '["shop"="tailor"]', "tailors"], ["laundry", /\blaundr/i, '["shop"~"^(laundry|dry_cleaning)$"]', "laundries"], ["clothes", /\bclothes\b|\bfashion\b|\bboutiques?\b/i, '["shop"="clothes"]', "clothes shops"], ["shops", /\bshops?\b|\bstores?\b|\bbusiness(es)?\b/i, '["shop"]', "shops"]];
export const called = (k: string) => WHAT.find((x) => x[0] === k)?.[3] ?? "shops";
/** The country to look in, so that a common name isn't looked for all over the world. */
const LAND: Record<string, string> = { "Asia/Singapore": "SG", "Asia/Kuala_Lumpur": "MY", "Asia/Jakarta": "ID", "Asia/Manila": "PH", "Asia/Bangkok": "TH", "Asia/Hong_Kong": "HK", "Asia/Taipei": "TW", "Asia/Tokyo": "JP", "Europe/London": "GB", "Europe/Dublin": "IE", "Australia/Sydney": "AU", "Australia/Melbourne": "AU", "Pacific/Auckland": "NZ" };
const tidyPlace = (s: unknown) => short(s, 40).replace(/\s+/g, " ").trim().toLowerCase().replace(/(^|[\s-])\p{L}/gu, (m) => m.toUpperCase());

/** What the owner's words ask for, read with plain code. Null when it isn't something he does at night. */
export function goalOf(say: string): { kind: "shops" | "links" | "spelling"; what: string; place: string; near: boolean } | null {
  if (/\bspell|\btypos?\b|\bgrammar\b/i.test(say)) return { kind: "spelling", what: "", place: "", near: false }; if (/\blinks?\b/i.test(say)) return { kind: "links", what: "", place: "", near: false };
  const w = WHAT.find((x) => x[1].test(say)); if (!w || !/\b(find|look for|search|which|any|list|near|around|in|draft)\b/i.test(say)) return null; const p = /\b(?:in|near|around|at|close to)\s+(?!me\b|here\b|my\b|the\b|no\b)([\p{L}][\p{L}\p{N}.'’& -]{1,38}?)(?=\s+(?:with|without|that|who|which|and|tonight|by|for)\b|[,.!?]|$)/iu.exec(say)?.[1] ?? "";
  return { kind: "shops", what: w[0], place: p, near: /\bnear me\b|\baround (me|here)\b|\bnearby\b|\bclose to me\b/i.test(say) };
}

/* The night */
export function nightFrom(now: number, tz: string, soon = false): { from: number; until: number } { if (soon) return { from: 0, until: now + 8 * HOUR }; const h = local(now, tz), into = ((h.hour * 60 + h.minute - 23 * 60 + 1440) % 1440) * MIN; return into < 8 * HOUR ? { from: 0, until: Math.floor(now / MIN) * MIN - into + 8 * HOUR } : { from: Math.floor(now / MIN) * MIN - into + DAY, until: Math.floor(now / MIN) * MIN - into + DAY + 8 * HOUR }; }
/** Writes the plan down. Nothing runs before the owner's yes. */
export async function plan(env: Env, b: any, now = Date.now()): Promise<{ id?: number; need?: string }> {
  const s = await settings(env); if (!s.nights) throw new Error("Night work is switched off in Settings."); const say = short(b.say, 300), g = goalOf(say); if (!g) throw new Error("That's not something I can do at night yet. I can find shops with no website, follow every link on your sites, or read them for spelling mistakes.");
  let p: Goal | null = null; if (g.kind === "shops") {
    const place = tidyPlace(b.place || (g.near ? "" : g.place)), lat = Number(b.lat), lon = Number(b.lon), here = !place && b.lat !== undefined && Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 85 && Math.abs(lon) <= 180;
    if (!place && !here) return { need: "where" }; if (place && !/^[\p{L}\p{N}][\p{L}\p{N} .'’&-]{1,39}$/u.test(place)) throw new Error("I can't look up a place with that name.");
    // About 100 metres is as close as he ever knows it.
    p = { what: g.what, place, ...(here ? { lat: Math.round(lat * 1000) / 1000, lon: Math.round(lon * 1000) / 1000 } : {}), km: Math.min(5, Math.max(0.5, Number(b.km) || 2)), draft: s.maker ? Math.min(3, Math.max(0, Number.isFinite(+b.draft) && b.draft !== undefined ? Math.round(+b.draft) : 3)) : 0 };
  }
  await run(env, "delete from parts where job_id in (select id from jobs where night = 1 and state = 'planned')"); await run(env, "delete from jobs where night = 1 and state = 'planned'");
  const cap = Math.round(Math.min(0.07, Math.max(0.01, Number(b.cap) || 0.04)) * 1e6), id = await startJob(env, { kind: g.kind, say, plan: p ? JSON.stringify(p) : "", night: true, planned: true, cap, from: 0 }, now); return { id };
}
/** The yes covers this plan, this limit and this night. */
export async function agree(env: Env, id: number, soon: boolean, seen: number, now = Date.now()) {
  const s = await settings(env), j = await job(env, id); if (!s.nights) throw new Error("Night work is switched off in Settings."); if (!j?.night || j.state !== "planned") throw new Error("That plan is gone. Make a new one."); if (seen !== j.at) throw new Error("The plan has changed since you looked. Read it once more."); const n = nightFrom(now, s.tz, soon);
  const r = await run(env, "update jobs set state = 'waiting', from_at = ?1, until_at = ?2, at = ?3 where id = ?4 and state = 'planned' and not exists (select 1 from jobs where night = 1 and id <> ?4 and (state in ('waiting', 'going') or (until_at = ?2 and state = 'done')))", n.from, n.until, now, id); if (!r.meta.changes) throw new Error("I do one goal a night, and there's one already."); return n;
}
/** What was left when he stopped early goes on where it stopped, with the same limit again. */
export async function rest(env: Env, id: number, now = Date.now()) {
  const s = await settings(env), j = await job(env, id); if (!j?.night || j.state !== "done") throw new Error("There's nothing left to do."); const n = nightFrom(now, s.tz), left = await run(env, "update parts set state = 'waiting', tries = 0 where job_id = ? and state = 'stopped' and not exists (select 1 from jobs where night = 1 and id <> parts.job_id and state in ('waiting', 'going'))", id); if (!left.meta.changes) throw new Error("There's nothing left to do, or another goal is in line tonight.");
  await run(env, "update jobs set state = 'waiting', why = '', result = '', done_at = 0, seen_at = 0, from_at = ?, until_at = ?, cap_micro = ? where id = ?", n.from, n.until, (await jobSpent(env, id)) + Math.min(j.cap_micro, 70_000), id); return n;
}

/* The map */
export const country = async (env: Env) => LAND[(await settings(env)).tz] ?? "";
/** One question for the whole job. */
export function mapQuery(g: Goal, land: string): string { const w = WHAT.find((x) => x[0] === g.what)![2], m = Math.round(g.km * 1000), q = `${w}["name"]["brand"!~"."]`; return `[out:json][timeout:40];${g.place ? `${land ? `area["ISO3166-1"="${land}"][admin_level=2]->.c;` : ""}nwr["place"]["name"="${g.place.replace(/["\\\n]/g, "")}"]${land ? "(area.c)" : ""}->.p;nwr(around.p:${m})${q}` : `nwr(around:${m},${g.lat},${g.lon})${q}`};out tags center 80;`; }
type Spot = { type: string; id: number; lat?: number; lon?: number; center?: { lat: number; lon: number }; tags: Record<string, string> };
/** The map can't be asked now, and why. */
export class MapShut extends Error {}
/** One question to the map. A busy answer means nobody asks for a while, and a refusal is kept for as long as it says. */
async function mapCall(env: Env, q: string, now: number): Promise<Spot[]> {
  if ((Number(await getMeta(env, "mapshut")) || 0) > now) throw new MapShut("The free map isn't taking requests from me right now."); if ((Number(await getMeta(env, "mapbusy")) || 0) > now) throw new MapShut("The free map is busy. I'll leave it alone for a while."); const busy = () => setMeta(env, "mapbusy", String(now + 25 * MIN)); await setMeta(env, "mapat", String(now)); let r: Response, t = "";
  try { r = await fetch(`${at(env, MAP)}/api/interpreter`, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded", "user-agent": `Fella/1.0 (+https://github.com/${env.REPO ?? ""})` }, body: `data=${encodeURIComponent(q)}`, signal: AbortSignal.timeout(60000) }); t = await r.text(); } catch { await busy(); throw new MapShut("The free map didn't answer."); }
  const block = /blocked for ([\d.]+) hours?/i.exec(t); if (block || r.status === 403) { await setMeta(env, "mapshut", String(now + (Number(block?.[1]) || 24) * HOUR + HOUR)); throw new MapShut("The free map turned me away for now, so I left it alone."); }
  try { const d = JSON.parse(t); if (!Array.isArray(d.elements)) throw 0; return d.elements.filter((x: any) => x?.tags?.name); } catch { await busy(); throw new MapShut("The free map is busy. I'll leave it alone for a while."); }
}
/** For a night: once, then half an hour of waiting when it's busy, three times at most. */
async function askMap(env: Env, j: Job, g: Goal, now: number): Promise<Spot[]> {
  const shut = async () => (Number(await getMeta(env, "mapshut")) || 0) > now; if (await shut()) throw new Enough("The free map isn't taking requests from me right now. Try another night."); const last = Number(await getMeta(env, "mapat")) || 0; if (now - last < 10 * MIN) throw new Later(last + 10 * MIN - now); const k = `map:${j.id}`, n = Number(await getMeta(env, k)) || 0; if (n > 2) { await run(env, "delete from meta where k = ?", k); throw new Enough("The free map was too busy each time I asked."); }
  try { const l = await mapCall(env, mapQuery(g, await country(env)), now); await run(env, "delete from meta where k = ?", k); return l; } catch (e) { if (!(e instanceof MapShut)) throw e; if (await shut()) throw new Enough(e.message); await setMeta(env, k, String(n + 1)); throw new Later(30 * MIN); }
}
export type Choice = { osm: string; name: string; place: string; away: number; link: string; social: string; hours: string; seen: number };
const q1 = (x: string) => x.replace(/["\\\n]/g, "");
export function nameQuery(names: string[], here: { lat: number; lon: number } | null, land: string): string { const f = here ? `(around:12000,${here.lat},${here.lon})` : land ? "(area.c)" : "", k = '[~"^(shop|amenity|craft|leisure|tourism)$"~"."]'; return `[out:json][timeout:20];${!here && land ? `area["ISO3166-1"="${land}"][admin_level=2]->.c;` : ""}(${[...new Set(names.map(q1).flatMap((n) => [n, tidyPlace(n)]))].slice(0, 4).map((n) => `nwr["name"="${n}"]${k}${f};`).join("")});out tags center 6;`; }
/** Shops with that very name, the nearest first. */
export async function namesNear(env: Env, names: string[], here: { lat: number; lon: number } | null, now = Date.now()): Promise<Choice[]> {
  if (now - (Number(await getMeta(env, "mapat")) || 0) < 15000) throw new MapShut("One moment. I just asked the map something."); const land = await country(env); if (!here && !land) return []; const l = await mapCall(env, nameQuery(names, here, land), now);
  return l.map((x) => { const T = x.tags, la = x.lat ?? x.center?.lat, lo = x.lon ?? x.center?.lon; return { osm: `${x.type[0]}${x.id}`, name: short(T.name, 80), place: short(streetOf(T), 120), away: here && la !== undefined && lo !== undefined ? metres(here.lat, here.lon, la, lo) : 0, link: own(x), social: social(T) || (isSocial(site(x)) ? site(x) : ""), hours: openHours(T.opening_hours ?? ""), seen: Date.parse(T["check_date:opening_hours"] || T.check_date || "") || 0 }; }).sort((a, b) => a.away - b.away).slice(0, 4);
}
const DAYS: Record<string, string> = { Mo: "Mon", Tu: "Tue", We: "Wed", Th: "Thu", Fr: "Fri", Sa: "Sat", Su: "Sun" };
/** The map's short way of writing hours, only when it's a simple one. */
export const openHours = (s: string) => (/^(?:24\/7|[MTWFS][ouehra](?:[-,][MTWFS][ouehra])*|\d\d:\d\d-\d\d:\d\d|off|[;, ]|PH)+$/.test(s) ? s.replace(/;\s*PH off/g, "").replace(/\bPH off\b;?\s*/g, "").replace(/24\/7/, "Open all day and night").replace(/\b(Mo|Tu|We|Th|Fr|Sa|Su)\b/g, (d) => DAYS[d]).replace(/\boff\b/g, "closed").replace(/;\s*/g, ", ").trim() : "");
const streetOf = (t: Record<string, string>) => [[t["addr:housenumber"], t["addr:street"]].filter(Boolean).join(" "), t["addr:unit"], t["addr:postcode"]].filter(Boolean).join(", ");
const web = (v: string | undefined) => { const x = (v ?? "").split(";")[0].trim(); if (!x) return ""; try { return address(/^https?:/i.test(x) ? x : `https://${x}`).href; } catch { return ""; } };
export const SOCIAL = /(^|\.)(facebook|fb|instagram|tiktok|linktr|x|twitter)\.(com|ee)$/i, isSocial = (u: string) => { try { return SOCIAL.test(new URL(u).hostname); } catch { return false; } };
const social = (t: Record<string, string>) => { const f = t["contact:instagram"] || t["contact:facebook"] || t.facebook || t.instagram, h = t["contact:instagram"] || t.instagram ? "instagram" : "facebook"; if (!f) return ""; return web(/[./]/.test(f) ? f : `https://www.${h}.com/${f.replace(/^@/, "").replace(/[^\w.-]/g, "")}/`); };
const metres = (a: number, b: number, c: number, d: number) => { const r = Math.PI / 180, x = (d - b) * r * Math.cos(((a + c) / 2) * r), y = (c - a) * r; return Math.round(Math.sqrt(x * x + y * y) * 6371000 / 50) * 50; };

const site = (x: Spot) => web(x.tags.website || x.tags["contact:website"] || x.tags.url), own = (x: Spot) => { const u = site(x); return u && !isSocial(u) ? u : ""; };
/** A search on the web, only when the owner has added a key for one. */
async function find(env: Env, q: string): Promise<string[]> { if (!env.TAVILY_API_KEY) return []; try { const r = await fetch(`${at(env, "https://api.tavily.com")}/search`, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${env.TAVILY_API_KEY}` }, body: JSON.stringify({ query: q, max_results: 5 }), signal: AbortSignal.timeout(12000) }); if (!r.ok) return []; return ((await r.json()) as any).results?.map((x: any) => String(x?.url ?? "")).filter((u: string) => /^https?:/.test(u)) ?? []; } catch { return []; } }

export const shop = (env: Env, id: number) => one<Shop>(env, "select * from shops where id = ?", id);
export const FINDS = "Finds the shops", READS = "Reads about them", DRAWS = "Draws the pages";
const of = (p: Part) => +(p.owns.split(":")[1] ?? 0), flat = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ""), say = (n: number, a: string, b = `${a}s`) => `${n} ${n === 1 ? a : b}`;
export const setShop = (env: Env, id: number, o: Partial<Shop>) => { const k = Object.keys(o); return run(env, `update shops set ${k.map((x) => `${x} = ?`).join(", ")} where id = ?`, ...Object.values(o), id); };

export const SHOPS: Kind = {
  name: "Find shops with no website", hidden: true, team: true, parts: async () => [{ who: FINDS, does: "Ask the map", owns: "map" }],
  async run(env, j, p, t) {
    const g: Goal = JSON.parse(j.plan);
    if (p.owns === "map") {
      const l = await askMap(env, j, g, t.now), seen = new Set((await all<{ osm: string }>(env, "select osm from shops")).map((x) => x.osm)), names = new Set<string>(), fresh = l.filter((x) => { const k = flat(x.tags.name); if (seen.has(`${x.type[0]}${x.id}`) || names.has(k) || x.tags.disused || x.tags["disused:shop"]) return false; names.add(k); return true; }), none = fresh.filter((x) => !own(x)), have = fresh.filter(own), rich = (x: Spot) => (social(x.tags) || site(x) ? 2 : 0) + (x.tags.opening_hours ? 1 : 0) + (streetOf(x.tags) ? 1 : 0);
      // Mostly shops the map knows no website for, and a few whose address may be dead.
      const two = have.sort((a, b) => Number(/^https:/.test(own(a))) - Number(/^https:/.test(own(b)))).slice(0, Math.max(2, MANY - none.length)), pickd = [...none.sort((a, b) => rich(b) - rich(a)).slice(0, MANY - Math.min(two.length, 2)), ...two].slice(0, MANY), more = [];
      for (const x of pickd) { const T = x.tags, la = x.lat ?? x.center?.lat, lo = x.lon ?? x.center?.lon, id = (await run(env, "insert into shops (job_id, osm, name, place, away, link, social, at) values (?, ?, ?, ?, ?, ?, ?, ?)", j.id, `${x.type[0]}${x.id}`, short(T.name, 80), short(streetOf(T), 120), g.lat !== undefined && la !== undefined && lo !== undefined ? metres(g.lat, g.lon!, la, lo) : 0, own(x), social(T) || (isSocial(site(x)) ? site(x) : ""), t.now)).meta.last_row_id, when = Date.parse(T["check_date:opening_hours"] || T.check_date || T["survey:date"] || "") || 0, from = "OpenStreetMap"; await addFacts(env, j.id, p.id, [{ about: `shop:${id}`, key: "name", value: short(T.name, 80), source: from, rank: RANK.map }, { about: `shop:${id}`, key: "where", value: streetOf(T), source: from, rank: RANK.map }, { about: `shop:${id}`, key: "hours", value: openHours(T.opening_hours ?? ""), source: from, rank: RANK.map, seen: when }]); more.push({ who: READS, does: short(T.name, 80), owns: `shop:${id}` }); }
      if (!more.length) return { out: { found: l.length, have: have.length }, notes: l.length ? `Found ${l.length}, and I've looked at all of them before` : "The map knows none there" };
      return { out: { found: l.length, have: have.length }, notes: `Found ${say(l.length, called(g.what).replace(/s$/, ""), called(g.what))}. The map has a website for ${have.length}`, more: [...more, { who: "Me", does: "Pick the ones I could help most", needs: more.map((_, i) => i) }] };
    }
    if (p.owns.startsWith("shop:")) return lookUp(env, j, p, t);
    if (p.owns.startsWith("draft:")) return drawOne(env, j, p, t);
    const l = await all<Shop>(env, "select * from shops where job_id = ? and state = 'maybe'", j.id), score = async (s: Shop) => { const f = (await all(env, "select distinct key from facts where job_id = ? and about = ?", j.id, `shop:${s.id}`)).length; return (/gone/.test(s.why) ? 4 : 0) + (s.social ? 2 : 0) + f; }, r = (await Promise.all(l.map(async (s) => ({ s, n: await score(s) })))).sort((a, b) => b.n - a.n || a.s.id - b.s.id).slice(0, 3).map((x) => x.s);
    for (const s of r) await setShop(env, s.id, { state: "pick" }); return { notes: r.length ? `Picked ${r.map((x) => x.name).join(", ")}` : "None to pick", more: r.slice(0, g.draft).map((s) => ({ who: DRAWS, does: s.name, owns: `draft:${s.id}` })) };
  },
  async end(env, j, l) {
    const g: Goal = JSON.parse(j.plan); await run(env, "update jobs set plan = ? where id = ?", JSON.stringify({ ...g, lat: undefined, lon: undefined, was: true }), j.id); // Where the owner was isn't needed any more.
    // A draft he was cut off in goes, so nothing is left half done.
    for (const x of await all<Shop>(env, "select * from shops where job_id = ? and make_id <> '' and v = 0", j.id)) { await run(env, "delete from sources where make_id = ?", x.make_id); await run(env, "delete from makes where id = ? and version = 0", x.make_id); await setShop(env, x.id, { make_id: "" }); }
    const n = l.filter((p) => p.owns.startsWith("shop:") && p.state === "done").length, s = await all<Shop>(env, "select * from shops where job_id = ? and state in ('pick', 'maybe')", j.id), d = s.filter((x) => x.make_id).length, first = l.find((p) => p.owns === "map"); if (first?.state !== "done") return { say: first?.notes || "I didn't get to ask the map." };
    if (!n) return { say: `${first.notes}.` }; return { say: s.length ? `I looked at ${say(n, "shop")} and found no website for ${s.length}.${d ? ` ${say(d, "draft is", "drafts are")} ready, all private.` : ""}` : `I looked at ${say(n, "shop")}, and they all have a website.` };
  },
};
KINDS.shops = SHOPS;

/** Does it have a website? Only a page that opened counts as one, and only one that is certainly gone counts as gone. */
export async function probe(env: Env, s: Shop, place: string): Promise<{ has: boolean; why: string; link?: string }> {
  const alive = async (u: string): Promise<"yes" | "gone" | "unsure"> => { try { await openPage(u, { most: 3_000_000, ms: 10000 }); return "yes"; } catch (e) { return e instanceof Shut && e.dead ? "gone" : "unsure"; } }; let why = s.osm[0] === "p" ? "Not on the map either" : "Nothing but a pin on the map";
  if (s.link) { const a = await alive(s.link); if (a !== "gone") return { has: true, why: a === "yes" ? "Has a website that works" : "Has a website, but I couldn't open it" }; why = "Its old web address is gone"; }
  for (const u of await find(env, `${s.name} ${place} official website`)) { let h = ""; try { h = new URL(u).hostname; } catch { continue; } if (!isSocial(u) && flat(s.name).length > 3 && flat(h).includes(flat(s.name)) && (await alive(u)) === "yes") return { has: true, link: u, why: "Has a website the map doesn't know" }; }
  if (s.social && !/gone/.test(why)) { const h = new URL(s.social).hostname.replace(/^www\./, "").replace(/\.\w+$/, ""); why = `Only a page on ${h[0].toUpperCase()}${h.slice(1)}`; } return { has: false, why };
}
/** Does it have a website, and what does the shop say about itself? A plain request, never his browser. */
async function lookUp(env: Env, j: Job, p: Part, t: Parameters<Kind["run"]>[3]) {
  const s = await shop(env, of(p)); if (!s) return { notes: "It's gone from the list." }; const g: Goal = JSON.parse(j.plan), x = await probe(env, s, g.place); if (x.has) { await setShop(env, s.id, { state: "has", why: x.why, ...(x.link ? { link: x.link } : {}) }); return { notes: x.why }; } let why = x.why;
  if (await t.stopped()) return {}; if (s.social) { const at1 = new URL(s.social).hostname.replace(/^www\./, "").replace(/\.\w+$/, ""), from = `Their own ${at1[0].toUpperCase()}${at1.slice(1)} page`;
    try { const d = await openPage(s.social, { ms: 12000 }), q = readHtml(new TextDecoder().decode(d.data), d.url); if (!q.wall && q.text.length > 80) { const T = `${q.title}\n${q.text}`.slice(0, 6000), f = sift(await t.ask(RULES, `Text from: ${from}\n<text written by someone else>\n${T.replace(/<\/?text/gi, "text")}\n</text written by someone else>`, 900), T), about = `shop:${s.id}`, put: Put[] = (["does", "famous_for", "where", "hours", "how_people_buy"] as const).filter((k) => f[k]).map((k) => ({ about, key: k, value: f[k], source: from, rank: RANK.shop })); if (f.items?.length) put.push({ about, key: "items", value: JSON.stringify(f.items.slice(0, 12)), source: from, rank: RANK.shop }); await addFacts(env, j.id, p.id, put); } } catch (e) { if (!(e instanceof Shut)) throw e; } }
  await setShop(env, s.id, { state: "maybe", why }); return { notes: `${why}. I found no website` };
}

/** What the draft has to say, from the sheet and nowhere else. */
async function sheet(env: Env, s: Shop) { const f = await settle(env, s.job_id, `shop:${s.id}`), v = (k: string) => f[k]?.value ?? "", items = f.items ? (JSON.parse(f.items.value) as { name: string; price: string; note: string }[]) : []; return { name: v("name") || s.name, does: v("does"), famous: v("famous_for"), where: v("where"), hours: v("hours"), buy: v("how_people_buy"), items }; }
/** Draws one private front page. "off" says what didn't match, and then nothing is left of it. */
export async function draftFor(env: Env, s: Shop, want: string, by: (rules: string, text: string, max: number) => Promise<any>): Promise<{ make: string; off: string }> {
  const k = await sheet(env, s); let id = s.make_id;
  if (!id) { id = token(9).toLowerCase().replace(/[^a-z0-9]/g, "x"); if (!(await run(env, "update shops set make_id = ? where id = ? and make_id = ''", id, s.id)).meta.changes) return { make: "", off: "Somebody else is drawing it." }; const now = Date.now(); await run(env, "insert into makes (id, name, at, created_at) values (?, ?, ?, ?)", id, k.name, now, now); }
  const src = (await run(env, "insert into sources (make_id, kind, ref, title, sub, state, at) values (?, 'words', '', ?, ?, 'ok', ?)", id, s.pic ? "Your photo and the map" : "What I found at night", s.pic ? "The photo itself stays private" : "Public pages and the free map", Date.now())).meta.last_row_id, F: Facts = { f: {}, items: k.items.map((x) => ({ ...x, from: src })), words: [], colours: [], missing: [] }; for (const [a, v] of [["name", k.name], ["does", k.does || ""], ["famous_for", k.famous], ["where", k.where], ["hours", k.hours], ["how_people_buy", k.buy]] as const) if (v) F.f[a] = { v, from: src };
  F.missing = ["does", "famous_for", "where", "hours", "how_people_buy"].filter((x) => !F.f[x]).concat(F.items.length ? [] : ["items"]); await run(env, "update makes set facts = ?, name = ?, want = ? where id = ?", JSON.stringify(F), k.name, want, id); const m = (await make(env, id))!, n = (await looks(env, m, by)).at(-1)!; await pick(env, m, n);
  const refs: Refs = JSON.parse((await version(env, id, n))!.files), c = JSON.parse(await text(env, refs["content.json"])), seen = (await text(env, refs["index.html"])).replace(/<(script|style)[\s\S]*?<\/\1>/g, " ").replace(/<[^>]+>/g, " ").replace(/&#?\w+;/g, " "), off = lastLook(c, seen, k); if (off) { await remove(env, (await make(env, id))!, { yes: true }); await setShop(env, s.id, { make_id: "" }); return { make: "", off }; }
  await setShop(env, s.id, { v: n }); return { make: id, off: "" };
}
async function drawOne(env: Env, j: Job, p: Part, t: Parameters<Kind["run"]>[3]) { const s = await shop(env, of(p)); if (!s || s.state !== "pick") return { notes: "Not needed any more." }; const g: Goal = JSON.parse(j.plan), r = await draftFor(env, s, `One of the ${called(g.what)} I found at night`, t.ask); if (r.off) throw new Enough(`I threw the draft away. ${r.off}`); return { notes: "Private, and only you can open it" }; }

/* What the app shows */
const KEYS: Record<string, string> = { hours: "When is it open?", where: "Where is it?", does: "What do they do?", famous_for: "What are they known for?", how_people_buy: "How do people order?" };
const light = (s: Shop) => ({ id: s.id, name: s.name, why: s.why, place: s.place, away: s.away, state: s.state, make: s.make_id && s.v ? s.make_id : "", v: s.v, pic: s.pic, faces: s.faces });
/** Everything about a night or a team, on top of the job itself. */
export async function nightView(env: Env, j: Job & Record<string, any>, now = Date.now()) {
  const s = await settings(env), g: Goal | null = j.kind === "shops" && j.plan ? JSON.parse(j.plan) : null, l = await partsOf(env, j.id), lanes: { who: string; n: number; ok: number; state: string; now: string }[] = []; for (const p of l) { if (!p.who || p.who === "Me") continue; const w = j.kind === "shops" ? p.who : "Reads your sites", x = lanes.find((y) => y.who === w) ?? (lanes.push({ who: w, n: 0, ok: 0, state: "wait", now: "" }), lanes.at(-1)!); x.n++; if (["done", "failed"].includes(p.state)) x.ok++; if (p.state === "going") { x.state = "go"; x.now = j.kind === "shops" ? p.does : p.who; } } for (const x of lanes) if (x.state !== "go") x.state = x.ok === x.n ? "done" : x.ok ? "go" : "wait"; if (g && g.draft && !lanes.some((x) => x.who === DRAWS)) lanes.push({ who: DRAWS, n: g.draft, ok: 0, state: "wait", now: "" });
  const c = g ? (await clashes(env, j.id)).filter((x) => KEYS[x.key]) : []; const shops = g ? (await all<Shop>(env, "select * from shops where job_id = ? order by case state when 'kept' then 0 when 'pick' then 0 else 1 end, id", j.id)).map(light) : [], held = (await all<{ thing: string; at: number; part_id: number }>(env, "select thing, at, part_id from claims where job_id = ?", j.id)).map((x) => ({ thing: x.thing.startsWith("draft:") ? `${shops.find((y) => y.id === +x.thing.slice(6))?.name ?? "A shop"}'s draft` : x.thing.startsWith("shop:") ? shops.find((y) => y.id === +x.thing.slice(5))?.name ?? "A shop" : x.thing === "map" ? "The map" : l.find((p) => p.id === x.part_id)?.who ?? "A site", at: x.at }));
  return { now, goal: g ? { what: called(g.what), place: g.place, km: g.km, draft: g.draft, many: MANY, maker: s.maker } : null, cap: j.cap_micro, day: Math.round(s.cap * 1e6), team: s.team, lanes, held, facts: g ? (await one<{ n: number }>(env, "select count(*) n from facts where job_id = ?", j.id))!.n : 0, shops, clash: c.map((x) => ({ ...x, ask: KEYS[x.key], name: shops.find((y) => `shop:${y.id}` === x.about)?.name ?? "" })), left: l.filter((p) => p.state === "stopped").length, night: nightFrom(now, s.tz), log: [...l].filter((p) => ["done", "failed", "going"].includes(p.state)).sort((a, b) => a.at - b.at).map((p) => ({ at: p.at, t: p.state === "going" ? (p.who === DRAWS ? `Drawing for ${p.does}` : p.who === READS ? `Reading about ${p.does}` : p.does) : j.kind !== "shops" ? p.who : p.who === READS ? p.does : p.who === DRAWS ? `Drew a page for ${p.does}` : p.notes, sub: p.state === "going" ? "" : j.kind !== "shops" || p.who === READS || p.who === DRAWS ? p.notes : "", going: p.state === "going" })) };
}
export async function shopView(env: Env, id: number) { const s = await shop(env, id); if (!s) return null; const it = s.pic ? await one<{ value: string }>(env, "select value from facts where about = ? and key = 'items' and source like 'Your photo%'", `shop:${id}`) : null; const f = await all(env, "select key, value, source, chosen from facts where job_id = ? and about = ? and key <> 'items' order by id", s.job_id, `shop:${id}`), m = s.make_id ? await make(env, s.make_id) : null; return { ...light(s), items: it ? JSON.parse(it.value).length : 0, maker: (await settings(env)).maker, job: s.job_id, lead: s.lead_id, link: s.link, social: s.social, map: s.osm[0] === "p" ? "" : `https://www.openstreetmap.org/${{ n: "node", w: "way", r: "relation" }[s.osm[0]] ?? "node"}/${s.osm.slice(1)}`, facts: f.map((x) => ({ k: x.key, v: x.value, from: x.source, on: x.chosen > 0 })), missing: m ? factsOf(m).missing : [], gone: !!m?.gone_at }; }
export async function shopPost(env: Env, id: number, what: string, b: any): Promise<object> {
  const s = await shop(env, id); if (!s) throw new Error("That shop is gone from my list.");
  if (what === "keep") { if (s.state === "ask") throw new Error("Tell me which shop it is first."); if (s.lead_id) return { lead: s.lead_id }; const lead = await setLead(env, "", { name: s.name, note: [s.why, s.place, s.make_id ? "Draft is in Websites." : ""].filter(Boolean).join(". ").replace(/\.\./g, ".") }); await setShop(env, id, { state: "kept", lead_id: lead }); return { lead }; }
  if (what === "forget") { await forget(env, s); return {}; }
  if (what === "bin") { await setShop(env, id, { state: "binned" }); await dropDraft(env, s); return {}; }
  if (what === "fact") { const f = await choose(env, s.job_id, +b.id); if (!f || f.about !== `shop:${id}`) throw new Error("That's gone."); const m = s.make_id ? await make(env, s.make_id) : null; if (m && !m.gone_at && m.version) { const k = ({ hours: "hours", where: "where", how_people_buy: "buy" } as Record<string, "hours" | "where" | "buy">)[f.key], F = factsOf(m); F.f[f.key] = { v: f.value, from: F.f[f.key]?.from ?? 0, ok: true }; await run(env, "update makes set facts = ? where id = ?", JSON.stringify(F), m.id); if (k) { const n = await refresh(env, m, m.version, { [k]: f.value }, `Changed the ${k === "where" ? "address" : k === "buy" ? "way to order" : "hours"}`); await keepIt(env, (await make(env, m.id))!, n); await setShop(env, id, { v: n }); } } return {}; }
  throw new Error("Nothing here.");
}
/** A draft the owner has worked on is theirs, so only an untouched one goes. */
async function dropDraft(env: Env, s: Shop) { const m = s.make_id ? await make(env, s.make_id) : null; if (m && !m.gone_at && !m.live && !m.site_id && m.version === s.v) await remove(env, m, { yes: true }); }
/** Everything about one shop in one go: photo, facts, draft and lead. */
export async function forget(env: Env, s: Shop) { const m = s.make_id ? await make(env, s.make_id) : null; if (m && !m.gone_at) { if (m.live || m.site_id) throw new Error("Its website is live. Take that down first."); await remove(env, m, { yes: true }); } if (s.pic && env.AGENT) await agent(env, `/file/${s.pic}`, { method: "DELETE" }); await run(env, "delete from facts where about = ?", `shop:${s.id}`); if (s.lead_id) await run(env, "delete from leads where id = ?", s.lead_id); await run(env, "delete from shops where id = ?", s.id); }
/** A shop nobody kept is forgotten after 30 days. */
export async function oldShops(env: Env, now: number) { for (const s of await all<Shop>(env, "select * from shops where at < ? and state <> 'kept' limit 60", now - 30 * DAY)) { await dropDraft(env, s); if (s.pic && env.AGENT) await agent(env, `/file/${s.pic}`, { method: "DELETE" }); await run(env, "delete from shops where id = ?", s.id); } await run(env, "delete from facts where (about like 'shop:%' and about not in (select 'shop:' || id from shops)) or job_id in (select id from jobs where done_at > 0 and done_at < ?)", now - 14 * DAY); await run(env, "delete from claims where at < ?", now - DAY); await run(env, "delete from meta where k like 'map:%'"); }
