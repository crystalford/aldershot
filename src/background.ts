/**
 * WHAT IS GOING ON IN THE BACKGROUND (decision 96), for the top bar of every
 * page: clips coming down, a video being read, Scout out, a file being made.
 *
 * Each was said on the page it belonged to and nowhere else, so leaving that
 * page looked like it had stopped. The owner, 26 Dec 2026: "there should
 * probably be indicators on aldershot of what is actually going on, loading,
 * even if it is in the background."
 */
import { huntsOut } from "./film-hunt-run.ts";
import { online } from "./home-fetch.ts";
import { activeJobs } from "./jobs.ts";

export interface Doing {
  says: string;
  /** What it is for: a project's name, or a video's. */
  of: string | null;
  href: string | null;
}

/** What each kind of job is doing, as somebody would say it. */
const SAYS: Record<string, string> = {
  transcribe: "Reading a video",
  score: "Going through a video",
  pass: "Going through your footage",
  proxy: "Making a light copy of a video",
  render: "Making a video file",
  shorts: "Putting captions on a short",
  scout: "Scout is looking",
  draw: "Sketch is drawing",
  stage: "The video is being directed",
  scene: "A scene is being made",
  words: "Cutting clips on their words",
  seen: "Looking at your footage",
  rant: "Making music of what they said",
  open: "Bringing in what you linked",
  piece: "Drawing what was made for it",
  backtalk: "Putting in what you said",
  faces: "Finding faces, and who or what to stay on",
  tts: "Making a voice",
  page: "Reading a page",
  frame: "Looking at your photos",
  read: "A voice is reading a video",
  voice: "Making a voice",
  "mail-draft": "Claude is writing a reply",
};

export async function inBackground(db: D1Database, userId: string, now = Date.now(), /** The clips coming down are said beside this, by the downloader's own place in the bar (src/home-now.ts). */ clipsSaid = false): Promise<Doing[]> {
  const [found, hunts, clips, fetcher] = await Promise.all([
    activeJobs(db, userId),
    huntsOut(db, userId),
    db
      .prepare(
        `SELECT j.project_id AS id, p.title AS title, COUNT(*) AS n FROM home_fetch_jobs j LEFT JOIN v2_projects p ON p.id = j.project_id
         WHERE j.user_id = ? AND (j.status = 'claimed' OR (j.status = 'queued' AND (j.not_before IS NULL OR j.not_before <= ?))) GROUP BY j.project_id ORDER BY MIN(j.created_at)`,
      )
      .bind(userId, now)
      .all<{ id: string; title: string | null; n: number }>(),
    db.prepare("SELECT seen_at FROM home_fetchers WHERE user_id = ?").bind(userId).first<{ seen_at: number | null }>(),
  ]);
  /* A step of Scout's is part of the line above it, which is there between the steps too. */
  const jobs = found.filter((j) => j.type !== "hunt");
  const out: Doing[] = (clipsSaid ? [] : clips.results ?? []).map((r) => ({
    says: `${r.n} clip${r.n === 1 ? "" : "s"} ${online(fetcher?.seen_at ?? null, now) ? "downloading" : "waiting for your computer"}`,
    of: r.title,
    href: `/p/${r.id}`,
  }));
  for (const h of hunts) out.push({ says: `Scout is looking for ${h.n === 1 ? "a clip" : `${h.n} clips`}`, of: h.title, href: `/p/${h.project}` });
  if (!jobs.length) return out;
  /* What each job is for: its project, or the video it is reading. */
  const { results } = await db
    .prepare(
      `SELECT r.value AS ref, COALESCE(p.id, sp.id, rp.id) AS project, COALESCE(p.title, sp.title, rp.title, s.title) AS title, s.id AS source
       FROM json_each(?) r
       LEFT JOIN v2_projects p ON p.id = r.value
       LEFT JOIN scout_runs sr ON sr.id = r.value LEFT JOIN v2_projects sp ON sp.id = sr.project_id
       LEFT JOIN renders re ON re.id = r.value LEFT JOIN v2_projects rp ON rp.id = re.project_id
       LEFT JOIN sources s ON s.id = r.value`,
    )
    .bind(JSON.stringify([...new Set(jobs.map((j) => j.ref_id).filter(Boolean))]))
    .all<{ ref: string; project: string | null; title: string | null; source: string | null }>();
  const about = new Map((results ?? []).map((r) => [r.ref, r]));
  const seen = new Set<string>();
  for (const j of jobs) {
    const a = about.get(j.ref_id ?? ""), says = SAYS[j.type] ?? "Working";
    /* The same work on the same thing is one line. */
    if (seen.has(`${says} ${j.ref_id}`)) continue;
    seen.add(`${says} ${j.ref_id}`);
    out.push({ says: j.pct > 0 && j.pct < 100 ? `${says}, ${j.pct}% done` : says, of: a?.title ?? null, href: a?.project ? `/p/${a.project}` : a?.source ? `/sources/${a.source}` : null });
  }
  return out;
}
