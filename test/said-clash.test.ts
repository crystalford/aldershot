/** What clashes in everything somebody has said (src/said-clash.ts, decision 244). Everybody in here is made up. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { ALL_OF_IT, asRows, claimOf, claimsToWeigh, clashCents, clashUser, couples, nearBy, numbersIn, PAIRS_OF_ONE, readClashes, type Claim } from "../src/said-clash.ts";
import type { Passage } from "../src/said-by-year.ts";

const P = (video: string, from: number, text: string): Passage => ({ video, from, to: from + 15, text });
const FILL = ["so anyway i was telling my brother about the weather we had that weekend and the roof on the garage leaking", "we took the dog to my sisters place out by the lake and she made that soup with the barley in it", "i always liked that truck you know the blue one with the radio that never worked right", "my neighbour plays the trumpet every sunday and i swear the cat next door hates it", "we painted the kitchen green and then my wife decided the cupboards looked wrong"];
const TOLD = [
  P("v2012", 40, "when i started the bakery i put in forty thousand dollars of my own money every cent i had saved and the bank gave us nothing"),
  P("v2019", 300, "people ask me how i paid for the bakery and i tell them it was twelve thousand dollars of my own money and the bank did the rest"),
  P("v2013", 90, "i have never been to portugal in my life i wouldnt even know where to find lisbon on a map to be honest"),
  P("v2020", 610, "the best meal i ever had was in portugal this little place in lisbon by the water my first week there"),
];
const claims = (): Claim[] => [...TOLD, ...FILL.flatMap((t, i) => [P(`w${i}`, 20, t), P(`x${i}`, 500, t.replace("i ", "well i "))])].flatMap((p) => claimOf(p) ?? []);

test("numbers are read as they are said, and as what they are numbers of", () => {
  const n = (t: string) => numbersIn(t.split(" "));
  assert.deepEqual(n("i paid forty thousand dollars"), [{ n: 40000, of: "$" }]);
  assert.deepEqual(n("about $12,500 in 2014"), [{ n: 12500, of: "$" }, { n: 2014, of: "in-year" }]);
  assert.deepEqual(n("twenty five employees"), [{ n: 25, of: n("3 employees")[0].of }]);
  assert.deepEqual(n("two hundred and fifty horses").map((x) => x.n), [250]);
  assert.deepEqual(n("one of them told me"), []);
});

test("ACCEPTANCE: the two amounts for one thing, and the never beside the when, are found among everything else, by rule alone", () => {
  const c = couples(claims(), null), is = (a: string, b: string) => c.findIndex((x) => [x.a.video, x.b.video].sort().join() === [a, b].sort().join());
  assert.ok(is("v2012", "v2019") >= 0 && is("v2012", "v2019") < 2, JSON.stringify(c.slice(0, 4).map((x) => [x.a.video, x.b.video, x.score, x.by])));
  assert.ok(is("v2013", "v2020") >= 0 && is("v2013", "v2020") < 2);
  /* The same story told again the same way has no clash in it, and is under both. */
  assert.ok(c.slice(2).every((x) => x.score < c[1].score));
  assert.ok(c[is("v2012", "v2019")].by.some((b) => /40000\/12000|12000\/40000/.test(b)));
});

test("by meaning, two that share no telling word are put together", () => {
  const a = claimOf(P("a", 10, "i have never been arrested not one time in my whole life ask anybody from back home"))!, b = claimOf(P("b", 10, "my second night in jail this big fella took my shoes and i slept on the concrete"))!, rest = claims().slice(4);
  assert.equal(couples([a, b, ...rest], null).filter((c) => c.a === a && c.b === b).length, 0);
  const v = [[1, 0.1, 0], [0.97, 0.2, 0], ...rest.map((_, i) => [0, Math.cos(i), Math.sin(i) * 3])];
  assert.ok(couples([a, b, ...rest], nearBy(v)).some((c) => c.a === a && c.b === b));
});

test("one telling isn't put beside itself, a claim isn't in every pair, and no video has all the room", () => {
  const near = [P("v", 10, TOLD[0].text), P("v", 60, TOLD[1].text)].map((p) => claimOf(p)!);
  assert.equal(couples(near, null).length, 0);
  const many = Array.from({ length: 12 }, (_, i) => claimOf(P(`m${i}`, 10, `when i started the bakery i put in ${i + 3} thousand dollars of my own money`))!), c = couples([claimOf(TOLD[0])!, ...many], null), n = new Map<Claim, number>();
  for (const x of c) for (const y of [x.a, x.b]) n.set(y, (n.get(y) ?? 0) + 1);
  assert.ok(Math.max(...n.values()) <= PAIRS_OF_ONE && c.length > 3);
  const big = [...Array.from({ length: 50 }, (_, i) => ({ ...near[0], from: i * 100 })), { ...near[1], video: "other" }];
  assert.ok(claimsToWeigh(big, 10).some((x) => x.video === "other"));
  assert.equal(claimOf(P("v", 0, "yeah okay so you know like")), null, "nothing is claimed in it");
});

test("what Claude answers is closed, the earlier is first, and it is kept as the page draws it", () => {
  const c = couples(claims(), null).slice(0, 2), up = (v: string): string | null => ({ v2012: "2012-04-01", v2019: "2019-02-03", v2013: "2013-01-01", v2020: "2020-05-05" } as Record<string, string>)[v] ?? null;
  const raw = (o: unknown) => ({ content: [{ type: "text", text: JSON.stringify(o) }] }), one = { pair: 1, one_says: "It took $40,000.", other_says: "It took $12,000.", why: "The amounts aren't the same." };
  const got = readClashes(raw({ clash: [one] }), c, up)!;
  assert.ok(up(got[0].rows[0].video)! < up(got[0].rows[1].video)!);
  const kept = asRows([...got, ...got]);
  assert.deepEqual([kept.rows.length, kept.pairs.map((p) => [p.a, p.b])], [4, [[0, 1], [2, 3]]]);
  for (const bad of [{ clash: [{ ...one, pair: 9 }] }, { clash: [one, one] }, { clash: [{ ...one, why: "" }] }, { clash: "x" }, {}]) assert.equal(readClashes(raw(bad), c, up), null, JSON.stringify(bad));
  assert.deepEqual(readClashes(raw({ clash: [] }), c, up), []);
  const asked = clashUser(c, new Map([["v2012", { up: "2012-04-01", title: "Bread" }]]) as never);
  assert.ok(asked.includes("2012-04-01, “Bread”") && asked.includes("day not known") && !/\b0:40\b/.test(asked));
  assert.ok(clashCents(200) >= clashCents(5) && clashCents(200) < 60, String(clashCents(200)));
  assert.equal(/[\p{L}\p{N}]/u.test(ALL_OF_IT), false);
});

test("two and a half thousand claims are gone through in seconds", () => {
  const words = Array.from({ length: 900 }, (_, i) => `word${(i * 7919) % 900}x`), all = Array.from({ length: 2500 }, (_, k) => claimOf(P(`v${k % 150}`, k * 200, `i never ${Array.from({ length: 30 }, (_, i) => words[(k * 31 + i * i * 17) % 900]).join(" ")} 40 horses`))!), v = all.map((_, k) => Float32Array.from({ length: 768 }, (_, i) => Math.sin(k * i + i))), t = Date.now();
  couples(all, nearBy(v));
  assert.ok(Date.now() - t < 20_000, `${Date.now() - t} ms`);
});
