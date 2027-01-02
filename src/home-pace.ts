/**
 * HOW FAST YOUTUBE IS ASKED FOR THINGS, LEARNT (decision 160), and since
 * decision 174 worked out on the person's own computer, by the one program that
 * asks for both sites (src/home-one-agent.ts).
 *
 * The owner, 29 Dec 2026: "if it ever encounters some YouTube restriction,
 * then we also dial it back a little bit again." It says no number, so the only
 * thing that knows is what happened: every time it asks for a rest is written
 * down with how many it had been asked for in the hour before, and the pace is
 * worked out from that list. A step slower each time, a step faster after
 * QUIET_MS without being asked.
 *
 * The program sends what it is going by with every question, and it is kept
 * here. This says it on a page, in the same numbers. For the older program,
 * which leaves the pace to the site, it also still decides.
 */

import { stoppedBy, troubleIn } from "./home-trouble.ts";

/** The most in any hour, look-ups counted, a step slower each time. */
export const PACES = [20, 12, 8, 4];
/** This long without YouTube asking for a rest, and it goes a step faster. */
export const QUIET_MS = 3 * 86_400_000;
/** How long YouTube is left alone when it asks: longer for each time in a day. */
export const PAUSE_MS = [60, 120, 240].map((m) => m * 60_000);
const HOUR = 3_600_000, DAY = 86_400_000, KEPT = 20;

/** YouTube asked for a rest: when, and how many it had been asked for in the hour before. */
export interface Told { at: number; hour: number }
/** What the program's row says. */
export interface PaceRow { pause_until?: number | null; asked?: string | null; told?: string | null; /** What it was refused, and where (src/home-trouble.ts). */ trouble?: string | null }
/** Why nothing is being asked of YouTube, until when, and how many an hour it takes after. "pace" is only the time between two. */
export interface Rest { until: number; why: "asked" | "enough" | "pace"; most: number; /** What YouTube refused and its words, when that is why. */ said?: string | null }

const list = <T>(s: string | null | undefined): T[] => { try { const v = JSON.parse(s || "[]") as unknown; return Array.isArray(v) ? (v as T[]) : []; } catch { return []; } };
const askedLately = (row: PaceRow | null | undefined, now: number): number[] => list<number>(row?.asked).filter((t) => typeof t === "number" && t > now - HOUR && t <= now);
export const askedOf = (row: PaceRow | null | undefined): number[] => list<number>(row?.asked).filter((t) => typeof t === "number");
export const toldOf = (row: PaceRow | null | undefined, now = Date.now()): Told[] => list<Told>(row?.told).filter((t) => typeof t?.at === "number" && t.at <= now).sort((a, b) => a.at - b.at);

/** How many steps slower than it starts, from the times it was asked. */
export function stepOf(told: readonly Told[], now: number): number {
  let step = 0, last = 0;
  for (const t of told) { step = Math.min(PACES.length - 1, Math.max(0, step - Math.floor((t.at - last) / QUIET_MS)) + 1); last = t.at; }
  return Math.max(0, step - Math.floor((now - last) / QUIET_MS));
}
/** The most it takes in an hour now, and how many it has. */
export const paceNow = (row: PaceRow | null | undefined, now = Date.now()): { most: number; used: number } => ({ most: PACES[stepOf(toldOf(row, now), now)], used: askedLately(row, now).length });

/** Seconds from the start of one to the start of the next: spread over the hour, not all at once and then nothing. "No bursts" (the owner, 29 Dec 2026). */
export const betweenS = (most: number): number => 3600 / most;
/** What a row holds, as the program has it. */
export const paceIn = (row: PaceRow): { pause_until: number; asked: number[]; told: Told[] } => ({ pause_until: row.pause_until ?? 0, asked: list<number>(row.asked).filter((t) => typeof t === "number"), told: list<Told>(row.told).filter((t) => typeof t?.at === "number" && typeof t.hour === "number") });
/** What a program says it is going by, or null for something that isn't that. */
export function readPace(v: unknown): { pause_until: number; asked: number[]; told: Told[] } | null {
  const p = v as { pause_until?: unknown; asked?: unknown; told?: unknown } | null, time = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n) && n >= 0 && n < 1e14;
  if (!p || typeof p !== "object" || !time(p.pause_until) || !Array.isArray(p.asked) || !Array.isArray(p.told) || !p.asked.every(time) || !p.told.every((t) => time((t as Told | null)?.at) && time((t as Told).hour))) return null;
  return { pause_until: Math.round(p.pause_until), asked: p.asked.slice(-50).map(Math.round), told: (p.told as Told[]).slice(-KEPT).map((t) => ({ at: Math.round(t.at), hour: Math.round(t.hour) })) };
}

export function restOf(row: PaceRow | null | undefined, now = Date.now()): Rest | null {
  const { most, used } = paceNow(row, now);
  if (row?.pause_until && row.pause_until > now) return { until: row.pause_until, why: "asked", most, said: stoppedBy(troubleIn(row.trouble), now) };
  const lately = askedLately(row, now);
  if (used >= most) return { until: lately[used - most] + HOUR, why: "enough", most };
  const last = lately[used - 1], until = used ? last + betweenS(most) * 1000 : 0;
  return until > now ? { until, why: "pace", most } : null;
}
/** The same for a page. The time between two is its pace and isn't said, and nor is a wait that is nearly over. */
export const restShown = (row: PaceRow | null | undefined, now = Date.now()): Rest | null => { const r = restOf(row, now); return r && r.why !== "pace" && r.until - now > 90_000 ? r : null; };

/** The seconds the next ones wait their turn, beside the `each` it takes to fetch one: a breath, or what is left of the gap from the start of one to the start of the next. */
export const waitsS = (at: { most: number }, n: number, turnS: number, each: number): number => n * Math.max(turnS, betweenS(at.most) - each);

const rowOf = (db: D1Database, userId: string): Promise<PaceRow | null> => db.prepare("SELECT pause_until, asked, told, trouble FROM home_fetchers WHERE user_id = ?").bind(userId).first<PaceRow>();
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
    ? rest.said
      ? `${rest.said} Your computer is waiting, and tries again by itself in about ${about}, at up to ${rest.most} videos an hour.`
      : `YouTube asked your computer to slow down, so it’s waiting. It carries on by itself in about ${about}, at up to ${rest.most} videos an hour.`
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
