/**
 * A FILM READ BY A VOICE (src/film-voiced.ts, src/voice-makers.ts, decision
 * 199), with a stand-in for the voice: nothing here is asked of a maker.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { connectServer } from "../src/connect-tools.ts";
import { askRead, costToRead, everyLine, hearWord, leftToRead, linesToRead, namesIn, putBackMine, READ_FOR_MS, readerOf, refOf, runRead, saysOf, setReader, setSay, spokenAs } from "../src/film-voiced.ts";
import { addFilmTake } from "../src/film-takes.ts";
import { filmNow, getFilmPlan } from "../src/film-store.ts";
import { checkElevenLabs, saveServiceKey } from "../src/service-keys.ts";
import { AURA, ELEVEN_SAYS, elevenVoices, speak, VoiceError } from "../src/voice-makers.ts";
import { renderRead } from "../src/ui/pages/film-voiced.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

const KEY = "sk_0123456789abcdef0123456789abcdef0123456789abcdef";
const SCRIPT = `# One

Dalhart had no rain that year.

Nobody asked Tom Coble about it.

Coble's neighbours left for California.`;

async function world(plan = "studio") {
  const raw = new DatabaseSync(":memory:"); realSchema(raw); raw.exec("PRAGMA foreign_keys = OFF");
  const db = fakeD1(raw) as unknown as D1Database;
  raw.prepare("INSERT INTO v2_users (id, email, plan, is_owner, created_at) VALUES ('ann', 'ann@example.invalid', ?, 0, 1)").run(plan);
  const chat = connectServer(db, "ann", "grant", "https://aldershot.io", null, null, undefined, async () => {});
  const r = await chat.call("start_film", { title: "F", script: SCRIPT } as never), id = /\/p\/([^/]+)\/film/.exec((r.content as Array<{ text: string }>)[0].text)![1];
  const files = new Map<string, unknown>(), sent: Array<{ jobId: string; line?: string }> = [], asked: Array<{ voice: string; text: string; key?: string | null; before?: string; after?: string }> = [];
  const env = { DB: db, SESSION_SECRET: "a-session-secret", MEDIA: { put: async (k: string, b: unknown) => void files.set(k, b), head: async (k: string) => (files.has(k) ? {} : null) } } as never;
  let fails = "", t = 1_000_000;
  const say = (async (_e: unknown, reader: { maker: string; voice: string }, text: string, o: object = {}) => {
    if (fails && text.includes(fails)) throw new VoiceError("no more", true);
    asked.push({ voice: reader.voice, text, ...o }); return { bytes: new Uint8Array([1]), mime: "audio/wav", ext: "wav", usd: reader.maker === "elevenlabs" ? 0 : 0.01 };
  }) as unknown as typeof speak;
  const now = async () => filmNow(db, id, (await getFilmPlan(db, id))!);
  const lines = async () => { const n = await now(); return linesToRead(n.film, n.takes, await readerOf(db, id), await saysOf(db, id)); };
  return { raw, db, id, env, files, sent, asked, now, lines, run: (line?: string, tick = 1, every = false) => runRead(env, "ann", id, { say, line, every, clock: () => (t += tick) }), ask: async (line?: string) => askRead(env, async (m) => void sent.push(m as never), "ann", id, await now(), line), fail: (w: string) => { fails = w; }, say };
}
const is = (l: Array<{ is: string }>) => l.map((x) => x.is).join(" ");

test("the names in a script are found, each once, with how many lines it is in", () => {
  const got = namesIn(["Dalhart had no rain. In Dalhart, nobody left.", "Nobody asked Tom Coble. The men in Oklahoma did.", "Coble’s cattle and Hugh Bennett, Dr. Bennett’s maps, in America.", "They went to the café on Monday, and I'm told Tom Coble went too.", "Oklahoma was worse. Woody Guthrie sang about it, and Bennett's maps showed it.", "Soil is not the point. The Dust Bowl was."]);
  const n = Object.fromEntries(got.map((g) => [g.word, g.lines]));
  assert.equal(n["Dalhart"], 1); assert.equal(n["Tom Coble"], 2); assert.equal(n["Oklahoma"], 2, "where it starts a sentence too"); assert.equal(n["Woody Guthrie"], 1); assert.equal(n["Dust Bowl"], 1); assert.equal(n["Hugh Bennett"], 1); assert.equal(n["café"], 1);
  for (const w of ["Nobody", "The", "They", "Monday", "America", "In", "I'm", "Dr", "Soil"]) assert.ok(!(w in n), w);
});

test("a name is sent as it sounds: whole words only, whichever apostrophe, longest first", () => {
  const says = [{ word: "Coble", how: "KOH-bull" }, { word: "Tom Coble", how: "Tom KOH-bull senior" }, { word: "O'Dea", how: "oh DAY" }];
  assert.equal(spokenAs("Coble's men met Tom  Coble.", says), "KOH-bull's men met Tom KOH-bull senior.");
  assert.equal(spokenAs("The Cobles, and COBLE, and O’Dea.", says), "The Cobles, and KOH-bull, and oh DAY.");
  assert.equal(spokenAs("As it was.", []), "As it was.");
});

test("reading puts a take on every line once; a changed name reads only its lines; your own recording is never touched", async () => {
  const w = await world();
  assert.equal(is(await w.lines()), "none none none");
  await addFilmTake(w.db, { projectId: w.id, ref: (await w.lines())[0].ref, r2Key: "u/ann/films/x/mine.webm", durMs: 900, mime: "audio/webm" }, 5);
  assert.equal(is(await w.lines()), "yours none none");
  assert.equal((await w.run()).takes.length, 2);
  assert.equal(is(await w.lines()), "yours read read");
  assert.equal(w.asked[0].before, "Dalhart had no rain that year.", "told what comes before it");
  assert.equal((await w.run()).takes.length, 0, "nothing read twice");
  await setSay(w.db, w.id, "Coble", "KOH-bull");
  assert.equal(is(await w.lines()), "yours old old");
  await w.run();
  assert.deepEqual(w.asked.slice(2).map((a) => a.text), ["Nobody asked Tom KOH-bull about it.", "KOH-bull's neighbours left for California."]);
  const n = await w.now();
  assert.equal(n.film.sections[0].blocks[1].sound.text, "Nobody asked Tom Coble about it.", "the script is as it was");
  /* Put back, it is the reading there already was. */
  await setSay(w.db, w.id, "Coble", "");
  const paid = w.asked.length; await w.run();
  assert.equal(w.asked.length, paid, "not paid for twice"); assert.equal(is(await w.lines()), "yours read read");
  assert.equal((w.raw.prepare("SELECT COUNT(*) AS n FROM usage_events WHERE job_type = 'tts'").get() as { n: number }).n, paid, "each reading is counted");
});

