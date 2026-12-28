/**
 * EVERY VERSION, AND A COPY (decision 151). Acceptance in the person's terms:
 * the slow time-lapse that was there on Tuesday can be found and had again,
 * with its clips, three changes later; the film it replaces is kept; and a
 * copy is a film of its own that still plays when the first is deleted.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { DatabaseSync } from "node:sqlite";
import { connectServer } from "../src/connect-tools.ts";
import type { ToolResult } from "../src/connect-mcp.ts";
import type { Env } from "../src/env.ts";
import { addFilmClip } from "../src/film-clips.ts";
import { playerShots } from "../src/film-player.ts";
import { addFilmRule, createFilmFromScript, filmNow, getFilmPlan } from "../src/film-store.ts";
import { scriptsBefore, swapIn } from "../src/film-swap-store.ts";
import { COPIED, filmThen, goBackTo, versionsOf } from "../src/film-versions.ts";
import { filmScript } from "../src/film-write.ts";
import { wantedOf } from "../src/home-fetch.ts";
import { duplicateProject, purge } from "../src/library-ops.ts";
import { renderSwap, renderVersion } from "../src/ui/pages/film-swap.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

const v = (id: string) => `https://www.youtube.com/watch?v=${id.padEnd(11, "0")}`, text = (r: ToolResult) => (r.content[0] as { text: string }).text;
const OPEN = `# The start\n\nHe walked in at nine and nobody said a word.\n[clip: Him | ${v("him")} | 0:05-0:09 | A | free]`, END = `# The end\n\nAnd then he went home.\n[clip: A bus | ${v("bus")} | 0:10-0:14 | A | free]`;
const SLOW = `# Him, every month\n\nThis is him, one month at a time.\n[clip: January | ${v("jan")} | 0:01-0:07 | A | free]\n[then: June | ${v("jun")} | 0:01-0:07 | A | free]\n[face lock]\n\nSlowly, and all of it.\n[clip: December | ${v("dec")} | 0:01-0:09 | A | free]`, FAST = `# Him, quickly\n\nHere is all of it at once.\n[clip: The lot | ${v("lot")} | 0:01-0:03 | A | free]`;
const of = (...parts: string[]) => parts.join("\n\n");
async function world(script: string) {
  const raw = new DatabaseSync(":memory:"); realSchema(raw); raw.exec("PRAGMA foreign_keys = OFF");
  raw.prepare("INSERT INTO v2_users (id, email, created_at) VALUES ('u1', 'a@example.com', 1)").run();
  const db = fakeD1(raw) as unknown as D1Database, id = await createFilmFromScript(db, "u1", { title: "Him", script }), files = new Set<string>();
  const MEDIA = { head: async (k: string) => (files.has(k) ? { size: 1 } : null), delete: async (k: string | string[]) => { for (const x of [k].flat()) files.delete(x); }, list: async ({ prefix }: { prefix: string }) => ({ objects: [...files].filter((k) => k.startsWith(prefix)).map((key) => ({ key, size: 1 })), truncated: false }) };
  const now = async (film = id) => filmNow(db, film, (await getFilmPlan(db, film))!);
  /* Each clip the film wants comes in, as it does from the person's computer. */
  const come = async (at = Date.now()) => { const n = await now(); for (const w of wantedOf(n.film, n.finds, n.clips)) { const key = `u/u1/films/${id}/clips/${/v=([a-z]+)/.exec(w.find.url)![1]}.mp4`; files.add(key); await addFilmClip(db, { projectId: id, ref: w.ref, key, mime: "video/mp4", durMs: 60_000, startMs: w.find.startS * 1000, stock: { credit: "x", url: w.find.url, licence: "free", note: "" }, ...(w.find.look ? { look: w.find.look } : {}), ...(w.cut === undefined ? {} : { cut: w.cut }) } as Parameters<typeof addFilmClip>[1], at); } };
  const T = Date.now(), put = async (s: string, min: number) => { await swapIn(db, id, s, "Him", T + min * 60_000); await come(T + min * 60_000 + 1); };
  await come(T);
  return { raw, db, id, T, files, now, come, put, env: { DB: db, MEDIA } as unknown as Env, call: (tool: string, a: Record<string, unknown> = {}) => connectServer(db, "u1", "g", "https://x.test").call(tool, { film_id: id, ...a }) };
}
/** What a film plays: each shot's length, and each file on it with where it comes in. */
const plays = (n: Awaited<ReturnType<typeof filmNow>>): string => playerShots(n.film, n, n.wide).map((s) => `${s.section && s.sceneTitle}|${s.dur}|${s.clip ? `${s.clip.src.split("/").pop()}@${s.clip.fromS}` : ""}${(s.montage?.cuts ?? []).map((c) => `${c.image.split("/").pop()}@${c.from}`).join(",")}`).join("\n");

