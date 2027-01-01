/**
 * THE PLAYER — the film, start to finish, in the canvas's Now column.
 *
 * Acceptance in the person's terms: every scene's last need is "Play it once,
 * start to finish", and now it has a button; the film plays shot by shot,
 * each shown the canvas's way — a drawing drawn as it plays, a shot nobody has
 * made yet as a ghost and said so, something real framed with where it is —
 * with your take under your line, and the words of a line not yet recorded
 * arriving as they'd be said. Underneath: the player plays the film the page
 * beside it computes, draws with the server's own drawing code, and nothing
 * is taken from a find (invariant 9; how a cleared one plays is in
 * test/find-embed.test.ts).
 */
import { shotCues } from "../src/film-captions.ts";
import { facesOf } from "../src/film-face.ts";
import { roughShots } from "../src/film-scenes.ts";
import { meet } from "../src/material-use.ts";
import { graphicOf, type Piece } from "../src/material.ts";
import type { FilmNow } from "../src/film-store.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { filmFrom, sampleFilmPlan } from "../src/film-store.ts";
import { REEL_MOST_S, reelItems, reelNext, reelSeconds, kineticAt, playerShots, playTotal, rollSeconds, shotAt, type PlayShot } from "../src/film-player.ts";
import { applyShotRules, parseSectionRule, PlanShapeError } from "../src/film-plan.ts";
import { WIDE_DEFAULT } from "../src/film-wide.ts";
import type { SectionRule } from "../src/film-plan.ts";
import { sectionNeed } from "../src/film-needs.ts";
import type { FilmDrawing } from "../src/film-drawings.ts";
import type { Find } from "../src/film-crew.ts";
import type { FilmTake } from "../src/film-takes.ts";
import { drawingEngine } from "../src/sketch.ts";
import { renderFilm } from "../src/ui/pages/film.ts";
import { playerScript, renderNow } from "../src/ui/pages/film-player.ts";
import { FONT } from "../src/ui/tokens.ts";
import { RAMP_LOOK, rampMarks } from "../src/film-ramp.ts";
import { MONTAGE_LOOK, montageMarks } from "../src/film-montage.ts";

const plan = sampleFilmPlan();
const DRAWN: FilmDrawing = { id: "d1", ref: { section: "s4", i: 2 }, state: "done", drawing: { design: "timeline", words: { items: "1955: TV\n1958: NASA" } }, why: null, at: 10 };
const FIND: Find = { ref: { section: "s2", i: 0 }, ledgerId: "l1", at: 20, url: "https://www.youtube.com/watch?v=abc", title: "Our World", channel: "BBC", quote: "x", startS: 61.5 };
const TAKE = (id: string, at: number): FilmTake => ({ id, ref: { section: "s2", i: 2 }, r2Key: `u1/takes/${id}.webm`, durMs: 20000, at, verdict: null, reason: null, measuredMs: null });
const parts = { drawings: [DRAWN], finds: [FIND], takes: [TAKE("t1", 30), TAKE("t2", 40)] };
const film = filmFrom(plan, parts);
const shots = playerShots(film, parts);
const at = (section: string, i: number) => shots.find((s) => s.section === section && s.shot === i + 1)!;

test("every shot of the film, in order, at the film's own times", () => {
  const blocks = film.sections.flatMap((s) => s.blocks.map((b, i) => ({ s, b, i })));
  assert.equal(shots.length, blocks.length);
  for (const [k, x] of blocks.entries()) {
    assert.deepEqual([shots[k].section, shots[k].shot, shots[k].startS, shots[k].dur, shots[k].sceneN, shots[k].shots], [x.s.id, x.i + 1, x.b.startS, x.b.dur, x.s.n, x.s.blocks.length]);
  }
  assert.equal(shotAt(shots, 0), 0);
  assert.equal(shotAt(shots, shots[5].startS), 5, "a shot starts at its own start");
  assert.equal(shotAt(shots, shots[5].startS - 0.01), 4);
  assert.equal(shotAt(shots, film.totalS + 100), shots.length - 1);
});

test("each shot shown the canvas's way, and said what it is", () => {
  /* A drawing Sketch made is drawn; a title card always is, from its own words. */
  assert.deepEqual([at("s4", 2).look, at("s4", 2).drawing, at("s4", 2).label], ["drawing", DRAWN.drawing, "Sketch, just drafted"]);
  const card = at("s3", 0);
  assert.deepEqual([card.look, card.bare, card.drawing!.words.text, card.faint, card.label], ["drawing", true, lineOf("s3", 0).sound.text, false, "No picture yet"], "a card nobody has drawn, with a line over it, is the line");
  /* With nothing said over it, it is its own title, whole. */
  const title = shots.find((s) => s.drawing && !s.bare && s.drawing.design === "title" && s.label === "Title card")!;
  assert.deepEqual([title.faint, title.drawing!.words.title.length > 0], [false, true]);
  /* THE LINE IS THE PICTURE (decision 93): no shot is an empty box. A quiet one says in its label what it will show. */
  for (const s of shots) assert.ok(!["ghost", "framed", "you", "hold"].includes(s.look), `${s.section}:${s.shot} is ${s.look}`);
  const bare = shots.filter((s) => s.bare);
  assert.ok(bare.some((s) => s.sound.mode === "vo") && bare.some((s) => s.sound.mode === "breathe"));
  for (const s of bare) {
    const quiet = s.sound.mode === "breathe" || s.sound.mode === "silence";
    assert.equal(s.drawing!.words.text, quiet ? "" : s.sound.text.replace(/\s+/g, " ").trim());
    if (quiet && !s.find && s.label) assert.ok(s.label.startsWith("No picture yet: "), s.label);
    assert.deepEqual([s.captions, s.kinetic], [false, false], "its words are on the picture once");
  }
  /* Something real Scout found, whose footage isn't here, is drawn as what it says: his checked words, typed, with whose they are (the upgrade list's fourth swing). It still carries its source and its moment, and nothing is played from it. */
  assert.deepEqual([at("s2", 0).look, at("s2", 0).cited, at("s2", 0).find], ["drawing", true, { url: FIND.url, source: "Our World · BBC", atS: 61.5 }]);
  assert.deepEqual(at("s2", 0).drawing, { design: "quote", words: { text: FIND.quote, who: FIND.channel ?? FIND.title } });
  assert.equal(shots.filter((s) => s.find).length, 1);
  assert.equal(shots.find((s) => s.what.startsWith("You, on camera"))!.label, "You, on camera. Not filmed yet");
  function lineOf(sid: string, i: number) { return film.sections.find((s) => s.id === sid)!.blocks[i]; }
});

test("what is heard: your newest take under your line, and the truth about every other line", () => {
  const recorded = at("s2", 2);
  assert.deepEqual(recorded.sound, { mode: "vo", says: "Voiceover, recorded", text: recorded.sound.text, take: "/media/u1/takes/t2.webm" }, "the newest take, as the booth and the video use");
  /* The sample marks lines recorded with no take behind them: said so, rather than "recorded" over silence. */
  const marked = shots.filter((s) => s.sound.mode === "vo" && !s.sound.take && /marked recorded/.test(s.sound.says));
  assert.ok(marked.length > 0);
  assert.equal(marked[0].sound.says, "Voiceover, marked recorded — no take here to play");
  assert.ok(shots.some((s) => s.sound.says === "Voiceover, not recorded yet" && s.sound.take === null));
  assert.ok(shots.every((s) => s.sound.mode === "vo" || (s.sound.take === null && !/,/.test(s.sound.says))), "only your line has a take");
  assert.deepEqual([...new Set(shots.map((s) => s.sound.says.split(",")[0]))].sort(), ["Clip", "No voiceover", "Silence", "Title card", "Voiceover"]);
});

test("a finished scene's need has its button: Watch it, from the scene's start", () => {
  const done = filmFrom(plan, { rules: plan.sections[0].blocks.map((_, i) => ({ id: `k${i}`, on: true, kind: "picture", section: "s1", block: i, status: "approved", at: 10 + i }) as never) });
  const s1 = done.sections[0];
  assert.deepEqual(sectionNeed(s1), { kind: "done", count: 0, says: "Play it once, start to finish.", action: "Watch it" });
  const page = renderFilm({ projectId: "p1", title: "t", plan, rules: plan.sections[0].blocks.map((_, i) => ({ id: `k${i}`, on: true, kind: "picture", section: "s1", block: i, status: "approved", at: 10 + i }) as never) });
  assert.match(page, new RegExp(`<a data-play-from="${s1.startS}" href="/p/p1/film\\?play=${s1.startS}#now"[^>]*>Watch it</a>`));
});

