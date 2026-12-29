/**
 * A CLIP THAT CARRIES ON (decision 172).
 *
 * Acceptance in the person's terms: I use one long video all through the
 * film. Each time it comes back it goes on from where it was, with nothing
 * missed and nothing twice, and it still does after I change the film.
 */
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { CARRY, carried, carries, mayCarry } from "../src/film-carry.ts";
import { addFilmClip } from "../src/film-clips.ts";
import { cuesIn } from "../src/film-cues.ts";
import { changeOver, overAt } from "../src/film-over-change.ts";
import { onScreenS } from "../src/film-pace.ts";
import { shotsNow } from "../src/film-player.ts";
import { addToFilm, createFilmFromScript, filmNow, getFilmPlan } from "../src/film-store.ts";
import { swapIn } from "../src/film-swap-store.ts";
import { filmScript } from "../src/film-write.ts";
import { attachFetched, wantedOf } from "../src/home-fetch.ts";
import { CARRY_OFF, CARRY_ON, overBlock } from "../src/ui/pages/over.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

const V = "https://www.youtube.com/watch?v=aaaaaaaaaaa", W = "https://www.youtube.com/watch?v=bbbbbbbbbbb";
const SCRIPT = `# One\n\nHe got in the car and he drove for an hour that night.\n[clip: The drive | ${V} | 2:00-2:30 | A | free]\n\nSomething else was going on.\n[clip: Else | ${W} | 0:05-0:15 | B | free]\n\n# Two\n\nHe had an hour to think about what he was going to say.\n[clip: The drive goes on | https://youtu.be/aaaaaaaaaaa | carry on | A | free]\n\n[quiet: Still driving | ${V} | carry on | A | free | 6 seconds]`;
async function film(script = SCRIPT) {
  const raw = new DatabaseSync(":memory:");
  realSchema(raw);
  raw.exec("PRAGMA foreign_keys = OFF");
  const db = fakeD1(raw) as unknown as D1Database, id = await createFilmFromScript(db, "u1", { title: "One", script });
  const plan = async () => (await getFilmPlan(db, id))!, now = async () => filmNow(db, id, await plan());
  return { raw, db, id, plan, now };
}
const starts = (n: Awaited<ReturnType<typeof filmNow>>) => n.film.sections.flatMap((s) => s.blocks.map((b, i) => ({ at: n.finds.find((f) => f.ref.section === s.id && f.ref.i === i)?.startS, on: onScreenS(b) })));
const near = (a: number | undefined, b: number, why = "") => assert.ok(a !== undefined && Math.abs(a - b) < 0.002, `${why} ${a}, ${b}`);

test("ACCEPTANCE: each goes on from where the one before it stopped, across sections, whichever way the link is written", async () => {
  const n = await (await film()).now(), [a, b, c, d] = starts(n);
  assert.deepEqual([a.at, b.at], [120, 5]);
  near(c.at, 120 + a.on, "on from the first");
  near(d.at, 120 + a.on + c.on, "and from the second");
  assert.ok(n.finds.filter((f) => f.look?.carry).every((f) => f.tillS === undefined));
  const w = wantedOf(n.film, n.finds, n.clips);
  assert.deepEqual(w.map((x) => x.find.startS), [a.at, b.at, c.at, d.at], "and that is what is fetched");
});

test("change the film and it is still where it was left: a longer line, a shot taken out", async () => {
  const f = await film(), was = starts(await f.now()), script = filmScript(await f.now());
  assert.ok(script.includes("| carry on |") && !/carry on[^\]]*\d:\d\d/.test(script), script);
  await swapIn(f.db, f.id, script.replace("that night.", "that night, and then he drove for another one."), "One", Date.now(), true);
  const longer = starts(await f.now());
  assert.ok(longer[0].on > was[0].on);
  near(longer[2].at, 120 + longer[0].on);
  await swapIn(f.db, f.id, filmScript(await f.now()).replace(/He had an hour[\s\S]*?\]\n\n/, ""), "One", Date.now() + 5, true);
  const fewer = starts(await f.now());
  assert.equal(fewer.length, 3);
  near(fewer[2].at, 120 + fewer[0].on);
});

