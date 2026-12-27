/**
 * HOW A QUIET CLIP IS SHOWN (decision 101).
 *
 * In the person's terms: a clip in the script can say it is slowed, that it
 * has a year in its corner, or that it sits in one part of a black screen.
 * The film plays it so, the file has it so, and it is still so after the
 * script is changed round it.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { cuesIn, HANDOFF, lookSays, tenths } from "../src/film-cues.ts";
import { lookOf, parseSectionRule } from "../src/film-plan.ts";
import { createFilmFromScript, filmNow, getFilmPlan } from "../src/film-store.ts";
import { swapIn, seeSwap } from "../src/film-swap-store.ts";
import { attachFetched, queueWanted, wantedOf, type FetchJob } from "../src/home-fetch.ts";
import { clipsOfFind } from "../src/film-crew.ts";
import { CLIP_PUSH, reelView, shotsNow } from "../src/film-player.ts";
import { lookOver, montageMarks, MONTAGE_LOOK } from "../src/film-montage.ts";
import { filmRenderPlan } from "../src/film-render.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

const T0 = Date.now() - 100_000;
const fresh = () => { const raw = new DatabaseSync(":memory:"); schema(raw); return { raw, db: fakeD1(raw) as unknown as D1Database }; };
const url = (n: number) => `https://www.youtube.com/watch?v=lookdemo00${n}`;
const LOOK = { place: [0.6, 0.2, 0.95, 0.8], rate: 0.75, corner: "2013" };
const SAYS = "on black 60 20 95 80 | slow 75 | corner 2013";
const TWO = `He says that he has changed, and then he does the very same thing again.\n[clip: One | ${url(1)} | 1:00-1:09 | A | public domain | ${SAYS}]\n[then: Two | ${url(2)} | 2:00-2:09 | B | public domain]`;
const ONE = `And he laughed about it.\n[clip: Laughing | ${url(3)} | 3:00-3:09 | C | public domain | crop 10 0 100 90 | ${SAYS}]`;
const SCRIPT = `# Opening\n\n${TWO}\n\n${ONE}`;
const film = async (db: D1Database, script = SCRIPT) => { const id = await createFilmFromScript(db, "u1", { title: "T", script }); return { id, now: async () => filmNow(db, id, (await getFilmPlan(db, id))!) }; };
async function filled(script = SCRIPT) {
  const { raw, db } = fresh(), f = await film(db, script), n = await f.now();
  await queueWanted(db, "u1", f.id, wantedOf(n.film, n.finds, n.clips), T0);
  for (const j of raw.prepare("SELECT * FROM home_fetch_jobs ORDER BY rowid").all() as unknown as FetchJob[]) {
    const find = (await f.now()).finds.filter((x) => x.ref.section === j.section && x.ref.i === j.block).at(-1)!, all = clipsOfFind(find), cut = all.findIndex((x) => x.url === j.url), key = `u/u1/films/f/clips/${j.id}.mp4`;
    raw.prepare("UPDATE home_fetch_jobs SET status = 'done', r2_key = ?, seconds = 19 WHERE id = ?").run(key, j.id);
    await attachFetched(db, { ...j, r2_key: key, seconds: 19 }, { find: all[cut], kind: "wanted", hasClip: false, sync: false, ...(find.then ? { cut } : {}) }, T0 + 50);
  }
  return { raw, db, f };
}

test("the script says how a clip is shown, and says so when it can't be", () => {
  const { parts, problems } = cuesIn(TWO);
  assert.deepEqual(problems, []);
  assert.deepEqual(parts[0].cues[0].link!.look, LOOK);
  assert.equal(parts[0].cues[0].link!.who, "A", "none of it is taken for who made it");
  assert.equal("look" in parts[0].cues[0].link!.then![0], false);
  assert.equal(lookSays(LOOK as never).join(" | "), SAYS);
  const bad = (cue: string) => cuesIn(`Words.\n${cue}`).problems.join(" ");
  assert.match(bad(`[clip: x | ${url(1)} | on black 70 0 20 90]`), /isn’t a part of it/);
  assert.match(bad(`[clip: x | ${url(1)} | slow 10]`), /speed that can’t be used/);
  assert.match(bad(`[clip: x | ${url(1)} | slow 100]`), /speed that can’t be used/);
  assert.match(bad(`[clip: x | ${url(1)} | corner a very long sentence about him]`), /more in its corner/);
  assert.match(bad("[clip: x | slow 50]"), /no link/);
  assert.match(bad(`[clip: x | ${url(1)} | 0:01-0:04 | slow 50 | own sound]`), /slowed down and heard/);
  for (const w of ["slow 75", "corner 2013", "on black 60 20 95 80"]) assert.ok(HANDOFF.includes(w), w);
});

test("a look is only what one is made of", () => {
  assert.deepEqual(lookOf(LOOK), LOOK);
  for (const bad of [null, [], {}, { rate: 1 }, { rate: 0.1 }, { rate: "0.5" }, { place: [0, 0, 2, 1] }, { corner: " " }, { corner: "x".repeat(25) }, { spin: 1 }]) assert.equal(lookOf(bad), null, JSON.stringify(bad));
  assert.throws(() => parseSectionRule({ kind: "link", section: "s1", block: 0, text: "t", link: { url: url(1), look: { spin: 1 } } }, "r", true, 3), /look/);
});

test("the film plays each clip as it was told to, and nothing else is changed", async () => {
  const { f } = await filled(), [two, one] = shotsNow(await f.now());
  const [a, b] = two.montage!.cuts;
  assert.deepEqual(a.view, { box: [0, 0, 1, 1], push: 0, place: LOOK.place, rate: LOOK.rate });
  assert.deepEqual([a.place, a.corner], [LOOK.place, "2013"]);
  assert.deepEqual([b.place, b.corner, b.view!.place, b.view!.rate, b.view!.push], [undefined, undefined, undefined, undefined, CLIP_PUSH]);
  assert.deepEqual(one.clip!.view, { box: [0.1, 0, 1, 0.9], push: 0, place: LOOK.place, rate: LOOK.rate });
  assert.ok(one.over!.includes(">2013</text>") && one.over!.includes('fill="#000"'));
});

test("the black is everything but its part of the screen, and the words in its corner stand on any picture", () => {
  const m = (cut: object) => montageMarks({ dur: 4, cuts: [{ image: "", credit: null, video: true, ...cut }], ...MONTAGE_LOOK } as never, 1);
  assert.equal(m({}), "");
  assert.match(m({ place: LOOK.place }), /fill-rule="evenodd" d="M -2 -2 H 962 V 542 H -2 Z M 576\.0 108\.0 V 432\.0 H 912\.0 V 108\.0 Z"/);
  assert.equal((m({ corner: "20<3" }).match(/>20&lt;3<\/text>/g) ?? []).length, 5);
  assert.equal(lookOver(undefined), "");
  assert.equal(lookOver({ rate: 0.5 } as never), "");
  /* Its picture is cut to the shape of the part it is in, never stretched into it. */
  const part = (16 * 0.35) / (9 * 0.6), r = reelView([0, 0, 1, 1], 16 / 9, part, 0, 0);
  assert.ok(Math.abs(((r[2] - r[0]) * 16) / ((r[3] - r[1]) * 9) - part) < 1e-6);
});

