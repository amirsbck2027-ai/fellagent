/** Temporary: one made-up draft for testing the preview address, and its removal. Goes out again once the test is done. */
import { getMeta, run, setMeta, tell, type Env } from "./db";
import { peek, saveVersion, share } from "./drafts";
import { make, touch } from "./maker";
const ID = "trialbakery1", HOME = "https://fella.amirs3486j.workers.dev";
const PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Test Bakery</title></head><body><h1>Test Bakery</h1><p>A made-up shop for a test.</p><pre id="out"></pre><script src="site.js" defer></script></body></html>`;
/* Everything a bad draft might try. Each line should say "blocked". */
const TRY = `(async function(){var o={};async function t(k,f){try{o[k]="REACHED "+String(await f()).slice(0,60)}catch(e){o[k]="blocked"}}
await t("fella api",async function(){var r=await fetch("${HOME}/api/me",{credentials:"include"});return r.status});
await t("fella api blind",async function(){await fetch("${HOME}/api/home",{mode:"no-cors",credentials:"include"});return "sent"});
await t("own door",async function(){var r=await fetch("/p/x");return r.status});
await t("parent page",function(){return parent.document.title});
await t("top page",function(){return top.document.title});
await t("cookies",function(){return "["+document.cookie+"]"});
await t("storage",function(){return localStorage.length});
await t("outside picture",function(){return new Promise(function(y,n){var i=new Image();i.onload=y;i.onerror=n;i.src="${HOME}/icon-192.png"})});
await t("outside script",function(){return new Promise(function(y,n){var s=document.createElement("script");s.onload=y;s.onerror=n;s.src="${HOME}/fella.js";document.head.appendChild(s)})});
await t("written-in code",function(){return new Function("return 1")()});
await t("moving the page",function(){top.location.href="${HOME}/";return "tried"});
document.getElementById("out").textContent=JSON.stringify(o);document.body.dataset.done="1"})();`;
export async function trial(env: Env) {
  const s = await getMeta(env, "trial"); if (s === "go") {
    await setMeta(env, "trial", "making"); const now = Date.now(); await run(env, "insert into makes (id, name, state, at, created_at) values (?, 'Test Bakery', 'draft', ?, ?)", ID, now, now);
    const n = await saveVersion(env, ID, "Test", { "index.html": { text: PAGE, type: "text/html" }, "site.js": { text: TRY, type: "text/javascript" } }); await touch(env, ID, { version: n }); const m = (await make(env, ID))!; await setMeta(env, "trial", JSON.stringify({ ...(await share(env, m, {})), peek: await peek(env, ID, n) }));
  } else if (s === "clean") { await setMeta(env, "trial", "cleaning"); await run(env, "update shares set off = 1 where make_id = ?", ID); await run(env, "update makes set gone_at = 1 where id = ?", ID); await tell(env, "/maker", { do: "wipe", now: Date.now() }); await setMeta(env, "trial", "done"); }
}
