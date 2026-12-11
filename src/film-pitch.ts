/**
 * WAYS TO TELL IT — the canvas's pitches for a scene (design/canvas
 * Studio.dc.html, `pitchesFor`), for the ways of telling that are built.
 *
 * The canvas works its pitches out from the scene's own rows, with no model:
 * a shot whose picture is a page gets "Read it on screen", a line of yours
 * gets "Words that move", and so on, each with a sentence saying why and a
 * `fit` that orders them. This is that function, for three ways:
 *
 *   Words that move    a line of yours, big, over the picture (device "kinetic")
 *   Read it on screen  a page you brought, its passage lit (camera "read")
 *   Archive reveal     a photo you brought, tight on a detail and pulled
 *                      back to the whole (camera "reveal")
 *
 * Its others — a montage, cut to music, countdown, glitch, beeps — each cut
 * between several pictures, and a shot here holds one; they are not pitched
 * until a shot can hold a sequence (doc 22, row 5).
 *
 * WHAT IT WILL NOT PITCH. A way that can't be applied now. The canvas
 * pitches "Read it on screen" for a shot that is still a sketch of a letter;
 * here reading needs the letter, so it is pitched once a photo of it is on
 * the shot. Otherwise the press would do nothing.
 *
 * Taking a pitch writes the same shot rule the shot's own page writes
 * (src/film-store.ts, `editShot`), so it is a rule like any other: on the
 * Rules lens, switched off there, and undone here with "As planned".
 */

import type { ComputedBlock, ComputedSection } from "./film-plan.ts";

export const WAYS = ["kinetic", "read", "reveal"] as const;
export type Way = (typeof WAYS)[number];
export const isWay = (v: unknown): v is Way => (WAYS as readonly unknown[]).includes(v);

export const WAY_NAME: Record<Way, string> = { kinetic: "Words that move", read: "Read it on screen", reveal: "Archive reveal" };

export interface Pitch {
  way: Way;
  name: string;
  /** Why this scene, in the canvas's sentence for the way. */
  why: string;
  /** The shot it is about, from 0. */
  i: number;
  /** The canvas's fit: higher is offered first. */
  fit: number;
  /** The shot is already told this way. */
  on: boolean;
}

/** What a shot's picture is, for the camera's purposes: a photo the person brought, or not one. */
export type Still = (i: number) => boolean;

/** The canvas's test for a picture that is something to read. */
export const TO_READ = /letter|paper|page|book|intertitle|transcript|report/i;
/** The canvas's line between a line worth moving and a long one: 22 words. */
export const KINETIC_SHORT = 22;

/** A picture's name without what follows its dash, as the canvas shortens it. */
export const picName = (what: string): string => what.split(" — ")[0].trim();

const isOn = (b: ComputedBlock, way: Way): boolean => (way === "kinetic" ? b.device === "kinetic" : (b.camera?.move ?? "in") === way);

/**
 * The scene's pitches, best fit first. `photo(i)` says whether shot `i` has
 * a photo of the person's own on it: the two camera ways need one.
 */
export function pitchesFor(s: ComputedSection, photo: Still): Pitch[] {
  const out: Pitch[] = [];
  const rows = s.blocks;
  const add = (way: Way, i: number, fit: number, why: string) => out.push({ way, name: WAY_NAME[way], why, i, fit, on: isOn(rows[i], way) });

  const di = rows.findIndex((b, i) => photo(i) && TO_READ.test(b.picture.what));
  if (di >= 0) add("read", di, 4, `Show “${picName(rows[di].picture.what)}” itself and light the words as they’re said, so the viewer reads the source, not a summary of it.`);

  /* The canvas prefers a line that isn't over you on camera: your face is already the picture there. */
  const vo = (b: ComputedBlock) => b.sound.mode === "vo" && b.sound.text.trim() !== "";
  const first = rows.findIndex((b) => vo(b) && b.picture.kind !== "you");
  const vi = first >= 0 ? first : rows.findIndex(vo);
  if (vi >= 0) {
    const words = rows[vi].sound.text.trim().split(/\s+/).length;
    add("kinetic", vi, words <= KINETIC_SHORT ? 3 : 2, `Say shot ${vi + 1} in big moving type over a slow push on the picture, three words at a time — the promo style. It lands a line you want remembered.`);
  }

  /* A photo that isn't the one being read: reading and pulling back are both the camera's, and a shot has one camera. */
  const ri = rows.findIndex((_, i) => photo(i) && i !== di);
  const ai = ri >= 0 ? ri : di;
  if (ai >= 0 && !(ai === di && isOn(rows[ai], "read"))) add("reveal", ai, ai === di ? 2 : 3, `Start on “${picName(rows[ai].picture.what)}” so tight it’s a detail, and pull back until the whole thing is seen.`);

  /* Stable: equal fits keep the order above. */
  return out.map((p, k) => ({ p, k })).sort((a, b) => b.p.fit - a.p.fit || a.k - b.k).map((x) => x.p);
}

/** What taking a way, or going back to the plan, asks of the shot's own save (`editShot`'s fields). */
export function tellEdit(way: Way, on: boolean, focus?: { x: number; y: number }): { device?: "kinetic" | "held"; move?: "read" | "reveal" | "in"; still?: true; focus?: { x: number; y: number } } {
  if (way === "kinetic") return { device: on ? "kinetic" : "held" };
  /* The point it is aimed at is the shot's own, when it has one; the middle until the picture is clicked. */
  return on ? { move: way, still: true, ...(focus ? { focus } : {}) } : { move: "in", still: true };
}

export const TELL_IT = "Tell it this way";
export const AS_PLANNED = "As planned";
/** After a camera way is taken: where to say what it is aimed at. */
export const AIM_SAYS: Record<Exclude<Way, "kinetic">, string> = {
  read: "Click the passage on the shot’s page to light it.",
  reveal: "Click the detail it starts on, on the shot’s page.",
};
