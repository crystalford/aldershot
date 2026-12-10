/**
 * SEND SCOUT TO SOURCE A CLAIM — the canvas's Argument, with Scout in it.
 *
 * A line marked as a claim with nothing behind it could be backed two ways:
 * a source of the person's own, typed in, or one of Scout's finds that
 * happened to be on the same scene because Fill had sent him for a picture.
 * Nothing sent him for the claim itself. This does: one run, for one line,
 * looking for somebody saying or showing what the line says.
 *
 * A RUN OF ITS OWN KIND (`trigger = 'claim'`), so what he brings back is
 * evidence and never becomes the shot's picture. Fill's finds are read by
 * trigger (`crewFinds`, src/film-crew.ts) and so are these; the two never
 * mix. The beat is written with the shot's own id, as Fill's are, so a find
 * comes back knowing which line it is for.
 *
 * WHAT HE HANDS BACK is what Scout always hands back (doc 18): words that
 * are in the source, at the time he says, checked by code. Whether those
 * words back the line is not his call or this file's: the finds are put in
 * the line's claim box, and the person picks one or none. Nothing is
 * attached to a claim by a run.
 *
 * Invariant 9 holds as it does everywhere: he finds and links.
 */

import { beatIdFor, refFromBeatRow, RUN_STALE_MS, type Find } from "./film-crew.ts";
import type { BlockRef } from "./film-needs.ts";
import type { ComputedFilm } from "./film-plan.ts";
import type { ScoutBeat } from "./scout-decompose.ts";
import { DEFAULT_BUDGET } from "./scout-stop.ts";

/** Scout's beat for a claim: the line itself, as something a person could be found saying or showing. */
export function claimBeat(film: ComputedFilm, ref: BlockRef, line: string): ScoutBeat {
  const s = film.sections.find((x) => x.id === ref.section)!;
  return { id: beatIdFor(ref), role: "subject" as const, name: s.title, behaviour: `Someone on record saying or showing this: ${line}`, needMin: 1 };
}

const FINISHED = new Set(["done", "stopped", "failed"]);

/** Where sourcing a claim stands: he is out, or he came back, and with how many. */
export interface ClaimSearch {
  state: "looking" | "back";
  finds: Find[];
}

/**
 * For each line Scout has been sent to source, as "section:index": whether
 * he is still out, and every verified find he brought back for it, newest
 * first. A run that never said it finished and is past its time is read as
 * back (the rule src/film-crew.ts gives Fill's runs).
 */
export async function claimSearches(db: D1Database, projectId: string, now = Date.now()): Promise<Map<string, ClaimSearch>> {
  const out = new Map<string, ClaimSearch>();
  const runs = await db
    .prepare(
      `SELECT r.id AS id, r.status AS status, r.created_at AS created_at, b.id AS beat
       FROM scout_runs r JOIN scout_beats b ON b.run_id = r.id
       WHERE r.project_id = ? AND r.trigger = 'claim'
       ORDER BY r.created_at, b.idx`,
    )
    .bind(projectId)
    .all<{ id: string; status: string; created_at: number; beat: string }>();
  for (const row of runs.results ?? []) {
    const ref = refFromBeatRow(row.beat);
    if (!ref) continue;
    const looking = !FINISHED.has(row.status) && now - row.created_at <= RUN_STALE_MS;
    /* In time order, so the newest run for a line is the one that says where it stands. */
    out.set(`${ref.section}:${ref.i}`, { state: looking ? "looking" : "back", finds: [] });
  }
  const found = await db
    .prepare(
      `SELECT l.id AS id, l.beat_id AS beat_id, l.created_at AS at, l.quote_exact AS quote, l.t_start_s AS t,
              s.url AS url, s.title AS title, s.channel AS channel
       FROM scout_ledger l
       JOIN scout_runs r ON r.id = l.run_id
       JOIN scout_sources s ON s.id = l.source_id
       WHERE r.project_id = ? AND r.trigger = 'claim' AND l.verify = 'verified'
       ORDER BY l.created_at DESC, l.id DESC`,
    )
    .bind(projectId)
    .all<{ id: string; beat_id: string | null; at: number; quote: string; t: number; url: string; title: string | null; channel: string | null }>();
  for (const row of found.results ?? []) {
    const ref = row.beat_id ? refFromBeatRow(row.beat_id) : null;
    const s = ref ? out.get(`${ref.section}:${ref.i}`) : undefined;
    if (ref && s) s.finds.push({ ref, ledgerId: row.id, at: row.at, url: row.url, title: row.title, channel: row.channel, quote: row.quote, startS: row.t });
  }
  return out;
}

/** The most a run may spend, as the button says it before the press (doc 18, §1: "shown before Run"). */
export const SCOUT_CEILING = `$${DEFAULT_BUDGET.maxSpendUsd.toFixed(2)}`;
export const SEND_SCOUT = `Send Scout · up to ${SCOUT_CEILING}`;
export const SEND_SCOUT_AGAIN = `Send Scout again · up to ${SCOUT_CEILING}`;

/** What the Argument says under a claim Scout was sent for, or null when he never was. */
export function searchSays(s: ClaimSearch | undefined): string | null {
  if (!s) return null;
  if (s.state === "looking") return "Scout is looking for a source.";
  if (!s.finds.length) return "Scout looked and found nothing that says this.";
  return s.finds.length === 1 ? "Scout found one thing that may say this. Read it and decide." : `Scout found ${s.finds.length} things that may say this. Read them and decide.`;
}

/** Why Scout can't be sent for a line, or null when he can. */
export function cantSend(of: { facts: boolean; isClaim: boolean; backed: boolean; search: ClaimSearch | undefined }): string | null {
  if (!of.facts || !of.isClaim) return "That line isn't marked as a claim.";
  if (of.backed) return "That claim already has a source.";
  if (of.search?.state === "looking") return "Scout is already looking for that one.";
  return null;
}
