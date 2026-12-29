/**
 * SHORTS OUT OF A LONG FILM (decision 175).
 *
 * Acceptance in the person's terms: I'm shown the exchanges that would stand
 * by themselves, with their words and why; the ones I pick come out vertical,
 * with the words where a phone doesn't cover them; whatever I did to a shot in
 * the film is in the short; and the film is left alone.
 */
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
// @ts-expect-error The encoder's own file, plain JavaScript.
import { atCuts, CHIN, CLOSE, fillOf, readTall, SQUARE_Y, tallGraph, WORDS_UP } from "../container/tall.mjs";
import { connectServer } from "../src/connect-tools.ts";
import type { Env } from "../src/env.ts";
import { shotsNow, type PlayShot } from "../src/film-player.ts";
import type { FilmRenderPlan } from "../src/film-render.ts";
import { madeShorts, runFilmShort, SHORT_GONE, shortPlan, spanOf, tallPlan } from "../src/film-short-make.ts";
import { forShort, saidOn, SHORT_KIND, SHORT_LEAST_S, SHORT_MOST_S, SHORTS_SHOWN, stretchAt, suggestShorts, tallCues, tallShots } from "../src/film-shorts.ts";
import { createFilmFromScript, filmNow, getFilmPlan } from "../src/film-store.ts";
import { latestFilmRender } from "../src/film-render.ts";
import { createJob } from "../src/jobs.ts";
import { createRender } from "../src/render-job.ts";
import { renderShorts, SHORT_AGAIN, SHORT_GET, SHORT_MAKE, SHORTS_NONE, type ShortsData } from "../src/ui/pages/film-shorts.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

let at = 0;
/** One shot, as the player has it. */
const shot = (who: "you" | "them" | "quiet", text: string, dur = 8, o: Record<string, unknown> = {}): PlayShot => {
  at++;
  return { section: "s1", sceneTitle: "The harbour", sceneN: 1, shot: at, shots: 9, startS: 0, dur, look: who === "you" ? "drawing" : "clip", label: "", credit: null, by: null, kinetic: false, drawing: null, image: null,
    clip: who === "you" ? null : { src: "/media/u/x.mp4", durS: 60, fromS: 0, sound: who === "them" }, sound: { mode: who === "you" ? "vo" : who === "them" ? "sync" : "breathe", says: "", text, take: null }, ...o } as unknown as PlayShot;
};
const film = (...all: PlayShot[]): PlayShot[] => { let t = 0; at = 0; return all.map((s, k) => { const x = { ...s, shot: s.section === "s1" ? k + 1 : s.shot, startS: t }; t += s.dur; return x; }); };

