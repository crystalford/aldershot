/**
 * THE SHOT'S PAGE, IN THE ORDER A PERSON NEEDS IT (decision 71).
 *
 * Acceptance in the person's terms: open a shot and the first thing on the
 * page is what the shot needs and the press that does it; under that, how
 * the shot is made, a row a thing, each saying what it is now with its
 * controls shut inside it; and beside it the film's shots, so the next one
 * is a press away. Nothing a shot could be told before is gone: every
 * control is still in the one form, saved by the one press.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { computeFilm, type ComputedBlock, type ComputedFilm } from "../src/film-plan.ts";
import { filmNow, getFilmPlan, openSampleScene, sampleFilmPlan } from "../src/film-store.ts";
import { pictureNeed } from "../src/film-needs.ts";
import { cardsOf, isSaid, unvoiced } from "../src/ui/pages/film-board.ts";
import { scoutOn } from "../src/film-crew.ts";
import { DatabaseSync } from "node:sqlite";
import { fakeD1, schema } from "./helpers/fake-d1.ts";
import { shotsNow } from "../src/film-player.ts";
import { BACK_TO_FILM, JOB, MADE_HEAD, OTHER_PICTURE, renderShot, ROW, SAME_PICTURE, SAVE_SHOT, scoutBackSays, UNHEARD_SAYS, WAYS_IN, WAY_TEXT, wayOf, type ShotPageData } from "../src/ui/pages/film-shot.ts";
import { WIDE_DEFAULT } from "../src/film-wide.ts";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const film = computeFilm(sampleFilmPlan());
const LINK = { find: null, said: { search: null, key: true } };
/** The page for one shot of a film, with whatever else the route would hand it. */
const pageOf = (f: ComputedFilm, at: string, more: Partial<ShotPageData> = {}): string => {
  const [sid, i] = at.split(":");
  const section = f.sections.find((s) => s.id === sid)!;
  return renderShot({ projectId: "p1", film: f, section, i: Number(i), drawings: [], edited: false, oldTake: false, saved: null, takes: [], versions: [], picked: null, now: 0, ...more } as ShotPageData);
};
const page = (at: string, more: Partial<ShotPageData> = {}) => pageOf(film, at, more);
/** The same film with one shot changed. */
const withShot = (at: string, to: (b: ComputedBlock) => ComputedBlock): ComputedFilm => {
  const [sid, i] = at.split(":");
  return { ...film, sections: film.sections.map((s) => (s.id === sid ? { ...s, blocks: s.blocks.map((b, k) => (k === Number(i) ? to(b) : b)) } : s)) };
};
const job = (html: string) => html.slice(html.indexOf('<section id="job"'), html.indexOf("</section>", html.indexOf('<section id="job"')));
const jobIs = (html: string) => (html.match(/<section id="job" data-job="(\w+)"/) ?? [])[1];
const ways = (html: string) => [...job(html).matchAll(/<a href="#way-(\w+)" data-bring="(\w+)"( aria-current="true")?>/g)].map((m) => [m[1], m[2], Boolean(m[3])]);
const shotIs = (at: string) => {
  const [sid, i] = at.split(":");
  const b = film.sections.find((s) => s.id === sid)!.blocks[Number(i)];
  return [b.picture.kind, pictureNeed(b), b.sound.mode, b.sound.status ?? ""].join(" ");
};

test("the sample's shots are what this test takes them for", () => {
  assert.equal(shotIs("s7:1"), "wanted empty sync wanted");
  assert.equal(shotIs("s5:0"), "wanted empty vo draft");
  assert.equal(shotIs("s3:0"), "card empty vo rec");
  assert.equal(shotIs("s1:0"), "found waiting breathe ");
  assert.equal(shotIs("s3:1"), "sketch done vo draft");
  assert.equal(shotIs("s2:2"), "you done vo rec");
  assert.equal(shotIs("s2:1"), "hold done silence ");
});

