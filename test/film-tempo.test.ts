/**
 * THE BEAT OF A FILM'S MUSIC, AND A MONTAGE CUT ON IT.
 *
 * In the person's terms: they put a track under a film and, a few seconds
 * later, the Rules tab says how fast it is. A montage then has a third box,
 * "Cut on the bars of the film's music": its pictures change on the bar
 * lines of the track, wherever the shot falls in the film. A track with no
 * steady beat says so and offers nothing to cut on. When the track
 * couldn't be listened to, the tab says that and offers to listen again.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { askTempo, BAR_BEATS, BAR_LEAST_S, barS, barsIn, beatOf, NO_MACHINE, NOT_HEARD, readTempo, runTempo, TEMPO_STALE_MS, TEMPO_STOPPED, tempoNow, tempoSays, type TempoRow } from "../src/film-tempo.ts";
import { addFilmMusic, filmMusic } from "../src/film-music.ts";
import { addFilmClip } from "../src/film-clips.ts";
import { createFilmFromScript, editShot, filmNow, getFilmPlan, getFilmRules } from "../src/film-store.ts";
import { LEAD_LEAST_S, MONTAGE_LOOK, MONTAGE_MUSIC, montageMarks, montageOf, musicEdges } from "../src/film-montage.ts";
import { shotsNow } from "../src/film-player.ts";
import { filmRenderPlan, montageShot } from "../src/film-render.ts";
import { parseSectionRule, PlanShapeError } from "../src/film-plan.ts";
import { renderShot } from "../src/ui/pages/film-shot.ts";
import { renderFilm, TEMPO_AGAIN } from "../src/ui/pages/film.ts";
import { stockEdit } from "../src/stock-nasa.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

const src = (...p: string[]) => readFileSync(join(import.meta.dirname, "..", ...p), "utf8");
const row = (r: Partial<TempoRow> = {}): TempoRow => ({ bpm: null, beatS: null, none: false, why: null, at: null, ...r });
async function film(pictures = 3) {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  const db = fakeD1(raw) as unknown as D1Database;
  const id = await createFilmFromScript(db, "u1", { title: "Apollo", script: "It took four days to get there.\n\nThey went to the Moon and came back." });
  const p0 = (await getFilmPlan(db, id))!;
  /* The second shot, so it doesn't start on the film's first beat. */
  const ref = { section: p0.sections[0].id, i: 1 };
  await editShot(db, id, p0, ref, stockEdit({ id: "A", title: "The Moon", year: null, credit: "NASA", thumb: "", page: "" }), 1000);
  for (let k = 0; k < pictures; k++) await addFilmClip(db, { projectId: id, ref, key: `u/u1/${"ABCDEFGH"[k]}.jpg`, mime: "image/jpeg", durMs: null }, 2000 + k);
  const musicId = await addFilmMusic(db, { projectId: id, key: "u/u1/track.mp3", mime: "audio/mpeg", name: "Track", durMs: 180000 }, 3000);
  const plan = async () => (await getFilmPlan(db, id))!;
  const now = async () => filmNow(db, id, await plan());
  const heard = (bpm: number, beatS: number) => raw.prepare("UPDATE film_music SET bpm = ?, beat_s = ? WHERE id = ?").run(bpm, beatS, musicId);
  return { raw, db, id, ref, musicId, plan, now, heard };
}

// ── the track's row ──────────────────────────────────────────────────────

test("what a track's row says of its beat: found, none, failed, being listened to, or never asked", () => {
  assert.deepEqual(tempoNow(row()), { state: "unasked" });
  assert.deepEqual(tempoNow(row({ at: 1000 }), 2000), { state: "listening" });
  assert.deepEqual(tempoNow(row({ at: 1000 }), 1000 + TEMPO_STALE_MS + 1), { state: "failed", why: TEMPO_STOPPED });
  assert.deepEqual(tempoNow(row({ at: 1000, why: NOT_HEARD }), 2000), { state: "failed", why: NOT_HEARD });
  assert.deepEqual(tempoNow(row({ at: 1000, none: true }), 9e12), { state: "none" });
  assert.deepEqual(tempoNow(row({ at: 1000, bpm: 96.03, beatS: 0.05, why: "old" }), 9e12), { state: "found", bpm: 96.03, beatS: 0.05 });
  assert.equal(tempoSays({ state: "found", bpm: 96.03, beatS: 0.05 }), "96 beats a minute. A montage can cut on its bars.");
  assert.equal(tempoSays({ state: "none" }), "No steady beat was found in it, so nothing can be cut to its beat.");
  assert.equal(tempoSays({ state: "listening" }), "Listening for its beat…");
  assert.equal(tempoSays({ state: "failed", why: NO_MACHINE }), NO_MACHINE);
  assert.equal(tempoSays({ state: "unasked" }), "Its beat hasn’t been listened for.");
});

