/**
 * AN OLD FILM GONE THROUGH, SHOT BY SHOT (src/film-reels.ts): what each shot
 * is called and why, what is kept, and a shot that is used and stops where
 * it stops.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { askReel, filmReel, filmReels, judgeShots, OldMachine, readShots, REEL_MAX_BYTES, REEL_PROBLEMS, REEL_STALE_MS, REEL_STOPPED, reelNow, reelStart, runReel, type ReelShot } from "../src/film-reels.ts";
import { ARCHIVE_FIND, archiveItem, readArchiveSearch, type ArchiveItem } from "../src/stock-archive.ts";
import { addFilmClip, CLIP_MAX_BYTES, filmClips } from "../src/film-clips.ts";
import { createFilmFromScript, editShot, filmNow, getFilmPlan } from "../src/film-store.ts";
import { shotsNow } from "../src/film-player.ts";
import { filmRenderPlan } from "../src/film-render.ts";
import { stockEdit } from "../src/stock-nasa.ts";
import { storedBytes } from "../src/storage.ts";
import { purge } from "../src/library-ops.ts";
import { renderReel, REEL_USE, REEL_USED, REEL_WAIT, reelLinks } from "../src/ui/pages/film-reel.ts";
import { renderShot } from "../src/ui/pages/film-shot.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

const src = (...p: string[]) => readFileSync(join(import.meta.dirname, "..", ...p), "utf8");
const PD = "https://creativecommons.org/publicdomain/mark/1.0/";
const shot = (s: Partial<ReelShot> = {}): ReelShot => ({ from: 0, to: 6, best: 1, how: "cut", light: 100, contrast: 40, sharp: 1, move: 0.002, panX: 0, panY: 0, jolt: 0.1, still: null, ...s });
const said = (shots: ReelShot[], extra: object = {}) => ({ v: 1, seconds: 60, cut: false, box: [0.1, 0, 0.9, 1], shots, stills: btoa("abcdefgh"), ...extra });

async function film() {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  const db = fakeD1(raw) as unknown as D1Database;
  const id = await createFilmFromScript(db, "u1", { title: "The Dust Bowl", script: "The grass held the soil.\n\nThen the wind came." });
  const p0 = (await getFilmPlan(db, id))!;
  const ref = { section: p0.sections[0].id, i: 0 };
  await editShot(db, id, p0, ref, stockEdit({ id: "A", title: "The plains", year: null, credit: "", thumb: "", page: "" }), 1000);
  const item: ArchiveItem = readArchiveSearch({ response: { docs: [{ identifier: "plow", title: "The Plow", creator: "National Archives", licenseurl: PD }] } })![0];
  const files = new Map<string, number>();
  const MEDIA = { put: async (k: string, body: unknown) => { files.set(k, body instanceof ReadableStream ? new Uint8Array(await new Response(body).arrayBuffer()).length : (body as Uint8Array).length); }, head: async (k: string) => (files.has(k) ? { size: files.get(k) } : null), delete: async (k: string) => void files.delete(k) };
  const asked: string[] = [];
  const get = async (u: string) => {
    asked.push(u);
    const answer = (body: unknown, headers: Record<string, string> = {}) => ({ ok: true, status: 200, url: u, headers: { get: (k: string) => headers[k] ?? null }, json: async () => body, body: new Response(new Uint8Array([1, 2, 3])).body });
    return u.includes("/metadata/") ? answer({ metadata: { identifier: "plow", title: "The Plow", licenseurl: PD }, files: [{ name: "plow.mp4", size: "3" }] }) : answer(null, { "content-type": "video/mp4", "content-length": "3" });
  };
  const now = async () => filmNow(db, id, (await getFilmPlan(db, id))!);
  const run = (reel: string, look: () => Promise<unknown>) => runReel({ DB: db, MEDIA: MEDIA as unknown as R2Bucket }, { userId: "u1", projectId: id, id: reel, jobId: "j" }, look, get as never);
  return { raw, db, id, ref, item, files, MEDIA, asked, now, run };
}
/* The Workers runtime's own; a plain pipe stands in for it here. */
(globalThis as { FixedLengthStream?: unknown }).FixedLengthStream ??= class extends TransformStream { constructor(_n: number) { super(); } };

