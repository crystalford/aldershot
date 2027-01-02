/**
 * EVERYTHING THAT BELONGS TO A PROJECT, A VIDEO OR AN ACCOUNT, TO DELETE IT FOR GOOD.
 *
 * "Delete for good" took the project's own row and nothing under it. The
 * database refuses that while anything still points at the row, and by now
 * forty tables do: a film's plan, its rules, its clips, its takes, what Scout
 * found for it. So no film could be deleted for good, no video with a
 * transcript could, and no account with either could be closed (found 25 Dec
 * 2026; the fixture the old tests ran on declared no references, so they
 * passed).
 *
 * These are the lists, children first, as one batch, so it is all gone or none
 * of it is. test/erase.test.ts reads the real schema, puts a row in every
 * table that can hold a person's, and fails when a table is added that these
 * don't reach.
 */

/** Which projects: one, a video's, or an account's. `?1` is that one thing's id. */
const PROJECTS = { one: "= ?1", ofSource: "IN (SELECT id FROM v2_projects WHERE source_id = ?1)", ofUser: "IN (SELECT id FROM v2_projects WHERE user_id = ?1)" } as const;
const SOURCES = { one: "= ?1", ofUser: "IN (SELECT id FROM sources WHERE user_id = ?1)" } as const;

/** Tables whose rows are a project's by `project_id` and nothing else hangs off. */
const OF_A_PROJECT = [
  "beats", "rules", "film_plans", "film_rules", "film_clips", "clip_places", "clip_poses", "film_sounds", "film_rants", "film_pieces", "film_drawn", "film_left", "film_backtalk", "film_straights", "film_reels", "film_rhythms", "film_points", "film_names", "film_name_hits", "film_name_looks", "film_cutouts", "film_lifts", "film_checks", "film_looks", "film_parts", "film_voices", "film_voice_searches", "film_said_searches", "said_subjects", "film_own_channels", "film_originals", "film_takes", "film_drawings",
  "film_visits", "film_sets", "taste", "film_questions", "film_redos", "cut_talk", "film_talk", "film_directions", "film_wide_rules", "film_sittings", "film_watched", "film_doubts", "film_reads", "cut_confirms",
  "film_fits_seen", "film_fits_meant", "film_scenes", "film_fit_no", "film_scripts", "film_faces", "film_keep", "film_claim_no", "film_claim_reads", "film_music", "film_layers",
  "film_link_checks", "cut_pictures", "photo_frames", "page_words", "film_say", "film_reader", "renders", "short_skips", "passes", "receipt_pages", "scout_watch", "home_fetch_jobs", "film_hunts", "material", "file_drops", "film_treatments",
] as const;

function projectSteps(P: string): string[] {
  const runs = `SELECT id FROM scout_runs WHERE project_id ${P}`, ledger = `SELECT id FROM scout_ledger WHERE run_id IN (${runs})`, plans = `SELECT id FROM plans WHERE project_id ${P}`;
  return [
    `DELETE FROM home_looks WHERE hunt_id IN (SELECT id FROM film_hunts WHERE project_id ${P} UNION ALL SELECT 'orig:' || id FROM film_originals WHERE project_id ${P} UNION ALL SELECT 'said:orig:' || id FROM film_originals WHERE project_id ${P})`,
    /* What Scout found for another project that points back at a find of this one keeps its row and loses the pointer. */
    `UPDATE scout_ledger SET original_of = NULL WHERE original_of IN (${ledger}) AND run_id NOT IN (${runs})`,
    `UPDATE scout_attributions SET chain_parent = NULL WHERE chain_parent IN (SELECT id FROM scout_attributions WHERE ledger_id IN (${ledger})) AND ledger_id NOT IN (${ledger})`,
    `DELETE FROM scout_traces WHERE ledger_id IN (${ledger})`,
    `DELETE FROM scout_attributions WHERE ledger_id IN (${ledger})`,
    `DELETE FROM scout_missions WHERE project_id ${P} OR ledger_id IN (${ledger})`,
    `DELETE FROM scout_ledger WHERE run_id IN (${runs})`,
    `DELETE FROM scout_crowd WHERE source_id IN (SELECT id FROM scout_sources WHERE run_id IN (${runs}))`,
    ...["scout_searches", "scout_source_families", "scout_seeds", "scout_sources"].map((t) => `DELETE FROM ${t} WHERE run_id IN (${runs})`),
    `DELETE FROM scout_beats WHERE project_id ${P} OR run_id IN (${runs})`,
    `DELETE FROM scout_runs WHERE project_id ${P}`,
    `DELETE FROM takes WHERE beat_id IN (SELECT id FROM beats WHERE project_id ${P})`,
    /* The plan a project was made from is that project's, and goes with it. */
    `DELETE FROM revisions WHERE project_id ${P} OR plan_id IN (${plans})`,
    ...["plan_loops", "plan_angles"].map((t) => `DELETE FROM ${t} WHERE plan_id IN (${plans})`),
    `UPDATE scout_beats SET plan_beat_id = NULL WHERE plan_beat_id IN (SELECT id FROM plan_beats WHERE plan_id IN (${plans}))`,
    `DELETE FROM plan_beats WHERE plan_id IN (${plans})`,
    `DELETE FROM plans WHERE project_id ${P}`,
    ...OF_A_PROJECT.map((t) => `DELETE FROM ${t} WHERE project_id ${P}`),
    /* A pile is the person's notes. It stays, and no longer says which film it was for. */
    `UPDATE piles SET project_id = NULL WHERE project_id ${P}`,
    /* What a connected app did stays in its list, without the film it was done to. */
    `UPDATE connect_log SET project_id = NULL WHERE project_id ${P}`,
    `DELETE FROM trash WHERE entity = 'project' AND entity_id ${P}`,
    `DELETE FROM v2_projects WHERE id ${P}`,
  ];
}

