/**
 * THE FILM'S LIST IS A LIST YOU CAN SEE (src/ui/pages/film.ts,
 * src/ui/pages/film-player.ts): every shot's row carries its own frame, a
 * row plays the film from its shot, and the row of the shot that is on is
 * lit and brought into view. The owner, of the list before this: "you don't
 * even see little thumbnails per block… if I click the right button to the
 * next block, you don't see that being affected in the middle column".
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { createFilmFromScript, editShot, filmNow, getFilmPlan } from "../src/film-store.ts";
import { shotsNow, type PlayShot } from "../src/film-player.ts";
import { shotFrame } from "../src/film-render.ts";
import { CLIP_SOUND, IN_SCENE, IN_SCENE_TAG, NEEDS_PICTURE, NEEDS_VOICE, NOBODY, renderFilm, scenePicsOf, shotThumb } from "../src/ui/pages/film.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

async function film() {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  const db = fakeD1(raw) as unknown as D1Database;
  const id = await createFilmFromScript(db, "u1", { title: "The Dust Bowl", script: "The grass held the soil.\n\nThen the wind came.\n\n# The road\n\nSo they packed the car <b>and</b> went west." });
  const plan = (await getFilmPlan(db, id))!;
  await editShot(db, id, plan, { section: plan.sections[0].id, i: 1 }, { kind: "wanted", what: "A wall of dust over a town" });
  const now = await filmNow(db, id, (await getFilmPlan(db, id))!);
  return { id, now, plan: (await getFilmPlan(db, id))!, shots: shotsNow(now) };
}
const rowsOf = (html: string) => [...html.matchAll(/<div class="film-shot" data-shot="([^"]+)" data-play-from="([^"]+)"[\s\S]*?<span class="film-thumb"[^>]*>([\s\S]*?)<\/span>\s*<div style="flex:1;min-width:0">([\s\S]*?)<\/div>\s*<\/div>\s*<span/g)].map((m) => ({ at: m[1], from: Number(m[2]), thumb: m[3], words: m[4] }));

test("every shot's row carries the shot's own frame, where it is and when it starts", async () => {
  const f = await film();
  const html = renderFilm({ projectId: f.id, title: "The Dust Bowl", plan: f.plan, rules: f.now.rules } as never);
  const rows = rowsOf(html), real = f.shots.filter((s) => s.look !== "credits");
  assert.equal(rows.length, real.length);
  assert.ok(rows.length >= 3);
  for (const [i, r] of rows.entries()) {
    const s = real[i];
    assert.equal(r.at, `${s.section}:${s.shot - 1}`);
    assert.equal(r.from, s.startS);
    assert.equal(r.thumb, shotThumb(s), "the frame the film has for that shot, and no other's");
    assert.ok(r.thumb.startsWith("<svg") && r.thumb.includes('viewBox="0 0 960 540"'));
  }
  assert.notEqual(rows[0].thumb, rows[1].thumb);
  /* Each row says what its words are: a line is who says it, in quotes; what it lacks is said in words. */
  assert.match(rows[0].words, />You say<\/span><span[^>]*>“<span data-content>The grass held the soil\.<\/span>”<\/span>/);
  assert.ok(rows[1].words.includes(NEEDS_PICTURE) && rows[1].words.includes("Seen: <span data-content>A wall of dust over a town</span>"));
  assert.ok(rows[0].words.includes(NEEDS_VOICE));
  assert.ok(rows.at(-1)!.words.includes("&lt;b&gt;and&lt;/b&gt;") && !html.includes("car <b>and</b>"), "a line is text");
});

