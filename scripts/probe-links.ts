/**
 * The link check (src/link-check.ts) against the real web, from CI — the
 * sandbox it's written in can't reach YouTube or the Internet Archive.
 * Public addresses only; nothing from production. Run by pushing a branch
 * named probe-links/**, or by hand ("Probe the link check").
 */
import { checkLink } from "../src/link-check.ts";

const LINKS: Array<[string, number | null]> = [
  /* The Internet Archive: a public-domain NASA film, a moment inside it and one past its end. */
  ["https://archive.org/details/Popeye_forPresident", 60],
  ["https://archive.org/details/Popeye_forPresident", 999_999],
  ["https://archive.org/details/this-item-does-not-exist-aldershot-probe", null],
  /* YouTube: a long-lived public video, and an id that isn't one. */
  ["https://www.youtube.com/watch?v=jNQXAC9IVRw", 5],
  ["https://youtu.be/zzzzzzzzzzz", null],
  /* A page, and a file that must be asked about and never fetched. */
  ["https://www.jpl.nasa.gov/missions/mariner-4", null],
  ["https://archive.org/download/Popeye_forPresident/Popeye_forPresident_512kb.mp4", null],
  ["https://en.wikipedia.org/wiki/Mariner_4", null],
];

/* What each place answered, so a surprising sentence can be read back to its cause. */
const seen = (url: string, init?: RequestInit) =>
  fetch(url, init).then((r) => {
    console.log(`    ${init?.method ?? "GET"} ${url.slice(0, 90)} → ${r.status} ${r.headers.get("content-type") ?? ""}`);
    return r;
  });

let bad = 0;
for (const [url, at] of LINKS) {
  const t0 = Date.now();
  const c = await checkLink(url, at, seen, 10_000);
  console.log(`\n${url}  (${Date.now() - t0} ms)\n  ${c.state} · ${c.where} · title=${JSON.stringify(c.title)} · who=${JSON.stringify(c.who)} · length=${c.lengthS} · inside=${c.inside} · licence=${JSON.stringify(c.licence)}\n  ${c.says}`);
  if (c.state === "unreached") bad++;
}
console.log(`\n${LINKS.length} links, ${bad} not reached`);
