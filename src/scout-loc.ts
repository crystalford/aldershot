/**
 * THE LIBRARY OF CONGRESS, AS ONE OF SCOUT'S SOURCES (src/voices-loc.ts).
 *
 * A recording has no words Scout can read: nobody has written them down. So
 * what he brings back is a place somebody talks about it, `transcript:
 * "none"`, never a quote, and it waits on the film's page of voices until the
 * person has it listened to (src/film-voices.ts).
 *
 * The Library asks for no more than twenty questions a minute, and shuts an
 * address out for an hour past that. Each search waits its turn, and a round
 * sends three at most, one a shot, in the subject's own words.
 */
import type { Family, Quota, ScoutAdapter, SourceCandidate } from "./scout-adapters.ts";
import { LOC_LICENCE, locSearch, type LocGet } from "./voices-loc.ts";

export const LOC_QUOTA: Quota = { daily: 0, scope: "none", perSearch: 0, perMetadata: 0, unit: "search" };
export const LOC_FAMILIES: readonly Family[] = ["direct"];
export const LOC_ROUND = 3;
export const LOC_GAP_MS = 3_500;

let last: number | null = null;
let queue: Promise<void> = Promise.resolve();
export interface LocClock { now?: () => number; sleep?: (ms: number) => Promise<void> }
/** One question at a time, spaced. */
export function locTurn(clock: LocClock = {}): Promise<void> {
  const now = clock.now ?? Date.now, sleep = clock.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const mine = queue.then(async () => {
    const wait = last === null ? 0 : last + LOC_GAP_MS - now();
    if (wait > 0) await sleep(wait);
    last = now();
  });
  queue = mine.catch(() => undefined);
  return mine;
}
export const forgetLocTurns = (): void => {
  last = null;
  queue = Promise.resolve();
};

/** A round's share: one search a shot, `LOC_ROUND` of them. Every other source keeps what it was asked. */
export function locShare<T extends { adapter: string; beatId: string | null }>(requests: T[], most = LOC_ROUND): T[] {
  const beats = new Set<string | null>();
  return requests.filter((r) => {
    if (r.adapter !== "loc") return true;
    if (beats.has(r.beatId) || beats.size >= most) return false;
    beats.add(r.beatId);
    return true;
  });
}

export function locAdapter(opts: { get?: LocGet; clock?: LocClock } = {}): ScoutAdapter {
  const get: LocGet = opts.get ?? ((u, init) => fetch(u, init));
  return {
    name: "loc",
    quota: LOC_QUOTA,
    async search(query): Promise<SourceCandidate[]> {
      /* Every question it asks waits its turn, the ones with fewer words too. */
      const { list } = await locSearch(async (u, init) => (await locTurn(opts.clock), get(u, init)), query);
      return list.map((r) => ({
        adapter: "loc" as const,
        externalId: r.id,
        url: r.url,
        title: r.title,
        channel: r.who ?? "Library of Congress",
        ...(r.about ? { description: r.about } : {}),
        ...(r.made ? { publishedAt: Date.UTC(Number(r.made), 0, 1) } : {}),
        kind: "interview" as const,
        transcript: "none" as const,
        ...(r.free ? { licence: LOC_LICENCE } : {}),
      }));
    },
  };
}
