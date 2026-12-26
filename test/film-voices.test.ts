/**
 * REAL VOICES (src/film-voices.ts, src/voices-loc.ts, src/scout-loc.ts,
 * container/voice.mjs): what may be used, what is copied, how what was said
 * becomes lines, and a line that tells a shot and comes off it again.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
// @ts-expect-error the render machine's own module, plain JavaScript
import * as box from "../container/voice.mjs";
import { isFree, isTalk, locAsks, locItem, locOpen, locSearch, readLoc, speakersOf, type LocGet } from "../src/voices-loc.ts";
import { forgetLocTurns, LOC_GAP_MS, locAdapter, locShare } from "../src/scout-loc.ts";
import { askSearch, askVoice, closestLines, cutOf, filmVoice, heardWords, LINE_MOST_S, runVoice, runVoiceSearch, voiceCredit, voiceLines, voiceNow, voiceRuns, voiceSearch, VOICE_PROBLEMS, VOICE_STALE_MS, VOICE_STOPPED, wouldRun, type TakeVoice, type VoiceWord } from "../src/film-voices.ts";
import { addFilmRule, createFilmFromScript, editShot, filmNow, getFilmPlan, getFilmRules, setFilmRule, switchWide, voiceOffShot, voiceOnShot } from "../src/film-store.ts";
import { addFilmTake, linesOf } from "../src/film-takes.ts";
import { shotsNow } from "../src/film-player.ts";
import { filmRenderPlan, shotFrame } from "../src/film-render.ts";
import { voiceLints } from "../src/film-lints.ts";
import { storedBytes } from "../src/storage.ts";
import { purge } from "../src/library-ops.ts";
import { renderVoices, VOICES_CANT, VOICES_LISTEN, VOICES_RUN } from "../src/ui/pages/film-voices.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

const src = (...p: string[]) => readFileSync(join(import.meta.dirname, "..", ...p), "utf8");
const YES = "No known restrictions on use or reproduction.";
const rec = (id: string, item: object = {}, more: object = {}) => ({ id: `http://www.loc.gov/item/${id}/`, title: "Interview about dust storms", online_format: ["audio"], access_restricted: false, date: "1940-08-05", item: { rights_advisory: YES, contributors: ["Todd, Charles L., 1911-2004 (Collector)", "Robertson, Flora (Performer)"], location: ["California -- Shafter"], notes: ["Mrs. Flora Robertson talking."], ...item }, ...more });
const answer = (body: unknown, status = 200, headers: Record<string, string> = {}) => ({ ok: status < 400, status, headers: { get: (n: string) => headers[n.toLowerCase()] ?? null }, json: async () => body, body: body instanceof Uint8Array ? new Response(body as unknown as BodyInit).body : null });
const words = (t: string, gap = 0.05): VoiceWord[] => t.split(" ").map((w, i) => [w, i * 0.4, i * 0.4 + 0.4 - gap]);

test("only the Library's one plain yes lets a recording be used: anything else, and no word at all, is a no", () => {
  assert.equal(isFree({ rights_advisory: YES }), true);
  assert.equal(isFree({ rights_advisory: [YES] }), true);
  for (const no of [{}, { rights_advisory: [] }, { rights_advisory: "Restrictions apply. Refer to https://lccn.loc.gov/2024655331" }, { rights_advisory: ["Duplication of collection materials may be governed by copyright and other restrictions."] }, { rights_advisory: [YES, "Restrictions apply."] }, { rights_advisory: "There are no known restrictions on use or reproduction except for broadcast." }, { rights_advisory: YES, access_restricted: true }, { rights_advisory: YES, download_restricted: true }]) assert.equal(isFree(no), false, JSON.stringify(no));
});

test("who is speaking is somebody the record says speaks, and never whoever held the microphone", () => {
  assert.equal(speakersOf({ contributor_names: ["Todd, Charles L., 1911-2004 (Collector)", "Robertson, Flora (Performer)"] }), "Flora Robertson");
  assert.equal(speakersOf({ contributor_names: ["Harris, Eugene, 1926- interviewee", "Peterson, Betsy, 1953- interviewer", "Occupational Folklife Project, sponsor"] }), "Eugene Harris");
  assert.equal(speakersOf({ contributor_names: ["Cordova, Joe (Interviewee)", "Cordova, Alisandra (Interviewee)"] }), "Joe Cordova and Alisandra Cordova");
  assert.equal(speakersOf({ contributor_names: ["Sonkin, Robert (Collector)"] }), null);
  assert.equal(speakersOf({ contributor_names: ["A, B (Speaker)", "C, D (Speaker)", "E, F (Speaker)"] }), null, "three voices is a name the person has to choose");
});

test("a search is its telling words, asked again with fewer until something comes back, and a Library that is down is not one that found nothing", async () => {
  assert.deepEqual(locAsks("The farmers remember the dust storms of the 1930s"), ["farmers remember dust", "farmers remember", "farmers"]);
  const asked: string[] = [];
  const get: LocGet = async (u) => (asked.push(new URL(u).searchParams.get("q")!), answer({ results: asked.length < 3 ? [] : [rec("a01")] }));
  const got = await locSearch(get, "The farmers remember the dust storms");
  assert.deepEqual([asked, got.asked, got.list.map((r) => [r.id, r.who, r.made, r.place])], [["farmers remember dust", "farmers remember", "farmers"], "farmers", [["a01", "Flora Robertson", "1940", "Shafter, California"]]]);
  await assert.rejects(locSearch(async () => answer({}, 503), "dust storm"), /503/);
  await assert.rejects(locSearch(async () => answer({ nothing: 1 }), "dust storm"));
});

test("what is listed is people talking, the ones that can be used first", () => {
  assert.equal(isTalk({ title: "Strike up the band", partof: ["national jukebox"], item: {} }), false);
  assert.equal(isTalk({ title: "Rose's feelings about the strike", item: { genre: ["Interviews"] } }), true);
  const list = readLoc({ results: [rec("no1", { rights_advisory: "Restrictions apply." }), rec("yes1"), rec("yes1"), rec("song", { genre: ["Songs"] }, { title: "A ballad" }), rec("book", {}, { online_format: ["pdf"] }), { id: "http://lccn.loc.gov/2022", title: "x", online_format: ["audio"] }] });
  assert.deepEqual(list.map((r) => [r.id, r.free]), [["yes1", true], ["no1", false]]);
});

test("before a byte is copied the record is read again, and only a file on the Library's own shelf is opened", async () => {
  const one = (item: object, resources: object[]) => locItem(async () => answer({ item: { title: "T", rights_advisory: YES, ...item }, resources }), "a01");
  const mp3 = "https://tile.loc.gov/a.mp3";
  assert.deepEqual((await one({}, [{ audio: mp3 }, { audio: "https://elsewhere.example/b.mp3" }, { audio: "https://tile.loc.gov/c.wav" }]) as { sounds: string[] }).sounds, [mp3]);
  assert.deepEqual(await one({ rights_advisory: "Restrictions apply." }, [{ audio: mp3 }]), { problem: "rights" });
  assert.deepEqual(await one({}, []), { problem: "file" });
  let asked = 0;
  assert.deepEqual(await locItem(async () => (asked++, answer({})), "../../etc"), { problem: "none" });
  assert.equal(asked, 0);
  const file = new Uint8Array(10);
  const opened = await locOpen(async (u) => (u.endsWith("gone.mp3") ? answer(null, 404) : answer(file, 200, { "content-length": "10" })), ["https://tile.loc.gov/gone.mp3", mp3]);
  assert.equal("size" in opened && opened.size, 10, "a first file that isn't there gives way to the next");
  assert.deepEqual(await locOpen(async () => answer(file, 200, { "content-length": "999" }), [mp3], 100), { problem: "big" });
});

test("Scout asks the Library in turn, one search a shot and three a round, and brings back places somebody talks, never a quote", async () => {
  const r = (adapter: string, beatId: string, query: string) => ({ adapter, beatId, query });
  assert.deepEqual(locShare([r("loc", "a", "1"), r("youtube", "a", "1"), r("loc", "a", "2"), r("loc", "b", "3"), r("loc", "c", "4"), r("loc", "d", "5")]).map((x) => x.adapter[0] + x.query), ["l1", "y1", "l3", "l4"]);
  forgetLocTurns();
  let t = 0;
  const at: number[] = [], a = locAdapter({ clock: { now: () => t, sleep: async (ms) => void (t += ms) }, get: async () => (at.push(t), answer({ results: [rec("a01"), rec("b01", { rights_advisory: "Restrictions apply." })] })) });
  const [one] = await Promise.all([a.search("dust storm", "direct"), a.search("dust lamp", "direct")]);
  assert.deepEqual(at, [0, LOC_GAP_MS]);
  assert.deepEqual(one.map((c) => [c.externalId, c.transcript, Boolean(c.licence)]), [["a01", "none", true], ["b01", "none", false]]);
  const job = src("src", "scout-job.ts");
  assert.ok(job.includes('["loc", locAdapter()]') && job.includes("locShare(gdeltShare(requests))") && job.includes("LOC_FAMILIES.includes(q.family)"));
});

test("what was said is cut where sentences end, where the speaker stops, and where a full stop was missed; and no line is longer than a shot", () => {
  const w = words("We looked in the north. Such a huge black cloud Just looked like smoke out of Oklahoma that day.");
  assert.deepEqual(voiceLines(w).map((l) => l.text), ["We looked in the north.", "Such a huge black cloud", "Just looked like smoke out of Oklahoma that day."]);
  const stop = words("and we waited for so long then we just gave up");
  for (let i = 6; i < stop.length; i++) stop[i] = [stop[i][0], stop[i][1] + 2, stop[i][2] + 2];
  assert.deepEqual(voiceLines(stop).map((l) => l.text), ["and we waited for so long", "then we just gave up"]);
  const long = voiceLines(words(Array.from({ length: 120 }, (_, i) => `word${i}`).join(" ")));
  assert.ok(long.length >= 3 && long.every((l) => l.e - l.s <= LINE_MOST_S));
  assert.deepEqual([long[0].from, long.at(-1)!.to, long.every((l, i) => !i || l.from === long[i - 1].to + 1)], [0, 119, true], "every word is in one line and none is in two");
  assert.deepEqual(voiceLines(words("Yes. Well, that was how it went for us.")).map((l) => l.text), ["Yes. Well, that was how it went for us."]);
  assert.deepEqual(closestLines(voiceLines(w), "Smoke over Oklahoma").map((l) => l.from), [10]);
  assert.deepEqual(closestLines(voiceLines(w), "A harbour at night"), []);
});

test("a line is cut with the quiet either side of it, and none of anybody else's words", () => {
  const w: VoiceWord[] = [["Before.", 0, 1], ["The", 3, 3.2], ["dust", 3.2, 3.6], ["came", 3.6, 4], ["in.", 4, 4.2], ["After", 4.5, 5]];
  const at = cutOf(w, { from: 1, to: 4 }, 60);
  assert.deepEqual(at, { from: 2.65, to: 4.425 });
  assert.ok(at.from > 1 && at.to < 4.5);
  assert.deepEqual(cutOf(w, { from: 5, to: 5 }, 5.2), { from: 4.32, to: 5.15 }, "the end of the tape is the end");
  assert.ok(cutOf([["a", 0, 1], ["b", 1, 2], ["c", 2, 3]], { from: 1, to: 1 }, 9).to > 2, "words with no quiet between them still leave something to fade over");
});

test("the machine sets a line to one level by one amount, and the film's last clean-up leaves it there", () => {
  assert.equal(box.gainFor(-30), 12);
  assert.equal(box.gainFor(-60), box.VOICE_GAIN_MOST);
  assert.equal(box.gainFor(null), 0);
  assert.equal(box.loudnessIn('[Parsed_loudnorm_3 @ 0x1]\n{\n\t"input_i" : "-23.40",\n\t"input_tp" : "-3.1"\n}'), -23.4);
  assert.equal(box.loudnessIn('{ "input_i" : "-inf" }'), null);
  assert.equal(box.loudnessIn("nothing"), null);
  /* Only filters and options the machine's older ffmpeg has: the first cut on the live site failed on one it hadn't. */
  /* A step this ffmpeg refuses is tried again plainly, and says so. */
  assert.ok(box.voiceMeasure(box.VOICE_PLAIN) === "highpass=f=90,lowpass=f=9000,loudnorm=print_format=json" && box.voiceFilter(0, 5, box.VOICE_PLAIN).startsWith("highpass=f=90,lowpass=f=9000,volume=0.00dB"));
  assert.equal(box.whyFailed("frame= 1\n[afftdn @ 0x1] Invalid argument\nsize=N/A\nConversion failed!"), "[afftdn @ 0x1] Invalid argument | Conversion failed!");
  const cutter = src("container", "render.mjs").split("async function voiceLine")[1].split("async function shotsIn")[0];
  assert.ok(cutter.includes("clean = VOICE_PLAIN;") && cutter.includes('"x-voice-note"') && cutter.includes("if (clean === VOICE_PLAIN) throw e;"));
  assert.ok(src("src", "index.ts").includes('if (cut.note) await keepError(') && src("src", "film-voices.ts").includes('res.headers.get("x-voice-note")'));
  assert.ok(box.VOICE_MEASURE.endsWith("loudnorm=print_format=json") && !/ebur128|framelog/.test(box.VOICE_MEASURE + src("container", "render.mjs").split("async function voiceLine")[1].split("async function shotsIn")[0]));
  const f = box.voiceFilter(6, 5);
  assert.ok(!/loudnorm|compressor|dynaudnorm/.test(f) && f.includes("volume=6.00dB") && f.includes("afade=t=out:st=4.700"), f);
  assert.deepEqual([box.voiceAsk({ from: 1, to: 5 }), box.voiceAsk({ from: 5, to: 1 }), box.voiceAsk({ from: 0, to: 500 })], [{ from: 1, seconds: 4 }, null, null]);
  assert.deepEqual(box.enhanceArgs("loudnorm", undefined), ["-af", "loudnorm"], "a film with no recording is cleaned up as it always was");
  const g = box.enhanceArgs("loudnorm", [[2, 6]]).join(" ");
  assert.ok(g.includes("loudnorm") && g.includes("volume=0:enable='between(t,2.000,6.000)'") && g.includes("enable='not(between(t,2.000,6.000))'"));
  const r = src("container", "render.mjs");
  assert.ok(r.includes('if (path === "/voice") return voiceLine(body, res);') && src("container", "Dockerfile").includes("COPY voice.mjs ."));
  assert.equal(r.split("enhanceArgs(ENHANCE_FILTERS, plan.steady)").length, 3, "with captions and without");
});

