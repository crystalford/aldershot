/**
 * A TITLE CARD (decision 97): a title or a date with a moment to itself.
 *
 * The owner, 26 Dec 2026, on one in his film: "it doesnt say what it is,
 * which makes it confusing. and is the text card done?… it also says 4 seconds
 * of quiet… it's plain and should be professional." The storyboard counted it
 * as a shot with no picture until somebody approved it, though its own words
 * are all it is made of; and it was drawn as a sentence of plain type on
 * nothing, which stopped the film dead for its length.
 *
 * So a card nobody talks over is made as soon as its words are written, says
 * what it is wherever it is shown, and is set over the film: the clip it comes
 * before, running up to where that clip starts, or, at a section's end, the
 * clip before it, running on. With no clip on either side it is on its own.
 *
 * PURE. The drawing is the film's one drawing code (src/sketch.ts, "title"),
 * so the page and the finished file set it the same.
 */
import type { ComputedBlock } from "./film-plan.ts";
import type { PlayShot } from "./film-player.ts";
import { drawingMarks, FH, FW, stillAt, type Shown } from "./sketch.ts";

export interface TitleWords { title: string; sub: string }

/** The longest first sentence that is a title with more under it, rather than one sentence of several. */
const TITLE_MOST = 44;

/**
 * The words on it: the title, and the smaller line under it. Written
 * "Title / smaller line", or as a short first sentence and what follows it
 * ("29 October 2026. Six days earlier").
 */
export function titleWords(what: string): TitleWords {
  const t = String(what || "").replace(/^(?:Title|End card): /i, "").replace(/\s+/g, " ").trim();
  const cut = /^(.+?)\s+\/\s+(.+)$/.exec(t);
  if (cut) return { title: cut[1], sub: cut[2] };
  const first = /^(.{2,}?[^\s.])\.\s+(\S.*)$/.exec(t);
  if (first && first[1].length <= TITLE_MOST) return { title: first[1], sub: first[2].replace(/([^.])\.$/, "$1") };
  return { title: t.replace(/([^.])\.$/, "$1"), sub: "" };
}

/** A card with the screen to itself: nobody talks over it. One under a line is a picture of that line, and waits for an eye as any drawing does. */
export const isTitleCard = (b: Pick<ComputedBlock, "picture" | "sound">): boolean => b.picture.kind === "card" && (b.sound.mode === "breathe" || b.sound.mode === "silence");

export const titleDrawing = (what: string, over: boolean): Shown => ({ design: "title", words: { ...titleWords(what), over: over ? "yes" : "" } });

/** The words as one picture with nothing behind them but the fall-off they are read against: what is laid over the clip. */
export const titleOver = (what: string, dur: number): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${FW} ${FH}" width="${FW}" height="${FH}" style="display:block;width:100%;height:100%">${drawingMarks(titleDrawing(what, true), stillAt(dur), dur)}</svg>`;

/** Whether a shot has a video of its own that can run on under words. */
const runs = (s: PlayShot | undefined, section: string): s is PlayShot & { clip: NonNullable<PlayShot["clip"]> } => Boolean(s && s.section === section && s.look === "clip" && s.clip && !s.title && !s.scene && !s.clip.view);

/**
 * The cards of a film as they play, each over the film where there is a clip
 * beside it. Silent, whatever the clip is.
 */
export function withTitles(shots: PlayShot[], cards: ReadonlySet<string>): PlayShot[] {
  return shots.map((s, k) => {
    if (!cards.has(`${s.section}:${s.shot - 1}`) || s.scene) return s;
    const after = shots[k + 1], before = shots[k - 1];
    /* What it introduces comes first: a date is over the day it names, never over the one before it. */
    const clip = runs(after, s.section)
      ? { ...after.clip, fromS: Math.max(0, after.clip.fromS - s.dur) }
      : runs(before, s.section)
        ? { ...before.clip, fromS: before.clip.fromS + before.dur }
        : null;
    if (!clip) return s;
    const { tillS: _till, ...quiet } = clip;
    return { ...s, look: "clip", drawing: null, title: titleOver(s.what, s.dur), clip: { ...quiet, sound: false }, by: (runs(after, s.section) ? after : before).by };
  });
}

/** The words in a frame are the film's own, never the page's copy: each marked as such. */
export const dataWords = (svg: string): string => svg.replace(/<(text|tspan)\b(?![^>]*\bdata-content\b)/g, "<$1 data-content");
