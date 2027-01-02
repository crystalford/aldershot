/**
 * THE PLAN AT FILM SCALE: acts → sections → the two-column script.
 *
 * Doc 21 (`docs/handoff/21-THE-PLAN-IS-THE-ROOM.md`), build phase 1. The plan
 * in src/plan.ts is a claim and a handful of beats — right for a five-minute
 * cut, and nowhere to put a twenty-minute film. This is the same idea one
 * level up: a film has acts, an act has sections (a section is a beat at film
 * scale, and every one RAISES a question or ANSWERS one), and a section is a
 * two-column script — rows of a picture and a sound, each with a duration.
 *
 * WHAT IS STORED AND WHAT IS NOT. The plan is stored; the film is computed.
 * Nothing here holds a start time, a total or an act boundary — `computeFilm`
 * derives all three from the plan and the rules every time, which is
 * invariant 1 applied to structure rather than moments. `parseFilmPlan` is a
 * closed schema, so a plan that arrives carrying a `total` fails visibly
 * instead of becoming a second source of truth that drifts.
 *
 * WHAT A RULE IS HERE. "Open cold on Mariner 4", "trim The cuts to 1:05", "add
 * Both were true", "leave The fire out" — each is a rule object (order, len,
 * declare, drop) with an `on` switch, never an edit to the plan. Switch the
 * rule off and the film is what it was (invariant 6).
 *
 * A BLOCK'S DURATION IS A TARGET, NOT A TIMESTAMP (invariant 2). A len rule
 * re-fits a section by stretching or squeezing the blocks that can move, and
 * leaves alone the two kinds that cannot: someone else speaking in their own
 * words, and a take you have already recorded. When those alone are longer
 * than the length asked for, the rule does not fit — and says so, with the
 * shortest the section can be, rather than quietly cutting somebody off.
 */

import type { MeIs } from "./screen-me.ts";
import { overOf, type Over } from "./film-over.ts";
import { fmt } from "./rules.ts";
import { LOOKS, type Look } from "./picture-look.ts";
import { rampOf, type Ramp } from "./film-ramp.ts";
import { montageOf, type Montage } from "./film-montage.ts";

/* "gen" is the canvas's kind for a picture that is generated (Studio.dc.html,
   `pk === "gen"`): a still made by a picture maker (src/picture-makers.ts),
   in one of the looks (src/picture-look.ts), labelled wherever it plays. A person chooses it for a
   shot; nothing here turns a shot into one by itself (invariant 8). */
export const PICTURES = ["you", "archive", "sketch", "found", "wanted", "card", "hold", "gen"] as const;
/* "ghost" is the canvas's word for a drawing described and not yet made
   (Studio.dc.html, `DRAWN`). No plan arrives with it; src/film-drawings.ts
   derives it for every sketch and card Sketch hasn't drawn. */
export const PICTURE_STATES = ["have", "found", "wanted", "figures", "drafted", "approved", "ghost"] as const;
/* "words" is a line nobody says: it is shown on the picture, a sentence at a
   time, and there is nothing to record (decision 61, `toldPlan`). */
export const SOUNDS = ["vo", "sync", "breathe", "silence", "words"] as const;
/**
 * WHAT A PERSON CAN SAY A SHOT IS HEARD AS, from its page. A plan gives each
 * shot a sound; this is the person changing it: "music" makes it a shot the
 * film's music carries (a plan's "breathe"), "silence" a planned silence,
 * and "line" puts back the line it had. Someone else's words ("sync") are
 * not something to choose: they come with a picture.
 */
export const HEARS = ["line", "music", "silence"] as const;
export type Hear = (typeof HEARS)[number];
/** What a shot made a music shot says its sound is, as a plan's own music shots do. */
export const MUSIC_TEXT = "Music";

export const SOUND_STATES = ["rec", "draft", "have", "found", "wanted", ""] as const;
export const QUESTIONS = ["raises", "answers"] as const;

export type PictureKind = (typeof PICTURES)[number];
export type PictureState = (typeof PICTURE_STATES)[number];
export type SoundMode = (typeof SOUNDS)[number];
export type SoundState = (typeof SOUND_STATES)[number];

/**
 * How a shot is told, when it isn't simply held (the canvas's `DEVICES`).
 * Two are built: "kinetic", the spoken words big and moving over the picture,
 * "ramp", a long stretch of time raced through on a clock and then stopped
 * on the moment (src/film-ramp.ts), and "montage", the shot's pictures cut
 * through on a beat (src/film-montage.ts).
 * A stored plan never carries one — it is set by a shot rule.
 */
export const DEVICES = ["held", "kinetic", "ramp", "montage"] as const;
export type Device = (typeof DEVICES)[number];

/**
 * A shot's own choice against a film-wide rule — the canvas's "On top, and
 * in and out": "Defaults come from Rules; change any of them here, for this
 * shot." Three are built, the three the film-wide rules decide: the credit
 * line on a found shot, captions on a spoken line, and how the shot comes
 * in. A key that is absent follows the rule. A stored plan never carries
 * one — it is set by a shot rule.
 */
export const TINS = ["cut", "dissolve"] as const;
export type Tin = (typeof TINS)[number];
export interface ShotOwn {
  credit?: boolean;
  captions?: boolean;
  tin?: Tin;
  /** What the music does here (decision 109). Hold music, and the film's own coming back, last to the end of the section; "plain" is nothing said, which takes back what was. */
  music?: MusicHere;
  /** Words on the screen, and the words the picture jumps in on (src/film-over.ts). Empty takes back what was. */
  over?: Over;
}
export const MUSIC_HERE = ["up", "down", "none", "out", "hold", "film", "plain"] as const;
export type MusicHere = (typeof MUSIC_HERE)[number];

/**
 * THE CAMERA ON A STILL — the canvas's five moves (Studio.dc.html, `moves`):
 * a slow push in, a drift left or right, a punch in to a detail, or none.
 * A punch lands on a point of the picture, as fractions of its width and
 * height from the top left; the middle when none is given. Absent means the
 * slow push in, which is what a still does unless a shot rule says. It
 * moves a generated picture — the one kind of still a film has yet.
 *
 * AND TWO THAT NEED THE PICTURE'S DEPTH READ (decision 47, src/depth-move.ts),
 * which the canvas doesn't draw: parallax, where the camera slides and near
 * things move more than far ones, and a rack focus, which pulls the focus to
 * a point — the same kind of point a punch lands on. Until the depth has
 * been read the shot plays as the slow push in (src/film-player.ts).
 */
export const MOVES = ["in", "left", "right", "punch", "still", "parallax", "rack"] as const;
export type Move = (typeof MOVES)[number];
/**
 * And one that isn't the canvas's: "read", for a page or a screenshot the
 * person brought (src/film-player.ts, READ_BAND). Kept beside the canvas's
 * seven rather than among them, so the list that is checked against the
 * prototype stays the prototype's.
 *
 * And "reveal", which is the canvas's but not among its camera moves: there
 * it is a way to tell a scene ("Archive reveal": "Start tight on a detail,
 * pull back until the whole thing is seen."). On a still that is a camera
 * move and nothing else — a punch in, run backwards — so it is built as
 * one, aimed at the detail it starts on.
 */
/**
 * And "table": a real picture filmed lying on a table, lit, the camera
 * drifting over it (src/photo-table.ts). What a photo does unless its shot
 * says otherwise, while the film-wide rule "photos" is on.
 */
export const CAMERA_MOVES = [...MOVES, "read", "reveal", "table"] as const;
export type CameraMove = (typeof CAMERA_MOVES)[number];
/** The moves that are aimed at a point of the picture. */
export const aimed = (move: string): boolean => move === "punch" || move === "rack" || move === "read" || move === "reveal" || move === "table";
export interface Camera {
  move: CameraMove;
  /** Where a punch lands, or a rack focus ends up sharp: 0 to 1 across, 0 to 1 down. */
  focus?: { x: number; y: number };
}

/**
 * WHAT A GENERATED PICTURE IS FOR: a picture to look at ("flat", which is
 * what one is unless a shot rule says), or the surface of a globe that code
 * turns (src/globe.ts). A different shape is a different picture — the
 * maker is asked for something else — so changing it is an edit to the
 * shot's picture: what was made for the old shape is left out.
 */
