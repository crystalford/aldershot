/**
 * SEVERAL CLIPS UNDER ONE LINE, EACH CROPPED (decision 99).
 *
 * In the person's terms: under a line of narration the script lists one clip
 * and then more, and the film cuts between them while the line is said. The
 * computer fetches each; the film plays the ones that are in; a copy with
 * somebody's logo round it shows only the part of its frame that was asked for.
 */
import { filmChecks, filmPackage } from "../src/film-export.ts";
import { renderShot } from "../src/ui/pages/film-shot.ts";
import { WIDE_DEFAULT } from "../src/film-wide.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { cuesIn, cropSays, HANDOFF } from "../src/film-cues.ts";
import { parseSectionRule } from "../src/film-plan.ts";
import { createFilmFromScript, filmNow, getFilmPlan } from "../src/film-store.ts";
import { swapIn, seeSwap } from "../src/film-swap-store.ts";
import { attachFetched, claimNext, queueWanted, wantedOf, type FetchJob } from "../src/home-fetch.ts";
import { arriving, tidyList } from "../src/home-arriving.ts";
import { clipsOfFind } from "../src/film-crew.ts";
import { addFilmClip, cutsOn, dropFilmClip } from "../src/film-clips.ts";
import { CLIP_PUSH, FETCHED_LABEL, shotsNow } from "../src/film-player.ts";
import { filmRenderPlan } from "../src/film-render.ts";
import { phraseStarts } from "../src/film-pace.ts";
import { kindName, shotThumb } from "../src/ui/pages/film-board.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

const T0 = Date.now() - 100_000;
const fresh = () => { const raw = new DatabaseSync(":memory:"); schema(raw); return { raw, db: fakeD1(raw) as unknown as D1Database }; };
const url = (n: number) => `https://www.youtube.com/watch?v=begging000${n}`;
const LINE = "He has never once stopped asking the people who watch him for money, and he never will.";
const SCRIPT = `# Opening\n\n${LINE}\n[clip: The first ask | ${url(1)} | 1:00-1:04 | A channel | public domain | crop 0 12 74 88]\n[then: The second | ${url(2)} | 2:00-2:04 | Another | public domain]\n[then: The third | ${url(3)} | 3:00-3:04 | crop 10 0 100 90]\n\nAnd then he asked again.\n[clip: Once more | ${url(4)} | 4:00-4:06 | A channel | public domain]`;
const film = async (db: D1Database, script = SCRIPT) => { const id = await createFilmFromScript(db, "u1", { title: "T", script }); return { id, now: async () => filmNow(db, id, (await getFilmPlan(db, id))!) }; };
const list = async (db: D1Database, f: Awaited<ReturnType<typeof film>>) => { const n = await f.now(); await queueWanted(db, "u1", f.id, wantedOf(n.film, n.finds, n.clips), T0); };
const jobs = (raw: DatabaseSync) => raw.prepare("SELECT * FROM home_fetch_jobs ORDER BY rowid").all() as unknown as FetchJob[];
/** The computer brings one in, as the route puts it on. */
async function land(raw: DatabaseSync, db: D1Database, f: Awaited<ReturnType<typeof film>>, n: number, at = T0 + n) {
  const j = jobs(raw).find((x) => x.url === url(n))!, now = await f.now(), find = now.finds.filter((x) => x.ref.section === j.section && x.ref.i === j.block).at(-1)!, all = clipsOfFind(find), cut = all.findIndex((x) => x.url === j.url);
  raw.prepare("UPDATE home_fetch_jobs SET status = 'done', r2_key = ?, seconds = 15 WHERE id = ?").run(`u/u1/films/f/clips/${n}.mp4`, j.id);
  return attachFetched(db, { ...j, r2_key: `u/u1/films/f/clips/${n}.mp4`, seconds: 15 }, { find: all[cut], kind: "wanted", hasClip: false, sync: false, ...(find.then ? { cut } : {}) }, at);
}