async function film() {
  const raw = new DatabaseSync(":memory:");
  realSchema(raw);
  const db = fakeD1(raw) as unknown as D1Database;
  const id = await createFilmFromScript(db, "u1", { title: "The Dust Bowl", script: "The grass held the soil.\n\nThen the wind came.\n\nThe cattle died.\n\nThey left." });
  const plan = (await getFilmPlan(db, id))!, s = plan.sections[0].id;
  const files = new Map<string, number>();
  const MEDIA = { put: async (k: string, body: unknown) => void files.set(k, body instanceof ReadableStream ? new Uint8Array(await new Response(body).arrayBuffer()).length : 1), head: async (k: string) => (files.has(k) ? { size: files.get(k) } : null), delete: async (k: string) => void files.delete(k) };
  const voice = (says: string, who = "Flora Robertson"): { key: string; ms: number; voice: TakeVoice } => ({ key: `u/u1/films/${id}/voices/v-${says.length}.m4a`, ms: 6400, voice: { voiceId: "v", from: 0, to: 4, who, sub: "Recorded in 1940", credit: voiceCredit({ who, made: "1940" }), url: "https://www.loc.gov/item/a01/", licence: "L", says } });
  const at = (i: number) => ({ section: s, i });
  const now = async () => filmNow(db, id, (await getFilmPlan(db, id))!);
  return { raw, db, id, plan, s, files, MEDIA, voice, at, now, env: { DB: db, MEDIA } as never };
}

