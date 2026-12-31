/** Who Fella can sign in as on one site. */
import { useState } from "preact/hooks";
import { Lock, Plus, Wand } from "lucide-preact";
import { Fella } from "./fella";
import { ago, api, Btn, Empty, Field, go, Page, Row, Section, sure, toast, Toggle, useLoad, Wait, since } from "./kit";
export function Logins({ id }: { id: string }) {
  const site = useLoad(`site/${id}`).d?.site, { d, err, load } = useLoad(`logins/${id}`), [f, set] = useState<any>(null), [bad, setBad] = useState(""); if (!d || !site) return <Page title="Logins"><Wait err={err} /></Page>;
  const on = (k: string) => ({ value: f[k] ?? "", onInput: (e: any) => set({ ...f, [k]: e.currentTarget.value }) }), shut = () => { set(null); setBad(""); };
  if (f) return <Page feel="fix" title={f.id ? `${f.role} login` : "New login"} lead={`I only ever type this into ${new URL(site.url).host}.`} foot={<div class="two"><Btn onClick={async () => { try { await api(`logins/${id}`, f); shut(); await load(); toast("Saved and locked"); } catch (e) { setBad((e as Error).message); } }}>Save</Btn><Btn kind="ghost" onClick={shut}>Cancel</Btn></div>}>
    <div class="wrap" style={{ marginBottom: 4 }}>{["Admin", "Teacher", "Student", "Customer"].map((r) => <button key={r} class={f.role === r ? "on" : ""} onClick={() => set({ ...f, role: r })}>{r}</button>)}</div><Field label="Who is this" placeholder="Teacher" {...on("role")} /><Field label="Email or username" autocapitalize="off" autocomplete="off" spellcheck={false} inputMode="email" {...on("user")} /><Field label="Password" type="password" autocomplete="new-password" hint={f.id ? "Leave empty to keep the one I have." : undefined} {...on("pass")} /><Field label="Sign-in page" placeholder="/login" autocapitalize="off" autocomplete="off" hint="Only needed if it isn't the front page." {...on("url")} />
    {!!site.private && <Section title="Privacy"><Row title="This login can't see real people" sub="Turn this on only for a test account. Then the AI may read its pages and fill them in. Off, only you can see them." right={<Toggle on={!!f.safe} label="This login can't see real people" set={(safe) => set({ ...f, safe })} />} /></Section>}{bad && <p class="err" role="alert">{bad}</p>}
    {f.id && <div style={{ marginTop: 32 }}><Btn kind="danger" onClick={async () => { if (await sure({ title: `Forget the ${f.role} login?`, body: "It's deleted from Fella. The account on the site stays.", yes: "Forget it", danger: true })) { await api(`logins/${id}/delete`, { id: f.id }); shut(); await load(); } }}>Forget this login</Btn></div>}
  </Page>;
  return <Page title="Logins" feel="fix">
    {d.logins.length ? <div class="keys">{d.logins.map((l: any, i: number) => <button key={l.id} class={`key1 ${l.state === "bad" || !l.user ? "bad" : ""}`} style={{ "--i": i }} onClick={() => set({ id: l.id, role: l.role, user: l.user, pass: "", url: l.url, safe: !!l.safe })}><i>{l.role[0]}</i><b>{l.role}</b><span>{l.user || "Type it in again"}</span><small>{l.state === "bad" ? "Didn't work last time" : l.used_at ? `Used ${since(l.used_at)}` : "Not used yet"}</small>{!!l.made && <em><Fella size={26} />Made by Fella</em>}</button>)}</div> : <Empty feel="point" title={`See ${site.name} as anyone`} body="Add an admin, a teacher or a customer, and I can open the site the way they do." />}
    <div class="stack" style={{ marginTop: 20 }}><Btn icon={Plus} onClick={() => set({ role: "", user: "", pass: "", url: "", safe: false })}>Add a login</Btn><Btn kind="ghost" icon={Wand} onClick={() => go(`/ask?q=${encodeURIComponent(`Make yourself a login on ${site.name} as `)}`)}>Let Fella make one</Btn></div>
    <p class="safe"><Lock size={18} />Locked with your owner key. Never shown again, never sent to the AI.</p>
  </Page>;
}
