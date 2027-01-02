/**
 * Metering. Every job consumer writes exactly one `usage_events` row when it
 * finishes — "a job that does not meter is a bug" (04-API-AND-JOBS.md).
 *
 * The row records what was actually burned AND the unit prices at that moment,
 * snapshotted rather than referenced, so that when prices change the history
 * stays true and last month's total does not silently move
 * (05-INFRA-AND-COSTS.md §Metering).
 *
 * Cost is then a query, never a running total anyone has to maintain.
 */

import { ulid } from "./id.ts";

/**
 * Unit prices, 2026-08. Everything is priced per source minute where possible,
 * because that is the only unit that moves spend here (05-INFRA §Metering).
 *
 * Workers AI is billed in Neurons at $0.011 per 1,000. The per-model neuron
 * rates below come from the catalog; see docs/decisions/models.md.
 */
export const PRICES = {
  usd_per_1k_neurons: 0.011,

  /** Whisper large-v3-turbo: 46.63 neurons per audio-minute. */
  neurons_per_audio_min_transcribe: 46.63,
  /** Deepgram Nova-3 (the diarization upgrade): 472.73 neurons per audio-minute. */
  neurons_per_audio_min_transcribe_diarized: 472.73,

  /*
   * glm-5.3: $1.40 in / $4.40 out per million tokens, which at $0.011 per
   * 1,000 neurons is 127,273 in / 400,000 out.
   *
   * UNTIL 1 DEC 2026 THESE WERE glm-5.3-flash's RATES (13,636 / 45,455) —
   * a model that only ever named things, and that Cloudflare retired on 20
   * Nov. Every other text job — the judge, the direction, Sketch — runs on
   * full glm-5.3 (src/models.ts, resolveFor), at about nine times that. So
   * the ledger, and the spend cap that reads it, understated nearly every
   * Workers AI text call by about nine times: the brake was set for a model
   * that wasn't doing the work.
   *
   * A row does not say which Workers AI model ran, so there is one rate, and
   * it is the dearest text model in use. Titles (inkling-2-small, $0.30 /
   * $1.00) are overstated by it; a cap that brakes a little early is the
   * right way round. The exact figure exists — every Workers AI answer
   * carries `usage.neurons` — and since 2 Dec 2026 it is recorded per call
   * (src/call-ledger.ts). These rates now price only rows written before
   * that, and a call whose answer didn't say.
   */
  neurons_per_m_tokens_in: 127_273,
  neurons_per_m_tokens_out: 400_000,

  /*
   * TEXT TOKENS ARE PRICED PER CALL NOW, NOT PER JOB (src/call-ledger.ts).
   *
   * Every text model call writes its own row in model_calls, with the
   * neurons Workers AI says it cost, or Anthropic's dollars and whose key
   * paid. A job's usage row still records its tokens, and no longer prices
   * them — priced twice, the brake would count every call double. Rows
   * written before this flag existed don't carry it in their snapshot, so
   * they keep the price they were written with.
   */
  text_priced_per_call: 1,

  /*
   * Workers AI text models, dollars per million tokens in and out, for a
   * call whose answer didn't say its neurons. Not otherwise read: the
   * neurons are the bill. A model missing here is priced at the rates above.
   */
  text_usd_per_m: {
    "@cf/zai-org/glm-5.3": [1.4, 4.4],
    "@cf/thinkingmachines/inkling-2-small": [0.3, 1.0],
  } as Record<string, readonly [number, number]>,

  /** bge-large-en-v1.5: 18,582 neurons per million input tokens. */
  neurons_per_m_tokens_embed: 18_582,

  /*
   * ANTHROPIC, IN DOLLARS, BECAUSE NEURONS ARE A CLOUDFLARE UNIT.
   *
   * Every token this product metered was priced at Workers AI neuron rates,
   * whichever provider actually ran the call — so the moment src/llm.ts could
   * reach Anthropic, the ledger started understating those calls by about an
   * order of magnitude. The spend cap reads that ledger, so the brake was
   * calibrated in the wrong unit too.
   *
   * Claude Opus 5.5 list prices, per million tokens, as of 21 Oct 2026. Doc
   * 10's own instruction about its cost table applies here: "confirm every
   * price", and re-run on the first hundred real jobs. A second Anthropic
   * model means a second row — there is deliberately no default, so adding
   * one is a thing somebody does on purpose.
   */
  usd_per_m_anthropic_in: 4,
  usd_per_m_anthropic_out: 20,
  /** A cache hit, which is the whole point of caching: 0.05x the input rate. */
  usd_per_m_anthropic_cache_read: 0.2,
  /** Writing the entry: 1.25x input for the 5-minute cache. */
  usd_per_m_anthropic_cache_write: 5,

  /** R2, per GB-month stored and per GB delivered (R2 has no egress fee). */
  usd_per_gb_month_r2: 0.015,
  usd_per_gb_delivered: 0,

  /** Cloudflare Stream, per minute stored and per minute delivered. */
  usd_per_stream_min_stored: 0.005,
  usd_per_stream_min_delivered: 0.001,

  /**
   * Containers, per CPU-second. KEPT FOR HISTORY ONLY — every row written
   * before the three dimensions below was priced with it, and prices are
   * snapshotted per row so those rows must still recompute. New container work
   * is priced by the shape of the machine; see below.
   */
  usd_per_cpu_second: 0.000_02,

  /*
   * WHAT A CONTAINER ACTUALLY COSTS, IN THE THREE DIMENSIONS IT BILLS IN.
   *
   * A single per-CPU-second rate is not what Cloudflare charges. Memory and
   * disk are billed on the PROVISIONED size of the instance for every second
   * it is awake, whether the job touches them or not; only CPU is billed on
   * consumption. Pricing all of it as one flat CPU rate understated a
   * standard-4 by 5.6x, which is how a $23 line arrived unannounced.
   */
  usd_per_gib_second: 0.000_002_5,
  usd_per_vcpu_second: 0.000_02,
  usd_per_disk_gb_second: 0.000_000_07,
} as const;

