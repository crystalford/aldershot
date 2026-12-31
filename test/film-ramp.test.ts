/**
 * THE SPEED RAMP.
 *
 * In the person's terms: on a shot's page, under "How it's told", there is
 * a speed ramp. Say how long it races through ("five months", "11 minutes
 * 22 seconds") and the shot plays with a clock racing through that stretch
 * for its first seven tenths, then stops on real time with the line on the
 * plate. Give it a day to start on and the clock shows dates. The film and
 * its file draw it with one function, so they cannot differ. A scene whose
 * words name a stretch of time over a still is offered it in "Ways to tell
 * it", one press on and one press off. It is a rule like any other edit.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { dayField, dayOf, daySays, RAMP_LEAST_S, RAMP_LOOK, RAMP_MAX_S, RAMP_MIN_S, rampable, rampMarks, rampOf, rampStage, readRamp, spanIn, spanSays, type RampShot } from "../src/film-ramp.ts";
import { applyShotRules, parseSectionRule, PlanShapeError, type SectionRule } from "../src/film-plan.ts";
import { editShot, filmFrom, filmNow, getFilmPlan, getFilmRules, openSampleFilm, sampleFilmPlan, shotBack } from "../src/film-store.ts";
import { RAMP_LOOKS, shotsNow } from "../src/film-player.ts";
import { filmRenderPlan, frameParts, pushSource, pushText, rampShot, shotFrame } from "../src/film-render.ts";
import { isWay, pitchesFor, stretchSaid, tellEdit, WAY_NAME } from "../src/film-pitch.ts";
import { DEVICE_TEXT, RAMP_FROM_ASK, RAMP_NEEDS, RAMP_SPAN_ASK, renderShot } from "../src/ui/pages/film-shot.ts";
import { WIDE_DEFAULT } from "../src/film-wide.ts";
import { DESIGNS } from "../src/sketch.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

const src = (...p: string[]) => readFileSync(join(import.meta.dirname, "..", ...p), "utf8");
const plan = sampleFilmPlan();
const fresh = () => {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  return { raw, db: fakeD1(raw) as unknown as D1Database };
};
/* s14:0 is a shot Scout found under a line of yours that names a stretch ("eleven minutes away by radio"); s3:1 is a motion graphic; s1:0 has no words; s2:2 is you on camera; s3:0 is a title card. */
const RADIO = { section: "s14", i: 0 }, DRAWN = { section: "s3", i: 1 }, SILENT = { section: "s1", i: 0 }, YOU = { section: "s2", i: 2 }, CARD = { section: "s3", i: 0 };
const blockOf = (p: typeof plan, r: { section: string; i: number }) => p.sections.find((s) => s.id === r.section)!.blocks[r.i];
const rule = (at: number, r: { section: string; i: number }, body: Partial<SectionRule>): SectionRule => ({ id: `r${at}`, on: true, kind: "shot", section: r.section, block: r.i, at, ...body });
const shotOf = (m: Partial<RampShot> = {}): RampShot => ({ span: 682, dur: 10, label: "The landing signal, on its way", moment: "It arrives. The rover is already down.", ...RAMP_LOOK, ...m });

test("the sample's shots are what this test takes them for", () => {
  assert.deepEqual([blockOf(plan, RADIO).picture.kind, blockOf(plan, RADIO).sound.mode], ["found", "vo"]);
  assert.match(blockOf(plan, RADIO).sound.text, /eleven minutes/);
  assert.equal(blockOf(plan, DRAWN).picture.kind, "sketch");
  assert.deepEqual([blockOf(plan, YOU).picture.kind, blockOf(plan, CARD).picture.kind], ["you", "card"]);
  assert.equal(blockOf(plan, SILENT).sound.mode, "breathe");
});

// ── the stretch, read from words ─────────────────────────────────────────

