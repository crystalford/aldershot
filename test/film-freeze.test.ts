/**
 * STOPPED WHERE HE HAD GOT TO (decision 108).
 *
 * Acceptance in the person's terms: [freeze] under what I say stops the clip
 * before it on its last frame, the colour goes out of it and it moves in on
 * him while I talk; the next clip of him brings him back; it is written back
 * in the script as the one word, and nothing new has to be found for it.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { cuesIn } from "../src/film-cues.ts";
import { addFilmClip } from "../src/film-clips.ts";
import { FREEZE_PUSH, playerShots } from "../src/film-player.ts";
import { filmRenderPlan } from "../src/film-render.ts";
import { ScriptError, scriptToFilm } from "../src/film-script.ts";
import { createFilmFromScript, filmNow, getFilmPlan, setClipMark } from "../src/film-store.ts";
import { seeSwap, swapIn } from "../src/film-swap-store.ts";
import { filmScript } from "../src/film-write.ts";
import { FETCHED_TERMS, wantedOf } from "../src/home-fetch.ts";
import { swapSame } from "../src/ui/pages/film-swap.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

const v = (id: string) => `https://www.youtube.com/watch?v=${id.padEnd(11, "0")}`;
const SCRIPT = `# The counter

"The whole counter is empty."
[clip: A man at a counter | ${v("counter")} | 1:02.25-1:06.4 | A channel | fair dealing, to check | crop 0 7 78 80 | own sound]

He is telling the truth about that much.
[freeze]

"Nobody said a word to me."
[clip: The man again | ${v("counter")} | 1:20-1:24 | A channel | fair dealing, to check | own sound]

Three people had, and he had walked away from every one of them.
[freeze]
[then: The street | ${v("street")} | 0:05-0:08]`;

async function film(script = SCRIPT) {
  const raw = new DatabaseSync(":memory:");
  realSchema(raw);
  raw.exec("PRAGMA foreign_keys = OFF");
  const db = fakeD1(raw) as unknown as D1Database, id = await createFilmFromScript(db, "u1", { title: "Counter", script });
  const now = async () => filmNow(db, id, (await getFilmPlan(db, id))!);
  /* One file a video, as a stretch already here is used again (src/home-arriving.ts, tidyList). */
  const comeIn = async (key: (url: string) => string = (url) => (url.includes("counter") ? "counter.mp4" : "street.mp4")) => {
    const n = await now();
    for (const w of wantedOf(n.film, n.finds, n.clips)) {
      await addFilmClip(db, { projectId: id, ref: w.ref, key: key(w.find.url), mime: "video/mp4", durMs: 120_000, startMs: w.find.startS * 1000, stock: { credit: "x", url: w.find.url, licence: FETCHED_TERMS, note: "" }, ...(w.cut !== undefined ? { cut: w.cut } : {}), ...(w.find.crop ? { crop: w.find.crop } : {}), ...(w.find.look ? { look: w.find.look } : {}) });
      if (w.spoken) raw.prepare("UPDATE film_clips SET own_sound = 1 WHERE project_id = ? AND section = ? AND block = ?").run(id, w.ref.section, w.ref.i);
    }
  };
  const shots = async () => { const n = await now(); return playerShots(n.film, n, n.wide).filter((s) => s.section); };
  return { raw, db, id, now, comeIn, shots };
}

test("[freeze] is the clip before it, from where that ends, and a word in brackets of anybody else's is left in the words", () => {
  const { links } = scriptToFilm({ title: "t", script: SCRIPT });
  assert.deepEqual(links[1].link, { url: v("counter"), atS: 66.4, tillS: 66.9, who: "A channel", terms: "fair dealing, to check", crop: [0, 0.07, 0.78, 0.8], look: { freeze: true } });
  assert.deepEqual([links[3].link.atS, links[3].link.then?.length], [84, 1], "and what it cuts away to is after it");
  const [p] = cuesIn("He went on [laughs] about it. [freeze]").parts;
  assert.equal(p.words, "He went on [laughs] about it.");
  assert.throws(() => scriptToFilm({ title: "t", script: "# A\n\nHe stops.\n[freeze]" }), (e) => e instanceof ScriptError && /no clip before it/.test(e.message));
  assert.throws(() => scriptToFilm({ title: "t", script: `# A\n\n"Him."\n[clip: Him | ${v("a")} | 0:01-0:03 | own sound]\n\n# B\n\nHe stops.\n[freeze]` }), /no clip before it in its section/);
  assert.throws(() => scriptToFilm({ title: "t", script: `"Him."\n[clip: Him | ${v("a")} | 0:01-0:03 | own sound | freeze]` }), /stopped and heard/);
});

