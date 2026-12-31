/**
 * A REAL PAGE, AND THE WORDS ON IT (src/page-words.ts, src/film-page.ts,
 * container/page.mjs, decision 203), with a stand-in for the reading.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
// @ts-expect-error The encoder's own file, plain JavaScript.
import { onPage } from "../container/page.mjs";
import { connectServer } from "../src/connect-tools.ts";
import { addFilmClip, wholeSrc } from "../src/film-clips.ts";
import { pageMarks, type PageLine, type PageShot } from "../src/film-page.ts";
import { shotsNow } from "../src/film-player.ts";
import { filmRenderPlan, pushSource } from "../src/film-render.ts";
import { filmNow, getFilmPlan } from "../src/film-store.ts";
import { FRAMES_FROM, keepFrame, photosToFrame } from "../src/photo-frame.ts";
import { askPages, pagesToFind, runPages, setPageSay, tidySay, type ReadPage } from "../src/page-words.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

const words = (...lines: string[]) => lines.flatMap((l, y) => l.split(" ").map((t, x) => ({ t, line: `1.${y}`, box: [x * 0.1, y * 0.1, x * 0.1 + 0.09, y * 0.1 + 0.05] })));
const PAGE = words("The soil is the one", "resource that can not be ex-", "hausted; that can not be", "used up. This is said");

test("words are found where they are printed: over a line's end, in old type misread, and nowhere they aren't", () => {
  const got = onPage(PAGE, "“that can not be exhausted; that can not be used up”");
  assert.deepEqual(got.lines, [[0.1, 0.1, 0.59, 0.15], [0, 0.2, 0.49, 0.25], [0, 0.3, 0.19, 0.35]]); assert.equal(got.share, 1);
  /* One letter wrong in a word is the word. */
  assert.ok(onPage(words("The foil is the one refource that can not be used up"), "The soil is the one resource that can not be used up"));
  assert.equal(onPage(PAGE, "The wheat was all they had left that year"), null); assert.equal(onPage(PAGE, "that can not go"), null, "a few words have to be all there"); assert.equal(onPage([], "x"), null);
  /* The tightest place they are, not the first word of them. */
  assert.deepEqual(onPage(words("can they not be all used up", "can not be used up"), "can not be used up").lines, [[0, 0.1, 0.49, 0.15]]);
});