(globalThis as { FixedLengthStream?: unknown }).FixedLengthStream ??= class extends TransformStream { constructor(_: number) { super(); } };

test("a recording is copied and listened to once; its record is what says who and when; and every way it can fail says so and can be tried again", async () => {
  const f = await film();
  const a = await askVoice(f.db, "u1", f.id, { id: "a01", title: "T", url: "https://www.loc.gov/item/a01/" }, 1000);
  assert.equal(a.send, true);
  assert.deepEqual(await askVoice(f.db, "u1", f.id, { id: "a01", title: "T", url: "x" }, 2000), { id: a.id, send: false });
  const msg = { userId: "u1", projectId: f.id, id: a.id, jobId: "j" };
  let free = false, heard = 0, copies = 0;
  const get: LocGet = async (u) => (u.includes("tile.loc.gov") ? (copies++, answer(new Uint8Array(10), 200, { "content-length": "10" })) : answer({ item: { title: "Interview", date: "1940-08-05", rights_advisory: free ? YES : "Restrictions apply.", contributor_names: ["Robertson, Flora (Performer)"] }, resources: [{ audio: "https://tile.loc.gov/a.mp3" }] }));
  let works = false;
  const hear = async () => { heard++; if (!works) throw new Error("no"); return { duration: 60, segments: [{ start: 0, end: 2, text: "The dust was thick.", words: [{ word: "The", start: 0, end: 0.4 }, { word: "dust", start: 0.4, end: 0.9 }, { word: "was", start: 0.9, end: 1.2 }, { word: "thick.", start: 1.2, end: 2 }] }] }; };
  assert.equal(await runVoice(f.env, msg, get, hear), false);
  assert.deepEqual([voiceNow((await filmVoice(f.db, f.id, a.id))!).why, copies, heard, f.files.size], [VOICE_PROBLEMS.rights, 0, 0, 0], "a no is a no before anything is copied");
  free = true;
  assert.equal((await askVoice(f.db, "u1", f.id, { id: "a01", title: "T", url: "x" })).send, true);
  assert.equal(await runVoice(f.env, msg, get, hear), false);
  assert.equal((await filmVoice(f.db, f.id, a.id))!.why, VOICE_PROBLEMS.heard);
  works = true;
  await askVoice(f.db, "u1", f.id, { id: "a01", title: "T", url: "x" });
  assert.equal(await runVoice(f.env, msg, get, hear), true);
  assert.equal(await runVoice(f.env, msg, get, hear), true);
  assert.deepEqual([copies, heard], [1, 2], "copied once, and not listened to again once it has been");
  const v = (await filmVoice(f.db, f.id, a.id))!;
  assert.deepEqual([v.who, v.made, v.words?.length, voiceNow(v).state], ["Flora Robertson", "1940", 4, "ready"]);
  assert.equal(await storedBytes(f.db, "u1"), 10);
  assert.equal((f.raw.prepare("SELECT source_minutes AS m FROM usage_events WHERE job_type = 'transcribe'").get() as { m: number }).m, 1, "counted as a minute read, once");
  await assert.rejects(runVoice(f.env, { ...msg, userId: "u2" }, get, hear));
  assert.deepEqual(voiceNow({ words: null, why: null, askedAt: 0 }, VOICE_STALE_MS + 1), { state: "failed", why: VOICE_STOPPED });
});

