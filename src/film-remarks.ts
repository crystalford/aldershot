/**
 * WATCHED THROUGH, AND TALKED BACK TO (decision 220). The film fills the
 * screen, and when something is wrong it is said there: the film stops, it is
 * typed or spoken, and the film goes on. At the end everything said is dealt
 * with at once.
 *
 * WHAT A RULE CAN READ IS DONE ("freeze him there", "take this out"), as it
 * is when it is typed under the film (src/film-edit-run.ts, quick). The rest
 * waits for Claude with the shot it was said on, where the other things they
 * have decided wait (src/turn-store.ts, answersFor). No model is asked here,
 * so it costs nothing, and nothing said is ever dropped.
 */
import { editFilm } from "./film-edit-run.ts";
import { filmNow, getFilmPlan } from "./film-store.ts";
import { partsOf } from "./film-write.ts";
import { ulid } from "./id.ts";

export interface Remark { /** The shot that was on, "section:index". */ at: string; /** Seconds into the film. */ s: number; text: string }
export const REMARKS_MOST = 60, REMARK_LETTERS = 600;
export const REMARK_ASK = "Said while watching it through";

export function readRemarks(v: unknown): Remark[] {
  return (Array.isArray(v) ? v : []).slice(0, REMARKS_MOST).flatMap((x) => {
    const r = x as Remark | null, text = typeof r?.text === "string" ? r.text.replace(/\s+/g, " ").trim().slice(0, REMARK_LETTERS) : "";
    return r && text && typeof r.at === "string" && /^[\w-]{1,60}:\d{1,4}$/.test(r.at) && typeof r.s === "number" && Number.isFinite(r.s) && r.s >= 0 ? [{ at: r.at, s: r.s, text }] : [];
  });
}

/** Each in turn: done, or kept for Claude. What one does can move the shots after it, so each is found by what it is and not by where it was. */
export async function takeRemarks(db: D1Database, userId: string, project: { id: string; title: string | null }, remarks: readonly Remark[], at = Date.now()): Promise<{ done: number; kept: number; says: string[] }> {
  const plan = await getFilmPlan(db, project.id);
  if (!plan) return { done: 0, kept: 0, says: [] };
  const was = new Map(partsOf(await filmNow(db, project.id, plan)).map((p) => [`${p.section}:${p.i}`, p.text])), out = { done: 0, kept: 0, says: [] as string[] };
  for (const [n, r] of remarks.entries()) {
    const parts = partsOf(await filmNow(db, project.id, (await getFilmPlan(db, project.id))!)), text = was.get(r.at), now = parts.find((p) => p.text === text) ?? parts.find((p) => `${p.section}:${p.i}` === r.at);
    const did = now ? await editFilm(db, { userId, project, said: r.text, at: `${now.section}:${now.i}`, quick: true }, at + n * 10) : null;
    if (did?.did) { out.done++; out.says.push(did.says); if (now) { const after = partsOf(await filmNow(db, project.id, (await getFilmPlan(db, project.id))!)).find((p) => `${p.section}:${p.i}` === `${now.section}:${now.i}`); if (after) was.set(r.at, after.text); } continue; }
    /* One it read and couldn't do is said, and goes to Claude too: it may know another way. */
    if (did) out.says.push(did.says);
    await db.prepare("INSERT INTO film_questions (id, project_id, by_, key, ask, why, spots, options, words, answered_at, created_at) VALUES (?, ?, 'claude', NULL, ?, '', ?, '[]', ?, ?, ?)").bind(ulid(at + n), project.id, REMARK_ASK, JSON.stringify(now ? [now.text] : []), r.text, at + n, at + n).run();
    out.kept++;
  }
  return out;
}
/** What came of it, in a sentence or two. */
export const remarksSay = (r: { done: number; kept: number }): string => [r.done ? `${r.done === 1 ? "One thing is" : `${r.done} things are`} done.` : "", r.kept ? `${r.kept === 1 ? "One is" : `${r.kept} are`} kept for Claude, for the next time you talk to it about this video.` : ""].filter(Boolean).join(" ");
