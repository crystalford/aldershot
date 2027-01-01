/**
 * WATCH THE EDIT HAPPEN (decision 141).
 *
 * Acceptance in the person's terms: when my film is changed, each thing that
 * was done is said in words I'd use, on the shot it was done to, and nothing
 * that wasn't done is; and I can undo one of them and keep the rest.
 */
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { addFilmClip } from "../src/film-clips.ts";
import { createFilmFromScript, filmNow, getFilmPlan } from "../src/film-store.ts";
import { swapIn } from "../src/film-swap-store.ts";
import { filmChanges, watchFilm, WATCH_MOST } from "../src/film-watch.ts";
import { redone, type Redo } from "../src/film-write.ts";
import { doWatch, undoAll, undoOne, watchAsk } from "../src/film-watch-store.ts";
import { wantedOf } from "../src/home-fetch.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

const v = (k: string) => `https://www.youtube.com/watch?v=${k.padEnd(11, "0")}`;
const clip = (k: string, at = "0:05-0:10", more = "") => `[clip: ${k} | ${v(k)} | ${at} | A | free${more}]`;
const HE = `He walked in at nine and nobody said a word.\n${clip("howard")}`, TEACHER = `"You can't expect other people to judge your work exactly as you judge it."\n${clip("teacher", "0:20-0:25", " | own sound")}`;
const STREET = `The street was empty by then.\n${clip("street")}`, DOOR = `Somebody had left the door open all night.\n${clip("door")}`, LAST = `Nobody ever asked him about it again.\n${clip("last")}`;
const script = (...parts: string[]) => `# One\n\n${parts.join("\n\n")}`;

async function film(text: string) {
  const raw = new DatabaseSync(":memory:");
  realSchema(raw);
  raw.exec("PRAGMA foreign_keys = OFF");
  const db = fakeD1(raw) as unknown as D1Database, id = await createFilmFromScript(db, "u1", { title: "One", script: text }), now = async () => filmNow(db, id, (await getFilmPlan(db, id))!);
  const land = async () => { const n = await now(); for (const w of wantedOf(n.film, n.finds, n.clips)) await addFilmClip(db, { projectId: id, ref: w.ref, key: `${/v=([a-z]+)/.exec(w.find.url)![1]}.mp4`, mime: "video/mp4", durMs: 60_000, startMs: w.find.startS * 1000, stock: { credit: "A", url: w.find.url, licence: "free" } } as Parameters<typeof addFilmClip>[1]); };
  await land();
  let t = Date.now();
  const steps = async (next: string) => { const a = watchFilm(await now()); await swapIn(db, id, next, "One", (t += 9000)); const b = watchFilm(await now()); return { a, b, ...filmChanges(a, b, WATCH_MOST) }; };
  return { raw, db, id, now, land, steps };
}
const said = (s: Array<{ says: string }>) => s.map((x) => x.says);

test("ACCEPTANCE: four things done to a film are four steps, each in words and on its own shot, and the shots nobody touched aren't in it", async () => {
  const f = await film(script(HE, STREET, TEACHER, DOOR, LAST));
  const { steps } = await f.steps(script(HE, `${TEACHER}\n[closer: "exactly"]`, `The street was empty by then.\n${clip("street", "0:05-0:08")}`, `${DOOR}\n[stutter]`, LAST));
  assert.deepEqual(said(steps), ["Moves “You can't expect other people to judge your work…” to after “He walked in at nine and nobody…”", "Jumps in on “exactly”", "Uses another part of the clip", "Catches as it starts"]);
  assert.deepEqual(steps.map((s) => s.now), ["s1:1", "s1:1", "s1:2", "s1:3"].map((k) => k.replace("s1", steps[0].now!.split(":")[0])));
  assert.deepEqual(steps.map((s) => s.tag), ["Moved", "Closer", "New part", "Stutter"]);
});

test("nothing done is nothing said, and a clip coming in or a take recorded isn't an edit", async () => {
  const f = await film(script(HE, STREET, LAST)), text = script(HE, STREET, LAST);
  assert.deepEqual((await f.steps(text)).steps, []);
  const a = watchFilm(await f.now());
  f.raw.prepare("UPDATE film_clips SET off = 1").run();
  assert.deepEqual(filmChanges(a, watchFilm(await f.now()), WATCH_MOST).steps, []);
});

