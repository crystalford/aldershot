/**
 * WHAT I CHOSE BEFORE (src/film-past.ts, decision 293). In the person's terms:
 * I told Claude on one video that I don't open on the news, and why. On the
 * next video it knows, and it still asks me, because this one may be different.
 */
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { connectServer } from "../src/connect-tools.ts";
import { pastOf } from "../src/film-past.ts";
import { agree, treatmentOf } from "../src/film-treatment.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

async function world() {
  const raw = new DatabaseSync(":memory:");
  realSchema(raw);
  raw.exec("PRAGMA foreign_keys = OFF");
  for (const u of ["u1", "u2"]) raw.prepare("INSERT INTO v2_users (id, email, created_at) VALUES (?, ?, 1)").run(u, `${u}@example.com`);
  const db = fakeD1(raw) as unknown as D1Database, as = (u: string) => async (name: string, args: Record<string, unknown>) => { const r = await connectServer(db, u, "g1", "https://x.test").call(name, args); assert.ok(!r.isError, JSON.stringify(r.content)); return (r.content[0] as { text: string }).text; };
  const film = async (title: string, u = "u1") => { await as(u)("start_film", { title, script: `# One\n\nA line about ${title}.` }); return (raw.prepare("SELECT id FROM v2_projects WHERE title = ?").get(title) as { id: string }).id; };
  const plan = async (id: string, args: Record<string, unknown>, yes = true, u = "u1") => { await as(u)("write_treatment", { film_id: id, why: "a reason", about: "x", ...args }); if (yes) await agree(db, id, (await treatmentOf(db, id))!.id); };
  return { raw, db, call: as("u1"), film, plan };
}

test("ACCEPTANCE: what I turned down and why, the rules I keep coming back to and what I answered are in front of whoever plans the next one", async () => {
  const w = await world(), a = await w.film("Factory"), b = await w.film("Soil"), c = await w.film("Next");
  await w.plan(a, { rules: [{ says: "No section titles" }, { says: "Only on this one" }], turned_down: [{ what: "Opening on the news", why: "Everybody does that" }] });
  await w.plan(b, { rules: [{ says: "no section titles." }] });
  w.raw.prepare("INSERT INTO film_questions (id, project_id, ask, why, options, spots, by_, created_at, answered_at, pick, words) VALUES ('q', ?, 'Which ending?', '', ?, '[]', 'claude', 1, 2, 1, 'It is quieter')").run(b, JSON.stringify([{ label: "The speech" }, { label: "The empty street" }]));
  const says = await w.call("read_treatment", { film_id: c });
  assert.match(says, /No section titles\.? \(“(?:Soil|Factory)”, “(?:Soil|Factory)”\)/i);
  assert.ok(!says.includes("Only on this one"), "said once, it was for that one");
  assert.match(says, /Opening on the news, because: Everybody does that \(“Factory”\)/);
  assert.match(says, /Which ending\? The empty street\. It is quieter \(“Soil”\)/);
  assert.match(says, /don't write it into this plan as theirs/);
  assert.equal(await treatmentOf(w.db, c), null, "and nothing was written here");
  assert.match(await w.call("get_film", { film_id: c }), /read what they chose in their other videos with read_treatment/);
});

test("a plan nobody agreed to is not what I chose; nor is a deleted video's, this one's own, or anybody else's", async () => {
  const w = await world(), a = await w.film("Factory"), b = await w.film("Gone"), c = await w.film("Next"), d = await w.film("Theirs", "u2");
  const down = (what: string) => ({ turned_down: [{ what, why: "" }] });
  await w.plan(a, down("Agreed"));
  await w.plan(a, down("Not agreed"), false);
  await w.plan(b, down("Deleted")); w.raw.prepare("UPDATE v2_projects SET deleted_at = 1 WHERE id = ?").run(b);
  await w.plan(c, down("Its own"));
  await w.plan(d, down("Somebody else's"), true, "u2");
  assert.deepEqual((await pastOf(w.db, "u1", c)).dropped.map((x) => x.what), ["Agreed"]);
});

test("with nothing chosen yet, nothing is said", async () => {
  const w = await world();
  assert.ok(!(await w.call("read_treatment", { film_id: await w.film("First") })).includes("WHAT THEY CHOSE"));
});
