/**
 * WHAT THE PLAYER PLAYS — the film, shot by shot, as the page's player needs
 * it (the canvas's Now column, design/canvas Studio.dc.html, "NOW: the
 * player").
 *
 * Every scene's last need is "Play it once, start to finish", and until now
 * nothing could. This is the film as the player reads it: each shot's time,
 * what is on screen and how it is shown, what is heard, and the take to hear
 * when the line is in your voice. Built on the server from the computed film
 * — the one composition (src/film-store.ts, filmFrom) — so the player can't
 * show a different film from the page beside it.
 *
 * HOW EACH SHOT IS SHOWN, the canvas's way:
 *
 *   - a drawing is drawn, moving, by the drawing code the server drew it with
 *     (src/sketch.ts, drawingEngine); a title card is its own words, drawn
 *     the way a card always is (`cardDrawing`);
 *   - a shot nobody has made yet is a ghost: what it will be, faint, and said
 *     to be not made yet ("A ghost — not made yet");
 *   - something real — a find, the archive, a shot still wanted — is framed
 *     with what it shows. A find Scout verified carries its source and its
 *     moment, linked there: nothing is downloaded from it (invariant 9).
 *     Once it is cleared and the film is playing, it plays in the
 *     platform's own player, from its moment, for the shot's length
 *     (src/find-embed.ts). This used to say nothing is played from a find
 *     here. The rule that mattered was never "don't show it": it is "don't
 *     take it", and the platform's embed shows it without taking it;
 *   - you, on camera, is the canvas's line-drawn figure until you film it.
 *
 * WHAT IS HEARD: your take, where the line is recorded — the newest, as the
 * booth and the film use; and where it isn't, the words, arriving as they'd
 * be said, with nothing played. A breath and a silence are what they say.
 *
 * THE FILM-WIDE RULES decide three things about every shot (src/film-wide.ts,
 * the canvas's `topsOf`): the first shot of a section dissolves in, or cuts;
 * a found shot that is in the film carries its credit on screen, or the
 * credits roll together at the end; a spoken line carries its captions, or
 * doesn't. None of it is kept on the shot — it is worked out here from the
 * rules as they stand, every time (invariant 1).
 *
 * PURE. The data only; src/ui/pages/film-player.ts draws it and plays it.
 */

import { openPlace, PLACE_NAMES } from "./open-places.ts";
import { type PieceOn, type Pieces, withPieces } from "./film-pieces.ts";
import type { MeFile } from "./screen-me.ts";
import { type Even, withLevels, type Sounds } from "./film-studio.ts";
import type { PageShot } from "./film-page.ts";
import { pageOn, sayOn } from "./page-words.ts";
import { aged } from "./film-age.ts";
import { mapReads } from "./geo-places.ts";
import { withGeo } from "./geo.ts";
import type { Tone } from "./film-finish.ts";
import { matched } from "./film-light.ts";
import { postAt } from "./film-post-at.ts";
import { stopsDead } from "./film-music.ts";
import { CROSS_NEEDS_S, CROSS_S, eyePath, type CrossKind, type CrossWhy, type Entering, type Into, type Leaving } from "./film-cross.ts";
import { STUTTER_NEEDS_S } from "./film-stutter.ts";
import { fadeAt, type FadeAt } from "./film-fade.ts";
import { softAt, type SoftAt } from "./film-soft.ts";
import { toneAt, type ToneAt } from "./film-tone.ts";
import { coverMark, drawnMark, faceKnown, placeFollowed, RING_WIDE, sweepOf, type DrawnMark, type Mark, type MarkedOn } from "./film-mark.ts";
import { behindAt, behindSvg, cutoutFor, PICKED, TWICE_MOST, wantsCutout, type CutoutAsked, type CutoutWhy, type ShotCutout } from "./film-cutout.ts";
import type { PointAsked, PointTrack } from "./film-follow.ts";
import { jumps, onScreen, OVER_LETTERS, settled, whenSaid, type OnScreen } from "./film-over.ts";
import { hasWords } from "./film-plan.ts";
import { FETCHED_TERMS, ownFootage } from "./home-fetch.ts";
import { findEmbed } from "./find-embed.ts";
import type { ComputedFilm, PictureState } from "./film-plan.ts";
import { findFrom, type Find, clipsOfFind } from "./film-crew.ts";
import { isFilmed, sayAt, takeSpan, type FilmTake, type TakeLayout } from "./film-takes.ts";
import { depthOfShot, drawingOf, pictureOf, pictureSrc, type FilmDrawing } from "./film-drawings.ts";
import { depthSrc } from "./film-depth.ts";
import { needsDepth } from "./depth-move.ts";
import { isTitleCard, titleDrawing, withTitles } from "./film-title.ts";
import { cardDrawing, lineDrawing, type Drawing, type Shown } from "./sketch.ts";
import { findDrawing } from "./find-card.ts";
import { withJoins } from "./film-joins.ts";
import { withCount, type CountOn } from "./film-count.ts";
import { withNamesOut, type KeptOut, type NameHit } from "./film-names.ts";
import { datedClip, videoKey, whoseClip, type Abouts } from "./video-about.ts";
import { withScenes, type FilmScene, type Stage } from "./film-staged.ts";
import { pictureNeed } from "./film-needs.ts";
import { WIDE_DEFAULT, type Wide } from "./film-wide.ts";
import { DEPICTION_LABEL } from "./pictures.ts";
import { zoomHold } from "./screen-zoom.ts";
import { holdAt, lockRun, type FaceHold, type LockCut, type LockWhy } from "./face-lock.ts";
import { gapSecs, gapsIn } from "./film-gaps.ts";
import { withRants, type RantOn } from "./film-rant.ts";
import { allBeside, bestAsked, CLIP_KINDS, CLIP_REAL, clipOf, clipSrc, wholeSrc, cutsOn, faceMarked, isPhoto, lostWords, piecesOn, toldLook, type FilmClip } from "./film-clips.ts";
import { claimsOf } from "./film-claims.ts";
import type { Camera, CameraMove, MusicHere, SectionRule } from "./film-plan.ts";
import { rampable, spanSays, type Ramp } from "./film-ramp.ts";
import { BACK_S, cutsOnWords, onScreenS, phraseStarts } from "./film-pace.ts";
import { fixedStarts, buildStarts, listStarts, wipeStart, lookOver, montageCuts, MONTAGE_LEAST, MONTAGE_MOST, musicEdges, swingFor, tilesFor } from "./film-montage.ts";
import { framed, type FrameAt } from "./film-frame.ts";
import { withLayers, type LayerAt, type LayerFile, type LayerPlay } from "./film-layers.ts";
import { roomMark, screensFor } from "./film-screens.ts";
import { CHAPTER_S } from "./house.ts";
import { barsIn, beatsIn, type Beat } from "./film-tempo.ts";

/* "globe" is a generated picture wrapped on a ball that code turns (src/globe.ts): `image` is its surface. */
export type ShotLook = "drawing" | "picture" | "globe" | "clip" | "ghost" | "framed" | "you" | "hold" | "credits";

/** The looks a speed ramp is drawn over: a still, a shot that is still its words, and a drawing, which it covers. A clip and a globe move already, and a ramp doesn't go over them. */
export const RAMP_LOOKS: readonly ShotLook[] = ["picture", "ghost", "framed", "drawing"];

/** How a shot of an old film is framed: its picture's box, and the push. */
export interface ReelLook { /** All of its picture is seen, at its own shape (src/film-frame.ts, decision 288). */ fit?: true; /** Nothing of it is seen outside its place, which nothing else is laid over. */ cut?: true; /** Its light and colour brought to the rest of the film's (src/film-light.ts). */ tone?: Tone; box: [number, number, number, number]; push: number; /** Where on a black screen it is, and how fast it runs (decision 101). */ place?: [number, number, number, number]; rate?: number; /** It is stopped (decision 108), and the colour goes out of it over this much of its time, from 0 to 1. */ drain?: number; /** It jumps in closer at each of these, as parts of its time (src/film-over.ts, decision 121). */ closer?: number[]; /** Its face is held on one point (src/face-lock.ts, decision 114): the part shown is read from this at each moment, not from `box`. */ hold?: FaceHold }

