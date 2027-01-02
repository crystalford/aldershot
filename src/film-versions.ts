/**
 * EVERY VERSION OF A FILM, AND A COPY OF ONE (decision 151). The owner's other
 * session put a fast time-lapse where a slow one had been, in the same project,
 * and he asked where it had gone. "Put the last script back" went back one
 * change and no further.
 *
 * Nothing new is kept for it. Each change of script has always kept the plan
 * it replaced, what it switched off and what it brought (src/film-swap-store.ts),
 * so any version is the changes since it, undone in order: the same shots, the
 * same clips and drawings on them. Going back is a change like any other, so
 * going back from that is too.
 *
 * A COPY is the film's own rows over again under another name. Its files are
 * the same files: they stay for as long as either film is here
 * (src/library-ops.ts, purge).
 */
import { movesBack } from "./film-moved.ts";
import { ulid } from "./id.ts";
import type { FilmClip } from "./film-clips.ts";
import { parseFilmPlan, type SectionRule } from "./film-plan.ts";
import { filmNow, getFilmRules, getPlannedFilm, type FilmNow } from "./film-store.ts";

interface Row { id: string; was_plan: string; went_off: string; came_on: string; moves: string | null; created_at: number }
const rowsOf = async (db: D1Database, projectId: string): Promise<Row[]> =>
  (await db.prepare("SELECT id, was_plan, went_off, came_on, moves, created_at FROM film_scripts WHERE project_id = ? ORDER BY created_at DESC, rowid DESC LIMIT ?").bind(projectId, VERSIONS_MOST).all<Row>()).results ?? [];
export const VERSIONS_MOST = 200;

export interface Version { id: string; /** When it stopped being the film, and when it became it: null for the first there was. */ till: number; from: number | null; sections: number; lines: number; /** About how long it was, as planned. */ secs: number; /** Its sections' names, in order. */ titles: string[] }
const talked = (m: string): boolean => m === "vo" || m === "words" || m === "sync";
/** Every version of a film before the one it is now, newest first. Those that lasted under a minute are steps on the way to the next, and are left out, but for the newest: it is what an undo goes back to. */
export async function versionsOf(db: D1Database, projectId: string): Promise<Version[]> {
  const rows = await rowsOf(db, projectId);
  return rows.flatMap((r, k) => {
    const from = rows[k + 1]?.created_at ?? null;
    if (k && from !== null && r.created_at - from < STEP_MS) return [];
    const p = parseFilmPlan(JSON.parse(r.was_plan)), blocks = p.sections.flatMap((s) => s.blocks);
    return [{ id: r.id, till: r.created_at, from, sections: p.sections.length, lines: blocks.filter((b) => talked(b.sound.mode)).length, secs: Math.round(blocks.reduce((n, b) => n + b.dur, 0)), titles: p.sections.map((s) => s.title) }];
  });
}
const STEP_MS = 60_000;

/** The changes from now back to a version, undone in order: which rules are on, and what moved. Null when there is no such version. */
async function undone(db: D1Database, projectId: string, id: string): Promise<{ plan: string; rules: SectionRule[]; on: Set<string>; moves: Array<[string, string]>; till: number } | null> {
  const rows = await rowsOf(db, projectId), stored = await getPlannedFilm(db, projectId), to = rows.findIndex((r) => r.id === id);
  if (to < 0 || !stored) return null;
  const rules = await getFilmRules(db, projectId, stored.acts.length), on = new Set(rules.filter((r) => r.on || r.held).map((r) => String(r.id)));
  let moves: Array<[string, string]> = [];
  for (const r of rows.slice(0, to + 1)) {
    for (const x of JSON.parse(r.came_on) as string[]) on.delete(x);
    for (const x of JSON.parse(r.went_off) as string[]) on.add(x);
    const back = JSON.parse(movesBack(r.moves)) as Array<[string, string]>, by = new Map(back), ends = new Set(moves.map((m) => m[1]));
    moves = [...moves.map(([a, b]): [string, string] => [a, by.get(b) ?? b]), ...back.filter(([a]) => !ends.has(a))];
  }
  /* Anything said since about a section that version doesn't have is about nothing in it. */
  const live = new Set(parseFilmPlan(JSON.parse(rows[to].was_plan)).sections.map((s) => s.id));
  for (const r of rules) if (on.has(String(r.id)) && r.declared) live.add(r.declared.id);
  for (const r of rules) if (!live.has(r.section)) on.delete(String(r.id));
  return { plan: rows[to].was_plan, rules, on, moves: moves.filter(([a, b]) => a !== b), till: rows[to].created_at };
}

