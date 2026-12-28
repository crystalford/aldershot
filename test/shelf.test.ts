/**
 * THE SHELF (decision 118).
 *
 * Acceptance in the person's terms: I keep a cut-in, or a run of faces I
 * matched, under a name; in another film I write that name; it is there, with
 * its clips on it and everything I did to them, nothing downloaded again; and
 * it stays there when the film I made it in is thrown away.
 */
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { connectServer } from "../src/connect-tools.ts";
import { addFilmClip, clipOf, cutsOn, setWordCut } from "../src/film-clips.ts";
import { playerShots } from "../src/film-player.ts";
import { createFilmFromScript, filmNow, getFilmPlan } from "../src/film-store.ts";
import { swapIn } from "../src/film-swap-store.ts";
import { toFind } from "../src/film-words.ts";
import { filmScript } from "../src/film-write.ts";
import { filesOf } from "../src/erase.ts";
import { askForClips } from "../src/home-arriving.ts";
import { wantedOf } from "../src/home-fetch.ts";
import { fromShelf, KEEP_SAYS, keepShot, nameKey, renameKept, scriptWithKept, setKeptOff, shelfOf, withKept } from "../src/shelf.ts";
import { keepForm, shelfCards, useKept } from "../src/ui/pages/shelf.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

const v = (id: string) => `https://www.youtube.com/watch?v=${id.padEnd(11, "0")}`;
const SCRIPT = `# The list

He has never been wrong about anything.
[clip: Him at the desk | ${v("desk")} | 0:10-0:15 | A | free]
[cut in: "I'll allow it." | ${v("sitcom")} | 0:03-0:04.5 | A sitcom | fair dealing, to check]

He said it every year for ten years.
[clip: Him in 2016 | ${v("y16")} | 0:10-0:14 | A | free | corner 2016]
[then: Him in 2020 | ${v("y20")} | 0:30-0:34 | A | free]
[face lock]
[music up]`;

function world() {
  const raw = new DatabaseSync(":memory:");
  realSchema(raw);
  raw.exec("PRAGMA foreign_keys = OFF");
  const files = new Map<string, string>();
  const MEDIA = { get: async (k: string) => (files.has(k) ? { body: files.get(k)! } : null), put: async (k: string, b: string) => void files.set(k, b) } as unknown as R2Bucket;
  const db = fakeD1(raw) as unknown as D1Database, env = { DB: db, MEDIA };
  const make = async (user: string, title: string, script: string) => { const id = await createFilmFromScript(db, user, { title, script }), now = async () => filmNow(db, id, (await getFilmPlan(db, id))!); return { id, now }; };
  /** Its clips, as if they had been downloaded. */
  const fill = async (f: { id: string; now: () => ReturnType<typeof filmNow> }) => {
    const n = await f.now();
    for (const w of wantedOf(n.film, n.finds, n.clips)) {
      const key = `u/u1/films/${f.id}/clips/${w.ref.i}-${w.cut ?? 0}.mp4`;
      files.set(key, `film of ${w.find.url}`);
      await addFilmClip(db, { projectId: f.id, ref: w.ref, key, mime: "video/mp4", durMs: 9_000, startMs: w.find.startS * 1000 - 2000, stock: { credit: w.find.channel ?? "", url: w.find.url, licence: w.spoken ? "fair dealing" : "free", note: "" }, ...(w.cut !== undefined ? { cut: w.cut } : {}), ...(w.find.look ? { look: w.find.look } : {}) });
if (w.spoken) raw.prepare("UPDATE film_clips SET own_sound = 1, quiet = '[]' WHERE r2_key = ?").run(key);
    }
    /* Where the line is in it, as somebody listening found it. */
    const m = await f.now();
    for (const t of toFind(m.film, m.clips)) await setWordCut(db, f.id, t.clip.id, { key: t.key, from: t.from, stop: t.stop, at: 1, in: 3.2, out: 4.1 });
  };
  return { raw, db, env, files, make, fill };
}
const at = (n: Awaited<ReturnType<typeof filmNow>>, i: number) => ({ section: n.film.sections[0].id, i });

