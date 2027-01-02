/**
 * THE HOUSE LOOK: what every film gets without anyone choosing it.
 *
 * The owner's ask (20 Dec): "it should just basically develop a certain
 * style… a level of quality that is just there from the start. We don't want
 * the user to create a style." And his own taste for the films he makes: the
 * dark cinematic look — gradients, glowing light, gauzy depth — with no amber
 * anywhere.
 *
 * Until this, a film was its shots, each finished on its own terms: a
 * drawing on flat near-black, a generated picture, a clip, a ghost card, cut
 * together with nothing that made them one film. The house look is the
 * layer over all of them, the same in the file and in the player:
 *
 *   FINISH   one picture laid over every frame: a cool light from the top
 *            left, a fainter one from the bottom right, and the edges taken
 *            down. Drawn here as SVG (graphics are code, never pixels); the
 *            encoder rasterises it once and lays it over the film, and the
 *            player lays the same SVG over its stage.
 *   GRADE    a little more contrast, a little less colour, the shadows
 *            nudged cool, and a fine moving grain (the encoder's own filters;
 *            the player's grain is an SVG noise over the stage).
 *   CHAPTERS each section opens with its number and its title, low on the
 *            left, for CHAPTER_S seconds, faded in and out.
 *   SOUND    a soft rush of air into each new section, and, when the film
 *            has no music of its own, a quiet low bed that ducks under the
 *            voice. Made from noise and sine waves by the encoder, so there
 *            is nothing to license.
 *
 * A film-wide rule, `house`, on from the start (src/film-wide.ts): switched
 * off, the film is its shots and nothing over them, as before.
 */

import { hasLayers } from "./film-layers.ts";
import { signText } from "./film-sign.ts";
import { COLD_OPEN } from "./film-cold-open.ts";
import { cssTone, eqFor, FINISH, FINISH_DEFAULT, GLOW_LIGHT, type FinishName } from "./film-finish.ts";
import { FW, FH } from "./sketch.ts";
import type { PlayShot } from "./film-player.ts";

/** The house colours. A cool light and a violet one: no amber, anywhere. */
export const HOUSE = {
  light: "#8FB4FF",
  second: "#A98CFF",
  ink: "#EEF0F6",
  dim: "rgba(238,240,246,0.62)",
} as const;

/**
 * The finish laid over every frame, at the frame's own size (960 × 540, the
 * size every frame in src/film-render.ts is drawn at). Transparent where
 * nothing is laid: the picture under it shows through.
 */
export const finishSvg = (edges: number, light: number): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${FW} ${FH}" width="${FW}" height="${FH}" preserveAspectRatio="none">` +
  `<defs>` +
  `<radialGradient id="hl" cx="0.16" cy="0.08" r="0.75"><stop offset="0" stop-color="${HOUSE.light}" stop-opacity="${light}"/><stop offset="0.55" stop-color="${HOUSE.light}" stop-opacity="${Math.round(light * 250) / 1000}"/><stop offset="1" stop-color="${HOUSE.light}" stop-opacity="0"/></radialGradient>` +
  `<radialGradient id="h2" cx="0.92" cy="0.96" r="0.6"><stop offset="0" stop-color="${HOUSE.second}" stop-opacity="${Math.round(light * 625) / 1000}"/><stop offset="1" stop-color="${HOUSE.second}" stop-opacity="0"/></radialGradient>` +
  `<radialGradient id="hv" cx="0.5" cy="0.5" r="0.75"><stop offset="0.55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="${edges}"/></radialGradient>` +
  `</defs>` +
  `<rect width="${FW}" height="${FH}" fill="url(#hl)"/><rect width="${FW}" height="${FH}" fill="url(#h2)"/><rect width="${FW}" height="${FH}" fill="url(#hv)"/>` +
  `</svg>`;

export const FINISH_SVG = finishSvg(FINISH.house.edges, FINISH.house.light);

/** The player's grain: a fine noise, drawn as SVG and laid over its stage. The encoder's is its own noise filter (HOUSE_GRADE). */
export const GRAIN_SVG =
  `<svg xmlns="http://www.w3.org/2000/svg" width="220" height="220"><filter id="g"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" stitchTiles="stitch"/></filter><rect width="220" height="220" filter="url(#g)"/></svg>`;

