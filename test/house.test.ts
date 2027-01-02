/**
 * The house look (src/house.ts): what every film gets without anyone choosing
 * it — the finish and grade over the picture, each section's chapter mark,
 * and the sound under it — the same in the file and in the player.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { CHAPTER_S, FINISH_SVG, HOUSE, HOUSE_GRADE, WHOOSH_LEAD_S, chapterSvg, houseAsks, housePlan, HOUSE_SHADOWS, HOUSE_GRAIN } from "../src/house.ts";
import { filmRenderPlan } from "../src/film-render.ts";
import { filmFrom, sampleFilmPlan } from "../src/film-store.ts";
import { playerShots } from "../src/film-player.ts";
import { WIDE_DEFAULT, wideAsk } from "../src/film-wide.ts";
import { renderNow } from "../src/ui/pages/film-player.ts";
import { hasNoRaster } from "../src/graphics.ts";
import { readFileSync } from "node:fs";

const shots = () => playerShots(filmFrom(sampleFilmPlan(), {}), {}, WIDE_DEFAULT);

test("on from the start, and switched in words", () => {
  assert.equal(WIDE_DEFAULT.house, true);
  assert.deepEqual(wideAsk("drop the house look"), { rule: "house", on: false });
  assert.deepEqual(wideAsk("no grain please"), { rule: "house", on: false });
  assert.deepEqual(wideAsk("put the chapter titles back"), { rule: "sections", on: true });
  assert.equal(wideAsk("is the house look on?"), null);
});

test("a chapter mark at the start of each section, a rush of air into each one after the first, and the bed only without music", () => {
  const all = shots();
  const firsts = all.filter((s, i) => i === 0 || s.section !== all[i - 1].section);
  const plan = housePlan(all, { music: false, font: "X" });

  const long = firsts.filter((f) => all.filter((s) => s.section === f.section).reduce((n, s) => n + s.dur, 0) >= CHAPTER_S + 0.5);
  assert.deepEqual(plan.chapters.map((c) => c.start), long.map((f) => f.startS));
  assert.ok(plan.chapters.length >= 3, "the sample's sections each open with their mark");
  assert.ok(plan.chapters[0].svg.includes(">01<") && plan.chapters[0].svg.includes(firsts[0].sceneTitle.split(" ")[0]));

  assert.deepEqual(plan.whooshes, firsts.slice(1).map((f) => Math.round((f.startS - WHOOSH_LEAD_S) * 1000) / 1000), "into every section after the first, just before its cut");
  const end = all[all.length - 1].startS + all[all.length - 1].dur;
  assert.deepEqual(plan.bed, { level: plan.bed!.level, end, silent: all.filter((s) => s.sound.mode === "silence").map((s) => [s.startS, s.startS + s.dur]) });
  /* A shot planned as silence is silent under the bed too, as the music is (src/film-music.ts). */
  const k = all.findIndex((s) => s.sound.mode !== "silence");
  const hushed = all.map((s, i) => (i === k ? { ...s, sound: { ...s.sound, mode: "silence" as const } } : s));
  assert.ok(housePlan(hushed, { music: false, font: "X" }).bed!.silent.some(([a, b]) => a === all[k].startS && b === all[k].startS + all[k].dur));
  assert.ok(!plan.bed!.silent.some(([a]) => a === all[k].startS));
  assert.ok(plan.bed!.level > 0 && plan.bed!.level <= 0.08, "quiet");
  assert.equal(housePlan(all, { music: true, font: "X" }).bed, null, "a film with music of its own has no bed");

  /* A section shorter than its mark gets none: the mark would run into the next section. */
  const short = all.map((s) => (s.section === firsts[1].section ? { ...s, dur: 1 } : s));
  assert.ok(!housePlan(short, { music: false, font: "X" }).chapters.some((c) => c.start === firsts[1].startS));
});

