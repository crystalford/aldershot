/**
 * WHAT A STORY AND A SUPERCUT PUT ON SCREEN (the room's own cards,
 * src/ui/pages/room.ts: "Story — what happened, in order · the day on screen
 * at each change"; "Supercut — every time").
 *
 * A Story is a cut in the order it happened, and a Supercut is a cut of every
 * moment that matches; neither is a kind of project of its own (12-DEFERRED).
 * What they show is two rules, so each can be read in the rules pane and
 * switched off like any other:
 *
 *   - "Put the day on screen when it changes." The recording's day, at the
 *     first moment and wherever the next moment was recorded on another day,
 *     for `BAND_S` seconds in the lower left.
 *   - "Count them on screen." Each moment's place, "3 of 14", in the top
 *     right for as long as it plays.
 *
 * The engine walks past both: they decide nothing about which moments or in
 * what order. The preview draws them over the cut (client.ts, setCut) and the
 * encoder draws them into the file (container/render.mjs, "marks"), from the
 * same list, made here.
 */
import type { Rule } from "./rules.ts";
import type { EdlCut } from "./edl.ts";
import { loadRules } from "./rule-store.ts";

export type Show = "day" | "count";
export const SHOW_DAY_RULE = { kind: "show", tag: "day", on: true, text: "Put the day on screen when it changes." } as const;
export const SHOW_COUNT_RULE = { kind: "show", tag: "count", on: true, text: "Count them on screen." } as const;

/**
 * A Story and a Supercut, said as the room offers them (src/ui/pages/room.ts),
 * or each rule's own sentence. Read BESIDE the editing rules, never as one of
 * them: "a supercut of everything about rent, no waffle" is still a sentence
 * whose editing the patterns don't read and a model is asked about, and a
 * count found in it must not stop that being asked. "As it happened" is an
 * order only; the day is for what happened, a story, or the day asked for.
 * Nothing already on the board is made twice.
 */
export function showsSaid(sentence: string, already: Array<Pick<Rule, "kind" | "tag">> = []): Array<Omit<Rule, "id">> {
  const out: Array<Omit<Rule, "id">> = [];
  const has = (t: Show) => already.some((r) => r.kind === "show" && r.tag === t);
  if (/\bwhat happened\b|\b(a|the|my) story\b(?! of\b)|\bthe day on screen\b/i.test(sentence) && !has("day")) out.push({ ...SHOW_DAY_RULE });
  if (/\bsupercut\b|\bevery time\b|\ball the times\b|\bcount (them|the moments) on screen\b/i.test(sentence) && !has("count")) out.push({ ...SHOW_COUNT_RULE });
  return out;
}

/** How long the day stays on screen after a change. */
export const BAND_S = 2.5;

/** Which of the two a cut's rules switch on. */
export function showsOf(rules: Rule[]): { day: boolean; count: boolean } {
  const on = (t: Show) => rules.some((r) => r.on && r.kind === "show" && r.tag === t);
  return { day: on("day"), count: on("count") };
}

/** "Tuesday 3 December", in the zone the person is in; with the year when the cut runs across more than one. */
export function dayWords(ms: number, tz: string | null | undefined, withYear: boolean): string {
  const opts: Intl.DateTimeFormatOptions = { weekday: "long", day: "numeric", month: "long", ...(withYear ? { year: "numeric" } : {}) };
  try {
    return new Intl.DateTimeFormat("en-GB", { ...opts, timeZone: tz || "UTC" }).format(new Date(ms)).replace(/,/g, "");
  } catch {
    return new Intl.DateTimeFormat("en-GB", { ...opts, timeZone: "UTC" }).format(new Date(ms)).replace(/,/g, "");
  }
}

/** The calendar day a moment was recorded on, in the zone, as a key to compare. */
const dayKey = (ms: number, tz: string | null | undefined): string => {
  const o: Intl.DateTimeFormatOptions = { year: "numeric", month: "2-digit", day: "2-digit" };
  try {
    return new Intl.DateTimeFormat("en-CA", { ...o, timeZone: tz || "UTC" }).format(new Date(ms));
  } catch {
    return new Intl.DateTimeFormat("en-CA", { ...o, timeZone: "UTC" }).format(new Date(ms));
  }
};

export interface CutMark {
  /** The day, shown for `secs` from the start of this cut. */
  band?: { text: string; secs: number };
  /** This moment's place among the cut's moments. */
  count?: string;
}

/**
 * One entry per cut of the EDL. A moment is a run of cuts from one block
 * (words struck from its middle split a block, and it is still one moment);
 * a card or a recorded voice is not a moment, so it is neither counted nor
 * given a day. A cut whose video has no day known gets none, and the next
 * one that has a day says it.
 */
