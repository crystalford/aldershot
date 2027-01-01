/**
 * TRIMMING A LINE YOU'VE RECORDED (decision 225).
 *
 * The owner, 30 Dec 2026: "Trim inside a line: take words out of the middle,
 * close the gap", and "Shorten long pauses inside a line, with a setting for
 * air left." Until now a stumble in the middle of a good take meant saying all
 * of it again.
 *
 * WHAT COMES OF IT IS A TAKE (src/film-takes.ts), on top of the one it was
 * made from, so everything a recorded line does it still does: its shot is as
 * long as it, captions follow its words, pictures land on them, and the
 * export needs to know nothing about any of this.
 *
 * ALWAYS MADE FROM THE WHOLE RECORDING. The take remembers what it was made
 * from and what was taken out, so a word can be put back, and trimming twice
 * never cuts a cut. Nothing is deleted (invariant 6).
 *
 * WHERE IT IS CUT comes from where each word was placed in the sound, never
 * from a model (invariant 2).
 *
 * ONLY YOUR OWN WORDS. Somebody else's recording is played as they said it:
 * taking the middle out of a sentence can make a person say what they never
 * did.
 */
import { encoderFor } from "./encode.ts";
import type { Env } from "./env.ts";
import { liftKey } from "./film-lift.ts";
import type { BlockRef } from "./film-needs.ts";
import { ScriptError } from "./film-script.ts";
import { editShot, filmNow, getFilmPlan, type FilmNow } from "./film-store.ts";
import { seeSwap } from "./film-swap-store.ts";
import { addFilmTake, isFilmed, lineKey, takeSpan, type FilmTake } from "./film-takes.ts";
import { readKey, readerOf, readWay, saysOf, spokenAs } from "./film-voiced.ts";
import { withPart } from "./film-write.ts";
import { asksWritten } from "./film-finish.ts";
import { ulid } from "./id.ts";
import { createJob, latestJobFor } from "./jobs.ts";
import type { JobMessage } from "./queue.ts";
import { presignGet } from "./r2sign.ts";
import { scriptWords } from "./take.ts";

/** What a trimmed take was made from, whole, and what was done to it. */
export interface Trim { key: string; mime: string; dur: number | null; heard: { in: number; out: number } | null; verdict: FilmTake["verdict"]; words: NonNullable<FilmTake["words"]>; measured: number | null; /** The line as it was written. */ text: string; /** The words taken out, counted in `text` by its spaces. */ out: number[]; /** The longest a pause is left, in seconds; null where they are as they were. */ air: number | null }

/** One of a line's words as it is written, and where it is said. A dash on its own is said nowhere. */
export interface Said { t: string; s: number; e: number; /** It is only a mark, and goes or stays with the word before it. */ mark?: true }
/** The line's words with their times, or null when the two don't go together. */
export function saidOf(text: string, words: FilmTake["words"]): Said[] | null {
  const out: Said[] = [], all = words ?? [];
  let k = 0;
  for (const t of text.trim().split(/\s+/).filter(Boolean)) {
    const n = scriptWords(t).length, mine = all.slice(k, k + n);
    k += n;
    if (mine.length < n) return null;
    const before = out.at(-1)?.e ?? 0;
    if (!n) out.push({ t, s: before, e: before, mark: true });
    else { const s = Math.max(before, mine[0].s); out.push({ t, s, e: Math.max(s, mine[n - 1].e) }); }
  }
  return k === all.length && out.some((w) => !w.mark) ? out : null;
}

/** The choices for a long pause, in seconds: how much of it is left. */
export const AIRS = [["0.25", "Short"], ["0.45", "Natural"], ["0.7", "Roomy"]] as const;
/** What a pause has to be over what is left of it for shortening it to be worth a cut. */
export const WORTH_S = 0.12;

/**
 * The parts of a recording that stay, and how much shorter it is. Run in the
 * page as well as here, so what is heard before saving is what is made: it
 * uses nothing but what it is given.
 */
