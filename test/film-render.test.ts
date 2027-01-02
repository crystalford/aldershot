/**
 * THE FILM, RENDERED (src/film-render.ts) — what the encoder is sent.
 *
 * The file itself is watched by scripts/check-film-render.cjs, through the
 * real form, queue and encoder (CI runs it). These hold what goes in: the
 * player's film, shot for shot, each as a frame that is well-formed SVG and
 * says what it must — a ghost that it's a ghost, someone else's footage whose
 * it is and that it's linked, not downloaded — the take under its line, and
 * the captions where the captions rule puts them.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { filmRenderPlan, latestFilmRender, MOTION_FPS, shotFrame } from "../src/film-render.ts";
import { drawingMarks, stillAt } from "../src/sketch.ts";
import { filmFrom, sampleFilmPlan } from "../src/film-store.ts";
import { DISSOLVE_DEPTH, DISSOLVE_S, playerShots, playTotal, type PlayShot } from "../src/film-player.ts";
import { WIDE_DEFAULT } from "../src/film-wide.ts";
import { filmStamp, filmWaiting, RENDER_WAIT_MS, type LiveParts } from "../src/film-live.ts";
import { EXPORT, renderFilmExport } from "../src/ui/pages/film-export.ts";
import { applyShotRules, type SectionRule } from "../src/film-plan.ts";
import type { Find } from "../src/film-crew.ts";
import type { FilmTake } from "../src/film-takes.ts";
import type { FilmDrawing } from "../src/film-drawings.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

/**
 * Well-formed XML, which is what rsvg-convert reads: every tag closed in
 * order, every attribute with a quoted value. A browser forgives a bare
 * attribute; the encoder doesn't, and a frame it can't read is a blank shot.
 */