test("a plan with no reading left is told so, and nothing is listened to", async () => {
  const f = await film();
  f.raw.prepare("INSERT INTO usage_events (id, user_id, job_type, source_minutes, unit_prices, cost_usd, created_at) VALUES ('x', 'u1', 'transcribe', 100000, '{}', 0, ?)").run(Date.now());
  const a = await askVoice(f.db, "u1", f.id, { id: "a01", title: "T", url: "x" });
  let heard = 0;
  const get: LocGet = async (u) => (u.includes("tile") ? answer(new Uint8Array(10), 200, { "content-length": "10" }) : answer({ item: { title: "I", rights_advisory: YES }, resources: [{ audio: "https://tile.loc.gov/a.mp3" }] }));
  assert.equal(await runVoice(f.env, { userId: "u1", projectId: f.id, id: a.id, jobId: "j" }, get, async () => (heard++, { segments: [], duration: 1 })), false);
  assert.equal(heard, 0);
  assert.match((await filmVoice(f.db, f.id, a.id))!.why!, /footage-hour/);
});

test("a search is kept and not asked twice, and one that failed says which way", async () => {
  const f = await film(), a = await askSearch(f.db, f.id, "dust storm");
  const msg = { userId: "u1", projectId: f.id, id: a.id };
  assert.equal(await runVoiceSearch(f.env, msg, async () => answer({}, 429)), false);
  assert.equal((await voiceSearch(f.db, f.id, "dust storm"))!.why, VOICE_PROBLEMS.often);
  const b = await askSearch(f.db, f.id, "dust storm");
  assert.equal(b.send, true);
  assert.equal(await runVoiceSearch(f.env, { ...msg, id: b.id }, async () => answer({ results: [rec("a01")] })), true);
  assert.deepEqual(await askSearch(f.db, f.id, "dust storm"), { id: b.id, send: false });
  assert.equal((await voiceSearch(f.db, f.id, "dust storm"))!.found?.length, 1);
});

