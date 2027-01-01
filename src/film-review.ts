/**
 * READ IT THROUGH — the research's review queue
 * (docs/research/raw/pass-4-choosing-and-composing.md, Question 4):
 *
 *   "a queue grouped by beat and sorted by risk: (1) lines characterising a
 *    named person, (2) lines whose receipt is Worth a look or Long shot,
 *    (3) hand-edited lines, (4) lines changed since last read, (5) the
 *    rest. … Progress is counted in lines read and split into sittings of
 *    60 to 100."
 *
 * A film's lines, the ones most worth a person's eye first, with the
 * reason each is where it is (invariant 3: a reason, and no score). A line
 * is read when the person says so, and what they read is kept beside the
 * mark: a line whose words have changed since is unread again, and says
 * that it changed.
 *
 * HOW EACH TIER IS TOLD, all of it counted and none of it a model:
 *
 *  1 names someone — two or more capitalised words in a row ("Dave
 *    Marsh"), and after that either of those words alone ("Marsh said").
 *    The research's tier is lines CHARACTERISING a person; code can tell
 *    that a line names one and cannot tell what it says about them, so
 *    this is wider than the research's and errs toward reading more
 *    first. It also catches a two-word place. The reason names the words
 *    it went by, so a wrong guess is seen for what it is.
 *  2 a claim that rests on little — a line marked as a claim with nothing
 *    behind it, or with a source its person called secondary or
 *    attributed (src/film-claims.ts). The film room has no Strong / Worth
 *    a look / Long shot for a receipt; this is what it has in its place.
 *  3 rewritten by hand — a shot rule that is on and carries a line.
 *  4 changed since it was read.
 *  5 the rest, in film order.
 *
 * Sorted by tier and then by the film's order, so reading only the top is
 * reading what matters ("one sitting if only the risk tiers are read");
 * each line says its scene, and lines of one scene that fall together sit
 * under its name.
 *
 * PURE. Kept in film_reads (src/film-review-store.ts); drawn by the Script
 * lens (src/ui/pages/film-review.ts).
 */

import { hasWords } from "./film-plan.ts";
import type { Claim } from "./film-claims.ts";
import type { BlockRef } from "./film-needs.ts";
import type { ComputedFilm, SectionRule } from "./film-plan.ts";

/** A sitting is 60 to 100 lines; this is the middle, until Experiment 5 says otherwise. */
export const SITTING_LINES = 80;

export const TIERS = ["person", "receipt", "yours", "changed", "rest"] as const;
export type Tier = (typeof TIERS)[number];

export interface ReviewLine {
  ref: BlockRef;
  scene: string;
  sceneN: number;
  startS: number;
  text: string;
  tier: Tier;
  /** Why it is where it is, as a sentence. Empty for the rest. */
  why: string;
}

const key = (r: BlockRef) => `${r.section}:${r.i}`;

/* Capitalised words that open no name: the days, the months, and the words a sentence starts with. */
const NOT_NAMES = new Set(
  "Monday Tuesday Wednesday Thursday Friday Saturday Sunday January February March April May June July August September October November December The A An And But Or So If It He She We They You I In On At By For From To Of With When Then There This That These Those What Why How Who Where My Our His Her Their Your Its No Not Yes Is Was Are Were Do Did Does Mr Mrs Ms Dr".split(" "),
);
/* A capitalised word, whole: "Marsh", "O'Neil", "Mary-Ann". Never the tail of an acronym. */
const WORD = /(?<![A-Za-z'’-])[A-Z][a-z]*(?:['’-][A-Za-z]+)*(?![A-Za-z])/;
const RUN = new RegExp(`${WORD.source}(?: ${WORD.source})+`, "g");

/** The names a line spells out in full: runs of two or more capitalised words, with any leading word that opens no name taken off. */
export function fullNames(text: string): string[] {
  const out: string[] = [];
  for (const m of text.match(RUN) ?? []) {
    const words = m.split(" ");
    while (words.length && NOT_NAMES.has(words[0]!)) words.shift();
    while (words.length && NOT_NAMES.has(words[words.length - 1]!)) words.pop();
    if (words.length >= 2 && !words.some((w) => NOT_NAMES.has(w))) out.push(words.join(" "));
  }
  return out;
}

