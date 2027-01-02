/**
 * A D1 and R2 stand-in over real SQLite, so the destructive code can be tested
 * as it actually is.
 *
 * src/library-ops.ts holds every path that removes a row or an R2 object —
 * delete, restore, purge, closeAccount — and had no tests at all. Lifting its
 * SQL into a test the way test/reap-edits.test.ts does would work, but these
 * are functions rather than single statements: the ORDER of the writes, the
 * refusal conditions and the cascade all matter, and only running the real
 * function tests those.
 *
 * So this implements just enough of D1 (prepare/bind/run/first/all/batch, and
 * meta.changes) and R2 (head/put/delete) to run them. Deliberately thin — the
 * point is to exercise our code, not to reimplement Cloudflare.
 */

import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { join } from "node:path";

/** The most bound parameters D1 takes in one statement. */
export const D1_MAX_BINDS = 100;
/** The longest LIKE pattern D1 takes, in bytes. */
export const D1_MAX_LIKE = 50;

type Row = Record<string, unknown>;

/** D1 joins at most five selects in one statement, and SQLite here five hundred. The Projects page passed every test and was a 500 on the first real server it met (25 Dec 2026), and a film's weekly copy had never been made twice. */
const D1_MAX_JOINED = 5;
function joins(sql: string): void {
  /* Counted a bracket at a time, as the limit is: a select inside another is its own. */
  const at = [1];
  for (const [t] of sql.replace(/--.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "").replace(/'(?:[^']|'')*'/g, "''").matchAll(/[()]|\b(?:UNION|INTERSECT|EXCEPT)\b/gi)) {
    if (t === "(") at.push(1);
    else if (t === ")") at.pop();
    else if (++at[at.length - 1] > D1_MAX_JOINED) throw new Error(`D1_ERROR: too many terms in compound SELECT: SQLITE_ERROR (${sql.replace(/\s+/g, " ").slice(0, 80)}…)`);
  }
}

class Stmt {
  /* Written out longhand rather than as parameter properties: the test runner
     uses --experimental-strip-types, which cannot compile those. */
  db: DatabaseSync;
  sql: string;
  args: unknown[];

  constructor(db: DatabaseSync, sql: string, args: unknown[] = []) {
    this.db = db;
    this.sql = sql;
    this.args = args;
  }

  bind(...args: unknown[]): Stmt {
    /*
     * D1 takes at most 100 bound parameters in one statement, and SQLite here
     * takes thousands. Without this, a query that binds one value a moment
     * passes every test and fails on the live database the day a library is
     * big enough: src/context.ts shipped binding three a moment.
     */
    /* And a LIKE pattern may be 50 bytes: SQLite here takes fifty thousand. */
    if (/\bLIKE\s+\?/i.test(this.sql)) {
      const long = args.find((a) => typeof a === "string" && a.startsWith("%") && a.endsWith("%") && new TextEncoder().encode(a).length > D1_MAX_LIKE);
      if (long !== undefined) throw new Error("D1_ERROR: LIKE or GLOB pattern too complex: SQLITE_ERROR");
    }
    joins(this.sql);
    if (args.length > D1_MAX_BINDS) throw new Error(`D1_ERROR: too many SQL variables: ${args.length} bound, and D1 takes ${D1_MAX_BINDS} (${this.sql.replace(/\s+/g, " ").slice(0, 80)}…)`);
    return new Stmt(this.db, this.sql, args);
  }

  async first<T = Row>(column?: string): Promise<T | null> {
    joins(this.sql);
    const r = this.db.prepare(this.sql).get(...(this.args as never[])) as Row | undefined;
    return ((column && r ? r[column] : r) as T) ?? null;
  }

  async all<T = Row>(): Promise<{ results: T[] }> {
    joins(this.sql);
    return { results: this.db.prepare(this.sql).all(...(this.args as never[])) as T[] };
  }

  async run(): Promise<{ meta: { changes: number } }> {
    const out = this.db.prepare(this.sql).run(...(this.args as never[]));
    return { meta: { changes: Number(out.changes ?? 0) } };
  }
}

