/** Deleting sites, website drafts, binned sites, messages, issues and jobs. */
import { readFileSync } from "node:fs";
import { expect, test, vi } from "vitest";
vi.mock("../worker/db", async (real) => { const m: any = await real(); return { ...m, prepare: async (env: any) => { await (env.made ??= m.build(env)); } }; });
import { world } from "./world";
import { computer } from "./computer";
import { cloud } from "./cloud";

test("purging an unpublished draft wipes it immediately, and requires a yes", async () => {
  const w = await world({ SITES_URL: "https://sites.test" } as any);
  const pc = computer(w.env);
  await w.signIn();
  await w.api("settings", { maker: true, hands: false });
  const { id } = await w.api("make", { text: "Mei's Bakery, open 9 to 5, kaya toast $2" });
  expect(w.row("select count(*) n from makes where id = ?", id).n).toBe(1);
  expect((await w.api(`make/${id}/purge`, {})).error).toMatch(/your yes/);
  expect(w.row("select count(*) n from makes where id = ?", id).n).toBe(1);

  const r = await w.api(`make/${id}/purge`, { yes: true });
  expect(r.ok).toBe(true);
  expect(w.row("select count(*) n from makes where id = ?", id).n).toBe(0);
  expect(w.row("select count(*) n from sources where make_id = ?", id).n).toBe(0);
  expect((pc.agent as any).ctx.storage.sql.exec("select count(*) n from bits").one().n).toBe(0);
});

test("purging a binned live site wipes its host and data immediately without waiting 30 days", async () => {
  const c = cloud();
  const w = await world({ CLOUDFLARE_SITES_TOKEN: "cf-sites-key", CLOUDFLARE_SITES_ACCOUNT: "acc1", SITES_URL: "https://sites.test" } as any);
  w.env.ASSETS = { fetch: async (r: Request) => new Response(new URL(r.url).pathname === "/fella.js" ? readFileSync("public/fella.js") : "font") };
  const pc = computer(w.env);
  await w.signIn();
  await w.api("settings", { maker: true, hands: false });
  w.net.set("https://api.cloudflare.com", c.answer);
  w.net.set("https://nine-layers.studio.workers.dev", (r) => c.serve("nine-layers", new URL(r.url).pathname));

  const id = "purge01";
  const facts = { f: { name: { v: "Nine Layers", from: 1, ok: true }, does: { v: "Handmade kueh", from: 1 } }, items: [{ name: "Kueh lapis", price: "$1.80", note: "", from: 1 }], words: [], colours: [], missing: [], itemsOk: true };
  w.db.prepare("insert into makes (id, name, state, facts, parts, at, created_at) values (?, 'Nine Layers', 'look', ?, ?, 1, 1)").run(id, JSON.stringify(facts), JSON.stringify(["menu"]));
  await w.api(`make/${id}/looks`, {});
  await w.api(`make/${id}/pick`, { n: 1 });
  await w.api(`make/${id}/host`, { host: "cloudflare" });
  await w.api(`make/${id}/approve`, { n: 1, yes: true });
  await w.api(`make/${id}/golive`, { n: 1, yes: true });
  await w.tick(Date.now());
  await w.api(`make/${id}/remove`, { yes: true });
  expect(w.row("select count(*) n from makes where id = ?", id).n).toBe(1);
  expect(Object.keys(c.scripts)).toEqual(["nine-layers"]);

  const r = await w.api(`make/${id}/purge`, { yes: true });
  expect(r.ok).toBe(true);
  expect(w.row("select count(*) n from makes where id = ?", id).n).toBe(0);
  expect(w.row("select count(*) n from sites").n).toBe(0);
  expect(Object.keys(c.scripts)).toEqual([]);
  expect((pc.agent as any).ctx.storage.sql.exec("select count(*) n from bits").one().n).toBe(0);
});

test("deleting a site cleans related records and unlinks makes and apps", async () => {
  const w = await world();
  await w.signIn();
  const { id } = await w.api("site", { name: "Test Cafe", url: "https://example.com" });
  w.db.prepare("insert into issues (site_id, kind, print, title, first_at, last_at) values (?, 'down', 'p1', 'Down', 1, 1)").run(id);
  const issue = w.row("select id from issues where site_id = ?", id).id;
  w.db.prepare("insert into calls (id, issue_id, say, next_at, at) values ('c1', ?, 'Down', 1, 1)").run(issue);
  w.db.prepare("insert into makes (id, name, site_id, at, created_at) values ('m1', 'Test Cafe', ?, 1, 1)").run(id);
  w.db.prepare("insert into apps (id, site_id, name, kind, rules, look, at) values ('a1', ?, 'Test Cafe', 'queue', '{}', '{}', 1)").run(id);
  w.db.prepare("insert into meta (k, v) values (?, '1')").run(`golive:${id}:1`);

  const r = await w.api(`site/${id}/delete`, {});
  expect(r.ok).toBe(true);
  expect(w.row("select count(*) n from sites where id = ?", id).n).toBe(0);
  expect(w.row("select count(*) n from calls where id = 'c1'").n).toBe(0);
  expect(w.row("select site_id from makes where id = 'm1'").site_id).toBe("");
  expect(w.row("select site_id from apps where id = 'a1'").site_id).toBe("");
  expect(w.row("select count(*) n from meta where k like ?", `golive:${id}:%`).n).toBe(0);
});

test("deleting a message, issue, and job removes them cleanly", async () => {
  const w = await world();
  await w.signIn();
  const { id: siteId } = await w.api("site", { name: "Shop", url: "https://example.com" });
  w.db.prepare("insert into issues (site_id, kind, print, title, first_at, last_at) values (?, 'error', 'e1', 'Boom', 1, 1)").run(siteId);
  const issueId = w.row("select id from issues where site_id = ?", siteId).id;
  w.db.prepare("insert into events (site_id, kind, level, title, body, at, issue_id) values (?, 'message', 'normal', 'Hi', 'Hello', 1, ?)").run(siteId, issueId);
  const eventId = w.row("select id from events where site_id = ?", siteId).id;

  expect((await w.api(`issue/${issueId}/delete`, {})).ok).toBe(true);
  expect(w.row("select count(*) n from issues where id = ?", issueId).n).toBe(0);
  expect(w.row("select issue_id from events where id = ?", eventId).issue_id).toBeNull();

  expect((await w.api(`event/${eventId}/delete`, {})).ok).toBe(true);
  expect(w.row("select count(*) n from events where id = ?", eventId).n).toBe(0);

  w.db.prepare("insert into jobs (kind, say, state, at, done_at) values ('shops', 'Find cafes', 'done', 1, 2)").run();
  const jobId = w.row("select id from jobs").id;
  w.db.prepare("insert into parts (job_id, does, at) values (?, 'search', 1)").run(jobId);
  w.db.prepare("insert into shops (job_id, osm, name, lead_id, at) values (?, 'n1', 'Unkept Cafe', '', 1), (?, 'n2', 'Kept Cafe', 'lead1', 1)").run(jobId, jobId);

  expect((await w.api(`jobs/${jobId}/delete`, {})).ok).toBe(true);
  expect(w.row("select count(*) n from jobs where id = ?", jobId).n).toBe(0);
  expect(w.row("select count(*) n from parts where job_id = ?", jobId).n).toBe(0);
  expect(w.row("select count(*) n from shops where name = 'Unkept Cafe'").n).toBe(0);
  expect(w.row("select job_id from shops where name = 'Kept Cafe'").job_id).toBe(0);
});