const at = (o: Partial<PageShot> = {}): PageShot => ({ image: "p", w: 1240, h: 1754, lines: [[0.3, 0.45, 0.65, 0.465], [0.1, 0.48, 0.4, 0.495]], from: 3, till: 6, dur: 9, ...o });
const num = (s: string, k: string): number => Number(new RegExp(`<image[^>]* ${k}="([-\\d.]+)"`).exec(s)![1]);
test("the page is seen whole, then the words fill the frame and stay in it, and light up as they're said", () => {
  const first = pageMarks(at(), 0); assert.ok(num(first, "x") > 0 && num(first, "y") > 0 && num(first, "y") + num(first, "height") < 540, "all of it, with room round it"); assert.ok(!first.includes("mask"));
  let was = 0;
  for (let t = 0; t <= 9; t += 0.1) {
    const s = pageMarks(at(), t), w = num(s, "width"); assert.ok(!/NaN|Infinity/.test(s)); assert.ok(w >= was - 0.01, "it only ever comes closer"); was = w;
    if (t > 3.2) { const x = num(s, "x"), y = num(s, "y"), h = num(s, "height"); for (const l of at().lines) assert.ok(x + l[0] * w >= 0 && x + l[2] * w <= 960 && y + l[1] * h >= 0 && y + l[3] * h <= 540, `words out of frame at ${t.toFixed(1)}`); }
  }
  const lit = (t: number) => [...pageMarks(at(), t).matchAll(/width="([\d.]+)"[^>]*fill="#5F8FF0"/g)].map((m) => Number(m[1]));
  assert.deepEqual(lit(2.9), []); assert.equal(lit(4).length, 1); assert.equal(lit(5.9).length, 2); assert.ok(lit(8.9)[0] > lit(4)[0]);
  const tall = pageMarks(at({ lines: Array.from({ length: 9 }, (_, i): PageLine => [0.4, 0.3 + i * 0.05, 0.5, 0.31 + i * 0.05]) }), 8), th = num(tall, "height"), ty = num(tall, "y"); assert.ok(ty + 0.3 * th >= 0 && ty + 0.71 * th <= 540, "and a tall block of them");
  /* One line at the page's edge, and a short shot. */
  for (const m of [at({ lines: [[0, 0, 0.2, 0.01]] }), at({ dur: 2, from: 0, till: 1 }), at({ w: 1920, h: 1080, lines: [[0.05, 0.1, 0.95, 0.9]] })]) for (const t of [0, 1, 1.9]) assert.ok(!/NaN|Infinity|width="-/.test(pageMarks(m, t)));
});

async function world(cue: string) {
  const raw = new DatabaseSync(":memory:"); realSchema(raw); raw.exec("PRAGMA foreign_keys = OFF");
  const db = fakeD1(raw) as unknown as D1Database; raw.prepare("INSERT INTO v2_users (id, email, plan, is_owner, created_at) VALUES ('ann', 'ann@example.invalid', 'studio', 0, 1)").run();
  const r = await connectServer(db, "ann", "grant", "https://aldershot.io", null, null, undefined, async () => {}).call("start_film", { title: "F", script: `# One\n\nThey said the soil was the one resource that can not be used up.\n${cue}` } as never), id = /\/p\/([^/]+)\/film/.exec((r.content as Array<{ text: string }>)[0].text)![1];
  const now = async () => filmNow(db, id, (await getFilmPlan(db, id))!), key = `u/ann/films/${id}/page.jpg`, ref = { section: (await now()).film.sections[0].id, i: 0 };
  const LINES: PageLine[] = [[0.2, 0.4, 0.6, 0.42]], asked: string[] = [], read: ReadPage = async (_k, say) => { asked.push(say); if (say === "down") throw new Error("no machine"); return { w: 1200, h: 1700, lines: say.includes("used up") ? LINES : [] }; };
  return { raw, db, id, now, key, ref, asked, LINES, put: (stock?: boolean) => addFilmClip(db, { projectId: id, ref, key, mime: "image/jpeg", durMs: null, ...(stock ? { stock: { credit: "Bureau of Soils", url: "https://example.org/a", licence: "public domain", note: "" } } : {}) }, FRAMES_FROM + 5), run: () => runPages({ DB: db } as never, "ann", id, { read }), shot: async () => shotsNow(await now())[0] };
}

test("asked for on the shot: found once, shown whole and gone in to, in the player and in the file", async () => {
  const w = await world("[photo: The bulletin | https://example.org/a | Bureau of Soils | public domain]"); await w.put();
  assert.equal(pagesToFind((await w.now()).film, (await w.now()).clips, []).length, 0, "nothing is read that nobody asked for");
  await setPageSay(w.db, w.id, w.key, " “can not be  used up” "); assert.deepEqual((await w.shot()).paging, { say: "can not be used up", there: null });
  const n0 = await w.now(); assert.equal(photosToFrame(n0.film, n0.clips, n0.finds).length, 0, "a page isn't cut to the frame's shape");
  assert.deepEqual(await w.run(), { done: 1, left: 0 }); assert.deepEqual(await w.run(), { done: 0, left: 0 }); assert.deepEqual(w.asked, ["can not be used up"]);
  const s = await w.shot(); assert.deepEqual(s.page?.lines, w.LINES); assert.equal(s.image, wholeSrc((await w.now()).clips[0])); assert.ok(s.page!.from > 0.5, "when the line gets to them"); assert.equal(s.paging?.there, true);
  const cut = filmRenderPlan([s], { [s.image!]: "data:image/jpeg;base64,AAAA" }).cuts[0], push = cut.push as unknown as PageShot & { move: string; prefix: string; suffix: string }; assert.equal(push.move, "page");
  const sent = (0, eval)(pushSource().replace(/__name\([^)]*\)/g, "")) as (m: unknown, lt: number) => string; assert.equal(sent(push, 3), pageMarks({ image: "data:image/jpeg;base64,AAAA", dur: s.dur, ...s.page! }, 3), "the encoder draws what the player does"); assert.ok(!push.prefix.includes("<image"));
  await keepFrame(w.db, w.id, w.key, { copy: "u/ann/part.jpg", box: [0, 0, 1, 0.4], hand: true }); assert.equal((await w.shot()).image, s.image, "whole, whatever part of it was chosen before");
  /* Not on it: said, and shown as any photo is. */
  await setPageSay(w.db, w.id, w.key, "the moon"); await w.run(); const no = await w.shot(); assert.equal(no.page, undefined); assert.equal(no.paging?.there, false);
  await setPageSay(w.db, w.id, w.key, ""); assert.equal((await w.shot()).paging, undefined);
});

test("asked for in the script, and it goes there and back", async () => {
  const w = await world('[photo: The bulletin | https://example.org/a | Bureau of Soils | public domain | read "can not be used up"]'); await w.put(true);
  assert.equal((await w.run()).done, 1); assert.ok((await w.shot()).page);
  const got = await connectServer(w.db, "ann", "grant", "https://aldershot.io").call("get_film", { film_id: w.id } as never); assert.match(JSON.stringify(got.content), /read \\\\?\\?"can not be used up/);
  const sent: unknown[] = []; assert.equal(await askPages(w.db, async (m) => void sent.push(m), "ann", w.id, await w.now()), false, "nothing left to ask");
  assert.equal(tidySay("a".repeat(500)).length, 240);
});
