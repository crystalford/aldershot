/**
 * HOW EACH MOMENT SOUNDS, KEPT ONCE.
 *
 * A video's sound is kept as a series (src/sound.ts): a byte a second of
 * loudness, a byte a tenth of pitch. What a moment sounds like is read off
 * that — but reading it means fetching the series from storage, and a cut's
 * page builds its footage set on every load. So the three numbers for a
 * moment are worked out the first time something asks and kept in
 * `moment_sound`, against the span they were worked out for. A moment whose
 * span has changed since is worked out again.
 *
 * EVERY PLACE THAT BUILDS A FOOTAGE SET READS THIS (src/footage-set.ts), not
 * only a cut that is ordered by it: "one footage set, one engine", and an
 * order rule switched on in one request has to find the same moments the
 * next page computes with.
 *
 * A video whose sound has not been measured gives its moments nothing, and
 * nothing is kept for them: it may be measured tomorrow. The engine runs
 * such a moment after the measured ones and says so (src/intensity.ts).
 *
 * The speech rate is the words of the moment's quote over its length. The
 * quote is the moment's words as the judge kept them, which is what the
 * research means by a moment's words; it is not re-read from word timings.
 */

import { countOf, quiet, type Say } from "./job-steps.ts";
import type { Env } from "./env.ts";
import type { MomentSound } from "./intensity.ts";
import { getSound, measureSound, speechRate, spanSound } from "./sound.ts";
import { matchLibrary } from "./same-sound-store.ts";
import { meter } from "./usage.ts";

export interface Sounded {
  id: string;
  source_id: string;
  start_ms: number;
  end_ms: number;
  quote: string;
}

interface Row {
  moment_id: string;
  start_ms: number;
  end_ms: number;
  loud: number | null;
  pitch: number | null;
  rate: number | null;
}

export const wordsIn = (quote: string): number => (quote.trim() ? quote.trim().split(/\s+/).length : 0);

/** D1 takes about a hundred bound values a statement; a pool's videos are few, and this keeps it so whatever the pool. */
const CHUNK = 80;
const chunks = <T>(v: T[]): T[][] => Array.from({ length: Math.ceil(v.length / CHUNK) }, (_, i) => v.slice(i * CHUNK, (i + 1) * CHUNK));

/**
 * The sound of every moment in the pool that can have one, by moment id.
 * Reads what is kept; works out and keeps what isn't, for videos whose
 * sound is measured.
 */
export async function momentSounds(env: Pick<Env, "DB" | "MEDIA">, pool: Sounded[], now = Date.now()): Promise<Map<string, MomentSound>> {
  const out = new Map<string, MomentSound>();
  if (!pool.length) return out;
  const sources = [...new Set(pool.map((m) => m.source_id))];
  const kept = new Map<string, Row>();
  for (const ids of chunks(sources)) {
    const { results } = await env.DB.prepare(`SELECT moment_id, start_ms, end_ms, loud, pitch, rate FROM moment_sound WHERE source_id IN (${ids.map(() => "?").join(",")})`)
      .bind(...ids)
      .all<Row>();
    for (const r of results ?? []) kept.set(r.moment_id, r);
  }
  const missing: Sounded[] = [];
  for (const m of pool) {
    const r = kept.get(m.id);
    if (r && r.start_ms === m.start_ms && r.end_ms === m.end_ms) out.set(m.id, { loud: r.loud, pitch: r.pitch, rate: r.rate });
    else missing.push(m);
  }
  if (!missing.length) return out;

  /* Only videos whose sound is measured can be read; the rest are left for when they are. */
  const need = [...new Set(missing.map((m) => m.source_id))];
  const keyOf = new Map<string, string>();
  for (const ids of chunks(need)) {
    const { results } = await env.DB.prepare(`SELECT id, sound_r2_key FROM sources WHERE sound_r2_key IS NOT NULL AND id IN (${ids.map(() => "?").join(",")})`)
      .bind(...ids)
      .all<{ id: string; sound_r2_key: string }>();
    for (const r of results ?? []) keyOf.set(r.id, r.sound_r2_key);
  }
  const put = env.DB.prepare("INSERT OR REPLACE INTO moment_sound (moment_id, source_id, start_ms, end_ms, loud, pitch, rate, created_at) VALUES (?,?,?,?,?,?,?,?)");
  const writes: D1PreparedStatement[] = [];
  for (const [source, key] of keyOf) {
    const sound = await getSound(env, key);
    /* A key with nothing readable behind it: not kept, so it is tried again. */
    if (!sound) continue;
    for (const m of missing) {
      if (m.source_id !== source) continue;
      const s = spanSound(sound, m.start_ms, m.end_ms);
      const v: MomentSound = { loud: s.loudDb, pitch: s.pitchSt, rate: speechRate(wordsIn(m.quote), m.start_ms, m.end_ms) };
      out.set(m.id, v);
      writes.push(put.bind(m.id, m.source_id, m.start_ms, m.end_ms, v.loud, v.pitch, v.rate, now));
    }
  }
  for (const batch of chunks(writes)) await env.DB.batch(batch);
  return out;
}

