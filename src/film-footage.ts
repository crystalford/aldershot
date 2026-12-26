/**
 * THE FOOTAGE THAT IS IN YOUR FILMS (decision 88).
 *
 * WHY. Footage listed the videos uploaded there and what was read out of
 * them. A clip or a photo put straight on a film's shot, uploaded or copied
 * from a library, was kept with the film and listed nowhere, so a person
 * with films full of footage opened Footage to an empty page.
 *
 * Every file on a shot now, of a film that hasn't been deleted, once each,
 * newest first. One that came from a video on Footage is left out: the video
 * itself is there. Nothing is copied; it is a list of what the films hold.
 */
export interface FilmFootage {
  key: string;
  mime: string;
  /** Seconds into its file it plays from. */
  fromS: number;
  /** What it is, as the shot has it; empty when it was uploaded with nothing said. */
  note: string;
  credit: string | null;
  projectId: string;
  film: string;
  /** The shot it is on, as "section:i". */
  at: string;
}

export async function filmFootage(db: D1Database, userId: string, most = 200): Promise<FilmFootage[]> {
  const { results } = await db
    .prepare(
      `SELECT c.r2_key AS key, c.mime, c.start_ms, c.note, c.credit, c.project_id, c.section, c.block, p.title, MAX(c.created_at) AS at
         FROM film_clips c JOIN v2_projects p ON p.id = c.project_id
        WHERE p.user_id = ? AND p.deleted_at IS NULL AND c.off = 0 AND c.source_id IS NULL
        GROUP BY c.r2_key ORDER BY at DESC LIMIT ?`,
    )
    .bind(userId, most)
    .all<{ key: string; mime: string; start_ms: number | null; note: string | null; credit: string | null; project_id: string; section: string; block: number; title: string }>();
  return (results ?? []).map((r) => ({ key: r.key, mime: r.mime, fromS: Math.max(0, r.start_ms ?? 0) / 1000, note: (r.note ?? "").trim(), credit: r.credit, projectId: r.project_id, film: r.title, at: `${r.section}:${r.block}` }));
}
