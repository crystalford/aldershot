/**
 * Types for film.js, so src/film-store.ts can bundle the sample film into the
 * worker. film.js stays plain JavaScript because it is copied verbatim from
 * the prototype; this file says what shape it has.
 */
export interface SampleSection {
  id: string;
  act: number;
  title: string;
  qk: string;
  q: string;
  rows: unknown[][];
}
export declare const SEQ: SampleSection[];
export declare const BOTH: SampleSection;
export declare const COLD: SampleSection;
export declare const ACTS: Array<{ label: string; job: string }>;
