/**
 * WHAT YOUTUBE REFUSED, AND WHERE (decision 183; the owner, 30 Dec: "YouTube
 * is refusing the first request after hours of rest, so our speed isn't the
 * cause"). All the page ever said was that YouTube had asked for a rest. Which
 * of them it was matters: its page refused is about the connection, and its
 * captions refused is about the captions. So the program says the step, the
 * exact words and what YouTube had given last, and it is shown as it was said.
 */
export const STEPS = ["page", "list", "video", "words", "frames"] as const;
export type Step = (typeof STEPS)[number];
export interface NoFrom { at: number; step: Step; says: string; after: Step | ""; after_at: number }
/** `less`: until when only the captions, or only the small pictures, are left alone. */
export interface Trouble { refused: NoFrom[]; less: { words: number; frames: number }; ytdlp: string }
export function troubleOf(v: unknown): Trouble | null {
  if (!v || typeof v !== "object") return null;
  const o = v as { refused?: unknown; less?: { words?: unknown; frames?: unknown } | null; ytdlp?: unknown }, time = (n: unknown): number => (typeof n === "number" && Number.isFinite(n) && n > 0 && n < 1e14 ? Math.round(n) : 0), step = (s: unknown): Step | null => STEPS.find((x) => x === s) ?? null;
  if (!Array.isArray(o.refused)) return null;
  const refused = (o.refused as Array<Record<string, unknown> | null>).flatMap((r) => { const at = time(r?.at), s = step(r?.step); return at && s ? [{ at, step: s, says: typeof r!.says === "string" ? r!.says.replace(/[<>\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 300) : "", after: step(r!.after) ?? ("" as const), after_at: time(r!.after_at) }] : []; }).slice(-20);
  return { refused, less: { words: time(o.less?.words), frames: time(o.less?.frames) }, ytdlp: typeof o.ytdlp === "string" && /^[\d.]{8,20}$/.test(o.ytdlp) ? o.ytdlp : "" };
}
export const troubleIn = (s: string | null | undefined): Trouble | null => { try { return troubleOf(JSON.parse(s || "null")); } catch { return null; } };
export async function hearTrouble(db: D1Database, userId: string, v: unknown): Promise<void> {
  const t = troubleOf(v);
  if (t) await db.prepare("UPDATE home_fetchers SET trouble = ? WHERE user_id = ?").bind(JSON.stringify(t), userId).run();
}
/** The kinds of look it has said it isn't asking for just now, for a query: they stay on the list, and the clips behind them are shown. */
export const notNow = (v: unknown): Array<"words" | "frames"> => (["words", "frames"] as const).filter((k) => Array.isArray(v) && v.includes(k));

/** What each was, as the end of "YouTube refused". */
const WHAT: Record<Step, string> = { page: "to open a video’s page", list: "a search or a channel’s list", video: "a video", words: "a video’s captions", frames: "a video’s small pictures" };
const GAVE: Record<Step, string> = { page: "opened a video’s page", list: "answered a search", video: "given it a video", words: "given it captions", frames: "given it small pictures" };
/** Its exact words, without the program's own way of naming a video in front of them. */
const words = (says: string): string => says.replace(/^\[[\w:+-]+\]\s*(?:[\w-]{11}:\s*)?/, "").replace(/[.\s]+$/, "");
const long = (ms: number): string => { const m = Math.max(1, Math.round(ms / 60_000)); return m === 1 ? "a minute" : m > 90 ? `${Math.round(m / 60)} hours` : `${m} minutes`; };
/** The refusal that stopped everything, if that is why it is resting now. */
export const stoppedBy = (t: Trouble | null, now: number): string | null => {
  const r = t?.refused.filter((x) => x.step !== "words" && x.step !== "frames" && x.at <= now).at(-1);
  if (!r || now - r.at >= 5 * 3_600_000) return null;
  /* Said plainly (the owner, 30 Dec: "if the page itself is refused with 'not a bot', tell me that plainly"). */
  return /not a (?:ro)?bot/i.test(r.says) ? `YouTube refused ${WHAT[r.step]}: it wasn’t sure a person was asking. Its words were “${words(r.says)}”.` : `YouTube refused ${WHAT[r.step]}. Its words were “${words(r.says)}”.`;
};
/** What only waits for itself. */
export const lessSays = (t: Trouble | null, now: number): string[] => (["words", "frames"] as const).filter((k) => (t?.less[k] ?? 0) > now).map((k) => `YouTube refused ${WHAT[k]}, so only ${k === "words" ? "captions" : "small pictures"} wait, for about ${long(t!.less[k] - now)}. Clips carry on.`);
/** Each refusal of the last three days, newest first, as it was said, and what had just come through. */
export const refusals = (t: Trouble | null, now: number): Array<{ at: number; what: string; says: string; before: string }> =>
  (t?.refused ?? []).filter((r) => r.at <= now && now - r.at < 3 * 86_400_000).reverse().slice(0, 6).map((r) => ({
    at: r.at, what: `YouTube refused ${WHAT[r.step]}.`, says: words(r.says),
    before: r.after && r.after_at ? `${long(Math.max(0, r.at - r.after_at)).replace(/^a/, "A")} before, YouTube had ${GAVE[r.after]}.` : "",
  }));
