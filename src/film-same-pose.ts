/**
 * MATCH CUTS (decision 258). On the owner's list, 1 Jan 2027: he throws his
 * arms out in 2012 and finishes the move in 2026. Two clips, years apart, and
 * the cut lands while both are in the same pose, so the eye doesn't see a cut,
 * it sees one person in two places.
 *
 * LOOKED FOR ON OUR OWN MACHINE, a few times a second: where somebody's head,
 * shoulders, elbows and hands are (container/pose.py). No model of anybody's
 * is paid for it, and no name or face is worked out: it is where the joints
 * are and nothing else.
 *
 * WHAT COUNTS AS A MATCH was set by looking. Across four classroom films from
 * 1949 to 1957 it put a boy writing with a hand at his ear into a man writing
 * with a phone at his, and a doctor's two raised hands into a girl's. Somebody
 * with their hands down matches everybody, so a pose has to be one: a hand up,
 * or out to the side. And there has to be one clear person, near enough, who
 * is there in the pictures either side as well.
 *
 * WHAT IT DOES is two clips' times, so that one ends and the next begins on
 * the match, and the second framed so the person stands where the first one
 * did. It never frames wider than a clip was framed already: a crop is often
 * there to keep something out of the picture.
 *
 * Nothing changes by itself. It is a page of matches to play, and a press.
 */
import { encoderFor } from "./encode.ts";
import type { Env } from "./env.ts";
import { addFilmClip, isPhoto, type FilmClip } from "./film-clips.ts";
import { clipsOfFind } from "./film-crew.ts";
import { tenths } from "./film-cues.ts";
import type { BlockRef } from "./film-needs.ts";
import { shotsNow, type PlayShot } from "./film-player.ts";
import { montageCuts } from "./film-montage.ts";
import type { Box } from "./film-plan.ts";
import { filmNow, getFilmPlan, type FilmNow } from "./film-store.ts";
import { swapIn } from "./film-swap-store.ts";
import { partsOf } from "./film-write.ts";
import { ulid } from "./id.ts";
import { createJob, latestJobFor } from "./jobs.ts";
import type { JobMessage } from "./queue.ts";
import { presignGet } from "./r2sign.ts";
import { withChanges } from "./turn-store.ts";
import type { TurnChange } from "./turn.ts";

/** How often somebody is looked at, how far either side of the part that plays, and the most of one clip. */
export const POSE_FPS = 5, POSE_ROUND_S = 6, POSE_MOST_S = 24;
/** Clips gone through in one go of the machine. */
export const POSES_AT_ONCE = 16;
/** Two poses nearer than this are a match. */
export const MATCH = 0.2;
/** How far from hanging down a hand has to be, in the widths of their shoulders. */
export const REACH = 0.9;
/** The shortest either side of a match may be on for. */
export const SIDE_LEAST_S = 1.2;
const ASPECT = 16 / 9, JOINTS = 13;
/** What each joint counts for: the hands most, since a hand is what is seen to go on moving. */
const COUNTS = [1.5, 0, 0, 0, 0, 1, 1, 1.5, 1.5, 2.5, 2.5, 0.5, 0.5];

/** Somebody in a clear pose at a moment of a file. Measured from between their shoulders, in the widths of them. */
export interface Pose { t: number; /** Between the shoulders, and how wide they are, in heights of the frame. */ x: number; y: number; size: number; /** Which way the head is turned. */ turn: number; /** Each joint, two numbers; NaN where it can't be seen. */ at: number[] }

