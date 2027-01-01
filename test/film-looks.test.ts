/**
 * A PREVIEW THAT CAN BE TRUSTED (decision 187). In the person's terms: on a
 * shot this page can only play roughly I'm told so, and why; a finished copy
 * of that shot is made while I look; it is shown only while the shot is what
 * it was made from.
 */
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { askFinished, letGoLooks, lookPlan, LOOK_KEPT_MS, LOOK_LOST_MS, looksOf, LOOKS_A_DAY, runFilmLook, type LookAsk } from "../src/film-looks.ts";
import { whyRough } from "../src/film-rough.ts";
import { shotsNow, type PlayShot } from "../src/film-player.ts";
import { createFilmFromScript, filmNow, getFilmPlan } from "../src/film-store.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

const Y = (k: number): string => `https://www.youtube.com/watch?v=lookcheck0${k}`;
const shot = (o: object): PlayShot => ({ section: "s1", shot: 1, startS: 0, dur: 6, look: "clip", sound: { mode: "breathe", text: "" }, ...o }) as never;
const cuts = (n: number, o: object = {}) => Array.from({ length: n }, () => ({ image: "/media/a.mp4", credit: null, video: true, ...o }));

test("which shots a browser plays roughly, and what is on them that makes it so", () => {
  assert.equal(whyRough(shot({ clip: { src: "/media/a.mp4", fromS: 0 } })), null);
  assert.equal(whyRough(shot({ look: "picture", montage: { together: true, cuts: cuts(3) } })), "several clips at once");
  assert.equal(whyRough(shot({ look: "picture", dur: 4, montage: { cuts: cuts(3) } })), "fast cuts");
  assert.equal(whyRough(shot({ look: "picture", dur: 9, montage: { cuts: cuts(3) } })), null, "three seconds each is not fast");
  assert.equal(whyRough(shot({ look: "picture", dur: 4, montage: { cuts: cuts(4, { video: undefined }) } })), null, "stills are drawn, and land when they should");
  assert.equal(whyRough(shot({ clip: { src: "a", fromS: 0, view: { box: [0, 0, 1, 1], push: 0, rate: 0.6 } } })), "a change of speed");
  assert.equal(whyRough(shot({ clip: { src: "a", fromS: 0 }, stutter: true })), "a stutter");
  const held = (hold: object) => shot({ clip: { src: "a", fromS: 0, view: { box: [0, 0, 1, 1], push: 0, hold } } });
  assert.equal(whyRough(held({ at: [] })), "a face held still");
  assert.equal(whyRough(held({ at: [], z: [1, 2] })), "going in close", "a screen that goes in close has no face in it");
  assert.equal(whyRough(shot({ scene: { key: "s1", at: 0 }, montage: { together: true, cuts: cuts(3) } })), null, "a section drawn as one scene is drawn by the same code either way");
});

async function world() {
  const raw = new DatabaseSync(":memory:");
  realSchema(raw);
  raw.exec("PRAGMA foreign_keys = OFF");
  raw.prepare("INSERT INTO v2_users (id,email,plan,created_at) VALUES ('u1','a@example.com','free',1)").run();
  const db = fakeD1(raw) as unknown as D1Database, files = new Map<string, string>(), sent: LookAsk[] = [];
  const env = { DB: db, MEDIA: { put: async (k: string, v: string) => void files.set(k, v), get: async (k: string) => (files.has(k) ? { text: async () => files.get(k)! } : null), delete: async (k: string) => void files.delete(k) } } as never;
  const id = await createFilmFromScript(db, "u1", { title: "t", claim: "", script: `# One\n\nThey all said it on the same day, in rooms that were nowhere near each other, and nobody noticed.\n[clip: A | ${Y(0)} | 0:02-0:06 | A | free]\n[then: B | ${Y(1)} | 0:02-0:06 | A | free]\n[side by side]\n\nNobody stopped him.\n[clip: C | ${Y(2)} | 0:02-0:06 | A | free | slow 60]\n\nAnd outside.\n[clip: D | ${Y(3)} | 0:02-0:06 | A | free]` });
  const now = async () => filmNow(db, id, (await getFilmPlan(db, id))!), sec = (await now()).film.sections[0].id;
  const put = raw.prepare("INSERT INTO film_clips (id,project_id,section,block,r2_key,mime,dur_ms,off,created_at,start_ms,own_sound,credit,licence,from_url,cut,look) VALUES (?,?,?,?,?,'video/mp4',12000,0,?,2000,0,'A','free',?,?,?)");
  put.run("c0", id, sec, 0, "k/0.mp4", 1, Y(0), 0, null); put.run("c1", id, sec, 0, "k/1.mp4", 2, Y(1), 1, null); put.run("c2", id, sec, 1, "k/2.mp4", 3, Y(2), null, '{"rate":0.6}'); put.run("c3", id, sec, 2, "k/3.mp4", 4, Y(3), null, null);
  return { raw, db, env, id, sec, now, files, sent, who: { userId: "u1", projectId: id }, send: async (m: LookAsk) => void sent.push(m) };
}

