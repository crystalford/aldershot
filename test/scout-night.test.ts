/**
 * THE NIGHT SHIFT (src/scout-night.ts): a watched cut's search runs again
 * each night, a few a person, and the board says in the morning what's new.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { fakeD1, schema } from "./helpers/fake-d1.ts";
import { boardRunId, markLooked, morning, morningSays, NIGHT_GAP_MS, NIGHT_HOUR_UTC, NIGHT_OFF, NIGHT_ON, NIGHT_PER_USER, setWatch, tonight, watching } from "../src/scout-night.ts";
import { renderBoard } from "../src/ui/pages/board.ts";

const T0 = Date.UTC(2026, 11, 20, NIGHT_HOUR_UTC);
const open = () => {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  const db = fakeD1(raw) as unknown as D1Database;
  const project = (id: string, user: string, brief: string | null, extra = "") =>
    raw.prepare(`INSERT INTO v2_projects (id, user_id, title, kind, brief, created_at${extra ? ", " + extra : ""}) VALUES (?, ?, 't', 'cut', ?, 1${extra ? ", 1" : ""})`).run(id, user, brief);
  return { raw, db, project };
};

test("tonight's looks: watched cuts with a sentence, not looked at today, a few a person, the longest waiting first", async () => {
  const w = open();
  for (const i of [1, 2, 3, 4]) w.project(`p${i}`, "u1", `The kettle, take ${i}`);
  w.project("q", "u2", "Another person's cut");
  w.project("none", "u1", "  ");
  w.project("gone", "u1", "Deleted", "deleted_at");
  for (const [p, u] of [["p1", "u1"], ["p2", "u1"], ["p3", "u1"], ["p4", "u1"], ["q", "u2"], ["none", "u1"], ["gone", "u1"]]) await setWatch(w.db, u, p, true, T0 - 1000);
  await setWatch(w.db, "u1", "p3", false, T0);
  assert.equal(await watching(w.db, "p3"), false);
  await markLooked(w.db, "p1", "r-old", T0 - NIGHT_GAP_MS - 1);
  await markLooked(w.db, "p2", "r-today", T0 - 3600_000);
  const looks = await tonight(w.db, T0);
  assert.deepEqual(looks.map((l) => [l.userId, l.projectId]), [["u1", "p4"], ["u2", "q"], ["u1", "p1"]], "never looked first, then the oldest; looked at an hour ago waits; switched off, no sentence or deleted, never");
  assert.equal(looks[0].brief, "The kettle, take 4");
  /* A few a person. */
  for (let i = 0; i < 6; i++) {
    w.project(`m${i}`, "u3", "Many");
    await setWatch(w.db, "u3", `m${i}`, true, T0);
  }
  assert.equal((await tonight(w.db, T0)).filter((l) => l.userId === "u3").length, NIGHT_PER_USER);
  /* Switched back on keeps its place in the queue only from when it came back. */
  await setWatch(w.db, "u1", "p3", true, T0 + 5);
  assert.equal((w.raw.prepare("SELECT since FROM scout_watch WHERE project_id = 'p3'").get() as { since: number }).since, T0 + 5);
});

test("the morning: what last night's look found that no earlier run of this cut had, said either way; and a night that found nothing leaves the board as it was", async () => {
  const w = open();
  w.project("p", "u1", "The kettle");
  const run = (id: string, trigger: string, at: number, finished: number | null) =>
    w.raw.prepare("INSERT INTO scout_runs (id, project_id, trigger, brief, created_at, finished_at) VALUES (?, 'p', ?, 'b', ?, ?)").run(id, trigger, at, finished);
  const source = (id: string, runId: string, ext: string) =>
    w.raw.prepare("INSERT INTO scout_sources (id, run_id, adapter, external_id, url, fetched_at) VALUES (?, ?, 'youtube', ?, 'https://x', 1)").run(id, runId, ext);
  const find = (id: string, runId: string, src: string) =>
    w.raw.prepare("INSERT INTO scout_ledger (id, run_id, role, source_id, quote_exact, quote_norm, word_span_json, t_start_s, t_end_s, created_at) VALUES (?, ?, 'claim', ?, 'q', 'q', '[]', 1, 2, 1)").run(id, runId, src);
  assert.equal(await morning(w.db, "p"), null, "no night yet, nothing to say");

  run("r1", "plan", T0 - 3 * 86400_000, T0 - 3 * 86400_000);
  source("s1", "r1", "aaa");
  find("l1", "r1", "s1");
  run("n1", "standing", T0 - 3600_000, null);
  assert.equal(await boardRunId(w.db, "p"), "r1", "a night still looking, with nothing yet, doesn't take the board");
  assert.equal(morningSays(await morning(w.db, "p"), T0), "Scout is looking again now, as he does every night. What he finds will be here.");

  w.raw.prepare("UPDATE scout_runs SET finished_at = ? WHERE id = 'n1'").run(T0 - 60_000);
  assert.equal(morningSays(await morning(w.db, "p"), T0), "Last night Scout looked again and found nothing new.");
  assert.equal(await boardRunId(w.db, "p"), "r1");

  /* The same source again is not new; two others are, each once however many finds it holds. */
  source("s2", "n1", "aaa");
  find("l2", "n1", "s2");
  assert.equal(morningSays(await morning(w.db, "p"), T0), "Last night Scout looked again and found nothing new.", "a source it had seen before");
  assert.equal(await boardRunId(w.db, "p"), "n1", "a night with finds is the board");
  source("s3", "n1", "bbb");
  find("l3", "n1", "s3");
  find("l4", "n1", "s3");
  assert.equal(morningSays(await morning(w.db, "p"), T0), "Last night Scout looked again and found one source he hadn't seen before. It's below.");
  source("s4", "n1", "ccc");
  find("l5", "n1", "s4");
  assert.equal(morningSays(await morning(w.db, "p"), T0), "Last night Scout looked again and found 2 sources he hadn't seen before. They're below.");
  assert.match(morningSays(await morning(w.db, "p"), T0 + 2 * 86400_000)!, /^On 20 Dec Scout looked again/, "older than a day says the day");
});

