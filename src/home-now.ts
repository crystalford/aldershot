/**
 * THE HOME DOWNLOADER, IN THE BAR OF EVERY PAGE (decision 104).
 *
 * The owner, 27 Dec 2026: "basically we have no idea when the home downloader
 * is doing stuff, how long it will take, or anything." Decision 96 said it
 * while it was working, on the film's own page and as one line among others
 * in the bar, and said nothing when it wasn't: so no sign could mean that
 * everything was in, that the computer was off, or that nobody had asked it.
 *
 * So for a person who has it, it is always there and always says which: ready
 * with nothing to do, downloading with how many and how long, waiting because
 * YouTube asked it to, stopped partway, or off (decision 158). Opened,
 * it is what it is on, what is next, what has just come, and what didn't.
 * Whatever project each is for, since the computer takes them in turn.
 */
import { aboutSays, paceOf, placeSays, tillIn, WORKING_MS } from "./home-arriving.ts";
import { agoWords, online, waitingSays, whyOf } from "./home-fetch.ts";
import { paceNow, restSays, restShown, type PaceRow } from "./home-pace.ts";

export interface OneFetch {
  what: string;
  /** The project it is for, and where that is. */
  of: string | null;
  href: string | null;
  says: string;
}
export interface ComputerNow {
  state: "working" | "ready" | "resting" | "off";
  /** In the bar: short. */
  says: string;
  /** Under it, opened: a sentence. */
  line: string;
  now: (OneFetch & { since: number; each: number | null }) | null;
  next: OneFetch[];
  /** More waiting than `next` shows. */
  more: number;
  came: OneFetch[];
  failed: OneFetch[];
}

/** How many of each it lists, and how far back "just came" and "didn't come" go. */
const NEXT_SHOWN = 4, CAME_SHOWN = 3, FAILED_SHOWN = 3, CAME_MS = 6 * 3_600_000, FAILED_MS = 24 * 3_600_000;

interface Row { project_id: string; section: string; title: string | null; channel: string | null; url: string; status: string; error: string | null; claimed_at: number | null; done_at: number | null; upload_id: string | null; beat_at: number | null; of: string | null; kind: string | null }

const sentence = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
const whatOf = (r: Row): string => r.title || (r.channel ? `A clip from ${r.channel}` : "A clip");
const one = (r: Row, says: string): OneFetch => ({ what: whatOf(r), of: r.of, href: r.of === null ? null : `/p/${r.project_id}`, says });

/** Null for a person who hasn't got it. Reads, and writes nothing. */
export async function computerNow(db: D1Database, userId: string, now = Date.now()): Promise<ComputerNow | null> {
  const f = await db.prepare("SELECT seen_at, pause_until, asked, told FROM home_fetchers WHERE user_id = ?").bind(userId).first<{ seen_at: number | null } & PaceRow>();
  if (!f) return null;
  const from = "FROM home_fetch_jobs j LEFT JOIN v2_projects p ON p.id = j.project_id WHERE j.user_id = ?";
  const cols = "j.project_id, j.section, j.title, j.channel, j.url, j.status, j.error, j.claimed_at, j.done_at, j.upload_id, j.beat_at, p.title AS of, p.kind AS kind";
  const list = async (where: string, ...bind: unknown[]) => (await db.prepare(`SELECT ${cols} ${from} AND ${where}`).bind(userId, ...bind).all<Row>()).results ?? [];
  const [going, queued, count, came, failed, each] = await Promise.all([
    list("j.status = 'claimed' ORDER BY j.claimed_at DESC LIMIT 1"),
    list(`j.status = 'queued' AND (j.not_before IS NULL OR j.not_before <= ?) ORDER BY j.tries, j.created_at, j.rowid LIMIT ${NEXT_SHOWN}`, now),
    db.prepare("SELECT COUNT(*) AS n FROM home_fetch_jobs WHERE user_id = ? AND status = 'queued' AND (not_before IS NULL OR not_before <= ?)").bind(userId, now).first<{ n: number }>(),
    list(`j.status = 'done' AND j.done_at >= ? ORDER BY j.done_at DESC LIMIT ${CAME_SHOWN}`, now - CAME_MS),
    list(`j.status = 'failed' AND COALESCE(j.claimed_at, j.created_at) >= ? ORDER BY j.created_at DESC LIMIT ${FAILED_SHOWN}`, now - FAILED_MS),
    paceOf(db, userId),
  ]);
  const g = going[0], since = g ? g.claimed_at ?? now : null, waiting = Number(count?.n ?? 0), left = waiting + (g ? 1 : 0);
  /* An older program says nothing while it is fetching, so a clip begun a little while ago is as good a sign of it as a question. */
  const on = online(f.seen_at, now) || (since !== null && !g!.beat_at && now - since < WORKING_MS), rest = !g && waiting ? restShown(f, now) : null, state = !on ? "off" : rest ? "resting" : left ? "working" : "ready", partway = !on && Boolean(g);
  const at = paceNow(f, now), clips = (n: number) => `${n} clip${n === 1 ? "" : "s"}`, till = each && left ? aboutSays(tillIn(each, since, waiting - 1, now, at)) : null;
  return {
    state,
    says: state === "off" ? (left ? `${partway ? "Downloader stopped" : "Computer off"}, ${clips(left)} waiting` : "Computer off") : state === "resting" ? `Downloader waiting, ${clips(left)} to go` : state === "ready" ? "Downloader ready" : `Downloading ${clips(left)}${till ? `, ${till}` : ""}`,
    line: state === "off"
      ? left ? waitingSays(f.seen_at, now, partway) : f.seen_at === null ? "The home downloader hasn’t started yet." : `Your computer last checked in ${agoWords(f.seen_at, now)}. Nothing is waiting for it.`
      : rest ? `${restSays(rest, now)} ${clips(left)} to go.`
      : state === "ready" ? `Your computer is on, with nothing to download. It checked in ${agoWords(f.seen_at, now)}.` : `Your computer is downloading. ${clips(left)} to go${till ? `, ${till}` : ""}.`,
    now: g && on ? { ...one(g, g.upload_id ? "Downloaded, coming in now" : each ? `${aboutSays(tillIn(each, since, -1, now, at))} left` : "Downloading now"), since: since!, each: g.upload_id ? null : each } : null,
    next: queued.map((r, k) => one(r, `${placeSays(k)}${on && !rest && each ? `, ${aboutSays(tillIn(each, since, k, now, at))}` : ""}`)),
    more: Math.max(0, waiting - queued.length),
    came: came.map((r) => one(r, `Came in ${agoWords(r.done_at, now)}`)),
    failed: failed.map((r) => one(r, `${sentence(whyOf(r.error))}.`)),
  };
}
