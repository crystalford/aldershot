/**
 * THE HOME DOWNLOADER: a find becomes a clip, fetched by your own computer.
 *
 * In the person's terms: with the downloader on, every shot of a film that
 * has one of Scout's finds (or a link you pasted) and no footage goes on a
 * list. A program on your computer asks for the next one each minute, fetches
 * the stretch the shot needs, and sends it back in parts. The shot then plays
 * it, credited to its channel, from where the find's words begin. A fetch
 * that fails is tried three times and then says why, and can be asked for
 * again. Only the owner has any of it, and only the key reaches it.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { AGAIN_MS, AGENT_VERSION, agoWords, askLonger, attachFetched, awayOr, beginUpload, CLAIM_TIMEOUT_MIN, claimNext, dropFetcher, endedEarly, failFetch, fetchable, FETCHED_TERMS, fetchedSource, fetcherStatus, fetcherUser, finishUpload, jobForAgent, jobForShot, jobsForMissions, LEAD_S, LEAST_S, MAX_TRIES, mayFetch, missionSays, missionsWanted, MOST_S, newFetcherKey, ONLINE_MS, PART_BYTES, putPart, queueMissions, queueWanted, QUIET_MIN, retryMission, retryShot, shotSays, SPOKEN_S, stillThere, TAIL_S, type FetchJob, upcomingWait, wantedOf, wholeClipS, whyOf, windowOf, TOGETHER_MOST } from "../src/home-fetch.ts";
import { outsideFootage } from "../src/ui/pages/cut.ts";
import { askLook, claimLook } from "../src/home-look.ts";
import { BURST, noteAsked, PACES, paceSays, PAUSE_MS, QUIET_MS, restFromYouTube, resting, restOf, restSays, stepOf, paceNow } from "../src/home-pace.ts";
import { agentPs1, installLine, installPs1, siteOf, UNINSTALL_PS1 } from "../src/home-fetch-agent.ts";
import { addFilmClip, filmClips } from "../src/film-clips.ts";
import { createFilmFromScript, editShot, filmNow, getFilmPlan } from "../src/film-store.ts";
import { FETCHED_LABEL, shotsNow } from "../src/film-player.ts";
import { fetcherKeyPage, renderSettings } from "../src/ui/pages/settings.ts";
import { FETCH_AGAIN, renderShot } from "../src/ui/pages/film-shot.ts";
import type { Find } from "../src/film-crew.ts";
import { jobsForReads, queueRead, verifyReads } from "../src/home-fetch.ts";
import { verifyQuote } from "../src/scout-verify.ts";
import { READ_SAYS, readSays, renderBoard } from "../src/ui/pages/board.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

const src = (...p: string[]) => readFileSync(join(import.meta.dirname, "..", ...p), "utf8");
const fresh = () => {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  return { raw, db: fakeD1(raw) as unknown as D1Database };
};
const T0 = Date.UTC(2026, 11, 16, 10);

/** R2's multipart upload, as a Map of finished files and the parts each upload holds. */
function bucket() {
  const files = new Map<string, Uint8Array>();
  const ups = new Map<string, { key: string; parts: Map<number, Uint8Array> }>();
  let n = 0;
  const resume = (key: string, uploadId: string) => {
    const up = ups.get(uploadId);
    assert.ok(up && up.key === key, "an upload is resumed by its own key");
    return {
      async uploadPart(partNumber: number, body: ReadableStream | ArrayBuffer) {
        const bytes = body instanceof ArrayBuffer ? new Uint8Array(body) : new Uint8Array(await new Response(body).arrayBuffer());
        up!.parts.set(partNumber, bytes);
        return { partNumber, etag: `e${partNumber}-${bytes.length}` };
      },
      async complete(parts: Array<{ partNumber: number; etag: string }>) {
        const all = parts.map((p) => {
          const b = up!.parts.get(p.partNumber)!;
          assert.equal(p.etag, `e${p.partNumber}-${b.length}`);
          return b;
        });
        const out = new Uint8Array(all.reduce((t, b) => t + b.length, 0));
        let at = 0;
        for (const b of all) (out.set(b, at), (at += b.length));
        files.set(key, out);
        ups.delete(uploadId);
        return { size: out.length };
      },
    };
  };
  return {
    files,
    b: {
      async createMultipartUpload(key: string) {
        const uploadId = `up${++n}`;
        ups.set(uploadId, { key, parts: new Map() });
        return { uploadId, key };
      },
      resumeMultipartUpload: resume,
    } as unknown as R2Bucket,
  };
}

/** A film whose first two shots want something real, a link pasted on the first, as a person makes one. */
async function filmWithFind(db: D1Database) {
  const id = await createFilmFromScript(db, "u1", { title: "Liftoff", script: "The rocket left the pad that morning.\n\nIt came back the next week." });
  let plan = (await getFilmPlan(db, id))!;
  await editShot(db, id, plan, { section: plan.sections[0].id, i: 0 }, { kind: "wanted", what: "The rocket on the pad" }, T0);
  plan = (await getFilmPlan(db, id))!;
  return { id, plan, ref: { section: plan.sections[0].id, i: 0 } };
}
const find = (ref: { section: string; i: number }, over: Partial<Find> = {}): Find => ({ ref, ledgerId: "L1", at: T0 + 1, url: "https://www.youtube.com/watch?v=abc123def45", title: "Apollo 11 launch", channel: "NASA", quote: "liftoff", startS: 125.4, ...over });

// ── who has it, and the key ────────────────────────────────────────────

test("only the owner has it, and a key is shown once and kept as a hash: a new key turns the old one off, and turning it off stops what was waiting", async () => {
  assert.deepEqual([mayFetch({ is_owner: 1 }), mayFetch({ is_owner: 0 }), mayFetch({ is_owner: true }), mayFetch(null), mayFetch(undefined)], [true, false, true, false, false]);
  const { raw, db } = fresh();
  const key = await newFetcherKey(db, "u1", T0);
  assert.match(key, /^[a-f0-9]{48}$/);
  const row = raw.prepare("SELECT token_hash, tail FROM home_fetchers").get() as { token_hash: string; tail: string };
  assert.notEqual(row.token_hash, key, "the key isn't kept");
  assert.ok(!JSON.stringify(raw.prepare("SELECT * FROM home_fetchers").all()).includes(key.slice(0, 40)), "nor any long piece of it");
  assert.equal(row.tail, key.slice(-4));
  assert.equal(await fetcherUser(db, key), "u1");
  assert.equal(await fetcherUser(db, `Bearer ${key}`), "u1");
  for (const bad of ["", null, undefined, key.slice(1), key.toUpperCase(), `${key}0`, "Bearer ", "0".repeat(48)]) assert.equal(await fetcherUser(db, bad), null, String(bad));
  await claimNext(db, "u1", "1", T0);
  assert.equal((await fetcherStatus(db, "u1", T0)).seenAt, T0);
  const second = await newFetcherKey(db, "u1", T0 + 1);
  assert.deepEqual([(await fetcherStatus(db, "u1", T0 + 1)).seenAt, (await fetcherStatus(db, "u1", T0 + 1)).version], [null, null], "the old program's check-in doesn't count for the new key");
  assert.equal(await fetcherUser(db, key), null, "a new key turns the old one off");
  assert.equal(await fetcherUser(db, second), "u1");
  raw.prepare("INSERT INTO home_fetch_jobs (id, user_id, project_id, section, block, url, at_s, created_at) VALUES ('aaaaaaaaaaaaaaaa', 'u1', 'p', 's1', 0, 'https://x.example/v', 0, 1)").run();
  await dropFetcher(db, "u1");
  assert.equal(await fetcherUser(db, second), null);
  assert.deepEqual({ ...(raw.prepare("SELECT status, error FROM home_fetch_jobs").get() as object) }, { status: "failed", error: "The home downloader was removed" });
  assert.equal((await fetcherStatus(db, "u1", T0)).on, false);
});

// ── what goes on the list ──────────────────────────────────────────────

test("the stretch is a breath before the words to a few seconds past the shot, never shorter than fifteen seconds or longer than three minutes", () => {
  assert.deepEqual([LEAD_S, TAIL_S, LEAST_S, MOST_S], [3, 4, 15, 180]);
  assert.deepEqual(windowOf(125.44, 6), { from: 122.4, to: 137.4 }, "a short shot gets fifteen seconds");
  assert.deepEqual(windowOf(60, 20), { from: 57, to: 84 }, "three before, the shot, four after");
  assert.deepEqual(windowOf(1, 5), { from: 0, to: 15 }, "not before the start of the video");
  assert.deepEqual(windowOf(30, 900), { from: 27, to: 207 }, "never more than three minutes");
  assert.deepEqual(windowOf(Number.NaN, Number.NaN), { from: 0, to: 15 });
  assert.deepEqual(windowOf(-5, 10), { from: 0, to: 17 });
  /* Only an ordinary web page, on a named host. */
  for (const ok of ["https://www.youtube.com/watch?v=abc", "http://archive.org/details/x", "https://www.twitch.tv/videos/1"]) assert.equal(fetchable(ok), true, ok);
  for (const bad of ["file:///etc/passwd", "ftp://x.example/a", "https://user:pw@x.example/", "https://localhost/a", "https://10.0.0.1/a", "javascript:alert(1)", "not a url", `https://x.example/${"a".repeat(700)}`]) assert.equal(fetchable(bad), false, bad);
});

