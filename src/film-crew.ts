/**
 * THE CREW'S WORK ON A FILM — Fill, doc 22 row 9c, second half.
 *
 * Fill sends Scout for the film's empty shots that are real things. Each such
 * shot becomes one of Scout's beats, written before the run starts, so his
 * `decompose` step is skipped: the plan already says what to look for, and a
 * plan's beats are kept (spec 18, 3.1). The role is "outside" — Scout's word
 * for a beat the plan brought — and the behaviour is the shot's own words,
 * "what a viewer would see".
 *
 * WHAT CAME BACK IS DERIVED, NEVER COPIED INTO THE PLAN. A shot is found when
 * its beat has a verified row in Scout's ledger. Each find becomes a picture
 * rule with status "found", placed among the person's own rules by time, so
 * the latest word on a shot wins: a find after "find another" makes it waiting
 * again; a keep after a find makes it in. Nothing writes the find into the
 * film, so there is nothing to fall out of step with the ledger.
 *
 * A SHOT WITH THE CREW is one in a run that hasn't finished and that is still
 * empty. It isn't offered for filling again, and its scene says the crew is
 * on it. A run that failed is said, never silent (invariant 7).
 */

import type { LinkCheck } from "./link-check.ts";
import type { ScoutBeat } from "./scout-decompose.ts";
import type { BlockRef } from "./film-needs.ts";
import type { ComputedFilm, SectionRule, Box, ClipLook, NextClip } from "./film-plan.ts";

/** A beat id for one shot. "f:" so a film beat can never be mistaken for a decomposed one. */
export const beatIdFor = (r: BlockRef) => `f:${r.section}:${r.i}`;

/** The shot a stored beat row is about, from its row id `${runId}:f:${section}:${i}`, or null for any other beat. */
export function refFromBeatRow(rowId: string): BlockRef | null {
  const m = /:f:([A-Za-z0-9_.-]+):(\d+)$/.exec(rowId);
  return m ? { section: m[1], i: Number(m[2]) } : null;
}

/** Scout's beats for the shots Fill sends him for. */
export function fillBeats(film: ComputedFilm, refs: BlockRef[]): ScoutBeat[] {
  return refs.map((r) => {
    const s = film.sections.find((x) => x.id === r.section)!;
    return { id: beatIdFor(r), role: "outside" as const, name: s.title, behaviour: s.blocks[r.i].picture.what, needMin: 1 };
  });
}

/** One verified find, with what the walk-through shows: where it is and what is said there. */
export interface Find {
  ref: BlockRef;
  ledgerId: string;
  at: number;
  url: string;
  title: string | null;
  channel: string | null;
  quote: string;
  startS: number;
  /** Where the part ends, when whoever found it said. */
  tillS?: number;
  /** The part of its frame to show. */
  crop?: Box;
  /** How it is shown there (decision 101). */
  look?: ClipLook;
  /** More clips under the same line, after it (decision 99). */
  then?: NextClip[];
  /**
   * A link the person pasted (a `link` rule), not one of Scout's: nothing
   * here has checked its words, and everything that shows it says so. Absent
   * on Scout's, which he verified against the source's own words.
   */
  yours?: true;
  /** On a link of theirs: what they said it can be used under (src/film-cues.ts). Nobody here has checked it. */
  terms?: string;
  /** For a pasted link: what checking it found (src/link-check.ts) — that it's there, what and whose; never its words. */
  check?: LinkCheck;
  /** Which of Scout's sources it came from ("gdelt_news" is an article), and when the source says it was published: what the card drawn from it shows (src/find-card.ts). */
  adapter?: string;
  published?: number;
}

/**
 * THE PERSON'S OWN LINKS, AS FINDS — the canvas's "Paste a link" ("If you
 * already know where one is, paste the link — it stays at its source").
 *
 * Each link rule that is on is a find for its shot: linked where it is,
 * never downloaded (invariant 9), with no words, because nobody has read
 * them, and marked `yours`, because nobody here has checked it. It goes
 * through the same door as Scout's — a shot with a find is waiting for your
 * eye — so it is looked at before it is kept, like everything that comes back.
 */
