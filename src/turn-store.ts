/** What has been asked and answered about a film, and doing what an answer says (src/turn.ts, decision 214). */
import { withoutGaps } from "./film-gaps.ts";
import { applyEdits, SAY_MOST } from "./film-edit.ts";
import { editSaid } from "./film-edit-run.ts";
import { ScriptError, scriptToFilm } from "./film-script.ts";
import { filmNow, getFilmPlan, type FilmNow } from "./film-store.ts";
import { putBack, scriptsBefore, swapIn } from "./film-swap-store.ts";
import { watchFilm } from "./film-watch.ts";
import { filmScript, partsOf } from "./film-write.ts";
import type { PictureFinding } from "./film-picture-lints.ts";
import { bestOf, checkQuestions, keyer, QUESTIONS_MOST, type TurnChange, type TurnOption, type TurnQuestion } from "./turn.ts";
import { ulid } from "./id.ts";

interface Row { id: string; by_: string; key: string | null; ask: string; why: string; spots: string; options: string; pick: number | null; words: string | null; answered_at: number | null; script_id: string | null; done_at: number | null; created_at: number }
const COLS = "id, by_, key, ask, why, spots, options, pick, words, answered_at, script_id, done_at, created_at";
export interface Answered { id: string; ask: string; /** What was chosen, or said instead. */ answer: string; how: "picked" | "said"; by: "claude" | "check"; at: number; /** It is on the film already. */ done: boolean; /** What it is about, as the shot's part of the script was when it was asked. */ about: string[] }

/** The checks' questions that were answered, by key: not asked again, and for one that was left, not found again (src/film-picture-lints.ts). */
export async function settledKeys(db: D1Database, projectId: string): Promise<{ asked: Set<string>; left: Set<string> }> {
  const { results } = await db.prepare("SELECT key, options, pick FROM film_questions WHERE project_id = ? AND by_ = 'check' AND answered_at IS NOT NULL AND off_at IS NULL").bind(projectId).all<{ key: string; options: string; pick: number | null }>();
  const asked = new Set<string>(), left = new Set<string>();
  for (const r of results ?? []) { asked.add(r.key); if (r.pick !== null && (JSON.parse(r.options) as TurnOption[])[r.pick]?.leave) left.add(r.key); }
  return { asked, left };
}
/** For the checks: has this been looked at and left as it is? */
export const leftIn = (now: Pick<FilmNow, "film" | "rules">, left: ReadonlySet<string>): ((kind: string, x: { ref: string; was?: string }) => boolean) => {
  if (!left.size) return () => false;
  const key = keyer(now);
  return (kind, x) => left.has(key(kind, x));
};

/** Everything there is to decide: what Claude asked first, oldest first, and then what the checks found. */
export async function questionsNow(db: D1Database, projectId: string, now: FilmNow, findings: readonly PictureFinding[], asked: ReadonlySet<string>): Promise<TurnQuestion[]> {
  const { results } = await db.prepare(`SELECT ${COLS} FROM film_questions WHERE project_id = ? AND by_ = 'claude' AND answered_at IS NULL AND off_at IS NULL ORDER BY created_at, rowid`).bind(projectId).all<Row>();
  const at = new Map(partsOf(now).map((p) => [p.text, `${p.section}:${p.i}`]));
  const claude = (results ?? []).map((r): TurnQuestion => ({ id: r.id, by: "claude", ask: r.ask, why: r.why, refs: (JSON.parse(r.spots) as string[]).flatMap((t) => at.get(t) ?? []), options: JSON.parse(r.options) as TurnOption[] }));
  if (!findings.length) return claude;
  const film = watchFilm(now), n = new Map(film.shots.map((s, i) => [s.k, i + 1]));
  const can = (ref: string, e: NonNullable<TurnOption["edit"]>): boolean => { try { return applyEdits(film, [{ shot: n.get(ref) ?? 0, ...e }]).did.length > 0; } catch { return false; } };
  return [...claude, ...checkQuestions(findings, keyer(now), can, (at) => { const [section, i] = at.split(":"), w = withoutGaps(now, { section: section!, i: Number(i) }); return w ? { find: w.find, text: w.text } : null; }).filter((q) => !asked.has(q.id)).slice(0, QUESTIONS_MOST)];
}

/** A script with some shots' parts put another way, or null where one of them isn't there any more. */
export function withChanges(now: Pick<FilmNow, "film" | "rules" | "wide">, changes: readonly TurnChange[]): string | null {
  const was = `\n\n${filmScript(now)}\n\n`, found: Array<{ at: number; end: number; text: string }> = [];
  /* All of them found in the script as it is, before any is put in: a shot that moves is one shot's old words in another's place, and would be found there. */
  for (const c of changes) {
    let k = was.indexOf(`\n\n${c.find}\n\n`);
    while (k >= 0 && found.some((f) => f.at === k + 2)) k = was.indexOf(`\n\n${c.find}\n\n`, k + 1);
    if (k < 0) return null;
    found.push({ at: k + 2, end: k + 2 + c.find.length, text: c.text.trim() });
  }
  return found.sort((a, b) => b.at - a.at).reduce((t, f) => t.slice(0, f.at) + f.text + t.slice(f.end), was).replace(/\n{3,}/g, "\n\n").trim();
}

