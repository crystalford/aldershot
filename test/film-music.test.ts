/**
 * MUSIC UNDER A FILM (src/film-music.ts).
 *
 * In the person's terms: upload one track under Rules; it carries the shots
 * with no words and the credits, plays low under every line, and stops for a
 * shot planned as silence; what the player plays is what the render mixes;
 * take it off and the film is as it was.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { filmNow, getFilmPlan, openSampleFilm } from "../src/film-store.ts";
import { addFilmMusic, dropFilmMusic, filmMusic, MUSIC_FULL, MUSIC_MAX_BYTES, MUSIC_MIMES, MUSIC_OUT_S, MUSIC_RAMP_S, MUSIC_UNDER, musicLevel, musicOut, musicSays, musicSpans, musicSrc } from "../src/film-music.ts";
import { filmPackage } from "../src/film-export.ts";
import { shotsNow, type PlayShot } from "../src/film-player.ts";
import { MUSIC_ASK, MUSIC_LIMIT, MUSIC_NONE, renderFilm } from "../src/ui/pages/film.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

const open = async () => {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  const db = fakeD1(raw) as unknown as D1Database;
  const id = await openSampleFilm(db, "u1");
  const plan = (await getFilmPlan(db, id))!;
  const now = await filmNow(db, id, plan);
  return { raw, db, id, plan, now, shots: shotsNow(now) };
};
const track = (o: Partial<{ key: string; name: string; durMs: number | null }> = {}) => ({ key: "u/u1/films/f/music/a.mp3", mime: "audio/mpeg", name: "Night drive.mp3", durMs: 192_000, ...o });
const sh = (mode: PlayShot["sound"]["mode"], look: PlayShot["look"] = "drawing") => ({ look, sound: { mode } }) as Pick<PlayShot, "look" | "sound">;

test("ACCEPTANCE: where the music is heard comes from the plan — full where a shot has no words, low under words, nothing in a silence", async () => {
  assert.equal(musicLevel(sh("breathe")), MUSIC_FULL);
  assert.equal(musicLevel(sh("vo")), MUSIC_UNDER);
  assert.equal(musicLevel(sh("sync")), MUSIC_UNDER);
  assert.equal(musicLevel(sh("silence")), 0);
  /* The credits are carried by it whatever their sound is said to be. */
  assert.equal(musicLevel(sh("silence", "credits")), MUSIC_FULL);
  assert.ok(MUSIC_FULL > MUSIC_UNDER && MUSIC_UNDER > 0 && MUSIC_FULL <= 1);
  /* On the sample film: every kind of shot is there, and each gets its level. */
  const w = await open();
  const modes = new Set(w.shots.map((s) => s.sound.mode));
  for (const m of ["vo", "breathe", "silence"] as const) assert.ok(modes.has(m), `the sample film has no ${m} shot`);
  for (const s of w.shots) assert.equal(musicLevel(s), s.look === "credits" || s.sound.mode === "breathe" ? MUSIC_FULL : s.sound.mode === "silence" ? 0 : MUSIC_UNDER);
});

test("the spans the encoder is sent cover the film end to end, in order, with neighbours at one level joined", async () => {
  const w = await open();
  const spans = musicSpans(w.shots);
  const last = w.shots[w.shots.length - 1];
  assert.equal(spans[0].start, 0);
  assert.ok(Math.abs(spans[spans.length - 1].end - (last.startS + last.dur)) < 0.001);
  for (let i = 1; i < spans.length; i++) {
    assert.ok(Math.abs(spans[i].start - spans[i - 1].end) < 0.001, "a gap or an overlap between spans");
    assert.notEqual(spans[i].level, spans[i - 1].level, "two neighbours at one level weren't joined");
  }
  assert.ok(spans.length < w.shots.length);
  /* And each moment of the film is at its shot's level. */
  for (const s of w.shots) {
    const mid = s.startS + s.dur / 2;
    assert.equal(spans.find((x) => mid >= x.start && mid < x.end)!.level, musicLevel(s));
  }
  assert.deepEqual(musicSpans([]), []);
});