function sourceSteps(S: string, projects: string): string[] {
  const clips = `SELECT id FROM v2_clips WHERE source_id ${S}`;
  return [
    /* The cuts made of this one video can't be opened without it (src/library-ops.ts, softDelete), and go with it. */
    ...projectSteps(projects),
    /* A moment of it used in a cut from the whole library: that block goes, the cut stays. */
    `DELETE FROM takes WHERE beat_id IN (SELECT id FROM beats WHERE clip_id IN (${clips}))`,
    `DELETE FROM beats WHERE clip_id IN (${clips})`,
    ...["eval_labels", "eval_judgements", "eval_machine", "v2_clip_threads", "renders"].map((t) => `DELETE FROM ${t} WHERE clip_id IN (${clips})`),
    /* Placed on a film's shot from the library: its file is going, so the shot is empty again and not a clip that can't play. */
    `DELETE FROM film_clips WHERE source_id ${S}`,
    `UPDATE passes SET source_id = NULL WHERE source_id ${S}`,
    `UPDATE v2_projects SET only_source_id = NULL WHERE only_source_id ${S}`,
    `DELETE FROM v2_clips WHERE source_id ${S}`,
    ...["segments", "moment_sound", "upload_parts", "uploads"].map((t) => `DELETE FROM ${t} WHERE source_id ${S}`),
    `DELETE FROM same_sound WHERE a_source ${S} OR b_source ${S}`,
    `DELETE FROM trash WHERE entity = 'source' AND entity_id ${S}`,
    `DELETE FROM sources WHERE id ${S}`,
  ];
}

/** Tables whose rows are a person's by `user_id` and nothing else hangs off, once their projects and videos are gone. */
const OF_A_USER = [
  "v2_threads", "eval_claims", "connections", "library_off", "piles", "recipes", "own_style", "webhooks", "arrival_mail", "agent_keys", "home_fetchers", "home_fetch_jobs", "home_looks", "video_about", "footage_groups", "footage_picks", "footage_links", "person_facts", "person_stories", "channel_watch", "channel_uploads", "seen_files", "seen_words", "shelf", "own_keys", "renders",
  "jobs", "usage_events", "money_in", "trash", "uploads", "scout_watch", "documents", "receipt_pages", "podcast_lines", "podcast_episodes", "podcast_feeds", "scout_lexicon", "film_reels", "film_rhythms", "film_voices", "same_sound", "oauth_codes", "oauth_tokens", "oauth_grants", "connect_log",
] as const;

function userSteps(): string[] {
  const plans = "SELECT id FROM plans WHERE user_id = ?1";
  return [
    ...sourceSteps(SOURCES.ofUser, PROJECTS.ofUser),
    /* Plans that never became a project. */
    `DELETE FROM revisions WHERE plan_id IN (${plans})`,
    ...["plan_loops", "plan_angles", "plan_beats"].map((t) => `DELETE FROM ${t} WHERE plan_id IN (${plans})`),
    "DELETE FROM plans WHERE user_id = ?1",
    "DELETE FROM v2_clip_threads WHERE thread_id IN (SELECT id FROM v2_threads WHERE user_id = ?1)",
    ...["eval_labels", "eval_judgements", "eval_machine"].map((t) => `DELETE FROM ${t} WHERE claim_id IN (SELECT id FROM eval_claims WHERE user_id = ?1)`),
    "DELETE FROM job_items WHERE job_id IN (SELECT id FROM jobs WHERE user_id = ?1)",
    ...OF_A_USER.map((t) => `DELETE FROM ${t} WHERE user_id = ?1`),
    /* What a call cost and what went wrong stay in the site's own books; whose it was goes with the account. */
    "UPDATE model_calls SET user_id = NULL, job_id = NULL WHERE user_id = ?1",
    "UPDATE site_errors SET user_id = NULL WHERE user_id = ?1",
    "DELETE FROM auth_tokens WHERE email = (SELECT email FROM v2_users WHERE id = ?1)",
    "DELETE FROM v2_users WHERE id = ?1",
  ];
}