export function linkFinds(rules: SectionRule[]): Find[] {
  return rules
    .filter((r) => r.on && r.kind === "link" && r.link && r.block !== undefined)
    .map((r) => ({
      ref: { section: r.section, i: r.block! },
      ledgerId: `link:${r.id}`,
      at: r.at ?? 0,
      url: r.link!.url,
      title: r.link!.title ?? null,
      channel: r.link!.who ?? null,
      quote: r.link!.said ?? "",
      ...(r.link!.terms ? { terms: r.link!.terms } : {}),
      startS: r.link!.atS ?? 0,
      ...(r.link!.tillS !== undefined ? { tillS: r.link!.tillS } : {}),
      ...(r.link!.crop ? { crop: r.link!.crop } : {}),
      ...(r.link!.look ? { look: r.link!.look } : {}),
      ...(r.link!.then ? { then: r.link!.then } : {}),
      /* Scout's, from reading the video's own words (src/film-hunt.ts); anything else is the person's, and nobody here has checked it. */
      ...(r.link!.by === "scout" ? {} : { yours: true as const }),
    }));
}

/** Every clip a find is, in the order they are cut to: itself, and any under the same line after it. */
export const clipsOfFind = (f: Find): Find[] => {
  const { then, ...first } = f;
  return [first, ...(then ?? []).map((n): Find => ({ ref: f.ref, ledgerId: f.ledgerId, at: f.at, url: n.url, title: null, channel: n.who ?? null, quote: "", startS: n.atS ?? 0, ...(n.tillS !== undefined ? { tillS: n.tillS } : {}), ...(n.terms ? { terms: n.terms } : {}), ...(n.crop ? { crop: n.crop } : {}), ...(n.look ? { look: n.look } : {}), ...(f.yours ? { yours: true as const } : {}) }))];
};

/** Whether the newest link on a shot says where its part ends: then that is how long the shot is, however much of the video there is after it (decision 95). */
export const saysWhereItEnds = (rules: SectionRule[], ref: BlockRef): boolean =>
  rules.filter((r) => r.on && r.kind === "link" && r.section === ref.section && r.block === ref.i).at(-1)?.link?.tillS !== undefined;

/** Whether a shot's picture is something real, that exists somewhere: what a link can be for. */
export const isReal = (kind: string): boolean => kind === "found" || kind === "wanted" || kind === "archive";

/** One find a shot: the newest, whoever brought it. */
export function newestFinds(finds: Find[]): Find[] {
  const by = new Map<string, Find>();
  for (const f of finds) {
    const k = `${f.ref.section}:${f.ref.i}`;
    const was = by.get(k);
    if (!was || f.at >= was.at) by.set(k, f);
  }
  return [...by.values()];
}

/**
 * A link as typed, read: the web address, and the moment in it if one was
 * given — "2:13", "1:02:03", "45", or a YouTube link's own t=. Null when
 * nothing was typed; a sentence when something was, and it can't be used.
 */
export function readLink(input: { url: string; when?: string }): { link: { url: string; atS?: number } } | { problem: string } | null {
  const url = input.url.trim(), when = (input.when ?? "").trim();
  if (!url && !when) return null;
  if (!/^https?:\/\/\S+$/i.test(url)) return { problem: "A link needs its web address, starting with http." };
  let atS: number | undefined;
  if (when) {
    const parts = when.split(":");
    if (parts.length > 3 || !parts.every((p) => /^\d+$/.test(p)) || (parts.length > 1 && parts.slice(1).some((p) => Number(p) > 59))) {
      return { problem: "Say the moment as minutes and seconds, like 2:13." };
    }
    atS = parts.reduce((n, p) => n * 60 + Number(p), 0);
  } else {
    try {
      const t = new URL(url).searchParams.get("t");
      const m = t ? /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/.exec(t) : null;
      if (m && (m[1] || m[2] || m[3])) atS = Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0);
    } catch {
      /* Not a URL the platform can read: the check above already let it through as a link. */
    }
  }
  return { link: { url, ...(atS !== undefined ? { atS } : {}) } };
}

