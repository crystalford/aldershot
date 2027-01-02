/**
 * WHERE PEOPLE LEAVE (decision 264). On the owner's list, 1 Jan 2027: where
 * people will leave, before it is posted, and YouTube's own drop-off laid on
 * the video after.
 *
 * AFTER, IT IS MEASURED. YouTube gives the maker of a video a table: how much
 * of it was being watched at each point. He gives that here (pasted, or the
 * file), and it is laid on the shots as they were when he gave it, so the
 * places people left are lines and clips and not percentages. Everybody loses
 * people all the time, and fastest at the start, so a place is only said where
 * they went at least twice as fast as is usual for this video.
 *
 * BEFORE, IT IS SAID AS WHAT IT IS: places that are slow, each with what makes
 * it so, counted from the video. Whether his own viewers mind is not known
 * until he has given the numbers of one. Once he has, each kind of slow place
 * carries how fast his viewers left at that kind in the videos he has given,
 * and the kinds that didn't cost him anything say so.
 *
 * No model, and nothing is asked of YouTube: it is his table, from his page.
 */
import { hasWords } from "./film-plan.ts";
import type { PlayShot } from "./film-player.ts";

/** How much was being watched: where in the video, from 0 to 1, and how many of each hundred who started. */
export interface Point { at: number; watching: number }
/** A shot as it was when the numbers were given. */
export interface WasShot { n: number; startS: number; dur: number; says: string; kinds: SlowKind[] }

