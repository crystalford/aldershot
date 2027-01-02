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
import { addFilmClip, CLIP_ASK, CLIP_KINDS, clipOf, clipRules, clipSoundAt, clipStartMs, clipStartText, dropFilmClips, filmClips, setClipSound, setClipStart, withClipSound } from "../src/film-clips.ts";
import { pictureNeed } from "../src/film-needs.ts";
import { CLIP_SOUND_NAME, FOUND_FILE_LABEL, shotsNow } from "../src/film-player.ts";
import { addFilmTake } from "../src/film-takes.ts";
import { filmRenderPlan } from "../src/film-render.ts";
import { CLIP_HERE, CLIP_START, clipSaysFrom, CLIP_FOUND_SAYS, CLIP_HEARD, CLIP_LIMIT, CLIP_QUIET, CLIP_SAYS, CLIP_SOUND_OFF, CLIP_SOUND_ON, renderShot } from "../src/ui/pages/film-shot.ts";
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
  assert.equal(shotOf(shotsNow(before), before.film, w.you).bare, true);

  await addFilmClip(w.db, { projectId: w.id, ref: w.you, ...clip() }, Date.now());
  const now = await w.now();
  assert.equal(now.clips.length, 1);
  const b = now.film.sections.find((s) => s.id === w.you.section)!.blocks[w.you.i];
  assert.equal(pictureNeed(b), "done");
  assert.equal(b.picture.kind, "you", "it is still a shot of you");
  /* The player plays it, from the media route, and knows how long it is. */
  const shot = shotOf(shotsNow(now), now.film, w.you);
  assert.equal(shot.look, "clip");
  assert.deepEqual(shot.clip, { src: "/media/u/u1/films/f/clips/a.mp4", durS: 7.4, fromS: 0, sound: false });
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
  assert.deepEqual(shotOf(shotsNow(now), now.film, w.you).clip, { src: "/media/u/u1/films/f/clips/new.mp4", durS: null, fromS: 0, sound: false });

  assert.equal(await dropFilmClips(w.db, w.id, w.you), 2);
  now = await w.now();
  /* The older one doesn't come back in its place. */
  assert.equal(clipOf(now.clips, w.you), null);
  assert.equal(shotOf(shotsNow(now), now.film, w.you).bare, true);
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
  assert.deepEqual([...CLIP_KINDS], ["you", "archive", "found", "wanted"]);
  assert.deepEqual(CLIP_ASK, { you: "Upload a take", archive: "Upload a clip", found: "Upload the file", wanted: "Upload the file" });
  /* Put on a drawn shot by a post that asked anyway: the row exists, and the shot is still a drawing to draw. */
  await addFilmClip(w.db, { projectId: w.id, ref: w.drawn, ...clip() }, Date.now());
  const now = await w.now();
  const s = shotOf(shotsNow(now), now.film, w.drawn);
  assert.notEqual(s.look, "clip");
  assert.equal(s.clip, null);
  assert.deepEqual(clipRules(now.film, now.clips), []);
  /* On a shot the film doesn't have: nothing. */
  assert.deepEqual(clipRules(now.film, [{ id: "x", ref: { section: "nope", i: 0 }, key: "k", mime: "video/mp4", durMs: 1, at: 1, fromMs: 0, sourceId: null, note: null, ownSound: false }]), []);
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
  assert.equal(shotOf(shotsNow(now), now.film, w.you).bare, true);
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
  assert.match(job, /const clipUrls = await Promise\.all\(list\.map\(\(c\) => \(c\.clipKey \? sign\(c\.clipKey\) : null\)\)\);/);
  assert.match(job, /if \(list\.some\(\(c, i\) => c\.clipKey && !clipUrls\[i\]\)\) return \{ problem: "Couldn't give the encoder a way to read one of your clips\." \};/);
  assert.match(job, /\.\.\.\(clipUrls\[i\] \? \{ url: clipUrls\[i\] as string \} : \{\}\)/);
});

