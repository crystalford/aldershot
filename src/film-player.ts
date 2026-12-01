/**
 * WHAT THE PLAYER PLAYS — the film, shot by shot, as the page's player needs
 * it (the canvas's Now column, design/canvas Studio.dc.html, "NOW: the
 * player").
 *
 * Every scene's last need is "Play it once, start to finish", and until now
 * nothing could. This is the film as the player reads it: each shot's time,
 * what is on screen and how it is shown, what is heard, and the take to hear
 * when the line is in your voice. Built on the server from the computed film
 * — the one composition (src/film-store.ts, filmFrom) — so the player can't
 * show a different film from the page beside it.
 *
 * HOW EACH SHOT IS SHOWN, the canvas's way:
 *
 *   - a drawing is drawn, moving, by the drawing code the server drew it with
 *     (src/sketch.ts, drawingEngine); a title card is its own words, drawn
 *     the way a card always is (`cardDrawing`);
 *   - a shot nobody has made yet is a ghost: what it will be, faint, and said
 *     to be not made yet ("A ghost — not made yet");
 *   - something real — a find, the archive, a shot still wanted — is framed
 *     with what it shows. A find Scout verified carries its source and its
 *     moment, linked there: nothing is downloaded or played from it here
 *     (invariant 9);
 *   - you, on camera, is the canvas's line-drawn figure until you film it.
 *
 * WHAT IS HEARD: your take, where the line is recorded — the newest, as the
 * booth and the film use; and where it isn't, the words, arriving as they'd
 * be said, with nothing played. A breath and a silence are what they say.
 *
 * PURE. The data only; src/ui/pages/film-player.ts draws it and plays it.
 */

import type { ComputedFilm, PictureState } from "./film-plan.ts";
import type { Find } from "./film-crew.ts";
import type { FilmTake } from "./film-takes.ts";
import { drawingOf, type FilmDrawing } from "./film-drawings.ts";
import { cardDrawing, type Drawing } from "./sketch.ts";
import { pictureNeed } from "./film-needs.ts";

export type ShotLook = "drawing" | "ghost" | "framed" | "you" | "hold";

export interface PlayShot {
  section: string;
  sceneTitle: string;
  /** The scene's number in the film, and this shot's in the scene, from 1. */
  sceneN: number;
  shot: number;
  shots: number;
  startS: number;
  dur: number;
  look: ShotLook;
  /** What the shot shows, in the plan's words. */
  what: string;
  /** The small label over the picture, in the canvas's words. */
  label: string;
  /** Drawn faint: a ghost, or a hold. */
  faint: boolean;
  /** For a drawing or a card: what to draw. */
  drawing: Drawing | null;
  /** For a framed shot with a find: where it is. */
  find: { url: string; source: string; atS: number } | null;
  sound: {
    mode: "vo" | "sync" | "breathe" | "silence";
    /** "Your voice, recorded" — the canvas's line over the words. */
    says: string;
    text: string;
    /** The take to play under the shot, as a media path; null when nothing is recorded. */
    take: string | null;
  };
}

const SOUND_NAME = { vo: "Your voice", sync: "In their words", breathe: "Breathe", silence: "Silence" } as const;

/** The canvas's label for a picture, by its kind and where it stands (`LBL`). */
function labelFor(kind: string, status: PictureState, dur: number, ghost: boolean): string {
  if (ghost) return "A ghost — not made yet";
  switch (kind) {
    case "sketch": return status === "drafted" ? "Sketch, just drafted" : "Drawn by Sketch";
    case "card": return "Text card";
    case "found": return status === "have" || status === "approved" ? "Checked" : "Scout’s find, preview";
    case "wanted": return `Wanted, ${dur} seconds`;
    case "archive": return "Your archive";
    case "you": return "You, on camera";
    case "hold": return "Hold";
    default: return "";
  }
}

export function playerShots(film: ComputedFilm, parts: { drawings?: FilmDrawing[]; finds?: Find[]; takes?: FilmTake[] } = {}): PlayShot[] {
  const newestTake = new Map<string, FilmTake>();
  for (const t of parts.takes ?? []) newestTake.set(`${t.ref.section}:${t.ref.i}`, t);
  const out: PlayShot[] = [];
  for (const s of film.sections) {
    s.blocks.forEach((b, i) => {
      const ref = { section: s.id, i };
      const kind = b.picture.kind;
      const status = b.picture.status;
      const empty = pictureNeed(b) === "empty";
      const drawn = kind === "sketch" || kind === "card" ? drawingOf(parts.drawings ?? [], ref)?.drawing ?? null : null;
      /* A card can always be drawn: its words are its own. A sketch is drawn
         only once Sketch has drawn it. */
      const drawing = drawn ?? (kind === "card" ? cardDrawing(b.picture.what) : null);
      const ghost = empty && kind !== "you" && kind !== "wanted";
      const look: ShotLook = drawing ? "drawing" : kind === "you" ? "you" : kind === "hold" ? "hold" : ghost && kind === "sketch" ? "ghost" : "framed";
      const f = kind === "found" || kind === "wanted" || kind === "archive" ? (parts.finds ?? []).find((x) => x.ref.section === s.id && x.ref.i === i) : undefined;
      const take = b.sound.mode === "vo" && b.sound.status === "rec" ? newestTake.get(`${s.id}:${i}`) : undefined;
      const mode = b.sound.mode;
      out.push({
        section: s.id,
        sceneTitle: s.title,
        sceneN: s.n,
        shot: i + 1,
        shots: s.blocks.length,
        startS: b.startS,
        dur: b.dur,
        look,
        what: b.picture.what,
        label: labelFor(kind, status, b.dur, ghost),
        faint: ghost || kind === "hold",
        drawing,
        find: f ? { url: f.url, source: [f.title, f.channel].filter(Boolean).join(" · ") || f.url, atS: f.startS } : null,
        sound: {
          mode,
          /* A line the plan calls recorded with no take behind it (the sample
             film's are) says so, rather than "recorded" over silence. */
          says: SOUND_NAME[mode] + (mode === "vo" ? (take ? ", recorded" : b.sound.status === "rec" ? ", marked recorded — no take here to play" : ", not recorded yet") : ""),
          text: b.sound.text,
          take: take ? `/media/${take.r2Key}` : null,
        },
      });
    });
  }
  return out;
}

/** The shot playing at `t` seconds into the film: the last that has started. */
export function shotAt(shots: PlayShot[], t: number): number {
  let k = 0;
  for (let i = 0; i < shots.length; i++) if (shots[i].startS <= t + 1e-6) k = i;
  return k;
}
