/**
 * GDELT TV, ONE TEST CALL (spec 18: "one test call first — live status
 * unconfirmed in 2026"), from CI: the sandbox it's written in can't reach
 * GDELT. Public data only. Run by hand ("Probe the link check" runs it too).
 * Prints what came back, and exits non-zero when the adapter could not read it.
 */
import { gdeltAdapter, gdeltUrl } from "../src/scout-gdelt.ts";

const QUERIES = ["climate change", "interest rates"];
let failed = 0;
for (const q of QUERIES) {
  console.log(`\n${gdeltUrl(q)}`);
  try {
    const found = await gdeltAdapter().search(q, "direct");
    console.log(`  ${found.length} clip(s) for "${q}"`);
    for (const c of found.slice(0, 3)) {
      console.log(`  · ${c.channel ?? "?"} · ${c.title} · ${c.publishedAt ? new Date(c.publishedAt).toISOString().slice(0, 10) : "no date"}\n    ${c.url}\n    “${(c.description ?? "").slice(0, 140)}”`);
    }
    if (!found.length) failed++;
  } catch (e) {
    failed++;
    console.log(`  ✗ ${e instanceof Error ? e.message : String(e)}`);
    /* What the API itself said, so a changed shape can be read off the log. */
    const res = await fetch(gdeltUrl(q, 2)).catch((err) => err as Error);
    if (res instanceof Response) console.log(`  HTTP ${res.status}: ${(await res.text()).slice(0, 600).replace(/\s+/g, " ")}`);
    else console.log(`  unreachable: ${res.message}`);
  }
}
console.log(failed ? `\n✗ GDELT TV: ${failed} of ${QUERIES.length} searches found nothing or failed` : `\n✓ GDELT TV answered both searches`);
process.exit(failed ? 1 : 0);
