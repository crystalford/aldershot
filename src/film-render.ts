/**
 * THE FILM, RENDERED — the one thing the canvas can't do ("Rendering the
 * video is the one thing the canvas can't do", design/canvas/Start here).
 *
 * What is rendered is the player's film (src/film-player.ts, `playerShots`),
 * so the file and the page beside it can't be two different films: every
 * shot in order at the solver's length, the newest take of each recorded line
 * under it, captions burned in where the captions rule puts them, credits on
 * the picture or rolled at the end as the credits rule says.
 *
 * Each shot is one frame, drawn here as SVG and held for the shot's length by
 * the encoder (container/render.mjs, which turns SVG into pixels and does
 * nothing else to it — "graphics are code, never pixels"):
 *
 *   - a drawing, moving: the frame is sent in two halves and the drawing
 *     engine's own source with it, and the encoder draws every moment
 *     between them with the code the player draws it with (`frameParts`);
 *   - a generated picture, moving: the file itself, read from storage and
 *     set into the frame, pushed in slowly by the same `pushAt` the player
 *     moves it with — the encoder is sent that function's source and draws
 *     every moment — under the label it carries wherever it plays, which
 *     stays still on top (invariant 8: labelled so);
 *   - a title card, from its own words;
 *   - a shot nobody has made yet, faint, with what it will show, and said to
 *     be a ghost on the picture — the export check promises "they go out
 *     labelled, so nobody mistakes them for the finished film";
 *   - someone else's footage as a card saying what it shows and where it is,
 *     because nothing here downloads it (invariant 9) — credited, and "Linked,
 *     not downloaded." said on the picture;
 *   - you on camera, until you film it, as the canvas's line-drawn figure.
 *
 * A section's first shot dissolves in when the rule says so, as the player
 * does it: black over the picture, clearing.
 *
 * NOT YET: someone else's words are on the picture rather than heard,
 * because their sound is theirs and isn't fetched.
 */

import { askPieces, piecesLeft } from "./film-pieces.ts";
import { sendJob } from "./job-start.ts";
import { askSounds } from "./film-studio-run.ts";
import { askRants, rantsIn, rantsLeft, rantsOf } from "./film-rant.ts";
import { type Even, nothingLeft, soundsLeft } from "./film-studio.ts";
import { pageMarks, type PageShot } from "./film-page.ts";
import { markSvg, MARK_FONT, type DrawnMark } from "./film-mark.ts";
import { soundCarries } from "./film-joins.ts";
import type { FinishName } from "./film-finish.ts";
import { tellExport, videoIs } from "./film-exported.ts";
import { CHAPTER_S, houseAsks, housePlan, type HousePlan } from "./house.ts";
import { filmSounds } from "./film-underscore.ts";
import { plainWhy, RENDER_FAILED } from "./plain-why.ts";
import type { ComputedFilm } from "./film-plan.ts";
import { hasPicture } from "./film-needs.ts";
import { filmMusic, MUSIC_OUT_S, MUSIC_RAMP_S, musicSpans } from "./film-music.ts";
import type { Env } from "./env.ts";
import { designName, FH, FW, drawingEngine, drawingMarks, stillAt, wrap, type Shown } from "./sketch.ts";
import { shotCues } from "./film-captions.ts";
import { isLong, lookIn, madeIt, startMaking, type LongAsk, type Making, type MakingWho, type PartAsk } from "./film-long.ts";
import { filmParts, pictureAt } from "./film-parts.ts";
import { PICKED } from "./film-cutout.ts";
import { crossFrames, type CrossFrame } from "./film-cross.ts";
import { STUTTER_FRAMES, STUTTER_PLAYS } from "./film-stutter.ts";
import type { FadeAt } from "./film-fade.ts";
import { FILLS_FROM } from "./film-frame.ts";
import { layersIn, type LayerLaid } from "./film-layers.ts";
import { SOFT_WIDE, type SoftAt } from "./film-soft.ts";
import type { ToneAt } from "./film-tone.ts";
import { reelView, DISSOLVE_DEPTH, DISSOLVE_S, LOOP_HOLD_S, LOOP_TURN_S, isGenerated, playTotal, READ_DIM, readBand, stillMove, shotsNow, type PlayShot, type ReelLook, type ShotCamera } from "./film-player.ts";
import { globeEngine } from "./globe.ts";
import { depthEngine, needsDepth } from "./depth-move.ts";
import { tableEngine } from "./photo-table.ts";
import { sceneEngine, type TimedScene } from "./scene.ts";
import { filmScores, scoreEngine, type Score } from "./scene-score.ts";
import { SCENE_FACES } from "./film-staged.ts";
import { filmNow, getFilmPlan, type FilmNow } from "./film-store.ts";
import { presignGet } from "./r2sign.ts";
import { presignSource } from "./connections.ts";
import { advance, beatJob, failJob, finishJob, startJob } from "./jobs.ts";
import { Cancelled, encode, EncodeError, encoderFor, StillEncoding, type EncodeStatus } from "./encode.ts";
import { putFromResponse } from "./r2stream.ts";
import { meter } from "./usage.ts";
import { parseLoudnorm } from "./loudness.ts";
import { FONT } from "./ui/tokens.ts";
import { RAMP_LOOK, rampMarks, type RampShot } from "./film-ramp.ts";
import { BEEP_HZ, BEEP_LEVEL, BEEP_S, MONTAGE_LOOK, montageCuts, montageMarks, TORN_S, type MontageShot } from "./film-montage.ts";

const esc = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Lines of text, centred on (x, y) as a block. */
function lines(list: string[], x: number, y: number, size: number, fill: string, extra = ""): string {
  const lead = Math.round(size * 1.3);
  const top = y - ((list.length - 1) * lead) / 2;
  return list
    .map((t, k) => `<text x="${x}" y="${Math.round(top + k * lead)}" text-anchor="middle" dominant-baseline="middle" font-family="${esc(FONT.ui)}" font-size="${size}" fill="${fill}"${extra}>${esc(t)}</text>`)
    .join("");
}

/** Nothing at all: what is laid over a cut that draws everything itself. */
const CLEAR_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${FW} ${FH}" width="${FW}" height="${FH}"></svg>`;

/** The largest size a line fits the frame at with every word there. */
export function wholeLine(text: string): { rows: string[]; size: number } {
  for (let size = 40; ; size -= 2) {
    const rows = wrap(text, Math.round((30 * 40) / size));
    if (rows.length * Math.round(size * 1.3) <= FH * 0.72 || size <= 12) return { rows, size };
  }
}

const INK = "rgba(236,236,241,0.85)";
const DIM = "rgba(236,236,241,0.5)";
const FAINT = "rgba(236,236,241,0.32)";

/** The labels that go out on the picture: a shot that isn't the finished thing says what it is. */
function labelShown(s: PlayShot): boolean {
  /* A clip of the person's own is their footage: nothing is written over it. */
  if (s.look === "credits" || s.look === "hold" || s.look === "clip") return false;
  /* Nor over a photo of theirs, nor over clips cut together, which are the footage and carry their own credits. */
  if (s.photo || s.montage) return false;
  /* A generated picture says so on the picture, always. */
  if (isGenerated(s)) return true;
  /* A drawing is the finished picture — unless it is a ghost, drawn from its words before Sketch has made it. */
  /* A find drawn as what it says is somebody else's: its label stays, as a framed find's did. */
  /* A shot with no picture goes out as its own words, which need no label: they are what they are (decision 93). */
  if (s.bare) return false;
  if (s.look === "drawing") return s.faint || Boolean(s.cited && s.label && s.label !== "Checked");
  /* Someone else's shot, kept: its credit says whose it is. */
  if (s.look === "framed" && s.label === "Checked") return false;
  return Boolean(s.label);
}

/** Where a drawing's marks go in its frame: the encoder puts each moment's there. For a generated picture, where its transform goes. */
const MARKS = "\u0000marks\u0000";

/**
 * The generated pictures a film's shots use, each as a data URI by the path
 * the shot names it with (`PlayShot.image`): the render job reads them from
 * storage, because the encoder turns a frame into pixels and fetches nothing.
 */
export type Pictures = Readonly<Record<string, string>>;

/**
 * A FRAME IN TWO HALVES, either side of what moves: the same frame for every
 * moment of the shot but the part between them. For a drawing that is its
 * marks; for a generated picture it is where the camera has it (`push`,
 * `pushText`); for any other shot the second half is empty and nothing moves.
 */
export function frameParts(s: PlayShot, pictures: Pictures = {}): { prefix: string; suffix: string; drawing: Shown | null; push: boolean } {
  const [prefix, suffix = ""] = frameWith(s, pictures).split(MARKS);
  /* A motion graphic told as a speed ramp is the ramp: its drawing isn't drawn under it. */
  return { prefix, suffix, drawing: s.look === "drawing" && s.drawing && !s.ramp ? s.drawing : null, push: !s.ramp && !s.montage && !s.page && s.look === "picture" && Boolean(s.image && pictures[s.image]) };
}

/**
 * Where a still's camera has the picture at a moment, as the frame takes it:
 * the picture's transform, in the frame's own units — moved, then scaled
 * from the centre.
 */
export function pushText(c: ShotCamera, lt: number, dur: number): string {
  const t = stillMove(c.move, c.x, c.y, lt, dur);
  return `translate(${(FW / 2 + t.x * FW).toFixed(3)} ${(FH / 2 + t.y * FH).toFixed(3)}) scale(${t.k.toFixed(4)}) translate(${-FW / 2} ${-FH / 2})`;
}

