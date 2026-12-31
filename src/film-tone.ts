/**
 * COLOUR ARRIVES (decision 204): a shot in black and white, and colour coming
 * into it, on a word or slowly through the shot.
 *
 *   [black and white]
 *   [colour arrives]
 *   [colour arrives: on "green"]
 *
 * It is the whole picture and nothing laid over it: a ring, a name or words
 * on the screen stay as they are. The page's player and the encoder both ask
 * `colourAt` for how much colour there is, so the word it comes on is the
 * same one in both.
 */
export interface Tone { as: "grey" | "arrives"; on?: string }
/** When the colour starts to come and when all of it is there, in seconds into the shot. Neither, and it stays grey. */
export interface ToneAt { from?: number; till?: number }

/** How long it takes to come in when it comes on a word. */
export const FLOOD_S = 1.5;

/** Read off a rule, or null for anything that isn't one. */
export function toneOf(v: unknown, letters: number): Tone | null {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  if (Object.keys(o).some((k) => k !== "as" && k !== "on") || (o.as !== "grey" && o.as !== "arrives")) return null;
  if (o.on !== undefined && (o.as === "grey" || typeof o.on !== "string" || !o.on.trim() || o.on.length > letters)) return null;
  return { as: o.as, ...(o.on ? { on: o.on as string } : {}) };
}

/** `at` is when its word is said, or null where it has none: then the colour comes slowly, through the middle of the shot. */
export function toneAt(t: Tone, dur: number, at: number | null): ToneAt {
  if (t.as === "grey") return {};
  const r = (n: number): number => Math.round(n * 1000) / 1000;
  if (at === null) return { from: r(dur * 0.15), till: r(dur * 0.85) };
  const from = Math.max(0, Math.min(at, dur - 0.3));
  return { from: r(from), till: r(Math.min(dur, from + FLOOD_S)) };
}

/** How much of its colour the picture has, 0 to 1, `t` seconds into the shot. Written into the player as it stands. */
export function colourAt(t: number, tone: ToneAt): number {
  if (tone.from === undefined || tone.till === undefined) return 0;
  const d = Math.max(0, Math.min(1, (t - tone.from) / Math.max(0.01, tone.till - tone.from)));
  return d * d * (3 - 2 * d);
}

export const toneSaid = (t: Tone): string => (t.as === "grey" ? "[black and white]" : `[colour arrives${t.on ? `: on "${t.on}"` : ""}]`);
export const toneSays = (t: Tone): string => (t.as === "grey" ? "it is in black and white" : `it starts in black and white and the colour comes in${t.on ? ` on “${t.on}”` : " slowly"}`);
