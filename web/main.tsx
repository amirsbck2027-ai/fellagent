import { render } from "preact";
import { useEffect, useState } from "preact/hooks";
import { House, Inbox as InboxI, MessageCircle, Share, SquarePlus, Users } from "lucide-preact";
import "./look.css";
import { api, Asker, Btn, forget, go, link, Toasts, usePath } from "./kit";
import { canPasskey, installed, ios, pushOn, pushState, usePasskey } from "./device";
import { Face, hour, Sky } from "./sky";
import { Home, Inbox, IssuePage, Log, MessagePage } from "./news";
import { Connect, SiteEdit, SiteNew, SitePage } from "./sites";
import { Ask } from "./ask";
import { FilesPage } from "./files";
import { Logins } from "./logins";
import { Did } from "./did";
import { Tasks } from "./tasks";
import { ClientEdit, ClientPage, Clients } from "./clients";
import { AlertsPage, SettingsPage } from "./settings";

function Welcome({ me, done }: { me: { ready: boolean; passkeys: number }; done: () => void }) {
  const first = ios && !installed, [step, set] = useState<"add" | "in" | "key">(first ? "add" : me.passkeys && canPasskey ? "in" : "key"), [key, setKey] = useState(""), [err, setErr] = useState(""), sky = hour();
  const tryIt = async (f: () => Promise<unknown>) => { setErr(""); try { await f(); done(); } catch (e) { setErr((e as Error).message); } };
  return <div class="hello"><div class="sky"><Sky mood={sky === "night" ? "dusk" : sky} /></div><div class="brand" style={{ position: "absolute", top: "calc(var(--st) + 16px)", left: 20 }}><Face mark={28} />Fella</div>
    <div class="in" key={step}>
      {step === "add" ? <><h1>First, keep me on your Home Screen.</h1><p>iPhones only let apps on the Home Screen send notifications.</p><ol class="steps"><li><Share size={24} />Tap Share in Safari</li><li><SquarePlus size={24} />Choose Add to Home Screen</li><li><Face mark={24} />Open Fella from there and sign in</li></ol><button class="tx" onClick={() => set(me.passkeys ? "in" : "key")}>Carry on in Safari</button></>
      : step === "in" ? <><h1>Good to see you.</h1><p>Your sites are being watched.</p>{err && <p class="err" role="alert">{err}</p>}<Btn kind="white" onClick={() => tryIt(usePasskey)}>{ios ? "Continue with Face ID" : "Continue with passkey"}</Btn><button class="tx" onClick={() => { setErr(""); set("key"); }}>Use the owner key</button></>
      : <form onSubmit={(e) => e.preventDefault()}><h1>I'll watch your websites.</h1><p>{me.ready ? "Sign in with your owner key. You only need it once on each device." : "Almost there. Add OWNER_KEY in GitHub, at least 12 characters, then run the deploy again."}</p>{err && <p class="err" role="alert">{err}</p>}{me.ready && <><input type="text" name="username" value="owner" autocomplete="username" hidden readOnly /><input type="password" name="password" aria-label="Owner key" placeholder="Owner key" autocomplete="current-password" value={key} onInput={(e) => setKey(e.currentTarget.value)} /><Btn submit kind="white" disabled={!key} onClick={() => tryIt(() => api("login", { key }))}>Sign in</Btn></>}{me.passkeys > 0 && canPasskey && <button type="button" class="tx" onClick={() => { setErr(""); set("in"); }}>Use {ios ? "Face ID" : "a passkey"}</button>}</form>}
    </div></div>;
}

const NAV = [["/", "Home", House], ["/inbox", "Inbox", InboxI], ["/ask", "Ask", MessageCircle], ["/clients", "Clients", Users]] as const;
function Tabs({ path, unread }: { path: string; unread: number }) { return <nav class="tabs" aria-label="Main"><span class="rail"><img src="/icon.svg" width="30" height="30" alt="" />Fella</span>{NAV.map(([to, l, I]) => { const on = path === to || (to !== "/" && path.startsWith(to)) || (to === "/clients" && path.startsWith("/client")) || (to === "/inbox" && /^\/(message|issue|activity)/.test(path)) || (to === "/" && /^\/(site|settings|alerts|files|did|tasks)/.test(path)); return <a key={to} class={on ? "on" : ""} aria-current={on ? "page" : undefined} {...link(to)}><I size={25} strokeWidth={1.8} />{l}{to === "/inbox" && unread > 0 && <span class="pip" aria-label={`${unread} unread`}>{unread > 99 ? "99+" : unread}</span>}</a>; })}</nav>; }

function App() {
  const path = usePath(), [me, set] = useState<any>(null), [off, setOff] = useState(false), [unread, setUnread] = useState(0), [wide, setWide] = useState(innerWidth >= 900);
  const load = () => api("me").then((m) => { set(m); setOff(false); }).catch(() => { let had = false; try { had = !!localStorage.getItem("home"); } catch {} if (had) set({ in: true }); else setOff(true); });
  useEffect(() => {
    load(); const out = () => { forget(); load(); }, home = (e: Event) => { const n = (e as CustomEvent).detail.unread; setUnread(n); const nav = navigator as any; if (nav.setAppBadge) (n ? nav.setAppBadge(n) : nav.clearAppBadge()).catch(() => {}); }, size = () => setWide(innerWidth >= 900); addEventListener("signed-out", out); addEventListener("home", home); addEventListener("resize", size);
    if ("serviceWorker" in navigator) { navigator.serviceWorker.register("/sw.js").catch(() => {}); navigator.serviceWorker.addEventListener("message", (e) => { if (e.data?.go) go(e.data.go); else if (e.data === "resubscribe") pushState().then((s) => { if (s !== "none" && s !== "blocked") pushOn().catch(() => {}); }); else dispatchEvent(new Event("fresh")); }); }
    const reg = () => { if (!document.hidden) navigator.serviceWorker?.getRegistration().then((r) => r?.update()).catch(() => {}); }; document.addEventListener("visibilitychange", reg);
    return () => { removeEventListener("signed-out", out); removeEventListener("home", home); removeEventListener("resize", size); document.removeEventListener("visibilitychange", reg); };
  }, []);
  if (off) return <main class="page"><h1 class="title">You're offline</h1><p class="lead">Fella opens again when you're connected.</p><Btn onClick={load}>Try again</Btn></main>;
  if (!me) return null; if (!me.in) return <Welcome me={me} done={() => { set({ ...me, in: true }); load(); }} />;
  const [a, id, sub] = path.split("/").filter(Boolean), page =
    !a ? <Home /> : a === "inbox" ? <Inbox /> : a === "activity" ? <Log /> : a === "ask" ? <Ask /> : a === "clients" ? <Clients /> : a === "issue" ? <IssuePage id={id} /> : a === "message" ? <MessagePage id={id} /> : a === "settings" ? <SettingsPage /> : a === "alerts" ? <AlertsPage /> : a === "files" ? <FilesPage /> : a === "did" ? <Did /> : a === "tasks" ? <Tasks />
    : a === "site" ? (id === "new" ? <SiteNew /> : sub === "connect" ? <Connect id={id} /> : sub === "logins" ? <Logins id={id} /> : sub === "edit" ? <SiteEdit id={id} /> : <SitePage id={id} />) : a === "client" ? (id === "new" || sub === "edit" ? <ClientEdit id={id === "new" ? "" : id} /> : <ClientPage id={id} />) : <Home />;
  return <div class="in-app"><div key={path}>{page}</div>{(wide || !a || ["inbox", "ask", "clients"].includes(a)) && <Tabs path={path} unread={unread} />}<Toasts /><Asker /></div>;
}
render(<App />, document.getElementById("app")!);