test("each shot says why it is Strong, Worth a look or a Long shot, and what is wrong comes first", () => {
  const one = (s: Partial<ReelShot>) => { const [j] = judgeShots([shot(s)]); return `${j.band}: ${j.why}`; };
  assert.equal(one({}), "strong: 6 seconds, sharp. The camera holds and something moves.");
  assert.equal(one({ panX: 3 }), "strong: 6 seconds, sharp. The view moves to the right.");
  assert.equal(one({ panX: -3 }), "strong: 6 seconds, sharp. The view moves to the left.");
  assert.equal(one({ panY: 3 }), "strong: 6 seconds, sharp. The view moves down.");
  assert.equal(one({ move: 0.1 }), "strong: 6 seconds, sharp. There is a lot of movement in it.");
  assert.equal(one({ move: 0 }), "look: 6 seconds, sharp. Almost nothing moves in it. It could be a sign or a title, or a view that wants a slow push in.");
  assert.equal(one({ sharp: 0.3 }), "look: Soft: it may be out of focus, or a plain sky. 6 seconds. The camera holds and something moves.");
  assert.equal(one({ jolt: 2, to: 1.2 }), "long: Only 1.2 seconds long. The picture jumps about. The camera holds and something moves.");
  /* No number reaches a person but a time (invariant 3). */
  for (const s of [{}, { sharp: 0.31, jolt: 1.77 }, { light: 25 }]) assert.ok(!/0\.\d|%/.test(one(s)), one(s));
});

test("black and blank stretches aren't shots, and the rest are numbered in the film's order", () => {
  const j = judgeShots([shot({ light: 2 }), shot({ from: 6, to: 12, best: 7 }), shot({ contrast: 1 }), shot({ from: 20, to: 26, best: 20 })]);
  assert.deepEqual(j.map((s) => [s.n, s.from]), [[1, 6], [2, 20]]);
});

test("a shot comes in at its best, moved back when the stretch wanted would run off its end", () => {
  assert.equal(reelStart({ from: 10, to: 20, best: 12 }, 4), 12);
  assert.equal(reelStart({ from: 10, to: 20, best: 18 }, 4), 16);
  assert.equal(reelStart({ from: 10, to: 12, best: 11 }, 4), 10);
});

test("the machine's answer is read closed: shots in order, inside the film, or nothing", () => {
  const ok = readShots(said([shot({ still: [0, 4] }), shot({ from: 6, to: 9, best: 6, still: [4, 99] })]))!;
  assert.deepEqual(ok.shots.map((s) => s.still), [[0, 4], null], "a still that runs past the file of them is no still");
  for (const bad of [null, {}, said([shot({ to: 90 })]), said([shot(), shot({ from: 3, to: 9, best: 3 })]), said([shot({ best: 7 })]), said([shot({ sharp: NaN })]), said([shot({ to: 0 })]), { ...said([]), seconds: 0 }, { ...said([]), stills: "\u2603" }]) assert.equal(readShots(bad), null, JSON.stringify(bad));
});

test("ACCEPTANCE: a film is copied in once, gone through once, and kept with its credit and its licence", async () => {
  const f = await film();
  const a = await askReel(f.db, "u1", f.id, f.item, 1000);
  assert.equal(a.send, true);
  assert.deepEqual(await askReel(f.db, "u1", f.id, f.item, 2000), { id: a.id, send: false }, "asked for twice, it is the same one");
  let looked = 0;
  const look = async () => { looked++; return said([shot({ still: [0, 4] })]); };
  assert.equal(await f.run(a.id, look), true);
  assert.equal(await f.run(a.id, look), true);
  assert.equal(looked, 1, "a job delivered twice goes through it once");
  assert.equal(f.asked.filter((u) => u.includes("/download/")).length, 1);
  const r = (await filmReel(f.db, f.id, a.id))!;
  assert.deepEqual([r.credit, r.url, r.licence, r.shots!.length, r.seconds], ["National Archives", "https://archive.org/details/plow", `Public domain (${PD})`, 1, 60]);
  assert.deepEqual(r.box, [0.1, 0, 0.9, 1]);
  assert.equal(f.files.get(r.key!), 3);
  assert.equal(f.files.get(r.stillsKey!), 8);
  /* It takes room, and deleting the film for good gives the room back. */
  assert.equal(await storedBytes(f.db, "u1"), 3);
  f.raw.prepare("UPDATE v2_projects SET deleted_at = 1 WHERE id = ?").run(f.id);
  f.raw.exec("PRAGMA foreign_keys = OFF");
  assert.equal((await purge({ DB: f.db, MEDIA: f.MEDIA } as never, "project", f.id, "u1")).ok, true);
  assert.deepEqual([f.files.size, await storedBytes(f.db, "u1"), (await filmReels(f.db, f.id)).length], [0, 0, 0]);
});

