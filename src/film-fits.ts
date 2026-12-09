/**
 * FOOTAGE THAT FITS AN EMPTY SHOT, BY MEANING.
 *
 * `footageFits` (src/film-clips.ts) counts the words a moment shares with a
 * shot. That finds "the kettle was in a box marked books" for a shot about a
 * kettle in a box, and misses the moment that says the same thing in other
 * words. The library already has every moment in a vector index (src/
 * embeddings.ts); this asks it, for each empty shot a clip could fill, for
 * the moment nearest in meaning to what the shot shows and says.
 *
 * LOOKED UP ONCE, THEN KEPT. A lookup is a model call and an index query,
 * and To do is opened often. So each shot's answer is kept (film_fits_meant)
 * with the words it was asked with and when; it is asked again only when
 * the shot's words have changed or footage has been laid down since. A shot
 * with nothing near enough keeps that answer too. At most `MEANT_SHOTS` are
 * asked in one opening; the rest wait for the next.
 *
 * NEAR ENOUGH is a number (`MEANT_NEAR`) that decides whether to say
 * anything, and never reaches a person (invariant 3). It has not been set
 * against a labelled set — there isn't one yet (12-DEFERRED) — so it is
 * strict on purpose: a fit said unasked that is wrong costs more than one
 * not said, and the shot's own page still offers its matches.
 *
 * WHEN THE MACHINES DON'T ANSWER — no index on this machine, the embedder
 * down — nothing is kept and nothing is said: what was kept before is still
 * shown, and words still match. Never an error on the page.
 */
import type { Env } from "./env.ts";
import type { ComputedFilm } from "./film-plan.ts";
import { arrivedSays, CLIP_KINDS, CLIP_POOL, clipOf, FIT_CHOICES, firstOf, fitRefusals, fitsSeenAt, footageFits, newFits, type ClipMoment, type FilmClip, type Refused } from "./film-clips.ts";
import { pictureNeed } from "./film-needs.ts";
import { embed } from "./embeddings.ts";
import { listMoments, momentsByIds } from "./library.ts";
import { filmNow, getFilmPlan } from "./film-store.ts";

/** Cosine nearness a moment needs before it is offered unasked. Not shown to anyone. */
export const MEANT_NEAR = 0.68;
/** Shots asked about in one opening of To do. */
export const MEANT_SHOTS = 24;

/** The film's empty shots a clip could fill, with the words each is looked for with. */
export function openShots(film: ComputedFilm, clips: FilmClip[]): Array<{ at: string; said: string }> {
  const out: Array<{ at: string; said: string }> = [];
  for (const s of film.sections)
    s.blocks.forEach((b, i) => {
      if (!CLIP_KINDS.includes(b.picture.kind) || pictureNeed(b) !== "empty") return;
      if (clipOf(clips, { section: s.id, i })) return;
      out.push({ at: `${s.id}:${i}`, said: `${b.picture.what} ${b.sound.text ?? ""}`.replace(/\s+/g, " ").trim() });
    });
  return out;
}

interface Near { id: string; score: number }
export interface MeantDeps {
  embed: (env: Env, texts: string[]) => Promise<number[][] | null>;
  /** The nearest moments of this person's to a vector, nearest first: each one's id and how near. One, a list, or null when there is none. */
  nearest: (env: Env, userId: string, vector: number[]) => Promise<Near | Near[] | null>;
}

const REAL: MeantDeps = {
  embed,
  nearest: async (env, userId, vector) => {
    if (!env.VECTORIZE) throw new Error("no index");
    const got = await env.VECTORIZE.query(vector, { topK: FIT_CHOICES, filter: { user_id: userId } });
    return (got.matches ?? []).map((m) => ({ id: m.id, score: Number(m.score) }));
  },
};

/**
 * The moments nearest in meaning to each of the film's empty shots, nearest
 * first, keyed "section:index": up to `FIT_CHOICES`, every one of them near
 * enough by itself. Asks only about shots whose kept answer is stale.
 */
