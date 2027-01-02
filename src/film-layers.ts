/**
 * MUSIC IN LAYERS, TIED TO WORDS (decision 291).
 *
 * The director upgrade, 2 Jan 2027: "The video takes one music track. When the
 * narration is recorded and the timing moves, the whole mix has to be
 * rebuilt." The strings, the synth that creeps in over them and the last low
 * note were one file, mixed to a voice nobody had recorded yet.
 *
 * A LAYER IS A FILE WITH A NAME. The script says when it comes in, how loud it
 * is from there and when it goes, each on a word:
 *
 *   [layer: strings | in | over 3]
 *   [layer: synth | in at 40% | on "robots" | over 8]
 *   [layer: strings | out | on "empty" | over 0]
 *
 * Nothing about when is kept but the words. Where a layer starts and how loud
 * it is at each moment are worked out from the cut each time it is asked for
 * (invariant 1), so a line recorded slower than it was planned moves the music
 * with it and nobody mixes anything again.
 *
 * IT KEEPS OUT OF THE WAY as a track does (src/film-music.ts): low under words,
 * up where nobody talks, gone where the script says silence or stops dead. How
 * loud a layer is said to be is a share of that.
 *
 * ONE LIST OF POINTS says how loud it is, which the page and the encoder both
 * read as straight lines from one to the next: what is heard in the room is
 * what is rendered.
 */
import { MUSIC_OUT_S, MUSIC_RAMP_S, musicLevel, MUSIC_FULL } from "./film-music.ts";
import type { PlayShot } from "./film-player.ts";

export interface LayerCue {
  name: string;
  does: "in" | "out" | "to";
  /** The word it happens on. Where the shot starts when there is none. */
  on?: string;
  /** How loud from here, in hundredths of how loud a track is. */
  level?: number;
  /** Seconds it takes. */
  over?: number;
  /** Coming in: in step with whatever layer is playing, so parts of one piece stay together. */
  step?: true;
  /** Coming in: this many seconds into the file falls on the word, and it starts that much sooner. */
  lands?: number;
  /** Coming in: it starts again when it runs out. */
  round?: true;
}
/** The same with its moment found, in seconds into the shot. */
export type LayerAt = Omit<LayerCue, "on"> & { at: number };
export interface LayerPlay {
  name: string;
  src: string;
  /** When it starts, in seconds into the shot it is on, and where in its file. */
  at: number;
  from: number;
  dur: number;
  round?: true;
  /** How loud, from its own start: straight lines between these. */
  vol: Array<[number, number]>;
}
export interface LayerFile { id: string; name: string; key: string; durMs: number | null }

export const LAYER_LETTERS = 30, LAYERS_A_SHOT = 6, LAYER_LOUDEST = 200, LAYER_SLOWEST_S = 30;
/** Seconds to come in or go, and to get louder or quieter, when nobody says. */
export const LAYER_IN_S = 2, LAYER_TO_S = 1;
/** As many as can play at once. */
export const LAYERS_AT_ONCE = 8;
/** At once, without a click. */
const AT_ONCE_S = 0.02;
const r3 = (n: number): number => Math.round(n * 1000) / 1000;

