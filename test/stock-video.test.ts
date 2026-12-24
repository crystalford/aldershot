/**
 * VIDEO FROM NASA'S LIBRARY, ON A FILM'S SHOT.
 *
 * In the person's terms: the search of NASA's library on a shot's page
 * offers video under its pictures. Only video that can be used is offered:
 * one NASA keeps no copy of under 95 MB is left out, and the page says how
 * many were. "Use this clip" copies the largest copy that fits into the
 * film and it is the shot's clip: it plays, it is credited to whom the
 * library credits, and its page says where it was copied from. A video
 * marked as somebody else's copyright is never offered and never copied.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import {
  longSays, namedByStock, NASA_API, NASA_FILES, NASA_TERMS, nasaAssetUrl, nasaItemUrl, nasaPage, nasaSearchUrl, nasaVideo, nasaVideoFits, nasaVideoSearch, readNasaSearch, STOCK_CARE, STOCK_PROBLEMS, STOCK_USE, STOCK_USE_VIDEO,
  STOCK_VIDEO_HEAD, STOCK_VIDEO_NONE, STOCK_VIDEO_SAYS, STOCK_VIDEOS_SHOWN, STOCK_VIDEOS_TRIED, stockEdit, stockRow, theirsSays, VIDEO_SIZES, videoFiles,
} from "../src/stock-nasa.ts";
import { addFilmClip, CLIP_MAX_BYTES } from "../src/film-clips.ts";
import { createFilmFromScript, editShot, filmNow, getFilmPlan, openSampleFilm } from "../src/film-store.ts";
import { pictureNeed } from "../src/film-needs.ts";
import { filmPackage } from "../src/film-export.ts";
import { FOUND_FILE_LABEL, shotsNow, STOCK_CLIP_LABEL } from "../src/film-player.ts";
import { renderShot } from "../src/ui/pages/film-shot.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

const src = (...p: string[]) => readFileSync(join(import.meta.dirname, "..", ...p), "utf8");
const fresh = () => {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  return { raw, db: fakeD1(raw) as unknown as D1Database };
};
const mp4 = (id: string, size: string) => `https://${NASA_FILES}/video/${id}/${id}~${size}.mp4`;
const thumb = (id: string) => `https://${NASA_FILES}/video/${id}/${id}~thumb.jpg`;
/* One video as the library answers a search (read from it 11 Dec 2026), with whatever is changed. */
const item = (id: string, over: Record<string, unknown> = {}) => ({
  href: `https://${NASA_FILES}/video/${id}/collection.json`,
  data: [{ center: "KSC", date_created: "2020-02-06T00:00:00Z", description: "Apollo 11 launch transfer from 70mm", keywords: ["Apollo"], media_type: "video", nasa_id: id, photographer: "James Bilbrey", title: `Launch ${id}`, ...over }],
  links: [{ href: thumb(id), rel: "preview", render: "image", width: 300, height: 300, size: 11000 }, { href: `https://${NASA_FILES}/video/${id}/${id}.srt`, rel: "captions" }],
});
const answer = (items: unknown[]) => ({ collection: { version: "1.1", href: "http://images-api.nasa.gov/search", items } });
/* The list of files the library keeps for an item: it writes them as http. */
const files = (id: string, sizes: string[]) => answer([...sizes.map((s) => ({ href: `http://${NASA_FILES}/video/${id}/${id}~${s}.mp4` })), { href: `http://${NASA_FILES}/video/${id}/${id}~thumb.jpg` }, { href: `http://${NASA_FILES}/video/${id}/metadata.json` }]);
type Page = { status?: number; json?: unknown; type?: string; length?: string; body?: string } | Error;
/* A library: what it answers for each address asked ("HEAD address" for a question of size), and what was asked. */
function library(pages: Record<string, Page>) {
  const asked: string[] = [];
  const get = async (url: string, init?: { signal?: AbortSignal; method?: string }) => {
    const key = init?.method === "HEAD" ? `HEAD ${url}` : url;
    asked.push(key);
    assert.ok(init?.signal, "every call has a deadline");
    const p = pages[key];
    if (!p) return { ok: false, status: 404, headers: { get: () => null }, json: async () => ({}), arrayBuffer: async () => new ArrayBuffer(0), body: null };
    if (p instanceof Error) throw p;
    const status = p.status ?? 200;
    return {
      ok: status < 400, status,
      headers: { get: (k: string) => (k.toLowerCase() === "content-type" ? p.type ?? "application/json" : k.toLowerCase() === "content-length" ? p.length ?? null : null) },
      json: async () => p.json, arrayBuffer: async () => new ArrayBuffer(0),
      body: p.body === undefined ? null : new Blob([p.body]).stream() as ReadableStream<Uint8Array>,
    };
  };
  return { get, asked };
}
const sized = (id: string, size: string, bytes: number, type = "video/mp4"): Record<string, Page> => ({ [`HEAD ${mp4(id, size)}`]: { type, length: String(bytes) } });
const MB = 1024 * 1024;

