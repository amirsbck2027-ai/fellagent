// Shows notifications, and opens the app even with no signal. Never keeps anything from /api.
const KEEP = "fella-3";
addEventListener("install", (e) => { skipWaiting(); e.waitUntil(caches.open(KEEP).then((c) => c.addAll(["/", "/is.woff2", "/icon.svg"]))); });
addEventListener("activate", (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x !== KEEP).map((x) => caches.delete(x)))).then(() => clients.claim())));
addEventListener("fetch", (e) => {
  const u = new URL(e.request.url); if (e.request.method !== "GET" || u.origin !== location.origin || u.pathname.startsWith("/api/") || /^\/[rcb]\//.test(u.pathname)) return;
  if (e.request.mode === "navigate") return e.respondWith(fetch(e.request).then((r) => { if (r.ok) { const c = r.clone(); caches.open(KEEP).then((k) => k.put("/", c)); } return r; }).catch(() => caches.match("/")));
  if (u.pathname.startsWith("/assets/") || /^\/(is\.woff2|icon\.svg)$/.test(u.pathname)) e.respondWith(caches.match(e.request).then((h) => h || fetch(e.request).then((r) => { if (r.ok) { const c = r.clone(); caches.open(KEEP).then((k) => k.put(e.request, c)); } return r; })));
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