test("the file is made the same way", async () => {
  const { f } = await filled(), plan = filmRenderPlan(shotsNow(await f.now())) as unknown as { cuts: Array<{ push?: { cuts: unknown[] }; clip?: { over: string; view: unknown }; montageClips?: { pieces: Array<{ view: unknown }> } }> };
  const [two, one] = plan.cuts;
  assert.deepEqual((two.montageClips!.pieces[0].view as { rate: number }).rate, 0.75);
  assert.deepEqual(two.push!.cuts[0], { image: "", credit: "Credit: A", video: true, from: (two.push!.cuts[0] as { from: number }).from, place: LOOK.place, corner: "2013" });
  assert.ok(one.clip!.over.includes(">2013</text>"));
  assert.deepEqual((one.clip!.view as { place: number[] }).place, LOOK.place);
});

test("a script that changes only how a clip is shown changes that, and one that says the same changes nothing", async () => {
  const { db, f } = await filled();
  assert.equal((await seeSwap(db, f.id, SCRIPT, "T"))!.changes, false);
  const other = SCRIPT.replace(`crop 10 0 100 90 | ${SAYS}`, "crop 10 0 100 90 | slow 50");
  assert.equal((await seeSwap(db, f.id, other, "T"))!.changes, true);
  await swapIn(db, f.id, other, "T", Date.now());
  assert.deepEqual((await f.now()).finds.filter((x) => x.ref.i === 1).at(-1)!.look, { rate: 0.5 });
  /* The other line moves to a new place in the film with its clips as they were. */
  await swapIn(db, f.id, `# Opening\n\nA line before it.\n\n${TWO}`, "T", Date.now() + 5);
  const moved = shotsNow(await f.now()).find((s) => s.montage)!;
  assert.deepEqual(moved.montage!.cuts[0].view!.place, LOOK.place);
});