/** A film as it was, to be read and not put back. */
export async function filmThen(db: D1Database, projectId: string, id: string): Promise<FilmNow | null> {
  const u = await undone(db, projectId, id);
  return u ? filmNow(db, projectId, parseFilmPlan(JSON.parse(u.plan)), { rules: u.rules.map((r) => { const { held: _h, ...x } = r; return { ...x, on: u.on.has(String(r.id)) }; }), till: u.till }) : null;
}

/** That version, the film again, with everything that was on it. `newest` is the newest change the page showed: a page left open while the film changed does nothing. */
export async function goBackTo(db: D1Database, projectId: string, id: string, newest: string, at = Date.now()): Promise<boolean> {
  const rows = await rowsOf(db, projectId), u = await undone(db, projectId, id), stored = await getPlannedFilm(db, projectId);
  if (!u || !stored || rows[0]?.id !== newest) return false;
  const then = (await filmThen(db, projectId, id))!;
  const off = u.rules.filter((r) => (r.on || r.held) && !u.on.has(String(r.id))).map((r) => String(r.id)), on = u.rules.filter((r) => !(r.on || r.held) && u.on.has(String(r.id))).map((r) => String(r.id));
  await db.batch([
    db.prepare("INSERT INTO film_scripts (id, project_id, script, was_plan, went_off, came_on, moves, aside, created_at) VALUES (?, ?, '', ?, ?, ?, ?, '[]', ?)").bind(ulid(at), projectId, JSON.stringify(stored), JSON.stringify(off), JSON.stringify(on), JSON.stringify(u.moves), at),
    db.prepare("UPDATE film_plans SET plan = ?, updated_at = ? WHERE project_id = ?").bind(u.plan, at, projectId),
    db.prepare("UPDATE film_rules SET active = 0 WHERE id IN (SELECT value FROM json_each(?))").bind(JSON.stringify(off)),
    db.prepare("UPDATE film_rules SET active = 1 WHERE id IN (SELECT value FROM json_each(?))").bind(JSON.stringify(on)),
  ]);
  /* A line that is in both can have had another clip put on it since, and the newest clip on a shot is the one it plays. The ones it had are put on again, over whatever came later. */
  const now = await filmNow(db, projectId, parseFilmPlan(JSON.parse(u.plan))), at_ = (c: FilmClip): string => `${c.ref.section}:${c.ref.i}`, on_ = (cs: FilmClip[], k: string): string => cs.filter((c) => at_(c) === k).map((c) => c.id).join();
  const later = [...new Set(now.clips.map(at_))].filter((k) => on_(now.clips, k) !== on_(then.clips, k)), put = then.clips.filter((c) => later.includes(at_(c))), none = now.clips.filter((c) => later.includes(at_(c)) && !put.some((x) => at_(x) === at_(c)));
  if (later.length)
    await db.batch([
      db.prepare("UPDATE film_clips SET off = 1 WHERE id IN (SELECT value FROM json_each(?))").bind(JSON.stringify(none.map((c) => c.id))),
      db.prepare(`INSERT INTO film_clips (id, project_id, ${COPIED.film_clips}) SELECT ?2 || m.key, c.project_id, ${COPIED.film_clips.split(", ").map((x) => (x === "created_at" ? "?3" : `c.${x}`)).join(", ")} FROM json_each(?1) m JOIN film_clips c ON c.id = m.value ORDER BY m.key`).bind(JSON.stringify(put.map((c) => c.id)), `${ulid(at + 1)}-`, at + 1),
    ]);
  return true;
}