test("the file that was fetched is played from the new place while that is in it, and asked for again when it isn't", async () => {
  const f = await film(), n = await f.now(), at = starts(n)[2].at!, ref = { section: n.film.sections[1].id, i: 0 };
  const cols = (f.raw.prepare("PRAGMA table_info(home_fetch_jobs)").all() as Array<{ name: string; notnull: number; dflt_value: unknown; type: string }>).filter((c) => c.notnull && c.dflt_value === null && c.name !== "from_s");
  const file = (key: string, from: number) => f.raw.prepare(`INSERT INTO home_fetch_jobs (${[...cols.map((c) => c.name), "r2_key", "from_s"].join(", ")}) VALUES (${[...cols, 1, 1].map(() => "?").join(", ")})`).run(...cols.map((c) => (c.name === "id" ? key : c.type === "INTEGER" || c.type === "REAL" ? 1 : "x")), key, from);
  file("k1", at - 3);
  const put = (fromS: number, durS: number, key = "k1") => addFilmClip(f.db, { projectId: f.id, ref, key, mime: "video/mp4", durMs: durS * 1000, startMs: fromS * 1000, stock: { credit: "A", url: "https://youtu.be/aaaaaaaaaaa", licence: "x", note: "" }, look: { carry: true } });
  await put(1, 40);
  const playing = async () => shotsNow(await f.now()).find((s) => s.section === ref.section && s.shot === 1)!.clip?.fromS;
  near(await playing(), 3, "three seconds into its file, whatever it was put on at");
  await swapIn(f.db, f.id, filmScript(await f.now()).replace("that night.", "that night, and then he drove for another one."), "One", Date.now(), true);
  const now = await f.now(), moved = starts(now)[2].at!;
  assert.ok(moved > at + 1);
  near(await playing(), moved - (at - 3), "and further into it when the film before it is longer");
  f.raw.prepare("UPDATE film_clips SET dur_ms = 4000").run();
  const short = await f.now();
  assert.equal(short.clips.length, 0);
  assert.notEqual(short.film.sections[1].blocks[0].picture.status, now.film.sections[1].blocks[0].picture.status, "and the film doesn't say it has a picture there");
  assert.ok(wantedOf(short.film, short.finds, short.clips).some((w) => w.ref.section === ref.section && w.ref.i === 0 && Math.abs(w.find.startS - moved) < 0.01));
  f.raw.prepare("UPDATE film_clips SET dur_ms = 40000, r2_key = 'their-own'").run();
  assert.equal((await f.now()).clips.length, 1, "a file they put on themselves plays as it is");
});

test("a stretch that arrives when the place has moved a little still goes on, if the place is in it", async () => {
  const f = await film(), n = await f.now(), find = n.finds.find((x) => x.look?.carry)!, job = { project_id: f.id, section: find.ref.section, block: find.ref.i, url: find.url, at_s: find.startS - 0.4, from_s: find.startS - 3, seconds: 30, r2_key: "k", channel: "A", title: null } as never;
  assert.equal((await attachFetched(f.db, job, { find, kind: "wanted", hasClip: false, sync: false })).onShot, true);
  assert.equal((await attachFetched(f.db, { ...(job as object), from_s: find.startS + 5 } as never, { find, kind: "wanted", hasClip: false, sync: false })).onShot, false);
  assert.equal((await attachFetched(f.db, job, { find: { ...find, look: undefined }, kind: "wanted", hasClip: false, sync: false })).onShot, false, "and only where it carries on");
});

