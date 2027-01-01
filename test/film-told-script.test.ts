/**
 * EVERY MOVE FROM THE SCRIPT (decision 153).
 *
 * Acceptance in the person's terms: what I can press on a shot's page I can
 * write under its line; what the film has is in the script I read back; and
 * changing something else in that script leaves it exactly as I set it.
 */
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { addFilmClip } from "../src/film-clips.ts";
import { asksIn } from "../src/film-finish.ts";
import { pictureLints } from "../src/film-picture-lints.ts";
import { playerShots } from "../src/film-player.ts";
import { RAMP_LEAST_S } from "../src/film-ramp.ts";
import { scriptToFilm } from "../src/film-script.ts";
import { addToFilm, createFilmFromScript, editShot, filmNow, getFilmPlan } from "../src/film-store.ts";
import { seeSwap, swapIn } from "../src/film-swap-store.ts";
import { toldIn, toldSaid } from "../src/film-told.ts";
import { undoAll } from "../src/film-watch-store.ts";
import { getWide } from "../src/film-wide.ts";
import { filmScript } from "../src/film-write.ts";
import { applyEdits, CANT, type Edit } from "../src/film-edit.ts";
import { filmChanges, watchFilm } from "../src/film-watch.ts";
import { swapSays } from "../src/connect-tools.ts";
import { wantedOf } from "../src/home-fetch.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

const V = "https://www.youtube.com/watch?v=vote0000000", W = "https://www.youtube.com/watch?v=vote0000001";
const THREE = `They opened the first one early in the spring, and then a second in the summer, and then the third one that same winter.\n[clip: One | ${V} | 0:10-0:12 | A | free]\n[then: Two | ${W} | 0:40-0:42 | B | free]\n[then: Three | ${V} | 0:50-0:52 | A | free]`;
async function film(body: string) {
  const raw = new DatabaseSync(":memory:");
  realSchema(raw);
  raw.exec("PRAGMA foreign_keys = OFF");
  const db = fakeD1(raw) as unknown as D1Database, id = await createFilmFromScript(db, "u1", { title: "T", script: `# One\n\n${body}` });
  const now = async () => filmNow(db, id, (await getFilmPlan(db, id))!), script = async () => filmScript(await now());
  return { raw, db, id, now, script, blocks: async () => (await now()).film.sections.flatMap((s) => s.blocks), shots: async () => { const x = await now(); return playerShots(x.film, x, x.wide).filter((s) => s.section); } };
}
const fetched = async (f: Awaited<ReturnType<typeof film>>): Promise<void> => {
  const n = await f.now();
  for (const w of wantedOf(n.film, n.finds, n.clips)) await addFilmClip(f.db, { projectId: f.id, ref: w.ref, key: "a.mp4", mime: "video/mp4", durMs: 60_000, startMs: 10_000, stock: { credit: "A", url: w.find.url, licence: "free", note: "" }, ...(w.cut !== undefined ? { cut: w.cut } : {}) } as Parameters<typeof addFilmClip>[1]);
};

test("ACCEPTANCE: a line is told with words that move, a clock or a montage because its script says so", async () => {
  const f = await film(`Nobody had checked.\n[clip: The door | ${V} | 0:20-0:24 | A | free]\n[words that move]\n\nFive months later somebody asked.\n[speed ramp: five months | from 2023-11-14]\n\n${THREE}\n[montage: on the music | counting down]`);
  const [a, b, c] = await f.blocks();
  assert.equal(a.device, "kinetic");
  assert.equal(b.device, "ramp");
  assert.equal(b.ramp!.from, Date.UTC(2023, 10, 14));
  assert.equal(Math.round(b.ramp!.span / 86400), 152);
  assert.ok(b.dur >= RAMP_LEAST_S, "the clock has the room the shot's page gives it");
  assert.deepEqual([c.device, c.montage], ["montage", { count: true, music: true }]);
  await fetched(f);
  const s = await f.shots();
  assert.equal(s[0].kinetic, true);
  assert.equal(s[1].ramp?.label, "5 months");
  assert.equal(s[2].montage?.cuts.length, 3);
  assert.equal((s[2].montage as { count?: boolean }).count, true);
});

