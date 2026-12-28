/**
 * WHAT IS POINTED AT IS STAYED WITH (decision 148; the sixth of the
 * improvements the owner agreed to, 28 Dec 2026: "things that follow"). A ring
 * round a face has gone where the face goes since decision 127. A ring or an
 * arrow on anything else, and the grey bar over a name, stayed where they were
 * put while the thing walked out from under them.
 *
 * WHERE THE THING IS comes from the render machine (container/pointmap.py):
 * somebody pointed at it once, in the first frame of the shot, and it is
 * followed from there fifteen times a second. No model, and nobody is charged.
 *
 * KEPT BY FILE, PLACE AND MOMENT, and by nothing else, so a clip moved to
 * another shot, or a script put in again, has nothing to look for twice.
 *
 * WHERE IT IS LOST, a ring goes: round nothing, it says something is there. A
 * bar stays where the thing was last seen, since what it hides may still be
 * there. Where it can't be followed from the start, each is where it always
 * was: where it was put.
 */
import type { FilmClip } from "./film-clips.ts";
import type { SectionRule } from "./film-plan.ts";

export interface PointTrack { w: number; h: number; fps: number; from: number; /** A 1 for each reading while it was still the thing. */ sure: string; /** Its middle, as parts of the frame, and how much larger it is than it was. */ x: number[]; y: number[]; z: number[] }
/** As it is kept: the place, and the stretch looked at. */
export interface KeptPoint { spot: string; from: number; till: number; track: PointTrack | null }
/** A place as it is seen: across, down, how wide and how tall, as parts of the part of the screen the picture is in; which part of its file fills that; and the shape of it, width over height. */
export interface Seen { at: [number, number, number, number]; box: [number, number, number, number]; frame: number }
/** One to look for: the file, the place, and the stretch it is wanted for. */
export interface PointAsked extends Seen { key: string; spot: string; from: number; len: number }

/** Seconds looked at past what is used, so a small change doesn't need it looked at again; and the most in one go. */
export const POINT_AFTER_S = 1.2, POINT_MOST_S = 40;
/** The least it has to have been followed for to be believed: less is as good as standing still. */
const LEAST_S = 0.5;

const num = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);
export function readPoint(v: unknown): PointTrack | null {
  if (!v || typeof v !== "object") return null;
  const t = v as Record<string, unknown>, list = (a: unknown, lo: number, hi: number): a is number[] => Array.isArray(a) && a.length > 0 && a.length <= POINT_MOST_S * 60 && a.every((n) => num(n) && n >= lo && n <= hi);
  if (!num(t.w) || !num(t.h) || t.w < 16 || t.h < 16 || !num(t.fps) || t.fps < 1 || t.fps > 60 || !num(t.from) || !list(t.x, -1, 2) || !list(t.y, -1, 2) || !list(t.z, 0.1, 10) || t.x.length !== t.y.length || t.x.length !== t.z.length) return null;
  if (typeof t.sure !== "string" || t.sure.length !== t.x.length || !/^1*0*$/.test(t.sure)) return null;
  return { w: t.w, h: t.h, fps: t.fps, from: t.from, sure: t.sure, x: t.x, y: t.y, z: t.z };
}
/** Whether anything in a film is to be stayed with: a ring or an arrow on a place, or a bar told to follow. Most films have none, and nothing is read for them. */
export const pointsAt = (rules: ReadonlyArray<Pick<SectionRule, "on" | "own" | "link">>): boolean =>
  rules.some((r) => r.on && (r.own?.over?.marks?.some((m) => m.at !== "face" && !m.stays) || r.link?.look?.follow || r.link?.then?.some((n) => n.look?.follow)));
/** The film's clips, each with what has been followed in its file. */
export async function withPoints(db: D1Database, projectId: string, clips: FilmClip[]): Promise<FilmClip[]> {
  const by = new Map<string, KeptPoint[]>(), { results } = await db.prepare("SELECT r2_key, spot, from_s, till_s, track FROM film_points WHERE project_id = ?").bind(projectId).all<{ r2_key: string; spot: string; from_s: number; till_s: number; track: string | null }>();
  for (const r of results ?? []) by.set(r.r2_key, [...(by.get(r.r2_key) ?? []), { spot: r.spot, from: r.from_s, till: r.till_s, track: r.track ? readPoint(JSON.parse(r.track)) : null }]);
  return clips.map((c) => (by.has(c.key) ? { ...c, points: by.get(c.key)! } : c));
}

const r3 = (n: number): number => Math.round(n * 1000) / 1000;
/** A place at a moment of a file, as it is kept by. */
export const spotOf = (from: number, p: Seen): string => `${from.toFixed(2)}@${[...p.at, ...p.box, p.frame].map(r3).join(",")}`;

/** What is known of a place: followed; looked for and not to be followed; or not looked for yet, with what to ask. */
export function followed(kept: readonly KeptPoint[] | undefined, key: string, from: number, len: number, p: Seen): { track: PointTrack } | "none" | { ask: PointAsked } {
  const spot = spotOf(from, p), long = Math.min(len, POINT_MOST_S - POINT_AFTER_S), k = kept?.find((x) => x.spot === spot && x.till >= from + long - 0.05);
  if (!k) return { ask: { key, spot, at: p.at, box: p.box, frame: p.frame, from: r3(from), len: long } };
  return k.track && k.track.sure.indexOf("0") !== 0 && (k.track.sure.match(/1/g)?.length ?? 0) / k.track.fps >= Math.min(LEAST_S, long * 0.5) ? { track: k.track } : "none";
}
/** Where it is at a moment of the file, and how much larger; `sure` is whether it is still in sight. */
export function pointAt(t: PointTrack, s: number): { x: number; y: number; z: number; sure: boolean } {
  const n = t.x.length, p = Math.max(0, Math.min(n - 1, (s - t.from) * t.fps)), i = Math.floor(p), j = Math.min(n - 1, i + 1), f = p - i, mix = (a: number[]): number => a[i] + (a[j] - a[i]) * f;
  return { x: mix(t.x), y: mix(t.y), z: mix(t.z), sure: t.sure[Math.round(p)] === "1" };
}
