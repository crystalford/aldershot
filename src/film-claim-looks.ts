/**
 * LINES THAT LOOK LIKE CLAIMS.
 *
 * A claim is a line somebody marked as one (src/film-claims.ts), and until
 * a person marks it the film can't show what backs it. A script of sixty
 * lines has a dozen claims in it and nobody goes looking for them. That
 * file's header says finding them is a model's job and isn't built.
 *
 * THE COUNTER-ARGUMENT, and why this is here first. Most of what makes a
 * line checkable is on its face: a year, a figure, a "first" or an "only",
 * or somebody's words reported. Those are patterns, and CLAUDE.md is plain
 * that what can be a pattern is not a model call. So this finds the lines
 * that have one, says which, and leaves the deciding to the person: it
 * suggests, under To do, and marks nothing. A line that claims something in
 * plain words with none of these ("the Earth goes round the Sun") is missed
 * here, and is what `src/film-claim-read.ts` reads the script for, on a
 * press; what it points at is listed with these, under its own reason.
 *
 * REASONS, NOT SCORES (invariant 3): each suggestion carries the one thing
 * about the line that caused it, as a sentence. The first that applies.
 *
 * "NOT A CLAIM" is kept with the line's own words (film_claim_no), so a
 * line that is rewritten is looked at again.
 */
import { hasWords } from "./film-plan.ts";
import type { ComputedFilm, SectionRule } from "./film-plan.ts";
import type { BlockRef } from "./film-needs.ts";

const YEAR = /\b(1[5-9]\d\d|20\d\d)s?\b/;
const FIGURE = /\d|\b(million|billion|trillion|thousand|hundred|percent|per cent|half|twice|double|triple|dozen|quarter|third)\b/i;
const SAID = /\b(said|says|wrote|writes|told|according to|reported|announced|claimed|admitted|confirmed|denied|testified|promised)\b/i;
const FIRST = /\b(first|only|largest|biggest|smallest|oldest|youngest|fastest|slowest|longest|shortest|highest|lowest|richest|poorest|never|record)\b/i;

/** Why a line looks like a claim, as a sentence, or null when nothing about it does. */
export function claimLooks(line: string): string | null {
  const t = line.trim();
  if (!t) return null;
  if (YEAR.test(t)) return "It has a year in it.";
  if (FIGURE.test(t)) return "It has a figure in it.";
  if (SAID.test(t)) return "It says what someone said.";
  if (FIRST.test(t)) return "It says first, only, most or never.";
  return null;
}

export interface MaybeClaim {
  ref: BlockRef;
  line: string;
  why: string;
  scene: string;
}

/**
 * The film's lines that look like claims and that nobody has decided about:
 * spoken lines (yours or someone else's) that a pattern points at, or that
 * a reading of the script pointed at in the words they still have, with no
 * claim rule of any kind on their shot — a rule that is off is the person having said it isn't one —
 * and not refused in these words.
 */
export function maybeClaims(
  film: ComputedFilm,
  rules: SectionRule[],
  refused: ReadonlyMap<string, ReadonlySet<string>> = new Map(),
  /** What a reading of the script said of lines the patterns don't point at (src/film-claim-read.ts): by shot, by the words read, the sentence for its kind. */
  read: ReadonlyMap<string, ReadonlyMap<string, string | null>> = new Map(),
): MaybeClaim[] {
  const decided = new Set(rules.filter((r) => r.kind === "claim" && r.block !== undefined).map((r) => `${r.section}:${r.block}`));
  const out: MaybeClaim[] = [];
  for (const s of film.sections)
    s.blocks.forEach((b, i) => {
      if (!hasWords(b)) return;
      const at = `${s.id}:${i}`;
      if (decided.has(at) || refused.get(at)?.has(b.sound.text)) return;
      /* The pattern's reason first: it is a fact about the words. Then what the reading said of the line in these words. */
      const why = claimLooks(b.sound.text) ?? read.get(at)?.get(b.sound.text) ?? null;
      if (why) out.push({ ref: { section: s.id, i }, line: b.sound.text, why, scene: s.title });
    });
  return out;
}

/** The lines the person said aren't claims, by shot, each with the words it had when they said so. */
export async function claimRefusals(db: D1Database, projectId: string): Promise<Map<string, Set<string>>> {
  const { results } = await db.prepare("SELECT shot, said FROM film_claim_no WHERE project_id = ?").bind(projectId).all<{ shot: string; said: string }>();
  const out = new Map<string, Set<string>>();
  for (const r of results ?? []) (out.get(r.shot) ?? out.set(r.shot, new Set()).get(r.shot)!).add(r.said);
  return out;
}

export async function refuseClaim(db: D1Database, projectId: string, shot: string, said: string, now = Date.now()): Promise<void> {
  await db.prepare("INSERT OR IGNORE INTO film_claim_no (project_id, shot, said, at) VALUES (?, ?, ?, ?)").bind(projectId, shot, said, now).run();
}
