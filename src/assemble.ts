/**
 * MAKE SOMETHING OUT OF EVERYTHING YOU HAVE SHOT.
 *
 * Every edit in this product has belonged to exactly one video. You could pull
 * a clip from another one into a cut — the seam has done that since it was
 * built — but you could never START from the library and say "three minutes on
 * this, from whatever I have".
 *
 * That turns out to be the one thing nothing else in this market does. Reduct
 * sells cross-video assembly and it is manual: search, then drag text into a
 * reel. Descript's assistant is conversational and scoped to the open project.
 * Frame.io indexes a whole account and cannot assemble. Nobody has joined the
 * halves.
 *
 * And it is cheap here, because the render was built for it without meaning to
 * be: a Block carries its own mediaKey, an EdlCut carries its own sourceKey,
 * runRender signs each cut's key separately and the container downloads one
 * file per distinct url. The single-source assumption lived in the guards, not
 * in the machinery.
 *
 * WHAT THIS DOES NOT DO. It does not read a transcript. A clip pulled from
 * another video does not carry that video's words (src/blocks.ts), so an
 * assembled cut can be reordered, struck whole, narrated over and exported —
 * but not cut inside by word. That needs Cut to gain a source discriminator
 * and is deliberately not smuggled in here.
 */

import { showsSaid } from "./cut-marks.ts";
import type { Env } from "./env.ts";
import { listMoments, listMomentsOf, momentsByIds, searchAny, searchMeaning, type Moment } from "./library.ts";
import { aboutRule, namedBy } from "./about.ts";
import { bm25, tokens } from "./bm25.ts";
import { applyRule, compute, describe, ruleKey, type Rule } from "./rules.ts";
import { footageSetFor } from "./footage-set.ts";
import { COPY_TAG, ONE_COPY_RULE } from "./copies.ts";
import { honestReply, parseRules } from "./rule-parse.ts";
import { routeCut } from "./cut-route.ts";
import { loadRules, saveRules } from "./rule-store.ts";
import { createProject, getBeats, putBeats, scopeOf, type Beat } from "./projects.ts";
import { recordPass } from "./passes.ts";
import { titleFromBrief } from "./projects.ts";
import { ulid } from "./id.ts";

/*
 * ASSEMBLE_MAX IS GONE, and the fidelity gate is what noticed.
 *
 * It was a count ceiling — take the first 24 and stop — then a guard against
 * an editor holding a hundred and forty blocks once the budget replaced it.
 * With the rule engine deciding, there is nothing left for it to guard: the
 * engine has no count step, the reference has none either, and adding one
 * would be a second departure from the specification to solve a problem that
 * is already solved.
 *
 * CANDIDATE_POOL is the real ceiling. The engine never sees more moments than
 * retrieval handed it, so sixty is the most blocks any assembly can produce,
 * and it is enforced at the only place that can enforce it honestly.
 */

/**
 * How much of the library to look at before choosing. Larger than the output,
 * because a budget that selects from exactly as many moments as it can fit is
 * not selecting.
 */
export const CANDIDATE_POOL = 60;

/**
 * The most moments a cut of attached footage is made from. Attached footage
 * is the cut's footage, all of it; this only stops a cut of a hundred videos
 * handing the engine thousands of moments.
 */
export const SCOPED_POOL = 400;

/**
 * THE MOMENTS A CUT IS MADE FROM — one answer, asked by everything that
 * computes a cut: the page, every press that re-produces it, the render.
 *
 * A cut of attached footage: every moment of the attached videos. A cut of
 * the whole library: the newest CANDIDATE_POOL.
 *
 * It used to be written out at each of those places as "the library's newest
 * sixty moments, then the ones from the attached videos". So a cut of a video
 * read before the library's last sixty moments was made once (by the search,
 * which looks everywhere) and then could not be re-made: the first press of
 * anything found no footage, or only the part of it that was still recent.
 */
export async function cutPool(db: D1Database, userId: string, scope?: string[] | null, named: string[] = []): Promise<Moment[]> {
  const base = scope?.length ? await listMomentsOf(db, userId, scope, SCOPED_POOL) : await listMoments(db, userId, CANDIDATE_POOL);
  /*
   * AND THE MOMENTS ITS RULES NAME (src/about.ts, namedBy), wherever in the
   * library they are. A cut of the whole library about one subject is made
   * from what a search found, which need not be recent: without this the
   * rule naming those moments would name moments the engine was never shown.
   * Still only the person's own, and only from the attached videos when
   * videos are attached.
   */
  const have = new Set(base.map((m) => m.id));
  const missing = named.filter((id) => !have.has(id));
  if (!missing.length) return base;
  const more = (await momentsByIds(db, userId, missing)).filter((m) => !scope?.length || scope.includes(m.source_id));
  return [...base, ...more.sort((a, b) => b.created_at - a.created_at || (a.id < b.id ? -1 : 1))];
}

