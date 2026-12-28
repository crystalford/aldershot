/**
 * A LINE CUT IN (decision 116).
 *
 * Acceptance in the person's terms: [cut in: …] under what I say puts
 * somebody else's line straight after it, with its own sound; there is next to
 * no gap either side of it, no music under it, and nobody of theirs still on
 * screen as I go on; and what I say after it is still mine.
 */
import assert from "node:assert/strict";
import { filmRenderPlan } from "../src/film-render.ts";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { cutFor, type QuoteHeard } from "../src/clip-words.ts";
import { addFilmClip, clipOf, setWordCut } from "../src/film-clips.ts";
import { cuesIn } from "../src/film-cues.ts";
import { musicLevel } from "../src/film-music.ts";
import { playerShots, type PlayShot } from "../src/film-player.ts";
import { createFilmFromScript, filmNow, getFilmPlan, setClipMark } from "../src/film-store.ts";
import { seeSwap } from "../src/film-swap-store.ts";
import { toFind } from "../src/film-words.ts";
import { filmScript } from "../src/film-write.ts";
import { setWide } from "../src/film-wide.ts";
import { wantedOf } from "../src/home-fetch.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

const v = (id: string) => `https://www.youtube.com/watch?v=${id.padEnd(11, "0")}`;
const SCRIPT = `# The list

He told the whole chat he has never been wrong about anything.
[clip: Him at the desk | ${v("desk")} | 0:10-0:15 | A | free]
[cut in: "I'll allow it." | ${v("sitcom")} | 0:03-0:04.5 | A sitcom | fair dealing, to check]
Anyway, here is the list of times that he was.
[clip: The list | ${v("list")} | 0:05-0:10 | B | free]`;

async function film(script = SCRIPT) {
  const raw = new DatabaseSync(":memory:");
  realSchema(raw);
  raw.exec("PRAGMA foreign_keys = OFF");
  const db = fakeD1(raw) as unknown as D1Database, id = await createFilmFromScript(db, "u1", { title: "The list", script });
  const now = async () => filmNow(db, id, (await getFilmPlan(db, id))!), n = await now();
  for (const w of wantedOf(n.film, n.finds, n.clips)) {
    await addFilmClip(db, { projectId: id, ref: w.ref, key: `${w.ref.i}.mp4`, mime: "video/mp4", durMs: 60_000, startMs: w.find.startS * 1000, stock: { credit: w.find.channel ?? "", url: w.find.url, licence: "free", note: "" }, ...(w.find.look ? { look: w.find.look } : {}) });
    if (w.spoken) raw.prepare("UPDATE film_clips SET own_sound = 1, quiet = '[]' WHERE project_id = ? AND section = ? AND block = ?").run(id, w.ref.section, w.ref.i);
  }
  return { db, id, now, shots: async (): Promise<PlayShot[]> => { const x = await now(); return playerShots(x.film, x, x.wide).filter((s) => s.section); } };
}

test("ACCEPTANCE: it is a shot of its own between two of mine, heard, tight on both sides, with the music out and nothing carried over", async () => {
  const f = await film(), [mine, theirs, after] = await f.shots();
  assert.deepEqual([mine, theirs, after].map((s) => [s.sound.mode, s.sound.text]), [["vo", "He told the whole chat he has never been wrong about anything."], ["sync", ""], ["vo", "Anyway, here is the list of times that he was."]]);
  assert.ok(theirs.clip?.sound && theirs.clip.cutin);
  assert.equal(theirs.dur, 1.6, "a second and a half, and a tenth to turn round in");
  const plan = (await f.now()).film.sections[0].blocks;
  assert.equal(plan[0].breath, 0.05, "it lands on the last word");
  assert.equal(musicLevel(theirs), 0);
  assert.ok(musicLevel(mine) > 0);
  assert.ok(!after.mix && !theirs.tail && !theirs.lead && !mine.tail, "nobody of theirs is still there as I go on");
  assert.deepEqual(theirs.clip!.view?.box, [0, 0, 1, 1], "and it fills the screen");
  /* The same clip as a plain one: it stays on as the next line starts, and has room round it. */
  const g = await film(SCRIPT.replace("[cut in: \"I'll allow it.\"", "\n\n\"I'll allow it.\"\n[clip: A sitcom").replace("fair dealing, to check]\n", "fair dealing, to check | own sound]\n\n")), plain = await g.shots();
  assert.ok(plain[2].mix?.hold && plain[1].dur > theirs.dur && (await g.now()).film.sections[0].blocks[0].breath! > 0.3);
});

