/**
 * A machine that is only out of reach for a moment, and music that doesn't
 * stop the machine answering. Both from 1 Jan 2027, when a finished video
 * failed at its last step with "The encoder stopped answering (500)".
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { encode, EncodeError, encoderFor, OUT_OF_REACH_MS, whenThereIsOne } from "../src/encode.ts";
import { scoreEngine } from "../src/scene-score.ts";
// @ts-expect-error the container's own code has no types
import { makeAll } from "../container/music.mjs";

const NONE = "There is no Container instance available at this time.\nThis is likely because you have reached your max concurrent instance count", nap = async (): Promise<void> => undefined;
const status = (o: object): Response => new Response(JSON.stringify({ stage: "cutting", pct: 10, done: 1, total: 2, error: null, ready: false, ...o }));
/** An encoder that answers each kind of ask from a list, the last one for good. */
const script = (o: { start?: Array<() => Response>; status: Array<() => Response> }) => {
  const asked = { start: 0, status: 0 };
  return { asked, fetch: async (u: string): Promise<Response> => {
    const k = u.includes("/status") ? "status" : u.endsWith("/render") ? "start" : null;
    if (!k) return new Response("mp4");
    const from = k === "start" ? o.start ?? [() => new Response(JSON.stringify({ id: `r${asked.start + 1}` }), { status: 202 })] : o.status, n = asked[k]++;
    return from[Math.min(n, from.length - 1)]();
  } };
};

test("no machine to be had is waited out, for work and for anything else asked of one", async () => {
  const e = script({ start: [() => new Response(NONE, { status: 503 }), () => { throw new Error("Failed to start container: try again"); }, () => { throw new Error("Durable Object reset because its code was updated."); }, () => new Response(JSON.stringify({ id: "r" }), { status: 202 })], status: [() => status({ ready: true })] });
  assert.equal(await (await encode(e, {}, { deadlineMs: 60_000, sleep: nap })).text(), "mp4");
  assert.equal(e.asked.start, 4);
  /* Everything that asks a machine for anything goes through this one. */
  let n = 0;
  const was = globalThis.setTimeout;
  globalThis.setTimeout = ((f: () => void) => was(f, 0)) as never;
  try {
    const machine = encoderFor({ RENDER: { idFromName: (x: string) => x as never, get: () => ({ fetch: async () => (n++ ? new Response("there") : new Response(NONE, { status: 503 })) }) } }, "x")!;
    assert.equal(await (await machine.fetch("http://container/loud", { method: "POST", body: "{}" })).text(), "there");
  } finally { globalThis.setTimeout = was; }
  assert.equal(n, 2);
});

test("what was begun is never begun twice by it, a real refusal comes straight back with its words, and it isn't waited on for ever", async () => {
  let n = 0;
  const ask = (r: () => Response) => whenThereIsOne(async () => { n++; return r(); }, nap);
  const bad = await ask(() => new Response("no such file", { status: 500 }));
  assert.deepEqual([bad.status, await bad.text(), n], [500, "no such file", 1]);
  n = 0;
  await ask(() => new Response("Container suddenly disconnected, try again", { status: 500 }));
  assert.equal(n, 1, "it may have been begun");
  n = 0;
  assert.equal((await ask(() => new Response(NONE, { status: 503 }))).status, 503);
  assert.equal(n, OUT_OF_REACH_MS.length + 1);
});

