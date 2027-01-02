/**
 * THE END RUNS BACK INTO THE START (the loop rule, src/film-wide.ts,
 * decision 83): a film-wide rule, off by default; the render plan carries
 * it and the file is promised at the film's length and the run back; the
 * render machine does it last; and the page's player holds at the end and
 * plays again. The file itself is checked by scripts/check-film-render.cjs,
 * which renders one.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { WIDE_DEFAULT, WIDE_RULES, WIDE_TEXT, wideAsk, wideSays } from "../src/film-wide.ts";
import { LOOP_HOLD_S, LOOP_TURN_S, loopS, playTotal, shotsNow } from "../src/film-player.ts";
import { fileS, filmRenderPlan } from "../src/film-render.ts";
import { filmFrom, sampleFilmPlan } from "../src/film-store.ts";
import { renderFilm } from "../src/ui/pages/film.ts";

test("the rule: off by default, in words that say what it does and what it costs; said in the conversation", () => {
  assert.equal(WIDE_DEFAULT.loop, false);
  assert.ok(WIDE_RULES.includes("loop"));
  assert.equal(WIDE_TEXT.loop.name, "End by running back into the start");
  assert.equal(WIDE_TEXT.loop.line, "For a video that replays by itself, the way a short does. The last picture holds for a breath, then turns into the video’s first frame, so the replay carries on from where the end left off. It adds two seconds. Off by default.");
  /* The line says two seconds, and two seconds is what it is. */
  assert.equal(LOOP_HOLD_S + LOOP_TURN_S, 2);
  assert.deepEqual([loopS(true), loopS(false)], [2, 0]);
  for (const t of ["make it loop", "I want this one loopable", "Loop it", "run the end back into the start", "have the ending flow back to the beginning"]) assert.deepEqual(wideAsk(t), { rule: "loop", on: true }, t);
  for (const t of ["don't loop it", "no loop", "stop it looping"]) assert.deepEqual(wideAsk(t), { rule: "loop", on: false }, t);
  assert.equal(wideAsk("does it loop?"), null, "a question is not an ask");
  for (const t of ["this section loops back on the earlier argument", "take me back to the start", "the feedback loop is the point of scene two"]) assert.equal(wideAsk(t), null, t);
  assert.equal(wideSays("loop", true, false), "The video ends by running back into its start: the last picture holds, then turns into the first frame. It’s a rule now, so you can switch it back under Rules.");
  assert.equal(wideSays("loop", false, true), "The video ends on its last shot. It was already that way.");
  /* The rules that were asked for before it still are. */
  assert.deepEqual(wideAsk("dissolve between sections"), { rule: "dissolve", on: true });
  assert.deepEqual(wideAsk("captions on"), { rule: "captions", on: true });
});

const sample = () => { const plan = sampleFilmPlan(), film = filmFrom(plan, {}); return { plan, shots: shotsNow({ film, rules: [] }) }; };

