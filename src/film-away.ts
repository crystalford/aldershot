/**
 * WHILE YOU WERE AWAY: what landed on the film since the person last had it
 * open, said once when they come back.
 *
 * The canvas's first message in the film's conversation (Studio.dc.html):
 * "While you were away:" and a line for each thing the crew brought back —
 * "Scout found the Daily Express front page from February 1966 for 'Printed
 * by a tabloid'." — with one button, doc 21's *Watch what changed*: "a reel of
 * only the blocks the crew touched overnight, played in order, ending with
 * 'the rest of the film is as you left it'".
 *
 * And it is what the overnight queue became (doc 21, part 9: "The overnight
 * queue becomes the 'while you were away' message in the room"). The work that
 * lands overnight here is the night shift's (src/scout-night.ts): a film's
 * night look sends Scout for the shots still waiting, and until this, what he
 * found was on the shots in the morning with nothing saying so.
 *
 * WHAT IT DOESN'T REPEAT. A direction says its own "Done" with its own reel
 * (src/film-direction-store.ts), so a shot a direction is working on, or has
 * just finished, is left to that line. A link the person pasted is theirs,
 * not news. And a find that landed while the page was open was seen landing:
 * only a gap of AWAY_GAP_MS since the last visit counts as away.
 */

import type { BlockRef } from "./film-needs.ts";
import type { ComputedFilm } from "./film-plan.ts";
import type { Find } from "./film-crew.ts";
import type { FilmDrawing } from "./film-drawings.ts";
import type { FilmDirection } from "./film-direction-store.ts";
import type { TalkOffer } from "./film-talk.ts";
import { ulid } from "./id.ts";

/** Gone this long since the film was last open is away. The live page reloads far more often than this. */
export const AWAY_GAP_MS = 30 * 60_000;

export const AWAY_SAYS = "While you were away:";
export const AWAY_WATCH = "Watch what changed";
export const AWAY_END = "That’s what changed. The rest of the video is as you left it.";

export interface Landed {
  /** "section:index", for the reel. */
  key: string;
  text: string;
}

const keyOf = (r: BlockRef) => `${r.section}:${r.i}`;
/* A title is quoted once: a section already called “Never been through the real course” isn't quoted twice. */
const quoted = (t: string) => (/^“.*”$/.test(t) ? t : `“${t}”`);

/**
 * What landed after `since` that no direction is already saying: Scout's
 * finds and Sketch's finished drawings, in the film's order, a line each.
 */
export function landedSince(
  since: number,
  film: ComputedFilm,
  finds: Find[],
  drawings: FilmDrawing[],
  directions: FilmDirection[],
): Landed[] {
  /* Shots a direction is still working on, or said done for after `since`: its own line covers them. */
  const directed = new Set<string>();
  for (const d of directions) {
    if (d.doneAt != null && d.doneAt < since) continue;
    for (const s of d.steps) for (const r of s.refs ?? []) directed.add(keyOf(r));
  }
  const titleOf = new Map(film.sections.map((s) => [s.id, quoted(s.title)]));
  const order = new Map<string, number>(film.sections.flatMap((s, n) => s.blocks.map((_, i) => [`${s.id}:${i}`, n * 1000 + i] as const)));

  const out: Array<Landed & { at: number }> = [];
  for (const f of finds) {
    const key = keyOf(f.ref);
    if (f.yours || f.at <= since || directed.has(key) || !order.has(key)) continue;
    const what = f.title ?? f.channel ?? "a source";
    out.push({ key, at: f.at, text: `Scout found ${quoted(what)} for ${titleOf.get(f.ref.section)}.` });
  }
  for (const d of drawings) {
    const key = keyOf(d.ref);
    if (d.state !== "done" || d.at <= since || directed.has(key) || !order.has(key)) continue;
    out.push({
      key,
      at: d.at,
      text: d.picture ? `A picture was made for ${titleOf.get(d.ref.section)}.` : `Sketch drew a shot for ${titleOf.get(d.ref.section)}.`,
    });
  }
  /* One line a shot: the newest thing that landed on it. */
  const byKey = new Map<string, Landed & { at: number }>();
  for (const l of out) if (!byKey.has(l.key) || byKey.get(l.key)!.at < l.at) byKey.set(l.key, l);
  return [...byKey.values()].sort((a, b) => order.get(a.key)! - order.get(b.key)!).map(({ key, text }) => ({ key, text }));
}

/** The message: the canvas's line, a line a shot, and the reel of those shots. */
export function awayOffer(landed: Landed[]): TalkOffer {
  return { kind: "away", scene: null, head: "", yes: "", no: "", diff: "", list: landed.map((l) => l.text), reel: landed.map((l) => l.key) };
}

/** When the film's page was last opened. */
export const lastVisit = (db: D1Database, projectId: string): Promise<{ seen_at: number } | null> => db.prepare("SELECT seen_at FROM film_visits WHERE project_id = ?").bind(projectId).first();

/**
 * Called as the film page opens. Notes the visit; if the last one was long
 * enough ago and something landed since, says so in the conversation, once.
 * Returns whether it said anything.
 */
export async function settleAway(
  db: D1Database,
  projectId: string,
  parts: { film: ComputedFilm; finds: Find[]; drawings: FilmDrawing[]; directions: FilmDirection[] },
  now = Date.now(),
  /* The page needn't wait for its visit to be written down. */
  after?: (p: Promise<unknown>) => void,
): Promise<boolean> {
  const row = await lastVisit(db, projectId);
  const wrote = db
    .prepare("INSERT INTO film_visits (project_id, seen_at) VALUES (?, ?) ON CONFLICT(project_id) DO UPDATE SET seen_at = excluded.seen_at")
    .bind(projectId, now)
    .run();
  if (after) after(wrote);
  else await wrote;
  if (!row || now - Number(row.seen_at) < AWAY_GAP_MS) return false;
  const landed = landedSince(Number(row.seen_at), parts.film, parts.finds, parts.drawings, parts.directions);
  if (!landed.length) return false;
  await db
    .prepare("INSERT INTO film_talk (id, project_id, who, text, scene, offer, created_at) VALUES (?, ?, 'story', ?, NULL, ?, ?)")
    .bind(ulid(now), projectId, AWAY_SAYS, JSON.stringify(awayOffer(landed)), now)
    .run();
  return true;
}
