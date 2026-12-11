/**
 * WHAT A CUT TAKES — the research's "showing what an angle would take"
 * (docs/research/raw/pass-4-choosing-and-composing.md, Question 7):
 *
 *   "Count the missions, say what may never come."
 *
 * Its mechanism is six sentences worked out in code, with no model: what
 * plays now, what needs you, what can only be linked, and what the cut is
 * if it stops here. Its evidence is that people's own time estimates run
 * late, so "the honest display is counts of things plus the person's own
 * track record".
 *
 * The research writes them about an ANGLE, an object this build doesn't
 * have yet (PASS-4-BRIEF.md). They are true of a cut as it stands, so that
 * is what they are said about here: a cut with clips from outside in it
 * says how much of it is footage in hand, how many files are still to
 * bring and from how many places, which can no longer be brought, what it
 * runs without them, and how the person has done with missions before.
 *
 * Counted from the cut's missions (src/scout-external.ts) and the cut
 * itself. Shown only when the cut has something from outside in it: a cut
 * of the person's own footage takes nothing, and saying so would be a
 * sentence about nothing.
 *
 * Not built, of the six: "Needs reading" (how much audio a brought file
 * would be to transcribe), which needs the file's length before it comes.
 */

export interface TakesMission {
  /** scouted: still to bring. matched: brought, and its words found in the file. */
  state: string;
  /** Who it is from: the source's channel, or its title. */
  from: string;
  /** When the source stops offering it, if it says. */
  expiresAt: number | null;
}

export interface TakesInput {
  /** Moments of the person's own footage in the cut, and how long they run. */
  ownClips: number;
  ownSecs: number;
  missions: TakesMission[];
  /** Of the person's last missions anywhere, how many they finished. */
  record: { done: number; of: number };
}

/** The research's "after about five missions": a record of fewer says nothing yet. */
export const RECORD_NEEDS = 5;
/** And it is "your last 11". */
export const RECORD_LAST = 11;

const clock = (secs: number) => `${Math.floor(Math.max(0, Math.round(secs)) / 60)}:${String(Math.max(0, Math.round(secs)) % 60).padStart(2, "0")}`;
const n = (k: number, one: string, many: string) => (k === 1 ? `1 ${one}` : `${k} ${many}`);

export interface TakesLine {
  kind: "plays" | "needs" | "link" | "stops" | "record";
  says: string;
}

export function whatItTakes(t: TakesInput, now: number): TakesLine[] {
  const live = t.missions.filter((m) => m.state !== "dropped");
  if (!live.length) return [];
  const brought = live.filter((m) => m.state === "matched");
  const open = live.filter((m) => m.state !== "matched");
  /* Past its expiry and never brought: it can be linked, and the file can't be had. */
  const gone = open.filter((m) => m.expiresAt !== null && m.expiresAt <= now);
  const toBring = open.filter((m) => !gone.includes(m));
  const inHand = t.ownClips + brought.length;
  const total = t.ownClips + live.length;
  const out: TakesLine[] = [];
  out.push({ kind: "plays", says: `${inHand} of ${total} clips ${inHand === 1 ? "is" : "are"} footage you have: ${clock(t.ownSecs)} you can cut today.` });
  if (toBring.length) {
    const places = new Set(toBring.map((m) => m.from.trim().toLowerCase()).filter(Boolean)).size;
    out.push({ kind: "needs", says: `${n(toBring.length, "mission", "missions")}: ${n(toBring.length, "file", "files")} to bring${places ? `, from ${n(places, "place", "places")}` : ""}.` });
  }
  if (gone.length) out.push({ kind: "link", says: `${n(gone.length, "clip", "clips")} can only be linked: ${gone.length === 1 ? "its source has" : "their sources have"} stopped offering the file.` });
  if (open.length) out.push({ kind: "stops", says: `If it stops here: without ${open.length === 1 ? "it" : "them"}, this cut runs ${clock(t.ownSecs)}.` });
  if (t.record.of >= RECORD_NEEDS) out.push({ kind: "record", says: `You have finished ${t.record.done} of your last ${t.record.of} missions.` });
  return out;
}

// ── read ─────────────────────────────────────────────────────────────────

/** The cut's missions as the sentences need them, and the person's record across every cut of theirs. */
export async function takesFor(db: D1Database, userId: string, projectId: string): Promise<{ missions: TakesMission[]; record: { done: number; of: number } }> {
  const { results } = await db
    .prepare(
      `SELECT m.state AS state, m.expires_at AS expires_at, COALESCE(s.channel, s.title, '') AS src
         FROM scout_missions m
         LEFT JOIN scout_ledger l ON l.id = m.ledger_id
         LEFT JOIN scout_sources s ON s.id = l.source_id
        WHERE m.project_id = ? ORDER BY m.created_at, m.ledger_id`,
    )
    .bind(projectId)
    .all<{ state: string; expires_at: number | null; src: string }>();
  const last = await db
    .prepare(
      `SELECT m.state AS state FROM scout_missions m JOIN v2_projects p ON p.id = m.project_id
        WHERE p.user_id = ? AND m.state != 'dropped' ORDER BY m.created_at DESC, m.id DESC LIMIT ${RECORD_LAST}`,
    )
    .bind(userId)
    .all<{ state: string }>();
  const mine = last.results ?? [];
  return {
    missions: (results ?? []).map((r) => ({ state: r.state, from: r.src, expiresAt: r.expires_at === null ? null : Number(r.expires_at) })),
    record: { done: mine.filter((m) => m.state === "matched").length, of: mine.length },
  };
}