/** A clip that starts on the best moment of its face, for the shot's page. */
export interface BestOn { cut: number; n: number; of: number | null; src: string; at: number; /** Where across the picture the face is. */ x: number }
export interface PlayShot {
  /** The frame asked for here, until the shots are put in it (src/film-frame.ts): never on one that is played. */
  frame?: FrameAt;
  /** What the music does on it, when the script or the person said (src/film-underscore.ts). */
  music?: MusicHere;
  /** What is said in its clip, made into the music from here on (src/film-rant.ts). */
  rant?: RantOn;
  /** What the script says the music’s layers do on it, and the ones that start on it (src/film-layers.ts). */
  layered?: LayerAt[];
  layers?: LayerPlay[];
  section: string;
  sceneTitle: string;
  /** The scene's number in the film, and this shot's in the scene, from 1. */
  sceneN: number;
  shot: number;
  shots: number;
  startS: number;
  dur: number;
  look: ShotLook;
  /** The section is told as one scene (src/film-staged.ts): which, and how far into it this shot starts. It plays instead of the shot's own picture. */
  scene?: { key: string; at: number };
  /** The scene itself, on the section's first shot. */
  stage?: Stage;
  /** What the shot shows, in the plan's words. */
  what: string;
  /** The small label over the picture, in the canvas's words. */
  label: string;
  /** Drawn faint: a ghost, or a hold. */
  faint: boolean;
  /** For a drawing or a card: what to draw. */
  drawing: Shown | null;
  /** For a generated picture: where the page reads it from, and who made it with what. */
  image: string | null;
  made: { maker: string; model: string } | null;
  /**
   * For a generated picture: how the camera moves on it. A move that needs
   * the picture's depth (parallax, a rack focus) is carried only when the
   * depth has been read; until then the shot's camera is the slow push in,
   * which is what plays, here and in the render.
   */
  camera: ShotCamera | null;
  /** For a generated picture whose camera needs its depth: where the page reads the depth picture from. */
  depth?: string | null;
  /** For a shot that plays a clip of the person's own (src/film-clips.ts): where the page reads it from, and how long the browser said it is. */
  clip?: { src: string; durS: number | null; fromS: number; /** What they say becomes the music after them. */ rant?: true; /** Words of its quote that it doesn't play (src/film-clips.ts, `lostWords`). */ lost?: string; /** Seconds of quiet between its words that could go (src/film-gaps.ts). */ gap?: number; /** The same as a voice's: dB (src/film-studio.ts). */ level?: number; /** Evened out in the file, where it mutters and shouts (container/even.mjs); `level` is the nearest a page can play. */ even?: Even; /** Turned by the person, in dB, in `level` already. */ volume?: number; /** Where in its file it stops and holds, for a shot of an old film. */ tillS?: number; /** And for one: where its picture is in the file, and how far it is pushed in by the shot's end (`reelView`). */ view?: ReelLook; /** Its gaps, measured (src/clip-quiet.ts), for the joins to read; they take it off. */ quiet?: Array<[number, number]>; /** How far into the shot its own sound stops, when the person said to a part of a second. The joins read it and take it off. */ stop?: number; /** That is where the last word of its line ends (src/clip-words.ts): with somebody still talking after it, or with a gap. */ words?: "mid" | "gap"; sound: boolean; /** It is a line cut in to answer what was just said (decision 116). */ cutin?: true; /** It stays on them after their last word, with nothing under it (decision 122). */ linger?: true; /** What was just heard, again (decision 123). */ again?: true; /** The moments of it a tone is over, in seconds into the shot, when it is heard (decision 101). */ bleep?: Array<[number, number]> } | null;
  /** Drawn for it from scratch, in the order they go over it (src/film-pieces.ts). */
  pieces?: PieceOn[];
  /** A take read to camera drawn over the shot's own picture: in the top right corner, or as the right half with the picture beside it (src/film-takes.ts, TAKE_LAYOUTS). Played from its start, quiet; its sound is `sound.take`. */
  inset?: { src: string; durS: number | null; /** Filling it is for somebody who recorded their screen (src/screen-me.ts); a take that fills the frame is the shot's own picture. */ layout: TakeLayout; /** Where in the file it starts: the voice's own start. */ fromS?: number } | null;
  /** A title card set over a clip (src/film-title.ts): its words as one SVG, laid over the clip. */
  title?: string;
  /** The picture runs back at its end, from one second of its file to another, to where the next shot plays it from (decision 123). */
  rewind?: { at: number; from: number; to: number };
  /** Words of the narrator's on the screen over it, each from its moment (src/film-over.ts, decision 120). */
  notes?: OnScreen[];
  /** When everything playing stops dead, in seconds into it: the line after it is said into nothing (src/film-music.ts). */
  dead?: number;
  /** A real post is on it, by its address (src/film-posts.ts). */
  post?: string;
  /** Light goes across the cut into it (src/film-mark.ts, sweepOf). */
  sweep?: true;
  /** The picture gets here from the shot before by moving (src/film-cross.ts): how, or why it is a plain cut. On the shot before, how it goes. */
  /** Its clips are on old screens in a dark room (src/film-screens.ts). */ room?: true;
  cross?: CrossKind; /** What is gone into, where that is a frame in it. */ into?: Into; crossWhy?: CrossWhy; enter?: Entering; leave?: Leaving;
  /** It is grey, or grey until then (src/film-tone.ts). */
  tone?: ToneAt;
  /** The picture goes to white or to black (src/film-fade.ts): from when, and by when it is gone. */
  fade?: FadeAt;
  /** It comes into focus, or goes out of it (src/film-soft.ts). */
  soft?: SoftAt;
  /** Its clip catches as it starts (src/film-stutter.ts). */
  stutter?: true;
  /** Rings and arrows on it (src/film-mark.ts), and how one that is to go round a face got on: the face still being looked for, or not there. */
  marks?: DrawnMark[]; ring?: "waiting" | "none";
  /** Places on it not looked for yet (src/film-follow.ts). */
  seek?: PointAsked[];
  /** Whoever is in its clip, cut out of it (src/film-cutout.ts); or why not, where it was asked for, and what to make. */
  cutout?: ShotCutout;
  cutWhy?: CutoutWhy;
  cutAsk?: CutoutAsked;
  /** Marked for Face Lock: how that went for each of its clips, in order (src/face-lock.ts). */
  faces?: Array<LockWhy | "on">; /** Each clip on it that starts on the best moment of its face: which one, of how many, and where in its file; `of` is null while it is being looked for, and 0 where no face was found (src/face-best.ts). */ best?: BestOn[];
  /** What a clip in one part of the screen, or with words in its corner, has laid over it (src/film-montage.ts, `lookOver`). */
  over?: string;
  /** The still is a photo the person uploaded (src/film-clips.ts), not a generated picture: it plays the same way and is labelled as nothing. */
  photo?: boolean;
  /** The still was copied from a stock library (src/stock-nasa.ts): who it is credited to, the item's own page, and the terms it is used under. For the package's credits and manifest. */
  stock?: { credit: string; url: string; licence: string };
  /** For a framed shot with a find: where it is. */
  find: { url: string; source: string; atS: number } | null;
  /**
   * A find drawn as what it says (`citedDrawing`): Scout's verified words,
   * typed out with whose they are, where the footage itself isn't here.
   * Its label stays on — it is somebody else's, said so.
   */
  cited?: boolean;
  /** It has no picture, so what is drawn is the line said over it (src/sketch.ts, lineDrawing; decision 93). Still counted, everywhere, as a shot with no picture. */
  bare?: true;
  /** For a cleared find with no file behind it: the platform's own player for it (src/find-embed.ts). Shown only while the film plays. */
  embed?: string | null;
  /** Its picture was changed after its section's scene was made: the person's shot again, not the scene's (src/film-store.ts, scenesMade). */
  apart?: true;
  /** How it comes in: the first shot of a section dissolves when the rule is on. */
  tin: "dissolve" | "cut";
  /** THE JOINS (src/film-joins.ts), when the film's rule is on: how long a clip's own sound comes in before its picture, and runs on after it. */
  lead?: number;
  tail?: number;
  /** When a clip's own sound is heard, in seconds into the shot: it comes in on its first word and goes as its last one ends (decision 100). */
  heard?: { from: number; to: number; /** How long it takes to come in and to go. No `go` when it runs on into the next shot. */ come?: number; go?: number };
  /** What the shot before it dissolves out of, over this one's start: that clip, from where it had got to. */
  mix?: { src: string; from: number; dur: number; view?: ReelLook; /** It stays as it is for all of it, and cuts: somebody still on screen as the voice starts (src/film-joins.ts, HANDOFF). */ hold?: true };
  /** How loud what runs on past the shot is: low, under a voice. Full when absent. */
  under?: number;
  /** How much of the shot is a breath after its last word (src/film-pace.ts). */
  breath?: number;
  /** A still with no camera of its own, drifting the way the shot before it was. */
  carried?: "left" | "right";
  /** The credit line on the picture, when this shot is credited on screen. */
  credit: string | null;
  /** Whose recording is heard on it (src/film-voices.ts), for the credits: every shot that has one. */
  voice?: { who: string; credit: string; url: string; licence: string };
  /** And the name written on the picture: the first time that person is heard, and not again. */
  speaker?: { name: string; sub: string; /** Raised, clear of the section's chapter mark (src/house.ts), which is up as this shot starts. */ up?: true };
  /** Who the shot is credited to, wherever the credit is shown: on the picture, or in the roll at the end. */
  by: string | null;
  /** The running count on it (src/film-count.ts), and, until it has been added up, how far it goes up here and when. */
  count?: CountOn[]; up?: { by: number; at: number };
  /** The spoken words are burned into the picture as they're said. */
  captions: boolean;
  /** Told with words that move: the line, big, a sentence at a time, over the picture (the canvas's "kinetic"). */
  kinetic: boolean;
  /**
   * Told as a speed ramp (src/film-ramp.ts): the stretch it races through,
   * what is on the plate while it does (the stretch, in words) and what it
   * stops on (the line, where there is one). Null on every other shot — and
   * on a shot that plays a clip, a drawing or a globe, which move already.
   */
  ramp?: (Ramp & { label: string; moment: string; solid: boolean }) | null;
  /** Asked to be told a way it can't be yet: a montage with fewer than two things to cut between, a speed ramp with a clip playing (src/film-told.ts). */
  untold?: "montage" | "ramp";
  /**
   * Told as a montage (src/film-montage.ts): the shot's stills in order,
   * each where the page reads it from, with the credit line it shows while
   * it is on (null when credits aren't on the picture, or it has none) and,
   * for one copied from a stock library, its page and terms. And the two
   * flags. Absent on every other shot.
   */
  /** A real page, gone in to at the words on it (src/film-page.ts): where they are, and when they are said. */
  page?: Omit<PageShot, "image" | "dur">;
  /** Words to be found on its photo, and whether they were; null until it has been read (src/page-words.ts). */
  paging?: { say: string; there: boolean | null };
  montage?: { /** All on at once, each in its `place` (decision 119), and whose they are in one line. */ together?: true; /** How one gets to the next, where it isn't a cut (decision 205). */ join?: "wipe" | "melt"; credits?: string; cuts: Array<{ image: string; credit: string | null; stock?: { credit: string; url: string; licence: string }; /** Which second of which video it was told to be, for a clip off a link. */ told?: { url: string; atS: number }; /** A video cut, played from `from` seconds into its file (src/film-montage.ts). */ video?: true; /** Of clips on together: when it is on, and how long it waits to start (decision 156). */ shown?: Array<[number, number]>; wait?: number; from?: number; till?: number; /** How long its file is. */ durS?: number; /** The part of its frame shown, and how far it is pushed in by its end. */ view?: ReelLook; /** Where on a black screen it is, and what is in its corner (decision 101). */ place?: [number, number, number, number]; corner?: string; cover?: Array<[number, number, number, number]> }>; glitch?: true; count?: true; beeps?: true; /** When each cut begins, when it cuts on the music's bars. */ edges?: number[] } | null;
  /** For the credits at the end: every credit, in the order the shots appear. */
  roll?: string[];
  sound: {
    mode: "vo" | "sync" | "breathe" | "silence" | "words";
    /** "Your voice, recorded" — the canvas's line over the words. */
    says: string;
    text: string;
    /** The line the shot was written with, while its clip is heard instead: a scene still counts it, and finds its words. */
    under?: string;
    /** The take to play under the shot, as a media path; null when nothing is recorded. */
    take: string | null;
    /** Turned up or down by the person, in dB, after that (src/film-takes.ts, `turnTake`). */
    turned?: number;
    /** How much it is turned up or down, in dB, to sit with every other voice in the film (src/film-studio.ts). */
    level?: number;
    /** Where in that file the voice starts and stops, in seconds (src/film-takes.ts, `takeSpan`): it is heard from one to the other. Absent until it is measured, and the file plays from its start. */
    from?: number;
    to?: number;
  };
}

/** The label on a found shot playing from a file the person brought: no longer a preview, and not something anyone here checked. */
export const FOUND_FILE_LABEL = "Found footage, from your file";
/** A still copied from a stock library (src/stock-nasa.ts): it isn't the person's file, and the first real run's player said it was. Its credit is beside it. */
export const STOCK_LABEL = "A picture from a stock library";
/** And a clip copied from one. */
/** From an open library (src/open-places.ts), by its name: "Footage from the Internet Archive". */
const inPlace = (url: string | undefined, what: string): string | null => { const p = url ? openPlace(url) : null; return p ? `${what} from ${PLACE_NAMES[p.at]}` : null; };
export const STOCK_CLIP_LABEL = "Footage from a stock library";
/** And a clip the person's own computer fetched from its page (src/home-fetch.ts). */
export const FETCHED_LABEL = "Footage fetched by your computer";
/** What the player says a shot heard in its clip's own sound is. */
export const CLIP_SOUND_NAME = "The clip’s own sound";
/* In film words, the same ones the film's list uses (src/ui/pages/film.ts, KIND). */
const SOUND_NAME = { vo: "Voiceover", sync: "Clip", breathe: "No voiceover", silence: "Silence", words: "Text on screen" } as const;

/**
 * THE LABEL ON A GENERATED PICTURE — invariant 8, and the canvas's two
 * (Studio.dc.html, `pk === "gen"`): over a line marked as a claim it is a
 * depiction and says so; anywhere else it says what made it. It is on the
 * picture wherever the picture plays, the render included, and nothing
 * switches it off.
 */
export const MADE_LABEL = "Made with AI";

/** Over a shot with no picture, in the player: that it has none, and what a quiet one will show, since nothing else on it says. */
export const NO_PICTURE = "No picture yet";
/** A post on its way, and one that couldn't be read. */
export const POST_COMING = "A post on X, being read", POST_MISSING = "A post on X that couldn’t be read";
function bareLabel(kind: string, what: string): string {
  if (kind === "hold") return "";
  return kind === "you" ? "You, on camera. Not filmed yet" : what ? `${NO_PICTURE}: ${what.length > 60 ? `${what.slice(0, 58).trimEnd()}…` : what}` : NO_PICTURE;
}

/** The canvas's label for a picture, by its kind and where it stands (`LBL`). */
function labelFor(kind: string, status: PictureState, dur: number, ghost: boolean, claimed = false): string {
  if (ghost) return "No picture yet";
  switch (kind) {
    case "gen": return claimed ? DEPICTION_LABEL : MADE_LABEL;
    case "sketch": return status === "drafted" ? "Sketch, just drafted" : "Drawn by Sketch";
    case "card": return "Title card";
    case "found": return status === "have" || status === "approved" ? "Checked" : "Scout’s find, preview";
    case "wanted": return "No picture yet";
    case "archive": return "Your archive";
    case "you": return "You, on camera";
    case "hold": return "Hold";
    default: return "";
  }
}

