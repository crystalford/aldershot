/**
 * STUTTER (decision 139): a clip catches as it starts. Its first quarter
 * second plays three times, and then it goes on from there.
 *
 * It is the picture and not the sound, so it is for a clip nobody is heard
 * in: over somebody's words it would put them out of step with their mouth.
 *
 * Counted in frames, since it is an edit made of them: the page keeps those
 * seven as they go by and shows them again while the clip waits, and the
 * encoder loops the same seven.
 */
export const STUTTER_FRAMES = 7, STUTTER_PLAYS = 3;
export const STUTTER_S = STUTTER_FRAMES / 30;
/** The least a shot has to last for it to catch and still be seen. */
export const STUTTER_NEEDS_S = STUTTER_S * STUTTER_PLAYS + 0.8;

/** How far into its clip a shot is, `t` seconds after it starts, and which frame of the catch it is on again, or -1. Written into the player as it stands. */
export function stutterAt(t: number, frames: number, plays: number): { far: number; again: number } {
  const s = frames / 30;
  if (t < s) return { far: t, again: -1 };
  if (t < s * plays) return { far: s, again: Math.min(frames - 1, Math.floor((t % s) * 30 + 1e-6)) };
  return { far: t - s * (plays - 1), again: -1 };
}
