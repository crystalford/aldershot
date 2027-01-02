/**
 * AN EXPORT, FROM THE OUTSIDE (decision 280): whether the file there is is
 * still the video, how long one being made has left, and the word that it is
 * done. The owner, 2 Jan 2027: "the download button gave me an old version of
 * my video without making that clear… show how far along it is, about how long
 * is left, and tell me when it's done."
 */
import type { Env } from "./env.ts";
import { filmMusic } from "./film-music.ts";
import type { FilmNow } from "./film-store.ts";
import type { FilmRender } from "./film-render.ts";
import { shotsNow } from "./film-player.ts";

/** What the video is, as far as a file of it goes: everything it is made from, as a short word to compare. `v` is changed when the same video would be made or looked at another way. */
export async function videoIs(db: D1Database, projectId: string, now: FilmNow, v = 0): Promise<string> {
  const track = await filmMusic(db, projectId), said = JSON.stringify([v, shotsNow(now), now.wide, track?.key ?? null]);
  return [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(said)))].slice(0, 16).map((x) => x.toString(16).padStart(2, "0")).join("");
}

/** Whether the video is different from the one in a file. One made before this was kept goes by when it was made, and when the video was last worked on. */
export const movedOn = (file: { of: string | null; createdAt: number }, is: string, workedAt: number): boolean => (file.of ? file.of !== is : workedAt > file.createdAt);

/** An export that took this long, of a video this long: what the next one is guessed from. */
export interface Took { wallS: number; lengthS: number }
/** With none to go by: a minute of video is most of a minute's work, and there is some to do whatever its length. */
const GUESS = { perS: 0.85, baseS: 40 };
/** What a machine has done by the time it starts on the picture, and is no measure of the rest. */
const START_PCT = 10;

/**
 * About how many seconds an export has left. By what the last one took at
 * first, and by how fast this one is going once it has got somewhere.
 */
export function timeLeft(x: { elapsedS: number; pct: number; lengthS: number; before?: Took | null }): number {
  const b = x.before, whole = b && b.lengthS > 0 ? b.wallS * (x.lengthS / b.lengthS) : GUESS.baseS + x.lengthS * GUESS.perS;
  const f = Math.max(0, Math.min(1, (x.pct - START_PCT) / (100 - START_PCT))), going = f > 0.04 && x.elapsedS > 15 ? (x.elapsedS * (1 - f)) / f : null;
  const guess = Math.max(whole - x.elapsedS, whole * (1 - f) * 0.5);
  return Math.max(0, going === null ? guess : going * f + guess * (1 - f));
}
export const leftSays = (s: number): string => { const m = Math.round(s / 60); return s < 50 ? "Less than a minute left" : m <= 1 ? "About a minute left" : m < 60 ? `About ${m} minutes left` : `About ${Math.floor(m / 60)} h ${m % 60} min left`; };
/** Before it is asked for. */
export const takesSays = (s: number): string => { const m = Math.max(1, Math.round(s / 60)); return m === 1 ? "about a minute" : `about ${m} minutes`; };

/** Where an export is up to, as somebody would say it: what the encoder calls each part of its work is for us. */
export function stageSays(stage: string | null): string {
  const t = (stage ?? "").toLowerCase();
  const part = /^(\d+) of (\d+) parts/.exec(t);
  if (part) return Number(part[1]) >= Number(part[2]) ? "Putting the parts together" : `Making part ${Number(part[1]) + 1} of ${part[2]}`;
  if (!t || /wait|queue/.test(t)) return "Waiting for a machine";
  if (/clean|sound:/.test(t)) return "Cleaning up the sound";
  if (/music/.test(t)) return "Making the music";
  if (/starting again|stopped/.test(t)) return "The machine making it stopped, so it is starting again";
  if (/sav/.test(t)) return "Saving it";
  if (/caption/.test(t)) return "Putting the captions on";
  if (/draw/.test(t)) return "Drawing the shots";
  if (/look|sound|mix|loud|level/.test(t)) return "Finishing the picture and sound";
  return "Putting the shots together";
}

/** What a finished one took, or null where that wasn't kept. */
export const tookOf = (r: Pick<FilmRender, "startedAt" | "finishedAt" | "durationS"> | null): Took | null => (r?.startedAt && r.finishedAt && r.durationS && r.finishedAt > r.startedAt ? { wallS: (r.finishedAt - r.startedAt) / 1000, lengthS: r.durationS } : null);
/** One being made, as the page says it. */
export const exportSays = (r: Pick<FilmRender, "startedAt" | "createdAt" | "pct" | "stage">, before: Took | null, lengthS: number, now = Date.now()): { left: string; stage: string } => ({ left: leftSays(timeLeft({ elapsedS: Math.max(0, now - (r.startedAt ?? now)) / 1000, pct: r.pct, lengthS, before })), stage: stageSays(r.stage) });

// ── told when it is done ─────────────────────────────────────────────────

export const canTell = (env: Pick<Env, "EMAIL" | "MAIL_FROM" | "APP_ORIGIN">): boolean => Boolean(env.EMAIL && env.MAIL_FROM && env.APP_ORIGIN);
/** Asked for on the page while it is being made: one email, for this one. */
export async function askTell(db: D1Database, projectId: string): Promise<void> {
  await db.prepare("UPDATE renders SET tell = 1 WHERE id = (SELECT id FROM renders WHERE project_id = ? AND kind = 'film' ORDER BY created_at DESC, id DESC LIMIT 1) AND state IN ('queued', 'running')").bind(projectId).run();
}
export function exportMail(v: { id: string; title: string }, error: string | null, origin: string): { subject: string; text: string } {
  const to = `${origin.replace(/\/+$/, "")}/p/${v.id}/film/export`, name = v.title.trim() || "Your video";
  return error === null
    ? { subject: `${name} is ready`, text: `Your video has been exported. Watch it or download it here:\n${to}\n\nYou asked to be told when this one was done.` }
    : { subject: `${name} didn't export`, text: `The export stopped before it finished: ${error}\n\nYou can try it again here:\n${to}\n\nYou asked to be told when this one was done.` };
}
/** When one ends, either way. Sent once, and never the reason an export fails. */
export async function tellExport(env: Env, renderId: string, error: string | null): Promise<void> {
  try {
    if (!canTell(env)) return;
    const r = await env.DB.prepare("SELECT p.id, p.title, u.email FROM renders r JOIN v2_projects p ON p.id = r.project_id JOIN v2_users u ON u.id = r.user_id WHERE r.id = ? AND r.tell = 1").bind(renderId).first<{ id: string; title: string | null; email: string }>();
    if (!r?.email) return;
    const first = await env.DB.prepare("UPDATE renders SET tell = 2 WHERE id = ? AND tell = 1").bind(renderId).run();
    if (!first.meta.changes) return;
    const mail = exportMail({ id: r.id, title: r.title ?? "" }, error, env.APP_ORIGIN!);
    await env.EMAIL!.send({ to: r.email, from: env.MAIL_FROM!, subject: mail.subject, text: mail.text });
  } catch (err) {
    /* Without the address: a log is read by more people than an inbox. */
    console.log(`[export] the email about render ${renderId} was not sent: ${err instanceof Error ? err.name : "error"}`);
  }
}
