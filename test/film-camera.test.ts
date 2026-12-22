/**
 * THE CAMERA ON A STILL — the canvas's five moves (Studio.dc.html, `moves`
 * and `moveTf`), on a generated shot.
 *
 * In the person's terms: on a generated shot's page there is Camera — slow
 * push in, drift left, drift right, punch in to a detail, still — and for a
 * punch they click the picture where it should land. It is a rule like any
 * other edit to a shot, so it can be put back. The player moves the picture
 * that way, and the rendered file moves it the same way.
 *
 * Underneath: the port is held to the prototype's own function, run beside
 * it; a move never shows the frame's edge; a punch's point holds its place;
 * the encoder is sent the same function the page is; and a still that
 * doesn't move is one held frame.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { applyShotRules, MOVES, parseSectionRule, PlanShapeError, type Move, type SectionRule } from "../src/film-plan.ts";
import { editShot, filmFrom, getFilmPlan, getFilmRules, MOVE_SAYS, openSampleFilm, sampleFilmPlan } from "../src/film-store.ts";
import { cameraOf, playerShots, stillMove, type PlayShot } from "../src/film-player.ts";
import { filmRenderPlan, pushSource, pushText, shotFrame } from "../src/film-render.ts";
import type { FilmDrawing } from "../src/film-drawings.ts";
import { MOVE_TEXT, renderShot } from "../src/ui/pages/film-shot.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

const studio = readFileSync(join(import.meta.dirname, "..", "design", "canvas", "Studio.dc.html"), "utf8");

/** The prototype's own `moveTf`, cut out of the page and run as it is written. */
const canvasMove = (() => {
  const a = studio.indexOf("  moveTf(key, lt, dur) {");
  const b = studio.indexOf("  // ── treatments", a);
  assert.ok(a > 0 && b > a, "the canvas still has moveTf where this reads it");
  const obj = new Function(`return ({ ${studio.slice(a, b)} })`)() as { moveTf(this: unknown, key: string, lt: number, dur: number): string };
  return (move: string, focus: { x: number; y: number } | undefined, lt: number, dur: number): string =>
    obj.moveTf.call({ state: { sh: { over: { k: { move, ...(focus ? { focus } : {}) } } } } }, "k", lt, dur);
})();

/**
 * Where a CSS transform (the canvas's strings) puts a point of the picture,
 * with the box's centre as origin and its width and height as 100: the
 * transforms apply right to left.
 */
function cssAt(tf: string, p: { x: number; y: number }): { x: number; y: number } {
  if (tf === "none") return p;
  let q = { ...p };
  for (const m of [...tf.matchAll(/(translateX|translate|scale)\(([^)]*)\)/g)].reverse()) {
    const n = m[2].split(",").map((v) => parseFloat(v));
    if (m[1] === "scale") q = { x: q.x * n[0], y: q.y * n[0] };
    else if (m[1] === "translateX") q = { x: q.x + n[0], y: q.y };
    else q = { x: q.x + n[0], y: q.y + n[1] };
  }
  return q;
}
const oursAt = (t: { k: number; x: number; y: number }, p: { x: number; y: number }) => ({ x: p.x * t.k + t.x * 100, y: p.y * t.k + t.y * 100 });

test("ACCEPTANCE: the five moves are the canvas's, number for number — the port run beside the prototype's own function", () => {
  const points = [{ x: 0, y: 0 }, { x: -50, y: -50 }, { x: 50, y: 50 }, { x: 20, y: -35 }];
  let n = 0;
  for (const move of MOVES) {
    for (const focus of move === "punch" ? [undefined, { x: 0.2, y: 0.7 }, { x: 1, y: 0 }] : [undefined]) {
      for (const dur of [0.5, 6, 30]) {
        for (const lt of [0, 0.3, dur / 3, dur / 2, dur - 0.1, dur, dur + 4]) {
          const theirs = canvasMove(move, focus, lt, dur);
          const mine = stillMove(move, focus?.x ?? 0.5, focus?.y ?? 0.5, lt, dur);
          for (const p of points) {
            const a = cssAt(theirs, p), b = oursAt(mine, p);
            /* The canvas rounds what it writes to two or three places. */
            assert.ok(Math.abs(a.x - b.x) < 0.06 && Math.abs(a.y - b.y) < 0.06, `${move} ${JSON.stringify(focus)} at ${lt}s of ${dur}: ${theirs} against ${JSON.stringify(mine)}`);
            n += 1;
          }
        }
      }
    }
  }
  assert.ok(n > 500);
  /* And they are its five, in its order, in its words. */
  /* Its five come first; the two after them move a still with its depth and aren't the canvas's (test/film-depth.test.ts). */
  assert.deepEqual([...MOVES], ["in", "left", "right", "punch", "still", "parallax", "rack"]);
  assert.ok(studio.includes('moves: [["in", "Slow push in"], ["left", "Drift left"], ["right", "Drift right"], ["punch", "Punch in to a detail"], ["still", "Still"]]'));
  assert.deepEqual(MOVES.slice(0, 5).map((m) => MOVE_TEXT[m]), ["Slow push in", "Drift left", "Drift right", "Punch in to a detail", "Still"]);
});