/** One look at a frame, as the machine sends it, as a pose; null where there is nobody clear, or they are only sitting there. */
export function poseIn(raw: readonly number[] | null | undefined, t: number): Pose | null {
  if (!raw || raw.length !== JOINTS * 3) return null;
  const sure = (j: number): number => raw[j * 3 + 2]! / 100, x = (j: number): number => (raw[j * 3]! / 10000) * ASPECT, y = (j: number): number => raw[j * 3 + 1]! / 10000;
  if ((sure(0) + sure(5) + sure(6)) / 3 < 0.5 || Math.min(sure(0), sure(5), sure(6)) < 0.3) return null;
  const arms = [7, 8, 9, 10].map(sure).sort((a, b) => b - a);
  if ((arms[0]! + arms[1]! + arms[2]!) / 3 < 0.45 || Math.max(sure(9), sure(10)) < 0.3) return null;
  const mx = (x(5) + x(6)) / 2, my = (y(5) + y(6)) / 2, size = Math.max(Math.hypot(x(5) - x(6), y(5) - y(6)), Math.hypot(x(0) - mx, y(0) - my) * 1.3);
  if (size < 0.16) return null;
  const at = Array.from({ length: JOINTS }, (_, j) => (sure(j) >= 0.3 ? [(x(j) - mx) / size, (y(j) - my) / size] : [NaN, NaN])).flat();
  const reach = Math.max(...[9, 10].map((j) => (Number.isNaN(at[j * 2]!) ? 0 : Math.max(0, 1.3 - at[j * 2 + 1]!) + Math.max(0, Math.abs(at[j * 2]!) - 0.8))));
  if (reach < REACH) return null;
  return { t, x: mx, y: my, size, turn: (x(0) - (x(3) + x(4)) / 2) / size, at };
}
/** The clear poses in a stretch of a file, each there in the pictures beside it too: a hand seen for one picture is a mistake or a blur. */
export function posesIn(frames: ReadonlyArray<readonly number[] | null>, cuts: readonly number[], from: number): Pose[] {
  const all = frames.map((f, k) => poseIn(f, from + k / POSE_FPS)), near = (a: Pose | null | undefined, b: Pose): boolean => Boolean(a) && Math.hypot(a!.x - b.x, a!.y - b.y) < b.size * 0.5 && apart(a!, b) < 0.5;
  return all.flatMap((p, k) => (p && (near(all[k - 1], p) || near(all[k + 1], p)) && !cuts.includes(k) && !cuts.includes(k + 1) ? [p] : []));
}
/** How far apart two poses are, whoever's they are and wherever they are in the frame. */
export function apart(a: Pose, b: Pose): number {
  let sum = 0, of = 0, both = 0, one = 0;
  for (let j = 0; j < JOINTS; j++) {
    const ax = a.at[j * 2]!, bx = b.at[j * 2]!, an = Number.isNaN(ax), bn = Number.isNaN(bx);
    if (j >= 9 && j <= 10 && an !== bn) one++;
    if (an || bn || !COUNTS[j]) continue;
    if (j >= 7 && j <= 10) both++;
    sum += COUNTS[j]! * Math.hypot(ax - bx, a.at[j * 2 + 1]! - b.at[j * 2 + 1]!); of += COUNTS[j]!;
  }
  return both < 2 ? 9 : sum / of + 0.15 * one + 0.35 * Math.abs(a.turn - b.turn);
}

// ── the film's clips ─────────────────────────────────────────────────────

/** A silent clip as the film plays it. */
export interface Used { ref: BlockRef; /** Which of the clips on its shot, and of how many. */ k: number; of: number; clip: FilmClip; /** Where in its file it starts, and how much of the file plays. */ from: number; long: number; rate: number; /** How long it is on for. */ secs: number; /** The same start in the video's own time, as the script says it. */ said: number; crop: Box | null; /** It can be framed another way. */ frames: boolean }
/** Every silent clip that came by a link, in the film's order. One in a part of the screen, held still, or on with others isn't cut to. */
export function usedClips(now: FilmNow, shots: readonly PlayShot[] = shotsNow(now)): Used[] {
  return shots.flatMap((s): Used[] => {
    if (!s.section || s.scene || s.stutter || s.rewind || s.mix || s.cutout) return [];
    const ref = { section: s.section, i: s.shot - 1 }, find = now.finds.filter((f) => f.ref.section === ref.section && f.ref.i === ref.i).at(-1), told = find ? clipsOfFind(find) : [], rows = now.clips.filter((c) => c.ref.section === ref.section && c.ref.i === ref.i && c.stock && !isPhoto(c));
    const one = (src: string, k: number, of: number, from: number, secs: number, view: { rate?: number; drain?: number; hold?: unknown; place?: unknown } | undefined): Used[] => {
      const clip = rows.filter((c) => `/media/${c.key}` === src.split("#")[0] && (of === 1 || c.cut === k)).at(-1), t = told[k];
      if (!clip || !t || t.url !== clip.stock!.url || view?.drain || clip.look?.place || clip.look?.freeze || clip.look?.again || clip.look?.carry || (view as { place?: unknown } | undefined)?.place) return [];
      const rate = view?.rate ?? 1;
      return [{ ref, k, of, clip, from, long: secs * rate, rate, secs, said: t.startS + from - (clip.picked?.toldMs ?? clip.fromMs) / 1000, crop: t.crop ?? null, frames: !view?.hold && !clip.look?.face }];
    };
    if (s.montage) {
      const m = s.montage, starts = m.together ? [] : montageCuts(s.dur, m.cuts.length, m.edges);
      return m.together ? [] : m.cuts.flatMap((c, k) => (c.video ? one(c.image, k, m.cuts.length, c.from ?? 0, (starts[k + 1] ?? s.dur) - starts[k]!, c.view) : []));
    }
    return s.look === "clip" && s.clip && !s.clip.sound ? one(s.clip.src, 0, 1, s.clip.fromS, s.dur, s.clip.view) : [];
  });
}
/** The stretch of its file that is gone through: what plays, and round it. */
export const stretchOf = (u: Used): { from: number; for: number } => {
  const end = u.clip.durMs ? u.clip.durMs / 1000 : u.from + u.long, from = Math.max(0, Math.floor(u.from - POSE_ROUND_S));
  return { from, for: Math.round(Math.max(1, Math.min(POSE_MOST_S, end - from, u.from + u.long + POSE_ROUND_S - from)) * 10) / 10 };
};
export const poseKey = (u: Used): string => `${u.clip.key}@${stretchOf(u).from}`;

