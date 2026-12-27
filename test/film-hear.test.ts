/**
 * WHAT A SHOT IS HEARD AS, chosen on its page (src/film-plan.ts, HEARS).
 *
 * In the person's terms: a shot with a line can be made one the film's
 * music carries, or a silence, and the line comes back as it was when they
 * say so; the shot keeps its length; a take of the line waits; and the
 * film's music follows the choice.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { editShot, filmNow, getFilmPlan, openSampleFilm } from "../src/film-store.ts";
import { applyShotRules, HEARS, MUSIC_TEXT, parseSectionRule, type SectionRule } from "../src/film-plan.ts";
import { MUSIC_FULL, MUSIC_UNDER, musicLevel } from "../src/film-music.ts";
import { shotsNow } from "../src/film-player.ts";
import { addFilmTake } from "../src/film-takes.ts";
import { HEAR_SAYS, HEAR_TEXT, renderShot } from "../src/ui/pages/film-shot.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

const open = async () => {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  const db = fakeD1(raw) as unknown as D1Database;
  const id = await openSampleFilm(db, "u1");
  const plan = async () => (await getFilmPlan(db, id))!;
  const now = async () => filmNow(db, id, await plan());
  const first = await now();
  const pick = (mode: string) => {
    for (const s of first.film.sections) for (let i = 0; i < s.blocks.length; i++) if (s.blocks[i].sound.mode === mode) return { section: s.id, i };
    throw new Error(`the sample film has no ${mode} shot`);
  };
  const at = async (ref: { section: string; i: number }) => {
    const n = await now();
    const sec = n.film.sections.find((x) => x.id === ref.section)!;
    return { n, sec, b: sec.blocks[ref.i], sh: shotsNow(n).find((x) => x.section === ref.section && x.shot === ref.i + 1)! };
  };
  const set = async (ref: { section: string; i: number }, hear: string, more: Record<string, unknown> = {}) => {
    const b = (await at(ref)).b;
    return editShot(db, id, await plan(), ref, { kind: b.picture.kind, what: b.picture.what, hear, ...more });
  };
  return { raw, db, id, plan, now, at, set, vo: pick("vo"), sync: pick("sync"), breathe: pick("breathe"), silence: pick("silence") };
};

test("ACCEPTANCE: a shot with a line is made music, then silence, then its line comes back as it was; its length never moves", async () => {
  const w = await open();
  const was = (await w.at(w.vo)).b;
  const total = (await w.now()).film.totalS;
  assert.equal(await w.set(w.vo, "music"), 1);
  let { b, sh, n } = await w.at(w.vo);
  assert.deepEqual(b.sound, { mode: "breathe", text: MUSIC_TEXT, status: "" });
  assert.equal(b.heard, "music");
  assert.equal(b.dur, was.dur);
  assert.ok(total - n.film.totalS > 0 && total - n.film.totalS < 1, "only its breath goes: there is no last word to breathe after");
  /* The film's music follows: it carries the shot now. */
  assert.equal(musicLevel(sh), MUSIC_FULL);
  /* The same choice again writes nothing. */
  assert.equal(await w.set(w.vo, "music"), 0);
  assert.equal(await w.set(w.vo, "silence"), 1);
  ({ b, sh } = await w.at(w.vo));
  assert.deepEqual(b.sound, { mode: "silence", text: "", status: "" });
  assert.equal(b.heard, "silence");
  assert.equal(musicLevel(sh), 0);
  assert.equal(await w.set(w.vo, "line"), 1);
  ({ b, sh, n } = await w.at(w.vo));
  assert.deepEqual(b.sound, was.sound);
  assert.equal(b.heard, undefined);
  assert.equal(b.dur, was.dur);
  assert.equal(n.film.totalS, total);
  assert.equal(musicLevel(sh), MUSIC_UNDER);
});

test("the line that comes back is the one it had, a rewrite included; and switching the rule off is the plan again", async () => {
  const w = await open();
  const b0 = (await w.at(w.vo)).b;
  await editShot(w.db, w.id, await w.plan(), w.vo, { kind: b0.picture.kind, what: b0.picture.what, line: "A line I wrote myself, for this shot." });
  const rewritten = (await w.at(w.vo)).b;
  assert.equal(rewritten.sound.text, "A line I wrote myself, for this shot.");
  await w.set(w.vo, "silence");
  await w.set(w.vo, "music");
  await w.set(w.vo, "line");
  const back = (await w.at(w.vo)).b;
  assert.deepEqual(back.sound, rewritten.sound);
  assert.equal(back.dur, rewritten.dur);
  /* As rules: applied in the order they were said, and a music rule switched off leaves the line where it was. */
  const rule = (hear: string, at: number, on = true): SectionRule => ({ id: `r${at}`, on, kind: "shot", section: w.vo.section, block: w.vo.i, hear: hear as never, at });
  const p = await w.plan();
  const lineOf = (rules: SectionRule[]) => applyShotRules(p, rules).sections.find((s) => s.id === w.vo.section)!.blocks[w.vo.i];
  assert.equal(lineOf([rule("music", 1)]).sound.mode, "breathe");
  assert.deepEqual(lineOf([rule("music", 1, false)]).sound, lineOf([]).sound);
  assert.deepEqual(lineOf([rule("music", 1), rule("line", 2)]).sound, lineOf([]).sound);
  /* Said out of order in the list, applied in the order of when. */
  assert.equal(lineOf([rule("line", 2), rule("music", 3), rule("silence", 1)]).sound.mode, "breathe");
  /* "line" with nothing to put back changes nothing. */
  assert.deepEqual(lineOf([rule("line", 1)]), lineOf([]));
});