test("a move never shows the frame's edge, a punch's point holds its place, and still is still", () => {
  for (const move of MOVES) {
    for (const [fx, fy] of [[0.5, 0.5], [0, 0], [1, 1], [0.2, 0.9]]) {
      for (const lt of [0, 1, 3, 5.9, 6]) {
        const t = stillMove(move, fx, fy, lt, 6);
        /* The picture, k times the frame from its centre and moved by x and y, still covers the frame. */
        assert.ok(t.k / 2 - Math.abs(t.x) >= 0.5 - 1e-9 && t.k / 2 - Math.abs(t.y) >= 0.5 - 1e-9, `${move} at ${lt}: ${JSON.stringify(t)}`);
        if (move === "punch") {
          /* The point it lands on stays where it was clicked. */
          const p = oursAt(t, { x: (fx - 0.5) * 100, y: (fy - 0.5) * 100 });
          assert.ok(Math.abs(p.x - (fx - 0.5) * 100) < 1e-9 && Math.abs(p.y - (fy - 0.5) * 100) < 1e-9);
        }
        if (move === "still") assert.deepEqual(t, { k: 1, x: 0, y: 0 });
      }
    }
  }
  /* A drift goes the way it says: the picture ends left of where it began. */
  assert.ok(stillMove("left", 0.5, 0.5, 6, 6).x < stillMove("left", 0.5, 0.5, 0, 6).x);
  assert.ok(stillMove("right", 0.5, 0.5, 6, 6).x > stillMove("right", 0.5, 0.5, 0, 6).x);
  /* A punch is fast at first and settles: more than half its way by half time. */
  assert.ok(stillMove("punch", 0.5, 0.5, 3, 6).k > 1.35 + 0.1);
  assert.ok(Math.abs(stillMove("punch", 0.5, 0.5, 6, 6).k - 1.7) < 1e-9);
  /* A move this doesn't know is the slow push, never a throw. */
  assert.deepEqual(stillMove("spin", 0.5, 0.5, 6, 6), stillMove("in", 0.5, 0.5, 6, 6));
});

// ── the rule ───────────────────────────────────────────────────────────

const rule = (o: Record<string, unknown>) => parseSectionRule({ kind: "shot", section: "s3", block: 1, text: "t", ...o }, "r", true, 3);

test("the camera is a shot rule, closed: one of the five moves, and a point only on a punch, inside the picture", () => {
  assert.deepEqual(rule({ camera: { move: "left" } }).camera, { move: "left" });
  assert.deepEqual(rule({ camera: { move: "punch", focus: { x: 0.2, y: 0.75 } } }).camera, { move: "punch", focus: { x: 0.2, y: 0.75 } });
  assert.deepEqual(rule({ camera: { move: "punch" } }).camera, { move: "punch" }, "a punch with no point lands on the middle");
  for (const bad of [
    { move: "spin" }, { move: "left", focus: { x: 0.5, y: 0.5 } }, { move: "punch", focus: { x: 1.2, y: 0.5 } }, { move: "punch", focus: { x: 0.5, y: -0.1 } },
    { move: "punch", focus: { x: 0.5 } }, { move: "punch", focus: { x: "0.5", y: 0.5 } }, { move: "punch", focus: { x: 0.5, y: 0.5, z: 1 } }, { move: "in", speed: 2 }, {}, "left",
  ]) assert.throws(() => rule({ camera: bad }), PlanShapeError, JSON.stringify(bad));
  /* A camera move alone is enough of a shot rule. */
  assert.doesNotThrow(() => rule({ camera: { move: "still" } }));

  /* Applied: the newest holds, and the slow push leaves nothing on the shot. */
  const plan = sampleFilmPlan();
  const r = (at: number, camera: SectionRule["camera"], on = true): SectionRule => ({ id: `c${at}`, on, kind: "shot", section: "s3", block: 1, at, camera });
  const cam = (rules: SectionRule[]) => applyShotRules(plan, rules).sections.find((s) => s.id === "s3")!.blocks[1].camera;
  assert.equal(cam([]), undefined);
  assert.deepEqual(cam([r(1, { move: "left" })]), { move: "left" });
  assert.deepEqual(cam([r(2, { move: "punch", focus: { x: 0.1, y: 0.2 } }), r(1, { move: "left" })]), { move: "punch", focus: { x: 0.1, y: 0.2 } });
  assert.deepEqual(cam([r(1, { move: "left" }), r(2, { move: "in" })]), { move: "in" }, "the slow push is a choice, and holds like one");
  assert.equal(cam([r(1, { move: "left" }, false)]), undefined, "switched off, it is as planned");
  /* A stored plan never carries one. */
  assert.ok(!JSON.stringify(plan).includes('"camera"'));
});

