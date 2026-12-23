/**
 * LOOKING AT AN OLD FILM'S SHOTS, AND PICKING FOR EACH LINE
 * (src/film-reel-see.ts), with a stand-in for Claude: what is sent, what is
 * taken from the answer, what is refused, and what it may spend.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { linesOf, NoSee, pickUser, picksFor, readPicks, readSeen, readSees, roomFor, runSee, SEE_LOT, SEE_MOST_USD, SEE_PROBLEMS, seeCents, seeSpent, seeStopped, type SeeAsk } from "../src/film-reel-see.ts";
import { judgeShots, type ReelShot } from "../src/film-reels.ts";
import { createFilmFromScript, filmNow, getFilmPlan } from "../src/film-store.ts";
import { renderReel, SEE_KEY, SEE_NONE, SEE_PICKED } from "../src/ui/pages/film-reel.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

const J = (o: unknown) => JSON.stringify(o);
const shot = (i: number, s: Partial<ReelShot> = {}): ReelShot => ({ from: i * 5, to: i * 5 + 5, best: i * 5, how: "cut", light: 100, contrast: 40, sharp: 1, move: 0.002, panX: 0, panY: 0, jolt: 0.1, still: [i, 1], ...s });
const N = SEE_LOT + 5;

async function reel(n = N, env: object = {}) {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  const db = fakeD1(raw) as unknown as D1Database;
  const id = await createFilmFromScript(db, "u1", { title: "Dust", script: "The grass held the soil.\n\nThen the wind came and took it." });
  raw.prepare("INSERT INTO film_reels (id, user_id, project_id, item_id, title, credit, from_url, licence, r2_key, stills_key, seconds, shots, asked_at, created_at) VALUES ('r', 'u1', ?, 'plow', 'The Plow', 'c', 'https://archive.org/details/plow', 'Public domain (x)', 'k', 's', 200, ?, 1, 1)").run(id, J(Array.from({ length: n }, (_, i) => shot(i))));
  const film = (await filmNow(db, id, (await getFilmPlan(db, id))!)).film;
  const MEDIA = { get: async () => ({ arrayBuffer: async () => Uint8Array.from({ length: n }, (_, i) => i).buffer }) };
  const asked: Array<{ what: string; user: string; images: Array<{ name: string; base64: string }> }> = [];
  const ask: SeeAsk = async (what, _s, user, images) => {
    asked.push({ what, user, images: images ?? [] });
    if (what === "see") return J({ shots: images!.map((p) => ({ n: Number(p.name.slice(5)), sees: `picture ${atob(p.base64).charCodeAt(0)}`, size: "wide", writing: false })) });
    return J({ lines: linesOf(film).map((_, i) => ({ line: i + 1, shots: i ? [] : [{ n: 3, why: "It shows what is about to go." }] })) });
  };
  const kept = () => readSeen((raw.prepare("SELECT sees FROM film_reels").get() as { sees: string | null }).sees);
  const run = (a: SeeAsk | undefined = ask, user = "u1") => runSee({ DB: db, MEDIA, ...env } as never, user, id, "r", film, "job", undefined, a);
  return { raw, db, id, film, asked, ask, kept, run };
}

test("ACCEPTANCE: every shot is looked at once, each description lands on its own shot, and each line gets picks or is said to get none", async () => {
  const f = await reel();
  await f.run();
  assert.deepEqual(f.asked.map((a) => [a.what, a.images.length]), [["see", SEE_LOT], ["see", 5], ["pick", 0]]);
  const k = f.kept();
  assert.equal(Object.keys(k.seen).length, N);
  for (let i = 0; i < N; i++) assert.equal(k.seen[String(i * 5)].says, `picture ${i}`, "the still that was sent is the still that was described");
  const lines = linesOf(f.film);
  assert.deepEqual(picksFor(k, lines[0].at, lines[0].said), [{ from: 10, why: "It shows what is about to go." }]);
  assert.deepEqual(picksFor(k, lines[1].at, lines[1].said), []);
  /* The line was rewritten: what was picked for the old words is not offered for the new. */
  assert.equal(picksFor(k, lines[0].at, "Something else."), null);
  /* Pressed again, nothing is looked at twice. */
  await f.run();
  assert.deepEqual(f.asked.slice(3).map((a) => a.what), ["pick"]);
});

test("an answer that can't be used is refused whole, says so, and keeps what was seen before it", async () => {
  const f = await reel();
  let n = 0;
  await assert.rejects(f.run(async (w, s, u, p) => (++n === 2 ? J({ shots: [{ n: 999, sees: "x", size: "wide", writing: false }] }) : f.ask(w, s, u, p))), (e) => e instanceof NoSee && e.message === SEE_PROBLEMS.nothing);
  assert.equal(Object.keys(f.kept().seen).length, SEE_LOT);
  assert.equal((f.raw.prepare("SELECT COUNT(*) AS n FROM site_errors").get() as { n: number }).n, 1);
  await f.run();
  assert.equal(Object.keys(f.kept().seen).length, N);
  await assert.rejects(f.run(async (w, s, u, p) => (w === "pick" ? "no" : f.ask(w, s, u, p))), (e) => (e as Error).message === SEE_PROBLEMS.picks);
  assert.ok(!/\bno\b/.test(seeStopped(new Error("no"))), "a machine's own words don't reach a person");
});

