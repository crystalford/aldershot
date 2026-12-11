/**
 * WHERE A MOMENT STARTS — the research's context lint for a cut about a
 * named person (docs/research/raw/pass-4-choosing-and-composing.md, the
 * risk question):
 *
 *   "every Tier 1 instance starts at a sentence boundary and includes the
 *    sentence before."
 *
 * A clip that opens part-way through a sentence can make someone say what
 * they did not say. So where a cut's moments are confirmed before it goes
 * out (src/confirm.ts), each one still to confirm says how it starts:
 * cleanly, with the sentence that came just before it; or part-way through
 * a sentence, with the words of that sentence the clip leaves out.
 *
 * Read off the video's own transcript, by its punctuation; no model. Some
 * transcripts come with hardly a full stop in them, and read this way every
 * clip of one would "start part-way through a sentence". So the words
 * around the moment have to be punctuated like speech that was punctuated
 * (a stop at least every 25 words, STOP_EVERY) before anything is said;
 * otherwise nothing is: silence here is "couldn't tell", never "it's fine".
 *
 * What this is not: it doesn't move the start (the person does that, by
 * trimming), and "includes the sentence before" is shown for the person
 * to judge and not enforced, since a moment is the instance and has no
 * setup marked apart from it.
 */

import { parseWords, wordEndMs, type StoredWord } from "./cuts.ts";

/** How far back the transcript is read for the start of a sentence. */
export const CONTEXT_BACK_MS = 30_000;
/** And how far past its start, to judge whether the transcript is punctuated at all. */
export const CONTEXT_AHEAD_MS = 30_000;
/** Punctuated speech has a stop at least this often; fewer, and the transcript can't say where sentences start. */
export const STOP_EVERY = 25;
/** The most of a left-out lead or a sentence before that is shown. */
export const CONTEXT_SHOWS = 140;

const ENDS = /[.!?…]["'”’)\]]*$/;

export interface StartsHow {
  /** The moment's first word opens a sentence. */
  clean: boolean;
  /** Starting part-way through: the words of that sentence before the moment. Empty when clean. */
  lead: string;
  /** The whole sentence before the one the moment starts in. Empty when there is none in reach. */
  before: string;
}

const show = (words: StoredWord[]) => {
  const t = words.map((w) => w.w.trim()).filter(Boolean).join(" ");
  return t.length <= CONTEXT_SHOWS ? t : `…${t.slice(t.length - CONTEXT_SHOWS).replace(/^\S*\s/, "")}`;
};

/**
 * @param words the video's words around the moment, in order: back from its start, and on past it.
 * @param fromTop whether those words reach back to the video's first word, which opens a sentence whatever came before.
 * @returns null when it can't be told: no word at the start, or no sentence mark before it in reach.
 */
export function startsHow(words: StoredWord[], startMs: number, fromTop = startMs <= CONTEXT_BACK_MS): StartsHow | null {
  const first = words.findIndex((w) => wordEndMs(w) > startMs);
  if (first < 0) return null;
  if (words.filter((w) => ENDS.test(w.w.trim())).length * STOP_EVERY < words.length) return null;
  /* The first word of the sentence word i is in; null when the words run out before a sentence's end is met. */
  const opens = (i: number): number | null => {
    let k = i;
    while (k > 0 && !ENDS.test(words[k - 1]!.w.trim())) k--;
    return k > 0 || fromTop ? k : null;
  };
  const open = opens(first);
  if (open === null) return null;
  const prev = open > 0 ? opens(open - 1) : null;
  return { clean: open === first, lead: show(words.slice(open, first)), before: prev === null ? "" : show(words.slice(prev, open)) };
}

/** What a moment still to confirm says about its start. */
export function startSays(h: StartsHow): string {
  if (!h.clean) return `It starts part-way through a sentence. Left out before it: “${h.lead}”`;
  return h.before ? `Just before it: “${h.before}”` : "";
}

/** The line over the list when some start part-way through. */
export const midSays = (k: number): string => (k ? `${k === 1 ? "1 starts" : `${k} start`} part-way through a sentence. Look at what was left out before confirming.` : "");

/** How each of these moments starts, by id. A moment absent from the answer couldn't be told. */
export async function startsOf(db: D1Database, moments: Array<{ id: string; source_id: string; start_ms: number }>): Promise<Map<string, StartsHow>> {
  const out = new Map<string, StartsHow>();
  if (!moments.length) return out;
  /* Thirty moments a statement: each binds three values, and D1 takes a hundred. A stretch of talk that two moments in
     different parts share comes back twice; the second copy sorts after the first and changes no answer. */
  const bySource = new Map<string, Array<{ start_ms: number; words: StoredWord[] }>>();
  for (let i = 0; i < moments.length; i += 30) {
    const part = moments.slice(i, i + 30);
    const { results } = await db
      .prepare(`SELECT source_id, start_ms, words FROM segments WHERE ${part.map(() => "(source_id=? AND end_ms>? AND start_ms<=?)").join(" OR ")}`)
      .bind(...part.flatMap((m) => [m.source_id, m.start_ms - CONTEXT_BACK_MS, m.start_ms + CONTEXT_AHEAD_MS]))
      .all<{ source_id: string; start_ms: number; words: string | null }>();
    for (const s of results ?? []) bySource.set(s.source_id, [...(bySource.get(s.source_id) ?? []), { start_ms: s.start_ms, words: parseWords(s.words) }]);
  }
  for (const m of moments) {
    const words = (bySource.get(m.source_id) ?? [])
      .sort((a, b) => a.start_ms - b.start_ms)
      .flatMap((s) => s.words)
      .filter((w) => wordEndMs(w) > m.start_ms - CONTEXT_BACK_MS && Math.round(w.s * 1000) <= m.start_ms + CONTEXT_AHEAD_MS);
    const how = startsHow(words, m.start_ms);
    if (how) out.set(m.id, how);
  }
  return out;
}
