/**
 * SAVED FROM A PAGE OPENED BEFORE THE CHANGE (decision 105).
 *
 * Acceptance in the person's terms: a chat changes the script while a shot's
 * page or the recorder is open; what is then saved or recorded lands on the
 * line it was for, wherever it is now; a box left as it was puts nothing
 * back; and a script written over an older one says so before it is used.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { changedByChat, movesBack, movesKept, whereNow } from "../src/film-moved.ts";
import { createFilmFromScript, filmNow, getFilmPlan } from "../src/film-store.ts";
import { putBack, scriptsBefore, swapIn } from "../src/film-swap-store.ts";
import { filmPulse } from "../src/film-touched.ts";
import { renderSwap, SINCE_HEAD } from "../src/ui/pages/film-swap.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

const A = "The grass held the soil for ten thousand years.", B = "Then the ploughs came, and the price of wheat went up.", C = "Nobody asked what the roots had been doing.", N = "The banks knew before the farmers did.";
const para = (...p: string[]) => p.join("\n\n");
async function film(script: string) {
  const raw = new DatabaseSync(":memory:");
  realSchema(raw);
  raw.exec("PRAGMA foreign_keys = OFF");
  const db = fakeD1(raw) as unknown as D1Database, id = await createFilmFromScript(db, "u1", { title: "Dust", script });
  const at = async (words: string) => { const n = await filmNow(db, id, (await getFilmPlan(db, id))!); for (const s of n.film.sections) { const i = s.blocks.findIndex((b) => b.sound.text === words); if (i >= 0) return `${s.id}:${i}`; } return null; };
  return { raw, db, id, at };
}

test("ACCEPTANCE: a shot named before the script was changed is found where it is now, through two changes and one put back; a line taken out is nowhere", async () => {
  const f = await film(para("# One", A, B, "# Two", C)), a = (await f.at(A))!, b = (await f.at(B))!, c = (await f.at(C))!;
  assert.equal(await whereNow(f.db, f.id, b), b, "nothing has changed");
  await swapIn(f.db, f.id, para("# One", N, A, B, "# Two", C), "Dust", Date.now() + 50);
  assert.notEqual(await f.at(B), b);
  assert.deepEqual([await whereNow(f.db, f.id, a), await whereNow(f.db, f.id, b), await whereNow(f.db, f.id, c)], [await f.at(A), await f.at(B), c], "a section that stayed whole is where it was");
  const mid = (await f.at(B))!;
  /* A change that left its section alone moved nothing in it. */
  await swapIn(f.db, f.id, para("# One", N, A, B, "# Two", C, "And nobody asked again after that."), "Dust", Date.now() + 70);
  assert.deepEqual([await whereNow(f.db, f.id, b), await whereNow(f.db, f.id, c)], [mid, await f.at(C)]);
  /* B is written another way: still the same line. A is out. */
  const re = "Then the ploughs came, and then the price of wheat went up again.";
  await swapIn(f.db, f.id, para("# One", N, re, "# Two", C), "Dust", Date.now() + 100);
  assert.ok(await f.at(re));
  assert.deepEqual([await whereNow(f.db, f.id, b), await whereNow(f.db, f.id, mid), await whereNow(f.db, f.id, a)], [await f.at(re), await f.at(re), null]);
  /* Put back: a page from the change that was undone finds its line in the film there was. */
  const late = (await f.at(re))!;
  assert.ok(await putBack(f.db, f.id, (await scriptsBefore(f.db, f.id))[0].id, Date.now() + 150));
  assert.deepEqual([await whereNow(f.db, f.id, late), await whereNow(f.db, f.id, b)], [await f.at(B), await f.at(B)]);
  /* What it doesn't know is given back as it came, for whoever asked to refuse. */
  assert.deepEqual([await whereNow(f.db, f.id, "s99:0"), await whereNow(f.db, f.id, "nonsense"), await whereNow(f.db, "another", b)], ["s99:0", "nonsense", b]);
  assert.deepEqual([movesKept([{ from: "s1:0", to: "s1:0", how: "same" }, { from: "s1:1", to: "s4:2", how: "reworded" }]), movesBack('[["s1:1","s4:2"]]'), movesBack(null), movesBack("{broken")], ['[["s1:1","s4:2"]]', '[["s4:2","s1:1"]]', "[]", "[]"]);
});

