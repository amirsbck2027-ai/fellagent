/**
 * Fella's own Telegram account. Bots can't place calls, so this signs in as a normal account the owner made for him and rings the owner's own number.
 * It rings one person only, a few times a day at most. To see if the owner rang, it looks for call entries in its chat with them. It reads no messages, there or anywhere else.
 */
import { BaseTelegramClient } from "@mtcute/core/client.js";
import { MemoryStorage, type tl } from "@mtcute/core";
import { checkPassword, importContacts, resendCode, sendCode, signIn, signInQr } from "@mtcute/core/methods.js";
import { WebCryptoProvider, WebSocketTransport } from "@mtcute/web";
import { intl, sha } from "./db";

/** What is kept, locked, between one use and the next. */
export type Account = { id: number; hash: string; phone: string; session: string; code?: string; to?: { n: string; id: number; key: string } };
export type Rang = "picked" | "declined" | "missed" | "offline";
/** `make` lets a test stand in for Telegram. */
export type Where = { wasm: WebAssembly.Module; test?: boolean; make?: (a: Pick<Account, "id" | "hash" | "session">) => any };
const nap = (ms: number) => new Promise((r) => setTimeout(r, ms));

const WHY: [RegExp, string][] = [
  [/API_ID_INVALID|API_ID_PUBLISHED/, "Telegram didn't accept the API ID and hash. Copy both again from my.telegram.org."], [/PHONE_NUMBER_(INVALID|UNOCCUPIED)/, "Telegram has no account for that number."], [/PHONE_NUMBER_BANNED|USER_DEACTIVATED/, "Telegram has blocked that account."],
  [/PHONE_CODE_(INVALID|EMPTY)/, "That code isn't right. Check the newest message from Telegram."], [/PHONE_CODE_EXPIRED/, "That code has run out. Ask for a new one."], [/PASSWORD_HASH_INVALID|SRP/, "That password isn't right."], [/FLOOD|SLOWMODE/, "Telegram wants me to wait a while before trying again. Leave it for a few hours."],
  [/USER_PRIVACY_RESTRICTED/, "Your Telegram settings block calls from this account. In Telegram: Settings, Privacy and Security, Calls, then allow it or save its number as a contact."], [/USER_IS_BLOCKED/, "You've blocked this account on Telegram."], [/PARTICIPANT_VERSION_OUTDATED/, "Update Telegram on your phone, then try again."], [/AUTH_KEY|SESSION_(REVOKED|EXPIRED)|UNAUTHORIZED/, "I've been signed out of Telegram. Connect the account again."],
];
export const plainly = (e: unknown) => { const t = `${(e as any)?.text ?? ""} ${(e as Error)?.message ?? e}`; return WHY.find(([r]) => r.test(t))?.[1] ?? (e instanceof Say ? e.message : "Telegram didn't answer the way I expected. Try again in a minute."); };
export class Say extends Error {}
/** Telegram no longer knows this sign-in, so trying again won't help. */
export const lost = (e: unknown) => /AUTH_KEY|SESSION_(REVOKED|EXPIRED)|USER_DEACTIVATED|PHONE_NUMBER_BANNED/.test(`${(e as any)?.text ?? ""} ${(e as Error)?.message ?? ""}`);

/** Opens the line, does one thing, and hangs up whatever happens. */
async function using<T>(a: Pick<Account, "id" | "hash" | "session">, w: Where, f: (c: BaseTelegramClient) => Promise<T>, ms = 40000): Promise<{ v: T; session: string }> {
  const c: BaseTelegramClient = w.make ? w.make(a) : new BaseTelegramClient({
    apiId: a.id, apiHash: a.hash, storage: new MemoryStorage(), testMode: !!w.test, logLevel: 0, updates: false, crypto: new WebCryptoProvider({ wasmInput: w.wasm as any }), transport: new WebSocketTransport(),
    platform: { getDeviceModel: () => "Fella", getDefaultLogLevel: () => 0, log: () => {}, beforeExit: () => () => {}, onNetworkChanged: () => () => {}, isOnline: () => true } as any, initConnectionOptions: { deviceModel: "Fella", appVersion: "3", systemVersion: "1", systemLangCode: "en", langCode: "en" },
  });
  let t: any; try { if (a.session) await c.importSession(a.session, true); const v = await Promise.race([f(c), new Promise<never>((_, no) => { t = setTimeout(() => no(new Say("Telegram took too long to answer. Try again in a minute.")), ms); })]); return { v, session: await c.exportSession() }; }
  finally { clearTimeout(t); await Promise.race([c.destroy(), nap(3000)]).catch(() => {}); }
}

