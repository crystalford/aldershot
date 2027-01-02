/**
 * THE FILM AS IT WILL COME OUT, SEEN AND HEARD BEFORE IT IS MADE (decision
 * 154; third on the list from the session that cuts the owner's films).
 *
 * A chat could see the clips a film is made of, and never the film: a title
 * nobody could read, a ring in the wrong place or a quote cut off in the
 * middle of a word was found by the person, after an export. This makes a
 * small copy of the whole film, the way an export makes the real one, so the
 * two can't differ, and says what is in it.
 *
 * WHAT IS SEEN is a frame of each shot from that copy, at the moment most of
 * what is on it is on: titles, words, rings, the finish.
 *
 * WHAT IS HEARD is measured and never guessed. The encoder says how loud the
 * file is twenty times a second, with only its words in it and finished
 * (container/heard.mjs), and three things are read from the two: where there
 * is next to nothing to hear and nobody asked for quiet; where somebody in a
 * clip is still talking when it stops; and where what is under a voice is
 * nearly as loud as it is. Nothing here has listened to the words, and it
 * says so.
 *
 * ONE COPY FOR ONE FILM. It is kept by what the film was, so asking again
 * costs nothing until something changes, and the one before is let go.
 */
import { Cancelled, encode, EncodeError, encoderFor, StillEncoding } from "./encode.ts";
import type { Env } from "./env.ts";
import { filmMusic } from "./film-music.ts";
import { shotsNow, type PlayShot } from "./film-player.ts";
import { isLong, lookIn, madeIt, type LongAsk, type MakingWho, type PartAsk } from "./film-long.ts";
import { playTotal } from "./film-player.ts";
import { fileS, FILM_RENDER_DEADLINE_MS, filmForEncoder, HAND_OFF_MS, sectionShots, startLong } from "./film-render.ts";
import { numbered, TILES_MOST, type Tile } from "./film-see.ts";
import { filmNow, getFilmPlan, type FilmNow } from "./film-store.ts";
import { montageCuts } from "./film-montage.ts";
import { ulid } from "./id.ts";
import { beatJob, advance, createJob, failJob, finishJob, startJob } from "./jobs.ts";
import { plainWhy, RENDER_FAILED } from "./plain-why.ts";
import { putFromResponse } from "./r2stream.ts";
import { fmt } from "./rules.ts";
import { meter } from "./usage.ts";

// ── what is heard ───────────────────────────────────────────────────────

/** How loud the file is, `hz` times a second, in decibels under full: its words alone, and all of it. */
export interface Heard { hz: number; said: number[]; all: number[]; /** For each shot somebody in a clip is heard on, by its place in the film: how loud they are, just before it stops, and in the fifth of a second their recording goes on after it. */ ends: Array<{ cut: number; loud: number; before: number; after: number }>; /** The same of each line the person recorded, where it starts: just before it is heard from, and just after. Those lines are in `ends` too. */ starts?: Array<{ cut: number; loud: number; before: number; after: number }>; /** When the picture changes all at once, in seconds, the film's own cuts among them. Absent where it wasn't looked for. */ cuts?: number[]; /** Each stretch between: from, to, how much it is thrown about, how light it is and how much contrast is in it (container/shots.mjs). */ filmed?: number[][]; /** Where the picture stops: from, to. */ stood?: number[][] }
export function heardOf(v: unknown): Heard | null {
  const o = v as Heard | null, list = (x: unknown): boolean => Array.isArray(x) && x.length > 0 && x.length <= 400_000 && x.every((n) => typeof n === "number" && Number.isFinite(n) && n <= 6 && n >= -120);
  return o && typeof o === "object" && Number.isInteger(o.hz) && o.hz >= 5 && o.hz <= 100 && list(o.said) && list(o.all) ? { hz: o.hz, said: o.said, all: o.all, ends: (Array.isArray(o.ends) ? o.ends : []).filter((e) => e && [e.cut, e.loud, e.before, e.after].every((n) => typeof n === "number" && Number.isFinite(n))), ...(Array.isArray(o.starts) ? { starts: o.starts.filter((e) => e && [e.cut, e.loud, e.before, e.after].every((n) => typeof n === "number" && Number.isFinite(n))) } : {}), ...(Array.isArray(o.cuts) ? { cuts: o.cuts.filter((n) => typeof n === "number" && Number.isFinite(n) && n >= 0).slice(0, 5000) } : {}), ...(Array.isArray(o.filmed) ? { filmed: o.filmed.filter((f) => Array.isArray(f) && f.length === 5 && f.every((n) => typeof n === "number" && Number.isFinite(n))).slice(0, 5000) } : {}), ...(Array.isArray(o.stood) ? { stood: o.stood.filter((f) => Array.isArray(f) && f.length === 2 && f.every((n) => typeof n === "number" && Number.isFinite(n))).slice(0, 5000) } : {}) } : null;
}

