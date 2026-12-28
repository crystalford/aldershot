/**
 * A CLIP THAT IS HEARD, CUT ON ITS WORDS (decision 107).
 *
 * The owner, 27 Dec 2026, of a clip that is to say "All you cared about was
 * this": "at the end of the clip … you can hear, 'while the industry is going
 * in'". The script had given it in whole seconds, he runs straight on with no
 * gap, and what we had (src/clip-quiet.ts) can only stop in a gap.
 *
 * The editors that do this well line every word up with the sound first and
 * cut between two of them. We know which words are to be heard: they are in
 * the script, in quotation marks. And the aligner for the person's own takes
 * (container/align.py) says where given words are to a fiftieth of a second,
 * on our own machine. So the quote is found in its file, with a wildcard
 * either side for whatever else is said, and the clip is heard from its first
 * word to its last.
 *
 * BETWEEN TWO WORDS THAT TOUCH there is no silence, only the join. The end is
 * put at the quietest moment near its middle, and so is a start. (Measured on
 * made-up speech: of nineteen words that touch, the middle keeps the most of
 * the word that is wanted and lets the least of the other one through.) Where there is a gap, the word's tail is let ring.
 *
 * A quote that isn't in the file is not forced on it. The aligner will place
 * any words over any sound; what it says honestly is how well they matched,
 * and under a floor the clip is left as it was told and the shot says so.
 *
 * The times a person typed lead to the words and never past them: one that is
 * already in the gap between the right two words is left exactly where it is.
 *
 * PURE. What the container sent, in; where the clip comes in and goes out, out.
 */

/** Said for a word the aligner has no letters for, or that isn't to be guessed: anything at all may be there. */
export const ANY = "*";

const ONES = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
/** A whole number as it is said. Null for one said more than one way: a year. */
export function numberSaid(n: number): string | null {
  if (!Number.isInteger(n) || n < 0 || n > 999_999 || (n >= 1100 && n <= 2099)) return null;
  if (n < 20) return ONES[n];
  if (n < 100) return `${TENS[Math.floor(n / 10)]}${n % 10 ? ` ${ONES[n % 10]}` : ""}`;
  if (n < 1000) return n % 100 ? null : `${ONES[n / 100]} hundred`;
  const over = numberSaid(Math.floor(n / 1000));
  return n % 1000 || !over ? null : `${over} thousand`;
}

/**
 * The words of a quote as the aligner takes them: lower case, letters only.
 * A number is spelled where there is one way to say it; a bleep, a price with
 * cents, a year and a word in another script are the wildcard.
 */
