/**
 * A LINE FOR A SPACE TO CAMERA, AND THE GATES IT HAS TO PASS.
 *
 * Acceptance in the person's terms: on a space to camera, "Write it for me"
 * puts a line in the box that fits the space at a speaking pace and doesn't
 * repeat what the footage just said, with the reason it may stand. When
 * nothing written fits after two goes, the box is left alone and they are
 * told what kept failing. The model is never told a time and never gives one.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { FILL, gateLine, PACE_WPM, passReason, pickLine, spokenSeconds, syllables, whatFailed, wordBudget, type GateContext } from "../src/line-gates.ts";
import { CANDIDATES, NEEDS_YOU, readLines, saidIn, spaceFor, THREAD_LINE_SCHEMA, THREAD_MOST, threadLineSystem, threadLineUser, writeThreadLineWith, type BlockLike } from "../src/thread-line.ts";
import { renderBlockSlice } from "../src/ui/pages/cut.ts";

const FOOTAGE = ["We took the wall down on the Saturday and found the pipe behind it was lead.", "Nobody told us the kitchen had been moved once already."];
const ctx = (over: Partial<GateContext> = {}): GateContext => ({ slotS: 12, under: FOOTAGE, others: [], ...over });
const gates = (text: string, over: Partial<GateContext> = {}) => gateLine(text, ctx(over)).map((f) => f.gate);
const GOOD = "Every job in this house started with finding out what the last owner hid.";

test("the budget: nine tenths of the space at 150 words a minute, or at the pace given", () => {
  assert.equal(PACE_WPM, 150);
  assert.equal(FILL, 0.9);
  assert.equal(wordBudget(12), 27);
  assert.equal(wordBudget(2.6), 5);
  assert.equal(wordBudget(12, 120), 21);
  assert.equal(wordBudget(0), 0);
});

test("length: a word over the budget fails and says by how many; a line of long words can fail on time alone", () => {
  const words = (n: number) => Array.from({ length: n }, (_, i) => ["we", "found", "it", "there"][i % 4]).join(" ");
  assert.deepEqual(gates(words(27), { under: [] }), []);
  assert.deepEqual(gateLine(words(28), ctx({ under: [] })), [{ gate: "length", says: "too long by 1 word" }]);
  assert.deepEqual(gateLine(words(30), ctx({ under: [] })), [{ gate: "length", says: "too long by 3 words" }]);
  /* Inside the count, outside the time: 20 words of five syllables is 100 syllables, 28.6 seconds at this pace. */
  const long = Array.from({ length: 20 }, () => "unbelievability").join(" ");
  assert.deepEqual(gateLine(long, ctx({ under: [] })), [{ gate: "length", says: "too long to say in the space" }]);
  /* A slower speaker has a smaller budget. */
  assert.deepEqual(gates(words(22), { under: [], wpm: 120 }), ["length"]);
  assert.deepEqual(gates(words(21), { under: [], wpm: 120 }), []);
});

test("syllables are counted off the spelling, and a pace turns them into seconds", () => {
  assert.equal(syllables("the wall came down"), 4);
  assert.equal(syllables("kitchen"), 2);
  assert.equal(syllables("documentary"), 5);
  assert.equal(syllables("rhythm"), 1, "a word with no vowel run is still a beat");
  assert.equal(syllables("1965"), 4, "a number is said digit by digit at least");
  assert.equal(syllables(""), 0);
  /* 150 words a minute at 1.4 syllables a word is 3.5 syllables a second. */
  assert.equal(spokenSeconds("the wall came down and we saw it"), 8 / 3.5);
});

test("the picture's own words: three in a row from the footage under the line fails; two doesn't", () => {
  assert.deepEqual(gates(GOOD), []);
  const f = gateLine("That Saturday the pipe behind it turned everything over.", ctx());
  assert.deepEqual(f, [{ gate: "picture", says: "repeats the footage's own words, “the pipe behind”" }]);
  assert.deepEqual(gates("That lead pipe turned the wall down job over."), ["picture"], "“the wall down” is in the footage");
  assert.deepEqual(gates("That lead pipe turned the wall job over."), [], "two words in a row is the subject, not a quotation");
  /* Case and punctuation are not a way round it; a second moment under the line counts too. */
  assert.deepEqual(gates("Nobody. Told. Us! And that is the house."), ["picture"]);
  assert.deepEqual(gates("That Saturday the pipe behind it turned everything over.", { under: [] }), []);
});

