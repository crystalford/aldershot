/**
 * WHAT A PERSON IS TOLD WHEN A MACHINE FAILS (src/plain-why.ts).
 *
 * In the person's terms: a failure on the screen is a sentence someone
 * wrote. The machine's own words — a path, an exit code, a stack — are never
 * tacked on after a colon; they go to the log, where they can be found.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { JOB_AGAIN, shownWhy, HEARD_FAILED, isSentence, plainWhy, RENDER_FAILED, UPLOAD_FAILED, VOICE_FAILED } from "../src/plain-why.ts";
import { EncodeError } from "../src/encode.ts";

/* What machines have actually said in this codebase's rows and logs. */
const MACHINE = [
  "spawn /opt/venv/bin/python ENOENT",
  "ffmpeg exited with code 1: [h264 @ 0x55d] error while decoding MB 12 4",
  "the depth reader stopped (code 137, signal SIGKILL): Killed",
  "TypeError: Cannot read properties of undefined (reading 'cuts')",
  "D1_ERROR: no such column: own_sound",
  "Couldn't put it together: Error opening input file /tmp/render-88/0004.mp4",
  "The encoder stopped answering (502)",
  '{"error":"internal error; reference = 4f2c9d0a8b7e6f51"}',
  "fetch failed",
  "request to https://api.example.com/v1/images failed, reason: socket hang up",
  "internal error; reference = 9a1b2c3d4e5f60718293a4b5c6d7e8f9",
  "",
  "undefined",
  "    at drawnShot (file:///app/render.mjs:702:19)",
];
/* And sentences of ours that are thrown as errors and are worth showing as they are. */
const OURS = [
  "The encoder restarted partway through. Try the export again.",
  "The encoder didn't finish in time. It may be busy — try the export again.",
  "The encoder didn't say what it was working on.",
  "That film isn't there any more.",
  "There's nothing in the film to render yet.",
];

test("ACCEPTANCE: a machine's words are replaced by ours and logged; a sentence of ours is shown as it is", () => {
  const logged: string[] = [];
  const was = console.log;
  console.log = (...a: unknown[]) => void logged.push(a.join(" "));
  try {
    for (const m of MACHINE) {
      assert.equal(isSentence(m), false, m);
      assert.equal(plainWhy(new Error(m), RENDER_FAILED, "video render r1"), RENDER_FAILED, m);
      assert.equal(plainWhy(new EncodeError(m), RENDER_FAILED, "video render r1"), RENDER_FAILED, m);
      assert.equal(plainWhy(m, RENDER_FAILED, "video render r1"), RENDER_FAILED, m);
    }
    /* Every one of them went to the log, with where it came from and what it said. */
    assert.equal(logged.length, MACHINE.length * 3);
    assert.ok(logged.every((l) => l.startsWith("[why] video render r1: ")));
    assert.ok(logged.some((l) => l.includes("spawn /opt/venv/bin/python ENOENT")));
    logged.length = 0;
    for (const s of OURS) {
      assert.equal(isSentence(s), true, s);
      assert.equal(plainWhy(new EncodeError(s), RENDER_FAILED, "x"), s);
    }
    /* A sentence shown as it is has nothing to log. */
    assert.equal(logged.length, 0);
    /* Something that isn't an error at all. */
    assert.equal(plainWhy(null, RENDER_FAILED, "x"), RENDER_FAILED);
    assert.equal(plainWhy({ code: 1 }, RENDER_FAILED, "x"), RENDER_FAILED);
  } finally {
    console.log = was;
  }
});

test("what we say in their place is itself a sentence, with nothing of a machine's in it", () => {
  assert.equal(isSentence(RENDER_FAILED), true);
  /* Long, lower-case, or too short to be a sentence: not shown. */
  assert.equal(isSentence("x".repeat(201)), false);
  assert.equal(isSentence("something went wrong in the encoder"), false);
  assert.equal(isSentence("No."), false);
  /* A very long machine message is cut in the log, not dropped. */
  const logged: string[] = [];
  const was = console.log;
  console.log = (...a: unknown[]) => void logged.push(a.join(" "));
  try {
    plainWhy(new Error("ENOENT " + "y".repeat(5000)), RENDER_FAILED, "x");
  } finally {
    console.log = was;
  }
  assert.equal(logged[0].length, "[why] x: ".length + 2000);
});