test("a stretch of time is read from the words it is said in, parts added up, and said back", () => {
  assert.deepEqual(spanIn("It took eleven days to find the kettle."), { secs: 11 * 86400, said: "eleven days" });
  assert.deepEqual(spanIn("11 minutes 22 seconds"), { secs: 682, said: "11 minutes 22 seconds" });
  assert.deepEqual(spanIn("2 hours and 5 minutes later"), { secs: 7500, said: "2 hours and 5 minutes" });
  assert.equal(spanIn("five months of nothing")!.secs, Math.round(5 * 30.4375 * 86400));
  assert.deepEqual(spanIn("For twenty-five years it stayed"), { secs: Math.round(25 * 365.25 * 86400), said: "twenty-five years" });
  assert.equal(spanIn("forty two minutes")!.secs, 42 * 60);
  assert.equal(spanIn("a year and six months")!.secs, Math.round(1.5 * 365.25 * 86400));
  /* Parts add up only when one follows straight on from the other. */
  assert.equal(spanIn("two days of rain, then nine hours of sun")!.secs, 2 * 86400);
  /* Nothing said, a year that is a date, and a stretch too short or too long to race through. */
  for (const none of ["The van was late.", "in 2019 Marsh said", "three seconds", "59 seconds", "200 years", ""]) assert.equal(spanIn(none), null, none);
  assert.equal(spanIn("60 seconds")!.secs, RAMP_MIN_S);
  assert.equal(spanIn("100 years")!.secs, RAMP_MAX_S);
  assert.deepEqual([682, 7500, 11 * 86400, 158 * 86400, 3 * 365.25 * 86400, 90, 3600].map(spanSays), ["11 minutes 22 seconds", "2 hours 5 minutes", "11 days", "5 months", "3 years", "1 minute 30 seconds", "1 hour"]);
});

test("a day is a real day typed the way a date field holds it; a ramp is asked for with a stretch, and a day if there is one", () => {
  assert.equal(dayOf("2023-11-14"), Date.UTC(2023, 10, 14));
  for (const bad of ["2023-02-30", "14/11/2023", "2023-11", "", "yesterday"]) assert.equal(dayOf(bad), null, bad);
  assert.equal(daySays(Date.UTC(2023, 10, 14)), "14 Nov 2023");
  assert.equal(dayField(Date.UTC(2023, 10, 14)), "2023-11-14");
  assert.deepEqual(readRamp({ span: "158 days", from: "2023-11-14" }), { span: 158 * 86400, from: Date.UTC(2023, 10, 14) });
  assert.deepEqual(readRamp({ span: "eleven minutes", from: "soon" }), { span: 660 });
  assert.equal(readRamp({ span: "a while", from: "2023-11-14" }), null);
  assert.equal(readRamp({}), null);
});

// ── the marks ────────────────────────────────────────────────────────────

test("the canvas's ramp, number for number: seven tenths racing, then real time on the moment", () => {
  const canvas = src("design", "canvas", "Home.dc.html");
  assert.ok(canvas.includes("const rampEnd = Math.max(2, d * 0.7), u = Math.min(1, lt / rampEnd), held = lt >= rampEnd, speed = held ? 1 : Math.round((beat.span || 3600) / rampEnd * (1 - u * 0.9));"));
  assert.ok(canvas.includes('["ramp", "Speed ramp", "Long footage compressed — months into seconds — then slowed to normal on the moment that matters.", true]'));
  const at = (lt: number, m: Partial<RampShot> = {}) => rampMarks(shotOf(m), lt);
  /* 682 seconds in a ten-second shot: it races for seven, and starts at 682/7 times real time. */
  assert.ok(at(0).includes(">×97<"), "97 times, as the shot opens");
  assert.ok(at(3.5).includes(`>×${Math.round((682 / 7) * (1 - 0.5 * 0.9))}<`));
  assert.ok(at(0).includes(">0m 00s<") && at(3.5).includes(">2m 51s<"), "the clock is the stretch times the square of how far through");
  assert.ok(at(6.99).includes("The landing signal, on its way") && !at(6.99).includes("It arrives."));
  /* Held: the clock on the end, real time in the green, the moment on the plate, and nothing streaking. */
  for (const lt of [7, 8.5, 10]) {
    const held = at(lt);
    assert.ok(held.includes(">11m 22s<") && held.includes(">real time<") && held.includes(`fill="${RAMP_LOOK.go}"`), String(lt));
    assert.ok(held.includes("It arrives. The rover is already") && !held.includes("The landing signal"));
    assert.equal((held.match(/height="2"/g) ?? []).length, 0);
  }
  assert.equal((at(2).match(/height="2"/g) ?? []).length, 14, "fourteen streaks while it races");
  /* A short shot still races for two seconds. */
  assert.ok(rampMarks(shotOf({ dur: 2.5 }), 1.9).includes("×") && rampMarks(shotOf({ dur: 2.5 }), 2).includes("real time"));
  /* With a day to start on, the clock is a date: Voyager's 158 days, from 14 November 2023 to 20 April 2024. */
  const voyager = { span: 158 * 86400, from: Date.UTC(2023, 10, 14) };
  assert.ok(at(0, voyager).includes(">14 Nov 2023<") && at(9, voyager).includes(">20 Apr 2024<"));
  /* Days and hours for a long stretch with no day given; whole days once it has stopped. */
  assert.ok(at(3.5, { span: 11 * 86400 }).includes(">2 days 18h<") && at(9, { span: 11 * 86400 }).includes(">11 days<"));
  /* The same moment always draws the same marks, and words can't break out of the picture. */
  assert.equal(at(2.2), at(2.2));
  assert.ok(at(1, { label: 'A <b> & "c"' }).includes("A &lt;b&gt; &amp; &quot;c&quot;"));
  /* Over words rather than a picture, the veil is the whole background. */
  assert.ok(at(1, { solid: true }).startsWith(`<rect width="960" height="540" fill="${RAMP_LOOK.veil}" opacity="1"/>`));
  assert.ok(at(1).startsWith(`<rect width="960" height="540" fill="${RAMP_LOOK.veil}" opacity="0.62"/>`));
  /* A long moment is wrapped and cut at four lines. */
  const long = at(9, { moment: Array.from({ length: 60 }, (_, k) => `word${k}`).join(" ") });
  assert.equal((long.match(/text-anchor="middle"/g) ?? []).length, 4);
  assert.ok(long.includes("…"));
});