test("what can't carry on is said, in the words of what to write instead", async () => {
  const says = (cue: string) => cuesIn(`A line.\n${cue}`).problems[0] ?? "";
  assert.match(says(`[clip: x | ${V} | carry on | 0:10-0:20 | A]`), /has a time and also carries on/);
  assert.match(says(`[clip: x | ${V} | 0:01-0:03 | A]\n[then: ${V} | carry on]`), /only a clip on its own/);
  assert.match(says(`[clip: x | ${V} | carry on | A | own sound]`), /Write it as \[quiet/);
  assert.match(says(`[clip: x | ${V} | carry on | freeze]`), /carries on and is stopped/);
  assert.match(cuesIn(`[quiet: x | ${V} | carry on | A]`).problems[0], /say how many seconds/);
  assert.deepEqual(cuesIn(`[quiet: x | ${V} | carry on | A | own sound | 6 seconds]`).problems, []);
  await assert.rejects(film(`A line.\n[clip: x | ${V} | carry on | A]`), /nothing before it in the film uses that video/);
  for (const w of ["carry on", "carries on", "continues", "it carries on", "picks up where it last stopped", "picks up where it left off"]) assert.ok(CARRY.test(w), w);
  assert.ok(!CARRY.test("Carry On Films"));
});

test("a title just before it is over the video going on, and the shot goes on from there", async () => {
  const f = await film(SCRIPT.replace("[quiet: Still driving", "[title: Later | 3 seconds]\n\n[quiet: Still driving")), n = await f.now(), all = starts(n);
  near(all[4].at, 120 + all[0].on + all[2].on + all[3].on);
  const over = starts(await (await film(SCRIPT.replace("[quiet: Still driving", "[title: Later | 3 seconds]\n\n[quiet: Still driving").replace("6 seconds]", "6 seconds]\n[on screen: Still going]"))).now());
  near(over[4].at, 120 + over[0].on + over[2].on, "one with words on it isn't under a title");
});

test("a part put on the end of a film goes on from what is in it already", async () => {
  const f = await film(), was = starts(await f.now()).at(-1)!;
  await addToFilm(f.db, f.id, `# Three\n\nHe was nearly there.\n[clip: The drive | ${V} | carry on | A | free]`);
  near(starts(await f.now()).at(-1)!.at, was.at! + was.on);
});

test("a stopped one doesn't move it on, a slowed one moves it on by less, and a film with none is left alone", async () => {
  const f = await film(SCRIPT.replace("| 2:00-2:30 |", "| 2:00-2:30 | slow 50 |").replace(`[clip: Else | ${W} | 0:05-0:15 | B | free]`, "[freeze]")), [a, , c] = starts(await f.now());
  near(c.at, 120 + a.on * 0.5);
  const none = await (await film(`A line.\n[clip: x | ${V} | 0:10-0:20 | A]`)).now(), all = carried(none.film, none.finds, none.clips, new Map());
  assert.equal(carries(none.finds), false);
  assert.deepEqual(all.finds, none.finds);
});

test("by hand: offered where its video has been on before, and taken off it stays where it had got to", async () => {
  const f = await film(SCRIPT.replace("| carry on | A | free]\n\n[quiet", "| 9:00-9:20 | A | free]\n\n[quiet")), n = await f.now(), one = n.film.sections[0].id, two = n.film.sections[1].id, project = { id: f.id, title: "One" };
  assert.deepEqual([mayCarry(n, { section: one, i: 0 }), mayCarry(n, { section: one, i: 1 }), mayCarry(n, { section: two, i: 0 }), mayCarry(n, { section: two, i: 1 })], [null, null, { on: false }, { on: true }]);
  const ref = { section: two, i: 0 }, press = async (does: string) => changeOver(f.db, project, await f.plan(), ref, { does, text: "", on: "", k: 0 });
  assert.ok(overBlock(f.id, "x", overAt(n, ref)!).includes(`>${CARRY_ON}</button>`));
  await press("carry");
  const on = starts(await f.now());
  near(on[2].at, 120 + on[0].on);
  assert.ok(overBlock(f.id, "x", overAt(await f.now(), ref)!).includes(`>${CARRY_OFF}</button>`));
  await press("carry-off");
  assert.ok(Math.abs(starts(await f.now())[2].at! - on[2].at!) < 0.06 && !(await f.now()).finds.find((x) => x.ref.section === two && x.ref.i === 0)!.look?.carry);
});
