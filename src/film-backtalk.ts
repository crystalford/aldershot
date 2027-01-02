/**
 * TALK BACK TO IT (decision 266). On the owner's list, 1 Jan 2027: talk back
 * to the clip, and that is the narration. He finds writing lines for a clip
 * hard, and has said why: a script makes him nitpick. What he does without
 * trying is answer the screen.
 *
 * So the clip plays, he stops it when he has something to say, says it, and
 * lets it go on. Each thing he said becomes a line, in his own recording, put
 * between the two halves of what was said to him, over the picture stopped
 * where he stopped it.
 *
 * WHERE THE CLIP IS CUT. He stops it a word or two late, as anybody does, so
 * the cut goes to the end of the sentence he had just heard where that is
 * close, and between two words where it isn't. Every word of theirs is still
 * there, in order (invariant 4): nobody is made to sound cut off by this.
 *
 * ONE RECORDING, stopped while the clip plays, so nothing of the clip is in
 * it and nobody needs headphones. What he said is listened to once, and each
 * line then goes through the same aligner as any take.
 */
import { partsOf } from "./film-write.ts";
import { clipOf } from "./film-clips.ts";
import { splitQuote, type CutAt } from "./film-gaps.ts";
import { quoteWords } from "./clip-words.ts";
import type { BlockRef } from "./film-needs.ts";
import { filmNow, getFilmPlan, type FilmNow } from "./film-store.ts";
import { ScriptError } from "./film-script.ts";
import { swapIn } from "./film-swap-store.ts";
import { withChanges } from "./turn-store.ts";
import type { Env } from "./env.ts";
import type { Ears } from "./film-straight-store.ts";
import type { HeardWord } from "./film-straight.ts";
import { addFilmTake } from "./film-takes.ts";
import { askTakes } from "./film-take-run.ts";
import { createJob, latestJobFor } from "./jobs.ts";
import type { JobMessage } from "./queue.ts";

/** One thing said: where the clip was stopped, in seconds into its file, and which part of the recording it is. */
export interface Remark { at: number; from: number; to: number }
export const REMARKS_MOST = 40;
export function remarksIn(raw: unknown): Remark[] {
  return (Array.isArray(raw) ? raw : []).slice(0, REMARKS_MOST).flatMap((x) => { const r = x as Partial<Remark> | null; return r && [r.at, r.from, r.to].every((n) => typeof n === "number" && Number.isFinite(n) && n >= 0) && r.to! - r.from! >= 0.3 ? [{ at: r.at!, from: r.from!, to: r.to! }] : []; }).sort((a, b) => a.from - b.from);
}