test("every shot that wants something real and has a find but no footage goes on the list once, with whose and what it is", async () => {
  const { raw, db } = fresh();
  const { id, plan, ref } = await filmWithFind(db);
  const now = await filmNow(db, id, plan);
  const dur = now.film.sections[0].blocks[0].dur;
  const f = find(ref);
  /* A shot of the person, a drawn shot, a shot with footage, a link found gone, and an address that isn't a page are none of them asked for. */
  const second = { section: ref.section, i: 1 };
  assert.equal(now.film.sections[0].blocks[1].picture.kind, "sketch");
  assert.deepEqual(wantedOf(now.film, [find(second)], now.clips), [], "a drawn shot isn't");
  assert.deepEqual(wantedOf(now.film, [find(ref, { url: "file:///x" })], now.clips), []);
  assert.deepEqual(wantedOf(now.film, [find(ref, { check: { state: "gone", where: "YouTube", title: null, who: null, lengthS: null, atS: null, inside: null, licence: null, says: "" } })], now.clips), []);
  /* The newest find on a shot is the one it shows. */
  const older = find(ref, { url: "https://www.youtube.com/watch?v=older000000", at: T0 });
  const w = wantedOf(now.film, [f, older], now.clips);
  assert.deepEqual(wantedOf(now.film, [older, f], now.clips).map((x) => x.find.url), [f.url], "whichever order they come in");
  assert.deepEqual(w.map((x) => [x.ref, x.find.url, x.shotS]), [[ref, f.url, dur]]);
  assert.equal(await queueWanted(db, "u1", id, w, T0), 1);
  assert.equal(await queueWanted(db, "u1", id, w, T0 + 5), 0, "asked for once");
  const job = raw.prepare("SELECT * FROM home_fetch_jobs").get() as unknown as FetchJob;
  const win = windowOf(125.4, dur);
  assert.deepEqual([job.user_id, job.project_id, job.section, job.block, job.url, job.from_s, job.to_s, job.at_s, job.channel, job.title, job.status, job.tries], ["u1", id, ref.section, 0, f.url, win.from, win.to, 125.4, "NASA", "Apollo 11 launch", "queued", 0]);
  assert.match(job.id, /^[a-f0-9]{16}$/);
  /* A pasted link that was checked is credited by what checking it found. */
  const pasted = find(ref, { url: "https://vimeo.com/1", channel: null, title: null, yours: true, check: { state: "there", where: "Vimeo", title: "The pad at dawn", who: "Somebody", lengthS: 300, atS: 10, inside: true, licence: null, says: "" } });
  await queueWanted(db, "u1", id, wantedOf(now.film, [pasted], now.clips), T0);
  assert.deepEqual({ ...(raw.prepare("SELECT channel, title FROM home_fetch_jobs WHERE url = 'https://vimeo.com/1'").get() as object) }, { channel: "Somebody", title: "The pad at dawn" });
  /* A shot of the person isn't, whatever is on it. */
  const plan2 = (await getFilmPlan(db, id))!;
  await editShot(db, id, plan2, ref, { kind: "you", what: "Me at the desk" }, T0 + 2);
  const you = await filmNow(db, id, (await getFilmPlan(db, id))!);
  assert.equal(you.film.sections[0].blocks[0].picture.kind, "you");
  assert.deepEqual(wantedOf(you.film, [find(ref, { at: T0 + 3 })], you.clips), []);
  await editShot(db, id, (await getFilmPlan(db, id))!, ref, { kind: "wanted", what: "The rocket on the pad" }, T0 + 4);
  /* A shot that has footage is not asked for. */
  await addFilmClip(db, { projectId: id, ref, key: "u/u1/k.mp4", mime: "video/mp4", durMs: 9000 }, T0 + 10);
  const after = await filmNow(db, id, plan);
  assert.deepEqual(wantedOf(after.film, [f], after.clips), []);
});

// ── the program's side ─────────────────────────────────────────────────

test("the program is handed the oldest job that is due, once, and only its own person's; a claim left too long goes back as a failed try", async () => {
  const { raw, db } = fresh();
  const ins = raw.prepare("INSERT INTO home_fetch_jobs (id, user_id, project_id, section, block, url, from_s, to_s, at_s, status, created_at, not_before) VALUES (?, ?, 'p', 's1', ?, 'https://x.example/v', 1, 16, 4, 'queued', ?, ?)");
  ins.run("aaaaaaaaaaaaaaa1", "u1", 0, 3, null);
  ins.run("aaaaaaaaaaaaaaa2", "u1", 1, 1, T0 + 60_000);
  ins.run("aaaaaaaaaaaaaaa3", "u2", 2, 0, null);
  await newFetcherKey(db, "u1", T0);
  const first = await claimNext(db, "u1", "1", T0);
  assert.equal(first!.id, "aaaaaaaaaaaaaaa1", "the one not waiting for later, and not another person's");
  assert.deepEqual(jobForAgent(first!), { id: "aaaaaaaaaaaaaaa1", url: "https://x.example/v", from: 1, to: 16 }, "nothing else of the person's leaves");
  assert.equal(await claimNext(db, "u1", "1", T0), null, "not handed out twice, and the other isn't due");
  /* Two computers asking at the same moment: both read the same job as waiting, and only one gets it. */
  raw.prepare("INSERT INTO home_fetch_jobs (id, user_id, project_id, section, block, url, at_s, status, created_at) VALUES ('aaaaaaaaaaaaaaa4', 'u9', 'p', 's1', 9, 'https://x.example/v', 0, 'queued', 0)").run();
  const racing = new Proxy(db, {
    get(t, k) {
      if (k !== "prepare") return Reflect.get(t, k);
      return (sql: string) => {
        const st = t.prepare(sql);
        if (!/^SELECT \* FROM home_fetch_jobs WHERE user_id = \? AND status = 'queued'/.test(sql)) return st;
        return new Proxy(st, { get: (s2, k2) => (k2 === "bind" ? (...a: unknown[]) => { const b = s2.bind(...a); return { ...b, first: async () => { const row = await b.first(); raw.prepare("UPDATE home_fetch_jobs SET status = 'claimed' WHERE id = 'aaaaaaaaaaaaaaa4'").run(); return row; } }; } : Reflect.get(s2, k2)) });
      };
    },
  }) as D1Database;
  assert.equal(await claimNext(racing, "u9", "1", T0), null, "the other computer had it first");
  assert.deepEqual({ ...(raw.prepare("SELECT seen_at, version FROM home_fetchers").get() as object) }, { seen_at: T0, version: "1" });
  assert.equal((await claimNext(db, "u1", "1", T0 + 60_000))!.id, "aaaaaaaaaaaaaaa2", "due now");
  /* Left claimed past the timeout: back on the list with a try counted, and after the last try, given up. */
  const late = T0 + 60_000 + CLAIM_TIMEOUT_MIN * 60_000 + 1;
  /* Both claims are stale by now: both go back with a try counted, and the older of the two is handed out. */
  assert.equal((await claimNext(db, "u1", "1", late))!.id, "aaaaaaaaaaaaaaa2");
  assert.deepEqual({ ...(raw.prepare("SELECT status, tries, error FROM home_fetch_jobs WHERE id = 'aaaaaaaaaaaaaaa1'").get() as object) }, { status: "queued", tries: 1, error: "The download stopped partway" });
  /* On its last try, a claim left too long is given up. */
  raw.prepare("UPDATE home_fetch_jobs SET status = 'done' WHERE id = 'aaaaaaaaaaaaaaa2'").run();
  raw.prepare("UPDATE home_fetch_jobs SET tries = ? WHERE id = 'aaaaaaaaaaaaaaa1'").run(MAX_TRIES - 1);
  assert.equal((await claimNext(db, "u1", "1", late))!.id, "aaaaaaaaaaaaaaa1");
  assert.equal(await claimNext(db, "u1", "1", late + CLAIM_TIMEOUT_MIN * 60_000 + 1), null);
  assert.equal((raw.prepare("SELECT status FROM home_fetch_jobs WHERE id = 'aaaaaaaaaaaaaaa1'").get() as { status: string }).status, "failed");
});

test("a fetch that fails is tried again, three times in all, then given up with its reason; a premiere waits until it's out; and a shot can ask again", async () => {
  const { raw, db } = fresh();
  raw.prepare("INSERT INTO home_fetch_jobs (id, user_id, project_id, section, block, url, at_s, status, created_at) VALUES ('bbbbbbbbbbbbbbbb', 'u1', 'p', 's1', 0, 'https://x.example/v', 0, 'queued', 0)").run();
  const why = "ERROR: [youtube] abc: Video unavailable";
  for (let t = 1; t <= MAX_TRIES; t++) {
    const at = T0 + t * 3_600_000;
    assert.ok(await claimNext(db, "u1", "1", at), `try ${t}`);
    assert.equal(await failFetch(db, "u1", "bbbbbbbbbbbbbbbb", `  ${why}\n`, at), true);
    if (t < MAX_TRIES) assert.equal(await claimNext(db, "u1", "1", at + AGAIN_MS[t - 1] - 1), null, "and not straight after: whatever was wrong is given time");
  }
  assert.deepEqual({ ...(raw.prepare("SELECT status, tries, error FROM home_fetch_jobs").get() as object) }, { status: "failed", tries: 3, error: why });
  assert.equal(await claimNext(db, "u1", "1", T0), null);
  assert.equal(await failFetch(db, "u1", "bbbbbbbbbbbbbbbb", "again", T0), false, "a job not claimed can't fail");
  assert.equal(await failFetch(db, "u2", "bbbbbbbbbbbbbbbb", "x", T0), false, "nor another person's");
  /* Asked again from the shot. */
  assert.equal(await retryShot(db, "u2", "p", { section: "s1", i: 0 }), false, "not by another person");
  assert.equal(await retryShot(db, "u1", "p", { section: "s1", i: 0 }), true);
  assert.deepEqual({ ...(raw.prepare("SELECT status, tries, error FROM home_fetch_jobs").get() as object) }, { status: "queued", tries: 0, error: null });
  /* A premiere isn't a failure: it waits until it's out and an hour and a half more. */
  assert.ok(await claimNext(db, "u1", "1", T0));
  await failFetch(db, "u1", "bbbbbbbbbbbbbbbb", "ERROR: [youtube] abc: Premieres in 2 hours", T0);
  const r = raw.prepare("SELECT status, tries, not_before, error FROM home_fetch_jobs").get() as { status: string; tries: number; not_before: number; error: string };
  assert.deepEqual([r.status, r.tries, r.not_before, r.error], ["queued", 0, T0 + (2 * 3600 + 5400) * 1000, "Waiting: ERROR: [youtube] abc: Premieres in 2 hours"]);
  assert.deepEqual([upcomingWait("This live event will begin in 3 days"), upcomingWait("Premieres in 27 minutes"), upcomingWait("premiere will begin shortly"), upcomingWait("Video unavailable")], [3 * 86400 + 5400, 27 * 60 + 5400, 3600 + 5400, null]);
  assert.equal(await failFetch(db, "u1", "bbbbbbbbbbbbbbbb", "", T0 + 1), false, "it isn't claimed while it waits");
  assert.ok(await claimNext(db, "u1", "1", r.not_before));
  assert.equal(await failFetch(db, "u1", "bbbbbbbbbbbbbbbb", "", r.not_before), true);
  assert.equal((raw.prepare("SELECT error FROM home_fetch_jobs").get() as { error: string }).error, "The download failed and said nothing");
});

