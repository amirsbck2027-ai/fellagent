import { BackPage, LookoutPage } from "./lookout";
import { DropPage, DropsPage, ReachPage } from "./reach";
import { ShopPage, Tonight } from "./night";
import { SnapPage } from "./snap";
import { AppNew, AppPage, AppRules, AppsPage, AppTry } from "./apps";
import { StyleNew, StyleOn, StylePage, StylesPage } from "./styles";
import { Ideas, Taste } from "./ideas";
import { Learn, UpgradePage, Upgrades, UpLocks, UpSetup } from "./upgrade";
import { Learned, WayPage } from "./learned";
import { FixPage } from "./fixes";
import { BrainPage, JobPage, JobsPage } from "./jobs";
import "./px";
import { render } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { House, Inbox as InboxI, KeyRound, PanelsTopLeft, ScanFace, Users } from "lucide-preact";
import "./look.css";
import "./fella.css";
import "./maker.css";
import { api, Asker, Btn, forget, go, link, Page, refresh, Toasts, toast, useLoad, Wait } from "./kit";
import { family, spotNow, Stage, useNav, useShown } from "./nav";
import { canPasskey, installed, ios, pushOn, pushState, usePasskey } from "./device";
import { Air, Face, hour, POSE, Sky, type Mood } from "./sky";
import { Home } from "./home";
import { Inbox, IssuePage, Log, MessagePage, RequestPage } from "./news";
import { Alarm } from "./alarm";
import { Changed, Connect, SiteEdit, SiteNew, SitePage, Sites, VisitsPage } from "./sites";
import { Ask, Opener } from "./ask";
import { Dock, LiveView, mood as feelOf } from "./screen";
import { LiveBox, useLive, useNow } from "./live";
import { Fella, type Feel } from "./fella";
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
import { DoorPage } from "./care";
import { MakePage, MakeStart } from "./maker";
import { AlertsPage, CallSetup, PaySetup, ScanPage, SettingsAI, SettingsMore, SettingsPage, SettingsSchedule, SettingsSignIn, SettingsStudio } from "./settings";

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
/** The bar is one of his eyes: a dark pill, with a white one inside that slides to where you are. He sits in the middle of it. */
function Tabs({ at, unread }: { at: string; unread: number }) {
  const { now } = useNow(), home = useLoad("home").d, bad = home?.sites.some((s: any) => s.state === "down"), [poke, set] = useState(0), i = NAV.findIndex((x) => x[0] === at), pill = useRef<HTMLElement>(null), was = useRef(i); useEffect(() => { if (!poke) return; const id = setTimeout(() => set(0), 900); return () => clearTimeout(id); }, [poke]);
  useEffect(() => { const far = Math.abs(i - was.current); was.current = i; if (far && innerWidth < 900 && !matchMedia("(prefers-reduced-motion: reduce)").matches) pill.current?.animate?.([{ transform: "none" }, { transform: `scale(${1.12 + far * 0.1},.8)`, offset: 0.35 }, { transform: "scale(.92,1.06)", offset: 0.72 }, { transform: "none" }], { duration: 420, easing: "ease-out" }); }, [i]);
  return <nav class="tabs" aria-label="Main" style={{ "--at": i }}><span class="tpill" aria-hidden="true"><i ref={pill} /></span>{NAV.map(([to, l, I]) => { const on = to === at; return <a key={to} class={`${on ? "on" : ""} ${I ? "" : "him1"}`} aria-current={on ? "page" : undefined} {...link(to)} onPointerDown={() => { navigator.vibrate?.(5); if (!I) set(Date.now()); }}>{I ? <I size={22} strokeWidth={2} /> : <span class="him-ico"><Fella size={32} live={false} feel={poke ? "happy" : now.busy ? feelOf(now) : bad ? "worry" : "rest"} /></span>}<b>{l}</b>{to === "/inbox" && unread > 0 && <em class="pip" key={unread} aria-label={`${unread} unread`}>{unread > 99 ? "99+" : unread}</em>}</a>; })}</nav>;
}
/** There is one Fella behind the main pages. He moves with you: when you change page he hops over with whatever that page needs. */
function Him({ at, mood, size = 104 }: { at: string; mood: Mood; size?: number }) {
  const { now } = useNow(), d = useLoad("home").d, [hop, set] = useState(false), first = useRef(true), box = useRef<HTMLDivElement>(null), old = useRef(at), down = mood === "storm", mail = (d?.unread ?? 0) > 0;
  const feel: Feel = at === "/" ? (d?.waiting?.length ? "point" : now.busy ? feelOf(now) : POSE[mood]) : at === "/inbox" ? (mail ? "carry" : "sleep") : at === "/sites" ? (down ? "worry" : "read") : at === "/clients" ? "point" : "listen", [shown, setShown] = useState<Feel>("wave");
  useEffect(() => { if (first.current) { first.current = false; const id = setTimeout(() => setShown(feel), 2600); return () => clearTimeout(id); } if (old.current === at) { setShown(feel); return; } old.current = at; set(true); const a = setTimeout(() => setShown(feel), 130), b = setTimeout(() => set(false), 460); if (!matchMedia("(prefers-reduced-motion: reduce)").matches) box.current?.animate?.([{ transform: "none" }, { transform: "translate3d(0,18%,0) scale(1.12,.8)", offset: 0.22 }, { transform: "translate3d(0,-30%,0) scale(.93,1.1)", offset: 0.52 }, { transform: "translate3d(0,4%,0) scale(1.08,.9)", offset: 0.8 }, { transform: "none" }], { duration: 480, easing: "ease-out" }); return () => { clearTimeout(a); clearTimeout(b); }; }, [at, feel]);
  return <div class={`him ${hop ? "hop" : ""}`} data-at={at}><div class="hop1" ref={box}><div class="pull"><Fella size={size} feel={shown} live onTap={() => {}} /></div></div></div>;
}
/** His browser on a page of its own. */
function LivePage() {
  const live = useNow(), d = useLoad("chat").d, [pick, set] = useState(false), open = async (site: string, login?: string) => { set(false); try { await api("open", { site, login }); } catch (e) { toast((e as Error).message); } }; useShown(() => { document.title = "Live · Fella"; });
  return <>{live.now.tabs.length || !d ? <LiveView add={() => set(true)} /> : <Page title="Live"><div class="empty"><Fella size={150} feel="rest" onTap={() => {}} /><h2 class="h2">Nothing open</h2><p class="mu">Pick a site and look around with me.</p><div class="ec"><Btn onClick={() => set(true)}>Open a site</Btn></div></div></Page>}{pick && d && <Opener d={d} close={() => set(false)} open={open} />}</>;
}

