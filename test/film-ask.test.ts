/**
 * ASK THE FILM — a question in the film's conversation, answered with the
 * lines themselves, each with its receipt (src/film-ask.ts).
 *
 * Acceptance in the Manual's terms (section 5): ask it anything and it
 * answers with the lines themselves, timed, so you can jump straight to them;
 * it searches by meaning. And in the invariants' terms: no time from a model
 * (2), no score (3), "nothing says that" reachable and never confused with
 * "couldn't check" (4).
 *
 * THE REAL JUDGE RUNS HERE, its parse and all; only the model behind it is a
 * stand-in, reading the same prompt the model would and answering in the
 * model's own shape. So what the judge does to a model's answer — rebuilding
 * the sentence from our text, dropping anything it volunteers — is tested
 * through, not assumed.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { filmFrom, getFilmPlan, openSampleFilm, sampleFilmPlan } from "../src/film-store.ts";
import type { Find } from "../src/film-crew.ts";
import type { Moment } from "../src/library.ts";
import { askFilm, filmAnswerLead, filmPassages, rankPassages, type AskDeps, type FilmAnswer, type Passage } from "../src/film-ask.ts";
import { judge } from "../src/judge.ts";
import { embed } from "../src/embeddings.ts";
import { answer, isQuestion } from "../src/film-talk.ts";
import { filmTalk, sayToFilm } from "../src/film-talk-store.ts";
import { renderFilm } from "../src/ui/pages/film.ts";
import { renderSource } from "../src/ui/pages/source.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

const plan = sampleFilmPlan();
const film = filmFrom(plan, {});
const NONE: ReadonlySet<string> = new Set();
const lineOf = (sid: string, i: number) => film.sections.find((s) => s.id === sid)!.blocks[i];

/* A line of the sample script, said in the film, and where. */
const SAID = film.sections.flatMap((s) => s.blocks.map((b, i) => ({ s, b, i }))).filter((x) => x.b.sound.mode === "vo" && x.b.sound.text.length > 40);
const PICK = SAID[3];

const FIND: Find = { ref: { section: "s5", i: 0 }, ledgerId: "led1", at: 5, url: "https://www.youtube.com/watch?v=abc", title: "Man in Space (1955)", channel: "Archive channel", quote: "Here is the rocket that will carry men to the moon.", startS: 192.4 };
const MOMENT = { id: "c1", start_ms: 65_000, end_ms: 66_000, quote: "I kept thinking about the rent that month.", source_title: "Tuesday", source_id: "s1" } as Moment;

/**
 * The model behind the judge, reading its prompt: for each moment whose
 * sentences contain `has`, the verdict given. And for an embedding, a vector
 * where words in the same `sense` land together — so "money" and "rent" are
 * near, as meaning makes them.
 */
function model(verdicts: Array<{ has: string; verdict: string; sentence?: number; why?: string; extra?: Record<string, unknown> }>, opts: { failJudge?: boolean; noEmbed?: boolean } = {}) {
  const SENSES = [["money", "rent", "pricing", "budget", "dollars", "spending"], ["rocket", "launch", "moon"], ["television", "tv", "broadcast", "episodes"]];
  const vec = (t: string) => SENSES.map((ws) => ws.reduce((n, w) => n + (t.toLowerCase().includes(w) ? 1 : 0), 0) + 0.01);
  return {
    AI: {
      run: async (_m: string, input: Record<string, unknown>) => {
        if (Array.isArray(input.text)) return opts.noEmbed ? {} : { data: (input.text as string[]).map(vec) };
        if (opts.failJudge) throw new Error("provider down");
        const user = String((input.messages as Array<{ role: string; content: string }>).find((m) => m.role === "user")!.content);
        const blocks = user.split(/\n(?=m\d+:)/).slice(1);
        const judgements = blocks.flatMap((b) => {
          const id = b.split(":")[0];
          const v = verdicts.find((x) => b.includes(x.has));
          return v ? [{ moment: id, verdict: v.verdict, sentence: v.sentence ?? 1, why: v.why ?? "It says so.", ...v.extra }] : [{ moment: id, verdict: "unrelated", sentence: 0, why: "" }];
        });
        return { judgements };
      },
    },
  } as never;
}

