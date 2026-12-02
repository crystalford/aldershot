/**
 * A MODEL BEHIND THE CONVERSATION, FOR WHAT THE PATTERNS DON'T CATCH.
 *
 * Acceptance in the person's terms: say it however you like — "how's the
 * Disney bit coming along", "make the opening feel more like a 60s newsreel",
 * "turn on subtitles would you" — and the conversation does what it would do
 * for its own words. Underneath: the model only picks one of the
 * conversation's existing actions in a closed schema; anything outside it is
 * no answer; a sentence the patterns understand never reaches the model; and
 * a model that can't be reached leaves the conversation as it was.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { canonical, INTENTS, readRoute, ROUTE_SCHEMA, routeSystem, routeUser, type Route } from "../src/film-route.ts";
import { filmFrom, filmNow, getFilmPlan, openSampleFilm, sampleFilmPlan } from "../src/film-store.ts";
import { answer } from "../src/film-talk.ts";
import { filmNotes, filmTalk, sayToFilm } from "../src/film-talk-store.ts";
import { CAPABILITIES, resolveFor } from "../src/models.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

const plan = sampleFilmPlan();
const film = filmFrom(plan, {});
const reply = (o: unknown) => ({ choices: [{ message: { content: JSON.stringify(o) } }], usage: { prompt_tokens: 300, completion_tokens: 20 } });

test("the answer is closed: one of the conversation's actions, and nothing outside the schema", () => {
  assert.deepEqual(readRoute(reply({ intent: "fill", rule: null, on: null, scene: "s3" }), film), { intent: "fill", scene: "s3" });
  assert.deepEqual(readRoute(reply({ intent: "rule", rule: "captions", on: true, scene: null }), film), { intent: "rule", rule: "captions", on: true, scene: null });
  assert.deepEqual(readRoute(reply({ intent: "needs", rule: null, on: null, scene: "s99" }), film), { intent: "needs", scene: null }, "a scene the film doesn't have is no scene");
  for (const bad of [{ intent: "delete_scene" }, { intent: "rule", rule: "music", on: true }, { intent: "rule", rule: "captions" }, {}, "fill it"]) assert.equal(readRoute(reply(bad), film), null, JSON.stringify(bad));
  assert.equal(readRoute({ choices: [{ message: { content: "" } }] }, film), null);
  assert.deepEqual([...ROUTE_SCHEMA.schema.properties.intent.enum], [...INTENTS]);
  assert.match(routeSystem(), /never answer the person and never edit anything/);
  assert.ok(routeUser("x", film, "s3").includes("s3: Mercury on TV") && routeUser("x", film, null).includes("the whole film"));
});

test("each action becomes the words the conversation already answers — and those words do what they say", () => {
  const said = (r: Route) => answer(film, plan.targetS, canonical(r)!, r.scene ?? null, new Set(), 2);
  assert.equal(said({ intent: "fill", scene: null }).go?.to, "fill");
  assert.equal((said({ intent: "fill", scene: "s3" }).go as { scene?: string }).scene, "s3");
  assert.deepEqual(said({ intent: "rule", rule: "captions", on: true }).rule, { rule: "captions", on: true });
  assert.deepEqual(said({ intent: "rule", rule: "credits_at_end", on: true }).rule, { rule: "credits", on: false });
  assert.deepEqual(said({ intent: "rule", rule: "dissolve", on: false }).rule, { rule: "dissolve", on: false });
  assert.deepEqual(said({ intent: "rule", rule: "facts", on: true }).rule, { rule: "facts", on: true });
  assert.equal(said({ intent: "voice_left", scene: null }).unrouted, undefined);
  assert.equal(said({ intent: "too_long", scene: null }).unrouted, undefined);
  assert.equal(said({ intent: "needs", scene: "s3" }).unrouted, undefined);
  assert.equal(said({ intent: "record_all", scene: null }).unrouted, undefined);
  for (const i of ["question", "direction", "note", "unclear"] as const) assert.equal(canonical({ intent: i }), null, `${i} is answered from the person's own words`);
});

test("a fast, cheap model, thinking little: somebody is waiting with the box open", () => {
  assert.deepEqual([CAPABILITIES.route.loadBearing, CAPABILITIES.route.effort, CAPABILITIES.route.temperature], [false, "low", 0]);
  assert.equal(resolveFor("route", {}).effort, "low");
  assert.equal(resolveFor("route", {}).id, "@cf/thinkingmachines/inkling-2-small", "30 of 30 on the routing set, 1.1s typical (scripts/probe-route.ts)");
});

test("ACCEPTANCE: said however you like, it does what its own words would; what the patterns know never reaches the model", async () => {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  const db = fakeD1(raw) as unknown as D1Database;
  const id = await openSampleFilm(db, "u1");
  const p = (await getFilmPlan(db, id))!;
  const asked: string[] = [];
  const routes: Record<string, Route | null | "throw"> = {
    "how's the mercury bit coming along": { intent: "needs", scene: "s3" },
    "make the opening feel like a 60s newsreel": { intent: "direction", scene: null },
    "is mcluhan saying the medium is the message here": { intent: "question", scene: null },
    "zzkq": { intent: "unclear", scene: null },
    "keep an eye on the pacing near the end": { intent: "note", scene: null },
    "subs please": { intent: "rule", rule: "captions", on: true, scene: null },
    "the middle part with the posters bores me a little": "throw",
  };
  const ctx = async () => {
    const now = await filmNow(db, id, p);
    return { film: now.film, targetS: p.targetS, ceilingUsd: 2, busy: now.busy, wide: now.wide, ask: async (q: string) => ({ question: q, lines: [], nearby: [], unchecked: true }), route: async (t: string) => { asked.push(t); const r = routes[t]; if (r === "throw") throw new Error("down"); return r ?? null; } };
  };
  const last = async () => (await filmTalk(db, id)).at(-1)!;

  /* What the patterns know: answered at once, the model never asked. */
  await sayToFilm(db, id, await ctx(), "captions on", null, 1000);
  assert.deepEqual(asked, []);

  await sayToFilm(db, id, await ctx(), "how's the mercury bit coming along", null, 2000);
  assert.notEqual((await last()).text.slice(0, 15), "I didn’t follow");
  assert.equal((await last()).scene, "s3", "about the scene it named");
  const tl = await filmTalk(db, id);
  assert.equal(tl.at(-2)!.text, "how's the mercury bit coming along", "the person's own words are what is kept as theirs");

  await sayToFilm(db, id, await ctx(), "make the opening feel like a 60s newsreel", null, 3000);
  assert.ok((await last()).offer?.kind === "direction" || /pinned/.test((await last()).text), "planned as a direction");

  await sayToFilm(db, id, await ctx(), "is mcluhan saying the medium is the message here", null, 4000);
  assert.ok((await last()).answer, "asked of the film, and answered with its lines");

  await sayToFilm(db, id, await ctx(), "zzkq", null, 5000);
  assert.match((await last()).text, /^I didn’t follow “zzkq”/);

  await sayToFilm(db, id, await ctx(), "keep an eye on the pacing near the end", null, 6000);
  assert.ok((await filmNotes(db, id)).some((n) => n.text === "keep an eye on the pacing near the end"));

  await sayToFilm(db, id, await ctx(), "subs please", null, 7000);
  assert.equal((await filmNow(db, id, p)).wide.captions, true);
  assert.match((await last()).text, /^Captions are on/);

  /* The model can't be reached: as it was before there was one. */
  await sayToFilm(db, id, await ctx(), "the middle part with the posters bores me a little", null, 8000);
  assert.ok((await filmNotes(db, id)).some((n) => n.text === "the middle part with the posters bores me a little"), "kept as a note, as a remark always was");
  /* Exactly what the patterns didn't catch reached the model: "make the opening feel like…" is a direction the patterns know. */
  assert.deepEqual(asked, ["how's the mercury bit coming along", "is mcluhan saying the medium is the message here", "zzkq", "keep an eye on the pacing near the end", "subs please", "the middle part with the posters bores me a little"]);
});
