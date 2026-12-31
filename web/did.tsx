/** Everything Fella asked to do, what the owner said, and how it went. */
import { Empty, Page, useLoad, Wait, when } from "./kit";
import { Card } from "./card";
export function Did() { const { d, err, load } = useLoad("actions"); return <Page title="What he's done" lead="Every change he asked for, your answer, and how it went.">{!d ? <Wait err={err} /> : !d.actions.length ? <Empty title="Nothing yet" body="When Fella wants to change something, it's listed here." /> : <div class="list">{d.actions.map((a: any) => <div key={a.id} class="act"><p class="small">{when(a.at)}{a.site ? `, ${a.site}` : ""}</p><Card c={a} then={load} /></div>)}</div>}</Page>; }