/**
 * THE CAMERA, AS THE ENCODER IS SENT IT: one function of a pushed cut and a
 * moment, answering with the text that goes between the frame's two halves.
 * It is the player's `stillMove`, its own source inside, so the two can't
 * drift, and it writes what `pushText` writes (a test holds the two
 * together). It takes the whole cut — its move, the point a punch lands on,
 * its length — so the encoder knows nothing about moves.
 */
export const pushSource = (): string =>
  `(function () { var stillMove = ${stillMove.toString()}; var rampMarks = ${rampMarks.toString()}; var montageMarks = ${montageMarks.toString()}; var pageMarks = ${pageMarks.toString()}; return function (m, lt) { if (m.move === "ramp") return rampMarks(m, lt); if (m.move === "montage") return montageMarks(m, lt); if (m.move === "page") return pageMarks(m, lt); var t = stillMove(m.move, m.x, m.y, lt, m.dur); return "translate(" + (${FW / 2} + t.x * ${FW}).toFixed(3) + " " + (${FH / 2} + t.y * ${FH}).toFixed(3) + ") scale(" + t.k.toFixed(4) + ") translate(${-FW / 2} ${-FH / 2})"; }; })()`;

/** A still held where it is. */
const HELD: ShotCamera = { move: "still", x: 0.5, y: 0.5 };

/** A ramp shot as the marks are drawn from it (src/film-ramp.ts, `RampShot`): the ramp, the shot's length, and the frame's inks and face. Plain data, because the encoder is sent it. */
export function rampShot(s: PlayShot): RampShot & { move: "ramp" } {
  const r = s.ramp!;
  return { move: "ramp", span: r.span, ...(r.from !== undefined ? { from: r.from } : {}), dur: s.dur, label: r.label, moment: r.moment, solid: r.solid, ...RAMP_LOOK };
}

/** A page as its marks are drawn from it (src/film-page.ts). */
export const pageShot = (s: PlayShot, pictures: Pictures = {}): PageShot & { move: "page" } => ({ move: "page", image: pictures[s.image ?? ""] ?? "", dur: s.dur, ...s.page! });

/** A montage shot as its marks are drawn from it (src/film-montage.ts, `MontageShot`), each picture as the data the encoder draws from. Plain data, because the encoder is sent it. */
export function montageShot(s: PlayShot, pictures: Pictures = {}): MontageShot & { move: "montage" } {
  const m = s.montage!;
  return { move: "montage", dur: s.dur, ...(m.together ? { together: true as const } : {}), ...(m.credits ? { credits: m.credits } : {}), cuts: m.cuts.map((c) => (c.video ? { image: "", credit: c.credit, video: true as const, from: c.from ?? 0, ...(c.place ? { place: c.place } : {}), ...(c.shown ? { shown: c.shown } : {}), ...(c.corner ? { corner: c.corner } : {}), ...(c.cover ? { cover: c.cover } : {}) } : { image: pictures[c.image] ?? "", credit: c.credit, ...(m.together && c.place ? { place: c.place } : {}), ...(c.shown ? { shown: c.shown } : {}), ...((m.together || m.join) && c.corner ? { corner: c.corner } : {}) })), ...(m.glitch ? { glitch: true as const } : {}), ...(m.count ? { count: true as const } : {}), ...(m.beeps ? { beeps: true as const } : {}), ...(m.join ? { join: m.join } : {}), ...(m.edges ? { edges: m.edges } : {}), ...MONTAGE_LOOK };
}

/**
 * ONE SHOT AS ONE FRAME, at the drawing's own size (960 × 540); the encoder
 * scales it to the film's. A drawing as it stands at the shot's end, when
 * everything has arrived. Pure: the same shot always draws the same frame.
 */
export function shotFrame(s: PlayShot, pictures: Pictures = {}): string {
  const { prefix, suffix, drawing, push } = frameParts(s, pictures);
  /* A generated picture held still is the picture as the shot opens on it. */
  /* A speed ramp held still is the moment it stops on. */
  if (s.ramp) return prefix + rampMarks(rampShot(s), s.dur) + suffix;
  /* A montage held still is its first picture, settled. */
  if (s.montage) return prefix + montageMarks(montageShot(s, pictures), TORN_S) + suffix;
  /* A page held still is the page with its words lit. */
  if (s.page && s.image && pictures[s.image]) return prefix + pageMarks(pageShot(s, pictures), s.dur) + suffix;
  return drawing ? prefix + drawingMarks(drawing, stillAt(s.dur), s.dur) + suffix : push ? prefix + pushText(s.camera ?? IN, 0, s.dur) + suffix : prefix;
}

/**
 * `over` is the frame with nothing behind it and nothing in the middle:
 * only what sits on top of a shot's picture — its label, a credit, words.
 * A globe is drawn by the encoder frame by frame (src/globe.ts), and so is
 * a still moved with its depth (src/depth-move.ts); this is what is laid
 * over each frame.
 */
function frameWith(s: PlayShot, pictures: Pictures, over = false): string {
  const cx = FW / 2;
  const parts: string[] = [];
  const picture = s.look === "picture" && s.image ? pictures[s.image] : undefined;
  /* A generated picture that is there to be drawn, as a picture or on a globe: its label goes on a plate. */
  const plate = Boolean(picture) || (s.look === "globe" && Boolean(s.image && pictures[s.image]));
  if (over && s.title) {
    /* A title card over a clip: its words, on the clip (src/film-title.ts). */
    parts.push(s.title.replace(/^<svg[^>]*>|<\/svg>$/g, ""));
  } else if (over) {
    /* Nothing in the middle: the encoder draws it. A clip in one part of the screen, or with a year in its corner, has that laid over it. */
    if (s.over) parts.push(s.over);
  } else if (picture) {
    /* The picture, filling the frame, drawn where the camera has it: the encoder puts each moment's transform in. */
    /* Under a speed ramp the picture is held where the shot opens on it, and what moves is the ramp. */
    /* A montage draws its own pictures, each in its turn (src/film-montage.ts): nothing is set here for it. */
    if (!s.montage && !s.page) parts.push(`<image href="${esc(picture)}" x="0" y="0" width="${FW}" height="${FH}" preserveAspectRatio="xMidYMid slice" transform="${s.ramp ? pushText(HELD, 0, s.dur) : MARKS}"/>`);
    /* Read it: everything but a band across the passage is dimmed, over the picture and under whatever is written on it (src/film-player.ts, readBand). */
    if (s.camera?.move === "read" && !s.kinetic && !s.page) {
      const band = readBand(s.camera.y);
      parts.push(`<rect x="0" y="0" width="${FW}" height="${(band.top * FH).toFixed(1)}" fill="#000" opacity="${READ_DIM}"/><rect x="0" y="${(band.bottom * FH).toFixed(1)}" width="${FW}" height="${((1 - band.bottom) * FH).toFixed(1)}" fill="#000" opacity="${READ_DIM}"/>`);
    }
  } else if (s.look === "drawing" && s.drawing && !s.ramp) {
    /* The drawing's own picture, the size of the frame, its marks where the encoder puts them. */
    const inside = `<svg x="0" y="0" width="${FW}" height="${FH}" viewBox="0 0 ${FW} ${FH}"><rect width="${FW}" height="${FH}" fill="#0E0E11"/><g>${MARKS}</g></svg>`;
    parts.push(s.faint ? `<g opacity="0.45">${inside}</g>` : inside);
  } else if (s.look === "credits") {
    const roll = s.roll ?? [];
    parts.push(lines(roll.map((c) => c.replace(/^Credit: /, "")), cx, FH / 2, roll.length > 10 ? 18 : 24, INK));
  } else if (s.look === "you") {
    const line = `fill="none" stroke="rgba(236,236,241,0.75)" stroke-width="3"`;
    parts.push(`<circle cx="480" cy="170" r="54" ${line}/><path d="M 340 390 C 352 290 410 248 480 246 C 550 248 608 290 620 390" ${line}/>`);
    if (s.what.trim().toLowerCase() !== s.label.trim().toLowerCase()) parts.push(lines(wrap(s.what, 52).slice(0, 2), cx, 460, 20, DIM));
  } else if (!s.montage && !(s.kinetic && s.look !== "framed")) {
    /* A ghost, a hold, or someone else's shot: what it shows, in words. Not under words already on the picture, as in the player. */
    const what = wrap(s.what, 40).slice(0, 4);
    parts.push(lines(what, cx, s.find ? FH / 2 - 30 : FH / 2, 32, s.faint ? FAINT : INK));
    if (s.find) parts.push(lines([`Linked, not downloaded — ${s.find.source}`], cx, FH / 2 + 22 + what.length * 21, 17, DIM));
  }
  /* A speed ramp: its clock, its streaks and its plate, drawn by the encoder each moment (src/film-ramp.ts) over everything so far. Its own plate carries the words, so nothing else is written under it. */
  if ((s.ramp || s.montage || s.page) && !over) parts.push(MARKS);
  /* Someone else's words, said in the film: on the picture, since their sound isn't fetched. One that is captioned has them there already. */
  if (s.sound.mode === "sync" && !s.captions && s.sound.text && s.look !== "credits" && !s.ramp) {
    parts.push(lines(wrap(s.sound.text, 64).slice(0, 3), cx, FH - 92, 19, INK, ` font-style="italic"`));
  }
  /* Words that move, held: the line, big, over the picture pushed back. Every word of it: a long line is set smaller, never cut. */
  if (s.kinetic && s.sound.text) {
    parts.push(`<rect width="${FW}" height="${FH}" fill="#0E0E11" opacity="0.6"/>`);
    const big = wholeLine(s.sound.text);
    parts.push(lines(big.rows, cx, FH / 2, big.size, "#ECECF1", ` font-weight="600"`));
  }
  if (labelShown(s)) {
    /* Over a generated picture the label sits on a dark plate: it has to be read whatever the picture is. */
    if (plate) parts.push(`<rect x="24" y="22" width="${Math.round(s.label.length * 8.6) + 24}" height="32" rx="6" fill="rgba(0,0,0,0.6)"/>`);
    parts.push(`<text x="36" y="44" font-family="${esc(FONT.ui)}" font-size="16" fill="${plate ? "#ECECF1" : DIM}">${esc(s.label)}</text>`);
  }
  /* Over a picture the credit sits on a dark plate, as the label does: a stock photograph can be a white wall, and its terms ask for the credit to be there to read. */
  if (s.credit && plate) parts.push(`<rect x="24" y="${FH - 52}" width="${Math.round(s.credit.length * 8.6) + 24}" height="32" rx="6" fill="rgba(0,0,0,0.6)"/>`);
  if (s.credit) parts.push(`<text x="36" y="${FH - 30}" font-family="${esc(FONT.ui)}" font-size="16" fill="${plate ? "#ECECF1" : DIM}">${esc(s.credit)}</text>`);
  /* Who is talking, the first time they are heard: their name and when, low on the left and clear of the captions, on a shade that keeps it readable over any picture. */
  const up = s.speaker?.up ? 104 : 0;
  if (s.speaker) parts.push(`<defs><linearGradient id="who" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.7"/></linearGradient></defs><rect x="0" y="${FH - 220 - up}" width="${FW}" height="${220 + up}" fill="url(#who)"/><text x="56" y="${FH - 112 - up}" font-family="${esc(FONT.ui)}" font-size="28" font-weight="600" fill="#ECECF1">${esc(s.speaker.name)}</text><text x="56" y="${FH - 86 - up}" font-family="${esc(FONT.ui)}" font-size="16" fill="#ECECF1" opacity="0.8">${esc(s.speaker.sub)}</text>`);
  const name = s.drawing ? designName(s.drawing.design) : s.label || s.what;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${FW} ${FH}" width="${FW}" height="${FH}" role="img" aria-label="${esc(name)}">${over ? "" : `<rect width="${FW}" height="${FH}" fill="#0E0E11"/>`}${parts.join("")}</svg>`;
}

