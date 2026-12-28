import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";
import { behindAt, cutoutFor, FIRST_MOST, GRID_COLS, GRID_ROWS, hidden, HIDDEN_MOST, wide, type CutoutAsked, type KeptCutout } from "../src/film-cutout.ts";
import { keepCutout, readCutout, type MakeCutout } from "../src/film-cutouts.ts";
import { cuesIn } from "../src/film-cues.ts";
import { applyEdits, quickEdit } from "../src/film-edit.ts";
import { addFilmClip } from "../src/film-clips.ts";
import { askFaces, runFilmFaces } from "../src/film-faces.ts";
import { changeOver, overAt } from "../src/film-over-change.ts";
import { filmRenderPlan } from "../src/film-render.ts";
import { shotsNow } from "../src/film-player.ts";
import { createFilmFromScript, filmNow, getFilmPlan } from "../src/film-store.ts";
import { watchFilm } from "../src/film-watch.ts";
import { wantedOf } from "../src/home-fetch.ts";
import { swapIn } from "../src/film-swap-store.ts";
import { filmScript, partsOf } from "../src/film-write.ts";
import type { JobMessage } from "../src/queue.ts";
import { CUT_WAITS, overBlock } from "../src/ui/pages/over.ts";

const url = (k: string) => `https://www.youtube.com/watch?v=${k.padEnd(11, "0")}`;
/** Who is where: everybody in these columns, from this row down. */
const person = (from: number, to: number, top = 3): string => Array.from({ length: GRID_ROWS * GRID_COLS }, (_, i) => (i % GRID_COLS >= from && i % GRID_COLS < to && Math.floor(i / GRID_COLS) >= top ? "9" : "0")).join("");
const HIM = person(12, 20);
let made = 0;
const machine = (grid: string | null = HIM, asked: CutoutAsked[] = []): MakeCutout => async (_u, projectId, a) => { asked.push(a); return grid ? { key: `u/u1/films/${projectId}/cutouts/${++made}.mp4`, w: 960, h: 540, grid } : null; };
async function film(under: string, o: { look?: string; before?: string; more?: string } = {}) {
  const raw = new DatabaseSync(":memory:"); realSchema(raw); raw.exec("PRAGMA foreign_keys = OFF");
  const db = fakeD1(raw) as unknown as D1Database, script = `# One\n\n${o.before ?? ""}He walked in at nine and nobody said a word to him about it.\n[clip: Him | ${url("him")} | 0:05-0:15 | A | free${o.look ?? ""}]\n${o.more ?? ""}${under}`.trim(), id = await createFilmFromScript(db, "u1", { title: "One", script }), now = async () => filmNow(db, id, (await getFilmPlan(db, id))!), n = await now();
  for (const w of wantedOf(n.film, n.finds, n.clips)) await addFilmClip(db, { projectId: id, ref: w.ref, key: `${/v=([a-z]+)/.exec(w.find.url)![1]}.mp4`, mime: "video/mp4", durMs: 60_000, startMs: w.find.startS * 1000, stock: { credit: "x", url: w.find.url, licence: "free", note: "" }, ...(w.find.look ? { look: w.find.look } : {}), ...(w.cut === undefined ? {} : { cut: w.cut }) } as Parameters<typeof addFilmClip>[1]);
  const sent: JobMessage[] = [], shots = async () => shotsNow(await now()).filter((s) => s.section), none = async () => { throw new Error("nothing else is asked for"); };
  return { raw, db, id, now, sent, shots, shot: async () => (await shots()).at(-1)!, ask: async () => askFaces(db, async (m) => { sent.push(m); }, "u1", id, await now(), Date.now() + sent.length * 9e6), run: (m = machine()) => runFilmFaces({ DB: db }, "u1", id, none, undefined, undefined, none, m) };
}