test("another voice makes every read line old, and one line can be read again by itself", async () => {
  const w = await world(); await w.run();
  assert.equal(await setReader(w.db, w.id, { maker: "aldershot", voice: "nobody", name: "x" }), false);
  assert.equal(await setReader(w.db, w.id, { maker: "aldershot", voice: "zeus", name: "x" }), true);
  assert.equal((await readerOf(w.db, w.id)).name, "Zeus");
  assert.equal(is(await w.lines()), "old old old"); await w.run(); assert.equal(is(await w.lines()), "read read read");
  const was = (await w.lines())[1], n = w.asked.length;
  await w.run(refOf(was));
  assert.equal(w.asked.length, n + 1); const after = (await w.lines())[1]; assert.notEqual(after.src, was.src); assert.equal(after.is, "read");
});

test("one that stops part-way keeps what it read, and a long film is handed on", async () => {
  const w = await world(); w.fail("Coble's");
  await assert.rejects(w.run(), /no more/); assert.equal(is(await w.lines()), "read read none");
  w.fail(""); await w.run(); assert.equal(is(await w.lines()), "read read read");
  const x = await world(), got = await x.run(undefined, READ_FOR_MS * 0.4);
  assert.ok(got.left > 0 && got.takes.length > 0 && got.left + got.takes.length === 3);
});

