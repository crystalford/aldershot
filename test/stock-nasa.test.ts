/**
 * A PICTURE FROM NASA'S LIBRARY, ON A FILM'S SHOT.
 *
 * In the person's terms: on a shot's page there is a search of NASA's
 * pictures, starting from what the shot shows. Each result says whose it
 * is. "Use this picture" copies it into the film and it is the shot's
 * picture: it plays, the camera moves on it, it is credited where the
 * film's credits go, and its page says where it was copied from. A picture
 * marked as somebody else's copyright is never offered and never copied.
 * When the library can't be reached, or has no copy small enough, the page
 * says so and nothing changes.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import {
  marked, NASA_API, NASA_FILES, NASA_TERMS, NASA_TERMS_URL, nasaFetch, nasaItemUrl, nasaPage, nasaSearch, nasaSearchUrl, nasaUrl, pickFile, readNasaSearch, STOCK_ASKED, STOCK_CARE, STOCK_HEAD, STOCK_KINDS, STOCK_NONE,
  STOCK_PROBLEMS, STOCK_SAYS, STOCK_SHOWN, STOCK_USE, stockEdit, stockRow, theirsSays,
} from "../src/stock-nasa.ts";
import { addFilmClip, clipOf, PHOTO_EDGE, PHOTO_MAX_BYTES } from "../src/film-clips.ts";
import { createFilmFromScript, editShot, filmNow, getFilmPlan, openSampleFilm } from "../src/film-store.ts";
import { pictureNeed } from "../src/film-needs.ts";
import { filmPackage } from "../src/film-export.ts";
import { shotFrame } from "../src/film-render.ts";
import { FOUND_FILE_LABEL, shotsNow, STOCK_LABEL } from "../src/film-player.ts";
import { LIB_HEAD, renderShot, stockWords } from "../src/ui/pages/film-shot.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

const src = (...p: string[]) => readFileSync(join(import.meta.dirname, "..", ...p), "utf8");
const fresh = () => {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  return { raw, db: fakeD1(raw) as unknown as D1Database };
};
const file = (id: string, size: string) => `https://${NASA_FILES}/image/${id}/${id}~${size}.jpg`;
/* One item as the library answers (read from it 11 Dec 2026), with whatever is changed. */
const item = (id: string, over: Record<string, unknown> = {}, links?: unknown[]) => ({
  href: `https://${NASA_FILES}/image/${id}/collection.json`,
  data: [{ center: "JPL", date_created: "2017-07-05T00:00:00Z", description: "The Golden Record is prepared for installation.", keywords: ["Voyager"], media_type: "image", nasa_id: id, secondary_creator: "NASA/JPL-Caltech", title: `Voyager: ${id}`, ...over }],
  links: links ?? [
    { href: file(id, "medium"), rel: "alternate", render: "image", width: 1011, height: 1280, size: 116000 },
    { href: file(id, "small"), rel: "alternate", render: "image", width: 505, height: 640, size: 34000 },
    { href: file(id, "thumb"), rel: "preview", render: "image", width: 505, height: 640, size: 34000 },
    { href: file(id, "orig"), rel: "canonical", render: "image", width: 1760, height: 2227, size: 314000 },
  ],
});
const answer = (items: unknown[]) => ({ collection: { version: "1.1", href: "http://images-api.nasa.gov/search", items, metadata: { total_hits: items.length } } });
/* A library: what it answers for each address asked, and what was asked. */
function library(pages: Record<string, { status?: number; json?: unknown; bytes?: ArrayBuffer; type?: string; length?: string } | Error>) {
  const asked: string[] = [];
  const get = async (url: string, init?: { signal?: AbortSignal }) => {
    asked.push(url);
    assert.ok(init?.signal, "every call has a deadline");
    const p = pages[url];
    if (!p) return { ok: false, status: 404, headers: { get: () => null }, json: async () => ({}), arrayBuffer: async () => new ArrayBuffer(0) };
    if (p instanceof Error) throw p;
    const status = p.status ?? 200;
    return { ok: status < 400, status, headers: { get: (k: string) => (k.toLowerCase() === "content-type" ? p.type ?? "application/json" : k.toLowerCase() === "content-length" ? p.length ?? null : null) }, json: async () => p.json, arrayBuffer: async () => p.bytes ?? new ArrayBuffer(0) };
  };
  return { get, asked };
}
const jpeg = (n: number) => new Uint8Array(n).fill(7).buffer as ArrayBuffer;