/** One part for the encoder: a frame held for the shot, and the take under it when there is one. */
export interface FilmCut {
  /** What its sound is turned up or down by, in dB (src/film-studio.ts). */
  level?: number;
  /** What evens out a clip that mutters and shouts (container/even.mjs). */
  even?: Even;
  /** The frame as a still: the whole shot, or a drawing as it stands at its end. */
  svg: string;
  /** A drawing that moves: the frame's two halves, and what the engine draws between them each moment. */
  motion?: { prefix: string; suffix: string; design: string; words: Record<string, string>; dur: number };
  /**
   * A generated picture wrapped on a turning globe: the picture itself, as a
   * data URI, for the plan's `globe` engine to wrap and turn; what sits on
   * top of it (`over`, an SVG with nothing behind it); and the shot's
   * length, which is how long the turn takes.
   */
  globe?: { tex: string; over: string; dur: number };
  /**
   * A generated picture moved with its depth — parallax or a rack focus
   * (src/depth-move.ts): the picture and the grey picture of how deep it is,
   * each as a data URI, for the plan's `deep` engine to draw every frame
   * from; what sits on top (`over`); the shot's length; and the move, with
   * the point a rack focus ends up sharp on.
   */
  deep?: { tex: string; depth: string; over: string; dur: number; move: string; x: number; y: number };
  /** A photo filmed on a table (src/photo-table.ts): the picture as a data URI, for the plan's `table` engine to draw every frame from; what sits on top (`over`); the shot's length; and the point it is lit and sharp at. */
  /** This cut is a stretch of a section's scene: which, and how far into it the cut starts. */
  scene?: { key: string; at: number };
  table?: { tex: string; over: string; dur: number; x: number; y: number };
  /**
   * A generated picture that moves: the frame's two halves, and between them
   * each moment what the plan's `push` function answers for this cut at that
   * moment — the picture's transform, from its move and, for a punch, the
   * point it lands on.
   */
  push?: { prefix: string; suffix: string; dur: number; move: string; x: number; y: number } & Partial<RampShot> & Partial<MontageShot>;
  start_s: number;
  end_s: number;
  /** The take's key in storage; the job signs it into a URL the encoder can read. */
  voiceKey?: string;
  /** Where in the take the voice starts and stops, in seconds: only that is heard (src/film-takes.ts, `takeSpan`). */
  voiceIn?: { from: number; to: number };
  /**
   * A clip of the person's own as the shot's picture (src/film-clips.ts):
   * its key in storage, which the job signs into `url`, and what sits on top
   * of it (`over`, an SVG with nothing behind it). The encoder plays it from
   * `from` seconds in — 0 for a file uploaded to the shot, the moment's start
   * for a moment from the library — for the shot's length, holding its last
   * frame if the file runs out first.
   */
  clipKey?: string;
  clip?: { over: string; from: number; till?: number; sound: boolean; /** The moments a tone is over what is heard, in seconds into the shot. */ bleep?: Array<[number, number]>; /** A shot of an old film: its picture's box and its push (src/film-player.ts, `reelView`). */ view?: ReelLook; /** When its own sound is heard, in seconds into the shot, and how long it takes to come and go (src/film-joins.ts). */ heard?: { from: number; to: number; come?: number; go?: number } };
  /** The shot before it dissolves into it (src/film-title.ts): that clip's file, from where it had got to, laid over this one's start and fading. */
  mix?: { key: string; from: number; dur: number; view?: ReelLook; hold?: true; url?: string };
  url?: string;
  /**
   * A MONTAGE WITH VIDEO IN IT (src/film-montage.ts, since 18 Dec). Its marks
   * go out as `push` does for any montage, drawn with nothing behind them on
   * a video cut; under them the encoder lays each cut's own picture for its
   * share of the shot: a video from `from` seconds into its file (its `key`,
   * which the job signs into `url`), and black under a still, which the
   * marks draw themselves. `starts` are when each cut begins, in seconds
   * into the shot.
   */
  /** Its picture runs back at its end, from one second of its file to another (src/film-player.ts, runBack). */
  rewind?: { at: number; from: number; to: number };
  /** The frames of it that go across a cut, each moved as the page moves it (src/film-cross.ts, container/crosses.py); and whether the start of the next part is behind them. */
  cross?: { frames: Array<CrossFrame & { n: number }>; next?: true };
  /** Not in what is made: the start of the shot after the last one, which is seen inside its eye (src/film-parts.ts, planOf). */
  peek?: true;
  /** It is grey, or grey until the colour comes in (src/film-tone.ts): from when, and by when all of it is there. */
  tone?: ToneAt;
  /** It goes to white or to black (src/film-fade.ts). */
  fade?: FadeAt;
  /** It comes into focus or goes out of it, and how soft that is (src/film-soft.ts). */
  soft?: SoftAt & { wide: number };
  /** Its first frames play over before it goes on (src/film-stutter.ts): how many, and how many times. */
  stutter?: { frames: number; plays: number };
  /** Words on the screen over it, each from its moment to another, in seconds into the shot (src/film-over.ts). */
  notes?: Array<{ svg: string; at: number; till: number }>;
  /** Whoever is in the clip, cut out of it (src/film-cutout.ts): the video of it, how far into that the shot starts, the words that go behind them, and whether the rest is grey. */
  cutout?: { key: string; from: number; w: number; h: number; colour?: true; /** Whoever it is picked out of the picture, and by what numbers (src/film-cutout.ts, PICKED). */ them?: { as: "outline" | "lift" | "stretch"; at: number; comes: number; [how: string]: number | string }; words: Array<{ svg: string; at: number; till: number }> };
  marks?: DrawnMark[];
  montageClips?: { /** All on at once, each at its size and in its place (decision 119). */ together?: true; starts: number[]; pieces: Array<{ key: string; from: number; till?: number; url?: string; view?: ReelLook; /** Of clips on together: when it is on, and how long it waits to start. */ shown?: Array<[number, number]>; wait?: number } | null> };
  /**
   * The first shot of a section when the dissolve rule is on: black over the
   * picture, clearing as the player clears it — from `depth` dark, eased out
   * over `seconds`.
   */
  dissolve?: { seconds: number; depth: number };
  /**
   * A TAKE READ TO CAMERA OVER THE SHOT'S PICTURE (src/film-takes.ts,
   * TAKE_LAYOUTS): the shot is made as it would be without it, then the take
   * is laid over it from its start — in the top right corner, boxed, or as
   * the right half with the picture's middle beside it. Its `key` is signed
   * into `url`; its sound is already the shot's voice.
   */
  inset?: { key: string; layout: "corner" | "side" | "full"; from?: number; url?: string };
  /** Drawn from scratch, over it in this order; one seen through has how much of it is there in its lower half (src/film-pieces.ts). */
  pieces?: Array<{ key: string; through?: true; /** On for part of the shot, from this far into its file. */ at?: number; till?: number; from?: number; url?: string }>;
}

