/**
 * ONE PERSON'S RECORDINGS, ONE MACHINE.
 *
 * Forty-three lines added to a film at once asked for forty-three machines,
 * 30 Dec 2026, and there are sixteen: nothing else on the site could be
 * exported, checked or looked at until they were done.
 */
import { after, test } from "node:test";
import assert from "node:assert/strict";
import { chmodSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { alignTake } from "../src/align-source.ts";
import type { Env } from "../src/env.ts";

/* The model's stand-in stays up for as long as the machine would. What was found is already reported by then, and a break below was seen to fail. */
after(() => void setTimeout(() => process.exit(), 300));

test("every recording of one person is lined up on one machine, and somebody else's on another", async () => {
  const asked: string[] = [];
  const env = {
    MEDIA: { head: async () => ({}) }, MEDIA_PUBLIC_BASE: "https://m.test",
    RENDER: { idFromName: (n: string) => n, get: (n: string) => ({ fetch: async () => { asked.push(n); return Response.json({ results: [{ ok: true, timings: [[0.1, 0.4, 0.9]] }] }); } }) },
  } as unknown as Env;
  for (const key of ["a.mp4", "b.mp4", "c.mp4"]) assert.equal((await alignTake(env, key, ["hello"], "ann"))[0].endMs, 400);
  await alignTake(env, "d.mp4", ["hello"], "bob");
  assert.equal(new Set(asked.slice(0, 3)).size, 1);
  assert.notEqual(asked[3], asked[0]);
});

test("the machine lines up several recordings at once, each read to its end", async () => {
  /* Stand-ins for ffmpeg and the model, both slow: the file is made after a while, and read after another. */
  const dir = mkdtempSync(join(tmpdir(), "takes-")), ff = join(dir, "ffmpeg"), py = join(dir, "py.cjs");
  writeFileSync(ff, `#!${process.execPath}
const fs = require("fs"), a = process.argv, out = a[a.length - 1], n = Number(/(\\d+)\\.mp4/.exec(a[a.indexOf("-i") + 1])[1]), b = Buffer.alloc(44 + 3200 * n);
b.write("RIFF", 0); b.write("WAVE", 8); b.writeUInt16LE(1, 22); b.writeUInt32LE(16000, 24); b.writeUInt16LE(16, 34);
fs.appendFileSync(${JSON.stringify(join(dir, "made"))}, n + " ");
const fd = fs.openSync(out, "w"); fs.writeSync(fd, b.subarray(0, 50));
setTimeout(() => { fs.writeSync(fd, b.subarray(50)); fs.closeSync(fd); }, 90 * n);
`);
  writeFileSync(py, `require("readline").createInterface({ input: process.stdin }).on("line", (l) => { const j = JSON.parse(l), size = require("fs").statSync(j.wav).size; setTimeout(() => console.log(JSON.stringify({ ok: true, size })), 25); });`);
  chmodSync(ff, 0o755);
  process.env.PATH = `${dir}${delimiter}${process.env.PATH}`;
  process.env.ALIGN_PYTHON = process.execPath;
  process.env.ALIGN_SCRIPT = py;
  // @ts-expect-error the container is plain JavaScript
  const { alignHandler } = await import("../container/align.mjs");
  const ask = (n: number) => new Promise<{ size?: number; error?: string }>((ok) => void alignHandler(
    { url: `https://m.test/${dir}/${n}.mp4`, windows: [{ startMs: 0, endMs: 600000, words: ["x"] }] }, null,
    (_: unknown, __: number, o: { results: Array<{ size?: number; error?: string }> }) => ok(o.results[0]),
    (_: unknown, code: number, o: { error: string }) => ok({ error: `${code} ${o.error}` }),
  ).catch((e: Error) => ok({ error: e.message })));
  /* 3 is asked for twice, the second while the first is still being made. */
  const got = await Promise.all([1, 2, 3, 4, 5, 3].map((n, i) => new Promise((r) => setTimeout(r, i * 40)).then(() => ask(n))));
  assert.deepEqual(got.map((g) => g.size ?? g.error), [1, 2, 3, 4, 5, 3].map((n) => 44 + 3200 * n));
});
