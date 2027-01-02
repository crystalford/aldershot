/**
 * V2 schema, lazy-created.
 *
 * This project has no migration runner — deploy explicitly skips one and every
 * table is created on first request (see .github/workflows/deploy.yml and the
 * existing ensure*Schema functions). THESE statements are what actually run.
 *
 * migrations/schema.sql is the readable copy, GENERATED from these by
 * scripts/schema-doc.cjs and checked by the fidelity gate. It used to be
 * migrations/0006_v2_core.sql, hand-written, and by the time anyone compared
 * them it disagreed about twelve tables and had never heard of thirteen more
 * — while the gate's "table written and never read" rule was reading it. The
 * numbered files are history now; nothing reads them.
 *
 * Every statement is `IF NOT EXISTS` and therefore safe to run on every
 * request. The v1 tables are left untouched — nothing is dropped, nothing is
 * migrated. The v2 app simply does not read them.
 */

const STATEMENTS: string[] = [
  /* The mark of the last code that found or made everything below (`ensureV2Schema`). One row. */
  `CREATE TABLE IF NOT EXISTS schema_now (id INTEGER PRIMARY KEY, mark TEXT NOT NULL, at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS v2_users (
     id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, name TEXT,
     plan TEXT NOT NULL DEFAULT 'free',
     /*
      * The monthly spend cap, in dollars. NULL is "never set", which is not
      * the same as no cap: src/spend.ts reads it as DEFAULT_CAP_USD, because
      * a cap that only protects the people who went looking for it protects
      * nobody.
      */
     spend_cap_usd REAL,
     /*
      * The person's monthly limit for what is generated for them, in
      * dollars of what they are charged. NULL is "never set", read as
      * DEFAULT_LIMIT_USD. The one money setting in Settings (doc 22, row 4);
      * spend_cap_usd above is no longer read by anything and stays as history.
      */
     gen_limit_usd REAL,
     is_owner INTEGER NOT NULL DEFAULT 0,
     created_at INTEGER NOT NULL
   )`,

  `CREATE TABLE IF NOT EXISTS sources (
     id TEXT PRIMARY KEY, user_id TEXT NOT NULL,
     title TEXT NOT NULL, filename TEXT,
     origin TEXT NOT NULL,
     r2_key TEXT NOT NULL,
     stream_uid TEXT,
     duration_s INTEGER, width INTEGER, height INTEGER,
     transcript_state TEXT NOT NULL DEFAULT 'pending',
     poster_r2_key TEXT,
     created_at INTEGER NOT NULL, deleted_at INTEGER
   )`,
  `CREATE INDEX IF NOT EXISTS sources_by_user ON sources(user_id, created_at)`,

  `CREATE TABLE IF NOT EXISTS segments (
     id TEXT PRIMARY KEY, source_id TEXT NOT NULL REFERENCES sources(id),
     idx INTEGER NOT NULL, start_ms INTEGER NOT NULL, end_ms INTEGER NOT NULL,
     speaker TEXT, text TEXT NOT NULL,
     words TEXT,
     UNIQUE(source_id, idx)
   )`,

  `CREATE TABLE IF NOT EXISTS v2_clips (
     id TEXT PRIMARY KEY, user_id TEXT NOT NULL, source_id TEXT NOT NULL REFERENCES sources(id),
     start_ms INTEGER NOT NULL, end_ms INTEGER NOT NULL,
     quote TEXT NOT NULL,
     why TEXT,
     score INTEGER,
     heat INTEGER,
     frame_r2_key TEXT NOT NULL,
     kept INTEGER NOT NULL DEFAULT 0,
     origin TEXT NOT NULL,
     used_count INTEGER NOT NULL DEFAULT 0,
     created_at INTEGER NOT NULL, deleted_at INTEGER
   )`,
  `CREATE INDEX IF NOT EXISTS v2_clips_by_user ON v2_clips(user_id, created_at)`,
  `CREATE INDEX IF NOT EXISTS v2_clips_by_source ON v2_clips(source_id, start_ms)`,

  `CREATE TABLE IF NOT EXISTS v2_threads (
     id TEXT PRIMARY KEY, user_id TEXT NOT NULL,
     name TEXT NOT NULL, summary TEXT,
     clip_count INTEGER NOT NULL DEFAULT 0,
     created_at INTEGER NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS v2_clip_threads (
     clip_id TEXT NOT NULL REFERENCES v2_clips(id), thread_id TEXT NOT NULL REFERENCES v2_threads(id),
     confidence REAL NOT NULL, PRIMARY KEY (clip_id, thread_id)
   )`,

  `CREATE TABLE IF NOT EXISTS v2_projects (
     id TEXT PRIMARY KEY, user_id TEXT NOT NULL,
     title TEXT NOT NULL,
     kind TEXT NOT NULL,
     source_id TEXT REFERENCES sources(id),
     brief TEXT,
     has_acts INTEGER NOT NULL DEFAULT 0,
     runtime_s INTEGER, pct INTEGER NOT NULL DEFAULT 0,
     next_action TEXT,
     poster_r2_key TEXT,
     archived_at INTEGER, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER
   )`,
  `CREATE INDEX IF NOT EXISTS v2_projects_by_user ON v2_projects(user_id, updated_at)`,

  `CREATE TABLE IF NOT EXISTS beats (
     id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES v2_projects(id),
     idx INTEGER NOT NULL,
     kind TEXT NOT NULL,
     act TEXT,
     clip_id TEXT REFERENCES v2_clips(id),
     text TEXT,
     struck TEXT,
     dur_ms INTEGER,
     media_r2_key TEXT,
     recorded_at INTEGER,
     UNIQUE(project_id, idx)
   )`,

  /*
   * THE RULES THAT MADE THE CUT, which is the only thing a cut actually is.
   *
   * Invariant 1: "Rules are the source of truth; a cut is re-produced from
   * rules + moments, never stored as an outcome." The beats table stores the
   * outcome, and until this existed that was ALL there was — so an assembled
   * cut arrived with no account of why those moments and not others, and
   * nothing could be switched off because nothing had been written down.
   *
   * `on` rather than a delete, because nothing in this product is deleted:
   * a rule you disagree with switches off and the cut re-produces without it.
   *
   * Nullable everywhere below `kind` on purpose — a keep rule has a tag and
   * no seconds, a cap has seconds and no tag, an order has neither. One table
   * because they are one list in one pane, in one order, and splitting them
   * by shape would make reading that list a union of five queries.
   */
  `CREATE TABLE IF NOT EXISTS rules (
     id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES v2_projects(id),
     /*
      * THE RULE'S OWN NAME, stable across saves, scoped to the project.
      *
      * The id column is the ROW and is re-minted on every save, because saving replaces
      * the list. So anything outside this table that refers to a rule — the
      * toggle in the pane, a future reorder, an undo — has to hold this
      * instead, or it is holding an id that stopped existing the moment
      * anything else about the cut changed. Measured: toggling one rule off
      * changed all four rules' row ids, and only a full page reload hid it.
      *
      * Project-scoped rather than global because the names are human: every
      * project has an "r-core", and a global unique on them would make the
      * second project that wanted one fail to save.
      */
     key TEXT NOT NULL,
     idx INTEGER NOT NULL,
     kind TEXT NOT NULL,
     on_ INTEGER NOT NULL DEFAULT 1,
     text TEXT,
     tag TEXT,
     clip_ids TEXT,
     ord TEXT,
     secs INTEGER,
     /*
      * THE KIND-SPECIFIC REST, AS JSON.
      *
      * The data model (doc 03) writes a rule as kind + params, and for a while
      * this table had no params at all: tag, clip_ids, ord and secs were every
      * field any kind could carry. The kinds added since carry more — len a
      * window, count a number, a subject rule the words it matches — and all
      * three were written nowhere and came back undefined, which compute()
      * reads as "no window", "no limit" and "no words": a rule that still reads
      * correctly in the pane and has no effect on the cut. Invariant 1 says the
      * rules ARE the cut, so a rule that does not survive a reload is not a
      * rule, and this one failed silently in both directions.
      *
      * The four columns above stay columns because they are the fields shared
      * across kinds. This one is the per-kind remainder, and avoid (topic, re)
      * and fx (fx, scope) land here when they are built.
      */
     params TEXT,
     hand INTEGER NOT NULL DEFAULT 0,
     wins INTEGER NOT NULL DEFAULT 0,
     created_at INTEGER NOT NULL,
     UNIQUE(project_id, idx),
     UNIQUE(project_id, key)
   )`,
  `CREATE INDEX IF NOT EXISTS rules_by_project ON rules(project_id, idx)`,

  /*
   * A PLAN, BEFORE THERE IS A PROJECT.
   *
   * "Cut it turns the plan into the project" — so the plan has to exist
   * first, and survive the one stop where the user answers which beats to
   * keep. A project at that point would be a project with no cut in it.
   *
   * `state` is where the flow got to, because the stop is the whole design:
   * the pipeline runs sized → claim → beats, STOPS, then found → plan → cut.
   * Storing the step means a reload during the stop comes back to the stop
   * rather than starting again or silently carrying on.
   */
  /*
   * EVERY TAKE, KEPT — invariant 6, on the one thing you cannot re-make by
   * pressing something.
   *
   * A beat had one `media_r2_key`, so recording again overwrote the first
   * take and "Redo" deleted the object from R2 outright. Reading a line to
   * camera is the single gesture in this product that cannot be undone by
   * the engine: the rules can be switched back on, a struck word comes back,
   * a cut moment waits thirty days — but a performance is gone the moment it
   * is overwritten, and you have to say it again.
   *
   * The design says so in as many words: "every take is kept, so you can
   * change your mind later."
   *
   * WHICH ONE IS CHOSEN IS STILL `beats.media_r2_key`. That is deliberate:
   * blocks.ts, cuesheet.ts, the renderer and the export all read it already,
   * so the chosen take needs no new concept anywhere downstream — it is
   * simply the take whose key the beat points at. A `chosen` column here
   * would be a second source of truth for the same fact.
   *
   * The verdict is per TAKE, because it is a fact about one recording:
   * src/take.ts reads whether THIS audio is the line that was written. The
   * beat mirrors the chosen take's verdict so the editor keeps reading one
   * field.
   */
  `CREATE TABLE IF NOT EXISTS takes (
     id TEXT PRIMARY KEY,
     beat_id TEXT NOT NULL REFERENCES beats(id),
     r2_key TEXT NOT NULL,
     dur_ms INTEGER,
     verdict TEXT, reason TEXT, words TEXT,
     created_at INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS takes_by_beat ON takes(beat_id, created_at)`,

  /*
   * A BUCKET SOMEBODY OWNS, CONNECTED.
   *
   * "Point sources at a bucket you own" has been on the landing page and in
   * Settings since both were written, and nothing implemented it. This is
   * where a connection lives.
   *
   * `secret_sealed` is ciphertext — see src/secretbox.ts. The access key id
   * is not secret on its own and stays readable so the UI can show which key
   * is connected without decrypting anything.
   *
   * `foreign_db` is the one Neolog-shaped column: the name of a D1 database
   * holding the archive's own metadata, read for lengths and dates ONLY and
   * never for transcripts. Null for an ordinary bucket, which is every other
   * user.
   */
  `CREATE TABLE IF NOT EXISTS connections (
     id TEXT PRIMARY KEY, user_id TEXT NOT NULL,
     provider TEXT NOT NULL,
     endpoint TEXT NOT NULL, bucket TEXT NOT NULL, region TEXT,
     access_key_id TEXT NOT NULL, secret_sealed TEXT NOT NULL,
     foreign_db TEXT,
     last_import_at INTEGER,
     created_at INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS connections_by_user ON connections(user_id, created_at)`,

  `CREATE TABLE IF NOT EXISTS plans (
     id TEXT PRIMARY KEY, user_id TEXT NOT NULL,
     topic TEXT NOT NULL,
     claim TEXT,
     state TEXT NOT NULL DEFAULT 'beats',
     project_id TEXT REFERENCES v2_projects(id),
     created_at INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS plans_by_user ON plans(user_id, created_at)`,

  /*
   * A FILM'S PLAN, one per project (doc 21, doc 22 row 9b).
   *
   * The plan is the thing stored: acts, sections and the two-column script,
   * as JSON that src/film-plan.ts's closed schema accepts. The film — every
   * start time, every total, what each scene needs — is computed from it on
   * every read and never written here (invariant 1, at film scale).
   *
   * `sample` marks the film the app opens with, so pressing for it twice
   * opens the one already made rather than making a second.
   */
  `CREATE TABLE IF NOT EXISTS film_plans (
     project_id TEXT PRIMARY KEY REFERENCES v2_projects(id),
     plan TEXT NOT NULL,
     sample INTEGER NOT NULL DEFAULT 0,
     updated_at INTEGER NOT NULL
   )`,
  /*
   * A FILM'S RULES, one row each (doc 22, row 9c).
   *
   * The plan is what was planned; these are what has been said about it
   * since — keep this shot, send that one back, and later the length, order,
   * declare and drop rules src/film-plan.ts already applies. A row per rule
   * rather than a list in film_plans so that adding one is an insert and
   * switching one off is a flag (invariant 6): nothing here is deleted.
   * `rule` is JSON that `parseSectionRule` accepts.
   */
  `CREATE TABLE IF NOT EXISTS film_rules (
     id TEXT PRIMARY KEY,
     project_id TEXT NOT NULL REFERENCES v2_projects(id),
     rule TEXT NOT NULL,
     active INTEGER NOT NULL DEFAULT 1,
     created_at INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS film_rules_by_project ON film_rules(project_id, created_at)`,
  /*
   * TAKES OF A FILM'S LINES (doc 22, the booth). Every take is kept — a
   * performance is the one thing the engine cannot re-make (invariant 6) —
   * and the newest take of a line is the one the film uses. The film reads a
   * take as a sound rule (src/film-takes.ts); the plan is never edited.
   * `dur_ms` is what the browser measured and is not trusted for timing:
   * nothing re-fits a shot to it until the take is aligned to its line.
   */
  /* A clip of the person's own on a film's shot: real footage that plays as
     the shot's picture (src/film-clips.ts). Every upload is kept; the newest
     not taken off is the one in the film. */
  `CREATE TABLE IF NOT EXISTS film_clips (
     id TEXT PRIMARY KEY,
     project_id TEXT NOT NULL REFERENCES v2_projects(id),
     section TEXT NOT NULL,
     block INTEGER NOT NULL,
     r2_key TEXT NOT NULL,
     mime TEXT NOT NULL,
     dur_ms INTEGER,
     off INTEGER NOT NULL DEFAULT 0,
     created_at INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS film_clips_by_project ON film_clips(project_id, created_at)`,

  /* An old film copied in and gone through shot by shot (src/film-reels.ts):
     what it is, whose, under what licence, and where each of its shots is. */
  `CREATE TABLE IF NOT EXISTS film_reels (
     id TEXT PRIMARY KEY,
     user_id TEXT NOT NULL,
     project_id TEXT NOT NULL REFERENCES v2_projects(id),
     item_id TEXT NOT NULL,
     title TEXT NOT NULL,
     credit TEXT NOT NULL,
     from_url TEXT NOT NULL,
     licence TEXT NOT NULL,
     r2_key TEXT,
     stills_key TEXT,
     bytes INTEGER NOT NULL DEFAULT 0,
     seconds REAL,
     cut INTEGER,
     shots TEXT,
     box TEXT,
     sees TEXT,
     why TEXT,
     asked_at INTEGER NOT NULL,
     created_at INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS film_reels_by_project ON film_reels(project_id, created_at)`,

  /* A video a film is to be cut like, measured (src/film-rhythm-store.ts): its numbers are kept and its file isn't. */
  `CREATE TABLE IF NOT EXISTS film_rhythms (
     id TEXT PRIMARY KEY,
     user_id TEXT NOT NULL,
     project_id TEXT NOT NULL REFERENCES v2_projects(id),
     name TEXT NOT NULL,
     url TEXT,
     r2_key TEXT,
     rhythm TEXT,
     why TEXT,
     asked_at INTEGER NOT NULL,
     created_at INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS film_rhythms_by_project ON film_rhythms(project_id, created_at)`,

  /* Where a thing somebody pointed at is, all through a file (src/film-follow.ts): by the file, the place and the moment. */
  `CREATE TABLE IF NOT EXISTS film_points (
     project_id TEXT NOT NULL REFERENCES v2_projects(id),
     r2_key TEXT NOT NULL,
     spot TEXT NOT NULL,
     from_s REAL NOT NULL,
     till_s REAL NOT NULL,
     track TEXT,
     looked_at INTEGER NOT NULL,
     PRIMARY KEY (project_id, r2_key, spot)
   )`,

  /* A name that is to be kept out of a film (src/film-names.ts), every time it was found in a clip, and what has been gone through for it. */
  `CREATE TABLE IF NOT EXISTS film_names (
     project_id TEXT NOT NULL REFERENCES v2_projects(id),
     name TEXT NOT NULL,
     ways TEXT NOT NULL,
     created_at INTEGER NOT NULL,
     off_at INTEGER,
     PRIMARY KEY (project_id, name)
   )`,
  `CREATE TABLE IF NOT EXISTS film_name_hits (
     id TEXT PRIMARY KEY,
     project_id TEXT NOT NULL REFERENCES v2_projects(id),
     name TEXT NOT NULL,
     r2_key TEXT NOT NULL,
     kind TEXT NOT NULL,
     from_s REAL NOT NULL,
     till_s REAL NOT NULL,
     unsure INTEGER NOT NULL DEFAULT 0,
     places TEXT,
     tall REAL,
     text TEXT,
     answer TEXT,
     created_at INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS film_name_hits_by_project ON film_name_hits(project_id, r2_key)`,
  `CREATE TABLE IF NOT EXISTS film_name_looks (
     project_id TEXT NOT NULL REFERENCES v2_projects(id),
     name TEXT NOT NULL,
     r2_key TEXT NOT NULL,
     from_s REAL NOT NULL,
     till_s REAL NOT NULL,
     heard INTEGER NOT NULL,
     error TEXT,
     at INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS film_name_looks_by_project ON film_name_looks(project_id)`,
  /* What somebody said about a subject, gone through by meaning (src/said-by-year.ts): the other ways it gets said, the passages about it with what each says, and pairs that don't seem to agree. */
  `CREATE TABLE IF NOT EXISTS said_subjects (
     id TEXT PRIMARY KEY,
     user_id TEXT NOT NULL,
     project_id TEXT NOT NULL REFERENCES v2_projects(id),
     subject TEXT NOT NULL,
     ways TEXT, rows TEXT, pairs TEXT,
     videos INTEGER NOT NULL DEFAULT 0,
     why TEXT,
     usd REAL,
     asked_at INTEGER NOT NULL,
     done_at INTEGER
   )`,
  `CREATE INDEX IF NOT EXISTS said_subjects_by_project ON said_subjects(project_id, asked_at)`,

  /* Whose own videos a film's clips should come from, and each clip of somebody else's looked for in them (src/film-original-store.ts). */
  `CREATE TABLE IF NOT EXISTS film_own_channels (
     project_id TEXT NOT NULL REFERENCES v2_projects(id),
     page TEXT NOT NULL,
     name TEXT, uc TEXT,
     created_at INTEGER NOT NULL,
     PRIMARY KEY (project_id, page)
   )`,
  `CREATE TABLE IF NOT EXISTS film_originals (
     id TEXT PRIMARY KEY,
     user_id TEXT NOT NULL,
     project_id TEXT NOT NULL REFERENCES v2_projects(id),
     video TEXT NOT NULL,
     from_s REAL NOT NULL, till_s REAL NOT NULL,
     state TEXT NOT NULL,
     why TEXT, said TEXT, places TEXT, tried TEXT,
     waits TEXT NOT NULL DEFAULT '[]',
     low INTEGER NOT NULL DEFAULT 0,
     asked_at INTEGER NOT NULL,
     done_at INTEGER, used_at INTEGER
   )`,
  `CREATE INDEX IF NOT EXISTS film_originals_by_project ON film_originals(project_id, asked_at)`,
  `CREATE INDEX IF NOT EXISTS film_originals_by_user ON film_originals(user_id, state)`,

  /* Whose a video is and when it was put up, as the person's own computer read it on its page (src/video-about.ts). */
  /* The part of a photo that fills the frame, and the copy of it (src/photo-frame.ts, decision 200). */
  `CREATE TABLE IF NOT EXISTS photo_frames (project_id TEXT NOT NULL REFERENCES v2_projects(id), r2_key TEXT NOT NULL, copy_key TEXT, box TEXT, hand INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL, PRIMARY KEY (project_id, r2_key))`,
  /* Words to be found on a photo of a page, and where they are (src/page-words.ts, decision 203). `lines` is null until it has been read. */
  `CREATE TABLE IF NOT EXISTS page_words (project_id TEXT NOT NULL REFERENCES v2_projects(id), r2_key TEXT NOT NULL, say TEXT NOT NULL, hand INTEGER NOT NULL DEFAULT 0, w INTEGER, h INTEGER, lines TEXT, created_at INTEGER NOT NULL, PRIMARY KEY (project_id, r2_key, say))`,
  /* How a film's names are said, and who reads it (src/film-voiced.ts, decision 199). */
  `CREATE TABLE IF NOT EXISTS film_say (project_id TEXT NOT NULL REFERENCES v2_projects(id), word_key TEXT NOT NULL, word TEXT NOT NULL, how TEXT NOT NULL, PRIMARY KEY (project_id, word_key))`,
  `CREATE TABLE IF NOT EXISTS film_reader (project_id TEXT PRIMARY KEY REFERENCES v2_projects(id), maker TEXT NOT NULL, voice TEXT NOT NULL, name TEXT NOT NULL)`,
  /* Pictures over a cut, up on a word that is said (src/cut-pictures.ts, decision 198). */
  `CREATE TABLE IF NOT EXISTS cut_pictures (id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES v2_projects(id), words TEXT NOT NULL, line TEXT NOT NULL DEFAULT '', seg INTEGER NOT NULL, word INTEGER NOT NULL, each_s REAL NOT NULL, files TEXT NOT NULL, created_at INTEGER NOT NULL, off INTEGER NOT NULL DEFAULT 0)`,
  `CREATE INDEX IF NOT EXISTS cut_pictures_by_project ON cut_pictures(project_id, off)`,
  /* A person's footage as one library (src/footage-library.ts, decision 197): groups, what was put in or taken out of one by hand, and videos kept by their link with no film yet. */
  `CREATE TABLE IF NOT EXISTS footage_groups (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, name TEXT NOT NULL, words TEXT NOT NULL DEFAULT '[]', created_at INTEGER NOT NULL, off INTEGER NOT NULL DEFAULT 0)`,
  `CREATE INDEX IF NOT EXISTS footage_groups_by_user ON footage_groups(user_id, off)`,
  `CREATE TABLE IF NOT EXISTS footage_picks (user_id TEXT NOT NULL, group_id TEXT NOT NULL, item TEXT NOT NULL, is_in INTEGER NOT NULL, PRIMARY KEY (group_id, item))`,
  `CREATE INDEX IF NOT EXISTS footage_picks_by_user ON footage_picks(user_id)`,
  /* What somebody said back to a clip, and where they stopped it to say each thing (src/film-backtalk.ts, decision 266). */
  `CREATE TABLE IF NOT EXISTS film_backtalk (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, project_id TEXT NOT NULL REFERENCES v2_projects(id), at_ref TEXT NOT NULL, r2_key TEXT NOT NULL, said TEXT NOT NULL, done TEXT, created_at INTEGER NOT NULL)`,
  /* How many were still watching a video at each point, as YouTube had it, and its shots as they were (src/film-left.ts, decision 264). */
  `CREATE TABLE IF NOT EXISTS film_left (project_id TEXT PRIMARY KEY REFERENCES v2_projects(id), curve TEXT NOT NULL, total_s REAL NOT NULL, shots TEXT NOT NULL, created_at INTEGER NOT NULL)`,
  /* What is in each frame of their footage, as numbers a sentence can be held against, and the sentences asked (src/seen.ts, decision 262). */
  `CREATE TABLE IF NOT EXISTS seen_files (user_id TEXT NOT NULL, r2_key TEXT NOT NULL, frames TEXT, v TEXT, b TEXT, why TEXT, tries INTEGER NOT NULL, made INTEGER NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY (user_id, r2_key))`,
  `CREATE TABLE IF NOT EXISTS seen_words (user_id TEXT NOT NULL, words TEXT NOT NULL, v TEXT NOT NULL, same TEXT NOT NULL, made INTEGER NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY (user_id, words))`,
  /* A fact about somebody, kept in their file and in no project (src/person-file.ts, decision 260). */
  `CREATE TABLE IF NOT EXISTS person_facts (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, group_id TEXT NOT NULL, words TEXT NOT NULL, day TEXT, url TEXT, created_at INTEGER NOT NULL, off INTEGER NOT NULL DEFAULT 0)`,
  `CREATE INDEX IF NOT EXISTS person_facts_by_group ON person_facts(user_id, group_id, off)`,
  /* A story somebody has told more than once (src/story.ts, decision 268): the words it is found by, and the tellings taken out of it. */
  `CREATE TABLE IF NOT EXISTS person_stories (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, group_id TEXT NOT NULL, name TEXT NOT NULL, words TEXT NOT NULL, not_it TEXT NOT NULL DEFAULT '[]', created_at INTEGER NOT NULL, off INTEGER NOT NULL DEFAULT 0)`,
  `CREATE INDEX IF NOT EXISTS person_stories_by_group ON person_stories(user_id, group_id, off)`,
  /* Channels watched for what goes up next, and what has gone up since (src/channel-watch.ts, decision 269). up_to is when the newest known one went up. */
  `CREATE TABLE IF NOT EXISTS channel_watch (user_id TEXT NOT NULL, group_id TEXT NOT NULL, channel TEXT NOT NULL, name TEXT NOT NULL, created_at INTEGER NOT NULL, last_at INTEGER, up_to INTEGER, why TEXT, off INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (user_id, group_id, channel))`,
  `CREATE TABLE IF NOT EXISTS channel_uploads (user_id TEXT NOT NULL, group_id TEXT NOT NULL, video TEXT NOT NULL, channel TEXT NOT NULL, title TEXT NOT NULL, up_at INTEGER NOT NULL, found_at INTEGER NOT NULL, asked INTEGER NOT NULL DEFAULT 0, seen_at INTEGER, PRIMARY KEY (user_id, group_id, video))`,
  `CREATE TABLE IF NOT EXISTS footage_links (user_id TEXT NOT NULL, video TEXT NOT NULL, url TEXT NOT NULL, title TEXT, who TEXT, at INTEGER NOT NULL, off INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (user_id, video))`,
  `CREATE TABLE IF NOT EXISTS video_about (
     user_id TEXT NOT NULL REFERENCES v2_users(id),
     video TEXT NOT NULL,
     title TEXT, channel TEXT, page TEXT, up TEXT, secs INTEGER,
     at INTEGER NOT NULL,
     PRIMARY KEY (user_id, video)
   )`,

  /* The finished copy of one shot, for the player to play where a browser can only play it roughly (src/film-looks.ts): each by a sum of what it is made from. */
  `CREATE TABLE IF NOT EXISTS film_looks (
     project_id TEXT NOT NULL REFERENCES v2_projects(id),
     name TEXT NOT NULL,
     user_id TEXT NOT NULL,
     state TEXT NOT NULL,
     at INTEGER NOT NULL,
     used_at INTEGER NOT NULL,
     PRIMARY KEY (project_id, name)
   )`,

  /* A small copy of a film, made to be looked at and listened to before it is exported (src/film-check.ts): what the film was, where the copy is, and how loud it is. */
  `CREATE TABLE IF NOT EXISTS film_checks (
     id TEXT PRIMARY KEY,
     project_id TEXT NOT NULL REFERENCES v2_projects(id),
     user_id TEXT NOT NULL,
     of_film TEXT NOT NULL,
     state TEXT NOT NULL,
     r2_key TEXT,
     duration_s REAL,
     heard TEXT,
     error TEXT,
     created_at INTEGER NOT NULL
   )`,

  /*
   * THE PARTS OF A LONG FILM THAT ARE MADE, or being made (src/film-long.ts):
   * each by a sum of what it is made from, so the same part is never made twice.
   */
  `CREATE TABLE IF NOT EXISTS film_parts (
     project_id TEXT NOT NULL REFERENCES v2_projects(id),
     name TEXT NOT NULL,
     user_id TEXT NOT NULL,
     title TEXT, secs REAL,
     state TEXT NOT NULL,
     tries INTEGER NOT NULL DEFAULT 0, pct INTEGER NOT NULL DEFAULT 0,
     lane INTEGER, asked_at INTEGER, beat_at INTEGER, error TEXT,
     bytes INTEGER, pictures INTEGER, heard TEXT,
     made_at INTEGER, used_at INTEGER NOT NULL,
     PRIMARY KEY (project_id, name)
   )`,

  /* Whoever is in a stretch of a file, cut out of it (src/film-cutout.ts): the video of it, or none where nobody was found. */
  `CREATE TABLE IF NOT EXISTS film_cutouts (
     project_id TEXT NOT NULL REFERENCES v2_projects(id),
     r2_key TEXT NOT NULL,
     from_s REAL NOT NULL,
     till_s REAL NOT NULL,
     out_key TEXT,
     w INTEGER,
     h INTEGER,
     grid TEXT,
     made_at INTEGER NOT NULL,
     PRIMARY KEY (project_id, r2_key, from_s)
   )`,

  /* A line's voice, taken out of a video of the person's own (src/film-lift.ts): by the words and where they were said, so it is done once; the file of it, or why there is none. */
  `CREATE TABLE IF NOT EXISTS film_lifts (
     id TEXT PRIMARY KEY,
     project_id TEXT NOT NULL REFERENCES v2_projects(id),
     key TEXT NOT NULL,
     r2_key TEXT,
     dur_ms INTEGER,
     words TEXT,
     why TEXT,
     at INTEGER NOT NULL,
     UNIQUE (project_id, key)
   )`,

  /* A library a person has switched off (src/libraries.ts): a row is off, no row is on. */
  `CREATE TABLE IF NOT EXISTS library_off (
     user_id TEXT NOT NULL,
     library TEXT NOT NULL,
     at INTEGER NOT NULL,
     PRIMARY KEY (user_id, library)
   )`,

  /* A recording of somebody talking, copied in and written down (src/film-voices.ts): whose, from where, under what terms, and each word with when it is said. */
  `CREATE TABLE IF NOT EXISTS film_voices (
     id TEXT PRIMARY KEY,
     user_id TEXT NOT NULL,
     project_id TEXT NOT NULL REFERENCES v2_projects(id),
     item_id TEXT NOT NULL,
     title TEXT NOT NULL,
     who TEXT,
     made TEXT,
     place TEXT,
     about TEXT,
     from_url TEXT NOT NULL,
     licence TEXT NOT NULL,
     r2_key TEXT,
     bytes INTEGER NOT NULL DEFAULT 0,
     seconds REAL,
     words TEXT,
     why TEXT,
     asked_at INTEGER NOT NULL,
     created_at INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS film_voices_by_project ON film_voices(project_id, created_at)`,

  /* A film's searches for them: what was asked for, and what the Library answered. Kept, so it is not asked twice. */
  `CREATE TABLE IF NOT EXISTS film_voice_searches (
     id TEXT PRIMARY KEY,
     project_id TEXT NOT NULL REFERENCES v2_projects(id),
     q TEXT NOT NULL,
     asked TEXT,
     found TEXT,
     why TEXT,
     asked_at INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS film_voice_searches_by_project ON film_voice_searches(project_id, asked_at)`,

  /* An app connected to somebody's Aldershot (src/connect-auth.ts): who the app says it is, the connection the person allowed, and the codes and keys, each kept only as its SHA-256. */
  `CREATE TABLE IF NOT EXISTS oauth_clients (
     id TEXT PRIMARY KEY,
     name TEXT NOT NULL,
     redirect_uris TEXT NOT NULL,
     secret_hash TEXT,
     fetched_at INTEGER,
     created_at INTEGER NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS oauth_grants (
     id TEXT PRIMARY KEY,
     user_id TEXT NOT NULL,
     client_id TEXT NOT NULL,
     client_name TEXT NOT NULL,
     created_at INTEGER NOT NULL,
     last_used_at INTEGER,
     revoked_at INTEGER
   )`,
  `CREATE INDEX IF NOT EXISTS oauth_grants_by_user ON oauth_grants(user_id, created_at)`,
  `CREATE TABLE IF NOT EXISTS oauth_codes (
     code_hash TEXT PRIMARY KEY,
     grant_id TEXT NOT NULL,
     user_id TEXT NOT NULL,
     client_id TEXT NOT NULL,
     redirect_uri TEXT NOT NULL,
     challenge TEXT NOT NULL,
     expires_at INTEGER NOT NULL,
     used_at INTEGER
   )`,
  `CREATE TABLE IF NOT EXISTS oauth_tokens (
     token_hash TEXT PRIMARY KEY,
     grant_id TEXT NOT NULL,
     user_id TEXT NOT NULL,
     kind TEXT NOT NULL,
     expires_at INTEGER NOT NULL,
     used_at INTEGER,
     created_at INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS oauth_tokens_by_grant ON oauth_tokens(grant_id)`,
  /* What a connected app changed, for the person to read in Settings. */
  `CREATE TABLE IF NOT EXISTS connect_log (
     id TEXT PRIMARY KEY,
     user_id TEXT NOT NULL,
     grant_id TEXT NOT NULL,
     tool TEXT NOT NULL,
     says TEXT NOT NULL,
     project_id TEXT,
     at INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS connect_log_by_user ON connect_log(user_id, at)`,

  /*
   * MAIL (src/mail.ts, decision 208): what people write to the site's own
   * addresses, and what is written back. The site's and nobody's account:
   * whoever wrote may have none, and closing one doesn't unsend a letter.
   * A conversation is deleted from the Mail page, with its files.
   */
  `CREATE TABLE IF NOT EXISTS mail_threads (
     id TEXT PRIMARY KEY,
     subject TEXT NOT NULL,
     who_addr TEXT NOT NULL,
     who_name TEXT NOT NULL DEFAULT '',
     to_addr TEXT NOT NULL,
     state TEXT NOT NULL DEFAULT 'open',
     kind TEXT,
     needs_me INTEGER NOT NULL DEFAULT 0,
     unread INTEGER NOT NULL DEFAULT 1,
     last_way TEXT NOT NULL,
     snippet TEXT NOT NULL DEFAULT '',
     last_at INTEGER NOT NULL,
     created_at INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS mail_threads_by_state ON mail_threads(state, last_at)`,
  `CREATE INDEX IF NOT EXISTS mail_threads_by_who ON mail_threads(who_addr, last_at)`,
  `CREATE TABLE IF NOT EXISTS mail_messages (
     id TEXT PRIMARY KEY,
     thread_id TEXT NOT NULL REFERENCES mail_threads(id),
     way TEXT NOT NULL,
     from_addr TEXT NOT NULL,
     from_name TEXT NOT NULL DEFAULT '',
     to_addr TEXT NOT NULL,
     reply_to TEXT,
     subject TEXT NOT NULL DEFAULT '',
     body TEXT NOT NULL DEFAULT '',
     message_id TEXT,
     refs TEXT NOT NULL DEFAULT '',
     proven INTEGER NOT NULL DEFAULT 0,
     raw_key TEXT,
     state TEXT NOT NULL DEFAULT 'in',
     why TEXT,
     once TEXT,
     drafted TEXT,
     sent_on INTEGER NOT NULL DEFAULT 0,
     at INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS mail_messages_by_thread ON mail_messages(thread_id, at)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS mail_messages_once ON mail_messages(once)`,
  `CREATE INDEX IF NOT EXISTS mail_messages_by_message ON mail_messages(message_id)`,
  `CREATE TABLE IF NOT EXISTS mail_files (
     id TEXT PRIMARY KEY,
     message_id TEXT NOT NULL REFERENCES mail_messages(id),
     name TEXT NOT NULL,
     mime TEXT NOT NULL,
     bytes INTEGER NOT NULL,
     r2_key TEXT NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS mail_files_by_message ON mail_files(message_id)`,
  /* The reply Claude has written and nobody has sent: one a conversation, the newest. */
  `CREATE TABLE IF NOT EXISTS mail_drafts (
     thread_id TEXT PRIMARY KEY REFERENCES mail_threads(id),
     for_message TEXT NOT NULL,
     state TEXT NOT NULL,
     body TEXT NOT NULL DEFAULT '',
     why TEXT,
     usd REAL NOT NULL DEFAULT 0,
     at INTEGER NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS mail_settings (k TEXT PRIMARY KEY, v TEXT NOT NULL)`,

  /* A pile of documents, notes and links, sorted into a script (src/pile-store.ts): what was put in, Claude's answer as the numbers it was, and the script as the person left it. */
  `CREATE TABLE IF NOT EXISTS piles (
     id TEXT PRIMARY KEY,
     user_id TEXT NOT NULL,
     project_id TEXT,
     title TEXT NOT NULL,
     docs TEXT NOT NULL,
     sorted TEXT,
     written TEXT,
     scripts TEXT NOT NULL DEFAULT '{}',
     doing TEXT,
     why TEXT,
     usd REAL NOT NULL DEFAULT 0,
     asked_at INTEGER,
     away_at INTEGER,
     created_at INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS piles_by_user ON piles(user_id, created_at)`,

  /* A line half remembered, looked for on the web from one shot (src/said-find.ts): the links kept, or why there are none, and what the search cost on the person's key. */
  `CREATE TABLE IF NOT EXISTS film_said_searches (
     id TEXT PRIMARY KEY,
     project_id TEXT NOT NULL REFERENCES v2_projects(id),
     at TEXT NOT NULL,
     said TEXT NOT NULL,
     who TEXT NOT NULL DEFAULT '',
     found TEXT,
     why TEXT,
     searches INTEGER,
     usd REAL,
     asked_at INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS film_said_searches_by_shot ON film_said_searches(project_id, at, asked_at)`,

  /* Each time a move Claude put in was kept or put back (src/taste.ts, decision 270). */
  `CREATE TABLE IF NOT EXISTS taste (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, project_id TEXT NOT NULL, move TEXT NOT NULL, kept INTEGER NOT NULL, at INTEGER NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS taste_by_user ON taste(user_id, at)`,

  /* How somebody likes their videos (src/own-style.ts): a setting every new one starts with, or a rule in their own words. */
  `CREATE TABLE IF NOT EXISTS own_style (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES v2_users(id),
    key TEXT NOT NULL,
    value TEXT NOT NULL,
    state TEXT NOT NULL,
    seen TEXT,
    created_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS own_style_by_user ON own_style(user_id, created_at)`,
  `CREATE TABLE IF NOT EXISTS film_takes (
     id TEXT PRIMARY KEY,
     project_id TEXT NOT NULL REFERENCES v2_projects(id),
     section TEXT NOT NULL,
     block INTEGER NOT NULL,
     r2_key TEXT NOT NULL,
     dur_ms INTEGER,
     created_at INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS film_takes_by_line ON film_takes(project_id, section, block, created_at)`,

  /*
   * Sketch's drawings of a film's shots (src/film-drawings.ts). A drawing is
   * a design and its words (src/sketch.ts), never a picture: the picture is
   * drawn from these whenever it is shown.
   *
   * EVERY ONE KEPT, the newest in use, like takes. A row is written the
   * moment Fill sends Sketch (`state` 'drawing'), so a shot being drawn is a
   * fact in the database rather than a hope in a queue; the job then makes
   * it 'done' with its drawing or 'failed' with the sentence that says why
   * (invariant 7).
   */
  `CREATE TABLE IF NOT EXISTS film_drawings (
     id TEXT PRIMARY KEY,
     project_id TEXT NOT NULL REFERENCES v2_projects(id),
     section TEXT NOT NULL,
     block INTEGER NOT NULL,
     state TEXT NOT NULL,
     drawing TEXT,
     why TEXT,
     model TEXT,
     created_at INTEGER NOT NULL,
     picture TEXT,
     mime TEXT,
     maker TEXT,
     depth TEXT,
     depth_why TEXT,
     depth_at INTEGER,
     look TEXT
   )`,
  `CREATE INDEX IF NOT EXISTS film_drawings_by_shot ON film_drawings(project_id, section, block, created_at)`,

  /*
   * The film's conversation (src/film-talk.ts, src/film-talk-store.ts): what
   * the person said and what it said back, each with the scene it was about.
   *
   * `pinned` marks something the person said that the conversation kept on
   * its scene as a note; `offer` is the one thing a reply offered to do (JSON),
   * and `done` the line it settled to once answered. Nothing is deleted
   * (invariant 6): an offer answered keeps its row and gains its `done`.
   */
  /* When the film page was last open, so what landed since can be said once (src/film-away.ts). */
  `CREATE TABLE IF NOT EXISTS film_visits (
     project_id TEXT PRIMARY KEY REFERENCES v2_projects(id),
     seen_at INTEGER NOT NULL
   )`,
  /* What a connected chat has changed on a film and nobody has answered yet (src/film-set.ts): the film as it was before the first of it. */
  `CREATE TABLE IF NOT EXISTS film_sets (
     id TEXT PRIMARY KEY,
     project_id TEXT NOT NULL REFERENCES v2_projects(id),
     film TEXT NOT NULL,
     opened_at INTEGER NOT NULL,
     settled_at INTEGER,
     how TEXT
   )`,
  `CREATE INDEX IF NOT EXISTS film_sets_open ON film_sets(project_id, settled_at)`,
  /* What there is for the person to decide about a film, and what they answered (src/turn.ts, src/turn-store.ts): asked by a connected chat, or answered from what the checks found. */
  `CREATE TABLE IF NOT EXISTS film_questions (
     id TEXT PRIMARY KEY,
     project_id TEXT NOT NULL REFERENCES v2_projects(id),
     by_ TEXT NOT NULL,
     key TEXT,
     ask TEXT NOT NULL,
     why TEXT NOT NULL,
     spots TEXT NOT NULL,
     options TEXT NOT NULL,
     pick INTEGER,
     words TEXT,
     answered_at INTEGER,
     script_id TEXT,
     done_at INTEGER,
     told_at INTEGER,
     off_at INTEGER,
     created_at INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS film_questions_by_film ON film_questions(project_id, answered_at)`,
  /* What went wrong, grouped and counted: the site's own error log (src/site-errors.ts). */
  `CREATE TABLE IF NOT EXISTS site_errors (
     fingerprint TEXT PRIMARY KEY,
     where_ TEXT NOT NULL,
     message TEXT NOT NULL,
     stack TEXT,
     path TEXT,
     user_id TEXT,
     count INTEGER NOT NULL,
     first_at INTEGER NOT NULL,
     last_at INTEGER NOT NULL
   )`,
  /* The cut's conversation in words: what was said and the reply, beside its passes (src/cut-chat.ts). */
  `CREATE TABLE IF NOT EXISTS cut_talk (
     id TEXT PRIMARY KEY,
     project_id TEXT NOT NULL REFERENCES v2_projects(id),
     who TEXT NOT NULL,
     text TEXT NOT NULL,
     created_at INTEGER NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS film_talk (
     id TEXT PRIMARY KEY,
     project_id TEXT NOT NULL REFERENCES v2_projects(id),
     who TEXT NOT NULL,
     text TEXT NOT NULL,
     scene TEXT,
     pinned INTEGER NOT NULL DEFAULT 0,
     offer TEXT,
     done TEXT,
     created_at INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS film_talk_by_film ON film_talk(project_id, created_at)`,

  /*
   * A direction Go started (src/film-direction-store.ts): what was said, where
   * it applies, and its steps with the ids of everything they sent — the Scout
   * run, the drawing rows — so where it's up to is read off those, never
   * counted. `done_at` is set once, by the read that finds every step
   * finished, and that read says "Done" in the conversation. `cleared` only
   * hides its list (invariant 6).
   */
  `CREATE TABLE IF NOT EXISTS film_directions (
     id TEXT PRIMARY KEY,
     project_id TEXT NOT NULL REFERENCES v2_projects(id),
     talk_id TEXT,
     text TEXT NOT NULL,
     where_name TEXT NOT NULL,
     steps TEXT NOT NULL,
     cleared INTEGER NOT NULL DEFAULT 0,
     done_at INTEGER,
     created_at INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS film_directions_by_film ON film_directions(project_id, created_at)`,

  /*
   * The film-wide rules (src/film-wide.ts): credits on screen, dissolves,
   * captions. One row per switch, never updated — the newest row for a rule
   * is where it stands, and the rest is its history (invariant 6). `on_`
   * because `on` is a keyword, as in v2_rules.
   */
  `CREATE TABLE IF NOT EXISTS film_wide_rules (
     id TEXT PRIMARY KEY,
     project_id TEXT NOT NULL REFERENCES v2_projects(id),
     rule TEXT NOT NULL,
     on_ INTEGER NOT NULL,
     created_at INTEGER NOT NULL,
     value TEXT
   )`,
  `CREATE INDEX IF NOT EXISTS film_wide_rules_by_film ON film_wide_rules(project_id, created_at)`,

  /*
   * Today's sitting (src/film-sitting.ts): a plan of about twenty minutes'
   * work, made once and kept so it can be ticked off. The newest is the one
   * that stands; "Plan a different one" adds a row, and the old ones stay.
   */
  `CREATE TABLE IF NOT EXISTS film_sittings (
     id TEXT PRIMARY KEY,
     project_id TEXT NOT NULL REFERENCES v2_projects(id),
     items TEXT NOT NULL,
     created_at INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS film_sittings_by_film ON film_sittings(project_id, created_at)`,

  /*
   * A SCENE WATCHED THROUGH (src/film-scenes.ts): the canvas's fifth step,
   * "Play it once, start to finish". A thing that happened, not a thing the
   * film says, so it is a row rather than a rule; every watch is kept.
   */
  `CREATE TABLE IF NOT EXISTS film_watched (
     id TEXT PRIMARY KEY,
     project_id TEXT NOT NULL REFERENCES v2_projects(id),
     section TEXT NOT NULL,
     created_at INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS film_watched_by_film ON film_watched(project_id, section)`,
  /*
   * A FILM'S DOUBTS (src/film-doubts.ts): what someone who doesn't believe
   * the film would say, the claims the person says answer it (as JSON,
   * "section:shot" each) and how they say it stands. Set aside with on_,
   * never deleted.
   */
  `CREATE TABLE IF NOT EXISTS film_doubts (
     id TEXT PRIMARY KEY,
     project_id TEXT NOT NULL REFERENCES v2_projects(id),
     text TEXT NOT NULL,
     stands TEXT NOT NULL,
     claims TEXT NOT NULL DEFAULT '[]',
     on_ INTEGER NOT NULL DEFAULT 1,
     created_at INTEGER NOT NULL,
     updated_at INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS film_doubts_by_film ON film_doubts(project_id, created_at)`,
  /*
   * A FILM'S READ-THROUGH (src/film-review.ts): each time a line is said to
   * be read, or that is taken back, with the words that were on the page.
   * The newest row for a line is how it stands; a line whose words have
   * changed since is unread again.
   */
  `CREATE TABLE IF NOT EXISTS film_reads (
     id TEXT PRIMARY KEY,
     project_id TEXT NOT NULL REFERENCES v2_projects(id),
     section TEXT NOT NULL,
     i INTEGER NOT NULL,
     said TEXT NOT NULL,
     read INTEGER NOT NULL DEFAULT 1,
     created_at INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS film_reads_by_film ON film_reads(project_id, created_at)`,
  /*
   * HOW EACH MOMENT SOUNDS (src/moment-sound.ts): the three measures the
   * research orders by, read off the video's kept sound the first time
   * something asks, against the span they were read for. A cache: every
   * row can be worked out again from the video's sound file.
   */
  `CREATE TABLE IF NOT EXISTS moment_sound (
     moment_id TEXT PRIMARY KEY,
     source_id TEXT NOT NULL,
     start_ms INTEGER NOT NULL,
     end_ms INTEGER NOT NULL,
     loud REAL,
     pitch REAL,
     rate REAL,
     created_at INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS moment_sound_by_source ON moment_sound(source_id)`,
  /*
   * A CUT'S CONFIRMATIONS (src/confirm.ts): the moments the person has
   * said they watched, each against the span that was watched. A moment
   * whose span differs from its row is unconfirmed again.
   */
  `CREATE TABLE IF NOT EXISTS cut_confirms (
     project_id TEXT NOT NULL REFERENCES v2_projects(id),
     moment_id TEXT NOT NULL,
     start_ms INTEGER NOT NULL,
     end_ms INTEGER NOT NULL,
     created_at INTEGER NOT NULL,
     PRIMARY KEY (project_id, moment_id)
   )`,
  /* When a film's To do was last opened: what "new footage" is measured
     from (src/film-clips.ts, footageFits). One row a film, moved forward. */
  `CREATE TABLE IF NOT EXISTS film_fits_seen (
     project_id TEXT PRIMARY KEY REFERENCES v2_projects(id),
     at INTEGER NOT NULL
   )`,

  /* The moment nearest in meaning to each of a film's empty shots, as last looked up (src/film-fits.ts). clip_id NULL: looked, and nothing was near enough. `more`: the next nearest that were also near enough, a JSON list of ids. */
  `CREATE TABLE IF NOT EXISTS film_fits_meant (
     project_id TEXT NOT NULL REFERENCES v2_projects(id),
     shot TEXT NOT NULL,
     said TEXT NOT NULL,
     clip_id TEXT,
     at INTEGER NOT NULL,
     more TEXT,
     PRIMARY KEY (project_id, shot)
   )`,
  /* A section told as one scene (src/scene.ts), as it was written: a row for each, the newest on a section being the one that plays, and `off_at` when it was taken off. `pictures` is where each picture it names is. `made_by` says which sample it is, for the one the app opens. */
  `CREATE TABLE IF NOT EXISTS film_scenes (
     id TEXT PRIMARY KEY,
     project_id TEXT NOT NULL REFERENCES v2_projects(id),
     section TEXT NOT NULL,
     scene TEXT NOT NULL,
     pictures TEXT NOT NULL,
     about TEXT,
     made_by TEXT,
     off_at INTEGER,
     created_at INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS idx_film_scenes_project ON film_scenes(project_id, created_at)`,
  /* A fit the person said is wrong: that moment isn't offered for that shot again (src/film-clips.ts, "Not this"). */
  `CREATE TABLE IF NOT EXISTS film_fit_no (
     project_id TEXT NOT NULL REFERENCES v2_projects(id),
     shot TEXT NOT NULL,
     clip_id TEXT NOT NULL,
     at INTEGER NOT NULL,
     PRIMARY KEY (project_id, shot, clip_id)
   )`,
  /* Whether a film is rendered and kept once a week by the sweep (src/film-keep.ts). No row: it isn't. */
  /* A film's script changed for another (src/film-swap-store.ts): the plan as it was before, and which rules that switched off and on, which is all it takes to put it back. `script` is the words pasted; empty when it was an earlier one put back. */
  `CREATE TABLE IF NOT EXISTS film_scripts (
     id TEXT PRIMARY KEY,
     project_id TEXT NOT NULL REFERENCES v2_projects(id),
     script TEXT NOT NULL,
     was_plan TEXT NOT NULL,
     went_off TEXT NOT NULL,
     came_on TEXT NOT NULL,
     moves TEXT,
     aside TEXT NOT NULL,
     because TEXT,
     created_at INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS film_scripts_by_film ON film_scripts(project_id, created_at)`,
  /* What a clip looks like, by its file and where in it, for putting a film's clips together by place (src/film-place.ts). Empty where there was nothing to see. */
  `CREATE TABLE IF NOT EXISTS clip_places (
     id TEXT PRIMARY KEY,
     user_id TEXT NOT NULL REFERENCES v2_users(id),
     project_id TEXT NOT NULL REFERENCES v2_projects(id),
     r2_key TEXT NOT NULL,
     from_s INTEGER NOT NULL,
     look TEXT NOT NULL,
     created_at INTEGER NOT NULL
   )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS clip_places_by_file ON clip_places(user_id, r2_key, from_s)`,
  /* The moments somebody in a clip is in a clear pose, by its file and where in it, for cutting between two that match (src/film-same-pose.ts). Where the joints are, and nothing of who it is. */
  `CREATE TABLE IF NOT EXISTS clip_poses (
     id TEXT PRIMARY KEY,
     user_id TEXT NOT NULL REFERENCES v2_users(id),
     project_id TEXT NOT NULL REFERENCES v2_projects(id),
     r2_key TEXT NOT NULL,
     from_s INTEGER NOT NULL,
     poses TEXT NOT NULL,
     created_at INTEGER NOT NULL
   )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS clip_poses_by_file ON clip_poses(user_id, r2_key, from_s)`,
  /* A recording of the whole script read in one go, and what came of sorting it onto the lines (src/film-straight-store.ts). */
  /* What has been said of a recording (src/film-redo.ts): that it should be read again and why, by a chat; or that it has been heard and stays, by the person. By the file, so what was said of one is never said of the next. */
  `CREATE TABLE IF NOT EXISTS film_redos (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL,
    r2_key TEXT NOT NULL,
    by_ TEXT NOT NULL,
    why TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    off_at INTEGER
  )`,
  `CREATE INDEX IF NOT EXISTS film_redos_by_film ON film_redos(project_id, r2_key)`,
  /* What was done to the sound of what is in a film (src/film-studio.ts): a recording put through the studio (part is empty), how loud a stretch of a clip is (part is "from-to" in ms), or why it couldn't be. By the file, so a copy of the film has it too. */
  `CREATE TABLE IF NOT EXISTS film_sounds (
    r2_key TEXT NOT NULL,
    part TEXT NOT NULL,
    project_id TEXT NOT NULL,
    studio_key TEXT,
    lufs REAL,
    why TEXT,
    tries INTEGER NOT NULL,
    made INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    even TEXT,
    PRIMARY KEY (r2_key, part)
  )`,
  `CREATE INDEX IF NOT EXISTS film_sounds_by_film ON film_sounds(project_id)`,
  /* Music made out of what somebody says in a clip, by what it was made from (src/film-rant.ts). No file where it couldn't be. */
  `CREATE TABLE IF NOT EXISTS film_rants (
    project_id TEXT NOT NULL REFERENCES v2_projects(id),
    mark TEXT NOT NULL,
    r2_key TEXT,
    why TEXT,
    tries INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    PRIMARY KEY (project_id, mark)
  )`,
  /* What is drawn from scratch for a film, in code (src/film-pieces.ts): for a shot, or for every title, word, name or caption, or the look they share. */
  `CREATE TABLE IF NOT EXISTS film_pieces (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL REFERENCES v2_projects(id),
    for_ TEXT NOT NULL,
    section TEXT,
    block INTEGER,
    name TEXT NOT NULL,
    code TEXT NOT NULL,
    fonts TEXT,
    through INTEGER NOT NULL DEFAULT 0,
    off INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS film_pieces_by_film ON film_pieces(project_id)`,
  /* And what each was drawn into, by everything it was drawn from. No file where it couldn't be, and why. */
  `CREATE TABLE IF NOT EXISTS film_drawn (
    project_id TEXT NOT NULL REFERENCES v2_projects(id),
    mark TEXT NOT NULL,
    r2_key TEXT,
    why TEXT,
    tries INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    PRIMARY KEY (project_id, mark)
  )`,
  `CREATE TABLE IF NOT EXISTS film_straights (
     id TEXT PRIMARY KEY,
     user_id TEXT NOT NULL REFERENCES v2_users(id),
     project_id TEXT NOT NULL REFERENCES v2_projects(id),
     r2_key TEXT NOT NULL,
     done TEXT,
     created_at INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS film_straights_by_film ON film_straights(project_id, created_at)`,
  /* Which shot a film is known by on the Projects page, when the person has chosen one (src/film-face.ts). The newest stands. */
  `CREATE TABLE IF NOT EXISTS film_faces (
     id TEXT PRIMARY KEY,
     project_id TEXT NOT NULL REFERENCES v2_projects(id),
     section TEXT NOT NULL,
     block INTEGER NOT NULL,
     created_at INTEGER NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS film_keep (
     project_id TEXT PRIMARY KEY REFERENCES v2_projects(id),
     keep INTEGER NOT NULL DEFAULT 0,
     at INTEGER NOT NULL
   )`,
  /* A set of rules saved under a name, to start another cut from (src/recipe.ts). `rules` is the rules that travel, as JSON. Taken off the list by deleted_at; never removed. */
  `CREATE TABLE IF NOT EXISTS recipes (
     id TEXT PRIMARY KEY,
     user_id TEXT NOT NULL REFERENCES v2_users(id),
     name TEXT NOT NULL,
     rules TEXT NOT NULL,
     created_at INTEGER NOT NULL,
     updated_at INTEGER NOT NULL,
     deleted_at INTEGER
   )`,
  `CREATE INDEX IF NOT EXISTS recipes_by_user ON recipes(user_id, updated_at)`,
  /* Where a person's finished renders are announced (src/webhook.ts). One address each. `secret` is sealed (src/secretbox.ts). last_*: what the last send came to, in a sentence of ours. */
  `CREATE TABLE IF NOT EXISTS webhooks (
     user_id TEXT PRIMARY KEY REFERENCES v2_users(id),
     url TEXT NOT NULL,
     secret TEXT NOT NULL,
     on_ INTEGER NOT NULL DEFAULT 1,
     changed_at INTEGER NOT NULL,
     last_at INTEGER,
     last_ok INTEGER,
     last_says TEXT
   )`,
  /* A claim Scout's finds proposed (src/revise-store.ts): kept when it is made so it can be taken, and what taking it made. Nothing here is deleted; a proposal never taken is simply not the latest. */
  `CREATE TABLE IF NOT EXISTS revisions (
     id TEXT PRIMARY KEY,
     project_id TEXT NOT NULL REFERENCES v2_projects(id),
     plan_id TEXT NOT NULL REFERENCES plans(id),
     claim TEXT NOT NULL,
     why TEXT NOT NULL,
     keeps TEXT NOT NULL,
     created_at INTEGER NOT NULL,
     accepted_at INTEGER,
     new_plan_id TEXT,
     run_id TEXT
   )`,
  `CREATE INDEX IF NOT EXISTS revisions_by_project ON revisions(project_id, created_at)`,
  /* Where two of a person's videos have the same sound (src/same-sound-store.ts). One row a shared stretch; the two videos in id order, so a pair is written one way round. */
  `CREATE TABLE IF NOT EXISTS same_sound (
     a_source TEXT NOT NULL REFERENCES sources(id),
     b_source TEXT NOT NULL REFERENCES sources(id),
     a_ms INTEGER NOT NULL,
     b_ms INTEGER NOT NULL,
     dur_ms INTEGER NOT NULL,
     user_id TEXT NOT NULL,
     found_at INTEGER NOT NULL,
     PRIMARY KEY (a_source, b_source, a_ms)
   )`,
  `CREATE INDEX IF NOT EXISTS same_sound_by_user ON same_sound(user_id)`,
  /* Whether a person is emailed when newly read footage fits a film, and when they last were (src/arrival-mail.ts). No row: they aren't. */
  `CREATE TABLE IF NOT EXISTS arrival_mail (
     user_id TEXT PRIMARY KEY REFERENCES v2_users(id),
     on_ INTEGER NOT NULL DEFAULT 0,
     changed_at INTEGER NOT NULL,
     sent_at INTEGER
   )`,
  /* A line that looked like a claim and the person said isn't one, with the words it had then (src/film-claim-looks.ts). */
  `CREATE TABLE IF NOT EXISTS film_claim_no (
     project_id TEXT NOT NULL REFERENCES v2_projects(id),
     shot TEXT NOT NULL,
     said TEXT NOT NULL,
     at INTEGER NOT NULL,
     PRIMARY KEY (project_id, shot, said)
   )`,
  /* A line read for a claim said in plain words (src/film-claim-read.ts), with the words it had: its kind, or '' for not a claim. Read once. */
  `CREATE TABLE IF NOT EXISTS film_claim_reads (
     project_id TEXT NOT NULL REFERENCES v2_projects(id),
     shot TEXT NOT NULL,
     said TEXT NOT NULL,
     kind TEXT NOT NULL,
     model TEXT NOT NULL,
     at INTEGER NOT NULL,
     PRIMARY KEY (project_id, shot, said)
   )`,
  /* The home downloader (src/home-fetch.ts): a person's computer, known by the hash of its key, and the finds it is asked to fetch for their films' shots. */
  /* A person's key for an agent they run (src/agent.ts): kept as its SHA-256, one per person. */
  `CREATE TABLE IF NOT EXISTS agent_keys (
     user_id TEXT PRIMARY KEY,
     token_hash TEXT NOT NULL,
     tail TEXT NOT NULL,
     made_at INTEGER NOT NULL,
     seen_at INTEGER
   )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS agent_keys_by_hash ON agent_keys(token_hash)`,
  `CREATE TABLE IF NOT EXISTS home_fetchers (
     user_id TEXT PRIMARY KEY,
     token_hash TEXT NOT NULL,
     tail TEXT NOT NULL,
     made_at INTEGER NOT NULL,
     seen_at INTEGER,
     version TEXT,
     pause_until INTEGER,
     asked TEXT,
     told TEXT,
     one_seen_at INTEGER,
     one_alone INTEGER NOT NULL DEFAULT 0,
     doing TEXT,
     doing_at INTEGER,
     speed TEXT,
     paused INTEGER NOT NULL DEFAULT 0,
     trouble TEXT
   )`,
  `CREATE TABLE IF NOT EXISTS home_fetch_jobs (
     id TEXT PRIMARY KEY,
     user_id TEXT NOT NULL,
     project_id TEXT NOT NULL,
     section TEXT NOT NULL,
     block INTEGER NOT NULL,
     url TEXT NOT NULL,
     from_s REAL,
     to_s REAL,
     at_s REAL NOT NULL,
     channel TEXT,
     title TEXT,
     status TEXT NOT NULL DEFAULT 'queued',
     r2_key TEXT,
     upload_id TEXT,
     parts TEXT,
     bytes INTEGER,
     seconds REAL,
     error TEXT,
     tries INTEGER NOT NULL DEFAULT 0,
     not_before INTEGER,
     created_at INTEGER NOT NULL,
     claimed_at INTEGER,
     done_at INTEGER,
     beat_at INTEGER,
     again_at INTEGER,
     taken_by TEXT,
     UNIQUE (project_id, section, block, url, at_s)
   )`,
  `CREATE INDEX IF NOT EXISTS home_fetch_jobs_by_user ON home_fetch_jobs(user_id, status, created_at)`,
  /* What the home computer is asked to look up for Scout, and what it answered (src/home-look.ts, decision 98). */
  /* What somebody keeps to use again (src/shelf.ts): how it is made, as a script says it, and its files, copied under their own folder. */
  `CREATE TABLE IF NOT EXISTS shelf (
     id TEXT PRIMARY KEY,
     user_id TEXT NOT NULL,
     name TEXT NOT NULL,
     what TEXT NOT NULL DEFAULT '',
     cue TEXT NOT NULL,
     files TEXT NOT NULL,
     created_at INTEGER NOT NULL,
     off INTEGER NOT NULL DEFAULT 0
   )`,
  `CREATE INDEX IF NOT EXISTS shelf_by_user ON shelf(user_id, off, created_at)`,
  /* What a video is: every treatment it has had, newest in force (src/film-treatment.ts). */
  `CREATE TABLE IF NOT EXISTS film_treatments (
     id TEXT PRIMARY KEY,
     project_id TEXT NOT NULL,
     body TEXT NOT NULL,
     why TEXT NOT NULL DEFAULT '',
     made_by TEXT NOT NULL DEFAULT 'claude',
     created_at INTEGER NOT NULL,
     agreed_at INTEGER
   )`,
  `CREATE INDEX IF NOT EXISTS film_treatments_by_film ON film_treatments(project_id, created_at)`,
  /* An address a connected chat sends one file to (src/file-drop.ts). */
  `CREATE TABLE IF NOT EXISTS file_drops (
     token_hash TEXT PRIMARY KEY,
     user_id TEXT NOT NULL,
     project_id TEXT NOT NULL,
     grant_id TEXT NOT NULL,
     goes TEXT NOT NULL,
     section TEXT,
     block INTEGER,
     shot_is TEXT,
     name TEXT NOT NULL DEFAULT '',
     dur_ms INTEGER,
     credit TEXT,
     from_url TEXT,
     until_at INTEGER NOT NULL,
     used_at INTEGER,
     created_at INTEGER NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS home_looks (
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
     claimed_at INTEGER,
     done_at INTEGER,
     taken_by TEXT
   )`,
  `CREATE INDEX IF NOT EXISTS home_looks_by_user ON home_looks(user_id, status, created_at)`,
  `CREATE INDEX IF NOT EXISTS home_looks_by_hunt ON home_looks(hunt_id, kind)`,
  /* One shot, looked for on the person's own computer and key (src/film-hunt-run.ts). */
  `CREATE TABLE IF NOT EXISTS film_hunts (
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
   )`,
  `CREATE INDEX IF NOT EXISTS film_hunts_by_film ON film_hunts(project_id, asked_at)`,

  /* What a film is made from, kept before it has a script and beside it after (src/material.ts, decision 89). */
  `CREATE TABLE IF NOT EXISTS material (
     id TEXT PRIMARY KEY,
     project_id TEXT NOT NULL REFERENCES v2_projects(id),
     user_id TEXT NOT NULL,
     kind TEXT NOT NULL,
     words TEXT NOT NULL DEFAULT '',
     who TEXT,
     note TEXT,
     url TEXT,
     title TEXT,
     from_s REAL,
     to_s REAL,
     part_of TEXT,
     r2_key TEXT,
     mime TEXT,
     created_at INTEGER NOT NULL,
     off_at INTEGER
   )`,
  `CREATE INDEX IF NOT EXISTS material_by_project ON material(project_id, created_at)`,
  `CREATE INDEX IF NOT EXISTS material_by_user ON material(user_id, project_id)`,

  /* A film's music: the person's own track, newest not taken off (src/film-music.ts). */
  `CREATE TABLE IF NOT EXISTS film_music (
     id TEXT PRIMARY KEY,
     project_id TEXT NOT NULL REFERENCES v2_projects(id),
     r2_key TEXT NOT NULL,
     mime TEXT NOT NULL,
     name TEXT,
     dur_ms INTEGER,
     off INTEGER NOT NULL DEFAULT 0,
     created_at INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS film_music_by_film ON film_music(project_id, created_at)`,
  /* Music in layers: a file by the name the script calls it (src/film-layers.ts). */
  `CREATE TABLE IF NOT EXISTS film_layers (
     id TEXT PRIMARY KEY,
     project_id TEXT NOT NULL REFERENCES v2_projects(id),
     name TEXT NOT NULL,
     r2_key TEXT NOT NULL,
     mime TEXT NOT NULL,
     dur_ms INTEGER,
     off INTEGER NOT NULL DEFAULT 0,
     created_at INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS film_layers_by_film ON film_layers(project_id, created_at)`,
  /*
   * A PASTED LINK, CHECKED (src/link-check.ts): what the place it points at
   * says about it — there, gone, or not reached — and the sentence the shot
   * says. Every check kept; the newest per address is the one shown.
   */
  `CREATE TABLE IF NOT EXISTS film_link_checks (
     id TEXT PRIMARY KEY,
     project_id TEXT NOT NULL REFERENCES v2_projects(id),
     url TEXT NOT NULL,
     state TEXT NOT NULL,
     result TEXT NOT NULL,
     created_at INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS film_link_checks_by_film ON film_link_checks(project_id, created_at)`,

  /*
   * An account's own model key (src/own-key.ts). Sealed; only the last four
   * characters are ever shown. A key taken off keeps its row, with the
   * secret wiped and the time it was removed — a credential is not work, so
   * invariant 6 keeps the record and not the key.
   */
  `CREATE TABLE IF NOT EXISTS own_keys (
     id TEXT PRIMARY KEY,
     user_id TEXT NOT NULL REFERENCES v2_users(id),
     provider TEXT NOT NULL,
     key_sealed TEXT NOT NULL,
     tail TEXT NOT NULL,
     per_minute INTEGER,
     created_at INTEGER NOT NULL,
     removed_at INTEGER
   )`,
  `CREATE INDEX IF NOT EXISTS own_keys_by_user ON own_keys(user_id, removed_at, created_at)`,

  /*
   * One beat of a plan.
   *
   * `need` is what the beat wants in the user's terms — "the trade priced in
   * rent, then the admission that the price is embarrassing" — and it is a
   * RETRIEVAL QUERY, not prose for a person. That is the whole shape of this
   * pipeline: the model says what each beat needs, and search decides which
   * footage meets it. The model never names a clip, so it cannot name one
   * that does not exist.
   *
   * `found` is the clip ids retrieval returned, as JSON. Written after the
   * stop, empty before it.
   */
  `CREATE TABLE IF NOT EXISTS plan_beats (
     id TEXT PRIMARY KEY, plan_id TEXT NOT NULL REFERENCES plans(id),
     idx INTEGER NOT NULL,
     role TEXT NOT NULL,
     name TEXT NOT NULL,
     need TEXT NOT NULL,
     kept INTEGER NOT NULL DEFAULT 1,
     found TEXT,
     UNIQUE(plan_id, idx)
   )`,

  /*
   * THE EVAL SET. Human judgements about what backs what.
   *
   * 06-FOOTAGE-SYSTEM.md: "~200 claims over ~10 hours across three kinds of
   * footage, each labelled with the backing utterance or 'none', plus
   * near-miss negatives written on purpose." Every retrieval and threshold
   * choice is tuned against it, every model swap is gated by it, and no
   * vendor number is trusted until it has run on it.
   *
   * It lives in the product's own database rather than a file in the repo
   * because the footage does: a claim is only labellable against the library
   * it was written for, and a labelled set that does not travel with the
   * footage is a set about footage nobody has.
   */
  `CREATE TABLE IF NOT EXISTS eval_claims (
     id TEXT PRIMARY KEY, user_id TEXT NOT NULL,
     text TEXT NOT NULL,
     created_at INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS eval_claims_by_user ON eval_claims(user_id, created_at)`,

  /*
   * One judgement: this moment, against this claim.
   *
   * THREE-WAY, not two. "Related but not enough" is the whole reason the set
   * is worth building — near-miss evidence, the same speaker on the same
   * topic making a different point, is the dominant false positive, and a
   * yes/no set cannot teach a threshold to refuse it.
   *
   * One row per claim and clip, replaced on a second answer: somebody
   * changing their mind is a correction, not a second opinion.
   */
  `CREATE TABLE IF NOT EXISTS eval_labels (
     claim_id TEXT NOT NULL REFERENCES eval_claims(id),
     clip_id TEXT NOT NULL REFERENCES v2_clips(id),
     verdict TEXT NOT NULL,
     created_at INTEGER NOT NULL,
     PRIMARY KEY (claim_id, clip_id)
   )`,

  /*
   * THE SAME JUDGEMENT, BUT WITH WHO MADE IT — and that is a new table
   * rather than a column, because of the line above it.
   *
   * `PRIMARY KEY (claim_id, clip_id)` means one verdict per moment per
   * claim, replaced on a second answer. That was right when a second answer
   * could only be the same person changing their mind, and it is exactly
   * wrong for Phase 0, which asks for "two labellers, agreement recorded":
   * the second labeller silently overwrote the first, and the agreement
   * figure could never be computed because the disagreements were gone.
   *
   * A primary key cannot be altered, and `CREATE TABLE IF NOT EXISTS` over
   * an existing table does nothing at all — so the fix is a table whose key
   * includes the labeller. The old one stays where it is: nothing in this
   * product is deleted, and the eval page reads both, naming the rows that
   * predate labellers rather than pretending they belong to somebody.
   *
   * THE LABELLER IS A NAME, NOT AN ACCOUNT. A claim belongs to the user who
   * wrote it and only they can reach it, so two labellers means two people
   * at one keyboard taking turns — or the same person twice, blind, weeks
   * apart, which measures the same thing and is just as useful.
   */
  `CREATE TABLE IF NOT EXISTS eval_judgements (
     claim_id TEXT NOT NULL REFERENCES eval_claims(id),
     clip_id TEXT NOT NULL REFERENCES v2_clips(id),
     labeller TEXT NOT NULL,
     verdict TEXT NOT NULL,
     created_at INTEGER NOT NULL,
     PRIMARY KEY (claim_id, clip_id, labeller)
   )`,
  `CREATE INDEX IF NOT EXISTS eval_judgements_by_claim ON eval_judgements(claim_id, labeller)`,

  /*
   * WHAT THE JUDGE SAID, beside what the people said.
   *
   * Its own table rather than another labeller in eval_judgements, and the
   * reason is the agreement figure: a machine listed among the labellers
   * would be averaged into "do two people agree about this set", which is a
   * question about the set and not about the model. They are different
   * questions and they must not share a column.
   *
   * KEYED BY VERSION TOO, so a model swap is a new row rather than an
   * overwrite. The convention is that every model call is "gated by the
   * eval set before a model swap" — which cannot be done if the old
   * answers are gone the moment the new model runs.
   */
  `CREATE TABLE IF NOT EXISTS eval_machine (
     claim_id TEXT NOT NULL REFERENCES eval_claims(id),
     clip_id TEXT NOT NULL REFERENCES v2_clips(id),
     version TEXT NOT NULL,
     model TEXT NOT NULL,
     verdict TEXT NOT NULL,
     /* What it said before the structural rule downgraded it, and whether
        that happened — the two together are how you see a judge that
        asserts support it cannot point at. */
     raw TEXT NOT NULL,
     downgraded INTEGER NOT NULL DEFAULT 0,
     /* Whether the model said anything about this moment at all. An
        unanswered one is recorded as unrelated so a short answer cannot
        shrink the set, and that is an inference rather than a verdict.
        NO BACKTICKS IN HERE: these statements are template literals, and
        one around a word ends the string and takes the table with it. */
     answered INTEGER NOT NULL DEFAULT 1,
     /* Rebuilt from our own text on our side of the call, never written by
        the model. See src/judge.ts. */
     line TEXT,
     why TEXT,
     created_at INTEGER NOT NULL,
     PRIMARY KEY (claim_id, clip_id, version)
   )`,
  `CREATE INDEX IF NOT EXISTS eval_machine_by_claim ON eval_machine(claim_id, version)`,

  `CREATE TABLE IF NOT EXISTS renders (
     id TEXT PRIMARY KEY, project_id TEXT REFERENCES v2_projects(id), user_id TEXT NOT NULL,
     kind TEXT NOT NULL,
     format TEXT NOT NULL,
     aspect TEXT NOT NULL DEFAULT '16:9',
     caption_style TEXT, r2_key TEXT, stream_uid TEXT,
     duration_s INTEGER, bytes INTEGER,
     /*
      * HOW LOUD IT CAME OUT, measured on the finished file by the container.
      *
      * Doc 09 asks for this to be checked on every export rather than offered
      * as a fix, so it is measured whether or not the export was enhanced and
      * NULL means "not measured", which loudnessVerdict reports as its own
      * answer rather than as a pass.
      */
     lufs REAL, true_peak REAL,
     state TEXT NOT NULL DEFAULT 'queued',
     error TEXT, created_at INTEGER NOT NULL
   )`,

  /* A short somebody skipped, per cut: a decision about the shortlist, kept
     so the list is as they left it. The row stays and its flag flips when
     the skip is taken back (invariant 6). See src/short-skips.ts. */
  `CREATE TABLE IF NOT EXISTS short_skips (
     project_id TEXT NOT NULL REFERENCES v2_projects(id), block_id TEXT NOT NULL,
     skipped INTEGER NOT NULL DEFAULT 1, at INTEGER NOT NULL,
     PRIMARY KEY (project_id, block_id)
   )`,

  `CREATE TABLE IF NOT EXISTS passes (
     id TEXT PRIMARY KEY, project_id TEXT REFERENCES v2_projects(id), source_id TEXT,
     n INTEGER NOT NULL, instruction TEXT NOT NULL,
     result TEXT NOT NULL,
     model TEXT, tokens_in INTEGER, tokens_out INTEGER,
     created_at INTEGER NOT NULL
   )`,

  `CREATE TABLE IF NOT EXISTS jobs (
     id TEXT PRIMARY KEY, user_id TEXT NOT NULL,
     type TEXT NOT NULL,
     ref_id TEXT, state TEXT NOT NULL DEFAULT 'queued',
     pct INTEGER NOT NULL DEFAULT 0, stage_label TEXT,
     queued_overnight INTEGER NOT NULL DEFAULT 0,
     error TEXT, started_at INTEGER, finished_at INTEGER, created_at INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS jobs_by_user ON jobs(user_id, created_at)`,
  `CREATE INDEX IF NOT EXISTS jobs_by_ref ON jobs(ref_id)`,

  `CREATE TABLE IF NOT EXISTS usage_events (
     id TEXT PRIMARY KEY, user_id TEXT NOT NULL, job_id TEXT, job_type TEXT NOT NULL,
     source_minutes REAL DEFAULT 0,
     cpu_ms INTEGER DEFAULT 0, gpu_ms INTEGER DEFAULT 0,
     tokens_in INTEGER DEFAULT 0, tokens_out INTEGER DEFAULT 0,
     bytes_stored INTEGER DEFAULT 0, bytes_delivered INTEGER DEFAULT 0,
     stream_minutes_stored REAL DEFAULT 0, stream_minutes_delivered REAL DEFAULT 0,
     unit_prices TEXT NOT NULL,
     cost_usd REAL NOT NULL,
     created_at INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS usage_by_user_month ON usage_events(user_id, created_at)`,

  /*
   * MONEY A PERSON HAS ADDED (src/balance.ts), a row each time. `ref` is the
   * payment, and the same payment told to us twice is one row. What is left
   * is worked out from this and the two ledgers, never stored.
   */
  `CREATE TABLE IF NOT EXISTS money_in (
     id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES v2_users(id), usd REAL NOT NULL, ref TEXT NOT NULL UNIQUE, at INTEGER NOT NULL, payment TEXT
   )`,
  `CREATE INDEX IF NOT EXISTS money_in_by_user ON money_in(user_id, at)`,

  /*
   * ONE ROW A MODEL CALL (src/call-ledger.ts): what each text call cost and
   * who paid. user_id is null for the platform's own calls (the canary);
   * paid_by is 'user' when the account's own key paid, and those rows are
   * never counted as ours. neurons is what Workers AI said the call cost,
   * null when it didn't say. Prices snapshotted per row, as usage_events.
   */
  `CREATE TABLE IF NOT EXISTS model_calls (
     id TEXT PRIMARY KEY, user_id TEXT, job_id TEXT,
     work TEXT NOT NULL, model TEXT NOT NULL, provider TEXT NOT NULL, paid_by TEXT NOT NULL,
     tokens_in INTEGER DEFAULT 0, tokens_out INTEGER DEFAULT 0,
     cache_read INTEGER DEFAULT 0, cache_write INTEGER DEFAULT 0,
     neurons REAL,
     unit_prices TEXT NOT NULL,
     cost_usd REAL NOT NULL,
     at INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS model_calls_by_user ON model_calls(user_id, at)`,

  /*
   * Rate-limit counters. Fixed windows, one row per key per window.
   *
   * On D1 rather than the rate-limiting binding because a binding is per-colo,
   * and "how many login emails has this address been sent" has to hold across
   * all of them.
   */
  `CREATE TABLE IF NOT EXISTS rate_limits (
     k TEXT NOT NULL,
     window_start INTEGER NOT NULL,
     hits INTEGER NOT NULL DEFAULT 0,
     PRIMARY KEY (k, window_start)
   )`,

  `CREATE TABLE IF NOT EXISTS trash (
     id TEXT PRIMARY KEY, user_id TEXT NOT NULL, entity TEXT NOT NULL, entity_id TEXT NOT NULL,
     label TEXT NOT NULL, payload TEXT NOT NULL, deleted_at INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS trash_by_user ON trash(user_id, deleted_at)`,

  /*
   * One-time login links. Only the SHA-256 of the token is stored — the token
   * itself exists solely in the email — so a dump of this table cannot be
   * replayed into anyone's account.
   */
  `CREATE TABLE IF NOT EXISTS auth_tokens (
     token_hash TEXT PRIMARY KEY,
     email TEXT NOT NULL,
     expires_at INTEGER NOT NULL,
     created_at INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS auth_tokens_expiry ON auth_tokens(expires_at)`,

  /*
   * Which parts of an in-flight upload have actually landed.
   *
   * This is what makes an upload resumable across sessions rather than only
   * within one: a browser that reloads, crashes, or comes back tomorrow can
   * ask what the server already holds and send only the rest — the same shape
   * as YouTube's resumable protocol, where the client queries the offset
   * instead of remembering it.
   *
   * It also means `complete` reads the part list from here rather than
   * trusting whatever the client happens to have in memory, which is the
   * difference between a resumed upload finishing correctly and finishing
   * short.
   *
   * (source_id, part_number) is the key so concurrent parts cannot race, and
   * re-sending a part simply replaces it.
   */
  `CREATE TABLE IF NOT EXISTS upload_parts (
     source_id TEXT NOT NULL,
     part_number INTEGER NOT NULL,
     etag TEXT NOT NULL,
     bytes INTEGER NOT NULL DEFAULT 0,
     created_at INTEGER NOT NULL,
     PRIMARY KEY (source_id, part_number)
   )`,

  /* The upload's own parameters, so a fresh session can resume without being
     told them again. Cleared when the upload completes or is abandoned. */
  `CREATE TABLE IF NOT EXISTS uploads (
     source_id TEXT PRIMARY KEY,
     user_id TEXT NOT NULL,
     upload_id TEXT NOT NULL,
     part_size INTEGER NOT NULL,
     total_bytes INTEGER,
     filename TEXT,
     /* "direct" = the browser PUTs to R2 with presigned URLs; "worker" = bytes
        stream through us. Recorded because completion differs: a direct
        upload must be completed over the S3 API with the same uploadId that
        issued the part URLs. */
     mode TEXT NOT NULL DEFAULT 'worker',
     created_at INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS uploads_by_user ON uploads(user_id, created_at)`,

  /*
   * ONE ROW PER ITEM OF WORK, which this product did not have.
   *
   * labs/OPERATIONS.md's build order puts this first: "One state row per item
   * — footage file, segment, generated shot, render chunk — with status,
   * attempt, last_error_class, provider, cost_usd, idempotency_key,
   * deadline_at ... A job is complete only when every item is terminal and
   * failed_terminal is zero. Nothing can disappear."
   *
   * A job here has always been ONE row with a percentage on it, so "300
   * processed, 200 didn't" had nowhere to be recorded: the job said 60%, then
   * said ready, and the two hundred were gone. That is invariant 7's silent
   * partial failure, and it is the most expensive kind of bug this product
   * can have because the output looks finished.
   *
   * `idempotency_key` is a CONTENT ADDRESS, not an id — hash(inputs +
   * directive + model + params), the same hash that keys the render cache, so
   * a replay or a duplicate delivery collapses into one stored result. It is
   * UNIQUE for that reason: two rows with one key is the cache miss that
   * costs twice, and a key that collides across different work is the cache
   * hit that answers wrongly.
   *
   * `cost_usd` accumulates across attempts, because per-job cost is the most
   * important number in the business and a retry that cost money and then
   * succeeded cost both.
   */
  `CREATE TABLE IF NOT EXISTS job_items (
     id TEXT PRIMARY KEY,
     job_id TEXT NOT NULL REFERENCES jobs(id),
     kind TEXT NOT NULL,
     status TEXT NOT NULL DEFAULT 'pending',
     attempt INTEGER NOT NULL DEFAULT 0,
     last_error_class TEXT,
     provider TEXT,
     cost_usd REAL NOT NULL DEFAULT 0,
     idempotency_key TEXT NOT NULL UNIQUE,
     deadline_at INTEGER,
     created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS job_items_by_job ON job_items(job_id, status)`,
  /* The reconciler's own query: everything owed, oldest deadline first. A scan
     of every item ever written would get slower every day the product runs. */
  `CREATE INDEX IF NOT EXISTS job_items_owed ON job_items(status, deadline_at)`,

  /*
   * SCOUT: a per-project research run, and what it found.
   *
   * Spec 18 section 2. One thing in it is deliberately NOT as written:
   * Scout's beats are "scout_beats" here, not "beats".
   *
   * WHY. This repo already has two beat tables and they mean different
   * things. "beats" is a cut's blocks — the outcome of applying rules, which
   * invariant 1 says is never the source of truth. "plan_beats" is a plan's
   * beats, keyed to a plan, each carrying a "need" that is a retrieval query
   * against the user's OWN library. Scout's beats are neither: they are
   * keyed to a run on a PROJECT, which may have no plan at all (a project
   * made by attaching footage has none), and each carries a "behaviour" —
   * what a viewer would see in SOMEBODY ELSE'S footage. Writing a behaviour
   * into a column called "need" and a project-scoped row into a
   * plan-scoped table is how the first two beat tables got confused with
   * each other, and that confusion cost a day.
   *
   * The spec's "shared with the plan" promise is kept by plan_beat_id: where
   * a Scout beat came from a plan beat, it says so, and coverage written here
   * can be read back through the link. What it does not do is let a run
   * rewrite a beat the person decided on — invariant 1's spirit, applied to
   * the plan.
   */
  `CREATE TABLE IF NOT EXISTS scout_runs (
     id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES v2_projects(id),
     trigger TEXT NOT NULL,
     brief TEXT,
     status TEXT NOT NULL DEFAULT 'queued',
     stop_reason TEXT,
     rounds INTEGER NOT NULL DEFAULT 0,
     spend_usd REAL NOT NULL DEFAULT 0,
     model_versions_json TEXT,
     created_at INTEGER NOT NULL, finished_at INTEGER
   )`,
  `CREATE INDEX IF NOT EXISTS scout_runs_by_project ON scout_runs(project_id, created_at)`,
  /* The loop (src/loop.ts): a plan's live angles, its own the lead, and where the loop is. Angles are retired, never deleted. */
  `CREATE TABLE IF NOT EXISTS plan_loops (
     plan_id TEXT PRIMARY KEY, round INTEGER NOT NULL DEFAULT 0, quiet INTEGER NOT NULL DEFAULT 0,
     stopped INTEGER NOT NULL DEFAULT 0, left_json TEXT, challenger TEXT, updated_at INTEGER NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS plan_angles (
     id TEXT PRIMARY KEY, plan_id TEXT NOT NULL, idx INTEGER NOT NULL, lead INTEGER NOT NULL DEFAULT 0,
     live INTEGER NOT NULL DEFAULT 1, claim TEXT NOT NULL, take TEXT, beats_json TEXT NOT NULL,
     backed INTEGER NOT NULL, missing INTEGER NOT NULL, band TEXT NOT NULL, why TEXT, created_at INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS plan_angles_by_plan ON plan_angles(plan_id, live)`,
  /* A cut whose search runs again every night (src/scout-night.ts): whether it is on, since when, and its last look. */
  `CREATE TABLE IF NOT EXISTS scout_watch (
     project_id TEXT PRIMARY KEY, user_id TEXT NOT NULL,
     on_ INTEGER NOT NULL DEFAULT 1,
     since INTEGER NOT NULL, last_at INTEGER, last_run_id TEXT
   )`,

  /*
   * "narrow" and "rejected_json" are the decompose step's own honesty, kept
   * on the run rather than thrown away: a brief whose diagnosis was dropped
   * has to be able to say so on the board, or the user is told six searches
   * were run and never told their sentence was not one of them.
   *
   * "counter_gap" is a subject beat with nothing sought against it. It is a
   * marked beat, not a missing one — see src/scout-decompose.ts.
   */
  `CREATE TABLE IF NOT EXISTS scout_beats (
     id TEXT PRIMARY KEY,
     run_id TEXT NOT NULL REFERENCES scout_runs(id),
     project_id TEXT NOT NULL REFERENCES v2_projects(id),
     plan_beat_id TEXT REFERENCES plan_beats(id),
     idx INTEGER NOT NULL,
     role TEXT NOT NULL,
     name TEXT NOT NULL,
     behaviour TEXT NOT NULL,
     inverts TEXT,
     need_min INTEGER NOT NULL DEFAULT 2,
     counter_gap INTEGER NOT NULL DEFAULT 0,
     status TEXT NOT NULL DEFAULT 'gap',
     queries_tried_json TEXT,
     UNIQUE(run_id, idx)
   )`,
  `CREATE INDEX IF NOT EXISTS scout_beats_by_run ON scout_beats(run_id, idx)`,

  /*
   * WHAT WAS TRIED, whether or not it found anything. This table is the
   * diligence log the dispute file exports, and the reason a gap is a result:
   * "sought 6 searches, found 2" is only sayable if the six were written down
   * at the time. A search row with results_n 0 is the point, not a failure.
   *
   * quota_units is what the call cost against the adapter's daily cap — 100
   * search.list calls a day per YouTube project, and a run that quietly spent
   * them is a run that breaks the next twenty.
   */
  `CREATE TABLE IF NOT EXISTS scout_searches (
     id TEXT PRIMARY KEY,
     run_id TEXT NOT NULL REFERENCES scout_runs(id),
     beat_id TEXT REFERENCES scout_beats(id),
     family TEXT NOT NULL,
     adapter TEXT NOT NULL,
     query TEXT NOT NULL,
     hyde TEXT,
     issued_at INTEGER NOT NULL,
     results_n INTEGER NOT NULL DEFAULT 0,
     new_verified_n INTEGER NOT NULL DEFAULT 0,
     quota_units INTEGER NOT NULL DEFAULT 0,
     cost_usd REAL NOT NULL DEFAULT 0,
     outcome TEXT NOT NULL DEFAULT 'ok',
     fail_reason TEXT
   )`,
  `CREATE INDEX IF NOT EXISTS scout_searches_by_run ON scout_searches(run_id, issued_at)`,

  /*
   * WHICH FAMILY OF QUERIES FOUND WHICH SOURCE — one row per (source, family).
   *
   * scout_sources keeps a source once however many searches return it, which
   * is right for triage and wrong for one thing: the stopping rule's
   * cross-check reads how much the direct and the crowd queries OVERLAP, and
   * a second family's find of a source already stored is exactly that
   * overlap. It was dropped on the way in, so the cross-check was fed
   * zeroes (12-DEFERRED.md, 28 Oct). Keyed by what a search returns — the
   * adapter and its own id — because that is all a search knows of a source
   * before it is stored.
   */
  `CREATE TABLE IF NOT EXISTS scout_source_families (
     run_id TEXT NOT NULL REFERENCES scout_runs(id),
     adapter TEXT NOT NULL,
     external_id TEXT NOT NULL,
     family TEXT NOT NULL,
     first_at INTEGER NOT NULL,
     PRIMARY KEY (run_id, adapter, external_id, family)
   )`,

  /*
   * A source EXAMINED, not a source owned. Nothing audiovisual is stored
   * here: an id, a URL, metadata, and whether a transcript was readable.
   * Invariant 9.
   *
   * expires_at is the 30-day metadata refresh. YouTube's terms require it and
   * a row older than that is a claim about a video that may no longer exist.
   */
  `CREATE TABLE IF NOT EXISTS scout_sources (
     id TEXT PRIMARY KEY,
     run_id TEXT NOT NULL REFERENCES scout_runs(id),
     adapter TEXT NOT NULL,
     external_id TEXT NOT NULL,
     url TEXT NOT NULL,
     title TEXT,
     channel TEXT,
     published_at INTEGER,
     duration_s INTEGER,
     kind TEXT,
     transcript TEXT NOT NULL DEFAULT 'none',
     /*
      * WHERE THE WORDS ARE, for a source that published some.
      *
      * The transcript column above is a STATE — native, transcribed, none —
      * and the scan phase needs an address, not a state. Without it the run
      * knew a podcast episode had a readable transcript and had no way to
      * reach it, which is most of why the scan phase has never run. Null for
      * every adapter that publishes none, which is all of them but one.
      */
     transcript_url TEXT,
     licence TEXT,
     triage_score REAL,
     scanned INTEGER NOT NULL DEFAULT 0,
     yield_n INTEGER NOT NULL DEFAULT 0,
     dead_end INTEGER NOT NULL DEFAULT 0,
     fetched_at INTEGER NOT NULL, expires_at INTEGER,
     UNIQUE(run_id, adapter, external_id)
   )`,
  `CREATE INDEX IF NOT EXISTS scout_sources_by_run ON scout_sources(run_id, triage_score)`,

  /*
   * THE LEDGER: one row per find, and the receipt for it.
   *
   * t_start_s and t_end_s DERIVE FROM word_span_json — invariant 2 and the
   * timing contract in src/align.ts. A model never typed either of them. A
   * row whose verify is not "verified" is a ghost: shown, marked, and never
   * usable as proof.
   *
   * context_before and context_after are plus or minus ninety seconds either
   * side, stored at find time. A quote that is accurate and unfair is still
   * unfair, and the only moment the surrounding words are cheap to keep is
   * the moment the window was already open.
   */
  /*
   * DOCUMENTS — invariant 8's second tier, which had no supply.
   *
   * "own footage → user's documents → open world → generated", and nothing
   * in the product took a PDF or a photograph, so `documents` was a source
   * the framework ranked and nobody could fill.
   *
   * SMALL FILES, STRAIGHT THROUGH. The video path is multipart because a
   * video is gigabytes; a scan of a letter is kilobytes and a second route
   * sized for it is simpler than making it pretend to be a video.
   *
   * `note` IS WHAT MAKES IT PROOF. Doc 08 wants "the proof itself — the
   * document with its line marked", and nothing here can read a PDF to find
   * the line. The maker marks it: they say what the document shows, in their
   * own words, and that sentence is what a line is matched against and what
   * the receipt records them having asserted. Invariant 10 — the user's own
   * words win where they exist. A document with no note is still a document
   * and is NOT probative, so it cannot carry an EVIDENCE line: "with its
   * line marked" is the half that would be missing.
   *
   * Nothing is deleted (invariant 6): `removed_at` hides one from the offer
   * and the file and the row stay.
   */
  `CREATE TABLE IF NOT EXISTS documents (
     id TEXT PRIMARY KEY,
     user_id TEXT NOT NULL REFERENCES v2_users(id),
     title TEXT NOT NULL,
     /* What it shows, in the maker's words. Null until they say. */
     note TEXT,
     filename TEXT,
     media_type TEXT NOT NULL,
     r2_key TEXT NOT NULL,
     bytes INTEGER NOT NULL,
     removed_at INTEGER,
     created_at INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS documents_by_user ON documents(user_id, removed_at, created_at)`,

  /*
   * POOL HEALTH — the breaker's state, as a row rather than a counter.
   *
   * A Worker is stateless per request and there is no isolate to hold a
   * count in; a module-level variable would count one isolate's failures and
   * route the whole account on them.
   *
   * `last_says` is here because invariant 3 asks for the reason rather than
   * the score: a person shown that a pool is shut is owed the sentence that
   * shut it, not a number. One row per pool, for ever — there are three.
   */
  /*
   * CONTENT-ADDRESSED CALL CACHE — invariant 5, where it still leaked.
   *
   * "Footage is read and charged once; editing is free." Transcription obeyed
   * that and model calls did not: re-run a pass over the same transcript with
   * the same brief and the same model and the whole thing was paid for again.
   *
   * The key is a hash of everything that decides the answer — model, effort,
   * temperature, prompt version, system, user, schema — so a changed prompt
   * evicts itself rather than serving answers to the old question.
   *
   * ONLY DETERMINISTIC CALLS LAND HERE. A capability left sampled (`direct`,
   * `name`) writes prose, and a cache over it would freeze the first draft
   * and make "try again" a lie. See src/call-cache.ts' `cacheable`, which
   * reads that off the temperature rather than taking anyone's word.
   *
   * `hits` is kept because what caching saved is a number the owner's cost
   * view should be able to show, not a belief.
   */
  `CREATE TABLE IF NOT EXISTS call_cache (
     key TEXT PRIMARY KEY,
     capability TEXT NOT NULL,
     model TEXT NOT NULL,
     prompt_version TEXT NOT NULL,
     body TEXT NOT NULL,
     hits INTEGER NOT NULL DEFAULT 0,
     created_at INTEGER NOT NULL
   )`,
  /* The sweep's lookup: oldest first, so a month of rows goes in age order. */
  `CREATE INDEX IF NOT EXISTS call_cache_by_age ON call_cache(created_at)`,

  /*
   * CANARY RUNS — one synthetic judgement a sweep, with the right answer
   * known in advance.
   *
   * Phase 8's canaries. A load-bearing capability can break in ways nothing
   * else notices, and the first person to find out should not be somebody
   * making a receipt.
   *
   * `verdict` has three values and they mean different things: `down` is the
   * call not coming back, `wrong` is it coming back with the wrong answer.
   * The second is worse and quieter, which is why this is not a liveness
   * probe. An append-only log, because what matters is the shape over a day
   * rather than the latest row.
   */
  `CREATE TABLE IF NOT EXISTS canary_runs (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     at INTEGER NOT NULL,
     verdict TEXT NOT NULL,
     says TEXT NOT NULL,
     model TEXT,
     ms INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS canary_runs_by_time ON canary_runs(at)`,

  `CREATE TABLE IF NOT EXISTS pool_health (
     pool TEXT PRIMARY KEY,
     failures INTEGER NOT NULL DEFAULT 0,
     window_started_at INTEGER NOT NULL DEFAULT 0,
     /* Null means the pool is open for business. */
     opened_at INTEGER,
     last_says TEXT,
     last_at INTEGER NOT NULL
   )`,

  `CREATE TABLE IF NOT EXISTS scout_ledger (
     id TEXT PRIMARY KEY,
     run_id TEXT NOT NULL REFERENCES scout_runs(id),
     beat_id TEXT REFERENCES scout_beats(id),
     role TEXT NOT NULL,
     source_id TEXT NOT NULL REFERENCES scout_sources(id),
     quote_exact TEXT NOT NULL,
     quote_norm TEXT NOT NULL,
     word_span_json TEXT NOT NULL,
     t_start_s REAL NOT NULL, t_end_s REAL NOT NULL,
     context_before TEXT, context_after TEXT,
     found_by_family TEXT,
     verify TEXT NOT NULL DEFAULT 'rejected',
     match_score REAL,
     crowd_signals_n INTEGER NOT NULL DEFAULT 0,
     original_of TEXT REFERENCES scout_ledger(id),
     is_compilation_only INTEGER NOT NULL DEFAULT 0,
     model_version TEXT,
     /*
      * WHEN THE VERIFIER LOOKED, and null when it has not.
      *
      * Every row is written by the scan with verify 'rejected', because
      * nothing has checked it and 'rejected' is the only verdict nobody has
      * asserted. That made a checked-and-genuinely-rejected row
      * indistinguishable from an unchecked one, so the verify phase would
      * have re-read the same hallucination every round for ever.
      *
      * A timestamp rather than a boolean: the rejection rate is per model
      * and prompt version and WHEN it was measured is half of what makes
      * two rates comparable.
      */
     verified_at INTEGER,
     /* Its place in its beat's order once the run has stopped looking, 1 the strongest, and the line that says why. */
     rank INTEGER, rank_why TEXT,
     created_at INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS scout_ledger_by_beat ON scout_ledger(beat_id, verify)`,
  /* The verify phase's own lookup lives in ADDED_INDEXES, not here: this
     batch runs before the ALTERs, so an index over `verified_at` would be
     asked for before the column exists on any database that already has
     the table. */

  /*
   * WHAT A ROUND'S FINDS POINTED AT, and the record that stops a run going in
   * a circle.
   *
   * src/scout-snowball.ts derives a round's next questions from what was
   * verified, and takes `alreadySeeded` for a stated reason: "without this a
   * run derives the same phrase every round, searches it, finds the rows it
   * came from, and spends the budget going in a circle." That set has to
   * survive the message that carried the round — a redelivery would otherwise
   * re-raise every seed and pay for every query a second time.
   *
   * It is also the only record of WHY a round asked what it asked. The
   * diligence log lists the queries; this says what each one was chasing.
   *
   * UNIQUE on (run_id, kind, value) with INSERT OR IGNORE: raising the same
   * seed twice is the condition this table exists to prevent, so the database
   * refuses it rather than trusting the caller to check first.
   */
  `CREATE TABLE IF NOT EXISTS scout_seeds (
     id TEXT PRIMARY KEY,
     run_id TEXT NOT NULL REFERENCES scout_runs(id),
     round INTEGER NOT NULL,
     kind TEXT NOT NULL,
     value TEXT NOT NULL,
     support INTEGER NOT NULL,
     why TEXT NOT NULL,
     queries_n INTEGER NOT NULL,
     created_at INTEGER NOT NULL,
     UNIQUE(run_id, kind, value)
   )`,
  `CREATE INDEX IF NOT EXISTS scout_seeds_by_run ON scout_seeds(run_id, round)`,

  /*
   * Where fans already indexed the moment. lag_corrected_t_s is the comment
   * timestamp moved to where the thing actually is: a viewer types the time
   * they noticed, which is after it happened.
   */
  `CREATE TABLE IF NOT EXISTS scout_crowd (
     id TEXT PRIMARY KEY,
     source_id TEXT NOT NULL REFERENCES scout_sources(id),
     kind TEXT NOT NULL,
     t_s REAL,
     lag_corrected_t_s REAL,
     weight REAL NOT NULL DEFAULT 1,
     text TEXT
   )`,
  `CREATE INDEX IF NOT EXISTS scout_crowd_by_source ON scout_crowd(source_id, lag_corrected_t_s)`,

  /*
   * A MISSION is the only way platform media enters: the user fetches it
   * themselves, and the product matches what came back to the quote it was
   * supposed to be. "how" says which — auto for an open licence, capture or
   * upload for the user's own hands.
   */
  `CREATE TABLE IF NOT EXISTS scout_missions (
     id TEXT PRIMARY KEY,
     project_id TEXT NOT NULL REFERENCES v2_projects(id),
     ledger_id TEXT NOT NULL REFERENCES scout_ledger(id),
     in_s REAL NOT NULL, out_s REAL NOT NULL,
     quote TEXT NOT NULL,
     url_at_in TEXT,
     state TEXT NOT NULL DEFAULT 'scouted',
     how TEXT,
     verdict TEXT,
     coverage REAL,
     offset_s REAL,
     fail_reason TEXT,
     created_at INTEGER NOT NULL, expires_at INTEGER
   )`,
  `CREATE INDEX IF NOT EXISTS scout_missions_by_project ON scout_missions(project_id, state)`,
  /*
   * ONE MISSION PER MOMENT PER CUT.
   *
   * A unique INDEX rather than a UNIQUE on the table, because the table may
   * already exist where this runs and a constraint added to a CREATE TABLE
   * IF NOT EXISTS silently does not arrive. The index is also what the
   * upsert in scout-external.ts conflicts on: attaching the same external
   * moment twice re-opens the mission rather than making a second one, which
   * is what keeps the ghost count honest when /api/begin is pressed twice.
   */
  `CREATE UNIQUE INDEX IF NOT EXISTS scout_missions_one_per_cut ON scout_missions(project_id, ledger_id)`,

  /*
   * The credit line, and the chain back through a reupload to the original.
   * "removed" rather than a delete, because nothing here is deleted: a
   * source that vanished keeps its row and says it vanished.
   */
  /*
   * A RECEIPTS PAGE, PUBLISHED FOR THE AUDIENCE.
   *
   * Doc 09: "The evidence ledger is also a receipts page published with the
   * video... 'The edit you can interrogate' is a promise to the audience, not
   * just the maker." Everything else this product exports is read by the
   * person who made the cut; this one is read by strangers, from a link in a
   * video description.
   *
   * So it is the only thing here that is PUBLIC, and therefore the only thing
   * that must be an explicit act. A page nobody asked to publish would put
   * somebody's footage in front of the world because they pressed Export.
   *
   * `revoked_at` rather than a delete, because invariant 6 holds here too and
   * because the two facts differ: a page that was never published and a page
   * somebody took down are different, and only the second needs the link to
   * stop working while the record of it having existed stays.
   */
  `CREATE TABLE IF NOT EXISTS receipt_pages (
     project_id TEXT PRIMARY KEY REFERENCES v2_projects(id),
     user_id TEXT NOT NULL,
     token TEXT NOT NULL,
     published_at INTEGER NOT NULL,
     revoked_at INTEGER
   )`,
  /* The token is how a stranger finds the page, so it is the lookup and it
     has to be unique across every project. */
  `CREATE UNIQUE INDEX IF NOT EXISTS receipt_pages_by_token ON receipt_pages(token)`,

  /*
   * PODCASTS YOU ADD (src/podcast-feeds.ts): a show's feed, its newest
   * episodes that publish a transcript, and those transcripts as lines a
   * person can search. The audio is never downloaded.
   */
  `CREATE TABLE IF NOT EXISTS podcast_feeds (
     id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES v2_users(id), feed_url TEXT NOT NULL,
     title TEXT NOT NULL, added_at INTEGER NOT NULL, read_at INTEGER,
     skipped INTEGER NOT NULL DEFAULT 0,
     UNIQUE(user_id, feed_url)
   )`,
  `CREATE TABLE IF NOT EXISTS podcast_episodes (
     id TEXT PRIMARY KEY, feed_id TEXT NOT NULL REFERENCES podcast_feeds(id), user_id TEXT NOT NULL,
     guid TEXT NOT NULL, title TEXT NOT NULL, channel TEXT, page_url TEXT NOT NULL, audio_url TEXT,
     transcript_url TEXT NOT NULL, published_at INTEGER, duration_s INTEGER, read_at INTEGER NOT NULL,
     UNIQUE(feed_id, guid)
   )`,
  `CREATE TABLE IF NOT EXISTS podcast_lines (
     id TEXT PRIMARY KEY, episode_id TEXT NOT NULL REFERENCES podcast_episodes(id), user_id TEXT NOT NULL,
     t_start_s REAL NOT NULL, t_end_s REAL NOT NULL, text TEXT NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS podcast_lines_by_user ON podcast_lines(user_id)`,

  /*
   * THE SHARED INDEX (src/quote-index.ts): pointers to public sources, keyed
   * by hashed five-word stretches of quotes a verifier has checked there.
   * Shared across everyone, so it holds nothing about anyone: no user, no
   * project, no brief, no run — the twelfth-deferred line's "never briefs,
   * conclusions or which entity a user is investigating". A copy found by
   * anybody is traced from it to where the words were first said.
   */
  `CREATE TABLE IF NOT EXISTS quote_pointers (
     id TEXT PRIMARY KEY,
     adapter TEXT NOT NULL, external_id TEXT NOT NULL, url TEXT NOT NULL,
     t_start_s REAL NOT NULL, channel TEXT, title TEXT, published_at INTEGER,
     words_n INTEGER NOT NULL, first_seen INTEGER NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS quote_index (
     shingle TEXT NOT NULL, pointer_id TEXT NOT NULL REFERENCES quote_pointers(id),
     PRIMARY KEY (shingle, pointer_id)
   )`,
  /* A find traced through the shared index rather than to a row of its own run. */
  `CREATE TABLE IF NOT EXISTS scout_traces (
     ledger_id TEXT PRIMARY KEY REFERENCES scout_ledger(id),
     pointer_id TEXT NOT NULL REFERENCES quote_pointers(id),
     matched_at INTEGER NOT NULL
   )`,

  `CREATE TABLE IF NOT EXISTS scout_attributions (
     id TEXT PRIMARY KEY,
     ledger_id TEXT NOT NULL REFERENCES scout_ledger(id),
     credit_text TEXT NOT NULL,
     url TEXT,
     platform TEXT,
     date INTEGER,
     chain_parent TEXT REFERENCES scout_attributions(id),
     removed INTEGER NOT NULL DEFAULT 0
   )`,

  /*
   * THE LEXICON PERSISTS ACROSS PROJECTS, which is the one piece of Scout
   * that gets better the more he is used. The community's own words for a
   * thing — a nickname, a catchphrase, the name of a compilation — are what
   * the "vocab" query family is made of, and they are not guessable. Learning
   * them once and keeping them is why the second run on a subject costs less
   * and finds more.
   *
   * Scoped to a user, not to a run or a project. first_seen is kept so a term
   * that stopped being used can be aged out rather than searched forever.
   */
  `CREATE TABLE IF NOT EXISTS scout_lexicon (
     id TEXT PRIMARY KEY,
     user_id TEXT NOT NULL REFERENCES v2_users(id),
     entity TEXT NOT NULL,
     term TEXT NOT NULL,
     kind TEXT NOT NULL,
     source_count INTEGER NOT NULL DEFAULT 1,
     first_seen INTEGER NOT NULL, last_seen INTEGER NOT NULL,
     UNIQUE(user_id, entity, term)
   )`,
  `CREATE INDEX IF NOT EXISTS scout_lexicon_by_entity ON scout_lexicon(user_id, entity, source_count)`,

];

