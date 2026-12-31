/** People who asked to try the app. Anyone can add themselves, only the owner can see the list, and it is never given to the AI. */
import { all, DAY, one, run, short, type Env } from "./db";
import { own } from "./own";
import { record } from "./ingest";
import { send } from "./push";
const A_DAY = 100, MOST = 5000;
/** Says the same thing whether or not the address was there already, so nobody can use it to find out who joined. */
export async function join(env: Env, b: any, later: (p: Promise<unknown>) => void, now = Date.now()): Promise<string> {
  const name = short(b.name, 60), email = String(b.email ?? "").trim().toLowerCase(), site = short(b.site, 120); if (b.fax) return ""; if (!name) return "Add your name."; if (email.length > 120 || !/^[^\s@<>"',;]+@[^\s@<>"',;]+\.[a-z]{2,}$/.test(email)) return "That email doesn't look right.";
  const n = (await one<{ d: number; t: number }>(env, "select count(*) t, coalesce(sum(at > ?), 0) d from waitlist", now - DAY))!; if (n.d >= A_DAY || n.t >= MOST) return "The list is full for today. Try again tomorrow.";
  const r = await run(env, "insert or ignore into waitlist (name, email, site, at) values (?, ?, ?, ?)", name, email, site, now); if (!r.meta.changes) return "";
  const s = await own(env); if (s) later(record(env, s, { kind: "signup", n: 1, at: now, link: `${env.APP_URL}/waitlist`, title: "Joined the waitlist", body: "", who: name, contact: "", place: "" }, null, now, later)); else later(send(env, { title: "Someone joined the waitlist", body: name, url: "/waitlist", tag: "waitlist" })); return "";
}
export const waiting = (env: Env) => all(env, "select id, name, email, site, at, told_at from waitlist order by told_at > 0, at desc limit 1000");
