/**
 * THE SCOUT STORE: nine tables, written and read back.
 *
 * Every module of the run has been pure until now — decompose, expand,
 * triage, scan, verify, reduce, snowball, the planner. That was deliberate
 * and it is why they are testable. This is where they touch the database, and
 * it is the file that makes the rest of it a feature rather than a library.
 *
 * THE ONE QUERY THAT MATTERS IS `snapshot`. `scout-run.ts` is a planner over
 * rows rather than a loop, which means a run that dies halfway resumes by
 * asking the same question again — but only if the question can actually be
 * asked of the database. Every field of `RunSnapshot` is a count this file
 * can get, and a field that could not be would be a field that does not
 * survive a restart. That is the contract between the two files and it is
 * worth more than anything else in here.
 *
 * COUNTS, NOT ROWS. The snapshot asks "how many candidates are untriaged",
 * not "give me the candidates". A run on a thousand-clip library has
 * thousands of rows and the planner needs a number from each — loading them
 * to call `.length` is the kind of thing that works on the test fixture and
 * falls over on the first real subject.
 */

import { ulid } from "./id.ts";
import type { AdapterName, Family, SourceCandidate } from "./scout-adapters.ts";
import type { ScoutBeat } from "./scout-decompose.ts";
import type { Verdict } from "./scout-verify.ts";
import type { LedgerRow } from "./scout-reduce.ts";
import type { RunSnapshot } from "./scout-run.ts";
import type { StopReason } from "./scout-stop.ts";
import type { ItemStatus } from "./items.ts";

/* ── The run ────────────────────────────────────────────────────────────── */

export type RunTrigger = "plan" | "ask" | "react" | "standing" | "fill" | "revision" | "claim" | "question";

export async function createRun(
  db: D1Database,
  of: { projectId: string; trigger: RunTrigger; brief?: string },
  now = Date.now(),
): Promise<string> {
  const id = ulid(now);
  await db
    .prepare(
      "INSERT INTO scout_runs (id, project_id, trigger, brief, status, created_at) VALUES (?, ?, ?, ?, 'queued', ?)",
    )
    .bind(id, of.projectId, of.trigger, of.brief ?? null, now)
    .run();
  return id;
}

/**
 * The run's row, from the planner's answer.
 *
 * `rowFor` in scout-run.ts decides; this writes what it decided. Two places
 * that both decide is how a run ends up saying `done` with a stop reason of
 * `budget_spend` and twelve scans owed, so this takes the decision rather
 * than making one.
 */
export async function writeRunRow(
  db: D1Database,
  runId: string,
  row: { status: string; stopReason: StopReason | null; rounds: number; spendUsd: number; finishedAt: number | null },
): Promise<void> {
  await db
    .prepare(
      "UPDATE scout_runs SET status = ?, stop_reason = ?, rounds = ?, spend_usd = ?, finished_at = ? WHERE id = ?",
    )
    .bind(row.status, row.stopReason, row.rounds, row.spendUsd, row.finishedAt, runId)
    .run();
}

/* ── Beats ──────────────────────────────────────────────────────────────── */

