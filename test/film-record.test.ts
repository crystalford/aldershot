/**
 * RECORDING OVER THE FILM (decision 103).
 *
 * In the person's terms: the film starts on my first word and cuts after my
 * last; what I hear before I keep a take is what the film will do with it;
 * and one press on Record opens it where I am. The pressing of it is
 * scripts/check-record.cjs; this is what it stands on.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { addFilmTake, filmTakes, heardIn, readsIn, sayAt, takeFile, takeSpan, TAKE_EDGE, type FilmTake } from "../src/film-takes.ts";
import { editShot, createFilmFromScript, filmNow, getFilmPlan } from "../src/film-store.ts";
import { attachFetched, queueWanted, wantedOf, type FetchJob } from "../src/home-fetch.ts";
import { clipsOfFind } from "../src/film-crew.ts";
import { shotsNow } from "../src/film-player.ts";
import { montageCuts } from "../src/film-montage.ts";
import { BREATH, phraseStarts } from "../src/film-pace.ts";
import { filmRenderPlan } from "../src/film-render.ts";
import { forReading, PLAIN_MIC, TAKE_ROOM, voiceEnds, withRough, withWords } from "../src/film-record.ts";
import { renderFilm } from "../src/ui/pages/film.ts";
import { renderRecorder } from "../src/ui/pages/film-record.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

const T0 = Date.now() - 100_000;
const url = (n: number) => `https://www.youtube.com/watch?v=recording0${n}`;
const LINE = "This is projection, and there is almost nothing left of the filter, whatever he says.";
const SCRIPT = `# Opening\n\n"So we go to the car wash."\n[clip: Him | ${url(1)} | 1:00-1:04.6 | A | public domain | own sound]\n\n${LINE}\n[clip: One | ${url(2)} | 1:00-1:09 | B | public domain]\n[then: Two | ${url(3)} | 1:00-1:09 | C | public domain]\n\nAnd he pays.\n[clip: Three | ${url(4)} | 1:00-1:09 | D | public domain]\n\n"Only the top got clean."\n[clip: Him | ${url(1)} | 2:00-2:03.2 | A | public domain | own sound]\n\nNobody asked him why.\n[clip: Four | ${url(5)} | 1:00-1:09 | E | public domain]`;
async function filled() {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  const db = fakeD1(raw) as unknown as D1Database, id = await createFilmFromScript(db, "u1", { title: "T", script: SCRIPT }), now = async () => filmNow(db, id, (await getFilmPlan(db, id))!);
  const n = await now();
  await queueWanted(db, "u1", id, wantedOf(n.film, n.finds, n.clips), T0);
  for (const j of raw.prepare("SELECT * FROM home_fetch_jobs ORDER BY rowid").all() as unknown as FetchJob[]) {
    const x = await now(), find = x.finds.filter((f) => f.ref.section === j.section && f.ref.i === j.block).at(-1)!, all = clipsOfFind(find), cut = all.findIndex((f) => f.url === j.url), key = `u/u1/${j.id}.mp4`;
    raw.prepare("UPDATE home_fetch_jobs SET status = 'done', r2_key = ?, seconds = 30 WHERE id = ?").run(key, j.id);
    await attachFetched(db, { ...j, r2_key: key, seconds: 30 }, { find: all[cut], kind: "wanted", hasClip: false, sync: x.film.sections[0].blocks[j.block].sound.mode === "sync", ...(find.then ? { cut } : {}) }, T0 + 50);
  }
  const s = n.film.sections[0].id;
  return { raw, db, id, s, now, shots: async () => shotsNow(await now()) };
}
const near = (a: number, b: number, why: string, by = 0.011) => assert.ok(Math.abs(a - b) < by, `${why}: ${a}, not ${b}`);
const take = (o: Partial<FilmTake>): FilmTake => ({ id: "t", ref: { section: "s", i: 0 }, r2Key: "k", durMs: 9000, at: 1, verdict: null, reason: null, measuredMs: null, ...o });

test("ACCEPTANCE: the film starts on the first word and cuts a breath after the last, whatever the shot was planned as", async () => {
  const { db, id, s, shots, now } = await filled(), was = await shots();
  await addFilmTake(db, { projectId: id, ref: { section: s, i: 1 }, r2Key: "a.wav", durMs: 9000, mime: "audio/wav", heard: { in: 2600, out: 6900 } }, T0 + 100);
  const [his, line, next] = await shots();
  assert.deepEqual([line.sound.take, line.sound.from, line.sound.to], ["/media/a.wav", 2.55, 7.02]);
  near(line.dur, 4.47 + BREATH.line, "the read and a breath, to a part of a second");
  near(line.breath!, BREATH.line, "and what is after the last word is the breath");
  near(next.startS, his.dur + line.dur, "what follows comes along");
  assert.notEqual(was[1].dur, line.dur);
  assert.ok(his.tail && his.under, "with a voice there he goes on low under it");
  assert.ok(Number.isInteger((await now()).film.sections[0].blocks[1].dur), "the length on its page is still whole");
  /* Before somebody else, a little more; and the film's last line has a moment after it. */
  await addFilmTake(db, { projectId: id, ref: { section: s, i: 2 }, r2Key: "b.wav", durMs: 4000, mime: "audio/wav", heard: { in: 1000, out: 2500 } }, T0 + 110);
  await addFilmTake(db, { projectId: id, ref: { section: s, i: 4 }, r2Key: "c.wav", durMs: 4000, mime: "audio/wav", heard: { in: 1000, out: 2500 } }, T0 + 120);
  const after = await shots();
  near(after[2].dur, 1.67 + BREATH.line + BREATH.before, "before he talks again");
  near(after[4].dur, 1.67 + BREATH.section, "at the end of the film");
  /* The export hears what the page hears. */
  const cuts = filmRenderPlan(after).cuts;
  assert.deepEqual([cuts[1].voiceKey, cuts[1].voiceIn], ["a.wav", { from: 2.55, to: 7.02 }]);
  near(cuts[1].end_s, after[1].dur, "and is as long");
});