test("a script puts more clips under the words the one above them is under, in order, with the part of each frame to show", () => {
  const { parts, problems } = cuesIn(SCRIPT.split("\n\n")[1]);
  assert.deepEqual(problems, []);
  assert.equal(parts.length, 1);
  assert.deepEqual(parts[0].cues.map((c) => c.link), [{ url: url(1), atS: 60, tillS: 64, who: "A channel", terms: "public domain", crop: [0, 0.12, 0.74, 0.88], then: [{ what: "The second", url: url(2), atS: 120, tillS: 124, who: "Another", terms: "public domain" }, { what: "The third", url: url(3), atS: 180, tillS: 184, crop: [0.1, 0, 1, 0.9] }] }]);
  const bad = (cue: string, line = "Words.") => cuesIn(`${line}\n${cue}`).problems.join(" ");
  assert.match(bad(`[then: x | ${url(1)}]`), /no clip above it/);
  assert.match(bad(`[clip: x | ${url(1)}]\n[then: y]`), /needs a link/);
  assert.match(bad(`[clip: x | ${url(1)} | crop 70 0 20 90]`), /isn’t a part of the frame/);
  assert.match(bad(`[clip: x | ${url(1)} | crop 0 0 120 90]`), /isn’t a part of the frame/);
  assert.match(bad(`[clip: x | crop 0 0 50 50]`), /no link/);
  assert.match(bad(`[clip: x | ${url(1)}]${`\n[then: y | ${url(2)}]`.repeat(60)}`), /more than 60 clips/);
  assert.equal(bad(`[clip: x | ${url(1)}]${`\n[then: y | ${url(2)}]`.repeat(7)}`), "");
  assert.equal(cropSays([0, 0.12, 0.74, 0.88]), "crop 0 12 74 88");
  assert.ok(HANDOFF.includes("[then: "));
});

test("a link holds only what one may: no more than sixty clips, a crop inside the frame, and nothing under the ones that follow", () => {
  const rule = (link: object) => parseSectionRule({ kind: "link", section: "s1", block: 0, text: "t", link }, "r", true, 3).link;
  const ok = { url: url(1), crop: [0, 0, 0.5, 1], then: [{ url: url(2), atS: 3, crop: [0.5, 0, 1, 1] }] };
  assert.deepEqual(rule(ok), ok);
  for (const bad of [{ then: [] }, { then: Array.from({ length: 60 }, () => ({ url: url(2) })) }, { then: [{ url: "x" }] }, { then: [{ url: url(2), then: [{ url: url(3) }] }] }, { then: [{ url: url(2), by: "scout" }] }, { crop: [0.5, 0, 0.5, 1] }, { crop: [0, 0, 2, 1] }, { crop: "all" }]) assert.throws(() => rule({ url: url(1), ...bad }), JSON.stringify(bad));
});

test("each clip under a line is fetched for its share of it, once, and the film cuts between the ones that are in, in the script's order", async () => {
  const { raw, db } = fresh(), f = await film(db);
  await list(db, f);
  await list(db, f);
  assert.deepEqual(jobs(raw).map((j) => [j.url, j.at_s]), [[url(1), 60], [url(2), 120], [url(3), 180], [url(4), 240]]);
  /* They land in any order. */
  assert.ok((await land(raw, db, f, 3)).onShot);
  let s = shotsNow(await f.now())[0];
  assert.ok(s.clip?.src.endsWith("/3.mp4") && !s.montage, "one is in: it plays");
  assert.deepEqual(s.clip!.view, { box: [0.1, 0, 1, 0.9], push: CLIP_PUSH });
  await land(raw, db, f, 1);
  await land(raw, db, f, 2);
  s = shotsNow(await f.now())[0];
  assert.equal(s.clip, null);
  assert.deepEqual(s.montage!.cuts.map((c) => [c.image.split("/").pop(), c.video, c.from, c.view?.box ?? null, c.credit]), [["1.mp4", true, 3, [0, 0.12, 0.74, 0.88], "Credit: A channel"], ["2.mp4", true, 3, [0, 0, 1, 1], "Credit: Another"], ["3.mp4", true, 3, [0.1, 0, 1, 0.9], s.montage!.cuts[2].credit]]);
  assert.deepEqual(s.montage!.edges, phraseStarts(LINE, s.dur - (s.breath ?? 0), 3), "each where a phrase starts");
  assert.ok(s.montage!.edges);
  assert.match(shotThumb(s), /^<video [^>]*data-thumb="\/media\/[^"]*1\.mp4#t=3"/);
  assert.equal(s.label, FETCHED_LABEL);
  /* And the file is cut the same. */
  const cut = filmRenderPlan([s] as never).cuts[0] as { montageClips?: { pieces: Array<{ key: string; view?: { box: number[] } } | null> } };
  assert.deepEqual(cut.montageClips!.pieces.map((p) => p!.view?.box ?? null), [[0, 0.12, 0.74, 0.88], [0, 0, 1, 1], [0.1, 0, 1, 0.9]]);
  const n = await f.now();
  assert.deepEqual(wantedOf(n.film, n.finds, n.clips).map((w) => w.find.url), [url(4)], "nothing under that line is asked for again");
});