test("every way it can fail says so on its row, and trying again keeps the copy already here", async () => {
  const f = await film();
  const a = await askReel(f.db, "u1", f.id, f.item, 1000);
  assert.equal(await f.run(a.id, async () => { throw new Error("the machine answered 500 for https://store.example/x.mp4?X-Amz-Signature=abc"); }), false);
  /* Why, where the owner can read it: with no address in it, and never on the person's page. */
  const kept = f.raw.prepare("SELECT where_, message FROM site_errors").all() as Array<{ where_: string; message: string }>;
  assert.deepEqual(kept.map((k) => [k.where_, k.message]), [["job film-reel", "the machine answered 500 for <address>"]]);
  let r = (await filmReel(f.db, f.id, a.id))!;
  assert.deepEqual(reelNow(r, 1500), { state: "failed", why: REEL_PROBLEMS.look });
  /* A machine that hasn't been updated yet is said to be that, and not a film that can't be read. */
  await askReel(f.db, "u1", f.id, f.item, 4000);
  assert.equal(await f.run(a.id, async () => { throw new OldMachine("old"); }), false);
  assert.equal((await filmReel(f.db, f.id, a.id))!.why, REEL_PROBLEMS.updating);
  assert.ok(src("src", "film-reels.ts").includes("if (res.status === 404) throw new OldMachine("));
  assert.equal((await askReel(f.db, "u1", f.id, f.item, 5000)).send, true);
  assert.equal(reelNow((await filmReel(f.db, f.id, a.id))!, 5001).state, "working");
  assert.equal(await f.run(a.id, async () => ({ odd: true })), false);
  await askReel(f.db, "u1", f.id, f.item, 6000);
  assert.equal(await f.run(a.id, async () => said([shot({ light: 1 })])), true);
  r = (await filmReel(f.db, f.id, a.id))!;
  assert.equal(reelNow(r, 7000).state, "none");
  assert.equal(f.asked.filter((u) => u.includes("/download/")).length, 1, "copied once over three tries");
  assert.deepEqual(reelNow({ shots: null, why: null, askedAt: 0 }, REEL_STALE_MS + 1), { state: "failed", why: REEL_STOPPED });
  /* Somebody else's film is not gone through. */
  await assert.rejects(runReel({ DB: f.db, MEDIA: f.MEDIA as unknown as R2Bucket }, { userId: "u2", projectId: f.id, id: a.id, jobId: "j" }, async () => said([])));
});

test("a film too long for a clip can still be gone through", async () => {
  const get = async () => ({ ok: true, status: 200, headers: { get: () => null }, json: async () => ({ metadata: { identifier: "a", title: "A", licenseurl: PD }, files: [{ name: "big.mp4", size: String(CLIP_MAX_BYTES + 1) }, { name: "small.mp4", size: "9" }, { name: "huge.mp4", size: String(REEL_MAX_BYTES + 1) }] }) });
  assert.deepEqual(await archiveItem(get as never, "a", REEL_MAX_BYTES).then((x) => ("name" in x ? x.name : x)), "big.mp4");
  assert.deepEqual(await archiveItem(get as never, "a", CLIP_MAX_BYTES).then((x) => ("name" in x ? x.name : x)), "small.mp4");
});