// ── set from the shot's page ───────────────────────────────────────────

async function film() {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  const db = fakeD1(raw) as unknown as D1Database;
  const id = await openSampleFilm(db, "u1");
  await editShot(db, id, (await getFilmPlan(db, id))!, { section: "s3", i: 1 }, { kind: "gen", what: "A lighthouse at dusk" }, 1000);
  const plan = async () => (await getFilmPlan(db, id))!;
  const rules = async () => (await getFilmRules(db, id, 3)).filter((r) => r.kind === "shot" && r.camera);
  return { db, id, plan, rules };
}
const S31 = { section: "s3", i: 1 };

test("ACCEPTANCE: the shot's page sets the move, only a change is written, and a punch carries where it lands", async () => {
  const f = await film();
  let t = 2000;
  const set = async (to: Parameters<typeof editShot>[4]) => editShot(f.db, f.id, await f.plan(), S31, to, (t += 10));
  /* The slow push is what it already does: nothing to write. */
  assert.equal(await set({ move: "in" }), 0);
  assert.equal(await set({ move: "left" }), 1);
  assert.equal(await set({ move: "left" }), 0, "the same again writes nothing");
  assert.deepEqual((await f.plan()).sections.find((s) => s.id === "s3")!.blocks[1].camera, { move: "left" });
  assert.equal((await f.rules()).at(-1)!.text, "“What he meant”, shot 2: the camera drifts left.");
  /* A punch: where it was clicked, to a thousandth, held inside the picture. */
  assert.equal(await set({ move: "punch", focus: { x: 0.23456, y: 7 } }), 1);
  assert.deepEqual((await f.plan()).sections.find((s) => s.id === "s3")!.blocks[1].camera, { move: "punch", focus: { x: 0.235, y: 1 } });
  /* The same punch again is no change; a new point is. */
  assert.equal(await set({ move: "punch", focus: { x: 0.235, y: 1 } }), 0);
  assert.equal(await set({ move: "punch" }), 0, "no click this time: it stays where it was");
  assert.equal(await set({ move: "punch", focus: { x: 0.5, y: 0.5 } }), 1);
  /* Another move has no point, and says what it does. */
  assert.equal(await set({ move: "still", focus: { x: 0.5, y: 0.5 } }), 1);
  assert.deepEqual((await f.plan()).sections.find((s) => s.id === "s3")!.blocks[1].camera, { move: "still" });
  assert.equal((await f.rules()).at(-1)!.text, "“What he meant”, shot 2: the camera holds still.");
  assert.deepEqual(MOVES.map((m) => MOVE_SAYS[m]), ["pushes in slowly", "drifts left", "drifts right", "punches in to a detail", "holds still", "slides past, near things moving more than far ones", "pulls focus"]);
  /* Back to the slow push is a rule too, and leaves the shot as it started. */
  assert.equal(await set({ move: "in" }), 1);
  assert.deepEqual((await f.plan()).sections.find((s) => s.id === "s3")!.blocks[1].camera, { move: "in" });
  /* Not a move: nothing. */
  assert.equal(await set({ move: "spin" }), 0);

  /* Only a generated shot has a camera: a drawn one is asked and nothing is written. */
  const drawn = { section: "s4", i: 2 };
  assert.equal(await editShot(f.db, f.id, await f.plan(), drawn, { move: "left" }, (t += 10)), 0);
  /* Unless the same press makes it one. */
  assert.equal(await editShot(f.db, f.id, await f.plan(), drawn, { kind: "gen", what: "A probe leaving", move: "right" }, (t += 10)), 2);
  assert.deepEqual((await f.plan()).sections.find((s) => s.id === "s4")!.blocks[2].camera, { move: "right" });
});