export const SHAPES = ["flat", "globe"] as const;
export type Shape = (typeof SHAPES)[number];

/**
 * THE TWO QUESTIONS ASKED OF A SHOT'S SOUND, here once. A line of the
 * person's own is theirs whether it is said or shown as words on the picture
 * (decision 61): it can be rewritten, directed for, and moved. And a shot has
 * words when anybody's are on it, said or shown: those can be a claim, name
 * someone, and need a receipt. Only what is about a VOICE (recording it, a
 * take, captions, the voice's length) asks for "vo" by name.
 */
export const ownLine = (b: { sound: { mode: string } }): boolean => b.sound.mode === "vo" || b.sound.mode === "words";
export const hasWords = (b: { sound: { mode: string } }): boolean => ownLine(b) || b.sound.mode === "sync";

/** One row of the two-column script. */
export interface PlanBlock {
  /** A generated picture wrapped on a turning globe, when a shot rule has said. Absent means a picture to look at. */
  shape?: "globe";
  /** How the shot is told, when a shot rule has said. Absent means held. */
  device?: Device;
  /** For a speed ramp: the stretch of time it races through. There exactly when `device` is "ramp". */
  ramp?: Ramp;
  /** For a montage: whether its cuts arrive torn and whether it counts down. There exactly when `device` is "montage". */
  montage?: Montage;
  /** How the camera moves on the shot's still, when a shot rule has said. Absent means the slow push in. */
  camera?: Camera;
  /** The look this shot's generated picture is made in, when a shot rule has given it its own. Absent means the film's. */
  look?: Look;
  /** Where this shot keeps its own choice against a film-wide rule. Absent means it follows them all. */
  own?: ShotOwn;
  /** Whole seconds. A target the solver fits, never a place on a timeline. */
  dur: number;
  picture: { kind: PictureKind; what: string; status: PictureState; /** Found by its link, and the person is who chose it. Set by a rule, never stored. */ yours?: true };
  sound: { mode: SoundMode; text: string; status: SoundState; /** It is a line of somebody's recording, not one for the person to read (src/film-voices.ts). Never in a stored plan. */ voiced?: true; /** The line this shot was written with, while its clip's own sound is heard instead (src/film-clips.ts, withClipSound). Never in a stored plan. */ under?: string; /** What is said in the clip, as the script has it, where the shot was written as somebody's own words: shown on the page, and written on no picture. Never in a stored plan. */ said?: string };
  /** Set by a shot rule, never stored: a person made this shot music or silence, and it has a line to go back to (HEARS). */
  heard?: "music" | "silence";
}

export interface PlanSection {
  id: string;
  /** Index into FilmPlan.acts. */
  act: number;
  title: string;
  question: { kind: (typeof QUESTIONS)[number]; text: string };
  blocks: PlanBlock[];
}

export interface FilmPlan {
  /** The one sentence the film argues. */
  claim: string;
  /** What the person asked for. The film's real length is computed. */
  targetS: number;
  acts: string[];
  sections: PlanSection[];
}

/** Part of a frame: left, top, right, bottom, each from 0 to 1. */
export type Box = [number, number, number, number];
/** A clip cut to under a line that has one already. */
export interface NextClip { /** What is seen in it, as the script says. */ what?: string; url: string; atS?: number; tillS?: number; who?: string; terms?: string; crop?: Box; look?: ClipLook }
/**
 * HOW A QUIET CLIP IS SHOWN (decision 101): where on the screen it is, the
 * rest of it black; how fast it runs, as a part of its own speed; and a few
 * words in the corner while it is on ("2013"). And one that is heard: which
 * moments of it a tone is played over, in seconds from where it comes in.
 * The person's, from the script.
 */
