/**
 * A CLIP OF YOUR OWN ON A FILM'S SHOT (src/film-clips.ts): real footage that
 * plays as the shot's picture.
 *
 * In the person's terms: on a shot of you, or one from your archive, upload
 * a video; the shot plays it, in the player and in the rendered file; the
 * film no longer lists the shot as something to fill; take it off and the
 * shot is what it was, with nothing deleted.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { editShot, filmNow, getFilmPlan, openSampleFilm } from "../src/film-store.ts";
import { addFilmClip, CLIP_ASK, CLIP_KINDS, clipOf, clipRules, dropFilmClips, filmClips } from "../src/film-clips.ts";
import { pictureNeed } from "../src/film-needs.ts";
import { shotsNow } from "../src/film-player.ts";
import { filmRenderPlan } from "../src/film-render.ts";
import { CLIP_LIMIT, CLIP_SAYS, renderShot } from "../src/ui/pages/film-shot.ts";
import { renderNow } from "../src/ui/pages/film-player.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

const open = async () => {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  const db = fakeD1(raw) as unknown as D1Database;
  const id = await openSampleFilm(db, "u1");
  const plan = (await getFilmPlan(db, id))!;
  const now = () => filmNow(db, id, plan);
  const film = (await now()).film;
  const find = (kind: string, need?: string) => {
    for (const s of film.sections) for (let i = 0; i < s.blocks.length; i++) if (s.blocks[i].picture.kind === kind && (!need || pictureNeed(s.blocks[i]) === need)) return { section: s.id, i };
    throw new Error(`the sample film has no ${kind} shot`);
  };
  /* The shot only you can film: one of you that the film is still asking for. */
  return { raw, db, id, plan, now, you: find("you", "empty"), drawn: find("sketch") };
};
const clip = (o: Partial<{ key: string; durMs: number | null }> = {}) => ({ key: "u/u1/films/f/clips/a.mp4", mime: "video/mp4", durMs: 7400, ...o });
const shotOf = (shots: ReturnType<typeof shotsNow>, film: Awaited<ReturnType<Awaited<ReturnType<typeof open>>["now"]>>["film"], ref: { section: string; i: number }) => {
  const s = film.sections.find((x) => x.id === ref.section)!;
  return shots.find((x) => x.section === ref.section && x.shot === ref.i + 1 && x.sceneTitle === s.title)!;
};

test("ACCEPTANCE: a clip on a shot of you is that shot's picture, and the film stops asking for it", async () => {
  const w = await open();
  const before = await w.now();
  const b0 = before.film.sections.find((s) => s.id === w.you.section)!.blocks[w.you.i];
  assert.equal(pictureNeed(b0), "empty", "a shot only you can film starts out as something to fill");
  assert.equal(shotOf(shotsNow(before), before.film, w.you).look, "you");

  await addFilmClip(w.db, { projectId: w.id, ref: w.you, ...clip() }, Date.now());
  const now = await w.now();
  assert.equal(now.clips.length, 1);
  const b = now.film.sections.find((s) => s.id === w.you.section)!.blocks[w.you.i];
  assert.equal(pictureNeed(b), "done");
  assert.equal(b.picture.kind, "you", "it is still a shot of you");
  /* The player plays it, from the media route, and knows how long it is. */
  const shot = shotOf(shotsNow(now), now.film, w.you);
  assert.equal(shot.look, "clip");
  assert.deepEqual(shot.clip, { src: "/media/u/u1/films/f/clips/a.mp4", durS: 7.4 });
  assert.equal(shot.faint, false);
  /* Its length is still the solver's: a clip never moves another shot. */
  assert.equal(b.dur, b0.dur);
  assert.equal(now.film.totalS, before.film.totalS);
  /* And no other shot changed. */
  const looks = (n: typeof now) => shotsNow(n).filter((s) => !(s.section === w.you.section && s.shot === w.you.i + 1)).map((s) => s.look).join(",");
  assert.equal(looks(now), looks(before));
});

