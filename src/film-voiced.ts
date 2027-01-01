/**
 * A FILM READ BY A VOICE THAT ISN'T YOURS (decision 199), and how it says the
 * names.
 *
 * WHY. Doc 22's booth is for reading a film yourself, and a film nobody has
 * read is words on a screen. The first film made the way a customer makes one
 * was read outside the app, a line at a time, by a voice that said "Coble" as
 * "cobble" seven times, and nothing in the app could have put it right. The
 * owner, 30 Dec 2026: "the voiceover's pronunciation needs improving", and a
 * voice on his own ElevenLabs account.
 *
 * HOW TO SAY IT comes first. The names in the script are found here, in code,
 * and offered before anything is read, each to be heard and written as it
 * sounds ("Coble: KOH-bull"). What is written is what the voice is sent; the
 * line, its captions and what it is checked against stay as they are.
 *
 * WHAT COMES BACK IS A TAKE (src/film-takes.ts), so everything a recorded line
 * does it does, and it is lined up with its words by the same machine. Its
 * file is named by what made it: the voice, and the words as they were sent.
 * So a line already read that way is never paid for twice, and one whose words
 * or names have changed since is known to be old. One you have read yourself is
 * left alone until you ask for the voice there, and your recording is kept
 * under it, to be put back (decision 201).
 */
import type { Env } from "./env.ts";
import type { ComputedFilm } from "./film-plan.ts";
import type { BlockRef } from "./film-needs.ts";
import { filmNow, getFilmPlan, type FilmNow } from "./film-store.ts";
import { addFilmTake, isFilmed, type FilmTake } from "./film-takes.ts";
import { ulid } from "./id.ts";
import { createJob, latestJobFor } from "./jobs.ts";
import type { JobMessage } from "./queue.ts";
import { serviceKey } from "./service-keys.ts";
import { underLimit } from "./spend.ts";
import { meter } from "./usage.ts";
import { AURA, auraCost, FIRST_READER, nameOf, speak, VoiceError, type Reader } from "./voice-makers.ts";

// ── how to say it ───────────────────────────────────────────────────────

export interface Say { word: string; how: string }
export const SAY_MOST = 200, SAY_LETTERS = 80;
const key = (w: string): string => w.toLowerCase().normalize("NFKC").replace(/[’]/g, "'").replace(/\s+/g, " ").trim();
export async function saysOf(db: D1Database, projectId: string): Promise<Say[]> {
  return ((await db.prepare("SELECT word, how FROM film_say WHERE project_id = ? ORDER BY word COLLATE NOCASE LIMIT ?").bind(projectId, SAY_MOST).all<Say>()).results ?? []);
}
/** How a word is said, or nothing for as it is written. */
export async function setSay(db: D1Database, projectId: string, word: string, how: string): Promise<void> {
  const w = word.replace(/\s+/g, " ").trim().slice(0, SAY_LETTERS), h = how.replace(/[<>[\]{}|]/g, " ").replace(/\s+/g, " ").trim().slice(0, SAY_LETTERS);
  if (!w) return;
  if (!h || key(h) === key(w)) await db.prepare("DELETE FROM film_say WHERE project_id = ? AND word_key = ?").bind(projectId, key(w)).run();
  else await db.prepare("INSERT INTO film_say (project_id, word_key, word, how) VALUES (?, ?, ?, ?) ON CONFLICT(project_id, word_key) DO UPDATE SET word = excluded.word, how = excluded.how").bind(projectId, key(w), w, h).run();
}
/** A line as the voice is sent it. Whole words only, the longest first, and "Coble's" is said as Coble is. */
export function spokenAs(text: string, says: readonly Say[]): string {
  let t = text.replace(/\s+/g, " ").trim();
  if (!says.length) return t;
  const by = new Map(says.map((s) => [key(s.word), s.how])), words = [...says].map((s) => s.word).sort((a, b) => b.length - a.length).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/['’]/g, "['’]").replace(/ /g, "\\s+"));
  t = t.replace(new RegExp(`(?<![\\p{L}\\p{N}])(${words.join("|")})(?![\\p{L}\\p{N}])`, "giu"), (m) => by.get(key(m)) ?? m);
  return t;
}

