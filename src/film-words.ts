/**
 * A FILM'S CLIPS, CUT ON THEIR WORDS (decision 107).
 *
 * Which clips have words to be found in them, and finding them: the rest of
 * it, where a cut goes between two words, is src/clip-words.ts. A clip is
 * looked in once for the words and the times it has, whoever put it there
 * and however it came, so nothing that puts a clip on a shot has to remember
 * to ask: the film's page asks for whatever is left, and so does a clip
 * arriving from the person's own computer.
 *
 * On our own machine, the one that measures a recorded line. No model is
 * paid for and nobody is charged.
 */
import { alignQuotes, type QuoteAsked } from "./align-source.ts";
import { ANY, cutFor, cutKey, LOOK_AFTER_S, LOOK_BEFORE_S, LOOK_MOST_S, quoteWords, type KeptCut, type QuoteHeard } from "./clip-words.ts";
import type { Env } from "./env.ts";
import { clipOf, isPhoto, setWordCut, type FilmClip } from "./film-clips.ts";
import type { ComputedFilm } from "./film-plan.ts";
import { filmNow, getFilmPlan, type FilmNow } from "./film-store.ts";
import { createJob, latestJobFor } from "./jobs.ts";
import type { JobMessage } from "./queue.ts";

export interface ToFind { clip: FilmClip; words: string[]; key: string; /** What it was told: where in its file it starts, and how long it is on for. */ from: number; stop: number | null; asked: QuoteAsked; till: number }

/** The clips whose words haven't been looked for as they now stand, in the film's order. One that somebody only wants the sound of, with a line of the narrator's under it, has none to look for. */
export function toFind(film: ComputedFilm, clips: FilmClip[]): ToFind[] {
  return film.sections.flatMap((s) => s.blocks.flatMap((b, i) => {
    const c = b.sound.mode === "sync" && b.sound.said ? clipOf(clips, { section: s.id, i }) : null;
    if (!c || !c.ownSound || isPhoto(c)) return [];
    const words = quoteWords(b.sound.said!), from = c.words?.toldMs ?? c.fromMs, stop = c.words ? c.words.toldStop : c.look?.stop ?? null, key = cutKey(b.sound.said!, from, stop);
    /* One looked in before the words' own times were kept is looked in again, where something is to land on one of them. */
    const placed = Boolean(b.own?.over?.closer?.length || b.own?.over?.words?.some((w) => w.on) || b.own?.over?.marks?.some((w) => w.on) || b.own?.over?.them?.on);
    /* One told to be exactly there has nothing to be found but for what lands on a word of it. */
    if (c.look?.exact && !placed) return [];
    if (!words.some((w) => w !== ANY) || (c.lookedFor === key && !(placed && c.words && !c.words.heard && !c.words.guess))) return [];
    const at = from / 1000, till = at + (stop ?? b.dur), startMs = Math.round(Math.max(0, at - LOOK_BEFORE_S) * 1000);
    const endMs = Math.round(Math.min(till + LOOK_AFTER_S, startMs / 1000 + LOOK_MOST_S, c.durMs ? c.durMs / 1000 : Infinity) * 1000);
    return endMs - startMs < 500 ? [] : [{ clip: c, words, key, from, stop, till, asked: { startMs, endMs, words } }];
  }));
}

/** What the machine said of one, as it is kept on the clip. */
export function keptOf(t: ToFind, heard: QuoteHeard, now: number): KeptCut {
  const base = t.asked.startMs / 1000, cut = cutFor(heard, t.words, { in: t.from / 1000 - base, out: t.till - base }, Boolean(t.clip.look?.cutin || t.clip.look?.again)), on = (n: number): number => Math.round((n + base) * 1000) / 1000;
  return cut
    ? { key: t.key, from: t.from, stop: t.stop, at: now, in: cut.in === null ? null : on(cut.in), out: cut.out === null ? null : on(cut.out), ...(cut.mid ? { mid: true as const } : {}), heard: t.words.map((_, i) => { const w = heard.words[i]; return w ? on(w[0]) : null; }) }
    : { key: t.key, from: t.from, stop: t.stop, at: now, in: null, out: null, unheard: true };
}

/** How many one job looks in before it hands on to another, so none runs past what a queue allows. */
export const AT_ONCE = 12;
/** How long after a machine that didn't answer before it is asked again. */
const AGAIN_MS = 5 * 60_000, STUCK_MS = 25 * 60_000;

/** Ask for whatever is left to find in a film. One job at a time, and none while the machine is refusing. Answers whether one was sent. */
export async function askWords(db: D1Database, send: (m: JobMessage) => Promise<unknown>, userId: string, projectId: string, now: Pick<FilmNow, "film" | "clips">, at = Date.now()): Promise<boolean> {
  if (!toFind(now.film, now.clips).length) return false;
  const last = await latestJobFor(db, projectId, userId, ["words"]);
  if (last && ((last.state === "failed" && at - (last.finished_at ?? last.created_at) < AGAIN_MS) || ((last.state === "queued" || last.state === "running") && at - last.created_at < STUCK_MS))) return false;
  const job = await createJob(db, { user_id: userId, type: "words", ref_id: projectId });
  await send({ type: "film-words", jobId: job.id, userId, projectId });
  return true;
}

type Ask = (key: string, on: string, asked: QuoteAsked[]) => Promise<Array<QuoteHeard | null>>;
/** Look in the next few, and say how many are left. `ask` is the container call, passed in so a test can stand in for the machine. */
export async function runFilmWords(env: Pick<Env, "DB">, userId: string, projectId: string, ask: Ask = (k, on, a) => alignQuotes(env as Env, k, on, a), now = Date.now, onProgress: (done: number, of: number) => Promise<unknown> = async () => undefined): Promise<{ done: number; left: number }> {
  const own = await env.DB.prepare("SELECT id FROM v2_projects WHERE id = ? AND user_id = ? AND deleted_at IS NULL").bind(projectId, userId).first();
  const plan = own ? await getFilmPlan(env.DB, projectId) : null;
  if (!plan) return { done: 0, left: 0 };
  const film = await filmNow(env.DB, projectId, plan), all = toFind(film.film, film.clips), mine = all.slice(0, AT_ONCE);
  /* Two shots of one file are asked of it together: it is fetched once. */
  const files = new Map<string, ToFind[]>();
  for (const t of mine) files.set(t.clip.key, [...(files.get(t.clip.key) ?? []), t]);
  let done = 0, why: unknown = null;
  for (const [key, ts] of files) {
    try {
      const heard = await ask(key, `film-${projectId}`, ts.map((t) => t.asked));
      for (const [k, t] of ts.entries()) {
        /* One the machine couldn't read at all plays as it was told, and says so, rather than being asked of it for ever. */
        const h = heard[k];
        await setWordCut(env.DB, projectId, t.clip.id, h ? keptOf(t, h, now()) : { key: t.key, from: t.from, stop: t.stop, at: now(), in: null, out: null, unheard: true });
        done++;
      }
    } catch (e) {
      why = e;
    }
    await onProgress(done, mine.length);
  }
  if (!done && why) throw why;
  /* Files that failed while others were read are asked for again with the next. */
  return { done, left: all.length - done };
}