test("the upload goes in numbered parts and is finished only when every part it says it sent is there; then the file plays on its shot from where the words begin, credited to its channel", async () => {
  const { raw, db } = fresh();
  const { id, plan, ref } = await filmWithFind(db);
  const f = find(ref);
  await queueWanted(db, "u1", id, wantedOf((await filmNow(db, id, plan)).film, [f], []), T0);
  const { b, files } = bucket();
  const job = (await claimNext(db, "u1", "1", T0))!;
  assert.deepEqual(await putPart(db, b, "u1", job.id, 1, new ArrayBuffer(3)), { ok: false, line: "Begin the upload first." });
  assert.deepEqual(await beginUpload(db, b, "u2", job.id), { ok: false, line: "No such job waiting." }, "another person's key reaches nothing");
  assert.equal((await beginUpload(db, b, "u1", job.id)).ok, true);
  const key = `u/u1/films/${id}/clips/${ref.section}-0-home-${job.id}-${Math.round(job.to_s!)}.mp4`;
  assert.equal((raw.prepare("SELECT r2_key FROM home_fetch_jobs").get() as { r2_key: string }).r2_key, key, "kept where the person's own clips are");
  for (const n of [0, -1, 1.5, 10_001]) assert.deepEqual(await putPart(db, b, "u1", job.id, n, new ArrayBuffer(1)), { ok: false, line: "Bad part number." }, String(n));
  await putPart(db, b, "u1", job.id, 1, new Uint8Array([1, 2, 3]).buffer as ArrayBuffer);
  await putPart(db, b, "u1", job.id, 2, new Uint8Array([9, 9]).buffer as ArrayBuffer);
  assert.deepEqual(await finishUpload(db, b, "u1", job.id, { parts: 3, seconds: 15 }), { ok: false, line: "Only 2 of 3 parts arrived." }, "the last part hasn't come");
  raw.prepare("UPDATE home_fetch_jobs SET parts = ? WHERE id = ?").run(JSON.stringify([{ partNumber: 1, etag: "e1-3" }]), job.id);
  await putPart(db, b, "u1", job.id, 3, new Blob([new Uint8Array([7])]).stream());
  assert.deepEqual(await finishUpload(db, b, "u1", job.id, { parts: 3, seconds: 15 }), { ok: false, line: "Only 2 of 3 parts arrived." }, "part 2 is missing");
  assert.deepEqual(await finishUpload(db, b, "u1", job.id, { parts: 2, seconds: 15 }), { ok: false, line: "Only 2 of 2 parts arrived." }, "two parts, but not one and two");
  await putPart(db, b, "u1", job.id, 2, new Uint8Array([9, 9]).buffer as ArrayBuffer);
  await putPart(db, b, "u1", job.id, 2, new Uint8Array([4, 5]).buffer as ArrayBuffer);
  assert.deepEqual(await finishUpload(db, b, "u1", job.id, { seconds: 15 }), { ok: false, line: "Only 3 of ? parts arrived." }, "it has to say how many it sent");
  const done = await finishUpload(db, b, "u1", job.id, { parts: 3, seconds: 15.2 }, T0 + 9);
  assert.ok(done.ok);
  assert.deepEqual([...files.get(key)!], [1, 2, 3, 4, 5, 7], "in order, a part sent twice replaced");
  assert.deepEqual({ ...(raw.prepare("SELECT status, bytes, seconds, done_at FROM home_fetch_jobs").get() as object) }, { status: "done", bytes: 6, seconds: 15.2, done_at: T0 + 9 });
  assert.equal((await finishUpload(db, b, "u1", job.id, { parts: 3 })).ok, false, "finished once");
  /* On the shot. */
  const now = await filmNow(db, id, plan);
  const put = await attachFetched(db, done.ok ? done.job : (null as never), { find: f, kind: "wanted", hasClip: false, sync: true }, T0 + 10);
  assert.deepEqual(put, { onShot: true, why: "On the shot." });
  const clip = (await filmClips(db, id)).at(-1)!;
  assert.deepEqual([clip.key, clip.mime, clip.durMs, clip.fromMs, clip.ownSound, clip.note, clip.stock], [key, "video/mp4", 15200, Math.round((125.4 - windowOf(125.4, now.film.sections[0].blocks[0].dur).from) * 1000), true, "NASA · Apollo 11 launch", { credit: "NASA", url: f.url, licence: FETCHED_TERMS }]);
  assert.equal(clip.fromMs, 3000, "it starts where the words do");
  const shot = shotsNow({ ...(await filmNow(db, id, plan)), finds: [f] })[0];
  assert.deepEqual([shot.look, shot.label, shot.by], ["clip", FETCHED_LABEL, "Credit: NASA"]);
  assert.ok(FETCHED_TERMS.includes("for your own use") && FETCHED_TERMS.includes("Not cleared for publishing"));
});

test("somebody speaking is fetched for the whole thought, not the shot's planned length; one cut off is asked for once more, and the shot can take the clip's length", async () => {
  assert.equal(SPOKEN_S, 60);
  assert.deepEqual([windowOf(0, 14, true), windowOf(125.4, 14, true)], [{ from: 0, to: 63 }, { from: 122.4, to: 185.4 }], "a minute past where the words start, whatever the shot was planned at");
  const { raw, db } = fresh();
  const { id, ref } = await filmWithFind(db);
  const f = find(ref, { startS: 0 }), key = "u/u1/films/x/clips/short.mp4";
  let now = await filmNow(db, id, (await getFilmPlan(db, id))!);
  assert.equal(wantedOf(now.film, [f], now.clips)[0].spoken, false, "a voice over it isn't somebody speaking in it");
  now.film.sections[0].blocks[0].sound.mode = "sync";
  const w = wantedOf(now.film, [f], now.clips);
  assert.equal(w[0].spoken, true);
  await queueWanted(db, "u1", id, w, T0);
  const row = () => ({ ...(raw.prepare("SELECT status, from_s, to_s FROM home_fetch_jobs").get() as object) });
  assert.deepEqual(row(), { status: "queued", from_s: 0, to_s: 63 });
  /* One fetched before this, at the shot's own length: 21 of 28 seconds. */
  const was = (over: string) => raw.prepare(`UPDATE home_fetch_jobs SET status = 'done', to_s = 21, seconds = 21.02, r2_key = '${key}' ${over}`).run();
  was("");
  await addFilmClip(db, { projectId: id, ref, key, mime: "video/mp4", durMs: 21020, stock: { credit: "x", url: f.url, licence: FETCHED_TERMS, note: "x" } }, T0 + 1);
  const ask = async (user = "u1") => askLonger(db, user, id, now.film, await filmClips(db, id));
  assert.equal(await ask(), 0, "not heard, so nobody is cut off");
  raw.prepare("UPDATE film_clips SET own_sound = 1").run();
  assert.equal(await ask("u2"), 0, "nobody else's");
  was(", seconds = 15");
  assert.equal(await ask(), 0, "the video was over by then: that is all of it");
  was(", r2_key = 'another.mp4'");
  assert.equal(await ask(), 0, "the clip on the shot isn't the one this fetched");
  was("");
  assert.equal(await ask(), 1);
  assert.deepEqual(row(), { status: "queued", from_s: 0, to_s: 63 });
  assert.equal(await ask(), 0, "already asked for");
  raw.prepare("UPDATE home_fetch_jobs SET status = 'done', seconds = 63").run();
  assert.equal(await ask(), 0, "once: a minute is all that is asked for");
  /* The length it gives the shot. */
  const j = (o: Partial<FetchJob>) => ({ from_s: 0, to_s: 63, at_s: 0, seconds: 28.1, ...o }) as FetchJob;
  assert.equal(wholeClipS(j({})), 28);
  assert.equal(wholeClipS(j({ seconds: 28.4 })), 29, "a word at the end isn't lost to the rounding");
  assert.equal(wholeClipS(j({ from_s: 7, to_s: 70, at_s: 10, seconds: 23 })), 20, "counted from where the words start");
  assert.equal(wholeClipS(j({ seconds: 63 })), null, "there is more of the video than was fetched");
  assert.equal(wholeClipS(j({ to_s: 21, seconds: 21.02 })), null, "nor when only the shot's own stretch was");
  assert.equal(wholeClipS(j({ seconds: null })), null);
  assert.equal(wholeClipS(j({ seconds: 0.4 })), null);
  assert.equal(endedEarly({ from_s: 0, to_s: 21, seconds: 20.98 }), false, "a file a frame short isn't a video that ended");
});

test("a fetched file goes on its shot only if the shot is still waiting for that find", async () => {
  const { db } = fresh();
  const { id, ref } = await filmWithFind(db);
  const job = { id: "cccccccccccccccc", user_id: "u1", project_id: id, section: ref.section, block: 0, url: "https://www.youtube.com/watch?v=abc123def45", from_s: 122.4, to_s: 137.4, at_s: 125.4, channel: null, title: null, r2_key: "u/u1/x.mp4", seconds: null } as FetchJob;
  const f = find(ref);
  assert.equal((await attachFetched(db, job, { find: f, kind: "wanted", hasClip: true, sync: false })).why, "The shot has footage of its own now.");
  assert.equal((await attachFetched(db, job, { find: f, kind: "sketch", hasClip: false, sync: false })).why, "The shot isn't one that plays found footage now.");
  assert.equal((await attachFetched(db, job, { find: f, kind: "you", hasClip: false, sync: false })).why, "The shot isn't one that plays found footage now.");
  assert.equal((await attachFetched(db, job, { find: find(ref, { startS: 30 }), kind: "wanted", hasClip: false, sync: false })).why, "The shot has another find now.");
  assert.equal((await attachFetched(db, job, { find: find(ref, { url: "https://www.youtube.com/watch?v=other000000" }), kind: "wanted", hasClip: false, sync: false })).why, "The shot has another find now.");
  assert.equal((await attachFetched(db, job, { find: null, kind: "wanted", hasClip: false, sync: false })).why, "The shot has another find now.");
  assert.equal((await attachFetched(db, { ...job, r2_key: null }, { find: f, kind: "wanted", hasClip: false, sync: false })).why, "There is no file.");
  assert.equal((await filmClips(db, id)).length, 0);
  /* With no channel or title, it is credited to the site, its own sound off for a shot that isn't someone speaking, and a length it wasn't told is left unknown. */
  assert.equal((await attachFetched(db, job, { find: find(ref, { channel: null }), kind: "found", hasClip: false, sync: false })).onShot, true);
  const c = (await filmClips(db, id)).at(-1)!;
  assert.deepEqual([c.stock?.credit, c.note, c.ownSound, c.durMs], ["youtube.com", "youtube.com", false, null]);
});