export interface FilmRenderPlan {
  cuts: FilmCut[];
  /** A small copy, to check, is a third of the size (src/film-check.ts). */
  format: "mp4_1080" | "mp4_720" | "mp4_360";
  /** Asked for how loud it is, moment by moment, with its words alone and with everything (container/heard.mjs). */
  hear?: true;
  aspect: "16:9";
  durationS: number;
  /** Your lines, in film time, on the shots the captions rule puts them on. */
  captions?: Array<{ start_ms: number; end_ms: number; text: string; up?: true }>;
  captionStyle?: "Film" | "Film quiet";
  /** The final mix cleaned up and brought to −14 LUFS, peaks under −1 dB (container/render.mjs, ENHANCE_FILTERS): the canvas's Sound line. */
  enhance: boolean;
  /** How a shot of an old film is framed, as its own source (src/film-player.ts, `reelView`): the encoder asks it where each one opens. Absent when no shot is one. */
  /** How wide for its height a clip is before it fills the screen (src/film-frame.ts). */
  fillsFrom?: number;
  /** Only files under this many megabytes are fetched whole; the seconds used of the rest are read where they are. For one shot made to be looked at. */
  fetchUnderMb?: number;
  reelView?: string;
  /** What draws a ring or an arrow (src/film-mark.ts), the same way, and the letters its words are in. Absent when nothing has one. */
  markSvg?: string; markFont?: string;
  /** Where somebody's recording is speaking, in film seconds: that clean-up leaves it at one level there (container/voice.mjs, enhanceArgs). Absent with none. */
  steady?: Array<[number, number]>;
  /** The scenes' own music: when each starts in the film, what sounds, and the instrument's source (src/scene-score.ts). */
  scores?: Array<{ at: number; score: Score }>;
  /** What somebody said, as the music after them (src/film-rant.ts): each one's file, when it starts and for how long. */
  rants?: Array<{ key: string; url?: string; at: number; dur: number }>;
  /** The music’s layers (src/film-layers.ts): each one’s file, when it starts, from where in it, and how loud at every moment. */
  layers?: LayerLaid[];
  scoreEngine?: string;
  /** The film's music, when it has one (src/film-music.ts): where the encoder reads it, and how loud it is over each run of the film. */
  music?: { /** Where it is in storage, signed into `url`. */ key?: string; url?: string; spans: Array<{ start: number; end: number; level: number }>; ramp: number; /** Where in the film this starts, for one section of it. */ from?: number; /** Where the film ends, and how many seconds before that the music starts fading out. */ end: number; out: number };
  /** The telemetry beeps of the montages that ask for them (src/film-montage.ts): when each is heard, in film seconds, and the tone. Absent when none does. */
  beeps?: { times: number[]; hz: number; len: number; level: number; end: number };
  /** The house look (src/house.ts): the finish and grade over the picture, the chapter marks, and the sound under it. Absent when the rule is off. */
  house?: HousePlan;
  /**
   * THE END RUNS BACK INTO THE START (the loop rule, src/film-wide.ts): once
   * everything else is done to the file, its last frame is held for `hold`
   * seconds and then turns into the file's own first frame over `turn`, in
   * silence, so a player that starts it again carries on from the frame it
   * ended on. The file is `hold + turn` longer than `durationS`. Absent when
   * the rule is off.
   */
  loop?: { hold: number; turn: number };
  /**
   * THE JOINS (src/film-joins.ts): a clip's own sound heard across a cut,
   * read from the clip's own file (the cut it is the clip of), `from`
   * seconds in, laid at `at` in the film for `dur`, rising in or falling
   * out. Absent when nothing crosses a cut.
   */
  carries?: Array<{ cut: number; from: number; at: number; dur: number; fade: "in" | "out"; gain?: number; level?: number; even?: Even; /** The clip's own file, where the cut it is on isn't in this part of the film (src/film-parts.ts). */ key?: string; url?: string }>;
  /**
   * The drawing engine's own source, sent once, as the page is sent it
   * (src/sketch.ts, `drawingMotion`): the encoder draws each moment of a
   * moving drawing with the code the player draws it with. Absent when no
   * shot moves.
   */
  engine?: string;
  /** The face the engine sets words in, and how many moments a second it draws. */
  font?: string;
  fps?: number;
  /**
   * The camera on a still, as its own source (`pushSource`): the encoder
   * calls it with a pushed cut and a moment, for every frame of a generated
   * picture, so the file moves as the player does. Absent when no shot is a
   * generated picture.
   */
  push?: string;
  /** How many moments a second a pushed still is drawn at. */
  pushFps?: number;
  /**
   * The globe's engine, as its own source (src/globe.ts, `globeEngine`): the
   * encoder draws every frame of a globe with the code the player draws it
   * with. Absent when no shot is one.
   */
  globe?: string;
  globeFps?: number;
  /**
   * The engine that moves a still with its depth, as its own source
   * (src/depth-move.ts, `depthEngine`), sent the same way. Absent when no
   * shot's camera needs depth.
   */
  deep?: string;
  deepFps?: number;
  /** The engine that films a photo on a table, as its own source (src/photo-table.ts, `tableEngine`), sent the same way. Absent when no shot is one. */
  table?: string;
  tableFps?: number;
  /** The sections told as one scene (src/scene.ts), by section: each scene with its times in, and its pictures as data URIs. */
  scenes?: Record<string, { scene: TimedScene; pictures: Record<string, string>; /** Its lines' clips: which cut has the file, and when it plays and shows. */ clips?: Record<string, { cut: number; from: number; at: number; dur: number; shown: [number, number] }> }>;
  /** The scene engine as its own source, how many moments a second it draws, and the faces it sets words in. */
  scene?: string;
  sceneFps?: number;
  sceneFaces?: { say: string; quote: string; count: string };
}

/** Moments a second of a moving drawing. The player draws about thirty; twelve reads as motion and keeps a twenty-minute film to a few thousand frames. */
export const MOTION_FPS = 12;

/** The camera a still has unless its shot says: the slow push in. */
const IN: ShotCamera = { move: "in", x: 0.5, y: 0.5 };

/** Moments a second of a still being pushed in: every frame of the file, because a slow, even move drawn at twelve a second stutters where a drawing's marks don't. */
export const PUSH_FPS = 30;

/** What a shot's sound is turned by: its clip's own where that is what is heard, and the voice's where it isn't. */
const levelOf = (s: PlayShot): { level?: number; even?: Even } => ({ ...((n) => (n ? { level: n } : {}))(s.clip?.sound ? s.clip.level : s.sound.level), ...(s.clip?.sound && s.clip.even ? { even: s.clip.even } : {}) });
/** The player's film as the encoder's plan. `pictures` is every generated picture the shots use (`Pictures`). */
/** How long the file is: the film, and the run back into its start when it has one. */
export const fileS = (p: Pick<FilmRenderPlan, "durationS" | "loop">): number => p.durationS + (p.loop ? p.loop.hold + p.loop.turn : 0);

