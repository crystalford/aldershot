/**
 * News articles as Scout's source (src/scout-news.ts): searched on GDELT's
 * DOC API, read from their own page where robots.txt allows, and checked
 * word for word like any other transcript.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { tidyTitle, ARTICLE, ARTICLE_FAMILIES, articleParts, articleVtt, forgetRobots, NEWS_GAP_MS, NEWS_QUOTA, newsAdapter, newsUrl, parseArticles, readArticle, robotsAllow, seenDate } from "../src/scout-news.ts";
import { transcriptText } from "../src/scout-gdelt.ts";
import { vttToWords } from "../src/vtt.ts";
import { forgetGdeltTurns, GDELT_ROUND, gdeltShare, gdeltTurn, gdeltWords } from "../src/gdelt-turn.ts";
import { gdeltAdapter } from "../src/scout-gdelt.ts";
import { verifyQuote } from "../src/scout-verify.ts";
import { ADAPTERS } from "../src/scout-adapters.ts";

const ART = { url: "https://www.example-news.com/2026/12/rents.html", url_mobile: "", title: "Rents fell in three cities after the tax change", seendate: "20261214T121500Z", socialimage: "https://x/y.jpg", domain: "example-news.com", language: "English", sourcecountry: "Canada" };

const PAGE = `<!doctype html><html><head><title>t</title><meta property="og:title" content="OG headline"><script>var p = "<p>not a paragraph at all, this is code in a script tag</p>";</script><style>p{}</style></head><body>
<header><p>Subscribe now to read every story we publish today and tomorrow too</p></header>
<nav><p>Home News Sport Business Culture Opinion Weather Video Podcasts More</p></nav>
<h1>Rents fell in three cities after the tax change</h1>
<article>
<p>Rents in Hamilton, Kitchener and London fell by about four percent over the year, according to figures released on Monday.</p>
<figure><img src="a.jpg"><figcaption><p>A photo caption that should never be read as part of the story text here</p></figcaption></figure>
<p>Short line.</p>
<p>The housing minister said the change &ldquo;did exactly what it was meant to do&rdquo; &amp; would stay in place.</p>
<p>Critics said the fall was driven by new supply that was approved years before the tax took effect.</p>
${Array.from({ length: 8 }, (_, i) => `<p>Paragraph ${i + 1} of the story goes on with more words about rents and homes and the market.</p>`).join("\n")}
</article>
<aside><p>Read more: ten things you did not know about mortgages this winter season</p></aside>
<footer><p>Copyright the example news company, all rights reserved, twenty twenty six</p></footer>
</body></html>`;

test("a search is the words as one phrase, English articles, as a list, best first", () => {
  const u = new URL(newsUrl('rent "tax" (change)'));
  assert.equal(u.origin + u.pathname, "https://api.gdeltproject.org/api/v2/doc/doc");
  assert.equal(u.searchParams.get("query"), '"rent tax change" sourcelang:english', "quotes and brackets can't break the query");
  assert.equal(new URL(newsUrl("rents")).searchParams.get("query"), "rents sourcelang:english");
  assert.deepEqual(["mode", "format", "maxrecords", "sort"].map((k) => u.searchParams.get(k)), ["artlist", "json", "25", "hybridrel"]);
  assert.deepEqual([NEWS_QUOTA.daily, NEWS_QUOTA.perSearch], [0, 0], "free");
  assert.ok(ADAPTERS.includes("gdelt_news"));
  assert.deepEqual([...ARTICLE_FAMILIES], ["direct", "counter"]);
});

test("each article is its address, headline, site and day, with its page as where its words are", () => {
  const out = parseArticles(JSON.stringify({ articles: [ART, { ...ART }, { ...ART, url: "ftp://x.com/a" }, { ...ART, url: "https://b.com/x", title: "" }] }));
  assert.deepEqual(out, [
    {
      adapter: "gdelt_news",
      externalId: ART.url,
      url: ART.url,
      title: ART.title,
      channel: "example-news.com",
      publishedAt: Date.UTC(2026, 11, 14, 12, 15),
      kind: "news",
      transcript: "native",
      transcriptUrl: `${ARTICLE}${ART.url}`,
    },
  ], "one per address; not on the web, or no headline, is dropped");
  assert.deepEqual(parseArticles("{}"), [], "nothing found is an empty answer");
  assert.equal(seenDate("2026-12-14"), undefined);
  assert.throws(() => parseArticles("Please limit requests to one every 5 seconds"), /isn't JSON: Please limit/);
  assert.throws(() => parseArticles(JSON.stringify({ clips: [] })), /without a list of articles: keys clips/);
});

test("robots.txt: the group that names us, else everyone's; the longest rule wins, Allow on a tie", () => {
  const r = "User-agent: *\nDisallow: /private\nAllow: /private/open\n\nUser-agent: GPTBot\nDisallow: /\n";
  assert.equal(robotsAllow(r, "/2026/story"), true);
  assert.equal(robotsAllow(r, "/private/x"), false);
  assert.equal(robotsAllow(r, "/private/open/x"), true, "the longer Allow");
  assert.equal(robotsAllow("User-agent: aldershot\nDisallow: /\n\nUser-agent: *\nAllow: /\n", "/a"), false, "named by name");
  assert.equal(robotsAllow("User-agent: aldershot\nAllow: /\n\nUser-agent: *\nDisallow: /\n", "/a"), true, "our own group over everyone's");
  assert.equal(robotsAllow("User-agent: *\nDisallow: /*.pdf$\n", "/a.pdf"), false);
  assert.equal(robotsAllow("User-agent: *\nDisallow: /*.pdf$\n", "/a.pdf.html"), true);
  assert.equal(robotsAllow("User-agent: *\nDisallow:\n", "/a"), true, "an empty Disallow is no rule");
  assert.equal(robotsAllow("", "/a"), true);
});

test("an article page is its headline and the story's paragraphs, without the page around it", () => {
  const { headline, paragraphs } = articleParts(PAGE);
  assert.equal(headline, "Rents fell in three cities after the tax change");
  assert.equal(paragraphs[0].startsWith("Rents in Hamilton"), true);
  assert.ok(paragraphs.includes("The housing minister said the change \u201Cdid exactly what it was meant to do\u201D & would stay in place."), "entities read");
  const all = paragraphs.join("\n");
  for (const gone of ["Subscribe", "Home News", "photo caption", "Short line", "Read more", "Copyright", "code in a script"]) assert.ok(!all.includes(gone), gone);
  assert.equal(articleParts("<h1>Only a title</h1>").paragraphs.length, 0);
  assert.equal(articleParts('<meta property="og:title" content="From the meta &amp; tags"><p>one two three four five six seven eight nine</p>').headline, "From the meta & tags");
});

test("its words are VTT, headline first, so the scan reads it and the check finds a quote in it", () => {
  const vtt = articleVtt(articleParts(PAGE))!;
  const words = vttToWords(vtt);
  assert.equal(words[0].text, "Rents");
  assert.equal(verifyQuote("did exactly what it was meant to do", words).verify, "verified");
  assert.equal(verifyQuote("Rents fell in three cities after the tax change", words).verify, "verified", "the headline is checkable too");
  assert.equal(articleVtt({ headline: "Only", paragraphs: [] }), null);
});

const page = (body: string, type = "text/html; charset=utf-8", status = 200) => new Response(body, { status, headers: { "content-type": type } });

test("reading an article: robots.txt first, only a page, and a reason when it can't be read", async () => {
  forgetRobots();
  const asked: string[] = [];
  const get = (async (u: string | URL | Request) => {
    const s = String(u);
    asked.push(s);
    if (s.endsWith("/robots.txt")) return page(s.includes("closed.example") ? "User-agent: *\nDisallow: /\n" : "User-agent: *\nAllow: /\n", "text/plain");
    if (s.includes("pdf.example")) return page("%PDF", "application/pdf");
    if (s.includes("gone.example")) return page("", "text/html", 404);
    if (s.includes("down.example")) throw new Error("connection reset");
    return page(PAGE);
  }) as typeof fetch;
  const ok = await readArticle("https://open.example/a", get);
  assert.equal(ok.ok, true);
  assert.match(ok.text, /^WEBVTT/);
  const closed = await readArticle("https://closed.example/a", get);
  assert.deepEqual([closed.ok, closed.status, closed.why], [false, 403, "the site's robots.txt asks not to"]);
  assert.ok(!asked.includes("https://closed.example/a"), "the page itself is never asked for");
  assert.deepEqual([(await readArticle("https://pdf.example/a", get)).status, (await readArticle("https://gone.example/a", get)).status], [415, 404]);
  const down = await readArticle("https://down.example/a", get);
  assert.deepEqual([down.ok, down.why], [false, "connection reset"], "never throws");
  assert.equal((await readArticle("javascript:alert(1)", get)).status, 400);
  await readArticle("https://open.example/b", get);
  assert.equal(asked.filter((u) => u === "https://open.example/robots.txt").length, 1, "a site's robots.txt is read once");
  forgetRobots();
});

test("the scan and the check read an article through the one door every transcript goes through", async () => {
  forgetRobots();
  const get = (async (u: string | URL | Request) => (String(u).endsWith("/robots.txt") ? page("", "text/plain", 404) : page(PAGE))) as typeof fetch;
  const t = await transcriptText(`${ARTICLE}https://open.example/a`, get);
  assert.equal(t.ok, true);
  assert.ok(vttToWords(t.text).some((w) => w.text === "Kitchener"));
  forgetRobots();
});

test("one search every five seconds, as GDELT asks", async () => {
  forgetGdeltTurns();
  let clock = 1_000_000;
  const waits: number[] = [];
  const a = newsAdapter({
    fetch: (async () => page(JSON.stringify({ articles: [ART] }), "application/json")) as typeof fetch,
    now: () => clock,
    sleep: async (ms) => {
      waits.push(ms);
      clock += ms;
    },
  });
  await a.search("rents", "direct");
  clock += 1_000;
  const second = await a.search("rents fell", "direct");
  assert.deepEqual(waits, [NEWS_GAP_MS - 1_000], "the first goes at once, the second waits out the rest");
  assert.equal(second[0].adapter, "gdelt_news");
  await assert.rejects(() => newsAdapter({ fetch: (async () => page("x", "text/plain", 429)) as typeof fetch }).search("a", "direct"), /GDELT news: HTTP 429/);
});

test("Scout asks the news for the subject's own words and its counter, and an article he can't read is not read again", () => {
  const job = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../src/scout-job.ts"), "utf8");
  assert.match(job, /\["gdelt_news", newsAdapter\(\)\]/);
  assert.match(job, /\.\.\.\(ARTICLE_FAMILIES\.includes\(q\.family\) \? \[\{ adapter: "gdelt_news" as const, \.\.\.one \}\] : \[\]\)/);
  const scan = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../src/scout-scan-run.ts"), "utf8");
  assert.match(scan, /if \(\(res\.status >= 400 && res\.status < 500\) \|\| opts\.source\.transcriptUrl\.startsWith\(ARTICLE\)\) await markScanned\(env\.DB, opts\.source\.id, 0\);/);
});

test("a headline as it ran, not as GDELT spaces it out (read on the live API, 21 Dec 2026)", () => {
  assert.equal(tidyTitle("FD rates by major banks : Know where you can earn up to 8 . 25 % interest"), "FD rates by major banks: Know where you can earn up to 8.25% interest");
  assert.equal(tidyTitle("Trump ' s plan ( again ) , and why it won ' t work !"), "Trump's plan (again), and why it won't work!");
  assert.equal(tidyTitle("Rents up 1 , 200 dollars"), "Rents up 1,200 dollars");
  assert.equal(tidyTitle("Grow 15 - 20 %"), "Grow 15 - 20%", "a dash stays as it was");
  assert.equal(parseArticles(JSON.stringify({ articles: [{ ...ART, title: "Rents : down" }] }))[0].title, "Rents: down");
});

test("GDELT's television and its news take turns: one request every five seconds between them, as the host asks", async () => {
  forgetGdeltTurns();
  let clock = 1_000;
  const sent: Array<[string, number]> = [];
  const sleep = async (ms: number) => { clock += ms; };
  const now = () => clock;
  const answer = (async (u: string | URL | Request) => { sent.push([String(u).includes("/tv/") ? "tv" : "news", clock]); return page(String(u).includes("/tv/") ? JSON.stringify({ clips: [] }) : JSON.stringify({ articles: [] }), "application/json"); }) as typeof fetch;
  const tv = gdeltAdapter({ fetch: answer, now, sleep });
  const news = newsAdapter({ fetch: answer, now, sleep });
  await Promise.all([tv.search("rents", "direct"), news.search("rents", "direct"), tv.search("rents fell", "direct"), news.search("rents fell", "direct")]);
  const times = sent.map(([, t]) => t);
  assert.equal(sent.length, 4);
  assert.ok(new Set(sent.map(([w]) => w)).size === 2, "both were asked");
  for (let i = 1; i < times.length; i++) assert.ok(times[i] - times[i - 1] >= NEWS_GAP_MS, `request ${i + 1} waited its turn (${times[i] - times[i - 1]} ms)`);
  await gdeltTurn({ now, sleep });
});

test("a phrase of up to five words; longer, the few words that carry its meaning", () => {
  assert.equal(gdeltWords("rent tax change"), '"rent tax change"');
  assert.equal(gdeltWords('one two "three" four five'), '"one two three four five"');
  assert.equal(gdeltWords("rents"), "rents");
  assert.equal(gdeltWords("why did the rents fall in three Canadian cities after the tax"), "rents fall three Canadian", "none too short, none too common, four at most");
  assert.equal(gdeltWords("what people said about their rents before winter"), "rents winter", "long enough, and still too common to ask for");
  assert.equal(gdeltWords("a long-term rent isn't cheap"), "long term rent cheap", "a hyphen and an apostrophe each make two words, so it is past five");
  assert.equal(gdeltWords("to be or not to be"), '"to be or not to"', "nothing telling in it: its first five, as a phrase");
  assert.equal(new URL(newsUrl("why did the rents fall in three cities")).searchParams.get("query"), "rents fall three cities sourcelang:english");
});

test("a round sends each GDELT source a few searches, one a shot in turn, and everyone else all of theirs", () => {
  const r = (adapter: string, beatId: string, query: string) => ({ adapter, beatId, query });
  const asked = ["b1", "b2", "b3"].flatMap((b) => [1, 2, 3].flatMap((n) => [r("youtube", b, `${b}.${n}`), r("gdelt_tv", b, `${b}.${n}`), r("gdelt_news", b, `${b}.${n}`)]));
  const kept = gdeltShare(asked);
  const of = (a: string) => kept.filter((x) => x.adapter === a).map((x) => x.query).sort();
  assert.equal(of("youtube").length, 9);
  assert.equal(GDELT_ROUND, 5);
  assert.deepEqual(of("gdelt_tv"), ["b1.1", "b1.2", "b2.1", "b2.2", "b3.1"], "every shot has one before any has two");
  assert.deepEqual(of("gdelt_news"), of("gdelt_tv"));
  assert.match(readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../src/scout-job.ts"), "utf8"), /const share = locShare\(gdeltShare\(requests\)\);[\s\S]{0,330}queriesPending: share,/);
});