test("ACCEPTANCE: he stops on the frame he had got to, in the same framing, moves in and loses his colour; the next clip brings him back", async () => {
  const f = await film(), n = await f.now(), want = wantedOf(n.film, n.finds, n.clips);
  assert.equal(want.find((w) => w.ref.i === 1)!.shotS, 0.5, "a moment of it is all that is asked for, and it is in the file that is coming");
  await f.comeIn();
  const [heard, still, back, both] = await f.shots();
  assert.equal(still.look, "clip");
  assert.ok(Math.abs(still.clip!.fromS - (heard.clip!.fromS + heard.dur - 1 / 30)) < 0.002, JSON.stringify([heard.clip, heard.dur, still.clip]));
  assert.ok(still.clip!.tillS! - still.clip!.fromS < 0.1, "held");
  assert.deepEqual([still.clip!.view!.box, still.clip!.view!.push], [heard.clip!.view!.box, FREEZE_PUSH]);
  assert.ok(still.clip!.view!.drain! > 0 && still.clip!.view!.drain! < 1);
  assert.equal(still.mix, undefined, "he doesn't go on moving into it");
  assert.equal(still.clip!.sound, false);
  assert.equal(back.clip!.view?.drain, undefined);
  const [cut, away] = both.montage!.cuts;
  assert.ok(Math.abs(cut.from! - (back.clip!.fromS + back.dur - 1 / 30)) < 0.002 && cut.till! - cut.from! < 0.1 && cut.view!.drain, JSON.stringify(cut));
  assert.equal(away.view?.drain, undefined);
  assert.equal(both.mix, undefined);
});

test("where the clip before it is another file, it stops where it was told to start", async () => {
  const f = await film();
  let k = 0;
  await f.comeIn(() => `${k++}.mp4`);
  const still = (await f.shots())[1];
  assert.deepEqual([still.clip!.fromS, still.clip!.tillS], [66.4, 66.46]);
});

test("two lines over the same stopped picture: it goes on from where it was, its colour already gone, and in the framing he was last seen in", async () => {
  const f = await film(SCRIPT.replace("about that much.\n[freeze]", "about that much.\n[freeze]\n\nIt is the last thing he is right about for a while.\n[freeze]"));
  await f.comeIn();
  f.raw.prepare("UPDATE film_clips SET crop = '[0.1,0.1,0.9,0.9]' WHERE block = 0").run();
  const [heard, one, two] = await f.shots();
  assert.deepEqual((await f.now()).rules.filter((r) => r.kind === "link" && [1, 2].includes(r.block!)).map((r) => r.link!.atS), [66.4, 66.4]);
  assert.deepEqual(one.clip!.view!.box, heard.clip!.view!.box);
  assert.deepEqual(heard.clip!.view!.box, [0.1, 0.1, 0.9, 0.9]);
  assert.ok(two.clip!.fromS - one.clip!.fromS < 0.1 && two.clip!.view!.drain! < 0.01 && two.clip!.view!.box[0] > 0.1, JSON.stringify([one.clip, two.clip]));
});

test("it is written back as the one word, and sent back it changes nothing; moved, it is of the clip it now follows", async () => {
  const f = await film();
  const same = async () => { const t = filmScript(await f.now()); assert.equal(t, SCRIPT); const s = (await seeSwap(f.db, f.id, t, "Counter"))!; assert.ok(swapSame(s) && !s.changes); };
  await same();
  await f.comeIn();
  await same();
  await swapIn(f.db, f.id, SCRIPT.replace("1:02.25-1:06.4", "1:02.25-1:05.1"), "Counter", Date.now() + 50);
  const l = (await f.now()).rules.filter((r) => r.on && r.kind === "link" && r.block === 1).at(-1)!.link!;
  assert.equal(l.atS, 65.1);
});

test("the file holds it, moves in on it and takes the colour out as the player does", async () => {
  const f = await film();
  await f.comeIn();
  const plan = filmRenderPlan(await f.shots()) as unknown as { cuts: Array<{ clip?: { from: number; till?: number; view?: { drain?: number } }; montageClips?: { pieces: Array<{ till?: number; view?: { drain?: number } } | null> } }> };
  const held = plan.cuts.filter((c) => c.clip?.view?.drain);
  assert.equal(held.length, 1);
  assert.ok(held[0].clip!.till! - held[0].clip!.from < 0.1);
  assert.equal(plan.cuts.flatMap((c) => c.montageClips?.pieces ?? []).filter((p) => p?.view?.drain && p.till).length, 1);
  const enc = readFileSync("container/render.mjs", "utf8"), page = readFileSync("src/ui/pages/film-player.ts", "utf8");
  assert.match(enc, /saturation='1-0\.88\*/);
  assert.match(page, /1 - 0\.88 \* e/);
});

test("a freeze is let go from the shot's page, and put back, and the script says which", async () => {
  const f = await film();
  await f.comeIn();
  const plan = (await getFilmPlan(f.db, f.id))!, ref = { section: "s1", i: 1 };
  assert.equal(await setClipMark(f.db, f.id, plan, ref, "freeze", false, Date.now() + 50), true);
  assert.equal((await f.shots())[1].clip!.view?.drain, undefined);
  assert.match(filmScript(await f.now()), /that much\.\n\[clip: [^\n]*1:06\.4-1:06\.9[^\n]*\]/);
  assert.equal(await setClipMark(f.db, f.id, plan, ref, "freeze", true, Date.now() + 99), true);
  assert.ok((await f.shots())[1].clip!.view?.drain);
  assert.equal(filmScript(await f.now()), SCRIPT);
  assert.equal(await setClipMark(f.db, f.id, plan, { section: "s1", i: 0 }, "freeze", true), false, "not one that is heard");
});