/** Under this there is next to nothing to hear: the hum the house look puts under a film is quieter. */
export const QUIET_DB = -38;
/** For this long, before it is said. */
export const QUIET_S = 2;
/** Somebody still talking: this near to how loud they have been, both just before their clip stops and in their recording just after (container/heard.mjs has what this was tried on). */
export const STILL_DB = 7;
/** How much louder the film is than its words alone while somebody talks, before what is under them is said to cover them: at a decibel it is six under them, where it is worked at to be followed. */
export const COVER_DB = 1;
/** How far apart two people heard one after the other are, before the second makes somebody reach for the volume. */
export const JUMP_DB = 7;

export interface HeardFinding { ref: string; startS: number; kind: "quiet" | "cut-off" | "clipped" | "covered" | "edited" | "jump" | "shaky" | "dark" | "stopped"; text: string }
const db = (l: number[]): number => (l.length ? 10 * Math.log10(l.reduce((k, x) => k + 10 ** (x / 10), 0) / l.length) : -Infinity);
const loud = (l: number[]): number => [...l].sort((a, b) => b - a)[Math.floor(l.length * 0.3)] ?? -Infinity;
/** Whoever is heard on it: somebody in its clip, or the person's own recording. */
const talks = (s: PlayShot): boolean => Boolean(s.clip?.sound || s.sound.take);
/** Quiet because it was asked for, or because its line isn't recorded yet, which the film says already. */
const meant = (s: PlayShot): boolean => s.sound.mode === "silence" || s.look === "credits" || Boolean(s.clip?.linger) || (s.sound.mode === "vo" && !s.sound.take);

