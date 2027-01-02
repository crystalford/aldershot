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
 *
 * AND WHAT ISN'T A CLIP (decision 251; the owner, 1 Jan 2027, told that eight
 * previews were waiting: "then why is the downloader clear there is nothing
 * waiting"). A look at a video before it is used, its captions and a search
 * are asked of YouTube by the same computer, at the same pace, and were in
 * none of this. They are things waiting like any other, and when the next may
 * go is said. So is whose turn it has been: "I don't see Canopticon's pass
 * through." The pace it keeps is one list for both apps, and what in it isn't
 * ours is theirs.
 */
import { aboutSays, paceOf, placeSays, tillIn, WORKING_MS } from "./home-arriving.ts";
import { agoWords, inTurn, online, waitingSays, whyOf } from "./home-fetch.ts";
import { doingOf, isSpeed, type Doing, type Speed } from "./home-one.ts";
import { lessSays, troubleIn } from "./home-trouble.ts";
import { askedOf, PACES, paceNow, restOf, restSays, restShown, type PaceRow } from "./home-pace.ts";

export interface OneFetch {
  what: string;
  /** The project it is for, and where that is. */
  of: string | null;
  href: string | null;
  says: string;
}
/** What it is doing to the internet connection, which other people may be on (decision 179). */
export interface NetNow { says: string; today: string; paused: boolean; speed: Speed }
export interface ComputerNow {
  state: "working" | "ready" | "resting" | "off" | "paused";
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
  net: NetNow;
  /** Its captions or small pictures refused, while the clips carry on (src/home-trouble.ts). */
  less: string[];
  /** Whose things YouTube has been asked for in the last hour, for a program that works for both. */
  turns: string | null;
}

/** How many of each it lists, and how far back "just came" and "didn't come" go. */
const NEXT_SHOWN = 4, CAME_SHOWN = 3, FAILED_SHOWN = 3, CAME_MS = 6 * 3_600_000, FAILED_MS = 24 * 3_600_000;

interface Row { project_id: string; section: string; title: string | null; channel: string | null; url: string; status: string; error: string | null; claimed_at: number | null; done_at: number | null; upload_id: string | null; beat_at: number | null; of: string | null; kind: string | null }