test("one track a film: the newest is the film's, taking it off takes every one off, and nothing is deleted", async () => {
  const w = await open();
  assert.equal(await filmMusic(w.db, w.id), null);
  await addFilmMusic(w.db, { projectId: w.id, ...track() }, 1000);
  await addFilmMusic(w.db, { projectId: w.id, ...track({ key: "u/u1/films/f/music/b.m4a", name: "Second one.m4a", durMs: null }) }, 2000);
  const m = (await filmMusic(w.db, w.id))!;
  assert.deepEqual([m.key, m.name, m.durMs], ["u/u1/films/f/music/b.m4a", "Second one.m4a", null]);
  assert.equal(musicSrc(m), "/media/u/u1/films/f/music/b.m4a");
  /* Another film's is another film's. */
  assert.equal(await filmMusic(w.db, "someone-else"), null);
  assert.equal(await dropFilmMusic(w.db, w.id), 2);
  assert.equal(await filmMusic(w.db, w.id), null, "an older track came back when the newest was taken off");
  assert.equal((w.raw.prepare("SELECT COUNT(*) AS n FROM film_music").get() as { n: number }).n, 2);
  assert.equal(await dropFilmMusic(w.db, w.id), 0);
  /* A very long name is cut, not refused. */
  await addFilmMusic(w.db, { projectId: w.id, ...track({ name: "n".repeat(500) }) }, 3000);
  assert.equal((await filmMusic(w.db, w.id))!.name.length, 120);
});

test("the player is given the track and each shot's level; without music it is given nothing and makes no sound of its own", async () => {
  const w = await open();
  const page = (music: Awaited<ReturnType<typeof filmMusic>>) => renderFilm({ projectId: w.id, title: "t", plan: w.plan, rules: [], lens: "film", music });
  const data = (html: string) => JSON.parse(/<script type="application\/json" class="film-play" id="film-play">([\s\S]*?)<\/script>/.exec(html)![1]);
  assert.equal(data(page(null)).music, undefined);
  await addFilmMusic(w.db, { projectId: w.id, ...track() }, 1000);
  const d = data(page(await filmMusic(w.db, w.id)));
  assert.equal(d.music.src, "/media/u/u1/films/f/music/a.mp3");
  assert.equal(d.music.ramp, MUSIC_RAMP_S);
  assert.deepEqual(d.music.levels, (d.shots as PlayShot[]).map(musicLevel));
  assert.equal(d.music.levels.length, d.shots.length);
  /* The script: one looping track on the film's clock, moved toward its level, stopped with everything else. */
  const js = readFileSync("src/ui/pages/film-player.ts", "utf8");
  assert.match(js, /const tune = music \? new Audio\(music\.src\) : null;/);
  assert.match(js, /if \(tune\) \{ tune\.preload = "auto"; tune\.loop = true; tune\.volume = 0; \}/);
  assert.match(js, /const want = hushed \? 0 : \(music\.levels\[k\] \|\| 0\) \* Math\.max\(0, Math\.min\(1, \(totalS - T\) \/ \(music\.out \|\| 2\)\)\);/);
  assert.equal(d.music.out, MUSIC_OUT_S);
  assert.match(js, /tune\.volume = Math\.max\(0, Math\.min\(1, v < want \? Math\.min\(want, v \+ step\) : Math\.max\(want, v - step\)\)\);/);
  assert.match(js, /if \(tune\) \{ tuneTo\(T\); tuneAt = t0; tune\.volume = 0; tune\.play\(\)\.catch\(\(\) => \{\}\); \}/);
  /* It stops when the film is paused or ends, and not when one shot's sound gives way to the next: that would stop it at every cut. */
  assert.match(js, /const stopAudio = \(\) => \{ if \(audio\) \{ audio\.pause\(\); audio = null; \} stopSceneClips\(\); if \(clipEl\) clipEl\.pause\(\); if \(insetEl\) insetEl\.pause\(\); stopEmbed\(\); stopCarry\(\); \};/);
  assert.match(js, /const pause = \(\) => \{ playing = false; stopAudio\(\); stopTune\(\); render\(\); \};/);
  assert.match(js, /if \(T >= totalS\) \{ T = totalS - 0\.01; playing = false; stopAudio\(\); stopTune\(\); \}/);
  assert.match(js, /if \(playing\) \{ T0 = T; t0 = performance\.now\(\); tuneTo\(T\); \}/);
  /* The scene pair's two players are not given it: two tracks at once is noise. */
  assert.doesNotMatch(readFileSync("src/ui/pages/film-scenes.ts", "utf8"), /music/);
});