export function quoteWords(text: string): string[] {
  const out: string[] = [];
  let cut = false;
  const any = () => { if (out.at(-1) !== ANY) out.push(ANY); };
  const flat = text.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[‘’]/g, "'").replace(/\[[^\]]*\]/g, " [] ").replace(/…|\.{3,}/g, " … ").replace(/(\p{L})-(?=\p{L})/gu, "$1 ").replace(/(\d)-(?=\p{L})/gu, "$1 ");
  for (const raw of flat.split(/[\s—–]+/)) {
    if (!raw) continue;
    /* Something is left out between two parts of it, unless the dots are how it starts or ends. */
    if (raw === "…") { cut = out.length > 0; continue; }
    if (cut) { cut = false; any(); }
    if (raw === "[]") { any(); continue; }
    const num = /^\W*?(\$?)(\d{1,3}(?:,\d{3})+|\d+)(\.\d+)?(%?)\W*$/.exec(raw);
    if (num) {
      const said = num[3] ? null : numberSaid(Number(num[2].replace(/,/g, "")));
      if (!said) { any(); continue; }
      out.push(...said.split(" "), ...(num[1] ? [said === "one" ? "dollar" : "dollars"] : num[4] ? ["percent"] : []));
      continue;
    }
    if (/\d/.test(raw)) { any(); continue; }
    const w = raw.toLowerCase().replace(/[^a-z']/g, "").replace(/^'+|'+$/g, "");
    if (w) out.push(w);
    else if (/\p{L}/u.test(raw)) any();
  }
  return out;
}

/** What the container says of a quote in a stretch of a file. Seconds into the stretch. */
export interface QuoteHeard {
  /** Each word's start, end and how well it matched; null for one it couldn't place. The wildcard's own places are not among the words'. */
  words: Array<[number, number, number] | null>;
  /** When the last letter of what is said before the first word is heard, and the first letter of what is said after the last. Null where nothing is. */
  before: number | null;
  after: number | null;
  /** How loud each hundredth of a second is, in decibels, from the start of the stretch. */
  levels: number[];
}

/** Where a clip comes in and goes out for its words, in seconds into its file. A side is null where the words don't say. */
export interface WordCut { in: number | null; out: number | null; /** It goes out in the middle of somebody still talking, so nothing after it is to be heard. */ mid: boolean }

/** Under this, on average, or at either end of it, the words aren't these. The takes' own floor (src/take.ts, MATCHES_AT) is for a whole line read to order; this is speech somebody else recorded, over a game. */
export const HEARD_AT = 0.4, EDGE_AT = 0.25;
/** One word on its own is more easily heard where it isn't. */
export const ALONE_AT = 0.6;
/** Longer than this between two words is a gap. */
export const GAP_S = 0.3;
/** What is left before a first word and after a last one, where there is room. */
export const BEFORE_S = 0.08, AFTER_S = 0.18;
/** Where in the join of two words that touch each kind of cut is looked for, as parts of it from the one's end to the other's start. */
export const OUT_IN = [0.2, 0.8] as const, IN_IN = [0.25, 0.85] as const;

const r3 = (n: number): number => Math.round(n * 1000) / 1000;
const STEP = 0.01;

/** The quietest hundredth from `a` to `b`, by its middle. Each is taken with the ones beside it, so a single dip in the middle of a vowel isn't it. */
export function quietest(levels: readonly number[], a: number, b: number): number {
  const lo = Math.max(0, Math.round(a / STEP)), hi = Math.max(lo + 1, Math.round(b / STEP));
  let at = Math.min(lo, levels.length - 1), least = Infinity;
  for (let i = lo; i < Math.min(hi, levels.length); i++) {
    const v = ((levels[i - 1] ?? levels[i]) + 2 * levels[i] + (levels[i + 1] ?? levels[i])) / 4;
    if (v < least) { least = v; at = i; }
  }
  return at * STEP + STEP / 2;
}

/** Null when the words aren't in it. `told` is the stretch the person gave, in the same seconds; its end may be absent. */
export function cutFor(h: QuoteHeard, words: readonly string[], told: { in: number; out: number | null }, /** It is a line cut in to answer somebody (decision 116): room somebody left either side of it is a gap in the joke, so less of it is kept. */ tight = false): WordCut | null {
  const real = h.words.flatMap((w, i) => (w && words[i] !== ANY ? [{ s: w[0], e: w[1], p: w[2], i }] : []));
  if (real.length < Math.min(2, words.length)) return null;
  const mean = (xs: typeof real): number => xs.reduce((n, x) => n + x.p, 0) / Math.max(1, xs.length);
  if (!real.length || mean(real) < (real.length === 1 ? ALONE_AT : HEARD_AT)) return null;
  const starts = words[0] !== ANY && real[0].i === 0 && mean(real.slice(0, 2)) >= EDGE_AT, ends = words.at(-1) !== ANY && real.at(-1)!.i === words.length - 1 && mean(real.slice(-2)) >= EDGE_AT;
  if (!starts && !ends) return null;
  const end = h.levels.length * STEP;
  let come: number | null = null, go: number | null = null, mid = false;
  if (starts) {
    const s = real[0].s, p = h.before === null ? 0 : Math.min(h.before, s), gap = s - p;
    const kept = told.in > p + 0.05 && told.in <= s - 0.03 && s - told.in <= (tight ? 0.15 : 0.5);
    come = kept ? told.in : gap > GAP_S ? Math.max(p + 0.1, s - BEFORE_S - 0.04) : quietest(h.levels, p + gap * IN_IN[0], p + gap * IN_IN[1]);
    if (h.before === null && !kept) come = Math.max(0, s - BEFORE_S - 0.04);
  }
  if (ends) {
    const e = real.at(-1)!.e, n = h.after === null ? end : Math.max(h.after, e), gap = n - e;
    const kept = told.out !== null && told.out >= e + 0.08 && told.out < n - 0.06 && told.out - e <= (tight ? 0.3 : 0.7);
    go = kept ? told.out : gap > GAP_S ? Math.min(e + AFTER_S + 0.04, n - 0.08) : quietest(h.levels, e + gap * OUT_IN[0], e + gap * OUT_IN[1]);
    mid = h.after !== null && gap <= GAP_S;
  }
  if (come !== null && go !== null && go - come < 0.15) return null;
  return { in: come === null ? null : r3(come), out: go === null ? null : r3(Math.min(go, end)), mid };
}

/** Kept on the clip's row: where it is cut, and what for, so another quote, or another start, is looked for again. */
export interface KeptCut { key: string; /** The start and the length it was told, which the cut stands in for: another start typed since is the person's. */ from: number; stop: number | null; at: number; in: number | null; out: number | null; mid?: true; /** The words weren't in it. */ unheard?: true; /** When each of them starts, in seconds into the file: what else can land on a word (src/film-over.ts). */ heard?: Array<number | null> }

/** What a cut was worked out from: the words, where in the file the shot was told to start, and for how long. */
export const cutKey = (text: string, fromMs: number, stop: number | null | undefined): string => {
  const t = `${quoteWords(text).join(" ")}|${Math.round(fromMs)}|${stop ? Math.round(stop * 1000) : "-"}`;
  let h = 0x811c9dc5;
  for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(16).padStart(8, "0");
};

export function readCut(v: string | null | undefined): KeptCut | null {
  try {
    const o = JSON.parse(v || "null") as KeptCut | null, n = (x: unknown): boolean => x === null || (typeof x === "number" && Number.isFinite(x) && x >= 0);
    return o && typeof o.key === "string" && typeof o.from === "number" && typeof o.at === "number" && n(o.in) && n(o.out) ? o : null;
  } catch {
    return null;
  }
}

/** How far either side of the stretch it was told a quote is looked for. A caption is good to a second or two. */
export const LOOK_BEFORE_S = 3, LOOK_AFTER_S = 4;
/** The most of a file one quote is looked for in: a clip somebody speaks in with no end given is fetched with room for the whole thought. */
export const LOOK_MOST_S = 90;