test("no row is written with an error's own message after a colon: every such place goes through plainWhy", () => {
  const src = join(import.meta.dirname, "..", "src");
  const bad: string[] = [];
  for (const f of readdirSync(src).filter((n) => n.endsWith(".ts"))) {
    const text = readFileSync(join(src, f), "utf8");
    text.split("\n").forEach((line, i) => {
      /* A sentence, a colon, then the error's message: the shape that put a machine's words on a row. Logs are where those words belong. */
      if (/`[^`]*: \$\{(err|e|error) instanceof Error \? \1\.message : String\(\1\)\}`/.test(line) && !/console\.(log|error|warn)/.test(line) && !/^\s*(`|\/\/|\*)/.test(line)) bad.push(`${f}:${i + 1}`);
    });
  }
  assert.deepEqual(bad, []);
  /* The renders, the short, the passes and Sketch: each names its own sentence. */
  const at = (f: string) => readFileSync(join(src, f), "utf8");
  assert.match(at("film-render.ts"), /if \(err instanceof EncodeError\) return void \(await fail\(plainWhy\(err, RENDER_FAILED, `video render \$\{renderId\}`\)\)\);/);
  assert.match(at("film-render.ts"), /: plainWhy\(err, RENDER_FAILED, `video render \$\{renderId\}`\)\);/);
  assert.match(at("render-job.ts"), /if \(err instanceof EncodeError\) return void \(await fail\(plainWhy\(err, RENDER_FAILED, `render \$\{renderId\}`\)\)\);/);
  assert.match(at("render-job.ts"), /: plainWhy\(err, RENDER_FAILED, `render \$\{renderId\}`\),/);
  assert.match(at("short-render.ts"), /await fail\(plainWhy\(err, SHORT_FAILED, "short render"\)\);/);
  assert.match(at("pass-jobs.ts"), /plainWhy\(err, "Couldn't place the reactions\. Try again\.", "reactions pass"\),/);
  assert.match(at("pass-jobs.ts"), /plainWhy\(err, "Couldn't draft the acts\. Try again\.", "acts pass"\),/);
  assert.match(at("film-drawings.ts"), /out = \{ why: plainWhy\(e, SKETCH_UNREACHED, "Sketch"\), model: "" \};/);
});