// ── the rule ─────────────────────────────────────────────────────────────

test("a ramp is a shot rule, closed: it names its stretch, only a ramp does, and held puts it back", () => {
  const ok = parseSectionRule({ kind: "shot", section: "s14", block: 0, device: "ramp", ramp: { span: 682 } }, "r", true, 3);
  assert.deepEqual([ok.device, ok.ramp], ["ramp", { span: 682 }]);
  assert.deepEqual(parseSectionRule({ kind: "shot", section: "s14", block: 0, device: "ramp", ramp: { span: 158 * 86400, from: 1699920000000 } }, "r", true, 3).ramp, { span: 158 * 86400, from: 1699920000000 });
  for (const bad of [
    { device: "ramp" },
    { device: "ramp", ramp: {} },
    { device: "ramp", ramp: { span: 30 } },
    { device: "ramp", ramp: { span: RAMP_MAX_S + 1 } },
    { device: "ramp", ramp: { span: "682" } },
    { device: "ramp", ramp: { span: 682, from: "2023-11-14" } },
    { device: "ramp", ramp: { span: 682, speed: 9 } },
    { device: "kinetic", ramp: { span: 682 } },
    { device: "held", ramp: { span: 682 } },
    { ramp: { span: 682 } },
  ]) assert.throws(() => parseSectionRule({ kind: "shot", section: "s14", block: 0, ...bad }, "r", true, 3), PlanShapeError, JSON.stringify(bad));
  assert.equal(rampOf(null), null);
  assert.equal(rampOf({ span: Number.NaN }), null);

  const told = applyShotRules(plan, [rule(1, RADIO, { device: "ramp", ramp: { span: 682 } })]);
  assert.deepEqual([blockOf(told, RADIO).device, blockOf(told, RADIO).ramp], ["ramp", { span: 682 }]);
  assert.equal(blockOf(plan, RADIO).device, undefined, "the stored plan never carries one");
  /* Held puts it back, and takes the stretch with it; so does being told another way. */
  for (const device of ["held", "kinetic"] as const) {
    const back = blockOf(applyShotRules(plan, [rule(1, RADIO, { device: "ramp", ramp: { span: 682 } }), rule(2, RADIO, { device })]), RADIO);
    assert.deepEqual([back.device, back.ramp], [device === "kinetic" ? "kinetic" : undefined, undefined]);
  }
  /* It needs no line: it goes on a shot with no words, and stays when the line is swapped for music, where words that move do not. */
  assert.equal(blockOf(applyShotRules(plan, [rule(1, SILENT, { device: "ramp", ramp: { span: 3600 } })]), SILENT).device, "ramp");
  assert.equal(blockOf(applyShotRules(plan, [rule(1, RADIO, { device: "ramp", ramp: { span: 682 } }), rule(2, RADIO, { hear: "music" })]), RADIO).device, "ramp");
  assert.equal(blockOf(applyShotRules(plan, [rule(1, RADIO, { device: "kinetic" }), rule(2, RADIO, { hear: "music" })]), RADIO).device, undefined);
});

