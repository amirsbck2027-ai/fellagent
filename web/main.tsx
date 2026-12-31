import { render } from "preact";
import { useEffect, useState } from "preact/hooks";
import { House, Inbox as InboxI, KeyRound, PanelsTopLeft, ScanFace, Users } from "lucide-preact";
import "./look.css";
import "./new.css";
import { api, Asker, Btn, forget, go, link, Page, Toasts, toast, useLoad, usePath, Wait } from "./kit";
import { canPasskey, installed, ios, pushOn, pushState, usePasskey } from "./device";
import { Face, hour, Sky } from "./sky";
import { Home } from "./home";
import { Inbox, IssuePage, Log, MessagePage, RequestPage } from "./news";
import { Alarm } from "./alarm";
import { Changed, Connect, SiteEdit, SiteNew, SitePage, Sites, VisitsPage } from "./sites";
import { Ask, Opener } from "./ask";
import { Dock, LiveView, mood as feelOf } from "./screen";
import { LiveBox, useLive, useNow } from "./live";
import { Fella } from "./fella";
import { watchKeyboard } from "./keys";
import { AddHome, Brief, Find, Gone, LeadNew, LeadPage } from "./extras";
import { ClientAsk } from "./client";
import { FilesPage } from "./files";
import { Logins } from "./logins";
import { Did, Replay } from "./did";
import { Forms, TaskNew, Tasks } from "./tasks";
import { ClientEdit, ClientPage, Clients, Invoice, Waitlist } from "./clients";
import { CallHost } from "./call";
import { FarSetup } from "./far";
import { AlertsPage, CallSetup, PaySetup, ScanPage, SettingsPage } from "./settings";

