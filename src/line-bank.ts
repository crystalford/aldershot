/**
 * YOUR BEST LINES (decision 234). On the owner's list, 30 Dec 2026: "every
 * strong line from the footage in one place, by idea, used and unused;
 * separates lines that notice something from lines about himself".
 *
 * A LINE IS A SENTENCE, whole, as it was said. His footage is already gone
 * through a stretch at a time (src/moments.ts), and each stretch has been
 * marked for how much is in it. This takes the sentences out of the good ones
 * that would stand by themselves: long enough to say something, short enough
 * to say in a breath, not opening on "he" or "and", and not hedged or about
 * the recording. At most two a stretch, the fullest first.
 *
 * BY IDEA is by thread, the ideas his footage was already sorted under.
 *
 * ABOUT YOU OR WHAT YOU NOTICED is counted: a line that says I, me or my more
 * than once, or starts on it, is about the person. The rest is the world.
 *
 * No model is asked anything here, and the times of a line are looked up in
 * the words themselves when one is used (invariant 2).
 */
import { tenths } from "./film-cues.ts";
import { footageLink, saidInYours } from "./film-own-footage.ts";
import { contentWords, momentTags } from "./moment-tags.ts";
import { problems, STRONG_AT } from "./shorts.ts";

export interface BankLine { /** The stretch it is in, and which sentence of it. */ id: string; text: string; sourceId: string; from: string; /** When the stretch starts, in seconds: somewhere to open it. */ atS: number; idea: string; you: boolean; used: boolean }
export const LEAST_WORDS = 7, MOST_WORDS = 34, A_STRETCH = 2, LOOKED_THROUGH = 2000, BANK_MOST = 400, PICK_MOST = 40;
export const NO_IDEA = "Everything else";

const plain = (t: string): string => t.toLowerCase().replace(/[’']/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
export const sentences = (t: string): string[] => t.replace(/\s+/g, " ").trim().split(/(?<=[.?!…])\s+(?=["“A-Z0-9])/).map((x) => x.trim()).filter(Boolean);
/** About the person, and not what they saw. */
export const aboutYou = (t: string): boolean => (t.match(/\b(?:i|me|my|mine|myself)\b/gi) ?? []).length > 1 || /^["“]?(?:i|my)\b/i.test(t);
/** The sentences of a stretch that stand by themselves, the fullest first, as many as are taken from one. */
export function linesIn(quote: string): string[] {
  return sentences(quote).filter((s) => {
    const n = s.split(" ").length, tags = momentTags({ quote: s });
    return n >= LEAST_WORDS && n <= MOST_WORDS && !s.endsWith("?") && !problems({ text: s, durationMs: 10_000 }).length && !tags.includes("housekeeping") && !tags.includes("hedge") && !tags.includes("redo");
  }).map((s) => ({ s, full: new Set(contentWords(s)).size / Math.sqrt(s.split(" ").length) })).filter((x) => x.full > 1).sort((a, b) => b.full - a.full).slice(0, A_STRETCH).map((x) => x.s);
}

export async function lineBank(db: D1Database, userId: string): Promise<{ lines: BankLine[]; /** How many stretches were looked through. */ of: number }> {
  const { results } = await db.prepare(
    `SELECT c.id, c.quote, c.start_ms, c.source_id, s.title, EXISTS (SELECT 1 FROM beats b JOIN v2_projects p ON p.id = b.project_id WHERE b.clip_id = c.id AND p.deleted_at IS NULL) AS cut,
       (SELECT t.name FROM v2_clip_threads x JOIN v2_threads t ON t.id = x.thread_id WHERE x.clip_id = c.id ORDER BY x.confidence DESC LIMIT 1) AS idea
     FROM v2_clips c JOIN sources s ON s.id = c.source_id
     WHERE c.user_id = ?1 AND c.deleted_at IS NULL AND s.deleted_at IS NULL AND (c.score >= ?2 OR c.heat >= 2 OR c.kept = 1)
     ORDER BY COALESCE(s.recorded_at, s.created_at) DESC, c.start_ms LIMIT ?3`).bind(userId, STRONG_AT, LOOKED_THROUGH).all<{ id: string; quote: string; start_ms: number; source_id: string; cut: number; title: string; idea: string | null }>();
  const plans = await db.prepare("SELECT f.plan FROM film_plans f JOIN v2_projects p ON p.id = f.project_id WHERE p.user_id = ? AND p.deleted_at IS NULL ORDER BY f.updated_at DESC LIMIT 60").bind(userId).all<{ plan: string }>(), said = (plans.results ?? []).map((r) => ` ${plain(r.plan)} `).join("");
  const seen = new Set<string>(), lines: BankLine[] = [];
  for (const r of results ?? []) for (const [k, text] of linesIn(r.quote).entries()) {
    const key = plain(text);
    if (seen.has(key) || lines.length >= BANK_MOST) continue;
    seen.add(key);
    lines.push({ id: `${r.id}.${k}`, text, sourceId: r.source_id, from: r.title, atS: Math.floor(r.start_ms / 1000), idea: r.idea ?? NO_IDEA, you: aboutYou(text), used: r.cut === 1 || said.includes(` ${key} `) });
  }
  return { lines, of: (results ?? []).length };
}

export type BankView = { show: "all" | "unused" | "used"; about: "all" | "noticed" | "you" };
export const bankView = (show: unknown, about: unknown): BankView => ({ show: show === "unused" || show === "used" ? show : "all", about: about === "noticed" || about === "you" ? about : "all" });
/** The ones asked for, under the idea each is about: the idea with most in it first, and what has none last. */
export function byIdea(lines: readonly BankLine[], v: BankView): Array<{ idea: string; lines: BankLine[] }> {
  const by = new Map<string, BankLine[]>();
  for (const l of lines) if ((v.show === "all" || (v.show === "used") === l.used) && (v.about === "all" || (v.about === "you") === l.you)) by.set(l.idea, [...(by.get(l.idea) ?? []), l]);
  return [...by].map(([idea, x]) => ({ idea, lines: x })).sort((a, b) => Number(a.idea === NO_IDEA) - Number(b.idea === NO_IDEA) || b.lines.length - a.lines.length);
}

const safe = (s: string): string => s.replace(/[[\]|]/g, " ").replace(/["“”]/g, "'").replace(/\s+/g, " ").trim();
/** A script of the lines picked, each the clip it was said in, from its first word to its last. One whose words can't be found in the recording is left out and counted. */
export async function bankScript(db: D1Database, userId: string, picked: readonly BankLine[], origin: string): Promise<{ script: string; lost: number }> {
  const parts: string[] = [];
  let lost = 0;
  for (const l of picked.slice(0, PICK_MOST)) {
    const { hits } = await saidInYours(db, userId, l.text, l.sourceId), h = [...hits].sort((a, b) => Math.abs(a.from / 1000 - l.atS) - Math.abs(b.from / 1000 - l.atS))[0];
    if (!h) { lost++; continue; }
    parts.push(`"${safe(l.text)}"\n[clip: ${safe(l.from) || "My video"} | ${footageLink(origin, l.sourceId)} | ${tenths(Math.max(0, h.from / 1000 - 0.08))}-${tenths(h.till / 1000 + 0.15)} | me | free | own sound]`);
  }
  return { script: parts.length ? `# My lines\n\n${parts.join("\n\n")}` : "", lost };
}