/**
 * Columns added after the fact. SQLite has no `ADD COLUMN IF NOT EXISTS`, so
 * each one checks PRAGMA table_info first — the same pattern the rest of this
 * project uses for lazy migrations.
 */
const ADDED_COLUMNS: Array<{ table: string; column: string; ddl: string }> = [
  /* Imported footage: which connection it came through, its key over there,
     and when it was SHOT — which is the one fact an import cannot recover
     later and the thing `time` ordering and Story sort by. */
  { table: "sources", column: "connection_id", ddl: "ALTER TABLE sources ADD COLUMN connection_id TEXT" },
  { table: "sources", column: "foreign_id", ddl: "ALTER TABLE sources ADD COLUMN foreign_id TEXT" },
  { table: "sources", column: "recorded_at", ddl: "ALTER TABLE sources ADD COLUMN recorded_at INTEGER" },
  /* Footage the home downloader fetched for a mission (src/home-fetch.ts): a stretch of a video, so where in it the stretch starts, and the page it came from. */
  { table: "sources", column: "starts_at_s", ddl: "ALTER TABLE sources ADD COLUMN starts_at_s REAL" },
  { table: "sources", column: "fetched_from", ddl: "ALTER TABLE sources ADD COLUMN fetched_from TEXT" },
  /* Which door of the room's box a video came in by (src/door-run.ts): 'shorts', then 'shorts:<project>', then 'shown'. */
  { table: "sources", column: "door", ddl: "ALTER TABLE sources ADD COLUMN door TEXT" },
  /* Recorded here (decision 217): "camera" or "screen"; and for a screen, the places things happened in and when (src/screen-zoom.ts). */
  { table: "sources", column: "recorded", ddl: "ALTER TABLE sources ADD COLUMN recorded TEXT" },
  { table: "sources", column: "screen", ddl: "ALTER TABLE sources ADD COLUMN screen TEXT" },
  /* A way from one shot into the next: how much of each it takes. Several shots it is the same thing on. And the places it is handed the shapes of (src/film-pieces.ts). */
  { table: "film_pieces", column: "span", ddl: "ALTER TABLE film_pieces ADD COLUMN span TEXT" },
  { table: "film_pieces", column: "series", ddl: "ALTER TABLE film_pieces ADD COLUMN series TEXT" },
  { table: "film_pieces", column: "places", ddl: "ALTER TABLE film_pieces ADD COLUMN places TEXT" },
  /* A recorded line turned up or down by the person, in dB, over what Studio sound does (src/film-takes.ts). */
  { table: "film_takes", column: "turned", ddl: "ALTER TABLE film_takes ADD COLUMN turned INTEGER" },
  /* The person, filmed while they recorded this screen (src/screen-me.ts): which video of theirs that is, and how many milliseconds after the screen it began. */
  { table: "sources", column: "me_id", ddl: "ALTER TABLE sources ADD COLUMN me_id TEXT" },
  { table: "sources", column: "me_late", ddl: "ALTER TABLE sources ADD COLUMN me_late INTEGER" },
  /* And which mission a fetch was for. Added, because the table was live a day before it was needed. */
  { table: "home_fetch_jobs", column: "mission_id", ddl: "ALTER TABLE home_fetch_jobs ADD COLUMN mission_id TEXT" },
  /*
   * THE MOMENT'S ADDRESS, independent of its timing.
   *
   * start_ms and end_ms are where the moment is according to a RECOGNISER,
   * accurate to about a tenth of a second (src/align.ts). Forced alignment
   * will move those numbers — that is what it is for — and a moment pinned to
   * them would move with them, or worse, stay still while the audio did not.
   *
   * A word span survives it, because re-aligning changes WHEN a word is and
   * never WHICH word it is. Null for a moment whose source has no word
   * timings: a transcript that failed, or one stored before they were kept.
   * The milliseconds remain the fallback and remain correct.
   */
  /*
   * WHAT THE CUT SAID IT WOULD ADD UP TO, beside what the file measured.
   *
   * duration_s is the finished file, measured by the container, and that is
   * the right value for a row that describes a video somebody can play. But
   * it was written as `measuredS || edl.durationMs/1000`, so an unmeasured
   * export and an export that came out exactly as promised were the same row,
   * and an export that came out forty seconds short was a correctly described
   * video nobody was told had changed. Keeping the promise too is what makes
   * the difference a fact rather than a log line. See src/length.ts.
   */
  { table: "renders", column: "promised_s", ddl: "ALTER TABLE renders ADD COLUMN promised_s INTEGER" },
  { table: "v2_clips", column: "start_word", ddl: "ALTER TABLE v2_clips ADD COLUMN start_word INTEGER" },
  { table: "film_fits_meant", column: "more", ddl: "ALTER TABLE film_fits_meant ADD COLUMN more TEXT" },
  { table: "v2_clips", column: "end_word", ddl: "ALTER TABLE v2_clips ADD COLUMN end_word INTEGER" },

  /*
   * WHERE THIS SOURCE'S WORD TIMINGS CAME FROM.
   *
   * src/align.ts said, for several commits, that "everything is `recogniser`
   * until forced alignment exists — there is no column for it yet and
   * inventing one that is always the same value would be a schema change
   * that records nothing". Forced alignment exists now, so the column does.
   *
   * Null reads as `recogniser`, which is what every row written before this
   * actually is. It is not backfilled: a value written by a migration would
   * be a claim that the alignment ran, and it did not.
   */
  /*
   * HOW MANY OF A BEAT'S MOMENTS BACK IT, which is what thin means now.
   *
   * Null when nobody checked — the judge was not run, or its call failed —
   * and then the count of results is all there is to go on. A zero written
   * there would mark a beat as a hole because a model call did not answer,
   * and send somebody to reshoot footage they already have.
   *
   * An added column rather than part of the CREATE, like every other
   * column added after the fact: CREATE TABLE IF NOT EXISTS over an
   * existing table does nothing at all, so a column written there reaches
   * new databases only.
   */
  { table: "plan_beats", column: "backed", ddl: "ALTER TABLE plan_beats ADD COLUMN backed INTEGER" },

  /*
   * WHOSE SENTENCE THIS BEAT IS.
   *
   * Null for every beat a model drafted, 1 for one the person wrote. Two
   * things in this repo already need to know the difference and neither can
   * ask.
   *
   * Invariant 10's second half is "the user's own words win where they
   * exist", which a re-draft cannot honour without knowing which words were
   * theirs. And scout-decompose.ts's DecomposeInput.existing is documented as
   * "What is already in the plan. Scout keeps these; it does not rewrite
   * them" — a promise about rows it has no way to identify.
   *
   * Null rather than 0 for the old rows, and not backfilled: a beat written
   * before anybody could write one was a model's, and falsy is the honest
   * reading of a column that did not exist when the row was made.
   */
  { table: "plan_beats", column: "by_user", ddl: "ALTER TABLE plan_beats ADD COLUMN by_user INTEGER" },

  /*
   * WHAT A RECORDED TAKE TURNED OUT TO BE.
   *
   * `dur_ms` came from an x-duration-ms header — a number the BROWSER sent
   * about a file the server had not looked at — and a cut built on it is a
   * cut whose length is whatever the client said. These are measured from
   * the take's own word timings instead.
   *
   * `take_verdict` is whether it reads the line that was written. A forced
   * aligner cannot refuse, so it will place a script over a recording of
   * something else entirely; the score is the only honest signal that
   * happened, and this is the verdict it produced. Null until a take has
   * been aligned, which is not the same as a take that failed.
   */
  { table: "beats", column: "take_verdict", ddl: "ALTER TABLE beats ADD COLUMN take_verdict TEXT" },
  { table: "beats", column: "take_reason", ddl: "ALTER TABLE beats ADD COLUMN take_reason TEXT" },
  /* Word timings for the take, same shape as a segment's: seconds, because
     that is what every other stored word list in this product uses. */
  { table: "beats", column: "take_words", ddl: "ALTER TABLE beats ADD COLUMN take_words TEXT" },
  /*
   * A GENERATED PICTURE A PERSON PUT OVER A CLAIM, as a depiction (decision
   * 26). Stored at the insert because that is the only moment anything knows
   * which line the beat was placed against — the move is classified there
   * and nowhere downstream — and the label it decides is the one thing that
   * must not be left off. 1, or null.
   */
  { table: "beats", column: "over_claim", ddl: "ALTER TABLE beats ADD COLUMN over_claim INTEGER" },

  { table: "sources", column: "timing_source", ddl: "ALTER TABLE sources ADD COLUMN timing_source TEXT" },
  /* When it ran. Null while it has never been tried; a source whose
     alignment failed keeps a null here and a recogniser timing, which is the
     state the retry looks for. */
  { table: "sources", column: "aligned_at", ddl: "ALTER TABLE sources ADD COLUMN aligned_at INTEGER" },

  /*
   * When this clip was written into the meaning index, or null if it never
   * was. A backfill reads this to know what is left to do, so the work is
   * resumable and a library of thousands does not restart from the top every
   * run. See src/embeddings.ts.
   */
  { table: "v2_clips", column: "embedded_at", ddl: "ALTER TABLE v2_clips ADD COLUMN embedded_at INTEGER" },

  /*
   * WHAT THIS PROJECT WAS ATTACHED TO, as a JSON array of source ids.
   *
   * A cut assembled from the library drew on ALL of it, which is right for
   * "three minutes on whatever I have" and wrong for "tighten this" — the
   * moment somebody points at two videos, the rules have to apply to those
   * two and nothing else, or the cut quietly fills up with footage they did
   * not choose.
   *
   * On the project rather than a join table because it is one short list that
   * is always read whole, written once at assembly, and meaningless without
   * the project. source_id stays what it is — a cut that belongs to ONE video
   * — and this is the many-video answer beside it. Null means the whole
   * library, which is what every project made before this column existed did.
   */
  { table: "v2_projects", column: "scope", ddl: "ALTER TABLE v2_projects ADD COLUMN scope TEXT" },

  /*
   * NARROWING A CUT TO ONE OF ITS VIDEOS, reversibly.
   *
   * The prototype's Footage tab offers "Only this" on each video in a
   * project, and `scope` could not hold the answer: attaching APPENDS to
   * scope, so overwriting it with a single id would throw away the list of
   * what the cut is made of, and pressing the control a second time would
   * have nothing to restore. Nothing is deleted (invariant 6) — so the
   * narrowing is a separate, nullable fact, and scope stays the record of
   * what is attached.
   *
   * scopeOf() returns this alone when it is set, which is what makes the
   * engine's existing per-source scoping reachable from the UI at all. Null
   * means every attached video, which is every project that has ever
   * existed.
   */
  { table: "v2_projects", column: "only_source_id", ddl: "ALTER TABLE v2_projects ADD COLUMN only_source_id TEXT" },

  // Script mode's transcript cuts, as JSON ranges. On the project because
  // Script edits the whole source transcript, not one block.
  { table: "v2_projects", column: "cuts", ddl: "ALTER TABLE v2_projects ADD COLUMN cuts TEXT" },

  /*
   * Which transport an upload is using. Listed here as well as in the CREATE
   * above because CREATE TABLE IF NOT EXISTS does nothing to a table that
   * already exists — any deployment that saw the first version of `uploads`
   * would otherwise fail every upload with "no column named mode".
   */
  {
    table: "uploads",
    column: "mode",
    ddl: "ALTER TABLE uploads ADD COLUMN mode TEXT NOT NULL DEFAULT 'worker'",
  },

  /*
   * The Stripe customer behind an account, so a webhook can find the user it
   * is about and a returning subscriber is not charged as a stranger.
   * Nullable: most accounts never reach checkout.
   */
  {
    table: "v2_users",
    column: "stripe_customer_id",
    ddl: "ALTER TABLE v2_users ADD COLUMN stripe_customer_id TEXT",
  },

  /*
   * Which clip a render is OF, for shorts.
   *
   * A cut render belongs to a project and gets its ranges from that project's
   * beats. A short is one moment from the library and has no project at all —
   * Clipping deliberately produces material rather than edits. Without this
   * there was nowhere to hang a rendered short, which is part of why Clipping
   * has never rendered anything.
   */
  { table: "renders", column: "clip_id", ddl: "ALTER TABLE renders ADD COLUMN clip_id TEXT" },

  /*
   * How big a source's file is.
   *
   * Storage was counted from usage_events, which ingest writes AFTER reading a
   * video. So an upload that finished but had not been read yet counted as
   * nothing — and one whose read FAILED counted as nothing for ever, while its
   * bytes sat in R2 being billed. Recorded at upload completion, where the size
   * is known and final.
   */
  { table: "sources", column: "bytes", ddl: "ALTER TABLE sources ADD COLUMN bytes INTEGER" },

  /*
   * The arrangement: block ids in sequence.
   *
   * Separate from `cuts` on purpose. Cuts say what is struck, order says where
   * things are — so rearranging never deletes and striking never reorders, and
   * either can be undone without touching the other. Null means "never
   * rearranged", which is the transcript in its own order.
   */
  { table: "v2_projects", column: "block_order", ddl: "ALTER TABLE v2_projects ADD COLUMN block_order TEXT" },

  /*
   * What the footage is ABOUT, in a few words, written once when it is read.
   *
   * Deliberately NOT `sources.title`: a source keeps its filename, because you
   * find a file again by what you called it. This is the name its CUT takes,
   * so "DJI_20260905043337_0026_D" stops being what the piece is called.
   *
   * Stored rather than generated on demand because the cut is created lazily,
   * on the first open — asking a model then would put a model call inside a
   * page load, and would risk two opens producing two different names.
   */
  { table: "sources", column: "cut_title", ddl: "ALTER TABLE sources ADD COLUMN cut_title TEXT" },

  /*
   * What the user asked for when they added this footage.
   *
   * Home is one text field and a file. The sentence has to outlive the upload
   * — which can take forty minutes, survive a navigation, and finish on a
   * different page or after this one is gone — and it cannot be acted on
   * until the transcript exists. A column on the source is the only place
   * that is true of; the composer used to just clear the field and drop it.
   *
   * Cleared once it has been acted on, so re-opening the footage later does
   * not silently re-run a request from last week.
   */
  { table: "sources", column: "brief", ddl: "ALTER TABLE sources ADD COLUMN brief TEXT" },

  /*
   * Where this video's EDITING COPY lives — a 480p mp4 in R2 that the editor
   * plays instead of the original.
   *
   * The original is routinely gigabytes and the editor scrubs it, twice over
   * (the player and the thumbnail decoder). The copy is about a tenth the size
   * with a keyframe every two seconds, which is what makes clicking a
   * transcript line land immediately rather than after a decode.
   *
   * Null until the copy exists, and null is a working state: every surface
   * falls back to the original, so old footage and a failed proxy both keep
   * playing. Nothing about the EXPORT reads this — a render is built from the
   * master.
   */
  { table: "sources", column: "proxy_r2_key", ddl: "ALTER TABLE sources ADD COLUMN proxy_r2_key TEXT" },
  /* Where the video's measured sound is kept: loudness, pitch and an audio
     fingerprint, read once with the editing copy. See src/sound.ts. */
  { table: "sources", column: "sound_r2_key", ddl: "ALTER TABLE sources ADD COLUMN sound_r2_key TEXT" },

  /*
   * Whether this export asked for its sound cleaned up — denoise, de-click, a
   * presence lift, compression and broadcast loudness, applied once over the
   * finished timeline.
   *
   * On the RENDER rather than the project, because it is a choice about one
   * export: the same cut can be rendered clean for YouTube and raw for an
   * archive, and a render is already the row that remembers format, aspect
   * and caption style for exactly that reason.
   */
  { table: "renders", column: "enhance", ddl: "ALTER TABLE renders ADD COLUMN enhance INTEGER DEFAULT 0" },

  /*
   * WHAT THE CUT LOOKED LIKE BEFORE THIS PASS RAN.
   *
   * A pass rewrites the whole cut, and the only way back was a toast that
   * expired after six seconds or a keyboard shortcut. The owner does not use
   * keyboard shortcuts, so in practice a pass was irreversible the moment you
   * looked away — on the one action in the product that changes everything at
   * once.
   *
   * Held as the same {cuts, order} shape POST /restore already takes, so the
   * conversation's Undo and the toast's Undo end in the same call. Null on
   * every pass recorded before this existed; those turns simply do not offer
   * one, which is honest.
   */
  { table: "passes", column: "undo", ddl: "ALTER TABLE passes ADD COLUMN undo TEXT" },

  /* Set when that snapshot has been spent, so a turn offers Undo once. Going
     back twice would restore a state from before an edit you made in between
     and silently throw it away. */
  { table: "passes", column: "undone_at", ddl: "ALTER TABLE passes ADD COLUMN undone_at INTEGER" },

  /*
   * WHETHER THE WORK THIS ROW PAID FOR PRODUCED ANYTHING.
   *
   * usage_events records what was spent and has never recorded what came of
   * it, so the cost panel could not tell a pass that found eight moments from
   * one that found none — and the neurons cost the same either way. Three
   * answers: "found", "empty", "failed".
   *
   * Deliberately NOT a way to charge less. The tokens really were bought, and
   * zeroing the row would make the ledger understate real spend — a lie in the
   * other direction. This says what the money bought.
   */
  { table: "usage_events", column: "outcome", ddl: "ALTER TABLE usage_events ADD COLUMN outcome TEXT" },

  /*
   * WHERE TO LOOK, after a pass has rewritten the cut.
   *
   * A pass says what it did — "8 lines cut · −1:24" — and could not show you
   * where, so checking its work meant scrolling a transcript hunting for
   * things that had changed colour. The research on this whole category lands
   * on the same point: the problem is not whether the model can do more, it is
   * whether a person can check what it chose faster than doing it by hand.
   *
   * The block id of the first moment the pass was about. Not the first cut it
   * applied — on a "keep" pass that is line 0 every time, which is true and
   * useless.
   */
  { table: "passes", column: "first_change", ddl: "ALTER TABLE passes ADD COLUMN first_change TEXT" },

  /*
   * THE KIND-SPECIFIC REST OF A RULE.
   *
   * See the params column in the rules table above for what it holds and why
   * it had to exist. It is listed here as well because there is no migration
   * runner: the CREATE above is IF NOT EXISTS, so every database that already
   * had a rules table would have kept the old thirteen columns and every save
   * would have failed on "table rules has no column named params" — a cut that
   * cannot be saved at all, which is louder than the bug being fixed but no
   * better. A column added to a table that already exists belongs in both
   * places, always.
   */
  { table: "rules", column: "params", ddl: "ALTER TABLE rules ADD COLUMN params TEXT" },

  /*
   * The loudness of a finished export. See the renders table above. Here as
   * well because there is no migration runner and the CREATE is IF NOT
   * EXISTS, so a database that already has a renders table would never gain
   * the columns and every finished render would fail on the UPDATE.
   */
  { table: "renders", column: "lufs", ddl: "ALTER TABLE renders ADD COLUMN lufs REAL" },
  { table: "renders", column: "true_peak", ddl: "ALTER TABLE renders ADD COLUMN true_peak REAL" },
  /* What a film was when it was rendered: how many of its shots had their picture, and how many of its lines were recorded (src/film-render.ts, filmRenders). Counted then, because the film moves on. */
  { table: "renders", column: "made", ddl: "ALTER TABLE renders ADD COLUMN made INTEGER" },
  { table: "renders", column: "shots", ddl: "ALTER TABLE renders ADD COLUMN shots INTEGER" },
  { table: "renders", column: "recorded", ddl: "ALTER TABLE renders ADD COLUMN recorded INTEGER" },
  { table: "renders", column: "lines", ddl: "ALTER TABLE renders ADD COLUMN lines INTEGER" },

  /* The spend cap. See the v2_users table above; here as well because there
     is no migration runner and every existing account already has a row. */
  { table: "v2_users", column: "spend_cap_usd", ddl: "ALTER TABLE v2_users ADD COLUMN spend_cap_usd REAL" },
  { table: "v2_users", column: "gen_limit_usd", ddl: "ALTER TABLE v2_users ADD COLUMN gen_limit_usd REAL" },
  /*
   * WHEN THE LAST BILLING EVENT WE ACTED ON WAS MADE.
   *
   * Stripe does not guarantee delivery order and says so. The sequence that
   * costs money is: a subscription is cancelled, Stripe sends `updated`
   * (active) and then `deleted`, and the two arrive the other way round —
   * leaving the account on the paid plan for ever, paying nothing.
   *
   * `created` on the event is the ordering Stripe DOES give, so this holds
   * the last one applied and anything older is ignored. Null until the first
   * event, and an event carrying no timestamp is still applied: ordering is a
   * refinement and not a gate, and the alternative is a paid account that
   * never gets its plan because a field was missing.
   */
  { table: "v2_users", column: "billing_event_at", ddl: "ALTER TABLE v2_users ADD COLUMN billing_event_at INTEGER" },

  /*
   * WHETHER SCOUT MAY GO OUTSIDE, which the front door asks and nothing
   * stored.
   *
   * The prototype puts a Scout row in the MAKE column with a pill reading On,
   * Per project or Off, and the build had Scout only inside a project — so
   * the one place the preference is set was a place you could only reach by
   * already having decided. Three values: `always`, `ask`, `never`.
   *
   * Null means `ask`, which is the prototype's default and the cautious one:
   * going outside is a thing somebody opts into per project rather than a
   * setting they discover has been on.
   */
  { table: "v2_users", column: "outside_pref", ddl: "ALTER TABLE v2_users ADD COLUMN outside_pref TEXT" },

  /*
   * HOW MUCH THE ASSISTANT DECIDES — the composer's dial, which the
   * prototype has and the build did not.
   *
   * Three values: `ask` proposes and waits, `rec` applies and says so with
   * Undo, `auto` applies and records it. Null means `rec`, which is the
   * prototype's default and is what this product already did before the dial
   * existed — so every account that predates this column keeps the behaviour
   * it has had all along.
   */
  /* What evens out a clip that mutters and shouts (src/film-studio.ts). */
  { table: "film_sounds", column: "even", ddl: "ALTER TABLE film_sounds ADD COLUMN even TEXT" },
  /* How many times a day a connected chat may send Scout, on the person's own key (src/connect-reach.ts). None until they say. */
  { table: "v2_users", column: "chat_scouts", ddl: "ALTER TABLE v2_users ADD COLUMN chat_scouts INTEGER" },
  { table: "v2_users", column: "ask_mode", ddl: "ALTER TABLE v2_users ADD COLUMN ask_mode TEXT" },

  /* Where a source's published transcript lives. See scout_sources above. */
  { table: "scout_sources", column: "transcript_url", ddl: "ALTER TABLE scout_sources ADD COLUMN transcript_url TEXT" },

  /* Where a verified moment came in its shot's order, and the line that says why (src/scout-job.ts, reduce). Null until it has been put in one. */
  { table: "scout_ledger", column: "rank", ddl: "ALTER TABLE scout_ledger ADD COLUMN rank INTEGER" },
  { table: "scout_ledger", column: "rank_why", ddl: "ALTER TABLE scout_ledger ADD COLUMN rank_why TEXT" },

  /*
   * WHEN THE VERIFIER LOOKED. See scout_ledger above for what it is for.
   *
   * Here as well because `CREATE TABLE IF NOT EXISTS` adds nothing to a table
   * that already exists, which is the whole reason this list is here — and it
   * is worth saying that adding the column to the CREATE alone was enough to
   *500 every page on a database that had the table. Not a subtle failure, but
   * only because the index below referenced it; a plain column would have
   * been missing silently until the first query that wanted it.
   */
  { table: "scout_ledger", column: "verified_at", ddl: "ALTER TABLE scout_ledger ADD COLUMN verified_at INTEGER" },
  /*
   * WHAT A FILM'S TAKE TURNED OUT TO BE, once it is aligned to its line
   * (src/film-take-run.ts). Added rather than in the CREATE because the table
   * may already exist where this runs — the booth shipped before alignment.
   * `measured_ms` is the first word's start to the last word's end, which is
   * what a shot is fitted to; `dur_ms` stays as the browser's timing, kept and
   * never used for it.
   */
  { table: "film_takes", column: "verdict", ddl: "ALTER TABLE film_takes ADD COLUMN verdict TEXT" },
  { table: "film_takes", column: "reason", ddl: "ALTER TABLE film_takes ADD COLUMN reason TEXT" },
  { table: "film_takes", column: "words", ddl: "ALTER TABLE film_takes ADD COLUMN words TEXT" },
  { table: "film_takes", column: "measured_ms", ddl: "ALTER TABLE film_takes ADD COLUMN measured_ms INTEGER" },
  /* What the take is: sound only, or filmed with the camera (src/ui/pages/film-record.ts). A take from before this column is sound. */
  { table: "film_takes", column: "mime", ddl: "ALTER TABLE film_takes ADD COLUMN mime TEXT" },
  /* How a filmed take sits in its shot: full, corner or side (src/film-takes.ts, TAKE_LAYOUTS). */
  { table: "film_takes", column: "layout", ddl: "ALTER TABLE film_takes ADD COLUMN layout TEXT" },
  /* Where the voice starts and stops in the file, heard by the browser that recorded it (src/film-takes.ts, `takeSpan`). */
  { table: "film_takes", column: "in_ms", ddl: "ALTER TABLE film_takes ADD COLUMN in_ms INTEGER" },
  { table: "film_takes", column: "out_ms", ddl: "ALTER TABLE film_takes ADD COLUMN out_ms INTEGER" },
  /* The zone a render was asked from: the days a Story puts on screen are that zone's days (src/cut-marks.ts). */
  { table: "renders", column: "tz", ddl: "ALTER TABLE renders ADD COLUMN tz TEXT" },
  /* A short's Reframe: "follow" or "whole" (src/render-job.ts, REFRAMES). Null on shorts made before it, which keep the middle. */
  { table: "renders", column: "reframe", ddl: "ALTER TABLE renders ADD COLUMN reframe TEXT" },
  /* A find Scout couldn't read, fetched by the person's computer so it can be (src/home-fetch.ts, queueRead; decision 54). */
  { table: "home_fetch_jobs", column: "ledger_id", ddl: "ALTER TABLE home_fetch_jobs ADD COLUMN ledger_id TEXT" },
  /* The home downloader saying it is still at a clip, one that failed waiting its turn, and YouTube being left alone when it asks (decision 158). */
  { table: "home_fetch_jobs", column: "beat_at", ddl: "ALTER TABLE home_fetch_jobs ADD COLUMN beat_at INTEGER" },
  { table: "home_fetch_jobs", column: "again_at", ddl: "ALTER TABLE home_fetch_jobs ADD COLUMN again_at INTEGER" },
  { table: "home_fetchers", column: "pause_until", ddl: "ALTER TABLE home_fetchers ADD COLUMN pause_until INTEGER" },
  { table: "home_fetchers", column: "asked", ddl: "ALTER TABLE home_fetchers ADD COLUMN asked TEXT" },
  { table: "home_fetchers", column: "told", ddl: "ALTER TABLE home_fetchers ADD COLUMN told TEXT" },
  /* The one program for both sites (src/home-one.ts): when it last asked, whether it is the only one left on the computer, and what it has in hand. */
  { table: "home_fetchers", column: "one_seen_at", ddl: "ALTER TABLE home_fetchers ADD COLUMN one_seen_at INTEGER" },
  { table: "home_fetchers", column: "one_alone", ddl: "ALTER TABLE home_fetchers ADD COLUMN one_alone INTEGER NOT NULL DEFAULT 0" },
  /* What it last said it was doing and when, how fast it may go, and whether it has been told to stop (src/home-one.ts, decision 179). */
  { table: "home_fetchers", column: "doing", ddl: "ALTER TABLE home_fetchers ADD COLUMN doing TEXT" },
  { table: "home_fetchers", column: "doing_at", ddl: "ALTER TABLE home_fetchers ADD COLUMN doing_at INTEGER" },
  { table: "home_fetchers", column: "speed", ddl: "ALTER TABLE home_fetchers ADD COLUMN speed TEXT" },
  /* The payment money came in by, which is all a refund says about whose it was (src/balance.ts, decision 180). */
  { table: "money_in", column: "payment", ddl: "ALTER TABLE money_in ADD COLUMN payment TEXT" },
  { table: "home_fetchers", column: "paused", ddl: "ALTER TABLE home_fetchers ADD COLUMN paused INTEGER NOT NULL DEFAULT 0" },
  /* What YouTube refused, at which step and in what words, as the program says it (src/home-trouble.ts, decision 183). */
  { table: "home_fetchers", column: "trouble", ddl: "ALTER TABLE home_fetchers ADD COLUMN trouble TEXT" },
  { table: "home_fetch_jobs", column: "taken_by", ddl: "ALTER TABLE home_fetch_jobs ADD COLUMN taken_by TEXT" },
  { table: "home_looks", column: "taken_by", ddl: "ALTER TABLE home_looks ADD COLUMN taken_by TEXT" },
  /* What a question to the film was answered with (src/film-ask.ts): the
     lines, each with its receipt, as JSON on the reply that leads them.
     film_talk shipped before questions were answered, so it arrives here. */
  { table: "film_talk", column: "answer", ddl: "ALTER TABLE film_talk ADD COLUMN answer TEXT" },

  /*
   * A generated picture is a row beside Sketch's drawings (src/film-drawings.ts):
   * where its bytes are kept, what they are, and who made them. In the CREATE
   * above as well; here for every database that already has the table.
   */
  { table: "film_drawings", column: "picture", ddl: "ALTER TABLE film_drawings ADD COLUMN picture TEXT" },
  { table: "film_drawings", column: "mime", ddl: "ALTER TABLE film_drawings ADD COLUMN mime TEXT" },
  { table: "film_drawings", column: "maker", ddl: "ALTER TABLE film_drawings ADD COLUMN maker TEXT" },
  /*
   * A generated picture's depth (src/film-depth.ts): where the grey picture
   * of how near each part is has been kept, or why there isn't one, and when
   * the reading was asked for.
   */
  { table: "film_drawings", column: "depth", ddl: "ALTER TABLE film_drawings ADD COLUMN depth TEXT" },
  /* A clip that is a moment from the library rather than a file uploaded to
     the shot (src/film-clips.ts): the video it is in, where in it the shot
     starts playing, and what to call it on the page. */
  { table: "film_cutouts", column: "mid", ddl: "ALTER TABLE film_cutouts ADD COLUMN mid REAL" },
  { table: "film_cutouts", column: "twice", ddl: "ALTER TABLE film_cutouts ADD COLUMN twice REAL" },
  { table: "film_clips", column: "source_id", ddl: "ALTER TABLE film_clips ADD COLUMN source_id TEXT" },
  { table: "film_clips", column: "start_ms", ddl: "ALTER TABLE film_clips ADD COLUMN start_ms INTEGER NOT NULL DEFAULT 0" },
  { table: "film_clips", column: "note", ddl: "ALTER TABLE film_clips ADD COLUMN note TEXT" },
  { table: "film_clips", column: "own_sound", ddl: "ALTER TABLE film_clips ADD COLUMN own_sound INTEGER NOT NULL DEFAULT 0" },
  /* The beat of a film's music (src/film-tempo.ts): its tempo and first beat once listened to, that it has no steady beat, why a listening failed, and when one was last asked for. */
  { table: "film_music", column: "bpm", ddl: "ALTER TABLE film_music ADD COLUMN bpm REAL" },
  { table: "film_music", column: "beat_s", ddl: "ALTER TABLE film_music ADD COLUMN beat_s REAL" },
  { table: "film_music", column: "tempo_none", ddl: "ALTER TABLE film_music ADD COLUMN tempo_none INTEGER NOT NULL DEFAULT 0" },
  { table: "film_music", column: "tempo_why", ddl: "ALTER TABLE film_music ADD COLUMN tempo_why TEXT" },
  { table: "film_music", column: "tempo_at", ddl: "ALTER TABLE film_music ADD COLUMN tempo_at INTEGER" },
  /* A still copied from a stock library (src/stock-nasa.ts): who it is credited to, the address it was copied from, and the terms it is used under, beside its file. */
  { table: "film_clips", column: "credit", ddl: "ALTER TABLE film_clips ADD COLUMN credit TEXT" },
  { table: "film_clips", column: "from_url", ddl: "ALTER TABLE film_clips ADD COLUMN from_url TEXT" },
  { table: "film_clips", column: "licence", ddl: "ALTER TABLE film_clips ADD COLUMN licence TEXT" },
  { table: "film_reels", column: "sees", ddl: "ALTER TABLE film_reels ADD COLUMN sees TEXT" },
  { table: "film_clips", column: "reel_id", ddl: "ALTER TABLE film_clips ADD COLUMN reel_id TEXT" },
  /* Which of the clips under its line it is, and the part of its frame that is shown (decision 99). */
  { table: "film_clips", column: "cut", ddl: "ALTER TABLE film_clips ADD COLUMN cut INTEGER" },
  { table: "film_clips", column: "crop", ddl: "ALTER TABLE film_clips ADD COLUMN crop TEXT" },
  /* Where on a black screen it is, how fast it runs and what is in its corner (decision 101). */
  { table: "film_clips", column: "look", ddl: "ALTER TABLE film_clips ADD COLUMN look TEXT" },
  /* Where its sound goes quiet, measured once in a browser (src/clip-quiet.ts). */
  { table: "film_clips", column: "quiet", ddl: "ALTER TABLE film_clips ADD COLUMN quiet TEXT" },
  /* A take that is a line of somebody's recording, not the person's own reading: whose it is and where it came from (src/film-voices.ts). */
  { table: "film_takes", column: "voice", ddl: "ALTER TABLE film_takes ADD COLUMN voice TEXT" },
  { table: "film_takes", column: "trim", ddl: "ALTER TABLE film_takes ADD COLUMN trim TEXT" },
  { table: "film_drawings", column: "depth_why", ddl: "ALTER TABLE film_drawings ADD COLUMN depth_why TEXT" },
  { table: "film_drawings", column: "depth_at", ddl: "ALTER TABLE film_drawings ADD COLUMN depth_at INTEGER" },
  /*
   * A film-wide rule that is a choice among several, not a switch: how
   * anything generated looks (src/picture-look.ts). The row carries which.
   * And the look each generated picture was made in, on its own row.
   */
  { table: "film_wide_rules", column: "value", ddl: "ALTER TABLE film_wide_rules ADD COLUMN value TEXT" },
  /* What each picture a made scene brought in is, and whose (src/scene-write.ts). */
  { table: "film_scenes", column: "about", ddl: "ALTER TABLE film_scenes ADD COLUMN about TEXT" },
  { table: "film_drawings", column: "look", ddl: "ALTER TABLE film_drawings ADD COLUMN look TEXT" },
  /* What a change of script moved, so a page opened before it still reaches the shot it means (src/film-moved.ts). */
  /* Where the words of its line are in it, so it is heard from the first to the last (src/clip-words.ts). */
  { table: "film_clips", column: "word_cut", ddl: "ALTER TABLE film_clips ADD COLUMN word_cut TEXT" },
  /* Where the face in it is, for Face Lock (src/film-faces.ts). */
  { table: "film_clips", column: "face", ddl: "ALTER TABLE film_clips ADD COLUMN face TEXT" },
  /* How bright and how coloured it is, for matching the film's clips to each other (src/film-light.ts). */
  { table: "film_clips", column: "light", ddl: "ALTER TABLE film_clips ADD COLUMN light TEXT" },
  /* Why an editor going over the film did each thing (src/film-edit.ts, becauseOf), by the shot it was. */
  { table: "film_scripts", column: "because", ddl: "ALTER TABLE film_scripts ADD COLUMN because TEXT" },
  { table: "film_scripts", column: "moves", ddl: "ALTER TABLE film_scripts ADD COLUMN moves TEXT" },
  /* When somebody was last heard from on it: a long film is made over most of an hour (src/film-long.ts). */
  { table: "jobs", column: "beat_at", ddl: "ALTER TABLE jobs ADD COLUMN beat_at INTEGER" },
  /* The one section of the film it is, where it isn't all of it. */
  /* What the video was when a file of it was made, to say when it has changed since; and whether they asked to be told when it is done: 1 asked, 2 told (src/film-exported.ts, decision 280). */
  /* Ours to get, from an open library (src/open-fetch.ts): 1 while our server is to get it, 0 once it is the computer's, null on a row from before. */
  { table: "home_fetch_jobs", column: "ours", ddl: "ALTER TABLE home_fetch_jobs ADD COLUMN ours INTEGER" },
  { table: "renders", column: "of_film", ddl: "ALTER TABLE renders ADD COLUMN of_film TEXT" },
  { table: "renders", column: "tell", ddl: "ALTER TABLE renders ADD COLUMN tell INTEGER NOT NULL DEFAULT 0" },
  { table: "renders", column: "section", ddl: "ALTER TABLE renders ADD COLUMN section TEXT" },
  /* Which stretch of a film a short was made from (src/film-short-make.ts): its first shot and its last, and what it opens on. */
  { table: "renders", column: "span", ddl: "ALTER TABLE renders ADD COLUMN span TEXT" },
  { table: "film_checks", column: "section", ddl: "ALTER TABLE film_checks ADD COLUMN section TEXT" },
];

