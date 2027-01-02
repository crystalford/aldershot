/** What is linked in an open library is brought in by us (src/open-places.ts, src/open-fetch.ts, decision 281). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { bestCopy, locFile, locFilm, openBefore, openPlace, openVideo, readCommonsVideos, readLocFilms } from "../src/open-places.ts";
import { askOpen, OPEN_AGAIN_MS, OPEN_LOST_MS, runOpen, type OpenHands } from "../src/open-fetch.ts";
import { archiveSearch, readArchiveSearch } from "../src/stock-archive.ts";
import { claimNext, newFetcherKey, queueWanted, wantedOf } from "../src/home-fetch.ts";
import { arriving } from "../src/home-arriving.ts";
import { createFilmFromScript, filmNow, getFilmPlan } from "../src/film-store.ts";
import type { JobMessage } from "../src/queue.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

/* The one thing of a Worker's that Node hasn't got. */
(globalThis as { FixedLengthStream?: unknown }).FixedLengthStream ??= class extends TransformStream { constructor(_n: number) { super(); } };
const NOW = Date.UTC(2027, 0, 2, 17);

test("which links are ours: the eleven that failed, and nothing that isn't there", () => {
  /* As they were on the owner's films, 1 and 2 January 2027. */
  for (const [u, name] of [
    ["https://commons.wikimedia.org/wiki/File:Sortieusinelumiere.jpg", "File:Sortieusinelumiere.jpg"],
    ["https://commons.wikimedia.org/wiki/File:DSC03739_Blast_Furnace_1_at_Night,_voestalpine_Donawitz,_2026-02.jpg", "File:DSC03739 Blast Furnace 1 at Night, voestalpine Donawitz, 2026-02.jpg"],
    ["https://commons.wikimedia.org/wiki/File:Unimate_pouring_coffee_for_a_woman_at_Biltmore_Hotel,_1967.jpg", "File:Unimate pouring coffee for a woman at Biltmore Hotel, 1967.jpg"],
    ["https://en.wikipedia.org/wiki/River_Rouge#/media/File:Ford_plant.jpg", "File:Ford plant.jpg"],
    ["https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Ford_plant.jpg/640px-Ford_plant.jpg", "File:Ford plant.jpg"],
    ["https://upload.wikimedia.org/wikipedia/commons/a/ab/Ford_plant.jpg", "File:Ford plant.jpg"],
  ] as const) assert.deepEqual(openPlace(u), { at: "commons", name, photo: true }, u);
  assert.deepEqual(openPlace("https://commons.wikimedia.org/wiki/File:Press_line.webm"), { at: "commons", name: "File:Press line.webm", photo: false });
  assert.deepEqual(openPlace("https://archive.org/details/fc-fc-3143"), { at: "archive", id: "fc-fc-3143", file: null });
  assert.deepEqual(openPlace("https://archive.org/download/70-152/70-152.mp4"), { at: "archive", id: "70-152", file: "70-152.mp4" });
  assert.deepEqual(openPlace("https://www.loc.gov/item/91790914/"), { at: "loc", id: "91790914" });
  for (const u of ["https://www.youtube.com/watch?v=abcdefghijk", "https://vimeo.com/211209774", "https://commons.wikimedia.org/wiki/Category:Steel", "https://commons.wikimedia.org/wiki/File:Paper.pdf", "https://archive.org/search?query=x", "https://archive.org.evil.com/details/x", "ftp://archive.org/details/x", "nonsense", "https://upload.wikimedia.org/wikipedia/en/a/ab/Logo.png"]) assert.equal(openPlace(u), null, u);
});