/** What is kept of a stretch: how long it was, its shape, where its own cuts are, and the poses in it. */
export interface Kept { for: number; wide: boolean; cuts: number[]; poses: Pose[] }
const r = (n: number): number | null => (Number.isNaN(n) ? null : Math.round(n * 1000) / 1000);
export const packed = (k: Kept): string => JSON.stringify({ f: k.for, w: k.wide ? 1 : 0, c: k.cuts, p: k.poses.map((p) => [p.t, p.x, p.y, p.size, p.turn, ...p.at].map(r)) });
export function unpacked(s: string): Kept | null {
  try {
    const o = JSON.parse(s) as { f: number; w: number; c: number[]; p: Array<Array<number | null>> };
    return { for: o.f, wide: o.w === 1, cuts: o.c, poses: o.p.map((a) => { const n = a.map((x) => x ?? NaN); return { t: n[0]!, x: n[1]!, y: n[2]!, size: n[3]!, turn: n[4]!, at: n.slice(5) }; }) };
  } catch { return null; }
}

// ── where two of them match ──────────────────────────────────────────────

export interface Match { /** One straight after the other already, or brought together from apart. */ near: boolean; a: Used; b: Used; /** The moment in each one's file. */ ta: number; tb: number; /** How the second is framed for the person to be where the first one is; null for as it is. */ crop: Box | null; /** How long the second is on for. */ secs: number; off: number }

const clampTo = (v: number, lo: number, hi: number): number => Math.min(Math.max(v, lo), Math.max(lo, hi));
/** The second clip framed on the first one's person, inside how it was framed already; and how far off that leaves them. Null where it would have to be wider than it is, or so close it is soft. */
export function framedOn(a: Pose, ca: Box | null, b: Pose, cb: Box | null): { crop: Box | null; off: number } | null {
  const [al, at, ar, ab] = ca ?? [0, 0, 1, 1], [bl, bt, br, bb] = cb ?? [0, 0, 1, 1], ah = Math.min(ab - at, ar - al), aw = ah;
  /* A crop that isn't the frame's shape is filled from its middle. */
  const ax = (al + ar) / 2 - aw / 2, ay = (at + ab) / 2 - ah / 2, outX = (a.x / ASPECT - ax) / aw, outY = (a.y - ay) / ah, out = a.size / ah, most = Math.min(bb - bt, br - bl), h = Math.min(most, b.size / out);
  if (b.size / out > most * 1.3 || h < 0.45) return null;
  const l = clampTo(b.x / ASPECT - outX * h, bl, br - h), t = clampTo(b.y - outY * h, bt, bb - h);
  const off = Math.hypot(((b.x / ASPECT - l) / h - outX) * ASPECT, (b.y - t) / h - outY) / out * 0.5 + 0.3 * Math.abs(Math.log(b.size / h / out)), whole = h > most * 0.97 && Math.abs(br - bl - (bb - bt)) < 0.02;
  return { crop: whole ? null : [l, t, l + h, t + h].map((n) => Math.round(n * 100) / 100) as Box, off };
}
const clear = (k: Kept, from: number, a: number, b: number): boolean => a >= from - 0.01 && b <= from + k.for + 0.01 && !k.cuts.some((c) => c > a + 0.05 && c < b - 0.05);