const LEAST = 10;
/** The table out of YouTube Studio, however it comes: with commas or tabs, parts or hundredths, and other columns beside. Null when there isn't one in it. */
export function curveOf(text: string): Point[] | null {
  const rows = text.replace(/^\uFEFF/, "").split(/\r?\n/).map((r) => r.split(/\t|;|,(?=(?:[^"]*"[^"]*")*[^"]*$)/).map((c) => c.replace(/^\s*"|"\s*$/g, "").trim())).filter((r) => r.length > 1);
  const named = rows.findIndex((r) => r.some((c) => /position|elapsed|time/i.test(c)) && r.some((c) => /absolute|retention|watch/i.test(c))), head = named >= 0 ? rows[named]! : [];
  const x = named >= 0 ? head.findIndex((c) => /position|elapsed|time/i.test(c)) : 0, abs = head.findIndex((c) => /absolute/i.test(c)), y = named >= 0 ? (abs >= 0 ? abs : head.findIndex((c, i) => i !== x && /retention|watch/i.test(c) && !/relative|typical/i.test(c))) : 1;
  if (y < 0) return null;
  const num = (c: string | undefined): number => (c && /^-?[\d.]+\s*%?$/.test(c) ? parseFloat(c) : NaN), got = rows.slice(named + 1).map((r) => ({ at: num(r[x]), watching: num(r[y]), pc: /%/.test(r[y] ?? "") })).filter((p) => Number.isFinite(p.at) && Number.isFinite(p.watching));
  if (got.length < LEAST) return null;
  const far = Math.max(...got.map((p) => p.at)), most = Math.max(...got.map((p) => p.watching)), hundred = far > 1.5, parts = !got.some((p) => p.pc) && most <= 3;
  if (far > 101 || most > 1000) return null;
  const out = got.map((p) => ({ at: p.at / (hundred ? 100 : 1), watching: Math.round(p.watching * (parts ? 100 : 1) * 10) / 10 })).sort((a, b) => a.at - b.at).filter((p, i, all) => !i || p.at > all[i - 1]!.at);
  return out.length >= LEAST && out.at(-1)!.at > 0.8 ? out : null;
}
/** How many of each hundred were watching at a moment. */
export function watchingAt(c: readonly Point[], at: number): number {
  const k = c.findIndex((p) => p.at >= at);
  if (k <= 0) return c[k < 0 ? c.length - 1 : 0]!.watching;
  const a = c[k - 1]!, b = c[k]!;
  return a.watching + ((at - a.at) / (b.at - a.at)) * (b.watching - a.watching);
}
const mid = (x: readonly number[]): number => { const s = [...x].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)]! : 0; };

/** How fast they leave over a stretch: the part of those watching that goes, each second. */
const going = (c: readonly Point[], total: number, a: number, b: number): number => { const was = watchingAt(c, a / total), is = watchingAt(c, b / total); return b > a && was > 0 ? (was - is) / was / (b - a) : 0; };
/** The start of any video loses people faster than the rest of it, and is said by itself. */
export const OPENS_S = 30;
export const TWICE = 2, LOST_LEAST = 1.5, PLACES_MOST = 8;
/** What is usual for this video: how fast they go at the middle one of its shots, its start left out. */
export const usualFor = (c: readonly Point[], total: number, shots: readonly WasShot[]): number => Math.max(0.0002, mid(shots.filter((s) => s.startS >= OPENS_S && s.dur >= 1).map((s) => going(c, total, s.startS, s.startS + s.dur))));

export interface LeftAt { shot: WasShot; /** Of each hundred who started, how many went during it, and how many times as fast as is usual here. */ lost: number; times: number }
/** The shots they left at, the most lost first; where they came back to, and how the start went. */
export function leftAt(c: readonly Point[], total: number, shots: readonly WasShot[]): { places: LeftAt[]; again: LeftAt[]; opens: { still: number } | null; end: number } {
  const usual = usualFor(c, total, shots), all = shots.map((s) => { const end = Math.min(total, s.startS + s.dur); return { shot: s, lost: Math.round((watchingAt(c, s.startS / total) - watchingAt(c, end / total)) * 10) / 10, times: Math.round((going(c, total, s.startS, end) / usual) * 10) / 10 }; });
  return {
    places: all.filter((x) => x.shot.startS >= OPENS_S && x.lost >= LOST_LEAST && x.times >= TWICE).sort((a, b) => b.lost - a.lost).slice(0, PLACES_MOST),
    /* More watching at the end of it than at its start: people went back to it. */
    again: all.filter((x) => x.shot.startS >= OPENS_S / 3 && x.lost <= -LOST_LEAST).sort((a, b) => a.lost - b.lost).slice(0, 4),
    opens: total > OPENS_S * 2 ? { still: Math.round(watchingAt(c, OPENS_S / total)) } : null,
    end: Math.round(c.at(-1)!.watching),
  };
}

// ── slow places, before anybody has seen it ─────────────────────────────

export type SlowKind = "open" | "held" | "talk" | "long" | "nothing";
export const SLOW = { open: 20, held: 12, talk: 40, long: 30, nothing: 4 } as const;
export const SLOW_SAYS: Record<SlowKind, { name: string; why: (s: number) => string }> = {
  open: { name: "A slow start", why: (s) => `It’s ${s} seconds before anybody but you is heard.` },
  held: { name: "One picture for a long time", why: (s) => `The same picture is on for ${s} seconds.` },
  talk: { name: "You, for a long time", why: (s) => `You talk for ${s} seconds with nobody else heard.` },
  long: { name: "A long clip", why: (s) => `One clip plays for ${s} seconds with no cut.` },
  nothing: { name: "Nothing said", why: (s) => `Nothing is said for ${s} seconds.` },
};
export interface Slow { kind: SlowKind; n: number; startS: number; secs: number; says: string; why: string }
const saidBy = (s: PlayShot): "them" | "you" | null => (s.clip?.sound ? "them" : hasWords(s) && s.sound.text ? "you" : null);
const oneThing = (s: PlayShot): boolean => !s.montage && !s.scene && !s.clip?.view?.closer?.length;
/** Where it is slow, in the order it plays. */
export function slowPlaces(shots: readonly PlayShot[]): Slow[] {
  const out: Slow[] = [], film = shots.filter((s) => s.look !== "credits"), r = Math.round, add = (kind: SlowKind, k: number, secs: number): void => { const s = film[k]!; out.push({ kind, n: k + 1, startS: s.startS, secs: r(secs), says: (s.sound.text || s.what || "").slice(0, 140), why: SLOW_SAYS[kind].why(r(secs)) }); };
  const heard = film.findIndex((s) => saidBy(s) === "them");
  /* Only a video that has somebody else in it can be late with them. */
  if (heard > 0 && film[heard]!.startS >= SLOW.open) add("open", 0, film[heard]!.startS);
  let from = -1;
  film.forEach((s, k) => {
    const by = saidBy(s);
    if (by === "them" && oneThing(s) && s.dur >= SLOW.long) add("long", k, s.dur);
    else if (by !== "them" && oneThing(s) && s.dur >= SLOW.held) add("held", k, s.dur);
    if (by === null && s.dur >= SLOW.nothing) add("nothing", k, s.dur);
    if (by === "them") from = -1;
    else if (from < 0) from = k;
    const next = film[k + 1], ends = s.startS + s.dur;
    if (from >= 0 && (!next || saidBy(next) === "them") && ends - film[from]!.startS >= SLOW.talk && !(from === 0 && heard > 0)) add("talk", from, ends - film[from]!.startS);
  });
  return out.sort((a, b) => a.startS - b.startS || a.n - b.n);
}
/** The shots as they are now, to be held against the numbers for as long as they are kept. */
export function shotsWere(shots: readonly PlayShot[]): WasShot[] {
  const slow = slowPlaces(shots);
  /* A stretch of talking is slow all through it, and not only where it starts. */
  return shots.filter((s) => s.look !== "credits").map((s, k) => ({ n: k + 1, startS: Math.round(s.startS * 100) / 100, dur: Math.round(s.dur * 100) / 100, says: (s.sound.text || s.what || "").slice(0, 200), kinds: [...new Set(slow.filter((x) => s.startS >= x.startS - 0.01 && s.startS < x.startS + x.secs - 0.5).map((x) => x.kind))] }));
}

// ── kept, and what it teaches ─────────────────────────────────────────

export interface Left { projectId: string; title: string; curve: Point[]; total: number; shots: WasShot[]; at: number }
interface Row { project_id: string; title: string | null; curve: string; total_s: number; shots: string; created_at: number }
const read = (r: Row): Left => ({ projectId: r.project_id, title: r.title || "Untitled", curve: JSON.parse(r.curve) as Point[], total: r.total_s, shots: JSON.parse(r.shots) as WasShot[], at: r.created_at });
export async function allLeft(db: D1Database, userId: string): Promise<Left[]> {
  return ((await db.prepare("SELECT l.project_id, p.title, l.curve, l.total_s, l.shots, l.created_at FROM film_left l JOIN v2_projects p ON p.id = l.project_id WHERE p.user_id = ? AND p.deleted_at IS NULL ORDER BY l.created_at DESC LIMIT 60").bind(userId).all<Row>()).results ?? []).map(read);
}
export async function keepLeft(db: D1Database, projectId: string, curve: readonly Point[], shots: readonly PlayShot[], now = Date.now()): Promise<boolean> {
  const were = shotsWere(shots), last = shots.at(-1);
  if (!were.length || !last) return false;
  await db.prepare("INSERT OR REPLACE INTO film_left (project_id, curve, total_s, shots, created_at) VALUES (?, ?, ?, ?, ?)").bind(projectId, JSON.stringify(curve), last.startS + last.dur, JSON.stringify(were), now).run();
  return true;
}
export const dropLeft = async (db: D1Database, projectId: string): Promise<void> => { await db.prepare("DELETE FROM film_left WHERE project_id = ?").bind(projectId).run(); };

export interface Lesson { /** How many times as fast as usual they left at this kind of place, across every video given. */ times: number; /** How many of them there were, and in how many videos. */ places: number; videos: number }
/** What his own viewers did at each kind of slow place. Nothing for a kind there have been fewer than three of. */
export function lessons(all: readonly Left[]): Map<SlowKind, Lesson> {
  const by = new Map<SlowKind, Array<{ times: number; video: string }>>();
  for (const l of all) {
    /* A kind most of the video is made of is what is usual in it, and there is nothing to hold it against. */
    const usual = usualFor(l.curve, l.total, l.shots), most = (k: SlowKind): boolean => l.shots.filter((s) => s.kinds.includes(k)).length > l.shots.length / 2;
    for (const s of l.shots) for (const k of s.kinds) if ((k === "open" || s.startS >= OPENS_S) && !most(k)) by.set(k, [...(by.get(k) ?? []), { times: going(l.curve, l.total, s.startS, Math.min(l.total, s.startS + s.dur)) / usual, video: l.projectId }]);
  }
  return new Map([...by].filter(([, x]) => x.length >= 3).map(([k, x]) => [k, { times: Math.round(mid(x.map((y) => y.times)) * 10) / 10, places: x.length, videos: new Set(x.map((y) => y.video)).size }]));
}
/** What a lesson says, in a sentence. */
export function lessonSays(l: Lesson | undefined): string {
  if (!l) return "";
  const where = l.videos === 1 ? "in the video you’ve given the numbers of" : `in the ${l.videos} videos you’ve given the numbers of`;
  return l.times >= 1.5 ? `People left about ${l.times} times as fast as usual at places like this, ${where}.` : l.times <= 1.1 ? `Places like this haven’t cost you anybody, ${where}.` : `People left a little faster than usual at places like this, ${where}.`;
}
