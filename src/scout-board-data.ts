/**
 * THE BOARD'S DATA, from the rows.
 *
 * `src/ui/pages/board.ts` renders; this is what it renders. Split because
 * the renderer was built against the prototype and tested with fixtures, and
 * a renderer that also queried would have had to be tested with a database —
 * which is how a surface ends up only being checkable one way.
 *
 * EVERY ROW IS A LEDGER ROW OR A CROWD ROW, and the board's distinction
 * between them is not about quality. A verified row is a quote checked
 * against its source; a crowd row is a place fans point at that Scout could
 * not read. The second is not worse evidence — it is not evidence yet, and
 * the board says so with a different chip and a different button.
 */

import { boardRunId } from "./scout-night.ts";
import type { BoardBeat, BoardData, BoardRow, AcqState, CrowdKind, Route, Traced } from "./ui/pages/board.ts";
import { ghostsFor } from "./scout-external.ts";
import { deepLink } from "./scout-mission.ts";
import { isCopy } from "./scout-trace.ts";
import { coverage, quotedBy, whenSaid, type DossierRow } from "./dossier.ts";

interface LedgerJoin {
  id: string;
  beat_id: string | null;
  quote_exact: string;
  t_start_s: number;
  context_before: string | null;
  context_after: string | null;
  verify: string;
  /* When the verifier LOOKED, not when it agreed. A rejection with this set
     has been checked and come back empty; one without has not been looked at
     yet, because the scan writes every find as rejected. */
  verified_at: number | null;
  crowd_signals_n: number;
  title: string | null;
  channel: string | null;
  host: string | null;
  transcript: string | null;
  published_at: number | null;
  url: string | null;
  kind: string | null;
  original_of: string | null;
  /* Where the shared index traced it (src/quote-index.ts), when no row of this run did. */
  q_adapter: string | null;
  q_url: string | null;
  q_t: number | null;
  q_channel: string | null;
  q_title: string | null;
  q_published_at: number | null;
}

/**
 * WHICH OF THE THREE A ROW IS, as its own function so it can be tested.
 *
 * It was a ternary inside a map and the test for it could only reach the
 * CHIPS, not the decision — so restoring the bug (drawing a rejection as a
 * crowd row) failed nothing. A decision worth making is a decision worth
 * naming.
 *
 * `verifiedAt` is what tells a CHECKED rejection from an unchecked one. The
 * scan writes every find as `rejected` because nothing has looked yet, so a
 * row is only unbacked once somebody looked and came back empty — a row
 * still waiting on the verifier is a crowd row, not a fabrication.
 */
export function kindOf(verify: string, verifiedAt: number | null): "verified" | CrowdKind {
  if (verify === "verified") return "verified";
  if (verify === "rejected" && verifiedAt) return "unbacked";
  return "crowd";
}

/** Month precision, which is what a credit line carries. */
const when = (ms: number | null): string => {
  if (!ms) return "";
  const d = new Date(ms);
  return `${d.toLocaleString("en-GB", { month: "short", timeZone: "UTC" })} ${d.getUTCFullYear()}`;
};

/**
 * How this footage would arrive, from whether its transcript was readable.
 *
 * The board's route chip, derived rather than stored: `yours` is the user's
 * own capture, `feed` is a source that publishes its file, and everything
 * else is a mission. A column would be a second place for this to be wrong.
 */
function routeOf(transcript: string | null): Route {
  if (transcript === "yours") return "yours";
  if (transcript === "native" || transcript === "transcribed") return "feed";
  return "mission";
}

/** Where the footage is now, as against how it would arrive. */
function acqOf(transcript: string | null): AcqState {
  if (transcript === "yours") return "owned";
  return "scouted";
}

