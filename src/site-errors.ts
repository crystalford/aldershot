/**
 * WHAT WENT WRONG — the site's own error log (the upgrade list's eleventh
 * swing: "add error tracking").
 *
 * The audit's row said it: "there's no error tracking beyond the worker
 * log", and the worker log is read only by whoever is tailing it at the
 * moment. This keeps every error that reaches the site's code, grouped by
 * what it was, counted, with when it was first and last seen, and shows the
 * owner the last week of them in Settings:
 *
 *   - a request that threw (`app.onError`);
 *   - a job that failed, however it failed — thrown out to the queue, or
 *     closed out by its own handler (every failure goes through `failJob`),
 *     or given up on by the dead-letter queue;
 *   - a page that threw in someone's browser (`/api/page-error`).
 *
 * Grouped by a fingerprint of where it happened and its message with ids
 * and numbers taken out, so one bug a thousand times is one row with a
 * count. An address, a token or a query string is never kept: what is kept
 * is what went wrong, not who it went wrong for. Keeping one never throws —
 * a log that can break the thing it logs is worse than none.
 */

/** How much of a message and a stack is kept. */
export const MESSAGE_MAX = 500;
export const STACK_MAX = 2000;

/** Out of what is kept: email addresses, tokens and keys in a query string, and anything long enough to be a secret. */
export function scrub(s: string): string {
  return s
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "<email>")
    .replace(/([?&](?:token|key|code|state|sig|signature|secret|auth|X-Amz-[A-Za-z]+)=)[^&\s"']+/gi, "$1<hidden>")
    .replace(/\b(sk|pk|rk|whsec)_[A-Za-z0-9_]{8,}\b/g, "<key>")
    .replace(/\b[A-Za-z0-9_-]{40,}\b/g, "<long>");
}

/** The same error, whatever ids and numbers are in it this time. */
export function shapeOf(message: string): string {
  return message
    .replace(/\b[0-9A-HJKMNP-TV-Z]{26}\b/g, "<id>")
    .replace(/\b[0-9a-f]{8,}\b/gi, "<hex>")
    .replace(/reference = \S+/g, "reference = <ref>")
    .replace(/\d+(\.\d+)?/g, "#")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 300);
}

/** FNV-1a, as hex: a short, steady name for a shape. */
export function fingerprint(where: string, message: string): string {
  const s = `${where}\u0000${shapeOf(message)}`;
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}

export interface ErrorIn {
  /** Where: "GET /p/:id/film", "job film-render", "page /p/…/film". */
  where: string;
  message: string;
  stack?: string | null;
  /** The page or route path, without its query. */
  path?: string | null;
  userId?: string | null;
}

/** An address's path with every id in it named as one: one route is one place. */
export const routeOf = (path: string): string =>
  path
    .replace(/\?.*$/, "")
    .replace(/\/[0-9A-HJKMNP-TV-Z]{26}(?=\/|$)/g, "/:id")
    .replace(/\/u\/[^/]+\/.*$/, "/u/…")
    .slice(0, 200);

/** Keep one. Never throws, never waits on anything but the one write. */
export async function keepError(db: D1Database, e: ErrorIn, now = Date.now()): Promise<void> {
  try {
    const where = scrub(e.where).slice(0, 200);
    const message = scrub(e.message || "(no message)").slice(0, MESSAGE_MAX);
    const stack = e.stack ? scrub(e.stack).slice(0, STACK_MAX) : null;
    const path = e.path ? scrub(routeOf(e.path)) : null;
    await db
      .prepare(
        `INSERT INTO site_errors (fingerprint, where_, message, stack, path, user_id, count, first_at, last_at)
         VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)
         ON CONFLICT(fingerprint) DO UPDATE SET count = count + 1, last_at = excluded.last_at, message = excluded.message,
           stack = COALESCE(excluded.stack, site_errors.stack), path = COALESCE(excluded.path, site_errors.path), user_id = excluded.user_id`,
      )
      .bind(fingerprint(where, message), where, message, stack, path, e.userId ?? null, now, now)
      .run();
  } catch {
    /* The log is not the product. */
  }
}

export interface KeptError {
  fingerprint: string;
  where: string;
  message: string;
  stack: string | null;
  path: string | null;
  count: number;
  firstAt: number;
  lastAt: number;
}

/** What went wrong in the last `days`, newest first. */
export async function recentErrors(db: D1Database, days = 7, limit = 25, now = Date.now()): Promise<KeptError[]> {
  const { results } = await db
    .prepare("SELECT fingerprint, where_, message, stack, path, count, first_at, last_at FROM site_errors WHERE last_at >= ? ORDER BY last_at DESC LIMIT ?")
    .bind(now - days * 86_400_000, limit)
    .all<{ fingerprint: string; where_: string; message: string; stack: string | null; path: string | null; count: number; first_at: number; last_at: number }>();
  return (results ?? []).map((r) => ({ fingerprint: r.fingerprint, where: r.where_, message: r.message, stack: r.stack, path: r.path, count: r.count, firstAt: r.first_at, lastAt: r.last_at }));
}

/** A page's report, read from whatever was posted: only the words, and only so many of them. */
export function pageReport(body: unknown): { message: string; stack: string | null; path: string } | null {
  if (!body || typeof body !== "object") return null;
  const b = body as Record<string, unknown>;
  const message = typeof b.message === "string" ? b.message.trim() : "";
  const path = typeof b.path === "string" && b.path.startsWith("/") ? b.path : "";
  if (!message || !path) return null;
  if (BROWSER_NOISE.test(message)) return null;
  const at = typeof b.source === "string" && b.source ? ` (${routeOf(b.source.replace(/^https?:\/\/[^/]+/, ""))}${Number.isFinite(Number(b.line)) ? `:${Number(b.line)}` : ""})` : "";
  return { message: (message + at).slice(0, MESSAGE_MAX), stack: typeof b.stack === "string" && b.stack ? b.stack.slice(0, STACK_MAX) : null, path };
}

/**
 * What a browser says that isn't a mistake: a ResizeObserver that took two
 * frames to settle. The first gate run with the log on kept it 27 times
 * across five pages, and nothing was wrong on any of them.
 */
export const BROWSER_NOISE = /^ResizeObserver loop (completed with undelivered notifications|limit exceeded)/;

/** How many reports one page load sends at most: a page throwing in a loop is one bug. */
export const PAGE_REPORTS_MOST = 5;
