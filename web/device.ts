/** Face ID and notifications. */
import { api, Oops } from "./kit";
const b64 = (b: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""), un = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
export const ios = /iPhone|iPad/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
export const installed = matchMedia("(display-mode: standalone)").matches || (navigator as any).standalone === true;
export const canPasskey = "PublicKeyCredential" in window;
export const deviceName = /iPhone/.test(navigator.userAgent) ? "iPhone" : ios ? "iPad" : /Android/.test(navigator.userAgent) ? "Android phone" : /Mac/.test(navigator.userAgent) ? "Mac" : /Windows/.test(navigator.userAgent) ? "Windows laptop" : "Browser";
const calm = (e: any) => { if (e instanceof Oops) throw e; throw new Error(e?.name === "NotAllowedError" ? "Cancelled." : e?.name === "InvalidStateError" ? "This device is already set up." : "That didn't work on this device."); };
export async function addPasskey() {
  const { challenge } = await api("passkey"); try {
    const c = (await navigator.credentials.create({ publicKey: { challenge: un(challenge), rp: { name: "Fella", id: location.hostname }, user: { id: un("ZmVsbGEtb3duZXI"), name: "owner", displayName: "Owner" }, pubKeyCredParams: [{ type: "public-key", alg: -7 }], authenticatorSelection: { residentKey: "required", userVerification: "required" }, timeout: 60000 } })) as PublicKeyCredential, r = c.response as AuthenticatorAttestationResponse;
    await api("passkey", { id: c.id, key: b64(r.getPublicKey()!), alg: r.getPublicKeyAlgorithm(), clientData: b64(r.clientDataJSON) });
  } catch (e) { calm(e); }
}
export async function usePasskey() {
  const { challenge } = await api("passkey/options"); try {
    const c = (await navigator.credentials.get({ publicKey: { challenge: un(challenge), rpId: location.hostname, userVerification: "required", timeout: 60000 } })) as PublicKeyCredential, r = c.response as AuthenticatorAssertionResponse;
    await api("passkey/login", { id: c.id, clientData: b64(r.clientDataJSON), authData: b64(r.authenticatorData), signature: b64(r.signature) });
  } catch (e) { calm(e); }
}
export const canPush = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
export async function pushState(): Promise<"on" | "off" | "blocked" | "install" | "none"> { if (!canPush()) return ios && !installed ? "install" : "none"; if (Notification.permission === "denied") return "blocked"; const r = await navigator.serviceWorker.getRegistration(); return Notification.permission === "granted" && (await r?.pushManager.getSubscription()) ? "on" : "off"; }
export async function pushOn() {
  if ((await Notification.requestPermission()) !== "granted") throw new Error("Notifications are blocked. Allow them for Fella in your phone's settings.");
  const { key } = await api("push"), r = await navigator.serviceWorker.ready; let s = await r.pushManager.getSubscription(); if (s && s.options.applicationServerKey && b64(s.options.applicationServerKey) !== key) { await s.unsubscribe(); s = null; }
  s ??= await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: un(key) }); await api("push", { ...s.toJSON(), label: deviceName });
}
export async function pushOff() { const s = await (await navigator.serviceWorker.ready).pushManager.getSubscription(); if (s) { await api("push/remove", { endpoint: s.endpoint }); await s.unsubscribe(); } }