/**
 * What "say what you want" means when it does not say how long.
 *
 * Deliberately generous rather than tight, and this is the one place the
 * staged-reduction research changed a number. Professional practice reduces in
 * passes — a first assembly runs well over the final length and the editor
 * strikes down to it — so an assembly nobody gave a duration to should
 * over-deliver material and let the user cut, not guess short and silently
 * leave good moments in the library.
 *
 * A brief that names a duration overrides it; see targetFromBrief.
 */
export const DEFAULT_TARGET_MS = 12 * 60_000;

/**
 * RECIPROCAL RANK FUSION.
 *
 * Two retrievers, fused by where each put a thing rather than by what each
 * scored it. A cosine similarity and a count of matched words are numbers on
 * scales with no exchange rate between them, and any constant mixing the two
 * would be invented. Ranks are comparable by construction, which is the whole
 * reason this is the standard way to combine retrievers.
 *
 * score(d) = Σ 1 / (K + rank(d)) over the lists that returned it.
 *
 * K = 60 is the conventional value from the original TREC work. It flattens
 * the top of each list — the difference between first and second matters less
 * than the difference between returned and not returned — which is what makes
 * agreement between two retrievers beat a confident first place from one.
 */
export const RRF_K = 60;

export function fuseByRank<T>(lists: T[][], key: (item: T) => string): T[] {
  const score = new Map<string, number>();
  const first = new Map<string, T>();

  for (const list of lists) {
    list.forEach((item, i) => {
      const k = key(item);
      score.set(k, (score.get(k) ?? 0) + 1 / (RRF_K + i + 1));
      if (!first.has(k)) first.set(k, item);
    });
  }

  return [...score.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([k]) => first.get(k))
    .filter((x): x is T => x !== undefined);
}

/**
 * The moments a brief asks for, best first.
 *
 * Meaning search when the index exists, exact words when it does not — the
 * fallback the library already makes everywhere else, so an account without a
 * Vectorize index gets a worse answer rather than an error.
 *
 * Deliberately NOT a model call. The model's job is deciding what to do with
 * material; finding the material is retrieval, and retrieval over our own
 * clips is exact — every one of these is a real range of a real file with a
 * real quote, so nothing here can invent a moment that was never said.
 */
export async function findMaterial(
  env: Env,
  userId: string,
  brief: string,
  limit = CANDIDATE_POOL,
): Promise<{ moments: Moment[]; how: "meaning" | "words" | "recent" }> {
  const q = brief.trim();
  if (!q) return { moments: await listMoments(env.DB, userId, limit), how: "recent" };

  /*
   * A BRIEF IS NOT A SEARCH BOX QUERY.
   *
   * searchExact joins its terms with AND — right for "find every place I said
   * sponsor", wrong for a sentence. Asked for "the bits about food" against a
   * library holding exactly that, it returned nothing, because no single
   * moment contains all four words including "the" and "about".
   *
   * So the words retriever ranks instead of filtering. It is BM25 now, over
   * every moment in the library that says any of the brief's content words —
   * see src/bm25.ts for what counting distinct hits got wrong, and
   * searchAny for the hole it sat in: the old ranker only ever saw the two
   * hundred most recent moments, so on a library of thousands the words half
   * of hybrid retrieval was blind to everything older.
   */
  const terms = tokens(q);
  /* Genuinely in parallel: the embedding call and the row reads are the
     waits, and none needs another's answer. `recent` is still read because
     it is the fallback when nothing matches at all. */
  const [meant, candidates, recent] = await Promise.all([
    searchMeaning(env, userId, q, limit),
    searchAny(env.DB, userId, terms),
    listMoments(env.DB, userId, 200),
  ]);
  /* The title comes along, as it always did: a moment in a video called
     "Tuesday — the kitchen one" is about kitchens even when the words are
     not in the quote. */
  const ranked = bm25(candidates, q, (m) => `${m.quote} ${m.source_title ?? ""}`).map((r) => r.item);

  /*
   * TWO PEER RETRIEVERS, FUSED BY RANK — not one with the other as a fallback.
   *
   * This used to return the meaning results whenever there were any, and only
   * fall back to words when the index gave nothing. That is not hybrid
   * retrieval, and the failure is specific rather than theoretical: words can
   * only ever surface what the vector missed if words are allowed to run when
   * the vector succeeded. A proper name, a number, a piece of jargon — the
   * things an embedding is worst at and an exact match is best at — were
   * unreachable on any account where the index existed.
   *
   * 06-FOOTAGE-SYSTEM.md: "Never re-score vector results with BM25 — then
   * keywords can't surface what the vector missed. On transcripts, keyword
   * search is a peer retriever." Both run, both rank, ranks fuse.
   *
   * `how` says whether the INDEX took part, which is the only thing it was
   * ever for: it exists to warn somebody that they are looking at the weaker
   * answer. So "meaning" means the index contributed something, not that words
   * contributed nothing — usually both did, and that is the point.
   */
  if (meant?.length || ranked.length) {
    const fused = fuseByRank(
      [meant ?? [], ranked].filter((l) => l.length),
      (m) => m.id,
    );
    return {
      moments: dedupe(fused).slice(0, limit),
      how: meant?.length ? "meaning" : "words",
    };
  }

  /*
   * AND WHEN NO WORD MATCHES, THE MOST RECENT — which is what the paragraph
   * above has always claimed and what this function did not do.
   *
   * It returned an empty list, so every brief whose words appear nowhere in
   * the library was refused with "nothing matches that yet". "Eight minutes on
   * whatever you have" is an explicit request for ANYTHING and got turned
   * away; so did any brief phrased around what to make rather than what it is
   * about. Found by driving the real route rather than by reading this.
   *
   * The pass line says "your most recent" when this happens, so a person can
   * see the search missed and that they are looking at a starting point rather
   * than an answer.
   */
  if (recent.length) return { moments: dedupe(recent).slice(0, limit), how: "recent" };

  return { moments: [], how: "words" };
}