test("a shot that is new, one taken out, one said another way and one with another clip are each said as that", async () => {
  const f = await film(script(HE, STREET, DOOR, LAST));
  const { steps } = await f.steps(script(`He walked in at ten and nobody said a word.\n${clip("howard")}`, `The street was empty by then.\n${clip("alley")}`, `A new line nobody has heard before now.\n${clip("fresh")}`, LAST));
  assert.deepEqual(steps.map((s) => [s.did, s.says]), [["changed", "Says it another way"], ["changed", "Puts another clip on it"], ["out", "Takes out “Somebody had left the door open all night.”"], ["new", "A new shot, “A new line nobody has heard before now.”"]].sort((x, y) => steps.findIndex((s) => s.did === x[0] && s.says === x[1]) - steps.findIndex((s) => s.did === y[0] && s.says === y[1])));
  assert.match(steps[0].more, /It was “He walked in at nine/);
});

test("a quiet shot brought down is cut shorter, one given more stays longer, and one that starts somewhere else is another part", async () => {
  const quiet = (what: string, at: string): string => `[quiet: ${what} | ${v(what.toLowerCase())} | ${at} | A | free]`, f = await film(script(HE, "[quiet: A black frame | 20 seconds]", STREET, quiet("Hall", "0:05-0:17"), DOOR, quiet("Lift", "0:05-0:17"), LAST));
  const { steps } = await f.steps(script(HE, "[quiet: A black frame | 3 seconds]", STREET, quiet("Hall", "0:05-0:20"), DOOR, quiet("Lift", "0:09-0:12"), LAST));
  assert.deepEqual(steps.map((s) => [s.says, s.tag]), [["Cut shorter", "Shorter"], ["Stays longer", "Longer"], ["Uses another part of the clip", "New part"]]);
  assert.match(steps[0].more, /^3 seconds, it was 20 seconds/);
});

test("ACCEPTANCE: one of them undone by itself puts that shot back and keeps the rest, and done again puts it on again", async () => {
  const f = await film(script(HE, STREET, TEACHER, DOOR, LAST)), next = script(HE, `${TEACHER}\n[closer: "exactly"]`, STREET, `${DOOR}\n[stutter]`), { a, steps } = await f.steps(next);
  assert.deepEqual(steps.map((s) => s.did), ["moved", "changed", "changed", "out"]);
  let when = Date.now() + 20_000;
  const put = async (r: Redo) => { const t = redone(await f.now(), r); assert.ok(t, JSON.stringify(r)); await swapIn(f.db, f.id, t, "One", (when += 1000)); return watchFilm(await f.now()).shots.map((s) => s.t); };
  const [moved, closer, stutter, out] = steps;
  let t = await put({ do: "put", find: closer.to!, text: closer.from! });
  assert.ok(!t.join().includes("[closer") && t.join().includes("[stutter]"));
  t = await put({ do: "in", text: out.from!, after: stutter.to! });
  assert.ok(t.at(-1)!.startsWith("Nobody ever asked"));
  t = await put({ do: "move", find: closer.from!, after: moved.after });
  assert.deepEqual(t.map((x) => x.slice(0, 8)), a.shots.map((x) => x.t.slice(0, 8)), "in the order it was");
  t = await put({ do: "put", find: stutter.to!, text: stutter.from! });
  assert.deepEqual(t, a.shots.map((x) => x.t), "and with all of them undone it is the video it was");
  t = await put({ do: "put", find: stutter.from!, text: stutter.to! });
  assert.ok(t.join().includes("[stutter]"));
  assert.equal(redone(await f.now(), { do: "put", find: "Not in it.", text: "x" }), null);
  assert.equal(redone(await f.now(), { do: "in", text: "x", after: "Not in it." }), null);
});

test("two that read the same: the one that was seen is the one put back", async () => {
  const f = await film(script(STREET, HE, STREET)), n = await f.now(), last = watchFilm(n).shots[2];
  assert.match(redone(n, { do: "put", find: last.t, at: last.k, text: "Changed." })!, /empty by then[^]*nine[^]*Changed\.$/);
});

