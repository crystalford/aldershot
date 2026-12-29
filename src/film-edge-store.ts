/**
 * AN EDGE PULLED ON THE TIMELINE, DONE (src/film-edge.ts, decision 147): the
 * shot's part of the script with that edge where it was let go, put in as any
 * changed script is, and its file kept on it (src/film-same-file.ts).
 *
 * What is sent back is the part as it was and as it is, which is all that an
 * undo is: the one put where the other stands, wherever the shot has got to.
 */
import { gripOf, pulled, type EdgeShot, type Grip, type Pull } from "./film-edge.ts";
import { keepFiles } from "./film-same-file.ts";
import { ScriptError } from "./film-script.ts";
import { cutKey, quoteWords, readCut } from "./clip-words.ts";
import { toldStartMs, clipOf, clipSrc, isPhoto, setWordCut, type FilmClip } from "./film-clips.ts";
import type { BlockRef } from "./film-needs.ts";
import { sayAt } from "./film-takes.ts";
import type { PlayShot } from "./film-player.ts";
import { filmNow, getFilmPlan, type FilmNow } from "./film-store.ts";
import { swapIn } from "./film-swap-store.ts";
import { partsOf, redone } from "./film-write.ts";

/** The file on each of a shot's clips, in the order they play; null for one that isn't in. */
function clipsOn(clips: FilmClip[], ref: BlockRef): Array<FilmClip | null> {
  const mine = clips.filter((c) => c.ref.section === ref.section && c.ref.i === ref.i), many = Math.max(-1, ...mine.map((c) => c.cut ?? -1));
  return many < 0 ? [clipOf(clips, ref)] : Array.from({ length: many + 1 }, (_, k) => mine.filter((c) => c.cut === k).at(-1) ?? null);
}
/** Every shot as an edge is pulled on it: its part of the script, how it plays, and when its words are said. */
export function edgeShots(now: Pick<FilmNow, "film" | "rules" | "clips" | "takes">, playing: readonly PlayShot[]): Map<string, EdgeShot> {
  const parts = new Map(partsOf(now).map((p) => [`${p.section}:${p.i}`, p.text])), out = new Map<string, EdgeShot>();
  for (const play of playing) {
    const i = play.shot - 1, at = `${play.section}:${i}`, part = parts.get(at), b = now.film.sections.find((s) => s.id === play.section)?.blocks[i];
    if (!part || !b) continue;
    const clip = play.sound.mode === "sync" ? clipOf(now.clips, { section: play.section, i }) : null, take = play.sound.mode === "vo" && b.sound.status === "rec" ? now.takes.filter((t) => t.ref.section === play.section && t.ref.i === i).at(-1) : undefined;
    const on = clipsOn(now.clips, { section: play.section, i }).map((c) => c && { src: isPhoto(c) ? "" : clipSrc(c), from: toldStartMs(c) / 1000, ...(c.words || c.picked ? { lead: (c.fromMs - toldStartMs(c)) / 1000 } : {}), durS: c.durMs ? c.durMs / 1000 : null });
    out.set(at, { part, play, files: on, dur: b.readS ?? clip?.look?.stop ?? b.dur, heard: clip?.words?.heard?.map((s) => (s === null ? null : s - clip.fromMs / 1000)) ?? null, sayAt: take ? sayAt(take) : null });
  }
  return out;
}
/** What can be pulled, for the page. A film that leaves no room after what is said has nowhere for a picture to stay. */
export const gripsIn = (now: Pick<FilmNow, "film" | "rules" | "clips" | "takes"> & { wide?: { pace: boolean } }, playing: readonly PlayShot[]): Grip[] =>
  [...edgeShots(now, playing).values()].flatMap((x) => {
    const g = gripOf(x);
    if (g?.end?.holds && now.wide && !now.wide.pace) { if (g.words && x.play.sound.mode === "sync") g.end.most = g.end.len; else delete g.end; }
    return g && (g.end || g.start || g.joins || g.slides) ? [g] : [];
  });

/** The longest one shot's part of a script is, coming back from a page. */
export const PART_MAX = 20_000;
const shotRef = (at: string): BlockRef => ({ section: at.slice(0, at.lastIndexOf(":")), i: Number(at.slice(at.lastIndexOf(":") + 1)) });
const saidOn = (now: Pick<FilmNow, "film">, r: BlockRef): string => now.film.sections.find((s) => s.id === r.section)?.blocks[r.i]?.sound.said ?? "";

