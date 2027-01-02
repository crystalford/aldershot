/**
 * RECORD AGAIN (decision 249). The owner, 1 Jan 2027, having recorded a whole
 * video and had Claude go through it: "when I go in Aldershot I don't see
 * those as tasks for me to do… Claude is telling me what to do but I can't see
 * what to do when I go to the project."
 *
 * A recording goes on the list for one of two reasons, and says which.
 *
 *   ALDERSHOT'S OWN CHECKS. Each take is lined up with its words
 *   (src/take.ts), and what came of that was kept and never shown: a take that
 *   doesn't say the line, or stops partway, counted as recorded like any
 *   other. And whether it is distorted: how many of its samples sit at the
 *   loudest a recording can hold. Of his forty-eight the two that were had
 *   seventy and forty-nine, and every other had none.
 *
 *   CLAUDE, in a connected chat, with a reason in its own words.
 *
 * IT IS ABOUT ONE RECORDING, known by its file. Record the line again and
 * nothing said of the old one is true of the new one: it is checked, and it is
 * on the list again only if something is wrong with it. And what he has heard
 * and kept is kept: nobody puts that recording back on.
 */
import { editShot, filmNow, getFilmPlan, type FilmNow } from "./film-store.ts";
import type { FilmTake } from "./film-takes.ts";
import type { PlayShot } from "./film-player.ts";
import { readWay } from "./film-voiced.ts";
import type { BlockRef } from "./film-needs.ts";
import { ulid } from "./id.ts";

/** How near the top a sample is to count as at it, and how many make a recording distorted. */
export const TOP = 0.985, LOUD_MOST = 20;
export const WHY_LETTERS = 300;
/** How many samples of a recording are at the top. Null for what isn't the plain WAV the recorder sends. */
export function loudIn(file: ArrayBuffer): number | null {
  const v = new DataView(file), tag = (o: number): string => (o + 4 <= v.byteLength ? String.fromCharCode(v.getUint8(o), v.getUint8(o + 1), v.getUint8(o + 2), v.getUint8(o + 3)) : "");
  if (tag(0) !== "RIFF" || tag(8) !== "WAVE") return null;
  for (let o = 12, plain = false; o + 8 <= v.byteLength; ) {
    const size = v.getUint32(o + 4, true);
    if (tag(o) === "fmt ") plain = v.getUint16(o + 8, true) === 1 && v.getUint16(o + 22, true) === 16;
    if (tag(o) === "data") {
      if (!plain) return null;
      const top = Math.floor(TOP * 32768), all = new Int16Array(file.slice(o + 8, o + 8 + Math.floor(Math.min(size, v.byteLength - o - 8) / 2) * 2));
      let n = 0;
      for (const x of all) if (x >= top || x <= -top) n++;
      return n;
    }
    o += 8 + size + (size % 2);
  }
  return null;
}

export type Finder = "aldershot" | "claude";
export const FINDER: Record<Finder, string> = { aldershot: "Aldershot", claude: "Claude" };
export interface Redo { ref: BlockRef; /** The line, and where it is. */ line: string; title: string; startS: number; key: string; why: Array<{ by: Finder; says: string }>; /** What plays it: the file, and where in it he is talking. */ src: string; from: number; to: number | null }
export interface RedoNow { items: Redo[]; /** Lines recorded again that nobody has checked yet. */ checking: number }
/** What has been said of a recording by somebody: by its file. */
export interface Said { id: string; key: string; by: "claude" | "person"; why: string; at: number }

/** His own readings that are in the video, by where they are: not somebody's old recording, nor a voice made by a machine. */
export function readings(now: Pick<FilmNow, "takes">): Map<string, FilmTake[]> {
  const out = new Map<string, FilmTake[]>();
  for (const t of now.takes) out.set(`${t.ref.section}:${t.ref.i}`, [...(out.get(`${t.ref.section}:${t.ref.i}`) ?? []), t]);
  for (const [k, all] of out) { const t = all.at(-1)!; if (t.voice || readWay(t) !== null) out.delete(k); }
  return out;
}

/** What Aldershot's checks found wrong with one, said to the person who read it. */
export function foundIn(t: Pick<FilmTake, "verdict" | "reason" | "r2Key">, loud: number | null | undefined): string[] {
  const part = /^only (\d+) of (\d+) words/.exec(t.reason ?? "");
  return [
    !t.verdict || t.verdict === "matches" ? "" : part ? `It stops partway: ${part[1]} of the line’s ${part[2]} words are in it.` : t.verdict === "drifted" ? "What you say in it doesn’t match the line." : /^nothing/.test(t.reason ?? "") ? "None of the line could be heard in it." : "Some of what you say in it doesn’t match the line.",
    (loud ?? 0) >= LOUD_MOST ? "It is distorted: your voice went over the loudest the microphone can record." : "",
  ].filter(Boolean);
}