/**
 * The grade, as the encoder's filters: contrast up a touch, colour down a
 * touch. Then the shadows a little blue and the highlights left neutral
 * (warming them is the amber this look avoids), and a fine grain that
 * moves — each its own part of the plan (`HOUSE_SHADOWS`, `HOUSE_GRAIN`).
 *
 * WHY IN PARTS. This was one filter list, with ffmpeg's colorbalance for the
 * blue and a grain on every plane, and it was the slow end of a long film:
 * a twenty-minute film took 45 minutes to finish on the encoder's two-core
 * twin (21 Dec), because colorbalance turns every pixel into RGB and back
 * (49 s a minute of 1080p, against 22 s for the encode itself) and the
 * grain on the colour planes cost 22 s more. The blue now goes into the
 * colour-difference planes through a mask made from how dark each pixel
 * is, so it is still the shadows and not the highlights; the grain is on
 * brightness only. The same frame, graded both ways, differs by one level
 * in 255 on average; the grade costs 45 s a minute of 1080p instead of 113,
 * and two minutes of the sample film finished in 168 s instead of 281.
 */
export const HOUSE_GRADE = "eq=contrast=1.06:saturation=0.9:gamma=0.98";

/**
 * The shadows' blue: `u` added to the blue-difference plane and `v` to the
 * red-difference plane, at full strength in black and none from a
 * brightness of 255/`below` up.
 */
export const HOUSE_SHADOWS = { u: 4, v: -1, below: 2.2 } as const;

/** The grain: how strong, on brightness only, moving every frame. */
export const HOUSE_GRAIN = 5;

/** How long a chapter mark stays, and how long it takes to come and go. */
export const CHAPTER_S = 3.2;
export const CHAPTER_FADE_S = 0.45;

const esc = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** A title too long for one line goes on two, broken at a word. */
function titleLines(title: string, per = 34): string[] {
  const words = title.trim().split(/\s+/);
  const out: string[] = [];
  let cur = "";
  for (const w of words) {
    if (cur && (cur + " " + w).length > per) {
      out.push(cur);
      cur = w;
    } else cur = cur ? cur + " " + w : w;
  }
  if (cur) out.push(cur);
  /* Two lines at most: a longer title ends where the second line does, and says so. */
  return out.length > 2 ? [out[0], `${out[1]}…`] : out;
}

/**
 * A section's chapter mark: its number and its title, low on the left, over
 * a soft dark fall-off so it reads over any picture. Transparent elsewhere.
 * The font is the product's one face (src/ui/tokens.ts).
 */
export function chapterSvg(n: number, title: string, font: string): string {
  const lines = titleLines(title);
  const base = FH - 70 - (lines.length - 1) * 38;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${FW} ${FH}" width="${FW}" height="${FH}">` +
    `<defs><linearGradient id="cf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.55"/></linearGradient></defs>` +
    `<rect x="0" y="${FH - 220}" width="${FW}" height="220" fill="url(#cf)"/>` +
    `<rect x="56" y="${base - 58}" width="28" height="2" fill="${HOUSE.light}"/>` +
    `<text x="96" y="${base - 51}" font-family="${esc(font)}" font-size="15" letter-spacing="2" fill="${HOUSE.light}">${String(n).padStart(2, "0")}</text>` +
    lines.map((l, i) => `<text x="56" y="${base + i * 38}" font-family="${esc(font)}" font-size="32" font-weight="600" fill="${HOUSE.ink}">${esc(l)}</text>`).join("") +
    `</svg>`
  );
}

/** The soft rush of air into a section: where it peaks, before the cut, so the cut lands on it. */
export const WHOOSH_LEAD_S = 0.35;
export const WHOOSH_S = 0.7;
/** The bed's level under no voice, and how far it ducks under one. Quiet: it is felt more than heard. */
export const BED_LEVEL = 0.05;

export interface HouseChapter {
  /** When the section starts, in film seconds. */
  start: number;
  svg: string;
}

export interface HousePlan {
  /** The finish laid over every frame. */
  finish: string;
  /** The encoder's grade. */
  grade: string;
  /** The shadows' blue, through a mask of how dark each pixel is (`HOUSE_SHADOWS`). */
  shadows: { u: number; v: number; below: number };
  /** How much of a blurred, brighter copy is laid over the picture, and how much brighter it is. Absent for none. */
  glow?: { over: number; light: number };
  /** The grade as the page draws it: CSS filters. */
  css: string;
  /** The grain's strength, on brightness only (`HOUSE_GRAIN`). */
  grain: number;
  chapters: HouseChapter[];
  chapterS: number;
  fadeS: number;
  /** When each rush of air starts, in film seconds, and how long it lasts. */
  whooshes: number[];
  whooshS: number;
  /** The low bed, when the film has no music of its own; how loud, and where the film ends. */
  bed: { level: number; end: number; silent: Array<[number, number]> } | null;
}

/**
 * The house look for a film, from the shots the player plays: a chapter mark
 * at the start of each section, a rush of air into each section after the
 * first, and the bed unless the film has music. `font` is the face the
 * frames are set in.
 */
