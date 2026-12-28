/**
 * A REAL POST ON THE SCREEN (decision 130).
 *
 * Acceptance in the person's terms: I give a post's address under a line and
 * the post comes up, with what they really wrote; nothing about it is made up
 * by anybody; one that is gone says so; and it is there in the script when I
 * take the script away.
 */
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { swapSays } from "../src/connect-tools.ts";
import { cuesIn } from "../src/film-cues.ts";
import { planDirection } from "../src/film-direction.ts";
import { planFill } from "../src/film-needs.ts";
import { postAt } from "../src/film-post-at.ts";
import { askX, POST_GONE, POST_LATER, postsToRead, readPost, readPosts, type AskPost } from "../src/film-posts.ts";
import { pictureLints } from "../src/film-picture-lints.ts";
import { playerShots, POST_COMING, POST_MISSING } from "../src/film-player.ts";
import { createFilmFromScript, filmNow, getFilmPlan } from "../src/film-store.ts";
import { seeSwap, swapIn } from "../src/film-swap-store.ts";
import { filmScript } from "../src/film-write.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

/** What X answers for a post, in its own shape. */
const answer = (text: string, name = "Ada Vole", handle = "adavole", day = "October 30, 2024") => ({ url: `https://twitter.com/${handle}/status/20`, author_name: name, author_url: `https://twitter.com/${handle}`, html: `<blockquote class="twitter-tweet" data-dnt="true"><p lang="en" dir="ltr">${text}</p>&mdash; ${name} (@${handle}) <a href="https://twitter.com/${handle}/status/20?ref_src=twsrc%5Etfw">${day}</a></blockquote>\n\n`, provider_name: "Twitter" });
const URL20 = "https://x.com/adavole/status/20", SCRIPT = `# One\n\nThat night she wrote one more thing.\n[post: https://twitter.com/adavole/status/20?s=46&t=abc]\n\nNobody saw it until the spring.`;
async function film(script = SCRIPT) {
  const raw = new DatabaseSync(":memory:");
  realSchema(raw);
  raw.exec("PRAGMA foreign_keys = OFF");
  const db = fakeD1(raw) as unknown as D1Database, id = await createFilmFromScript(db, "u1", { title: "One", script }), now = async () => filmNow(db, id, (await getFilmPlan(db, id))!), asked: string[] = [];
  const ask = (say: Awaited<ReturnType<AskPost>>): AskPost => async (url) => { asked.push(url); return say; };
  return { raw, db, id, now, asked, read: async (say: Awaited<ReturnType<AskPost>> = { post: readPost(answer("Fine &amp; well. I’m done here."))! }, at = Date.now()) => { const n = await now(); return readPosts(db, id, n.film, n.drawings, ask(say), () => at); }, shot: async () => { const n = await now(); return playerShots(n.film, n, n.wide)[0]; } };
}

test("ACCEPTANCE: the post on the shot is what X says it is, read once, and there is nothing to check about it", async () => {
  const f = await film(), was = await f.now();
  assert.equal(was.film.sections[0].blocks[0].picture.what, URL20, "one address, however it was copied");
  assert.equal((await f.shot()).label, POST_COMING);
  assert.deepEqual(planFill(was.film).draw, [{ section: "s1", i: 1 }], "nobody is asked to draw it");
  assert.equal(await f.read(), 1);
  assert.deepEqual(f.asked, [URL20]);
  const s = await f.shot(), n = await f.now();
  assert.deepEqual([s.look, s.drawing!.design, s.drawing!.words, s.label, s.post], ["drawing", "post", { platform: "X", name: "Ada Vole", handle: "@adavole", text: "Fine & well. I’m done here.", when: "30 October 2024", stat: "" }, "", URL20]);
  assert.equal(n.film.sections[0].blocks[0].picture.status, "approved");
  assert.deepEqual(postsToRead(n.film, n.drawings), []);
  assert.equal(await f.read(), 0);
  assert.equal(f.asked.length, 1);
});

test("one that is gone says so and is asked for again later; one X didn't answer for, the same", async () => {
  const f = await film(), t = Date.now();
  await f.read({ gone: true }, t);
  assert.equal((await f.shot()).label, POST_MISSING);
  assert.equal((await f.now()).drawings.at(-1)!.why, POST_GONE, "with no address left in the sentence");
  assert.equal(await f.read(null, t + 60_000), 0);
  assert.equal(f.asked.length, 1, "not every time the page is opened");
  await f.read(null, t + 31 * 60_000);
  assert.equal(f.asked.length, 2);
  assert.equal((await f.now()).drawings.at(-1)!.why, POST_LATER);
  await f.read(undefined, t + 65 * 60_000);
  assert.equal((await f.shot()).post, URL20, "put back, it is there");
});