test("while some are still coming the film says how many, and one landing doesn't take the others off the list", async () => {
  const { raw, db } = fresh(), f = await film(db);
  await list(db, f);
  await land(raw, db, f, 2);
  let n = await f.now(), want = wantedOf(n.film, n.finds, n.clips);
  assert.deepEqual(want.map((w) => w.cut), [0, 2, undefined]);
  const a = (await arriving(db, "u1", f.id, want, n.clips, Date.now(), () => "x"))!;
  assert.deepEqual([a.in, a.of, a.waiting, a.shots.size], [1, 4, 3, 2]);
  /* Another film's file that holds the first one's stretch goes straight on: only that one comes off the list. */
  raw.prepare("INSERT INTO home_fetch_jobs (id, user_id, project_id, section, block, url, from_s, to_s, at_s, status, r2_key, seconds, created_at) VALUES ('bbbbbbbbbbbbbbbb', 'u1', ?, 's9', 0, ?, 50, 80, 55, 'done', 'u/u1/films/f/clips/old.mp4', 30, 1)").run(f.id, url(1));
  assert.equal(await tidyList(db, f.id, want, n.clips, () => false, T0 + 50), 1);
  assert.deepEqual(jobs(raw).filter((j) => j.section !== "s9").map((j) => j.status), ["dropped", "done", "queued", "queued"]);
  n = await f.now(); want = wantedOf(n.film, n.finds, n.clips);
  assert.deepEqual(want.map((w) => w.cut), [2, undefined]);
  assert.equal(shotsNow(n)[0].montage!.cuts.length, 2);
  assert.equal((await arriving(db, "u1", f.id, want, n.clips, Date.now(), () => "x"))!.in, 2, "two clips on one shot are two clips");
  assert.ok(await claimNext(db, "u1", "2", Date.now()));
});

test("two parts of one video under a line are two clips, each in its place", async () => {
  const { raw, db } = fresh(), f = await film(db, `# Opening\n\n${LINE}\n[clip: One part | ${url(1)} | 1:00-1:04]\n[then: Another part | ${url(1)} | 9:00-9:04]`);
  await list(db, f);
  const [a, b] = jobs(raw), find = (await f.now()).finds[0], all = clipsOfFind(find);
  for (const [j, cut] of [[b, 1], [a, 0]] as const) await attachFetched(db, { ...j, r2_key: `u/u1/films/f/clips/part${cut}.mp4`, seconds: 15 }, { find: all[cut], kind: "wanted", hasClip: false, sync: false, cut }, T0 + 5 - cut);
  const n = await f.now();
  assert.deepEqual(shotsNow(n)[0].montage!.cuts.map((c) => c.image.split("/").pop()), ["part0.mp4", "part1.mp4"]);
  assert.deepEqual(wantedOf(n.film, n.finds, n.clips), []);
});

test("a file of the person's own, put on the shot since, is its picture; taken off, the clips are back", async () => {
  const { raw, db } = fresh(), f = await film(db);
  await list(db, f);
  for (const n of [1, 2, 3]) await land(raw, db, f, n);
  const ref = { section: (await f.now()).film.sections[0].id, i: 0 };
  const own = await addFilmClip(db, { projectId: f.id, ref, key: "u/u1/films/f/clips/own.mp4", mime: "video/mp4", durMs: 9000 }, Date.now() + 1000);
  let n = await f.now();
  assert.equal(cutsOn(n.clips, ref, n.finds[0]), null);
  assert.ok(shotsNow(n)[0].clip!.src.endsWith("own.mp4"));
  await dropFilmClip(db, f.id, ref, n.clips.find((c) => c.cut === 2)!.id);
  n = await f.now();
  assert.deepEqual(wantedOf(n.film, n.finds, n.clips).map((w) => w.find.url), [url(4)], "nothing more is fetched for a line whose picture is theirs");
  await dropFilmClip(db, f.id, ref, own);
  n = await f.now();
  assert.equal(shotsNow(n)[0].montage!.cuts.length, 2);
});

