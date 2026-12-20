import { test } from "node:test";
import assert from "node:assert/strict";
import { GDELT_QUOTA, GDELT_STATIONS, gdeltAdapter, gdeltUrl, NEWS_FAMILIES, parseClips, snippetUrl, snippetVtt, transcriptText } from "../src/scout-gdelt.ts";
import { vttToWords } from "../src/vtt.ts";
import { verifyQuote } from "../src/scout-verify.ts";
import { readFileSync } from "node:fs";

const CLIP = {
  preview_url: "https://archive.org/details/CNNW_20240314_120000_CNN_Newsroom#start/1834/end/1869",
  ia_show_id: "CNNW_20240314_120000_CNN_Newsroom",
  date: "20240314T120000Z",
  station: "CNN",
  show: "CNN Newsroom",
  snippet: "the kettle was in the box marked books, obviously",
  preview_thumb: "https://archive.org/download/x.jpg",
};

test("a search is the words as one phrase, over the national news stations, as a gallery of clips", () => {
  const u = new URL(gdeltUrl('the "kettle" (box)'));
  assert.equal(u.origin + u.pathname, "https://api.gdeltproject.org/api/v2/tv/tv");
  assert.equal(u.searchParams.get("query"), `"the kettle box" (${GDELT_STATIONS.map((s) => `station:${s}`).join(" OR ")})`, "quotes and brackets in the words can't break the query");
  assert.equal(new URL(gdeltUrl("kettle")).searchParams.get("query")!.startsWith("kettle ("), true, "one word needs no quotes");
  assert.deepEqual(["mode", "format", "maxrecords", "timespan"].map((k) => u.searchParams.get(k)), ["clipgallery", "json", "50", "FULL"]);
  assert.deepEqual([GDELT_QUOTA.perSearch, GDELT_QUOTA.daily], [0, 0], "free");
});

test("each clip is a link into the Archive at the second it was said, with the broadcast's captions for the stretch as its transcript", () => {
  const [c] = parseClips(JSON.stringify({ clips: [CLIP] }));
  assert.deepEqual(c, {
    adapter: "gdelt_tv",
    externalId: "CNNW_20240314_120000_CNN_Newsroom@1834",
    url: CLIP.preview_url,
    title: "CNN Newsroom",
    channel: "CNN",
    description: "the kettle was in the box marked books, obviously",
    publishedAt: Date.UTC(2024, 2, 14, 12),
    kind: "news",
    transcript: "native",
    transcriptUrl: snippetUrl(1834, 1869, "the kettle was in the box marked books, obviously"),
  });
  /* The API's own offset wins over the link's; an ISO date reads too. */
  assert.equal(parseClips(JSON.stringify({ clips: [{ ...CLIP, ia_show_offset: 1800, date: "2024-03-14T12:00:00Z" }] }))[0].externalId, "CNNW_20240314_120000_CNN_Newsroom@1800");
  assert.equal(parseClips(JSON.stringify({ clips: [{ ...CLIP, ia_show_offset: 1800, date: "2024-03-14T12:00:00Z" }] }))[0].publishedAt, Date.UTC(2024, 2, 14, 12));
  /* Nothing a person could go to is dropped: no show, or a link that isn't the Archive's. */
  assert.deepEqual(parseClips(JSON.stringify({ clips: [{ ...CLIP, ia_show_id: "" }, { ...CLIP, preview_url: "https://example.com/x" }] })), []);
  /* No date, no station: left out, not invented. */
  const bare = parseClips(JSON.stringify({ clips: [{ preview_url: "https://archive.org/details/X", ia_show_id: "X" }] }))[0];
  assert.deepEqual([bare.externalId, bare.title, "channel" in bare, "publishedAt" in bare, bare.transcript, "transcriptUrl" in bare], ["X", "X", false, false, "none", false], "no stretch and no words, nothing to read");
  assert.equal(parseClips(JSON.stringify({ clips: [{ ...CLIP, snippet: "" }] }))[0].transcript, "none");
});