test("ACCEPTANCE: a copy is made of the shot asked for and of nothing else, one at a time, and once", async () => {
  const w = await world(), film = await w.now();
  assert.deepEqual((await looksOf(w.db, w.who, film)).map((l) => [l.at, l.state]), [[`${w.sec}:0`, "none"], [`${w.sec}:1`, "none"]], "the plain shot isn't one of them");
  assert.equal(await askFinished(w.env, w.who, film, `${w.sec}:2`, w.send), "none");
  assert.equal(await askFinished(w.env, w.who, film, `${w.sec}:0`, w.send), "making");
  assert.equal(await askFinished(w.env, w.who, film, `${w.sec}:0`, w.send), "making");
  assert.equal(await askFinished(w.env, w.who, film, `${w.sec}:1`, w.send), "busy");
  assert.equal(w.sent.length, 1);
  w.raw.prepare("UPDATE film_looks SET state = 'ready'").run();
  const got = (await looksOf(w.db, w.who, film))[0];
  assert.ok(got.state === "ready" && got.src === `/media/u/u1/films/${w.id}/looks/${w.sent[0].name}.mp4`);
  assert.equal(await askFinished(w.env, w.who, film, `${w.sec}:1`, w.send), "making", "and then the next");
});

test("ACCEPTANCE: a change to the shot means there is no copy of it, and a change to another leaves it", async () => {
  const w = await world();
  await askFinished(w.env, w.who, await w.now(), `${w.sec}:0`, w.send);
  w.raw.prepare("UPDATE film_looks SET state = 'ready'").run();
  w.raw.prepare("UPDATE film_clips SET start_ms = 3000 WHERE id = 'c2'").run();
  assert.equal((await looksOf(w.db, w.who, await w.now()))[0].state, "ready");
  w.raw.prepare("UPDATE film_clips SET start_ms = 3000 WHERE id = 'c1'").run();
  assert.equal((await looksOf(w.db, w.who, await w.now()))[0].state, "none", "an old copy is never shown for a new shot");
});

test("one that failed says so and is tried again only when asked, one that was lost counts as failed, and a day has only so many", async () => {
  const w = await world(), film = await w.now();
  await askFinished(w.env, w.who, film, `${w.sec}:0`, w.send);
  await runFilmLook(w.env, w.sent[0]);
  assert.equal((await looksOf(w.db, w.who, film))[0].state, "failed", "with no machine to make it");
  assert.equal(await askFinished(w.env, w.who, film, `${w.sec}:0`, w.send), "failed");
  assert.equal(await askFinished(w.env, w.who, film, `${w.sec}:0`, w.send, { again: true }), "making");
  assert.equal((await looksOf(w.db, w.who, film, Date.now() + LOOK_LOST_MS + 1000))[0].state, "failed");
  w.raw.prepare("DELETE FROM film_looks").run();
  for (let i = 0; i < LOOKS_A_DAY; i++) w.raw.prepare("INSERT INTO film_looks (project_id,name,user_id,state,at,used_at) VALUES ('p',?,'u1','ready',?,?)").run(`n${i}`, Date.now(), Date.now());
  assert.equal(await askFinished(w.env, w.who, film, `${w.sec}:0`, w.send), "many");
  assert.equal(await letGoLooks(w.env, Date.now() + LOOK_KEPT_MS + 1000), 40, "and what nobody has played for two weeks is let go, a few at a time");
});

test("a copy has nothing heard in it, and everything seen", async () => {
  const w = await world();
  await askFinished(w.env, w.who, await w.now(), `${w.sec}:0`, w.send);
  const plan = JSON.parse(w.files.get(`u/u1/films/${w.id}/looks/${w.sent[0].name}.json`)!);
  assert.ok(plan.cuts.length === 1 && plan.cuts[0].montageClips.pieces.length === 2 && plan.format === "mp4_720");
  assert.ok(!plan.music && !plan.carries && !plan.scores && !plan.enhance && !plan.cuts[0].voiceKey && (!plan.house || (plan.house.bed === null && plan.house.whooshes.length === 0)));
  assert.ok(shotsNow(await w.now())[0].montage?.together);
  const loud = lookPlan({ ...plan, cuts: [{ ...plan.cuts[0], voiceKey: "v", clip: { key: "k", sound: true } }] }, 0);
  assert.ok(loud.cuts[0].clip?.sound === false && !loud.cuts[0].voiceKey, "a clip heard in the video is not heard twice");
});