test("ACCEPTANCE: a shot waiting for its clip says so first, with Scout's press and the ways to bring it in yourself, above everything about how it is made", () => {
  const html = page("s7:1", { link: LINK });
  assert.equal(jobIs(html), "picture");
  assert.ok(job(html).includes(`<span>${JOB.clip}</span>`) && job(html).includes(`>${JOB.scout.unsent}<`));
  /* Scout is the first press: a clip somebody speaks in is his to look for like any other real thing. */
  assert.match(job(html), new RegExp(`<form data-scout method="post" action="/p/p1/film/shot/scout"[^>]*><input type="hidden" name="at" value="s7:1"><button[^>]*>${JOB.scoutGo.unsent.replace("$", "\\$")}</button></form><span[^>]*>${JOB.orBring}</span>`));
  /* Every way that has controls on the page, in order, none open until one is pressed. */
  assert.deepEqual(ways(html), [["upload", "upload", false], ["lib", "lib", false], ["said", "said", false], ["link", "link", false]]);
  for (const [id] of ways(html)) {
    assert.ok(job(html).includes(`<span>${WAYS_IN[id as "upload"][0]}</span><span>${WAYS_IN[id as "upload"][1]}</span>`), String(id));
    assert.equal(html.split(`<div id="way-${id}" data-bring-body="${id}"`).length, 2, `${id} has its controls, once`);
  }
  /* The controls each way opens are the ones that do it. */
  const body = (id: string) => html.slice(html.indexOf(`<div id="way-${id}"`), html.indexOf('<div id="way-', html.indexOf(`<div id="way-${id}"`) + 10) > 0 ? html.indexOf('<div id="way-', html.indexOf(`<div id="way-${id}"`) + 10) : html.indexOf('<form method="post" action="/p/p1/film/shot"'));
  assert.ok(body("upload").includes('id="clip"') && body("lib").includes('id="stock"') && body("said").includes('id="said"') && body("link").includes('id="link"'));
  /* Above how it's made; and nothing asks for a different picture of a shot that has none. */
  assert.ok(html.indexOf('id="job"') < html.indexOf('class="shot-bring"') && html.indexOf('class="shot-bring"') < html.indexOf(MADE_HEAD));
  assert.ok(!html.includes("data-other") && !job(html).includes("data-record"));
  /* The picture's place is drawn as a gap. */
  assert.match(html, /<div class="shot-see" data-gap /);
});

test("ACCEPTANCE: something real says where Scout stands on it — not sent, out looking, back without it — and never that it is found while it is not", () => {
  const at = "s7:1", b = film.sections.find((s) => s.id === "s7")!.blocks[1];
  const row = (html: string) => (html.match(/<details data-row="picture">\s*<summary><span class="shot-k">Picture<\/span><span class="shot-v"><span data-content class="shot-val">([^<]*)</) ?? [])[1];
  /* Not sent: the press sends him, for this shot's scene. */
  const unsent = page(at, { link: LINK });
  assert.equal(row(unsent), ROW.realNot.not);
  assert.ok(!job(unsent).includes(JOB.scout.looking) && !job(unsent).includes(JOB.scout.missed));
  /* Out looking: said, with no press to send him twice, and the ways to bring it in meanwhile. */
  const looking = page(at, { link: LINK, scout: "looking" });
  assert.ok(job(looking).includes(`>${JOB.scout.looking}<`) && !job(looking).includes("data-fill") && !job(looking).includes("data-scout") && job(looking).includes(`>${JOB.orBringNow}<`) && !job(looking).includes(`>${JOB.orBring}<`));
  assert.equal(row(looking), ROW.realNot.looking);
  assert.equal(ways(looking).length, 4);
  /* Back without it: said, and he can be sent again. */
  const missed = page(at, { link: LINK, scout: "missed" });
  assert.ok(job(missed).includes(`>${JOB.scout.missed}<`));
  assert.match(job(missed), new RegExp(`name="at" value="s7:1"><button[^>]*>${JOB.scoutGo.missed.replace("$", "\\$")}</button></form>`));
  assert.equal(row(missed), ROW.realNot.not);
  /* Found, the row says so; and where he stands is only said of a shot that is his and empty. */
  assert.equal(row(page("s1:0", { link: LINK, scout: "missed" })), WAY_TEXT[wayOf("found")].name);
  assert.equal(WAY_TEXT[wayOf(b.picture.kind)].name, "Found by Scout");
  assert.ok(!job(page("s1:0", { link: LINK, scout: "looking" })).includes(JOB.scout.looking));
  assert.ok(!job(page("s3:0", { scout: "looking" })).includes(JOB.scout.looking) && job(page("s3:0", { scout: "looking" })).includes("data-fill"));  /* His newest run for this shot broke: said, and he can be sent again. */
  const broke = page(at, { link: LINK, scout: "broke" });
  assert.ok(job(broke).includes(`>${JOB.scout.broke}<`) && !job(broke).includes(JOB.scout.unsent));
  assert.match(job(broke), new RegExp(`name="at" value="s7:1"><button[^>]*>${JOB.scoutGo.broke.replace("$", "\\$")}</button></form>`));
  /* The press is the whole of it: its route sends for this shot alone, and only when it is his and nobody is out for it. */
  const idx = readFileSync(join(import.meta.dirname, "..", "src", "index.ts"), "utf8"), route = idx.slice(idx.indexOf('app.post("/p/:id/film/shot/scout"'), idx.indexOf("SEND SCOUT TO SOURCE A CLAIM"));
  assert.ok(route.includes("planFill(now.film, ref.section, now.busy).scout.filter((r) => r.section === ref.section && r.i === ref.i)") && route.includes("if (his.length) await sendCrew(c.env, c.executionCtx, user.id, project.id, plan, now.film, his, []);"));
  assert.match(JOB.scoutGo.unsent, /^Send Scout · up to \$\d+\.\d\d$/);
  /* The route says it from what the crew's runs say. */
  assert.ok(readFileSync(join(import.meta.dirname, "..", "src", "index.ts"), "utf8").includes("scout: scoutOn(ref, now),"));
  const ref = { section: "s7", i: 1 }, run = (status: string, refs = [ref]) => ({ id: status, status, createdAt: 1, refs }), none = { busy: new Set<string>(), missed: [], runs: [] };
  assert.equal(scoutOn(ref, none), null);
  assert.equal(scoutOn(ref, { ...none, busy: new Set(["s7:1"]), runs: [run("failed")] }), "looking");
  assert.equal(scoutOn(ref, { ...none, missed: [ref] }), "missed");
  assert.equal(scoutOn(ref, { ...none, runs: [run("failed")] }), "broke");
  assert.equal(scoutOn(ref, { ...none, runs: [run("done"), run("failed")] }), null, "the newest run for it is the one that counts");
  assert.equal(scoutOn(ref, { ...none, runs: [run("done", [{ section: "s7", i: 0 }]), run("failed")] }), "broke", "a later run for another shot is not about this one");
  assert.equal(scoutOn({ section: "s7", i: 0 }, { ...none, runs: [run("failed")] }), null);
});