/** How long a new recording is said to be being checked. */
const CHECK_MS = 20 * 60_000;
export function redoNow(now: Pick<FilmNow, "takes" | "film" | "louds">, shots: readonly PlayShot[], said: readonly Said[], at = Date.now()): RedoNow {
  const fine = new Set(said.filter((s) => s.by === "person").map((s) => s.key)), all = readings(now), items: Redo[] = [], play = new Map(shots.map((s) => [`${s.section}:${s.shot - 1}`, s]));
  const wrong = (t: FilmTake): Redo["why"] => (fine.has(t.r2Key) ? [] : [...foundIn(t, now.louds?.get(t.r2Key)).map((says) => ({ by: "aldershot" as const, says })), ...said.filter((s) => s.by === "claude" && s.key === t.r2Key).map((s) => ({ by: "claude" as const, says: s.why }))]);
  let checking = 0;
  for (const s of now.film.sections) s.blocks.forEach((b, i) => {
    const takes = all.get(`${s.id}:${i}`), t = takes?.at(-1), p = play.get(`${s.id}:${i}`);
    if (!t || b.sound.mode !== "vo") return;
    const why = wrong(t);
    if (why.length) items.push({ ref: { section: s.id, i }, line: b.sound.text, title: s.title, startS: b.startS, key: t.r2Key, why, src: p?.sound.take ?? `/media/${t.r2Key}`, from: p?.sound.from ?? 0, to: p?.sound.to ?? null });
    else if (t.verdict === null && at - t.at < CHECK_MS && takes!.slice(0, -1).some((x) => wrong(x).length)) checking++;
  });
  return { items, checking };
}

// ── kept ────────────────────────────────────────────────────────────

export async function saidOf(db: D1Database, projectId: string): Promise<Said[]> {
  const { results } = await db.prepare("SELECT id, r2_key, by_, why, created_at FROM film_redos WHERE off_at IS NULL AND r2_key IN (SELECT r2_key FROM film_takes WHERE project_id = ?) ORDER BY created_at, rowid").bind(projectId).all<{ id: string; r2_key: string; by_: string; why: string; created_at: number }>();
  return (results ?? []).map((r) => ({ id: r.id, key: r.r2_key, by: r.by_ === "person" ? "person" : "claude", why: r.why, at: r.created_at }));
}
const say = (db: D1Database, projectId: string, key: string, by: Said["by"], why: string, at: number) => db.prepare("INSERT INTO film_redos (id, project_id, r2_key, by_, why, created_at) VALUES (?, ?, ?, ?, ?, ?)").bind(ulid(at), projectId, key, by, why, at).run();
/** Put on by a chat: said again, it is the newest reason that stands. */
export async function askAgain(db: D1Database, projectId: string, key: string, why: string, at = Date.now()): Promise<void> {
  await takeOff(db, projectId, key, at);
  await say(db, projectId, key, "claude", why, at);
}
/** What a chat put on, taken off. How many reasons there were. */
export async function takeOff(db: D1Database, projectId: string, key: string, at = Date.now()): Promise<number> {
  const r = await db.prepare("UPDATE film_redos SET off_at = ? WHERE project_id = ? AND r2_key = ? AND by_ = 'claude' AND off_at IS NULL").bind(at, projectId, key).run();
  return r.meta?.changes ?? 0;
}
/** He has heard it and it stays, whatever anybody finds in it. */
export const keepIt = (db: D1Database, projectId: string, key: string, at = Date.now()) => say(db, projectId, key, "person", "", at);
/** And changed his mind about that. */
export const keepNot = (db: D1Database, projectId: string, key: string, at = Date.now()) => db.prepare("UPDATE film_redos SET off_at = ? WHERE project_id = ? AND r2_key = ? AND by_ = 'person' AND off_at IS NULL").bind(at, projectId, key).run();

/**
 * HE CHANGED THE WORDS AS HE READ THEM, and the script is what is wrong. The
 * line becomes what he said, and the recording stays on it: a line written
 * again lets go of every take from before, since they say something else, and
 * this one is what it now says. It is lined up again against the new words.
 * What a chat said of it was about the old ones. Answers the take to check, or
 * null where the line or its recording has changed since.
 */
export async function changeWords(db: D1Database, projectId: string, ref: BlockRef, key: string, words: string, at = Date.now()): Promise<string | null> {
  const plan = await getFilmPlan(db, projectId), now = plan ? await filmNow(db, projectId, plan) : null, t = now ? readings(now).get(`${ref.section}:${ref.i}`)?.at(-1) : undefined, line = words.replace(/\s+/g, " ").trim();
  if (!plan || !t || t.r2Key !== key || !line) return null;
  const n = await editShot(db, projectId, plan, ref, { line }, at);
  if (!n) return null;
  const id = ulid(at + n + 1);
  await db.prepare(`INSERT INTO film_takes (id, project_id, section, block, r2_key, dur_ms, created_at, verdict, reason, words, measured_ms, mime, layout, voice, in_ms, out_ms, trim)
    SELECT ?1, project_id, section, block, r2_key, dur_ms, ?2, NULL, NULL, NULL, NULL, mime, layout, NULL, in_ms, out_ms, trim FROM film_takes WHERE id = ?3 AND project_id = ?4`).bind(id, at + n + 1, t.id, projectId).run();
  await takeOff(db, projectId, key, at);
  return id;
}
