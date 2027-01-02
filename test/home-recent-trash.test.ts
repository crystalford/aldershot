/** What came down lately, in Settings: each row opens the shot it is for, so one for a project in the trash isn't there, and is again when the project is. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { didLately } from "../src/connect-auth.ts";
import { createFilmFromScript } from "../src/film-store.ts";
import { fetcherStatus } from "../src/home-fetch.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

test("a clip for a project in the trash has no row to press", async () => {
  const raw = new DatabaseSync(":memory:");
  realSchema(raw);
  raw.exec("PRAGMA foreign_keys = OFF");
  const db = fakeD1(raw) as unknown as D1Database, id = await createFilmFromScript(db, "u1", { title: "One", script: "# One\n\nHe walked in.\n[clip: Him | https://www.youtube.com/watch?v=recenttrash | 0:05-0:15 | A | free]" });
  raw.prepare("INSERT INTO home_fetch_jobs (id, user_id, project_id, section, block, url, at_s, status, created_at) VALUES ('j1', 'u1', ?, 's1', 0, 'https://www.youtube.com/watch?v=recenttrash', 5, 'done', ?)").run(id, Date.now());
  const rows = async () => (await fetcherStatus(db, "u1")).recent.length;
  assert.equal(await rows(), 1);
  raw.prepare("UPDATE v2_projects SET deleted_at = 1 WHERE id = ?").run(id);
  assert.equal(await rows(), 0);
  raw.prepare("UPDATE v2_projects SET deleted_at = NULL WHERE id = ?").run(id);
  assert.equal(await rows(), 1);
});

test("what a chat did to it is still said, and opens nothing while it is in the trash", async () => {
  const raw = new DatabaseSync(":memory:");
  realSchema(raw);
  raw.exec("PRAGMA foreign_keys = OFF");
  const db = fakeD1(raw) as unknown as D1Database, id = await createFilmFromScript(db, "u1", { title: "One", script: "# One\n\nHe walked in." });
  raw.prepare("INSERT INTO connect_log (id, user_id, grant_id, tool, says, project_id, at) VALUES ('c1', 'u1', 'g', 'change_script', 'Changed the script.', ?, 1)").run(id);
  const row = async () => (await didLately(db, "u1"))[0]!;
  assert.deepEqual([(await row()).says, (await row()).projectId], ["Changed the script.", id]);
  raw.prepare("UPDATE v2_projects SET deleted_at = 1 WHERE id = ?").run(id);
  assert.deepEqual([(await row()).says, (await row()).projectId], ["Changed the script.", null]);
});