/**
 * Indexes over columns that arrived after their table did.
 *
 * THESE CANNOT GO IN `STATEMENTS`, which is the ordering bug that cost an
 * afternoon: that batch runs BEFORE the ALTERs, so an index naming a
 * newly-added column is asked for while the column does not exist yet. On a
 * fresh database it works, on every existing one it throws, and the failure
 * arrives as a 500 on every route because `ensureV2Schema` runs in the
 * request path.
 */
const ADDED_INDEXES: string[] = [
  "CREATE INDEX IF NOT EXISTS scout_ledger_unverified ON scout_ledger(run_id, verified_at)",
];

let ensured = false;

/**
 * Creates the v2 tables if they are missing. Cheap to call on every request:
 * after the first success within an isolate it is a no-op, and the statements
 * are idempotent anyway across isolates.
 */
/** What this code expects the database to be, as one short mark: any change to a statement here changes it. */
let mark: string | null = null;
export function schemaMark(): string {
  if (mark) return mark;
  let a = 0x811c9dc5, b = 0x01000193;
  for (const s of [...STATEMENTS, ...ADDED_COLUMNS.map((c) => c.ddl), ...ADDED_INDEXES]) for (let i = 0; i < s.length; i++) { a = Math.imul(a ^ s.charCodeAt(i), 0x01000193) >>> 0; b = Math.imul(b + s.charCodeAt(i), 0x5bd1e995) >>> 0; }
  return (mark = `${a.toString(36)}-${b.toString(36)}`);
}

