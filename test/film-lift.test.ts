/**
 * MY VOICE FROM ONE VIDEO, OVER THE PICTURES OF OTHERS (src/film-lift.ts,
 * decision 192), with a stand-in for the machine that hears where the words are.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { connectServer } from "../src/connect-tools.ts";
import { quoteWords, type QuoteHeard } from "../src/clip-words.ts";
import { askLifts, lifted, liftsWrong, LIFT_FADE, runLifts, type LiftMachine } from "../src/film-lift.ts";
import { filmRenderPlan } from "../src/film-render.ts";
import { shotsNow } from "../src/film-player.ts";
import { filmNow, getFilmPlan } from "../src/film-store.ts";
import type { JobMessage } from "../src/queue.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

const L = (id: string): string => `https://aldershot.io/sources/${id}`;
/* What is said in each video: a word every half second from `at`, with other talk either side. */
const SAID: Record<string, { at: number; text: string }> = {
  "vlog-one": { at: 198.4, text: "so anyway well I'm trying to cut to infinite life and then we" },
  "vlog-two": { at: 12, text: "right the cutting room floor would be the machine you know" },
  "vlog-three": { at: 61, text: "um nobody told me that part was the film yeah" },
};
async function world(script: string, over: { fails?: string } = {}) {
  const raw = new DatabaseSync(":memory:"); realSchema(raw); raw.exec("PRAGMA foreign_keys = OFF");
  const db = fakeD1(raw) as unknown as D1Database;
  for (const u of ["ann", "bob"]) raw.prepare("INSERT INTO v2_users (id, email, plan, is_owner, created_at) VALUES (?, ?, 'studio', 0, 1)").run(u, `${u}@example.invalid`);
  const src = (id: string, user = "ann") => raw.prepare("INSERT INTO sources (id, user_id, title, origin, r2_key, proxy_r2_key, duration_s, transcript_state, created_at) VALUES (?, ?, ?, 'upload', ?, ?, 1200, 'ready', 1)").run(id, user, `The ${id}`, `u/${user}/${id}.mov`, `u/${user}/${id}.edit.mp4`);
  for (const id of [...Object.keys(SAID), "road-one", "field-one"]) src(id);
  src("bobs-one", "bob");
  const sent: JobMessage[] = [], files = new Map<string, unknown>(), cuts: Array<{ id: string; from: number; to: number; fade?: object }> = [];
  const chat = connectServer(db, "ann", "grant", "https://aldershot.io", null, null, undefined, async (m) => { sent.push(m); });
  const say = async (n: string, a: object) => { const r = await chat.call(n, a as never); return (r.content as Array<{ text: string }>)[0].text; };
  const started = await say("start_film", { title: "F", script }), id = /\/p\/([^/]+)\/film/.exec(started)?.[1] ?? "";
  const now = async () => filmNow(db, id, (await getFilmPlan(db, id))!);
  let window = { id: "", from: 0 };
  const machine: LiftMachine = {
    cut: async (url, at) => { const v = /ann\/([\w-]+)\.mov/.exec(url)![1]; if (v === over.fails) throw new Error("the machine is busy"); cuts.push({ id: v, ...at }); if (!at.fade) window = { id: v, from: at.from }; return new Uint8Array([cuts.length]); },
    find: async (_key, words, endMs): Promise<QuoteHeard> => {
      const s = SAID[window.id], all = quoteWords(s.text), i = all.findIndex((_, k) => words.every((w, n) => all[k + n] === w)), t = (k: number) => s.at + k * 0.5 - window.from;
      return { words: words.map((_, n) => (i < 0 ? [n * 0.4, n * 0.4 + 0.2, 0.02] : [t(i + n), t(i + n) + 0.42, 0.9])) as QuoteHeard["words"], before: i > 0 ? t(i - 1) + 0.42 : null, after: i >= 0 && i + words.length < all.length ? t(i + words.length) : null, levels: Array.from({ length: Math.round(endMs / 10) }, () => 0.1) };
    },
  };
  const env = { DB: db, MEDIA_PUBLIC_BASE: "https://m.test", MEDIA: { put: async (k: string, b: unknown) => void files.set(k, b), delete: async (k: string) => void files.delete(k) } as unknown as R2Bucket };
  const run = () => runLifts(env as never, "ann", id, machine);
  return { raw, db, id, now, sent, files, cuts, run, say, started };
}
const THREE = `# One

"Well I'm trying to cut to infinite life."
[voice: me, Aug 19 | ${L("vlog-one")} | 3:19-3:24]
[clip: Driving into the sun | ${L("road-one")} | 4:36-4:40 | me | free]
[then: Under the traffic light | ${L("road-one")} | 8:41-8:44 | me | free]

The cutting room floor would be the machine.
[voice: me | ${L("vlog-two")} | 0:12-0:17]
[clip: The field | ${L("field-one")} | 1:00-1:06 | me | free]

"Nobody told me that part was the film."
[voice: ${L("vlog-three")} | 1:01-1:06]
[clip: The road again | ${L("road-one")} | 2:00-2:06 | me | free]`;