const deps = (moments: Moment[] = [MOMENT], how: "meaning" | "words" | "recent" = "meaning"): AskDeps => ({ embed, judge, material: async () => ({ moments, how }) });

test("the film's lines and Scout's finds, each with where it is", () => {
  const ps = filmPassages(film, [FIND]);
  const p = ps.find((x) => x.id === `line:${PICK.s.id}:${PICK.i}`)!;
  assert.deepEqual(p, { id: `line:${PICK.s.id}:${PICK.i}`, quote: PICK.b.sound.text, receipt: { kind: "film", section: PICK.s.id, sceneTitle: PICK.s.title, shot: PICK.i + 1, atS: PICK.b.startS } });
  assert.deepEqual(ps.find((x) => x.id === "find:led1")!.receipt, { kind: "find", section: "s5", sceneTitle: "The man who wrote the dream", shot: 1, url: FIND.url, source: "Man in Space (1955) · Archive channel", atS: 192.4 });
  /* Only things said: a breath or a silence has no words, and a shot "in
     their words" has only a description of them until Scout finds them. */
  assert.ok(ps.every((x) => x.quote.length > 0));
  const modes = new Set(ps.filter((x) => x.id.startsWith("line:")).map((x) => lineOf(x.id.split(":")[1], Number(x.id.split(":")[2])).sound.mode));
  assert.deepEqual([...modes], ["vo"]);
  assert.ok(film.sections.some((s) => s.blocks.some((b) => b.sound.mode === "sync" && b.sound.text)), "the sample does have descriptions in their place");
});

test("found by words and by meaning, both, fused by rank", () => {
  const ps: Passage[] = [
    { id: "a", quote: "The budget was cut in half that year.", receipt: { kind: "film", section: "s9", sceneTitle: "The cuts", shot: 1, atS: 900 } },
    { id: "b", quote: "Three astronauts died on the pad.", receipt: { kind: "film", section: "s7", sceneTitle: "The fire", shot: 4, atS: 700 } },
    { id: "c", quote: "Money was never the problem, said the engineer.", receipt: { kind: "film", section: "s6", sceneTitle: "The engineers’ view", shot: 2, atS: 600 } },
  ];
  /* Words alone: only what says the word. */
  assert.deepEqual(rankPassages("money", ps, null).map((p) => p.id), ["c"]);
  /* With meaning: the budget line too, which never says "money". */
  const vec = (t: string) => [/(money|budget)/i.test(t) ? 1 : 0.01, /(died|astronaut)/i.test(t) ? 1 : 0.01];
  const got = rankPassages("money", ps, ["money", ...ps.map((p) => p.quote)].map(vec)).map((p) => p.id);
  assert.equal(got[0], "c", "in both lists, so first");
  assert.ok(got.includes("a"), "meaning reaches what words miss");
  assert.equal(rankPassages("money", ps, ["money", ...ps.map((p) => p.quote)].map(vec), 1).length, 1);
});

test("ACCEPTANCE: a question answered with the lines, each with its receipt — and no time from the model", async () => {
  const q = "What did we say about the rocket and the money?";
  const a = await askFilm(
    model([
      { has: PICK.b.sound.text.split(/(?<=[.!?])\s+/)[0], verdict: "backs", why: "It is said in the film.", extra: { atS: 1, at: "0:01", startS: 9999 } },
      { has: "Here is the rocket", verdict: "backs", why: "The source says it." },
      { has: "rent", verdict: "related", why: "On money, not the rocket." },
    ]),
    "u1",
    film,
    [FIND],
    `${q} ${PICK.b.sound.text.slice(0, 40)}`,
    deps(),
  );
  assert.equal(a.unchecked, false);
  const film1 = a.lines.find((l) => l.receipt.kind === "film")!;
  assert.ok(film1, "a line of the video");
  assert.deepEqual(film1.receipt, { kind: "film", section: PICK.s.id, sceneTitle: PICK.s.title, shot: PICK.i + 1, atS: PICK.b.startS }, "the time is the video's own, whatever the model volunteered");
  assert.ok(PICK.b.sound.text.includes(film1.line!), "the sentence is rebuilt from our own text");
  const find = a.lines.find((l) => l.receipt.kind === "find")!;
  assert.deepEqual(find.receipt, { kind: "find", section: "s5", sceneTitle: "The man who wrote the dream", shot: 1, url: FIND.url, source: "Man in Space (1955) · Archive channel", atS: 192.4 });
  assert.deepEqual(a.nearby.map((l) => l.receipt), [{ kind: "footage", sourceId: "s1", sourceTitle: "Tuesday", atMs: 65_000 }], "what is only near is kept apart");
  assert.equal(filmAnswerLead(a), "2 lines say it.");
});