export interface ClipLook { /** How long it is on, in seconds, where nobody talks over it (decision 286): to the frame. */ for?: number; /** What they say in it becomes the music that carries on after them (src/film-rant.ts). */ rant?: true; /** Turned up or down by the person, in dB, for a clip that is heard: on top of what Studio sound does, which never takes it back. */ volume?: number; /** A recording of a screen, shown whole: it doesn't go in to where things happen (src/screen-zoom.ts). */ whole?: true; /** How the person who recorded that screen is in it: filling the picture, or not there. In the corner when it doesn't say (src/screen-me.ts). */ me?: MeIs; /** Words to be found on it, for a photo of a page (src/page-words.ts). */ read?: string; /** It goes on from where its video was last left in the film (src/film-carry.ts). */ carry?: true; place?: Box; rate?: number; corner?: string; bleep?: Array<[number, number]>; /** Parts of the screen with a plain grey bar over them while it is on: names in a chat. */ cover?: Box[]; /** One that is heard, given to a part of a second: how far in its sound stops, exactly, with no looking for a gap to stop in. */ stop?: number; /** It is stopped where the clip before it had got to, and the colour goes out of it (decision 108). */ freeze?: true; /** Their eyes are held on one point, the same one as the clips marked like it either side (src/face-lock.ts, decision 114). */ face?: true; /** Somebody else's line cut in to answer what was just said (decision 116): it comes in on the last word, with nothing round it, and is gone. */ cutin?: true; /** On at the same time as the others under its line, each in its own part of the screen (decision 119). */ beside?: true; /** And of two side by side, one and then the other, from side to side, faster each time (src/film-montage.ts, swingFor). */ swing?: true; /** Or each on an old television in a dark room (src/film-screens.ts). */ old?: true; /** One that is heard stays on them this long after their last word, with nothing said (decision 122). */ linger?: number; /** What was just heard, played over again after the picture runs back to it (decision 123). */ again?: true; /** One of several under a line, cut to on this word of it and not where a phrase starts (decision 147). */ on?: string; /** What it covers is gone with as it moves (decision 148). */ follow?: true; /** One that is heard starts and stops at the times given, wherever its words fall (decision 150). */ exact?: true; /** It starts on the best moment of their face near the time given, or the next best after that (src/face-best.ts, decision 161). */ best?: number }
/** The most words bleeped in one clip, and the longest a bleep is. */
export const COVERS_MOST = 6, BLEEPS_MOST = 20, BLEEP_LONGEST_S = 5;
/** The slowest a clip is run, and the most words in its corner. */
/** How long somebody can be held on after their last word, and how long they are when nobody says. */
export const LINGER_LEAST_S = 0.5, LINGER_MOST_S = 5, LINGER_S = 1.5;
/** The most words to be found on a page, in letters. */
export const READ_MOST = 240;
export const RATE_LEAST = 0.25, CORNER_MOST = 24, /** The words a cut lands on, as many as tell it from the others in the line. */ ON_MOST = 80;
const isBox = (b: unknown): b is Box => Array.isArray(b) && b.length === 4 && b.every((n) => typeof n === "number" && n >= 0 && n <= 1) && b[0] < b[2] && b[1] < b[3];
/** What one is made of. Each has an entry in the manual (src/guide.ts). */
/** How many moments of a face there are to choose from. */
export const BEST_MOST = 5;
/** How far one clip is turned by the person, in dB: a whole number, up or down (decision 252). */
export const LOUDER_MOST = 12, QUIETER_MOST = 24;
export const isVolume = (n: unknown): n is number => typeof n === "number" && Number.isInteger(n) && n !== 0 && n <= LOUDER_MOST && n >= -QUIETER_MOST;
export const LOOK_KEYS = ["place", "rate", "corner", "bleep", "cover", "stop", "freeze", "face", "cutin", "beside", "swing", "old", "linger", "again", "on", "follow", "exact", "best", "carry", "read", "whole", "me", "volume", "rant", "for"] as const satisfies ReadonlyArray<keyof ClipLook>;
/** A look as a rule or a row holds it: only what one is made of, or null. */
export function lookOf(v: unknown): ClipLook | null {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>, keys = Object.keys(o);
  if (!keys.length || keys.some((k) => !(LOOK_KEYS as readonly string[]).includes(k))) return null;
  if ((o.freeze !== undefined && o.freeze !== true) || (o.face !== undefined && o.face !== true) || (o.cutin !== undefined && o.cutin !== true) || (o.beside !== undefined && o.beside !== true) || (o.again !== undefined && o.again !== true)) return null;
  if (o.whole !== undefined && o.whole !== true) return null;
  if (o.me !== undefined && o.me !== "full" && o.me !== "off") return null;
  if (o.swing !== undefined && (o.swing !== true || !o.beside)) return null;
  if (o.old !== undefined && (o.old !== true || !o.beside || o.swing)) return null;
  if (o.for !== undefined && !(typeof o.for === "number" && o.for >= FOR_LEAST_S - 0.001 && o.for <= FOR_MOST_S)) return null;
  if (o.linger !== undefined && !(typeof o.linger === "number" && o.linger >= LINGER_LEAST_S && o.linger <= LINGER_MOST_S)) return null;
  if (o.stop !== undefined && !(typeof o.stop === "number" && Number.isFinite(o.stop) && o.stop > 0)) return null;
  if (o.cover !== undefined && !(Array.isArray(o.cover) && o.cover.length > 0 && o.cover.length <= COVERS_MOST && o.cover.every(isBox))) return null;
  if (o.place !== undefined && !isBox(o.place)) return null;
  if (o.rate !== undefined && !(typeof o.rate === "number" && o.rate >= RATE_LEAST && o.rate < 1)) return null;
  if (o.follow !== undefined && (o.follow !== true || !o.cover)) return null;
  if (o.exact !== undefined && (o.exact !== true || !o.stop)) return null;
  if (o.carry !== undefined && (o.carry !== true || o.cutin || o.again || o.freeze || o.exact)) return null;
  if (o.best !== undefined && !(typeof o.best === "number" && Number.isInteger(o.best) && o.best >= 1 && o.best <= BEST_MOST)) return null;
  if (o.on !== undefined && !(typeof o.on === "string" && o.on.trim() && o.on.length <= ON_MOST)) return null;
  if (o.read !== undefined && !(typeof o.read === "string" && o.read.trim() && o.read.length <= READ_MOST)) return null;
  if (o.corner !== undefined && !(typeof o.corner === "string" && o.corner.trim() && o.corner.length <= CORNER_MOST)) return null;
  if (o.volume !== undefined && !isVolume(o.volume)) return null;
  if (o.rant !== undefined && o.rant !== true) return null;
  const b = o.bleep as Array<[number, number]> | undefined;
  if (b !== undefined && !(Array.isArray(b) && b.length > 0 && b.length <= BLEEPS_MOST && b.every((x) => Array.isArray(x) && x.length === 2 && x.every((n) => typeof n === "number" && Number.isFinite(n)) && x[0] >= 0 && x[1] > x[0] && x[1] - x[0] <= BLEEP_LONGEST_S))) return null;
  return { ...(o.for ? { for: o.for as number } : {}), ...(o.rant ? { rant: true as const } : {}), ...(o.volume ? { volume: o.volume as number } : {}), ...(o.whole ? { whole: true as const } : {}), ...(o.me ? { me: o.me as MeIs } : {}), ...(o.read ? { read: o.read as string } : {}), ...(o.carry ? { carry: true as const } : {}), ...(o.place ? { place: o.place as Box } : {}), ...(o.rate ? { rate: o.rate as number } : {}), ...(o.corner ? { corner: o.corner as string } : {}), ...(o.cover ? { cover: o.cover as Box[] } : {}), ...(o.stop ? { stop: o.stop as number } : {}), ...(o.freeze ? { freeze: true as const } : {}), ...(o.face ? { face: true as const } : {}), ...(o.best ? { best: o.best as number } : {}), ...(o.cutin ? { cutin: true as const } : {}), ...(o.beside ? { beside: true as const } : {}), ...(o.swing ? { swing: true as const } : {}), ...(o.old ? { old: true as const } : {}), ...(o.linger ? { linger: o.linger as number } : {}), ...(o.again ? { again: true as const } : {}), ...(o.on ? { on: o.on as string } : {}), ...(o.follow ? { follow: true as const } : {}), ...(o.exact ? { exact: true as const } : {}), ...(b ? { bleep: b.map(([x, y]) => [x, y] as [number, number]) } : {}) };
}
/** The most clips one line runs through: a montage's most (src/film-montage.ts). */
export const CLIPS_A_LINE = 60;
/** And the most on the screen at once: a wall with more has nothing in it big enough to see. */
export const CLIPS_AT_ONCE = 8;
/** The video's frames in a second, and the least and the most a clip is told to be on for: two frames, which is as short as a picture can be and still be seen, and a minute. */
export const FRAMES_A_S = 30, FOR_LEAST_S = 2 / FRAMES_A_S, FOR_MOST_S = 60;

export type SectionRuleKind = "len" | "order" | "declare" | "drop" | "picture" | "sound" | "shot" | "claim" | "link" | "pick" | "space";

/**
 * How a source stands to the claim, in the canvas's three words: the thing
 * itself (confirmed), someone reporting it (secondary), or only that somebody
 * said so (attributed). It is what whoever gave the source said it is, and is
 * never worked out here.
 */
export const STANDINGS = ["confirmed", "secondary", "attributed"] as const;
export type Standing = (typeof STANDINGS)[number];

/**
 * What backs a claim: where it is, the words in it that back the line, and
 * who or what it is. `url` is "" for a source that is named and has no link
 * (a page of a book, a broadcast), and then `from` is what names it.
 */
export interface Receipt {
  url: string;
  says: string;
  from: string;
  /** Scout's find it was taken from, when it was: he checked the words are there. */
  find?: string;
  /** How the source stands to the claim, when somebody said. */
  standing?: Standing;
}

export interface SectionRule {
  id: number | string;
  kind: SectionRuleKind;
  on: boolean;
  /** What it reads as. The rule IS this sentence. */
  text?: string;
  /** The section it acts on — for `declare`, the id of the section it adds. */
  section: string;
  /** len: the section's new length, whole seconds. sound: the shot's, once a take is measured. shot: the shot's, set by hand. */
  secs?: number;
  /** order: to the front of the film … */
  first?: boolean;
  /** … or straight after this section. Also where `declare` puts its section. */
  after?: string;
  /** declare: the section somebody said yes to. */
  declared?: PlanSection;
  /** picture: which shot in the section, by its place in it, from 0. */
  block?: number;
  /** picture: what that shot's picture now is. "approved" is a keep; "wanted" sends it back. */
  status?: PictureState;
  /** picture: it is a link the person chose (src/film-crew.ts, linkFinds). Worked out, never stored. */
  yours?: true;
  /** sound: what that shot's sound now is. "rec" once a take of the line is in. */
  sound?: SoundState;
  /** shot: what the shot's picture now is — who makes it, and what it shows. */
  picture?: { kind: PictureKind; what: string };
  /** shot: the words of the line, rewritten. */
  line?: string;
  /** shot: how the shot is told. "held" puts it back to one picture under the words. */
  device?: Device;
  /** shot: with device "ramp", the stretch of time it races through. A ramp rule without one changes nothing. */
  ramp?: Ramp;
  /** shot: with device "montage", what it has beyond being one (src/film-montage.ts). Only a montage carries it. */
  montage?: Montage;
  /** shot: how the camera moves on its still. Any choice holds, the slow push among them. */
  camera?: Camera;
  /** shot: the look its generated picture is made in, when it isn't the film's (src/picture-look.ts). */
  look?: Look;
  /** shot: what its generated picture is for. "flat" puts it back to a picture to look at. */
  shape?: Shape;
  /** shot: its own choice against a film-wide rule — only the keys it sets. */
  own?: ShotOwn;
  /** shot: what is heard on it — music carrying it, silence, or ("line") its line back (HEARS). */
  hear?: Hear;
  /**
   * Not stored, and never parsed: set when a rule that is on is not being
   * obeyed because of where a film-wide rule stands (`heldByStrict`). A held
   * rule reads as off everywhere, and says why.
   */
  held?: "strict";
  /** claim: what backs the line. Absent means nothing does yet — which is a thing a claim can say. */
  receipt?: Receipt;
  /**
   * link: where the person says the shot's real picture is, and from which
   * second. Linked, never downloaded (invariant 9); nothing here checks it,
   * and the film says so wherever it shows it (src/film-crew.ts, linkFinds).
   */
  link?: { url: string; atS?: number; /** Where the part to use ends, whose it is and on what terms, as the person's script says (src/film-cues.ts). Their word, never checked. */ tillS?: number; who?: string; terms?: string; /** Found by Scout, who read what is said there (src/film-hunt.ts): the video's name and the words he chose it for. */ by?: "scout"; title?: string; said?: string; /** The part of its frame to show: left, top, right, bottom, as parts of it. What a copy has round its edges is left out. */ crop?: Box; /** How it is shown there (decision 101). */ look?: ClipLook; /** More clips under the same line, cut to in this order after it, each for an equal share of it (decision 99). */ then?: NextClip[] };
  /**
   * pick: which of a line's takes, or a shot's drawings, is the one in the
   * film — the canvas's "Use this one" and "Pick one to put it back". The
   * newest is in the film until one is picked; one made after the pick is
   * newer than it, and is in the film again (src/film-store.ts, `picked`).
   */
  take?: string;
  drawing?: string;
  /** sound: the take is a line of somebody's recording (src/film-voices.ts), so it is heard even in a film told in words, and it isn't a line for the person to read. Not stored, and never parsed. */
  voiced?: true;
  /** When it was said, from storage. Orders the person's rules among the crew's finds (src/film-crew.ts). */
  at?: number;
}

