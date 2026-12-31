/**
 * THE FILM IS A STORYBOARD (src/ui/pages/film.ts, decision 70): one card for
 * each picture with what is heard over it beside it, every line a press that
 * plays the film from there, and the line that is on lit by the player
 * (src/ui/pages/film-player.ts).
 *
 * The owner, of the lists before it: "you don't even see little thumbnails
 * per block"; then, of five lists with thumbnails, "it seems very coded…
 * there should be a certain language to describe what's going on… things
 * that show instead of tell".
 */
import { SEND_SCOUT } from "../src/claim-scout.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { createFilmFromScript, editShot, filmNow, getFilmPlan } from "../src/film-store.ts";
import { shotsNow, type PlayShot } from "../src/film-player.ts";
import { shotFrame } from "../src/film-render.ts";
import { ADD_CLIP, ADD_PICTURE, A_RECORDING, CHANGE_PICTURE, CLIP_SOUND, FIND_IT, IN_CLIP, IN_SCENE, NEEDS_CLIP, NEEDS_LOOK, RECORD, cardsOf, quietSays, renderFilm, sceneFrameAt, shotThumb, viewAt, voiceStrip } from "../src/ui/pages/film.ts";
import { playerScript } from "../src/ui/pages/film-player.ts";
import { OPENING_SAMPLE } from "../src/sample-scene2.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

async function film() {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  const db = fakeD1(raw) as unknown as D1Database;
  const id = await createFilmFromScript(db, "u1", { title: "The Dust Bowl", script: "The grass held the soil.\n\nThen the wind came.\n\n# The road\n\nSo they packed the car <b>and</b> went west." });
  const plan = (await getFilmPlan(db, id))!;
  await editShot(db, id, plan, { section: plan.sections[0].id, i: 1 }, { kind: "wanted", what: "A wall of dust over a town" });
  const now = await filmNow(db, id, (await getFilmPlan(db, id))!);
  return { id, now, plan: (await getFilmPlan(db, id))!, shots: shotsNow(now) };
}
type F = Awaited<ReturnType<typeof film>>;

/** The page's cards, each with its time, its picture and its lines. */
const cardsIn = (html: string) =>
  html.split(/<div class="sb-card"[^>]*>/).slice(1).map((c) => {
    const card = c.split("</details>")[0];
    const [head, ...lines] = card.split(/<div class="film-shot sb-line"/);
    return {
      at: /<div class="sb-at" data-content>([^<]+)<\/div>/.exec(head)![1],
      pic: head,
      lines: lines.map((l) => ({ at: /data-shot="([^"]+)"/.exec(l)![1], from: Number(/data-play-from="([^"]+)"/.exec(l)![1]), kind: /data-kind="([^"]+)"/.exec(l)![1], html: l })),
    };
  });
const page = (f: F, edit: (plan: F["plan"]) => void = () => {}, more: object = {}) => { const plan = structuredClone(f.plan); edit(plan); return renderFilm({ projectId: f.id, title: "t", plan, rules: f.now.rules, ...more } as never); };
const first = (f: F, mode: string, text: string, extra: object = {}, more: object = {}) =>
  cardsIn(page(f, (plan) => { plan.sections[0].blocks[0].sound = { ...plan.sections[0].blocks[0].sound, mode: mode as never, text, ...extra } as never; }, more))[0];
