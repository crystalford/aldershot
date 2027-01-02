/**
 * STUDIO SOUND (decision 247). The owner, 1 Jan 2027, having recorded a whole
 * video: "my microphone is a little bit tinny… sometimes I'm a little bit
 * further away from the mic… especially if there's a line after line. So
 * basically we just need like a cleanup audio kind of feature that would kind
 * of like equalize everything and equalize it to the clips too."
 *
 * Two things are done, once each, and kept.
 *
 *   EVERY LINE HE READ goes through the studio (container/studio.py): the room,
 *   the hiss and the thin edge come off, and it is set at one loudness. What he
 *   recorded is untouched, beside it, and the switch goes back to it.
 *
 *   EVERYTHING ELSE THAT IS HEARD is measured, a clip over the stretch of it
 *   that plays, and turned up or down by one amount to sit just under his
 *   voice. Nothing rides the level as it goes.
 *
 * And then the film's last clean-up is not run over any of it. It was made for
 * a line said into a phone: it takes noise off a second time, which is itself
 * heard as a thin digital edge, adds to the 3 kHz a tinny microphone already
 * has too much of, and rides the level of a whole film towards a target.
 *
 * WHEN. As a line is recorded, as a film with something left to do is opened,
 * and before an export, which waits for it. Never from a clock.
 *
 * PURE, but for the reading and writing at the foot. What runs it is
 * src/film-studio-run.ts.
 */
import { DELIVERY_MADE, type Curve } from "./film-delivery.ts";
import type { FilmNow } from "./film-store.ts";
import type { PlayShot } from "./film-player.ts";
import { readWay } from "./film-voiced.ts";
import { readings } from "./film-redo.ts";

/** How loud a voice and a clip are set. His is a little over theirs: it is his video. */
export const VOICE_LUFS = -17.5, CLIP_LUFS = -19.5;
/** The most either is turned, in dB: past this it is the noise that gets louder, or a measurement that is wrong. And the least worth doing. */
export const UP_MOST = 15, DOWN_MOST = -18, LEAST_DB = 0.5;
/** Raised when the studio, or how it is set, changes: every line goes through it again. */
export const STUDIO_MADE = 1;
/** And how a clip is measured. 2: how loud it usually is, beside its average. */
export const HEARD_MADE = 2;
/** How many times something that failed is tried, and how long is left between. */
export const TRIES = 3, AGAIN_MS = 5 * 60_000;
/** What a machine without the new version answers. */
export const OLD_MACHINE = /^(missing url|the machine answered 404)$/;
/** The part of a recording its distortion is kept under. */
export const LOUD = "loud", HOW = "how";
export const studioKey = (key: string): string => `${key}.studio${STUDIO_MADE}.flac`;

export interface Heard { /** In ms, in its file. */ from: number; to: number; /** Null: nothing to hear. */ lufs: number | null; /** For one that is quiet and loud by turns. */ even?: Even | null; /** Measured before that was looked for: gone by, and measured again. */ old?: true }
/** What evens a clip out (container/even.mjs): what puts its usual loudness at the level, and what brings the whole there once its loud parts are held. */
export interface Even { gain: number; lift: number }
/** What holding its loud parts takes off a clip at its usual loudness. */
const HELD_DB = 2.2;
export interface Sounds {
  /** What a recording became, by the recording. */
  voices: ReadonlyMap<string, string>;
  levels: ReadonlyMap<string, readonly Heard[]>;
  /** What failed, and when it was last tried: by the recording, or by the clip and its stretch. */
  failed: ReadonlyMap<string, { tries: number; at: number; why: string }>;
  /** How many samples of a recording are at the top (src/film-redo.ts, loudIn). Null: it can't be told. */
  louds: ReadonlyMap<string, number | null>;
  /** The recordings whose delivery has been measured (src/film-delivery.ts). What was measured is read where it is wanted (`curvesOf`): it is a lot to load with every page. */
  hows: ReadonlySet<string>;
}

