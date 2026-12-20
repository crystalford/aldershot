/**
 * The Dossier's first slice (src/dossier.ts): when it was said, what each beat
 * has by year, and who else carried it.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { coverage, emptyBeatSays, quotedBy, whenSaid, COVER_YEARS, UNDATED, type DossierRow } from "../src/dossier.ts";
import { renderBoard, DOSSIER_TITLE, QUOTED_BY } from "../src/ui/pages/board.ts";

const at = (y: number, m: number, d = 1) => Date.UTC(y, m - 1, d);
const row = (id: string, beatId: string, publishedAt: number | null, tS = 0): DossierRow => ({
  ledgerId: id,
  beatId,
  text: `words of ${id}`,
  sourceName: `source ${id}`,
  publishedAt,
  tS,
  url: null,
});

test("when it was said: by the source's date, oldest first, a month a heading, the undated last", () => {
  const g = whenSaid([row("c", "b1", at(2024, 3, 9)), row("u", "b1", null), row("a", "b2", at(2022, 1, 5)), row("b", "b1", at(2024, 3, 2), 50), row("b0", "b1", at(2024, 3, 2), 10)]);
  assert.deepEqual(
    g.map((x) => [x.label, x.items.map((i) => i.ledgerId)]),
    [
      ["January 2022", ["a"]],
      ["March 2024", ["b0", "b", "c"]],
      [UNDATED, ["u"]],
    ],
  );
  assert.deepEqual(whenSaid([]), []);
});

test("what each beat has, by year: a count a cell, empty years kept, and nothing said two ways", () => {
  const c = coverage(
    [
      { id: "b1", name: "The pattern", tried: 6 },
      { id: "b2", name: "The other side", tried: 3 },
      { id: "b3", name: "Context", tried: 0 },
    ],
    [row("a", "b1", at(2021, 5)), row("b", "b1", at(2023, 2)), row("c", "b1", at(2023, 9)), row("d", "b1", null)],
  );
  assert.deepEqual(c.years, ["2021", "2022", "2023"], "a year with nothing is still a column");
  assert.equal(c.undated, true);
  assert.deepEqual(c.beats.map((b) => b.cells), [[1, 0, 2, 1], [0, 0, 0, 0], [0, 0, 0, 0]]);
  assert.equal(emptyBeatSays(c.beats[1].tried), "Searched 3 times, nothing found");
  assert.equal(emptyBeatSays(1), "Searched 1 time, nothing found");
  assert.equal(emptyBeatSays(c.beats[2].tried), "Not searched yet");

  /* Wider than the grid holds: the latest years, with everything earlier in the first. */
  const wide = coverage([{ id: "b1", name: "x", tried: 1 }], [row("old", "b1", at(2001, 1)), row("new", "b1", at(2024, 1))]);
  assert.equal(wide.years.length, COVER_YEARS);
  assert.equal(wide.years[0], "2017 and before");
  assert.deepEqual(wide.beats[0].cells, [1, 0, 0, 0, 0, 0, 0, 1]);
  assert.equal(wide.undated, false);
});

test("who else quoted this: each copy's name once, under its original", () => {
  const m = quotedBy([
    { ledgerId: "v", originalOf: null, sourceName: "Stream" },
    { ledgerId: "c1", originalOf: "v", sourceName: "Best of" },
    { ledgerId: "c2", originalOf: "v", sourceName: "Re-up" },
    { ledgerId: "c3", originalOf: "v", sourceName: "Best of" },
  ]);
  assert.deepEqual([...m], [["v", ["Best of", "Re-up"]]]);
});

test("the board draws the dossier folded at its foot, and the carriers on the original's row", () => {
  const html = renderBoard({
    verifiedMoments: 2,
    crowdRows: 0,
    stopped: true,
    sourcesRead: 2,
    sourcesLinkOnly: 0,
    candidatesScanned: 2,
    beats: [
      {
        id: "B1", name: "The pattern", role: "subject", behaviour: "x", needMin: 1, queriesTried: 4, familiesTried: 2,
        rows: [{ kind: "verified", acq: "scouted", route: "feed", text: "the words", tS: 10, sourceName: "Stream", host: "youtube", credit: "Source: S", ledgerId: "v", quotedBy: ["Best of", "Re-up"] }],
      },
      { id: "B2", name: "The other side", role: "counter", behaviour: "y", needMin: 1, queriesTried: 3, familiesTried: 1, rows: [] },
    ],
    dossier: {
      when: [{ label: "March 2024", items: [row("v", "r:B1", at(2024, 3))] }],
      cover: coverage([{ id: "r:B1", name: "The pattern", tried: 4 }, { id: "r:B2", name: "The other side", tried: 3 }], [row("v", "r:B1", at(2024, 3))]),
    },
  } as never);
  assert.ok(html.includes(`${QUOTED_BY} “Best of”, “Re-up”.`));
  assert.match(html, new RegExp(`<details data-dossier[^>]*><summary[^>]*>${DOSSIER_TITLE}</summary>[\\s\\S]*March 2024[\\s\\S]*words of v`));
  assert.match(html, /<table data-cover[\s\S]*>2024<[\s\S]*Searched 3 times, nothing found/);
  assert.ok(html.indexOf("data-dossier") > html.indexOf("The other side"), "at the foot, after the beats");

  /* Nothing verified yet: no dossier at all. */
  const none = renderBoard({
    verifiedMoments: 0, crowdRows: 0, stopped: false, sourcesRead: 0, sourcesLinkOnly: 0, candidatesScanned: 0,
    beats: [{ id: "B1", name: "The pattern", role: "subject", behaviour: "x", needMin: 1, queriesTried: 1, familiesTried: 1, rows: [] }],
    dossier: { when: [], cover: coverage([{ id: "r:B1", name: "The pattern", tried: 1 }], []) },
  } as never);
  assert.ok(none.includes("The pattern"), "the board itself is drawn");
  assert.doesNotMatch(none, /data-dossier/);
});