test("ACCEPTANCE: what is offered is an exchange, a quarter of a minute to a minute long, with every word of it, by whom, and why", () => {
  const shots = film(
    shot("you", "The harbour opened in the spring."), shot("you", "Forty boats came in the first week."),
    shot("them", "“We never lost a boat”", 6, { by: "A captain, 1961" }), shot("you", "The harbour's own log has eleven of them."), shot("quiet", "", 5),
    shot("you", "The log was kept in a drawer."));
  const [p, ...rest] = suggestShorts(shots);
  assert.equal(rest.length, 0, "nothing that overlaps it");
  assert.ok(p.secs >= SHORT_LEAST_S && p.secs <= SHORT_MOST_S, String(p.secs));
  assert.ok(p.said.some((s) => s.theirs) && p.said.some((s) => !s.theirs), "both of them");
  assert.deepEqual(p.said.find((s) => s.theirs), { theirs: true, text: "We never lost a boat.", who: "A captain, 1961" });
  assert.deepEqual([p.grade, /“We never lost a boat” is answered/.test(p.reason)], ["strong", true], p.reason);
  assert.ok(!/\d+ ?%|score/i.test(p.reason));
  assert.equal(suggestShorts(film(shot("you", "The log is here.", 9), shot("them", "We never lost a boat.", 9), shot("quiet", "", 14)))[0].b, 2, "it doesn't end on nothing being said, however good a length that would be");
});
test("nobody in a clip, or nobody but them, is not an exchange; and one never runs over two sections", () => {
  assert.deepEqual(suggestShorts(film(shot("you", "One thing."), shot("you", "Another."), shot("you", "A third."))), []);
  assert.deepEqual(suggestShorts(film(shot("them", "One thing."), shot("them", "Another."), shot("them", "A third."))), []);
  assert.deepEqual(suggestShorts(film(shot("you", "The log is here.", 9), shot("them", "We never lost a boat.", 9, { section: "s2", shot: 1 }))), []);
  assert.deepEqual(suggestShorts(film(shot("you", "The log is here.", 40), shot("them", "We never lost a boat.", 40))), [], "over a minute");
  assert.deepEqual(suggestShorts(film(shot("you", "The log is here.", 5), shot("them", "We never lost a boat.", 5))), [], "over before anybody has arrived");
});
test("one that starts on a word pointing at something before it is not called strong, however the word is written; nor is one that stops at a comma", () => {
  const start = (line: string, end = "We never lost a boat.") => suggestShorts(film(shot("you", line, 9), shot("them", end, 9)))[0];
  assert.equal(start("The captain was asked about it.").grade, "strong");
  assert.notEqual(start("They're all in on it.").grade, "strong");
  assert.notEqual(start("He’s asked about it.").grade, "strong");
  assert.notEqual(start("The captain was asked.", "We never lost a boat, a crate,").grade, "strong");
  assert.equal(start("The captain was asked.", "We never lost a boat").grade, "strong", "a quotation written down without its full stop is a whole sentence");
  assert.equal(saidOn(shot("them", "Marlowe: “We never lost a boat”"))!.text, "Marlowe: “We never lost a boat.”", "a name before the words, and both its marks kept");
});
test("a film told in words on the picture has exchanges too, and they aren't written under it twice", () => {
  const words = shot("you", "The harbour's own log has eleven of them.", 9), told = { ...words, kinetic: true, sound: { ...words.sound, mode: "words" } } as PlayShot, all = film(shot("them", "We never lost a boat.", 9), told);
  assert.equal(suggestShorts(all)[0].said[1].text, "The harbour's own log has eleven of them.");
  assert.ok(tallCues(all).every((c) => c.end_ms <= 9000));
});
test("a long film is offered the best few, in its own order, none over another", () => {
  const all = Array.from({ length: 40 }, (_, k) => [shot("you", `Line number ${k} is about the harbour.`, 9), shot("them", `Boat number ${k} came back.`, 9)]).flat(), picks = suggestShorts(film(...all));
  assert.equal(picks.length, SHORTS_SHOWN);
  for (let k = 1; k < picks.length; k++) assert.ok(picks[k].a >= picks[k - 1].b);
  const better = [shot("you", "The harbour opened.", 8), shot("them", "We never lost a boat.", 8), shot("you", "It lost eleven.", 8), shot("them", "Not one.", 8)].map((x) => ({ ...x, section: "s2" }));
  assert.deepEqual(suggestShorts(film(shot("you", "The log is here.", 9), shot("them", "We never lost a boat.", 9), ...better)).map((x) => x.a), [0, 2], "the better one is later, and stays later");
});
test("a short is known by its ends, wherever they have moved to; one whose end has gone is not guessed at", () => {
  const shots = film(shot("you", "One."), shot("them", "Two."), shot("you", "Three.")), span = spanOf(shots, 1, 3);
  assert.deepEqual([span.from, span.till, span.line], ["s1:1", "s1:2", "Two."]);
  assert.deepEqual(stretchAt(shots, span), { a: 1, b: 3 });
  assert.deepEqual(stretchAt([shot("you", "New.", 3, { section: "s0" }), ...shots], span), { a: 2, b: 4 });
  assert.equal(stretchAt(shots.slice(0, 2), span), null);
  assert.equal(stretchAt(shots, { from: "s1:2", till: "s1:0" }), null, "ending before it starts");
});