test("a title and a shot of nothing but a clip are still themselves with something put on them", async () => {
  const f = await film(script("[title: How it ends | 4 seconds]", `[quiet: Rain | ${v("rain")} | 0:05-0:09 | A | free]`, HE)), { steps } = await f.steps(script("[title: How it ends | 4 seconds]\n[music up]", `[quiet: Rain | ${v("rain")} | 0:05-0:09 | A | free]\n[light sweep]`, HE));
  assert.deepEqual(said(steps), ["Turns the music up", "Light goes across the cut into it"]);
});

test("a film changed all over says the first of it and how much is left, and a finish is said of the whole film", async () => {
  const many = Array.from({ length: 20 }, (_, k) => `Line number ${k} is about something of its own.\n${clip(`c${"abcdefghijklmnopqrst"[k]}`)}`), f = await film(script(...many)), { steps } = await f.steps(`[finish: cold]\n\n${script(...many.map((x) => `${x}\n[stutter]`))}`);
  assert.equal(steps.length, WATCH_MOST);
  assert.equal(steps[0].says, "Puts the cold finish on the video");
  assert.equal(steps.at(-1)!.says, "And 10 more");
});

test("undoing a changed clip brings back the file that was on the shot, and nothing is fetched again", async () => {
  const f = await film(script(HE, STREET, LAST)), { steps } = await f.steps(script(HE, `The street was empty by then.\n${clip("alley")}`, LAST));
  await f.land();
  const s = steps[0];
  await undoOne(f.db, { id: f.id, title: "One" }, { do: "put", find: s.to!, at: s.now!, text: s.from! }, { k: s.was! }, Date.now() + 14000);
  const n = await f.now(), at = watchFilm(n).shots[1].k;
  assert.equal(n.clips.find((c) => `${c.ref.section}:${c.ref.i}` === at)?.key, "street.mp4");
  assert.deepEqual(wantedOf(n.film, n.finds, n.clips), []);
  assert.equal(await undoOne(f.db, { id: f.id, title: "One" }, { do: "put", find: "Not in it.", text: "x" }), false, "and one that isn't there any more is said not to be");
});

test("undoing a rewritten line brings back its recording", async () => {
  const f = await film(script(HE, STREET, LAST)), k = watchFilm(await f.now()).shots[1].k.split(":");
  f.raw.prepare("INSERT INTO film_takes (id, project_id, section, block, r2_key, dur_ms, created_at) VALUES ('t1', ?, ?, ?, 'mine.webm', 3000, ?)").run(f.id, k[0], Number(k[1]), Date.now());
  const { steps } = await f.steps(script(HE, `The street was quite empty by then.\n${clip("street")}`, LAST)), takeOn = async () => { const n = await f.now(), at = watchFilm(n).shots[1].k; return n.takes.find((t) => `${t.ref.section}:${t.ref.i}` === at)?.r2Key; };
  assert.deepEqual([steps[0].says, await takeOn()], ["Says it another way", undefined]);
  await undoOne(f.db, { id: f.id, title: "One" }, { do: "put", find: steps[0].to!, text: steps[0].from! }, { k: steps[0].was!, rec: steps[0].rec }, Date.now() + 14000);
  assert.equal(await takeOn(), "mine.webm");
  /* A recording of words it had stopped saying before this isn't its own again. */
  const second = await f.steps(script(HE, `The street was so very empty by then.\n${clip("street")}`, LAST)), third = await f.steps(script(HE, `The street was so very, very empty by then.\n${clip("street")}`, LAST)), s = third.steps[0];
  assert.deepEqual([second.steps[0].rec, s.rec], [true, false]);
  await undoOne(f.db, { id: f.id, title: "One" }, { do: "put", find: s.to!, text: s.from! }, { k: s.was!, rec: s.rec }, Date.now() + 40000);
  assert.equal(await takeOn(), undefined);
});

test("ACCEPTANCE: all of it put back is the film as it was, headings, words, clips, their files and all", async () => {
  const two = `# One\n\n${HE}\n\n${STREET}\n\n${DOOR}\n\n# Two\n\n${DOOR}\n\n${LAST}`, f = await film(two), files = async () => { const n = await f.now(); return n.film.sections.flatMap((s) => s.blocks.map((_, i) => n.clips.find((c) => c.ref.section === s.id && c.ref.i === i)?.key)); }, had = await files();
  const { a } = await f.steps(`# Only one\n\nHe walked in at ten and that was that.\n${clip("other")}\n\n${LAST}\n[stutter]`);
  assert.notDeepEqual(await files(), had);
  assert.equal(await undoAll(f.db, { id: f.id, title: "One" }, a, Date.now() + 14000), true);
  const n = await f.now(), b = watchFilm(n);
  assert.deepEqual([b.shots.map((s) => [s.h, s.t]), n.film.sections.map((s) => s.title), await files()], [a.shots.map((s) => [s.h, s.t]), ["One", "Two"], had]);
  assert.equal(await undoAll(f.db, { id: f.id, title: "One" }, { asks: [], shots: [] }), false, "nothing is no video, and the video is left as it is");
  assert.equal((await f.now()).film.sections.length, 2);
});