/** The first name a line uses: one spelled out in it, or one word of a name the script spells out somewhere. */
export function nameIn(text: string, known: ReadonlySet<string>): string | null {
  const full = fullNames(text)[0];
  if (full) return full;
  for (const w of text.match(new RegExp(WORD.source, "g")) ?? []) if (known.has(w)) return w;
  return null;
}

const RESTS: Record<string, string> = { secondary: "It claims something, and its source is secondary only.", attributed: "It claims something, and rests on someone saying so." };

export interface Review {
  /** Unread, the order to read them in. */
  left: ReviewLine[];
  /** Read, and unchanged since, in film order. */
  read: ReviewLine[];
}

/**
 * @param reads what the person last said they read of each line, by "section:shot". A line taken back is absent.
 */
export function reviewQueue(film: ComputedFilm, claims: Claim[], rules: SectionRule[], reads: ReadonlyMap<string, string>): Review {
  const lines: Array<Omit<ReviewLine, "tier" | "why">> = [];
  for (const s of film.sections) {
    s.blocks.forEach((b, i) => {
      if (!hasWords(b) || !b.sound.text.trim()) return;
      lines.push({ ref: { section: s.id, i }, scene: s.title, sceneN: s.n, startS: b.startS, text: b.sound.text });
    });
  }
  const known = new Set(lines.flatMap((l) => fullNames(l.text)).flatMap((n) => n.split(" ")));
  const claim = new Map(claims.map((c) => [key(c.ref), c]));
  const yours = new Set(rules.filter((r) => r.on && r.line !== undefined && r.block !== undefined).map((r) => `${r.section}:${r.block}`));
  const left: ReviewLine[] = [], read: ReviewLine[] = [];
  for (const l of lines) {
    const k = key(l.ref), was = reads.get(k);
    const name = nameIn(l.text, known), c = claim.get(k);
    const weak = c ? (!c.receipt ? "It claims something, and nothing backs it." : RESTS[c.receipt.standing ?? ""] ?? null) : null;
    const [tier, why]: [Tier, string] = name
      ? ["person", `It names ${name}.`]
      : weak
        ? ["receipt", weak]
        : yours.has(k)
          ? ["yours", "You rewrote this line."]
          : was !== undefined && was !== l.text
            ? ["changed", "It has changed since you read it."]
            : ["rest", ""];
    /* Read, and the words are the ones that were read. A changed line is unread whatever tier it is in, and says so. */
    if (was === l.text) read.push({ ...l, tier, why });
    else left.push({ ...l, tier, why: was !== undefined && tier !== "changed" ? `${why} It has changed since you read it.`.trim() : why });
  }
  left.sort((a, b) => TIERS.indexOf(a.tier) - TIERS.indexOf(b.tier) || a.startS - b.startS);
  return { left, read };
}

const n = (k: number, one: string, many: string) => (k === 1 ? `1 ${one}` : `${k} ${many}`);

/** Where the read-through stands, counted in lines and sittings. */
export function reviewSays(r: Review): { count: string; sittings: string } {
  const total = r.left.length + r.read.length;
  const first = r.left.filter((l) => l.tier !== "rest").length;
  const sits = Math.ceil(r.left.length / SITTING_LINES);
  return {
    count: `${r.read.length} of ${n(total, "line", "lines")} read`,
    sittings: !r.left.length
      ? "Every line is read as it now stands."
      : `${n(r.left.length, "line", "lines")} left, about ${n(sits, "sitting", "sittings")}.${first ? ` ${n(first, "comes", "come")} first for a reason, said under each.` : ""}`,
  };
}

/** The lines that name someone and are still to read: what "read every line that names someone" holds a film for. */
export const unreadNames = (r: Review): number => r.left.filter((l) => l.tier === "person").length;

/** Why a film held by that rule isn't going out, and when it will. */
export const heldSays = (k: number): string =>
  `${n(k, "line that names someone is", "lines that name someone are")} still to read. This video can’t be rendered or exported until ${k === 1 ? "it is" : "they are"}: that is a rule of this video, and it can be switched off under Rules.`;

/** The same, where a button would have been: the whole reason is in the check beside it. */
export const HELD_SHORT = "Held until the lines that name someone are read.";
