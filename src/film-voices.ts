/**
 * REAL VOICES IN A FILM — finding people who were there, and letting them
 * tell part of it (decision 65).
 *
 * The owner's sample was footage with words under it, and he said what was
 * wrong with it: "it's just the text leading all the information dump, which
 * is not really how films work". Told again by the people who lived it, from
 * tapes made in 1940, it was a documentary. That one was cut by hand.
 *
 * FOUR STEPS, each a press.
 *
 *   SEARCH. The Library of Congress is asked in a job, because it takes ten
 *   seconds on a good day. What it answers is kept with the film.
 *
 *   LISTEN. A recording whose record says it can be used is copied in and
 *   written down by the same model that reads footage. Once: asked for
 *   again, it is the one already here (invariant 5).
 *
 *   THE LINES. What was said is cut into stretches a film can use, at the
 *   ends of sentences and where the speaker stops. Counting, not a model:
 *   each is a span of words, and its times are the words' (invariant 2).
 *   The ones that share words with the shot's own line come first.
 *
 *   USE ONE. The line takes the place of the shot's: its words are the
 *   shot's words, its sound is the shot's sound, and the picture stays
 *   whatever it was. It is kept as a take (src/film-takes.ts) that says
 *   whose voice it is, so the shot is fitted to it and the film's music goes
 *   under it as it does under the person's own. Taken off, the old line is back.
 *
 * WHAT WENT WRONG IN THE ONE CUT BY HAND, and is a rule here. "It's just
 * clip after clip of different people talking about the storm but nothing
 * else": three recordings one after another are said (`voiceRuns`). And the
 * voices "ducked in and out" and were clipped: a line is set to one level
 * and held there, and keeps the quiet either side of it (container/voice.mjs).
 */
import type { Env } from "./env.ts";
import { encoderFor } from "./encode.ts";
import { ulid } from "./id.ts";
import { presignGet } from "./r2sign.ts";
import { meter } from "./usage.ts";
import { stepper } from "./job-steps.ts";
import { keepError } from "./site-errors.ts";
import { checkCap, type Plan } from "./plans.ts";
import { tellingWords } from "./gdelt-turn.ts";
import { OldMachine } from "./film-reels.ts";
import { transcribeObject, type WhisperSegment } from "./transcribe.ts";
import { LOC_LICENCE, locItem, locOpen, locSearch, type LocGet, type LocProblem, type Recording } from "./voices-loc.ts";
import type { BlockRef } from "./film-needs.ts";
import type { ComputedFilm } from "./film-plan.ts";

/** One word and when it is said, in seconds into the recording. */
export type VoiceWord = [w: string, s: number, e: number];

export interface Voice {
  id: string;
  projectId: string;
  itemId: string;
  title: string;
  who: string | null;
  made: string | null;
  place: string | null;
  about: string | null;
  url: string;
  licence: string;
  key: string | null;
  seconds: number | null;
  words: VoiceWord[] | null;
  why: string | null;
  askedAt: number;
}

/** What a take that is somebody's recording carries: whose it is, for the picture and the credits, and the words it stands for. */
export interface TakeVoice {
  voiceId: string;
  /** Which words of the recording. */
  from: number;
  to: number;
  who: string;
  /** Under the name: "Recorded in 1940". */
  sub: string;
  credit: string;
  url: string;
  licence: string;
  /** The words it put on the shot: the shot is told by it for as long as these are its words. */
  says: string;
}

// ── the lines ───────────────────────────────────────────────────────────

/** A stretch of what was said: words `from` to `to`, the last included. */
export interface VoiceLine { from: number; to: number; s: number; e: number; text: string }

/** A pause this long ends a stretch wherever the sentence is. */
export const PAUSE_S = 0.9;
/** Words a sentence starts on that are nobody's name. */
const STARTERS = new Set("About After All And As At Because Before But Even He Her His How If In It Its Just Maybe My No Now Of On Our Out She So Some Sometimes That The Their Then There These They This Those Though We Well What When Where Which While Who Why With Yes You Your".split(" "));
/** The longest a stretch runs before it is cut at its longest pause, and the shortest worth having. */
export const LINE_MOST_S = 16;
export const LINE_LEAST_S = 1.6;
export const LINE_LEAST_WORDS = 4;