test("ACCEPTANCE: somebody in a clip may fill the frame; anything with words, a drawing or a mark on it is whole; and whose clip it is goes under the words", () => {
  const credited = { credit: "Credit: A channel", speaker: { name: "A captain", sub: "1961" } };
  const all = film(shot("them", "Two.", 4, credited), shot("you", "Three.", 5), ...[{ title: "<svg/>" }, { notes: [{}] }, { marks: [{}] }, { cutout: {} }, { montage: {} }, { inset: {} }, { count: [{}] }, { over: "<g/>" }, { kinetic: true }, { scene: {} }].map((o) => shot("them", "Said.", 2, o)));
  const t = tallShots(all);
  assert.deepEqual(t.slice(0, 2), [{ from: 0, till: 4, how: "fill", by: "A captain, 1961. Credit: A channel" }, { from: 4, till: 9, how: "whole" }]);
  assert.deepEqual(t.slice(2).map((x) => x.how), Array(10).fill("whole"));
  for (let k = 1; k < t.length; k++) assert.equal(t[k].from, t[k - 1].till);
  const wide = forShort(all);
  assert.deepEqual([wide[0].credit, wide[0].speaker], [null, undefined], "not left half off the edge of the frame");
  assert.equal(all[0].credit, "Credit: A channel", "and the film's own shots are as they were");
});
test("every word said is under it in its own time, but not under words that are the picture; a name kept out of the film is kept out of these", () => {
  const all = film(shot("you", "The harbour opened in the spring.", 5, { breath: 1 }), shot("quiet", "", 3), shot("them", "Marlowe never lost a boat.", 4), shot("you", "Eleven of them.", 4, { kinetic: true }), shot("you", "Eleven.", 4, { bare: true }), shot("you", "The end.", 2, { title: "<svg/>" }));
  const c = tallCues(all, [{ name: "Marlowe", ways: ["Marlowe"] }] as never);
  assert.equal(c[0].start_ms, 0);
  assert.ok(c.every((x) => x.end_ms > x.start_ms) && c.filter((x) => x.start_ms < 5000).every((x) => x.end_ms <= 4000), "over by the last word, and not on through the breath");
  assert.ok(c.some((x) => x.start_ms === 8000), "after the quiet shot");
  assert.ok(c.every((x) => x.end_ms <= 12_000), "nothing under the words that move, the line that is the picture, or the title");
  assert.ok(!JSON.stringify(c).includes("Marlowe"));
});

/** What the machine says of one face, half a second at a time. */
const faces = (n: number, ...f: number[][]) => Array.from({ length: n }, () => ({ faces: f }));
test("ACCEPTANCE: a face with room under it fills the screen, one filmed close is a square, and nobody, or two people apart, is left whole", () => {
  const crop = 0.316, square = 0.5625, how = (...s: unknown[]) => fillOf(s, 0.5, crop, square);
  assert.equal(how(faces(8, [0.6, 0.35, 0.1, 0.25, 0.9])).square, false);
  assert.equal(how(faces(8, [0.6, 0.35, 0.3, CLOSE + 0.05, 0.9])).square, true, "a close-up");
  assert.equal(how(faces(8, [0.6, CHIN - 0.05, 0.1, 0.2, 0.9])).square, true, "low in the frame, where the words go");
  assert.equal(how(faces(8)), null);
  assert.equal(how(Array.from({ length: 12 }, (_, k) => ({ faces: k % 4 === 0 ? [[0.6, 0.35, 0.1, 0.25, 0.9]] : [] }))), null, "somebody glimpsed now and then");
  assert.equal(how(faces(8, [0.6, 0.35, 0.1, 0.25, 0.9]), faces(8)), null, "one stretch of it with nobody there: all of it is whole");
  assert.equal(how([...faces(4), ...faces(8, [0.6, 0.35, 0.1, 0.25, 0.9])]), null, "two seconds of a title before they are there");
  assert.equal(how(faces(8, [0.2, 0.35, 0.1, 0.25, 0.9], [0.8, 0.35, 0.1, 0.24, 0.9])), null, "two people");
  assert.equal(how(faces(8, [0.45, 0.35, 0.1, 0.25, 0.9], [0.55, 0.35, 0.1, 0.24, 0.9])).square, false, "two who are both in it");
  assert.equal(how(faces(8, [0.2, 0.35, 0.1, 0.3, 0.9], [0.8, 0.35, 0.04, 0.08, 0.9])).square, false, "somebody a long way behind them");
  const two = how(faces(4, [0.3, 0.35, 0.1, 0.25, 0.9]), faces(4, [0.8, 0.35, 0.1, 0.25, 0.9]));
  assert.deepEqual([two.xs[0][0], two.xs[1][0]], [0.3, 0.8], "each stretch between cuts starts where its own face is");
});
test("a clip is followed from each cut in it, and a cut on its very edge is its edge", () => {
  assert.deepEqual(atCuts(2, 8, [1, 2.05, 5, 7.95, 9]), [{ from: 2, till: 5 }, { from: 5, till: 8 }]);
  assert.deepEqual(atCuts(2, 8, []), [{ from: 2, till: 8 }]);
});
test("the one filter names every way it uses and no other, each on for its own shots", () => {
  const whole = { from: 0, till: 4, xs: null }, full = { from: 4, till: 8, xs: [0.5, 0.5], square: false }, square = { from: 8, till: 12, xs: [0.3, 0.3], square: true };
  const g = tallGraph(1080, 1920, [whole, full, square], 0.25), w = tallGraph(1080, 1920, [whole], 0.25);
  assert.match(g, /^split=4/); assert.match(w, /^split=2/);
  assert.match(g, /crop=1080:1920:x=.*?gte\(t,3\.999\)\*lt\(t,7\.999\)/s);
  assert.match(g, new RegExp(`crop=1080:1080:.*overlay=0:${Math.round((1920 * SQUARE_Y) / 2) * 2}:enable='gte\\(t,7\\.999\\)\\*lt\\(t,11\\.999\\)'`));
  assert.ok(!/crop=1080:1920|crop=1080:1080/.test(w));
  /* The words are under a square, above where an app covers the foot of the screen. */
  assert.ok(1 - WORDS_UP > SQUARE_Y + 1080 / 1920 + 0.06 && 1 - WORDS_UP < 0.8);
});
test("what a plan says of its shots is read or refused, never half taken", () => {
  const ok = { shots: [{ from: 0, till: 4, how: "fill", by: "A" }, { from: 4, till: 6, how: "whole" }] };
  assert.deepEqual(readTall(ok, 6), [{ from: 0, till: 4, fill: true, by: "A" }, { from: 4, till: 6, fill: false, by: "" }]);
  for (const bad of [null, {}, { shots: [] }, { shots: [{ from: 0, till: 0 }] }, { shots: [{ from: 0, till: 4 }, { from: 5, till: 6 }] }, { shots: [{ from: 9, till: 12 }] }, { shots: [{ from: "x", till: 4 }] }]) assert.equal(readTall(bad, 6), null, JSON.stringify(bad));
});