test("nothing starts with nothing to read, while one is going, without a key, or on a free account", async () => {
  const w = await world(), says = async (line?: string) => { const r = await w.ask(line); return "problem" in r ? r.problem : "started"; };
  assert.equal(await says(), "started"); assert.equal(await says(), "going");
  w.raw.prepare("UPDATE jobs SET state = 'ready'").run(); await w.run(); assert.equal(await says(), "nothing"); assert.equal(await says("nope:9"), "nothing");
  await setReader(w.db, w.id, { maker: "elevenlabs", voice: "abcdef123", name: "Me" });
  assert.equal(await says(), "key");
  await saveServiceKey(w.env, "ann", "elevenlabs", KEY, (async () => new Response("{}")) as never);
  assert.equal(await says(), "started");
  await w.run(); assert.equal(w.asked.at(-1)!.key, KEY, "their own key");
  const free = await world("free"), r = await free.ask(); assert.ok("problem" in r && r.problem === "limit");
  await assert.rejects(free.run(), VoiceError); assert.equal(free.asked.length, 0);
});

test("a word is heard once and kept", async () => {
  const w = await world(), a = await hearWord(w.env, "ann", w.id, "KOH-bull", undefined, w.say), b = await hearWord(w.env, "ann", w.id, " KOH-bull ", undefined, w.say);
  assert.equal(a, b); assert.equal(w.asked.length, 1); assert.match(a, /^u\/ann\/films\/.*\/say-\w+\.wav$/);
});

test("ElevenLabs is asked with the key in its header only, and what goes wrong is said", async () => {
  const seen: Array<{ url: string; init: RequestInit }> = [], answer = (status: number, body: unknown) => (async (url: string, init: RequestInit) => { seen.push({ url, init }); return new Response(body instanceof Uint8Array ? body : JSON.stringify(body), { status }); }) as unknown as typeof fetch;
  const r = { maker: "elevenlabs", voice: "abcdef123" } as const;
  const got = await speak({} as never, r, "Hello.", { key: KEY, before: "Before.", after: "After.", f: answer(200, new Uint8Array([1, 2])) });
  assert.deepEqual([got.ext, got.usd, got.bytes.length], ["mp3", 0, 2]);
  assert.ok(!seen[0].url.includes(KEY)); assert.equal((seen[0].init.headers as Record<string, string>)["xi-api-key"], KEY);
  assert.deepEqual(JSON.parse(String(seen[0].init.body)), { text: "Hello.", model_id: "eleven_v4", previous_text: "Before.", next_text: "After." });
  for (const [status, body, says] of [[401, {}, ELEVEN_SAYS.refused], [401, { detail: { status: "quota_exceeded" } }, ELEVEN_SAYS.empty], [404, {}, ELEVEN_SAYS.gone], [429, {}, ELEVEN_SAYS.busy], [500, {}, ELEVEN_SAYS.silent]] as const)
    await assert.rejects(speak({} as never, r, "x", { key: KEY, f: answer(status, body) }), (e: Error) => e.message === says);
  const v = await elevenVoices(KEY, answer(200, { voices: [{ voice_id: "premade1", name: "A", category: "premade", preview_url: "https://x.test/a.mp3" }, { voice_id: "clone001", name: "Me", category: "cloned" }, { voice_id: "../bad", name: "B" }] }));
  assert.deepEqual(v.map((x) => x.id), ["clone001", "premade1"]);
  assert.equal((await checkElevenLabs("nope", answer(200, {}))).code, "shape"); assert.equal((await checkElevenLabs(KEY, answer(401, {}))).code, "refused"); assert.equal((await checkElevenLabs(KEY, answer(200, {}))).ok, true);
});