test("the player on the page: the first shot still, and the film as data a script can't be broken out of", () => {
  const evil: PlayShot[] = [{ ...shots[0], what: "</script><script>alert(1)</script>" }, ...shots.slice(1)];
  const html = renderNow("p1", evil, film.totalS);
  const json = /<script type="application\/json" class="film-play" id="film-play">([\s\S]*?)<\/script>/.exec(html)![1];
  assert.doesNotMatch(json, /<\/script/i, "a shot's words can't end the data early");
  assert.equal(JSON.parse(json).shots[0].what, "</script><script>alert(1)</script>");
  assert.equal(JSON.parse(json).shots.find((s: PlayShot) => s.find).find.href, "https://www.youtube.com/watch?v=abc&t=61s", "the find's link carries its moment");
  assert.match(html, /<span class="now-clock" data-content[^>]*>0:00 \/ 20:00<\/span>/);
  assert.match(html, /Section 1 of 21, shot 1 of 1/);
  assert.equal(renderNow("p1", [], 0), "", "no video, no player");
});

/* ── the script, against a stand-in page ─────────────────────────────── */

function stage(search = "", list: PlayShot[] = shots, reels: unknown[] | null = null, sticky = true) {
  const mk = (cls = "") => {
    const fns: Record<string, Array<(e: unknown) => void>> = {};
    const el: Record<string, unknown> & { fire: (k: string, e?: unknown) => void } = {
      cls, hidden: false, textContent: "", innerHTML: "", title: "", style: {} as Record<string, string>, attrs: {} as Record<string, string>,
      children: [] as unknown[],
      setAttribute(k: string, v: string) { (this.attrs as Record<string, string>)[k] = v; },
      getAttribute(k: string) { return (this.attrs as Record<string, string>)[k] ?? null; },
      addEventListener(k: string, f: (e: unknown) => void) { (fns[k] ??= []).push(f); },
      querySelector: (): unknown => null,
      closest: () => null,
      scrollIntoView() { (this as Record<string, unknown>).scrolled = true; },
      contains: (_x: unknown) => false,
      dispatchEvent(e: { type: string }) { (fns[e.type] ?? []).forEach((f) => f(e)); },
      classList: ((on: Set<string>) => ({ on, add: (c: string) => void on.add(c), remove: (c: string) => void on.delete(c), toggle: (c: string, yes: boolean) => void (yes ? on.add(c) : on.delete(c)) }))(new Set<string>()),
      getBoundingClientRect() { const top = Number((this as Record<string, unknown>).top ?? 2000); return { top, bottom: top + 60 }; },
      fire(k: string, e: unknown = {}) { (fns[k] ?? []).forEach((f) => f(e)); },
    };
    return el;
  };
  const names = ["now-clip", "now-spare", "now-pic", "now-img", "now-globe", "now-deep", "now-draw", "now-you", "now-framed", "now-label", "now-big", "now-says", "now-words", "now-shown", "now-rest", "now-clock", "now-pos", "now-where", "now-state", "now-play", "now-prev", "now-next", "now-roll", "now-credit", "now-caps", "now-black", "now-edit", "now-kin", "now-ramp"];
  const els = Object.fromEntries(names.map((n) => [n, mk(n)]));
  for (const n of ["now-clip", "now-spare"]) Object.assign(els[n], { hidden: true, muted: true, paused: true, currentTime: 0, className: "", loads: 0, play(this: { paused: boolean }) { this.paused = false; return Promise.resolve(); }, pause(this: { paused: boolean }) { this.paused = true; }, load(this: { loads: number }) { this.loads++; } });
  (els["now-caps"] as Record<string, unknown>).firstElementChild = mk("caps-words");
  (els["now-kin"] as Record<string, unknown>).firstElementChild = mk("kin-words");
  const marks = mk("g");
  (els["now-draw"] as unknown as { querySelector: () => unknown }).querySelector = () => marks;
  (els["now-you"] as unknown as { children: unknown[] }).children = [mk(), mk()];
  const root = mk("root");
  (root.attrs as Record<string, string>)["data-project"] = "p1";
  (root as Record<string, unknown>).id = "now";
  root.querySelector = (q: unknown) => els[String(q).slice(1)] ?? null;
  const json = /<script type="application\/json" class="film-play" id="film-play">([\s\S]*?)<\/script>/.exec(renderNow("p1", list, film.totalS))![1];
  const data = { textContent: json };
  const doc = mk("doc");
  doc.getElementById = (id: string) => (id === "now" ? root : id === "film-play" ? data : null);
  /* The film's list beside the player: a row a shot, each in its section. */
  const rows = list.filter((x) => x.look !== "credits").map((x) => { const r = mk("film-shot"); (r.attrs as Record<string, string>)["data-shot"] = `${x.section}:${x.shot - 1}`; const sec = { open: false }; r.closest = (q: string) => (q === "details" ? sec : null) as never; return Object.assign(r, { sec }); });
  const panels = list.filter((x) => x.look !== "credits").map((x) => { const r = mk("tl-line"); (r.attrs as Record<string, string>)["data-now-for"] = `${x.section}:${x.shot - 1}`; return r; });
  const head = mk("tl-head"), strip = mk("tl-in");
  /* The strip is drawn to its own length (here half the film, so the two can't be told apart by accident). */
  (strip.attrs as Record<string, string>)["data-seek-total"] = String(film.totalS / 2);
  strip.querySelector = (q: unknown) => (q === ".tl-head" ? head : null);
  (strip as Record<string, unknown>).getBoundingClientRect = () => ({ left: 100, width: 1000, top: 0, bottom: 0 });
  doc.querySelector = ((q: unknown) => (q === ".tl-in[data-seek-total]" ? strip : null)) as never;
  (doc as Record<string, unknown>).querySelectorAll = (q: string) => (q === ".talk-reel" ? (reels ?? []) : q === ".film-shot" ? rows : q === "[data-now-for]" ? panels : []);
  const audios: Array<{ src: string; currentTime: number; playing: boolean; play: () => Promise<void>; pause: () => void; preload: string }> = [];
  class FakeAudio { src: string; currentTime = 0; playing = false; preload = ""; constructor(src: string) { this.src = src; audios.push(this); } play() { this.playing = true; return Promise.resolve(); } pause() { this.playing = false; } }
  let clock = 0;
  const frames: Array<(t: number) => void> = [];
  const body = /^<script type="module">\n([\s\S]*)<\/script>$/.exec(playerScript())![1];
  new Function("document", "location", "performance", "requestAnimationFrame", "Audio", "getComputedStyle", "URL", body)(
    doc, { href: `http://x/p/1/film${search}` }, { now: () => clock }, (f: (t: number) => void) => frames.push(f), FakeAudio, () => ({ position: sticky ? "sticky" : "static" }), URL,
  );
  const E = drawingEngine();
  return {
    els, marks, audios, E, mk, root, rows, doc, panels, head, strip,
    /** A press on the Timeline's strip at this many pixels across the page; on a link inside it when `onLink`. */
    clickStrip(x: number, onLink = false) { doc.fire("click", { clientX: x, target: { closest: (q: string) => (q === ".tl-in[data-seek-total]" ? strip : q === "a, button" && onLink ? {} : null) }, preventDefault() {} }); },
    click(target: unknown) { doc.fire("click", { target, preventDefault() {} }); },
    /** Move the clock on and run the frames that were waiting. */
    run(ms: number) { clock += ms; for (const f of frames.splice(0)) f(clock); },
    key(code: string, target: unknown = { closest: () => null }) { doc.fire("keydown", { code, target, preventDefault() {} }); },
    clickPlayFrom(t: number) { doc.fire("click", { target: { closest: (q: string) => (q === "[data-play-from]" ? { getAttribute: () => String(t) } : null) }, preventDefault() {} }); },
    text: (n: string) => String((els[n] as unknown as { textContent: string }).textContent),
    hidden: (n: string) => Boolean((els[n] as unknown as { hidden: boolean }).hidden),
    style: (n: string, k: string) => String((els[n] as unknown as { style: Record<string, string> }).style[k]),
    caps: () => String(((els["now-caps"] as Record<string, unknown>).firstElementChild as { textContent: string }).textContent),
    html: (n: string) => String((els[n] as unknown as { innerHTML: string }).innerHTML),
    kin: () => (els["now-kin"] as Record<string, unknown>).firstElementChild as { textContent: string; innerHTML: string; style: Record<string, string> },
  };
}

