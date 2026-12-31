/**
 * THE FIRST EDITING MOVES (decisions 204 to 206).
 *
 * Acceptance in the person's terms: a shot is black and white until the word
 * I choose and then its colour comes in; a montage is asked for by what it is
 * for, and paces itself; a line crosses the screen from a place then to the
 * same place now; and my biggest line is said with nothing under it, and the
 * picture stays after it.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { addFilmClip } from "../src/film-clips.ts";
import { applyEdits, quickEdit } from "../src/film-edit.ts";
import { BUILD_LEAST_S, buildStarts, listStarts, MELT_S, MONTAGE_LOOK, montageMarks, montageOf, WIPE_S, type MontageShot } from "../src/film-montage.ts";
import { whenSaid } from "../src/film-over.ts";
import { musicLevel } from "../src/film-music.ts";
import { changeOver, overAt } from "../src/film-over-change.ts";
import { LAND_S, onScreenS } from "../src/film-pace.ts";
import { playerShots, shotsNow } from "../src/film-player.ts";
import { filmRenderPlan, montageShot } from "../src/film-render.ts";
import { scriptToFilm } from "../src/film-script.ts";
import { createFilmFromScript, filmNow, getFilmPlan } from "../src/film-store.ts";
import { toldIn, toldSaid } from "../src/film-told.ts";
import { colourAt, FLOOD_S, toneAt } from "../src/film-tone.ts";
import { watchFilm } from "../src/film-watch.ts";
import { filmScript } from "../src/film-write.ts";
import { overBlock } from "../src/ui/pages/over.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

const photo = (k: number, more = "", head = "then") => `[${head}: Picture ${k} | https://example.org/${k} | A | public domain${more}]`;
async function film(script: string, files = 0) {
  const raw = new DatabaseSync(":memory:");
  realSchema(raw);
  raw.exec("PRAGMA foreign_keys = OFF");
  const db = fakeD1(raw) as unknown as D1Database, id = await createFilmFromScript(db, "u1", { title: "One", script }), now = async () => filmNow(db, id, (await getFilmPlan(db, id))!);
  const n = await now(), s = n.film.sections[0];
  for (let k = 0; k < files; k++) await addFilmClip(db, { projectId: id, ref: { section: s.id, i: 0 }, key: `p${k + 1}.jpg`, mime: "image/jpeg", durMs: null, cut: k, stock: { credit: "A", url: `https://example.org/${k + 1}`, licence: "public domain" } } as Parameters<typeof addFilmClip>[1]);
  const press = async (ask: Record<string, unknown>, i = 0) => changeOver(db, { id, title: "One" }, (await getFilmPlan(db, id))!, { section: s.id, i }, { text: "", on: "", k: 0, ...ask } as Parameters<typeof changeOver>[4]);
  return { db, id, now, press, ref: { section: s.id, i: 0 }, script: async () => filmScript(await now()) };
}

test("there is no colour until the word, then all of it a moment later, and a shot can stay grey", () => {
  const on = toneAt({ as: "arrives", on: "green" }, 6, 2);
  assert.deepEqual(on, { from: 2, till: 2 + FLOOD_S });
  assert.deepEqual([colourAt(0, on), colourAt(2, on), colourAt(2 + FLOOD_S, on), colourAt(6, on)], [0, 0, 1, 1]);
  assert.ok(Math.abs(colourAt(2 + FLOOD_S / 2, on) - 0.5) < 1e-9);
  const slow = toneAt({ as: "arrives" }, 10, null);
  assert.deepEqual([colourAt(1, slow), colourAt(9, slow)], [0, 1]);
  assert.equal(colourAt(5, toneAt({ as: "grey" }, 6, null)), 0);
  /* On the last word of a line there is still a shot left for it to come in on. */
  const late = toneAt({ as: "arrives", on: "x" }, 4, 4);
  assert.ok(late.from! < late.till! && late.till! <= 4);
});

