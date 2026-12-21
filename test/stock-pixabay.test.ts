/**
 * PIXABAY, ON THE PERSON'S OWN KEY (src/stock-pixabay.ts). A third library on
 * a shot's page. These pin: only Pixabay's own hosts are shown or taken; a
 * search gives photos then videos, and a video only when a copy a clip may
 * be exists; what is used is read again by its id and copied from Pixabay's
 * host, a photo under the still's limit and a video at the length the host
 * says; a key turned down says so; and the page offers it only on a key,
 * saying where to add one when there isn't.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CLIP_MAX_BYTES, PHOTO_MAX_BYTES } from "../src/film-clips.ts";
import { PIXABAY_LICENCE, PIXABAY_NO_KEY, PIXABAY_PROBLEMS, pickVideoCopy, pixabayPhoto, pixabayRow, pixabaySearch, pixabayVideo, readPhoto, readVideo } from "../src/stock-pixabay.ts";

const photo = (id: number, over: Record<string, unknown> = {}) => ({ id, pageURL: `https://pixabay.com/photos/x-${id}/`, tags: "rocket, launch, night", previewURL: `https://cdn.pixabay.com/photo/p${id}_150.jpg`, webformatURL: `https://pixabay.com/get/w${id}_640.jpg`, largeImageURL: `https://pixabay.com/get/l${id}_1280.jpg`, user: "Ada", ...over });
const video = (id: number, sizes: Record<string, number> = { large: 30e6, medium: 12e6, small: 5e6, tiny: 1e6 }) => ({
  id,
  pageURL: `https://pixabay.com/videos/x-${id}/`,
  tags: "sea, waves",
  user: "Bo",
  videos: Object.fromEntries(Object.entries(sizes).map(([k, v]) => [k, { url: `https://cdn.pixabay.com/video/${id}_${k}.mp4`, size: v, thumbnail: `https://cdn.pixabay.com/video/${id}_${k}.jpg` }])),
});

type Answer = { status?: number; json?: unknown; body?: string; headers?: Record<string, string>; url?: string };
function net(routes: Array<[RegExp, Answer]>) {
  const asked: string[] = [];
  const get = (async (u: string) => {
    asked.push(u);
    const a = routes.find(([re]) => re.test(u))?.[1];
    if (!a) throw new Error("unreached " + u);
    const bytes = new TextEncoder().encode(a.body ?? "");
    return {
      ok: (a.status ?? 200) < 300,
      status: a.status ?? 200,
      url: a.url ?? u,
      headers: new Headers(a.headers ?? {}),
      json: async () => a.json,
      arrayBuffer: async () => bytes.buffer,
      body: new ReadableStream({ start(c) { c.enqueue(bytes); c.close(); } }),
    };
  }) as never;
  return { get, asked };
}

test("only Pixabay's own hosts are shown or taken", () => {
  assert.equal(readPhoto(photo(1))?.thumb, "https://pixabay.com/get/w1_640.jpg");
  assert.equal(readPhoto(photo(1, { pageURL: "https://evil.example/x" })), null);
  assert.equal(readPhoto(photo(1, { webformatURL: "https://evil.example/a.jpg", previewURL: "https://evil.example/b.jpg" })), null);
  assert.equal(readPhoto(photo(1, { id: "1; drop" })), null);
  assert.equal(readPhoto(photo(1))?.title, "Rocket, launch, night");
  assert.equal(readPhoto(photo(1))?.credit, "Ada on Pixabay");
  assert.equal(readVideo(video(2))?.thumb, "https://cdn.pixabay.com/video/2_large.jpg");
});

test("a video's copy is the largest a clip may be, by the size Pixabay gives", () => {
  assert.equal(pickVideoCopy(video(2))?.url, "https://cdn.pixabay.com/video/2_large.mp4");
  assert.equal(pickVideoCopy(video(2, { large: CLIP_MAX_BYTES + 1, medium: 12e6 }))?.url, "https://cdn.pixabay.com/video/2_medium.mp4");
  assert.equal(pickVideoCopy(video(2, { large: CLIP_MAX_BYTES + 1 })), null);
});

test("a search gives photos then videos; a video with no copy a clip may be is left out; a key turned down says so", async () => {
  const { get, asked } = net([
    [/api\/videos\//, { json: { hits: [video(7), video(8, { large: CLIP_MAX_BYTES * 2 })] } }],
    [/api\/\?/, { json: { hits: [photo(1), photo(2), { id: 3, pageURL: "https://elsewhere.example" }] } }],
  ]);
  const found = await pixabaySearch(get, "KEY", "rocket launch");
  assert.ok("list" in found);
  assert.deepEqual(found.list.map((x) => `${x.kind}:${x.id}`), ["photo:1", "photo:2", "video:7"]);
  assert.ok(asked.some((u) => u.includes("safesearch=true") && u.includes("q=rocket%20launch")));
  const refused = await pixabaySearch(net([[/./, { status: 400, json: {} }]]).get, "BAD", "x");
  assert.deepEqual(refused, { q: "x", problem: "pkey" });
  assert.equal(PIXABAY_PROBLEMS.pkey, "Pixabay turned your key down. Test it in Settings, under Integrations.");
});

test("a photo used is read again by its id and copied from Pixabay's host, under the still's limit", async () => {
  const ok = net([
    [/api\/\?key=KEY&id=1$/, { json: { hits: [photo(1)] } }],
    [/l1_1280\.jpg/, { body: "jpegbytes", headers: { "content-type": "image/jpeg", "content-length": "9" } }],
  ]);
  const got = await pixabayPhoto(ok.get, "KEY", "1");
  assert.ok("bytes" in got && got.mime === "image/jpeg" && got.item.id === "1");
  /* Too big at 1280: the 640 copy instead. */
  const big = net([
    [/id=1$/, { json: { hits: [photo(1)] } }],
    [/l1_1280\.jpg/, { body: "x", headers: { "content-type": "image/jpeg", "content-length": String(PHOTO_MAX_BYTES + 1) } }],
    [/w1_640\.jpg/, { body: "small", headers: { "content-type": "image/jpeg", "content-length": "5" } }],
  ]);
  const smaller = await pixabayPhoto(big.get, "KEY", "1");
  assert.ok("bytes" in smaller && big.asked.some((u) => u.includes("w1_640")));
  assert.deepEqual(await pixabayPhoto(net([[/id=9/, { status: 400 }]]).get, "KEY", "9"), { problem: "pgone" });
  assert.deepEqual(await pixabayPhoto(net([]).get, "KEY", "../x"), { problem: "pgone" }, "an id that isn't one is never asked about");
});

