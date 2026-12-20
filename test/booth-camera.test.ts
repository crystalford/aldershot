/**
 * THE BOOTH'S CAMERA: a line read to camera is a filmed take, and a filmed
 * take is its shot's picture (src/film-takes.ts `takeFile`, `isFilmed`;
 * src/film-player.ts; src/ui/pages/booth.ts).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { filmNow, getFilmPlan, openSampleFilm } from "../src/film-store.ts";
import { addFilmClip } from "../src/film-clips.ts";
import { shotsNow } from "../src/film-player.ts";
import { addFilmTake, boothLine, filmTakes, isFilmed, setTakeLayout, takeFile, takeLayout, TAKE_LAYOUTS, TAKE_MOST_BYTES } from "../src/film-takes.ts";
import { filmRenderPlan } from "../src/film-render.ts";
import { boothWords, FILMED_SAYS, PROMPTER_EMPTY, REC_MODES, renderBooth } from "../src/ui/pages/booth.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

const open = async () => {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  const db = fakeD1(raw) as unknown as D1Database;
  const id = await openSampleFilm(db, "u1");
  const plan = (await getFilmPlan(db, id))!;
  const now = () => filmNow(db, id, plan);
  const line = boothLine((await now()).film, null)!;
  return { raw, db, id, plan, now, line };
};
const shotAt = (shots: ReturnType<typeof shotsNow>, film: Awaited<ReturnType<Awaited<ReturnType<typeof open>>["now"]>>["film"], ref: { section: string; i: number }) => {
  const s = film.sections.find((x) => x.id === ref.section)!;
  return shots.find((x) => x.section === ref.section && x.shot === ref.i + 1 && x.sceneTitle === s.title)!;
};

test("what the browser recorded decides what the take is, its file's ending and how much it may weigh", () => {
  assert.deepEqual(takeFile("video/webm;codecs=vp8,opus"), { mime: "video/webm", ext: "webm", most: TAKE_MOST_BYTES.filmed });
  assert.deepEqual(takeFile("VIDEO/MP4"), { mime: "video/mp4", ext: "mp4", most: TAKE_MOST_BYTES.filmed });
  assert.deepEqual(takeFile("audio/mp4"), { mime: "audio/mp4", ext: "mp4", most: TAKE_MOST_BYTES.sound });
  assert.deepEqual(takeFile("audio/ogg; codecs=opus"), { mime: "audio/ogg", ext: "ogg", most: TAKE_MOST_BYTES.sound });
  /* Anything else is the sound every take used to be, never a type somebody made up. */
  for (const t of [null, undefined, "", "text/html", "video/quicktime", "image/png"]) assert.deepEqual(takeFile(t), { mime: "audio/webm", ext: "webm", most: TAKE_MOST_BYTES.sound });
  assert.ok(TAKE_MOST_BYTES.filmed > TAKE_MOST_BYTES.sound);
  assert.equal(isFilmed({ mime: "video/webm" }), true);
  assert.equal(isFilmed({ mime: "audio/webm" }), false);
  assert.equal(isFilmed({}), false, "a take from before the camera is sound");
  assert.equal(isFilmed(null), false);
});

test("a take keeps what it is, and one stored before the camera reads as sound", async () => {
  const w = await open();
  await addFilmTake(w.db, { projectId: w.id, ref: w.line, r2Key: "k1.webm", durMs: 3000, mime: "video/webm", layout: "full" }, 1000);
  await addFilmTake(w.db, { projectId: w.id, ref: w.line, r2Key: "k2.webm", durMs: 3000 }, 2000);
  w.raw.prepare("INSERT INTO film_takes (id, project_id, section, block, r2_key, dur_ms, created_at) VALUES ('old', ?, ?, ?, 'k0.webm', 1, 500)").run(w.id, w.line.section, w.line.i);
  const takes = await filmTakes(w.db, w.id);
  assert.deepEqual(takes.map((t) => [t.r2Key, t.mime]), [["k0.webm", "audio/webm"], ["k1.webm", "video/webm"], ["k2.webm", "audio/webm"]]);
});

