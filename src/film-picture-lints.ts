/**
 * THE PICTURE, CHECKED BY COUNTING (decision 81).
 *
 * WHY. The owner, 25 Dec 2026: "how did we set the bar for quality… what are
 * the limitations? I don't even know." The answer was that a film's level
 * (src/film-standing.ts) is counted from pictures, recorded lines and real
 * footage, the script has lints of its own (src/film-lints.ts), and nothing
 * at all looked at the picture: a film could be Strong while it played as
 * six drawings in a row. His own bar, said before: a video is "dynamic and
 * made of many different components", and one thing held for a long time
 * "is not a complete video".
 *
 * FOUR CHECKS, each counted from the film as the player plays it
 * (src/film-player.ts, `shotsNow`), none of them a model, and each a
 * sentence with the shots it is about (invariant 3: a reason, no score):
 *
 *  ONE PICTURE FOR A LONG TIME — a still or a drawing on screen for more
 *  than HOLD_S seconds. A clip moves and a person talking moves; a picture
 *  with a slow push in on it is still one picture.
 *
 *  DRAWINGS IN A ROW — more than DRAWN_RUN drawings one after another with
 *  nothing else between them.
 *
 *  THE SAME DESIGN AGAIN — SAME_RUN drawings running that are one design,
 *  whatever plays between them: the third quote is the one a viewer
 *  notices is a quote. A text card is left out of this one: it has one
 *  design, and a finding nobody can act on is noise.
 *
 *  TOO MUCH TO READ — a drawing whose words come to more characters a
 *  second than a caption is allowed (src/captions.ts, MAX_CPS).
 *
 * The numbers are this build's: there is no research behind 20 seconds or
 * three in a row, and they are here to be moved when a real film shows
 * they are wrong.
 *
 * NOT COUNTED. A shot inside a section told as one scene (src/scene.ts):
 * the scene plays in place of the shot's own picture, and it ends a run. A
 * shot that is not made yet (a ghost, a hold): the level already says it
 * has no picture. Words on screen as they are said (the Captions design):
 * that is how a film is told, and it keeps the voice's own pace.
 *
 * NOT HERE, and wanted: anything that needs the frame itself. Whether text
 * is too small on a phone, whether a frame is mostly empty, whether a
 * drawing has finished moving long before its shot ends. Those need the
 * drawing engines run against something that measures what they draw.
 *
 * PURE.
 */
import { pinsOf } from "./geo.ts";
import { COLD_OPEN } from "./film-cold-open.ts";
import { montageCuts } from "./film-montage.ts";
import { dayOf, videoKey, type Abouts } from "./video-about.ts";
import { readFor } from "./film-over.ts";
import { MAX_CPS } from "./captions.ts";
import type { PlayShot } from "./film-player.ts";
import { designName } from "./sketch.ts";

export const HOLD_S = 20;
export const DRAWN_RUN = 3;
export const SAME_RUN = 3;
/** How many of a finding's shots are named: the first few, and the sentence carries the count. */
export const PICTURE_SHOWS = 4;

export type PictureCheck = "held" | "drawn" | "design" | "read" | "talk" | "uncut" | "again" | "brief" | "closer" | "cutins" | "worn" | "beat" | "busy" | "same" | "untold" | "order" | "undated" | "back" | "short" | "gap";
export interface PictureItem { /** The shot, as "section:i". */ ref: string; startS: number; label: string; note: string; /** The other shot it is about, where it is about two. */ was?: string }
export interface PictureFinding { kind: PictureCheck; name: string; text: string; items: PictureItem[] }

export const PICTURE_CHECKS: Record<PictureCheck, string> = {
  held: "One picture for a long time",
  drawn: "Drawings in a row",
  design: "The same design again",
  read: "Too much to read",
  talk: "A long time without hearing them",
  uncut: "One clip under a long line",
  again: "The same moment twice",
  brief: "Words gone before they can be read",
  closer: "Jumping in too often",
  cutins: "Lines from films close together",
  worn: "A move used too many times",
  beat: "Effects on a timer",
  busy: "A lot going on at once",
  same: "One video for a long time",
  untold: "A move that has nothing to work with",
  order: "Out of order",
  undated: "Clips with no date",
  back: "The same shot again and again",
  short: "A quote that is cut short",
  gap: "A long quiet in the middle of a clip",
};

