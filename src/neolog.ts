/**
 * NEOLOG, AS A SOURCE OF FOOTAGE AND NOTHING ELSE.
 *
 * `17-STORAGE-AND-NEOLOG.md` maps the whole archive across, including its
 * `transcript_words` table — which is already a word table, so importing it
 * would be close to free and would skip transcription entirely.
 *
 * WE ARE DELIBERATELY NOT DOING THAT, and the reason is the owner's: the
 * transcripts there are not trusted. Neolog has a workflow whose job is
 * scanning for hallucinated transcript text, which is a good reason to doubt
 * them, and a cut built on a wrong word is wrong in a way the product cannot
 * see. Invariant 4 is that every claim keeps its receipt; a receipt pointing
 * at a word that was never said is worse than no receipt.
 *
 * So footage comes across and Aldershot reads it itself, exactly as if it had
 * been uploaded. The cost of that is real — the footage-hour meter applies —
 * which is why importing marks a source UNREAD rather than queueing a read.
 *
 * WHAT THIS TAKES, THEN, IS METADATA: how long each video is and when it was
 * shot. Both matter immediately rather than theoretically:
 *
 *  - Length is how you choose what to read, now that reading is a decision
 *    you make per video and pay for. A list of filenames is not a list you
 *    can choose from.
 *  - The date is what `time` ordering ("as it happened") and Story sort by,
 *    and it is the one field that cannot be recovered later: a re-encoded
 *    file has usually lost it, and nothing else knows.
 *
 * This file is the only Neolog-shaped thing in the codebase. Everything
 * around it is the generic bucket connector in src/bucket.ts, which works for
 * any S3-compatible store.
 */

/**
 * THE BINDING THE ARCHIVE IS BOUND AS, and the only name that may ever reach
 * `env[...]`.
 *
 * metadataFor looks the database up by subscripting the Worker's environment.
 * The route used to take that name from the request body — `foreignDb` on the
 * connection form's POST — so a browser could ask the server to read any
 * D1-shaped member of its own env. It leaked nothing in practice: the guard
 * requires a `.prepare`, and `SELECT … FROM vlogs` against the app's own
 * database throws and is caught. But a client-controlled subscript into the
 * environment is the kind of thing that is harmless until the day somebody
 * adds a table with the same name.
 *
 * So the server decides. The name is declared in wrangler.jsonc, resolved by
 * the deploy, and read from here; nothing a client sends is involved.
 */
export const ARCHIVE_BINDING = "NEOLOG";

/**
 * Whether this deployment has the archive bound at all.
 *
 * The deploy drops the binding when no database called `neolog` exists on the
 * account, so this is false on every deployment but the owner's — and the
 * import is written to work without it.
 */
export function archiveBound(env: unknown): boolean {
  const db = (env as Record<string, { prepare?: unknown }> | null)?.[ARCHIVE_BINDING];
  return Boolean(db && typeof db.prepare === "function");
}

/** One row of Neolog's `vlogs` table — only the columns we read. */
export interface VlogRow {
  id: string;
  r2_key: string | null;
  transcoded_r2_key: string | null;
  thumbnail_r2_key: string | null;
  duration_seconds: number | null;
  recorded_at: string | number | null;
  pipeline_status: string | null;
  is_podcast: number | null;
  deleted_at: string | number | null;
}

/**
 * THE COLUMNS THIS IS ALLOWED TO ASK FOR.
 *
 * Written out rather than `SELECT *` so that the absence of
 * `transcript_text` and `transcript_words` is a fact you can read here, and
 * so that adding either is a visible edit to this line rather than something
 * that arrives by itself when the other schema changes.
 */
export const VLOG_COLUMNS =
  "id, r2_key, transcoded_r2_key, thumbnail_r2_key, duration_seconds, recorded_at, pipeline_status, is_podcast, deleted_at";

export interface Importable {
  /** The object to read, in the connected bucket. */
  key: string;
  /** What it is called before anything has read it. */
  title: string;
  durationS: number | null;
  /** When it was SHOT, in epoch ms. Null when the archive does not know. */
  recordedAt: number | null;
  posterKey: string | null;
  /** Neolog's own id, so a second import recognises what it already has. */
  foreignId: string;
}

/**
 * A date, from whatever the column happens to hold.
 *
 * Neolog stores `recorded_at` alongside a `recorded_at_source`, which means
 * it has more than one provenance and therefore more than one likely format.
 * Epoch seconds, epoch milliseconds and an ISO string all appear in archives
 * of this shape, and guessing wrong by a factor of a thousand puts footage in
 * 1970 or in the year 56000 — both of which would order a Story silently
 * wrongly rather than visibly failing.
 *
 * So: a number small enough to be seconds is treated as seconds, anything
 * unparseable is null, and null is honest.
 */
