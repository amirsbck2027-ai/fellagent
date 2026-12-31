/** What he knows how to do. Each file adds its own, so this one asks for nothing. */
import type { Kind } from "./jobs";
import type { Env } from "./db";
export const KINDS: Record<string, Kind> = {};
/** What to do with what comes back from Claude Code, by the first word of the hand-over's key. Nothing in it is taken on trust. */
export const TAKES: Record<string, (env: Env, ref: string, files: Record<string, string>, claims: any) => Promise<{ ok: boolean; why: string }>> = {};