test("a line of a recording tells the shot: its words, its sound, its length, its speaker's name once, and the credit always", async () => {
  const f = await film(), says = "We could not see one another.";
  const was = (await f.now()).film.sections[0].blocks[1];
  assert.equal(await voiceOnShot(f.db, f.id, f.plan, f.at(1), f.voice(says), 1000), true);
  await voiceOnShot(f.db, f.id, f.plan, f.at(3), f.voice("And then we left it all behind."), 2000);
  const now = await f.now(), b = now.film.sections[0].blocks[1], shots = shotsNow(now);
  assert.deepEqual([b.sound.text, b.sound.mode, b.sound.status, b.sound.voiced, b.picture.what === was.picture.what], [says, "vo", "rec", true, true]);
  assert.ok(b.dur >= 7, "the shot is as long as the line");
  assert.deepEqual([shots[1].sound.take, shots[1].sound.says, shots[1].speaker?.name, shots[3].speaker, shots[3].voice?.who], [`/media/${f.voice(says).key}`, "Flora Robertson, a recording", "Flora Robertson", undefined, "Flora Robertson"]);
  assert.deepEqual(shots.at(-1)!.roll, ["Credit: Flora Robertson, recorded 1940, Library of Congress"]);
  assert.ok(shotFrame(shots[1]).includes(">Flora Robertson<") && !shotFrame(shots[3]).includes("Flora"));
  assert.deepEqual(filmRenderPlan(shots).steady, [[shots[1].startS, shots[1].startS + shots[1].dur], [shots[3].startS, shots[3].startS + shots[3].dur]]);
  assert.equal(filmRenderPlan(shots.filter((s) => !s.voice)).steady, undefined);
  /* It isn't a line for the person to read. */
  assert.deepEqual(linesOf(now.film).map((l) => l.ref.i), [0, 2]);
  assert.equal(now.film.voice.recordedS, 0);
});

