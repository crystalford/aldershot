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

import { hasWords } from "./film-plan.ts";
import type { ComputedBlock, ComputedSection } from "./film-plan.ts";
import { spanIn, spanSays } from "./film-ramp.ts";
import { MONTAGE_LEAST, MONTAGE_MOST } from "./film-montage.ts";

export const WAYS = ["kinetic", "read", "reveal", "ramp", "montage"] as const;
export type Way = (typeof WAYS)[number];
export const isWay = (v: unknown): v is Way => (WAYS as readonly unknown[]).includes(v);

export const WAY_NAME: Record<Way, string> = { kinetic: "Words that move", read: "Read it on screen", reveal: "Archive reveal", ramp: "Speed ramp", montage: "Montage on a beat" };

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
export type Still = ((i: number) => boolean) & {
  /** How many stills shot `i` has on it, when whoever made this knows (src/film-clips.ts, `photoOn`): a montage needs two. */
  stills?: (i: number) => number;
};

/** The canvas's test for a picture that is something to read. */
export const TO_READ = /letter|paper|page|book|intertitle|transcript|report/i;
/** The canvas's line between a line worth moving and a long one: 22 words. */
export const KINETIC_SHORT = 22;

/** A picture's name without what follows its dash, as the canvas shortens it. */
export const picName = (what: string): string => what.split(" — ")[0].trim();

const isOn = (b: ComputedBlock, way: Way): boolean => (way === "kinetic" ? b.device === "kinetic" : way === "ramp" ? b.device === "ramp" : way === "montage" ? b.device === "montage" : (b.camera?.move ?? "in") === way);

/** The stretch of time a shot's own words name ("five months", "11 minutes 22 seconds"), as they were said: its line first, then what its picture shows. Null when neither names one. */
export const stretchSaid = (b: ComputedBlock): string | null => (spanIn(hasWords(b) ? b.sound.text : "") ?? spanIn(b.picture.what))?.said ?? null;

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
    add("kinetic", vi, words <= KINETIC_SHORT ? 3 : 2, `Say shot ${vi + 1} in big moving type over a slow push on the picture, a whole sentence at a time, each word brighter as it’s said. It lands a line you want remembered.`);
  }

  /* A photo that isn't the one being read: reading and pulling back are both the camera's, and a shot has one camera. */
  const ri = rows.findIndex((_, i) => photo(i) && i !== di);
  const ai = ri >= 0 ? ri : di;
  if (ai >= 0 && !(ai === di && isOn(rows[ai], "read"))) add("reveal", ai, ai === di ? 2 : 3, `Start on “${picName(rows[ai].picture.what)}” so tight it’s a detail, and pull back until the whole thing is seen.`);

  /* A speed ramp, where a shot's own words name a stretch of time and its picture is a still to race the clock over, or a motion graphic the ramp can be. A shot told some other way already is left to it. */
  const ti = rows.findIndex((b, i) => (b.device ?? "ramp") === "ramp" && (((b.picture.kind === "gen" || b.picture.kind === "sketch") && b.shape !== "globe") || photo(i)) && (b.device === "ramp" || stretchSaid(b) !== null));
  if (ti >= 0) {
    const said = rows[ti].ramp ? spanSays(rows[ti].ramp!.span) : stretchSaid(rows[ti])!;
    /* A stretch found by its words is a lighter fit than a way a person wrote for the scene: offered here, and taken film-wide only after two scenes told plainly. */
    add("ramp", ti, 3, `Race a clock through the ${said.replace(/^(a|an|the) /i, "")} in shot ${ti + 1}, then drop to real time as the line lands. The wait becomes something the viewer sits through.`);
  }

  /* A montage, where a shot has more than one still on it: held, it shows only the newest, and the others are there to be cut through. */
  /* Pictures and videos alike: a shot whose newest file is a video has a montage to offer too. */
  const mi = rows.findIndex((b, i) => (b.device ?? "montage") === "montage" && (photo.stills?.(i) ?? 0) >= MONTAGE_LEAST);
  if (mi >= 0) add("montage", mi, 3, `Cut through the ${Math.min(MONTAGE_MOST, photo.stills!(mi))} pictures on shot ${mi + 1} on a beat, each on screen for the same time, instead of holding on the newest.`);

  /* Stable: equal fits keep the order above. */
  return out.map((p, k) => ({ p, k })).sort((a, b) => b.p.fit - a.p.fit || a.k - b.k).map((x) => x.p);
}