test("a video used is read again and copied at the length the host says, and only from Pixabay", async () => {
  const ok = net([
    [/api\/videos\/\?key=KEY&id=7$/, { json: { hits: [video(7)] } }],
    [/7_large\.mp4/, { body: "mp4bytes", headers: { "content-type": "video/mp4", "content-length": "8" } }],
  ]);
  const got = await pixabayVideo(ok.get, "KEY", "7");
  assert.ok("body" in got && got.size === 8);
  const moved = net([
    [/id=7$/, { json: { hits: [video(7)] } }],
    [/7_large\.mp4/, { body: "x", url: "https://elsewhere.example/7.mp4", headers: { "content-type": "video/mp4", "content-length": "1" } }],
  ]);
  assert.deepEqual(await pixabayVideo(moved.get, "KEY", "7"), { problem: "paway" }, "a redirect off Pixabay is not taken");
  assert.deepEqual(await pixabayVideo(net([[/id=8$/, { json: { hits: [video(8, { large: CLIP_MAX_BYTES * 2 })] } }]]).get, "KEY", "8"), { problem: "pbig" });
  assert.deepEqual(pixabayRow(readVideo(video(7))!), { credit: "Bo on Pixabay", url: "https://pixabay.com/videos/x-7/", licence: PIXABAY_LICENCE, note: "Pixabay · Sea, waves" });
});

test("the shot page offers Pixabay only on a key, and says where to add one when there isn't", () => {
  const idx = readFileSync("src/index.ts", "utf8");
  assert.match(idx, /const pixabay = !STOCK_KINDS\.includes\(shotB\.picture\.kind\) \? null : !pixKey \? false : stockQ \? await pixabaySearch\(/);
  const route = idx.slice(idx.indexOf('app.post("/p/:id/film/shot/pixabay"'), idx.indexOf('app.post("/p/:id/film/shot/archive"'));
  assert.match(route, /const key = await serviceKey\(c\.env, user\.id, "pixabay"\);\s*if \(!key\) return why\("pkey"\);/, "the person's own key, and none, says so");
  assert.match(route, /new FixedLengthStream\(got\.size\)/);
  assert.match(route, /stock: pixabayRow\(got\.item\)/);
  const shot = readFileSync("src/ui/pages/film-shot.ts", "utf8");
  assert.match(shot, /if \(found === false\) return `[^`]*\$\{esc\(PIXABAY_NO_KEY\)\} <a href="\/settings#integrations"/);
  assert.match(PIXABAY_NO_KEY, /your own key, in Settings under Integrations/);
});