/** How long a dissolve takes to clear, and how dark it starts (the canvas's 0.8s and 0.55): the player's and the render's. */
/**
 * THE END RUNS BACK INTO THE START (the loop rule, src/film-wide.ts, decision
 * 83): after the film's last frame, how long it holds and how long it takes
 * to turn into the film's first frame. The file is this much longer than
 * the film.
 */
export const LOOP_HOLD_S = 1.2;
export const LOOP_TURN_S = 0.8;
export const loopS = (on: boolean): number => (on ? LOOP_HOLD_S + LOOP_TURN_S : 0);

export const DISSOLVE_S = 0.8;
export const DISSOLVE_DEPTH = 0.55;

/** How long the credits at the end hold: long enough to read, never a scene of their own. */
export const rollSeconds = (n: number) => Math.min(20, Math.max(4, n * 2));

/**
 * Who a found shot is credited to: the channel Scout found it on, or the
 * find's title; with no find behind it, the start of what the plan says it
 * shows, as the canvas credits it ("Credit: " + the picture up to its dash).
 */
function creditOf(what: string, f: Find | undefined, abouts?: Abouts): string {
  return `Credit: ${f?.channel || (f?.url && abouts?.get(videoKey(f.url))?.channel) || f?.title || what.split(/ — |, /)[0]}`;
}

/**
 * THE CAMERA ON A STILL, `lt` seconds into a shot `d` seconds long — the
 * canvas's `moveTf`, number for number, for its five moves:
 *
 *   in     a slow push: a tenth closer by the shot's end, at an even pace;
 *   left   held an eighth closer, drifting from 4% right of centre to 4% left;
 *   right  the same, the other way;
 *   punch  in to a point (`fx`, `fy`, as fractions of the picture): fast at
 *          first and settling, to 1.7 times, the point holding its place;
 *   still  no move.
 *   read   a small move in on a passage, with a band over it (READ_BAND).
 *   reveal the canvas's "Archive reveal": it starts where a punch ends, 1.7
 *          times in on the point, and pulls back until the whole picture
 *          is seen, easing out of the detail and into the whole.
 *
 * Parallax and a rack focus are not here: they are drawn from the picture's
 * depth by their own engine (src/depth-move.ts), and a shot that asks for
 * one before its depth is read is given the slow push in instead.
 *
 * It answers with how the picture is drawn: `k` times its size from its
 * centre, then moved by `x` and `y` of the frame's width and height. The
 * canvas writes a drift as a scale and then a move inside it; here that is
 * the same picture said as a move of the frame (1.12 times as far).
 *
 * Sent to the page and to the encoder as its own source, so a still moves
 * the same way in both — which is why it closes over nothing.
 */
export function stillMove(move: string, fx: number, fy: number, lt: number, d: number): { k: number; x: number; y: number } {
  const u = Math.max(0, Math.min(1, lt / Math.max(1, d)));
  if (move === "still") return { k: 1, x: 0, y: 0 };
  if (move === "left") return { k: 1.12, x: 1.12 * (0.04 - 0.08 * u), y: 0 };
  if (move === "right") return { k: 1.12, x: 1.12 * (-0.04 + 0.08 * u), y: 0 };
  if (move === "punch") {
    const e = 1 - Math.pow(1 - u, 2), k = 1 + 0.7 * e;
    return { k, x: (fx - 0.5) * (1 - k), y: (fy - 0.5) * (1 - k) };
  }
  /* Pull back: tight on the point at the start, the whole picture by the end; the point holds its place, as a punch's does. */
  if (move === "reveal") {
    const e = u * u * (3 - 2 * u), k = 1.7 - 0.7 * e;
    return { k, x: (fx - 0.5) * (1 - k), y: (fy - 0.5) * (1 - k) };
  }
  /* Read it: a small, early move in on the passage's line. The line stays at its height on the screen (it is the move's fixed point up and down), so the band over it (READ_BAND) never slides off the words; side to side the page stays centred, and the move is small enough that a page's margins keep its lines whole. */
  if (move === "read") {
    const e = 1 - Math.pow(1 - Math.min(1, u * 2.5), 2), k = 1 + 0.1 * e;
    return { k, x: 0, y: (fy - 0.5) * (1 - k) };
  }
  return { k: 1 + 0.1 * u, x: 0, y: 0 };
}

/**
 * AN OLD FILM FILLS THE FRAME AND DRIFTS — the third of the montage's five
 * parts (decision 63). An old film is nearly square, and its file often has
 * black down both sides. Left alone it sat in the middle of a wide frame,
 * still, with bars. Cut by hand for the front page's sample, every shot was
 * cropped to its picture and pushed in slowly, which is most of why it
 * looked made.
 *
 * `box` is where the picture is in the file's frame (src/film-reels.ts),
 * `file` and `frame` the two shapes as width over height, and `u` how far
 * through the shot, 0 to 1. It answers the part of the file to show, as
 * left, top, right, bottom: the largest piece of the picture that has the
 * frame's shape, taken a little above the middle because heads are up there,
 * and then closed in on its own centre until, by the end, it is `push`
 * closer.
 *
 * Sent to the page as its own source, and to the encoder for where the shot
 * opens, so both show the same piece — which is why it closes over nothing.
 */
export const REEL_PUSH = 0.06;
/** The longest line of credits set over clips that are on at once, in letters. */
export const CREDITS_MOST = 84;
/** How far a quiet clip is pushed in by its end, and the least it is on screen to be pushed at all. */
export const CLIP_PUSH = 0.045, PUSH_LEAST_S = 1.5;
/** A clip that is stopped: how far it is pushed in while it is, and how long the colour takes to go. */
export const FREEZE_PUSH = 0.12, DRAIN_S = 0.9;
export function reelView(box: readonly number[], file: number, frame: number, u: number, push: number, /** The jumps in, as parts of the shot (decision 121), each this much closer than the last. */ closer: readonly number[] = []): [number, number, number, number] {
  const bw = box[2] - box[0], bh = box[3] - box[1];
  /* The picture's own shape, in real pixels. */
  const wide = (bw * file) / bh > frame;
  const w = wide ? (bh * frame) / file : bw, h = wide ? bh : (bw * file) / frame;
  const l = box[0] + (bw - w) / 2, t = box[1] + (bh - h) * 0.4;
  const p = 1 + push * Math.max(0, Math.min(1, u)), pw = w / p, ph = h / p, j = Math.pow(1.18, closer.filter((c) => u >= c).length), kw = pw / j, kh = ph / j;
  /* A push is about the middle. A jump in is about a point a quarter of the way down, where a head is: about the middle, it took the top of one off. */
  const x = l + (w - kw) / 2, y = t + (h - ph) / 2 + (ph - kh) * 0.25;
  return [x, y, x + kw, y + kh];
}

/**
 * READ IT — a document as a shot. A page or a screenshot is a photo with
 * something to read on it, and a viewer has to be shown where. The person
 * clicks the passage; the camera moves in on it a little and everything
 * above and below a band across it is dimmed, for the whole shot. The band
 * is `READ_BAND` of the frame's height, kept inside the frame; the height
 * clicked is the fixed point of the move, so the band stays on the words.
 * Returned as fractions of the frame's height: where the dimming above
 * ends and where the dimming below begins.
 */
export const READ_BAND = 0.16;
export const READ_DIM = 0.6;
export function readBand(fy: number): { top: number; bottom: number } {
  const top = Math.max(0, Math.min(1 - READ_BAND, fy - READ_BAND / 2));
  return { top: Math.round(top * 1000) / 1000, bottom: Math.round((top + READ_BAND) * 1000) / 1000 };
}

/** A shot that plays a generated picture: as a picture, or wrapped on a globe. Clips cut together are laid out as a picture is, and are the footage: a film of them was going out with a record that said they were generated. Both are labelled, counted and listed as generated. */
export const isGenerated = (s: { look: ShotLook; photo?: boolean; montage?: unknown }): boolean => (s.look === "picture" || s.look === "globe") && !s.photo && !s.montage;

/** A shot's camera as the player carries it: the move, and the point a punch lands on (the middle unless the shot says). */
export interface ShotCamera { move: CameraMove; x: number; y: number }
export const cameraOf = (c: Camera | undefined): ShotCamera => ({ move: c?.move ?? "in", x: c?.focus?.x ?? 0.5, y: c?.focus?.y ?? 0.5 });

/**
 * A FIND AS WHAT IT SAYS: the words Scout checked against the source, typed
 * out as a quote, and whose they are under them. Only a find of Scout's —
 * one he verified — and only with words to show: a link the person pasted
 * has had nothing checked, and stays a card saying where it is.
 */
export function citedDrawing(f: Find): Drawing | null {
  /* What it is drawn as follows where its words came from: an article's headline or passage, or words said (src/find-card.ts). */
  return findDrawing(f);
}

/**
 * `claimed` is the shots whose line is marked as a claim, as "section:i"
 * (src/film-claims.ts) — what makes a generated picture over one a depiction.
 */
/**
 * STOPPED WHERE HE HAD GOT TO (decision 108). A clip that is a freeze is held
 * on the very frame the shot before it went out on, in the same framing, so
 * it is the same man stopping and not another shot of him. Where the clip
 * before it isn't that file, it is held where it was told to start.
 */
function frozen(shots: PlayShot[]): PlayShot[] {
  const FRAME = 1 / 30, r3 = (n: number): number => Math.round(n * 1000) / 1000;
  const out: PlayShot[] = [];
  for (const s of shots) out.push(stop(s, out.at(-1)));
  return out;
  function stop(s: PlayShot, was: PlayShot | undefined): PlayShot {
    const cut = s.montage?.cuts[0], view = cut ? cut.view : s.clip?.view;
    if (s.montage?.cuts.some((c) => c.view?.drain)) s = { ...s, montage: { ...s.montage, cuts: s.montage.cuts.map((c) => (c.view?.drain ? { ...c, till: r3((c.from ?? 0) + 0.06) } : c)) } };
    else if (s.clip && view?.drain) s = { ...s, clip: { ...s.clip, tillS: r3(s.clip.fromS + 0.06) } };
    if (!view?.drain) return s;
    const last = was?.section === s.section && !was.montage?.together ? was.montage?.cuts.at(-1) ?? null : null, before = !was || was.section !== s.section ? null : was.look === "clip" && was.clip ? { src: was.clip.src, at: was.clip.fromS + (was.dur - FRAME) * (was.clip.view?.rate ?? 1), till: was.clip.tillS, view: was.clip.view } : last?.video ? { src: last.image, at: (last.from ?? 0) + (was.dur - (was.montage!.edges?.at(-1) ?? (was.dur / was.montage!.cuts.length) * (was.montage!.cuts.length - 1)) - FRAME) * (last.view?.rate ?? 1), till: last.till, view: last.view } : null;
    if (!before || before.src !== (cut ? cut.image : s.clip!.src)) return s;
    const from = r3(Math.min(before.at, before.till ?? Infinity)), till = r3(from + 0.06), held = { ...view, ...(before.view?.tone ? { tone: before.view.tone } : {}), ...(before.view ? { box: before.view.hold ? holdAt(before.view.hold, from) : before.view.box } : {}), ...(before.view?.drain ? { box: settled(before.view), drain: 0.001 } : before.view?.closer && !before.view.hold ? { box: settled({ ...before.view, push: 0 }) } : {}) };
    return cut ? { ...s, montage: { ...s.montage!, cuts: s.montage!.cuts.map((c, i) => (i ? c : { ...c, from, till, view: held })) } } : { ...s, clip: { ...s.clip!, fromS: from, tillS: till, view: held } };
  }
}