const n = (k: number, one: string, many: string) => `${k} ${k === 1 ? one : many}`;
const refOf = (s: PlayShot) => `${s.section}:${s.shot - 1}`;
const short = (text: string) => { const t = text.replace(/\s+/g, " ").trim(); return t.length > 44 ? `${t.slice(0, 43).trimEnd()}…` : t; };
/* A clip by what is said on it, which is how somebody knows it: a run of clips from one video all show “him at the desk”. A picture by what it is. */
const labelOf = (s: PlayShot) => { const said = s.look !== "clip" ? "" : short((s.sound.text || "").replace(/^["“\s]+|["”\s]+$/g, "")); return said ? `“${said}”` : ""; };
const nameOf = (s: PlayShot) => labelOf(s) || short(s.what) || `Scene ${s.sceneN}, shot ${s.shot}`;
const item = (s: PlayShot, note: string): PictureItem => ({ ref: refOf(s), startS: s.startS, label: nameOf(s), note });

/** A drawing that is made and plays as itself: not a ghost drawn as its words, not inside a scene, not the words as they are said. */
const drawn = (s: PlayShot) => s.look === "drawing" && !s.faint && !s.bare && !s.scene && !!s.drawing && s.drawing.design !== "captions" && !s.post;
/** A picture that does not move by itself and is made: a still, or a drawing. */
const still = (s: PlayShot) => !s.scene && (s.look === "picture" || drawn(s));
/* A map is read by its names: where each place is, and the lines of the map, are for drawing it. */
const wordsOf = (s: PlayShot) => (s.drawing?.design === "atlas" ? [...s.drawing.words.lit.split("\n"), ...pinsOf(s.drawing.words.places).map((p) => p.name), s.drawing.words.caption] : Object.entries(s.drawing?.words ?? {}).filter(([k]) => !k.startsWith("_")).map(([, v]) => v)).join(" ").replace(/\s+/g, " ").trim();

/** Each stretch of the list where `same(a, b)` holds from one to the next, among those `keep` lets in. A shot it doesn't let in ends a stretch only when `breaks` is set. */
function runs(shots: ReadonlyArray<PlayShot>, keep: (s: PlayShot) => boolean, same: (a: PlayShot, b: PlayShot) => boolean, breaks: boolean): PlayShot[][] {
  const out: PlayShot[][] = [];
  let now: PlayShot[] = [];
  for (const s of shots) {
    if (!keep(s)) { if (breaks) { out.push(now); now = []; } continue; }
    if (now.length && !same(now[now.length - 1]!, s)) { out.push(now); now = []; }
    now.push(s);
  }
  out.push(now);
  return out.filter((r) => r.length);
}

/** The fewest times anybody is heard for the film to be one that goes back and forth; how long the narrator talks before that has stopped; how long one clip is looked at while they do; and how much of a moment has to be the same. */
export const PACE_LEAST = 3, TALK_S = 40, UNCUT_S = 8, AGAIN_S = 1;
/** The same shot, for somebody watching: this near in its own video, this many shots, inside this long. */
export const BACK_NEAR_S = 120, BACK_TIMES = 3, BACK_S = 45;

