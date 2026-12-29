/**
 * HOW FAST THE HOME DOWNLOADER ASKS YOUTUBE FOR THINGS, LEARNT (decision 160).
 *
 * The owner, 29 Dec 2026: "if it ever encounters some YouTube restriction,
 * then we also dial it back a little bit again." Sixty an hour was a guess
 * from somebody else's guide, and YouTube objected to it the same morning.
 * It says no number, so the only thing that knows is what happened: every
 * time it asks for a rest is written down with how many it had been asked for
 * in the hour before, and the pace is worked out from that list. A step
 * slower each time, a step faster after QUIET_MS without being asked.
 *
 * All of it is the site's: the program is handed nothing from YouTube until it
 * is time, and carries on with whatever isn't. Nothing is worked out twice and
 * nothing on anybody's computer has to change for the pace to.
 */

/** The most in any hour, look-ups counted, a step slower each time. */
export const PACES = [30, 20, 12, 6];
/** This long without YouTube asking for a rest, and it goes a step faster. */
export const QUIET_MS = 3 * 86_400_000;
/**
 * The first few in an hour go one after the other: somebody waiting on one clip isn't what YouTube minds. Not in the hour after a rest it asked for (`slow`): the
 * owner, 29 Dec 2026: "Come back slowly after a pause … Send one, wait the full gap, and allow no burst until an hour has gone by without trouble."
 */
export const BURST = 5;
/** How long YouTube is left alone when it asks: longer for each time in a day. */
export const PAUSE_MS = [60, 120, 240].map((m) => m * 60_000);
const HOUR = 3_600_000, DAY = 86_400_000, KEPT = 20;
/** What fetching one takes on its own, roughly, off the time between two. */
const TAKES_S = 20;

/** YouTube asked for a rest: when, and how many it had been asked for in the hour before. */
export interface Told { at: number; hour: number }
/** What the program's row says. */
export interface PaceRow { pause_until?: number | null; asked?: string | null; told?: string | null }
/** Why nothing is being asked of YouTube, until when, and how many an hour it takes after. "pace" is only the time between two. */
export interface Rest { until: number; why: "asked" | "enough" | "pace"; most: number }

const list = <T>(s: string | null | undefined): T[] => { try { const v = JSON.parse(s || "[]") as unknown; return Array.isArray(v) ? (v as T[]) : []; } catch { return []; } };
const askedLately = (row: PaceRow | null | undefined, now: number): number[] => list<number>(row?.asked).filter((t) => typeof t === "number" && t > now - HOUR && t <= now);
export const toldOf = (row: PaceRow | null | undefined, now = Date.now()): Told[] => list<Told>(row?.told).filter((t) => typeof t?.at === "number" && t.at <= now).sort((a, b) => a.at - b.at);

/** Fewer than this in the hour before, not long after a rest, and it wasn't the pace that was minded: the rest before it was too short, and the next one is longer (`PAUSE_MS`). */
export const PACE_FROM = 3;
/** How many steps slower than it starts, from the times it was asked. */
export function stepOf(told: readonly Told[], now: number): number {
  let step = 0, last = 0;
  for (const t of told) { step = Math.min(PACES.length - 1, Math.max(0, step - Math.floor((t.at - last) / QUIET_MS)) + (t.hour < PACE_FROM && last && t.at - last < 6 * HOUR ? 0 : 1)); last = t.at; }
  return Math.max(0, step - Math.floor((now - last) / QUIET_MS));
}
/** The most it takes in an hour now, and how many it has. */
export const paceNow = (row: PaceRow | null | undefined, now = Date.now()): { most: number; used: number; gently: boolean } => ({ most: PACES[stepOf(toldOf(row, now), now)], used: askedLately(row, now).length, gently: slow(row, now) });

/** A rest it asked for was up less than an hour ago: one at a time, each after the whole gap. */
export const slow = (row: PaceRow | null | undefined, now = Date.now()): boolean => Boolean(row?.pause_until && row.pause_until <= now && now - row.pause_until < HOUR);
/** Seconds from the start of one to the start of the next, with this many already asked for in the hour: spread over it, not all at once and then nothing. */
export const betweenS = (used: number, most: number, gently = false): number => (used < BURST && !(gently && used) ? 0 : 3600 / most);

