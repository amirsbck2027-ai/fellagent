/* Fella for websites. Add before </body>:
   <script src="https://YOUR-FELLA/fella.js" data-site="SITE" data-key="KEY" defer></script>
   Errors are reported by themselves. For the rest:
   fella("message", { who: "Mei", contact: "mei@mail.com", body: "Do you cater?" });
   fella("signup", { who: "Mei" });   fella("form", { title: "Booking form" });
   Or put data-fella="message" on a <form> with fields called name, email or phone, and message. */
(function () {
  var el = document.currentScript; if (!el) return;
  var url = new URL("/api/in/" + encodeURIComponent(el.dataset.site) + "?k=" + encodeURIComponent(el.dataset.key), el.dataset.to || el.src).href, sent = 0, seen = {};
  function post(kind, d) { d = d || {}; d.kind = kind; d.place = d.place || location.pathname; try { return fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(d), keepalive: true, credentials: "omit" }).then(function (r) { return r.ok; }, function () { return false; }); } catch (e) { return Promise.resolve(false); } }
  function error(title, body) { title = String(title || "Unknown error").slice(0, 160); if (sent >= 5 || seen[title] || /^(Script error\.?|ResizeObserver loop)/.test(title) || /(chrome|safari-web|moz)-extension:/.test(body || "")) return; seen[title] = 1; sent++; post("error", { title: title, body: String(body || "").slice(0, 1500) }); }
  addEventListener("error", function (e) { if (e.message) error(e.message, (e.error && e.error.stack) || e.filename + ":" + e.lineno); });
  addEventListener("unhandledrejection", function (e) { var r = e.reason; error((r && r.message) || r, r && r.stack); });
  addEventListener("submit", function (e) { var f = e.target, k = f && f.dataset && f.dataset.fella; if (!k || el.dataset.forms === "off") return; var d = new FormData(f), g = function () { for (var i = 0; i < arguments.length; i++) { var v = d.get(arguments[i]); if (typeof v === "string" && v) return v; } return ""; }; post(k, { who: g("name", "who"), contact: g("email", "phone", "contact"), body: g("message", "body", "notes"), title: f.dataset.title || "" }); }, true);
  function visit(first) { if (!navigator.webdriver && el.dataset.visits !== "off") post("visit", { from: first ? document.referrer : location.origin }); }
  var was = location.pathname, push = history.pushState; visit(true); function moved() { if (location.pathname !== was) { was = location.pathname; visit(false); } }
  history.pushState = function () { push.apply(this, arguments); moved(); }; addEventListener("popstate", moved);
  window.fella = post; window.fella.error = error;
})();
