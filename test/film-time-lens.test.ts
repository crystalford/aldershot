/**
 * THE TIMELINE LENS (src/ui/pages/film-timeline.ts, decision 70): the film
 * along a line of time. A strip of its pictures, each as wide as it is long,
 * the voice under it, the line that is on beside the player, and nothing a
 * person places by hand. What the player does to it (the playhead, the line
 * that is on, a press that seeks) is test/film-player.test.ts.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { createFilmFromScript, filmFrom, getFilmPlan } from "../src/film-store.ts";
import { ADD_CLIP, ADD_PICTURE, IN_CLIP, isLens, renderFilm, voiceStrip } from "../src/ui/pages/film.ts";
import { NEXT_LINE, NEXT_RECORDED, PX_PER_S, RECORD_AGAIN, RECORD_LINE, TIME_PICTURE, TIME_VOICE, framesFor, rulerOf, timeSide, timeTracks } from "../src/ui/pages/film-timeline.ts";
import { HUE } from "../src/ui/tokens.ts";
import { OPENING_SAMPLE } from "../src/sample-scene2.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

const pct = (style: string, k: string) => Number(new RegExp(`${k}:([\\d.]+)%`).exec(style)![1]);
const tilesIn = (html: string) => [...html.matchAll(/<div class="tl-tile( tl-gap)?" style="([^"]*)">([\s\S]*?)<\/div>(?=<div class="tl-tile|<\/div>\s*<div class="tl-lab">)/g)].map((m) => ({ gap: Boolean(m[1]), left: pct(m[2], "left"), width: pct(m[2], "width"), html: m[3], shots: [...m[3].matchAll(/<i class="film-shot" data-shot="([^"]+)" style="left:([\d.]+)%;width:([\d.]+)%"><\/i>/g)].map((x) => ({ at: x[1], left: Number(x[2]), width: Number(x[3]) })) }));
const voiceIn = (html: string) => [...html.matchAll(/<div class="tl-v( is-now)?" data-now-for="([^"]+)" data-kind="(\w+)" title="([^"]*)" style="left:([\d.]+)%;width:([\d.]+)%">(.*?)<\/div>/g)].map((m) => ({ now: Boolean(m[1]), at: m[2], kind: m[3], title: m[4], left: Number(m[5]), width: Number(m[6]), strip: m[7] }));
const panelsIn = (html: string) => html.split('<div class="tl-line').slice(1).map((p) => ({ now: p.startsWith(" is-now"), at: /data-now-for="([^"]+)"/.exec(p)![1], html: p }));
const near = (a: number, b: number, by = 0.01) => Math.abs(a - b) <= by;

const scenes = [{ id: "x", section: "s1", scene: OPENING_SAMPLE.scene, pictures: OPENING_SAMPLE.pictures, at: 1 }];
const told = () => { const plan = OPENING_SAMPLE.plan(); return { plan, film: filmFrom(plan, { rules: [], scenes } as never), html: renderFilm({ projectId: "p1", title: "t", plan, rules: [], scenes, lens: "timeline" } as never) }; };

async function plain() {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  const db = fakeD1(raw) as unknown as D1Database;
  const id = await createFilmFromScript(db, "u1", { title: "The Dust Bowl", script: "The grass held the soil.\n\nThen the wind <b>came</b>.\n\n# The road\n\nSo they packed the car and went west." });
  return { id, plan: (await getFilmPlan(db, id))! };
}

test("the strip: one stretch for each picture, as wide as it is long, the whole film with nothing over anything, and every shot marked once", () => {
  const { film, html, plan } = told();
  const tiles = tilesIn(html), blocks = film.sections[0].blocks, total = film.totalS;
  assert.ok(tiles.length >= 6 && tiles.length < blocks.length, `${tiles.length} pictures for ${blocks.length} shots`);
  /* End to end: each starts where the one before it stops, from the start to the end. */
  let x = 0;
  for (const t of tiles) { assert.ok(near(t.left, x), `${t.left} follows ${x}`); x += t.width; }
  assert.ok(near(x, 100, 0.05));
  /* Every shot once, in order; inside its picture's stretch its own share, by how long it is. */
  assert.deepEqual(tiles.flatMap((t) => t.shots.map((s) => s.at)), blocks.map((_, i) => `s1:${i}`));
  for (const t of tiles) {
    const durs = t.shots.map((s) => blocks[Number(s.at.split(":")[1])].dur), sum = durs.reduce((a, b) => a + b, 0);
    assert.ok(near(t.width, (sum / total) * 100), "as wide as it is long");
    let y = 0;
    for (const [k, s] of t.shots.entries()) { assert.ok(near(s.left, y) && near(s.width, (durs[k] / sum) * 100)); y += s.width; }
  }
  /* A told section's stretch is the scene at moments along it: frames the player draws, each inside the stretch and later than the one before. */
  let start = 0;
  for (const t of tiles) {
    const dur = (t.width / 100) * total, ats = [...t.html.matchAll(/<canvas data-scene-frame data-key="s1" data-at="([\d.]+)" width="320" height="180" hidden><\/canvas>/g)].map((m) => Number(m[1]));
    if (t.gap) assert.equal(ats.length, 0);
    else {
      assert.equal(ats.length, framesFor(dur, total));
      assert.ok(ats.every((a, k) => a > start && a < start + dur + 0.01 && (k === 0 || a > ats[k - 1])), `${ats} inside ${start}–${start + dur}`);
      assert.ok(t.html.includes('<span class="tl-under film-thumb" data-content>'), "with something under them until they are drawn");
    }
    start += dur;
  }
  /* The clip it waits for: a dashed stretch with the press that adds it, to its own shot. */
  const gaps = tiles.filter((t) => t.gap);
  assert.equal(gaps.length, 1);
  assert.deepEqual(gaps[0].shots.map((s) => s.at), ["s1:1"]);
  assert.match(gaps[0].html, new RegExp(`^<a data-add href="/p/p1/film/shot\\?at=s1%3A1" title="McLuhan’s clip plays here"[^>]*>${ADD_CLIP}</a>`));
  /* A clip that shares its picture with the shot before it: the stretch is the clip's, whichever shot comes first in it. */
  const views = (OPENING_SAMPLE.scene as { views: Array<Record<string, unknown>> }).views;
  const shared = tilesIn(renderFilm({ projectId: "p1", title: "t", plan, rules: [], scenes: [{ id: "x", section: "s1", scene: { ...OPENING_SAMPLE.scene, views: [{ ...views[1], from: "start", fade: 0 }, ...views.slice(2)] }, pictures: OPENING_SAMPLE.pictures, at: 1 }], lens: "timeline" } as never))[0];
  assert.deepEqual([shared.gap, shared.shots.map((s) => s.at)], [true, ["s1:0", "s1:1"]]);
  assert.match(shared.html, new RegExp(`^<a data-add href="/p/p1/film/shot\\?at=s1%3A1" title="McLuhan’s clip plays here"[^>]*>${ADD_CLIP}</a>`));
});