test("ACCEPTANCE: what was done to the shots is in it; what belongs to the wide film, or to the shot before it, is not", () => {
  const cut = (k: number, o = {}) => ({ svg: `<svg id="${k}"/>`, start_s: 0, end_s: 10, ...o });
  const plan = { cuts: [cut(0, { clipKey: "a" }), cut(1, { clipKey: "b", marks: [1] }), cut(2, { clipKey: "c" })], format: "mp4_1080", aspect: "16:9", durationS: 30, captions: [{ start_ms: 11_000, end_ms: 12_000, text: "x" }], captionStyle: "Film", loop: { hold: 1, turn: 1 }, markSvg: "m", markFont: "f",
    carries: [{ cut: 0, from: 1, at: 10, dur: 1, fade: "out" }, { cut: 1, from: 1, at: 20, dur: 1, fade: "out" }], beeps: { times: [12], end: 30 }, house: { chapters: [{ start: 10, svg: "A" }], whooshes: [15], bed: null } } as unknown as FilmRenderPlan;
  const p = shortPlan(plan, 1, 3);
  assert.deepEqual([p.durationS, p.cuts.length, p.captions, p.captionStyle, p.loop], [20, 2, undefined, undefined, undefined]);
  assert.deepEqual([p.markSvg, p.beeps!.times, p.house!.whooshes, p.house!.chapters], ["m", [2], [5], []]);
  assert.deepEqual(p.carries, [{ cut: 0, from: 1, at: 10, dur: 1, fade: "out" }], "the shot before it isn't heard running into it");
  const all = film(shot("them", "Two.", 10), shot("you", "Three.", 10)), t = tallPlan(all, {}, "k", "https://x/k", 20);
  assert.deepEqual([t.aspect, t.captionStyle, t.cuts, t.tall.shots.length], ["9:16", "Short", [{ key: "k", url: "https://x/k", start_s: 0, end_s: 20 }], 2]);
});

