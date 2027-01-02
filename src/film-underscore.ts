/**
 * THE FILM'S OWN MUSIC (decision 100): what is heard under a section cut from
 * clips and lines, written from its shots, as a scene's is written from its
 * picture (src/scene-score.ts, whose instrument plays both).
 *
 * The owner, 26 Dec 2026: "maybe even sound effects music swell … if there is
 * some silence then it should sort of fade in and out". Until this only a
 * section told as one drawn scene had music, and a film of real clips went
 * from somebody's voice to nothing at all.
 *
 * WHAT IT DOES, and each is for something in the film (invariant 4):
 *   - it is there from a section's first moment to its last, low, dark and
 *     without a tune, so a pause is a pause and not a hole;
 *   - it comes up as a clip's last words end, into a title, and is at its
 *     fullest under the title alone;
 *   - it drops under your voice, and stops while somebody in the film is
 *     talking, whose own room is what is heard. A shot planned as silence is
 *     silent;
 *   - a chord turns where a line starts, seven seconds or more apart.
 *
 * AND THREE SOUNDS that belong to the cuts and not the music ("touches",
 * switched off on their own): a low hit as a title lands, air rising into it,
 * and air into each new section. They are heard under a track of the person's
 * own as well, which takes the music's place and not theirs.
 *
 * Made here from sine waves and noise: nothing to license and nothing to pay.
 */
import { hasLayers } from "./film-layers.ts";
import type { PlayShot } from "./film-player.ts";
import { filmScores, type Score, type ScoreEvent } from "./scene-score.ts";

/** How loud: alone under a title or a quiet shot, under a line not recorded yet, and under one that is. */
export const UNDER_FULL = 1.7, UNDER_LINE = 0.8, UNDER_VOICE = 0.42;
/** How long before somebody's clip is over the music starts to come back. */
export const COMING_BACK_S = 1.1;
/** The least time a chord is held. */
const HOLD_S = 8;
/** Samples a second it is made at: there is nothing in it above six thousand, and a section can be five minutes. */
export const UNDER_RATE = 24000;
/** The longest stretch made in one go. */
export const UNDER_MOST_S = 420;

/* The scene's five notes (D, F, G, A, C) an octave down: a bass, and four above it that hardly move. */
const HOME = [38, 45, 50, 53, 57];
const TURNS = [[34, 41, 50, 53, 57], [31, 43, 50, 55, 57], [36, 43, 48, 55, 57], [34, 41, 48, 53, 57], [29, 41, 48, 53, 57], [31, 38, 50, 53, 55]];

/**
 * HOLD MUSIC (decision 109), asked for in the script. It goes on under
 * somebody talking, low, where the film's own music stops for them: on hold
 * is what the scene is. How loud under them, under a line of yours, recorded
 * and not, and with nobody talking.
 */
export const HOLD_UNDER_THEM = 0.2, HOLD_VOICE = 0.26, HOLD_LINE = 0.45, HOLD_FULL = 0.8;
/** What "music up" and "music down" do to how loud it would have been, and what it comes up to where it would have been silent. */
const UP = 1.9, DOWN = 0.4, UP_FROM_NONE = 0.55, LOUDEST = 2;

const r2 = (n: number): number => Math.round(n * 100) / 100;
const talking = (s: PlayShot): boolean => Boolean(s.clip?.sound);

