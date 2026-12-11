/**
 * CONFIRM EVERY CLIP BEFORE IT GOES OUT — Tier 1 of the research's answer on
 * a video about a named person
 * (docs/research/raw/pass-4-choosing-and-composing.md, "The risk question"):
 *
 *   "Confirm every claim, sample only the pool, count what was confirmed."
 *   Rule: "Before this goes out, I confirm every line that says something
 *          about him and every clip of him in the cut."
 *   The cap: "may contain zero unread Tier 1 items".
 *
 * Its reasoning is newsroom practice (legally sensitive work is checked in
 * full) and arithmetic: a cut puts 8 to 20 moments on screen, so confirming
 * what enters it is minutes, and sampling saves nothing at that size.
 *
 * WHAT IS BUILT is the half about clips. A rule the person switches on; a
 * press on each moment in the cut that says "I watched this and it is what
 * it looks like"; and every way out of the cut refused, with the count,
 * while one is unconfirmed. No model, and nothing judged: a confirmation
 * is the person's own.
 *
 * A CONFIRMATION IS OF A SPAN. It is kept against the moment's start and
 * end, so a moment whose span has changed since is unconfirmed again: what
 * was watched is not what would go out.
 *
 * WHAT IS NOT: the research's other half ("every line that says something
 * about him") needs something to say which narration lines characterise a
 * person, and its Tier 2 (lint and sample the pool behind "constantly")
 * needs frequency claims, which nothing here makes yet. The rule's sentence
 * says clips, because that is what it holds to.
 */

export const CONFIRM_RULE = { kind: "confirm", on: true, text: "Before this goes out, I confirm every clip in the cut." } as const;

export interface Confirmable {
  id: string;
  start_ms: number;
  end_ms: number;
}

/** The moments among these that are not confirmed as they now stand. */
export function unconfirmed<T extends Confirmable>(kept: T[], confirmed: ReadonlyMap<string, { start_ms: number; end_ms: number }>): T[] {
  return kept.filter((m) => {
    const c = confirmed.get(m.id);
    return !c || c.start_ms !== m.start_ms || c.end_ms !== m.end_ms;
  });
}

const n = (k: number) => (k === 1 ? "1 moment" : `${k} moments`);

/** What stops the cut going out, or null when every moment in it is confirmed. */
export function confirmRefusal(left: number, total: number): string | null {
  if (!left) return null;
  if (total === 1) return "The 1 moment in this cut isn’t confirmed. It can’t go out until it is.";
  if (left === total) return `None of the ${total} moments in this cut are confirmed. It can’t go out until they are.`;
  return `${left} of the ${total} moments in this cut ${left === 1 ? "isn’t" : "aren’t"} confirmed. It can’t go out until ${left === 1 ? "it is" : "they are"}.`;
}

/** The line over the list: how far along, counted. */
export function confirmSays(left: number, total: number): string {
  if (!total) return "Nothing is in the cut to confirm.";
  if (!left) return `All ${total === 1 ? "1 moment" : `${total} moments`} in the cut confirmed. It can go out.`;
  return `${total - left} of ${total} confirmed. ${n(left)} to go before it can go out.`;
}

export const CONFIRM_WHY = "Watch each one, and confirm it is what it looks like: who is speaking, and that it starts where the thought starts. A moment whose start or end changes has to be confirmed again.";

// ── kept ─────────────────────────────────────────────────────────────────

export async function confirmedIn(db: D1Database, projectId: string): Promise<Map<string, { start_ms: number; end_ms: number }>> {
  const { results } = await db.prepare("SELECT moment_id, start_ms, end_ms FROM cut_confirms WHERE project_id = ?").bind(projectId).all<{ moment_id: string; start_ms: number; end_ms: number }>();
  return new Map((results ?? []).map((r) => [r.moment_id, { start_ms: r.start_ms, end_ms: r.end_ms }]));
}

export async function confirmMoment(db: D1Database, projectId: string, m: Confirmable, now = Date.now()): Promise<void> {
  await db.prepare("INSERT OR REPLACE INTO cut_confirms (project_id, moment_id, start_ms, end_ms, created_at) VALUES (?,?,?,?,?)").bind(projectId, m.id, m.start_ms, m.end_ms, now).run();
}

/** Take a confirmation back. The one thing here that is removed: it is the person's own mark, and "not confirmed" is its whole record. */
export async function unconfirmMoment(db: D1Database, projectId: string, momentId: string): Promise<void> {
  await db.prepare("DELETE FROM cut_confirms WHERE project_id = ? AND moment_id = ?").bind(projectId, momentId).run();
}
