/**
 * THE QUIET IN THE MIDDLE OF WHAT SOMEBODY SAYS (decision 257).
 *
 * The owner's list, 1 Jan 2027: "Offer to trim silent gaps inside a clip." A
 * man on a stream looks away at his chat between two sentences, and a quote of
 * him has two seconds of nothing in it.
 *
 * ONLY THE QUIET GOES. Somebody else's words are never taken out of the middle
 * of what they said (src/film-trim.ts says why), so a gap is offered only
 * where it lies between two words that have both been found in the sound, and
 * every word is still there afterwards, in the order it was said.
 *
 * IT BECOMES TWO SHOTS, each its own part of the video, the second a little
 * closer. Cut from a man to the same man in the same frame and he jumps; cut
 * closer and it is an edit.
 *
 * OFFERED AND NEVER DONE. A pause can be the best thing in a clip, and
 * nothing that measures it can tell.
 */
import { clipsOfFind } from "./film-crew.ts";
import { clipOf, isPhoto, type FilmClip } from "./film-clips.ts";
import { quoteWords } from "./clip-words.ts";
import type { BlockRef } from "./film-needs.ts";
import type { FilmNow } from "./film-store.ts";
import { tenths } from "./film-cues.ts";
import { placeOf } from "./film-over.ts";
import { partsOf } from "./film-write.ts";

/** A quiet this long is worth offering, and this much of it stays on either side: nobody goes from word to word with nothing between. */
export const GAP_LEAST_S = 1, GAP_AIR_S = 0.15;
/** How much of the frame the closer one shows. */
const CLOSER = 0.84;

export interface Gap { /** The quiet, in seconds into the clip's file. */ from: number; to: number; /** How many of the quote's words come before it. */ words: number }

/** The long quiets between words in what a clip plays. None where nobody has found its words, or measured its sound. */
export function gapsIn(c: FilmClip, text: string, durS: number): Gap[] {
  const heard = c.words?.heard;
  if (!c.ownSound || isPhoto(c) || !c.quiet || !heard || c.words!.guess || heard.length !== quoteWords(text).length || c.look?.again || c.look?.cutin) return [];
  const a = c.fromMs / 1000, z = a + (c.look?.stop ?? durS), out: Gap[] = [];
  for (const [from, to] of c.quiet) {
    if (to - from < GAP_LEAST_S || from < a || to > z) continue;
    const words = heard.findIndex((t) => t !== null && t >= to - 0.1);
    /* The words either side of it, both found: without them nobody knows which of them it falls between. */
    if (words < 1 || heard[words - 1] === null || heard[words - 1]! >= from) continue;
    out.push({ from, to, words });
  }
  return out;
}
/** How much of it would go. */
export const gapSecs = (g: readonly Gap[]): number => Math.round(g.reduce((n, x) => n + x.to - x.from - 2 * GAP_AIR_S, 0) * 10) / 10;

/** A line in two at one of its words, as it is written. Null where a word as written is several as said and the cut falls inside it. */
function halves(text: string, words: number): [string, string] | null {
  const raw = text.split(/\s+/).filter(Boolean);
  for (let i = 1; i < raw.length; i++) if (quoteWords(raw.slice(0, i).join(" ")).length === words) {
    /* A dash on its own stays with what was said before it. */
    while (i < raw.length - 1 && !quoteWords(raw[i]!).length) i++;
    return [raw.slice(0, i).join(" "), raw.slice(i).join(" ")];
  }
  return null;
}
const CROP = /\|\s*crop (\d+(?:\.\d+)?) (\d+(?:\.\d+)?) (\d+(?:\.\d+)?) (\d+(?:\.\d+)?)\s*(?=[|\]])/i;
/** The same picture a little closer, on its middle and toward the top of it, where a face is. */
function closer(cue: string): string {
  const m = CROP.exec(cue), [l, t, r, b] = m ? m.slice(1, 5).map(Number) as [number, number, number, number] : [0, 0, 100, 100], w = (r - l) * CLOSER, h = (b - t) * CLOSER, x = l + (r - l - w) / 2, y = t + (b - t - h) * 0.3;
  const said = `| crop ${[x, y, x + w, y + h].map((n) => Math.round(n)).join(" ")} `;
  return m ? cue.replace(CROP, said) : cue.replace(/\|\s*own sound\s*\]$/i, `${said}| own sound]`);
}