/** One section's music, from its shots; `music` off leaves only the sounds that belong to its cuts. Null when there would be nothing in it. */
export function underscoreOf(shots: PlayShot[], o: { music: boolean; touches: boolean; first: boolean; /** How worn the hold music is by here, 0 to 1. */ wear?: number; /** It was already on when this stretch starts. */ holding?: boolean }): Score | null {
  if (!shots.length) return null;
  const t0 = shots[0].startS, end = shots.at(-1)!, dur = r2(end.startS + end.dur - t0);
  const levels: Score["levels"] = [], events: ScoreEvent[] = [], chords: Score["chords"] = [], hold: NonNullable<Score["hold"]> = [];
  let holding = Boolean(o.holding);
  const level = (at: number, l: number): void => { const last = levels.at(-1); if (last && last[1] === l) return; if (last && at <= last[0]) last[1] = l; else levels.push([r2(Math.max(0, at)), l]); };
  if (o.music) {
    const goesOn = (k: number): void => { if (hold.length && hold.at(-1)!.to === dur) hold.at(-1)!.to = r2(shots[k].startS - t0); };
    if (holding) hold.push({ at: 0, to: dur, wear: o.wear ?? 0 });
    else chords.push({ at: 0, notes: HOME, open: 0.18 });
    shots.forEach((s, k) => {
      const at = s.startS - t0, before = shots[k - 1];
      /* On hold from here, or off it. */
      if (s.music === "hold" && !holding) { holding = true; if (chords.length && at > 0) chords.at(-1)!.to = r2(at); else chords.length = 0; hold.push({ at: r2(at), to: dur, wear: o.wear ?? 0 }); }
      else if (s.music === "film" && holding) { holding = false; goesOn(k); chords.push({ at: r2(at), notes: HOME, open: 0.18 }); }
      const plain = holding ? (s.sound.mode === "silence" && !s.title ? 0 : talking(s) ? HOLD_UNDER_THEM : s.sound.take ? HOLD_VOICE : s.sound.mode === "vo" ? HOLD_LINE : HOLD_FULL) : s.sound.mode === "silence" && !s.title ? 0 : talking(s) ? 0 : s.sound.take ? UNDER_VOICE : s.sound.mode === "vo" ? UNDER_LINE : UNDER_FULL;
      const loud = s.music === "none" || s.music === "out" ? 0 : s.music === "up" ? Math.min(LOUDEST, plain ? plain * UP : UP_FROM_NONE) : s.music === "down" ? plain * DOWN : plain;
      /* Back up under the end of what he says, so the cut lands on music and not on nothing. */
      level(before && talking(before) && !before.clip!.cutin && !before.clip!.linger && loud > 0 ? Math.max(before.startS - t0 + before.dur * 0.6, at - COMING_BACK_S) : at, loud);
      if (s.dead !== undefined) { const t = r2(at + s.dead); if (levels.at(-1)![1] > 0) levels.push([t, 0, 1]); }
      if (k && !holding && chords.length && at - chords.at(-1)!.at >= HOLD_S && dur - at > 3 && !talking(s)) chords.push({ at: r2(at - 0.4), notes: TURNS[(chords.length - 1) % TURNS.length], open: 0.18 + 0.2 * (at / dur) });
    });
  } else levels.push([0, 1]);
  if (o.touches) {
    if (!o.first) events.push({ at: 0.35, sound: "turn", dur: 1.4, gain: 0.9, pan: 0, why: "a new section starts" });
    shots.forEach((s, k) => {
      if (!s.title) return;
      const at = r2(s.startS - t0 + (s.mix ? s.mix.dur * 0.6 : 0.15));
      if (k) events.push({ at: r2(Math.max(0, at - 1.5)), sound: "open", dur: 1.1, gain: 1, pan: 0, why: "it rises into the title" });
      events.push({ at, sound: "hit", dur: 3, gain: 1, pan: 0, why: "the title lands" });
    });
  }
  if (!o.music && !events.length) return null;
  events.sort((a, b) => a.at - b.at);
  return { dur, chords, events, levels, ...(hold.length ? { hold } : {}), rate: UNDER_RATE };
}

/**
 * Every section's music and sounds, by section: a scene's from its picture,
 * and every other's from its shots. A person's own track takes the place of
 * the music in all of them.
 */
export function filmSounds(shots: PlayShot[], o: { score: boolean; track: boolean; touches: boolean }): Record<string, { at: number; score: Score }> {
  const music = o.score && !o.track && !hasLayers(shots), out = music ? filmScores(shots) : {};
  const ids = [...new Set(shots.filter((s) => s.section && s.look !== "credits").map((s) => s.section))];
  ids.forEach((id, n) => {
    const mine = shots.filter((s) => s.section === id);
    if (out[id] || mine.some((s) => s.stage || s.scene)) return;
    /* A section longer than one stretch is made in several, each starting where a shot does. */
    let from = 0, on = false;
    for (let k = 1; k <= mine.length; k++) {
      if (k < mine.length && mine[k].startS + mine[k].dur - mine[from].startS <= UNDER_MOST_S) continue;
      const score = underscoreOf(mine.slice(from, k), { music, touches: o.touches, first: n === 0 || from > 0, holding: on, wear: ids.length > 1 ? r2(n / (ids.length - 1)) : 0 });
      for (const s of mine.slice(from, k)) if (s.music === "hold" || s.music === "film") on = s.music === "hold";
      if (score) out[from ? `${id}+${from}` : id] = { at: mine[from].startS, score };
      from = k;
    }
  });
  return out;
}
