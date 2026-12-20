/**
 * KINDS (src/kinds.ts), "One of each kind", and the closer's proposals
 * (src/closer.ts): the Pattern selector's last parts.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { KIND_LIKE, KIND_MOST, kindsOf, ONE_OF_EACH, SAME_KIND_TAG, seconds } from "../src/kinds.ts";
import { closerProposals, closerView } from "../src/closer.ts";
import { parseRules } from "../src/rule-parse.ts";
import { compute, ruleKey, type Rule } from "../src/rules.ts";

const m = (id: string, quote: string, heat = 1, start = 0) => ({ id, quote, heat, start_ms: start, end_ms: start + 10_000 });
const POOL = [
  m("c1", "Chat keeps asking about the donations again tonight", 1, 0),
  m("c2", "Why does chat ask about donations every single stream", 3, 60_000),
  m("c3", "Donations from chat, again, the same question", 1, 120_000),
  m("k1", "The kettle was packed in a box marked books", 1, 180_000),
  m("k2", "Found the kettle in the books box after eleven days", 2, 240_000),
  m("v1", "My grandmother taught me patience before anything else", 1, 300_000),
];

test("moments that say the same things are one kind, named by what they share; a moment unlike any other is its own", () => {
  const k = kindsOf(POOL);
  const kindOf = (id: string) => k.of.get(id)!;
  assert.equal(kindOf("c1"), kindOf("c2"));
  assert.equal(kindOf("c2"), kindOf("c3"));
  assert.equal(kindOf("k1"), kindOf("k2"));
  assert.notEqual(kindOf("c1"), kindOf("k1"));
  assert.notEqual(kindOf("v1"), kindOf("c1"));
  assert.notEqual(kindOf("v1"), kindOf("k1"));
  assert.equal(k.names.length, 3);
  assert.match(k.names[kindOf("c1")], /chat|donations/);
  assert.match(k.names[kindOf("k1")], /kettle|books/);
  assert.ok(k.nearest.get("v1")! < KIND_LIKE, "nothing else is like it");
  assert.ok(k.nearest.get("c1")! >= KIND_LIKE);
  /* A word's forms are one word: these two share only "question", "donation" and "stream" in their forms. */
  const forms = kindsOf([m("a", "questions about donations while streaming"), m("b", "a question, a donation, a stream"), m("z", "kettle books box"), m("y", "grandmother patience lesson")]);
  assert.equal(forms.of.get("a"), forms.of.get("b"));
  /* Two groups that each hang together and share one word between them stay two: the likeness between groups is their average, not their sum. */
  const two = kindsOf([
    m("a1", "chat donations tonight stream"), m("a2", "chat donations again stream"), m("a3", "chat donations question"),
    m("b1", "kettle books packed"), m("b2", "kettle books eleven days"), m("b3", "kettle books box stream"),
  ]);
  assert.equal(new Set(two.of.values()).size, 2);
  /* Every moment is a kind of its own in a pool too big to compare pair by pair. */
  const big = Array.from({ length: KIND_MOST + 1 }, (_, i) => m(`x${i}`, "chat donations again"));
  assert.equal(new Set(kindsOf(big).of.values()).size, KIND_MOST + 1);
});

test("one of each kind: the best of each stays (hottest, then longest, then earliest), the rest take the tag, and the rule takes them out", () => {
  const second = seconds(POOL, kindsOf(POOL));
  assert.deepEqual([...second].sort(), ["c1", "c3", "k1"]);
  for (const s of ["one of each kind", "just one example of each", "One of each sort, please"]) assert.deepEqual(parseRules(s).rules.filter((r) => r.tag === SAME_KIND_TAG), [ONE_OF_EACH], s);
  assert.equal(parseRules("each kind of kettle").rules.length, 0);
  const set = { CLIPS: POOL.map((p) => ({ id: p.id, src: "A", ts: "0:00", dur: 10, tags: second.has(p.id) ? ["core", SAME_KIND_TAG] : ["core"], text: p.quote })), STRANDS: [] as string[] };
  const keep: Rule = { id: "k", kind: "keep", tag: "core", on: true };
  const one: Rule = { ...ONE_OF_EACH, id: ruleKey(ONE_OF_EACH) } as Rule;
  const ids = (rules: Rule[]) => compute(rules, { set }).rows.filter((r) => r.kind === "clip").map((r) => String(r.moment!.id)).sort();
  assert.deepEqual(ids([keep, one]), ["c2", "k2", "v1"]);
  assert.deepEqual(ids([keep, { ...one, on: false }]).length, 6);
  assert.match(readFileSync("src/footage-set.ts", "utf8"), /const second = seconds\(pool, kindsOf\(pool\)\);/);
  assert.match(readFileSync("src/footage-set.ts", "utf8"), /\.\.\.\(second\.has\(id\) \? \[SAME_KIND_TAG\] : \[\]\)/);
});

test("the closer proposes the one unlike the rest and the latest recorded, with why, never the one it ends on, and each is a press", () => {
  const k = kindsOf(POOL);
  const cand = (id: string, recordedAt: number | null) => {
    const p = POOL.find((x) => x.id === id)!;
    const kind = k.of.get(id)!;
    return { id, quote: p.quote, nearest: k.nearest.get(id)!, kind: k.names[kind], recordedAt };
  };
  const DAY = 86_400_000, T = Date.UTC(2026, 10, 1);
  const cut = [cand("c2", T), cand("k2", T + 5 * DAY), cand("v1", T + DAY)];
  const p = closerProposals(cut, KIND_LIKE, "c2");
  assert.deepEqual(p.map((x) => x.id), ["v1", "k2"]);
  assert.match(p[0].why, /^It’s unlike the rest: the only one about /);
  assert.equal(p[1].why, "It’s the latest: recorded 6 Nov 2026.");
  assert.deepEqual(closerProposals(cut, KIND_LIKE, "v1").map((x) => x.id), ["k2"], "not the one it already ends on");
  assert.deepEqual(closerProposals(cut.map((c) => ({ ...c, recordedAt: T })), KIND_LIKE, "c2").map((x) => x.id), ["v1"], "all on one day, no latest");
  assert.deepEqual(closerProposals([cut[0], cut[2]], KIND_LIKE, "c2").filter((x) => x.why.startsWith("It’s unlike")), [], "two moments are not a rest to be unlike");
  /* On the page: each proposal is a form that ends the cut on it, through the route the select uses. */
  assert.ok(closerView([], cut.map((c) => ({ id: c.id, quote: c.quote })), () => undefined));
  const page = readFileSync("src/ui/pages/cut.ts", "utf8");
  assert.match(page, /\(v\.proposals \?\? \[\]\)\s*\.map\(\s*\(p\) => `<form method="post" action="\/p\/\$\{esc\(d\.projectId\)\}\/cut\/close" data-proposal[^`]*<input type="hidden" name="moment" value="\$\{esc\(p\.id\)\}">[^`]*\$\{esc\(p\.why\)\}[^`]*End on this<\/button>/);
  const index = readFileSync("src/index.ts", "utf8");
  assert.match(index, /closer\.proposals = closerProposals\(/);
});