test("the player's page: a video for the clip, muted, in step with the film's clock", async () => {
  const w = await open();
  await addFilmClip(w.db, { projectId: w.id, ref: w.you, ...clip() }, Date.now());
  const now = await w.now();
  const html = renderNow(w.id, shotsNow(now), now.film.totalS);
  assert.match(html, /<video class="now-clip" muted playsinline preload="metadata"/);
  assert.ok(html.includes('"look":"clip"') && html.includes('"clip":{"src":"/media/u/u1/films/f/clips/a.mp4","durS":7.4,"fromS":0,"sound":false}'));
  const page = readFileSync("src/ui/pages/film-player.ts", "utf8");
  /* Shown on its shot, stopped off it and when the film pauses, and put back where the clock says when it drifts. */
  assert.match(page, /const plain = sh\.look === "clip" && !sh\.scene;\s*if \(plain && sh\.clip\) onClip\(sh\.clip\.src, sh\.mix, sh\.clip\.fromS \|\| 0, sh\.section \+ ":" \+ sh\.shot\);[^}]*if \(!sh\.montage\) \{ clipEl\.hidden = !plain;/);
  assert.match(page, /if \(!plain\) clipEl\.pause\(\);/);
  assert.match(page, /const stopAudio = \(\) => \{ if \(audio\) \{ audio\.pause\(\); audio = null; \} stopSceneClips\(\); if \(clipEl\) clipEl\.pause\(\); if \(insetEl\) insetEl\.pause\(\); for \(const d of drawnOn\) d\.v\.pause\(\); stopEmbed\(\); stopCarry\(\); \};/);
  assert.match(page, /const want = \(sh\.clip\.fromS \|\| 0\) \+ Math\.min\(far, end\);/);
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
  assert.match(html, /<video playsinline preload="metadata" src="\/media\/u\/u1\/films\/f\/clips\/a\.mp4"/);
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
  assert.match(up, /if \(!photo && !CLIP_MIMES\.includes\(mime\)\) return c\.json\(\{ error: [^}]+\}, 415\);/);
  assert.match(up, /const cap = photo \? PHOTO_MAX_BYTES : CLIP_MAX_BYTES;/);
  assert.match(up, /if \(bytes\.byteLength > cap\) return c\.json\(\{ error: over \}, 413\);/);
  assert.match(up, /if \(!bytes\.byteLength\) return c\.json\(\{ error: "the file was empty" \}, 400\);/);
  assert.ok(up.indexOf("c.env.MEDIA.put(key") > 0 && up.indexOf("c.env.MEDIA.put(key") < up.indexOf("addFilmClip("), "a row could point at a file that was never stored");
  assert.match(up, /const key = `u\/\$\{user\.id\}\/films\/\$\{project\.id\}\/clips\//, "kept under the person's own prefix, where the media route checks whose it is");
  const off = index.slice(index.indexOf('app.post("/p/:id/film/shot/clip/off"'));
  assert.match(off.slice(0, 900), /getProject\(c\.env\.DB, c\.req\.param\("id"\) \?\? "", user\.id\)/);
  assert.match(off.slice(0, 900), /await dropFilmClips\(c\.env\.DB, project\.id, ref\);/);
  /* And the button reaches the route. */
  const client = readFileSync("src/ui/client.ts", "utf8");
  const h = client.slice(client.indexOf('document.querySelectorAll(".clip-file")'));
  const handler = h.slice(0, h.indexOf("\n});") + 5);
  assert.match(handler, /"\/api\/films\/" \+ input\.getAttribute\("data-project"\) \+ "\/clips\?at=" \+ encodeURIComponent\(input\.getAttribute\("data-at"\)\)/);
  assert.match(handler, /await send\(file, file\.type \|\| "video\/mp4", ms\);/);
  assert.match(handler, /body: body,/);
});

// ── a moment from the library as a shot ─────────────────────────────────

import { clipWhen, matchMoments, type ClipMoment } from "../src/film-clips.ts";
import { NO_FOOTAGE, NO_MATCH } from "../src/ui/pages/film-shot.ts";

const lib = (id: string, title: string, startS: number, quote: string): ClipMoment => ({ id, source_id: "src-" + title, source_title: title, start_ms: startS * 1000, end_ms: (startS + 30) * 1000, quote });
const LIBRARY = [
  lib("m1", "Tuesday", 724, "The kettle was the last thing in the box, and I could not make myself pack it."),
  lib("m2", "Tuesday", 61, "If I leave on Friday the passport has to arrive by Thursday."),
  lib("m3", "Friday", 5, "Is this on? Okay. So the van is booked for nine."),
  lib("m4", "Friday", 300, "I packed the kettle, and then I unpacked the kettle, and the box is still open."),
  lib("m5", "Sunday", 12, "Somebody is carrying these boxes down four flights of stairs."),
];

test("the moments offered for a shot are the ones that say its words, most first, the same order every time", () => {
  const shot = "Me at the kitchen table. You do not pack the kettle until you are sure.";
  /* m1 and m4 both say kettle and pack/box words; m4 says "kettle" and "packed" isn't "pack": words are matched whole. */
  assert.deepEqual(matchMoments(LIBRARY, shot).map((m) => m.id), ["m1", "m4"]);
  assert.deepEqual(matchMoments([...LIBRARY].reverse(), shot).map((m) => m.id), ["m1", "m4"]);
  /* Small words match nothing: a shot that shares only "the" and "is" with a moment isn't offered it. */
  assert.deepEqual(matchMoments(LIBRARY, "This is the one that you have"), []);
  /* Nothing in common: nothing offered, rather than six moments that have nothing to do with it. */
  assert.deepEqual(matchMoments(LIBRARY, "A rocket leaves the pad"), []);
  /* At most the limit. */
  assert.equal(matchMoments(LIBRARY, "kettle passport van boxes", "", 3).length, 3);
});

test("searching looks for what was typed, in a moment's words and its video's title; the shot's words only break ties", () => {
  const shot = "You do not pack the kettle until you are sure.";
  assert.deepEqual(matchMoments(LIBRARY, shot, "passport").map((m) => m.id), ["m2"]);
  /* By the video's title as well as the words: both of Friday's moments and the one that says "Friday". The one that says more of the shot's words first, then by video, then by when. */
  assert.deepEqual(matchMoments(LIBRARY, shot, "friday").map((m) => m.id), ["m4", "m3", "m2"]);
  /* More of what was typed comes before less. */
  assert.deepEqual(matchMoments(LIBRARY, shot, "van booked nine friday").map((m) => m.id)[0], "m3");
  /* Typed words that are nowhere: nothing, even though the shot's own words match. */
  assert.deepEqual(matchMoments(LIBRARY, shot, "volcano"), []);
  assert.equal(clipWhen(724_000), "12:04");
  assert.equal(clipWhen(5_000), "0:05");
});

test("ACCEPTANCE: a moment from the library on a shot plays from where the moment starts, in the player and in the render", async () => {
  const w = await open();
  await addFilmClip(w.db, { projectId: w.id, ref: w.you, key: "u/u1/sources/s9/original.edit.mp4", mime: "video/mp4", durMs: 1_076_000, from: { sourceId: "s9", startMs: 724_000, note: "Tuesday · 12:04" } }, Date.now());
  const now = await w.now();
  const c = clipOf(now.clips, w.you)!;
  assert.deepEqual({ fromMs: c.fromMs, sourceId: c.sourceId, note: c.note }, { fromMs: 724_000, sourceId: "s9", note: "Tuesday · 12:04" });
  const shots = shotsNow(now);
  const shot = shotOf(shots, now.film, w.you);
  assert.deepEqual(shot.clip, { src: "/media/u/u1/sources/s9/original.edit.mp4", durS: 1076, fromS: 724, sound: false });
  /* The render sends where to come in; the encoder seeks there before reading. */
  const cut = filmRenderPlan(shots).cuts[shots.indexOf(shot)];
  assert.equal(cut.clip!.from, 724);
  assert.equal(cut.clipKey, "u/u1/sources/s9/original.edit.mp4");
  const encoder = readFileSync("container/render.mjs", "utf8");
  const branch = encoder.slice(encoder.indexOf("if (cut.clip && cut.url && !cut.scene) {"), encoder.indexOf("} else if (cut.globe && globe) {"));
  assert.match(branch, /\.\.\.\(Number\(cut\.clip\.from\) > 0 \? \["-ss", Number\(cut\.clip\.from\)\.toFixed\(3\)\] : \[\]\),[^"]*\.\.\.stopAt\(cut\.clip\),\s*"-i", at\(cut\.url\),/);
  /* The player's clock adds where it comes in. */
  assert.match(readFileSync("src/ui/pages/film-player.ts", "utf8"), /const want = \(sh\.clip\.fromS \|\| 0\) \+ Math\.min\(far, end\);/);
  /* An upload still comes in at its start. */
  await addFilmClip(w.db, { projectId: w.id, ref: w.you, ...clip() }, Date.now() + 5);
  const up = await w.now();
  assert.equal(shotOf(shotsNow(up), up.film, w.you).clip!.fromS, 0);
  assert.equal(filmRenderPlan(shotsNow(up)).cuts[shots.indexOf(shot)].clip!.from, 0);
});

test("the shot's page: your matching moments with Use this, a search, and what it says when there is nothing", async () => {
  const w = await open();
  const now = await w.now();
  const section = now.film.sections.find((s) => s.id === w.you.section)!;
  const base = { projectId: w.id, film: now.film, section, i: w.you.i, drawings: now.drawings, wide: now.wide, clip: null };
  const at = `${w.you.section}:${w.you.i}`;
  const html = renderShot({ ...base, moments: { list: [LIBRARY[0], LIBRARY[3]], q: "", any: true } } as never);
  assert.match(html, />From your footage</);
  /* Each a form that names the shot and the moment, with when, the words and the video. */
  const forms = [...html.matchAll(/action="\/p\/[^"]+\/film\/shot\/clip\/moment"[\s\S]*?<\/form>/g)].map((m) => m[0]);
  assert.equal(forms.length, 2);
  assert.ok(forms[0].includes(`name="at" value="${at}"`) && forms[0].includes('name="moment" value="m1"'));
  assert.ok(forms[0].includes(">12:04<") && forms[0].includes("The kettle was the last thing in the box") && forms[0].includes(">Tuesday<") && forms[0].includes(">Use this</button>"));
  /* The search keeps the shot and what was typed. */
  const typed = renderShot({ ...base, moments: { list: [], q: 'the "van"', any: true } } as never);
  assert.match(typed, /<input name="q" type="search" value="the &quot;van&quot;"/);
  assert.ok(typed.includes(`<input type="hidden" name="at" value="${at}">`));
  assert.ok(typed.includes(NO_MATCH) && !typed.includes(NO_FOOTAGE));
  /* No footage at all: said, with where to add some, and no search over nothing. */
  const none = renderShot({ ...base, moments: { list: [], q: "", any: false } } as never);
  assert.ok(none.includes(NO_FOOTAGE) && !none.includes('name="q"') && !none.includes(NO_MATCH));
  /* On the shot once it is used: where it is from. */
  const used = renderShot({ ...base, clip: { id: "c", ref: w.you, key: "u/u1/sources/s9/original.edit.mp4", mime: "video/mp4", durMs: 1000, at: 1, fromMs: 724_000, sourceId: "s9", note: "Tuesday · 12:04" }, moments: { list: [], q: "", any: true } } as never);
  assert.match(used, />From Tuesday · 12:04</);
  assert.match(used, /src="\/media\/u\/u1\/sources\/s9\/original\.edit\.mp4#t=724\.0"/);
  /* A long quote is cut short on the page. */
  const long = renderShot({ ...base, moments: { list: [lib("m9", "Monday", 1, "word ".repeat(80))], q: "", any: true } } as never);
  assert.match(long, /word word…</);
});

test("the route: the person's own moment, its video still there, the editing copy when there is one; the page is fed their library", () => {
  const index = readFileSync("src/index.ts", "utf8");
  const r = index.slice(index.indexOf('app.post("/p/:id/film/shot/clip/moment"'), index.indexOf('app.post("/p/:id/film/shot/clip/off"'));
  assert.match(r, /getProject\(c\.env\.DB, c\.req\.param\("id"\) \?\? "", user\.id\)/);
  assert.match(r, /if \(!b \|\| !CLIP_KINDS\.includes\(b\.picture\.kind\)\) return c\.redirect\(back, 303\);/);
  assert.match(r, /FROM v2_clips WHERE id = \? AND user_id = \? AND deleted_at IS NULL/);
  assert.match(r, /const src = m \? await getSource\(c\.env\.DB, m\.source_id, user\.id\) : null;/);
  assert.match(r, /if \(!m \|\| !src\) return c\.redirect\(back, 303\);/);
  assert.match(r, /const key = src\.proxy_r2_key \|\| src\.r2_key;/);
  assert.match(r, /from: \{ sourceId: src\.id, startMs: m\.start_ms, note: `\$\{src\.title\} · \$\{clipWhen\(m\.start_ms\)\}` \}/);
  assert.match(index, /const all = await listMoments\(c\.env\.DB, user\.id, CLIP_POOL\);/);
  assert.match(index, /matchMoments\(all, `\$\{b\.picture\.what\} \$\{b\.sound\.text \?\? ""\}`, q\)/);
});

// ── its own sound ────────────────────────────────────────────────────────

test("ACCEPTANCE: Use its own sound — the shot is heard in the clip's sound, nothing asks for its line, and switching back is the film as it was", async () => {
  const w = await open();
  const before = await w.now();
  const was = before.film.sections.find((s) => s.id === w.you.section)!.blocks[w.you.i];
  assert.equal(was.sound.mode, "vo");
  assert.notEqual(was.sound.status, "rec", "the sample's shot was meant to have a line still to record");
  /* No clip to say it of: nothing happens. */
  assert.equal(await setClipSound(w.db, w.id, w.you, true), false);
  await addFilmClip(w.db, { projectId: w.id, ref: w.you, ...clip() }, Date.now());
  /* A clip starts with the film's sound, not its own. */
  let now = await w.now();
  assert.equal(clipOf(now.clips, w.you)!.ownSound, false);
  let sh = shotOf(shotsNow(now), now.film, w.you);
  assert.equal(sh.clip!.sound, false);
  assert.equal(sh.sound.mode, "vo");
  assert.equal(now.film.voice.totalS, before.film.voice.totalS);

  /* Another shot has a clip too: what is said of this one isn't said of that. */
  await addFilmClip(w.db, { projectId: w.id, ref: { section: "s9", i: 0 }, ...clip({ key: "u/u1/films/f/clips/other.mp4" }) }, Date.now());
  const voiceWas = (await w.now()).film.voice.totalS;
  assert.equal(await setClipSound(w.db, w.id, w.you, true), true);
  now = await w.now();
  assert.equal(clipOf(now.clips, { section: "s9", i: 0 })!.ownSound, false);
  const b = now.film.sections.find((s) => s.id === w.you.section)!.blocks[w.you.i];
  assert.deepEqual({ ...b.sound, under: undefined }, { mode: "sync", text: "", status: "have", under: undefined });
  assert.ok(b.sound.under, "the line it was written with is kept, for a scene timed on it");
  /* The shot is the length it was, and so is the film. */
  assert.equal(b.dur, was.dur);
  assert.ok(Math.abs(now.film.totalS - before.film.totalS) < 1.5, "but for the breath after it, which is longer after a clip than after a line");
  /* Its line is no longer one of the film's to record. */
  assert.equal(now.film.voice.totalS, voiceWas - was.dur);
  assert.equal(now.film.voice.recordedS, before.film.voice.recordedS);
  sh = shotOf(shotsNow(now), now.film, w.you);
  assert.equal(sh.clip!.sound, true);
  assert.equal(sh.sound.says, CLIP_SOUND_NAME);
  assert.equal(sh.sound.take, null);
  assert.equal(sh.captions, false);
  /* Only that shot. */
  assert.deepEqual(shotsNow(now).filter((x) => x.clip?.sound).length, 1);
  assert.deepEqual([...clipSoundAt(w.plan, now.clips)], [`${w.you.section}:${w.you.i}`]);

  /* Back: the line, as it was. */
  assert.equal(await setClipSound(w.db, w.id, w.you, false), true);
  now = await w.now();
  assert.deepEqual(now.film.sections.find((s) => s.id === w.you.section)!.blocks[w.you.i].sound, was.sound);
  assert.equal(now.film.voice.totalS, before.film.voice.totalS);
});

test("a clip's own sound goes with that clip: a new clip on the shot starts without it, and taking the clip off gives the line back", async () => {
  const w = await open();
  await addFilmClip(w.db, { projectId: w.id, ref: w.you, ...clip() }, Date.now() - 5000);
  await setClipSound(w.db, w.id, w.you, true);
  await addFilmClip(w.db, { projectId: w.id, ref: w.you, ...clip({ key: "u/u1/films/f/clips/b.mp4" }) }, Date.now());
  let now = await w.now();
  assert.equal(clipOf(now.clips, w.you)!.ownSound, false);
  assert.equal(now.film.sections.find((s) => s.id === w.you.section)!.blocks[w.you.i].sound.mode, "vo");
  /* Said of the one in the film, not the older one. */
  await setClipSound(w.db, w.id, w.you, true);
  now = await w.now();
  assert.equal(clipOf(now.clips, w.you)!.key, "u/u1/films/f/clips/b.mp4");
  assert.equal(now.film.sections.find((s) => s.id === w.you.section)!.blocks[w.you.i].sound.mode, "sync");
  await dropFilmClips(w.db, w.id, w.you);
  now = await w.now();
  assert.equal(now.film.sections.find((s) => s.id === w.you.section)!.blocks[w.you.i].sound.mode, "vo");
  /* And a clip that says so on a shot that is no longer one a clip fills changes nothing. */
  assert.equal(withClipSound(w.plan, [{ id: "x", ref: w.drawn, key: "k", mime: "video/mp4", durMs: 1, at: 1, fromMs: 0, sourceId: null, note: null, ownSound: true }]), w.plan);
});

test("a take of the line isn't played over a clip's own sound, and doesn't resize the shot", async () => {
  const w = await open();
  const before = (await w.now()).film.sections.find((s) => s.id === w.you.section)!.blocks[w.you.i];
  await addFilmClip(w.db, { projectId: w.id, ref: w.you, ...clip() }, Date.now() - 5000);
  const take = await addFilmTake(w.db, { projectId: w.id, ref: w.you, r2Key: "u/u1/films/f/takes/t.webm", durMs: 9000 });
  w.raw.prepare("UPDATE film_takes SET measured_ms = 9000, verdict = 'matches' WHERE id = ?").run(take);
  let now = await w.now();
  let sh = shotOf(shotsNow(now), now.film, w.you);
  assert.ok(sh.sound.take, "the take should play under the clip while the clip's sound is off");
  assert.notEqual(sh.dur, before.dur, "the take was meant to fit the shot, so that the next line shows it not doing so");
  await setClipSound(w.db, w.id, w.you, true);
  now = await w.now();
  sh = shotOf(shotsNow(now), now.film, w.you);
  assert.equal(sh.sound.take, null);
  assert.equal(sh.dur, before.dur);
  assert.equal(filmRenderPlan(shotsNow(now)).cuts.find((c) => c.clipKey)!.voiceKey, undefined);
});

test("the render and the player's page: the encoder is told the clip is heard, and the page unmutes it on that shot only", async () => {
  const w = await open();
  await addFilmClip(w.db, { projectId: w.id, ref: w.you, ...clip() }, Date.now());
  let now = await w.now();
  assert.equal(filmRenderPlan(shotsNow(now)).cuts.find((c) => c.clipKey)!.clip!.sound, false);
  await setClipSound(w.db, w.id, w.you, true);
  now = await w.now();
  assert.equal(filmRenderPlan(shotsNow(now)).cuts.find((c) => c.clipKey)!.clip!.sound, true);
  const page = readFileSync("src/ui/pages/film-player.ts", "utf8");
  assert.match(page, /clipEl\.muted = !\(plain && sh\.clip && sh\.clip\.sound\);/);
  /* The encoder: heard only when asked and the file has sound; its sound padded to the shot's end, from where the clip comes in. */
  const enc = readFileSync("container/render.mjs", "utf8");
  assert.match(enc, /const own = cut\.clip\.sound === true && \(await probeHasAudio\(at\(cut\.url\)\)\);/);
  assert.match(enc, /\.\.\.\(own\s+\? \[\.\.\.cin, "-filter_complex", pic \+ heardAs, "-map", "\[v\]", "-map", "\[a\]"\]/);
  assert.match(enc, /: ";\[0:a\]aformat=[^"]*," \+ gate \+ "apad,atrim=0:" \+ holdS\.toFixed\(3\) \+ "\[a\]";/, "with no word bleeped it is heard as it is");
});

test("the shot's page: what you hear, and the one button that changes it; the route says it of the person's own film", async () => {
  const w = await open();
  await addFilmClip(w.db, { projectId: w.id, ref: w.you, ...clip() }, Date.now());
  const at = `${w.you.section}:${w.you.i}`;
  const page = async () => {
    const now = await w.now();
    return renderShot({ projectId: w.id, film: now.film, section: now.film.sections.find((x) => x.id === w.you.section)!, i: w.you.i, drawings: now.drawings, wide: now.wide, clip: clipOf(now.clips, w.you) } as never);
  };
  let html = await page();
  assert.ok(html.includes(CLIP_QUIET) && !html.includes(CLIP_HEARD));
  assert.match(html, new RegExp(`action="/p/${w.id}/film/shot/clip/sound"[^>]*><input type="hidden" name="at" value="${at}"><input type="hidden" name="own" value="1"><button[^>]*>${CLIP_SOUND_ON}</button>`));
  await setClipSound(w.db, w.id, w.you, true);
  html = await page();
  assert.ok(html.includes(CLIP_HEARD) && !html.includes(CLIP_QUIET));
  assert.match(html, new RegExp(`name="own" value="0"><button[^>]*>${CLIP_SOUND_OFF}</button>`));
  /* And its sound is named for what it is: the clip's, and nobody else's words. */
  assert.match(html, new RegExp(`>Sound</span><span[^>]*>${CLIP_SOUND_NAME}</span>`));
  assert.doesNotMatch(html, /In their words/);
  assert.ok(html.includes(CLIP_SAYS));
  const src = readFileSync("src/index.ts", "utf8");
  const route = src.slice(src.indexOf('app.post("/p/:id/film/shot/clip/sound"'));
  const body = route.slice(0, route.indexOf("\n});"));
  assert.match(body, /const user = await requireUser\(c\);\s+const project = await getProject\(c\.env\.DB, c\.req\.param\("id"\) \?\? "", user\.id\);\s+if \(!project\) return c\.notFound\(\);/);
  assert.match(body, /await setClipSound\(c\.env\.DB, project\.id, ref, f\.own === "1"\);/);
});

// ── a found shot's own file ──────────────────────────────────────────────

test("ACCEPTANCE: the file of a found shot, brought by the person, plays in place of the preview and keeps the shot's credit", async () => {
  const w = await open();
  const ref = { section: "s6", i: 0 };
  let now = await w.now();
  const was = shotOf(shotsNow(now), now.film, ref);
  assert.equal(now.film.sections.find((s) => s.id === "s6")!.blocks[0].picture.kind, "found");
  assert.equal(was.bare, true);
  assert.equal(was.label, "No picture yet", "nothing has been found for it yet");
  assert.equal(was.by, null, "a preview isn't credited until it is in the film");
  assert.notEqual(pictureNeed(now.film.sections.find((s) => s.id === "s6")!.blocks[0]), "done");

  await addFilmClip(w.db, { projectId: w.id, ref, ...clip({ key: "u/u1/films/f/clips/found.mp4" }) }, Date.now());
  now = await w.now();
  const b = now.film.sections.find((s) => s.id === "s6")!.blocks[0];
  /* Still a found shot, and now one the film has. */
  assert.equal(b.picture.kind, "found");
  assert.equal(b.picture.status, "have");
  assert.equal(pictureNeed(b), "done");
  const sh = shotOf(shotsNow(now), now.film, ref);
  assert.equal(sh.look, "clip");
  assert.equal(sh.clip!.src, "/media/u/u1/films/f/clips/found.mp4");
  /* Not "Checked": nobody here checked it. And not a preview any more. */
  assert.equal(sh.label, FOUND_FILE_LABEL);
  /* Said of a found shot only: a clip of you keeps its own name. */
  await addFilmClip(w.db, { projectId: w.id, ref: w.you, ...clip() }, Date.now());
  const mine = await w.now();
  assert.equal(shotOf(shotsNow(mine), mine.film, w.you).label, "You, on camera");
  /* Credited, as a kept find is. */
  assert.match(String(sh.by), /^Credit: \S/);
  /* The render plays the file, and the credit is on it when credits are on the picture. */
  const cut = filmRenderPlan(shotsNow(mine)).cuts.find((c) => c.clipKey === "u/u1/films/f/clips/found.mp4")!;
  assert.ok(cut && cut.clip);
  assert.equal(sh.credit, sh.by, "the sample film was meant to put credits on the picture");
  assert.ok(cut.clip!.over.includes(String(sh.credit).replace(/&/g, "&amp;")), "the credit isn't on the rendered clip");

  /* Taken off: a preview again, uncredited. */
  await dropFilmClips(w.db, w.id, ref);
  now = await w.now();
  const back = shotOf(shotsNow(now), now.film, ref);
  assert.equal(back.bare, true);
  assert.equal(back.label, "No picture yet");
  assert.equal(back.by, null);
});

test("a found shot's page: Upload the file, what bringing it does and on whose say, and nothing of a take or an archive", async () => {
  const w = await open();
  const ref = { section: "s6", i: 0 };
  const page = async () => {
    const now = await w.now();
    return renderShot({ projectId: w.id, film: now.film, section: now.film.sections.find((x) => x.id === "s6")!, i: 0, drawings: now.drawings, wide: now.wide, clip: clipOf(now.clips, ref) } as never);
  };
  let html = await page();
  assert.ok(html.includes(`Upload the file<input class="clip-file" type="file" accept="video/mp4,video/quicktime,video/webm" data-project="${w.id}" data-at="s6:0" hidden>`));
  assert.ok(html.includes(CLIP_FOUND_SAYS) && html.includes(CLIP_LIMIT));
  assert.match(html, />The footage itself<\/div>/);
  assert.doesNotMatch(html, /Upload a take|Upload a clip|>Your archive<|>You, on camera<\/div>/);
  assert.match(CLIP_FOUND_SAYS, /you’re allowed to use/);
  assert.match(CLIP_FOUND_SAYS, /Nothing is downloaded for you/);
  await addFilmClip(w.db, { projectId: w.id, ref, ...clip() }, Date.now());
  html = await page();
  assert.ok(html.includes(CLIP_SAYS) && html.includes("Take it off") && !html.includes(CLIP_FOUND_SAYS));
  /* The upload's refusal names all three. */
  assert.match(readFileSync("src/index.ts", "utf8"), /if \(!CLIP_KINDS\.includes\(b\.picture\.kind\)\) return c\.json\(\{ error: "a clip goes on a shot of you, one from your archive, or one of footage from somewhere else" \}, 422\);/);
});

test("a shot asked of Scout takes the file too: credited to its find when it has one, to nobody when it hasn't", async () => {
  const w = await open();
  const ref = w.drawn;
  await editShot(w.db, w.id, w.plan, ref, { kind: "wanted", what: "Luna 9’s first picture from the surface" });
  const fresh = async () => filmNow(w.db, w.id, (await getFilmPlan(w.db, w.id))!);
  let now = await fresh();
  assert.equal(now.film.sections.find((s) => s.id === ref.section)!.blocks[ref.i].picture.kind, "wanted");
  await addFilmClip(w.db, { projectId: w.id, ref, ...clip({ key: "u/u1/films/f/clips/luna.mp4" }) }, Date.now() + 5000);
  now = await fresh();
  const bare = shotOf(shotsNow(now), now.film, ref);
  assert.equal(bare.look, "clip");
  assert.equal(bare.label, FOUND_FILE_LABEL);
  assert.equal(bare.by, null, "there is no find here, so nobody to credit");
  /* With Scout's find on the shot, the footage is credited to where he found it. */
  const find = { ref, ledgerId: "l1", at: 1, url: "https://example.org/luna", title: "Luna 9 panorama", channel: "Roscosmos archive", quote: "", startS: 0 };
  const found = shotOf(shotsNow({ ...now, finds: [find] }), now.film, ref);
  assert.equal(found.look, "clip");
  assert.equal(found.by, "Credit: Roscosmos archive");
  /* Without the file the same find is a preview, uncredited. */
  await dropFilmClips(w.db, w.id, ref);
  now = await fresh();
  assert.equal(shotOf(shotsNow({ ...now, finds: [find] }), now.film, ref).by, null);
  /* Its page asks for the file in the same words. */
  const html = renderShot({ projectId: w.id, film: now.film, section: now.film.sections.find((x) => x.id === ref.section)!, i: ref.i, drawings: now.drawings, wide: now.wide, clip: null } as never);
  assert.ok(html.includes("Upload the file<input") && html.includes(CLIP_FOUND_SAYS));
});

// ── where in the clip ────────────────────────────────────────────────────

test("ACCEPTANCE: Start at — a clip can start part-way in, and the player, the render and the page all start there", async () => {
  const w = await open();
  /* No clip to say it of. */
  assert.equal(await setClipStart(w.db, w.id, w.you, 3000), null);
  await addFilmClip(w.db, { projectId: w.id, ref: w.you, ...clip() }, Date.now());
  let now = await w.now();
  assert.equal(clipOf(now.clips, w.you)!.fromMs, 0);
  assert.equal(await setClipStart(w.db, w.id, w.you, 2500), 2500);
  now = await w.now();
  assert.equal(clipOf(now.clips, w.you)!.fromMs, 2500);
  const sh = shotOf(shotsNow(now), now.film, w.you);
  assert.equal(sh.clip!.fromS, 2.5);
  assert.equal(filmRenderPlan(shotsNow(now)).cuts.find((c) => c.clipKey)!.clip!.from, 2.5);
  /* Kept inside the clip: at least half a second of it is left (the clip here is 7.4s long). */
  assert.equal(await setClipStart(w.db, w.id, w.you, 60_000), 6900);
  assert.equal(await setClipStart(w.db, w.id, w.you, -5), 0);
  assert.equal(await setClipStart(w.db, w.id, w.you, Number.NaN), null);
  /* A clip whose length nobody knows takes what it is given. */
  await addFilmClip(w.db, { projectId: w.id, ref: w.you, ...clip({ key: "u/u1/films/f/clips/nolen.mp4", durMs: null }) }, Date.now() + 1000);
  assert.equal(await setClipStart(w.db, w.id, w.you, 60_000), 60_000);
  /* And it is that clip's: the older one on the shot keeps its own start. */
  assert.deepEqual((w.raw.prepare("SELECT start_ms AS s FROM film_clips ORDER BY created_at").all() as Array<{ s: number }>).map((r) => r.s), [0, 60_000]);
});

test("what can be typed: seconds, tenths, or minutes and seconds; anything else is not a time", () => {
  for (const [text, ms] of [["0", 0], ["83", 83_000], ["83.5", 83_500], ["83,5", 83_500], ["1:23", 83_000], ["1:23.5", 83_500], ["0:05", 5000], [" 12 ", 12_000], ["10:00", 600_000]] as const) assert.equal(clipStartMs(text), ms, text);
  /* What the box shows is what it reads back: nothing is lost by pressing Set twice. */
  for (const ms of [0, 1500, 3000, 3500, 83_500, 600_000, 59_900]) assert.equal(clipStartMs(clipStartText(ms)), ms, String(ms));
  assert.deepEqual([clipStartText(0), clipStartText(1500), clipStartText(83_000), clipStartText(83_540)], ["0:00", "0:01.5", "1:23", "1:23.5"]);
  for (const text of ["", "abc", "1:75", "-3", "1:2:3", "1.25", "12s", "1:", ":30", "1e3"]) assert.equal(clipStartMs(text), null, text);
});

test("the shot's page: the box with where it starts now, what the clip is said to do, and a photo has no such box; the route reads what was typed", async () => {
  const w = await open();
  await addFilmClip(w.db, { projectId: w.id, ref: w.you, ...clip() }, Date.now());
  const page = async () => {
    const now = await w.now();
    return renderShot({ projectId: w.id, film: now.film, section: now.film.sections.find((x) => x.id === w.you.section)!, i: w.you.i, drawings: now.drawings, wide: now.wide, clip: clipOf(now.clips, w.you) } as never);
  };
  let html = await page();
  assert.equal(CLIP_START, "Start at");
  assert.match(html, new RegExp(`<form method="post" action="/p/${w.id}/film/shot/clip/start"[^>]*>\\s*<input type="hidden" name="at" value="${w.you.section}:${w.you.i}">`));
  assert.match(html, /id="clip-start" name="start" inputmode="decimal" autocomplete="off" value="0:00"/);
  assert.ok(html.includes("of 0:07. Seconds, or minutes and seconds."));
  assert.ok(html.includes(CLIP_SAYS));
  await setClipStart(w.db, w.id, w.you, 1500);
  assert.match(await page(), /name="start" inputmode="decimal" autocomplete="off" value="0:01\.5"/);
  await setClipStart(w.db, w.id, w.you, 3000);
  html = await page();
  assert.match(html, /name="start" inputmode="decimal" autocomplete="off" value="0:03"/);
  assert.equal(clipSaysFrom(3000), "It plays as this shot’s picture, from 0:03 in, for as long as the shot runs.");
  assert.equal(clipSaysFrom(0), CLIP_SAYS);
  assert.ok(html.includes(clipSaysFrom(3000)) && !html.includes(CLIP_SAYS));
  /* The preview starts there too. */
  assert.match(html, /<video[^>]*src="\/media\/[^"#]*#t=3\.0"/);
  /* A photo doesn't start anywhere. */
  await addFilmClip(w.db, { projectId: w.id, ref: w.you, key: "u/u1/films/f/clips/p.jpg", mime: "image/jpeg", durMs: null }, Date.now() + 5000);
  assert.doesNotMatch(await page(), /clip\/start/);
  assert.equal(await setClipStart(w.db, w.id, w.you, 1000), null);
  const src = readFileSync("src/index.ts", "utf8");
  const route = src.slice(src.indexOf('app.post("/p/:id/film/shot/clip/start"'));
  const body = route.slice(0, route.indexOf("\n});"));
  assert.match(body, /if \(!project\) return c\.notFound\(\);/);
  assert.match(body, /const ms = clipStartMs\(typeof f\.start === "string" \? f\.start : ""\);\s+if \(ms !== null\) \{\s+await setClipStart\(c\.env\.DB, project\.id, ref, ms\);[\s\S]*await setClipBest\(c\.env\.DB, project\.id, plan, ref, false\);/);
});

test("Start here: the clip has the one player's bar in its own wrapper, and a button that takes the start from where it is playing", async () => {
  const w = await open();
  await addFilmClip(w.db, { projectId: w.id, ref: w.you, ...clip() }, Date.now());
  const page = async () => {
    const now = await w.now();
    return renderShot({ projectId: w.id, film: now.film, section: now.film.sections.find((x) => x.id === w.you.section)!, i: w.you.i, drawings: now.drawings, wide: now.wide, clip: clipOf(now.clips, w.you) } as never);
  };
  let html = await page();
  /* The video and its bar share a wrapper, which is how the client finds the bar's video (client.ts: "a bar belongs to the video nearest it"). */
  assert.match(html, /<div class="clip-player"[^>]*>\s*<video playsinline preload="metadata" src="\/media\/[^"]*"[^>]*><\/video>\s*<div class="player"/);
  for (const part of ["pl-play", "pl-now", "pl-track", "pl-played", "pl-knob", "pl-dur"]) assert.ok(html.includes(`class="${part}"`), part);
  /* The bar's buttons mustn't send the form they sit near. */
  assert.match(html, /<button type="button" class="pl-play"/);
  /* The length it shows is the clip's. */
  assert.match(html, /class="pl-dur"[^>]*>0:07</);
  /* No controls of the browser's own: one player (the conventions check). */
  assert.doesNotMatch(html, /<video[^>]*\scontrols/);
  assert.equal(CLIP_HERE, "Start here");
  assert.match(html, /<button type="button" class="clip-here"[^>]*>Start here<\/button>/);
  /* The client: the wrapper's video, the box, the time written as the box reads it, and the box's own form sent. */
  const client = readFileSync("src/ui/client.ts", "utf8");
  const h = client.slice(client.indexOf('document.querySelectorAll(".clip-here")'));
  const handler = h.slice(0, h.indexOf("\n});") + 5);
  assert.ok(handler.includes('const box = document.getElementById(btn.dataset.box || "clip-start");') && handler.includes('const v = document.querySelector(".clip-player video");'));
  assert.ok(handler.includes('box.value = Math.floor(s / 60) + ":" + (s % 60 < 10 ? "0" : "") + (s % 60) + (t ? "." + t : "");'));
  assert.ok(handler.includes("if (box.form) box.form.submit();"));
  assert.ok(!handler.includes("`") && !handler.includes("${"));
  /* What the script writes is what the server reads: run its arithmetic here for some times. */
  for (const [secs, ms] of [[0, 0], [1.5, 1500], [3.04, 3000], [3.96, 4000], [83.5, 83_500], [59.96, 60_000]] as const) {
    const tenths = Math.round(secs * 10), t = tenths % 10, sec = Math.floor(tenths / 10);
    assert.equal(clipStartMs(Math.floor(sec / 60) + ":" + (sec % 60 < 10 ? "0" : "") + (sec % 60) + (t ? "." + t : "")), ms, String(secs));
  }
  /* A photo has no player, no button and no script. */
  await addFilmClip(w.db, { projectId: w.id, ref: w.you, key: "u/u1/films/f/clips/p.jpg", mime: "image/jpeg", durMs: null }, Date.now() + 5000);
  html = await page();
  assert.doesNotMatch(html, /clip-player|clip-here/);
});

/* ── where the clip stops ─────────────────────────────────────────────── */
import { clipEndSecs, clipEndText, clipRunsOut } from "../src/film-clips.ts";
import { CLIP_END, CLIP_END_HERE, CLIP_END_SAYS, clipShortSays } from "../src/ui/pages/film-shot.ts";
import { MAX_SHOT_S, MIN_BLOCK_S } from "../src/film-plan.ts";

test("where a clip stops is the shot's length: whole seconds from its start, inside what a shot can be; not an end unless a second after the start", () => {
  assert.equal(clipEndSecs(12_000, 19_000), 7);
  assert.equal(clipEndSecs(12_000, 19_400), 7);
  assert.equal(clipEndSecs(12_000, 19_500), 8);
  assert.equal(clipEndSecs(1500, 9000), 8, "7.5 seconds from a start part-way through a second");
  /* Not an end: at the start, before it, or under a second after. */
  for (const end of [12_000, 11_000, 0, 12_900]) assert.equal(clipEndSecs(12_000, end), null, String(end));
  assert.equal(clipEndSecs(12_000, 13_000), MIN_BLOCK_S, "a second is an end, and the shortest shot there is");
  assert.equal(clipEndSecs(0, 500_000), MAX_SHOT_S);
  assert.deepEqual([MIN_BLOCK_S, MAX_SHOT_S], [2, 120], "the function's own defaults are the plan's");
  assert.equal(clipEndSecs(0, 500_000, null, 2, 30), 30);
  assert.equal(clipEndSecs(0, 1200, null, 5, 30), 5);
  /* Past the end of a clip whose length is known is the clip's end. */
  assert.equal(clipEndSecs(2000, 60_000, 7400), 5);
  assert.equal(clipEndSecs(7000, 60_000, 7400), null, "under a second of it is left");
  assert.equal(clipEndSecs(2000, 60_000, null), 58);
  for (const bad of [Number.NaN, Number.POSITIVE_INFINITY]) { assert.equal(clipEndSecs(0, bad), null); assert.equal(clipEndSecs(bad, 5000), null); }
  /* What the page shows for it reads back as the same length. */
  assert.equal(clipEndText(12_000, 7), "0:19");
  assert.equal(clipEndText(1500, 8), "0:09.5");
  for (const [from, secs] of [[0, 2], [1500, 8], [59_900, 30], [83_000, 120]] as const) assert.equal(clipEndSecs(from, clipStartMs(clipEndText(from, secs))!), secs);
});

test("the shot's page: End at shows where the clip stops now, End here names its box, and a photo has neither", async () => {
  const w = await open();
  await addFilmClip(w.db, { projectId: w.id, ref: w.you, ...clip() }, Date.now());
  const page = async () => {
    /* The plan as it stands: a length set by hand is in it (getFilmPlan applies the shot's rules). */
    const now = await filmNow(w.db, w.id, (await getFilmPlan(w.db, w.id))!);
    const section = now.film.sections.find((x) => x.id === w.you.section)!;
    return { html: renderShot({ projectId: w.id, film: now.film, section, i: w.you.i, drawings: now.drawings, wide: now.wide, clip: clipOf(now.clips, w.you) } as never), dur: section.blocks[w.you.i].dur };
  };
  let { html, dur } = await page();
  assert.deepEqual([CLIP_END, CLIP_END_HERE, CLIP_END_SAYS], ["End at", "End here", "This sets the shot’s length, to the nearest second."]);
  assert.match(html, new RegExp(`<form method="post" action="/p/${w.id}/film/shot/clip/end"[^>]*>\\s*<input type="hidden" name="at" value="${w.you.section}:${w.you.i}">`));
  assert.ok(html.includes(`id="clip-end" name="end" inputmode="decimal" autocomplete="off" value="${clipEndText(0, dur)}"`), "the start and the shot's length");
  assert.match(html, /<button type="button" class="clip-here" data-box="clip-end"[^>]*>End here<\/button>/);
  assert.ok(html.includes(CLIP_END_SAYS));
  /* Start here still names no box, so it is the start's. */
  assert.match(html, /<button type="button" class="clip-here" title="[^"]*" style="[^"]*">Start here<\/button>/);
  /* It moves with the start, and with the shot's length. */
  await setClipStart(w.db, w.id, w.you, 3000);
  ({ html, dur } = await page());
  assert.ok(html.includes(`name="end" inputmode="decimal" autocomplete="off" value="${clipEndText(3000, dur)}"`));
  await editShot(w.db, w.id, w.plan, w.you, { secs: dur + 3, secsWas: dur });
  const after = await page();
  assert.equal(after.dur, dur + 3);
  assert.ok(after.html.includes(`name="end" inputmode="decimal" autocomplete="off" value="${clipEndText(3000, dur + 3)}"`));
  /* The shot here is far longer than the 7.4 seconds of clip: the page says the clip runs out, and where. */
  assert.equal(clipShortSays(7400), "The clip ends at 0:07, before the shot does. Its last frame holds until the cut.");
  assert.ok(after.html.includes(clipShortSays(7400)));
  assert.deepEqual([clipRunsOut(0, 7, 7400), clipRunsOut(0, 8, 7400), clipRunsOut(3000, 5, 7400), clipRunsOut(3000, 4, 7400), clipRunsOut(0, 500, null), clipRunsOut(0, 500, 0)], [false, true, true, false, false, false]);
  /* Ended inside the clip, it says nothing of the kind. */
  await editShot(w.db, w.id, (await getFilmPlan(w.db, w.id))!, w.you, { secs: clipEndSecs(3000, 7000, 7400)!, secsWas: after.dur });
  const inside = await page();
  assert.equal(inside.dur, 4);
  assert.doesNotMatch(inside.html, /clip-short|before the shot does/);
  /* A photo doesn't stop anywhere. */
  await addFilmClip(w.db, { projectId: w.id, ref: w.you, key: "u/u1/films/f/clips/p.jpg", mime: "image/jpeg", durMs: null }, Date.now() + 5000);
  assert.doesNotMatch((await page()).html, /clip\/end|clip-end|clip-short/);
});

test("the route: the end as typed, against the clip's start and length, saved the way the Length box saves", () => {
  const src = readFileSync("src/index.ts", "utf8");
  const route = src.slice(src.indexOf('app.post("/p/:id/film/shot/clip/end"'));
  const body = route.slice(0, route.indexOf("\n});"));
  assert.match(body, /if \(!project\) return c\.notFound\(\);/);
  assert.match(body, /const endMs = clipStartMs\(typeof f\.end === "string" \? f\.end : ""\);\s+if \(endMs === null\) return back;/);
  assert.match(body, /if \(!clip \|\| isPhoto\(clip\) \|\| !b\) return back;/);
  assert.match(body, /const secs = clipEndSecs\(clip\.fromMs, endMs, clip\.durMs, MIN_BLOCK_S, MAX_SHOT_S\);\s+if \(secs !== null\) await editShot\(c\.env\.DB, project\.id, plan, ref, \{ secs, secsWas: b\.dur \}\);/);
  /* The client's one handler serves both buttons: the button names its box, and Start here names none. */
  const client = readFileSync("src/ui/client.ts", "utf8");
  assert.equal(client.split('document.querySelectorAll(".clip-here")').length, 2);
});

test("a clip somebody speaks in keeps their words on the page once it is in, and a line of yours it is heard over doesn't become theirs (decision 94)", async () => {
  const film = (mode: "sync" | "vo") => ({ claim: "c", targetS: 60, acts: ["a"], sections: [{ id: "s1", act: 0, title: "One", question: "", blocks: [{ dur: 9, picture: { kind: "wanted", what: "He tells the story", status: "wanted" }, sound: { mode, text: "So we go to the car wash.", status: mode === "vo" ? "draft" : "wanted" } }] }] }) as never;
  const c = [{ id: "c1", ref: { section: "s1", i: 0 }, r2Key: "k.mp4", mime: "video/mp4", durMs: 9000, fromMs: 0, at: 5, ownSound: true, note: null }] as never;
  const theirs = withClipSound(film("sync"), c).sections[0].blocks[0].sound, yours = withClipSound(film("vo"), c).sections[0].blocks[0].sound;
  assert.deepEqual([theirs.text, theirs.said], ["", "So we go to the car wash."], "on the page, and written on no picture");
  assert.deepEqual([yours.text, yours.said, yours.under], ["", undefined, "So we go to the car wash."]);
  const { card } = await import("../src/ui/pages/film-board.ts");
  const drawn = (sound: object) => card({ id: "s1", n: 1, title: "One", question: "", startS: 0, durS: 9, blocks: [{ dur: 9, startS: 0, picture: { kind: "wanted", what: "He tells the story", status: "have" }, sound }] } as never, [0], "p", new Map(), false, new Set());
  assert.ok(drawn(theirs).includes("“So we go to the car wash.”") && drawn(theirs).includes("Said in the clip"));
  assert.ok(!drawn(yours).includes("car wash") && drawn(yours).includes("The clip’s own sound"));
});
