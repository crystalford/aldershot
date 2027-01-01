/**
 * INTO FOCUS, AND OUT OF IT (decision 231): the whole picture starts soft and
 * comes sharp, or goes soft, as a lens being turned.
 *
 *   [into focus]                 from the start of the shot
 *   [into focus: on "grass"]     soft until that word, and sharp on it
 *   [out of focus: on "gone"]    sharp until that word
 *   [out of focus]               the end of the shot
 *
 * The owner's list, 30 Dec 2026: "focus pull on video". A still has had one
 * that goes from one thing in it to another (src/depth-move.ts), which needs
 * to know how far away everything is. On a clip that would have to be known
 * again for every frame, so this is the other half of what a lens does: all of
 * it at once. He likes soft light and gauzy blur, and it costs nothing.
 *
 * What is written over the picture stays sharp. The page and the encoder are
 * given the same softness at every frame.
 */
export interface Soft { way: "in" | "out"; on?: string }
/** From when it turns, and by when it is done, in seconds into the shot. */
export interface SoftAt { way: "in" | "out"; from: number; till: number }

export const SOFT_S = 1.1, SOFT_LEAST_S = 0.4;
/** How soft, as a share of the picture's width. */
export const SOFT_WIDE = 0.016;

/** Read off a rule, or null for anything that isn't one. */
export function softOf(v: unknown, letters: number): Soft | null {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  if (Object.keys(o).some((k) => k !== "way" && k !== "on") || (o.way !== "in" && o.way !== "out") || (o.on !== undefined && (typeof o.on !== "string" || !o.on.trim() || o.on.length > letters))) return null;
  return { way: o.way, ...(o.on ? { on: o.on as string } : {}) };
}
/** `at` is when its word is said, or null where it has none. Coming in, it is sharp as the word starts; going out, it starts to go there. */
export function softAt(s: Soft, dur: number, at: number | null): SoftAt {
  const r = (n: number): number => Math.round(n * 1000) / 1000;
  if (s.way === "in") { const till = Math.min(dur, Math.max(SOFT_LEAST_S, at ?? 0.25 + SOFT_S)); return { way: "in", from: r(Math.max(0, till - SOFT_S)), till: r(till) }; }
  const from = Math.max(0, Math.min(at ?? dur - SOFT_S, dur - SOFT_LEAST_S));
  return { way: "out", from: r(from), till: r(Math.min(dur, from + SOFT_S)) };
}
/** How soft it is, 0 to 1, `t` seconds into the shot: it starts and stops gently, as a hand does. Written into the player as it stands, and the encoder's (container/soft.mjs) is the same sum. */
export function softnessAt(t: number, s: SoftAt): number {
  const x = Math.max(0, Math.min(1, (t - s.from) / Math.max(0.01, s.till - s.from))), e = x * x * (3 - 2 * x);
  return s.way === "in" ? 1 - e : e;
}
export const softSaid = (s: Soft): string => `[${s.way === "in" ? "into" : "out of"} focus${s.on ? `: on "${s.on}"` : ""}]`;
export const softSays = (s: Soft): string => `the picture ${s.way === "in" ? "comes into" : "goes out of"} focus${s.on ? ` on “${s.on}”` : s.way === "in" ? " as it starts" : " at the end"}`;
