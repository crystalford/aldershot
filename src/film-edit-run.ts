/**
 * AN EDIT SAID UNDER THE FILM, DONE (src/film-edit.ts, decision 143): read by
 * rule where it can be, by a model where it can't, put in as one change of
 * script, and answered with what is different now.
 *
 * ONE CHANGE, HOWEVER MANY MOVES, so the script before it is one press away,
 * and the page plays each of them with an Undo of its own
 * (src/ui/pages/film-watch.ts).
 */
import { ownBrief } from "./own-style.ts";
import { isKept } from "./film-keep-shot.ts";
import { applyEdits, becauseOf, cantSays, editorEdits, editorSystem, editorUser, isEditorPass, editSystem, editUser, EDITS, EDIT_ROOM, EDIT_VERSION, editShots, ended, isUndo, quickEdit, quoted, readEdits, type Edit } from "./film-edit.ts";
import { filmChanges, watchFilm, watchScript, WATCH_MOST, type WatchFilm } from "./film-watch.ts";
import { ScriptError, scriptToFilm } from "./film-script.ts";
import { filmNow, getFilmPlan, type FilmNow } from "./film-store.ts";
import { putBack, scriptsBefore, swapIn } from "./film-swap-store.ts";
import { fromShelf, shelfOf, withKept } from "./shelf.ts";
import { callRouted } from "./breaker.ts";
import { resolveFor } from "./models.ts";
import { usageTokens } from "./grounding.ts";
import { meter } from "./usage.ts";
import type { Env } from "./env.ts";

export type AskEdit = (system: string, user: string) => Promise<unknown>;
export interface SaidEdit { /** What to say back. */ says: string; /** Something is different. */ did: boolean }

export const EDIT_SCHEMA = {
  type: "object",
  properties: {
    edits: { type: "array", items: { type: "object", properties: { shot: { type: "integer" }, do: { type: "string", enum: Object.keys(EDITS) }, text: { type: "string" }, on: { type: "string" }, after: { type: "integer" }, because: { type: "string" } }, required: ["shot", "do"] } },
    cant: { type: "string" },
  },
  required: ["edits"],
} as const;

/** The model, asked. Metered like every other call; what it costs is on the key that paid. */
export const askEdit = (env: Env, userId: string): AskEdit => async (system, user) => {
  const model = resolveFor("edit", env);
  const out = await callRouted(env, "edit", model, { system, user, maxTokens: EDIT_ROOM, schema: EDIT_SCHEMA as unknown as Record<string, unknown> }, { promptVersion: EDIT_VERSION });
  const used = usageTokens(out.raw);
  await meter(env.DB, { user_id: userId, job_type: "edit", tokens_in: used.tokensIn, tokens_out: used.tokensOut, provider: model.provider === "anthropic" ? "anthropic" : "workers-ai", outcome: "found" }).catch(() => undefined);
  return out.raw;
};

/** What is different, in the words the page plays it with. */
export function editSaid(was: WatchFilm, now: WatchFilm): string {
  const { steps } = filmChanges(was, now, WATCH_MOST), shots = new Map([...editShots(was), ...editShots(now)].map((s) => [s.k, s])), low = (t: string): string => t.charAt(0).toLowerCase() + t.slice(1);
  if (!steps.length) return "";
  const on = (k: string | null): string => { const w = k ? shots.get(k)?.words : ""; return w ? ` on ${quoted(w)}` : ""; };
  const line = (s: (typeof steps)[number]): string => (s.did === "changed" ? `${s.says}${on(s.now)}` : s.says);
  if (steps.length === 1) return `Done. ${ended(line(steps[0]))}`;
  return `Done. ${steps.length} things changed. ${ended(`${steps.slice(0, 3).map((s, i) => (i ? low(line(s)) : line(s))).join("; ")}${steps.length > 3 ? `, and ${steps.length - 3} more` : ""}`)}`;
}

export const EDIT_UNREAD = "I couldn’t read that one just now. Say it again in a moment, or say it plainer: “freeze him”, “run that back”, “cut this shot”.";

export const KEPT_SAYS = "You’ve kept that shot as it is, so I left it. Press “Let it change” on it first.";
export const EDITOR_NONE = "I went over it and there is nothing I would change.";

export interface EditIn { userId: string; project: { id: string; title: string | null }; said: string; /** The shot the player is on, as "section:index". */ at?: string | null; /** Only what can be read by rule. */ quick?: boolean; ask?: AskEdit | null; /** What was said just before, oldest first. */ before?: string[]; /** What the film's own checks say about its pictures, for an editor going over it (src/film-standing.ts). */ measured?: (now: FilmNow) => string[] }