test("a shot whose length you set after recording keeps it, and still starts on the first word", async () => {
  const { db, id, s, shots } = await filled();
  await addFilmTake(db, { projectId: id, ref: { section: s, i: 2 }, r2Key: "b.wav", durMs: 4000, mime: "audio/wav", heard: { in: 1000, out: 2500 } }, T0 + 110);
  await editShot(db, id, (await getFilmPlan(db, id))!, { section: s, i: 2 }, { secs: 9, secsWas: 3 });
  const line = (await shots())[2];
  assert.ok(line.dur >= 9, `${line.dur}`);
  assert.equal(line.sound.from, 0.95);
});

test("read to camera, the picture starts where the voice does, and holds rather than starting again", async () => {
  for (const layout of ["corner", "full"] as const) {
    const { db, id, s, shots } = await filled();
    await addFilmTake(db, { projectId: id, ref: { section: s, i: 2 }, r2Key: "v.webm", durMs: 4000, mime: "video/webm", layout, heard: { in: 1500, out: 3000 } }, Date.now());
    const line = (await shots())[2], cut = filmRenderPlan(await shots()).cuts[2];
    if (layout === "corner") { assert.equal(line.inset!.fromS, 1.45); assert.equal(cut.inset!.from, 1.45); }
    else { assert.deepEqual([line.clip!.fromS, line.clip!.tillS], [1.45, 4]); assert.equal(cut.clip!.from, 1.45); }
  }
});