test("a film told in words still lets a real voice be heard", async () => {
  const f = await film();
  await switchWide(f.db, f.id, "voice" as never, false);
  await voiceOnShot(f.db, f.id, f.plan, f.at(1), f.voice("We could not see one another."), 1000);
  const plan = (await getFilmPlan(f.db, f.id))!, shots = shotsNow(await filmNow(f.db, f.id, plan));
  assert.deepEqual([shots[0].sound.mode, shots[1].sound.mode, Boolean(shots[1].sound.take), shots[1].kinetic], ["words", "vo", true, false]);
});

test("taken off, or the words rewritten, or its rule switched off: the recording is off the shot and what was there is back", async () => {
  const f = await film(), first = "Then the wind came.", says = "We could not see one another.";
  await addFilmTake(f.db, { projectId: f.id, ref: f.at(1), r2Key: "mine", durMs: 2000 }, 500);
  const seen = async () => { const n = await f.now(), s = shotsNow(n)[1]; return [s.sound.text, s.sound.take, Boolean(s.voice)]; };
  assert.deepEqual(await seen(), [first, "/media/mine", false]);
  await voiceOnShot(f.db, f.id, f.plan, f.at(1), f.voice(says), 1000);
  assert.equal((await seen())[2], true);
  assert.equal(await voiceOffShot(f.db, f.id, f.at(1), f.plan.acts.length), true);
  assert.deepEqual(await seen(), [first, "/media/mine", false], "the person's own take is heard again");
  await voiceOnShot(f.db, f.id, f.plan, f.at(1), f.voice(says), 2000);
  await editShot(f.db, f.id, f.plan, f.at(1), { line: "Something else." }, 3000);
  assert.deepEqual(await seen(), ["Something else.", null, false]);
  assert.equal((f.raw.prepare("SELECT COUNT(*) AS n FROM film_takes").get() as { n: number }).n, 3, "nothing is deleted");
  const rules = await getFilmRules(f.db, f.id, f.plan.acts.length);
  await setFilmRule(f.db, f.id, String(rules.find((r) => r.line === "Something else.")!.id), false);
  assert.deepEqual(await seen(), [says, `/media/${f.voice(says).key}`, true]);
});

