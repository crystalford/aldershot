/**
 * YOU, IN THE CORNER OF YOUR SCREEN (decision 273). In the person's terms: I
 * record my screen and myself at once; I'm in the corner of every shot of it,
 * at the moment I was filmed; a shot can be just me or just my screen; and I'm
 * one thing on Footage, not two.
 */
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { addFilmClip } from "../src/film-clips.ts";
import { cuesIn, lookSays } from "../src/film-cues.ts";
import { lookOf } from "../src/film-plan.ts";
import { playerShots } from "../src/film-player.ts";
import { filmRenderPlan } from "../src/film-render.ts";
import { createFilmFromScript, filmNow, getFilmPlan, setClipMe } from "../src/film-store.ts";
import { purge, restore, softDelete } from "../src/library-ops.ts";
import { followScreens, tieMe } from "../src/screen-me.ts";
import { listSources } from "../src/sources.ts";
import { fakeD1, fakeR2, realSchema } from "./helpers/fake-d1.ts";

const SCREEN = "01SCREEN", ME = "01BESIDE", URL_ = `https://aldershot.io/sources/${SCREEN}`, DAY = 86_400_000;
function world() {
  const raw = new DatabaseSync(":memory:");
  realSchema(raw);
  raw.exec("PRAGMA foreign_keys = OFF");
  const add = (id: string, kind: string, user = "u1", at = Date.now()) => raw.prepare("INSERT INTO sources (id, user_id, title, r2_key, origin, transcript_state, created_at, recorded, duration_s) VALUES (?, ?, ?, ?, 'upload', ?, ?, ?, 60)").run(id, user, id, `u/${user}/sources/${id}/original.webm`, kind === "beside" ? "unread" : "ready", at, kind);
  add(SCREEN, "screen"); add(ME, "beside");
  return { raw, add, db: fakeD1(raw) as unknown as D1Database, row: (id: string) => raw.prepare("SELECT * FROM sources WHERE id = ?").get(id) as Record<string, unknown> | undefined };
}
async function film(how = "", copied = true) {
  const w = world();
  await tieMe(w.db, "u1", SCREEN, ME, 250);
  if (copied) w.raw.prepare("UPDATE sources SET proxy_r2_key = 'me/edit.mp4' WHERE id = ?").run(ME);
  const id = await createFilmFromScript(w.db, "u1", { title: "How it works", script: `# One\n\nThis is where you type it in, and then you press the button.\n[clip: The form | ${URL_} | 0:12-0:18 | me | free${how}]` });
  const plan = (await getFilmPlan(w.db, id))!, now = () => filmNow(w.db, id, plan), n = await now(), ref = { section: n.film.sections[0].id, i: 0 }, look = n.finds.at(-1)?.look;
  w.raw.prepare("DELETE FROM film_clips").run();
  await addFilmClip(w.db, { projectId: id, ref, key: "screen.mp4", mime: "video/mp4", durMs: 60_000, from: { sourceId: SCREEN, startMs: 12_000, note: "" }, stock: { credit: "me", url: URL_, licence: "free", note: "" }, ...(look ? { look } : {}) });
  return { ...w, id, plan, ref, now, shot: async () => { const x = await now(); return playerShots(x.film, x, x.wide).filter((s) => s.section)[0]; } };
}

test("ACCEPTANCE: I'm in the corner, at the moment I was filmed, on the page and in the file", async () => {
  const f = await film(), s = await f.shot(), x = await f.now();
  /* I began a quarter of a second after the screen, so its twelfth second is my 11.75th. */
  assert.deepEqual(s.inset, { src: "/media/me/edit.mp4", durS: 60, layout: "corner", fromS: 11.75 });
  assert.match(JSON.stringify(filmRenderPlan(playerShots(x.film, x, x.wide), { total: x.film.totalS } as never)), /"inset":\{"key":"me\/edit\.mp4","layout":"corner","from":11\.75\}/);
});

