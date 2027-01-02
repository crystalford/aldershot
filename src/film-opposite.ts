/**
 * THE OPPOSITE OF A SHOT (decision 292).
 *
 * The director upgrade, 2 Jan 2027: "Claude can ask a better question than
 * 'what shows a factory?': 'what in this collection is the opposite of this
 * shot?'" The 1895 crowd walking out through a factory's gates, and then the
 * floor with nobody on it, was the best cut in the opening it came from, and it
 * was found by luck: both clips happened to be there.
 *
 * WHAT THE OPPOSITE IS, IS SAID AND NEVER GUESSED. A machine can't know whether
 * a crowd is the opposite of an empty room, of one man, or of the crowd going
 * in again: that depends on what the moment is about. So the chat, which has
 * looked at the shot and knows the script, says what would answer it, a few
 * ways. Nothing here writes down what a shot means (invariant 4).
 *
 * WHICH ONE IS A MEASUREMENT. A pair lands when one thing has turned and the
 * rest has stayed: the same gates, the same way in, and nobody there. So of
 * the moments that show what was asked, the ones that come first are those
 * that look most like the shot they are to sit beside (src/seen.ts has both as
 * numbers already). It costs nothing and no model is asked.
 */
import { filmVideos } from "./film-footage.ts";
import type { PlayShot } from "./film-player.ts";
import { bytes, findSeen, placed, unitOf, type Eyes, type Placed, SEEN_MADE } from "./seen.ts";

export const ASKS_MOST = 5, PAIRS_MOST = 6;
/** The same moment, or so near it that it is the same picture. */
const SAME_S = 30;
/** Of one file, so one long video isn't the whole answer. */
const OF_ONE = 2;
export interface Opposite extends Placed { /** Which of the things asked it shows. */ ask: string }

/** What is seen on a shot, half way through what it uses: its clip, the first of a montage's, or its photo. */
export function pictureOn(s: PlayShot | undefined): { key: string | null; atS: number } {
  const m = s?.montage?.cuts[0], src = s?.clip?.src ?? m?.image ?? s?.image ?? "", key = src.startsWith("/media/") ? src.slice(7).split("#")[0]! : null;
  return { key, atS: s?.clip ? s.clip.fromS + s.dur / 2 : m?.video ? (m.from ?? 0) + 0.5 : 0 };
}
/** One frame of a file, as it is kept: the nearest there is to a moment. */
async function frameAt(db: D1Database, userId: string, key: string, atS: number): Promise<Float32Array | null> {
  const r = await db.prepare("SELECT frames, v FROM seen_files WHERE user_id = ? AND r2_key = ? AND made = ? AND frames IS NOT NULL").bind(userId, key, SEEN_MADE).first<{ frames: string; v: string }>();
  if (!r) return null;
  const at = JSON.parse(r.frames) as number[], i = at.reduce((best, t, k) => (Math.abs(t - atS) < Math.abs(at[best]! - atS) ? k : best), 0), v = bytes(r.v);
  return at.length ? unitOf(v.subarray(i * 512, (i + 1) * 512)) : null;
}
const alike = (a: Float32Array, b: Float32Array): number => a.reduce((n, x, k) => n + x * b[k]!, 0);
/** Where each stands by one measure, the most first. */
const ranks = (xs: readonly number[]): number[] => { const by = xs.map((_, k) => k).sort((a, b) => xs[b]! - xs[a]!), out: number[] = []; by.forEach((k, n) => { out[k] = n; }); return out; };

/** What answers a shot, the best beside it first. `compared` is false where the shot itself hasn't been looked at, and they come by how well each shows what was asked. */
export async function oppositesOf(db: D1Database, userId: string, shot: { key: string | null; atS: number }, asks: readonly string[], eyes: Pick<Eyes, "words">): Promise<{ finds: Opposite[]; compared: boolean }> {
  const own = shot.key ? await frameAt(db, userId, shot.key, shot.atS) : null, best = new Map<string, { f: Awaited<ReturnType<typeof findSeen>>[number]; ask: string }>();
  for (const ask of asks.slice(0, ASKS_MOST)) for (const f of await findSeen(db, userId, ask, eyes)) {
    if (f.key === shot.key && Math.abs(f.atS - shot.atS) < SAME_S) continue;
    const id = `${f.key}@${f.atS}`, had = best.get(id);
    if (!had || had.f.near < f.near) best.set(id, { f, ask });
  }
  /* A long shot is only an answer where there is nothing better. */
  const all = [...best.values()], sure = all.filter((x) => x.f.word !== "long"), some = sure.length ? sure : all;
  const like = own ? await Promise.all(some.map(async (x) => { const v = await frameAt(db, userId, x.f.key, x.f.atS); return v ? alike(own, v) : -1; })) : null;
  const shows = ranks(some.map((x) => x.f.near)), looks = like ? ranks(like) : shows;
  /* By how like the shot it is, and how well it shows what was asked where two are as like. */
  const order = some.map((_, k) => k).sort((a, b) => looks[a]! + shows[a]! - looks[b]! - shows[b]! || looks[a]! - looks[b]!), of = new Map<string, number>(), out: typeof some = [];
  for (const k of order) {
    const x = some[k]!, n = of.get(x.f.key) ?? 0;
    if (out.length >= PAIRS_MOST || n >= OF_ONE) continue;
    of.set(x.f.key, n + 1); out.push(x);
  }
  const where = await placed(db, userId, out.map((x) => x.f), await filmVideos(db, userId)), ask = new Map(out.map((x) => [`${x.f.key}@${x.f.atS}`, x.ask]));
  return { finds: where.map((p) => ({ ...p, ask: ask.get(`${p.key}@${p.atS}`)! })), compared: Boolean(own) };
}
