/**
 * The site's own error log (src/site-errors.ts): every error that reaches
 * the site's code, grouped by what it was and counted, with nobody's address
 * or token in it, and the owner's view of the last week.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { fakeD1, schema } from "./helpers/fake-d1.ts";
import { fingerprint, keepError, MESSAGE_MAX, PAGE_REPORTS_MOST, pageReport, recentErrors, routeOf, scrub, shapeOf } from "../src/site-errors.ts";
import { failJob } from "../src/jobs.ts";
import { renderSite, ERRORS_HEAD, ERRORS_NONE } from "../src/ui/pages/settings.ts";
import { CLIENT_JS } from "../src/ui/client.ts";

const here = dirname(fileURLToPath(import.meta.url));
const src = (f: string) => readFileSync(join(here, "..", f), "utf8");
const db = () => {
  const d = new DatabaseSync(":memory:");
  schema(d);
  return d;
};

test("nobody's address, token or key is kept: only what went wrong", () => {
  assert.equal(scrub("no account for someone@example.com"), "no account for <email>");
  assert.equal(scrub("GET https://x.r2.dev/a.mp4?X-Amz-Signature=abc123&X-Amz-Date=1 failed"), "GET https://x.r2.dev/a.mp4?X-Amz-Signature=<hidden>&X-Amz-Date=<hidden> failed");
  assert.equal(scrub("/auth/verify?token=deadbeef"), "/auth/verify?token=<hidden>");
  assert.equal(scrub("Stripe said no to sk_live_abcdefgh1234"), "Stripe said no to <key>");
  assert.equal(scrub(`bearer ${"x".repeat(48)}`), "bearer <long>");
});

test("one mistake made many times is one row: ids, numbers and references don't make a new one", () => {
  assert.equal(shapeOf("Error: internal error; reference = enfg6orj8825ljahfsbm3v3q"), "Error: internal error; reference = <ref>");
  assert.equal(fingerprint("job film-render", "render 01MAA10Z27Q3TBR04T4PXPCT41 stopped at 41%"), fingerprint("job film-render", "render 01MBC22Y99R7XYZ04T4QXPDT42 stopped at 87%"));
  assert.notEqual(fingerprint("job film-render", "stopped"), fingerprint("job film-fill", "stopped"), "the same words somewhere else are another mistake");
  assert.notEqual(fingerprint("job a", "the file is gone"), fingerprint("job a", "the file is too big"));
  assert.equal(routeOf("/p/01MAA10Z27Q3TBR04T4PXPCT41/film/shot?at=s1:0"), "/p/:id/film/shot");
  assert.equal(routeOf("/media/u/01MAA10Z27Q3TBR04T4PXPCT41/films/x.jpg"), "/media/u/…");
});

test("kept, counted, newest first; the first time is remembered; a missing table breaks nothing", async () => {
  const d = db();
  const D = fakeD1(d) as unknown as D1Database;
  await keepError(D, { where: "GET /p/:id/film", message: "TypeError: x is undefined", stack: "at a (src/x.ts:1)", path: "/p/01MAA10Z27Q3TBR04T4PXPCT41/film?scene=2" }, 1_000);
  await keepError(D, { where: "GET /p/:id/film", message: "TypeError: x is undefined", userId: "u2" }, 5_000);
  await keepError(D, { where: "job film-fill", message: "the file was not there ".repeat(40) }, 3_000);
  const rows = await recentErrors(D, 7, 25, 10_000);
  assert.deepEqual(rows.map((r) => [r.where, r.count, r.firstAt, r.lastAt]), [["GET /p/:id/film", 2, 1_000, 5_000], ["job film-fill", 1, 3_000, 3_000]]);
  assert.equal(rows[0].stack, "at a (src/x.ts:1)", "a later one without a stack keeps the stack it had");
  assert.equal(rows[0].path, "/p/:id/film", "the place, never the address");
  assert.equal(rows[1].message.length, MESSAGE_MAX);
  assert.deepEqual(await recentErrors(D, 7, 25, 10_000 + 8 * 86_400_000), [], "a week on, gone from the view");
  const bare = new DatabaseSync(":memory:");
  await keepError(fakeD1(bare) as unknown as D1Database, { where: "x", message: "y" });
});

test("every failed job is in it, by its type, however the job failed", async () => {
  const d = db();
  d.prepare("INSERT INTO v2_users (id, email, created_at) VALUES ('u1', 'a@b.c', 1)").run();
  d.prepare("INSERT INTO jobs (id, user_id, type, state, created_at) VALUES ('j1', 'u1', 'film-render', 'running', 1)").run();
  const D = fakeD1(d) as unknown as D1Database;
  await failJob(D, "j1", "The encoder stopped answering.");
  const [r] = await recentErrors(D);
  assert.deepEqual([r.where, r.message, r.count], ["job film-render", "The encoder stopped answering.", 1]);
  assert.equal((d.prepare("SELECT user_id FROM site_errors").get() as { user_id: string }).user_id, "u1");
});

test("a request that threw, a job thrown out to the queue, and one the dead-letter queue gave up on are kept too", () => {
  const index = src("src/index.ts");
  assert.match(index, /const kept = keepError\(c\.env\.DB, \{ where: `\$\{c\.req\.method\} \$\{routeOf\(path\)\}`, message: err instanceof Error \? `\$\{err\.name\}: \$\{err\.message\}` : String\(err\), stack: err instanceof Error \? err\.stack \?\? null : null, path \}\);\s*try \{\s*c\.executionCtx\.waitUntil\(kept\);/);
  const queue = src("src/queue.ts");
  assert.match(queue, /const reason = err instanceof Error \? err\.message : String\(err\);\s*\/\*[^*]*\*\/\s*await keepError\(env\.DB, \{ where: `job \$\{message\.body\?\.type \?\? "unknown"\}`/);
  assert.match(queue, /await keepError\(env\.DB, \{ where: `dead-letter \$\{message\.body\.type\}`, message: "exhausted its retries"/);
  assert.match(src("src/erase.ts"), /UPDATE site_errors SET user_id = NULL WHERE user_id = \?1/, "an account closed takes its name off them");
});

test("a page's report: its words and where, never more than so much, a few an hour from anyone", () => {
  assert.deepEqual(pageReport({ message: "x is not a function", source: "https://aldershot.io/app.js", line: 120, stack: "at y", path: "/p/1/film" }), { message: "x is not a function (/app.js:120)", stack: "at y", path: "/p/1/film" });
  assert.equal(pageReport({ message: "", path: "/" }), null);
  assert.equal(pageReport({ message: "x", path: "https://elsewhere/" }), null, "a path, not an address");
  assert.equal(pageReport("x"), null);
  assert.equal(pageReport({ message: "ResizeObserver loop completed with undelivered notifications.", path: "/p/1/cut" }), null, "a browser settling its layout is not a mistake");
  assert.equal(pageReport({ message: "boom", source: "https://aldershot.io/p/01MAA10Z27Q3TBR04T4PXPCT41/cut?view=rules", line: 0, path: "/p/1/cut" })!.message, "boom (/p/:id/cut:0)", "the page it came from, without its query");
  const index = src("src/index.ts");
  assert.match(index, /app\.post\("\/api\/page-error", async \(c\) => \{\s*await ensureV2Schema\(c\.env\.DB\);\s*const user = await requireUser\(c\);\s*const gate = await rateLimit\(c\.env\.DB, `page-error:\$\{user\.id\}`, LIMITS\.pageError\);/);
  /* The page sends them: errors and promises nobody waited on, five at most, never "Script error.". */
  assert.ok(CLIENT_JS.includes(`if (sent >= ${PAGE_REPORTS_MOST} || !message || message === "Script error." || String(message).indexOf("ResizeObserver loop") === 0) return;`));
  assert.ok(CLIENT_JS.includes('window.addEventListener("error", (e) => report(e.message, e.filename, e.lineno, e.error && e.error.stack));'));
  assert.ok(CLIENT_JS.includes('window.addEventListener("unhandledrejection"'));
  assert.ok(CLIENT_JS.includes('navigator.sendBeacon("/api/page-error", body)'));
});

test("the owner sees them on the page for running the site; nobody else does", () => {
  const base = { email: "o@x.y", plan: "free", meters: [], limit: { usd: 0, chargedUsd: 0 }, billingReady: false, trash: [] } as never;
  const owner = renderSite({ ...(base as object), errors: [{ fingerprint: "f", where: "job film-render", message: "The encoder stopped answering.", stack: "at x", path: null, count: 3, firstAt: Date.now() - 7_200_000, lastAt: Date.now() - 120_000 }] } as never);
  assert.ok(owner.includes(ERRORS_HEAD));
  assert.match(owner, /<summary[^>]*>[\s\S]*job film-render[\s\S]*The encoder stopped answering\.[\s\S]*3 times, 2 min ago/);
  assert.ok(renderSite({ ...(base as object), errors: [] } as never).includes(ERRORS_NONE));
  assert.ok(!renderSite({ ...(base as object), errors: null } as never).includes(ERRORS_HEAD));
  assert.equal(src("src/index.ts").split("recentErrors(c.env.DB)").length - 1, 1, "read for one page, which answers not found to anybody else (test/settings-cut-pass.test.ts)");
});