export function restOf(row: PaceRow | null | undefined, now = Date.now()): Rest | null {
  const { most, used, gently } = paceNow(row, now);
  if (row?.pause_until && row.pause_until > now) return { until: row.pause_until, why: "asked", most };
  const lately = askedLately(row, now);
  if (used >= most) return { until: lately[used - most] + HOUR, why: "enough", most };
  const last = lately[used - 1], until = used ? last + betweenS(used, most, gently) * 1000 : 0;
  return until > now ? { until, why: "pace", most } : null;
}
/** The same for a page. The time between two is its pace and isn't said, and nor is a wait that is nearly over. */
export const restShown = (row: PaceRow | null | undefined, now = Date.now()): Rest | null => { const r = restOf(row, now); return r && r.why !== "pace" && r.until - now > 90_000 ? r : null; };

/** The seconds each of the next ones waits its turn, beside being fetched. */
export const waitsS = (at: { most: number; used: number; gently?: boolean }, n: number, turnS: number): number => { let s = 0; for (let k = 0; k < n; k++) s += Math.max(turnS, betweenS(at.used + k, at.most, at.gently) - TAKES_S); return s; };

const rowOf = (db: D1Database, userId: string): Promise<PaceRow | null> => db.prepare("SELECT pause_until, asked, told FROM home_fetchers WHERE user_id = ?").bind(userId).first<PaceRow>();
export const resting = async (db: D1Database, userId: string, now = Date.now()): Promise<Rest | null> => restOf(await rowOf(db, userId), now);

/** One more thing asked of YouTube, counted for an hour. */
export async function noteAsked(db: D1Database, userId: string, now = Date.now()): Promise<void> {
  await db.prepare("UPDATE home_fetchers SET asked = ? WHERE user_id = ?").bind(JSON.stringify([...askedLately(await rowOf(db, userId), now), now]), userId).run();
}

/** YouTube asked for a rest: nothing more is asked of it until this is up, and it is written down. Said again while it is already resting, it is the same once. */
export async function restFromYouTube(db: D1Database, userId: string, now = Date.now()): Promise<number> {
  const row = await rowOf(db, userId);
  if (row?.pause_until && row.pause_until > now) return row.pause_until;
  const told = toldOf(row, now), until = now + PAUSE_MS[Math.min(PAUSE_MS.length - 1, told.filter((t) => t.at > now - DAY).length)];
  await db.prepare("UPDATE home_fetchers SET pause_until = ?, told = ? WHERE user_id = ?").bind(until, JSON.stringify([...told, { at: now, hour: askedLately(row, now).length }].slice(-KEPT)), userId).run();
  return until;
}

const times = (n: number): string => (n === 1 ? "once" : n === 2 ? "twice" : `${n} times`);
/** Why it is waiting, till when, and how it goes on. */
export const restSays = (rest: Rest, now = Date.now()): string => {
  const m = Math.max(1, Math.round((rest.until - now) / 60_000)), about = m === 1 ? "a minute" : m > 90 ? `${Math.round(m / 60)} hours` : `${m} minutes`;
  return rest.why === "asked"
    ? `YouTube asked your computer to slow down, so it’s waiting. It carries on by itself in about ${about}, at up to ${rest.most} videos an hour.`
    : `Your computer has asked YouTube for ${rest.most} videos in the last hour, which is as many as it will, so it’s waiting. It carries on by itself in about ${about}.`;
};
/** For Settings: how fast it goes, and what YouTube has had to say about that. */
export function paceSays(row: PaceRow | null | undefined, ago: (at: number) => string, now = Date.now()): string {
  const { most } = paceNow(row, now), told = toldOf(row, now).filter((t) => t.at > now - 7 * DAY), last = told.at(-1), step = stepOf(toldOf(row, now), now);
  const first = `It asks YouTube for up to ${most} videos an hour.`;
  /* How many it had asked for in the hour before, each time: what the pace is worked out from. */
  const hours = told.map((t) => t.hour).filter((n) => n > 0), after = hours.length ? `, after ${hours.length > 1 ? `${hours.slice(0, -1).join(", ")} and ${hours.at(-1)}` : hours[0]} video${hours.length === 1 && hours[0] === 1 ? "" : "s"} in an hour` : "";
  if (!last) return `${first} YouTube hasn’t asked it to slow down this week.`;
  return `${first} YouTube asked it to slow down ${times(told.length)} this week, last ${ago(last.at)}${after}.${step ? " It goes slower each time, and a step faster after three days without being asked." : ""}`;
}