test("the newest clip is the one in the film; taking it off takes them all off and deletes nothing", async () => {
  const w = await open();
  await addFilmClip(w.db, { projectId: w.id, ref: w.you, ...clip({ key: "u/u1/films/f/clips/old.mp4" }) }, Date.now());
  await addFilmClip(w.db, { projectId: w.id, ref: w.you, ...clip({ key: "u/u1/films/f/clips/new.mp4", durMs: null }) }, Date.now() + 5);
  let now = await w.now();
  assert.equal(clipOf(now.clips, w.you)!.key, "u/u1/films/f/clips/new.mp4");
  /* A clip the browser couldn't time is still a clip. */
  assert.deepEqual(shotOf(shotsNow(now), now.film, w.you).clip, { src: "/media/u/u1/films/f/clips/new.mp4", durS: null });

  assert.equal(await dropFilmClips(w.db, w.id, w.you), 2);
  now = await w.now();
  /* The older one doesn't come back in its place. */
  assert.equal(clipOf(now.clips, w.you), null);
  assert.equal(shotOf(shotsNow(now), now.film, w.you).look, "you");
  assert.equal(pictureNeed(now.film.sections.find((s) => s.id === w.you.section)!.blocks[w.you.i]), "empty");
  /* Both rows are still there. */
  assert.equal((w.raw.prepare("SELECT COUNT(*) AS n FROM film_clips").get() as { n: number }).n, 2);
  assert.equal(await dropFilmClips(w.db, w.id, w.you), 0);
  /* Another film's clips are its own. */
  await addFilmClip(w.db, { projectId: "another", ref: w.you, ...clip({ key: "u/u2/films/x/clips/theirs.mp4" }) }, Date.now() + 9);
  assert.deepEqual((await filmClips(w.db, w.id)).map((c) => c.key), []);
  assert.deepEqual((await filmClips(w.db, "another")).map((c) => c.key), ["u/u2/films/x/clips/theirs.mp4"]);
  assert.equal(clipOf((await w.now()).clips, w.you), null);
});

test("a clip fills only a shot a clip can be the picture of", async () => {
  const w = await open();
  assert.deepEqual([...CLIP_KINDS], ["you", "archive"]);
  assert.deepEqual(CLIP_ASK, { you: "Upload a take", archive: "Upload a clip" });
  /* Put on a drawn shot by a post that asked anyway: the row exists, and the shot is still a drawing to draw. */
  await addFilmClip(w.db, { projectId: w.id, ref: w.drawn, ...clip() }, Date.now());
  const now = await w.now();
  const s = shotOf(shotsNow(now), now.film, w.drawn);
  assert.notEqual(s.look, "clip");
  assert.equal(s.clip, null);
  assert.deepEqual(clipRules(now.film, now.clips), []);
  /* On a shot the film doesn't have: nothing. */
  assert.deepEqual(clipRules(now.film, [{ id: "x", ref: { section: "nope", i: 0 }, key: "k", mime: "video/mp4", durMs: 1, at: 1 }]), []);
});

test("a clip put on a shot before its picture was changed isn't the new picture's", async () => {
  const w = await open();
  await addFilmClip(w.db, { projectId: w.id, ref: w.you, ...clip() }, Date.now() - 10_000);
  assert.equal(shotOf(shotsNow(await w.now()), (await w.now()).film, w.you).look, "clip");
  /* The shot is made a drawing, then put back to a shot of you: what was uploaded for the old picture stays off. */
  await editShot(w.db, w.id, w.plan, w.you, { kind: "sketch", what: "A drawing instead" });
  let now = await w.now();
  assert.notEqual(shotOf(shotsNow(now), now.film, w.you).look, "clip");
  await editShot(w.db, w.id, (await getFilmPlan(w.db, w.id))!, w.you, { kind: "you", what: "You, at the desk" });
  now = await w.now();
  assert.equal(now.clips.length, 0);
  assert.equal(shotOf(shotsNow(now), now.film, w.you).look, "you");
  /* A clip uploaded now is the picture again. */
  await addFilmClip(w.db, { projectId: w.id, ref: w.you, ...clip({ key: "u/u1/films/f/clips/again.mp4" }) }, Date.now() + 10_000);
  now = await w.now();
  assert.equal(shotOf(shotsNow(now), now.film, w.you).clip!.src, "/media/u/u1/films/f/clips/again.mp4");
});