test("ACCEPTANCE: a filmed take is its shot's picture, in step with the voice, and it goes out that way", async () => {
  const w = await open();
  const before = await w.now();
  const was = shotAt(shotsNow(before), before.film, w.line);
  assert.notEqual(was.look, "clip", "the line's shot starts as whatever it was planned to show");

  /* Sound only: the picture doesn't change. */
  await addFilmTake(w.db, { projectId: w.id, ref: w.line, r2Key: "u/u1/films/f/s.webm", durMs: 3000, mime: "audio/webm" }, Date.now() - 4000);
  let now = await w.now();
  let sh = shotAt(shotsNow(now), now.film, w.line);
  assert.equal(sh.look, was.look);
  assert.equal(sh.sound.take, "/media/u/u1/films/f/s.webm");

  /* Filmed: the take is the picture, played from its start, quiet, with the same file heard as the voice. */
  await addFilmTake(w.db, { projectId: w.id, ref: w.line, r2Key: "u/u1/films/f/v.webm", durMs: 4200, mime: "video/webm", layout: "full" }, Date.now() - 2000);
  now = await w.now();
  sh = shotAt(shotsNow(now), now.film, w.line);
  assert.equal(sh.look, "clip");
  assert.deepEqual(sh.clip, { src: "/media/u/u1/films/f/v.webm", durS: 4.2, fromS: 0, sound: false });
  assert.equal(sh.sound.take, "/media/u/u1/films/f/v.webm");
  assert.equal(sh.label, "", "nothing says it is a placeholder: it is you");
  assert.equal(sh.faint, false);
  assert.equal(sh.embed ?? null, null);
  /* No other shot changed. */
  const others = (n: typeof now) => shotsNow(n).filter((x) => x !== shotAt(shotsNow(n), n.film, w.line)).map((x) => x.look + x.label).join("|");
  assert.equal(others(now).split("|").length, others(before).split("|").length);

  /* The render reads the same file twice: the picture from it, the voice from it. */
  const cut = filmRenderPlan(shotsNow(now)).cuts.find((c) => c.clipKey === "u/u1/films/f/v.webm");
  assert.ok(cut, "the filmed take is a clip in the render");
  assert.equal(cut!.voiceKey, "u/u1/films/f/v.webm");
  assert.equal(cut!.clip!.from, 0);
  assert.equal(cut!.clip!.sound, false);
});

test("a file of yours put on the shot after it was filmed is the later choice; one put on before gives way", async () => {
  const w = await open();
  /* A line over a shot of you: the one kind of shot both a clip and a filmed take can fill. */
  const you = { section: "s4", i: 0 };
  assert.equal((await w.now()).film.sections.find((s) => s.id === you.section)!.blocks[you.i].picture.kind, "you");
  const t = Date.now();
  await addFilmClip(w.db, { projectId: w.id, ref: you, key: "u/u1/films/f/clips/early.mp4", mime: "video/mp4", durMs: 5000 }, t - 9000);
  let now = await w.now();
  assert.equal(shotAt(shotsNow(now), now.film, you).clip?.src, "/media/u/u1/films/f/clips/early.mp4");
  await addFilmTake(w.db, { projectId: w.id, ref: you, r2Key: "u/u1/films/f/v.webm", durMs: 4000, mime: "video/webm", layout: "full" }, t - 6000);
  now = await w.now();
  assert.equal(shotAt(shotsNow(now), now.film, you).clip?.src, "/media/u/u1/films/f/v.webm", "filmed after the clip: the take");
  await addFilmClip(w.db, { projectId: w.id, ref: you, key: "u/u1/films/f/clips/late.mp4", mime: "video/mp4", durMs: 5000 }, t - 3000);
  now = await w.now();
  assert.equal(shotAt(shotsNow(now), now.film, you).clip?.src, "/media/u/u1/films/f/clips/late.mp4", "a clip after the take: the clip");
  /* And a sound take filmed nothing: the clip stays whatever the order. */
  await addFilmTake(w.db, { projectId: w.id, ref: you, r2Key: "u/u1/films/f/s.webm", durMs: 4000, mime: "audio/webm" }, t - 1000);
  now = await w.now();
  assert.equal(shotAt(shotsNow(now), now.film, you).clip?.src, "/media/u/u1/films/f/clips/late.mp4");
});

