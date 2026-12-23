/**
 * THE STRIP OF A FILM IS ITS TIMELINE, NOT A ROW OF SWATCHES (decision 59;
 * src/landing-film.ts, src/ui/pages/landing.ts, src/ui/pages/film-scenes.ts).
 *
 * The owner, 22 Dec, of the blocks under the front page's film: "the blocks
 * representing each part of the film could be designed much better. It looks
 * pretty basic, and I'm not sure if I can sign off on that. Like, it looks
 * weird too, because it looks like a palette, like a color palette that's
 * just underneath the thumbnails… if that is also in the system, then we have
 * to change that too." It was: Scene by scene had the same row.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { landingEngine, LANDING_STILL_S } from "../src/landing-film.ts";
import { renderLanding } from "../src/ui/pages/landing.ts";
import { sceneView } from "../src/film-scenes.ts";
import { filmFrom, sampleFilmPlan } from "../src/film-store.ts";
import { renderScenes } from "../src/ui/pages/film-scenes.ts";
import { ACCENT, C } from "../src/ui/tokens.ts";
import { fmt } from "../src/rules.ts";

const L = landingEngine();
const html = renderLanding({ google: false, error: null, sentTo: null, devLink: null });

test("on the front page a made shot's frame is a small picture of the shot, and one not made is an empty frame", () => {
  const late = L.hero(25.9).strip;
  const of = (kind: string) => late[L.SHOTS.findIndex((s) => s[1] === kind)].bg;
  /* Each kind is its own picture: none is one flat colour, and no two are alike. */
  for (const kind of ["found", "archive", "you", "card", "sketch"]) assert.ok(of(kind).includes("gradient("), kind);
  assert.equal(new Set(["found", "archive", "you", "card", "sketch"].map(of)).size, 5);
  /* The same sky and land as the shot itself: the moon by day for yours, the Earth in the dark for what was found. */
  assert.ok(of("you").includes("#0A47D6") && of("you").includes("#35BD70") && of("found").includes("#01020A") && of("found").includes("#1A6CF0"));
  /* Two shots of a kind are the same picture, so the strip reads by what a shot is. */
  const yours = late.filter((_, i) => L.SHOTS[i][1] === "you").map((s) => s.bg);
  assert.ok(yours.length === 2 && yours[0] === yours[1]);
  const first = L.hero(0).strip;
  assert.equal(first[3].bg, "transparent");
  assert.ok(first[3].ring.includes("inset 0 0 0 1px rgba(236,236,241,0.2)"), "an empty frame has its edge");
  /* The shot being shown is the ringed one, made or not. */
  for (const t of [0, 3, 8, 14]) { const h = L.hero(t), cur = Math.floor(t / 2.6) % L.SHOTS.length; assert.deepEqual(h.strip.map((s) => s.ring.includes("0 0 0 1.5px #ECECF1")), L.SHOTS.map((_, i) => i === cur), `t=${t}`); }
  /* What the squares mean is said in the same pictures. */
  assert.deepEqual(L.LEGEND.map((l) => l.bg), ["transparent", of("found"), of("sketch"), of("you")]);
});

