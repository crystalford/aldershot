/**
 * WHAT IS SEEN, WRITTEN IN THE SCRIPT (decision 77): the finished package.
 *
 * The owner, 25 Dec 2026: "for now i'm going to be doing most of the heavy
 * lifting with claude in those sessions… and then give the final script, with
 * all the links and everything already done". A script could only hold what is
 * said, so the clips that were found for it, and the second each one starts,
 * had to be put in again by hand, a shot at a time.
 *
 * A cue is a line in square brackets under the words it goes with:
 *
 *     He called the moon landing cheap science fiction.
 *     [clip: McLuhan at the lectern | https://… | 1:02-1:20 | CBC | needs permission]
 *
 * Read by rule, with no model: what it says is what the film has. The first
 * part is what is seen; the others are known by their shape, in any order. A
 * cue that can't be read is said, with its own words, and nothing is made
 * (invariant 7): it would otherwise be read out by the person as a line.
 *
 * A time in it is the person's, as one typed beside a link is, and never a
 * model's of this app's (invariant 2). Nothing is fetched here: a link is a
 * link (invariant 9).
 */
import { ME_SAID } from "./screen-me.ts";
import { MAP_HEAD, mapSaid } from "./geo-places.ts";
import { countIn } from "./film-count.ts";
import { CARRY, CARRY_SAID } from "./film-carry.ts";
import { RANT, RANT_SAID } from "./film-rant-cue.ts";
import { BEHIND_LETTERS } from "./film-cutout.ts";
import { CROSS_CUE, type CrossKind, intoOf } from "./film-cross.ts";
import { postAt } from "./film-post-at.ts";
import { isToldCue, toldIn, toldSaid, type Told } from "./film-told.ts";
import { markOf, MARK_LETTERS, MARKS_MOST, type Mark } from "./film-mark.ts";
import { CLOSER_MOST, ON_LETTERS, NOTE_LETTERS, OVER_LETTERS, OVER_WORDS_MOST, type Over, type Them, VOICE_LONGEST_S, type OverVoice } from "./film-over.ts";
import { readFrame } from "./film-frame.ts";
import { LAYERS_A_SHOT, readLayer } from "./film-layers.ts";
import { ownFootage } from "./own-footage-link.ts";
import { readLink } from "./film-crew.ts";
import { BEST_MOST, LINGER_LEAST_S, LINGER_MOST_S, LINGER_S, BLEEP_LONGEST_S, BLEEPS_MOST, CLIPS_A_LINE, CLIPS_AT_ONCE, FOR_LEAST_S, FOR_MOST_S, FRAMES_A_S, CORNER_MOST, isVolume, LOUDER_MOST, QUIETER_MOST, COVERS_MOST, ON_MOST, RATE_LEAST, READ_MOST, type Box, type ClipLook, type MusicHere, type PictureKind, type PlanBlock, type SectionRule } from "./film-plan.ts";

export type CueLink = NonNullable<SectionRule["link"]>;
export interface Cue {
  kind: Extract<PictureKind, "wanted" | "sketch" | "card" | "you">;
  what: string;
  link?: CueLink;
  /** Heard as well as seen: the words above it are the clip's own. */
  own?: true;
  /** Asked for as a quiet moment, with nothing said of what kind of picture it is. */
  plain?: true;
  /** How long it is, when it says: the stretch of the clip, or the seconds of quiet. */
  secs?: number;
}

/** Words to be found on a photo of a page. */
const READ_ON = /^read:?\s+["“”](.+)["“”]$/i;
/** What each word at the start of a cue means. Several a thing, since a person writes the one that comes. */
export const KINDS: Record<string, Cue["kind"]> = {
  clip: "wanted", video: "wanted", footage: "wanted", film: "wanted", photo: "wanted", picture: "wanted", image: "wanted", archive: "wanted",
  /* What somebody posted, read from where they posted it (src/film-posts.ts). */
  post: "sketch", tweet: "sketch",
  draw: "sketch", drawing: "sketch", diagram: "sketch", map: "sketch", chart: "sketch", animation: "sketch",
  card: "card", title: "card", text: "card",
  me: "you", camera: "you",
  /* A line out of something else, answering what was just said (decision 116). */
  "cut in": "wanted",
};
export const OVER_CUES = ["on screen", "closer", "circle", "arrow", "label", "outline", "lift", "stretch", "note", "frame", "layer", "voice", "colour arrives", "color arrives", "to white", "to black", "into focus", "out of focus"] as const;
export const QUIET = new Set(["quiet", "silence", "pause", "music"]);
const CUE = /\[\s*(side by side|becomes the music|run it back|words that move|through the (?:eye|frame)|black and white|let it land|fade to white|fade to black|comes into focus|goes out of focus|out of focus|them in colou?r|[a-z]+(?: [a-z]+)?)\s*(?::\s*([^\]]*))?\]/gi;
/** The ones that are a word and nothing else, since what they are of is whatever comes before them. */
export const BARE = new Set(["freeze", "face lock", "side by side", "hold", "run it back", "light sweep", CROSS_CUE.whip, CROSS_CUE.eye, "stutter", "them in colour", "them in color", "swing", "old screens", "words that move", "montage", "best face", "count up", RANT_SAID, "black and white", "colour arrives", "color arrives", "let it land", "keep this", "to white", "to black", "into focus", "out of focus"]);
/** A shot with its colour out, or coming in (src/film-tone.ts). */
const TONES = new Map<string, "grey" | "arrives">([["black and white", "grey"], ["colour arrives", "arrives"], ["color arrives", "arrives"]]);
/** The picture gone to one colour (src/film-fade.ts), with or without the word it goes on. */
const FADES = /^to (white|black)$/;
/** The picture coming into focus or going out of it (src/film-soft.ts). */
const SOFTS = /^(into|out of) focus$/;
const SOFT_TWICE = "One shot can come into focus or go out of it, once. Keep one of them.";
const FADE_TWICE = "One shot can go to white or to black, once. Keep one of them.";
const TONE_TWICE = "One shot says twice what its colour does. Keep one of [black and white] and [colour arrives].";
/** What the music does (decision 109), as a script says it. */
export const MUSIC_WORDS: Record<Exclude<MusicHere, "plain">, string> = { up: "music up", down: "music down", none: "no music", out: "sound out", hold: "hold music", film: "music back" };
const MUSIC_SAID = new Map(Object.entries(MUSIC_WORDS).map(([k, v]) => [v, k as MusicHere]));
/** A paragraph that is one of these and nothing else still goes with the words above it (src/film-script.ts). */
export const BARE_CUE = new RegExp(`^\\[\\s*(?:[a-z]+(?: [a-z]+)?\\s*:|run it back\\s*:|(?:${[...BARE, ...MUSIC_SAID.keys()].join("|")})\\s*\\])`, "i");
/** What a freeze is of until the clip before it is known (src/film-script.ts): it has no link of its own. */
const FREEZE_WHAT = "The clip before it, stopped";
/** And what is run back. */
export const AGAIN_WHAT = "The clip before it, again";
/** Minutes and seconds, and a tenth or a hundredth of one where it is needed: "5:27.2-6:34". Minutes past a hundred too, as a long stream is given: "114:53". */
const TIME = /^(\d{1,3}(?::\d{1,2}){0,2}(?:\.\d{1,2})?)(?:\s*(?:-|–|—|to)\s*(\d{1,3}(?::\d{1,2}){0,2}(?:\.\d{1,2})?))?$/i;
const SECS = /^(\d{1,3}(?:\.\d{1,2})?)\s*(?:s|secs?|seconds?)$/i;
/** A shot is whole seconds: "2.5 seconds" is the nearest of them, and at least one. */
const secsOf = (n: string): number => Math.max(1, Math.round(Number(n)));
const OWN = /^(?:with )?(?:its |his |her |their )?own (?:sound|voice|words)$/i;
/** "crop 0 12 74 88": the part of its frame to show, left, top, right and bottom, in hundredths of it. */
const CROP = /^crop\s+(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})$/i;
/** How a quiet clip is shown (decision 101): "on black 80 20 100 65", where on a black screen it is; "slow 75", its speed in hundredths; "corner 2013", words in its corner. */
const PLACE = /^on black\s+(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})$/i;
const SLOW = /^slow\s+(\d{1,3})\s*%?$/i;
/** "louder 4", "quieter 3": one clip that is heard, turned by the person, in dB (decision 252). */
const VOLUME = /^(louder|quieter)\s+(\d{1,2})\s*(?:db|decibels?)?$/i;
const CORNER = /^corner:?\s+(\S.*)$/i;
/** "cover 0 50 20 100": a part of the screen a grey bar is over, so a name on it can't be read. One for each part. */
const COVER = /^cover\s+(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})$/i;
/** "bleep 20:45.2-20:45.7", and more after a comma: the moments of a clip that is heard with a tone over them, by the clock of the video it is from. */
const BLEEP = /^bleep\s+(\S.*)$/i;
const MOMENT = /^((?:\d{1,3}:){0,2}\d{1,2}(?:\.\d{1,3})?)\s*(?:-|–|—|to)\s*((?:\d{1,3}:){0,2}\d{1,2}(?:\.\d{1,3})?)$/i;
/** "freeze": the clip is stopped on the frame it comes in on. */
const FREEZE = /^(?:freeze|frozen|freeze frame)$/i;
/** "face lock": their eyes stay on one point (src/face-lock.ts). */
const FACE = /^(?:face ?lock|lock (?:the )?faces?)$/i;
/** "best face", or "best face 2": it starts where their face is best (src/face-best.ts). */
const BEST = /^best (?:face|frame|moment)(?:\s+(\d))?$/i;
/** "side by side": every clip under the line is on at once (src/film-montage.ts, `tilesFor`). */
const BESIDE = /^side by side$/i;
/** "hold", or "hold 2": it stays on them after their last word. */
/** "for 48 frames", "for 1.5 seconds", "for 1.5". */
const FOR = /^for\s+(\d{1,4}(?:\.\d{1,3})?)\s*(frames?|f|s|secs?|seconds?)?$/i;
const LINGER = /^hold(?:\s+(\d(?:\.\d{1,2})?)\s*(?:s|secs?|seconds?)?)?$/i;
/** "on “the window”": which word of the line it is cut to on. */
const ON_WORD = /^on\s+["“”](.+?)["“”]$/i;
/** "follow": the grey bar goes where what is under it goes. */
/** "exact": it starts and stops at the times given, and not on its words. */
const EXACT = /^(?:exact|exactly|exact times?|my times)$/i;
const FOLLOW = /^(?:follow|follows|follow it|following)$/i;
const TERMS = /\b(?:public domain|free|cc[ -]|creative commons|permission|licen[cs]e|fair (?:use|dealing)|rights|unknown|not sure|to check|no known restrictions)\b/i;
/** The longest a shot told by one cue is. */
export const CUE_MOST_S = 120;
const clock = (t: string): number => t.split(":").reduce((n, p) => n * 60 + Number(p), 0);