test("a word is bleeped by the clock of the video it is said in, in a clip that is heard and nowhere else", async () => {
  const own = (x: string) => `"What did they give?"\n[clip: Him | ${url(1)} | 1:00-1:09 | A | public domain | own sound | ${x}]`;
  const cue = cuesIn(own("bleep 1:02.4-1:02.9, 1:05-1:05.3")).parts[0].cues[0];
  assert.deepEqual(cue.link!.look, { bleep: [[2.4, 2.9], [5, 5.3]] });
  assert.deepEqual(lookSays(cue.link!.look!, 60), ["bleep 1:02.4-1:02.9, 1:05-1:05.3"], "and written back as it was");
  const bad = (x: string) => cuesIn(x).problems.join(" ");
  assert.match(bad(own("bleep 1:02.4")), /can’t be read/);
  assert.match(bad(own("bleep 1:02-1:08")), /can’t be read/);
  assert.match(bad(own("bleep 0:40-0:41")), /outside the part/);
  assert.match(bad(own("bleep 1:02-1:03").replace("own sound | ", "")), /isn’t heard/);
  assert.match(bad(own("bleep 1:02-1:03").replace("1:00-1:09 | ", "")), /doesn’t say which part/);
  for (const b of [[], [[1]], [[2, 1]], [[-1, 1]], [[0, 9]], [["0", 1]]]) assert.equal(lookOf({ bleep: b }), null, JSON.stringify(b));
  const { raw, f } = await filled(`# Opening\n\n${own("bleep 1:02.4-1:02.9")}`), n = await f.now();
  raw.prepare("UPDATE film_clips SET own_sound = 1").run();
  const s = shotsNow(await f.now())[0];
  assert.equal(n.film.sections[0].blocks[0].sound.mode, "sync");
  assert.deepEqual(s.clip!.bleep, [[2.4, 2.9]]);
  assert.deepEqual((filmRenderPlan([s]).cuts[0] as { clip: { bleep: unknown } }).clip.bleep, [[2.4, 2.9]]);
  const page = readFileSync("src/ui/pages/film-player.ts", "utf8");
  assert.ok(page.includes("(clipEl.currentTime || 0) - (sh.clip.fromS || 0) : lt;") && page.includes("(x) => said >= x[0] && said < x[1]"), "the page bleeps by where the clip has got to, not by its own clock");
  raw.prepare("UPDATE film_clips SET own_sound = 0").run();
  assert.equal("bleep" in shotsNow(await f.now())[0].clip!, false, "a clip nobody hears has nothing to bleep");
});

