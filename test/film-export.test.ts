/**
 * THE FILM, TAKEN AWAY.
 *
 * Acceptance in the person's terms: Export says what stands between the film
 * and going out, each as a sentence with the fix that matters first, and
 * hands over the script, the captions, the credits, what each claim stands
 * on and the record of every shot — one by one, or as one .zip. Underneath:
 * every file is computed from the film the room shows; caption times come
 * from the film and never run past it; a claim with nothing behind it stops,
 * and the files say so rather than leave it out (invariant 4); and nothing
 * claims a video that wasn't rendered.
 */
import { shotCues } from "../src/film-captions.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { crc32, cues, filmChecks, filmCues, filmPackage, slug, srt, srtTime, zip, type ExportParts } from "../src/film-export.ts";
import { filmFrom, sampleFilmPlan } from "../src/film-store.ts";
import { claimsOf } from "../src/film-claims.ts";
import { playerShots } from "../src/film-player.ts";
import { scriptToPlan } from "../src/film-script.ts";
import { WIDE_DEFAULT } from "../src/film-wide.ts";
import type { SectionRule } from "../src/film-plan.ts";
import type { FilmTake } from "../src/film-takes.ts";
import type { Find } from "../src/film-crew.ts";
import { renderFilmExport } from "../src/ui/pages/film-export.ts";
import { renderFilm } from "../src/ui/pages/film.ts";

const studio = readFileSync(join(import.meta.dirname, "..", "design", "canvas", "Studio.dc.html"), "utf8");
const plan = sampleFilmPlan();
const FIND: Find = { ref: { section: "s6", i: 0 }, ledgerId: "l1", at: 5, url: "https://www.youtube.com/watch?v=xyz", title: "Man in Space", channel: "Disney", quote: "q", startS: 12 };
const KEEP: SectionRule = { id: "k", on: true, kind: "picture", section: "s6", block: 0, status: "approved", at: 50 };
const R = { url: "https://example.org/letter", says: "purely rear-view mirror", from: "McLuhan, a letter, 1977" };
const CLAIMS: SectionRule[] = [{ id: "c1", on: true, kind: "claim", section: "s3", block: 1, receipt: R, at: 60 }, { id: "c2", on: true, kind: "claim", section: "s4", block: 0, at: 61 }];
const rules = [KEEP, ...CLAIMS];
const film = filmFrom(plan, { rules, finds: [FIND] });
const parts = (wide = { ...WIDE_DEFAULT, facts: true }): ExportParts => ({ claims: wide.facts ? claimsOf(film, rules) : [], wide, shots: playerShots(film, { finds: [FIND] }, wide) });
const MADE = new Date("2026-12-01T05:00:00Z");
const file = (name: string, p = parts()) => filmPackage("NASA as a medium", plan.claim, film, p, MADE).find((f) => f.name === name)!;

