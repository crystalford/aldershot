/**
 * A REPLY THAT STREAMS (src/talk-stream.ts, src/film-chat.ts).
 *
 * What the conversation catches still acts the way it did, with its receipts;
 * what it doesn't catch is answered in words, as they're written. These pin
 * the three places that could quietly go wrong: the provider's stream read
 * into text (and a model's thinking kept out of it), the hand-off from the
 * conversation's own paths to the streamed one, and the page posting to it.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { deltaOf, stopOf, streamText, talkModel, sse, ANTHROPIC_TALK, CUT_SAYS, TALK_PLATFORM } from "../src/talk-stream.ts";
import { chatTurns, filmChatSystem, SCRIPT_CHARS, CAN_SAY } from "../src/film-chat.ts";
import { filmNow, getFilmPlan, openSampleFilm } from "../src/film-store.ts";
import { filmTalk, filmNotes, sayToFilm, type TalkLine } from "../src/film-talk-store.ts";
import { TALK_SCRIPT } from "../src/ui/pages/film-talk.ts";
import { REASON } from "../src/models.ts";
import type { Env } from "../src/env.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

test("text is read out of either provider's stream, and a model's thinking is not", () => {
  assert.equal(deltaOf('data: {"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"Hel"}}'), "Hel");
  assert.equal(deltaOf('data: {"type":"content_block_delta","index":0,"delta":{"type":"thinking_delta","thinking":"hmm"}}'), "");
  assert.equal(deltaOf('event: message_start'), "");
  assert.equal(deltaOf('data: {"response":"lo"}'), "lo");
  assert.equal(deltaOf('data: {"choices":[{"delta":{"content":" there"}}]}'), " there");
  assert.equal(deltaOf('data: {"choices":[{"delta":{"reasoning_content":"thinking"}}]}'), "");
  assert.equal(deltaOf("data: [DONE]"), "");
  assert.equal(deltaOf("data: {broken"), "");
});

test("Claude talks when there's a key, the person's own first; the platform's model otherwise", () => {
  assert.deepEqual(talkModel({ OWN_ANTHROPIC_KEY: "own", ANTHROPIC_API_KEY: "ours" } as never), { provider: "anthropic", id: ANTHROPIC_TALK, key: "own" });
  assert.deepEqual(talkModel({ ANTHROPIC_API_KEY: "ours" } as never), { provider: "anthropic", id: ANTHROPIC_TALK, key: "ours" });
  assert.deepEqual(talkModel({} as never), { provider: "workers-ai", id: TALK_PLATFORM });
  assert.notEqual(TALK_PLATFORM, REASON.id, "the reasoning default took 250 seconds to say one reply");
});

test("a stream cut anywhere, even mid-line, comes out as the same text in pieces", async () => {
  const wire = ['data: {"response":"The open"}', 'data: {"response":"ing is "}', 'data: {"response":"quiet."}', "data: [DONE]", ""].join("\n");
  /* Cut every 7 bytes, so lines are split across reads. */
  const bytes = new TextEncoder().encode(wire);
  const body = new ReadableStream<Uint8Array>({
    start(c) {
      for (let i = 0; i < bytes.length; i += 7) c.enqueue(bytes.slice(i, i + 7));
      c.close();
    },
  });
  let asked: Record<string, unknown> = {};
  const env = { AI: { run: async (_m: string, input: Record<string, unknown>) => ((asked = input), body) } } as unknown as Env;
  const { pieces } = await streamText(env, "be brief", [{ role: "user", content: "hi" }]);
  const got: string[] = [];
  for await (const p of pieces) got.push(p);
  assert.deepEqual(got, ["The open", "ing is ", "quiet."]);
  assert.equal(asked.stream, true);
  assert.equal(asked.reasoning_effort, "low", "thinking kept low, so the reply starts at once");
  assert.deepEqual((asked.messages as Array<{ role: string }>).map((m) => m.role), ["system", "user"]);
  assert.equal(sse({ t: "a\nb" }), 'data: {"t":"a\\nb"}\n\n', "a newline inside a piece can't end the event");
});

test("a reply that ran out of budget says so at the end, from either provider", async () => {
  assert.equal(stopOf('data: {"type":"message_delta","delta":{"stop_reason":"max_tokens"}}'), true);
  assert.equal(stopOf('data: {"type":"message_delta","delta":{"stop_reason":"end_turn"}}'), false);
  assert.equal(stopOf('data: {"choices":[{"delta":{},"finish_reason":"length"}]}'), true);
  assert.equal(stopOf('data: {"choices":[{"delta":{},"finish_reason":"stop"}]}'), false);
  const run = async (wire: string) => {
    const env = { AI: { run: async () => new Response(wire).body } } as unknown as Env;
    const got: string[] = [];
    for await (const p of (await streamText(env, "s", [{ role: "user", content: "hi" }])).pieces) got.push(p);
    return got;
  };
  assert.deepEqual(await run('data: {"choices":[{"delta":{"content":"The open"}}]}\ndata: {"choices":[{"delta":{},"finish_reason":"length"}]}\ndata: [DONE]\n'), ["The open", CUT_SAYS]);
  assert.deepEqual(await run('data: {"choices":[{"delta":{"content":"Done."},"finish_reason":"stop"}]}\n'), ["Done."]);
});

test("a stream that goes quiet is called stopped rather than left hanging", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const body = new ReadableStream<Uint8Array>({ start(c) { c.enqueue(new TextEncoder().encode('data: {"response":"The"}\n')); } });
  const env = { AI: { run: async () => body } } as unknown as Env;
  const it = (await streamText(env, "s", [{ role: "user", content: "hi" }])).pieces[Symbol.asyncIterator]();
  assert.equal((await it.next()).value, "The");
  const next = it.next();
  await Promise.resolve();
  t.mock.timers.tick(30_001);
  await assert.rejects(next, /went quiet/);
});