test("the board: the switch says what it will do, on a cut with a sentence; the morning's line above the finds; the sweep and the route", () => {
  const board = (night: unknown) => renderBoard({ projectId: "p1", verifiedMoments: 0, crowdRows: 0, beats: [], stopped: true, sourcesRead: 0, night } as never);
  const off = board({ on: false, says: null, canBrief: true });
  assert.match(off, /action="\/p\/p1\/scout\/night"[\s\S]*?name="on" value="1"[\s\S]*?aria-pressed="false"[^>]*>Look again every night</);
  const on = board({ on: true, says: "Last night Scout looked again and found nothing new.", canBrief: true });
  assert.match(on, /class="board-night"[\s\S]*?Last night Scout looked again and found nothing new\.[\s\S]*?name="on" value="0"[\s\S]*?>Stop looking every night</);
  assert.equal(board({ on: false, says: null, canBrief: false }).includes("board-night"), false, "no sentence, nothing to search for");
  assert.match(board({ on: true, says: null, canBrief: false }), /Stop looking every night/, "but one that's on can always be switched off");
  assert.deepEqual([NIGHT_ON, NIGHT_OFF], ["Look again every night", "Stop looking every night"]);

  const index = readFileSync("src/index.ts", "utf8");
  const sweep = index.slice(index.indexOf("THE NIGHT SHIFT (src/scout-night.ts)"), index.indexOf("Footage read before naming existed"));
  assert.match(sweep, /if \(new Date\(\)\.getUTCHours\(\) === NIGHT_HOUR_UTC\)/);
  assert.match(sweep, /createRun\(env\.DB, \{ projectId: look\.projectId, trigger: "standing", brief: look\.brief \}\)/);
  assert.match(sweep, /await markLooked\(env\.DB, look\.projectId, runId \?\? ""\);/, "a film with no shot waiting is looked at again the next night, not every hour");
  /* A film's look is Fill's, for the shots still waiting, under the night's trigger. */
  assert.match(sweep, /const open = planFill\(now\.film, null, now\.busy\)\.scout;\n\s*runId = open\.length \? \(await sendCrew\(env, ctx, look\.userId, look\.projectId, plan, now\.film, open, \[\], "standing"\)\)\.runId : null;/);
  /* Sending the crew lives in its own module since the ninth swing (src/film-crew-send.ts), shared by the routes and the queue. */
  assert.match(readFileSync("src/film-crew-send.ts", "utf8"), /runId = await createRun\(env\.DB, \{ projectId, trigger, brief \}\);/);
  assert.match(board({ on: false, says: null, canBrief: true, film: true }), /Scout looks again each night for the shots still waiting for a find/);
  const route = index.slice(index.indexOf('app.post("/p/:id/scout/night"'), index.indexOf("\"MAKE IT A MISSION\" ON A ROW SCOUT HASN'T READ"));
  assert.match(route, /const project = await getProject\(c\.env\.DB, c\.req\.param\("id"\) \?\? "", user\.id\);/, "yours only");
  assert.match(route, /if \(on && !\(project\.brief \?\? ""\)\.trim\(\)\) return c\.redirect/);
  assert.match(readFileSync("src/scout-board-data.ts", "utf8"), /const shown = await boardRunId\(db, projectId\);/);
});
