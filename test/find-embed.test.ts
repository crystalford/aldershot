/**
 * A CLEARED FIND PLAYS FROM WHERE IT IS (src/find-embed.ts).
 *
 * In the person's terms: a found shot they have cleared plays in the cut,
 * in the platform's own player, from the find's moment; a find still to
 * check stays a card with a link; a shot with a file of theirs plays the
 * file; and a page that is merely open asks the platform for nothing.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { EMBED_HOST, findEmbed, youtubeId } from "../src/find-embed.ts";
import { filmFrom, sampleFilmPlan } from "../src/film-store.ts";
import { playerShots } from "../src/film-player.ts";
import { playerScript, renderNow } from "../src/ui/pages/film-player.ts";
import type { SectionRule } from "../src/film-plan.ts";
import type { Find } from "../src/film-crew.ts";
import type { FilmClip } from "../src/film-clips.ts";

const ID = "dQw4w9WgXcQ";

test("a YouTube link in any of its shapes gives the video's id; anything else gives none", () => {
  for (const url of [
    `https://www.youtube.com/watch?v=${ID}`,
    `https://youtube.com/watch?t=12s&v=${ID}&list=PL1`,
    `https://m.youtube.com/watch?v=${ID}`,
    `https://youtu.be/${ID}?t=40`,
    `https://www.youtube.com/shorts/${ID}`,
    `https://www.youtube.com/live/${ID}?feature=share`,
    `https://www.youtube.com/embed/${ID}`,
    `http://www.youtube.com/watch?v=${ID}`,
  ]) assert.equal(youtubeId(url), ID, url);
  for (const url of [
    "https://vimeo.com/123456789",
    `https://notyoutube.com/watch?v=${ID}`,
    `https://youtube.com.evil.example/watch?v=${ID}`,
    "https://www.youtube.com/watch?v=short",
    `https://www.youtube.com/watch?v=${ID}"><script>`,
    "https://www.youtube.com/channel/UCabcdefghijk",
    "https://www.youtube.com/watch",
    `javascript:alert("${ID}")`,
    `ftp://youtube.com/watch?v=${ID}`,
    "not a link",
    "",
  ]) assert.equal(youtubeId(url), null, url);
});

test("the embed's address: the no-cookie host, the id and nothing else of the link, muted unless the find is what's heard", () => {
  assert.equal(EMBED_HOST, "https://www.youtube-nocookie.com");
  assert.equal(findEmbed(`https://www.youtube.com/watch?v=${ID}&list=PLx&t=9s`, false), `https://www.youtube-nocookie.com/embed/${ID}?autoplay=1&playsinline=1&rel=0&mute=1`);
  assert.equal(findEmbed(`https://youtu.be/${ID}`, true), `https://www.youtube-nocookie.com/embed/${ID}?autoplay=1&playsinline=1&rel=0&mute=0`);
  assert.equal(findEmbed("https://vimeo.com/123456789", true), null);
  /* No start or end here: the page adds them when the shot comes up. */
  assert.doesNotMatch(findEmbed(`https://youtu.be/${ID}`, false)!, /start=|end=/);
});

/* The sample film's found shots: s6:0 kept (cleared), s11:0 still to check. */
const plan = sampleFilmPlan();
const KEEP = (section: string, block: number, at: number): SectionRule => ({ id: `k${section}${block}`, on: true, kind: "picture", section, block, status: "approved", at });
const find = (section: string, url: string, startS: number): Find => ({ ref: { section, i: 0 }, ledgerId: `l${section}`, at: 5, url, title: "Man in Space", channel: "Disney", quote: "q", startS });
const world = (o: { url?: string; clips?: FilmClip[] } = {}) => {
  const parts = { finds: [find("s6", o.url ?? `https://www.youtube.com/watch?v=${ID}`, 12.4), find("s11", `https://www.youtube.com/watch?v=${ID}`, 30)], rules: [KEEP("s6", 0, 50)], clips: o.clips ?? [] };
  const film = filmFrom(plan, parts);
  const shots = playerShots(film, parts);
  const of = (s: string) => shots.find((x) => x.section === s && x.shot === 1)!;
  return { film, shots, of };
};

