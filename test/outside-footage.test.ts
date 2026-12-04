/**
 * FROM OUTSIDE YOUR FOOTAGE — Footage's section for Scout's finds
 * (src/scout-external.ts findsForCut, src/ui/pages/cut.ts outsideFootage, the
 * in/out route in src/index.ts).
 *
 * A find attached to a cut became a mission row and then appeared nowhere in
 * the cut room: "they ride into the cut as ghosts until you grab them", and
 * nothing showed the ghost. And the board's Attach was a button with no
 * handler. Held here: which finds are listed, how each stands with this cut,
 * that in and out move one row and delete nothing, and that a file in hand
 * is not taken out from here.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { fakeD1 } from "./helpers/fake-d1.ts";
import { dropMission, findState, findsForCut, openMissions, type CutFind } from "../src/scout-external.ts";
import { outsideFootage } from "../src/ui/pages/cut.ts";

function db() {
  const d = new DatabaseSync(":memory:");
  d.exec(`
    CREATE TABLE scout_runs (id TEXT PRIMARY KEY, project_id TEXT NOT NULL, created_at INTEGER);
    CREATE TABLE scout_beats (id TEXT PRIMARY KEY, name TEXT NOT NULL);
    INSERT INTO scout_beats VALUES ('run-a:0', 'What it costs');
    CREATE TABLE scout_sources (id TEXT PRIMARY KEY, adapter TEXT, url TEXT, title TEXT, channel TEXT, published_at INTEGER, expires_at INTEGER);
    CREATE TABLE scout_ledger (id TEXT PRIMARY KEY, run_id TEXT NOT NULL, source_id TEXT, quote_exact TEXT, t_start_s REAL, t_end_s REAL, verify TEXT, created_at INTEGER, beat_id TEXT);
    CREATE TABLE scout_missions (id TEXT PRIMARY KEY, project_id TEXT NOT NULL, ledger_id TEXT NOT NULL, in_s REAL, out_s REAL, quote TEXT, url_at_in TEXT,
      state TEXT NOT NULL DEFAULT 'scouted', created_at INTEGER, expires_at INTEGER, UNIQUE(project_id, ledger_id));
    INSERT INTO scout_runs VALUES ('run-a', 'cut', 1), ('run-b', 'other', 2);
    INSERT INTO scout_sources VALUES ('s1', 'youtube', 'https://www.youtube.com/watch?v=abc', 'Nobody tells you', 'The Backseat Show', ${Date.UTC(2024, 2, 9)}, NULL),
                                     ('s2', 'archive', 'https://archive.org/details/x', NULL, NULL, NULL, NULL);
    INSERT INTO scout_ledger VALUES
      ('v1', 'run-a', 's1', 'Nobody tells you the rent is the cheap part.', 2642.6, 2650, 'verified', 1, 'run-a:0'),
      ('p1', 'run-a', 's1', 'the rent was cheap, kind of', 10, 12, 'paraphrase', 2, NULL),
      ('v2', 'run-a', 's2', 'We carried it all down four flights.', 61, 66, 'verified', 3, NULL),
      ('o1', 'run-b', 's1', 'From another cut, attached here.', 5, 9, 'verified', 4, NULL),
      ('o2', 'run-b', 's1', 'From another cut, never attached.', 5, 9, 'verified', 5, NULL);
  `);
  return { d, D: fakeD1(d) as unknown as D1Database };
}

test("how a find stands with a cut, from its mission row", () => {
  assert.equal(findState(null), "linked");
  assert.equal(findState("dropped"), "linked");
  assert.equal(findState("scouted"), "ghost");
  assert.equal(findState("failed"), "ghost", "a failed grab is a thing to do again");
  assert.equal(findState("matched"), "in hand");
});

test("this cut's finds: Scout's verified rows for it, and any attached from elsewhere — nothing else", async () => {
  const { D } = db();
  await openMissions(D, "cut", ["o1"]);
  const f = await findsForCut(D, "cut");
  assert.deepEqual(f.map((x) => [x.id, x.state]), [["v1", "linked"], ["v2", "linked"], ["o1", "ghost"]]);
  assert.equal(f[0].where, "The Backseat Show · Nobody tells you, Mar 2024");
  assert.equal(f[1].where, "archive", "no title, no channel: the platform");
  assert.equal(f[0].url, "https://www.youtube.com/watch?v=abc&t=2642s", "the link is at the moment");
  assert.equal(f[0].inS, 2642.6);
  assert.equal(f[0].about, "What it costs", "what Scout was looking for when it found it");
  assert.equal(f[1].about, undefined);
  /* Another cut's mission is not this cut's ghost. */
  await openMissions(D, "other", ["v1"]);
  assert.equal((await findsForCut(D, "cut"))[0].state, "linked");
});