export function filmRenderPlan(shots: PlayShot[], pictures: Pictures = {}, house?: { music: boolean; finish?: FinishName; sign?: string }, scored = false, loop = false, sounds?: { score: boolean; track: boolean; touches: boolean }, /** Every voice in it is at its level already (src/film-studio.ts), so the last clean-up leaves all of it alone. */ even = false): FilmRenderPlan {
  const scenes: NonNullable<FilmRenderPlan["scenes"]> = {};
  for (const s of shots) if (s.stage) scenes[s.section] = { scene: s.stage.scene, pictures: Object.fromEntries(Object.entries(s.stage.pictures).map(([name, path]) => [name, pictures[path] ?? ""])), ...(s.stage.clips ? { clips: Object.fromEntries(Object.entries(s.stage.clips).map(([line, c]) => [line, { cut: c.shot, from: c.fromS, at: c.at, dur: c.dur, shown: c.shown }])) } : {}) };
  const staged = Object.keys(scenes).length > 0;
  /* The scenes' own music (src/scene-score.ts), when the film's rule is on and it has no track of its own. */
  /* And every other section's, with the sounds of its cuts (src/film-underscore.ts). */
  const scores = sounds ? filmSounds(shots, sounds) : scored && staged ? filmScores(shots) : {};
  const cuts: FilmCut[] = shots.map((s) => {
    const voiceKey = s.sound.take ? s.sound.take.replace(/^\/media\//, "") : null;
    const voiceIn = s.sound.from !== undefined && s.sound.to !== undefined ? { voiceIn: { from: s.sound.from, to: s.sound.to } } : {};
    /* Part of a section told as one scene: this shot is a stretch of it, with its own voice under it. */
    if (s.scene && scenes[s.scene.key]) {
      /* Its clip's file goes with the cut it is on: the scene draws the picture, this cut carries the sound, and whose it is is written over it. */
      const own = s.clip ? { ...levelOf(s), clipKey: s.clip.src.replace(/^\/media\//, ""), clip: { over: CLEAR_SVG, from: s.clip.fromS, ...(s.clip.tillS ? { till: s.clip.tillS } : {}), sound: s.clip.sound } } : {};
      return { svg: s.credit || s.speaker ? frameWith({ ...s, label: "", sound: { ...s.sound, text: "" } }, pictures, true) : CLEAR_SVG, start_s: 0, end_s: s.dur, scene: { ...s.scene }, ...levelOf(s), ...own, ...(voiceKey ? { voiceKey, ...voiceIn } : {}), ...(s.tin === "dissolve" ? { dissolve: { seconds: DISSOLVE_S, depth: DISSOLVE_DEPTH } } : {}) };
    }
    const clipKey = s.look === "clip" && s.clip ? s.clip.src.replace(/^\/media\//, "") : null;
    const f = frameParts(s, pictures);
    /* Words that move push the whole picture themselves in the player, and the render holds theirs still; so does this. */
    const motion = f.drawing ? { prefix: f.prefix, suffix: f.suffix, design: f.drawing.design, words: f.drawing.words, dur: s.dur } : null;
    /* A globe: its picture and what sits on top of it. Words that move hold it still, as they hold a picture. */
    const tex = s.look === "globe" && s.image ? pictures[s.image] : undefined;
    const globe = tex && !s.kinetic ? { tex, over: frameWith(s, pictures, true), dur: s.dur } : null;
    /* A still that doesn't move is one held frame, like any other. */
    const cam = s.camera ?? IN;
    /* A still moved with its depth: the picture, its depth and what sits on top. Both pictures have to be here; a shot whose depth isn't goes out with the slow push, as it plays. Words that move hold it still. */
    const still = s.look === "picture" && s.image ? pictures[s.image] : undefined, far = s.depth ? pictures[s.depth] : undefined;
    const deep = still && far && !s.kinetic && needsDepth(cam.move) ? { tex: still, depth: far, over: frameWith(s, pictures, true), dur: s.dur, move: cam.move, x: cam.x, y: cam.y } : null;
    /* A photo filmed on a table (src/photo-table.ts): the picture and what sits on top. Words that move hold it still. */
    const table = still && !s.page && !s.kinetic && cam.move === "table" ? { tex: still, over: frameWith(s, pictures, true), dur: s.dur, x: cam.x, y: cam.y } : null;
    const flat: ShotCamera = needsDepth(cam.move) || cam.move === "table" ? IN : cam;
    /* A speed ramp goes out the same way a pushed still does: two halves of a frame, and between them what the plan's function answers each moment. For a ramp that is its marks, and the cut carries what they are drawn from. */
    /* A montage with a video among its cuts: the frame keeps no background of its own, so the video laid under it shows where the marks leave the frame clear. */
    const withVideo = Boolean(s.montage?.cuts.some((c) => c.video));
    const montageClips = withVideo && s.montage
      ? { ...(s.montage.together ? { together: true as const } : {}), starts: montageCuts(s.dur, s.montage.cuts.length, s.montage.edges), pieces: s.montage.cuts.map((c) => (c.video ? { key: c.image.replace(/^\/media\//, ""), from: c.from ?? 0, ...(c.till ? { till: c.till } : {}), ...(c.view ? { view: c.view } : {}), ...(c.shown ? { shown: c.shown } : {}), ...(c.wait ? { wait: c.wait } : {}) } : null)) }
      : null;
    const push = s.montage ? { prefix: withVideo ? f.prefix.replace(`<rect width="${FW}" height="${FH}" fill="#0E0E11"/>`, "") : f.prefix, suffix: f.suffix, ...montageShot(s, pictures), x: 0.5, y: 0.5 } : s.page && still && !s.kinetic ? { prefix: f.prefix, suffix: f.suffix, ...pageShot(s, pictures), x: 0.5, y: 0.5 } : s.ramp ? { prefix: f.prefix, suffix: f.suffix, ...rampShot(s), x: 0.5, y: 0.5 } : f.push && !deep && !table && !s.kinetic && flat.move !== "still" ? { prefix: f.prefix, suffix: f.suffix, dur: s.dur, move: flat.move, x: flat.x, y: flat.y } : null;
    return {
      svg: shotFrame(s, pictures),
      start_s: 0,
      end_s: s.dur,
      ...levelOf(s),
      ...(motion ? { motion } : {}),
      ...(push ? { push } : {}),
      ...(globe ? { globe } : {}),
      ...(deep ? { deep } : {}),
      ...(table ? { table } : {}),
      ...(voiceKey ? { voiceKey, ...voiceIn } : {}),
      ...(clipKey ? { clipKey, clip: { over: frameWith(s, pictures, true), from: s.clip!.fromS, ...(s.clip!.tillS ? { till: s.clip!.tillS } : {}), ...(s.clip!.view ? { view: s.clip!.view } : {}), sound: s.clip!.sound, ...(s.clip!.bleep ? { bleep: s.clip!.bleep } : {}), ...(s.heard ? { heard: s.heard } : {}) } } : {}),
      ...(s.mix ? { mix: { key: s.mix.src.replace(/^\/media\//, ""), from: s.mix.from, dur: s.mix.dur, ...(s.mix.hold ? { hold: true as const } : {}), ...(s.mix.view ? { view: s.mix.view } : {}) } } : {}),
      ...(montageClips ? { montageClips } : {}),
      ...(s.rewind && clipKey ? { rewind: s.rewind } : {}),
      ...(s.leave || s.enter ? { cross: { frames: crossFrames(s.dur, s.leave, s.enter), ...(s.leave?.next ? { next: true as const } : {}) } } : {}),
      ...(s.stutter && clipKey ? { stutter: { frames: STUTTER_FRAMES, plays: STUTTER_PLAYS } } : {}),
      ...(s.tone ? { tone: s.tone } : {}),
      ...(s.fade ? { fade: s.fade } : {}),
      ...(s.soft ? { soft: { ...s.soft, wide: SOFT_WIDE } } : {}),
      ...(s.marks ? { marks: s.marks } : {}),
      ...(s.count || s.notes?.some((n) => !n.behind) ? { notes: [...(s.notes ?? []).filter((n) => !n.behind), ...(s.count ?? [])].map((n) => ({ svg: n.svg, at: n.at, till: n.till })) } : {}),
      ...(s.cutout && clipKey ? { cutout: { key: s.cutout.src.replace(/^\/media\//, ""), from: Math.round((s.clip!.fromS - s.cutout.from) * 1000) / 1000, w: s.cutout.w, h: s.cutout.h, ...(s.cutout.colour ? { colour: true as const } : {}), ...(s.cutout.them ? { them: { comes: PICKED.comes, ...PICKED[s.cutout.them.as], ...s.cutout.them } } : {}), words: (s.notes ?? []).filter((n) => n.behind).map((n) => ({ svg: n.svg, at: n.at, till: n.till })) } } : {}),
      ...(s.tin === "dissolve" ? { dissolve: { seconds: DISSOLVE_S, depth: DISSOLVE_DEPTH } } : {}),
      ...(s.inset ? { inset: { key: s.inset.src.replace(/^\/media\//, ""), layout: s.inset.layout, ...(s.inset.fromS ? { from: s.inset.fromS } : {}) } } : {}),
      ...(s.pieces?.some((p) => p.src) ? { pieces: s.pieces.flatMap((p) => (p.src ? [{ key: p.src.replace(/^\/media\//, ""), ...(p.through ? { through: true as const } : {}), ...(p.till !== undefined ? { at: p.at ?? 0, till: p.till, from: p.from ?? 0 } : {}) }] : [])) } : {}),
    };
  });
  /* A clip's own sound across its cuts, read from the clip the encoder is sent for that shot. */
  const carries = soundCarries(shots).map((c) => ({ cut: c.shot, from: c.from, at: c.at, dur: c.dur, fade: c.fade, ...(c.gain ? { gain: c.gain } : {}), ...levelOf(shots[c.shot]) }));
  const moves = cuts.some((c) => c.motion);
  const pushes = cuts.some((c) => c.push);
  const globes = cuts.some((c) => c.globe);
  const deeps = cuts.some((c) => c.deep);
  const tables = cuts.some((c) => c.table);
  /* A beep at the start of every cut of a montage that asks for one, in film time. */
  const beeps = shots.flatMap((s) => (s.montage?.beeps ? montageCuts(s.dur, s.montage.cuts.length, s.montage.edges).map((t) => Math.round((s.startS + t) * 1000) / 1000) : []));
  const marks = house ? housePlan(shots, { ...house, font: "" }).chapters : [];
  const captions = shots
    .flatMap((s) => shotCues(s).map((c) => ({ ...c, a: s.startS + c.a, b: s.startS + c.b })))
    /* Over a section's title for as long as that is on the screen, as in the player. */
    .map((c) => ({ start_ms: Math.round(c.a * 1000), end_ms: Math.round(c.b * 1000), text: c.text, ...(marks.some((m) => c.a < m.start + CHAPTER_S && c.b > m.start) ? { up: true as const } : {}) }));
  return {
    cuts,
    format: "mp4_1080",
    aspect: "16:9",
    durationS: playTotal(shots),
    ...(loop ? { loop: { hold: LOOP_HOLD_S, turn: LOOP_TURN_S } } : {}),
    enhance: true,
    fillsFrom: FILLS_FROM,
    ...(shots.some((s) => s.clip?.view || s.mix?.view || s.montage?.cuts.some((c) => c.view)) ? { reelView: reelView.toString() } : {}),
    ...(shots.some((s) => s.marks) ? { markSvg: markSvg.toString(), markFont: MARK_FONT } : {}),
    ...(even ? { steady: [[0, Math.ceil(playTotal(shots)) + 30]] as Array<[number, number]> } : shots.some((s) => s.voice) ? { steady: shots.filter((s) => s.voice).map((s): [number, number] => [s.startS, s.startS + s.dur]) } : {}),
    ...(moves ? { engine: drawingEngine.toString(), font: FONT.ui, fps: MOTION_FPS } : {}),
    ...(pushes ? { push: pushSource(), pushFps: PUSH_FPS } : {}),
    ...(globes ? { globe: globeEngine.toString(), globeFps: PUSH_FPS } : {}),
    ...(deeps ? { deep: depthEngine.toString(), deepFps: PUSH_FPS } : {}),
    ...(tables || staged ? { table: tableEngine.toString(), tableFps: PUSH_FPS } : {}),
    ...(staged ? { scenes, scene: sceneEngine.toString(), sceneFps: PUSH_FPS, sceneFaces: { ...SCENE_FACES } } : {}),
    ...(Object.keys(scores).length ? { scores: Object.values(scores), scoreEngine: scoreEngine.toString() } : {}),
    ...(layersIn(shots).length ? { layers: layersIn(shots) } : {}),
    ...(rantsIn(shots).length ? { rants: rantsIn(shots) } : {}),
    ...(captions.length ? { captions, captionStyle: "Film" as const } : {}),
    ...(carries.length ? { carries } : {}),
    ...(beeps.length ? { beeps: { times: beeps, hz: BEEP_HZ, len: BEEP_S, level: BEEP_LEVEL, end: playTotal(shots) } } : {}),
    ...(house ? { house: housePlan(shots, { ...house, font: FONT.ui, scored, sounds: Boolean(sounds) }) } : {}),
  };
}

/** A generated picture as a data URI, from the path a shot names it with; null when it isn't there or isn't a picture. */
export async function pictureUri(env: Pick<Env, "MEDIA"> & Partial<Pick<Env, "ASSETS">>, path: string): Promise<string | null> {
  /* One of the app's own pictures, which the sample's scene is told with. */
  if (path.startsWith("/assets/")) {
    const res = await env.ASSETS?.fetch(new Request(`https://assets.local${path}`)).catch(() => null);
    const type = res?.headers.get("content-type") ?? "";
    return res?.ok && /^image\/(png|jpeg|webp)$/.test(type) ? dataUri(type, new Uint8Array(await res.arrayBuffer())) : null;
  }
  const object = await env.MEDIA.get(path.replace(/^\/media\//, "")).catch(() => null);
  if (!object) return null;
  const mime = object.httpMetadata?.contentType ?? "";
  if (!/^image\/(png|jpeg|webp)$/.test(mime)) return null;
  return dataUri(mime, new Uint8Array(await object.arrayBuffer()));
}

function dataUri(mime: string, bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return `data:${mime};base64,${btoa(bin)}`;
}

/** A film's newest render, for its export page. */
export interface FilmRender {
  id: string;
  state: "queued" | "running" | "ready" | "failed";
  r2Key: string | null;
  durationS: number | null;
  bytes: number | null;
  error: string | null;
  createdAt: number;
  /** When its job was last heard from: a long film is made over most of an hour. */
  aliveAt?: number;
  /** The one section of the film it is, where it isn't all of it. */
  section?: string;
  /** While it runs: what it is doing, and how far along. */
  stage: string | null;
  pct: number;
  /** What the video was when it was made (src/film-exported.ts, videoIs); null for one from before that was kept. */
  of?: string | null;
  /** When work on it began and ended. */
  startedAt?: number | null; finishedAt?: number | null;
  /** They asked to be told when it is done. */
  tell?: boolean;
  /** How loud it came out, measured on the file; null when not measured. */
  lufs: number | null;
  truePeak: number | null;
}

/** How far along a film is: shots that have their picture, and lines of yours that are recorded. */
export function filmStands(film: ComputedFilm): { made: number; shots: number; recorded: number; lines: number } {
  const blocks = film.sections.flatMap((s) => s.blocks);
  const vo = blocks.filter((b) => b.sound.mode === "vo");
  return { made: blocks.filter(hasPicture).length, shots: blocks.length, recorded: vo.filter((b) => b.sound.status === "rec").length, lines: vo.length };
}

/** One finished render of a film, as the list of them shows it. */
export interface KeptRender {
  id: string;
  r2Key: string;
  durationS: number | null;
  createdAt: number;
  /** What the film was then; null on a render made before this was counted. */
  stood: { made: number; shots: number; recorded: number; lines: number } | null;
}

/**
 * EVERY FINISHED RENDER OF A FILM, newest first. A film made over months
 * is rendered many times, and each file is kept: this is the film as it was
 * at each of them, so the person can watch it fill in. Nothing here makes a
 * render; it lists what the button made.
 */
export async function filmRenders(db: D1Database, projectId: string, limit = 60): Promise<KeptRender[]> {
  const { results } = await db
    .prepare(`SELECT id, r2_key, duration_s, created_at, made, shots, recorded, lines FROM renders WHERE project_id = ? AND kind = 'film' AND state = 'ready' AND r2_key IS NOT NULL ORDER BY created_at DESC, id DESC LIMIT ?`)
    .bind(projectId, limit)
    .all<{ id: string; r2_key: string; duration_s: number | null; created_at: number; made: number | null; shots: number | null; recorded: number | null; lines: number | null }>();
  return (results ?? []).map((r) => ({
    id: r.id,
    r2Key: r.r2_key,
    durationS: r.duration_s ?? null,
    createdAt: Number(r.created_at),
    stood: r.shots != null && r.made != null ? { made: r.made, shots: r.shots, recorded: r.recorded ?? 0, lines: r.lines ?? 0 } : null,
  }));
}

interface RenderAsked { id: string; state: FilmRender["state"]; r2_key: string | null; duration_s: number | null; bytes: number | null; error: string | null; created_at: number; lufs: number | null; true_peak: number | null; stage_label: string | null; pct: number | null; beat_at: number | null; section: string | null; of_film: string | null; tell: number | null; started_at: number | null; finished_at: number | null }
const renderOf = (r: RenderAsked): FilmRender => ({ id: r.id, state: r.state, r2Key: r.r2_key, durationS: r.duration_s, bytes: r.bytes, error: r.error, createdAt: r.created_at, aliveAt: Math.max(r.created_at, r.beat_at ?? 0), ...(r.section ? { section: r.section } : {}), stage: r.stage_label, pct: r.pct ?? 0, of: r.of_film ?? null, startedAt: r.started_at ?? null, finishedAt: r.finished_at ?? null, tell: Boolean(r.tell), lufs: r.lufs ?? null, truePeak: r.true_peak ?? null });
const RENDER_ASKS = "SELECT r.id, r.state, r.r2_key, r.duration_s, r.bytes, r.error, r.created_at, r.lufs, r.true_peak, r.section, r.of_film, r.tell, j.started_at, j.finished_at, j.stage_label, j.pct, j.beat_at FROM renders r LEFT JOIN jobs j ON j.ref_id = r.id";

/** A film's newest render — or, with `ready`, its newest finished one. */
export async function latestFilmRender(db: D1Database, projectId: string, opts: { ready?: boolean } = {}): Promise<FilmRender | null> {
  const r = await db
    .prepare(`${RENDER_ASKS} WHERE r.project_id = ? AND r.kind = 'film'${opts.ready ? " AND r.state = 'ready'" : ""} ORDER BY r.created_at DESC, r.id DESC LIMIT 1`)
    .bind(projectId)
    .first<RenderAsked>();
  return r ? renderOf(r) : null;
}
/** What a render of one section by itself is kept as, so it is never taken for the film. */
export const SECTION_KIND = "film-section";
/** The newest render of each section that was made by itself, newest first. */
export async function sectionRenders(db: D1Database, projectId: string): Promise<FilmRender[]> {
  const { results } = await db.prepare(`${RENDER_ASKS} WHERE r.project_id = ? AND r.kind = '${SECTION_KIND}' ORDER BY r.created_at DESC, r.id DESC LIMIT 60`).bind(projectId).all<RenderAsked>();
  const seen = new Set<string>();
  return (results ?? []).filter((r) => r.section !== null && !seen.has(r.section) && seen.add(r.section)).map(renderOf);
}

/**
 * The film as the encoder is sent it: every picture read and set into its
 * frames, and every file signed so it can read it. A picture or a file that
 * can't be had is said, and nothing goes out without it. For a render, and
 * for a small copy to check (src/film-check.ts), so the two are one film.
 */
export async function filmForEncoder(env: Env, projectId: string, now: FilmNow, shots: PlayShot[]): Promise<{ problem: string } | { built: FilmRenderPlan; plan: FilmRenderPlan }> {
  /* Every generated picture in the film, read once and set into its frames. One that can't be read stops the render: a film that plays a picture mustn't go out without it. */
  const pictures: Record<string, string> = {};
  /* A montage's video cuts aren't pictures to read: their files are signed below, as a clip's is. */
  for (const path of new Set(shots.flatMap((s) => s.scene ? Object.values(s.stage?.pictures ?? {}) : [s.image, ...(s.montage?.cuts.filter((c) => !c.video).map((c) => c.image) ?? [])]).filter((p): p is string => Boolean(p)))) {
    const uri = await pictureUri(env, path);
    if (!uri) return { problem: "Couldn't read one of the video's pictures." };
    pictures[path] = uri;
  }
  /* And the depth of every still whose camera needs it, the same way and as loudly: a shot that plays with parallax mustn't go out pushed in because a file went missing. */
  for (const path of new Set(shots.map((s) => (s.scene ? null : s.depth)).filter((p): p is string => Boolean(p)))) {
    const uri = await pictureUri(env, path);
    if (!uri) return { problem: "Couldn't read the depth of one of the video's generated pictures." };
    pictures[path] = uri;
  }
  const built = await planNow(env, projectId, now, shots, pictures), signed = await signedPlan(env, built);
  return "problem" in signed ? signed : { built, plan: signed.plan };
}

/** The film's plan with everything in it by its place in storage: the pictures it is given, and its music laid over it. */
export async function planNow(env: Pick<Env, "DB">, projectId: string, now: FilmNow, shots: PlayShot[], pictures: Pictures): Promise<FilmRenderPlan> {
  /* The house look over the whole film, unless the rule is off (src/house.ts): its bed only where the film has no music. */
  const track = await filmMusic(env.DB, projectId);
  const built = filmRenderPlan(shots, pictures, houseAsks(now.wide) ? { music: Boolean(track), ...houseAsks(now.wide) } : undefined, now.wide.score && !track, now.wide.loop, { score: now.wide.score, track: Boolean(track), touches: now.wide.touches }, Boolean(now.sounds));
  if (built.captions && now.wide.caps === "quiet") built.captionStyle = "Film quiet";
  /* The film's music, laid under the finished timeline by the encoder (src/film-music.ts). */
  return { ...built, ...(track ? { music: { key: track.key, spans: musicSpans(shots), ramp: MUSIC_RAMP_S, end: built.durationS, out: MUSIC_OUT_S } } : {}) };
}

/**
 * The original a video's editing copy was made from, as an address the encoder
 * can read, or null for any other file. A page plays the copy, which is 480
 * lines high; a film made from it would be that, blown up (decision 184). It
 * can be in our storage or in the person's own archive.
 */
export async function originalOf(env: Env, key: string): Promise<string | null> {
  if (!key.endsWith(".edit.mp4")) return null;
  const s = await env.DB.prepare("SELECT user_id, r2_key, connection_id, recorded FROM sources WHERE proxy_r2_key = ? LIMIT 1").bind(key).first<{ user_id: string; r2_key: string; connection_id: string | null; recorded: string | null }>();
  /* One recorded here has no index, and its copy is as good as it is (src/proxy.ts). */
  if (!s || s.r2_key === key || s.recorded) return null;
  if (s.connection_id) return presignSource(env, s.user_id, s).catch(() => null);
  return (await presignGet(env, s.r2_key, 7200)) ?? (env.MEDIA_PUBLIC_BASE ? `${env.MEDIA_PUBLIC_BASE}/media/${s.r2_key}` : null);
}
/** Gives the encoder a way to read one file in storage, for two hours: the original of it, where what a page plays is a smaller copy. */
export const signerFor = (env: Env) => async (key: string): Promise<string | null> => (await originalOf(env, key)) ?? (await presignGet(env, key, 7200)) ?? (env.MEDIA_PUBLIC_BASE ? `${env.MEDIA_PUBLIC_BASE}/media/${key}` : null);

/** A plan with every file in it signed, so the encoder can read it. One that can't be is said, and nothing goes out without it. */
export async function signedPlan<P extends { cuts?: FilmCut[]; music?: FilmRenderPlan["music"]; carries?: FilmRenderPlan["carries"]; rants?: FilmRenderPlan["rants"]; layers?: FilmRenderPlan["layers"] }>(env: Env, built: P): Promise<{ problem: string } | { plan: P }> {
  const sign = signerFor(env), list = built.cuts ?? [];
  const voiceUrls = await Promise.all(list.map((c) => (c.voiceKey ? sign(c.voiceKey) : null)));
  if (list.some((c, i) => c.voiceKey && !voiceUrls[i])) return { problem: "Couldn't give the encoder a way to read your recording." };
  const clipUrls = await Promise.all(list.map((c) => (c.clipKey ? sign(c.clipKey) : null)));
  if (list.some((c, i) => c.clipKey && !clipUrls[i])) return { problem: "Couldn't give the encoder a way to read one of your clips." };
  /* A montage's videos, each signed as a clip is. */
  const montageUrls = await Promise.all(list.map((c) => (c.montageClips ? Promise.all(c.montageClips.pieces.map((p) => (p ? sign(p.key) : null))) : null)));
  if (list.some((c, i) => c.montageClips?.pieces.some((p, k) => p && !montageUrls[i]?.[k]))) return { problem: "Couldn't give the encoder a way to read one of the montage's videos." };
  /* A take over its shot's picture, signed as a clip is. */
  const insetUrls = await Promise.all(list.map((c) => (c.inset ? sign(c.inset.key) : null)));
  if (list.some((c, i) => c.inset && !insetUrls[i])) return { problem: "Couldn't give the encoder a way to read your recording." };
  /* What was drawn for it from scratch. */
  const pieceUrls = await Promise.all(list.map((c) => Promise.all((c.pieces ?? []).map((p) => sign(p.key)))));
  if (pieceUrls.some((u) => u.some((x) => !x))) return { problem: "Couldn't give the encoder a way to read what was drawn for a shot." };
  /* The clip a title dissolves out of. */
  const mixUrls = await Promise.all(list.map((c) => (c.mix ? sign(c.mix.key) : null)));
  if (list.some((c, i) => c.mix && !mixUrls[i])) return { problem: "Couldn't give the encoder a way to read one of your clips." };
  /* Whoever is cut out of a clip. */
  const cutUrls = await Promise.all(list.map((c) => (c.cutout ? sign(c.cutout.key) : null)));
  if (list.some((c, i) => c.cutout && !cutUrls[i])) return { problem: "Couldn't give the encoder a way to read one of your clips." };
  /* A clip heard across the edge of a part, from the shot the other side of it (src/film-parts.ts). */
  const carryUrls = await Promise.all((built.carries ?? []).map((c) => (c.key ? sign(c.key) : null)));
  if ((built.carries ?? []).some((c, i) => c.key && !carryUrls[i])) return { problem: "Couldn't give the encoder a way to read one of your clips." };
  const musicUrl = built.music?.key ? await sign(built.music.key) : null;
  if (built.music?.key && !musicUrl) return { problem: "Couldn't give the encoder a way to read the video's music." };
  const rantUrls = await Promise.all((built.rants ?? []).map((x) => sign(x.key)));
  if (rantUrls.some((u) => !u)) return { problem: "Couldn't give the encoder a way to read the video's music." };
  const layerUrls = await Promise.all((built.layers ?? []).map((x) => sign(x.key)));
  if (layerUrls.some((u) => !u)) return { problem: "Couldn't give the encoder a way to read one of the layers of the video's music." };
  const cuts = list.map((c, i) => ({
    ...c,
    ...(voiceUrls[i] ? { voiceUrl: voiceUrls[i] as string } : {}),
    ...(clipUrls[i] ? { url: clipUrls[i] as string } : {}),
    ...(c.montageClips ? { montageClips: { ...c.montageClips, pieces: c.montageClips.pieces.map((p, k) => (p ? { ...p, url: montageUrls[i]?.[k] as string } : null)) } } : {}),
    ...(c.inset ? { inset: { ...c.inset, url: insetUrls[i] as string } } : {}),
    ...(c.pieces ? { pieces: c.pieces.map((p, k) => ({ ...p, url: pieceUrls[i]![k] as string })) } : {}),
    ...(c.mix ? { mix: { ...c.mix, url: mixUrls[i] as string } } : {}),
    ...(c.cutout ? { cutout: { ...c.cutout, url: cutUrls[i] as string } } : {}),
  }));
  const plan: P = {
    ...built,
    ...(built.cuts ? { cuts } : {}),
    ...(built.carries ? { carries: built.carries.map((c, i) => (carryUrls[i] ? { ...c, url: carryUrls[i] as string } : c)) } : {}),
    ...(built.music ? { music: { ...built.music, url: musicUrl as string } } : {}),
    ...(built.layers ? { layers: built.layers.map((x, i) => ({ ...x, url: layerUrls[i] as string })) } : {}),
    ...(built.rants ? { rants: built.rants.map((x, i) => ({ ...x, url: rantUrls[i] as string })) } : {}),
  };
  return { plan };
}

/** One section of the film as the player plays it, counted from where it starts. */
export function sectionShots(shots: PlayShot[], section: string): PlayShot[] {
  const mine = shots.filter((s) => s.section === section), t = mine[0]?.startS ?? 0;
  return mine.map((s) => ({ ...s, startS: Math.round((s.startS - t) * 1000) / 1000 }));
}

/** The film's plan with its pictures left by their place in storage (src/film-parts.ts, pictureAt), for whatever makes only some of it. */
export async function planByPlace(env: Pick<Env, "DB">, projectId: string, now: FilmNow, shots: PlayShot[]): Promise<FilmRenderPlan> {
  const paths = new Set(shots.flatMap((s) => [s.scene ? null : s.depth, ...(s.scene ? Object.values(s.stage?.pictures ?? {}) : [s.image, ...(s.montage?.cuts.filter((c) => !c.video).map((c) => c.image) ?? [])])]).filter((p): p is string => Boolean(p)));
  return await planNow(env, projectId, now, shots, Object.fromEntries([...paths].map((p) => [p, pictureAt(p)])));
}

/** The film written down to be made in parts, or one section of it (src/film-long.ts). Its pictures are left by their place in storage, and put in as each part is made. */
export async function startLong(env: Env, who: MakingWho, now: FilmNow, shots: PlayShot[], section: string | null, over: { format?: FilmRenderPlan["format"]; hear?: true } = {}): Promise<{ problem: string } | Making> {
  const parts = filmParts(shots).filter((p) => section === null || p.section === section);
  if (!parts.length) return { problem: "That section isn't in the video any more." };
  const plan = await planByPlace(env, who.projectId, now, shots);
  return await startMaking(env, who, plan, parts, over);
}

/** What a render says while it waits to be started again, and how long that is: the machine that stopped has to be gone first. */
/** How soon an export whose sound is still being cleaned up looks again, and the longest it waits for it. What isn't done by then is heard as it was recorded. */
export const SOUNDS_AGAIN_S = 10, SOUNDS_WAIT_MS = 40 * 60_000;
export const AGAIN_STAGE = "the machine making it stopped, so it is starting again", AGAIN_AFTER_S = 45;

/**
 * The job: the film as it stands when the job runs, drawn and sent to the
 * encoder, the file kept in storage beside the cut's renders. Every failure
 * says what failed and is metered, as a cut's render is.
 */
export async function runFilmRender(env: Env, opts: { userId: string; projectId: string; renderId: string; jobId: string; encodeId?: string; since?: number; /** Being made in parts: where that has got to. */ look?: LongAsk; /** It has been started again once already. */ again?: true }, send: (m: PartAsk) => Promise<unknown> = async () => undefined): Promise<{ encodeId: string; since: number } | { look: LongAsk; since: number } | { sounds: true; since: number } | { again: true } | void> {
  const { jobId, renderId } = opts;
  const t0 = Date.now();
  /* When the render began, across every job that has waited on it. */
  const since = opts.since ?? t0;
  const cancelled = async () => {
    const row = await env.DB.prepare(`SELECT state FROM jobs WHERE id=?`).bind(jobId).first<{ state: string }>();
    return !row || row.state === "failed";
  };
  const waiting = {
    deadlineMs: FILM_RENDER_DEADLINE_MS,
    since,
    handOffMs: HAND_OFF_MS,
    cancelled: async () => { await beatJob(env.DB, jobId); return await cancelled(); },
    onProgress: (st: EncodeStatus) => advance(env.DB, jobId, 10 + Math.round((st.pct / 100) * 75), st.total > 1 && st.done > 0 ? `${st.stage} — ${st.done} of ${st.total}` : st.stage),
  };
  const fail = async (message: string) => {
    await failJob(env.DB, jobId, message);
    await env.DB.prepare(`UPDATE renders SET state='failed', error=? WHERE id=?`).bind(message, renderId).run();
    await tellExport(env, renderId, message);
    await meter(env.DB, { user_id: opts.userId, job_id: jobId, job_type: "render", cpu_ms: Date.now() - t0, outcome: "failed" }).catch(() => undefined);
  };
  const who: MakingWho = { userId: opts.userId, projectId: opts.projectId, id: renderId, jobId, to: `u/${opts.userId}/renders/${renderId}.mp4` };
  /* One look at a film that is made in parts (src/film-long.ts), and what came of it. */
  const look = async (ask: LongAsk): Promise<{ look: LongAsk; since: number } | void> => {
    if (await cancelled()) return void (await madeIt(env, who));
    const got = await lookIn(env, who, ask, send, cancelled);
    if (got.state === "going") return { look: got.ask, since };
    if (got.state === "failed") return void (await fail(got.why));
    await kept(who.to, got.size, got.secs, got.secs, got.loudness);
    await madeIt(env, who);
  };
  try {
    if (opts.look) return await look(opts.look);
    /* TAKEN ON FROM ANOTHER JOB (`StillEncoding`): the render is already going on its encoder; this waits on it, and collects it. */
    if (opts.encodeId) {
      const encoder = encoderFor(env, `render-${renderId}`);
      if (!encoder) return void (await fail("Rendering isn't available yet — the encoder isn't running."));
      const row = await env.DB.prepare(`SELECT duration_s FROM renders WHERE id=?`).bind(renderId).first<{ duration_s: number | null }>();
      const res = await encode(encoder, null, { ...waiting, resume: opts.encodeId });
      return void (await collect(res, row?.duration_s ?? 0));
    }
    const owned = await env.DB.prepare(`SELECT id FROM v2_projects WHERE id=? AND user_id=? AND deleted_at IS NULL`).bind(opts.projectId, opts.userId).first();
    const plan = owned ? await getFilmPlan(env.DB, opts.projectId) : null;
    if (!plan) return void (await fail("That video isn't there any more."));
    await startJob(env.DB, jobId, "drawing the shots");
    await env.DB.prepare(`UPDATE renders SET state='running' WHERE id=?`).bind(renderId).run();

    const now = await filmNow(env.DB, opts.projectId, plan);
    const shots = shotsNow(now);
    if (!shots.length) return void (await fail("There's nothing in the video to render yet."));
    /* Its sound first (src/film-studio.ts): what goes out is what every line sounds like cleaned up, and not whichever of them happened to be done. */
    const todo = soundsLeft(now, shots);
    if (!nothingLeft(todo) && env.ALIGN && env.JOBS && Date.now() - since < SOUNDS_WAIT_MS) {
      const n = await askSounds(env.DB, (m) => sendJob(env, m), opts.userId, opts.projectId, todo);
      await advance(env.DB, jobId, 3, `cleaning up the sound: ${n} left`);
      return { sounds: true, since };
    }
    /* And the music made out of what somebody says, which is seconds. One that can't be made is left out. */
    const rants = env.JOBS && Date.now() - since < SOUNDS_WAIT_MS ? rantsLeft(shots, await rantsOf(env.DB, opts.projectId)) : [];
    if (rants.length) {
      await askRants(env.DB, (m) => sendJob(env, m), opts.userId, opts.projectId, rants);
      await advance(env.DB, jobId, 4, "making music out of what they said");
      return { sounds: true, since };
    }
    /* And whatever is drawn from scratch. What can't be is left out, and its shot is as it was. */
    const undrawn = (env.DRAW || env.DRAW_URL) && env.JOBS && Date.now() - since < SOUNDS_WAIT_MS ? piecesLeft(shots, now.pieces) : [];
    if (undrawn.length) {
      await askPieces(env.DB, (m) => sendJob(env, m), opts.userId, opts.projectId, undrawn);
      await advance(env.DB, jobId, 5, `drawing what was made for it: ${undrawn.length} left`);
      return { sounds: true, since };
    }
    /* What the film is at this moment, kept on the render: the film moves on, and the list of renders says what each one was (filmRenders). */
    const stood = filmStands(now.film);
    await env.DB.prepare(`UPDATE renders SET made=?, shots=?, recorded=?, lines=?, of_film=? WHERE id=?`).bind(stood.made, stood.shots, stood.recorded, stood.lines, await videoIs(env.DB, opts.projectId, now), renderId).run();
    /* Longer than one machine can make in one go, or one section by itself: in parts, each kept (src/film-long.ts). */
    const section = (await env.DB.prepare("SELECT section FROM renders WHERE id = ?").bind(renderId).first<{ section: string | null }>())?.section ?? null;
    if (section !== null || isLong(playTotal(shots))) {
      const making = await startLong(env, who, now, shots, section);
      if ("problem" in making) return void (await fail(making.problem));
      const whole = making.secs + (making.join.loop ? making.join.loop.hold + making.join.loop.turn : 0);
      await env.DB.prepare(`UPDATE renders SET duration_s=? WHERE id=?`).bind(Math.max(1, Math.round(whole)), renderId).run();
      return await look({});
    }
    const made = await filmForEncoder(env, opts.projectId, now, shots);
    if ("problem" in made) return void (await fail(made.problem));
    const { built, plan: withUrls } = made;

    await env.DB.prepare(`UPDATE renders SET duration_s=? WHERE id=?`).bind(Math.max(1, Math.round(fileS(built))), renderId).run();
    const encoder = encoderFor(env, `render-${renderId}`);
    if (!encoder) return void (await fail("Rendering isn't available yet — the encoder isn't running."));
    await advance(env.DB, jobId, 10, "putting it together");

    const res = await encode(encoder, withUrls, waiting);
    await collect(res, fileS(built));
  } catch (err) {
    if (err instanceof StillEncoding) return { encodeId: err.id, since };
    if (err instanceof Cancelled) return;
    /*
     * ONCE MORE, BY ITSELF (decision 194). A machine is taken away under a
     * render now and then: an update goes live, or it is moved. That was the
     * person's to notice and press again, twenty minutes later. Everything the
     * film is made of is where it was, so it is started again, once, on a
     * machine of its own; a second failure is said.
     */
    if (!opts.again && Date.now() - since < FILM_RENDER_DEADLINE_MS && !(await cancelled())) {
      console.log(`[why] film render ${renderId} starts again: ${err instanceof Error ? err.message : String(err)}`);
      await advance(env.DB, jobId, 2, AGAIN_STAGE);
      await meter(env.DB, { user_id: opts.userId, job_id: jobId, job_type: "render", cpu_ms: Date.now() - since, outcome: "failed" }).catch(() => undefined);
      return { again: true };
    }
    if (err instanceof EncodeError) return void (await fail(plainWhy(err, RENDER_FAILED, `video render ${renderId}`)));
    const timedOut = err instanceof Error && /timeout|abort/i.test(err.name + err.message);
    await fail(timedOut ? "The encoder didn't finish in time. It may be busy — try again." : plainWhy(err, RENDER_FAILED, `video render ${renderId}`));
  }

  /** The finished file, kept, and the render and its job closed out. */
  async function collect(res: Response, promisedS: number): Promise<void> {
    await advance(env.DB, jobId, 88, "saving it");
    const key = `u/${opts.userId}/renders/${renderId}.mp4`;
    const size = await putFromResponse(env.MEDIA, key, res, { contentType: "video/mp4" });
    await kept(key, size, Number(res.headers.get("x-duration-s")) || 0, promisedS, res.headers.get("x-loudness"));
  }

  async function kept(key: string, size: number, seconds: number, promisedS: number, loudness: string | null): Promise<void> {
    const measuredS = Math.round(seconds);
    /* How loud it came out, measured on the file (src/loudness.ts): the export check's Sound line reads it. */
    const { lufs, truePeak } = parseLoudnorm(loudness ?? "");
    await env.DB
      .prepare(`UPDATE renders SET state='ready', r2_key=?, bytes=?, duration_s=?, promised_s=?, lufs=?, true_peak=? WHERE id=?`)
      .bind(key, size, measuredS || Math.round(promisedS), Math.round(promisedS), lufs, truePeak, renderId)
      .run();
    await meter(env.DB, { user_id: opts.userId, job_id: jobId, job_type: "render", cpu_ms: Date.now() - since, bytes_stored: size, outcome: "found" });
    await finishJob(env.DB, jobId);
    await tellExport(env, renderId, null);
  }
}

/**
 * How long a film's render may take in all, and how long one job waits on
 * it before handing it on (`StillEncoding`): under the queue's fifteen
 * minutes, with room to collect the file. The sample film, twenty minutes
 * and forty-nine shots, took 56 minutes on a two-core run of the encoder
 * (21 Dec): 11 to cut and join, 45 to finish the look over it. Production's
 * encoder has four cores, and the grade now costs 40% less (src/house.ts),
 * which still leaves a twenty-minute film past one job's fifteen minutes.
 */
export const FILM_RENDER_DEADLINE_MS = 60 * 60 * 1000;
export const HAND_OFF_MS = 11 * 60 * 1000;
