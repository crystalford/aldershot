/**
 * ONE SHOT, EDITED — the canvas's shot panel, the part of it that is built
 * (design/canvas Studio.dc.html, "Picture", "Words", "Put it back as
 * planned"; doc 22, "What is left", 2).
 *
 * A page, like Fill, the walk-through and the booth: one shot, what its
 * picture is and who makes it, and the words of its line. A plain form. What
 * it saves is a rule (src/film-store.ts, editShot) — "Edits are saved as
 * changes to the plan, never over it" — so the page can always offer the
 * shot back as planned.
 *
 * THE WAYS are the canvas's (`WAYS`), the five whose pictures the product
 * can make or hold today: you on camera, something real found by Scout, a
 * drawing, a title card, a held frame. The canvas's other fifteen (a photo,
 * a document, stock, anything generated…) wait for what makes them, and a
 * way that can't be made isn't offered.
 *
 * ONLY YOUR OWN LINE CAN BE REWRITTEN. Someone speaking in their own words
 * is quoted, and a quote isn't edited; a breath and a silence are described,
 * not said. Those are shown and not offered as a box.
 *
 * A TAKE OF THE OLD WORDS is said to be one, in the canvas's sentence, with
 * its two ways out: record it again, or put the old words back.
 */
import { drawnCard, type DrawnRow } from "./drawn.ts";
import { mapReads, notOnMap } from "../../geo-places.ts";
import { frameTool, pageTool } from "./photo-frame.ts";
import { youtubeId } from "../../find-embed.ts";
import { ORIG_TO } from "./film-originals.ts";
import { postAt } from "../../film-post-at.ts";
import { NOTE_LETTERS } from "../../film-over.ts";
import { faceSays, type LockWhy } from "../../face-lock.ts";
import { noOver } from "../../film-over.ts";
import { OVER_HEAD, overBlock, type OverOf } from "./over.ts";
import type { Kept } from "../../shelf.ts";
import { keepForm, useKept } from "./shelf.ts";
import { hasWords, ownLine, type MusicHere } from "../../film-plan.ts";
import { PIXABAY_HEAD, PIXABAY_NO_KEY, PIXABAY_NONE, PIXABAY_PROBLEMS, PIXABAY_SAYS, PIXABAY_USE, type PixFound, type PixProblem } from "../../stock-pixabay.ts";
import { CLIP_ASK, CLIP_KINDS, CLIP_REAL, isPhoto, PHOTO_ASK, clipEndText, clipRunsOut, clipSrc, clipStartText, clipWhen, type ClipMoment, type FilmClip } from "../../film-clips.ts";
import { ACCENT, C, FONT, RADIUS, SIZE } from "../tokens.ts";
import type { Receipt } from "../../film-plan.ts";
import { receiptSays, STANDING_ASKS, STANDING_SAYS } from "../../film-claims.ts";
import { STANDING_INK } from "./film-lenses.ts";
import { STANDINGS } from "../../film-plan.ts";
import { isCode } from "./film-page.ts";
import { esc } from "../shell.ts";
import { COMMONS_HEAD, COMMONS_NONE, COMMONS_PROBLEMS, COMMONS_SAYS, type CommonsFound, type CommonsProblem } from "../../stock-commons.ts";
import { iconPause, iconPlay } from "../icons.ts";
import type { ComputedBlock, ComputedFilm, ComputedSection, PictureKind } from "../../film-plan.ts";
import { CAMERA_MOVES, MAX_SHOT_S, MIN_BLOCK_S, SHAPES, STRICT_SAYS, WORDS_PER_S, aimed, type CameraMove, type Shape, type StrictWhy, type Tin } from "../../film-plan.ts";
import { globeCanvas, globeStillScript } from "./globe-still.ts";
import type { Wide } from "../../film-wide.ts";
import type { FilmDrawing, ShotPicture } from "../../film-drawings.ts";
import { LOOK_DEFAULT, LOOK_NAME, LOOKS, type Look } from "../../picture-look.ts";
import type { RecWay } from "../../film-budget.ts";
import { depthOfShot, drawingOf, HAND_DESIGNS, pictureOf, pictureSrc, receiptStale, type HandDesign } from "../../film-drawings.ts";
import type { DepthNow } from "../../film-depth.ts";
import { needsDepth } from "../../depth-move.ts";
import { CLIP_SOUND_NAME, MADE_LABEL, type PlayShot } from "../../film-player.ts";
import type { BestOn } from "../../film-player.ts";
import type { CameBack, Unheard } from "../../scout-unheard.ts";
import { whoFills } from "../../film-needs.ts";
import { cardsOf, CLIP_SOUND, isSaid, quietSays, sceneFrameAt, shotThumb, unvoiced } from "./film-board.ts";
import { DEPICTION_LABEL } from "../../pictures.ts";
import { cardDrawing, DESIGNS, drawingSvg, FIELD_MAX, LONG_FIELD_MAX, stillAt, type Drawing } from "../../sketch.ts";
import { MUSIC_SAYS, SHOT_KINDS, type ShotKind } from "../../film-store.ts";
import type { Piece } from "../../material.ts";
import type { FetchJob } from "../../home-fetch.ts";
import { offerRow } from "./material-piece.ts";
import { SCOUT_CEILING, SEND_SCOUT, SEND_SCOUT_AGAIN } from "../../claim-scout.ts";
import { FIND_ON_YOUTUBE, LOOK_AGAIN, LOOK_WIDER } from "../../film-hunt-send.ts";
import { watchUrl } from "../../home-look.ts";
import { LOOK_S, openingAt, STEP_S } from "../../clip-opening.ts";
import { pictureNeed } from "../../film-needs.ts";
import { fmt } from "../../rules.ts";
import { findFrom, isReal, type Find } from "../../film-crew.ts";
import { atMoment } from "./look.ts";
import { dayField, rampable, spanIn, spanSays } from "../../film-ramp.ts";
import { DOES, DOES_NONE, DOES_SAYS, MONTAGE_BEEPS, MONTAGE_COUNT, MONTAGE_GLITCH, MONTAGE_LEAST, MONTAGE_MUSIC, stillsSay } from "../../film-montage.ts";
import type { Reel } from "../../film-reels.ts";
import { reelLinks } from "./film-reel.ts";
import { talkGroup, voiceBlock } from "./film-voices.ts";
import type { Voice, VoiceSearch } from "../../film-voices.ts";
import { centsSay, saidNow, SAID_MAX, SAID_SEARCHES, WHO_MAX, type SaidSearch } from "../../said-find.ts";
import { ARCHIVE_CARE, ARCHIVE_FIND, ARCHIVE_FIND_SAYS, ARCHIVE_HEAD, ARCHIVE_NONE, ARCHIVE_PROBLEMS, ARCHIVE_SAYS, ARCHIVE_SOME, ARCHIVE_USE, type ArchiveFound, type ArchiveProblem } from "../../stock-archive.ts";
import { NASA_TERMS_URL, STOCK_CARE, STOCK_HEAD, STOCK_KINDS, STOCK_NONE, STOCK_PROBLEMS, STOCK_Q_MAX, STOCK_SAYS, STOCK_USE, STOCK_USE_VIDEO, STOCK_VIDEO_HEAD, STOCK_VIDEO_NONE, STOCK_VIDEO_SAYS, longSays, theirsSays, type StockFound } from "../../stock-nasa.ts";
import { picName } from "../../film-pitch.ts";
import { isArticle, OPEN_ARTICLE } from "../../find-card.ts";

/** Each way in the canvas's words (`WAYS`), as far as each is true here. */
export const WAY_TEXT: Record<ShotKind, { name: string; line: string }> = {
  sketch: { name: "Motion graphic", line: "Drawn in code from a design and a few words." },
  wanted: { name: "Found by Scout", line: "Something real. Scout finds it and links it where it came from; nothing is downloaded." },
  you: { name: "On camera", line: "You, talking to the lens." },
  card: { name: "Title card", line: "Words on screen, and who said them." },
  hold: { name: "Hold the last frame", line: "The picture before this one stays, still." },
  /* The canvas's "gstill". Its other generated ways — video, animating a still, restyling a clip — aren't made here. */
  gen: { name: "Generated still", line: "One picture, drawn or painted, moving gently." },
};

/**
 * What a generated picture is shown as. Not the canvas's: the owner's idea
 * of 3 Dec — a picture is cheap and code can move it, so the picture can be
 * the surface of something round that code turns (src/globe.ts).
 */
export const SHAPE_TEXT: Record<Shape, { name: string; line: string }> = {
  flat: { name: "A picture", line: "Fills the frame, with the camera moving on it." },
  globe: { name: "A globe", line: "Wrapped on a ball that turns slowly. For a planet, a moon, anything round: say what its surface is." },
};

/**
 * The camera's moves on a still, in the canvas's words (`moves`), in its
 * order — and then the two that move a still with its depth
 * (src/depth-move.ts), which the canvas doesn't draw and are named as people
 * who shoot name them.
 */
export const LIFT_FROM = "The voice is from a video of yours:";
export const MOVE_TEXT: Record<CameraMove, string> = { in: "Slow push in", left: "Drift left", right: "Drift right", punch: "Punch in to a detail", still: "Still", parallax: "Parallax", rack: "Rack focus", read: "Read it", reveal: "Pull back from a detail", table: "On a table, lit" };

/** Each way as it reads after "Aldershot recommends". */
export const REC_SAYS: Record<RecWay, string> = { you: "you, on camera", wanted: "something real, found by Scout", card: "a title card", hold: "holding the last frame", sketch: "a motion graphic", gen: "a generated still" };

/** Under a photo's moves: what "Read it" does with the point clicked. */
/** Asks the home downloader to try a find again (src/home-fetch.ts). */
export const FETCH_AGAIN = "Try again";
export const READ_HINT = "For a page or a screenshot, choose Read it and click the lines to read: the rest is dimmed.";
/** What the two depth moves ask for, said once under the moves. */
export const DEPTH_LINE = "Parallax and rack focus read how deep the picture is first. That takes a few seconds, once.";
/** What a shot does while its picture's depth isn't there to move it with. */
export const DEPTH_UNTIL = "Until then the camera pushes in slowly.";

/** The ways of telling a shot that are built, in the canvas's words (`DEVICES`). */
export const DEVICE_TEXT = {
  held: { name: "Plain", line: "The picture plays, and you talk over it." },
  kinetic: { name: "Words that move", line: "The spoken words, big, moving with a slow push on the picture — the promo style." },
  ramp: { name: "Speed ramp", line: "A long stretch of time raced through on a clock, then slowed to normal on the moment that matters." },
  montage: { name: "Montage on a beat", line: "The shot’s pictures, cut through one after another. Say what it’s for and it paces itself." },
} as const;
/** The two ways a still moves among a shot's stills. */
export const STILL_EARLIER = "Earlier";
export const STILL_LATER = "Later";
/** What a speed ramp asks for, and what the page says when it was chosen without it. */
export const RAMP_SPAN_ASK = "How long it races through";
export const RAMP_SPAN_EG = "five months, or 11 minutes 22 seconds";
export const RAMP_FROM_ASK = "The day it starts on, if the clock should show dates";
export const RAMP_NEEDS = "A speed ramp needs the stretch of time it races through, written like “five months” or “11 minutes”. How the shot is told was left as it was.";


/** The way a picture kind is, among the five: found and archive are Scout's. */
export const wayOf = (k: PictureKind): ShotKind => (k === "found" || k === "archive" ? "wanted" : (SHOT_KINDS as readonly string[]).includes(k) ? (k as ShotKind) : "sketch");

/** "In the film now: motion graphic, not made yet" — the canvas's `wayNow`. */
export function wayNow(b: Pick<ComputedBlock, "picture">): string {
  const need = pictureNeed(b);
  const st = b.picture.status;
  return `In the video now: ${WAY_TEXT[wayOf(b.picture.kind)].name.toLowerCase()}${st === "drafted" ? ", a draft waiting for you" : st === "found" ? ", a find waiting for you" : need === "empty" ? ", not made yet" : ""}`;
}

/** What the person's own script says a clip can be used under (src/film-cues.ts). */
export const LINK_TERMS = "Your script says:";
export const FACE_GO = "Use this shot as the project’s picture", FACE_IS = "This shot is the project’s picture.";
/** What the picture is called when it is a post (src/film-posts.ts). */
export const POST_ROW = "A post on X";
/** A note to yourself about a shot, and taking the shot out (decision 131). */
export const NOTE_HEAD = "A note to yourself", NOTE_SAYS = "Only you see it: here, in the storyboard, and in the script you take to a chat.", NOTE_KEEP = "Keep the note";
export const OUT_GO = "Take this shot out", OUT_SAYS = "What is on it is kept, and one press puts it back.", OUT_DONE = "That shot is out of the video.", OUT_BACK = "Put it back";
export const OUT_WHY: Record<string, string> = { only: "This is the video’s only shot, so it can’t come out.", next: "Something after it is made from it, like a freeze or a line run back. Take that out first." };
function shotNote(projectId: string, at: string, note: string, field: string, button: string): string {
  return `<form method="post" action="/p/${esc(projectId)}/film/shot/over" data-shot-note style="margin:22px 0 0"><input type="hidden" name="at" value="${esc(at)}"><input type="hidden" name="do" value="note"><input type="hidden" name="to" value="note">
      <label for="shot-note" style="display:block;font-size:${SIZE.secondary};font-weight:600">${NOTE_HEAD}</label><div style="margin:3px 0 8px;font-size:${SIZE.meta};line-height:1.5;color:${C.ink45}">${NOTE_SAYS}</div>
      <textarea id="shot-note" name="text" maxlength="${NOTE_LETTERS}" rows="2" style="${field};resize:vertical">${esc(note)}</textarea>
      <div style="margin-top:8px"><button type="submit" style="${button};background:rgba(236,236,241,0.09);color:${C.ink}">${NOTE_KEEP}</button></div></form>`;
}
function takeOut(projectId: string, at: string, o: ShotPageData["outs"]): string {
  if (!o?.can) return "";
  return `<form method="post" action="/p/${esc(projectId)}/film/shot/out" data-shot-out style="margin:26px 0 0;padding-top:18px;border-top:1px solid ${C.hairline};display:flex;gap:12px;align-items:center;flex-wrap:wrap"><input type="hidden" name="at" value="${esc(at)}"><button type="submit" style="font-family:inherit;font-size:${SIZE.secondary};font-weight:600;padding:8px 14px;border-radius:${RADIUS.button};border:1px solid rgba(236,236,241,0.2);background:transparent;color:${C.ink};cursor:pointer">${OUT_GO}</button><span style="flex:1 1 200px;font-size:${SIZE.meta};line-height:1.5;color:${C.ink45}">${OUT_SAYS}</span></form>`;
}
/** Said at the top of the page the press lands on. */
const outSays = (projectId: string, o: ShotPageData["outs"]): string =>
  o?.why ? `<div role="alert" style="margin-bottom:16px;font-size:${SIZE.secondary};line-height:1.5">${OUT_WHY[o.why] ?? ""}</div>` : o?.was ? `<form method="post" action="/p/${esc(projectId)}/film/script" data-shot-back style="margin:0 0 16px;display:flex;gap:12px;align-items:center;flex-wrap:wrap;font-size:${SIZE.secondary}"><input type="hidden" name="do" value="back"><input type="hidden" name="id" value="${esc(o.was)}"><span role="status">${OUT_DONE}</span><button type="submit" style="font-family:inherit;font-size:${SIZE.secondary};font-weight:600;padding:6px 12px;border-radius:${RADIUS.button};border:none;background:rgba(236,236,241,0.09);color:${C.ink};cursor:pointer">${OUT_BACK}</button></form>` : "";

export interface ShotPageData {
  /** A photo of the film is being looked at for its faces (src/photo-frame.ts). */
  framing?: boolean;
  /** The film has more shots than this one, so it can be taken out; a shot that has just been, by the script it was in; and why one couldn't be. */
  outs?: { can: boolean; was?: string; why?: string };
  /** What is over its picture (src/film-over.ts). */
  /** Its voice is out of one of their videos (src/film-lift.ts): which part, and why there is none yet when there isn't. */
  lift?: { href: string; says: string; why?: string };
  over?: OverOf;
  /** What was made for it from scratch (src/film-pieces.ts). */
  drawn?: DrawnRow[];
  /** What is on the person's shelf (src/shelf.ts), and how keeping this shot went. */
  shelf?: { list: Kept[]; kept?: boolean; problem?: string };
  /** What was collected for this film that could be this shot's picture: the ones that fit its line first, and how many do (src/material-use.ts). */
  material?: { list: Piece[]; fits: number; more: number; jobs: ReadonlyMap<string, FetchJob> };
  /** Whether this shot can be the picture the project is known by (src/film-face.ts), or is. Absent: it has nothing to show. */
  face?: "can" | "is" | null;
  /** What crosses this shot's cuts, as the film plays it (src/film-joins.ts, `joinSays`). */
  joins?: string[];
  /** The film's music has a beat that was found (src/film-tempo.ts): a montage can be cut on its bars. */
  beat?: boolean;
  /** The files on the shot, pictures and videos, oldest first (src/film-clips.ts, `piecesOn`): held, the newest is its picture; a montage cuts through them. */
  stills?: FilmClip[];
  /** A search of NASA's library made from this page (src/stock-nasa.ts), and why the last "Use this picture" didn't. */
  stock?: StockFound | null;
  /** The same search of its video. */
  stockVideo?: StockFound | null;
  stockWhy?: string | null;
  /** The same search asked of the Internet Archive (src/stock-archive.ts): public-domain and Creative Commons film. */
  archive?: ArchiveFound | null;
  /** Old films gone through for this one (src/film-reels.ts). */
  reels?: Reel[];
  /** Pixabay, on the person's own key (src/stock-pixabay.ts): null with no search, `false` with no key. */
  /** Photographs from Wikimedia Commons for the same search (src/stock-commons.ts). */
  commons?: CommonsFound | null;
  pixabay?: PixFound | null | false;
  /** Whose recording tells this shot, when one does (src/film-voices.ts). */
  voice?: { who: string; sub: string; url: string; src: string } | null;
  /** The libraries' search on this shot (src/libraries.ts): which are asked, what was asked for, and what the Library of Congress has of people talking (src/film-voices.ts). */
  lib?: { asks: string; q: string; nasa: boolean; talk: { search: VoiceSearch | null; voices: Voice[] } | null };
  projectId: string;
  film: ComputedFilm;
  /** The film's shots as it plays them, for the list of them beside the page (src/film-player.ts, shotsNow). */
  shots?: PlayShot[];
  /** Where Scout stands on this shot (src/film-crew.ts): out looking for it now, or back from the newest run without it. Absent when he hasn't been sent. */
  scout?: "looking" | "missed" | "broke" | null;
  /** What Scout found for this shot and couldn't check himself (src/scout-unheard.ts). */
  unheard?: Unheard[];
  /** Where his newest run looked, where it couldn't, and what it cost, once he is back without it. */
  scoutBack?: CameBack | null;
  /** Shown beside the film, in its panel (decision 72): the film page around it has the film's shots and the player, so the page leaves its list and its still picture out. */
  panel?: boolean;
  /** Which film the page was drawn from (src/film-rev.ts): what the film page beside it reads to know it is behind. */
  rev?: string;
  section: ComputedSection;
  i: number;
  drawings: FilmDrawing[];
  /** A shot rule is on for this shot: it can be put back as planned. */
  edited: boolean;
  /** Its words were rewritten after a take of the old ones was recorded. */
  oldTake: boolean;
  /** The edit just made, said once. */
  saved?: number | null;
  /** The clip of the person's own on this shot, when it has one (src/film-clips.ts). */
  clip?: FilmClip | null;
  /** A library's clip has just been put on it: the page finds where its picture starts (src/clip-opening.ts). */
  settle?: boolean;
  /** Moments from the person's library to offer for this shot: the matches, what was searched for, and whether there is any footage at all. */
  /** `fits`: how many at the head of the list are the shot's own choices (the ones To do offered), the rest sharing a word with it. */
  moments?: { list: ClipMoment[]; q: string; any: boolean; fits?: number };
  /** The drawing's words were just changed by hand, or the change was refused. */
  reworded?: "yes" | "no" | null;
  /** A speed ramp was chosen with no stretch of time that could be read. */
  rampAsk?: boolean;
  /** The look the film's generated pictures are made in: what this shot's is, until it has its own. */
  look?: Look;
  /** What Aldershot recommends for this shot at the film's budget, and why (src/film-budget.ts). */
  rec?: { way: RecWay; why: string };
  /**
   * The film checks its facts: whether this line is marked as a claim, what
   * backs it, and Scout's finds in this scene that could (src/film-claims.ts).
   * Absent when the film doesn't check its facts.
   */
  claim?: { on: boolean; receipt: Receipt | null; finds: Array<{ id: string; says: string; from: string }>; problem?: string | null };
  /**
   * A shot whose picture is something real: the find it has now, Scout's or a
   * link of the person's, and the box to paste one (the canvas's "Paste a
   * link"). Absent for any other shot.
   */
  link?: { find: Find | null; problem?: string | null; linked?: boolean; /** Where the same moment in their own videos is looked for (src/film-original-store.ts), for a clip from YouTube. */ originals?: boolean; said?: { search: SaidSearch | null; key: boolean; problem?: string | null } };
  /** The home downloader's word on this shot's find (src/home-fetch.ts, shotSays), for a person who has it. */
  fetching?: { line: string; failed: boolean } | null;
  /** Scout's newest look for it on the person's own computer (src/film-hunt-send.ts): where he is or what he did, and the videos he read and passed on. */
  hunt?: { says: string; read: Array<{ id: string; title: string; channel: string | null }> } | null;
  /** He can look there: the home downloader and a Claude key are both here. */
  youtube?: boolean;
  /** What keeps this page up to date while its clip is on the way (src/ui/pages/film-live.ts). */
  follow?: string;
  /** Every take of this line still true of its words, oldest first, and which is in the film. */
  takes?: Array<{ id: string; n: number; secs: number | null; at: number; src: string; inFilm: boolean }>;
  /** Every drawing of this shot still true of its picture, oldest first, and which is in the film. */
  versions?: Array<{ id: string; name: string; at: number; inFilm: boolean }>;
  /** What was just picked, said once: the take's number, or that a drawing is back. */
  picked?: { take: number } | { drawing: true } | null;
  /** When the page is drawn, for "5 min ago" — and what decides whether a depth being read has taken too long. */
  now?: number;
  /** Where the film-wide rules stand: what this shot does unless it has chosen for itself. */
  wide?: Wide;
  /** This shot's line is marked as a claim: a generated picture over it is a depiction. */
  claimed?: boolean;
  /** The film is set to Strict and keeps a generated picture off this shot: why. Absent when it doesn't. */
  strict?: StrictWhy | null;
  /**
   * A generated shot with no picture yet: who would make it for this account
   * and at what price (src/film-drawings.ts, `pictureOffer`), and whether it
   * is being made right now. Absent for any other shot.
   */
  gen?: { can: boolean; says: string; price: string; busy: boolean; why?: string | null };
}

