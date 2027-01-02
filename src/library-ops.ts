/**
 * Rename, delete, restore.
 *
 * The basic verbs every platform has, and this one had none of them. Projects
 * rendered "Branch a version" and "Archive" as <span> elements — not buttons,
 * not wired, decoration in the shape of controls — and there was no way at all
 * to rename an edit or to get rid of one. So four accidental edits of the same
 * video sat there permanently with nothing the owner could do about them.
 *
 * NOTHING IS DESTROYED. A delete sets deleted_at and writes a trash row
 * carrying enough to undo it, which is the same discipline the rest of this
 * codebase already follows — a dropped clip renders struck rather than
 * vanishing, a render is a new row rather than an overwrite. The R2 bytes are
 * deliberately left alone: deleting a video should be instant and reversible,
 * and freeing storage is a separate decision made from Settings.
 */

import { ulid } from "./id.ts";
import type { Env } from "./env.ts";
import { audioKeyFor } from "./audio.ts";
import { proxyKeyFor } from "./proxy.ts";
import { emptyFiles, eraseSteps, filesOf, sharedFiles } from "./erase.ts";
import { copyFilm } from "./film-versions.ts";

export type Entity = "project" | "source";

export interface TrashRow {
  id: string;
  user_id: string;
  entity: Entity;
  entity_id: string;
  label: string;
  payload: string;
  deleted_at: number;
}

const TABLE: Record<Entity, string> = { project: "v2_projects", source: "sources" };

/** Trims and bounds a name. Empty is not a name, so it is refused upstream. */
export function cleanTitle(raw: string): string {
  /* A name comes off a posted body, which can hold anything: a number where the name goes is no name. */
  return typeof raw === "string" ? raw.replace(/\s+/g, " ").trim().slice(0, 120) : "";
}

/**
 * Renames one thing the user owns.
 *
 * The user_id in the WHERE clause is the authorization: a project id belonging
 * to somebody else simply matches no row, so there is no separate check to
 * forget.
 */
export async function rename(
  db: D1Database,
  entity: Entity,
  id: string,
  userId: string,
  title: string,
): Promise<boolean> {
  const res = await db
    .prepare(`UPDATE ${TABLE[entity]} SET title=? WHERE id=? AND user_id=? AND deleted_at IS NULL`)
    .bind(title, id, userId)
    .run();
  return (res.meta?.changes ?? 0) > 0;
}

/**
 * Soft-deletes, and records enough to put it back.
 *
 * Deleting a SOURCE also deletes the edits made from it — an edit whose
 * footage is gone is not something anyone can open, and leaving it would make
 * Footage look tidy while the Editor filled with edits that cannot load. Those
 * edits ride on the same trash row, so undoing the delete brings them back
 * together rather than restoring a video with its edits missing.
 */
export async function softDelete(
  db: D1Database,
  entity: Entity,
  id: string,
  userId: string,
): Promise<{ ok: boolean; label: string }> {
  const row = await db
    .prepare(`SELECT id, title FROM ${TABLE[entity]} WHERE id=? AND user_id=? AND deleted_at IS NULL`)
    .bind(id, userId)
    .first<{ id: string; title: string }>();
  if (!row) return { ok: false, label: "" };

  const now = Date.now();
  const statements = [
    db.prepare(`UPDATE ${TABLE[entity]} SET deleted_at=? WHERE id=? AND user_id=?`).bind(now, id, userId),
  ];

  let alsoProjects: string[] = [];
  if (entity === "source") {
    const { results } = await db
      .prepare(`SELECT id FROM v2_projects WHERE source_id=? AND user_id=? AND deleted_at IS NULL`)
      .bind(id, userId)
      .all<{ id: string }>();
    alsoProjects = (results ?? []).map((r) => r.id);
    for (const pid of alsoProjects) {
      statements.push(
        db.prepare(`UPDATE v2_projects SET deleted_at=? WHERE id=? AND user_id=?`).bind(now, pid, userId),
      );
    }
  }

  statements.push(
    db
      .prepare(
        `INSERT INTO trash (id,user_id,entity,entity_id,label,payload,deleted_at) VALUES (?,?,?,?,?,?,?)`,
      )
      .bind(ulid(), userId, entity, id, row.title, JSON.stringify({ projects: alsoProjects }), now),
  );

  await db.batch(statements);
  return { ok: true, label: row.title };
}

