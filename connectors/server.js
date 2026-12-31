// Fella for servers (Node 18+, Vercel, Cloudflare, Deno, Bun). Copy this file into the site's project.
// Set FELLA_URL and FELLA_SECRET from the site's Connect page. Never put the secret in browser code.
//   await fella([{ kind: "payment", title: "Order 1042", n: 1 }]);
export async function fella(events, { url = process.env.FELLA_URL, secret = process.env.FELLA_SECRET } = {}) {
  if (!url || !secret) return false;
  const body = JSON.stringify({ batch: crypto.randomUUID(), events: [].concat(events) }), time = String(Math.floor(Date.now() / 1000)), text = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", text.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sign = [...new Uint8Array(await crypto.subtle.sign("HMAC", key, text.encode(`${time}.${body}`)))].map((b) => b.toString(16).padStart(2, "0")).join("");
  // The same body can be sent again safely: Fella ignores a batch it already has.
  for (let i = 0; i < 2; i++) try { const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json", "x-fella-time": time, "x-fella-sign": sign }, body, signal: AbortSignal.timeout(5000) }); if (r.ok) return true; if (r.status < 500) return false; } catch {}
  return false;
}