/** The matches there are: first between clips that follow each other already, then between any others, the nearest first, each clip in one. */
export function matches(used: readonly Used[], have: ReadonlyMap<string, Kept | null>, most = 12): Match[] {
  const kept = used.map((u) => have.get(poseKey(u)) ?? null);
  /** The best moment for one to end on and the other to begin on, when each is on for this long. */
  const best = (i: number, j: number, sa: number, sb: number, near: boolean): Match | null => {
    const a = used[i]!, b = used[j]!, ka = kept[i], kb = kept[j];
    if (!ka || !kb) return null;
    const fa = stretchOf(a).from, fb = stretchOf(b).from;
    let top: Match | null = null;
    for (const p of ka.poses) {
      if (!clear(ka, fa, p.t - sa * a.rate, p.t)) continue;
      for (const q of kb.poses) {
        /* The same minute of the same video is the same picture. */
        if (a.clip.stock!.url === b.clip.stock!.url && Math.abs(a.said + p.t - a.from - (b.said + q.t - b.from)) < 60) continue;
        const d = apart(p, q);
        if (d >= (top?.off ?? MATCH) || !clear(kb, fb, q.t, q.t + sb * b.rate)) continue;
        const f = ka.wide && kb.wide && b.frames ? framedOn(p, a.crop, q, b.crop) : { crop: null, off: 0.1 };
        if (!f) continue;
        const off = d + 0.4 * f.off;
        if (off < (top?.off ?? MATCH)) top = { near, a, b, ta: p.t, tb: q.t, crop: f.crop, secs: sb, off };
      }
    }
    return top;
  };
  const same = (x: BlockRef, y: BlockRef): boolean => x.section === y.section && x.i === y.i, out: Match[] = [], near = new Set<number>();
  for (let i = 0; i + 1 < used.length; i++) {
    const a = used[i]!, b = used[i + 1]!, next = same(a.ref, b.ref) ? b.k === a.k + 1 : a.k === a.of - 1 && b.k === 0 && a.ref.section === b.ref.section && b.ref.i === a.ref.i + 1;
    /* Two cuts in a row can't both be moved: the clip between them has one length. */
    if (!next || near.has(i)) continue;
    const m = best(i, i + 1, a.secs, b.secs, true);
    if (m) { out.push(m); near.add(i).add(i + 1); }
  }
  const far: Match[] = [];
  used.forEach((a, i) => {
    if (near.has(i) || a.of !== 1 || a.secs < 2 * SIDE_LEAST_S) return;
    used.forEach((b, j) => { if (i !== j && !near.has(j) && !same(a.ref, b.ref)) { const m = best(i, j, a.secs / 2, a.secs / 2, false); if (m) far.push(m); } });
  });
  const taken = new Set<Used>();
  for (const m of far.sort((x, y) => x.off - y.off)) {
    if (out.length >= most) break;
    if (taken.has(m.a) || taken.has(m.b)) continue;
    taken.add(m.a).add(m.b); out.push(m);
  }
  return out;
}

/** What a match is known by on its page, so a press says which, and one that isn't there any more is not guessed at. */
export const matchId = (m: Match): string => [m.a, m.b].map((u) => `${u.ref.section}:${u.ref.i}:${u.k}`).join(">") + `@${m.ta.toFixed(1)}>${m.tb.toFixed(1)}`;

// ── cutting on it ────────────────────────────────────────────────────────

