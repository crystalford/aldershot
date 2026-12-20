/**
 * THE LOOP (docs/research/raw/pass-4-choosing-and-composing.md, Question 6):
 * "Keep rivals alive, mark what goes stale, write last."
 *
 * A plan keeps several angles alive beside the one it is on (the lead). Each
 * round, every live angle is priced again against the footage as it now is
 * (src/angles.ts, `priceAngles`, the same measure the slate uses); if one now
 * outranks the lead it is PROPOSED, never applied; and the weakest of the
 * others is revised — a model reads it again and its place is taken by the
 * first new reading that isn't already live. The loop stops after two rounds
 * in a row that change neither the lead's challenger nor any angle's grade.
 *
 * Taking the proposal is a new plan from that angle, as "Build this one
 * instead" is: nothing is deleted (invariant 6), and the plan you were on is
 * still there. Before it is taken it says what it would cost, the research's
 * way: how many of your beats it keeps, how many it would ask again, how many
 * you wrote yourself now argue the old claim, and how many recorded takes
 * would need recording again.
 *
 * Where it fails, the research's own: a lead that flips back. A proposal to
 * go back to a lead you left within the last three rounds is not made; the
 * loop waits for you.
 */
import type { PricedAngle } from "./angles.ts";
import { meaningWords } from "./retold.ts";

/** How many angles stay alive, the plan's own among them. */
export const LIVE = 4;
/** Rounds in a row with no change before the loop stops. */
export const QUIET_STOP = 2;
/** A lead left this many rounds ago or fewer is not proposed again. */
export const FLIP_ROUNDS = 3;

export interface LiveAngle extends PricedAngle {
  id: string;
  /** The plan's own claim, which the loop never revises. */
  lead: boolean;
}

const share = (a: Pick<PricedAngle, "backed" | "beats">) => (a.beats.length ? a.backed / a.beats.length : 0);

/** Ranked the slate's way: more of it already in your footage, then fewer to find. */
export function outranks(a: PricedAngle, b: PricedAngle): boolean {
  return share(a) > share(b) || (share(a) === share(b) && a.missing < b.missing);
}

/** The angle that now outranks the lead, the best of them, or null. Not one the plan left recently (`recent`, by claim). */
export function challenger(live: LiveAngle[], recent: string[] = []): LiveAngle | null {
  const lead = live.find((a) => a.lead);
  if (!lead) return null;
  const rivals = live.filter((a) => !a.lead && outranks(a, lead) && !recent.includes(norm(a.claim)));
  return rivals.sort((x, y) => (outranks(x, y) ? -1 : outranks(y, x) ? 1 : 0))[0] ?? null;
}

/** The one a round revises: the least of what isn't the lead (least backed, then most to find, then the oldest). */
export function weakest(live: LiveAngle[]): LiveAngle | null {
  const rest = live.filter((a) => !a.lead);
  if (!rest.length) return null;
  return [...rest].sort((x, y) => share(x) - share(y) || y.missing - x.missing)[0];
}

export const norm = (claim: string) => claim.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** The first of a model's new readings that isn't already live. */
export function freshReading<T extends { claim: string }>(readings: T[], live: Array<{ claim: string }>): T | null {
  const have = new Set(live.map((a) => norm(a.claim)));
  return readings.find((r) => r.claim.trim() && !have.has(norm(r.claim))) ?? null;
}

/** Whether a round changed anything the stop counts: any angle's grade, or who would be proposed. */
export function changed(before: Array<{ id: string; backed: number; band: string }>, after: Array<{ id: string; backed: number; band: string }>, challengerBefore: string | null, challengerAfter: string | null): boolean {
  if (challengerBefore !== challengerAfter) return true;
  const was = new Map(before.map((a) => [a.id, `${a.backed}:${a.band}`]));
  return after.some((a) => was.get(a.id) !== `${a.backed}:${a.band}`);
}

/**
 * WHAT TAKING A NEW LEAD WOULD COST, before it is taken.
 *
 * A beat of the plan carries over when the new angle asks for the same thing
 * (its need says mostly the same words); one that doesn't is asked again,
 * unless you wrote it (pinned: it now argues the old claim) or a take hangs
 * off it (stranded: recording again needed).
 */