test("saving a shot writes the ramp as a rule, from the words typed; only a change is written; no stretch writes nothing", async () => {
  const { db } = fresh();
  const id = await openSampleFilm(db, "u1");
  let p = (await getFilmPlan(db, id))!;
  assert.equal(await editShot(db, id, p, RADIO, { device: "ramp" }), 0, "no stretch");
  assert.equal(await editShot(db, id, p, RADIO, { device: "ramp", rampSpan: "a long time" }), 0, "none that can be read");
  assert.equal(await editShot(db, id, p, RADIO, { device: "ramp", rampSpan: "11 minutes 22 seconds" }, 1000), 1);
  p = (await getFilmPlan(db, id))!;
  assert.deepEqual([blockOf(p, RADIO).device, blockOf(p, RADIO).ramp], ["ramp", { span: 682 }]);
  const rules = await getFilmRules(db, id, p.acts.length);
  assert.match(rules[rules.length - 1].text!, /^“.+”, shot 1: a speed ramp through 11 minutes 22 seconds\.$/);
  /* The page posts the stretch back as it showed it: nothing changed, nothing written. */
  assert.equal(await editShot(db, id, p, RADIO, { device: "ramp", rampSpan: spanSays(682) }), 0);
  /* A day to start on is a change, and is said. */
  assert.equal(await editShot(db, id, p, RADIO, { device: "ramp", rampSpan: "11 minutes 22 seconds", rampFrom: "2021-02-18" }, 2000), 1);
  p = (await getFilmPlan(db, id))!;
  assert.deepEqual(blockOf(p, RADIO).ramp, { span: 682, from: Date.UTC(2021, 1, 18) });
  const after = await getFilmRules(db, id, p.acts.length);
  assert.match(after[after.length - 1].text!, /a speed ramp through 11 minutes 22 seconds, from 18 Feb 2021\.$/);
  /* A stretch that reads back rounder than it is ("158 days" says "5 months") isn't moved by a save that left it alone. */
  assert.equal(await editShot(db, id, p, RADIO, { device: "ramp", rampSpan: "158 days", rampFrom: "2021-02-18" }, 3000), 1);
  p = (await getFilmPlan(db, id))!;
  assert.equal(spanSays(blockOf(p, RADIO).ramp!.span), "5 months");
  assert.equal(await editShot(db, id, p, RADIO, { device: "ramp", rampSpan: "5 months", rampFrom: "2021-02-18" }, 4000), 0);
  assert.equal(blockOf((await getFilmPlan(db, id))!, RADIO).ramp!.span, 158 * 86400);
  /* Held puts it back — on a shot with no line of yours too, where words that move were never offered. */
  assert.equal(await editShot(db, id, p, SILENT, { device: "ramp", rampSpan: "an hour" }, 5000), 1);
  p = (await getFilmPlan(db, id))!;
  assert.equal(await editShot(db, id, p, SILENT, { device: "held" }, 6000), 1);
  assert.equal(blockOf((await getFilmPlan(db, id))!, SILENT).device, undefined);
  /* A shot too short to race a clock in is given the room by the same rule, which says so; "held" leaves the length, and putting it back as planned undoes both. */
  const SHORT = { section: "s8", i: 0 };
  p = (await getFilmPlan(db, id))!;
  assert.equal(await editShot(db, id, p, SHORT, { secs: 4, secsWas: blockOf(p, SHORT).dur }, 7000), 1);
  p = (await getFilmPlan(db, id))!;
  assert.equal(blockOf(p, SHORT).dur, 4);
  assert.equal(await editShot(db, id, p, SHORT, { device: "ramp", rampSpan: "two hours", secs: 4, secsWas: 4 }, 8000), 1);
  p = (await getFilmPlan(db, id))!;
  assert.deepEqual([blockOf(p, SHORT).dur, blockOf(p, SHORT).device], [RAMP_LEAST_S, "ramp"]);
  const roomy = await getFilmRules(db, id, p.acts.length);
  assert.match(roomy[roomy.length - 1].text!, /a speed ramp through 2 hours, and 8 seconds to run it in\.$/);
  /* Changing the stretch of a ramp doesn't stretch the shot again, and a length typed with the ramp is the person's. */
  assert.equal(await editShot(db, id, p, SHORT, { secs: 5, secsWas: 8 }, 9000), 1);
  p = (await getFilmPlan(db, id))!;
  assert.equal(await editShot(db, id, p, SHORT, { device: "ramp", rampSpan: "three hours" }, 10000), 1);
  assert.equal(blockOf((await getFilmPlan(db, id))!, SHORT).dur, 5);
  p = (await getFilmPlan(db, id))!;
  await shotBack(db, id, SHORT, "all", p.acts.length);
  p = (await getFilmPlan(db, id))!;
  assert.equal(await editShot(db, id, p, SHORT, { secs: 4, secsWas: blockOf(p, SHORT).dur }, 11000), 1);
  p = (await getFilmPlan(db, id))!;
  assert.equal(await editShot(db, id, p, SHORT, { device: "ramp", rampSpan: "two hours", secs: 6, secsWas: 4 }, 12000), 2, "the ramp, and the length they typed");
  assert.equal(blockOf((await getFilmPlan(db, id))!, SHORT).dur, 6);
  assert.ok((await getFilmRules(db, id, p.acts.length)).slice(-2).every((r) => !/seconds to run it in/.test(r.text ?? "")), "and no rule claims a length it didn't set");
  /* A shot long enough is left its length. */
  assert.equal(blockOf(p, RADIO).dur, blockOf(plan, RADIO).dur);
  /* And "Put it back as planned" takes it off with the rest. */
  p = (await getFilmPlan(db, id))!;
  assert.ok((await shotBack(db, id, RADIO, "all", p.acts.length)) >= 1);
  assert.equal(blockOf((await getFilmPlan(db, id))!, RADIO).device, undefined);
});