/** Two clip players on the stand-in page, as the real page has them, each able to play. */
function withClips(p: ReturnType<typeof stage>) {
  const video = (n: string) => p.els[n] as unknown as { hidden: boolean; muted: boolean; paused: boolean; currentTime: number; className: string; loads: number; getAttribute: (k: string) => string | null };
  return { clip: video("now-clip"), spare: video("now-spare") };
}

test("the clip after the one playing is opened before its cut, stands at its start, and changes places with it at the cut", () => {
  const one = { ...shots[0], startS: 0, dur: 6, look: "clip", clip: { src: "/media/one.mp4", durS: 30, fromS: 4, sound: true } } as unknown as PlayShot;
  const cuts = [["/media/two.mp4", 3], ["/media/three.mp4", 9]].map(([image, from]) => ({ image, credit: null, video: true as const, from }));
  const two = { ...shots[0], shot: 2, startS: 6, dur: 6, look: "clip", clip: { src: "/media/two.mp4", durS: 30, fromS: 3, sound: false }, montage: { cuts } } as unknown as PlayShot;
  const p = stage("", [one, two]), { clip, spare } = withClips(p);
  assert.equal(spare.getAttribute("src"), null, "a page that is only looked at opens nothing ahead");
  (p.els["now-big"] as unknown as { fire: (k: string) => void }).fire("click");
  assert.equal(spare.loads, 1, "opened on the press, so its sound is allowed later");
  p.run(16); p.run(1000);
  assert.deepEqual([clip.getAttribute("src"), clip.hidden, clip.muted], ["/media/one.mp4", false, false]);
  assert.deepEqual([spare.getAttribute("src"), spare.currentTime, spare.paused], ["/media/two.mp4", 3, true], "the next shot's first clip, open and waiting");
  assert.equal(spare.className, "", "and still the spare");
  /* Into the second shot: the one that was waiting is on, the other is put away, quiet. */
  p.run(5100);
  assert.deepEqual([spare.className, spare.hidden, spare.muted, spare.getAttribute("src")], ["now-clip", false, true, "/media/two.mp4"]);
  assert.deepEqual([clip.className, clip.hidden, clip.muted, clip.paused], ["now-spare", true, true, true]);
  assert.deepEqual([clip.getAttribute("src"), clip.currentTime], ["/media/three.mp4", 9], "and it opens the cut after that");
  p.run(3000);
  assert.deepEqual([clip.className, clip.hidden, clip.getAttribute("src")], ["now-clip", false, "/media/three.mp4"], "the second cut under the line");
  assert.deepEqual([spare.className, spare.hidden, spare.paused], ["now-spare", true, true]);
});

test("two moments of one file change places too, one that runs on doesn't, and somebody finishing stays on as the voice starts", () => {
  const his = (shot: number, startS: number, dur: number, fromS: number) => ({ ...shots[0], shot, startS, dur, look: "clip", clip: { src: "/media/him.mp4", durS: 90, fromS, sound: true } }) as unknown as PlayShot;
  const cuts = [["/media/two.mp4", 3], ["/media/three.mp4", 9]].map(([image, from]) => ({ image, credit: null, video: true as const, from }));
  const line = { ...shots[0], shot: 4, startS: 12, dur: 6, look: "picture", image: null, clip: null, montage: { cuts }, mix: { src: "/media/him.mp4", from: 48, dur: 1.2, hold: true } } as unknown as PlayShot;
  const p = stage("", [his(1, 0, 4, 10), his(2, 4, 4, 14), his(3, 8, 4, 44), line]), { clip, spare } = withClips(p);
  (p.els["now-big"] as unknown as { fire: (k: string) => void }).fire("click");
  p.run(16); p.run(3900);
  assert.equal(spare.getAttribute("src"), null, "the second shot is the same file running on: nothing is opened");
  p.run(300);
  assert.equal(clip.className, "", "and nothing changes places");
  p.run(2000);
  assert.deepEqual([spare.getAttribute("src"), spare.currentTime], ["/media/him.mp4", 44], "the third is another moment of it, opened there");
  p.run(2000);
  assert.deepEqual([spare.className, spare.hidden, spare.muted, clip.hidden], ["now-clip", false, false, true], "and at the cut that one is on, heard");
  p.run(3000);
  assert.equal(clip.getAttribute("src"), "/media/two.mp4");
  p.run(1100);
  assert.deepEqual([clip.className, clip.hidden, spare.hidden, spare.muted, spare.paused], ["now-clip", false, false, true, false], "the line starts, and he is still there, quiet and moving, over its picture");
  assert.equal((spare as unknown as { style: Record<string, string> }).style.opacity, "1");
  p.run(1000);
  assert.deepEqual([spare.hidden, spare.paused], [true, true], "then he is gone");
  assert.equal(clip.hidden, false);
});

test("a jump to a clip nobody opened still plays it", () => {
  const at = (n: number) => ({ ...shots[0], shot: n + 1, startS: n * 5, dur: 5, look: "clip", clip: { src: `/media/${n}.mp4`, durS: 30, fromS: 0, sound: false } }) as unknown as PlayShot;
  const p = stage("", [0, 1, 2, 3].map(at)), { clip } = withClips(p);
  (p.els["now-big"] as unknown as { fire: (k: string) => void }).fire("click");
  p.run(16); p.run(500);
  p.clickPlayFrom(16);
  assert.deepEqual([clip.getAttribute("src"), clip.hidden, clip.className], ["/media/3.mp4", false, ""]);
});

test("the script plays the film: the clock moves, each shot comes up, drawings drawn by the server's code", () => {
  const p = stage();
  assert.equal(p.text("now-clock"), "0:00 / 20:00");
  assert.equal(p.hidden("now-big"), false, "the big play button, at the start");
  (p.els["now-big"] as unknown as { fire: (k: string) => void }).fire("click");
  p.run(16);
  p.run(3000);
  assert.equal(p.text("now-state"), "playing");
  assert.equal(p.text("now-clock"), "0:03 / 20:00");
  assert.equal(p.text("now-label"), shots[0].label);
  assert.equal(p.text("now-says"), shots[0].sound.says);
  assert.equal(p.hidden("now-big"), true);

  /* On to the drawn shot: drawn at the moment the clock is in it, by the server's engine. */
  const k = shots.findIndex((s) => s.section === "s4" && s.shot === 3);
  const sh = shots[k];
  (p.els["now-play"] as unknown as { fire: (k: string) => void }).fire("click"); // pause
  for (let n = 0; n < k; n++) (p.els["now-next"] as unknown as { fire: (k: string) => void }).fire("click");
  assert.equal(p.text("now-label"), "Sketch, just drafted");
  assert.equal((p.marks as unknown as { innerHTML: string }).innerHTML, p.E.marks(sh.drawing!.design, sh.drawing!.words, Math.max(sh.dur, 6) - 0.01, sh.dur, FONT.ui), "paused at a shot's start, it shows the shot as it ends");
  assert.equal(p.text("now-clock"), `${Math.floor(sh.startS / 60)}:${String(Math.floor(sh.startS) % 60).padStart(2, "0")} / 20:00`);
  (p.els["now-play"] as unknown as { fire: (k: string) => void }).fire("click");
  p.run(16);
  p.run(1500);
  const lt = (sh.startS + 1.516) - sh.startS;
  assert.equal((p.marks as unknown as { innerHTML: string }).innerHTML, p.E.marks(sh.drawing!.design, sh.drawing!.words, lt, sh.dur, FONT.ui), "playing, it draws itself in");
  assert.equal(p.hidden("now-draw"), false);
  assert.equal(p.hidden("now-framed"), true);
});

