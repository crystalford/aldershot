/**
 * THE SOUND OF A VIDEO, READ ONCE — its loudness a second, its pitch a tenth
 * of a second, and its audio fingerprint, kept beside the video; and what
 * any span of it sounds like, read off those without opening the audio.
 *
 * WHY. The research on choosing and composing
 * (docs/research/raw/pass-4-choosing-and-composing.md) needs two things the
 * read step never measured. Its selector orders moments from calm to heated
 * by loudness, pitch range and speech rate (Q1). Its duplicate detection
 * compares videos by audio fingerprint (Q3). Decision 49 lets the read step
 * grow to measure them.
 *
 * WHERE IT IS MEASURED. On the render machine, in the pass that makes the
 * editing copy (container/sound.mjs, container/render.mjs): the machine is
 * awake and the copy is on its disk. A video that already has its copy is
 * measured from that copy by `measureSound`, which is asked for when
 * something needs the sound — never from the clock, because a job that runs
 * whether or not anyone opens the app is a standing bill (src/proxy.ts has
 * that lesson).
 *
 * WHAT IS KEPT is the series, not numbers per moment: a moment is a span of
 * words, and which spans exist changes with every rule. About 40 KB an hour,
 * as one JSON file in storage, named on the video's row.
 *
 * WHAT A SPAN SOUNDS LIKE (`spanSound`), in the research's own measures:
 *   loudness   how much louder or quieter than this video usually is when
 *              someone is speaking, in dB. Against its own video, so one
 *              channel's microphone gain doesn't make all its clips loud —
 *              and because the level itself depends on what it was read
 *              from: a mono original reads 3 dB lower from its stereo
 *              editing copy. Never compare this across videos.
 *   pitch      how far the voice ranges: the 90th hundredth of its pitch
 *              less the 10th, in semitones.
 *   rate       words a second, from the word timings.
 * None of them is shown to anyone as a number (invariant 3). They are what
 * an order is computed from, and a reason is said about.
 */
import type { Env } from "./env.ts";
import { encoderFor } from "./encode.ts";
import { presignGet } from "./r2sign.ts";

/** One loudness value a second; one pitch value every tenth of a second; a fingerprint value about every eighth. The container's steps. */
export const LOUD_STEP_S = 1;
export const PITCH_STEP_S = 0.1;
/** Chromaprint's step: a 4096-sample frame at 11,025 Hz, two thirds overlapped. */
export const PRINT_STEP_S = 4096 / 3 / 11025;

/* How the two series are written down, one byte a value — the same two formulas as container/sound.mjs, and a test holds them together. */
export const loudDb = (code: number): number => code / 2.5 - 100;
export const pitchSemitones = (code: number): number | null => (code > 0 ? (code - 1) / 6 : null);

export interface Sound {
  seconds: number;
  /** A byte a second: `loudDb`. 0 is silence. */
  loud: Uint8Array;
  /** A byte a tenth of a second: `pitchSemitones`. 0 is no voice. */
  pitch: Uint8Array;
  /** Chromaprint's raw values, about eight a second. */
  print: Uint32Array;
}

export class SoundShapeError extends Error {}

const bytes = (b64: unknown, what: string): Uint8Array => {
  if (typeof b64 !== "string" || !/^[A-Za-z0-9+/]*={0,2}$/.test(b64)) throw new SoundShapeError(`${what} isn't there`);
  const bin = atob(b64), out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
};

/**
 * What the render machine sent, checked before it is kept or used: the shape
 * is closed, and the three series have to be the lengths the audio's length
 * says they are. An answer that doesn't fit is thrown, never kept — a file of
 * the wrong shape would be read by everything after it as a quiet video.
 */