const ends = (w: string): boolean => /[.!?…]["”’')\]]*$/.test(w) && !/^(Mr|Mrs|Ms|Dr|St|Jr|Sr|vs|No)\.$/.test(w);

export function voiceLines(words: readonly VoiceWord[]): VoiceLine[] {
  const spans: Array<[number, number]> = [];
  let at = 0;
  for (let i = 0; i < words.length; i++) {
    const next = words[i + 1];
    /* An ordinary word with a capital is a new sentence whose full stop wasn't written down: an old tape's transcript misses a good many ("a huge black cloud Just looked like smoke"). A name has one anywhere. */
    const starts = next && i - at + 1 >= LINE_LEAST_WORDS && STARTERS.has(next[0].replace(/[^\p{L}]/gu, ""));
    if (!next || ends(words[i]![0]) || starts || next[1] - words[i]![2] >= PAUSE_S) {
      spans.push([at, i]);
      at = i + 1;
    }
  }
  /* A scrap ("Yes.", "And then,") goes with what follows it, when that follows on. */
  const joined: Array<[number, number]> = [];
  for (const s of spans) {
    const had = joined[joined.length - 1];
    if (had && had[1] - had[0] + 1 < LINE_LEAST_WORDS && words[s[0]]![1] - words[had[1]]![2] < PAUSE_S && words[s[1]]![2] - words[had[0]]![1] <= LINE_MOST_S) had[1] = s[1];
    else joined.push([...s]);
  }
  /* A long one is cut at its longest pause, and again, until each part can be a shot. */
  const cut = ([a, b]: [number, number]): Array<[number, number]> => {
    if (words[b]![2] - words[a]![1] <= LINE_MOST_S || b - a + 1 < LINE_LEAST_WORDS * 2) return [[a, b]];
    let best = -1, gap = -1;
    for (let i = a + LINE_LEAST_WORDS - 1; i <= b - LINE_LEAST_WORDS; i++) {
      const g = words[i + 1]![1] - words[i]![2];
      if (g > gap) [best, gap] = [i, g];
    }
    return [...cut([a, best]), ...cut([best + 1, b])];
  };
  return joined.flatMap(cut).map(([a, b]) => ({ from: a, to: b, s: words[a]![1], e: words[b]![2], text: words.slice(a, b + 1).map((w) => w[0]).join(" ") })).filter((l) => l.to - l.from + 1 >= LINE_LEAST_WORDS && l.e - l.s >= LINE_LEAST_S);
}

const stem = (w: string): string => w.toLowerCase().replace(/(ies|es|s|ing|ed)$/, "");
/** The stretches that share the most words with a shot's line and its picture, best first. None when none share any. */
export function closestLines(lines: readonly VoiceLine[], shot: string, most = 5): VoiceLine[] {
  const want = new Set(tellingWords(shot).map(stem));
  return lines
    .map((l, k) => ({ l, k, n: new Set(tellingWords(l.text).map(stem).filter((w) => want.has(w))).size }))
    .filter((x) => x.n > 0)
    .sort((a, b) => b.n - a.n || a.k - b.k)
    .slice(0, most)
    .map((x) => x.l);
}

/** Where the sound is cut: the line, with the quiet either side of it that belongs to nobody else's words. */
export const LEAD_MOST_S = 0.35;
export const TAIL_MOST_S = 0.7;
export function cutOf(words: readonly VoiceWord[], line: Pick<VoiceLine, "from" | "to">, seconds: number): { from: number; to: number } {
  const a = words[line.from]!, b = words[line.to]!, before = words[line.from - 1], after = words[line.to + 1];
  /* Speech times run a little tight, so when the next word follows straight on, the cut still leaves a breath of it to fade over. */
  const lead = Math.max(0.05, Math.min(LEAD_MOST_S, (a[1] - (before ? before[2] : 0)) * 0.6));
  const tail = Math.max(0.12, Math.min(TAIL_MOST_S, ((after ? after[1] : seconds) - b[2]) * 0.75));
  const r = (n: number) => Math.round(n * 1000) / 1000;
  return { from: r(Math.max(0, a[1] - lead)), to: r(Math.min(seconds, b[2] + tail)) };
}

// ── three in a row ──────────────────────────────────────────────────────

export const RUN_MOST = 2;
/**
 * WHERE RECORDINGS PLAY ONE AFTER ANOTHER: every run longer than `RUN_MOST`,
 * in the film's order. Anything else heard between them breaks a run: a line
 * of the person's, music carrying a shot, a clip in its own words. Silence
 * does too. `voiced` is the shots that are a recording, as "section:i".
 */
export function voiceRuns(film: ComputedFilm, voiced: ReadonlySet<string>): Array<Array<{ ref: BlockRef; startS: number; sceneN: number; text: string }>> {
  const out: Array<Array<{ ref: BlockRef; startS: number; sceneN: number; text: string }>> = [];
  let run: (typeof out)[number] = [];
  const close = () => {
    if (run.length > RUN_MOST) out.push(run);
    run = [];
  };
  for (const s of film.sections)
    s.blocks.forEach((b, i) => {
      if (voiced.has(`${s.id}:${i}`)) run.push({ ref: { section: s.id, i }, startS: b.startS, sceneN: s.n, text: b.sound.text });
      else close();
    });
  close();
  return out;
}
/** Whether a recording on this shot would make a run of them. */
export function wouldRun(film: ComputedFilm, voiced: ReadonlySet<string>, ref: BlockRef): boolean {
  const at = `${ref.section}:${ref.i}`;
  return voiceRuns(film, new Set([...voiced, at])).some((r) => r.some((x) => x.ref.section === ref.section && x.ref.i === ref.i));
}

// ── kept ────────────────────────────────────────────────────────────────

type Row = { id: string; project_id: string; item_id: string; title: string; who: string | null; made: string | null; place: string | null; about: string | null; from_url: string; licence: string; r2_key: string | null; seconds: number | null; words: string | null; why: string | null; asked_at: number };
const COLS = "id, project_id, item_id, title, who, made, place, about, from_url, licence, r2_key, seconds, words, why, asked_at";
const voiceOf = (r: Row): Voice => ({ id: r.id, projectId: r.project_id, itemId: r.item_id, title: r.title, who: r.who, made: r.made, place: r.place, about: r.about, url: r.from_url, licence: r.licence, key: r.r2_key, seconds: r.seconds, words: r.words ? (JSON.parse(r.words) as VoiceWord[]) : null, why: r.why, askedAt: r.asked_at });

export async function filmVoices(db: D1Database, projectId: string): Promise<Voice[]> {
  const { results } = await db.prepare(`SELECT ${COLS} FROM film_voices WHERE project_id = ? ORDER BY created_at DESC, rowid DESC`).bind(projectId).all<Row>();
  return (results ?? []).map(voiceOf);
}
export async function filmVoice(db: D1Database, projectId: string, id: string): Promise<Voice | null> {
  const r = await db.prepare(`SELECT ${COLS} FROM film_voices WHERE project_id = ? AND id = ?`).bind(projectId, id).first<Row>();
  return r ? voiceOf(r) : null;
}

/** Longer than either job takes: past it, one that never answered is read as stopped. */
export const VOICE_STALE_MS = 16 * 60 * 1000;
export const SEARCH_STALE_MS = 6 * 60 * 1000;
export const VOICE_STOPPED = "Listening to it stopped before it finished.";
export const SEARCH_STOPPED = "The search stopped before it finished. Search again.";
export type VoiceNow = { state: "ready" | "none" | "working" | "failed"; why: string | null };
export function voiceNow(v: Pick<Voice, "words" | "why" | "askedAt">, now = Date.now()): VoiceNow {
  if (v.words) return { state: v.words.length ? "ready" : "none", why: null };
  if (v.why) return { state: "failed", why: v.why };
  return now - v.askedAt > VOICE_STALE_MS ? { state: "failed", why: VOICE_STOPPED } : { state: "working", why: null };
}

/** The name on the picture and in the credits, as the person says it. */
export async function nameVoice(db: D1Database, projectId: string, id: string, who: string): Promise<void> {
  await db.prepare("UPDATE film_voices SET who = ? WHERE id = ? AND project_id = ?").bind(who.replace(/\s+/g, " ").trim().slice(0, 80) || null, id, projectId).run();
}

export const voiceSub = (v: Pick<Voice, "made" | "place">): string => (v.made ? `Recorded in ${v.made}` : v.place ? `Recorded in ${v.place}` : "A recording from the Library of Congress");
export const voiceCredit = (v: Pick<Voice, "who" | "made">): string => `Credit: ${[v.who ?? "A recording", v.made ? `recorded ${v.made}` : "", "Library of Congress"].filter(Boolean).join(", ")}`;

// ── the search ──────────────────────────────────────────────────────────

export interface VoiceSearch { id: string; q: string; asked: string | null; found: Recording[] | null; why: string | null; askedAt: number }
export const VOICE_Q_MAX = 120;

export async function voiceSearch(db: D1Database, projectId: string, q: string): Promise<VoiceSearch | null> {
  const r = await db.prepare("SELECT id, q, asked, found, why, asked_at FROM film_voice_searches WHERE project_id = ? AND q = ? ORDER BY asked_at DESC, rowid DESC LIMIT 1").bind(projectId, q).first<{ id: string; q: string; asked: string | null; found: string | null; why: string | null; asked_at: number }>();
  return r ? { id: r.id, q: r.q, asked: r.asked, found: r.found ? (JSON.parse(r.found) as Recording[]) : null, why: r.why, askedAt: r.asked_at } : null;
}
export const searchNow = (s: VoiceSearch, now = Date.now()): VoiceNow =>
  s.found ? { state: s.found.length ? "ready" : "none", why: null } : s.why ? { state: "failed", why: s.why } : now - s.askedAt > SEARCH_STALE_MS ? { state: "failed", why: SEARCH_STOPPED } : { state: "working", why: null };

/** A search is written down before its job is sent. The same words asked again are the answer already here, unless that one failed. */
export async function askSearch(db: D1Database, projectId: string, q: string, now = Date.now()): Promise<{ id: string; send: boolean }> {
  const had = await voiceSearch(db, projectId, q);
  if (had && searchNow(had, now).state !== "failed") return { id: had.id, send: false };
  const id = ulid(now);
  await db.prepare("INSERT INTO film_voice_searches (id, project_id, q, asked_at) VALUES (?, ?, ?, ?)").bind(id, projectId, q, now).run();
  return { id, send: true };
}

export const VOICE_PROBLEMS = {
  search: "The Library of Congress didn’t answer. It is often slow. Search again in a minute.",
  often: "The Library of Congress says it is being asked too often. Search again in a few minutes.",
  copy: "The recording couldn’t be copied from the Library of Congress. Try again in a minute.",
  rights: "Its record at the Library of Congress no longer says it can be used, so it wasn’t copied.",
  file: "Its sound isn’t on the Library of Congress’s site, only its record.",
  big: "It is too long to copy in: over three hours.",
  heard: "It was copied in and couldn’t be written down. Try again.",
} as const;
const COPY_SAYS: Record<LocProblem, string> = { none: VOICE_PROBLEMS.copy, down: VOICE_PROBLEMS.copy, rights: VOICE_PROBLEMS.rights, file: VOICE_PROBLEMS.file, big: VOICE_PROBLEMS.big };

const GET: LocGet = (u, init) => fetch(u, init);

export async function runVoiceSearch(env: Pick<Env, "DB">, msg: { userId: string; projectId: string; id: string }, get: LocGet = GET): Promise<boolean> {
  const row = await env.DB.prepare("SELECT s.q, s.found FROM film_voice_searches s JOIN v2_projects p ON p.id = s.project_id WHERE s.id = ? AND s.project_id = ? AND p.user_id = ?").bind(msg.id, msg.projectId, msg.userId).first<{ q: string; found: string | null }>();
  if (!row) throw new Error("that video isn't here any more");
  if (row.found) return true;
  try {
    const got = await locSearch(get, row.q);
    await env.DB.prepare("UPDATE film_voice_searches SET found = ?, asked = ?, why = NULL WHERE id = ?").bind(JSON.stringify(got.list), got.asked, msg.id).run();
    return true;
  } catch (e) {
    const because = e instanceof Error ? e.message : String(e);
    console.log(`[film-voices] search ${msg.id}: ${because}`);
    await env.DB.prepare("UPDATE film_voice_searches SET why = ? WHERE id = ?").bind(/HTTP 429/.test(because) ? VOICE_PROBLEMS.often : VOICE_PROBLEMS.search, msg.id).run();
    return false;
  }
}

/** The recordings Scout came across while he was out for this film (src/scout-loc.ts), newest first, each once. */
export async function scoutVoices(db: D1Database, projectId: string, most = 12): Promise<Recording[]> {
  const { results } = await db
    .prepare("SELECT s.external_id AS id, s.url AS url, s.title AS title, s.channel AS who, s.published_at AS at, s.licence AS licence, MAX(s.rowid) AS n FROM scout_sources s JOIN scout_runs r ON r.id = s.run_id WHERE r.project_id = ? AND s.adapter = 'loc' GROUP BY s.external_id ORDER BY (s.licence IS NULL), n DESC LIMIT ?")
    .bind(projectId, most)
    .all<{ id: string; url: string; title: string | null; who: string | null; at: number | null; licence: string | null }>();
  return (results ?? []).map((r) => ({ id: r.id, title: r.title ?? r.id, who: r.who && r.who !== "Library of Congress" ? r.who : null, made: r.at ? String(new Date(Number(r.at)).getUTCFullYear()) : null, place: null, about: null, url: r.url, free: r.licence === LOC_LICENCE }));
}

// ── listening ───────────────────────────────────────────────────────────

/** Asked to be listened to: the same recording asked for twice in one film is the same one, and one that failed is tried again. */
export async function askVoice(db: D1Database, userId: string, projectId: string, rec: Pick<Recording, "id" | "title" | "url">, now = Date.now()): Promise<{ id: string; send: boolean }> {
  const had = await db.prepare(`SELECT ${COLS} FROM film_voices WHERE project_id = ? AND item_id = ? ORDER BY created_at DESC LIMIT 1`).bind(projectId, rec.id).first<Row>();
  if (had) {
    if (voiceNow(voiceOf(had), now).state !== "failed") return { id: had.id, send: false };
    await db.prepare("UPDATE film_voices SET why = NULL, asked_at = ? WHERE id = ?").bind(now, had.id).run();
    return { id: had.id, send: true };
  }
  const id = ulid(now);
  await db.prepare("INSERT INTO film_voices (id, user_id, project_id, item_id, title, from_url, licence, asked_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)").bind(id, userId, projectId, rec.id, rec.title, rec.url, LOC_LICENCE, now, now).run();
  return { id, send: true };
}

/** A minute of the Library's MP3s, at 128 kbit/s. */
const BYTES_A_MINUTE = 960_000;
/** The most words kept of one recording: three hours and more of talking. */
export const VOICE_WORDS_MOST = 40_000;
/** What was heard, as words with their times, in order. A word with no time of its own is given a share of its segment. */
export function heardWords(segments: readonly WhisperSegment[]): VoiceWord[] {
  const out: VoiceWord[] = [], r = (n: number) => Math.round(n * 100) / 100;
  for (const s of segments) {
    const said = s.text.trim().split(/\s+/).filter(Boolean);
    const words = s.words?.length ? s.words.map((w) => [w.word.trim(), w.start, w.end] as VoiceWord) : said.map((w, i): VoiceWord => [w, s.start + ((s.end - s.start) * i) / said.length, s.start + ((s.end - s.start) * (i + 1)) / said.length]);
    for (const [w, a, b] of words) if (w && Number.isFinite(a) && Number.isFinite(b) && b >= a && out.length < VOICE_WORDS_MOST) out.push([w, r(Math.max(a, out[out.length - 1]?.[1] ?? 0)), r(Math.max(a, b))]);
  }
  return out;
}

export type Hear = (env: Env, key: string, onProgress: (fraction: number) => void) => Promise<{ segments: WhisperSegment[]; duration: number }>;
const HEAR: Hear = (env, key, on) => transcribeObject(env, env.MEDIA, key, { onProgress: (f) => on(f) });

export async function runVoice(env: Pick<Env, "DB" | "MEDIA"> & Partial<Env>, msg: { userId: string; projectId: string; id: string; jobId: string }, get: LocGet = GET, hear: Hear = HEAR): Promise<boolean> {
  const db = env.DB, step = stepper(db, msg.jobId);
  const row = await db.prepare(`SELECT ${COLS.split(", ").map((c) => `v.${c}`).join(", ")} FROM film_voices v JOIN v2_projects p ON p.id = v.project_id WHERE v.id = ? AND v.project_id = ? AND p.user_id = ? AND p.deleted_at IS NULL`).bind(msg.id, msg.projectId, msg.userId).first<Row>();
  if (!row) throw new Error("that video isn't here any more");
  if (row.words) return true;
  const fail = async (why: string, because: string): Promise<boolean> => {
    console.log(`[film-voices] ${msg.id}: ${because}`);
    await keepError(db, { where: "job film-voice", message: because.replace(/https?:\/\/\S+/g, "<address>"), userId: msg.userId });
    await db.prepare("UPDATE film_voices SET why = ? WHERE id = ? AND words IS NULL").bind(why, msg.id).run();
    return false;
  };
  let key = row.r2_key;
  if (!key) {
    await step("copying the recording in", 0, 10);
    /* Its record is read again here, by its id: the yes that counts is the one on the day it is copied. */
    const item = await locItem(get, row.item_id);
    if ("problem" in item) return fail(COPY_SAYS[item.problem], `the record said ${item.problem}`);
    const got = await locOpen(get, item.sounds);
    if ("problem" in got) return fail(COPY_SAYS[got.problem], `the file said ${got.problem}`);
    key = `u/${msg.userId}/films/${msg.projectId}/voices/${msg.id}.mp3`;
    try {
      const exact = new FixedLengthStream(got.size), piped = got.body.pipeTo(exact.writable);
      await Promise.all([env.MEDIA.put(key, exact.readable, { httpMetadata: { contentType: "audio/mpeg" } }), piped]);
    } catch (e) {
      return fail(VOICE_PROBLEMS.copy, `the copy stopped, ${e instanceof Error ? e.message : String(e)}`);
    }
    const r = item.rec;
    await db.prepare("UPDATE film_voices SET r2_key = ?, bytes = ?, title = ?, who = COALESCE(who, ?), made = ?, place = ?, about = ? WHERE id = ?").bind(key, got.size, r.title, r.who, r.made, r.place, r.about, msg.id).run();
  }
  /* Listening is reading, and counts as it (decision 52): asked against the plan before it is done, from the file's size at the rate the Library keeps them. */
  const size = (await db.prepare("SELECT bytes FROM film_voices WHERE id = ?").bind(msg.id).first<{ bytes: number }>())?.bytes ?? 0;
  const plan = ((await db.prepare("SELECT plan FROM v2_users WHERE id = ?").bind(msg.userId).first<{ plan: string }>())?.plan ?? "free") as Plan;
  const cap = await checkCap(db, msg.userId, plan, size / BYTES_A_MINUTE);
  if (!cap.ok) return fail((cap.message ?? "").replace(/^That video/, "That recording"), "past the plan's reading for the month");
  await step("writing down what is said", 3, 10);
  try {
    const heard = await hear(env as Env, key, (f) => void step("writing down what is said", 3 + Math.round(f * 7), 10));
    await meter(db, { user_id: msg.userId, job_type: "transcribe", source_minutes: heard.duration / 60, outcome: "found" }).catch(() => undefined);
    await db.prepare("UPDATE film_voices SET words = ?, seconds = ?, why = NULL WHERE id = ?").bind(JSON.stringify(heardWords(heard.segments)), heard.duration, msg.id).run();
    return true;
  } catch (e) {
    return fail(VOICE_PROBLEMS.heard, e instanceof Error ? e.message : String(e));
  }
}

// ── one line, made ready ────────────────────────────────────────────────

export const CUT_WAIT_MS = 60_000;
/** `note` is what the machine had to do without to cut it, when it had to (container/voice.mjs, VOICE_PLAIN). */
export type CutVoice = (env: Env, name: string, key: string, at: { from: number; to: number }) => Promise<{ bytes: Uint8Array; note: string | null }>;
/** The render machine cuts the line, cleans it, sets it to one level and fades its ends (container/voice.mjs). */
export const cutVoice: CutVoice = async (env, name, key, at) => {
  const encoder = encoderFor(env, name);
  if (!encoder) throw new Error("no render machine");
  try {
    const url = (await presignGet(env, key, 900)) ?? (env.MEDIA_PUBLIC_BASE ? `${env.MEDIA_PUBLIC_BASE}/media/${key}` : null);
    if (!url) throw new Error("couldn't give the machine a way to read the file");
    const res = await encoder.fetch("http://container/voice", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ url, ...at }), signal: AbortSignal.timeout(CUT_WAIT_MS) });
    if (res.status === 404) throw new OldMachine("the render machine is still the version from before the last update");
    if (!res.ok) throw new Error(`the render machine answered ${res.status}: ${(await res.text()).slice(-420)}`);
    const note = res.headers.get("x-voice-note");
    return { bytes: new Uint8Array(await res.arrayBuffer()), note: note ? decodeURIComponent(note) : null };
  } finally {
    await encoder.release?.().catch(() => undefined);
  }
};
