/**
 * A SECTION TOLD AS ONE SCENE (src/scene.ts) — how a written scene meets the
 * film it is in.
 *
 * The scene is kept as it was written, on its section. What plays is worked
 * out every time (invariant 1): the section's lines and how long each takes
 * come from the film as it stands, the scene's cues find their words in
 * them, and the shots of that section play the scene instead of a picture
 * each. Take the scene off and they are the shots they were.
 *
 * WHEN A SCENE NO LONGER FITS. Change a line and a cue may name a word that
 * isn't said any more. The section then plays as its shots, and says so on
 * the picture, with the word (never quietly: invariant 7).
 */

import type { PlayShot } from "./film-player.ts";
import type { SceneLine, TimedScene } from "./scene.ts";
import { lineOf, readScene, SceneError } from "./scene-read.ts";

export interface FilmScene {
  id: string;
  section: string;
  /** As it was written (src/scene-read.ts reads it). */
  scene: unknown;
  /** Its pictures: the name the scene uses, and where each is. */
  pictures: Record<string, string>;
  at: number;
}

/** The faces a scene is set in: the film's own, not the app's (src/ui/fontfaces.ts). */
export const SCENE_FACES = { say: '"Inter Display"', quote: '"Crimson Text"', count: '"IBM Plex Mono"' } as const;

/** How long after a shot starts its words do, and how long before it ends they are over. */
export const SPEAK_IN = 0.3, SPEAK_OUT = 0.5;

/** The lines said over a section's shots, on the section's own clock. A shot with nothing said is a gap between them, which a scene can use. */
export function linesOf(shots: PlayShot[]): { lines: SceneLine[]; dur: number } {
  const from = shots[0]?.startS ?? 0;
  const lines = shots
    .filter((s) => (s.sound.mode === "vo" || s.sound.mode === "sync") && s.sound.text.trim())
    .map((s) => lineOf(s.sound.text, s.startS - from + SPEAK_IN, s.startS - from + Math.max(SPEAK_IN + 0.3, s.dur - SPEAK_OUT)));
  return { lines, dur: shots.reduce((n, s) => n + s.dur, 0) };
}

/** What a section's first shot carries to the player and the render: the scene with its times in, and its pictures. */
export interface Stage {
  scene: TimedScene;
  pictures: Record<string, string>;
}

/** The film's shots, with each section that has a scene playing it. */
export function withScenes(shots: PlayShot[], scenes: FilmScene[]): PlayShot[] {
  if (!scenes.length) return shots;
  const newest = new Map(scenes.map((s) => [s.section, s]));
  const stages = new Map<string, Stage | string>();
  for (const [section, s] of newest) {
    const own = shots.filter((x) => x.section === section && x.look !== "credits");
    if (!own.length) continue;
    const { lines, dur } = linesOf(own);
    try {
      stages.set(section, { scene: readScene(s.scene, lines, dur, new Set(Object.keys(s.pictures))), pictures: s.pictures });
    } catch (e) {
      if (!(e instanceof SceneError)) throw e;
      stages.set(section, e.message);
    }
  }
  const began = new Map<string, number>();
  return shots.map((s) => {
    const st = s.look === "credits" ? undefined : stages.get(s.section);
    if (!st) return s;
    const first = !began.has(s.section);
    if (first) began.set(s.section, s.startS);
    if (typeof st === "string") return first ? { ...s, label: `This section’s scene can’t play. ${st}` } : s;
    /* A scene shows its own words and its own credits, and nothing is laid over it. */
    return { ...s, label: "", faint: false, captions: false, kinetic: false, ramp: null, montage: undefined, credit: null, tin: first ? s.tin : "cut", scene: { key: s.section, at: Math.round((s.startS - began.get(s.section)!) * 1000) / 1000 }, ...(first ? { stage: st } : {}) };
  });
}
