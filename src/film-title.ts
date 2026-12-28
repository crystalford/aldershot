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

/** The start of a picture the size of the stage, laid over it. */
export const OVER_OPEN = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${FW} ${FH}" width="${FW}" height="${FH}" style="display:block;width:100%;height:100%">`;

/** The words as one picture with nothing behind them but the fall-off they are read against: what is laid over the clip. */
export const titleOver = (what: string, dur: number): string =>
  `${OVER_OPEN}${drawingMarks(titleDrawing(what, true), stillAt(dur), dur)}</svg>`;

/** How long the shot before a title takes to dissolve into it. */
export const TITLE_MIX_S = 0.7;

/**
 * THE TITLE COMES UP OVER THE NEXT LINE'S PICTURE, AND THE PICTURE STAYS
 * (decision 100). A title was set over the clip before it running on, his
 * mouth still going with no sound, and then cut to the first line's own clip:
 * three seconds by itself, "just strange as it cuts in and out" (the owner,
 * 26 Dec). So where the next shot is a quiet clip with enough of it, the
 * title takes that clip's first seconds and the line carries on from there:
 * one shot, under both. The clip starts earlier in its file when it can, and
 * runs further into it when it can't. Null when the file is too short.
 */
function shareWith(t: PlayShot, after: PlayShot | undefined): { from: number; next: PlayShot; clip: NonNullable<PlayShot["clip"]> } | null {
  if (!after || after.section !== t.section || after.title || after.scene || after.look === "credits") return null;
  const cut = after.montage?.cuts[0], whole = after.look === "clip" && after.clip && !after.clip.sound && !after.montage ? after.clip : null;
  const first = whole ? { src: whole.src, from: whole.fromS, durS: whole.durS, till: whole.tillS, view: whole.view, len: after.dur } : cut?.video ? { src: cut.image, from: cut.from ?? 0, durS: cut.durS ?? null, till: cut.till, view: cut.view, len: after.montage!.edges?.[1] ?? after.dur / after.montage!.cuts.length } : null;
  /* One in a part of the screen, slowed, or with something laid over it is only that: a title is not set over it, and a name covered in the shot is never seen under one. */
  if (!first || first.durS === null || first.till !== undefined || first.view?.place || first.view?.rate || (whole ? after.over : laid(cut))) return null;
  const room = first.durS - (t.dur + first.len);
  if (room < 0.05) return null;
  const from = Math.round(Math.max(0, Math.min(first.from - t.dur, room - 0.05)) * 1000) / 1000, on = Math.round((from + t.dur) * 1000) / 1000;
  const next: PlayShot = whole ? { ...after, clip: { ...whole, fromS: on } } : { ...after, montage: { ...after.montage!, cuts: after.montage!.cuts.map((c, i) => (i ? c : { ...c, from: on })) } };
  return { from, next, clip: { src: first.src, durS: first.durS, fromS: from, ...(first.view ? { view: { box: first.view.box, push: 0, ...(first.view.tone ? { tone: first.view.tone } : {}) } } : {}), sound: false } };
}

/** What a shot's picture is as it ends, for the one after it to come up through: the clip, and where its file has got to. Null when it isn't a clip, or the file stops there. */
const laid = (c: NonNullable<PlayShot["montage"]>["cuts"][number] | undefined): boolean => Boolean(c && (c.place || c.corner || c.cover));
function endOf(s: PlayShot | undefined): { src: string; from: number; view?: NonNullable<PlayShot["clip"]>["view"] } | null {
  if (!s || s.scene || s.look === "credits" || s.over) return null;
  const cut = s.montage?.cuts.at(-1);
  if (laid(cut)) return null;
  if (cut) {
    const len = s.dur - (s.montage!.edges?.at(-1) ?? (s.dur / s.montage!.cuts.length) * (s.montage!.cuts.length - 1)), from = (cut.from ?? 0) + len * (cut.view?.rate ?? 1);
    return cut.video && !cut.till && cut.durS && cut.durS >= from + TITLE_MIX_S ? { src: cut.image, from, ...(cut.view ? { view: cut.view } : {}) } : null;
  }
  const ran = s.dur * (s.clip?.view?.rate ?? 1);
  if (s.look !== "clip" || !s.clip || s.clip.tillS || !s.clip.durS || s.clip.durS < s.clip.fromS + ran + TITLE_MIX_S) return null;
  return { src: s.clip.src, from: s.clip.fromS + ran, ...(s.clip.view ? { view: s.clip.view } : {}) };
}

/** Whether a shot has a video of its own that can run on under words. */
const runs = (s: PlayShot | undefined, section: string): s is PlayShot & { clip: NonNullable<PlayShot["clip"]> } => Boolean(s && s.section === section && s.look === "clip" && s.clip && !s.title && !s.scene && !s.over && !s.clip.view);

/**
 * The cards of a film as they play, each over the film where there is a clip
 * beside it. Silent, whatever the clip is.
 */
export function withTitles(shots: PlayShot[], cards: ReadonlySet<string>, joined = false): PlayShot[] {
  const next = new Map<number, PlayShot>();
  const titled = shots.map((s, k) => {
    if (!cards.has(`${s.section}:${s.shot - 1}`) || s.scene) return s;
    const after = shots[k + 1], before = shots[k - 1];
    const share = joined ? shareWith(s, after) : null;
    if (share) {
      next.set(k + 1, share.next);
      const was = before && before.section === s.section ? endOf(before) : null;
      return { ...s, look: "clip" as const, drawing: null, title: titleOver(s.what, s.dur), clip: share.clip, by: after.by, ...(was && was.src !== share.clip.src ? { mix: { src: was.src, from: Math.round(was.from * 1000) / 1000, dur: Math.min(TITLE_MIX_S, s.dur / 2), ...(was.view ? { view: was.view } : {}) } } : {}) };
    }
    /* What it introduces comes first: a date is over the day it names, never over the one before it. */
    const clip = runs(after, s.section)
      ? { ...after.clip, fromS: Math.max(0, after.clip.fromS - s.dur) }
      : runs(before, s.section)
        ? { ...before.clip, fromS: before.clip.fromS + before.dur }
        : null;
    if (!clip) return s;
    const { tillS: _till, ...quiet } = clip;
    return { ...s, look: "clip" as const, drawing: null, title: titleOver(s.what, s.dur), clip: { ...quiet, sound: false }, by: (runs(after, s.section) ? after : before).by };
  });
  return titled.map((s, k) => next.get(k) ?? s);
}

/** The words in a frame are the film's own, never the page's copy: each marked as such. */
export const dataWords = (svg: string): string => svg.replace(/<(text|tspan)\b(?![^>]*\bdata-content\b)/g, "<$1 data-content");
