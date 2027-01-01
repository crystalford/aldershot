/**
 * THE SCRIPT, CHECKED BY COUNTING — the research's "code lints across the
 * whole script" (docs/research/raw/pass-4-choosing-and-composing.md,
 * Question 4). Its expected failures of a long script are "repetition
 * across distant sections and a lost thread", and "code can measure both".
 *
 * Two of its four are here, both counted, neither a model:
 *
 *  SAID TWICE — "repeated 4-grams between lines more than one beat apart":
 *  a run of four or more words that comes back in a scene that is not the
 *  same scene or the next one. Near repetition is usually meant (a
 *  callback, a list); far repetition is usually a script forgetting what
 *  it said. A run counts only with two words in it that carry something
 *  (not "it was one of the"): that bar is this build's, to keep the list
 *  to runs a person would hear.
 *
 *  STARTS THE SAME — "repeated sentence openings within ten lines": two
 *  sentences that open on the same three words, no more than ten lines
 *  apart.
 *
 * Not here: a scene whose lines never use its claim's words (a scene has a
 * question and a title, and no claim of its own to hold its lines to), and
 * a last line the judge doesn't rate as backing the film's claim (a model).
 *
 * Each is a check in the Argument's shape (src/film-argument.ts): a name,
 * a sentence, the lines it is about. Shown on the Script tab only when it
 * has found something: a check that found nothing says nothing there.
 *
 * PURE.
 */

import { hasWords } from "./film-plan.ts";
import { voiceRuns } from "./film-voices.ts";
import { shortLine, type ArgItem } from "./film-argument.ts";
import type { BlockRef } from "./film-needs.ts";
import type { ComputedFilm } from "./film-plan.ts";

export interface ScriptCheck {
  kind: "echo" | "opening" | "voices";
  name: string;
  state: "look";
  text: string;
  items: ArgItem[];
}

/** A run is this many words or more. */
export const ECHO_WORDS = 4;
/** "More than one beat apart": the scene after next, or further. */
export const ECHO_SCENES_APART = 2;
/** An opening is a sentence's first three words. */
export const OPENING_WORDS = 3;
/** "Within ten lines." */
export const OPENING_WITHIN = 10;
/** No check lists more than this; the sentence says how many there are. */
export const LINT_SHOWS = 12;

const SMALL = new Set("a an the and or but so if of to in on at by for from with as is was are were be been it its this that these those i you he she we they my your his her our their me him them us not no do did does had has have there here then than when what which who how why just very one all out up".split(" "));

const words = (text: string) => text.toLowerCase().replace(/[’']/g, "").split(/[^a-z0-9]+/).filter(Boolean);
const carries = (run: string[]) => run.filter((w) => !SMALL.has(w)).length >= 2;

interface Line {
  ref: BlockRef;
  startS: number;
  sceneAt: number;
  sceneN: number;
  text: string;
  words: string[];
}

function linesOf(film: ComputedFilm): Line[] {
  const out: Line[] = [];
  film.sections.forEach((s, sceneAt) => {
    s.blocks.forEach((b, i) => {
      if (!hasWords(b) || !b.sound.text.trim()) return;
      out.push({ ref: { section: s.id, i }, startS: b.startS, sceneAt, sceneN: s.n, text: b.sound.text, words: words(b.sound.text) });
    });
  });
  return out;
}

/** The longest run of words two lines share, when it is long enough and carries something. */
export function sharedRun(a: string[], b: string[]): string[] | null {
  let best: string[] | null = null;
  for (let i = 0; i < a.length; i++) {
    for (let j = 0; j < b.length; j++) {
      let k = 0;
      while (i + k < a.length && j + k < b.length && a[i + k] === b[j + k]) k++;
      if (k >= ECHO_WORDS && k > (best?.length ?? 0) && carries(a.slice(i, i + k))) best = a.slice(i, i + k);
    }
  }
  return best;
}

const sentencesOf = (text: string) => text.split(/(?<=[.!?…])\s+/).map((s) => s.trim()).filter(Boolean);

/**
 * RECORDINGS ONE AFTER ANOTHER (src/film-voices.ts, `voiceRuns`): three or
 * more with nothing else heard between them. The owner, of the first film
 * told by old tapes: "it gets into a bit repetitive because now it's just
 * clip after clip of different people talking about the storm but nothing
 * else… they could be peppered in at different parts". `voiced` is the
 * shots told by a recording, as "section:i".
 */
export function voiceLints(film: ComputedFilm, voiced: ReadonlySet<string>): ScriptCheck[] {
  const runs = voiceRuns(film, voiced);
  if (!runs.length) return [];
  const most = Math.max(...runs.map((r) => r.length));
  return [{
    kind: "voices",
    name: "Recordings in a row",
    state: "look",
    text: `${runs.length === 1 ? `${most} recordings play` : `In ${runs.length} places, up to ${most} recordings play`} one after another. Put something else between them: a line of your own, or music with no words. The same voices do more spread through the video.`,
    items: runs.slice(0, LINT_SHOWS).map((r) => ({ label: shortLine(r[0]!.text), ref: r[0]!.ref, startS: r[0]!.startS, note: `the first of ${r.length}, in scene ${r[0]!.sceneN}` })),
  }];
}

export function scriptLints(film: ComputedFilm): ScriptCheck[] {
  const lines = linesOf(film);
  /* Said twice: each later line, against the earliest far-off line it echoes. */
  const echoes: ArgItem[] = [];
  for (let b = 0; b < lines.length; b++) {
    for (let a = 0; a < b; a++) {
      if (lines[b]!.sceneAt - lines[a]!.sceneAt < ECHO_SCENES_APART) continue;
      const run = sharedRun(lines[a]!.words, lines[b]!.words);
      if (!run) continue;
      echoes.push({ label: `“${run.join(" ")}”`, ref: lines[b]!.ref, startS: lines[b]!.startS, note: `also in scene ${lines[a]!.sceneN}` });
      break;
    }
  }
  /* Starts the same: each sentence, against the nearest earlier one within ten lines that opens the same way. */
  const opens: ArgItem[] = [];
  const seen: Array<{ at: number; opening: string }> = [];
  lines.forEach((l, at) => {
    let said = false;
    for (const s of sentencesOf(l.text)) {
      const w = words(s);
      if (w.length < OPENING_WORDS) continue;
      const opening = w.slice(0, OPENING_WORDS).join(" ");
      if (!said && seen.some((e) => e.opening === opening && at - e.at <= OPENING_WITHIN)) {
        opens.push({ label: shortLine(s), ref: l.ref, startS: l.startS, note: `“${opening}” again` });
        said = true;
      }
      seen.push({ at, opening });
    }
  });
  const n = (k: number, one: string, many: string) => (k === 1 ? `1 ${one}` : `${k} ${many}`);
  const more = (k: number) => (k > LINT_SHOWS ? ` The first ${LINT_SHOWS} of ${k} are here.` : "");
  const out: ScriptCheck[] = [];
  if (echoes.length)
    out.push({
      kind: "echo",
      name: "Said twice",
      state: "look",
      text: `${n(echoes.length, "line uses", "lines use")} words an earlier scene already used. Keep the one you mean, and reword the other.${more(echoes.length)}`,
      items: echoes.slice(0, LINT_SHOWS),
    });
  if (opens.length)
    out.push({
      kind: "opening",
      name: "Starts the same",
      state: "look",
      text: `${n(opens.length, "sentence starts", "sentences start")} the way one just before did. Fine when it is a pattern you mean.${more(opens.length)}`,
      items: opens.slice(0, LINT_SHOWS),
    });
  return out;
}
