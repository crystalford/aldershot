/**
 * ONE BALANCE, ADDED TO BEFORE ANYTHING RUNS (decision 178).
 *
 * The owner, 29 Dec: free accounts "can run up the costs", and "people who
 * want to pay to use it instead of all the fuss". So making a film starts
 * with adding money, everything it uses comes out of that, and at nothing it
 * stops. There is no bill to come later, because there is nothing to bill.
 *
 * NOTHING IS KEPT TWICE. What came in is `money_in`, a row each time. What
 * went out is what the ledgers already say the work cost (src/usage.ts,
 * src/call-ledger.ts), at the multiples below, from the first day there was a
 * balance. A stored running total is a second answer to "how much is left",
 * and the day the two differ nobody can say which is right.
 *
 * WHAT DIDN'T FINISH ISN'T IN IT (decision 195). A job of ours that failed is
 * ours to pay for (decision 38), so its row is still in the ledger, and is
 * never counted against anybody's balance.
 *
 * A CALL ON THE PERSON'S OWN CLAUDE IS NOT IN IT. That is the whole of the
 * cheaper way to use this: same balance, no Claude taken from it.
 *
 * SWITCHED OFF until `PAY_FIRST` is "on": no way to add, and Free as it was.
 */
import { PAID } from "./plans.ts";
import { PRICES } from "./usage.ts";
import { ulid } from "./id.ts";

/**
 * What a person is charged for what it cost us. To be set again once one real
 * film has been measured from end to end: these are from list prices.
 */
export const MACHINE_TIMES = 3;
export const CLAUDE_TIMES = 2;

/**
 * Who can add money: everybody once it is switched on, and until then only the
 * one who runs this, so a real payment can be tried from end to end before
 * anybody else is offered one (decision 182).
 */
export const canPay = (env: { PAY_FIRST?: string }, user: { is_owner?: number | boolean }): boolean => payFirst(env) || Boolean(user.is_owner);
/** What has come in and gone back, newest first: what a payment being tried is watched on. */
export const moneySeen = async (db: D1Database, userId: string): Promise<Array<{ usd: number; at: number }>> =>
  (await db.prepare("SELECT usd, at FROM money_in WHERE user_id = ? ORDER BY at DESC, id DESC LIMIT 6").bind(userId).all<{ usd: number; at: number }>()).results;

/** One credit is one cent (decision 195), so a price can be said on a button and added up in the head. */
export const CREDITS_PER_USD = 100;

/**
 * WHAT AN EXPORT TAKES, said before it is pressed. A minute of finished film
 * is a cent of our machine's time at the most seen (a five-minute film came
 * to 4.7 cents, 30 Dec 2026, and to half that another time), so what is
 * said is the dearer of the two and what is taken is what it came to.
 */
export const EXPORT_USD_A_MINUTE = 0.0095;
export const exportCredits = (seconds: number): number => Math.max(1, Math.ceil((seconds / 60) * EXPORT_USD_A_MINUTE * MACHINE_TIMES * CREDITS_PER_USD));

/** What can be added at once. The least is what a card's own fee leaves worth taking. */
export const ADDS = [15, 40, 100] as const;
export type Add = (typeof ADDS)[number];
export const isAdd = (n: unknown): n is Add => (ADDS as readonly unknown[]).includes(n);

export const payFirst = (env: { PAY_FIRST?: string }): boolean => env.PAY_FIRST === "on";

export interface Balance {
  addedUsd: number;
  usedUsd: number;
  /** Never below nothing: the job that was running when it ran out is on us. */
  leftUsd: number;
}

export const NOTHING_YET = "Add money in Settings to start. Nothing runs, and nothing is taken, until you do.";
export const NOTHING_LEFT = "Your balance is used up, so nothing new will run. Add money in Settings and this can start again. Everything you’ve made is still here.";

export async function balanceOf(db: D1Database, userId: string): Promise<Balance> {
  const added = await db.prepare("SELECT SUM(usd) AS usd, MIN(at) AS since FROM money_in WHERE user_id = ?").bind(userId).first<{ usd: number | null; since: number | null }>();
  if (!added?.since) return { addedUsd: 0, usedUsd: 0, leftUsd: 0 };
  const [jobs, calls] = await Promise.all([
    db.prepare("SELECT SUM(cost_usd) AS usd FROM usage_events WHERE user_id = ? AND created_at >= ? AND outcome IS NOT 'failed'").bind(userId, added.since).first<{ usd: number | null }>(),
    db.prepare("SELECT SUM(cost_usd * CASE provider WHEN 'anthropic' THEN ? ELSE ? END) AS usd FROM model_calls WHERE user_id = ? AND at >= ? AND paid_by = 'us'").bind(CLAUDE_TIMES, MACHINE_TIMES, userId, added.since).first<{ usd: number | null }>(),
  ]);
  const addedUsd = added.usd ?? 0, usedUsd = (jobs?.usd ?? 0) * MACHINE_TIMES + (calls?.usd ?? 0);
  return { addedUsd, usedUsd, leftUsd: Math.max(0, addedUsd - usedUsd) };
}

