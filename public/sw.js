// Shows notifications, and opens the app even with no signal. Never keeps anything from /api.
const KEEP = "fella-5";
// The page and its files are kept together, so a saved page never asks for a file that a newer version has replaced.
const real = (r) => r.ok && !(r.headers.get("content-type") || "").includes("text/html");
const save = async (r) => { const k = await caches.open(KEEP), files = [...(await r.clone().text()).matchAll(/\/assets\/[\w.-]+/g)].map((m) => m[0]); for (const f of files) if (!(await k.match(f))) { const x = await fetch(f); if (!real(x)) throw new Error("not there yet"); await k.put(f, x); } await k.put("/", r.clone()); };
addEventListener("install", (e) => { skipWaiting(); e.waitUntil(Promise.all([caches.open(KEEP).then((c) => c.addAll(["/is.woff2", "/icon.svg", "/down", "/down.css", "/down.js"])), fetch("/", { cache: "no-store" }).then(save)])); });
addEventListener("activate", (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x !== KEEP).map((x) => caches.delete(x)))).then(() => clients.claim())));
addEventListener("fetch", (e) => {
  const u = new URL(e.request.url); if (e.request.method !== "GET" || u.origin !== location.origin || u.pathname.startsWith("/api/") || /^\/[rcb]\//.test(u.pathname)) return;
  // The app opens from the phone at once. The newest version is fetched meanwhile, with its files, and is there the next time.
  if (/^\/down(\.html|\.css|\.js)?$/.test(u.pathname)) { const at = u.pathname.replace(".html", ""); return e.respondWith(caches.match(at).then((h) => h || fetch(at))); }
  if (e.request.mode === "navigate") { const next = fetch("/").then(async (r) => { if (r.ok) await save(r).catch(() => {}); return r; }); e.waitUntil(next.catch(() => {})); return e.respondWith(caches.match("/").then((h) => h || next)); }
  if (u.pathname.startsWith("/assets/") || /^\/(is\.woff2|icon\.svg)$/.test(u.pathname)) e.respondWith(caches.match(e.request).then((h) => h || fetch(e.request).then((r) => { if (real(r)) { const c = r.clone(); caches.open(KEEP).then((k) => k.put(e.request, c)); } return r; })));
});
addEventListener("push", (e) => {
  let d = {}; try { d = e.data.json(); } catch {}
  e.waitUntil(Promise.all([registration.showNotification(d.title || "Fella", { body: d.body || "", tag: d.tag, renotify: !!d.tag, icon: "/icon-192.png", badge: "/badge.png", data: { url: d.url || "/" } }), "setAppBadge" in navigator ? (d.badge ? navigator.setAppBadge(d.badge) : navigator.clearAppBadge()).catch(() => {}) : 0, clients.matchAll({ type: "window" }).then((l) => l.forEach((c) => c.postMessage("fresh")))]));
});
addEventListener("notificationclick", (e) => {
  e.notification.close(); const to = new URL(e.notification.data?.url || "/", location.origin).href;
  e.waitUntil(clients.matchAll({ type: "window", includeUncontrolled: true }).then(async (l) => { const c = l[0]; if (c) { await c.focus(); c.postMessage({ go: new URL(to).pathname }); } else await clients.openWindow(to); }));
});
addEventListener("pushsubscriptionchange", (e) => e.waitUntil(clients.matchAll().then((l) => l.forEach((c) => c.postMessage("resubscribe")))));
