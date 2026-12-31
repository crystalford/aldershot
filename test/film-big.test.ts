/**
 * THE PLAYER FIRST (decision 207).
 *
 * Acceptance in the person's terms: the film is the biggest thing on its own
 * page, every way of seeing it is still there, and one press puts the page
 * back as it was and is remembered. The page itself is pressed in
 * scripts/check-presses.cjs; here is what it is made from.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { computeFilm } from "../src/film-plan.ts";
import { playerShots } from "../src/film-player.ts";
import { sampleFilmPlan } from "../src/film-store.ts";
import { FILM_ROOM_CSS, playerBig, ROOM_COOKIE } from "../src/ui/film-room.ts";
import { filmStrip, STRIP_PICTURES } from "../src/ui/pages/film-timeline.ts";
import { LENSES, renderFilm } from "../src/ui/pages/film.ts";

const plan = sampleFilmPlan(), film = computeFilm(plan), playing = playerShots(film);
const page = (more: object): string => renderFilm({ projectId: "p1", title: "t", plan, rules: [], playing, ...more } as never);

test("the player is big unless this browser asked for the small one", () => {
  assert.equal(playerBig(null), true);
  assert.equal(playerBig("a=1; b=2"), true);
  assert.equal(playerBig(`a=1; ${ROOM_COOKIE}=list; b=2`), false);
  assert.equal(playerBig(`${ROOM_COOKIE}=player`), true);
  assert.equal(playerBig(`${ROOM_COOKIE}=listen`), true);
});

test("every way of seeing the film is the same on both pages: only where things go is different", () => {
  for (const lens of LENSES) {
    const big = page({ lens, big: true }), small = page({ lens, big: false });
    assert.ok(/<div class="film-room[^"]* film-big"/.test(big) && !/<div class="film-room[^"]* film-big"/.test(small), lens);
    assert.equal(big.replace(" film-big", ""), small, lens);
    for (const x of LENSES.filter((l) => l !== "argument" && l !== "film")) assert.ok(big.includes(`/film?lens=${x}"`), `${lens} has a way to ${x}`);
    assert.ok(big.includes("/material") && big.includes('id="talk"') && big.includes('id="now"'), lens);
  }
});

test("the strip is the whole film: ten pictures however long it is, a mark for every shot, and red where a line isn't recorded", () => {
  const html = filmStrip(film, playing, "s1:0"), marks = [...html.matchAll(/<i data-now-for="([^"]+)"([^>]*)>/g)];
  assert.equal(html.match(/class="fs-pic"/g)!.length, STRIP_PICTURES);
  assert.equal(marks.length, film.sections.reduce((n, s) => n + s.blocks.length, 0));
  const kinds = film.sections.flatMap((s) => s.blocks.map((b, i) => [`${s.id}:${i}`, b.sound.mode === "vo" && b.sound.status !== "rec"] as const));
  for (const [at, needs] of kinds) if (needs) assert.match(marks.find((m) => m[1] === at)![2], /data-kind="line"/, at);
  assert.ok(marks.some((m) => !m[2].includes("data-kind")), "and not where it is");
  assert.match(marks[0][2], /is-now/);
  assert.match(html, new RegExp(`data-seek-total="${film.totalS}"`));
  assert.equal(filmStrip(film, [], ""), "");
  /* The Timeline has the whole of it already. */
  assert.ok(!page({ lens: "timeline" }).includes('id="film-strip"') && page({ lens: "rules" }).includes('id="film-strip"'));
});

test("none of it reaches the page with the small player, but the press that changes it", () => {
  const rules = FILM_ROOM_CSS.replace(/\/\*[\s\S]*?\*\//g, "").split("}").map((r) => r.split("{").at(-2)?.trim() ?? "").filter((s) => s && !s.startsWith("@"));
  for (const r of rules) for (const s of r.split(",")) assert.ok(/film-big|film-size|now-rec|data-lane|film-strip|\.fs-/.test(s), s);
});
