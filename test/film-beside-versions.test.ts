/**
 * TWO VERSIONS SIDE BY SIDE (decision 230), in the person's terms: I see what
 * is different between how it was and how it is, and where that is in each.
 */
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { shotsNow } from "../src/film-player.ts";
import { createFilmFromScript, filmNow, getFilmPlan, type FilmNow } from "../src/film-store.ts";
import { swapIn } from "../src/film-swap-store.ts";
import { filmThen, versionsOf } from "../src/film-versions.ts";
import { watchFilm } from "../src/film-watch.ts";
import { differences, renderBeside, type Side } from "../src/ui/pages/film-beside.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

const A = "The grass held the soil for ten thousand years.", B = "Then came the plow.", D = "The wind did the rest of it.", E = "Nobody had planted anything to stop it.";
async function two(was: string[], now: string[]): Promise<[Side, Side]> {
  const raw = new DatabaseSync(":memory:");
  realSchema(raw);
  raw.exec("PRAGMA foreign_keys = OFF");
  const db = fakeD1(raw) as unknown as D1Database, script = (x: string[]) => `# The plow\n\n${x.join("\n\n")}`, id = await createFilmFromScript(db, "me", { title: "T", claim: "", script: script(was) });
  await swapIn(db, id, script(now), "T");
  const side = (n: FilmNow): Side => ({ film: watchFilm(n), shots: shotsNow(n), secs: n.film.totalS, look: {} });
  return [side((await filmThen(db, id, (await versionsOf(db, id))[0].id))!), side(await filmNow(db, id, (await getFilmPlan(db, id))!))];
}
const start = (s: Side, text: string) => s.shots.find((x) => x.sound.text === text)!;
const near = (a: number | null, b: number) => assert.ok(a !== null && Math.abs(a - b) < 0.1, `${a} is not ${b}`);

test("ACCEPTANCE: a new line is where it is now, and in the one before where the line ahead of it ends; one taken out the other way round", async () => {
  const [then, now] = await two([A, D], [A, B, D]), [x, ...rest] = differences(then, now).list;
  assert.equal(rest.length, 0);
  near(x.now, start(now, B).startS); near(x.then, start(then, D).startS);
  const [was, is] = await two([A, B, D], [A, D]), [y] = differences(was, is).list;
  near(y.then, start(was, B).startS); near(y.now, start(is, D).startS);
  const [p, q] = await two([D], [A, D]), [z] = differences(p, q).list;
  assert.deepEqual([z.then, z.now], [0, 0], "before everything, it is the start of both");
});

test("what was done to a line says which line, and both go to it", async () => {
  const [then, now] = await two([A, D, E], [A, B, `${D}\n[black and white]`, E]), x = differences(then, now).list.find((d) => d.says.includes(D))!;
  near(x.then, start(then, D).startS); near(x.now, start(now, D).startS);
});

test("the page has a player for each, and the same script twice says so", async () => {
  const [then, now] = await two([A, D], [A, B, D]), html = renderBeside("p1", then, now);
  assert.equal(html.split('<aside class="film-now"').length - 1, 2);
  assert.ok(!html.includes('id="now"') && html.includes("data-then=") && html.includes("data-now="));
  assert.ok(renderBeside("p1", now, now).includes("Nothing in the script is different."));
});