test("a search for video reads videos and not stills, and one filed under its own id is called what its description says", () => {
  const read = readNasaSearch(answer([item("V1"), item("P1", { media_type: "image" }), item("KSC_69-71212-sRGB", { title: "KSC_69-71212-sRGB" }), item("N1", { title: "N1", description: " " }), item("T1", { description: "Copyright Someone" })]), "video")!;
  assert.deepEqual(read.list.map((p) => [p.id, p.title, p.year, p.credit, p.thumb, p.page]), [
    ["V1", "Launch V1", "2020", "NASA", thumb("V1"), nasaPage("V1")],
    ["KSC_69-71212-sRGB", "Apollo 11 launch transfer from 70mm", "2020", "NASA", thumb("KSC_69-71212-sRGB"), nasaPage("KSC_69-71212-sRGB")],
    ["N1", "N1", "2020", "NASA", thumb("N1"), nasaPage("N1")],
  ]);
  assert.equal(read.theirs, 1);
  /* A still's title is left as the library wrote it, and the same answer read for stills has no video in it. */
  assert.deepEqual(readNasaSearch(answer([item("V1"), item("P1", { media_type: "image", title: "P1" })]))!.list.map((p) => [p.id, p.title]), [["P1", "P1"]]);
  assert.equal(readNasaSearch(answer(Array.from({ length: 12 }, (_, k) => item(`Q${k}`))), "video")!.list.length, STOCK_VIDEOS_SHOWN);
  assert.equal(nasaSearchUrl("apollo  11", "video"), `https://${NASA_API}/search?q=apollo%2011&media_type=video&page_size=24`);
  assert.equal(nasaItemUrl("V1", "video"), `https://${NASA_API}/search?nasa_id=V1&media_type=video`);
  assert.equal(nasaAssetUrl("a b"), `https://${NASA_API}/asset/a%20b`);
});

test("the copies tried are the library's MP4s on its own host, largest kind first, and never its original or its preview", () => {
  assert.deepEqual([...VIDEO_SIZES], ["large", "medium", "small", "mobile"]);
  assert.deepEqual(videoFiles(files("V1", ["orig", "mobile", "preview", "small", "large", "medium"])), ["large", "medium", "small", "mobile"].map((s) => mp4("V1", s)));
  assert.deepEqual(videoFiles(files("V1", ["orig", "preview", "mobile"])), [mp4("V1", "mobile")]);
  assert.deepEqual(videoFiles(answer([{ href: "https://evil.example/V1~small.mp4" }, { href: `https://${NASA_FILES}/video/V1/V1~small.mov` }, { href: `https://${NASA_FILES}/video/V1/V1~small.mp4.txt` }, { href: 7 }, null])), []);
  for (const bad of [null, {}, "x"]) assert.deepEqual(videoFiles(bad), []);
});

