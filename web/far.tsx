/** Connecting the longer browser. */
import { useState } from "preact/hooks";
import { api, Btn, Field, Page, Section, sure, toast, useLoad, Wait } from "./kit";
import { Fella } from "./fella";
export function FarSetup() {
  const { d, load } = useLoad("settings"), [key, set] = useState(""); if (!d) return <Page title="His browser"><Wait /></Page>; const h = d.far && (d.far.of - d.far.used) / 3600;
  if (d.far) return <Page title="His browser"><div class="ringing"><Fella size={150} feel="read" /></div><div class="big1"><b>{h >= 10 ? Math.floor(h) : h.toFixed(1)}</b><span>hours left<br />this month</span></div><div class="meter"><i style={{ width: `${Math.min(100, (100 * d.far.used) / d.far.of)}%` }} /></div>
    <p class="safe">I stop at 75 hours, before the free amount runs out. It starts again next month.</p><p class="safe">Sites you marked as holding personal details never go through it. They keep Cloudflare's 10 minutes a day.</p>
    <button class="tx bad" onClick={async () => { if (await sure({ title: "Disconnect it?", body: "He goes back to 10 minutes a day for everything.", yes: "Disconnect", danger: true })) { await api("far", { key: "" }); await load(); } }}>Disconnect</button></Page>;
  return <Page title="75 hours a month" foot={<Btn disabled={key.trim().length < 16} onClick={async () => { await api("far", { key: key.trim() }); set(""); toast("Connected"); await load(); }}>Connect</Btn>}><div class="ringing"><Fella size={150} feel="read" /></div><p class="lead" style={{ marginBottom: 20 }}>Kernel lends me a browser for free. No card needed.</p>
    <Section title="Get the key"><ol class="ladder three plain"><li class="on"><span>1</span><div><b>Make a free account</b><small>Sign in with Google or GitHub</small></div><a class="btn ghost sm" href="https://dashboard.onkernel.com" target="_blank" rel="noopener">Open</a></li><li class="on"><span>2</span><div><b>Open API Keys, then create one</b><small>Any name works</small></div></li><li class="on"><span>3</span><div><b>Copy it here</b></div></li></ol>
    <Field label="Kernel API key" type="password" autocomplete="off" autocapitalize="off" spellcheck={false} value={key} onInput={(e: any) => set(e.currentTarget.value)} /></Section>
    <p class="safe">The key is kept locked. Pages of your clients' sites, and logins you gave me for them, pass through Kernel while I work. Sites you marked as holding personal details never do.</p></Page>;
}
