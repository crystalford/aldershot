/**
 * THE TIMELINE FOR AN EDITOR (src/film-timeline.ts) — the canvas's edit.xml,
 * markers.edl and edit-list.edl.
 *
 * The three writers are a port, so they are held to the original: the
 * canvas's own `XP` (design/canvas/Studio.dc.html) is run on the same input
 * and every byte must match. What feeds them is this build's film, so that
 * is tested on its own terms: every shot a clip at the solver's time, the
 * recorded lines on the voice track, and a claim's marker saying what backs
 * it or that nothing does.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { edl, filmTimeline, markerEdl, spread, tc, xml, type XmlSpec } from "../src/film-timeline.ts";
import { filmFrom, sampleFilmPlan } from "../src/film-store.ts";
import { filmPackage, voiceInFilm } from "../src/film-export.ts";
import { WIDE_DEFAULT } from "../src/film-wide.ts";
import type { SectionRule } from "../src/film-plan.ts";

/** The canvas's XP, as the page runs it. */
const page = readFileSync(join(import.meta.dirname, "..", "design", "canvas", "Studio.dc.html"), "utf8");
const start = page.indexOf("\nconst XP = (() => {");
const end = page.indexOf("\n})();", start) + 6;
const XP = new Function(`${page.slice(start, end)}; return XP;`)() as {
  tc(s: number, fps?: number): string;
  edl(title: string, ev: unknown[]): string;
  xml(spec: unknown): string;
  markerEdl(title: string, m: unknown[], fps: number): string;
};

const SPEC: XmlSpec = {
  title: "NASA as a medium (rough cut)",
  fps: 25,
  root: "Aldershot/nasa-as-a-medium",
  video: [
    { name: "001 Mariner 4’s numbers <colouring>", file: "found/001-mariner-4s-numbers.mov", src: 0, dur: 20, markers: [{ at: 0, name: "Found · Mariner", comment: "Source: NASA & JPL. “Linked”" }] },
    { name: "002 Me, at the desk", file: "yours/002-me-at-the-desk.mov", src: 0, dur: 12.4, markers: [{ at: 0, name: "Yours · Me", comment: "" }] },
    { name: "003 Again", file: "found/001-mariner-4s-numbers.mov", src: 3, dur: 7 },
  ],
  audio: [{ name: "Your voice · Cold open", file: "voice/002-take-2.webm", at: 20, dur: 11.2 }],
  markers: [{ at: 0, name: "Act 1 · The line", comment: "", color: "blue" }, { at: 0, name: "Claim · nothing backs this", comment: "x — y", color: "red" }],
};

test("the three writers are the canvas's, byte for byte", () => {
  assert.ok(start > 0 && end > start, "the canvas still has its XP");
  for (const s of [0, 1.5, 59.96, 3600 + 61.2, 86399]) assert.equal(tc(s), XP.tc(s), String(s));
  assert.equal(tc(1.5, 30), XP.tc(1.5, 30));
  assert.equal(xml(SPEC), XP.xml(SPEC));
  const events = [{ reel: "found!", src: 0, dur: 20, name: "Cold open", notes: ["Mariner", "Sound: "] }, { reel: "", src: 2, dur: 7.5 }];
  assert.equal(edl("NASA as a medium", events), XP.edl("NASA as a medium", events));
  const marks = [{ at: 0, name: "Act 1 · The line", color: "blue" }, { at: 0, name: "Claim — “x”…", comment: "a|b\nc ¢", color: "red" }, { at: 12.4, name: "002 Yours", color: "cyan" }, { at: 12.4, name: "unknown colour", color: "amber" }];
  assert.equal(markerEdl("NASA as a medium", marks, 25), XP.markerEdl("NASA as a medium", marks, 25));
});

test("what an editor needs from them: escaped, ASCII where Resolve wants it, and no two markers on one frame", () => {
  const x = xml(SPEC);
  assert.ok(x.includes("&lt;colouring&gt;") && !x.includes("<colouring>"), "names are escaped");
  assert.equal((x.match(/<clipitem /g) ?? []).length, 4, "three shots and one take");
  assert.equal((x.match(/<file id="file-1">/g) ?? []).length, 1, "one file, said once, used twice");
  assert.ok(x.includes('<file id="file-1"/>'));
  const m = markerEdl("t", [{ at: 0, name: "“a” — b…" }], 25);
  assert.match(m, /\|M:"a" - b\.\.\. \|D:1/);
  assert.doesNotMatch(m, /[^\x00-\x7F]/, "Resolve's marker list is ASCII");
  assert.deepEqual(spread([{ at: 1, name: "a" }, { at: 1, name: "b" }, { at: 1.04, name: "c" }], 25).map((k) => Math.round(k.at * 25)), [25, 26, 27]);
});

