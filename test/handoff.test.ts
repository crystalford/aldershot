/**
 * FROM SOMEBODY TALKING TO THE VOICE (decision 102).
 *
 * In the person's terms: a clip that is heard is on for as long as it is
 * heard; two pieces of one story are cut straight together; and when somebody
 * finishes, the voice starts while they are still on screen.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { createFilmFromScript, filmNow, getFilmPlan } from "../src/film-store.ts";
import { attachFetched, queueWanted, wantedOf, type FetchJob } from "../src/home-fetch.ts";
import { clipsOfFind } from "../src/film-crew.ts";
import { shotsNow, type PlayShot } from "../src/film-player.ts";
import { HANDOFF, joinSays, soundCarries, withJoins } from "../src/film-joins.ts";
import { filmRenderPlan } from "../src/film-render.ts";
import { exactIn } from "../src/film-pace.ts";
import { WIDE_DEFAULT } from "../src/film-wide.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

const T0 = Date.now() - 100_000;
const url = (n: number) => `https://www.youtube.com/watch?v=handoffs00${n}`;
const heard = (n: number, t: string) => `"So we go to the car wash."\n[clip: Him | ${url(n)} | ${t} | A | public domain | own sound]`;
const quiet = (n: number, line = "This is projection, operating with almost nothing left in the way of a filter.") => `${line}\n[clip: Quiet | ${url(n)} | 1:00-1:09 | B | public domain]`;
async function filled(body: string) {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  const db = fakeD1(raw) as unknown as D1Database, id = await createFilmFromScript(db, "u1", { title: "T", script: `# Opening\n\n${body}` }), now = async () => filmNow(db, id, (await getFilmPlan(db, id))!);
  const n = await now();
  await queueWanted(db, "u1", id, wantedOf(n.film, n.finds, n.clips), T0);
  for (const j of raw.prepare("SELECT * FROM home_fetch_jobs ORDER BY rowid").all() as unknown as FetchJob[]) {
    const x = await now(), find = x.finds.filter((f) => f.ref.section === j.section && f.ref.i === j.block).at(-1)!, all = clipsOfFind(find), cut = all.findIndex((f) => f.url === j.url), key = `u/u1/${j.id}.mp4`;
    raw.prepare("UPDATE home_fetch_jobs SET status = 'done', r2_key = ?, seconds = 30 WHERE id = ?").run(key, j.id);
    const sync = x.film.sections[0].blocks[j.block].sound.mode === "sync";
    await attachFetched(db, { ...j, r2_key: key, seconds: 30 }, { find: all[cut], kind: "wanted", hasClip: false, sync, ...(find.then ? { cut } : {}) }, T0 + 50);
  }
  return { raw, now, shots: async () => shotsNow(await now()) };
}

test("a clip that is heard is on for as long as it is heard, and not the second it was rounded up to", async () => {
  const { shots, now } = await filled(`${heard(1, "5:27.3-5:32.3")}\n\n${heard(1, "5:55.4-5:59")}\n\n${heard(2, "1:00.2-1:04.8")}\n\n${quiet(3)}`);
  const [a, b, c, line] = await shots();
  assert.ok(Math.abs(a.dur - 5) < 0.011, `straight into the next piece of the same video: ${a.dur}`);
  assert.ok(Math.abs(b.dur - 3.9) < 0.011, `a moment before another video: ${b.dur}`);
  assert.ok(Math.abs(c.dur - 4.85) < 0.011, `less before the voice, which starts over him: ${c.dur}`);
  for (const [x, y] of [[a, b], [b, c], [c, line]]) assert.ok(Math.abs(x.startS + x.dur - y.startS) < 0.011, "end to end");
  assert.ok(Math.abs(b.heard!.to + b.heard!.go! - 3.6) < 0.011, "and all of it is heard");
  const n = await now();
  assert.ok(n.film.sections[0].blocks.every((x) => Number.isInteger(x.dur)), "the length on its page is still whole");
  /* One given a length by hand keeps it. */
  const only = (dur: number) => [...exactIn({ sections: [{ id: "s", blocks: [{ dur, sound: { mode: "sync" } }] }] } as never, () => ({ s: 4.6, from: "x" })).keys()];
  assert.deepEqual([only(5), only(8), only(3)], [["s:0"], [], []]);
  assert.ok((await (await filled(`${heard(1, "5:27.3-5:32.3")}\n\n${heard(1, "5:55-6:02")}\n\n${quiet(3)}`)).shots())[1].dur > 7, "one in whole seconds is as it was");
});

