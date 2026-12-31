/** The first minute of a new version: he tries his own sign-in, one yes card and one short answer. GitHub waits for how it went, and puts the version before back if it went badly. */
import { getMeta, one, run, setMeta, short, type Env } from "../db";
import { answerable } from "../ai";
import { signedIn, signOut, start } from "./auth";
import { needYes } from "./cards";
type Tried = { v: string; ok: boolean | null; n: number; say: string; /** The answer from the AI. A no here is worth knowing, but it's no reason to go back: it may be out of credit or busy. */ ai: "yes" | "no" | "skip"; at: number };
export const tried = async (env: Env): Promise<Tried | null> => { try { return JSON.parse((await getMeta(env, "tried")) || "null"); } catch { return null; } };
export async function trial(env: Env, open: (r: Request) => Promise<Response>, now = Date.now()): Promise<Tried | null> {
  const v = env.VERSION?.id; if (!v || !env.APP_URL) return null; const had = await tried(env); if (had?.v === v && had.ok !== null) return had; const n = had?.v === v ? had.n + 1 : 1, put = async (x: Omit<Tried, "v" | "n" | "at">) => { const t = { v, n, at: now, ...x }; await setMeta(env, "tried", JSON.stringify(t)); return t; };
  const site = new URL(env.APP_URL).origin, ask = (p: string, cookie = "", body?: object) => open(new Request(`${site}/api/${p}`, body ? { method: "POST", headers: { cookie, origin: site, "content-type": "application/json" }, body: JSON.stringify(body) } : { headers: { cookie } })); let cookie = "", card = 0, bad = "";
  try {
    if ((await ask("home")).status !== 401) throw new Error("It opened without signing in"); if ((await ask("login", "", { key: "not the key" })).status === 200) throw new Error("A wrong key signed in");
    cookie = (await start(new Request(site), env)).headers.get("set-cookie")!.split(";")[0]; if (!(await (await ask("me", cookie)).json() as any).in || (await ask("home", cookie)).status !== 200) throw new Error("Signing in didn't work");
    card = await needYes(env, { type: "mute", target: "-", say: "Trying a yes card" }, now); if ((await ask(`action/${card}`, "", { yes: false })).status !== 401) throw new Error("A card could be answered without signing in"); await ask(`action/${card}`, cookie, { yes: false }); if ((await one(env, "select state from actions where id = ?", card))?.state !== "no") throw new Error("A yes card didn't work");
  } catch (e) { bad = short((e as Error).message, 120); }
  if (cookie) { const h = await signedIn(new Request(site, { headers: { cookie } }), env).catch(() => null); if (h) await signOut(env, h); } if (card) await run(env, "delete from actions where id = ? and target = '-'", card);
  // One bad try can be a hiccup. Two in a row is an answer.
  if (bad) return put({ ok: n >= 2 ? false : null, say: bad, ai: "skip" }); return put({ ok: true, say: "", ai: await answerable(env) });
}
/** For GitHub. Only which version is talking and how its trial went. */
export async function triedView(env: Env): Promise<Response> { const t = await tried(env).catch(() => null), v = env.VERSION?.id ?? ""; return Response.json({ v, ok: t && t.v === v ? t.ok : null }, { headers: { "cache-control": "no-store" } }); }
