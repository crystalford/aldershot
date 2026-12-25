/**
 * WHERE A LIBRARY'S CLIP STARTS (decision 86).
 *
 * A film copied from NASA or the Internet Archive was put on a shot from
 * 0:00, and an old film opens on black, a leader or a title card: the shot
 * showed that. When one has just been put on a shot, the shot's page looks
 * through its opening in the person's own browser, a small grey frame every
 * STEP_S seconds, and starts the shot where the picture first moves.
 *
 * Counted, no model, nothing sent anywhere. A frame is dark, still or
 * moving; the start is the first of RUN frames running that are lit and each
 * different from the one before. One that already moves at its start, never
 * moves, or would run out before the shot does is left at 0:00. Titles laid
 * over a moving picture read as the picture: this can't tell them apart.
 *
 * PURE. `openingAt` closes over nothing: the page runs its own source.
 */
export const STEP_S = 0.5, LOOK_S = 45;
/** One look at the clip: when, how light it is (0 to 255), and how far it is from the look before it. */
export interface Look { t: number; light: number; moved: number }

/** Where the picture starts, in seconds; null while nothing looked at so far moves. */
export function openingAt(looks: ReadonlyArray<Look>, durS: number, shotS: number): number | null {
  const RUN = 3, LIT = 14, MOVES = 2;
  const alive = (l: Look): boolean => l.light >= LIT && l.moved >= MOVES;
  for (let i = 1; i + RUN <= looks.length; i++) {
    if (!looks.slice(i, i + RUN).every(alive)) continue;
    /* It moves from its first look on: it has no opening to pass. */
    if (i === 1 && looks[0]!.light >= LIT) return 0;
    const t = looks[i]!.t;
    return t + shotS <= durS ? t : 0;
  }
  return null;
}