/**
 * Money that has arrived. `ref` is what paid it, and one payment is one row
 * however many times Stripe tells us about it: a webhook is delivered again
 * whenever our answer was slow. An account on a plan it pays for stays on it,
 * and so does the owner's, which a balance would start to stop.
 */
export async function addMoney(db: D1Database, m: { userId: string; usd: number; ref: string; payment?: string | null; at?: number }): Promise<boolean> {
  if (!Number.isFinite(m.usd) || m.usd <= 0) return false;
  const put = await db.prepare("INSERT OR IGNORE INTO money_in (id, user_id, usd, ref, payment, at) VALUES (?, ?, ?, ?, ?, ?)").bind(ulid(), m.userId, m.usd, m.ref, m.payment ?? null, m.at ?? Date.now()).run();
  if (!put.meta.changes) return false;
  const keeps: string[] = [...PAID, "pro", "balance"];
  await db.prepare(`UPDATE v2_users SET plan = 'balance' WHERE id = ? AND is_owner = 0 AND plan NOT IN (${keeps.map(() => "?").join(",")})`).bind(m.userId, ...keeps).run();
  return true;
}

/**
 * MONEY THAT WENT BACK (decision 180): a row that takes away, so the row it
 * came in on is still there to be read. `share` is how much of the payment has
 * gone back altogether, and Stripe says it again with every part refund and
 * every delivery, so what is written is only what isn't already down. One
 * statement, because two deliveries can land at once.
 */
export async function takeBack(db: D1Database, payment: string, share: number, why: "refund" | "dispute", at = Date.now()): Promise<string> {
  const put = await db
    .prepare(
      `INSERT INTO money_in (id, user_id, usd, ref, payment, at)
       SELECT ?1, user_id, -(MAX(usd) * ?3 + SUM(CASE WHEN usd < 0 OR ref LIKE 'back:%' THEN usd ELSE 0 END)), ?4 || ?1, payment, ?5
       FROM money_in WHERE payment = ?2 GROUP BY user_id, payment
       HAVING MAX(usd) * ?3 + SUM(CASE WHEN usd < 0 OR ref LIKE 'back:%' THEN usd ELSE 0 END) > 0.004`,
    )
    .bind(ulid(), payment, share, `${why}:`, at)
    .run();
  return put.meta.changes ? "taken off the balance" : "nothing of ours to take, or already taken";
}
/** A dispute that was won: what it took comes back, once. */
export async function giveBack(db: D1Database, payment: string, at = Date.now()): Promise<string> {
  const put = await db.prepare("INSERT OR IGNORE INTO money_in (id, user_id, usd, ref, payment, at) SELECT ?1, user_id, -SUM(usd), 'back:' || payment, payment, ?3 FROM money_in WHERE payment = ?2 AND ref LIKE 'dispute:%' GROUP BY user_id, payment").bind(ulid(), payment, at).run();
  return put.meta.changes ? "put back on the balance" : "nothing to put back, or already back";
}

const MONTH = 30 * 86_400_000;

/**
 * KEEPING THE FILES, A DAY AT A TIME. The ledger prices a file's first month
 * when it arrives and never again, which is how a full account nobody opens
 * would cost us for ever. So each day, for each account with a balance, what
 * has been here longer than that month is a thirtieth of a month more.
 *
 * The row's id is the account and the day, so a sweep that runs every hour
 * writes it once. Taken only while something is left.
 */
export async function chargeKeeping(db: D1Database, now = Date.now()): Promise<number> {
  const day = new Date(now).toISOString().slice(0, 10), old = now - MONTH;
  const { results } = await db.prepare("SELECT id FROM v2_users WHERE plan = 'balance' AND is_owner = 0 AND id NOT IN (SELECT user_id FROM usage_events WHERE job_type = 'keeping' AND id LIKE 'keep:%:' || ?)").bind(day).all<{ id: string }>();
  let wrote = 0;
  for (const { id } of results) {
    const one = async (table: string, more = ""): Promise<number> => (await db.prepare(`SELECT COALESCE(SUM(bytes), 0) AS b FROM ${table} WHERE user_id = ? AND created_at < ?${more}`).bind(id, old).first<{ b: number }>())?.b ?? 0;
    const bytes = (await one("sources")) + (await one("renders", " AND state = 'ready'")) + (await one("film_reels")) + (await one("film_voices"));
    if (!bytes || (await balanceOf(db, id)).leftUsd <= 0) continue;
    const usd = ((bytes / 1e9) * PRICES.usd_per_gb_month_r2) / 30;
    await db.prepare("INSERT OR IGNORE INTO usage_events (id, user_id, job_type, bytes_stored, unit_prices, cost_usd, outcome, created_at) VALUES (?, ?, 'keeping', ?, ?, ?, 'found', ?)").bind(`keep:${id}:${day}`, id, bytes, JSON.stringify({ usd_per_gb_month_r2: PRICES.usd_per_gb_month_r2 }), usd, now).run();
    wrote++;
  }
  return wrote;
}

