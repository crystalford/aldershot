/**
 * LONG FILMS (the launch list's "render ten- and twenty-minute films"). A
 * queue job gets fifteen minutes of wall clock, and the film's render waited
 * up to twenty-five inside one: a render past fifteen was cut off with its
 * job, retried, and started again from nothing. Now a job that has waited
 * its share hands the render on to a new job, which waits on the same render
 * on the same encoder, and the deadline counts from when the render began.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { encode, EncodeError, StillEncoding } from "../src/encode.ts";
import { FILM_RENDER_DEADLINE_MS, HAND_OFF_MS } from "../src/film-render.ts";

const here = dirname(fileURLToPath(import.meta.url));
const src = (f: string) => readFileSync(join(here, "..", f), "utf8");

const going = { stage: "cutting", pct: 40, done: 4, total: 49, error: null, ready: false };
function encoder(statuses: Array<Record<string, unknown>>) {
  const calls: string[] = [];
  let i = 0;
  return {
    calls,
    fetch: async (url: string, init?: RequestInit) => {
      calls.push(`${init?.method ?? "GET"} ${new URL(url).pathname}${new URL(url).search}`);
      if (url.endsWith("/render") && init?.method === "POST") return new Response(JSON.stringify({ id: "r1" }));
      if (url.includes("/render/status")) return new Response(JSON.stringify(statuses[Math.min(i++, statuses.length - 1)]));
      return new Response("MP4", { headers: { "content-type": "video/mp4" } });
    },
  };
}
const clock = () => { let t = 0; return { now: () => t, sleep: async (ms: number) => { t += ms; } }; };

test("a job that has waited its share hands the render on, with the encoder's id for it", async () => {
  const enc = encoder([going]);
  const c = clock();
  const err = await encode(enc, { cuts: [] }, { deadlineMs: FILM_RENDER_DEADLINE_MS, handOffMs: HAND_OFF_MS, ...c }).catch((e) => e);
  assert.ok(err instanceof StillEncoding);
  assert.equal(err.id, "r1");
  assert.ok(c.now() > HAND_OFF_MS && c.now() < 15 * 60 * 1000, "handed on inside the queue's fifteen minutes");
  assert.equal(enc.calls.filter((x) => x === "POST /render").length, 1);
});

test("the job that takes it on waits on the same render, never starts it again, and collects it", async () => {
  const enc = encoder([going, { ...going, pct: 100, ready: true }]);
  const res = await encode(enc, null, { deadlineMs: FILM_RENDER_DEADLINE_MS, handOffMs: HAND_OFF_MS, resume: "r1", since: 0, ...clock() });
  assert.equal(await res.text(), "MP4");
  assert.equal(enc.calls.some((x) => x === "POST /render"), false, "not started again");
  assert.ok(enc.calls.every((x) => x === "POST /render" || x.includes("id=r1")), "asks about r1");
});

test("the deadline counts from when the render began, across every job that waited on it", async () => {
  const c = clock();
  const began = -(FILM_RENDER_DEADLINE_MS - 5_000);
  const err = await encode(encoder([going]), null, { deadlineMs: FILM_RENDER_DEADLINE_MS, handOffMs: HAND_OFF_MS, resume: "r1", since: began, ...c }).catch((e) => e);
  assert.ok(err instanceof EncodeError, "out of time, not handed on again");
  assert.ok(c.now() < 60_000);
});

test("the film's job sends a render still going on to a new job, which takes it up where it is", () => {
  const queue = src("src/queue.ts");
  assert.match(queue, /if \(on\) return void \(await dispatch\(env, \{ waitUntil: \(\) => undefined \}, \{ \.\.\.msg, encodeId: on\.encodeId, since: on\.since \}\)\);/);
  assert.match(queue, /\.\.\.\(msg\.encodeId \? \{ encodeId: msg\.encodeId, since: msg\.since \} : \{\}\)/);
  const film = src("src/film-render.ts");
  assert.match(film, /if \(opts\.encodeId\) \{[\s\S]{0,400}const res = await encode\(encoder, null, \{ \.\.\.waiting, resume: opts\.encodeId \}\);/);
  assert.match(film, /if \(err instanceof StillEncoding\) return \{ encodeId: err\.id, since \};/);
  assert.match(film, /const res = await encode\(encoder, withUrls, waiting\);/);
  assert.ok(HAND_OFF_MS < 15 * 60 * 1000 - 2 * 60 * 1000, "room to collect the file inside the queue's limit");
});

test("the look is finished in YUV: the shadows' blue through a mask of how dark each pixel is, and grain on brightness only", async () => {
  const { housePlan, HOUSE_SHADOWS, HOUSE_GRAIN } = await import("../src/house.ts");
  const plan = housePlan([], { music: false, font: "X" });
  assert.deepEqual([plan.shadows, plan.grain], [{ ...HOUSE_SHADOWS }, HOUSE_GRAIN], "the encoder is sent both");
  const enc = src("container/render.mjs");
  assert.match(enc, /`\[gb\]lutyuv=u=val\+\$\{tintU\}:v=val\+\$\{tintV\}\[gt\]`/, "the tint, in the colour-difference planes");
  assert.match(enc, /`\[gc\]lutyuv=y='clip\(255-val\*\$\{below\},0,255\)':u=128:v=128,extractplanes=y,format=gray,split=3\[m1\]\[m2\]\[m3\]`/, "the mask, quoted so its commas stay in it");
  assert.match(enc, /`\[ga\]\[gt\]\[gm\]maskedmerge\$\{grainS \? `,noise=c0s=\$\{grainS\}:c0f=t\+u` : ""\},format=yuv420p\[v\]`/);
  assert.doesNotMatch(enc, /colorbalance=/, "nothing in the encoder goes through RGB for the grade");
});
