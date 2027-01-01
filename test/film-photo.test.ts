/**
 * A PHOTO ON A FILM'S SHOT (src/film-clips.ts): a clip that doesn't move.
 *
 * In the person's terms: on a shot of you, of your archive, or of something
 * real, upload a photo; the shot shows it, held with a slow push in, in the
 * player and in the rendered file; it is yours, so nothing calls it made
 * with AI; take it off and the shot is what it was.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { editShot, filmNow, getFilmPlan, openSampleFilm } from "../src/film-store.ts";
import { addFilmClip, clipOf, clipSoundAt, dropFilmClips, isPhoto, PHOTO_ASK, PHOTO_EDGE, PHOTO_MAX_BYTES, PHOTO_MIMES, setClipSound } from "../src/film-clips.ts";
import { pictureNeed } from "../src/film-needs.ts";
import { isGenerated, MADE_LABEL, shotsNow } from "../src/film-player.ts";
import { filmRenderPlan, shotFrame } from "../src/film-render.ts";
import { DEPTH_LINE, MOVE_TEXT, PHOTO_SAYS, renderShot } from "../src/ui/pages/film-shot.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

const KEY = "u/u1/films/f/clips/desk.jpg";
const SRC = `/media/${KEY}`;
/* A picture's bytes as the render job reads them: any data URI will do here. */
const PICTURES = { [SRC]: "data:image/jpeg;base64,AAAA" };

const open = async () => {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  const db = fakeD1(raw) as unknown as D1Database;
  const id = await openSampleFilm(db, "u1");
  const plan = (await getFilmPlan(db, id))!;
  const now = () => filmNow(db, id, plan);
  const film = (await now()).film;
  const find = (kind: string, need: string) => {
    for (const s of film.sections) for (let i = 0; i < s.blocks.length; i++) if (s.blocks[i].picture.kind === kind && pictureNeed(s.blocks[i]) === need) return { section: s.id, i };
    throw new Error(`the sample film has no ${need} ${kind} shot`);
  };
  const shot = async (ref: { section: string; i: number }) => {
    const n = await now();
    const shots = shotsNow(n);
    const sec = n.film.sections.find((x) => x.id === ref.section)!;
    return { n, shots, sh: shots.find((x) => x.section === ref.section && x.shot === ref.i + 1)!, b: sec.blocks[ref.i], sec };
  };
  return { raw, db, id, now, shot, you: find("you", "empty"), found: { section: "s6", i: 0 } };
};
const photo = (key = KEY) => ({ key, mime: "image/jpeg", durMs: null });

test("ACCEPTANCE: a photo on a shot is that shot's picture, held with a still's camera, and the film stops asking for it", async () => {
  const w = await open();
  const before = await w.shot(w.you);
  assert.equal(before.sh.bare, true);
  await addFilmClip(w.db, { projectId: w.id, ref: w.you, ...photo() }, Date.now());
  const { sh, b, n } = await w.shot(w.you);
  assert.equal(isPhoto(clipOf(n.clips, w.you)!), true);
  /* A still, not a clip that plays: no video for the player, the picture's path, and filmed on a table, which the film's rule for photos says (src/photo-table.ts). */
  assert.equal(sh.look, "picture");
  assert.equal(sh.clip, null);
  assert.equal(sh.image, SRC);
  assert.equal(sh.photo, true);
  assert.deepEqual(sh.camera, { move: "table", x: 0.5, y: 0.5 });
  assert.equal(sh.depth, null);
  /* The shot is the length it was and the film has its picture. */
  assert.equal(sh.dur, before.sh.dur);
  assert.equal(b.picture.status, "have");
  assert.equal(pictureNeed(b), "done");
  /* Taken off: what it was. */
  await dropFilmClips(w.db, w.id, w.you);
  const back = await w.shot(w.you);
  assert.equal(back.sh.bare, true);
  assert.equal(back.sh.image, null);
  assert.ok(!back.sh.photo);
});