/** Asked by a chat. The changes are tried against what reads a script first: a choice that can't be made isn't offered. */
export async function askTurn(db: D1Database, project: { id: string; title: string | null }, q: { ask: string; why: string; spots: string[]; options: TurnOption[] }, now: FilmNow, at = Date.now()): Promise<{ id: string } | { problem: string }> {
  const open = (await db.prepare("SELECT COUNT(*) AS n FROM film_questions WHERE project_id = ? AND by_ = 'claude' AND answered_at IS NULL AND off_at IS NULL").bind(project.id).first<{ n: number }>())?.n ?? 0;
  if (open >= QUESTIONS_MOST) return { problem: `${open} questions are waiting already. Let them answer some first.` };
  for (const o of q.options) if (o.changes?.length) {
    const script = withChanges(now, o.changes);
    if (!script) return { problem: `“${o.label}” changes a shot that isn't there.` };
    try { scriptToFilm({ script, title: project.title || "Untitled" }); } catch (e) { if (!(e instanceof ScriptError)) throw e; return { problem: `“${o.label}” can't be made: ${e.message}` }; }
  }
  const id = ulid(at);
  await db.prepare("INSERT INTO film_questions (id, project_id, by_, key, ask, why, spots, options, created_at) VALUES (?, ?, 'claude', NULL, ?, ?, ?, ?, ?)").bind(id, project.id, q.ask, q.why, JSON.stringify(q.spots), JSON.stringify(q.options), at).run();
  return { id };
}

export interface Answer { /** Which option, or "decide" for the recommended one, or null with something said instead. */ pick: number | "decide" | null; say?: string }
export interface AnswerDone { id: string; /** It is on the film, and can be undone. */ did: boolean; href?: string }

/** Answered. What the choice can do is done now, as one change of the script; the rest is kept for Claude. Null where the question isn't open. */
export async function answerTurn(db: D1Database, project: { id: string; title: string | null }, q: TurnQuestion | undefined, a: Answer, at = Date.now()): Promise<AnswerDone | null> {
  if (!q) return null;
  const said = (a.say ?? "").replace(/\s+/g, " ").trim().slice(0, SAY_MOST), pick = a.pick === "decide" ? bestOf(q.options) : a.pick, o = pick === null ? null : q.options[pick];
  if (!o && !said) return null;
  if (o?.href) return { id: q.id, did: false, href: o.href };
  const plan = await getFilmPlan(db, project.id);
  if (!plan) return null;
  const now = await filmNow(db, project.id, plan), was = watchFilm(now), parts = new Map(partsOf(now).map((p) => [`${p.section}:${p.i}`, p.text]));
  let script: string | null = null, did = false;
  if (o?.changes?.length) script = withChanges(now, o.changes);
  else if (o?.edit) { const done = applyEdits(was, [{ shot: was.shots.findIndex((s) => s.k === q.refs.at(-1)) + 1, ...o.edit }], project.title || "Untitled"); script = done.did.length ? done.script : null; }
  if (script) {
    const swapped = await swapIn(db, project.id, script, project.title || "Untitled", at, true).catch((e) => { if (e instanceof ScriptError) return null; throw e; });
    /* Measured, and never taken on trust (invariant 2). */
    if (swapped) did = Boolean(editSaid(was, watchFilm(await filmNow(db, project.id, (await getFilmPlan(db, project.id))!))));
  }
  const changes = Boolean(o?.changes?.length || o?.edit), left = Boolean(o?.leave), done = did || left || Boolean(o && !changes && !o.tell && q.by === "check");
  const newest = did ? (await scriptsBefore(db, project.id))[0]?.id ?? null : null;
  const spots = JSON.stringify(q.refs.flatMap((r) => parts.get(r) ?? []));
  if (q.by === "claude") {
    const r = await db.prepare("UPDATE film_questions SET pick = ?, words = ?, answered_at = ?, script_id = ?, done_at = ? WHERE id = ? AND project_id = ? AND answered_at IS NULL").bind(pick, said || null, at, newest, done ? at : null, q.id, project.id).run();
    return r.meta?.changes ? { id: q.id, did } : null;
  }
  const id = ulid(at);
  await db.prepare("INSERT INTO film_questions (id, project_id, by_, key, ask, why, spots, options, pick, words, answered_at, script_id, done_at, created_at) VALUES (?, ?, 'check', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)").bind(id, project.id, q.id, q.ask, q.why, spots, JSON.stringify(q.options), pick, said || null, at, newest, done ? at : null, at).run();
  return { id, did };
}