export interface ComputedBlock extends PlanBlock {
  startS: number;
  endS: number;
  /** How long its picture stays after its own length: a breath after its last word, and space asked for (src/film-pace.ts). `endS` is after it. */
  breath?: number;
  /** How long its line is read for, first word to last, once it is recorded and measured (src/film-takes.ts, `readsIn`): the shot is on for that and its breath, whatever `dur` was planned as. */
  readS?: number;
  /**
   * Its picture was changed after its section's scene was made (src/film-store.ts, scenesMade):
   * the shot is the person's again and not the scene's. Empty, it waits for
   * its picture like any shot, while the scene goes on playing in its place;
   * with a picture, the film cuts to it (src/film-staged.ts, decision 73).
   */
  apart?: true;
}

export interface ComputedSection {
  id: string;
  /** Its number in the film as it now stands, from 1. */
  n: number;
  act: number;
  title: string;
  question: PlanSection["question"];
  startS: number;
  endS: number;
  durS: number;
  blocks: ComputedBlock[];
}

export interface ComputedFilm {
  sections: ComputedSection[];
  totalS: number;
  /** Positive when the film runs over what was asked for. */
  overS: number;
  acts: Array<{ name: string; startS: number; endS: number }>;
  voice: { totalS: number; recordedS: number; wordsToGo: number };
  /** Sections a drop rule has taken out. Out, not deleted. */
  dropped: string[];
  /** Rules that could not apply, each as a sentence. Never silent. */
  problems: string[];
}

/** Narration runs about 150 words a minute. */
export const WORDS_PER_S = 2.5;
/** The shortest a block that can move is allowed to get. */
export const MIN_BLOCK_S = 2;
/** The least a script can say one is on for: a card for one second is one that flashes up. (A film with one in it could be asked for, and then no page of it could be read.) */
export const SECS_LEAST = 1;
/** The longest a shot can be set to by hand — the canvas's `setDur`, 2 to 120. */
export const MAX_SHOT_S = 120;

// ── the closed schema ────────────────────────────────────────────────────

export class PlanShapeError extends Error {}

const fail = (path: string, why: string): never => {
  throw new PlanShapeError(`${path}: ${why}`);
};

function exactKeys(v: unknown, path: string, keys: string[]): Record<string, unknown> {
  if (typeof v !== "object" || v === null || Array.isArray(v)) fail(path, "expected an object");
  const o = v as Record<string, unknown>;
  for (const k of Object.keys(o)) if (!keys.includes(k)) fail(`${path}.${k}`, "not part of a plan — a plan stores no derived values");
  for (const k of keys) if (!(k in o)) fail(`${path}.${k}`, "missing");
  return o;
}
const str = (v: unknown, path: string): string => (typeof v === "string" ? v : fail(path, "expected text"));
const secs = (v: unknown, path: string): number =>
  Number.isInteger(v) && (v as number) > 0 ? (v as number) : fail(path, "expected whole seconds above zero");
function oneOf<T extends string>(v: unknown, path: string, allowed: readonly T[]): T {
  return allowed.includes(v as T) ? (v as T) : fail(path, `expected one of ${allowed.map((a) => JSON.stringify(a)).join(", ")}`);
}

function parseSection(v: unknown, path: string, actCount: number): PlanSection {
  const o = exactKeys(v, path, ["id", "act", "title", "question", "blocks"]);
  const act = o.act;
  if (!Number.isInteger(act) || (act as number) < 0 || (act as number) >= actCount) fail(`${path}.act`, `expected an act from 0 to ${actCount - 1}`);
  const q = exactKeys(o.question, `${path}.question`, ["kind", "text"]);
  if (!Array.isArray(o.blocks) || o.blocks.length === 0) fail(`${path}.blocks`, "a section needs at least one block");
  return {
    id: str(o.id, `${path}.id`),
    act: act as number,
    title: str(o.title, `${path}.title`),
    question: { kind: oneOf(q.kind, `${path}.question.kind`, QUESTIONS), text: str(q.text, `${path}.question.text`) },
    blocks: (o.blocks as unknown[]).map((b, i) => {
      const p = `${path}.blocks[${i}]`;
      const bo = exactKeys(b, p, ["dur", "picture", "sound"]);
      const pic = exactKeys(bo.picture, `${p}.picture`, ["kind", "what", "status"]);
      const snd = exactKeys(bo.sound, `${p}.sound`, ["mode", "text", "status"]);
      return {
        dur: secs(bo.dur, `${p}.dur`),
        picture: { kind: oneOf(pic.kind, `${p}.picture.kind`, PICTURES), what: str(pic.what, `${p}.picture.what`), status: oneOf(pic.status, `${p}.picture.status`, PICTURE_STATES) },
        sound: { mode: oneOf(snd.mode, `${p}.sound.mode`, SOUNDS), text: str(snd.text, `${p}.sound.text`), status: oneOf(snd.status, `${p}.sound.status`, SOUND_STATES) },
      };
    }),
  };
}

/** A plan from JSON, or a PlanShapeError naming the first thing wrong with it. */
export function parseFilmPlan(v: unknown): FilmPlan {
  const o = exactKeys(v, "plan", ["claim", "targetS", "acts", "sections"]);
  if (!Array.isArray(o.acts) || o.acts.length === 0) fail("plan.acts", "a video needs at least one act");
  const acts = (o.acts as unknown[]).map((a, i) => str(a, `plan.acts[${i}]`));
  if (!Array.isArray(o.sections) || o.sections.length === 0) fail("plan.sections", "a video needs at least one section");
  const sections = (o.sections as unknown[]).map((s, i) => parseSection(s, `plan.sections[${i}]`, acts.length));
  const seen = new Set<string>();
  sections.forEach((s, i) => {
    if (seen.has(s.id)) fail(`plan.sections[${i}].id`, `"${s.id}" is used twice`);
    seen.add(s.id);
  });
  return { claim: str(o.claim, "plan.claim"), targetS: secs(o.targetS, "plan.targetS"), acts, sections };
}

const RULE_KINDS: readonly SectionRuleKind[] = ["len", "order", "declare", "drop", "picture", "sound", "shot", "claim", "link", "pick", "space"];

/**
 * A stored rule from JSON, or a PlanShapeError. Closed like the plan: a rule
 * carrying a field its kind doesn't use is refused rather than half-read.
 * `id` and `on` live beside it in storage, so they are passed in.
 */