/** The canvas's "5 min ago". */
export function ago(t: number, now: number): string {
  const m = Math.round((now - t) / 60000);
  return m < 1 ? "just now" : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`;
}

/**
 * EVERY TAKE, AND EVERY EARLIER PICTURE — the canvas's: "Take 2 · 3.2s ·
 * 5 min ago · Play · Use this one", and "Versions · One earlier picture,
 * kept. Pick one to put it back." Nothing replaced is gone. Choosing one is
 * a `pick` rule (src/film-store.ts, `pick`); it is the one in the film until
 * something newer is made for the shot.
 */
function pickForm(projectId: string, at: string, d: ShotPageData): string {
  const takes = d.takes ?? [], versions = d.versions ?? [], now = d.now ?? Date.now();
  if (takes.length < 2 && versions.length < 2) return "";
  const said = d.picked ? ("take" in d.picked ? `Take ${d.picked.take} is back in the video.` : "Back to an earlier picture for this shot. The one you had is kept here too.") : "";
  const link = `font-size:12px;color:${C.ink70};text-decoration:none`;
  const use = `font-family:inherit;font-size:12px;font-weight:600;color:#6F8CFF;background:none;border:none;padding:0;cursor:pointer`;
  const olds = versions.filter((v) => !v.inFilm);
  return `<form id="pick" method="post" action="/p/${esc(projectId)}/film/pick" style="margin:26px 0 0;padding-top:20px;border-top:1px solid ${C.hairline};scroll-margin-top:calc(96px + var(--way-back,0px))">
    <input type="hidden" name="at" value="${esc(at)}">
    ${said ? `<div role="status" style="margin-bottom:10px;font-size:${SIZE.secondary};color:${C.ink}">${said}</div>` : ""}
    ${
      versions.length > 1
        ? `<div style="font-size:11.5px;color:rgba(236,236,241,0.6)">Versions · ${olds.length === 1 ? "One earlier picture, kept." : `${olds.length} earlier pictures, kept.`} Pick one to put it back.</div>
      <div style="margin-top:6px;display:flex;gap:6px;flex-wrap:wrap">${versions
        .map((v) =>
          v.inFilm
            ? `<div style="flex:none;padding:7px 10px;border-radius:8px;background:rgba(111,140,255,0.1);box-shadow:inset 0 0 0 1px rgba(111,140,255,0.45)"><div data-content style="font-size:12px;font-weight:600;white-space:nowrap;color:${C.ink}">${esc(v.name)}</div><div style="margin-top:2px;font-size:10.5px;white-space:nowrap;color:rgba(236,236,241,0.6)">in the video now</div></div>`
            : `<button type="submit" name="drawing" value="${esc(v.id)}" style="flex:none;font-family:inherit;text-align:left;padding:7px 10px;border-radius:8px;background:#141418;box-shadow:inset 0 0 0 1px rgba(255,255,255,0.07);border:none;cursor:pointer"><div data-content style="font-size:12px;font-weight:600;white-space:nowrap;color:rgba(236,236,241,0.8)">${esc(v.name)}</div><div data-content style="margin-top:2px;font-size:10.5px;white-space:nowrap;color:rgba(236,236,241,0.6)">${ago(v.at, now)}</div></button>`,
        )
        .join("")}</div>`
        : ""
    }
    ${
      takes.length > 1
        ? `<div style="margin-top:${versions.length > 1 ? 14 : 0}px;border-radius:9px;background:#141418;padding:4px 0">${[...takes]
            .reverse()
            .map(
              (t) => `<div style="display:flex;gap:10px;align-items:baseline;flex-wrap:wrap;padding:7px 12px">
          <span style="font-size:12.5px;font-weight:600">Take ${t.n}</span><span data-content style="font-size:11.5px;font-variant-numeric:tabular-nums;color:rgba(236,236,241,0.6)">${t.secs === null ? "" : `${t.secs.toFixed(1)}s · `}${ago(t.at, now)}</span>
          <span style="margin-left:auto;display:flex;gap:10px;align-items:baseline">
            <a href="${esc(t.src)}" target="_blank" rel="noopener" style="${link}">Play</a>
            ${t.inFilm ? `<span style="font-size:12px;color:${ACCENT.green}">In the video</span>` : `<button type="submit" name="take" value="${esc(t.id)}" style="${use}">Use this one</button>`}
          </span>
        </div>`,
            )
            .join("")}</div>`
        : ""
    }
  </form>`;
}

/** Where the home downloader is with this shot's find, and, when it couldn't get it, a press to ask again. */
function fetchBlock(projectId: string, at: string, f: { line: string; failed: boolean }, quiet: string): string {
  return `<div id="fetch" role="status" style="margin:22px 0 0;padding:12px 14px;border-radius:8px;background:${C.surface};display:flex;gap:12px;align-items:baseline;flex-wrap:wrap;scroll-margin-top:calc(96px + var(--way-back,0px))">
    <span data-content style="font-size:${SIZE.secondary};line-height:1.5;color:${f.failed ? C.ink : C.ink70};flex:1 1 260px">${esc(f.line)}</span>
    ${f.failed ? `<form method="post" action="/p/${esc(projectId)}/film/shot/fetch" style="margin:0"><input type="hidden" name="at" value="${esc(at)}"><button type="submit" style="${quiet}">${FETCH_AGAIN}</button></form>` : ""}
  </div>`;
}

export const SAID_HEAD = "Find it from what was said";
export const SAID_SAYS = "Type what you remember someone saying, and who said it if you know. Claude searches the web for the video or recording it is in.";
export const SAID_COSTS = `It runs on your own Claude key: Claude’s price for the reading, and a cent each time it searches, ${SAID_SEARCHES} times at most. What it finds is linked, never downloaded.`;
export const SAID_NO_KEY = "This runs on your own Claude key, and there isn’t one on your account.";
export const SAID_ADD_KEY = "Add a key in Settings";
export const SAID_WAIT = "Claude is searching the web. This takes up to a minute.";
export const SAID_NONE = "Claude found nothing on the web that carries it. Try other words, or say who said it.";
export const SAID_GO = "Find it";
export const SAID_AGAIN = "Search again";
export const SAID_USE = "Link it to this shot";
export const SAID_UNHEARD = "Nobody here has listened to these. Open one and hear it before you keep it.";
export const SAID_CLAUDE = "Claude:";
export const saidSpent = (searches: number, usd: number): string => `Claude searched the web ${searches === 1 ? "once" : `${searches} times`}. It cost ${centsSay(usd)} on your key.`;