test("a title comes up out of a slowed clip from where it has got to, and is never set over one in a part of the screen", async () => {
  const line = "He said that he had changed, and then he did it again.", clip = (n: number, more = "") => `| ${url(n)} | ${n}:00-${n}:09 | A | public domain${more}]`;
  const shots = async (body: string) => shotsNow(await (await filled(`# Opening\n\n${body}`)).f.now());
  const [slow, title] = await shots(`${line}\n[clip: One ${clip(1, " | slow 50")}\n\n[title: THE DAY OFF | 3 seconds]\n\n${line} So it goes.\n[clip: Two ${clip(2)}`);
  assert.ok(Math.abs(title.mix!.from - (slow.clip!.fromS + (slow.dur + (slow.breath ?? 0) * 0) * 0.5)) < 0.01, `${title.mix!.from}`);
  const [both, again] = await shots(`${line}\n[clip: One ${clip(1)}\n[then: Two ${clip(3, " | slow 50")}\n\n[title: THE DAY OFF | 3 seconds]\n\n${line} So it goes.\n[clip: Two ${clip(2)}`);
  const last = both.montage!.cuts[1], len = both.dur - (both.montage!.edges?.at(-1) ?? both.dur / 2);
  assert.equal(last.view!.rate, 0.5, "the second of the two is the slowed one");
  assert.ok(Math.abs(again.mix!.from - (last.from! + len * 0.5)) < 0.01, `${again.mix!.from}`);
  const [alone, laughing] = await shots(`[title: THE DAY OFF | 3 seconds]\n\n${line}\n[clip: One ${clip(1, " | on black 60 20 95 80")}`);
  assert.equal(alone.clip ?? null, null);
  assert.equal(laughing.clip!.fromS, 3, "it starts where it was asked to");
});

test("a part of the screen is covered, in a clip that is heard or not, and never seen bare under a title or as one comes up", async () => {
  const line = "He said that he had changed, and then he did it again.", clip = (n: number, more = "") => `| ${url(n)} | ${n}:00-${n}:09 | A | public domain${more}]`, C = " | cover 0 50 20 100 | cover 0 0 100 6";
  const cue = cuesIn(`${line}\n[clip: One ${clip(1, C)}`).parts[0].cues[0].link!;
  assert.deepEqual(cue.look, { cover: [[0, 0.5, 0.2, 1], [0, 0, 1, 0.06]] });
  assert.equal(lookSays(cue.look!).join(" | "), C.slice(3));
  assert.match(cuesIn(`${line}\n[clip: One ${clip(1, " | cover 50 0 20 90")}`).problems.join(" "), /isn’t a part of the screen/);
  assert.match(cuesIn(`${line}\n[clip: One ${clip(1, " | cover 0 0 9 9".repeat(7))}`).problems.join(" "), /more than 6/);
  for (const b of [[], [[0, 0, 2, 1]], [[1, 0, 0, 1]], Array.from({ length: 7 }, () => [0, 0, 1, 1])]) assert.equal(lookOf({ cover: b }), null);
  assert.ok(HANDOFF.includes("cover 0 50 20 100"));
  const shots = async (body: string) => shotsNow(await (await filled(`# Opening\n\n${body}`)).f.now());
  const [one, title, both] = await shots(`${line}\n[clip: One ${clip(1, C)}\n\n[title: THE DAY OFF | 3 seconds]\n\n${line} So it goes.\n[clip: Two ${clip(2, C)}\n[then: Three ${clip(3)}`);
  assert.equal((one.over!.match(/fill="#77777C"/g) ?? []).length, 2);
  assert.match(one.over!, /x="0\.0" y="270\.0" width="192\.0" height="270\.0"/);
  assert.equal(one.clip!.view!.push, 0, "the bar is still, so what it covers is too");
  assert.equal(title.mix, undefined);
  assert.equal(title.clip ?? null, null);
  assert.equal(both.montage!.cuts[0].view!.push, 0);
  assert.deepEqual((filmRenderPlan([both]).cuts[0] as unknown as { push: { cuts: Array<{ cover?: unknown }> } }).push.cuts.map((c) => Boolean(c.cover)), [true, false]);
  const T = "\n\n[title: THE DAY OFF | 3 seconds]\n\n";
  const [, up] = await shots(`${line}\n[clip: One ${clip(1, C)}${T}${line} So it goes.\n[clip: Two ${clip(2)}`);
  assert.ok(up.clip && !up.mix, "it cuts to the title: dissolving would show what was covered");
  for (const how of [C, " | slow 50"]) assert.equal((await shots(`[title: THE DAY OFF | 3 seconds]\n\n${line}\n[clip: One ${clip(1, how)}`))[0].clip ?? null, null, how);
  const [, t2] = await shots(`${line}\n[clip: Two ${clip(2)}\n[then: One ${clip(1, C)}\n\n[title: THE DAY OFF | 3 seconds]\n\n${line} So it goes.\n[clip: Three ${clip(3)}`);
  assert.ok(t2.clip, "the title is over the clip after it, which has nothing covered");
  assert.equal(t2.mix, undefined);
});