/** Whether a shot is told this way now. */
export const toldThisWay = isOn;

/**
 * A WAY FOR THE WHOLE FILM — the canvas's `pitchFilm`, number for number.
 * Scene by scene, the best pitch it is offered, marked down for repeating
 * the way the scene before was told (by 4) or the one before that (by 2),
 * and taken "only where it earns it: strong fits always; a lighter one only
 * after two scenes told plainly, so the film keeps a resting pace".
 *
 * A scene already told some way is left as it is, and counts as that way
 * for the scenes after it. Answers the scenes to change, in film order.
 */
export function pitchFilm(sections: ComputedSection[], photoOf: (s: ComputedSection) => Still): Array<{ section: string; pitch: Pitch }> {
  const picks: Array<{ section: string; pitch: Pitch }> = [];
  let prev = "", prev2 = "";
  for (const s of sections) {
    const all = pitchesFor(s, photoOf(s));
    const told = all.find((p) => p.on);
    if (told) {
      prev2 = prev;
      prev = told.way;
      continue;
    }
    const sc = (p: Pitch) => p.fit - (p.way === prev ? 4 : 0) - (p.way === prev2 ? 2 : 0);
    /* Stable: of two that score the same, the one `pitchesFor` put first. */
    const best = all.map((p, k) => ({ p, k })).sort((a, b) => sc(b.p) - sc(a.p) || a.k - b.k)[0]?.p;
    if (best && (sc(best) >= 4 || (sc(best) >= 3 && prev === "held" && prev2 === "held"))) {
      picks.push({ section: s.id, pitch: best });
      prev2 = prev;
      prev = best.way;
    } else {
      prev2 = prev;
      prev = "held";
    }
  }
  return picks;
}

/** The step's line in a direction's plan: the canvas's, with its dash. */
export function tellLabel(picks: Array<{ pitch: Pitch }>): string {
  return `Tell ${picks.length} ${picks.length === 1 ? "scene" : "scenes"} differently — ${picks.slice(0, 3).map((x) => x.pitch.name.toLowerCase()).join(", ")}`;
}

/** What taking a way, or going back to the plan, asks of the shot's own save (`editShot`'s fields). */
export function tellEdit(way: Way, on: boolean, focus?: { x: number; y: number }, b?: ComputedBlock, /** What the shot's camera does with nothing chosen: a photo's is the film's rule for photos. */ rest: "in" | "table" = "in"): { device?: "kinetic" | "held" | "ramp" | "montage"; rampSpan?: string; move?: "read" | "reveal" | "in" | "table"; still?: true; focus?: { x: number; y: number } } {
  if (way === "kinetic") return { device: on ? "kinetic" : "held" };
  /* A speed ramp is taken with the stretch the shot's own words name. */
  if (way === "ramp") return on ? { device: "ramp", rampSpan: (b && stretchSaid(b)) ?? "" } : { device: "held" };
  /* A montage is taken plain; the shot's own page adds the tear and the countdown. */
  if (way === "montage") return { device: on ? "montage" : "held" };
  /* The point it is aimed at is the shot's own, when it has one; the middle until the picture is clicked. */
  return on ? { move: way, still: true, ...(focus ? { focus } : {}) } : { move: rest, still: true };
}

export const TELL_IT = "Tell it this way";
export const AS_PLANNED = "As planned";
/** After a camera way is taken: where to say what it is aimed at. */
export const AIM_SAYS: Record<Exclude<Way, "kinetic" | "ramp" | "montage">, string> = {
  read: "Click the passage on the shot’s page to light it.",
  reveal: "Click the detail it starts on, on the shot’s page.",
};
