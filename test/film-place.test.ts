/**
 * THE PLACES IN A VIDEO (decision 235), in the person's terms: my clips are
 * put together by where they look to have been filmed; a picture used twice
 * out of two files is said; a section that dissolves into the same place can
 * cut instead; and nothing is looked at until I ask, or twice.
 */
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { addFilmClip } from "../src/film-clips.ts";
import { alike, askPlaces, clipsPlayed, cutThere, lookKey, placeLooks, places, runPlaces, sameStart, SAME_PLACE, toLook, twice } from "../src/film-place.ts";
import { createFilmFromScript, filmNow, getFilmPlan } from "../src/film-store.ts";
import { renderPlaces, type PlaceShot } from "../src/ui/pages/film-place.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

/** A look pointing along some of 768 ways at once: `mix({0: 1, 1: 0.5})`. */
const mix = (w: Record<number, number>): Int8Array => { const v = new Float64Array(768); for (const [k, x] of Object.entries(w)) v[Number(k)] = x; const top = Math.max(...v.map(Math.abs)); return Int8Array.from(v, (x) => Math.round((x / top) * 127)); };
const b64 = (a: Int8Array): string => Buffer.from(a.buffer, a.byteOffset, a.length).toString("base64");

async function film(sections: number[][], who = "me") {
  const raw = new DatabaseSync(":memory:");
  realSchema(raw);
  raw.exec("PRAGMA foreign_keys = OFF");
  const db = fakeD1(raw) as unknown as D1Database;
  let n = 0;
  const id = await createFilmFromScript(db, who, { title: "T", claim: "", script: sections.map((s, k) => `# Part ${k}\n\n${s.map(() => `Line number ${++n} is said here.`).join("\n\n")}`).join("\n\n") });
  const now = async () => filmNow(db, id, (await getFilmPlan(db, id))!), f = (await now()).film;
  for (const [k, s] of sections.entries()) for (const [i, file] of s.entries()) await addFilmClip(db, { projectId: id, ref: { section: f.sections[k].id, i }, key: `u/me/c${file}.mp4`, mime: "video/mp4", durMs: 20_000 } as Parameters<typeof addFilmClip>[1]);
  return { raw, db, id, now };
}

test("the same place is put together, the most used first; a chain of near things isn't one place; what had nothing to see is in none", () => {
  const barn = mix({ 0: 1 }), barn2 = mix({ 0: 1, 1: 0.4 }), barn3 = mix({ 0: 1, 2: 0.5 }), field = mix({ 9: 1 }), field2 = mix({ 9: 1, 8: 0.3 });
  assert.ok(alike(barn, barn2) > SAME_PLACE && alike(barn, field) < 0.1 && Math.abs(alike(barn, barn) - 1) < 1e-9);
  assert.deepEqual(places([field, barn, null, barn2, undefined, field2, barn3]).map((p) => p.at), [[1, 3, 6], [0, 5]]);
  /* Each is like the next and the ends are nothing like each other. */
  const turn = [0, 35, 70, 105, 140].map((d) => mix({ 0: Math.cos((d * Math.PI) / 180), 1: Math.sin((d * Math.PI) / 180) }));
  assert.ok(turn.slice(1).every((t, i) => alike(t, turn[i]) > SAME_PLACE) && alike(turn[0], turn[4]) < 0);
  assert.ok(places(turn).length > 1, "a camera that goes all the way round isn't in one place");
});

