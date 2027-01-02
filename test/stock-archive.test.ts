/**
 * THE INTERNET ARCHIVE, PUBLIC DOMAIN AND CREATIVE COMMONS ONLY
 * (src/stock-archive.ts): what is offered, what is copied, and what the shot's
 * page says.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import {
  ARCHIVE_CARE, ARCHIVE_HEAD, ARCHIVE_NONE, ARCHIVE_PROBLEMS, ARCHIVE_USE, archiveLicence, archiveRow, archiveSearch, archiveSearchUrl, archiveVideo, pickArchiveFile, readArchiveSearch,
} from "../src/stock-archive.ts";
import { CLIP_MAX_BYTES } from "../src/film-clips.ts";
import { namedByStock } from "../src/stock-nasa.ts";
import { filmNow, getFilmPlan, openSampleFilm } from "../src/film-store.ts";
import { renderShot } from "../src/ui/pages/film-shot.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

const PD = "http://creativecommons.org/publicdomain/mark/1.0/";
const doc = (id: string, licenseurl: unknown = PD, extra: object = {}) => ({ identifier: id, title: `Film ${id}`, year: "1952", creator: "Jam Handy Organization", licenseurl, ...extra });
const res = (status: number, body: unknown, headers: Record<string, string> = {}, url?: string) => ({
  ok: status >= 200 && status < 300,
  status,
  url,
  headers: { get: (k: string) => headers[k.toLowerCase()] ?? null },
  json: async () => body,
  body: new ReadableStream<Uint8Array>({ start(c) { c.enqueue(new Uint8Array([1, 2, 3])); c.close(); } }),
});

test("which licences a film may be made with: public domain and CC BY; not BY-SA, NC or ND, not nothing", () => {
  assert.deepEqual(archiveLicence(PD), { licence: "Public domain", licenceUrl: "https://creativecommons.org/publicdomain/mark/1.0/" });
  assert.equal(archiveLicence("https://creativecommons.org/publicdomain/zero/1.0/")?.licence, "Public domain");
  assert.equal(archiveLicence("http://creativecommons.org/licenses/by/4.0/")?.licence, "CC BY 4.0");
  assert.equal(archiveLicence(["https://creativecommons.org/licenses/by/3.0/us/"])?.licence, "CC BY 3.0");
  for (const no of ["https://creativecommons.org/licenses/by-sa/3.0/us/", "http://creativecommons.org/licenses/by-nc/4.0/", "http://creativecommons.org/licenses/by-nd/4.0/", "http://creativecommons.org/licenses/by-nc-sa/3.0/", "", null, undefined, "public domain", "https://example.com/licenses/by/4.0/", "https://creativecommons.org.evil.com/licenses/by/4.0/"])
    assert.equal(archiveLicence(no), null, String(no));
});

test("the search asks the Archive for moving pictures under those licences only, and reads only items that say so", () => {
  const u = decodeURIComponent(archiveSearchUrl('car "safety" film'));
  assert.ok(u.startsWith("https://archive.org/advancedsearch.php?q="));
  assert.ok(u.includes("mediatype:movies"));
  assert.ok(u.includes("AND licenseurl:*creativecommons*"));
  assert.ok(!u.includes('"safety"'), "a quote in the words can't end the query");
  /* No slash, colon or bracket of the person's reaches the index's query language. */
  assert.ok(!decodeURIComponent(archiveSearchUrl("a/b (c) title:x")).includes("a/b") && !decodeURIComponent(archiveSearchUrl("title:x")).includes("title:x"));
  const list = readArchiveSearch({ response: { docs: [doc("a"), doc("b", "http://creativecommons.org/licenses/by-nc/4.0/"), doc("c", null), doc("a"), doc("bad id!"), doc("d", PD, { title: ["Listed title"] })] } })!;
  assert.deepEqual(list.map((x) => x.id), ["a", "d"]);
  assert.deepEqual(list[0], { id: "a", title: "Film a", year: "1952", credit: "Jam Handy Organization", thumb: "https://archive.org/services/img/a", page: "https://archive.org/details/a", licence: "Public domain", licenceUrl: "https://creativecommons.org/publicdomain/mark/1.0/" });
  assert.equal(list[1].title, "Listed title");
  assert.equal(readArchiveSearch({ nope: 1 }), null);
});

