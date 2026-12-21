/** The deploy's question to the database: can it be put back (scripts/check-restore.sh). Run here against a stub wrangler. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync, chmodSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = join(import.meta.dirname, "..");
function ask(body: string) {
  const dir = mkdtempSync(join(tmpdir(), "restore-"));
  const stub = join(dir, "wrangler");
  writeFileSync(stub, `#!/usr/bin/env bash\necho "$@" >> "${dir}/calls"\n${body}\n`);
  chmodSync(stub, 0o755);
  const r = spawnSync("bash", [join(root, "scripts/check-restore.sh")], { encoding: "utf8", env: { ...process.env, WRANGLER: stub } });
  return { out: r.stdout + r.stderr, code: r.status, calls: readFileSync(join(dir, "calls"), "utf8").trim().split("\n") };
}

test("it asks for a point a minute old and one 29 days old, only asks, and never prints the answer", () => {
  const r = ask(`echo '{"bookmark":"0000-SECRETISH-0001"}'`);
  assert.equal(r.code, 0);
  assert.match(r.out, /a minute ago: can be restored/);
  assert.match(r.out, /29 days ago: can be restored/);
  assert.doesNotMatch(r.out, /SECRETISH|::warning::/);
  assert.equal(r.calls.length, 2);
  for (const c of r.calls) assert.match(c, /^d1 time-travel info aldershot --timestamp=\d+ --json$/, "reads, never restores");
  const [near, far] = r.calls.map((c) => Number(/timestamp=(\d+)/.exec(c)![1]));
  assert.ok(Math.abs(near - far - (29 * 86400 - 60)) < 10);
});

test("no restore point is a warning, and never stops a deploy", () => {
  for (const body of ["exit 1", "echo 'not json'", `echo '{"bookmark":""}'`]) {
    const r = ask(body);
    assert.equal(r.code, 0, body);
    assert.equal((r.out.match(/::warning::/g) ?? []).length, 2, body);
    assert.doesNotMatch(r.out, /can be restored/);
  }
});

test("the deploy asks before the new code goes out", () => {
  const y = readFileSync(join(root, ".github/workflows/deploy.yml"), "utf8");
  const at = y.indexOf("bash scripts/check-restore.sh");
  assert.ok(at > 0 && at < y.indexOf("npx wrangler deploy\n"));
});
