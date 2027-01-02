/**
 * The machines' image is built only when it changes (scripts/deploy-image.mjs).
 * Driven with stand-ins for docker and Cloudflare, as test/ensure-queues.test.ts
 * is, because there is neither here: what matters is which way it goes.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { encoderFor } from "../src/encode.ts";
// @ts-expect-error a script, with no types
import { IMAGES, imageFor, keyOf, pointedAt } from "../scripts/deploy-image.mjs";

const box = (): string => { const d = mkdtempSync(`${tmpdir()}/image-`); cpSync("container", d, { recursive: true }); return d; };
const go = async (o: { there: boolean; running?: string[] | Error }) => {
  const did: string[] = [];
  const r = await imageFor({ dir: "container", account: "acc", ...IMAGES[0], login: async () => { did.push("login"); }, quiet: (...a: [string, string[]]) => { did.push(a[1][0]); return o.there; }, run: (_p: string, a: string[]) => { did.push(a[0] === "build" ? `build${a.includes("ON=base") ? "" : " all of it"}${a.includes("--cache-from") ? ` on ${a[a.indexOf("--cache-from") + 1]}` : ""}` : a[0]); }, running: async () => { if (o.running instanceof Error) throw o.running; return o.running ?? []; } });
  return { did, ...r } as { did: string[]; ref: string; built: boolean };
};

test("the image is called by what is in it: the same files the same name, and any change to any of them another", () => {
  const a = box(), b = box();
  assert.equal(keyOf(a), keyOf(b));
  writeFileSync(`${b}/render.mjs`, `${readFileSync(`${b}/render.mjs`, "utf8")}\n`);
  assert.notEqual(keyOf(a), keyOf(b));
  const c = box();
  renameSync(`${c}/soft.mjs`, `${c}/softer.mjs`);
  assert.notEqual(keyOf(a), keyOf(c));
});

test("one that is there already is used as it is, and one that isn't is built on the one running and pushed, signed in again after the building", async () => {
  const there = await go({ there: true });
  assert.deepEqual([there.did, there.built], [["login", "manifest"], false]);
  assert.match(there.ref, /^registry\.cloudflare\.com\/acc\/aldershot-encoder:c-[0-9a-f]{20}$/);
  const on = "registry.cloudflare.com/acc/aldershot-encoder:c-1";
  assert.deepEqual((await go({ there: false, running: [on] })).did, ["login", "manifest", `build on ${on}`, "login", "push"]);
  assert.deepEqual((await go({ there: false, running: ["registry.cloudflare.com/acc/aldershot-ffmpeg:abc"] })).did, ["login", "manifest", "build", "login", "push"]);
  assert.deepEqual((await go({ there: false, running: new Error("no") })).did, ["login", "manifest", "build", "login", "push"]);
});

test("ACCEPTANCE: each kind of machine is put on its image: only the aligner carries the model, and everything that needs it goes there; a config that isn't as expected is left alone", () => {
  const w = readFileSync("wrangler.jsonc", "utf8"), put = pointedAt(w, "r/light:1", "r/full:1", "r/draws:1"), of = (name: string): string => new RegExp(`"image": "([^"]+)",[^{}]*"name": "${name}"`).exec(put)![1];
  assert.deepEqual(["aldershot-ffmpeg", "aldershot-ffmpeg-audio", "aldershot-aligner", "aldershot-drawing"].map(of), ["r/light:1", "r/light:1", "r/full:1", "r/draws:1"]);
  assert.ok(!put.includes("./container/Dockerfile") && !put.includes("image_vars"));
  assert.throws(() => pointedAt(w.replace('"image": "./container/Dockerfile"', '"image": "other"'), "r", "s"), /found 1 and/);
  const docker = readFileSync("container/Dockerfile", "utf8"), light = docker.slice(0, docker.indexOf("FROM base AS aligns")) + docker.slice(docker.indexOf("FROM ${ON} AS app"));
  assert.ok(!/^[^#\n]*(torch|MMS_FA)/m.test(light), "nothing the light one is built with asks for torch");
  /* What listens for given words is asked of a machine named for it, wherever it is asked from. */
  for (const f of readdirSync("src").filter((x) => x.endsWith(".ts"))) { const t = readFileSync(`src/${f}`, "utf8"); if (/http:\/\/container\/(align|names)"/.test(t)) assert.match(t, /encoderFor\(env, `align-/, f); }
  /* And the one that draws has nothing on it but what it draws with: no model, and nothing of anybody's. */
  assert.deepEqual(readdirSync("drawing").sort(), ["Dockerfile", "browser.mjs", "draw.mjs", "page.js"]);
  const went: string[] = [], ns = (k: string) => ({ idFromName: (x: string) => x as never, get: () => ({ fetch: async () => { went.push(k); return new Response(""); } }) });
  for (const name of ["align-takes-u1", "parts-p-0", "draw-u1-0"]) void encoderFor({ RENDER: ns("encoder"), ALIGN: ns("aligner"), DRAW: ns("draws") }, name)!.fetch("http://container/x");
  assert.deepEqual(went, ["aligner", "encoder", "draws"]);
  /* The deploy goes on without it when it can't be done. */
  assert.match(readFileSync(".github/workflows/deploy.yml", "utf8"), /node scripts\/deploy-image\.mjs \|\| echo/);
});
