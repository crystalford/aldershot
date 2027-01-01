/** A BLOCK MOVED (decision 218): where it lands, that what is on it goes with it, and that a move to where it is already is none. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { movedOrder, moveScript } from "../src/film-move.ts";

const film = { sections: [{ id: "s1", blocks: [1, 2, 3] }, { id: "s2", blocks: [1] }, { id: "s3", blocks: [] }] } as never;
const o = (at: string, to: never): string | undefined => movedOrder(film, at, to)?.join(" ");

test("in front of a block, in its own part or another; at the end of a part; and a part left with nothing", () => {
  assert.equal(o("s1:2", { before: "s1:0" } as never), "#s1 s1:2 s1:0 s1:1 #s2 s2:0");
  assert.equal(o("s1:0", { before: "s2:0" } as never), "#s1 s1:1 s1:2 #s2 s1:0 s2:0");
  assert.equal(o("s1:0", { end: "s1" } as never), "#s1 s1:1 s1:2 s1:0 #s2 s2:0");
  assert.equal(o("s1:0", { end: "s2" } as never), "#s1 s1:1 s1:2 #s2 s2:0 s1:0");
  assert.equal(o("s2:0", { before: "s1:0" } as never), "#s1 s2:0 s1:0 s1:1 s1:2 #s2");
});
test("where it is already, or to or from something that isn't there, is no move", () => {
  for (const [a, t] of [["s1:0", { before: "s1:1" }], ["s1:2", { end: "s1" }], ["s1:1", { before: "s1:1" }], ["s9:0", { end: "s1" }], ["#s1", { end: "s2" }], ["s1:0", { before: "s9:0" }], ["s1:0", { before: "#s2" }], ["s1:0", { end: "s9" }]] as const) assert.equal(movedOrder(film, a, t as never), null, JSON.stringify([a, t]));
  assert.equal(moveScript({ film } as never, "s1:0", { end: "zz" }), null);
});