test("a montage asked for gives each clip the same time, where clips under a line go by its phrases", async () => {
  const f = await film(THREE), g = await film(`${THREE}\n[montage]`);
  await fetched(f); await fetched(g);
  assert.ok((await f.shots())[0].montage?.edges, "by its phrases");
  assert.equal((await g.shots())[0].montage?.edges, undefined, "an equal share each");
});

test("ACCEPTANCE: the script I read back says it, and putting that in again changes nothing", async () => {
  const f = await film(`Nobody had checked.\n[words that move]\n\nFive months later somebody asked.\n[speed ramp: five months | from 2023-11-14]\n\n${THREE}\n[montage: torn | beeps]`), t = await f.script();
  for (const c of ["[words that move]", "[speed ramp: 5 months | from 2023-11-14]", "[montage: torn | beeps]"]) assert.ok(t.includes(c), c);
  const seen = (await seeSwap(f.db, f.id, t, "T"))!;
  assert.equal(seen.changes, false);
  assert.ok(seen.sections.every((s) => s.whole));
});

test("a stretch set on the shot's page is the one that stays when something else in the script changes", async () => {
  const f = await film("It took them a long time to ask.\n\nThen they did.");
  await editShot(f.db, f.id, (await getFilmPlan(f.db, f.id))!, { section: "s1", i: 0 }, { device: "ramp", rampSpan: "158 days" });
  assert.equal((await f.blocks())[0].ramp!.span, 158 * 86400);
  const t = await f.script();
  assert.ok(t.includes("[speed ramp: 5 months]"));
  await swapIn(f.db, f.id, t.replace("Then they did.", "Then, one morning, they did."), "T", Date.now() + 10, true);
  assert.equal((await f.blocks())[0].ramp!.span, 158 * 86400, "not the 152 days that “5 months” reads as");
});

test("one taken out of the script is taken off, one put in comes on, and the chat is told of both first", async () => {
  const f = await film("Nobody had checked.\n[words that move]\n\nNobody had even asked them."), t = (await f.script()).replace("\n[words that move]", "").replace("asked them.", "asked them.\n[words that move]");
  const seen = (await seeSwap(f.db, f.id, t, "T"))!, says = swapSays(seen);
  assert.equal(seen.changes, true, "there is something to put in, though no line or clip is different");
  assert.match(says, /“Nobody had checked\.” is held, as planned\./);
  assert.match(says, /“Nobody had even asked them\.” is told with words that move\./);
  await swapIn(f.db, f.id, t, "T", Date.now() + 10, true);
  assert.deepEqual((await f.blocks()).map((b) => b.device ?? "held"), ["held", "kinetic"]);
});

test("a part added to a film brings how it is told, on the shot it was written under", async () => {
  const f = await film("Nobody had checked.");
  await addToFilm(f.db, f.id, "# Two\n\nAnd nobody did.\n[words that move]");
  const b = await f.blocks();
  assert.equal(b.find((x) => x.sound.text === "And nobody did.")!.device, "kinetic");
  assert.equal(b.filter((x) => x.device).length, 1);
});

test("what can't be read is said, with what to write instead", () => {
  const bad = (t: string): string => { try { scriptToFilm({ title: "T", script: `# T\n\n${t}` }); } catch (e) { return (e as Error).message; } return ""; };
  assert.match(bad("Later.\n[speed ramp: a while]"), /needs the stretch of time/);
  assert.match(bad("Later.\n[speed ramp: five months | from March]"), /from 2023-11-14/);
  assert.match(bad("Later.\n[montage: sparkles]"), /can’t have “sparkles”.*on the music, counting down, torn or beeps/);
  assert.match(bad("Later.\n[words that move]\n[montage]"), /told one way/);
  assert.match(bad(`"I did it."\n[clip: Him | ${V} | 0:10-0:12 | A | free | own sound]\n[words that move]`), /a line you say yourself/);
  assert.match(bad("[words that move]\n\nLater."), /no shot above it/);
});

