/**
 * THE WRITING GATES — code that decides whether a written line may stand.
 *
 * The research on composing
 * (docs/research/raw/pass-4-choosing-and-composing.md, Q8) is blunt about
 * why: asked for at most N words, a model goes over about four times in ten.
 * So the length is not asked for and hoped for. The model writes five lines;
 * code throws out the ones that break a rule; the first left standing is the
 * line. A lint, not a judge — the same reasoning as src/register.ts.
 *
 * THE GATES HERE, each a measurement:
 *
 *   length    the words fit the space at the person's pace, and so does the
 *             time the syllables take;
 *   picture   it shares no three words in a row with what the footage under
 *             it already says — a line that repeats the footage is a line
 *             the viewer hears twice;
 *   opening   its first two words are not how any of the last ten lines
 *             began;
 *   repeat    it shares no four words in a row with another line;
 *   teaser    none of the stoplist in src/register.ts, and not a question
 *             left hanging.
 *
 * THE GATES THE RESEARCH NAMES THAT ARE NOT HERE, because each is a model's:
 * "would fit over any picture" (a reranker scoring the line against its own
 * moment and twenty others), "the receipt" (the judge answering that the
 * footage backs the line), and the count of counterpoint lines. Without the
 * first two, a line can pass every gate here and still be about nothing in
 * particular, or say something the footage doesn't. That is why a written
 * line is offered and never placed: the person reads it before it is theirs.
 *
 * The numbers are the research's, and the research calls them unmeasured:
 * nine tenths of the space, 150 words a minute until the person's own pace
 * is known. Its Experiment 5 is what tests them.
 */

import { teaserMarkers } from "./register.ts";

/** Words a minute, until a person's own pace is measured (doc 21's figure). */
export const PACE_WPM = 150;
/** How much of a space a line may fill. */
export const FILL = 0.9;
/** Syllables in an English word, on average, for turning a pace in words into one in syllables. */
const SYLLABLES_A_WORD = 1.4;
/** How many of the lines before it an opening is compared with. */
const OPENINGS_BACK = 10;

export type Gate = "empty" | "length" | "picture" | "opening" | "repeat" | "teaser";

export interface Failure {
  gate: Gate;
  /** What is wrong, short enough to hand back to the writer: "too long by 3 words". */
  says: string;
}

export interface GateContext {
  /** How long the space is, in seconds. */
  slotS: number;
  wpm?: number;
  /** What the footage under the line says, a string a moment. */
  under: string[];
  /** The other written lines in the cut, in order. */
  others: string[];
}

export const wordsOf = (text: string): string[] =>
  text
    .toLowerCase()
    .replace(/[’']/g, "")
    .split(/[^a-z0-9]+/)
    .filter(Boolean);

/** The most words a line may have in a space this long. */
export const wordBudget = (slotS: number, wpm = PACE_WPM): number => Math.floor((slotS * wpm * FILL) / 60);

/** A count of syllables: runs of vowels, less a silent final e, and never none. */
export function syllables(text: string): number {
  return wordsOf(text).reduce((n, w) => {
    if (/^\d+$/.test(w)) return n + w.length;
    const runs = (w.replace(/e$/, "").match(/[aeiouy]+/g) ?? []).length;
    return n + Math.max(1, runs);
  }, 0);
}

/** About how long a line takes to say at a pace, in seconds. */
export const spokenSeconds = (text: string, wpm = PACE_WPM): number => syllables(text) / ((wpm * SYLLABLES_A_WORD) / 60);

const grams = (words: string[], n: number): Set<string> => {
  const out = new Set<string>();
  for (let i = 0; i + n <= words.length; i++) out.add(words.slice(i, i + n).join(" "));
  return out;
};
const shared = (a: string[], b: string[], n: number): string | null => {
  const have = grams(b, n);
  for (const g of grams(a, n)) if (have.has(g)) return g;
  return null;
};

/** Every gate a line fails, in the order above. None is a pass. */
export function gateLine(text: string, ctx: GateContext): Failure[] {
  const w = wordsOf(text);
  if (!w.length) return [{ gate: "empty", says: "nothing written" }];
  const out: Failure[] = [];
  const wpm = ctx.wpm ?? PACE_WPM;
  const budget = wordBudget(ctx.slotS, wpm);
  const over = w.length - budget;
  if (over > 0) out.push({ gate: "length", says: `too long by ${over} word${over === 1 ? "" : "s"}` });
  else if (spokenSeconds(text, wpm) > ctx.slotS * FILL) out.push({ gate: "length", says: "too long to say in the space" });
  for (const u of ctx.under) {
    const g = shared(w, wordsOf(u), 3);
    if (g) {
      out.push({ gate: "picture", says: `repeats the footage's own words, “${g}”` });
      break;
    }
  }
  const opening = w.slice(0, 2).join(" ");
  if (w.length >= 2 && ctx.others.slice(-OPENINGS_BACK).some((o) => wordsOf(o).slice(0, 2).join(" ") === opening)) {
    out.push({ gate: "opening", says: `starts the way another line does, “${opening}”` });
  }
  for (const o of ctx.others) {
    const g = shared(w, wordsOf(o), 4);
    if (g) {
      out.push({ gate: "repeat", says: `repeats another line, “${g}”` });
      break;
    }
  }
  const marker = teaserMarkers(text)[0];
  if (marker) out.push({ gate: "teaser", says: `“${marker.found}”: ${marker.why}` });
  return out;
}

export interface Picked {
  line: string;
  /** Why it may stand, as the research's rule words it: the count, the time, the space. */
  reason: string;
}

const NUMBER = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve"];
const tenth = (s: number) => (Math.round(s * 10) / 10).toFixed(1);

/** What is said of a line that passed. */
export function passReason(line: string, ctx: GateContext): string {
  const n = wordsOf(line).length;
  const count = n < NUMBER.length ? NUMBER[n] : String(n);
  return `${count} word${n === 1 ? "" : "s"}, about ${tenth(spokenSeconds(line, ctx.wpm ?? PACE_WPM))} seconds, in a ${Math.round(ctx.slotS)}-second space. It repeats nothing the footage says.`;
}

/**
 * The first candidate that passes every gate, or what each one failed. The
 * research picks the survivor the receipt judge rates highest; with no judge
 * here it is the first, which is the order the writer gave them in.
 */
export function pickLine(candidates: string[], ctx: GateContext): Picked | { failures: Failure[][] } {
  const failures: Failure[][] = [];
  for (const c of candidates) {
    const line = c.trim().replace(/\s+/g, " ");
    const f = gateLine(line, ctx);
    if (!f.length) return { line, reason: passReason(line, ctx) };
    failures.push(f);
  }
  return { failures };
}

/** The gates that stopped the most candidates, said once each, most common first: what the writer is told on its second go. */
export function whatFailed(failures: Failure[][]): string[] {
  const seen = new Map<string, number>();
  for (const f of failures.flat()) seen.set(f.says, (seen.get(f.says) ?? 0) + 1);
  return [...seen.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([says]) => says);
}