test("ACCEPTANCE: a cut-in kept from one film is said by its name in the next, and is there whole with nothing downloaded", async () => {
  const w = world(), a = await w.make("u1", "First", SCRIPT);
  await w.fill(a);
  const n = await a.now(), got = await keepShot(w.env, "u1", a.id, n, at(n, 1), "I'll allow it");
  assert.ok("kept" in got, JSON.stringify(got));
  /* The film it was made in, and its files, are gone. */
  for (const k of [...w.files.keys()]) if (k.startsWith(filesOf.project("u1", a.id))) w.files.delete(k);
  w.raw.prepare("DELETE FROM film_clips WHERE project_id = ?").run(a.id);
  const script = await withKept(w.db, "u1", "# Two\n\nShe says it was somebody else’s idea.\n[kept: ill allow IT]\n\nIt was hers.");
  const b = await w.make("u1", "Second", script), before = await b.now();
  assert.equal(wantedOf(before.film, before.finds, before.clips).length, 1);
  assert.equal(await fromShelf(w.db, "u1", b.id, before), 1);
  const x = await b.now(), shots = playerShots(x.film, x, x.wide).filter((s) => s.section), theirs = shots[1];
  assert.deepEqual([shots[0].sound.text, shots[2].sound.text], ["She says it was somebody else’s idea.", "It was hers."]);
  assert.ok(theirs.clip?.cutin && theirs.clip.sound && theirs.clip.fromS === 3.2 && Math.abs(theirs.dur - 1) < 0.02, JSON.stringify(theirs.clip));
  assert.ok(w.files.has(clipOf(x.clips, at(x, 1))!.key), "its file is still there");
  assert.deepEqual(wantedOf(x.film, x.finds, x.clips), [], "and nothing is asked for");
  assert.deepEqual(toFind(x.film, x.clips), [], "nor listened to again");
  assert.match(filmScript(x), /\[cut in: "I'll allow it\."/, "the film has it as itself, and doesn't need the shelf");
});

test("a run of faces keeps its clips in order, what is on each, and where the faces were found; its line and its music stay behind", async () => {
  const w = world(), a = await w.make("u1", "First", SCRIPT);
  await w.fill(a);
  const face = (s: number) => ({ from: s, to: s + 4, at: 1 });
  for (const r of w.raw.prepare("SELECT id FROM film_clips WHERE section IS NOT NULL AND cut IS NOT NULL ORDER BY cut").all() as Array<{ id: string }>) w.raw.prepare("UPDATE film_clips SET face = ? WHERE id = ?").run(JSON.stringify(face(1)), r.id);
  const n = await a.now(), got = await keepShot(w.env, "u1", a.id, n, at(n, 2), "ten years");
  assert.ok("kept" in got, JSON.stringify(got));
  assert.match(got.kept.cue, /^\[clip: Him in 2016[^\n]*face lock \| corner 2016\]\n\[then: Him in 2020[^\n]*face lock\]$/, "not his line, not the music");
  assert.equal(got.kept.files.length, 2);
  const b = await w.make("u1", "Second", await withKept(w.db, "u1", "# Two\n\nThe same words, the same chair, and the same camera, for longer than some of the people watching have been alive.\n[kept: ten years]"));
  assert.equal(await fromShelf(w.db, "u1", b.id, await b.now()), 2);
  const x = await b.now(), cuts = cutsOn(x.clips, at(x, 0), x.finds.at(-1))!;
  assert.equal(cuts.length, 2);
  assert.deepEqual(cuts.map((c) => c.look?.corner ?? null), ["2016", null]);
  assert.equal((w.raw.prepare("SELECT COUNT(*) AS n FROM film_clips WHERE project_id = ? AND face IS NOT NULL").get(b.id) as { n: number }).n, 2, "nobody looks for the faces again");
});

test("a shot that can't be kept says why, and a name is one thing's", async () => {
  const w = world(), a = await w.make("u1", "First", SCRIPT), empty = await a.now();
  assert.deepEqual(await keepShot(w.env, "u1", a.id, empty, at(empty, 0), "x"), { problem: "clip" });
  await w.fill(a);
  const n = await a.now();
  assert.deepEqual(await keepShot(w.env, "u1", a.id, n, at(n, 0), " [ ] "), { problem: "name" });
  assert.deepEqual(await keepShot(w.env, "u1", a.id, n, at(n, 9), "x"), { problem: "shot" });
  const one = await keepShot(w.env, "u1", a.id, n, at(n, 0), "The Desk"), two = await keepShot(w.env, "u1", a.id, n, at(n, 1), "allow");
  assert.ok("kept" in one && "kept" in two);
  assert.deepEqual(await keepShot(w.env, "u1", a.id, n, at(n, 1), "the desk!"), { problem: "taken" });
  assert.equal(await renameKept(w.db, "u1", two.kept.id, "the desk"), "taken");
  assert.equal(await renameKept(w.db, "u1", two.kept.id, "allowed"), null);
  assert.deepEqual((await shelfOf(w.db, "u1")).map((k) => k.name).sort(), ["The Desk", "allowed"]);
  /* A file of theirs that has gone from the store isn't half kept. */
  w.files.clear();
  assert.deepEqual(await keepShot(w.env, "u1", a.id, n, at(n, 1), "again"), { problem: "file" });
  assert.equal((await shelfOf(w.db, "u1")).length, 2);
  for (const s of Object.values(KEEP_SAYS)) assert.match(s, /^[A-Z].*\.$/);
});

test("nobody else's shelf, a name that isn't there, and one that was taken off", async () => {
  const w = world(), a = await w.make("u1", "First", SCRIPT);
  await w.fill(a);
  const n = await a.now(), got = await keepShot(w.env, "u1", a.id, n, at(n, 1), "allow");
  assert.ok("kept" in got);
  await assert.rejects(withKept(w.db, "u2", "[kept: allow]"), /Your shelf is empty/);
  await assert.rejects(withKept(w.db, "u1", "[kept: objection]"), /Nothing on your shelf is called “objection”\. What is there: allow\./);
  await renameKept(w.db, "u2", got.kept.id, "mine now");
  await setKeptOff(w.db, "u2", got.kept.id, true);
  assert.deepEqual((await shelfOf(w.db, "u1")).map((k) => k.name), ["allow"], "somebody else's press does nothing");
  const other = await w.make("u2", "Theirs", (await withKept(w.db, "u1", "# X\n\nA line.\n[kept: allow]")));
  assert.equal(await fromShelf(w.db, "u2", other.id, await other.now()), 0, "and their film doesn't take my files");
  await setKeptOff(w.db, "u1", got.kept.id, true);
  await assert.rejects(withKept(w.db, "u1", "[kept: allow]"), /empty/);
  await setKeptOff(w.db, "u1", got.kept.id, false);
  assert.match(await withKept(w.db, "u1", "[kept: allow]"), /cut in/);
  assert.equal(nameKey("I’ll Allow it!"), nameKey("ill allow it"));
});

test("one taken off its shot stays off", async () => {
  const w = world(), a = await w.make("u1", "First", SCRIPT);
  await w.fill(a);
  const n = await a.now();
  await keepShot(w.env, "u1", a.id, n, at(n, 1), "allow");
  const b = await w.make("u1", "Second", await withKept(w.db, "u1", "# Two\n\nA line.\n[kept: allow]"));
  await fromShelf(w.db, "u1", b.id, await b.now());
  w.raw.prepare("UPDATE film_clips SET off = 1 WHERE project_id = ?").run(b.id);
  assert.equal(await fromShelf(w.db, "u1", b.id, await b.now()), 0);
});

test("on a shot's page: a kept clip takes the place of what is seen, a kept line comes after it, and what I say stays", async () => {
  const w = world(), a = await w.make("u1", "First", SCRIPT);
  await w.fill(a);
  const n = await a.now(), years = await keepShot(w.env, "u1", a.id, n, at(n, 2), "years"), allow = await keepShot(w.env, "u1", a.id, n, at(n, 1), "allow");
  assert.ok("kept" in years && "kept" in allow);
  const b = await w.make("u1", "Second", `# Two\n\nThe first line.\n[clip: A door | ${v("door")} | 0:01-0:04 | B | free]\n\nThe second line.`), ref = at(await b.now(), 0);
  const s1 = (await scriptWithKept(w.db, "u1", b.id, ref, years.kept.id))!;
  assert.match(s1, /The first line\.\n\[clip: Him in 2016[^\n]*\]\n\[then: Him in 2020[^\n]*\]\n\nThe second line\./);
  assert.ok(!s1.includes("A door"));
  const s2 = (await scriptWithKept(w.db, "u1", b.id, ref, allow.kept.id))!;
  assert.match(s2, /The first line\.\n\[clip: A door[^\n]*\]\n+\[cut in: "I'll allow it\."[^\n]*\]\n\nThe second line\./);
  assert.equal(await scriptWithKept(w.db, "u2", b.id, ref, allow.kept.id), null);
  assert.ok(await swapIn(w.db, b.id, s2, "Second"));
  assert.equal(await fromShelf(w.db, "u1", b.id, await b.now()), 1);
});

test("a connected chat can see the shelf, keep a shot on it, and write with it; and its clips are in without the person's computer", async () => {
  const w = world(), a = await w.make("u1", "First", SCRIPT);
  await w.fill(a);
  w.raw.prepare("INSERT INTO v2_users (id, email, created_at) VALUES ('u1', 'a@example.com', 1)").run();
  const s = connectServer(w.db, "u1", "g1", "https://x.test", null, w.env.MEDIA), said = async (name: string, args: Record<string, unknown>) => (await s.call(name, args)).content.map((c) => (c as { text: string }).text).join("\n");
  assert.match(await said("read_shelf", {}), /shelf is empty/);
  assert.match(await said("keep_on_shelf", { film_id: a.id, shot: 2, name: "allow" }), /Shot 2 is on their shelf as “allow”/);
  assert.match(await said("keep_on_shelf", { film_id: a.id, shot: 2, name: "allow" }), /has that name already/);
  assert.match(await said("read_shelf", {}), /- allow: I'll allow it\.\n {2}Use it with \[kept: allow\]/);
  assert.match(await said("start_film", { title: "No", script: "# A\n\nWords.\n[kept: nothing]" }), /Nothing on your shelf is called/);
  assert.match(await said("start_film", { title: "Next", script: "# A\n\nWords I say.\n[kept: allow]" }), /Started “Next”/);
  const id = (w.raw.prepare("SELECT id FROM v2_projects WHERE title = 'Next'").get() as { id: string }).id, x = await filmNow(w.db, id, (await getFilmPlan(w.db, id))!);
  assert.deepEqual(wantedOf(x.film, x.finds, x.clips), [], "its clip is on it");
  assert.equal(await askForClips(w.db, null, id), "");
});

test("the page shows what is kept with its name to copy, and a name can't break it", () => {
  const k = { id: "k1", name: `a "b" <i>`, what: "x", cue: "[clip: x]", at: 1, files: [{ url: "u", atS: 1, cut: null, key: "u/u1/shelf/k1/0.mp4", mime: "video/mp4", durMs: 1, startMs: 2000, note: "", credit: "", licence: "", own: true, crop: null, look: null, quiet: null, wordCut: { in: 3 }, face: null }] };
  const html = shelfCards([k]);
  assert.ok(html.includes("[kept: a &quot;b&quot; &lt;i&gt;]") && html.includes("#t=3.2") && !html.includes("<i>"));
  assert.equal(shelfCards([]), "");
  assert.equal(useKept("p", "s:0", []), "");
  assert.ok(keepForm("p", "s:0", `"><b>`, {}).includes("&quot;&gt;&lt;b&gt;"));
});