test("Rules: what music would do and the upload; with a track, its name and length, what it is doing, another, and off", async () => {
  const w = await open();
  const page = (music: Awaited<ReturnType<typeof filmMusic>>, lens: "rules" | "film" = "rules") => renderFilm({ projectId: w.id, title: "t", plan: w.plan, rules: [], lens, music });
  let html = page(null);
  assert.ok(html.includes(MUSIC_NONE) && html.includes(MUSIC_LIMIT));
  assert.ok(html.includes(`${MUSIC_ASK}<input class="music-file" type="file" accept="audio/*" data-project="${w.id}" hidden>`));
  assert.doesNotMatch(html, /film\/music\/off/);
  assert.match(MUSIC_LIMIT, /you’re allowed to use/);
  await addFilmMusic(w.db, { projectId: w.id, ...track({ name: 'Night <b>drive</b> & "more".mp3' }) }, 1000);
  html = page(await filmMusic(w.db, w.id));
  assert.ok(html.includes("Night &lt;b&gt;drive&lt;/b&gt; &amp; &quot;more&quot;.mp3 · 3:12"), "the file's name isn't shown as text with its length");
  assert.ok(html.includes(musicSays(w.shots)));
  assert.ok(html.includes(`action="/p/${w.id}/film/music/off"`) && html.includes("Take it off") && html.includes("Upload another<input"));
  assert.ok(!html.includes(MUSIC_NONE));
  /* Only on Rules. */
  assert.doesNotMatch(page(await filmMusic(w.db, w.id), "film"), /id="music"/);
  /* What it says is counted from the film. */
  const full = w.shots.filter((s) => s.look !== "credits" && s.sound.mode === "breathe").length;
  const none = w.shots.filter((s) => s.look !== "credits" && s.sound.mode === "silence").length;
  assert.ok(full > 1 && none > 0);
  assert.equal(musicSays(w.shots), `It carries ${full} shots with no words and the credits, plays low under every line, and stops for the ${none} ${none === 1 ? "shot" : "shots"} planned as silence.`);
  assert.equal(musicSays([{ look: "drawing", sound: { mode: "vo" } } as PlayShot]), "It carries the credits, plays low under every line, and stops for any shot planned as silence.");
  /* The credits are named once, and aren't counted as a shot with no words. */
  assert.equal(
    musicSays([{ look: "drawing", sound: { mode: "breathe" } }, { look: "credits", sound: { mode: "silence" } }, { look: "hold", sound: { mode: "silence" } }] as PlayShot[]),
    "It carries 1 shot with no words and the credits, plays low under every line, and stops for the 1 shot planned as silence.",
  );
});