/**
 * Puts it back.
 *
 * Keyed on the entity rather than on a trash id, so "undo" from a toast needs
 * only what the toast already knows. Restoring something that was never
 * deleted is a no-op rather than an error — the gesture is idempotent, which
 * matters when the undo button is a click away from being pressed twice.
 */
export async function restore(
  db: D1Database,
  entity: Entity,
  id: string,
  userId: string,
): Promise<boolean> {
  const bin = await db
    .prepare(
      `SELECT * FROM trash WHERE user_id=? AND entity=? AND entity_id=? ORDER BY deleted_at DESC LIMIT 1`,
    )
    .bind(userId, entity, id)
    .first<TrashRow>();

  const statements = [
    db.prepare(`UPDATE ${TABLE[entity]} SET deleted_at=NULL WHERE id=? AND user_id=?`).bind(id, userId),
  ];

  if (bin) {
    let payload: { projects?: string[] } = {};
    try {
      payload = JSON.parse(bin.payload) as { projects?: string[] };
    } catch {
      /* A malformed payload must not block putting the main thing back. */
    }
    for (const pid of payload.projects ?? []) {
      statements.push(
        db.prepare(`UPDATE v2_projects SET deleted_at=NULL WHERE id=? AND user_id=?`).bind(pid, userId),
      );
    }
    statements.push(db.prepare(`DELETE FROM trash WHERE id=?`).bind(bin.id));
  }

  await db.batch(statements);
  return true;
}

/** What is in the bin, newest first. */
export async function listTrash(db: D1Database, userId: string, limit = 40): Promise<TrashRow[]> {
  const { results } = await db
    .prepare(`SELECT * FROM trash WHERE user_id=? ORDER BY deleted_at DESC LIMIT ?`)
    .bind(userId, limit)
    .all<TrashRow>();
  return results ?? [];
}


/**
 * Copies an edit so a different idea can be tried without losing this one.
 *
 * Projects rendered "Branch a version" as a <span> that did nothing, and the
 * need behind it is real: an edit IS the cuts and the beats, and there was no
 * way to try a shorter version, or a vertical one, without destroying the cut
 * you already liked. Every other editing tool has this and calling it
 * "branching" was the only invented part.
 *
 * The COPY carries the cuts and the beats. It does not carry the renders —
 * those belong to the export that produced them, and a copy has produced
 * nothing yet. Clips are not copied either because they hang off the source
 * rather than the project (docs/decisions/clip-ownership.md); both edits read
 * the same library, which is the existing behaviour and not made worse here.
 */
