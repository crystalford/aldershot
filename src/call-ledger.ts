/**
 * THE LEDGER, ONE ROW A MODEL CALL — what each call cost and who paid for it.
 *
 * Until now a job summed the tokens of every call it made and wrote them on
 * its one usage row, where they were priced at one rate for every Workers AI
 * text model (the dearest in use) and in dollars for every Anthropic call,
 * whoever's key it went out on. Three things were wrong with that, and each
 * moved a number somebody acts on:
 *
 *   - A title on inkling-2-small was priced at glm-5.3's rate, about four
 *     times what it cost. Every Workers AI answer says what it cost, in
 *     neurons (`usage.neurons`); that figure is now the one recorded.
 *   - A call on the account's own Anthropic key was counted as ours. The
 *     spend brake reads that sum, so somebody on Your own keys walked into a
 *     brake on work their own account had paid for.
 *   - An answer served from the call cache still carried the usage of the
 *     call that first made it, and the caller metered it again.
 *
 * So the call is recorded where it is made — `runRead` and `callReason` in
 * src/llm.ts, the only two places a text model is spoken to — and a job's
 * usage row no longer prices text tokens at all (`text_priced_per_call` in
 * PRICES, which rows written before it don't carry, so they keep the price
 * they were written with). Embeddings, speech and voices are still metered
 * on the job, at their own models' rates, as they always were.
 *
 * Whose account a call is for comes from the per-account env
 * (src/own-key.ts, `accountEnv`), which every request and every job already
 * goes through to find the account's key. A call made with no account — the
 * canary — is the platform's, and says so with no user.
 */

import { ulid } from "./id.ts";
import { PRICES, type Prices } from "./usage.ts";

export type Payer = "us" | "user";

/** One call, as recorded. */
export interface CallRow {
  user_id: string | null;
  job_id: string | null;
  /** What asked: the capability or the reader's own name for its call. */
  work: string;
  model: string;
  provider: "workers-ai" | "anthropic";
  /** "user" when the account's own key paid; nothing of ours was spent. */
  paid_by: Payer;
  tokens_in: number;
  tokens_out: number;
  cache_read: number;
  cache_write: number;
  /** What Workers AI says the call cost. Null when the answer didn't say. */
  neurons: number | null;
}

const n = (v: unknown): number => (Number.isFinite(Number(v)) ? Number(v) : 0);

/**
 * What a call's answer says it used. Both providers' names for the token
 * counts; Anthropic's `input_tokens` is what wasn't read from its cache, so
 * the three Anthropic figures add up rather than overlap.
 */
export function usedBy(raw: unknown): Pick<CallRow, "tokens_in" | "tokens_out" | "cache_read" | "cache_write" | "neurons"> {
  const u = (raw as { usage?: Record<string, unknown> } | null)?.usage ?? {};
  const neurons = u.neurons === undefined || u.neurons === null || !Number.isFinite(Number(u.neurons)) ? null : Number(u.neurons);
  return {
    tokens_in: n(u.prompt_tokens ?? u.input_tokens),
    tokens_out: n(u.completion_tokens ?? u.output_tokens),
    cache_read: n(u.cache_read_input_tokens),
    cache_write: n(u.cache_creation_input_tokens),
    neurons,
  };
}

/**
 * What the call cost whoever paid, in dollars, at the prices given.
 *
 * Workers AI: the neurons it reported, at the neuron price. An answer that
 * didn't report them is priced from its tokens at its own model's rate, and
 * a model with no rate here at the dearest text model's, which errs the way
 * a brake should. Anthropic: tokens at its list prices, cache reads and
 * writes at theirs.
 */
export function callCost(c: Pick<CallRow, "provider" | "model" | "tokens_in" | "tokens_out" | "cache_read" | "cache_write" | "neurons">, p: Prices = PRICES): number {
  const m = (x: number) => x / 1e6;
  if (c.provider === "anthropic") {
    return (
      m(c.tokens_in) * p.usd_per_m_anthropic_in +
      m(c.tokens_out) * p.usd_per_m_anthropic_out +
      m(c.cache_read) * p.usd_per_m_anthropic_cache_read +
      m(c.cache_write) * p.usd_per_m_anthropic_cache_write
    );
  }
  if (c.neurons !== null) return (c.neurons / 1000) * p.usd_per_1k_neurons;
  const rate = p.text_usd_per_m[c.model as keyof Prices["text_usd_per_m"]];
  if (rate) return m(c.tokens_in) * rate[0] + m(c.tokens_out) * rate[1];
  const neurons = m(c.tokens_in) * p.neurons_per_m_tokens_in + m(c.tokens_out) * p.neurons_per_m_tokens_out;
  return (neurons / 1000) * p.usd_per_1k_neurons;
}

/** What the ledger needs from the env a call was made with. */
export interface LedgerEnv {
  DB?: D1Database;
  ACCOUNT_ID?: string;
  ACCOUNT_JOB?: string;
}

/**
 * Writes one call's row. Never throws: a ledger that can't be written must
 * not take the answer away from the person who asked. An env with no
 * database — a test's stand-in — records nothing.
 */
export async function recordCall(
  env: LedgerEnv,
  call: { work: string; model: string; provider: CallRow["provider"]; paid_by: Payer; raw: unknown },
  now = Date.now(),
): Promise<CallRow | null> {
  const row: CallRow = {
    user_id: env.ACCOUNT_ID ?? null,
    job_id: env.ACCOUNT_JOB ?? null,
    work: call.work,
    model: call.model,
    provider: call.provider,
    paid_by: call.paid_by,
    ...usedBy(call.raw),
  };
  if (!env.DB) return row;
  try {
    await env.DB.prepare(
      `INSERT INTO model_calls
         (id, user_id, job_id, work, model, provider, paid_by,
          tokens_in, tokens_out, cache_read, cache_write, neurons,
          unit_prices, cost_usd, at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    )
      .bind(
        ulid(),
        row.user_id,
        row.job_id,
        row.work,
        row.model,
        row.provider,
        row.paid_by,
        row.tokens_in,
        row.tokens_out,
        row.cache_read,
        row.cache_write,
        row.neurons,
        JSON.stringify(PRICES),
        callCost(row),
        now,
      )
      .run();
  } catch (err) {
    console.warn(`[ledger] a ${call.work} call on ${call.model} was not recorded: ${err instanceof Error ? err.message : String(err)}`);
  }
  return row;
}

/** What this account's calls cost us since `since` — never what its own key paid. */
export async function callsSpent(db: D1Database, userId: string, since: number): Promise<number> {
  const row = await db
    .prepare(`SELECT SUM(cost_usd) AS spent FROM model_calls WHERE user_id=? AND at>=? AND paid_by='us'`)
    .bind(userId, since)
    .first<{ spent: number | null }>();
  return row?.spent ?? 0;
}

/**
 * The env a piece of work runs under, carrying whose it is. `accountEnv`
 * uses this; so does anything that works through several accounts with one
 * env, like the nightly sweep.
 */
export function forAccount<E extends object>(env: E, userId: string | null | undefined, jobId?: string | null): E {
  if (!userId) return env;
  return { ...env, ACCOUNT_ID: userId, ...(jobId ? { ACCOUNT_JOB: jobId } : {}) };
}