test("whether a video can be used is asked of its smallest copy: yes, no, or not known when the library doesn't say", async () => {
  const lib = (extra: Record<string, Page>) => library({ [nasaAssetUrl("V1")]: { json: files("V1", ["large", "mobile"]) }, ...extra });
  let l = lib(sized("V1", "mobile", 3 * MB));
  assert.equal(await nasaVideoFits(l.get, "V1"), true);
  assert.deepEqual(l.asked, [nasaAssetUrl("V1"), `HEAD ${mp4("V1", "mobile")}`], "one list and one question of size");
  assert.equal(await nasaVideoFits(lib(sized("V1", "mobile", CLIP_MAX_BYTES)).get, "V1"), true, "exactly the most a clip may be");
  assert.equal(await nasaVideoFits(lib(sized("V1", "mobile", CLIP_MAX_BYTES + 1)).get, "V1"), false);
  assert.equal(await nasaVideoFits(lib(sized("V1", "mobile", 3 * MB, "application/octet-stream")).get, "V1"), false, "not an MP4");
  assert.equal(await nasaVideoFits(library({ [nasaAssetUrl("V1")]: { json: files("V1", ["orig"]) } }).get, "V1"), false, "no copy but its original");
  /* Not known is not a no. */
  assert.equal(await nasaVideoFits(lib({}).get, "V1"), null, "the copy didn't answer");
  assert.equal(await nasaVideoFits(lib({ [`HEAD ${mp4("V1", "mobile")}`]: { type: "video/mp4" } }).get, "V1"), null, "no length said");
  assert.equal(await nasaVideoFits(library({}).get, "V1"), null);
  assert.equal(await nasaVideoFits(library({ [nasaAssetUrl("V1")]: new Error("timeout") }).get, "V1"), null);
});

test("a search offers the video that can be used: what is too long is left out and counted, and what the library wouldn't say of is still offered", async () => {
  const ids = ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J"];
  const pages: Record<string, Page> = { [nasaSearchUrl("apollo", "video")]: { json: answer([...ids.map((id) => item(id)), item("T", { title: "© Someone" })]) } };
  for (const id of ids) pages[nasaAssetUrl(id)] = { json: files(id, ["medium", "mobile"]) };
  /* B and D are broadcasts; C's copy doesn't answer. */
  for (const id of ids) if (id !== "C") Object.assign(pages, sized(id, "mobile", id === "B" || id === "D" ? 113 * MB : 3 * MB));
  const { get, asked } = library(pages);
  const found = await nasaVideoSearch(get, "  apollo ");
  assert.ok("list" in found);
  assert.deepEqual([found.q, found.list.map((p) => p.id), found.long, found.theirs], ["apollo", ["A", "C", "E", "F"], 2, 1]);
  /* Only the first eight are asked about, and never the tenth. */
  assert.equal(asked.filter((a) => a.startsWith(`https://${NASA_API}/asset/`)).length, STOCK_VIDEOS_TRIED);
  assert.ok(!asked.includes(nasaAssetUrl("I")) && !asked.includes(nasaAssetUrl("T")));
  assert.ok(!asked.some((a) => !a.startsWith("HEAD ") && a.endsWith(".mp4")), "nothing is copied by a search");
  /* Nothing typed asks nothing; the library away says so. */
  const quiet = library({});
  assert.deepEqual(await nasaVideoSearch(quiet.get, "   "), { q: "", list: [], theirs: 0 });
  assert.deepEqual(quiet.asked, []);
  assert.deepEqual(await nasaVideoSearch(library({ [nasaSearchUrl("x", "video")]: { status: 503 } }).get, "x"), { q: "x", problem: "away" });
  assert.deepEqual(await nasaVideoSearch(library({ [nasaSearchUrl("x", "video")]: new Error("down") }).get, "x"), { q: "x", problem: "away" });
  assert.deepEqual(await nasaVideoSearch(library({ [nasaSearchUrl("x", "video")]: { json: "text" } }).get, "x"), { q: "x", problem: "away" });
});