export async function duplicateProject(
  db: D1Database,
  id: string,
  userId: string,
  /** For a film: as it was in one of its versions (src/film-versions.ts), and what to call the copy. */ of: { version?: string | null; title?: string } = {},
): Promise<{ id: string; title: string; film: boolean } | null> {
  const src = await db
    .prepare(`SELECT * FROM v2_projects WHERE id=? AND user_id=? AND deleted_at IS NULL`)
    .bind(id, userId)
    .first<Record<string, unknown>>();
  if (!src) return null;

  const newId = ulid();
  const now = Date.now();
  /* "a supercut" becomes "a supercut (copy)", and a copy of a copy does not
     become "(copy) (copy)" — it counts, which is what people expect. */
  const base = String(src.title ?? "Untitled");
  const m = /^(.*?) \(copy(?: (\d+))?\)$/.exec(base);
  const title = of.title?.trim().slice(0, 140) || (m ? `${m[1]} (copy ${m[2] ? Number(m[2]) + 1 : 2})` : `${base} (copy)`);

  await db
    .prepare(
      `INSERT INTO v2_projects
         (id,user_id,title,kind,source_id,brief,has_acts,runtime_s,pct,next_action,poster_r2_key,cuts,archived_at,created_at,updated_at,deleted_at)
       SELECT ?,user_id,?,kind,source_id,brief,has_acts,runtime_s,pct,next_action,poster_r2_key,cuts,NULL,?,?,NULL
         FROM v2_projects WHERE id=? AND user_id=?`,
    )
    .bind(newId, title, now, now, id, userId)
    .run();

  /* Beats too, or a copy of an assembled piece arrives empty. New ids, same
     order and content. */
  const { results } = await db
    .prepare(`SELECT * FROM beats WHERE project_id=? ORDER BY idx`)
    .bind(id)
    .all<Record<string, unknown>>();

  const beats = results ?? [];
  if (beats.length) {
    await db.batch(
      beats.map((b) =>
        db
          .prepare(
            `INSERT INTO beats (id,project_id,idx,kind,act,clip_id,text,struck,dur_ms,media_r2_key,recorded_at)
             VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
          )
          .bind(
            ulid(), newId, b.idx, b.kind, b.act, b.clip_id, b.text, b.struck,
            b.dur_ms, b.media_r2_key, b.recorded_at,
          ),
      ),
    );
  }

  /* A film is its rows as well, and nothing of it is left behind: a copy that couldn't be made whole isn't one. */
  const film = Boolean(await db.prepare("SELECT 1 AS n FROM film_plans WHERE project_id = ?").bind(id).first());
  if (film) {
    const made = await copyFilm(db, id, newId, of.version ?? null, now).catch((e) => { console.error("[copy] a film couldn't be copied", e); return false; });
    if (!made) { await db.batch(eraseSteps(db, { kind: "project", id: newId })); return null; }
  }
  return { id: newId, title, film };
}

/**
 * Empties one thing out of the bin for good, and frees what it was holding.
 *
 * A soft delete deliberately leaves the R2 bytes alone so undo is instant.
 * That is right for a delete and wrong forever: nothing in this product has
 * ever removed a byte from R2, so storage only ever grew, which is the
 * biggest open cost hole (docs/decisions/cost-and-scale.md). This is where
 * that gets closed — from the deleted pile, on purpose, by someone who has
 * already deleted the thing once.
 *
 * The R2 deletes come FIRST and their failures are swallowed. A missing
 * object must not block emptying the bin, or a half-uploaded source becomes
 * permanently unremovable — and the row is the thing that makes it visible.
 */
/**
 * The subtitle file that rides along with a render.
 *
 * Derived rather than stored — src/render-job.ts writes it beside the mp4 and
 * keeps no column — so the scheme lives here, once, for the same reason
 * audioKeyFor exists: a second copy is a copy that stops matching.
 */
export const srtKeyFor = (userId: string, renderId: string) =>
  `u/${userId}/renders/${renderId}.srt`;

/**
 * EVERY R2 OBJECT A RENDER OWNS.
 *
 * Two files, not one. `renders.r2_key` is the mp4 and it is the only thing
 * either delete path has ever looked at, so every subtitle sidecar ever
 * written is still in the bucket — including for accounts that have been
 * closed.
 */
function renderKeys(rows: { id: string; user_id: string; r2_key: string | null }[]): string[] {
  const out: string[] = [];
  for (const r of rows) {
    if (r.r2_key) out.push(r.r2_key);
    out.push(srtKeyFor(r.user_id, r.id));
  }
  return out;
}

export async function purge(
  env: Env,
  entity: Entity,
  id: string,
  userId: string,
): Promise<{ ok: boolean; freedBytes: number }> {
  const db = env.DB;

  const row = await db
    .prepare(`SELECT id FROM ${TABLE[entity]} WHERE id=? AND user_id=? AND deleted_at IS NOT NULL`)
    .bind(id, userId)
    .first<{ id: string }>();
  /* Only something already in the bin can be purged. Purging a live row would
     turn a stray request into data loss with no undo behind it. */
  if (!row) return { ok: false, freedBytes: 0 };

  /* Whoever was filmed beside this screen goes with it (src/screen-me.ts). */
  let withIt = 0;
  if (entity === "source") {
    const me = await db.prepare("SELECT me_id FROM sources WHERE id = ?").bind(id).first<{ me_id: string | null }>();
    if (me?.me_id) { await db.prepare("UPDATE sources SET deleted_at = COALESCE(deleted_at, ?) WHERE id = ? AND user_id = ? AND recorded = 'beside'").bind(Date.now(), me.me_id, userId).run(); withIt = (await purge(env, "source", me.me_id, userId)).freedBytes; }
  }

  const keys: string[] = [];
  if (entity === "source") {
    const src = await db
      .prepare(`SELECT r2_key, poster_r2_key, proxy_r2_key FROM sources WHERE id=?`)
      .bind(id)
      .first<{ r2_key: string | null; poster_r2_key: string | null; proxy_r2_key: string | null }>();
    /* audioKeyFor rather than the same expression written out again: a second
       copy of the scheme is a copy that stops matching the day the scheme
       changes, and then every extracted audio file leaks silently. */
    if (src?.r2_key) keys.push(src.r2_key, audioKeyFor(src.r2_key), proxyKeyFor(src.r2_key));
    if (src?.poster_r2_key) keys.push(src.poster_r2_key);
    /* The copy of one from their own archive is under a name of its own (src/proxy.ts). */
    if (src?.proxy_r2_key && !keys.includes(src.proxy_r2_key)) keys.push(src.proxy_r2_key);
  }

  /*
   * THE EDITING COPY WAS NEVER IN THIS LIST.
   *
   * proxyKeyFor above. It is made on every upload at about 3.5 MB a minute —
   * 210 MB an hour of footage — and until now nothing deleted it: not this,
   * not closing the account. "Delete for good" left the largest derived file
   * in the product sitting in the bucket for ever.
   */

  /*
   * A SHORT HAS NO PROJECT, so joining through one never found it.
   *
   * src/short-render.ts inserts shorts with project_id NULL and the clip in
   * clip_id. The old query joined renders to v2_projects, which is exactly the
   * rows a short does not have — so purging a video deleted its cuts and left
   * every vertical short ever made from it behind.
   */
  const { results: renders } = await db
    .prepare(
      entity === "source"
        ? `SELECT r.id, r.user_id, r.r2_key FROM renders r
             JOIN v2_projects p ON p.id = r.project_id
            WHERE p.source_id = ?
           UNION
           SELECT r.id, r.user_id, r.r2_key FROM renders r
             JOIN v2_clips c ON c.id = r.clip_id
            WHERE c.source_id = ?`
        : `SELECT id, user_id, r2_key FROM renders WHERE project_id = ?`,
    )
    .bind(...(entity === "source" ? [id, id] : [id]))
    .all<{ id: string; user_id: string; r2_key: string | null }>();
  /* Both files per render — the mp4 AND its subtitle sidecar. */
  keys.push(...renderKeys(renders ?? []));

  /*
   * Recorded takes and generated voice. Both live in beats.media_r2_key
   * (setBeatMedia writes the .wav there too), and neither has ever been
   * deleted by anything except removing the beat by hand.
   */
  const { results: takes } = await db
    .prepare(
      entity === "source"
        ? `SELECT b.media_r2_key AS k FROM beats b
             JOIN v2_projects p ON p.id = b.project_id
            WHERE p.source_id = ? AND b.media_r2_key IS NOT NULL`
        : `SELECT media_r2_key AS k FROM beats WHERE project_id = ? AND media_r2_key IS NOT NULL`,
    )
    .bind(id)
    .all<{ k: string }>();
  for (const t of takes ?? []) keys.push(t.k);

  /* An old film gone through, a recording listened to, and the lines cut from it, by the keys their own rows hold: whatever folder an older row put them in. */
  if (entity === "project") {
    const { results: held } = await db.prepare(`SELECT r2_key AS k FROM film_reels WHERE project_id = ?1 UNION SELECT stills_key FROM film_reels WHERE project_id = ?1 UNION SELECT r2_key FROM film_rhythms WHERE project_id = ?1 UNION SELECT r2_key FROM film_voices WHERE project_id = ?1 UNION SELECT r2_key FROM film_takes WHERE project_id = ?1 AND voice IS NOT NULL`).bind(id).all<{ k: string | null }>();
    for (const h of held ?? []) if (h.k) keys.push(h.k);
  }

  /* What a copy of this film still plays stays; what this was the last copy to play goes. */
  const shared = entity === "project" ? await sharedFiles(db, userId, id) : { keep: new Set<string>(), go: [] };
  let freedBytes = 0;
  for (const key of [...keys, ...shared.go].filter((k) => !shared.keep.has(k))) {
    try {
      const head = await env.MEDIA.head(key);
      if (head) freedBytes += head.size;
      await env.MEDIA.delete(key);
    } catch {
      /* Already gone, or never landed. Either way it is not holding storage
         and it must not stop the row being removed. */
    }
  }
  /*
   * AND THE FOLDER. Everything a film stores is under its own folder: clips,
   * pictures, recordings, music, old films gone through, what was fetched for
   * it. Each used to need a line here and most never got one. A video's
   * folder holds its original and everything made from it, and the cuts of
   * that one video go with it (src/erase.ts), so theirs are emptied too.
   */
  const gone = entity === "project" ? [id] : ((await db.prepare(`SELECT id FROM v2_projects WHERE source_id = ?`).bind(id).all<{ id: string }>()).results ?? []).map((r) => r.id);
  for (const prefix of [...gone.map((p) => filesOf.project(userId, p)), ...(entity === "source" ? [filesOf.source(userId, id)] : [])]) {
    try { freedBytes += await emptyFiles(env.MEDIA as never, prefix, shared.keep); } catch (e) { console.warn(`[purge] ${prefix} could not be emptied: ${e instanceof Error ? e.message : "failed"}`); }
  }

  /* The row, and every row under it, or none of them (src/erase.ts). */
  await db.batch(eraseSteps(db, { kind: entity, id }));

  return { ok: true, freedBytes: freedBytes + withIt };
}


/**
 * Closes an account and takes everything with it.
 *
 * The most destructive thing in this codebase, and it has to exist: you
 * cannot sell a subscription to an account nobody can close, and for anyone
 * selling into the EU or UK the right to erasure is not optional.
 *
 * Everything means everything — the videos, their audio and posters, every
 * render, the transcripts, the clips, the jobs, the usage history, and the
 * user row. R2 first, so a database that survives a partial failure still
 * points at what is left rather than at objects that are already gone.
 *
 * The caller must have proved intent by typing the account's own email
 * address; this re-checks it rather than trusting that the interface did,
 * because "the UI asked" is not a safeguard an API can rely on.
 */
export async function closeAccount(
  env: Env,
  userId: string,
  typedEmail: string,
): Promise<{ ok: boolean; error?: string }> {
  const db = env.DB;

  const user = await db
    .prepare(`SELECT id, email FROM v2_users WHERE id=?`)
    .bind(userId)
    .first<{ id: string; email: string }>();
  if (!user) return { ok: false, error: "not found" };

  if (typedEmail.trim().toLowerCase() !== user.email.toLowerCase()) {
    return { ok: false, error: "That is not the address on this account." };
  }

  /*
   * EVERY FILE IS UNDER THE ACCOUNT'S OWN FOLDER (u/<id>/…), so the folder is
   * emptied. This read the keys out of the tables that hold them, one table
   * at a time, and each new kind of file (a film's clips, its pictures, its
   * recordings, a document) was one more table nobody added. Files first, so
   * a database that survives a partial failure still points at what is left.
   */
  await emptyFiles(env.MEDIA as never, filesOf.user(userId));

  /* Every row, or none (src/erase.ts). */
  await db.batch(eraseSteps(db, { kind: "user", id: userId }));

  return { ok: true };
}
