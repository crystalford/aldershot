/**
 * RECORDING A LINE OVER THE FILM — the parts with no page in them (decision
 * 103): what the player is lent while a line is read, the film with a take in
 * it before anything is saved, and where a voice starts and stops.
 *
 * Each is sent to the page as its own source, as `shotAt` is, so what a
 * person hears before they keep a take is timed the way the film will be.
 * They close over nothing, which is why the numbers are handed in.
 */
import type { PlayShot } from "./film-player.ts";
import { BREATH } from "./film-pace.ts";
import { HANDOFF } from "./film-joins.ts";
import { TAKE_EDGE } from "./film-takes.ts";

/** A take on its way into the film: its file, and where the voice is in it, in seconds. */
export interface RoughTake { src: string; from: number; to: number; /** Read to camera: the picture's file and how it sits. */ film?: { src: string; layout: "full" | "corner" | "side" } }

export const TAKE_ROOM = {
  /** After the last word: before another line, before somebody else, at a section's end (src/film-pace.ts, breathAfter). */
  line: BREATH.line, before: BREATH.line + BREATH.before, end: BREATH.line + BREATH.section,
  under: HANDOFF.under, stay: HANDOFF.s, share: HANDOFF.share, edgeIn: TAKE_EDGE.before, edgeOut: TAKE_EDGE.after,
} as const;

/** The film with shot `k` open for as long as somebody reads: its picture runs, nothing already recorded is heard, and nobody talks over them. */
export function forReading(shots: PlayShot[], k: number, longS: number, cutsOf: (dur: number, n: number, edges?: number[]) => number[]): PlayShot[] {
  const was = shots[k], more = longS - was.dur;
  return shots.map((s, i) => {
    if (i === k) return { ...s, dur: longS, captions: false, kinetic: false, inset: null, sound: { ...s.sound, take: null }, ...(s.montage ? { montage: { ...s.montage, edges: cutsOf(s.dur, s.montage.cuts.length, s.montage.edges) } } : {}) };
    const { tail: _t, under: _u, ...before } = s;
    if (i === k - 1) return before;
    return i > k ? { ...s, startS: s.startS + more } : s;
  });
}

/**
 * THE MICROPHONE, AND NOTHING DONE TO IT. Asked for a microphone and told
 * nothing else, a browser gives the one it would use for a call: echoes taken
 * off, noise taken off, the level ridden. That is made for a voice going down
 * a phone line, and on a good microphone it is heard as a thin digital edge
 * (the owner, 1 Jan 2027: "a tinny digital kind of weirdness"). Whatever is
 * to be done to a voice is done afterwards, to a copy (src/film-studio.ts).
 */
export const PLAIN_MIC = { echoCancellation: false, noiseSuppression: false, autoGainControl: false } as const;

/** The film with shot `k` saying something else: not recorded, and about as long as the new words take. */
export function withWords(shots: PlayShot[], k: number, text: string, wordsPerS: number): PlayShot[] {
  const was = shots[k], dur = Math.round((Math.max(0.6, text.trim().split(/\s+/).length / wordsPerS) + (was.breath || 0)) * 100) / 100, more = dur - was.dur;
  const { from: _f, to: _t, ...sound } = was.sound;
  return shots.map((s, i) => (i === k ? { ...s, dur, inset: null, sound: { ...sound, text, says: "Voiceover, not recorded yet", take: null } } : i > k ? { ...s, startS: s.startS + more } : s));
}

/** The film with a take of shot `k` in it: the shot as long as the read and its breath, its cuts moved with it, and everything after it moved along. */
export function withRough(shots: PlayShot[], k: number, t: RoughTake, room: typeof TAKE_ROOM, cutsOf: (dur: number, n: number, edges?: number[]) => number[]): PlayShot[] {
  const was = shots[k], next = shots[k + 1], read = t.to - t.from;
  const after = !next || next.section !== was.section ? room.end : next.sound.mode === "sync" ? room.before : room.line;
  const dur = Math.round((read + after) * 100) / 100, more = dur - was.dur, by = read / Math.max(0.1, was.dur - (was.breath || 0));
  /* How long whoever is on screen stays into it follows how long its first picture now is (src/film-joins.ts, handoff). */
  const cuts = was.montage ? cutsOf(was.dur, was.montage.cuts.length, was.montage.edges).map((x) => Math.round(x * by * 100) / 100) : null;
  const held = was.mix && was.mix.hold ? Math.round(Math.min(room.stay, (cuts && cuts.length > 1 ? cuts[1] : dur) * room.share) * 1000) / 1000 : 0;
  const full = t.film && t.film.layout === "full";
  return shots.map((s, i) => {
    if (i === k) {
      const { montage, inset: _was, ...plain } = s;
      return {
        ...plain, dur, breath: after,
        sound: { ...s.sound, says: "Voiceover, recorded", take: t.src, from: t.from, to: t.to },
        inset: t.film && t.film.layout !== "full" ? { src: t.film.src, durS: null, layout: t.film.layout, fromS: t.from } : null,
        ...(full && t.film ? { look: "clip" as const, clip: { src: t.film.src, durS: null, fromS: t.from, sound: false }, image: null } : montage && cuts ? { montage: { ...montage, edges: cuts } } : {}),
        ...(held && s.mix ? { mix: { ...s.mix, dur: held } } : {}),
      };
    }
    /* Whoever stays on screen as the line starts goes on low under it, now that there is a voice to be under. */
    if (i === k - 1 && held && s.clip && s.clip.sound && !s.tail) return { ...s, tail: held, under: room.under };
    return i > k ? { ...s, startS: Math.round((s.startS + more) * 100) / 100 } : s;
  });
}

/**
 * WHERE THE VOICE IS in a recording, from its loudness: `db` is each step's
 * level, `step` seconds long. A voice is what stands well clear of the room
 * for three steps running, so a click or a key press is not one. Nothing
 * before `after` is looked at: that is the clip playing before the line. Null
 * when nobody is heard. `low` and `hot` are said to the person, in words.
 */
export function voiceEnds(db: readonly number[], step: number, after: number): { from: number; to: number; low: boolean } | null {
  const start = Math.max(0, Math.floor(after / step)), mine = db.slice(start).filter((x) => Number.isFinite(x));
  if (mine.length < 5) return null;
  const sorted = mine.slice().sort((a, b) => a - b), at = (q: number) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))];
  const loud = at(0.92), floor = at(0.08);
  if (loud < -58 || loud - floor < 8) return null;
  const over = Math.max(-56, floor + 7, loud - 30);
  const is = (i: number) => db[i] >= over;
  let first = -1, last = -1;
  for (let i = start; i + 2 < db.length; i++) if (is(i) && is(i + 1) && is(i + 2)) { if (first < 0) first = i; last = i + 2; }
  if (first < 0) return null;
  /* A soft start or end ("his", "is") is under the line: two steps either side of it. */
  return { from: Math.max(after, (first - 2) * step), to: Math.min(db.length * step, (last + 3) * step), low: loud < -36 };
}