export function planTrim(said: Array<{ s: number; e: number; t: string; mark?: true }>, out: number[], air: number | null, span: { from: number; to: number }, worth: number): { parts: Array<[number, number]>; saves: number } {
  const gone = new Set(out), stay = said.map((w, k) => ({ ...w, k })).filter((w) => !w.mark && !gone.has(w.k)), real = said.map((w, k) => ({ ...w, k })).filter((w) => !w.mark);
  if (!stay.length) return { parts: [], saves: 0 };
  const first = stay[0], last = stay[stay.length - 1], round = (n: number): number => Math.round(n * 1000) / 1000;
  const before = real.filter((w) => w.k < first.k).pop(), after = real.find((w) => w.k > last.k);
  const from = before ? Math.max(before.e, first.s - 0.08) : span.from, to = after ? Math.min(after.s, last.e + 0.18) : span.to;
  const parts: Array<[number, number]> = [[from, to]];
  for (let n = 1; n < stay.length; n++) {
    const a = stay[n - 1], b = stay[n], cut = real.filter((w) => w.k > a.k && w.k < b.k), ends = /[.!?…]["”’')\]]*$/.test(a.t);
    let tail: number, head: number;
    if (cut.length) {
      /* The quiet either side of what goes: after a sentence the longer of the two is a breath, inside one the shorter is how he was talking. */
      const A = Math.max(0, cut[0].s - a.e), B = Math.max(0, b.s - cut[cut.length - 1].e), most = air === null ? 0.6 : air;
      const want = ends ? Math.max(0.25, Math.min(most, Math.max(A, B))) : Math.min(0.25, most, Math.max(0.05, Math.min(A, B)));
      tail = Math.min(A, want / 2); head = Math.min(B, want - tail); tail = Math.min(A, want - head);
    } else {
      const gap = b.s - a.e;
      if (air === null || gap <= air + worth) continue;
      /* More of it after the word than before the next, where a room's sound dies away. */
      tail = air * 0.55; head = air * 0.45;
    }
    const open = parts.pop() as [number, number];
    parts.push([open[0], a.e + tail], [b.s - head, open[1]]);
  }
  const kept = parts.map(([a, b]) => [round(a), round(b)] as [number, number]);
  return { parts: kept, saves: Math.max(0, round(span.to - span.from - kept.reduce((n, [a, b]) => n + b - a, 0))) };
}

/** The line with those words out of it: a sentence that lost its end keeps its full stop, and one that lost its start keeps its capital. */
export function textWithout(said: readonly Said[], out: readonly number[]): string {
  const gone = new Set(out), END = /[.!?…]["”’')\]]*$/;
  /* A dash goes with the words on either side of it. */
  const took = new Set(out);
  said.forEach((w, k) => { if (w.mark && (gone.has(k - 1) || took.has(said.findIndex((x, j) => j > k && !x.mark)))) gone.add(k); });
  const kept: string[] = [];
  let lost: string[] = [];
  const close = (): void => {
    const last = lost.at(-1), stop = last && END.exec(last)?.[0];
    if (stop && kept.length && !END.test(kept.at(-1)!)) kept[kept.length - 1] = kept.at(-1)!.replace(/[,;:–—-]+$/, "") + stop;
  };
  said.forEach((w, k) => {
    if (gone.has(k)) { lost.push(w.t); return; }
    let t = w.t;
    if (lost.length) {
      const opens = /^["“‘(\[]+/.exec(lost[0])?.[0];
      close();
      if (opens && !lost.some((x) => /["”)\]]$/.test(x)) && !/^["“‘(\[]/.test(t)) t = opens + t;
      if (!kept.length || END.test(kept.at(-1)!)) t = t.replace(/^(["“‘(\[]*)(\p{Ll})/u, (_, q: string, l: string) => q + l.toUpperCase());
    }
    lost = [];
    kept.push(t);
  });
  if (lost.length) { close(); if (kept.length && !END.test(kept.at(-1)!)) kept[kept.length - 1] = kept.at(-1)!.replace(/[,;:–—-]+$/, ""); }
  return kept.join(" ");
}

/** Where a moment of the whole recording is in the joined one. */
export function movedTo(t: number, parts: ReadonlyArray<readonly [number, number]>, cross = 0.01): number {
  let at = 0;
  for (const [k, [a, b]] of parts.entries()) {
    const start = at - (k ? cross : 0);
    if (t <= b || k === parts.length - 1) return Math.round((start + Math.max(0, Math.min(t, b) - a)) * 1000) / 1000;
    at = start + (b - a);
  }
  return 0;
}

// ── what there is to trim ───────────────────────────────────────────────

export type TrimNo = "none" | "filmed" | "theirs" | "waiting" | "other";
export const TRIM_NO: Record<TrimNo, string> = {
  none: "Record this line first.",
  filmed: "This line was filmed, and a cut in it would show. Only sound can be trimmed so far.",
  theirs: "These are somebody else’s words, so they’re played as they were said.",
  waiting: "This recording is still being lined up with its words. Try again in a minute.",
  other: "This recording doesn’t say what the line says, so its words can’t be picked out.",
};
export interface ToTrim { at: string; ref: BlockRef; /** The whole recording, and what is out of it now. */ base: Trim; said: Said[]; span: { from: number; to: number }; /** The line as it is now. */ text: string }
const whole = (t: FilmTake, text: string): Trim => t.trim ?? { key: t.r2Key, mime: t.mime ?? "audio/webm", dur: t.durMs, heard: t.heard ?? null, verdict: t.verdict, words: t.words ?? [], measured: t.measuredMs, text, out: [], air: null };

/** One of the narrator's lines, as something to trim, or why it can't be. */
export function toTrim(now: Pick<FilmNow, "film" | "takes">, at: string): ToTrim | TrimNo {
  const m = /^(.+):(\d+)$/.exec(at), ref = { section: m?.[1] ?? "", i: Number(m?.[2]) }, b = now.film.sections.find((s) => s.id === ref.section)?.blocks[ref.i];
  const t = b?.sound.mode === "vo" && b.sound.status === "rec" ? now.takes.filter((x) => lineKey(x.ref) === at).at(-1) : undefined;
  if (!b || !t) return "none";
  if (t.voice) return "theirs";
  if (isFilmed(t)) return "filmed";
  const base = whole(t, b.sound.text);
  if (!base.words.length || !base.verdict) return base.verdict ? "other" : "waiting";
  if (base.verdict !== "matches") return "other";
  const said = saidOf(base.text, base.words), span = takeSpan({ id: "", ref, r2Key: base.key, durMs: base.dur, at: 0, verdict: base.verdict, reason: null, measuredMs: base.measured, heard: base.heard, words: base.words });
  return said && span ? { at, ref, base, said, span, text: b.sound.text } : "other";
}

/** What shortening every long pause would save, by how much is left, and the lines it would touch. */
export function pausesIn(now: Pick<FilmNow, "film" | "takes">, air: number | null): { lines: string[]; saves: number } {
  const lines: string[] = [];
  let saves = 0;
  for (const s of now.film.sections) for (const [i] of s.blocks.entries()) {
    const l = toTrim(now, `${s.id}:${i}`);
    if (typeof l === "string" || l.base.air === air) continue;
    const was = planTrim(l.said, l.base.out, l.base.air, l.span, WORTH_S), is = planTrim(l.said, l.base.out, air, l.span, WORTH_S);
    if (JSON.stringify(was.parts) === JSON.stringify(is.parts)) continue;
    lines.push(l.at); saves += is.saves - was.saves;
  }
  return { lines, saves: Math.round(saves * 10) / 10 };
}

/** One line, as it was asked to be: always all that is out of it, never what is new. */
export interface TrimWant { at: string; out: number[]; air: number | null }
export function readWant(at: unknown, out: unknown, air: unknown): TrimWant | null {
  if (typeof at !== "string" || !/^[\w.-]+:\d+$/.test(at)) return null;
  const list = typeof out === "string" && out ? out.split(",").map(Number) : [], a = typeof air === "string" && air ? air : null;
  if (list.length > 2000 || list.some((n) => !Number.isInteger(n) || n < 0) || (a !== null && !AIRS.some(([v]) => v === a))) return null;
  return { at, out: [...new Set(list)].sort((x, y) => x - y), air: a === null ? null : Number(a) };
}

export const TRIM_WRONG = {
  all: "That takes out every word. To lose the whole line, take it out.",
  odd: "That line has changed since this page was opened, so nothing was done. Here it is as it is now.",
  going: "A line is being trimmed now. Wait for it, then do this one.",
} as const;
/** Why it can't be done, before any sound is touched: null when it can. A move that waits for a word that is going is said here, in the script's own words. */
export async function trimProblem(db: D1Database, projectId: string, title: string, now: FilmNow, w: TrimWant): Promise<string | null> {
  const l = toTrim(now, w.at);
  if (typeof l === "string") return TRIM_NO[l];
  if (w.out.some((k) => k >= l.said.length)) return TRIM_WRONG.odd;
  if (l.said.every((x, k) => x.mark || w.out.includes(k))) return TRIM_WRONG.all;
  const text = textWithout(l.said, w.out);
  if (text === l.text) return null;
  const part = withPart(now, l.ref, null);
  if (!part?.was.includes(l.text)) return TRIM_WRONG.odd;
  const next = withPart(now, l.ref, part.was.replace(l.text, () => text))!;
  try { await seeSwap(db, projectId, [...(now.wide ? asksWritten(now.wide) : []), next.script].join("\n\n"), title); return null; }
  catch (e) { if (e instanceof ScriptError) return e.message; throw e; }
}

const STUCK_MS = 15 * 60_000;
export async function trimGoing(db: D1Database, userId: string, projectId: string, at = Date.now()): Promise<{ id: string; state: string; going: boolean; error: string | null } | null> {
  const j = await latestJobFor(db, projectId, userId, ["trim"]);
  return j ? { id: j.id, state: j.state, going: (j.state === "queued" || j.state === "running") && at - j.created_at < STUCK_MS, error: j.state === "failed" ? j.error : null } : null;
}
/** Start it. One at a time: two of one line would each be made from the same recording, and the last to finish would win. */
export async function askTrims(db: D1Database, send: (m: JobMessage) => Promise<unknown>, userId: string, projectId: string, wants: TrimWant[], at = Date.now()): Promise<boolean> {
  if (!wants.length || (await trimGoing(db, userId, projectId, at))?.going) return false;
  const job = await createJob(db, { user_id: userId, type: "trim", ref_id: projectId });
  await send({ type: "film-trim", jobId: job.id, userId, projectId, wants });
  return true;
}

/** The machine, passed in so a test can stand in for it: the parts of a file, joined, and each part as it was used. */
export type TrimMachine = (key: string, parts: Array<[number, number]>) => Promise<{ bytes: Uint8Array; parts: Array<[number, number]> }>;
export function trimMachine(env: Env, userId: string): TrimMachine {
  return async (key, parts) => {
    const url = (await presignGet(env, key, 1800)) ?? (env.MEDIA_PUBLIC_BASE ? `${env.MEDIA_PUBLIC_BASE}/media/${key}` : null), encoder = encoderFor(env, `align-takes-${userId}`);
    if (!url || !encoder) throw new Error("no machine to trim the line with");
    const res = await encoder.fetch("http://container/trim", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ url, parts }), signal: AbortSignal.timeout(120_000) });
    if (!res.ok) throw new Error(`the line wasn't trimmed (${res.status}): ${(await res.text().catch(() => "")).slice(-300)}`);
    return { bytes: new Uint8Array(await res.arrayBuffer()), parts: JSON.parse(res.headers.get("x-parts") ?? "null") ?? parts };
  };
}

/** Trim them, one after another. Each is on its line as it is made. What couldn't be done is said and the rest go on. */
export async function runTrims(env: Pick<Env, "DB" | "MEDIA"> & Partial<Env>, userId: string, projectId: string, wants: readonly TrimWant[], machine: TrimMachine = trimMachine(env as Env, userId), say: (done: number, of: number) => Promise<unknown> = async () => undefined, clock = Date.now): Promise<{ done: number; wrong: string[] }> {
  const db = env.DB, own = await db.prepare("SELECT title FROM v2_projects WHERE id = ? AND user_id = ? AND deleted_at IS NULL").bind(projectId, userId).first<{ title: string }>(), wrong: string[] = [];
  let done = 0;
  if (!own) return { done, wrong };
  for (const [n, w] of wants.entries()) {
    const plan = (await getFilmPlan(db, projectId))!, now = await filmNow(db, projectId, plan), why = await trimProblem(db, projectId, own.title || "Untitled", now, w), l = toTrim(now, w.at);
    if (why || typeof l === "string") { wrong.push(why ?? ""); continue; }
    const same = l.base.air === w.air && l.base.out.join() === w.out.join();
    if (!same) {
      const text = textWithout(l.said, w.out), { parts } = planTrim(l.said, w.out, w.air, l.span, WORTH_S), b = l.base;
      /* Nothing out and no pause touched is the recording itself, back. */
      const back = !w.out.length && parts.length === 1, got = back ? null : await machine(b.key, parts), at = clock();
      const key = got ? `u/${userId}/films/${projectId}/${await nameFor(db, projectId, now, l, text, at)}` : b.key;
      if (got) await env.MEDIA.put(key, got.bytes, { httpMetadata: { contentType: "audio/wav" } });
      if (text !== l.text) await editShot(db, projectId, plan, l.ref, { line: text }, at);
      const gone = new Set(w.out), words = got ? wordsLeft(l, gone, got.parts) : b.words, dur = got ? Math.round(movedTo(Infinity, got.parts) * 1000) : b.dur;
      const id = await addFilmTake(db, { projectId, ref: l.ref, r2Key: key, durMs: dur, mime: got ? "audio/wav" : b.mime, heard: got ? { in: 0, out: dur! } : b.heard }, at + 1);
      await db.prepare("UPDATE film_takes SET verdict = 'matches', words = ?, measured_ms = ?, trim = ? WHERE id = ?").bind(JSON.stringify(words), got ? Math.round((words.at(-1)!.e - words[0].s) * 1000) : b.measured, got ? JSON.stringify({ ...b, out: w.out, air: w.air } satisfies Trim) : null, id).run();
    }
    done++;
    await say(n + 1, wants.length);
  }
  return { done, wrong };
}

/** The words that stay, where they are now. */
function wordsLeft(l: ToTrim, gone: ReadonlySet<number>, parts: ReadonlyArray<readonly [number, number]>): NonNullable<FilmTake["words"]> {
  let k = 0;
  return l.said.flatMap((w, i) => { const n = scriptWords(w.t).length, mine = l.base.words.slice(k, k + n); k += n; return gone.has(i) ? [] : mine.map((x) => ({ w: x.w, s: movedTo(x.s, parts), e: movedTo(x.e, parts) })); });
}

/** What its file is called. A line lifted out of one of their videos, or read by a voice, is known by its file's name (src/film-lift.ts, src/film-voiced.ts): trimmed, it is still that, and isn't asked for again. */
async function nameFor(db: D1Database, projectId: string, now: FilmNow, l: ToTrim, text: string, at: number): Promise<string> {
  const own = ulid(at).toLowerCase(), way = readWay({ r2Key: l.base.key }), voice = now.film.sections.find((s) => s.id === l.ref.section)?.blocks[l.ref.i]?.own?.over?.voice;
  if (way) {
    const reader = await readerOf(db, projectId), says = await saysOf(db, projectId);
    return `read-${way === readKey(reader, spokenAs(l.base.text, says)) ? readKey(reader, spokenAs(text, says)) : way}-${own}.wav`;
  }
  return voice ? `lift-${liftKey(text, voice)}.trim-${own}.wav` : `trim-${own}.wav`;
}