test("another script with the same line and other clips under it changes them; the same script changes nothing", async () => {
  const { raw, db } = fresh(), f = await film(db);
  await list(db, f);
  for (const n of [1, 2, 3]) await land(raw, db, f, n);
  assert.equal((await seeSwap(db, f.id, SCRIPT, "T"))!.changes, false);
  const other = SCRIPT.replace(/\n\[then: The third[^\]]*\]/, "");
  assert.equal((await seeSwap(db, f.id, other, "T"))!.changes, true);
  await swapIn(db, f.id, other, "T", Date.now());
  const n = await f.now();
  assert.equal(n.finds.find((x) => x.ref.i === 0)!.then!.length, 1);
});

test("the board's small picture shows the part of the frame the film shows, and says it is clips", async () => {
  const { raw, db } = fresh(), f = await film(db);
  await list(db, f);
  for (const n of [1, 2, 3]) await land(raw, db, f, n);
  const shot = shotsNow(await f.now())[0];
  const cropped = shot.montage!.cuts.find((c) => c.view!.box[0] > 0 || c.view!.box[1] > 0)!;
  assert.ok(cropped, "one of the three is cropped");
  assert.ok(shotThumb({ ...shot, montage: { cuts: [cropped] } } as never).includes(` data-part="${cropped.view!.box.join(",")}"`));
  assert.ok(shotThumb({ ...shot, montage: null, clip: { src: "/media/a.mp4", durS: 9, fromS: 1, view: { box: [0.1, 0.2, 0.6, 0.7], push: 0 } } } as never).includes(' data-part="0.1,0.2,0.6,0.7"'));
  assert.ok(shotThumb({ ...shot, montage: null, title: "A title", clip: { src: "/media/a.mp4", durS: 9, fromS: 1, view: { box: [0.1, 0.2, 0.6, 0.7], push: 0 } } } as never).includes(' data-part="0.1,0.2,0.6,0.7"'));
  const { view: _all, ...whole } = shot.montage!.cuts.find((c) => c !== cropped)!;
  assert.doesNotMatch(shotThumb({ ...shot, montage: { cuts: [whole] } } as never), /data-part/);
  const b = (await f.now()).film.sections[0].blocks[0];
  assert.equal(kindName(b, shot), "Clips, cut together");
  assert.equal(kindName(b, { ...shot, montage: { cuts: [{ image: "/a.jpg", credit: null }, whole] } } as never), "Pictures, cut together");
});

test("a script that changes only whose a clip is credits it to them, from the file already here, and leaves a file of the person's own alone", async () => {
  const { raw, db } = fresh(), f = await film(db);
  await list(db, f);
  for (const n of [1, 2, 3, 4]) await land(raw, db, f, n);
  const other = SCRIPT.replace(`${url(4)} | 4:00-4:06 | A channel`, `${url(4)} | 4:00-4:06 | The right channel`).replace(`${url(2)} | 2:00-2:04 | Another`, `${url(2)} | 2:00-2:04 | Someone else`);
  assert.equal((await seeSwap(db, f.id, other, "T"))!.changes, true);
  await swapIn(db, f.id, other, "T", Date.now());
  let n = await f.now();
  await tidyList(db, f.id, wantedOf(n.film, n.finds, n.clips), n.clips, () => true, Date.now() + 9);
  n = await f.now();
  assert.equal(wantedOf(n.film, n.finds, n.clips).length, 0, "nothing is fetched again");
  const [two, one] = shotsNow(n);
  assert.equal(one.credit ?? one.by, "Credit: The right channel");
  assert.deepEqual(two.montage!.cuts.map((c) => c.stock!.credit).slice(0, 2), ["A channel", "Someone else"]);
  assert.equal((await seeSwap(db, f.id, other, "T"))!.changes, false, "and saying it again changes nothing");
  assert.equal((await seeSwap(db, f.id, other.replace(" | The right channel", ""), "T"))!.changes, false, "a script that doesn't say whose takes nobody's name off");
  /* Their own file on the shot, put there instead of the link's. */
  await addFilmClip(db, { projectId: f.id, ref: { section: n.film.sections[0].id, i: 1 }, key: "u/u1/films/f/clips/mine.mp4", mime: "video/mp4", durMs: 9000 }, Date.now() + 20);
  assert.equal((await seeSwap(db, f.id, other.replace("The right channel", "A third"), "T"))!.changes, false);
});