/** What is wrong with the sound of a film, by what was measured of it. `placed` is the shots whose clip stops on a word that was found, which don't stop in the middle of one; `words` what is said on each. */
export function heardFindings(shots: ReadonlyArray<PlayShot>, h: Heard, placed: ReadonlySet<string> = new Set(), lines: ReadonlyMap<string, string> = new Map()): HeardFinding[] {
  const out: HeardFinding[] = [], at = (t: number): number => Math.max(0, Math.round(t * h.hz)), ref = (s: PlayShot): string => `${s.section}:${s.shot - 1}`;
  const whose = (s: PlayShot): string => { const t = (lines.get(ref(s)) || s.sound.text || s.what || "").replace(/\s+/g, " ").replace(/^["“\s]+|["”\s]+$/g, ""); return `“${t.length > 60 ? `${t.slice(0, 59).trimEnd()}…` : t}”`; };
  /* Next to nothing to hear: a run of it, from the shot it starts in, where nobody asked for one. */
  const all = h.all.map((x, k) => { const t = k / h.hz, s = shots.find((y) => t >= y.startS && t < y.startS + y.dur); return x < QUIET_DB && s && !meant(s) ? s : null; });
  for (let k = 0; k < all.length; k++) {
    if (!all[k]) continue;
    let e = k;
    while (e < all.length && all[e]) e++;
    if ((e - k) / h.hz >= QUIET_S) out.push({ ref: ref(/* The shot most of it is in. */ all[Math.floor((k + e) / 2)]!), startS: k / h.hz, kind: "quiet", text: `Nothing can be heard for ${Math.round(((e - k) / h.hz) * 10) / 10} seconds from ${fmt(k / h.hz)}.` });
    k = e;
  }
  /* The recording goes on talking past where the clip stops, and nobody asked for it to stop there on a word. */
  for (const e of h.ends) {
    const s = shots[e.cut], next = shots[e.cut + 1];
    /* Their own line: the recording is as loud just after it stops being heard as just before, so its last word isn't all there. */
    if (s && !s.clip?.sound && s.sound.take && e.loud >= QUIET_DB - 10 && Math.min(e.before, e.after) > e.loud - STILL_DB) { out.push({ ref: ref(s), startS: s.startS, kind: "clipped", text: `You are still talking when ${whose(s)} stops at ${fmt(s.startS + s.dur)}, so its last word may be cut off.` }); continue; }
    if (!s?.clip?.sound || placed.has(ref(s)) || e.loud < QUIET_DB - 10) continue;
    /* The next shot is the same clip going on. */
    if (next?.clip?.sound && next.clip.src === s.clip.src && Math.abs(next.clip.fromS - (s.clip.fromS + s.dur)) < 0.15) continue;
    if (Math.min(e.before, e.after) > e.loud - STILL_DB) out.push({ ref: ref(s), startS: s.startS, kind: "cut-off", text: `${whose(s)} stops at ${fmt(s.startS + s.dur)} while they are still talking. It may be in the middle of a word.` });
  }
  for (const e of h.starts ?? []) {
    const s = shots[e.cut];
    if (s?.sound.take && !s.clip?.sound && e.loud >= QUIET_DB - 10 && Math.min(e.before, e.after) > e.loud - STILL_DB) out.push({ ref: ref(s), startS: s.startS, kind: "clipped", text: `You are talking already when ${whose(s)} starts at ${fmt(s.startS)}, so its first word may be cut off.` });
  }
  shots.forEach((s) => {
    if (!talks(s)) return;
    const a = at(s.startS), b = at(s.startS + s.dur), said = h.said.slice(a, b), both = h.all.slice(a, b);
    if (said.length < h.hz / 2 || both.length !== said.length) return;
    const top = loud(said);
    /* Too quiet to be anybody. */
    if (top < QUIET_DB) return;
    const words = said.map((x, i) => i).filter((i) => said[i] > top - 6), more = db(words.map((i) => both[i])) - db(words.map((i) => said[i]));
    if (more > COVER_DB) out.push({ ref: ref(s), startS: s.startS, kind: "covered", text: `What is under ${whose(s)} at ${fmt(s.startS)} is nearly as loud as the voice.` });
  });
  /*
   * FROM ONE VOICE TO THE NEXT (decision 185). A film made only of clips is
   * thirty recordings by thirty microphones, and what is wrong with it is
   * between them: each is fine by itself.
   */
  const heard = shots.filter((s) => talks(s)).map((s) => { const said = h.said.slice(at(s.startS), at(s.startS + s.dur)); return { s, top: said.length >= h.hz / 2 ? loud(said) : -Infinity }; }).filter((x) => x.top >= QUIET_DB);
  heard.forEach((x, k) => {
    const was = heard[k - 1], by = was ? x.top - was.top : 0;
    /* Only from one straight into the other: with something between them nobody hears the step. */
    /* One the person has turned is where they want it. */
    if (was && !x.s.clip?.volume && !was.s.clip?.volume && !x.s.sound.turned && !was.s.sound.turned && x.s.startS - (was.s.startS + was.s.dur) < 2 && Math.abs(by) > JUMP_DB) out.push({ ref: ref(x.s), startS: x.s.startS, kind: "jump", text: `${whose(x.s)} at ${fmt(x.s.startS)} is much ${by > 0 ? "louder" : "quieter"} than the one before it.` });
  });
  return out.sort((x, y) => x.startS - y.startS);
}

/** When a shot's picture is changed by the film itself, in seconds into it: a clip cut to, a jump in, words coming and going, somebody picked out. */
function ownChanges(s: PlayShot): number[] {
  const m = s.montage, starts = m && !m.together ? montageCuts(s.dur, m.cuts.length, m.edges) : [], jumps = [s.clip?.view, ...(m?.cuts.map((c) => c.view) ?? [])].flatMap((v) => v?.closer ?? []).map((u) => u * s.dur);
  return [0, s.dur, ...starts, ...jumps, ...(m?.cuts.flatMap((c) => c.shown?.flat() ?? []) ?? []), ...[...(s.notes ?? []), ...(s.count ?? [])].flatMap((n) => [n.at, n.till]), ...(s.cutout?.them ? [s.cutout.them.at] : []), ...(s.rewind ? [s.rewind.at] : []), ...(s.mix ? [s.mix.dur] : [])];
}
/** How near one of the film's own changes a change has to be, to be it: the picture is looked at twelve times a second. */
export const SAME_CUT_S = 0.3;
/**
 * CLIPS SOMEBODY HAD EDITED ALREADY: a change of picture inside a shot that
 * the film didn't make. A chat used a clip as if it were the original and it
 * was somebody else's cut of it, with other things put in (the list the owner
 * brought, 28 Dec 2026). A programme with two cameras is cut too, so it says
 * what is there and not that it is wrong.
 */