test("with everything around it changed too, each still goes back where it was, and which shot each was is known", async () => {
  const f = await film(`[finish: cold]\n\n${script(HE, STREET, TEACHER, DOOR, LAST)}`), { a, steps, from } = await f.steps(script(`He came in at ten and nobody said a word.\n${clip("howard")}`, `A new line nobody has heard before now.\n${clip("fresh")}`, `${LAST}\n[stutter]`));
  assert.deepEqual([steps.map((s) => s.did), from], [["changed", "new", "out", "out", "out", "changed"], [0, -1, 4]]);
  let at = Date.now() + 20_000;
  for (const s of steps.filter((x) => x.did === "out")) {
    /* Each asked of the film as it is by then, as the page does. */
    const now = filmChanges(a, watchFilm(await f.now()), WATCH_MOST).steps.find((x) => x.did === "out" && x.from === s.from)!;
    assert.equal(await undoOne(f.db, { id: f.id, title: "One" }, { do: "in", text: now.from!, after: now.after }, { k: now.was! }, (at += 1000)), true);
  }
  const t = watchFilm(await f.now()).shots.map((s) => s.t.slice(0, 11));
  assert.deepEqual(t.filter((x) => !x.startsWith("A new")), ["He came in ", "The street ", "\"You can't ", "Somebody ha", "Nobody ever"]);
  assert.equal(await undoAll(f.db, { id: f.id, title: "One" }, a, (at += 1000)), true);
  assert.deepEqual(filmChanges(a, watchFilm(await f.now()), WATCH_MOST).steps, [], "all of it put back is nothing different");
});

test("a finish put on by the change comes off with all of it", async () => {
  const f = await film(script(HE, STREET)), { a, steps } = await f.steps(`[finish: cold]\n\n${script(HE, STREET)}`);
  assert.equal(steps[0].did, "film");
  await undoAll(f.db, { id: f.id, title: "One" }, a, Date.now() + 14000);
  const off = watchFilm(await f.now());
  assert.deepEqual(off.asks, []);
  assert.equal(filmChanges({ ...off, asks: ["[finish: cold]"] }, off, WATCH_MOST).steps[0].says, "Takes the cold finish off the video");
});

test("all of it isn't put back over a film that has been changed again since, and a page can ask for nothing but an undo", async () => {
  const f = await film(script(HE, STREET, LAST)), p = { id: f.id, title: "One" }, { a, b } = await f.steps(script(HE, LAST)), mark = b.mark!;
  assert.notEqual(a.mark, mark);
  const ask = watchAsk({ do: "all", film: { asks: a.asks, shots: a.shots }, mark });
  assert.ok(ask);
  await f.steps(script(HE, DOOR, LAST));
  assert.equal(await doWatch(f.db, p, ask), "moved");
  assert.match(watchFilm(await f.now()).shots.map((s) => s.t).join(), /left the door open/);
  for (const bad of [null, "x", {}, { do: "all", film: { asks: [], shots: [] }, mark }, { do: "all", film: { asks: [], shots: [{ k: 1, t: "x" }] }, mark }, { do: "put", find: "x" }, { do: "in", text: "x" }, { do: "move", find: "x", after: 3 }, { do: "put", find: "x", text: "x".repeat(20_001) }, { do: "drop", find: "x" }]) assert.equal(watchAsk(bad), null, JSON.stringify(bad)?.slice(0, 60));
  assert.deepEqual(watchAsk({ do: "in", text: "x", after: null, was: "s1:0", rec: 1 }), { one: { do: "in", text: "x", after: null }, was: { k: "s1:0", rec: false } });
  assert.equal(await doWatch(f.db, p, { one: { do: "out", find: "Not in it." } }), "gone");
});