// ── what the pages say ─────────────────────────────────────────────────

test("a shot's page says where its fetch is, and offers to try again only when it failed; Settings says whether the computer is asking and what it did", async () => {
  const j = (o: Partial<FetchJob>) => ({ status: "queued", tries: 0, error: null, not_before: null, ...o }) as FetchJob;
  const seen = T0 - 60_000;
  assert.equal(shotSays(null, seen, T0), null);
  assert.equal(shotSays(j({ status: "done" }), seen, T0), null, "once it's on the shot, the clip says it");
  assert.deepEqual(shotSays(j({}), seen, T0), { line: "Your computer will get this in the next minute.", failed: false });
  assert.deepEqual(shotSays(j({}), null, T0), { line: "Waiting for your computer, which hasn’t checked in yet.", failed: false });
  assert.deepEqual(shotSays(j({}), T0 - 3 * 3600_000, T0), { line: "Waiting for your computer, which last checked in 3 hours ago. If it’s on, the downloader on it has stopped: sign out of Windows and back in to start it.", failed: false });
  assert.deepEqual(shotSays(j({ status: "claimed" }), seen, T0), { line: "Your computer is getting this now.", failed: false });
  assert.deepEqual(shotSays(j({ tries: 1, error: "HTTP Error 403" }), seen, T0), { line: "Your computer will try again (1 of 3 tries so far): HTTP Error 403", failed: false });
  assert.deepEqual(shotSays(j({ not_before: T0 + 1, error: "Waiting: Premieres in 2 hours" }), seen, T0), { line: "Waiting until it's out: Premieres in 2 hours", failed: false });
  assert.deepEqual(shotSays(j({ status: "failed", error: "ERROR: Video unavailable" }), seen, T0), { line: "Your computer couldn't get this: The video isn’t there any more", failed: true });
  assert.equal(ONLINE_MS, 5 * 60_000);
  assert.deepEqual([agoWords(null, T0), agoWords(T0 - 10_000, T0), agoWords(T0 - 60_000, T0), agoWords(T0 - 90 * 60_000, T0), agoWords(T0 - 72 * 3600_000, T0)], ["never", "just now", "1 minute ago", "2 hours ago", "3 days ago"]);

  /* The shot's page. */
  const { db } = fresh();
  const { id, ref } = await filmWithFind(db);
  const now = await filmNow(db, id, (await getFilmPlan(db, id))!);
  const page = (fetching: { line: string; failed: boolean } | null) => renderShot({ projectId: id, film: now.film, section: now.film.sections[0], i: 0, drawings: [], edited: false, oldTake: false, fetching });
  assert.ok(!page(null).includes('id="fetch"'));
  let html = page({ line: "Your computer couldn't get this: <b>", failed: true });
  assert.match(html, new RegExp(`id="fetch"[\\s\\S]*Your computer couldn't get this: &lt;b&gt;[\\s\\S]*<form method="post" action="/p/${id}/film/shot/fetch"[^>]*><input type="hidden" name="at" value="${ref.section}:0"><button type="submit"[^>]*>${FETCH_AGAIN}</button>`));
  html = page({ line: "Your computer is getting this now.", failed: false });
  assert.ok(html.includes("Your computer is getting this now.") && !html.includes(FETCH_AGAIN));
  assert.equal(await jobForShot(db, id, ref), null);

  /* Settings: off, then on and asking. */
  const base = { name: null, email: "a@b.c", plan: "studio", isOwner: true, meters: [], billingReady: false, trash: [], limit: { usd: 50, chargedUsd: 0 }, cost: null } as never;
  const st = (o: object) => ({ on: true, tail: "9f3a", seenAt: T0 - 60_000, version: AGENT_VERSION, waiting: 2, done: 5, failed: 1, recent: [], ...o });
  assert.ok(!renderSettings(base).includes('id="computer"'), "no block for anyone it isn't given to");
  html = renderSettings({ ...(base as object), fetcher: { status: st({ on: false, tail: null, seenAt: null }), site: "https://a.example" } } as never);
  assert.ok(html.includes('id="computer"') && html.includes("Make a key and the line to install it") && !html.includes("Turn it off"));
  html = renderSettings({ ...(base as object), fetcher: { status: st({ seenAt: Date.now() - 60_000, recent: [{ project_id: "p1", section: "s1", block: 2, url: "https://x.example", status: "failed", error: "Video <gone>", created_at: Date.now(), title: "Launch", channel: "NASA" }] }), site: "https://a.example" } } as never);
  assert.ok(html.includes("Your computer is on and asking for work.") && html.includes("Key ending 9f3a") && html.includes("This week: 5 fetched, 2 waiting, 1 couldn't be fetched"));
  assert.ok(html.includes('href="/p/p1/film/shot?at=s1%3A2#fetch"') && html.includes("NASA · Launch") && html.includes("Video &lt;gone&gt;") && html.includes("Couldn't get it"));
  assert.ok(html.includes("Make a new key") && html.includes("Turn it off"));
  const there = [...html.matchAll(/<nav class="set-rail" aria-label="Settings"[\s\S]*?<\/nav>/g)][0][0].match(/href="#[^"]+"/g)!;
  assert.ok(there.length >= 5 && there.every((h) => html.includes(`id="${h.slice(7, -1)}"`)), "Settings says what is on it, and every one is there");
  assert.equal((html.match(/class="set-part"/g) ?? []).length, there.length);
  html = renderSettings({ ...(base as object), fetcher: { status: st({ seenAt: 1, recent: [{ project_id: "p1", section: "s1", block: 2, url: "https://x.example", status: "done", error: null, created_at: 1, title: "Launch", channel: "NASA" }] }), site: "https://a.example" } } as never);
  assert.ok(html.includes('href="/p/p1/film/shot?at=s1%3A2"'), "once it is fetched there is no note on the shot to go to");
  html = renderSettings({ ...(base as object), fetcher: { status: st({ seenAt: Date.now() - 3 * 3600_000 }), site: "https://a.example", removed: true } } as never);
  const mid = (o: object) => renderSettings({ ...(base as object), fetcher: { status: st({ recent: [{ project_id: "p1", section: "s1", block: 2, url: "https://x.example", status: "claimed", error: null, created_at: 1, title: "Launch", channel: "NASA" }], ...o }), site: "https://a.example" } } as never);
  assert.ok(mid({ seenAt: Date.now() }).includes("Getting it now"));
  assert.ok(mid({ seenAt: Date.now(), pace: { told: JSON.stringify([{ at: Date.now() - 60_000, hour: 22 }]) } }).includes(`up to ${PACES[1]} videos an hour. YouTube asked it to slow down once this week, last 1 minute ago, after 22 videos in an hour.`), "how fast it goes, and why");
  const gone = mid({ seenAt: Date.now() - 21 * 60_000, partway: true });
  assert.ok(gone.includes("The downloader stopped partway through a clip") && gone.includes("Stopped partway") && !gone.includes("Getting it now"));
  assert.ok(mid({ seenAt: Date.now(), rest: { until: Date.now() + 600_000, why: "asked", most: 20 } }).includes("YouTube asked your computer to slow down"));
  assert.ok(html.includes("Your computer last asked for work 3 hours ago.") && html.includes("irm 'https://a.example/fetcher/uninstall.ps1' | iex"));
  /* The key page: the line, and every step. */
  const kp = fetcherKeyPage(installLine("https://a.example", "ab".repeat(24)));
  assert.ok(kp.includes(`irm 'https://a.example/fetcher/install.ps1?t=${"ab".repeat(24)}' | iex`) && kp.includes("Windows PowerShell") && kp.includes("shown once") && kp.includes("about 200 MB"));
});

/** One clip on the list, and what its row says now. */
function listed(raw: DatabaseSync, ids: string[], url = "https://www.youtube.com/watch?v=aaaaaaaaaaa") {
  ids.forEach((id, k) => raw.prepare("INSERT INTO home_fetch_jobs (id, user_id, project_id, section, block, url, at_s, status, created_at) VALUES (?, 'u1', 'p', 's1', ?, ?, 0, 'queued', ?)").run(id, k, url, k));
  return (id: string) => raw.prepare("SELECT status, tries, error, again_at FROM home_fetch_jobs WHERE id = ?").get(id) as { status: string; tries: number; error: string | null; again_at: number | null };
}
const ONE = "c000000000000001", TWO = "c000000000000002", BOT = "ERROR: [youtube] fP5zKa5kW10: Sign in to confirm you’re not a bot. This helps protect our community. Use --cookies-from-browser";

test("ACCEPTANCE: a clip that failed goes behind the others, so one bad video never holds up the rest", async () => {
  const { raw, db } = fresh(), row = listed(raw, [ONE, TWO]);
  assert.equal((await claimNext(db, "u1", "4", T0))!.id, ONE);
  await failFetch(db, "u1", ONE, "The download got stuck and was stopped", T0);
  assert.deepEqual([row(ONE).status, row(ONE).tries, row(ONE).again_at], ["queued", 1, T0 + AGAIN_MS[0]]);
  assert.equal((await claimNext(db, "u1", "4", T0 + 3_600_000))!.id, TWO, "even once it may be tried again");
  assert.equal((await claimNext(db, "u1", "4", T0 + 3_600_000))!.id, ONE);
});

