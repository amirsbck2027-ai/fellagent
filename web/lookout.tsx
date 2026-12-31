/** Who watches Fella, and what he missed while he was gone. */
import { Bell, Check, Copy, ExternalLink, Eye, EyeOff, FileQuestion, GitBranch, Inbox, Power, UserPlus } from "lucide-preact";
import { ago, Btn, copy, Page, Row, Section, Shot, since, Since, useLoad, Wait, when } from "./kit";
const Ok = () => <Check size={22} strokeWidth={2.6} class="okc" />;
const gh = (repo: string) => `https://github.com/${repo}/actions/workflows/watch.yml`;
/** The two rows under "How I reach you". */
export function WatchedBy() {
  const d = useLoad("lookouts", 60000).d; if (!d) return null; const late = d.robot && d.now - d.robot > 30 * 60000;
  return <Section title="And if I'm the one who's down?"><p class="mu" style={{ margin: "-4px 0 6px" }}>Two others look in on me. Neither runs where I run.</p>
    <Row icon={GitBranch} title="GitHub" tone={d.quiet ? "am" : ""} sub={!d.github ? "On. I'll know within the hour when it last looked" : d.quiet ? `Went quiet ${since(d.github)}` : <Since t={d.github} pre="Looked " />} to="/lookout/github" right={d.github && !d.quiet ? <Ok /> : undefined} />
    <Row icon={Eye} title="UptimeRobot" tone={late ? "am" : ""} sub={d.robot ? <Since t={d.robot} pre={late ? "Last looked " : "Looked "} /> : "Not connected yet. It's free and faster"} to="/lookout" right={d.robot && !late ? <Ok /> : undefined} /></Section>;
}
export function LookoutPage({ id }: { id: string }) {
  const { d, err } = useLoad("lookouts", 20000); if (!d) return <Page title="Someone to watch me"><Wait err={err} /></Page>;
  if (id === "github") return <Page title={d.quiet ? "My lookout went quiet" : "GitHub looks in on me"} lead={d.github ? `It last looked ${since(d.github)}` : "It hasn't reported yet"} feel={d.quiet ? "worry" : "happy"} foot={<a class="btn" href={gh(d.repo)} target="_blank" rel="noopener"><ExternalLink size={20} />Open GitHub</a>}>
    {d.quiet ? <><p class="xlead">I'm fine, but nobody is checking. GitHub switches this off when nothing in the code has changed for 60 days.</p><Row icon={Power} title="Switch it back on" sub="Open GitHub and tap Enable workflow" /></> : <p class="xlead">It asks every 5 minutes or so if I'm well. When I'm not, it opens an issue with your name on it, and GitHub emails you. It can run late.</p>}
    {d.robot > 0 && <Row icon={Eye} title="UptimeRobot is looking too" sub={<Since t={d.robot} />} right={<Ok />} />}
    <div class="xnote"><Bell size={22} /><div><b>Check that the email comes</b>On GitHub: Settings, Notifications. Email should be on for “Participating, @mentions and custom”.</div></div></Page>;
  return <Page title="Someone to watch me" lead={d.robot ? `It looked ${since(d.robot)}` : "The faster lookout"} feel={d.robot ? "happy" : "wave"} foot={<a class="btn" href="https://uptimerobot.com" target="_blank" rel="noopener"><ExternalLink size={20} />Open UptimeRobot</a>}>
    <ol class="ladder plain"><li class={d.robot ? "on" : "at"}><span>1</span><div><b>Make a free UptimeRobot account</b><small>Yours to do, on their site</small></div></li>
      <li class={d.robot ? "on" : ""}><span>2</span><div><b>Add a monitor with this address</b><small style={{ overflowWrap: "anywhere" }}>{d.address.replace(/^https:\/\//, "").slice(0, 34)}…</small></div><button class="btn sm ghost" onClick={() => copy(d.address)}><Copy size={17} />Copy</button></li>
      <li class={d.robot ? "on" : ""}><span>3</span><div><b>Get their app and allow alerts</b><small>Let it through at night too</small></div></li></ol>
    <div class="xnote"><EyeOff size={22} /><div><b>They only learn “fine” or “not fine”</b>No clients, no sites, no messages.</div></div></Page>;
}
/** Back after the timer stopped. It only says what is known. */
export function BackPage() {
  const { d, err } = useLoad("gone", 15000); if (!d) return <Page title="I'm back"><Wait err={err} /></Page>; if (!d.to) return <Page title="I haven't been away" feel="happy"><p class="xlead">When I'm gone for more than 5 minutes, this page says what may be missing.</p></Page>;
  const left = d.sites.filter((s: any) => !s.looked).length, bad = d.sites.filter((s: any) => s.looked && s.state === "down"), counted = d.sites.filter((s: any) => s.counts), again = counted.filter((s: any) => s.again), maybe = d.sites.filter((s: any) => s.maybe), names = (l: any[]) => l.map((s) => s.name).join(", ");
  return <Page title="I'm back" lead={`I was gone for ${ago(Date.now() - (d.to - d.from)).replace(" min", " minutes").replace(/ h$/, " hours")}`} feel="happy"><p class="xlead">From {when(d.from)} to {when(d.to)}.</p>
    <Row icon={Check} title={left ? `Looking at ${left === 1 ? "one site" : `${left} sites`} again` : `Looked at ${d.sites.length === 1 ? "your site" : `all ${d.sites.length} sites`} again`} sub={left ? "It takes a minute or two" : bad.length ? `${names(bad)} ${bad.length > 1 ? "are" : "is"} down` : "All answer"} right={left || bad.length ? undefined : <Ok />} tone={bad.length ? "am" : ""} />
    {counted.length > 0 && <Row icon={UserPlus} title={again.length === counted.length ? "Nothing lost from the databases" : "Waiting for the databases"} sub={again.length === counted.length ? `${names(again)} counted again and told me` : `${names(counted.filter((s: any) => !s.again))} can take up to half an hour`} right={again.length === counted.length ? <Ok /> : undefined} />}
    {maybe.map((s: any) => <Row key={s.id} left={<span class="fv1"><Shot id={s.pic} name={s.name} /></span>} title={s.name} sub="Errors and messages sent through its pages then may be missing" to={`/site/${s.id}`} />)}
    <Row icon={FileQuestion} title="What went wrong?" sub="I can't see that from in here. Cloudflare and the last deploy know" /></Page>;
}
