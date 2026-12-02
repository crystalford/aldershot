/**
 * Types for canvas-film.js, which stays plain JavaScript because it is
 * copied word for word from design/canvas/Studio.dc.html.
 */
export interface CanvasSection {
  id: string;
  act: number;
  title: string;
  qk: string;
  q: string;
  /** Rows of CLAIMS, by number, that this scene stands on. */
  claims: number[];
  rows: unknown[][];
}
export declare const SEQ: CanvasSection[];
export declare const ACTS: string[];
export declare const DRAWN: Set<string>;
/** [row, claim, verdict, source]. */
export declare const CLAIMS: Array<[number, string, "c" | "a" | "s" | "u", string]>;