test("nothing says it, nearest things, couldn't check: four answers that never collapse into one", async () => {
  /* Nothing backs it, something is near. */
  const near = await askFilm(model([{ has: "rent", verdict: "related" }]), "u1", film, [], "what did we pay for the studio?", deps());
  assert.deepEqual([near.lines.length, near.nearby.length > 0, near.unchecked], [0, true, false]);
  assert.equal(filmAnswerLead(near), "Nothing in the video or your footage says that. These are the nearest things to it.");

  /* The judge can't be reached: "couldn't check", never "nothing says that". */
  const down = await askFilm(model([], { failJudge: true }), "u1", film, [], "what did we say about the rocket?", deps());
  assert.equal(down.unchecked, true);
  assert.equal(down.lines.length, 0);
  assert.equal(filmAnswerLead(down), "Found these, but couldn’t check them against the question.");
  assert.equal(filmAnswerLead({ question: "x", lines: [], nearby: [], unchecked: true }), "Couldn’t check the video or your footage just now.");

  /* Nothing to read at all: an empty film and an empty library. */
  const empty = filmFrom({ ...plan, sections: plan.sections.map((s) => ({ ...s, blocks: s.blocks.map((b) => ({ ...b, sound: { ...b.sound, mode: "silence" as const, text: "" } })) })) }, {});
  const none = await askFilm(model([]), "u1", empty, [], "what did we say about the rocket?", deps([], "words"));
  assert.deepEqual(none, { question: "what did we say about the rocket?", lines: [], nearby: [], unchecked: false });
  assert.equal(filmAnswerLead(none), "Nothing in the video or your footage is about that.");

  /* The library's "most recent" fallback is never an answer. */
  let judged = 0;
  const counting: AskDeps = { ...deps([MOMENT], "recent"), judge: async (...args) => { judged += 1; return judge(...args); } };
  const recent = await askFilm(model([{ has: "rent", verdict: "backs" }]), "u1", empty, [], "what about the rent?", counting);
  assert.equal(recent.lines.length, 0);
  assert.equal(judged, 0, "nothing was asked of the judge about moments that only came back for being recent");

  /* No embedder: words alone, and still an answer. */
  const words = await askFilm(model([{ has: "Here is the rocket", verdict: "backs" }], { noEmbed: true }), "u1", film, [FIND], "Here is the rocket", deps([]));
  assert.equal(words.lines.length, 1);
});