test("only what says it is free, and the government's films say so by the collection they are in", async () => {
  const answer = (v: unknown, status = 200) => async () => Response.json(v, { status });
  const files = [{ name: "a.mp4", size: "10" }, { name: "b.mp4", size: "1000" }, { name: "history/files/b.mp4.~1~.mp4", size: "9999" }, { name: "b.ogv", size: "5000" }];
  const at = openPlace("https://archive.org/details/x1")!, item = (m: object) => answer({ metadata: { title: "T", creator: "National Archives", ...m }, files });
  const gov = await openVideo(item({ collection: ["FedFlix", "usgovfilms"] }), at);
  assert.ok(typeof gov === "object" && gov.from === "https://archive.org/download/x1/b.mp4" && /^Public domain/.test(gov.licence) && gov.credit === "National Archives");
  assert.ok(typeof (await openVideo(item({ licenseurl: "http://creativecommons.org/publicdomain/mark/1.0/" }), at)) === "object");
  assert.equal(await openVideo(item({ collection: "opensource_movies" }), at), "theirs");
  assert.equal(await openVideo(item({ licenseurl: "https://creativecommons.org/licenses/by-nc/4.0/" }), at), "theirs");
  assert.equal(await openVideo(answer({}), at), "gone");
  assert.equal(await openVideo(answer({}, 429), at), "away");
  assert.equal(await openVideo(async () => { throw new Error("no"); }, at), "away");
  /* The Library of Congress: what was published ninety-five years ago, or made by the government, and in its screening room. */
  const film = (o: object) => locFilm({ partof: ["national screening room"], date: "1904", contributor: ["edison, thomas"], ...o }, NOW);
  assert.equal(openBefore(NOW), 1932);
  assert.match(film({})!.licence, /published 1904/);
  assert.match(film({ date: "1955", contributor: ["united states. bureau of mines"] })!.licence, /United States government/);
  for (const o of [{ date: "1932" }, { date: "2026-10-26" }, { partof: ["webcasts"] }, { access_restricted: true }, { date: "" }]) assert.equal(film(o), null, JSON.stringify(o));
  assert.equal(locFile([{ video: "https://tile.loc.gov/a/1.mp4", files: [[{ url: "https://tile.loc.gov/a/2.mp4", size: 9 }, { url: "https://evil.com/3.mp4", size: 99 }]] }]), "https://tile.loc.gov/a/2.mp4");
  /* The copy cut from is no taller than a film, and only Wikimedia's own. */
  const w = "https://upload.wikimedia.org/wikipedia/commons/";
  assert.equal(bestCopy({ url: `${w}o.webm`, height: 2160, derivatives: [{ src: `${w}a.1080p.webm`, height: 1080 }, { src: `${w}a.480p.webm`, height: 480 }, { src: "https://evil.com/x.webm", height: 1080 }, { src: `${w}a.m3u8`, height: 1080 }] }), `${w}a.1080p.webm`);
});

test("looking finds the government's films, which carry no licence, beside the ones that do", async () => {
  const urls: string[] = [], got = await archiveSearch((async (u: string) => {
    urls.push(decodeURIComponent(u));
    return Response.json({ response: { docs: /collection:FedFlix/.test(decodeURIComponent(u)) ? [{ identifier: "fc-fc-2466", title: "CUT AND DRIED", year: 1926, creator: "National Archives", collection: ["FedFlix"] }] : [{ identifier: "other", title: "Other", licenseurl: "https://creativecommons.org/licenses/by/4.0/" }, { identifier: "fc-fc-2466", title: "CUT AND DRIED", collection: ["FedFlix"] }] } });
  }) as never, "detroit");
  assert.equal(urls.length, 2);
  assert.ok("list" in got);
  assert.deepEqual(got.list.map((x) => [x.id, x.year, x.licence]), [["fc-fc-2466", "1926", "Public domain"], ["other", null, "CC BY 4.0"]]);
  /* One question not answered leaves the other's answer. */
  const half = await archiveSearch((async (u: string) => { if (/FedFlix/.test(u)) throw new Error("no"); return Response.json({ response: { docs: [{ identifier: "other", title: "Other", licenseurl: "https://creativecommons.org/licenses/by/4.0/" }] } }); }) as never, "detroit");
  assert.ok("list" in half && half.list.length === 1);
  assert.equal(readArchiveSearch({ response: { docs: [{ identifier: "a", title: "A" }] } })!.length, 0, "one that says nothing and isn't the government's isn't offered");
  const v = readCommonsVideos({ query: { pages: [{ title: "File:Press line.webm", videoinfo: [{ mime: "video/webm", height: 720, thumburl: "https://upload.wikimedia.org/t.jpg", extmetadata: { LicenseShortName: { value: "CC BY-SA 4.0" }, Artist: { value: "<a>Ann</a>" } } }] }, { title: "File:No.webm", videoinfo: [{ mime: "video/webm", height: 720, extmetadata: { LicenseShortName: { value: "Fair use" } } }] }] } });
  assert.deepEqual(v.map((x) => [x.title, x.credit, x.page]), [["Press line", "Ann, CC BY-SA 4.0", "https://commons.wikimedia.org/wiki/File:Press_line.webm"]]);
  assert.deepEqual(readLocFilms({ results: [{ id: "http://www.loc.gov/item/96519547/", title: "Dog factory", date: "1904", partof: ["national screening room"], image_url: ["https://tile.loc.gov/x.gif"], resources: [{ video: "https://tile.loc.gov/x.mp4" }] }, { id: "http://www.loc.gov/item/video-13234/", title: "Willy Wonka", date: "2026", partof: ["webcasts"], resources: [{ video: "https://tile.loc.gov/y.mp4" }] }] }, NOW)!.map((x) => [x.title, x.page]), [["Dog factory", "https://www.loc.gov/item/96519547/"]]);
  assert.equal(readLocFilms({ error: 1 }), null);
});

