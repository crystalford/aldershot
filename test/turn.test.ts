/**
 * YOUR TURN (src/turn.ts, src/turn-store.ts, decision 214).
 *
 * In the person's terms: Claude asks me something with a choice or two, I
 * press one, and it is done there and then; or I press Decide for me and get
 * the one it would have picked; or I say something else and it hears about
 * it. What the checks found is asked the same way, and what I leave as it is
 * I'm not asked about again. Anything I pressed can be undone.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { connectServer } from "../src/connect-tools.ts";
import { filmNow, getFilmPlan } from "../src/film-store.ts";
import { filmScript } from "../src/film-write.ts";
import { getProject } from "../src/projects.ts";
import { shotsNow } from "../src/film-player.ts";
import { PICTURE_CHECKS, pictureLints, type PictureCheck, type PictureFinding } from "../src/film-picture-lints.ts";
import { answersFor, answerSays, answerTurn, leftIn, questionsNow, settledKeys, turnsWaiting, unanswer } from "../src/turn-store.ts";
import { bestOf, checkQuestions, EACH_MOST, fixFor, keyer, LEAVE, readOptions, type TurnQuestion } from "../src/turn.ts";
import { renderTurn, turnCount, type TurnData } from "../src/ui/pages/turn.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

const SITE = "https://aldershot.io", U = "https://archive.org/details/plow";
const SCRIPT = `# The plough\n\nThe grass held the soil.\n[clip: Grass | ${U} | 0:30-0:36 | Prelinger | public domain]\n[closer: soil]\n\nThen the ploughs came.\n[clip: Ploughs | ${U} | 0:40-0:46 | Prelinger | public domain]\n\n# After\n\nSome of them went west.`;
async function world() {
  const raw = new DatabaseSync(":memory:");
  realSchema(raw);
  raw.exec("PRAGMA foreign_keys = OFF");
  const db = fakeD1(raw) as unknown as D1Database, s = connectServer(db, "u1", "g1", SITE);
  await s.call("start_film", { title: "The plough", script: SCRIPT });
  const id = (raw.prepare("SELECT project_id AS id FROM film_plans").get() as { id: string }).id, project = (await getProject(db, id, "u1"))!;
  const now = async () => filmNow(db, id, (await getFilmPlan(db, id))!), script = async () => filmScript(await now());
  const qs = async (f: PictureFinding[] = []) => questionsNow(db, id, await now(), f, (await settledKeys(db, id)).asked);
  const said = (r: any) => r.content[0].text as string;
  return { raw, db, s, id, project, now, script, qs, said };
}
const west = { shot: 3, starts: "Some of them", text: "Some of them went west, and some stayed." };
const ask = { question: "How should it end?", why: "The last line is short.", shots: [3], options: [{ label: "Add who stayed", recommended: true, changes: [west] }, { label: "End on the ploughs", says: "Move it to the front." }, { label: "Leave it", leave: true }] };

test("ACCEPTANCE: Claude asks, a choice pressed is on the film at once, it is told, and it can be undone", async () => {
  const w = await world(), was = await w.script();
  assert.match(w.said(await w.s.call("ask_person", { film_id: w.id, ...ask })), /\/p\/.+\/turn/);
  assert.equal(await w.script(), was, "asking changes nothing");
  assert.deepEqual([...await turnsWaiting(w.db, "u1")], [w.id]);
  const [q] = await w.qs();
  assert.deepEqual([q.ask, q.refs, q.options.map((o) => o.label)], ["How should it end?", ["s2:0"], ["Add who stayed", "End on the ploughs", "Leave it"]]);
  const a = (await answerTurn(w.db, w.project, q, { pick: 0 }))!;
  assert.ok(a.did);
  assert.match(await w.script(), /went west, and some stayed\./);
  assert.match((await answerSays(w.db, w.id, a.id))!.says, /^“Add who stayed”: done/);
  assert.deepEqual([(await w.qs()).length, (await turnsWaiting(w.db, "u1")).size], [0, 0]);
  assert.match(w.said(await w.s.call("get_film", { film_id: w.id })), /answered 1 question you haven't read/);
  assert.match(w.said(await w.s.call("read_answers", { film_id: w.id })), /chose “Add who stayed”\. It is done\./);
  assert.equal(await answerTurn(w.db, w.project, q, { pick: 1 }), null, "answered once");
  assert.equal(await unanswer(w.db, w.id, a.id), "done");
  assert.equal(await w.script(), was);
  assert.equal((await w.qs()).length, 1, "and it is asked again");
});

test("ACCEPTANCE: Decide for me is the recommended one; one with nothing it can do here, and something said instead, wait for Claude until it says they are dealt with", async () => {
  const w = await world();
  await w.s.call("ask_person", { film_id: w.id, ...ask, options: [ask.options[2], ask.options[0]] });
  await answerTurn(w.db, w.project, (await w.qs())[0], { pick: "decide" });
  assert.match(await w.script(), /some stayed/, "the recommended one is second, and it is what was done");
  await w.s.call("read_answers", { film_id: w.id, done: (await answersFor(w.db, w.id)).map((x) => x.id) });

  await w.s.call("ask_person", { film_id: w.id, ...ask, options: [{ label: "End on the ploughs", recommended: true }, { label: "Leave it", leave: true }] });
  const a = (await answerTurn(w.db, w.project, (await w.qs())[0], { pick: "decide" }))!;
  assert.equal(a.did, false);
  assert.match((await answerSays(w.db, w.id, a.id))!.says, /kept for Claude/);
  await w.s.call("ask_person", { film_id: w.id, ...ask, options: [{ label: "End on the ploughs", recommended: true }, { label: "Leave it", leave: true }] });
  assert.equal(await answerTurn(w.db, w.project, (await w.qs())[0], { pick: null, say: "  " }), null, "nothing said is no answer");
  await answerTurn(w.db, w.project, (await w.qs())[0], { pick: null, say: "End on the empty road" });
  const told = w.said(await w.s.call("read_answers", { film_id: w.id }));
  assert.match(told, /chose “End on the ploughs”\. It isn't on the film yet\.\n  About:\n  Some of them went west/);
  assert.match(told, /said: “End on the empty road”/);
  const after = w.said(await w.s.call("read_answers", { film_id: w.id, done: (await answersFor(w.db, w.id)).map((x) => x.id) }));
  assert.match(after, /2 answers marked as dealt with\.\nThere are no answers waiting/);
});

test("a choice is made on the shot it was asked about wherever that is now; where the shot has changed nothing is touched and Claude hears what was chosen; an answer isn't undone over newer work", async () => {
  const w = await world();
  await w.s.call("ask_person", { film_id: w.id, ...ask });
  await w.s.call("change_shot", { film_id: w.id, shot: 1, starts: "The grass", text: "For years nothing moved.\n\nThe grass held the soil." });
  const a = (await answerTurn(w.db, w.project, (await w.qs())[0], { pick: 0 }))!;
  assert.ok(a.did && /some stayed/.test(await w.script()), "it is shot 4 now");
  await w.s.call("change_shot", { film_id: w.id, shot: 1, starts: "For years", text: "For ages nothing moved." });
  const was = await w.script();
  assert.equal(await unanswer(w.db, w.id, a.id), "moved");
  assert.equal(await w.script(), was);

  await w.s.call("ask_person", { film_id: w.id, ...ask, options: [{ label: "Shorter", recommended: true, changes: [{ shot: 4, starts: "Some of them", text: "Some left." }] }, { label: "Leave it", leave: true }] });
  await w.s.call("ask_person", { film_id: w.id, ...ask, options: [{ label: "Both", recommended: true, changes: [{ shot: 2, starts: "The grass", text: "Grass held it." }, { shot: 4, starts: "Some of them", text: "Some left." }] }, { label: "Leave it", leave: true }] });
  await w.s.call("change_shot", { film_id: w.id, shot: 4, starts: "Some of them", text: "A few of them went." });
  const b = (await answerTurn(w.db, w.project, (await w.qs())[0], { pick: 0 }))!;
  assert.equal(b.did, false);
  assert.match(await w.script(), /A few of them went\./);
  const c = (await answerTurn(w.db, w.project, (await w.qs())[0], { pick: 0 }))!;
  assert.ok(!c.did && /The grass held the soil\./.test(await w.script()), "one of its two shots has changed, so neither is touched");
  assert.ok((await answersFor(w.db, w.id)).some((x) => x.id === b.id && !x.done));
});

test("ACCEPTANCE: what a chat asks is held to: two or three real choices, one recommended, changes that can be made on shots that are there; and only on its own person's film", async () => {
  const w = await world(), o = ask.options, bad: Array<Record<string, unknown>> = [
    { options: [o[0]] }, { options: [o[0], o[1], o[2], { label: "Four" }] }, { options: [{ label: "A" }, { label: "B" }] }, { options: [{ label: "A", recommended: true }, { label: "B", recommended: true }] },
    { options: [{ label: "A", recommended: true }, { label: "a" }] }, { options: [{ label: "Decide for me", recommended: true }, { label: "B" }] }, { options: [{ label: "", recommended: true }, { label: "B" }] },
    { question: "" }, { question: "x".repeat(161) }, { options: [{ label: "A", recommended: true, changes: [{ ...west, shot: 9 }] }, o[2]] }, { options: [{ label: "A", recommended: true, changes: [{ ...west, starts: "The grass" }] }, o[2]] },
    { options: [{ label: "A", recommended: true, changes: [{ ...west, text: "Gone.\n[finish: sepia]" }] }, o[2]] }, { options: [{ label: "A", recommended: true, changes: [{ ...west, text: "See https://example.com/a for it" }] }, o[2]] },
  ];
  for (const b of bad) assert.ok((await w.s.call("ask_person", { film_id: w.id, ...ask, ...b })).isError, JSON.stringify(b));
  const other = connectServer(w.db, "u2", "g2", SITE);
  for (const t of ["ask_person", "read_answers"]) assert.ok((await other.call(t, { film_id: w.id, ...ask })).isError, t);
  assert.equal((await w.qs()).length, 0);
  for (let i = 0; i < 8; i++) assert.ok(!(await w.s.call("ask_person", { film_id: w.id, ...ask })).isError);
  assert.match(w.said(await w.s.call("ask_person", { film_id: w.id, ...ask })), /8 questions are waiting already/);
});

const finding = (kind: PictureCheck, refs: string[], note = "9 seconds"): PictureFinding => ({ kind, name: PICTURE_CHECKS[kind], text: "", items: refs.map((ref) => ({ ref, startS: 0, label: "", note })) });

test("ACCEPTANCE: what the checks found is asked, with a fix that works here first; left as it is, it isn't asked or found again until the shot changes", async () => {
  const w = await world(), f = [finding("closer", ["s1:0"], "soon after the last one"), finding("uncut", ["s1:1"])];
  const qs = await w.qs(f);
  assert.deepEqual(qs.map((q) => q.options.map((o) => o.label)), [["Take the effect off here", LEAVE], ["Cut to another clip partway through", LEAVE]]);
  const a = (await answerTurn(w.db, w.project, qs[0], { pick: "decide" }))!;
  assert.ok(a.did && !/\[closer/.test(await w.script()));
  assert.equal(await unanswer(w.db, w.id, a.id), "done");
  assert.ok(/\[closer/.test(await w.script()) && (await w.qs(f)).length === 2);

  await answerTurn(w.db, w.project, (await w.qs(f))[1], { pick: 1 });
  assert.equal((await w.qs(f)).length, 1);
  const left = async () => leftIn(await w.now(), (await settledKeys(w.db, w.id)).left);
  assert.ok((await left())("uncut", { ref: "s1:1" }) && !(await left())("uncut", { ref: "s1:0" }) && !(await left())("held", { ref: "s1:1" }));
  assert.equal((await answersFor(w.db, w.id)).length, 0, "Claude has nothing to do about it");
  const g = [finding("held", ["s2:0"], "24 seconds")];
  await answerTurn(w.db, w.project, (await w.qs(g))[0], { pick: "decide" });
  assert.ok((await w.qs(g)).length === 0 && !(await left())("held", { ref: "s2:0" }), "asked of Claude, it isn't asked again, and it is still a thing to fix");
  assert.equal((await answersFor(w.db, w.id)).length, 1);
  await w.s.call("change_shot", { film_id: w.id, shot: 2, starts: "Then the ploughs", text: "Then the big ploughs came." });
  assert.ok(!(await left())("uncut", { ref: "s1:1" }), "another line, so it is a new question");
});

test("a check with nothing it can do here isn't offered one that wouldn't work, and a crowd is one question", async () => {
  const film = await (await world()).now(), all = (Object.keys(PICTURE_CHECKS) as PictureCheck[]);
  const none = checkQuestions(all.map((k) => finding(k, ["s1:0"], "a ring")), keyer(film), () => false);
  for (const q of none) assert.ok(!q.options.some((o) => o.edit) && q.options.at(-1)!.leave && q.options.filter((o) => o.best).length === 1 && q.options.length <= 3, q.ask);
  assert.equal(checkQuestions([finding("busy", ["a:0", "a:1", "a:2"], "a ring")], keyer(film), () => true).length, 1);
  assert.equal(checkQuestions([finding("uncut", ["a:0", "a:1", "a:2", "a:3"])], keyer(film), () => true).length, EACH_MOST);
  assert.deepEqual(["a ring", "a hold", "a freeze", "in through an eye", "a line cut in"].map((n) => fixFor("busy", n)?.edit), [{ do: "undo_move", text: "ring" }, { do: "undo_move", text: "hold" }, { do: "undo_move", text: "freeze" }, { do: "undo_move", text: "through_eye" }, { do: "take_out" }]);
  assert.equal(fixFor("uncut", "9 seconds"), null);
  assert.equal(bestOf([{ label: "a" }, { label: "b", best: true }]), 1);
  assert.ok("problem" in (readOptions("x") as object));
});

test("a finding some of whose shots were left says how many there still are, and one with none left isn't there", async () => {
  const w = await world(), shots = shotsNow(await w.now()).map((s) => ({ ...s, look: "drawing", faint: false, bare: false, scene: undefined, post: undefined, montage: undefined, clip: undefined, drawing: { design: "quote", words: { a: "word ".repeat(80) } } })) as never;
  const read = (left?: Parameters<typeof pictureLints>[3]) => pictureLints(shots, new Set(), undefined, left).find((f) => f.kind === "read");
  const n = read()!.items.length;
  assert.ok(n >= 3);
  const less = read((k, x) => k === "read" && x.ref === "s1:0")!;
  assert.deepEqual([less.items.length, less.text], [n - 1, `${n - 1} are left to look at. Cut the words, or give the shot longer.`]);
  assert.equal(read((k) => k === "read"), undefined);
});

test("the page: one thing at a time, what was changed first, then what to decide, then the lines; only ways that have something; words from a film are words", async () => {
  const w = await world(), now = await w.now();
  await w.s.call("ask_person", { film_id: w.id, ...ask, question: "Is <b>this</b> right?" });
  const questions: TurnQuestion[] = await w.qs(), base: TurnData = { projectId: "p1", title: "T", film: now.film, shots: new Map(), set: null, waiting: 0, questions, on: null, working: "" };
  const set = { id: "s1", at: 1, n: 2, says: ["A", "B"], mark: "m" };
  let html = renderTurn({ ...base, set });
  assert.match(html, /Claude changed 2 things/);
  assert.ok(!html.includes("Decide for me") && !html.includes("Start recording") && html.includes("film?set=see&amp;turn=1"));
  assert.deepEqual([...html.matchAll(/turn\?on=(\w+)"/g)].map((m) => m[1]), ["watch", "decide", "record"]);
  html = renderTurn(base);
  assert.match(html, /<h1 data-content>Is &lt;b&gt;this&lt;\/b&gt; right\?/);
  assert.equal(html.match(/name="pick"/g)!.length, 4);
  assert.match(html, /name="pick" value="0" data-best>[\s\S]*?Recommended\./);
  html = renderTurn({ ...base, set, on: "record" });
  assert.match(html, /3 lines to record[\s\S]*The grass held the soil\.[\s\S]*Next: Then the ploughs came\.[\s\S]*booth\?line=s1%3A0&amp;turn=1/);
  html = renderTurn({ ...base, questions: [], on: "decide" });
  assert.match(html, /3 lines to record/, "asked for one with nothing in it, it is the next that has");
  assert.ok(!html.includes("yt-kinds"));
  assert.match(renderTurn({ ...base, questions: [], film: { ...now.film, sections: [] } }), /Nothing needs you right now/);
  assert.equal(turnCount({ set, waiting: 3, questions }), 3);
});