// ── the player and the file ──────────────────────────────────────────────

const rampedShots = async (extra: Partial<typeof WIDE_DEFAULT> = {}) => {
  const { db } = fresh();
  const id = await openSampleFilm(db, "u1");
  let p = (await getFilmPlan(db, id))!;
  await editShot(db, id, p, RADIO, { device: "ramp", rampSpan: "11 minutes 22 seconds" }, 1000);
  p = (await getFilmPlan(db, id))!;
  /* A shot of you and a title card aren't told this way: the save writes nothing for them. */
  assert.equal(await editShot(db, id, p, YOU, { device: "ramp", rampSpan: "ten years" }, 2000), 0);
  assert.equal(await editShot(db, id, p, CARD, { device: "ramp", rampSpan: "ten years" }, 2000), 0);
  /* A motion graphic is: the ramp takes its place. */
  assert.equal(await editShot(db, id, p, DRAWN, { device: "ramp", rampSpan: "ten years" }, 3000), 1);
  p = (await getFilmPlan(db, id))!;
  const now = await filmNow(db, id, p);
  return { list: shotsNow({ ...now, wide: { ...WIDE_DEFAULT, ...extra } }), now };
};

test("in the player the shot carries its ramp: what it shows while it races, the line when it stops, no captions under it", async () => {
  const { list, now } = await rampedShots({ captions: true });
  const sh = list.find((x) => x.section === "s14" && x.shot === 1)!;
  const b = now.film.sections.find((s) => s.id === "s14")!.blocks[0];
  assert.deepEqual(sh.ramp, { span: 682, label: "11 minutes 22 seconds", moment: b.sound.text, solid: true });
  assert.notEqual(b.picture.what, "", "what the shot shows is not what the plate says");
  assert.equal(sh.captions, false, "the plate carries the line");
  assert.ok(list.filter((x) => !x.bare && !x.ramp && x.sound.mode === "vo").every((x) => x.captions), "a line over a picture keeps its captions");
  /* Over a motion graphic it is the whole picture, drawn or not yet. */
  const drawn = list.find((x) => x.section === "s3" && x.shot === 2)!;
  assert.deepEqual([drawn.ramp?.span, drawn.ramp?.solid], [Math.round(10 * 365.25 * 86400), true]);
  /* The plate while it races is the stretch here too; and nothing calls it a ghost or draws it faint. */
  assert.deepEqual([drawn.ramp?.label, drawn.label, drawn.faint], ["10 years", "", false]);
  assert.ok(sh.label !== "", "someone else's shot keeps its label");
  /* A rule that put one on a shot of you anyway is not drawn. */
  const forced = shotsNow({ ...now, film: filmFrom(applyShotRules(plan, [rule(1, YOU, { device: "ramp", ramp: { span: 3600 } })]), {}), rules: [] });
  assert.equal(forced.find((x) => x.section === "s2" && x.shot === 3)!.ramp, null);
  assert.deepEqual([...RAMP_LOOKS], ["picture", "ghost", "framed", "drawing"]);
  assert.equal(list.filter((x) => x.ramp).length, 2);
});

