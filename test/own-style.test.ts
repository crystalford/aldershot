/**
 * HOW YOU LIKE YOUR VIDEOS (decision 227), in the person's terms: what I
 * change the same way in two videos is offered, once, with where it was seen;
 * nothing starts that way until I say yes; then every new video does, and what
 * I have made stays; each can be switched off; and a rule in my own words is
 * read by whoever writes for me.
 */
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { changeSettings, getSettings } from "../src/film-settings.ts";
import { createFilmFromScript, getFilmPlan } from "../src/film-store.ts";
import { copyFilm } from "../src/film-versions.ts";
import { answerNoticed, offers, ownBrief, ownRules, sayRule, SAYS_MOST, setOwn, startAs } from "../src/own-style.ts";
import { inVideos, offerRows, ownBlock } from "../src/ui/pages/own-style.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

function world() {
  const raw = new DatabaseSync(":memory:");
  realSchema(raw);
  raw.exec("PRAGMA foreign_keys = OFF");
  return fakeD1(raw) as unknown as D1Database;
}
const SCRIPT = "# One\n\nThe grass held the soil.\n\nThen came the plow.";
const video = (db: D1Database, title: string, script = SCRIPT, who = "me") => createFilmFromScript(db, who, { title, claim: "", script });
const captions = async (db: D1Database, id: string) => (await getSettings(db, id)).wide.captions;

test("ACCEPTANCE: changed in two videos it is asked about, and only after yes does a new one start that way", async () => {
  const db = world(), a = await video(db, "Dust"), b = await video(db, "Rain");
  await changeSettings(db, a, { switches: { captions: true } });
  assert.deepEqual(await offers(db, "me"), [], "once is not a habit");
  await changeSettings(db, b, { switches: { captions: true }, finish: "film" });
  const o = await offers(db, "me");
  assert.deepEqual(o.map((x) => [x.key, x.value, x.seen]), [["captions", "on", ["Dust", "Rain"]]], "and the finish, in one, isn't asked");
  assert.equal(await captions(db, await video(db, "Before yes")), false, "nothing starts that way until he says so");
  assert.equal(await answerNoticed(db, "me", "captions", "on", true), true);
  assert.deepEqual(await offers(db, "me"), [], "asked once");
  const c = await video(db, "After yes");
  assert.equal(await captions(db, c), true);
  assert.equal(await captions(db, a), true);
  const rule = (await ownRules(db, "me"))[0];
  assert.deepEqual([rule.on, rule.seen], [true, ["Dust", "Rain"]]);
  await setOwn(db, "me", rule.id, "off");
  assert.equal(await captions(db, await video(db, "Switched off")), false);
  await setOwn(db, "me", rule.id, "no");
  assert.deepEqual([await ownRules(db, "me"), await offers(db, "me")], [[], []], "removed, it isn't asked again");
});

test("no is an answer; what isn't being asked can't be answered; and nobody sees or changes another person's", async () => {
  const db = world();
  for (const t of ["A", "B", "C"]) await changeSettings(db, await video(db, t), { switches: { credits: false }, room: "tight" });
  assert.deepEqual((await offers(db, "me")).map((x) => x.key).sort(), ["credits", "room"]);
  assert.equal(await answerNoticed(db, "me", "credits", "off", false), true);
  assert.deepEqual((await offers(db, "me")).map((x) => x.key), ["room"]);
  assert.deepEqual(await ownRules(db, "me"), []);
  for (const [k, v] of [["captions", "on"], ["room", "loose"], ["say", "anything"]]) assert.equal(await answerNoticed(db, "me", k, v, true), false);
  assert.deepEqual(await offers(db, "her"), []);
  /* Done again in two he has made since his no, it is asked again; in one, it isn't. */
  await new Promise((r) => setTimeout(r, 5));
  await changeSettings(db, await video(db, "D"), { switches: { credits: false } });
  assert.ok(!(await offers(db, "me")).some((x) => x.key === "credits"));
  /* Made a moment later, as two videos are: in the same thousandth of a second neither is first. */
  await new Promise((r) => setTimeout(r, 5));
  await changeSettings(db, await video(db, "E"), { switches: { credits: false } });
  assert.deepEqual((await offers(db, "me")).find((x) => x.key === "credits")?.seen, ["D", "E"]);
  await answerNoticed(db, "me", "room", "tight", true);
  const mine = (await ownRules(db, "me"))[0];
  assert.equal(await setOwn(db, "her", mine.id, "no"), false);
  assert.equal((await ownRules(db, "me")).length, 1);
  assert.equal((await getSettings(db, await video(db, "Hers", SCRIPT, "her"))).room, "usual");
  assert.equal((await getSettings(db, await video(db, "Mine"))).room, "tight");
});