export function editedFindings(shots: ReadonlyArray<PlayShot>, cuts: readonly number[], lines: ReadonlyMap<string, string> = new Map()): HeardFinding[] {
  return shots.flatMap((s) => {
    /* A second of a stutter is the same frames over again. */
    if (s.scene || !(s.clip || s.montage?.cuts.some((c) => c.video)) || !s.section) return [];
    const own = ownChanges(s), at = cuts.filter((t) => t > s.startS && t < s.startS + s.dur && !own.some((o) => Math.abs(s.startS + o - t) < SAME_CUT_S) && !(s.stutter && t < s.startS + 1.2)), r = `${s.section}:${s.shot - 1}`, t = (lines.get(r) || s.sound.text || s.what || "").replace(/\s+/g, " ").replace(/^["“\s]+|["”\s]+$/g, "");
    return at.length ? [{ ref: r, startS: s.startS, kind: "edited" as const, text: `The picture changes ${at.length === 1 ? "once" : `${at.length} times`} inside ${s.montage ? "one of the clips" : "the clip"} under “${t.length > 60 ? `${t.slice(0, 59).trimEnd()}…` : t}”, at ${at.slice(0, 4).map((x) => fmt(x)).join(", ")}${at.length > 4 ? " and on" : ""}. It was edited before it got here.` }] : [];
  });
}

/** How much a picture is thrown about between one look and the next, twelve a second, before it is hard to watch. Measured on The Plow That Broke the Plains: 97 shots in 100 are under 1.5, and a picture shaken by a hundredth of its width is over 3. */
export const SHAKY = 2.6;
/** Light and contrast, of 255, under which there is next to nothing to see on a phone in daylight. */
export const DARK_LIGHT = 20, DARK_CONTRAST = 12;
/** And for this long, before either is said. */
export const FILMED_S = 1.5;
/**
 * HOW A CLIP WAS FILMED: that it shakes, or that there is next to nothing to
 * see in it. Counted, and only what can be counted honestly. Whether it is out
 * of focus or tilted isn't here: a plain sky measures as soft as a blurred
 * face does, and a hill is a tilted line.
 */
export function filmedFindings(shots: ReadonlyArray<PlayShot>, filmed: readonly number[][], lines: ReadonlyMap<string, string> = new Map()): HeardFinding[] {
  return shots.flatMap((s) => {
    /* What the film does to a clip moves it or darkens it too, and that was asked for. */
    if (s.scene || !s.section || !(s.clip || s.montage?.cuts.some((c) => c.video)) || s.stutter || s.fade || s.montage?.together) return [];
    const mine = filmed.map(([a, b, jolt, light, contrast]) => ({ secs: Math.min(b!, s.startS + s.dur) - Math.max(a!, s.startS), jolt: jolt!, light: light!, contrast: contrast! })).filter((x) => x.secs >= FILMED_S);
    const r = `${s.section}:${s.shot - 1}`, t = (lines.get(r) || s.sound.text || s.what || "").replace(/\s+/g, " ").replace(/^["“\s]+|["”\s]+$/g, ""), on = `“${t.length > 60 ? `${t.slice(0, 59).trimEnd()}…` : t}”`;
    return [
      ...(mine.some((x) => x.jolt > SHAKY) ? [{ ref: r, startS: s.startS, kind: "shaky" as const, text: `The clip under ${on} shakes a lot. A steadier few seconds of it would be easier to watch.` }] : []),
      ...(mine.some((x) => x.light < DARK_LIGHT && x.contrast < DARK_CONTRAST) ? [{ ref: r, startS: s.startS, kind: "dark" as const, text: `The clip under ${on} is so dark there is next to nothing to see, on a phone most of all.` }] : []),
    ];
  });
}

/**
 * A PICTURE THAT HAS STOPPED under something that should be moving (decision
 * 255): a clip of a stream that had frozen, one that ran out, or a file put
 * together wrong, which is how 88 seconds of one video went by. Somebody
 * stopped on purpose, a title and a photograph are left alone.
 */