test("what the machine says is read closed: a tempo in range with its first beat inside one beat, or no beat, or nothing usable", () => {
  assert.deepEqual(readTempo({ v: 1, bpm: 120.04, first: 0.251, seconds: 30 }), { bpm: 120.04, beatS: 0.251 });
  assert.equal(readTempo({ bpm: null, first: null, seconds: 20 }), "none");
  for (const bad of [null, "120", {}, { bpm: 120 }, { bpm: "120", first: 0 }, { bpm: 120, first: null }, { bpm: null, first: 0.2 }, { bpm: 20, first: 0 }, { bpm: 400, first: 0 }, { bpm: 120, first: -0.1 }, { bpm: 120, first: 0.9 }, { bpm: Number.NaN, first: 0 }, { error: "x" }]) assert.equal(readTempo(bad), null, JSON.stringify(bad));
});

test("a listening is asked for once, written on the row first; what comes back is the track's answer, and every failure is a sentence and not the machine's words", async () => {
  const f = await film();
  assert.deepEqual((await filmMusic(f.db, f.id))!.tempo, row());
  assert.equal(await askTempo(f.db, f.musicId, 5000), true);
  assert.equal(await askTempo(f.db, f.musicId, 6000), false, "it is being listened to");
  assert.equal(tempoNow((await filmMusic(f.db, f.id))!.tempo, 6000).state, "listening");
  assert.equal(await askTempo(f.db, "nope"), false);
  const env = { DB: f.db } as never;
  /* The machine isn't there; it answers nonsense; it throws its own words. */
  const runs: Array<[() => Promise<unknown>, string]> = [
    [async () => { throw new Error("boom: ffmpeg said /tmp/x at 0x55"); }, NOT_HEARD],
    [async () => ({ bpm: 999, first: 0 }), NOT_HEARD],
    [async () => "<html>", NOT_HEARD],
  ];
  for (const [listen, why] of runs) {
    assert.equal(await runTempo(env, "u1", f.id, f.musicId, listen as never), false);
    const t = (await filmMusic(f.db, f.id))!.tempo;
    assert.deepEqual([t.why, t.bpm, t.none], [why, null, false]);
    /* After a failure it can be asked for again, and asking clears the sentence. */
    assert.equal(await askTempo(f.db, f.musicId, 7000), true);
    assert.equal((await filmMusic(f.db, f.id))!.tempo.why, null);
  }
  /* With no machine bound at all, the real call says so in its own sentence. */
  assert.equal(await runTempo(env, "u1", f.id, f.musicId), false);
  assert.equal((await filmMusic(f.db, f.id))!.tempo.why, NO_MACHINE);
  /* Somebody else's film isn't listened to. */
  await assert.rejects(() => runTempo(env, "u2", f.id, f.musicId, async () => ({ bpm: 120, first: 0 })), /isn't here/);
  /* It answers. */
  let asked = 0;
  assert.equal(await runTempo(env, "u1", f.id, f.musicId, async (_e, name, key) => (asked++, assert.equal(key, "u/u1/track.mp3"), assert.equal(name, `tempo-${f.musicId}`), { v: 1, bpm: 120.04, first: 0.251, seconds: 180 })), true);
  const t = (await filmMusic(f.db, f.id))!.tempo;
  assert.deepEqual([t.bpm, t.beatS, t.none, t.why], [120.04, 0.251, false, null]);
  /* Delivered twice, it listens once; and it isn't asked for again. */
  assert.equal(await runTempo(env, "u1", f.id, f.musicId, async () => (asked++, { bpm: 60, first: 0 })), true);
  assert.equal(asked, 1);
  assert.equal(await askTempo(f.db, f.musicId), false);
  /* The machine's seconds are on the meter. */
  assert.equal((f.raw.prepare("SELECT COUNT(*) AS n FROM usage_events WHERE job_type = 'tempo' AND outcome = 'found'").get() as { n: number }).n, 3, "the two answers that weren't a tempo, and the one that was");
  assert.equal((f.raw.prepare("SELECT COUNT(*) AS n FROM usage_events WHERE job_type = 'tempo' AND outcome = 'failed'").get() as { n: number }).n, 1, "the one that threw; no machine at all costs nothing");
  /* A track with no steady beat is an answer too, and is not asked for again. */
  const g = await film();
  assert.equal(await runTempo({ DB: g.db } as never, "u1", g.id, g.musicId, async () => ({ bpm: null, first: null, seconds: 40 })), true);
  assert.equal(tempoNow((await filmMusic(g.db, g.id))!.tempo).state, "none");
  assert.equal(await askTempo(g.db, g.musicId), false);
  assert.equal((await g.now()).beat, null);
});

// ── bars ─────────────────────────────────────────────────────────────────

test("the bar lines inside a shot are read off the tempo on the film's clock, and start again where the track comes round", () => {
  assert.deepEqual([BAR_BEATS, BAR_LEAST_S], [4, 1.2]);
  assert.equal(barS(120), 2);
  assert.equal(barS(96), 2.5, "the canvas's cut every two and a half seconds at 96");
  assert.equal(barS(240), 2, "a bar under 1.2 seconds is taken two at a time");
  const beat = { bpm: 120, beatS: 0.25, loopS: null };
  assert.deepEqual(barsIn(beat, 0, 7), [0.25, 2.25, 4.25, 6.25]);
  assert.deepEqual(barsIn(beat, 3, 6), [1.25, 3.25, 5.25], "seconds into the shot, wherever it starts");
  assert.deepEqual(barsIn(beat, 2.25, 4), [0, 2], "a bar line on the shot's first frame is one of them, and one on its last isn't");
  assert.deepEqual(barsIn(beat, 100.5, 1), [], "a shot between two bar lines has none");
  assert.deepEqual(barsIn(beat, 0, 1000, 5).length, 5);
  /* A nine-second track under a longer film: its bars at 0.25, 2.25 … 8.25, then it starts again at 9 and they are at 9.25, 11.25 … */
  assert.deepEqual(barsIn({ ...beat, loopS: 9 }, 7, 8), [1.25, 2.25, 4.25, 6.25]);
  assert.deepEqual(barsIn({ ...beat, loopS: 9 }, 18, 4), [0.25, 2.25]);
  assert.deepEqual(barsIn({ ...beat, loopS: 9 }, 26, 3), [0.25, 1.25], "the last bar of one pass, then the first of the next");
  /* The film's beat: the music's, once found. */
  assert.equal(beatOf(null), null);
  assert.equal(beatOf({ durMs: 1000, tempo: row({ none: true }) }), null);
  assert.deepEqual(beatOf({ durMs: 180000, tempo: row({ bpm: 96, beatS: 0.1 }) }), { bpm: 96, beatS: 0.1, loopS: 180 });
  assert.deepEqual(beatOf({ durMs: null, tempo: row({ bpm: 96, beatS: 0.1 }) }), { bpm: 96, beatS: 0.1, loopS: null });
  /* Cuts from bar lines: the first picture from the start, then one a bar line, never a flash of a first picture. */
  assert.equal(LEAD_LEAST_S, 0.6);
  assert.deepEqual(musicEdges([0.25, 2.25, 4.25, 6.25], 3), [0, 2.25, 4.25]);
  assert.deepEqual(musicEdges([1.25, 3.25, 5.25], 3), [0, 1.25, 3.25]);
  assert.deepEqual(musicEdges([0.6, 2.6], 5), [0, 0.6, 2.6], "fewer bars than pictures: fewer cuts");
  assert.deepEqual(musicEdges([], 4), [0]);
});

// ── the montage on it ────────────────────────────────────────────────────

test("a montage cut on the music changes picture on the track's bar lines; the rule is written only where there is a beat, with a bar's room a picture", async () => {
  assert.deepEqual(montageOf({ music: true, glitch: true }), { glitch: true, music: true });
  assert.deepEqual(parseSectionRule({ kind: "shot", section: "s1", block: 0, device: "montage", montage: { music: true } }, "r", true, 3).montage, { music: true });
  assert.throws(() => parseSectionRule({ kind: "shot", section: "s1", block: 0, device: "montage", montage: { music: false } }, "r", true, 3), PlanShapeError);
  const f = await film(3);
  /* No beat found yet: asked for, the box isn't written, and the montage is a plain one. */
  assert.equal(await editShot(f.db, f.id, await f.plan(), f.ref, { device: "montage", montage: { music: true } }, 5000), 1);
  let b = (await f.plan()).sections[0].blocks[1];
  assert.deepEqual([b.device, b.montage], ["montage", {}]);
  assert.equal(shotsNow(await f.now())[1].montage!.edges, undefined);
  /* The track is heard: 120 a minute, first beat at 0.25. Now the box is a change, and is said, with two seconds a picture. */
  f.heard(120, 0.25);
  assert.deepEqual((await f.now()).beat, { bpm: 120, beatS: 0.25, loopS: 180 });
  await editShot(f.db, f.id, await f.plan(), f.ref, { secs: 3, secsWas: b.dur }, 5500);
  assert.equal(await editShot(f.db, f.id, await f.plan(), f.ref, { device: "montage", montage: { music: true } }, 6000), 1);
  b = (await f.plan()).sections[0].blocks[1];
  assert.deepEqual([b.montage, b.dur], [{ music: true }, 6]);
  const rules = await getFilmRules(f.db, f.id, 3);
  assert.match(rules[rules.length - 1].text!, /a montage of its 3 pictures, cut on the music’s bars, and 6 seconds to cut through them in\.$/);
  assert.equal(await editShot(f.db, f.id, await f.plan(), f.ref, { device: "montage", montage: { music: true } }, 7000), 0, "unchanged");
  /* In the player: the cuts begin on the bar lines inside the shot, wherever it starts. */
  const now = await f.now();
  const list = shotsNow(now);
  const sh = list[1];
  const bars = barsIn(now.beat!, sh.startS, sh.dur);
  assert.deepEqual(sh.montage!.edges, musicEdges(bars, 3));
  assert.equal(sh.montage!.edges!.length, 3, "room for all three");
  for (const e of sh.montage!.edges!.slice(1)) assert.ok(Math.abs((((sh.startS + e - 0.25) % 2) + 2) % 2) < 1e-6 || Math.abs((((sh.startS + e - 0.25) % 2) + 2) % 2 - 2) < 1e-6, `a cut at ${sh.startS + e}s of the film is on a bar line`);
  /* The marks follow the edges, and a cut is torn from its own beginning. */
  const m = { dur: sh.dur, ...sh.montage!, glitch: true as const, ...MONTAGE_LOOK };
  const on = (lt: number) => /href="([^"]+)"/.exec(montageMarks(m, lt))![1].slice(-5, -4);
  const [, e1, e2] = sh.montage!.edges!;
  assert.deepEqual([on(0), on(e1 - 0.01), on(e1), on(e2 - 0.01), on(e2), on(sh.dur)], ["A", "A", "B", "B", "C", "C"]);
  const bars7 = (s: string) => (s.match(/<rect x="-?[\d.]+" y="[\d.]+" width="960"/g) ?? []).length;
  assert.deepEqual([bars7(montageMarks(m, e1 + 0.1)), bars7(montageMarks(m, e1 + 0.3)), bars7(montageMarks(m, e1 - 0.05))], [7, 0, 0]);
  /* The file is sent the same edges. */
  const pictures = Object.fromEntries(sh.montage!.cuts.map((c) => [c.image, "data:image/jpeg;base64,AA"]));
  assert.deepEqual(montageShot(sh, pictures).edges, sh.montage!.edges);
  assert.deepEqual(filmRenderPlan(list, pictures).cuts[1].push!.edges, sh.montage!.edges);
  /* And the page a person watches it on plays the same edges. The first whole run for real found the page working its shots out with no beat: the rule was written, the file was right, and the player on the page cut in equal shares. */
  const watched = renderFilm({ projectId: f.id, title: "Apollo", plan: now.film as never, rules: now.rules, finds: [], busy: new Set(), failed: new Map(), missed: new Set(), takes: [], drawings: [], clips: now.clips, wide: now.wide, lens: "film", music: await filmMusic(f.db, f.id) } as never);
  const played = JSON.parse(/id="film-play"[^>]*>([\s\S]*?)<\/script>/.exec(watched)![1]) as { shots: { montage?: { edges?: number[] } }[] };
  assert.deepEqual(played.shots[1].montage!.edges, sh.montage!.edges);
  /* The shot moves in the film (the one before it gets longer): its cuts move with the bars, and are still on them. */
  await editShot(f.db, f.id, await f.plan(), { section: f.ref.section, i: 0 }, { secs: now.film.sections[0].blocks[0].dur + 1, secsWas: now.film.sections[0].blocks[0].dur }, 8000);
  const moved = shotsNow(await f.now())[1];
  assert.notDeepEqual(moved.montage!.edges, sh.montage!.edges);
  assert.deepEqual(moved.montage!.edges, musicEdges(barsIn(now.beat!, moved.startS, moved.dur), 3));
  /* Made too short for a bar each, the pictures that get no bar don't get on, and the countdown counts the ones that do. */
  await editShot(f.db, f.id, await f.plan(), f.ref, { secs: 3, secsWas: 6 }, 9000);
  const short = shotsNow(await f.now())[1];
  assert.ok(short.montage!.cuts.length < 3 && short.montage!.cuts.length === short.montage!.edges!.length);
  /* Unticked, it is an equal share each again. */
  assert.equal(await editShot(f.db, f.id, await f.plan(), f.ref, { device: "montage", montage: {} }, 9500), 1);
  assert.equal(shotsNow(await f.now())[1].montage!.edges, undefined);
});