const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s) % 60).padStart(2, "0")}`;

test("every shot is a line on the board, in the film's order, under its own picture, and says where it is and when it starts", async () => {
  const f = await film();
  const html = renderFilm({ projectId: f.id, title: "The Dust Bowl", plan: f.plan, rules: f.now.rules, wide: f.now.wide } as never);
  const cards = cardsIn(html), real = f.shots.filter((s) => s.look !== "credits");
  /* A shot with a picture of its own is a card of its own. */
  assert.equal(cards.length, real.length);
  assert.ok(cards.length >= 3);
  for (const [i, c] of cards.entries()) {
    const s = real[i];
    assert.deepEqual(c.lines.map((l) => [l.at, l.from]), [[`${s.section}:${s.shot - 1}`, s.startS]]);
    assert.equal(c.at, fmt(s.startS), "the time on the rail is when its picture comes on");
  }
  /* A shot whose picture is in shows the film's own frame of it, as big as the card, and a press on it plays from there. */
  const sec0 = f.plan.sections[0].id, kept = [...f.now.rules, { id: "k", on: true, kind: "picture", section: sec0, block: 1, status: "approved", at: Date.now() + 60_000 } as never];
  const s1 = real[1];
  const pictured = cardsIn(renderFilm({ projectId: f.id, title: "The Dust Bowl", plan: f.plan, rules: kept, wide: f.now.wide } as never))[1];
  const frame = new RegExp(`<div class="sb-frame film-thumb" data-content data-play-from="${s1.startS}" title="Play from here">(<svg[^]*?</svg>)<span data-content class="sb-len">${fmt(s1.dur - (s1.breath ?? 0))}</span></div>`).exec(pictured.pic);
  assert.ok(frame, "a frame, with how long it is on");
  assert.ok(frame![1].includes('viewBox="0 0 960 540"') && frame![1].includes("url(#aldline") && frame![1].includes("wind") && !frame![1].includes("The grass held"), "the shot's own, and no other's");
  assert.ok(!/<(text|tspan)(?! data-content)\b/.test(frame![1]), "the words in it are the film's, and marked so");
  assert.ok(pictured.pic.includes(">A wall of dust over a town</div>"), "and says what it is a picture of");
  assert.ok(cards[1].pic.includes("sb-slot"), "which, before it was kept, was a picture the film didn't have");
  assert.match(pictured.pic, new RegExp(`<a href="/p/${f.id}/film/shot\\?at=${s1.section}%3A1"[^>]*>${CHANGE_PICTURE}</a>`));
  assert.ok(!pictured.pic.includes("sb-slot") && !pictured.pic.includes("<canvas"));
  /* Every line has its Edit, to its own shot, and the row is where "you were here" is put. */
  for (const c of cards) for (const l of c.lines) {
    assert.match(l.html, new RegExp(`<a href="/p/${f.id}/film/shot\\?at=${l.at.replace(":", "%3A")}" title="Edit this shot"[^>]*>Edit</a>`));
    assert.equal((l.html.match(/film-shot-says/g) ?? []).length, 1);
  }
  assert.ok(cards.at(-1)!.lines[0].html.includes("&lt;b&gt;and&lt;/b&gt;") && !html.includes("car <b>and</b>"), "a line is text");
});

test("a picture that is missing is a dashed frame that says what goes there, with the press that puts it there", async () => {
  const f = await film();
  const cards = cardsIn(page(f)), plan = f.plan, sec = plan.sections[0];
  const empty = cards[0];
  assert.ok(empty.pic.includes('<div class="sb-slot">') && !empty.pic.includes("sb-frame") && !empty.pic.includes("<svg"), "no frame is drawn for a picture the film doesn't have");
  assert.ok(empty.pic.includes(`>${sec.blocks[0].picture.what}</span>`), "what the plan wants there");
  assert.match(empty.pic, new RegExp(`<a href="/p/${f.id}/film/shot\\?at=${sec.id}%3A0"[^>]*box-shadow:inset[^>]*>${ADD_PICTURE}</a>`), "a quiet press: the section's own sends for every missing picture at once");
  assert.ok(!empty.pic.includes(CHANGE_PICTURE), "there is none to change yet");
  /* One that came back and nobody has looked at is a picture, and says it is waiting. */
  const back = cardsIn(page(f, (p) => { p.sections[0].blocks[0].picture = { kind: "found", what: "A plow", status: "found" } as never; }, { rules: [] }))[0];
  assert.ok(back.pic.includes('class="sb-frame film-thumb"') && !back.pic.includes("sb-slot") && back.pic.includes(`>${NEEDS_LOOK}</div>`) && back.pic.includes(CHANGE_PICTURE));
  assert.ok(!empty.pic.includes(NEEDS_LOOK));
  /* A clip somebody speaks in. */
  const clip = first(f, "sync", "We lit the lamp.");
  assert.ok(clip.pic.includes(`>${NEEDS_CLIP}</span>`) && clip.pic.includes(`>${ADD_CLIP}</a>`) && !clip.pic.includes(ADD_PICTURE));
  assert.match(clip.pic, new RegExp(`background:#ECECF1;color:#101013;text-decoration:none">${ADD_CLIP}</a>`), "the one press only the person can make is the solid one");
  /* "Find it for me" is on a picture only where it is the one shot in its section that can be looked for; with more, the section's own press sends for all of them. */
  const one = cardsIn(page(f, (p) => { p.sections[0].blocks = p.sections[0].blocks.slice(0, 1); p.sections[0].blocks[0].picture = { kind: "wanted", what: "A plow in a dry field", status: "wanted" } as never; }))[0];
  assert.match(one.pic, new RegExp(`action="/p/${f.id}/film/shot/scout"[^>]*><input type="hidden" name="at" value="${sec.id}:0"><button[^>]*>${SEND_SCOUT}</button>`.replace("$1", "\\$1")));
  const two = cardsIn(page(f, (p) => { for (const b of p.sections[0].blocks) b.picture = { kind: "wanted", what: "A plow", status: "wanted" } as never; }, { rules: [] }));
  assert.ok(two[0].pic.includes("sb-slot") && two[1].pic.includes("sb-slot") && !two.slice(0, 2).some((c) => c.pic.match(new RegExp(`${FIND_IT}|data-scout`))));
  assert.ok(!cardsIn(page(f, (p) => { p.sections[0].blocks = p.sections[0].blocks.slice(0, 1); p.sections[0].blocks[0].picture = { kind: "wanted", what: "A plow", status: "wanted" } as never; }, { busy: new Set([`${sec.id}:0`]) }))[0].pic.match(new RegExp(`${FIND_IT}|data-scout`)), "not while somebody is already out looking");
});

