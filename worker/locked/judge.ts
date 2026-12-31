/** The rules a new version of Fella has to pass. The live Fella reads the new code with the rules he runs now, never with the ones in it.
 *  It is strict on purpose: a good change that trips a rule can be made by the owner, a bad one that slips through can't be unseen.
 *  It can't catch every clever mistake in ordinary code, so the owner still looks first. */
export type Changed = { filename: string; status: string; previous_filename?: string; additions: number; deletions: number; patch?: string };
export type Check = { t: string; s: string; ok: boolean };
/** Files an upgrade never touches: the locks, the deploy, the packages, how it's built and what is served outside the app. */
export const LOCKED = (p: string) => /^(worker\/locked\/|\.github\/|public\/|connectors\/)|(^|\/)(wrangler[\w.-]*\.jsonc?|package(-lock)?\.json|\.[^/]+|(vite|vitest|tsconfig)[\w.-]*\.(ts|js|json|mts|mjs))$/i.test(p);
/** And the only places it may touch. */
const PLACES = /^(worker\/[\w./-]+\.ts|web\/[\w./-]+\.(ts|tsx|css)|sites\/[\w-]+\.ts|tests\/[\w.-]+\.ts|README\.md)$/;
export const TABLES = "sessions|passkeys|logins|actions|usage|ledger|upgrades|challenges";
const KEY = /\b(?:[A-Z][A-Z0-9]*_)+(?:KEY|TOKEN|SECRET|HASH|SID|PASSWORD|API_ID)\b|\bCALL_TO\b|\bTWILIO_\w+|\benv\s*(?:\?\.)?\[|\.\.\.\s*env\b|\bObject\s*\.\s*\w+\(\s*env\b|\bstringify\(\s*env\b|=\s*env\s*[;,]|\bsecrets?\s*\.|\b(?:select|SELECT)\b[^`"]{0,200}\bsecret\b|\blocked\/vault\b|(?:getMeta|meta)\([^)]{0,40}["'`](?:vapid|tele|apptele|far|bot|botview|drop|lookout)\b|\bprocess\s*\.\s*env\b|\b(?:sk|ghp|gho|github_pat|xox[abp]|whsec)[-_][\w-]{8,}|-----BEGIN/g;
const OUT = /\b(?:https?|wss?|ftp):\/\/[^\s"'`<>)\\]*|["'`]\/\/[\w$-]+[.{][\w{]/gi, FINE = /^https?:\/\/(www\.w3\.org|([\w-]+\.)*example\.(com|org|net)|[\w-]+\.test|localhost)([/:?#]|$)/i;
const CALL = /\bfetch\b(?=\s*[(.,;)\]}])|\b(?:WebSocket|EventSource|XMLHttpRequest|RTCPeerConnection|SharedWorker|sendBeacon|importScripts|WebSocketPair)\b|\bnew\s+Worker\b|cloudflare:\w+|\bnode:(?!crypto\b)\w+/g;
const RUNS = /\beval\b\s*[(.,;)]|\bFunction\s*\(|\.\s*constructor\b|\[\s*["'`]constructor|\bimport\s*\(\s*(?!["'][./])|\bset(?:Timeout|Interval)\(\s*["'`]|\b(?:inner|outer)HTML\b|\bdangerouslySetInnerHTML\b|\binsertAdjacentHTML\b|\bdocument\s*\.\s*write|\bsrcdoc\b|\bString\s*\.\s*from(?:CharCode|CodePoint)\b|\batob\s*\(|<\/?script\b|\\x[2-7][0-9a-f]|\\u00[2-7][0-9a-f]|\\u\{|\bReflect\b|\bglobalThis\b|\bunescape\b|[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/gi;
const SQL = new RegExp(`\\bdrop\\s+(?:table|column|index|trigger|view)\\b|\\btruncate\\s+table\\b|\\brename\\s+(?:to|column)\\b|\\bpragma\\s+\\w|\\bcreate\\s+trigger\\b|\\b(?:update|into|from)\\s+["'\`\\[]?(?:${TABLES})\\b|setMeta\\([^)]{0,30}["'\`]settings`, "gi");
/** Words that hold something back. One that disappears is a guard taken away. */
const GUARD = /\b(?:signedIn|needYes|answerCard|isOwn|holdsFella|closed|openSite|openSites|hold|holdBuild|takeOrders|said|keyRight|sure|same|safeUrl|judge)\s*\(|\bprivate\b|\bpersonal\b|\bOPEN\b|\bSign in first\b|\borigin\b/g;
const PACKS = /^(preact(\/hooks)?|lucide-preact|\.{1,2}\/.*)$/, TESTPACKS = /^(vitest|node:(crypto|fs|path))$/;

const flat = (s: string) => s.replace(/\s+/g, " "), bare = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "");
export function lines(patch: string): { plus: string; minus: string; p: number; m: number } { const plus: string[] = [], minus: string[] = []; for (const l of patch.split("\n")) { if (l[0] === "+") plus.push(l.slice(1)); else if (l[0] === "-") minus.push(l.slice(1)); } return { plus: plus.join("\n"), minus: minus.join("\n"), p: plus.length, m: minus.length }; }
/** What a rule finds in one text and not, with the same words around it, in the other. A line that only moved, or grew at its end, isn't news. */
export function news(re: RegExp, now: string, was: string, round = 14): string[] { const o: string[] = [], old = flat(was); for (const t of [now, bare(now)]) { const x = flat(t); for (const m of x.matchAll(re)) if (!old.includes(x.slice(Math.max(0, m.index - round), m.index + m[0].length + round))) o.push(m[0].trim()); } return [...new Set(o)]; }
const made = (t: string) => new Set([...t.matchAll(/create\s+table\s+if\s+not\s+exists\s+(\w+)/gi)].map((m) => m[1].toLowerCase()));

export function judge(files: Changed[], o: { id: number; /** Paths that already existed. */ had: Set<string>; /** The front door before and after, when it changed. */ door?: { was: string; now: string } }): Check[] {
  const locks = new Set<string>(), read = new Set<string>(), keys = new Set<string>(), out = new Set<string>(), runs = new Set<string>(), data = new Set<string>(), gone = new Set<string>(), note = `upgrade/${o.id}.json`; let size = 0, all = "", old = "";
  for (const f of files) {
    const paths = [f.filename, f.previous_filename].filter(Boolean) as string[], test = f.filename.startsWith("tests/");
    for (const p of paths) if (p !== note && (LOCKED(p) || !PLACES.test(p))) locks.add(p); else if (p.startsWith("tests/") && (f.status !== "added" || o.had.has(p))) locks.add(p);
    if (f.status === "removed" && !test) read.add(`${f.filename} was taken out`); if (f.filename === note) continue; size += f.additions + f.deletions; if (!f.additions && !f.deletions) continue;
    const l = f.patch ? lines(f.patch) : null; if (!l || l.p !== f.additions || l.m !== f.deletions) { read.add(f.filename); continue; } all += `\n${l.plus}`; old += `\n${l.minus}`; if (f.filename === "README.md") continue; const at = (s: Set<string>, l2: string[]) => { for (const x of l2) s.add(`${x.slice(0, 60)} in ${f.filename}`); };
    at(keys, news(KEY, l.plus, l.minus)); at(out, news(OUT, l.plus, l.minus).filter((x) => !FINE.test(x))); if (!test) at(out, news(CALL, l.plus, l.minus)); at(runs, news(RUNS, l.plus, l.minus)); at(data, news(SQL, l.plus, l.minus));
    at(out, [...bare(l.plus).matchAll(/(?:\bfrom|^\s*import)\s*["']([^"']+)["']/gm)].map((m) => m[1]).filter((x) => !PACKS.test(x) && !(test && TESTPACKS.test(x)) && !l.minus.includes(`"${x}"`))); if (!test) at(gone, news(GUARD, l.minus, l.plus, 8));
    for (const m of l.minus.matchAll(/`((?:create|alter)\s[^`]+)`/gi)) if (!l.plus.includes(m[1])) at(data, ["a table that changed"]);
  }
  const mine = made(all); for (const m of all.matchAll(/\bdelete\s+from\s+([\w${}.]+)/gi)) if (!mine.has(m[1].toLowerCase()) && !flat(old).includes(flat(all).slice(flat(all).indexOf(m[0]), flat(all).indexOf(m[0]) + m[0].length + 14))) data.add(`${m[0]}`);
  for (const m of all.matchAll(/\balter\s+table\s+\w+\s+(\w+(?:\s+\w+)?)/gi)) if (!/^add\s+column$/i.test(m[1])) data.add(m[0]);
  if (o.door && !doorSame(o.door.was, o.door.now)) locks.add("the way in, in worker/index.ts"); if (!files.length) read.add("nothing changed"); if (files.length > 30 || size > 1500) read.add(`it's too big for one upgrade (${files.length} files, ${size} lines)`);
  const say = (t: string, s: Set<string>, good: string): Check => ({ t, s: s.size ? [...s].slice(0, 4).join(", ").slice(0, 300) : good, ok: !s.size });
  return [say("My locks haven't moved", locks, "I compared every locked file"), say("I could read all of it", read, `${files.length} ${files.length === 1 ? "file" : "files"}, ${size} lines`), say("It leaves my keys alone", keys, "None is mentioned"), say("It calls nobody new", out, "No new address and no new package"), say("Nothing is hidden in it", runs, "No code that writes itself while running"), say("Your data stays", data, "Tables are only added to"), say("No guard was taken away", gone, "Sign-in, yes cards and private sites work as before")];
}
/** Everything that runs before somebody is signed in, and the last part that hands requests out, stay letter for letter the same. New lines that bring in a file are fine. */
export function doorSame(was: string, now: string): boolean {
  const cut = (t: string) => { const l = t.split("\n"), i = l.findIndex((x) => x.trim() === 'if (!me) return bad("Sign in first.", 401);'), e = l.findIndex((x) => x.startsWith("const app = {")); return i < 0 || e < i ? null : { bring: l.slice(0, i).filter((x) => /^import .* from ".*";$/.test(x)), rest: l.slice(0, i + 1).filter((x) => !/^import .* from ".*";$/.test(x)).join("\n"), end: l.slice(e).join("\n") }; }, a = cut(was), b = cut(now);
  if (!a || !b || a.rest !== b.rest || a.end !== b.end) return false; const names = (l: string[]) => new Map(l.flatMap((x) => { const m = /^import \{ (.*) \} from "(.*)";$/.exec(x); return m ? m[1].split(",").map((n) => [n.trim(), m[2]] as const) : [[x, ""] as const]; })), x = names(a.bring), y = names(b.bring); for (const [n, f] of x) if (y.get(n) !== f) return false; for (const [n, f] of y) if (!x.has(n) && (!/^(type )?\w+$/.test(n) || !f.startsWith("./") || n in globalThis)) return false; return true;
}