test("this film as a timeline: every shot a clip at the solver's time, recorded lines on the voice track, claims said", () => {
  const plan = sampleFilmPlan();
  const film = filmFrom(plan, {});
  const all = film.sections.flatMap((s) => s.blocks.map((b, i) => ({ s, b, i })));
  const claims = [
    { ref: { section: "s3", i: 1 }, startS: film.sections[2].blocks[1].startS, line: "a claim", scene: "What he meant", receipt: null },
    { ref: { section: "s4", i: 0 }, startS: film.sections[3].blocks[0].startS, line: "a backed one", scene: "A probe about probes", receipt: { url: "https://archive.org/x", says: "the words", from: "Archive" } },
  ];
  const voice = new Map([["s2:2", { n: 2, secs: 9.5, ext: "webm" }]]);
  const tl = filmTimeline("NASA as a medium", film, { claims, credits: new Map([["s1:0", "NASA/JPL"]]), voice });
  assert.equal(tl.shots, all.length);
  assert.equal((tl.xml.match(/<clipitem id="clipitem-\d+"><name>\d{3} /g) ?? []).length, all.length);
  const recorded = all.filter((x) => x.b.sound.mode === "vo" && x.b.sound.status === "rec");
  assert.equal((tl.xml.match(/<name>Your voice · /g) ?? []).length, recorded.length, "every recorded line on A1");
  assert.ok(tl.xml.includes("voice/"), "named for its place and take");
  assert.match(tl.xml, /<name>[^<]*-take-2\.webm<\/name>/, "the take in the film, by its own number and file");
  /* The solver's times: the sequence is the film's length in frames. */
  assert.ok(tl.xml.includes(`<sequence id="sequence-1"><name>NASA as a medium (rough cut)</name><duration>${all.reduce((n, x) => n + Math.round(x.b.dur * 25), 0)}</duration>`));
  assert.ok(tl.xml.includes("Source: NASA/JPL. Linked, not downloaded."), "someone else's footage says where it is");
  assert.ok(tl.markers.includes("Claim - nothing backs this") && tl.markers.includes("ResolveColorRed"), "a claim with nothing behind it says so");
  assert.ok(tl.markers.includes("the words (https://archive.org/x)") && tl.markers.includes("ResolveColorYellow"), "and one backed says by what");
  assert.ok(tl.xml.includes("A claim. Nothing backs this."));
  assert.equal(tl.markerCount, film.sections.length + claims.length + all.length);
  /* CMX: one event a shot, laid end to end from 01:00:00:00. */
  assert.equal((tl.edl.match(/^\d{3} {2}/gm) ?? []).length, all.length);
  assert.match(tl.edl, /^001 {2}FOUND {4}V {5}C {8}00:00:00:00 00:00:20:00 01:00:00:00 01:00:20:00$/m);
  /* Finished, it isn't a rough cut. */
  const done = filmFrom(plan, { rules: all.flatMap((x, k) => [
    { id: `p${k}`, on: true, kind: "picture", section: x.s.id, block: x.i, status: "approved", at: 9 },
    ...(x.b.sound.mode === "vo" ? [{ id: `v${k}`, on: true, kind: "sound", section: x.s.id, block: x.i, sound: "rec", at: 9 }] : []),
  ]) as SectionRule[] });
  assert.ok(filmTimeline("NASA as a medium", done, { claims: [], credits: new Map(), voice: new Map() }).xml.includes("<name>NASA as a medium</name>"));
});

test("the take in the film for each line: the last as picked, numbered by when it was recorded", () => {
  const t = (id: string, at: number, key = "u/t/x.webm") => ({ id, ref: { section: "s2", i: 2 }, at, r2Key: key, durMs: 9000 + at });
  /* Recorded 1, 2, 3; take 1 picked, so it is last in the order picked leaves them. */
  const v = voiceInFilm([t("b", 2), t("c", 3), t("a", 1, "u/t/a.wav")]);
  assert.deepEqual(v.get("s2:2"), { n: 1, secs: 9.001, ext: "wav" });
  assert.deepEqual(voiceInFilm([t("a", 1), t("b", 2)]).get("s2:2"), { n: 2, secs: 9.002, ext: "webm" });
});

test("the package carries them, in the canvas's words, and says how to open them", () => {
  const plan = sampleFilmPlan();
  const film = filmFrom(plan, {});
  const files = filmPackage("NASA as a medium", plan.claim, film, { claims: [], wide: WIDE_DEFAULT, shots: [] }, new Date(0));
  const names = files.map((f) => f.name);
  assert.deepEqual(names.slice(0, 4), ["script.md", "edit.xml", "markers.edl", "edit-list.edl"]);
  assert.match(files[1].what, /^The edit for Premiere or Resolve: \d+ shots on the timeline, your voice under them, and \d+ markers carrying each shot’s source, label and line\.$/);
  assert.equal(files[2].what, "The same markers for Resolve, which reads them from here: Timeline › Import › Timeline Markers from EDL.");
  const readme = files.find((f) => f.name === "README.txt")!.data;
  assert.ok(readme.includes("Premiere Pro: File › Import, and choose edit.xml. The markers come with it."));
  assert.ok(readme.includes("DaVinci Resolve: File › Import › Timeline, and choose edit.xml. Then Timeline › Import › Timeline Markers from EDL, and choose markers.edl."));
  for (const s of ["The same markers for Resolve, which reads them from here: Timeline › Import › Timeline Markers from EDL.", "Every shot in order with its length and what it shows — opens in Resolve or Premiere.", "Premiere Pro: File › Import, and choose edit.xml. The markers come with it."]) assert.ok(page.includes(s), s);
});