test("ACCEPTANCE: YouTube asking for a rest costs no clip a try; YouTube is left alone, longer each time in a row, everything else goes on, and it is said", async () => {
  const { raw, db } = fresh(), row = listed(raw, [ONE, TWO]);
  await newFetcherKey(db, "u1", T0);
  raw.prepare("INSERT INTO home_fetch_jobs (id, user_id, project_id, section, block, url, at_s, status, created_at) VALUES ('d000000000000001', 'u1', 'p', 's2', 0, 'https://archive.org/details/x', 0, 'queued', 99)").run();
  let at = T0;
  for (let k = 0; k < PAUSE_MS.length + 1; k++) {
    const got = (await claimNext(db, "u1", "4", at))!;
    assert.ok([ONE, TWO].includes(got.id), `asked again once it is up, ${k}`);
    assert.equal(await failFetch(db, "u1", got.id, BOT, at), true);
    assert.deepEqual([row(got.id).status, row(got.id).tries], ["queued", 0], "never given up for it");
    const until = (await resting(db, "u1", at))!.until;
    assert.equal(until - at, PAUSE_MS[Math.min(k, PAUSE_MS.length - 1)]);
    if (k === 0) assert.equal((await claimNext(db, "u1", "4", at + 1))!.id, "d000000000000001", "what isn't on YouTube goes on"), raw.prepare("UPDATE home_fetch_jobs SET status = 'done' WHERE id = 'd000000000000001'").run();
    assert.equal(await claimNext(db, "u1", "4", until - 1), null);
    at = until;
  }
  /* A day without being asked: the next time is the first again. */
  at += 86_400_000;
  assert.ok(await claimNext(db, "u1", "4", at));
  await failFetch(db, "u1", raw.prepare("SELECT id FROM home_fetch_jobs WHERE status = 'claimed'").get()!.id as string, "HTTP Error 429: Too Many Requests", at);
  assert.equal((await resting(db, "u1", at))!.until - at, PAUSE_MS[0]);
  const st = await fetcherStatus(db, "u1", at);
  /* Four in a row and one a day on, and all of it is two steps: refused on the first one after a rest says the rest was short, not that the pace was fast. */
  assert.match(awayOr(st, at), /^YouTube asked their computer to slow down, so it’s waiting\. It carries on by itself in about 60 minutes, at up to 12 videos an hour\. Tell the person/);
});

test("ACCEPTANCE: YouTube is asked for the first few at once, the rest spread over the hour, and so many in one and no more, look-ups counted; what isn't on YouTube goes on", async () => {
  const { raw, db } = fresh();
  listed(raw, Array.from({ length: 80 }, (_, k) => `e${String(k).padStart(15, "0")}`));
  await newFetcherKey(db, "u1", T0);
  await askLook(db, "u1", "h1", "search", "a b", T0);
  assert.ok(await claimLook(db, "u1", T0));
  for (let k = 1; k < BURST; k++) assert.ok(await claimNext(db, "u1", "5", T0 + k * 1000), `${k} straight after`);
  const last = T0 + (BURST - 1) * 1000, gap = (3600 / PACES[0]) * 1000;
  assert.equal(await claimNext(db, "u1", "5", last + gap - 1), null, "and then one at a time");
  assert.deepEqual([(await resting(db, "u1", last + 1))!.why, (await fetcherStatus(db, "u1", last + 1)).rest], ["pace", null], "which is its pace, and isn't said to be a wait");
  await askLook(db, "u1", "h2", "search", "c d", last);
  assert.equal(await claimLook(db, "u1", last + gap - 1), null, "looking things up too");
  raw.prepare("INSERT INTO home_fetch_jobs (id, user_id, project_id, section, block, url, at_s, status, created_at) VALUES ('d000000000000002', 'u1', 'p', 's2', 0, 'https://archive.org/details/x', 0, 'queued', 999)").run();
  assert.equal((await claimNext(db, "u1", "5", last + 1))!.id, "d000000000000002");
  assert.ok(await claimLook(db, "u1", last + gap));
  /* Asked every few seconds for an hour, it is never given more than the hour's. */
  let got = BURST + 1, at = last + gap;
  for (; at < T0 + 3_600_000; at += 5000) if (await claimNext(db, "u1", "5", at)) got++;
  assert.equal(got, PACES[0]);
  const full = T0 + 3_600_000 - 200_000, r = restOf(raw.prepare("SELECT pause_until, asked, told FROM home_fetchers").get() as never, full)!;
  assert.deepEqual([r.why, r.until], ["enough", T0 + 3_600_000]);
  assert.match(restSays(r, full), /^Your computer has asked YouTube for 30 videos in the last hour, which is as many as it will, so it’s waiting\. It carries on by itself in about 3 minutes\.$/);
  assert.equal(await resting(db, "u2", full), null, "nobody else's");
});

test("ACCEPTANCE: everything wanted of one video is one ask, whichever film it is for; each is still its own, and one that fails fails alone", async () => {
  const { raw, db } = fresh(), V = "https://www.youtube.com/watch?v=aaaaaaaaaaa", W = "https://www.youtube.com/watch?v=bbbbbbbbbbb";
  await newFetcherKey(db, "u1", T0);
  const put = (n: number, url: string, from: number | null, to: number | null, more: Record<string, unknown> = {}) => raw.prepare("INSERT INTO home_fetch_jobs (id, user_id, project_id, section, block, url, from_s, to_s, at_s, status, created_at, again_at) VALUES (?, ?, ?, 's1', ?, ?, ?, ?, 0, ?, ?, ?)").run(id(n), (more.user ?? "u1") as string, (more.film ?? "p") as string, n, url, from, to, (more.status ?? "queued") as string, n, (more.again ?? null) as number | null);
  const id = (n: number) => `f${String(n).padStart(15, "0")}`, state = (n: number) => raw.prepare("SELECT status, tries, beat_at FROM home_fetch_jobs WHERE id = ?").get(id(n)) as { status: string; tries: number; beat_at: number | null };
  put(1, V, 60, 80); put(2, W, 5, 25); put(3, V, 10, 30); put(4, V, 300, 320, { film: "q" }); put(5, V, 60, 95); put(6, V, 500, 520, { again: T0 + 1 }); put(7, V, 700, 720, { user: "u2" }); put(8, V, null, null); put(9, V, 800, 820, { status: "done" });
  const got = (await claimNext(db, "u1", "6", T0))!;
  assert.deepEqual(jobForAgent(got), { id: id(1), url: V, from: 60, to: 80, more: [{ id: id(3), from: 10, to: 30 }, { id: id(4), from: 300, to: 320 }] }, "not one that starts at the same second, isn't due, is somebody else's, wants all of it, or is here");
  assert.equal(paceNow(raw.prepare("SELECT pause_until, asked, told FROM home_fetchers WHERE user_id = 'u1'").get() as never, T0).used, 1, "one ask");
  assert.deepEqual([1, 2, 3, 4, 5].map((n) => state(n).status), ["claimed", "queued", "claimed", "claimed", "queued"]);
  /* Heard about one, heard about all of them; and still, once the first is in. */
  raw.prepare("UPDATE home_fetch_jobs SET status = 'done' WHERE id = ?").run(id(1));
  assert.equal(await stillThere(db, "u1", id(1), T0 + 30_000), true);
  assert.deepEqual([state(3).beat_at, state(4).beat_at, state(2).beat_at], [T0 + 30_000, T0 + 30_000, null]);
  await failFetch(db, "u1", id(3), "ERROR: ffmpeg exited with code 8", T0 + 40_000);
  assert.deepEqual([state(3).tries, state(4).tries, state(4).status], [1, 0, "claimed"]);
  assert.equal((await claimNext(db, "u1", "6", T0 + 41_000))!.id, id(2));
  /* A film of 254 clips from 83 videos: 83 asks. */
  raw.exec("DELETE FROM home_fetch_jobs");
  for (let k = 0; k < 254; k++) put(k, `https://archive.org/details/v${k % 83}`, k * 20, k * 20 + 15);
  let asks = 0; while (await claimNext(db, "u1", "6", T0 + 50_000)) asks++;
  assert.equal(asks, 83);
  /* And no more at once than comes in a reasonable time. */
  raw.exec("DELETE FROM home_fetch_jobs");
  for (let k = 0; k < 30; k++) put(k, V.replace("youtube.com", "archive.org"), k * 20, k * 20 + 15);
  assert.equal((await claimNext(db, "u1", "6", T0))!.more!.length, TOGETHER_MOST - 1);
});

test("ACCEPTANCE: after a rest YouTube asked for it comes back one at a time, each after the whole gap, until an hour has gone by", async () => {
  const { raw, db } = fresh();
  listed(raw, Array.from({ length: 30 }, (_, k) => `e${String(k).padStart(15, "0")}`), "https://www.youtube.com/watch?v=aaaaaaaaaaa");
  raw.exec("UPDATE home_fetch_jobs SET url = url || block");
  await newFetcherKey(db, "u1", T0);
  await failFetch(db, "u1", (await claimNext(db, "u1", "6", T0))!.id, BOT, T0);
  const back = T0 + PAUSE_MS[0], gap = (3600 / PACES[1]) * 1000;
  let at = back, got: number[] = [];
  for (; at < back + 3_600_000; at += 5000) if (await claimNext(db, "u1", "6", at)) got.push(at - back);
  assert.equal(got[0], 0, "the first is asked for as soon as the rest is up");
  assert.ok(got.slice(1).every((t, k) => t - got[k] >= gap), `never sooner than the gap: ${got}`);
  /* An hour without trouble, and then a quiet hour: the first few are together again. */
  const later = back + 2 * 3_600_000 + 1;
  got = [];
  for (at = later; at < later + 60_000; at += 5000) if (await claimNext(db, "u1", "6", at)) got.push(at);
  assert.equal(got.length, BURST);
});

test("ACCEPTANCE: each time YouTube asks for a rest it goes a step slower and stays there, a step faster after three days of quiet, and Settings says all of it", () => {
  const day = 86_400_000, told = (...at: number[]) => at.map((t) => ({ at: t, hour: 24 })), steps = (t: ReturnType<typeof told>, now: number) => stepOf(t, now);
  assert.equal(steps([], T0), 0);
  assert.deepEqual([1, 2, 3, 4, 5].map((n) => steps(told(...Array.from({ length: n }, (_, k) => T0 + k * 1000)), T0 + 9000)), [1, 2, 3, 3, 3], "never slower than the slowest");
  const two = told(T0, T0 + 1000);
  assert.deepEqual([QUIET_MS - 1, QUIET_MS, 2 * QUIET_MS, 9 * QUIET_MS].map((x) => steps(two, T0 + 1000 + x)), [2, 1, 0, 0]);
  assert.equal(steps(told(T0, T0 + 1000, T0 + 1000 + QUIET_MS), T0 + 2000 + QUIET_MS), 2, "it had gone up one, and comes back down one");
  const row = { told: JSON.stringify(two), asked: "[]" }, now = T0 + 60_000, ago = (t: number) => agoWords(t, now);
  assert.equal(paceSays(row, ago, now), `It asks YouTube for up to ${PACES[2]} videos an hour. YouTube asked it to slow down twice this week, last 1 minute ago, after 24 and 24 videos in an hour. It goes slower each time, and a step faster after three days without being asked.`);
  assert.equal(paceSays(null, ago, now), "It asks YouTube for up to 30 videos an hour. YouTube hasn’t asked it to slow down this week.");
  assert.equal(paceSays(row, ago, T0 + 8 * day), "It asks YouTube for up to 30 videos an hour. YouTube hasn’t asked it to slow down this week.");
  for (const bad of ["nope", "{}", "[1,null,\"x\"]"]) assert.equal(restOf({ told: bad, asked: bad }, T0)?.why ?? null, null, "a row it can't read holds nothing up");
  /* Refused on the first one after a rest: the rest was too short, and nothing was learnt about the pace. */
  assert.equal(stepOf([{ at: 1, hour: 24 }, { at: 7_200_000, hour: 1 }, { at: 21_600_000, hour: 2 }], 21_600_001), 1);
  assert.equal(stepOf([{ at: 1, hour: 24 }, { at: 7_200_000, hour: 3 }], 7_200_001), 2);
  /* And it is trouble all the same: three quiet days are counted from it. */
  assert.equal(stepOf([{ at: 1, hour: 24 }, { at: 18_000_000, hour: 1 }], QUIET_MS + 9_000_000), 1);
  assert.equal(stepOf([{ at: T0, hour: 1 }], T0 + 1), 1, "with no rest before it, it is the pace, however few");
});

