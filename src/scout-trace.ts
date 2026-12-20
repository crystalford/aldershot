/**
 * TRACED: a quote found in somebody's compilation, followed back to where it
 * was first said.
 *
 * The canvas's line for it: "Followed back to where it first appeared — the
 * programme, the paper, the date." Spec 18 asks for it in three places — the
 * reduce step's duplicate links (`original_of`), the snowball's trace seeds
 * (go and search for the stream a compilation was cut from), and the credit
 * chain ("chains credit the original (*via* the compilation)") — and until
 * this file only the middle one ran. The seeds searched for originals and,
 * when a search found one, nothing noticed: `setOriginalOf` had no caller, so
 * every compilation stayed a compilation for ever and its credit named the
 * clipper.
 *
 * NO MODEL. Two verified rows are the same moment when the same run of words
 * is in both. Both quotes have already been checked against their own
 * recordings, word for word, by the verifier, so the comparison is between
 * two things known to have been said — a count, not a judgement. The
 * direction (which is the copy) is orientDuplicate's, which already decided
 * it from the kinds and the dates; this file only finds the pairs.
 *
 * AND THE CREDITS. A credit is "written automatically at verify time" (spec
 * 18 §6) and nothing wrote one: `scout_attributions` had a reader (the
 * dispute file, and through it Before you post) and no writer, so every
 * Scout clip in every cut reported "No credit written". Writing them here,
 * after the verifier and after the tracing, is what makes the chain come out
 * right the first time and correct itself when an original turns up later.
 */

import { normTokens } from "./scout-verify.ts";
import { orientDuplicate, type LedgerRow } from "./scout-reduce.ts";
import { creditFor, type Source } from "./scout-credit.ts";
import { fileOriginal, lookUp, pointerId, type Pointer } from "./quote-index.ts";
import { deepLink } from "./scout-mission.ts";

/** A row from a source that carries somebody else's words. */
export const isCopy = (kind: string | null | undefined): boolean => kind === "compilation" || kind === "reupload";

/**
 * THE SAME RUN OF WORDS, AND ENOUGH OF IT.
 *
 * Five words at least, because a shorter run is a phrase people say ("I don't
 * know what to tell you") rather than a moment. And at least six tenths of
 * the shorter quote, because a compilation trims: the clipper cuts in late
 * and out early, so the copy is usually a stretch of the original, and a
 * five-word overlap between two forty-word quotes is two people using the
 * same phrase.
 */
export const TRACE_MIN_RUN = 5;
export const TRACE_SHARE = 0.6;

/** The longest stretch of words two quotes share, in order and unbroken. */
export function sharedRun(a: string[], b: string[]): number {
  let best = 0;
  let prev = new Array<number>(b.length + 1).fill(0);
  for (let i = 1; i <= a.length; i++) {
    const cur = new Array<number>(b.length + 1).fill(0);
    for (let j = 1; j <= b.length; j++) {
      if (a[i - 1] === b[j - 1]) {
        cur[j] = prev[j - 1] + 1;
        if (cur[j] > best) best = cur[j];
      }
    }
    prev = cur;
  }
  return best;
}

export function sameWords(a: string, b: string): boolean {
  const ta = normTokens(a);
  const tb = normTokens(b);
  const shorter = Math.min(ta.length, tb.length);
  const run = sharedRun(ta, tb);
  return run >= TRACE_MIN_RUN && run >= TRACE_SHARE * shorter;
}

export interface TraceLink {
  copyId: string;
  originalId: string;
}

/**
 * Which copies can now be linked to where they first appeared.
 *
 * A row already traced is left alone: the link was made on what was known
 * then, and moving it under a person who may have put that credit in a cut is
 * a change nobody asked for.
 *
 * WHERE IT FIRST APPEARED, not merely another copy. When the match is itself
 * a copy with an original, the link goes to that original — a compilation of
 * a compilation credits the stream. And among several matches the one that is
 * not a copy wins, then the earliest published.
 */