const dayWords = (day: string): string => (day ? new Date(`${day}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" }) : "that day");
const sentence = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
const whatOf = (r: Row): string => r.title || (r.channel ? `A clip from ${r.channel}` : "A clip");
const one = (r: Row, says: string): OneFetch => ({ what: whatOf(r), of: r.of, href: r.of === null ? null : `/p/${r.project_id}`, says });

/** What it said it was doing goes stale: it says so every ten seconds while it is busy. */
const DOING_MS = 60_000;
/** A size as somebody would say it. */
export function sizeSays(bytes: number): string {
  if (bytes >= 1e9) return `${(bytes / 1e9).toFixed(1)} GB`;
  return bytes >= 1e6 ? `${Math.round(bytes / 1e6)} MB` : bytes > 0 ? "under 1 MB" : "nothing";
}
/** Megabits a second, as an internet plan is sold and a speed test says it. */
export const speedSays = (rate: number): string => { const m = (rate * 8) / 1e6; return m >= 10 ? `${Math.round(m)} megabits a second` : `${m.toFixed(1)} megabits a second`; };
function netSays(d: Doing | null, fresh: boolean, on: boolean, paused: boolean, old: boolean): string {
  if (!on) return "It isn’t running, so it isn’t using your internet.";
  if (old) return "The version on your computer has no speed limit. It updates itself to one that does when it finishes what it is on.";
  if (paused) return d?.what === "paused" ? "Paused. It isn’t using your internet." : "Pausing. It stops in a few seconds if it is busy, or within a minute if it isn’t.";
  if (!d || !fresh || d.what === "nothing" || d.what === "paused") return "It isn’t using your internet right now.";
  if (d.what === "working") return "Cutting a clip on your computer. It isn’t using your internet right now.";
  const whose = d.for === "canopticon" ? " for Canopticon" : "", at = d.rate > 0 ? ` at ${speedSays(d.rate)}` : "";
  return d.what === "getting" ? `Downloading${whose}${at}, ${sizeSays(d.bytes)} so far.` : `Sending a clip${whose ? " to Canopticon" : " here"}${at}${d.of ? `, ${sizeSays(d.bytes)} of ${sizeSays(d.of)}` : ""}.`;
}

/** A look or a search, waiting, being done or back. A video's pictures and its words are got in one go, and are one thing. */
interface LookRow { kind: string; ask: string; hunt_id: string; status: string; claimed_at: number | null; done_at: number | null }
interface Thing { key: string; search: boolean; project: string | null; claimed: number | null; done: number | null; open: boolean }
export function thingsOf(rows: readonly LookRow[]): Thing[] {
  const out = new Map<string, Thing>();
  for (const r of rows) {
    const search = r.kind === "search", key = search ? r.ask : r.ask.slice(0, 11), k = `${search} ${key}`, was = out.get(k), open = r.status === "queued" || r.status === "claimed";
    const project = /^(?:see|line|said):([\w-]{20,})/.exec(r.hunt_id)?.[1] ?? null;
    out.set(k, { key, search, project: was?.project ?? project, claimed: r.status === "claimed" ? r.claimed_at : was?.claimed ?? null, done: Math.max(was?.done ?? 0, r.done_at ?? 0) || null, open: open || (was?.open ?? false) });
  }
  return [...out.values()];
}
/** How near to being taken a thing of ours was asked of YouTube: the pace is written down first, and the site told after. */
const TURN_MS = 90_000;
/** Of what YouTube was asked for in the last hour, how many were ours and how many Canopticon's. */
export function turnsOf(asked: readonly number[], ours: readonly number[], now: number): { ours: number; theirs: number } {
  const hour = asked.filter((t) => t > now - 3_600_000 && t <= now), mine = hour.filter((t) => ours.some((c) => Math.abs(c - t) < TURN_MS)).length;
  return { ours: mine, theirs: hour.length - mine };
}
/** Minutes until something, as somebody would say it. */
const inSays = (ms: number): string => { const m = Math.round(ms / 60_000); return m < 1 ? "now" : m === 1 ? "in a minute" : m < 90 ? `in ${m} minutes` : `in ${Math.round(m / 60)} hours`; };

/** Null for a person who hasn't got it. Reads, and writes nothing. */
export async function computerNow(db: D1Database, userId: string, now = Date.now()): Promise<ComputerNow | null> {
  const f = await db.prepare("SELECT seen_at, pause_until, asked, told, trouble, doing, doing_at, speed, paused, version FROM home_fetchers WHERE user_id = ?").bind(userId).first<{ seen_at: number | null; doing: string | null; doing_at: number | null; speed: string | null; paused: number; version: string | null } & PaceRow>();
  if (!f) return null;
  const from = "FROM home_fetch_jobs j LEFT JOIN v2_projects p ON p.id = j.project_id WHERE j.user_id = ?";
  const cols = "j.project_id, j.section, j.title, j.channel, j.url, j.status, j.error, j.claimed_at, j.done_at, j.upload_id, j.beat_at, p.title AS of, p.kind AS kind";
  const list = async (where: string, ...bind: unknown[]) => (await db.prepare(`SELECT ${cols} ${from} AND ${where}`).bind(userId, ...bind).all<Row>()).results ?? [];
  /* A month of them are kept: only what is open, or came back lately, is read. */
  const looked = db.prepare("SELECT kind, ask, hunt_id, status, claimed_at, done_at FROM home_looks WHERE user_id = ?1 AND (status IN ('queued', 'claimed') OR done_at > ?2) AND hunt_id NOT LIKE 'said:%' ORDER BY created_at, rowid LIMIT 400").bind(userId, now - CAME_MS).all<LookRow>();
  const ourTurns = db.prepare("SELECT claimed_at AS t FROM home_looks WHERE user_id = ?1 AND claimed_at > ?2 UNION SELECT claimed_at FROM home_fetch_jobs WHERE user_id = ?1 AND claimed_at > ?2").bind(userId, now - 3_700_000).all<{ t: number }>();
  const [going, queued, count, came, failed, each, looks, mine] = await Promise.all([
    list("j.status = 'claimed' ORDER BY j.claimed_at DESC LIMIT 1"),
    list(`j.status = 'queued' AND (j.not_before IS NULL OR j.not_before <= ?) ORDER BY ${inTurn("j.")} LIMIT ${NEXT_SHOWN}`, now),
    db.prepare("SELECT COUNT(*) AS n FROM home_fetch_jobs WHERE user_id = ? AND status = 'queued' AND (not_before IS NULL OR not_before <= ?)").bind(userId, now).first<{ n: number }>(),
    list(`j.status = 'done' AND j.done_at >= ? ORDER BY j.done_at DESC LIMIT ${CAME_SHOWN}`, now - CAME_MS),
    list(`j.status = 'failed' AND COALESCE(j.claimed_at, j.created_at) >= ? ORDER BY j.created_at DESC LIMIT ${FAILED_SHOWN}`, now - FAILED_MS),
    paceOf(db, userId),
    looked, ourTurns,
  ]);
  const things = thingsOf(looks.results ?? []), open = things.filter((t) => t.open && !t.claimed), busy = things.find((t) => t.open && t.claimed), back = things.filter((t) => !t.open && t.done).sort((a, b) => b.done! - a.done!).slice(0, CAME_SHOWN);
  /* What each is called, where the person has it saved. */
  const named = [...(busy ? [busy] : []), ...open.slice(0, NEXT_SHOWN), ...back].filter((t) => !t.search), ids = [...new Set(named.map((t) => t.key))], projects = [...new Set([...(busy ? [busy] : []), ...open.slice(0, NEXT_SHOWN), ...back].flatMap((t) => (t.project ? [t.project] : [])))];
  const names = new Map<string, string>(), of = new Map<string, string>();
  if (ids.length) for (const m of (await db.prepare(`SELECT url, title FROM material WHERE user_id = ? AND title IS NOT NULL AND (${ids.map(() => "instr(url, ?) > 0").join(" OR ")}) LIMIT 40`).bind(userId, ...ids).all<{ url: string; title: string }>()).results ?? []) { const id = ids.find((x) => m.url.includes(x)); if (id) names.set(id, m.title); }
  if (projects.length) for (const p of (await db.prepare(`SELECT id, title FROM v2_projects WHERE user_id = ? AND id IN (${projects.map(() => "?").join(", ")})`).bind(userId, ...projects).all<{ id: string; title: string }>()).results ?? []) of.set(p.id, p.title);
  const shownThing = (t: Thing, says: string): OneFetch => ({ what: t.search ? `Search YouTube: ${t.key}` : `Look at ${names.has(t.key) ? `“${names.get(t.key)}”` : "a video"}`, of: t.project ? of.get(t.project) ?? null : null, href: t.project && of.has(t.project) ? `/p/${t.project}` : null, says });
  const g = going[0], since = g ? g.claimed_at ?? now : null, waiting = Number(count?.n ?? 0), left = waiting + (g ? 1 : 0), asks = open.length + (busy ? 1 : 0);
  /* An older program says nothing while it is fetching, so a clip begun a little while ago is as good a sign of it as a question. */
  const on = online(f.seen_at, now) || (since !== null && !g!.beat_at && now - since < WORKING_MS), shownRest = !g && !busy && (waiting || asks) ? restShown(f, now) : null, /* With only looks waiting, a full hour is the pace like any other wait, and when the next goes is what is said. */ rest = shownRest && (waiting || shownRest.why === "asked") ? shownRest : null;
  const d = f.doing ? doingOf(JSON.parse(f.doing)) : null, fresh = f.doing_at !== null && now - f.doing_at < DOING_MS, paused = Boolean(f.paused);
  /* Busy for the other site, with nothing of ours in hand. */
  const theirs = fresh && !g && d?.for === "canopticon" && (d.what === "getting" || d.what === "sending"), state = !on ? "off" : paused ? "paused" : theirs ? "working" : rest ? "resting" 
    : left || busy ? "working" : asks ? "resting" : "ready", partway = !on && Boolean(g);
  /* With nothing but clips they are clips, and with anything else they are things. */
  const at = paceNow(f, now), total = left + asks, clips = (n: number) => `${n} clip${n === 1 ? "" : "s"}`, all = asks ? `${total} thing${total === 1 ? "" : "s"}` : clips(left);
  const turn = restOf(f, now), soon = turn ? inSays(turn.until - now) : "now", t60 = turnsOf(askedOf(f), (mine.results ?? []).map((x) => x.t), now);
  const slow = at.most < PACES[0] ? ` YouTube has been turning your computer away, so it asks for ${at.most} things an hour at most.` : "", looksSay = `${asks} ${asks === 1 ? "is a look or a search a chat asked for" : "are looks and searches a chat asked for"}`;
  const till = each && left ? aboutSays(tillIn(each, since, waiting - 1, now, at)) : null;
  return {
    state,
    says: state === "off" ? (total ? `${partway ? "Downloader stopped" : "Computer off"}, ${all} waiting` : "Computer off") : state === "resting" ? (rest ? `Downloader waiting, ${all} to go` : `${all} waiting, next ${soon}`) : state === "paused" ? `Downloader paused${total ? `, ${all} waiting` : ""}` : theirs ? "Downloading for Canopticon" : state === "ready" ? "Downloader ready" : !left ? `Looking at YouTube${open.length ? `, ${open.length} more waiting` : ""}` : `Downloading ${clips(left)}${till ? `, ${till}` : ""}`,
    line: state === "off"
      ? total ? waitingSays(f.seen_at, now, partway) : f.seen_at === null ? "The home downloader hasn’t started yet." : `Your computer last checked in ${agoWords(f.seen_at, now)}. Nothing is waiting for it.`
      : paused ? `You paused the home downloader, for Aldershot and Canopticon.${total ? ` ${all} ${total === 1 ? "is" : "are"} waiting here.` : ""}`
      : theirs ? `Your computer is downloading for Canopticon.${total ? ` ${all} waiting here.` : ""}`
      : rest ? `${restSays(rest, now)} ${all} to go.`
      : state === "resting" ? `Your computer is on. ${all} waiting, and the next goes ${soon}.${slow}`
      : state === "working" && !left ? `Your computer is looking at a video on YouTube.${open.length ? ` ${open.length} more waiting.${slow}` : ""}`
      : state === "ready" ? `Your computer is on, with nothing to download. It checked in ${agoWords(f.seen_at, now)}.` : `Your computer is downloading. ${clips(left)} to go${till ? `, ${till}` : ""}.${asks ? ` ${looksSay}.` : ""}`,
    now: g && on ? { ...one(g, g.upload_id ? "Downloaded, coming in now" : each ? `${aboutSays(tillIn(each, since, -1, now, at))} left` : "Downloading now"), since: since!, each: g.upload_id ? null : each } : busy && on ? { ...shownThing(busy, "Looking now"), since: busy.claimed!, each: null } : null,
    next: [...open.slice(0, NEXT_SHOWN).map((t, k) => shownThing(t, k ? "After that" : on && !paused ? `Goes ${soon}` : "Next")), ...queued.map((r, k) => one(r, `${placeSays(k)}${on && !rest && each ? `, ${aboutSays(tillIn(each, since, k, now, at))}` : ""}`))].slice(0, NEXT_SHOWN),
    more: Math.max(0, waiting + open.length - Math.min(NEXT_SHOWN, queued.length + open.length)),
    came: [...came.map((r) => ({ at: r.done_at ?? 0, x: one(r, `Came in ${agoWords(r.done_at, now)}`) })), ...back.map((t) => ({ at: t.done!, x: shownThing(t, `Came back ${agoWords(t.done, now)}`) }))].sort((a, b) => b.at - a.at).slice(0, CAME_SHOWN).map((c) => c.x),
    failed: failed.map((r) => one(r, `${sentence(whyOf(r.error))}.`)),
    less: on && !paused ? lessSays(troubleIn(f.trouble), now) : [],
    turns: f.version?.startsWith("one-") && on ? `It asks YouTube for Aldershot and Canopticon in turn. In the last hour: ${t60.ours || "nothing"} for Aldershot, ${t60.theirs || "nothing"} for Canopticon.` : null,
    net: {
      says: netSays(d, fresh, on, paused, f.version !== null && !f.doing),
      /* Its own day, by the clock of the computer it is on: two days old at most, and then it is no longer today. */
      today: d && f.doing_at !== null && now - f.doing_at < 26 * 3_600_000 ? `On ${dayWords(d.day)}: ${sizeSays(d.down)} downloaded, ${sizeSays(d.up)} sent.` : "",
      paused, speed: isSpeed(f.speed) ? f.speed : "gentle",
    },
  };
}