/** The owner has signed in on this device before, so it opens on the sign-in and not on the waitlist. */
const known = () => { try { return !!localStorage.getItem("mine"); } catch { return false; } };
/** The first thing a visitor sees. */
function Join({ enter }: { enter: () => void }) {
  const [f, set] = useState({ name: "", email: "", site: "", fax: "" }), [err, setErr] = useState(""), [done, setDone] = useState(false), on = (k: keyof typeof f) => ({ value: f[k], onInput: (e: any) => { set({ ...f, [k]: e.currentTarget.value }); setErr(""); } });
  if (done) return <><h1>You're on the list.</h1><p>I'll email you when it's your turn, {f.name.trim().split(" ")[0]}.</p><button class="tx" onClick={enter}>Sign in</button></>;
  const send = async () => { setErr(""); try { await api("waitlist/join", f); setDone(true); } catch (e) { setErr((e as Error).message); } };
  return <form class="join" onSubmit={(e) => e.preventDefault()}><h1>Someone to watch your websites.</h1><p>Fella checks them all day, tells you when something breaks and helps you fix it. Join the waitlist to try him.</p>
    <input name="name" aria-label="Your name" placeholder="Your name" autocomplete="name" maxLength={60} {...on("name")} /><input type="email" name="email" aria-label="Email" placeholder="Email" autocomplete="email" autocapitalize="off" maxLength={120} {...on("email")} /><input name="site" aria-label="Your website, if you have one" placeholder="Your website, if you have one" autocomplete="url" autocapitalize="off" maxLength={120} {...on("site")} /><input name="fax" class="trap" tabIndex={-1} aria-hidden="true" autocomplete="off" {...on("fax")} />
    {err && <p class="err" role="alert">{err}</p>}<Btn submit kind="white" disabled={!f.name.trim() || !f.email.trim()} onClick={send}>Join the waitlist</Btn><p class="tiny">Your details are only used to invite you.</p><button type="button" class="tx" onClick={enter}>Sign in</button></form>;
}
function Welcome({ me, done }: { me: { ready: boolean; passkeys: number }; done: () => void }) {
  const mine = installed || !me.ready || known(), door = me.passkeys && canPasskey ? "in" : "key", [step, set] = useState<"add" | "in" | "key" | "wait">(!mine || location.pathname === "/join" ? "wait" : ios && !installed ? "add" : door), [key, setKey] = useState(""), [err, setErr] = useState(""), sky = hour();
  const tryIt = async (f: () => Promise<unknown>) => { setErr(""); try { await f(); done(); } catch (e) { setErr((e as Error).message); } };
  return <div class={`hello ${step}`}><div class="sky"><Sky mood={sky === "night" ? "dusk" : sky} feel={err ? "worry" : step === "in" ? "wave" : key ? "listen" : "wave"} /></div><div class="brand"><Face mark={28} />Fella</div>
    <div class="in" key={step}>
      {step === "wait" ? <Join enter={() => { if (location.pathname === "/join") go("/", true); set(door); }} />
      : step === "add" ? <div class="card0"><h1>Keep me on your Home Screen</h1><p>That's how I can reach you.</p><AddHome /><button class="tx" onClick={() => set(me.passkeys ? "in" : "key")}>Carry on in Safari</button></div>
      : step === "in" ? <><h1>Good to see you.</h1>{err && <p class="err" role="alert">{err}</p>}<Btn kind="white" icon={ScanFace} onClick={() => tryIt(usePasskey)}>{ios ? "Continue with Face ID" : "Continue with passkey"}</Btn><button class="tx" onClick={() => { setErr(""); set("key"); }}>Use the owner key</button></>
      : <form onSubmit={(e) => e.preventDefault()}><h1>I'll watch your websites.</h1>{!me.ready && <p>Almost there. Add OWNER_KEY in GitHub, at least 12 characters, then run the deploy again.</p>}{me.ready && <><input type="text" name="username" value="owner" autocomplete="username" hidden readOnly /><div class={`keyf ${err ? "shake" : ""}`} key={err}><KeyRound size={20} /><input type="password" name="password" aria-label="Owner key" placeholder="Owner key" autocomplete="current-password" value={key} onInput={(e) => { setKey(e.currentTarget.value); setErr(""); }} /></div>{err && <p class="err" role="alert">{err}</p>}<Btn submit kind="white" disabled={!key} onClick={() => tryIt(() => api("login", { key }))}>Sign in</Btn></>}{me.passkeys > 0 && canPasskey && <button type="button" class="tx" onClick={() => { setErr(""); set("in"); }}>Use {ios ? "Face ID" : "a passkey"}</button>}</form>}
      {(step === "in" || step === "key") && me.ready && <button class="tx" onClick={() => set("wait")}>Join the waitlist</button>}
    </div></div>;
}

const NAV = [["/", "Home", House], ["/inbox", "Inbox", InboxI], ["/ask", "Fella", null], ["/sites", "Sites", PanelsTopLeft], ["/clients", "Clients", Users]] as const;
/** Fella stands in the middle of the bar, and shows how things are without being opened. */
function Tabs({ path, unread }: { path: string; unread: number }) {
  const { now } = useNow(), home = useLoad("home").d, bad = home?.sites.some((s: any) => s.state === "down"), [poke, set] = useState(0), feel = now.busy ? feelOf(now) : bad ? "worry" : "rest"; useEffect(() => { if (!poke) return; const id = setTimeout(() => set(0), 900); return () => clearTimeout(id); }, [poke]);
  return <nav class="tabs" aria-label="Main"><span class="rail"><img src="/icon.svg" width="30" height="30" alt="" />Fella</span>{NAV.map(([to, l, I]) => { const on = path === to || (to !== "/" && path.startsWith(to)) || (to === "/sites" && /^\/(site|changed|visits)/.test(path)) || (to === "/clients" && /^\/(client|invoice|lead)/.test(path)) || (to === "/inbox" && /^\/(message|issue|activity|request)/.test(path)) || (to === "/ask" && /^\/(live|did|tasks|files|forms)/.test(path)) || (to === "/" && /^\/(settings|alerts|find)/.test(path)); return <a key={to} class={`${on ? "on" : ""} ${I ? "" : "him"}`} aria-current={on ? "page" : undefined} {...link(to)} onPointerDown={() => { if (!I) set(Date.now()); }}>{I ? <I size={25} strokeWidth={1.8} /> : <span><Fella size={58} feel={poke ? "happy" : feel} /></span>}<b>{l}</b>{to === "/inbox" && unread > 0 && <span class="pip" key={unread} aria-label={`${unread} unread`}>{unread > 99 ? "99+" : unread}</span>}</a>; })}</nav>;
}
/** His browser on a page of its own. */
function LivePage() { const live = useNow(), d = useLoad("chat").d, [pick, set] = useState(false); useEffect(() => { document.title = "Live · Fella"; }, []); return live.now.tabs.length || !d ? <><LiveView add={() => set(true)} />{pick && d && <Opener d={d} close={() => set(false)} open={async (site, login) => { set(false); try { await api("open", { site, login }); } catch (e) { toast((e as Error).message); } }} />}</> : <Page title="Live"><div class="empty"><Fella size={150} feel="rest" onTap={() => {}} /><h2 class="h2">Nothing open</h2><p class="mu">Pick a site and look around with me.</p><div class="ec"><Btn onClick={() => set(true)}>Open a site</Btn></div></div>{pick && <Opener d={d} close={() => set(false)} open={async (site, login) => { set(false); try { await api("open", { site, login }); } catch (e) { toast((e as Error).message); } }} />}</Page>; }

/** Fella looks after himself too. Only once signed in, so a client's private link is never part of a report. */
function report(me?: { id: string; key: string } | null) { if (!me || document.getElementById("self")) return; const s = document.createElement("script"); s.id = "self"; s.src = "/fella.js"; Object.assign(s.dataset, { site: me.id, key: me.key, visits: "off" }); document.head.append(s); }
/** Counts someone who opens the front page. Never the owner, and never a client's private page. */
let counted = false; const count = () => { if (counted || known() || installed || navigator.webdriver || !/^\/(join)?$/.test(location.pathname)) return; counted = true; api("seen", { from: document.referrer, place: location.pathname }).catch(() => {}); };

function App() {
  const path = usePath(), [me, set] = useState<any>(null), [off, setOff] = useState(false), [unread, setUnread] = useState(0), [wide, setWide] = useState(innerWidth >= 900);
  const load = () => api("me").then((m) => { set(m); if (m.in) try { localStorage.setItem("mine", "1"); } catch {} if (m.in) report(m.self); else if (m.ready) count(); setOff(false); }).catch(() => { let had = false; try { had = !!localStorage.getItem("home"); } catch {} if (had) set({ in: true }); else setOff(true); });
  useEffect(() => {
    if (/^\/(c|scan)(\/|$)/.test(location.pathname)) return; load(); const out = () => { forget(); load(); }, home = (e: Event) => { const n = (e as CustomEvent).detail.unread; setUnread(n); const nav = navigator as any; if (nav.setAppBadge) (n ? nav.setAppBadge(n) : nav.clearAppBadge()).catch(() => {}); }, size = () => setWide(innerWidth >= 900); addEventListener("signed-out", out); addEventListener("home", home); addEventListener("resize", size);
    if ("serviceWorker" in navigator) { navigator.serviceWorker.register("/sw.js").catch(() => {}); navigator.serviceWorker.addEventListener("message", (e) => { if (e.data?.go) go(e.data.go); else if (e.data === "resubscribe") pushState().then((s) => { if (s !== "none" && s !== "blocked") pushOn().catch(() => {}); }); else dispatchEvent(new Event("fresh")); }); }
    const reg = () => { if (!document.hidden) navigator.serviceWorker?.getRegistration().then((r) => r?.update()).catch(() => {}); }; document.addEventListener("visibilitychange", reg);
    return () => { removeEventListener("signed-out", out); removeEventListener("home", home); removeEventListener("resize", size); document.removeEventListener("visibilitychange", reg); };
  }, []);
  const ask = path.startsWith("/c/"), live = useLive(!!me?.in, () => dispatchEvent(new Event("fresh")));
  if (path.split("/")[1] === "scan") return <><ScanPage code={path.split("/")[2] ?? ""} /><Toasts /></>;
  if (ask) return <><ClientAsk token={path.split("/")[2] ?? ""} /><Toasts /></>; if (off) return <Gone retry={load} />;
  if (!me) return null; if (!me.in) return <Welcome me={me} done={() => { set({ ...me, in: true }); load(); }} />;
  const [a, id, sub] = path.split("/").filter(Boolean), page =
    !a ? <Home /> : a === "inbox" ? <Inbox /> : a === "activity" ? <Log /> : a === "sites" ? <Sites /> : a === "live" ? <LivePage /> : a === "alarm" ? <Alarm id={id} /> : a === "talk" ? null : a === "brief" ? <Brief /> : a === "find" ? <Find /> : a === "visits" ? <VisitsPage /> : a === "changed" ? <Changed id={id} /> : a === "request" ? <RequestPage id={id} /> : a === "invoice" ? <Invoice id={id} /> : a === "forms" ? <Forms /> : a === "lead" ? (id === "new" ? <LeadNew /> : <LeadPage id={id} />) : a === "ask" ? <Ask /> : a === "clients" ? <Clients /> : a === "waitlist" ? <Waitlist /> : a === "issue" ? <IssuePage id={id} /> : a === "message" ? <MessagePage id={id} /> : a === "settings" ? (id === "pay" ? <PaySetup /> : id === "browser" ? <FarSetup /> : <SettingsPage />) : a === "alerts" ? (id === "call" ? <CallSetup /> : <AlertsPage />) : a === "files" ? <FilesPage /> : a === "did" ? (id ? <Replay id={id} /> : <Did />) : a === "tasks" ? (id === "new" ? <TaskNew /> : <Tasks />)
    : a === "site" ? (id === "new" ? <SiteNew /> : sub === "connect" ? <Connect id={id} /> : sub === "logins" ? <Logins id={id} /> : sub === "edit" ? <SiteEdit id={id} /> : <SitePage id={id} />) : a === "client" ? (id === "new" || sub === "edit" ? <ClientEdit id={id === "new" ? "" : id} /> : <ClientPage id={id} />) : <Home />;
  const full = ["live", "alarm", "talk", "brief"].includes(a ?? ""), bar = wide || !a || ["inbox", "ask", "sites", "clients"].includes(a);
  return <LiveBox.Provider value={live}><div class={`in-app ${full ? "bare" : ""} ${bar && !full ? "tabbed" : ""}`}><div key={path}>{page}</div>{bar && (!full || wide) && a !== "talk" && a !== "brief" && <Tabs path={path} unread={unread} />}{!full && a !== "ask" && <Dock />}<Toasts /><Asker /><CallHost path={path} /></div></LiveBox.Provider>;
}
watchKeyboard();
render(<App />, document.getElementById("app")!);