test("ACCEPTANCE: three lines from three videos, each over another's pictures: whole words, the footage silent, in the player and in the file", async () => {
  const w = await world(THREE);
  assert.match(w.started, /voices it takes from their own videos/);
  assert.equal(w.sent.filter((m) => m.type === "film-lift").length, 1, "asked for as the film was started, once");
  assert.equal(await w.run(), 3);
  const now = await w.now(), shots = shotsNow(now), takes = now.takes;
  assert.deepEqual(takes.map((t) => t.verdict), ["matches", "matches", "matches"]);
  /* The second cut of each is the line: from before its first word to after its last, and never into the words either side. */
  for (const [k, id] of Object.keys(SAID).entries()) {
    const c = w.cuts.filter((x) => x.id === id)[1], words = quoteWords(["Well I'm trying to cut to infinite life.", "The cutting room floor would be the machine.", "Nobody told me that part was the film."][k]), all = quoteWords(SAID[id].text), i = all.findIndex((_, j) => words.every((x, n) => all[j + n] === x));
    const first = SAID[id].at + i * 0.5, last = SAID[id].at + (i + words.length - 1) * 0.5 + 0.42;
    assert.ok(c.from < first && c.from > first - 0.08, `${id} starts at ${c.from}, its first word at ${first}`);
    assert.ok(c.to > last && c.to < last + 0.08, `${id} ends at ${c.to}, its last word at ${last}`);
    assert.deepEqual(c.fade, LIFT_FADE);
  }
  /* Only that stretch of the video is asked for, with a little either side to look in. */
  assert.ok(w.cuts.every((c) => c.to - c.from <= 10.01));
  assert.ok(shots.every((s) => s.sound.take && s.sound.mode === "vo"), "every line has its voice, and no clip is heard");
  const plan = filmRenderPlan(shots) as unknown as { cuts: Array<{ voiceKey?: string; clip?: { own?: boolean } }> };
  assert.equal(new Set(plan.cuts.map((c) => c.voiceKey)).size, 3);
  /* The line's marks are off it, and its pictures cut where a phrase starts, as under any line that is recorded. */
  assert.equal(now.film.sections[0].blocks[0].sound.text, "Well I'm trying to cut to infinite life.");
  assert.equal(shots[0].montage?.cuts.length, 2);
  /* Done: nothing is left to ask for, and it is not done twice. */
  assert.deepEqual(await askLifts(w.db, async () => assert.fail("asked again"), "ann", w.id, now), { put: 0, sent: false });
  assert.equal(w.cuts.length, 6);
});