/** What Scout found and can't listen to: the quote search's cards, with where each is, and no word from him on what is in them. */
export function unheardBlock(projectId: string, at: string, links: readonly Unheard[], quiet: string): string {
  if (!links.length) return "";
  return `<div id="unheard" style="margin:26px 0 0;padding-top:20px;border-top:1px solid ${C.hairline};scroll-margin-top:calc(96px + var(--way-back,0px))">
    <div style="font-size:13px;font-weight:600">${UNHEARD_HEAD}</div>
    <div style="margin-top:6px;font-size:12.5px;line-height:1.5;color:${C.ink70}">${UNHEARD_SAYS}</div>${links
      .map(
        (x) => `<div class="said-found" style="margin-top:12px;padding:12px 14px;border-radius:8px;background:${C.surface}">
        <div data-content style="font-size:${SIZE.secondary};font-weight:600;line-height:1.4;overflow-wrap:anywhere">${esc(x.title)}</div>
        <div data-content style="margin-top:3px;font-size:12.5px;color:${C.ink70};overflow-wrap:anywhere">${esc([x.at, x.who].filter(Boolean).join(" · "))}</div>
        <div style="margin-top:10px;display:flex;gap:14px;align-items:center;flex-wrap:wrap">
          <form method="post" action="/p/${esc(projectId)}/film/link" style="margin:0"><input type="hidden" name="at" value="${esc(at)}"><input type="hidden" name="url" value="${esc(x.url)}"><button type="submit" style="${quiet}">${SAID_USE}</button></form>
          <a href="${esc(x.url)}" target="_blank" rel="noopener" style="font-size:${SIZE.secondary};color:${C.ink};text-decoration:underline">Open it &nearr;</a>
        </div>
      </div>`,
      )
      .join("")}</div>`;
}
const listed = (names: readonly string[]): string => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`);
/** Where he looked, where he couldn't, and what it cost. */
export const scoutBackSays = (r: CameBack): string =>
  [r.asked.length ? `He searched ${listed(r.asked)}.` : "", r.couldnt.length ? `He couldn’t search ${listed(r.couldnt)}, so it could still be there.` : "", r.usd > 0 ? `It cost ${centsSay(r.usd)} on your key.` : ""].filter(Boolean).join(" ");
export const UNHEARD_HEAD = "What Scout found";
export const UNHEARD_SAYS = "Nobody has listened to these. Scout found them and can’t hear what’s in them. Open one and hear it before you keep it.";

/**
 * FIND IT FROM WHAT WAS SAID (src/said-find.ts): the box, and under it the
 * newest search from this shot — being made, its links, none, or why not.
 * Each link is one the search itself returned and has been asked for; the
 * sentence beside it is Claude's and is said to be.
 */
export function saidBlock(projectId: string, at: string, d: NonNullable<NonNullable<ShotPageData["link"]>["said"]>, field: string, button: string, quiet: string, now: number): string {
  const s = d.search, st = s ? saidNow(s, now) : null;
  const small = `display:block;margin:10px 0 5px;font-size:12.5px;color:${C.ink70}`;
  const note = (t: string, alert = false) => `<div data-content role="${alert ? "alert" : "status"}" style="margin-top:12px;font-size:${SIZE.secondary};line-height:1.5;color:${C.ink}">${esc(t)}</div>`;
  const cards =
    s && st?.state === "ready"
      ? `<div style="margin-top:6px;font-size:12.5px;line-height:1.5;color:${C.ink70}">${SAID_UNHEARD}</div>${(s.found ?? [])
          .map(
            (x) => `<div class="said-found" style="margin-top:12px;padding:12px 14px;border-radius:8px;background:${C.surface}">
        <div data-content style="font-size:${SIZE.secondary};font-weight:600;line-height:1.4;overflow-wrap:anywhere">${esc(x.check.title ?? x.title ?? x.url)}</div>
        <div data-content style="margin-top:3px;font-size:12.5px;color:${C.ink70};overflow-wrap:anywhere">${esc([x.check.where, x.check.who].filter(Boolean).join(" · "))}</div>
        <div style="margin-top:8px;font-size:${SIZE.secondary};line-height:1.5;color:${C.ink70}">${SAID_CLAUDE} <span data-content>${esc(x.why)}</span></div>
        ${x.check.state === "unreached" ? `<div data-content style="margin-top:6px;font-size:12.5px;color:${ACCENT.red}">${esc(x.check.says)}</div>` : ""}
        <div style="margin-top:10px;display:flex;gap:14px;align-items:center;flex-wrap:wrap">
          <form method="post" action="/p/${esc(projectId)}/film/link" style="margin:0"><input type="hidden" name="at" value="${esc(at)}"><input type="hidden" name="url" value="${esc(x.url)}"><button type="submit" style="${quiet}">${SAID_USE}</button></form>
          <a href="${esc(x.atS ? atMoment(x.url, x.atS) : x.url)}" target="_blank" rel="noopener" style="font-size:${SIZE.secondary};color:${C.ink};text-decoration:underline">Open it &nearr;</a>
        </div>
      </div>`,
          )
          .join("")}`
      : "";
  const under = !s || !st
    ? ""
    : st.state === "working"
      ? `<div id="said-wait" data-src="/p/${esc(projectId)}/film/shot?at=${encodeURIComponent(at)}" role="status" style="margin-top:12px;font-size:${SIZE.secondary};color:${C.ink70}">${SAID_WAIT}</div>`
      : st.state === "failed"
        ? note(st.why ?? "", true)
        : `${st.state === "none" ? note(SAID_NONE) : cards}${s.searches !== null && s.usd !== null ? `<div data-content style="margin-top:10px;font-size:12.5px;color:${C.ink70}">${esc(saidSpent(s.searches, s.usd))}</div>` : ""}`;
  const head = `<div style="font-size:13px;font-weight:600">${SAID_HEAD}</div>
    <div style="margin-top:6px;font-size:12.5px;line-height:1.5;color:${C.ink70}">${SAID_SAYS}</div>`;
  const wrap = `margin:26px 0 0;padding-top:20px;border-top:1px solid ${C.hairline};scroll-margin-top:calc(96px + var(--way-back,0px))`;
  if (!d.key) return `<div id="said" style="${wrap}">${head}<div style="margin-top:10px;font-size:${SIZE.secondary};line-height:1.5;color:${C.ink}">${SAID_NO_KEY} <a href="/settings#claude-key" style="color:${C.ink};text-decoration:underline">${SAID_ADD_KEY}</a></div></div>`;
  return `<div id="said" style="${wrap}">${head}
    <div style="margin-top:6px;font-size:12.5px;line-height:1.5;color:${C.ink70}">${SAID_COSTS}</div>
    <form method="post" action="/p/${esc(projectId)}/film/said" style="margin:0">
      <input type="hidden" name="at" value="${esc(at)}">
      ${d.problem ? note(d.problem, true) : ""}
      <label for="said-words" style="${small}">What was said, as you remember it</label>
      <textarea id="said-words" name="said" required rows="2" maxlength="${SAID_MAX}" style="${field};resize:vertical">${esc(s?.said ?? "")}</textarea>
      <label for="said-who" style="${small}">Who said it (you can leave this)</label>
      <input id="said-who" name="who" type="text" maxlength="${WHO_MAX}" value="${esc(s?.who ?? "")}" style="${field};max-width:320px">
      <div style="margin-top:14px"><button type="submit" style="${button};background:${C.ink};color:${C.canvas}"${st?.state === "working" ? " disabled" : ""}>${s ? SAID_AGAIN : SAID_GO}</button></div>
    </form>
    ${under}
  </div>`;
}

/**
 * PASTE A LINK — the canvas's: "If you already know where one is, paste the
 * link — it stays at its source." What the shot has now is said first:
 * Scout's find, with the words he checked, or a link of yours, which
 * nobody here has checked. Linked, never downloaded (invariant 9).
 */
function linkForm(projectId: string, at: string, l: NonNullable<ShotPageData["link"]>, field: string, button: string): string {
  const f = l.find;
  const small = `display:block;margin:10px 0 5px;font-size:12.5px;color:${C.ink70}`;
  const now = f
    ? `<div style="margin-top:8px;font-size:${SIZE.secondary};line-height:1.55;color:${C.ink70}">${
        f.quote ? `<span data-content>“${esc(f.quote)}”</span><br>` : ""
      }<span data-content>${esc(findFrom(f))}</span> · <a href="${esc(atMoment(f.url, f.startS))}" target="_blank" rel="noopener" style="color:${C.ink};text-decoration:underline">${isArticle(f.adapter) ? OPEN_ARTICLE : `Open it at <span data-content>${fmt(Math.floor(f.startS))}</span>`} &nearr;</a>${f.terms ? `<br>${LINK_TERMS} <span data-content>${esc(f.terms)}</span>` : ""}${l.originals && f.yours && youtubeId(f.url) ? `<br><a href="/p/${esc(projectId)}/film/originals" style="color:${C.ink70};text-decoration:underline">${ORIG_TO}</a>` : ""}${
        /* What checking the link found (src/link-check.ts): its own sentence, the place's own words in it. */
        f.yours && f.check ? `<br><span data-content style="font-size:12.5px;color:${f.check.state === "there" && f.check.inside !== false ? C.ink70 : ACCENT.red}">${esc(f.check.says)}</span>` : ""
      }</div>`
    : "";
  return `<form id="link" method="post" action="/p/${esc(projectId)}/film/link" style="margin:26px 0 0;padding-top:20px;border-top:1px solid ${C.hairline};scroll-margin-top:calc(96px + var(--way-back,0px))">
    <input type="hidden" name="at" value="${esc(at)}">
    <div style="font-size:13px;font-weight:600">Paste a link</div>
    <div style="margin-top:6px;font-size:12.5px;line-height:1.5;color:${C.ink70}">If you already know where one is, paste the link — it stays at its source.</div>
    ${l.linked ? `<div role="status" style="margin-top:8px;font-size:${SIZE.secondary};color:${C.ink}">Linked at its source. Look at it before you keep it.</div>` : ""}
    ${l.problem ? `<div data-content role="alert" style="margin-top:8px;font-size:${SIZE.secondary};color:${C.ink}">${esc(l.problem)}</div>` : ""}
    ${now}
    <label for="link-url" style="${small}">The link</label>
    <input id="link-url" name="url" type="url" required maxlength="2000" style="${field}">
    <label for="link-when" style="${small}">Where it starts, like 2:13 (you can leave this)</label>
    <input id="link-when" name="when" type="text" inputmode="numeric" maxlength="9" style="${field};max-width:160px">
    <div style="margin-top:14px"><button type="submit" style="${button};background:${C.ink};color:${C.canvas}">Paste a link</button></div>
  </form>`;
}

/**
 * THE CLAIM: whether this line claims something, and what backs it. A form
 * of its own, so backing a claim never touches the shot. What stands now is
 * said first — the receipt, and who checked it, or that nothing backs it.
 */
function claimForm(projectId: string, at: string, c: NonNullable<ShotPageData["claim"]>, field: string, button: string): string {
  const r = c.receipt;
  const mineUrl = r && !r.find ? r.url : "", mineSays = r && !r.find ? r.says : "", mineFrom = r && !r.find ? r.from : "", mineStanding = r && !r.find ? r.standing : undefined;
  const small = `display:block;margin:10px 0 5px;font-size:12.5px;color:${C.ink70}`;
  return `<form id="claim" method="post" action="/p/${esc(projectId)}/film/claim" style="margin:26px 0 0;padding-top:20px;border-top:1px solid ${C.hairline};scroll-margin-top:calc(96px + var(--way-back,0px))">
    <input type="hidden" name="at" value="${esc(at)}">
    <div style="font-size:13px;font-weight:600">Claim</div>
    ${c.problem ? `<div data-content role="alert" style="margin-top:8px;font-size:${SIZE.secondary};color:${C.ink}">${esc(c.problem)}</div>` : ""}
    ${
      c.on
        ? r
          ? `<div style="margin-top:8px;font-size:${SIZE.secondary};line-height:1.55;color:${C.ink70}"><span data-content>“${esc(r.says)}”</span><br>${r.url ? `<a href="${esc(r.url)}" target="_blank" rel="noopener" style="color:${C.ink};text-decoration:underline"><span data-content>${esc(r.from || r.url)}</span> &nearr;</a>` : `<span data-content style="color:${C.ink}">${esc(r.from)}</span>`}<br>${r.standing ? `<span data-standing="${r.standing}" style="font-size:${SIZE.meta};font-weight:600;color:${STANDING_INK[r.standing]}">${STANDING_SAYS[r.standing]}</span><br>` : ""}<span style="font-size:${SIZE.meta};color:${C.ink45}">${receiptSays(r)}</span></div>`
          : `<div style="margin-top:8px;font-size:${SIZE.secondary};color:${C.ink}">Nothing backs this yet.</div>`
        : ""
    }
    <label style="display:flex;gap:10px;align-items:center;margin-top:12px;font-size:${SIZE.secondary};cursor:pointer"><input type="checkbox" name="claim" value="1"${c.on ? " checked" : ""} style="accent-color:${C.ink}">This line claims something</label>
    ${
      c.finds.length
        ? `<div style="${small}">What backs it</div><div style="display:flex;flex-direction:column;gap:2px">${c.finds
            .map(
              (f) => `<label style="display:flex;gap:10px;align-items:flex-start;padding:9px 11px;border-radius:8px;background:#141418;cursor:pointer">
              <input type="radio" name="find" value="${esc(f.id)}"${r?.find === f.id ? " checked" : ""} style="margin:3px 0 0;accent-color:${C.ink}">
              <span style="min-width:0"><span data-content style="display:block;font-size:13px;line-height:1.5">“${esc(f.says)}”</span><span style="display:block;margin-top:2px;font-size:12px;color:${C.ink45}">Scout’s find · <span data-content>${esc(f.from)}</span></span></span>
            </label>`,
            )
            .join("")}
            <label style="display:flex;gap:10px;align-items:center;padding:9px 11px;border-radius:8px;background:#141418;cursor:pointer;font-size:13px"><input type="radio" name="find" value=""${r?.find ? "" : " checked"} style="accent-color:${C.ink}">A source of my own</label></div>`
        : ""
    }
    <label for="claim-url" style="${small}">The source, as a link if it has one</label>
    <input id="claim-url" name="url" type="url" maxlength="2000" value="${esc(mineUrl)}" style="${field}">
    <label for="claim-says" style="${small}">The words in it that back the line</label>
    <input id="claim-says" name="says" type="text" maxlength="600" value="${esc(mineSays)}" style="${field}">
    <label for="claim-from" style="${small}">Who or what it is</label>
    <input id="claim-from" name="from" type="text" maxlength="200" value="${esc(mineFrom)}" style="${field}">
    <label for="claim-standing" style="${small}">What kind of source it is</label>
    <select id="claim-standing" name="standing" style="${field}">
      <option value=""${mineStanding ? "" : " selected"}>Not said</option>
      ${STANDINGS.map((k) => `<option value="${k}"${mineStanding === k ? " selected" : ""}>${STANDING_ASKS[k]}</option>`).join("")}
    </select>
    <div style="margin-top:14px"><button type="submit" style="${button};background:${C.ink};color:${C.canvas}">Save the claim</button></div>
  </form>`;
}

/**
 * ON TOP, AND IN AND OUT — the canvas's panel of that name, the three of its
 * choices the film-wide rules decide: the credit line, captions, and how
 * the shot comes in. "Defaults come from Rules; change any of them here, for
 * this shot." Each shows what the shot does now; change it and the shot
 * keeps its own choice whatever the rule does afterwards.
 *
 * A box that isn't ticked isn't posted, so each comes with what the page
 * showed (`_was`), and only a change is written. Not offered: the canvas's
 * words on top, name strap and you in a corner (nothing draws them), fade up
 * and dip to black, and going out (the player and the render only come in).
 */
const MUSIC_PICK: ReadonlyArray<[MusicHere, string]> = [["plain", "As the video has it"], ["up", "Up on this shot"], ["down", "Down on this shot"], ["none", "None on this shot"], ["out", "Stops dead before this shot"], ["hold", "Hold music from here, to the end of the section"], ["film", "Back to the video’s own from here"]];
function onTop(d: ShotPageData, head: string): string {
  const wide = d.wide;
  if (!wide) return "";
  const b = d.section.blocks[d.i];
  const own = b.own ?? {};
  const found = b.picture.kind === "found" || b.picture.kind === "archive";
  const mine = "this shot’s own choice";
  const box = (name: string, label: string, on: boolean, from: string) =>
    `<label style="display:flex;gap:10px;align-items:center;padding:8px 11px;border-radius:8px;background:#141418;cursor:pointer">
      <input type="checkbox" name="${name}" value="1"${on ? " checked" : ""} style="margin:0;accent-color:${C.ink}"><input type="hidden" name="${name}_was" value="${on ? 1 : 0}">
      <span style="font-size:13px">${label}</span><span data-content style="font-size:11.5px;color:${C.ink45}">${from}</span>
    </label>`;
  const credit = found
    ? box("credit", "Credit line", own.credit ?? wide.credits, own.credit !== undefined ? mine : wide.credits ? "from a rule — every found shot is credited" : "the rule is off")
    : `<div style="display:flex;gap:10px;align-items:center;padding:8px 11px;border-radius:8px;background:#141418;opacity:.55"><span style="font-size:13px">Credit line</span><span style="font-size:11.5px;color:${C.ink45}">only on found shots</span></div>`;
  const captions =
    b.sound.mode === "vo"
      ? box("captions", "Captions", own.captions ?? wide.captions, own.captions !== undefined ? mine : wide.captions ? "from a rule — every spoken line" : "the spoken words, as they’re said")
      : "";
  const tin: Tin = own.tin ?? (d.i === 0 && wide.dissolve ? "dissolve" : "cut");
  const way = (id: Tin, label: string) =>
    `<label style="display:inline-flex;gap:6px;align-items:center;font-size:12px;padding:5px 10px;border-radius:99px;box-shadow:inset 0 0 0 1px rgba(236,236,241,0.2);cursor:pointer"><input type="radio" name="tin" value="${id}"${id === tin ? " checked" : ""} style="margin:0;accent-color:${C.ink}">${label}</label>`;
  return `<div id="on-top" style="${head}"><span style="font-size:13px;font-weight:600">On top, and in and out</span></div>
      <div style="margin-top:6px;font-size:11.5px;color:${C.ink45}">Defaults come from Rules; change any of them here, for this shot.</div>
      <div style="margin-top:8px;display:flex;flex-direction:column;gap:2px">${credit}${captions}</div>
      <div style="margin-top:10px;display:flex;gap:8px;align-items:center;flex-wrap:wrap"><span style="width:72px;font-size:12px;color:rgba(236,236,241,0.6)">Coming in</span>${way("cut", "Cut")}${way("dissolve", "Dissolve")}<input type="hidden" name="tin_was" value="${tin}">${own.tin !== undefined ? `<span style="font-size:11.5px;color:${C.ink45}">${mine}</span>` : ""}</div>
      <div style="margin-top:10px;display:flex;gap:8px;align-items:center;flex-wrap:wrap"><label for="shot-music" style="width:72px;font-size:12px;color:rgba(236,236,241,0.6)">Music</label><select id="shot-music" name="music" style="font-family:inherit;font-size:12.5px;padding:6px 9px;border-radius:7px;border:1px solid ${C.hairline};background:#141418;color:${C.ink};max-width:100%">${MUSIC_PICK.map(([k, says]) => `<option value="${k}"${(own.music ?? "plain") === k ? " selected" : ""}>${says}</option>`).join("")}</select><input type="hidden" name="music_was" value="${own.music ?? "plain"}"></div>${
        /* What crosses this shot's cuts (src/film-joins.ts), a sentence each, and where it comes from. */
        d.joins?.length ? `<div data-joins style="margin-top:8px;font-size:12px;line-height:1.55;color:${C.ink70}">${d.joins.map((j) => `<div data-content>${esc(j)}</div>`).join("")}<div style="font-size:11.5px;color:${C.ink45}">${JOINS_FROM}</div></div>` : ""
      }`;
}

/** Where the joins come from, and where they switch off. */
export const JOINS_FROM = "From a rule: smooth the cuts. It switches off under Rules.";

/**
 * A GENERATED SHOT NOT MADE YET: who would make it and what it costs, and
 * the one button — the canvas's "Generate it". While it is being made, the
 * canvas's own sentence for that. A form of its own, so making the picture
 * never touches the rest of the shot. When nobody can make it (no paid plan
 * and no key, or the month's limit reached) it says which, and has no button.
 */
function genForm(projectId: string, at: string, dur: number, g: NonNullable<ShotPageData["gen"]>, button: string, look: Look): string {
  if (g.busy) {
    /* The canvas's line names the style it is being made in; Drawn is its own word for the first. */
    return `<div id="gen" role="status" style="margin-top:12px;font-size:${SIZE.secondary};line-height:1.6;color:${C.ink70}">Generating in <span data-content>${look}</span> style, <span data-content>${dur}</span> seconds. It will be labelled as generated wherever it plays.</div>`;
  }
  return `<form id="gen" method="post" action="/p/${esc(projectId)}/film/shot/make" style="margin:12px 0 0;display:flex;gap:12px;align-items:center;flex-wrap:wrap;scroll-margin-top:calc(96px + var(--way-back,0px))">
    <input type="hidden" name="at" value="${esc(at)}">
    ${g.can ? `<button type="submit" style="${button};background:${C.ink};color:${C.canvas}">Generate it${g.price ? ` <span data-content>· ${esc(g.price)}</span>` : ""}</button>` : ""}
    <span data-content style="flex:1;min-width:200px;font-size:12.5px;line-height:1.5;color:${C.ink70}">${esc(g.why ?? g.says)}</span>
  </form>`;
}

/**
 * THE CAMERA — the canvas's five moves on a still, for a generated shot.
 * Saved with the rest of the shot. A punch lands on a point: once the
 * picture is made, clicking it sets the point (and chooses the punch), as in
 * the canvas — "Click the picture where the punch-in should land." Without
 * a click it lands on the middle.
 */
function shapeForm(b: ComputedBlock, head: string): string {
  const now: Shape = b.shape === "globe" ? "globe" : "flat";
  return `<div id="shape" style="${head}"><span style="font-size:13px;font-weight:600">Shown as</span></div>
      <div style="margin-top:8px;display:flex;flex-direction:column;gap:2px">${SHAPES.map(
        (id) => `<label style="display:flex;gap:10px;align-items:flex-start;padding:9px 11px;border-radius:8px;background:#141418;cursor:pointer">
        <input type="radio" name="shape" value="${id}"${id === now ? " checked" : ""} style="margin:3px 0 0;accent-color:${C.ink}">
        <span style="min-width:0"><span style="display:block;font-size:13px;font-weight:600">${SHAPE_TEXT[id].name}</span><span style="display:block;margin-top:2px;font-size:12px;line-height:1.5;color:${C.ink45}">${SHAPE_TEXT[id].line}</span></span>
      </label>`,
      ).join("")}</div>`;
}

/**
 * ITS LOOK — the canvas's "Style" on a generated shot: its five, and
 * Photoreal (src/picture-look.ts, decision 210). The one marked is the shot's own, or the
 * film's until it has one; saving a different one makes it the shot's own.
 * A picture already made keeps the look it was made in, and the page says
 * so when that isn't the look the next one will be made in.
 */
function lookForm(b: ComputedBlock, film: Look, made: ShotPicture | null, head: string): string {
  const now = b.look ?? film, was = made ? made.look ?? LOOK_DEFAULT : null;
  const chip = (id: Look) =>
    `<label style="display:inline-flex;gap:6px;align-items:center;font-size:12px;padding:5px 10px;border-radius:99px;box-shadow:inset 0 0 0 1px rgba(236,236,241,0.2);cursor:pointer"><input type="radio" name="look" value="${id}"${id === now ? " checked" : ""} style="margin:0;accent-color:${C.ink}">${LOOK_NAME[id]}</label>`;
  return `<div id="look" style="${head}"><span style="font-size:13px;font-weight:600">Style</span></div>
      <div style="margin-top:8px;display:flex;gap:8px;align-items:center;flex-wrap:wrap">${LOOKS.map(chip).join("")}</div>
      <input type="hidden" name="look_was" value="${film}">
      ${was && was !== now ? `<div data-content style="margin-top:6px;font-size:11.5px;color:${C.ink45}">This picture is ${LOOK_NAME[was]}. The next one made for this shot will be ${LOOK_NAME[now]}.</div>` : ""}`;
}

function cameraForm(b: ComputedBlock, made: boolean, head: string, projectId: string, depth: DepthNow | null, quiet: string, flat = false, rest: CameraMove = "in"): string {
  /* A photo of the person's own (`flat`) has no depth read, so it is offered the moves that need none; one left over from another picture reads as the slow push the shot does. */
  /* What it does with no camera of its own: the slow push, or for a photo the film's rule (`rest`). */
  const set = b.camera?.move ?? rest;
  const now = flat && needsDepth(set) ? "in" : set;
  /* "Read it" is a photo's: a page or a screenshot the person brought (src/film-player.ts, READ_BAND). */
  const moves: readonly CameraMove[] = flat ? CAMERA_MOVES.filter((m) => !needsDepth(m)) : CAMERA_MOVES.filter((m) => m !== "read");
  /* Where the picture's depth stands, said only when the shot's camera needs it: being read, or not read and why, with the way to ask again. Read is said by the shot moving. */
  const again = (label: string) => `<button type="submit" formaction="/p/${esc(projectId)}/film/shot/depth" formnovalidate style="${quiet};padding:6px 12px">${label}</button>`;
  const state = !made || !depth || !needsDepth(now) || depth.state === "read"
    ? ""
    : depth.state === "reading"
    ? `<div id="depth-reading" role="status" style="margin-top:10px;font-size:12.5px;line-height:1.5;color:${C.ink70}">Reading how deep the picture is. ${DEPTH_UNTIL}</div>`
    : `<div id="depth-not" role="status" style="margin-top:10px;display:flex;gap:10px;align-items:center;flex-wrap:wrap;font-size:12.5px;line-height:1.5;color:${C.ink70}"><span data-content style="flex:1;min-width:200px">${esc(depth.state === "failed" ? depth.why : "The picture’s depth hasn’t been read.")} ${DEPTH_UNTIL}</span>${again(depth.state === "failed" ? "Read it again" : "Read its depth")}</div>`;
  const chip = (id: CameraMove) =>
    `<label style="display:inline-flex;gap:6px;align-items:center;font-size:12px;padding:5px 10px;border-radius:99px;box-shadow:inset 0 0 0 1px rgba(236,236,241,0.2);cursor:pointer"><input type="radio" name="move" value="${id}"${id === now ? " checked" : ""} style="margin:0;accent-color:${C.ink}">${MOVE_TEXT[id]}</label>`;
  return `<div id="camera" style="${head}"><span style="font-size:13px;font-weight:600">Camera</span></div>
      <div style="margin-top:8px;display:flex;gap:8px;align-items:center;flex-wrap:wrap">${moves.map(chip).join("")}</div>
      <input type="hidden" name="move_was" value="${rest}">
      <input type="hidden" id="shot-fx" name="focus_x" value="${b.camera?.focus ? b.camera.focus.x : ""}"><input type="hidden" id="shot-fy" name="focus_y" value="${b.camera?.focus ? b.camera.focus.y : ""}">
      ${made ? `<div style="margin-top:6px;font-size:11.5px;color:${C.ink45}">Click the picture where the punch-in should land.${flat ? ` <span>${READ_HINT}</span>` : " <span>A rack focus ends up sharp there too.</span>"} <span>A pull back starts there, and a photo on a table is lit and sharpest there.</span></div>` : ""}
      ${flat ? "" : `<div style="margin-top:4px;font-size:11.5px;color:${C.ink45}">${DEPTH_LINE}</div>`}
      ${state}`;
}

/**
 * The page's one piece of script: a click on the made picture is where a
 * punch lands — or, when rack focus is the move chosen, where the focus ends
 * up. And while the picture's depth is being read the page asks again every
 * few seconds, unless something on it has been typed or chosen, which a
 * reload would throw away. No backticks, nothing interpolated.
 */
const FOCUS_SCRIPT = `<script>
(function () {
  var img = document.querySelector(".shot-made"), fx = document.getElementById("shot-fx"), fy = document.getElementById("shot-fy"), dot = document.getElementById("shot-dot");
  if (!img || !fx || !fy || !dot) return;
  img.style.cursor = "crosshair";
  img.addEventListener("click", function (e) {
    var r = img.getBoundingClientRect();
    var x = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), y = Math.max(0, Math.min(1, (e.clientY - r.top) / r.height));
    fx.value = x.toFixed(3); fy.value = y.toFixed(3);
    var rack = document.querySelector('input[name="move"][value="rack"]');
    var read = document.querySelector('input[name="move"][value="read"]');
    var punch = document.querySelector('input[name="move"][value="punch"]');
    var reveal = document.querySelector('input[name="move"][value="reveal"]');
    var table = document.querySelector('input[name="move"][value="table"]');
    if (!(table && table.checked) && !(rack && rack.checked) && !(read && read.checked) && !(reveal && reveal.checked) && punch) punch.checked = true;
    dot.hidden = false; dot.style.left = (x * 100) + "%"; dot.style.top = (y * 100) + "%";
  });
})();
(function () {
  if (!document.getElementById("depth-reading")) return;
  var touched = false;
  document.addEventListener("input", function () { touched = true; });
  document.addEventListener("change", function () { touched = true; });
  setTimeout(function () { if (!touched) location.reload(); }, 4000);
})();
</script>`;

/** The canvas's note beside Length: how long the film is, and how that stands against what was asked for. */
export function lengthNote(film: Pick<ComputedFilm, "totalS" | "overS">): string {
  const target = film.totalS - film.overS;
  return `The video is ${fmt(film.totalS)}${film.overS > 0 ? `, ${fmt(film.overS)} over the ${fmt(target)} you asked for` : film.overS < 0 ? `, ${fmt(-film.overS)} under ${fmt(target)}` : ""}.`;
}

/** What the page says after a drawing's words were changed by hand, and when they couldn't be. */
export const REWORDED = "The drawing has your words now. The one before is kept.";
export const NOT_REWORDED = "A drawing needs at least one word, and each has to fit where it’s drawn. Nothing was changed.";

/**
 * THE DRAWING'S WORDS (the canvas's editor for a design: its name, then a
 * box for each thing it draws, under the canvas's own labels). Shown on a
 * drawn shot once Sketch has drawn it. Saved with the rest of the shot; the
 * drawing it replaces is kept among the shot's versions
 * (src/film-drawings.ts, `rewordDrawing`).
 */
/** The three designs a person chooses for a drawn shot (src/film-drawings.ts, HAND_DESIGNS), in the canvas's names and lines. */
export const DRAW_AS = "Or draw it as";
export const DRAW_AS_SAYS = "Drawn now from the shot’s own words, free. Change the words after.";
export const HAND_NAMES: Record<HandDesign, { name: string; line: string }> = {
  receipt: { name: "Receipt", line: "The claim, its source and what backs it — on screen." },
  compare: { name: "Side by side", line: "Two pictures next to each other." },
  captions: { name: "Just the words", line: "The spoken words, big, on black, as they’re said. Nothing else." },
};
/** Said when a receipt on screen no longer says what backs its claim. */
const VERDICT_SAYS: Record<string, string> = { checked: "Checked", single: "One source", unsourced: "Nothing backs this" };
export const staleSays = (st: { says: string; now: string }): string =>
  `The receipt on this shot says “${VERDICT_SAYS[st.says] ?? st.says}”. The claim now has “${VERDICT_SAYS[st.now] ?? st.now}”. Draw it as a receipt again to bring it up to date.`;

/**
 * "Or draw it as": three buttons that send the shot's form to the design
 * route (they are in the shot's form, and a form can't hold a form), so
 * the shot is drawn at once in that design. Under them, when the shot's
 * receipt has gone out of date, the line that says so (invariant 4: what
 * is on screen about a claim has to be what backs it).
 */
function drawAs(projectId: string, quiet: string, drawn: Drawing | null, receipt: Receipt | null, head: string): string {
  const stale = receiptStale(drawn, receipt);
  return `<div id="draw-as" style="${head};scroll-margin-top:calc(96px + var(--way-back,0px))"><span style="font-size:12.5px;color:${C.ink70}">${DRAW_AS}</span></div>
    <div style="margin-top:8px;display:flex;gap:8px;flex-wrap:wrap">${HAND_DESIGNS.map(
      (id) => `<button type="submit" formmethod="post" formaction="/p/${esc(projectId)}/film/shot/design" formnovalidate name="design" value="${id}" title="${esc(HAND_NAMES[id].line)}" style="${quiet}${drawn?.design === id ? `;box-shadow:inset 0 0 0 1.5px ${C.ink}` : ""}">${HAND_NAMES[id].name}</button>`,
    ).join("")}</div>
    <div style="margin-top:6px;font-size:11.5px;color:rgba(236,236,241,0.6)">${DRAW_AS_SAYS}</div>
    ${stale ? `<div data-content class="receipt-stale" style="margin-top:8px;font-size:${SIZE.secondary};line-height:1.55;color:${ACCENT.red}">${esc(staleSays(stale))}</div>` : ""}`;
}

/** What isn't on a map, and how to put it there. */
export const offMap = (off: string[]): string => `Not on the map, because it couldn’t be found: ${off.join(", ")}. For a town, add the state or country it’s in, or where it is, like “Dalhart = 36.06, -102.52”.`;
function wordsForm(drawing: FilmDrawing, field: string, head: string): string {
  const dz = DESIGNS[drawing.drawing!.design], off = notOnMap(drawing.drawing!);
  return `<div id="words" style="${head};scroll-margin-top:calc(96px + var(--way-back,0px))"><span style="font-size:11.5px;color:rgba(236,236,241,0.6)">Design</span><span data-content style="font-size:12.5px;font-weight:600">${esc(dz.name)}</span></div>
    <input type="hidden" name="words_of" value="${esc(drawing.id)}">
    <div style="margin-top:8px;display:flex;flex-direction:column;gap:9px">${dz.fields
      .map((f) => {
        const v = drawing.drawing!.words[f.id] ?? "";
        return `<label style="display:block"><span style="display:block;font-size:11.5px;color:rgba(236,236,241,0.6);margin-bottom:4px">${esc(f.label)}</span>${
          f.long
            ? `<textarea name="w_${esc(f.id)}" rows="3" maxlength="${LONG_FIELD_MAX}" style="${field};resize:vertical">${esc(v)}</textarea>`
            : `<input name="w_${esc(f.id)}" type="text" maxlength="${FIELD_MAX}" value="${esc(v)}" style="${field}">`
        }</label>`;
      })
      .join("")}</div>
    ${off.length ? `<div data-content role="status" style="margin-top:8px;font-size:${SIZE.meta};line-height:1.5;color:${C.ink}">${esc(offMap(off))}</div>` : ""}
    <div style="margin-top:8px;font-size:11.5px;color:rgba(236,236,241,0.6)">Drawn in code — redraws free, every time.</div>`;
}

/** What the page says about a clip, before one is there and once it is. */
export const CLIP_SAYS = "It plays as this shot’s picture, from its start, for as long as the shot runs.";
/** The same, for a clip that starts part-way in. */
export const clipSaysFrom = (fromMs: number): string => (fromMs > 0 ? `It plays as this shot’s picture, from ${clipStartText(fromMs)} in, for as long as the shot runs.` : CLIP_SAYS);
/** The button that takes the start from where the clip is playing. */
export const CLIP_HERE = "Start here";
/** The label on the box where the start is typed. */
export const CLIP_START = "Start at";
/** The same pair for where the clip stops, which is the shot's length (src/film-clips.ts, clipEndSecs). */
export const CLIP_END = "End at";
export const CLIP_END_HERE = "End here";
export const CLIP_END_SAYS = "This sets the shot’s length, to the nearest second.";
/** Said when the shot is longer than what is left of the clip. */
export const clipShortSays = (durMs: number): string => `The clip ends at ${clipWhen(durMs)}, before the shot does. Its last frame holds until the cut.`;
/** Whose sound the shot has while a clip is on it, and the button that changes it (the canvas's "Use its own sound"). */
export const CLIP_QUIET = "Its own sound is off: your line plays over it, or silence.";
export const CLIP_HEARD = "You hear the clip’s own sound on this shot. Your line isn’t played here and doesn’t need recording.";
/** Where it is cut, when that is by the words of its line (src/clip-words.ts): said, since the times below aren't the ones it was given. */
export const CLIP_UNHEARD = "The words of this line weren’t found in the clip’s sound, so it plays the times it was given. If the line isn’t word for word what is said, put it right in the script and it is looked for again.";
export const CLIP_GUESS = "The words to hear again haven’t been found in the clip’s sound yet, so it plays about where they should be, with a little either side.";
export function clipCutSays(clip: Pick<FilmClip, "words" | "unheard" | "fromMs">, line: string | undefined): string {
  if (clip.words?.guess) return CLIP_GUESS;
  if (clip.unheard) return CLIP_UNHEARD;
  const said = (line ?? "").replace(/\[[^\]]*\]/g, " ").replace(/[“”"]/g, "").split(/\s+/).filter((w) => /[\p{L}\d]/u.test(w)), w = clip.words;
  if (!w || said.length < 2) return "";
  const bare = (t: string): string => t.replace(/^[^\p{L}\d$]+|[^\p{L}\d%]+$/gu, "");
  const ends = w.hand ? "It stops where you said." : `It stops right after “${bare(said.at(-1)!)}”${w.mid ? ", between that word and the next one they say" : ""}.`;
  return `It is cut on its words. It starts on “${bare(said[0])}”. ${ends}`;
}
/** A clip that is stopped (decision 108), and the button that stops one or lets it go. */
export const CLIP_FROZEN = "It is stopped on the last frame of the clip before it. The colour goes out of it and it moves in slowly while you talk.";
/** Face Lock on a shot's clips (src/face-lock.ts, decision 114). */
export const FACE_ON = "Lock their face", FACE_OFF = "Turn Face Lock off";
export const BEST_ON = "Find the best of their face", BEST_OFF = "Start them where they were", BEST_NEXT = "Try the next best";
export const BEST_SAYS = "Starts each clip where they face you with their eyes open, instead of on a blink.";
/** How it went, in a sentence. */
export function bestSays(best: readonly BestOn[]): string {
  const looking = best.filter((b) => b.of === null).length, none = best.filter((b) => b.of === 0).length;
  return [looking ? "Their best moments are being looked for, and this page shows them the next time you open it." : `${best.length === 1 ? "It starts" : "They start"} where they face you with their eyes open.`, none && !looking ? `${none === best.length ? "No face was found" : `No face was found in ${none} of them`}, so ${none === 1 ? "it starts" : "they start"} where the script says.` : ""].filter((x, i) => x && (i || none !== best.length || looking)).join(" ");
}
/** A press for a clip's next best, inside a form that says which shot it is on. */
const nextBest = (projectId: string, b: BestOn | undefined, quiet: string): string => (b?.of && b.of > 1 ? `<button type="submit" formaction="/p/${esc(projectId)}/film/shot/clip/best" name="next" value="${b.cut}:${(b.n % b.of) + 1}" style="${quiet}">${BEST_NEXT}</button>` : "");
export const FACE_SAYS = "Keeps their eyes on one point while they move. Do it on two shots in a row and the next face lands on the same point.";
/** A line cut in to answer what was just said (decision 116). */
export const CUT_IN = "Make it a cut-in", CUT_IN_OFF = "Play it as a plain clip", CUT_IN_SAYS = "It answers the line before it: in on the last word with the music out, and straight back to you.";
/** What a shot is called on the shelf until somebody says: the line said in it, or what it shows. */
const keptName = (b: { sound: { mode: string; said?: string }; picture: { what: string } }, c: FilmClip): string => ((b.sound.mode === "sync" ? b.sound.said : "") || (b.picture.what !== c.stock?.credit ? b.picture.what : "")).replace(/["“”\[\]|]/g, "").replace(/\s+/g, " ").trim().slice(0, 48).trim();
/** Clips under one line, together or in turn (decision 119). */
export const BESIDE_ON = "Put them side by side", BESIDE_OFF = "Show them one after another", SWING_ON = "Swing between them", OLD_ON = "Put them on old screens";
export const CLIP_FREEZE = "Freeze it", CLIP_UNFREEZE = "Let it play";
export const CLIP_SOUND_ON = "Use its own sound";
export const CLIP_SOUND_OFF = "Use my line instead";
export const CLIP_LIMIT = "A video file, up to 95 MB, or a photo.";
/** What a shot can be heard as, and what the page says under the two that aren't a line. */
export const HEAR_TEXT = { line: "Your line", music: "No voice", silence: "Silence" } as const;
export const HEAR_SAYS = {
  music: "The video’s music carries this shot. The track is under Rules.",
  silence: "Nothing is heard on this shot, music included.",
} as const;
/** What the page says about a photo on a shot. */
export const PHOTO_SAYS = "It’s this shot’s picture for as long as the shot runs. How it moves is under Camera.";
/** On a shot of footage from somewhere else, before a file is there: what bringing one does, and whose say it rests on. */
export const CLIP_FOUND_SAYS = "If you have this footage as a file you’re allowed to use, upload it and it plays on this shot. Nothing is downloaded for you. Where the shot has a credit, the credit stays.";
const CLIP_HEAD: Record<string, string> = { you: "You, on camera", archive: "Your archive", found: "The footage itself", wanted: "The footage itself" };

/**
 * A CLIP OF YOUR OWN ON THIS SHOT (src/film-clips.ts) — the canvas's way for
 * a shot of you ("Upload a take") and a shot from your archive ("Upload a
 * clip"). Before there is one: the button and what it will do. Once there
 * is: the clip itself, a way to put another in its place, and a way to take
 * it off. The upload is the page's script (src/ui/client.ts, ".clip-file").
 */
/** What the list of moments says when it has nothing to show. */
export const NO_FOOTAGE = "Nothing in your footage yet. Add a video from the front door and its moments can be used here.";
export const NO_MATCH = "Nothing in your footage says that. Try other words.";

/**
 * FROM YOUR FOOTAGE: moments of footage already read, offered for this shot
 * (src/film-clips.ts, `matchMoments`). The ones whose words match the shot's
 * come first, the shot's own choices at their head and tagged (the ones To
 * do offered, by meaning and by words); the box looks for anything else. "Use this" puts the moment on
 * the shot, playing from where the moment starts.
 */
export const FITS_TAG = "Fits this shot";
function momentList(projectId: string, at: string, m: { list: ClipMoment[]; q: string; any: boolean; fits?: number }, field: string, quiet: string): string {
  const rows = m.list
    .map(
      (x, n) => `<form method="post" action="/p/${esc(projectId)}/film/shot/clip/moment" style="margin:0;display:flex;gap:12px;align-items:baseline;padding:9px 11px;border-radius:8px;background:${C.surface}">
        <input type="hidden" name="at" value="${esc(at)}"><input type="hidden" name="moment" value="${esc(x.id)}">
        <span data-content style="flex:none;font-size:${SIZE.meta};font-family:${FONT.mono};color:${C.ink45};white-space:nowrap">${esc(clipWhen(x.start_ms))}</span>
        <span style="flex:1 1 200px;min-width:0">
          <span data-content style="display:block;font-size:${SIZE.secondary};line-height:1.5;color:${C.ink70}">${esc(x.quote.length > 180 ? x.quote.slice(0, 177).replace(/\s+\S*$/, "") + "…" : x.quote)}</span>
          <span style="display:block;margin-top:2px;font-size:${SIZE.meta};color:${C.ink45}">${n < (m.fits ?? 0) ? `<span style="font-weight:600;color:${ACCENT.green}">${FITS_TAG}</span> ` : ""}<span data-content>${esc(x.source_title)}</span></span>
        </span>
        <button type="submit" style="${quiet};flex:none">Use this</button>
      </form>`,
    )
    .join("");
  return `<div id="footage" style="margin-top:16px;scroll-margin-top:calc(96px + var(--way-back,0px))">
    <div style="font-size:${SIZE.secondary};font-weight:600">From your footage</div>
    ${
      m.any
        ? `<form method="get" action="/p/${esc(projectId)}/film/shot" style="margin:8px 0 0;display:flex;gap:8px;flex-wrap:wrap">
             <input type="hidden" name="at" value="${esc(at)}">
             <input name="q" type="search" value="${esc(m.q)}" placeholder="Search your footage" aria-label="Search your footage" style="${field};flex:1 1 220px;min-width:0">
             <button type="submit" style="${quiet}">Search</button>
           </form>
           ${rows ? `<div style="margin-top:8px;display:flex;flex-direction:column;gap:6px">${rows}</div>` : m.q ? `<div style="margin-top:8px;font-size:${SIZE.secondary};color:${C.ink45}">${NO_MATCH}</div>` : ""}`
        : `<div style="margin-top:6px;font-size:${SIZE.secondary};line-height:1.6;color:${C.ink45}">${NO_FOOTAGE}</div>`
    }
  </div>`;
}

/**
 * The one player's bar (client.ts, wirePlayer) under a shot's clip: play,
 * the time, a track to drag, as on a source's page. In the clip's own
 * wrapper, so the bar is wired to this video and no other on the page.
 */
export function clipBar(length: string): string {
  return `<div class="player" style="margin-top:8px;display:flex;align-items:center;gap:9px;padding:6px 8px;border-radius:${RADIUS.card};background:${C.surface}">
    <button type="button" class="pl-play" aria-label="Play" style="flex:none;display:grid;place-items:center;width:26px;height:26px;border-radius:${RADIUS.button};background:transparent;border:none;cursor:pointer">
      <span class="pl-i-play" style="display:grid">${iconPlay(12, C.ink)}</span>
      <span class="pl-i-pause" hidden>${iconPause(12, C.ink)}</span>
    </button>
    <span class="pl-now" data-content style="flex:none;font-size:${SIZE.meta};font-family:${FONT.mono};color:${C.ink45};font-variant-numeric:tabular-nums">0:00</span>
    <div class="pl-track" role="slider" tabindex="0" aria-label="Position" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" style="position:relative;flex:1 1 60px;min-width:min(50px,100%);height:16px;cursor:pointer;touch-action:none">
      <div style="position:absolute;left:0;right:0;top:7px;height:2px;background:rgba(255,255,255,0.10)"></div>
      <div class="pl-buffer" style="position:absolute;left:0;top:7px;width:0;height:2px;background:rgba(255,255,255,0.18)"></div>
      <div class="pl-played" style="position:absolute;left:0;top:7px;width:0;height:2px;background:${C.ink}"></div>
      <div class="pl-knob" style="position:absolute;left:0;top:4px;width:8px;height:8px;margin-left:-4px;border-radius:50%;background:${C.ink}"></div>
    </div>
    <span class="pl-dur" data-content style="flex:none;font-size:${SIZE.meta};font-family:${FONT.mono};color:${C.ink45};font-variant-numeric:tabular-nums">${esc(length)}</span>
  </div>`;
}

/** What the strip says where several clips run under one line (decision 99). */
const besideSay = (n: number): string => `${n} clips are on at once under this line, for all of it.`;
const cutsSay = (n: number, secs: number): string => (n === 1 ? "One of the clips under this line is in." : `${n} clips run under this line, in this order, about ${Math.max(1, Math.round(secs / n))} seconds each.`);
function clipForm(projectId: string, at: string, kind: string, clip: FilmClip | null, quiet: string, moments = "", shotS = 0, stills: FilmClip[] = [], montage = false, line?: string, faces?: ReadonlyArray<LockWhy | "on">, keep = "", /** A line's clips on at once, or one after another. Null when they can't be. */ beside: boolean | null = null, /** The clips that start on the best moment of their face. */ best?: readonly BestOn[], /** Its photo is being looked at now (src/photo-frame.ts). */ framing = false, /** Words to be found on it, and whether they were (src/page-words.ts). */ page?: { say: string | null; there: boolean | null }): string {
  const under = clip?.cut !== undefined;
  /* More than one still on the shot: all of them, in the order a montage cuts through them, each with its own way off. */
  const strip =
    stills.length >= (under ? 1 : 2)
      ? `<div id="stills" style="margin-top:12px">
        <div data-content style="font-size:${SIZE.meta};line-height:1.5;color:${C.ink45}">${esc(under ? (beside ? besideSay(stills.length) : cutsSay(stills.length, shotS)) : stillsSay(stills.length, montage, stills.filter((x) => !isPhoto(x)).length))}</div>
        <div style="margin-top:8px;display:flex;gap:8px;flex-wrap:wrap">${stills
          .map(
            (s, k) => `<form method="post" action="/p/${esc(projectId)}/film/shot/clip/off" style="margin:0;display:flex;flex-direction:column;gap:5px;width:112px">
            <input type="hidden" name="at" value="${esc(at)}"><input type="hidden" name="clip" value="${esc(s.id)}">
            ${
              /* A video in the strip shows the frame it comes in on. */
              isPhoto(s)
                ? `<img alt="" src="${esc(clipSrc(s))}" style="display:block;width:112px;aspect-ratio:16/10;object-fit:cover;border-radius:6px;background:#000">`
                : `<video muted playsinline preload="none" data-thumb="${esc(clipSrc(s))}#t=${(Math.max(0, s.fromMs) / 1000).toFixed(s.picked ? 3 : 1)}" style="display:block;width:112px;aspect-ratio:16/10;object-fit:cover;border-radius:6px;background:#000"></video>`
            }
            <span data-content style="font-size:${SIZE.meta};color:${C.ink45};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${k + 1}${s.stock ? ` · ${esc(s.stock.credit)}` : ""}</span>
            <span style="display:flex;gap:4px">${
              /* Its place in the order: the ends have one way to go, and only that one is offered. Clips under one line are in the script's order. */
              under ? "" : (k > 0 ? `<button type="submit" formaction="/p/${esc(projectId)}/film/shot/clip/move" name="to" value="earlier" aria-label="Move picture ${k + 1} earlier" style="${quiet};flex:1;padding:4px 0">${STILL_EARLIER}</button>` : "") +
              (k < stills.length - 1 ? `<button type="submit" formaction="/p/${esc(projectId)}/film/shot/clip/move" name="to" value="later" aria-label="Move picture ${k + 1} later" style="${quiet};flex:1;padding:4px 0">${STILL_LATER}</button>` : "")
            }</span>
            ${nextBest(projectId, best?.find((b) => b.cut === (s.cut ?? 0)), `${quiet};padding:4px 0`)}
            <button type="submit" style="${quiet};padding:4px 8px">Take it off</button>
          </form>`,
          )
          .join("")}</div>
      </div>`
      : "";
  const ask = CLIP_ASK[kind] ?? "Upload a clip";
  const pick = (label: string) =>
    `<label style="${quiet};display:inline-block;cursor:pointer">${label}<input class="clip-file" type="file" accept="video/mp4,video/quicktime,video/webm" data-project="${esc(projectId)}" data-at="${esc(at)}" hidden></label>`;
  /* A photo: the same upload, a picture instead of a video (the canvas's "Upload a photo"). The page makes a small copy of it first. */
  const still = (label: string) =>
    `<label style="${quiet};display:inline-block;cursor:pointer">${label}<input class="clip-file" type="file" accept="image/jpeg,image/png,image/webp" data-photo="1" data-project="${esc(projectId)}" data-at="${esc(at)}" hidden></label>`;
  const photo = still(PHOTO_ASK);
  const off = `<form method="post" action="/p/${esc(projectId)}/film/shot/clip/off" style="margin:0"><input type="hidden" name="at" value="${esc(at)}"><button type="submit" style="${quiet}">Take it off</button></form>`;
  const state = (t = "") => `<span class="clip-state" role="status" style="font-size:${SIZE.meta};color:${C.ink45}">${t}</span>`;
  /* A still copied from a stock library says whose it is and where it came from, beside it. */
  const stockNote = clip?.stock ? `<div style="margin-top:8px;font-size:${SIZE.meta};line-height:1.5;color:${C.ink45}"><span data-content>${clip.note ? `${esc(clip.note)} · ` : ""}Credit: ${esc(clip.stock.credit)}</span> · <a href="${esc(clip.stock.url)}" rel="noreferrer" style="color:${C.ink70}">where it was copied from</a></div>` : "";
  const note = clip?.note ? `<div data-content style="margin-top:6px;font-size:${SIZE.meta};color:${C.ink45}">From ${esc(clip.note)}</div>` : "";
  const frame = `display:block;margin-top:10px;width:100%;max-width:420px;aspect-ratio:16/9;border-radius:8px;background:#000;object-fit:cover`;
  const face = !clip || isPhoto(clip) || clip.look?.freeze || clip.look?.place ? "" : `<div style="margin-top:12px;display:flex;gap:10px;align-items:center;flex-wrap:wrap">
             <form method="post" action="/p/${esc(projectId)}/film/shot/clip/face" style="margin:0"><input type="hidden" name="at" value="${esc(at)}"><input type="hidden" name="on" value="${faces ? "0" : "1"}"><button type="submit" style="${quiet}">${faces ? FACE_OFF : FACE_ON}</button></form>
             <span data-content class="face-says" style="flex:1 1 260px;min-width:0;font-size:${SIZE.meta};line-height:1.5;color:${C.ink45}">${faces ? esc(faceSays(faces)) : FACE_SAYS}</span>
           </div>`;
  const bests = !clip || isPhoto(clip) || clip.look?.freeze || clip.ownSound ? "" : `<div style="margin-top:12px;display:flex;gap:10px;align-items:center;flex-wrap:wrap">
             <form method="post" action="/p/${esc(projectId)}/film/shot/clip/best" style="margin:0"><input type="hidden" name="at" value="${esc(at)}"><input type="hidden" name="on" value="${best ? "0" : "1"}"><button type="submit" style="${quiet}">${best ? BEST_OFF : BEST_ON}</button></form>${best?.length === 1 && !under && best[0].of! > 1 ? `<form method="post" style="margin:0"><input type="hidden" name="at" value="${esc(at)}">${nextBest(projectId, best[0], quiet)}</form>` : ""}
             <span data-content class="best-says" style="flex:1 1 260px;min-width:0;font-size:${SIZE.meta};line-height:1.5;color:${C.ink45}">${best ? esc(bestSays(best)) : BEST_SAYS}</span>
           </div>`;
  return `<div id="clip" style="margin-top:22px;padding-top:18px;border-top:1px solid ${C.hairline};scroll-margin-top:calc(96px + var(--way-back,0px))">
    <div style="font-size:13px;font-weight:600">${CLIP_HEAD[kind] ?? "Your archive"}</div>
    ${
      clip && isPhoto(clip)
        ? `${frameTool(projectId, at, clip, framing, quiet)}
           ${stockNote}
           <div style="margin-top:8px;font-size:${SIZE.secondary};line-height:1.6;color:${C.ink70}">${PHOTO_SAYS}</div>
           ${pageTool(projectId, at, clip, page?.say ?? null, page?.there ?? null, framing, quiet)}
           ${strip}
           <div style="margin-top:10px;display:flex;gap:8px;align-items:center;flex-wrap:wrap">
             ${still("Upload another")}
             ${pick(ask)}
             ${off}
             ${state()}
           </div>`
        : clip && under
          ? `${strip}
           <div style="margin-top:12px;display:flex;gap:8px;align-items:center;flex-wrap:wrap">
             ${beside === null ? "" : `<form method="post" action="/p/${esc(projectId)}/film/shot/clip/beside" style="margin:0"><input type="hidden" name="at" value="${esc(at)}"><input type="hidden" name="on" value="${beside ? "0" : "1"}"><button type="submit" style="${quiet}">${beside ? BESIDE_OFF : BESIDE_ON}</button></form>${stills.length === 2 && !beside ? `<form method="post" action="/p/${esc(projectId)}/film/shot/clip/beside" style="margin:0"><input type="hidden" name="at" value="${esc(at)}"><input type="hidden" name="on" value="1"><input type="hidden" name="way" value="swing"><button type="submit" style="${quiet}">${SWING_ON}</button></form>` : ""}${beside ? "" : `<form method="post" action="/p/${esc(projectId)}/film/shot/clip/beside" style="margin:0"><input type="hidden" name="at" value="${esc(at)}"><input type="hidden" name="on" value="1"><input type="hidden" name="way" value="old"><button type="submit" style="${quiet}">${OLD_ON}</button></form>`}`}
             ${pick("Use one clip of your own instead")}
             ${state()}
           </div>`
        : clip
          ? `${stockNote || note}<div class="clip-player" style="max-width:420px">
             <video playsinline preload="metadata" src="${esc(clipSrc(clip))}${clip.fromMs ? `#t=${(clip.fromMs / 1000).toFixed(1)}` : ""}" style="${frame}"></video>
             ${clipBar(clip.durMs ? clipWhen(clip.durMs) : "0:00")}
           </div>
           <div style="margin-top:8px;font-size:${SIZE.secondary};line-height:1.6;color:${C.ink70}"><span data-content>${clip.look?.freeze ? CLIP_FROZEN : clipSaysFrom(clip.fromMs)}</span> ${clip.ownSound ? (clip.look?.cutin ? CUT_IN_SAYS : CLIP_HEARD) : CLIP_QUIET}${clip.ownSound && clipCutSays(clip, line) ? `<div data-content class="clip-words" style="margin-top:6px">${esc(clipCutSays(clip, line))}</div>` : ""}</div>
           ${clip.look?.freeze ? "" : `           <form method="post" action="/p/${esc(projectId)}/film/shot/clip/start" style="margin:10px 0 0;display:flex;gap:8px;align-items:center;flex-wrap:wrap">
             <input type="hidden" name="at" value="${esc(at)}">
             <label for="clip-start" style="font-size:${SIZE.meta};color:${C.ink70}">${CLIP_START}</label>
             <input data-content id="clip-start" name="start" inputmode="decimal" autocomplete="off" value="${clipStartText(clip.fromMs)}" style="width:72px;font-family:inherit;font-size:13px;padding:5px 8px;border-radius:7px;border:1px solid ${C.hairline};background:transparent;color:${C.ink};font-variant-numeric:tabular-nums">
             <button type="submit" style="${quiet}">Set</button>
             <button type="button" class="clip-here" title="Play or drag the clip to the moment, then press this" style="${quiet}">${CLIP_HERE}</button>
             <span data-content style="font-size:${SIZE.meta};color:${C.ink45}">${clip.durMs ? `of ${clipWhen(clip.durMs)}. ` : ""}Seconds, or minutes and seconds.</span>
           </form>
           <form method="post" action="/p/${esc(projectId)}/film/shot/clip/end" style="margin:8px 0 0;display:flex;gap:8px;align-items:center;flex-wrap:wrap">
             <input type="hidden" name="at" value="${esc(at)}">
             <label for="clip-end" style="font-size:${SIZE.meta};color:${C.ink70}">${CLIP_END}</label>
             <input data-content id="clip-end" name="end" inputmode="decimal" autocomplete="off" value="${clipEndText(clip.fromMs, clip.words && clip.look?.stop ? clip.look.stop : shotS)}" style="width:72px;font-family:inherit;font-size:13px;padding:5px 8px;border-radius:7px;border:1px solid ${C.hairline};background:transparent;color:${C.ink};font-variant-numeric:tabular-nums">
             <button type="submit" style="${quiet}">Set</button>
             <button type="button" class="clip-here" data-box="clip-end" title="Play or drag the clip to where it should stop, then press this" style="${quiet}">${CLIP_END_HERE}</button>
             <span style="font-size:${SIZE.meta};color:${C.ink45}">${CLIP_END_SAYS}</span>
           </form>`}
           ${clipRunsOut(clip.fromMs, shotS, clip.durMs) ? `<div data-content class="clip-short" style="margin-top:6px;font-size:${SIZE.meta};line-height:1.5;color:${C.ink70}">${clipShortSays(clip.durMs as number)}</div>` : ""}
           ${strip}
           <div style="margin-top:10px;display:flex;gap:8px;align-items:center;flex-wrap:wrap">
             <form method="post" action="/p/${esc(projectId)}/film/shot/clip/sound" style="margin:0"><input type="hidden" name="at" value="${esc(at)}"><input type="hidden" name="own" value="${clip.ownSound ? "0" : "1"}"><button type="submit" style="${quiet}">${clip.ownSound ? CLIP_SOUND_OFF : CLIP_SOUND_ON}</button></form>
             ${clip.ownSound ? `<form method="post" action="/p/${esc(projectId)}/film/shot/clip/cutin" style="margin:0"><input type="hidden" name="at" value="${esc(at)}"><input type="hidden" name="on" value="${clip.look?.cutin ? "0" : "1"}"><button type="submit" style="${quiet}">${clip.look?.cutin ? CUT_IN_OFF : CUT_IN}</button></form>` : `<form method="post" action="/p/${esc(projectId)}/film/shot/clip/freeze" style="margin:0"><input type="hidden" name="at" value="${esc(at)}"><input type="hidden" name="on" value="${clip.look?.freeze ? "0" : "1"}"><button type="submit" style="${quiet}">${clip.look?.freeze ? CLIP_UNFREEZE : CLIP_FREEZE}</button></form>`}
             ${pick("Upload another")}
             ${photo}
             ${off}
             ${state()}
           </div>`
          : `<div style="margin-top:6px;font-size:${SIZE.secondary};line-height:1.6;color:${C.ink70}">${CLIP_REAL.includes(kind) ? CLIP_FOUND_SAYS : CLIP_SAYS}</div>
           <div style="margin-top:10px;display:flex;gap:10px;align-items:center;flex-wrap:wrap">
             ${pick(ask)}
             ${photo}
             ${state(CLIP_LIMIT)}
           </div>`
    }
    ${face}${bests}
    ${clip ? keep : ""}
    ${moments}
  </div>`;
}

