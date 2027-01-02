/**
 * A REAL PHOTOGRAPH ON A SHOT, FROM WIKIMEDIA COMMONS (src/stock-commons.ts,
 * decision 94): searched from the shot's page, and copied only when a person
 * presses it, with its terms read again as they are then.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { COMMONS_FILES, COMMONS_NONE, COMMONS_PROBLEMS, commonsFetch, commonsFor, commonsItemUrl, commonsRow, commonsUrl } from "../src/stock-commons.ts";
import { filmNow, getFilmPlan } from "../src/film-store.ts";
import { DatabaseSync } from "node:sqlite";
import { fakeD1, schema } from "./helpers/fake-d1.ts";
import { openSampleFilm } from "../src/film-store.ts";
import { renderShot, stockWords } from "../src/ui/pages/film-shot.ts";

const page = (name: string, terms = "CC BY-SA 4.0") => ({ title: name, index: 1, imageinfo: [{ width: 2000, height: 2600, mime: "image/jpeg", thumburl: `https://${COMMONS_FILES}/t/1920px.jpg`, url: `https://${COMMONS_FILES}/a.jpg`, descriptionurl: "https://commons.wikimedia.org/wiki/File:A.jpg", extmetadata: { LicenseShortName: { value: terms }, Artist: { value: "A. Maker" } } }] });
const NAME = "File:Theodor_Adorno_1964.jpg";
const wiki = (o: { terms?: string; type?: string; size?: number; down?: boolean; gone?: boolean } = {}) => {
  const asked: string[] = [];
  const get = (async (u: string) => {
    asked.push(String(u));
    if (o.down) throw new Error("down");
    if (String(u).includes("api.php")) return new Response(JSON.stringify({ query: { pages: o.gone ? [{ title: NAME, missing: true }] : [page(NAME, o.terms)] } }));
    return new Response(new Uint8Array(o.size ?? 100), { headers: { "content-type": o.type ?? "image/jpeg" } });
  }) as unknown as typeof fetch;
  return { asked, get };
};

test("one picture is asked for again by its own name, its terms read as they are now, then its file from Wikimedia's host", async () => {
  const w = wiki(), got = await commonsFetch(w.get, NAME, 1000);
  assert.ok("picture" in got);
  assert.deepEqual(w.asked, [commonsItemUrl(NAME), `https://${COMMONS_FILES}/t/1920px.jpg`]);
  assert.deepEqual([got.mime, got.bytes.byteLength, commonsRow(got.picture)], ["image/jpeg", 100, { credit: "A. Maker, CC BY-SA 4.0", url: got.picture.page, licence: "CC BY-SA 4.0", note: "From Wikimedia Commons: Theodor Adorno 1964" }]);
  for (const bad of ["", "Theodor Adorno", "File:a|File:b", "File:<x>.jpg", "Category:Adorno"]) { const n = wiki(); assert.deepEqual(await commonsFetch(n.get, bad, 1000), { problem: "cgone" }); assert.deepEqual(n.asked, [], bad); }
  assert.deepEqual(await commonsFetch(wiki({ terms: "Fair use" }).get, NAME, 1000), { problem: "cgone" }, "no longer free");
  assert.deepEqual(await commonsFetch(wiki({ gone: true }).get, NAME, 1000), { problem: "cgone" });
  assert.deepEqual(await commonsFetch(wiki({ type: "text/html" }).get, NAME, 1000), { problem: "cgone" });
  assert.deepEqual(await commonsFetch(wiki({ size: 1001 }).get, NAME, 1000), { problem: "cgone" }, "too big to keep");
  assert.deepEqual(await commonsFetch(wiki({ down: true }).get, NAME, 1000), { problem: "caway" });
  assert.deepEqual(await commonsFor(wiki({ down: true }).get, "x"), { q: "x", problem: "caway" }, "no answer isn't nothing found");
  const s = wiki(); assert.equal(("list" in (await commonsFor(s.get, "Theodor Adorno"))), true); assert.deepEqual(s.asked, [commonsUrl("Theodor Adorno")]);
});

test("on the shot's page: a person is looked for by name, and each photograph says who made it and has its press", async () => {
  assert.equal(stockWords("Theodor Adorno, a portrait, with a line from his essay Free Time"), "Theodor Adorno");
  assert.equal(stockWords("The Ant and the Grasshopper, an old engraving"), "The Ant and the Grasshopper");
  assert.equal(stockWords("Chicken teriyaki in a takeout box"), "Chicken teriyaki in a takeout box");
  assert.equal(stockWords("Florida, seen from the air"), "Florida, seen from the air", "one word is too few to go on");
  const raw = new DatabaseSync(":memory:"); schema(raw);
  const db = fakeD1(raw) as unknown as D1Database, id = await openSampleFilm(db, "u1"), now = await filmNow(db, id, (await getFilmPlan(db, id))!);
  const show = (extra: object) => renderShot({ projectId: id, film: now.film, section: now.film.sections.find((s) => s.id === "s15")!, i: 0, drawings: [], edited: false, oldTake: false, ...extra } as never);
  const found = await commonsFor(wiki().get, "Theodor Adorno");
  const html = show({ commons: found });
  assert.ok(html.includes(`action="/p/${id}/film/shot/commons"`) && html.includes(`name="name" value="${NAME}"`) && html.includes("Credit: A. Maker, CC BY-SA 4.0") && html.includes("Use this picture"));
  assert.ok(show({ commons: { q: "x", list: [] } }).includes(COMMONS_NONE));
  assert.ok(show({ commons: { q: "x", problem: "caway" } }).includes(COMMONS_PROBLEMS.caway) && show({ stockWhy: "cgone" }).includes(COMMONS_PROBLEMS.cgone));
  assert.ok(!show({}).includes('id="commons"'));
});

test("ACCEPTANCE: a large photograph is found and taken, though its smaller copy is on Wikimedia's other host, and nowhere else is trusted", async () => {
  const at = (host: string) => ({ query: { pages: [{ ...page(NAME), imageinfo: [{ ...page(NAME).imageinfo[0], width: 7284, thumburl: `https://${host}/t/1920px.jpg` }] }] } });
  const get = (host: string) => (async (u: string) => (String(u).includes("/w/api.php") ? new Response(JSON.stringify(at(host))) : new Response(new Uint8Array(10), { headers: { "content-type": "image/jpeg" } }))) as unknown as typeof fetch;
  const found = await commonsFor(get("thumb.wikimedia.org"), "dust storm");
  assert.ok("list" in found && found.list.length === 1);
  assert.ok("bytes" in (await commonsFetch(get("thumb.wikimedia.org"), NAME, 1000)));
  for (const host of ["thumb.wikimedia.org.example.com", "example.com"]) assert.deepEqual(await commonsFetch(get(host), NAME, 1000), { problem: "cgone" });
});

test("too busy, said with a 200 and an error inside, is no answer and never “it has none”", async () => {
  const busy = (async () => new Response(JSON.stringify({ error: { code: "ratelimited" } }))) as unknown as typeof fetch;
  assert.deepEqual(await commonsFor(busy, "dust"), { q: "dust", problem: "caway" });
  assert.deepEqual(await commonsFetch(busy, NAME, 1000), { problem: "caway" });
});

test("turned away, it is left for as long as it asks to be, and asked once more", async () => {
  const waited: number[] = []; let n = 0;
  const get = (async () => (n++ ? Response.json({ query: { pages: [] } }) : new Response("slow down", { status: 429, headers: { "retry-after": "9" } }))) as unknown as typeof fetch;
  assert.deepEqual(await commonsFor(get, "x", async (ms) => void waited.push(ms)), { q: "x", list: [] });
  assert.deepEqual(waited, [9300]);
  const long: number[] = [];
  await commonsFor((async () => new Response("", { status: 429, headers: { "retry-after": "600" } })) as unknown as typeof fetch, "x", async (ms) => void long.push(ms));
  assert.deepEqual(long, [12_000], "nobody is kept longer than that");
});
