/**
 * THE SAMPLE FILM'S DOUBTS — the canvas's eight (PATTERNS in design/canvas
 * Studio.dc.html), copied out by hand: the suspicion, how the canvas says
 * it stands, and the fact-check rows it rests on.
 *
 * A row becomes a claim here only where a line of the film makes it
 * (src/sample-claims.ts seeds 25 of the 34). So a doubt names the seeded
 * ones among its rows; a row no line makes is left out, and
 * test/film-doubts.test.ts holds which.
 */

import { SAMPLE_CLAIMS } from "./sample-claims.ts";
import type { Stands } from "./film-doubts.ts";

/** [the suspicion, how it stands, the rows of CLAIMS it rests on] — the canvas's table, unchanged. */
// prettier-ignore
export const SAMPLE_DOUBTS: Array<[string, Stands, number[]]> = [
  ["Space travel was fiction first", "holds", [5, 6, 7, 32, 33]],
  ["The first pictures weren’t photographs", "holds", [10, 12, 18, 19]],
  ["Nobody witnessed the probes — we only have the signal", "holds", [13, 15, 16]],
  ["The message becomes whatever its receivers make of it", "holds", [17, 20, 21, 34]],
  ["Orbital mechanics is too convenient", "turns", [28, 30, 31]],
  ["Everything comes from the same old stock", "turns", [22]],
  ["We only have NASA’s word for it", "turns", [24, 25, 26, 27]],
  ["Every independent check is part of the template", "open", []],
];

/** The eight as doubts, each naming the shots its seeded rows are on. */
export function sampleDoubts(): Array<{ text: string; stands: Stands; claims: string[] }> {
  const shotOf = new Map(SAMPLE_CLAIMS.map(([at, row]) => [row, at]));
  return SAMPLE_DOUBTS.map(([text, stands, rows]) => ({ text, stands, claims: rows.map((r) => shotOf.get(r)).filter((at): at is string => !!at) }));
}