test("anything done to a film changes its pulse, a rule switched off and a clip taken away included, and another film's doesn't", async () => {
  const f = await film(para("# One", A, B)), seen = new Set([await filmPulse(f.db, f.id)]);
  const changed = async (what: string) => { const p = await filmPulse(f.db, f.id); assert.ok(!seen.has(p), what); seen.add(p); };
  f.raw.prepare(`INSERT INTO film_rules (id, project_id, rule, active, created_at) VALUES ('r1', ?, '{"kind":"drop","section":"s1","text":"x"}', 1, 9000000000000)`).run(f.id);
  await changed("a rule");
  f.raw.prepare("UPDATE film_rules SET active = 0 WHERE id = 'r1'").run();
  await changed("switched off");
  f.raw.prepare("INSERT INTO film_clips (id, project_id, section, block, r2_key, mime, off, created_at) VALUES ('c1', ?, 's1', 0, 'k', 'video/mp4', 0, 5)").run(f.id);
  await changed("a clip");
  f.raw.prepare("UPDATE film_clips SET off = 1 WHERE id = 'c1'").run();
  await changed("taken off");
  f.raw.prepare("INSERT INTO home_fetch_jobs (id, user_id, project_id, section, block, url, at_s, status, created_at) VALUES ('h1', 'u1', ?, 's1', 0, 'https://x.example/v', 0, 'queued', 1)").run(f.id);
  await changed("a clip asked for");
  await swapIn(f.db, f.id, para("# One", A, B, C), "Dust", 9_100_000_000_000);
  await changed("the script");
  const p = await filmPulse(f.db, f.id);
  f.raw.prepare("INSERT INTO film_rules (id, project_id, rule, active, created_at) VALUES ('r2', 'another', '{}', 1, 9900000000000)").run();
  assert.equal(await filmPulse(f.db, f.id), p);
});

test("who changed it is said only to the person it was done for, and only while it is news", async () => {
  const f = await film(para("# One", A));
  f.raw.prepare("INSERT INTO connect_log (id, user_id, grant_id, tool, says, project_id, at) VALUES ('l1', 'u1', 'g', 'change_script', 'Changed the script', ?, 1000)").run(f.id);
  assert.deepEqual({ ...(await changedByChat(f.db, "u1", f.id, 900))! }, { says: "Changed the script", at: 1000 });
  assert.deepEqual([await changedByChat(f.db, "u1", f.id, 1001), await changedByChat(f.db, "u2", f.id, 0), await changedByChat(f.db, "u1", "another", 0)], [null, null, null]);
});

test("the page of a script opened before the change says so, and by whom, and carries what the film is now", () => {
  const d = { projectId: "p", title: "Dust", script: A, film: { sections: [] } as never, before: null, aside: [], seen: null, on: "ab12" };
  assert.doesNotMatch(renderSwap(d), new RegExp(SINCE_HEAD));
  assert.match(renderSwap(d), /name="on" value="ab12"/);
  const h = renderSwap({ ...d, since: { by: { says: "Changed the script of “<Dust>”", at: Date.now() - 180_000 } } });
  assert.ok(h.includes(SINCE_HEAD) && h.includes("Claude, 3 minutes ago: Changed the script of “&lt;Dust&gt;”.") && h.includes('href="/p/p/film/script"'));
  assert.doesNotMatch(renderSwap({ ...d, since: { by: null } }), /Claude,/);
});

test("the doors: a save, a recording and a file are asked where their shot is now; a script from before the change isn't used; a box left as it was is no edit", () => {
  const index = readFileSync(join(import.meta.dirname, "../src/index.ts"), "utf8"), first = index.indexOf('app.use("/p/:id/film/*", whereItIs);');
  assert.ok(first > 0 && index.indexOf('app.use("/api/films/:id/*", whereItIs);') > first);
  for (const route of ['app.post("/p/:id/film/shot"', 'app.post("/api/films/:id/takes"', 'app.post("/api/films/:id/clips"', 'app.get("/p/:id/film/shot"']) assert.ok(index.indexOf(route) > first, `${route} is behind it`);
  assert.ok(index.includes('if (f.do === "use" && !since) {'));
  assert.ok(index.includes('...(left("line") ? {} : { line: text("line") })') && index.includes('...(left("kind") && left("what") ? {} : { kind: text("kind"), what: text("what") })'));
});