test("what is heard, by what it is: your line with its strip and the press that records it, a clip's words, a recording, and quiet with how long it lasts", async () => {
  const f = await film();
  const at0 = `${f.plan.sections[0].id}%3A0`;
  const line = first(f, "vo", "A line.").lines[0];
  assert.equal(line.kind, "line");
  assert.equal((line.html.match(new RegExp(`<a data-record href="/p/${f.id}/film/booth\\?line=${at0}"`, "g")) ?? []).length, 2, "the round press and the word, both to its own line");
  assert.ok(line.html.includes(`>${RECORD}</a>`) && line.html.includes('aria-label="Record this line"'));
  assert.ok(line.html.includes(voiceStrip("A line.", false)) && !line.html.includes(voiceStrip("A line.", true)), "nothing in its strip yet");
  const done = first(f, "vo", "A line.", { status: "rec" }).lines[0];
  assert.equal(done.kind, "recorded");
  assert.ok(!done.html.includes("data-record") && !done.html.includes(`>${RECORD}<`), "a recorded line offers nothing to record");
  assert.ok(done.html.includes(voiceStrip("A line.", true)) && done.html.includes("color:#5EC98F"));
  const said = first(f, "sync", "We lit the lamp.").lines[0];
  assert.deepEqual([said.kind, said.html.includes("data-record"), said.html.includes("“We lit the lamp.”"), said.html.includes(`>${IN_CLIP}</span>`)], ["clip", false, true, true]);
  const bare = first(f, "sync", "").lines[0];
  assert.ok(bare.kind === "clip" && bare.html.includes(`>${CLIP_SOUND}</span>`) && !bare.html.includes("sb-words"), "a clip with no words written for it is still a clip");
  const rec = first(f, "vo", "We lit the lamp.", { voiced: true }).lines[0];
  assert.deepEqual([rec.kind, rec.html.includes("data-record"), rec.html.includes(`>${A_RECORDING}</span>`)], ["recording", false, true], "somebody else's voice is not yours to record");
  /* Nobody speaking. */
  const quiet = first(f, "breathe", "It goes dark");
  assert.deepEqual([quiet.lines[0].kind, quiet.lines[0].html.includes("data-record"), quiet.lines[0].html.includes("sb-words")], ["quiet", false, false]);
  const dur = f.plan.sections[0].blocks[0].dur;
  assert.ok(quiet.lines[0].html.includes(`>${quietSays(dur, "breathe", false)}</span>`) && !quiet.lines[0].html.includes("It goes dark"), "the row says how long; what is seen is under the picture");
  const music = { id: "m", key: "k", mime: "audio/mpeg", name: "t", durMs: 1000, at: 0, tempo: { bpm: null, beatS: null, askedAt: null, why: null } };
  assert.ok(first(f, "breathe", "It goes dark", {}, { music }).lines[0].html.includes(`>${quietSays(dur, "breathe", true)}</span>`));
  assert.ok(first(f, "silence", "").lines[0].html.includes(`>${quietSays(dur, "silence", false)}</span>`));
  assert.deepEqual([quietSays(1, "breathe", false), quietSays(0.2, "breathe", false), quietSays(11, "breathe", false), quietSays(3, "breathe", true), quietSays(4, "silence", true)], ["No talking for 1 second", "No talking for 1 second", "No talking for 11 seconds", "Music, no talking, for 3 seconds", "Silence for 4 seconds"]);
  assert.match(first(f, "words", "1936").lines[0].html, />\d+ seconds?, text on screen<\/span>/);
  /* None of the words a row was tagged with before. */
  for (const r of [line, said, quiet.lines[0]]) for (const tag of ["You say", "They say", "Nobody speaks", ">Seen", ">Scene<", "Voiceover", "Pause", ">Sound<", ">Picture<"]) assert.ok(!r.html.includes(tag), tag);
});

