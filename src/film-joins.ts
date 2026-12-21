/**
 * THE JOINS — what happens across a cut (the upgrade list's twelfth swing).
 *
 * Every shot was chosen on its own, and nothing designed the cut between
 * two of them: each shot looked right and the film had no flow. An editor
 * carries sound and motion across a cut. These are the ones the film can
 * carry by rule, worked out from the shots alone, the same every time
 * (invariant 1), and switched off together with the film-wide rule "joins"
 * (src/film-wide.ts):
 *
 *   a J-cut   a clip's own sound comes in before its picture, rising under
 *             the end of the shot before, so its first words are already
 *             in the air when it cuts in. The labs' Exhibit (docs/labs/
 *             Essay to video.dc.html): "its audio leads the cut by 1.5 s".
 *             It needs the clip's sound from before where it comes in, so
 *             a clip that comes in at its very start has none;
 *   an L-cut  a clip's own sound runs on past its picture, falling away
 *             under the next shot — briefly under a voice, longer under
 *             a picture with nothing said over it;
 *   motion    a still with no camera of its own drifts the way the shot
 *             before it was drifting, so the eye keeps moving the same way
 *             across the cut (done where the shot's camera is worked out,
 *             src/film-player.ts).
 *
 * Every join is said on the shot's own page, in a sentence (`joinSays`):
 * reasons, not scores (invariant 3). The player and the render carry the
 * same sound from the same file at the same moments (`soundCarries`).
 */

import type { PlayShot } from "./film-player.ts";

/** How far a clip's own sound leads its picture: the labs' Exhibit. */
export const LEAD_S = 1.5;
/** How long a clip's own sound runs on under a shot with nothing said over it. */
export const TAIL_S = 0.8;
/** And under a voice: long enough to be heard going, short enough to be gone before the first words land. */
export const TAIL_UNDER_VOICE_S = 0.4;
/** Less than this is not a join anyone hears; the cut is left clean. */
export const CARRY_LEAST_S = 0.25;
/** No join takes more than this share of the shot it crosses into. */
export const CARRY_SHARE = 0.5;

const round = (s: number) => Math.round(s * 1000) / 1000;

/** A shot heard in its clip's own sound, from a file here. */
const ownSound = (s: PlayShot | undefined): s is PlayShot & { clip: NonNullable<PlayShot["clip"]> } => Boolean(s && s.look === "clip" && s.clip && s.clip.sound);
const voiced = (s: PlayShot) => Boolean(s.sound.take) || s.sound.mode === "vo" || s.sound.mode === "sync";

/**
 * The shots with their sound joins: `lead` on a shot whose own sound comes
 * in before it, `tail` on one whose own sound runs on after it. A cut
 * between two clips that both have their own sound is left clean: two
 * voices over each other is not a join. Nothing crosses into the credits.
 */
export function withJoins(shots: PlayShot[]): PlayShot[] {
  return shots.map((s, k) => {
    if (!ownSound(s)) return s;
    const before = shots[k - 1];
    const after = shots[k + 1];
    const out: PlayShot = { ...s };
    if (before && before.look !== "credits" && !ownSound(before)) {
      const lead = round(Math.min(LEAD_S, s.clip.fromS, before.dur * CARRY_SHARE));
      if (lead >= CARRY_LEAST_S) out.lead = lead;
    }
    if (after && after.look !== "credits" && !ownSound(after)) {
      /* What the file has after the shot; a file of unknown length has none to give. */
      const left = (s.clip.durS ?? 0) - (s.clip.fromS + s.dur);
      const tail = round(Math.min(voiced(after) ? TAIL_UNDER_VOICE_S : TAIL_S, left, after.dur * CARRY_SHARE));
      if (tail >= CARRY_LEAST_S) out.tail = tail;
    }
    return out;
  });
}

/**
 * A stretch of a clip's own sound heard outside its shot: from `from`
 * seconds into the file, laid at `at` in the film for `dur`, rising from
 * nothing to full (a lead) or falling from full to nothing (a tail), so it
 * meets the shot's own sound at the cut at the level the shot has.
 */
export interface SoundCarry {
  /** Which shot's clip, by its place in the film. */
  shot: number;
  src: string;
  from: number;
  at: number;
  dur: number;
  fade: "in" | "out";
}

export function soundCarries(shots: PlayShot[]): SoundCarry[] {
  const out: SoundCarry[] = [];
  shots.forEach((s, k) => {
    if (!s.clip) return;
    if (s.lead) out.push({ shot: k, src: s.clip.src, from: round(s.clip.fromS - s.lead), at: round(s.startS - s.lead), dur: s.lead, fade: "in" });
    if (s.tail) out.push({ shot: k, src: s.clip.src, from: round(s.clip.fromS + s.dur), at: round(s.startS + s.dur), dur: s.tail, fade: "out" });
  });
  return out;
}

const secs = (s: number) => `${Number(s.toFixed(1))} second${Number(s.toFixed(1)) === 1 ? "" : "s"}`;
const way = { left: "left", right: "right" } as const;

/** What crosses this shot's cuts, a sentence each, for its page. Nothing, when its cuts are clean. */
export function joinSays(s: PlayShot): string[] {
  const out: string[] = [];
  if (s.lead) out.push(`Its own sound comes in ${secs(s.lead)} early, under the shot before.`);
  if (s.tail) out.push(`Its own sound runs on ${secs(s.tail)} into the next shot as it fades.`);
  if (s.carried) out.push(`It drifts ${way[s.carried]}, the way the shot before it was moving.`);
  return out;
}