test("a dropped line in the middle is asked again; a machine that was lost has its work begun again; one that never answers is said so", async () => {
  const lost = () => new Response("Container suddenly disconnected, try again", { status: 500 }), gone = () => new Response("", { status: 404 });
  const a = script({ status: [() => status({}), lost, () => { throw new Error("Network connection lost."); }, () => status({ ready: true })] });
  await encode(a, {}, { deadlineMs: 60_000, sleep: nap });
  assert.deepEqual(a.asked, { start: 1, status: 4 });
  const b = script({ status: [lost, gone, () => status({ ready: true })] });
  await encode(b, {}, { deadlineMs: 60_000, sleep: nap });
  assert.equal(b.asked.start, 2);
  const c = script({ status: [gone] });
  await assert.rejects(encode(c, null, { deadlineMs: 60_000, sleep: nap, resume: "r9" }), /restarted/);
  assert.equal(c.asked.start, 0, "one it took on can't be begun again from here");
  const d = script({ status: [lost] });
  await assert.rejects(encode(d, {}, { deadlineMs: 60_000, sleep: nap }), (e: Error) => e instanceof EncodeError && /stopped answering/.test(e.message));
  /* And stopping it stops it, with the line down or not. */
  await assert.rejects(encode(script({ status: [lost] }), {}, { deadlineMs: 60_000, sleep: nap, cancelled: async () => true }), /You stopped this/);
});

test("the music is made off the thread that answers, and is the same samples the page plays", async () => {
  const score = { dur: 24, chords: [{ at: 0, notes: [45, 52, 57], open: 0.5 }], events: [], levels: [[0, 1]] } as never, dir = mkdtempSync(`${tmpdir()}/music-`), engine = scoreEngine.toString();
  let last = performance.now(), held = 0;
  const tick = setInterval(() => { const t = performance.now(); held = Math.max(held, t - last); last = t; }, 5);
  const t0 = performance.now();
  await makeAll([1, 2, 3].map((k) => ({ engine, score, hz: 48000, path: `${dir}/${k}.f32` })), 2);
  const took = performance.now() - t0;
  clearInterval(tick);
  assert.ok(held < took / 3, `held for ${Math.round(held)} of ${Math.round(took)} ms`);
  const [l, r] = scoreEngine().make(score, 48000), b = readFileSync(`${dir}/3.f32`), got = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
  assert.equal(got.length, l.length * 2);
  assert.ok(got.some((x) => Math.abs(x) > 0.01), "it can be heard");
  for (let i = 0; i < l.length; i += 997) assert.deepEqual([got[i * 2], got[i * 2 + 1]], [l[i], r[i]]);
  await assert.rejects(makeAll([{ engine: "function(){ throw new Error('bad') }", score, hz: 48000, path: `${dir}/x` }]), /the music couldn't be made: bad/);
});

test("the same work has the same name whatever its links are signed with, and other work another", async () => {
  const keys: string[] = [], e = { fetch: async (u: string, init?: RequestInit) => { if (u.endsWith("/render")) { keys.push((JSON.parse(String(init!.body)) as { key: string }).key); return new Response(JSON.stringify({ id: "r" }), { status: 202 }); } return u.includes("/status") ? status({ ready: true }) : new Response("mp4"); } };
  for (const url of ["https://x/a.mp4?X-Amz-Date=1&X-Amz-Signature=aa", "https://x/a.mp4?X-Amz-Date=2&X-Amz-Signature=bb", "https://x/b.mp4?X-Amz-Date=1"]) await encode(e, { cuts: [{ url, t: 1 }] }, { deadlineMs: 60_000, sleep: nap });
  assert.equal(keys[0], keys[1]);
  assert.notEqual(keys[0], keys[2]);
  const box = readFileSync("container/render.mjs", "utf8");
  assert.ok(box.includes("j.key === plan.key && !j.error && !j.stopped"), "the machine tells the second about the first");
});

test("a machine that takes more than a minute to begin with is asked again, and not for ever", async () => {
  const late = () => { throw Object.assign(new Error("The operation was aborted due to timeout"), { name: "TimeoutError" }); }, ok = () => new Response(JSON.stringify({ id: "r" }), { status: 202 });
  const a = script({ start: [late, late, ok], status: [() => status({ ready: true })] });
  await encode(a, {}, { deadlineMs: 60_000, sleep: nap });
  assert.equal(a.asked.start, 3);
  const b = script({ start: [late], status: [] });
  await assert.rejects(encode(b, {}, { deadlineMs: 60_000, sleep: nap }), /timeout/);
  assert.equal(b.asked.start, 3);
});