/**
 * A PICTURE FROM NASA'S LIBRARY (src/stock-nasa.ts): a search by words, what
 * came back with whose each is, and "Use this picture", which copies the
 * still into the film and puts it on the shot. The box starts with what the
 * shot shows. The thumbnails are the library's own, shown from where they
 * are; only a picture that is used is copied.
 */
/** What the search starts from: what the shot shows, and for a drawing nobody has described ("A drawing for “…”", src/film-script.ts) the line it was drawn for. */
export const stockWords = (what: string): string => named(/^A drawing for “(.+?)…?”$/.exec(what.trim())?.[1] ?? picName(what)).slice(0, STOCK_Q_MAX);
/** "Theodor Adorno, a portrait, with a line from his essay" is looked for as "Theodor Adorno": a library is searched by the name of a thing, and ", a portrait" says how it should be shown. A year after a comma stays: it is part of what is looked for. */
const named = (what: string): string => /^(\p{Lu}.*?\s.*?), (?:an? |with |and (?:the|his|her) )/u.exec(what)?.[1] ?? what;

/**
 * FILM FROM THE INTERNET ARCHIVE (src/stock-archive.ts), under NASA's, from
 * the same search box: the Archive's films that say they are public domain or
 * under a Creative Commons licence a film may use, each card with its licence
 * and a link to the item's own page, and "Use this clip", which copies it into
 * the film as NASA's video is.
 */
