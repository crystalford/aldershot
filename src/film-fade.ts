/**
 * TO WHITE, OR TO BLACK (decision 223): the picture brightens away to nothing
 * but white, or sinks to black, on a word, and stays gone until the next shot.
 *
 *   [to white: on "sun"]
 *   [to black: on "gone"]
 *   [to black]
 *
 * The owner, 30 Dec 2026: "brighten to white or sink to black on a word."
 *
 * It is the picture that goes and not what is written over it: a name, a
 * caption and words on the screen stay to be read. The page lays one colour
 * over the picture and the encoder fades to it, both as straight as a ruler
 * between the same two moments, so they are the same at every frame.
 */
export interface Fade { to: "white" | "black"; on?: string }
/** From when, and by when there is nothing left of the picture, in seconds into the shot. */
export interface FadeAt { to: "white" | "black"; from: number; till: number }

/** How long it takes, and the least it is given: quicker is a flash and not a fade. */
export const FADE_S = 1.2, FADE_LEAST_S = 0.5;

/** Read off a rule, or null for anything that isn't one. */
export function fadeOf(v: unknown, letters: number): Fade | null {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  if (Object.keys(o).some((k) => k !== "to" && k !== "on") || (o.to !== "white" && o.to !== "black") || (o.on !== undefined && (typeof o.on !== "string" || !o.on.trim() || o.on.length > letters))) return null;
  return { to: o.to, ...(o.on ? { on: o.on as string } : {}) };
}

/** `at` is when its word is said, or null where it has none: then it is the end of the shot that goes. */
export function fadeAt(f: Fade, dur: number, at: number | null): FadeAt {
  const r = (n: number): number => Math.round(n * 1000) / 1000, from = Math.max(0, Math.min(at ?? dur - FADE_S, dur - FADE_LEAST_S));
  return { to: f.to, from: r(from), till: r(Math.min(dur, from + FADE_S)) };
}

/** How much of the picture is gone, 0 to 1, `t` seconds into the shot. Written into the player as it stands. */
export function goneAt(t: number, f: FadeAt): number {
  return Math.max(0, Math.min(1, (t - f.from) / Math.max(0.01, f.till - f.from)));
}

export const fadeSaid = (f: Fade): string => `[to ${f.to}${f.on ? `: on "${f.on}"` : ""}]`;
export const fadeSays = (f: Fade): string => `the picture ${f.to === "white" ? "brightens to white" : "sinks to black"}${f.on ? ` on “${f.on}”` : " at the end"}`;
