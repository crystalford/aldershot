/**
 * A PASTED LINK, CHECKED (src/link-check.ts) — the canvas's "Scout will check
 * it's the right second".
 *
 * Against a stand-in web: what each place is asked, what comes back, and the
 * sentence. Three answers kept apart — there, gone, not reached — and two
 * things never done: reading the words, and fetching a video or sound file
 * (invariant 9).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { checkLink, licenceName, pageTitle, says, seconds, type LinkCheck } from "../src/link-check.ts";
import { filmNow, getFilmPlan, openSampleFilm, pasteLink, recordLinkCheck } from "../src/film-store.ts";
import { findFrom } from "../src/film-crew.ts";
import { filmReceipts } from "../src/film-receipts.ts";
import { playerShots } from "../src/film-player.ts";
import { renderShot } from "../src/ui/pages/film-shot.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

type Call = { url: string; method: string; range: string | null };
function web(answer: (c: Call) => Response | Promise<Response>) {
  const calls: Call[] = [];
  const f = async (url: string, init?: RequestInit) => {
    const c = { url, method: init?.method ?? "GET", range: new Headers(init?.headers).get("range") };
    calls.push(c);
    return answer(c);
  };
  return { f, calls };
}
const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json" } });

test("YouTube: asked through its own oEmbed, never the video — there with its name and channel, gone, or not reached", async () => {
  const ok = web(() => json({ title: "Man in Space", author_name: "Disney" }));
  for (const url of ["https://www.youtube.com/watch?v=abc123&t=192s", "https://youtu.be/abc123?t=5", "https://m.youtube.com/shorts/abc123"]) {
    const c = await checkLink(url, 192, ok.f);
    assert.deepEqual([c.state, c.where, c.title, c.who, c.lengthS, c.inside], ["there", "YouTube", "Man in Space", "Disney", null, null], url);
  }
  assert.ok(ok.calls.every((x) => x.url === "https://www.youtube.com/oembed?format=json&url=https%3A%2F%2Fwww.youtube.com%2Fwatch%3Fv%3Dabc123"), "asked about the video, by its id, and nothing else");
  const c = await checkLink("https://youtu.be/abc123", 192, ok.f);
  assert.equal(c.says, "Checked: it’s “Man in Space”, Disney, on YouTube.");
  for (const status of [400, 401, 403, 404]) assert.equal((await checkLink("https://youtu.be/x", 0, web(() => json({}, status)).f)).state, "gone");
  assert.equal((await checkLink("https://youtu.be/x", 0, web(() => json({}, 500)).f)).state, "unreached");
  assert.equal((await checkLink("https://youtu.be/x", 0, web(() => { throw new Error("offline"); }).f)).state, "unreached");
  assert.equal((await checkLink("https://youtu.be/x", 0, web(() => json({}, 404)).f)).says, "Not there: YouTube says it doesn’t exist or isn’t public.");
});

test("the Internet Archive: its metadata — the title, who, how long, the licence — and the moment checked against the length", async () => {
  const item = { metadata: { title: "Man in Space (1955)", creator: ["Walt Disney Productions"], licenseurl: "http://creativecommons.org/licenses/by/4.0/", runtime: "00:49:12" }, files: [{ length: "12" }] };
  /* A file of the item, or its player, is the same item. */
  const byFile = web(() => json(item));
  for (const u of ["https://archive.org/download/man_in_space/man_in_space_512kb.mp4", "https://archive.org/embed/man_in_space"]) assert.equal((await checkLink(u, 0, byFile.f)).title, "Man in Space (1955)", u);
  assert.ok(byFile.calls.every((x) => x.url === "https://archive.org/metadata/man_in_space"), "asked about the item, never the file");
  const a = web(() => json(item));
  const inside = await checkLink("https://archive.org/details/man_in_space?t=1", 133, a.f);
  assert.deepEqual(a.calls.map((x) => x.url), ["https://archive.org/metadata/man_in_space"]);
  assert.deepEqual([inside.state, inside.where, inside.title, inside.who, inside.lengthS, inside.inside, inside.licence], ["there", "the Internet Archive", "Man in Space (1955)", "Walt Disney Productions", 2952, true, "CC BY 4.0"]);
  assert.equal(inside.says, "Checked: it’s “Man in Space (1955)”, Walt Disney Productions, on the Internet Archive. 2:13 is inside its 49:12. Its licence: CC BY 4.0.");
  const past = await checkLink("https://archive.org/details/man_in_space", 3600, a.f);
  assert.equal(past.inside, false);
  assert.equal(past.says, "Checked: it’s “Man in Space (1955)”, Walt Disney Productions, on the Internet Archive. The moment you gave, 60:00, is past its end — it runs 49:12. Its licence: CC BY 4.0.");
  /* No runtime: the longest file says how long. No moment given: nothing said about one. */
  const files = await checkLink("https://archive.org/details/x", null, web(() => json({ metadata: { title: "x" }, files: [{ length: "61.5" }, { length: "3723" }, { length: "nope" }] })).f);
  assert.deepEqual([files.lengthS, files.inside, files.licence], [3723, null, null]);
  assert.equal((await checkLink("https://archive.org/details/x", 0, web(() => json({})).f)).state, "gone", "an id the Archive has no metadata for");
});