test("a shot with no line has nothing for a voice to take the place of", async () => {
  const f = await film();
  await addFilmRule(f.db, f.id, { kind: "shot", section: f.s, block: 1, hear: "silence", text: "x" }, f.plan.acts.length, 10);
  assert.equal(await voiceOnShot(f.db, f.id, (await f.now()) && (await getFilmPlan(f.db, f.id))!, f.at(1), f.voice("Anything at all here.")), false);
});

test("three recordings in a row are said, two are not, and something else between them is all it takes", async () => {
  const f = await film(), { film: c } = await f.now(), k = (...i: number[]) => new Set(i.map((x) => `${f.s}:${x}`));
  assert.deepEqual([voiceRuns(c, k(0, 1)).length, voiceRuns(c, k(0, 1, 3)).length, voiceRuns(c, k(0, 1, 2)).map((r) => r.length)], [0, 0, [3]]);
  assert.deepEqual([wouldRun(c, k(0, 1), f.at(2)), wouldRun(c, k(0, 1), f.at(3)), wouldRun(c, k(0, 2), f.at(1))], [true, false, true]);
  assert.equal(voiceLints(c, k(0, 1)).length, 0);
  assert.match(voiceLints(c, k(0, 1, 2, 3))[0].text, /^4 recordings play one after another/);
});

test("the page: a press only on what can be used, a link for what can't, and nobody else's markup", async () => {
  const f = await film(), found = readLoc({ results: [rec("yes1", { notes: ["<b>hi</b>"] }), rec("no1", { rights_advisory: "Restrictions apply." })] });
  const page = (more: object = {}) => renderVoices({ projectId: f.id, at: "s1:1", line: "Then the wind came.", shows: "Wind", q: "dust", search: { id: "s", q: "dust", asked: "dust", found, why: null, askedAt: 0 }, scout: [], voices: [], open: null, step: null, why: null, runs: false, used: new Set(), ...more });
  const h = page();
  assert.equal(h.split(`>${VOICES_LISTEN}<`).length, 2);
  assert.ok(h.includes(VOICES_CANT) && h.includes("https://www.loc.gov/item/no1/") && !h.includes("<b>hi"));
  assert.ok(!h.includes(VOICES_RUN) && page({ runs: true }).includes(VOICES_RUN));
});

test("deleting the film takes the recording, the lines cut from it and its searches with it", async () => {
  const f = await film();
  f.files.set("rec", 5);
  f.raw.prepare("INSERT INTO film_voices (id, user_id, project_id, item_id, title, from_url, licence, r2_key, bytes, asked_at, created_at) VALUES ('v', 'u1', ?, 'a01', 'T', 'x', 'L', 'rec', 5, 1, 1)").run(f.id);
  await askSearch(f.db, f.id, "dust");
  const v = f.voice("We could not see one another.");
  f.files.set(v.key, 1);
  await voiceOnShot(f.db, f.id, f.plan, f.at(1), v, 1000);
  f.raw.prepare("UPDATE v2_projects SET deleted_at = 1 WHERE id = ?").run(f.id);
  assert.equal((await purge(f.env, "project", f.id, "u1")).ok, true);
  assert.equal(f.files.size, 0);
  for (const t of ["film_voices", "film_voice_searches"]) assert.equal((f.raw.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get() as { n: number }).n, 0, t);
});

test("a word with no time of its own gets a share of its segment", () => {
  assert.deepEqual(heardWords([{ start: 1, end: 3, text: "two words" }]), [["two", 1, 2], ["words", 2, 3]]);
});