export interface LeadCost {
  keeps: number;
  of: number;
  rewrites: number;
  pinned: number;
  stranded: number;
}

export function leadCost(
  planBeats: Array<{ id: string; need: string; byUser: boolean; kept: boolean }>,
  next: Array<{ need: string }>,
  takesOf: (beatId: string) => number,
): LeadCost {
  const wants = next.map((b) => meaningWords(b.need));
  const carries = (need: string) => {
    const w = meaningWords(need);
    if (!w.size) return false;
    return wants.some((x) => {
      let shared = 0;
      for (const t of w) if (x.has(t)) shared++;
      return shared / Math.min(w.size, x.size || 1) >= 0.6;
    });
  };
  const mine = planBeats.filter((b) => b.kept);
  let keeps = 0, rewrites = 0, pinned = 0, stranded = 0;
  for (const b of mine) {
    if (carries(b.need)) keeps++;
    else if (takesOf(b.id) > 0) stranded += takesOf(b.id);
    else if (b.byUser) pinned++;
    else rewrites++;
  }
  return { keeps, of: mine.length, rewrites, pinned, stranded };
}

/** The cost in a sentence, the research's: what it keeps, then what it costs you. */
export function leadCostSays(c: LeadCost): string {
  const parts = [`Switching keeps ${c.keeps} of your ${c.of} beat${c.of === 1 ? "" : "s"}.`];
  if (c.rewrites) parts.push(`It asks ${c.rewrites} again.`);
  if (c.pinned) parts.push(`${c.pinned} you wrote yourself would argue the old claim.`);
  if (c.stranded) parts.push(`${c.stranded} recorded take${c.stranded === 1 ? "" : "s"} would need recording again.`);
  if (!c.rewrites && !c.pinned && !c.stranded) parts.push("Nothing you made is lost.");
  return parts.join(" ");
}

/** Where the loop is, said once over the angles. */
export function loopSays(round: number, quiet: number, stopped: boolean, waiting: boolean): string {
  if (stopped) return `Stopped after round ${round}: two rounds in a row changed nothing. Run another round if your footage has changed.`;
  if (waiting) return `Round ${round}. An angle you left recently outranks this one again, so the loop is waiting for you rather than proposing it back.`;
  if (!round) return "Keeping these alive beside yours. Each round prices them again against your footage and rewrites the weakest.";
  return `Round ${round}${quiet ? `, ${quiet} in a row with no change` : ""}.`;
}

/* ── kept ─────────────────────────────────────────────────────────────── */

export interface LoopState {
  round: number;
  quiet: number;
  stopped: boolean;
  /** Claims the plan left as its lead, with the round it left them in: not proposed back within FLIP_ROUNDS. */
  left: Array<{ claim: string; round: number }>;
  /** The challenger the last round found, by angle id. */
  challenger: string | null;
}

export async function loopOf(db: D1Database, planId: string): Promise<{ state: LoopState; live: LiveAngle[] } | null> {
  const row = await db.prepare("SELECT round, quiet, stopped, left_json, challenger FROM plan_loops WHERE plan_id = ?").bind(planId).first<{ round: number; quiet: number; stopped: number; left_json: string | null; challenger: string | null }>();
  if (!row) return null;
  const { results } = await db.prepare("SELECT * FROM plan_angles WHERE plan_id = ? AND live = 1 ORDER BY lead DESC, idx").bind(planId).all<Record<string, unknown>>();
  const live = (results ?? []).map((r) => ({
    id: String(r.id),
    lead: !!r.lead,
    claim: String(r.claim),
    take: String(r.take ?? ""),
    beats: JSON.parse(String(r.beats_json ?? "[]")),
    backed: Number(r.backed),
    missing: Number(r.missing),
    band: String(r.band) as LiveAngle["band"],
    why: String(r.why ?? ""),
  }));
  let left: LoopState["left"] = [];
  try {
    left = JSON.parse(row.left_json ?? "[]");
  } catch {}
  return { state: { round: Number(row.round), quiet: Number(row.quiet), stopped: !!row.stopped, left, challenger: row.challenger }, live };
}