/**
 * The machines, and which work runs on which.
 *
 * Kept as a job-type map rather than a column on usage_events: the mapping is
 * a fact about the deploy (see wrangler.jsonc), it is already true of every
 * historical row, and a migration to record what we can already derive would
 * be a schema change for nothing.
 */
export const INSTANCE = {
  "standard-4": { gib: 12, vcpu: 4, disk_gb: 20 },
  "standard-2": { gib: 6, vcpu: 1, disk_gb: 12 },
} as const;

export const RUNS_ON: Partial<Record<JobType, keyof typeof INSTANCE>> = {
  render: "standard-4",
  shorts: "standard-4",
  proxy: "standard-4",
  /* Torch wants the cores: a forward pass is the whole cost here, and on
     standard-2's single vCPU it runs at about a quarter of the speed for
     exactly the same number of CPU-seconds of billing. */
  align: "standard-4",
  take: "standard-4",
  depth: "standard-4",
  tempo: "standard-4",
  shots: "standard-4",
};

export type Prices = typeof PRICES;

export type JobType =
  | "probe"
  | "frames"
  | "transcribe"
  | "embed"
  | "score"
  | "pass"
  | "render"
  /* A small copy of a film, to check before it is exported (src/film-check.ts). */
  | "film-check"
  /* One shot of it, finished, for the player (src/film-looks.ts). */
  | "film-look"
  /* A day of keeping an account's files, past the month they came with (src/balance.ts). */
  | "keeping"
  | "shorts"
  | "proxy"
  | "tts"
  /* One Scout run. Its own type because its cost line is unlike every other
     one here: frontier calls and adapter quota rather than minutes of
     footage, and per-job cost is the number the business runs on. */
  | "scout"
  /* A step of a plan's loop (src/loop-run.ts): a model reading and retrieval per beat, no footage minutes. */
  | "loop"
  | "stage"
  /* An edit typed under the film, read into moves (src/film-edit-run.ts): one call, on the person’s key where there is one. */
  | "edit"
  /* One section written as a scene (src/scene-write.ts): the person's own key. */
  | "scene"
  /* Forced alignment over one source. Container minutes on a machine
     carrying a 1.26 GB model, charged — like the proxy — whether it worked
     or not, because the time was spent either way. */
  | "align"
  /* The judge over the eval set. Tokens rather than minutes, and its own
     type because it is the one job in this product that costs money and
     produces nothing a user watches — it produces a number about the
     product itself. */
  | "judge"
  /* Aligning one recorded take. Container seconds on the machine with the
     model, and a short file — the cheapest thing that machine does. */
  | "take"
  /* Finding the quoted words in a film's clips (src/film-words.ts): the same machine, a few seconds a clip. */
  | "words"
  /* A line's voice taken out of one of their videos (src/film-lift.ts): the same machine, a few seconds a line. */
  | "lift"
  /* A whole script read in one go, listened to once (src/film-straight-store.ts): the small speech model, by the minute, and seconds of a machine. */
  | "straight"
  /* A film's recorded lines put through the studio, and its clips measured (src/film-studio.ts): minutes of the aligner's machine, no model anybody charges for. */
  | "studio"
  /* Words taken out of a recorded line, and its pauses shortened (src/film-trim.ts): the same machine, a second or two a line. */
  | "trim"
  /* A film's lines read by a voice (src/film-voiced.ts); each line is metered as "tts". */
  | "read"
  /* Choosing the part of a photo that is shown (src/photo-frame.ts): the same machine, a second a photo. */
  | "frame"
  /* Finding some words on a photo of a page (src/page-words.ts): the same machine, a few seconds a page. */
  | "page"
  /* Finding the faces in a film's clips (src/film-faces.ts): the same machine, a few seconds a clip. */
  | "faces"
  /* Listening and looking for a name in a film's clips (src/film-names-store.ts): the same machine, a minute a clip at most. */
  | "names"
  /* Measuring the light in a film's clips (src/film-light.ts): the same machine, a second a clip. */
  | "light"
  /* Looking at where a film's clips were filmed (src/film-place.ts): the same machine, a second or two a clip. */
  | "places"
  /* How somebody in a film's clips is sitting or standing, for match cuts (src/film-same-pose.ts): the same machine, a few seconds a clip. */
  | "poses"
  /* Music made out of somebody's own words (src/film-rant.ts): the same machine, a few seconds. */
  | "rant"
  /* Photographs and stretches of video brought in from an open library (src/open-fetch.ts): a few seconds of the encoder each. */
  | "open"
  /* Code drawn a frame at a time in a browser of our own (src/film-pieces.ts). */
  | "piece"
  /* Listening to what somebody said back to a clip and putting it in (src/film-backtalk.ts). */
  | "backtalk"
  /* Going through the frames of somebody's footage for what is in them (src/seen.ts): our own machine, and no model is paid for. */
  | "seen"
  /* Sketch drawing a film's shots: one small model call a shot, and none for
     a card. Free to the person, as the canvas prices it. */
  | "draw"
  /* One generated picture (src/picture-makers.ts). Priced in dollars the
     maker's own way — `usd` — and nothing when the person's own key paid. */
  | "picture"
  /* Reading how deep one generated still is (src/film-depth.ts): a few
     container seconds on the machine with the model, once a picture. */
  | "depth"
  /* Listening for the beat of a film's music (src/film-tempo.ts): a few
     container seconds, once a track. */
  | "tempo"
  /* Claude looking at an old film’s shots and picking some for each line, on the person’s key (src/film-reel-see.ts). */
  | "see"
  /* Asking the Library of Congress for recordings, and listening to one (src/film-voices.ts). The asking is free; the listening is metered as the "transcribe" it is. */
  | "voice-search"
  /* Claude searching the web for where a line was said, on the person’s own key (src/said-find.ts). Nothing of ours is spent. */
  | "said-search"
  /* Claude reading what somebody said about a subject across their videos, on the person’s own key (src/said-by-year.ts). Nothing of ours is spent. */
  | "said-subject"
  /* One step of Scout finding a shot's clip with the person's own computer and key (src/film-hunt-run.ts). Nothing of ours is spent. */
  | "original"
  | "hunt"
  /* Claude sorting a pile of notes into a script, or writing one from them, on the person’s own key (src/pile-store.ts). */
  | "pile"
  /* Claude writing a reply to a letter, on the owner’s own key (src/mail-draft.ts). Nothing of ours is spent. */
  | "mail-draft"
  | "voice"
  /* Going through an old film shot by shot (src/film-reels.ts): the whole
     film read once on the render machine. */
  | "shots"
  /* Watching how another video is cut (src/film-rhythm-store.ts). */
  | "rhythm"
  /* The film's conversation reading what was meant, when its patterns
     don't (src/film-route.ts): one small model call, a few hundred tokens. */
  | "route";

