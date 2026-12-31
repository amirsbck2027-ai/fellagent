/** Every night, one marked test through each site's contact form, to be sure messages still arrive. Sites that hold personal details are always left out. */
import { all, local, one, run, settings, token, type Env, type Site } from "./db";
import { raise, settle } from "./ingest";
import { queue } from "./looks";
import { notify } from "./notify";
const nap = (ms: number) => new Promise((r) => setTimeout(r, ms));
export const MARK = /FELLA-TEST-[A-Z0-9]{8}/;
/** Lines up tonight's tests. Nothing runs unless the owner switched it on. */
export async function plan(env: Env, now: number, force = false) {
  const s = await settings(env); if (!s.forms || !env.AGENT) return; const day = local(now, s.tz).day;
  for (const x of await all(env, `select s.id from sites s left join forms f on f.site_id = s.id where s.off = 0 and s.private = 0 and s.heard_at > 0 and s.state <> 'down' and (f.day is null or f.day <> ? or ?) limit 20`, day, force ? 1 : 0)) {
    await run(env, "insert into forms (site_id, code, day) values (?1, ?2, ?3) on conflict (site_id) do update set code = ?2, day = ?3", x.id, `FELLA-TEST-${token(12).toUpperCase().replace(/[^A-Z0-9]/g, "X").slice(0, 8)}`, day); await queue(env, x.id, "form", 0, now);
  }
}
/** True when a message is only Fella's own test coming back, so it never reaches the inbox. */
export async function arrived(env: Env, site: string, text: string, now: number): Promise<boolean> {
  const code = MARK.exec(text)?.[0]; if (!code) return false; await run(env, "update forms set state = 'heard', ms = ? - at where site_id = ? and code = ? and state = 'sent'", now, site, code); return !!(await one(env, "select 1 from forms where site_id = ? and code = ?", site, code));
}
export const began = (env: Env, site: string, now = Date.now()) => run(env, "update forms set state = 'sent', at = ?, ms = 0, why = '' where site_id = ?", now, site);
export async function formDone(env: Env, site: Site, how: "sent" | "none" | "hard" | number, wait = 9000) {
  const end = Date.now() + wait; let heard = false; while (how !== "none" && how !== "hard" && !(heard = (await one(env, "select state from forms where site_id = ?", site.id))?.state === "heard") && Date.now() < end) await nap(700);
  const bad = typeof how === "number" ? `The site answered with error ${how}.` : how === "sent" && !heard ? "I filled it in and pressed send, but the message never arrived." : "", state = how === "none" ? "none" : how === "hard" ? "hard" : bad ? "bad" : "ok"; await run(env, "update forms set state = ?, why = ? where site_id = ?", state, bad, site.id);
  if (!bad) { if (state === "ok") await settle(env, site.id, "form"); return; } const now = Date.now(), i = await raise(env, site, { kind: "form", print: "form", title: `The contact form on ${site.name} doesn't work`, detail: bad }, now);
  if (i.fresh) await notify(env, { site, kind: "formtest", level: "important", title: `${site.name}: contact form broken`, body: bad, url: "/forms" }, now);
}
export async function formList(env: Env) {
  const s = await settings(env), l = await all(env, "select s.id, s.name, s.pic, s.private, s.heard_at, f.state, f.why, f.at, f.ms from sites s left join forms f on f.site_id = s.id order by s.name");
  return { on: s.forms, forms: l.map((x) => ({ id: x.id, name: x.name, pic: x.pic, why: x.why, at: x.at, s: Math.max(1, Math.round((x.ms ?? 0) / 1000)), state: x.private ? "off" : !x.heard_at ? "none" : x.state === "sent" || x.state === "heard" ? "now" : x.state || "new" })) };
}