// ── reading the library ──────────────────────────────────────────────────

test("a search asks the library for stills by the words typed, and reads back what is on offer with whose each is", async () => {
  assert.equal(nasaSearchUrl("  voyager   golden record "), `https://${NASA_API}/search?q=voyager%20golden%20record&media_type=image&page_size=${STOCK_ASKED}`);
  const lib = library({ [nasaSearchUrl("voyager golden record")]: { json: answer([item("PIA21741"), item("PIA00452", { secondary_creator: undefined, date_created: "1996-09-13T00:00:00Z", title: "  Voyager   at Jupiter " })]) } });
  const found = await nasaSearch(lib.get, " voyager golden record ");
  assert.deepEqual(lib.asked, [nasaSearchUrl("voyager golden record")]);
  assert.deepEqual(found, {
    q: "voyager golden record",
    theirs: 0,
    list: [
      { id: "PIA21741", title: "Voyager: PIA21741", year: "2017", credit: "NASA/JPL-Caltech", thumb: file("PIA21741", "thumb"), page: nasaPage("PIA21741"), about: "The Golden Record is prepared for installation.", size: [1760, 2227] },
      { id: "PIA00452", title: "Voyager at Jupiter", year: "1996", credit: "NASA", thumb: file("PIA00452", "thumb"), page: nasaPage("PIA00452"), about: "The Golden Record is prepared for installation.", size: [1760, 2227] },
    ],
  });
  /* No words, no call. */
  assert.deepEqual(await nasaSearch(lib.get, "   "), { q: "", list: [], theirs: 0 });
  assert.equal(lib.asked.length, 1);
  /* A credit line that doesn't name NASA isn't taken as the credit: the terms ask for NASA to be credited. */
  assert.equal(readNasaSearch(answer([item("A1", { secondary_creator: "Ball Aerospace" })]))!.list[0].credit, "NASA");
  assert.equal(readNasaSearch(answer([item("A1", { secondary_creator: "NASA/ESA/CSA/STScI" })]))!.list[0].credit, "NASA/ESA/CSA/STScI");
});

test("a picture marked as somebody else's copyright is never offered, and the page is told how many were left out", () => {
  const read = readNasaSearch(answer([
    item("OK1"),
    item("C1", { description: "Image © 2019 Maxar Technologies." }),
    item("C2", { photographer: "Copyright John Smith" }),
    item("C3", { title: "Launch (copyrighted by SpaceX)" }),
    item("OK2", { description: "The right to copy is not at issue here." }),
  ]))!;
  assert.deepEqual([read.list.map((p) => p.id), read.theirs], [["OK1", "OK2"], 3]);
  assert.equal(marked({ description: "Credit: NASA" }), false);
  assert.equal(marked({ location: "© ESA" }), true);
});