test("ACCEPTANCE: back without it but with links he can't listen to, Scout hands them over first, as nobody's word on what is in them; and only then", () => {
  const at = "s7:1", unheard = [{ url: "https://www.loc.gov/item/1/?a=1&b=2", title: "Man in <Space>", who: "Disney", at: "The Library of Congress" }, { url: "https://example.org/2", title: "Von Braun, 1955", who: null, at: "YouTube" }];
  const html = page(at, { link: LINK, scout: "missed", unheard });
  assert.ok(job(html).includes(`>${JOB.close}<`) && !job(html).includes(JOB.scout.missed));
  assert.deepEqual(ways(html).map((w) => [w[0], w[2]]), [["scout", true], ["upload", false], ["lib", false], ["said", false], ["link", false]]);
  const body = html.slice(html.indexOf('<div id="way-scout"'), html.indexOf('<div id="way-upload"'));
  assert.ok(body.includes(UNHEARD_SAYS) && body.includes("Man in &lt;Space&gt;") && body.includes("The Library of Congress · Disney"));
  /* Each can be opened where it is, and kept only by the person's own press. */
  assert.equal(body.split('action="/p/p1/film/link"').length, 3);
  assert.ok(body.includes(`name="at" value="${at}"`) && body.includes('name="url" value="https://www.loc.gov/item/1/?a=1&amp;b=2"') && body.includes('<a href="https://www.loc.gov/item/1/?a=1&amp;b=2" target="_blank" rel="noopener"'));
  /* Where he looked, where he couldn't, and what it cost, in the same breath; and only once he is back without it. */
  const scoutBack = { asked: ["the Library of Congress", "television news", "news articles"], couldnt: ["YouTube"], usd: 0.23 };
  const says = "He searched the Library of Congress, television news and news articles. He couldn’t search YouTube, so it could still be there. It cost about 23¢ on your key.";
  assert.equal(scoutBackSays(scoutBack), says);
  assert.equal(scoutBackSays({ asked: ["news articles"], couldnt: [], usd: 0 }), "He searched news articles.");
  assert.ok(job(page(at, { link: LINK, scout: "missed", scoutBack })).includes(`${JOB.scout.missed} <span data-content>${says}</span>`));
  for (const s of ["looking", "broke", null] as const) assert.ok(!page(at, { link: LINK, scout: s, scoutBack }).includes("He searched"), String(s));
  /* He can still be sent again; and none of it when he is out, or broke, or found nothing like it. */
  assert.ok(job(html).includes(`>${JOB.scoutGo.missed}</button>`));
  for (const more of [{ scout: "looking", unheard }, { scout: "broke", unheard }, { scout: "missed", unheard: [] }, { unheard }] as Array<Partial<ShotPageData>>) assert.ok(!page(at, { link: LINK, ...more }).includes('id="unheard"'), JSON.stringify(more).slice(0, 40));
});