test("openings and repeats: not the first two words of any of the last ten lines, and no four in a row from any line", () => {
  const others = ["Every job here was a surprise.", "The house had been lied about for years and years."];
  assert.deepEqual(gateLine(GOOD, ctx({ others })), [{ gate: "opening", says: "starts the way another line does, “every job”" }]);
  assert.deepEqual(gates("What the last owner hid is every job here.", { others }), []);
  assert.deepEqual(gates("It turns out the house had been lied to us about.", { others }), ["repeat"]);
  /* Eleven lines back is far enough for an opening, though never for four words in a row. */
  const far = ["Every job was one.", ...Array.from({ length: 10 }, (_, i) => `Line number ${i} says a different thing.`)];
  assert.deepEqual(gates(GOOD, { others: far }), []);
  assert.deepEqual(gates(GOOD, { others: far.slice(0, 10) }), ["opening"]);
  assert.deepEqual(gates("One.", { others: ["One."] }), [], "a one-word line has no opening to share");
});

test("teasers and nothing: the stoplist stops a line, and an empty one is its own failure", () => {
  assert.deepEqual(gateLine("Buckle up, because the wall hid more than a pipe.", ctx()), [{ gate: "teaser", says: "“Buckle up”: a promise about how exciting this will be" }]);
  assert.deepEqual(gateLine("  ", ctx()), [{ gate: "empty", says: "nothing written" }]);
  assert.deepEqual(gateLine("…", ctx()), [{ gate: "empty", says: "nothing written" }]);
  /* Every gate a line fails is said, in order. */
  assert.deepEqual(gates("Every job you won't believe, and nobody told us, the house had been lied about for.", { others: ["Every job here.", "The house had been lied about for years."] }), ["picture", "opening", "repeat", "teaser"]);
});

test("picking: the first candidate that passes, tidied, with its reason; none, and each one's failures", () => {
  const picked = pickLine(["Buckle up for the wall.", `  ${GOOD.replace(" in ", "  in ")} `, "Another line that would also have passed fine."], ctx());
  assert.deepEqual(picked, { line: GOOD, reason: "14 words, about 5.4 seconds, in a 12-second space. It repeats nothing the footage says." });
  assert.equal(passReason("One watt, heard everywhere.", ctx({ slotS: 2.6 })), "Four words, about 2.0 seconds, in a 3-second space. It repeats nothing the footage says.");
  assert.equal(passReason("Lead.", ctx()), "One word, about 0.3 seconds, in a 12-second space. It repeats nothing the footage says.");
  const none = pickLine(["Buckle up.", "Nobody told us anything."], ctx());
  assert.deepEqual(none, { failures: [[{ gate: "teaser", says: "“Buckle up”: a promise about how exciting this will be" }], [{ gate: "picture", says: "repeats the footage's own words, “nobody told us”" }]] });
  assert.deepEqual(pickLine([], ctx()), { failures: [] });
  /* What the writer is told on its second go: each thing once, the commonest first. */
  assert.deepEqual(whatFailed([[{ gate: "length", says: "too long by 3 words" }], [{ gate: "length", says: "too long by 3 words" }, { gate: "teaser", says: "a" }], [{ gate: "picture", says: "b" }]]), ["too long by 3 words", "a", "b"]);
});

test("the writer is told how many words and never a time; the genre word doesn't reach it; what's already said does", () => {
  const sys = threadLineSystem(27);
  assert.match(sys, /27 words at most/);
  assert.doesNotMatch(sys, /second|minute|\d+\s?s\b/i, "invariant 2: it directs, it is never handed a time");
  assert.match(sys, new RegExp(`Write ${CANDIDATES} different lines`));
  assert.equal(CANDIDATES, 5);
  assert.deepEqual([THREAD_LINE_SCHEMA.schema.properties.lines.minItems, THREAD_LINE_SCHEMA.schema.properties.lines.maxItems, THREAD_LINE_SCHEMA.schema.additionalProperties], [5, 5, false]);
  const input = { about: "a documentary about the kitchen", thread: "The wall", moments: FOOTAGE, ctx: ctx({ others: ["Every job here was a surprise."] }) };
  const user = threadLineUser(input);
  assert.doesNotMatch(user, /documentary/i, "invariant 10");
  assert.match(user, /about: the kitchen/);
  assert.match(user, /thread: The wall/);
  assert.ok(user.includes(`1. ${FOOTAGE[0]}\n2. ${FOOTAGE[1]}`));
  assert.ok(user.includes("- Every job here was a surprise."));
  assert.ok(!user.includes("turned down"));
  /* The second go names what failed. */
  assert.match(threadLineUser(input, ["too long by 3 words", "x"]), /turned down\. What was wrong: too long by 3 words; x\./);
  /* No thread name and nothing said yet: neither line is there to be empty. */
  const bare = threadLineUser({ ...input, about: "", thread: "", ctx: ctx() });
  assert.ok(bare.startsWith("The moments, in order:") && !bare.includes("already in the video"));
});