test("what isn't a still this can use isn't offered: a video, no id, no title, no small copy on the library's own host; and no more than eight are shown, each once", () => {
  const read = readNasaSearch(answer([
    item("V1", { media_type: "video" }),
    item("bad id!"),
    item("N1", { title: "  " }),
    item("H1", {}, [{ href: "https://evil.example/x~thumb.jpg", rel: "preview", render: "image" }]),
    item("H2", {}, [{ href: `http://${NASA_FILES}/image/H2/H2~thumb.jpg`, rel: "preview", render: "image" }]),
    item("H3", {}, [{ href: `https://${NASA_FILES}/image/H3/H3~thumb.gif`, rel: "preview", render: "image" }]),
    item("H4", {}, []),
    null,
    { data: "x" },
    ...Array.from({ length: 12 }, (_, k) => item(`P${k % 4}`)),
  ]))!;
  /* H2's address was written as http: it is the library's own host, and is asked for over https. */
  assert.deepEqual(read.list.map((p) => p.id), ["H2", "P0", "P1", "P2", "P3"], "each once");
  const many = readNasaSearch(answer(Array.from({ length: 20 }, (_, k) => item(`Q${k}`))))!;
  assert.deepEqual([many.list.length, many.list[7].id], [STOCK_SHOWN, "Q7"]);
  assert.equal(read.list[0].thumb, `https://${NASA_FILES}/image/H2/H2~thumb.jpg`);
  for (const bad of [null, {}, { collection: {} }, { collection: { items: "x" } }, "text"]) assert.equal(readNasaSearch(bad), null);
  /* Only the library's two hosts, over https, with nothing odd in the address. */
  assert.equal(nasaUrl(`https://${NASA_FILES}/a.jpg`, NASA_FILES), `https://${NASA_FILES}/a.jpg`);
  for (const bad of [`https://${NASA_FILES}.evil.example/a.jpg`, `https://user@${NASA_FILES}/a.jpg`, `https://${NASA_FILES}:8443/a.jpg`, `ftp://${NASA_FILES}/a.jpg`, "//x", "", 7, `https://${NASA_API}/a.jpg`]) assert.equal(nasaUrl(bad, NASA_FILES), null, String(bad));
});

test("the file copied is the widest the library lists that a film's photo may be, and never its original taken blind", () => {
  const l = (name: string, width: number | null, size: number | null) => ({ href: file("X", name), width, size });
  assert.equal(pickFile([l("medium", 1011, 116000), l("small", 505, 34000), l("thumb", 505, 34000), l("orig", 1760, 314000)]), file("X", "orig"), "an original that fits is the best copy");
  assert.equal(pickFile([l("medium", 1280, 200000), l("orig", 6000, 40_000_000), l("large", 1920, 900000)]), file("X", "large"));
  assert.equal(pickFile([l("orig", PHOTO_EDGE + 1, 1000), l("medium", 1280, PHOTO_MAX_BYTES + 1), l("small", 640, 50000)]), file("X", "small"));
  assert.equal(pickFile([l("thumb", 320, 9000)]), null, "a thumbnail is not a film's still");
  /* No sizes given: the medium copy by name, then the small; never the original. */
  assert.equal(pickFile([l("orig", null, null), l("small", null, null), l("medium", null, null)]), file("X", "medium"));
  assert.equal(pickFile([l("orig", null, null), l("small", null, null)]), file("X", "small"));
  assert.equal(pickFile([l("orig", null, null)]), null);
  assert.equal(pickFile([]), null);
});

