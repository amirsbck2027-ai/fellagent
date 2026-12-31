/** Which brain does a piece of work. Plain code decides, so the AI never chooses its own cost. */
export type Brain = "code" | "quick" | "ears" | "clever";
export type Work = { do: "count" | "check" | "compare" | "find" | "taste" | "read" | "write" | "fix" | "hear" | "speak" | "faces" | "site" | "kind" | "upgrade"; files?: number; lines?: number; /** How often it has failed already. */ tries?: number };
export const FIX = { files: 3, lines: 60 };
export function route(w: Work): Brain {
  if (["count", "check", "compare", "find", "taste"].includes(w.do)) return "code"; if (["hear", "speak", "faces"].includes(w.do)) return "ears"; if (["site", "kind", "upgrade"].includes(w.do)) return "clever";
  if (w.do === "fix") return (w.tries ?? 0) >= 2 || (w.files ?? 1) > FIX.files || (w.lines ?? 1) > FIX.lines ? "clever" : "quick"; return "quick";
}
/** DeepSeek charges double at these hours: 9 to 12 and 2 to 6 in Singapore, Monday to Friday. */
export const peak = (at: number) => { const d = new Date(at), h = d.getUTCHours(), w = d.getUTCDay(); return w > 0 && w < 6 && ((h >= 1 && h < 4) || (h >= 6 && h < 10)); };
/** When heavy work may start: now if it's cheap, else after 6 pm in Singapore, which also skips the short cheap gap at lunch. */
export const cheapFrom = (at: number) => { const d = new Date(at), h = d.getUTCHours(), w = d.getUTCDay(); return w > 0 && w < 6 && h >= 1 && h < 10 ? Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 10) : at; };