function archiveBlock(projectId: string, at: string, found: ArchiveFound | null, why: string | null, quiet: string): string {
  const problem = why && Object.hasOwn(ARCHIVE_PROBLEMS, why) ? ARCHIVE_PROBLEMS[why as ArchiveProblem] : found && "problem" in found ? ARCHIVE_PROBLEMS[found.problem] : null;
  const list = found && "list" in found ? found.list : null;
  if (!list && !problem) return "";
  const cards = (list ?? [])
    .map(
      (p) => `<form method="post" action="/p/${esc(projectId)}/film/shot/archive" style="margin:0;display:flex;flex-direction:column;gap:6px;padding:8px;border-radius:8px;background:${C.surface}">
        <input type="hidden" name="at" value="${esc(at)}"><input type="hidden" name="aid" value="${esc(p.id)}"><input type="hidden" name="stock" value="${esc(found?.q ?? "")}">
        <img alt="" referrerpolicy="no-referrer" src="${esc(p.thumb)}" style="display:block;width:100%;aspect-ratio:16/9;object-fit:cover;border-radius:6px;background:#000">
        <a data-content href="${esc(p.page)}" rel="noreferrer" style="font-size:${SIZE.meta};line-height:1.4;color:${C.ink70};text-decoration:none;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">${esc(p.title)}</a>
        <span data-content style="font-size:${SIZE.meta};color:${C.ink45}">${esc([p.year, `Credit: ${p.credit}`].filter(Boolean).join(" · "))}</span>
        <a data-content href="${esc(p.licenceUrl)}" rel="noreferrer" style="font-size:${SIZE.meta};color:${C.ink45}">${esc(p.licence)}</a>
        <button type="submit" style="${quiet};margin-top:auto">${ARCHIVE_USE}</button>
        <button type="submit" formaction="/p/${esc(projectId)}/film/reel" style="${quiet}">${ARCHIVE_FIND}</button>
      </form>`,
    )
    .join("");
  return `<div id="archive" style="margin-top:18px;scroll-margin-top:calc(96px + var(--way-back,0px))">
    <div style="font-size:13px;font-weight:600">${ARCHIVE_HEAD}</div>
    ${problem ? `<div role="status" data-content style="margin-top:8px;font-size:${SIZE.secondary};color:${C.ink}">${esc(problem)}</div>` : ""}
    ${
      list
        ? list.length
          ? `<div style="margin-top:6px;max-width:620px;font-size:${SIZE.secondary};line-height:1.6;color:${C.ink70}">${found && "some" in found && found.some ? `<strong style="display:block;color:${C.ink}">${ARCHIVE_SOME}</strong>` : ""}${ARCHIVE_SAYS} ${ARCHIVE_FIND_SAYS}</div>
             <div style="margin-top:10px;display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:8px">${cards}</div>
             <div style="margin-top:8px;max-width:620px;font-size:${SIZE.meta};line-height:1.5;color:${C.ink45}">${ARCHIVE_CARE}</div>`
          : `<div style="margin-top:6px;font-size:${SIZE.secondary};color:${C.ink45}">${ARCHIVE_NONE}</div>`
        : ""
    }
  </div>`;
}

/**
 * WIKIMEDIA COMMONS (src/stock-commons.ts), first of the libraries: a real
 * photograph of the person or the thing the shot names, each card with who
 * made it and its terms, and "Use this picture", which copies it into the
 * film and puts it on the shot.
 */
function commonsBlock(projectId: string, at: string, found: CommonsFound | null, why: string | null, quiet: string): string {
  const problem = why && Object.hasOwn(COMMONS_PROBLEMS, why) ? COMMONS_PROBLEMS[why as CommonsProblem] : found && "problem" in found ? COMMONS_PROBLEMS[found.problem] : null;
  const list = found && "list" in found ? found.list : null;
  if (!list && !problem) return "";
  const cards = (list ?? [])
    .map(
      (p) => `<form method="post" action="/p/${esc(projectId)}/film/shot/commons" style="margin:0;display:flex;flex-direction:column;gap:6px;padding:8px;border-radius:8px;background:${C.surface}">
        <input type="hidden" name="at" value="${esc(at)}"><input type="hidden" name="name" value="${esc(p.name)}"><input type="hidden" name="stock" value="${esc(found?.q ?? "")}">
        <img alt="" referrerpolicy="no-referrer" src="${esc(p.thumb)}" style="display:block;width:100%;aspect-ratio:4/5;object-fit:cover;object-position:50% 25%;border-radius:6px;background:#000">
        <a data-content href="${esc(p.page)}" rel="noreferrer" style="font-size:${SIZE.meta};line-height:1.4;color:${C.ink70};text-decoration:none;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">${esc(p.title)}</a>
        <span data-content style="font-size:${SIZE.meta};color:${C.ink45}">${esc([p.year, `Credit: ${p.credit}`].filter(Boolean).join(" · "))}</span>
        <button type="submit" style="${quiet};margin-top:auto">${STOCK_USE}</button>
      </form>`,
    )
    .join("");
  return `<div id="commons" style="margin-top:18px;scroll-margin-top:calc(96px + var(--way-back,0px))">
    <div style="font-size:13px;font-weight:600">${COMMONS_HEAD}</div>
    ${problem ? `<div role="status" data-content style="margin-top:8px;font-size:${SIZE.secondary};color:${C.ink}">${esc(problem)}</div>` : ""}
    ${list ? (list.length ? `<div style="margin-top:6px;max-width:620px;font-size:${SIZE.secondary};line-height:1.6;color:${C.ink70}">${COMMONS_SAYS}</div>
      <div style="margin-top:10px;display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px">${cards}</div>` : `<div style="margin-top:6px;font-size:${SIZE.secondary};color:${C.ink45}">${COMMONS_NONE}</div>`) : ""}
  </div>`;
}

/**
 * PIXABAY (src/stock-pixabay.ts), under the Archive's, from the same search
 * box, on the person's own key: its photos and its videos, each card with
 * whose it is and a link to its page, and "Use this". With no key, one line
 * says where to add one (bring your own key), and nothing is asked of it.
 */