test("put back to how it was it isn't a habit, a copy isn't a second choice, and of two ways the one chosen more is asked", async () => {
  const db = world(), a = await video(db, "A"), b = await video(db, "B");
  await changeSettings(db, a, { switches: { captions: true } }, 1000);
  await db.prepare("INSERT INTO v2_projects (id, user_id, title, kind, created_at, updated_at) VALUES ('copy', 'me', 'A, a copy', 'essay', 5, 5)").run();
  assert.equal(await copyFilm(db, a, "copy"), true);
  assert.equal(await captions(db, "copy"), true);
  assert.deepEqual(await offers(db, "me"), [], "a copy");
  await changeSettings(db, b, { switches: { captions: true } }, 1000);
  assert.equal((await offers(db, "me")).length, 1);
  await changeSettings(db, b, { switches: { captions: false } }, 2000);
  assert.deepEqual(await offers(db, "me"), [], "put back");
  const more = ["C", "D", "E", "F", "G"];
  for (const [k, t] of more.entries()) await changeSettings(db, await video(db, t), { switches: {}, room: k < 2 ? "loose" : "tight" });
  assert.deepEqual((await offers(db, "me")).map((x) => [x.key, x.value, x.seen.length]), [["room", "tight", 3]]);
});

test("the script of a new video has the last word over how it starts", async () => {
  const db = world();
  for (const t of ["A", "B"]) await changeSettings(db, await video(db, t), { switches: {}, finish: "film", room: "tight" });
  for (const [k, v] of [["finish", "film"], ["room", "tight"]]) assert.equal(await answerNoticed(db, "me", k, v, true), true);
  const plain = await getSettings(db, await video(db, "Plain")), asked = await getSettings(db, await video(db, "Asked", `[finish: glow]\n\n${SCRIPT}`));
  assert.deepEqual([plain.finish, plain.room], ["film", "tight"]);
  assert.deepEqual([asked.finish, asked.room], ["glow", "tight"]);
});

test("in his own words: kept as he wrote it, once, read by whoever writes for him, and not when it is off", async () => {
  const db = world();
  assert.equal(await ownBrief(db, "me"), "");
  assert.equal(await sayRule(db, "me", "  Never use a\n whip pan. "), "added");
  assert.equal(await sayRule(db, "me", "never use a whip pan."), "added");
  assert.equal(await sayRule(db, "me", "   "), "empty");
  const [r, ...rest] = await ownRules(db, "me");
  assert.deepEqual([r.value, rest.length], ["Never use a whip pan.", 0]);
  assert.match(await ownBrief(db, "me"), /^HOW THIS PERSON LIKES THEIR VIDEOS\.[^\n]*\n- Never use a whip pan\.$/);
  assert.equal(await startAs(db, "me", "p"), 0, "words are not a setting");
  await setOwn(db, "me", r.id, "off");
  assert.equal(await ownBrief(db, "me"), "");
  for (let i = 1; i < SAYS_MOST; i++) assert.equal(await sayRule(db, "me", `Rule ${i}`), "added");
  assert.equal(await sayRule(db, "me", "One more"), "full");
  assert.ok(await getFilmPlan(db, await video(db, "Still made")));
});

test("the page says where it was seen, asks, and can't be written into", () => {
  assert.equal(inVideos(["A"]), "“A”");
  assert.equal(inVideos(["A", "B"]), "“A” and “B”");
  assert.equal(inVideos(["A", "B", "C", "D"]), "“C”, “D” and 2 more");
  const o = { key: "captions", value: "on", says: "Captions are on.", seen: ["<b>A", "B"] };
  const asked = offerRows([o], "p1");
  assert.ok(asked.includes("You chose this in “&lt;b&gt;A” and “B”.") && asked.includes('name="back" value="p1"') && !asked.includes("<b>"));
  const all = ownBlock({ rules: [{ id: "r", key: "say", value: "<i>no", on: false, seen: [] }], offers: [] });
  assert.ok(all.includes("&lt;i&gt;no") && all.includes('aria-checked="false"') && all.includes("In your own words"));
});