/**
 * The tables, there before anything is asked of them.
 *
 * ONE QUESTION WHEN THEY ALREADY ARE. This runs on the first request every
 * copy of the Worker answers, and it used to be a hundred trips to the
 * database, one after another, to find nothing to do: two or three seconds on
 * whatever page somebody opened after a quiet spell. The mark of the last
 * code to finish it is kept in the database, and the same mark is an answer.
 */
export async function ensureV2Schema(db: D1Database): Promise<void> {
  if (ensured) return;
  const at = await db.prepare("SELECT mark FROM schema_now WHERE id = 1").first<{ mark: string }>().catch(() => null);
  if (at?.mark === schemaMark()) { ensured = true; return; }
  await db.batch(STATEMENTS.map((s) => db.prepare(s)));

  for (const { table, column, ddl } of ADDED_COLUMNS) {
    const { results } = await db.prepare(`PRAGMA table_info(${table})`).all<{ name: string }>();
    if (!(results ?? []).some((c) => c.name === column)) {
      await db.prepare(ddl).run();
    }
  }

  /* AFTER the columns exist, and not before. See ADDED_INDEXES. */
  await db.batch(ADDED_INDEXES.map((s) => db.prepare(s)));

  /* Last, so a run that stopped halfway is done again. */
  await db.prepare("INSERT INTO schema_now (id, mark, at) VALUES (1, ?, ?) ON CONFLICT(id) DO UPDATE SET mark = excluded.mark, at = excluded.at").bind(schemaMark(), Date.now()).run();
  ensured = true;
}