export interface UsageInput {
  user_id: string;
  job_id?: string | null;
  job_type: JobType;
  source_minutes?: number;
  cpu_ms?: number;
  gpu_ms?: number;
  tokens_in?: number;
  tokens_out?: number;
  /**
   * Who ran it. Absent means Workers AI, which is what every row written
   * before this field existed was.
   */
  provider?: "workers-ai" | "anthropic";
  /** Tokens served from the prompt cache, at a fraction of the input rate. */
  cache_read_tokens?: number;
  /** Tokens written into the prompt cache, at a premium over the input rate. */
  cache_write_tokens?: number;
  bytes_stored?: number;
  bytes_delivered?: number;
  stream_minutes_stored?: number;
  stream_minutes_delivered?: number;
  /*
   * What the work produced: "found" when it did something, "empty" when it ran
   * and produced nothing, "failed" when it died.
   *
   * IT IS NOT OPTIONAL IN SPIRIT ANY MORE. This used to say "absent for job
   * types where the question is meaningless — a proxy either exists or the
   * job failed", and on that reading the proxy call site omitted it; 9,702 of
   * the 9,703 rows in the development database have no outcome at all.
   *
   * The question is not meaningless, it was just not being asked. Decision 38
   * is "charge for what drives cost; absorb the failed attempts" — so the
   * business eats every failure, and until monthUsage read this column there
   * was no way to see how much it was eating. That is what `wasted` below is
   * for, and it is the whole reason a job type that can fail should say so.
   */
  outcome?: "found" | "empty" | "failed";
  /** Set when the diarization upgrade was used, which costs ~10x. */
  diarized?: boolean;
  /**
   * What the work cost in dollars, when the provider's price is not one of
   * the meters above: a generated picture, priced per picture by its maker.
   * Added to whatever the meters come to.
   */
  usd?: number;
}