test("ACCEPTANCE: words behind him are over the picture until he is cut out of it, and then behind him; the rest of the film never waits", async () => {
  const f = await film('[on screen: Never again | on "nobody" | behind them]'), before = await f.shot(), asked: CutoutAsked[] = [];
  assert.deepEqual([before.cutWhy, before.cutout, before.notes!.length, before.notes![0].behind], ["waiting", undefined, 1, undefined]);
  assert.match(before.notes![0].svg, /rx="8"/, "on the plate any words are on");
  assert.equal(await f.ask(), true);
  assert.equal(f.sent[0].type, "film-faces");
  assert.deepEqual(await f.run(machine(HIM, asked)), { done: 1, left: 0 });
  assert.equal(asked.length, 1);
  assert.deepEqual([asked[0].key, asked[0].from], ["him.mp4", 4.5]);
  assert.ok(asked[0].from + asked[0].len >= 5 + before.dur + 0.9, "and a little past the end of what is used");
  const s = await f.shot(), n = s.notes![0];
  assert.deepEqual([s.cutWhy, s.cutAsk, n.behind, n.at, s.cutout!.from, s.cutout!.colour], [undefined, undefined, true, before.notes![0].at, 4.5, undefined]);
  assert.ok(!/rx="8"/.test(n.svg) && Number(/font-size="(\d+)"/.exec(n.svg)![1]) > 80, "large, with no plate");
  assert.equal(await f.ask(), false, "nothing is made twice");
  /* Two on one shot, one behind him and one over the picture: the file has each where the page has it. */
  const both = await film("[on screen: Never again | behind them]\n[on screen: He voted against it. | on \"nobody\"]"); await both.run();
  const mixed = filmRenderPlan([await both.shot()], {}).cuts[0];
  assert.deepEqual([mixed.cutout!.words.length, mixed.notes!.length], [1, 1]);
  assert.match(mixed.notes![0].svg, /He voted/);
  /* What the script says is what the film says back, and put in again it is known. */
  const said = filmScript(await f.now());
  assert.match(said, /\[on screen: Never again \| on "nobody" \| behind them\]/);
  await swapIn(f.db, f.id, said, "One", Date.now() + 50, true);
  assert.ok((await f.shot()).cutout);
  /* And the file is told the same: the clip, where the cut-out starts against it, and the words apart from the ones over it. */
  const cut = filmRenderPlan([s], {}).cuts[0];
  assert.deepEqual([cut.cutout!.key, cut.cutout!.from, cut.cutout!.w, cut.cutout!.words.length, cut.notes, cut.cutout!.colour], [s.cutout!.src.slice(7), 0.5, 960, 1, undefined, undefined]);
});

test("only him in colour: written, pressed, taken off, and said in the box", async () => {
  for (const c of ["[them in colour]", "[them in color]"]) {
    const f = await film(c), asked: CutoutAsked[] = [];
    await f.run(machine(HIM, asked));
    const s = await f.shot();
    assert.deepEqual([asked.length, s.cutout!.colour, s.notes], [1, true, undefined]);
    assert.match(partsOf(await f.now())[0].text, /\n\[them in colour\]/);
    assert.equal(filmRenderPlan([s], {}).cuts[0].cutout!.colour, true);
  }
  const f = await film(""), ref = { section: (await f.shot()).section, i: 0 }, press = async (does: string, text = "", behind = false) => changeOver(f.db, { id: f.id, title: "One" }, (await getFilmPlan(f.db, f.id))!, ref, { does, text, on: "", k: 0, behind });
  assert.equal(await f.ask(), false, "a film that asks for none has nothing to make");
  assert.equal((await f.shot()).cutWhy, undefined);
  await press("colour");
  const waits = overAt(await f.now(), ref, undefined, await f.shot())!;
  assert.equal(waits.cut, "waiting");
  const html = overBlock(f.id, `${ref.section}:0`, waits);
  assert.ok(html.includes(CUT_WAITS.waiting) && html.includes('value="colour-off"'));
  await f.run();
  assert.equal(overAt(await f.now(), ref, undefined, await f.shot())!.cut, undefined);
  await press("colour-off");
  assert.equal((await f.shot()).cutout, undefined);
  assert.equal(await press("words", "x".repeat(41), true), "behind");
  await press("words", "Never again", true);
  assert.equal((await f.shot()).notes![0].behind, true, "from what was made for the colour: the same stretch of the same file");
});