function pixabayBlock(projectId: string, at: string, found: PixFound | null | false, why: string | null, quiet: string): string {
  if (found === false) return `<div style="margin-top:14px;font-size:${SIZE.meta};line-height:1.5;color:${C.ink45}">${esc(PIXABAY_NO_KEY)} <a href="/settings#integrations" style="color:${C.ink70}">Settings</a></div>`;
  const problem = why && Object.hasOwn(PIXABAY_PROBLEMS, why) ? PIXABAY_PROBLEMS[why as PixProblem] : found && "problem" in found ? PIXABAY_PROBLEMS[found.problem] : null;
  const list = found && "list" in found ? found.list : null;
  if (!list && !problem) return "";
  const cards = (list ?? [])
    .map(
      (p) => `<form method="post" action="/p/${esc(projectId)}/film/shot/pixabay" style="margin:0;display:flex;flex-direction:column;gap:6px;padding:8px;border-radius:8px;background:${C.surface}">
        <input type="hidden" name="at" value="${esc(at)}"><input type="hidden" name="pid" value="${esc(p.id)}"><input type="hidden" name="pkind" value="${p.kind}"><input type="hidden" name="stock" value="${esc(found && "q" in found ? found.q : "")}">
        <img alt="" referrerpolicy="no-referrer" src="${esc(p.thumb)}" style="display:block;width:100%;aspect-ratio:16/10;object-fit:cover;border-radius:6px;background:#000">
        <a data-content href="${esc(p.page)}" rel="noreferrer" style="font-size:${SIZE.meta};line-height:1.4;color:${C.ink70};text-decoration:none;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">${esc(p.title)}</a>
        <span data-content style="font-size:${SIZE.meta};color:${C.ink45}">${esc([p.kind === "video" ? "Video" : "Photo", p.credit].join(" · "))}</span>
        <button type="submit" style="${quiet};margin-top:auto">${PIXABAY_USE}</button>
      </form>`,
    )
    .join("");
  return `<div id="pixabay" style="margin-top:18px;scroll-margin-top:calc(96px + var(--way-back,0px))">
    <div style="font-size:13px;font-weight:600">${PIXABAY_HEAD}</div>
    ${problem ? `<div role="status" data-content style="margin-top:8px;font-size:${SIZE.secondary};color:${C.ink}">${esc(problem)}</div>` : ""}
    ${
      list
        ? list.length
          ? `<div style="margin-top:6px;max-width:620px;font-size:${SIZE.secondary};line-height:1.6;color:${C.ink70}">${PIXABAY_SAYS}</div>
             <div style="margin-top:10px;display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:8px">${cards}</div>`
          : `<div style="margin-top:6px;font-size:${SIZE.secondary};color:${C.ink45}">${PIXABAY_NONE}</div>`
        : ""
    }
  </div>`;
}

/** One box asks every library that is on (src/libraries.ts, decision 66). What it is called, and what it says it searches. */
export const LIB_HEAD = "Search the libraries";
export const LIB_SAYS = "Pictures, film and recordings of people that a video is free to use. What you use is copied into this video and credited.";
export const LIB_WHICH = "Which libraries";
export const LIB_NONE_ON = "Every library is switched off.";

function stockBlock(projectId: string, at: string, shows: string, found: StockFound | null, videos: StockFound | null, why: string | null, field: string, quiet: string, lib: { asks: string; q: string; nasa: boolean }, first = ""): string {
  const problem = why && Object.hasOwn(STOCK_PROBLEMS, why) ? STOCK_PROBLEMS[why as keyof typeof STOCK_PROBLEMS] : found && "problem" in found ? STOCK_PROBLEMS[found.problem] : null;
  const list = found && "list" in found ? found.list : null;
  const cards = (list ?? [])
    .map(
      (p) => `<form method="post" action="/p/${esc(projectId)}/film/shot/stock" style="margin:0;display:flex;flex-direction:column;gap:6px;padding:8px;border-radius:8px;background:${C.surface}">
        <input type="hidden" name="at" value="${esc(at)}"><input type="hidden" name="id" value="${esc(p.id)}"><input type="hidden" name="stock" value="${esc(found?.q ?? "")}">
        <img alt="" referrerpolicy="no-referrer" src="${esc(p.thumb)}" style="display:block;width:100%;aspect-ratio:16/10;object-fit:cover;border-radius:6px;background:#000">
        <a data-content href="${esc(p.page)}" rel="noreferrer" style="font-size:${SIZE.meta};line-height:1.4;color:${C.ink70};text-decoration:none;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">${esc(p.title)}</a>
        <span data-content style="font-size:${SIZE.meta};color:${C.ink45}">${esc([p.year, `Credit: ${p.credit}`].filter(Boolean).join(" · "))}</span>
        <button type="submit" style="${quiet};margin-top:auto">${STOCK_USE}</button>
      </form>`,
    )
    .join("");
  /* Its video, under the stills: the same card, a clip instead of a picture. A search that reached the stills and not the video says nothing of video. */
  const clips = videos && "list" in videos ? videos.list : null;
  const clipCards = (clips ?? [])
    .map(
      (p) => `<form method="post" action="/p/${esc(projectId)}/film/shot/stock/video" style="margin:0;display:flex;flex-direction:column;gap:6px;padding:8px;border-radius:8px;background:${C.surface}">
        <input type="hidden" name="at" value="${esc(at)}"><input type="hidden" name="vid" value="${esc(p.id)}"><input type="hidden" name="stock" value="${esc(videos?.q ?? "")}">
        <img alt="" referrerpolicy="no-referrer" src="${esc(p.thumb)}" style="display:block;width:100%;aspect-ratio:16/9;object-fit:cover;border-radius:6px;background:#000">
        <a data-content href="${esc(p.page)}" rel="noreferrer" style="font-size:${SIZE.meta};line-height:1.4;color:${C.ink70};text-decoration:none;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">${esc(p.title)}</a>
        <span data-content style="font-size:${SIZE.meta};color:${C.ink45}">${esc(["Video", p.year, `Credit: ${p.credit}`].filter(Boolean).join(" · "))}</span>
        <button type="submit" style="${quiet};margin-top:auto">${STOCK_USE_VIDEO}</button>
      </form>`,
    )
    .join("");
  const leftOut = videos && "list" in videos ? [videos.theirs ? theirsSays(videos.theirs) : "", videos.long ? longSays(videos.long) : ""].filter(Boolean).join(" ") : "";
  const videoPart = clips
    ? `<div id="stock-video" style="margin-top:18px">
        <div style="font-size:13px;font-weight:600">${STOCK_VIDEO_HEAD}</div>
        ${
          clips.length
            ? `<div style="margin-top:6px;max-width:620px;font-size:${SIZE.secondary};line-height:1.6;color:${C.ink70}">${STOCK_VIDEO_SAYS}</div>
               <div style="margin-top:10px;display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:8px">${clipCards}</div>
               ${leftOut ? `<div data-content style="margin-top:8px;max-width:620px;font-size:${SIZE.meta};line-height:1.5;color:${C.ink45}">${esc(leftOut)}</div>` : ""}
               ${list?.length ? "" : `<div style="margin-top:8px;max-width:620px;font-size:${SIZE.meta};line-height:1.5;color:${C.ink45}">${STOCK_CARE} <a href="${NASA_TERMS_URL}" rel="noreferrer" style="color:${C.ink70}">NASA’s terms</a></div>`}`
            : `<div style="margin-top:6px;font-size:${SIZE.secondary};color:${C.ink45}">${STOCK_VIDEO_NONE}${leftOut ? ` <span data-content>${esc(leftOut)}</span>` : ""}</div>`
        }
      </div>`
    : "";
  return `<div id="stock" style="margin-top:22px;padding-top:18px;border-top:1px solid ${C.hairline};scroll-margin-top:calc(96px + var(--way-back,0px))">
    <div style="font-size:13px;font-weight:600">${LIB_HEAD}</div>
    <div style="margin-top:6px;max-width:620px;font-size:${SIZE.secondary};line-height:1.6;color:${C.ink70}">${LIB_SAYS}</div>
    <div style="margin-top:4px;font-size:${SIZE.meta};line-height:1.5;color:${C.ink45}"><span data-content>${esc(lib.asks ? `It asks ${lib.asks}.` : LIB_NONE_ON)}</span> <a href="/settings#libraries" style="color:${C.ink70}">${LIB_WHICH}</a></div>
    <form method="get" action="/p/${esc(projectId)}/film/shot#stock" style="margin:10px 0 0;display:flex;gap:8px;flex-wrap:wrap">
      <input type="hidden" name="at" value="${esc(at)}">
      <input name="stock" type="search" maxlength="${STOCK_Q_MAX}" value="${esc(lib.q || found?.q || shows)}" placeholder="${LIB_HEAD}" aria-label="${LIB_HEAD}" style="${field};flex:1 1 220px;min-width:0">
      <button type="submit" style="${quiet}">Search</button>
    </form>
    ${first}
    ${lib.nasa && (list || problem) ? `<div id="nasa" style="margin-top:18px;font-size:13px;font-weight:600">${STOCK_HEAD}</div>${list?.length ? `<div style="margin-top:6px;max-width:620px;font-size:${SIZE.secondary};line-height:1.6;color:${C.ink70}">${STOCK_SAYS}</div>` : ""}` : ""}
    ${problem ? `<div role="status" data-content style="margin-top:10px;font-size:${SIZE.secondary};color:${C.ink}">${esc(problem)}</div>` : ""}
    ${
      list
        ? list.length
          ? `<div style="margin-top:10px;display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px">${cards}</div>
             <div style="margin-top:8px;max-width:620px;font-size:${SIZE.meta};line-height:1.5;color:${C.ink45}">${found && "theirs" in found && found.theirs ? `<span data-content>${esc(theirsSays(found.theirs))}</span> ` : ""}${STOCK_CARE} <a href="${NASA_TERMS_URL}" rel="noreferrer" style="color:${C.ink70}">NASA’s terms</a></div>`
          : found?.q
            ? `<div style="margin-top:10px;font-size:${SIZE.secondary};color:${C.ink45}">${STOCK_NONE}${found && "theirs" in found && found.theirs ? ` <span data-content>${esc(theirsSays(found.theirs))}</span>` : ""}</div>`
            : ""
        : ""
    }
    ${videoPart}
  </div>`;
}

/**
 * THE SHOT'S PAGE, IN THE ORDER A PERSON NEEDS IT (decision 71).
 *
 * WHY. It was every setting a shot has, in the order the plan stores them,
 * as one form: six kinds of picture, how it's told, what is on top, its
 * length, and only then, a screen and a half down, the ways to bring in the
 * clip the film's own page had just sent the person here to add.
 *
 * WHAT IT IS NOW. What the shot needs, first, with the ways to do it, one
 * open at a time; for something real, where Scout stands on it (not sent,
 * out looking, back without it) with the press that sends him, because a
 * row that said "Found by Scout" over a shot with nothing on it read as a
 * contradiction (the owner: "why would it say that the shot is waiting for
 * a clip if down below it says that it found a clip via Scout?"). Then how it is made as a short list, a row a thing, each
 * saying what it is now and opening on the controls that change it; where
 * Aldershot recommends a picture the row says so and why, in the canvas's
 * blue. The film's shots are listed beside the page, so the next one is a
 * press away and nobody goes back to the film between them.
 *
 * Shown three drawn ways of it, the owner asked for the call to be made
 * from what is known ("do your research, figure it out. What's the most
 * optimal thing, and do it that way"). A list beside the thing being changed keeps
 * the rest in view and suits things gone through one after another; what
 * state a thing is in and the one action go at the top; the few options
 * that matter come first and the rest are a press away; and a system that
 * chooses for a person says why and is easy to correct.
 */
/** Before the videos he read and passed on: worth opening, since a person can see what he can't. */
export const HUNT_READ = "What he read, if you want to look:";
export const JOB = {
  clip: "This shot is waiting for its clip",
  picture: "This shot has no picture yet",
  ways: "Bring it in. Pick a way:",
  yours: "Only you can bring this one in.",
  crew: "Aldershot draws this one for you.",
  /* Something real: where Scout stands on it. He finds and links; what he brings back is checked by the person before it is in the film. */
  scout: {
    unsentYoutube: "Scout hasn’t looked for this one yet. Your computer searches YouTube, reads what is said in the likely videos and gets the part he picks.",
    unsent: "Scout hasn’t looked for this one yet. He searches for the real thing and brings back what he finds for you to check.",
    looking: "Scout is looking for this one now. What he finds comes back here for you to check.",
    missed: "Scout looked and came back without it.",
    broke: "Scout couldn’t look. Something broke on our side, and it’s been written down for us to fix.",
  },
  close: "Scout found some that could be it, and can’t listen to them himself. Open one and hear it.",
  scoutGo: { unsent: SEND_SCOUT, missed: SEND_SCOUT_AGAIN, broke: SEND_SCOUT_AGAIN },
  orBringNow: "Or bring it in yourself now:",
  meanwhile: "Until it has one, this section’s scene plays here.",
  crewGo: "Find pictures",
  orBring: "Or bring one in yourself:",
  coming: "The clip you chose isn’t here yet",
  comingSays: "It plays here once the footage is in. You can also bring the file in yourself.",
  keepLink: "Or keep it as a link",
  look: "A new picture came back for this shot",
  lookSays: "Nobody has looked at it yet. Keep it or pass on it.",
  lookGo: "Check it",
  record: "This line isn’t recorded yet",
  recordSays: "The picture is in. The line is the last thing this shot needs.",
  alsoRecord: "Its line isn’t recorded yet either.",
  recordGo: "Record this line",
  done: "This shot has everything it needs",
  doneSays: "Anything about how it’s made can still be changed below.",
} as const;
/** The pieces collected for the film, offered on a shot. */
function materialBlock(projectId: string, at: string, m: NonNullable<ShotPageData["material"]>): string {
  const rows = (ps: Piece[]) => ps.map((p) => offerRow({ projectId, at, p, job: m.jobs.get(p.id), from: "shot" })).join(""), fit = m.list.slice(0, m.fits), rest = m.list.slice(m.fits);
  const head = (t: string) => `<div style="margin-top:14px;font-size:${SIZE.secondary};font-weight:600">${t}</div>`;
  return `<div class="shot-material">${fit.length ? `${head("These fit the line")}${rows(fit)}` : ""}${rest.length ? `${head(fit.length ? "The rest of your material" : "Your material")}${rows(rest)}` : ""}<div style="margin-top:12px;font-size:${SIZE.meta};color:${C.ink45}">${m.more ? `<span data-content>${m.more} more</span> ` : ""}<a href="/p/${esc(projectId)}/material" target="_top" style="color:${C.ink70}">Open your material</a></div></div>`;
}

type WayIn = "scout" | "material" | "gen" | "upload" | "lib" | "said" | "link";
export const WAYS_IN: Record<WayIn, readonly [string, string]> = {
  scout: ["See what Scout found", "Links nobody has listened to yet."],
  material: ["Use what you collected", "Clips, quotes and photos for this video."],
  gen: ["Have it made", "A picture made for this shot."],
  upload: ["Upload it", "A video or photo you’re allowed to use."],
  lib: ["Search the libraries", "Pictures and film that are free to use."],
  said: ["Find it from what was said", "Claude searches the web, on your key."],
  link: ["Paste a link", "It plays from where it lives."],
};
export const MADE_HEAD = "How this shot is made";
export const ROW = { clipOn: "A clip", photoOn: "A photo", realNot: { not: "Something real, not found yet", looking: "Something real, Scout is looking" }, picture: "Picture", words: "Words", sound: "Sound", onScreen: "Text on screen", voNot: "Voiceover, not recorded yet", voRec: "Voiceover, recorded", theirs: "In their words", told: "How it’s told", look: "Look", camera: "Camera", comes: "Comes in", cut: "On a cut", dissolve: "On a dissolve", length: "Length" } as const;
export const ROW_CHANGE = "Change";
export const SAVE_SHOT = "Save changes";
export const OTHER_PICTURE = "Give this shot a different picture";
export const FILM_LIST = "The video’s shots";
export const BACK_TO_FILM = "Back to the video";
export const SAME_PICTURE = "Over the same picture";
/**
 * One way in is open at a time, and the page comes back on the one just used:
 * a way back from a form lands on a place inside a way that is shut or a row
 * that is shut, so whatever holds that place is opened. With no script every
 * way is on the page, one under another.
 */
const OPEN_SCRIPT = `<script type="module">
const bodies = [...document.querySelectorAll(".shot-bring [data-bring-body]")], tabs = [...document.querySelectorAll("a[data-bring]")];
const show = (id) => { bodies.forEach((x) => { x.hidden = x.dataset.bringBody !== id; }); tabs.forEach((a) => { if (a.dataset.bring === id) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current"); }); };
const open = () => {
  const el = location.hash.length > 1 ? document.getElementById(location.hash.slice(1)) : null;
  const way = el ? el.closest("[data-bring-body]") : null;
  if (tabs.length) show(way && bodies.includes(way) ? way.dataset.bringBody : (tabs.find((a) => a.hasAttribute("aria-current")) || {dataset: {}}).dataset.bring || "");
  if (!el) return;
  let shut = false;
  for (let n = el; n; n = n.parentElement) if (n.tagName === "DETAILS" && !n.open) { n.open = true; shut = true; }
  if (shut || way) el.scrollIntoView({ block: "start" });
};
open(); addEventListener("hashchange", open);
tabs.forEach((a) => a.addEventListener("click", (e) => { e.preventDefault(); show(a.dataset.bring); const b = bodies.find((x) => x.dataset.bringBody === a.dataset.bring); if (b && b.getBoundingClientRect().top > innerHeight - 160) b.scrollIntoView({ block: "start", behavior: "smooth" }); }));
const here = document.querySelector(".shot-film [aria-current]"), list = here ? here.closest(".shot-film") : null;
if (here && list) { list.scrollTop = here.offsetTop - list.clientHeight / 2; list.scrollLeft = here.offsetLeft - list.clientWidth / 2; }
</script>`;

/**
 * A LIBRARY'S CLIP STARTS WHERE ITS PICTURE DOES (src/clip-opening.ts,
 * decision 86). Drawn only on the page a clip has just been put on. The
 * start is set by the form's own route, so it is the same start a person
 * sets, shown in the same box and changed the same way. If the browser can't
 * look through it, the clip stays at 0:00 and the page is what it was.
 */
export const SETTLE_WAIT = "Finding where the picture starts…";
const settleScript = (shotS: number): string => `<script type="module">
  /* The bundler names the functions inside a function with a helper of its own, which this page hasn't got. */
  const __name = (f) => f;
  const openingAt = ${openingAt.toString()};
  const form = document.querySelector('#clip form[action$="/clip/start"]'), shown = document.querySelector("#clip .clip-player video"), says = document.querySelector("#clip .clip-state");
  const clean = new URL(location.href); clean.searchParams.delete("settle");
  history.replaceState(null, "", clean);
  if (form && shown) {
    if (says) says.textContent = ${JSON.stringify(SETTLE_WAIT)};
    const v = document.createElement("video"), c = document.createElement("canvas"), x = c.getContext("2d", { willReadFrequently: true });
    c.width = 64; c.height = 36; v.muted = true; v.preload = "auto";
    const once = (name, ms) => new Promise((ok, no) => { v.addEventListener(name, ok, { once: true }); v.addEventListener("error", no, { once: true }); setTimeout(no, ms); });
    const run = async () => {
      const ready = once("loadeddata", 20000);
      v.src = shown.currentSrc.split("#")[0] || shown.src.split("#")[0];
      await ready;
      const until = Date.now() + 30000, looks = [];
      let was = null;
      for (let t = 0; t < Math.min(${LOOK_S}, v.duration - 0.1) && Date.now() < until; t += ${STEP_S}) {
        /* A browser can say it has arrived with the picture before still up: on a busy computer the start was found two seconds late. The new picture is waited for, a third of a second at most. */
        if (t > 0) { const there = once("seeked", 8000), up = v.requestVideoFrameCallback ? new Promise((ok) => v.requestVideoFrameCallback(ok)) : null; v.currentTime = t; await there; await Promise.race([up || new Promise(() => {}), new Promise((ok) => setTimeout(ok, 333))]); }
        x.drawImage(v, 0, 0, 64, 36);
        const d = x.getImageData(0, 0, 64, 36).data, now = new Uint8Array(64 * 36);
        let light = 0, moved = 0;
        for (let i = 0; i < now.length; i++) { now[i] = (d[i * 4] * 3 + d[i * 4 + 1] * 6 + d[i * 4 + 2]) / 10; light += now[i]; if (was) moved += Math.abs(now[i] - was[i]); }
        looks.push({ t, light: light / now.length, moved: was ? moved / now.length : 0 });
        was = now;
        const at = openingAt(looks, v.duration, ${shotS});
        if (at !== null) return at;
      }
      return 0;
    };
    run().catch(() => 0).then(async (at) => {
      if (says) says.textContent = "";
      const box = form.querySelector('[name="start"]');
      /* Somebody has set it, or is setting it: theirs stands. */
      if (!(at > 0) || box.value !== box.defaultValue) return;
      const body = new FormData(form); body.set("start", String(at));
      const res = await fetch(form.action, { method: "POST", body });
      if (res.ok) location.reload();
    });
  }
</script>`;