const NAME = /^[a-z0-9][a-z0-9 '’-]*$/i;
export const layerName = (raw: string): string | null => { const n = raw.replace(/\s+/g, " ").trim().toLowerCase(); return n && n.length <= LAYER_LETTERS && NAME.test(n) ? n : null; };
const within = (v: unknown, lo: number, hi: number): v is number => typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi;

/** One as a rule holds it, or null for anything that isn't one. */
export function layerOf(v: unknown, letters: number): LayerCue | null {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  if (Object.keys(o).some((k) => !["name", "does", "on", "level", "over", "step", "lands", "round"].includes(k))) return null;
  if (typeof o.name !== "string" || layerName(o.name) !== o.name || !["in", "out", "to"].includes(o.does as string)) return null;
  if (o.on !== undefined && (typeof o.on !== "string" || !o.on.trim() || o.on.length > letters)) return null;
  if (o.level !== undefined ? o.does === "out" || !within(o.level, 1, LAYER_LOUDEST) : o.does === "to") return null;
  if (o.over !== undefined && !within(o.over, 0, LAYER_SLOWEST_S)) return null;
  const ins = o.step !== undefined || o.lands !== undefined || o.round !== undefined;
  if (ins && (o.does !== "in" || (o.step !== undefined && o.step !== true) || (o.round !== undefined && o.round !== true) || (o.lands !== undefined && !within(o.lands, 0.1, 1800)) || (o.step && o.lands !== undefined))) return null;
  return { name: o.name, does: o.does as LayerCue["does"], ...(o.on ? { on: o.on as string } : {}), ...(o.level !== undefined ? { level: o.level as number } : {}), ...(o.over !== undefined ? { over: o.over as number } : {}), ...(o.step ? { step: true as const } : {}), ...(o.lands !== undefined ? { lands: o.lands as number } : {}), ...(o.round ? { round: true as const } : {}) };
}

/** What a script says after "layer:", or what is wrong with it. */
export function readLayer(body: string, letters: number): LayerCue | { problem: string } {
  const parts = body.split("|").map((x) => x.trim()).filter(Boolean), name = layerName(parts[0] ?? ""), short = `[layer: ${body.trim().slice(0, 60)}]`;
  const no = (why: string): { problem: string } => ({ problem: `${short} ${why}` });
  if (!name) return no(`needs the layer’s name first, in up to ${LAYER_LETTERS} letters, like [layer: strings | in].`);
  const cue: LayerCue = { name, does: "in" };
  let said = false;
  for (const p of parts.slice(1)) {
    const does = /^(in|out)(?:\s+at\s+(\d{1,3})\s*%)?$/i.exec(p) ?? /^()(\d{1,3})\s*%$/.exec(p), on = /^on\s+["“”']?(.+?)["“”']?$/i.exec(p), over = /^over\s+(\d{1,2}(?:\.\d{1,2})?)\s*(?:s|secs?|seconds?)?$/i.exec(p), lands = /^(?:its\s+)?(?:(\d{1,2}):)?(\d{1,4}(?:\.\d{1,3})?)\s*(?:s|secs?|seconds?)?\s+lands$/i.exec(p);
    if (does) {
      if (said) return no("says twice what the layer does. Give each its own cue.");
      said = true;
      cue.does = does[1] ? (does[1].toLowerCase() as "in" | "out") : "to";
      if (does[2] !== undefined) cue.level = Number(does[2]);
    } else if (on) cue.on = on[1]!.trim();
    else if (over) cue.over = Number(over[1]);
    else if (lands) cue.lands = Number(lands[1] ?? 0) * 60 + Number(lands[2]);
    else if (/^in step$/i.test(p)) cue.step = true;
    else if (/^(?:goes round|round and round|loops?)$/i.test(p)) cue.round = true;
    else return no(`has “${p.slice(0, 40)}” in it, which isn’t one of the things a layer can be told: in, in at 40%, 60%, out, on "a word", over 4, in step, 12.5 lands, or goes round.`);
  }
  if (!said) return no("doesn’t say what the layer does. Write in, out, or how loud, like 60%.");
  return layerOf(cue, letters) ?? no(`can’t be done as it is written. How loud is from 1% to ${LAYER_LOUDEST}%, it can take up to ${LAYER_SLOWEST_S} seconds, and in step, lands and goes round are for a layer coming in.`);
}
export const layerSaid = (c: LayerCue): string => `[layer: ${[c.name, c.does === "to" ? `${c.level}%` : `${c.does}${c.level !== undefined ? ` at ${c.level}%` : ""}`, c.on ? `on "${c.on}"` : "", c.over !== undefined ? `over ${c.over}` : "", c.step ? "in step" : "", c.lands !== undefined ? `${c.lands} lands` : "", c.round ? "goes round" : ""].filter(Boolean).join(" | ")}]`;
export const layerSays = (c: LayerCue): string => `the ${c.name} ${c.does === "in" ? "come in" : c.does === "out" ? "go" : `go to ${c.level}%`}${c.on ? ` on “${c.on}”` : ""}`;

// ── how loud, and when ───────────────────────────────────────────────────

/** Straight lines: how loud it is at a moment. Written into the player as it stands. */
export function volAt(vol: ReadonlyArray<readonly [number, number]>, t: number): number {
  if (!vol.length || t < vol[0]![0]) return 0;
  let a = 0, b = vol.length - 1;
  while (a < b) { const m = (a + b + 1) >> 1; if (vol[m]![0] <= t) a = m; else b = m - 1; }
  const p = vol[a]!, q = vol[a + 1];
  return !q || q[0] <= p[0] ? p[1] : p[1] + ((q[1] - p[1]) * (t - p[0])) / (q[0] - p[0]);
}

/** A level that is moved to, from wherever it had got to: a list of points, in order. */
class Line {
  points: Array<[number, number]> = [];
  at(t: number): number { return this.points.length ? volAt(this.points, Math.max(t, this.points[0]![0])) : 0; }
  to(t: number, v: number, over: number): void {
    const now = this.at(t);
    while (this.points.length && this.points.at(-1)![0] > t) this.points.pop();
    if (!this.points.length || this.points.at(-1)![0] < t) this.points.push([t, now]);
    this.points.push([t + Math.max(AT_ONCE_S, over), v]);
  }
}
/** What music up and music down do to it, as they do to the video's own music. */
const SAID: Partial<Record<NonNullable<PlayShot["music"]>, number>> = { up: 1.9, down: 0.4 };
/** How much room there is for music at every moment of the film: 1 is a shot it carries. */
function room(shots: readonly PlayShot[]): Line {
  const line = new Line();
  let was = -1;
  for (const s of shots) {
    const v = Math.min(1, (musicLevel(s) / MUSIC_FULL) * (SAID[s.music!] ?? 1));
    if (!line.points.length) line.points.push([s.startS, v]);
    else if (v !== was) line.to(s.startS, v, MUSIC_RAMP_S);
    was = v;
    if (s.dead !== undefined && s.dead < s.dur) { line.to(s.startS + s.dead, 0, AT_ONCE_S); was = 0; }
  }
  return line;
}

interface Going { shot: number; at: number; from: number; file: LayerFile; round: boolean; gain: Line; till: number | null }
/** Two lines multiplied, as points: where either turns, and every quarter of a second while both are moving. */
function times(a: Line, b: Line, from: number, till: number): Array<[number, number]> {
  const ts = new Set([from, till]);
  for (const l of [a, b]) for (const [t] of l.points) if (t > from && t < till) ts.add(t);
  const turns = [...ts].sort((x, y) => x - y), flat = (l: Line, x: number, y: number): boolean => Math.abs(l.at(x) - l.at(y)) < 1e-9;
  for (let k = 1; k < turns.length; k++) { const x = turns[k - 1]!, y = turns[k]!; if (!flat(a, x, y) && !flat(b, x, y)) for (let t = x + 0.25; t < y; t += 0.25) ts.add(t); }
  const out: Array<[number, number]> = [];
  for (const t of [...ts].sort((x, y) => x - y)) {
    const p: [number, number] = [r3(t - from), r3(Math.min(1, a.at(t) * b.at(t) * MUSIC_FULL))], n = out.length;
    /* The middle one of three the same says nothing. */
    if (n > 1 && out[n - 1]![1] === p[1] && out[n - 2]![1] === p[1]) out[n - 1] = p;
    else if (n && out[n - 1]![0] === p[0]) out[n - 1] = p;
    else out.push(p);
  }
  return out;
}

/** Every shot, with the layers that start on it. One whose file isn't here yet isn't heard, and is said (`layersMissing`). */
export function withLayers(shots: PlayShot[], files: readonly LayerFile[] = []): PlayShot[] {
  if (!shots.some((s) => s.layered?.length) || !files.length) return shots;
  const byName = new Map(files.map((f) => [f.name, f])), space = room(shots), end = shots.at(-1)!, totalS = end.startS + end.dur;
  const on = new Map<string, Going>(), all: Going[] = [];
  const cues = shots.flatMap((s, k) => (s.layered ?? []).map((c) => ({ c, k, t: s.startS + Math.min(c.at, s.dur) }))).sort((a, b) => a.t - b.t);
  for (const { c, k, t } of cues) {
    const file = byName.get(c.name), now = on.get(c.name), here = now && (now.till === null || now.till > t) ? now : null, over = c.over ?? (c.does === "to" || here ? LAYER_TO_S : LAYER_IN_S);
    if (!file) continue;
    if (c.does === "out") { if (here) { here.gain.to(t, 0, over); here.till = t + Math.max(AT_ONCE_S, over); } continue; }
    const level = (c.level ?? 100) / 100;
    /* Told to come in while it is going out, or playing, it goes on from where it is. */
    if (here) { here.till = null; here.gain.to(t, level, over); continue; }
    if ([...on.values()].filter((x) => x.till === null || x.till > t).length >= LAYERS_AT_ONCE) continue;
    const other = c.step ? [...on.values()].find((x) => x.till === null || x.till > t) : undefined, early = Math.min(c.lands ?? 0, t), at = t - early;
    const g: Going = { shot: k, at, from: other ? other.from + (t - other.at) : (c.lands ?? 0) - early, file, round: Boolean(c.round), gain: new Line(), till: null };
    /* One that lands somewhere has come in by then. */
    g.gain.points.push([at, 0]);
    g.gain.to(at, level, c.lands !== undefined && c.over === undefined ? Math.min(LAYER_IN_S, Math.max(AT_ONCE_S, early)) : over);
    on.set(c.name, g); all.push(g);
  }
  const plays = new Map<number, LayerPlay[]>();
  for (const g of all) {
    const left = g.round || !g.file.durMs ? Infinity : g.file.durMs / 1000 - g.from, till = Math.min(g.till ?? totalS, g.at + left, totalS);
    if (till - g.at < 0.05) continue;
    /* And out with the film, so the film ends and it isn't cut off. */
    if (till >= totalS - 0.001 && totalS - MUSIC_OUT_S > g.at) g.gain.to(totalS - MUSIC_OUT_S, 0, MUSIC_OUT_S);
    const p: LayerPlay = { name: g.file.name, src: `/media/${g.file.key}`, at: r3(g.at - shots[g.shot]!.startS), from: r3(g.from), dur: r3(till - g.at), ...(g.round ? { round: true as const } : {}), vol: times(space, g.gain, g.at, till) };
    plays.set(g.shot, [...(plays.get(g.shot) ?? []), p]);
  }
  return shots.map((s, k) => (plays.has(k) ? { ...s, layers: plays.get(k)! } : s));
}
export const hasLayers = (shots: readonly PlayShot[]): boolean => shots.some((s) => s.layers?.length);
/** For the encoder, on the film's own clock. */
export const layersIn = (shots: readonly PlayShot[]): LayerLaid[] => shots.flatMap((s) => (s.layers ?? []).map(({ src, name: _n, ...p }) => ({ ...p, key: src.replace(/^\/media\//, ""), at: r3(s.startS + p.at) })));
export type LayerLaid = Omit<LayerPlay, "src" | "name"> & { key: string; url?: string };
/** The same for a part of the film, which starts at `s0` and ends at `s1`. */
export function layersFor(list: readonly LayerLaid[], s0: number, s1: number): LayerLaid[] {
  return list.flatMap((x) => {
    const a = Math.max(x.at, s0), b = Math.min(x.at + x.dur, s1), off = a - x.at;
    if (b - a < 0.02) return [];
    const inside = x.vol.filter(([t]) => t > off && t < b - x.at).map(([t, v]): [number, number] => [r3(t - off), v]);
    return [{ ...x, at: r3(a - s0), from: r3(x.from + off), dur: r3(b - a), vol: [[0, r3(volAt(x.vol, off))], ...inside, [r3(b - a), r3(volAt(x.vol, b - x.at))]] as Array<[number, number]> }];
  });
}

/** The layers the script calls for that nobody has sent a file for. */
export function layersMissing(shots: readonly PlayShot[], files: readonly LayerFile[]): string[] {
  const have = new Set(files.map((f) => f.name));
  return [...new Set(shots.flatMap((s) => (s.layered ?? []).map((c) => c.name)))].filter((n) => !have.has(n));
}
const list = (names: readonly string[]): string => names.map((n) => `“${n}”`).join(", ");
/** What there is to say of a film's layers to a connected chat. Null where it has none. */
export function layersSay(shots: readonly PlayShot[], files: readonly LayerFile[]): string | null {
  const gone = layersMissing(shots, files), called = new Set(shots.flatMap((s) => (s.layered ?? []).map((c) => c.name))), idle = files.filter((f) => !called.has(f.name)).map((f) => f.name);
  const bits = [files.length ? `Music layers here: ${list(files.map((f) => f.name))}.` : "", gone.length ? `The script calls for ${gone.length === 1 ? "a layer" : "layers"} nobody has sent: ${list(gone)}. Send each with send_file, as a layer, by that name.` : "", idle.length ? `Sent, and the script never brings ${idle.length === 1 ? "it" : "them"} in: ${list(idle)}.` : ""].filter(Boolean);
  return bits.length ? bits.join(" ") : null;
}

// ── kept ─────────────────────────────────────────────────────────────────

/** The newest file of each name that hasn't been taken off. */
export async function filmLayers(db: D1Database, projectId: string): Promise<LayerFile[]> {
  const { results } = await db.prepare("SELECT id, name, r2_key, dur_ms FROM film_layers WHERE project_id = ? AND off = 0 ORDER BY created_at DESC, id DESC").bind(projectId).all<{ id: string; name: string; r2_key: string; dur_ms: number | null }>();
  const seen = new Map<string, LayerFile>();
  for (const r of results ?? []) if (!seen.has(r.name)) seen.set(r.name, { id: r.id, name: r.name, key: r.r2_key, durMs: r.dur_ms });
  return [...seen.values()].sort((a, b) => a.name.localeCompare(b.name));
}
export async function addFilmLayer(db: D1Database, l: { projectId: string; name: string; key: string; mime: string; durMs: number | null }, now = Date.now()): Promise<void> {
  await db.prepare("INSERT INTO film_layers (id, project_id, name, r2_key, mime, dur_ms, off, created_at) VALUES (?, ?, ?, ?, ?, ?, 0, ?)").bind(crypto.randomUUID(), l.projectId, l.name, l.key, l.mime, l.durMs, now).run();
}
/** Taken off: every file of that name, so an older one doesn't come back. Kept, as everything is. */
export async function dropFilmLayer(db: D1Database, projectId: string, name: string): Promise<number> {
  return (await db.prepare("UPDATE film_layers SET off = 1 WHERE project_id = ? AND name = ? AND off = 0").bind(projectId, name).run()).meta?.changes ?? 0;
}