test("the pages: the Rules tab says what was heard and offers to listen again after a failure; the shot's page offers the box only where there is a beat", async () => {
  const f = await film(2);
  const rulesTab = async (at: number) => {
    const n = await f.now();
    return renderFilm({ projectId: f.id, title: "Apollo", plan: n.film as never, rules: n.rules, finds: [], busy: new Set(), failed: new Map(), missed: new Set(), takes: [], drawings: [], clips: n.clips, wide: n.wide, lens: "rules", music: await filmMusic(f.db, f.id), now: at } as never);
  };
  let html = await rulesTab(4000);
  assert.ok(html.includes("Its beat hasn’t been listened for.") && html.includes(TEMPO_AGAIN));
  assert.match(html, new RegExp(`<form method="post" action="/p/${f.id}/film/music/tempo"`));
  await askTempo(f.db, f.musicId, 5000);
  html = await rulesTab(6000);
  assert.ok(html.includes("Listening for its beat…") && !html.includes(TEMPO_AGAIN));
  html = await rulesTab(5000 + TEMPO_STALE_MS + 5);
  assert.ok(html.includes(TEMPO_STOPPED) && html.includes(TEMPO_AGAIN));
  f.heard(96.03, 0.05);
  html = await rulesTab(6000);
  assert.ok(html.includes("96 beats a minute. A montage can cut on its bars.") && !html.includes(TEMPO_AGAIN));
  /* The shot's page. */
  const shotPage = async (beat: boolean) => {
    const n = await f.now();
    return renderShot({ projectId: f.id, film: n.film, section: n.film.sections[0], i: 1, drawings: [], edited: true, oldTake: false, clip: n.clips[n.clips.length - 1], stills: n.clips, beat });
  };
  assert.ok(!(await shotPage(false)).includes(MONTAGE_MUSIC));
  assert.match(await shotPage(true), new RegExp(`<input type="checkbox" name="montage_music" value="1" [^>]*>${MONTAGE_MUSIC}</label>`));
  await editShot(f.db, f.id, await f.plan(), f.ref, { device: "montage", montage: { music: true } }, 7000);
  assert.match(await shotPage(true), /name="montage_music" value="1" checked/);
  /* The routes: a track is listened for as it is put on; the page is told whether there is a beat; the box reaches the save. */
  const index = src("src", "index.ts");
  assert.ok(index.includes("await sendTempo(c.env, c.executionCtx, user.id, project.id, musicId);"));
  assert.ok(index.includes("if (!(await askTempo(env.DB, musicId))) return false;"));
  assert.ok(index.includes("beat: Boolean(now.beat),"));
  assert.ok(src("src", "queue.ts").includes('case "film-tempo": {\n      await startJob(env.DB, msg.jobId, "listening for its beat");\n      await runTempo(env, msg.userId, msg.projectId, msg.id);'));
  /* The machine: the endpoint exists, reads the audio at the meter's rate, and the image carries the file. */
  const machine = src("container", "render.mjs");
  assert.ok(machine.includes('if (path === "/tempo") return tempo(body.url, res);') && machine.includes('"-ac", "1", "-ar", String(TEMPO_RATE), "-f", "s16le", "pipe:1"'));
  assert.ok(src("container", "Dockerfile").includes("COPY tempo.mjs ."));
});
