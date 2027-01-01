/**
 * TO WHITE, OR TO BLACK (decision 223), in the person's terms: the picture
 * goes on the word I say, is gone before the shot is over, comes back with the
 * next one, and a script, the shot's page and a sentence all ask for it.
 */
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { applyEdits, quickEdit } from "../src/film-edit.ts";
import { changeOver } from "../src/film-over-change.ts";
import { FADE_LEAST_S, FADE_S, fadeAt, goneAt } from "../src/film-fade.ts";
import { addFilmClip } from "../src/film-clips.ts";
import { overAt } from "../src/film-over-change.ts";
import { scriptToFilm } from "../src/film-script.ts";
import { filmScript } from "../src/film-write.ts";
import { overBlock } from "../src/ui/pages/over.ts";
import { overOf } from "../src/film-over.ts";
import { shotsNow } from "../src/film-player.ts";
import { filmRenderPlan } from "../src/film-render.ts";
import { createFilmFromScript, filmNow, getFilmPlan } from "../src/film-store.ts";
import { watchFilm } from "../src/film-watch.ts";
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


test("it starts on the word, is all gone a little over a second later, never in a flash, and stays gone", () => {
  const f = fadeAt({ to: "white", on: "sun" }, 6, 2);
  assert.deepEqual(f, { to: "white", from: 2, till: 2 + FADE_S });
  assert.deepEqual([goneAt(0, f), goneAt(2, f), goneAt(2 + FADE_S / 2, f), goneAt(2 + FADE_S, f), goneAt(6, f)].map((n) => Math.round(n * 1000) / 1000), [0, 0, 0.5, 1, 1]);
  /* With no word it is the end of the shot; on the last word of a line, there is still time for it. */
  assert.deepEqual(fadeAt({ to: "black" }, 6, null), { to: "black", from: 6 - FADE_S, till: 6 });
  const late = fadeAt({ to: "black", on: "x" }, 4, 3.95);
  assert.ok(late.till - late.from >= FADE_LEAST_S - 1e-9 && late.till <= 4);
});

test("ACCEPTANCE: a script asks for it, the page and the file have it at the same moments, and the next shot comes back", async () => {
  const f = await film(`And then the whole of the sky was gone.\n${photo(1, "", "photo")}\n[fade to black: on "sky"]\n\nNobody came back.\n[to white]\n\nThat was all.`, 1), n = await f.now(), shots = shotsNow(n).filter((s) => s.section);
  assert.ok(shots[0].fade!.to === "black" && shots[0].fade!.from > 0.5 && shots[0].dur >= shots[0].fade!.till);
  assert.equal(shots[1].fade!.to, "white");
  assert.ok(Math.abs(shots[1].fade!.till - shots[1].dur) < 0.01);
  assert.equal(shots[2].fade, undefined);
  assert.deepEqual(filmRenderPlan(shots).cuts.map((c) => c.fade), shots.map((s) => s.fade));
  const script = await f.script();
  assert.ok(script.includes('[to black: on "sky"]') && script.includes("[to white]"));
  const no = (script: string): string => { try { scriptToFilm({ title: "T", script } as Parameters<typeof scriptToFilm>[0]); return ""; } catch (e) { return (e as Error).message; } };
  assert.match(no('It is gone.\n[to black: on "blue"]'), /“blue” isn’t in the words above/);
  assert.match(no("It is gone.\n[to black]\n[to white]"), /once\. Keep one of them/);
  assert.match(no('It is gone.\n[to black]\n[to white: on "gone"]'), /once\. Keep one of them/);
  assert.equal(overOf({ fade: { to: "red" } }), null);
  assert.equal(overOf({ fade: { to: "white", fast: true } }), null);
});

test("on the last word of a line the shot is given the time for it", async () => {
  const plain = shotsNow(await (await film("And then it was gone.")).now())[0].dur, s = shotsNow(await (await film('And then it was gone.\n[to black: on "gone"]')).now())[0];
  assert.ok(s.dur > plain && s.fade!.till - s.fade!.from >= FADE_S - 0.01, `${plain} ${s.dur} ${JSON.stringify(s.fade)}`);
});

test("the shot's page puts it on and takes it off, and a sentence does too", async () => {
  const f = await film(`And then the sky was gone.\n${photo(1, "", "photo")}`, 1);
  assert.match(overBlock("p", "s:1", overAt(await f.now(), f.ref)!), /value="white"[^]*value="black"/);
  await f.press({ does: "black", on: "sky" });
  assert.deepEqual((await f.now()).film.sections[0].blocks[0].own?.over?.fade, { to: "black", on: "sky" });
  assert.match(overBlock("p", "s:1", overAt(await f.now(), f.ref)!), /The picture sinks to black[^]*value="fade-off"/);
  await f.press({ does: "fade-off" });
  assert.equal((await f.now()).film.sections[0].blocks[0].own?.over?.fade, undefined);
  const w = watchFilm(await f.now());
  assert.deepEqual(quickEdit('fade to black on "sky"', w, 1), { shot: 1, do: "to_black", on: "sky" });
  assert.deepEqual(quickEdit("brighten it to white", w, 1), { shot: 1, do: "to_white" });
  const did = applyEdits(w, [{ shot: 1, do: "to_black", on: "sky" }, { shot: 1, do: "to_white" }]);
  assert.ok(did.script.includes("[to white]") && !did.script.includes("[to black"), "the last one asked for, and one only");
  assert.equal(applyEdits(w, [{ shot: 1, do: "to_black", on: "elephant" }]).cant.length, 1);
});
