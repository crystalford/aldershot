/**
 * THE SAME MOMENT IN THEIR OWN VIDEO (decision 173).
 *
 * The owner, 29 Dec 2026: "find the original: a clip from somebody else's
 * upload, matched to the same moment in the person's own videos".
 *
 * A film about somebody is mostly made from other people's uploads of them:
 * a compilation, a reply to it, with a face in the corner and a name across
 * the bottom. The clean one is in their own video, and finding it meant
 * watching for it.
 *
 * IT IS FOUND BY WHAT IS SAID. Both videos have captions, made from the same
 * voice, so a stretch of one is in the other nearly word for word. Runs of
 * words that are in both are strung together in order, and where each is said
 * in the two videos gives the time in the original: nobody writes one, no
 * model is asked (invariant 2) and it costs nothing.
 *
 * WHAT WAS LEFT OUT. Between two runs the original can go on for longer than
 * the copy does. Then something was cut out of the copy, and it is said, with
 * the words that went: somebody using a clip of a person should know that it
 * isn't all of what they said there.
 *
 * WHAT IT CAN'T TELL. Somebody who says the same thing every day says it in
 * every video. Words said at another pace are another time of saying them, and
 * a few words prove little, so those are said to be less sure and both are
 * there to be played. Nothing changes in a film until a person presses.
 */
import type { Line } from "./film-hunt.ts";
import { cue, pieces } from "./film-edge.ts";
import { cropSays, tenths } from "./film-cues.ts";
import { root, tells } from "./said-by-year.ts";
import { videoKey } from "./video-about.ts";

/** A word as it is heard: as written, as matched, and when. */
export interface Heard { w: string; k: string; s: number; e: number }
const FILLERS = new Set(["um", "uh", "uhm", "erm", "hmm", "mm"]);
/** Captions as words, each at its share of its line's time, which is as near as captions say. What isn't said ("[Music]", ">>") is left out. */
export function heardIn(lines: readonly Line[], from = -Infinity, till = Infinity): Heard[] {
  const out: Heard[] = [];
  for (const l of lines) {
    if (l.e <= from || l.s >= till) continue;
    const ws = l.t.replace(/\[[^\]]*\]/g, " ").split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)), one = (l.e - l.s) / Math.max(1, ws.length);
    ws.forEach((w, i) => { const k = root(w), s = l.s + one * i; if (k && !FILLERS.has(k) && s + one / 2 > from && s + one / 2 < till) out.push({ w, k, s, e: s + one }); });
  }
  return out;
}

/** Where every two words together are in a video. Made once for each, however many clips are looked for in it. */
export interface Spoken { words: Heard[]; pairs: Map<string, number[]> }
export function spoken(lines: readonly Line[]): Spoken {
  const words = heardIn(lines), pairs = new Map<string, number[]>();
  for (let j = 0; j + 1 < words.length; j++) { const k = `${words[j].k} ${words[j + 1].k}`, at = pairs.get(k); if (at) at.push(j); else pairs.set(k, [j]); }
  return { words, pairs };
}