/**
 * One moment per piece of footage, not three overlapping ones.
 *
 * The clip library holds moments found by different passes over the same
 * video, and they overlap freely — two clips covering the same forty seconds
 * are both real rows. Assembling them produced a cut that said the same thing
 * twice in a row, which reads as a bug even though every row is honest.
 *
 * Best-ranked wins the ground it covers. Kept here rather than in the library:
 * overlap is fine in a list you are BROWSING and wrong in a sequence you are
 * about to watch.
 */
export function dedupe<T extends { source_id: string; start_ms: number; end_ms: number }>(
  moments: T[],
): T[] {
  const taken: T[] = [];
  for (const m of moments) {
    const clash = taken.some(
      (t) => t.source_id === m.source_id && m.start_ms < t.end_ms && m.end_ms > t.start_ms,
    );
    if (!clash) taken.push(m);
  }
  return taken;
}

/**
 * The moments that actually say what the brief is about, best first.
 *
 * Exported because the ranking is the whole retrieval story when there is no
 * meaning index, and a rule this load-bearing should be testable on its own.
 */
/*
 * rankByWords IS GONE, and what replaced it is src/bm25.ts.
 *
 * It counted how many of the brief's distinct terms appeared somewhere in a
 * moment: no idea which words were rare, no account of how long the moment
 * was, and `hay.includes(term)` — so "rent" matched "different", "parent"
 * and "current". The last of those is wrong results rather than wrong
 * order, and src/scout-expand.ts already carried a comment about the same
 * trap because it was found there first.
 *
 * Deleted rather than kept beside the new one: two rankers is two answers
 * to "what does this brief match", and the fidelity gate would have called
 * the unused one out anyway.
 */

/* Written-out numbers people actually say to a video editor. */
const SPOKEN: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8,
  nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20,
  thirty: 30, forty: 40, fifty: 50, sixty: 60, ninety: 90,
};

/**
 * HOW LONG THEY ASKED FOR, when they said.
 *
 * "three minutes on the gym stuff", "a 90 second cut about filters", "make it
 * 2 mins". The brief is the only place this can come from: there is no
 * duration control anywhere in the product, and inventing one would be a
 * worse answer than reading the sentence somebody already typed.
 *
 * Returns `said: false` when it found nothing, so the caller can tell the
 * difference between "they asked for twelve minutes" and "nobody said" — those
 * mean different things about whether going under budget is a problem.
 */