const yt = (v: string): string => `https://www.youtube.com/watch?v=${v}`;
const SCRIPT = `# The harbour\n\nThe harbour opened in the spring, and forty boats came in the first week of it.\n[clip: Boats | ${yt("boatsaaaaaa")} | 0:10-0:18 | A channel | free]\n\n"We never lost a boat, not one of them, in all the years that I was here."\n[clip: The captain | ${yt("captainaaaa")} | 1:00-1:07 | A channel | free | own sound]\n\nThe harbour's own log has eleven of them, each with its name and the day it went down.\n[clip: The log | ${yt("boatsaaaaaa")} | 0:30-0:38 | A channel | free]`;
async function world(script = SCRIPT) {
  const raw = new DatabaseSync(":memory:");
  realSchema(raw);
  raw.exec("PRAGMA foreign_keys = OFF");
  const db = fakeD1(raw) as unknown as D1Database;
  raw.prepare("INSERT INTO v2_users (id, email, created_at, is_owner) VALUES ('u1', 'a@example.com', 1, 1)").run();
  const id = await createFilmFromScript(db, "u1", { title: "One", script }), shots = async () => shotsNow(await filmNow(db, id, (await getFilmPlan(db, id))!));
  const files = new Map<string, number>(), sent: Array<Record<string, unknown>> = [], gone: string[] = [];
  let n = 0, breaks = "";
  const env = {
    DB: db, MEDIA_PUBLIC_BASE: "https://media.example",
    MEDIA: { put: async (k: string) => { files.set(k, 1); return {}; }, delete: async (k: string) => { gone.push(k); files.delete(k); }, get: async () => null, head: async () => ({ size: 5 }) },
    RENDER: { idFromName: (s: string) => s, get: () => ({ fetch: async (url: string, init?: RequestInit) => {
      if (/\/render$/.test(url)) { sent.push(JSON.parse(String(init!.body))); return Response.json({ id: `e${++n}` }); }
      if (/status/.test(url)) return Response.json(breaks ? { error: breaks, pct: 10, stage: "cutting", done: 0, total: 1, ready: false } : { pct: 100, stage: "done", done: 1, total: 1, ready: true });
      return new Response("video", { headers: { "x-duration-s": "20" } });
    } }) },
  } as unknown as Env;
  const ask = async (a: number, b: number) => {
    const all = await shots(), r = await createRender(db, { user_id: "u1", project_id: id, format: "mp4_1080", aspect: "9:16", kind: SHORT_KIND });
    raw.prepare("UPDATE renders SET span = ? WHERE id = ?").run(JSON.stringify(spanOf(all, a, b)), r.id);
    const j = await createJob(db, { user_id: "u1", type: "render", ref_id: r.id });
    return { renderId: r.id, jobId: j.id };
  };
  return { raw, db, id, env, shots, files, gone, sent, ask, breakIt: (s: string) => { breaks = s; }, run: (x: { renderId: string; jobId: string }) => runFilmShort(env, { userId: "u1", projectId: id, ...x }) };
}
test("ACCEPTANCE: one that is picked is made in two goes, kept as a short and never as the film, and what was on the way to it is let go", { timeout: 30_000 }, async () => {
  const w = await world(), shots = await w.shots(), [p] = suggestShorts(shots);
  assert.ok(p, "the film has an exchange in it");
  assert.equal(p.missing > 0, true, "its clips are only links, and that is said");
  await w.run(await w.ask(p.a, p.b));
  assert.equal(w.sent.length, 2, JSON.stringify(await madeShorts(w.db, w.id)));
  const [wide, tall] = w.sent as [FilmRenderPlan, ReturnType<typeof tallPlan>];
  assert.deepEqual([wide.aspect, wide.cuts.length, tall.aspect, tall.cuts.length], ["16:9", p.b - p.a, "9:16", 1]);
  assert.match(tall.cuts[0].url, /\.wide\.mp4$/);
  assert.equal(tall.tall.shots.length, p.b - p.a);
  const [m] = await madeShorts(w.db, w.id);
  assert.deepEqual([m.state, m.secs, m.key], ["ready", 20, `u/u1/shorts/${m.id}.mp4`]);
  assert.deepEqual([[...w.files.keys()], w.gone], [[m.key], [`u/u1/shorts/${m.id}.wide.mp4`]]);
  assert.equal(await latestFilmRender(w.db, w.id), null);
});
test("one that can't be made says why, and the wide one isn't left lying about", { timeout: 30_000 }, async () => {
  const w = await world(), x = await w.ask(0, 2);
  w.breakIt("boom /tmp/x failed");
  await w.run(x);
  const [m] = await madeShorts(w.db, w.id);
  assert.equal(m.state, "failed");
  assert.ok(m.error && !/tmp|boom/.test(m.error), m.error ?? "");
  assert.deepEqual([...w.files.keys()], []);
  w.breakIt("");
  const y = await w.ask(0, 2);
  w.raw.prepare("UPDATE renders SET span = ? WHERE id = ?").run(JSON.stringify({ from: "gone:0", till: "gone:1", line: "", title: "" }), y.renderId);
  await w.run(y);
  assert.equal((await madeShorts(w.db, w.id)).find((s) => s.id === y.renderId)!.error, SHORT_GONE);
  assert.equal(w.raw.prepare("SELECT state FROM jobs WHERE id = ?").get(y.jobId)!.state, "failed");
});
test("somebody else's film is not made into anything", async () => {
  const w = await world(), x = await w.ask(0, 2);
  await runFilmShort(w.env, { userId: "u2", projectId: w.id, ...x });
  w.raw.prepare("UPDATE renders SET user_id = 'u2' WHERE id = ?").run(x.renderId);
  await runFilmShort(w.env, { userId: "u2", projectId: w.id, ...x });
  assert.equal(w.sent.length, 0, "not even with a render of their own that names it");
});