test("ACCEPTANCE: looked at only when asked, each file once, in goes of so many; kept, so a second video with the clip asks for nothing", async () => {
  const w = await film([[1, 2, 1], [3]]), on = clipsPlayed(await w.now()), asked: string[] = [];
  assert.deepEqual(on.map((x) => x.clip.key), ["u/me/c1.mp4", "u/me/c2.mp4", "u/me/c1.mp4", "u/me/c3.mp4"]);
  assert.equal(toLook(on, await placeLooks(w.db, "me", on)).length, 3, "one file at one place in it is one look");
  const sent: unknown[] = [];
  assert.equal(await askPlaces(w.db, async (m) => sent.push(m), "me", w.id), true);
  assert.equal(await askPlaces(w.db, async (m) => sent.push(m), "me", w.id), false, "pressed twice it is one job");
  assert.equal(sent.length, 1);
  const ask = async (key: string, _on: string, spans: unknown[]) => { asked.push(key); return spans.map(() => (key.includes("c3") ? null : b64(mix({ [Number(/c(\d)/.exec(key)![1])]: 1 })))); };
  assert.deepEqual(await runPlaces({ DB: w.db }, "me", w.id, ask), { done: 3, left: 0 });
  assert.deepEqual(asked, ["u/me/c1.mp4", "u/me/c2.mp4", "u/me/c3.mp4"]);
  const have = await placeLooks(w.db, "me", on);
  assert.deepEqual(places(on.map((x) => have.get(lookKey(x)))).map((p) => p.at), [[0, 2], [1]]);
  assert.equal(have.get(lookKey(on[3])), null, "looked at, and nothing to see");
  assert.deepEqual(await runPlaces({ DB: w.db }, "me", w.id, ask), { done: 0, left: 0 });
  assert.equal((await placeLooks(w.db, "her", on)).size, 0, "nobody else's");
  assert.deepEqual(await runPlaces({ DB: w.db }, "her", w.id, ask), { done: 0, left: 0 });
});

test("one file that can't be read doesn't lose the rest, and when none can it says so", async () => {
  const w = await film([[1, 2]]), ask = async (key: string, _: string, s: unknown[]) => { if (key.includes("c1")) throw new Error("gone"); return s.map(() => b64(mix({ 2: 1 }))); };
  assert.deepEqual(await runPlaces({ DB: w.db }, "me", w.id, ask), { done: 1, left: 1 });
  await assert.rejects(runPlaces({ DB: w.db }, "me", w.id, ask), /gone/);
});

test("the same picture out of two files is said, with something between them; the same file again and the next shot aren't", async () => {
  const w = await film([[1, 2, 3, 1, 4]]), on = clipsPlayed(await w.now()), same = mix({ 0: 1 }), at = (r: { i: number }) => r.i;
  assert.deepEqual(twice(on, [same, mix({ 5: 1 }), mix({ 6: 1 }), same, same], at), [[0, 4]]);
  assert.deepEqual(twice(on, [same, same, null, null, null], at), []);
  const five = clipsPlayed(await (await film([[1, 2, 3, 4, 5]])).now());
  assert.deepEqual(twice(five, [same, mix({ 5: 1 }), same, mix({ 6: 1 }), same], at), [[0, 2, 4]], "three of one are said once");
});

test("a section that dissolves in where the last one ended can cut instead, as a rule on that shot; one that goes somewhere else is left", async () => {
  const w = await film([[1, 2], [3], [4]]), now = await w.now(), on = clipsPlayed(now), a = mix({ 0: 1 }), b = mix({ 1: 1 }), all = places([b, a, a, b]);
  const refs = sameStart(now, on, all);
  assert.deepEqual(refs, [{ section: now.film.sections[1].id, i: 0 }]);
  assert.equal(await cutThere(w.db, w.id, refs), 1);
  const after = await w.now();
  assert.equal(after.film.sections[1].blocks[0].own?.tin, "cut");
  assert.equal(after.film.sections[2].blocks[0].own?.tin, undefined);
  assert.deepEqual(sameStart(after, on, all), [], "and it isn't offered again");
});

test("the page: nothing looked at is a press, a few places to keep to, and where the rest are", () => {
  const s = (n: number): PlaceShot => ({ at: `s1:${n}`, n, startS: n * 4, src: "/media/a.mp4", fromS: 2, photo: false }), base = { projectId: "p1", of: 9, left: 0, going: false, failed: false, places: [[s(1), s(4), s(9)], [s(2), s(3)], [s(5)], [s(6)], [s(7)]], alike: [], still: [], keep: null, cut: false };
  const first = renderPlaces({ ...base, left: 9, places: [] });
  assert.ok(first.includes('value="look"') && first.includes("Nobody has looked at them yet"));
  const all = renderPlaces(base);
  assert.ok(!all.includes('value="look"') && all.includes("Place 1, 3 shots") && all.includes("Place 2, 2 shots") && !all.includes("Place 3,"));
  assert.ok(all.includes("3 places") && all.includes("4 places") && !all.includes(">5 places<"), "no more than there are");
  const kept = renderPlaces({ ...base, keep: 3 });
  assert.ok(kept.includes("6 shots in the 3 used most, 2 somewhere else."));
});
