/**
 * THE FILM WRITTEN BACK AS A SCRIPT, WHOLE (decision 106).
 *
 * Acceptance in the person's terms: a chat reads the film, changes one line
 * and sends it back, and that line is all that changes: the clips people are
 * heard in, the title cards and the quiet moments are where they were, before
 * the clips have come in and after. A clip given new times is read with them;
 * a card given more seconds is on for longer; each of several clips under a
 * line keeps its own description.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { connectServer } from "../src/connect-tools.ts";
import { addFilmClip } from "../src/film-clips.ts";
import { createFilmFromScript, filmNow, getFilmPlan } from "../src/film-store.ts";
import { seeSwap, swapIn } from "../src/film-swap-store.ts";
import { cueWords, filmScript } from "../src/film-write.ts";
import { FETCHED_TERMS, wantedOf } from "../src/home-fetch.ts";
import { swapSame } from "../src/ui/pages/film-swap.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

const v = (id: string) => `https://www.youtube.com/watch?v=${id.padEnd(11, "0")}`;
const LINE = "Then the wind came and took it.";
const SCRIPT = `# The dust

"You did this. All of you. It would, seriously."
[clip: A man at a counter | ${v("counter")} | 1:02.25-1:06.4 | A channel | fair dealing, to check | crop 0 7 78 80 | cover 0 50 20 100 | bleep 1:03.1-1:03.55 | own sound]

[title: April 1935 / Boise City | 4 seconds]

${LINE}
[clip: The sky going black | ${v("sky")} | 0:10-0:13 | An archive | public domain]
[then: The street | ${v("street")} | 0:05.5-0:08.5 | A town | free | crop 0 0 90 90 | slow 75]
[then: The door | ${v("door")} | 1:00-1:03]

[quiet: The field after | ${v("field")} | 2:00-2:03 | An archive | public domain | corner 1935]

Nobody had a picture for this.

# What was left

A map says it best.
[draw: A map of the plains, by how much soil went]

I was not there.
[me: At the desk, looking up]

A card holds the number while I talk.
[card: 300 million tons]

[title: Nothing grew | 3 seconds]`;

async function film(script = SCRIPT) {
  const raw = new DatabaseSync(":memory:");
  realSchema(raw);
  raw.exec("PRAGMA foreign_keys = OFF");
  const db = fakeD1(raw) as unknown as D1Database, id = await createFilmFromScript(db, "u1", { title: "Dust", script });
  const now = async () => filmNow(db, id, (await getFilmPlan(db, id))!);
  /* Every clip comes in, as the home downloader puts them (src/home-fetch.ts, attachFetched). */
  const comeIn = async () => {
    const n = await now();
    for (const w of wantedOf(n.film, n.finds, n.clips)) {
      await addFilmClip(db, { projectId: id, ref: w.ref, key: "k.mp4", mime: "video/mp4", durMs: 60_000, startMs: 3000, stock: { credit: "x", url: w.find.url, licence: FETCHED_TERMS, note: "" }, ...(w.cut !== undefined ? { cut: w.cut } : {}), ...(w.find.crop ? { crop: w.find.crop } : {}), ...(w.find.look ? { look: w.find.look } : {}) });
      if (w.spoken) raw.prepare("UPDATE film_clips SET own_sound = 1 WHERE project_id = ? AND section = ? AND block = ?").run(id, w.ref.section, w.ref.i);
    }
  };
  const flat = async () => (await now()).film.sections.flatMap((s) => s.blocks);
  return { raw, db, id, now, comeIn, flat, swap: async (s: string) => (await swapIn(db, id, s, "Dust", Date.now() + 50))! };
}

test("ACCEPTANCE: everything in the film is in the script it is read as, and sent back as it is it changes nothing, before the clips are in and after", async () => {
  const f = await film(), text = filmScript(await f.now());
  assert.equal(text, SCRIPT, "word for word what it was made from");
  const same = async (t: string) => { const s = (await seeSwap(f.db, f.id, t, "Dust"))!; assert.ok(swapSame(s) && !s.changes, JSON.stringify(s.sections.map((x) => [x.title, x.whole, x.lines.filter((l) => l.link || l.how !== "same").map((l) => l.what)]))); };
  await same(text);
  await f.comeIn();
  assert.equal(filmScript(await f.now()), text, "the clips coming in take nothing out of it");
  await same(text);
  const was = await f.now();
  await f.swap(text);
  assert.deepEqual((await f.now()).film, was.film);
});

test("ACCEPTANCE: a chat reads it, changes one line and sends it back: that line is changed, nothing is set aside, and every clip is still on its shot", async () => {
  const f = await film();
  await f.comeIn();
  const s = connectServer(f.db, "u1", "g", "https://aldershot.test"), said = async (name: string, a: Record<string, unknown>) => (await s.call(name, a)).content.map((c) => (c as { text: string }).text).join("\n");
  const got = (await said("get_film", { film_id: f.id })).split("The script as it is now:\n\n")[1];
  assert.ok(got.includes("You did this.") && got.includes("[title: April 1935 / Boise City | 4 seconds]"));
  const new1 = "Then the wind came, and it took the lot.", before = await f.now();
  assert.match(await said("change_script", { film_id: f.id, script: got.replace(LINE, new1) }), /Nothing was set aside\./);
  const after = await f.now();
  assert.equal(after.clips.length, before.clips.length);
  assert.deepEqual((await f.flat()).map((b) => [b.picture.what, b.dur]).filter((_, i) => i !== 2), before.film.sections.flatMap((x) => x.blocks).map((b) => [b.picture.what, b.dur]).filter((_, i) => i !== 2));
  assert.equal(filmScript(after), got.replace(LINE, new1));
});