/** What this month's use of the balance went on, dearest first, in what the person was charged. */
export type Went = "claude" | "reading" | "making" | "keeping" | "rest";
export async function wentOn(db: D1Database, userId: string, since: number): Promise<Array<{ on: Went; usd: number }>> {
  const first = (await db.prepare("SELECT MIN(at) AS at FROM money_in WHERE user_id = ?").bind(userId).first<{ at: number | null }>())?.at;
  if (!first) return [];
  const from = Math.max(first, since), sums = new Map<Went, number>(), put = (on: Went, usd: number): void => void sums.set(on, (sums.get(on) ?? 0) + usd);
  const jobs = await db.prepare("SELECT job_type AS t, SUM(cost_usd) AS usd FROM usage_events WHERE user_id = ? AND created_at >= ? AND outcome IS NOT 'failed' GROUP BY job_type").bind(userId, from).all<{ t: string; usd: number | null }>();
  for (const r of jobs.results) put(["transcribe", "align", "probe", "frames", "proxy"].includes(r.t) ? "reading" : ["render", "shorts", "film-check", "film-look"].includes(r.t) ? "making" : r.t === "keeping" ? "keeping" : "rest", (r.usd ?? 0) * MACHINE_TIMES);
  const calls = await db.prepare("SELECT provider AS p, SUM(cost_usd) AS usd FROM model_calls WHERE user_id = ? AND at >= ? AND paid_by = 'us' GROUP BY provider").bind(userId, from).all<{ p: string; usd: number | null }>();
  for (const r of calls.results) put(r.p === "anthropic" ? "claude" : "rest", (r.usd ?? 0) * (r.p === "anthropic" ? CLAUDE_TIMES : MACHINE_TIMES));
  return [...sums].map(([on, usd]) => ({ on, usd })).filter((x) => x.usd > 0).sort((a, b) => b.usd - a.usd);
}

/** One thing that ran, as the balance lists it: what it was, of what, and what it took, or that it was given back. */
export interface Lately { what: string; of: string | null; usd: number; back: boolean; at: number }
const DID: Record<string, string> = { render: "Exported", shorts: "Made a short from", "film-check": "Checked", transcribe: "Listened to", proxy: "Got ready to edit", align: "Timed the words in", keeping: "A day of keeping your files", shots: "Looked through", tempo: "Found the beat in", scan: "Looked through" };
/**
 * The last few, newest first, each job once however many rows it wrote. Named
 * by the film or the video it was for where the ledger can say, and by what
 * it did where it can't.
 */
export async function lately(db: D1Database, userId: string, most = 8): Promise<Lately[]> {
  const first = (await db.prepare("SELECT MIN(at) AS at FROM money_in WHERE user_id = ?").bind(userId).first<{ at: number | null }>())?.at;
  if (!first) return [];
  const { results } = await db
    .prepare(
      `SELECT u.job_type AS t, SUM(CASE WHEN u.outcome IS 'failed' THEN 0 ELSE u.cost_usd END) AS usd, MIN(CASE WHEN u.outcome IS 'failed' THEN 1 ELSE 0 END) AS back, MAX(u.created_at) AS at,
              MAX(COALESCE(p.title, s.title)) AS of_
       FROM usage_events u LEFT JOIN jobs j ON j.id = u.job_id LEFT JOIN renders r ON r.id = j.ref_id
         LEFT JOIN v2_projects p ON p.id = COALESCE(r.project_id, j.ref_id) LEFT JOIN sources s ON s.id = j.ref_id
       WHERE u.user_id = ? AND u.created_at >= ? AND u.cost_usd > 0
       GROUP BY COALESCE(u.job_id, u.id) ORDER BY at DESC LIMIT ?`,
    )
    .bind(userId, first, most)
    .all<{ t: string; usd: number; back: number; at: number; of_: string | null }>();
  return results.map((r) => ({ what: DID[r.t] ?? "Worked on your video", of: DID[r.t] && r.t !== "keeping" ? r.of_ : null, usd: r.usd * MACHINE_TIMES, back: Boolean(r.back), at: r.at }));
}