test("a voice strip is drawn from the line's own words: the same line always the same, bars once recorded and a rule before", () => {
  const on = voiceStrip("People hear that and start explaining it.", true), off = voiceStrip("People hear that and start explaining it.", false);
  assert.equal(on, voiceStrip("People hear that and start explaining it.", true));
  assert.notEqual(on, voiceStrip("People hear that and stop explaining it.", true), "another line draws another strip");
  const heights = (strip: string) => [...strip.matchAll(/<i style="height:(\d+)px"><\/i>/g)].map((m) => Number(m[1]));
  assert.ok(heights(on).some((h) => h > 8) && heights(on).every((h) => h >= 2 && h <= 20) && new Set(heights(on)).size > 4, "bars of many heights, as a voice is");
  assert.ok(heights(off).length === heights(on).length && heights(off).every((h) => h === 2), "the same strip with nothing in it");
  assert.ok(on.startsWith('<span class="sb-strip" aria-hidden="true">') && on.replace(/<[^>]+>/g, "") === "", "a mark, with no words of its own");
  assert.ok(heights(voiceStrip("", true)).length >= 12 && heights(voiceStrip("x ".repeat(400), true)).length < 120, "never empty, and never the length of the script");
});

test("a section told as one scene gathers its shots under the picture they share, each picture the scene's own frame", () => {
  const stage = { scene: { views: [{ from: 0, view: {} }, { from: 10, view: {} }, { from: 30, view: {} }], dur: 40, lines: [], fast: [] }, pictures: {} };
  const shot = (at: number, dur: number): PlayShot => ({ dur, scene: { key: "s1", at }, stage } as never);
  /* 0–8 under the first view; 8–14 is mostly the second's (its middle is at 11); 14–28 the second's; 28–36 the third's (middle 32). */
  const shots = new Map([["s1:0", shot(0, 8)], ["s1:1", shot(8, 6)], ["s1:2", shot(14, 14)], ["s1:3", shot(28, 8)]]);
  assert.deepEqual([0, 1, 2, 3].map((i) => viewAt(stage as never, shots.get(`s1:${i}`))), [0, 1, 1, 2]);
  const sec = { id: "s1", blocks: [{}, {}, {}, {}] } as never;
  assert.deepEqual(cardsOf(sec, shots), [[0], [1, 2], [3]]);
  /* A shot with a picture of its own is alone, and so are the shots either side of it. */
  assert.equal(viewAt(undefined, shots.get("s1:0")), -1);
  assert.deepEqual(cardsOf(sec, new Map([["s1:0", { dur: 3 } as never], ["s1:1", { dur: 3 } as never]])), [[0], [1], [2], [3]]);
  /* What is on, as a picture, a clip's window or words. */
  const withPic = { ...stage, pictures: { moon: "/m.jpg" }, scene: { ...stage.scene, views: [{ from: 0, view: { layers: [{ kind: "body", img: "moon" }] } }, { from: 10, view: { layers: [{ kind: "window", empty: " The clip plays here " }] } }, { from: 30, view: { layers: [{ kind: "words", text: "It never ran." }] } }] } };
  const on = (at: number) => sceneFrameAt(withPic as never, { dur: 2, scene: { key: "s1", at } } as never);
  assert.deepEqual([on(1), on(12), on(31)], [{ img: "/m.jpg" }, { clip: true, empty: "The clip plays here" }, { text: "It never ran." }]);
  assert.deepEqual(sceneFrameAt({ ...withPic, scene: { ...withPic.scene, views: [{ from: 0, view: { layers: [{ kind: "window" }] } }] } } as never, { dur: 2, scene: { key: "s1", at: 1 } } as never), { clip: true });
});