test("words that aren't in it leave the line silent and say so; exact takes the times as they are", async () => {
  const w = await world(`# One\n\nI never said this at all.\n[voice: ${L("vlog-one")} | 3:19-3:24]\n[clip: The road | ${L("road-one")} | 1:00-1:04 | me | free]\n\nNor this one here.\n[voice: ${L("vlog-one")} | 3:19-3:22.5 | exact]\n[clip: The road | ${L("road-one")} | 2:00-2:04 | me | free]`);
  await w.run();
  const now = await w.now(), wrong = await liftsWrong(w.db, w.id, now.film);
  assert.deepEqual(now.takes.map((t) => t.ref.i), [1]);
  assert.equal(now.takes[0].durMs, 3500);
  assert.deepEqual(wrong.map((x) => x.ref.i), [0]);
  assert.match(wrong[0].why, /weren’t heard in “The vlog-one” from 3:19 to 3:24/);
  w.raw.exec("UPDATE jobs SET state = 'done', finished_at = 1");
  assert.equal([...w.files.keys()].length, 1, "what was looked in and had nothing in it isn't kept");
  assert.deepEqual(await askLifts(w.db, async () => assert.fail("asked again"), "ann", w.id, now), { put: 0, sent: false });
});

test("somebody else's video is never listened to; one line failing leaves the others done and is asked for again", async () => {
  const w = await world(`# One\n\nWell I'm trying to cut to infinite life.\n[voice: ${L("bobs-one")} | 3:19-3:24]\n\nThe cutting room floor would be the machine.\n[voice: ${L("vlog-two")} | 0:12-0:17]\n\nNobody told me that part was the film.\n[voice: ${L("vlog-three")} | 1:01-1:06]`, { fails: "vlog-two" });
  await assert.rejects(w.run(), /busy/);
  const now = await w.now();
  assert.deepEqual(now.takes.map((t) => t.ref.i), [2]);
  assert.match((await liftsWrong(w.db, w.id, now.film))[0].why, /isn’t on your Footage/);
  assert.ok(!w.cuts.some((c) => c.id === "bobs-one"));
  let again = 0;
  w.raw.exec("UPDATE jobs SET state = 'failed', finished_at = 1");
  assert.equal((await askLifts(w.db, async () => { again++; }, "ann", w.id, now)).sent, true);
  assert.equal(again, 1);
});

test("it survives the script: said back as it was written, kept through a change, and a line said again elsewhere isn't lifted again", async () => {
  const w = await world(THREE);
  await w.run();
  const said = await w.say("get_film", { film_id: w.id });
  for (const l of [`[voice: me, Aug 19 | ${L("vlog-one")} | 3:19-3:24]`, `[voice: ${L("vlog-three")} | 1:01-1:06]`]) assert.ok(said.includes(l), l);
  const script = said.slice(said.indexOf("# One"));
  await w.say("change_script", { film_id: w.id, script: `${script}\n\nAnd that was it.` });
  const now = await w.now();
  assert.equal(lifted(now.film).length, 3);
  assert.deepEqual(await askLifts(w.db, async () => assert.fail("asked again"), "ann", w.id, now), { put: 0, sent: false });
  /* Other words on it are looked for. */
  w.raw.exec("UPDATE jobs SET state = 'done', finished_at = 1");
  await w.say("change_script", { film_id: w.id, script: script.replace("would be the machine", "would be") });
  assert.equal(w.sent.filter((m) => m.type === "film-lift").length, 2);
  assert.equal(await w.run(), 1);
});

test("a voice that can't be one is said, before anything is made", async () => {
  const bad = async (cue: string, line = "I said it.") => (await world(`# One\n\n${line}\n${cue}`)).started;
  assert.match(await bad("[voice: me | 3:18-3:24]"), /needs the address of a video on your Footage page/);
  assert.match(await bad("[voice: me | https://www.youtube.com/watch?v=aaaaaaaaaaa | 3:18-3:24]"), /needs the address of a video on your Footage page/);
  assert.match(await bad(`[voice: ${L("vlog-one")} | 3:18]`), /starts and ends/);
  assert.match(await bad(`[voice: ${L("vlog-one")} | 3:18-5:24]`), /longer than one line/);
  assert.match(await bad(`[voice: ${L("vlog-one")} | 3:18-3:24]\n[clip: Him | ${L("road-one")} | 1:00-1:04 | me | free | own sound]`), /under a clip that is heard/);
});