test("the file draws it with the player's function: sent as its source, the marks between a frame's two halves", async () => {
  const { list } = await rampedShots();
  const sh = list.find((x) => x.ramp && x.section === "s14")!;
  const out = filmRenderPlan(list);
  const cut = out.cuts[list.indexOf(sh)];
  assert.equal(cut.push!.move, "ramp");
  assert.deepEqual({ ...cut.push, prefix: "", suffix: "" }, { prefix: "", suffix: "", ...rampShot(sh), x: 0.5, y: 0.5 });
  assert.equal(out.pushFps, 30);
  /* The encoder builds the function the way container/render.mjs does, and what it answers is what the player draws. */
  const fn = new Function("__name", "return (" + out.push + ")")((f: unknown) => f) as (m: unknown, lt: number) => string;
  for (const lt of [0, 1.3, 20.9, 21, sh.dur]) assert.equal(fn(cut.push, lt), rampMarks(rampShot(sh), lt), String(lt));
  /* And a pushed still is still answered with its camera. */
  assert.equal(fn({ dur: 6, move: "in", x: 0.5, y: 0.5 }, 1), pushText({ move: "in", x: 0.5, y: 0.5 }, 1, 6));
  assert.equal(pushSource(), out.push);
  /* The halves: everything under the marks, then what is written over them. The marks are inside the picture. */
  const f = frameParts(sh);
  assert.ok(f.prefix.startsWith("<svg ") && f.suffix.endsWith("</svg>") && !f.push);
  assert.equal(cut.push!.prefix + rampMarks(rampShot(sh), sh.dur) + cut.push!.suffix, shotFrame(sh), "held still, the frame is the moment it stops on");
  assert.ok(shotFrame(sh).includes(">real time<") && shotFrame(sh).includes(">11m 22s<"));
  /* In the frame's own inks and face, the same ones the page is handed. */
  assert.ok(shotFrame(sh).includes(`fill="${RAMP_LOOK.go}">real time<`));
  for (const [k, v] of Object.entries(RAMP_LOOK)) assert.equal((rampShot(sh) as unknown as Record<string, unknown>)[k], v, k);
  /* A motion graphic told as a ramp goes out as the ramp, with no drawing under it, whether or not it has been drawn. */
  const made = { ...list.find((x) => x.ramp && x.section === "s3")!, look: "drawing" as const, drawing: { design: Object.keys(DESIGNS)[0], words: {} } as never };
  const cutMade = filmRenderPlan([made]).cuts[0];
  assert.equal(cutMade.push!.move, "ramp");
  assert.equal(cutMade.motion, undefined);
  assert.equal(frameParts(made).drawing, null);
  assert.equal(shotFrame(made).split("real time").length, 2);
  assert.ok(shotFrame(made).endsWith("</svg>") && !shotFrame(made).includes("\u0000"), "one place for marks, and the frame closed after it");
  /* A shot with no ramp goes out as it did. */
  assert.equal(out.cuts.filter((c) => c.push?.move === "ramp").length, 2);
});