test("a picture Aldershot would find or draw: its own press first, and the ways to bring one in second, none open", () => {
  const html = page("s5:0", { link: LINK });
  assert.equal(jobIs(html), "picture");
  assert.ok(job(html).includes(`<span>${JOB.picture}</span>`) && job(html).includes(`>${JOB.scout.unsent}<`));
  assert.match(job(html), new RegExp(`<form data-scout method="post" action="/p/p1/film/shot/scout"[^>]*><input type="hidden" name="at" value="s5:0"><button[^>]*>${JOB.scoutGo.unsent.replace("$", "\\$")}</button></form><span[^>]*>${JOB.orBring}</span>`));
  assert.ok(job(html).includes('<div class="shot-ways" data-second>'));
  assert.ok(ways(html).length >= 2 && ways(html).every(([, , on]) => !on), "none is open until one is pressed");
  /* Its line isn't recorded either: said, second. */
  assert.ok(job(html).includes(JOB.alsoRecord) && job(html).includes('data-record href="/p/p1/film/booth?line=s5%3A0"'));
  /* A title card has nothing to bring in: only the press. */
  const card = page("s3:0");
  assert.ok(job(card).includes(`>${JOB.crew}<`) && job(card).includes(`<a data-fill href="/p/p1/film/fill" `) && job(card).includes(`>${JOB.crewGo}</a>`));
  assert.ok(job(card).includes("data-fill") && !job(card).includes("shot-ways") && !job(card).includes(JOB.orBring) && !card.includes('class="shot-bring"><div'));
  assert.ok(!job(card).includes("data-record"), "its line is recorded");
});

test("a shot of you is yours to bring; a picture set to be made is made here, first", () => {
  const you = pageOf(withShot("s2:2", (b) => ({ ...b, picture: { ...b.picture, status: "wanted" } })), "s2:2");
  assert.ok(job(you).includes(`>${JOB.yours}<`) && !job(you).includes("data-fill"));
  assert.deepEqual(ways(you)[0], ["upload", "upload", true]);
  const gen = pageOf(withShot("s5:1", (b) => ({ ...b, picture: { ...b.picture, kind: "gen", status: "ghost" } })), "s5:1", { gen: { can: true, says: "x", price: "7¢", busy: false } });
  assert.ok(job(gen).includes(`>${JOB.ways}<`) && !job(gen).includes("data-fill"));
  assert.deepEqual(ways(gen)[0], ["gen", "gen", true]);
  assert.ok(gen.indexOf('<div id="way-gen"') < gen.indexOf('id="gen"') && gen.indexOf('id="gen"') < gen.indexOf(MADE_HEAD));
});

test("a new picture is checked first; then the line is recorded; then nothing is left, and each says only that", () => {
  const look = page("s1:0", { link: LINK });
  assert.equal(jobIs(look), "look");
  assert.match(job(look), new RegExp(`<span>${JOB.look}</span>[\\s\\S]*>${JOB.lookSays}<[\\s\\S]*<a href="/p/p1/film/look\\?scene=s1"[^>]*>${JOB.lookGo}</a>`));
  assert.ok(!job(look).includes("data-bring") && !job(look).includes("shot-ok"));
  const rec = page("s3:1");
  assert.equal(jobIs(rec), "record");
  assert.ok(job(rec).includes(`<span>${JOB.record}</span>`) && job(rec).includes(`>${JOB.recordSays}<`) && !job(rec).includes(JOB.alsoRecord));
  assert.match(job(rec), new RegExp(`<a data-record href="/p/p1/film/booth\\?line=s3%3A1"[^>]*>.*${JOB.recordGo}</a>`));
  for (const at of ["s2:2", "s2:1"]) {
    const done = page(at);
    assert.equal(jobIs(done), "done", at);
    assert.ok(job(done).includes(`<i aria-hidden="true" class="shot-ok"></i><span>${JOB.done}</span>`) && job(done).includes(`>${JOB.doneSays}<`));
    assert.ok(!job(done).includes("<a "), "nothing to press");
  }
  /* A waiting picture whose line is unrecorded says both, the picture first. */
  const both = page("s6:0", { link: LINK });
  assert.equal(jobIs(both), "look");
  assert.ok(job(both).indexOf(JOB.lookGo) < job(both).indexOf(JOB.alsoRecord));
});