export function cutMarks(
  cuts: Array<Pick<EdlCut, "blockId" | "sourceKey" | "card" | "audioOnly" | "start_ms" | "end_ms">>,
  shows: { day: boolean; count: boolean },
  dayOf: (sourceKey: string) => number | null,
  tz?: string | null,
  /* On a cut whose rules say each moment is confirmed first (src/confirm.ts), whether this one is: a count only counts what was confirmed. */
  counts: (c: (typeof cuts)[number]) => boolean = () => true,
): CutMark[] {
  const out: CutMark[] = cuts.map(() => ({}));
  if (!shows.day && !shows.count) return out;
  const isMoment = (c: (typeof cuts)[number]) => !c.card && !c.audioOnly && Boolean(c.sourceKey);
  /* Where each moment starts: the first cut of each run of one block. */
  const starts: number[] = [];
  cuts.forEach((c, i) => {
    if (isMoment(c) && !(i > 0 && isMoment(cuts[i - 1]) && cuts[i - 1].blockId === c.blockId)) starts.push(i);
  });
  if (shows.count) {
    const counted = starts.filter((i) => counts(cuts[i]));
    let n = 0, on = false;
    cuts.forEach((c, i) => {
      if (!isMoment(c)) return;
      if (starts.includes(i)) {
        on = counts(c);
        if (on) n++;
      }
      if (on) out[i].count = `${n} of ${counted.length}`;
    });
  }
  if (shows.day) {
    const days = starts.map((i) => dayOf(cuts[i].sourceKey));
    const years = new Set(days.filter((d): d is number => d !== null).map((d) => dayKey(d, tz).slice(0, 4)));
    let last: string | null = null;
    starts.forEach((i, k) => {
      const d = days[k];
      if (d === null) return;
      const key = dayKey(d, tz);
      if (key === last) return;
      last = key;
      out[i].band = { text: dayWords(d, tz, years.size > 1), secs: Math.min(BAND_S, Math.max(0.5, (cuts[i].end_ms - cuts[i].start_ms) / 1000)) };
    });
  }
  return out;
}

/** The day each of a person's videos was recorded, by the key a cut is made from: when it was recorded if that is known, else when it was added. */
export async function daysOf(db: D1Database, userId: string, keys: string[]): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  const want = [...new Set(keys.filter(Boolean))];
  for (let i = 0; i < want.length; i += 50) {
    const part = want.slice(i, i + 50);
    const { results } = await db
      .prepare(`SELECT r2_key, recorded_at, created_at FROM sources WHERE user_id = ? AND r2_key IN (${part.map(() => "?").join(",")})`)
      .bind(userId, ...part)
      .all<{ r2_key: string; recorded_at: number | null; created_at: number }>();
    for (const r of results ?? []) out.set(r.r2_key, r.recorded_at ?? r.created_at);
  }
  return out;
}

/** The marks for a cut's EDL, from its rules and its videos' days: what the preview and the render both draw. */
export async function marksFor(db: D1Database, userId: string, projectId: string, cuts: EdlCut[], tz?: string | null): Promise<CutMark[]> {
  const rules = await loadRules(db, projectId);
  const shows = showsOf(rules);
  if (!shows.day && !shows.count) return cuts.map(() => ({}));
  const days = shows.day ? await daysOf(db, userId, cuts.map((c) => c.sourceKey)) : new Map<string, number>();
  /* A count of moments nobody confirmed is a claim nobody checked: with the duty on, only a confirmed moment is counted. */
  const confirming = shows.count && rules.some((r) => r.on && r.kind === "confirm");
  const ok = confirming ? await confirmedRanges(db, projectId) : null;
  const counts = ok ? (c: { sourceKey: string; start_ms: number; end_ms: number }) => ok.some((r) => r.key === c.sourceKey && r.start_ms <= (c.start_ms + c.end_ms) / 2 && (c.start_ms + c.end_ms) / 2 <= r.end_ms) : undefined;
  return cutMarks(cuts, shows, (k) => days.get(k) ?? null, tz, counts);
}

/** The confirmed moments of a cut, as where they are in which file. */
async function confirmedRanges(db: D1Database, projectId: string): Promise<Array<{ key: string; start_ms: number; end_ms: number }>> {
  const { results } = await db
    .prepare("SELECT s.r2_key AS key, f.start_ms AS start_ms, f.end_ms AS end_ms FROM cut_confirms f JOIN v2_clips c ON c.id = f.moment_id JOIN sources s ON s.id = c.source_id WHERE f.project_id = ?")
    .bind(projectId)
    .all<{ key: string; start_ms: number; end_ms: number }>();
  return results ?? [];
}