export function stoodFindings(shots: ReadonlyArray<PlayShot>, stood: readonly number[][], lines: ReadonlyMap<string, string> = new Map()): HeardFinding[] {
  const over = (a: number, b: number, c: number, d: number): number => Math.max(0, Math.min(b, d) - Math.max(a, c));
  /** How much of a stretch a shot's moving pictures are meant to be on for. */
  const moving = (s: PlayShot, a: number, b: number): number => {
    if (s.scene || !s.section || s.stutter) return 0;
    if (s.montage) {
      const m = s.montage, starts = m.together ? m.cuts.map(() => 0) : montageCuts(s.dur, m.cuts.length, m.edges), on = m.cuts.map((c, k) => (c.video && !c.view?.drain ? over(a, b, s.startS + (starts[k] ?? 0), s.startS + (m.together ? s.dur : starts[k + 1] ?? s.dur)) : 0));
      return m.together ? Math.max(0, ...on) : on.reduce((x, y) => x + y, 0);
    }
    return s.clip && !s.clip.view?.drain ? over(a, b, s.startS, s.startS + s.dur) : 0;
  };
  return stood.flatMap(([a, b]) => {
    const on = shots.map((s) => ({ s, secs: moving(s, a!, b!) })).filter((x) => x.secs > 0.1), secs = on.reduce((k, x) => k + x.secs, 0), s = on[0]?.s;
    if (!s || secs < STOOD_S) return [];
    const r = `${s.section}:${s.shot - 1}`, t = (lines.get(r) || s.sound.text || s.what || "").replace(/\s+/g, " ").replace(/^["“\s]+|["”\s]+$/g, "");
    return [{ ref: r, startS: s.startS, kind: "stopped" as const, text: `The picture stops for ${Math.round(secs * 10) / 10} seconds from ${fmt(Math.max(a!, s.startS))}, under “${t.length > 60 ? `${t.slice(0, 59).trimEnd()}…` : t}”${on.length > 1 ? " and what comes after it" : ""}, while the sound goes on. ${on.length > 1 ? "Make the copy again, and if it still does, say so." : "Use a part of the clip where something moves."}` }];
  });
}
/** For this long, before it is said: the same as the meter's own (container/shots.mjs). */
export const STOOD_S = 1.5;

// ── what is seen ────────────────────────────────────────────────────────

/** When in a shot the most of what is on it is on: after the last of its words or rings comes up, while they all are. Otherwise the middle, or where a section's name is up on its first shot. */
export function seenAt(s: PlayShot, chapter = false): number {
  const on = [...(s.notes ?? []), ...(s.marks ?? []).filter((m) => m.shape !== "sweep")].map((x) => ({ at: x.at, till: x.till })), last = Math.max(0, s.dur - 0.1);
  if (on.length) { const up = Math.max(...on.map((x) => x.at)), off = Math.min(...on.filter((x) => x.till > up).map((x) => x.till), s.dur); return Math.max(0, Math.min(last, up + Math.min(0.9, (off - up) / 2))); }
  return chapter && s.dur > 1.6 ? Math.min(last, 1.4) : Math.min(last, s.dur * 0.6);
}

// ── the copy ────────────────────────────────────────────────────────────

export interface FilmCheck { /** The one section it is of, where it isn't all of the film. */ section?: string; id: string; of: string; state: "making" | "ready" | "failed"; key: string | null; pct: number; stage: string | null; heard: Heard | null; error: string | null; at: number }
/** Longer than a copy can take, so whatever was making it is gone. */
const LOST_MS = FILM_RENDER_DEADLINE_MS + 10 * 60 * 1000;
/** How many copies one person can have made in a day: each is a few minutes of a machine. */
export const CHECKS_A_DAY = 400;
/**
 * WHAT A DAY HAS, IN SECTIONS MADE (decision 253). It was thirty copies, and a
 * copy is ten machines or one: on 1 Jan 2027 an edited film and the chat
 * helping with it ran out by nine at night, a third of them lost to one shot
 * that couldn't be made. So what is counted is what was made, a part of a long
 * film or the whole of a short one, and putting a copy together is one more.
 * What was there already and was used again costs nothing.
 */
export async function checksLeft(d: D1Database, userId: string, now = Date.now()): Promise<number> {
  const r = await d.prepare("SELECT (SELECT COUNT(*) FROM film_parts WHERE user_id = ?1 AND made_at > ?2) + (SELECT COUNT(*) FROM film_checks WHERE user_id = ?1 AND created_at > ?2 AND state <> 'failed') AS n").bind(userId, now - 86_400_000).first<{ n: number }>();
  return Math.max(0, CHECKS_A_DAY - Number(r?.n ?? 0));
}
/** What is left, said before it runs out: how many more small changes can be checked, and how many more times all of it. Null while there is plenty. */
export function checksSay(left: number, parts: number): string | null {
  const small = Math.floor(left / 2), all = Math.floor(left / (parts + 1));
  return all >= 8 && small >= 40 ? null : `Copies left in this day: about ${small} more after a change to one section${parts > 1 ? `, or ${all} with every section made again` : ""}. Put several changes together before checking.`;
}

