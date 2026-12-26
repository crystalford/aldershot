/**
 * THE LINKS SCOUT CAN'T LISTEN TO.
 *
 * He only brings back what he has checked word for word against a source's
 * own transcript, and most recordings have none he may read. He found them
 * all the same, and they were thrown away: the shot said he came back
 * without it. On his first run that got as far as searching (24 Dec 2026,
 * "The moon child") that was ten of the eleven sources.
 *
 * So they are shown as what they are: links nobody here has listened to, for
 * the person to open and hear, as the quote search's are (src/said-find.ts).
 * They are not finds. Nothing goes on a shot until the person links it, and
 * then it is theirs to check like any link they paste (invariant 4).
 *
 * ONLY ONES THAT COULD BE IT. A search for a man and a rocket brings back
 * the archive's other rockets. A link is shown when its own title or whose
 * it is has enough of the shot's distinctive words; what is left is ordered
 * as triage scored it, and no score is ever shown (invariant 3).
 */
import type { BlockRef } from "./film-needs.ts";
import { normTokens } from "./scout-verify.ts";

export interface Unheard { url: string; title: string; who: string | null; at: string }

export const UNHEARD_KEEP = 5;
/** Words that say nothing about which recording it is. */
const COMMON = new Set("about after also and are been before from have into its more over that the their them then there these they this was were what when where which while who with your footage video clip film picture shot showing shows talking speaking explaining interview".split(" "));
export const telling = (s: string): Set<string> => new Set(normTokens(s).filter((w) => w.length > 2 && !COMMON.has(w)));

/** Whether a recording's own words are close enough to what the shot shows: two of its telling words, or the only one it has. */
export function couldBe(title: string, what: string): boolean {
  const want = telling(what), has = telling(title);
  if (!want.size) return false;
  let n = 0;
  for (const w of want) if (has.has(w)) n++;
  return n >= Math.min(2, want.size);
}

const PLACE: Record<string, string> = { youtube: "YouTube", podcast: "A podcast", gdelt_tv: "Television news", gdelt_news: "News", loc: "The Library of Congress" };

/** Scout's newest run for this shot. */
const newestRun = (db: D1Database, projectId: string, ref: BlockRef) =>
  db
    .prepare("SELECT r.id AS id, r.status AS status FROM scout_runs r JOIN scout_beats b ON b.run_id = r.id WHERE r.project_id = ? AND r.trigger IN ('fill','standing') AND b.id = r.id || ':' || ? ORDER BY r.created_at DESC, r.id DESC LIMIT 1")
    .bind(projectId, `f:${ref.section}:${ref.i}`)
    .first<{ id: string; status: string }>();

/**
 * WHERE HE LOOKED, AND WHERE HE COULDN'T. "He came back without it" reads
 * as "it isn't out there" to somebody who doesn't know he has no way to
 * search YouTube. The first run to finish (24 Dec 2026) was for a clip that
 * is on YouTube many times over.
 */
export interface CameBack { asked: string[]; couldnt: string[]; usd: number }
const PLACES: ReadonlyArray<readonly [string, string]> = [["loc", "the Library of Congress"], ["gdelt_tv", "television news"], ["gdelt_news", "news articles"], ["podcast", "podcasts"], ["youtube", "YouTube"]];
export async function cameBack(db: D1Database, projectId: string, ref: BlockRef): Promise<CameBack | null> {
  const run = await newestRun(db, projectId, ref);
  return !run || run.status === "queued" || run.status === "running" ? null : cameBackOf(db, run.id);
}
/** The same of one run, whatever it was sent for. */
export async function cameBackOf(db: D1Database, runId: string): Promise<CameBack> {
  const { results } = await db.prepare("SELECT adapter, SUM(outcome = 'ok') AS ok, SUM(outcome IN ('failed','quota_exhausted')) AS no FROM scout_searches WHERE run_id = ? GROUP BY adapter").bind(runId).all<{ adapter: string; ok: number; no: number }>();
  const of = new Map((results ?? []).map((r) => [r.adapter, r]));
  const paid = await db.prepare("SELECT COALESCE(SUM(m.cost_usd), 0) AS usd FROM model_calls m JOIN jobs j ON j.id = m.job_id WHERE j.ref_id = ? AND j.type = 'scout' AND m.paid_by = 'user'").bind(runId).first<{ usd: number }>();
  return {
    asked: PLACES.filter(([a]) => Number(of.get(a)?.ok ?? 0) > 0).map(([, n]) => n),
    couldnt: PLACES.filter(([a]) => of.has(a) && !Number(of.get(a)!.ok) && Number(of.get(a)!.no) > 0).map(([, n]) => n),
    usd: Number(paid?.usd ?? 0),
  };
}

/** What Scout's newest run for this shot found and couldn't check, best first. None while he is still out. */
export async function unheardLinks(db: D1Database, projectId: string, ref: BlockRef, what: string, now = Date.now()): Promise<Unheard[]> {
  const run = await newestRun(db, projectId, ref);
  return !run || run.status === "queued" || run.status === "running" ? [] : unheardOf(db, run.id, what, now);
}
/** The same of one run, whatever it was sent for. */
export async function unheardOf(db: D1Database, runId: string, what: string, now = Date.now()): Promise<Unheard[]> {
  const { results } = await db
    .prepare("SELECT url, title, channel, adapter FROM scout_sources WHERE run_id = ? AND (transcript = 'none' OR transcript_url IS NULL) AND (expires_at IS NULL OR expires_at > ?) ORDER BY COALESCE(triage_score, 0) DESC, id")
    .bind(runId, now)
    .all<{ url: string; title: string | null; channel: string | null; adapter: string }>();
  const out: Unheard[] = [], seen = new Set<string>();
  for (const r of results ?? []) {
    const title = (r.title ?? "").trim();
    if (!/^https?:\/\//i.test(r.url) || !title || seen.has(r.url) || !couldBe(`${title} ${r.channel ?? ""}`, what)) continue;
    seen.add(r.url);
    const at = PLACE[r.adapter] ?? r.adapter, who = r.channel?.trim() || null;
    /* The Library names itself where it has no name for the speaker. */
    out.push({ url: r.url, title, who: who && at.includes(who) ? null : who, at });
    if (out.length >= UNHEARD_KEEP) break;
  }
  return out;
}