test("where the voice is: by its loudness at once, and by its words once the take matches its line", () => {
  const heard = { in: 2000, out: 5000 }, words = [{ w: "his", s: 2.1, e: 2.4 }, { w: "way", s: 4.4, e: 4.8 }];
  assert.equal(takeSpan(take({})), null, "a take nobody measured plays from its start, as it did");
  assert.deepEqual(takeSpan(take({ heard })), { from: 1.95, to: 5.12 });
  assert.deepEqual(takeSpan(take({ heard, words })), { from: 1.95, to: 5.12 }, "words are used only once the take reads its line");
  assert.deepEqual(takeSpan(take({ heard, words, verdict: "matches" })), { from: 1.95, to: 5.12 }, "a soft start and end the ear heard just outside the words is kept");
  /* A cough a second before, a chair a second after. */
  assert.deepEqual(takeSpan(take({ heard: { in: 1000, out: 6500 }, words, verdict: "matches" })), { from: 2.05, to: 4.92 });
  assert.deepEqual(takeSpan(take({ heard: { in: 1000, out: 6500 }, words, verdict: "drifted" })), { from: 0.95, to: 6.62 }, "somebody who said something else is heard as they said it, not where the words were forced to");
  assert.deepEqual(takeSpan(take({ words, verdict: "matches" })), { from: 2.05, to: 4.92 }, "a take from before the ear was asked");
  assert.deepEqual(takeSpan(take({ heard: { in: 20, out: 8990 } })), { from: 0, to: 9 }, "never outside the file");
  assert.equal(takeSpan(take({ heard, voice: { who: "x" } as never })), null, "somebody's recording was cut when it was chosen");
  assert.deepEqual([...readsIn([take({ heard }), take({ id: "u", at: 2, heard: { in: 0, out: 1000 } })])], [["s:0", 1.12]], "the newest take is the one in use");
  assert.equal(readsIn([take({ heard })], new Map([["s:0", 5]])).size, 0);
  assert.equal(TAKE_EDGE.before, 0.05);
});

test("clips under a recorded line come in where its phrases are really said", async () => {
  const words = "one two three, four five six".split(" ").map((w, i) => ({ w: w.replace(",", ""), s: i < 3 ? 1 + i * 0.4 : 3 + i * 0.8, e: i < 3 ? 1.3 + i * 0.4 : 3.6 + i * 0.8 }));
  const t = take({ words, verdict: "matches" }), at = sayAt(t)!, text = "one two three, four five six";
  near(at(0), 0.05, "the first word", 0.02);
  near(at(1), 7.6 - 0.95, "the last", 0.02);
  const even = phraseStarts(text, 6.7, 2)!, real = phraseStarts(text, 6.7, 2, at)!;
  assert.ok(even[1] < 3.7, `${even}`);
  near(real[1], 5.4 - 0.95, "after the long pause, not half way through it", 0.25);
  assert.equal(sayAt(take({ heard: { in: 1, out: 900 } })), null, "until its words are placed, at an even pace");
  /* And in the film. */
  const { db, id, s, shots, raw } = await filled(), said = LINE.toLowerCase().replace(/[^a-z ]/g, "").split(" ");
  await addFilmTake(db, { projectId: id, ref: { section: s, i: 1 }, r2Key: "a.wav", durMs: 20000, mime: "audio/wav", heard: { in: 1000, out: 16000 } }, T0 + 100);
  raw.prepare("UPDATE film_takes SET verdict = 'matches', measured_ms = 15000, words = ?").run(JSON.stringify(said.map((w, i) => ({ w, s: i < 3 ? 1 + i * 0.3 : 8 + i * 0.5, e: i < 3 ? 1.2 + i * 0.3 : 8.4 + i * 0.5 }))));
  const line = (await shots())[1];
  assert.ok(line.montage!.edges![1] > 7, `the second clip waits for the pause to end: ${line.montage!.edges}`);
});