test("the answer is read closed: a list of strings or nothing", () => {
  assert.deepEqual(readLines('{"lines": ["a", "b"]}'), ["a", "b"]);
  assert.deepEqual(readLines({ response: { lines: ["a", " ", 3, "b"] } }), ["a", "b"]);
  assert.deepEqual(readLines('{"lines": ["1","2","3","4","5","6"]}').length, 5);
  for (const bad of ['{"line": "a"}', '{"lines": "a"}', "no", "", null, { response: "x" }]) assert.deepEqual(readLines(bad), [], JSON.stringify(bad));
});

test("the loop: first go passes; or a second go, told what failed; or it needs you; or the writer is away", async () => {
  const input = { about: "the kitchen", thread: "The wall", moments: FOOTAGE, ctx: ctx() };
  const asked: string[] = [];
  const answers = (...sets: unknown[]) => { let i = 0; return async (_s: string, user: string) => { asked.push(user); return sets[i++]; }; };
  assert.deepEqual(await writeThreadLineWith(answers({ response: { lines: ["Buckle up.", GOOD] } }), input), { line: GOOD, reason: "14 words, about 5.4 seconds, in a 12-second space. It repeats nothing the footage says.", tries: 1 });
  assert.equal(asked.length, 1);
  /* Nothing passes, then something does. The second question says what was wrong. */
  asked.length = 0;
  const second = await writeThreadLineWith(answers({ response: { lines: ["Buckle up.", "Nobody told us a thing."] } }, { response: { lines: [GOOD] } }), input);
  assert.deepEqual([("line" in second && second.line), "tries" in second && second.tries], [GOOD, 2]);
  assert.match(asked[1], /What was wrong: .*Buckle up.*nobody told us/);
  /* Twice nothing: it is the person's, with what kept failing on the last go. Never a third question. */
  asked.length = 0;
  const twice = await writeThreadLineWith(answers({ response: { lines: ["Buckle up."] } }, { response: { lines: ["Nobody told us a thing."] } }, { response: { lines: [GOOD] } }), input);
  assert.deepEqual(twice, { needsYou: ["repeats the footage's own words, “nobody told us”"] });
  assert.equal(asked.length, 2);
  /* An answer with no lines in it is the writer being away, on either go. */
  assert.deepEqual(await writeThreadLineWith(answers("sorry"), input), { unreachable: true });
  assert.deepEqual(await writeThreadLineWith(answers({ response: { lines: ["Buckle up."] } }, null), input), { unreachable: true });
  assert.equal(NEEDS_YOU, "Nothing written fitted this space, so this one is yours to write.");
});

test("a space's thread is read off the cut: what the footage says since the last space, its name, its length, and what's already said", () => {
  const INSTR = "What “The wall” adds up to — twelve seconds, you, to camera.";
  const f = (id: string, text: string, over: Partial<BlockLike> = {}): BlockLike => ({ id, origin: "footage", text, struck: false, start_ms: 0, end_ms: 4000, ...over });
  const v = (id: string, text: string, over: Partial<BlockLike> = {}): BlockLike => ({ id, origin: "voice", text, struck: false, start_ms: 0, end_ms: 0, ...over });
  const blocks = [f("b:1", "one"), v("b:v1", "Every job here was a surprise."), f("b:2", " two "), f("b:3", "three", { struck: true }), f("b:4", "four"), v("b:v2", INSTR), f("b:5", "five"), v("b:v3", "  ", { end_ms: 8000 }), v("b:v4", ""), v("b:v5", "A struck line.", { struck: true })];
  assert.deepEqual(spaceFor(blocks, "b:v2"), { moments: ["two", "four"], thread: "The wall", slotS: 12, others: ["Every job here was a surprise."] }, "struck footage isn't in the cut; a struck line isn't said");
  assert.deepEqual(spaceFor(blocks, "b:v1"), { moments: ["one"], thread: "", slotS: 12, others: ["Every job here was a surprise."] }, "its own words are among what a new line must differ from");
  assert.deepEqual(spaceFor(blocks, "b:v3"), { moments: ["five"], thread: "", slotS: 8, others: ["Every job here was a surprise."] });
  assert.deepEqual(spaceFor(blocks, "b:v4")!.moments, [], "a space straight after a space closes nothing");
  assert.equal(spaceFor(blocks, "b:2"), null, "footage is not a space");
  assert.equal(spaceFor(blocks, "nope"), null);
  /* A generated block ends a thread as a space does: what is before it was closed by something else. */
  assert.deepEqual(spaceFor([f("b:1", "one"), { ...v("b:g", "card"), origin: "generated" }, f("b:2", "two"), v("b:v", "")], "b:v")!.moments, ["two"]);
  /* A cut with no space before this one: the last eight, not the whole video. */
  const long = [...Array.from({ length: 12 }, (_, i) => f(`b:${i}`, `m${i}`)), v("b:v", "")];
  assert.deepEqual(spaceFor(long, "b:v")!.moments, ["m4", "m5", "m6", "m7", "m8", "m9", "m10", "m11"]);
  assert.equal(THREAD_MOST, 8);
  /* The engine's instruction is not something anybody says. */
  assert.deepEqual([saidIn(INSTR), saidIn(` ${INSTR} `), saidIn("  My own line. "), saidIn(null), saidIn("")], ["", "", "My own line.", "", ""]);
});