test("the render: the clip's file for the encoder to play, what sits on top of it, the take under it, and nothing written over your footage", async () => {
  const w = await open();
  await addFilmClip(w.db, { projectId: w.id, ref: w.you, ...clip() }, Date.now());
  const now = await w.now();
  const shots = shotsNow(now);
  const k = shots.indexOf(shotOf(shots, now.film, w.you));
  const plan = filmRenderPlan(shots);
  const cut = plan.cuts[k];
  assert.equal(cut.clipKey, "u/u1/films/f/clips/a.mp4");
  assert.ok(cut.clip && cut.clip.over.startsWith("<svg"), "no overlay was sent with the clip");
  /* The part is the shot's length, whatever the file's is. */
  assert.equal(cut.start_s, 0);
  assert.equal(cut.end_s, shots[k].dur);
  /* Your own footage carries no label, and no words saying what it shows. */
  assert.doesNotMatch(cut.clip!.over, /<text/, "something is written over the footage");
  /* No other cut is a clip. */
  assert.deepEqual(plan.cuts.map((c, i) => (c.clipKey ? i : -1)).filter((i) => i >= 0), [k]);
  /* The file is signed into the cut's url, and a clip that can't be signed stops the render with a sentence. */
  const job = readFileSync("src/film-render.ts", "utf8");
  assert.match(job, /const clipUrls = await Promise\.all\(built\.cuts\.map\(\(c\) => \(c\.clipKey \? sign\(c\.clipKey\) : null\)\)\);/);
  assert.match(job, /if \(built\.cuts\.some\(\(c, i\) => c\.clipKey && !clipUrls\[i\]\)\) return void \(await fail\("Couldn't give the encoder a way to read one of your clips\."\)\);/);
  assert.match(job, /\.\.\.\(clipUrls\[i\] \? \{ url: clipUrls\[i\] as string \} : \{\}\)/);
});

test("the player's page: a video for the clip, muted, in step with the film's clock", async () => {
  const w = await open();
  await addFilmClip(w.db, { projectId: w.id, ref: w.you, ...clip() }, Date.now());
  const now = await w.now();
  const html = renderNow(w.id, shotsNow(now), now.film.totalS);
  assert.match(html, /<video class="now-clip" muted playsinline preload="metadata"/);
  assert.ok(html.includes('"look":"clip"') && html.includes('"clip":{"src":"/media/u/u1/films/f/clips/a.mp4","durS":7.4}'));
  const page = readFileSync("src/ui/pages/film-player.ts", "utf8");
  /* Shown on its shot, stopped off it and when the film pauses, and put back where the clock says when it drifts. */
  assert.match(page, /clipEl\.hidden = sh\.look !== "clip";/);
  assert.match(page, /if \(sh\.look !== "clip"\) clipEl\.pause\(\);/);
  assert.match(page, /const stopAudio = \(\) => \{ if \(audio\) \{ audio\.pause\(\); audio = null; \} if \(clipEl\) clipEl\.pause\(\); \};/);
  assert.match(page, /const want = Math\.min\(lt, end\);/);
  assert.match(page, /if \(off > 0\.35\) \{ try \{ clipEl\.currentTime = want; \} catch \(e\) \{\} \}/);
});

