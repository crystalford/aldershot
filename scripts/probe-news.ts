/**
 * GDELT NEWS, ONE TEST CALL, AND A FEW ARTICLES READ (src/scout-news.ts),
 * from CI: the sandbox it's written in can't reach GDELT or the news sites.
 * Public data only. Prints what each search found and, for the first few
 * articles, whether robots.txt let them be read and how many paragraphs came
 * out — never their text. Exits non-zero when a search failed or nothing
 * could be read.
 */
import { newsAdapter, newsUrl, readArticle } from "../src/scout-news.ts";
import { vttToWords } from "../src/vtt.ts";

const QUERIES = ["interest rates", "housing crisis"];
const adapter = newsAdapter();
let failed = 0;
let read = 0;
for (const q of QUERIES) {
  console.log(`\n${newsUrl(q)}`);
  try {
    const found = await adapter.search(q, "direct");
    console.log(`  ${found.length} article(s) for "${q}"`);
    if (!found.length) failed++;
    for (const c of found.slice(0, 5)) {
      const r = await readArticle(c.url);
      const words = r.ok ? vttToWords(r.text).length : 0;
      if (r.ok) read++;
      console.log(`  · ${c.channel ?? "?"} · ${c.publishedAt ? new Date(c.publishedAt).toISOString().slice(0, 10) : "no date"} · ${c.title.slice(0, 90)}\n    ${r.ok ? `read: ${words} words, ${r.text.split("\n\n").length - 1} cues` : `not read: ${r.why} (${r.status})`}`);
    }
  } catch (e) {
    failed++;
    console.log(`  ✗ ${e instanceof Error ? e.message : String(e)}`);
  }
}
console.log(failed || !read ? `\n✗ GDELT news: ${failed} search(es) failed, ${read} article(s) read` : `\n✓ GDELT news answered, and ${read} article(s) were read`);
process.exit(failed || !read ? 1 : 0);