test("captions: split at sentence ends, then at 42 characters, each timed by its share of the characters", () => {
  const got = cues("Short one. This sentence is a good deal longer than forty-two characters, so it is split.", 10, 20);
  assert.deepEqual(got.map((c) => c.text), ["Short one.", "This sentence is a good deal longer than", "forty-two characters, so it is split."]);
  for (const c of got) assert.ok(c.text.length <= 42, c.text);
  assert.equal(got[0].a, 10);
  assert.ok(Math.abs(got.at(-1)!.b - 20) < 1e-9, "the last caption ends where the line ends");
  for (let i = 1; i < got.length; i++) assert.equal(got[i].a, got[i - 1].b, "no gap and no overlap");
  const chars = got.reduce((n, c) => n + c.text.length, 0);
  assert.ok(Math.abs(got[0].b - got[0].a - (10 * got[0].text.length) / chars) < 1e-9);
  /* A word longer than a caption is a caption of its own, not lost. */
  assert.deepEqual(cues("Pneumonoultramicroscopicsilicovolcanoconiosis-and-then-some is long.", 0, 4).map((c) => c.text), ["Pneumonoultramicroscopicsilicovolcanoconiosis-and-then-some", "is long."]);
  /* No word is left by itself: a sentence too long for one is shared out evenly, and turns where it pauses. */
  const lines = (t: string) => cues(t, 0, 4).map((c) => c.text);
  assert.deepEqual(lines("They were too sad, or too late, or too angry."), ["They were too sad,", "or too late, or too angry."]);
  assert.deepEqual(lines("Does she have to do this every morning, Barbara?"), ["Does she have to do this", "every morning, Barbara?"]);
  assert.deepEqual(lines("Not one of these films ever asks her what is wrong."), ["Not one of these films ever", "asks her what is wrong."]);
  const long = "It went on like that for years, and nobody who worked there could say when it had started or who had been the first one to notice.";
  assert.ok(lines(long).every((l) => l.length <= 42 && l.split(" ").length > 2) && lines(long).join(" ") === long, lines(long).join(" / "));
  assert.deepEqual([lines(""), lines("   ")], [[], []]);
  /* Never on into the next shot, which a line cut into can leave a breath of less than nothing for. */
  assert.deepEqual([shotCues({ captions: true, dur: 4, breath: -1, sound: { text: "Barbara?" } }), shotCues({ captions: true, dur: 4, breath: 1, sound: { text: "Barbara?" } }), shotCues({ captions: false, dur: 4, sound: { text: "Barbara?" } })], [[{ a: 0, b: 4, text: "Barbara?" }], [{ a: 0, b: 3, text: "Barbara?" }], []]);
  assert.deepEqual([srtTime(0), srtTime(3723.5), srtTime(59.9996)], ["00:00:00,000", "01:02:03,500", "00:01:00,000"]);
  assert.equal(srt([{ a: 0, b: 1.5, text: "One" }, { a: 1.5, b: 3, text: "Two" }]), "1\n00:00:00,000 --> 00:00:01,500\nOne\n\n2\n00:00:01,500 --> 00:00:03,000\nTwo\n");
  /* The film's: every line of yours, in order, never past the film — and not a description of what someone else says. */
  const all = filmCues(film);
  const spoken = film.sections.flatMap((s) => s.blocks).filter((b) => b.sound.mode === "vo");
  assert.ok(film.sections.flatMap((s) => s.blocks).some((b) => b.sound.mode === "sync"), "the sample has someone else speaking");
  assert.equal(all.map((c) => c.text).join(" "), spoken.map((b) => b.sound.text.replace(/\s+/g, " ").trim()).join(" "), "every word said, once, in order");
  for (let i = 1; i < all.length; i++) assert.ok(all[i].a >= all[i - 1].b - 1e-9);
  assert.ok(all.at(-1)!.b <= film.totalS + 1e-9);
});