/** A stretch of a video as a shot uses it, in the video's own seconds. */
interface Use { s: PlayShot; video: string; from: number; to: number }
function usesOf(s: PlayShot): Use[] {
  if (s.sceneTitle === COLD_OPEN) return [];
  if (s.montage) {
    const cuts = s.montage.cuts, starts = s.montage.together ? cuts.map(() => 0) : montageCuts(s.dur, cuts.length, s.montage.edges);
    return cuts.flatMap((c, k) => (c.told && !c.view?.drain ? [{ s, video: videoKey(c.told.url), from: c.told.atS, to: c.told.atS + (s.montage!.together ? s.dur : (starts[k + 1] ?? s.dur) - (starts[k] ?? 0)) * (c.view?.rate ?? 1) }] : []));
  }
  if (s.look !== "clip" || !s.find || s.clip?.view?.drain || s.clip?.again) return [];
  return [{ s, video: videoKey(s.find.url), from: s.find.atS, to: s.find.atS + s.dur * (s.clip?.view?.rate ?? 1) }];
}

/** `cards` is the shots that are a text card, as "section:i": a card has one design and nobody can give it another, so it neither counts toward the same design again nor ends a run of it. */
export function pictureLints(shots: ReadonlyArray<PlayShot>, cards: ReadonlySet<string> = new Set(), /** Whose each video is and the day it was put up. */ abouts?: Abouts, /** One that somebody has looked at and left as it is (src/turn-store.ts). */ left: (kind: PictureCheck, item: PictureItem) => boolean = () => false): PictureFinding[] {
  const out: PictureFinding[] = [];
  const add = (kind: PictureCheck, text: string, all: PictureItem[]) => {
    const items = all.filter((x) => !left(kind, x));
    if (!items.length) return;
    /* The sentence counts all of them, so with some left alone it says how many there still are, and what to do. */
    out.push({ kind, name: PICTURE_CHECKS[kind], text: items.length === all.length ? text : `${items.length === 1 ? "One is" : `${items.length} are`} left to look at. ${text.slice(text.search(/[.:] /) + 2).replace(/^./, (c) => c.toUpperCase())}`, items: items.slice(0, PICTURE_SHOWS) });
  };

  const held = shots.filter((s) => still(s) && s.dur > HOLD_S);
  if (held.length) add("held", `${n(held.length, "shot stays", "shots stay")} on one picture for more than ${HOLD_S} seconds. Split the line in two so each half gets a picture of its own.`, held.map((s) => item(s, `${Math.round(s.dur)} seconds`)));

  const rows = runs(shots, drawn, () => true, true).filter((r) => r.length > DRAWN_RUN);
  if (rows.length) {
    const most = Math.max(...rows.map((r) => r.length));
    add("drawn", `${rows.length === 1 ? `${most} drawings play` : `In ${rows.length} places, up to ${most} drawings play`} one after another. Put a clip, a photograph or yourself between them.`, rows.map((r) => item(r[0]!, `the first of ${r.length}`)));
  }

  const alike = runs(shots, (s) => drawn(s) && !cards.has(refOf(s)), (a, b) => a.drawing!.design === b.drawing!.design, false).filter((r) => r.length >= SAME_RUN);
  if (alike.length) {
    const most = alike.reduce((a, b) => (b.length > a.length ? b : a));
    const name = designName(most[0]!.drawing!.design);
    add("design", `${alike.length === 1 ? `${most.length} drawings running are` : `In ${alike.length} places, up to ${most.length} drawings running are`} the same design${alike.length === 1 ? `, ${name}` : ""}. Give one of them a different design.`, alike.map((r) => item(r[0]!, `the first of ${r.length}, ${designName(r[0]!.drawing!.design)}`)));
  }

  const dense = shots.filter((s) => drawn(s) && s.dur > 0 && wordsOf(s).length / s.dur > MAX_CPS);
  if (dense.length) add("read", `${n(dense.length, "drawing has", "drawings have")} more words than can be read in the time ${dense.length === 1 ? "it is" : "they are"} on screen. Cut the words, or give the shot longer.`, dense.map((s) => item(s, `${wordsOf(s).length} characters in ${Math.round(s.dur)} seconds`)));

  /* HOW A SHOT IS TOLD (decision 153), asked for where there is nothing to do it with. */
  const one = shots.filter((s) => s.untold === "montage"), over = shots.filter((s) => s.untold === "ramp");
  if (one.length) add("untold", `${n(one.length, "montage has", "montages have")} one clip, so there is nothing to cut to. Put another under the line, or take the montage off.`, one.map((s) => item(s, "one clip on it")));
  if (over.length) add("untold", `${n(over.length, "speed ramp is", "speed ramps are")} on a shot with a clip playing, where the clock doesn’t show. Take the clip off, or the ramp.`, over.map((s) => item(s, "a clip is playing")));

  /* THE PACE (decision 111), in a film that has people heard in it. */
  /* Somebody heard is somebody heard whether their clip is in yet or not: a film of one man's streams was told he talks too long (decision 185). */
  const theirs = (s: PlayShot) => Boolean(s.clip?.sound) || s.sound.mode === "sync";
  if (shots.filter(theirs).length >= PACE_LEAST && !ofClips(shots)) {
    const long = runs(shots, (s) => !theirs(s) && !s.title && s.look !== "credits", (a, b) => a.section === b.section, true).map((r) => ({ r, s: r.reduce((k, x) => k + x.dur, 0) })).filter((x) => x.s > TALK_S);
    if (long.length) add("talk", `${long.length === 1 ? "In one place" : `In ${long.length} places`} you talk for more than ${TALK_S} seconds before anybody else is heard. Put a few words of theirs in the middle, or make it shorter.`, long.map((x) => item(x.r[0]!, `${Math.round(x.s)} seconds from here`)));

    const one = shots.filter((s) => s.look === "clip" && s.clip && !s.montage && !theirs(s) && !s.clip.view?.drain && s.sound.mode === "vo" && s.dur > UNCUT_S);
    if (one.length) add("uncut", `${n(one.length, "line has", "lines have")} one clip under ${one.length === 1 ? "it" : "them"} for more than ${UNCUT_S} seconds. Cut to another clip part of the way through.`, one.map((s) => item(s, `${Math.round(s.dur)} seconds`)));

  }

  /* The same seconds of the same video, anywhere in the film: the one clip on a shot, or any of several under a line. A cold open is meant to come round again, and so is what is run back or held still. */
  const seen = new Map<string, Use[]>(), twice: Array<[Use, Use]> = [];
  for (const s of shots) for (const u of usesOf(s)) {
    const had = seen.get(u.video) ?? [], was = had.find((x) => Math.min(x.to, u.to) - Math.max(x.from, u.from) > AGAIN_S);
    if (was) twice.push([was, u]);
    seen.set(u.video, [...had, u]);
  }
  if (twice.length) add("again", `${n(twice.length, "clip uses", "clips use")} a moment of a clip that is in the video already. Use another part of it.`, twice.map(([was, u]) => ({ ...item(u.s, was.s === u.s ? "the same as another clip under this line" : `the same as scene ${was.s.sceneN}, shot ${was.s.shot}`), ...(was.s === u.s ? {} : { was: refOf(was.s) }) })));

  /* What somebody is quoted as saying, and isn't heard to say: the clip was given a length, or a start, that leaves some of it out (decision 256). */
  const lost = shots.filter((s) => s.clip?.sound && s.clip.lost);
  if (lost.length) add("short", `${n(lost.length, "quote is", "quotes are")} cut short: the clip doesn’t play all the words written for it. Give it longer, or take those words out of the script.`, lost.map((s) => item(s, `“${short(s.clip!.lost!)}” isn’t heard`)));

  /* They stop talking for a while in the middle of it (src/film-gaps.ts, decision 257). Offered: a pause can be the best of it. */
  const quiets = shots.filter((s) => s.clip?.sound && s.clip.gap);
  if (quiets.length) add("gap", `${n(quiets.length, "clip has", "clips have")} a long quiet in the middle of what they say. It can come out with every word still there.`, quiets.map((s) => item(s, `${s.clip!.gap} seconds of it`)));

  /*
   * THE SAME SHOT COMING BACK (decision 255): not the same seconds, which is
   * the check above, but the same minutes of the same video, which look the
   * same to anybody. One blurred shot came back three times in twenty seconds
   * and nothing said so. Somebody heard in it is a conversation going on, and
   * clips shown together are seen together, so neither counts toward it.
   */
  const silent = shots.flatMap((s) => (theirs(s) || s.montage?.together ? [] : usesOf(s))), told = new Set<Use>(), again: PictureItem[] = [];
  for (const u of silent) {
    if (told.has(u)) continue;
    const run = [u];
    for (const x of silent) if (x !== u && x.video === u.video && !told.has(x) && x.s.startS >= u.s.startS && x.s.startS + x.s.dur - u.s.startS <= BACK_S && Math.abs(x.from - u.from) <= BACK_NEAR_S) run.push(x);
    const on = [...new Set(run.map((x) => x.s))];
    if (on.length < BACK_TIMES) continue;
    run.forEach((x) => told.add(x));
    again.push({ ...item(on[1]!, `the same shot is on ${on.length} times in ${Math.round(on.at(-1)!.startS + on.at(-1)!.dur - on[0]!.startS)} seconds`), was: refOf(on[0]!) });
  }
  if (again.length) add("back", `${again.length === 1 ? "One shot keeps" : `${again.length} shots keep`} coming back. Use another video, or a part of this one that looks different.`, again);

  /*
   * TASTE (decision 124): the same move too often is what makes an edit look
   * automatic, and nobody inside a film counts. The distances are where three
   * reports the owner brought put them; nobody has measured them, so each is
   * said with the shots and the fix, and none stops an export.
   */
  const at = (s: PlayShot, note: string, t = s.startS): Eff => ({ s, t, note });
  const jumpsIn = shots.flatMap((s) => (s.clip?.view?.closer ?? s.montage?.cuts.flatMap((c) => c.view?.closer ?? []) ?? []).filter((u) => !(s.clip?.again && u === 0)).map((u) => at(s, "jumps in", s.startS + u * s.dur)));
  const cutIns = shots.filter((s) => s.clip?.cutin).map((s) => at(s, "a line cut in")), backs = shots.filter((s) => s.clip?.again).map((s) => at(s, "run back")), holds = shots.filter((s) => s.clip?.linger).map((s) => at(s, "a hold", s.startS + s.dur - 1));
  const stops = shots.filter((s, k) => drains(s) && !drains(shots[k - 1])).map((s) => at(s, "a freeze")), stutters = shots.filter((s) => s.stutter).map((s) => at(s, "a stutter")), behinds = shots.filter((s) => s.cutout && s.notes?.some((x) => x.behind)).map((s) => at(s, "words behind them")), picks = shots.filter((s) => s.cutout?.them).map((s) => at(s, s.cutout!.them!.as === "lift" ? "somebody lifted out" : "a line round somebody", s.startS + s.cutout!.them!.at)), lit = shots.filter((s) => s.cutout?.colour).map((s) => at(s, "one person in colour"));
  const across = shots.filter((s, k) => k > 0 && s.cross && !s.crossWhy).map((s) => at(s, s.cross === "whip" ? "a whip pan" : s.cross === "frame" ? "into a frame" : "in through an eye"));
  const points = shots.flatMap((s) => (s.marks ?? []).filter((m) => m.shape !== "sweep" || m.at === 0).map((m) => at(s, m.shape === "sweep" ? "a light sweep" : m.shape === "circle" ? "a ring" : m.shape === "label" ? "a name" : "an arrow", s.startS + m.at)));
  const brief = shots.flatMap((s) => [...(s.notes ?? []), ...(s.marks ?? []).flatMap((m) => (m.lines.length ? [{ text: m.lines.join(" "), at: m.at + 0.3, till: m.till }] : []))].filter((x) => x.till - x.at < readFor(x.text) - 0.05).map((x) => item(s, `“${short(x.text)}” for ${(x.till - x.at).toFixed(1)} seconds`)));
  if (brief.length) add("brief", `${n(brief.length, "set of words goes", "sets of words go")} before anybody can read ${brief.length === 1 ? "it" : "them"}. Bring them up on an earlier word, use fewer, or hold on the shot.`, brief);
  const near = (all: Eff[], s: number): Eff[] => all.filter((x, k) => k > 0 && x.t - all[k - 1].t < s);
  const jumpy = near(jumpsIn, CLOSER_APART_S);
  if (jumpy.length) add("closer", `The picture jumps in ${jumpsIn.length} times, some of them less than ${CLOSER_APART_S} seconds apart. Keep the one on the word that matters most and take the others out.`, jumpy.map((x) => item(x.s, "soon after the last one")));
  const lines = near(cutIns, CUTIN_APART_S);
  if (lines.length) add("cutins", `${n(lines.length, "line from something else comes", "lines from something else come")} less than ${CUTIN_APART_S / 60} minutes after the one before. A joke works once: keep the better of the two.`, lines.map((x) => item(x.s, "soon after the last one")));
  for (const [name, all] of [["runs somebody back", backs], ["holds on somebody", holds], ["stutters", stutters], ["puts words behind somebody", behinds], ["leaves one person in colour", lit], ["picks somebody out", picks], ["whips from one shot to the next", across.filter((x) => x.s.cross === "whip")], ["goes in through somebody’s eye", across.filter((x) => x.s.cross === "eye")]] as const) if (all.length > WORN) add("worn", `The video ${name} ${all.length} times. Twice is about as often as it works: keep the ones that earn it.`, all.slice(WORN).map((x) => item(x.s, x.note)));
  /* A freeze carries a line of the narrator's, so a film can have more of them than of the rest: one for every minute and a half. */
  const stopsMost = Math.max(STOPS_LEAST, Math.ceil(shots.reduce((k, s) => Math.max(k, s.startS + s.dur), 0) / STOP_EVERY_S));
  if (stops.length > stopsMost) {
    const by = new Map<string, Eff[]>();
    for (const x of stops) by.set(x.s.section, [...(by.get(x.s.section) ?? []), x]);
    const most = [...by.values()].reduce((a, b) => (b.length > a.length ? b : a));
    add("worn", `The video stops somebody ${stops.length} times${most.length > 1 ? `, ${most.length} of them in “${most[0].s.sceneTitle}”` : ""}. After about ${stopsMost} in a video this long it stops meaning anything: keep the ones that earn it, and show something else under the other lines.`, [...most.slice(1), ...stops.filter((x) => !most.includes(x))].map((x) => item(x.s, x.note)));
  }
  /* One video after another of itself: the same room and the same shirt for a minute, however many cuts there are in it. */
  if (new Set(shots.map(videoOf).filter(Boolean)).size >= SAME_LEAST) {
    const long = runs(shots, (s) => s.look !== "credits" && !s.title, (a, b) => videoOf(a) !== null && videoOf(a) === videoOf(b), true).map((r) => ({ r, s: r.reduce((k, x) => k + x.dur, 0) })).filter((x) => x.r.length > 1 && x.s > SAME_S);
    if (long.length) add("same", `${long.length === 1 ? "In one place" : `In ${long.length} places`} the picture stays on one clip for more than ${SAME_S} seconds. Cut to something from somewhere else part of the way through.`, long.map((x) => item(x.r[0]!, `${Math.round(x.s)} seconds from here`)));
  }
  const every = [...jumpsIn, ...cutIns, ...backs, ...holds, ...stops, ...stutters, ...points, ...picks, ...across].sort((a, b) => a.t - b.t), gaps = every.slice(1).map((x, k) => x.t - every[k].t);
  for (let k = 0; k + EVEN <= gaps.length; k++) {
    const some = gaps.slice(k, k + EVEN), mean = some.reduce((a, b) => a + b, 0) / EVEN;
    if (mean > 60 || mean < 1 || some.some((g) => Math.abs(g - mean) > mean * 0.12)) continue;
    add("beat", `From here ${EVEN + 1} effects come one every ${Math.round(mean)} seconds or so. That evenness is what a viewer reads as automatic: take one out, or move it to where the words ask for it.`, every.slice(k, k + EVEN + 1).map((x) => item(x.s, x.note)));
    break;
  }
  const crowd = every.find((x, k) => every[k + BUSY - 1] && every[k + BUSY - 1].t - x.t < BUSY_S);
  if (crowd) { const from = every.indexOf(crowd); add("busy", `${BUSY} effects come inside ${BUSY_S} seconds. Each one takes away from the next: keep the best of them.`, every.slice(from, from + BUSY).map((x) => item(x.s, x.note))); }

  /*
   * A FILM MADE ONLY OF CLIPS (decision 185). Nobody narrates it, so what says
   * where you are is the date, and that is what goes wrong.
   */
  if (ofClips(shots)) {
    const dated = shots.flatMap((s) => { const up = s.look === "clip" && s.find ? abouts?.get(videoKey(s.find.url))?.up ?? null : null; return up && dayOf(up) ? [{ s, up, video: videoKey(s.find!.url) }] : []; }).filter((x, k, all) => x.video !== all[k - 1]?.video);
    const steps = dated.slice(1).map((x, k) => ({ x, was: dated[k], back: x.up < dated[k].up })), back = steps.filter((x) => x.back);
    /* In order nearly everywhere is a film told in order. One that goes back and forth means to. */
    if (dated.length >= ORDER_LEAST && back.length && back.length <= steps.length * 0.2) add("order", `The video goes by date, and ${n(back.length, "clip is", "clips are")} earlier than the one before. Move ${back.length === 1 ? "it" : "them"}, or say on the screen that it goes back.`, back.map(({ x, was }) => item(x.s, `${dayOf(x.up)}, after ${dayOf(was.up)}`)));
    const clips = shots.filter((s) => s.look === "clip" && !s.montage), says = (s: PlayShot) => /\b(?:19|20)\d\d\b/.test([s.over, s.credit, ...(s.notes ?? []).map((x) => x.text)].filter(Boolean).join(" ").replace(/<[^>]*>/g, " ")), none = clips.filter((s) => !says(s));
    if (clips.length >= ORDER_LEAST && none.length && none.length <= clips.length * 0.4) add("undated", `${n(none.length, "clip has", "clips have")} no year on the screen, and the rest do. Put it in the corner: corner 2013.`, none.map((s) => { const up = s.find ? dayOf(abouts?.get(videoKey(s.find.url))?.up) : null; return item(s, up ? `put up ${up}` : "no date"); }));
  }

  return out;
}
/** The fewest clips before an order can be seen in them. */
export const ORDER_LEAST = 6;
/** Nobody narrates it: somebody is heard, and there isn't a line of the person's own. */
export const ofClips = (shots: ReadonlyArray<PlayShot>): boolean => shots.some((s) => s.sound.mode === "sync") && !shots.some((s) => s.sound.mode === "vo" && Boolean(s.sound.text?.trim()));

/** An effect, and when in the film it lands. */
interface Eff { s: PlayShot; t: number; note: string }
const drains = (s: PlayShot | undefined): boolean => Boolean(s?.clip?.view?.drain || s?.montage?.cuts[0]?.view?.drain);
/** How far apart a move is before it is one too many: seconds between jumps in, and between lines cut in; how many times a hold or a run back works; how many even gaps are a timer; and how many effects in how long is a crowd. */
export const CLOSER_APART_S = 30, CUTIN_APART_S = 120, WORN = 2, EVEN = 3, BUSY = 4, BUSY_S = 20;
/** How many times somebody can be stopped, at the least and for how much film; and how long one video can be on, in a film that has a few. */
export const STOPS_LEAST = 4, STOP_EVERY_S = 90, SAME_S = 60, SAME_LEAST = 3;
const videoOf = (s: PlayShot): string | null => (s.look === "clip" && s.find ? s.find.url : null);