test("ACCEPTANCE: how the shot is made is a short list — a row a thing, saying what it is now, with its controls shut inside, all in the one form", () => {
  const html = page("s3:1", { wide: WIDE_DEFAULT, rec: { way: "gen", why: "Because." } });
  const form = html.slice(html.indexOf('<form method="post" action="/p/p1/film/shot"'), html.indexOf("</form>", html.indexOf('<form method="post" action="/p/p1/film/shot"')));
  assert.deepEqual([...html.matchAll(/<details data-row="([\w-]+)">/g)].map((m) => m[1]), ["picture", "sound", "told", "length", "on-top"]);
  assert.deepEqual([...form.matchAll(/<details data-row="([\w-]+)">/g)].length, 5, "every row is in the form");
  assert.ok(html.indexOf(MADE_HEAD) < html.indexOf('data-row="picture"'));
  const rowOf = (id: string) => form.slice(form.indexOf(`<details data-row="${id}">`), form.indexOf("</details>", form.indexOf(`<details data-row="${id}">`)));
  const says = (id: string) => rowOf(id).slice(0, rowOf(id).indexOf("</summary>"));
  const b = film.sections.find((s) => s.id === "s3")!.blocks[1];
  /* What each is now, in its summary; no row is open. */
  assert.ok(says("picture").includes(`<span class="shot-k">${ROW.picture}</span>`) && says("picture").includes(`class="shot-val">${WAY_TEXT[wayOf(b.picture.kind)].name}</span>`));
  assert.ok(says("picture").includes('id="rec"') && says("picture").includes("Aldershot recommends <span data-content>a generated still</span>.") && says("picture").includes(">Because.</span>"));
  assert.ok(says("sound").includes(`<span class="shot-k">${ROW.words}</span>`) && says("sound").includes(`class="shot-sub">${ROW.voNot}</span>`) && says("sound").includes("NASA thought of space"));
  assert.ok(says("length").includes(`class="shot-val">${b.dur} seconds</span>`));
  assert.ok(says("on-top").includes(`<span class="shot-k">${ROW.comes}</span>`) && says("on-top").includes(`class="shot-val">${ROW.cut}</span>`));
  assert.ok(!/<details data-row="[\w-]+" open/.test(html));
  /* The controls are the same ones, inside the row they belong to. */
  assert.ok(rowOf("picture").includes('name="kind"') && rowOf("picture").includes('id="shot-what"'));
  assert.ok(rowOf("sound").includes('id="shot-line"') && rowOf("told").includes('name="device"') && rowOf("length").includes('id="shot-secs"') && rowOf("on-top").includes('name="tin"'));
  assert.ok(!html.includes('<div class="shot-in"></div>'), "and inside the part of the row that opens");
  for (const id of ["picture", "sound", "told", "length", "on-top"]) assert.ok(!says(id).includes("<input") && !says(id).includes("<textarea"), `${id}: nothing to fill in until it is opened`);
  /* One press saves them. */
  assert.equal(html.split(`>${SAVE_SHOT}</button>`).length, 2);
  assert.ok(form.includes(`>${SAVE_SHOT}</button>`) && form.lastIndexOf("</details>") < form.indexOf(`>${SAVE_SHOT}</button>`));
  /* A recorded line says so; a clip's words are theirs; a quiet shot says what is heard. */
  assert.ok(page("s2:2").includes(`class="shot-sub">${ROW.voRec}</span>`));
  assert.ok(page("s7:1", { link: LINK }).includes(`<span class="shot-k">${ROW.sound}</span><span class="shot-v"><span data-content class="shot-val">${ROW.theirs}</span>`));
  assert.ok(page("s2:1").includes(`<span class="shot-k">${ROW.sound}</span><span class="shot-v"><span data-content class="shot-val">Silence</span>`));
  assert.ok(page("s1:0", { link: LINK }).includes(`class="shot-val">No voice</span>`));
  /* A first shot that dissolves in says so. */
  assert.ok(page("s1:0", { link: LINK, wide: { ...WIDE_DEFAULT, dissolve: true } }).includes(`class="shot-val">${ROW.dissolve}</span>`));
  assert.ok(page("s3:1", { wide: { ...WIDE_DEFAULT, dissolve: true } }).includes(`class="shot-val">${ROW.cut}</span>`), "only the first");
  /* With no rules to show there is no row for them, and a row with nothing to change is not drawn. */
  assert.ok(!page("s3:1").includes('data-row="on-top"') && !page("s2:1").includes('data-row="told"') && !page("s3:1").includes('data-row="look"') && !page("s3:1").includes('data-row="camera"'));
});