export function housePlan(shots: PlayShot[], o: { music: boolean; font: string; /** Which finish (src/film-finish.ts). */ finish?: FinishName; /** The name in the corner (src/film-sign.ts), for the encoder: the page lays its own. */ sign?: string; /** The scenes have music of their own (src/scene-score.ts): the bed stops for them. */ scored?: boolean; /** The film's own sounds are made for it (src/film-underscore.ts): no bed and no rush of air of the house's. */ sounds?: boolean; /** Each section's number and title, a rule of its own (`sections`, decision 279). Absent is on. */ titles?: boolean; /** The house look itself is off and the titles aren't: they are all there is. */ bare?: boolean }): HousePlan {
  /* A section told as one scene opens on its own picture: no title is laid over it, and no rush of air (src/film-staged.ts). Nor over one that opens on a title card: two titles at once are neither. */
  const card = (s: PlayShot) => Boolean(s.title) || s.drawing?.design === "title";
  /* Nor over a cold open: what it is called comes after it, and it isn't one of the film's parts. */
  const firsts = shots.filter((s, i) => s.sceneTitle !== COLD_OPEN && (i === 0 || s.section !== shots[i - 1].section) && !s.scene && !shots.some((x) => card(x) && x.startS >= s.startS && x.startS < s.startS + CHAPTER_S));
  const end = shots.length ? shots[shots.length - 1].startS + shots[shots.length - 1].dur : 0;
  return {
    ...(o.bare ? BARE : finishOf(o.finish, o.sign)),
    /* A section shorter than its mark would carry the mark into the next one: it gets none. */
    chapters: o.titles === false ? [] : firsts.filter((s) => sectionLength(shots, s.section) >= CHAPTER_S + 0.5).map((s) => ({ start: s.startS, svg: chapterSvg(s.sceneN - (shots[0]?.sceneTitle === COLD_OPEN ? 1 : 0), s.sceneTitle, o.font) })),
    chapterS: CHAPTER_S,
    fadeS: CHAPTER_FADE_S,
    whooshes: o.sounds || o.bare ? [] : firsts.filter((s) => s !== shots[0]).map((s) => Math.max(0, Math.round((s.startS - WHOOSH_LEAD_S) * 1000) / 1000)),
    whooshS: WHOOSH_S,
    /* The bed is the film's music when it has none, so it keeps the music's one rule about silence: it stops under a shot planned as silence (src/film-music.ts, musicLevel). */
    bed: o.music || hasLayers(shots) || o.sounds || o.bare || end <= 0 ? null : { level: BED_LEVEL, end, silent: shots.filter((s) => s.sound.mode === "silence" || s.music === "out" || s.dead !== undefined || (o.scored && s.scene)).map((s): [number, number] => [s.startS + (s.dead ?? 0), s.startS + s.dur]) },
  };
}

/** Nothing laid over the picture and nothing done to it: what the titles stand on when the house look is off. */
const BARE: Pick<HousePlan, "finish" | "grade" | "shadows" | "grain" | "css"> = { finish: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${FW} ${FH}" width="${FW}" height="${FH}"></svg>`, grade: "null", shadows: { u: 0, v: 0, below: 2.2 }, grain: 0, css: "none" };
/** What a film's rules ask of the house look, for `housePlan`: nothing when it and the titles are both off. */
export const houseAsks = (w: { house?: boolean; sections?: boolean; finish?: FinishName; sign?: string }): { finish?: FinishName; sign?: string; titles?: boolean; bare?: boolean } | undefined =>
  w.house ? { finish: w.finish, sign: w.sign, ...(w.sections === false ? { titles: false } : {}) } : w.sections ? { bare: true } : undefined;

/** One finish, as the plan carries it. The house's is the one there always was, to the letter. */
function finishOf(name: FinishName = FINISH_DEFAULT, sign = ""): Pick<HousePlan, "finish" | "grade" | "shadows" | "grain" | "glow" | "css"> {
  const f = FINISH[name];
  return { finish: sign ? finishSvg(f.edges, f.light).replace(/<\/svg>$/, () => `${signText(sign)}</svg>`) : finishSvg(f.edges, f.light), grade: name === FINISH_DEFAULT ? HOUSE_GRADE : eqFor(f.tone), shadows: { ...f.shadows }, grain: f.grain, css: cssTone(f.tone), ...(f.glow ? { glow: { over: f.glow, light: GLOW_LIGHT } } : {}) };
}

const sectionLength = (shots: PlayShot[], section: string): number =>
  shots.filter((s) => s.section === section).reduce((n, s) => n + s.dur, 0);