test("ACCEPTANCE: the page has the words, the reason and one thing to press; one that is made is watched and taken from there; a film held is not", () => {
  const shots = film(shot("you", "The harbour opened in the spring.", 9), shot("them", "We never lost a <boat>.", 9)), picks = suggestShorts(shots), now = 1_000_000;
  const d: ShortsData = { projectId: "p1", picks, made: [], shots: shots.map((s, k) => ({ at: `s1:${k}`, n: k + 1, scene: "The harbour", text: s.sound.text })), problem: null, held: null, now };
  const h = renderShorts(d);
  assert.ok(h.includes("We never lost a &lt;boat&gt;.") && !h.includes("<boat>"));
  assert.ok(h.includes(picks[0].reason.replace(/</g, "&lt;").replace(/>/g, "&gt;").slice(0, 40)) && h.includes(SHORT_MAKE) && h.includes('value="s1:0"'));
  const made = { id: "r1", from: picks[0].from, till: picks[0].till, line: "The harbour opened", title: "The harbour", state: "ready" as const, key: "u/u1/shorts/r1.mp4", secs: 18, error: null, at: now, aliveAt: now, stage: null, pct: 100 };
  const m = renderShorts({ ...d, made: [made, { ...made, id: "r0" }] });
  assert.equal((m.match(/class="short-made"/g) ?? []).length, 1, "the newest of the same one");
  assert.ok(m.includes(`/media/u/u1/shorts/r1.mp4?download=1`) && m.includes(SHORT_GET) && m.includes(SHORT_AGAIN) && !m.includes('class="short-pick"') && !m.includes(SHORTS_NONE));
  const going = renderShorts({ ...d, made: [{ ...made, state: "running", key: null, pct: 30, stage: "cutting" }] }), dead = renderShorts({ ...d, made: [{ ...made, state: "running", key: null, aliveAt: now - 3_600_000 }] });
  assert.ok(/data-going="1"/.test(going) && going.includes("Cutting, 30%.") && !going.includes(SHORT_AGAIN));
  assert.ok(!/data-going="1"/.test(dead) && dead.includes(SHORT_AGAIN), "one that stopped can be asked for again");
  const held = renderShorts({ ...d, held: "Read every line first." });
  assert.ok(held.includes("Read every line first.") && !/<form/.test(held));
  assert.ok(renderShorts({ ...d, picks: [] }).includes(SHORTS_NONE));
});
test("a connected chat is given the words to choose between, and where to press", async () => {
  const w = await world(), said = async (id: string) => (await connectServer(w.db, "u1", "g", "https://x.test", null).call("suggest_shorts", { film_id: id })).content.map((c) => (c.type === "text" ? c.text : "")).join("");
  const t = await said(w.id);
  assert.match(t, /^1\. Strong\. \d+ seconds, from shot 1 to shot \d, in “The harbour”\./);
  assert.ok(t.includes("We never lost a boat, not one of them") && t.includes("The narrator: The harbour opened") && t.includes(`https://x.test/p/${w.id}/film/shorts`));
  assert.match(t, /of its clips aren't fetched yet/);
  const none = await world("# One\n\nThe harbour opened in the spring.\n\nForty boats came.");
  assert.match((await connectServer(none.db, "u1", "g", "https://x.test", null).call("suggest_shorts", { film_id: none.id })).content.map((c) => (c.type === "text" ? c.text : "")).join(""), /still pick a stretch/);
});
