/**
 * READ IT — a document as a shot (src/film-player.ts, READ_BAND).
 *
 * In the person's terms: upload a page or a screenshot as a photo, choose
 * "Read it", click the lines to read; the camera moves in on them a little
 * and the rest of the page is dimmed, in the player and in the render.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { addFilmClip, clipOf } from "../src/film-clips.ts";
import { CAMERA_MOVES, MOVES, aimed, parseSectionRule } from "../src/film-plan.ts";
import { pictureNeed } from "../src/film-needs.ts";
import { READ_BAND, READ_DIM, readBand, shotsNow, stillMove } from "../src/film-player.ts";
import { filmRenderPlan, shotFrame } from "../src/film-render.ts";
import { editShot, filmNow, getFilmPlan, openSampleFilm } from "../src/film-store.ts";
import { MOVE_TEXT, READ_HINT, renderShot } from "../src/ui/pages/film-shot.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

const KEY = "u/u1/films/f/clips/page.jpg";
const PICTURES = { [`/media/${KEY}`]: "data:image/jpeg;base64,AAAA" };
const open = async () => {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  const db = fakeD1(raw) as unknown as D1Database;
  const id = await openSampleFilm(db, "u1");
  const plan = async () => (await getFilmPlan(db, id))!;
  const first = await filmNow(db, id, await plan());
  let ref = { section: "", i: -1 };
  for (const s of first.film.sections) for (let i = 0; i < s.blocks.length && ref.i < 0; i++) if (s.blocks[i].picture.kind === "you" && pictureNeed(s.blocks[i]) === "empty") ref = { section: s.id, i };
  await addFilmClip(db, { projectId: id, ref, key: KEY, mime: "image/jpeg", durMs: null }, Date.now() - 60_000);
  const at = async () => {
    const n = await filmNow(db, id, await plan());
    const shots = shotsNow(n);
    const sh = shots.find((x) => x.section === ref.section && x.shot === ref.i + 1)!;
    const sec = n.film.sections.find((x) => x.id === ref.section)!;
    return { n, sec, b: sec.blocks[ref.i], sh, cut: filmRenderPlan(shots, PICTURES).cuts[shots.indexOf(sh)] };
  };
  const set = async (more: Record<string, unknown>) => { const b = (await at()).b; return editShot(db, id, await plan(), ref, { kind: "you", what: b.picture.what, still: true, ...more }); };
  return { db, id, ref, at, set, plan };
};

test("ACCEPTANCE: Read it on a photo — the camera goes in on the passage, the rest is dimmed, and the band stays on the words", async () => {
  const w = await open();
  assert.equal(await w.set({ move: "read", focus: { x: 0.3, y: 0.7 } }), 1);
  const { sh, cut } = await w.at();
  assert.deepEqual(sh.camera, { move: "read", x: 0.3, y: 0.7 });
  /* The band: about a sixth of the frame, centred on the passage. */
  assert.deepEqual(readBand(0.7), { top: 0.62, bottom: 0.78 });
  const frame = shotFrame(sh, PICTURES);
  assert.ok(frame.includes(`<rect x="0" y="0" width="960" height="334.8" fill="#000" opacity="${READ_DIM}"/>`), "nothing is dimmed above the passage");
  assert.ok(frame.includes(`<rect x="0" y="421.2" width="960" height="118.8" fill="#000" opacity="${READ_DIM}"/>`), "nothing is dimmed below the passage");
  /* Over the picture, in the part of the frame that doesn't move. */
  assert.ok(frame.indexOf("<image ") < frame.indexOf('opacity="' + READ_DIM));
  assert.ok(cut.push, "the camera doesn't move");
  assert.equal(cut.push!.move, "read");
  assert.ok(cut.push!.suffix.includes(`opacity="${READ_DIM}"`) && !cut.push!.prefix.includes(`opacity="${READ_DIM}"`));
  /* The line clicked is at its height on the screen at every moment of the move, so the band never slides off the words; and the page stays centred side to side. */
  for (const lt of [0, 0.5, 1, 2, 4, 8]) {
    const m = stillMove("read", 0.3, 0.7, lt, 8);
    assert.ok(Math.abs(0.5 + (0.7 - 0.5) * m.k + m.y - 0.7) < 1e-9, `the passage has moved at ${lt}s`);
    assert.equal(m.x, 0);
  }
  /* Small enough that a line starting a twentieth of the way in from the page's edge is still whole at the end. */
  assert.ok(0.5 + (0.05 - 0.5) * stillMove("read", 0.3, 0.7, 8, 8).k >= 0);
  /* It starts on the whole page and is in, a little, well before the shot is half over; then it holds. */
  assert.equal(stillMove("read", 0.3, 0.7, 0, 8).k, 1);
  const half = stillMove("read", 0.3, 0.7, 4, 8).k, end = stillMove("read", 0.3, 0.7, 8, 8).k;
  assert.equal(half, end);
  assert.ok(end > 1.08 && end < 1.2);
});