test("Aldershot's own voice is asked for by name, tried again when it is busy, and priced by the letter", async () => {
  let n = 0; const waits: number[] = [], asked: unknown[] = [];
  const env = { AI: { run: async (_m: string, o: unknown) => { asked.push(o); if (n++ < 2) throw new Error("3043"); return new Uint8Array([1, 2, 3]).buffer; } } } as never;
  const got = await speak(env, { maker: "aldershot", voice: "thalia" }, "x".repeat(1000), { wait: async (ms) => void waits.push(ms) });
  assert.deepEqual(waits, [1000, 3000]); assert.equal((asked[0] as { speaker: string }).speaker, "thalia"); assert.ok(Math.abs(got.usd - 0.03) < 1e-9);
  assert.equal(new Set(AURA).size, 12);
  const w = await world(); assert.ok(costToRead(await w.lines()) > 0); await w.run(); assert.equal(costToRead(await w.lines()), 0); assert.equal(leftToRead(await w.lines()).length, 0);
});

test("the page: names to hear and write, the voices, and the button says how many", async () => {
  const w = await world(), lines = await w.lines(), base = { projectId: "p1", reader: await readerOf(w.db, w.id), voices: [], hasKey: false, names: namesIn(lines.map((l) => l.text)), says: [{ word: "Coble", how: "KOH-<bull" }], lines, left: 3, price: "about 2 credits", going: null, failed: null };
  const html = renderRead(base);
  assert.ok(html.includes("Read 3 lines") && html.includes("Thalia, about 2 credits") && html.includes("KOH-&lt;bull") && html.includes("/settings#sk-elevenlabs"));
  const going = renderRead({ ...base, going: "It’s being read now. 2 left." }); assert.ok(!going.includes("Read 3 lines") && going.includes("2 left"));
});

test("the voice goes on a line they recorded only when asked, and their recording comes back as it was", async () => {
  const w = await world(), ls = await w.lines();
  const mine = async (k: number, mime: string, at: number) => addFilmTake(w.db, { projectId: w.id, ref: ls[k].ref, r2Key: `u/ann/films/x/mine${k}.webm`, durMs: 900, mime, heard: { in: 100, out: 800 } }, at);
  await mine(0, "audio/webm", 5); await mine(1, "video/webm", 6); w.raw.prepare("UPDATE film_takes SET verdict = 'matches', measured_ms = 700, words = '[]'").run();
  await w.run(refOf(ls[0])); assert.equal(is(await w.lines()), "read yours none"); assert.deepEqual((await w.lines()).map((l) => Boolean(l.under)), [true, false, false]);
  assert.equal(await putBackMine(w.db, w.id, await w.now(), refOf(ls[0]), 1_000_500), 1);
  const back = (await w.now()).takes.filter((t) => t.ref.i === ls[0].ref.i).at(-1)!; assert.deepEqual([back.r2Key, back.verdict, back.measuredMs, back.heard], ["u/ann/films/x/mine0.webm", "matches", 700, { in: 100, out: 800 }]);
  assert.equal(is(await w.lines()), "yours yours none"); assert.equal((await w.lines())[0].under, undefined);
  /* All at once: the filmed one is left, and the reading there already was isn't paid for again. */
  assert.deepEqual(everyLine(await w.lines()).map(refOf), [refOf(ls[0]), refOf(ls[2])]);
  const paid = w.asked.length;
  await w.run(undefined, 1000, true); assert.equal(is(await w.lines()), "read yours read"); assert.equal(w.asked.length, paid + 1);
  assert.equal(await putBackMine(w.db, w.id, await w.now(), undefined, 9_000_000), 1); assert.equal(is(await w.lines()), "yours yours read");
});
