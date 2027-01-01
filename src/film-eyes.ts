/**
 * WATCHING IT, AND LISTENING (decision 242). The owner, 1 Jan 2027, from a
 * chat that cuts his videos: "I see still frames and can't hear anything.
 * Motion and sound would improve my cuts more than any effect."
 *
 * No model that edits here can hear. What an editor listens for can be seen,
 * though, and is on every editor's screen: where the voice starts and stops,
 * how long the quiet is, where the music comes up, and whether the cut lands
 * on any of it. So a stretch of the finished video comes back as one picture,
 * read like a timeline: two frames a second (eight, close), and under them
 * the sound as it is, the voice apart from everything else, how much is
 * moving, the cuts right through all of it, and the words where they are
 * said. Beside it, the same in words and seconds, since a picture is a poor
 * thing to measure from.
 *
 * It is of the small copy of the finished video (src/film-check.ts), so what
 * is seen and heard is what will come out. Nothing is asked of a model.
 */
import { shotCues } from "./film-captions.ts";
import type { Heard } from "./film-check.ts";
import { encoderFor } from "./encode.ts";
import type { Env } from "./env.ts";
import type { PlayShot } from "./film-player.ts";
import { clock } from "./film-see.ts";
import { presignGet } from "./r2sign.ts";

/** How long one look is, and how far apart its frames are: the usual one, and a close one for a single cut. */
export const WATCH = { usual: { long: 20, every: 0.5 }, close: { long: 5, every: 0.125 } } as const;
/** The voice is there where the words alone are this loud. */
const VOICE_DB = -46;
/** Two stretches of voice nearer than this are one: a breath. */
const BREATH_S = 0.35;
/** Anything is heard where all of it is this loud. */
const SOUND_DB = -45;

export interface Watch { from: number; long: number; every: number; cuts: Array<{ at: number; n: number }>; cues: Array<{ a: number; b: number; text: string }>; hz: number; said: number[]; all: number[]; lines: string[] }

/** Stretches of a level that stand over `over`, in seconds from its start, with gaps shorter than `gap` closed. */
export function runsOver(db: readonly number[], hz: number, over: number, gap: number, least = 0.15): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (let i = 0; i < db.length; i++) {
    if (db[i] < over) continue;
    const a = i / hz, b = (i + 1) / hz, last = out.at(-1);
    if (last && a - last[1] <= gap) last[1] = b;
    else out.push([a, b]);
  }
  return out.filter(([a, b]) => b - a >= least);
}

const s1 = (n: number): string => `${Number(Math.max(0, n).toFixed(1))} s`;