test("the libraries: one list, a switch each that is kept, and a sentence of the ones that are asked", async () => {
  const { LIBRARY_IDS, LIBRARIES, librariesOff, librariesSay, setLibrary, isLibrary } = await import("../src/libraries.ts");
  const f = await film();
  assert.deepEqual([...(await librariesOff(f.db, "u1"))], []);
  await setLibrary(f.db, "u1", "loc", false);
  await setLibrary(f.db, "u1", "loc", false);
  await setLibrary(f.db, "u2", "nasa", false);
  assert.deepEqual([...(await librariesOff(f.db, "u1"))], ["loc"]);
  await setLibrary(f.db, "u1", "loc", true);
  assert.deepEqual([...(await librariesOff(f.db, "u1"))], []);
  assert.deepEqual([isLibrary("loc"), isLibrary("pixabay"), isLibrary(undefined)], [true, false, false]);
  assert.equal(librariesSay(new Set()), "Wikimedia Commons, NASA, the Internet Archive and the Library of Congress");
  assert.equal(librariesSay(new Set(["archive"] as const), ["Pixabay"]), "Wikimedia Commons, NASA, the Library of Congress and Pixabay");
  assert.equal(librariesSay(new Set(["commons", "nasa", "archive"] as const)), "the Library of Congress");
  assert.equal(librariesSay(new Set(LIBRARY_IDS)), "");
  for (const id of LIBRARY_IDS) assert.ok(LIBRARIES[id].name && LIBRARIES[id].has && LIBRARIES[id].terms);
  /* Off, nothing asks it: the shot's search and Scout both read the same set. */
  const route = src("src", "index.ts"), job = src("src", "scout-job.ts");
  assert.ok(route.includes('!libOff.has("commons") ? commonsFor(') && route.includes('libOff.has("nasa") ? null : nasaSearch(') && route.includes('libOff.has("archive") ? null : archiveSearch(') && route.includes('talky = ownLine(shotB) && !libOff.has("loc")'));
  assert.ok(job.includes('LOC_FAMILIES.includes(q.family) && !off.has("loc")') && job.includes("const off = await librariesOff(env.DB, job.userId);"));
});

test("on a shot, recordings are one group of the libraries' search and nothing else: no block until one is used", async () => {
  const { talkGroup, voiceBlock, TALK_HEAD, TALK_NEEDS, TALK_OPEN, VOICES_WAIT, VOICE_ON } = await import("../src/ui/pages/film-voices.ts");
  const found = readLoc({ results: [rec("yes1", {}, { image_url: ["https://elsewhere.example/x.jpg", "https://tile.loc.gov/a/b.jpg#h=1"] }), rec("yes2", { notes: ["<b>x</b>"] }), rec("no1", { rights_advisory: "Restrictions apply." })] });
  assert.equal(found[0].thumb, "https://tile.loc.gov/a/b.jpg#h=1");
  assert.equal(found[1].thumb, undefined);
  assert.equal(voiceBlock("p", "s1:0", null), "");
  assert.ok(voiceBlock("p", "s1:0", { who: "Flora", sub: "Recorded in 1940", url: "u", src: "/media/x" }).includes(VOICE_ON));
  assert.equal(talkGroup("p", "s1:0", "dust", null, []), "");
  const search = (more: object) => ({ id: "s", q: "dust", asked: "dust", found: null, why: null, askedAt: Date.now(), ...more });
  const waiting = talkGroup("p", "s1:0", "dust storm", search({}), []);
  assert.ok(waiting.includes('id="talk-wait"') && waiting.includes(VOICES_WAIT) && waiting.includes('data-src="/p/p/film/voices?at=s1%3A0&amp;q=dust%20storm"'.replace("&amp;", "&")));
  const h = talkGroup("p", "s1:0", "dust", search({ found }), [{ id: "v9", itemId: "yes2" } as never]);
  assert.ok(h.includes(TALK_HEAD) && h.includes('src="https://tile.loc.gov/a/b.jpg#h=1"') && h.includes("Sound only") && !h.includes("<b>x"));
  assert.equal(h.split(`>${TALK_OPEN}<`).length, 3, "one to listen to, one already listened to");
  assert.ok(h.includes("/film/voices?at=s1%3A0&v=v9") && h.split(TALK_NEEDS).length === 2);
  assert.ok(talkGroup("p", "s1:0", "dust", search({ why: "It didn’t answer." }), []).includes("It didn’t answer."));
  /* The page asks again by itself, once the answer is in, without asking the other libraries again. */
  assert.ok(src("src", "ui", "client.ts").includes('document.getElementById("talk-wait")'));
});