const SPAN = /\|\s*(?:\d+:)?\d+:\d{2}(?:\.\d+)?\s*(?:[-–]\s*(?:\d+:)?\d+:\d{2}(?:\.\d+)?\s*)?(?=[|\]])/, CROP = /\|\s*crop [\d.]+ [\d.]+ [\d.]+ [\d.]+\s*(?=[|\]])/i, BEST = /\|\s*best (?:face|frame|moment)(?: \d)?\s*(?=[|\]])/gi, LINKED = /^\[(?:clip|then|quiet):.*https?:\/\//i;
/** A clip's line of the script, with another part of its video on it. */
function partAt(line: string, from: number, to: number, crop: Box | null): string | null {
  if (!SPAN.test(line)) return null;
  let t = line.replace(SPAN, `| ${tenths(from)}-${tenths(to)} `).replace(BEST, "");
  if (crop) { const c = `| crop ${crop.map((n) => Math.round(n * 100)).join(" ")} `; t = CROP.test(t) ? t.replace(CROP, c) : t.replace(/\s*\]$/, ` ${c.trim()}]`); }
  return t.replace(/\s+\]$/, "]");
}
/** What a match does to the script: one or two shots' parts put another way. Null where one of them isn't written in a way this can change. */
export function matchChange(now: Pick<FilmNow, "film" | "rules">, m: Match): TurnChange[] | null {
  const part = (ref: BlockRef): string | null => partsOf(now).find((p) => p.section === ref.section && p.i === ref.i)?.text ?? null, lineOf = (t: string, k: number): number => t.split("\n").flatMap((l, n) => (LINKED.test(l) ? [n] : []))[k] ?? -1;
  const pa = part(m.a.ref), pb = part(m.b.ref);
  if (!pa || !pb) return null;
  const inVideo = (u: Used, t: number): number => Math.round((u.said + t - u.from) * 100) / 100, sa = m.near ? m.a.secs : m.a.secs - m.secs;
  const la = pa.split("\n"), na = lineOf(pa, m.a.k), lb = pb.split("\n"), nb = lineOf(pb, m.b.k);
  if (na < 0 || nb < 0) return null;
  const first = partAt(la[na]!, inVideo(m.a, m.ta - sa * m.a.rate), inVideo(m.a, m.ta), null), second = partAt(lb[nb]!, inVideo(m.b, m.tb), inVideo(m.b, m.tb + m.secs * m.b.rate), m.crop);
  if (!first || !second) return null;
  la[na] = first;
  if (!m.near) {
    la.splice(na + 1, 0, second.replace(/^\[(?:clip|then|quiet):/i, "[then:").replace(/\s*\|\s*(?:\d+ seconds?|on ["“][^"”]*["”])\s*(?=[|\]])/gi, ""));
    return [{ find: pa, text: la.join("\n") }];
  }
  if (pa === pb) { la[nb] = second; return [{ find: pa, text: la.join("\n") }]; }
  lb[nb] = second;
  return [{ find: pa, text: la.join("\n") }, { find: pb, text: lb.join("\n") }];
}

/** Cut on it. The files are here already, so each goes on its shot where it now starts, and nothing is asked for again. */
export async function cutOnMatch(db: D1Database, projectId: string, title: string, m: Match, at = Date.now()): Promise<boolean> {
  const plan = await getFilmPlan(db, projectId), now = plan ? await filmNow(db, projectId, plan) : null, changes = now && matchChange(now, m), script = changes ? withChanges(now!, changes) : null;
  if (!script || !(await swapIn(db, projectId, script, title, at, true))) return false;
  const sa = m.near ? m.a.secs : m.a.secs - m.secs, put = (u: Used, ref: BlockRef, k: number | undefined, start: number): Promise<string> => { const { picked: _p, ...c } = u.clip, { best: _b, ...look } = c.look ?? {}; return addFilmClip(db, { projectId, ref, key: c.key, mime: c.mime, durMs: c.durMs, startMs: Math.round(start * 1000), stock: { ...c.stock!, note: c.note ?? "" }, ...(k === undefined ? {} : { cut: k }), ...(Object.keys(look).length ? { look } : {}) }, at + 1); };
  await put(m.a, m.a.ref, m.near ? (m.a.of > 1 ? m.a.k : undefined) : 0, m.ta - sa * m.a.rate);
  await put(m.b, m.near ? m.b.ref : m.a.ref, m.near ? (m.b.of > 1 ? m.b.k : undefined) : 1, m.tb);
  return true;
}

// ── gone through ─────────────────────────────────────────────────────────

/** What is kept of each. One gone through with nobody in it is there with no poses; one not gone through isn't there. */
export async function posesKept(db: D1Database, userId: string, used: readonly Used[]): Promise<Map<string, Kept | null>> {
  const keys = [...new Set(used.map((u) => u.clip.key))], out = new Map<string, Kept | null>();
  for (let i = 0; i < keys.length; i += 80) {
    const some = keys.slice(i, i + 80), { results } = await db.prepare(`SELECT r2_key, from_s, poses FROM clip_poses WHERE user_id = ? AND r2_key IN (${some.map(() => "?").join(",")})`).bind(userId, ...some).all<{ r2_key: string; from_s: number; poses: string }>();
    for (const x of results ?? []) out.set(`${x.r2_key}@${x.from_s}`, unpacked(x.poses));
  }
  return out;
}
export const toPose = (used: readonly Used[], have: ReadonlyMap<string, unknown>): Used[] => { const seen = new Set<string>(); return used.filter((u) => { const k = poseKey(u); return !have.has(k) && !seen.has(k) && seen.add(k); }); };
const STUCK_MS = 25 * 60_000;
export async function posesGoing(db: D1Database, userId: string, projectId: string, at = Date.now()): Promise<{ id: string; state: string; going: boolean } | null> {
  const j = await latestJobFor(db, projectId, userId, ["poses"]);
  return j ? { id: j.id, state: j.state, going: (j.state === "queued" || j.state === "running") && at - j.created_at < STUCK_MS } : null;
}
/** Asked for by a press, and never by itself. */
export async function askPoses(db: D1Database, send: (m: JobMessage) => Promise<unknown>, userId: string, projectId: string): Promise<boolean> {
  if ((await posesGoing(db, userId, projectId))?.going) return false;
  const job = await createJob(db, { user_id: userId, type: "poses", ref_id: projectId });
  await send({ type: "film-poses", jobId: job.id, userId, projectId });
  return true;
}

export type AskPose = (key: string, on: string, span: { from: number; for: number }) => Promise<{ poses: Array<number[] | null>; cuts: number[]; wide: boolean }>;
/** The machine, asked how somebody is sitting or standing through a stretch of one file. */
export const poseOn = (env: Env): AskPose => async (key, on, span) => {
  const encoder = encoderFor(env, on);
  if (!encoder) throw new Error("the machine that looks at clips isn't running");
  const url = (await presignGet(env, key, 3600)) ?? (env.MEDIA_PUBLIC_BASE ? `${env.MEDIA_PUBLIC_BASE}/media/${key}` : null);
  if (!url) throw new Error("the clip can't be read from storage");
  const res = await encoder.fetch("http://container/poses", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ url, ...span, fps: POSE_FPS }), signal: AbortSignal.timeout(4 * 60 * 1000) });
  const b = (await res.json().catch(() => null)) as { ok?: boolean; poses?: unknown; cuts?: unknown; wide?: unknown; error?: string } | null;
  if (!res.ok || !b?.ok || !Array.isArray(b.poses) || !Array.isArray(b.cuts)) throw new Error((b?.error ?? "").slice(0, 200) || `looking at it failed (${res.status})`);
  return { poses: b.poses.slice(0, 400).map((p) => (Array.isArray(p) && p.length === JOINTS * 3 && p.every((n) => typeof n === "number" && Number.isFinite(n)) ? (p as number[]) : null)), cuts: b.cuts.filter((n): n is number => Number.isInteger(n)), wide: b.wide === true };
};

/** Go through the next few, and say how many are left. */
export async function runPoses(env: Pick<Env, "DB">, userId: string, projectId: string, ask: AskPose = poseOn(env as Env), now = Date.now, onProgress: (done: number, of: number) => Promise<unknown> = async () => undefined): Promise<{ done: number; left: number }> {
  const db = env.DB, own = await db.prepare("SELECT id FROM v2_projects WHERE id = ? AND user_id = ? AND deleted_at IS NULL").bind(projectId, userId).first(), plan = own ? await getFilmPlan(db, projectId) : null;
  if (!plan) return { done: 0, left: 0 };
  const used = usedClips(await filmNow(db, projectId, plan)), all = toPose(used, await posesKept(db, userId, used)), mine = all.slice(0, POSES_AT_ONCE);
  let done = 0, why: unknown = null;
  for (const u of mine) {
    try {
      const span = stretchOf(u), got = await ask(u.clip.key, `film-${projectId}`, span);
      await db.prepare("INSERT OR REPLACE INTO clip_poses (id, user_id, project_id, r2_key, from_s, poses, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
        .bind(ulid(now()), userId, projectId, u.clip.key, span.from, packed({ for: Math.min(span.for, got.poses.length / POSE_FPS), wide: got.wide, cuts: got.cuts.map((c) => span.from + c / POSE_FPS), poses: posesIn(got.poses, got.cuts, span.from) }), now()).run();
      done++;
    } catch (e) { why = e; }
    await onProgress(done, mine.length);
  }
  if (!done && why) throw why;
  return { done, left: all.length - done };
}
