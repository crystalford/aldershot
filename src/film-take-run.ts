/**
 * ALIGNING A FILM'S TAKE, AND WRITING DOWN WHAT IT TURNED OUT TO BE.
 *
 * The film's twin of src/take-run.ts: the same aligner (src/align-source.ts),
 * the same verdict (src/take.ts), read against the line the plan says this
 * take is of. What it writes is two facts about one recording — whether it
 * reads the line, and how long the reading is — and the film derives the
 * rest: a measured take that reads its line fits its shot
 * (src/film-takes.ts, `takeRules`).
 *
 * IT NEVER REJECTS A TAKE, for the reason take-run.ts gives: the person was
 * there and we were not. A take that reads something else stays recorded and
 * says so; it just isn't used to size the shot.
 */

import type { Env } from "./env.ts";
import { alignTake } from "./align-source.ts";
import { readTake, scriptWords, type Take } from "./take.ts";
import type { Aligned } from "./align.ts";
import { getFilmPlan } from "./film-store.ts";

/** `align` is the container call, passed in so a test can stand in for the machine. */
export async function runFilmTake(env: Pick<Env, "DB">, userId: string, takeId: string, align: (key: string, words: string[]) => Promise<Aligned[]> = (k, w) => alignTake(env as Env, k, w, userId)): Promise<Take> {
  const row = await env.DB.prepare(
    `SELECT t.id, t.project_id, t.section, t.block, t.r2_key FROM film_takes t
       JOIN v2_projects p ON p.id = t.project_id
      WHERE t.id = ? AND p.user_id = ? AND p.deleted_at IS NULL`,
  )
    .bind(takeId, userId)
    .first<{ id: string; project_id: string; section: string; block: number; r2_key: string }>();
  if (!row) throw new Error("that take isn't here any more");

  const plan = await getFilmPlan(env.DB, row.project_id);
  const line = plan?.sections.find((s) => s.id === row.section)?.blocks[row.block];
  if (!line || line.sound.mode !== "vo") throw new Error("that line isn't in the film any more");

  const words = scriptWords(line.sound.text);
  const take = readTake(await align(row.r2_key, words), words.length);

  await env.DB.prepare(`UPDATE film_takes SET verdict = ?, reason = ?, words = ?, measured_ms = ? WHERE id = ?`)
    .bind(
      take.verdict,
      take.reason,
      /* SECONDS in storage, like every other word list in this product. */
      JSON.stringify(take.words.map((w, i) => ({ w: words[i] ?? "", s: w.startMs / 1000, e: w.endMs / 1000 }))),
      /* Zero is a length and "we don't know" is not: a take that aligned
         nothing is left unmeasured, and its shot keeps the planned length. */
      take.durationMs || null,
      row.id,
    )
    .run();
  return take;
}