test("answers are closed: numbers that weren't sent, twice, or missing", () => {
  const see = (o: unknown) => readSees(J(o), [1, 2]);
  const ok = { n: 1, sees: "a  field\n", size: "wide", writing: true };
  assert.deepEqual([...see({ shots: [ok] })!], [[1, { says: "a field", size: "wide", words: true }]], "a shot left out is one not seen yet");
  for (const bad of [{}, { shots: [{ ...ok, n: 3 }] }, { shots: [ok, ok] }, { shots: [{ ...ok, size: "huge" }] }, { shots: [{ ...ok, writing: "yes" }] }]) assert.equal(see(bad), null, J(bad));
  const lines = [{ at: "s1:0", said: "a", secs: 3 }, { at: "s1:1", said: "b", secs: 1 }], shots = [1, 2, 3, 4].map((n) => ({ n, from: n * 10 }));
  const p = (o: unknown) => readPicks(J({ lines: o }), lines, shots);
  const s = (n: number) => ({ n, why: "w" });
  assert.deepEqual(p([{ line: 1, shots: [s(1), s(2), s(3)] }, { line: 2, shots: [s(1), s(4)] }])!.map((l) => l.map((x) => x.from)), [[10, 20], [40]], "cut to the room there is, and used once");
  assert.equal(p([{ line: 1, shots: [] }]), null, "a line it forgot isn't a line nothing fits");
  assert.equal(p([{ line: 1, shots: [s(9)] }, { line: 2, shots: [] }]), null);
  assert.deepEqual([0.5, 2.6, 60].map(roomFor), [1, 2, 4]);
});

test("the log Claude picks from says what was seen and what was measured, and no time it could copy", () => {
  const [j] = judgeShots([shot(3, { move: 0 })]);
  const u = pickUser([{ at: "s1:0", said: "The wind\ncame.", secs: 3 }], [{ ...j, seen: { says: "a dust cloud", size: "wide", words: true } }]);
  assert.ok(u.includes("1. (3.0s, room for 2) The wind came."));
  assert.ok(u.includes("1: a dust cloud [wide, 5.0s, still, has writing]"));
  assert.ok(!u.includes("15"), "where it is in the film isn't sent");
});

test("it stops at its spending limit, by what its own calls cost, and says how far it got", async () => {
  const f = await reel(SEE_LOT * 3);
  const pay = (usd: number) => f.raw.prepare("INSERT INTO model_calls (id, user_id, job_id, work, model, provider, paid_by, tokens_in, tokens_out, cache_read, cache_write, unit_prices, cost_usd, at) VALUES (?, 'u1', 'job', 'w', 'm', 'anthropic', 'user', 0, 0, 0, 0, '{}', ?, 1)").run(String(Math.random()), usd);
  await assert.rejects(f.run(async (...a) => { pay(SEE_MOST_USD / 2); return f.ask(...a); }), (e) => (e as Error).message === seeSpent(SEE_LOT * 2, SEE_LOT * 3));
  assert.equal(f.asked.length, 2);
  assert.ok(Math.abs(f.kept().usd - SEE_MOST_USD) < 0.001, "what it cost is kept with the film");
  assert.ok(seeCents(261, 261) <= 60 && seeCents(0, 261) < seeCents(261, 261));
});

test("on the person's own key or not at all, on their own film, and never through the cache or another model", async () => {
  const g = await reel(3);
  await assert.rejects(runSee({ DB: g.db, MEDIA: { get: async () => null }, ANTHROPIC_API_KEY: "ours" } as never, "u1", g.id, "r", g.film, "job"), (e) => (e as Error).message === SEE_PROBLEMS.key);
  await assert.rejects(g.run(g.ask, "u2"), (e) => (e as Error).message === SEE_PROBLEMS.gone);
  const src = readFileSync(join(import.meta.dirname, "..", "src", "film-reel-see.ts"), "utf8");
  assert.ok(!src.includes("callRouted") && src.includes('if (model.provider !== "anthropic") throw new NoSee(SEE_PROBLEMS.key);'));
});

test("the page: what each shot shows, the picks for this line with their reasons, and the price before the press", async () => {
  const f = await reel(4);
  await f.run();
  const r = f.raw.prepare("SELECT * FROM film_reels").get() as Record<string, string>;
  const k = f.kept(), [a, b] = linesOf(f.film);
  const draw = (see: object) => renderReel({ projectId: f.id, at: a.at, shotS: 3, shotName: "x", reel: { id: "r", projectId: f.id, itemId: "plow", title: "The Plow", credit: "c", url: "u", licence: "Public domain (x)", key: "k", stillsKey: "s", seconds: 20, cut: false, shots: JSON.parse(r.shots), box: null, why: null, askedAt: 1 }, step: null, used: new Set(), onShot: 0, see: { can: true, running: false, step: null, stopped: null, cents: 45, seen: k.seen, usd: 0.23, said: a.said, picks: picksFor(k, a.at, a.said), lines: [a, b].map((l) => ({ at: l.at, said: l.said, picks: picksFor(k, l.at, l.said)!.length })), ...see } });
  const html = draw({});
  assert.ok(html.includes(SEE_PICKED) && html.includes("It shows what is about to go.") && html.includes("picture 2"));
  assert.ok(html.includes("About 45¢ on your Claude key. It has cost 23¢ so far."));
  assert.equal(html.split('id="shot-3"').length - 1, 1, "a shot that is picked and listed has one id");
  assert.ok(html.includes('data-find="picture 2 wide'));
  assert.ok(draw({ picks: [] }).includes(SEE_NONE));
  assert.ok(draw({ running: true, step: "looking at the shots, 1 of 4" }).includes('id="reel-wait"'));
  assert.ok(draw({ stopped: "Why." }).includes("Why."));
  const none = draw({ can: false, seen: {}, picks: null });
  assert.ok(none.includes(SEE_KEY) && !none.includes("/film/reel/see") && !none.includes('id="reel-find"'));
});