export function targetFromBrief(brief: string): { ms: number; said: boolean } {
  const q = " " + brief.toLowerCase().replace(/[,]/g, " ") + " ";

  /*
   * Minutes before seconds, and "and a half" folded in, because "a minute and
   * a half" is a thing people say and 60_000 would be the wrong answer to it.
   */
  const unit = /(\d+(?:\.\d+)?|[a-z]+)\s*(?:-|\s)?\s*(minutes?|mins?|m|seconds?|secs?|s)\b/g;
  for (const m of q.matchAll(unit)) {
    const raw = m[1];
    /* "Half a minute" is thirty seconds. It read as "a minute", which made a
       sixty-second cap out of somebody asking for half that. */
    const halfOf = (raw === "a" || raw === "an") && /\bhalf\s*$/.test(q.slice(0, m.index ?? 0));
    const n = /^\d/.test(raw) ? Number(raw) : (SPOKEN[raw] ?? (raw === "a" || raw === "an" ? (halfOf ? 0.5 : 1) : NaN));
    if (!Number.isFinite(n) || n <= 0) continue;

    const minutes = m[2].startsWith("m");
    /* "and a half" only ever follows the number it halves. */
    const half = q.slice((m.index ?? 0) + m[0].length).startsWith(" and a half") ? 0.5 : 0;
    const ms = Math.round((n + half) * (minutes ? 60_000 : 1_000));

    /*
     * A SANITY WINDOW, because a brief is prose and prose contains numbers.
     * "cut the 3 second gap" and "the 2 minute mark" both parse, and neither
     * is a runtime. Ten seconds to two hours is the range a cut can be; a
     * number outside it is somebody talking about something else.
     */
    if (ms >= 10_000 && ms <= 2 * 3_600_000) return { ms, said: true };
  }
  return { ms: DEFAULT_TARGET_MS, said: false };
}


/*
 * WHAT USED TO BE HERE.
 *
 * selectForBudget: greedy budgeted-submodular selection, coverage over content
 * words, cost-scaled by duration. It worked and it was measured, and it is
 * gone, because the rule engine landed and a cut is what the RULES produce
 * (invariant 1). A selector here would have been a second answer to the same
 * question, drifting from the first the moment either was tuned.
 *
 * The logic is not lost: it is capDropOrder in src/rules.ts, deciding which
 * moments the cap rule drops first. That is a better home for it than this
 * was — attributable to a rule the user can see and switch off, rather than an
 * optimisation happening somewhere they cannot reach.
 */

/** The runtime of a set of moments, which is what a person asked about. */
export function runtimeMs(moments: Array<{ start_ms: number; end_ms: number }>): number {
  return moments.reduce((n, m) => n + Math.max(0, m.end_ms - m.start_ms), 0);
}

