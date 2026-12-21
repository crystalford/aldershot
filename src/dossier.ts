/**
 * THE DOSSIER, FIRST SLICE: what Scout found for a cut, as a record.
 *
 * labs/DOSSIER.md's verdicts, and only their simplest versions:
 *
 *   - Living timelines, "v1 as a derived view. Moments sorted by source date.
 *     No event extraction — 'last March' relative dating and event merging is
 *     where entity-resolution hell starts."
 *   - Coverage, "beats × date buckets … a cell is a count; 'dark' means zero
 *     after N searches. Gaps become the next Scout run", drawn as "dark —
 *     searched 4×, nothing vs not yet searched".
 *   - The discourse map, "v2 lite: 'Who else quoted this'". Here, the copies
 *     this run traced to an original (src/scout-trace.ts) — never another
 *     person's, which the shared index keeps no record of.
 *
 * Every number is a count over rows already held. No model.
 */

export interface DossierRow {
  ledgerId: string;
  beatId: string;
  text: string;
  sourceName: string;
  /** When the source was published, where it says. */
  publishedAt: number | null;
  tS: number;
  url: string | null;
  /** Which of Scout's sources: an article's place is not a time (src/find-card.ts). */
  host?: string;
}

export interface WhenGroup {
  /** "March 2024", or that the source carried no date. */
  label: string;
  items: DossierRow[];
}

export const UNDATED = "No date on the source";

const month = (ms: number) =>
  new Date(ms).toLocaleString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });

/** Verified finds by the date their source was published, oldest first; undated last. */
export function whenSaid(rows: DossierRow[]): WhenGroup[] {
  const dated = rows.filter((r) => r.publishedAt != null).sort((a, b) => a.publishedAt! - b.publishedAt! || a.tS - b.tS);
  const groups: WhenGroup[] = [];
  for (const r of dated) {
    const label = month(r.publishedAt!);
    const last = groups[groups.length - 1];
    if (last?.label === label) last.items.push(r);
    else groups.push({ label, items: [r] });
  }
  const undated = rows.filter((r) => r.publishedAt == null);
  if (undated.length) groups.push({ label: UNDATED, items: undated });
  return groups;
}

export interface CoverBeat {
  id: string;
  name: string;
  /** One count per year in `years`, then one for finds with no date. */
  cells: number[];
  /** Zero finds: searched this many times, or not at all. */
  tried: number;
}

export interface Coverage {
  years: string[];
  undated: boolean;
  beats: CoverBeat[];
}

/** At most this many years across, the latest ones; earlier finds count in the first column. */
export const COVER_YEARS = 8;

/** Beats × the years their finds were published in. */
export function coverage(beats: Array<{ id: string; name: string; tried: number }>, rows: DossierRow[]): Coverage {
  const yearOf = (r: DossierRow) => (r.publishedAt == null ? null : new Date(r.publishedAt).getUTCFullYear());
  const found = [...new Set(rows.map(yearOf).filter((y): y is number => y != null))].sort((a, b) => a - b);
  let years: number[] = [];
  if (found.length) {
    const last = found[found.length - 1];
    const first = Math.max(found[0], last - COVER_YEARS + 1);
    for (let y = first; y <= last; y++) years.push(y);
  }
  const undated = rows.some((r) => r.publishedAt == null);
  const col = (r: DossierRow) => {
    const y = yearOf(r);
    if (y == null) return years.length;
    return Math.max(0, y - (years[0] ?? y));
  };
  return {
    years: years.map((y, i) => (i === 0 && found[0] < y ? `${y} and before` : String(y))),
    undated,
    beats: beats.map((b) => {
      const cells = new Array<number>(years.length + (undated ? 1 : 0)).fill(0);
      for (const r of rows) if (r.beatId === b.id) cells[col(r)] += 1;
      return { id: b.id, name: b.name, cells, tried: b.tried };
    }),
  };
}

/** What a beat with nothing in it says: looked and found nothing, or not looked yet. */
export const emptyBeatSays = (tried: number): string =>
  tried > 0 ? `Searched ${tried} time${tried === 1 ? "" : "s"}, nothing found` : "Not searched yet";

/**
 * Who else quoted this: for each original, the copies of it this run traced
 * back to it, by name, each once.
 */
export function quotedBy(rows: Array<{ ledgerId: string; originalOf: string | null; sourceName: string }>): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const r of rows) {
    if (!r.originalOf) continue;
    const names = out.get(r.originalOf) ?? [];
    if (!names.includes(r.sourceName)) names.push(r.sourceName);
    out.set(r.originalOf, names);
  }
  return out;
}
