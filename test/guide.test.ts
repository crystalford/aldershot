/**
 * THE MANUAL'S OTHER HALF CAN'T FALL BEHIND (decision 115): everything a
 * script can ask for, and every way a clip can be shown, a shot told or a
 * still moved over has an entry; and every example works.
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import test from "node:test";
import { TOOLS } from "../src/connect-tools.ts";
import { BARE, cuesIn, KINDS, MUSIC_WORDS, OVER_CUES, QUIET } from "../src/film-cues.ts";
import { CAMERA_MOVES, DEVICES, LOOK_KEYS, lookOf } from "../src/film-plan.ts";
import { WIDE_RULES } from "../src/film-wide.ts";
import { scriptToFilm } from "../src/film-script.ts";
import { FINISH, FINISHES, finishStill } from "../src/film-finish.ts";
import { GUIDE, guideFor, guideText } from "../src/guide.ts";
import { renderGuide } from "../src/ui/pages/guide.ts";

const items = GUIDE.flatMap((g) => g.items), covered = new Set(items.flatMap((a) => a.covers ?? []));

test("everything a script or a page can ask for has an entry", () => {
  const all = [
    ...Object.keys(KINDS).map((k) => `cue:${k}`), "cue:then", ...OVER_CUES.map((k) => `cue:${k}`), ...[...QUIET].map((k) => `cue:${k}`), ...[...BARE].map((k) => `bare:${k}`),
    ...Object.keys(MUSIC_WORDS).map((k) => `music:${k}`), ...LOOK_KEYS.map((k) => `look:${k}`), ...DEVICES.map((k) => `device:${k}`), ...CAMERA_MOVES.map((k) => `camera:${k}`), ...WIDE_RULES.map((k) => `wide:${k}`),
  ];
  assert.deepEqual(all.filter((k) => !covered.has(k)), [], "in the app and not in the manual: give it an entry in src/guide.ts");
  assert.deepEqual([...covered].filter((k) => !all.includes(k)), [], "in the manual and not in the app");
  /* The list the test goes by is the one a stored look is read by. */
  assert.ok(LOOK_KEYS.includes("face") && lookOf({ face: true }) && lookOf({ nothing: true }) === null);
});

test("every example is read with nothing wrong in it, and asks for what it is the example of", () => {
  /* [kept: …] is read as what was kept before anything reads the cues (src/shelf.ts), so there is nothing in it to go wrong here. */
  for (const a of items.filter((x) => x.write && x.id !== "shelf")) {
    const got = a.write!.replace(/^# .*$/gm, "").split(/\n\n+/).filter((p) => p.trim()).map((p) => cuesIn(p));
    /* And laid out as a film, which is where a word that isn't in its line, or nobody to run back, is found. */
    if (a.id !== "sections") assert.doesNotThrow(() => scriptToFilm({ title: "T", script: `# T\n\n${a.write!.replace(/^# .*$/gm, "")}` }), a.name);
    /* A cold open is written out before the cues are read (src/film-cold-open.ts), and what is asked of the whole film taken out (src/film-finish.ts): laying it out above is what tries it. */
    if (a.id === "cold-open" || a.id === "finish" || a.id === "room" || a.id === "rule-match" || a.id === "running-count") continue;
    assert.deepEqual(got.flatMap((g) => g.problems), [], a.name);
    const looks = got.flatMap((g) => g.parts.flatMap((p) => [...p.cues, ...p.quiet])).flatMap((c) => [c.link?.look, ...(c.link?.then ?? []).map((n) => n.look)]).flatMap((l) => Object.keys(l ?? {}));
    for (const k of (a.covers ?? []).filter((x) => x.startsWith("look:") && x !== "look:stop")) assert.ok(looks.includes(k.slice(5)), `${a.name}'s example should ask for ${k}`);
  }
});

test("a chat can ask for one thing, a group, or all of it, and is told when there is no such thing", () => {
  assert.match(guideFor(""), /Editing moves: Face Lock, Best face, Side by side, Freeze/);
  assert.match(guideFor("lines"), /^## Lines to cut in, by what they answer[\s\S]*### Please, no/);
  assert.match(guideFor("face lock"), /^### Face Lock[\s\S]*\[face lock\]/);
  assert.match(guideFor("How do I freeze somebody"), /### Freeze/);
  assert.match(guideFor("Editing moves"), /### Freeze[\s\S]*### Montage/);
  assert.match(guideFor("hologram"), /can't do it yet/);
  const all = guideText(TOOLS);
  for (const a of items) assert.ok(all.includes(`### ${a.name}`), a.name);
  for (const t of TOOLS) assert.ok(all.includes(`**${t.name}**`), t.name);
});

test("the page has every entry once, by an address of its own, and nothing typed in it runs", () => {
  const html = renderGuide({ groups: GUIDE, tools: TOOLS, signedIn: false }), ids = [...html.matchAll(/class="gd-item" id="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(ids.length, items.length + TOOLS.length);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(!html.includes("undefined"));
});

test("every clip the manual shows is there with its still, and every clip there is shown", () => {
  const shown = GUIDE.flatMap((g) => g.items).flatMap((a) => (a.see ? [a.see] : [])), there = readdirSync("public/assets/moves");
  assert.ok(shown.length >= 9);
  assert.deepEqual(shown.flatMap((n) => [`${n}.jpg`, `${n}.mp4`]).sort(), [...there].sort());
  /* Small enough that opening the manual on a phone isn't a download. */
  for (const f of there) assert.ok(statSync(`public/assets/moves/${f}`).size < (f.endsWith(".mp4") ? 500_000 : 40_000), f);
});

test("each finish is shown on a real shot as it is now: changed, its still has to be made again", () => {
  const made = JSON.parse(readFileSync("public/assets/finishes/made-from.json", "utf8")), looks = Object.fromEntries(FINISHES.map((k) => { const { name: _n, says: _s, ...look } = FINISH[k]; return [k, look]; }));
  assert.deepEqual(made, JSON.parse(JSON.stringify(looks)), "render the shot in the finish that changed, keep its still, and copy the numbers here");
  for (const k of FINISHES) assert.ok(statSync(`public${finishStill(k)}`).size > 4_000, k);
});