const PHOTO = "https://commons.wikimedia.org/wiki/File:Sortieusinelumiere.jpg", FILM = "https://archive.org/details/fc-fc-3143", TUBE = "https://www.youtube.com/watch?v=abcdefghijk", UP = "https://archive.org/details/somebodys";
const world = async () => {
  const raw = new DatabaseSync(":memory:"); schema(raw);
  const db = fakeD1(raw) as unknown as D1Database;
  raw.prepare("INSERT INTO v2_users (id, email, plan) VALUES ('u1', 'a@example.com', 'creator')").run();
  await newFetcherKey(db, "u1", 1);
  const id = await createFilmFromScript(db, "u1", { title: "T", claim: "", script: `# One\n\nThey walked out of the gate.\n[photo: workers leaving | ${PHOTO} | Louis Lumière]\n\nThen Ford made the line move.\n[clip: a crowd in Detroit | ${FILM} | 3:47-3:54 | Ford]\n\nHe says so.\n[clip: him | ${TUBE} | 0:10-0:15 | Somebody]\n\nAnd so on.\n[clip: theirs | ${UP} | 0:10-0:15 | Somebody]` } as never);
  const now = async () => await filmNow(db, id, (await getFilmPlan(db, id))!), wanted = async () => { const n = await now(); return wantedOf(n.film, n.finds, n.clips); };
  await queueWanted(db, "u1", id, await wanted(), NOW - 5000);
  const rows = () => raw.prepare("SELECT url, status, ours, tries, error, seconds FROM home_fetch_jobs ORDER BY rowid").all() as Array<{ url: string; status: string; ours: number | null; tries: number; error: string | null; seconds: number | null }>;
  const kept = new Map<string, unknown>(), env = { DB: db, MEDIA: { put: async (k: string, v: unknown) => { kept.set(k, v instanceof ReadableStream ? await new Response(v).arrayBuffer() : v); return { size: 9 }; }, createMultipartUpload: async (k: string) => ({ uploadPart: async (n: number) => ({ partNumber: n, etag: "e" }), complete: async () => { kept.set(k, 1); return { size: 9 }; }, abort: async () => undefined }) } } as never;
  const jpg = { title: "File:Sortieusinelumiere.jpg", imageinfo: [{ url: "https://upload.wikimedia.org/wikipedia/commons/s.jpg", thumburl: "https://upload.wikimedia.org/wikipedia/commons/s.jpg", mime: "image/jpeg", width: 1200, height: 900, descriptionurl: PHOTO, extmetadata: { LicenseShortName: { value: "Public domain" }, Artist: { value: "Louis Lumière" } } }] };
  const cuts: unknown[] = [], hands = (o: { down?: boolean; short?: boolean } = {}): OpenHands => ({
    get: async (u) => o.down ? new Response("busy", { status: 429 }) : /api\.php/.test(u) ? Response.json({ query: { pages: [jpg] } }) : /s\.jpg$/.test(u) ? new Response(new Uint8Array(50), { headers: { "content-type": "image/jpeg" } }) : /metadata\/fc-fc/.test(u) ? Response.json({ metadata: { title: "DYNAMIC DETROIT", creator: "Ford Motor Company", collection: ["FedFlix"] }, files: [{ name: "a.mp4", size: "9" }] }) : Response.json({ metadata: { title: "Theirs" }, files: [{ name: "a.mp4", size: "9" }] }),
    cut: async (...a) => { cuts.push(a); return o.short ? Response.json({ error: "The video ends before that" }, { status: 422 }) : new Response(new Uint8Array(9), { headers: { "content-length": "9", "x-seconds": "15" } }); },
  });
  return { raw, db, id, now, wanted, rows, env, hands, kept, cuts };
};