test("using a picture asks for the item again by its id, then its file; and refuses what it shouldn't keep", async () => {
  const pages = { [nasaItemUrl("PIA21741")]: { json: answer([item("PIA21741x"), item("PIA21741")]) }, [file("PIA21741", "orig")]: { bytes: jpeg(314000), type: "image/jpeg", length: "314000" } };
  const lib = library(pages);
  const got = await nasaFetch(lib.get, "PIA21741");
  assert.deepEqual(lib.asked, [nasaItemUrl("PIA21741"), file("PIA21741", "orig")]);
  assert.ok("picture" in got);
  assert.deepEqual([got.picture.id, got.picture.credit, got.mime, got.bytes.byteLength, got.from], ["PIA21741", "NASA/JPL-Caltech", "image/jpeg", 314000, file("PIA21741", "orig")]);
  /* An id that isn't one calls nobody. */
  const none = library({});
  for (const bad of ["", "../etc", "a/b", "x?y=1", "a".repeat(200)]) assert.deepEqual(await nasaFetch(none.get, bad), { problem: "gone" }, bad);
  assert.equal(none.asked.length, 0);
  const tried = async (over: Parameters<typeof library>[0], id = "PIA21741") => nasaFetch(library({ ...pages, ...over }).get, id);
  /* Not there; only a near id; a video. */
  assert.deepEqual(await tried({ [nasaItemUrl("PIA21741")]: { json: answer([]) } }), { problem: "gone" });
  assert.deepEqual(await tried({ [nasaItemUrl("PIA21741")]: { json: answer([item("PIA21741x")]) } }), { problem: "gone" });
  assert.deepEqual(await tried({ [nasaItemUrl("PIA21741")]: { json: answer([item("PIA21741", { media_type: "video" })]) } }), { problem: "gone" });
  /* Somebody else's: not copied, and its file is never asked for. */
  const theirs = library({ ...pages, [nasaItemUrl("PIA21741")]: { json: answer([item("PIA21741", { description: "© ESA" })]) } });
  assert.deepEqual(await nasaFetch(theirs.get, "PIA21741"), { problem: "theirs" });
  assert.deepEqual(theirs.asked, [nasaItemUrl("PIA21741")]);
  /* The library down, slow, or answering with something else. */
  assert.deepEqual(await tried({ [nasaItemUrl("PIA21741")]: new Error("timeout") }), { problem: "away" });
  assert.deepEqual(await tried({ [nasaItemUrl("PIA21741")]: { status: 503 } }), { problem: "away" });
  assert.deepEqual(await tried({ [nasaItemUrl("PIA21741")]: { json: "<html>" } }), { problem: "away" });
  assert.deepEqual(await tried({ [file("PIA21741", "orig")]: new Error("reset") }), { problem: "away" });
  assert.deepEqual(await tried({ [file("PIA21741", "orig")]: { status: 500 } }), { problem: "away" });
  assert.deepEqual(await tried({ [file("PIA21741", "orig")]: { bytes: jpeg(0), type: "image/jpeg" } }), { problem: "away" });
  /* Not a picture, or too big whatever its listing said. */
  assert.deepEqual(await tried({ [file("PIA21741", "orig")]: { bytes: jpeg(100), type: "text/html" } }), { problem: "gone" });
  assert.deepEqual(await tried({ [file("PIA21741", "orig")]: { bytes: jpeg(10), type: "image/jpeg", length: String(PHOTO_MAX_BYTES + 1) } }), { problem: "big" });
  assert.deepEqual(await tried({ [file("PIA21741", "orig")]: { bytes: jpeg(PHOTO_MAX_BYTES + 1), type: "image/jpeg" } }), { problem: "big" });
  /* Nothing small enough listed. */
  assert.deepEqual(await tried({ [nasaItemUrl("PIA21741")]: { json: answer([item("PIA21741", {}, [{ href: file("PIA21741", "thumb"), rel: "preview", render: "image", width: 320, size: 9000 }, { href: file("PIA21741", "orig"), rel: "canonical", render: "image", width: 9000, size: 60_000_000 }])]) } }), { problem: "big" });
  /* A search that can't reach the library says so. */
  assert.deepEqual(await nasaSearch(library({ [nasaSearchUrl("x")]: new Error("down") }).get, "x"), { q: "x", problem: "away" });
  assert.deepEqual(await nasaSearch(library({ [nasaSearchUrl("x")]: { status: 500 } }).get, "x"), { q: "x", problem: "away" });
  assert.deepEqual(await nasaSearch(library({ [nasaSearchUrl("x")]: { json: { nope: 1 } } }).get, "x"), { q: "x", problem: "away" });
});

// ── on the film ──────────────────────────────────────────────────────────