export function traceCopies(rows: LedgerRow[]): TraceLink[] {
  const byId = new Map(rows.map((r) => [r.id, r]));
  /* Follows the links already made to the end, with a guard: a cycle in
     `original_of` is a board that cannot render. */
  const root = (r: LedgerRow): LedgerRow => {
    const seen = new Set<string>([r.id]);
    let at = r;
    while (at.originalOf && byId.has(at.originalOf) && !seen.has(at.originalOf)) {
      seen.add(at.originalOf);
      at = byId.get(at.originalOf)!;
    }
    return at;
  };

  const links: TraceLink[] = [];
  for (const r of rows) {
    if (!isCopy(r.sourceKind) || r.originalOf) continue;
    const found: LedgerRow[] = [];
    for (const other of rows) {
      if (other.id === r.id || other.sourceId === r.sourceId) continue;
      if (!sameWords(r.quoteExact, other.quoteExact)) continue;
      /* orientDuplicate decides which is the copy; only a pair where THIS row
         comes out as the copy is a trace for it. */
      const [copy] = orientDuplicate(r, other);
      if (copy.id !== r.id) continue;
      const first = root(other);
      if (first.id === r.id) continue;
      found.push(first);
    }
    if (!found.length) continue;
    found.sort(
      (a, b) =>
        Number(isCopy(a.sourceKind)) - Number(isCopy(b.sourceKind)) ||
        (a.publishedAt ?? Infinity) - (b.publishedAt ?? Infinity),
    );
    links.push({ copyId: r.id, originalId: found[0].id });
  }
  return links;
}

/* ── Writing it down ────────────────────────────────────────────────────── */

interface Row {
  id: string;
  beat_id: string | null;
  quote_exact: string;
  t_start_s: number;
  t_end_s: number;
  source_id: string;
  original_of: string | null;
  channel: string | null;
  title: string | null;
  kind: string | null;
  adapter: string | null;
  external_id: string | null;
  transcript: string | null;
  url: string | null;
  published_at: number | null;
  /* Traced through the shared index (src/quote-index.ts), not to a row of this run. */
  pointer_id: string | null;
}

const sourceOf = (r: Row): Source => ({
  id: r.source_id,
  channel: r.channel ?? r.title ?? "unknown",
  platform: r.adapter ?? "",
  ...(r.published_at == null ? {} : { publishedAt: Number(r.published_at) }),
  url: r.url ?? "",
  ...(r.kind == null ? {} : { kind: r.kind }),
});

/* A pointer's link lands at its moment, as an in-run original's does. */
const sourceOfPointer = (p: Pointer): Source => ({
  id: pointerId(p),
  channel: p.channel ?? p.title ?? "unknown",
  platform: p.adapter,
  ...(p.publishedAt == null ? {} : { publishedAt: p.publishedAt }),
  url: deepLink(p.url, p.tStartS),
});

export const pointerOf = (r: Record<string, unknown>): Pointer => ({
  adapter: String(r.adapter),
  externalId: String(r.external_id),
  url: String(r.url),
  tStartS: Number(r.t_start_s),
  channel: r.channel == null ? null : String(r.channel),
  title: r.title == null ? null : String(r.title),
  publishedAt: r.published_at == null ? null : Number(r.published_at),
});

/** One credit per moment, so its id is the moment's. Written twice is written once. */
export const creditId = (ledgerId: string): string => `cr-${ledgerId}`;

/**
 * After the verifier: link what can be linked, and write every verified
 * moment's credit. Returns how many copies were traced this time.
 *
 * A CREDIT IS REWRITTEN ONLY WHEN ITS CHAIN CHANGED. A moment's credit is
 * written once, from what was known then; when its original turns up later
 * the line becomes the chain, and `removed` is left as it was — a credit a
 * person took off stays off, with the right words still under it.
 */