/** What a film is made of that a copy has too, each with its columns but its id and whose it is. What was only ever about the one film (its talk, its renders, its history, what is being fetched for it) stays with it. */
export const COPIED: Record<string, string> = {
  film_clips: "section, block, r2_key, mime, dur_ms, off, created_at, source_id, start_ms, note, own_sound, credit, from_url, licence, reel_id, cut, crop, look, quiet, word_cut, face, light",
  film_takes: "section, block, r2_key, dur_ms, created_at, verdict, reason, words, measured_ms, mime, layout, voice, in_ms, out_ms, trim, turned",
  film_drawings: "section, block, state, drawing, why, model, created_at, picture, mime, maker, depth, depth_why, depth_at, look",
  film_scenes: "section, scene, pictures, about, made_by, off_at, created_at",
  film_layers: "name, r2_key, mime, dur_ms, off, created_at",
  film_music: "r2_key, mime, name, dur_ms, off, created_at, bpm, beat_s, tempo_none, tempo_why, tempo_at",
  film_wide_rules: "rule, on_, created_at, value",
  film_faces: "section, block, created_at",
  film_treatments: "body, why, made_by, created_at, agreed_at",
  film_pieces: "for_, section, block, name, code, fonts, through, off, created_at, span, series, places",
  film_link_checks: "url, state, result, created_at",
  /* A name kept out of a film is kept out of its copy. */
  film_name_hits: "name, r2_key, kind, from_s, till_s, unsure, places, tall, text, answer, created_at",
  material: "user_id, kind, words, who, note, url, title, from_s, to_s, part_of, r2_key, mime, created_at, off_at",
};
const COPIED_WHOLE: Record<string, string> = {
  film_drawn: "mark, r2_key, why, tries, created_at",
  film_points: "r2_key, spot, from_s, till_s, track, looked_at",
  film_cutouts: "r2_key, from_s, till_s, out_key, w, h, grid, made_at",
  film_names: "name, ways, created_at, off_at",
  film_name_looks: "name, r2_key, from_s, till_s, heard, error, at",
};
/** A film's own rows, over again under another project, as it is now or as it was in a version. The project is made already (src/library-ops.ts, duplicateProject). */
export async function copyFilm(db: D1Database, from: string, to: string, version: string | null = null, at = Date.now()): Promise<boolean> {
  const stored = await getPlannedFilm(db, from), u = version ? await undone(db, from, version) : null;
  if (!stored || (version && !u)) return false;
  const plan = u ? u.plan : JSON.stringify(stored), rules = u ? u.rules : await getFilmRules(db, from, stored.acts.length), on = u ? u.on : new Set(rules.filter((r) => r.on || r.held).map((r) => String(r.id)));
  /* An id here is its old one and the copy's, so what names another row (which take, which drawing) still names it. */
  const tail = `~${to.slice(-10)}`, id = `id || '${tail}'`;
  /* What Scout found and is on a shot is a link on it there, since his looking is this film's. */
  const now = version ? await filmThen(db, from, version) : await filmNow(db, from, parseFilmPlan(JSON.parse(plan)));
  const linked = new Set(rules.filter((r) => on.has(String(r.id)) && r.kind === "link").map((r) => `${r.section}:${r.block}`)), finds = (now?.finds ?? []).filter((f) => !f.yours && !linked.has(`${f.ref.section}:${f.ref.i}`)).map((f) => ({ kind: "link", section: f.ref.section, block: f.ref.i, link: { url: f.url, atS: f.startS, by: "scout", ...(f.title ? { title: f.title } : {}), ...(f.quote ? { said: f.quote } : {}) }, text: "What Scout found for it", at: f.at }));
  await db.batch([
    db.prepare("INSERT INTO film_plans (project_id, plan, updated_at) VALUES (?, ?, ?)").bind(to, plan, at),
    db.prepare(`INSERT INTO film_rules (id, project_id, rule, active, created_at)
      SELECT ${id}, ?2, CASE WHEN json_extract(rule, '$.take') IS NOT NULL THEN json_set(rule, '$.take', json_extract(rule, '$.take') || '${tail}') WHEN json_extract(rule, '$.drawing') IS NOT NULL THEN json_set(rule, '$.drawing', json_extract(rule, '$.drawing') || '${tail}') ELSE rule END,
        id IN (SELECT value FROM json_each(?3)), created_at FROM film_rules WHERE project_id = ?1 ORDER BY created_at, rowid`).bind(from, to, JSON.stringify([...on])),
    ...(finds.length ? [db.prepare(`INSERT INTO film_rules (id, project_id, rule, active, created_at) SELECT ?2 || m.key, ?3, json_remove(m.value, '$.at'), 1, json_extract(m.value, '$.at') FROM json_each(?1) m`).bind(JSON.stringify(finds), `${ulid(at)}-`, to)] : []),
    /* What was put on a shot after that version was for another. */
    ...Object.entries(COPIED).map(([t, cols]) => db.prepare(`INSERT INTO ${t} (id, project_id, ${cols}) SELECT ${id}, ?2, ${cols} FROM ${t} WHERE project_id = ?1 AND (?3 IS NULL OR created_at <= ?3) ORDER BY rowid`).bind(from, to, u && ["film_clips", "film_takes", "film_drawings", "film_pieces"].includes(t) ? u.till : null)),
    ...Object.entries(COPIED_WHOLE).map(([t, cols]) => db.prepare(`INSERT INTO ${t} (project_id, ${cols}) SELECT ?2, ${cols} FROM ${t} WHERE project_id = ?1`).bind(from, to)),
  ]);
  return true;
}