export async function meantChoices(env: Env, userId: string, projectId: string, film: ComputedFilm, clips: FilmClip[], now = Date.now(), deps: MeantDeps = REAL): Promise<Map<string, ClipMoment[]>> {
  const open = openShots(film, clips);
  const out = new Map<string, ClipMoment[]>();
  if (!open.length) return out;
  type Kept = { shot: string; said: string; clip_id: string | null; more: string | null; at: number };
  const { results } = await env.DB.prepare("SELECT shot, said, clip_id, more, at FROM film_fits_meant WHERE project_id = ?").bind(projectId).all<Kept>();
  const kept = new Map((results ?? []).map((r) => [r.shot, r]));
  const newest = await env.DB.prepare("SELECT MAX(created_at) AS t FROM v2_clips WHERE user_id = ? AND deleted_at IS NULL").bind(userId).first<{ t: number | null }>();
  const arrived = Number(newest?.t ?? 0);
  const stale = open.filter((o) => { const k = kept.get(o.at); return !k || k.said !== o.said || arrived > Number(k.at); }).slice(0, MEANT_SHOTS);

  if (stale.length && arrived > 0) {
    try {
      const vectors = await deps.embed(env, stale.map((o) => o.said));
      if (vectors && vectors.length === stale.length) {
        const found = await Promise.all(stale.map((_, i) => deps.nearest(env, userId, vectors[i])));
        const put = env.DB.prepare("INSERT INTO film_fits_meant (project_id, shot, said, clip_id, more, at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(project_id, shot) DO UPDATE SET said = excluded.said, clip_id = excluded.clip_id, more = excluded.more, at = excluded.at");
        for (let i = 0; i < stale.length; i++) {
          const got = found[i];
          /* Each one has to be near enough by itself: the second nearest thing in a library is not a second choice unless it is also near. */
          const near = (Array.isArray(got) ? got : got ? [got] : []).filter((x) => x.score >= MEANT_NEAR).sort((a, b) => b.score - a.score).slice(0, FIT_CHOICES).map((x) => x.id);
          const more = near.length > 1 ? JSON.stringify(near.slice(1)) : null;
          await put.bind(projectId, stale[i].at, stale[i].said, near[0] ?? null, more, now).run();
          kept.set(stale[i].at, { shot: stale[i].at, said: stale[i].said, clip_id: near[0] ?? null, more, at: now });
        }
      }
    } catch (err) {
      /* Logged, not shown: the page says less, and somebody can find out why. */
      console.log(`[fits] ${projectId}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  /* What is kept, for the shots still open and still asked in the same words. A moment since deleted isn't in the library's answer, and so isn't offered. */
  const idsOf = (k: Kept): string[] => {
    if (!k.clip_id) return [];
    let more: unknown = [];
    try { more = k.more ? JSON.parse(k.more) : []; } catch { more = []; }
    return [k.clip_id, ...(Array.isArray(more) ? more.filter((x): x is string => typeof x === "string") : [])];
  };
  const want = open.map((o) => ({ o, k: kept.get(o.at) })).filter((x) => x.k && x.k.clip_id && x.k.said === x.o.said);
  if (!want.length) return out;
  const moments = await momentsByIds(env.DB, userId, [...new Set(want.flatMap((x) => idsOf(x.k!)))]);
  const byId = new Map(moments.map((m) => [m.id, m]));
  for (const x of want) {
    const list = idsOf(x.k!).map((id) => byId.get(id)).filter((m): m is NonNullable<typeof m> => !!m)
      .map((m) => ({ id: m.id, source_id: m.source_id, source_title: m.source_title, start_ms: m.start_ms, end_ms: m.end_ms, quote: m.quote, created_at: m.created_at }));
    if (list.length) out.set(x.o.at, list);
  }
  return out;
}
/** The nearest one for each shot. */
export async function meantFits(env: Env, userId: string, projectId: string, film: ComputedFilm, clips: FilmClip[], now = Date.now(), deps: MeantDeps = REAL): Promise<Map<string, ClipMoment>> {
  return firstOf(await meantChoices(env, userId, projectId, film, clips, now, deps));
}

/**
 * A shot's choices, both kinds as one list: the moments near in meaning
 * first, then the ones that share its words, no moment twice, none the
 * person refused for that shot, `FIT_CHOICES` at most.
 */
export function fitChoices(meant: ReadonlyMap<string, ClipMoment[]>, worded: ReadonlyMap<string, ClipMoment[]>, refused: Refused = new Map(), n = FIT_CHOICES): Map<string, ClipMoment[]> {
  const out = new Map<string, ClipMoment[]>();
  for (const at of new Set([...meant.keys(), ...worded.keys()])) {
    const no = refused.get(at);
    const seen = new Set<string>();
    const list = [...(meant.get(at) ?? []), ...(worded.get(at) ?? [])].filter((m) => !no?.has(m.id) && !seen.has(m.id) && !!seen.add(m.id)).slice(0, n);
    if (list.length) out.set(at, list);
  }
  return out;
}

/** Both kinds of fit as one: the moment nearest in meaning where there is one, the one that shares the shot's words where there isn't. */
export function allFits(meant: ReadonlyMap<string, ClipMoment>, worded: ReadonlyMap<string, ClipMoment>, refused: Refused = new Map()): Map<string, ClipMoment> {
  const out = new Map(worded);
  /* A moment the person said isn't the shot's doesn't win it by meaning either (src/film-clips.ts, "Not this"). */
  for (const [at, m] of meant) if (!refused.get(at)?.has(m.id)) out.set(at, m);
  return out;
}

/** Films looked at each time footage is read: the ones most lately worked on. */
export const CHECKED_FILMS = 12;

/**
 * FOOTAGE HAS JUST BEEN READ: LOOK AT IT AGAINST EVERY FILM. The collector's
 * other half. `meantFits` and `footageFits` answer when a film's To do is
 * opened; this runs when a video finishes being read, for the person's
 * films, and writes what it found where a person who isn't in the film will
 * see it: the film's row in the projects menu ("New footage fits 2 empty
 * shots.", the film page's own sentence). A film it has nothing new for has
 * its line cleared. Opening that film's To do clears it too.
 *
 * Says how many films it wrote a line on. One film failing doesn't stop
 * the others, and none of it can fail the read that called it.
 */
export async function checkFilms(env: Env, userId: string, now = Date.now(), deps: MeantDeps = REAL): Promise<number> {
  return (await checkFilmsNew(env, userId, now, deps)).said;
}
/** The same check, saying also how many films' lines CHANGED to say footage fits: what is news, as against what was already said (src/arrival-mail.ts sends only on news). */
export async function checkFilmsNew(env: Env, userId: string, now = Date.now(), deps: MeantDeps = REAL): Promise<{ said: number; fresh: number }> {
  const { results } = await env.DB
    .prepare(
      `SELECT p.id, p.created_at, p.next_action FROM v2_projects p
        WHERE p.user_id = ? AND p.deleted_at IS NULL AND EXISTS (SELECT 1 FROM film_plans f WHERE f.project_id = p.id)
        ORDER BY p.updated_at DESC LIMIT ?`,
    )
    .bind(userId, CHECKED_FILMS)
    .all<{ id: string; created_at: number; next_action: string | null }>();
  const films = results ?? [];
  if (!films.length) return { said: 0, fresh: 0 };
  const moments = await listMoments(env.DB, userId, CLIP_POOL);
  let said = 0, news = 0;
  for (const f of films) {
    try {
      const plan = await getFilmPlan(env.DB, f.id);
      if (!plan) continue;
      const at = await filmNow(env.DB, f.id, plan);
      const seen = (await fitsSeenAt(env.DB, f.id)) ?? Number(f.created_at);
      const no = await fitRefusals(env.DB, f.id);
      const fresh = newFits(allFits(await meantFits(env, userId, f.id, at.film, at.clips, now, deps), footageFits(at.film, at.clips, moments, no), no), seen);
      const line = fresh.size ? arrivedSays(fresh.size) : null;
      if (line !== (f.next_action ?? null)) {
        await env.DB.prepare("UPDATE v2_projects SET next_action = ? WHERE id = ?").bind(line, f.id).run();
        if (line) news += 1;
      }
      if (line) said += 1;
    } catch (err) {
      console.log(`[fits] film ${f.id} wasn't checked against new footage: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  return { said, fresh: news };
}

/** To do has been opened: the film's row stops saying footage is waiting. */
export async function clearArrived(db: D1Database, projectId: string): Promise<void> {
  await db.prepare("UPDATE v2_projects SET next_action = NULL WHERE id = ? AND next_action IS NOT NULL").bind(projectId).run();
}
