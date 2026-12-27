/**
 * A CHAT SEES THE FILM, AND CHANGES ONE SHOT OF IT (decision 110).
 *
 * Acceptance in the person's terms: a connected chat looks at the film as it
 * is on screen, a dozen shots at a time by number; at one shot's video with
 * the video's own times under the frames; and changes that one shot, the
 * right one, with nothing else in the film touched.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { connectServer } from "../src/connect-tools.ts";
import type { ToolResult } from "../src/connect-mcp.ts";
import { addFilmClip } from "../src/film-clips.ts";
import { lookSheet, numbered, seeFilm, seeShot, TILES_MOST, type Tile } from "../src/film-see.ts";
import { createFilmFromScript, filmNow, getFilmPlan } from "../src/film-store.ts";
import { filmScript, withPart } from "../src/film-write.ts";
import { FETCHED_TERMS, wantedOf } from "../src/home-fetch.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

const v = (id: string) => `https://www.youtube.com/watch?v=${id.padEnd(11, "0")}`;
const SCRIPT = `# The queue

[hold music]

"Nobody has said one word to me."
[clip: A man at a counter | ${v("counter")} | 10:20-10:24 | A channel | fair dealing, to check | crop 0 10 80 90 | own sound]

Three people had, and he had walked away from all of them.
[freeze]
[then: The street | ${v("street")} | 0:30-0:33]

A map says how far he had come for it.
[draw: A map of the roads]

# After

He went home in the end.
[clip: A bus | ${v("bus")} | 2:00-2:04 | A town | free]`;

async function world() {
  const raw = new DatabaseSync(":memory:");
  realSchema(raw);
  raw.exec("PRAGMA foreign_keys = OFF");
  const db = fakeD1(raw) as unknown as D1Database, id = await createFilmFromScript(db, "u1", { title: "Queue", script: SCRIPT });
  const now = async () => filmNow(db, id, (await getFilmPlan(db, id))!), n = await now();
  for (const w of wantedOf(n.film, n.finds, n.clips)) {
    /* As the home downloader sends them: three seconds before the part, and four after. */
    await addFilmClip(db, { projectId: id, ref: w.ref, key: `u/${new URL(w.find.url).searchParams.get("v")}.mp4`, mime: "video/mp4", durMs: 11_000, startMs: 3000, stock: { credit: "x", url: w.find.url, licence: FETCHED_TERMS, note: "" }, ...(w.cut !== undefined ? { cut: w.cut } : {}), ...(w.find.crop ? { crop: w.find.crop } : {}), ...(w.find.look ? { look: w.find.look } : {}) });
    if (w.spoken) raw.prepare("UPDATE film_clips SET own_sound = 1 WHERE project_id = ? AND section = ? AND block = ?").run(id, w.ref.section, w.ref.i);
  }
  const looked: Tile[][] = [], server = (look = true) => connectServer(db, "u1", "g1", "https://x.test", look ? async (_id, tiles) => { looked.push(tiles); return new Uint8Array([255, 216, 255]); } : null);
  return { raw, db, id, now, looked, server, call: async (name: string, a: Record<string, unknown> = {}) => server().call(name, { film_id: id, ...a }) };
}
const text = (r: ToolResult) => (r.content[0] as { text: string }).text;

test("ACCEPTANCE: the film as it is on screen, by number, with what is said and seen on each", async () => {
  const w = await world(), r = await w.call("look_at_film");
  assert.equal(r.isError, undefined);
  assert.deepEqual(r.content[1], { type: "image", data: "/9j/", mimeType: "image/jpeg" });
  assert.match(text(r), /Shots 1 to 4 of 4 in “Queue”\.\nThe queue:\n1\. 0:00, on for [\d.]+ seconds \| “Nobody has said one word to me\.” \| seen: A man at a counter\n2\. [^\n]*Three people had[^\n]*\n3\. [^\n]*\nAfter:\n4\. /);
  const [tiles] = w.looked, n = await w.now();
  assert.deepEqual(tiles.map((t) => t.key), ["u/counter0000.mp4", "u/street00000.mp4", null, "u/bus00000000.mp4"], "the one that is on in the middle of a shot; a drawing has no file");
  assert.ok(Math.abs(tiles[0].at - (3 + numbered(n)[0].play!.dur / 2)) < 0.01);
  assert.deepEqual(tiles[0].box, [0, 0.1, 0.8, 0.9], "in the framing it is shown in");
  assert.match(tiles[3].label, /^Shot 4, \d:\d\d$/);
});

test("a long film is seen a dozen shots at a time", async () => {
  const w = await world();
  await w.server().call("add_to_film", { film_id: w.id, script: `# More\n\n${Array.from({ length: 30 }, (_, k) => `This is line number ${k} of a good many that are said here.`).join("\n\n")}` });
  const n = await w.now(), a = seeFilm(n, 1), b = seeFilm(n, a.last + 1), end = seeFilm(n, 9999);
  assert.deepEqual([a.first, a.last, a.tiles.length, b.first], [1, TILES_MOST, TILES_MOST, TILES_MOST + 1]);
  assert.deepEqual([end.first, end.last], [end.of, end.of]);
  assert.match(text(await w.call("look_at_film")), new RegExp(`from_shot ${TILES_MOST + 1}\\.`));
});