// ── the player and the render ──────────────────────────────────────────

const picture: FilmDrawing = { id: "p1", ref: S31, state: "done", drawing: null, picture: { key: "u/u1/films/p/pictures/x.jpg", mime: "image/jpeg", maker: "cloudflare", model: "m" }, why: null, at: 5000 };
const GEN: SectionRule = { id: "g", on: true, kind: "shot", section: "s3", block: 1, at: 1000, picture: { kind: "gen", what: "A lighthouse at dusk" } };
function shotWith(camera?: SectionRule["camera"]): PlayShot {
  const rules: SectionRule[] = [GEN, ...(camera ? [{ id: "c", on: true, kind: "shot" as const, section: "s3", block: 1, at: 1100, camera }] : [])];
  const f = filmFrom(applyShotRules(sampleFilmPlan(), rules), { rules, drawings: [picture] });
  return playerShots(f, { drawings: [picture] }).find((s) => s.section === "s3" && s.shot === 2)!;
}

test("the player carries each generated shot's camera: the slow push unless its rule says, the middle unless a punch was clicked", () => {
  assert.deepEqual(shotWith().camera, { move: "in", x: 0.5, y: 0.5 });
  assert.deepEqual(shotWith({ move: "left" }).camera, { move: "left", x: 0.5, y: 0.5 });
  assert.deepEqual(shotWith({ move: "punch", focus: { x: 0.2, y: 0.8 } }).camera, { move: "punch", x: 0.2, y: 0.8 });
  assert.deepEqual(shotWith({ move: "punch" }).camera, { move: "punch", x: 0.5, y: 0.5 });
  assert.deepEqual(cameraOf(undefined), { move: "in", x: 0.5, y: 0.5 });
  /* A shot that isn't a generated picture has none. */
  const f = filmFrom(sampleFilmPlan());
  assert.ok(playerShots(f).every((s) => s.camera === null));
});

test("ACCEPTANCE: the render moves the picture as the player does — the encoder's function writes what the server's does, for every move", () => {
  const PICS = { [`/media/${picture.picture!.key}`]: "data:image/jpeg;base64,/9j/4AAQ" };
  const cases: Array<SectionRule["camera"]> = [undefined, { move: "left" }, { move: "right" }, { move: "punch", focus: { x: 0.2, y: 0.8 } }, { move: "punch" }];
  const fn = new Function("__name", `return (${pushSource()})`)((x: unknown) => x) as (m: unknown, lt: number) => string;
  for (const camera of cases) {
    const sh = shotWith(camera);
    const plan = filmRenderPlan([sh], PICS);
    const cut = plan.cuts[0].push!;
    assert.ok(cut, JSON.stringify(camera));
    assert.deepEqual([cut.move, cut.x, cut.y, cut.dur], [sh.camera!.move, sh.camera!.x, sh.camera!.y, sh.dur]);
    assert.equal(plan.push, pushSource());
    for (const lt of [0, 0.4, sh.dur / 2, sh.dur]) {
      assert.equal(fn(cut, lt), pushText(sh.camera!, lt, sh.dur), `${JSON.stringify(camera)} at ${lt}`);
      /* And it is the player's function, in the frame's units: 960 by 540, from the centre. */
      const t = stillMove(sh.camera!.move, sh.camera!.x, sh.camera!.y, lt, sh.dur);
      assert.equal(pushText(sh.camera!, lt, sh.dur), `translate(${(480 + t.x * 960).toFixed(3)} ${(270 + t.y * 540).toFixed(3)}) scale(${t.k.toFixed(4)}) translate(-480 -270)`);
    }
    /* The held frame is the picture as the shot opens on it. */
    assert.equal(plan.cuts[0].svg, cut.prefix + pushText(sh.camera!, 0, sh.dur) + cut.suffix);
  }
  /* A drift left, half way: an eighth closer, at the centre. */
  assert.equal(pushText({ move: "left", x: 0.5, y: 0.5 }, 3, 6), "translate(480.000 270.000) scale(1.1200) translate(-480 -270)");
  /* Still: one held frame, the picture as it is, and nothing for the encoder to move. */
  const still = shotWith({ move: "still" });
  const plan = filmRenderPlan([still], PICS);
  assert.equal(plan.cuts[0].push, undefined);
  assert.equal("push" in plan, false);
  assert.equal(plan.cuts[0].svg, shotFrame(still, PICS));
  assert.ok(plan.cuts[0].svg.includes('transform="translate(480.000 270.000) scale(1.0000) translate(-480 -270)"'));
});