test("in and out move one row, and delete nothing; a file in hand stays", async () => {
  const { d, D } = db();
  await openMissions(D, "cut", ["v1"]);
  assert.equal((await findsForCut(D, "cut"))[0].state, "ghost");
  assert.equal(await dropMission(D, "cut", "v1"), true);
  assert.equal((await findsForCut(D, "cut"))[0].state, "linked");
  assert.equal(d.prepare("SELECT state FROM scout_missions WHERE ledger_id='v1'").get()!.state, "dropped", "left, not deleted");
  await openMissions(D, "cut", ["v1"]);
  assert.equal(d.prepare("SELECT COUNT(*) AS n FROM scout_missions WHERE ledger_id='v1'").get()!.n, 1, "in again is the same row");
  assert.equal((await findsForCut(D, "cut"))[0].state, "ghost");
  d.exec("UPDATE scout_missions SET state='matched' WHERE ledger_id='v1'");
  assert.equal(await dropMission(D, "cut", "v1"), false);
  assert.equal((await findsForCut(D, "cut"))[0].state, "in hand");
});

const F = (state: CutFind["state"], extra: Partial<CutFind> = {}): CutFind => ({ id: `id-${state.replace(" ", "")}`, quote: "Nobody tells you <the rent>.", where: "The Backseat Show, Mar 2024", inS: 2642, url: "https://example.com/v?t=2642s", state, ...extra });

test("on the page: each find with where it stands, the link at its moment, and the one thing to press", () => {
  const none = outsideFootage({ projectId: "p1", finds: [] });
  assert.match(none, /From outside your footage/);
  assert.match(none, /Nothing yet\. Send Scout from the conversation/);
  assert.doesNotMatch(none, /class="find"/);

  const html = outsideFootage({ projectId: "p1", finds: [F("linked"), F("ghost"), F("in hand"), F("linked", { id: "nolink", url: null })] });
  const row = (id: string) => html.slice(html.indexOf(`id="f-${id}"`), html.indexOf("</form>", html.indexOf(`id="f-${id}"`)) + 7);
  assert.match(row("id-linked"), /Found, not cleared\. In the cut it would be a ghost — visible, but it can’t go out until it’s cleared\./);
  assert.match(row("id-linked"), /action="\/p\/p1\/footage\/finds\/id-linked\/in"[\s\S]*>Put it in</);
  assert.match(row("id-ghost"), /Found, not cleared\./, "the same line in or out, as the canvas has it — the button says which");
  assert.match(row("id-ghost"), /action="\/p\/p1\/footage\/finds\/id-ghost\/out"[\s\S]*>Take it out</);
  assert.match(row("id-ghost"), /box-shadow:inset 0 0 0 1\.5px rgba\(227,162,155,0\.8\)/, "not cleared is outlined, as the canvas draws it");
  assert.match(row("id-linked"), /box-shadow:inset 0 0 0 1\.5px rgba\(227,162,155,0\.8\)/);
  const inHand = html.slice(html.indexOf('id="f-id-inhand"'), html.indexOf('id="f-nolink"'));
  assert.match(inHand, /In hand: the file you brought has the words in it\./);
  assert.match(inHand, /box-shadow:inset 0 0 0 1px rgba\(236,236,241,0\.35\)/);
  assert.doesNotMatch(inHand, /<form/, "a file in hand is not taken out from here");
  assert.match(html, /<a href="https:\/\/example\.com\/v\?t=2642s" target="_blank" rel="noopener noreferrer"[^>]*>Open at 44:02<\/a>/);
  assert.doesNotMatch(html.slice(html.indexOf('id="f-nolink"')), /Open at/, "no link, no Open at");
  assert.match(html, /“Nobody tells you &lt;the rent&gt;\.”/);
});

test("the route: the id joined back to this user before anything moves, in is the room's own call, and only on Footage", () => {
  const index = readFileSync("src/index.ts", "utf8");
  const r = index.slice(index.indexOf('app.post("/p/:id/footage/finds/:ledgerId/:move"'), index.indexOf('app.get("/p/:id/:stagePath"'));
  assert.ok(r.length > 100);
  const owns = r.indexOf("minesOwn(c.env.DB, user.id, [id])");
  assert.ok(owns > 0 && owns < r.indexOf("openMissions(") && owns < r.indexOf("dropMission("), "checked first");
  assert.match(r, /if \(move !== "in" && move !== "out"\) return c\.notFound\(\);/);
  assert.match(r, /if \(move === "in"\) await openMissions\(c\.env\.DB, project\.id, \[id\]\);\s*else await dropMission\(c\.env\.DB, project\.id, id\);/);
  assert.match(r, /c\.req\.query\("back"\) === "scout" \? `\/p\/\$\{project\.id\}\/scout` : c\.req\.query\("back"\) === "cut" \? `\/p\/\$\{project\.id\}\/cut\$\{move === "in" \? `#g-\$\{encodeURIComponent\(id\)\}` : ""\}` : `\/p\/\$\{project\.id\}\/footage#f-/, "back where it was pressed");
  assert.match(index, /finds: await findsForCut\(c\.env\.DB, project\.id\),/, "on every lens: the conversation proposes one");
  const cut = readFileSync("src/ui/pages/cut.ts", "utf8");
  assert.match(cut, /: addToCut\(d\) \+ momentsThroughRules\(d\) \+ outsideFootage\(d\)\)/, "under the moments, as the canvas has it");
});