export async function traceRun(db: D1Database, runId: string): Promise<{ traced: number; credits: number }> {
  const { results } = await db
    .prepare(
      "SELECT l.id AS id, l.beat_id AS beat_id, l.quote_exact AS quote_exact, l.t_start_s AS t_start_s, " +
        "l.t_end_s AS t_end_s, l.source_id AS source_id, l.original_of AS original_of, " +
        "s.channel AS channel, s.title AS title, s.kind AS kind, s.adapter AS adapter, s.url AS url, " +
        "s.published_at AS published_at, s.external_id AS external_id, s.transcript AS transcript, " +
        "t.pointer_id AS pointer_id FROM scout_ledger l LEFT JOIN scout_sources s ON s.id = l.source_id " +
        "LEFT JOIN scout_traces t ON t.ledger_id = l.id " +
        "WHERE l.run_id = ? AND l.verify = 'verified' ORDER BY l.created_at",
    )
    .bind(runId)
    .all<Row>();
  const rows = results ?? [];
  if (!rows.length) return { traced: 0, credits: 0 };

  const links = traceCopies(
    rows.map((r) => ({
      id: r.id,
      beatId: r.beat_id ?? "",
      verify: "verified",
      quoteExact: r.quote_exact,
      tStartS: Number(r.t_start_s),
      tEndS: Number(r.t_end_s),
      sourceId: r.source_id,
      ...(r.kind == null ? {} : { sourceKind: r.kind }),
      ...(r.published_at == null ? {} : { publishedAt: Number(r.published_at) }),
      originalOf: r.original_of,
    })),
  );
  const byId = new Map(rows.map((r) => [r.id, r]));
  for (const l of links) {
    await db.prepare("UPDATE scout_ledger SET original_of = ? WHERE id = ?").bind(l.originalId, l.copyId).run();
    byId.get(l.copyId)!.original_of = l.originalId;
  }

  const traced = new Set(links.map((l) => l.copyId));

  /*
   * THE SHARED INDEX, both ways (src/quote-index.ts). Every verified quote
   * from an original public source is filed — never one from a person's own
   * recording — and every copy this run could not trace from its own rows is
   * looked up: somebody's verifier may already have checked those words where
   * they were first said, in another run or for another person.
   */
  const publicOriginal = (r: Row) => !isCopy(r.kind) && r.transcript !== "yours" && !!r.adapter && !!r.external_id && !!r.url;
  for (const r of rows) {
    if (!publicOriginal(r)) continue;
    await fileOriginal(db, r.quote_exact, {
      adapter: r.adapter!,
      externalId: r.external_id!,
      url: r.url!,
      tStartS: Number(r.t_start_s),
      channel: r.channel,
      title: r.title,
      publishedAt: r.published_at,
    });
  }
  const indexed = new Map<string, Pointer>();
  for (const r of rows) {
    if (!isCopy(r.kind) || r.original_of || !r.adapter || !r.external_id) continue;
    if (r.pointer_id) {
      const p = await db.prepare("SELECT * FROM quote_pointers WHERE id = ?").bind(r.pointer_id).first<Record<string, unknown>>();
      if (p) indexed.set(r.id, pointerOf(p));
      continue;
    }
    const found = await lookUp(db, r.quote_exact, { adapter: r.adapter, externalId: r.external_id });
    if (!found) continue;
    await db
      .prepare("INSERT OR IGNORE INTO scout_traces (ledger_id, pointer_id, matched_at) VALUES (?, ?, ?)")
      .bind(r.id, found.id, Date.now())
      .run();
    indexed.set(r.id, found);
    traced.add(r.id);
  }

  /* Originals first, so a chain's parent exists before the copy points at it. */
  const ordered = [...rows].sort((a, b) => Number(!!a.original_of) - Number(!!b.original_of));
  let credits = 0;
  for (const r of ordered) {
    const original = r.original_of ? byId.get(r.original_of) : undefined;
    const pointer = original ? undefined : indexed.get(r.id);
    const credit = creditFor(
      { ledgerId: r.id, verify: "verified" },
      sourceOf(r),
      original ? sourceOf(original) : pointer ? sourceOfPointer(pointer) : null,
    );
    if (!credit) continue;
    const speakerAt = original ? original.published_at : pointer ? pointer.publishedAt : r.published_at;
    const parent = original ? creditId(original.id) : null;
    const write = await db
      .prepare(
        "INSERT OR IGNORE INTO scout_attributions (id, ledger_id, credit_text, url, platform, date, chain_parent, removed) " +
          "VALUES (?, ?, ?, ?, ?, ?, ?, 0)",
      )
      .bind(creditId(r.id), r.id, credit.text, credit.url || null, credit.platform || null, speakerAt ?? null, parent)
      .run();
    if (write.meta?.changes) credits += 1;
    else if (traced.has(r.id)) {
      await db
        .prepare("UPDATE scout_attributions SET credit_text = ?, url = ?, platform = ?, date = ?, chain_parent = ? WHERE id = ?")
        .bind(credit.text, credit.url || null, credit.platform || null, speakerAt ?? null, parent, creditId(r.id))
        .run();
    }
  }
  return { traced: traced.size, credits };
}