test("the file copied is the largest MP4 a shot's clip may be", () => {
  const files = [
    { name: "a.ogv", size: "1000" },
    { name: "a_512kb.mp4", format: "512Kb MPEG4", size: "20000000" },
    { name: "a.mp4", format: "h.264", size: String(CLIP_MAX_BYTES + 1) },
    { name: "a_small.mp4", size: "5000000" },
    { name: "../x.mp4", size: "30000000" },
  ];
  assert.deepEqual(pickArchiveFile(files), { name: "a_512kb.mp4", size: 20000000 });
  assert.equal(pickArchiveFile([{ name: "a.mp4", size: String(CLIP_MAX_BYTES + 1) }]), null);
  assert.equal(pickArchiveFile("nope"), null);
});

test("ACCEPTANCE: a clip is copied only after the item, read again by its id, says its licence, from the Archive, at the length it said", async () => {
  const meta = (licenseurl: unknown, files: unknown[] = [{ name: "a_512kb.mp4", size: "3" }]) => ({ metadata: { identifier: "a", title: "Film a", creator: "Prelinger", licenseurl }, files });
  const asked: string[] = [];
  const get = (m: unknown, file: ReturnType<typeof res>) => async (u: string) => { asked.push(u); return u.includes("/metadata/") ? res(200, m) : file; };
  const mp4 = res(200, null, { "content-type": "video/mp4", "content-length": "3" }, "https://ia800.us.archive.org/1/items/a/a_512kb.mp4");
  const ok = await archiveVideo(get(meta(PD), mp4), "a");
  assert.ok("item" in ok, JSON.stringify(ok));
  if ("item" in ok) {
    assert.equal(ok.size, 3);
    assert.equal(ok.from, "https://archive.org/download/a/a_512kb.mp4");
    assert.deepEqual(archiveRow(ok.item), { credit: "Prelinger", url: "https://archive.org/details/a", licence: "Public domain (https://creativecommons.org/publicdomain/mark/1.0/)", note: "Internet Archive · Film a" });
  }
  assert.deepEqual(asked, ["https://archive.org/metadata/a", "https://archive.org/download/a/a_512kb.mp4"]);
  /* What the item says now decides, not what the search said. */
  assert.deepEqual(await archiveVideo(get(meta("http://creativecommons.org/licenses/by-nc/4.0/"), mp4), "a"), { problem: "anot" });
  assert.deepEqual(await archiveVideo(get(meta(undefined), mp4), "a"), { problem: "anot" });
  assert.deepEqual(await archiveVideo(get({ metadata: { identifier: "other", title: "Other", licenseurl: PD }, files: [{ name: "a_512kb.mp4", size: "3" }] }, mp4), "a"), { problem: "agone" }, "an answer about another item is not this one");
  assert.deepEqual(await archiveVideo(get(meta(PD, [{ name: "a.mp4", size: String(CLIP_MAX_BYTES + 5) }]), mp4), "a"), { problem: "abig" });
  assert.deepEqual(await archiveVideo(get(meta(PD, [{ name: "a.ogv", size: "3" }]), mp4), "a"), { problem: "agone" });
  /* A file from somewhere else, of another kind, or of another length is not kept. */
  assert.deepEqual(await archiveVideo(get(meta(PD), res(200, null, { "content-type": "video/mp4", "content-length": "3" }, "https://evil.example/a.mp4")), "a"), { problem: "aaway" });
  assert.deepEqual(await archiveVideo(get(meta(PD), res(200, null, { "content-type": "text/html", "content-length": "3" })), "a"), { problem: "aaway" });
  assert.deepEqual(await archiveVideo(get(meta(PD), res(200, null, { "content-type": "video/mp4", "content-length": "2" })), "a"), { problem: "aaway" });
  assert.deepEqual(await archiveVideo(get(meta(PD), mp4), "../etc"), { problem: "agone" });
  assert.deepEqual(await archiveVideo(async () => { throw new Error("down"); }, "a"), { problem: "aaway" });
  /* The search, unreachable or answering something else, says so. */
  assert.deepEqual(await archiveSearch(async () => res(503, null), "cars"), { q: "cars", problem: "aaway" });
  assert.deepEqual(await archiveSearch(async () => res(200, { response: { docs: [doc("a")] } }), "  cars  "), { q: "cars", list: readArchiveSearch({ response: { docs: [doc("a")] } })! });
  /* Nothing with all of the words: it is asked once more for any of them, and says so. One word, or an answer, isn't asked twice; a second that fails leaves the first as it was. */
  const asks: string[] = [], by = (second: unknown) => async (u: string) => { /* The government's films are asked for beside the rest, and have none of these. */
    if (/collection:FedFlix/.test(decodeURIComponent(u))) return res(200, { response: { docs: [] } });
    asks.push(decodeURIComponent(u)); return asks.length === 1 ? res(200, { response: { docs: [] } }) : (second as never); };
  const loose = await archiveSearch(by(res(200, { response: { docs: [doc("a")] } })) as never, "the farmers of Kansas dust");
  assert.deepEqual([asks.length, "some" in loose && loose.some, "list" in loose && loose.list.length], [2, true, 1]);
  assert.ok(asks[0]!.includes("(the farmers of Kansas dust) AND") && asks[1]!.includes("(farmers OR Kansas OR dust) AND"), asks[1]);
  asks.length = 0;
  assert.deepEqual([await archiveSearch(by(res(503, null)) as never, "farmers Kansas")], [{ q: "farmers Kansas", list: [] }]);
  asks.length = 0;
  await archiveSearch(by(null) as never, "the farmers");
  assert.equal(asks.length, 1);
  /* A shot the Archive named is renamed by the next clip, as one NASA named is. */
  assert.equal(namedByStock("Film a", ["Internet Archive · Film a"]), true);
});