test("where it can't be done the words are over the picture, and why is said", async () => {
  const words = "[on screen: Never again | behind them]", over = async (f: Awaited<ReturnType<typeof film>>, why: string) => { const s = await f.shot(); assert.deepEqual([s.cutWhy, s.cutout, s.notes![0].behind], [why, undefined, undefined], why); assert.match(s.notes![0].svg, /rx="8"/); assert.equal(s.cutAsk, undefined); };
  const nobody = await film(words); await nobody.run(machine(null)); await over(nobody, "none"); assert.equal(await nobody.ask(), false, "and isn't looked for again");
  const full = await film(words); await full.run(machine("9".repeat(576))); await over(full, "room");
  await over(await film(words, { more: `[then: Her | ${url("her")} | 0:05-0:15 | A | free]\n` }), "one");
  await over(await film(words, { more: `[then: Her | ${url("her")} | 0:05-0:15 | A | free]\n[side by side]\n` }), "one");
  await over(await film(words, { look: " | on black 60 20 95 80" }), "one");
  assert.equal(cutoutFor([], "k", 0, 28.6), "long");
  /* In colour as well, he is still cut out where there is no room for the words. */
  const both = await film(`${words}\n[them in colour]`); await both.run(machine("9".repeat(576)));
  const s = await both.shot();
  assert.deepEqual([s.cutWhy, s.cutout!.colour, s.notes![0].behind], ["room", true, undefined]);
});

test("a clip that is stopped under a line has him cut out of the frame it stopped on", async () => {
  const g = await film("\n\nAnd that was the end of that.\n[freeze]\n[on screen: The end | behind them]"), asked: CutoutAsked[] = [];
  await g.run(machine(HIM, asked));
  const [first, last] = await g.shots();
  assert.equal(first.cutout, undefined);
  assert.ok(last.clip!.view!.drain && last.cutout && last.notes![0].behind);
  assert.ok(asked[0].len < 2, "a moment of it and not the whole line");
  assert.ok(last.clip!.fromS >= last.cutout!.from);
});

test("words behind somebody can be read: no word is more than a part hidden, none has lost its first letter, and all of them are on the screen", () => {
  const texts = ["Never again", "The end", "Howard", "1951", "One phone call", "He never called back", "Not one word of it was true"], full = [0, 0, 1, 1];
  let n = 0, partly = 0;
  for (let from = 0; from <= 24; from += 2) for (const across of [4, 8, 14]) for (const top of [0, 4, 9]) for (const t of texts) {
    const grid = person(from, from + across, top), at = behindAt(t, grid, full);
    if (!at) continue;
    n++;
    let any = 0;
    assert.equal(at.words.map((w) => w.t).join(" "), t);
    at.words.forEach((w, k) => {
      const len = wide(w.t) * at.size, y0 = (w.y - at.size * 0.68) / 540, y1 = (w.y + at.size * 0.02) / 540, behind = hidden(grid, full, w.x / 960, y0, (w.x + len) / 960, y1), first = hidden(grid, full, w.x / 960, y0, (w.x + wide(w.t[0]) * at.size) / 960, y1);
      assert.ok(w.x >= 40 && w.x + len <= 920 && w.y - at.size * 0.72 > 24 && w.y < 540 - 24, `${t} at ${w.x},${w.y}`);
      assert.ok(behind <= HIDDEN_MOST + 0.02 && first <= FIRST_MOST + 0.02, `${t}: ${behind} of ${w.t} is hidden, and ${first} of its first letter`);
      any += behind;
    });
    if (any > 0.02) partly++;
  }
  assert.ok(n > 500 && partly > n * 0.35, `${partly} of ${n} have somebody in front of them`);
  assert.ok(HIDDEN_MOST < 0.5);
  /* Under captions they keep clear of them. */
  const above = "9".repeat(GRID_COLS * 12) + "0".repeat(GRID_COLS * 6), foot = (up: boolean): number => Math.max(0, ...(behindAt("Never again", above, full, up)?.words.map((w) => w.y) ?? []));
  assert.ok(foot(false) > 540 - 118 && foot(true) < 540 - 118, `${foot(false)} and ${foot(true)}`);
  /* Where the picture is cropped, it is what is on the screen that counts. */
  const right = behindAt("Never", person(20, 32), [0.5, 0, 1, 1]);
  assert.ok(!right || right.words[0].x < 200, "he fills the right of what is shown");
});

