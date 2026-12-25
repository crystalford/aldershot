/**
 * A COLOUR FOR EACH PROJECT (decision 76). Its own on the Projects page and
 * by its name inside, so two that are called the same are never the same to
 * look at. It means nothing but "this one".
 *
 * Worked out from the project's own id and never kept, in the order the
 * projects were made: one made later never takes a colour from one made
 * before, and the next eight are eight different ones. No amber: the owner
 * has had enough of it, and gold is the system's (docs/handoff/15).
 */
export interface Tint { name: string; /** The card. */ deep: string; /** Behind its picture, and the cover's ground. */ dark: string; /** What is drawn and said on it. */ lit: string; /** Which of the shapes its cover is drawn with. */ shape: number }

export const TINTS: ReadonlyArray<Omit<Tint, "shape">> = [
  { name: "blue", deep: "#1E2C66", dark: "#121B42", lit: "#A9BEFF" },
  { name: "rust", deep: "#6B2A17", dark: "#43190D", lit: "#FFB79C" },
  { name: "plum", deep: "#4B2060", dark: "#2F133D", lit: "#DDB4F2" },
  { name: "teal", deep: "#0E4F5C", dark: "#08323B", lit: "#93DDE8" },
  { name: "rose", deep: "#6A1F42", dark: "#43122A", lit: "#FFB0CD" },
  { name: "green", deep: "#1E5138", dark: "#113323", lit: "#9FE3BE" },
  { name: "slate", deep: "#36405A", dark: "#212839", lit: "#C3CDE6" },
  { name: "wine", deep: "#66202A", dark: "#40131A", lit: "#FFB3B8" },
];

const wants = (id: string): number => {
  let h = 0;
  for (const c of id) h = (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0;
  return h % TINTS.length;
};

/** How many shapes a cover can be. */
export const SHAPES = 4;
/** Every project's colour, and the shape of its cover, by its id: each a different shape from the three made before it. */
export function tintsFor(ids: readonly string[]): Map<string, Tint> {
  const out = new Map<string, Tint>(), last: number[] = [], shapes: number[] = [];
  /* An id sorts by when it was made (src/id.ts). */
  for (const id of [...new Set(ids)].sort()) {
    let n = wants(id);
    while (last.includes(n)) n = (n + 1) % TINTS.length;
    let shape = wants(`${id}/`) % SHAPES;
    while (shapes.includes(shape)) shape = (shape + 1) % SHAPES;
    out.set(id, { ...TINTS[n], shape });
    last.push(n);
    shapes.push(shape);
    if (last.length >= TINTS.length) last.shift();
    if (shapes.length >= SHAPES) shapes.shift();
  }
  return out;
}

/** A cover for one with no picture yet: a shape of its own, in its colour. Drawn, never a picture of anything. */
export function coverOf(id: string, t: Tint): string {
  const k = [...id].reduce((n, c) => (Math.imul(n, 33) + c.charCodeAt(0)) >>> 0, 7), a = (k >>> 3) % 60, b = (k >>> 9) % 50;
  const shapes = [
    `<circle cx="${380 + a * 4}" cy="${600 - b * 2}" r="330" fill="${t.deep}"/><circle cx="${380 + a * 4}" cy="${600 - b * 2}" r="215" fill="${t.lit}" fill-opacity=".34"/><circle cx="${720 - a}" cy="${120 + b}" r="46" fill="${t.lit}" fill-opacity=".8"/>`,
    Array.from({ length: 7 }, (_, i) => `<rect x="${60 + i * 125}" y="${440 - ((k >>> i) % 9) * 42}" width="74" height="560" fill="${t.lit}" fill-opacity="${(0.14 + i * 0.07).toFixed(2)}"/>`).join(""),
    `<path d="M0 ${400 - a} C 240 ${260 - b} 420 ${470 + b} 960 ${280 + a} V540 H0Z" fill="${t.deep}"/><path d="M0 ${470 - b} C 300 ${360 + a} 620 ${540 - a} 960 ${400 - b} V540 H0Z" fill="${t.lit}" fill-opacity=".45"/><circle cx="${200 + a * 9}" cy="130" r="62" fill="${t.lit}" fill-opacity=".85"/>`,
    Array.from({ length: 5 }, (_, i) => `<circle cx="${480 + a}" cy="${270 + b / 2}" r="${60 + i * 78}" fill="none" stroke="${t.lit}" stroke-opacity="${(0.85 - i * 0.16).toFixed(2)}" stroke-width="${22 - i * 3}"/>`).join(""),
  ];
  return `<svg viewBox="0 0 960 540" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="960" height="540" fill="${t.dark}"/>${shapes[t.shape]}</svg>`;
}