/** A cut in what somebody says: after how many of its words, and where in the file the first piece stops and the next one starts. */
export interface CutAt { words: number; stop: number; go: number }
/**
 * A heard clip's part of the script in pieces, each with its own words and its
 * own part of the video. Null where it can't be: its words aren't placed, a
 * cut falls inside one, or there is more on the shot than can be shared out.
 */
export function splitQuote(now: Pick<FilmNow, "film" | "rules" | "clips" | "finds">, ref: BlockRef, cuts: readonly CutAt[], /** Every other piece closer, where nothing comes between two of them. */ nearer: boolean): { find: string; pieces: string[] } | null {
  const b = now.film.sections.find((s) => s.id === ref.section)?.blocks[ref.i], c = clipOf(now.clips, ref), find = now.finds.filter((f) => f.ref.section === ref.section && f.ref.i === ref.i).at(-1), part = partsOf(now).find((p) => p.section === ref.section && p.i === ref.i)?.text;
  if (!b || !c?.words || !find || !part || b.sound.mode !== "sync") return null;
  const lines = part.split("\n"), clip = lines.findIndex((l) => /^\[clip:/i.test(l)), told = clipsOfFind(find);
  if (clip < 1 || told.length !== 1) return null;
  const quote = lines.slice(0, clip).filter((l) => !l.startsWith("[")).join(" ").replace(/^["“\s]+|["”\s]+$/g, ""), others = lines.filter((l, k) => k !== clip && l.startsWith("["));
  const spans = /\|\s*(?:\d+:)?\d+:\d{2}(?:\.\d+)?\s*[-–]\s*(?:\d+:)?\d+:\d{2}(?:\.\d+)?\s*(?=[|\]])/;
  if (!spans.test(lines[clip]!)) return null;
  /* A moment of the file, in the video's own time, which is what a script says. */
  const inVideo = (t: number): number => Math.round((told[0]!.startS + t - c.words!.toldMs / 1000) * 100) / 100;
  const ends = told[0]!.tillS ?? inVideo(c.fromMs / 1000 + (c.look?.stop ?? b.dur)), pieces: Array<{ words: string; from: number; to: number }> = [];
  let rest = quote, gone = 0, from = told[0]!.startS;
  for (const g of cuts) {
    const two = halves(rest, g.words - gone);
    if (!two) return null;
    pieces.push({ words: two[0], from, to: inVideo(g.stop) });
    rest = two[1]; gone = g.words; from = inVideo(g.go);
  }
  pieces.push({ words: rest, from, to: ends });
  if (pieces.some((p) => p.to - p.from < 0.4 || !p.words)) return null;
  /* What lands on a word goes with the piece that says it; staying on them goes with the last; the rest was for the shot as it came up. */
  const named = (l: string): string | undefined => /\|\s*on\s*["“]([^"”]+)/i.exec(l)?.[1] ?? /^\[\s*closer:\s*["“]([^"”]+)/i.exec(l)?.[1];
  const home = (l: string): number => { const w = named(l); return w ? Math.max(0, pieces.findIndex((p) => placeOf(p.words, w) !== null)) : /^\[\s*(?:hold|becomes the music)\b/i.test(l) ? pieces.length - 1 : 0; };
  return { find: part, pieces: pieces.map((p, k) => {
    const cue = lines[clip]!.replace(spans, `| ${tenths(p.from)}-${tenths(p.to)} `);
    return [`"${p.words}"`, nearer && k % 2 ? closer(cue) : cue, ...others.filter((l) => home(l) === k)].join("\n");
  }) };
}

/** A shot's part of the script without its quiets: each piece of the quote with its own part of the video. Null where there is nothing to take, or more on the shot than can be put on two. */
export function withoutGaps(now: Pick<FilmNow, "film" | "rules" | "clips" | "finds">, ref: BlockRef): { find: string; text: string; secs: number } | null {
  const b = now.film.sections.find((s) => s.id === ref.section)?.blocks[ref.i], c = clipOf(now.clips, ref);
  if (!b || !c || b.sound.mode !== "sync") return null;
  const gaps = gapsIn(c, b.sound.under ?? b.sound.text, b.dur), got = gaps.length ? splitQuote(now, ref, gaps.map((g) => ({ words: g.words, stop: g.from + GAP_AIR_S, go: g.to - GAP_AIR_S })), true) : null;
  return got ? { find: got.find, text: got.pieces.join("\n\n"), secs: gapSecs(gaps) } : null;
}