test("ACCEPTANCE: a linked photograph and a linked old film come in by themselves, on their shots, with whose they are, and the computer is never asked for them", async () => {
  const w = await world();
  assert.deepEqual(w.rows().map((r) => [r.url, r.ours]), [[PHOTO, 1], [FILM, 1], [TUBE, 0], [UP, 1]]);
  /* The computer is given the one only it can get, and nothing else. */
  const first = await claimNext(w.db, "u1", "8", NOW);
  assert.equal(first?.url, TUBE);
  assert.equal(await claimNext(w.db, "u1", "8", NOW), null);
  const said = await arriving(w.db, "u1", w.id, await w.wanted(), (await w.now()).clips, null, () => "x", NOW);
  assert.ok([...said!.shots.values()].some((s) => s.says === "Coming in from Wikimedia Commons") && [...said!.shots.values()].some((s) => s.says === "Coming in from the Internet Archive"));

  const sent: JobMessage[] = [], send = async (m: JobMessage) => void sent.push(m);
  assert.equal(await askOpen(w.db, send, "u1", w.id, NOW), 3);
  await askOpen(w.db, send, "u1", w.id, Date.now());
  assert.deepEqual(sent.map((m) => m.type), ["film-open"], "asked once, however often the page is opened");
  const got = await runOpen(w.env, { userId: "u1", projectId: w.id }, w.hands(), () => NOW);
  assert.deepEqual(got, { put: 2, failed: 0, left: 0 });
  const clips = (await w.now()).clips, photo = clips.find((c) => c.stock?.url === PHOTO)!, film = clips.find((c) => c.stock?.url === FILM)!;
  assert.deepEqual([photo.mime, photo.stock!.licence, photo.durMs], ["image/jpeg", "Public domain", null]);
  assert.deepEqual([film.mime, film.fromMs], ["video/mp4", 3000], "the stretch begins three seconds before the moment");
  assert.match(film.stock!.licence, /^Public domain/);
  assert.deepEqual(w.cuts.length && (w.cuts[0] as unknown[])[1], 3 * 60 + 47 - 3);
  /* One that doesn't say it is free is the computer's now, as it always was. */
  assert.deepEqual(w.rows().map((r) => [r.status, r.ours]), [["done", 1], ["done", 1], ["claimed", 0], ["queued", 0]]);
  assert.equal((await claimNext(w.db, "u1", "8", NOW))?.url, UP);
});

test("a library that doesn't answer is asked again later and says so; what isn't there says that at once; and one lost with its machine is begun again", async () => {
  const w = await world();
  let t = NOW;
  const go = (o = {}) => runOpen(w.env, { userId: "u1", projectId: w.id }, w.hands(o), () => t), photo = () => w.rows()[0];
  await go({ down: true });
  assert.deepEqual([photo().status, photo().tries, photo().error], ["queued", 1, "Wikimedia Commons didn’t answer"]);
  await go();
  assert.equal(photo().status, "queued", "not before its time");
  t += OPEN_AGAIN_MS[0]!; await go({ down: true });
  t += OPEN_AGAIN_MS[1]!; await go({ down: true });
  assert.deepEqual([photo().status, photo().tries], ["failed", 3]);
  const v = await world();
  await runOpen(v.env, { userId: "u1", projectId: v.id }, v.hands({ short: true }), () => NOW);
  assert.deepEqual([v.rows()[1].status, v.rows()[1].error], ["failed", "The video ends before that"]);
  const l = await world();
  l.raw.prepare("UPDATE home_fetch_jobs SET status = 'claimed', claimed_at = ? WHERE ours = 1").run(NOW - OPEN_LOST_MS - 1);
  assert.equal((await runOpen(l.env, { userId: "u1", projectId: l.id }, l.hands(), () => NOW)).put, 2);
});

test("the ones that failed before there was this are brought in the next time the video is opened", async () => {
  const w = await world();
  w.raw.prepare("UPDATE home_fetch_jobs SET ours = NULL, status = 'failed', tries = 3, error = 'ERROR: ffmpeg exited with code 4294967274'").run();
  assert.equal(await askOpen(w.db, async () => undefined, "u1", w.id, NOW), 3);
  assert.equal((await runOpen(w.env, { userId: "u1", projectId: w.id }, w.hands(), () => NOW)).put, 2);
  assert.deepEqual(w.rows().map((r) => r.status), ["done", "done", "failed", "queued"], "and YouTube's is left as it was");
});