/** Where a find came from, as a person would say it. */
export const findFrom = (f: Find): string =>
  f.yours
    ? f.check?.state === "there" && (f.check.title || f.check.who)
      ? `Your link: ${[f.check.title, f.check.who].filter(Boolean).join(" · ")}`
      : f.channel ? `Your link: ${f.channel}, not checked by Aldershot` : "Your link, not checked by Aldershot"
    : [f.title, f.channel].filter(Boolean).join(" · ") || f.url;

/** The latest verified find for each shot, from this project's fill runs. */
export async function crewFinds(db: D1Database, projectId: string): Promise<Find[]> {
  const { results } = await db
    .prepare(
      `SELECT l.id AS id, l.beat_id AS beat_id, l.created_at AS at, l.quote_exact AS quote, l.t_start_s AS t,
              s.url AS url, s.title AS title, s.channel AS channel, s.adapter AS adapter, s.published_at AS published
       FROM scout_ledger l
       JOIN scout_runs r ON r.id = l.run_id
       JOIN scout_sources s ON s.id = l.source_id
       WHERE r.project_id = ? AND r.trigger = 'fill' AND l.verify = 'verified'
       /* The last one read is the one kept: within a run, the strongest (rank 1) last, and one not in order yet before those that are. */
       ORDER BY r.created_at, COALESCE(l.rank, 1000000) DESC, l.created_at, l.id`,
    )
    .bind(projectId)
    .all<{ id: string; beat_id: string | null; at: number; quote: string; t: number; url: string; title: string | null; channel: string | null; adapter: string | null; published: number | null }>();
  const latest = new Map<string, Find>();
  for (const row of results ?? []) {
    const ref = row.beat_id ? refFromBeatRow(row.beat_id) : null;
    if (!ref) continue;
    latest.set(`${ref.section}:${ref.i}`, { ref, ledgerId: row.id, at: row.at, url: row.url, title: row.title, channel: row.channel, quote: row.quote, startS: row.t, ...(row.adapter ? { adapter: row.adapter } : {}), ...(row.published ? { published: Number(row.published) } : {}) });
  }
  return [...latest.values()];
}

/** Everything Scout found for a project whose words he checked, newest first, each page and moment once: the ones on a shot and the ones another was kept over (`crewFinds` gives a shot only its one). `ref` is null for one found for the whole of it. */
export async function allFound(db: D1Database, projectId: string): Promise<Array<Pick<Find, "url" | "title" | "channel" | "quote" | "startS"> & { ref: BlockRef | null }>> {
  const { results } = await db
    .prepare(
      `SELECT l.beat_id AS beat_id, l.quote_exact AS quote, l.t_start_s AS t, s.url AS url, s.title AS title, s.channel AS channel
         FROM scout_ledger l JOIN scout_runs r ON r.id = l.run_id JOIN scout_sources s ON s.id = l.source_id
        WHERE r.project_id = ? AND l.verify = 'verified' ORDER BY l.created_at DESC, l.id LIMIT 300`,
    )
    .bind(projectId)
    .all<{ beat_id: string | null; quote: string; t: number; url: string; title: string | null; channel: string | null }>();
  const seen = new Set<string>();
  return (results ?? []).flatMap((r) => {
    const k = `${r.url} ${Math.round(r.t)}`;
    if (seen.has(k)) return [];
    seen.add(k);
    return [{ url: r.url, title: r.title, channel: r.channel, quote: r.quote, startS: Number(r.t) || 0, ref: r.beat_id ? refFromBeatRow(r.beat_id) : null }];
  });
}

/**
 * The person's rules and the crew's finds as one list, in the order they
 * happened. computeFilm applies picture rules in order, so the last word on
 * a shot is the one that holds. Stored rules carry `at` from storage.
 */
export function withFinds(rules: SectionRule[], finds: Find[]): SectionRule[] {
  const found: SectionRule[] = finds.map((f) => ({
    id: `find:${f.ledgerId}`,
    on: true,
    kind: "picture",
    section: f.ref.section,
    block: f.ref.i,
    status: "found",
    ...(f.yours ? { yours: true as const } : {}),
    at: f.at,
  }));
  return [...rules, ...found].map((r, k) => ({ r, k })).sort((a, b) => (a.r.at ?? 0) - (b.r.at ?? 0) || a.k - b.k).map((x) => x.r);
}