/** Where Telegram put the code, and where it would put the next one. For an app like this it is nearly always inside Telegram, not an SMS. */
export type Sent = { via: string; next: string };
const sent = (v: any): Sent => ({ via: String(v.type ?? "app"), next: String(v.nextType ?? "none") });
/** Step one: Telegram sends a code to the account's own Telegram app. */
export async function begin(id: number, hash: string, phone: string, w: Where): Promise<{ account: Account; sent?: Sent }> {
  const { v, session } = await using({ id, hash, session: "" }, w, (c) => sendCode(c as any, { phone })); return "phoneCodeHash" in v ? { account: { id, hash, phone, session, code: v.phoneCodeHash }, sent: sent(v) } : { account: { id, hash, phone, session } };
}
/** Asks for the same code another way, when Telegram offers one. */
export async function again(a: Account, w: Where): Promise<{ account: Account; sent: Sent }> { const { v, session } = await using(a, w, (c) => resendCode(c as any, { phone: a.phone, phoneCodeHash: a.code! })); return { account: { ...a, session, code: v.phoneCodeHash }, sent: sent(v) }; }
/** Signing in without a code: a phone that already has the account scans a picture, like Telegram on a computer. `code` is called again whenever the picture changes. */
export async function scan(id: number, hash: string, w: Where, code: (url: string) => void, stop: AbortSignal): Promise<{ account: Account; needs?: "password" }> {
  let needs: "password" | undefined, phone = ""; const { session } = await using({ id, hash, session: "" }, w, async (c) => { try { const u = await signInQr(c as any, { onUrlUpdated: code, abortSignal: stop }); phone = u.phoneNumber ? `+${u.phoneNumber}` : ""; } catch (e) { if (!/SESSION_PASSWORD_NEEDED/.test(String((e as any).text ?? e))) throw e; needs = "password"; } }, 600000);
  return { account: { id, hash, phone, session }, needs };
}
/** Step two: the code, and the account's extra password if it has one. */
export async function finish(a: Account, code: string, password: string, w: Where): Promise<{ account: Account; needs?: "password" }> {
  let needs: "password" | undefined, phone = a.phone; const { session } = await using(a, w, async (c) => { try { if (!password) { await signIn(c as any, { phone: a.phone, phoneCodeHash: a.code!, phoneCode: code }); return; } } catch (e) { if (!/SESSION_PASSWORD_NEEDED/.test(String((e as any).text ?? e))) throw e; needs = "password"; return; } const u = await checkPassword(c as any, password); if (u?.phoneNumber) phone = `+${u.phoneNumber}`; });
  return needs ? { account: { ...a, session }, needs } : { account: { ...a, session, phone, code: undefined } };
}
/** Finds the owner on Telegram once, by their number, and remembers them. */
async function find(c: BaseTelegramClient, a: Account, to: string): Promise<{ n: string; id: number; key: string }> {
  if (a.to?.n === to) return a.to; const r = await importContacts(c as any, [{ phone: `+${to}`, firstName: "Fella's", lastName: "owner" }]), u = r.users.find((x): x is tl.RawUser => x._ === "user"); if (!u) throw new Say("I can't find your number on Telegram. Check it's right, and that you have Telegram on it.");
  return { n: to, id: u.id, key: u.accessHash!.toString() };
}
/** Rings the owner for up to half a minute, then hangs up. The ring is the message: nothing is said on the line. */
export async function ringOn(a: Account, to: string, text: string, w: Where, secs = 32): Promise<{ how: Rang; account: Account }> {
  let who = a.to; const { v, session } = await using(a, w, async (c) => {
    who = await find(c, a, intl(to)); const Long = (await import("long")).default, user = { userId: who.id, accessHash: Long.fromString(who.key) };
    let how = "" as Rang | "", rings = false, call: { id: any; accessHash: any } | null = null; const see = (x: any) => { if (call && String(x.id) !== String(call.id)) return; if (x._ === "phoneCallWaiting" && x.receiveDate) rings = true; else if (x._ === "phoneCallAccepted" || x._ === "phoneCall") how = "picked"; else if (x._ === "phoneCallDiscarded") how = how || (x.reason?._ === "phoneCallDiscardReasonBusy" || x.reason?._ === "phoneCallDiscardReasonHangup" ? "declined" : rings ? "missed" : "offline"); };
    const early: any[] = []; c.onServerUpdate.add((u: any) => { for (const x of u.updates ?? (u.update ? [u.update] : [])) if (x._ === "updatePhoneCall") { if (call) see(x.phoneCall); else early.push(x.phoneCall); } });
    const r = await c.call({ _: "phone.requestCall", userId: { _: "inputUser", ...user }, randomId: crypto.getRandomValues(new Int32Array(1))[0], gAHash: await sha(crypto.getRandomValues(new Uint8Array(256))), protocol: { _: "phoneCallProtocol", udpP2p: true, udpReflector: true, minLayer: 65, maxLayer: 92, libraryVersions: ["13.0.0", "12.0.0", "11.0.0", "10.0.0", "9.0.0", "8.0.0", "7.0.0", "5.0.0", "3.0.0", "2.7.7", "2.4.4"] } });
    call = r.phoneCall as any; see(r.phoneCall); early.forEach(see); if (text) await c.call({ _: "messages.sendMessage", peer: { _: "inputPeerUser", ...user }, message: text, randomId: Long.fromBits(crypto.getRandomValues(new Int32Array(1))[0], crypto.getRandomValues(new Int32Array(1))[0]) }).catch(() => {});
    const end = Date.now() + secs * 1000; while (!how && Date.now() < end) await nap(250);
    if ((how as string) !== "declined") await c.call({ _: "phone.discardCall", peer: { _: "inputPhoneCall", id: call!.id, accessHash: call!.accessHash }, duration: 0, reason: { _: (how as string) === "picked" ? "phoneCallDiscardReasonHangup" : "phoneCallDiscardReasonMissed" }, connectionId: Long.ZERO }).catch(() => {});
    return (how || (rings ? "missed" : "offline")) as Rang;
  }, (secs + 40) * 1000); return { how: v, account: { ...a, session, to: who } };
}
/** Calls leave an entry in the chat with the owner. Telegram's own call search leaves them out, so the newest entries of that one chat are fetched and everything but calls is dropped here. */
async function callsWith(c: BaseTelegramClient, who: { id: number; key: string }, Long: any, seen?: (l: any[]) => void): Promise<any[]> {
  const r: any = await c.call({ _: "messages.getHistory", peer: { _: "inputPeerUser", userId: who.id, accessHash: Long.fromString(who.key) }, offsetId: 0, offsetDate: 0, addOffset: 0, limit: 12, maxId: 0, minId: 0, hash: Long.ZERO }); seen?.(r.messages ?? []); return (r.messages ?? []).filter((m: any) => m._ === "messageService" && m.action?._ === "messageActionPhoneCall");
}
/** Did the owner ring this account? `since` is where the last look ended. The entries are only asked for when something new happened on the account. */
export async function rangMe(a: Account, to: string, since: { pts: number; id: number } | null, text: string, w: Where): Promise<{ rang: boolean; since: { pts: number; id: number }; account: Account }> {
  let who = a.to; const { v } = await using(a, w, async (c) => {
    const pts = Number((await c.call({ _: "updates.getState" })).pts); if (since && since.pts === pts) return { rang: false, since }; who = await find(c, a, intl(to)); const Long = (await import("long")).default;
    const l = await callsWith(c, who!, Long), id = Math.max(since?.id ?? 0, ...l.map((m) => m.id));
    const rang = !!since && l.some((m) => m.id > since.id && !m.out && m.date > Date.now() / 1000 - 900);
    if (rang) await c.call({ _: "messages.sendMessage", peer: { _: "inputPeerUser", userId: who.id, accessHash: Long.fromString(who.key) }, message: text, randomId: Long.fromBits(crypto.getRandomValues(new Int32Array(1))[0], crypto.getRandomValues(new Int32Array(1))[0]) }); return { rang, since: { pts, id } };
  }, 25000); return { ...v, account: { ...a, to: who } };
}
/** For the check after an update: how many calls with the owner show up, as plain counts. */
export const countCalls = async (a: Account, w: Where): Promise<string> => (await using(a, w, async (c) => { if (!a.to) return "owner not found yet"; let own = 0, any = 0; const l = await callsWith(c, a.to, (await import("long")).default, (x) => { any = x.length; own = x.filter((m) => m.out && /\/talk/.test(m.message ?? "")).length; }); return `${l.length} calls with the owner, ${l.filter((m) => !m.out).length} from them, ${any} entries, ${own} links I sent, last ended: ${l[0]?.action.reason?._ ?? "nothing"}; may call: ${await mayCall(c, a.to)}`; }, 25000)).v;
/** Whether the owner's own privacy settings let this account ring them. Asking doesn't ring. */
async function mayCall(c: BaseTelegramClient, who: { id: number; key: string }): Promise<string> { const Long = (await import("long")).default; try { const f: any = await c.call({ _: "users.getFullUser", id: { _: "inputUser", userId: who.id, accessHash: Long.fromString(who.key) } }), u = f.fullUser, x = f.users?.find((y: any) => y.id === who.id); return `${u.phoneCallsAvailable ? "available" : "not available"}, ${u.phoneCallsPrivate ? "private" : "open"}, ${x?.mutualContact ? "both contacts" : x?.contact ? "contact one way" : "not a contact"}, ${x?.self ? "same account" : "other account"}`; } catch (e) { return String((e as any).text ?? e).slice(0, 80); } }
/** Signs this account out everywhere Fella used it. */
export const leave = (a: Account, w: Where) => using(a, w, (c) => c.call({ _: "auth.logOut" }), 15000).catch(() => {});
/** Checks that Telegram can be reached from here at all. Needs no account. */
export const reach = (w: Where) => using({ id: 1, hash: "x", session: "" }, w, (c) => c.mt.connect().then(() => c.mt.storage.dcs.fetch()), 20000).then(() => true);