test("ACCEPTANCE: a shot that is used stops where it stops, in the player, in the file and in a montage; an uploaded clip has no such end", async () => {
  const f = await film();
  const put = (key: string, from: number, to: number, reelId?: string) => addFilmClip(f.db, { projectId: f.id, ref: f.ref, key, mime: "video/mp4", durMs: to * 1000, startMs: from * 1000, ...(reelId ? { reelId } : {}) }, 2000 + from);
  await put("u/u1/up.mp4", 0, 9);
  assert.equal((await filmClips(f.db, f.id))[0].tillMs, null);
  await put("u/u1/plow.mp4", 40, 43, "r1");
  let s = shotsNow(await f.now())[0];
  assert.deepEqual([s.look, s.clip!.fromS, s.clip!.tillS], ["clip", 40, 43]);
  const cut = (filmRenderPlan(shotsNow(await f.now())) as unknown as { cuts: Array<{ clip?: { from: number; till?: number }; montageClips?: { pieces: Array<{ till?: number } | null> } }> }).cuts[0];
  assert.deepEqual([cut.clip!.from, cut.clip!.till], [40, 43]);
  await editShot(f.db, f.id, (await getFilmPlan(f.db, f.id))!, f.ref, { device: "montage", montage: {} }, 9000);
  s = shotsNow(await f.now())[0];
  assert.deepEqual(s.montage!.cuts.map((c) => c.till), [undefined, 43]);
  /* Said to the encoder as how much to read, and the page's player holds on the same moment. */
  const box = src("container", "render.mjs"), page = src("src", "ui", "pages", "film-player.ts");
  assert.ok(box.includes('...stopAt(cut.clip),\n            "-i", at(cut.url),') && box.includes("stopAt(p)[1] ? Math.min"));
  assert.ok(page.includes("sh.clip.tillS - sh.clip.fromS - 0.05") && page.includes("Math.min(stop, Math.max(0, lt - starts[on]))"));
  assert.ok(box.includes('if (path === "/shots") return shotsIn(body.url, res);') && src("container", "Dockerfile").includes("COPY shots.mjs ."));
});

test("the page: every shot with its reason and its press, what is on the shot already, and what is happening while it isn't ready", async () => {
  const f = await film();
  const { id } = await askReel(f.db, "u1", f.id, f.item, 1000);
  const draw = async (extra: object = {}) => renderReel({ projectId: f.id, at: "s1:0", shotS: 5, shotName: "The plains", reel: (await filmReel(f.db, f.id, id))!, step: "copying the film in", used: new Set(), onShot: 0, now: 2000, ...extra });
  const waiting = await draw();
  assert.ok(waiting.includes("Copying the film in…") && waiting.includes(REEL_WAIT) && waiting.includes('id="reel-wait"'));
  await f.run(id, async () => said([shot({ to: 6.5, still: [0, 4] }), shot({ from: 7, to: 9, best: 7 }), shot({ from: 9, to: 9.9, best: 9 })]));
  const html = await draw({ used: new Set([6500]), onShot: 2 });
  assert.ok(!html.includes('id="reel-wait"'));
  assert.ok(html.includes("3 shots") && html.includes("6 seconds, sharp.") === false && html.includes("7 seconds, sharp. The camera holds and something moves."));
  assert.equal(html.split(`>${REEL_USE}</button>`).length - 1, 2);
  assert.equal(html.split(`>${REEL_USED}</div>`).length - 1, 1);
  assert.ok(html.includes("Shorter than your shot"));
  assert.ok(html.includes("Cut through them as a montage"));
  assert.ok(html.indexOf("Strong") < html.indexOf("<details") && html.includes("Long shot"));
  /* From the shot's page: the press on an item, and the way back to a film gone through. */
  const now = await f.now();
  const reels = await filmReels(f.db, f.id);
  const page = renderShot({ projectId: f.id, film: now.film, section: now.film.sections[0], i: 0, drawings: [], edited: true, oldTake: false, reels, archive: { q: "plow", list: [f.item] } });
  assert.match(page, new RegExp(`formaction="/p/${f.id}/film/reel"[^>]*>${ARCHIVE_FIND}</button>`));
  assert.ok(page.includes(`/p/${f.id}/film/reel?id=${id}&at=`) && page.includes("3 shots"));
  assert.equal(reelLinks(f.id, "s1:0", []), "");
});
