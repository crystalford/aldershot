/**
 * WHOSE A CLIP IS, AND WHEN IT WAS PUT UP (decision 167).
 *
 * Acceptance in the person's terms: every clip my computer fetches brings its
 * channel and its upload date, without anything more being asked of YouTube;
 * and one switch puts them on every clip's credit, and takes them off.
 */
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { addFilmClip } from "../src/film-clips.ts";
import { asksIn, asksSay, filmAsks } from "../src/film-finish.ts";
import { shotsNow } from "../src/film-player.ts";
import { createFilmFromScript, filmNow, getFilmPlan } from "../src/film-store.ts";
import { undoAll } from "../src/film-watch-store.ts";
import { watchFilm } from "../src/film-watch.ts";
import { getWide, keepAsks, setWide, wideAsk } from "../src/film-wide.ts";
import { filmScript } from "../src/film-write.ts";
import { agentPs1 } from "../src/home-fetch-agent.ts";
import { claimNext, newFetcherKey, urlOfJob, wantedOf } from "../src/home-fetch.ts";
import { aboutsFor, dayOf, keepAbout, readAbout, videoKey, whoseClip } from "../src/video-about.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

const url = (k: string) => `https://www.youtube.com/watch?v=${k.padEnd(11, "0")}`, ABOUT = { title: "A walk", channel: "Café Nine", uploader: "x", channel_url: "https://www.youtube.com/@cafe", upload_date: "20190314", duration: 61.4 };
async function film(script: string) {
  const raw = new DatabaseSync(":memory:"); realSchema(raw); raw.exec("PRAGMA foreign_keys = OFF; INSERT INTO v2_users (id, email, created_at) VALUES ('u1', 'a@b.c', 0)");
  const db = fakeD1(raw) as unknown as D1Database, id = await createFilmFromScript(db, "u1", { title: "One", script }), now = async () => filmNow(db, id, (await getFilmPlan(db, id))!), n = await now();
  for (const w of wantedOf(n.film, n.finds, n.clips)) await addFilmClip(db, { projectId: id, ref: w.ref, ...(w.cut === undefined ? {} : { cut: w.cut }), key: `${/v=([a-z]+)/.exec(w.find.url)![1]}.mp4`, mime: "video/mp4", durMs: 60_000, startMs: w.find.startS * 1000, stock: { credit: w.find.channel || w.find.title || "www.youtube.com", url: w.find.url, licence: "free", note: "" } } as never);
  return { raw, db, id, now, shots: async () => shotsNow(await now()) };
}
const SCRIPT = `# One\n\nHe walked in at nine and nobody said a word to him about it at all.\n[clip: Him | ${url("him")} | 0:05-0:15 | unknown | free]\n\nShe had been there since six, and she had said nothing either.\n[clip: Her | ${url("her")} | 0:30-0:38 | The Library | free]`;

test("what a video's page says of it is read as it is, or not at all", () => {
  assert.deepEqual(readAbout(ABOUT), { title: "A walk", channel: "Café Nine", page: "https://www.youtube.com/@cafe", up: "2019-03-14", secs: 61 });
  assert.deepEqual(readAbout({ uploader: "Somebody", upload_date: "20191399", channel_url: "javascript:x" }), { title: null, channel: "Somebody", page: null, up: null, secs: null });
  for (const x of [null, "x", {}, { title: "only that" }, { upload_date: 20190314 }]) assert.equal(readAbout(x), null);
  assert.deepEqual([dayOf("2019-03-04"), dayOf("2019-3-4"), dayOf(null)], ["4 Mar 2019", null, null]);
  assert.deepEqual([videoKey("https://youtu.be/abcdefghijk?t=4"), videoKey("https://archive.org/details/x/?a#b")], ["abcdefghijk", "https://archive.org/details/x"]);
});

