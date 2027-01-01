/**
 * YOUR NAME IN THE CORNER (decision 228), in the person's terms: I write it
 * once; it is there, small, over the whole video, on the page and in the file
 * alike; it comes off; and it can be on every new one.
 */
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { changeSettings, getSettings, readSettings, settingsSay } from "../src/film-settings.ts";
import { SIGN_LETTERS, signLabel, signSvg, signText } from "../src/film-sign.ts";
import { createFilmFromScript, switchWide } from "../src/film-store.ts";
import { getWide, setSign } from "../src/film-wide.ts";
import { housePlan } from "../src/house.ts";
import { keepOwn, ownRules } from "../src/own-style.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

function world() {
  const raw = new DatabaseSync(":memory:");
  realSchema(raw);
  raw.exec("PRAGMA foreign_keys = OFF");
  return fakeD1(raw) as unknown as D1Database;
}
const make = (db: D1Database, title = "Dust") => createFilmFromScript(db, "me", { title, claim: "", script: "# One\n\nThe grass held the soil." });

test("ACCEPTANCE: written once it is in the corner, in the file's own frame and the page's alike, and comes off", async () => {
  const db = world(), id = await make(db);
  assert.equal((await getWide(db, id)).sign, undefined);
  assert.equal(await setSign(db, id, "  The   Crystal Ford "), true);
  assert.equal(await setSign(db, id, "The Crystal Ford"), false, "the same again is nothing");
  const sign = (await getWide(db, id)).sign!;
  assert.equal(sign, "The Crystal Ford");
  const file = housePlan([], { music: false, font: "x", sign }).finish, bare = housePlan([], { music: false, font: "x" }).finish;
  assert.equal(file, bare.replace(/<\/svg>$/, `${signText(sign)}</svg>`), "laid on last, over what the finish already is");
  assert.ok(signSvg(sign).includes(signText(sign)));
  await setSign(db, id, "");
  assert.equal((await getWide(db, id)).sign, undefined);
});

test("it is part of the house look: asking for one asks for that, and it goes with it", async () => {
  const db = world(), id = await make(db);
  await switchWide(db, id, "house", false);
  await setSign(db, id, "Me");
  assert.equal((await getWide(db, id)).house, true);
  assert.ok("problem" in readSettings({ signature: "Me", switches: { house: false } }));
});

test("a connected chat can put one on and take it off, and too long a name is said so", async () => {
  const db = world(), id = await make(db), ask = (a: Record<string, unknown>) => { const r = readSettings(a); assert.ok(!("problem" in r)); return r; };
  assert.deepEqual(await changeSettings(db, id, ask({ signature: "Me" })), [{ what: "signature", was: "none", now: "“Me”" }]);
  assert.match(await settingsSay(db, id), /signature: “Me”/);
  assert.deepEqual(await changeSettings(db, id, ask({ signature: "" })), [{ what: "signature", was: "“Me”", now: "none" }]);
  assert.ok("problem" in readSettings({ signature: "x".repeat(SIGN_LETTERS + 1) }));
});

test("on every new one when that is asked for, and a new name takes the place of the last", async () => {
  const db = world();
  assert.equal(await keepOwn(db, "me", "sign", "One", "Dust"), true);
  assert.equal(await keepOwn(db, "me", "sign", "Two", "Rain"), true);
  assert.equal(await keepOwn(db, "me", "sign", "", "Rain"), false);
  assert.equal(await keepOwn(db, "me", "say", "anything", "Rain"), false);
  assert.deepEqual((await ownRules(db, "me")).map((r) => [r.key, r.value, r.seen]), [["sign", "Two", ["Rain"]]]);
  assert.equal((await getSettings(db, await make(db))).sign, "Two");
});

test("what is written can't be anything but letters in the picture", () => {
  assert.equal(signText(""), "");
  const t = signText(`<script>"&`);
  assert.ok(t.includes("&lt;script&gt;&quot;&amp;") && !t.includes("<script"));
  assert.equal(signLabel("x".repeat(80)).length, SIGN_LETTERS);
  const odd = housePlan([], { music: false, font: "x", sign: "$& $1" }).finish;
  assert.ok(odd.includes("$&amp; $1") && odd.endsWith("</svg>"));
});
