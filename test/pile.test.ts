/**
 * A PILE, SORTED (src/pile.ts, decision 78).
 *
 * Acceptance in the person's terms: put in research, a draft, a storyboard and
 * a list of links; what comes back is your own words in an order, each clip on
 * its line with its link and its time, and every other thing you put in, shown.
 * Nothing Claude answers can reword you, make up a link or a time, or lose a
 * passage without it being said.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { besideOf, cueLine, cutPile, finishedIn, looseIn, pileAsk, pileCost, PILE_MAX, plain, putOf, readSorted, readWritten, SORT_ROOM, sortCost, sortedScript, timeIn, unbacked, writtenScript, type PileDoc } from "../src/pile.ts";
import { askPile, getPile, makePile, PILE_PROBLEMS, PILE_STALE_MS, pileCut, pilesOf, putPileAway, runPile, saveScript, scriptOfPile, setDocs, switchDoc, working } from "../src/pile-store.ts";
import { pasted, readPileFile, unwrapped } from "../src/pile-read.ts";
import { cuesIn, HANDOFF } from "../src/film-cues.ts";
import { scriptToFilm } from "../src/film-script.ts";
import { ModelCallFailed } from "../src/llm.ts";
import { PILE, PILE_GROUPS, renderPile, renderPiles } from "../src/ui/pages/pile.ts";
import { LAY_AS_IS, renderFilmNew } from "../src/ui/pages/film-new.ts";
import { LOOSE_SAYS, LOOSE_SORT } from "../src/ui/pages/handoff.ts";
import { fakeD1 } from "./helpers/fake-d1.ts";

const SQL = readFileSync(join(import.meta.dirname, "../migrations/schema.sql"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*--.*$/gm, "");
function whole(): DatabaseSync {
  const raw = new DatabaseSync(":memory:", { enableForeignKeyConstraints: false } as never);
  for (const q of SQL.split(";")) if (q.trim()) try { raw.exec(q); } catch (e) { if (!/duplicate column/.test(String(e))) throw e; }
  return raw;
}
const A = "https://archive.org/details/plow_1936", B = "https://www.youtube.com/watch?v=wind_01&t=95", D = "https://www.loc.gov/item/afc1985001/";
export const DOCS: PileDoc[] = [
  { name: "Dust draft 2.md", text: `# The plough\n\n**Narration:** The grass held the soil for ten\nthousand years.\n\nThen the ploughs came, and the *price* of wheat went up.\n\n> We never thought it would end.\n\n## Shots\n\n- Start on the grass, very slow\n- [ ] Ask Dana about the map\n` },
  { name: "Old draft.txt", text: "For ten thousand years the grass kept the soil where it was.\n\nThey ploughed it anyway." },
  { name: "Clips.csv", text: `| What | Link | Time | Owner | Rights |\n| --- | --- | --- | --- | --- |\n| Prairie grass moving | ${A} | 0:30-0:36 | Prelinger Archives | public domain |\n| A farmer at his gate | [LOC](${D}) | 1:02 to 1:10 | Library of Congress | |\n| Wind over bare ground | ${B} | | | needs permission |` },
  { name: "Research", text: `Wheat went from 93 cents to $2.10 a bushel (USDA, 1919).\n\nOne page says 1.2 million people left, another says 2.5 million. Check.\n\nThe word “dust” is in 41 songs.` },
];
const FIXTURE = JSON.parse(readFileSync(join(import.meta.dirname, "../scripts/pile-fixture.json"), "utf8"));
const cut = cutPile(DOCS), id = (t: string): string => { const p = cut.passages.find((x) => x.text.includes(t)); assert.ok(p, t); return p.id; }, n = (u: string) => cut.links.indexOf(u) + 1;
export const ANSWER = {
  title: "The dust", claim: "The plough and the price of wheat made the dust.",
  sections: [
    { name: "# Act 1: The plough", lines: [{ say: id("The grass held"), clips: [{ kind: "clip", what: "Prairie grass moving", from: id("Prairie"), link: n(A), own: false }] }, { say: id("Then the ploughs"), clips: [] }] },
    { name: "The end", lines: [{ say: id("We never thought"), clips: [{ kind: "clip", what: "A farmer at his gate", from: id("farmer"), link: n(D), own: true }] }] },
  ],
  clips: [{ kind: "clip", what: "Wind over bare ground", from: id("Wind over"), link: n(B), own: false }],
  sources: [id("93 cents")], check: [{ from: id("1.2 million"), why: "two different numbers" }], notes: [`${id("Start on the grass")}-${id("Ask Dana")}`], same: [{ from: id("kept the soil"), as: id("The grass held") }],
};
const reply = (o: unknown, usage = { input_tokens: 3000, output_tokens: 900 }) => ({ content: [{ type: "text", text: JSON.stringify(o) }], usage, stop_reason: "end_turn" });
const sorted = () => readSorted(reply(ANSWER), cut)!;

test("a pile is cut by how it is written: a paragraph, an item, a row with its column names; the marks of a document are not words", () => {
  assert.deepEqual(cut.passages.map((p) => [p.kind, p.doc, p.text.slice(0, 26)]).slice(0, 7), [["head", 0, "The plough"], ["text", 0, "Narration: The grass held "], ["text", 0, "Then the ploughs came, and"], ["text", 0, "> We never thought it woul"], ["head", 0, "Shots"], ["text", 0, "Start on the grass, very s"], ["text", 0, "Ask Dana about the map"]]);
  const row = cut.passages.find((p) => p.text.includes("farmer"))!;
  assert.deepEqual([row.kind, row.cells!.Owner, row.links, row.text], ["row", "Library of Congress", [1], `What: A farmer at his gate · Link: LOC ${D} · Time: 1:02 to 1:10 · Owner: Library of Congress`]);
  assert.deepEqual(cut.links, [A, D, B]);
  assert.equal(cut.passages.find((p) => p.text.startsWith("Ask Dana"))!.under, "The plough › Shots");
  assert.equal(plain("a **bold** `x` 5 * 3 * 2 snake_case_name *it*"), "a bold x 5 * 3 * 2 snake_case_name it");
  const long = cutPile([{ name: "x", text: "A sentence of some length that goes on. ".repeat(80) }]).passages;
  assert.ok(long.length > 2 && long.every((p) => p.text.length <= 1200));
  assert.equal(long.map((p) => p.text).join(" "), "A sentence of some length that goes on. ".repeat(80).trim());
  assert.deepEqual(cutPile([{ name: "x", text: `See ${A}, and (${D}).` }]).links, [A, D]);
});

test("ACCEPTANCE: what is sent has every passage by its number, and a link only as its number", () => {
  const ask = pileAsk(DOCS, cut);
  for (const p of cut.passages) assert.ok(new RegExp(`^${p.id}( \\(heading\\))?: `, "m").test(ask), p.id);
  assert.ok(!ask.includes("https://") && ask.includes("<L1 archive.org>") && ask.includes("<L3 youtube.com>"));
  const two = cutPile([{ name: "x", text: `One ${A} two ${A}/extra` }]);
  assert.match(pileAsk([{ name: "x", text: "" }], two), /One <L1 archive\.org> two <L2 archive\.org>/);
});

test("ACCEPTANCE: the script is the person's own words, each clip on its line with its own link, time, owner and terms; it lays out as a film", () => {
  const s = sortedScript(sorted(), cut);
  assert.equal(s, `# The plough\n\nThe grass held the soil for ten thousand years.\n[clip: Prairie grass moving | ${A} | 0:30-0:36 | Prelinger Archives | public domain]\n\nThen the ploughs came, and the price of wheat went up.\n\n# The end\n\nWe never thought it would end.\n[clip: A farmer at his gate | ${D} | 1:02-1:10 | Library of Congress | own sound]`);
  assert.deepEqual([FIXTURE.docs, FIXTURE.sorted], [DOCS, sorted()], "the pile the checks crawl is this one");
  const { plan, links } = scriptToFilm({ title: "t", script: s });
  assert.deepEqual([plan.sections.length, links.length], [2, 2]);
  assert.equal(cueLine(sorted().clips[0], cut), `[clip: Wind over bare ground | ${B} | needs permission]`);
});

test("ACCEPTANCE: every passage of the pile is in the script or shown beside it; one Claude never mentioned is listed as not placed", () => {
  const b = besideOf(sorted(), cut);
  assert.deepEqual(b.left.map((p) => p.text), ["They ploughed it anyway.", "The word “dust” is in 41 songs."]);
  assert.deepEqual([b.sources.length, b.notes.length, b.check[0].why, b.same[0].as.text.slice(0, 20), b.clips.length], [1, 2, "two different numbers", "Narration: The grass", 1]);
  const none = besideOf(readSorted(reply({ ...ANSWER, sections: [], clips: [], sources: [], check: [], notes: [], same: [] }), cut)!, cut);
  assert.deepEqual(none.left.map((p) => p.id), cut.passages.filter((p) => p.kind !== "head").map((p) => p.id), "with nothing placed, all of it is shown");
  assert.equal(besideOf(readSorted(reply({ sections: [], notes: [] }), cutPile([{ name: "x", text: "# Alone" }]))!, cutPile([{ name: "x", text: "# Alone" }])).left.length, 1);
});

test("what Claude answers can't make anything up: numbers that aren't there, a link that isn't in the passage, a passage said twice, a heading said", () => {
  const got = readSorted(reply({ ...ANSWER, sections: [{ name: "x", lines: [{ say: "p999", clips: [{ kind: "clip", what: "Kept", from: id("Prairie"), link: 1, own: false }] }, { say: "p1", clips: [] }, { say: id("Then the"), clips: [{ kind: "clip", what: "No such link", from: id("Prairie"), link: 77, own: false }, { kind: "clip", what: "not its link", from: id("93 cents"), link: 1, own: false }, { kind: "clip", what: "", from: id("Prairie"), link: 1, own: false }] }, { say: id("Then the"), clips: [] }] }], same: [{ from: id("kept the soil"), as: "p999" }, { from: id("kept the soil"), as: id("They ploughed") }] }), cut)!;
  assert.deepEqual(got.sections[0].lines.map((l) => l.say), [id("Then the")]);
  assert.deepEqual(got.sections[0].lines[0].clips.map((c) => [c.what, c.link]), [["No such link", 0], ["not its link", null]]);
  assert.equal(got.clips[0].what, "Kept", "a clip on a line that isn't there is kept without one");
  assert.deepEqual(got.same, [], "the same as something that isn't in the script is not placed by that");
  assert.ok(besideOf(got, cut).left.some((p) => p.id === id("kept the soil")));
  assert.equal(readSorted("nothing readable", cut), null);
  assert.equal(readSorted(reply({ title: "x" }), cut), null);
});

test("a time is the one written with the link, or none: never a guess between two", () => {
  const one = (t: string, u: string | null = A) => { const c = cutPile([{ name: "x", text: t }]); return timeIn(c.passages[0], u); };
  assert.equal(one(`Grass ${A} at 0:30 to 0:36`), "0:30-0:36");
  assert.equal(one(`Grass ${A} at 0:30, or 4:10`), "");
  assert.equal(one(`Grass ${A} 0:30, wind ${B} 4:10`), "0:30");
  assert.equal(one(`Grass ${A} 0:30, wind ${B} 4:10`, B), "4:10");
  assert.equal(one(`0:30 grass ${A}, 4:10 wind ${B}`), "", "written before their links, whose is whose can’t be told");
  assert.equal(one(`Grass ${A} 5:00-1:00`), "");
  assert.equal(one("Wheat went to $2.10 in 1919"), "");
  assert.equal(one("https://x.com/v?t=1:20", "https://x.com/v?t=1:20"), "", "a time inside a link's address isn't one");
});

test("ACCEPTANCE: a draft written from the notes marks a figure or a quotation they don't have, says what each paragraph rests on, and drops a trailer's line", () => {
  assert.deepEqual(unbacked("Wheat went from 93 cents to $2.10 in 1919, and 400,000 left.", [id("93 cents")], cut), ["400,000"]);
  assert.deepEqual(unbacked("He said “we never thought it would end” and “nobody told us the soil would go”.", [id("We never")], cut), ["“nobody told us the soil would go”"]);
  const w = readWritten(reply({ title: "Dust", claim: "", scenes: [{ name: "One", paragraphs: [{ text: "Wheat went to $2.10. It hit 3 dollars.", from: [id("93 cents")], clips: [{ kind: "clip", what: "Grass", from: id("Prairie"), link: 1, own: false }] }, { text: "The soil went.", from: ["p999"], clips: [] }] }] }), cut)!;
  assert.equal(writtenScript(w, cut), `# One\n\nWheat went to $2.10. It hit 3 dollars. [check: 3 isn't in the notes this rests on]\n[clip: Grass | ${A} | 0:30-0:36 | Prelinger Archives | public domain]\n\nThe soil went.`);
  assert.deepEqual(w.scenes[0].paragraphs[1].from, []);
  assert.throws(() => scriptToFilm({ title: "t", script: writtenScript(w, cut) }), /check: 3/);
  assert.equal(readWritten(reply({ scenes: [] }), cut), null);
});

test("something put into the script by hand goes in as what it is: a link as a clip, words as words", () => {
  const p = (t: string) => putOf(cut.passages.find((x) => x.text.includes(t))!, cut), one = (t: string) => { const c = cutPile([{ name: "x", text: t }]); return putOf(c.passages[0], c); };
  assert.equal(p("Wind over"), `[clip: Wind over bare ground | ${B} | needs permission]`);
  assert.equal(p("We never"), "We never thought it would end.");
  assert.equal(one(`The wind, from the porch: ${B} (4:10-4:20)`), `[clip: The wind, from the porch | ${B} | 4:10-4:20]`);
  assert.equal(one(A), `[clip: archive.org | ${A}]`);
  assert.equal(one(`Words here. [photo: x | ${A}]`), `Words here. [photo: x | ${A}]`);
});

test("ACCEPTANCE: a paste that isn't a script yet is known by rule: links in the words and rows of a table, and never a cue or a mark", () => {
  assert.equal(looseIn(`# One\n\nThe grass held.\n[clip: Grass | ${A} | 0:30]\n\nIt cost [check: how much]. He said it [laughing].`), 0);
  assert.equal(looseIn(`The grass held. ${A} 0:30\n\nWind: [here](${B})\n\nAgain ${A}.`), 2, "each link once");
  assert.equal(looseIn(`| What | Time |\n| Grass | 0:30 |\n| Wind | ${B} |`), 3, "a row with a link is counted as its link");
  const page = renderFilmNew({ title: "Dust", script: `Grass ${A}`, loose: 1 });
  assert.ok(page.includes(LOOSE_SAYS(1)) && page.includes(`formaction="/pile"`) && page.includes(LOOSE_SORT) && page.includes(`name="asis" value="1"`) && page.includes(LAY_AS_IS));
  assert.match(page, /<form method="post" action="\/film\/new" id="film-new-form"/);
  assert.ok(!renderFilmNew({ title: "Dust", script: "Grass." }).includes(LOOSE_SORT));
  const src = readFileSync(join(import.meta.dirname, "../src/index.ts"), "utf8"), made = src.slice(src.indexOf('app.post("/film/new"'), src.indexOf("createFilmFromScript(c.env.DB, user.id, input)"));
  assert.match(made, /looseIn\(input\.script\)[\s\S]*if \(notYet\) return/, "nothing is made of a paste before it is said");
});

test("a finished package in the pile is known, so nobody pays to have it sorted", () => {
  const whole = `# One\n\nThe grass held.\n[clip: Grass | ${A} | 0:30]\n\nIt went.\n[draw: Bare ground]`;
  assert.equal(finishedIn([...DOCS, { name: "f", text: whole }]), 4);
  assert.equal(finishedIn(DOCS), -1);
  assert.equal(finishedIn([{ name: "how", text: HANDOFF }]), -1, "the instructions for making one are not one");
  assert.ok(cuesIn(whole).parts.length);
});

test("the price said first is the most it can be: all that is read and all the room there is to answer", () => {
  const c = sortCost(DOCS, cut);
  assert.ok(c.about < c.most && c.most >= (SORT_ROOM * 20) / 1e6);
  assert.ok(pileCost("x".repeat(PILE_MAX), SORT_ROOM, 1e9).about <= pileCost("x".repeat(PILE_MAX), SORT_ROOM, 1e9).most);
});

const pileDb = async (docs = DOCS) => { const raw = whole(), db = fakeD1(raw) as unknown as D1Database, pid = await makePile(db, "u1", docs); return { raw, db, pid, get: async () => (await getPile(db, pid, "u1"))! }; };
const env = (db: D1Database, key: string | undefined = "sk-test") => ({ DB: db, OWN_ANTHROPIC_KEY: key }) as never;

test("ACCEPTANCE: sorted once, on the person's own key, in one call; the cost is kept; two presses are one ask and a second delivery isn't paid for", async () => {
  const { db, pid, get } = await pileDb();
  assert.deepEqual(await askPile(db, await get(), "sort"), { send: true, why: null });
  assert.equal((await askPile(db, await get(), "sort")).send, false);
  assert.ok(working(await get()) && !working(await get(), Date.now() + PILE_STALE_MS + 1));
  const calls: unknown[] = [];
  const ask = async (_e: unknown, model: { provider: string; id: string }, call: { user: string; maxTokens: number }, opts: { userKey?: string | null; billUsIfMyKeyFails?: boolean }) => { calls.push([model.provider, opts.userKey, opts.billUsIfMyKeyFails ?? false, call.maxTokens]); return { raw: reply(ANSWER) } as never; };
  assert.equal(await runPile(env(db), { userId: "u1", id: pid, work: "sort" }, ask as never), true);
  await runPile(env(db), { userId: "u1", id: pid, work: "sort" }, ask as never);
  assert.deepEqual(calls, [["anthropic", "sk-test", false, SORT_ROOM]]);
  const p = await get();
  assert.deepEqual([p.title, p.doing, p.why, Math.round(p.usd * 1000)], ["The dust", null, null, 30]);
  assert.match(scriptOfPile(p, "sort"), /^# The plough/);
  await saveScript(db, p, "sort", "Mine now.");
  assert.equal(scriptOfPile(await get(), "sort"), "Mine now.");
  assert.equal(await setDocs(db, p, []), false, "what was sorted stays what was sorted");
  assert.equal((await getPile(db, pid, "u2")), null);
  assert.equal(pileCut(p).passages.length, cut.passages.length);
  assert.deepEqual((await pilesOf(db, "u1")).map((x) => [x.state, x.things]), [["sorted", 4]]);
  await putPileAway(db, pid, "u1", true);
  assert.deepEqual([await pilesOf(db, "u1"), (await get()).title], [[], "The dust"]);
});

test("ACCEPTANCE: what goes wrong is said on the pile, with what it cost, and nothing is kept from half an answer", async () => {
  const go = async (raw: unknown, key: string | undefined = "sk-test") => { const { db, pid, get } = await pileDb(); await askPile(db, await get(), "sort"); await runPile(env(db, key), { userId: "u1", id: pid, work: "sort" }, (async () => { if (raw instanceof Error) throw raw; return { raw }; }) as never); return get(); };
  const cutOff = await go({ ...reply(ANSWER), stop_reason: "max_tokens" });
  assert.deepEqual([cutOff.why, cutOff.sorted, cutOff.usd > 0, cutOff.doing], [PILE_PROBLEMS.cut, null, true, null]);
  assert.equal((await go(reply("not it"))).why, PILE_PROBLEMS.unread);
  assert.equal((await go(reply(ANSWER), "")).why, PILE_PROBLEMS.key);
  assert.equal((await go(new ModelCallFailed({ blame: "ours", says: "secret detail", retryable: false }))).why, PILE_PROBLEMS.ours);
  assert.match((await go(new ModelCallFailed({ blame: "your_key" as never, says: "Your key was refused.", retryable: false }))).why!, /Your key was refused/);
  assert.equal((await go(new Error("fetch failed"))).why, PILE_PROBLEMS.stopped);
  const big = await pileDb([{ name: "x", text: "a ".repeat(PILE_MAX) }]);
  assert.deepEqual(await askPile(big.db, await big.get(), "sort"), { send: false, why: PILE_PROBLEMS.big });
});

test("something left out is kept and not read, and can be put back", async () => {
  const { db, get } = await pileDb();
  await setDocs(db, await get(), switchDoc(await get(), 1, true));
  assert.deepEqual([(await get()).docs.length, pileCut(await get()).passages.some((p) => p.text.includes("kept the soil"))], [4, false]);
  await setDocs(db, await get(), switchDoc(await get(), 1, false));
  assert.deepEqual((await get()).docs, DOCS);
});

test("ACCEPTANCE: a file is read or said by its name: text here, the rest by the converter, with its own headings taken off", async () => {
  const file = (name: string, text: string, size = text.length) => ({ name, size, arrayBuffer: async () => new TextEncoder().encode(text).buffer as ArrayBuffer });
  const types: string[] = [];
  const ai = { toMarkdown: async (f: { name: string; blob: Blob }, ...more: unknown[]) => (assert.equal(more.length, 0, "no options"), types.push(f.blob.type), f.name === "bad.pdf" ? { format: "error", error: "x" } : { format: "markdown", data: `# ${f.name}\n## Metadata\n- PDFFormatVersion=1.4\n\n## Contents\n### Page 1\nThe grass held.\n\n### Page 2\nIt went.` }) };
  assert.deepEqual(await readPileFile(ai, file("a.md", "# Hi\n\nThere")), { doc: { name: "a.md", text: "# Hi\n\nThere" } });
  assert.deepEqual(await readPileFile(ai, file("a.pdf", "%PDF")), { doc: { name: "a.pdf", text: "The grass held.\n\nIt went." } });
  assert.equal(unwrapped("# My own heading\n\nWords.\n\n## Contents of the box\n\nMore."), "# My own heading\n\nWords.\n\n## Contents of the box\n\nMore.");
  for (const [f, why] of [[file("bad.pdf", "x"), /bad\.pdf couldn’t be read\. Copy the words/], [file("a.png", "x"), /a\.png can’t be read here/], [file("a.txt", "x", 9e6), /a\.txt is over 8MB/], [file("e.txt", " \n"), /e\.txt has no words/]] as const) assert.match((await readPileFile(ai, f) as { problem: string }).problem, why);
  assert.deepEqual(types.slice(0, 2), ["application/pdf", "application/pdf"], "the converter is told what the file is");
  assert.equal(((await readPileFile({ toMarkdown: async () => { throw new Error("down\n\u2019x"); } }, file("a.docx", "x"))) as { why: string }).why, "down x");
  assert.match((await readPileFile({ toMarkdown: async () => { throw new Error("down"); } }, file("a.docx", "x")) as { problem: string }).problem, /couldn’t be opened just now/);
  assert.deepEqual([pasted("  "), pasted("## The plough\nx")!.name, pasted(`${A}`)!.name], [null, "The plough", "Pasted"]);
});

test("the page: the price is by the press, a finished script needs none, every group has its count, and without a key the way to add one", async () => {
  const { db, pid, get } = await pileDb(), show = async (o = {}) => renderPile({ pile: await get(), key: true, films: [], view: null, ...o });
  const before = await show();
  assert.match(before, /class="pile-cost"[^>]*>(Under a cent|About [\d¢]+) on your Claude key, and never more than \d+¢\./);
  assert.ok(before.includes("Clips.csv") && before.includes("3 links"));
  assert.ok(!before.includes("pile-whole"));
  assert.match(await show({ key: false }), /there isn’t one on your account yet[\s\S]*href="\/settings"/);
  await askPile(db, await get(), "sort");
  assert.match(await show(), /id="pile-working"/);
  await runPile(env(db), { userId: "u1", id: pid, work: "sort" }, (async () => ({ raw: reply(ANSWER) })) as never);
  const after = await show({ films: [{ id: "f1", title: "The moon" }] });
  assert.deepEqual([...after.matchAll(/data-group="(\w+)"/g)].map((m) => m[1]), ["check", "left", "clips", "sources", "notes", "same"]);
  assert.match(after, /3 passages of yours in the script, in 2 parts, with 2 clips\./);
  assert.ok(after.includes(`data-put="[clip: Wind over bare ground | ${B.replace("&", "&amp;")} | needs permission]"`));
  assert.ok(after.includes(PILE.intoGo) && after.includes("The moon") && after.includes(PILE_GROUPS.left.name));
  assert.match(renderPiles({ piles: await pilesOf(db, "u1") }), /The dust/);
});