test("anywhere else: asked what it is first, and only a page is read — a video or sound file is never fetched", async () => {
  const page = '<html><head><title>Ignored &amp; old</title><meta property="og:title" content="Mariner 4 &amp; the first picture"></head><body>…</body></html>';
  const html = web((c) => (c.method === "HEAD" ? new Response(null, { headers: { "content-type": "text/html; charset=utf-8" } }) : new Response(page, { headers: { "content-type": "text/html" } })));
  const c = await checkLink("https://www.jpl.nasa.gov/mariner-4", 0, html.f);
  assert.deepEqual([c.state, c.where, c.title], ["there", "jpl.nasa.gov", "Mariner 4 & the first picture"]);
  assert.deepEqual(html.calls.map((x) => [x.method, x.range]), [["HEAD", null], ["GET", "bytes=0-65535"]]);
  const file = web(() => new Response(null, { headers: { "content-type": "video/mp4" } }));
  const v = await checkLink("https://example.org/film.mp4", 10, file.f);
  assert.equal(v.state, "there");
  assert.deepEqual(file.calls.map((x) => x.method), ["HEAD"], "invariant 9: a video is asked about, never fetched");
  assert.equal(v.says, "Checked: it’s there, on example.org.");
  assert.equal((await checkLink("https://example.org/x", 0, web(() => new Response(null, { status: 404 })).f)).state, "gone");
  assert.equal((await checkLink("https://example.org/x", 0, web(() => new Response(null, { status: 503 })).f)).state, "unreached");
  /* A server that won't answer HEAD — or turns it away as a robot — still gets its page asked for, once. */
  for (const status of [403, 405, 501]) {
    const noHead = web((c) => (c.method === "HEAD" ? new Response(null, { status }) : new Response("<title>Fine</title>", { headers: { "content-type": "text/html" } })));
    assert.equal((await checkLink("https://example.org/x", 0, noHead.f)).title, "Fine", String(status));
  }
  const walled = web(() => new Response(null, { status: 403 }));
  assert.equal((await checkLink("https://example.org/x", 0, walled.f)).state, "unreached", "turned away twice is not reached — not gone");
  /* A server that ignores the range isn't read past 64 KB. */
  let sent = 0;
  const flood = web((c) =>
    c.method === "HEAD"
      ? new Response(null, { headers: { "content-type": "text/html" } })
      : new Response(new ReadableStream({ pull(ctl) { if (sent > 5_000_000) return ctl.close(); sent += 16_384; ctl.enqueue(new TextEncoder().encode(sent === 16_384 ? "<title>Big</title>" + "x".repeat(16_366) : "x".repeat(16_384))); } }), { headers: { "content-type": "text/html" } }),
  );
  assert.equal((await checkLink("https://example.org/big", 0, flood.f)).title, "Big");
  assert.ok(sent <= 65_536 + 3 * 16_384, `read ${sent} bytes of a page that wouldn't stop`);
  /* Not a URL at all: not reached, and said so. */
  assert.equal((await checkLink("not a url", 0, html.f)).says, "Couldn’t reach it to check. It stays linked as you pasted it.");
});