test("given a whole short copy to find it in, it is on for the line and not for the copy", async () => {
  const f = await film(SCRIPT.replace("0:03-0:04.5", "0:00-0:20")), x = await f.now(), c = clipOf(x.clips, { section: x.film.sections[0].id, i: 1 })!;
  const before = (await f.shots())[1].dur;
  await setWordCut(f.db, f.id, c.id, { key: toFind(x.film, x.clips)[0].key, from: c.fromMs, stop: null, at: Date.now(), in: 6.2, out: 7.3 });
  const after = (await f.shots())[1];
  assert.ok(before > 15 && Math.abs(after.dur - 1.2) < 0.02 && after.clip!.fromS === 6.2, `${before} then ${after.dur}`);
});

test("its credit is at the end, where there is time to read it, and its line is captioned with mine", async () => {
  const f = await film();
  await setWide(f.db, f.id, "captions", true);
  const x = await f.now(), all = playerShots(x.film, x, x.wide), [mine, theirs] = all;
  assert.ok(mine.credit && theirs.credit === null);
  assert.ok(all.at(-1)!.roll?.some((c) => c.includes("A sitcom")), JSON.stringify(all.at(-1)!.roll));
  assert.deepEqual([theirs.captions, theirs.sound.text], [true, "I'll allow it."]);
  const said = filmRenderPlan([theirs], {}, undefined);
  assert.ok(said.captions!.length > 0 && !JSON.stringify(said.cuts).includes("italic"), "and not written on the picture as somebody's words as well");
});

test("the script the film writes has it as it was put, and changes nothing", async () => {
  const f = await film(), text = filmScript(await f.now());
  assert.match(text, /\[cut in: "I'll allow it\." \| https:\S+ \| 0:03-0:04\.5 \| A sitcom \| fair dealing, to check\]/);
  assert.equal((await seeSwap(f.db, f.id, text, "The list"))!.changes, false, text);
});

test("the button makes a heard clip one, and back, and the script says which", async () => {
  const f = await film(), plan = (await getFilmPlan(f.db, f.id))!, ref = { section: plan.sections[0].id, i: 1 };
  assert.equal(await setClipMark(f.db, f.id, plan, ref, "cutin", false, Date.now() + 50), true);
  assert.ok(!(await f.shots())[1].clip!.cutin);
  assert.match(filmScript(await f.now()), /"I'll allow it\."\n\[clip: .*own sound\]/);
  assert.equal(await setClipMark(f.db, f.id, plan, ref, "cutin", true, Date.now() + 99), true);
  assert.ok((await f.shots())[1].clip!.cutin);
  assert.equal(await setClipMark(f.db, f.id, plan, { ...ref, i: 0 }, "cutin", true), false, "not one nobody hears");
});

test("its words are looked for in it, and room somebody left before them isn't kept", async () => {
  const f = await film(), n = await f.now();
  assert.deepEqual(toFind(n.film, n.clips).map((t) => t.words), [["i'll", "allow", "it"]]);
  assert.ok(clipOf(n.clips, { section: n.film.sections[0].id, i: 1 })!.look?.cutin);
  const h: QuoteHeard = { words: [[2, 2.3, 0.9], [2.4, 2.6, 0.9], [2.7, 3, 0.9]], before: 0.5, after: 6, levels: Array(800).fill(-50) }, w = ["i'll", "allow", "it"];
  assert.equal(cutFor(h, w, { in: 1.6, out: 3.6 })!.in, 1.6);
  const c = cutFor(h, w, { in: 1.6, out: 3.6 }, true)!;
  assert.ok(c.in! > 1.8 && c.out! < 3.3, JSON.stringify(c));
});

test("one that can't be is told why", () => {
  const p = (t: string) => cuesIn(t).problems.join(" ");
  assert.match(p('Said. [cut in: "No."]'), /has no link to the clip/);
  assert.match(p(`Said. [cut in: ${v("a")} | 0:01-0:02]`), /doesn’t say the line/);
  assert.deepEqual(cuesIn(`Before it. [cut in: “No.” | ${v("a")} | 0:01-0:02] After it.`).parts.map((x) => x.words), ["Before it.", "No.", "After it."]);
});