/** A link as a rule may hold it. One cut to after another says where it is and what of it to show, and nothing else. */
function linkOf(v: unknown, path: string, first: boolean): NonNullable<SectionRule["link"]> {
  const l = v as Record<string, unknown>;
  if (typeof l !== "object" || l === null || Array.isArray(l)) fail(path, "expected an object");
  const may = ["url", "atS", "tillS", "who", "terms", "crop", "look", ...(first ? ["by", "title", "said", "then"] : ["what"])];
  for (const k of Object.keys(l)) if (!may.includes(k)) fail(`${path}.${k}`, "not part of a link");
  const url = str(l.url, `${path}.url`).trim();
  if (!/^https?:\/\/\S+$/i.test(url)) fail(`${path}.url`, "a link has to be a web address");
  /* Seconds, and a part of one where the cut needs it: what comes just before a word can be another picture (decision 101). */
  if (l.atS !== undefined && !(Number.isFinite(l.atS) && (l.atS as number) >= 0)) fail(`${path}.atS`, "expected seconds from the start");
  if (l.tillS !== undefined && !(Number.isFinite(l.tillS) && (l.tillS as number) > ((l.atS as number | undefined) ?? 0))) fail(`${path}.tillS`, "expected seconds, after where it starts");
  const box = l.crop as unknown[] | undefined;
  if (box !== undefined && !isBox(box)) fail(`${path}.crop`, "expected left, top, right and bottom, as parts of the frame");
  const look = l.look === undefined ? undefined : lookOf(l.look);
  if (look === null) fail(`${path}.look`, "expected where it is on the screen, how fast it runs, or a few words for its corner");
  if (l.then !== undefined && !(Array.isArray(l.then) && l.then.length > 0 && l.then.length < CLIPS_A_LINE)) fail(`${path}.then`, `expected one to ${CLIPS_A_LINE - 1} more clips`);
  const what = l.what === undefined ? "" : str(l.what, `${path}.what`).trim();
  const who = l.who === undefined ? "" : str(l.who, `${path}.who`).trim(), terms = l.terms === undefined ? "" : str(l.terms, `${path}.terms`).trim();
  return {
    ...(what ? { what } : {}),
    url,
    ...(l.atS !== undefined ? { atS: l.atS as number } : {}),
    ...(l.tillS !== undefined ? { tillS: l.tillS as number } : {}),
    ...(who ? { who } : {}),
    ...(terms ? { terms } : {}),
    ...(l.by !== undefined ? { by: oneOf(l.by, `${path}.by`, ["scout"] as const) } : {}),
    ...(l.title !== undefined ? { title: str(l.title, `${path}.title`) } : {}),
    ...(l.said !== undefined ? { said: str(l.said, `${path}.said`) } : {}),
    ...(box !== undefined ? { crop: box as Box } : {}),
    ...(look ? { look } : {}),
    ...(l.then !== undefined ? { then: (l.then as unknown[]).map((x, k) => linkOf(x, `${path}.then.${k}`, false)) } : {}),
  };
}

export function parseSectionRule(v: unknown, id: number | string, on: boolean, actCount: number): SectionRule {
  if (typeof v !== "object" || v === null || Array.isArray(v)) fail("rule", "expected an object");
  const o = v as Record<string, unknown>;
  const kind = oneOf(o.kind, "rule.kind", RULE_KINDS);
  const allowed: Record<SectionRuleKind, string[]> = {
    len: ["kind", "section", "secs", "text"],
    order: ["kind", "section", "first", "after", "text"],
    declare: ["kind", "section", "declared", "after", "text"],
    drop: ["kind", "section", "text"],
    picture: ["kind", "section", "block", "status", "text"],
    sound: ["kind", "section", "block", "sound", "secs", "text"],
    shot: ["kind", "section", "block", "picture", "line", "device", "ramp", "montage", "secs", "own", "camera", "shape", "look", "hear", "text"],
    claim: ["kind", "section", "block", "receipt", "text"],
    link: ["kind", "section", "block", "link", "text"],
    pick: ["kind", "section", "block", "take", "drawing", "text"],
    space: ["kind", "section", "secs", "text"],
  };
  for (const k of Object.keys(o)) if (!allowed[kind].includes(k)) fail(`rule.${k}`, `not part of a ${kind} rule`);
  const r: SectionRule = { id, on, kind, section: str(o.section, "rule.section") };
  if (o.text !== undefined) r.text = str(o.text, "rule.text");
  if (kind === "len" || kind === "space" || (kind === "sound" && o.secs !== undefined)) r.secs = secs(o.secs, "rule.secs");
  if (o.after !== undefined) r.after = str(o.after, "rule.after");
  if (kind === "order" && o.first !== undefined) {
    if (typeof o.first !== "boolean") fail("rule.first", "expected true or false");
    r.first = o.first as boolean;
  }
  if (kind === "declare") r.declared = parseSection(o.declared, "rule.declared", actCount);
  if (kind === "picture" || kind === "sound" || kind === "shot" || kind === "claim" || kind === "link" || kind === "pick") {
    if (!Number.isInteger(o.block) || (o.block as number) < 0) fail("rule.block", "expected a shot's place in its section, from 0");
    r.block = o.block as number;
  }
  if (kind === "picture") r.status = oneOf(o.status, "rule.status", PICTURE_STATES);
  if (kind === "sound") r.sound = oneOf(o.sound, "rule.sound", SOUND_STATES);
  if (kind === "claim" && o.receipt !== undefined) {
    const c = o.receipt as Record<string, unknown>;
    if (typeof c !== "object" || c === null || Array.isArray(c)) fail("rule.receipt", "expected an object");
    for (const k of Object.keys(c)) if (!["url", "says", "from", "find", "standing"].includes(k)) fail(`rule.receipt.${k}`, "not part of a receipt");
    const url = str(c.url, "rule.receipt.url").trim(), says = str(c.says, "rule.receipt.says").trim();
    const from = c.from === undefined ? "" : str(c.from, "rule.receipt.from").trim();
    /* A link, or a name: a page of a book has no link and is still somewhere a person can go and look. */
    if (url ? !/^https?:\/\/\S+$/i.test(url) : !from) fail("rule.receipt.url", "a receipt has to say where it is: a link, or the name of what it is");
    if (!says) fail("rule.receipt.says", "a receipt has to say what backs the line");
    r.receipt = {
      url,
      says,
      from,
      ...(c.find !== undefined ? { find: str(c.find, "rule.receipt.find") } : {}),
      ...(c.standing !== undefined ? { standing: oneOf(c.standing, "rule.receipt.standing", STANDINGS) } : {}),
    };
  }
  if (kind === "pick") {
    if ((o.take === undefined) === (o.drawing === undefined)) fail("rule", "a pick names one take or one drawing");
    if (o.take !== undefined) r.take = str(o.take, "rule.take");
    if (o.drawing !== undefined) r.drawing = str(o.drawing, "rule.drawing");
  }
  if (kind === "link") r.link = linkOf(o.link, "rule.link", true);
  if (kind === "shot") {
    if (o.picture === undefined && o.line === undefined && o.device === undefined && o.secs === undefined && o.own === undefined && o.camera === undefined && o.shape === undefined && o.look === undefined && o.hear === undefined) fail("rule", "a shot rule changes the picture, the line, how the shot is told, how long it is or what it does against a film-wide rule, and this one changes none of them");
    if (o.hear !== undefined) r.hear = oneOf(o.hear, "rule.hear", HEARS);
    if (o.own !== undefined) {
      const w = o.own as Record<string, unknown>;
      if (typeof w !== "object" || w === null || Array.isArray(w)) fail("rule.own", "expected an object");
      const keys = Object.keys(w);
      if (!keys.length) fail("rule.own", "a shot's own choice has to choose something");
      for (const k of keys) if (!["credit", "captions", "tin", "music", "over"].includes(k)) fail(`rule.own.${k}`, "not something a shot chooses for itself");
      for (const k of ["credit", "captions"] as const) if (w[k] !== undefined && typeof w[k] !== "boolean") fail(`rule.own.${k}`, "expected true or false");
      if (w.over !== undefined && !overOf(w.over)) fail("rule.own.over", "not words on the screen");
      r.own = {
        ...(w.over !== undefined ? { over: overOf(w.over)! } : {}),
        ...(w.credit !== undefined ? { credit: w.credit as boolean } : {}),
        ...(w.captions !== undefined ? { captions: w.captions as boolean } : {}),
        ...(w.tin !== undefined ? { tin: oneOf(w.tin, "rule.own.tin", TINS) } : {}),
        ...(w.music !== undefined ? { music: oneOf(w.music, "rule.own.music", MUSIC_HERE) } : {}),
      };
    }
    if (o.secs !== undefined) {
      if (!Number.isInteger(o.secs) || (o.secs as number) < SECS_LEAST || (o.secs as number) > MAX_SHOT_S) fail("rule.secs", `a shot is ${SECS_LEAST} to ${MAX_SHOT_S} whole seconds`);
      r.secs = o.secs as number;
    }
    if (o.device !== undefined) r.device = oneOf(o.device, "rule.device", DEVICES);
    if (o.ramp !== undefined || r.device === "ramp") {
      const ramp = r.device === "ramp" ? rampOf(o.ramp) : null;
      if (!ramp) fail("rule.ramp", "a speed ramp names the stretch of time it races through, a minute to a century in seconds, and only a speed ramp does");
      else {
        for (const k of Object.keys(o.ramp as object)) if (!["span", "from"].includes(k)) fail(`rule.ramp.${k}`, "not part of a speed ramp");
        r.ramp = ramp;
      }
    }
    if (o.montage !== undefined || r.device === "montage") {
      const montage = r.device === "montage" ? montageOf(o.montage) : null;
      if (!montage) fail("rule.montage", "only a montage says whether its cuts arrive torn or count down, each as true");
      else r.montage = montage;
    }
    if (o.shape !== undefined) r.shape = oneOf(o.shape, "rule.shape", SHAPES);
    if (o.look !== undefined) r.look = oneOf(o.look, "rule.look", LOOKS);
    if (o.camera !== undefined) {
      const c = o.camera as Record<string, unknown>;
      if (typeof c !== "object" || c === null || Array.isArray(c)) fail("rule.camera", "expected an object");
      for (const k of Object.keys(c)) if (!["move", "focus"].includes(k)) fail(`rule.camera.${k}`, "not part of a camera move");
      const move = oneOf(c.move, "rule.camera.move", CAMERA_MOVES);
      r.camera = { move };
      if (c.focus !== undefined) {
        /* A point is a punch's, to land on, or a rack focus's, to end up sharp on; on any other move it would be a setting that does nothing. */
        if (!aimed(move)) fail("rule.camera.focus", "only a punch in, a pull back, a rack focus, a photo on a table or a passage to read is aimed at a point");
        const f = exactKeys(c.focus, "rule.camera.focus", ["x", "y"]);
        for (const k of ["x", "y"] as const) if (typeof f[k] !== "number" || !Number.isFinite(f[k]) || (f[k] as number) < 0 || (f[k] as number) > 1) fail(`rule.camera.focus.${k}`, "expected a number from 0 to 1");
        r.camera.focus = { x: f.x as number, y: f.y as number };
      }
    }
    if (o.picture !== undefined) {
      const p = exactKeys(o.picture, "rule.picture", ["kind", "what"]);
      const what = str(p.what, "rule.picture.what").trim();
      if (!what) fail("rule.picture.what", "a picture has to say what it shows");
      r.picture = { kind: oneOf(p.kind, "rule.picture.kind", PICTURES), what };
    }
    if (o.line !== undefined) {
      const line = str(o.line, "rule.line").trim();
      if (!line) fail("rule.line", "a line has to have words");
      r.line = line;
    }
  }
  return r;
}