/** Null when it isn't an edit this can read: the conversation answers it as it always has. */
export async function editFilm(db: D1Database, o: EditIn, now = Date.now()): Promise<SaidEdit | null> {
  const plan = await getFilmPlan(db, o.project.id);
  if (!plan) return null;
  const as = await filmNow(db, o.project.id, plan), film = watchFilm(as), n = film.shots.findIndex((s) => s.k === o.at) + 1, here = n || null;
  const after = async (): Promise<WatchFilm> => watchFilm(await filmNow(db, o.project.id, (await getFilmPlan(db, o.project.id))!));
  if (isUndo(o.said)) {
    if (!o.quick) return null;
    const last = (await scriptsBefore(db, o.project.id))[0];
    if (!last) return null;
    if (!last.script) return { says: "The last change is already put back.", did: false };
    if (!(await putBack(db, o.project.id, last.id, now))) return null;
    const what = editSaid(film, await after()).replace(/^Done\. /, "");
    return { says: `Put back.${what ? ` ${what}` : ""}`, did: true };
  }
  /* A film whose script already has something in it that can't be laid out takes no edit at all, and it isn't the edit's fault. */
  try { scriptToFilm({ script: watchScript(film), title: o.project.title || "Untitled" }); }
  catch (x) { if (!(x instanceof ScriptError)) throw x; if (o.quick && !quickEdit(o.said, film, here)) return null; return { says: `Something already in the video’s script has to be put right first. ${ended(x.message)}`, did: false }; }
  let edits: Edit[], refused = "";
  const editor = isEditorPass(o.said), quick = editor ? null : quickEdit(o.said, film, here);
  if (quick) edits = [quick];
  else if (o.quick || !o.ask) return null;
  else {
    const shelf = editor ? [] : (await shelfOf(db, o.userId)).map((k) => k.name);
    /* Said to be an edit and not read: said so, rather than answered as if it had been a question. */
    const own = await ownBrief(db, o.userId), told = own ? `\n\n${own}` : "";
    const raw = await (editor ? o.ask(editorSystem(), editorUser(film, o.measured?.(as) ?? []) + told) : o.ask(editSystem(), editUser(film, o.said, here, { shelf, before: o.before }) + told)).catch((x) => { console.log(`[edit] ${o.project.id}: ${x instanceof Error ? x.message : String(x)}`); return undefined; });
    if (raw === undefined) return { says: EDIT_UNREAD, did: false };
    const got = readEdits(raw, film.shots.length);
    if (editor) { if (!got) return { says: EDIT_UNREAD, did: false }; got.edits = editorEdits(got.edits); if (!got.edits.length) return { says: EDITOR_NONE, did: false }; }
    if (!got || (!got.edits.length && !got.cant)) return null;
    edits = got.edits; refused = got.cant;
  }
  /* What is asked for from the shelf, written out first: a name that isn't there is that move's problem alone. */
  const kept = new Map<string, string>(), missing: string[] = [];
  for (const e of edits) if (e.do === "kept" && e.text && !kept.has(e.text)) {
    try { kept.set(e.text, (await withKept(db, o.userId, `[kept: ${e.text}]`)).trim()); } catch (x) { if (!(x instanceof ScriptError)) throw x; missing.push(x.message); }
  }
  /* A shot they asked to keep is left alone, and said (src/film-keep-shot.ts). */
  const held = edits.filter((e) => isKept(film.shots[e.shot - 1]?.t ?? ""));
  if (held.length) missing.push(KEPT_SAYS);
  const doable = edits.filter((e) => !held.includes(e) && (e.do !== "kept" || kept.has(e.text ?? "")));
  const done = applyEdits(film, doable, o.project.title || "Untitled", (s) => s.replace(/\[kept: ([^\]]*)\]/g, (all, name: string) => { for (const [k, cue] of kept) if (k.replace(/[[\]|]/g, " ").replace(/["“”]/g, "'").replace(/\s+/g, " ").trim() === name) return cue; return all; }));
  const all = editShots(film), cant = [...done.cant.map((c) => cantSays(c.edit, c.why, all[c.edit.shot - 1]?.words)), ...missing].slice(0, 3);
  let says = "";
  if (done.did.length) {
    if (!(await swapIn(db, o.project.id, done.script, o.project.title || "Untitled", now, true))) return null;
    if (kept.size) await fromShelf(db, o.userId, o.project.id, await filmNow(db, o.project.id, (await getFilmPlan(db, o.project.id))!), now + 1);
    if (editor) await db.prepare("UPDATE film_scripts SET because = ? WHERE id = (SELECT id FROM film_scripts WHERE project_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 1)").bind(JSON.stringify(becauseOf(film, done.did)), o.project.id).run();
    /* Measured, never taken on trust: a move that changed nothing isn't said to have (invariant 2). */
    says = editSaid(film, await after());
  }
  const rest = [...cant, ...(!edits.length && refused ? [refused] : [])].join(" ");
  if (editor) return says ? { says: `${says} Each one plays back with why, and you can undo any of them.`, did: true } : { says: EDITOR_NONE, did: false };
  if (!says) return { says: rest || "That didn’t change anything. The video was already like that.", did: false };
  return { says: `${says}${rest ? ` ${rest}` : ""}`, did: true };
}