// ── footage read before sound was measured ───────────────────────────────

/**
 * FOOTAGE READ BEFORE 4 DEC HAS NO SOUND MEASURED, and until this nothing
 * asked for it (12-DEFERRED.md said whatever first needed a library's sound
 * would have to). Ordering a cut calmest first is the first thing that
 * does. So when a cut is told to run that way, the videos it draws on that
 * have an editing copy and no sound are measured from that copy, as a job
 * on the queue: a measuring is minutes on a machine, far past what a
 * request may wait for.
 *
 * Asked for by a person's own instruction, never from the clock (src/sound.ts
 * has why). A few at a time, so one sentence can't start an afternoon of
 * machine time; saying it again measures the next few.
 */
export const MEASURE_MOST = 8;

/** The videos among these that can be measured and haven't been: theirs, with an editing copy, no sound kept. */
export async function unmeasured(db: D1Database, userId: string, sourceIds: string[]): Promise<string[]> {
  const out: string[] = [];
  for (const ids of chunks([...new Set(sourceIds)])) {
    const { results } = await db
      .prepare(`SELECT id FROM sources WHERE user_id = ? AND sound_r2_key IS NULL AND proxy_r2_key IS NOT NULL AND id IN (${ids.map(() => "?").join(",")}) ORDER BY id`)
      .bind(userId, ...ids)
      .all<{ id: string }>();
    for (const r of results ?? []) out.push(r.id);
  }
  return out.slice(0, MEASURE_MOST);
}

/**
 * Measure them, one after another. Each is read again first: a video
 * measured since the job was sent is left alone, and one that isn't this
 * person's is not touched. A video measured here is compared with the
 * library for shared sound, as one measured at read time is (src/proxy.ts).
 */
export async function measureVideos(
  env: Env,
  userId: string,
  sourceIds: string[],
  measure: typeof measureSound = measureSound,
  after: (env: Env, sourceId: string) => Promise<unknown> = matchLibrary,
  say: Say = quiet,
): Promise<{ measured: number; failed: number }> {
  let measured = 0, failed = 0;
  const todo = sourceIds.slice(0, MEASURE_MOST);
  for (const [k, id] of todo.entries()) {
    await say(`Measuring the sound: ${countOf(k, todo.length)} videos done.`, k, todo.length);
    const row = await env.DB.prepare("SELECT id, r2_key, proxy_r2_key, sound_r2_key FROM sources WHERE id = ? AND user_id = ?").bind(id, userId).first<{ id: string; r2_key: string; proxy_r2_key: string | null; sound_r2_key: string | null }>();
    if (!row || row.sound_r2_key || !row.proxy_r2_key) continue;
    const out = await measure(env, row);
    await meter(env.DB, { user_id: userId, job_type: "proxy", cpu_ms: out.cpuMs, outcome: out.ok ? "found" : "failed" }).catch(() => undefined);
    if (!out.ok) {
      failed++;
      continue;
    }
    measured++;
    await after(env, id).catch((e) => console.log(`[sound] same sound ${id}: ${e instanceof Error ? e.message : String(e)}`));
  }
  return { measured, failed };
}