test("a shot is just me, or just my screen, and back, pressed or typed", async () => {
  const f = await film();
  assert.ok(await setClipMe(f.db, f.id, f.plan, f.ref, "full"));
  assert.equal((await f.shot()).inset?.layout, "full");
  assert.equal(await setClipMe(f.db, f.id, f.plan, f.ref, "full"), false, "said already");
  await setClipMe(f.db, f.id, f.plan, f.ref, "off");
  assert.ok(!(await f.shot()).inset);
  await setClipMe(f.db, f.id, f.plan, f.ref, null);
  assert.equal((await f.shot()).inset?.layout, "corner");
  for (const [said, is] of [["just me", "full"], ["without me", "off"]] as const) {
    const c = cuesIn(`Here.\n[clip: The form | ${URL_} | 0:12-0:19 | me | free | ${said}]`);
    assert.deepEqual(c.problems, []);
    assert.ok(JSON.stringify(c.parts).includes(`"look":{"me":"${is}"}`), JSON.stringify(c.parts));
    assert.deepEqual(lookSays({ me: is }), [said]);
  }
  assert.equal((await (await film(" | just me")).shot()).inset?.layout, "full");
  assert.ok(!(await (await film(" | without me")).shot()).inset);
  assert.equal(lookOf({ me: "left" }), null);
});

test("nothing is put there that couldn't be right: no copy yet, a stopped picture, or one in part of the screen", async () => {
  assert.ok(!(await (await film("", false)).shot()).inset);
  for (const how of [" | freeze", " | slow 50%"]) assert.ok(!(await (await film(how)).shot()).inset, how);
});

test("only my own camera is tied, once, and to a screen; and a mad delay is held to ten seconds", async () => {
  const { db, add, row } = world();
  add("01THEIRS", "beside", "u2"); add("01CAMERA", "camera"); add("01SCREEN2", "screen");
  assert.equal(await tieMe(db, "u1", SCREEN, "01THEIRS", 0), false);
  assert.equal(await tieMe(db, "u1", SCREEN, "01CAMERA", 0), false);
  assert.equal(await tieMe(db, "u1", "01CAMERA", ME, 0), false);
  assert.ok(await tieMe(db, "u1", SCREEN, ME, 9e9));
  assert.equal(row(SCREEN)!.me_late, 10_000);
  assert.equal(await tieMe(db, "u1", "01SCREEN2", ME, 0), false, "it is another screen's");
  await tieMe(db, "u1", SCREEN, ME, NaN);
  assert.equal(row(SCREEN)!.me_late, 0);
});

test("I'm one thing on Footage, and go to the trash, come back and am deleted for good with my screen", async () => {
  const { db, row, raw } = world();
  await tieMe(db, "u1", SCREEN, ME, 0);
  assert.deepEqual((await listSources(db, "u1")).map((s) => s.id), [SCREEN]);
  await softDelete(db, "source", SCREEN, "u1");
  await listSources(db, "u1");
  assert.ok(row(ME)!.deleted_at);
  await restore(db, "source", SCREEN, "u1");
  await listSources(db, "u1");
  assert.equal(row(ME)!.deleted_at, null);
  await softDelete(db, "source", SCREEN, "u1");
  const R2 = fakeR2({ [`u/u1/sources/${SCREEN}/original.webm`]: 1000, [`u/u1/sources/${ME}/original.webm`]: 500 });
  raw.exec("PRAGMA foreign_keys = ON");
  const gone = await purge({ DB: db, MEDIA: R2 } as never, "source", SCREEN, "u1");
  assert.ok(gone.ok && gone.freedBytes === 1500, JSON.stringify(gone));
  assert.ok(!row(ME) && !row(SCREEN));
});

test("one whose screen never came goes after a day, and not before", async () => {
  const { db, raw, row } = world();
  await followScreens(db, "u1");
  assert.equal(row(ME)!.deleted_at, null);
  raw.prepare("UPDATE sources SET created_at = ? WHERE id = ?").run(Date.now() - 2 * DAY, ME);
  await followScreens(db, "u1");
  assert.ok(row(ME)!.deleted_at);
});