test("a shot's small frame is the film's own drawing of it; a still is asked for where it is kept; a clip is the clip, held where it plays from", async () => {
  const f = await film(), s = f.shots[0];
  const marked = (svg: string) => svg.replace(/<(text|tspan)\b/g, "<$1 data-content");
  assert.equal(shotThumb(s), marked(shotFrame(s, {})));
  assert.ok(/<text data-content/.test(shotThumb(s)) && !/<(text|tspan)(?! data-content)\b/.test(shotThumb(s)), "the words in a frame are the film's, and marked so");
  assert.equal(shotThumb(undefined), "");
  const told = shotThumb({ ...s, scene: { key: "k", at: 0 } } as PlayShot);
  assert.ok(told.includes(IN_SCENE) && !told.includes("<svg"), "a section told as one scene says so, at a size that can be read");
  const still = { ...s, look: "picture", image: "/media/u/u1/a b.jpg" } as PlayShot;
  assert.ok(shotThumb(still).includes('href="/media/u/u1/a b.jpg"') && shotThumb(still) !== shotThumb(s));
  const clip = { ...s, clip: { src: '/media/x".mp4', durS: 9, fromS: 4.5 } } as PlayShot;
  const v = shotThumb(clip);
  assert.ok(v.startsWith("<video muted playsinline") && v.includes('src="/media/x&quot;.mp4#t=4.5"') && !v.includes(" controls"), "no player of the browser's own, and nothing a file's name can break out of");
  assert.ok(shotThumb({ ...clip, clip: { ...clip.clip!, fromS: 0 } } as PlayShot).includes("#t=0.1"), "from its start, a frame with a picture in it");
});

test("a row says what its words are: a line you say, a line they say, words on the screen, or what is seen when nobody speaks", async () => {
  const f = await film();
  const page = (edit: (plan: typeof f.plan) => void) => { const plan = structuredClone(f.plan); edit(plan); return rowsOf(renderFilm({ projectId: f.id, title: "t", plan, rules: [] } as never)); };
  const first = (mode: string, text: string) => page((plan) => { plan.sections[0].blocks[0].sound = { ...plan.sections[0].blocks[0].sound, mode: mode as never, text }; })[0].words;
  assert.match(first("vo", "A line."), />You say<\/span><span[^>]*>“<span data-content>A line\.<\/span>”/);
  assert.match(first("sync", "We lit the lamp."), />They say<\/span><span[^>]*>“<span data-content>We lit the lamp\.<\/span>”/);
  assert.match(first("words", "1936"), />On screen<\/span><span[^>]*>“<span data-content>1936<\/span>”/);
  assert.match(page((plan) => { plan.sections[0].blocks[0].sound = { ...plan.sections[0].blocks[0].sound, mode: "vo" as never, text: "We lit the lamp.", voiced: true } as never; })[0].words, />A recording says<\/span><span[^>]*>“<span data-content>We lit the lamp\.<\/span>”/);
  const quiet = first("breathe", "It goes dark");
  assert.match(quiet, />Seen<\/span><span[^>]*><span data-content>It goes dark<\/span><\/span>/);
  assert.ok(quiet.includes(NOBODY) && !quiet.includes("“") && !quiet.includes(NEEDS_VOICE), "a description is not a line: no quotes, nobody to record");
  const clip = first("sync", "");
  assert.ok(clip.includes(">They say</span>") && clip.includes(CLIP_SOUND) && !clip.includes(NOBODY));
});

test("a section told as one scene shows that scene's own pictures on its shots, marked as the scene's", async () => {
  const f = await film(), s = f.shots[0];
  const inScene = { ...s, scene: { key: "k", at: 0 } } as PlayShot;
  const t = shotThumb(inScene, '/media/u/moon".jpg');
  assert.ok(t.startsWith('<img src="/media/u/moon&quot;.jpg"') && t.includes(IN_SCENE_TAG) && !t.includes(IN_SCENE));
  assert.ok(shotThumb(inScene).includes(IN_SCENE), "with no picture to show it still says what it is");
  assert.ok(!shotThumb(s, "/media/x.jpg").includes("<img"), "a shot with its own picture keeps it");
  const sec = f.plan.sections[0].id;
  assert.deepEqual(scenePicsOf([{ id: "a", section: sec, scene: {}, pictures: { old: "/o.jpg" }, at: 1 }, { id: "b", section: sec, scene: {}, pictures: { moon: "/m.jpg", edge: "/e.jpg" }, at: 2 }, { id: "c", section: "other", scene: {}, pictures: { x: "/x.jpg" }, at: 3 }], sec), ["/m.jpg", "/e.jpg"], "the newest scene on the section is the one that plays");
  assert.deepEqual(scenePicsOf([], sec), []);
});
