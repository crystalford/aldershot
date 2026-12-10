/**
 * THE SAMPLE FILM'S CLAIMS — the canvas's fact-check (CLAIMS in
 * design/canvas/Studio.dc.html, copied out in src/canvas-film.js), laid on
 * the lines that make them.
 *
 * The canvas hangs its fact-check rows on a scene. Here a claim is a line
 * (src/film-claims.ts), and a line has one receipt. So each row is put on
 * the line of its scene that says it, by hand, in SAMPLE_CLAIMS — which line
 * says a thing is a reading, and a word count gets it wrong where two rows
 * share a line ("one watt, on frequencies any radio amateur could hear" is
 * the ARRL's row, and counts the same against McLuhan's).
 *
 * NINE ROWS ARE NOT SEEDED, because no one line makes them: the scene stands
 * on them without saying them (Mariner 4 coloured in by hand sits under a
 * shot with no voice), or the line that would carry them already carries a
 * row that fits it better. They are 3, 4, 10, 19, 22, 26, 30, 31 and 34, and
 * test/sample-claims.test.ts holds the list to exactly those.
 *
 * A seeded receipt has no link. The canvas names its sources ("NASA JPL",
 * "Letters of Marshall McLuhan, p. 531") and gives no address, and a link
 * nobody looked up is worse than none. So each says what it is by name, says
 * how it stands in the canvas's word, and says nobody here checked it.
 */

import { CLAIMS, SEQ } from "./canvas-film.js";
import type { Receipt, SectionRule, Standing } from "./film-plan.ts";

/** [the shot, as "section:place from 0", the row of CLAIMS it makes]. */
// prettier-ignore
export const SAMPLE_CLAIMS: Array<[string, number]> = [
  ["s2:0", 1], ["s3:0", 2], ["s5:2", 5], ["s6:0", 6], ["s6:1", 32], ["s7:1", 7], ["s7:2", 33], ["s8:1", 8], ["s9:0", 9],
  ["s10:0", 11], ["s11:1", 12], ["s12:0", 13], ["s13:0", 14], ["s14:0", 15], ["s15:1", 16], ["s16:0", 17], ["s16:1", 18],
  ["s17:0", 20], ["s17:2", 21], ["s19:0", 23], ["s20:0", 24], ["s20:1", 25], ["s20:2", 27], ["s21:0", 28], ["s21:1", 29],
];

const STANDING: Record<"c" | "a" | "s", Standing> = { c: "confirmed", a: "attributed", s: "secondary" };

export interface SampleClaim {
  section: string;
  block: number;
  /** The line the claim is on, as the canvas wrote it: a seed only lands where the film still says this. */
  line: string;
  rule: Omit<SectionRule, "id" | "on">;
}

/** The sample's claims as rules, in film order. A row the canvas calls unsourced is a claim with no receipt. */
export function sampleClaims(): SampleClaim[] {
  return SAMPLE_CLAIMS.map(([at, n]) => {
    const [section, i] = at.split(":"), block = Number(i);
    const sec = SEQ.find((s) => s.id === section), row = CLAIMS.find((c) => c[0] === n);
    if (!sec || !row || !sec.rows[block]) throw new Error(`sample claim ${at} → ${n} points at nothing`);
    const [, says, verdict, from] = row;
    const receipt: Receipt | null = verdict === "u" ? null : { url: "", says, from, standing: STANDING[verdict] };
    return {
      section,
      block,
      line: String(sec.rows[block][5]),
      rule: { kind: "claim", section, block, ...(receipt ? { receipt } : {}), text: `“${sec.title}”, shot ${block + 1}: a claim${receipt ? `, backed by ${from}` : " with nothing behind it yet"}.` },
    };
  });
}