test("on the shot it is a photo that plays, credited to whom the library credits, with its source and terms beside the file", async () => {
  const { raw, db } = fresh();
  const id = await createFilmFromScript(db, "u1", { title: "Voyager", script: "Voyager left in the seventies.\n\nIt is still going." });
  let p = (await getFilmPlan(db, id))!;
  const ref = { section: p.sections[0].id, i: 0 };
  assert.equal(p.sections[0].blocks[0].picture.kind, "sketch");
  const picture = { id: "PIA21741", title: "Voyager: Preparing the Golden Record", year: "2017", credit: "NASA/JPL-Caltech", thumb: file("PIA21741", "thumb"), page: nasaPage("PIA21741") };
  /* What the route does for a drawn shot: it becomes a shot of something real, called what the picture is called. */
  assert.deepEqual(stockEdit(picture), { kind: "wanted", what: "Voyager: Preparing the Golden Record" });
  assert.equal(await editShot(db, id, p, ref, stockEdit(picture), 1000), 1);
  p = (await getFilmPlan(db, id))!;
  assert.deepEqual(stockRow(picture), { credit: "NASA/JPL-Caltech", url: nasaPage("PIA21741"), licence: NASA_TERMS, note: "NASA’s library · Voyager: Preparing the Golden Record" });
  await addFilmClip(db, { projectId: id, ref, key: "u/u1/films/f/clips/s1-0-1.jpg", mime: "image/jpeg", durMs: null, stock: stockRow(picture) }, 2000);
  /* Beside the file. */
  assert.deepEqual({ ...(raw.prepare("SELECT credit, from_url, licence, note FROM film_clips").get() as object) }, { credit: "NASA/JPL-Caltech", from_url: nasaPage("PIA21741"), licence: NASA_TERMS, note: "NASA’s library · Voyager: Preparing the Golden Record" });
  const now = await filmNow(db, id, p);
  assert.deepEqual(clipOf(now.clips, ref)!.stock, { credit: "NASA/JPL-Caltech", url: nasaPage("PIA21741"), licence: NASA_TERMS });
  const b = now.film.sections[0].blocks[0];
  /* The shot is made: nothing asks Scout or Sketch for it any more. */
  assert.deepEqual([b.picture.kind, b.picture.what, pictureNeed(b)], ["wanted", "Voyager: Preparing the Golden Record", "done"]);
  /* It plays as a photo, credited on the picture while the film's credits are on, and in the roll. */
  const list = shotsNow(now);
  assert.deepEqual([list[0].look, list[0].photo, list[0].image, list[0].credit, list[0].by], ["picture", true, "/media/u/u1/films/f/clips/s1-0-1.jpg", "Credit: NASA/JPL-Caltech", "Credit: NASA/JPL-Caltech"]);
  /* The page's player says what it is, and no longer that it is the person's own file. */
  assert.equal(list[0].label, STOCK_LABEL);
  const quiet = shotsNow({ ...now, wide: { ...now.wide, credits: false } });
  assert.equal(quiet[0].credit, null);
  assert.ok(quiet[quiet.length - 1].roll!.includes("Credit: NASA/JPL-Caltech"), "with credits off the picture, it is in the roll at the end");
  /* On the frame the credit sits on a dark plate, to be read over whatever the picture is. */
  const frame = shotFrame(list[0], { [list[0].image!]: "data:image/jpeg;base64,AAAA" });
  assert.ok(frame.includes(`<rect x="24" y="488" width="${Math.round("Credit: NASA/JPL-Caltech".length * 8.6) + 24}" height="32" rx="6" fill="rgba(0,0,0,0.6)"/><text x="36" y="510"`) && frame.includes('fill="#ECECF1">Credit: NASA/JPL-Caltech<'));
  /* In the package: the credits name it with its page and its terms, and the manifest says where the shot's picture was copied from. */
  const files = filmPackage("Voyager", "", now.film, { shots: list, claims: [], wide: now.wide } as never, new Date(0));
  const credits = files.find((x) => x.name === "credits.md")!.data as string;
  assert.ok(credits.includes(`— NASA/JPL-Caltech  \n  Voyager: Preparing the Golden Record  \n  ${nasaPage("PIA21741")}  \n  ${NASA_TERMS}`), credits);
  const manifest = JSON.parse(files.find((x) => x.name === "manifest.json")!.data as string) as { shots: Array<{ credit: string | null; copiedFrom?: { page: string; terms: string } }> };
  assert.deepEqual([manifest.shots[0].credit, manifest.shots[0].copiedFrom], ["NASA/JPL-Caltech", { page: nasaPage("PIA21741"), terms: NASA_TERMS }]);
  assert.equal(manifest.shots[1].copiedFrom, undefined);
  /* A photo the person brought has no credit of this kind. */
  await addFilmClip(db, { projectId: id, ref, key: "u/u1/films/f/clips/mine.jpg", mime: "image/jpeg", durMs: null }, 3000);
  const mine = await filmNow(db, id, p);
  assert.equal(clipOf(mine.clips, ref)!.stock, null);
  assert.equal(shotsNow(mine)[0].by, null);
  assert.equal(shotsNow(mine)[0].label, FOUND_FILE_LABEL, "their own file is still said to be theirs");
});