export function parseSound(v: unknown): Sound {
  if (typeof v !== "object" || v === null || Array.isArray(v)) throw new SoundShapeError("not a sound");
  const o = v as Record<string, unknown>;
  for (const k of Object.keys(o)) if (!["v", "seconds", "loud", "pitch", "print"].includes(k)) throw new SoundShapeError(`doesn't have a "${k}"`);
  if (o.v !== 1) throw new SoundShapeError("a version this doesn't read");
  if (typeof o.seconds !== "number" || !(o.seconds > 0) || !Number.isFinite(o.seconds) || o.seconds > 48 * 3600) throw new SoundShapeError("no length");
  const loud = bytes(o.loud, "loudness"), pitch = bytes(o.pitch, "pitch"), raw = bytes(o.print, "fingerprint");
  /* A value a second, give or take the part-second at the end; a value a tenth; and whole 32-bit values. */
  if (Math.abs(loud.length - o.seconds / LOUD_STEP_S) > 1) throw new SoundShapeError("loudness is the wrong length");
  if (Math.abs(pitch.length - o.seconds / PITCH_STEP_S) > 2) throw new SoundShapeError("pitch is the wrong length");
  if (raw.length % 4 !== 0) throw new SoundShapeError("fingerprint is cut short");
  const print = new Uint32Array(raw.length / 4), view = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
  for (let i = 0; i < print.length; i++) print[i] = view.getUint32(i * 4, true);
  /* Never more values than the audio is long; it is a little short of it, by the first frame. */
  if (print.length > o.seconds / PRINT_STEP_S + 2) throw new SoundShapeError("fingerprint is the wrong length");
  return { seconds: o.seconds, loud, pitch, print };
}

/** Where a video's sound is kept: beside the video, derived from its key, so a second measuring overwrites the first. */
export function soundKeyFor(sourceKey: string): string {
  if (/\.sound\.json$/i.test(sourceKey)) return sourceKey;
  return sourceKey.replace(/\.edit\.mp4$/i, "").replace(/\.[a-z0-9]+$/i, "") + ".sound.json";
}

/** Keep what the machine sent: checked first, then stored as it came, then named on the video's row. */
export async function keepSound(env: Pick<Env, "DB" | "MEDIA">, source: { id: string; r2_key: string }, sent: unknown): Promise<Sound> {
  const sound = parseSound(sent);
  const key = soundKeyFor(source.r2_key);
  await env.MEDIA.put(key, JSON.stringify(sent), { httpMetadata: { contentType: "application/json" } });
  await env.DB.prepare("UPDATE sources SET sound_r2_key = ? WHERE id = ?").bind(key, source.id).run();
  return sound;
}

/** A video's sound, from storage; null when it was never measured or the file has gone or doesn't read. */
export async function getSound(env: Pick<Env, "MEDIA">, soundKey: string | null | undefined): Promise<Sound | null> {
  if (!soundKey) return null;
  const o = await env.MEDIA.get(soundKey).catch(() => null);
  if (!o) return null;
  try {
    return parseSound(await o.json());
  } catch {
    return null;
  }
}

/**
 * MEASURE A VIDEO THAT ALREADY HAS ITS EDITING COPY, from that copy. For
 * footage read before the read step measured sound. Answers whether it was
 * measured; every way it isn't is said in the log and leaves the video as
 * it was — a video with no sound measured is still a video, and whatever
 * wanted its sound goes without.
 */
export async function measureSound(env: Env, source: { id: string; r2_key: string; proxy_r2_key?: string | null; sound_r2_key?: string | null }): Promise<{ ok: boolean; cpuMs: number }> {
  const t0 = Date.now();
  if (source.sound_r2_key) return { ok: true, cpuMs: 0 };
  /* The copy when there is one: it is a fraction of the size and the fingerprint is taken from the same kind of audio as everyone else's. */
  const from = source.proxy_r2_key || source.r2_key;
  const container = encoderFor(env, `sound-${source.id}`);
  if (!container) return { ok: false, cpuMs: 0 };
  try {
    const url = (await presignGet(env, from, 7200)) ?? (env.MEDIA_PUBLIC_BASE ? `${env.MEDIA_PUBLIC_BASE}/media/${from}` : null);
    if (!url) throw new Error("couldn't give the machine a way to read the file");
    const res = await container.fetch("http://container/sound", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ url }),
      signal: AbortSignal.timeout(20 * 60 * 1000),
    });
    if (!res.ok) throw new Error(`the machine answered ${res.status}: ${(await res.text().catch(() => "")).slice(0, 200)}`);
    await keepSound(env, source, await res.json());
    return { ok: true, cpuMs: Date.now() - t0 };
  } catch (e) {
    console.log(`[sound] ${source.id}: ${e instanceof Error ? e.message : String(e)}`);
    return { ok: false, cpuMs: Date.now() - t0 };
  } finally {
    await container.release?.().catch(() => undefined);
  }
}