test("a clip given new times is read with the new ones; a card and a quiet clip given other seconds are on for that long", async () => {
  const f = await film();
  await f.swap(SCRIPT.replace("1:02.25-1:06.4", "1:01.5-1:05.65").replace("bleep 1:03.1-1:03.55", "bleep 1:02-1:02.4").replace("Boise City | 4 seconds", "Boise City | 7 seconds").replace("2:00-2:03", "2:00-2:06"));
  const t = filmScript(await f.now());
  assert.ok(t.includes("1:01.5-1:05.65") && !t.includes("1:02.25"), t);
  assert.ok(t.includes("[title: April 1935 / Boise City | 7 seconds]"));
  assert.ok(t.includes("| 2:00-2:06 |") && !/2:00-2:06[^\n]*seconds/.test(t));
  const [, card, , quiet] = await f.flat();
  assert.deepEqual([card.dur, quiet.dur], [7, 6]);
  /* And said by the page before it is used. */
  const seen = (await seeSwap(f.db, f.id, t.replace("| 7 seconds]", "| 2 seconds]"), "Dust"))!;
  assert.equal(swapSame(seen), false);
});

test("each clip under a line keeps what it was said to show, and a new description takes no clip off", async () => {
  const f = await film();
  await f.comeIn();
  const n = (await f.now()).clips.length;
  await f.swap(SCRIPT.replace("[then: The door |", "[then: The door, shut |"));
  assert.ok(filmScript(await f.now()).includes("[then: The door, shut |"));
  assert.equal((await f.now()).clips.length, n);
  const l = await film(`# One\n\nA line.\n[clip: One | ${v("a")} | 0:01-0:03]\n[then: ${v("b")} | 0:04-0:06 | A channel]`), t = filmScript(await l.now());
  assert.ok(t.includes(`[then: ${v("b")} | 0:04-0:06 | A channel]`), t);
  assert.ok(swapSame((await seeSwap(l.db, l.id, t, "Dust"))!));
});

test("what a cue can't hold is written so it can, and is still the same picture", async () => {
  assert.equal(cueWords("A page [torn] | the back"), "A page torn the back");
  const f = await film("# One\n\nA line.\n\nAnother."), id = (await f.now()).film.sections[0].id;
  f.raw.prepare("INSERT INTO film_rules (id, project_id, rule, active, created_at) VALUES ('r', ?, ?, 1, 5)").run(f.id, JSON.stringify({ kind: "shot", section: id, block: 0, picture: { kind: "sketch", what: "A page [torn] | the back" }, text: "x" }));
  const t = filmScript(await f.now());
  assert.ok(t.includes("[draw: A page torn the back]"), t);
  assert.ok(swapSame((await seeSwap(f.db, f.id, t, "Dust"))!));
  /* A quiet moment waiting for real footage is still waiting for it. */
  const q = await film(`# One\n\nA line.\n\n[quiet: The street, empty | 5 seconds]`), sec = (await q.now()).film.sections[0].id;
  q.raw.prepare("INSERT INTO film_rules (id, project_id, rule, active, created_at) VALUES ('r', ?, ?, 1, 5)").run(q.id, JSON.stringify({ kind: "shot", section: sec, block: 1, picture: { kind: "wanted", what: "The street, empty" }, text: "x" }));
  const w = filmScript(await q.now());
  assert.ok(w.includes("[quiet: The street, empty | 5 seconds]"), w);
  assert.ok(swapSame((await seeSwap(q.db, q.id, w, "Dust"))!));
});

test("a clip under a line with nothing said of what it shows is written back that way, and is no change", async () => {
  const bare = `# One\n\nA line that is said over two clips.\n[clip: The street | ${v("street")} | 0:05-0:08 | A town | free]\n[then: ${v("door")} | 1:00-1:03 | crop 0 0 80 75]`, f = await film(bare);
  assert.equal(filmScript(await f.now()), bare);
  await f.comeIn();
  const text = filmScript(await f.now()), s = (await seeSwap(f.db, f.id, text, "Dust"))!;
  assert.equal(text, bare);
  assert.ok(swapSame(s) && !s.changes);
  /* One kept under the site's name, from before: read as nothing said, and still no change. */
  f.raw.prepare("UPDATE film_rules SET rule = json_set(rule, '$.link.then[0].what', 'youtube.com') WHERE json_extract(rule, '$.kind') = 'link'").run();
  const again = filmScript(await f.now()), t = (await seeSwap(f.db, f.id, again, "Dust"))!;
  assert.equal(again, bare);
  assert.ok(swapSame(t) && !t.changes);
});