test("ACCEPTANCE: a cleared find carries its embed; one still to check, one that isn't YouTube, and one with the person's file don't", () => {
  const w = world();
  const cleared = w.of("s6");
  assert.equal(cleared.label, "Checked");
  assert.equal(cleared.embed, `https://www.youtube-nocookie.com/embed/${ID}?autoplay=1&playsinline=1&rel=0&mute=${cleared.sound.mode === "sync" ? 0 : 1}`);
  assert.equal(cleared.find!.atS, 12.4);
  /* Still a preview: a card with a link, and nothing plays. */
  const preview = w.of("s11");
  assert.ok(preview.find, "it has its find");
  assert.equal(preview.embed, null);
  /* Every other shot has none. */
  assert.equal(w.shots.filter((x) => x.embed).length, 1);
  /* Not YouTube: the card and its link. */
  assert.equal(world({ url: "https://archive.org/details/ManInSpace" }).of("s6").embed, null);
  /* A file of the person's on the shot plays instead. */
  const file: FilmClip = { id: "c1", ref: { section: "s6", i: 0 }, key: "u1/clips/c1.mp4", mime: "video/mp4", durMs: 9000, fromMs: 0, sourceId: null, note: null, ownSound: false, at: 60 };
  const filed = world({ clips: [file] }).of("s6");
  assert.equal(filed.look, "clip");
  assert.equal(filed.clip!.src, "/media/u1/clips/c1.mp4");
  assert.equal(filed.embed, null);
});

test("heard only where the shot's sound is the find's own words", () => {
  const src = readFileSync("src/film-player.ts", "utf8");
  assert.match(src, /const embed = f && kind === "found" && \(status === "have" \|\| status === "approved"\) && !file && !filmed \? findEmbed\(f\.url, mode === "sync"\) : null;/);
});

test("the page: a place for the player above everything on the stage, empty until the film plays", () => {
  const w = world();
  const html = renderNow("p1", w.shots, w.film.totalS);
  assert.match(html, /<div class="now-embed" hidden style="position:absolute;inset:0;z-index:5;background:#000"><\/div>/);
  assert.doesNotMatch(html, /<iframe/, "an open page asks the platform for nothing");
  /* It is the stage's last child, so nothing of ours is drawn after it. */
  const stage = html.slice(html.indexOf('class="now-frame"'));
  const end = stage.indexOf('<div class="now-embed"');
  assert.ok(end > 0);
  assert.match(stage.slice(end), /^<div class="now-embed"[^>]*><\/div>\s*<\/div>/);
  const z = [...stage.slice(0, end).matchAll(/z-index:(\d+)/g)].map((m) => Number(m[1]));
  assert.ok(z.every((n) => n < 5), `something on the stage sits above the player: ${z.join(", ")}`);
  /* The shot's data reaches the page. */
  const json = /<script type="application\/json" class="film-play" id="film-play">([\s\S]*?)<\/script>/.exec(html)![1];
  assert.equal(JSON.parse(json).shots.filter((s: { embed?: string }) => s.embed).length, 1);
});

test("the player's script: made when the shot comes up while playing, at where the film is in the shot, and taken away when it stops", () => {
  const js = playerScript();
  assert.match(js, /if \(k !== last\) \{ show\(k, sh\); if \(playing\) \{ startAudio\(sh, lt\); startEmbed\(k, sh, lt\); \} else stopEmbed\(\); last = k; \}/);
  assert.match(js, /const stopAudio = \(\) => \{[^\n]*stopEmbed\(\); stopCarry\(\); \};/, "pausing, and the film ending, both stop the shot's sound, and the player goes with it");
  assert.match(js, /const from = Math\.max\(0, Math\.floor\(sh\.find\.atS \+ Math\.max\(0, lt\)\)\);/);
  assert.match(js, /f\.src = sh\.embed \+ "&start=" \+ from \+ "&end=" \+ Math\.ceil\(sh\.find\.atS \+ sh\.dur\);/);
  assert.match(js, /if \(!embedEl \|\| !sh\.embed \|\| !sh\.find\) return;/);
  assert.match(js, /embedEl\.innerHTML = ""; embedEl\.hidden = true; embedFor = -1;/);
  assert.match(js, /f\.allow = "autoplay; encrypted-media; picture-in-picture";/);
});