// ── a shot, edited ───────────────────────────────────────────────────────

const key = (section: string, block: number) => `${section}:${block}`;
const wordSecs = (text: string) => Math.round(text.split(/\s+/).filter(Boolean).length / WORDS_PER_S);

/**
 * THE PLAN AS IT STANDS: the stored plan with every shot rule that is on
 * applied, oldest first, so the last word on a shot holds. A shot rule
 * changes what a shot IS — who makes its picture and what it shows, or the
 * words of its line — where the other rules change where a shot stands. So
 * it is applied here, to the plan, before anything reads it: the booth, the
 * crew and the film all see the same shot. The stored plan is never written
 * over; switch the rule off and the shot is as planned (invariant 6).
 *
 *   - A new picture is not made yet: a drawing or a card waits for Sketch,
 *     something real waits for Scout, a shot of you waits for you. A held
 *     frame is nothing to make.
 *   - New words are not recorded yet, and the shot is as long as they take to
 *     say, with the room the shot was planned with after its words kept.
 *     Only your own line can be rewritten: someone else's words are theirs.
 *   - A length set by hand (the canvas's Length, − and +) is the shot's
 *     length until something later says otherwise: new words after it size
 *     the shot again, and so does a take recorded after it (src/film-takes.ts).
 *
 * A rule for a shot the plan doesn't have changes nothing.
 */
export function applyShotRules(plan: FilmPlan, rules: SectionRule[]): FilmPlan {
  const on = rules.filter((r) => r.on && r.kind === "shot").map((r, k) => ({ r, k })).sort((a, b) => (a.r.at ?? 0) - (b.r.at ?? 0) || a.k - b.k).map((x) => x.r);
  if (!on.length) return plan;
  const sections = plan.sections.map((s) => ({ ...s, blocks: s.blocks.map((b) => ({ ...b })) }));
  /* The line a shot had when it was made a music shot or a silence, so "line" can put it back as it was then — a rewrite included. */
  const lines = new Map<string, PlanBlock["sound"]>();
  for (const r of on) {
    const sec = sections.find((s) => s.id === r.section);
    const i = r.block ?? -1;
    const b = sec?.blocks[i];
    if (!sec || !b) continue;
    let next: PlanBlock = b;
    if (r.picture) {
      /* Something real is "wanted" until Scout finds it, whichever word asked for it. */
      const kind = r.picture.kind === "found" ? "wanted" : r.picture.kind;
      next = { ...next, picture: { kind, what: r.picture.what, status: kind === "wanted" || kind === "you" ? "wanted" : "have" } };
    }
    if (r.line && ownLine(b)) {
      const room = Math.max(0, b.dur - wordSecs(b.sound.text));
      next = { ...next, dur: Math.max(MIN_BLOCK_S, wordSecs(r.line) + room), sound: { mode: b.sound.mode, text: r.line, status: b.sound.mode === "vo" ? "draft" : "" } };
    }
    /* Its own choices add up, key by key: a later rule about captions leaves the credit as it was chosen. */
    if (r.own) next = { ...next, own: { ...next.own, ...r.own } };
    /* A length set by hand is the shot's length: the last thing this rule says about it. */
    if (r.secs !== undefined) next = { ...next, dur: r.secs };
    /* How it's told: words that move need words of yours to move. */
    if (r.device) {
      const { device: _was, ...rest } = next;
      const { ramp: _ramp, montage: _montage, ...bare } = rest;
      next = r.device === "kinetic" && ownLine(bare) ? { ...bare, device: "kinetic" } : r.device === "ramp" && r.ramp ? { ...bare, device: "ramp", ramp: r.ramp } : r.device === "montage" ? { ...bare, device: "montage", montage: r.montage ?? {} } : bare;
    }
    /* What its generated picture is for: a picture to look at is what one is anyway, so choosing it leaves nothing on the shot. */
    if (r.shape) {
      const { shape: _was, ...rest } = next;
      next = r.shape === "globe" ? { ...rest, shape: "globe" } : rest;
    }
    /* Its own look. */
    if (r.look) next = { ...next, look: r.look };
    /*
     * What is heard on it. Music or silence takes the line's place and
     * keeps the shot's length; the line is remembered, and "line" puts it
     * back. A shot of someone else's words isn't changed: the words came
     * with the picture. Words that move need words, so that way of telling
     * the shot goes with the line. `heard` marks the shot as one a person
     * changed, so its page can offer the line back.
     */
    if (r.hear && next.sound.mode !== "sync") {
      const at = `${r.section}:${i}`;
      if (r.hear === "line") {
        const was = lines.get(at);
        if (was) {
          const { heard: _h, ...rest } = next;
          next = { ...rest, sound: was };
          lines.delete(at);
        }
      } else {
        if (ownLine(next)) lines.set(at, next.sound);
        /* Words that move need the line; a speed ramp and a montage don't, and stay. */
        const { device: _d, ...bare } = next;
        const rest = next.device === "ramp" || next.device === "montage" ? next : bare;
        const had = lines.has(at);
        next = { ...rest, sound: r.hear === "music" ? { mode: "breathe", text: MUSIC_TEXT, status: "" } : { mode: "silence", text: "", status: "" }, ...(had ? { heard: r.hear } : {}) };
      }
    }
    /* The camera, whichever it is. The slow push in used to leave nothing on the shot, as what a still does anyway; a photo is filmed on a table and a still can carry on the last shot's drift, so choosing the slow push has to hold like any other choice. */
    if (r.camera) {
      next = { ...next, camera: r.camera };
    }
    sec.blocks[i] = next;
  }
  return { ...plan, sections };
}

