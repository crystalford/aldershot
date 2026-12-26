/**
 * WHICH FRAME A FILM IS KNOWN BY (decision 76).
 *
 * The owner, 25 Dec 2026, of the Projects page: "all the projects look the
 * same… i dont even know which one is which"; and "it could be a screenshot
 * from the actual film as the thumbnail". It was the first photo stored with
 * the film, whichever shot that was for, so two films made from the same
 * pictures had the same face.
 *
 * It is a shot of the film, as the storyboard draws it: the one the person
 * chose, or the first with a real picture that no newer project is showing.
 * Which shot is kept, and never a picture of it, so it follows the film.
 */
import type { PlayShot } from "./film-player.ts";
import type { BlockRef } from "./film-needs.ts";
import { ulid } from "./id.ts";

export interface Face { at: string; /** What is seen, for telling two apart. */ key: string; /** A photograph, a clip or a made picture; not something drawn in code. */ real: boolean; shot: PlayShot; img?: string }

/** Every shot with something to show, in the film's order. A shot not made yet, or only words, has no face. `frame` is what a scene has on screen while the shot plays. */
export function facesOf(shots: readonly PlayShot[], frame: (p: PlayShot) => { img?: string } | undefined): Face[] {
  return shots.flatMap((p): Face[] => {
    if (p.look === "credits") return [];
    const at = `${p.section}:${p.shot - 1}`, img = p.scene ? frame(p)?.img : undefined;
    if (img) return [{ at, key: img, real: true, shot: p, img }];
    if (p.scene || p.faint || p.bare) return [];
    if (p.clip && !p.title) return [{ at, key: p.clip.src, real: true, shot: p }];
    if (p.image) return [{ at, key: p.image, real: true, shot: p }];
    return p.drawing ? [{ at, key: `drawn:${at}`, real: false, shot: p }] : [];
  });
}

/** The one a film is known by. `taken` is what the projects before it in the list are showing. */
export const faceOf = (faces: readonly Face[], chosen: string | null, taken: ReadonlySet<string> = new Set()): Face | null =>
  faces.find((f) => f.at === chosen) ?? faces.find((f) => f.real && !taken.has(f.key)) ?? faces.find((f) => !f.real) ?? faces[0] ?? null;

/** The shot each film's person has chosen, "section:index", by the film. The newest choice stands. */
export async function chosenFaces(db: D1Database, userId: string): Promise<Map<string, string>> {
  const { results } = await db.prepare("SELECT f.project_id AS id, f.section AS s, f.block AS i FROM film_faces f JOIN v2_projects p ON p.id = f.project_id WHERE p.user_id = ? ORDER BY f.created_at, f.rowid").bind(userId).all<{ id: string; s: string; i: number }>();
  return new Map((results ?? []).map((r) => [r.id, `${r.s}:${r.i}`]));
}
export async function chooseFace(db: D1Database, projectId: string, ref: BlockRef, now = Date.now()): Promise<void> {
  await db.prepare("INSERT INTO film_faces (id, project_id, section, block, created_at) VALUES (?, ?, ?, ?, ?)").bind(ulid(now), projectId, ref.section, ref.i, now).run();
}
