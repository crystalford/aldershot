/** What a drawing says stays on the frame, doesn't run over itself, and can be read on a phone. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { drawingMarks, type Drawing, type DesignId } from "../src/sketch.ts";
import { readDrawing } from "../src/sketch-draw.ts";

/* How wide a row is, as the machine that makes the film sets it, to within a few percent. */
const wide = (t: string, size: number) => [...t].reduce((n, c) => n + (/[MW@%mw]/.test(c) ? 0.85 : /[A-Z&0-9]/.test(c) ? 0.63 : /[ilj.,'’:;!|]/.test(c) ? 0.27 : c === " " ? 0.25 : 0.54), 0) * size;
const texts = (design: DesignId, words: Record<string, string>, at = 7.5, dur = 8) =>
  [...drawingMarks({ design, words } as Drawing, at, dur).matchAll(/<text data-content="" x="([\d.-]+)" y="([\d.-]+)" text-anchor="(\w+)"[^>]*font-size="([\d.]+)"[^>]*>([^<]*)</g)].map((m) => {
    const x = +m[1], size = +m[4], w = wide(m[5], size), l = m[3] === "middle" ? x - w / 2 : m[3] === "end" ? x - w : x;
    return { t: m[5], size, l, r: l + w, top: +m[2] - size * 0.72, foot: +m[2] };
  });
const LONG: Array<[DesignId, Record<string, string>]> = [
  ["map", { places: "Southern plains\nNew York\nShips, 300 miles out in the Atlantic", caption: "May 1934: dust carried across the country to the sea" }],
  ["map", { places: "The far western end of the Oklahoma panhandle\nThe Resettlement Administration, Washington\nLos Angeles County, California\nThe mid-Atlantic, three hundred miles out", caption: "x" }],
  ["versus", { leftLabel: "Grass plowed, 1925–1930", left: "5 million acres", rightLabel: "New Jersey", right: "about the same area", caption: "Five million acres of grass went under in five years" }],
  ["versus", { leftLabel: "Planned", left: "$1,250,000,000", rightLabel: "Spent", right: "$2,980,000,000", caption: "" }],
  ["count", { number: "5 million acres", unit: "of grass plowed under, 1925 to 1930", caption: "About the size of New Jersey" }],
  ["chart", { items: "1932: 14\n1933: 38", caption: "Dust storms on the plains" }],
  ["under", { top: "The field in the photograph", store: "The Ogallala Aquifer", caption: "Its water level is falling", falls: "yes" }],
  ["timeline", { items: "1909: The book\n1914: War\n1931: The rain stops\n1935: Black Sunday\n1939: It rains" }],
];

test("every word is on the frame, and none is over another", () => {
  for (const [d, w] of LONG) {
    const ts = texts(d, w);
    assert.ok(ts.length > 1, d);
    for (const a of ts) {
      assert.ok(a.l >= 8 && a.r <= 952, `${d}: “${a.t}” is from ${a.l.toFixed(0)} to ${a.r.toFixed(0)}`);
      for (const b of ts) if (a !== b) assert.ok(a.r <= b.l || b.r <= a.l || a.foot <= b.top || b.foot <= a.top, `${d}: “${a.t}” is over “${b.t}”`);
    }
  }
});

test("a label is big enough to read on a phone where there is room for it, and labels of one kind are one size", () => {
  for (const d of ["chart", "under", "count"] as const) for (const t of texts(d, LONG.find(([x]) => x === d)![1])) assert.ok(t.size >= 26, `${d}: “${t.t}” is ${t.size}`);
  const under = texts("timeline", LONG.at(-1)![1]).filter((t) => !/^\d/.test(t.t));
  assert.equal(new Set(under.map((t) => t.size)).size, 1);
});

test("a figure counting up doesn't change size as it goes", () => {
  const sizes = [0.5, 1, 1.6, 2.4, 6].map((at) => texts("versus", LONG[3][1], at).filter((t) => t.t.startsWith("$")).map((t) => t.size));
  for (const s of sizes) assert.deepEqual(s, sizes[0]);
});

test("two numbers with one number in it is that number, counted", () => {
  const got = readDrawing({ design: "versus", fields: Object.entries(LONG[2][1]).map(([field, text]) => ({ field, text })) }, { what: "5 million acres plowed from 1925 to 1930, beside New Jersey", line: "", scene: "" });
  assert.ok("drawing" in got, JSON.stringify(got));
  assert.deepEqual(got.drawing, { design: "count", words: { number: "5 million acres", unit: "Grass plowed, 1925–1930", caption: "about the same area: New Jersey" } });
  const both = readDrawing({ design: "versus", fields: [{ field: "left", text: "14" }, { field: "right", text: "38" }] }, { what: "14 and 38", line: "", scene: "" });
  assert.ok("drawing" in both && both.drawing.design === "versus");
});
