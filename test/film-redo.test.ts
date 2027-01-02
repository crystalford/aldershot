/**
 * RECORD AGAIN (src/film-redo.ts, decision 249), in the person's terms: a
 * recording that came out wrong is on a list on my page, with what is wrong
 * and who found it; what Claude finds goes on the same list; I can keep it, or
 * make the line what I said; and when I record it again it comes off if the
 * new one is good, and not because there is a new one.
 */
import { curvesOf } from "../src/film-studio.ts";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { connectServer } from "../src/connect-tools.ts";
import { shotsNow } from "../src/film-player.ts";
import { changeWords, foundIn, keepIt, keepNot, loudIn, LOUD_MOST, redoNow, saidOf } from "../src/film-redo.ts";
import { filmNow, getFilmPlan, voiceOnShot } from "../src/film-store.ts";
import { keepSound, LOUD, soundsLeft, soundsOf } from "../src/film-studio.ts";
import { runSounds } from "../src/film-studio-run.ts";
import { setWide } from "../src/film-wide.ts";
import { turnsWaiting } from "../src/turn-store.ts";
import { renderTurn, turnCount, type TurnData } from "../src/ui/pages/turn.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

/** A recording as the recorder sends one: half a second, this many samples of it at the top. */
function wav(top: number, bits = 16): ArrayBuffer {
  const n = 24_000, b = new ArrayBuffer(44 + 10 + n * 2), v = new DataView(b), tag = (o: number, t: string) => [...t].forEach((c, k) => v.setUint8(o + k, c.charCodeAt(0)));
  tag(0, "RIFF"); v.setUint32(4, b.byteLength - 8, true); tag(8, "WAVE"); tag(12, "fmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 48_000, true); v.setUint16(34, bits, true);
  tag(36, "LIST"); v.setUint32(40, 1, true); tag(46, "data"); v.setUint32(50, n * 2, true);
  for (let i = 0; i < n; i++) v.setInt16(54 + i * 2, i < top ? (i % 2 ? 32_767 : -32_768) : Math.round(20_000 * Math.sin(i / 20)), true);
  return b;
}
const SCRIPT = "# One\n\nThe first line I read.\n\nThe second line I read.\n\nThe third line I read.";
async function world() {
  const raw = new DatabaseSync(":memory:");
  realSchema(raw);
  raw.exec("PRAGMA foreign_keys = OFF");
  const db = fakeD1(raw) as unknown as D1Database, s = connectServer(db, "u1", "g1", "https://aldershot.io");
  await s.call("start_film", { title: "T", script: SCRIPT });
  const id = (raw.prepare("SELECT project_id AS id FROM film_plans").get() as { id: string }).id, now = async () => filmNow(db, id, (await getFilmPlan(db, id))!), sec = (await now()).film.sections[0].id, t0 = Date.now() + 5;
  const files = new Map<string, ArrayBuffer>();
  const take = (n: string, i: number, verdict: string | null = "matches", reason: string | null = null, at = t0) => void raw.prepare("INSERT INTO film_takes (id, project_id, section, block, r2_key, dur_ms, created_at, mime, in_ms, out_ms, verdict, reason) VALUES (?, ?, ?, ?, ?, 6000, ?, 'audio/wav', 1000, 4000, ?, ?)").run(n, id, sec, i, `u/u1/${n}.wav`, at, verdict, reason);
  const env = { DB: db, MEDIA: { get: async (k: string) => (files.has(k) ? { size: files.get(k)!.byteLength, arrayBuffer: async () => files.get(k)! } : null), put: async () => undefined } } as never;
  const list = async () => { const x = await now(); return redoNow(x, shotsNow(x), await saidOf(db, id)); };
  return { raw, db, id, sec, s, now, take, files, env, t0, list, call: async (name: string, a: object = {}) => ((await s.call(name, { film_id: id, ...a })) as any), lines: async () => (await list()).items.map((x) => [x.line, ...x.why.map((w) => `${w.by}: ${w.says}`)]) };
}
const text = (r: any): string => r.content[0].text;
const noStudio = { voice: async () => { throw new Error("x"); }, loud: async () => [] } as never;

test("ACCEPTANCE: what the checks found wrong is on the list with the line and the reason; recorded again it comes off only once the new one is good", async () => {
  const w = await world();
  w.take("a", 0); w.take("b", 1, "drifted", "what is said in it is not this line"); w.take("c", 2, "unclear", "only 3 of 5 words are in it — it stops part-way through the line");
  assert.deepEqual(await w.lines(), [["The second line I read.", "aldershot: What you say in it doesn’t match the line."], ["The third line I read.", "aldershot: It stops partway: 3 of the line’s 5 words are in it."]]);
  assert.deepEqual([...await turnsWaiting(w.db, "u1")], [w.id], "and its card says so");
  const x = (await w.list()).items[0];
  assert.deepEqual([x.src, x.from > 0, x.to !== null], ["/media/u/u1/b.wav", true, true], "played from his first word to his last");
  w.take("b2", 1, null, null, Date.now() + 10); 
  assert.deepEqual([(await w.list()).items.map((i) => i.line), (await w.list()).checking], [["The third line I read."], 1], "the new one is being checked");
  w.raw.exec("UPDATE film_takes SET verdict = 'drifted' WHERE id = 'b2'");
  assert.equal((await w.list()).items.length, 2, "and is on the list again if it is wrong too");
  w.raw.exec("UPDATE film_takes SET verdict = 'matches' WHERE id = 'b2'");
  w.take("c2", 2, "matches", null, Date.now() + 10);
  assert.deepEqual([await w.list(), (await turnsWaiting(w.db, "u1")).size], [{ items: [], checking: 0 }, 0]);
});

test("a distorted recording is found by itself, once, with Studio sound on or off; what isn't the recorder's file is left alone", async () => {
  assert.deepEqual([0, 19, 49, 70].map((n) => loudIn(wav(n))), [0, 19, 49, 70]);
  assert.deepEqual([loudIn(wav(70, 24)), loudIn(new ArrayBuffer(4)), loudIn(new TextEncoder().encode("not a recording at all").buffer as ArrayBuffer)], [null, null, null]);
  for (const on of [true, false]) {
    const w = await world();
    await setWide(w.db, w.id, "studio", on);
    w.take("a", 0); w.take("b", 1); w.take("c", 2);
    w.files.set("u/u1/a.wav", wav(0)); w.files.set("u/u1/b.wav", wav(49));
    assert.equal(soundsLeft(await w.now(), []).louds.length, 3);
    await runSounds(w.env, { userId: "u1", projectId: w.id }, noStudio);
    assert.deepEqual(await w.lines(), [["The second line I read.", "aldershot: It is distorted: your voice went over the loudest the microphone can record."]], String(on));
    assert.deepEqual([...await turnsWaiting(w.db, "u1")], [w.id], "and its card says so");
    assert.deepEqual(soundsLeft(await w.now(), []).louds, [], "once each, the one that isn't there too");
    assert.deepEqual(soundsLeft(await w.now(), []).hows, [], "and how each was read is measured the same once (src/film-delivery.ts)");
    assert.ok((await curvesOf(w.db, w.id)).size > 0);
    assert.equal((await soundsOf(w.db, w.id)).levels.size, 0, "and it is never taken for how loud a clip is");
  }
  assert.deepEqual([foundIn({ verdict: "matches", reason: null, r2Key: "k" }, LOUD_MOST - 1), foundIn({ verdict: null, reason: null, r2Key: "k" }, null)], [[], []]);
});

test("Claude puts a line on with a reason, takes it off, and reads what every recording was found to be", async () => {
  const w = await world(), ask = { shot: 1, starts: "The first line", reason: "Your voice breaks up\non “first”." };
  assert.match(text(await w.call("record_again", ask)), /hasn't been recorded yet/);
  w.take("a", 0); w.take("b", 1, "drifted", "what is said in it is not this line");
  await keepSound(w.db, w.id, { key: "u/u1/a.wav", part: LOUD, lufs: 2 });
  assert.match(text(await w.call("record_again", { ...ask, starts: "The second" })), /isn't the one that starts like that/);
  assert.match(text(await w.call("record_again", { ...ask, reason: " " })), /needs the reason/);
  await w.call("record_again", { ...ask, reason: "Something else." });
  assert.match(text(await w.call("record_again", ask)), /turn\?on=again/);
  assert.deepEqual((await w.lines())[0], ["The first line I read.", "claude: Your voice breaks up on “first”."], "the newest reason stands");
  const all = text(await w.call("read_recordings"));
  assert.match(all, /^2 recorded lines in “T”, 2 on the Record again list\./);
  assert.match(all, /1\. “The first line I read\.”\n   Words: they match\. Sound: not distorted\.\n   On the Record again list: Claude: Your voice/);
  assert.match(all, /2\. “The second line I read\.”\n   Words: What you say in it doesn’t match the line\. \(what is said in it is not this line\) Sound: not checked yet\./);
  assert.match(text(await w.call("get_film")), /2 recorded lines need recording again: read_recordings/);
  assert.match(text(await w.call("take_off_record_again", { shot: 1, starts: "The first" })), /^Your reason is off the list\.$/);
  assert.match(text(await w.call("take_off_record_again", { shot: 2, starts: "The second" })), /You hadn't put.*still there because Aldershot found/);
  assert.equal((await w.list()).items.length, 1);
  const other = connectServer(w.db, "u2", "g2", "https://aldershot.io");
  assert.ok(!/recorded line/.test(text(await other.call("read_recordings", { film_id: w.id }))), "nobody else's");
});

test("heard and kept, it is off the list and Claude can't put it back; undone, it is on again; and that says nothing of the next recording", async () => {
  const w = await world();
  w.take("b", 1, "drifted", "what is said in it is not this line");
  await keepIt(w.db, w.id, "u/u1/b.wav");
  assert.deepEqual([(await w.list()).items.length, (await turnsWaiting(w.db, "u1")).size], [0, 0]);
  assert.match(text(await w.call("record_again", { shot: 2, starts: "The second", reason: "It clicks." })), /listened to the recording on shot 2 and kept it/);
  assert.match(text(await w.call("read_recordings")), /They listened to it and kept it/);
  await keepNot(w.db, w.id, "u/u1/b.wav");
  assert.equal((await w.list()).items.length, 1);
  await keepIt(w.db, w.id, "u/u1/b.wav");
  w.take("b2", 1, "drifted", null, Date.now() + 10);
  assert.equal((await w.list()).items.length, 1);
});

test("I changed the words: the line is what he said, his recording stays on it and is checked again; where either has changed since, nothing is", async () => {
  const w = await world(), ref = { section: w.sec, i: 1 };
  w.take("b", 1, "drifted", "what is said in it is not this line"); 
  await w.call("record_again", { shot: 2, starts: "The second", reason: "You say another line." });
  assert.equal(await changeWords(w.db, w.id, ref, "u/u1/other.wav", "Something."), null);
  assert.equal(await changeWords(w.db, w.id, ref, "u/u1/b.wav", "  "), null);
  const id = await changeWords(w.db, w.id, ref, "u/u1/b.wav", " The second line,\n as I said it. ", Date.now() + 1000);
  const now = await w.now(), b = now.film.sections[0].blocks[1], t = now.takes.filter((x) => x.ref.i === 1).at(-1)!;
  assert.deepEqual([b.sound.mode === "vo" && b.sound.text, t.id, t.r2Key, t.verdict], ["The second line, as I said it.", id, "u/u1/b.wav", null]);
  assert.equal(shotsNow(now)[1].sound.take, "/media/u/u1/b.wav", "and it is heard there");
  assert.deepEqual((await w.list()).items, []);
  assert.deepEqual([now.film.sections[0].blocks.length, now.takes.length], [3, 1]);
});

test("somebody else's voice on a line is never his to record again", async () => {
  const w = await world();
  w.take("b", 1, "drifted", "what is said in it is not this line");
  await voiceOnShot(w.db, w.id, (await getFilmPlan(w.db, w.id))!, { section: w.sec, i: 1 }, { key: "u/u1/tape.m4a", ms: 6000, voice: { who: "Somebody", sub: "", url: "https://archive.org/details/x", says: "I saw it." } as never }, Date.now() + 50);
  w.raw.exec("UPDATE film_takes SET verdict = 'drifted'");
  assert.deepEqual((await w.list()).items, []);
});

test("the page: counted with everything else that is his, its own kind, each with who found it and the four things he can do", async () => {
  const w = await world();
  w.take("b", 1, "drifted", "what is said in it is not this line");
  await w.call("record_again", { shot: 2, starts: "The second", reason: "It <b>clicks</b>." });
  const now = await w.now(), d: TurnData = { projectId: w.id, title: "T", film: now.film, shots: new Map(), set: null, waiting: 0, questions: [], again: await w.list(), on: "again", working: "" };
  assert.equal(turnCount(d), 1);
  const h = renderTurn(d);
  for (const x of ["One line to record again", "The second line I read.", "<b>Aldershot</b>", "<b>Claude</b>", "It &lt;b&gt;clicks", `film/booth?line=${encodeURIComponent(`${w.sec}:1`)}&amp;turn=again`, 'value="fine"', "data-words", "data-hear"]) assert.ok(h.includes(x), x);
});