export type Erased = { kind: "project" | "source" | "user"; id: string };
/** The statements that take one thing and all that belongs to it, in order, to run as one batch. */
export function eraseSteps(db: D1Database, what: Erased): D1PreparedStatement[] {
  const steps = what.kind === "project" ? projectSteps(PROJECTS.one) : what.kind === "source" ? sourceSteps(SOURCES.one, PROJECTS.ofSource) : userSteps();
  return steps.map((sql) => db.prepare(sql).bind(what.id));
}

/** Where a thing's stored files are: all of them are under these, so emptying each leaves none behind. */
export const filesOf = { project: (userId: string, id: string) => `u/${userId}/films/${id}/`, source: (userId: string, id: string) => `u/${userId}/sources/${id}/`, user: (userId: string) => `u/${userId}/` } as const;

interface Bucket { list(o: { prefix: string; cursor?: string; limit?: number }): Promise<{ objects: Array<{ key: string; size: number }>; truncated: boolean; cursor?: string }>; delete(keys: string | string[]): Promise<void> }
/** Empties a folder of the bucket. Returns the bytes it held. */
export async function emptyFiles(bucket: Bucket, prefix: string, /** Files in it that something else still plays. */ keep: ReadonlySet<string> = new Set()): Promise<number> {
  let bytes = 0, cursor: string | undefined;
  /* A thousand at a time is the most either call takes. The bound is a stop for a listing that never ends, never a limit a real folder meets. */
  for (let page = 0; page < 500; page++) {
    const got = await bucket.list({ prefix, limit: 1000, ...(cursor ? { cursor } : {}) });
    if (got.objects.length) {
      const go = got.objects.filter((o) => !keep.has(o.key));
      if (go.length) await bucket.delete(go.map((o) => o.key));
      bytes += go.reduce((n, o) => n + o.size, 0);
    }
    if (!got.truncated || !got.cursor) break;
    cursor = got.cursor;
  }
  return bytes;
}

/** Where a film's rows name a file, a table and a column at a time. */
const FILE_COLUMNS: ReadonlyArray<readonly [string, string]> = [["film_clips", "r2_key"], ["film_takes", "r2_key"], ["film_rants", "r2_key"], ["film_drawn", "r2_key"], ["film_backtalk", "r2_key"], ["film_sounds", "studio_key"], ["film_drawings", "picture"], ["film_drawings", "depth"], ["film_music", "r2_key"], ["film_layers", "r2_key"], ["film_cutouts", "out_key"], ["film_voices", "r2_key"], ["film_lifts", "r2_key"], ["film_reels", "r2_key"], ["material", "r2_key"]];
/**
 * A COPY OF A FILM PLAYS THE FILM'S OWN FILES (src/film-versions.ts), so a film
 * deleted for good leaves the ones another still names, and takes the ones it
 * was the last to name out of a folder whose film is already gone. `keep` is
 * the first and `go` the second.
 */
export async function sharedFiles(db: D1Database, userId: string, id: string): Promise<{ keep: Set<string>; go: string[] }> {
  const mine = filesOf.project(userId, id), keep = new Set<string>(), named = new Set<string>(), user = filesOf.user(userId);
  const keysIn = (t: string): string[] => t.match(/u\/[^"\\\s]+/g) ?? [];
  for (const [t, c] of FILE_COLUMNS) {
    const { results } = await db.prepare(`SELECT project_id AS p, ${c} AS k FROM ${t} WHERE ${c} LIKE ?1 || 'films/%' AND (project_id = ?2 OR project_id IN (SELECT id FROM v2_projects WHERE user_id = ?3))`).bind(user, id, userId).all<{ p: string; k: string }>();
    for (const r of results ?? []) (r.p === id ? named : keep).add(r.k);
  }
  const { results: scenes } = await db.prepare("SELECT project_id AS p, pictures AS k FROM film_scenes WHERE pictures IS NOT NULL AND (project_id = ?1 OR project_id IN (SELECT id FROM v2_projects WHERE user_id = ?2))").bind(id, userId).all<{ p: string; k: string }>();
  for (const r of scenes ?? []) for (const k of keysIn(r.k)) (r.p === id ? named : keep).add(k);
  const others = [...named].filter((k) => !k.startsWith(mine)), owners = [...new Set(others.map((k) => k.slice(user.length + 6).split("/")[0]))];
  const { results: here } = owners.length ? await db.prepare("SELECT id FROM v2_projects WHERE id IN (SELECT value FROM json_each(?))").bind(JSON.stringify(owners)).all<{ id: string }>() : { results: [] };
  const alive = new Set((here ?? []).map((r) => r.id));
  return { keep, go: others.filter((k) => !alive.has(k.slice(user.length + 6).split("/")[0])) };
}