test("nothing found is an empty answer; an answer in another shape fails saying what it was", () => {
  assert.deepEqual(parseClips("{}"), []);
  assert.deepEqual(parseClips(JSON.stringify({ clips: [] })), []);
  assert.throws(() => parseClips("Timespan is too short."), /isn't JSON: Timespan is too short\./);
  assert.throws(() => parseClips(JSON.stringify({ articles: [] })), /without a list of clips: keys articles/);
});

test("the adapter asks once, with a deadline, and an HTTP failure is a failure", async () => {
  const asked: Array<[string, RequestInit | undefined]> = [];
  const ok = gdeltAdapter({ fetch: (async (u: string, init?: RequestInit) => (asked.push([u, init]), new Response(JSON.stringify({ clips: [CLIP] })))) as unknown as typeof fetch });
  assert.equal((await ok.search("kettle", "direct")).length, 1);
  assert.equal(asked.length, 1);
  assert.ok(asked[0][1]?.signal, "a call to somebody else's machine has a deadline");
  assert.deepEqual(await ok.search("  ", "direct"), [], "no words, no call");
  assert.equal(asked.length, 1);
  const down = gdeltAdapter({ fetch: (async () => new Response("", { status: 503 })) as unknown as typeof fetch });
  await assert.rejects(down.search("kettle", "direct"), /GDELT TV: HTTP 503/);
});

test("a clip's captions read back as one VTT cue over the stretch, so the scan finds a quote in them and the check places it inside the stretch", async () => {
  const url = snippetUrl(1834, 1869, "the kettle was in the box  marked books, obviously");
  assert.equal(snippetVtt(url), "WEBVTT\n\n00:30:34.000 --> 00:31:09.000\nthe kettle was in the box marked books, obviously\n");
  const words = vttToWords(snippetVtt(url)!);
  assert.equal(words[0].startMs, 1_834_000);
  assert.equal(words.at(-1)!.endMs, 1_869_000);
  const v = verifyQuote("in the box marked books", words);
  assert.equal(v.verify, "verified");
  assert.ok(v.tStartS! > 1834 && v.tEndS! < 1869, "within the stretch");
  /* Read without a fetch; anything else is fetched as before; a broken one is unreadable, not a crash. */
  let fetched = 0;
  const get = (async () => (fetched++, new Response("WEBVTT\n"))) as unknown as typeof fetch;
  assert.deepEqual(await transcriptText(url, get), { ok: true, status: 200, text: snippetVtt(url) });
  assert.equal(fetched, 0);
  assert.equal((await transcriptText("https://example.com/t.vtt", get)).text, "WEBVTT\n");
  assert.equal(fetched, 1);
  assert.equal((await transcriptText("gdelt-snippet:9:3:x", get)).ok, false, "a stretch that ends before it starts");
  assert.equal((await transcriptText("gdelt-snippet:1:3:%E0%A4%A", get)).ok, false, "words that don't decode");
  assert.equal(snippetVtt("https://example.com"), null);
});

test("Scout searches the news with the subject's own words, the words around it and its counter, and the scan and the check read a clip the same way", () => {
  assert.deepEqual([...NEWS_FAMILIES], ["direct", "vocab", "counter"]);
  const job = readFileSync("src/scout-job.ts", "utf8");
  assert.match(job, /\["gdelt_tv", gdeltAdapter\(\)\]/);
  assert.match(job, /\.\.\.\(NEWS_FAMILIES\.includes\(q\.family\) \? \[\{ adapter: "gdelt_tv" as const, \.\.\.one \}\] : \[\]\)/);
  assert.match(job, /alreadyTried: new Set\(triedBy\.map\(\(t\) => `\$\{t\.adapter\}\\u0000\$\{t\.query\}`\)\)/);
  for (const f of ["src/scout-scan-run.ts", "src/scout-verify-run.ts"]) {
    const src = readFileSync(f, "utf8");
    assert.match(src, /await transcriptText\(/, f);
    assert.doesNotMatch(src, /await fetch\(/, `${f} reads every transcript through transcriptText`);
  }
});