test("a shot asked of Scout with a file on it is made, where it used to read as empty for good", async () => {
  const { db } = fresh();
  const id = await openSampleFilm(db, "u1");
  const p = (await getFilmPlan(db, id))!;
  const ref = { section: "s5", i: 0 };
  const before = (await filmNow(db, id, p)).film.sections.find((s) => s.id === "s5")!.blocks[0];
  assert.deepEqual([before.picture.kind, pictureNeed(before)], ["wanted", "empty"]);
  await addFilmClip(db, { projectId: id, ref, key: "u/u1/k.mp4", mime: "video/mp4", durMs: 9000 }, 2000);
  const after = (await filmNow(db, id, p)).film.sections.find((s) => s.id === "s5")!.blocks[0];
  assert.deepEqual([after.picture.kind, after.picture.status, pictureNeed(after)], ["wanted", "have", "done"]);
});

// ── the page ─────────────────────────────────────────────────────────────

test("the shot's page: a search that starts from what the shot shows, results with whose each is, and what went wrong said plainly", async () => {
  const { db } = fresh();
  const id = await openSampleFilm(db, "u1");
  const p = (await getFilmPlan(db, id))!;
  const now = await filmNow(db, id, p);
  const page = (section: string, i: number, extra: object = {}) => renderShot({ projectId: id, film: now.film, section: now.film.sections.find((s) => s.id === section)!, i, drawings: [], edited: false, oldTake: false, ...extra });
  /* s15:0 is "The Pale Blue Dot, 1990": something real. */
  let html = page("s15", 0);
  /* One box over every library (decision 66): NASA's own heading is over its results, and isn't there until there are some. */
  assert.ok(html.includes(LIB_HEAD) && html.includes("It asks NASA and the Internet Archive.") && !html.includes(STOCK_HEAD));
  assert.match(html, new RegExp(`<form method="get" action="/p/${id}/film/shot#stock"[^>]*>\\s*<input type="hidden" name="at" value="s15:0">\\s*<input name="stock" type="search"[^>]* value="The Pale Blue Dot, 1990"`));
  assert.ok(!html.includes(STOCK_USE) && !html.includes(STOCK_CARE), "nothing searched for, nothing offered");
  /* Results. */
  const found = { q: "pale blue dot", theirs: 2, list: [{ id: "PIA00452", title: "Solar System Portrait <Earth>", year: "1996", credit: "NASA/JPL", thumb: file("PIA00452", "thumb"), page: nasaPage("PIA00452") }] };
  html = page("s15", 0, { stock: found });
  assert.match(html, new RegExp(`<form method="post" action="/p/${id}/film/shot/stock"[^>]*>\\s*<input type="hidden" name="at" value="s15:0"><input type="hidden" name="id" value="PIA00452"><input type="hidden" name="stock" value="pale blue dot">`));
  assert.ok(html.includes(`src="${file("PIA00452", "thumb")}"`) && html.includes("Solar System Portrait &lt;Earth&gt;") && html.includes("1996 · Credit: NASA/JPL") && html.includes(STOCK_USE));
  assert.ok(html.includes(theirsSays(2)) && html.includes(STOCK_CARE) && html.includes(`<a href="${NASA_TERMS_URL}" rel="noreferrer"`));
  assert.match(html, /name="stock" type="search"[^>]* value="pale blue dot"/);
  assert.ok(html.includes(STOCK_HEAD) && html.includes(STOCK_SAYS), "NASA's results under NASA's own heading");
  /* Nothing found; the library away; a picture that couldn't be used. */
  assert.ok(page("s15", 0, { stock: { q: "zzz", theirs: 0, list: [] } }).includes(STOCK_NONE));
  assert.ok(page("s15", 0, { stock: { q: "zzz", problem: "away" } }).includes(STOCK_PROBLEMS.away));
  html = page("s15", 0, { stock: found, stockWhy: "theirs" });
  assert.ok(html.includes(STOCK_PROBLEMS.theirs) && html.includes(STOCK_USE));
  assert.ok(!page("s15", 0, { stockWhy: "toString" }).includes('role="status" data-content style="margin-top:10px'), "a reason that isn't one says nothing");
  /* A drawing nobody described starts the search from its line. */
  assert.deepEqual([stockWords("A drawing for “Voyager left in the seventies”"), stockWords("A drawing for “Voyager left in the seventies and went on past…”"), stockWords("Kepler’s Somnium, 1634 — the title page"), stockWords("x".repeat(300)).length], ["Voyager left in the seventies", "Voyager left in the seventies and went on past", "Kepler’s Somnium, 1634", 100]);
  /* Offered for a drawing too; not for a shot of you, a title card or a hold. */
  assert.deepEqual([...STOCK_KINDS], ["sketch", "gen", "wanted", "found", "archive"]);
  assert.ok(page("s3", 1).includes(LIB_HEAD));
  for (const [s, i] of [["s2", 2], ["s3", 0], ["s2", 1]] as const) assert.ok(!page(s, i).includes(LIB_HEAD), `${s}:${i}`);
  /* A stock still on the shot says whose it is and where it came from. */
  const clip = { id: "c1", ref: { section: "s15", i: 0 }, key: "u/u1/x.jpg", mime: "image/jpeg", durMs: null, at: 1, fromMs: 0, sourceId: null, note: "NASA’s library · Solar System Portrait", ownSound: false, stock: { credit: "NASA/JPL", url: nasaPage("PIA00452"), licence: NASA_TERMS } };
  html = page("s15", 0, { clip });
  assert.ok(html.includes("NASA’s library · Solar System Portrait · Credit: NASA/JPL") && html.includes(`<a href="${nasaPage("PIA00452")}" rel="noreferrer"`));
});