test("the shot's page: the canvas's button for the kind, what a clip does, and once there is one, the clip and a way to take it off", async () => {
  const w = await open();
  const base = async () => {
    const now = await w.now();
    const section = now.film.sections.find((s) => s.id === w.you.section)!;
    return { projectId: w.id, film: now.film, section, i: w.you.i, drawings: now.drawings, wide: now.wide, clip: clipOf(now.clips, w.you) };
  };
  let html = renderShot((await base()) as never);
  const at = `${w.you.section}:${w.you.i}`;
  assert.ok(html.includes(`Upload a take<input class="clip-file" type="file" accept="video/mp4,video/quicktime,video/webm" data-project="${w.id}" data-at="${at}" hidden>`));
  assert.ok(html.includes(CLIP_SAYS) && html.includes(CLIP_LIMIT));
  assert.doesNotMatch(html, /Take it off|Upload another/);

  await addFilmClip(w.db, { projectId: w.id, ref: w.you, ...clip() }, Date.now());
  html = renderShot((await base()) as never);
  assert.match(html, /<video muted autoplay loop playsinline preload="metadata" src="\/media\/u\/u1\/films\/f\/clips\/a\.mp4"/);
  assert.ok(html.includes(`action="/p/${w.id}/film/shot/clip/off"`) && html.includes(`name="at" value="${at}"`) && html.includes(">Take it off</button>"));
  assert.match(html, /Upload another<input class="clip-file"/);

  /* A shot a clip can't be the picture of has none of it. */
  const now = await w.now();
  const drawn = now.film.sections.find((s) => s.id === w.drawn.section)!;
  assert.doesNotMatch(renderShot({ projectId: w.id, film: now.film, section: drawn, i: w.drawn.i, drawings: now.drawings, wide: now.wide } as never), /clip-file|id="clip"/);
});

test("the routes: whose film it is, a shot a clip can go on, a video of a size one request carries; stored before its row", () => {
  const index = readFileSync("src/index.ts", "utf8");
  const up = index.slice(index.indexOf('app.post("/api/films/:id/clips"'), index.indexOf('app.post("/p/:id/film/shot/clip/off"'));
  assert.match(up, /getProject\(c\.env\.DB, c\.req\.param\("id"\) \?\? "", user\.id\)/);
  assert.match(up, /if \(!CLIP_KINDS\.includes\(b\.picture\.kind\)\) return c\.json\(\{ error: [^}]+\}, 422\);/);
  assert.match(up, /if \(!CLIP_MIMES\.includes\(mime\)\) return c\.json\(\{ error: [^}]+\}, 415\);/);
  assert.match(up, /if \(bytes\.byteLength > CLIP_MAX_BYTES\) return c\.json\(\{ error: [^}]+\}, 413\);/);
  assert.match(up, /if \(!bytes\.byteLength\) return c\.json\(\{ error: "the file was empty" \}, 400\);/);
  assert.ok(up.indexOf("c.env.MEDIA.put(key") > 0 && up.indexOf("c.env.MEDIA.put(key") < up.indexOf("addFilmClip("), "a row could point at a file that was never stored");
  assert.match(up, /const key = `u\/\$\{user\.id\}\/films\/\$\{project\.id\}\/clips\//, "kept under the person's own prefix, where the media route checks whose it is");
  const off = index.slice(index.indexOf('app.post("/p/:id/film/shot/clip/off"'));
  assert.match(off.slice(0, 900), /getProject\(c\.env\.DB, c\.req\.param\("id"\) \?\? "", user\.id\)/);
  assert.match(off.slice(0, 900), /await dropFilmClips\(c\.env\.DB, project\.id, ref\);/);
  /* And the button reaches the route. */
  const client = readFileSync("src/ui/client.ts", "utf8");
  const h = client.slice(client.indexOf('document.querySelectorAll(".clip-file")'));
  assert.match(h.slice(0, 2600), /"\/api\/films\/" \+ input\.getAttribute\("data-project"\) \+ "\/clips\?at=" \+ encodeURIComponent\(input\.getAttribute\("data-at"\)\)/);
  assert.match(h.slice(0, 2600), /body: file,/);
});