/** What an answer came to, for the page it comes back to: read from what was kept. */
export async function answerSays(db: D1Database, projectId: string, id: string): Promise<{ id: string; says: string } | null> {
  const r = await db.prepare(`SELECT ${COLS} FROM film_questions WHERE id = ? AND project_id = ? AND answered_at IS NOT NULL AND off_at IS NULL`).bind(id, projectId).first<Row>();
  if (!r) return null;
  const o = r.pick === null ? null : (JSON.parse(r.options) as TurnOption[])[r.pick], chose = o ? `“${o.label}”` : "What you said";
  return { id, says: r.script_id ? `${chose}: done, and it’s in the video.` : o?.leave || r.done_at ? `${chose}: it stays as it is.` : `${chose} is kept for Claude, for the next time you talk to it about this video.` };
}

/** An answer taken back: what it did to the film with it, where nothing has been done to the film since. */
export async function unanswer(db: D1Database, projectId: string, id: string, at = Date.now()): Promise<"done" | "moved" | "gone"> {
  const r = await db.prepare(`SELECT ${COLS} FROM film_questions WHERE id = ? AND project_id = ? AND answered_at IS NOT NULL AND off_at IS NULL`).bind(id, projectId).first<Row>();
  if (!r) return "gone";
  /* Put back only while it is the newest change: that is putBack's own rule. */
  if (r.script_id && !(await putBack(db, projectId, r.script_id, at))) return "moved";
  await db.prepare(r.by_ === "claude" ? "UPDATE film_questions SET pick = NULL, words = NULL, answered_at = NULL, script_id = NULL, done_at = NULL WHERE id = ?1 AND ?2 > 0" : "UPDATE film_questions SET off_at = ?2 WHERE id = ?1").bind(id, at).run();
  return "done";
}

/** What they answered and Claude hasn't dealt with yet, oldest first. */
export async function answersFor(db: D1Database, projectId: string): Promise<Answered[]> {
  const { results } = await db.prepare(`SELECT ${COLS} FROM film_questions WHERE project_id = ? AND answered_at IS NOT NULL AND off_at IS NULL AND told_at IS NULL AND (by_ = 'claude' OR done_at IS NULL) ORDER BY answered_at, rowid`).bind(projectId).all<Row>();
  return (results ?? []).map((r) => {
    const o = r.pick === null ? null : (JSON.parse(r.options) as TurnOption[])[r.pick];
    return { id: r.id, ask: r.ask, answer: [o?.label, r.words].filter(Boolean).join(". "), how: o ? "picked" : "said", by: r.by_ as "claude" | "check", at: r.answered_at!, done: r.done_at !== null, about: JSON.parse(r.spots) as string[] };
  });
}
export async function answersTold(db: D1Database, projectId: string, ids: readonly string[], at = Date.now()): Promise<number> {
  return Number((await db.prepare("UPDATE film_questions SET told_at = ? WHERE project_id = ? AND answered_at IS NOT NULL AND told_at IS NULL AND id IN (SELECT value FROM json_each(?))").bind(at, projectId, JSON.stringify(ids)).run()).meta?.changes ?? 0);
}
/* The newest recording of a line, that nobody has heard and kept (src/film-redo.ts): one a chat asked for again, and one whose words Aldershot couldn't match. */
const NEWEST = "NOT EXISTS (SELECT 1 FROM film_takes u WHERE u.project_id = t.project_id AND u.section = t.section AND u.block = t.block AND u.created_at > t.created_at) AND NOT EXISTS (SELECT 1 FROM film_redos f WHERE f.r2_key = t.r2_key AND f.by_ = 'person' AND f.off_at IS NULL)";
const REDO_ASKED = `film_redos q ON q.project_id = p.id AND q.by_ = 'claude' AND q.off_at IS NULL JOIN film_takes t ON t.project_id = p.id AND t.r2_key = q.r2_key AND ${NEWEST}`;
const REDO_FOUND = `film_takes t ON t.project_id = p.id AND t.verdict IN ('drifted', 'unclear') AND t.voice IS NULL AND ${NEWEST}`;
const REDO_LOUD = `film_sounds q ON q.project_id = p.id AND q.part = 'loud' AND q.lufs >= 20 JOIN film_takes t ON t.project_id = p.id AND t.r2_key = q.r2_key AND t.voice IS NULL AND ${NEWEST}`;
/** The person's projects with something Claude asked, or changed, still waiting: for their cards. */
export async function turnsWaiting(db: D1Database, userId: string): Promise<Set<string>> {
  const all = await Promise.all(["film_questions q ON q.project_id = p.id AND q.by_ = 'claude' AND q.answered_at IS NULL AND q.off_at IS NULL", "film_sets q ON q.project_id = p.id AND q.settled_at IS NULL", REDO_ASKED, REDO_FOUND, REDO_LOUD].map((j) => db.prepare(`SELECT DISTINCT p.id AS id FROM v2_projects p JOIN ${j} WHERE p.user_id = ?`).bind(userId).all<{ id: string }>()));
  return new Set(all.flatMap((a) => a.results ?? []).map((r) => r.id));
}
