import type { ComputedFilm } from "../../src/film-plan.ts";
import type { BlockRef } from "../../src/film-needs.ts";
import { linesOf } from "../../src/film-takes.ts";

/** A line for a test to record: the first of the film's not recorded yet, else its first. */
export function boothLine(film: ComputedFilm, _asked: null): BlockRef | null {
  const lines = linesOf(film);
  return (lines.find((l) => l.block.sound.status !== "rec") ?? lines[0])?.ref ?? null;
}
