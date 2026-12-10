/**
 * WHAT A PERSON IS TOLD WHEN A MACHINE FAILS.
 *
 * A failure is written onto a row — a render, a job, a drawing — and the
 * row is what the person reads. Until 9 Dec 2026 several of those rows were
 * a sentence of ours with the machine's own words tacked on after a colon:
 * "Couldn't put it together: spawn /opt/venv/bin/python ENOENT". The first
 * real run (scripts/first-run.cjs) put one on the screen. It tells the
 * person nothing they can act on, it reads as broken, and it can carry a
 * path, a key or a line of someone's file.
 *
 * THE RULE. What is shown is a sentence someone wrote. An error's own
 * message is shown only when it reads as one — ours are thrown as sentences
 * all over this codebase ("The encoder restarted partway through. Try the
 * export again.") and those are worth keeping. Anything that reads as a
 * machine talking is replaced by the sentence the caller gives, and goes to
 * the log with where it came from, so it can still be found.
 *
 * Deterministic: a pattern, not a judgement (CLAUDE.md, "if it can be a
 * regex, a lint or a measurement, it is not a model call").
 */

/** The marks of a machine talking: codes, paths, stack frames, program names, brackets, status numbers. */
const MACHINE =
  /ENOENT|EACCES|EPIPE|ECONN|ETIMEDOUT|errno|spawn |exit(ed)?( with)?( code)? -?\d|\bcode -?\d|\bsignal\b|SIG[A-Z]{3,}|(^|[\s(:'"])\/[\w.@-]+\/[\w.@/-]+|[A-Za-z]:\\|\bat [\w.<>$]+ \(|[{}[\]<>|`]|0x[0-9a-f]{2,}|\b(ffmpeg|ffprobe|python\d?|node|wrangler|sqlite|d1|r2|resvg|onnx)\b|\b\w*(Error|Exception)\b|\bundefined\b|\bnull\b|\bNaN\b|\bHTTP\b|\b[45]\d\d\b|:\d+:\d+|std(err|out)|https?:\/\/|\b[0-9a-f]{16,}\b|[\n\r\t]/i;

/** Whether a message reads as a sentence someone wrote for a person: it starts like one, isn't long, and has none of a machine's marks. */
export function isSentence(text: string): boolean {
  const t = text.trim();
  return t.length >= 8 && t.length <= 200 && /^[A-Z“"‘']/.test(t) && !MACHINE.test(t);
}

/**
 * The words for the row. `err` is whatever was thrown or sent back; `ours`
 * is the sentence to show when `err` isn't one; `where` names the place in
 * the log. An error that is already a sentence is shown as it is.
 */
export function plainWhy(err: unknown, ours: string, where: string): string {
  const raw = err instanceof Error ? err.message : String(err ?? "");
  if (isSentence(raw)) return raw.trim();
  console.log(`[why] ${where}: ${raw.slice(0, 2000)}`);
  return ours;
}

/** What a render that broke says when the machine's own account of it isn't something to show. */
export const RENDER_FAILED = "Couldn't put it together. Try again; if it happens twice, it's ours to fix.";

/**
 * What three routes answer when the machine behind them fails, in place of
 * its own words: speech that wasn't heard, a voice that wasn't made, an
 * upload that wouldn't close. Each is answered straight to the page, which
 * shows it as it comes.
 */
export const HEARD_FAILED = "I didn’t catch that. Try saying it again.";
export const VOICE_FAILED = "Couldn’t make that voice. Try again; if it happens twice, it’s ours to fix.";
export const UPLOAD_FAILED = "Couldn’t finish the upload. Try it again; nothing you already sent is lost.";

/**
 * WHAT A FAILED JOB SAYS ON THE PAGE. A job's failure is stored as "ours:
 * the machine's" ("Couldn't read that video: spawn ... ENOENT"), and the
 * stored text has to stay that way: `requeueTransientReads` reads it to
 * tell a busy machine from a broken file. So the row keeps the machine's
 * words and the page doesn't show them. Where a stored failure is shown or
 * answered, it goes through this:
 *   - text that reads as a sentence throughout is shown as it is, "ours:
 *     theirs" included when theirs reads too;
 *   - "ours: a machine talking" shows ours, and what to do;
 *   - anything else shows `fallback`.
 */
export const JOB_AGAIN = "Try again; if it happens twice, it’s ours to fix.";
export function shownWhy(stored: string | null | undefined, fallback: string): string {
  const t = (stored ?? "").trim();
  if (!t) return fallback;
  if (isSentence(t)) return t;
  /* Not a sentence as a whole: ours, where what is before the colon reads as ours, and what to do. */
  const cut = t.indexOf(": ");
  if (cut > 0 && isSentence(`${t.slice(0, cut)}.`)) return `${t.slice(0, cut)}. ${JOB_AGAIN}`;
  return fallback;
}