test("the routes: the search is made only when asked for, the picture is fetched by its id, and a drawn shot is turned before the file goes on", () => {
  const index = src("src", "index.ts");
  /* The search itself, with the library's video beside it, is pinned in test/stock-video.test.ts. */
  assert.ok(index.includes('stockVideo: stockFound?.[1] ?? null, archive: stockFound?.[2] ?? null, reels: STOCK_KINDS.includes(shotB.picture.kind) ? await filmReels(c.env.DB, project.id) : [], stockWhy: c.req.query("stockwhy") ?? null,'));
  const route = index.slice(index.indexOf('app.post("/p/:id/film/shot/stock"'), index.indexOf('app.post("/p/:id/film/shot/stock/video"'));
  assert.match(route, /const project = await getProject\(c\.env\.DB, c\.req\.param\("id"\) \?\? "", user\.id\);\n  if \(!project\) return c\.notFound\(\);/);
  assert.ok(route.includes("if (!b || !STOCK_KINDS.includes(b.picture.kind)) return c.redirect(back, 303);"));
  assert.ok(route.includes('const got = await nasaFetch((u, init) => fetch(u, init), text("id"));'));
  assert.ok(route.includes('if ("problem" in got) return c.redirect(`${back}&stock=${encodeURIComponent(text("stock").slice(0, STOCK_Q_MAX))}&stockwhy=${got.problem}#stock`, 303);'));
  const put = route.indexOf("await c.env.MEDIA.put(key, got.bytes"), turn = route.indexOf("if (!CLIP_KINDS.includes(b.picture.kind)) await editShot(c.env.DB, project.id, plan, ref, stockEdit(got.picture));"), add = route.indexOf("stock: stockRow(got.picture) });");
  assert.ok(put > 0 && turn > put && add > turn, "the file is stored, then the shot is turned, then the row is written");
  assert.ok(route.includes("u/${user.id}/films/${project.id}/clips/"));
  /* Nothing here is a model call, and nothing is fetched from an address the page sent. */
  const reader = src("src", "stock-nasa.ts");
  assert.doesNotMatch(reader, /callRouted|env\.AI|resolveFor/);
  assert.ok(reader.includes("await get(nasaSearchUrl(said, media), { signal: AbortSignal.timeout(STOCK_WAIT_MS) })") && reader.includes("await get(nasaItemUrl(id), { signal: AbortSignal.timeout(STOCK_WAIT_MS) })") && reader.includes("await get(from, { signal: AbortSignal.timeout(STOCK_FILE_WAIT_MS) })"));
});