export function playerShots(film: ComputedFilm, parts: { drawings?: FilmDrawing[]; finds?: Find[]; takes?: FilmTake[]; clips?: FilmClip[]; claimed?: ReadonlySet<string>; /** The beat of the film's music, for a montage that cuts on it. */ beat?: Beat | null; /** Whose each video is and when it was put up (src/video-about.ts). */ abouts?: Abouts } = {}, wide: Wide = WIDE_DEFAULT): PlayShot[] {
  /* Old clips as small as they were watched, where the film asks for it (src/film-age.ts). */
  if (wide.age && parts.clips) parts = { ...parts, clips: aged(film, parts.clips, parts.abouts) };
  /* Every credit, and the ones that were on a picture somewhere: what isn't rolls at the end. */
  const credits: string[] = [];
  /* The links the script names nobody for: what such a clip is credited to is what is on it, which will do until its channel is known (src/video-about.ts). */
  const unnamed = new Set((parts.finds ?? []).flatMap((f) => clipsOfFind(f)).filter((f) => !f.channel).map((f) => f.url)), whose = (c: { credit: string; url: string }): string => whoseClip(unnamed.has(c.url) ? "" : c.credit, c.url, parts.abouts) || c.credit;
  const shown = new Set<string>();
  const heard = new Set<string>();
  const newestTake = new Map<string, FilmTake>();
  for (const t of parts.takes ?? []) newestTake.set(`${t.ref.section}:${t.ref.i}`, t);
  const out: PlayShot[] = [];
  /* The clips marked for Face Lock, a run at a time: one after another with no other clip between them. */
  const runs: Array<Array<LockCut & { set: (h: FaceHold | LockWhy) => void }>> = [];
  let lockOn = false;
  /** The shots with a ring or an arrow on them, and when each comes up. */
  /** The shots with somebody to be cut out of them. */
  const besides: Array<{ shot: PlayShot; me: MeFile; layout: TakeLayout }> = [];
  const cutting: Array<{ shot: PlayShot; colour: boolean; up: boolean; them?: ShotCutout["them"] }> = [];
  const rings: Array<{ shot: PlayShot; marks: Array<{ m: Mark; at: number }>; clips: FilmClip[] }> = [];
  /** Title cards nobody talks over (src/film-title.ts), by where they are. */
  const cards = new Set<string>();
  const tones = wide.match ? matched(parts.clips?.map((c) => ({ id: c.id, light: c.light?.light })) ?? []) : new Map<string, Tone>();
  /** Shots that play what was just heard over again, by where they are (decision 123). */
  const agains = new Set<string>();
  /* The way the last shot's picture was drifting, for a still with no camera of its own to carry on (the joins). */
  let drift: "left" | "right" | null = null;
  for (const s of film.sections) {
    s.blocks.forEach((b, i) => {
      const ref = { section: s.id, i };
      const kind = b.picture.kind;
      /* How long it is on screen: its own length, and its breath. */
      const whole = onScreenS(b);
      const status = b.picture.status;
      const empty = pictureNeed(b) === "empty";
      const posted = kind === "sketch" && postAt(b.picture.what) ? (parts.drawings ?? []).filter((d) => d.ref.section === s.id && d.ref.i === i).at(-1) ?? null : null;
      const drawn = kind === "sketch" || kind === "card" ? drawingOf(parts.drawings ?? [], ref)?.drawing ?? null : null;
      /* A card can always be drawn: its words are its own. A sketch is drawn
         only once Sketch has drawn it. */
      const drawing = drawn ?? (kind === "card" ? (isTitleCard(b) ? titleDrawing(b.picture.what, false) : cardDrawing(b.picture.what)) : null);
      if (isTitleCard(b) && !drawn) cards.add(`${s.id}:${i}`);
      /* A generated shot is its picture once one is made; until then it is a ghost, like a drawing not drawn. */
      const picture = kind === "gen" ? pictureOf(parts.drawings ?? [], ref) : null;
      /* Its depth, when the camera needs it and it has been read. Read or not doesn't depend on the clock, so none is passed. */
      const deep = kind === "gen" && needsDepth(b.camera?.move ?? "in") ? depthOfShot(parts.drawings ?? [], ref, 0) : null;
      const depth = deep?.state === "read" ? depthSrc(deep.key) : null;
      const ghost = empty && kind !== "you" && kind !== "wanted";
      /* A clip of the person's own is the picture of a shot of them or of their archive: it plays. */
      const take = b.sound.mode === "vo" && b.sound.status === "rec" ? newestTake.get(`${s.id}:${i}`) : undefined;
      const onShot = CLIP_KINDS.includes(kind) ? clipOf(parts.clips ?? [], ref) : null;
      /* A TAKE FILMED IN THE BOOTH (src/ui/pages/film-record.ts) is the shot's picture: you, saying the line, in step with your voice because both are the one file. Whatever the shot was planned to show gives way to it, except a file of yours put on the shot after it was filmed, the later choice. */
      /* Filling the frame, that is: a take filmed to sit in the corner or beside the picture leaves the picture as it was and is drawn over it (`inset`). A take from before there was a choice filled the frame. */
      const sits = take && isFilmed(take) ? take.layout ?? "full" : null;
      const filmed = take && sits === "full" && !(onShot && onShot.at > take.at) ? take : null;
      /* Where the voice is in its file. The film starts on its first word (src/film-takes.ts, decision 103), and a take filmed with it is shown from the same moment. */
      const span = take ? takeSpan(take) : null;
      const inset = take && (sits === "corner" || sits === "side") ? { src: `/media/${take.r2Key}`, durS: take.durMs ? take.durMs / 1000 : null, layout: sits, ...(span ? { fromS: span.from } : {}) } : null;
      const file = filmed ? null : onShot;
      /* A photo of theirs is the shot's picture as a still, with a still's camera; a video plays. */
      const photo = file && isPhoto(file) ? file : null;
      /* A MONTAGE (src/film-montage.ts): every file on the shot, pictures and videos, oldest first, when it is told as one and there are at least two. A video in it is one of its cuts, and the shot is the montage's, not the video's. */
      /* Several clips under one line are cut between the same way, in the script's order, those that are in (decision 99). */
      const under = file ? cutsOn(parts.clips ?? [], ref, (parts.finds ?? []).filter((x) => x.ref.section === s.id && x.ref.i === i).at(-1)) : null;
      const stills = under ?? (b.device === "montage" && file ? piecesOn(parts.clips ?? [], ref, MONTAGE_MOST) : []);
      const isMontage = stills.length >= MONTAGE_LEAST;
      const clip = file && !photo && !isMontage ? file : null;
      const plainLook: ShotLook = clip || filmed ? "clip" : photo || isMontage ? "picture" : drawing ? "drawing" : picture && !ghost ? (b.shape === "globe" ? "globe" : "picture") : kind === "you" ? "you" : kind === "hold" ? "hold" : ghost && (kind === "sketch" || kind === "gen") ? "ghost" : "framed";
      const f = kind === "found" || kind === "wanted" || kind === "archive" ? (parts.finds ?? []).find((x) => x.ref.section === s.id && x.ref.i === i) : undefined;
      /* FINISHING FOR EVERYONE (the upgrade list's fourth swing): a find whose footage isn't here is drawn as what it says — Scout's checked words, typed, with whose they are — rather than a card saying where it is. */
      const cited = plainLook === "framed" && f ? citedDrawing(f) : null;
      const look: ShotLook = cited ? "drawing" : plainLook;
      const mode = b.sound.mode;
      /* A found shot is credited once it is in the film — kept, or there
         from the start — and not while it is still a preview to check. */
      /* And a shot asked of Scout that plays from the person's own file is
         credited to the find it has, when it has one: the footage is whose
         it was. With no find there is nobody to name. */
      /* A still copied from a stock library is credited to whoever the library credits, whatever the shot was planned as: its terms ask for it (src/stock-nasa.ts). */
      const credit = filmed || (file?.stock && ownFootage(file.stock.url)) ? null : file?.stock ? `Credit: ${whose(file.stock)}` : kind === "found" && (status === "have" || status === "approved") ? creditOf(b.picture.what, f, parts.abouts) : kind === "wanted" && file && f ? creditOf(b.picture.what, f, parts.abouts) : null;
      /* Each cut keeps its own credit. */
      const cutCredits = stills.map((c) => (c.stock && !ownFootage(c.stock.url) ? `Credit: ${whose(c.stock)}` : null));
      /* As it is on the picture: with its channel and the day it was put up, where the film says those. In the roll a name is said once, however many days it was on. */
      const dated = (of: string | null, url: string | undefined): string | null => (of && wide.dates ? `Credit: ${datedClip(of.replace(/^Credit: /, ""), url, parts.abouts)}` : of);
      if (isMontage) for (const c of cutCredits) if (c && !credits.includes(c)) credits.push(c);
      if (credit && !credits.includes(credit)) credits.push(credit);
      /* Somebody's recording: always in the roll, because a name on the picture says who is talking and not where the tape is kept. */
      const voice = take?.voice ?? null, meet = voice && !heard.has(voice.who) ? voice : null;
      if (voice) heard.add(voice.who);
      if (voice && !credits.includes(voice.credit)) credits.push(voice.credit);
      /* THE SHOT'S OWN CHOICE, where it has made one, and the film's rule
         where it hasn't (the canvas's `topsOf`). */
      const own = b.own ?? {};
      /* A speed ramp is drawn over a still or over the words of a shot not made yet. Its plate while it races is the stretch itself ("11 days"); what it stops on is the line, and what the picture shows where nothing is said. The plate used to be what the shot shows, and the first film rendered for real raced past the name of a stock photograph. */
      const embed = f && kind === "found" && (status === "have" || status === "approved") && !file && !filmed ? findEmbed(f.url, mode === "sync") : null;
      const ramp = b.device === "ramp" && b.ramp && rampable(b) && RAMP_LOOKS.includes(look) && !embed ? { ...b.ramp, label: spanSays(b.ramp.span), moment: mode === "vo" || mode === "sync" || mode === "words" ? b.sound.text : b.picture.what, solid: look !== "picture" } : null;
      /* A line cut in to answer somebody (decision 116): over before a credit could be read, so it is credited at the end. */
      const cutin = Boolean(clip?.look?.cutin && clip.ownSound && mode === "sync"), creditOn = own.credit ?? (wide.credits && !cutin);
      /* The clips of a line say theirs with the others, below. */
      if (credit && creditOn && !(isMontage && file?.stock)) shown.add(credit);
      /* Each cut's credit is on the frame while that cut is, when credits are on the picture. */
      /* Cut on the music (src/film-tempo.ts): its cuts begin on the bar lines of the film's music that fall inside the shot, and the pictures that get a bar are the ones that get on. With no beat to cut on, it is an equal share each. */
      /* Several clips under a line come in where its phrases start (src/film-pace.ts), while the film's rule for it is on. */
      const does = b.device === "montage" ? b.montage?.does : undefined, spoken = mode === "vo" ? b.readS ?? b.dur : whole, saying = take ? sayAt(take) : null;
      const phrased = isMontage && does === "build" ? buildStarts(spoken, stills.length, b.montage?.music && parts.beat ? beatsIn(parts.beat, b.startS, whole) : null) : isMontage && does === "list" && mode === "vo" ? listStarts(b.sound.text, spoken, stills.length, saying) ?? phraseStarts(b.sound.text, spoken, stills.length, saying) : isMontage && b.montage?.music && parts.beat && does !== "then" ? musicEdges(barsIn(parts.beat, b.startS, whole), stills.length) : under && wide.pace && mode === "vo" && b.device !== "montage" ? phraseStarts(b.sound.text, b.readS ?? b.dur, stills.length, take ? sayAt(take) : null) : null;
      /* And one somebody put on a word is cut to on it (decision 147). */
      const find0 = under ? (parts.finds ?? []).filter((x) => x.ref.section === s.id && x.ref.i === i).at(-1) : undefined, onWord = (c: FilmClip): string | undefined => toldLook(c, find0)?.on;
      /* Each told how long it is on, where nobody talks (decision 286): to the frame. One that doesn't say has an equal part of what the others leave. */
      const list = under && (mode === "breathe" || mode === "silence") ? fixedStarts(stills.map((c) => toldLook(c, find0)?.for ?? null), whole) : null;
      const edges = list ? list : under && mode === "vo" && !b.montage?.music ? cutsOnWords(phrased, stills.map((c, k) => { const at = onWord(c) ? whenSaid(b.sound.text, onWord(c), b.readS ?? b.dur, null, take ? sayAt(take) : null) : null; return at !== null && does === "then" && k && isPhoto(stills[k - 1]) ? wipeStart(at, whole) : at; }), whole) : phrased;
      /* A quiet clip somebody else shot is pushed in on slowly, as a still is (decision 100). One of the person's own is left as they shot it, and one that is heard holds still. */
      /* One in a part of the screen, or slowed, is held still there: it is the look it was given, and nothing is added to it. */
      const pushed = (c: FilmClip, s: number): ReelLook | null => (c.look?.freeze ? { box: c.box ?? [0, 0, 1, 1], push: FREEZE_PUSH, drain: Math.min(1, Math.round((DRAIN_S / Math.max(0.1, s)) * 1000) / 1000) } : c.look?.place || c.look?.cover || (c.look?.rate && !(c.ownSound && mode === "sync")) ? { box: c.box ?? [0, 0, 1, 1], push: 0, ...(c.look.place ? { place: c.look.place } : {}), ...(c.look.rate && !(c.ownSound && mode === "sync") ? { rate: c.look.rate } : {}) } : plainly(c, s));
      const plainly = (c: FilmClip, s: number): ReelLook | null => (cutin && !c.box ? { box: [0, 0, 1, 1], push: 0 } : wide.touches && c.stock && !c.tillMs && !(c.ownSound && mode === "sync") && s >= PUSH_LEAST_S ? { box: c.box ?? [0, 0, 1, 1], push: CLIP_PUSH } : c.box ? { box: c.box, push: c.tillMs ? REEL_PUSH : 0 } : null);
      /* Side by side, a clip somebody put on a word isn't there until it: a wall that fills a clip at a time. Two that swing take turns (decision 156). */
      const tiles = under && isMontage && allBeside(under, find0) ? (stills.every((c) => toldLook(c, find0)?.old) ? screensFor(stills.length) : tilesFor(stills.length)) : null, room = Boolean(tiles) && stills.every((c) => toldLook(c, find0)?.old);
      const onScreenCuts = edges && !tiles ? stills.slice(0, edges.length) : stills;
      /* All on at once, their credits are one line, and only where it is short enough to be read. A longer one is at the end. */
      const theirs = tiles ? `Credit: ${[...new Set(cutCredits.flatMap((c) => (c ? [c.replace(/^Credit: /, "")] : [])))].join(", ")}` : "", saidAll = creditOn && theirs.length > 8 && theirs.length <= CREDITS_MOST ? theirs : "";
      if (isMontage && creditOn && (!tiles || saidAll)) for (const c of cutCredits) if (c) shown.add(c);
      const lenOf = (k: number): number => (tiles ? whole : edges ? (edges[k + 1] ?? whole) - edges[k] : whole / onScreenCuts.length);
      const cutView = (c: FilmClip, k: number): { view?: ReelLook } => { const v = c.tillMs ? (c.box ? { box: c.box, push: 0 } : null) : pushed(c, lenOf(k)); return tiles ? { view: { box: c.box ?? [0, 0, 1, 1], push: v?.push ?? 0, place: tiles[k], ...(v?.rate ? { rate: v.rate } : {}) } } : v ? { view: v } : {}; };
      const swings = tiles && stills.length === 2 && stills.every((c) => toldLook(c, find0)?.swing) ? swingFor(whole) : null;
      const shownAt = (c: FilmClip, k: number): { shown?: Array<[number, number]>; wait?: number } => { if (swings) return { shown: swings[k] }; const at = tiles && mode === "vo" && onWord(c) ? whenSaid(b.sound.text, onWord(c), b.readS ?? b.dur, null, take ? sayAt(take) : null) : null; if (!at || at < 0.05) return {}; const from = Math.round(Math.min(at, whole - 0.5) * 100) / 100; return { shown: [[from, whole]], wait: from }; };
      const toldAs = (c: FilmClip): { told?: { url: string; atS: number } } => { const t = find0 && c.stock ? clipsOfFind(find0)[c.cut ?? 0] : null; return t && t.url === c.stock!.url ? { told: { url: t.url, atS: t.startS } } : {}; };
      const montage = isMontage ? { ...(tiles ? { together: true as const, ...(saidAll ? { credits: saidAll } : {}) } : {}), cuts: onScreenCuts.map((c, k) => ({ image: tiles ? wholeSrc(c) : clipSrc(c), credit: creditOn && !tiles ? dated(cutCredits[k], c.stock?.url) : null, ...(c.stock ? { stock: c.stock } : {}), ...(isPhoto(c) ? (does === "then" || does === "pass") && !tiles && toldLook(c, find0)?.corner ? { corner: toldLook(c, find0)!.corner! } : {} : { ...toldAs(c), video: true as const, from: Math.max(0, c.fromMs) / 1000, ...(c.tillMs ? { till: c.tillMs / 1000 } : {}), ...(c.durMs ? { durS: c.durMs / 1000 } : {}), ...cutView(c, k), ...(c.look?.place ? { place: c.look.place } : {}), ...(c.look?.corner ? { corner: c.look.corner } : {}), ...(c.look?.cover ? { cover: c.look.cover } : {}) }), ...(tiles ? { place: tiles[k], ...shownAt(c, k) } : {}) })), ...(b.montage?.glitch ? { glitch: true as const } : {}), ...(b.montage?.count ? { count: true as const } : {}), ...(b.montage?.beeps ? { beeps: true as const } : {}), ...(!tiles && (does === "then" || does === "pass") ? { join: does === "then" ? ("wipe" as const) : ("melt" as const) } : {}), ...(edges && !tiles ? { edges } : {}) } : null;
      /* NO PICTURE YET, SO THE LINE IS THE PICTURE (decision 93): the words said, set large, each lighting as it is said. A quiet shot has none, and is the light alone. */
      /* A title card nobody has approved is its title all the same; one with a line said over it shows the line, since its own words are often only a note of what it should say. */
      const untyped = look === "drawing" && kind === "card" && ghost && !drawn && Boolean(b.sound.text) && mode !== "breathe" && mode !== "silence";
      const bare = !cited && !ramp && !embed && (look === "ghost" || look === "framed" || look === "you" || look === "hold" || untyped);
      const line = !bare || mode === "breathe" || mode === "silence" ? "" : b.sound.text;
      /* A photo of a page, with the words on it found: said when the line says them, or for all of the line when it only talks about them. */
      const read = photo && !isMontage && b.device !== "kinetic" ? pageOn(photo, f) : null, readAt = read?.lines.length && mode === "vo" ? whenSaid(b.sound.text, read.say, b.readS ?? b.dur, null, take ? sayAt(take) : null) : null;
      const paged = read?.lines.length ? { w: read.w, h: read.h, lines: read.lines, from: Math.round((readAt ?? 0) * 100) / 100, till: Math.round((readAt === null ? Math.min(whole, 1.5 + read.say.length / 16) : Math.min(whole, readAt + read.say.length / 15)) * 100) / 100 } : null;
      const montageBy = isMontage ? [...new Set(cutCredits.filter((c): c is string => Boolean(c)).map((c) => c.replace(/^Credit: /, "")))] : [];
      /* THE JOINS: a still whose camera nobody chose keeps the eye moving the way the shot before it was (src/film-joins.ts). */
      const carried = wide.joins && look === "picture" && !ramp && !isMontage && !b.camera && drift && !(photo && wide.photos) ? drift : null;
      /* A REAL PHOTO is filmed on a table unless its shot says how (src/photo-table.ts), while the film's rule for them is on. */
      const tabled = photo && wide.photos && !b.camera ? cameraOf({ move: "table" }) : null;
      out.push({
        section: s.id,
        sceneTitle: s.title,
        sceneN: s.n,
        shot: i + 1,
        shots: s.blocks.length,
        startS: b.startS,
        dur: whole,
        ...(b.readS !== undefined ? { breath: Math.max(0, Math.round((whole - b.readS) * 100) / 100) } : b.breath ? { breath: b.breath } : {}),
        look: bare ? "drawing" : look,
        ...(bare ? { bare: true as const } : {}),
        what: mapReads(b.picture.what),
        /* A link of yours is a preview like Scout's find, and says whose it is. */
        /* A motion graphic told as a speed ramp is made: the ramp is its picture, and nothing says "not made yet" over it. */
        ...(posted?.drawing && posted.post ? { post: posted.post } : {}),
        label: posted?.drawing && posted.post ? "" : kind === "sketch" && !drawn && postAt(b.picture.what) ? posted?.state === "failed" ? POST_MISSING : POST_COMING : kind === "card" && ghost && !bare ? "Title card" : bare && !f ? bareLabel(kind, line ? "" : b.picture.what) : filmed || (ramp && kind === "sketch") ? "" : photo?.stock ? inPlace(photo.stock.url, "A photo") ?? STOCK_LABEL : (clip ?? under?.[0])?.stock?.licence === FETCHED_TERMS ? FETCHED_LABEL : clip?.stock ? (inPlace((clip ?? under?.[0])?.stock?.url, "Footage") ?? STOCK_CLIP_LABEL) : file && CLIP_REAL.includes(kind) ? FOUND_FILE_LABEL : f?.yours && status === "found" ? "Your link, preview" : labelFor(kind, status, b.dur, ghost, hasWords(b) && (parts.claimed?.has(`${s.id}:${i}`) ?? false)),
        faint: !bare && !filmed && ((ghost && kind !== "card" && !(ramp && kind === "sketch")) || kind === "hold"),
        drawing: bare ? lineDrawing(line, out.length) : cited ?? (drawing && withGeo(drawing)),
        ...(cited ? { cited: true } : {}),
        image: photo ? (paged ? wholeSrc(photo) : clipSrc(photo)) : (look === "picture" || look === "globe") && picture ? pictureSrc(picture) : null,
        photo: Boolean(photo),
        ...(paged ? { page: paged } : {}),
        ...(photo && !isMontage && sayOn(photo, f) !== null ? { paging: { say: sayOn(photo, f)!, there: read ? read.lines.length > 0 : null } } : {}),
        ...(b.apart ? { apart: true as const } : {}),
        ...(file?.stock ? { stock: file.stock } : {}),
        made: (look === "picture" || look === "globe") && picture ? { maker: picture.maker, model: picture.model } : null,
        /* Under a speed ramp the still is held: the clock is what moves. */
        camera: look === "picture" && (ramp || isMontage) ? { move: "still", x: 0.5, y: 0.5 } : carried ? { move: carried, x: 0.5, y: 0.5 } : tabled ? tabled : look === "picture" ? (needsDepth(b.camera?.move ?? "in") && !depth ? cameraOf(undefined) : cameraOf(b.camera)) : null,
        ...(carried ? { carried } : {}),
        depth: look === "picture" && !ramp && !isMontage ? depth : null,
        inset,
        clip: filmed ? { src: `/media/${filmed.r2Key}`, durS: filmed.durMs ? filmed.durMs / 1000 : null, fromS: span?.from ?? 0, ...(span && filmed.durMs ? { tillS: filmed.durMs / 1000 } : {}), sound: false } : clip ? { src: clipSrc(clip), durS: clip.durMs ? clip.durMs / 1000 : null, fromS: clip.fromMs / 1000, ...(clip.tillMs ? { tillS: clip.tillMs / 1000 } : {}), ...(pushed(clip, whole) ? { view: pushed(clip, whole)! } : {}), ...(clip.ownSound && mode === "sync" && wide.joins && clip.quiet ? { quiet: clip.quiet } : {}), ...(clip.ownSound && mode === "sync" && wide.joins && clip.look?.stop ? { stop: clip.look.stop, ...(clip.words ? { words: clip.words.mid ? "mid" as const : "gap" as const } : {}) } : {}), sound: clip.ownSound && mode === "sync", ...(clip.ownSound && mode === "sync" && toldLook(clip, find0 ?? (parts.finds ?? []).filter((x) => x.ref.section === s.id && x.ref.i === i).at(-1))?.rant ? { rant: true as const } : {}), ...(clip.ownSound && mode === "sync" && gapsIn(clip, b.sound.under ?? b.sound.text, b.dur).length ? { gap: gapSecs(gapsIn(clip, b.sound.under ?? b.sound.text, b.dur)) } : {}), ...(clip.ownSound && mode === "sync" && lostWords(clip, b.sound.under ?? b.sound.text, b.dur) ? { lost: lostWords(clip, b.sound.under ?? b.sound.text, b.dur)! } : {}), ...(clip.ownSound && mode === "sync" && toldLook(clip, find0 ?? (parts.finds ?? []).filter((x) => x.ref.section === s.id && x.ref.i === i).at(-1))?.volume ? { volume: toldLook(clip, find0 ?? (parts.finds ?? []).filter((x) => x.ref.section === s.id && x.ref.i === i).at(-1))!.volume } : {}), ...(cutin ? { cutin: true as const } : {}), ...(toldLook(clip, (parts.finds ?? []).filter((x) => x.ref.section === s.id && x.ref.i === i).at(-1))?.linger && clip.ownSound && mode === "sync" ? { linger: true as const } : {}), ...(clip.look?.again && clip.ownSound && mode === "sync" ? { again: true as const } : {}), ...(clip.look?.bleep && clip.ownSound && mode === "sync" ? { bleep: clip.look.bleep } : {}) } : null,
        ...(clip && lookOver(clip.look) ? { over: lookOver(clip.look) } : {}),
        find: f ? { url: f.url, source: findFrom(f), atS: f.startS } : null,
        /* Cleared, and nothing of the person's to play instead: it plays from where it is. Heard only where the shot's sound is the find's own words. */
        embed,
        ...(own.over?.land ? { music: "out" as const } : own.music && own.music !== "plain" ? { music: own.music } : {}),
        tin: own.tin ?? (i === 0 && wide.dissolve ? "dissolve" : "cut"),
        /* A montage's credits are its cuts', drawn with them; the shot is credited to all of them wherever credits are listed. */
        credit: montage ? null : creditOn ? dated(credit, file?.stock?.url ?? f?.url) : null,
        by: montage ? (montageBy.length ? `Credit: ${montageBy.join(", ")}` : null) : credit,
        ...(montage ? { montage } : {}), ...(montage && room ? { room: true as const } : {}),
        ...(b.device === "montage" && !isMontage && (clip || photo) && !filmed ? { untold: "montage" as const } : b.device === "ramp" && !ramp && look === "clip" ? { untold: "ramp" as const } : {}),
        ...(voice ? { voice: { who: voice.who, credit: voice.credit, url: voice.url, licence: voice.licence } } : {}),
        ...(meet ? { speaker: { name: meet.who, sub: meet.sub, ...(b.startS < s.startS + CHAPTER_S ? { up: true as const } : {}) } } : {}),
        /* Words that move are the words on screen already: captions under them would say everything twice. */
        captions: (own.captions ?? wide.captions) && (mode === "vo" || cutin) && b.device !== "kinetic" && !ramp && !bare,
        /* A line nobody says is always its words on the picture (decision 61). */
        kinetic: !bare && ((b.device === "kinetic" && mode === "vo") || (mode === "words" && !ramp)),
        ramp,
        sound: {
          mode,
          /* A line the plan calls recorded with no take behind it (the sample
             film's are) says so, rather than "recorded" over silence. */
          says: isTitleCard(b) ? "Title card" : clip?.ownSound && mode === "sync" ? CLIP_SOUND_NAME : voice ? `${voice.who}, a recording` : SOUND_NAME[mode] + (mode === "vo" ? (take ? ", recorded" : b.sound.status === "rec" ? ", marked recorded — no take here to play" : ", not recorded yet") : ""),
          /* A title card's words are on the picture; said again under it they read as something to be spoken. */
          /* A clip's own words are the plan's to know and not the player's to show, except where its line is captioned. */
          text: isTitleCard(b) ? "" : cutin && (own.captions ?? wide.captions) ? b.sound.said ?? "" : b.sound.text,
          ...(b.sound.under ? { under: b.sound.under } : {}),
          take: take ? `/media/${take.studio ?? take.r2Key}` : null,
          ...(take?.turned && !voice ? { turned: take.turned } : {}),
          ...(span ? { from: span.from, to: span.to } : {}),
        },
      });
      /* WORDS ON THE SCREEN, AND CLOSER ON ONE OF THEIRS (src/film-over.ts): each on the word it was given, by what was heard. */
      /* What is run back is played again closer, with its words up: the reason to hear it twice is what it says. */
      const twice = Boolean(clip?.look?.again && clip.ownSound && mode === "sync"), quote = twice ? (b.sound.said ?? "").trim() : "", over = twice && !own.over?.words ? { ...own.over, ...(quote && quote.length <= OVER_LETTERS - 2 ? { words: [{ text: `“${quote}”` }] } : {}) } : own.over;
      /* A grey bar that goes with what it is over is worked out where the rings are. */
      if (!over?.marks?.length && !tiles) { const shot = out[out.length - 1], mine = shot.montage ? onScreenCuts : clip ? [clip] : []; if (mine.some((c) => c.look?.follow)) rings.push({ shot, marks: [], clips: mine }); }
      if (over) {
        const line = mode === "sync" ? b.sound.said ?? "" : b.sound.text, on = clip?.words?.heard?.map((s) => (s === null ? null : s - clip.fromMs / 1000)) ?? null, say = take ? sayAt(take) : null;
        const when = (phrase: string | undefined): number | null => whenSaid(line, phrase, b.readS ?? (clip?.look?.stop && mode === "sync" ? clip.look.stop : b.dur), mode === "sync" ? on : null, say), shot = out[out.length - 1];
        const notes = onScreen(over, whole, when, shot.captions || (wide.sections && b.startS < s.startS + CHAPTER_S));
        if (notes.length) shot.notes = notes;
        if (wantsCutout(over)) cutting.push({ shot, colour: Boolean(over.colour), up: Boolean(shot.captions), ...(over.them && when(over.them.on) !== null ? { them: { as: over.them.as, at: Math.round(Math.max(0, Math.min(when(over.them.on)!, whole - 0.5)) * 100) / 100 } } : {}) });
        if (over.count) shot.up = { by: over.count.by ?? 1, at: Math.round((when(over.count.on) ?? 0) * 100) / 100 };
        if (over.cross) { shot.cross = over.cross; if (over.into) shot.into = over.into; }
        if (over.sweep && !over.cross) shot.sweep = true;
        if (over.stutter && canStutter(shot)) shot.stutter = true;
        /* A word that isn't said any more leaves it as it was: grey for good would be a guess. */
        if (over.tone) { const at = over.tone.on ? when(over.tone.on) : null; if (!over.tone.on || at !== null) shot.tone = toneAt(over.tone, whole, at); }
        /* A word that isn’t said any more leaves the music as it was. */
        if (over.layers) { const l = over.layers.flatMap(({ on: word, ...c }): LayerAt[] => { const at = word ? when(word) : 0; return at === null ? [] : [{ ...c, at: Math.round(at * 100) / 100 }]; }); if (l.length) shot.layered = l; }
        if (over.frame) { const at = over.frame.on ? when(over.frame.on) : 0; shot.frame = { as: over.frame.as, ...(over.frame.box ? { box: over.frame.box } : {}), ...(at ? { from: Math.round(at * 100) / 100 } : {}) }; }
        if (over.soft) { const at = over.soft.on ? when(over.soft.on) : null; if (!over.soft.on || at !== null) shot.soft = softAt(over.soft, whole, at); }
        if (over.fade) { const at = over.fade.on ? when(over.fade.on) : null; if (!over.fade.on || at !== null) shot.fade = fadeAt(over.fade, whole, at); }
        if (over.marks?.length) rings.push({ shot, marks: over.marks.flatMap((m) => { const at = m.on ? when(m.on) : m.after ?? 0; return at === null ? [] : [{ m, at }]; }), clips: tiles ? [] : shot.montage ? onScreenCuts : clip ? [clip] : [] });
        const at = [...(twice ? [0] : []), ...jumps(over, whole, when)], put = (v: ReelLook | undefined, c: FilmClip | null, l: number[]): ReelLook | undefined => (l.length && (!v?.place || tiles) ? { ...(v ?? { box: c?.box ?? [0, 0, 1, 1], push: 0 }), closer: l } : v);
        if (at.length && shot.clip) { const v = put(shot.clip.view, clip, at); if (v) shot.clip = { ...shot.clip, view: v }; }
        else if (at.length && shot.montage) {
          /* It is held to the next cut and no further: another clip starts as it was framed. */
          const starts = tiles ? shot.montage.cuts.map(() => 0) : montageCuts(whole, shot.montage.cuts.length, shot.montage.edges);
          shot.montage = { ...shot.montage, cuts: shot.montage.cuts.map((c, k) => { const from = starts[k] ?? 0, len = tiles ? whole : (starts[k + 1] ?? whole) - from, v = c.video ? put(c.view, onScreenCuts[k], at.map((u) => Math.round(((u * whole - from) / len) * 1e4) / 1e4).filter((u) => u >= 0 && u < 1)) : c.view; return v ? { ...c, view: v } : c; }) };
        }
      }
      if (clip?.look?.again && clip.ownSound && mode === "sync") agains.add(`${s.id}:${i}`);
      /* FACE LOCK: what each clip on this shot is on for, kept until the whole run is known. A clip that isn't marked ends the run; a drawing or a card between two doesn't. */
      const made = out[out.length - 1], linked = (parts.finds ?? []).filter((x) => x.ref.section === s.id && x.ref.i === i).at(-1);
      const playing: Array<{ c: FilmClip; len: number; look: { view?: ReelLook } }> = made.montage ? made.montage.cuts.map((cut, k) => ({ c: onScreenCuts[k], len: lenOf(k), look: cut })) : made.clip && clip ? [{ c: clip, len: whole, look: made.clip }] : [];
      playing.forEach((p) => {
        const n = bestAsked(p.c, linked), f = p.c.face;
        if (n) (made.best ??= []).push({ cut: p.c.cut ?? 0, n, of: f?.picks && f.n === n ? f.picks.length : null, src: clipSrc(p.c), at: p.c.fromMs / 1000, x: f?.track?.x[0] ?? 0.5 });
      });
      /* MATCHED (src/film-light.ts): each brought to the light of the rest, before anything else is done with it. */
      for (const p of playing) { const tone = isPhoto(p.c) ? undefined : tones.get(p.c.id); if (tone) p.look.view = { ...(p.look.view ?? { box: p.c.box ?? [0, 0, 1, 1], push: 0 }), tone }; }
      /* A file that ends before its line does stands on its last frame, and a face is only ever looked for in what there is. */
      const has = (c: FilmClip, len: number): number => Math.max(0.1, Math.min(len, (c.durMs ? c.durMs / 1000 : Infinity) - c.fromMs / 1000, (c.tillMs ? c.tillMs / 1000 : Infinity) - c.fromMs / 1000));
      /* On at once, each row of them is a run by itself, in frames of that row's shape: eyes level across it. */
      if (tiles) {
        const rows = new Map<number, typeof playing>();
        playing.forEach((p, k) => rows.set(tiles[k][1], [...(rows.get(tiles[k][1]) ?? []), p]));
        const how = new Map<unknown, FaceHold | LockWhy>();
        for (const [top, row] of rows) {
          const mine = row.filter((p) => !isPhoto(p.c) && faceMarked(p.c, linked)), t = tiles.find((x) => x[1] === top)!;
          lockRun(mine.map((p) => ({ face: p.c.face, box: p.look.view!.box, from: p.c.fromMs / 1000, len: has(p.c, p.len * (p.look.view!.rate ?? 1)) })), (16 * (t[2] - t[0])) / (9 * (t[3] - t[1]))).forEach((h, k) => how.set(mine[k], h));
        }
        for (const p of playing) {
          const h = how.get(p);
          if (h) (made.faces ??= []).push(typeof h === "string" ? h : "on");
          if (h && typeof h !== "string") p.look.view = { ...p.look.view!, push: 0, hold: h };
        }
        lockOn = false;
      } else for (const p of playing) {
        if (isPhoto(p.c) || !faceMarked(p.c, linked) || p.look.view?.place) { lockOn = false; continue; }
        if (!lockOn) runs.push([]);
        lockOn = true;
        runs.at(-1)!.push({ face: p.c.face, box: p.look.view?.box ?? [0, 0, 1, 1], from: p.c.fromMs / 1000, len: has(p.c, p.len * (p.look.view?.rate ?? 1)), set: (h) => { (made.faces ??= []).push(typeof h === "string" ? h : "on"); if (h !== "waiting") p.look.view = { ...(p.look.view ?? { box: [0, 0, 1, 1], push: 0 }), ...(typeof h === "string" ? {} : { push: 0, hold: h }) }; } });
      }
      /* A SCREEN, GONE IN TO where things happen on it (src/screen-zoom.ts), unless it was asked for whole or is framed already. */
      for (const p of playing) {
        if (!p.c.screen || p.c.look?.whole || p.c.look?.freeze || p.c.box || p.look.view?.hold || p.look.view?.place || isPhoto(p.c)) continue;
        const rate = p.look.view?.rate ?? 1, hold = zoomHold(p.c.screen, p.c.fromMs / 1000, has(p.c, p.len * rate));
        if (hold) p.look.view = { ...(p.look.view ?? { box: [0, 0, 1, 1] as [number, number, number, number] }), push: 0, hold };
      }
      /* Whoever recorded the screen that is playing, filmed as they did: put on once it is known from where in it the shot plays. */
      if (made.clip && !made.montage && !made.inset && clip?.me && toldLook(clip, find0)?.me !== "off") besides.push({ shot: made, me: clip.me, layout: toldLook(clip, find0)?.me === "full" ? "full" : "corner" });
      const cam = made.camera?.move;
      drift = cam === "left" || cam === "right" ? cam : null;
    });
  }
  /* One of a run that keeps its own framing fills the screen like the ones either side of it: a clip with black at its sides between two that have none looks like a mistake. */
  /* Each run's faces go to the one point that suits all of them; a clip that can't get there keeps the framing it had. */
  for (const run of runs) lockRun(run).forEach((h, k) => run[k].set(h));
  /* Credits not on any picture roll together at the end, after the last
     shot — the rule switched off, or one shot's own credit taken off — so
     no way of switching one off ever loses it. */
  const roll = credits.filter((c) => !shown.has(c));
  if (roll.length && out.length) {
    const end = out[out.length - 1];
    out.push({
      section: "",
      sceneTitle: "Credits",
      sceneN: 0,
      shot: 1,
      shots: 1,
      startS: end.startS + end.dur,
      dur: rollSeconds(roll.length),
      look: "credits",
      what: "",
      label: "",
      faint: false,
      drawing: null,
      image: null,
      made: null,
      camera: null,
      find: null,
      tin: wide.dissolve ? "dissolve" : "cut",
      credit: null,
      by: null,
      captions: false,
      kinetic: false,
      ramp: null,
      roll,
      sound: { mode: "silence", says: "Credits", text: "", take: null },
    });
  }
  /* And a clip's own sound carried across its cuts, where the rule is on. */
  const stood = framed(frozen(out));
  /* Rings and arrows go on last, where each clip has ended up being framed and stopped. */
  for (const r of rings) { const k = out.indexOf(r.shot); if (k >= 0) stood[k] = ringed(stood[k], r.marks, r.clips); }
  for (const r of besides) { const k = out.indexOf(r.shot), c = k >= 0 ? stood[k].clip : null, v = c?.view; if (c && !v?.rate && !v?.drain && !v?.place) stood[k] = { ...stood[k], inset: { src: `/media/${r.me.key}`, durS: r.me.dur, layout: r.layout, fromS: Math.max(0, Math.round((c.fromS - r.me.late / 1000) * 1000) / 1000) } }; }
  const titled = withTitles(runBack(stood, agains), cards, wide.joins);
  const done = crossed(swept(roomed(stopsDead(wide.joins ? withJoins(titled) : titled))), parts.clips ?? []);
  /* And whoever is cut out of a clip last of all, from the stretch of it that ends up playing. */
  for (const r of cutting) { const k = out.indexOf(r.shot); if (k >= 0) done[k] = cutFrom(done[k], r.colour, r.up, parts.clips ?? [], r.them); }
  return done;
}