test("the booth: the camera, the two ways to record, the prompter, and a filmed take played back as a clip", async () => {
  const w = await open();
  const f = (await w.now()).film;
  const text = f.sections.find((s) => s.id === w.line.section)!.blocks[w.line.i].sound.text;
  const page = renderBooth({ projectId: "p1", film: f, line: w.line, takes: [], plan: w.plan });
  /* The camera is off until it is asked for, inside the recorder, mirrored. */
  assert.match(page, /<div class="booth-cam" hidden /);
  assert.ok(page.indexOf('class="booth-cam"') > page.indexOf('class="blk-rec film-rec"'), "the camera is the recorder's own");
  assert.match(page, /<video class="booth-cam-v" muted playsinline autoplay [^>]*transform:scaleX\(-1\)/);
  assert.match(page, /class="booth-cam-count" hidden/);
  assert.match(page, /class="booth-cam-rec" hidden/);
  /* Both ways, sound first until the browser remembers otherwise. */
  assert.deepEqual(REC_MODES.map(([k]) => k), ["cam", "mic"]);
  for (const [k, n] of REC_MODES) assert.match(page, new RegExp(`class="rec-mode" data-mode="${k}" aria-pressed="${k === "mic"}"[^>]*>${n.replace("+", "\\+")}</button>`));
  assert.match(page, /REC <span class="booth-cam-clock" data-content>0:00<\/span>/);
  assert.doesNotMatch(page, /no camera yet/);
  /* The prompter is the line, a word at a time, so it lights with the large one. */
  assert.ok(page.includes(`<div class="booth-prompter" `) && page.includes(boothWords(text)));
  assert.equal(page.split(boothWords(text)).length - 1, 2, "the line twice: large, and under the picture");
  assert.ok(PROMPTER_EMPTY.startsWith("Nothing written"));

  const sound = renderBooth({ projectId: "p1", film: f, line: w.line, plan: w.plan, takes: [{ id: "t", ref: w.line, r2Key: "u/u1/films/s.webm", durMs: 3000, at: 1, verdict: null, reason: null, measuredMs: null }] });
  assert.match(sound, /<audio controls preload="none" src="\/media\/u\/u1\/films\/s\.webm"/);
  assert.doesNotMatch(sound, /booth-filmed/);

  const filmed = renderBooth({ projectId: "p1", film: f, line: w.line, plan: w.plan, takes: [{ id: "t", ref: w.line, r2Key: "u/u1/films/v.webm", durMs: 4200, at: 1, verdict: null, reason: null, measuredMs: null, mime: "video/webm" }] });
  assert.doesNotMatch(filmed, /<audio/);
  assert.match(filmed, /<div class="clip-player booth-filmed"[^>]*>\s*<video playsinline preload="metadata" src="\/media\/u\/u1\/films\/v\.webm"/);
  assert.doesNotMatch(filmed, /<video[^>]*controls/);
  /* Its play bar sits beside it, so the page's one rule wires it to this video and not the camera's. */
  assert.match(filmed, /<div class="clip-player booth-filmed"[^>]*>\s*<video [^>]*><\/video>\s*<div class="player"/, "the play bar is inside the take's wrapper, after its video");
  assert.ok(filmed.includes(FILMED_SAYS));
});

test("how a filmed take sits: chosen when it is read, the canvas's corner when nothing is said, and changed after", async () => {
  assert.deepEqual(TAKE_LAYOUTS.map(([k]) => k), ["full", "corner", "side"]);
  assert.equal(takeLayout("side"), "side");
  for (const v of [null, undefined, "", "Corner", "pip", 3]) assert.equal(takeLayout(v), null);
  const w = await open();
  await addFilmTake(w.db, { projectId: w.id, ref: w.line, r2Key: "a.webm", durMs: 1, mime: "video/webm" }, 1000);
  await addFilmTake(w.db, { projectId: w.id, ref: w.line, r2Key: "b.webm", durMs: 1, mime: "video/webm", layout: "side" }, 2000);
  await addFilmTake(w.db, { projectId: w.id, ref: w.line, r2Key: "c.webm", durMs: 1, mime: "audio/webm", layout: "side" }, 3000);
  assert.deepEqual((await filmTakes(w.db, w.id)).map((t) => t.layout), ["corner", "side", null], "sound sits nowhere");
  /* The newest take is sound: there is no filmed take to change. */
  assert.equal(await setTakeLayout(w.db, w.id, w.line, "full"), false);
  await addFilmTake(w.db, { projectId: w.id, ref: w.line, r2Key: "d.webm", durMs: 1, mime: "video/webm", layout: "corner" }, 4000);
  assert.equal(await setTakeLayout(w.db, w.id, w.line, "full"), true);
  assert.deepEqual((await filmTakes(w.db, w.id)).map((t) => t.layout), ["corner", "side", null, "full"], "only the newest changes");
  /* A filmed take from before there was a choice has none, and fills the frame. */
  w.raw.prepare("UPDATE film_takes SET layout = NULL WHERE r2_key = 'd.webm'").run();
  const now = await w.now();
  assert.equal(shotAt(shotsNow(now), now.film, w.line).clip?.src, "/media/d.webm");
});