test("a stream that isn't one fails loudly instead of answering nothing", async () => {
  const env = { AI: { run: async () => ({ response: "not a stream" }) } } as unknown as Env;
  await assert.rejects(streamText(env, "s", [{ role: "user", content: "hi" }]), /no stream/);
});

const fresh = async () => {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  const db = fakeD1(raw) as unknown as D1Database;
  const id = await openSampleFilm(db, "u1");
  const p = (await getFilmPlan(db, id))!;
  const now = await filmNow(db, id, p);
  return { db, id, p, now, ctx: { film: now.film, targetS: p.targetS, ceilingUsd: 2, busy: now.busy, defer: true } };
};

test("what nothing catches is handed back to be answered in words, and nothing is written until it is", async () => {
  const { db, id, ctx } = await fresh();
  const before = (await filmTalk(db, id)).length;
  const out = await sayToFilm(db, id, ctx, "greag", null, 1000);
  assert.deepEqual(out.chat, { text: "greag", about: null, pin: false });
  assert.equal(out.go, null);
  assert.equal((await filmTalk(db, id)).length, before, "the streamed reply writes the exchange, once, when it has one");

  /* A remark is still a remark: handed back with the note it would be kept as. */
  const remark = await sayToFilm(db, id, ctx, "The film needs a quieter mix than the trailer", null, 2000);
  assert.equal(remark.chat?.pin, true);

  /* What the conversation catches acts as it did: a rule switches, and nothing is handed back. */
  const rule = await sayToFilm(db, id, ctx, "captions on", null, 3000);
  assert.equal(rule.chat, undefined);
  assert.ok((await filmTalk(db, id)).some((l) => l.who === "you" && l.text === "captions on"));

  /* A question about the footage keeps its own path, with its receipts. */
  let asked = "";
  const q = await sayToFilm(db, id, { ...ctx, ask: async (t: string) => ((asked = t), { question: t, lines: [], nearby: [], unchecked: 0 } as never) }, "Did we say when the fire was?", null, 4000);
  assert.equal(q.chat, undefined);
  assert.equal(asked, "Did we say when the fire was?");

  /* Read by the router as wanting to talk it over, or as a remark: answered in words, the remark still kept as a note. */
  const routed = (intent: string) => ({ ...ctx, route: async () => ({ intent, rule: null, on: null, scene: "s3" }) as never });
  const talk = await sayToFilm(db, id, routed("talk"), "honestly not sure the opening works, what do you reckon", null, 4500);
  assert.deepEqual(talk.chat, { text: "honestly not sure the opening works, what do you reckon", about: "s3", pin: false });
  const note = await sayToFilm(db, id, routed("note"), "check the music rights later", null, 4600);
  assert.equal(note.chat?.pin, true);
  /* Routed to an action, it acts as it did. */
  assert.equal((await sayToFilm(db, id, routed("voice_left"), "zorp the blat", null, 4700)).chat, undefined);

  /* Without defer, the old answer stands (the no-script form still works). */
  const old = await sayToFilm(db, id, { ...ctx, defer: false }, "greag", null, 5000);
  assert.equal(old.chat, undefined);
  assert.deepEqual(await filmNotes(db, id), []);
});

test("it is told the film as it stands, and the words that act here", async () => {
  const { p, now } = await fresh();
  const s = filmChatSystem({ title: "The beep", claim: p.claim, film: now.film, made: 3, shots: 9 });
  for (const sec of now.film.sections) assert.ok(s.includes(sec.title), `the scene “${sec.title}” is in what it's told`);
  assert.ok(s.includes("3 of 9 shots are made"));
  for (const c of CAN_SAY) assert.ok(s.includes(c));
  assert.match(s, /doesn't change the video: an edit is done when it is said as one/);

  /* A long film is cut, and says how many scenes it didn't show. */
  const long = { ...now.film, sections: Array.from({ length: 200 }, (_, i) => ({ ...now.film.sections[0], n: i + 1, title: `Scene ${i + 1}` })) };
  const cut = filmChatSystem({ title: "t", claim: "", film: long as never, made: 0, shots: 0 });
  assert.ok(cut.length < SCRIPT_CHARS + 3000, `${cut.length} characters`);
  assert.match(cut, /… and \d+ more scenes\./);
});

test("the conversation so far is turns that alternate and start with theirs", () => {
  const l = (who: "you" | "story", text: string) => ({ id: text, who, text, scene: null, pinned: false, offer: null, done: null, at: 0 }) as unknown as TalkLine;
  const turns = chatTurns([l("story", "Welcome."), l("you", "a"), l("you", "b"), l("story", "c"), l("story", "")], "d");
  assert.deepEqual(turns, [
    { role: "user", content: "a\n\nb" },
    { role: "assistant", content: "c" },
    { role: "user", content: "d" },
  ]);
});

test("the box posts to the streamed conversation; the offers and suggestions keep theirs", () => {
  assert.match(TALK_SCRIPT, /if \(f === form\) await chat\(body, dots, said\);/);
  assert.match(TALK_SCRIPT, /"\/chat"/);
  assert.match(TALK_SCRIPT, /res\.body\.getReader\(\)/);
  assert.match(TALK_SCRIPT, /text\/event-stream/);
  /* A template literal eats backslashes: the script must parse as it reaches the page. */
  const body = TALK_SCRIPT.replace(/^<script type="module">/, "").replace(/<\/script>\s*$/, "");
  assert.doesNotThrow(() => new Function(`return async () => {${body}}`));
});