function wellFormed(svg: string): string | null {
  const stack: string[] = [];
  for (const m of svg.matchAll(/<(\/?)([a-zA-Z][\w:-]*)((?:\s+[^\s=>\/]+="[^"]*")*)\s*(\/?)>|<[^>]*>/g)) {
    if (!m[2]) return `not a tag: ${m[0].slice(0, 60)}`;
    if (m[1]) {
      if (stack.pop() !== m[2]) return `</${m[2]}> closes the wrong tag`;
    } else if (!m[4]) stack.push(m[2]);
  }
  if (stack.length) return `<${stack.at(-1)}> never closed`;
  if (/&(?!amp;|lt;|gt;|quot;|#\d+;|#x[\da-f]+;)/i.test(svg)) return "a bare &";
  return null;
}

const FIND: Find = { ref: { section: "s6", i: 0 }, ledgerId: "l1", at: 5, url: "https://www.youtube.com/watch?v=xyz", title: "Man in Space", channel: "Disney & Co", quote: "q", startS: 72 };
const KEEP: SectionRule = { id: "k", on: true, kind: "picture", section: "s6", block: 0, status: "approved", at: 50 };
const TAKE: FilmTake = { id: "t1", ref: { section: "s2", i: 2 }, r2Key: "u/u1/film-takes/t1.webm", durMs: 9000, at: 20, verdict: null, reason: null, measuredMs: null };
const KINETIC: SectionRule = { id: "kin", on: true, kind: "shot", section: "s3", block: 1, device: "kinetic", at: 60 } as SectionRule;
/* A sketch Sketch has drawn: the finished picture. */
const DRAWN: FilmDrawing = { id: "d1", ref: { section: "s4", i: 1 }, state: "done", drawing: { design: "quote", words: { text: "haunted by this obsolete image", who: "McLuhan, 1970" } } as never, why: null, at: 30 };
/* And one under the words that move. */
const UNDER: FilmDrawing = { ...DRAWN, id: "d2", ref: { section: "s3", i: 1 } };
const shots = (wide = WIDE_DEFAULT) => playerShots(filmFrom(applyShotRules(sampleFilmPlan(), [KINETIC]), { rules: [KEEP, KINETIC], finds: [FIND], takes: [TAKE], drawings: [DRAWN, UNDER] }), { finds: [FIND], takes: [TAKE], drawings: [DRAWN, UNDER] }, wide);
const at = (list: PlayShot[], section: string, shot: number) => list.find((s) => s.section === section && s.shot === shot)!;

test("every shot of the film is a frame the encoder can read, at the drawing's own size", () => {
  const list = [...shots(), ...shots({ ...WIDE_DEFAULT, credits: false })];
  assert.ok(list.some((s) => s.look === "credits"), "the credits roll is in it");
  for (const look of ["drawing", "credits"] as const) assert.ok(list.some((s) => s.look === look), look);
  for (const s of list) {
    const svg = shotFrame(s);
    assert.equal(wellFormed(svg), null, `${s.section}:${s.shot} (${s.look})`);
    assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 960 540" width="960" height="540"/);
  }
  /* The same shot, the same frame. */
  assert.equal(shotFrame(list[3]), shotFrame(list[3]));
});

test("what each frame says: a ghost that it's a ghost, someone else's shot whose it is and that it's linked, a drawing nothing over it", () => {
  const list = shots();
  /* THE LINE IS THE PICTURE (decision 93): every word of it is on the frame, lit, and the file carries no note that something is missing. */
  const bare = list.filter((s) => s.bare && s.sound.text && s.sound.mode === "vo");
  assert.ok(bare.length > 5);
  for (const s of bare) {
    const said = [...shotFrame(s).matchAll(/<text[^>]*>(.*?)<\/text>/g)].map((m) => m[1]).join(" ");
    const last = s.sound.text.trim().split(/\s+/).at(-1)!.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
    assert.ok(said.includes(last), `${s.section}:${s.shot} ends on its last word: ${said}`);
    assert.doesNotMatch(shotFrame(s), /No picture yet|Not filmed yet|opacity="0\.45"/);
  }
  /* Someone else's shot Scout found is drawn as what it says: his checked words, and whose they are. */
  const found = at(list, "s6", 1);
  assert.deepEqual([found.look, found.cited], ["drawing", true]);
  const f = shotFrame(found);
  assert.ok(f.includes(">Disney &amp; Co</text>"), "whose words, escaped");
  assert.ok(f.includes(">Credit: Disney &amp; Co</text>"), "credited, escaped");
  assert.ok(!f.includes(">Checked</text>"), "a kept shot carries its credit, not the reviewer's label");
  const sync = { ...at(list, "s3", 2), kinetic: false, sound: { ...at(list, "s3", 2).sound, mode: "sync" as const, text: "Somebody said this." } };
  assert.ok(shotFrame(sync).includes('font-style="italic"'), "someone else's words are on the picture");
  const kinetic = at(list, "s3", 2);
  assert.equal(kinetic.kinetic, true);
  assert.ok(shotFrame(kinetic).includes('font-weight="600"'), "words that move, held big");
  /* Every word of it, however long the line: it was cut at four rows, and said nothing about it. */
  const long = Array.from({ length: 70 }, (_, n) => `word${n}`).join(" ");
  const frame = shotFrame({ ...kinetic, sound: { ...kinetic.sound, text: long } });
  assert.deepEqual([...frame.matchAll(/word(\d+)\b/g)].map((m) => Number(m[1])).filter((n, i, a) => a.indexOf(n) === i), Array.from({ length: 70 }, (_, n) => n));
  /* A finished drawing is the picture, with nothing written on it. */
  const drawn = at(list, "s4", 2);
  assert.deepEqual([drawn.look, drawn.faint], ["drawing", false]);
  assert.doesNotMatch(shotFrame(drawn), /<text x="36" y="44"/);
  const roll = shots({ ...WIDE_DEFAULT, credits: false }).find((s) => s.look === "credits")!;
  assert.ok(shotFrame(roll).includes(">Disney &amp; Co</text>"), "the roll says whose");
});

test("the plan: every shot in order at its length, the take under its own line as a key, captions only where the rule puts them", () => {
  const list = shots();
  const p = filmRenderPlan(list);
  assert.equal(p.cuts.length, list.length);
  assert.deepEqual(p.cuts.map((c) => c.end_s - c.start_s), list.map((s) => s.dur));
  assert.equal(p.durationS, playTotal(list));
  assert.deepEqual([p.format, p.aspect], ["mp4_1080", "16:9"]);
  const voiced = p.cuts.map((c, i) => [i, c.voiceKey]).filter(([, k]) => k);
  assert.deepEqual(voiced, [[list.indexOf(at(list, "s2", 3)), "u/u1/film-takes/t1.webm"]], "a key, never a url — the job signs it");
  assert.equal("captions" in p, false, "captions are off by default");
  const on = shots({ ...WIDE_DEFAULT, captions: true });
  const withCaps = filmRenderPlan(on);
  assert.equal(withCaps.captionStyle, "Film");
  /* Over a section's title for as long as that is up, and in their place otherwise; with no house look there is no title to be over. */
  assert.ok(withCaps.captions!.every((c) => !c.up));
  const titled = filmRenderPlan(on, {}, { music: false }), tops = titled.house!.chapters.map((c) => c.start * 1000), under = (c: { start_ms: number; end_ms: number }) => tops.some((t) => c.start_ms < t + 3200 && c.end_ms > t);
  assert.ok(titled.captions!.some((c) => c.up) && titled.captions!.some((c) => !c.up) && titled.captions!.every((c) => Boolean(c.up) === under(c)));
  const mjs = readFileSync("container/render.mjs", "utf8"), page = readFileSync("src/ui/pages/film-player.ts", "utf8");
  assert.match(mjs, /film && c\.up \? Math\.round\(h \* 0\.26\) : 0/);
  assert.match(page, /"26%" : el\.caps\.getAttribute\("data-up"\)/);
  /* And what a finished film may weigh: every place that writes one holds it. */
  assert.equal(mjs.match(/"-crf", "20", \.\.\.held\(w, h\),/g)?.length, 3);
  const spans = on.filter((s) => s.captions && s.sound.text.trim()).map((s) => [s.startS * 1000, (s.startS + s.dur) * 1000]);
  for (const c of withCaps.captions!) assert.ok(spans.some(([a, b]) => c.start_ms >= a - 1 && c.end_ms <= b + 1), `${c.text} sits inside a captioned shot`);
  const k = at(on, "s3", 2);
  assert.ok(k.kinetic && k.sound.text.trim());
  assert.ok(!withCaps.captions!.some((c) => c.start_ms < (k.startS + k.dur) * 1000 && c.end_ms > k.startS * 1000), "a line whose words are already on screen isn't captioned too");
});

test("the newest render of a film, and where it is up to; the page follows it while it runs and stops when it's done", async () => {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  const db = fakeD1(raw) as unknown as D1Database;
  assert.equal(await latestFilmRender(db, "p1"), null);
  const ins = raw.prepare("INSERT INTO renders (id, project_id, user_id, kind, format, aspect, state, r2_key, created_at) VALUES (?,?,?,?,?,?,?,?,?)");
  ins.run("r1", "p1", "u1", "film", "mp4_1080", "16:9", "ready", "u/u1/renders/r1.mp4", 1000);
  ins.run("rc", "p1", "u1", "cut", "mp4_1080", "16:9", "running", null, 3000);
  ins.run("r2", "p1", "u1", "film", "mp4_1080", "16:9", "running", null, 2000);
  raw.prepare("INSERT INTO jobs (id, user_id, type, ref_id, state, pct, stage_label, created_at) VALUES ('j2','u1','render','r2','running',40,'cutting — 3 of 9',2000)").run();
  const r = (await latestFilmRender(db, "p1"))!;
  assert.deepEqual([r.id, r.state, r.stage, r.pct], ["r2", "running", "cutting — 3 of 9", 40], "the video's, not the cut's");

  const base = (): LiveParts => ({ now: { busy: new Set(), finds: [], takes: [], drawings: [], rules: [], wide: WIDE_DEFAULT, failed: false, missed: [], drawFailed: [] } as never, talk: [], directions: [] });
  const running = { ...base(), render: { id: "r2", state: "running", pct: 40, createdAt: 2000 } };
  assert.equal(filmWaiting(running, 2000 + 60_000), true);
  assert.equal(filmWaiting(running, 2000 + RENDER_WAIT_MS + 1), false, "a render that never finishes stops being waited for");
  assert.equal(filmWaiting({ ...running, render: { ...running.render, state: "ready" } }, 3000), false);
  assert.notEqual(filmStamp(running), filmStamp({ ...running, render: { ...running.render, pct: 41 } }), "the bar moving is news to the page");
  assert.notEqual(filmStamp(base()), filmStamp(running));
});

test("the export page has one thing to press: make it, how far along it is, or take it (decision 280)", () => {
  const d = { projectId: "p1", title: "T", length: "20:00", checks: [], files: [], zipName: "t.zip", renderLength: "20:00", exp: { takes: "about 9 minutes", canTell: true } };
  const top = (html: string) => html.split('id="more"')[0], go = (label: string) => new RegExp(`<form method="post" action="/p/p1/film/render"[^>]*><button type="submit"[^>]*>${label}</button></form>`);
  const none = top(renderFilmExport({ ...d, render: null }));
  assert.match(none, go(EXPORT.go));
  assert.ok(none.includes("20:00 long. It takes about 9 minutes."));
  const r = { id: "r2", state: "running" as const, r2Key: null, durationS: null, bytes: null, error: null, createdAt: 0, stage: "cutting — 3 of 9", pct: 40, lufs: null, truePeak: null };
  const running = top(renderFilmExport({ ...d, render: r, exp: { ...d.exp, left: "About 4 minutes left", stage: "Putting the shots together" } }));
  assert.match(running, /role="progressbar"[^>]*aria-valuenow="40"/);
  assert.ok(running.includes("About 4 minutes left") && running.includes(EXPORT.tell) && running.includes('data-at="/p/p1/film/exporting"'));
  assert.doesNotMatch(running, /film\/render"/, "no second export while one runs");
  assert.ok(top(renderFilmExport({ ...d, render: { ...r, tell: true } })).includes(EXPORT.told));
  const ready = { ...r, state: "ready" as const, r2Key: "u/u1/renders/r2.mp4" }, done = top(renderFilmExport({ ...d, render: ready }));
  assert.ok(done.includes('<video playsinline preload="metadata" src="/media/u/u1/renders/r2.mp4"'));
  assert.match(done, /<\/video>\s*<div class="player"[^>]*>\s*<button class="pl-play"/, "the one player, beside its video");
  assert.match(done, new RegExp(`href="/media/u/u1/renders/r2\\.mp4\\?download=1"[^>]*>${EXPORT.get}<`));
  assert.doesNotMatch(done, /film\/render"/, "nothing to make when it is the video already");
  /* THE OLD FILE, AND THE VIDEO HAS MOVED ON: the new one is what there is to press, and the old one is in the list with its date, never on the button. */
  const moved = top(renderFilmExport({ ...d, render: ready, kept: [{ id: "r2", r2Key: ready.r2Key, durationS: 1200, createdAt: 0, stood: null }], exp: { ...d.exp, moved: true } }));
  assert.ok(moved.includes(EXPORT.moved));
  assert.match(moved, go(EXPORT.again));
  assert.doesNotMatch(moved, new RegExp(`${EXPORT.get}|<video`));
  assert.match(moved, /data-kept="r2"[\s\S]*An older version[\s\S]*r2\.mp4\?download=1/);
  const failed = top(renderFilmExport({ ...d, render: { ...r, state: "failed", error: "The encoder ran out of time." } }));
  assert.ok(failed.includes(EXPORT.failed) && failed.includes("The encoder ran out of time."));
  assert.match(failed, go(EXPORT.retry));
  for (const html of [none, running, done, moved, failed]) assert.doesNotMatch(html.replace(/<[^>]*>/g, " "), /\b[Rr]ender/, "one word for it");
});

test("and rsvg-convert, the encoder's own rasteriser, draws every frame — where it is installed", (t) => {
  if (spawnSync("rsvg-convert", ["--version"]).status !== 0) return t.skip("rsvg-convert isn't installed here; CI's check:film-render runs it");
  const dir = mkdtempSync(join(tmpdir(), "frames-"));
  const list = [...shots(), ...shots({ ...WIDE_DEFAULT, credits: false }).filter((s) => s.look === "credits")];
  list.forEach((s, i) => writeFileSync(join(dir, `${i}.svg`), shotFrame(s)));
  for (let i = 0; i < list.length; i++) {
    const r = spawnSync("rsvg-convert", ["-w", "480", "-h", "270", "-o", join(dir, `${i}.png`), join(dir, `${i}.svg`)], { encoding: "utf8" });
    assert.equal(r.status, 0, `${list[i].section}:${list[i].shot}: ${r.stderr}`);
    assert.ok(statSync(join(dir, `${i}.png`)).size > 500);
  }
});

test("a drawing moves: its frame in two halves around the marks, and the engine's own source to draw each moment with", () => {
  const list = shots();
  const p = filmRenderPlan(list);
  const i = list.findIndex((s) => s.section === "s4" && s.shot === 2);
  const m = p.cuts[i].motion!;
  assert.ok(m, "a drawing carries its motion");
  assert.deepEqual([m.design, m.dur], [DRAWN.drawing!.design, list[i].dur]);
  /* The still is the moving frame at the moment the drawing has all arrived. */
  assert.equal(p.cuts[i].svg, m.prefix + drawingMarks(DRAWN.drawing!, stillAt(list[i].dur), list[i].dur) + m.suffix);
  assert.ok(p.cuts.every((c, k) => !c.motion || list[k].look === "drawing"), "only drawings move");
  assert.ok(list.every((s, k) => s.look !== "credits" || !p.cuts[k].motion), "the roll holds");
  /* The source runs with nothing in scope but the bundler's pass-through, and draws what the server draws. */
  const engine = new Function("__name", `return (${p.engine})()`)((f: unknown) => f) as { marks(d: string, w: Record<string, string>, lt: number, dur: number, font: string): string };
  for (const lt of [0, 0.5, 2, list[i].dur - 0.1]) assert.equal(engine.marks(m.design, m.words, lt, m.dur, p.font!), drawingMarks(DRAWN.drawing!, lt, m.dur), `at ${lt}s`);
  assert.notEqual(drawingMarks(DRAWN.drawing!, 0.5, m.dur), drawingMarks(DRAWN.drawing!, 3, m.dur), "and it does move");
  assert.equal(wellFormed(m.prefix + engine.marks(m.design, m.words, 1, m.dur, p.font!) + m.suffix), null);
  assert.equal(p.fps, MOTION_FPS);
  /* A film with no drawing sends no engine. */
  const still = filmRenderPlan(list.filter((s) => s.look !== "drawing"));
  assert.equal("engine" in still, false);
});

test("a section's first shot dissolves in, as the player does it, when the rule is on — and only then", () => {
  const list = shots();
  const p = filmRenderPlan(list);
  for (const [k, s] of list.entries()) {
    assert.deepEqual(p.cuts[k].dissolve, s.tin === "dissolve" ? { seconds: DISSOLVE_S, depth: DISSOLVE_DEPTH } : undefined, `${s.section}:${s.shot}`);
  }
  assert.ok(list.some((s) => s.tin === "dissolve") && list.some((s) => s.tin === "cut"));
  assert.deepEqual([DISSOLVE_S, DISSOLVE_DEPTH], [0.8, 0.55], "the canvas's 0.8s and 0.55");
  /* The player's page draws it from the same two numbers. */
  assert.match(readFileSync(join(import.meta.dirname, "..", "design", "canvas", "Studio.dc.html"), "utf8"), /e\(lt \/ 0\.8\)/);
  const off = filmRenderPlan(shots({ ...WIDE_DEFAULT, dissolve: false }));
  assert.ok(off.cuts.every((c) => !c.dissolve), "the rule off: every shot cuts");
});