test("the page's player draws it from the same source, in a picture over the stage", () => {
  const page = src("src", "ui", "pages", "film-player.ts");
  assert.ok(page.includes("const rampMarks = ${rampMarks.toString()};") && page.includes("const RAMP_LOOK = ${JSON.stringify(RAMP_LOOK)};"));
  assert.ok(page.includes('if (sh.ramp) el.ramp.innerHTML = rampMarks(Object.assign({ dur: sh.dur }, sh.ramp, RAMP_LOOK), lt);'));
  assert.ok(page.includes('el.ramp.style.display = sh.ramp || sh.montage || sh.page ? "block" : "none";'));
  assert.ok(page.includes('${rampStage("now-ramp")}'));
  assert.match(rampStage("now-ramp"), /^<svg class="now-ramp" viewBox="0 0 960 540"[^>]*style="display:none;position:absolute;inset:0;width:100%;height:100%;pointer-events:none"><\/svg>$/);
  /* It names nothing outside itself: its source runs alone. */
  const alone = new Function("__name", "return (" + rampMarks.toString() + ")")((f: unknown) => f) as typeof rampMarks;
  assert.equal(alone(shotOf(), 3), rampMarks(shotOf(), 3));
});

// ── offered ──────────────────────────────────────────────────────────────

test("the shot's page offers it over a still or someone else's shot, with its two fields; and says when a stretch was missing", async () => {
  const { db } = fresh();
  const id = await openSampleFilm(db, "u1");
  let p = (await getFilmPlan(db, id))!;
  const pageOf = (pl: typeof p, r: { section: string; i: number }, extra: object = {}) => {
    const film = filmFrom(pl, {});
    return renderShot({ projectId: "p1", film, section: film.sections.find((s) => s.id === r.section)!, i: r.i, drawings: [], edited: false, oldTake: false, ...extra });
  };
  let html = pageOf(p, RADIO);
  assert.match(html, /name="device" value="ramp"(?! checked)/);
  assert.ok(html.includes(DEVICE_TEXT.ramp.name) && html.includes(DEVICE_TEXT.ramp.line) && html.includes(RAMP_SPAN_ASK) && html.includes(RAMP_FROM_ASK));
  /* The stretch its own line names is there to take. */
  assert.match(html, /name="ramp_span" type="text"[^>]* value="eleven minutes"/);
  assert.match(html, /name="ramp_from" type="date"[^>]* value=""/);
  assert.ok(!html.includes(RAMP_NEEDS));
  assert.ok(pageOf(p, RADIO, { rampAsk: true }).includes(RAMP_NEEDS));
  /* Once it is one: chosen, with its stretch said back and its day in the field. */
  await editShot(db, id, p, RADIO, { device: "ramp", rampSpan: "11 minutes 22 seconds", rampFrom: "2021-02-18" }, 1000);
  p = (await getFilmPlan(db, id))!;
  html = pageOf(p, RADIO);
  assert.match(html, /name="device" value="ramp" checked/);
  assert.match(html, /name="ramp_span"[^>]* value="11 minutes 22 seconds"/);
  assert.match(html, /name="ramp_from"[^>]* value="2021-02-18"/);
  /* For a motion graphic too; not for a shot of you, a title card, a globe or a video of yours. */
  assert.match(pageOf(p, DRAWN), /name="device" value="ramp"/);
  assert.doesNotMatch(pageOf(p, YOU), /name="device" value="ramp"/);
  assert.doesNotMatch(pageOf(p, CARD), /name="device" value="ramp"/);
  assert.deepEqual(
    [rampable({ picture: { kind: "gen" } }, false), rampable({ picture: { kind: "gen" }, shape: "globe" }, false), rampable({ picture: { kind: "archive" } }, true), rampable({ picture: { kind: "archive" } }, false), rampable({ picture: { kind: "you" } }, false), rampable({ picture: { kind: "sketch" } }, false), rampable({ picture: { kind: "card" } }, false), rampable({ picture: { kind: "hold" } }, false)],
    [true, false, false, true, false, true, false, false],
  );
  /* The route passes the two fields, and sends the page back saying so when a ramp was asked for with no stretch. */
  const index = src("src", "index.ts");
  assert.ok(index.includes('device: text("device"), rampSpan: text("ramp_span"), rampFrom: text("ramp_from"),'));
  assert.ok(index.includes('${text("device") === "ramp" && !spanIn(text("ramp_span") ?? "") ? "&ramp=no" : ""}'));
  assert.ok(index.includes('rampAsk: c.req.query("ramp") === "no",'));
});