test("in the conversation: a question is asked, the lines kept with the answer, the receipts on the page", async () => {
  /* What is a question, and what is a note. */
  for (const t of ["What did we say about money?", "where is the launch", "did we mention the fire?", "Is the budget line in act three"]) assert.ok(isQuestion(t), t);
  for (const t of ["Hold the hatch shot longer here", "The film needs a quieter mix than the trailer"]) assert.ok(!isQuestion(t), t);
  assert.equal(answer(film, plan.targetS, "What did we say about money?", "s3", NONE, 2).ask, true);
  assert.equal(answer(film, plan.targetS, "What does this scene need?", "s3", NONE, 2).ask, false, "a question the video answers by counting stays counted");
  assert.equal(answer(film, plan.targetS, "How much is left to record?", null, NONE, 2).ask, false);

  const d = new DatabaseSync(":memory:");
  schema(d);
  const db = fakeD1(d) as unknown as D1Database;
  const id = await openSampleFilm(db, "u1");
  const p = (await getFilmPlan(db, id))!;
  const f = filmFrom(p, {});
  const asked: string[] = [];
  const got: FilmAnswer = {
    question: "x",
    lines: [
      { line: "Here is the rocket that will carry men to the moon.", quote: FIND.quote, why: "The source says it.", receipt: { kind: "find", section: "s5", sceneTitle: "The man who wrote the dream", shot: 1, url: FIND.url, source: "Man in Space (1955) · Archive channel", atS: 192.4 } },
      { line: PICK.b.sound.text, quote: PICK.b.sound.text, why: null, receipt: { kind: "film", section: PICK.s.id, sceneTitle: PICK.s.title, shot: PICK.i + 1, atS: PICK.b.startS } },
    ],
    nearby: [{ line: null, quote: MOMENT.quote, why: "On money.", receipt: { kind: "footage", sourceId: "s1", sourceTitle: "Tuesday", atMs: 65_000 } }],
    unchecked: false,
  };
  const ctx = { film: f, targetS: p.targetS, ceilingUsd: 2, busy: NONE, ask: async (q: string) => { asked.push(q); return got; } };
  await sayToFilm(db, id, ctx, "What did we say about the rocket?", "s3", 1000);
  assert.deepEqual(asked, ["What did we say about the rocket?"]);
  const talk = await filmTalk(db, id);
  assert.deepEqual(talk.map((m) => [m.who, m.text, m.pinned]), [["you", "What did we say about the rocket?", false], ["story", "2 lines say it.", false]]);
  assert.deepEqual(talk[1].answer, { lines: got.lines, nearby: got.nearby });
  assert.equal((await sayToFilm(db, id, ctx, "What does this scene need?", null, 2000)).go, null);
  assert.deepEqual(asked.length, 2, "with no scene open, the scene question is asked of the video rather than pinned");

  /* A question asked with no way to ask it is "couldn't check", never "nothing says that". */
  await sayToFilm(db, id, { ...ctx, ask: undefined }, "Did we say when the fire was?", null, 3000);
  assert.equal((await filmTalk(db, id)).at(-1)!.text, "Couldn’t check the video or your footage just now.");
  await sayToFilm(db, id, { ...ctx, ask: async () => { throw new Error("down"); } }, "Did we say when the fire was?", null, 4000);
  assert.equal((await filmTalk(db, id)).at(-1)!.text, "Couldn’t check the video or your footage just now.");

  /* On the page: the answering sentence lit, and each line linked where it can be heard. */
  const page = renderFilm({ projectId: id, title: "t", plan: p, rules: [], talk: await filmTalk(db, id), scope: null });
  assert.match(page, new RegExp(`href="https://www.youtube.com/watch\\?v=abc&amp;t=192s" target="_blank"`), "the find opens at its moment");
  assert.match(page, new RegExp(`href="/p/${id}/film\\?scene=${PICK.s.id}#talk"`), "the video's line opens its scene");
  assert.match(page, /href="\/sources\/s1\?t=65"/, "your footage opens at its time");
  assert.match(page, /In the video · <span data-content>“[^”]+”, shot \d+ · \d+:\d\d<\/span>/);
  assert.match(page, /Open it at <span data-content>3:12<\/span>/);
  assert.match(page, /Also on the subject/);
  assert.match(page, /<span style="color:#ECECF1">Here is the rocket that will carry men to the moon\.<\/span>/);
});

test("a footage line lands where it was said: the source page starts at the time, and the room's Ask links there too", () => {
  const src = { id: "s1", title: "Tuesday", r2_key: "u1/s1.mp4", transcript_state: "ready", created_at: 1 } as never;
  assert.match(renderSource({ source: src, segments: [], job: null, edits: [], atS: 65 } as never), /src="\/media\/u1\/s1\.mp4#t=65"/);
  assert.doesNotMatch(renderSource({ source: src, segments: [], job: null, edits: [] } as never), /#t=/);
  /* The room's Ask used to link to /source/:id, a route that doesn't exist. */
  const client = readFileSync(join(import.meta.dirname, "..", "src", "ui", "client.ts"), "utf8");
  const index = readFileSync(join(import.meta.dirname, "..", "src", "index.ts"), "utf8");
  assert.match(client, /const href = "\/sources\/" \+ encodeURIComponent\(l\.sourceId\) \+ "\?t=" \+/);
  assert.match(index, /app\.get\("\/sources\/:id", async/);
  assert.doesNotMatch(client, /"\/source\/"/);
});