test("the voice: a block where somebody speaks, by what it is, and a gap where nobody does", () => {
  const { film, html } = told();
  const blocks = film.sections[0].blocks, total = film.totalS, voice = voiceIn(html);
  const heard = blocks.map((b, i) => ({ b, at: `s1:${i}` })).filter((x) => x.b.sound.mode === "vo" || x.b.sound.mode === "sync");
  assert.deepEqual(voice.map((v) => v.at), heard.map((x) => x.at), "nothing for a stretch nobody speaks in");
  for (const [k, v] of voice.entries()) {
    const b = heard[k].b;
    assert.ok(near(v.left, (b.startS / total) * 100) && near(v.width, (b.dur / total) * 100), v.at);
    assert.equal(v.kind, b.sound.mode === "sync" ? "clip" : "line");
    assert.equal(v.strip, voiceStrip(b.sound.text.trim(), false), "nothing drawn in it: no line is recorded, and the clip isn't in");
    assert.equal(v.title, b.sound.text.trim().replace(/"/g, "&quot;"));
  }
  assert.equal(voice.filter((v) => v.now).length, 0, "the film opens on a quiet shot");
  /* Recorded, it is bars; a clip that is in is too; somebody else's recording is not yours to record. */
  const tracks = (edit: (f: ReturnType<typeof filmFrom>) => void) => { const f = structuredClone(film); edit(f); return voiceIn(timeTracks("p1", f, { shots: new Map(), music: false, findable: new Set() }, "s1:3")); };
  const done = tracks((f) => { f.sections[0].blocks[3].sound.status = "rec"; });
  const line = done.find((v) => v.at === "s1:3")!;
  assert.deepEqual([line.kind, line.now, line.strip], ["recorded", true, voiceStrip(blocks[3].sound.text.trim(), true)]);
  const clipIn = tracks((f) => { f.sections[0].blocks[1].picture = { ...f.sections[0].blocks[1].picture, status: "approved" } as never; }).find((v) => v.at === "s1:1")!;
  assert.deepEqual([clipIn.kind, clipIn.strip], ["clip", voiceStrip(blocks[1].sound.text.trim(), true)]);
  assert.equal(tracks((f) => { (f.sections[0].blocks[3].sound as { voiced?: boolean }).voiced = true; }).find((v) => v.at === "s1:3")!.kind, "recording");
  /* A clip nobody wrote the words of is still somebody speaking. */
  const bare = tracks((f) => { f.sections[0].blocks[1].sound.text = ""; }).find((v) => v.at === "s1:1")!;
  assert.deepEqual([bare.kind, bare.title], ["clip", "The clip’s own sound"]);
});

test("beside the player: the shot that is on as its line, with the press that records it and the line after it", () => {
  const { film } = told();
  const blocks = film.sections[0].blocks;
  const panels = panelsIn(timeSide("p1", film, false, "s1:3"));
  assert.deepEqual(panels.map((p) => p.at), blocks.map((_, i) => `s1:${i}`), "one a shot");
  assert.deepEqual(panels.filter((p) => p.now).map((p) => p.at), ["s1:3"], "and the one that is on is the one shown");
  const lines = blocks.map((b, i) => ({ b, i })).filter((x) => x.b.sound.mode === "vo");
  /* A line of yours: which it is, when, the words large, an empty strip and Record this line, to its own line. */
  const first = panels[3].html;
  assert.ok(first.includes(`>Line 1 of ${lines.length}, at 0:42</div>`) && first.includes(`<div class="tl-big" data-content>${blocks[3].sound.text}</div>`));
  assert.match(first, new RegExp(`<a data-record href="/p/p1/film/booth\\?line=s1%3A3"[^>]*>.*${RECORD_LINE}</a>`));
  assert.ok(first.includes(voiceStrip(blocks[3].sound.text, false)) && !first.includes(RECORD_AGAIN));
  /* The line after it, said to be the next one. */
  assert.ok(first.includes(`${NEXT_LINE}<div data-content`) && first.includes(`>${blocks[4].sound.text}</div>`) && !first.includes(NEXT_RECORDED));
  assert.ok(!panels[lines.at(-1)!.i].html.includes(NEXT_LINE), "the last line has none after it");
  /* Recorded: its bars, and a quiet press to record it again; and the panel before it says the next is recorded. */
  const some = structuredClone(film);
  some.sections[0].blocks[4].sound.status = "rec";
  const after = panelsIn(timeSide("p1", some, false, "s1:0"));
  assert.ok(after[4].html.includes(voiceStrip(blocks[4].sound.text, true)) && after[4].html.includes("color:#4F99F9") && !after[4].html.includes(RECORD_LINE));
  assert.match(after[4].html, new RegExp(`<a data-record href="/p/p1/film/booth\\?line=s1%3A4"[^>]*>${RECORD_AGAIN}</a>`));
  assert.ok(after[3].html.includes(`${NEXT_RECORDED}<div data-content`));
  assert.ok(after[4].html.includes(">Line 2 of "), "a recorded line is still the line it is");
  /* Somebody else's recording used as the voice is not a line of yours: it isn't counted among them and has nothing to record. */
  const lent = structuredClone(film);
  (lent.sections[0].blocks[3].sound as { voiced?: boolean }).voiced = true;
  const others = panelsIn(timeSide("p1", lent, false, "s1:0"));
  assert.ok(others[3].html.includes(">A recording, at 0:42</div>") && !others[3].html.includes("data-record") && !others[3].html.includes(">Line "));
  assert.ok(others[4].html.includes(`>Line 1 of ${lines.length - 1}, at `));
  /* A clip's words, said to be the clip's, with nothing to record; a quiet stretch, as how long it lasts. */
  const clip = panels[1].html;
  assert.ok(clip.includes(`>${IN_CLIP}, at 0:11</div>`) && clip.includes(`“${blocks[1].sound.text}”`) && !clip.includes("data-record"));
  assert.ok(panels[0].html.includes(">At 0:00</div>") && panels[0].html.includes(">No talking for 11 seconds</div>") && !panels[0].html.includes("data-record"));
  assert.ok(panelsIn(timeSide("p1", film, true, "s1:0"))[0].html.includes(">Music, no talking, for 11 seconds</div>"));
});

test("the page: the film's name and the ways of seeing it, then the player with the line beside it, then the strip the width of the page", async () => {
  const { html, film } = told();
  assert.ok(isLens("timeline"));
  assert.ok(html.startsWith('<div class="film-room film-time film-big">'));
  const order = ['id="talk"', 'id="now"', '<div class="tl-side">', '<section id="stands"', '<div class="film-main">', '<div class="film-tracks">'].map((x) => html.indexOf(x));
  assert.ok(order.every((n, k) => n > 0 && (k === 0 || n > order[k - 1])), String(order));
  /* The line beside the player and where the film stands are inside the player's own box, so they stay with it. */
  assert.ok(html.indexOf("</aside>", order[1]) > order[3]);
  assert.match(html, /aria-current="page"[^>]*><span aria-hidden="true"[^>]*>(<i [^>]*><\/i>)+<\/span>Timeline<\/a>/);
  assert.ok(!html.includes("<details data-scene") && !html.includes('class="sb-card"'), "no storyboard under it");
  /* The strip knows how long the film is, for the playhead and a press on it; and never gives a second less room than it needs. */
  const lane = /<div class="tl-in" data-seek-total="([\d.]+)" style="min-width:(\d+)px">/.exec(html)!;
  assert.deepEqual([Number(lane[1]), Number(lane[2])], [film.totalS, Math.round(film.totalS * PX_PER_S)]);
  assert.ok(html.includes(`<div class="tl-lab">${TIME_PICTURE}</div>`) && html.includes(`<div class="tl-lab">${TIME_VOICE}</div>`) && html.includes('<span class="tl-head" aria-hidden="true"></span>'));
  /* The ruler: a tick every ten seconds and a time every thirty, for a film this long. */
  const ruler = /<div class="tl-ruler">(.*?)<\/div>/.exec(html)![1];
  assert.equal((ruler.match(/<i style/g) ?? []).length, Math.floor(film.totalS / 10) + 1);
  assert.deepEqual([...ruler.matchAll(/<span data-content style="left:[\d.]+%">([^<]+)<\/span>/g)].map((m) => m[1]), ["0:00", "0:30", "1:00", "1:30", "2:00"]);
  assert.deepEqual([rulerOf(142), rulerOf(300), rulerOf(301), rulerOf(1800), rulerOf(5400)], [{ tick: 10, say: 30 }, { tick: 10, say: 30 }, { tick: 30, say: 120 }, { tick: 30, say: 120 }, { tick: 60, say: 300 }]);
  /* A film whose shots each have a picture of their own: a stretch a shot, the film's own frame of it where it has one, and a missing one dashed, with its press quiet enough to hide where the stretch is narrow. */
  const f = await plain();
  const kept = [{ id: "k", on: true, kind: "picture", section: f.plan.sections[0].id, block: 1, status: "approved", at: 9 } as never];
  const page = renderFilm({ projectId: f.id, title: "t", plan: f.plan, rules: kept, lens: "timeline" } as never);
  const tiles = tilesIn(page);
  assert.deepEqual(tiles.map((t) => [t.gap, t.shots.length]), [[true, 1], [false, 1], [true, 1]]);
  assert.ok(tiles[1].html.startsWith('<span class="tl-under film-thumb" data-content><svg') && !tiles[1].html.includes("<canvas"));
  assert.match(tiles[0].html, new RegExp(`^<a data-add href="/p/${f.id}/film/shot\\?at=${f.plan.sections[0].id}%3A0" title="[^"]+"[^>]*>${ADD_PICTURE}</a>`));
  assert.ok(!page.includes("came</b>") && voiceIn(page)[1].title.includes("&lt;b&gt;came&lt;/b&gt;"), "a line is text, in a title too");
  /* One that came back and nobody has looked at is a picture, not a gap. */
  const back = structuredClone(f.plan);
  back.sections[0].blocks[0].picture = { kind: "found", what: "A plow", status: "found" } as never;
  assert.deepEqual(tilesIn(renderFilm({ projectId: f.id, title: "t", plan: back, rules: [], lens: "timeline" } as never)).map((t) => t.gap), [false, true, true]);
  /* The film opens on its first shot: its block of the voice is marked, and its line is the one beside the player. */
  const first = `${f.plan.sections[0].id}:0`;
  assert.deepEqual(voiceIn(page).filter((v) => v.now).map((v) => v.at), [first]);
  assert.deepEqual(panelsIn(page.split('<div class="tl-side">')[1].split('<section id="stands"')[0]).filter((x) => x.now).map((x) => x.at), [first]);
});

test("how many frames a stretch of the strip gets: enough to fill it at a frame's own shape, never none and never a wall of them", () => {
  assert.equal(framesFor(0.5, 142), 2, "one to fill it and one over");
  assert.equal(framesFor(22, 142), Math.ceil((22 * (1100 / 142)) / 139) + 1);
  assert.ok(framesFor(29, 142) > framesFor(10, 142));
  /* A long film's seconds are never narrower than the least a second gets, so its frames are counted at that. */
  assert.equal(framesFor(60, 3600), Math.ceil((60 * PX_PER_S) / 139) + 1);
  assert.equal(framesFor(100000, 100000), 14);
});

test("each stretch of sound is coloured by what it is: your voice, somebody else's, or a line still to record; which one is on is white", () => {
  const css = readFileSync("src/ui/shell.ts", "utf8"), of = (kind: string): string => css.match(new RegExp(`\\n[^\\n]*\\.tl-v\\[data-kind=${kind}\\][^{\\n]*\\{([^}]*)\\}`))?.[1] ?? "";
  const colour = (kind: string): string => of(kind).match(/(?:^|;)color:([^;]+)/)?.[1] ?? "";
  assert.deepEqual([colour("recorded"), colour("clip"), colour("recording")], [HUE.voice, HUE.sound, HUE.sound]);
  const n = (h: string): string => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)).join(",");
  assert.ok(colour("line").startsWith(`rgba(${n(HUE.red)},`));
  for (const s of [".tl-v.is-now{outline:2px solid ", ".tl-pull button::before{"]) assert.match(css.slice(css.indexOf(s), css.indexOf("}", css.indexOf(s))), /#ECECF1/, s);
});