test("what X hands back, read: entities, line breaks, pictures nobody can see, long ones; and what isn't a post isn't one", () => {
  assert.deepEqual(readPost(answer("One.<br>Two &#39;three&#39; <a href=\"https://twitter.com/hashtag/four\">#four</a> <a href=\"https://t.co/abc\">pic.twitter.com/abc</a> <a href=\"https://t.co/x\">https://t.co/x</a>")), { name: "Ada Vole", handle: "@adavole", text: "One. Two 'three' #four", when: "30 October 2024" });
  assert.ok(readPost(answer("word ".repeat(200)))!.text.length <= 400);
  assert.equal(readPost(answer("<a href=\"https://t.co/abc\">pic.twitter.com/abc</a>")), null, "a picture with no words has nothing to show");
  for (const x of [null, {}, { html: 1 }, { html: "<p>hello</p>" }, "x"]) assert.equal(readPost(x), null);
  assert.deepEqual([postAt("https://x.com/a_b/status/123/photo/1"), postAt("https://mobile.twitter.com/a/status/9?s=1"), postAt("https://x.com/a"), postAt("https://notx.com/a/status/1"), postAt("https://x.com.evil.com/a/status/1"), postAt("A drawing")], ["https://x.com/a_b/status/123", "https://x.com/a/status/9", null, null, null, null]);
});

test("X is asked at its own address for showing a post, with nothing of the person's, and never followed anywhere odd", async () => {
  let went = ""; const get = (status: number, body: unknown) => (async (u: string) => { went = u; return new Response(JSON.stringify(body), { status }); }) as unknown as typeof fetch;
  assert.deepEqual(await askX(get(200, answer("Yes.")))(URL20), { post: { name: "Ada Vole", handle: "@adavole", text: "Yes.", when: "30 October 2024" } });
  const u = new URL(went);
  assert.deepEqual([u.host, u.searchParams.get("url"), u.searchParams.get("dnt")], ["publish.twitter.com", "https://twitter.com/adavole/status/20", "1"]);
  assert.deepEqual(await askX(get(404, {}))(URL20), { gone: true });
  assert.equal(await askX(get(500, {}))(URL20), null);
  assert.equal(await askX((async () => { throw new Error("no"); }) as never)(URL20), null);
});

test("the script says it and reads it back; changed to another post, the other one is read; and what is wrong is said", async () => {
  const f = await film();
  await f.read();
  const said = filmScript(await f.now());
  assert.match(said, /one more thing\.\n\[post: https:\/\/x\.com\/adavole\/status\/20\]/);
  assert.equal((await seeSwap(f.db, f.id, said, "One"))!.changes, false);
  assert.match(swapSays((await seeSwap(f.db, f.id, said, "One"))!), /stay/);
  assert.match(cuesIn("She wrote it.\n[post: She said she was fine]").problems.join(), /needs the address of a post on X/);
  await seeSwap(f.db, f.id, said, "One");
  await swapIn(f.db, f.id, said.replace("status/20", "status/21"), "One");
  assert.deepEqual(postsToRead((await f.now()).film, (await f.now()).drawings).map((p) => p.url), ["https://x.com/adavole/status/21"]);
  assert.equal((await f.shot()).post, undefined, "the one before isn't shown for it");
  const m = await f.now();
  assert.equal(postsToRead(m.film, [{ id: "d", ref: { section: "s1", i: 0 }, state: "done", drawing: null, why: null, post: URL20, at: 1 }]).length, 1, "one of another post doesn't count");
  const quiet = (await film("# One\n\n[post: https://x.com/adavole/status/20 | 5 seconds]\n\nIt was late.")).now, b = (await quiet()).film.sections[0].blocks[0];
  assert.deepEqual([b.picture.what, b.dur], [URL20, 5]);
});

test("nobody draws over it, generates over it, or counts it as a drawing", async () => {
  const f = await film();
  const n = await f.now(), p = planDirection(n.film, "fill it", null, new Set(), 100, n.wide);
  assert.ok(p.steps.every((s) => !("refs" in s) || (s.refs as Array<{ i: number }>).every((r) => r.i !== 0)), JSON.stringify(p.steps));
  const g = planDirection(n.film, "generate pictures for the whole film", null, new Set(), 100, n.wide, { offer: { can: true, says: "", leftUsd: null, eachUsd: 0.01 }, off: new Set(), claimed: new Set() } as never), refs = g.steps.flatMap((x) => ("refs" in x ? (x.refs as Array<{ i: number }>) : [])).map((r) => r.i);
  assert.deepEqual(refs, [1], "the other shot is generated, or this tests nothing");
  await f.read();
  const s = await f.shot(), row = Array.from({ length: 6 }, (_, k) => ({ ...s, startS: k * 5, shot: k + 1 }));
  assert.ok(!pictureLints(row).some((x) => x.kind === "drawn"));
  assert.ok(pictureLints(row.map(({ post: _, ...x }) => x)).some((x) => x.kind === "drawn"), "or this tests nothing");
});