test("a scene is offered it where a still's own words name a stretch, and one press takes it with that stretch", async () => {
  assert.equal(WAY_NAME.ramp, "Speed ramp");
  assert.equal(isWay("ramp"), true);
  const { db } = fresh();
  const id = await openSampleFilm(db, "u1");
  let p = (await getFilmPlan(db, id))!;
  const scene = (pl: typeof p) => filmFrom(pl, {}).sections.find((s) => s.id === "s14")!;
  const none = () => false;
  /* Someone else's shot isn't a still of ours to race a clock over: not pitched, though the page offers it. */
  assert.equal(pitchesFor(scene(p), none).find((x) => x.way === "ramp"), undefined);
  /* Made a generated still, it is. */
  await editShot(db, id, p, RADIO, { kind: "gen", what: "A dish in the desert at night" }, 1000);
  p = (await getFilmPlan(db, id))!;
  const b = scene(p).blocks[0];
  assert.equal(stretchSaid(b), "eleven minutes");
  const pitch = pitchesFor(scene(p), none).find((x) => x.way === "ramp")!;
  assert.deepEqual([pitch.i, pitch.fit, pitch.on, pitch.name], [0, 3, false, "Speed ramp"]);
  assert.equal(pitch.why, "Race a clock through the eleven minutes in shot 1, then drop to real time as the line lands. The wait becomes something the viewer sits through.");
  /* Taken: the save the press makes, and the pitch now says it is on, with the stretch as stored. */
  assert.deepEqual(tellEdit("ramp", true, undefined, b), { device: "ramp", rampSpan: "eleven minutes" });
  assert.equal(await editShot(db, id, p, RADIO, tellEdit("ramp", true, undefined, b), 2000), 1);
  p = (await getFilmPlan(db, id))!;
  const on = pitchesFor(scene(p), none).find((x) => x.way === "ramp")!;
  assert.equal(on.on, true);
  assert.match(on.why, /through the 11 minutes in shot 1/);
  /* And put back. */
  assert.deepEqual(tellEdit("ramp", false), { device: "held" });
  assert.equal(await editShot(db, id, p, RADIO, tellEdit("ramp", false), 3000), 1);
  assert.equal(scene((await getFilmPlan(db, id))!).blocks[0].device, undefined);
  /* A motion graphic is offered it as well: the sample's Voyager scene, where the canvas pitches "Five months in fifteen seconds". */
  const voyager = pitchesFor(filmFrom(plan, {}).sections.find((s) => s.id === "s12")!, none).find((x) => x.way === "ramp")!;
  assert.deepEqual([voyager.i, voyager.why.includes("through the five months in shot 1")], [0, true]);
  /* A shot told with words that move is left to them; a globe turns already; words that name no stretch pitch nothing. */
  const withDevice = { ...scene(p), blocks: [{ ...b, device: "kinetic" as const }] };
  assert.equal(pitchesFor(withDevice, none).find((x) => x.way === "ramp"), undefined);
  assert.equal(pitchesFor({ ...scene(p), blocks: [{ ...b, shape: "globe" as const }] }, none).find((x) => x.way === "ramp"), undefined);
  assert.equal(pitchesFor({ ...scene(p), blocks: [{ ...b, sound: { ...b.sound, text: "The landing was over." } }] }, none).find((x) => x.way === "ramp"), undefined);
  /* A photo of yours is a still too. */
  await editShot(db, id, p, RADIO, { device: "held" }, 4000);
  assert.ok(pitchesFor({ ...scene(p), blocks: [{ ...b, picture: { ...b.picture, kind: "archive" as const } }] }, (i) => i === 0).some((x) => x.way === "ramp"));
  /* The route hands the press the shot, so the stretch comes from its words. */
  assert.ok(src("src", "index.ts").includes("tellEdit(pitch.way, on, sec!.blocks[ref.i].camera?.focus, sec!.blocks[ref.i], now.wide.photos"));
  assert.ok(src("src", "film-direction-store.ts").includes("tellEdit(t.way, true, b.camera?.focus, b)"));
});