test("using a clip asks for the item again by its id, then its files, and copies the largest copy a shot's clip may be", async () => {
  const base = (id: string, sizes = ["orig", "large", "medium", "small", "mobile"], over: Record<string, unknown> = {}): Record<string, Page> => ({ [nasaItemUrl(id, "video")]: { json: answer([item("OTHER"), item(id, over)]) }, [nasaAssetUrl(id)]: { json: files(id, sizes) } });
  const lib = library({ ...base("V1"), ...sized("V1", "large", 1700 * MB), ...sized("V1", "medium", 22 * MB), ...sized("V1", "small", 15 * MB), [mp4("V1", "medium")]: { type: "video/mp4", length: String(22 * MB), body: "the film" } });
  const got = await nasaVideo(lib.get, "V1");
  assert.ok("body" in got);
  assert.deepEqual([got.picture.id, got.picture.title, got.size, got.from], ["V1", "Launch V1", 22 * MB, mp4("V1", "medium")]);
  assert.equal(await new Response(got.body).text(), "the film");
  /* Its largest is asked and is too big; its medium fits and is the one copied; nothing smaller is touched, and its original never is. */
  assert.deepEqual(lib.asked, [nasaItemUrl("V1", "video"), nasaAssetUrl("V1"), `HEAD ${mp4("V1", "large")}`, `HEAD ${mp4("V1", "medium")}`, mp4("V1", "medium")]);

  const why = async (pages: Record<string, Page>, id = "V1") => {
    const r = await nasaVideo(library(pages).get, id);
    return "problem" in r ? r.problem : "copied";
  };
  /* Every copy too big: a broadcast. */
  assert.equal(await why({ ...base("V1", ["large", "mobile"]), ...sized("V1", "large", 1700 * MB), ...sized("V1", "mobile", 113 * MB) }), "vbig");
  /* Marked as somebody else's, gone, a still asked for as a video, no MP4 at all. */
  assert.equal(await why({ ...base("V1", undefined, { description: "© Someone" }) }), "vtheirs");
  assert.equal(await why({}), "vgone");
  assert.equal(await why({ ...base("V1", undefined, { media_type: "image" }) }), "vgone");
  assert.equal(await why({ ...base("V1", ["orig", "preview"]) }), "vgone");
  assert.equal(await why({ [nasaItemUrl("V1", "video")]: { json: answer([item("OTHER")]) } }), "vgone", "only the one asked for is taken");
  /* The library away, at each step. */
  assert.equal(await why({ [nasaItemUrl("V1", "video")]: { status: 500 } }), "away");
  assert.equal(await why({ [nasaItemUrl("V1", "video")]: { json: answer([item("V1")]) }, [nasaAssetUrl("V1")]: { status: 500 } }), "away");
  assert.equal(await why({ ...base("V1", ["mobile"]) }), "away", "no copy answered how big it is");
  assert.equal(await why({ ...base("V1", ["mobile"]), ...sized("V1", "mobile", 3 * MB) }), "away", "it said its size and then wasn't there");
  /* What is sent has to be what was promised. */
  assert.equal(await why({ ...base("V1", ["mobile"]), ...sized("V1", "mobile", 3 * MB), [mp4("V1", "mobile")]: { type: "video/mp4", length: String(4 * MB), body: "x" } }), "away", "another length");
  assert.equal(await why({ ...base("V1", ["mobile"]), ...sized("V1", "mobile", 3 * MB), [mp4("V1", "mobile")]: { type: "text/html", length: String(3 * MB), body: "x" } }), "away", "another kind");
  assert.equal(await why({ ...base("V1", ["mobile"]), ...sized("V1", "mobile", 3 * MB), [mp4("V1", "mobile")]: { type: "video/mp4", length: String(3 * MB) } }), "away", "nothing in it");
  /* A copy that isn't an MP4 is passed over for the next. */
  assert.equal(await why({ ...base("V1", ["medium", "mobile"]), ...sized("V1", "medium", 9 * MB, "application/xml"), ...sized("V1", "mobile", 3 * MB), [mp4("V1", "mobile")]: { type: "video/mp4", length: String(3 * MB), body: "x" } }), "copied");
  /* An id that isn't one asks nothing. */
  const none = library({});
  assert.deepEqual(await nasaVideo(none.get, "../x"), { problem: "vgone" });
  assert.deepEqual(none.asked, []);
  for (const k of ["vgone", "vtheirs", "vbig"] as const) assert.ok(STOCK_PROBLEMS[k].length > 20);
  assert.ok(STOCK_PROBLEMS.vbig.includes("95 MB") && CLIP_MAX_BYTES === 95 * MB);
});