test("ACCEPTANCE: what you hear before keeping a take is what the film does with it", async () => {
  const { db, id, s, shots } = await filled(), before = await shots();
  for (const [k, i] of [[1, 1], [2, 2], [4, 4]] as const) {
    const heard = { in: 1200, out: 5200 }, span = takeSpan(take({ heard }))!;
    const rough = withRough(before, k, { src: "/media/x.wav", from: span.from, to: span.to }, TAKE_ROOM, montageCuts);
    const f = await filled();
    await addFilmTake(f.db, { projectId: f.id, ref: { section: f.s, i }, r2Key: "x.wav", durMs: 9000, mime: "audio/wav", heard }, T0 + 100);
    const real = await f.shots();
    /* The last line of a film has the section's moment after it and no other breath. */
    const by = k === 4 ? BREATH.line + 0.02 : 0.02;
    near(rough[k].dur, real[k].dur, `shot ${k} is as long`, by);
    assert.deepEqual([rough[k].sound.from, rough[k].sound.to], [real[k].sound.from, real[k].sound.to]);
    if (k + 1 < real.length) near(rough[k + 1].startS, real[k + 1].startS, "and what follows starts when it will", 0.02);
    if (k === 1) { near(rough[0].tail!, real[0].tail!, "he goes on low under it, for as long", 0.15); assert.equal(rough[0].under, real[0].under); near(rough[1].mix!.dur, rough[0].tail!, "and is seen for that long"); near(rough[1].montage!.edges![1], real[1].montage!.edges![1], "its second clip comes in when it will", 0.6); }
  }
  assert.deepEqual(before, await shots(), "and nothing of the video's own was changed");
  /* To camera, over the picture and as the picture. */
  const at = (layout: "full" | "corner") => withRough(before, 1, { src: "blob:a", from: 1, to: 3, film: { src: "blob:v", layout } }, TAKE_ROOM, montageCuts)[1];
  assert.deepEqual(at("corner").inset, { src: "blob:v", durS: null, layout: "corner", fromS: 1 });
  assert.ok(at("corner").montage && !at("full").montage && at("full").clip!.src === "blob:v");
  assert.ok(db && id && s);
});

test("while you read: the line's picture runs as long as you do, and nothing already recorded is heard", async () => {
  const { db, id, s, shots } = await filled();
  await addFilmTake(db, { projectId: id, ref: { section: s, i: 1 }, r2Key: "a.wav", durMs: 9000, mime: "audio/wav", heard: { in: 1000, out: 6000 } }, T0 + 100);
  const film = await shots(), open = forReading(film, 1, 600, montageCuts);
  assert.equal(open[1].dur, 600);
  assert.equal(open[1].sound.take, null, "not the take before");
  assert.ok(film[0].tail && !open[0].tail && !open[0].under, "and he doesn't go on under you");
  assert.equal(open[0].clip!.sound, true, "he is heard up to where you start");
  assert.deepEqual(open[1].montage!.edges, film[1].montage!.edges, "its clips come in when they did, not spread over ten minutes");
  near(open[2].startS, film[2].startS + 600 - film[1].dur, "the rest is moved out of the way");
});

test("a voice is found in a room, and a click, a hum and silence are not one", () => {
  const room = (n: number, db = -70) => Array.from({ length: n }, (_, i) => db + (i % 3)), say = (n: number, db = -22) => Array.from({ length: n }, (_, i) => db - (i % 7));
  const a = voiceEnds([...room(150), ...say(100), ...room(60)], 0.02, 0)!;
  near(a.from, 3 - 0.04, "from its first sound", 0.03); near(a.to, 5 + 0.02, "to its last", 0.05);
  assert.equal(a.low, false);
  assert.ok(Math.abs(voiceEnds([...room(50), -12, ...room(99), ...say(100), ...room(60)], 0.02, 0)!.from - 2.96) < 0.03, "a click before it is not it");
  near(voiceEnds([...say(50), ...room(100), ...say(100), ...room(60)], 0.02, 1.2)!.from, 2.96, "nor is the clip that was playing", 0.03);
  near(voiceEnds([...room(50), ...say(50), ...room(40), ...say(50), ...room(50)], 0.02, 0)!.to, 3.82, "a pause in the middle doesn't end it", 0.05);
  assert.ok(voiceEnds([...room(50), ...say(80, -42), ...room(50)], 0.02, 0)!.low, "one too far from the microphone is said");
  assert.equal(voiceEnds(room(200), 0.02, 0), null);
  assert.equal(voiceEnds(room(200, -40), 0.02, 0), null, "a fan is not a voice");
  assert.equal(voiceEnds(Array.from({ length: 200 }, (_, i) => (i % 20 < 3 ? -36.5 : -44)), 0.02, 0), null, "nor one that comes and goes a little");
  assert.equal(voiceEnds([], 0.02, 0), null);
});