test("a script asks for it, in either spelling, and it reaches the page and the file", async () => {
  const f = await film(`Fly over it today, and it is green.\n${photo(1, "", "photo")}\n[color arrives: on "green"]\n\nBefore that there was nothing.\n[black and white]`, 1), n = await f.now(), shots = shotsNow(n);
  const lit = shots.filter((s) => s.section);
  assert.ok(lit[0].tone!.from! > 1 && lit[0].tone!.till! > lit[0].tone!.from!, "it comes on the word and not at the start");
  assert.deepEqual(lit[1].tone, {});
  assert.ok(lit[0].dur >= lit[0].tone!.from! + FLOOD_S, "and is all there before the shot is over");
  const cuts = filmRenderPlan(shots).cuts;
  assert.deepEqual(cuts[0].tone, lit[0].tone);
  assert.deepEqual(cuts[1].tone, {});
  assert.ok((await f.script()).includes('[colour arrives: on "green"]') && (await f.script()).includes("[black and white]"));
  /* A word that isn't there is said, and so is asking twice. */
  const no = (script: string): string => { try { scriptToFilm({ title: "T", script } as Parameters<typeof scriptToFilm>[0]); return ""; } catch (e) { return (e as Error).message; } };
  assert.match(no('It is green.\n[colour arrives: on "blue"]'), /“blue” isn’t in the words above/);
  assert.match(no("It is green.\n[black and white]\n[colour arrives]"), /says twice what its colour does/);
  assert.match(no('It is green.\n[black and white]\n[colour arrives: on "green"]'), /says twice what its colour does/);
});

test("the shot's page takes it on and off, and says when a word isn't in the line", async () => {
  const f = await film("Fly over it today, and it is green.");
  assert.equal(await f.press({ does: "arrives", on: "purple" }), "words");
  assert.equal(await f.press({ does: "arrives", on: "green" }), null);
  let n = await f.now();
  assert.deepEqual(n.film.sections[0].blocks[0].own?.over?.tone, { as: "arrives", on: "green" });
  assert.match(overBlock("p", "s:0", overAt(n, f.ref)!), /The colour comes in[\s\S]*value="tone-off"|value="tone-off"[\s\S]*The colour comes in/);
  await f.press({ does: "tone-off" });
  n = await f.now();
  assert.equal(n.film.sections[0].blocks[0].own?.over?.tone, undefined);
  assert.match(overBlock("p", "s:0", overAt(n, f.ref)!), /value="grey"[\s\S]*value="arrives"/);
});

test("building up, each picture is on for less time than the one before, on the beat when there is one", () => {
  const at = buildStarts(8, 6), on = [...at.slice(1), 8].map((t, k) => t - at[k]);
  for (let k = 1; k < on.length; k++) assert.ok(on[k] < on[k - 1], `${on}`);
  assert.ok(on.at(-1)! >= BUILD_LEAST_S - 0.01 && on[0] > on.at(-1)! * 3);
  const beats = Array.from({ length: 18 }, (_, k) => Math.round((0.1 + k * 0.5) * 1000) / 1000), hit = buildStarts(9, 6, beats);
  assert.ok(hit.slice(1).every((t) => beats.includes(t)), `${hit}`);
  assert.ok(hit.every((t, k) => !k || t - hit[k - 1] >= BUILD_LEAST_S - 0.03));
});

test("a list brings each picture up as its thing is named, and says nothing when the line names too few", () => {
  const line = "He sold the cattle, the tractor, and the piano.", at = listStarts(line, 6, 3)!;
  const where = (w: string) => (line.indexOf(w) / (line.length + 1)) * 6;
  assert.ok(Math.abs(at[1] - where("the tractor")) < 0.02 && Math.abs(at[2] - where("the piano")) < 0.02, `${at}`);
  assert.equal(listStarts("Nothing to name here at all.", 6, 3), null);
  assert.ok(Math.abs(listStarts("In spring it was wheat, corn, and oats.", 6, 2)![1] - (34 / 40) * 6) < 0.1, "what comes before the list goes with its first thing");
});