/** A run of Fill's, as much of it as the film needs to know. */
export interface FillRun {
  id: string;
  status: string;
  createdAt: number;
  refs: BlockRef[];
}

const FINISHED = new Set(["done", "stopped", "failed"]);

/**
 * Longer than any Scout run takes: four rounds at most (src/scout-stop.ts).
 *
 * A RUN STILL "RUNNING" PAST IT DIED WITHOUT SAYING SO, and is read as
 * failed — the same rule Sketch's drawing rows follow (src/film-drawings.ts,
 * STALE_MS), and for the same reason (invariant 7). Nothing reaps scout_runs:
 * reapStaleJobs closes the job, never the run, so without this a dead run
 * kept its shots "with the crew" for good, and a direction that sent it said
 * "Working on it" for good.
 */
export const RUN_STALE_MS = 60 * 60 * 1000;

/** This project's fill runs, newest first, each with the shots it was sent for. */
export async function fillRuns(db: D1Database, projectId: string, now = Date.now()): Promise<FillRun[]> {
  const { results } = await db
    .prepare(
      `SELECT r.id AS id, r.status AS status, r.created_at AS created_at, b.id AS beat
       FROM scout_runs r LEFT JOIN scout_beats b ON b.run_id = r.id
       WHERE r.project_id = ? AND r.trigger = 'fill'
       ORDER BY r.created_at DESC, b.idx`,
    )
    .bind(projectId)
    .all<{ id: string; status: string; created_at: number; beat: string | null }>();
  const runs = new Map<string, FillRun>();
  for (const row of results ?? []) {
    const dead = !FINISHED.has(row.status) && now - row.created_at > RUN_STALE_MS;
    const run = runs.get(row.id) ?? { id: row.id, status: dead ? "failed" : row.status, createdAt: row.created_at, refs: [] };
    const ref = row.beat ? refFromBeatRow(row.beat) : null;
    if (ref) run.refs.push(ref);
    runs.set(row.id, run);
  }
  return [...runs.values()];
}

/** Shots a run still working is out looking for, as "section:index". */
export function busyShots(runs: FillRun[]): Set<string> {
  return new Set(runs.filter((r) => !FINISHED.has(r.status)).flatMap((r) => r.refs.map((x) => `${x.section}:${x.i}`)));
}

/** Where Scout stands on one shot, for its own page: out looking, back without it, or couldn't look at all because his newest run for it broke. Null when he hasn't been sent, or has done what he was sent for. */
export function scoutOn(ref: BlockRef, now: { busy: ReadonlySet<string>; missed: BlockRef[]; runs: FillRun[] }): "looking" | "missed" | "broke" | null {
  const is = (r: BlockRef) => r.section === ref.section && r.i === ref.i;
  if (now.busy.has(`${ref.section}:${ref.i}`)) return "looking";
  if (now.missed.some(is)) return "missed";
  return now.runs.find((r) => r.refs.some(is))?.status === "failed" ? "broke" : null;
}

/** The newest run, when it failed: said on the film page rather than left to look like nothing came back. */
export const lastRunFailed = (runs: FillRun[]): boolean => runs[0]?.status === "failed";

/**
 * Shots the newest finished run was sent for and came back without: still
 * empty, no find since it started. Said on the film page with a way to the
 * board, which lists what he tried for each (spec 18: a gap is a result).
 */
export function missedShots(runs: FillRun[], film: ComputedFilm, finds: Find[]): BlockRef[] {
  const run = runs.find((r) => FINISHED.has(r.status));
  /* A failed run is said as a failure; listing its shots as "came back
     without" too would blame the subject for the pipeline. */
  if (!run || run.status === "failed") return [];
  return run.refs.filter((ref) => {
    const b = film.sections.find((s) => s.id === ref.section)?.blocks[ref.i];
    const found = finds.some((f) => f.ref.section === ref.section && f.ref.i === ref.i && f.at >= run.createdAt);
    return !!b && !found && b.picture.status === "wanted";
  });
}