/** What a clip with nothing said of it is called: the place it is from. Never kept as what somebody said is seen. */
export const hostOf = (url: string): string => { try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return ""; } };
/** "[voice: me, Aug 19 | https://aldershot.io/sources/… | 3:18-3:24]": which of the person's videos a line was said in (src/film-lift.ts). Or what is wrong with it. */
function voiceIn(body: string): OverVoice | string {
  let url = "", at: RegExpExecArray | null = null, exact = false;
  const what: string[] = [];
  for (const p of body.split("|").map((x) => x.trim()).filter(Boolean)) {
    if (/^https?:\/\//i.test(p)) { if (url) return "has two links in it. A line is said in one video."; url = p; }
    else if (TIME.test(p)) at = TIME.exec(p);
    else if (EXACT.test(p)) exact = true;
    else what.push(p);
  }
  if (!url || !ownFootage(url)) return "needs the address of a video on your Footage page, like https://aldershot.io/sources/… Open the video there and copy the address.";
  if (!at?.[2]) return "needs when it starts and ends in that video, like 3:18-3:24.";
  const atS = clock(at[1]), tillS = clock(at[2]);
  if (tillS <= atS) return "ends before it starts.";
  if (tillS - atS > VOICE_LONGEST_S) return `is longer than one line can be. Keep it under ${VOICE_LONGEST_S} seconds, and give the rest a line of its own.`;
  return { url, atS, tillS, ...(exact ? { exact: true as const } : {}), ...(what.length ? { what: what.join(", ").slice(0, 120) } : {}) };
}

/** One cue, read, or a sentence saying why it can't be. Null when it isn't one: a [check: …] is the script's own mark. */
function readCue(name: string, body: string, raw: string): (Cue & { quiet?: true; then?: true }) | { problem: string } | null {
  const word = name.toLowerCase().trim();
  if (word === "check") return null;
  /* Another clip under the words the one above it is under. */
  const then = word === "then";
  const quiet = QUIET.has(word), kind = then ? "wanted" as const : KINDS[word] ?? (quiet ? "sketch" : undefined), short = raw.length > 90 ? `${raw.slice(0, 89)}…` : raw;
  if (!kind) return { problem: `${short} starts with “${name.trim()}”, which isn’t something a script can ask for. Use clip, photo, draw, card, me or quiet.` };
  if (word === "post" || word === "tweet") {
    const all = body.split("|").map((x) => x.trim()).filter(Boolean), at = all.map(postAt).find(Boolean), secs = all.map((x) => SECS.exec(x)?.[1]).find(Boolean);
    return at ? { kind: "sketch", what: at, ...(secs ? { secs: secsOf(secs) } : {}) } : { problem: `${short} needs the address of a post on X, like [post: https://x.com/name/status/123]. What it says is read from there.` };
  }
  /* A map said outright (src/geo-places.ts, mapSaid): kept whole, since its parts are the map's. */
  const mapped = word === "map" ? body : KINDS[word] === "sketch" && /^\s*map:\s/i.test(body) ? body.replace(/^\s*map:\s+/i, "") : null;
  if (mapped !== null && /^\s*(?:fill|places?|size)\b/i.test(mapped)) {
    const all = mapped.split("|").map((x) => x.trim()).filter(Boolean), secs = all.map((x) => SECS.exec(x)?.[1]).find(Boolean), what = MAP_HEAD + all.filter((x) => !SECS.test(x)).join(" | ");
    if (mapSaid(what)) return { kind: "sketch", what: what.slice(0, 400), ...(secs ? { secs: secsOf(secs) } : {}) };
    return { problem: `${short} can’t be read as a map. Write it like [map: fill Oklahoma; Kansas | places Boise City, Oklahoma; New York City | join | caption May 1934], or [map: size 5 million acres | New Jersey].` };
  }
  const [first, ...rest] = body.split("|").map((x) => x.trim()), cutin = word === "cut in";
  const look: ClipLook = cutin ? { cutin: true } : {}, bleeps: Array<[number, number]> = [];
  let crop: Box | undefined, url: string | undefined, from: number | undefined, till: number | undefined, secs: number | undefined, own = cutin;
  const who: string[] = [], terms: string[] = [];
  let what = first ?? "";
  /* What it shows can be left out where the link comes first. */
  const parts = /^https?:\/\//i.test(what) || SECS.test(what) ? [what, ...rest] : rest;
  if (parts.length > rest.length) what = "";
  for (const p of parts) {
    if (!p) continue;
    const t = TIME.exec(p), s = SECS.exec(p);
    if (/^https?:\/\//i.test(p)) {
      if (url) return { problem: `${short} has two links in it. Give each clip a line of its own.` };
      url = p;
    } else if (FOR.test(p)) {
      const [, n, of] = FOR.exec(p)!, frames = Math.round(Number(n) * (/^f/i.test(of ?? "") ? 1 : FRAMES_A_S));
      if (frames < FOR_LEAST_S * FRAMES_A_S || frames > FOR_MOST_S * FRAMES_A_S) return { problem: `${short} is on for longer or shorter than a clip can be. Write from ${Math.round(FOR_LEAST_S * FRAMES_A_S)} frames to ${FOR_MOST_S} seconds, like for 48 frames or for 1.5 seconds. There are ${FRAMES_A_S} frames in a second.` };
      look.for = Math.round((frames / FRAMES_A_S) * 1000) / 1000;
    } else if (s) secs = secsOf(s[1]);
    else if (t) {
      from = clock(t[1]);
      if (t[2]) till = clock(t[2]);
      if (till !== undefined && till <= from) return { problem: `${short} ends before it starts.` };
      if ([t[1], t[2]].some((x) => x?.split(":").slice(1).some((n) => Number(n) >= 60))) return { problem: `${short} has a time that isn’t one. Write minutes and seconds, like 2:13.` };
    } else if (CROP.test(p)) {
      const [l, t, r, b] = CROP.exec(p)!.slice(1).map((n) => Number(n) / 100);
      if (r > 1 || b > 1 || l >= r || t >= b) return { problem: `${short} has a crop that isn’t a part of the frame. Write left, top, right and bottom, like crop 0 10 70 90.` };
      crop = [l, t, r, b];
    } else if (PLACE.test(p)) {
      const [l, t, r, b] = PLACE.exec(p)!.slice(1).map((n) => Number(n) / 100);
      if (r > 1 || b > 1 || l >= r || t >= b) return { problem: `${short} has a place on the screen that isn’t a part of it. Write left, top, right and bottom, like on black 60 20 95 80.` };
      look.place = [l, t, r, b];
    } else if (COVER.test(p)) {
      const [l, t, r, b] = COVER.exec(p)!.slice(1).map((n) => Number(n) / 100);
      if (r > 1 || b > 1 || l >= r || t >= b) return { problem: `${short} covers something that isn’t a part of the screen. Write left, top, right and bottom, like cover 0 50 20 100.` };
      if ((look.cover?.length ?? 0) >= COVERS_MOST) return { problem: `${short} covers more than ${COVERS_MOST} parts of the screen.` };
      look.cover = [...(look.cover ?? []), [l, t, r, b]];
    } else if (SLOW.test(p)) {
      const n = Number(SLOW.exec(p)![1]) / 100;
      if (n < RATE_LEAST || n >= 1) return { problem: `${short} has a speed that can’t be used. Write one from ${RATE_LEAST * 100} to 99, like slow 75.` };
      look.rate = n;
    } else if (RANT.test(p)) {
      look.rant = true;
    } else if (VOLUME.test(p)) {
      const [, way, by] = VOLUME.exec(p)!, n = Number(by) * (/^l/i.test(way) ? 1 : -1);
      if (!isVolume(n)) return { problem: `${short} is turned further than it can be. Write louder 1 to louder ${LOUDER_MOST}, or quieter 1 to quieter ${QUIETER_MOST}.` };
      look.volume = n;
    } else if (BLEEP.test(p)) {
      for (const x of BLEEP.exec(p)![1].split(/\s*,\s*/)) {
        const m = MOMENT.exec(x), a = m ? clock(m[1]) : 0, b = m ? clock(m[2]) : 0;
        if (!m || b <= a || b - a > BLEEP_LONGEST_S) return { problem: `${short} has a bleep that can’t be read. Write when each word starts and ends, like bleep 20:45.2-20:45.7, and no longer than ${BLEEP_LONGEST_S} seconds.` };
        bleeps.push([a, b]);
      }
      if (bleeps.length > BLEEPS_MOST) return { problem: `${short} has more than ${BLEEPS_MOST} bleeps in it.` };
    } else if (CORNER.test(p)) {
      const words = CORNER.exec(p)![1].trim();
      if (words.length > CORNER_MOST) return { problem: `${short} has more in its corner than fits. Keep it to ${CORNER_MOST} letters, like corner 2013.` };
      look.corner = words;
    } else if (READ_ON.test(p)) {
      const words = READ_ON.exec(p)![1].replace(/\s+/g, " ").trim();
      if (words.length > READ_MOST) return { problem: `${short} has more to read on the page than fits on the screen. One sentence is enough.` };
      look.read = words;
    } else if (ON_WORD.test(p)) {
      const words = ON_WORD.exec(p)![1].trim();
      if (!then) return { problem: `${short} says which word it is cut to on. Only a clip after the first under a line can: write it as [then: …].` };
      if (words.length > ON_MOST) return { problem: `${short} is cut to on more words than it needs. The first two or three are enough.` };
      look.on = words;
    } else if (EXACT.test(p)) look.exact = true;
    else if (FOLLOW.test(p)) look.follow = true;
    else if (FREEZE.test(p)) look.freeze = true;
    else if (CARRY.test(p)) look.carry = true;
    else if (FACE.test(p)) look.face = true;
    else if (BEST.test(p)) {
      const n = Number(BEST.exec(p)![1] ?? 1);
      if (n < 1 || n > BEST_MOST) return { problem: `${short} asks for a best face there isn’t. There are ${BEST_MOST} to choose from: best face, best face 2, up to best face ${BEST_MOST}.` };
      look.best = n;
    }
    else if (BESIDE.test(p)) look.beside = true;
    else if (/^(?:the )?whole screen$/i.test(p)) look.whole = true;
    else if (p.toLowerCase() === ME_SAID.full) look.me = "full";
    else if (p.toLowerCase() === ME_SAID.off) look.me = "off";
    else if (/^swing$/i.test(p)) look.beside = look.swing = true;
    else if (/^old screens$/i.test(p)) look.beside = look.old = true;
    else if (LINGER.test(p)) {
      const n = Number(LINGER.exec(p)![1] ?? LINGER_S);
      if (n < LINGER_LEAST_S || n > LINGER_MOST_S) return { problem: `${short} holds for longer or shorter than it can. Write ${LINGER_LEAST_S} to ${LINGER_MOST_S} seconds, like hold 2.` };
      look.linger = n;
    }
    else if (OWN.test(p)) own = true;
    else (TERMS.test(p) ? terms : who).push(p);
  }
  if (cutin && !url) return { problem: `${short} has no link to the clip. Write the line that is said in it, then its link and the time it is said at.` };
  if (cutin && !what) return { problem: `${short} doesn’t say the line that is said in it. Write that first, word for word.` };
  /* A number with nothing round it is seconds of quiet, or where a clip starts. */
  if (quiet && from !== undefined && secs === undefined && !url) { secs = till === undefined ? from : till - from; from = undefined; }
  if (bleeps.length) {
    if (!own) return { problem: `${short} has a bleep, and it isn’t heard. Add own sound, or take the bleep out.` };
    if (from === undefined || till === undefined) return { problem: `${short} has a bleep and doesn’t say which part of the video it is. Add when it starts and ends.` };
    if (bleeps.some(([a, b]) => a < from! || b > till!)) return { problem: `${short} has a bleep outside the part of the video it uses.` };
    look.bleep = bleeps.map(([a, b]) => [Math.round((a - from!) * 1000) / 1000, Math.round((b - from!) * 1000) / 1000]);
  }
  /* Told to a part of a second, a clip that is heard is heard for exactly that long. */
  if (own && url && from !== undefined && till !== undefined && (look.exact || !(Number.isInteger(from) && Number.isInteger(till)))) look.stop = Math.round((till - from) * 1000) / 1000;
  let link: CueLink | undefined;
  if (url) {
    const got = readLink({ url, when: "" });
    if (!got || "problem" in got) return { problem: `${short} has a link that can’t be read.` };
    if (kind !== "wanted" && !quiet) return { problem: `${short} has a link, and only a clip or a photo can have one.` };
    link = { ...got.link, ...(from !== undefined ? { atS: from } : {}), ...(till !== undefined ? { tillS: till } : {}), ...(who.length ? { who: who.join(", ").slice(0, 160) } : {}), ...(terms.length ? { terms: terms.join(", ").slice(0, 160) } : {}), ...(crop ? { crop } : {}), ...(Object.keys(look).length ? { look } : {}) };
  }
  if (crop && !link) return { problem: `${short} has a crop and no link to a clip.` };
  if (Object.keys(look).length && !link) return { problem: `${short} says how a clip is shown and has no link to one.` };
  if (look.carry && (from !== undefined || till !== undefined)) return { problem: `${short} has a time and also carries on from where it last stopped. Leave one of them out.` };
  if (look.carry && then) return { problem: `${short} is one of several clips under a line, and only a clip on its own can carry on.` };
  if (look.carry && own && !quiet) return { problem: `${short} carries on and is heard under words. Write it as [quiet: …] with own sound and how many seconds, since nobody has written down what is said in it.` };
  if (look.carry && look.freeze) return { problem: `${short} carries on and is stopped. Leave one of them out.` };
  if (look.carry && quiet && secs === undefined) return { problem: `${short} carries on, so say how many seconds it is on for.` };
  if (own && look.freeze) return { problem: `${short} is stopped and heard. Leave out own sound, or leave out freeze.` };
  if (look.face && (look.freeze || look.place)) return { problem: `${short} has face lock on a clip that is ${look.freeze ? "stopped" : "in one part of the screen"}. Leave one of them out.` };
  if (look.best && (own || look.freeze)) return { problem: `${short} asks for the best face on a clip that is ${own ? "heard, and that starts on their words" : "stopped where the clip before it had got to"}. Take best face out.` };
  if (look.beside && (look.freeze || look.place || look.cutin || look.cover)) return { problem: `${short} is side by side with others and also ${look.freeze ? "stopped" : look.place ? "in one part of the screen" : look.cover ? "covered in part, and that is a part of the whole screen" : "cut in on its own"}. Leave one of them out.` };
  if (look.exact && !(own && look.stop)) return { problem: `${short} says exact, which is for a clip that is heard with the time it starts and ends. Add own sound and both times, or take exact out.` };
  if (look.follow && !look.cover) return { problem: `${short} has nothing covered for it to follow. Say what to cover first, like cover 40 30 55 50.` };
  if (look.for && !quiet && !then) return { problem: `${short} says how long it is on for, and words are said over it: they say how long it is. Write it as [quiet: …] when nobody talks over it.` };
  if (look.for && (look.freeze || look.beside || look.on)) return { problem: `${short} says how long it is on for, and also ${look.on ? "which word it is cut to on" : look.beside ? "that it is on with the others" : "that it is stopped"}. Leave one of them out.` };
  if (look.linger && quiet) return { problem: `${short} is on for as long as it says. Write how many seconds, and take the hold out.` };
  if (own && look.rate) return { problem: `${short} is slowed down and heard. A clip heard in its own sound runs at its own speed.` };
  if (look.rant && !own) return { problem: `${short} becomes the music, and it isn’t heard. Add own sound, or take that out.` };
  if (look.volume && !own) return { problem: `${short} is turned ${look.volume > 0 ? "up" : "down"}, and it isn’t heard. Add own sound, or take that out.` };
  if (then && !link) return { problem: `${short} needs a link: it is another clip under the same words.` };
  if (!what) what = link?.who ?? (url ? hostOf(url) : quiet ? "Quiet" : "");
  if (!what) return { problem: `${short} doesn’t say what is seen.` };
  /* A card or a drawing that says how many seconds it is on for is a shot of its own, with nothing said over it: a title, a date. It is never a share of the words above it (decision 94). */
  const stands = !quiet && !link && secs !== undefined && (kind === "card" || kind === "sketch");
  /* A shot is whole seconds: a stretch that isn't is given the second it runs into, so no word at its end is lost. */
  const long = (look.for ? Math.ceil(look.for) : undefined) ?? secs ?? (till !== undefined && from !== undefined ? Math.ceil(till - from - 0.05) : undefined);
  return { kind: quiet && link ? "wanted" : kind, what: what.slice(0, 400), ...(link ? { link } : {}), ...(own ? { own: true as const } : {}), ...(long ? { secs: Math.max(1, Math.min(CUE_MOST_S, long)) } : {}), ...(quiet && !link ? { plain: true as const } : {}), ...(then ? { then: true as const } : {}), ...(quiet || stands ? { quiet: true as const } : {}) };
}

/** A crop as a script writes it. */
export const cropSays = (b: Box): string => `crop ${b.map((n) => Math.round(n * 100)).join(" ")}`;

/** A moment with its part of a second: "20:45.2". */
export const tenths = (s: number): string => { const ms = Math.round(s * 1000), m = Math.floor(ms / 60000), r = (ms - m * 60000) / 1000; return `${m}:${r < 10 ? "0" : ""}${Number(r.toFixed(3))}`; };
/** How a clip is shown, as a script writes it. */
/** How long a clip is on, as a script says it: in seconds when that is exact, or else in frames. */
export const forSaid = (s: number): string => { const f = Math.round(s * FRAMES_A_S), x = f / FRAMES_A_S; return Number.isInteger(Math.round(x * 1e6) / 1e5) ? `for ${Math.round(x * 10) / 10} seconds` : `for ${f} frames`; };
export const lookSays = (k: ClipLook, atS = 0): string[] => [...(k.whole ? ["whole screen"] : []), ...(k.me ? [ME_SAID[k.me]] : []), ...(k.read ? [`read "${k.read}"`] : []), ...(k.carry ? [CARRY_SAID] : []), ...(k.rant ? [RANT_SAID] : []), ...(k.freeze ? ["freeze"] : []), ...(k.face ? ["face lock"] : []), ...(k.best ? [k.best === 1 ? "best face" : `best face ${k.best}`] : []), ...(k.beside ? [k.swing ? "swing" : k.old ? "old screens" : "side by side"] : []), ...(k.linger ? [`hold ${k.linger}`] : []), ...(k.for ? [forSaid(k.for)] : []), ...(k.on ? [`on "${k.on}"`] : []), ...(k.place ? [`on black ${k.place.map((n) => Math.round(n * 100)).join(" ")}`] : []), ...(k.cover ?? []).map((c) => `cover ${c.map((n) => Math.round(n * 100)).join(" ")}`), ...(k.follow ? ["follow"] : []), ...(k.exact ? ["exact"] : []), ...(k.rate ? [`slow ${Math.round(k.rate * 100)}`] : []), ...(k.volume ? [`${k.volume > 0 ? "louder" : "quieter"} ${Math.abs(k.volume)}`] : []), ...(k.corner ? [`corner ${k.corner}`] : []), ...(k.bleep ? [`bleep ${k.bleep.map((x) => x.map((n) => tenths(atS + n)).join("-")).join(", ")}`] : [])];

/** Words given in quotation marks, or without. */
const bareWords = (t: string): string => t.trim().replace(/^["“”']+|["“”']+$/g, "").trim();
/** A ring or an arrow, as a script has one: whose face, or a place; what it says; and the word it comes up on. Or what is wrong with it. */
/** "after 3 seconds": with no word to come up on, how far into the shot. */
const AFTER = /^after\s+(\d+(?:\.\d)?)\s*(?:s|secs?|seconds?)?$/i;
const STAYS = /^stays?(?: (?:put|there|still))?$/i;
function markIn(shape: Mark["shape"], text: string): Mark | string {
  const [where = "", ...rest] = text.split("|").map((x) => x.trim()), face = /^(?:(?:the|his|her|their|my)\s+)?(?:face|head)$/i.test(where), nums = /^\d+(?:\.\d+)?(?:[\s,]+\d+(?:\.\d+)?){1,2}$/.test(where) ? where.split(/[\s,]+/).map(Number) : null;
  if (!face && !nums) return "needs to say where: “the face”, or how far across and down the picture in hundredths, like 62 40.";
  const on = rest.map((x) => /^on\s+(\S.*)$/i.exec(x)?.[1]).find(Boolean), stays = rest.some((x) => STAYS.test(x)), say = rest.filter((x) => x && !/^on\s+\S/i.test(x) && !STAYS.test(x) && !AFTER.test(x)), after = rest.map((x) => AFTER.exec(x)?.[1]).find(Boolean);
  if (say.length > 1) return "can have one thing beside it.";
  if (shape === "label" && !bareWords(say[0] ?? "")) return "needs what it says, like [label: the face | \"Her neighbour / said she saw nothing\"].";
  const words = bareWords(say[0] ?? "");
  if (words.length > MARK_LETTERS) return `has more beside it than can be read. Keep it to ${MARK_LETTERS} letters.`;
  return markOf({ shape, at: face ? "face" : nums, ...(stays && !face ? { stays: true } : {}), ...(after && !on ? { after: Number(after) } : {}), ...(words ? { text: words } : {}), ...(on ? { on: bareWords(on) } : {}) }) ?? "is off the picture. Across and down are from 0 to 100, and a ring is 3 to 80 wide.";
}
/** Whoever is in the clip, picked out of it: "them", and the word it is on if there is one. */
function themIn(as: Them["as"], text: string): Them | string {
  const [who = "", ...rest] = text.split("|").map((x) => x.trim()), on = rest.map((x) => /^on\s+(\S.*)$/i.exec(x)?.[1]).find(Boolean);
  if (as === "stretch" ? !/^(?:the )?(?:room|background|wall|them|him|her)$/i.test(who) : !/^(?:them|him|her|it|the (?:person|people|man|woman))$/i.test(who)) return as === "stretch" ? "is for the room behind somebody: write [stretch: the room]." : `goes on whoever is in the clip: write [${as}: them].`;
  if (rest.length > 1 || (rest.length && !on)) return `can only say which word it comes up on, like [${as}: them | on "never"].`;
  return { as, ...(on ? { on: bareWords(on) } : {}) };
}
/** Only whoever is in the clip is in colour, in either spelling. */
const IN_COLOUR = /^them in colou?r$/;
/** Words on the screen that stand behind whoever is in the clip. */
const BEHIND = /^behind(?: (?:them|him|her|it|the person))?$/i;
export interface Said { words: string; /** What is on the screen over them, and the words it jumps in on (src/film-over.ts). */ over?: Over; /** How the shot is told (src/film-told.ts). */ told?: Told; /** What the music does under them, or from them on. */ music?: MusicHere; cues: Cue[]; /** Its cues were all asked for with nothing said over them. */ quiet: Cue[] }
/**
 * A paragraph, as the words said and the cues under them, in order. Words with
 * no cue after them come last, on their own.
 */
export function cuesIn(paragraph: string): { parts: Said[]; problems: string[] } {
  const parts: Said[] = [], problems: string[] = [];
  let at = 0, open: Said | null = null;
  for (const m of paragraph.matchAll(CUE)) {
    /* Any other word in brackets on its own is somebody's: a [laughs] in a quotation. */
    const sound = m[2] === undefined ? MUSIC_SAID.get(m[1].toLowerCase().replace(/\s+/g, " ")) : undefined;
    if (sound) {
      const words = paragraph.slice(at, m.index).trim();
      if (words || !open) parts.push((open = { words, cues: [], quiet: [] }));
      at = m.index + m[0].length;
      open.music = sound;
      continue;
    }
    /* Words of the narrator's own on the screen, and where the picture jumps in: on whatever is above them. */
    const over = m[1].toLowerCase().replace(/\s+/g, " ").replace(/^fade (?=to )|^(?:comes|goes) (?=into|out)/, "");
    if (over === "count up") {
      const words = paragraph.slice(at, m.index).trim(), up = countIn(m[2], bareWords);
      if (words || !open) parts.push((open = { words, cues: [], quiet: [] }));
      at = m.index + m[0].length;
      if (typeof up === "string") problems.push(`${m[0]} ${up}`);
      else if (open.over?.count) problems.push("One shot has more than one [count up]. Say how many it goes up by, like [count up: 2].");
      else (open.over ??= {}).count = up;
      continue;
    }
    if (m[2] !== undefined && (OVER_CUES as readonly string[]).includes(over)) {
      const words = paragraph.slice(at, m.index).trim(), short = m[0].length > 90 ? `${m[0].slice(0, 89)}…` : m[0];
      if (words || !open) parts.push((open = { words, cues: [], quiet: [] }));
      at = m.index + m[0].length;
      const has = (open.over ??= {});
      if (over === "closer") {
        const w = bareWords(m[2]);
        if (!w || w.length > ON_LETTERS) problems.push(`${short} needs the word or two to jump in on, from the words above it.`);
        else if ((has.closer?.length ?? 0) >= CLOSER_MOST) problems.push(`One shot has more than ${CLOSER_MOST} jumps in.`);
        else has.closer = [...(has.closer ?? []), w];
        continue;
      }
      if (over === "note") {
        const say = m[2].replace(/\s+/g, " ").trim(), both = [has.note, say].filter(Boolean).join(" ");
        if (both.length > NOTE_LETTERS) problems.push(`${short} is longer than a note can be. Keep it to ${NOTE_LETTERS} letters.`);
        else if (say) has.note = both;
        continue;
      }
      if (over === "voice") {
        const v = voiceIn(m[2]);
        if (typeof v === "string") problems.push(`${short} ${v}`);
        else if (has.voice) problems.push("One line has more than one [voice: …]. Give each its own words.");
        else has.voice = v;
        continue;
      }
      if (over === "colour arrives" || over === "color arrives") {
        const w = bareWords(m[2].trim().replace(/^on\s+/i, ""));
        if (!w || w.length > ON_LETTERS) problems.push(`${short} needs the word the colour comes in on, from the words above it, like [colour arrives: on "green"].`);
        else if (has.tone) problems.push(TONE_TWICE);
        else has.tone = { as: "arrives", on: w };
        continue;
      }
      if (over === "layer") {
        const l = readLayer(m[2], ON_LETTERS);
        if ("problem" in l) problems.push(l.problem);
        else if ((has.layers?.length ?? 0) >= LAYERS_A_SHOT) problems.push(`One paragraph can say ${LAYERS_A_SHOT} things about the music’s layers. Put the rest under the next.`);
        else has.layers = [...(has.layers ?? []), l];
        continue;
      }
      if (over === "frame") {
        const f = readFrame(m[2], ON_LETTERS);
        if ("problem" in f) problems.push(f.problem);
        else if (has.frame) problems.push("One shot says twice how it is framed. Keep one of them: what is said holds until something else is.");
        else has.frame = f;
        continue;
      }
      if (SOFTS.test(over)) {
        const w = bareWords(m[2].trim().replace(/^on\s+/i, ""));
        if (!w || w.length > ON_LETTERS) problems.push(`${short} needs the word it happens on, from the words above it, like [${over}: on "grass"].`);
        else if (has.soft) problems.push(SOFT_TWICE);
        else has.soft = { way: over === "into focus" ? "in" : "out", on: w };
        continue;
      }
      if (FADES.test(over)) {
        const w = bareWords(m[2].trim().replace(/^on\s+/i, ""));
        if (!w || w.length > ON_LETTERS) problems.push(`${short} needs the word the picture goes on, from the words above it, like [${over}: on "gone"].`);
        else if (has.fade) problems.push(FADE_TWICE);
        else has.fade = { to: FADES.exec(over)![1] as "white" | "black", on: w };
        continue;
      }
      if (over === "outline" || over === "lift" || over === "stretch") {
        const them = themIn(over, m[2]);
        if (typeof them === "string") problems.push(`${short} ${them}`);
        else if (has.them) problems.push(`One shot has more than one of [outline: them], [lift: them] and [stretch: the room]. Keep one.`);
        else has.them = them;
        continue;
      }
      if (over === "circle" || over === "arrow" || over === "label") {
        const mark = markIn(over, m[2]);
        if (typeof mark === "string") problems.push(`${short} ${mark}`);
        else if ((has.marks?.length ?? 0) >= MARKS_MOST) problems.push(`One shot has more than ${MARKS_MOST} rings, arrows and labels.`);
        else has.marks = [...(has.marks ?? []), mark];
        continue;
      }
      const [text, ...more] = m[2].split("|").map((x) => x.trim()), behind = more.some((x) => BEHIND.test(x)), rest = more.filter((x) => !BEHIND.test(x)), on = rest.map((x) => /^on\s+(\S.*)$/i.exec(x)?.[1]).find(Boolean), say = text.replace(/^["“]([^"“”]*)["”]$/, "$1").trim();
      if (!say) problems.push(`${short} doesn’t say what goes on the screen.`);
      else if (say.length > OVER_LETTERS) problems.push(`${short} is more than can be read over a shot. Keep it to ${OVER_LETTERS} letters.`);
      else if (rest.length && !on) problems.push(`${short} can only say which word it comes up on, like | on "never", and that it goes behind them.`);
      else if (behind && say.length > BEHIND_LETTERS) problems.push(`${short} is more than goes behind somebody. Keep it to ${BEHIND_LETTERS} letters, or leave out “behind them”.`);
      else if ((has.words?.length ?? 0) >= OVER_WORDS_MOST) problems.push(`One shot has more than ${OVER_WORDS_MOST} things on the screen.`);
      else has.words = [...(has.words ?? []), { text: say, ...(on ? { on: bareWords(on) } : {}), ...(behind ? { behind: true as const } : {}) }];
      continue;
    }
    const bare = m[1].toLowerCase().replace(/\s+/g, " ").replace(/^fade (?=to )|^(?:comes|goes) (?=into|out)/, "");
    if (isToldCue(bare)) {
      const words = paragraph.slice(at, m.index).trim(), told = toldIn(bare, m[2]);
      if (words || !open) parts.push((open = { words, cues: [], quiet: [] }));
      at = m.index + m[0].length;
      if (typeof told === "string") problems.push(`${m[0].length > 90 ? `${m[0].slice(0, 89)}…` : m[0]} ${told}`);
      else if (open.told) problems.push(`${toldSaid(told)} is on a shot that already says ${toldSaid(open.told)}. A shot is told one way: keep one of them.`);
      else open.told = told;
      continue;
    }
    if (m[2] === undefined && !BARE.has(bare) && bare !== CROSS_CUE.frame) continue;
    const into = bare === CROSS_CUE.frame ? intoOf((m[2] ?? "").trim().split(/[\s,]+/).filter(Boolean).map(Number)) : null;
    if (bare === CROSS_CUE.frame && !into) problems.push(`[${CROSS_CUE.frame}] needs to say what to go into: the left, top, right and bottom of it in hundredths of the picture, like [${CROSS_CUE.frame}: 62 20 84 44], or which of the clips side by side before it, like [${CROSS_CUE.frame}: 3].`);
    const cross = bare === CROSS_CUE.frame ? (into ? ("frame" as const) : undefined) : m[2] === undefined ? (Object.keys(CROSS_CUE) as CrossKind[]).find((k) => CROSS_CUE[k] === bare) : undefined;
    if (cross) {
      const words = paragraph.slice(at, m.index).trim();
      if (words || !open) parts.push((open = { words, cues: [], quiet: [] }));
      at = m.index + m[0].length;
      if (open.over?.cross && open.over.cross !== cross) problems.push(`[${bare}] is on a shot that already has [${CROSS_CUE[open.over.cross]}]. The picture gets to a shot one way: keep one of them.`);
      else { (open.over ??= {}).cross = cross; if (into) open.over.into = into; }
      continue;
    }
    if (m[2] === undefined && (bare === "let it land" || bare === "keep this" || TONES.has(bare) || FADES.test(bare) || SOFTS.test(bare))) {
      const words = paragraph.slice(at, m.index).trim();
      if (words || !open) parts.push((open = { words, cues: [], quiet: [] }));
      at = m.index + m[0].length;
      const has = (open.over ??= {});
      if (bare === "let it land") has.land = true;
      else if (bare === "keep this") has.keep = true;
      else if (SOFTS.test(bare)) { if (has.soft) problems.push(SOFT_TWICE); else has.soft = { way: bare === "into focus" ? "in" : "out" }; }
      else if (FADES.test(bare)) { if (has.fade) problems.push(FADE_TWICE); else has.fade = { to: FADES.exec(bare)![1] as "white" | "black" }; }
      else if (has.tone) problems.push(TONE_TWICE);
      else has.tone = { as: TONES.get(bare)! };
      continue;
    }
    if (m[2] === undefined && (bare === "light sweep" || bare === "stutter" || IN_COLOUR.test(bare))) {
      const words = paragraph.slice(at, m.index).trim();
      if (words || !open) parts.push((open = { words, cues: [], quiet: [] }));
      at = m.index + m[0].length;
      (open.over ??= {})[bare === "stutter" ? "stutter" : bare === "light sweep" ? "sweep" : "colour"] = true;
      continue;
    }
    if (m[2] === undefined && bare === "best face") {
      const words = paragraph.slice(at, m.index).trim(), on = words ? undefined : open?.cues.at(-1) ?? open?.quiet.at(-1);
      if (words) parts.push((open = { words, cues: [], quiet: [] }));
      at = m.index + m[0].length;
      const fit = on?.link && !on.own ? [on.link, ...(on.link.then ?? [])].filter((l) => !l.look?.freeze) : [];
      if (!fit.length) problems.push(on?.link ? "[best face] is under a clip that is heard or stopped. It is for a clip nobody is heard in." : "[best face] has no clip above it. Put it straight under the clips it is for.");
      for (const l of fit) l.look = { ...l.look, best: l.look?.best ?? 1 };
      continue;
    }
    if (m[2] === undefined && bare === "face lock") {
      /* Every clip under these words, however many there are. */
      const words = paragraph.slice(at, m.index).trim(), on = words ? undefined : open?.cues.at(-1) ?? open?.quiet.at(-1);
      if (words) parts.push((open = { words, cues: [], quiet: [] }));
      at = m.index + m[0].length;
      const all = on?.link ? [on.link, ...(on.link.then ?? [])] : [], fit = all.filter((l) => !l.look?.freeze && !l.look?.place);
      if (!fit.length) problems.push(on?.link ? "[face lock] is under a clip that is stopped or in one part of the screen." : "[face lock] has no clip above it. Put it straight under the clips it is for.");
      for (const l of fit) l.look = { ...l.look, face: true };
      continue;
    }
    if (m[2] === undefined && (bare === "side by side" || bare === "swing" || bare === "old screens")) {
      const words = paragraph.slice(at, m.index).trim(), on = words ? undefined : open?.cues.at(-1) ?? open?.quiet.at(-1);
      if (words) parts.push((open = { words, cues: [], quiet: [] }));
      at = m.index + m[0].length;
      const all = on?.link ? [on.link, ...(on.link.then ?? [])] : [];
      if (all.length < 2) { problems.push(`[${bare}] needs two clips above it: one as a clip, and the next under it as [then: …].`); continue; }
      if (all.length > CLIPS_AT_ONCE) { problems.push(`[${bare}] has ${all.length} clips above it, and ${CLIPS_AT_ONCE} is the most that can be on at once.`); continue; }
      if (bare === "swing" && all.length > 2) { problems.push("[swing] goes between two clips, and there are more above it. Use [side by side], or take the others out."); continue; }
      if (all.some((l) => l.look?.freeze || l.look?.place || l.look?.cover)) { problems.push(`[${bare}] is under a clip that is stopped, in one part of the screen, or covered in part.`); continue; }
      for (const l of all) { const { swing: _s, old: _o, ...had } = l.look ?? {}; l.look = { ...had, beside: true, ...(bare === "swing" ? { swing: true as const } : bare === "old screens" ? { old: true as const } : {}) }; }
      continue;
    }
    if (bare === RANT_SAID) {
      const words = paragraph.slice(at, m.index).trim(), on = words ? undefined : open?.cues.at(-1);
      if (words) parts.push((open = { words, cues: [], quiet: [] }));
      at = m.index + m[0].length;
      if (!on?.link || !on.own) problems.push(`[${RANT_SAID}] needs somebody talking above it: a clip with own sound.`);
      else on.link.look = { ...on.link.look, rant: true };
      continue;
    }
    if (bare === "hold" && m[2] === undefined) {
      const words = paragraph.slice(at, m.index).trim(), on = words ? undefined : open?.cues.at(-1);
      if (words) parts.push((open = { words, cues: [], quiet: [] }));
      at = m.index + m[0].length;
      if (!on?.link || !on.own) problems.push("[hold] needs somebody talking above it: a clip with own sound.");
      else on.link.look = { ...on.link.look, linger: LINGER_S };
      continue;
    }
    if (bare === "run it back") {
      /* The clip before it again, for these words of it or all of them. Which clip that is is known when its section is laid out (src/film-script.ts). */
      const words = paragraph.slice(at, m.index).trim(), said = bareWords(m[2] ?? "");
      if (words) parts.push((open = { words, cues: [], quiet: [] }));
      at = m.index + m[0].length;
      parts.push((open = { words: said, cues: [{ kind: "wanted", what: said || AGAIN_WHAT, own: true, link: { url: "", look: { again: true } } }], quiet: [] }));
      continue;
    }
    const cue = m[2] === undefined ? { kind: "wanted" as const, what: FREEZE_WHAT, link: { url: "", look: { freeze: true as const } } } : readCue(m[1], m[2], m[0]);
    if (cue === null) continue;
    const words = paragraph.slice(at, m.index).trim();
    if (words || !open) parts.push((open = { words, cues: [], quiet: [] }));
    at = m.index + m[0].length;
    if ("problem" in cue) { problems.push(cue.problem); continue; }
    const { quiet, then, ...c } = cue as Cue & { quiet?: true; then?: true };
    /* Its own words are what is said on it, whatever it is under: a line of its own. */
    if (c.link?.look?.cutin) { if (open && !open.words && !open.cues.length && !open.quiet.length) parts.pop(); parts.push((open = { words: c.what.replace(/^["“”']+|["“”']+$/g, ""), cues: [{ ...c, what: c.what.replace(/^["“”']+|["“”']+$/g, "") }], quiet: [] })); continue; }
    if (then) {
      /* Under the same words as the clip before it, and played after it. */
      const on = words ? undefined : open!.cues.at(-1) ?? open!.quiet.at(-1), next = c.link && { ...(c.what !== c.link.who && c.what !== hostOf(c.link.url) ? { what: c.what } : {}), ...c.link };
      if (!next) continue;
      if (!on?.link) problems.push(`${m[0].length > 90 ? `${m[0].slice(0, 89)}…` : m[0]} has no clip above it to follow.`);
      else if ((on.link.then?.length ?? 0) >= CLIPS_A_LINE - 1) problems.push(`${on.what} has more than ${CLIPS_A_LINE} clips under one line.`);
      else {
        if (next.look?.for && !open!.quiet.includes(on)) { problems.push(`${m[0].length > 90 ? `${m[0].slice(0, 89)}…` : m[0]} says how long it is on for, and words are said over it. Say which word it comes in on instead, like on "the window", or put the clips in a [quiet: …] of their own.`); continue; }
        on.link = { ...on.link, then: [...(on.link.then ?? []), next] };
        /* Each says how long it is on, so together they are how long the shot is: planned as whole seconds, as every shot is, and timed to the frame (src/film-pace.ts). */
        const all = [on.link, ...on.link.then!].map((l) => l.look?.for);
        if (all.every((x) => x)) on.secs = Math.min(CUE_MOST_S, Math.max(1, Math.ceil(all.reduce<number>((a, x) => a + x!, 0) - 0.001)));
      }
      continue;
    }
    /* What the music does has been said for what is above: a quiet shot after that is for what comes after it. */
    if (quiet && open!.music) parts.push((open = { words: "", cues: [], quiet: [] }));
    (quiet ? open!.quiet : open!.cues).push(c);
  }
  const rest = paragraph.slice(at).trim();
  if (rest || !parts.length) parts.push({ words: rest, cues: [], quiet: [] });
  return { parts, problems };
}

/** A shot of what a cue shows, with nothing said over it. */
export const QUIET_S = 4;
export const quietShot = (c: Cue): PlanBlock => ({
  dur: c.secs ?? QUIET_S,
  picture: pictureOfCue(c),
  sound: c.own ? { mode: "sync", text: c.what, status: "wanted" } : { mode: "breathe", text: c.what, status: "" },
});
export const pictureOfCue = (c: Cue): PlanBlock["picture"] => ({ kind: c.kind, what: c.what, status: c.kind === "wanted" || c.kind === "you" ? "wanted" : "have" });
/** The same words, seen as the cue says: and where they are the clip's own, heard from it, for as long as the clip says them. */
export const withCue = (b: PlanBlock, c: Cue): PlanBlock => ({
  ...b,
  picture: pictureOfCue(c),
  ...(c.own ? { dur: c.secs ?? b.dur, sound: { mode: "sync" as const, text: b.sound.text, status: "wanted" as const } } : {}),
});

/**
 * WHAT TO TELL CLAUDE. Pasted into the chat where the film was worked out, it
 * gets back the one thing this page reads. Kept beside what reads it, and a
 * test holds its example to that.
 */
export const HANDOFF = `Give me the finished video as one block of plain text I can paste into Aldershot. Use exactly this form:

# Name of the section
A paragraph of what I say, word for word.
[clip: what is seen in it | https://link | 1:02-1:20 | who owns it | public domain, or needs permission]

The next paragraph I say.
[draw: what the drawing or diagram should show]

"The words somebody says in the clip, word for word."
[clip: who is talking, and where | https://link | 0:48-1:05 | who owns it | needs permission | own sound]

[quiet: what is seen with nothing said | 5 seconds]

Rules:
- A cue in square brackets goes under the words it is seen over. One clip a cue. If two clips are seen over one paragraph, put each one straight after the words it goes with.
- The words that start a cue are clip, photo, draw, card, me or quiet. Use "me" when I'm on camera, and "card" for words on screen.
- A video of my own that is on my Footage in Aldershot is used the same way, with the address of its page there as the link: https://aldershot.io/sources/… Times can go to the hundredth of a second: 4:10.37-4:16.02.
- To cut between several clips under one paragraph, put the first as a clip and each of the others straight under it as [then: what is seen | https://link | 1:02-1:05]. They share the paragraph equally, so about one for every three to five seconds of talking.
- To cut several clips to exact lengths, put them where nobody is talking and say how long each is on: [quiet: fire | https://link | 1:02-1:05 | for 48 frames], then [then: hands | https://link | 2:10-2:12 | for 36 frames] under it. There are 30 frames in a second, and for 1.2 seconds works too. It lasts as long as they add up to, and there can be as many as it takes, up to 60. Under words, use on "the word" instead, so the cut stays with what is said.
- Each of those comes in where a phrase of mine starts. To cut to one on a word instead, add which, exactly as it is in the paragraph: [then: the window | https://link | 1:02-1:05 | on "the window"]. For a clip that shows the thing the word is.
- If a copy has somebody's logo or face round the edge, add the part to keep as left, top, right and bottom in hundredths of the frame: crop 0 10 70 90. Only if you've seen it.
- A quiet clip can also be slowed (slow 75, in hundredths of its speed), carry a year or a place in its corner (corner 2013), or sit in one part of a black screen (on black 60 20 95 80: left, top, right, bottom). Only when it says something: most clips need none of these.
- If a chat or a banner in a clip shows people's names and can't be cropped out, cover that part of the screen: cover 0 50 20 100, one for each part. Over something that moves, add follow after it and the bar goes with it.
- To turn one clip that is heard up or down, write louder 4 or quieter 3 on its line, in decibels: 3 is easily heard, 6 is a lot. Every clip is brought to one level already, so this is for the one that still isn't right.
- To stop somebody as I start talking, write [freeze] on its own under what I say. The clip just before it stops on its last frame, the colour goes out of it and it moves in slowly on them while I talk. It holds for the whole of what I say, and the next clip of them brings them back. Where I say two paragraphs one after the other, put [freeze] under each and it carries on. Don't cut away from a freeze with [then: …] unless I ask.
- To have clips on the screen at the same time, write [side by side] on its own under the two or more of them that are under one line. Two or three stand in a row, and up to eight make a wall. It is for a comparison the line is making: then and now, what he said and what he did, the same thing in many places. Put corner 2016 on each to say which is which, and [face lock] under them as well to bring the eyes level.
- To fill a wall a clip at a time, write [side by side] under them and say which word each comes in on: [then: the second one | https://link | 1:02-1:05 | on "and then"]. The first is there from the start, and each of the others arrives in its place on its word.
- To have them on old televisions on a shelf in a dark room, write [old screens] under them in place of [side by side]. The sets come on one after another. For many people saying the same thing, or the same person over the years; and then the camera can go into one of them, with [through the frame: 2] under the next line. Once in a video.
- To go back and forth between two clips, faster each time, write [swing] under the two of them. One is on the left, then the other on the right. For two things that answer each other or can't both be true. Once in a video.
- To hold people's faces still and matched, write [face lock] on its own under the clips of a line. Their eyes stay on one point at one size, across every clip under that line and on into the next line that has it too. It is for cutting between faces: one person over the years, or several people one after another. Only where a face is clear and fairly large in every clip.
- To land each clip on the best moment of somebody's face, write [best face] on its own under the clips. Aldershot looks through the part of the video it has and starts each clip where they face the camera with their eyes open, instead of on a blink. It is for faces that go by quickly: one person over the years, with [face lock] under them too. Write best face 2 on one clip to have the next best moment instead. Only on clips nobody is heard in.
- To open the video on its strongest moment before its title, write [cold open: "their words"] on its own as the first thing in the script. The words are exact, five to twenty seconds of somebody who is heard later in the video, and the video has to come back to them. Aldershot writes in the clip and the title.
- For one look over the whole video, write [finish: cold] on a line of its own at the top. There are six: house (what every video has), soft glow, old print, black and white, cold, vivid. [match the clips], also on a line of its own, brings footage from different places to about the same brightness, contrast and colour. Both are for the whole video, never one shot, and nobody asks for either without a reason.
- To have each clip’s credit give the channel it is from and the day it was put up, write [clip dates] on a line of its own at the top. Aldershot fills both in from the video’s own page as it fetches the clip, so don’t look them up or write them into the credits.
- To put a few words of mine on the screen over somebody talking, or over my own line, write [on screen: He voted against it. Twice. | on "never"] under it. "on" is the word it comes up on, out of the words that are being said; leave it out and it is there from the start. It is for correcting them as they say it, or saying what it means. Under ten words, and nothing the video can't back up. It never just repeats what is being said.
- To set a few words large behind the person in a clip, the way a title stands behind somebody in a film, write [on screen: Eleven years | behind them] under it, with | on "never" as well if they come up on a word. One to four words, over a clip of one or two people with room beside or above them. Once or twice in a video.
- To keep the person in a clip in colour while everything round them goes grey, write [them in colour] under it. For picking one person out, once or twice in a video. It does nothing in footage that is already black and white.
- To have a line of mine large on the screen, each word lighting up as it is said, write [words that move] under it. For the one line a viewer should leave with, and only a line I say.
- To race through a long stretch of time on a clock and stop on the moment, write [speed ramp: five months] under the line, with | from 2023-11-14 after it to run it on a calendar from that day. For a line where the wait is the point. It goes over a photo or a drawing, never over a clip.
- To cut quickly through several clips or photos on a beat, put them under one line as a clip and [then: …], and write [montage] under them. It can also be on the music, counting down, torn or with beeps: [montage: on the music | counting down].
- A montage can be for something, and nearly always should be. Write one of these in it. [montage: building up] has each picture on for less time than the one before, on the beat with | on the music: for something growing or getting out of hand. [montage: a list] brings each picture up as the thing it shows is named: put them in the order the line names them, one for each. [montage: time passing] melts each picture into the next: photos of the same kind of view over the years. [montage: then and now] sends a line across the screen from a place then to the same place now: two pictures from the same spot, the old one first, with a year in the corner of each (corner 1935). At least one of any two next to each other has to be a photo for a melt or a line; between two videos it is a cut.
- To have a shot in black and white, write [black and white] under it. To have the colour come into it, write [colour arrives: on "green"] for the colour to flood in on that word, or [colour arrives] for it to come slowly. It is for one turn in a video, when what is said turns: put [black and white] on the few shots before it so there is something to turn from. The picture has to have been taken in colour. An old photo that was only ever black and white has none to bring back.
- To put footage of different shapes in one frame, write [frame: window] under the first shot it is for, or straight under a heading. Every clip from there on sits in one window on black, until something else is said. [frame: window | 16:9] or | square gives it another shape. [frame: opens] widens the window to the whole screen as its shot starts, or on a word: [frame: opens | on "now"]. [frame: whole] shows each clip at its own shape with nothing cut off, and [frame: fill] goes back to filling the screen. It is a decision about a whole stretch of the video, so say it once, and open a window once.
- To have a picture start soft and come sharp, as a lens being turned, write [into focus] under the line, or [into focus: on "grass"] to have it sharp as that word is said. [out of focus: on "gone"] goes the other way, and [out of focus] with no word is the end of the shot. It opens something, or lets somebody go. Words on the screen stay sharp. Once or twice in a video.
- To have the picture brighten away to white, or sink to black, write [to white: on "sun"] or [to black: on "gone"] under the line, with the word it starts on. It takes a little over a second and stays gone until the next shot, and words on the screen stay to be read. [to black] with no word is the end of the shot. It closes something: the end of a part, or the one place where it all stops. Once or twice in a video.
- A shot with [keep this] under it is one I am happy with. Leave its words, its clips and everything under it exactly as they are, [keep this] included, whatever else I ask for. You can move it. Only put [keep this] on a shot if I ask you to.
- For the one line the whole video was leading to, write [let it land] under it. Everything stops before it, it is said with nothing under it, and the picture stays for two and a half seconds after it with nothing cut to. Once in a video, twice at the most, and never two moves on the same line.
- To score it in layers, send each one with send_file as a layer with a name, then say where it comes in, under the words it goes with: [layer: strings | in], [layer: synth | in at 40% | on "robots" | over 8], [layer: synth | 90% | on "everywhere" | over 4], [layer: strings | out | on "empty" | over 0]. Each is on a word, so when I record my lines the music moves with them and nothing is mixed again. They play together, drop under a voice and come up where nobody talks by themselves, so send them dry and at full level, with no ducking in them. in step brings one in at the same place as the layer already playing, for parts of one piece. 12.5 lands puts 12.5 seconds into the file on the word, for a hit or a swell that has to fall there; it starts that much sooner. goes round plays it again when it runs out.
- To have the video end by running back into its first frame, for something that plays over and over, write [loop the video] on a line of its own at the top.
- To have a line in my own voice out of one video of mine while the picture shows others, write the words exactly as I say them, and under them [voice: me, Aug 19 | https://aldershot.io/sources/… | 3:18-3:24], then the pictures as usual: a clip and [then: …]. It takes the address of a video on my Footage and the times I say it at, to about the second. It is cut on my first and last word, cleaned up and set to one level with my other lines, and none of the footage under it is heard. Add | exact to use the times as they are.
- To leave me a note about a shot, write [note: The date here is a guess, check it] under it. I see it on the shot's page and in the storyboard, and it is never on the video. Any note already there is mine: keep it, and do what it asks if it asks for something.
- To show something posted on X, write [post: https://x.com/name/status/123] under the line, with its real address. Who wrote it, what they wrote and the day are read from the post. Never write out a post's words yourself, and never give an address you haven't got.
- To point at something in a clip, write [circle: the face | "Eleven years. No comment." | on "never"] or [arrow: 62 40 | "The date"] under it. "the face" goes round the face in the picture and stays with it as they move; otherwise give how far across and down the picture it is in hundredths, at the moment it comes up, and for a ring a third number for how wide: it stays with that too, and goes when that goes out of sight. The words beside it and the word it comes up on can both be left out. Look at the shot first: a ring in the wrong place is worse than none. One or two in a video, and only where a viewer would miss it.
- To say who or what something is, write [label: the face | "Her neighbour / said she saw nothing" | on "neighbour"] under the clip. A dot goes on them with a thin line out to the name, and it all goes where they go. What comes after the slash is smaller. A place in the picture works in the same way as for a ring.
- To pick somebody out of a clip, write [outline: them] under it for a line drawn round them that moves as they do, or [lift: them] to have them come forward while everything behind goes dark and soft. Add | on "never" for either to happen on a word. One clip on the line, filling the screen, with one or two people in it. Once or twice in a video.
- To have the room behind somebody pull away while they stay exactly as big as they were, write [stretch: the room] under the clip, or add | on "never" for it to start on a word. For the moment the ground goes from under somebody. One person, near the camera, for four seconds or more. Once in a video.
- To jump the picture in on one word, write [closer: "never"] under the words it is in. At most one in half a minute.
- To come back to one long clip and have it go on from where it last stopped, give the time it starts at where it is first used, and after that write carry on in place of a time: [clip: The call goes on | https://link | carry on | whose it is]. With nothing said over it, say how many seconds: [quiet: The call goes on | https://link | carry on | whose it is | 6 seconds]. Never work the time out yourself.
- To show a real page and go in to the words on it, use a photo of the page and add read with the words exactly as they are printed: [photo: The Bureau of Soils bulletin, 1909 | https://link | whose it is | public domain | read "can not be used up"]. The page is seen whole, then the picture goes in to those words and they light up. Only words you know are on that page.
- For a real map, write [map: fill Oklahoma; Kansas; Texas | places Boise City, Oklahoma; New York City | join | caption May 1934] under the line. fill is the countries, states or provinces filled in; places are pinned where they really are, each town with the state or country it is in; join draws the way from one to the next, only when something went that way. Leave out any part you don't need, and give no coordinates. To show how big an area is, write [map: size 5 million acres | of grass plowed | New Jersey]: the area, what it is, and a country, state or province to lay it over at the same scale.
- To keep a count on the screen through the whole video, write [running count: Times his story changes] once, on a line of its own: what it counts, in a few words. It starts at 0 and goes up where you write [count up] under a line; [count up: on "never"] on a word, [count up: 2] by more than one. Aldershot adds it up. It is for something the video shows happening again and again, and each one has to be on the screen when it goes up.
- To have light go across the cut into a shot, write [light sweep] under its line. It is for one big change of place or time, once or twice in a video. A plain cut is nearly always better.
- To have the shot before run off to the side and this one come in after it, as if the camera had been swung round, write [whip pan] under this shot's line. To have the shot before go in on somebody's eye and this shot be what is inside it, write [through the eye]; the shot before has to end on one clip of somebody with an open eye you can see. To have the camera go into something in the shot before (a picture on the wall, a television, a window, a doorway) and this shot be what is inside it, write [through the frame: 62 20 84 44]: its left, top, right and bottom, in hundredths of the picture as it is at the end of that shot. Look at that shot before you write them. Where that shot is clips side by side, write which one to go into: [through the frame: 3]. Each is for one change of place, or of what is in somebody's head, once or twice in a video.
- To make a clip catch as it starts, its first quarter second three times and then on, write [stutter] under it. For a quiet clip only, on one hard moment, once or twice in a video.
- To stay on somebody after they finish, with nothing said and the music out, write [hold] under their clip. Once or twice in a video. The picture under a paragraph of mine can stay on after I finish too: hold 2 in its cue, for two seconds.
- To have somebody say it again, write [run it back: "the words to hear again"] on its own straight after their clip. The picture runs back and they say it again, closer. No link or time is needed: it is the clip above. The words must be exactly theirs, from what was just heard.
- To answer what I just said with a line out of a film or a show, the way a commentary video does, write [cut in: the line, word for word | https://link | 0:03-0:04.5 | what it is from] under my words. It lands on my last word with the music out, plays its line with its own sound, and cuts straight back to me. One to three seconds. A joke works once: no more than one or two a minute, and only a line that answers what I said. Never guess the time; find_line finds it. The manual has a page of well-known ones by what they answer (ask it for “lines”), but one that fits exactly beats one everybody knows.
- If I've said I have something on my Aldershot shelf, write [kept: its name] on its own under the words it goes with, in place of a clip. Only a name I gave you or read_shelf lists.
- To have what somebody says become the music, write [becomes the music] under their clip. A beat is made out of their own sounds (a hand on the desk, hard Ts, breaths, a held vowel), at the speed they talk, starts while they are still going, carries on low under the lines after it, and stops dead at the end of the section or before a line with [sound out]. For one rant of four seconds or more, once in a video.
- To say what the music does, write one of these on its own under the words it goes with: [music up], [music down] or [no music] for that line; [sound out] to have everything stop dead just before it, a moment of nothing, and the line said into that; [hold music] for a cheerful telephone tune from that line to the end of the section, and [music back] to end it sooner. To have it from the start of a section, put it straight under the heading. Most lines need none.
- For a clip that is heard, a time can go to a tenth of a second, and then it starts and stops there: 1:18-1:31.5. If the words above it are found in its sound, it is cut to start on the first of them and stop on the last. To have your times whatever the words are, add exact after own sound.
- To bleep a word in a clip that is heard, say when it starts and ends in the video, to a tenth of a second: bleep 20:45.2-20:45.7. Put a comma between two of them. Only if you know the times.
- Give the start and end time of the part to use, as minutes and seconds. Leave the time out if you haven't checked it. Don't guess one.
- Real things first. Put a clip or a photo under every paragraph: the person, the place, the page, the post itself. After somebody speaks in a clip, let the same clip run on under what I say next.
- Keep every link you found. If you know what real thing belongs there and have no link for it, write the cue without one and I'll find it. If you don't, leave the cue out.
- Use draw only for a map, a chart or a timeline. A title or a date on its own is a title card with its seconds: [title: 29 October 2026 / Six days earlier | 3 seconds]. Write only the words that go on it. What comes after the slash is set smaller, under the title.
- Don't put anything else in the block: no notes, no table, no bold.
- After the block, separately, list what still needs checking.`;