export function recordedAtMs(raw: string | number | null): number | null {
  if (raw === null || raw === undefined || raw === "") return null;
  if (typeof raw === "number") {
    if (!Number.isFinite(raw) || raw <= 0) return null;
    /* ~2001 in ms. Below it, the only sane reading is seconds. */
    return raw < 1_000_000_000_000 ? Math.round(raw * 1000) : Math.round(raw);
  }
  const asNumber = Number(raw);
  if (raw.trim() !== "" && Number.isFinite(asNumber)) return recordedAtMs(asNumber);
  const parsed = Date.parse(raw);
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Which rows are worth offering, and what each becomes.
 *
 * A deleted row is not footage you have. An incomplete one has no finished
 * object behind it. Neither is an error — they are simply not things to
 * import, so they are absent rather than listed as broken.
 *
 * `transcoded_r2_key` is preferred over `r2_key` when it exists, because it
 * is the smaller file and reading is all we do with it. The original stays
 * where it is and is what a render would reach for.
 */
export function importableFrom(rows: VlogRow[]): Importable[] {
  const out: Importable[] = [];
  for (const r of rows) {
    if (r.deleted_at) continue;
    if (r.pipeline_status && r.pipeline_status !== "complete") continue;
    const key = r.transcoded_r2_key || r.r2_key;
    if (!key) continue;
    out.push({
      key,
      /*
       * The filename, and only until it has been read.
       *
       * Neolog's rows carry no title, and the owner's own note on this
       * product is that a cut should be named for what it is about rather
       * than for the file. The read names it; this is the placeholder that
       * gets you to the read.
       */
      title: key.split("/").pop()?.replace(/\.[^.]+$/, "") || key,
      durationS:
        typeof r.duration_seconds === "number" && r.duration_seconds > 0
          ? Math.round(r.duration_seconds)
          : null,
      recordedAt: recordedAtMs(r.recorded_at),
      posterKey: r.thumbnail_r2_key || null,
      foreignId: String(r.id),
    });
  }
  return out;
}

/* ── The words, when the archive already has them ───────────────────────── */

/**
 * One row of Neolog's `transcript_words` — only the columns we read.
 *
 * `17-STORAGE-AND-NEOLOG.md`: vlog_id, word, start_time, end_time,
 * word_index, speaker. This is a word table already, which is why bringing
 * it across costs nothing and a transcription costs the footage-hour meter.
 */
export interface NeologWord {
  word: string | null;
  start_time: number | null;
  end_time: number | null;
  word_index: number | null;
  speaker: string | null;
}

export const WORD_COLUMNS = "word, start_time, end_time, word_index, speaker";

/**
 * Where one utterance ends and the next begins.
 *
 * A word table is not a transcript: Aldershot stores SEGMENTS, which are
 * utterances with text and a word list, because every moment is a span of
 * them and the editor strikes words inside them. So the words have to be cut
 * into segments, and nothing in the archive says where.
 *
 * Three boundaries, in the order they are checked, and all of them things
 * the words themselves say rather than guesses:
 *
 *   - A sentence ends. The strongest signal there is.
 *   - The speaker changes. Two people in one utterance is not an utterance.
 *   - A gap. Below GAP_MS a pause is breathing; above it, the thought stopped.
 *
 * And a ceiling, because a transcript with no punctuation and one speaker
 * would otherwise be a single segment an hour long, which breaks striking,
 * captions and every moment built on top.
 */
/*
 * IN MILLISECONDS, AS INTEGERS, and that is not a style choice.
 *
 * These were seconds, and the first test written exactly at the boundary
 * failed: (0.6 + 0.8) - 0.6 is 0.7999999999999999, so a gap of precisely the
 * threshold is below the threshold. Word timings are floats out of a speech
 * model, so the boundary would have fired or not fired on rounding noise —
 * the same utterance split one way today and another tomorrow.
 *
 * Milliseconds as integers is also what the rest of the codebase does with
 * times: indexWords and wordStartMs both round to ms precisely so nothing
 * downstream has to think about this again.
 */
export const GAP_MS = 800;
export const MAX_SEGMENT_MS = 20_000;
const ms = (seconds: number): number => Math.round(seconds * 1000);
const ENDS_SENTENCE = /[.!?…]["'”’)\]]?\s*$/;

/**
 * Neolog's word rows, as the segments Aldershot stores.
 *
 * Returns what saveSegments takes, so the imported path and the transcribed
 * path write through exactly the same function — including `saidAloud`,
 * which drops anything zero-length or empty whichever read produced it.
 */
export function segmentsFromWords(
  rows: NeologWord[],
): Array<{ start: number; end: number; text: string; words: Array<{ word: string; start: number; end: number }> }> {
  /* The archive's own order, not the order the rows came back in: word_index
     is the only thing that says what was said when two words share a time. */
  const words = rows
    .filter((w) => (w.word ?? "").trim() && Number.isFinite(Number(w.start_time)) && Number.isFinite(Number(w.end_time)))
    .map((w) => ({
      word: String(w.word).trim(),
      start: Number(w.start_time),
      end: Number(w.end_time),
      idx: Number(w.word_index ?? 0),
      speaker: w.speaker ?? null,
    }))
    .filter((w) => w.end > w.start)
    .sort((a, b) => a.idx - b.idx || a.start - b.start);

  const out: Array<{ start: number; end: number; text: string; words: Array<{ word: string; start: number; end: number }> }> = [];
  let run: typeof words = [];

  const close = () => {
    if (!run.length) return;
    out.push({
      start: run[0].start,
      end: run[run.length - 1].end,
      text: run.map((w) => w.word).join(" "),
      words: run.map((w) => ({ word: w.word, start: w.start, end: w.end })),
    });
    run = [];
  };

  for (const w of words) {
    const prev = run[run.length - 1];
    /* Checked BEFORE pushing, so the boundary falls between the two words
       rather than after the first word of the next utterance. */
    if (prev) {
      const speakerChanged = (prev.speaker ?? null) !== (w.speaker ?? null);
      const gap = ms(w.start) - ms(prev.end) >= GAP_MS;
      const tooLong = ms(w.end) - ms(run[0].start) > MAX_SEGMENT_MS;
      if (ENDS_SENTENCE.test(prev.word) || speakerChanged || gap || tooLong) close();
    }
    run.push(w);
  }
  close();

  return out;
}