export function fakeD1(db: DatabaseSync) {
  return {
    prepare: (sql: string) => new Stmt(db, sql),
    /*
     * D1 runs a batch in order, as ONE transaction: if a statement fails the
     * whole batch rolls back. It ran them one by one here, which made a batch
     * that half-failed look like one that half-worked — and a deferred
     * foreign key (src/projects.ts, putBeats) means nothing outside one.
     */
    batch: async (statements: Stmt[]) => {
      const out: unknown[] = [];
      db.exec("BEGIN");
      try {
        /* A select in a batch answers with its rows, as D1's does. */
        for (const st of statements) out.push(/^\s*select\b/i.test(st.sql) ? { success: true, meta: { changes: 0, served_by_region: "TEST" }, ...(await st.all()) } : await st.run());
        db.exec("COMMIT");
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
      return out;
    },
  };
}

/** R2, as a Map. head/put/delete is the whole surface library-ops touches. */
export function fakeR2(seed: Record<string, number> = {}) {
  const objects = new Map<string, number>(Object.entries(seed));
  return {
    objects,
    async head(key: string) {
      return objects.has(key) ? { size: objects.get(key) as number } : null;
    },
    async put(key: string, body: { byteLength?: number }) {
      objects.set(key, body?.byteLength ?? 0);
    },
    async delete(key: string | string[]) {
      for (const k of [key].flat()) objects.delete(k);
    },
    /* A page at a time, as R2 lists: a caller that reads only the first page leaves the rest behind. */
    async list(o: { prefix: string; cursor?: string; limit?: number }) {
      const all = [...objects.keys()].filter((k) => k.startsWith(o.prefix)).sort(), from = o.cursor ? all.indexOf(o.cursor) + 1 : 0, page = all.slice(from, from + Math.min(o.limit ?? 1000, 2));
      const truncated = from + page.length < all.length;
      return { objects: page.map((key) => ({ key, size: objects.get(key) as number })), truncated, ...(truncated ? { cursor: page.at(-1) } : {}) };
    },
  };
}

/**
 * THE WHOLE REAL SCHEMA (migrations/schema.sql), with its references enforced
 * as D1 enforces them. What deletes for good is tested on this and never on
 * the hand-written tables below, which declare no references: on those,
 * "delete for good" passed while the real database refused it (src/erase.ts).
 */
export function realSchema(db: DatabaseSync): void {
  const sql = readFileSync(join(import.meta.dirname, "../../migrations/schema.sql"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*--.*$/gm, "");
  for (const q of sql.split(";")) if (q.trim()) try { db.exec(q); } catch (e) { if (!/duplicate column/.test(String(e))) throw e; }
  db.exec("PRAGMA foreign_keys = ON");
}

/** The tables library-ops touches, in the shape src/schema.ts creates them. */
/*
 * KEPT HONEST BY test/fake-schema.test.ts.
 *
 * These statements are written by hand while migrations/schema.sql is
 * generated from the code that runs, so they drift — and the drift is
 * invisible until a query reaches a column the fixture never heard of and
 * fails with an error about SQL inside whatever was really being tested.
 * `v2_projects.scope` was real for weeks before anything noticed. That test
 * fails if a table declared here is missing a column the real one has, and
 * it is how the eight above were found.
 */
export function schema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE v2_users (id TEXT PRIMARY KEY, email TEXT, name TEXT, plan TEXT,
      is_owner INTEGER DEFAULT 0, spend_cap_usd REAL, gen_limit_usd REAL, created_at INTEGER, stripe_customer_id TEXT,
      /* Stripe does not guarantee event order; see applyEvent. */
      billing_event_at INTEGER,
      outside_pref TEXT, ask_mode TEXT, chat_scouts INTEGER);
    CREATE TABLE connections (id TEXT PRIMARY KEY, user_id TEXT, provider TEXT,
      endpoint TEXT, bucket TEXT, region TEXT, access_key_id TEXT, secret_sealed TEXT,
      foreign_db TEXT, last_import_at INTEGER, created_at INTEGER);
    CREATE TABLE sources (id TEXT PRIMARY KEY, user_id TEXT, title TEXT, filename TEXT,
      origin TEXT, r2_key TEXT, proxy_r2_key TEXT, sound_r2_key TEXT, stream_uid TEXT,
      duration_s INTEGER, width INTEGER, height INTEGER,
      transcript_state TEXT, poster_r2_key TEXT, cut_title TEXT, brief TEXT, door TEXT, recorded TEXT, screen TEXT, me_id TEXT, me_late INTEGER, bytes INTEGER,
      timing_source TEXT, aligned_at INTEGER,
      connection_id TEXT, foreign_id TEXT, recorded_at INTEGER, starts_at_s REAL, fetched_from TEXT,
      created_at INTEGER, deleted_at INTEGER);
    CREATE TABLE segments (id TEXT PRIMARY KEY, source_id TEXT, idx INTEGER,
      start_ms INTEGER, end_ms INTEGER, speaker TEXT, text TEXT, words TEXT);
    CREATE TABLE v2_projects (id TEXT PRIMARY KEY, user_id TEXT, title TEXT, kind TEXT,
      source_id TEXT, brief TEXT, has_acts INTEGER DEFAULT 0, runtime_s INTEGER,
      pct INTEGER DEFAULT 0, next_action TEXT, poster_r2_key TEXT, cuts TEXT, block_order TEXT, only_source_id TEXT,
      scope TEXT,
      archived_at INTEGER, created_at INTEGER, updated_at INTEGER, deleted_at INTEGER);
    CREATE TABLE v2_clips (id TEXT PRIMARY KEY, user_id TEXT, source_id TEXT,
      start_ms INTEGER, end_ms INTEGER, start_word INTEGER, end_word INTEGER,
      quote TEXT, why TEXT, score INTEGER, heat INTEGER,
      frame_r2_key TEXT, kept INTEGER DEFAULT 0, origin TEXT, used_count INTEGER DEFAULT 0,
      embedded_at INTEGER, created_at INTEGER, deleted_at INTEGER);
    CREATE TABLE v2_threads (id TEXT PRIMARY KEY, user_id TEXT, name TEXT, summary TEXT,
      clip_count INTEGER, created_at INTEGER);
    CREATE TABLE v2_clip_threads (clip_id TEXT, thread_id TEXT, confidence REAL);
    CREATE TABLE beats (id TEXT PRIMARY KEY, project_id TEXT, idx INTEGER, kind TEXT,
      act TEXT, clip_id TEXT, text TEXT, struck TEXT, dur_ms INTEGER,
      media_r2_key TEXT, recorded_at INTEGER,
      take_verdict TEXT, take_reason TEXT, take_words TEXT, over_claim INTEGER);
    CREATE TABLE renders (id TEXT PRIMARY KEY, project_id TEXT, user_id TEXT, kind TEXT,
      format TEXT, aspect TEXT, caption_style TEXT, clip_id TEXT, r2_key TEXT,
      stream_uid TEXT, duration_s INTEGER, promised_s INTEGER, bytes INTEGER, state TEXT, error TEXT,
      enhance INTEGER, lufs REAL, true_peak REAL, made INTEGER, shots INTEGER, recorded INTEGER, lines INTEGER, created_at INTEGER, tz TEXT, reframe TEXT, section TEXT, span TEXT, of_film TEXT, tell INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE passes (id TEXT PRIMARY KEY, project_id TEXT, source_id TEXT, n INTEGER,
      instruction TEXT, result TEXT, undo TEXT, undone_at INTEGER, first_change TEXT,
      model TEXT, tokens_in INTEGER, tokens_out INTEGER, created_at INTEGER);
    CREATE TABLE jobs (id TEXT PRIMARY KEY, user_id TEXT, type TEXT, ref_id TEXT,
      state TEXT, pct INTEGER, stage_label TEXT, queued_overnight INTEGER,
      error TEXT, started_at INTEGER, finished_at INTEGER, created_at INTEGER, beat_at INTEGER);
    CREATE TABLE usage_events (id TEXT PRIMARY KEY, user_id TEXT, job_id TEXT,
      job_type TEXT, source_minutes REAL, cpu_ms INTEGER, gpu_ms INTEGER,
      tokens_in INTEGER, tokens_out INTEGER, bytes_stored INTEGER, bytes_delivered INTEGER,
      stream_minutes_stored REAL, stream_minutes_delivered REAL, unit_prices TEXT,
      cost_usd REAL, outcome TEXT, created_at INTEGER);
    CREATE TABLE model_calls (id TEXT PRIMARY KEY, user_id TEXT, job_id TEXT,
      work TEXT NOT NULL, model TEXT NOT NULL, provider TEXT NOT NULL, paid_by TEXT NOT NULL,
      tokens_in INTEGER DEFAULT 0, tokens_out INTEGER DEFAULT 0,
      cache_read INTEGER DEFAULT 0, cache_write INTEGER DEFAULT 0, neurons REAL,
      unit_prices TEXT NOT NULL, cost_usd REAL NOT NULL, at INTEGER NOT NULL);
    CREATE TABLE film_link_checks (id TEXT PRIMARY KEY, project_id TEXT NOT NULL, url TEXT NOT NULL, state TEXT NOT NULL, result TEXT NOT NULL, created_at INTEGER NOT NULL);
    CREATE TABLE film_watched (id TEXT PRIMARY KEY, project_id TEXT NOT NULL, section TEXT NOT NULL, created_at INTEGER NOT NULL);
    CREATE TABLE cut_confirms (project_id TEXT NOT NULL, moment_id TEXT NOT NULL, start_ms INTEGER NOT NULL, end_ms INTEGER NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY (project_id, moment_id));
    CREATE TABLE moment_sound (moment_id TEXT PRIMARY KEY, source_id TEXT NOT NULL, start_ms INTEGER NOT NULL, end_ms INTEGER NOT NULL, loud REAL, pitch REAL, rate REAL, created_at INTEGER NOT NULL);
    CREATE TABLE film_doubts (id TEXT PRIMARY KEY, project_id TEXT NOT NULL, text TEXT NOT NULL, stands TEXT NOT NULL, claims TEXT NOT NULL DEFAULT '[]', on_ INTEGER NOT NULL DEFAULT 1, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
    CREATE TABLE film_fits_seen (project_id TEXT PRIMARY KEY, at INTEGER NOT NULL);
    CREATE TABLE film_reads (id TEXT PRIMARY KEY, project_id TEXT NOT NULL, section TEXT NOT NULL, i INTEGER NOT NULL, said TEXT NOT NULL, read INTEGER NOT NULL DEFAULT 1, created_at INTEGER NOT NULL);
    CREATE TABLE film_claim_no (project_id TEXT NOT NULL, shot TEXT NOT NULL, said TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (project_id, shot, said));
    CREATE TABLE film_claim_reads (project_id TEXT NOT NULL, shot TEXT NOT NULL, said TEXT NOT NULL, kind TEXT NOT NULL, model TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (project_id, shot, said));
    CREATE TABLE film_scripts (id TEXT PRIMARY KEY, project_id TEXT NOT NULL, script TEXT NOT NULL, was_plan TEXT NOT NULL, went_off TEXT NOT NULL, came_on TEXT NOT NULL, moves TEXT, aside TEXT NOT NULL, because TEXT, created_at INTEGER NOT NULL);
    CREATE TABLE film_faces (id TEXT PRIMARY KEY, project_id TEXT NOT NULL, section TEXT NOT NULL, block INTEGER NOT NULL, created_at INTEGER NOT NULL);
    CREATE TABLE film_keep (project_id TEXT PRIMARY KEY, keep INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL);
    CREATE TABLE recipes (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, name TEXT NOT NULL, rules TEXT NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER);
    CREATE TABLE webhooks (user_id TEXT PRIMARY KEY, url TEXT NOT NULL, secret TEXT NOT NULL, on_ INTEGER NOT NULL DEFAULT 1, changed_at INTEGER NOT NULL, last_at INTEGER, last_ok INTEGER, last_says TEXT);
    CREATE TABLE revisions (id TEXT PRIMARY KEY, project_id TEXT NOT NULL, plan_id TEXT NOT NULL, claim TEXT NOT NULL, why TEXT NOT NULL, keeps TEXT NOT NULL, created_at INTEGER NOT NULL, accepted_at INTEGER, new_plan_id TEXT, run_id TEXT);
    CREATE TABLE same_sound (a_source TEXT NOT NULL, b_source TEXT NOT NULL, a_ms INTEGER NOT NULL, b_ms INTEGER NOT NULL, dur_ms INTEGER NOT NULL, user_id TEXT NOT NULL, found_at INTEGER NOT NULL, PRIMARY KEY (a_source, b_source, a_ms));
    CREATE TABLE arrival_mail (user_id TEXT PRIMARY KEY, on_ INTEGER NOT NULL DEFAULT 0, changed_at INTEGER NOT NULL, sent_at INTEGER);
    CREATE TABLE film_names (project_id TEXT NOT NULL, name TEXT NOT NULL, ways TEXT NOT NULL, created_at INTEGER NOT NULL, off_at INTEGER, PRIMARY KEY (project_id, name));
    CREATE TABLE film_name_hits (id TEXT PRIMARY KEY, project_id TEXT NOT NULL, name TEXT NOT NULL, r2_key TEXT NOT NULL, kind TEXT NOT NULL, from_s REAL NOT NULL, till_s REAL NOT NULL, unsure INTEGER NOT NULL DEFAULT 0, places TEXT, tall REAL, text TEXT, answer TEXT, created_at INTEGER NOT NULL);
    CREATE TABLE film_name_looks (project_id TEXT NOT NULL, name TEXT NOT NULL, r2_key TEXT NOT NULL, from_s REAL NOT NULL, till_s REAL NOT NULL, heard INTEGER NOT NULL, error TEXT, at INTEGER NOT NULL);
    CREATE TABLE said_subjects (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, project_id TEXT NOT NULL, subject TEXT NOT NULL, ways TEXT, rows TEXT, pairs TEXT, videos INTEGER NOT NULL DEFAULT 0, why TEXT, usd REAL, asked_at INTEGER NOT NULL, done_at INTEGER);
    CREATE TABLE film_own_channels (project_id TEXT NOT NULL, page TEXT NOT NULL, name TEXT, uc TEXT, created_at INTEGER NOT NULL, PRIMARY KEY (project_id, page));
    CREATE TABLE film_originals (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, project_id TEXT NOT NULL, video TEXT NOT NULL, from_s REAL NOT NULL, till_s REAL NOT NULL, state TEXT NOT NULL, why TEXT, said TEXT, places TEXT, tried TEXT, waits TEXT NOT NULL DEFAULT '[]', low INTEGER NOT NULL DEFAULT 0, asked_at INTEGER NOT NULL, done_at INTEGER, used_at INTEGER);
    CREATE TABLE video_about (user_id TEXT NOT NULL, video TEXT NOT NULL, title TEXT, channel TEXT, page TEXT, up TEXT, secs INTEGER, at INTEGER NOT NULL, PRIMARY KEY (user_id, video));
    CREATE TABLE film_scenes (id TEXT PRIMARY KEY, project_id TEXT NOT NULL, section TEXT NOT NULL, scene TEXT NOT NULL, pictures TEXT NOT NULL, about TEXT, made_by TEXT, off_at INTEGER, created_at INTEGER NOT NULL);
    CREATE TABLE film_fit_no (project_id TEXT NOT NULL, shot TEXT NOT NULL, clip_id TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (project_id, shot, clip_id));
    CREATE TABLE film_fits_meant (project_id TEXT NOT NULL, shot TEXT NOT NULL, said TEXT NOT NULL, clip_id TEXT, at INTEGER NOT NULL, more TEXT, PRIMARY KEY (project_id, shot));
    CREATE TABLE film_layers (id TEXT PRIMARY KEY, project_id TEXT NOT NULL, name TEXT NOT NULL, r2_key TEXT NOT NULL, mime TEXT NOT NULL, dur_ms INTEGER, off INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL);
    CREATE TABLE film_music (id TEXT PRIMARY KEY, project_id TEXT NOT NULL, r2_key TEXT NOT NULL, mime TEXT NOT NULL, name TEXT, dur_ms INTEGER, off INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL,
      bpm REAL, beat_s REAL, tempo_none INTEGER NOT NULL DEFAULT 0, tempo_why TEXT, tempo_at INTEGER);
    CREATE TABLE trash (id TEXT PRIMARY KEY, user_id TEXT, entity TEXT, entity_id TEXT,
      label TEXT, payload TEXT, deleted_at INTEGER);
    CREATE TABLE uploads (source_id TEXT PRIMARY KEY, user_id TEXT, upload_id TEXT,
      part_size INTEGER, total_bytes INTEGER, filename TEXT, mode TEXT, created_at INTEGER);
    CREATE TABLE upload_parts (source_id TEXT, part_number INTEGER, etag TEXT,
      bytes INTEGER, created_at INTEGER, PRIMARY KEY (source_id, part_number));
    CREATE TABLE auth_tokens (token_hash TEXT PRIMARY KEY, email TEXT,
      expires_at INTEGER, created_at INTEGER);

    /*
     * THE PUBLISHED RECEIPT AND EVERYTHING IT READS.
     *
     * publishedReceipt is the one function whose whole job is to build what
     * strangers and machines see, and it joins across seven tables to do it.
     * Testing it against canned rows would test nothing: the join IS the
     * behaviour, and what must not appear on a public page is decided by which
     * columns these queries select.
     */
    CREATE TABLE receipt_pages (project_id TEXT PRIMARY KEY, user_id TEXT NOT NULL,
      token TEXT NOT NULL, published_at INTEGER NOT NULL, revoked_at INTEGER);
    CREATE TABLE plans (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, topic TEXT NOT NULL,
      claim TEXT, state TEXT NOT NULL DEFAULT 'beats', project_id TEXT,
      created_at INTEGER NOT NULL);
    CREATE TABLE film_plans (project_id TEXT PRIMARY KEY, plan TEXT NOT NULL,
      sample INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL);
    CREATE TABLE film_clips (id TEXT PRIMARY KEY, project_id TEXT NOT NULL, section TEXT NOT NULL, block INTEGER NOT NULL,
      r2_key TEXT NOT NULL, mime TEXT NOT NULL, dur_ms INTEGER, off INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL,
      source_id TEXT, start_ms INTEGER NOT NULL DEFAULT 0, note TEXT, own_sound INTEGER NOT NULL DEFAULT 0, credit TEXT, from_url TEXT, licence TEXT, reel_id TEXT, cut INTEGER, crop TEXT, look TEXT, quiet TEXT, word_cut TEXT, face TEXT, light TEXT);
    CREATE TABLE page_words (project_id TEXT NOT NULL, r2_key TEXT NOT NULL, say TEXT NOT NULL, hand INTEGER NOT NULL DEFAULT 0, w INTEGER, h INTEGER, lines TEXT, created_at INTEGER NOT NULL, PRIMARY KEY (project_id, r2_key, say));
    CREATE TABLE photo_frames (project_id TEXT NOT NULL, r2_key TEXT NOT NULL, copy_key TEXT, box TEXT, hand INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL, PRIMARY KEY (project_id, r2_key));
    CREATE TABLE film_reels (
      id TEXT PRIMARY KEY, user_id TEXT NOT NULL, project_id TEXT NOT NULL, item_id TEXT NOT NULL, title TEXT NOT NULL,
      credit TEXT NOT NULL, from_url TEXT NOT NULL, licence TEXT NOT NULL, r2_key TEXT, stills_key TEXT, bytes INTEGER NOT NULL DEFAULT 0,
      seconds REAL, cut INTEGER, shots TEXT, box TEXT, sees TEXT, why TEXT, asked_at INTEGER NOT NULL, created_at INTEGER NOT NULL);
    CREATE TABLE agent_keys (user_id TEXT PRIMARY KEY, token_hash TEXT NOT NULL, tail TEXT NOT NULL, made_at INTEGER NOT NULL, seen_at INTEGER);
    CREATE TABLE home_fetchers (user_id TEXT PRIMARY KEY, token_hash TEXT NOT NULL, tail TEXT NOT NULL, made_at INTEGER NOT NULL, seen_at INTEGER, version TEXT, pause_until INTEGER, asked TEXT, told TEXT, one_seen_at INTEGER, one_alone INTEGER NOT NULL DEFAULT 0, doing TEXT, doing_at INTEGER, speed TEXT, paused INTEGER NOT NULL DEFAULT 0, trouble TEXT);
    CREATE TABLE plan_loops (plan_id TEXT PRIMARY KEY, round INTEGER NOT NULL DEFAULT 0, quiet INTEGER NOT NULL DEFAULT 0, stopped INTEGER NOT NULL DEFAULT 0, left_json TEXT, challenger TEXT, updated_at INTEGER NOT NULL);
    CREATE TABLE plan_angles (id TEXT PRIMARY KEY, plan_id TEXT NOT NULL, idx INTEGER NOT NULL, lead INTEGER NOT NULL DEFAULT 0, live INTEGER NOT NULL DEFAULT 1, claim TEXT NOT NULL, take TEXT, beats_json TEXT NOT NULL, backed INTEGER NOT NULL, missing INTEGER NOT NULL, band TEXT NOT NULL, why TEXT, created_at INTEGER NOT NULL);
    CREATE TABLE scout_watch (project_id TEXT PRIMARY KEY, user_id TEXT NOT NULL, on_ INTEGER NOT NULL DEFAULT 1, since INTEGER NOT NULL, last_at INTEGER, last_run_id TEXT);
    CREATE TABLE IF NOT EXISTS rules (id TEXT PRIMARY KEY, project_id TEXT NOT NULL, key TEXT NOT NULL, idx INTEGER NOT NULL, kind TEXT NOT NULL, on_ INTEGER NOT NULL, text TEXT, tag TEXT, clip_ids TEXT, ord TEXT, secs REAL, params TEXT, hand INTEGER NOT NULL DEFAULT 0, wins INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL, UNIQUE(project_id, idx), UNIQUE(project_id, key));
    CREATE TABLE home_looks (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      hunt_id TEXT NOT NULL,
      kind TEXT NOT NULL,
      ask TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'queued',
      answer TEXT,
      error TEXT,
      tries INTEGER NOT NULL DEFAULT 0,
      not_before INTEGER,
      created_at INTEGER NOT NULL,
      taken_by TEXT,
      claimed_at INTEGER,
      done_at INTEGER
  );
    CREATE TABLE film_hunts (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      project_id TEXT NOT NULL REFERENCES v2_projects(id),
      at TEXT NOT NULL,
      state TEXT NOT NULL,
      asks TEXT,
      reads TEXT,
      why TEXT,
      usd REAL NOT NULL DEFAULT 0,
      asked_at INTEGER NOT NULL,
      moved_at INTEGER NOT NULL
  );
    CREATE TABLE home_fetch_jobs (ours INTEGER, id TEXT PRIMARY KEY, user_id TEXT NOT NULL, project_id TEXT NOT NULL, section TEXT NOT NULL, block INTEGER NOT NULL,
      url TEXT NOT NULL, from_s REAL, to_s REAL, at_s REAL NOT NULL, channel TEXT, title TEXT, status TEXT NOT NULL DEFAULT 'queued',
      r2_key TEXT, upload_id TEXT, parts TEXT, bytes INTEGER, seconds REAL, error TEXT, tries INTEGER NOT NULL DEFAULT 0, not_before INTEGER,
      created_at INTEGER NOT NULL, claimed_at INTEGER, done_at INTEGER, mission_id TEXT, ledger_id TEXT, beat_at INTEGER, again_at INTEGER, taken_by TEXT, UNIQUE (project_id, section, block, url, at_s));
    CREATE TABLE material (id TEXT PRIMARY KEY, project_id TEXT NOT NULL, user_id TEXT NOT NULL, kind TEXT NOT NULL, words TEXT NOT NULL DEFAULT '', who TEXT, note TEXT, url TEXT, title TEXT,
      from_s REAL, to_s REAL, part_of TEXT, r2_key TEXT, mime TEXT, created_at INTEGER NOT NULL, off_at INTEGER);
    CREATE TABLE film_pieces (id TEXT PRIMARY KEY, project_id TEXT NOT NULL, for_ TEXT NOT NULL, section TEXT, block INTEGER, name TEXT NOT NULL, code TEXT NOT NULL, fonts TEXT, through INTEGER NOT NULL DEFAULT 0, off INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL, span TEXT, series TEXT, places TEXT);
    CREATE TABLE film_drawn (project_id TEXT NOT NULL, mark TEXT NOT NULL, r2_key TEXT, why TEXT, tries INTEGER NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY (project_id, mark));
    CREATE TABLE film_rants (project_id TEXT NOT NULL, mark TEXT NOT NULL, r2_key TEXT, why TEXT, tries INTEGER NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY (project_id, mark));
    CREATE TABLE film_sounds (r2_key TEXT NOT NULL, part TEXT NOT NULL, project_id TEXT NOT NULL, studio_key TEXT, lufs REAL, why TEXT, tries INTEGER NOT NULL, made INTEGER NOT NULL, created_at INTEGER NOT NULL, even TEXT, PRIMARY KEY (r2_key, part));
    CREATE TABLE film_takes (id TEXT PRIMARY KEY, project_id TEXT NOT NULL, section TEXT NOT NULL,
      block INTEGER NOT NULL, r2_key TEXT NOT NULL, dur_ms INTEGER, created_at INTEGER NOT NULL,
      verdict TEXT, reason TEXT, words TEXT, measured_ms INTEGER, mime TEXT, layout TEXT, voice TEXT, in_ms INTEGER, out_ms INTEGER, turned INTEGER, trim TEXT);
    CREATE TABLE library_off (user_id TEXT NOT NULL, library TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (user_id, library));
    CREATE TABLE piles (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, project_id TEXT, title TEXT NOT NULL, docs TEXT NOT NULL, sorted TEXT, written TEXT, scripts TEXT NOT NULL DEFAULT '{}', doing TEXT, why TEXT, usd REAL NOT NULL DEFAULT 0, asked_at INTEGER, away_at INTEGER, created_at INTEGER NOT NULL);
    CREATE TABLE film_voices (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, project_id TEXT NOT NULL, item_id TEXT NOT NULL, title TEXT NOT NULL, who TEXT, made TEXT, place TEXT, about TEXT,
      from_url TEXT NOT NULL, licence TEXT NOT NULL, r2_key TEXT, bytes INTEGER NOT NULL DEFAULT 0, seconds REAL, words TEXT, why TEXT, asked_at INTEGER NOT NULL, created_at INTEGER NOT NULL);
    CREATE TABLE film_voice_searches (id TEXT PRIMARY KEY, project_id TEXT NOT NULL, q TEXT NOT NULL, asked TEXT, found TEXT, why TEXT, asked_at INTEGER NOT NULL);
    CREATE TABLE film_said_searches (id TEXT PRIMARY KEY, project_id TEXT NOT NULL, at TEXT NOT NULL, said TEXT NOT NULL, who TEXT NOT NULL DEFAULT '', found TEXT, why TEXT, searches INTEGER, usd REAL, asked_at INTEGER NOT NULL);
    CREATE TABLE film_drawings (id TEXT PRIMARY KEY, project_id TEXT NOT NULL, section TEXT NOT NULL,
      block INTEGER NOT NULL, state TEXT NOT NULL, drawing TEXT, why TEXT, model TEXT, created_at INTEGER NOT NULL,
      picture TEXT, mime TEXT, maker TEXT, depth TEXT, depth_why TEXT, depth_at INTEGER, look TEXT);
    CREATE TABLE cut_talk (id TEXT PRIMARY KEY, project_id TEXT NOT NULL, who TEXT NOT NULL, text TEXT NOT NULL, created_at INTEGER NOT NULL);
    CREATE TABLE site_errors (fingerprint TEXT PRIMARY KEY, where_ TEXT NOT NULL, message TEXT NOT NULL, stack TEXT, path TEXT, user_id TEXT, count INTEGER NOT NULL, first_at INTEGER NOT NULL, last_at INTEGER NOT NULL);
    CREATE TABLE film_talk (id TEXT PRIMARY KEY, project_id TEXT NOT NULL, who TEXT NOT NULL, text TEXT NOT NULL,
      scene TEXT, pinned INTEGER NOT NULL DEFAULT 0, offer TEXT, done TEXT, created_at INTEGER NOT NULL, answer TEXT);
    CREATE TABLE film_directions (id TEXT PRIMARY KEY, project_id TEXT NOT NULL, talk_id TEXT, text TEXT NOT NULL, where_name TEXT NOT NULL,
      steps TEXT NOT NULL, cleared INTEGER NOT NULL DEFAULT 0, done_at INTEGER, created_at INTEGER NOT NULL);
    CREATE TABLE film_sittings (id TEXT PRIMARY KEY, project_id TEXT NOT NULL, items TEXT NOT NULL, created_at INTEGER NOT NULL);
    CREATE TABLE clip_places (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, project_id TEXT NOT NULL, r2_key TEXT NOT NULL, from_s INTEGER NOT NULL, look TEXT NOT NULL, created_at INTEGER NOT NULL);
    CREATE UNIQUE INDEX clip_places_by_file ON clip_places(user_id, r2_key, from_s);
    CREATE TABLE clip_poses (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, project_id TEXT NOT NULL, r2_key TEXT NOT NULL, from_s INTEGER NOT NULL, poses TEXT NOT NULL, created_at INTEGER NOT NULL);
    CREATE UNIQUE INDEX clip_poses_by_file ON clip_poses(user_id, r2_key, from_s);
    CREATE TABLE film_straights (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, project_id TEXT NOT NULL, r2_key TEXT NOT NULL, done TEXT, created_at INTEGER NOT NULL);
    CREATE TABLE own_style (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, key TEXT NOT NULL, value TEXT NOT NULL, state TEXT NOT NULL, seen TEXT, created_at INTEGER NOT NULL);
    CREATE TABLE film_wide_rules (id TEXT PRIMARY KEY, project_id TEXT NOT NULL, rule TEXT NOT NULL, on_ INTEGER NOT NULL, created_at INTEGER NOT NULL, value TEXT);
    CREATE TABLE film_rules (id TEXT PRIMARY KEY, project_id TEXT NOT NULL, rule TEXT NOT NULL,
      active INTEGER NOT NULL DEFAULT 1, created_at INTEGER NOT NULL);
    /* A plan's beats, each need a retrieval query. backed and by_user are
       ADDED_COLUMNS in src/schema.ts, not part of its CREATE, and both have to
       be here or a query reaching them fails from inside whatever is really
       being tested. (No backticks in this comment: it sits inside the SQL
       template literal, and one would end it.) */
    CREATE TABLE plan_beats (id TEXT PRIMARY KEY, plan_id TEXT NOT NULL, idx INTEGER NOT NULL,
      role TEXT NOT NULL, name TEXT NOT NULL, need TEXT NOT NULL,
      kept INTEGER NOT NULL DEFAULT 1, found TEXT, backed INTEGER, by_user INTEGER,
      UNIQUE(plan_id, idx));
    CREATE TABLE scout_missions (id TEXT PRIMARY KEY, project_id TEXT NOT NULL,
      ledger_id TEXT NOT NULL, in_s REAL NOT NULL, out_s REAL NOT NULL, quote TEXT NOT NULL,
      url_at_in TEXT, state TEXT NOT NULL DEFAULT 'scouted', how TEXT, verdict TEXT,
      coverage REAL, offset_s REAL, fail_reason TEXT, created_at INTEGER NOT NULL,
      expires_at INTEGER);
    CREATE TABLE scout_runs (id TEXT PRIMARY KEY, project_id TEXT NOT NULL, trigger TEXT NOT NULL,
      brief TEXT, status TEXT NOT NULL DEFAULT 'queued', stop_reason TEXT,
      rounds INTEGER NOT NULL DEFAULT 0, spend_usd REAL NOT NULL DEFAULT 0, model_versions_json TEXT,
      created_at INTEGER NOT NULL, finished_at INTEGER);
    CREATE TABLE scout_beats (id TEXT PRIMARY KEY, run_id TEXT NOT NULL, project_id TEXT NOT NULL,
      plan_beat_id TEXT, idx INTEGER NOT NULL, role TEXT NOT NULL, name TEXT NOT NULL,
      behaviour TEXT NOT NULL, inverts TEXT, need_min INTEGER NOT NULL DEFAULT 2,
      counter_gap INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'gap',
      queries_tried_json TEXT, UNIQUE(run_id, idx));
    CREATE TABLE scout_ledger (id TEXT PRIMARY KEY, run_id TEXT NOT NULL, beat_id TEXT,
      role TEXT NOT NULL, source_id TEXT NOT NULL, quote_exact TEXT NOT NULL,
      quote_norm TEXT NOT NULL, word_span_json TEXT NOT NULL, t_start_s REAL NOT NULL,
      t_end_s REAL NOT NULL, context_before TEXT, context_after TEXT, found_by_family TEXT,
      verify TEXT NOT NULL DEFAULT 'rejected', match_score REAL,
      crowd_signals_n INTEGER NOT NULL DEFAULT 0, original_of TEXT,
      is_compilation_only INTEGER NOT NULL DEFAULT 0, model_version TEXT,
      verified_at INTEGER, rank INTEGER, rank_why TEXT, created_at INTEGER NOT NULL);
    CREATE TABLE scout_source_families (run_id TEXT NOT NULL, adapter TEXT NOT NULL, external_id TEXT NOT NULL,
      family TEXT NOT NULL, first_at INTEGER NOT NULL, PRIMARY KEY (run_id, adapter, external_id, family));
    CREATE TABLE scout_sources (id TEXT PRIMARY KEY, run_id TEXT NOT NULL, adapter TEXT NOT NULL,
      external_id TEXT NOT NULL, url TEXT NOT NULL, title TEXT, channel TEXT,
      published_at INTEGER, duration_s INTEGER, kind TEXT,
      transcript TEXT NOT NULL DEFAULT 'none', transcript_url TEXT, licence TEXT,
      triage_score REAL, scanned INTEGER NOT NULL DEFAULT 0, yield_n INTEGER NOT NULL DEFAULT 0,
      dead_end INTEGER NOT NULL DEFAULT 0, fetched_at INTEGER NOT NULL, expires_at INTEGER,
      UNIQUE(run_id, adapter, external_id));
    CREATE TABLE film_visits (project_id TEXT PRIMARY KEY, seen_at INTEGER NOT NULL);
    CREATE TABLE podcast_feeds (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, feed_url TEXT NOT NULL, title TEXT NOT NULL,
      added_at INTEGER NOT NULL, read_at INTEGER, skipped INTEGER NOT NULL DEFAULT 0, UNIQUE(user_id, feed_url));
    CREATE TABLE podcast_episodes (id TEXT PRIMARY KEY, feed_id TEXT NOT NULL, user_id TEXT NOT NULL, guid TEXT NOT NULL,
      title TEXT NOT NULL, channel TEXT, page_url TEXT NOT NULL, audio_url TEXT, transcript_url TEXT NOT NULL,
      published_at INTEGER, duration_s INTEGER, read_at INTEGER NOT NULL, UNIQUE(feed_id, guid));
    CREATE TABLE podcast_lines (id TEXT PRIMARY KEY, episode_id TEXT NOT NULL, user_id TEXT NOT NULL,
      t_start_s REAL NOT NULL, t_end_s REAL NOT NULL, text TEXT NOT NULL);
    CREATE TABLE quote_pointers (id TEXT PRIMARY KEY, adapter TEXT NOT NULL, external_id TEXT NOT NULL,
      url TEXT NOT NULL, t_start_s REAL NOT NULL, channel TEXT, title TEXT, published_at INTEGER,
      words_n INTEGER NOT NULL, first_seen INTEGER NOT NULL);
    CREATE TABLE quote_index (shingle TEXT NOT NULL, pointer_id TEXT NOT NULL, PRIMARY KEY (shingle, pointer_id));
    CREATE TABLE scout_traces (ledger_id TEXT PRIMARY KEY, pointer_id TEXT NOT NULL, matched_at INTEGER NOT NULL);
    CREATE TABLE scout_attributions (id TEXT PRIMARY KEY, ledger_id TEXT NOT NULL,
      credit_text TEXT NOT NULL, url TEXT, platform TEXT, date INTEGER, chain_parent TEXT,
      removed INTEGER NOT NULL DEFAULT 0);
  `);
}