const fileOf = (src: string): string => src.replace(/^\/media\//, "");
export const spanKey = (s: { key: string; from: number; to: number }): string => `${s.key}|${s.from}-${s.to}`;
/** What of a shot is measured and turned: the clip's own sound, or a voice nobody puts through the studio. */
function stretch(s: PlayShot): { key: string; from: number; to: number; of: "clip" | "voice" } | null {
  const ms = (n: number): number => Math.round(n * 1000);
  if (s.clip?.sound) return { key: fileOf(s.clip.src), from: ms(s.clip.fromS), to: ms(Math.min(s.clip.tillS ?? Infinity, s.clip.fromS + s.dur * (s.clip.view?.rate || 1))), of: "clip" };
  return s.sound.take ? { key: fileOf(s.sound.take), from: ms(s.sound.from ?? 0), to: ms(s.sound.to ?? (s.sound.from ?? 0) + s.dur), of: "voice" } : null;
}
/** The measurement that is of this stretch: most of it, so moving an end by a few frames asks for nothing. */
function heardOn(all: readonly Heard[] | undefined, from: number, to: number): Heard | null {
  return (all ?? []).filter((h) => Math.min(h.to, to) - Math.max(h.from, from) >= 0.7 * Math.max(h.to - h.from, to - from)).sort((a, b) => Number(b.old ?? false) - Number(a.old ?? false)).at(-1) ?? null;
}
export function levelFor(lufs: number | null, of: "clip" | "voice"): number {
  if (lufs === null) return 0;
  const d = Math.max(DOWN_MOST, Math.min(UP_MOST, (of === "clip" ? CLIP_LUFS : VOICE_LUFS) - lufs));
  return Math.abs(d) < LEAST_DB ? 0 : Math.round(d * 10) / 10;
}

/** The film with every voice in it at its level. One that hasn't been measured yet is as it is. And a clip the person has turned is turned from there, Studio sound on or off: what they say comes last. */
export function withLevels(shots: PlayShot[], sounds: Sounds | undefined): PlayShot[] {
  const turned = (s: PlayShot): PlayShot => { const v = s.clip?.sound ? s.clip.volume : undefined; if (!v) return !s.clip?.sound && s.sound.take && s.sound.turned ? { ...s, sound: { ...s.sound, level: Math.round(((s.sound.level ?? 0) + s.sound.turned) * 10) / 10 } } : s; const { even } = s.clip!, level = Math.round(((s.clip!.level ?? 0) + v) * 10) / 10; return { ...s, clip: { ...s.clip!, ...(even ? { even: { ...even, lift: Math.round((even.lift + v) * 10) / 10 } } : {}), level } }; };
  if (!sounds) return shots.map(turned);
  const made = new Set(sounds.voices.values());
  return shots.map((s) => {
    const x = stretch(s);
    /* What came out of the studio is set already. */
    if (!x || made.has(x.key)) return turned(s);
    const h = heardOn(sounds.levels.get(x.key), x.from, x.to), even = x.of === "clip" ? h?.even : null, level = even ? Math.round((even.gain + even.lift - HELD_DB) * 10) / 10 : h ? levelFor(h.lufs, x.of) : 0;
    return !level && !even ? turned(s) : x.of === "clip" ? turned({ ...s, clip: { ...s.clip!, level, ...(even ? { even } : {}) } }) : turned({ ...s, sound: { ...s.sound, level } });
  });
}

export interface ToDo { voices: string[]; spans: Array<{ key: string; from: number; to: number }>; /** Recordings nobody has looked at for distortion. Whether Studio sound is on or not. */ louds: string[]; /** And whose delivery hasn't been measured. */ hows: string[] }
/** Never measured, or only the old way. */
const wants = (h: Heard | null): boolean => !h || Boolean(h.old);
/** What a film still has to have done to it. `at` leaves out what failed a moment ago, and what has failed too often is not asked for again: the line is heard as it was recorded. */
export function soundsLeft(now: Pick<FilmNow, "takes" | "sounds" | "louds" | "hows">, shots: readonly PlayShot[], at = Date.now()): ToDo {
  const sounds = now.sounds, voices = new Set<string>(), spans = new Map<string, ToDo["spans"][number]>();
  const louds = now.louds ? [...new Set([...readings(now).values()].map((t) => t.at(-1)!.r2Key).filter((k) => !now.louds!.has(k)))] : [];
  /* The last three readings of a line: what he would choose between. */
  const hows = now.hows ? [...new Set([...readings(now).values()].flatMap((t) => t.slice(-3).map((x) => x.r2Key)).filter((k) => !now.hows!.has(k)))] : [];
  if (!sounds) return { voices: [], spans: [], louds, hows };
  const takes = new Map(now.takes.map((t) => [t.r2Key, t])), made = new Set(sounds.voices.values());
  const spent = (k: string): boolean => (sounds.failed.get(k)?.tries ?? 0) >= TRIES, later = (k: string): boolean => at - (sounds.failed.get(k)?.at ?? 0) < AGAIN_MS;
  for (const s of shots) {
    const x = stretch(s);
    if (!x || made.has(x.key)) continue;
    const take = x.of === "voice" ? takes.get(x.key) : undefined;
    /* His own reading. Somebody's old recording is of its time and stays so (src/film-voices.ts), and a voice made by a machine has no room in it. */
    if (take && !take.voice && readWay(take) === null && !spent(x.key)) { if (!later(x.key)) voices.add(x.key); continue; }
    const k = spanKey(x);
    if (x.to - x.from >= 300 && wants(heardOn(sounds.levels.get(x.key), x.from, x.to)) && !spent(k) && !later(k)) spans.set(k, { key: x.key, from: x.from, to: x.to });
  }
  return { voices: [...voices], spans: [...spans.values()], louds, hows };
}
export const nothingLeft = (d: Pick<ToDo, "voices" | "spans">): boolean => !d.voices.length && !d.spans.length;

/** How far it has got, in a sentence, or nothing to say. */
export function studioSays(now: Pick<FilmNow, "takes" | "sounds">, shots: readonly PlayShot[]): string {
  if (!now.sounds) return "";
  const takes = new Map(now.takes.map((t) => [t.r2Key, t])), made = new Set(now.sounds.voices.values()), lines = (n: number): string => (n === 1 ? "1 line" : `${n} lines`);
  const own = [...new Set(shots.flatMap((s) => (s.sound.take ? [fileOf(s.sound.take)] : [])))].filter((k) => made.has(k) || (takes.has(k) && !takes.get(k)!.voice && readWay(takes.get(k)!) === null));
  const done = own.filter((k) => made.has(k)).length, failed = own.filter((k) => !made.has(k) && (now.sounds!.failed.get(k)?.tries ?? 0) >= TRIES).length, left = own.length - done - failed;
  return [left ? `${lines(left)} of ${own.length} still to be cleaned up. It is done by itself.` : "", failed ? `It didn’t work on ${lines(failed)}, so ${failed === 1 ? "that one is" : "those are"} as you recorded ${failed === 1 ? "it" : "them"}.` : "", !left && done ? `${done === own.length ? "Every line you recorded" : lines(done)} cleaned up.` : ""].filter(Boolean).join(" ");
}

// ── kept ────────────────────────────────────────────────────────────

/** Everything known of the sound of what this film has on it, by the file: a copy of the film, or the same clip in another, has it too. */
export async function soundsOf(db: D1Database, projectId: string): Promise<Sounds> {
  const { results } = await db
    .prepare("SELECT r2_key, part, studio_key, lufs, CASE WHEN part = 'how' THEN NULL ELSE even END AS even, why, tries, made, created_at FROM film_sounds WHERE r2_key IN (SELECT r2_key FROM film_takes WHERE project_id = ?1 UNION SELECT r2_key FROM film_clips WHERE project_id = ?1)")
    .bind(projectId)
    .all<{ r2_key: string; part: string; studio_key: string | null; lufs: number | null; even: string | null; why: string | null; tries: number; made: number; created_at: number }>();
  const voices = new Map<string, string>(), levels = new Map<string, Heard[]>(), failed = new Map<string, { tries: number; at: number; why: string }>(), louds = new Map<string, number | null>(), hows = new Set<string>();
  for (const r of results ?? []) {
    if (r.part === LOUD) { louds.set(r.r2_key, r.lufs); continue; }
    if (r.part === HOW) { if (r.lufs === DELIVERY_MADE) hows.add(r.r2_key); continue; }
    /* Said by a machine from before it knew how (film-studio-run.ts, NotYet): on the day this went live those were kept as tries. */
    if (r.why !== null && OLD_MACHINE.test(r.why)) continue;
    if (r.why !== null) { if (r.part ? r.made === HEARD_MADE : r.made === STUDIO_MADE) failed.set(r.part ? `${r.r2_key}|${r.part}` : r.r2_key, { tries: r.tries, at: r.created_at, why: r.why }); }
    else if (r.studio_key) { if (r.made === STUDIO_MADE) voices.set(r.r2_key, r.studio_key); }
    else { const [from, to] = r.part.split("-").map(Number); levels.set(r.r2_key, [...(levels.get(r.r2_key) ?? []), { from, to, lufs: r.lufs, ...(r.even ? { even: JSON.parse(r.even) as Even } : {}), ...(r.made < HEARD_MADE ? { old: true as const } : {}) }]); }
  }
  return { voices, levels, failed, louds, hows };
}

/** Kept, whatever came of it: what it became, how loud it is, or why not and how often that has been. */
/** Each recording's voice as it goes, for what is said of how it was read. */
export async function curvesOf(db: D1Database, projectId: string): Promise<Map<string, Curve>> {
  const { results } = await db.prepare("SELECT r2_key, even FROM film_sounds WHERE part = 'how' AND lufs = ? AND even IS NOT NULL AND r2_key IN (SELECT r2_key FROM film_takes WHERE project_id = ?)").bind(DELIVERY_MADE, projectId).all<{ r2_key: string; even: string }>();
  return new Map((results ?? []).map((r) => [r.r2_key, JSON.parse(r.even) as Curve]));
}
export async function keepSound(db: D1Database, projectId: string, x: { key: string; part?: string; studio?: string; lufs?: number | null; even?: Even | Curve | null; why?: string }, at = Date.now()): Promise<void> {
  await db
    .prepare(`INSERT INTO film_sounds (r2_key, part, project_id, studio_key, lufs, why, tries, made, created_at, even) VALUES (?1, ?2, ?3, ?4, ?5, ?6, 1, ?7, ?8, ?9)
              ON CONFLICT(r2_key, part) DO UPDATE SET studio_key = excluded.studio_key, lufs = excluded.lufs, why = excluded.why, tries = CASE WHEN film_sounds.made = excluded.made THEN film_sounds.tries + 1 ELSE 1 END, made = excluded.made, even = excluded.even, created_at = excluded.created_at`)
    .bind(x.key, x.part ?? "", projectId, x.studio ?? null, x.lufs ?? null, x.why ? x.why.slice(0, 300) : null, x.part ? HEARD_MADE : STUDIO_MADE, at, x.even ? JSON.stringify(x.even) : null)
    .run();
}