// ── how the film is told ─────────────────────────────────────────────────

/**
 * How a film is told (decision 61): whether the person's voice is in it, and
 * whether the person is in it on camera. The two film-wide rules "voice" and
 * "camera" (src/film-wide.ts); both on is how every film was told before.
 */
export interface Told {
  voice: boolean;
  camera: boolean;
}

/**
 * THE PLAN AS THE FILM IS TOLD. The stored plan is written for a person who
 * speaks and can be filmed. Told another way, the same plan reads differently
 * and nothing in storage changes (invariants 1 and 6):
 *
 *   - with the camera off, a shot planned as the person on camera is a shot
 *     Scout looks for, showing what its line is about. Nothing waits for the
 *     person to film it;
 *   - with the voice off, a line the person would say is words on the
 *     picture, and nothing waits to be recorded.
 *
 * It is applied to the stored plan BEFORE the shot rules, so a shot the person
 * has since changed by hand keeps their choice: the pattern a shot's own
 * choice against a film-wide rule already follows (`ShotOwn`). The plan
 * itself is returned when both are on.
 */
export function toldPlan(plan: FilmPlan, told: Told): FilmPlan {
  if (told.voice && told.camera) return plan;
  return {
    ...plan,
    sections: plan.sections.map((s) => ({
      ...s,
      blocks: s.blocks.map((b) => {
        let next = b;
        if (!told.camera && b.picture.kind === "you") {
          const about = b.sound.mode === "vo" && b.sound.text.trim() ? b.sound.text.trim() : b.picture.what;
          next = { ...next, picture: { kind: "wanted", what: about, status: "wanted" } };
        }
        if (!told.voice && b.sound.mode === "vo") next = { ...next, sound: { mode: "words", text: b.sound.text, status: "" } };
        return next;
      }),
    })),
  };
}

// ── Strict ───────────────────────────────────────────────────────────────

/** Why Strict keeps a generated picture off a shot: its line is marked as a claim, or it is meant to show something real. */
export type StrictWhy = "claim" | "real";

/** The canvas's sentence for each (Studio.dc.html, `routesFor`). */
export const STRICT_SAYS: Record<StrictWhy, string> = {
  claim: "This video is set to Strict: nothing generated goes over a claim. Switch it to Depict in Rules to allow a labelled depiction.",
  real: "This shot is meant to show something real, and the video is set to Strict.",
};

const REAL_KINDS: readonly PictureKind[] = ["archive", "found", "wanted", "you"];

/**
 * Where Strict keeps a generated picture off, by shot ("section:i"), and why
 * — worked out from the stored plan and the rules, with every rule that
 * would make a shot generated left out: a shot's line marked as a claim (the
 * newest claim rule that is on, on a shot with words), or a shot that is
 * otherwise something real. The canvas's two cases, and its order: a claim
 * is said first.
 */
export function strictShots(plan: FilmPlan, rules: SectionRule[]): Map<string, StrictWhy> {
  const base = applyShotRules(plan, rules.filter((r) => !(r.kind === "shot" && r.picture?.kind === "gen")));
  const claimed = new Set(rules.filter((r) => r.on && r.kind === "claim" && r.block !== undefined).map((r) => key(r.section, r.block as number)));
  const out = new Map<string, StrictWhy>();
  for (const s of base.sections) {
    s.blocks.forEach((b, i) => {
      const k = key(s.id, i);
      if (claimed.has(k) && hasWords(b)) out.set(k, "claim");
      else if (REAL_KINDS.includes(b.picture.kind)) out.set(k, "real");
    });
  }
  return out;
}

/**
 * THE RULES AS A STRICT FILM OBEYS THEM. A shot rule that makes a shot
 * generated where Strict keeps generated pictures off is held: it reads as
 * off — so the shot is what it was before, everywhere, with nothing more to
 * check downstream — and carries why (`held`). Nothing is switched off in
 * storage and nothing is deleted: set the film to Depict, or say the line
 * isn't a claim, and the rule is obeyed again with whatever was made for it
 * (invariants 1 and 6).
 */
export function heldByStrict(plan: FilmPlan, rules: SectionRule[]): SectionRule[] {
  const off = strictShots(plan, rules);
  const holds = (r: SectionRule) => r.on && r.kind === "shot" && r.picture?.kind === "gen" && r.block !== undefined && off.has(key(r.section, r.block));
  /* Nothing to hold: the list itself, untouched. */
  return rules.some(holds) ? rules.map((r) => (holds(r) ? { ...r, on: false, held: "strict" as const } : r)) : rules;
}

/**
 * When each shot's picture and line were last edited, from the shot rules
 * that are on. Anything made for a shot before its edit was made for a
 * different shot: a drawing of the old description, a find for it, a keep of
 * it, a take of the old words. src/film-store.ts leaves those out of the
 * film as it stands — and they come back if the rule is switched off.
 */
export function shotEditTimes(rules: SectionRule[]): { picture: Map<string, number>; line: Map<string, number>; length: Map<string, number> } {
  const picture = new Map<string, number>(), line = new Map<string, number>(), length = new Map<string, number>();
  for (const r of rules) {
    if (!r.on || r.kind !== "shot" || r.block === undefined) continue;
    const k = key(r.section, r.block), at = r.at ?? 0;
    /* A different shape is a different picture: what was made before it was for the other one. */
    if (r.picture || r.shape) picture.set(k, Math.max(picture.get(k) ?? 0, at));
    if (r.line) line.set(k, Math.max(line.get(k) ?? 0, at));
    if (r.secs !== undefined) length.set(k, Math.max(length.get(k) ?? 0, at));
  }
  return { picture, line, length };
}

/**
 * The prototype's row format — [dur, pictureKind, picture, pictureStatus,
 * soundMode, sound, soundStatus] — read into sections. design/next/film.js is
 * written this way because it is copied verbatim from the pages.
 */
export function sectionFromRows(s: { id: string; act: number; title: string; qk: string; q: string; rows: unknown[][] }, actCount: number): PlanSection {
  return parseSection(
    {
      id: s.id,
      act: s.act,
      title: s.title,
      question: { kind: s.qk, text: s.q },
      blocks: s.rows.map((r) => ({ dur: r[0], picture: { kind: r[1], what: r[2], status: r[3] }, sound: { mode: r[4], text: r[5], status: r[6] } })),
    },
    `section ${s.id}`,
    actCount,
  );
}

// ── compute ──────────────────────────────────────────────────────────────

/** Someone else's words and a recorded take keep their length. */
const fixedLength = (b: PlanBlock): boolean => b.sound.mode === "sync" || (b.sound.mode === "vo" && b.sound.status === "rec");

/**
 * Re-fit one section to `target` seconds, or say why it cannot be.
 * Whole seconds throughout; the remainder goes to the largest fractions,
 * ties to the earlier block, so the same plan always gives the same film.
 */
