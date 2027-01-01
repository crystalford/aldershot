/**
 * HOW THE CAPTIONS LOOK (decision 233), in the person's terms: I can have them
 * small and low; the page and the file agree; and another video, a chat and
 * every new video can have them the same way.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { CAPS_AT } from "../src/film-captions.ts";
import { changeSettings, getSettings, readSettings } from "../src/film-settings.ts";
import { createFilmFromScript } from "../src/film-store.ts";
import { namesOf, styleFrom, stylePutBack } from "../src/film-style-from.ts";
import { keepOwn } from "../src/own-style.ts";
import { renderNow } from "../src/ui/pages/film-player.ts";
import { shotsNow } from "../src/film-player.ts";
import { filmNow, getFilmPlan } from "../src/film-store.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

function world() {
  const raw = new DatabaseSync(":memory:");
  realSchema(raw);
  raw.exec("PRAGMA foreign_keys = OFF");
  return fakeD1(raw) as unknown as D1Database;
}
const make = (db: D1Database) => createFilmFromScript(db, "me", { title: "T", claim: "", script: "# One\n\nThe grass held the soil." });
const ask = (a: Record<string, unknown>) => { const r = readSettings(a); assert.ok(!("problem" in r)); return r; };

test("ACCEPTANCE: a chat asks for them, another video takes them and can be put back, and a new one starts with them", async () => {
  const db = world(), a = await make(db), b = await make(db);
  assert.deepEqual(await changeSettings(db, a, ask({ captions_look: "quiet" })), [{ what: "captions_look", was: "usual", now: "quiet" }]);
  assert.ok("problem" in readSettings({ captions_look: "loud" }));
  const was = await styleFrom(db, b, a);
  assert.deepEqual([(await getSettings(db, b)).caps, namesOf(was)], ["quiet", ["How the captions look"]]);
  await stylePutBack(db, b, was);
  assert.equal((await getSettings(db, b)).caps, "usual");
  assert.equal(await keepOwn(db, "me", "caps", "quiet", "T"), true);
  assert.equal((await getSettings(db, await make(db))).caps, "quiet");
});

test("the page draws them at the size and height the encoder does", async () => {
  const db = world(), id = await make(db), now = await filmNow(db, id, (await getFilmPlan(db, id))!), html = (caps?: "quiet") => /<div class="now-caps"[^]*?<\/div>/.exec(renderNow(id, shotsNow(now), 5, { caps }))![0];
  assert.ok(html().includes("font-size:3.1cqw") && html().includes("bottom:9%") && html().includes("background:rgba(0,0,0,0.6)"));
  assert.ok(html("quiet").includes("font-size:2cqw") && html("quiet").includes("bottom:5.5%") && !html("quiet").includes("background"));
  /* ffmpeg's letters count their whole line, 1.226 times what a page calls their size (the usual ones have always been 0.038 there). */
  const enc = readFileSync("container/render.mjs", "utf8"), [, q, u] = /quiet \? ([\d.]+) : ([\d.]+)\)/.exec(enc)!;
  assert.ok(Math.abs(Number(q) / CAPS_AT.quiet.size - Number(u) / CAPS_AT.usual.size) < 0.01);
  assert.ok(enc.includes(`Math.round(h * ${CAPS_AT.quiet.up})},1\``) && enc.includes(`Math.round(h * ${CAPS_AT.usual.up})},1\``));
});
