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
import type { SceneLine, TimedScene, View } from "./scene.ts";
import { lineOf, readScene, SceneError } from "./scene-read.ts";

export interface FilmScene {
  id: string;
  section: string;
  /** As it was written (src/scene-read.ts reads it). */
  scene: unknown;
  /** Its pictures: the name the scene uses, and where each is. */
  pictures: Record<string, string>;
  /** What each picture it brought in is, and whose, for the next time it is made (src/scene-write.ts). */
  about?: Record<string, { says: string; credit: string; nasa?: string; size?: [number, number]; thumb?: string }>;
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
    .filter((s) => spoken(s.sound))
    .map((s) => lineOf(lineSaid(s.sound), s.startS - from + SPEAK_IN, s.startS - from + Math.max(SPEAK_IN + 0.3, s.dur - SPEAK_OUT)));
  return { lines, dur: shots.reduce((n, s) => n + s.dur, 0) };
}

/** What a section's first shot carries to the player and the render: the scene with its times in, and its pictures. */
export interface Stage {
  scene: TimedScene;
  pictures: Record<string, string>;
  /** The clips its lines' shots have, by the line. */
  clips?: Record<string, StageClip>;
}

/**
 * A CLIP IN A SCENE. The scene only names the line ("l3"); the clip is the
 * one the film has on that line's shot, however it got there: uploaded,
 * picked from the library, or fetched by the person's own computer. It plays
 * from where the shot says to come in, on the shot's own stretch of the
 * scene, and stands still outside it, so a window can open on its first
 * moment and close on its last.
 */
export interface StageClip {
  src: string;
  /** How long the file runs, when that is known, and where in it to come in. */
  durS: number | null;
  fromS: number;
  /** Heard: the shot's sound is the clip's own. */
  sound: boolean;
  /** The shot's own stretch, on the scene's clock. */
  at: number;
  dur: number;
  /** Which of the film's shots it is on. */
  shot: number;
  /** When a window is showing it. */
  shown: [number, number];
}

/** How long after a window has gone, or before it has come, its clip is still kept ready: a layer fades, and a shutter looks either side. */
const READY = 1.5;

/** When each line's clip is on screen: from the first window that names it to the last. */
function windowsOf(scene: TimedScene): Map<string, [number, number]> {
  const out = new Map<string, [number, number]>();
  const walk = (v: View, a: number, b: number): void => {
    if (!("layers" in v)) return;
    for (const l of v.layers) {
      if (l.kind !== "window") continue;
      const from = Math.max(a, (l.in ?? a) - READY), to = Math.min(b, (l.out ?? b) + READY);
      if (l.clip) { const was = out.get(l.clip); out.set(l.clip, was ? [Math.min(was[0], from), Math.max(was[1], to)] : [from, to]); }
      if (l.view) walk(l.view, a, b);
    }
  };
  scene.views.forEach((v, i) => walk(v.view, v.from, scene.views[i + 1]?.from ?? scene.dur));
  return out;
}

/** The lines a scene, as it was written, wants a clip for: "l3". */
export function linesWithClips(raw: unknown): string[] {
  const out = new Set<string>();
  const walk = (v: unknown): void => {
    if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) { if (k === "clip" && typeof x === "string") out.add(x); else walk(x); }
  };
  walk(raw);
  return [...out];
}

/** Is something said over it: the shots a scene's lines are counted from. */
type Said = { mode: string; text: string; under?: string };
/** The shot's line. Heard in its clip's own sound, it is still the line it was written with: the scene is timed on it. */
const lineSaid = (sound: Said): string => (sound.mode === "vo" || sound.mode === "sync" || sound.mode === "words" ? (sound.text.trim() ? sound.text : sound.under ?? "") : "");
const spoken = (sound: Said): boolean => Boolean(lineSaid(sound).trim());
/** Which of a section's shots says a scene's line, "l3": its place among them, or -1. */
export function shotOfLine(shots: Array<{ sound: Said }>, line: string): number {
  let n = Number(line.slice(1));
  return shots.findIndex((s) => spoken(s.sound) && --n === 0);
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
      const scene = readScene(s.scene, lines, dur, new Set(Object.keys(s.pictures))), clips: Record<string, StageClip> = {};
      for (const [line, shown] of windowsOf(scene)) {
        const on = own[shotOfLine(own, line)];
        if (on?.clip) clips[line] = { ...on.clip, at: on.startS - own[0].startS, dur: on.dur, shot: shots.indexOf(on), shown };
      }
      stages.set(section, { scene, pictures: s.pictures, ...(Object.keys(clips).length ? { clips } : {}) });
    } catch (e) {
      if (!(e instanceof SceneError)) throw e;
      stages.set(section, e.message);
    }
  }
  const began = new Map<string, number>();
  return shots.map((s, n) => {
    const st = s.look === "credits" ? undefined : stages.get(s.section);
    if (!st) return s;
    const first = !began.has(s.section);
    if (first) began.set(s.section, s.startS);
    if (typeof st === "string") return first ? { ...s, label: `This section’s scene can’t play. ${st}` } : s;
    const line = Object.entries(st.clips ?? {}).find(([, c]) => c.shot === n)?.[0];
    /*
     * WHAT A PERSON PUT ON A SHOT IS IN THE FILM (decision 73). A clip, a
     * photo or a run of them (a montage is its first piece's kind) on a shot the scene has no window for cuts in
     * over the scene: the film goes to it for that shot, as the shot it is,
     * and comes back to the scene where the scene would have been by then.
     * It used to be left out, seen and heard nowhere, while the shot's own
     * page said its picture was in and the film counted it as footage: the
     * first real clip put on "The moon child" went nowhere.
     */
    /* And so is a shot changed since the scene was made (src/film-store.ts, scenesMade), once it has something to show: a drawing, a picture, a find. Until then the scene goes on in its place, and nothing is a hole. */
    const shows = s.clip || s.photo || (s.apart && !s.faint && !s.bare && (s.drawing || s.image || s.find));
    if (!line && shows) return { ...s, tin: first ? s.tin : "cut", ...(first ? { stage: st } : {}) };
    /* A scene shows its own words and its own credits, and nothing is laid over it, except whose footage it is while a clip is in it. */
    return { ...s, label: line ? s.label : "", faint: false, captions: false, kinetic: false, ramp: null, montage: undefined, credit: line ? s.credit : null, ...(line ? {} : { clip: null, lead: undefined, tail: undefined }), tin: first ? s.tin : "cut", scene: { key: s.section, at: Math.round((s.startS - began.get(s.section)!) * 1000) / 1000 }, ...(first ? { stage: st } : {}) };
  });
}
