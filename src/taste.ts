/**
 * WHAT YOU KEEP AND WHAT YOU PUT BACK (decision 270). On the owner's list, 1
 * Jan 2027: learn his taste from what he kept and what he put back.
 *
 * WHY. Whatever Claude changes on a video waits for him to keep it or put it
 * back (src/film-set.ts), and every move can be undone by itself. Each of those
 * is him saying what he likes, and it was forgotten as soon as it was said:
 * the next chat put the same move in again.
 *
 * WHAT IS COUNTED. Each time a move somebody else put in is answered: kept or
 * put back, once for the answer and not once for each shot it was on. Undoing
 * one move says it about that move. Putting a whole set back says it about the
 * moves in it only where there are a few, because with ten in it nobody can
 * tell which was the trouble.
 *
 * WHAT COMES OF IT is a question on "How you like your videos" (decision 227),
 * with the count beside it: never a rule by itself. Said yes to, it is a
 * sentence he can read and switch off, and every chat and the editor under the
 * video read it before they cut anything. Counted, never guessed: there is no
 * model in this.
 */
import { ulid } from "./id.ts";
import type { WatchFilm } from "./film-watch.ts";

/** The moves that are a matter of taste, by what a script calls each: how it is said when it is left out, and when it is wanted. What the picture is of isn't one. */
export const MOVES: Readonly<Record<string, string>> = {
  frame: "putting the picture in a smaller window", layer: "music in layers", freeze: "stopping the picture on somebody", hold: "staying on somebody after they’ve finished", closer: "jumping in closer", "on screen": "words on the screen", circle: "a ring round something", arrow: "an arrow", label: "a name label",
  outline: "a line round somebody", lift: "lifting somebody off the picture", stretch: "the room pulling away behind somebody", stutter: "stuttering the picture", "light sweep": "a sweep of light", "whip pan": "a whip pan", "through the eye": "going in through an eye", "through the frame": "going into a frame in the picture",
  "colour arrives": "colour coming into a grey picture", "to white": "fading to white", "to black": "fading to black", "into focus": "coming into focus", "out of focus": "going out of focus", "run it back": "running a clip back", "becomes the music": "making music out of a rant",
  "side by side": "clips side by side", "old screens": "clips on old screens in a dark room", "face lock": "holding faces in one place across cuts", "speed ramp": "racing through time",
};
/** An answer is about a few moves at most: with more than this in a set put back whole, which one was the trouble isn't known. */
export const SET_KINDS_MOST = 3;
/** How many answers before it is worth asking about, and how many of them the same way. In two videos at least. */
export const ANSWERS = 4, SAME = 0.75;

/** How many of each move there are in a film's script. */
export function movesIn(film: Pick<WatchFilm, "shots">): Map<string, number> {
  const out = new Map<string, number>(), add = (raw: string): void => { const m = raw.trim().toLowerCase().replace("color", "colour").replace(/^hold [\d.]+$/, "hold"); if (Object.hasOwn(MOVES, m)) out.set(m, (out.get(m) ?? 0) + 1); };
  for (const s of film.shots) for (const line of s.t.split("\n")) {
    const l = line.trim();
    if (!l.startsWith("[")) continue;
    const parts = l.replace(/^\[|\]$/g, "").split("|");
    add(parts[0]!.split(":")[0]!);
    /* What a clip's own line says of how it plays. */
    if (/https?:/.test(l)) for (const p of parts.slice(1)) add(p);
  }
  return out;
}
/** The moves there are more of in the second than in the first. */
export const movesAdded = (was: Pick<WatchFilm, "shots">, now: Pick<WatchFilm, "shots">): string[] => { const a = movesIn(was); return [...movesIn(now)].flatMap(([m, n]) => (n > (a.get(m) ?? 0) ? [m] : [])); };

const put = async (db: D1Database, userId: string, projectId: string, moves: readonly string[], kept: boolean, at: number): Promise<void> => {
  if (moves.length) await db.batch(moves.map((m, i) => db.prepare("INSERT INTO taste (id, user_id, project_id, move, kept, at) VALUES (?, ?, ?, ?, ?, ?)").bind(ulid(at + i), userId, projectId, m, kept ? 1 : 0, at)));
};
/** A whole set answered: `was` is the film before it, `now` with it. */
export async function setAnswered(db: D1Database, userId: string, projectId: string, was: WatchFilm, now: WatchFilm, kept: boolean, at = Date.now()): Promise<void> {
  const moves = movesAdded(was, now);
  if (kept || moves.length <= SET_KINDS_MOST) await put(db, userId, projectId, moves, kept, at);
}
/** One thing undone, or done again: a move that went is one put back, and one that is there again wasn't. */
export async function oneUndone(db: D1Database, userId: string, projectId: string, before: WatchFilm, after: WatchFilm, at = Date.now()): Promise<void> {
  await put(db, userId, projectId, movesAdded(after, before), false, at);
  for (const m of movesAdded(before, after)) await db.prepare("DELETE FROM taste WHERE id = (SELECT id FROM taste WHERE user_id = ? AND project_id = ? AND move = ? AND kept = 0 ORDER BY at DESC, id DESC LIMIT 1)").bind(userId, projectId, m).run();
}

export interface Leaning { move: string; /** He keeps it, or he puts it back. */ kept: boolean; n: number; of: number; seen: string[] }
/** The moves he answers the same way nearly every time. `since` is when he last said no to being asked about one: only what he has done after that counts. */
export async function leanings(db: D1Database, userId: string, since: (move: string, kept: boolean) => number = () => 0): Promise<Leaning[]> {
  const { results } = await db.prepare("SELECT t.move, t.kept, t.at, t.project_id AS p, v.title FROM taste t JOIN v2_projects v ON v.id = t.project_id WHERE t.user_id = ? ORDER BY t.at DESC LIMIT 600").bind(userId).all<{ move: string; kept: number; at: number; p: string; title: string | null }>();
  return Object.keys(MOVES).flatMap((move) => [true, false].flatMap((kept): Leaning[] => {
    /* The newest dozen: what he liked a year ago isn't held against him. */
    const all = (results ?? []).filter((r) => r.move === move && r.at > since(move, kept)).slice(0, 12), same = all.filter((r) => (r.kept === 1) === kept), films = new Map(same.map((r) => [r.p, r.title || "Untitled video"]));
    return all.length >= ANSWERS && same.length / all.length >= SAME && films.size >= 2 ? [{ move, kept, n: same.length, of: all.length, seen: [...films.values()].reverse() }] : [];
  })).sort((a, b) => b.n - a.n);
}
export const isMove = (key: string, value: string): boolean => key.startsWith("move:") && Object.hasOwn(MOVES, key.slice(5)) && (value === "yes" || value === "no");
const cap = (s: string): string => s[0]!.toUpperCase() + s.slice(1);
/** One of them as a sentence he would agree to or not. */
export const moveSays = (key: string, value: string): string => { const m = MOVES[key.slice(5)]!; return value === "no" ? `Leave out ${m}, unless I ask for it.` : `${cap(m)} suits me: use it where it earns its place.`; };
/** And what it was learned from. */
export const moveWhy = (l: Leaning): string => `You’ve ${l.kept ? "kept it" : "put it back"} ${l.n === l.of ? `all ${l.of}` : `${l.n} of the ${l.of}`} times Claude put it in.`;