/** Changed when a copy is made another way, or looked at for something more: one from before isn't what would come out now, and wasn't looked at for it. */
export const CHECK_V = 3;
/** What the film is, as far as the copy goes: everything it is made from. */
export async function filmIs(db_: D1Database, projectId: string, now: FilmNow): Promise<string> {
  const track = await filmMusic(db_, projectId), said = JSON.stringify([CHECK_V, shotsNow(now), now.wide, track?.key ?? null]);
  return [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(said)))].slice(0, 16).map((x) => x.toString(16).padStart(2, "0")).join("");
}

export async function latestCheck(d: D1Database, projectId: string, now = Date.now(), section: string | null = null): Promise<FilmCheck | null> {
  const r = await d.prepare("SELECT c.id, c.of_film, c.state, c.r2_key, c.heard, c.error, c.created_at, c.section, j.state AS job, j.beat_at, j.pct, j.stage_label AS stage, j.error AS why FROM film_checks c LEFT JOIN jobs j ON j.ref_id = c.id AND j.type = 'film-check' WHERE c.project_id = ? AND c.section IS ? ORDER BY c.created_at DESC, c.id DESC LIMIT 1").bind(projectId, section).first<{ id: string; of_film: string; state: FilmCheck["state"]; r2_key: string | null; heard: string | null; error: string | null; created_at: number; section: string | null; beat_at: number | null; job: string | null; pct: number | null; stage: string | null; why: string | null }>();
  if (!r) return null;
  /* A job that was refused or given up on says why, and the copy it was for won't come. */
  const lost = r.state === "making" && (r.job === "failed" || now - Math.max(r.created_at, r.beat_at ?? 0) > LOST_MS);
  let heard: Heard | null = null;
  try { heard = heardOf(JSON.parse(r.heard ?? "null")); } catch { heard = null; }
  return { ...(r.section ? { section: r.section } : {}), id: r.id, of: r.of_film, state: lost ? "failed" : r.state, key: r.r2_key, pct: r.pct ?? 0, stage: r.stage, heard, error: lost ? r.why ?? "It stopped before it finished." : r.error, at: r.created_at };
}

/** The newest copy of each section that was checked by itself. */
export async function sectionChecks(d: D1Database, projectId: string, now = Date.now()): Promise<FilmCheck[]> {
  const { results } = await d.prepare("SELECT DISTINCT section FROM film_checks WHERE project_id = ? AND section IS NOT NULL").bind(projectId).all<{ section: string }>();
  return (await Promise.all((results ?? []).map((r) => latestCheck(d, projectId, now, r.section)))).filter((c): c is FilmCheck => c !== null);
}

export interface CheckAsk { type: "film-check"; jobId: string; checkId: string; userId: string; projectId: string; encodeId?: string; since?: number; /** Being made in parts: where that has got to (src/film-long.ts). */ look?: LongAsk }
/** A copy of the film as it is now: the one there is, the one being made, or a new one asked for. "many" where they have had as many as a day has. */
export async function askCheck(d: D1Database, userId: string, projectId: string, film: FilmNow, send: (m: CheckAsk) => Promise<void>, now = Date.now(), section: string | null = null): Promise<{ check: FilmCheck; is: string; /** Why the last one didn't come, where this is another go at it. */ missed?: string } | "many"> {
  const is = await filmIs(d, projectId, film), had = await latestCheck(d, projectId, now, section);
  if (had && ((had.of === is && had.state !== "failed") || had.state === "making")) return { check: had, is };
  if (!(await checksLeft(d, userId, now))) return "many";
  const id = ulid(now);
  /* Two who ask at the same moment both find nothing being made. Only the first of them starts one, and the other is given it: a second copy is the same few minutes of a machine for the same film. */
  const put = await d.prepare("INSERT INTO film_checks (id, project_id, user_id, of_film, state, created_at, section) SELECT ?1, ?2, ?3, ?4, 'making', ?5, ?6 WHERE NOT EXISTS (SELECT 1 FROM film_checks WHERE project_id = ?2 AND section IS ?6 AND id <> ?7 AND created_at >= ?8)").bind(id, projectId, userId, is, now, section, had?.id ?? "", had?.at ?? 0).run();
  if (!put.meta.changes) { const theirs = await latestCheck(d, projectId, now, section); if (theirs) return { check: theirs, is }; }
  const job = await createJob(d, { user_id: userId, type: "film-check", ref_id: id });
  await send({ type: "film-check", jobId: job.id, checkId: id, userId, projectId });
  return { check: { ...(section ? { section } : {}), id, of: is, state: "making", key: null, pct: 0, stage: null, heard: null, error: null, at: now }, is, ...(had?.state === "failed" && had.of === is && had.error ? { missed: had.error } : {}) };
}