test("the routes: whose film, what kind of file and how big before the body is read; off keeps the row; the render signs the track and sends the spans", () => {
  assert.equal(MUSIC_MAX_BYTES, 40 * 1024 * 1024);
  assert.ok(MUSIC_MIMES.includes("audio/mpeg") && MUSIC_MIMES.includes("audio/wav") && !MUSIC_MIMES.includes("video/mp4"));
  const src = readFileSync("src/index.ts", "utf8");
  const up = src.slice(src.indexOf('app.post("/api/films/:id/music"'), src.indexOf('app.post("/p/:id/film/music/off"'));
  assert.match(up, /const project = await getProject\(c\.env\.DB, c\.req\.param\("id"\) \?\? "", user\.id\);\s+if \(!project\) return c\.json\(\{ error: "no such film" \}, 404\);/);
  assert.match(up, /if \(!MUSIC_MIMES\.includes\(mime\)\) return c\.json\(\{ error: [^}]+\}, 415\);/);
  assert.match(up, /if \(Number\(c\.req\.header\("content-length"\)\) > MUSIC_MAX_BYTES\) return c\.json\(\{ error: over \}, 413\);\s+const bytes = await c\.req\.arrayBuffer\(\);/);
  assert.match(up, /if \(bytes\.byteLength > MUSIC_MAX_BYTES\) return c\.json\(\{ error: over \}, 413\);/);
  /* The name never reaches the key. */
  assert.match(up, /const key = `u\/\$\{user\.id\}\/films\/\$\{project\.id\}\/music\/\$\{crypto\.randomUUID\(\)\}\.\$\{ext\}`;/);
  const off = src.slice(src.indexOf('app.post("/p/:id/film/music/off"'));
  assert.match(off.slice(0, 600), /if \(!project\) return c\.notFound\(\);\s+await dropFilmMusic\(c\.env\.DB, project\.id\);/);
  const job = readFileSync("src/film-render.ts", "utf8");
  assert.match(job, /const track = await filmMusic\(env\.DB, opts\.projectId\);[\s\S]+?const musicUrl = track \? await sign\(track\.key\) : null;\s+if \(track && !musicUrl\) return void \(await fail\("Couldn't give the encoder a way to read the film's music\."\)\);/);
  assert.match(job, /\.\.\.\(musicUrl \? \{ music: \{ url: musicUrl, spans: musicSpans\(shots\), ramp: MUSIC_RAMP_S, end: built\.durationS, out: MUSIC_OUT_S \} \} : \{\}\),/);
  /* The encoder: a curve from the spans, the track looped, ending with the film, the picture untouched, before loudness is measured. */
  const enc = readFileSync("container/render.mjs", "utf8");
  const mix = enc.slice(enc.indexOf("THE FILM'S MUSIC, laid under"), enc.indexOf("The source copies and the parts are dead weight"));
  assert.ok(mix.length > 500);
  assert.match(mix, /curve = `if\(lt\(t,\$\{spans\[i\]\.end\.toFixed\(3\)\}\),\$\{here\},\$\{curve\}\)`;/);
  assert.match(mix, /"-stream_loop", "-1", "-i", plan\.music\.url,/);
  assert.match(mix, /volume='\$\{curve\}':eval=frame\[m\];/);
  assert.match(mix, /amix=inputs=2:duration=first:dropout_transition=0:normalize=0,alimiter=/);
  assert.match(mix, /"-map", "0:v", "-map", "\[a\]",\s+"-c:v", "copy",/);
  /* The finished file's measurement is the last loudnorm report in the encoder; the per-part one for matching levels (container/levels.mjs) comes before the join. */
  assert.ok(enc.indexOf("THE FILM'S MUSIC, laid under") < enc.lastIndexOf("loudnorm=print_format=json"), "the music is mixed after the loudness is measured");
  /* The client: a backtick would end the template it lives in. */
  const client = readFileSync("src/ui/client.ts", "utf8");
  const h = client.slice(client.indexOf('document.querySelectorAll(".music-file")'), client.indexOf('document.querySelectorAll(".clip-file")'));
  assert.match(h, /"\/api\/films\/" \+ input\.getAttribute\("data-project"\) \+ "\/music"/);
  assert.match(h, /"x-file-name": encodeURIComponent\(file\.name \|\| ""\)/);
  assert.ok(!h.includes("`") && !h.includes("${"));
});

test("the music fades out over the film's last two seconds, and the package's manifest names the track", async () => {
  assert.equal(MUSIC_OUT_S, 2);
  assert.equal(musicOut(0, 60), 1);
  assert.equal(musicOut(58, 60), 1);
  assert.equal(musicOut(59, 60), 0.5);
  assert.equal(musicOut(60, 60), 0);
  assert.equal(musicOut(61, 60), 0);
  /* A film shorter than the fade starts part-way down, and never above full. */
  assert.equal(musicOut(0, 1), 0.5);
  const enc = readFileSync("container/render.mjs", "utf8");
  assert.match(enc, /if \(Number\.isFinite\(endS\) && Number\.isFinite\(outS\) && outS > 0 && endS > 0\) curve = `\(\$\{curve\}\)\*min\(1,max\(0,\(\$\{endS\.toFixed\(3\)\}-t\)\/\$\{outS\.toFixed\(3\)\}\)\)`;/);
  /* The manifest. */
  const w = await open();
  const parts = { claims: [], wide: w.now.wide, shots: w.shots };
  const manifest = (music?: { name: string; durMs: number | null } | null) => JSON.parse(String(filmPackage("t", "", w.now.film, { ...parts, music } as never, new Date(0)).find((f) => f.name === "manifest.json")!.data));
  assert.equal(manifest(null).music, undefined);
  assert.equal(manifest().music, undefined);
  assert.deepEqual(manifest({ name: "Night drive.mp3", durMs: 192_000 }).music, { file: "Night drive.mp3", length: "3:12", from: "uploaded by the maker" });
  assert.deepEqual(manifest({ name: "", durMs: null }).music, { file: "a track with no name", from: "uploaded by the maker" });
  assert.match(readFileSync("src/index.ts", "utf8"), /music: await filmMusic\(c\.env\.DB, project\.id\)\.then\(\(m\) => \(m \? \{ name: m\.name, durMs: m\.durMs \} : null\)\),/);
});