test("a cue and what it is read as say each other", () => {
  for (const [n, b, said] of [["words that move", undefined, "[words that move]"], ["montage", undefined, "[montage]"], ["montage", "beeps, torn, countdown, to the beat", "[montage: on the music | counting down | torn | beeps]"], ["speed ramp", "eleven days", "[speed ramp: 11 days]"]] as const) {
    const t = toldIn(n, b);
    assert.ok(typeof t !== "string", String(t));
    assert.equal(toldSaid(t), said);
  }
});

test("the whole film loops because its script says so, and says so back", async () => {
  const f = await film("Nobody had checked."), t = "[loop the film]\n\n# One\n\nNobody had checked.";
  assert.equal(asksIn(t).loop, true);
  assert.equal(asksIn("[end by running back into the start]\n\nA line.").loop, true);
  assert.equal(asksIn("A line about how they loop the video.").loop, undefined);
  assert.deepEqual((await seeSwap(f.db, f.id, t, "T"))!.film, ["The video ends by running back into its start."]);
  await swapIn(f.db, f.id, t, "T", Date.now() + 10, true);
  const w = await getWide(f.db, f.id);
  assert.equal(w.loop, true);
  const whole = { ...(await f.now()), wide: w };
  assert.match(filmScript(whole), /^\[loop the video\]\n\n/);
  /* And undone with the rest of what a change did. */
  const was = { ...watchFilm(whole), asks: [] };
  assert.equal(await undoAll(f.db, { id: f.id, title: "T" } as Parameters<typeof undoAll>[1], was, Date.now() + 20), true);
  assert.equal((await getWide(f.db, f.id)).loop ?? false, false);
});

test("a montage with one clip, and a clock over a playing clip, are pointed out", async () => {
  const f = await film(`One of them opened that year.\n[clip: One | ${V} | 0:10-0:14 | A | free]\n[montage]\n\nFive months later.\n[clip: Two | ${W} | 0:10-0:14 | A | free]\n[speed ramp: five months]`), bad = async () => pictureLints(await f.shots()).filter((x) => x.kind === "untold").map((x) => x.text);
  assert.deepEqual(await bad(), [], "not while the clips are still on their way");
  await fetched(f);
  assert.match((await bad()).join("\n"), /1 montage has one clip[\s\S]*1 speed ramp is on a shot with a clip playing/);
});

test("asked for in words, each goes on the shot it can go on, takes the place of another, and comes off by name", async () => {
  const f = await film(`Nobody had checked.\n\n${THREE}\n\n"I did."\n[clip: Him | ${V} | 0:10-0:12 | A | free | own sound]`), w = watchFilm(await f.now());
  const on = (e: Omit<Edit, "shot">, shot: number, from = w) => applyEdits(from, [{ shot, ...e }]);
  const words = on({ do: "words_that_move" }, 1), clock = on({ do: "speed_ramp", text: "five months" }, 1), cuts = on({ do: "montage" }, 2);
  assert.ok(words.script.includes("Nobody had checked.\n[words that move]"));
  assert.ok(clock.script.includes("Nobody had checked.\n[speed ramp: five months]"));
  assert.match(cuts.script, /\[then: Three[^\]]*\]\n\[montage\]/);
  const why = (a: { cant: Array<{ why: string }> }) => a.cant.map((c) => c.why);
  assert.deepEqual([why(on({ do: "words_that_move" }, 3)), why(on({ do: "speed_ramp", text: "five months" }, 2)), why(on({ do: "speed_ramp", text: "a while" }, 1)), why(on({ do: "montage" }, 1))], [[CANT.yours], [CANT.still], [CANT.stretch], [CANT.two]]);
  await swapIn(f.db, f.id, words.script, "T", Date.now() + 10, true);
  const now = watchFilm(await f.now()), other = on({ do: "speed_ramp", text: "five months" }, 1, now);
  assert.ok(other.script.includes("[speed ramp: five months]") && !other.script.includes("[words that move]"));
  assert.ok(!on({ do: "undo_move", text: "words that move" }, 1, now).script.includes("[words that move]"));
  assert.deepEqual(filmChanges(w, now, 12).steps.map((x) => x.says), ["The words move as they are said"]);
});
