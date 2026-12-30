/**
 * A VIDEO OF YOURS IN A SCRIPT (src/film-own-footage.ts, decision 184): I
 * write the address of a video on my Footage where a link goes, and it is on
 * the shot; nobody else's ever is, nothing is sent to be downloaded, and a
 * chat can find a moment in my recordings to the hundredth.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";
import { connectServer } from "../src/connect-tools.ts";
import { fromFootage, hitsIn, saidInYours } from "../src/film-own-footage.ts";
import { filmNow, getFilmPlan } from "../src/film-store.ts";
import { shotsNow } from "../src/film-player.ts";
import { attachProxy } from "../src/proxy.ts";
import { saveConnection } from "../src/connections.ts";
import { signerFor } from "../src/film-render.ts";
import { fetchable, ownFootage, wantedOf } from "../src/home-fetch.ts";
import { checkLink } from "../src/link-check.ts";

const L = (id: string): string => `https://aldershot.io/sources/${id}`, YT = "https://www.youtube.com/watch?v=aaaaaaaaaaa";
function world() {
  const raw = new DatabaseSync(":memory:"); realSchema(raw); raw.exec("PRAGMA foreign_keys = OFF");
  const db = fakeD1(raw) as unknown as D1Database;
  for (const u of ["ann", "bob"]) raw.prepare("INSERT INTO v2_users (id, email, plan, is_owner, created_at) VALUES (?, ?, 'studio', 0, 1)").run(u, `${u}@example.invalid`);
  const src = (id: string, user: string, o: Record<string, unknown> = {}) => raw.prepare("INSERT INTO sources (id, user_id, title, origin, r2_key, proxy_r2_key, duration_s, transcript_state, created_at, deleted_at, connection_id) VALUES (?, ?, ?, 'upload', ?, ?, ?, ?, 1, ?, ?)").run(id, user, (o.title as string) ?? `Video ${id}`, `u/${user}/${id}.mov`, (o.proxy as string) ?? null, (o.secs as number) ?? 600, (o.state as string) ?? "ready", (o.gone as number) ?? null, (o.conn as string) ?? null);
  const say = (id: string, idx: number, words: Array<[string, number, number]>) => raw.prepare("INSERT INTO segments (id, source_id, idx, start_ms, end_ms, text, words) VALUES (?, ?, ?, ?, ?, ?, ?)").run(`${id}${idx}`, id, idx, words[0][1] * 1000, words.at(-1)![2] * 1000, words.map((w) => w[0]).join(" "), JSON.stringify(words.map(([w, s, e]) => ({ w: ` ${w}`, s, e }))));
  const chat = connectServer(db, "ann", "grant", "https://aldershot.io", undefined as never), text = async (n: string, a: object) => ((await chat.call(n, a as never)).content as Array<{ text: string }>)[0].text;
  const film = async (script: string) => { const id = /\/p\/([^/]+)\/film/.exec(await text("start_film", { title: "F", script }))![1]; return { id, now: async () => filmNow(db, id, (await getFilmPlan(db, id))!) }; };
  return { raw, db, src, say, text, film };
}

test("ACCEPTANCE: a video on my Footage is on the shot, at my time to the hundredth, with nothing sent for", async () => {
  const w = world();
  w.src("mine-one", "ann", { proxy: "u/ann/one.edit.mp4" }); w.src("mine-two", "ann");
  const f = await w.film(`# One\n\nThat was the week I stopped answering the phone, and then it rang.\n[clip: Me in the van | ${L("mine-one")} | 4:10.37-4:16.02 | me | free | crop 5 5 95 95]\n[then: The phone | ${L("mine-two")} | 0:03-0:05 | me | free | slow 50]\n\nAnother line of it here.\n[clip: Somebody else | ${YT} | 0:10-0:14 | A | free]`);
  /* Starting the film put them on already. */
  const now = await f.now(), on = now.clips.map((c) => [c.key, c.fromMs, c.cut ?? 0]);
  assert.deepEqual(on.sort(), [["u/ann/mine-two.mov", 3000, 1], ["u/ann/one.edit.mp4", 250_370, 0]], "the editing copy where there is one");
  assert.ok(now.clips.find((c) => c.key.endsWith("one.edit.mp4"))!.box && now.clips.find((c) => c.key.endsWith("two.mov"))!.look?.rate === 0.5, "every way of using a clip works on it");
  assert.deepEqual(wantedOf(now.film, now.finds, now.clips).map((x) => x.find.url), [YT], "only what isn't here is wanted from elsewhere");
  assert.equal(await fromFootage(w.db, "ann", f.id, now), 0, "once");
});
test("ACCEPTANCE: somebody else's, one that was deleted, a time past its end and one still only in an archive go on nothing, and are never sent to be downloaded", async () => {
  const w = world();
  w.src("bobs-one", "bob"); w.src("gone-one", "ann", { gone: 5 }); w.src("short-one", "ann", { secs: 4 }); w.src("away-one", "ann", { conn: "c1" });
  const f = await w.film(["bobs-one", "gone-one", "short-one", "away-one"].map((id, k) => `# S${k}\n\nA line that is said number ${k}.\n[clip: It | ${L(id)} | 0:10-0:14 | me | free]`).join("\n\n"));
  const now = await f.now();
  assert.deepEqual(now.clips, [], "starting the film put none of them on");
  assert.equal(await fromFootage(w.db, "ann", f.id, now), 0);
  assert.deepEqual(wantedOf(now.film, now.finds, now.clips), []);
  w.raw.exec("UPDATE sources SET proxy_r2_key = 'u/ann/away.edit.mp4' WHERE id = 'away-one'");
  assert.equal(await fromFootage(w.db, "ann", f.id, now), 1, "read, it has a copy here to play");
});
test("one that is heard is heard, and one taken off its shot stays off", async () => {
  const w = world(); w.src("mine-one", "ann");
  const f = await w.film(`# One\n\n"I never said that to anybody."\n[clip: Me | ${L("mine-one")} | 0:10.25-0:14.5 | me | free | own sound]`);
  assert.equal((await f.now()).clips[0].ownSound, true);
  w.raw.exec("UPDATE film_clips SET off = 1");
  assert.equal(await fromFootage(w.db, "ann", f.id, await f.now()), 0);
});
test("ACCEPTANCE: the link nobody else can open is never a credit, and never under the video on YouTube", async () => {
  const w = world(); w.src("mine-one", "ann");
  const f = await w.film(`# One\n\nThe first line of it is said here.\n[clip: Me | ${L("mine-one")} | 0:10-0:14 | me | free]\n\nThe second line of it is said here.\n[clip: Him | ${YT} | 0:10-0:14 | Channel | free]`);
  const shots = shotsNow(await f.now()), mine = shots.find((x) => JSON.stringify(x).includes("mine-one"))!;
  assert.ok(mine && !mine.credit && !JSON.stringify(shots.flatMap((x) => [x.credit ?? "", ...(x.montage?.cuts ?? []).map((c) => c.credit ?? "")])).includes("sources"));
  const under = JSON.stringify(await w.text("youtube_description", { film_id: f.id }));
  assert.ok(under.includes("aaaaaaaaaaa") && !under.includes("/sources/"), under.slice(0, 400));
  let asked = 0;
  assert.equal((await checkLink(L("mine-one"), 10, (async () => { asked++; return new Response(""); }) as never)).state, "there");
  assert.equal(asked, 0, "and it isn't gone to, to see if it is there");
});
test("what is a link to a video of theirs", () => {
  assert.deepEqual([L("abc-123"), "http://localhost:8787/sources/abc123?x=1", "https://aldershot.io/sources/abc123/edit", "https://aldershot.io.evil.example/sources/abc123", "https://evil.example/sources/abc123", YT].map(ownFootage), ["abc-123", "abc123", null, null, null, null]);
  assert.equal(fetchable(L("abc-123")), true, "a link like any other to whoever only asks that");
});
test("ACCEPTANCE: a chat finds a moment by what is said, over the end of a line, to the hundredth, and only in this person's", async () => {
  const w = world(); w.src("mine-one", "ann", { title: "The van, March" }); w.src("bobs-one", "bob"); w.src("unread", "ann", { state: "unread", title: "Not yet" });
  w.say("mine-one", 0, [["They", 9.1, 9.3], ["don’t", 9.31, 9.62], ["need", 9.62, 9.9]]); w.say("mine-one", 1, [["vampires,", 9.94, 10.57], ["really.", 10.6, 11.02]]); w.say("mine-one", 5, [["vampires", 50, 50.4]]);
  w.say("bobs-one", 0, [["need", 1, 1.2], ["vampires", 1.2, 1.5]]);
  const got = await saidInYours(w.db, "ann", "don't need VAMPIRES");
  assert.deepEqual(got.hits.map((h) => [h.id, h.from, h.till]), [["mine-one", 9310, 10_570]]);
  assert.equal((await saidInYours(w.db, "ann", "vampires")).of, 2);
  assert.equal((await saidInYours(w.db, "ann", "need vampires really", "unread")).of, 0);
  assert.deepEqual(hitsIn([{ text: "a", startMs: 0, endMs: 1 }, { text: "b", startMs: 1, endMs: 2 }], "b a"), []);
  const said = await w.text("find_in_footage", { words: "need vampires" });
  assert.ok(said.includes("0:09.62-0:10.57 in The van, March") && said.includes(L("mine-one")) && !said.includes("bobs"), said);
  const list = await w.text("list_footage", {});
  assert.ok(list.includes(`The van, March, `) && list.includes("Not yet") && /Not yet[^\n]*Not read yet/.test(list) && !list.includes("bobs-one"), list);
  assert.match(await w.text("list_footage", { name: "nothing like it" }), /None of their videos/);
});
test("ACCEPTANCE: a page plays the small copy, and the film is made from the original", async () => {
  const w = world(); w.src("mine-one", "ann", { proxy: "u/ann/sources/mine-one/original.edit.mp4" });
  const sign = signerFor({ DB: w.db, MEDIA_PUBLIC_BASE: "https://files.example" } as never);
  assert.equal(await sign("u/ann/sources/mine-one/original.edit.mp4"), "https://files.example/media/u/ann/mine-one.mov");
  assert.equal(await sign("u/ann/films/x.mp4"), "https://files.example/media/u/ann/films/x.mp4", "any other file is itself");
  w.src("away-one", "ann", { conn: "gone", proxy: "u/ann/sources/away/original.edit.mp4" });
  assert.equal(await sign("u/ann/sources/away/original.edit.mp4"), "https://files.example/media/u/ann/sources/away/original.edit.mp4", "an archive that can't be reached: the copy, and not nothing");
});
test("ACCEPTANCE: a video in my own archive gets a copy here: the machine is sent to the archive, and the copy is kept under my name", async () => {
  const w = world(); w.src("arch-one", "ann", { conn: "c1" });
  const put = new Map<string, number>(), env = { DB: w.db, SESSION_SECRET: "a secret that is long enough to use", RENDER_URL: "https://machine.example", MEDIA_PUBLIC_BASE: "https://files.example", MEDIA: { head: async (k: string) => (put.has(k) ? { size: put.get(k)! } : null), put: async (k: string, b: unknown) => { put.set(k, (await new Response(b as BodyInit).arrayBuffer()).byteLength); } } } as never;
  const conn = await saveConnection(env, "ann", { endpoint: "https://acct.example", bucket: "vlogs", accessKeyId: "AK", secretAccessKey: "shh" });
  const was = globalThis.fetch, asked: string[] = [];
  globalThis.fetch = (async (_u: string, i: RequestInit) => { const url = JSON.parse(String(i.body)).url; if (url) asked.push(url); return new Response("video", { headers: { "x-width": "1280", "x-height": "720" } }); }) as never;
  try { assert.equal((await attachProxy(env, { id: "arch-one", r2_key: "u/ann/arch-one.mov", user_id: "ann", connection_id: conn })).ok, true); } finally { globalThis.fetch = was; }
  assert.ok(asked[0].startsWith("https://acct.example/vlogs/") && !asked[0].includes("files.example"), asked[0]);
  assert.equal((w.raw.prepare("SELECT proxy_r2_key AS k FROM sources WHERE id = 'arch-one'").get() as { k: string }).k, "u/ann/sources/arch-one/original.edit.mp4");
  w.src("arch-two", "ann", { conn: "gone" });
  assert.equal((await attachProxy(env, { id: "arch-two", r2_key: "x.mov", user_id: "ann", connection_id: "gone" })).ok, false, "with no way in, it is said to have failed and isn't looked for in our storage");
  assert.equal(asked.length, 1);
});