test("the clips under a line change when they are put in another order, or the first is said to be somebody else's", async () => {
  const { raw, db } = fresh(), f = await film(db);
  await list(db, f);
  for (const n of [1, 2, 3, 4]) await land(raw, db, f, n);
  const [a, b, c] = [1, 2, 3].map((n) => new RegExp(`\\[(?:clip|then): ([^\\]]*begging000${n}[^\\]]*)\\]`).exec(SCRIPT)![1]);
  const put = async (script: string, at: number) => {
    assert.equal((await seeSwap(db, f.id, script, "T"))!.changes, true);
    await swapIn(db, f.id, script, "T", at);
    const n = await f.now();
    await tidyList(db, f.id, wantedOf(n.film, n.finds, n.clips), n.clips, () => true, at + 9);
    assert.equal((await seeSwap(db, f.id, script, "T"))!.changes, false);
    return shotsNow(await f.now())[0].montage!.cuts.map((x) => [x.stock!.url, x.stock!.credit]);
  };
  const order = (xs: string[]) => SCRIPT.replace(/\[clip: The first[\s\S]*?\n\n/, `${xs.map((x, i) => `[${i ? "then" : "clip"}: ${x}]`).join("\n")}\n\n`), now = Date.now();
  assert.deepEqual((await put(order([c, b, a]), now)).map((x) => x[0]), [url(3), url(2), url(1)], "the last one first, which is the file the shot had newest");
  assert.deepEqual((await put(order([c, b.replace("Another", "Its owner"), a]), now + 1000))[1], [url(2), "Its owner"]);
  assert.deepEqual((await put(order([`${c} | Whose it is`, b.replace("Another", "Its owner"), a]), now + 2000))[0], [url(3), "Whose it is"]);
});

test("the film's record: clips cut together are footage and never called generated, and one that is here isn't called only linked", async () => {
  const { raw, db } = fresh(), f = await film(db);
  await list(db, f);
  const checks = async () => { const n = await f.now(); return filmChecks(n.film, { claims: [], wide: { ...WIDE_DEFAULT }, shots: shotsNow(n) }); };
  const line = async (name: string) => (await checks()).find((c) => c.name === name)!.line;
  for (const n of [1, 2, 3, 4]) await land(raw, db, f, n);
  assert.ok(shotsNow(await f.now())[0].montage, "the first line is several clips");
  assert.equal(await line("Generated pictures"), "Nothing generated, so nothing to label.");
  assert.doesNotMatch(await line("Other people’s footage"), /never downloaded/);
  const n = await f.now(), files = filmPackage("T", "", n.film, { claims: [], wide: { ...WIDE_DEFAULT }, shots: shotsNow(n) }, new Date(T0));
  assert.ok(JSON.parse(files.find((x) => x.name === "manifest.json")!.data).shots.every((s: { generated: unknown }) => s.generated === null));
});

test("in the list on a shot's page, a shot somebody speaks in says their words, and one with nobody talking says that", async () => {
  const { raw, db } = fresh(), f = await film(db, `# One\n\n"I have never missed a vote."\n[clip: Him | ${url(1)} | 0:02-0:05 | A | free | own sound]\n\nHe had.\n[clip: The board | ${url(2)} | 0:02-0:05 | A | free]\n\n[quiet: The door | ${url(3)} | 0:02-0:05 | A | free]`);
  await list(db, f);
  await land(raw, db, f, 1);
  raw.prepare("UPDATE film_clips SET own_sound = 1").run();
  const n = await f.now();
  assert.equal(n.film.sections[0].blocks[0].sound.mode, "sync");
  const html = renderShot({ projectId: f.id, film: n.film, section: n.film.sections[0], i: 1, drawings: [], edited: false, oldTake: false }), rows = html.slice(html.indexOf('class="shot-film"'), html.indexOf("</nav>"));
  assert.match(rows, /“I have never missed a vote\.”/);
  assert.match(rows, /He had\./);
  assert.equal(rows.match(/No talking for/g)?.length, 1, "only the quiet one");
});