test("one shot is seen across its part of the video and either side, by the video's own times", async () => {
  const w = await world(), s = seeShot(await w.now(), 1)!;
  assert.equal(s.tiles.length, TILES_MOST);
  assert.deepEqual([s.tiles[0].at, s.tiles[0].label], [0, "10:17"], "three seconds before 10:20");
  assert.ok(s.tiles.some((t) => /^10:2\d(\.\d)?, in the shot$/.test(t.label)));
  assert.ok(!/in the shot/.test(s.tiles.at(-1)!.label));
  assert.match(s.lines[0], /^Shot 1 uses 10:20 to 10:2\d.* The file here has 10:17 to 10:28 of it\.$/);
  assert.equal((await w.call("look_at_shot", { shot: 3 })).isError, true, "a drawing has no video");
});

test("ACCEPTANCE: one shot is changed, the one that was meant, and nothing else is", async () => {
  const w = await world(), before = filmScript(await w.now()), line = "Three people had, and he had walked away from all of them.";
  const wrong = await w.call("change_shot", { shot: 1, starts: "Three people", text: line });
  assert.ok(wrong.isError && /isn't the one that starts like that/.test(text(wrong)) && /Nobody has said/.test(text(wrong)));
  assert.equal(filmScript(await w.now()), before);
  const ok = await w.call("change_shot", { shot: 2, starts: "three people had", text: `${line}\n[freeze]\n[music down]` });
  assert.equal(ok.isError, undefined, text(ok));
  assert.match(text(ok), /It was:\nThree people had[^\n]*\n\[freeze\]\n\[then: /);
  assert.equal(filmScript(await w.now()), before.replace(/\n\[then: [^\]]*\]/, "\n[music down]"));
  assert.equal((await w.now()).clips.filter((c) => c.ref.i === 0).length > 0, true, "the others keep their clips");
  assert.deepEqual({ ...w.raw.prepare("SELECT tool, says FROM connect_log ORDER BY at DESC LIMIT 1").get() }, { tool: "change_shot", says: "Changed shot 2 of “Queue”" }, "and the page says who did it");
  assert.equal((await w.server().call("put_script_back", { film_id: w.id })).isError, undefined);
  assert.equal(filmScript(await w.now()), before);
});

test("a section's first shot keeps what is written over it, and a loose link in one is sent back", async () => {
  const w = await world(), n = await w.now(), p = withPart(n, { section: n.film.sections[0].id, i: 0 }, null)!;
  assert.match(p.was, /^\[hold music\]\n\n"Nobody/);
  assert.equal(p.script, SCRIPT);
  assert.equal((await w.call("change_shot", { shot: 4, starts: "He went home", text: "He went home. https://example.com/a-page-about-it" })).isError, true);
  assert.equal((await w.call("change_shot", { shot: 4, starts: "He went home", text: " " })).isError, true);
});

test("with no machine to read a video, what it says is still said; and somebody else's film is nobody's", async () => {
  const w = await world(), r = await w.server(false).call("look_at_film", { film_id: w.id });
  assert.ok(r.content.length === 1 && /1\. 0:00/.test(text(r)) && /couldn't be read just now/.test(text(r)));
  assert.equal((await connectServer(w.db, "u2", "g2", "https://x.test").call("look_at_film", { film_id: w.id })).isError, true);
  assert.equal(await lookSheet({} as never, "p", []), null);
});

test("reading a film says what is worth another look in its pace, by the shots' numbers", async () => {
  const w = await world();
  await w.server().call("add_to_film", { film_id: w.id, script: `# More\n\n"One."\n[clip: Him | ${v("a")} | 0:01-0:04 | own sound]\n\n"Two."\n[clip: Him | ${v("b")} | 0:01-0:04 | own sound]\n\nThis is a line that goes on for a good long while over one clip of a street, with nothing to cut to, for as long as it takes to say all of these words, and then some more of them.\n[clip: The street | ${v("c")} | 0:01-0:04]` });
  const n = await w.now();
  for (const x of wantedOf(n.film, n.finds, n.clips)) {
    await addFilmClip(w.db, { projectId: w.id, ref: x.ref, key: `m/${x.ref.i}.mp4`, mime: "video/mp4", durMs: 60_000, startMs: 0, stock: { credit: "x", url: x.find.url, licence: FETCHED_TERMS, note: "" } });
    if (x.spoken) w.raw.prepare("UPDATE film_clips SET own_sound = 1 WHERE project_id = ? AND section = ? AND block = ?").run(w.id, x.ref.section, x.ref.i);
  }
  const all = numbered(await w.now()), long = all.find((x) => x.title === "More" && (x.play?.dur ?? 0) > 8)!;
  assert.match(text(await w.call("get_film")), new RegExp(`Worth another look:\\n- 1 line has one clip under it for more than 8 seconds\\. Cut to another clip part of the way through\\. Shot ${long.n} at \\d:\\d\\d: \\d+ seconds\\.`));
});
