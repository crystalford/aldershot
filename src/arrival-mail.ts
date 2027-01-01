/**
 * TOLD OUTSIDE THE PRODUCT: an email when footage that was just read fits
 * a film's empty shots.
 *
 * A film that takes months is one its maker isn't looking at most days.
 * Footage keeps arriving, each read checks every film against it
 * (src/film-fits.ts, checkFilms), and a film it fits says so on its row.
 * That row is only seen by someone who opens Aldershot. This is the same
 * line, sent.
 *
 * FOUR RULES, because it is somebody's inbox:
 *   - OFF until the person switches it on, in Settings;
 *   - only when a read found something NEW: a film whose line changed in
 *     this check. A film still saying yesterday's line sends nothing;
 *   - at most one a day (`MAIL_EVERY_MS`). A read inside that window
 *     sends nothing, and the next one that finds something new lists
 *     every film still waiting, so nothing is lost by the wait;
 *   - it says what the page says and links to it. No count of anything
 *     the page doesn't show, nothing about the footage's contents.
 *
 * The address is never logged. A send that fails is logged without it and
 * leaves the day unspent, so the next read tries again.
 */
import type { Env } from "./env.ts";

/** At most one of these a day; a little under, so a daily read at the same hour isn't refused by minutes. */
export const MAIL_EVERY_MS = 20 * 60 * 60 * 1000;
/** Films named in one email; more are counted in a last line. */
export const MAIL_FILMS = 8;

export const MAIL_SUBJECT = "New footage fits your video";
export const mailSubject = (films: number): string => (films === 1 ? MAIL_SUBJECT : `New footage fits ${films} of your videos`);

export interface Waiting { id: string; title: string; line: string }

/** The email's words: each film, what its row says, and where its To do is. */
export function arrivalMail(films: Waiting[], origin: string): { subject: string; text: string } {
  const base = origin.replace(/\/+$/, "");
  const shown = films.slice(0, MAIL_FILMS);
  const rest = films.length - shown.length;
  const text =
    shown.map((f) => `${f.title}\n${f.line}\n${base}/p/${f.id}/film?lens=todo`).join("\n\n") +
    (rest > 0 ? `\n\nAnd ${rest} more ${rest === 1 ? "video" : "videos"}, in your projects.` : "") +
    `\n\nYou asked for this in Settings, and can switch it off there:\n${base}/settings`;
  return { subject: mailSubject(films.length), text };
}

/** Whether this person asked to be emailed. Off unless they said so. */
export async function mailsArrivals(db: D1Database, userId: string): Promise<boolean> {
  const row = await db.prepare("SELECT on_ FROM arrival_mail WHERE user_id = ?").bind(userId).first<{ on_: number }>();
  return !!row && Number(row.on_) === 1;
}
export async function setMailArrivals(db: D1Database, userId: string, on: boolean, now = Date.now()): Promise<void> {
  await db
    .prepare("INSERT INTO arrival_mail (user_id, on_, changed_at) VALUES (?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET on_ = excluded.on_, changed_at = excluded.changed_at")
    .bind(userId, on ? 1 : 0, now)
    .run();
}

export type Told = "sent" | "nothing new" | "off" | "too soon" | "no mailer" | "failed";

/**
 * After a read: tell the person, if they asked, if something is new, and if
 * they haven't been told today. `fresh` is how many films' lines changed to
 * say footage fits in the check that just ran.
 */
export async function tellArrivals(env: Env, userId: string, fresh: number, now = Date.now()): Promise<Told> {
  if (fresh <= 0) return "nothing new";
  const row = await env.DB.prepare("SELECT on_, sent_at FROM arrival_mail WHERE user_id = ?").bind(userId).first<{ on_: number; sent_at: number | null }>();
  if (!row || Number(row.on_) !== 1) return "off";
  if (row.sent_at && now - Number(row.sent_at) < MAIL_EVERY_MS) return "too soon";
  if (!env.EMAIL || !env.MAIL_FROM || !env.APP_ORIGIN) return "no mailer";
  const who = await env.DB.prepare("SELECT email FROM v2_users WHERE id = ?").bind(userId).first<{ email: string }>();
  if (!who?.email) return "no mailer";
  const { results } = await env.DB
    .prepare(
      `SELECT p.id, p.title, p.next_action AS line FROM v2_projects p
        WHERE p.user_id = ? AND p.deleted_at IS NULL AND p.next_action IS NOT NULL
          AND EXISTS (SELECT 1 FROM film_plans f WHERE f.project_id = p.id)
        ORDER BY p.updated_at DESC LIMIT 40`,
    )
    .bind(userId)
    .all<Waiting>();
  const films = results ?? [];
  if (!films.length) return "nothing new";
  const mail = arrivalMail(films, env.APP_ORIGIN);
  try {
    await env.EMAIL.send({ to: who.email, from: env.MAIL_FROM, subject: mail.subject, text: mail.text });
  } catch (err) {
    /* Without the address: a log is read by more people than an inbox. */
    console.log(`[arrivals] the email for user ${userId} was not sent: ${err instanceof Error ? err.name : "error"}`);
    return "failed";
  }
  await env.DB.prepare("UPDATE arrival_mail SET sent_at = ? WHERE user_id = ?").bind(now, userId).run();
  return "sent";
}