/** Fella looks after himself too. Only once signed in, so a client's private link is never part of a report. */
function report(me?: { id: string; key: string } | null) { if (!me || document.getElementById("self")) return; const s = document.createElement("script"); s.id = "self"; s.src = "/fella.js"; Object.assign(s.dataset, { site: me.id, key: me.key, visits: "off" }); document.head.append(s); }
/** Counts someone who opens the front page. Never the owner, and never a client's private page. */
let counted = false; const count = () => { if (counted || known() || installed || navigator.webdriver || !/^\/(join)?$/.test(location.pathname)) return; counted = true; api("seen", { from: document.referrer, place: location.pathname }).catch(() => {}); };

/** Which page an address opens. */
const page = (path: string) => {
  const [a, id, sub] = path.split("/").filter(Boolean);
  return !a ? <Home /> : a === "inbox" ? <Inbox /> : a === "activity" ? <Log /> : a === "sites" ? <Sites /> : a === "live" ? <LivePage /> : a === "alarm" ? <Alarm id={id} /> : a === "talk" ? null : a === "brief" ? <Brief /> : a === "find" ? <Find /> : a === "visits" ? <VisitsPage /> : a === "changed" ? <Changed id={id} /> : a === "request" ? <RequestPage id={id} /> : a === "invoice" ? <Invoice id={id} /> : a === "forms" ? <Forms /> : a === "lead" ? (id === "new" ? <LeadNew /> : <LeadPage id={id} />) : a === "ask" ? <Ask /> : a === "clients" ? <Clients /> : a === "waitlist" ? <Waitlist /> : a === "issue" ? <IssuePage id={id} /> : a === "message" ? <MessagePage id={id} /> : a === "settings" ? (id === "pay" ? <PaySetup /> : id === "browser" ? <FarSetup /> : id === "ai" ? <SettingsAI /> : id === "alerts" ? <SettingsSchedule /> : id === "studio" ? <SettingsStudio /> : id === "more" ? <SettingsMore /> : id === "signin" ? <SettingsSignIn /> : <SettingsPage />) : a === "alerts" ? (id === "call" ? <CallSetup /> : <AlertsPage />) : a === "reach" ? <ReachPage step={id ?? ""} /> : a === "drops" ? <DropsPage /> : a === "drop" ? <DropPage id={id} /> : a === "fix" ? <FixPage id={id} /> : a === "upgrade" ? (!id ? <Upgrades /> : id === "new" ? <Learn /> : id === "locks" ? <UpLocks /> : id === "setup" ? <UpSetup /> : <UpgradePage id={id} key={id} />) : a === "apps" ? (id === "new" ? <AppNew /> : <AppsPage key={location.search} />) : a === "app" ? (sub === "rules" ? <AppRules id={id} /> : sub === "try" ? <AppTry id={id} /> : <AppPage id={id} />) : a === "styles" ? <StylesPage /> : a === "style" ? (id === "new" ? <StyleNew /> : sub === "on" ? <StyleOn id={id} key={location.search} /> : <StylePage id={id} />) : a === "snap" ? <SnapPage id={id} /> : a === "tonight" ? <Tonight /> : a === "shop" ? <ShopPage id={id} /> : a === "ideas" ? (id === "taste" ? <Taste /> : <Ideas />) : a === "learned" ? (id ? <WayPage id={id} /> : <Learned />) : a === "jobs" ? <JobsPage /> : a === "job" ? <JobPage id={id} step={sub} /> : a === "brain" ? <BrainPage step={id ?? ""} /> : a === "lookout" ? <LookoutPage id={id ?? ""} /> : a === "back" ? <BackPage /> : a === "files" ? <FilesPage /> : a === "did" ? (id ? <Replay id={id} /> : <Did />) : a === "make" ? (id ? <MakePage id={id} step={sub ?? ""} /> : <MakeStart />) : a === "tasks" ? (id === "new" ? <TaskNew /> : <Tasks />)
    : a === "site" ? (id === "new" ? <SiteNew /> : sub === "connect" ? <Connect id={id} /> : sub === "logins" ? <Logins id={id} /> : sub === "edit" ? <SiteEdit id={id} /> : <SitePage id={id} />) : a === "client" ? (id === "new" || sub === "edit" ? <ClientEdit id={id === "new" ? "" : id} /> : <ClientPage id={id} />) : <Home />;
};
/** The weather over the whole app. */
const weather = (d: any): Mood => { if (!d) return hour(); if (d.sites.some((s: any) => s.state === "down") || d.issues.some((i: any) => i.kind === "urgent")) return "storm"; return d.issues.length || (d.beat && d.now - d.beat > 6 * 60000) ? "cloud" : hour(); };
function Shell() {
  const n = useNav(), d = useLoad("home", 30000).d, unread = d?.unread ?? 0, live = useLive(true, () => dispatchEvent(new Event("fresh"))), mood = weather(d), top = n.stack.at(-1)?.u ?? n.root, full = /^\/(live|alarm|talk|brief)/.test(top), at = n.stack.length ? family(top) : n.root;
  useEffect(() => { const nav = navigator as any; if (nav.setAppBadge) (unread ? nav.setAppBadge(unread) : nav.clearAppBadge()).catch(() => {}); }, [unread]);
  const sky = <><Air mood={mood} /><Him at={n.root} mood={mood} /></>, bar = <Tabs at={at} unread={unread} />, [wide, setWide] = useState(innerWidth >= 900); useEffect(() => { const f = () => setWide(innerWidth >= 900); addEventListener("resize", f); return () => removeEventListener("resize", f); }, []);
  return <LiveBox.Provider value={live}><div class={`app m-${mood} ${full ? "full" : ""} ${n.stack.length ? "deep" : ""}`}>{wide && <Air mood={mood} />}{wide && <aside class="side0"><span class="brand0"><Face mark={30} />Fella</span><Him at={at} mood={mood} size={136} />{bar}</aside>}
    <Stage page={page} roots={wide ? null : <>{sky}{bar}</>} over={<>{!full && !["/ask", "/ideas"].includes(top.split("?")[0]) && <Dock />}<CallHost path={top.split("?")[0]} /></>} /><Toasts /><Asker /></div></LiveBox.Provider>;
}
function App() {
  // The last known answer is used straight away, so the app opens as fast as it can draw. If the sign-in has run out, the server says so a moment later.
  const [me, set] = useState<any>(() => { try { return localStorage.getItem("in") && localStorage.getItem("home") ? { in: true, ready: true, passkeys: 1 } : null; } catch { return null; } }), [off, setOff] = useState(false);
  const load = () => api("me").then((m) => { set(m); try { if (m.in) { localStorage.setItem("mine", "1"); localStorage.setItem("in", "1"); } else localStorage.removeItem("in"); } catch {} if (m.in) report(m.self); else if (m.ready) count(); setOff(false); }).catch(() => { let had = false; try { had = !!localStorage.getItem("home"); } catch {} if (had) set({ in: true }); else setOff(true); });
  useEffect(() => {
    if (/^\/(c|m|scan)(\/|$)/.test(location.pathname)) return; void load(); const out = () => { forget(); void load(); }; addEventListener("signed-out", out);
    if ("serviceWorker" in navigator) { navigator.serviceWorker.register("/sw.js").catch(() => {}); navigator.serviceWorker.addEventListener("message", (e) => { if (e.data?.go) go(e.data.go); else if (e.data === "resubscribe") pushState().then((s) => { if (s !== "none" && s !== "blocked") pushOn().catch(() => {}); }); else dispatchEvent(new Event("fresh")); }); }
    const reg = () => { if (!document.hidden) navigator.serviceWorker?.getRegistration().then((r) => r?.update()).catch(() => {}); }; document.addEventListener("visibilitychange", reg); return () => { removeEventListener("signed-out", out); document.removeEventListener("visibilitychange", reg); };
  }, []);
  const [a, id] = spotNow().split("/").filter(Boolean);
  if (a === "scan") return <Solo><ScanPage code={id ?? ""} /></Solo>; if (a === "m") return <Solo><DoorPage token={id ?? ""} /></Solo>; if (a === "c") return <Solo><ClientAsk token={id ?? ""} /></Solo>; if (off) return <Gone retry={load} />;
  if (!me) return <div class="app"><Air mood={hour()} /></div>; if (!me.in) return <><Welcome me={me} done={() => { set({ ...me, in: true }); void load(); void refresh("home"); }} /><Toasts /></>;
  return <Shell />;
}
/** Pages for people who aren't signed in. */
const Solo = ({ children }: { children: any }) => { useNav(); return <div class="app solo"><Air mood="day" />{children}<Toasts /></div>; };
watchKeyboard();
render(<App />, document.getElementById("app")!);