/** m:ss, for a line somebody reads rather than parses. */
export function clock(ms: number): string {
  const total = Math.round(ms / 1000);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

/**
 * RE-PRODUCE THE CUT FROM THE RULES AS THEY STAND.
 *
 * This is invariant 1 made operable rather than merely stated. Until it
 * existed the rules were a record of how a cut had been made once; now they
 * are the thing the cut is made FROM, every time, and switching one off is a
 * real edit rather than a note in a table.
 *
 * Shared with the assembly path on purpose. Two functions turning a rule set
 * into beats would drift the first time either was touched, and the drift
 * would show up as a cut that changes when you toggle a rule off and on —
 * which is precisely the behaviour Phase 2 accepts on.
 *
 * The POOL is re-read rather than remembered. A moment binned since the cut
 * was made must not come back, and a moment scored since should be available
 * to a rule that asks for it: the rules are the record, the library is the
 * material, and neither is a snapshot of the other.
 */
export async function recomputeFromRules(
  env: Env,
  opts: { userId: string; projectId: string; rules: Rule[]; scope?: string[] | null },
): Promise<{ kept: number; secs: number; moments: Moment[] } | null> {
  const out = await previewFromRules(env, opts);
  if (!out) return null;
  const [old, taken] = await Promise.all([
    getBeats(env.DB, opts.projectId),
    env.DB.prepare(`SELECT DISTINCT t.beat_id AS id FROM takes t JOIN beats b ON b.id = t.beat_id WHERE b.project_id=?`)
      .bind(opts.projectId)
      .all<{ id: string }>()
      .then((r) => new Set((r.results ?? []).map((x) => x.id)))
      .catch(() => new Set<string>()),
  ]);
  await putBeats(env.DB, opts.projectId, mergeRecomputed(old, beatsFor(out.moments), taken));
  return out;
}

/**
 * A CUT OF ONE VIDEO WHOSE RULES HAVE NOT MADE IT YET (decision 53).
 *
 * Its rules' clip beats are the cut now (blocksForProject), and a cut whose
 * rules were written before that — or seeded, or saved when its rules ran
 * over the whole library — has none, or has other videos' moments in it.
 * Made once from its rules over its own footage when the page is opened;
 * after that every rule change makes it again, as on any cut made by rules.
 */
export async function settleOneVideo(
  env: Env,
  project: { id: string; source_id: string | null; scope?: string | null; only_source_id?: string | null },
  userId: string,
): Promise<boolean> {
  if (!project.source_id) return false;
  const rules = await loadRules(env.DB, project.id);
  if (!rules.length) return false;
  const scope = scopeOf(project) ?? [project.source_id];
  const { results } = await env.DB
    .prepare("SELECT c.source_id AS source_id FROM beats b LEFT JOIN v2_clips c ON c.id = b.clip_id WHERE b.project_id = ? AND b.kind = 'clip'")
    .bind(project.id)
    .all<{ source_id: string | null }>();
  const clips = results ?? [];
  if (clips.length && clips.every((r) => r.source_id && scope.includes(r.source_id))) return false;
  return !!(await recomputeFromRules(env, { userId, projectId: project.id, rules, scope }));
}

/**
 * THE RULES' CLIPS, WITH WHAT YOU MADE KEPT AROUND THEM.
 *
 * The rules decide which moments are in and in what order; they are the
 * clip beats. They do not decide the lines you wrote and recorded to camera,
 * a reaction, or a picture you chose — and the cut used to be rewritten as
 * the rules' clips and nothing else, so the first rule you switched after
 * recording a line deleted it (invariant 6: nothing is deleted). It only
 * stopped happening silently when takes got a foreign key, and then it
 * stopped the rule change instead, with a 500.
 *
 *   - A clip the rules still keep keeps its row: the same id, so a take
 *     talked over it stays attached and a hand move that names it still
 *     finds it; and its strike, its take and its label, which are yours.
 *   - Everything that isn't a clip stays, after the clip it followed — the
 *     nearest one before it that the rules still keep — or at the top if
 *     none is.
 *   - A clip the rules no longer keep goes, unless a take hangs off it: then
 *     it stays where it was, struck. Struck is how this product says "cut,
 *     and waiting", and the recording is not something a rule can re-make.
 */
export function mergeRecomputed<B extends Partial<Beat> & { kind: string; clip_id: string | null }>(
  old: B[],
  fresh: Array<ReturnType<typeof beatsFor>[number]>,
  taken: Set<string>,
): Array<Omit<Beat, "id" | "project_id" | "idx"> & { id?: string }> {
  const wanted = new Set(fresh.map((f) => f.clip_id));
  const reuse = new Map<string, B[]>();
  for (const b of old) if (b.kind === "clip" && b.clip_id && wanted.has(b.clip_id)) reuse.set(b.clip_id, [...(reuse.get(b.clip_id) ?? []), b]);

  /* What stays that the rules didn't make, keyed by the clip it follows ("" for the top). */
  const after = new Map<string, B[]>();
  let anchor = "";
  for (const b of old) {
    if (b.kind === "clip" && b.clip_id && wanted.has(b.clip_id)) {
      anchor = b.clip_id;
      continue;
    }
    /* A take in the takes table, or one from before there was a table: the beat's own key. */
    const stays = b.kind !== "clip" || (b.id !== undefined && taken.has(b.id)) || !!b.media_r2_key;
    if (!stays) continue;
    const kept = b.kind === "clip" ? { ...b, struck: "1" } : b;
    after.set(anchor, [...(after.get(anchor) ?? []), kept]);
  }

  const strip = (b: B) => {
    const { project_id: _p, idx: _i, ...rest } = b as B & { project_id?: string; idx?: number };
    return rest as unknown as Omit<Beat, "id" | "project_id" | "idx"> & { id?: string };
  };
  const out: Array<Omit<Beat, "id" | "project_id" | "idx"> & { id?: string }> = [];
  for (const b of after.get("") ?? []) out.push(strip(b));
  const placed = new Set<string>();
  for (const f of fresh) {
    const was = reuse.get(f.clip_id)?.shift();
    out.push(was ? { ...strip(was), text: f.text, dur_ms: f.dur_ms } : f);
    /* A clip that appears twice carries what followed it once. */
    if (!placed.has(f.clip_id)) {
      placed.add(f.clip_id);
      for (const b of after.get(f.clip_id) ?? []) out.push(strip(b));
    }
  }
  return out;
}

/**
 * WHAT THAT RULE SET WOULD PRODUCE, without producing it.
 *
 * The same arithmetic with the write taken off the end — which is a thing
 * invariant 1 makes cheap: a cut is re-produced from rules rather than
 * stored, so "what would this do" and "do it" differ by one line.
 *
 * It exists for the composer's dial on Ask, where the answer has to be the
 * real consequence and nothing may change until somebody presses Add. That
 * is also why the split is here rather than a flag on the function above: a
 * boolean named `dryRun` is one mistyped call away from writing the beats of
 * a cut the person is still being asked about, and a function with no write
 * in it cannot do that however it is called.
 */
export async function previewFromRules(
  env: Env,
  opts: { userId: string; rules: Rule[]; scope?: string[] | null },
): Promise<{ kept: number; secs: number; moments: Moment[] } | null> {
  const pool = await cutPool(env.DB, opts.userId, opts.scope, namedBy(opts.rules));
  if (!pool.length) return null;

  const { set } = await footageSetFor(env, opts.userId, pool);
  const cut = compute(opts.rules, { set });
  const byId = new Map(pool.map((m) => [m.id, m]));
  const moments = cut.rows
    .filter((r) => r.kind === "clip" && r.moment)
    .map((r) => byId.get(String(r.moment!.id)))
    .filter((m): m is Moment => !!m);

  return { kept: moments.length, secs: cut.secs, moments };
}

/**
 * The moments that belong to this cut's attached footage.
 *
 * A null scope is the whole library, which is what "three minutes on whatever
 * I have" means and what every project made before scope existed has. A list
 * is what somebody pointed at — and once they have pointed, filling the cut
 * with anything else is the product choosing footage they did not choose.
 *
 * Applied to the POOL rather than inside the engine, so the engine keeps one
 * notion of a footage set and the rules never have to know where it came from.
 */
export function inScope<T extends { source_id: string }>(moments: T[], scope?: string[] | null): T[] {
  if (!scope?.length) return moments;
  const want = new Set(scope);
  return moments.filter((m) => want.has(m.source_id));
}

/** The clip beats for a set of moments, in the order given. */
function beatsFor(moments: Moment[]) {
  return moments.map((m) => ({
    id: ulid(),
    kind: "clip" as const,
    act: null,
    struck: "0",
    text: m.quote,
    clip_id: m.id,
    dur_ms: Math.max(0, m.end_ms - m.start_ms),
    media_r2_key: null,
    recorded_at: null,
  }));
}


/** What a first sentence is told when it named a subject and carried no instruction for the cut. */
export const SUBJECT_ONLY = "Read as what it’s about. Nothing in it says how to cut it, so the usual rules made it.";

/**
 * The tail of an assembly's opening line: what the sentence was read as, or
 * that nothing in it was a rule. Rules in the order they were taken, each in
 * its own sentence as the Rules lens shows it.
 */
export function readBack(took: Array<Pick<Rule, "text">>, nothing: string): string {
  const said = took.map((r) => (r.text ?? "").trim()).filter(Boolean);
  if (said.length) return ` — From what you typed: ${said.join(" ")}`;
  return nothing ? ` — ${nothing}` : "";
}

/**
 * One edit, made of clips from wherever they came from.
 *
 * The project gets NO source_id — that is the whole point, and everything
 * downstream now copes: blocksForProject asks for no segments, buildEdl reads
 * each block's own key, and the editor renders a cut with no player of its own
 * because each block plays its own file.
 *
 * The moments become clip beats in transcript order of nothing in particular —
 * the order they were found in, which for a meaning search is best-first. That
 * is a starting order, and reordering is the one instruction an assembled cut
 * can already take.
 */
export async function assembleFromLibrary(
  env: Env,
  opts: { userId: string; brief: string; scope?: string[] | null },
): Promise<
  { projectId: string; used: number; how: string; runtimeMs: number; targetMs: number } | { error: string }
> {
  const found = await findMaterial(env, opts.userId, opts.brief);
  const how = found.how;
  /* Attached footage only, when they attached some. */
  const matched = inScope(found.moments, opts.scope);
  if (!matched.length) {
    return {
      error: opts.scope?.length
        ? "Nothing in what you attached matches that — try another video, or say it differently."
        : "Nothing in your library matches that yet — read a few more videos in, or say it differently.",
    };
  }

  /*
   * THE RULES DECIDE, NOT THIS FUNCTION.
   *
   * Selection used to be greedy coverage-per-second here. That logic is not
   * gone — it is the cap rule's drop order now (src/rules.ts) — but the thing
   * that chooses is the engine, because invariant 1 says a cut is what a rule
   * set produces and is never stored as an outcome. A selector living in the
   * assembly path is a second answer to the same question, and the two would
   * drift the first time either was tuned.
   *
   * Three rules to start, from the reference's own seed set: keep what the
   * person is working out, lose the hellos and mic checks, run it one thread
   * at a time. Then whatever the brief itself asked for on top — a length, an
   * order, something to lose. They are rules, so every one of them is visible
   * and switch-off-able the moment the pane exists to show them.
   */
  /*
   * THE CUT'S FOOTAGE, AND WHAT OF IT THE SENTENCE IS ABOUT.
   *
   * The engine is shown the cut's whole footage, the same moments in the
   * same order every re-make of it will be shown (cutPool), and what the
   * search found goes in as a rule (src/about.ts). It used to be shown only
   * what the search found, best first, which nothing afterwards could
   * re-produce: the first press of anything re-made the cut from all of its
   * footage, in another order, about everything.
   */
  const pool = await cutPool(env.DB, opts.userId, opts.scope, matched.map((m) => m.id));
  const about = aboutRule(opts.brief, pool, matched, how);
  const { set } = await footageSetFor(env, opts.userId, pool);
  const target = targetFromBrief(opts.brief);
  /*
   * WHAT THE SENTENCE ASKED OF THE EDITING, beyond its subject. The patterns
   * first; a model only when they found nothing, in the brief's own mode —
   * the subject is the search's, never a rule (src/cut-route.ts). A length
   * the sentence states in figures is read exactly by targetFromBrief below,
   * so a cap the model picked from its named list gives way to it.
   */
  /* The three rules every assembly starts from, named in the comment above. */
  const seed: Array<Omit<Rule, "id">> = [
    { kind: "keep", tag: "core", on: true, text: "Keep the parts where you're working something out." },
    { kind: "drop", tag: "housekeeping", on: true, text: "Take out the hellos and the mic checks." },
    { kind: "order", order: "strand", on: true, text: "Run it one thread at a time." },
    /* And a fourth, only when this cut's footage holds the same moment twice (src/copies.ts): a rule about nothing is a line in the pane that reads as a promise. */
    ...(set.CLIPS.some((m) => m.tags.includes(COPY_TAG)) ? [ONE_COPY_RULE] : []),
  ];
  const parsed = parseRules(opts.brief);
  const asked = parsed.rules.length
    ? parsed.rules
    : (await routeCut(env, opts.userId, opts.brief, "brief")).filter(
        (r) =>
          !(target.said && r.kind === "cap") &&
          /*
           * A MODEL ADDS TO THE DEFAULTS; ONLY THE PERSON'S WORDS REVERSE ONE.
           * Measured: "a supercut of every time the cat appears" came back
           * once as keep the hellos, which would have put every hello back
           * on the strength of a cat. "Keep the hellos", typed, still does —
           * the patterns read it before any of this.
           */
          !seed.some((d) => d.tag && d.tag === r.tag && d.kind !== r.kind),
      );

  /*
   * FOLDED IN WITH applyRule, NOT APPENDED — and the difference is a bug I
   * shipped for one commit by concatenating instead.
   *
   * compute() takes the FIRST order rule it finds. Append the user's and the
   * seed's "one thread at a time" still wins, so "the start drags" parsed
   * correctly, produced the right rule, and changed nothing — the worst
   * possible outcome for a product whose promise is that you can see what the
   * rules did. applyRule is what the editor uses and it exists precisely
   * because orders and caps are single-valued: a second one REPLACES.
   */
  /* Named by what they are, never by position — see ruleKey. */
  /* What it is about comes first: it is the first thing the sentence said. */
  let rules: Rule[] = [...(about ? [about] : []), ...seed.map((r) => ({ ...r, id: ruleKey(r) }))];
  /* What a Story or a Supercut puts on screen, read beside the editing (src/cut-marks.ts): asked for after it. */
  asked.push(...showsSaid(opts.brief));
  /* What the sentence added to the defaults, for the opening line to say. */
  const took: Array<Pick<Rule, "text">> = about ? [about] : [];
  asked.forEach((r) => {
    /*
     * SAYING WHAT THE DEFAULT ALREADY DOES ADDS NOTHING.
     *
     * "Take out the hellos" parses to a drop on `housekeeping`, and the seed
     * set already has one — so folding it in blind put the same rule in the
     * pane twice, in the user's words and ours, both reporting the same
     * effect. applyRule is right not to dedupe (a second KEEP on a different
     * tag is a real second rule), so the check belongs here: same kind, same
     * tag, already on, nothing to add.
     */
    const same = rules.some((x) => x.on && x.kind === r.kind && x.tag && x.tag === r.tag);
    if (!same) {
      rules = applyRule(rules, { ...r, id: ruleKey(r) });
      took.push(r);
    }
  });

  /*
   * A LENGTH NOBODY ASKED FOR IS STILL A CEILING, not a target.
   *
   * The generous default stays — an assembly nobody gave a length to should
   * over-deliver material and let the user cut, which is what the staged
   * reduction research argues — but it arrives as a cap RULE rather than as a
   * number buried in a selector, so it shows up in the pane with everything
   * else and can be switched off like everything else.
   */
  if (!rules.some((r) => r.kind === "cap")) {
    const cap: Rule = {
      id: ruleKey({ kind: "cap", on: true }),
      kind: "cap",
      secs: Math.round(target.ms / 1000),
      on: true,
      text: `Keep it under ${Math.round(target.ms / 60_000)} minutes.`,
    };
    rules = applyRule(rules, cap);
    /* A length the person wrote is theirs; the generous default is ours, and
       isn't said back as something they asked for. */
    if (target.said) took.push(cap);
  }

  const cut = compute(rules, { set });
  const chosen = cut.rows.filter((r) => r.kind === "clip" && r.moment).map((r) => r.moment!);
  if (!chosen.length) {
    return {
      error: "Nothing in there survived the rules — it may all be hellos and hedging. Try saying it differently.",
    };
  }

  /* Back to the library rows, in the order the engine put them. */
  const byId = new Map(pool.map((m) => [m.id, m]));
  const moments = chosen.map((c) => byId.get(String(c.id))).filter((m): m is Moment => !!m);

  const project = await createProject(env.DB, {
    user_id: opts.userId,
    title: titleFromBrief(opts.brief, "From your library"),
    kind: "cut",
    /* No video of its own. The one thing that makes this different. */
    source_id: null,
    brief: opts.brief,
    scope: opts.scope,
  });

  /* The engine's own total, not the clips' — it includes the to-camera gaps
     the gap rule put in, which are real seconds of the finished cut. */
  const runtime = cut.secs * 1000;
  const beats = beatsFor(moments);

  await putBeats(env.DB, project.id, beats);

  /*
   * AND THE RULES, which are the actual record.
   *
   * Beats are the outcome; this is the input that produced them. Without it an
   * assembled cut arrived with no account of why those moments and not others,
   * and nothing could be switched off because nothing had been written down —
   * invariant 1 says a cut is re-produced from rules, and until this line it
   * could not be re-produced at all.
   */
  await saveRules(env.DB, project.id, rules);

  /*
   * IT SAYS WHAT IT DID.
   *
   * Six blocks appearing from six places with no explanation is the exact
   * review gap this product is supposed to be better at than everyone else:
   * the question is not whether the model can do more, it is whether a person
   * can check what it chose faster than doing it by hand.
   *
   * So the assembly writes itself into the conversation as the first turn, the
   * same shape a pass does — what you asked, what it found, and a Show me that
   * jumps to the first thing it pulled. No undo snapshot: there is no earlier
   * state of this edit to go back to, and a button that offered one would lie.
   */
  const from = new Set(moments.map((m) => m.source_id)).size;

  /*
   * IT SAYS HOW LONG IT IS, AND WHY IT IS NOT LONGER.
   *
   * This line used to read "6 moments from 2 videos" and leave out the only
   * number somebody asking for three minutes wanted.
   *
   * The two reasons it can come up short are NOT the same fact and a single
   * sentence covering both would be a lie about one of them. Either the
   * library had more that matched and none of it was short enough to fit —
   * which is what trimming inside a pulled clip would fix, and nothing else
   * will — or that is simply everything that matched, and no amount of
   * cleverness here will find more. Caught driving the real route: a
   * two-minute ask returned 34 seconds and the first version of this said
   * "nothing shorter left that fits" when the truth was "that is all there is".
   */
  const gap = target.said && target.ms - runtime > 15_000;
  const exhausted = moments.length >= matched.length;
  const why = !gap
    ? ""
    : exhausted
      ? ` of ${clock(target.ms)} — that is everything ${how === "recent" ? "you have" : "that matched"}`
      : ` of ${clock(target.ms)} — nothing shorter left that fits`;
  await recordPass(env.DB, {
    projectId: project.id,
    sourceId: null,
    instruction: opts.brief,
    result:
      describe(cut, rules, why) +
      ` · from ${from} video${from === 1 ? "" : "s"}` +
      (how === "meaning" ? "" : how === "words" ? " · matched on words" : " · your most recent") +
      /*
       * HOW THE SENTENCE WAS READ, in the rules' own sentences — so a reading
       * that is wrong ("highlights" taken as keep the strong moments, when
       * it was the name of a show) is seen on the first line, before the
       * Rules lens is ever opened. Only what the sentence ADDED: a rule the
       * defaults already had isn't claimed as theirs, and nor is our own
       * default length. A model's reading and a pattern's are said the same
       * way, because the rule is the same rule.
       *
       * And a sentence that carried no rule says so, rather than appearing
       * to have been understood. 04-RULE-ENGINE.md: never a silent no-op.
       */
      /*
       * A FIRST SENTENCE THAT IS ONLY A SUBJECT IS NOT A SENTENCE THAT DID
       * NOTHING. It was searched, and the cut is made of what it found. It
       * used to be told "Nothing in that changes the cut. What does: …" and
       * a list of eighteen phrases, as the first thing said about a cut that
       * had just been made about it. That reply stays for the sentence the
       * search found nothing for; a subject is told it was read as one.
       */
      readBack(took, !asked.length ? (how === "recent" ? honestReply(parsed.unparsed) ?? "" : SUBJECT_ONLY) : ""),
    firstChange: `b:${beats[0].id}`,
  }).catch(() => {
    /* The edit exists and is usable; a missing opening line is not worth
       failing the whole assembly for. */
  });

  return {
    projectId: project.id,
    used: moments.length,
    how,
    runtimeMs: runtime,
    targetMs: target.ms,
  };
}