test("the band is kept inside the frame, and a photo that isn't being read has none", async () => {
  assert.deepEqual(readBand(0), { top: 0, bottom: READ_BAND });
  assert.deepEqual(readBand(1), { top: 1 - READ_BAND, bottom: 1 });
  assert.deepEqual(readBand(0.05), { top: 0, bottom: 0.16 });
  assert.ok(READ_BAND > 0.1 && READ_BAND < 0.4 && READ_DIM > 0.3 && READ_DIM < 0.9);
  const w = await open();
  for (const move of ["in", "punch", "still"]) {
    await w.set({ move, focus: { x: 0.3, y: 0.7 } });
    assert.ok(!shotFrame((await w.at()).sh, PICTURES).includes(`opacity="${READ_DIM}"`), move);
  }
  /* The player dims the same band, from the same numbers. */
  const js = readFileSync("src/ui/pages/film-player.ts", "utf8");
  assert.match(js, /const READ_BAND = \$\{READ_BAND\};/);
  assert.match(js, /const reading = sh\.look === "picture" && sh\.camera && sh\.camera\.move === "read" && !sh\.kinetic && !sh\.page;/);
  assert.match(js, /const top = Math\.max\(0, Math\.min\(1 - READ_BAND, sh\.camera\.y - READ_BAND \/ 2\)\);\s+readA\.style\.height = \(top \* 100\)\.toFixed\(2\) \+ "%";\s+readB\.style\.height = \(\(1 - top - READ_BAND\) \* 100\)\.toFixed\(2\) \+ "%";/);
  assert.match(js, /class="now-read-a" hidden style="position:absolute;left:0;right:0;top:0;background:rgba\(0,0,0,\$\{READ_DIM\}\)/);
});

test("it is a photo's move: offered on a photo's page and nowhere else, aimed like a punch, and not taken for a generated picture", async () => {
  /* Beside the canvas's seven, not among them. */
  assert.equal((MOVES as readonly string[]).includes("read"), false);
  assert.deepEqual([...CAMERA_MOVES], [...MOVES, "read", "reveal", "table"]);
  assert.equal(aimed("read"), true);
  assert.equal(MOVE_TEXT.read, "Read it");
  const w = await open();
  const page = async () => { const { n, sec } = await w.at(); return renderShot({ projectId: w.id, film: n.film, section: sec, i: w.ref.i, drawings: n.drawings, wide: n.wide, clip: clipOf(n.clips, w.ref) } as never); };
  let html = await page();
  assert.match(html, /name="move" value="read"[^>]*>Read it</);
  assert.ok(html.includes(READ_HINT));
  /* Clicking the picture while Read it is chosen keeps Read it. */
  assert.ok(html.includes("if (!(table && table.checked) && !(rack && rack.checked) && !(read && read.checked) && !(reveal && reveal.checked) && punch) punch.checked = true;"));
  await w.set({ move: "read", focus: { x: 0.3, y: 0.7 } });
  html = await page();
  assert.match(html, /name="move" value="read" checked/);
  assert.match(html, /id="shot-dot" style="position:absolute;left:30\.0%;top:70\.0%/);
  /* A generated shot isn't offered it, and a rule can't be written for one from its page. */
  const n = await filmNow(w.db, w.id, await w.plan());
  let gen = { section: "", i: -1 };
  for (const s of n.film.sections) for (let i = 0; i < s.blocks.length && gen.i < 0; i++) if (s.blocks[i].picture.kind === "gen") gen = { section: s.id, i };
  if (gen.i < 0) {
    for (const s of n.film.sections) for (let i = 0; i < s.blocks.length && gen.i < 0; i++) if (s.blocks[i].picture.kind === "sketch") gen = { section: s.id, i };
    const b = n.film.sections.find((s) => s.id === gen.section)!.blocks[gen.i];
    await editShot(w.db, w.id, await w.plan(), gen, { kind: "gen", what: b.picture.what });
  }
  const g = await filmNow(w.db, w.id, await w.plan());
  const gsec = g.film.sections.find((s) => s.id === gen.section)!;
  assert.equal(gsec.blocks[gen.i].picture.kind, "gen");
  assert.doesNotMatch(renderShot({ projectId: w.id, film: g.film, section: gsec, i: gen.i, drawings: g.drawings, wide: g.wide, clip: null } as never), /name="move" value="read"/);
  assert.equal(await editShot(w.db, w.id, await w.plan(), gen, { kind: "gen", what: gsec.blocks[gen.i].picture.what, move: "read", focus: { x: 0.5, y: 0.5 } }), 0);
  /* As a rule it parses, with its point; a made-up move doesn't. */
  assert.deepEqual(parseSectionRule({ kind: "shot", section: "s1", block: 0, camera: { move: "read", focus: { x: 0.3, y: 0.7 } } }, "r", true, 3).camera, { move: "read", focus: { x: 0.3, y: 0.7 } });
  assert.throws(() => parseSectionRule({ kind: "shot", section: "s1", block: 0, camera: { move: "skim" } }, "r", true, 3));
});