test("it is the person's own, so nothing calls it made with AI — in the player's shots or on the rendered frame", async () => {
  const w = await open();
  await addFilmClip(w.db, { projectId: w.id, ref: w.you, ...photo() }, Date.now());
  const { sh, shots } = await w.shot(w.you);
  assert.equal(isGenerated(sh), false);
  assert.equal(sh.made, null);
  assert.equal(sh.label, "You, on camera");
  /* A generated picture is still one: the same look without the photo is generated. */
  assert.equal(isGenerated({ look: "picture" }), true);
  assert.equal(isGenerated({ look: "globe", photo: false }), true);
  const frame = shotFrame(sh, PICTURES);
  assert.ok(frame.includes('href="data:image/jpeg;base64,AAAA"'), "the photo isn't in its frame");
  assert.ok(!frame.includes(MADE_LABEL), "a photo of the person's own was labelled as generated");
  assert.doesNotMatch(frame, /<text/, "something is written over the photo");
  /* The render is sent the photo for the table engine, and nothing else that would move it. */
  const k = shots.indexOf(sh);
  const cut = filmRenderPlan(shots, PICTURES).cuts[k];
  assert.ok(cut.table, "the photo isn't filmed on a table");
  assert.equal(cut.push, undefined);
  assert.equal(cut.clipKey, undefined);
  assert.equal(cut.clip, undefined);
  /* And the render job reads every shot's picture by its path, a photo's included, and stops with a sentence if one is missing. */
  const job = readFileSync("src/film-render.ts", "utf8");
  assert.match(job, /for \(const path of new Set\(shots\.flatMap\(\(s\) => s\.scene \? Object\.values\(s\.stage\?\.pictures \?\? \{\}\) : \[s\.image, \.\.\.\(s\.montage\?\.cuts\.filter\(\(c\) => !c\.video\)\.map\(\(c\) => c\.image\) \?\? \[\]\)\]\)\.filter\(\(p\): p is string => Boolean\(p\)\)\)\) \{\s+const uri = await pictureUri\(env, path\);\s+if \(!uri\) return \{ problem: "Couldn't read one of the video's pictures\." \};/);
});

test("a photo has no sound of its own: the choice can't be made of it, and one left on the row changes nothing", async () => {
  const w = await open();
  await addFilmClip(w.db, { projectId: w.id, ref: w.you, ...photo() }, Date.now());
  assert.equal(await setClipSound(w.db, w.id, w.you, true), false);
  w.raw.prepare("UPDATE film_clips SET own_sound = 1").run();
  const { n, sh, b } = await w.shot(w.you);
  assert.equal(clipSoundAt((await getFilmPlan(w.db, w.id))!, n.clips).size, 0);
  assert.equal(b.sound.mode, "vo");
  assert.notEqual(sh.sound.says, "The clip’s own sound");
});

test("on a found shot a photo keeps the shot's credit and is called found footage from your file", async () => {
  const w = await open();
  await addFilmClip(w.db, { projectId: w.id, ref: w.found, ...photo("u/u1/films/f/clips/luna.png") }, Date.now());
  const { sh } = await w.shot(w.found);
  assert.equal(sh.look, "picture");
  assert.equal(sh.photo, true);
  assert.equal(sh.label, "Found footage, from your file");
  assert.match(String(sh.by), /^Credit: \S/);
  /* The credit goes out on the frame; the label doesn't. */
  const frame = shotFrame(sh, { "/media/u/u1/films/f/clips/luna.png": "data:image/png;base64,AAAA" });
  assert.ok(frame.includes(String(sh.credit)));
  assert.doesNotMatch(frame, />Found footage, from your file</);
});

test("the shot's page: Upload a photo beside the video upload; with a photo on, the photo, what it does, and no sound button", async () => {
  const w = await open();
  const page = async () => {
    const { n, sec } = await w.shot(w.you);
    return renderShot({ projectId: w.id, film: n.film, section: sec, i: w.you.i, drawings: n.drawings, wide: n.wide, clip: clipOf(n.clips, w.you) } as never);
  };
  let html = await page();
  const at = `${w.you.section}:${w.you.i}`;
  assert.equal(PHOTO_ASK, "Upload a photo");
  assert.ok(html.includes(`Upload a photo<input class="clip-file" type="file" accept="image/jpeg,image/png,image/webp" data-photo="1" data-project="${w.id}" data-at="${at}" hidden>`));
  assert.ok(html.includes("Upload a take<input"));
  await addFilmClip(w.db, { projectId: w.id, ref: w.you, ...photo() }, Date.now());
  html = await page();
  assert.ok(html.includes(`<div id="photo-frame" data-src="${SRC}"`) && html.includes(`<img alt="" draggable="false" src="${SRC}"`));
  assert.doesNotMatch(html, /<video[^>]*src="\/media\/u\/u1\/films\/f\/clips\/desk\.jpg/);
  assert.ok(html.includes(PHOTO_SAYS));
  assert.doesNotMatch(html, /Use its own sound|Use my line instead|shot\/clip\/sound/);
  /* Another photo, a video instead, or off. */
  assert.match(html, /Upload another<input class="clip-file" type="file" accept="image\/jpeg,image\/png,image\/webp" data-photo="1"/);
  assert.ok(html.includes("Upload a take<input") && html.includes("Take it off"));
});

test("the upload: a photo's own cap and types, said before the body is read; the page sends a small copy and says when it can't open one", () => {
  assert.deepEqual([...PHOTO_MIMES], ["image/jpeg", "image/png", "image/webp"]);
  assert.equal(PHOTO_MAX_BYTES, 3 * 1024 * 1024);
  assert.equal(PHOTO_EDGE, 1920);
  const index = readFileSync("src/index.ts", "utf8");
  const up = index.slice(index.indexOf('app.post("/api/films/:id/clips"'), index.indexOf('app.post("/p/:id/film/shot/clip/off"'));
  assert.match(up, /const photo = PHOTO_MIMES\.includes\(mime\);/);
  assert.match(up, /if \(Number\(c\.req\.header\("content-length"\)\) > cap\) return c\.json\(\{ error: over \}, 413\);\s+const bytes = await c\.req\.arrayBuffer\(\);/);
  assert.match(up, /const over = photo \? "that photo is over 3 MB\. Save a smaller copy of it and upload that\." :/);
  assert.match(up, /mime === "image\/jpeg" \? "jpg" : mime === "image\/png" \? "png" : mime === "image\/webp" \? "webp" :/);
  /* A photo has no length. */
  assert.match(up, /durMs: !photo && Number\.isFinite\(ms\) && ms > 0 \? Math\.round\(ms\) : null/);
  /* The media route serves it as what it is, so the page and the render job can read it. */
  assert.match(up, /await c\.env\.MEDIA\.put\(key, bytes, \{ httpMetadata: \{ contentType: mime \} \}\);/);
  const client = readFileSync("src/ui/client.ts", "utf8");
  const h = client.slice(client.indexOf('document.querySelectorAll(".clip-file")'));
  const handler = h.slice(0, h.indexOf("\n});") + 5);
  assert.match(handler, /if \(input\.hasAttribute\("data-photo"\)\) \{/);
  assert.match(handler, /const k = Math\.min\(1, 1920 \/ Math\.max\(img\.naturalWidth, img\.naturalHeight\)\);/);
  assert.match(handler, /cv\.toBlob\(\(b\) => done\(b\), "image\/jpeg", 0\.88\);/);
  assert.match(handler, /if \(!copy\) \{ say\("That photo couldn't be opened here\. Try a JPEG or a PNG\."\); input\.value = ""; return; \}\s+await send\(copy, "image\/jpeg", 0\);\s+return;/);
  /* The template the client lives in ends at a backtick: none in the handler. */
  assert.ok(!handler.includes("`"));
});

// ── how it moves ─────────────────────────────────────────────────────────

test("ACCEPTANCE: the camera on a photo can be chosen — drift, punch in to a point, or still — and the player and the render follow it", async () => {
  const w = await open();
  await addFilmClip(w.db, { projectId: w.id, ref: w.you, ...photo() }, Date.now() - 60_000);
  const plan = async () => (await getFilmPlan(w.db, w.id))!;
  const fresh = async () => {
    const n = await filmNow(w.db, w.id, await plan());
    const shots = shotsNow(n);
    const sh = shots.find((x) => x.section === w.you.section && x.shot === w.you.i + 1)!;
    return { n, sh, cut: filmRenderPlan(shots, PICTURES).cuts[shots.indexOf(sh)] };
  };
  const b = (await w.shot(w.you)).b;
  const same = { kind: "you", what: b.picture.what };
  /* Drift left. */
  assert.equal(await editShot(w.db, w.id, await plan(), w.you, { ...same, move: "left", still: true }), 1);
  let at = await fresh();
  assert.equal(at.sh.look, "picture", "choosing a camera took the photo off the shot");
  assert.deepEqual(at.sh.camera, { move: "left", x: 0.5, y: 0.5 });
  assert.equal(at.cut.push!.move, "left");
  /* The same again writes nothing. */
  assert.equal(await editShot(w.db, w.id, await plan(), w.you, { ...same, move: "left", still: true }), 0);
  /* Punch in, to where the picture was clicked. */
  assert.equal(await editShot(w.db, w.id, await plan(), w.you, { ...same, move: "punch", focus: { x: 0.25, y: 0.8 }, still: true }), 1);
  at = await fresh();
  assert.deepEqual(at.sh.camera, { move: "punch", x: 0.25, y: 0.8 });
  assert.deepEqual([at.cut.push!.move, at.cut.push!.x, at.cut.push!.y], ["punch", 0.25, 0.8]);
  /* Still: one held frame, nothing pushed. */
  assert.equal(await editShot(w.db, w.id, await plan(), w.you, { ...same, move: "still", still: true }), 1);
  at = await fresh();
  assert.equal(at.sh.camera!.move, "still");
  assert.equal(at.cut.push, undefined);
  assert.ok(at.cut.svg.includes('href="data:image/jpeg;base64,AAAA"'));
});

test("a photo has no depth: parallax and rack focus aren't taken for it, and no camera is taken for a shot with no photo or one being changed", async () => {
  const w = await open();
  const plan = async () => (await getFilmPlan(w.db, w.id))!;
  const b = (await w.shot(w.you)).b;
  const same = { kind: "you", what: b.picture.what };
  /* No photo on the shot: a posted move is nothing. */
  assert.equal(await editShot(w.db, w.id, await plan(), w.you, { ...same, move: "left" }), 0);
  assert.equal(await editShot(w.db, w.id, await plan(), w.you, { ...same, move: "left", still: false }), 0);
  await addFilmClip(w.db, { projectId: w.id, ref: w.you, ...photo() }, Date.now() - 60_000);
  for (const move of ["parallax", "rack"]) assert.equal(await editShot(w.db, w.id, await plan(), w.you, { ...same, move, still: true }), 0, move);
  assert.equal((await w.shot(w.you)).sh.camera!.move, "table");
  /* The picture changed in the same save: the photo was the other picture's, so only the picture rule is written. */
  assert.equal(await editShot(w.db, w.id, await plan(), w.you, { kind: "you", what: "Somewhere else entirely", move: "left", still: true }), 1);
  /* The route says whether the shot has a photo by looking, not by being told. */
  const src = readFileSync("src/index.ts", "utf8");
  assert.match(src, /still: text\("move"\) \? Boolean\(\(\(x\) => x && isPhoto\(x\)\)\(clipOf\(\(await filmNow\(c\.env\.DB, project\.id, plan\)\)\.clips, ref\)\)\) : false,/);
});

test("the shot's page with a photo: the photo to aim on, and Camera with the five moves that need no depth", async () => {
  const w = await open();
  const page = async () => {
    const { n, sec } = await w.shot(w.you);
    return renderShot({ projectId: w.id, film: n.film, section: sec, i: w.you.i, drawings: n.drawings, wide: n.wide, clip: clipOf(n.clips, w.you) } as never);
  };
  /* No photo: no camera, nothing to aim on. */
  let html = await page();
  assert.doesNotMatch(html, /id="camera"|class="shot-made"/);
  assert.ok(!html.includes('document.querySelector(".shot-made")'));
  await addFilmClip(w.db, { projectId: w.id, ref: w.you, ...photo() }, Date.now() - 60_000);
  html = await page();
  assert.match(html, new RegExp(`<img class="shot-made" src="${SRC}"`));
  assert.match(html, /id="shot-dot" style="position:absolute;left:50\.0%;top:50\.0%/);
  assert.match(html, /id="camera"/);
  for (const m of ["in", "left", "right", "punch", "still"] as const) assert.match(html, new RegExp(`name="move" value="${m}"[^>]*>${MOVE_TEXT[m]}<`), m);
  assert.match(html, /name="move" value="table" checked/);
  assert.match(html, /name="move_was" value="table"/);
  assert.doesNotMatch(html, /name="move" value="(parallax|rack)"/);
  assert.ok(!html.includes(DEPTH_LINE) && !html.includes("rack focus"));
  assert.ok(html.includes("Click the picture where the punch-in should land."));
  /* And the click is heard: the page's aiming script is there with the photo, and not without one. */
  assert.ok(html.includes('var img = document.querySelector(".shot-made")'), "a click on the photo sets nothing");
  /* Nothing on the page calls it generated. */
  assert.ok(!html.includes(MADE_LABEL));
  assert.equal(PHOTO_SAYS, "It’s this shot’s picture for as long as the shot runs. How it moves is under Camera.");
  /* A punch chosen: its dot shows where it lands. */
  await editShot(w.db, w.id, (await getFilmPlan(w.db, w.id))!, w.you, { kind: "you", what: (await w.shot(w.you)).b.picture.what, move: "punch", focus: { x: 0.25, y: 0.8 }, still: true });
  const n = await filmNow(w.db, w.id, (await getFilmPlan(w.db, w.id))!);
  const sec = n.film.sections.find((x) => x.id === w.you.section)!;
  html = renderShot({ projectId: w.id, film: n.film, section: sec, i: w.you.i, drawings: n.drawings, wide: n.wide, clip: clipOf(n.clips, w.you) } as never);
  assert.match(html, /id="shot-dot" style="position:absolute;left:25\.0%;top:80\.0%/);
  assert.match(html, /name="move" value="punch" checked/);
});