/** The job: a small copy of the film as it stands, made the way an export is. Still going after as long as one job may wait, it says so, to be taken on (src/encode.ts, StillEncoding). */
export async function runFilmCheck(env: Env, m: CheckAsk, send: (p: PartAsk) => Promise<unknown> = async () => undefined): Promise<{ encodeId: string; since: number } | { look: LongAsk; since: number } | void> {
  const since = m.since ?? Date.now(), t0 = Date.now(), set = (sql: string, ...v: unknown[]) => env.DB.prepare(`UPDATE film_checks SET ${sql} WHERE id = ?`).bind(...v, m.checkId).run();
  const fail = async (why: string): Promise<void> => {
    await set("state = 'failed', error = ?", why);
    await failJob(env.DB, m.jobId, why);
    await meter(env.DB, { user_id: m.userId, job_id: m.jobId, job_type: "film-check", cpu_ms: Date.now() - t0, outcome: "failed" }).catch(() => undefined);
  };
  const key = `u/${m.userId}/films/${m.projectId}/checks/${m.checkId}.mp4`, who: MakingWho = { userId: m.userId, projectId: m.projectId, id: m.checkId, jobId: m.jobId, to: key };
  const kept = async (size: number, secs: number, heard: Heard | null, section: string | null): Promise<void> => {
    await set("state = 'ready', r2_key = ?, duration_s = ?, heard = ?, error = NULL", key, secs, heard ? JSON.stringify(heard) : null);
    await meter(env.DB, { user_id: m.userId, job_id: m.jobId, job_type: "film-check", cpu_ms: Date.now() - since, bytes_stored: size, outcome: "found" }).catch(() => undefined);
    await finishJob(env.DB, m.jobId);
    await onlyThis(env, m.projectId, m.checkId, section);
  };
  try {
    const row = await env.DB.prepare("SELECT state, section FROM film_checks WHERE id = ? AND user_id = ? AND project_id = ?").bind(m.checkId, m.userId, m.projectId).first<{ state: string; section: string | null }>();
    if (row?.state !== "making") return;
    const gone = async (): Promise<boolean> => (await env.DB.prepare("SELECT state FROM film_checks WHERE id = ?").bind(m.checkId).first<{ state: string }>())?.state !== "making";
    /* One look at a copy of a film too long to be made in one go. */
    const look = async (ask: LongAsk): Promise<{ look: LongAsk; since: number } | void> => {
      const got = await lookIn(env, who, ask, send, gone);
      if (got.state === "going") return { look: got.ask, since };
      if (got.state === "failed") return void (await fail(got.why));
      await kept(got.size, got.secs, heardOf(got.heard), row.section);
      await madeIt(env, who);
    };
    if (m.look) return await look(m.look);
    const encoder = encoderFor(env, `check-${m.checkId}`);
    if (!encoder) return void (await fail("The machine that makes it isn't running."));
    await startJob(env.DB, m.jobId, "drawing the shots");
    let plan: unknown = null, promised = 0;
    if (!m.encodeId) {
      const stored = await getFilmPlan(env.DB, m.projectId), now = stored ? await filmNow(env.DB, m.projectId, stored) : null, shots = now ? shotsNow(now) : [];
      if (!now || !shots.length) return void (await fail("There's nothing in the video to look at yet."));
      /* What it turned out to be a copy of, since the film may have moved on while this waited its turn. */
      await set("of_film = ?", await filmIs(env.DB, m.projectId, now));
      if (row.section !== null || isLong(playTotal(shots))) {
        const making = await startLong(env, who, now, shots, row.section, { format: "mp4_360", hear: true });
        return "problem" in making ? void (await fail(making.problem)) : await look({});
      }
      const made = await filmForEncoder(env, m.projectId, now, shots);
      if ("problem" in made) return void (await fail(made.problem));
      plan = { ...made.plan, format: "mp4_360", hear: true };
      promised = fileS(made.built);
    }
    let heard: Heard | null = null;
    const res = await encode(encoder, plan, { deadlineMs: FILM_RENDER_DEADLINE_MS, since, handOffMs: HAND_OFF_MS, cancelled: async () => { await beatJob(env.DB, m.jobId); return await gone(); }, ...(m.encodeId ? { resume: m.encodeId } : {}), onProgress: (st) => advance(env.DB, m.jobId, 5 + st.pct * 0.9, st.stage), onReady: (st) => { heard = heardOf(st.heard); } });
    await kept(await putFromResponse(env.MEDIA, key, res, { contentType: "video/mp4" }), Number(res.headers.get("x-duration-s")) || promised, heard, null);
  } catch (e) {
    if (e instanceof StillEncoding) return { encodeId: e.id, since };
    if (e instanceof Cancelled) return;
    await fail(e instanceof EncodeError ? plainWhy(e, RENDER_FAILED, `video check ${m.checkId}`) : plainWhy(e, "It stopped before it finished.", `video check ${m.checkId}`));
  }
}

