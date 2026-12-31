/** The only place that writes the settings. Nothing outside the signed-in app reaches it. */
import { DEFAULTS, local, setMeta, settings, type Env, type Settings } from "../db";
import { VOICES } from "../voice";
export async function saveSettings(env: Env, b: any): Promise<Settings> {
  const s: any = await settings(env); for (const k of Object.keys(DEFAULTS) as (keyof Settings)[]) if (k in b && typeof b[k] === typeof DEFAULTS[k]) s[k] = b[k];
  for (const k of ["quietFrom", "quietTo", "summaryHour"]) s[k] = Math.min(23, Math.max(0, Math.round(s[k]))); if (!["all", "down", "off"].includes(s.calls)) s.calls = "all"; if (!VOICES.includes(s.voice)) s.voice = VOICES[0]; s.cap = Math.min(5, Math.max(0, s.cap)); s.builds = Math.min(10, Math.max(0, Math.round(s.builds))); try { local(0, s.tz); } catch { s.tz = DEFAULTS.tz; }
  await setMeta(env, "settings", JSON.stringify(s)); return s;
}
