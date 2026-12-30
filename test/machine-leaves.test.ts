/**
 * A MACHINE THAT IS ASKED TO STOP, STOPS (container/leave.mjs).
 *
 * As the first process in its machine, a program that doesn't answer the ask
 * goes on running for up to fifteen minutes. Here it isn't the first, and one
 * that doesn't answer is ended by the signal: so what is checked is that it
 * left by itself, with a 0, and not that it is gone.
 */
import { after, test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { EventEmitter } from "node:events";
import { readFileSync } from "node:fs";
import { join } from "node:path";
// @ts-expect-error the container is plain JavaScript
import { busy, FORGOTTEN_MS } from "../container/leave.mjs";

const box = join(import.meta.dirname, "..", "container");

/* Asked to go, it looks again every so often until it can. */
after(() => void setTimeout(() => process.exit(), 300));

test("asked to stop with nothing on, the machine's program leaves at once", async () => {
  const port = 20000 + (process.pid % 20000), p = spawn(process.execPath, [join(box, "render.mjs")], { env: { ...process.env, PORT: String(port) }, stdio: "ignore" });
  try {
    for (let k = 0; ; k++) { try { await (await fetch(`http://127.0.0.1:${port}/nothing`)).arrayBuffer(); break; } catch (e) { if (k > 100) throw e; await new Promise((r) => setTimeout(r, 100)); } }
    const left = new Promise((r) => p.on("exit", (code, signal) => r([code, signal])));
    const from = Date.now();
    p.kill("SIGTERM");
    assert.deepEqual(await left, [0, null]);
    assert.ok(Date.now() - from < 5000);
  } finally { p.kill("SIGKILL"); }
});

test("it stays for a request being answered, and for a film somebody is still asking after", () => {
  const now = 1e9;
  assert.equal(busy({ open: 1, films: 0, askedAt: 0, now }), true);
  assert.equal(busy({ open: 0, films: 1, askedAt: now - 12_000, now }), true);
  assert.equal(busy({ open: 0, films: 1, askedAt: now - FORGOTTEN_MS, now }), false);
  assert.equal(busy({ open: 0, films: 0, askedAt: now, now }), false);
});

test("asked in the middle of an answer, it finishes the answer and then goes", async () => {
  // @ts-expect-error the container is plain JavaScript
  const { leaveWhenAsked } = await import("../container/leave.mjs");
  const server = new EventEmitter(), res = new EventEmitter();
  let left = 0;
  const before = process.listeners("SIGTERM");
  leaveWhenAsked(server, () => 0, () => { left += 1; }, 20);
  const mine = process.listeners("SIGTERM").filter((f) => !before.includes(f));
  assert.equal(mine.length, 1);
  server.emit("request", {}, res);
  (mine[0] as () => void)();
  await new Promise((r) => setTimeout(r, 80));
  assert.equal(left, 0);
  res.emit("close");
  assert.ok(left > 0);
});

test("every file the machine's program is made of is in the machine", () => {
  const docker = readFileSync(join(box, "Dockerfile"), "utf8"), seen = new Set<string>();
  const walk = (f: string) => { if (seen.has(f)) return; seen.add(f); for (const m of readFileSync(join(box, f), "utf8").matchAll(/from "\.\/([\w-]+\.mjs)"/g)) walk(m[1]); };
  walk("render.mjs");
  for (const f of seen) assert.match(docker, new RegExp(`^COPY ${f.replace(".", "\\.")} \\.$`, "m"), f);
});