function fit(section: PlanSection, target: number): { blocks: PlanBlock[] } | { shortest: number } {
  const fixedS = section.blocks.filter(fixedLength).reduce((a, b) => a + b.dur, 0);
  const movable = section.blocks.map((b, i) => ({ b, i })).filter((x) => !fixedLength(x.b));
  const shortest = fixedS + movable.length * MIN_BLOCK_S;
  if (movable.length === 0 || target < shortest) return { shortest };

  const out = new Map<number, number>();
  let pool = movable, room = target - fixedS;
  // Anything that would scale below the floor sits at the floor; the rest share what is left.
  for (;;) {
    const poolS = pool.reduce((a, x) => a + x.b.dur, 0);
    const under = pool.filter((x) => (x.b.dur * room) / poolS < MIN_BLOCK_S);
    if (!under.length) {
      const raw = pool.map((x) => ({ i: x.i, v: (x.b.dur * room) / poolS }));
      const floors = raw.map((r) => ({ ...r, f: Math.floor(r.v) }));
      let left = room - floors.reduce((a, r) => a + r.f, 0);
      [...floors].sort((a, b) => b.v - b.f - (a.v - a.f) || a.i - b.i).forEach((r) => { if (left > 0) { r.f += 1; left -= 1; } });
      floors.forEach((r) => out.set(r.i, r.f));
      break;
    }
    under.forEach((x) => out.set(x.i, MIN_BLOCK_S));
    room -= under.length * MIN_BLOCK_S;
    pool = pool.filter((x) => !under.includes(x));
    if (!pool.length) break;
  }
  return { blocks: section.blocks.map((b, i) => (out.has(i) ? { ...b, dur: out.get(i)! } : b)) };
}

/** A picture as it is before a rule says again where it stands: whether the person chose its link goes with the rule that said so. */
const withoutYours = ({ yours: _, ...p }: PlanBlock["picture"]): PlanBlock["picture"] => p;

/** The film: the plan with every rule that is on applied, timed end to end. */
export function computeFilm(plan: FilmPlan, rules: SectionRule[] = []): ComputedFilm {
  const problems: string[] = [];
  const on = rules.filter((r) => r.on);
  const titleOf = (id: string, list: PlanSection[]) => list.find((s) => s.id === id)?.title ?? id;
  let list: PlanSection[] = plan.sections.map((s) => ({ ...s, blocks: s.blocks.map((b) => ({ ...b })) }));

  // 1. Sections somebody said yes to.
  for (const r of on.filter((r) => r.kind === "declare")) {
    if (!r.declared) { problems.push(`Rule ${r.id} adds a section and doesn't say what it is.`); continue; }
    if (list.some((s) => s.id === r.declared!.id)) { problems.push(`“${r.declared.title}” is already in the video.`); continue; }
    const at = r.after === undefined ? list.length : list.findIndex((s) => s.id === r.after) + 1;
    if (at === 0) { problems.push(`“${r.declared.title}” goes after a section that isn't in the video.`); continue; }
    list.splice(at, 0, { ...r.declared, blocks: r.declared.blocks.map((b) => ({ ...b })) });
  }

  // (A shot rule is not applied here: it changes what the plan's shot is, so
  //  it is applied to the plan before this is called — `applyShotRules`.)

  // 1b. A decision about one shot's picture: kept, or sent back for another.
  //     A rule like the rest, so switching it off puts the shot back as it was.
  //     And its sound: a take recorded (src/film-takes.ts) is a sound rule.
  for (const r of on.filter((r) => r.kind === "picture" || r.kind === "sound")) {
    const sec = list.find((s) => s.id === r.section);
    if (!sec) { problems.push(`There's no section “${r.section}” for rule ${r.id} to change a shot in.`); continue; }
    const b = r.block;
    if (!Number.isInteger(b) || (b as number) < 0 || (b as number) >= sec.blocks.length) { problems.push(`“${sec.title}” has no shot ${(b ?? -1) + 1} for rule ${r.id} to change.`); continue; }
    const at = b as number;
    if (r.kind === "sound") {
      if (!SOUND_STATES.includes(r.sound as SoundState)) { problems.push(`Rule ${r.id} sets a shot in “${sec.title}” to something a sound can't be.`); continue; }
      /* A measured take also says how long its shot now is: the read, plus the
         room the shot was planned with after the words (src/film-takes.ts). */
      if (r.secs !== undefined && !(Number.isInteger(r.secs) && r.secs > 0)) { problems.push(`Rule ${r.id} gives a shot in “${sec.title}” a length that isn't whole seconds.`); continue; }
      sec.blocks[at] = { ...sec.blocks[at], ...(r.secs ? { dur: r.secs } : {}), sound: { ...sec.blocks[at].sound, status: r.sound as SoundState, ...(r.voiced ? { mode: "vo" as const, voiced: true as const } : {}) } };
      continue;
    }
    if (!PICTURE_STATES.includes(r.status as PictureState)) { problems.push(`Rule ${r.id} sets a shot in “${sec.title}” to something a picture can't be.`); continue; }
    sec.blocks[at] = { ...sec.blocks[at], picture: { ...withoutYours(sec.blocks[at].picture), status: r.status as PictureState, ...(r.yours ? { yours: true as const } : {}) } };
  }

  // 2. Out, not deleted.
  const dropped: string[] = [];
  for (const r of on.filter((r) => r.kind === "drop")) {
    if (!list.some((s) => s.id === r.section)) { problems.push(`There's no section “${r.section}” to leave out.`); continue; }
    dropped.push(r.section);
    list = list.filter((s) => s.id !== r.section);
  }

  // 3. Order. A moved section joins the act it lands in.
  for (const r of on.filter((r) => r.kind === "order")) {
    const from = list.findIndex((s) => s.id === r.section);
    if (from < 0) { problems.push(`There's no section “${r.section}” to move.`); continue; }
    const [s] = list.splice(from, 1);
    let to = r.first ? 0 : r.after !== undefined ? list.findIndex((x) => x.id === r.after) + 1 : -1;
    if (to <= 0 && !r.first) { list.splice(from, 0, s); problems.push(`“${s.title}” has nowhere to move to.`); continue; }
    const neighbour = list[to] ?? list[to - 1];
    list.splice(to, 0, { ...s, act: neighbour ? neighbour.act : s.act });
  }

  // 4. Length.
  for (const r of on.filter((r) => r.kind === "len")) {
    const i = list.findIndex((s) => s.id === r.section);
    if (i < 0) { problems.push(`There's no section “${r.section}” to change the length of.`); continue; }
    if (!Number.isInteger(r.secs) || (r.secs as number) <= 0) { problems.push(`Rule ${r.id} asks for a length that isn't whole seconds.`); continue; }
    const got = fit(list[i], r.secs as number);
    if ("shortest" in got) {
      problems.push(`“${titleOf(r.section, list)}” can't be ${fmt(r.secs as number)} — ${fmt(got.shortest)} is as short as it goes without cutting someone's words or a recorded take.`);
      continue;
    }
    list[i] = { ...list[i], blocks: got.blocks };
  }

  // 5. Time it, end to end. Nothing above knew a start time.
  let at = 0;
  const sections: ComputedSection[] = list.map((s, idx) => {
    const startS = at;
    const blocks = s.blocks.map((b) => { const c = { ...b, startS: at, endS: at + b.dur }; at += b.dur; return c; });
    return { id: s.id, n: idx + 1, act: s.act, title: s.title, question: s.question, startS, endS: at, durS: at - startS, blocks };
  });

  const acts = plan.acts.map((name, i) => {
    const mine = sections.filter((s) => s.act === i);
    return { name, startS: mine.length ? mine[0].startS : 0, endS: mine.length ? mine[mine.length - 1].endS : 0 };
  });
  // Acts run in order. Name the section that is out of place, not just the act.
  let wedged = false;
  sections.forEach((s, k) => {
    const before = sections[k - 1], after = sections[k + 1];
    if (before && after && before.act === after.act && s.act !== before.act) {
      wedged = true;
      problems.push(`“${s.title}” is in ${plan.acts[s.act]} but sits inside ${plan.acts[before.act]}.`);
    }
  });
  if (!wedged && sections.some((s, k) => k > 0 && s.act < sections[k - 1].act)) problems.push("The acts are out of order — an earlier act comes back after a later one has started.");

  const vo = sections.flatMap((s) => s.blocks).filter((b) => b.sound.mode === "vo" && !b.sound.voiced);
  const voS = vo.reduce((a, b) => a + b.dur, 0);
  const recS = vo.filter((b) => b.sound.status === "rec").reduce((a, b) => a + b.dur, 0);

  return {
    sections,
    totalS: at,
    overS: at - plan.targetS,
    acts,
    voice: { totalS: voS, recordedS: recS, wordsToGo: Math.round((voS - recS) * WORDS_PER_S) },
    dropped,
    problems,
  };
}