/** A stretch of the finished video, as the picture is drawn from it and as it is said. `nOf` is a shot's number, as look_at_film has it. */
export function watchOf(shots: readonly PlayShot[], h: Heard | null, nOf: (s: PlayShot) => number, fromS: number, close: boolean): Watch {
  const { long: most, every } = close ? WATCH.close : WATCH.usual, total = shots.reduce((m, s) => Math.max(m, s.startS + s.dur), 0);
  const from = Math.max(0, Math.min(Math.max(0, total - 1), fromS)), long = Math.round(Math.min(most, total - from) * 1000) / 1000, to = from + long;
  const on = shots.filter((s) => s.startS < to - 0.01 && s.startS + s.dur > from + 0.01), cuts = on.filter((s) => s.startS >= from - 0.01).map((s) => ({ at: Math.max(0, s.startS - from), n: nOf(s) }));
  /* The cuts inside a shot, where several clips play under one line. */
  const inner = on.flatMap((s) => (s.montage && !s.montage.together ? (s.montage.edges ?? s.montage.cuts.map((_, k) => (k * s.dur) / s.montage!.cuts.length)).slice(1).map((e) => s.startS + e) : [])).filter((t) => t > from && t < to);
  const cues = on.flatMap((s) => shotCues({ ...s, captions: true }).map((c) => ({ a: s.startS + c.a - from, b: s.startS + c.b - from, text: c.text }))).filter((c) => c.b > 0 && c.a < long);
  const part = (l: readonly number[]): number[] => (h ? l.slice(Math.round(from * h.hz), Math.round(to * h.hz)) : []);
  const voice = h ? runsOver(h.said, h.hz, VOICE_DB, BREATH_S) : [], lines: string[] = [];
  for (const s of on) {
    const a = s.startS, b = a + s.dur, mine = voice.filter(([x, y]) => y > a + 0.02 && x < b - 0.02), bits: string[] = [`Shot ${nOf(s)}, ${clock(a)} to ${clock(b)}, ${s1(s.dur)}`];
    if (h) {
      if (!mine.length) bits.push("no voice in it");
      else {
        const first = Math.max(a, mine[0][0]), last = Math.min(b, mine.at(-1)![1]);
        bits.push(mine[0][0] < a - 0.08 ? "a voice is already going when it starts" : `the voice starts ${s1(first - a)} in`, mine.at(-1)![1] > b + 0.08 ? "the voice goes on over the cut after it" : `and stops ${s1(b - last)} before the cut`);
        const gaps = mine.slice(1).map(([x], k) => [mine[k][1], x] as const).filter(([x, y]) => y - x >= 0.6);
        if (gaps.length) bits.push(`quiet inside it: ${gaps.map(([x, y]) => `${s1(y - x)} at ${clock(x)}`).join(", ")}`);
      }
    }
    lines.push(`${bits.join(", ")}.`);
  }
  if (h) {
    const under = part(h.all).map((x, k) => (part(h.said)[k] < VOICE_DB ? x : -99)), alone = runsOver(under, h.hz, SOUND_DB, 0.3, 0.5), loud = runsOver(h.all.slice(Math.round(from * h.hz), Math.round(to * h.hz)), h.hz, SOUND_DB, 0.1, 0.1);
    if (alone.length) lines.push(`Music or other sound with nobody talking: ${alone.map(([a, b]) => `${clock(from + a)} to ${clock(from + b)}`).join(", ")}.`);
    const still: string[] = [];
    let was = 0;
    for (const [a, b] of [...loud, [long, long] as [number, number]]) { if (a - was >= 0.4) still.push(`${clock(from + was)} to ${clock(from + a)}`); was = Math.max(was, b); }
    if (still.length) lines.push(`Nothing to hear at all: ${still.join(", ")}.`);
  } else lines.push("The sound of this copy couldn't be measured, so the picture has the frames and the words only.");
  return { from, long, every, cuts: [...cuts, ...inner.map((t) => ({ at: t - from, n: 0 }))].sort((a, b) => a.at - b.at), cues, hz: h?.hz ?? 0, said: part(h?.said ?? []), all: part(h?.all ?? []), lines };
}

/** What moved, in words: from how different each frame is from the one before, ten times a second, 0 to 100. */
export function movesSay(moves: readonly number[], from: number, cuts: readonly number[]): string | null {
  if (moves.length < 10) return null;
  /* A cut is all change and isn't movement. */
  const own = moves.map((m, k) => (cuts.some((c) => Math.abs(c - k / 10) < 0.16) ? -1 : m)), still = runsOver(own.map((m) => (m >= 0 && m < 0.35 ? 1 : 0)), 10, 1, 0.25, 1.2), fast = runsOver(own, 10, 7, 0.3, 0.3);
  const say = (l: Array<[number, number]>): string => l.slice(0, 6).map(([a, b]) => `${clock(from + a)} to ${clock(from + b)}`).join(", ");
  return [still.length ? `The picture is standing still: ${say(still)}.` : "", fast.length ? `A lot is moving: ${say(fast)}.` : ""].filter(Boolean).join(" ") || "Something is moving all through it, and nothing wildly.";
}

/** The picture, drawn by the machine that can open the copy, and how much moved. Null where there is no machine. */
export async function watchSheet(env: Env, projectId: string, key: string, w: Watch): Promise<{ jpg: Uint8Array; moves: number[] } | null> {
  const encoder = encoderFor(env, `look-${projectId}`), url = (await presignGet(env, key, 900)) ?? (env.MEDIA_PUBLIC_BASE ? `${env.MEDIA_PUBLIC_BASE}/media/${key}` : null);
  if (!encoder || !url) return null;
  const { lines: _l, ...ask } = w, res = await encoder.fetch("http://container/watch", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ url, ...ask }), signal: AbortSignal.timeout(90_000) });
  if (!res.ok) throw new Error(`it couldn't be drawn (${res.status}): ${(await res.text().catch(() => "")).slice(0, 200)}`);
  return { jpg: new Uint8Array(await res.arrayBuffer()), moves: JSON.parse(res.headers.get("x-moves") ?? "[]") as number[] };
}