test("a longer stretch is made again and the one before it is let go with its file; what the machine says is read whole or not at all", async () => {
  const kept: KeptCutout[] = [{ from: 4.5, till: 12, made: { key: "k", w: 960, h: 540, grid: HIM } }];
  assert.ok("made" in (cutoutFor(kept, "a", 5, 6.9) as object) && "ask" in (cutoutFor(kept, "a", 5, 8) as object) && "ask" in (cutoutFor(kept, "a", 4, 2) as object));
  const raw = new DatabaseSync(":memory:"); realSchema(raw); raw.exec("PRAGMA foreign_keys = OFF");
  const gone: string[] = [], env = { DB: fakeD1(raw) as unknown as D1Database, MEDIA: { delete: async (k: string) => { gone.push(k); } } as unknown as R2Bucket }, a = { key: "him.mp4", from: 4.5, len: 5 };
  await keepCutout(env, "p", a, { key: "one", w: 960, h: 540, grid: HIM }, 1);
  await keepCutout(env, "p", { ...a, len: 9 }, { key: "two", w: 960, h: 540, grid: HIM }, 2);
  assert.deepEqual(gone, ["one"]);
  assert.deepEqual({ ...raw.prepare("SELECT out_key, till_s FROM film_cutouts").get()! }, { out_key: "two", till_s: 13.5 });
  const good = { w: 960, h: 540, there: 0.2, grid: HIM };
  assert.deepEqual(readCutout(JSON.stringify(good)), good);
  for (const bad of [null, "", "{}", JSON.stringify({ ...good, grid: "12" }), JSON.stringify({ ...good, w: 0 }), JSON.stringify({ ...good, there: 2 }), JSON.stringify({ ...good, grid: "x".repeat(576) })]) assert.equal(readCutout(bad), null);
  /* A film erased for good takes its rows, and its files with the rest of its folder (test/erase.test.ts). */
  assert.match(readFileSync("src/erase.ts", "utf8"), /"film_cutouts"/);
});

test("asked for in the box, in words or by the model, and turned down where there is no one clip", async () => {
  const f = await film(""), w = watchFilm(await f.now());
  assert.deepEqual(quickEdit('put "Never again" behind him', w, 1), { shot: 1, do: "words_behind", text: "Never again" });
  assert.deepEqual(quickEdit('write "Never again" behind them on "nobody"', w, 1), { shot: 1, do: "words_behind", text: "Never again", on: "nobody" });
  for (const t of ["keep only him in colour", "make everything else grey", "only her in color", "keep her in colour and the rest grey", "turn the background black and white"]) assert.deepEqual(quickEdit(t, w, 1), { shot: 1, do: "in_colour" }, t);
  assert.match(applyEdits(w, [{ shot: 1, do: "words_behind", text: "Never again", on: "nobody" }]).script, /\[on screen: Never again \| on "nobody" \| behind them\]/);
  const lit = applyEdits(w, [{ shot: 1, do: "in_colour" }]);
  assert.match(lit.script, /\n\[them in colour\]/);
  const g = await film("[them in colour]", { more: `[then: Her | ${url("her")} | 0:05-0:15 | A | free]\n` }), two = watchFilm(await g.now());
  assert.match(applyEdits(two, [{ shot: 1, do: "in_colour" }]).cant[0].why, /one clip/);
  assert.ok(!/colour/.test(applyEdits(two, [{ shot: 1, do: "undo_move", text: "in_colour" }]).script));
  assert.match(cuesIn(`He left.\n[on screen: ${"a ".repeat(24)}| behind them]`).problems[0], /more than goes behind somebody/);
  assert.match(cuesIn("He left.\n[on screen: Gone | under them]").problems[0], /goes behind them/);
});

test("on the page he is over the words and under everything else that is on the picture", () => {
  const page = readFileSync("src/ui/pages/film-player.ts", "utf8"), stage = /const CUT_STAGE = `([^`]*)`/.exec(page)![1];
  assert.ok(stage.indexOf("now-round") < stage.indexOf("now-behind") && stage.indexOf("now-behind") < stage.indexOf("now-them"));
  assert.ok(!stage.includes("z-index"), "a layer lifted out of its place hides the credit and the rings after it");
  const at = page.indexOf("${CUT_STAGE}");
  assert.ok(page.indexOf('class="now-clip"') < at && at < page.indexOf('class="now-title"') && at < page.indexOf('class="now-credit"') && at < page.indexOf('class="now-mark"'));
});