test("on the page: a space to camera can be written for, and footage can't; the route saves what it returns and nothing when it fails", () => {
  const voice = (text: string) => ({ id: "v:b1", origin: "voice", text, startMs: 0, endMs: 12000, words: [], mediaKey: null });
  const row = (b: unknown) => renderBlockSlice("p1", [b] as never, [], 0, 1);
  assert.match(row(voice("")), /<button class="blk-write"[^>]*>Write it for me<\/button>/);
  assert.match(row(voice("What “The wall” adds up to — twelve seconds, you, to camera.")), />Write it for me<\/button>/, "the instruction isn't a line yet");
  assert.match(row(voice("My own line.")), />Write another<\/button>/);
  assert.match(row(voice("")), /<div class="blk-wrote" data-content hidden/);
  const footage = { id: "b:c1", origin: "footage", text: "said", startMs: 0, endMs: 1000, words: [{ w: "said", s: 0, e: 1 }], mediaKey: null, voiceKey: null };
  assert.ok(!row(footage).includes("blk-write"));
  /* The route: every way out before the save, and the save itself. */
  const src = readFileSync(join(import.meta.dirname, "..", "src", "index.ts"), "utf8");
  const route = src.slice(src.indexOf('app.post("/api/beats/:id/write"'), src.indexOf('app.post("/api/beats/:id/tts"'));
  assert.match(route, /p\.user_id = \? AND p\.deleted_at IS NULL/, "somebody else's beat is not found");
  assert.match(route, /blocksForProject\(c\.env\.DB, project, user\.id\)[\s\S]*spaceFor\(blocks, beatId\(beat\.id\)\)/, "the cut as the page shows it");
  assert.match(route, /underAsk\(c\.env\.DB, user\.id, Date\.now\(\), payFirst\(c\.env\)\)[\s\S]*402/);
  assert.ok(route.indexOf("underAsk(c.env.DB, user.id, Date.now(), payFirst(c.env))") > 0 && route.indexOf("underAsk(c.env.DB, user.id, Date.now(), payFirst(c.env))") < route.indexOf("writeThreadLine("), "the brake is before the model");
  assert.match(route, /if \("unreachable" in out\) return c\.json\(\{ error: WRITER_AWAY \}, 503\);\s+if \("needsYou" in out\) return c\.json\(\{ error: NEEDS_YOU, failed: out\.needsYou \}, 422\);\s+await c\.env\.DB\.prepare\("UPDATE beats SET text = \? WHERE id = \?"\)\.bind\(out\.line, beat\.id\)/);
  assert.equal(route.match(/UPDATE beats/g)!.length, 1);
  /* And the client puts the words in the box, marks them saved, and says why. */
  const client = readFileSync(join(import.meta.dirname, "..", "src", "ui", "client.ts"), "utf8");
  const h = client.slice(client.indexOf('const write = e.target.closest(".blk-write");'), client.indexOf("if (tts) {"));
  assert.match(h, /"\/api\/beats\/" \+ recBox\.getAttribute\("data-beat"\) \+ "\/write"/);
  assert.match(h, /field\.value = out\.text;\s+field\.dataset\.saved = out\.text;/);
  assert.match(h, /why\.textContent = out\.reason;/);
  assert.match(h, /out\.error \+ " What kept failing: " \+ out\.failed\.join\("; "\)/);
});

test("both writers are given room for a model that thinks before it writes", async () => {
  /* Measured on the live model, 10 Dec: at 2000 every line came back cut off, at 8000 one thread in five and one film draft in three still did. */
  const { THREAD_LINE_TOKENS } = await import("../src/thread-line.ts");
  const { FILM_DRAFT_TOKENS } = await import("../src/film-draft.ts");
  assert.ok(THREAD_LINE_TOKENS >= 16000, String(THREAD_LINE_TOKENS));
  assert.ok(FILM_DRAFT_TOKENS >= 16000, String(FILM_DRAFT_TOKENS));
  const line = readFileSync(join(import.meta.dirname, "..", "src", "thread-line.ts"), "utf8");
  const draft = readFileSync(join(import.meta.dirname, "..", "src", "film-draft.ts"), "utf8");
  assert.match(line, /maxTokens: THREAD_LINE_TOKENS/);
  assert.match(draft, /maxTokens: FILM_DRAFT_TOKENS/);
});