test("what a browser says it heard is checked, and a WAV is kept as one", async () => {
  assert.deepEqual(heardIn("1200.4", "3000", 4000), { in: 1200, out: 3000 });
  for (const [a, b, d] of [[null, "3000", 4000], ["x", "3000", 4000], ["3000", "1200", 4000], ["1200", "1300", 4000], ["-5", "3000", 4000], ["1200", "9000", 4000]] as const) assert.equal(heardIn(a, b, d), null, `${a} ${b}`);
  assert.deepEqual([takeFile("audio/wav").ext, takeFile("audio/wav").mime], ["wav", "audio/wav"]);
  const { db, id, s } = await filled();
  await addFilmTake(db, { projectId: id, ref: { section: s, i: 1 }, r2Key: "a.wav", durMs: 9000, mime: "audio/wav", heard: { in: 1, out: 900 } });
  await addFilmTake(db, { projectId: id, ref: { section: s, i: 1 }, r2Key: "b.wav", durMs: 9000 });
  assert.deepEqual((await filmTakes(db, id)).map((t) => t.heard ?? null), [{ in: 1, out: 900 }, null]);
});

test("Record opens over the film: the recorder is on the film's page, with its script whole, and the old page's links lead to it", async () => {
  const { now, id, db } = await filled(), n = await now(), plan = (await getFilmPlan(db, id))!;
  const html = renderFilm({ projectId: id, title: "T", plan, rules: n.rules, finds: n.finds, takes: n.takes, clips: n.clips });
  assert.equal(html.split('id="rec-room"').length, 2);
  assert.ok(html.indexOf("root.player = me") < html.indexOf('id="rec-room"'), "after the player it asks for");
  assert.ok(html.includes("/film/booth?line="), "the way in is the link it always was");
  const page = renderRecorder("p1"), script = /<script type="module">([\s\S]*)<\/script>$/.exec(page)![1];
  assert.doesNotThrow(() => new Function(script.replace(/^\s*import .*$/gm, "")));
  assert.ok(!script.includes("undefined;") && /const forReading = function forReading|const forReading = /.test(script));
  for (const words of ["Hear it in the video", "Keep, next line", "Read straight through", "Voice only", "On camera"]) assert.ok(page.includes(words), words);
  assert.match(readFileSync("src/index.ts", "utf8"), /app\.get\("\/p\/:id\/film\/booth", \(c\) => \{[\s\S]{0,260}\/film\?record=/);
});

test("ACCEPTANCE: every page that records a voice to keep asks for the microphone with nothing done to it", () => {
  assert.deepEqual(PLAIN_MIC, { echoCancellation: false, noiseSuppression: false, autoGainControl: false });
  const src = (f: string) => readFileSync(`src/ui/pages/${f}.ts`, "utf8");
  for (const f of ["film-record", "film-straight", "record-page"]) assert.ok(src(f).includes("JSON.stringify(PLAIN_MIC)") && !/getUserMedia\(\{ audio: true/.test(src(f)), f);
  assert.ok(renderRecorder("p1").includes('{ ...PLAIN, deviceId: { ideal: id } } : { ...PLAIN }'));
});

test("a line given other words is as long as they take to say, isn't recorded, and everything after it moves along", async () => {
  const shots = [{ startS: 0, dur: 4, section: "a", shot: 1, breath: 0.4, sound: { text: "One.", mode: "vo" } }, { startS: 4, dur: 6, section: "a", shot: 2, breath: 0.4, inset: { src: "x" }, sound: { text: "Two two.", mode: "vo", take: "/t.wav", from: 1, to: 6 } }, { startS: 10, dur: 3, section: "a", shot: 3, sound: { text: "Three.", mode: "vo", take: "/u.wav" } }] as never;
  const out = withWords(shots, 1, "five words are said here", 2.5);
  assert.deepEqual(out.map((s) => [s.startS, s.dur]), [[0, 4], [4, 2.4], [6.4, 3]]);
  assert.deepEqual([out[1].sound.text, out[1].sound.take, out[1].sound.from, out[1].inset, out[2].sound.take], ["five words are said here", null, undefined, null, "/u.wav"]);
});