test("a line crosses the screen from then to now, whichever of the two is a video, and two videos cut", () => {
  const m = (a: object, b: object, join: MontageShot["join"] = "wipe"): MontageShot => ({ dur: 6, join, cuts: [{ image: "/then.jpg", credit: null, corner: "1935", ...a }, { image: "/now.jpg", credit: null, corner: "2026", ...b }], ...MONTAGE_LOOK });
  const v = { video: true as const }, span = Math.min(WIPE_S, 0.66 * 3), top = (s: string) => /<svg x="([\d.]+)" y="0" width="([\d.]+)"[^>]*>.*?href="([^"]+)"/.exec(s)?.slice(1);
  const mid = montageMarks(m({}, {}), 3 + span / 2);
  assert.deepEqual(top(mid), ["480.0", "480.0", "/then.jpg"], "half way, the old picture has the right half");
  assert.ok(mid.includes(">1935<") && mid.includes(">2026<"));
  assert.equal(top(montageMarks(m({}, {}), 2.9)), undefined);
  /* With room for it, it takes as long as it says. */
  const long = { ...m({}, {}), dur: 12 };
  assert.ok(top(montageMarks(long, 6 + WIPE_S - 0.1)) && !top(montageMarks(long, 6 + WIPE_S + 0.02)));
  assert.equal(top(montageMarks(m({}, {}), 3 + span + 0.05)), undefined);
  /* The old one a video: the new still arrives over it before the change, from the left. */
  assert.deepEqual(top(montageMarks(m(v, {}), 3 - span / 2)), ["0.0", "480.0", "/now.jpg"]);
  assert.deepEqual(top(montageMarks(m({}, v), 3 + span / 2)), ["480.0", "480.0", "/then.jpg"]);
  assert.equal(montageMarks(m(v, v), 3.5).includes("<svg"), false);
  /* Time passing: the one going is over the one coming, and thins out. */
  const melting = (t: number) => Number(/<g opacity="([\d.]+)"/.exec(montageMarks(m({}, {}, "melt"), t))?.[1] ?? -1);
  assert.equal(melting(3 + MELT_S / 2), 0.5);
  assert.ok(melting(3.1) > melting(3.6) && melting(3 + MELT_S + 0.05) === -1);
  /* It names nothing outside itself: the encoder is sent its source. */
  const alone = new Function("__name", "return (" + montageMarks.toString() + ")")((f: unknown) => f) as typeof montageMarks;
  assert.equal(alone(m({}, {}), 3.7), montageMarks(m({}, {}), 3.7));
});

test("a script asks for a montage by what it is for, one thing at a time, and it comes back as it was", async () => {
  for (const s of ["building up", "a list", "time passing", "then and now"]) assert.equal(toldSaid(toldIn("montage", s) as never), `[montage: ${s}]`);
  assert.equal(toldSaid(toldIn("montage", "on the music | getting faster") as never), "[montage: building up | on the music]");
  assert.match(String(toldIn("montage", "a list | building up")), /one thing at a time/);
  assert.equal(montageOf({ does: "sideways" }), null);
  const f = await film(`This is their yard, and this is it now.\n${photo(1, " | corner 1935", "photo")}\n${photo(2, ' | corner 2026 | on "now"')}\n[montage: then and now]`, 2), n = await f.now(), shot = shotsNow(n).find((s) => s.montage)!;
  assert.equal(shot.montage!.join, "wipe");
  /* It is across as the word is said, so it sets off before it. */
  const e = shot.montage!.edges![1], word = (whenSaid("This is their yard, and this is it now.", "now", n.film.sections[0].blocks[0].dur) ?? 0);
  assert.ok(Math.abs(e + Math.min(WIPE_S, 0.66 * Math.min(e, shot.dur - e)) - word) < 0.05, `${e} ${word}`);
  const sent = montageShot(shot);
  assert.deepEqual([sent.join, sent.cuts.map((c) => c.corner)], ["wipe", ["1935", "2026"]]);
  assert.ok((await f.script()).includes("[montage: then and now]"));
});