test("on the shot it is a clip that plays, credited to whom the library credits, and said to be from a stock library", async () => {
  const { raw, db } = fresh();
  const id = await createFilmFromScript(db, "u1", { title: "Apollo", script: "They went to the Moon.\n\nThey came back." });
  let p = (await getFilmPlan(db, id))!;
  const ref = { section: p.sections[0].id, i: 0 };
  const video = { id: "KSC_69-71212-sRGB", title: "Apollo 11 launch transfer from 70mm", year: "2020", credit: "NASA", thumb: thumb("KSC_69-71212-sRGB"), page: nasaPage("KSC_69-71212-sRGB") };
  assert.equal(await editShot(db, id, p, ref, stockEdit(video), 1000), 1);
  p = (await getFilmPlan(db, id))!;
  await addFilmClip(db, { projectId: id, ref, key: "u/u1/films/f/clips/s1-0-1.mp4", mime: "video/mp4", durMs: null, stock: stockRow(video) }, 2000);
  assert.deepEqual({ ...(raw.prepare("SELECT mime, credit, from_url, licence, note FROM film_clips").get() as object) }, { mime: "video/mp4", credit: "NASA", from_url: video.page, licence: NASA_TERMS, note: "NASA’s library · Apollo 11 launch transfer from 70mm" });
  const now = await filmNow(db, id, p);
  const b = now.film.sections[0].blocks[0];
  assert.deepEqual([b.picture.kind, b.picture.what, pictureNeed(b)], ["wanted", "Apollo 11 launch transfer from 70mm", "done"]);
  const list = shotsNow(now);
  assert.deepEqual([list[0].look, list[0].label, list[0].credit, list[0].by, list[0].stock], ["clip", STOCK_CLIP_LABEL, "Credit: NASA", "Credit: NASA", { credit: "NASA", url: video.page, licence: NASA_TERMS }]);
  assert.equal(list[0].photo ?? false, false);
  /* In the package: the credits name it with its page and terms, and the manifest says where it was copied from. */
  const pack = filmPackage("Apollo", "", now.film, { shots: list, claims: [], wide: now.wide } as never, new Date(0));
  assert.ok((pack.find((x) => x.name === "credits.md")!.data as string).includes(`— NASA  \n  Apollo 11 launch transfer from 70mm  \n  ${video.page}  \n  ${NASA_TERMS}`));
  const manifest = JSON.parse(pack.find((x) => x.name === "manifest.json")!.data as string) as { shots: Array<{ copiedFrom?: { page: string; terms: string } }> };
  assert.deepEqual(manifest.shots[0].copiedFrom, { page: video.page, terms: NASA_TERMS });
  /* A clip the person brought is still said to be theirs, with no credit of this kind. */
  await addFilmClip(db, { projectId: id, ref, key: "u/u1/films/f/clips/mine.mp4", mime: "video/mp4", durMs: 9000 }, 3000);
  const mine = shotsNow(await filmNow(db, id, p));
  assert.deepEqual([mine[0].label, mine[0].by, mine[0].stock], [FOUND_FILE_LABEL, null, undefined]);
  /* A shot an earlier clip from the library named is renamed for the next; one described by the plan or the person keeps its words. */
  assert.equal(namedByStock("Apollo 11 launch transfer from 70mm", ["NASA’s library · Apollo 11 launch transfer from 70mm", null]), true);
  assert.equal(namedByStock("The Saturn V on the pad", ["NASA’s library · Apollo 11 launch transfer from 70mm"]), false);
  assert.equal(namedByStock("x", []), false);
});