test("the pieces: licences by name, lengths as the Archive writes them, a page's own title", () => {
  assert.equal(licenceName("https://creativecommons.org/publicdomain/mark/1.0/"), "Public domain");
  assert.equal(licenceName("http://creativecommons.org/licenses/publicdomain/"), "Public domain", "as the Archive writes it (measured)");
  assert.equal(licenceName("http://creativecommons.org/publicdomain/zero/1.0/"), "CC0, public domain");
  assert.equal(licenceName("https://creativecommons.org/licenses/by-nc-sa/3.0/us/"), "CC BY-NC-SA 3.0");
  assert.equal(licenceName("https://example.org/terms"), null);
  assert.equal(licenceName(null), null);
  assert.deepEqual(["1:02:03", "62:03", "3723", "3723.5", "", "soon", "1:2:3:4"].map(seconds), [3723, 3723, 3723, 3723.5, null, null, null]);
  assert.equal(pageTitle("<title>\n  A   page  </title>"), "A page");
  assert.equal(pageTitle('<meta content="Second way" property="og:title">'), "Second way");
  assert.equal(pageTitle("<p>no title</p>"), null);
  const base: Omit<LinkCheck, "says"> = { state: "there", where: "x.org", title: null, who: null, lengthS: null, atS: null, inside: null, licence: null };
  assert.equal(says({ ...base, title: "T" }), "Checked: it’s “T” on x.org.");
});

test("in the film: a pasted link carries what checking it found — its name where the link is shown — and its words are still nobody's checked", async () => {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  const db = fakeD1(raw) as unknown as D1Database;
  const id = await openSampleFilm(db, "u1");
  const plan = (await getFilmPlan(db, id))!;
  const url = "https://archive.org/details/somnium";
  assert.equal(await pasteLink(db, id, plan, { section: "s5", i: 0 }, { url, atS: 40 }, 1000), 1);
  const before = (await filmNow(db, id, plan)).finds.find((f) => f.url === url)!;
  assert.equal(before.check, undefined);
  assert.equal(findFrom(before), "Your link, not checked by Aldershot");
  const check = await checkLink(url, 40, web(() => json({ metadata: { title: "Somnium", creator: "Kepler", runtime: "10:00" } })).f);
  await recordLinkCheck(db, id, url, check, 2000);
  const now = await filmNow(db, id, plan);
  const f = now.finds.find((x) => x.url === url)!;
  assert.deepEqual(f.check, check);
  assert.equal(findFrom(f), "Your link: Somnium · Kepler");
  /* Checked again later: the newest is the one shown. */
  await recordLinkCheck(db, id, url, { ...check, state: "gone", says: "Not there: the Internet Archive says it doesn’t exist or isn’t public." }, 3000);
  const again = (await filmNow(db, id, plan)).finds.find((x) => x.url === url)!;
  assert.equal(again.check!.state, "gone");
  assert.equal(findFrom(again), "Your link, not checked by Aldershot", "gone isn't a name to go by");
  /* On the shot, under the link. */
  const html = renderShot({ projectId: id, film: now.film, section: now.film.sections.find((s) => s.id === "s5")!, i: 0, drawings: [], edited: false, link: { find: f } } as never);
  assert.ok(html.includes("Checked: it’s “Somnium”, Kepler, on the Internet Archive. 0:40 is inside its 10:00."));
  /* Its words: still nobody's checked. */
  const page = filmReceipts({ title: "t", claim: null, shots: playerShots(now.film, { finds: now.finds }), finds: now.finds, claims: [] });
  const r = page.receipts.find((x) => x.url === url);
  if (r) assert.equal(r.says, "Nobody checked this against the source.");
});