test("a shot whose picture is in keeps the ways to another one a press away, and open when one of them has something to show", () => {
  const html = page("s9:0", { link: LINK });
  assert.ok(!html.includes('class="shot-bring"'));
  assert.match(html, new RegExp(`</form>\\s*<details data-other><summary><span>${OTHER_PICTURE}</span></summary>`));
  const other = html.slice(html.indexOf("<details data-other"));
  assert.ok(other.includes('id="clip"') && other.includes('id="stock"') && other.includes('id="link"'));
  assert.ok(!job(html).includes("data-bring"), "and they are not the shot's job");
  for (const more of [{ lib: { asks: "NASA", q: "moon", nasa: true, talk: null } }, { stockWhy: "none" }, { fetching: { line: "Fetching", failed: false } }, { link: { ...LINK, problem: "no" } }, { link: { ...LINK, linked: true } }] as Array<Partial<ShotPageData>>)
    assert.ok(page("s9:0", { link: LINK, ...more }).includes("<details data-other open>"), JSON.stringify(more));
  /* A shot with no way to another picture has no such press. */
  assert.ok(!page("s2:1").includes("data-other"));
  /* What is on the shot is not a way to another picture: its clip, with its trim, stays on the page, above how it is made. */
  const clip = { id: "c", ref: { section: "s9", i: 0 }, key: "u/u1/films/p1/c.mp4", mime: "video/mp4", durMs: 9000, at: 1, fromMs: 0, sourceId: null, note: null };
  const on = page("s9:0", { link: LINK, clip } as Partial<ShotPageData>);
  const box = on.slice(on.indexOf('<div class="shot-bring" data-on-shot>'), on.indexOf(MADE_HEAD));
  assert.ok(on.includes('<div class="shot-bring" data-on-shot>') && box.includes('id="clip"') && !box.includes("data-bring-body"));
  const rest = on.slice(on.indexOf("<details data-other"));
  assert.ok(!rest.includes('id="clip"') && rest.includes('id="stock"') && rest.includes('id="link"'), "and the other ways are still a press away");
  assert.ok(!html.includes("data-on-shot"), "with nothing on it there is no such box");
  /* And its row says what it is, a clip or a photo, with no word of what would have been recommended in its place. */
  const rowOf = (h: string) => h.slice(h.indexOf('<details data-row="picture">'), h.indexOf("</summary>", h.indexOf('<details data-row="picture">')));
  const rec = { way: "sketch" as const, why: "Because." };
  assert.ok(rowOf(page("s9:0", { link: LINK, clip, rec } as Partial<ShotPageData>)).includes(`class="shot-val">${ROW.clipOn}</span>`) && !page("s9:0", { link: LINK, clip, rec } as Partial<ShotPageData>).includes('id="rec"'));
  assert.ok(rowOf(page("s9:0", { link: LINK, clip: { ...clip, mime: "image/jpeg" } } as Partial<ShotPageData>)).includes(`class="shot-val">${ROW.photoOn}</span>`));
  assert.ok(rowOf(page("s9:0", { link: LINK, rec })).includes('id="rec"') && !rowOf(page("s9:0", { link: LINK, rec })).includes(ROW.clipOn));
});