test("the sample told as one scene: nine pictures for its seventeen shots, each drawn by the engine that plays it, and the clip it waits for a dashed frame", () => {
  const plan = OPENING_SAMPLE.plan();
  const html = renderFilm({ projectId: "p1", title: "t", plan, rules: [], scenes: [{ id: "x", section: "s1", scene: OPENING_SAMPLE.scene, pictures: OPENING_SAMPLE.pictures, at: 1 }] } as never);
  const cards = cardsIn(html), blocks = plan.sections[0].blocks;
  assert.deepEqual(cards.flatMap((c) => c.lines.map((l) => l.at)), blocks.map((_, i) => `s1:${i}`), "every shot once, in order");
  assert.ok(cards.length < blocks.length && cards.length >= 6, `${cards.length} pictures`);
  assert.ok(cards.some((c) => c.lines.length >= 3), "a picture held across several lines is one card");
  /* The clip only the person can bring. */
  const clip = cards.find((c) => c.lines.some((l) => l.kind === "clip"))!;
  assert.ok(clip.pic.includes("sb-slot") && clip.pic.includes(">McLuhan’s clip plays here</span>") && clip.pic.includes(`>${ADD_CLIP}</a>`) && !clip.pic.includes("<canvas"), "in the scene's own words for its empty window");
  assert.match(clip.pic, /<a href="\/p\/p1\/film\/shot\?at=s1%3A1"/);
  /* A clip that shares its picture with the shot before it: the card is the clip's, whichever shot comes first on it. */
  const views = (OPENING_SAMPLE.scene as { views: Array<Record<string, unknown>> }).views;
  const shared = cardsIn(renderFilm({ projectId: "p1", title: "t", plan, rules: [], scenes: [{ id: "x", section: "s1", scene: { ...OPENING_SAMPLE.scene, views: [{ ...views[1], from: "start", fade: 0 }, ...views.slice(2)] }, pictures: OPENING_SAMPLE.pictures, at: 1 }] } as never))[0];
  assert.deepEqual(shared.lines.slice(0, 2).map((l) => [l.at, l.kind]), [["s1:0", "quiet"], ["s1:1", "clip"]]);
  assert.ok(shared.pic.includes("sb-slot") && shared.pic.includes(`>${ADD_CLIP}</a>`) && /<a href="\/p\/p1\/film\/shot\?at=s1%3A1"/.test(shared.pic) && !shared.pic.includes("s1%3A0"));
  /* Any other shot of a told section has the scene for its picture, wanted or not: only the clip's window can be empty. */
  const wanting = OPENING_SAMPLE.plan();
  wanting.sections[0].blocks[0].picture = { kind: "wanted", what: "The moon", status: "wanted" } as never;
  const still = cardsIn(renderFilm({ projectId: "p1", title: "t", plan: wanting, rules: [], scenes: [{ id: "x", section: "s1", scene: OPENING_SAMPLE.scene, pictures: OPENING_SAMPLE.pictures, at: 1 }] } as never))[0];
  assert.ok(still.pic.includes("<canvas data-scene-frame") && !still.pic.includes("sb-slot"));
  /* Every other picture: a canvas for the scene's own frame at a moment inside the card's stretch, over what the page can show without a script, and no words under it. */
  let t = 0;
  for (const c of cards) {
    const dur = c.lines.reduce((a, l) => a + blocks[Number(l.at.split(":")[1])].dur, 0);
    if (c !== clip) {
      const m = /<canvas data-scene-frame data-key="s1" data-at="([\d.]+)" width="640" height="360" hidden><\/canvas>/.exec(c.pic);
      assert.ok(m, c.at);
      assert.ok(Number(m![1]) > t && Number(m![1]) < t + dur, `${m![1]} is inside ${t}–${t + dur}`);
      assert.ok(/<div class="sb-frame film-thumb"[^>]*>(<img |<span )/.test(c.pic), "something under it until it is drawn");
      assert.ok(!c.pic.includes("text-wrap:pretty"), "the frame is the picture; the plan's words for a quiet stretch are not put under a picture held across several");
    }
    assert.equal(c.at, fmt(t));
    t += dur;
  }
  /* The player draws them: every canvas on the page, with the engine and the pictures it plays the section with, again as those arrive. */
  const script = playerScript();
  assert.match(script, /document\.querySelectorAll\("canvas\[data-scene-frame\]"\)\.forEach\(\(c\) => \{\s*const st = stageOf\(c\.getAttribute\("data-key"\)\);\s*if \(!st\) return;\s*try \{ SC\.draw\(c, st\.scene, Number\(c\.getAttribute\("data-at"\)\), st\.kit, true\); c\.hidden = false; \}/);
  assert.match(script, /im\.onload = \(\) => \{ have\[name\] = im; render\(\); board\(\); \};/);
  assert.match(script, /\n  render\(\);\n  board\(\);\n/);
  assert.match(script, /const board = \(\) => \{\s*if \(root\.id !== "now"\) return;/, "only the film's own player draws the page's pictures");
});

test("a shot's small frame is the film's own drawing of it; a still is asked for where it is kept; a clip is the clip, held where it plays from", async () => {
  const f = await film(), s = f.shots[0];
  const marked = (svg: string) => svg.replace(/<(text|tspan)(?! data-content)\b/g, "<$1 data-content");
  assert.equal(shotThumb(s), marked(shotFrame(s, {})));
  assert.ok(/<text data-content/.test(shotThumb(s)) && !/<(text|tspan)(?! data-content)\b/.test(shotThumb(s)), "the words in a frame are the film's, and marked so");
  assert.equal(shotThumb(undefined), "");
  const still = { ...s, look: "picture", image: "/media/u/u1/a b.jpg" } as PlayShot;
  assert.ok(shotThumb(still).includes('href="/media/u/u1/a b.jpg"') && shotThumb(still) !== shotThumb(s));
  const clip = { ...s, clip: { src: '/media/x".mp4', durS: 9, fromS: 4.5 } } as PlayShot;
  const v = shotThumb(clip);
  assert.ok(v.startsWith("<video muted playsinline") && v.includes('data-thumb="/media/x&quot;.mp4#t=4.5"') && !/\ssrc=/.test(v) && !v.includes(" controls"), "no player of the browser's own, and nothing a file's name can break out of");
  assert.ok(shotThumb({ ...clip, clip: { ...clip.clip!, fromS: 0 } } as PlayShot).includes("#t=0.1"), "from its start, a frame with a picture in it");
  /* In a told section, before its frame is drawn: the picture that is on, its words, or what it is. */
  const told = { ...s, scene: { key: "k", at: 0 } } as PlayShot;
  assert.ok(shotThumb(told, { img: '/media/u/moon".jpg' }).startsWith('<img src="/media/u/moon&quot;.jpg"'));
  assert.ok(shotThumb(told, { text: "It never <b>ran</b>." }).includes(">It never &lt;b&gt;ran&lt;/b&gt;.</span>"));
  assert.ok(shotThumb(told).includes(IN_SCENE) && shotThumb(told, { clip: true }).includes(NEEDS_CLIP));
  assert.ok(!shotThumb(s, { img: "/media/x.jpg" }).includes("<img"), "a shot with its own picture keeps it");
});

test("one act is the film: its header is not said twice; with two, each act is named over its sections", async () => {
  const f = await film();
  const acts = (html: string) => [...html.matchAll(/<div( hidden)? style="display:flex;gap:10px;align-items:baseline;flex-wrap:wrap;margin-bottom:10px">\s*<span[^>]*>Act /g)].map((m) => Boolean(m[1]));
  assert.deepEqual(acts(page(f)), [true]);
  const two = page(f, (plan) => { plan.acts = ["One", "Two"]; plan.sections[1].act = 1; });
  assert.deepEqual(acts(two), [false, false]);
});

test("the Script lens is the same cards laid out words first, with where the film stands beside it; reading the script through is not", async () => {
  const plan = OPENING_SAMPLE.plan();
  const scenes = [{ id: "x", section: "s1", scene: OPENING_SAMPLE.scene, pictures: OPENING_SAMPLE.pictures, at: 1 }];
  const board = renderFilm({ projectId: "p1", title: "t", plan, rules: [], scenes } as never);
  const script = renderFilm({ projectId: "p1", title: "t", plan, rules: [], scenes, lens: "script" } as never);
  const main = (html: string) => html.split('<div class="film-main">')[1];
  /* The same cards: every line, every picture and the frame each is drawn from, the missing clip and its presses. */
  const strip = (c: ReturnType<typeof cardsIn>[number]) => ({ at: c.at, lines: c.lines.map((l) => [l.at, l.kind, l.from]), frame: /data-at="([\d.]+)"/.exec(c.pic)?.[1] ?? "", slot: c.pic.includes("sb-slot"), find: c.pic.match(new RegExp(`${FIND_IT}|data-scout`)) });
  assert.deepEqual(cardsIn(main(script)).map(strip), cardsIn(main(board)).map(strip));
  assert.ok(cardsIn(main(script)).length >= 6 && cardsIn(main(script)).some((c) => c.pic.match(new RegExp(`${FIND_IT}|data-scout`))));
  /* Laid out as the Script's, in the wide room, with the card of levels and moves under the player. */
  assert.ok(main(script).includes('<div class="sb sb-script" data-section="s1">') && !main(script).includes('<div class="sb">'));
  assert.ok(main(board).includes('<div class="sb">') && !main(board).includes("sb-script"));
  for (const html of [board, script]) assert.ok(html.startsWith('<div class="film-room film-board film-big">') && html.includes('<section id="stands"'));
  assert.ok(main(script).includes("The script") && !main(script).includes("<details data-scene"), "its own head, and no sections to open");
  /* Reading it through, and the other lenses, are as they were. */
  const reading = renderFilm({ projectId: "p1", title: "t", plan, rules: [], scenes, lens: "script", reading: true, reads: new Map() } as never);
  const todo = renderFilm({ projectId: "p1", title: "t", plan, rules: [], scenes, lens: "todo" } as never);
  for (const html of [reading, todo]) assert.ok(html.startsWith('<div class="film-room film-big">') && !html.includes('id="stands"') && !html.includes("sb-script"));
  /* "Find it for me" is on a picture that is the one shot in ITS section someone can be sent for, however many the film has. */
  const f = await film();
  const two = renderFilm({ projectId: f.id, title: "t", plan: (() => { const p = structuredClone(f.plan); p.sections[0].blocks = p.sections[0].blocks.slice(0, 1); return p; })(), rules: [], lens: "script" } as never);
  assert.equal(cardsIn(main(two)).filter((c) => c.pic.match(new RegExp(`${FIND_IT}|data-scout`))).length, 2, "one in each of its two sections");
});

test("a clip that is in is what its card shows, on the storyboard and the Timeline, with no empty window drawn over it (decision 87)", () => {
  const clip = { id: "c1", ref: { section: "s1", i: 1 }, key: "u/u1/films/p1/m.mp4", mime: "video/mp4", durMs: 60000, at: Date.now() + 60_000, fromMs: 5000, sourceId: null, note: null };
  const scenes = [{ id: "x", section: "s1", scene: OPENING_SAMPLE.scene, pictures: OPENING_SAMPLE.pictures, at: 1 }];
  const draw = (clips: unknown[], lens: string) => renderFilm({ projectId: "p1", title: "t", plan: OPENING_SAMPLE.plan(), rules: [], scenes, clips, lens } as never);
  const own = cardsIn(draw([clip], "film")).find((c) => c.lines.some((l) => l.at === "s1:1"))!;
  const from = Number(/<video[^>]*data-thumb="\/media\/u\/u1\/films\/p1\/m\.mp4#t=([\d.]+)"/.exec(own.pic)![1]);
  assert.ok(from > 5 && !own.pic.includes("<canvas") && !own.pic.includes("sb-slot"), "a little way into it");
  assert.ok(cardsIn(draw([clip], "film")).filter((c) => c !== own).some((c) => c.pic.includes("<canvas data-scene-frame")), "the scene's other cards are still the scene");
  const tile = draw([clip], "timeline").split('<div class="tl-tile').find((t) => t.includes("m.mp4#t="))!;
  assert.ok(tile && !tile.includes("<canvas"));
});