export async function writeBeats(
  db: D1Database,
  of: { runId: string; projectId: string; beats: ScoutBeat[] },
): Promise<void> {
  if (!of.beats.length) return;
  await db.batch(
    of.beats.map((b, idx) =>
      db
        .prepare(
          "INSERT INTO scout_beats (id, run_id, project_id, idx, role, name, behaviour, inverts, need_min, counter_gap) " +
            "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        )
        .bind(
          `${of.runId}:${b.id}`,
          of.runId,
          of.projectId,
          idx,
          b.role,
          b.name,
          b.behaviour,
          b.inverts ?? null,
          b.needMin,
          b.counterGap ? 1 : 0,
        ),
    ),
  );
}

export interface StoredBeat extends ScoutBeat {
  rowId: string;
  status: "covered" | "thin" | "gap";
  queriesTried: number;
}

export async function getBeats(db: D1Database, runId: string): Promise<StoredBeat[]> {
  const { results } = await db
    .prepare("SELECT * FROM scout_beats WHERE run_id = ? ORDER BY idx")
    .bind(runId)
    .all<Record<string, unknown>>();

  return (results ?? []).map((r) => ({
    rowId: String(r.id),
    /* The beat's own id, not the row's. Everything upstream — a counter
       beat's `inverts`, a search row, a ledger row — refers to B1, and
       handing back the composite would break every one of them. */
    id: String(r.id).slice(String(r.run_id).length + 1),
    role: r.role as ScoutBeat["role"],
    name: String(r.name),
    behaviour: String(r.behaviour),
    needMin: Number(r.need_min),
    ...(r.inverts ? { inverts: String(r.inverts) } : {}),
    ...(r.counter_gap ? { counterGap: true } : {}),
    status: (r.status as StoredBeat["status"]) ?? "gap",
    queriesTried: Number(r.queries_tried_json ? JSON.parse(String(r.queries_tried_json)).length : 0),
  }));
}

/* ── Searches ───────────────────────────────────────────────────────────── */

export interface SearchRowIn {
  runId: string;
  beatId: string | null;
  family: Family;
  adapter: AdapterName;
  query: string;
  hyde?: string | null;
  resultsN: number;
  quotaUnits: number;
  costUsd?: number;
  outcome: string;
  failReason?: string | null;
}

/**
 * Every attempt, including the ones that did not happen.
 *
 * This table IS the diligence log. A search that was refused for quota is a
 * row with `outcome` set and `results_n` zero, and the difference between
 * that and "we looked and found nothing" is the difference between a board
 * telling the truth and one claiming diligence it did not do.
 */
export async function writeSearches(db: D1Database, rows: SearchRowIn[], now = Date.now()): Promise<void> {
  if (!rows.length) return;
  await db.batch(
    rows.map((r) =>
      db
        .prepare(
          "INSERT INTO scout_searches (id, run_id, beat_id, family, adapter, query, hyde, issued_at, results_n, quota_units, cost_usd, outcome, fail_reason) " +
            "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        )
        .bind(
          ulid(now),
          r.runId,
          r.beatId ? `${r.runId}:${r.beatId}` : null,
          r.family,
          r.adapter,
          r.query,
          r.hyde ?? null,
          now,
          r.resultsN,
          r.quotaUnits,
          r.costUsd ?? 0,
          r.outcome,
          r.failReason ?? null,
        ),
    ),
  );
}

/** Normalised queries already issued, so a round cannot buy the same page twice. */
export async function queriesTried(db: D1Database, runId: string): Promise<string[]> {
  const { results } = await db
    .prepare("SELECT query FROM scout_searches WHERE run_id = ?")
    .bind(runId)
    .all<{ query: string }>();
  return (results ?? []).map((r) => r.query);
}

/** What this run has searched, and where: a query is tried per adapter, so one asked of YouTube is still unasked of the news. */
export async function searchesTried(db: D1Database, runId: string): Promise<Array<{ adapter: string; query: string }>> {
  const { results } = await db.prepare("SELECT adapter, query FROM scout_searches WHERE run_id = ?").bind(runId).all<{ adapter: string; query: string }>();
  return results ?? [];
}

/* ── Sources ────────────────────────────────────────────────────────────── */

/**
 * Candidates, written once per run.
 *
 * `INSERT OR IGNORE` against the (run, adapter, external_id) key: the same
 * video found by the direct family and again by the crowd family is one
 * source, and writing it twice would make it two rows to triage, two to scan
 * and two to pay for.
 */
export async function writeSources(
  db: D1Database,
  runId: string,
  candidates: SourceCandidate[],
  now = Date.now(),
): Promise<void> {
  if (!candidates.length) return;
  await db.batch(
    candidates.map((c) =>
      db
        .prepare(
          "INSERT OR IGNORE INTO scout_sources (id, run_id, adapter, external_id, url, title, channel, published_at, duration_s, kind, transcript, transcript_url, licence, fetched_at, expires_at) " +
            "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        )
        .bind(
          ulid(now),
          runId,
          c.adapter,
          c.externalId,
          c.url,
          c.title,
          c.channel ?? null,
          c.publishedAt ?? null,
          c.durationS ?? null,
          c.kind ?? null,
          c.transcript ?? "none",
          c.transcriptUrl ?? null,
          c.licence ?? null,
          now,
          c.expiresAt ?? null,
        ),
    ),
  );
}

export async function setTriage(
  db: D1Database,
  rows: Array<{ sourceId: string; score: number }>,
): Promise<void> {
  if (!rows.length) return;
  await db.batch(
    rows.map((r) =>
      db.prepare("UPDATE scout_sources SET triage_score = ? WHERE id = ?").bind(r.score, r.sourceId),
    ),
  );
}

/** A readable source looked at and left: the run's reading goes to the ones that scored higher (src/scout-triage.ts, topPerBeat). A word for a row nobody will read, where a null would mean nobody had looked. */
export const SET_ASIDE = -1;

/** The sources nobody has judged yet, as triage reads them: what came back with the search, and nothing that has to be fetched. */
export async function sourcesToTriage(db: D1Database, runId: string): Promise<Array<{ id: string; readable: boolean; candidate: SourceCandidate }>> {
  const { results } = await db
    .prepare("SELECT id, adapter, external_id, url, title, channel, published_at, duration_s, kind, transcript, transcript_url, licence FROM scout_sources WHERE run_id = ? AND triage_score IS NULL ORDER BY id")
    .bind(runId)
    .all<Record<string, string | number | null>>();
  return (results ?? []).map((r) => ({
    id: String(r.id),
    readable: r.transcript !== "none" && Boolean(r.transcript_url),
    candidate: {
      adapter: r.adapter as SourceCandidate["adapter"],
      externalId: String(r.external_id),
      url: String(r.url),
      title: String(r.title ?? ""),
      ...(r.channel === null ? {} : { channel: String(r.channel) }),
      ...(r.published_at === null ? {} : { publishedAt: Number(r.published_at) }),
      ...(r.duration_s === null ? {} : { durationS: Number(r.duration_s) }),
      ...(r.kind === null ? {} : { kind: r.kind as SourceCandidate["kind"] }),
      transcript: r.transcript as SourceCandidate["transcript"],
      ...(r.licence === null ? {} : { licence: String(r.licence) }),
    },
  }));
}

/** How each beat is doing: verified moments, and searches made for it. By the beat's own id, as everything outside a row names it. */
export async function beatProgress(db: D1Database, runId: string): Promise<{ verified: Map<string, number>; tried: Map<string, number> }> {
  const by = async (sql: string) => {
    const { results } = await db.prepare(sql).bind(runId).all<{ beat: string; n: number }>();
    return new Map((results ?? []).map((r) => [String(r.beat).slice(runId.length + 1), Number(r.n)]));
  };
  const [verified, tried] = await Promise.all([
    by("SELECT beat_id AS beat, COUNT(*) AS n FROM scout_ledger WHERE run_id = ? AND verify = 'verified' AND beat_id IS NOT NULL GROUP BY beat_id"),
    by("SELECT beat_id AS beat, COUNT(*) AS n FROM scout_searches WHERE run_id = ? AND outcome = 'ok' AND beat_id IS NOT NULL GROUP BY beat_id"),
  ]);
  return { verified, tried };
}

/** The order the run's verified moments were put in, each with its line. */
export async function writeRanks(db: D1Database, rows: Array<{ rowId: string; rank: number; why: string | null }>): Promise<void> {
  if (!rows.length) return;
  await db.batch(rows.map((r) => db.prepare("UPDATE scout_ledger SET rank = ?, rank_why = ? WHERE id = ?").bind(r.rank, r.why, r.rowId)));
}

export interface Scannable {
  id: string;
  url: string;
  title: string | null;
  transcriptUrl: string;
  durationS: number | null;
}

/**
 * Sources with words in them that nobody has read yet.
 *
 * TRIAGE ORDER, highest first, because the budget may stop the run partway
 * and the sources most likely to carry the moment should be the ones that
 * got read. A source with no transcript_url is not here however promising:
 * the scan phase needs an address, and "we know it has a transcript" is not
 * one.
 */
export async function sourcesToScan(db: D1Database, runId: string, limit = 5): Promise<Scannable[]> {
  const { results } = await db
    .prepare(
      `SELECT id, url, title, transcript_url, duration_s
         FROM scout_sources
        WHERE run_id = ? AND scanned = 0 AND transcript != 'none'
          AND transcript_url IS NOT NULL AND transcript_url != ''
          AND COALESCE(triage_score, 0) >= 0
        ORDER BY COALESCE(triage_score, 0) DESC, id
        LIMIT ?`,
    )
    .bind(runId, limit)
    .all<{ id: string; url: string; title: string | null; transcript_url: string; duration_s: number | null }>();
  return (results ?? []).map((r) => ({
    id: r.id,
    url: r.url,
    title: r.title,
    transcriptUrl: r.transcript_url,
    durationS: r.duration_s,
  }));
}

export async function markScanned(db: D1Database, sourceId: string, yieldN: number): Promise<void> {
  await db
    .prepare("UPDATE scout_sources SET scanned = 1, yield_n = ?, dead_end = ? WHERE id = ?")
    .bind(yieldN, yieldN ? 0 : 1, sourceId)
    .run();
}

/* ── The ledger ─────────────────────────────────────────────────────────── */

export interface LedgerIn {
  runId: string;
  beatId: string | null;
  role: string;
  sourceId: string;
  quoteExact: string;
  quoteNorm: string;
  wordSpan: { startWord: number; endWord: number };
  tStartS: number;
  tEndS: number;
  contextBefore?: string;
  contextAfter?: string;
  foundByFamily?: Family;
  verify: Verdict;
  matchScore: number;
  crowdSignals?: number;
  modelVersion?: string;
}

/**
 * One row per find, verified or not.
 *
 * A REJECTED ROW IS WRITTEN TOO, which looks like clutter and is the
 * measurement: spec 3.6 says to "log the rejection rate per model and prompt
 * version from day one — that rate is Scout's measured hallucination rate,
 * and it gates model swaps". A ledger holding only successes cannot produce
 * it.
 */
export async function writeLedger(db: D1Database, rows: LedgerIn[], now = Date.now()): Promise<string[]> {
  if (!rows.length) return [];
  const ids = rows.map(() => ulid(now));
  await db.batch(
    rows.map((r, i) =>
      db
        .prepare(
          "INSERT INTO scout_ledger (id, run_id, beat_id, role, source_id, quote_exact, quote_norm, word_span_json, t_start_s, t_end_s, context_before, context_after, found_by_family, verify, match_score, crowd_signals_n, model_version, created_at) " +
            "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        )
        .bind(
          ids[i],
          r.runId,
          r.beatId ? `${r.runId}:${r.beatId}` : null,
          r.role,
          r.sourceId,
          r.quoteExact,
          r.quoteNorm,
          JSON.stringify(r.wordSpan),
          r.tStartS,
          r.tEndS,
          r.contextBefore ?? null,
          r.contextAfter ?? null,
          r.foundByFamily ?? null,
          r.verify,
          r.matchScore,
          r.crowdSignals ?? 0,
          r.modelVersion ?? null,
          now,
        ),
    ),
  );
  return ids;
}

export interface Unverified {
  id: string;
  sourceId: string;
  quoteExact: string;
  /** The window the scan read, and the hint it is allowed to give. */
  hintWordIndex: number;
  transcriptUrl: string;
}

/**
 * Finds nobody has checked, with the address of the recording to check against.
 *
 * GROUPED BY SOURCE BY THE ORDER, not by the caller: rows from one source
 * share one transcript, and a fetch per row would pull the same megabyte of
 * VTT down once for every quote found in it. The verify phase relies on this
 * ordering to fetch once and reuse.
 *
 * A row whose source has lost its transcript url is left alone rather than
 * rejected. It cannot be checked, and "we could not look" is not the same
 * answer as "it is not there" — invariant 4's reachable "nothing backs this"
 * has to mean the second one.
 */
export async function rowsToVerify(db: D1Database, runId: string, limit = 50, leave: readonly string[] = []): Promise<Unverified[]> {
  const { results } = await db
    .prepare(
      `SELECT l.id, l.source_id, l.quote_exact, l.word_span_json, s.transcript_url
         FROM scout_ledger l
         JOIN scout_sources s ON s.id = l.source_id
        WHERE l.run_id = ? AND l.verified_at IS NULL
          AND s.transcript_url IS NOT NULL AND s.transcript_url != ''
          AND l.source_id NOT IN (SELECT value FROM json_each(?))
        ORDER BY l.source_id, l.id
        LIMIT ?`,
    )
    .bind(runId, JSON.stringify(leave), limit)
    .all<{
      id: string;
      source_id: string;
      quote_exact: string;
      word_span_json: string;
      transcript_url: string;
    }>();
  return (results ?? []).map((r) => {
    let hint = 0;
    try {
      hint = Number((JSON.parse(r.word_span_json) as { startWord?: unknown }).startWord) || 0;
    } catch {
      /* A span that will not parse is a hint we do not have, which costs the
         fuzzy pass its narrowing and costs the exact pass nothing. */
    }
    return {
      id: r.id,
      sourceId: r.source_id,
      quoteExact: r.quote_exact,
      hintWordIndex: hint,
      transcriptUrl: r.transcript_url,
    };
  });
}

/**
 * The verifier's answer, written where the scan's guess was.
 *
 * THE SPAN AND THE TIMES ARE REPLACED, which is invariant 2 landing in a
 * column. The scan recorded the window it read and the model's hint; what
 * goes in here is the span that actually matched and the times read off
 * those words. A rejected row keeps the scan's window, because there is no
 * matched span to replace it with and blanking it would lose what was read.
 *
 * `verified_at` is set on every outcome including rejection. That is what
 * stops the phase re-reading the same hallucination every round, and it is
 * the timestamp the rejection rate is measured at.
 */
export async function setVerification(
  db: D1Database,
  id: string,
  v: {
    verify: Verdict;
    matchScore: number;
    span: { startWord: number; endWord: number } | null;
    tStartS: number | null;
    tEndS: number | null;
    contextBefore?: string | null;
    contextAfter?: string | null;
  },
  now = Date.now(),
): Promise<void> {
  await db
    .prepare(
      `UPDATE scout_ledger
          SET verify = ?,
              match_score = ?,
              word_span_json = COALESCE(?, word_span_json),
              t_start_s = COALESCE(?, t_start_s),
              t_end_s = COALESCE(?, t_end_s),
              context_before = COALESCE(?, context_before),
              context_after = COALESCE(?, context_after),
              verified_at = ?
        WHERE id = ?`,
    )
    .bind(
      v.verify,
      v.matchScore,
      v.span ? JSON.stringify(v.span) : null,
      v.tStartS,
      v.tEndS,
      v.contextBefore ?? null,
      v.contextAfter ?? null,
      now,
      id,
    )
    .run();
}

/** Links a copy to the original it came from, once a trace seed finds it. */
export async function setOriginalOf(db: D1Database, ledgerId: string, originalId: string): Promise<void> {
  await db.prepare("UPDATE scout_ledger SET original_of = ? WHERE id = ?").bind(originalId, ledgerId).run();
}

/* ── The snapshot ───────────────────────────────────────────────────────── */

/**
 * COUNTS, NOT ROWS, in as few queries as the shape allows.
 *
 * This is the question `scout-run.ts` asks to decide what happens next, and
 * the reason a dead run is resumable: nothing it needs lives in memory. Every
 * field is a count the database can produce.
 *
 * `queriesPending`, `candidatesUntriaged`, `sourcesUnscanned` and
 * `scansUnverified` are all "work created and not yet consumed", which in a
 * relational store is a null column rather than a queue. That is why they are
 * cheap, and why a worker dying between writing a source and triaging it
 * costs nothing — the next planner call sees the same null.
 */
export async function snapshot(
  db: D1Database,
  runId: string,
  extra: Pick<RunSnapshot, "queriesPending" | "snowballed" | "stop"> & { degradedAccepted?: boolean; /** Sources whose words couldn't be had again to check against (src/scout-job.ts). */ leave?: readonly string[] },
): Promise<RunSnapshot> {
  const one = async (sql: string): Promise<number> => {
    const row = await db.prepare(sql).bind(runId).first<{ n: number }>();
    return Number(row?.n ?? 0);
  };

  /*
   * EACH COUNT IS OF THE SAME ROWS ITS PHASE WILL PICK UP. A row counted
   * here and not offered there is a phase asked for again and again with
   * nothing to do: a source said to have a transcript and no address for it
   * was one, and so is a find whose source is one of those.
   */
  const [beats, untriaged, unscanned, verifiedRows, unranked] = await Promise.all([
    one("SELECT COUNT(*) AS n FROM scout_beats WHERE run_id = ?"),
    one("SELECT COUNT(*) AS n FROM scout_sources WHERE run_id = ? AND triage_score IS NULL"),
    one(
      "SELECT COUNT(*) AS n FROM scout_sources WHERE run_id = ? AND triage_score IS NOT NULL AND scanned = 0 " +
        "AND triage_score >= 0 AND transcript != 'none' AND transcript_url IS NOT NULL AND transcript_url != ''",
    ),
    one("SELECT COUNT(*) AS n FROM scout_ledger WHERE run_id = ? AND verify = 'verified'"),
    one("SELECT COUNT(*) AS n FROM scout_ledger WHERE run_id = ? AND verify = 'verified' AND rank IS NULL"),
  ]);

  const { results: items } = await db
    .prepare(
      "SELECT i.id AS id, i.status AS status FROM job_items i " +
        "JOIN jobs j ON j.id = i.job_id WHERE j.ref_id = ?",
    )
    .bind(runId)
    .all<{ id: string; status: ItemStatus }>();
  /*
   * AND EVERY SEARCH IS AN ITEM, read off the row it already has.
   *
   * `completion` won't call a job with no items complete, and nothing has
   * ever written one for a Scout run: so no run could reach `done`, whatever
   * it had found. Its sources and its finds are counted above, and a phase
   * is owed while any is left; what is missing is whether anything was
   * looked for at all. A search that got an answer, empty or not, is work
   * done. When not one did there are still none, and that is right: nobody
   * has looked, and the run may not say it found nothing (invariant 7). One
   * refused among others is in the diligence log, where a person reads it.
   */
  const { results: answered } = await db.prepare("SELECT id FROM scout_searches WHERE run_id = ? AND outcome = 'ok'").bind(runId).all<{ id: string }>();
  const looked = (answered ?? []).map((x) => ({ id: x.id, status: "succeeded" as ItemStatus }));

  return {
    decomposed: beats > 0,
    rounds: extra.stop.rounds,
    queriesPending: extra.queriesPending,
    candidatesUntriaged: untriaged,
    sourcesUnscanned: unscanned,
    /*
     * A FIND NOBODY HAS CHECKED. This counted something else and was
     * therefore always zero, so the planner never once asked for verify.
     *
     * It read: a source scanned with a yield that has NO ledger row — which
     * assumed the VERIFIER writes the row. The scan writes it, unverified,
     * and it is right to: a find that existed only after verification would
     * be lost entirely by a worker that died between the two, and invariant
     * 7 is the rule that a half-finished job must not look finished. So the
     * row appears the moment it is found, saying nothing has checked it.
     *
     * Which makes the gap between scanning and checking a property of the
     * ROW, not of the source, and `verified_at IS NULL` is where it lives.
     */
    scansUnverified: Number(
      (
        await db
          .prepare(
            "SELECT COUNT(*) AS n FROM scout_ledger l JOIN scout_sources s ON s.id = l.source_id WHERE l.run_id = ? AND l.verified_at IS NULL " +
              "AND s.transcript_url IS NOT NULL AND s.transcript_url != '' AND l.source_id NOT IN (SELECT value FROM json_each(?))",
          )
          .bind(runId, JSON.stringify(extra.leave ?? []))
          .first<{ n: number }>()
      )?.n ?? 0,
    ),
    verifiedRows,
    /* In order when every verified moment has a place in it. It asked whether the run was already over, which it can't be until this has happened: nothing ever put them in order, so a run that found something could never finish. */
    reduced: unranked === 0,
    snowballed: extra.snowballed,
    items: [...(items ?? []).map((i) => ({ id: i.id, status: i.status })), ...looked],
    ...(extra.degradedAccepted === undefined ? {} : { degradedAccepted: extra.degradedAccepted }),
    stop: extra.stop,
  };
}

/* ── The diligence log ──────────────────────────────────────────────────── */

export interface Diligence {
  queriesRun: number;
  queriesRefused: number;
  sourcesExamined: number;
  sourcesRead: number;
  sourcesLinkOnly: number;
  candidatesScanned: number;
  verified: number;
  paraphrase: number;
  rejected: number;
  /** The measurement that gates a model swap. */
  rejectionRate: number;
}

/**
 * What was tried, for the dispute file.
 *
 * Spec section 4: "A diligence log export: queries run, sources examined,
 * counterpoints sought, rejections." This is the counting half; the rows are
 * already there, and the point of the export is that they always were.
 *
 * `queriesRefused` is separated on purpose. A run that issued thirty queries
 * and a run that issued six and was refused twenty-four look identical in a
 * single total, and only one of them has done the work.
 */
export async function diligence(db: D1Database, runId: string): Promise<Diligence> {
  const { results: searches } = await db
    .prepare("SELECT outcome, COUNT(*) AS n FROM scout_searches WHERE run_id = ? GROUP BY outcome")
    .bind(runId)
    .all<{ outcome: string; n: number }>();
  const { results: sources } = await db
    .prepare("SELECT transcript, scanned, COUNT(*) AS n FROM scout_sources WHERE run_id = ? GROUP BY transcript, scanned")
    .bind(runId)
    .all<{ transcript: string; scanned: number; n: number }>();
  const { results: ledger } = await db
    .prepare("SELECT verify, COUNT(*) AS n FROM scout_ledger WHERE run_id = ? GROUP BY verify")
    .bind(runId)
    .all<{ verify: Verdict; n: number }>();

  const q = Object.fromEntries((searches ?? []).map((r) => [r.outcome, Number(r.n)]));
  const v = Object.fromEntries((ledger ?? []).map((r) => [r.verify, Number(r.n)]));

  let examined = 0;
  let read = 0;
  let linkOnly = 0;
  let scanned = 0;
  for (const r of sources ?? []) {
    const n = Number(r.n);
    examined += n;
    if (r.transcript === "none") linkOnly += n;
    else read += n;
    if (r.scanned) scanned += n;
  }

  const verified = v.verified ?? 0;
  const rejected = v.rejected ?? 0;
  const decided = verified + rejected;

  return {
    queriesRun: q.ok ?? 0,
    queriesRefused: (q.quota_exhausted ?? 0) + (q.failed ?? 0) + (q.skipped_duplicate ?? 0),
    sourcesExamined: examined,
    sourcesRead: read,
    sourcesLinkOnly: linkOnly,
    candidatesScanned: scanned,
    verified,
    paraphrase: v.paraphrase ?? 0,
    rejected,
    /* A paraphrase is a human's decision, not a failure, so it is counted and
       kept out of the ratio — otherwise a careful prompt scores worse than an
       inventive one. */
    rejectionRate: decided ? Number((rejected / decided).toFixed(4)) : 0,
  };
}

/* ── What the stopping rule measures ───────────────────────────────────── */

/**
 * THE RUN'S OWN COUNTERS, which the planner had been handed as zeroes.
 *
 * `runScoutPhase` built its stop state with `rounds: 0, sourcesScanned: 0,
 * spendUsd: 0` written in literally, and a one-point curve. decideStop reads
 * all four:
 *
 *   if (state.rounds >= budget.maxRounds)        — never, 0 >= 4 is false
 *   if (state.sourcesScanned >= budget.maxSources)  — never
 *   if (state.spendUsd >= budget.maxSpendUsd)    — never
 *   knee(state.curve)                            — needs more than one point
 *
 * So Spec 18's three budgets — four rounds, forty sources, $1.50 — could not
 * fire, and neither could the knee. Every one of them is a count over rows
 * already written, which is why this is a read rather than a new column.
 *
 * SPEND IS THE SEARCHES AND THE MODEL CALLS. `scout_searches.cost_usd` is
 * what each search cost. The model calls (decompose, expand, scan, reduce)
 * are each a row in `model_calls` with the job that made them
 * (src/call-ledger.ts), and a Scout job names its run in `jobs.ref_id`, so
 * a run's calls are a join. Until 4 Dec only the searches were summed and
 * the cap fired late. Calls an account's own key paid for count too: the
 * ceiling is what the run costs, whoever is paying.
 */
/** Which family found which source, kept once per pair: the second family's find of a source is the overlap, not a duplicate. */
export async function writeSourceFamilies(
  db: D1Database,
  runId: string,
  rows: Array<{ adapter: string; externalId: string; family: string }>,
  now = Date.now(),
): Promise<void> {
  if (!rows.length) return;
  await db.batch(
    rows.map((r) =>
      db
        .prepare("INSERT OR IGNORE INTO scout_source_families (run_id, adapter, external_id, family, first_at) VALUES (?, ?, ?, ?, ?)")
        .bind(runId, r.adapter, r.externalId, r.family, now),
    ),
  );
}

/**
 * THE CROSS-CHECK'S FOUR NUMBERS, counted in verified moments: how many sit
 * in a source the direct queries found (n1), in one the crowd queries found
 * (n2), in one both found (m), and how many there are (found). A moment in a
 * source neither of those two families found — a snowballed one — counts in
 * `found` only. Read from the rows each time, as every other input to the
 * stop is.
 */
export async function recaptureCounts(db: D1Database, runId: string): Promise<{ n1: number; n2: number; m: number; found: number }> {
  const by = (family: string) =>
    `EXISTS (SELECT 1 FROM scout_source_families f WHERE f.run_id = s.run_id AND f.adapter = s.adapter AND f.external_id = s.external_id AND f.family = '${family}')`;
  const r = await db
    .prepare(
      `SELECT COALESCE(SUM(d), 0) AS n1, COALESCE(SUM(c), 0) AS n2, COALESCE(SUM(d AND c), 0) AS m, COUNT(*) AS found
         FROM (SELECT ${by("direct")} AS d, ${by("crowd")} AS c
                 FROM scout_ledger l JOIN scout_sources s ON s.id = l.source_id
                WHERE l.run_id = ? AND l.verify = 'verified')`,
    )
    .bind(runId)
    .first<{ n1: number; n2: number; m: number; found: number }>();
  return { n1: Number(r?.n1 ?? 0), n2: Number(r?.n2 ?? 0), m: Number(r?.m ?? 0), found: Number(r?.found ?? 0) };
}

export async function runCounters(
  db: D1Database,
  runId: string,
): Promise<{ rounds: number; sourcesScanned: number; spendUsd: number }> {
  const [run, scanned, spend, calls] = await Promise.all([
    db.prepare("SELECT rounds FROM scout_runs WHERE id = ?").bind(runId).first<{ rounds: number }>(),
    db
      .prepare("SELECT COUNT(*) AS n FROM scout_sources WHERE run_id = ? AND scanned = 1")
      .bind(runId)
      .first<{ n: number }>(),
    db
      .prepare("SELECT COALESCE(SUM(cost_usd), 0) AS n FROM scout_searches WHERE run_id = ?")
      .bind(runId)
      .first<{ n: number }>(),
    db
      .prepare("SELECT COALESCE(SUM(m.cost_usd), 0) AS n FROM model_calls m JOIN jobs j ON j.id = m.job_id WHERE j.ref_id = ? AND j.type = 'scout'")
      .bind(runId)
      .first<{ n: number }>(),
  ]);
  return {
    rounds: Number(run?.rounds ?? 0),
    sourcesScanned: Number(scanned?.n ?? 0),
    spendUsd: Number(spend?.n ?? 0) + Number(calls?.n ?? 0),
  };
}

/**
 * The curve the knee is found on: verified moments against queries issued.
 *
 * Built from the rows rather than stored, which is the same argument the
 * curve's own comment in scout-job makes about the coverage — "a measurement
 * held in a message is a measurement that drifts".
 *
 * ONE POINT PER QUERY, in the order they were issued, each carrying how many
 * rows had been VERIFIED by the time that query went out. `verified_at` is
 * what makes this possible and is the column that exists for it. The leading
 * (0, 0) is kept because the knee is measured from the chord between the
 * first and last points and a curve starting at the first query would be
 * measuring from halfway up.
 */
export async function searchCurve(db: D1Database, runId: string): Promise<Array<{ queries: number; verified: number }>> {
  const [{ results: issued }, { results: verified }] = await Promise.all([
    db
      .prepare(
        "SELECT issued_at AS at FROM scout_searches WHERE run_id = ? AND outcome = 'ok' ORDER BY issued_at",
      )
      .bind(runId)
      .all<{ at: number }>(),
    db
      .prepare(
        "SELECT verified_at AS at FROM scout_ledger WHERE run_id = ? AND verify = 'verified' " +
          "AND verified_at IS NOT NULL ORDER BY verified_at",
      )
      .bind(runId)
      .all<{ at: number }>(),
  ]);

  const stamps = (verified ?? []).map((r) => Number(r.at));
  const curve = [{ queries: 0, verified: 0 }];
  (issued ?? []).forEach((q, i) => {
    const at = Number(q.at);
    /* Verified rows are already in order, so a count of those at or before
       this query is a walk rather than a scan per point. */
    let n = 0;
    while (n < stamps.length && stamps[n] <= at) n += 1;
    curve.push({ queries: i + 1, verified: n });
  });
  return curve;
}

/** Whether the run has come to its own end. */
export async function runOver(db: D1Database, runId: string): Promise<boolean> {
  const r = await db.prepare("SELECT status FROM scout_runs WHERE id = ?").bind(runId).first<{ status: string }>();
  return r?.status === "done" || r?.status === "stopped";
}

/* ── Seeds ─────────────────────────────────────────────────────────────── */

export interface SeedIn {
  kind: string;
  value: string;
  support: number;
  why: string;
  queriesN: number;
}

/**
 * The seeds a round raised, so the next round does not raise them again.
 *
 * snowball() takes `alreadySeeded` for exactly one reason, in its own words:
 * "without this a run derives the same phrase every round, searches it, finds
 * the rows it came from, and spends the budget going in a circle." That set
 * has to outlive the message that carried the round, because a redelivery
 * would otherwise re-raise every seed and pay for every query again.
 *
 * Written here and read by `seedsRaised` below. It is also the only record of
 * WHY a round asked what it asked, which is the half of the diligence log
 * that explains the queries rather than listing them.
 */
export async function writeSeeds(db: D1Database, runId: string, round: number, seeds: SeedIn[], now = Date.now()): Promise<void> {
  if (!seeds.length) return;
  await db.batch(
    seeds.map((s) =>
      db
        .prepare(
          "INSERT OR IGNORE INTO scout_seeds (id, run_id, round, kind, value, support, why, queries_n, created_at) " +
            "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
        )
        .bind(ulid(now), runId, round, s.kind, s.value, s.support, s.why, s.queriesN, now),
    ),
  );
}

/** Every seed this run has already raised, as snowball's own seedKey. */
export async function seedsRaised(db: D1Database, runId: string): Promise<string[]> {
  const { results } = await db
    .prepare("SELECT kind, value FROM scout_seeds WHERE run_id = ?")
    .bind(runId)
    .all<{ kind: string; value: string }>();
  return (results ?? []).map((r) => r.kind + "\u0000" + String(r.value).trim().toLowerCase());
}

/**
 * A round has closed. Spec 18's round budget counts these.
 *
 * Incremented by the snowball phase, which is what a round ENDS with — see
 * nextStep's "KEEP GOING, AND A ROUND ENDS WITH SNOWBALL". Nothing incremented
 * it before, so `scout_runs.rounds` was written back as 0 every time the row
 * was refreshed and the four-round cap was unreachable.
 */
export async function closeRound(db: D1Database, runId: string): Promise<number> {
  await db.prepare("UPDATE scout_runs SET rounds = rounds + 1 WHERE id = ?").bind(runId).run();
  const row = await db.prepare("SELECT rounds FROM scout_runs WHERE id = ?").bind(runId).first<{ rounds: number }>();
  return Number(row?.rounds ?? 0);
}

/**
 * The verified rows snowball seeds from, in the shape scout-reduce defines.
 *
 * Only verified. snowball() filters again on arrival — belt and braces, and
 * its own comment says why: seeding from a paraphrase spends real searches on
 * a phrase that may not have been said, and seeding from a rejection sends the
 * run after a fabrication.
 */
export async function verifiedRows(db: D1Database, runId: string): Promise<LedgerRow[]> {
  const { results } = await db
    .prepare(
      "SELECT l.id AS id, l.beat_id AS beat_id, l.verify AS verify, l.quote_exact AS quote_exact, " +
        "l.t_start_s AS t_start_s, l.t_end_s AS t_end_s, l.context_before AS context_before, " +
        "l.context_after AS context_after, l.source_id AS source_id, l.crowd_signals_n AS crowd_signals_n, " +
        "l.original_of AS original_of, s.title AS title, s.channel AS channel, s.kind AS kind, " +
        "s.published_at AS published_at FROM scout_ledger l " +
        "LEFT JOIN scout_sources s ON s.id = l.source_id " +
        "WHERE l.run_id = ? AND l.verify = 'verified' ORDER BY l.created_at",
    )
    .bind(runId)
    .all<Record<string, unknown>>();

  return (results ?? []).map((r) => ({
    id: String(r.id),
    beatId: String(r.beat_id ?? ""),
    verify: "verified" as Verdict,
    quoteExact: String(r.quote_exact ?? ""),
    tStartS: Number(r.t_start_s ?? 0),
    tEndS: Number(r.t_end_s ?? 0),
    ...(r.context_before == null ? {} : { contextBefore: String(r.context_before) }),
    ...(r.context_after == null ? {} : { contextAfter: String(r.context_after) }),
    sourceId: String(r.source_id ?? ""),
    ...(r.title == null ? {} : { sourceTitle: String(r.title) }),
    ...(r.channel == null ? {} : { sourceChannel: String(r.channel) }),
    ...(r.kind == null ? {} : { sourceKind: String(r.kind) }),
    ...(r.published_at == null ? {} : { publishedAt: Number(r.published_at) }),
    crowdSignals: Number(r.crowd_signals_n ?? 0),
    originalOf: r.original_of == null ? null : String(r.original_of),
  }));
}