test("before it goes out: each line a sentence, with the fix that matters first; a claim with nothing behind it stops", () => {
  const checks = filmChecks(film, parts());
  assert.deepEqual(checks.map((c) => [c.name, c.state]), [["Pictures", "look"], ["Your voice", "look"], ["Claims", "stop"], ["Other people’s footage", "ok"], ["Generated pictures", "ok"], ["Captions", "ok"], ["Sound", "ok"], ["Receipts", "ok"]]);
  assert.equal(checks.find((c) => c.name === "Generated pictures")!.line, "Nothing generated, so nothing to label.");
  const by = Object.fromEntries(checks.map((c) => [c.name, c]));
  assert.match(by.Pictures.line, /^\d+ of \d+ shots have no picture yet\. Until they do, the words you say there fill the screen\.$/);
  assert.equal(by.Pictures.fix!.label, "Show me the first");
  assert.match(by["Your voice"].line, /^\d+ of \d+ lines aren’t in your voice yet\. They’d play as words on screen, without a voice\.$/);
  assert.deepEqual([by["Your voice"].fix!.label, by["Your voice"].fix!.to], ["Record the next one", "booth"]);
  assert.equal(by.Claims.line, `1 claim has nothing behind it — “${film.sections[3].blocks[0].sound.text.slice(0, 70)}…”. The receipts file says so.`);
  assert.deepEqual(by.Claims.fix, { label: "Back it", to: "claim", ref: { section: "s4", i: 0 } });
  assert.equal(by["Other people’s footage"].line, "1 shot is someone else’s — each credited on screen. They’re linked, never downloaded.");
  assert.equal(by.Captions.line, "A subtitle file goes with it, timed to your lines.");
  /* Sound, from the render itself: said once there is one, and what is off said first. */
  assert.equal(by.Sound.line, "Brought to −14 LUFS with peaks under −1 dB, and measured on the render itself once the film is rendered.");
  const heard = (sound: { lufs: number | null; truePeak: number | null }) => filmChecks(film, { ...parts(), sound }).find((c) => c.name === "Sound")!;
  assert.equal(heard({ lufs: -14.1, truePeak: -1.6 }).state, "ok");
  assert.match(heard({ lufs: -14.1, truePeak: -1.6 }).line, /^-14\.1 LUFS, peaks -1\.6 dBTP\. Measured on the render itself\.$/);
  assert.equal(heard({ lufs: -23, truePeak: -5 }).state, "look");
  assert.match(heard({ lufs: -23, truePeak: -5 }).line, /^It is 9\.0 LU quieter than -14 LUFS\..* Measured on the render itself\.$/);
  assert.equal(heard({ lufs: null, truePeak: null }).state, "look", "not measured isn't fine");
  /* The canvas's last line, word for word with its count, and the page it promises one press away. */
  const n = parts().claims.length;
  assert.ok(n > 1);
  assert.equal(by.Receipts.line, `Every source, and what backs each of the ${n} claims, goes in the manifest and on a receipts page viewers can open.`);
  assert.deepEqual(by.Receipts.fix, { label: "Receipts for viewers", to: "receipts" });
  assert.ok(studio.includes("Every source, and what backs each of the ") && studio.includes(" claims, goes in the manifest and on a receipts page viewers can open."));
  for (const s of ["Every shot has its picture.", "Every line is in your voice.", " shots are still placeholders. They go out labelled, so nobody mistakes them for the finished film.", " lines aren’t in your voice yet. They’d play as words on screen, without a voice.", "Show me the first", "Record the next one", "A subtitle file goes with it, timed to your lines.", "Credit them at the end instead", "Credit each on screen"]) assert.ok(studio.includes(s), s);
  for (const c of checks) assert.doesNotMatch(c.line, /%/);

  /* The film doesn't check its facts: nothing asks about sources. Credits at the end: said. */
  const plain = filmChecks(film, parts({ ...WIDE_DEFAULT, credits: false }));
  assert.ok(!plain.some((c) => c.name === "Claims"));
  assert.equal(plain.find((c) => c.name === "Receipts")!.line, "Every source goes in the manifest and on a receipts page viewers can open.", "no claims counted when the film doesn't check them");
  assert.match(plain.find((c) => c.name === "Other people’s footage")!.line, /credited together at the end/);
  /* Everything in: every line says so, and nothing has a fix but the choice about credits. */
  const one = scriptToPlan({ title: "t", script: "A line." });
  const take: FilmTake = { id: "t", ref: { section: "s1", i: 0 }, r2Key: "k", durMs: 1, at: 20, verdict: null, reason: null, measuredMs: null };
  const done = filmFrom(one, { rules: [{ id: "k", on: true, kind: "picture", section: "s1", block: 0, status: "approved", at: 9 }], takes: [take] });
  const ok = filmChecks(done, { claims: [], wide: { ...WIDE_DEFAULT, facts: true }, shots: playerShots(done, {}) });
  assert.deepEqual(ok.map((c) => [c.state, c.line, c.fix]), [
    ["ok", "Every shot has its picture.", null],
    ["ok", "Every line is in your voice.", null],
    ["ok", "No line is marked as a claim.", null],
    ["ok", "Nothing in it is someone else’s.", null],
    ["ok", "Nothing generated, so nothing to label.", null],
    ["ok", "A subtitle file goes with it, timed to your lines.", null],
    ["ok", "Brought to −14 LUFS with peaks under −1 dB, and measured on the render itself once the film is rendered.", null],
    ["ok", "Every source goes in the manifest and on a receipts page viewers can open.", { label: "Receipts for viewers", to: "receipts" }],
  ]);
});