export async function boardFor(db: D1Database, projectId: string): Promise<BoardData> {
  /* The latest run for this project. A board showing several runs at once
     would mix two diligence records into one claim. A night's look that has
     found nothing is passed over, so it can't empty the board (src/scout-night.ts). */
  const shown = await boardRunId(db, projectId);
  const run = shown ? await db.prepare("SELECT * FROM scout_runs WHERE id = ?").bind(shown).first<Record<string, unknown>>() : null;

  const empty: BoardData = {
    verifiedMoments: 0,
    crowdRows: 0,
    beats: [],
    stopped: false,
    sourcesRead: 0,
    sourcesLinkOnly: 0,
    candidatesScanned: 0,
  };
  if (!run) return empty;

  const runId = String(run.id);
  const [{ results: beats }, { results: rows }, { results: tried }, { results: sources }] = await Promise.all([
    db
      .prepare("SELECT * FROM scout_beats WHERE run_id = ? ORDER BY idx")
      .bind(runId)
      .all<Record<string, unknown>>(),
    db
      .prepare(
        "SELECT l.*, s.title AS title, s.channel AS channel, s.adapter AS host, s.transcript AS transcript, s.url AS url, " +
          "s.published_at AS published_at, s.kind AS kind, q.adapter AS q_adapter, q.url AS q_url, q.t_start_s AS q_t, " +
          "q.channel AS q_channel, q.title AS q_title, q.published_at AS q_published_at FROM scout_ledger l " +
          "LEFT JOIN scout_sources s ON s.id = l.source_id LEFT JOIN scout_traces tr ON tr.ledger_id = l.id " +
          "LEFT JOIN quote_pointers q ON q.id = tr.pointer_id WHERE l.run_id = ? ORDER BY l.created_at",
      )
      .bind(runId)
      .all<LedgerJoin>(),
    /* Only the ones that got an answer: a search YouTube was never asked, for want of a key, was not tried. */
    db
      .prepare(
        "SELECT beat_id, COUNT(*) AS n, COUNT(DISTINCT family) AS fams " +
          "FROM scout_searches WHERE run_id = ? AND outcome = 'ok' GROUP BY beat_id",
      )
      .bind(runId)
      .all<{ beat_id: string | null; n: number; fams: number }>(),
    db
      .prepare("SELECT transcript, scanned, COUNT(*) AS n FROM scout_sources WHERE run_id = ? GROUP BY transcript, scanned")
      .bind(runId)
      .all<{ transcript: string; scanned: number; n: number }>(),
  ]);

  const triedBy = new Map((tried ?? []).map((t) => [String(t.beat_id ?? ""), Number(t.n)]));
  /* How many of the five families a beat's queries actually used, so the gap
     sentence can say it rather than assert a number. */
  const famsBy = new Map((tried ?? []).map((t) => [String(t.beat_id ?? ""), Number(t.fams)]));

  const byBeat = new Map<string, BoardRow[]>();
  let verifiedMoments = 0;
  let crowdRows = 0;

  /* Read per project: a ghost belongs to the cut, whichever run found it. */
  const ghosts = await ghostsFor(db, projectId);
  const attached = new Set(ghosts.map((g) => g.ledgerId));

  const byId = new Map((rows ?? []).map((r) => [String(r.id), r]));
  /* The Dossier (src/dossier.ts): the verified finds as a record — by when they were said, by beat and year, and who else carried them. */
  const dossierRows: DossierRow[] = [];
  const carriers = quotedBy(
    (rows ?? [])
      .filter((r) => r.verify === "verified")
      .map((r) => ({ ledgerId: String(r.id), originalOf: r.original_of == null ? null : String(r.original_of), sourceName: r.title ?? r.channel ?? "unknown source" })),
  );
  const creditOf = (r: LedgerJoin): string =>
    [`Source: ${r.channel ?? "unknown"}`, r.host ?? "", when(r.published_at)].filter(Boolean).join(" · ");

  for (const r of rows ?? []) {
    const verified = r.verify === "verified";
    /* Traced: the words, followed back to where they were first said (src/scout-trace.ts). The credit names
       the original first and the copy as a "via" — the person who said it, then the person who found it. */
    const original = verified && r.original_of ? byId.get(String(r.original_of)) : undefined;
    /* Traced through the shared index: drawn the same way, from the pointer. */
    const pointed: LedgerJoin | undefined =
      verified && !original && r.q_url
        ? { ...r, title: r.q_title, channel: r.q_channel, host: r.q_adapter, url: r.q_url, t_start_s: Number(r.q_t), published_at: r.q_published_at }
        : undefined;
    const first = original ?? pointed;
    const trace: Traced | undefined = !verified || !isCopy(r.kind)
      ? undefined
      : first
      ? {
          found: true,
          sourceName: first.title ?? first.channel ?? "unknown source",
          url: first.url ? deepLink(first.url, Number(first.t_start_s)) : null,
          tS: Number(first.t_start_s),
        }
      : { found: false, copyKind: String(r.kind) };
    if (verified) verifiedMoments += 1;
    else crowdRows += 1;

    const row: BoardRow = {
      /*
       * THREE VERDICTS, THREE THINGS — and this used to be two.
       *
       * A paraphrase is a near-miss: the words are close, the moment is
       * probably real, and it is worth a look. A REJECTION is the verifier
       * having searched the source and not found the quote at all — the
       * model made it up. Drawing both as CROWD rows put a fabricated quote
       * on the board with a timestamp, a credit line and a button offering
       * to go and capture it.
       *
       * `verified_at` is what tells a checked rejection from an unchecked
       * one: the scan writes every find as `rejected` because nothing has
       * looked yet, so a row is only UNBACKED once somebody has looked and
       * come back empty.
       */
      kind: kindOf(r.verify, r.verified_at),
      acq: acqOf(r.transcript),
      route: routeOf(r.transcript),
      text: r.quote_exact,
      tS: Number(r.t_start_s),
      sourceName: r.title ?? r.channel ?? "unknown source",
      host: r.host ?? "",
      ...(r.context_before ? { before: r.context_before } : {}),
      ...(r.context_after ? { after: r.context_after } : {}),
      credit:
        r.transcript === "yours"
          ? "no credit needed — your own capture"
          : first
          ? `${creditOf(first)} · via ${r.channel ?? r.title ?? "a compilation"}`
          : creditOf(r),
      ...(r.crowd_signals_n ? { crowdSignals: Number(r.crowd_signals_n) } : {}),
      ledgerId: String(r.id),
      url: r.url ? deepLink(r.url, Number(r.t_start_s)) : null,
      ...(verified && attached.has(String(r.id)) ? { attached: true } : {}),
      ...(trace ? { trace } : {}),
      ...(carriers.has(String(r.id)) ? { quotedBy: carriers.get(String(r.id)) } : {}),
    };
    if (verified) {
      dossierRows.push({
        ledgerId: String(r.id),
        beatId: String(r.beat_id ?? ""),
        text: r.quote_exact,
        sourceName: row.sourceName,
        publishedAt: r.published_at == null ? null : Number(r.published_at),
        tS: Number(r.t_start_s),
        url: row.url ?? null,
        ...(r.host ? { host: r.host } : {}),
      });
    }
    const key = String(r.beat_id ?? "");
    byBeat.set(key, [...(byBeat.get(key) ?? []), row]);
  }

  let sourcesRead = 0;
  let sourcesLinkOnly = 0;
  let candidatesScanned = 0;
  for (const s of sources ?? []) {
    const n = Number(s.n);
    if (s.transcript === "none") sourcesLinkOnly += n;
    else sourcesRead += n;
    if (s.scanned) candidatesScanned += n;
  }

  const boardBeats: BoardBeat[] = (beats ?? []).map((b) => ({
    /* The beat's own id, as the board shows it — B1, not `<run>:B1`. */
    id: String(b.id).slice(runId.length + 1),
    name: String(b.name),
    role: (b.role === "counter" ? "counter" : b.role === "outside" ? "context" : "subject") as BoardBeat["role"],
    behaviour: String(b.behaviour),
    needMin: Number(b.need_min),
    rows: byBeat.get(String(b.id)) ?? [],
    queriesTried: triedBy.get(String(b.id)) ?? 0,
    familiesTried: famsBy.get(String(b.id)) ?? 0,
  }));

  return {
    projectId,
    verifiedMoments,
    crowdRows,
    beats: boardBeats,
    /*
     * STOPPED IS READ OFF THE RUN, not inferred from the rows. A gap is only
     * a gap once the looking has finished, and a board that decided for
     * itself would call a beat short mid-run — which is the distinction
     * scout-run.ts exists to keep.
     */
    stopped: run.status === "done" || run.status === "stopped",
    sourcesRead,
    sourcesLinkOnly,
    candidatesScanned,
    /* Read per project rather than per run: a ghost belongs to the cut, and
       a second Scout run over the same project does not drop the missions
       the first one's finds opened. */
    dossier: {
      when: whenSaid(dossierRows),
      cover: coverage(
        (beats ?? []).map((b) => ({ id: String(b.id), name: String(b.name), tried: triedBy.get(String(b.id)) ?? 0 })),
        dossierRows,
      ),
    },
    ghosts: ghosts.map((g) => ({
      ledgerId: g.ledgerId,
      quote: g.quote,
      inS: g.inS,
      url: g.url,
      state: g.state,
    })),
  };
}