test("the shot's page: the Archive's films under NASA's, with each one's licence, and what went wrong said plainly", async () => {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  const db = fakeD1(raw) as unknown as D1Database;
  const id = await openSampleFilm(db, "u1");
  const now = await filmNow(db, id, (await getFilmPlan(db, id))!);
  const page = (extra: object = {}) => renderShot({ projectId: id, film: now.film, section: now.film.sections.find((s) => s.id === "s15")!, i: 0, drawings: [], edited: false, oldTake: false, ...extra });
  assert.ok(!page().includes(ARCHIVE_HEAD), "nothing searched, nothing shown");
  const list = readArchiveSearch({ response: { docs: [doc("a"), doc("b", "https://creativecommons.org/licenses/by/4.0/")] } })!;
  const html = page({ archive: { q: "cars", list } });
  assert.ok(html.includes(ARCHIVE_HEAD) && html.includes(ARCHIVE_CARE));
  assert.ok(html.indexOf('id="stock"') < html.indexOf('id="archive"'), "under NASA's");
  assert.match(html, new RegExp(`<form method="post" action="/p/${id}/film/shot/archive"[^>]*>\\s*<input type="hidden" name="at" value="s15:0"><input type="hidden" name="aid" value="a"><input type="hidden" name="stock" value="cars">`));
  assert.match(html, /<a data-content href="https:\/\/creativecommons\.org\/licenses\/by\/4\.0\/"[^>]*>CC BY 4\.0<\/a>/);
  assert.equal(html.split(`>${ARCHIVE_USE}</button>`).length - 1, 2);
  assert.ok(page({ archive: { q: "cars", list: [] } }).includes(ARCHIVE_NONE));
  assert.ok(page({ archive: { q: "cars", problem: "aaway" } }).includes(ARCHIVE_PROBLEMS.aaway));
  assert.ok(page({ archive: { q: "cars", list }, stockWhy: "anot" }).includes(ARCHIVE_PROBLEMS.anot));
});
