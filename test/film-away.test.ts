/**
 * While you were away (src/film-away.ts): what landed on the film since it
 * was last open, said once, with a reel of only those shots.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { filmFrom, sampleFilmPlan } from "../src/film-store.ts";
import { AWAY_END, AWAY_GAP_MS, AWAY_SAYS, AWAY_WATCH, awayOffer, landedSince, settleAway } from "../src/film-away.ts";
import type { Find } from "../src/film-crew.ts";
import type { FilmDrawing } from "../src/film-drawings.ts";
import type { FilmDirection } from "../src/film-direction-store.ts";
import { filmTalk } from "../src/film-talk-store.ts";
import { renderTalk } from "../src/ui/pages/film-talk.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

const film = filmFrom(sampleFilmPlan(), {});
const SINCE = 1_000_000;
const find = (section: string, i: number, at: number, over: Partial<Find> = {}): Find => ({
  ref: { section, i },
  ledgerId: `L-${section}-${i}-${at}`,
  at,
  url: "https://www.youtube.com/watch?v=x",
  title: `Find for ${section}`,
  channel: "A channel",
  quote: "words",
  startS: 10,
  ...over,
});
const drawing = (section: string, i: number, at: number, over: Partial<FilmDrawing> = {}): FilmDrawing =>
  ({ id: `d-${section}-${i}`, ref: { section, i }, state: "done", drawing: null, why: null, at, ...over }) as FilmDrawing;
const direction = (refs: Array<[string, number]>, doneAt: number | null): FilmDirection => ({
  id: "dir",
  text: "find the real things",
  where: "the film",
  steps: [{ kind: "scout", label: "Scout", refs: refs.map(([section, i]) => ({ section, i })), runId: "r" }],
  cleared: false,
  doneAt,
  at: SINCE - 10,
});

test("what landed since: Scout's finds and finished drawings, in the film's order, a line a shot", () => {
  const got = landedSince(
    SINCE,
    film,
    [
      find("s3", 1, SINCE + 50),
      find("s2", 0, SINCE + 20),
      find("s2", 0, SINCE + 90, { title: "The newer find" }),
      find("s2", 1, SINCE - 5),
      find("s3", 2, SINCE + 30, { yours: true }),
      find("nowhere", 0, SINCE + 30),
    ],
    [
      drawing("s3", 0, SINCE + 40),
      drawing("s1", 0, SINCE + 40, { state: "drawing" }),
      drawing("s4", 2, SINCE + 40, { picture: { key: "k", mime: "image/png", maker: "m", model: "x" } }),
      drawing("s4", 1, SINCE - 40),
    ],
    [],
  );
  assert.deepEqual(got, [
    { key: "s2:0", text: "Scout found “The newer find” for “Never been through the real course”." },
    { key: "s3:0", text: "Sketch drew a shot for “What he meant”." },
    { key: "s3:1", text: "Scout found “Find for s3” for “What he meant”." },
    { key: "s4:2", text: "A picture was made for “A probe about probes”." },
  ]);
});

test("a direction's shots are left to the direction's own line, unless it finished before you left", () => {
  const finds = [find("s2", 0, SINCE + 20), find("s3", 1, SINCE + 20)];
  assert.deepEqual(landedSince(SINCE, film, finds, [], [direction([["s2", 0]], null)]).map((l) => l.key), ["s3:1"], "still working");
  assert.deepEqual(landedSince(SINCE, film, finds, [], [direction([["s2", 0]], SINCE + 60)]).map((l) => l.key), ["s3:1"], "done while away");
  assert.deepEqual(landedSince(SINCE, film, finds, [], [direction([["s2", 0]], SINCE - 60)]).map((l) => l.key), ["s2:0", "s3:1"], "done before you left");
});

test("said once, only after a real absence, and drawn with its reel and nothing to answer", async () => {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  raw.prepare("INSERT INTO v2_users (id, email, created_at) VALUES ('u1', 'a@b.c', 1)").run();
  raw.prepare("INSERT INTO v2_projects (id, user_id, title, kind, created_at, updated_at) VALUES ('p1', 'u1', 'F', 'film', 1, 1)").run();
  const db = fakeD1(raw) as unknown as D1Database;
  const parts = (finds: Find[]) => ({ film, finds, drawings: [], directions: [] });
  const t0 = 5_000_000;

  assert.equal(await settleAway(db, "p1", parts([find("s3", 1, t0 - 10)]), t0), false, "a first visit has nothing to compare with");
  /* Back within the gap: the page was as good as open. */
  assert.equal(await settleAway(db, "p1", parts([find("s3", 1, t0 + 100)]), t0 + AWAY_GAP_MS - 1), false);
  /* Overnight: the night shift found something. */
  const back = t0 + AWAY_GAP_MS - 1 + 8 * 3600_000;
  assert.equal(await settleAway(db, "p1", parts([find("s3", 1, t0 + AWAY_GAP_MS + 3600_000)]), back), true);
  /* Reloading straight after says nothing again. */
  assert.equal(await settleAway(db, "p1", parts([find("s3", 1, t0 + AWAY_GAP_MS + 3600_000)]), back + 5_000), false);
  /* Away again, and nothing new: nothing said. */
  assert.equal(await settleAway(db, "p1", parts([find("s3", 1, t0 + AWAY_GAP_MS + 3600_000)]), back + 2 * AWAY_GAP_MS), false);

  const talk = await filmTalk(db, "p1");
  assert.equal(talk.length, 1);
  assert.equal(talk[0].text, AWAY_SAYS);
  assert.deepEqual(talk[0].offer, awayOffer([{ key: "s3:1", text: "Scout found “Find for s3” for “What he meant”." }]));

  const html = renderTalk({ projectId: "p1", film, busy: new Set(), talk, scope: null });
  assert.ok(html.includes("Scout found “Find for s3” for “What he meant”."));
  assert.match(html, new RegExp(`data-reel="s3:1"[\\s\\S]*?${AWAY_WATCH}`));
  assert.ok(html.includes(AWAY_END));
  assert.doesNotMatch(html, /\/film\/talk\/[^/]+\/yes/, "it asks nothing");
});