/** The copies before this one, let go with their files: a copy is of the film as it was, and it can be made again. The rows stay a day, to be counted. */
async function onlyThis(env: Pick<Env, "DB" | "MEDIA">, projectId: string, id: string, section: string | null): Promise<void> {
  const { results } = await env.DB.prepare("SELECT id, r2_key FROM film_checks WHERE project_id = ? AND id <> ? AND section IS ? AND r2_key IS NOT NULL").bind(projectId, id, section).all<{ id: string; r2_key: string }>();
  for (const r of results ?? []) await env.MEDIA.delete(r.r2_key).catch(() => undefined);
  await env.DB.prepare("UPDATE film_checks SET r2_key = NULL, heard = NULL WHERE project_id = ? AND id <> ? AND section IS ? AND r2_key IS NOT NULL").bind(projectId, id, section).run();
  await env.DB.prepare("DELETE FROM film_checks WHERE project_id = ? AND id <> ? AND section IS ? AND created_at < ?").bind(projectId, id, section, Date.now() - 86_400_000).run();
}

/** The shots whose clip stops on the last word that was found in it. */
export const placedIn = (now: FilmNow): Set<string> => new Set(now.clips.filter((c) => c.words && !c.unheard).map((c) => `${c.ref.section}:${c.ref.i}`));

/** What the script says is on a shot at a moment of it: of several clips, the one that is on then. Null for one with no video or picture of its own. */
function toldAt(now: FilmNow, x: ReturnType<typeof numbered>[number], at: number): string | null {
  const s = x.play, b = now.film.sections.find((y) => y.id === x.section)?.blocks[x.i];
  if (!s || !b || !(s.clip || s.montage || s.image) || s.drawing) return null;
  const m = s.montage, k = !m || m.together ? 0 : Math.max(0, (montageCuts(s.dur, m.cuts.length, m.edges)).filter((t) => t <= at - s.startS).length - 1), find = now.finds.filter((f) => f.ref.section === x.section && f.ref.i === x.i).at(-1), what = k ? find?.then?.[k - 1]?.what : b.picture.what;
  return what ? what.replace(/\s+/g, " ").trim().slice(0, 110) : null;
}

/** A dozen frames of the copy from this shot on, and everything that is wrong with how all of it sounds. */
export function checkSeen(now: FilmNow, c: FilmCheck, from: number): { tiles: Tile[]; first: number; last: number; of: number; /** What the script says each of them shows, for whoever can see the frames to hold them to. */ told: Array<{ n: number; what: string }>; heard: Array<HeardFinding & { n: number }> | null } {
  const all = numbered(now).filter((x) => !c.section || x.section === c.section), first = Math.max(1, Math.min(all.length, Math.round(from) || 1)), some = all.slice(first - 1, first - 1 + TILES_MOST), n = new Map(all.map((x) => [`${x.section}:${x.i}`, x.n]));
  const plays = c.section ? sectionShots(shotsNow(now), c.section) : shotsNow(now), lines = new Map(now.film.sections.flatMap((s) => s.blocks.map((b, i): [string, string] => [`${s.id}:${i}`, b.sound.under ?? b.sound.text ?? ""])));
  return {
    tiles: some.map((x) => { const at = x.play ? x.play.startS + seenAt(x.play, now.wide.sections && x.i === 0) : 0; return { key: x.play ? c.key : null, at, label: `Shot ${x.n}, ${fmt(at)}` }; }),
    first, last: some.at(-1)?.n ?? first, of: all.length,
    told: some.flatMap((x) => { const what = x.play ? toldAt(now, x, x.play.startS + seenAt(x.play, now.wide.sections && x.i === 0)) : null; return what ? [{ n: x.n, what }] : []; }),
    heard: c.heard ? [...heardFindings(plays, c.heard, placedIn(now), lines), ...editedFindings(plays, c.heard.cuts ?? [], lines), ...filmedFindings(plays, c.heard.filmed ?? [], lines), ...stoodFindings(plays, c.heard.stood ?? [], lines)].sort((x, y) => x.startS - y.startS).map((f) => ({ ...f, n: n.get(f.ref) ?? 0 })) : null,
  };
}
