/**
 * The link check (src/link-check.ts) against the real web, from CI — the
 * sandbox it's written in can't reach YouTube or the Internet Archive.
 * Public addresses only; nothing from production. Run by pushing a branch
 * named probe-links/**, or by hand ("Probe the link check").
 */
import { checkLink } from "../src/link-check.ts";

const LINKS: Array<[string, number | null]> = [
  /* The Internet Archive: a public-domain NASA film, a moment inside it and one past its end. */
  ["https://archive.org/details/gov.archives.arc.649467", 60],
  ["https://archive.org/details/gov.archives.arc.649467", 999_999],
  ["https://archive.org/details/this-item-does-not-exist-aldershot-probe", null],
  /* YouTube: a long-lived public video, and an id that isn't one. */
  ["https://www.youtube.com/watch?v=jNQXAC9IVRw", 5],
  ["https://youtu.be/zzzzzzzzzzz", null],
  /* A page, and a file that must be asked about and never fetched. */
  ["https://www.jpl.nasa.gov/missions/mariner-4", null],
  ["https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/video/mp4/sample.mp4", null],
];

let bad = 0;
for (const [url, at] of LINKS) {
  const t0 = Date.now();
  const c = await checkLink(url, at, fetch, 10_000);
  console.log(`\n${url}  (${Date.now() - t0} ms)\n  ${c.state} · ${c.where} · title=${JSON.stringify(c.title)} · who=${JSON.stringify(c.who)} · length=${c.lengthS} · inside=${c.inside} · licence=${JSON.stringify(c.licence)}\n  ${c.says}`);
  if (c.state === "unreached") bad++;
}
console.log(`\n${LINKS.length} links, ${bad} not reached`);