test("what YouTube objected to is written down once each time: when, and how many it had been asked for", async () => {
  const { raw, db } = fresh(), told = () => JSON.parse((raw.prepare("SELECT told FROM home_fetchers").get() as { told: string }).told) as unknown;
  await newFetcherKey(db, "u1", T0);
  await noteAsked(db, "u1", T0 - 2 * 3_600_000);
  for (let k = 0; k < 7; k++) await noteAsked(db, "u1", T0 + k);
  await restFromYouTube(db, "u1", T0 + 10);
  await restFromYouTube(db, "u1", T0 + 20);
  assert.deepEqual(told(), [{ at: T0 + 10, hour: 7 }], "said again while it rests is the same once");
  await newFetcherKey(db, "u1", T0 + 30);
  assert.deepEqual(told(), [{ at: T0 + 10, hour: 7 }], "it is about the connection, which a new key doesn't change");
});

test("an age check is about the video and not the computer: it is a try, and YouTube goes on being asked", async () => {
  const { raw, db } = fresh(), row = listed(raw, [ONE, TWO]);
  await newFetcherKey(db, "u1", T0);
  await claimNext(db, "u1", "4", T0);
  await failFetch(db, "u1", ONE, "ERROR: [youtube] x: Sign in to confirm your age. This video may be inappropriate for some users.", T0);
  assert.equal(row(ONE).tries, 1);
  assert.equal(await resting(db, "u1", T0), null);
  assert.equal((await claimNext(db, "u1", "4", T0))!.id, TWO);
});

test("ACCEPTANCE: a program that has just started has nothing in hand, so what the last one had is free at once and loses no try; one still being worked on is left; one gone quiet goes back soon", async () => {
  const { raw, db } = fresh(), row = listed(raw, [ONE]);
  await newFetcherKey(db, "u1", T0);
  await claimNext(db, "u1", "4", T0);
  assert.equal(await stillThere(db, "u1", ONE, T0 + 300_000), true);
  assert.equal(await claimNext(db, "u1", "4", T0 + 301_000, false, true), null, "it was heard about a second ago");
  assert.equal((await claimNext(db, "u1", "4", T0 + 400_000, false, true))!.id, ONE);
  assert.equal(row(ONE).tries, 0);
  /* Heard about for hours: a long one is left alone, whatever its age. */
  for (let k = 1; k <= 20; k++) await stillThere(db, "u1", ONE, T0 + 400_000 + k * 540_000);
  const late = T0 + 400_000 + 20 * 540_000;
  assert.ok(late - T0 > CLAIM_TIMEOUT_MIN * 60_000);
  assert.equal(await claimNext(db, "u1", "4", late + 1000), null);
  assert.equal(row(ONE).status, "claimed");
  await claimNext(db, "u1", "4", late + QUIET_MIN * 60_000 + 1);
  assert.equal(row(ONE).tries, 1);
  assert.equal(await stillThere(db, "u2", ONE, late), false, "nobody else's to say");
  assert.equal((await fetcherStatus(db, "u1", late)).seenAt, late + QUIET_MIN * 60_000 + 1);
});

test("why a clip didn't come is said the way a person would, and never with a programmer's links", () => {
  const cases: Array<[string | null, string]> = [
    [BOT, "YouTube asked your computer to slow down"],
    ["ERROR: ffmpeg exited with code 4294967291", "The connection dropped while it was downloading"],
    ["ERROR: [youtube] abc: Private video. Sign in if you've been granted access", "The video is private"],
    ["ERROR: [youtube] abc: Sign in to confirm your age", "YouTube shows this video only to people signed in who are old enough"],
    ["ERROR: [youtube] a_b-c: Something new. See https://github.com/yt-dlp/x for more.", "Something new"],
    ["The download got stuck and was stopped", "The download got stuck and was stopped"],
    ["", "it gave no reason"], [null, "it gave no reason"],
  ];
  for (const [e, says] of cases) assert.equal(whyOf(e), says);
  assert.match(restSays({ until: T0 + 60_000, why: "asked", most: 20 }, T0), /in about a minute, at up to 20 videos an hour\.$/);
  assert.match(restSays({ until: T0 + 2 * 3_600_000, why: "asked", most: 12 }, T0), /in about 2 hours, at/);
});

// ── the program ────────────────────────────────────────────────────────