/**
 * THE PLAYER'S SHOTS OF THE FILM AS IT STANDS — the one way to ask for them
 * from the film's state, so no page, export or render can leave out the
 * claims that make a generated picture a depiction. A line marked as a claim
 * is one whether or not the film is checking its facts just now: the label
 * errs toward saying more.
 */
export function shotsNow(now: { film: ComputedFilm; rules: SectionRule[]; drawings?: FilmDrawing[]; finds?: Find[]; takes?: FilmTake[]; clips?: FilmClip[]; wide?: Wide; beat?: Beat | null; scenes?: FilmScene[]; abouts?: Abouts; names?: { names: KeptOut[]; hits: NameHit[] }; sounds?: Sounds; rants?: ReadonlyMap<string, string>; pieces?: Pieces; layers?: readonly LayerFile[] }): PlayShot[] {
  const claimed = new Set(claimsOf(now.film, now.rules).map((c) => `${c.ref.section}:${c.ref.i}`));
  return withLayers(withPieces(withRants(withLevels(withNamesOut(withCount(withScenes(playerShots(now.film, { drawings: now.drawings, finds: now.finds, takes: now.takes, clips: now.clips, claimed, beat: now.beat ?? null, abouts: now.abouts }, now.wide ?? WIDE_DEFAULT), now.scenes ?? []), now.wide?.count), now.names), now.sounds), now.rants), now.film, now.pieces, now.takes), now.layers);
}