test("ACCEPTANCE: the computer says it with the clip, from the page it read to fetch it; it is kept for that person, by the video", async () => {
  const p = agentPs1("https://x.test"), jobRun = p.slice(p.indexOf("function Run-Job"), p.indexOf("function Run-Frames"));
  assert.match(jobRun, /--print-to-file', 'video:%\(\.\{title,channel,uploader,channel_url,upload_date,duration\}\)j'/);
  assert.equal((jobRun.match(/Run-Yt /g) ?? []).length, 1, "and YouTube is asked no more than it was");
  const f = await film(SCRIPT);
  await newFetcherKey(f.db, "u1", 1);
  f.raw.prepare("INSERT INTO home_fetch_jobs (id, user_id, project_id, section, block, url, at_s, status, created_at) VALUES ('a000000000000001', 'u1', 'p', 's1', 0, ?, 0, 'queued', 1)").run(url("him"));
  assert.ok(await claimNext(f.db, "u1", "7", 5_000));
  assert.deepEqual([await urlOfJob(f.db, "u1", "a000000000000001"), await urlOfJob(f.db, "u2", "a000000000000001")], [url("him"), null], "nobody else's");
  await keepAbout(f.db, "u1", `https://youtu.be/${"him".padEnd(11, "0")}`, readAbout(ABOUT)!);
  await keepAbout(f.db, "u1", url("him"), { title: null, channel: null, page: null, up: "2019-03-15", secs: null });
  await keepAbout(f.db, "u2", url("her"), readAbout(ABOUT)!);
  assert.deepEqual([...(await aboutsFor(f.db, f.id))], [["him00000000", { title: "A walk", channel: "Café Nine", page: "https://www.youtube.com/@cafe", up: "2019-03-15", secs: 61 }]]);
});

test("ACCEPTANCE: a clip credited to nobody is credited to its channel; one switch puts the channel and the date on every clip, and takes them off", async () => {
  const f = await film(SCRIPT), credits = async () => (await f.shots()).filter((s) => s.section).map((s) => s.credit);
  assert.deepEqual(await credits(), ["Credit: www.youtube.com", "Credit: The Library"]);
  await keepAbout(f.db, "u1", url("him"), readAbout(ABOUT)!);
  assert.deepEqual(await credits(), ["Credit: Café Nine", "Credit: The Library"]);
  await keepAbout(f.db, "u1", url("her"), readAbout({ ...ABOUT, channel: "Library Films", upload_date: "20200102" })!);
  assert.deepEqual(await credits(), ["Credit: Café Nine", "Credit: The Library"], "what the script says stands until it is asked for");
  /* The credits were at the end: asking for these asks for them on the picture. */
  await setWide(f.db, f.id, "credits", false, 10);
  assert.deepEqual((await f.shots()).at(-1)!.roll, ["Credit: Café Nine", "Credit: The Library"]);
  assert.equal(await setWide(f.db, f.id, "dates", true, 20), true);
  assert.deepEqual(await credits(), ["Credit: Café Nine, 14 Mar 2019", "Credit: Library Films, 2 Jan 2020"]);
  assert.equal((await f.shots()).at(-1)!.look, "clip", "all on the picture, so none roll");
  await setWide(f.db, f.id, "dates", false, 30);
  assert.deepEqual(await credits(), ["Credit: Café Nine", "Credit: The Library"]);
  assert.deepEqual(["Unknown", " ", "YouTube", "n/a", "Channel 4"].map((x) => whoseClip(x, url("him"), new Map([["him00000000", readAbout(ABOUT)!]]))), ["Café Nine", "Café Nine", "Café Nine", "Café Nine", "Channel 4"]);
});

test("clips cut together under a line each say their own", async () => {
  const f = await film(`# One\n\nHe walked in at nine and nobody said a word to him about it at all, not even her.\n[clip: Him | ${url("him")} | 0:05-0:15 | ? | free]\n[then: Her | ${url("her")} | 0:30-0:38 | The Library | free]`);
  await keepAbout(f.db, "u1", url("him"), readAbout(ABOUT)!);
  await setWide(f.db, f.id, "dates", true, 20);
  assert.deepEqual((await f.shots())[0].montage!.cuts.map((c) => c.credit), ["Credit: Café Nine, 14 Mar 2019", "Credit: The Library"], "one that isn't known is as it was");
});

test("asked for in a script, or in words, and put back", async () => {
  for (const cue of ["[clip dates]", "[Show the upload dates]", "[channel and date]", "[the clips' dates]"]) assert.deepEqual(asksIn(`${cue}\n\n# One`), { dates: true }, cue);
  for (const cue of ["[dates]", "[clip: dates]", "[clip dates: x]"]) assert.deepEqual(asksIn(`${cue}\n\n# One`), {}, cue);
  assert.ok(!(filmAsks("[clip dates]\n\n# One") as { script: string }).script.includes("dates"));
  assert.deepEqual(asksSay({ dates: true }, {}), ["Each clip’s credit gives its channel and the day it was put up."]);
  assert.deepEqual(["show the upload dates", "put the channel and date on each clip", "hide the dates on the clips", "stop showing when each clip was uploaded, no dates on videos", "the date is wrong", "make the clips shorter"].map((t) => { const a = wideAsk(t); return a?.rule === "dates" ? a.on : null; }), [true, true, false, false, null, null]);
  const f = await film(SCRIPT), was = watchFilm(await f.now());
  await keepAsks(f.db, f.id, { dates: true }, 50);
  assert.equal((await getWide(f.db, f.id)).dates, true);
  assert.match(filmScript(await f.now()), /^\[clip dates\]\n\n# One/);
  assert.ok(await undoAll(f.db, { id: f.id, title: "One", user_id: "u1" } as never, was, 99));
  assert.equal((await getWide(f.db, f.id)).dates, false);
});