test("the script plays your take under your line, from where the clock is, and stops it on pause", () => {
  const p = stage();
  const k = shots.findIndex((s) => s.sound.take);
  for (let n = 0; n < k; n++) (p.els["now-next"] as unknown as { fire: (k: string) => void }).fire("click");
  assert.equal(p.audios.length, 0, "nothing sounds until Play");
  (p.els["now-play"] as unknown as { fire: (k: string) => void }).fire("click");
  p.run(16);
  assert.equal(p.audios.length, 1);
  assert.equal(p.audios[0].src, "/media/u1/takes/t2.webm");
  assert.equal(p.audios[0].playing, true);
  assert.ok(Math.abs(p.audios[0].currentTime - 0.01) < 0.05, "from the shot's start");
  /* The words of a recorded line are all there; of an unrecorded one, they arrive. */
  assert.equal(p.text("now-shown"), shots[k].sound.text.split(/\s+/).slice(0, 1).join(" "));
  (p.els["now-play"] as unknown as { fire: (k: string) => void }).fire("click");
  assert.equal(p.audios[0].playing, false, "pause stops it");
  assert.equal(p.text("now-state"), "paused");

  /* Started partway into the shot, the take starts partway in too — where the clock is. */
  const mid = stage(`?play=${shots[k].startS + 5}`);
  (mid.els["now-play"] as unknown as { fire: (k: string) => void }).fire("click");
  mid.run(16);
  assert.ok(Math.abs(mid.audios[0].currentTime - 5.01) < 0.05, `from 5s in, not the take's start (${mid.audios[0].currentTime})`);
});

test("the controls: previous, next, Space, Watch it, a link that says where to start, and the end", () => {
  /* 20s is where the second shot starts. */
  const p = stage("?play=20");
  assert.equal(p.text("now-clock"), "0:20 / 20:00", "a link with ?play= starts there");
  assert.equal(p.text("now-label"), shots[shotAt(shots, 20.01)].label);
  (p.els["now-prev"] as unknown as { fire: (k: string) => void }).fire("click");
  assert.equal(p.text("now-clock"), `0:${String(Math.floor(shots[shotAt(shots, 20.01) - 1].startS)).padStart(2, "0")} / 20:00`, "at a shot's start, previous goes to the one before");
  /* Partway into a shot, previous goes back to its start, not to the shot before. */
  const k2 = shotAt(shots, 20.01);
  const mid = stage(`?play=${shots[k2].startS + 3}`);
  (mid.els["now-prev"] as unknown as { fire: (k: string) => void }).fire("click");
  assert.equal(mid.text("now-label"), shots[k2].label);
  assert.equal(mid.text("now-clock"), `0:${String(Math.floor(shots[k2].startS)).padStart(2, "0")} / 20:00`);

  /* Space plays and pauses — but a focused button keeps its own Space. */
  p.key("Space");
  p.run(16);
  assert.equal(p.text("now-state"), "playing");
  p.key("Space", { closest: (q: string) => (q.includes("button") ? {} : null) });
  assert.equal(p.text("now-state"), "playing");
  p.key("Space");
  assert.equal(p.text("now-state"), "paused");
  /* Watch it on a scene: from its start, playing. */
  const s5 = film.sections[4];
  p.clickPlayFrom(s5.startS);
  p.run(16);
  assert.equal(p.text("now-state"), "playing");
  assert.equal(p.text("now-where"), s5.title);
  /* To the end, and it stops there. */
  p.run((film.totalS - s5.startS + 5) * 1000);
  assert.equal(p.text("now-state"), "paused");
  assert.equal(p.text("now-clock"), "19:59 / 20:00");
});