test("ACCEPTANCE: a take in the corner or beside the picture leaves the shot's picture and is drawn over it, in the player and the render", async () => {
  for (const layout of ["corner", "side"] as const) {
    const w = await open();
    const before = await w.now();
    const was = shotAt(shotsNow(before), before.film, w.line);
    await addFilmTake(w.db, { projectId: w.id, ref: w.line, r2Key: "u/u1/films/f/v.webm", durMs: 4200, mime: "video/webm", layout }, Date.now() - 2000);
    const now = await w.now();
    const sh = shotAt(shotsNow(now), now.film, w.line);
    assert.equal(sh.look, was.look, `${layout}: the picture is what it was`);
    assert.deepEqual(sh.clip ?? null, was.clip ?? null);
    assert.deepEqual(sh.inset, { src: "/media/u/u1/films/f/v.webm", durS: 4.2, layout });
    assert.equal(sh.sound.take, "/media/u/u1/films/f/v.webm", "its sound is the voice");
    const cut = filmRenderPlan(shotsNow(now)).cuts.find((c) => c.inset);
    assert.deepEqual(cut?.inset, { key: "u/u1/films/f/v.webm", layout });
    assert.equal(cut?.voiceKey, "u/u1/films/f/v.webm");
    assert.equal(filmRenderPlan(shotsNow(now)).cuts.filter((c) => c.inset).length, 1);
  }
  /* Full frame has no inset: the take is the picture itself. */
  const w = await open();
  await addFilmTake(w.db, { projectId: w.id, ref: w.line, r2Key: "u/u1/films/f/v.webm", durMs: 4200, mime: "video/webm", layout: "full" }, Date.now() - 2000);
  const now = await w.now();
  assert.equal(shotAt(shotsNow(now), now.film, w.line).inset ?? null, null);
  assert.equal(filmRenderPlan(shotsNow(now)).cuts.some((c) => c.inset), false);
});

test("the booth's picker: hidden until the camera or a filmed take, a form that changes the take, the take's own way pressed", async () => {
  const w = await open();
  const f = (await w.now()).film;
  const take = (extra: object) => ({ id: "t", ref: w.line, r2Key: "u/u1/films/v.webm", durMs: 4200, at: 1, verdict: null, reason: null, measuredMs: null, ...extra });
  const none = renderBooth({ projectId: "p1", film: f, line: w.line, takes: [], plan: w.plan });
  assert.match(none, /<div class="booth-layout" data-has-take="0" hidden /);
  assert.match(none, /HOW IT SITS IN THE CUT/);
  assert.match(none, /<form method="post" action="\/p\/p1\/film\/booth\/layout"/);
  assert.match(none, new RegExp(`<input type="hidden" name="line" value="${w.line.section}:${w.line.i}">`));
  for (const [k, n] of TAKE_LAYOUTS) assert.match(none, new RegExp(`name="layout" value="${k}" class="rec-layout" data-layout="${k}" aria-pressed="${k === "corner"}"[^>]*>${n}</button>`));
  const sound = renderBooth({ projectId: "p1", film: f, line: w.line, plan: w.plan, takes: [take({ mime: "audio/webm" })] });
  assert.match(sound, /data-has-take="0" hidden/);
  const side = renderBooth({ projectId: "p1", film: f, line: w.line, plan: w.plan, takes: [take({ mime: "video/webm", layout: "side" })] });
  assert.match(side, /<div class="booth-layout" data-has-take="1" style/);
  assert.match(side, /data-layout="side" aria-pressed="true"/);
  assert.match(side, /data-layout="corner" aria-pressed="false"/);
  const old = renderBooth({ projectId: "p1", film: f, line: w.line, plan: w.plan, takes: [take({ mime: "video/webm" })] });
  assert.match(old, /data-layout="full" aria-pressed="true"/, "a take from before the choice filled the frame");
});