/** Words with a capital that anybody can say. */
const PLAIN = new Set("I I'm I've I'd I'll January February March April May June July August September October November December Monday Tuesday Wednesday Thursday Friday Saturday Sunday America American Americans Canada Canadian Europe European England English Britain British France French Germany German China Chinese Japan Japanese Russia Russian Africa African Asia India Indian Mexico London Paris Washington Texas California Florida New York City State States United Kingdom North South East West Congress Senate House President Prime Minister God Christmas Internet Earth Moon Sun Mr Mrs Ms Dr".toLowerCase().split(" "));
/** Words a sentence starts with that aren't part of the name after them. */
const STARTS = new Set("a an the in on at to of by for from with without after before when while where why how who what which if as and or but so then now once since until because though although all some most many few no not nobody everybody every each one two three both his her their our my your its he she it they we you this that these those there here only even just still yet also near inside outside over under between during like unlike about around against is was were are did do does has had have can could would will let's it's that's there's here's he's she's what's who's".split(" "));
/** The names in what is read, and how many lines each is in: anything with a capital where a sentence doesn't start, or letters English doesn't have. Names that come together are one. */
export function namesIn(lines: readonly string[]): Array<{ word: string; lines: number }> {
  const seen = new Map<string, { word: string; at: Set<number> }>();
  const put = (w: string, i: number): void => { const k = key(w), h = seen.get(k); if (h) h.at.add(i); else seen.set(k, { word: w, at: new Set([i]) }); };
  const firsts = new Map<string, Set<number>>();
  lines.forEach((line, i) => {
    let start = true, run: string[] = [];
    const end = (): void => { if (run.length) put(run.join(" "), i); run = []; };
    const words = line.replace(/\s+/g, " ").trim().split(" ");
    for (const [n, raw] of words.entries()) {
      const w = raw.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "").replace(/['’]s$/i, ""), plain = !w || PLAIN.has(key(w)), odd = /[^\u0000-\u007f’]/.test(w) && /\p{L}/u.test(w), cap = /^\p{Lu}/u.test(w) && w.length > 1;
      if (/^["“(]/.test(raw)) { end(); start = start || !raw.startsWith("("); }
      /* A sentence's first word is taken as a name when another follows it, or something is said to be theirs. */
      const first = start && cap && !plain && !STARTS.has(key(raw)) && !STARTS.has(key(w)), next = (words[n + 1] ?? "").replace(/['’]s$/i, "").replace(/[^\p{L}]+$/u, "");
      if (!plain && (odd || (cap && !start) || (first && (/['’]s[^\p{L}]*$/iu.test(raw) || (!/[^\p{L}'’.]$/u.test(raw) && /^\p{Lu}\p{Ll}/u.test(next) && !PLAIN.has(key(next))))))) run.push(w);
      else { end(); if (cap && start && !plain) { const k = key(w), f = firsts.get(k) ?? new Set<number>(); f.add(i); firsts.set(k, f); } }
      if (/[,;:)”"]$/.test(raw)) end();
      start = /[.!?…]["”’)]*$/.test(raw);
      if (start) end();
    }
    end();
  });
  /* A name that starts a sentence somewhere is counted there too, once it is known to be one. */
  for (const [k, at] of firsts) { const h = seen.get(k); if (h) for (const i of at) h.at.add(i); }
  return [...seen.values()].map((s) => ({ word: s.word, lines: s.at.size })).sort((a, b) => b.lines - a.lines || a.word.localeCompare(b.word));
}

// ── who reads it ────────────────────────────────────────────────────────

export async function readerOf(db: D1Database, projectId: string): Promise<Reader> {
  const r = await db.prepare("SELECT maker, voice, name FROM film_reader WHERE project_id = ?").bind(projectId).first<Reader>();
  return r ?? FIRST_READER;
}
export async function setReader(db: D1Database, projectId: string, r: Reader): Promise<boolean> {
  if (r.maker === "aldershot" ? !(AURA as readonly string[]).includes(r.voice) : !/^[\w-]{6,60}$/.test(r.voice)) return false;
  const name = r.maker === "aldershot" ? nameOf(r.voice) : r.name.replace(/\s+/g, " ").trim().slice(0, 80) || "Your voice";
  await db.prepare("INSERT INTO film_reader (project_id, maker, voice, name) VALUES (?, ?, ?, ?) ON CONFLICT(project_id) DO UPDATE SET maker = excluded.maker, voice = excluded.voice, name = excluded.name").bind(projectId, r.maker, r.voice, name).run();
  return true;
}

// ── what there is to read ───────────────────────────────────────────────

export type LineIs = "none" | "read" | "old" | "yours";
export interface ReadLine { ref: BlockRef; text: string; spoken: string; is: LineIs; key: string; src: string | null; /** Filmed as it was read: a voice there would take the picture of them off too, so it is only ever asked for by itself. */ filmed?: true; /** Their own recording is under the voice that is on it, to be put back. */ under?: true }
/** A line read a certain way: the voice, and the words as they were sent. */
export function readKey(r: Pick<Reader, "maker" | "voice">, spoken: string): string {
  const s = `${r.maker}|${r.voice}|${spoken}`;
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return ((b >>> 0).toString(36) + (a >>> 0).toString(36)).padStart(12, "0");
}
const MADE = /\/read-([a-z0-9]+)(?:-[a-z0-9]+)?\.(?:wav|mp3)$/;
/** Whether a take was read by a voice here, and which way. */
export const readWay = (t: Pick<FilmTake, "r2Key">): string | null => MADE.exec(t.r2Key)?.[1] ?? null;

/** Every line the narrator says, in order, and how it stands. */
export function linesToRead(film: ComputedFilm, takes: readonly FilmTake[], reader: Pick<Reader, "maker" | "voice">, says: readonly Say[]): ReadLine[] {
  return film.sections.flatMap((s) => s.blocks.flatMap((b, i) => {
    /* One said in one of their videos already has its voice (src/film-lift.ts). */
    if (b.sound.mode !== "vo" || !b.sound.text.trim() || b.own?.over?.voice) return [];
    const here = takes.filter((x) => x.ref.section === s.id && x.ref.i === i), t = here.at(-1);
    /* One said in an old recording is in somebody else's voice on purpose (src/film-voices.ts). */
    if (t?.voice) return [];
    const spoken = spokenAs(b.sound.text, says), k = readKey(reader, spoken), way = t ? readWay(t) : null;
    return [{ ref: { section: s.id, i }, text: b.sound.text, spoken, key: k, is: !t ? "none" as const : way === null ? "yours" as const : way === k ? "read" as const : "old" as const, src: t ? `/media/${t.r2Key}` : null, ...(t && isFilmed(t) ? { filmed: true as const } : {}), ...(way !== null && here.some((x) => !x.voice && readWay(x) === null) ? { under: true as const } : {}) }];
  }));
}
export const refOf = (l: Pick<ReadLine, "ref">): string => `${l.ref.section}:${l.ref.i}`;
export const leftToRead = (lines: readonly ReadLine[]): ReadLine[] => lines.filter((l) => l.is === "none" || l.is === "old");
/** And with the ones they recorded, for having the voice on every line. */
export const everyLine = (lines: readonly ReadLine[]): ReadLine[] => lines.filter((l) => l.is !== "read" && !l.filmed);
/** What reading some lines costs us, on our own account. */
export const costToRead = (lines: readonly ReadLine[], which = leftToRead): number => auraCost(which(lines).reduce((n, l) => n + l.spoken.length, 0));

// ── reading it ──────────────────────────────────────────────────────────

/** How long one job goes on reading for before the rest is given to another: a job is stopped at fifteen minutes. */
export const READ_FOR_MS = 8 * 60_000;
const STUCK_MS = 25 * 60_000;
export type ReadProblem = "going" | "nothing" | "key" | "limit";
/** Start it. Nothing starts while one is going, with nothing to read, or with no way to pay for it. */
export async function askRead(env: Env, send: (m: JobMessage) => Promise<unknown>, userId: string, projectId: string, now: Pick<FilmNow, "film" | "takes">, line?: string, every = false, at = Date.now()): Promise<{ says: string; problem: ReadProblem } | { jobId: string }> {
  const last = await latestJobFor(env.DB, projectId, userId, ["read"]);
  if (last && (last.state === "queued" || last.state === "running") && at - last.created_at < STUCK_MS) return { problem: "going", says: "It’s being read now." };
  const reader = await readerOf(env.DB, projectId);
  const lines = linesToRead(now.film, now.takes, reader, await saysOf(env.DB, projectId));
  if (line ? !lines.some((l) => refOf(l) === line) : !(every ? everyLine : leftToRead)(lines).length) return { problem: "nothing", says: "Every line is read already." };
  if (reader.maker === "elevenlabs") { if (!(await serviceKey(env, userId, "elevenlabs"))) return { problem: "key", says: "Add your ElevenLabs key in Settings first, under Connections." }; }
  else { const v = await underLimit(env.DB, userId); if (!v.allowed) return { problem: "limit", says: v.says }; }
  const job = await createJob(env.DB, { user_id: userId, type: "read", ref_id: projectId });
  await send({ type: "film-read", jobId: job.id, userId, projectId, ...(line ? { line } : every ? { every: true as const } : {}) });
  return { jobId: job.id };
}

type Speak = typeof speak;
/** Read what is left, one line after another. Each is on its line as it is made, so one that stops part-way goes on from there. */
export async function runRead(env: Env, userId: string, projectId: string, o: { jobId?: string; say?: Speak; line?: string; /** Their recordings as well. */ every?: boolean; step?: (done: number, of: number) => Promise<unknown>; clock?: () => number } = {}): Promise<{ takes: string[]; left: number }> {
  const db = env.DB, clock = o.clock ?? Date.now, own = await db.prepare("SELECT id FROM v2_projects WHERE id = ? AND user_id = ? AND deleted_at IS NULL").bind(projectId, userId).first(), plan = own ? await getFilmPlan(db, projectId) : null;
  if (!plan) return { takes: [], left: 0 };
  const now = await filmNow(db, projectId, plan), reader = await readerOf(db, projectId), all = linesToRead(now.film, now.takes, reader, await saysOf(db, projectId)), todo = o.line ? all.filter((l) => refOf(l) === o.line) : o.every ? everyLine(all) : leftToRead(all), began = clock(), eleven = reader.maker === "elevenlabs" ? await serviceKey(env, userId, "elevenlabs") : null, takes: string[] = [];
  for (const [n, l] of todo.entries()) {
    if (clock() - began > READ_FOR_MS) return { takes, left: todo.length - n };
    /* Asked to read a line over again, it is a new reading, and the one before is kept. */
    const at = all.indexOf(l), base = `u/${userId}/films/${projectId}/read-${l.key}${o.line && l.is === "read" ? `-${clock().toString(36)}` : ""}`;
    let file: { key: string; mime: string } | null = null;
    /* Read this way before, for a line since changed back or said twice: it is here already. */
    for (const [ext, mime] of [["wav", "audio/wav"], ["mp3", "audio/mpeg"]] as const) if (!file && (await env.MEDIA.head(`${base}.${ext}`))) file = { key: `${base}.${ext}`, mime };
    if (!file) {
      if (reader.maker !== "elevenlabs") { const v = await underLimit(db, userId); if (!v.allowed) throw new VoiceError(v.says, true); }
      const got = await (o.say ?? speak)(env, reader, l.spoken, { key: eleven, before: all[at - 1]?.spoken, after: all[at + 1]?.spoken });
      file = { key: `${base}.${got.ext}`, mime: got.mime };
      await env.MEDIA.put(file.key, got.bytes, { httpMetadata: { contentType: got.mime } });
      await meter(db, { user_id: userId, job_id: o.jobId, job_type: "tts", usd: got.usd });
    }
    takes.push(await addFilmTake(db, { projectId, ref: l.ref, r2Key: file.key, durMs: null, mime: file.mime }, clock()));
    await o.step?.(n + 1, todo.length);
  }
  return { takes, left: 0 };
}

/** Their own recording back on a line, or on every line that has one under the voice: a copy of its row on top, since nothing is taken away. Says how many. */
export async function putBackMine(db: D1Database, projectId: string, now: Pick<FilmNow, "film" | "takes">, line?: string, at = Date.now()): Promise<number> {
  const back = linesToRead(now.film, now.takes, FIRST_READER, []).filter((l) => l.under && (!line || refOf(l) === line)).map((l) => now.takes.filter((t) => t.ref.section === l.ref.section && t.ref.i === l.ref.i && !t.voice && readWay(t) === null).at(-1)!);
  for (let k = 0; k < back.length; k += 50) await db.batch(back.slice(k, k + 50).map((t) => db.prepare("INSERT INTO film_takes (id, project_id, section, block, r2_key, dur_ms, created_at, mime, layout, voice, verdict, reason, words, measured_ms, in_ms, out_ms, trim) SELECT ?, project_id, section, block, r2_key, dur_ms, ?, mime, layout, voice, verdict, reason, words, measured_ms, in_ms, out_ms, trim FROM film_takes WHERE id = ? AND project_id = ?").bind(ulid(at), at, t.id, projectId)));
  return back.length;
}

/** One word, or a few, heard in the voice that is chosen or another being tried, as it is written or as it would be said. Kept, so pressing it again costs nothing. */
export async function hearWord(env: Env, userId: string, projectId: string, text: string, as?: Reader, say: Speak = speak): Promise<string> {
  const reader = as ?? (await readerOf(env.DB, projectId)), t = text.replace(/\s+/g, " ").trim().slice(0, 200), base = `u/${userId}/films/${projectId}/say-${readKey(reader, t)}`;
  for (const ext of ["wav", "mp3"]) if (await env.MEDIA.head(`${base}.${ext}`)) return `${base}.${ext}`;
  if (reader.maker !== "elevenlabs") { const v = await underLimit(env.DB, userId); if (!v.allowed) throw new VoiceError(v.says, true); }
  const got = await say(env, reader, t, { key: reader.maker === "elevenlabs" ? await serviceKey(env, userId, "elevenlabs") : null });
  await env.MEDIA.put(`${base}.${got.ext}`, got.bytes, { httpMetadata: { contentType: got.mime } });
  await meter(env.DB, { user_id: userId, job_type: "tts", usd: got.usd });
  return `${base}.${got.ext}`;
}