test("the player's code survives the bundler that ships it", async () => {
  const { build } = await import("esbuild");
  const out = await build({ entryPoints: [join(import.meta.dirname, "..", "src", "ui", "pages", "film-player.ts")], bundle: true, write: false, format: "esm", platform: "neutral", target: "es2022", keepNames: true });
  const mod = await import("data:text/javascript;base64," + Buffer.from(out.outputFiles[0].text).toString("base64"));
  const script = /^<script type="module">\n([\s\S]*)<\/script>$/.exec(mod.playerScript())![1];
  const head = script.slice(0, script.indexOf("function mount"));
  assert.ok(head.length > 0 && script.includes("function mount"), "the head is everything before the players are mounted");
  assert.match(head, /__name\(/, "the bundle wraps inner functions, so this is testing something");
  const got = new Function(`"use strict";\n${head}\nreturn { E, shotAt, fmt };`)() as { E: ReturnType<typeof drawingEngine>; shotAt: typeof shotAt; fmt: (n: number) => string };
  assert.equal(got.shotAt(shots, 100), shotAt(shots, 100));
  assert.equal(got.fmt(125), "2:05");
  assert.equal(got.E.marks("quote", { text: "NASA as a medium", who: "" }, 1, 10, FONT.ui), drawingEngine().marks("quote", { text: "NASA as a medium", who: "" }, 1, 10, FONT.ui));
});

/* ── the film-wide rules, in the player ───────────────────────────────── */

/* Two of the sample's found shots kept, so they are in the film and credited. */
const KEEP = (section: string, block: number, at: number): SectionRule => ({ id: `k${section}${block}`, on: true, kind: "picture", section, block, status: "approved", at });
const FOUND: Find = { ref: { section: "s6", i: 0 }, ledgerId: "l2", at: 5, url: "https://www.youtube.com/watch?v=xyz", title: "Man in Space", channel: "Disney", quote: "q", startS: 12 };
const kept = { finds: [FOUND], rules: [KEEP("s6", 0, 50), KEEP("s7", 0, 51)] };
const keptFilm = filmFrom(plan, kept);
const wideShots = (w: Partial<typeof WIDE_DEFAULT>) => playerShots(keptFilm, kept, { ...WIDE_DEFAULT, ...w });

test("dissolve: the first shot of every section dissolves in and the rest cut; off, everything cuts", () => {
  const on = wideShots({});
  for (const sh of on) assert.equal(sh.tin, sh.shot === 1 ? "dissolve" : "cut", `${sh.section}:${sh.shot}`);
  assert.equal(on.filter((x) => x.tin === "dissolve").length, keptFilm.sections.length);
  assert.ok(wideShots({ dissolve: false }).every((x) => x.tin === "cut"));
});

test("credits: a found shot that is in the film carries its credit; one still to check doesn't", () => {
  const on = wideShots({});
  const of = (list: PlayShot[], section: string, i: number) => list.find((x) => x.section === section && x.shot === i + 1)!;
  assert.equal(of(on, "s6", 0).credit, "Credit: Disney", "the channel Scout found it on");
  assert.equal(of(on, "s7", 0).credit, "Credit: Frau im Mond", "no find behind it: what the plan says it shows, up to its dash or comma");
  assert.equal(of(on, "s11", 0).credit, null, "a find not yet kept is a preview, and isn't credited as part of the video");
  assert.equal(on.filter((x) => x.credit).length, 2);
  assert.equal(on.at(-1)!.look === "credits", false, "credited on screen, so nothing rolls at the end");
  assert.equal(playTotal(on), keptFilm.totalS);
});

test("credits switched off the picture roll together at the end, and none is lost", () => {
  const off = wideShots({ credits: false });
  assert.ok(off.slice(0, -1).every((x) => x.credit === null));
  const end = off.at(-1)!;
  assert.equal(end.look, "credits");
  assert.deepEqual(end.roll, ["Credit: Disney", "Credit: Frau im Mond"], "every credit, once, in the order the shots appear");
  assert.equal(end.startS, keptFilm.totalS, "after the last shot");
  assert.equal(end.dur, rollSeconds(2));
  assert.equal(playTotal(off), keptFilm.totalS + rollSeconds(2));
  assert.deepEqual([rollSeconds(1), rollSeconds(5), rollSeconds(50)], [4, 10, 20]);
  /* Nothing found is in the film: nothing to roll. */
  assert.ok(playerShots(film, parts, { ...WIDE_DEFAULT, credits: false }).every((x) => x.look !== "credits"));
  /* The page's clock runs to the end of the roll, not the end of the film. */
  const json = JSON.parse(/<script type="application\/json" class="film-play" id="film-play">([\s\S]*?)<\/script>/.exec(renderNow("p1", off, keptFilm.totalS))![1]);
  assert.equal(json.totalS, keptFilm.totalS + rollSeconds(2));
});

test("captions: on every line in your voice when the rule is on, and on nothing else", () => {
  assert.ok(wideShots({}).every((x) => !x.captions), "off by default");
  const on = wideShots({ captions: true });
  for (const sh of on) assert.equal(sh.captions, sh.sound.mode === "vo" && !sh.bare, `${sh.section}:${sh.shot}`);
  assert.ok(on.some((x) => x.captions));
});

test("the script obeys them: black clears over a section's first shot, the credit shows, the captions follow the words", () => {
  const list = wideShots({ captions: true });
  const p = stage("", list);
  /* Paused: nothing is dissolving. */
  assert.equal(p.style("now-black", "opacity"), "0");
  p.els["now-play"].fire("click");
  p.run(0);
  p.run(200);
  const dark = Number(p.style("now-black", "opacity"));
  assert.ok(dark > 0 && dark < 0.55, `0.2s into the video's first shot it is part-way clear: ${dark}`);
  p.run(1000);
  assert.equal(Number(p.style("now-black", "opacity")), 0, "clear after 0.8s");
  /* The second shot of a section cuts in: no black at its start. */
  const second = list.find((x) => x.shot === 2)!;
  p.clickPlayFrom(second.startS);
  p.run(100);
  assert.equal(Number(p.style("now-black", "opacity")), 0, "a cut is a cut");
  assert.equal(p.style("now-pic", "opacity"), second.faint ? "0.4" : "1", "and the picture doesn't fade in either");

  /* The credited shot shows its credit; the shot before it doesn't. */
  const credited = list.find((x) => x.credit)!;
  assert.equal(p.hidden("now-credit"), true);
  p.clickPlayFrom(credited.startS);
  p.run(50);
  assert.equal(p.hidden("now-credit"), false);
  assert.equal(p.text("now-credit"), credited.credit);

  /* Captions: the ones the file has, at the times it has them (src/film-captions.ts). */
  const spoken = list.find((x) => x.captions && x.sound.text.split(/\s+/).length > 12 && x.dur > 5)!;
  const caps = shotCues(spoken);
  assert.ok(caps.length > 1, "a line with more than one");
  p.clickPlayFrom(spoken.startS);
  p.run(100);
  assert.deepEqual([p.hidden("now-caps"), p.caps()], [false, caps[0].text]);
  p.run(Math.round((caps[1].a + 0.2) * 1000));
  assert.deepEqual([p.hidden("now-caps"), p.caps()], [false, caps[1].text]);
  /* And none on a shot with nothing spoken in your voice. */
  const quiet = list.find((x) => !x.captions)!;
  p.clickPlayFrom(quiet.startS);
  p.run(50);
  assert.equal(p.hidden("now-caps"), true);
});

test("the script with the rules off: no black anywhere, and the credits come up after the film", () => {
  const list = wideShots({ dissolve: false, credits: false });
  const p = stage("", list);
  p.els["now-play"].fire("click");
  p.run(0);
  p.run(200);
  assert.equal(Number(p.style("now-black", "opacity")), 0);
  assert.equal(p.hidden("now-roll"), true);
  p.clickPlayFrom(keptFilm.totalS + 1);
  p.run(50);
  assert.equal(p.hidden("now-roll"), false);
  assert.equal(p.html("now-roll"), "<div>Credit: Disney</div><div>Credit: Frau im Mond</div>");
  assert.equal(p.text("now-pos"), "After the video");
  assert.equal(p.hidden("now-draw") && p.hidden("now-framed") && p.hidden("now-you"), true);
  assert.equal(p.hidden("now-credit"), true);
});

test("Edit this shot opens the shot that is playing, and the credits are not a shot", () => {
  const html = renderNow("p1", shots, film.totalS);
  assert.match(html, /<a class="now-edit" href="\/p\/p1\/film\/shot\?at=s1%3A0"[^>]*>Edit this shot<\/a>/);
  const list = wideShots({ credits: false });
  const p = stage("", list);
  const href = () => String((p.els["now-edit"] as unknown as { href: string }).href);
  const third = list.find((x) => x.section === "s2" && x.shot === 3)!;
  p.clickPlayFrom(third.startS);
  p.run(50);
  assert.equal(href(), "/p/p1/film/shot?at=s2%3A2");
  assert.equal(p.hidden("now-edit"), false);
  p.clickPlayFrom(keptFilm.totalS + 1);
  p.run(50);
  assert.equal(p.hidden("now-edit"), true);
});

/* ── words that move ──────────────────────────────────────────────────── */

test("words that move: whatever is on screen is a whole sentence, at every moment, and every sentence is reached", () => {
  const line = "NASA thought of space as a road with places on it. He thought the electric age had turned space into something else: information, all around us, arriving.";
  const [one, two] = [line.slice(0, 50), line.slice(51)];
  const seen = new Set<string>();
  for (let t = 0; t <= 12; t += 0.05) seen.add(kineticAt(line, t, 12).chunk);
  assert.deepEqual([...seen], [one, two]);
  /* Said and still to come are the sentence, word for word; it starts with a word lit and ends with all of them. */
  for (let t = 0; t <= 12; t += 0.05) {
    const k = kineticAt(line, t, 12);
    assert.equal(k.said + k.rest, k.chunk);
    assert.ok(k.rest === "" || k.rest.startsWith(" "), "a word is never lit halfway");
  }
  assert.equal(kineticAt(line, 0, 12).said, "NASA");
  assert.equal(kineticAt(line, 11.99, 12).rest, "");
  /* A shot too short to say them still reaches the last one. */
  assert.equal(kineticAt(line, 0.79, 0.8).chunk, two);
  /* A word or two isn't a screen of its own, before or after; an initial and a title don't end a sentence. */
  assert.equal(kineticAt("No. Never. He said it twice.", 0, 5).chunk, "No. Never. He said it twice.".slice(0, 28));
  assert.equal(kineticAt("He said it twice. Never.", 4.9, 5).chunk, "He said it twice. Never.");
  assert.equal(kineticAt("They gave it to Dr. Pickering at the lab.", 0, 5).chunk, "They gave it to Dr. Pickering at the lab.");
  /* It arrives and settles; a longer sentence is set smaller; the picture is pushed in over the whole shot. */
  assert.deepEqual([kineticAt(line, 0, 12).op, kineticAt(line, 0, 12).scale, kineticAt(line, 0.7, 12).op, kineticAt(line, 0.7, 12).scale], [0, 1.03, 1, 1]);
  assert.ok(kineticAt(line, 11, 12).size < kineticAt(line, 1, 12).size);
  assert.deepEqual([kineticAt(line, 0, 9).push, kineticAt(line, 9, 9).push], [1.12, 1]);
  assert.deepEqual([kineticAt("", 1, 5).chunk, kineticAt("", 1, 5).said], ["", ""]);
});

test("a shot is told with words that move by a rule, only where the words are yours, and put back by one", () => {
  const rule = (at: number, section: string, block: number, device: "held" | "kinetic") => ({ id: `d${at}`, on: true, kind: "shot" as const, section, block, device, at });
  const told = applyShotRules(plan, [rule(1, "s3", 1, "kinetic")]);
  assert.equal(told.sections[2].blocks[1].device, "kinetic");
  assert.equal(plan.sections[2].blocks[1].device, undefined, "the stored plan never carries one");
  assert.equal(applyShotRules(plan, [rule(1, "s3", 1, "kinetic"), rule(2, "s3", 1, "held")]).sections[2].blocks[1].device, undefined, "held puts it back");
  const sync = plan.sections.flatMap((s) => s.blocks.map((b, i) => ({ s, b, i }))).find((x) => x.b.sound.mode === "sync")!;
  assert.equal(applyShotRules(plan, [rule(1, sync.s.id, sync.i, "kinetic")]).sections.find((s) => s.id === sync.s.id)!.blocks[sync.i].device, undefined, "someone else's words aren't moved");
  assert.equal(parseSectionRule({ kind: "shot", section: "s1", block: 2, device: "kinetic" }, "r", true, 3).device, "kinetic");
  assert.throws(() => parseSectionRule({ kind: "shot", section: "s1", block: 2, device: "match" }, "r", true, 3), PlanShapeError, "a way that isn't built is refused");

  /* In the player: the shot says so, and captions aren't put under words that are already on screen. */
  /* Its motion graphic is there for the words to move over: with no picture, the line is the picture already and nothing is laid on it. */
  const has = { ...parts, drawings: [DRAWN, { ...DRAWN, id: "d2", ref: { section: "s3", i: 1 } }] };
  assert.deepEqual(playerShots(filmFrom(told, parts), parts).filter((x) => x.section === "s3" && x.shot === 2).map((x) => [x.bare, x.kinetic]), [[true, false]]);
  const list = playerShots(filmFrom(told, has), has, { ...WIDE_DEFAULT, captions: true });
  const sh = list.find((x) => x.section === "s3" && x.shot === 2)!;
  assert.deepEqual([sh.kinetic, sh.captions], [true, false]);
  assert.ok(list.filter((x) => x !== sh).every((x) => !x.kinetic));
  assert.ok(list.some((x) => x.captions), "the other lines keep their captions");

  /* On the page: the sentence the clock is in, moving while it plays; gone on the next shot, with the picture back to its size. */
  const p = stage("", list);
  assert.equal(p.hidden("now-kin"), true);
  p.els["now-play"].fire("click");
  p.clickPlayFrom(sh.startS);
  p.run(100);
  assert.equal(p.hidden("now-kin"), false);
  const k = kineticAt(sh.sound.text, 0.11, sh.dur);
  assert.equal(p.kin().innerHTML.replace(/<[^>]+>/g, "").replace(/&quot;/g, '"'), k.chunk, "the whole sentence");
  assert.ok(p.kin().innerHTML.startsWith(`${k.said}<span`), "what has been said is lit");
  assert.match(p.kin().style.transform, /^scale\(1\.\d{3}\)$/);
  assert.match(p.style("now-pic", "transform"), /^scale\(1\.1\d\d\)$/, "the picture under them is pushed in");
  const next = list[list.indexOf(sh) + 1];
  p.clickPlayFrom(next.startS);
  p.run(50);
  assert.equal(p.hidden("now-kin"), true);
  assert.equal(p.style("now-pic", "transform"), "");
});

test("a speed ramp plays on the page: the clock where the film's clock has it, and gone on the next shot", () => {
  const told = applyShotRules(plan, [{ id: "d1", on: true, kind: "shot" as const, section: "s14", block: 0, device: "ramp" as const, ramp: { span: 682 }, at: 1 }]);
  const list = playerShots(filmFrom(told, parts), parts, WIDE_DEFAULT);
  const sh = list.find((x) => x.section === "s14" && x.shot === 1)!;
  assert.deepEqual([sh.ramp?.span, sh.look], [682, "framed"]);
  const p = stage("", list);
  assert.equal(p.style("now-ramp", "display"), "none");
  p.els["now-play"].fire("click");
  p.clickPlayFrom(sh.startS);
  p.run(100);
  assert.equal(p.style("now-ramp", "display"), "block");
  assert.equal(p.html("now-ramp"), rampMarks({ dur: sh.dur, ...sh.ramp!, ...RAMP_LOOK }, 0.11));
  assert.ok(p.html("now-ramp").includes(">×32<") && p.html("now-ramp").includes(">11 minutes 22 seconds<"));
  /* Further on it has stopped, on the line. */
  p.clickPlayFrom(sh.startS + sh.dur * 0.8);
  p.run(50);
  assert.ok(p.html("now-ramp").includes(">real time<") && p.html("now-ramp").includes(">11m 22s<"));
  const next = list[list.indexOf(sh) + 1];
  p.clickPlayFrom(next.startS);
  p.run(50);
  assert.equal(p.style("now-ramp", "display"), "none");
});

test("a montage plays on the page: the picture that is on, set again only when it changes, and gone on the next shot", () => {
  const told = applyShotRules(plan, [{ id: "d1", on: true, kind: "shot" as const, section: "s15", block: 0, device: "montage" as const, montage: { count: true as const }, at: 1 }]);
  const stills = ["a", "b", "c"].map((k, n) => ({ id: k, ref: { section: "s15", i: 0 }, key: `u/u1/${k}.jpg`, mime: "image/jpeg", durMs: null, at: n, fromMs: 0, sourceId: null, note: null, ownSound: false, stock: null }));
  const list = playerShots(filmFrom(told, parts), { ...parts, clips: stills }, WIDE_DEFAULT);
  const sh = list.find((x) => x.section === "s15" && x.shot === 1)!;
  assert.deepEqual(sh.montage!.cuts.map((c) => c.image), ["/media/u/u1/a.jpg", "/media/u/u1/b.jpg", "/media/u/u1/c.jpg"]);
  const p = stage("", list);
  p.els["now-play"].fire("click");
  p.clickPlayFrom(sh.startS);
  p.run(100);
  assert.equal(p.style("now-ramp", "display"), "block");
  assert.equal(p.hidden("now-img"), true, "the shot's own picture gives way to the montage's");
  assert.equal(p.html("now-ramp"), montageMarks({ dur: sh.dur, ...sh.montage!, ...MONTAGE_LOOK }, 0.11));
  assert.ok(p.html("now-ramp").includes('href="/media/u/u1/a.jpg"') && p.html("now-ramp").includes(">2</text>"));
  /* Within a cut the picture is left alone: what is there stays there. */
  (p.els["now-ramp"] as unknown as { innerHTML: string }).innerHTML = "LEFT ALONE";
  p.run(200);
  assert.equal(p.html("now-ramp"), "LEFT ALONE");
  /* On the next beat it is the next picture. */
  p.clickPlayFrom(sh.startS + sh.dur / 3 + 0.1);
  p.run(50);
  assert.ok(p.html("now-ramp").includes('href="/media/u/u1/b.jpg"') && p.html("now-ramp").includes(">1</text>"));
  const next = list[list.indexOf(sh) + 1];
  p.clickPlayFrom(next.startS);
  p.run(50);
  assert.equal(p.style("now-ramp", "display"), "none");
  /* Coming back to the very cut it left draws it again: another shot (a speed ramp) may have drawn in the same place meanwhile. */
  (p.els["now-ramp"] as unknown as { innerHTML: string }).innerHTML = "ANOTHER SHOT'S";
  p.clickPlayFrom(sh.startS + sh.dur / 3 + 0.1);
  p.run(50);
  assert.ok(p.html("now-ramp").includes('href="/media/u/u1/b.jpg"'));
});

/* ── two players in step (Scene by scene) ─────────────────────────────── */

test("two players sharing a pair play, pause and step together; one unpaired goes alone", () => {
  const mk = (cls = "") => {
    const fns: Record<string, Array<(e: unknown) => void>> = {};
    return {
      cls, hidden: false, textContent: "", innerHTML: "", title: "", style: {} as Record<string, string>, attrs: {} as Record<string, string>, children: [] as unknown[],
      setAttribute(k: string, v: string) { this.attrs[k] = v; },
      getAttribute(k: string) { return this.attrs[k] ?? null; },
      addEventListener(k: string, f: (e: unknown) => void) { (fns[k] ??= []).push(f); },
      querySelector: (_q: string): unknown => null,
      closest: () => null,
      scrollIntoView() {},
      dispatchEvent(e: { type: string }) { (fns[e.type] ?? []).forEach((f) => f(e)); },
      querySelectorAll: (_q: string): unknown[] => [],
      fire(k: string, e: unknown = {}) { (fns[k] ?? []).forEach((f) => f(e)); },
    };
  };
  const names = ["now-pic", "now-img", "now-globe", "now-deep", "now-draw", "now-you", "now-framed", "now-label", "now-big", "now-says", "now-words", "now-shown", "now-rest", "now-clock", "now-pos", "now-where", "now-state", "now-play", "now-prev", "now-next", "now-roll", "now-credit", "now-caps", "now-black", "now-edit", "now-kin", "now-ramp"];
  const sceneList = shots.filter((s) => s.section === "s3").map((s) => ({ ...s, startS: s.startS - shots.find((x) => x.section === "s3")!.startS }));
  const player = (pair: string | null) => {
    const els = Object.fromEntries(names.map((n) => [n, mk(n)]));
    (els["now-caps"] as Record<string, unknown>).firstElementChild = mk();
    (els["now-kin"] as Record<string, unknown>).firstElementChild = mk();
    const marks = mk("g");
    els["now-draw"].querySelector = () => marks;
    els["now-you"].children = [mk(), mk()];
    const root = mk("root");
    root.attrs["data-project"] = "p1";
    if (pair) root.attrs["data-pair"] = pair;
    const json = /<script type="application\/json" class="film-play"[^>]*>([\s\S]*?)<\/script>/.exec(renderNow("p1", sceneList, 70, { id: null, pair: pair ?? undefined, scenes: 21 }))![1];
    root.querySelector = (q: string) => (q === "script.film-play" ? { textContent: json } : els[String(q).slice(1)] ?? null);
    return { root, els, text: (n: string) => String(els[n].textContent) };
  };
  const a = player("scene"), b = player("scene"), alone = player(null);
  const doc = mk("doc") as ReturnType<typeof mk> & { querySelectorAll: (q: string) => unknown[]; getElementById: (id: string) => unknown };
  doc.querySelectorAll = (q: string) => (q === ".film-now" ? [a.root, b.root, alone.root] : []);
  doc.getElementById = () => null;
  let clock = 0;
  const frames: Array<(t: number) => void> = [];
  const body = /^<script type="module">\n([\s\S]*)<\/script>$/.exec(playerScript())![1];
  class FakeAudio { currentTime = 0; preload = ""; play() { return Promise.resolve(); } pause() {} }
  new Function("document", "location", "performance", "requestAnimationFrame", "Audio", "getComputedStyle", "URL", body)(
    doc, { href: "http://x/p/1/film/scenes" }, { now: () => clock }, (f: (t: number) => void) => frames.push(f), FakeAudio, () => ({ position: "static" }), URL,
  );
  const run = (ms: number) => { clock += ms; for (const f of frames.splice(0)) f(clock); };
  assert.equal(a.text("now-pos"), "Section 3 of 21, shot 1 of 3", "the video's scene count, though the player shows one scene");
  a.els["now-play"].fire("click");
  run(3000);
  assert.deepEqual([a.text("now-state"), b.text("now-state"), alone.text("now-state")], ["playing", "playing", "paused"]);
  assert.equal(a.text("now-clock"), b.text("now-clock"));
  assert.equal(a.text("now-clock"), "0:03 / 1:10");
  b.els["now-play"].fire("click");
  run(16);
  assert.deepEqual([a.text("now-state"), b.text("now-state")], ["paused", "paused"], "either one pauses both");
  b.els["now-next"].fire("click");
  assert.equal(a.text("now-clock"), b.text("now-clock"));
  assert.equal(a.text("now-clock"), `0:${String(Math.floor(sceneList[1].startS)).padStart(2, "0")} / 1:10`, "a step on one moves both");
  alone.els["now-next"].fire("click");
  alone.els["now-next"].fire("click");
  assert.notEqual(alone.text("now-clock"), a.text("now-clock"), "unpaired, it goes alone");
  /* Space drives the first player's pair; "Play the scene" (data-play-from) too. */
  doc.fire("keydown", { code: "Space", target: { closest: () => null }, preventDefault() {} });
  run(16);
  assert.deepEqual([a.text("now-state"), b.text("now-state"), alone.text("now-state")], ["playing", "playing", "paused"]);
  doc.fire("keydown", { code: "Space", target: { closest: () => null }, preventDefault() {} });
  doc.fire("click", { target: { closest: (q: string) => (q === "[data-play-from]" ? { getAttribute: () => "0" } : null) }, preventDefault() {} });
  run(1000);
  assert.deepEqual([a.text("now-state"), b.text("now-state"), a.text("now-clock"), b.text("now-clock")], ["playing", "playing", "0:01 / 1:10", "0:01 / 1:10"]);
});

/* ── the reel ────────────────────────────────────────────────────────── */

test("a reel is its shots as stretches of the film: in the film's order, eight seconds of each at most, once each, and only shots the film has", () => {
  const a = shots.find((s) => s.dur < 8)!, b = shots.filter((s) => s.dur > 8).at(-1)!, c = shots.find((s) => s.dur > 8 && s.startS < a.startS) ?? shots[0];
  assert.ok(c.startS < a.startS && a.startS < b.startS, "three shots in the video's order: a long one, a short one, a long one");
  const key = (s: PlayShot) => `${s.section}:${s.shot - 1}`;
  const items = reelItems(shots, [key(b), key(a), "s99:0", key(a), key(c), "nonsense"], REEL_MOST_S);
  assert.deepEqual(items, [c, a, b].map((s) => ({ from: s.startS, until: s.startS + Math.min(8, s.dur) })));
  assert.equal(REEL_MOST_S, 8);
  assert.ok(shots.some((s) => s.dur > 8) && shots.some((s) => s.dur < 8), "the sample has shots either side of eight seconds, so the cap is exercised");
  assert.equal(reelSeconds(items), Math.round([c, a, b].reduce((n, s) => n + Math.min(8, s.dur), 0)));
  assert.deepEqual(reelItems(shots, [], 8), []);
  assert.equal(reelSeconds([]), 0);
  assert.equal(reelSeconds([{ from: 0, until: 2.4 }, { from: 5, until: 7.3 }]), 5, "whole seconds, for a clock");
  /* Where it is: carry on, jump to the next, or the end. */
  const two = [{ from: 10, until: 18 }, { from: 40, until: 44 }];
  assert.deepEqual([reelNext(two, 0, 10.5), reelNext(two, 0, 17.99), reelNext(two, 0, 18), reelNext(two, 1, 43), reelNext(two, 1, 44)], [null, null, 1, null, "end"]);
});

function reelButton(p: ReturnType<typeof stage>, keys: string) {
  const say = p.mk("reel-say"), len = p.mk("reel-len"), end = p.mk("reel-end"), wrap = p.mk("wrap"), a = p.mk("talk-reel");
  say.textContent = "Watch what it did";
  end.hidden = true;
  (a.attrs as Record<string, string>)["data-reel"] = keys;
  a.querySelector = (q: unknown) => (q === ".reel-say" ? say : q === ".reel-len" ? len : null);
  wrap.querySelector = (q: unknown) => (q === ".reel-end" ? end : null);
  (a as Record<string, unknown>).parentNode = wrap;
  a.closest = ((q: string) => (q === ".talk-reel" ? a : null)) as never;
  return { a, say, len, end, wrap };
}

test("the script plays a reel: each shot in turn, the button counting, then it stops and says so", () => {
  const A = shots[3], B = shots[9];
  const keys = `${B.section}:${B.shot - 1},${A.section}:${A.shot - 1}`;
  const btns: unknown[] = [];
  const p = stage("", shots, btns);
  /* The button exists before the script runs, as it does on the page; so stage again with it in place. */
  const r = reelButton(p, keys);
  const q = stage("", shots, [r.a]);
  const secs = Math.round(Math.min(8, A.dur) + Math.min(8, B.dur));
  assert.equal(r.len.textContent, ` · 0:${String(secs).padStart(2, "0")}`, "its length, from the video as it stands");
  q.click(r.a);
  assert.equal(r.say.textContent, "Watching — 1 of 2");
  assert.equal(r.len.hidden, true);
  q.run(16);
  assert.equal(q.text("now-state"), "playing");
  assert.equal(q.text("now-label"), A.label, "the earlier shot first, whatever order they were named in");
  /* Through the first stretch: the playhead jumps to the second shot. */
  q.run(Math.min(8, A.dur) * 1000 + 50);
  assert.equal(r.say.textContent, "Watching — 2 of 2");
  q.run(16);
  assert.equal(q.text("now-label"), B.label);
  assert.equal(r.end.hidden, true);
  /* Through the second: it stops, the button is itself again, and the end is said. */
  q.run(Math.min(8, B.dur) * 1000 + 50);
  q.run(16);
  assert.equal(q.text("now-state"), "paused");
  assert.equal(r.say.textContent, "Watch what it did");
  assert.equal(r.len.hidden, false);
  assert.equal(r.end.hidden, false);
  /* Pressed again, it plays again, and the end line goes away while it does. */
  q.click(r.a);
  assert.equal(r.end.hidden, true);
  assert.equal(r.say.textContent, "Watching — 1 of 2");
  /* The person takes the player back: the reel is over, and nothing claims everything was shown. */
  (q.els["now-next"] as unknown as { fire: (k: string) => void }).fire("click");
  assert.equal(r.say.textContent, "Watch what it did");
  assert.equal(r.end.hidden, true);
  q.run(60000);
  q.run(16);
  assert.equal(q.text("now-state"), "playing", "and the video plays on past where the reel would have stopped it");
});

test("a reel none of whose shots are in the film is not offered; one asked for in the address starts by itself", () => {
  const p0 = stage("", shots, []);
  const gone = reelButton(p0, "s99:0,s98:3");
  stage("", shots, [gone.a]);
  assert.equal(gone.wrap.hidden, true);
  const A = shots[5];
  const key = `${A.section}:${A.shot - 1}`;
  const there = reelButton(p0, key);
  const q = stage(`?reel=${encodeURIComponent(key)}`, shots, [there.a]);
  assert.equal(there.say.textContent, "Watching — 1 of 1");
  q.run(16);
  assert.equal(q.text("now-label"), A.label);
  /* A reel in the address that no button on the page carries starts nothing. */
  const other = reelButton(p0, key);
  const q2 = stage("?reel=s1:0", shots, [other.a]);
  assert.equal(other.say.textContent, "Watch what it did");
  assert.equal(q2.text("now-state"), "paused");
});

test("a reel in the address opens the film unscoped: the line that carries its button is said to the whole film", () => {
  const src = readFileSync(join(import.meta.dirname, "..", "src", "index.ts"), "utf8");
  assert.match(src, /const reelAsked = Boolean\(c\.req\.query\("reel"\)\);\s+const asked = reelAsked \? null : \(c\.req\.query\("scene"\) \?\? null\);/);
});

/* ── the film's list beside the player (src/ui/pages/film.ts) ─────────── */

test("the Timeline is kept in step: the line beside the player is the one that is on, the playhead is where the clock is, and a press on the strip puts the film there", () => {
  const real = shots.filter((s) => s.look !== "credits"), at = (i: number) => `${real[i].section}:${real[i].shot - 1}`;
  const on = (p: ReturnType<typeof stage>) => p.panels.filter((r) => (r.classList as unknown as { on: Set<string> }).on.has("is-now")).map((r) => (r.attrs as Record<string, string>)["data-now-for"]);
  const lit = (p: ReturnType<typeof stage>) => p.rows.filter((r) => (r.classList as unknown as { on: Set<string> }).on.has("now")).map((r) => (r.attrs as Record<string, string>)["data-shot"]);
  const left = (p: ReturnType<typeof stage>) => String((p.head.style as Record<string, string>).left);
  const p = stage();
  /* What a page shows only for the shot that is on: one, and it moves with the film. */
  assert.deepEqual(on(p), [at(0)]);
  (p.els["now-next"] as unknown as { fire: (k: string) => void }).fire("click");
  assert.deepEqual(on(p), [at(1)]);
  /* The playhead: how far through the film the clock is, as a share of the strip. */
  const S = film.totalS / 2;
  assert.equal(left(p), ((real[1].startS / S) * 100).toFixed(3) + "%", "by the strip's own length");
  /* The strip is 1000 across and starts 100 in: a press three quarters along it is three quarters through what it is drawn to. */
  p.clickStrip(850);
  const T = S * 0.75, there = real.findIndex((x) => T >= x.startS && T < x.startS + x.dur);
  assert.equal(left(p), "75.000%");
  assert.deepEqual([lit(p), on(p)], [[at(there)], [at(there)]]);
  assert.ok(p.text("now-clock").startsWith(`${Math.floor(T / 60)}:${String(Math.floor(T) % 60).padStart(2, "0")} / `));
  /* Past either end is the end it is past; and a press on a link inside the strip is the link's. */
  p.clickStrip(-400);
  assert.deepEqual([left(p), lit(p)], ["0.000%", [at(0)]]);
  p.clickStrip(5000);
  assert.equal(left(p), "100.000%", "the playhead never leaves the strip");
  p.clickStrip(350);
  assert.equal(left(p), "25.000%");
  p.clickStrip(600, true);
  assert.equal(left(p), "25.000%", "left where it was");
  /* A page with no strip has no playhead to move, and plays as it did. */
  const body = playerScript();
  assert.match(body, /const strip = root\.id === "now" && document\.querySelector \? document\.querySelector\("\.tl-in\[data-seek-total\]"\) : null;/);
  assert.match(body, /if \(head\) head\.style\.left = /);
});

test("the list follows the film: the row of the shot that is on is lit, its section opened and the row brought into view", () => {
  const real = shots.filter((s) => s.look !== "credits"), at = (i: number) => `${real[i].section}:${real[i].shot - 1}`;
  const lit = (p: ReturnType<typeof stage>) => p.rows.filter((r) => (r.classList as unknown as { on: Set<string> }).on.has("now")).map((r) => (r.attrs as Record<string, string>)["data-shot"]);
  const next = (p: ReturnType<typeof stage>) => (p.els["now-next"] as unknown as { fire: (k: string) => void }).fire("click");
  const p = stage();
  assert.deepEqual(lit(p), [at(0)], "the shot the page opens on is lit");
  assert.deepEqual([p.rows[0].scrolled ?? false, p.rows[0].sec.open], [false, false], "and nothing is moved or opened for it");
  next(p);
  assert.deepEqual(lit(p), [at(1)], "one row, the one that is on");
  assert.deepEqual([p.rows[1].scrolled, p.rows[1].sec.open], [true, true]);
  next(p);
  assert.deepEqual([lit(p), p.rows[2].sec.open], [[at(2)], true]);
  (p.els["now-prev"] as unknown as { fire: (k: string) => void }).fire("click");
  assert.deepEqual(lit(p), [at(1)]);
  /* A row already in view is lit where it is. */
  const q = stage();
  (q.rows[1] as Record<string, unknown>).top = 300;
  next(q);
  assert.deepEqual([lit(q), q.rows[1].scrolled ?? false], [[at(1)], false]);
  /* Somebody scrolling the list by hand is reading it: the row is lit, and the list left where they have it. */
  const h = stage();
  h.doc.fire("wheel");
  next(h);
  assert.deepEqual([lit(h), h.rows[1].scrolled ?? false], [[at(1)], false]);
  /* On a phone the player is above the list: bringing a row up would take the picture off the screen. */
  const m = stage("", shots, null, false);
  next(m);
  assert.deepEqual([lit(m), m.rows[1].scrolled ?? false], [[at(1)], false]);
  /* Another player on the page (a scene's own) doesn't move the film's list. */
  (h.doc as unknown as { dispatchEvent: (e: unknown) => void }).dispatchEvent({ type: "film-shot-now", detail: { at: at(3), root: {} } });
  assert.deepEqual(lit(h), [at(1)]);
});

test("a row is a press that plays the film from its shot, and the Edit inside it still goes where it says", () => {
  const real = shots.filter((s) => s.look !== "credits"), p = stage();
  const lit = () => p.rows.filter((r) => (r.classList as unknown as { on: Set<string> }).on.has("now")).map((r) => (r.attrs as Record<string, string>)["data-shot"]);
  const edit = {};
  const row = { getAttribute: (k: string) => (k === "data-play-from" ? String(real[2].startS) : null), contains: (x: unknown) => x === edit };
  let stopped = 0;
  p.doc.fire("click", { target: { closest: (q: string) => (q === "[data-play-from]" ? row : null) }, preventDefault() { stopped++; } });
  p.run(16);
  assert.deepEqual([lit(), stopped, p.text("now-state")], [[`${real[2].section}:${real[2].shot - 1}`], 1, "playing"]);
  p.doc.fire("click", { target: { closest: (q: string) => (q === "[data-play-from]" ? { ...row, getAttribute: () => "0" } : q.startsWith("a, button") ? edit : null) }, preventDefault() { stopped++; } });
  assert.deepEqual([lit(), stopped], [[`${real[2].section}:${real[2].shot - 1}`], 1], "a press on Edit is not a press on the row");
});

test("a line standing in for a picture is nobody's picture: no face for the film, no drawing on day one, no piece of material used (decision 93)", () => {
  const bare = shots.filter((s) => s.bare && s.sound.text);
  assert.ok(bare.length > 5);
  assert.deepEqual(facesOf(bare, () => undefined), []);
  for (const s of roughShots(bare)) assert.deepEqual([s.look, s.drawing, s.bare], ["ghost", null, undefined]);
  /* A quote kept in the material that happens to be the line said isn't in the film as a picture. */
  const s = bare.find((x) => x.sound.mode === "vo")!;
  const piece = (text: string) => ({ id: "m1", kind: "quote", words: text, title: "", who: "", off_at: null }) as unknown as Piece;
  const now = { film, rules: [], finds: [], takes: [], drawings: [], clips: [], scenes: [], wide: WIDE_DEFAULT } as unknown as FilmNow;
  const g = graphicOf(piece(s.sound.text));
  assert.ok(g && "drawing" in g);
  assert.equal(meet(now, [piece(s.sound.text)], new Map()).used.size, 0);
});