test("everything it lays over the picture is code, and none of it is amber", () => {
  assert.ok(hasNoRaster(FINISH_SVG));
  const mark = chapterSvg(12, "A title long enough that it will not fit on one line, or even on two lines of the mark", "Inter");
  assert.ok(hasNoRaster(mark));
  assert.ok(mark.includes(">12<"));
  assert.equal((mark.match(/font-size="32"/g) ?? []).length, 2, "two lines at most");
  assert.ok(/…<\/text>/.test(mark), "and a longer title says it goes on");
  assert.ok(chapterSvg(1, "Tom & “Jerry” <b>", "Inter").includes("Tom &amp; “Jerry” &lt;b&gt;"));
  for (const c of [HOUSE.light, HOUSE.second]) {
    const [r, g, b] = [1, 3, 5].map((k) => parseInt(c.slice(k, k + 2), 16));
    assert.ok(b > r && b > g, `${c} is cool`);
  }
  /* The grade nudges the shadows blue and leaves the highlights alone: warming them is the amber this look avoids. In YUV: colorbalance went through RGB and was most of a long film's finishing time. */
  assert.doesNotMatch(HOUSE_GRADE, /colorbalance|rh=|rm=|noise=/);
  assert.ok(HOUSE_SHADOWS.u > 0 && HOUSE_SHADOWS.v <= 0 && HOUSE_SHADOWS.below > 1, "blue added, red taken, and only in the dark");
  assert.ok(HOUSE_GRAIN > 0 && HOUSE_GRAIN < 15);
  /* The encoder takes only a filter list made of these characters (container/render.mjs). */
  assert.match(HOUSE_GRADE, /^[a-z0-9=:.,_ /-]+$/i);
});

test("the render carries it when the rule is on, and the player lays the same finish and marks", () => {
  const all = shots();
  const on = filmRenderPlan(all, {}, { music: false });
  assert.equal(on.house?.finish, FINISH_SVG);
  assert.equal(on.house?.chapters.length, housePlan(all, { music: false, font: "x" }).chapters.length);
  assert.equal(filmRenderPlan(all, {}).house, undefined, "off, nothing is laid over the film");

  const page = renderNow("p1", all, 120, { house: true });
  assert.ok(page.includes(`data:image/svg+xml,${encodeURIComponent(FINISH_SVG).replace(/&/g, "&amp;")}`), "the encoder's finish, over the stage");
  assert.match(page, /class="now-grain"/);
  assert.match(page, /class="now-chapter"/);
  const data = JSON.parse(page.split('class="film-play"')[1].split(">").slice(1).join(">").split("</script>")[0]);
  assert.deepEqual(data.house.chapters.map((c: { start: number }) => c.start), on.house!.chapters.map((c) => c.start));

  const off = renderNow("p1", all, 120, {});
  assert.doesNotMatch(off, /now-finish|now-chapter|now-grain/);
});

test("the titles are on with the house look off, and off with it on, in the file and in the player (decision 279)", () => {
  const all = shots(), data = (page: string) => JSON.parse(page.split('class="film-play"')[1].split(">").slice(1).join(">").split("</script>")[0]);
  const bare = filmRenderPlan(all, {}, { music: false, ...houseAsks({ house: false, sections: true }) }).house!;
  assert.ok(bare.chapters.length > 0);
  assert.deepEqual([bare.grade, bare.grain, bare.whooshes.length, bare.bed, bare.glow, /<(rect|text|g)\b/.test(bare.finish)], ["null", 0, 0, null, undefined, false], "and nothing else is laid on");
  const plain = renderNow("p1", all, 120, { house: false, sections: true, finish: "vivid" });
  assert.match(plain, /class="now-chapter"/);
  assert.doesNotMatch(plain, /now-finish|now-grain|now-glow|;filter:/);
  const on = filmRenderPlan(all, {}, { music: false, ...houseAsks({ house: true, sections: false, finish: "vivid" }) }).house!;
  assert.equal(on.chapters.length, 0);
  assert.ok(on.grade !== "null" && on.whooshes.length > 0);
  assert.equal(data(renderNow("p1", all, 120, { house: true, sections: false, finish: "vivid" })).house.chapters.length, 0);
  assert.equal(houseAsks({ house: false, sections: false }), undefined);
});

test("the render job asks for it by the film's own rule, and says whether the film has music", () => {
  /* Pinned in the source: the job needs an encoder and storage to run, and no test here has either. */
  const job = readFileSync(new URL("../src/film-render.ts", import.meta.url).pathname, "utf8").split("export async function filmForEncoder")[1];
  assert.match(job, /filmRenderPlan\(shots, pictures, houseAsks\(now\.wide\) \? \{ music: Boolean\(track\), \.\.\.houseAsks\(now\.wide\) \} : undefined, now\.wide\.score && !track, now\.wide\.loop, \{ score: now\.wide\.score, track: Boolean\(track\), touches: now\.wide\.touches \}, Boolean\(now\.sounds\)\)/);
});
