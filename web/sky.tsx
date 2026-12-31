/** The sky Fella lives in, behind every page. Its weather is the news. It is a still picture, so scrolling over it costs nothing: only the clouds and Fella move. */
import { Fella, type Feel } from "./fella";
export type Mood = "dawn" | "day" | "dusk" | "night" | "cloud" | "storm";
export const hour = (h = new Date().getHours()): Mood => (h < 6 || h >= 20 ? "night" : h < 8 ? "dawn" : h < 18 ? "day" : "dusk");
/** His face as a small mark. */
export const Face = ({ mark = 28 }: { mark?: number }) => <svg width={mark} height={mark} viewBox="0 0 100 100" aria-hidden="true"><defs><radialGradient id="fm" cx=".36" cy=".24" r=".95"><stop offset="0" stop-color="#fff" /><stop offset=".6" stop-color="#f4f1ea" /><stop offset="1" stop-color="#cdc9c4" /></radialGradient></defs><circle cx="50" cy="50" r="46" fill="url(#fm)" /><rect x="33" y="37" width="11" height="25" rx="5.5" fill="#16161a" /><rect x="57" y="37" width="11" height="25" rx="5.5" fill="#16161a" /></svg>;
/** What he does in each weather, unless a page says otherwise. */
export const POSE: Record<Mood, Feel> = { dawn: "wave", day: "rest", dusk: "rest", night: "rest", cloud: "read", storm: "rain" };
const PUFF = "M36 94a30 30 0 0 1-3-60 39 39 0 0 1 68-9q49 24 98 0a39 39 0 0 1 68 9 30 30 0 0 1-3 60z";
export const Cloud = ({ c = "" }: { c?: string }) => <svg class={`cloud ${c}`} viewBox="0 0 300 98" aria-hidden="true"><path d={PUFF} /></svg>;
/** The air: colour, stars, two far clouds and rain. */
export const Air = ({ mood }: { mood: Mood }) => <div class={`air ${mood}`} aria-hidden="true">{mood === "night" && <i class="stars" />}<Cloud c="far a" /><Cloud c="far b" />{mood === "storm" && <i class="rain" />}</div>;
/** A whole screen of sky with him sitting in it: signing in, an alarm, a call. */
export const Sky = ({ mood, feel, quiet }: { mood: Mood; feel?: Feel; quiet?: boolean }) => <><Air mood={mood} />{!quiet && <div class="perch"><Fella size={150} feel={feel ?? POSE[mood]} onTap={() => {}} /><Cloud c="seat" /></div>}</>;