// ── the page ───────────────────────────────────────────────────────────

test("the shot's page: Camera on a generated shot, the move it has checked; once the picture is made, a click says where a punch lands", () => {
  const page = (camera: SectionRule["camera"] | undefined, made: boolean, kind: "gen" | "sketch" = "gen") => {
    const rules: SectionRule[] = [...(kind === "gen" ? [GEN] : []), ...(camera ? [{ id: "c", on: true, kind: "shot" as const, section: "s3", block: 1, at: 1100, camera }] : [])];
    const drawings = made ? [picture] : [];
    const f = filmFrom(applyShotRules(sampleFilmPlan(), rules), { rules, drawings });
    return renderShot({ projectId: "p1", film: f, section: f.sections.find((s) => s.id === "s3")!, i: 1, drawings, edited: true, oldTake: false });
  };
  /* Made, the slow push: the five in the canvas's order, the hint, the script, and no dot. */
  let html = page(undefined, true);
  assert.deepEqual([...html.matchAll(/<input type="radio" name="move" value="(\w+)"( checked)?/g)].map((m) => [m[1], Boolean(m[2])]), [["in", true], ["left", false], ["right", false], ["punch", false], ["still", false], ["parallax", false], ["rack", false], ["reveal", false], ["table", false]]);
  for (const m of MOVES) assert.ok(html.includes(`>${MOVE_TEXT[m]}</label>`));
  assert.ok(html.includes("Click the picture where the punch-in should land."));
  assert.ok(studio.includes('"Click the picture where the punch-in should land."'));
  assert.match(html, /<div id="shot-dot" hidden style="position:absolute;left:50\.0%;top:50\.0%/);
  assert.ok(html.includes('var img = document.querySelector(".shot-made")') && html.includes("fx.value = x.toFixed(3); fy.value = y.toFixed(3);"));
  assert.match(html, /<input type="hidden" id="shot-fx" name="focus_x" value=""><input type="hidden" id="shot-fy" name="focus_y" value="">/);
  /* A punch with a point: checked, the dot where it lands, and the point in the form so saving again keeps it. */
  html = page({ move: "punch", focus: { x: 0.2, y: 0.8 } }, true);
  assert.match(html, /name="move" value="punch" checked/);
  assert.match(html, /<div id="shot-dot" style="position:absolute;left:20\.0%;top:80\.0%/);
  assert.match(html, /name="focus_x" value="0\.2"><input type="hidden" id="shot-fy" name="focus_y" value="0\.8">/);
  /* Not made yet: the move can be chosen; there is no picture to click, so no hint and no script. */
  html = page({ move: "left" }, false);
  assert.match(html, /name="move" value="left" checked/);
  assert.ok(!html.includes("Click the picture where") && !html.includes("<script>"));
  /* A drawn shot has no camera. */
  html = page(undefined, false, "sketch");
  assert.ok(!html.includes('name="move"') && !html.includes('id="camera"'));
  /* The route reads the point only as two numbers from 0 to 1. */
  const index = readFileSync(join(import.meta.dirname, "..", "src", "index.ts"), "utf8");
  assert.ok(index.includes('move: text("move"),'));
  assert.ok(index.includes('focus: /^(0(\\.\\d+)?|1(\\.0+)?)$/.test(text("focus_x") ?? "") && /^(0(\\.\\d+)?|1(\\.0+)?)$/.test(text("focus_y") ?? "") ? { x: Number(text("focus_x")), y: Number(text("focus_y")) } : undefined,'));
});

test("the moves are a closed list everywhere they are named", () => {
  const all: Move[] = ["in", "left", "right", "punch", "still", "parallax", "rack"];
  /* The canvas's seven, and after them the one that is ours: "read", for a page the person brought (test/film-read.test.ts). */
  assert.deepEqual([...MOVES], all);
  /* And "reveal", the canvas's Archive reveal, which on a still is a camera move (test/film-pitch.test.ts). */
  assert.deepEqual(Object.keys(MOVE_TEXT), [...all, "read", "reveal", "table"]);
  assert.deepEqual(Object.keys(MOVE_SAYS), [...all, "read", "reveal", "table"]);
});