test("someone else's words aren't a choice; a planned music shot can be a silence and back, with no line to offer", async () => {
  const w = await open();
  const sync = (await w.at(w.sync)).b;
  for (const h of ["music", "silence", "line"]) assert.equal(await w.set(w.sync, h), 0, h);
  assert.deepEqual((await w.at(w.sync)).b.sound, sync.sound);
  /* A rule that says so anyway is not obeyed. */
  const p = await w.plan();
  const forced = applyShotRules(p, [{ id: "x", on: true, kind: "shot", section: w.sync.section, block: w.sync.i, hear: "music", at: 1 }]);
  assert.deepEqual(forced.sections.find((s) => s.id === w.sync.section)!.blocks[w.sync.i].sound, p.sections.find((s) => s.id === w.sync.section)!.blocks[w.sync.i].sound);
  /* The plan's own music shot. */
  assert.equal(await w.set(w.breathe, "line"), 0, "a shot that never had a line was given one back");
  assert.equal(await w.set(w.breathe, "silence"), 1);
  let b = (await w.at(w.breathe)).b;
  assert.equal(b.sound.mode, "silence");
  assert.equal(b.heard, undefined);
  assert.equal(await w.set(w.breathe, "music"), 1);
  b = (await w.at(w.breathe)).b;
  assert.equal(b.sound.mode, "breathe");
  /* Anything that isn't one of the three is nothing. */
  assert.equal(await w.set(w.vo, "loud"), 0);
  assert.deepEqual([...HEARS], ["line", "music", "silence"]);
});

test("a take of the line waits while the shot is music: it doesn't play, doesn't size the shot, and is the line's again when the line is back", async () => {
  const w = await open();
  const was = (await w.at(w.vo)).b;
  const take = await addFilmTake(w.db, { projectId: w.id, ref: w.vo, r2Key: "u/u1/films/f/takes/t.webm", durMs: 2000 });
  w.raw.prepare("UPDATE film_takes SET measured_ms = 2000, verdict = 'matches' WHERE id = ?").run(take);
  const fitted = await w.at(w.vo);
  assert.ok(fitted.sh.sound.take, "the take was meant to play under its line");
  assert.notEqual(fitted.b.dur, was.dur, "the take was meant to fit the shot, so that the next lines show it not doing so");
  await w.set(w.vo, "music");
  const music = await w.at(w.vo);
  assert.equal(music.sh.sound.take, null);
  assert.equal(music.b.sound.mode, "breathe");
  assert.equal(music.b.sound.status, "", "a music shot was marked recorded by a take of the line it had");
  await w.set(w.vo, "line");
  const back = await w.at(w.vo);
  assert.ok(back.sh.sound.take);
  assert.equal(back.b.dur, fitted.b.dur);
  assert.equal(back.b.sound.status, "rec");
});

test("words that move go with the line; a hear rule is a shot rule that parses, and an unknown word doesn't", async () => {
  const w = await open();
  const b0 = (await w.at(w.vo)).b;
  await editShot(w.db, w.id, await w.plan(), w.vo, { kind: b0.picture.kind, what: b0.picture.what, device: "kinetic" });
  assert.equal((await w.at(w.vo)).b.device, "kinetic");
  await w.set(w.vo, "music");
  assert.equal((await w.at(w.vo)).b.device, undefined);
  const ok = parseSectionRule({ kind: "shot", section: "s1", block: 0, hear: "music" }, "r1", true, 3);
  assert.equal(ok.hear, "music");
  assert.throws(() => parseSectionRule({ kind: "shot", section: "s1", block: 0, hear: "loud" }, "r1", true, 3));
  assert.throws(() => parseSectionRule({ kind: "len", section: "s1", secs: 5, hear: "music" }, "r1", true, 3));
});

test("the shot's page: three choices on a shot with a line, the one it stands on marked; what the other two mean; none for someone else's words", async () => {
  const w = await open();
  const page = async (ref: { section: string; i: number }) => {
    const { n, sec } = await w.at(ref);
    return renderShot({ projectId: w.id, film: n.film, section: sec, i: ref.i, drawings: n.drawings, wide: n.wide, clip: null } as never);
  };
  const chip = (id: string, on: boolean) => new RegExp(`<input type="radio" name="hear" value="${id}"${on ? " checked" : ""} [^>]*>${HEAR_TEXT[id as keyof typeof HEAR_TEXT]}</label>`);
  let html = await page(w.vo);
  assert.match(html, chip("line", true));
  assert.match(html, chip("music", false));
  assert.match(html, chip("silence", false));
  assert.ok(!html.includes(HEAR_SAYS.music) && !html.includes(HEAR_SAYS.silence));
  await w.set(w.vo, "music");
  html = await page(w.vo);
  assert.match(html, chip("music", true));
  assert.match(html, chip("line", false));
  assert.ok(html.includes(HEAR_SAYS.music));
  /* No box of words for a shot with no line in it now. */
  assert.doesNotMatch(html, /name="line"/);
  await w.set(w.vo, "silence");
  html = await page(w.vo);
  assert.match(html, chip("silence", true));
  assert.ok(html.includes(HEAR_SAYS.silence));
  /* The plan's own music shot: no line to offer. */
  html = await page(w.breathe);
  assert.match(html, chip("music", true));
  assert.doesNotMatch(html, /name="hear" value="line"/);
  /* Someone else's words. */
  assert.doesNotMatch(await page(w.sync), /name="hear"/);
  /* And the page's choice reaches the film: the route hands it on. */
  assert.match(readFileSync("src/index.ts", "utf8"), /line: text\("line"\), hear: text\("hear"\), device: text\("device"\),/);
});
