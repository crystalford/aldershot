/**
 * Per-plan caps, in SOURCE MINUTES.
 *
 * Minutes are the unit because minutes are what the cost is in
 * (05-INFRA-AND-COSTS.md §Metering). Never sell "unlimited" on a
 * variable-cost product.
 *
 * The cap is checked BEFORE work starts, and the refusal states the cap —
 * refusing after spending the money defeats the point (04-API-AND-JOBS.md
 * §Failure rules).
 */

/*
 * THE CANVAS'S FOUR PLANS, AND A FREE HOUR (2 Dec 2026).
 *
 * design/canvas/Settings.dc.html (`PLANS`) and Landing.dc.html price four:
 *
 *   Starter        $39   3 footage-hours a month · 1080p
 *   Creator        $99   7 footage-hours · 4K
 *   Studio         $249  18 footage-hours · 4K
 *   Your own keys  $29   10 footage-hours of rendering and checks, directing
 *                        and checking on your own key (src/own-key.ts)
 *
 * The canvas has no way to try it without paying. The owner chose ("decide
 * for me") to keep one: Free, one footage-hour a month, 1080p — enough to
 * make a short film from your own footage and see it work. It was 300
 * minutes; billing had never been switched on, so nobody was paying and
 * nothing is grandfathered.
 *
 * WHAT THE CANVAS ALSO SAYS AND THIS DOES NOT SELL, because none of it
 * exists yet: generated seconds included (there are no generated pictures),
 * "first in the queue" (there is one queue), "Scout included" (Scout is in
 * every plan), and "$12 a footage-hour past your plan" (past your plan,
 * reading stops until the 1st). `what` is the canvas's line with those taken
 * out, and the `claims` fidelity rule holds the landing page to it.
 *
 * A footage-hour is sixty source minutes — what checkCap counts. Storage the
 * canvas doesn't price; these are the build's.
 *
 * `pro` was the old $29 Studio's key. No paying account ever held it; it is
 * kept as a name for Creator so a row carrying it still reads.
 *
 * `balance` is an account that adds money and has it used up (src/balance.ts).
 * Hours and storage don't stop it, what is left does, so its hours are more
 * than there are in a month.
 */
export type Plan = "free" | "starter" | "creator" | "studio" | "byok" | "pro" | "balance";

/** The plans that are sold, in the canvas's order. */
export const PAID: readonly Exclude<Plan, "free" | "pro" | "balance">[] = ["starter", "creator", "studio", "byok"];

export interface PlanSpec {
  label: string;
  /** Dollars a month. */
  price: number;
  footageHours: number;
  sourceMinutes: number;
  storageGb: number;
  /** Renders at 4K. */
  fourK: boolean;
  /** What it buys, in the canvas's words, as far as they are true. */
  what: string[];
}

const plan = (label: string, price: number, footageHours: number, storageGb: number, fourK: boolean, what: string[]): PlanSpec => ({
  label,
  price,
  footageHours,
  sourceMinutes: footageHours * 60,
  storageGb,
  fourK,
  what,
});

export const PLANS: Record<Plan, PlanSpec> = {
  free: plan("Free", 0, 1, 25, false, ["1 footage-hour a month to try it", "1080p"]),
  starter: plan("Starter", 39, 3, 100, false, ["3 footage-hours a month", "1080p"]),
  creator: plan("Creator", 99, 7, 200, true, ["7 footage-hours a month", "4K"]),
  studio: plan("Studio", 249, 18, 500, true, ["18 footage-hours a month", "4K"]),
  byok: plan("Your own keys", 29, 10, 100, false, ["10 footage-hours of rendering and checks", "Directing and checking on your own key", "Never falls back to our bill"]),
  balance: plan("Pay as you go", 0, 1000, 2000, true, ["What you use comes out of your balance", "4K"]),
  pro: plan("Creator", 99, 7, 200, true, ["7 footage-hours a month", "4K"]),
};

export const isPlan = (v: unknown): v is Plan => typeof v === "string" && Object.hasOwn(PLANS, v);
export const isPaid = (v: unknown): v is (typeof PAID)[number] => typeof v === "string" && (PAID as readonly string[]).includes(v);

export interface CapCheck {
  ok: boolean;
  used: number;
  cap: number;
  remaining: number;
  /** The owner's account is metered but never blocked — see checkCap. */
  unlimited?: boolean;
  /** Plain-language refusal, stating the cap. Shown to the user verbatim. */
  message?: string;
}

function startOfMonth(now = Date.now()): number {
  const d = new Date(now);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1);
}

/**
 * Would transcribing `minutes` more take this account over its cap this month?
 *
 * Counts only source minutes actually consumed by ingest, since that is what
 * the cap is denominated in — a render or an extra LLM pass over an already-
 * ingested video does not consume more source minutes.
 */
export async function checkCap(db: D1Database, userId: string, plan: Plan, minutes: number): Promise<CapCheck> {
  const cap = (PLANS[plan] ?? PLANS.free).sourceMinutes;

  /*
   * THE OWNER IS METERED, NEVER BLOCKED.
   *
   * upsertUser puts the owner on Studio with the comment "so caps never block
   * their own testing" — but Studio's cap is a number like any other, and a
   * 2,674-minute upload duly hit it. Being unable to use your own product is
   * not a plan tier.
   *
   * Read here rather than passed in: there are two call sites today and the
   * one that matters is deep inside ingest, so a flag threaded through
   * arguments is a flag the third call site forgets. Usage is unaffected —
   * meter() writes usage_events regardless of this function, which is the
   * whole point: the owner's real consumption is what says what a plan should
   * cost.
   */
  const owner = await db
    .prepare(`SELECT is_owner FROM v2_users WHERE id=?`)
    .bind(userId)
    .first<{ is_owner: number }>();

  const row = await db
    .prepare(
      `SELECT COALESCE(SUM(source_minutes),0) AS used
         FROM usage_events
        WHERE user_id = ? AND created_at >= ? AND job_type = 'transcribe'`,
    )
    .bind(userId, startOfMonth())
    .first<{ used: number }>();

  const used = row?.used ?? 0;
  const remaining = Math.max(0, cap - used);
  if (owner?.is_owner) return { ok: true, used, cap, remaining, unlimited: true };
  if (used + minutes <= cap) return { ok: true, used, cap, remaining };

  const mins = (n: number) => `${Math.round(n)} minute${Math.round(n) === 1 ? "" : "s"}`;
  return {
    ok: false,
    used,
    cap,
    remaining,
    message:
      remaining > 0
        ? `That video is ${mins(minutes)}, and you have ${mins(remaining)} left this month on ${(PLANS[plan] ?? PLANS.free).label}. Move up a plan to read it now, or it can wait for the 1st.`
        : `You have used all ${(PLANS[plan] ?? PLANS.free).footageHours} footage-${(PLANS[plan] ?? PLANS.free).footageHours === 1 ? "hour" : "hours"} on ${(PLANS[plan] ?? PLANS.free).label} this month. Move up a plan to keep going, or it can wait for the 1st.`,
  };
}