/**
 * Turns measured work into dollars using the prices passed in — never the
 * module constant directly, so a historical row can be recomputed against the
 * prices it was actually written with.
 */
export function computeCost(u: UsageInput, p: Prices): number {
  /*
   * AN ANTHROPIC CALL IS PRICED IN DOLLARS, NOT NEURONS.
   *
   * `tokens_in` on an Anthropic row is the tokens that were NOT cached —
   * which is how the provider reports it — so the three token figures add up
   * rather than overlapping. Pricing a cache read at the input rate would
   * make caching look like it saved nothing, and pricing it at zero would
   * make a long cached conversation look free.
   */
  /* Text tokens are on the call ledger; see `text_priced_per_call`. */
  const perCall = (p as { text_priced_per_call?: number }).text_priced_per_call === 1;
  if (u.provider === "anthropic") {
    if (perCall) return 0;
    const m = (n: number | undefined) => (n ?? 0) / 1e6;
    return (
      m(u.tokens_in) * p.usd_per_m_anthropic_in +
      m(u.tokens_out) * p.usd_per_m_anthropic_out +
      m(u.cache_read_tokens) * p.usd_per_m_anthropic_cache_read +
      m(u.cache_write_tokens) * p.usd_per_m_anthropic_cache_write
    );
  }

  const neurons =
    (u.source_minutes ?? 0) *
      (u.diarized
        ? p.neurons_per_audio_min_transcribe_diarized
        : u.job_type === "transcribe"
          ? p.neurons_per_audio_min_transcribe
          : 0) +
    (u.job_type === "embed"
      ? ((u.tokens_in ?? 0) / 1e6) * p.neurons_per_m_tokens_embed
      : perCall
        ? 0
        : ((u.tokens_in ?? 0) / 1e6) * p.neurons_per_m_tokens_in + ((u.tokens_out ?? 0) / 1e6) * p.neurons_per_m_tokens_out);

  const aiCost = (neurons / 1000) * p.usd_per_1k_neurons;

  /*
   * CONTAINER TIME, PRICED BY THE SHAPE OF THE MACHINE.
   *
   * `cpu_ms` is and always was WALL-CLOCK — every caller computes it as
   * Date.now() - t0 — which is the right measurement, because memory and disk
   * bill on the provisioned size for every second the instance is awake. It
   * was the RATE that was wrong: one flat per-CPU-second figure, blind to the
   * fact that a standard-4 reserves 12 GiB and 20 GB the whole time.
   *
   * vCPU is deliberately NOT charged here, and that is not laziness. It bills
   * on consumption, which a Worker cannot observe — and on the invoice that
   * prompted all of this, vCPU was $0.10 against $23.58 of memory, 0.4% of
   * container spend, because these instances are almost never CPU-saturated.
   * Inventing a utilisation factor would add error, not remove it. Memory plus
   * disk on wall-clock is not an estimate: it is the billing rule.
   *
   * Rows written before those rates existed carry prices that lack them, and
   * prices are snapshotted per row, so those fall back to what they were
   * actually priced with rather than being silently restated.
   */
  const seconds = (u.cpu_ms ?? 0) / 1000;
  const shape = RUNS_ON[u.job_type];
  const perSecond =
    shape && p.usd_per_gib_second != null
      ? INSTANCE[shape].gib * p.usd_per_gib_second +
        INSTANCE[shape].disk_gb * p.usd_per_disk_gb_second
      : p.usd_per_cpu_second;
  const cpuCost = seconds * perSecond;
  const storeCost = ((u.bytes_stored ?? 0) / 1e9) * p.usd_per_gb_month_r2;
  const deliverCost = ((u.bytes_delivered ?? 0) / 1e9) * p.usd_per_gb_delivered;
  const streamCost =
    (u.stream_minutes_stored ?? 0) * p.usd_per_stream_min_stored +
    (u.stream_minutes_delivered ?? 0) * p.usd_per_stream_min_delivered;

  const stated = Number.isFinite(u.usd) ? Math.max(0, u.usd as number) : 0;
  return aiCost + cpuCost + storeCost + deliverCost + streamCost + stated;
}