/** How long the player's film runs: to the end of its last shot, the credits included. */
export function playTotal(shots: PlayShot[]): number {
  const end = shots[shots.length - 1];
  return end ? end.startS + end.dur : 0;
}

/**
 * WORDS THAT MOVE, at `lt` seconds into a shot `d` seconds long: the sentence
 * being said, WHOLE, over a picture that is pushed in slowly. Each word
 * brightens as it is reached; the ones still to come are there to read, dimmer.
 *
 * It was three words at a time, the canvas's `beatDraw` number for number, and
 * the owner watched a film made like that with the sound off: "all it says is
 * like information … that's not how it should work". Most people see a film
 * muted first, so whatever is on screen has to make sense on its own.
 *
 * A sentence has the share of the shot its letters are of the line, so every
 * one is reached. One under three words ("No. Never.") stays with the next.
 * A long one is set smaller (`size`, in hundredths of the frame's width) and
 * never cut. Sent to the page as its own source, so the page moves the words
 * the way this says.
 */
export function kineticAt(text: string, lt: number, d: number): { chunk: string; said: string; rest: string; size: number; scale: number; op: number; push: number } {
  const e = (v: number) => (v <= 0 ? 0 : v >= 1 ? 1 : 1 - Math.pow(1 - v, 3));
  const line = String(text || "").replace(/\s+/g, " ").trim();
  const count = (t: string) => t.split(" ").filter(Boolean).length;
  const held: string[] = [];
  let run = "";
  for (const w of line.split(" ")) {
    run = run ? run + " " + w : w;
    const ends = /[.!?…]["”’')\]]*$/.test(w) && !/(^|["“‘'(])([A-Z]|Mr|Mrs|Ms|Dr|Prof|St|Sr|Jr|vs|etc|No|Fig)\.$/.test(w);
    if (ends && count(run) >= 3) {
      held.push(run);
      run = "";
    }
  }
  if (run && count(run) < 3 && held.length) held[held.length - 1] += " " + run;
  else if (run) held.push(run);
  const all = held.reduce((n, t) => n + t.length, 0) || 1;
  const dur = Math.max(0.01, d);
  let k = 0, from = 0;
  while (k < held.length - 1 && lt >= from + (dur * held[k].length) / all - 1e-9) {
    from += (dur * held[k].length) / all;
    k += 1;
  }
  const chunk = held[k] || "";
  const each = (dur * chunk.length) / all;
  /* The words are all said a little before the sentence goes. */
  const letters = each ? ((lt - from) / (each * 0.92)) * chunk.length : 0;
  let said = "";
  for (const w of chunk.split(" ")) {
    if (said.length > letters) break;
    said = said ? said + " " + w : w;
  }
  return {
    chunk,
    said,
    rest: chunk.slice(said.length),
    size: Math.max(3, Math.min(6.4, 64 / Math.sqrt(Math.max(1, chunk.length)))),
    scale: 1.03 - 0.03 * e((lt - from) / 0.6),
    op: e((lt - from) / 0.3),
    push: 1.12 - 0.12 * Math.min(1, lt / Math.max(1, d)),
  };
}

/** One clip, nobody heard in it, whole on the screen and moving, for long enough: what a stutter can be put on. */
export const canStutter = (s: Pick<PlayShot, "look" | "clip" | "dur">): boolean => s.look === "clip" && Boolean(s.clip) && !s.clip!.sound && !s.clip!.view?.hold && !s.clip!.view?.place && !s.clip!.view?.drain && s.dur >= STUTTER_NEEDS_S;

/** The shot before one that is heard again: its picture runs back at its end to where the next plays from. Only over the one file: another copy has nothing to run back to. */
/**
 * The cuts that are got across by moving the picture (src/film-cross.ts): how
 * the shot before goes, and how the one after comes. What would have been laid
 * over the same moment goes: two ways across one cut is neither.
 */
function crossed(shots: PlayShot[], clips: FilmClip[]): PlayShot[] {
  const out = [...shots];
  shots.forEach((s, k) => {
    if (!s.cross) return;
    const as = s.cross, was = shots[k - 1], t = CROSS_S[as], plain = (crossWhy: CrossWhy): void => { out[k] = { ...out[k], crossWhy }; };
    if (!was) return plain("first");
    if (was.dur < CROSS_NEEDS_S.before || s.dur < CROSS_NEEDS_S.after) return plain("short");
    const going: Leaving = { as, s: t.out };
    const next = s.scene ? null : s.look === "clip" && s.clip ? { src: s.clip.src, from: s.clip.fromS, ...(s.clip.view ? { view: s.clip.view } : {}) } : s.look === "picture" && s.image ? { src: s.image, still: true as const, from: 0 } : null;
    if (as === "frame") {
      /* A rectangle in the picture, or one of the clips that are on at once there. */
      const into = s.into ?? [], tile = into.length === 1 ? (was.montage?.together ? was.montage.cuts[into[0]! - 1]?.view?.place : undefined) : into.map((n) => n / 100);
      if (was.scene) return plain("drawn");
      if (tile?.length !== 4) return plain("noframe");
      if (!next) return plain("into");
      going.box = [tile[0]!, tile[1]!, tile[2]!, tile[3]!];
      if (into.length === 1 && was.room) going.round = true;
      going.next = next;
    }
    if (as === "eye") {
      const c = was.look === "clip" && !was.scene && was.inset?.layout !== "side" ? was.clip : null, v = c?.view;
      if (!c || v?.place) return plain("apart");
      if (!next) return plain("inside");
      const kept = clips.filter((x) => `/media/${x.key}` === c.src && x.face?.eye), rate = v?.drain ? 0 : v?.rate ?? 1, from = c.fromS + (was.dur - t.out) * rate, f = kept.find((x) => x.face!.from <= from + 0.05 && x.face!.till >= from + t.out * rate - 0.05)?.face;
      if (!f) return plain("waiting");
      const eye = f.track ? eyePath(f.track, from, t.out, rate, (at) => shownAt(v, f.track!.w / f.track!.h, at, was.dur - t.out + (rate ? (at - from) / rate : 0), was.dur)) : "noeye";
      if (typeof eye === "string") return plain(eye);
      going.eye = eye;
      going.next = next;
    }
    const { rewind: _r, ...left } = out[k - 1], { mix: _m, ...came } = out[k];
    out[k - 1] = { ...left, leave: going };
    out[k] = { ...came, tin: "cut", ...(t.in ? { enter: { as, s: t.in } } : {}) };
  });
  return out;
}
/** The part of a clip's picture that is on the screen at a moment, `s` seconds into its file and `u` into its shot: what the page and the encoder both show. */
export function shownAt(v: ReelLook | undefined, file: number, s: number, u: number, dur: number): [number, number, number, number] {
  if (!v) { const w = Math.min(1, 16 / 9 / file), h = Math.min(1, file / (16 / 9)); return [(1 - w) / 2, (1 - h) / 2, (1 + w) / 2, (1 + h) / 2]; }
  if (!v.hold) return reelView(v.box, file, 16 / 9, u / dur, v.push, v.closer ?? []);
  const r = holdAt(v.hold, s), n = (v.closer ?? []).filter((c) => u / dur >= c).length, k = 0.5 / Math.pow(1.18, n), cx = (r[0] + r[2]) / 2, rw = r[2] - r[0], rh = r[3] - r[1], top = r[1] + rh * (1 - 2 * k) * 0.25;
  return n ? [cx - rw * k, top, cx + rw * k, top + rh * 2 * k] : r;
}
/** The room drawn round the clips that are on old screens, under anything else that is drawn on the shot. */
const roomed = (shots: PlayShot[]): PlayShot[] => shots.map((s) => (s.room && s.montage?.together ? { ...s, marks: [roomMark(s.montage.cuts.flatMap((c) => (c.view?.place ? [c.view.place] : [])), s.dur), ...(s.marks ?? [])] } : s));
/** Light across the cuts that ask for it: the end of one shot and the start of the next. */
const swept = (shots: PlayShot[]): PlayShot[] =>
  shots.map((s, k) => { const out = shots[k + 1]?.sweep && s.section, into = s.sweep && k > 0; return out || into ? { ...s, marks: [...(s.marks ?? []), ...(into ? [sweepOf(s.dur, true)] : []), ...(out ? [sweepOf(s.dur, false)] : [])] } : s; });
/** A shot with its rings and arrows on it: each on the clip that is on when it comes up, until that clip is cut away from. And the bars that go with what they are over (src/film-follow.ts), under them. */
function ringed(s: PlayShot, marks: Array<{ m: Mark; at: number }>, clips: FilmClip[]): PlayShot {
  const starts = s.montage ? montageCuts(s.dur, s.montage.cuts.length, s.montage.edges) : [0], out: DrawnMark[] = [], seek: PointAsked[] = [], r3 = (n: number): number => Math.round(n * 1000) / 1000;
  let ring: PlayShot["ring"];
  const on = (k: number): { o: MarkedOn; from: number } => {
    const c = clips[k], cut = s.montage?.cuts[k], from = starts[k], dur = (starts[k + 1] ?? s.dur) - from, v = cut ? cut.view : s.clip?.view;
    return { from, o: { dur, box: v?.box ?? [0, 0, 1, 1], push: v?.push ?? 0, closer: v?.closer ?? [], hold: v?.hold ?? null, ...(v?.place ? { place: v.place } : {}), from: (cut ? cut.from : s.clip?.fromS) ?? 0, rate: v?.rate ?? 1, still: Boolean(v?.drain), face: c.face ?? null, key: c.key, points: c.points ?? [] } };
  };
  const put = (d: DrawnMark, from: number): void => { out.push({ ...d, at: r3(d.at + from), till: r3(d.till + from) }); };
  let bared = s;
  clips.forEach((c, k) => {
    if (!c || isPhoto(c) || !c.look?.follow || !c.look.cover) return;
    const { o, from } = on(k), known = c.look.cover.map((b) => placeFollowed(o, (b[0] + b[2]) / 2, (b[1] + b[3]) / 2, b[2] - b[0], b[3] - b[1]));
    for (const p of known) if (p !== "none" && "ask" in p) seek.push(p.ask);
    /* All of them or none: until then, and where one can't be, the bars stay where they were put. */
    if (o.still || !known.every((p) => p !== "none" && "track" in p)) return;
    c.look.cover.forEach((b, i) => put(coverMark(b, o, (known[i] as { track: PointTrack }).track), from));
    const { cover: _c, ...look } = c.look, over = lookOver(look);
    if (s.montage) bared = { ...bared, montage: { ...bared.montage!, cuts: bared.montage!.cuts.map((x, i) => { if (i !== k) return x; const { cover: _x, ...rest } = x; return rest; }) } };
    else { const { over: _o, ...rest } = bared; bared = { ...rest, ...(over ? { over } : {}) } as PlayShot; }
  });
  for (const { m, at } of marks) {
    const k = Math.max(0, starts.filter((x) => x <= at + 0.05).length - 1), c = clips[k];
    if (!c || isPhoto(c)) continue;
    const { o, from } = on(k), up = Math.round(Math.max(0, Math.min(at - from, o.dur - 0.5)) * 100) / 100, wide = m.at === "face" ? 0 : m.shape === "circle" ? (m.at[2] ?? RING_WIDE) / 100 : 0.06, known = m.at === "face" || m.stays || o.still ? "none" : placeFollowed(o, m.at[0] / 100, m.at[1] / 100, wide, (wide * 16) / 9, up);
    if (known !== "none" && "ask" in known) seek.push(known.ask);
    const d = drawnMark(m, up, o, known !== "none" && "track" in known ? known.track : null);
    if (d) put(d, from);
    else ring = c.face && faceKnown(o) ? "none" : "waiting";
  }
  return { ...bared, ...(out.length ? { marks: out } : {}), ...(ring ? { ring } : {}), ...(seek.length ? { seek } : {}) };
}
/** A shot with whoever is in its clip cut out of it: words behind them, or only them in colour (src/film-cutout.ts). Where that isn't ready or can't be done, its words are over it as any others are, and why is said. */
function cutFrom(s: PlayShot, colour: boolean, up: boolean, clips: FilmClip[], them?: ShotCutout["them"]): PlayShot {
  const { notes, ...rest } = s, front = (n: OnScreen): OnScreen => { const { behind: _b, ...x } = n; return x; }, plain = (cutWhy: CutoutWhy): PlayShot => ({ ...rest, ...(notes ? { notes: notes.map(front) } : {}), cutWhy }), c = s.clip, v = c?.view;
  if (s.look !== "clip" || !c || v?.place || s.inset?.layout === "side") return plain("one");
  const key = c.src.replace(/^\/media\//, ""), len = Math.max(0.1, Math.min(s.dur * (v?.rate ?? 1), (c.tillS ?? Infinity) - c.fromS, (c.durS ?? Infinity) - c.fromS)), k = cutoutFor(clips.find((x) => x.key === key && x.cutouts)?.cutouts, key, c.fromS, len, them?.as === "stretch");
  if (typeof k === "string") return plain(k);
  if ("ask" in k) return { ...plain("waiting"), cutAsk: k.ask };
  const part = v?.hold ? holdAt(v.hold, c.fromS) : reelView(v?.box ?? [0, 0, 1, 1], k.made.w / k.made.h, 16 / 9, 0, 0, []);
  const placed = notes?.map((n) => { const at = n.behind ? behindAt(n.text, k.made.grid, part, up) : null; return at ? { ...n, svg: behindSvg(at) } : front(n); }), stands = placed?.some((n) => n.behind) ?? false;
  const twice = them?.as === "stretch" && (k.made.twice ?? 1) > TWICE_MOST;
  if (twice) them = undefined;
  if (them?.as === "stretch") them = { ...them, x: Math.round(Math.max(0, Math.min(1, ((k.made.mid ?? 0.5) - part[0]!) / (part[2]! - part[0]!))) * 1000) / 1000, comes: Math.round(Math.max(PICKED.stretch.least, s.dur - them.at - 0.2) * 100) / 100 };
  return { ...rest, ...(placed ? { notes: placed } : {}), ...(stands || colour || them ? { cutout: { src: `/media/${k.made.key}`, from: k.from, w: k.made.w, h: k.made.h, ...(colour ? { colour: true as const } : {}), ...(them ? { them } : {}) } } : {}), ...(notes?.some((n, i) => n.behind && !placed![i].behind) ? { cutWhy: "room" as const } : twice ? { cutWhy: "twice" as const } : {}) };
}
function runBack(shots: PlayShot[], agains: ReadonlySet<string>): PlayShot[] {
  const r3 = (n: number): number => Math.round(n * 1000) / 1000;
  return shots.map((s, k) => {
    const next = shots[k + 1], c = s.clip;
    if (!c || !next?.clip || next.section !== s.section || !agains.has(`${next.section}:${next.shot - 1}`) || next.clip.src !== c.src || s.look !== "clip" || s.dur < BACK_S * 2) return s;
    const at = r3(s.dur - BACK_S), from = r3(Math.min(c.fromS + at, (c.durS ?? Infinity) - 0.05)), to = r3(next.clip.fromS);
    return from > to + 0.3 ? { ...s, rewind: { at, from, to: Math.max(to, r3(from - BACK_MOST_S)) } } : s;
  });
}
/** The most of a file run back through: a long answer goes by too fast to be seen as one. */
const BACK_MOST_S = 10;

/** The shot playing at `t` seconds into the film: the last that has started. */
/**
 * THE REEL — the canvas's "Watch what it did": after a direction, the shots
 * that came back played one after another, up to eight seconds of each, and
 * then the player stops. These three are pure and are written into the
 * player's script as they stand (src/ui/pages/film-player.ts), so what is
 * tested here is what runs in the page.
 */
export const REEL_MOST_S = 8;

/** A reel's shots as stretches of the film, in the film's order. A shot the film no longer has is left out, and a shot named twice plays once. */
export function reelItems(shots: Array<{ section: string; shot: number; startS: number; dur: number }>, keys: string[], most: number): Array<{ from: number; until: number }> {
  const out: Array<{ from: number; until: number }> = [];
  for (const k of keys) {
    const cut = k.lastIndexOf(":");
    const section = k.slice(0, cut), i = Number(k.slice(cut + 1));
    const sh = shots.find((s) => s.section === section && s.shot - 1 === i);
    if (sh && !out.some((o) => o.from === sh.startS)) out.push({ from: sh.startS, until: sh.startS + Math.min(most, sh.dur) });
  }
  return out.sort((a, b) => a.from - b.from);
}

/** How long a reel runs, in whole seconds. */
export function reelSeconds(items: Array<{ from: number; until: number }>): number {
  return Math.round(items.reduce((n, it) => n + (it.until - it.from), 0));
}

/** With the playhead at T in item `idx`: null to carry on, the next item's number to jump to, or "end". */
export function reelNext(items: Array<{ from: number; until: number }>, idx: number, T: number): number | "end" | null {
  if (T < items[idx].until) return null;
  return idx + 1 < items.length ? idx + 1 : "end";
}

export function shotAt(shots: PlayShot[], t: number): number {
  let k = 0;
  for (let i = 0; i < shots.length; i++) if (shots[i].startS <= t + 1e-6) k = i;
  return k;
}
