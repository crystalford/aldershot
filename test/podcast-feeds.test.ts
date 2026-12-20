/**
 * Podcasts as a source you add (src/podcast-feeds.ts): a real feed and a real
 * transcript off the wire, read into lines, searched, and brought into a cut
 * as verified finds with their credit.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { fakeD1, schema } from "./helpers/fake-d1.ts";
import { parseVtt } from "../src/vtt.ts";
import { ADD_SAYS, EPISODES_READ, LINE_MAX_S, POD, addFeed, addedSays, adoptLines, linesOf, listFeeds, searchLines } from "../src/podcast-feeds.ts";
import { renderRoom, PODCAST_HEAD } from "../src/ui/pages/room.ts";

const here = dirname(fileURLToPath(import.meta.url));
const FEED = readFileSync(join(here, "fixtures/podcast-feed.xml"), "utf8");
const VTT = readFileSync(join(here, "fixtures/transcript.vtt"), "utf8");

test("cues become lines a person would quote: to the end of a sentence, or fifteen seconds", () => {
  const lines = linesOf(parseVtt(VTT));
  assert.equal(lines[0].text, "I just came back from DEFCON, and it was so wonderful meeting so many of the listeners there.");
  assert.equal(lines[0].startS, 0.55);
  assert.ok(lines.every((l) => l.endS - l.startS <= LINE_MAX_S + 6), "no line runs on past a cue or so over the limit");
  /* A run with no full stop is cut at the limit. */
  const long = linesOf(Array.from({ length: 10 }, (_, i) => ({ startMs: i * 3000, endMs: i * 3000 + 2900, text: `words ${i}` })));
  assert.ok(long.length >= 2);
  assert.ok(long.every((l) => l.startS + LINE_MAX_S >= l.endS - 3));
});

/* The feed's two transcripts are the same file here; what matters is that each is fetched and read. */
const net = (over: Record<string, Response | Error> = {}) => {
  const asked: string[] = [];
  const get = (async (url: string) => {
    asked.push(String(url));
    if (over[url]) {
      const r = over[url];
      if (r instanceof Error) throw r;
      return r;
    }
    if (String(url).endsWith(".vtt")) return new Response(VTT);
    if (String(url) === "https://feeds.example/dd.xml") return new Response(FEED);
    return new Response("not found", { status: 404 });
  }) as typeof fetch;
  return { get, asked };
};

function db() {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  for (const u of ["u1", "u2"]) raw.prepare("INSERT INTO v2_users (id, email, created_at) VALUES (?, ?, 1)").run(u, `${u}@x.y`);
  raw.prepare("INSERT INTO v2_projects (id, user_id, title, kind, created_at, updated_at) VALUES ('p1', 'u1', 'Cut', 'cut', 1, 1)").run();
  return { raw, api: fakeD1(raw) as unknown as D1Database };
}

test("a feed is read: its newest episodes' transcripts become lines, the ones without are counted, and reading again adds nothing twice", async () => {
  const { raw, api } = db();
  const { get, asked } = net();
  const added = await addFeed(api, "u1", " https://feeds.example/dd.xml ", get, 1000);
  assert.ok(!("problem" in added));
  assert.equal(added.title, "Darknet Diaries");
  assert.equal(added.read, 2);
  assert.equal(added.noTranscript, 1);
  assert.ok(added.lines > 10);
  assert.equal(asked.filter((u) => u.endsWith(".vtt")).length, 2, "each transcript fetched once");
  assert.ok(!asked.some((u) => /\.mp3/.test(u)), "the audio is never downloaded");
  assert.equal(
    addedSays(added),
    "Added “Darknet Diaries” — 2 episodes read, searchable by what was said. They’re under Highlights → External. 1 episode publishes no transcript and wasn’t read.",
  );

  const again = await addFeed(api, "u1", "https://feeds.example/dd.xml", net().get, 2000);
  assert.ok(!("problem" in again));
  assert.equal(again.lines, 0, "episodes already read are left as they are");
  assert.equal((raw.prepare("SELECT COUNT(*) AS n FROM podcast_episodes").get() as { n: number }).n, 2);
  assert.deepEqual((await listFeeds(api, "u1")).map((f) => [f.title, f.episodes, f.skipped]), [["Darknet Diaries", 2, 1]]);
  assert.deepEqual(await listFeeds(api, "u2"), [], "one person's shows are theirs");
  assert.ok(EPISODES_READ >= 3);
});

test("only the newest episodes are read", async () => {
  const { api } = db();
  const item = (n: number) =>
    `<item><title>Episode ${n}</title><guid>ep-${n}</guid><pubDate>${new Date(Date.UTC(2024, 0, n)).toUTCString()}</pubDate>` +
    `<enclosure url="https://cdn.example/${n}.mp3" type="audio/mpeg"/><podcast:transcript type="text/vtt" url="https://cdn.example/${n}.vtt"/></item>`;
  const many = `<?xml version="1.0"?><rss xmlns:podcast="https://podcastindex.org/namespace/1.0"><channel><title>Many</title>${[1, 2, 3, 4, 5, 6, 7].map(item).join("")}</channel></rss>`;
  const { get, asked } = net({ "https://feeds.example/many.xml": new Response(many) });
  const added = await addFeed(api, "u1", "https://feeds.example/many.xml", get);
  assert.ok(!("problem" in added));
  assert.equal(added.read, EPISODES_READ);
  assert.deepEqual(asked.filter((u) => u.endsWith(".vtt")).sort(), [3, 4, 5, 6, 7].map((n) => `https://cdn.example/${n}.vtt`));
});