const SNAP_S = 1.8, AIR_S = 0.15;
/** Where a clip stopped at `at` is cut: after how many of its words, and where each half stops and starts. Null for before its first word or after its last. */
export function cutFor(heard: ReadonlyArray<number | null>, quote: string, quiet: ReadonlyArray<readonly [number, number]>, at: number): CutAt | "end" | null {
  const raw = quote.split(/\s+/).filter(Boolean), ends = new Set<number>();
  let n = 0;
  for (const w of raw) { n += quoteWords(w).length; if (/[.?!…]["”')]*$/.test(w)) ends.add(n); }
  const all = heard.length, startOf = (k: number): number | null => (k < all ? heard[k]! : null);
  let k = heard.findIndex((t) => t !== null && t > at - 0.05);
  if (k < 0) k = all;
  /* The sentence he had just heard the end of, or was about to. The last word's end is not known, so the end of it all is nearest when he was past its last word. */
  const near = [...ends].map((e) => ({ e, off: e >= all ? 0 : Math.abs((startOf(e) ?? 1e9) - at) })).filter((x) => (x.e >= all ? k >= all : x.off <= SNAP_S)).sort((a, b) => a.off - b.off)[0];
  if (near) k = near.e;
  if (k >= all) return "end";
  if (k < 1) return null;
  const go = startOf(k), was = startOf(k - 1);
  if (go === null || was === null) return null;
  const still = quiet.find(([a, z]) => a > was && z <= go + 0.12 && z - a > 2 * AIR_S);
  return still ? { words: k, stop: still[0] + AIR_S, go: still[1] - AIR_S } : { words: k, stop: go - 0.05, go: go - 0.05 };
}

const safe = (t: string): string => t.replace(/[[\]|]/g, " ").replace(/^\s*#+/, "").replace(/\s+/g, " ").trim();
/** The clip's part of the script with what he said back in it, in the order he said it. What can't go inside goes after it. */
export function answered(now: Pick<FilmNow, "film" | "rules" | "clips" | "finds">, ref: BlockRef, said: ReadonlyArray<{ at: number; text: string }>): { find: string; text: string; lines: string[] } | null {
  const b = now.film.sections.find((s) => s.id === ref.section)?.blocks[ref.i], c = clipOf(now.clips, ref), part = partsOf(now).find((p) => p.section === ref.section && p.i === ref.i)?.text, mine = said.map((s) => ({ ...s, text: safe(s.text) })).filter((s) => s.text);
  if (!b || !c?.ownSound || b.sound.mode !== "sync" || !part || !mine.length) return null;
  const quote = b.sound.under ?? b.sound.text, heard = c.words && !c.words.guess && c.words.heard?.length === quoteWords(quote).length ? c.words.heard : null, line = (t: string): string => `${t}\n[freeze]`;
  const after = new Map<number, string[]>(), cuts = new Map<number, CutAt>(), END = 1e6, put = (k: number, t: string): void => { after.set(k, [...(after.get(k) ?? []), t]); };
  for (const s of mine) { const at = heard ? cutFor(heard, quote, c.quiet ?? [], s.at) : "end"; if (at === null || at === "end") put(at === null ? 0 : END, s.text); else { cuts.set(at.words, at); put(at.words, s.text); } }
  const order = [...cuts.values()].sort((x, y) => x.words - y.words), got = order.length ? splitQuote(now, ref, order, false) : null;
  if (order.length && !got) return { find: part, text: [part, ...mine.map((s) => line(s.text))].join("\n\n"), lines: mine.map((s) => s.text) };
  const out: string[] = [], lines: string[] = [], say = (k: number, stopped: boolean): void => { for (const t of after.get(k) ?? []) { out.push(stopped ? line(t) : t); lines.push(t); } };
  say(0, false);
  (got?.pieces ?? [part]).forEach((p, i) => { out.push(p); if (order[i]) say(order[i]!.words, true); });
  say(END, true);
  return { find: part, text: out.join("\n\n"), lines };
}
/** The words of one remark, as they were said. */
export const wordsOf = (r: Remark, words: readonly HeardWord[]): HeardWord[] => words.filter((w) => { const m = (w.s + w.e) / 2; return m >= r.from - 0.1 && m <= r.to + 0.1; });
const sentence = (w: readonly HeardWord[]): string => { const t = w.map((x) => x.w.trim()).filter(Boolean).join(" ").replace(/\s+([,.;:!?])/g, "$1").trim(); return t ? t[0]!.toUpperCase() + t.slice(1) + (/[.?!…]$/.test(t) ? "" : ".") : ""; };

// ── kept, and done ────────────────────────────────────────────────────

export interface BackDone { lines: string[]; /** How many of his stops had nothing that could be heard. */ silent: number; play: number }
export interface Back { id: string; at: string; done: BackDone | null }
export async function keepBack(db: D1Database, r: { id: string; userId: string; projectId: string; at: string; key: string; said: readonly Remark[] }, now = Date.now()): Promise<void> {
  await db.prepare("INSERT INTO film_backtalk (id, user_id, project_id, at_ref, r2_key, said, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)").bind(r.id, r.userId, r.projectId, r.at, r.key, JSON.stringify(r.said), now).run();
}
export async function latestBack(db: D1Database, userId: string, projectId: string): Promise<Back | null> {
  const r = await db.prepare("SELECT id, at_ref, done FROM film_backtalk WHERE project_id = ? AND user_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 1").bind(projectId, userId).first<{ id: string; at_ref: string; done: string | null }>();
  return r ? { id: r.id, at: r.at_ref, done: r.done ? (JSON.parse(r.done) as BackDone) : null } : null;
}
export async function backGoing(db: D1Database, userId: string, projectId: string, at = Date.now()): Promise<{ going: boolean; error: string | null } | null> {
  const j = await latestJobFor(db, projectId, userId, ["backtalk"]);
  return j ? { going: (j.state === "queued" || j.state === "running") && at - j.created_at < 30 * 60_000, error: j.state === "failed" ? j.error ?? "" : null } : null;
}
export async function askBack(db: D1Database, send: (m: JobMessage) => Promise<unknown>, userId: string, projectId: string, backId: string): Promise<void> {
  const job = await createJob(db, { user_id: userId, type: "backtalk", ref_id: projectId });
  await send({ type: "film-backtalk", jobId: job.id, userId, projectId, backId });
}
/** Why nothing came of it, said to the person as it is. */
export class BackNothing extends Error {}

/** Listened to, put in the script, and each line given its own recording. */
export async function runBack(env: Pick<Env, "DB" | "MEDIA">, o: { userId: string; projectId: string; backId: string }, ears: Ears, send: (m: JobMessage) => Promise<unknown>, say: (pct: number, what: string) => Promise<unknown> = async () => undefined, clock = Date.now): Promise<BackDone> {
  const db = env.DB, row = await db.prepare("SELECT b.at_ref, b.r2_key, b.said, b.done, p.title FROM film_backtalk b JOIN v2_projects p ON p.id = b.project_id WHERE b.id = ? AND b.user_id = ? AND b.project_id = ? AND p.user_id = b.user_id AND p.deleted_at IS NULL").bind(o.backId, o.userId, o.projectId).first<{ at_ref: string; r2_key: string; said: string; done: string | null; title: string | null }>();
  if (!row) throw new Error("that recording isn't here any more");
  if (row.done) return JSON.parse(row.done) as BackDone;
  await say(8, "listening to what you said");
  const { words, secs } = await ears.listen(row.r2_key), remarks = remarksIn(JSON.parse(row.said)), heard = remarks.map((r) => ({ r, w: wordsOf(r, words) })), some = heard.filter((x) => sentence(x.w));
  if (!some.length) throw new BackNothing("Nobody could be heard in that recording, so nothing was changed.");
  const plan = await getFilmPlan(db, o.projectId), now = plan ? await filmNow(db, o.projectId, plan) : null, [section, i] = row.at_ref.split(":"), ref = { section: section!, i: Number(i) };
  const made = now ? answered(now, ref, some.map((x) => ({ at: x.r.at, text: sentence(x.w) }))) : null, script = now && made ? withChanges(now, [{ find: made.find, text: made.text }]) : null;
  if (!now || !made || !script) throw new BackNothing("The clip you talked back to has changed since, so nothing was put in.");
  await say(40, "putting it in the video");
  const swapped = await swapIn(db, o.projectId, script, row.title || "Untitled", clock(), true).catch((e) => { if (e instanceof ScriptError) throw new BackNothing(`It couldn't be put in: ${e.message}`); throw e; });
  if (!swapped) throw new BackNothing("It couldn't be put in the video, so nothing was changed.");
  /* Each line is found again by its words, after where the clip was: the numbers of the shots have moved. */
  const then = await filmNow(db, o.projectId, (await getFilmPlan(db, o.projectId))!), blocks = then.film.sections.flatMap((s) => s.blocks.map((b, k) => ({ ref: { section: s.id, i: k }, b })));
  let after = Math.max(-1, blocks.findIndex((x) => x.ref.section === ref.section && x.ref.i === ref.i) - 1), play = -1;
  for (const [n, x] of some.entries()) {
    const text = safe(sentence(x.w)), k = blocks.findIndex((y, at) => at > after && y.b.sound.mode === "vo" && y.b.sound.text.trim() === text);
    if (k < 0) continue;
    after = k;
    if (play < 0) play = blocks[k]!.b.startS;
    const first = x.w[0]!, last = x.w.at(-1)!, from = Math.max(0, Math.max(x.r.from - 0.05, first.s - 0.4)), to = Math.min(secs, Math.min(x.r.to + 0.05, last.e + 0.6)), key = `u/${o.userId}/films/${o.projectId}/back-${o.backId.toLowerCase()}-${n}.wav`;
    await env.MEDIA.put(key, await ears.cut(row.r2_key, from, to), { httpMetadata: { contentType: "audio/wav" } });
    await addFilmTake(db, { projectId: o.projectId, ref: blocks[k]!.ref, r2Key: key, durMs: Math.round((to - from) * 1000), mime: "audio/wav", heard: { in: Math.round((first.s - from) * 1000), out: Math.round((last.e - from) * 1000) } }, clock() + n);
    await say(50 + ((n + 1) / some.length) * 45, `put in ${n + 1} of ${some.length}`);
  }
  const done: BackDone = { lines: made.lines, silent: heard.length - some.length, play: Math.max(0, play) };
  await db.prepare("UPDATE film_backtalk SET done = ? WHERE id = ?").bind(JSON.stringify(done), o.backId).run();
  await askTakes(db, send, o.userId, (await filmNow(db, o.projectId, (await getFilmPlan(db, o.projectId))!)).takes);
  return done;
}