test("the render plan carries it, and the file is promised at the film's length and the run back", () => {
  const { shots } = sample();
  const off = filmRenderPlan(shots, {}), on = filmRenderPlan(shots, {}, undefined, false, true);
  assert.equal(off.loop, undefined);
  assert.deepEqual(on.loop, { hold: LOOP_HOLD_S, turn: LOOP_TURN_S });
  /* The film is as long as it was: its music fades out at the film's end, before the hold. */
  assert.equal(on.durationS, playTotal(shots));
  assert.equal(fileS(off), playTotal(shots));
  assert.equal(fileS(on), playTotal(shots) + LOOP_HOLD_S + LOOP_TURN_S);
  assert.deepEqual(on.cuts, off.cuts, "and no shot is changed by it");
  const job = readFileSync("src/film-render.ts", "utf8");
  assert.match(job, /now\.wide\.score && !track, now\.wide\.loop, \{/, "by the video's own rule");
  assert.match(job, /UPDATE renders SET duration_s=\? WHERE id=\?`\)\.bind\(Math\.max\(1, Math\.round\(fileS\(built\)\)\), renderId\)/);
  assert.match(job, /await collect\(res, fileS\(built\)\);/, "a file shorter than the video and its run back is a file that came out short");
  assert.match(job, /end: built\.durationS, out: MUSIC_OUT_S/, "the music ends with the video");
});

test("the render machine does it last: after the look, on the finished file, and a file with no sound stays without one", () => {
  const src = readFileSync("container/render.mjs", "utf8");
  const pass = src.indexOf("const loop = plan.loop;"), look = src.indexOf('job.stage = "finishing the look"'), sized = src.indexOf("const st = await stat(outPath);");
  assert.ok(look > 0 && pass > look && sized > pass, "after the look, before the file is measured");
  const body = src.slice(pass, sized);
  assert.ok(body.includes("tpad=stop_mode=clone:stop_duration=${tail.toFixed(3)}"), "the last frame is held for the hold and the turn");
  assert.ok(body.includes("trim=end_frame=1,loop=loop=-1:size=1:start=0,trim=duration=${(turn + 1).toFixed(3)}"), "the file's own first frame, outlasting the file so its very last frame is that one too");
  assert.ok(body.includes("setpts=PTS+${(filmLen + hold).toFixed(3)}/TB"), "comes up after the hold");
  assert.ok(body.includes("const whole = Math.max(0.1, turn - 0.1);") && body.includes("fade=t=in:st=0:d=${whole.toFixed(3)}:alpha=1"), "and is whole before the end, so the file stops on the frame it starts on");
  assert.ok(body.includes('(sounds ? `;[0:a]apad=pad_dur=${tail.toFixed(3)}[au]` : "")') && body.includes('...(sounds ? ["-map", "[au]", "-c:a", "aac", "-b:a", "192k"] : [])'));
  assert.ok(body.includes("if (!(filmLen > 0)) throw new Error("), "a length that can't be read fails the render: it is never skipped quietly (invariant 7)");
  assert.ok(body.includes("await rename(looped, outPath);"));
});

test("the page's player is told, holds at the end as long as the file does, and plays again", () => {
  const { plan } = sample();
  const data = (html: string) => JSON.parse(/<script type="application\/json" class="film-play" id="film-play">([\s\S]*?)<\/script>/.exec(html)![1]!);
  const page = (loop: boolean) => renderFilm({ projectId: "p1", title: "t", plan, rules: [], lens: "film", wide: { ...WIDE_DEFAULT, loop } } as never);
  assert.equal(data(page(false)).loop, undefined);
  assert.deepEqual(data(page(true)).loop, { hold: LOOP_HOLD_S, turn: LOOP_TURN_S });
  /* Under Rules it is a switch like the others. */
  assert.ok(renderFilm({ projectId: "p1", title: "t", plan, rules: [], lens: "rules", wide: WIDE_DEFAULT } as never).includes(WIDE_TEXT.loop.name));
  const js = readFileSync("src/ui/pages/film-player.ts", "utf8");
  assert.match(js, /let \{ shots, totalS, scenes: told, music, house, scores, loop \} = JSON\.parse\(dataEl\.textContent\);/);
  assert.match(js, /if \(T >= totalS && loop && !reel\) \{\n\s+if \(!tailAt\) \{ tailAt = now; stopAudio\(\); stopTune\(\); \}\n\s+if \(now - tailAt >= \(loop\.hold \+ loop\.turn\) \* 1000\) \{ tailAt = 0; T = 0; T0 = 0; t0 = now; last = -1;/);
  assert.match(js, /else T = totalS - 0\.01;\n\s+\}\n\s+else if \(T >= totalS\) \{ T = totalS - 0\.01; playing = false; stopAudio\(\); stopTune\(\); \}/, "with the rule off the video stops at its end, as it did");
  assert.match(js, /beepWas = ""; tailAt = 0;[\s\S]{0,400}?\n\s+playing = true;/, "pressing play starts the wait over");
  assert.match(js, /last = -1; tailAt = 0;/, "and so does moving in the video");
  assert.match(js, /loop = next\.loop \|\| null;/, "a rule switched in the conversation reaches a player that is open");
});