test("three routes that answered with the machine's own words answer with a sentence: speech not heard, a voice not made, an upload that wouldn't close", () => {
  assert.deepEqual(
    [HEARD_FAILED, VOICE_FAILED, UPLOAD_FAILED],
    ["I didn’t catch that. Try saying it again.", "Couldn’t make that voice. Try again; if it happens twice, it’s ours to fix.", "Couldn’t finish the upload. Try it again; nothing you already sent is lost."],
  );
  for (const ours of [HEARD_FAILED, VOICE_FAILED, UPLOAD_FAILED]) assert.equal(isSentence(ours), true, ours);
  const index = readFileSync(join(import.meta.dirname, "..", "src", "index.ts"), "utf8");
  assert.match(index, /return c\.json\(\{ error: plainWhy\(err, HEARD_FAILED, "heard"\) \}, 502\);/);
  assert.match(index, /return c\.json\(\{ error: plainWhy\(err, VOICE_FAILED, "voice"\) \}, 502\);/);
  assert.match(index, /if \(!done\.ok\) return c\.json\(\{ error: plainWhy\(done\.error, UPLOAD_FAILED, "upload complete, direct"\) \}, 400\);/);
  assert.match(index, /return c\.json\(\{ error: plainWhy\(err, UPLOAD_FAILED, "upload complete"\) \}, 400\);/);
  /* No route answers with an error's own message, bare. */
  const bare = index.split("\n").map((line, i) => ({ line, i })).filter((x) => /c\.json\(\{ error: (err|e|error) instanceof Error \? \1\.message/.test(x.line) || /c\.json\(\{ error: done\.error \}/.test(x.line));
  assert.deepEqual(bare.map((x) => x.i + 1), []);
  /* What storage and the speech machines have actually said is replaced; what we throw as a sentence is kept. */
  const was = console.log;
  console.log = () => {};
  try {
    assert.equal(plainWhy("storage credentials are not configured", UPLOAD_FAILED, "t"), UPLOAD_FAILED);
    assert.equal(plainWhy("completion failed (400)", UPLOAD_FAILED, "t"), UPLOAD_FAILED);
    assert.equal(plainWhy(new Error("InvalidPart: <Code>InvalidPart</Code>"), UPLOAD_FAILED, "t"), UPLOAD_FAILED);
    assert.equal(plainWhy(new Error("5007: No such model @cf/whisper"), HEARD_FAILED, "t"), HEARD_FAILED);
    assert.equal(plainWhy(new Error("That recording is too long to listen to in one go."), HEARD_FAILED, "t"), "That recording is too long to listen to in one go.");
  } finally {
    console.log = was;
  }
});

test("ACCEPTANCE: a failed job's row keeps the machine's words and the page shows a sentence", () => {
  assert.equal(JOB_AGAIN, "Try again; if it happens twice, it’s ours to fix.");
  /* Ours, then a machine talking: ours, and what to do. */
  assert.equal(shownWhy("Couldn't read that video: spawn /opt/venv/bin/python ENOENT", "x"), `Couldn't read that video. ${JOB_AGAIN}`);
  assert.equal(shownWhy("That didn't finish: TypeError: Cannot read properties of undefined (reading 'cuts')", "x"), `That didn't finish. ${JOB_AGAIN}`);
  assert.equal(shownWhy("Couldn't work out what to keep: D1_ERROR: no such column: own_sound", "x"), `Couldn't work out what to keep. ${JOB_AGAIN}`);
  assert.equal(shownWhy('That didn\'t finish: {"error":"internal error; reference = 4f2c9d0a8b7e6f51"}', "x"), `That didn't finish. ${JOB_AGAIN}`);
  /* Ours, then a sentence: both, as stored. */
  const busy = "Couldn't read that video: Failed to start container: Maximum number of running container instances exceeded. Try again later.";
  assert.equal(shownWhy(busy, "x"), busy);
  assert.equal(shownWhy("Couldn't work out what to keep: The model didn't answer in time.", "x"), "Couldn't work out what to keep: The model didn't answer in time.");
  /* A sentence alone is shown; nothing, or a machine alone, is the fallback. */
  assert.equal(shownWhy("That video is longer than your plan reads in one go.", "x"), "That video is longer than your plan reads in one go.");
  for (const none of [null, undefined, "", "   ", "fetch failed", "ENOENT", "spawn ffmpeg ENOENT: no such file", "x".repeat(400)]) assert.equal(shownWhy(none, "Fallback."), "Fallback.", String(none));
  /* Ours has to read as ours: a machine's own "name: message" isn't split into a sentence. */
  assert.equal(shownWhy("TypeError: Cannot read properties of undefined", "Fallback."), "Fallback.");
  assert.equal(shownWhy("Range Error: Something went past the end", "Fallback."), "Fallback.");
  assert.equal(shownWhy("D1_ERROR: no such column: x", "Fallback."), "Fallback.");
  /* Very long, even if it reads: ours alone. */
  assert.equal(shownWhy("Couldn't read that video: " + "It went on and on. ".repeat(20), "x"), `Couldn't read that video. ${JOB_AGAIN}`);
  /* Where it is used: the cut page, the video's page, the room's finished list, and the jobs the client polls. */
  const at = (f: string) => readFileSync(join(import.meta.dirname, "..", "src", f), "utf8");
  assert.match(at("ui/pages/cut.ts"), /\$\{esc\(shownWhy\(d\.job!\.error, "That didn't finish\."\)\)\}/);
  assert.match(at("ui/pages/source.ts"), /\$\{esc\(shownWhy\(job\?\.error, "Failed"\)\)\}/);
  assert.match(at("index.ts"), /return \{ text: shownWhy\(j\.error, `Couldn't finish \$\{what\}\.`\),/);
  assert.match(at("index.ts"), /return c\.json\(\{ jobs: jobs\.map\(\(j\) => \(j\.error \? \{ \.\.\.j, error: shownWhy\(j\.error, "That didn’t finish\."\) \} : j\)\) \}\);/);
  /* And the stored text is still the machine's, for the code that reads it. */
  assert.match(at("ingest.ts"), /await failJob\(env\.DB, job\.id, `Couldn't read that video: \$\{message\}`\);/);
});