test("what adding a feed says when it can't", async () => {
  const { api } = db();
  assert.deepEqual(await addFeed(api, "u1", "darknet diaries", net().get), { problem: "link" });
  assert.deepEqual(await addFeed(api, "u1", "https://feeds.example/gone.xml", net().get), { problem: "unreachable" });
  assert.deepEqual(await addFeed(api, "u1", "https://feeds.example/x", net({ "https://feeds.example/x": new Error("reset") }).get), { problem: "unreachable" });
  assert.deepEqual(await addFeed(api, "u1", "https://feeds.example/page", net({ "https://feeds.example/page": new Response("<html><body>hi</body></html>") }).get), { problem: "not-a-feed" });
  for (const p of ["link", "unreachable", "not-a-feed"] as const) assert.ok(ADD_SAYS[p].length > 20);
  assert.equal(addedSays({ feedId: "f", title: "Quiet", read: 0, lines: 0, noTranscript: 5 }), "Added “Quiet”. None of its newest episodes publish a transcript, so there is nothing to search yet.");
});

test("searched by what was said, every word, the person's own lines only, linking to the audio at the second", async () => {
  const { api } = db();
  await addFeed(api, "u1", "https://feeds.example/dd.xml", net().get, 1000);
  const hits = await searchLines(api, "u1", ["defcon", "listeners"]);
  assert.ok(hits.length >= 1);
  assert.ok(hits.every((h) => /defcon/i.test(h.quote) && /listeners/i.test(h.quote)));
  assert.ok(hits[0].id.startsWith(POD));
  assert.match(hits[0].url, /\.mp3[^#]*#t=0$/);
  assert.deepEqual(await searchLines(api, "u1", ["defcon", "zebra"]), []);
  assert.deepEqual(await searchLines(api, "u2", ["defcon"]), []);
  assert.deepEqual(await searchLines(api, "u1", ["a"]), [], "a one-letter search is no search");
});

test("attached to a cut, a line is a verified find there, credited, and attaching it again makes nothing twice", async () => {
  const { raw, api } = db();
  await addFeed(api, "u1", "https://feeds.example/dd.xml", net().get, 1000);
  const [hit] = await searchLines(api, "u1", ["defcon"]);
  const ids = await adoptLines(api, "u1", "p1", [hit.id, "pod-not-mine", "L-something-else"], 5000);
  assert.equal(ids.length, 1);
  const row = { ...(raw.prepare("SELECT l.verify, l.quote_exact, l.t_start_s, s.adapter, s.kind, s.transcript, r.trigger, r.project_id FROM scout_ledger l JOIN scout_sources s ON s.id = l.source_id JOIN scout_runs r ON r.id = l.run_id WHERE l.id = ?").get(ids[0]) as Record<string, unknown>) };
  assert.deepEqual(row, { verify: "verified", quote_exact: hit.quote, t_start_s: hit.tStartS, adapter: "podcast", kind: "podcast", transcript: "native", trigger: "podcast", project_id: "p1" });
  const credit = raw.prepare("SELECT credit_text FROM scout_attributions WHERE ledger_id = ?").get(ids[0]) as { credit_text: string };
  assert.match(credit.credit_text, /^Source: .+ · podcast · \w+ \d{4}$/);

  assert.deepEqual(await adoptLines(api, "u1", "p1", [hit.id], 6000), ids, "the same find, not a second");
  assert.equal((raw.prepare("SELECT COUNT(*) AS n FROM scout_runs WHERE trigger = 'podcast'").get() as { n: number }).n, 1);
  assert.deepEqual(await adoptLines(api, "u2", "p1", [hit.id], 7000), [], "somebody else's line is not there");
});

test("Videos shows the podcast card: the form, the shows added, and what adding one did", () => {
  const html = renderRoom({
    tab: "videos", outsidePref: "ask", askMode: "rec", attached: [], ext: [], working: [], finished: [], q: "", meaningUnavailable: false, mode: "meaning",
    sources: [], moments: [], projects: [], threads: [], switch: [], counts: { sources: 0, moments: 0, external: 0 }, who: "all",
    podcasts: [{ title: "Darknet Diaries", episodes: 2 }],
    podcastSaid: "Added “Darknet Diaries” — 2 episodes read.",
  } as never);
  assert.match(html, new RegExp(`id="podcasts"[\\s\\S]*${PODCAST_HEAD}[\\s\\S]*<form method="post" action="/podcasts"[\\s\\S]*name="feed"`));
  assert.ok(html.includes("Darknet Diaries"));
  assert.ok(html.includes("2 episodes read"));
  assert.ok(html.includes("Added “Darknet Diaries” — 2 episodes read."));
});