export interface LeftOut { /** Where in the original it is, and how long. */ atS: number; secs: number; words: string }
export interface Same {
  from: number; till: number;
  /** How much of the clip's words are there, from 0 to 1, and how many. Never shown: it is what "less sure" is worked out from. */
  share: number; matched: number;
  /** Said at the same pace in both, as one recording is. */
  steady: boolean;
  /** What the copy leaves out of the middle. */
  left: LeftOut[];
  /** The words of the original, over the same stretch. */
  words: string;
}
/** The fewest words a clip can be known by, the fewest of them that say something, how many have to be there, and the most words of a clip that are looked for. */
export const LEAST_WORDS = 8, LEAST_TELLING = 3, LEAST_SHARE = 0.5, MOST_WORDS = 500;
/** How far past the place where most of it is, in words, more of it is looked for: about three minutes of talk. */
const AROUND = 500;
/** What jumping to another place in the video has to be worth, in pairs of words said there and nowhere else: a word heard differently, and a stretch left out. A pair that is said all the time is worth little, or talk about the same things would be strung together out of its "and then I". */
const NEAR_JUMP = 0.3, FAR_JUMP = 2.5;
/** Seconds the two can drift apart in one run of words before it isn't the same recording, and seconds between two runs before something was left out. */
const DRIFT_S = 1.6, LEFT_S = 2;
const r1 = (n: number): number => Math.round(n * 10) / 10;
const median = (all: number[]): number => { const s = [...all].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

/** Whether a clip has enough said in it to be found by. */
export const enoughSaid = (part: readonly Heard[]): boolean => part.length >= LEAST_WORDS && tells(part.map((p) => p.w).join(" ")).length >= LEAST_TELLING;

/** Where in a video a clip's words are said, or null. `from` and `till` are the clip's own part of its own video. */
export function sameWords(clip: readonly Heard[], from: number, till: number, video: Spoken): Same | null {
  const part = clip.slice(0, MOST_WORDS), all = video.words, n = part.length;
  if (!enoughSaid(part)) return null;
  const hits: Hit[] = [], room = Math.max(40, n), count = new Map<number, Set<number>>();
  for (let i = 0; i + 1 < n; i++) {
    const at = video.pairs.get(`${part[i].k} ${part[i + 1].k}`) ?? [];
    for (const j of at) { hits.push({ i, j, is: 1 / (1 + Math.log(at.length)) }); const b = Math.floor(j / room); (count.get(b) ?? count.set(b, new Set()).get(b)!).add(i); }
  }
  /* The few places that have the most of it, two rooms side by side so that one that straddles them isn't missed. */
  const places = [...count.keys()].flatMap((b) => [b, b - 1]).map((b) => ({ b, n: new Set([...(count.get(b) ?? []), ...(count.get(b + 1) ?? [])]).size })).sort((a, b) => b.n - a.n || a.b - b.b), tried: number[] = [];
  let best: Same | null = null;
  for (const p of places) {
    if (tried.length >= 4 || p.n < 3) break;
    if (tried.some((t) => Math.abs(t - p.b) < 2)) continue;
    tried.push(p.b);
    const lo = p.b * room - AROUND, hi = (p.b + 2) * room + AROUND, one = strung(hits.filter((h) => h.j >= lo && h.j < hi)), found = one.length ? read(one, part, all, from, till) : null;
    if (found && (!best || better(found, best) < 0)) best = found;
  }
  return best;
}
/** The likelier of two first: one recording before another time of saying it, and then the one with more of it. */
export const better = (a: Pick<Same, "steady" | "share">, b: Pick<Same, "steady" | "share">): number => Number(b.steady) - Number(a.steady) || b.share - a.share;

interface Hit { i: number; j: number; /** What it is worth: 1 for a pair said once in the video, less for one said often. */ is: number }
/** The longest string of words that are in both in the same order. A step to another place costs more than two pairs of words, so one stray phrase isn't worth going for. */
function strung(hits: Hit[]): Hit[] {
  const some = hits.sort((a, b) => a.i - b.i || a.j - b.j).slice(0, 4000), f = new Float64Array(some.length), was = new Int32Array(some.length).fill(-1);
  let top = -1;
  for (let h = 0; h < some.length; h++) {
    f[h] = some[h].is;
    for (let g = h - 1; g >= 0; g--) {
      if (some[g].i >= some[h].i || some[g].j >= some[h].j) continue;
      const off = Math.abs(some[h].j - some[h].i - (some[g].j - some[g].i)), v = f[g] + some[h].is - (off === 0 ? 0 : off <= 3 ? NEAR_JUMP : FAR_JUMP);
      if (v > f[h]) { f[h] = v; was[h] = g; }
    }
    if (top < 0 || f[h] > f[top]) top = h;
  }
  const out: Hit[] = [];
  for (let h = top; h >= 0; h = was[h]) out.push(some[h]);
  return out.reverse();
}

function read(chain: Array<{ i: number; j: number }>, part: readonly Heard[], all: readonly Heard[], from: number, till: number): Same | null {
  const at = new Map<number, number>();
  for (const h of chain) { at.set(h.i, h.j); at.set(h.i + 1, h.j + 1); }
  const words = [...at].sort((a, b) => a[0] - b[0]).map(([i, j]) => ({ i, j, shift: all[j].s - part[i].s })), share = words.length / part.length;
  if (words.length < LEAST_WORDS - 1 || share < LEAST_SHARE || tells(words.map((w) => part[w.i].w).join(" ")).length < LEAST_TELLING) return null;
  /* Runs: words that follow one another in both, give or take one that was heard differently. */
  const runs: Array<typeof words> = [];
  for (const w of words) { const run = runs.at(-1), last = run?.at(-1); if (last && Math.abs(w.j - w.i - (last.j - last.i)) <= 3 && Math.abs(w.shift - last.shift) < LEFT_S) run!.push(w); else runs.push([w]); }
  const left: LeftOut[] = [];
  let steady = true;
  for (let k = 0; k < runs.length; k++) {
    const run = runs[k], third = Math.max(1, Math.ceil(run.length / 3)), before = runs[k - 1];
    if (run.length >= 6 && Math.abs(median(run.slice(-third).map((w) => w.shift)) - median(run.slice(0, third).map((w) => w.shift))) > DRIFT_S) steady = false;
    if (!before) continue;
    const a = before.at(-1)!, b = run[0], secs = median(run.slice(0, 6).map((w) => w.shift)) - median(before.slice(-6).map((w) => w.shift)), gone = all.slice(a.j + 1, b.j);
    /* As many words more in the original as there are seconds more, near enough: a pause in one of them isn't something left out. */
    if (secs >= LEFT_S && gone.length - (b.i - a.i - 1) >= Math.max(3, secs * 0.5)) left.push({ atS: r1(all[a.j].e), secs: r1(secs), words: gone.map((g) => g.w).join(" ") });
    /* The same words with the time between them stretched or shut, and nothing said in it, is another time of saying them. */
    else if (secs <= -LEFT_S && b.i - a.i - 1 < 3) steady = false;
  }
  const first = runs[0].slice(0, 8), last = runs.at(-1)!.slice(-8), start = Math.max(0, from + median(first.map((w) => w.shift))), end = Math.max(start + 0.5, till + median(last.map((w) => w.shift)));
  return { from: r1(start), till: r1(end), share, matched: words.length, steady, left, words: all.filter((w) => w.s + (w.e - w.s) / 2 > start && w.s + (w.e - w.s) / 2 < end).map((w) => w.w).join(" ").slice(0, 1200) };
}

/** Sure enough to stop looking. */
export const sure = (s: Pick<Same, "steady" | "share" | "matched">): boolean => s.steady && ((s.share >= 0.7 && s.matched >= 12) || s.matched >= 30);

// ── looking on their channel ────────────────────────────────────────────

/** Somebody's YouTube channel as their page has it: "channel/UC…" or "@name". Null for anything else. */
export function channelKey(said: string | null | undefined): string | null {
  const s = (said ?? "").trim(), m = /^(?:https?:\/\/)?(?:www\.|m\.)?youtube\.com\/(channel\/UC[\w-]{22}|@[\w.·-]{3,30})(?:[/?#].*)?$/i.exec(s) ?? /^(@[\w.·-]{3,30})$/.exec(s);
  return m ? m[1] : null;
}
/** What to look for among their videos: the words of the copy's title, and the words of the clip that say the most, in the order they are said. */
export function asksFor(title: string | null, clip: readonly Heard[], names: readonly string[]): string[] {
  const drop = new Set(names.flatMap((n) => n.split(/[^\p{L}\p{N}]+/u).map(root))), good = (all: string[]): string[] => { const seen = new Set<string>(); return all.filter((w) => { const k = root(w); return k.length > 2 && !drop.has(k) && tells(`${w} zzz`).length > 1 && !seen.has(k) && Boolean(seen.add(k)); }); };
  const from = good((title ?? "").split(/[^\p{L}\p{N}'’]+/u)).slice(0, 7), all = good(clip.map((c) => c.w.replace(/[^\p{L}\p{N}'’-]+/gu, ""))), long = new Set([...all].sort((a, b) => b.length - a.length).slice(0, 6));
  return [...new Set([from.join(" "), all.filter((w) => long.has(w)).join(" ")])].filter((a) => a.length > 2);
}

// ── put in the film ─────────────────────────────────────────────────────

const PART = /^\d{1,3}(?::\d{1,2}){1,2}(?:\.\d{1,2})?(?:-\d{1,3}(?::\d{1,2}){1,2}(?:\.\d{1,2})?)?$/;
/** Something pointed at a place in the picture. The original is laid out another way, so it would point at nothing. */
const PLACED = /^\[(?:ring|circle|arrow|label)\s*:\s*\d/i;
/**
 * A shot's part of the script with one clip of it taken from the original:
 * its link, its time and whose it is. What was only right for the copy's
 * picture goes: the piece it was cropped to, and anything pointing at a place
 * in it. Null when that clip isn't in it.
 */
export function relinked(part: string, was: { url: string; from: number; who?: string; crop?: readonly number[] }, now: { url: string; from: number; till: number; who: string | null }): string | null {
  const video = videoKey(was.url);
  let done = false;
  const L = part.split("\n").map((line) => {
    if (done || !/^\[[a-z ]+:.*https?:\/\//i.test(line)) return line;
    const P = pieces(line), u = P.findIndex((p) => /^https?:/i.test(p)), t = P.findIndex((p) => PART.test(p)), clock = (x: string): number => x.split(":").reduce((n, p) => n * 60 + Number(p), 0);
    if (u < 0 || videoKey(P[u]) !== video || Math.abs((t < 0 ? 0 : clock(P[t].split("-")[0])) - was.from) > 0.06) return line;
    done = true;
    const ends = t >= 0 && P[t].includes("-"), time = `${tenths(now.from)}${ends ? `-${tenths(now.till)}` : ""}`, crop = was.crop ? cropSays(was.crop as never) : null;
    P[u] = now.url;
    if (t >= 0) P[t] = time; else P.splice(u + 1, 0, time);
    const who = was.who ? P.indexOf(was.who, u) : -1;
    if (now.who) { if (who >= 0) P[who] = now.who.replace(/[[\]|]/g, " ").trim(); else P.splice((t >= 0 ? t : u + 1) + 1, 0, now.who.replace(/[[\]|]/g, " ").trim()); }
    return cue(line, P.filter((p) => p !== crop));
  });
  return done ? L.filter((l) => !PLACED.test(l)).join("\n") : null;
}