/**
 * Writes the row. Call once, on completion, from the consumer that did the
 * work — not from the route that queued it, or the numbers will count work
 * that never happened.
 */
export async function meter(db: D1Database, u: UsageInput): Promise<number> {
  const cost = computeCost(u, PRICES);
  await db
    .prepare(
      `INSERT INTO usage_events
         (id, user_id, job_id, job_type, source_minutes, cpu_ms, gpu_ms,
          tokens_in, tokens_out, bytes_stored, bytes_delivered,
          stream_minutes_stored, stream_minutes_delivered,
          unit_prices, cost_usd, outcome, created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    )
    .bind(
      ulid(),
      u.user_id,
      u.job_id ?? null,
      u.job_type,
      u.source_minutes ?? 0,
      u.cpu_ms ?? 0,
      u.gpu_ms ?? 0,
      u.tokens_in ?? 0,
      u.tokens_out ?? 0,
      u.bytes_stored ?? 0,
      u.bytes_delivered ?? 0,
      u.stream_minutes_stored ?? 0,
      u.stream_minutes_delivered ?? 0,
      JSON.stringify(PRICES),
      cost,
      u.outcome ?? null,
      Date.now(),
    )
    .run();
  return cost;
}

export interface MonthRollup {
  total: number;
  lines: { job_type: string; cost: number; count: number }[];
  source_minutes: number;
  /**
   * What this month's spend bought nothing, in dollars and in attempts.
   *
   * Decision 38 absorbs failed attempts rather than charging for them, which
   * means the business pays for all of them and nothing anywhere said how
   * much. `outcome` had been written by five call sites and read by none —
   * the column existed, the panel grouped by job_type alone, and the one
   * question a cost panel is for could not be answered.
   *
   * Counted separately rather than deducted: `total` is still every dollar
   * spent, because that is what the bill will say.
   */
  wasted: { cost: number; count: number };
  /**
   * What the account's own key paid this month, in model calls
   * (src/call-ledger.ts). Not in `total` and not in any line: none of it
   * was ours.
   */
  onTheirKey: { cost: number; count: number };
}

/** The cost panel's only source (05-INFRA §Metering, phase 8). */
export async function monthUsage(db: D1Database, userId: string, since: number): Promise<MonthRollup> {
  /*
   * GROUPED BY OUTCOME AS WELL AS BY TYPE, which is the only change needed
   * to make `outcome` a column somebody reads. The per-type lines are summed
   * back out of these rows, so the panel's existing breakdown and its
   * headline total are the same figures they were.
   */
  const { results } = await db
    .prepare(
      `SELECT job_type, outcome, SUM(cost_usd) AS cost, COUNT(*) AS count, SUM(source_minutes) AS mins
         FROM usage_events WHERE user_id = ? AND created_at >= ?
        GROUP BY job_type, outcome ORDER BY cost DESC`,
    )
    .bind(userId, since)
    .all<{ job_type: string; outcome: string | null; cost: number; count: number; mins: number }>();

  /*
   * AND EVERY MODEL CALL, BY WHAT ASKED (src/call-ledger.ts). A job's own
   * row no longer prices its text tokens, so a call's cost joins the line of
   * the job that asked for it ("judge", "draw") or stands as its own. Calls
   * the account's own key paid are counted apart and in no line.
   */
  const { results: calls } = await db
    .prepare(
      `SELECT work, paid_by, SUM(cost_usd) AS cost, COUNT(*) AS count
         FROM model_calls WHERE user_id = ? AND at >= ?
        GROUP BY work, paid_by`,
    )
    .bind(userId, since)
    .all<{ work: string; paid_by: string; cost: number; count: number }>();
  const ours = (calls ?? []).filter((r) => r.paid_by !== "user");
  const theirs = (calls ?? []).filter((r) => r.paid_by === "user");

  const rows = results ?? [];
  const byType = new Map<string, { job_type: string; cost: number; count: number }>();
  for (const r of [...rows, ...ours.map((c) => ({ job_type: c.work, cost: c.cost, count: c.count }))]) {
    const at = byType.get(r.job_type);
    if (at) {
      at.cost += r.cost ?? 0;
      at.count += r.count ?? 0;
    } else {
      byType.set(r.job_type, { job_type: r.job_type, cost: r.cost ?? 0, count: r.count ?? 0 });
    }
  }
  const lines = [...byType.values()].sort((a, b) => b.cost - a.cost);

  /* Only "failed". An "empty" pass ran and honestly found nothing, which is
     an answer and not a waste; a null outcome is a job type that has never
     had anything to report. */
  const failed = rows.filter((r) => r.outcome === "failed");
  return {
    total: lines.reduce((a, l) => a + l.cost, 0),
    lines,
    source_minutes: rows.reduce((a, r) => a + (r.mins ?? 0), 0),
    wasted: {
      cost: failed.reduce((a, r) => a + (r.cost ?? 0), 0),
      count: failed.reduce((a, r) => a + (r.count ?? 0), 0),
    },
    onTheirKey: {
      cost: theirs.reduce((a, r) => a + (r.cost ?? 0), 0),
      count: theirs.reduce((a, r) => a + (r.count ?? 0), 0),
    },
  };
}
