/** Sites that hold personal details stay out of everything Fella does by himself: no learning, fixing, ideas, helpers, pictures of inside pages, Telegram or builds. */
import { one, type Env, type Site } from "../db";
export const closed = (s: { private: number | boolean }) => !!s.private;
/** The site, or null when it is gone or closed to this kind of work. */
export async function openSite(env: Env, id: string): Promise<Site | null> { const s = await one<Site>(env, "select * from sites where id = ? and off = 0", id); return s && !closed(s) ? s : null; }
/** For a query over sites, so that a closed one can't be picked by accident. */
export const OPEN = "private = 0 and off = 0";