test("ACCEPTANCE: what a later change replaced is had again three changes on, with its clips, and what it replaces is kept", async () => {
  const w = await world(of(OPEN, SLOW, END)), slow = plays(await w.now()), said = filmScript(await w.now());
  assert.deepEqual(await versionsOf(w.db, w.id), []);
  await w.put(of(OPEN, FAST, END), 10);
  const TRAIN = END.replace(v("bus"), v("train"));
  await w.put(of(OPEN, FAST, TRAIN), 20);
  await w.put(of(`${OPEN}\n\nHe sat down.`, `${TRAIN}\n\nNobody saw him go.`), 30);
  const last = plays(await w.now()), all = await versionsOf(w.db, w.id);
  assert.deepEqual(all.map((x) => x.titles), [["The start", "Him, quickly", "The end"], ["The start", "Him, quickly", "The end"], ["The start", "Him, every month", "The end"]]);
  assert.deepEqual([all[2].from, all[2].till, all[1].from], [null, w.T + 600_000, w.T + 600_000]);
  assert.ok(all[2].secs > all[1].secs);
  /* Read, and nothing is changed by reading it. */
  assert.equal(filmScript((await filmThen(w.db, w.id, all[2].id))!), said);
  assert.equal(plays((await filmThen(w.db, w.id, all[2].id))!), slow);
  assert.equal(plays(await w.now()), last);
  /* A page left open while the film changed does nothing. */
  assert.equal(await goBackTo(w.db, w.id, all[2].id, all[1].id), false);
  assert.equal(plays(await w.now()), last);
  assert.equal(await goBackTo(w.db, w.id, all[2].id, all[0].id, w.T + 40 * 60_000), true);
  const back = await w.now();
  assert.equal(plays(back), slow, "the same shots, the same files, from the same moments");
  assert.equal(wantedOf(back.film, back.finds, back.clips).length, 0, "and nothing is fetched again");
  /* And from there, back to what it was a moment ago; and to one in the middle. */
  const newest = async () => (await scriptsBefore(w.db, w.id))[0].id, again = await versionsOf(w.db, w.id);
  assert.equal(await goBackTo(w.db, w.id, again[0].id, await newest(), w.T + 50 * 60_000), true);
  assert.equal(plays(await w.now()), last);
  assert.equal(await goBackTo(w.db, w.id, all[1].id, await newest(), w.T + 60 * 60_000), true);
  assert.match(filmScript(await w.now()), /# Him, quickly/);
  assert.doesNotMatch(filmScript(await w.now()), /Nobody saw him go|He sat down|train/);
  assert.match(filmScript(await w.now()), /v=bus/, "a line that stayed has the clip it had then");
});

test("steps on the way to a version aren't each a version, and the script's page has them to read, go back to and copy", async () => {
  const w = await world(of(OPEN, SLOW, END));
  await w.put(of(OPEN, FAST, END), 10);
  await swapIn(w.db, w.id, of(OPEN, END), "Him", w.T + 600_000 + 20_000);
  await swapIn(w.db, w.id, OPEN, "Him", w.T + 600_000 + 40_000);
  const all = await versionsOf(w.db, w.id), before = (await scriptsBefore(w.db, w.id))[0];
  assert.deepEqual(all.map((x) => x.titles.length), [2, 3], "one that was the film for twenty seconds is left out, unless it is the last");
  const now = await w.now(), html = renderSwap({ projectId: w.id, title: "Him", script: "x", film: now.film, before, versions: all, aside: [], seen: null });
  assert.ok(html.includes(`/film/script/${all[1].id}"`) && html.includes('name="do" value="version"') && html.includes(`name="newest" value="${before.id}"`));
  assert.ok(!renderSwap({ projectId: w.id, title: "Him", script: "x", film: now.film, before: null, versions: [], aside: [], seen: null }).includes('id="versions"'));
  const one = renderVersion({ projectId: w.id, title: "Him", version: all[0], newest: before.id, script: "<b>He</b>" });
  assert.ok(one.includes('value="copy"') && one.includes("&lt;b&gt;He&lt;/b&gt;"));
});

test("ACCEPTANCE: a copy plays the same, changes on its own, and still plays when the first is deleted for good; the last one takes the files", async () => {
  const w = await world(of(OPEN, SLOW, END)), first = await w.now();
  /* A take and a drawing, each picked, and a rule for the whole film. */
  const s = first.film.sections[0].id;
  w.raw.prepare("INSERT INTO film_takes (id, project_id, section, block, r2_key, dur_ms, created_at, mime) VALUES ('t1', ?, ?, 0, ?, 4000, ?, 'audio/webm'), ('t2', ?, ?, 0, 'u/u1/x.webm', 4000, ?, 'audio/webm')").run(w.id, s, `u/u1/films/${w.id}/takes/t1.webm`, w.T - 20, w.id, s, w.T - 10);
  w.files.add(`u/u1/films/${w.id}/takes/t1.webm`);
  await addFilmRule(w.db, w.id, { kind: "pick", section: s, block: 0, take: "t1", text: "The first" }, 1);
  assert.equal((await w.now()).takes.at(-1)!.id, "t1");
  const was = await w.now();
  const copy = (await duplicateProject(w.db, w.id, "u1"))!, n = await w.now(copy.id);
  assert.deepEqual([copy.title, copy.film], ["Him (copy)", true]);
  assert.equal(plays(n), plays(await w.now()));
  assert.equal(filmScript(n), filmScript(await w.now()));
  assert.equal(n.takes.at(-1)!.r2Key, `u/u1/films/${w.id}/takes/t1.webm`, "the take that was picked is picked there");
  await swapIn(w.db, copy.id, of(OPEN, FAST), "Him", w.T + 5 * 60_000);
  assert.match(filmScript(await w.now()), /every month/);
  assert.equal(await duplicateProject(w.db, w.id, "somebody else"), null);
  /* One of an earlier version, with the clip it had on a line that has had another since. */
  await w.put(of(OPEN, FAST, END.replace(v("bus"), v("train"))), 10);
  const then = (await duplicateProject(w.db, w.id, "u1", { version: (await versionsOf(w.db, w.id))[0].id, title: "The slow one" }))!;
  assert.equal(then.title, "The slow one");
  assert.match(filmScript(await w.now(then.id)), /every month/);
  assert.equal(plays(await w.now(then.id)), plays(was));
  assert.equal((await versionsOf(w.db, then.id)).length, 0, "its history is its own");
  const before = w.raw.prepare("SELECT COUNT(*) AS n FROM v2_projects").get() as { n: number };
  assert.equal(await duplicateProject(w.db, w.id, "u1", { version: "nothing" }), null);
  assert.equal((w.raw.prepare("SELECT COUNT(*) AS n FROM v2_projects").get() as { n: number }).n, before.n, "a copy that couldn't be made leaves nothing behind");
  /* The first, deleted for good. */
  const del = async (id: string) => { w.raw.prepare("UPDATE v2_projects SET deleted_at = 1 WHERE id = ?").run(id); assert.equal((await purge(w.env, "project", id, "u1")).ok, true); };
  w.files.add(`u/u1/films/${w.id}/renders/old.mp4`);
  await del(w.id);
  const slow = await w.now(then.id);
  for (const c of slow.clips) assert.ok(w.files.has(c.key), `${c.key} still plays in the copy`);
  assert.ok(w.files.has(`u/u1/films/${w.id}/takes/t1.webm`) && !w.files.has(`u/u1/films/${w.id}/renders/old.mp4`), "and what nobody plays is gone");
  await del(then.id);
  assert.ok(w.files.has(`u/u1/films/${w.id}/clips/him.mp4`), "the other copy still has it");
  await del(copy.id);
  assert.deepEqual([...w.files], [], "nobody has it, so it is gone");
});

test("a connected chat finds a version, reads it, goes back to it and copies it", async () => {
  const w = await world(of(OPEN, SLOW, END));
  assert.match(text(await w.call("list_versions")), /never been changed/);
  await w.put(of(OPEN, FAST, END), 10);
  const list = text(await w.call("list_versions")), id = /\(version ([^)]+)\)/.exec(list)![1];
  assert.match(list, /^1 version of “Him”[\s\S]*From the start to [\s\S]*The start; Him, every month; The end/);
  assert.match(text(await w.call("list_versions", { version: id })), /# Him, every month[\s\S]*face lock\]/);
  assert.equal((await w.call("go_back_to", { version: "x" })).isError, true);
  const c = text(await w.call("copy_film", { title: "The quick one" })), to = /\(id ([^)]+)\)/.exec(c)![1];
  assert.equal((await w.call("go_back_to", { version: id })).isError, undefined);
  assert.match(filmScript(await w.now()), /every month/);
  assert.match(filmScript(await w.now(to)), /quickly/);
  assert.deepEqual((w.raw.prepare("SELECT tool FROM connect_log ORDER BY at, rowid").all() as Array<{ tool: string }>).map((r) => r.tool), ["copy_film", "go_back_to"]);
});

test("what a copy has is every column its table has, so one added later isn't lost in it", () => {
  const raw = new DatabaseSync(":memory:"); realSchema(raw);
  for (const [t, cols] of Object.entries(COPIED)) assert.deepEqual((raw.prepare(`PRAGMA table_info(${t})`).all() as Array<{ name: string }>).map((c) => c.name).filter((c) => c !== "id" && c !== "project_id").sort(), cols.split(", ").sort(), t);
});