/**
 * BESIDE THE FILM, a way out of the shot is a way out of the page around it:
 * the booth, the film, Settings open in the whole window, and only another
 * shot (the one before, the one after, a place on this one) opens in the
 * panel. A form is never sent out of it.
 */
const PANEL_SCRIPT = `<script type="module">
for (const a of document.querySelectorAll("a[href]")) {
  const href = a.getAttribute("href") || "";
  if (href.charAt(0) === "#" || a.target) continue;
  let to = null; try { to = new URL(href, location.href); } catch (e) { continue; }
  if (to.origin !== location.origin || !/\\/film\\/shot$/.test(to.pathname)) a.target = "_top";
}
</script>`;

export function renderShot(d: ShotPageData): string {
  const b = d.section.blocks[d.i];
  const at = `${d.section.id}:${d.i}`;
  const way = wayOf(b.picture.kind), post = b.picture.kind === "sketch" ? postAt(b.picture.what) : null;
  const drawn = b.picture.kind === "sketch" || b.picture.kind === "card" ? drawingOf(d.drawings, { section: d.section.id, i: d.i })?.drawing ?? (b.picture.kind === "card" ? cardDrawing(b.picture.what) : null) : null;
  /* Sketch's own drawing of a drawn shot: the one whose words can be changed. A card's words are the shot's, above. */
  const inked = b.picture.kind === "sketch" && pictureNeed(b) !== "empty" ? drawingOf(d.drawings, { section: d.section.id, i: d.i }) : null;
  /* A generated shot's picture, once one is made, under the label it carries wherever it plays. */
  const made = b.picture.kind === "gen" && pictureNeed(b) !== "empty" ? pictureOf(d.drawings, { section: d.section.id, i: d.i }) : null;
  /* A photo of the person's own on the shot (src/film-clips.ts): the page shows it where it shows a made picture, to aim the camera on. */
  const photoOn = d.clip && isPhoto(d.clip) && CLIP_KINDS.includes(b.picture.kind) ? d.clip : null;
  const madeLabel = d.claimed && hasWords(b) ? DEPICTION_LABEL : MADE_LABEL;
  /* The ways this shot can be told: words that move need a line of yours; a speed ramp needs a still or someone else's shot under it. */
  /* And a montage needs two stills on the shot to cut between. */
  const stills = d.stills ?? [];
  const tellings = (["held", "kinetic", "ramp", "montage"] as const).filter((id) => id === "held" || (id === "kinetic" ? b.sound.mode === "vo" : id === "montage" ? stills.length >= MONTAGE_LEAST || b.device === "montage" : rampable(b, Boolean(d.clip && !isPhoto(d.clip))) || b.device === "ramp"));
  const field = `width:100%;box-sizing:border-box;font-family:${FONT.ui};font-size:${SIZE.body};line-height:1.5;color:${C.ink};background:#141418;border:none;border-radius:8px;padding:10px 12px;box-shadow:inset 0 0 0 1px rgba(255,255,255,0.1)`;
  const head = `margin-top:22px;display:flex;gap:8px;align-items:baseline;flex-wrap:wrap`;
  const button = `font-family:inherit;font-size:${SIZE.secondary};font-weight:600;padding:9px 16px;border-radius:${RADIUS.button};border:none;cursor:pointer`;
  const quiet = `${button};background:transparent;color:${C.ink};box-shadow:inset 0 0 0 1px ${C.ink32}`;
  const flat = d.film.sections.flatMap((s) => s.blocks.map((_, i) => `${s.id}:${i}`));
  const k = flat.indexOf(at);
  const shotHref = (x: string) => `/p/${esc(d.projectId)}/film/shot?at=${encodeURIComponent(x)}`;
  const words = b.sound.text.split(/\s+/).filter(Boolean).length;

  /* In a strict film, a generated picture can't go over a claim or a real shot: that way is shown, can't be chosen, and says why in the canvas's sentence. */
  const ways = SHOT_KINDS.map((id) => {
    const off = id === "gen" && d.strict ? STRICT_SAYS[d.strict] : "";
    return `<label style="display:flex;gap:10px;align-items:flex-start;padding:9px 11px;border-radius:8px;background:#141418;cursor:${off ? "default" : "pointer"}${off ? ";opacity:.7" : ""}">
      <input type="radio" name="kind" value="${id}"${id === way ? " checked" : ""}${off ? " disabled" : ""} style="margin:3px 0 0;accent-color:${C.ink}">
      <span style="min-width:0"><span style="display:block;font-size:13px;font-weight:600">${WAY_TEXT[id].name}</span><span style="display:block;margin-top:2px;font-size:12px;line-height:1.5;color:${C.ink45}">${WAY_TEXT[id].line}</span>${off ? `<span style="display:block;margin-top:4px;font-size:12px;line-height:1.5;color:${C.ink}">${off}</span>` : ""}</span>
    </label>`;
  }).join("");

  /* What is heard on the shot, as a choice (src/film-plan.ts, HEARS). "Your line" is offered where there is a line: on a shot with one, and on a shot a person made music or silence. Someone else's words aren't a choice. */
  const hearNow = b.sound.mode === "breathe" ? "music" : b.sound.mode === "silence" ? "silence" : "line";
  const hearChip = (id: "line" | "music" | "silence") =>
    `<label style="display:inline-flex;gap:6px;align-items:center;font-size:12px;padding:5px 10px;border-radius:99px;box-shadow:inset 0 0 0 1px rgba(236,236,241,0.2);cursor:pointer"><input type="radio" name="hear" value="${id}"${id === hearNow ? " checked" : ""} style="margin:0;accent-color:${C.ink}">${HEAR_TEXT[id]}</label>`;
  const hears =
    b.sound.mode === "sync"
      ? ""
      : `<div id="hear" style="margin-top:12px;display:flex;gap:8px;align-items:center;flex-wrap:wrap">${(b.sound.mode === "vo" || b.sound.mode === "words" || b.heard ? (["line", "music", "silence"] as const) : (["music", "silence"] as const)).map(hearChip).join("")}</div>
         ${hearNow === "line" ? "" : `<div style="margin-top:6px;font-size:11.5px;color:${C.ink45}">${HEAR_SAYS[hearNow]}</div>`}`;
  const sound =
    b.sound.mode === "vo" || b.sound.mode === "words"
      ? `<label for="shot-line" style="${head};font-size:13px;font-weight:600">Words</label>
        <textarea data-content id="shot-line" name="line" rows="4" maxlength="2000" style="${field};margin-top:8px;resize:vertical">${esc(b.sound.text)}</textarea><input type="hidden" name="line_was" value="${esc(b.sound.text)}">
        <div data-content style="margin-top:6px;font-size:${SIZE.meta};color:${C.ink45}">${words} ${words === 1 ? "word" : "words"}, about ${Math.max(1, Math.round(words / WORDS_PER_S))}s to say. The shot runs ${fmt(b.dur)}.</div>
        ${hears}`
      : `<div style="${head}"><span style="font-size:13px;font-weight:600">Sound</span><span style="font-size:11.5px;color:rgba(236,236,241,0.6)">${b.sound.mode === "sync" ? (d.clip?.ownSound ? CLIP_SOUND_NAME : "In their words") : b.sound.mode === "breathe" ? "Breathe" : "Silence"}</span></div>
        <div data-content style="margin-top:8px;font-size:${SIZE.secondary};line-height:1.6;color:${C.ink70}">${esc(b.sound.text)}</div>
        ${hears}`;

  /* ── THE PAGE (decision 71) ── what the shot needs, first; how it is made, as a short list that opens a row at a time; the film's shots beside it. */
  const need = pictureNeed(b), missing = need === "empty";
  const toRecord = unvoiced(b) && isSaid(b);
  const real = isReal(b.picture.kind);
  /* Who would fill it (src/film-needs.ts): a clip that plays with its own sound, a shot of the person and a picture set to be made are brought in here; the rest Aldershot finds or draws from the film's page. */
  const filler = whoFills(b), crew = missing && filler !== "you" && filler !== "gen";
  /* Something real is Scout's to find, and the page says where he stands on it: not sent, out looking, or back without it. */
  const scout = missing && filler === "scout" ? (d.scout ?? "unsent") : null;
  const libs = STOCK_KINDS.includes(b.picture.kind) || Boolean(ownLine(b) && d.lib?.talk);
  /* The ways a picture is brought to this shot, each with the controls that do it: one is open at a time, and the page comes back on the one just used. */
  const group = (id: WayIn, inner: string): string => (inner.trim() ? `<div id="way-${id}" data-bring-body="${id}" style="scroll-margin-top:calc(96px + var(--way-back,0px))">${inner}</div>` : "");
  const unheard = missing && scout === "missed" ? (d.unheard ?? []) : [];
  const groups: Array<[WayIn, string]> = (
    [
      ["scout", unheardBlock(d.projectId, at, unheard, quiet)],
      ["material", d.material ? materialBlock(d.projectId, at, d.material) : ""],
      ["gen", d.gen ? genForm(d.projectId, at, b.dur, d.gen, button, b.look ?? d.look ?? LOOK_DEFAULT) : ""],
      ["upload", CLIP_KINDS.includes(b.picture.kind) ? clipForm(d.projectId, at, b.picture.kind, d.clip ?? null, quiet, d.moments ? momentList(d.projectId, at, d.moments, field, quiet) : "", b.dur, d.stills ?? [], b.device === "montage", b.sound.said, (d.shots ?? []).find((x) => x.section === d.section.id && x.shot === d.i + 1)?.faces, d.shelf && d.clip?.stock && !isPhoto(d.clip) ? keepForm(d.projectId, at, d.shelf.kept ? "" : keptName(b, d.clip), d.shelf) : "", ((x) => (x?.montage && d.clip?.cut !== undefined ? Boolean(x.montage.together) : null))((d.shots ?? []).find((x) => x.section === d.section.id && x.shot === d.i + 1)), (d.shots ?? []).find((x) => x.section === d.section.id && x.shot === d.i + 1)?.best, Boolean(d.framing), (d.shots ?? []).find((x) => x.section === d.section.id && x.shot === d.i + 1)?.paging) : ""],
      [
        "lib",
        (libs ? stockBlock(d.projectId, at, stockWords(STOCK_KINDS.includes(b.picture.kind) ? b.picture.what : b.sound.text), d.stock ?? null, d.stockVideo ?? null, d.stockWhy ?? null, field, quiet, d.lib ?? { asks: "NASA and the Internet Archive", q: "", nasa: true }, STOCK_KINDS.includes(b.picture.kind) ? commonsBlock(d.projectId, at, d.commons ?? null, d.stockWhy ?? null, quiet) : "") + (d.lib?.talk ? talkGroup(d.projectId, at, d.lib.q, d.lib.talk.search, d.lib.talk.voices, d.now) : "") : "") +
          (STOCK_KINDS.includes(b.picture.kind) ? archiveBlock(d.projectId, at, d.archive ?? null, d.stockWhy ?? null, quiet) + reelLinks(d.projectId, at, d.reels ?? []) + pixabayBlock(d.projectId, at, d.pixabay ?? null, d.stockWhy ?? null, quiet) : ""),
      ],
      ["said", d.link?.said && real ? saidBlock(d.projectId, at, d.link.said, field, button, quiet, d.now ?? Date.now()) : ""],
      ["link", d.link && real ? linkForm(d.projectId, at, d.link, field, button) : ""],
    ] as Array<[WayIn, string]>
  ).filter(([, inner]) => inner.trim());
  /* What is on the shot is not a way to another picture: its clip or its pictures, with their trim and their order, stay on the page. */
  const onShot = !missing && Boolean(d.clip || (d.stills ?? []).length) ? (groups.find(([id]) => id === "upload")?.[1] ?? "") : "";
  const waysBlocks = `${d.fetching ? fetchBlock(d.projectId, at, d.fetching, quiet) : ""}${groups.filter(([id]) => !(onShot && id === "upload")).map(([id, inner]) => group(id, inner)).join("")}${pickForm(d.projectId, at, d)}${d.shelf && isReal(b.picture.kind) ? useKept(d.projectId, at, d.shelf.list) : ""}`;
  const job = missing
    ? { head: b.sound.mode === "sync" ? JOB.clip : JOB.picture, says: unheard.length ? JOB.close : scout && d.hunt ? `<span data-content>${esc(d.hunt.says)}</span>` : scout === "unsent" && d.youtube ? JOB.scout.unsentYoutube : scout ? JOB.scout[scout] : filler === "gen" ? JOB.ways : filler === "you" ? JOB.yours : JOB.crew }
    : need === "waiting"
      ? { head: JOB.look, says: JOB.lookSays }
      : need === "coming"
      ? { head: JOB.coming, says: JOB.comingSays }
      : toRecord
        ? { head: JOB.record, says: JOB.recordSays }
        : { head: JOB.done, says: JOB.doneSays };
  const back = missing && scout === "missed" && d.scoutBack && !d.hunt ? scoutBackSays(d.scoutBack) : "";
  /* A shot of a section told as one scene, changed since and still empty: the scene goes on playing in its place, and the page says so. */
  const covered = missing && Boolean((d.shots ?? []).find((x) => x.section === d.section.id && x.shot === d.i + 1)?.scene);
  const jobPress = `flex:none;display:inline-flex;align-items:center;gap:9px;font-size:${SIZE.secondary};font-weight:600;padding:9px 16px;border-radius:${RADIUS.button};text-decoration:none`;
  const jobBlock = `<section id="job" data-job="${missing ? "picture" : need === "waiting" ? "look" : need === "coming" ? "coming" : toRecord ? "record" : "done"}" class="shot-job">
      <div class="shot-job-head">${missing || need === "waiting" || need === "coming" || toRecord ? "" : `<i aria-hidden="true" class="shot-ok"></i>`}<span>${job.head}</span></div>
      <div style="margin-top:5px;font-size:${SIZE.secondary};line-height:1.5;color:${C.ink70}">${job.says}${back ? ` <span data-content>${back}</span>` : ""}${covered ? ` ${JOB.meanwhile}` : ""}</div>
      ${missing && d.hunt?.read.length ? `<div style="margin-top:12px;font-size:${SIZE.secondary};line-height:1.6;color:${C.ink70}">${HUNT_READ} ${d.hunt.read.map((v) => `<a data-content href="${watchUrl(esc(v.id))}" target="_blank" rel="noopener" style="color:${C.ink}">${esc(v.title)}</a>`).join(", ")}</div>` : ""}
      ${crew ? `<div style="margin-top:12px;display:flex;gap:10px 14px;align-items:center;flex-wrap:wrap">${scout === "looking" ? "" : scout ? `<form data-scout method="post" action="/p/${esc(d.projectId)}/film/shot/scout" style="margin:0"><input type="hidden" name="at" value="${esc(at)}"><button type="submit" style="${jobPress};border:none;cursor:pointer;font-family:inherit;background:${C.ink};color:${C.canvas}">${d.youtube ? (d.hunt ? LOOK_AGAIN : FIND_ON_YOUTUBE) : JOB.scoutGo[scout]}</button></form>${d.youtube && d.hunt ? `<form method="post" action="/p/${esc(d.projectId)}/film/shot/scout" style="margin:0"><input type="hidden" name="at" value="${esc(at)}"><input type="hidden" name="where" value="wider"><button type="submit" style="${quiet}">${LOOK_WIDER} · up to ${SCOUT_CEILING}</button></form>` : ""}` : `<a data-fill href="/p/${esc(d.projectId)}/film/fill" style="${jobPress};background:${C.ink};color:${C.canvas}">${JOB.crewGo}</a>`}${groups.length ? `<span style="font-size:${SIZE.secondary};color:${C.ink70}">${scout === "looking" ? JOB.orBringNow : JOB.orBring}</span>` : ""}</div>` : ""}
      ${missing && groups.length ? `<div class="shot-ways"${crew ? " data-second" : ""}>${groups.map(([id], n) => `<a href="#way-${id}" data-bring="${id}"${n === 0 && (!crew || id === "scout" || (id === "material" && d.material!.fits > 0)) ? ' aria-current="true"' : ""}><span>${WAYS_IN[id][0]}</span><span>${WAYS_IN[id][1]}</span></a>`).join("")}</div>` : ""}
      ${need === "coming" && !d.fetching ? `<div style="margin-top:12px;font-size:${SIZE.secondary}"><a href="/p/${esc(d.projectId)}/film/look?scene=${encodeURIComponent(d.section.id)}" style="color:${C.ink70}">${JOB.keepLink}</a></div>` : ""}
      ${need === "waiting" ? `<div style="margin-top:14px"><a href="/p/${esc(d.projectId)}/film/look?scene=${encodeURIComponent(d.section.id)}" style="${jobPress};background:${C.ink};color:${C.canvas}">${JOB.lookGo}</a></div>` : ""}
      ${toRecord ? `<div style="margin-top:14px;display:flex;gap:10px;align-items:center;flex-wrap:wrap">${missing || need === "waiting" ? `<span style="font-size:${SIZE.secondary};color:${C.ink70}">${JOB.alsoRecord}</span>` : ""}<a data-record href="/p/${esc(d.projectId)}/film/booth?line=${encodeURIComponent(at)}" style="${jobPress};color:${C.ink};background:${C.surface};box-shadow:inset 0 0 0 1.5px rgba(224,106,106,${missing || need === "waiting" ? "0.35" : "0.75"})"><i aria-hidden="true" style="width:10px;height:10px;border-radius:50%;background:${ACCENT.red}"></i>${JOB.recordGo}</a></div>` : ""}
    </section>`;
  /* One thing about how the shot is made: what it is now, why where Aldershot chose it, and the controls that change it, shut until asked for. */
  const row = (id: string, k: string, v: string, sub: string, why: string, body: string): string =>
    body.trim()
      ? `<details data-row="${id}">
        <summary><span class="shot-k">${k}</span><span class="shot-v"><span data-content class="shot-val">${v}</span>${sub ? `<span data-content class="shot-sub">${sub}</span>` : ""}${why}</span><span class="shot-ch" aria-hidden="true">${ROW_CHANGE}</span></summary>
        <div class="shot-in">${body}</div>
      </details>`
      : "";
  /* Said only where it is something other than what the shot already is: a recommendation to do what is done is noise. */
  const recWhy = d.rec && d.rec.way !== b.picture.kind && !(d.rec.way === "wanted" && b.picture.kind === "found") ? `<span id="rec" class="shot-why"><i aria-hidden="true" style="background:#6F8CFF"></i><span><span style="color:#6F8CFF;font-weight:600">Aldershot recommends <span data-content>${REC_SAYS[d.rec.way]}</span>.</span> <span data-content>${esc(d.rec.why)}</span></span></span>` : "";
  /* Something the person put on the shot is what its picture is: said as that, and not as the kind the plan gave it or what Aldershot would have recommended in its place. */
  const onIt = d.clip && CLIP_KINDS.includes(b.picture.kind) && !missing ? (isPhoto(d.clip) ? ROW.photoOn : ROW.clipOn) : null;
  const tinNow = d.wide ? (b.own?.tin ?? (d.i === 0 && d.wide.dissolve ? "dissolve" : "cut")) : "cut";
  const cam = b.camera?.move ?? (photoOn && d.wide?.photos ? "table" : "in");
  const soundRow: [k: string, v: string, sub: string] =
    b.sound.mode === "vo"
      ? [ROW.words, esc(b.sound.text.trim()), unvoiced(b) ? ROW.voNot : ROW.voRec]
      : b.sound.mode === "words"
        ? [ROW.words, esc(b.sound.text.trim()), ROW.onScreen]
        : b.sound.mode === "sync"
          ? [ROW.sound, d.clip?.ownSound ? CLIP_SOUND_NAME : ROW.theirs, esc(b.sound.text.trim())]
          : [ROW.sound, b.sound.mode === "breathe" ? HEAR_TEXT.music : HEAR_TEXT.silence, ""];
  /* The film's shots, beside the page: where this one is among them, and the way to the next without going back. */
  const playAt = new Map((d.shots ?? []).filter((x) => x.look !== "credits").map((x) => [`${x.section}:${x.shot - 1}`, x]));
  const filmList = `<nav class="shot-film" aria-label="${FILM_LIST}">
      <a href="/p/${esc(d.projectId)}/film?scene=${encodeURIComponent(d.section.id)}" data-back>‹ ${BACK_TO_FILM}</a>
      ${d.film.sections
        .map((sec) => {
          /* Shots the film plays over one picture, gathered as the storyboard gathers them: the picture is shown once, on the first, and the rest hang from it. The same words four times down the list read as a fault (the owner: "why is the text all the same here?"). A shot with no picture is a gap of its own, and the picture is shown again after one. */
          const over = new Set(cardsOf(sec, playAt).flatMap((run) => run.filter((i, n) => n > 0 && pictureNeed(sec.blocks[i]) !== "empty" && pictureNeed(sec.blocks[run[n - 1]]) !== "empty")));
          return `${d.film.sections.length > 1 ? `<div data-content class="shot-act">${esc(sec.title)}</div>` : ""}${sec.blocks
              .map((x, i) => {
                const xa = `${sec.id}:${i}`, pl = playAt.get(xa), gap = pictureNeed(x) === "empty";
                const said = isSaid(x) || (x.sound.mode === "words" && x.sound.text.trim().length > 0);
                return `<a href="${shotHref(xa)}"${xa === at ? ' aria-current="true"' : ""} data-shot="${esc(xa)}">
          <span class="shot-th film-thumb"${gap ? " data-gap" : over.has(i) ? ` data-same title="${SAME_PICTURE}"` : ""}>${gap || over.has(i) ? "" : shotThumb(pl, sceneFrameAt(playAt.get(`${sec.id}:0`)?.stage, pl))}</span>
          <span class="shot-li"><span data-content>${x.sound.mode === "sync" && x.sound.said?.trim() ? `“${esc(x.sound.said.trim())}”` : said ? esc(x.sound.text.trim()) : x.sound.mode === "sync" ? CLIP_SOUND : esc(quietSays(x.dur, x.sound.mode, false))}</span><span data-content>${fmt(x.startS)}${unvoiced(x) && isSaid(x) ? `<i title="${JOB.record}"></i>` : ""}</span></span>
        </a>`;
              })
              .join("")}`;
        })
        .join("")}
    </nav>`;
  /* A shot whose picture is in keeps the ways to another one shut, unless one of them has something to show. */
  /* A shot of a section told as one scene: what that scene has on screen while this shot plays, as its small picture in the list has it. */
  const seen = missing ? undefined : sceneFrameAt(playAt.get(`${d.section.id}:0`)?.stage, playAt.get(at));
  const waysBusy = Boolean(d.stock || d.stockVideo || d.stockWhy || d.archive || d.pixabay || d.lib?.q || d.moments?.q || d.fetching || d.link?.said?.search || d.link?.problem || d.link?.linked || d.lib?.talk?.search || d.gen?.busy || d.gen?.why);

  /* A clip that is in is the shot's picture: the frame it comes in on, or the first clip's where several run under the line. */
  const footage = ((x) => (x && (x.clip || x.montage) && !x.scene ? x : null))(playAt.get(at));
  /* Beside the film the picture at the top is the film's own player, on this shot: the page's still is kept only where it is something to press (a picture the camera is aimed on). */
  const see = !d.panel || Boolean(made || photoOn);
  return `<div class="shot-room"${d.panel ? " data-panel" : ""}${d.rev ? ` data-film-rev="${esc(d.rev)}"` : ""}>
    ${d.panel ? "" : filmList}
    <div class="shot-panel">
    ${outSays(d.projectId, d.outs)}
    <div class="shot-head" style="display:flex;gap:8px 14px;align-items:baseline;flex-wrap:wrap">
      <span data-content class="shot-title" style="font-size:${SIZE.pageTitle};font-weight:600;letter-spacing:-0.022em">${esc(d.section.title)}</span>
      <span data-content style="font-size:${SIZE.secondary};color:${C.ink45};font-variant-numeric:tabular-nums">Shot ${d.i + 1} of ${d.section.blocks.length} · ${fmt(b.startS)} to ${fmt(b.endS)}</span>
      <span class="shot-hop">
        ${k > 0 ? `<a href="${shotHref(flat[k - 1])}">Previous shot</a>` : ""}
        ${k + 1 < flat.length ? `<a href="${shotHref(flat[k + 1])}">Next shot</a>` : ""}
      </span>
    </div>
    ${d.rampAsk ? `<div role="status" style="margin-top:12px;font-size:${SIZE.secondary};color:${C.ink}">${RAMP_NEEDS}</div>` : ""}
    ${d.reworded ? `<div role="status" style="margin-top:12px;font-size:${SIZE.secondary};color:${d.reworded === "yes" ? C.ink70 : C.ink}">${d.reworded === "yes" ? REWORDED : NOT_REWORDED}</div>` : ""}
    ${d.saved ? `<div data-content role="status" style="margin-top:12px;font-size:${SIZE.secondary};color:${C.ink70}">${d.saved === 1 ? "Changed. It’s a rule now, so the shot can be put back as planned." : "Changed. They’re rules now, so the shot can be put back as planned."}</div>` : ""}
    <div class="shot-top">
    <div class="shot-see"${see ? "" : " hidden"}${missing ? " data-gap" : ""} style="position:relative;aspect-ratio:16/9;container-type:inline-size;overflow:hidden;border-radius:12px;background:#0B0B0E;box-shadow:inset 0 0 0 1px rgba(255,255,255,0.08)">
      ${
        made && b.shape === "globe"
          ? `${globeCanvas(pictureSrc(made), "shot-globe")}
            <div style="position:absolute;left:4%;top:5%;font-size:2.4cqw;color:#ECECF1;background:rgba(0,0,0,0.6);padding:0.4cqw 1.1cqw;border-radius:0.8cqw">${madeLabel}</div>`
          : made
          ? `<img class="shot-made" src="${esc(pictureSrc(made))}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover">
            <div id="shot-dot"${aimed(b.camera?.move ?? "in") ? "" : " hidden"} style="position:absolute;left:${((b.camera?.focus?.x ?? 0.5) * 100).toFixed(1)}%;top:${((b.camera?.focus?.y ?? 0.5) * 100).toFixed(1)}%;width:14px;height:14px;margin:-7px 0 0 -7px;border-radius:50%;box-shadow:0 0 0 2px #ECECF1, 0 0 0 4px rgba(0,0,0,0.6);pointer-events:none"></div>
            <div style="position:absolute;left:4%;top:5%;font-size:2.4cqw;color:#ECECF1;background:rgba(0,0,0,0.6);padding:0.4cqw 1.1cqw;border-radius:0.8cqw">${madeLabel}</div>`
          : photoOn
          ? `<img class="shot-made" src="${esc(clipSrc(photoOn))}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover">
            <div id="shot-dot"${aimed(b.camera?.move ?? (d.wide?.photos ? "table" : "in")) && !needsDepth(b.camera?.move ?? "in") ? "" : " hidden"} style="position:absolute;left:${((b.camera?.focus?.x ?? 0.5) * 100).toFixed(1)}%;top:${((b.camera?.focus?.y ?? 0.5) * 100).toFixed(1)}%;width:14px;height:14px;margin:-7px 0 0 -7px;border-radius:50%;box-shadow:0 0 0 2px #ECECF1, 0 0 0 4px rgba(0,0,0,0.5);pointer-events:none"></div>`
          : !missing && footage
          ? `<span class="film-thumb" style="position:absolute;inset:0">${shotThumb(footage)}</span>`
          : drawn
          ? `<div style="position:absolute;inset:0;opacity:${pictureNeed(b) === "empty" ? 0.4 : 1}">${drawingSvg(drawn, stillAt(b.dur), b.dur)}</div>`
          : seen?.img
          ? `<img src="${esc(seen.img)}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover">`
          : `<div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;padding:0 12%;text-align:center"><span data-content style="font-size:${seen?.text ? "4.4cqw;font-family:Georgia,serif;color:rgba(236,236,241,0.85)" : "3.2cqw;color:rgba(236,236,241,0.6)"};line-height:1.4">${esc(seen?.text ?? b.picture.what)}</span></div>`
      }
    </div>
    ${jobBlock}
    </div>
    ${d.face ? `<form method="post" action="/p/${esc(d.projectId)}/film/face" id="shot-face" style="margin:12px 0 0;font-size:12.5px;color:${C.ink45}">${d.face === "is" ? FACE_IS : `<input type="hidden" name="at" value="${esc(at)}"><button type="submit" style="font-family:inherit;font-size:12.5px;padding:0;border:none;background:none;color:${C.ink70};text-decoration:underline;text-underline-offset:3px;cursor:pointer">${FACE_GO}</button>`}</form>` : ""}
    ${
      /* The canvas's note on the shot panel, where it is true: a generated picture over a line marked as a claim. */
      b.picture.kind === "gen" && d.claimed && hasWords(b)
        ? `<div style="margin-top:12px;font-size:12.5px;line-height:1.5;color:${C.ink70}">Over a claim, a generated picture is a depiction: it says “Depiction” on screen, and the claim keeps its receipt.</div>`
        : ""
    }
    ${ownLine(b) ? voiceBlock(d.projectId, at, d.voice ?? null) : ""}
    ${missing ? `<div class="shot-bring">${waysBlocks}</div>` : onShot ? `<div class="shot-bring" data-on-shot>${onShot}</div>` : ""}
    <form method="post" action="/p/${esc(d.projectId)}/film/shot" style="margin:0">
      <input type="hidden" name="at" value="${esc(at)}">
      <div class="shot-made-head">${MADE_HEAD}</div>
      <div class="shot-rows">
      ${row(
        "picture",
        ROW.picture,
        post ? POST_ROW : scout ? ROW.realNot[scout === "looking" ? "looking" : "not"] : onIt ?? WAY_TEXT[way].name,
        post ? `<a href="${esc(post)}" target="_blank" rel="noopener noreferrer" style="color:inherit">${esc(post.replace(/^https:\/\//, ""))}</a>` : isCode(b.picture.what) ? "" : esc(mapReads(b.picture.what)),
        onIt ? "" : recWhy,
        `<div data-content style="font-size:11.5px;color:rgba(236,236,241,0.6)">${esc(wayNow(b))}</div>
      <div style="margin-top:8px;font-size:12.5px;color:${C.ink70}">Every shot starts as a sketch. Make it…</div>
      <div style="margin-top:8px;display:flex;flex-direction:column;gap:2px">${ways}</div>
      <label for="shot-what" style="display:block;margin:14px 0 6px;font-size:12.5px;color:${C.ink70}">What it shows — for a title card, the words on it</label>
      <input id="shot-what" name="what" type="text" required maxlength="400" value="${esc(b.picture.what)}" style="${field}"><input type="hidden" name="what_was" value="${esc(b.picture.what)}"><input type="hidden" name="kind_was" value="${way}">
      ${inked ? wordsForm(inked, field, head) : ""}
      ${b.picture.kind === "sketch" ? drawAs(d.projectId, quiet, inked?.drawing ?? null, d.claim?.on ? d.claim.receipt : null, head) : ""}`
      )}
      ${row("sound", soundRow[0], soundRow[1], soundRow[2], "", sound)}
      ${row(
        "told",
        ROW.told,
        DEVICE_TEXT[b.device ?? "held"].name,
        "",
        "",
        /* How it's told: the canvas's devices, the ones that are built. Only your own words can move; a speed ramp goes over a still or someone else's shot. */
        tellings.length > 1
          ? `<div style="display:flex;flex-direction:column;gap:2px">${tellings
              .map(
                (id) => `<label style="display:flex;gap:10px;align-items:flex-start;padding:9px 11px;border-radius:8px;background:#141418;cursor:pointer">
                <input type="radio" name="device" value="${id}"${id === (b.device ?? "held") ? " checked" : ""} style="margin:3px 0 0;accent-color:${C.ink}">
                <span style="min-width:0;flex:1"><span style="display:block;font-size:13px;font-weight:600">${DEVICE_TEXT[id].name}</span><span style="display:block;margin-top:2px;font-size:12px;line-height:1.5;color:${C.ink45}">${DEVICE_TEXT[id].line}</span>${
                  id === "ramp"
                    ? `<span style="display:block;margin-top:9px;font-size:12px;color:${C.ink70}">${RAMP_SPAN_ASK}</span>
                  <input name="ramp_span" type="text" maxlength="60" aria-label="${RAMP_SPAN_ASK}" placeholder="${RAMP_SPAN_EG}" value="${esc(b.ramp ? spanSays(b.ramp.span) : (spanIn(`${b.sound.text} ${b.picture.what}`)?.said ?? ""))}" style="${field};margin-top:5px">
                  <span style="display:block;margin-top:9px;font-size:12px;color:${C.ink70}">${RAMP_FROM_ASK}</span>
                  <input name="ramp_from" type="date" aria-label="${RAMP_FROM_ASK}" value="${b.ramp?.from !== undefined ? dayField(b.ramp.from) : ""}" style="${field};margin-top:5px;max-width:200px;color-scheme:dark">`
                    : id === "montage"
                      ? `<select name="montage_does" aria-label="What the montage is for" style="${field};margin-top:9px;color-scheme:dark"><option value="">${DOES_NONE}</option>${DOES.map((x) => `<option value="${x}"${b.montage?.does === x ? " selected" : ""}>${DOES_SAYS[x]}</option>`).join("")}</select><span style="display:flex;flex-direction:column;gap:6px;margin-top:9px">${(
                          [
                            ["montage_glitch", MONTAGE_GLITCH, Boolean(b.montage?.glitch)],
                            ["montage_count", MONTAGE_COUNT, Boolean(b.montage?.count)],
                            ["montage_beeps", MONTAGE_BEEPS, Boolean(b.montage?.beeps)],
                            /* Only where the film's music has a beat to cut on. */
                            ...(d.beat ? ([["montage_music", MONTAGE_MUSIC, Boolean(b.montage?.music)]] as const) : []),
                          ] as ReadonlyArray<readonly [string, string, boolean]>
                        )
                          .map(([name, says, on]) => `<label style="display:flex;gap:8px;align-items:center;font-size:12px;color:${C.ink70};cursor:pointer"><input type="checkbox" name="${name}" value="1"${on ? " checked" : ""} style="margin:0;accent-color:${C.ink}">${says}</label>`)
                          .join("")}</span>`
                      : ""
                }</span>
              </label>`,
              )
              .join("")}</div>`
          : ""
      )}
      ${row("look", ROW.look, LOOK_NAME[b.look ?? d.look ?? LOOK_DEFAULT], "", "", b.picture.kind === "gen" ? `${lookForm(b, d.look ?? LOOK_DEFAULT, made, head)}${shapeForm(b, head)}` : "")}
      ${row(
        "camera",
        ROW.camera,
        MOVE_TEXT[cam],
        "",
        "",
        /* The camera moves a picture. A globe turns by itself. */
        b.picture.kind === "gen" && b.shape !== "globe"
          ? cameraForm(b, Boolean(made), head, d.projectId, made ? depthOfShot(d.drawings, { section: d.section.id, i: d.i }, d.now ?? Date.now()) : null, quiet)
          : photoOn
            ? /* And a photo of the person's own: the canvas's "photo (with how it moves)". */
              cameraForm(b, true, head, d.projectId, null, quiet, true, d.wide?.photos ? "table" : "in")
            : ""
      )}
      ${row("length", ROW.length, `${b.dur} ${b.dur === 1 ? "second" : "seconds"}`, esc(lengthNote(d.film)), "",
        /* The canvas's Length (its − and + set a second at a time; here it is a number, saved with the rest). */
        `<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><label for="shot-secs" style="font-size:13px;font-weight:600">Length</label>
          <input id="shot-secs" name="secs" type="number" inputmode="numeric" min="${MIN_BLOCK_S}" max="${MAX_SHOT_S}" step="1" value="${b.dur}" style="${field};width:76px;text-align:center;font-variant-numeric:tabular-nums">
          <input type="hidden" name="secs_was" value="${b.dur}">
          <span style="font-size:13px;color:${C.ink70}">seconds</span></div>`
      )}
      ${row("on-top", ROW.comes, tinNow === "dissolve" ? ROW.dissolve : ROW.cut, b.own?.music && b.own.music !== "plain" ? `The music ${MUSIC_SAYS[b.own.music]}.` : "", "", onTop(d, head))}
      </div>
      ${
        d.oldTake
          ? `<div style="margin-top:10px;font-size:${SIZE.secondary};line-height:1.6;color:${C.ink70}">You recorded the old words. Record these, or put the old words back.
              <div style="margin-top:8px;display:flex;gap:8px;flex-wrap:wrap">
                <a href="/p/${esc(d.projectId)}/film/booth?line=${encodeURIComponent(at)}" style="${quiet};display:inline-block;text-decoration:none">Record it again</a>
                <button type="submit" formaction="/p/${esc(d.projectId)}/film/shot/back" name="which" value="line" formnovalidate style="${quiet}">Put the old words back</button>
              </div>
            </div>`
          : ""
      }
      <div style="margin-top:20px;display:flex;gap:10px;align-items:center;flex-wrap:wrap">
        <button type="submit" style="${button};background:${C.ink};color:${C.canvas}">${SAVE_SHOT}</button>
        ${d.edited ? `<button type="submit" formaction="/p/${esc(d.projectId)}/film/shot/back" name="which" value="all" formnovalidate style="${quiet}">Put it back as planned</button>` : ""}
        <span style="flex:1 1 200px;min-width:0;font-size:${SIZE.meta};line-height:1.5;color:${C.ink45}">Your first version is kept, so you can always go back.</span>
      </div>
    </form>
    ${
      /* A shot whose picture is in: the ways to give it another are one press away, and open by themselves when one of them has something to show. */
      missing || !waysBlocks.trim() ? "" : `<details data-other${waysBusy ? " open" : ""}><summary><span>${OTHER_PICTURE}</span></summary>${waysBlocks}</details>`
    }
    ${shotNote(d.projectId, at, b.own?.over?.note ?? "", field, button)}
    ${d.lift ? `<div style="margin:14px 0;font-size:${SIZE.secondary};line-height:1.55;color:${C.ink70}">${d.lift.why ? `<div data-content role="alert" style="margin-bottom:4px;color:${C.ink}">${esc(d.lift.why)}</div>` : ""}<span>${LIFT_FROM}</span> <a data-content href="${esc(d.lift.href)}" style="color:${C.ink}">${esc(d.lift.says)}</a></div>` : ""}
    ${d.drawn ? drawnCard(d.projectId, d.drawn, at) : ""}
    ${d.over ? `<details data-over${d.over.problem || !noOver(d.over.over) || d.over.heard?.linger || (d.over.heard?.rant ?? "off") !== "off" ? " open" : ""}><summary><span>${OVER_HEAD}</span></summary>${overBlock(d.projectId, at, d.over)}</details>` : ""}
    ${d.claim && hasWords(b) ? claimForm(d.projectId, at, d.claim, field, button) : ""}
    ${takeOut(d.projectId, at, d.outs)}
    ${made && b.shape === "globe" ? globeStillScript() : made || photoOn ? FOCUS_SCRIPT : ""}
    ${OPEN_SCRIPT}
    ${d.follow ?? ""}
    ${d.settle && d.clip?.stock && !isPhoto(d.clip) && d.clip.fromMs === 0 ? settleScript(b.dur) : ""}
    ${d.panel ? PANEL_SCRIPT : ""}
    </div>
  </div>`;
}