test("ACCEPTANCE: the film's shots are beside the page — every one a link, this one marked, a gap drawn as a gap, an unrecorded line dotted", () => {
  const html = page("s3:1");
  const nav = html.slice(html.indexOf('<nav class="shot-film"'), html.indexOf("</nav>"));
  const all = film.sections.flatMap((s) => s.blocks.map((b, i) => ({ at: `${s.id}:${i}`, b })));
  assert.deepEqual([...nav.matchAll(/<a href="\/p\/p1\/film\/shot\?at=([^"]+)"( aria-current="true")? data-shot="([^"]+)">/g)].map((m) => [decodeURIComponent(m[1]), m[3], Boolean(m[2])]), all.map((x) => [x.at, x.at, x.at === "s3:1"]));
  assert.equal(nav.split(" data-gap>").length - 1, all.filter((x) => pictureNeed(x.b) === "empty").length);
  assert.equal(nav.split(`<i title="${JOB.record}"></i>`).length - 1, all.filter((x) => unvoiced(x.b) && isSaid(x.b)).length);
  assert.ok(nav.includes(`<a href="/p/p1/film?scene=s3" data-back>‹ ${BACK_TO_FILM}</a>`));
  /* What is said, or how long it is quiet; and the acts' names, where there is more than one. */
  assert.ok(nav.includes(">NASA thought of space as a roa") && nav.includes(">Silence for 5 seconds<"));
  assert.equal(nav.split('class="shot-act"').length - 1, film.sections.length);
  const one = { ...film, sections: [film.sections[2]] };
  assert.ok(!pageOf(one, "s3:1").includes('class="shot-act"'));
  /* The list is beside the shot, before it; and the next and the one before are a press each at the top. */
  assert.ok(html.indexOf('<nav class="shot-film"') < html.indexOf('<div class="shot-panel">'));
  assert.match(html, /<span class="shot-hop">\s*<a href="\/p\/p1\/film\/shot\?at=s3%3A0">Previous shot<\/a>\s*<a href="\/p\/p1\/film\/shot\?at=s3%3A2">Next shot<\/a>/);
  assert.ok(!page("s1:0", { link: LINK }).includes(">Previous shot<") && !page(all.at(-1)!.at).includes(">Next shot<"));
});

test("the list shows a picture once: shots over one picture hang from the first, and a gap is a gap wherever it is", async () => {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  const db = fakeD1(raw) as unknown as D1Database, id = await openSampleScene(db, "u1");
  const now = await filmNow(db, id, (await getFilmPlan(db, id))!), shots = shotsNow(now), sec = now.film.sections[0];
  const list = (f: ComputedFilm) => { const h = renderShot({ projectId: "p1", film: f, shots, section: f.sections[0], i: 0, drawings: [], edited: false, oldTake: false, saved: null, takes: [], versions: [], picked: null, now: 0 } as never); const nav = h.slice(h.indexOf('<nav class="shot-film"'), h.indexOf("</nav>")); return nav.split("<a href=").slice(2).map((a) => (a.includes(" data-gap>") ? "gap" : a.includes(" data-same ") ? "same" : /<span class="shot-th film-thumb">.+<\/span>\s*<span class="shot-li">/.test(a) ? "picture" : "nothing")); };
  /* The same gathering the storyboard has, so the two never disagree. */
  const runs = cardsOf(sec, new Map(shots.map((x) => [`${x.section}:${x.shot - 1}`, x])));
  assert.ok(runs.some((r) => r.length >= 3), "the sample has several shots over one picture");
  const want = sec.blocks.map((b, i) => (pictureNeed(b) === "empty" ? "gap" : runs.some((r) => r.indexOf(i) > 0) ? "same" : "picture"));
  assert.deepEqual(list(now.film), want);
  assert.ok(want.includes("same") && want.includes("picture") && want.includes("gap"));
  /* A gap in the middle of a run is drawn as one, and the picture is shown again after it. */
  const run = runs.find((r) => r.length >= 3)!, hole = run[1];
  const holed = { ...now.film, sections: [{ ...sec, blocks: sec.blocks.map((b, i) => (i === hole ? { ...b, picture: { ...b.picture, kind: "wanted" as const, status: "wanted" as const } } : b)) }] } as ComputedFilm;
  assert.deepEqual(list(holed).slice(run[0], run[0] + 3), ["picture", "gap", "picture"]);
  assert.ok(renderShot({ projectId: "p1", film: now.film, shots, section: sec, i: 0, drawings: [], edited: false, oldTake: false, takes: [], versions: [], picked: null, now: 0 } as never).includes(` data-same title="${SAME_PICTURE}"></span>`));
});