test("the shot's page: video under the pictures, each with whose it is, what was left out said, and a stock clip on the shot saying where it came from", async () => {
  const { db } = fresh();
  const id = await openSampleFilm(db, "u1");
  const p = (await getFilmPlan(db, id))!;
  const now = await filmNow(db, id, p);
  const page = (extra: object = {}) => renderShot({ projectId: id, film: now.film, section: now.film.sections.find((s) => s.id === "s15")!, i: 0, drawings: [], edited: false, oldTake: false, ...extra });
  assert.ok(!page().includes(STOCK_VIDEO_HEAD), "nothing searched for, nothing said of video");
  const videos = { q: "apollo 11", theirs: 1, long: 3, list: [{ id: "KSC_69", title: "Apollo 11 launch <70mm>", year: "2020", credit: "NASA", thumb: thumb("KSC_69"), page: nasaPage("KSC_69") }] };
  let html = page({ stock: { q: "apollo 11", theirs: 0, list: [] }, stockVideo: videos });
  assert.match(html, new RegExp(`<form method="post" action="/p/${id}/film/shot/stock/video"[^>]*>\\s*<input type="hidden" name="at" value="s15:0"><input type="hidden" name="vid" value="KSC_69"><input type="hidden" name="stock" value="apollo 11">`));
  assert.ok(html.includes(STOCK_VIDEO_HEAD) && html.includes(STOCK_VIDEO_SAYS) && html.includes(STOCK_USE_VIDEO) && html.includes(`src="${thumb("KSC_69")}"`) && html.includes("Apollo 11 launch &lt;70mm&gt;") && html.includes("Video · 2020 · Credit: NASA"));
  assert.ok(html.includes(`${theirsSays(1)} ${longSays(3)}`));
  assert.equal(longSays(1), "1 was left out for being too long to copy: NASA keeps no copy of it under 95 MB.");
  /* A video is never sent to the route that copies a still. */
  assert.ok(!html.includes('name="id" value="KSC_69"') && !html.includes(STOCK_USE + "<"));
  /* With no stills to carry it, the care a person has to take is said under the video. */
  assert.equal(html.split(STOCK_CARE).length - 1, 1);
  const still = { id: "PIA1", title: "A still", year: "1996", credit: "NASA/JPL", thumb: thumb("PIA1").replace("/video/", "/image/"), page: nasaPage("PIA1") };
  assert.equal(page({ stock: { q: "apollo 11", theirs: 0, list: [still] }, stockVideo: videos }).split(STOCK_CARE).length - 1, 1, "and once when there are stills too");
  /* No video for the words; the video search away says nothing of video and the stills still show. */
  html = page({ stock: { q: "zzz", theirs: 0, list: [] }, stockVideo: { q: "zzz", theirs: 0, long: 2, list: [] } });
  assert.ok(html.includes(STOCK_VIDEO_NONE) && html.includes(longSays(2)) && !html.includes(STOCK_USE_VIDEO));
  html = page({ stock: { q: "apollo 11", theirs: 0, list: [still] }, stockVideo: { q: "apollo 11", problem: "away" } });
  assert.ok(html.includes(STOCK_USE) && !html.includes(STOCK_VIDEO_HEAD));
  /* A press that couldn't copy says why. */
  for (const k of ["vbig", "vgone", "vtheirs"] as const) assert.ok(page({ stockWhy: k }).includes(STOCK_PROBLEMS[k]), k);
  /* A stock clip on the shot says whose it is and where it came from, once. */
  const clip = { id: "c1", ref: { section: "s15", i: 0 }, key: "u/u1/x.mp4", mime: "video/mp4", durMs: null, at: 1, fromMs: 0, sourceId: null, note: "NASA’s library · Apollo 11 launch", ownSound: false, stock: { credit: "NASA", url: nasaPage("KSC_69"), licence: NASA_TERMS } };
  html = page({ clip });
  assert.ok(html.includes("NASA’s library · Apollo 11 launch · Credit: NASA") && html.includes(`<a href="${nasaPage("KSC_69")}" rel="noreferrer"`) && html.includes('<video playsinline'));
  assert.ok(!html.includes("From NASA’s library"), "said once, with its credit");
  /* A moment from the person's own footage still says where it is from. */
  assert.ok(page({ clip: { ...clip, stock: null, note: "interview.mp4 at 0:12" } }).includes("From interview.mp4 at 0:12"));
});

