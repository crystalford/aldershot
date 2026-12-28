/**
 * TAKING A SHOT OUT, AND A NOTE ON ONE (decision 131).
 *
 * Acceptance in the person's terms: one press and the shot is gone from the
 * film, with nothing else changed; one more and it is back with everything
 * that was on it. A note is where I left it, on the page, in the storyboard
 * and in the script I take to a chat, and never on the film.
 */
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { addFilmClip, clipOf } from "../src/film-clips.ts";
import { changeOver, takeShotOut } from "../src/film-over-change.ts";
import { playerShots } from "../src/film-player.ts";
import { filmRenderPlan } from "../src/film-render.ts";
import { createFilmFromScript, filmNow, getFilmPlan } from "../src/film-store.ts";
import { putBack, seeSwap, swapIn } from "../src/film-swap-store.ts";
import { filmScript } from "../src/film-write.ts";
import { card as boardCard } from "../src/ui/pages/film-board.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

const V = "https://www.youtube.com/watch?v=him00000000", SCRIPT = `# One\n\nThe first thing he did was lock the door.\n\nThe second thing was to turn off the lights.\n[note: Is this true? Check the log.]\n\nThen he sat down.\n\n# Two\n\nNobody came until morning.`;
async function film(script = SCRIPT) {
  const raw = new DatabaseSync(":memory:");
  realSchema(raw);
  raw.exec("PRAGMA foreign_keys = OFF");
  const db = fakeD1(raw) as unknown as D1Database, id = await createFilmFromScript(db, "u1", { title: "Locked", script }), now = async () => filmNow(db, id, (await getFilmPlan(db, id))!);
  const lines = async () => (await now()).film.sections.flatMap((s) => s.blocks.map((b) => b.sound.text)), out = async (section: string, i: number) => takeShotOut(db, { id, title: "Locked" }, (await getFilmPlan(db, id))!, { section, i });
  return { db, id, now, lines, out };
}

test("ACCEPTANCE: out it comes, nothing else moves, the page goes to what is there now, and it goes back with its clip on it", async () => {
  const f = await film(), was = await f.lines();
  await addFilmClip(f.db, { projectId: f.id, ref: { section: "s1", i: 1 }, key: "him.mp4", mime: "video/mp4", durMs: 60_000, stock: { credit: "A", url: V, licence: "free", note: "" } });
  const went = await f.out("s1", 1);
  assert.ok("id" in went);
  assert.deepEqual(await f.lines(), was.filter((_, k) => k !== 1));
  assert.equal((await f.now()).film.sections.flatMap((s) => s.blocks.map((b, i) => [`${s.id}:${i}`, b.sound.text])).find(([at]) => at === went.at)![1], "Then he sat down.");
  assert.equal(await putBack(f.db, f.id, went.id), true);
  assert.deepEqual(await f.lines(), was);
  assert.equal(clipOf((await f.now()).clips, { section: "s1", i: 1 })?.key, "him.mp4");
});

test("the last shot goes to the one before it, the only shot of a section takes the section, and the film's only shot stays", async () => {
  const f = await film(), went = await f.out("s2", 0);
  assert.ok("id" in went);
  assert.equal((await f.now()).film.sections.length, 1);
  assert.equal((await f.now()).film.sections[0].blocks[Number(went.at.split(":")[1])].sound.text, "Then he sat down.");
  const g = await film("# One\n\nOnly this.");
  assert.deepEqual(await g.out("s1", 0), { at: "s1:0", why: "only" });
  assert.deepEqual(await g.lines(), ["Only this."]);
});

test("a shot the next one is made from says so, and nothing is changed", async () => {
  const f = await film(`# One\n\nHe stood in the doorway.\n[clip: Him | ${V} | 0:10-0:14 | A | free]\n\nThat was him.\n[freeze]`), was = filmScript(await f.now());
  assert.deepEqual(await f.out("s1", 0), { at: "s1:0", why: "next" });
  assert.equal(filmScript(await f.now()), was);
  assert.ok("id" in (await f.out("s1", 1)));
});

test("ACCEPTANCE: a note is kept with its shot, written back in the script, and is nowhere on the film", async () => {
  const f = await film(), n = await f.now(), said = filmScript(n), NOTE = "Is this true? Check the log.";
  assert.match(said, /lights\.\n\[note: Is this true\? Check the log\.\]/);
  assert.equal((await seeSwap(f.db, f.id, said, "Locked"))!.changes, false);
  const shots = playerShots(n.film, n, n.wide);
  assert.ok(!JSON.stringify(shots).includes("Check the log") && !JSON.stringify(filmRenderPlan(shots, {}, undefined)).includes("Check the log"));
  const card = (i: number) => boardCard(n.film.sections[0], [i], "p", new Map(shots.map((s) => [`${s.section}:${s.shot - 1}`, s])), false, new Set());
  assert.ok(card(1).includes(NOTE) && !card(0).includes("sb-note"));
  /* Its line goes to another section, and the note with it. */
  await swapIn(f.db, f.id, said.replace(/\n\nThe second thing[^\]]*\]/, "").replace("Nobody came", "The second thing was to turn off the lights.\n[note: Is this true? Check the log.]\n\nNobody came"), "Locked");
  assert.equal((await f.now()).film.sections[1].blocks[0].own?.over?.note, NOTE);
  const press = async (text: string) => changeOver(f.db, { id: f.id, title: "Locked" }, (await getFilmPlan(f.db, f.id))!, { section: (await f.now()).film.sections[0].id, i: 0 }, { does: "note", text, on: "", k: 0 }), note = async () => (await f.now()).film.sections[0].blocks[0].own?.over?.note;
  await press("Too long?");
  assert.equal(await note(), "Too long?");
  await press("");
  assert.equal(await note(), undefined);
});
