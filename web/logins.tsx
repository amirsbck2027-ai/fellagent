/** Who Fella can sign in as on one site. */
import { useState } from "preact/hooks";
import { KeyRound, ShieldCheck } from "lucide-preact";
import { ago, api, Btn, Empty, Field, go, Page, Row, Section, sure, toast, Toggle, useLoad, Wait } from "./kit";
export function Logins({ id }: { id: string }) {
  const site = useLoad(`site/${id}`).d?.site, { d, err, load } = useLoad(`logins/${id}`), [f, set] = useState<any>(null), [bad, setBad] = useState(""); if (!d || !site) return <Page title="Logins"><Wait err={err} /></Page>;
  const on = (k: string) => ({ value: f[k] ?? "", onInput: (e: any) => set({ ...f, [k]: e.currentTarget.value }) }), shut = () => { set(null); setBad(""); };
  if (f) return <Page title={f.id ? `${f.role} login` : "New login"} lead={`I only ever type this into ${new URL(site.url).host}.`} foot={<div class="two"><Btn onClick={async () => { try { await api(`logins/${id}`, f); shut(); await load(); toast("Saved and locked"); } catch (e) { setBad((e as Error).message); } }}>Save</Btn><Btn kind="ghost" onClick={shut}>Cancel</Btn></div>}>
    <Field label="Who is this" placeholder="Teacher" {...on("role")} /><Field label="Email or username" autocapitalize="off" autocomplete="off" spellcheck={false} inputMode="email" {...on("user")} /><Field label="Password" type="password" autocomplete="new-password" hint={f.id ? "Leave empty to keep the one I have." : undefined} {...on("pass")} /><Field label="Sign-in page" placeholder="/login" autocapitalize="off" autocomplete="off" hint="Only needed if it isn't the front page." {...on("url")} />
    {!!site.private && <Section title="Privacy"><Row title="This login can't see real people" sub="Turn this on only for a test account. Then the AI may read its pages and fill them in. Off, only you can see them." right={<Toggle on={!!f.safe} label="This login can't see real people" set={(safe) => set({ ...f, safe })} />} /></Section>}{bad && <p class="err" role="alert">{bad}</p>}
    {f.id && <div style={{ marginTop: 32 }}><Btn kind="danger" onClick={async () => { if (await sure({ title: `Forget the ${f.role} login?`, body: "It's deleted from Fella. The account on the site stays.", yes: "Forget it", danger: true })) { await api(`logins/${id}/delete`, { id: f.id }); shut(); await load(); } }}>Forget this login</Btn></div>}
  </Page>;
  return <Page title="Logins" lead={`Let Fella see ${site.name} the way each person does.`}>
    {d.logins.length ? <div class="list">{d.logins.map((l: any) => <Row key={l.id} icon={KeyRound} title={l.role} sub={`${l.user || "Type it in again"}${l.state === "bad" ? ". Didn't work last time" : l.used_at ? `. Used ${ago(l.used_at) === "now" ? "just now" : `${ago(l.used_at)} ago`}` : ""}${l.made ? ". Made by Fella" : ""}`} tone={l.state === "bad" || !l.user ? "bad" : ""} onClick={() => set({ id: l.id, role: l.role, user: l.user, pass: "", url: l.url, safe: !!l.safe })} />)}</div> : <Empty title="None yet" body="Add one you already have, or ask Fella to make one. He shows you each step first." />}
    <div class="stack" style={{ marginTop: 20 }}><Btn onClick={() => set({ role: "", user: "", pass: "", url: "", safe: false })}>Add a login</Btn><Btn kind="ghost" onClick={() => go(`/ask?q=${encodeURIComponent(`Make yourself a login on ${site.name} as `)}`)}>Ask Fella to make one</Btn></div>
    <p class="safe"><ShieldCheck size={20} />Passwords are locked with your owner key, never shown again, and never sent to the AI.</p>
  </Page>;
}