export async function saveLoop(db: D1Database, planId: string, state: LoopState, live: Array<Omit<LiveAngle, "id"> & { id?: string }>, now = Date.now()): Promise<LiveAngle[]> {
  const kept = live.map((a, i) => ({ ...a, id: a.id ?? `${planId}:${now.toString(36)}:${i}` }));
  await db.batch([
    db.prepare("INSERT OR REPLACE INTO plan_loops (plan_id, round, quiet, stopped, left_json, challenger, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)").bind(planId, state.round, state.quiet, state.stopped ? 1 : 0, JSON.stringify(state.left), state.challenger, now),
    /* Retired, not deleted: an angle the loop rewrote is still a record of what was tried. */
    db.prepare(`UPDATE plan_angles SET live = 0 WHERE plan_id = ? AND id NOT IN (${kept.map(() => "?").join(",") || "''"})`).bind(planId, ...kept.map((a) => a.id)),
    ...kept.map((a, i) =>
      db.prepare("INSERT OR REPLACE INTO plan_angles (id, plan_id, idx, lead, live, claim, take, beats_json, backed, missing, band, why, created_at) VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?)")
        .bind(a.id, planId, i, a.lead ? 1 : 0, a.claim, a.take, JSON.stringify(a.beats), a.backed, a.missing, a.band, a.why, now),
    ),
  ]);
  return kept;
}

/* ── a round ──────────────────────────────────────────────────────────── */

export interface RoundDeps {
  /** Price angles against the footage as it is now (src/angles.ts, priceAngles). */
  price: (angles: Array<Pick<PricedAngle, "claim" | "take" | "beats">>) => Promise<PricedAngle[]>;
  /** New readings of a claim (src/angles.ts, draftAngles): a model call. */
  readAgain: (claim: string) => Promise<Array<Pick<PricedAngle, "claim" | "take" | "beats">>>;
}

export interface RoundOut {
  state: LoopState;
  live: Array<Omit<LiveAngle, "id"> & { id?: string }>;
  /** The angle proposed as the new lead, or null. */
  proposed: (Omit<LiveAngle, "id"> & { id?: string }) | null;
  /** An angle the plan left recently outranks it again; the loop waits rather than propose it back. */
  waiting: boolean;
  /** The claim the round rewrote, and what took its place. */
  revised: { from: string; to: string } | null;
}

export async function runRound(state: LoopState, live: LiveAngle[], deps: RoundDeps): Promise<RoundOut> {
  const round = state.round + 1;
  const priced = await deps.price(live);
  const repriced: Array<Omit<LiveAngle, "id"> & { id?: string }> = live.map((a, i) => ({ ...priced[i], id: a.id, lead: a.lead }));
  let after = repriced;
  let revised: RoundOut["revised"] = null;
  const w = weakest(repriced as LiveAngle[]);
  if (w) {
    const fresh = freshReading(await deps.readAgain(w.claim).catch(() => []), repriced);
    if (fresh) {
      const [p] = await deps.price([fresh]);
      after = repriced.map((a) => (a === w ? { ...p, lead: false } : a));
      revised = { from: w.claim, to: p.claim };
    }
  }
  const recent = state.left.filter((l) => round - l.round <= FLIP_ROUNDS).map((l) => norm(l.claim));
  const ch = challenger(after as LiveAngle[], recent);
  const waiting = !ch && !!challenger(after as LiveAngle[]);
  const chKey = ch ? norm(ch.claim) : null;
  /* The rewritten one is new, so it is not counted as a change of grade: a round that only rewrites the weakest is a quiet one. */
  const common = repriced.filter((a) => after.includes(a));
  const moved = changed(
    live.filter((a) => common.some((c) => c.id === a.id)).map((a) => ({ id: a.id, backed: a.backed, band: a.band })),
    common.map((a) => ({ id: a.id!, backed: a.backed, band: a.band })),
    state.challenger,
    chKey,
  );
  const quiet = moved ? 0 : state.quiet + 1;
  return {
    state: { round, quiet, stopped: quiet >= QUIET_STOP, left: state.left.filter((l) => round - l.round <= FLIP_ROUNDS), challenger: chKey },
    live: after,
    proposed: ch,
    waiting,
    revised,
  };
}