test("a line travels along the front page's strip with the player, and never leaves the shot being shown", () => {
  const total = L.SHOTS.reduce((a, s) => a + s[0], 0);
  let before = -1;
  for (let t = 0; t < 25.9; t += 0.13) {
    const at = parseFloat(L.hero(t).head), i = Math.floor(t / 2.6) % L.SHOTS.length;
    const from = (L.SHOTS.slice(0, i).reduce((a, s) => a + s[0], 0) / total) * 100, to = from + (L.SHOTS[i][0] / total) * 100;
    assert.ok(at >= from - 0.06 && at <= to + 0.06, `t=${t.toFixed(2)}: ${at} in ${from}..${to}`);
    assert.ok(at >= before, `t=${t.toFixed(2)} goes forward`);
    before = at;
  }
  /* And it moves through a shot while the shot is up: it doesn't jump from one to the next. */
  for (let i = 0; i < L.SHOTS.length; i++) assert.ok(parseFloat(L.hero(i * 2.6 + 2.5).head) > parseFloat(L.hero(i * 2.6 + 0.1).head) + 3, `shot ${i}`);
  assert.ok(L.hero(LANDING_STILL_S).head.endsWith("%"));
  /* On the page: the line is there in the still, and the script moves it; a frame's picture is written when it changes. */
  assert.ok(html.includes(`<div id="ln-hero-head" aria-hidden="true" style="position:absolute;top:-5px;bottom:-5px;left:${L.hero(LANDING_STILL_S).head};`));
  assert.ok(html.includes("if (head) head.style.left = h.head;") && html.includes("if (c && c.dataset.bg !== s.bg) { c.dataset.bg = s.bg; c.style.background = s.bg; }"));
  assert.equal((html.match(/data-strip /g) ?? []).length, L.SHOTS.length);
  assert.ok(!html.includes("display:flex;gap:3px;height:22px"), "and the row of flat blocks is gone");
});

test("Scene by scene: a rail of numbered frames as wide as their scenes are long, a line along the foot for how far each has come", () => {
  const film = filmFrom(sampleFilmPlan(), {});
  const NONE = new Set<string>();
  const v = sceneView(film, "s4", { touched: new Set(["s3"]), watched: NONE, busy: NONE, unbacked: NONE, facts: false })!;
  const page = renderScenes({ projectId: "p1", title: "T", v });
  const frames = [...page.matchAll(/<a class="scn-f" href="([^"]+)" title="([^"]+)"( aria-current="true")? style="([^"]+)"><span class="scn-n" data-content style="([^"]+)">(\d+)<\/span><span style="[^"]*bottom:0;height:3px;background:([^"]+)"><\/span><\/a>/g)];
  assert.equal(frames.length, film.sections.length);
  assert.deepEqual(frames.map((m) => Number(m[6])), film.sections.map((_, i) => i + 1));
  assert.deepEqual(frames.map((m) => m[4].match(/flex:(\d+) 1 0/)![1]), film.sections.map((s) => String(Math.max(1, Math.round(s.durS)))));
  /* rough, finished, on its way, and the open one. */
  assert.deepEqual(v.strip.slice(0, 4).map((x) => x.state), ["rough", "finished", "on its way", "rough"]);
  assert.deepEqual(frames.slice(0, 4).map((m) => m[7]), ["transparent", ACCENT.green, "#6F8CFF", "transparent"]);
  assert.ok(frames[1][4].includes("background:rgba(94,201,143,0.16)") && frames[2][4].includes("background:rgba(111,140,255,0.16)") && frames[0][4].includes("background:rgba(236,236,241,0.05)"));
  assert.deepEqual(frames.map((m) => !!m[3]), film.sections.map((s) => s.id === "s4"));
  assert.ok(frames[3][4].includes(`box-shadow:inset 0 0 0 1.5px ${C.ink}`) && frames[3][5].includes(`color:${C.ink}`) && frames[0][4].includes("box-shadow:none"));
  assert.ok(frames[3][1].endsWith("scene=s4") && frames[1][2].startsWith("2. ") && frames[1][2].endsWith(" — finished"));
  /* The film's whole length at the end of the rail, and what the lines mean said with the same marks. */
  assert.ok(page.includes(`<span data-content style="margin-left:auto;font-variant-numeric:tabular-nums">${fmt(film.sections.reduce((a, s) => a + s.durS, 0))}</span>`));
  for (const name of ["Rough", "On its way", "Finished"]) assert.match(page, new RegExp(`bottom:0;height:2px;background:[^"]+"></span></span>${name}</span>`));
  assert.ok(!page.includes("min-width:6px;height:30px"), "and the row of flat blocks is gone");
});