test("the package: the script, the captions, the credits, the receipts and the record — each from the film as it stands", () => {
  const files = filmPackage("NASA as a medium", plan.claim, film, parts(), MADE);
  assert.deepEqual(files.map((f) => f.name), ["script.md", "edit.xml", "markers.edl", "edit-list.edl", "captions.srt", "credits.md", "cue-sheet.csv", "receipts.md", "manifest.json", "README.txt"]);
  /* The script: every line of the film, in order, with its time, by act and scene. */
  const script = file("script.md").data;
  assert.ok(script.startsWith("# NASA as a medium\n\n"));
  for (const s of film.sections) assert.ok(script.includes(`### ${s.n}. ${s.title}`));
  for (const b of film.sections.flatMap((s) => s.blocks).filter((b) => b.sound.mode === "vo")) assert.ok(script.includes(b.sound.text));
  assert.ok(script.includes("In their words: ") && script.includes("## Act 1: "));
  /* Captions. */
  assert.equal(file("captions.srt").data, srt(filmCues(film)));
  assert.equal(file("captions.srt").what, `${filmCues(film).length} captions, timed to the lines.`);
  /* Credits: the found shot that is in the film, to who it's credited, with where it is. */
  const cr = file("credits.md");
  assert.equal(cr.what, "1 credit for other people’s footage, in order.");
  assert.match(cr.data, /^# Credits — NASA as a medium\n\n- \d+:\d\d — Disney  \n  .+  \n  https:\/\/www\.youtube\.com\/watch\?v=xyz\n$/);
  /* Receipts: every claim, with what backs it and who checked — or that nothing does. */
  const rc = file("receipts.md").data;
  assert.ok(rc.includes("2 claims · 1 sourced · 1 unsourced"));
  assert.ok(rc.includes("“purely rear-view mirror”") && rc.includes("https://example.org/letter") && rc.includes("Your source, not checked by Aldershot."));
  assert.equal(rc.split("Nothing backs this.").length - 1, 1, "said, not left out");
  /* The record: every shot, and the truth about each. */
  const m = JSON.parse(file("manifest.json").data);
  assert.deepEqual([m.title, m.made, m.rendered, m.shots.length], ["NASA as a medium", "2026-12-01T05:00:00.000Z", false, film.sections.flatMap((s) => s.blocks).length]);
  const shot = (section: number, i: number) => m.shots[film.sections.slice(0, section).reduce((n, s) => n + s.blocks.length, 0) + i];
  assert.deepEqual(shot(2, 1).claim, { backed: true, says: R.says, from: R.from, url: R.url, standing: null, checkedBy: "nobody here" });
  assert.deepEqual(shot(3, 0).claim, { backed: false });
  assert.equal(shot(5, 0).credit, "Disney");
  assert.equal(shot(0, 0).claim, null);
  assert.ok(m.shots.every((s: { voice: string | null; sound: string }) => (s.sound === "vo") === (s.voice !== null)));
  /* The README lists every file before it, and says what isn't there. */
  const readme = file("README.txt").data;
  for (const f of files.slice(0, -1)) assert.ok(readme.includes(`${f.name}  —  ${f.what}`));
  assert.ok(readme.includes("The film itself is not in here: it renders on its own, from the export page, and downloads from there."));

  /* A film that doesn't check its facts takes no receipts file and no claims in its record. */
  const plain = filmPackage("t", "t", film, parts({ ...WIDE_DEFAULT }), MADE);
  assert.ok(!plain.some((f) => f.name === "receipts.md"));
  assert.ok(JSON.parse(plain.find((f) => f.name === "manifest.json")!.data).shots.every((s: { claim: unknown }) => s.claim === null));
  /* Nothing found: the credits file says so. */
  const own = filmFrom(scriptToPlan({ title: "t", script: "A line." }), {});
  const none = filmPackage("t", "t", own, { claims: [], wide: WIDE_DEFAULT, shots: playerShots(own, {}) }, MADE).find((f) => f.name === "credits.md")!;
  assert.deepEqual([none.what, none.data], ["Nothing from outside to credit.", "# Credits — t\n\nNothing in this film is someone else’s.\n"]);
});

test("one .zip of all of it, that an unzipper opens", () => {
  assert.equal(crc32(new TextEncoder().encode("123456789")), 0xcbf43926, "the standard check value");
  const files = [{ name: "a.txt", data: "hello" }, { name: "dé.md", data: "“quoted” — and more\n" }, { name: "empty.txt", data: "" }];
  const z = zip(files);
  assert.deepEqual([...z.slice(0, 4)], [0x50, 0x4b, 3, 4]);
  const head = new DataView(z.buffer);
  assert.deepEqual([head.getUint32(18, true), head.getUint32(22, true)], [5, 5], "the first file's own header says its size, stored and as it is");
  const dir = mkdtempSync(join(tmpdir(), "film-zip-"));
  writeFileSync(join(dir, "f.zip"), z);
  const read = execFileSync("python3", ["-c", "import zipfile,sys,json; z=zipfile.ZipFile(sys.argv[1]); assert z.testzip() is None; print(json.dumps({n: z.read(n).decode('utf-8') for n in z.namelist()}))", join(dir, "f.zip")], { encoding: "utf8" });
  assert.deepEqual(JSON.parse(read), Object.fromEntries(files.map((f) => [f.name, f.data])));
  assert.deepEqual([slug("NASA as a medium"), slug("  “Why?” — a film!  "), slug("…")], ["nasa-as-a-medium", "why-a-film", "film"]);
});

test("the page: the film to render, the check with its fixes going to the right place, and every file with a way to take it", () => {
  const checks = filmChecks(film, parts());
  const files = filmPackage("NASA as a medium", plan.claim, film, parts(), MADE);
  const html = renderFilmExport({ projectId: "p1", title: "NASA as a medium", length: "20:00", checks, files, zipName: "nasa-as-a-medium.zip" });
  assert.ok(html.includes('id="film"') && html.includes('action="/p/p1/film/render"'), "the film itself, to render (test/film-render.test.ts holds its states)");
  assert.match(html, /href="\/p\/p1\/receipts"[^>]*>Receipts for viewers<\/a>/);
  assert.ok(html.includes("One thing to fix before this goes out."), "a claim with nothing behind it");
  assert.match(html, /href="\/p\/p1\/film\/shot\?at=s4%3A0#claim"[^>]*>Back it<\/a>/);
  assert.match(html, /href="\/p\/p1\/film\/booth\?line=[^"]+"[^>]*>Record the next one<\/a>/);
  assert.match(html, /href="\/p\/p1\/film\/shot\?at=[^"#]+"[^>]*>Show me the first<\/a>/);
  assert.match(html, /href="\/p\/p1\/film\?lens=rules"[^>]*>Credit them at the end instead<\/a>/);
  for (const f of files) assert.ok(html.includes(`href="/p/p1/film/export/${f.name}" download`), f.name);
  assert.ok(html.includes('href="/p/p1/film/export/nasa-as-a-medium.zip" download'));
  /* Nothing stopping it, and things to look at: said as that. */
  const noStop = renderFilmExport({ projectId: "p1", title: "t", length: "1:00", checks: checks.filter((c) => c.state !== "stop"), files, zipName: "t.zip" });
  assert.ok(noStop.includes("Nothing stops it. 2 things are worth a look first."));
  assert.ok(renderFilmExport({ projectId: "p1", title: "t", length: "1:00", checks: checks.filter((c) => c.state === "ok"), files, zipName: "t.zip" }).includes(">Nothing stops it.<"));
  /* The film page has the way in. */
  assert.match(renderFilm({ projectId: "p1", title: "t", plan, rules: [] }), /<a href="\/p\/p1\/film\/export"[^>]*>Export<\/a>/);
});