test("the routes: both searches are made only when asked for; the clip is fetched by its id, stored at the length it was promised, then the shot is turned, then its row is written", () => {
  const index = src("src", "index.ts");
  assert.ok(index.includes('const stockQ = stocky || talky ? (c.req.query("stock") ?? "")'));
  /* And the Internet Archive's, third, from the same words (src/stock-archive.ts). */
  assert.ok(index.includes('const stockFound = stockQ && stocky ? await Promise.all([libOff.has("nasa") ? null : nasaSearch((u, init) => fetch(u, init), stockQ), libOff.has("nasa") ? null : nasaVideoSearch((u, init) => fetch(u, init), stockQ), libOff.has("archive") ? null : archiveSearch((u, init) => fetch(u, init), stockQ)]) : null;'));
  assert.ok(index.includes("stock: stockFound?.[0] ?? null, stockVideo: stockFound?.[1] ?? null,"));
  const route = index.slice(index.indexOf('app.post("/p/:id/film/shot/stock/video"'), index.indexOf('app.post("/p/:id/film/claims/read"'));
  assert.match(route, /const project = await getProject\(c\.env\.DB, c\.req\.param\("id"\) \?\? "", user\.id\);\n  if \(!project\) return c\.notFound\(\);/);
  assert.ok(route.includes("if (!b || !STOCK_KINDS.includes(b.picture.kind)) return c.redirect(back, 303);"));
  assert.ok(route.includes('const got = await nasaVideo((u, init) => fetch(u, init), text("vid"));') && route.includes('if ("problem" in got) return why(got.problem);'));
  const exact = route.indexOf("const exact = new FixedLengthStream(got.size);"), put = route.indexOf('c.env.MEDIA.put(key, exact.readable, { httpMetadata: { contentType: "video/mp4" } })'), failed = route.indexOf('return why("away");');
  const turn = route.indexOf("if (!CLIP_KINDS.includes(b.picture.kind) || namedByStock(b.picture.what, onIt)) await editShot(c.env.DB, project.id, plan, ref, stockEdit(got.picture));"), add = route.indexOf('mime: "video/mp4", durMs: null, stock: stockRow(got.picture) });');
  assert.ok(exact > 0 && put > exact && failed > put && turn > failed && add > turn);
  assert.ok(route.includes("u/${user.id}/films/${project.id}/clips/") && route.includes(".mp4`;"));
  /* Nothing here is a model call; every address asked for is built here or checked to be the library's; every call has a deadline. */
  const reader = src("src", "stock-nasa.ts");
  assert.doesNotMatch(reader, /callRouted|env\.AI|resolveFor/);
  assert.equal((reader.match(/await get\(/g) ?? []).length, (reader.match(/await get\([^\n]*signal/g) ?? []).length);
  assert.equal((reader.match(/await get\(/g) ?? []).length, 10);
});