test("a clip starts on a part of a second when it says so, all the way to where it plays from", async () => {
  const at = (t: string) => cuesIn(`"So we go."\n[clip: Him | ${url(1)} | ${t} | A | public domain | own sound]`);
  const cue = at("5:27.2-6:34").parts[0].cues[0];
  assert.deepEqual([cue.link!.atS, cue.link!.tillS, cue.secs], [327.2, 394, 67], "the shot is whole seconds, and never short of its words");
  assert.deepEqual([at("1:02-1:09").parts[0].cues[0].link!.atS, at("1:02-1:09").parts[0].cues[0].secs], [62, 7]);
  assert.match(at("1:60-2:09").problems.join(" "), /isn’t one/);
  assert.equal(at("0:59.9-1:09").problems.length, 0);
  assert.equal(tenths(327.2), "5:27.2");
  assert.equal(tenths(62), "1:02");
  assert.throws(() => parseSectionRule({ kind: "link", section: "s1", block: 0, text: "t", link: { url: url(1), atS: -1 } }, "r", true, 3), /atS/);
  assert.throws(() => parseSectionRule({ kind: "link", section: "s1", block: 0, text: "t", link: { url: url(1), atS: 5.2, tillS: 5.1 } }, "r", true, 3), /tillS/);
  const { f, raw } = await filled(`# Opening\n\nHe went there and he came back.\n[clip: Him | ${url(1)} | 5:27.2-5:34 | A | public domain]`), j = raw.prepare("SELECT at_s, from_s FROM home_fetch_jobs").get() as { at_s: number; from_s: number };
  assert.equal(j.at_s, 327.2);
  assert.ok(Math.abs(shotsNow(await f.now())[0].clip!.fromS - (327.2 - j.from_s)) < 0.002);
  assert.equal(wantedOf((await f.now()).film, (await f.now()).finds, (await f.now()).clips).length, 0, "and it is never asked for twice");
});

test("a clip that is heard, told to a part of a second, is heard for exactly that long", async () => {
  const at = (t: string) => `# Opening\n\n"For that day off."\n[clip: Him | ${url(1)} | ${t} | A | public domain | own sound]\n\nAnd he meant it.\n[clip: Two | ${url(2)} | 2:00-2:09 | B | public domain]`;
  const heardOf = async (t: string, quiet: string | null) => { const { raw, f } = await filled(at(t)); raw.prepare("UPDATE film_clips SET own_sound = 1, quiet = ? WHERE from_url = ?").run(quiet, url(1)); return shotsNow(await f.now())[0]; };
  assert.equal(cuesIn(at("1:18-1:31").split("\n\n")[1]).parts[0].cues[0].link!.look, undefined);
  for (const quiet of [null, "[]", "[[5,5.4],[16.2,16.5]]"]) {
    const s = await heardOf("1:18-1:31.5", quiet);
    assert.deepEqual(s.heard, { from: 0, to: 13.44, come: 0.06, go: 0.06 }, String(quiet));
    assert.deepEqual([s.lead, s.tail, "stop" in s.clip!, "quiet" in s.clip!], [undefined, undefined, false, false]);
    assert.equal(s.dur - (s.breath ?? 0), 14);
  }
  assert.notDeepEqual((await heardOf("1:18-1:31", "[[5,5.4],[16.2,16.5]]")).heard, { from: 0, to: 12.94, come: 0.06, go: 0.06 }, "one in whole seconds still looks for the gap");
  assert.deepEqual(lookOf({ stop: 3.5 }), { stop: 3.5 });
  for (const stop of [0, -1, "3", NaN]) assert.equal(lookOf({ stop }), null);
});