test("the voice starts while they are still on screen, and then the picture goes to what it is about", async () => {
  const { shots, raw, now } = await filled(`${heard(1, "5:27.3-5:32.3")}\n\n${quiet(3)}\n\n${quiet(4)}`);
  const [his, line, after] = await shots();
  assert.deepEqual({ ...line.mix!, from: 0 }, { src: his.clip!.src, from: 0, dur: HANDOFF.s, hold: true });
  assert.ok(Math.abs(line.mix!.from - (his.clip!.fromS + his.dur)) < 0.002, "going on from where he had got to");
  assert.equal(after.mix, undefined);
  /* Nobody has said the line yet: there is no voice for him to be under, so he is not heard. */
  assert.deepEqual([his.tail, his.under], [undefined, undefined]);
  assert.match(joinSays(line).join(" "), /The clip before it stays on screen for 1\.2 seconds as the line starts\./);
  const plan = filmRenderPlan(await shots()) as unknown as { cuts: Array<{ mix?: { hold?: true; key: string } }>; carries?: unknown[] };
  assert.equal(plan.cuts[1].mix!.hold, true);
  assert.equal(plan.carries, undefined);
  /* And once it is recorded he is, low and going. */
  const n = await now(), id = (raw.prepare("SELECT project_id AS p FROM film_clips").get() as { p: string }).p;
  raw.prepare("INSERT INTO film_takes (id, project_id, section, block, r2_key, dur_ms, created_at) VALUES ('t1', ?, ?, 1, 'u/u1/t1.webm', 4000, ?)").run(id, n.film.sections[0].id, Date.now());
  const said = await shots();
  assert.deepEqual([said[0].tail, said[0].under], [HANDOFF.s, HANDOFF.under]);
  assert.deepEqual(soundCarries(said).map((c) => [c.fade, c.gain, c.dur]), [["out", HANDOFF.under, HANDOFF.s]]);
  assert.equal((filmRenderPlan(said) as unknown as { carries: Array<{ gain: number }> }).carries[0].gain, HANDOFF.under);
  assert.match(joinSays(said[0]).join(" "), /goes on low for 1\.2 seconds under the voice/);
});

test("they stay only where it can be done and nothing is shown that shouldn't be", () => {
  const his = (o: object = {}, c: object = {}): PlayShot => ({ section: "s", shot: 1, startS: 0, dur: 5, look: "clip", clip: { src: "/media/a", durS: 30, fromS: 3, sound: true, stop: 4.7, ...c }, sound: { mode: "sync", text: "", says: "", take: null }, ...o }) as never;
  const line = (o: object = {}): PlayShot => ({ section: "s", shot: 2, startS: 5, dur: 6, look: "clip", clip: { src: "/media/b", durS: 30, fromS: 3, sound: false }, sound: { mode: "vo", text: "x", says: "", take: null }, ...o }) as never;
  const mix = (a: PlayShot, b: PlayShot) => withJoins([a, b])[1].mix;
  assert.equal(mix(his(), line())!.dur, 1.2);
  assert.equal(mix(his(), line({ dur: 2 }))!.dur, 0.8, "a short shot gives up less");
  assert.equal(mix(his(), line({ dur: 1.2 })), undefined, "and one shorter than that nothing");
  assert.equal(mix(his({}, { durS: 8.3 }), line()), undefined, "his file has to go on that long");
  assert.equal(mix(his({ over: "<g/>" }), line()), undefined, "a name covered on his clip is never shown bare");
  assert.equal(mix(his(), line({ over: "<g/>" })), undefined, "nor a year over the wrong picture");
  assert.equal(mix(his(), line({ section: "t" })), undefined, "a section starts with its own picture");
  assert.equal(mix(his(), line({ title: "<svg/>" })), undefined);
  assert.equal(mix(his(), line({ sound: { mode: "breathe", text: "", says: "", take: null } })), undefined, "nobody talks over a quiet shot");
  assert.equal(mix(his(), line({ look: "picture", clip: null })), undefined);
  const cuts = (o: object) => line({ look: "picture", clip: null, montage: { cuts: [{ image: "/media/b", video: true, credit: null, from: 3, ...o }, { image: "/media/c", video: true, credit: null, from: 3 }], edges: [0, 2.5] } });
  assert.equal(mix(his(), cuts({}))!.dur, 1, "clips cut together: a share of the first one");
  assert.equal(mix(his(), cuts({ corner: "2013" })), undefined);
  assert.equal(WIDE_DEFAULT.joins, true);
});