// ── what a span sounds like ────────────────────────────────────────────

const usual = new WeakMap<Sound, number | null>();
/**
 * How loud this video usually is when someone is speaking: the middle value
 * of its seconds that have a voice in them, in dBFS. Null for a video with
 * no speech found in it.
 */
export function usualLoudness(s: Sound): number | null {
  if (usual.has(s)) return usual.get(s)!;
  const per = Math.round(LOUD_STEP_S / PITCH_STEP_S), spoken: number[] = [];
  for (let i = 0; i < s.loud.length; i++) {
    let voiced = false;
    for (let k = i * per; k < (i + 1) * per && k < s.pitch.length; k++) if (s.pitch[k]) { voiced = true; break; }
    if (voiced) spoken.push(s.loud[i]);
  }
  spoken.sort((a, b) => a - b);
  const out = spoken.length ? loudDb(spoken[spoken.length >> 1]) : null;
  usual.set(s, out);
  return out;
}

export interface SpanSound {
  /** dB louder (or, negative, quieter) than this video's usual speech. Null when the span or the video has nothing to measure. */
  loudDb: number | null;
  /** How far the voice ranges across the span, in semitones. Null with under a second of voice in it. */
  pitchSt: number | null;
}

/**
 * What the span from `startMs` to `endMs` of a video sounds like. The
 * loudness is the span's mean power (so one shout in ten seconds counts for
 * what it was), against the video's usual; the pitch range is between the
 * 10th and 90th hundredths of the voice found in it, so one squeak doesn't
 * set it.
 */
export function spanSound(s: Sound, startMs: number, endMs: number): SpanSound {
  /* A span that is empty, backwards or past the end touches nothing, and says so below. */
  const a = Math.max(0, startMs / 1000), b = endMs / 1000;
  /* Loudness: every second the span touches, weighted by how much of it the span covers. */
  let power = 0, weight = 0;
  for (let i = Math.floor(a / LOUD_STEP_S); i < s.loud.length && i * LOUD_STEP_S < b; i++) {
    const w = Math.min(b, (i + 1) * LOUD_STEP_S) - Math.max(a, i * LOUD_STEP_S);
    if (w <= 0) continue;
    power += w * (s.loud[i] ? 10 ** (loudDb(s.loud[i]) / 10) : 0);
    weight += w;
  }
  const base = usualLoudness(s);
  const loud = weight > 0 && power > 0 && base !== null ? 10 * Math.log10(power / weight) - base : null;
  /* Pitch: the voiced tenths inside the span. */
  const st: number[] = [];
  for (let k = Math.floor(a / PITCH_STEP_S); k < s.pitch.length && k * PITCH_STEP_S < b; k++) if (s.pitch[k]) st.push(pitchSemitones(s.pitch[k])!);
  st.sort((x, y) => x - y);
  const at = (q: number) => st[Math.min(st.length - 1, Math.floor(q * st.length))];
  return { loudDb: loud === null ? null : Math.round(loud * 10) / 10, pitchSt: st.length >= 10 ? Math.round((at(0.9) - at(0.1)) * 10) / 10 : null };
}

/** Words a second across a span, from its word timings: the research's third measure, which needs no audio. Null for a span with no length. */
export function speechRate(words: number, startMs: number, endMs: number): number | null {
  const s = (endMs - startMs) / 1000;
  return s > 0 && words > 0 ? Math.round((words / s) * 100) / 100 : null;
}