/**
 * WHERE ITS WORDS ARE IS KNOWN ALREADY. A quote with a word less is the same
 * words in the same file, and was looked for all over again: until it was
 * found, nothing on it could be pulled by a word, and the next pull was by the
 * second. What was found for these very words before is used, as an undo wants;
 * and with none, it is worked out from the words it had.
 */
async function wordsAgain(db: D1Database, projectId: string, before: { clip: FilmClip | null; said: string } | null, ref: BlockRef, when: number): Promise<void> {
  const was = before?.clip;
  if (!before || !was) return;
  const now = await filmNow(db, projectId, (await getFilmPlan(db, projectId))!), c = clipOf(now.clips, ref), said = saidOn(now, ref);
  if (!c || c.words || !said || c.key !== was.key) return;
  const stop = c.look?.stop ?? null, key = cutKey(said, c.fromMs, stop);
  const { results } = await db.prepare("SELECT word_cut FROM film_clips WHERE project_id = ? AND r2_key = ? AND word_cut IS NOT NULL ORDER BY created_at DESC").bind(projectId, c.key).all<{ word_cut: string }>();
  const cuts = (results ?? []).flatMap((r) => { const k = readCut(r.word_cut); return k ? [k] : []; }), had = cuts.find((k) => k.key === key && k.from === c.fromMs && k.stop === stop);
  /* Newer than the length the change gave the shot, or it would be taken to be somebody's own (src/film-store.ts, stillTrue). */
  if (had) { await setWordCut(db, projectId, c.id, { ...had, at: when }); return; }
  if (!was.words?.heard) return;
  const all = was.words.heard, words = quoteWords(said), old = quoteWords(before.said), a = old.findIndex((_, i) => words.every((w, k) => old[i + k] === w)), b = a + words.length;
  if (a < 0 || all.length !== old.length || typeof all[a] !== "number" || (b < all.length && typeof all[b] !== "number")) return;
  const end = was.look?.stop ? was.fromMs / 1000 + was.look.stop : null;
  await setWordCut(db, projectId, c.id, { key, from: c.fromMs, stop, at: when, in: a ? r3(all[a]! - 0.05) : r3(was.fromMs / 1000), out: b < all.length ? r3(all[b]! - 0.04) : end === null ? null : r3(end), ...(b < all.length || was.words.mid ? { mid: true as const } : {}), heard: all.slice(a, b) });
}
const r3 = (n: number): number => Math.round(n * 1000) / 1000;
export type Pulled = { did: "done"; /** The shot, and its part before and after. */ at: string; was: string; now: string } | { did: "same" | "gone" };

/** `at` is the shot as the page has it. `put` in place of a pull is an undo: the part it had, over the one it was given. */
export async function pullEdge(db: D1Database, project: { id: string; title: string | null }, at: string, o: { pull: Pull } | { find: string; put: string }, playingOf: (now: FilmNow) => PlayShot[], when = Date.now()): Promise<Pulled> {
  const plan = await getFilmPlan(db, project.id), now = plan && (await filmNow(db, project.id, plan)), x = now && edgeShots(now, playingOf(now)).get(at);
  if (!now) return { did: "gone" };
  const find = "pull" in o ? x?.part : o.find, text = "pull" in o ? x && pulled(x, o.pull) : o.put;
  if (!find) return { did: "gone" };
  if (!text) return { did: "same" };
  const script = redone(now, { do: "put", find, at, text });
  if (!script) return { did: "gone" };
  let seen;
  try { seen = await swapIn(db, project.id, script, project.title || "Untitled", when, true); }
  catch (e) { if (!(e instanceof ScriptError)) throw e; console.log(`[edge] ${project.id}: ${e.message}`); return { did: "same" }; }
  if (!seen) return { did: "gone" };
  const after = await filmNow(db, project.id, (await getFilmPlan(db, project.id))!), from = new Map(seen.swap.moves.map((m) => [m.to, m.from])), nowAt = seen.swap.moves.find((m) => m.from === at)?.to ?? at;
  await keepFiles(db, project.id, now, after, from, when + 2);
  await wordsAgain(db, project.id, x?.play.sound.mode === "sync" ? { clip: clipOf(now.clips, shotRef(at)), said: saidOn(now, shotRef(at)) } : null, shotRef(nowAt), when + 3);
  return { did: "done", at: nowAt, was: find, now: text };
}