test("the program fetches the stretch it is given, on its own folder and lock beside Canopticon's, from the site that served it", () => {
  const ps = agentPs1("https://aldershot.example/some/path?x=1");
  assert.ok(ps.includes("$Site = 'https://aldershot.example'"), "the site's origin, nothing else of the address");
  assert.ok(ps.includes(`$Version = '${AGENT_VERSION}'`) && ps.includes(`$PartBytes = ${PART_BYTES}`) && PART_BYTES === 20 * 1024 * 1024);
  assert.ok(ps.includes("Join-Path $env:LOCALAPPDATA 'AldershotFetcher'") && ps.includes("'Global\\AldershotFetcher'"));
  assert.ok(!/Canopticon/i.test(ps.replace(/# [^\n]*/g, "")), "nothing of Canopticon's own outside comments");
  assert.ok(ps.includes("foreach ($r in $ranges) { $ytArgs += @('--download-sections', $r) }") && ps.includes("@('--force-keyframes-at-cuts', '--ignore-errors', '-o', (Join-Path $Tmp (\"{0}.%(section_start)s.mp4\" -f $job.id)))") && ps.includes("Run-Yt ($ytArgs + @('--', $job.url)) $most $all $job.id"));
  assert.ok(ps.includes("if ($null -ne $job.from -and $null -ne $job.to)"), "a job with no stretch fetches the whole video");
  assert.ok(!/\$args\b/.test(ps), "PowerShell's own $args is never written to");
  assert.ok(ps.includes("[void][double]::TryParse(") && ps.includes("@{ seconds = $seconds; parts = $n }"));
  for (const path of ["/fetcher/next?v=", "/fetcher/{0}/begin", "/fetcher/{1}/part/{2}", "/fetcher/{0}/finish", "/fetcher/{0}/fail", "/fetcher/agent.ps1"]) assert.ok(ps.includes(path), path);
  assert.ok(!ps.includes("${"), "nothing left of the template");
  /* The installer has the key and nothing else; the remover takes only its own. */
  const inst = installPs1("https://aldershot.example", "ab".repeat(24));
  assert.ok(inst.includes(`-Value '${"ab".repeat(24)}'`));
  for (const bad of [`${"ab".repeat(24)}'; Remove-Item C:\\`, "ab".repeat(23), "AB".repeat(24), ""]) {
    assert.throws(() => installPs1("https://aldershot.example", bad), /not a key/, "only a key reaches the script");
    assert.throws(() => installLine("https://aldershot.example", bad), /not a key/);
  }
  assert.ok(inst.includes("'https://aldershot.example/fetcher/agent.ps1'") && inst.includes("'Aldershot Fetcher.vbs'") && inst.includes("-like '*AldershotFetcher*'"));
  assert.ok(UNINSTALL_PS1.includes("'AldershotFetcher'") && UNINSTALL_PS1.includes("-like '*AldershotFetcher*'") && !UNINSTALL_PS1.includes("Canopticon"));
  assert.equal(installLine("https://a.example/x", "ab".repeat(24)), `irm 'https://a.example/fetcher/install.ps1?t=${"ab".repeat(24)}' | iex`);
  /* Only a real site, or this computer for a local copy. */
  assert.equal(siteOf("http://localhost:8787/x"), "http://localhost:8787");
  for (const bad of ["http://aldershot.example", "javascript:x", "ftp://a.example"]) assert.throws(() => siteOf(bad), bad);
});

test("the routes: outside the login and open only to a key whose person still has it; the pages queue a film's finds; Settings and Try again are the owner's", () => {
  const index = src("src", "index.ts");
  const doors = index.slice(index.indexOf("async function fetcherFor("), index.indexOf("/** Settings, \"Your computer\""));
  assert.ok(doors.includes("const userId = await fetcherUser(c.env.DB, given);") && doors.includes("return user && mayFetch(user) ? user : null;"));
  assert.doesNotMatch(doors, /requireUser/);
  /* An older program is told there is a newer one, and handed nothing to sit on while it replaces itself. */
  const nextDoor = doors.slice(doors.indexOf('app.get("/fetcher/next"'));
  assert.ok(nextDoor.indexOf("if (v !== AGENT_VERSION)") > 0 && nextDoor.indexOf("return c.json({ agent: AGENT_VERSION });") < nextDoor.indexOf("claimLook("));
  for (const route of ['app.get("/fetcher/next"', 'app.post("/fetcher/look/:id/:fail{fail}?"', 'app.put("/fetcher/look/:id/sheet/:n{[0-9]{1,4}}"', 'app.post("/fetcher/look/:id/about"', 'app.post("/fetcher/:id/about"', 'app.post("/fetcher/:id/:step{begin|finish|fail}"', 'app.put("/fetcher/:id/part/:n{[0-9]{1,5}}"']) {
    const body = doors.slice(doors.indexOf(route), doors.indexOf("\n});", doors.indexOf(route)));
    assert.ok(body.includes('const user = await fetcherFor(c, c.req.header("authorization"));\n  if (!user) return c.json({ error: "Not this key." }, 401);'), route);
  }
  assert.ok(doors.includes('if (!(await fetcherFor(c, key))) return c.text("That key isn\'t one. Make a new one in Settings.", 403);'));
  assert.equal((doors.match(/JOB_ID\.test\(id\)/g) ?? []).length, 7);
  assert.ok(doors.includes("WHERE id = ? AND user_id = ? AND kind = 'words' AND status = 'claimed'"), "and what a video is, only for one whose words it is reading");
  assert.ok(doors.includes("WHERE id = ? AND user_id = ? AND kind = 'frames' AND status = 'claimed'"), "a picture is taken only for a look this computer has in hand");
  assert.ok(doors.includes("attachFetched(c.env.DB, j, { find, kind: b.picture.kind, hasClip: Boolean(on) && !longer, sync: b.sound.mode === \"sync\" })"));
  /* A longer stretch takes the place of the shorter one of the same video, and of nothing else; the shot takes the clip's length unless one was set. */
  assert.ok(doors.includes("const longer = Boolean(on && on.stock?.licence === FETCHED_TERMS && on.stock.url === j.url);") && doors.includes("if (put.onShot && on && !cuts) await dropFilmClip(c.env.DB, j.project_id, ref, on.id);") && doors.includes("cuts.findIndex((f) => f.url === j.url && Math.max(0, f.startS) === j.at_s)"), "one of several under a line goes on beside the others");
  assert.ok(doors.includes('const whole = put.onShot && !cuts && b?.sound.mode === "sync" && !saysWhereItEnds(now!.rules, ref) ? wholeClipS(j) : null;') && doors.includes("!now.rules.some((r) => r.on && r.kind === \"shot\" && r.section === ref.section && r.block === ref.i && r.secs)"));
  /* Both pages put the film's finds on the list, for the owner with a key. */
  assert.equal((index.match(/await queueFinds\(c\.env\.DB, user, project\.id, now\);/g) ?? []).length, 2);
  const list = src("src", "home-arriving.ts"), q = list.slice(list.indexOf("async function queueFinds("), list.indexOf("/** Where the film's clips are, for a person"));
  assert.ok(q.includes("if (!mayFetch(user)) return null;") && q.includes("if (!st) return null;") && q.includes("await askLonger(db, user.id, projectId, now.film, now.clips, jobs);"));
  const settings = index.slice(index.indexOf('app.post("/settings/fetcher"'), index.indexOf("/**", index.indexOf('app.post("/settings/fetcher"')));
  assert.ok(settings.includes("const user = await requireUser(c);\n  if (!mayFetch(user)) return c.redirect(\"/settings\", 303);"));
  const again = index.slice(index.indexOf('app.post("/p/:id/film/shot/fetch"'), index.indexOf("\n});", index.indexOf('app.post("/p/:id/film/shot/fetch"')));
  assert.ok(again.includes("if (mayFetch(user)) await retryShot(c.env.DB, user.id, project.id, ref);") && again.includes("const project = await getProject(c.env.DB, c.req.param(\"id\") ?? \"\", user.id);"));
  assert.ok(index.includes("fetcher: mayFetch(user) ? { status: await fetcherStatus(c.env.DB, user.id, now.getTime())"));
});

// ── the cut room's missions ────────────────────────────────────────────

/** A cut with three finds put in as ghosts (one dropped, one already in hand) and the page each came from. */
function cutWithMissions(raw: DatabaseSync) {
  raw.prepare("INSERT INTO v2_projects (id, user_id, title) VALUES ('cut1', 'u1', 'A cut')").run();
  raw.prepare("INSERT INTO scout_runs (id, project_id, trigger, created_at) VALUES ('r1', 'cut1', 'ask', 1)").run();
  const src = raw.prepare("INSERT INTO scout_sources (id, run_id, adapter, external_id, url, title, channel, fetched_at) VALUES (?, 'r1', 'youtube', ?, ?, ?, ?, 1)");
  src.run("ss1", "e1", "https://www.youtube.com/watch?v=aaaaaaaaaaa", "Question Period", "CPAC");
  src.run("ss2", "e2", "file:///nope", "Odd", null);
  const led = raw.prepare("INSERT INTO scout_ledger (id, run_id, role, source_id, quote_exact, quote_norm, word_span_json, t_start_s, t_end_s, verify, created_at) VALUES (?, 'r1', 'claim', ?, 'q', 'q', '[]', ?, ?, 'verified', ?)");
  const mis = raw.prepare("INSERT INTO scout_missions (id, project_id, ledger_id, in_s, out_s, quote, state, created_at) VALUES (?, 'cut1', ?, ?, ?, 'q', ?, ?)");
  [["L1", "ss1", 600, 612, "m1", "scouted"], ["L2", "ss1", 30, 40, "m2", "dropped"], ["L3", "ss1", 90, 95, "m3", "matched"], ["L4", "ss2", 10, 20, "m4", "scouted"], ["L5", "ss1", 5, 400, "m5", "scouted"]].forEach(([l, ss, a, b, m, st], k) => {
    led.run(l, ss, a, b, k);
    mis.run(m, l, a, b, st, k);
  });
}

test("a cut's ghosts go on the list once each, for the stretch from its in to its out; dropped, in hand and unfetchable ones don't", async () => {
  const { raw, db } = fresh();
  cutWithMissions(raw);
  const wanted = await missionsWanted(db, "cut1");
  assert.deepEqual(wanted.map((m) => [m.id, m.url, m.inS, m.outS, m.channel, m.title]), [
    ["m1", "https://www.youtube.com/watch?v=aaaaaaaaaaa", 600, 612, "CPAC", "Question Period"],
    ["m5", "https://www.youtube.com/watch?v=aaaaaaaaaaa", 5, 400, "CPAC", "Question Period"],
  ]);
  assert.equal(await queueMissions(db, "u1", "cut1", wanted, T0), 2);
  assert.equal(await queueMissions(db, "u1", "cut1", wanted, T0 + 1), 0, "once");
  const rows = raw.prepare("SELECT mission_id, section, block, from_s, to_s, at_s, channel, title FROM home_fetch_jobs ORDER BY mission_id").all().map((r) => ({ ...(r as object) }));
  assert.deepEqual(rows, [
    { mission_id: "m1", section: "mission", block: 0, from_s: 597, to_s: 616, at_s: 600, channel: "CPAC", title: "Question Period" },
    { mission_id: "m5", section: "mission", block: 0, from_s: 2, to_s: 2 + MOST_S, at_s: 5, channel: "CPAC", title: "Question Period" },
  ]);
  /* Keyed by the find, the way the cut's rows are. */
  assert.deepEqual([...(await jobsForMissions(db, "cut1")).keys()].sort(), ["L1", "L5"]);
});

test("a mission's file goes to the library where uploads go, and becomes a source that says where in the video it starts", async () => {
  const { raw, db } = fresh();
  cutWithMissions(raw);
  await queueMissions(db, "u1", "cut1", await missionsWanted(db, "cut1"), T0);
  const { b, files } = bucket();
  const job = (await claimNext(db, "u1", "1", T0))!;
  assert.equal(job.mission_id, "m1");
  await beginUpload(db, b, "u1", job.id);
  const key = (raw.prepare("SELECT r2_key FROM home_fetch_jobs WHERE id = ?").get(job.id) as { r2_key: string }).r2_key;
  assert.match(key, /^u\/u1\/sources\/[0-9a-f-]{36}\/original\.mp4$/, "kept where an upload is");
  await putPart(db, b, "u1", job.id, 1, new Uint8Array([1, 2]).buffer as ArrayBuffer);
  const done = await finishUpload(db, b, "u1", job.id, { parts: 1, seconds: 19 }, T0 + 5);
  assert.ok(done.ok && files.has(key));
  const id = await fetchedSource(db, done.ok ? done.job : (null as never), T0 + 6);
  assert.equal(id, key.split("/")[3]);
  assert.deepEqual({ ...(raw.prepare("SELECT user_id, title, origin, r2_key, duration_s, transcript_state, bytes, starts_at_s, fetched_from, created_at FROM sources").get() as object) }, {
    user_id: "u1", title: "CPAC · Question Period", origin: "fetched", r2_key: key, duration_s: 19, transcript_state: "pending", bytes: 2, starts_at_s: 597, fetched_from: "https://www.youtube.com/watch?v=aaaaaaaaaaa", created_at: T0 + 6,
  });
  assert.equal(await fetchedSource(db, done.ok ? done.job : (null as never), T0 + 7), id, "the same source, once");
  assert.deepEqual({ ...(raw.prepare("SELECT COUNT(*) AS n, MAX(created_at) AS at FROM sources").get() as object) }, { n: 1, at: T0 + 6 }, "a second finish doesn't make it again or touch it");
  /* A film's shot never becomes a source, and a key that isn't a source's isn't taken for one. */
  assert.equal(await fetchedSource(db, { ...(done.ok ? done.job : (null as never)), mission_id: null }), null);
  assert.equal(await fetchedSource(db, { ...(done.ok ? done.job : (null as never)), r2_key: "u/u1/films/p/clips/x.mp4" }), null);
});

test("a ghost's row says where its fetch is, offers to try again only when it failed, and says nothing once it is in hand", async () => {
  const { raw, db } = fresh();
  cutWithMissions(raw);
  await queueMissions(db, "u1", "cut1", await missionsWanted(db, "cut1"), T0);
  const j = (o: Partial<FetchJob>) => ({ status: "queued", tries: 0, error: null, not_before: null, ...o }) as FetchJob;
  assert.deepEqual(missionSays(j({ status: "done" }), T0, T0), { line: "Your computer brought this. It is being read, and the ghost is in hand once its words are found in it.", failed: false });
  assert.deepEqual(missionSays(j({ status: "failed", error: "ERROR: gone" }), T0, T0), shotSays(j({ status: "failed", error: "ERROR: gone" }), T0, T0));
  assert.equal(missionSays(null, T0, T0), null);
  /* Try again, for this person's own failed one only. */
  raw.prepare("UPDATE home_fetch_jobs SET status = 'failed', tries = 3, error = 'x'").run();
  assert.equal(await retryMission(db, "u2", "cut1", "L1"), false);
  assert.equal(await retryMission(db, "u1", "cut1", "L9"), false);
  assert.equal(await retryMission(db, "u1", "cut1", "L1"), true);
  assert.deepEqual(raw.prepare("SELECT mission_id, status, tries FROM home_fetch_jobs ORDER BY mission_id").all().map((r) => ({ ...(r as object) })), [{ mission_id: "m1", status: "queued", tries: 0 }, { mission_id: "m5", status: "failed", tries: 3 }]);
  /* The row. */
  const finds = [
    { id: "L1", quote: "q one", where: "CPAC", inS: 600, url: "https://x.example", state: "ghost" as const },
    { id: "L3", quote: "q three", where: "CPAC", inS: 90, url: null, state: "in hand" as const },
  ];
  let html = outsideFootage({ projectId: "cut1", finds, needs: [], fetching: { L1: { line: "Your computer couldn't get this: <gone>", failed: true }, L3: { line: "should not show", failed: false } } });
  assert.match(html, /id="f-L1"[\s\S]*class="find-fetch"[\s\S]*Your computer couldn't get this: &lt;gone&gt;[\s\S]*<form method="post" action="\/p\/cut1\/cut\/fetch"[^>]*><input type="hidden" name="find" value="L1"><button type="submit"[^>]*>Try again<\/button>/);
  assert.ok(!html.includes("should not show"), "nothing once it is in hand");
  html = outsideFootage({ projectId: "cut1", finds, needs: [], fetching: { L1: { line: "Your computer is getting this now.", failed: false } } });
  assert.ok(html.includes("Your computer is getting this now.") && !html.includes("/cut/fetch"));
  assert.ok(!outsideFootage({ projectId: "cut1", finds, needs: [] }).includes("find-fetch"), "nothing for anyone without it");
});

test("the routes: a finished mission's file is read like an upload before anything is put on a shot; the cut queues its ghosts for the owner; Try again is theirs", () => {
  const index = src("src", "index.ts");
  const fin = index.slice(index.indexOf('app.post("/fetcher/:id/:step{begin|finish|fail}"'), index.indexOf('app.put("/fetcher/:id/part/'));
  const mission = fin.indexOf("if (j.mission_id || j.ledger_id) {"), made = fin.indexOf("const sourceId = await fetchedSource(c.env.DB, j);"), read = fin.indexOf('dispatch(c.env, c.executionCtx, { type: "transcribe", jobId: job.id, userId: user.id, sourceId, plan: user.plan });'), shot = fin.indexOf("await attachFetched(");
  assert.ok(mission > 0 && made > mission && read > made && shot > read, "a mission returns before the shot is looked for");
  const q = index.slice(index.indexOf("async function missionFetching("), index.indexOf("/** A ghost whose fetch failed"));
  assert.ok(q.includes("if (!mayFetch(user)) return {};") && q.includes("if (!st.on) return {};") && q.includes("await queueMissions(db, user.id, projectId, await missionsWanted(db, projectId));"));
  assert.ok(index.includes("fetching: await missionFetching(c.env.DB, user, project.id),"));
  const again = index.slice(index.indexOf('app.post("/p/:id/cut/fetch"'), index.indexOf("\n});", index.indexOf('app.post("/p/:id/cut/fetch"')));
  assert.ok(again.includes("const project = await getProject(c.env.DB, c.req.param(\"id\") ?? \"\", user.id);") && again.includes("if (mayFetch(user) && ledgerId) await retryMission(c.env.DB, user.id, project.id, ledgerId);"));
  /* The match-back allows for where a fetched stretch starts. */
  const match = src("src", "scout-match.ts");
  assert.ok(match.includes("const match = matchByTranscript(m.quote, words, Number(m.in_s) - shift);"));
});

test("Make it a mission on a row Scout couldn't read reads it first: the stretch is fetched into the library, and once read the quote is checked against it, shifted to where the stretch starts", async () => {
  const { raw, db } = fresh();
  cutWithMissions(raw);
  raw.prepare("INSERT INTO scout_ledger (id, run_id, role, source_id, quote_exact, quote_norm, word_span_json, t_start_s, t_end_s, verify, created_at) VALUES ('R1', 'r1', 'claim', 'ss1', 'the door is there', 'the door is there', '[]', 300, 304, 'rejected', 9)").run();
  /* A read is the stretch around where the crowd points, on the list once, keyed by the find. */
  assert.equal(await queueRead(db, "u1", "cut1", { ledgerId: "R1", url: "https://www.youtube.com/watch?v=aaaaaaaaaaa", atS: 300, channel: "CPAC", title: "Question Period" }, T0), true);
  assert.equal(await queueRead(db, "u1", "cut1", { ledgerId: "R1", url: "https://www.youtube.com/watch?v=aaaaaaaaaaa", atS: 300, channel: "CPAC", title: "Question Period" }, T0 + 1), false, "once");
  assert.equal(await queueRead(db, "u1", "cut1", { ledgerId: "R2", url: "file:///nope", atS: 3, channel: null, title: null }, T0), false, "nothing to fetch from");
  /* Asked again after it failed, it goes back on the list. */
  raw.prepare("UPDATE home_fetch_jobs SET status = 'failed', tries = 3, error = 'x' WHERE ledger_id = 'R1'").run();
  assert.equal(await queueRead(db, "u1", "cut1", { ledgerId: "R1", url: "https://www.youtube.com/watch?v=aaaaaaaaaaa", atS: 300, channel: "CPAC", title: "Question Period" }, T0 + 2), true, "again after it failed");
  assert.deepEqual({ ...(raw.prepare("SELECT status, tries, error FROM home_fetch_jobs WHERE ledger_id = 'R1'").get() as object) }, { status: "queued", tries: 0, error: null });
  const reads = await jobsForReads(db, "cut1");
  assert.deepEqual([...reads.keys()], ["R1"]);
  const j0 = reads.get("R1")!;
  assert.ok(j0.from_s! < 300 && j0.to_s! > 304, "the stretch holds the moment");
  assert.deepEqual(await jobsForMissions(db, "cut1"), new Map(), "a read is not a mission's job");

  /* Its file goes where an upload goes and becomes a source, as a mission's does. */
  const { b } = bucket();
  const job = (await claimNext(db, "u1", "1", T0))!;
  assert.equal(job.ledger_id, "R1");
  await beginUpload(db, b, "u1", job.id);
  await putPart(db, b, "u1", job.id, 1, new Uint8Array([1]).buffer as ArrayBuffer);
  const done = await finishUpload(db, b, "u1", job.id, { parts: 1, seconds: 40 }, T0 + 5);
  assert.ok(done.ok);
  const sourceId = await fetchedSource(db, done.ok ? done.job : (null as never), T0 + 6);
  assert.ok(sourceId, "a read's file is footage in the library");

  /* Read: the find is checked against the stretch's words, shifted to the video's time. */
  const startsMs = Math.round(Number(j0.from_s) * 1000);
  const words = ["so", "the", "door", "is", "there", "ok"].map((text, index) => ({ index, text, startMs: 1000 + index * 400, endMs: 1300 + index * 400 }));
  const seen: Array<{ id: string; v: { verify: string; tStartS: number | null } }> = [];
  const n = await verifyReads(db, { userId: "u1", sourceId: sourceId! }, (q, w, h) => verifyQuote(q, w, h) as never, async (id, v) => void seen.push({ id, v: v as never }), words);
  assert.equal(n, 1);
  assert.equal(seen[0].id, "R1");
  assert.equal(seen[0].v.verify, "verified");
  assert.equal(seen[0].v.tStartS, (startsMs + 1400) / 1000, "the place is the video's, not the stretch's");
  /* Another file of the same video is a different stretch, and checks nothing of this one's. */
  raw.prepare("INSERT INTO sources (id, user_id, title, filename, origin, r2_key, fetched_from, created_at) VALUES ('other', 'u1', 't', 'f', 'fetched', 'u/u1/sources/x/original.mp4', 'https://www.youtube.com/watch?v=aaaaaaaaaaa', 1)").run();
  assert.equal(await verifyReads(db, { userId: "u1", sourceId: "other" }, verifyQuote as never, async () => {}, words), 0);
});

test("the board: an unread row's Make it a mission posts a read, says where the read is, and offers it again only when the fetch failed; what the press did is said once at the top", () => {
  const unread = (reads?: Record<string, string>) => renderBoard(boardOf(reads));
  assert.match(unread(), /<form method="post" action="\/p\/p1\/scout\/L9\/read"[^>]*><button type="submit"[^>]*>Have it read</);
  assert.match(unread({ L9: "queued" }), /Your computer will fetch it to read/);
  assert.ok(!/Have it read/.test(unread({ L9: "claimed" })), "not offered while it is being fetched");
  assert.match(unread({ L9: "done" }), /Fetched, and being read/);
  const failed = unread({ L9: "failed" });
  assert.match(failed, /Couldn't fetch it to read/);
  assert.match(failed, /Have it read/);
  assert.equal(readSays("fetching"), READ_SAYS.fetching);
  assert.equal(readSays("constructor"), null);
  assert.match(renderBoard({ ...(boardOf() as object), readSaid: READ_SAYS.off } as never), /class="board-read"[^>]*>Scout can&#39;t read that video|class="board-read"[^>]*>Scout can't read that video/);
  const index = src("src", "index.ts");
  const route = index.slice(index.indexOf('app.post("/p/:id/scout/:lid/read"'), index.indexOf("DOES WHAT SCOUT FOUND CHANGE"));
  assert.match(route, /if \(!mayFetch\(user\)\) return back\("cant"\)/, "the owner's alone");
  assert.match(route, /queueRead\(/);
  const ingest = src("src", "ingest.ts");
  assert.match(ingest, /verifyReads\(env\.DB/, "a read source is checked once it is read");
  assert.match(index, /if \(j\.mission_id \|\| j\.ledger_id\) \{/, "a finished read is read like an upload");
});

function boardOf(reads?: Record<string, string>) {
  return {
    projectId: "p1", verifiedMoments: 0, crowdRows: 1, stopped: true, sourcesRead: 1, reads,
    beats: [{ id: "B1", name: "The pattern", role: "subject", behaviour: "b", needMin: 1, queriesTried: 1,
      rows: [{ kind: "crowd", acq: "scouted", route: "mission", text: "the door is there", tS: 300, sourceName: "CPAC", host: "YouTube", credit: "c", ledgerId: "L9", url: "https://www.youtube.com/watch?v=aaaaaaaaaaa&t=300s" }] }],
  } as never;
}