test("let it land: everything stops before the line, nothing plays under it, and the picture stays after it", async () => {
  const lines = (land: string) => `Everybody was told it would last.\n\nThe one thing that can not be used up.${land}\n\nAnd then it was gone.`;
  const plain = await film(lines("")), landed = await film(lines("\n[let it land]")), at = async (f: typeof plain) => { const n = await f.now(); return { n, b: n.film.sections[0].blocks, shots: playerShots(n.film, n as never) }; };
  const a = await at(plain), b = await at(landed), i = b.b.findIndex((x) => x.own?.over?.land);
  assert.ok(i > 0);
  assert.ok(Math.abs(b.b[i].breath! - LAND_S) < 0.01, `${b.b[i].breath}`);
  assert.ok(onScreenS(b.b[i]) > onScreenS(a.b[i]) + 1.5);
  assert.ok(onScreenS(b.b[i - 1]) > onScreenS(a.b[i - 1]), "a moment of nothing before it");
  const shots = shotsNow(b.n).filter((s) => s.section);
  assert.equal(musicLevel(shots[i]), 0);
  assert.ok(shots[i - 1].dead !== undefined && musicLevel(shots[i + 1]) > 0, "it stops before, and is back after");
  assert.ok((await landed.script()).includes("[let it land]"));
  /* The last line of a film is where it is most often wanted. */
  const last = await film("Nobody knew.\n\nThat can not be used up.\n[let it land]"), z = (await last.now()).film.sections.at(-1)!.blocks.at(-1)!;
  assert.ok((z.breath ?? 0) >= LAND_S - 0.01);
  /* And its page takes it off. */
  assert.match(overBlock("p", "s:1", overAt(b.n, { ...landed.ref, i })!), /value="land-off"/);
  await landed.press({ does: "land-off" }, i);
  assert.equal((await at(landed)).b[i].own?.over?.land, undefined);
});

test("said in the conversation, each goes on the shot that is meant", async () => {
  const f = await film(`Fly over it today, and it is green.\n${photo(1, "", "photo")}\n${photo(2)}`), w = watchFilm(await f.now());
  assert.deepEqual(quickEdit("make it black and white", w, 1), { shot: 1, do: "black_and_white" });
  assert.deepEqual(quickEdit('let the colour come in on "green"', w, 1), { shot: 1, do: "colour_arrives", on: "green" });
  assert.deepEqual(quickEdit("let it land", w, 1), { shot: 1, do: "let_it_land" });
  const did = applyEdits(w, [{ shot: 1, do: "black_and_white" }, { shot: 1, do: "colour_arrives", on: "green" }, { shot: 1, do: "let_it_land" }, { shot: 1, do: "montage", text: "then and now" }]);
  assert.deepEqual(did.cant, []);
  assert.ok(did.script.includes('[colour arrives: on "green"]') && !did.script.includes("[black and white]") && did.script.includes("[let it land]") && did.script.includes("[montage: then and now]"));
  assert.equal(applyEdits(w, [{ shot: 1, do: "montage", text: "sideways" }]).cant.length, 1);
});

test("the page and the encoder take the colour out by the same sum", () => {
  const player = readFileSync(join(import.meta.dirname, "../src/ui/pages/film-player.ts"), "utf8"), encoder = readFileSync(join(import.meta.dirname, "../container/render.mjs"), "utf8");
  assert.ok(player.includes("${colourAt.toString()}") && /tones\(sh, lt\);\n\s+crossing\(sh, lt\);/.test(player));
  assert.ok(encoder.includes("hue=s='${comes ? `${d}*${d}*(3-2*${d})` : \"0\"}'"));
});
