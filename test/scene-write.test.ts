/**
 * "MAKE THIS A SCENE" (src/scene-write.ts).
 *
 * In the person's terms: a press on a section has a scene written to its
 * lines. It can only show pictures it was given and words the script says,
 * its credits are written from where the pictures came from, what it gets
 * wrong is put right or left out and said, and the one before it is kept.
 */
import { setStyle } from "../src/film-style.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { applyEdits, bare, faultsOf, leaveOut, madeSays, mendSystem, NoScene, picturesSystem, readSearches, runScene, SCENE_AGAIN, SCENE_KEY_ADD, SCENE_MAKE, SCENE_OFF, SCENE_PROBLEMS, sceneSays, sceneSystem, shapeSays, SHELF, shelfPath, withCredits, writeScene, type Ask, type Held } from "../src/scene-write.ts";
import { lineOf, readScene } from "../src/scene-read.ts";
import { OPENING_PICTURE_AT, OPENING_SAMPLE, OPENING_SCENE } from "../src/sample-scene2.ts";
import { createFilmFromScript, dropFilmScene, filmFrom, filmNow, filmScenes, getFilmPlan, openSampleScene } from "../src/film-store.ts";
import { shotsNow } from "../src/film-player.ts";
import { linesOf } from "../src/film-staged.ts";
import { renderFilm } from "../src/ui/pages/film.ts";
import { resolveFor, ANTHROPIC_BEST } from "../src/models.ts";
import { existsSync } from "node:fs";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

const LINES = ["The rocket left the pad that morning.", "Nobody at the launch had seen the Moon up close.", "Three men went to look at it for us."];
const held = (o: Partial<Held> = {}): Held => ({ lines: LINES.map((t, i) => lineOf(t, 1 + i * 6, 6 + i * 6)), dur: 20, pictures: { ...SHELF, n1: { says: "The rocket on the pad", credit: "Liftoff. NASA", nasa: "x" } }, clips: [], film: new Set(["buzz", "1969", ...LINES.join(" ").toLowerCase().replace(/\./g, "").split(" ")]), ...o });
const PHOTO = { photo: "n1", at: [[["start", 0.4], ["l1.pad", 0.6]], 0.5], close: [["start", 0.9], ["l1.end", 0.7]] };
const MOON = { kind: "body", img: "moon", x: 960, y: 480, w: [["l2.seen", 300], ["l3", 700], ["end", 760]], far: [["l2", 80], ["l2.launch", 1]], in: "l2" };
const GOOD = (): Record<string, unknown> => ({ views: [{ from: "start", view: PHOTO }, { from: "l2", fade: 2, view: { layers: [{ kind: "stars" }, MOON] } }, { from: "l3", fade: 2, view: { layers: [{ kind: "stars" }, MOON, { kind: "words", text: "Three men went to look at it", x: 180, y: 300, px: 90, in: "l3" }] } }] });
const says = (raw: unknown, h = held()): string[] => faultsOf(raw, h).map((f) => `${f.view}${f.layer ? `.${f.layer}` : ""} ${f.says}`);
const withLayer = (l: unknown): unknown => { const g = GOOD() as { views: Array<{ view: { layers: unknown[] } }> }; g.views[1].view.layers = [{ kind: "stars" }, MOON, l]; return g; };

test("a good scene has nothing wrong with it, and so has the one it is shown", () => {
  assert.deepEqual(says(GOOD()), []);
  const shots = shotsNow({ film: filmFrom(OPENING_SAMPLE.plan(), {}), rules: [], scenes: [] } as never), { lines, dur } = linesOf(shots);
  const film = new Set("marshall mcluhan nasa june 1969 a month before the landing".split(" "));
  const own = faultsOf(bare(OPENING_SCENE), { lines, dur, film, clips: ["l1"], pictures: SHELF });
  /* The hand-written one says "Marshall McLuhan writes an essay" for a line that says "he wrote": the rule it is held to is stricter than the person's own hand. */
  assert.deepEqual(own.filter((f) => f.hard).map((f) => f.says).filter((s) => !/run of words/.test(s)), []);
  for (const name of Object.keys(SHELF)) assert.ok(existsSync(new URL(`../public${shelfPath(name)}`, import.meta.url).pathname), name);
});

test("it can only put the script's own words on screen, and names and dates beside them", () => {
  const w = (o: object): string[] => says(withLayer({ kind: "words", text: "Nobody at the launch", x: 180, y: 300, px: 90, in: "l2", ...o }));
  assert.deepEqual(w({}), []);
  assert.deepEqual(w({ text: "“Nobody… had seen the Moon”" }), []);
  assert.match(w({ text: "Nobody believed it" })[0], /^2\.3 .*isn’t a run of words from the lines/);
  assert.match(w({ text: "the launch Nobody" })[0], /isn’t a run of words/, "in their order");
  assert.deepEqual(w({ who: "Buzz, 1969", lead: "He said" }), []);
  assert.match(w({ who: "Neil Armstrong" })[0], /its who says “neil”, which the script doesn’t/);
});

test("a picture it wasn't given, one used as what it isn't, a credit or a time of its own, and a cue nobody says are each found, all at once", () => {
  const g = GOOD() as { views: Array<Record<string, unknown> & { view: { layers: unknown[] } }> };
  g.views[0].credit = { text: "me", from: "start", to: "end" };
  g.views[1].view.layers = [{ kind: "body", img: "n1", x: 1, y: 1, w: 9 }, { kind: "body", img: "venus", x: 1, y: 1, w: 9 }, { ...MOON, in: "l2.saturn" }, { kind: "window", x: 1, y: 1, w: 9, h: 9, round: 0, view: { photo: "moon", at: [0, 0], close: 1 } }, { kind: "window", x: 1, y: 1, w: 9, h: 9, round: 0, clip: "l1", empty: "hello" }];
  g.views[2].from = 14 as never;
  const all = says(g);
  assert.deepEqual(all.map((s) => s.split(" ")[0]), ["1", "2.1", "2.2", "2.3", "2.4", "2.5", "3"]);
  assert.match(all[1], /whole photo: a body is a cut-out/); assert.match(all[2], /no picture “venus”/); assert.match(all[3], /doesn’t say “saturn”/); assert.match(all[4], /“moon” is a cut-out/); assert.match(all[6], /isn’t a cue/);
  assert.deepEqual(says(null).length, 1);
});

test("what plays and is poor is sent back too: a long stretch with nothing new, words off the frame, over each other or over the line being said, and a clip with no window", () => {
  const w = (o: object) => ({ kind: "words", text: "Three men went", x: 180, y: 300, px: 90, in: "l3", ...o });
  const g = (layers: unknown[], h = held()): string => { const x = GOOD() as { views: Array<{ view: { layers: unknown[] } }> }; x.views[2].view.layers = [MOON, ...layers]; return says(x, h).join("\n"); };
  assert.match(g([w({ px: 300, wide: 3000, text: LINES[2] })]), /runs off the frame/);
  assert.match(g([w({ x: 1500, y: 300, px: 90 })]), /runs off the frame/, "at the side");
  assert.match(g([w({}), w({ text: "to look at it", y: 330 })]), /are over each other/);
  assert.match(g([w({ y: 950 })]), /over the line being said/);
  assert.match(g([w({ out: "l3+0.5" })]), /too short to read/);
  assert.match(says({ views: [{ from: "start", view: { layers: [{ kind: "stars" }] } }] }).join("\n"), /nothing new happens for 20 seconds/);
  assert.match(says({ ...GOOD(), told: ["l1"] }).join("\n"), /l1 is in told and none of its words/);
  assert.match(says(GOOD(), held({ clips: ["l2"] })).join("\n"), /l2 is a clip of somebody saying it, and no window/);
});

test("a frame with nothing in it is wrong; so is a stretch with nothing to look at, and a photo gone nearer to than it has pixels for", () => {
  const win = (o: object) => ({ kind: "window", x: 960, y: 400, w: [["l2", 14], ["l2.launch", 500], ["l3", 520]], h: 300, round: 0.05, ...o });
  assert.match(says(withLayer(win({})))[0], /^2\.3 .*a frame with nothing in it/);
  assert.deepEqual(says(withLayer(win({ round: 1 }))), [], "a ring is a move");
  assert.deepEqual(says(withLayer(win({ w: [["l2", 14], ["l2.end", 2040]] }))), [], "and so is one that opens over everything");
  assert.deepEqual(says(withLayer(win({ view: PHOTO }))), []);
  const dark = (from: string): string => { const g = GOOD() as { views: Array<{ view: { layers: unknown[] } }> }; g.views[1].view.layers = [{ kind: "stars" }, { ...MOON, far: 1, in: from }]; return says(g).join(); };
  assert.match(dark("l2.moon"), /2 there is nothing to look at for \d seconds, around l2/);
  assert.doesNotMatch(dark("l2+0.5"), /nothing to look at/);
  const small = (size: [number, number], view: object = {}): string => says(GOOD(), held({ pictures: { ...SHELF, n1: { says: "x", credit: "y", size } } })).join() + JSON.stringify(view);
  assert.match(small([1000, 800]), /“n1” is gone too near to and will be soft: close 0\.7 where it is no less than 0\.86/);
  assert.match(small([640, 480]), /too small to be this big at all/);
  assert.doesNotMatch(small([2400, 1600]), /soft/);
  const inside = says(withLayer(win({ view: { photo: "n1", at: [0.5, 0.5], close: [["l2", 0.5], ["l3", 0.6]] } })), held({ pictures: { ...SHELF, n1: { says: "x", credit: "y", size: [1000, 800] } } })).filter((x) => x.startsWith("2"));
  assert.deepEqual(inside, [], "in a small window it can be gone nearer to");
  assert.match(shapeSays([1000, 1250]), /takes in all its width and 45% of its height; close no less than 0\.86/);
});

test("it is held to a slow film: nothing opens, closes or closes in fast, a view is on long enough to look at, and the same move or a hard cut isn't made twice", () => {
  const g = (fn: (v: Array<Record<string, unknown> & { view: Record<string, unknown> & { layers?: unknown[] } }>) => void): string => { const x = structuredClone(GOOD()) as { views: never[] }; fn(x.views as never); return says(x).join("\n"); };
  const win = (w: unknown) => ({ kind: "window", x: 960, y: 400, w, h: 300, round: 0.05, view: PHOTO });
  assert.match(g((v) => { v[0].view.close = [["start", 0.9], ["l1.end", 0.45]]; }), /1 the camera closes in on “n1” too fast/);
  assert.match(g((v) => v[1].view.layers!.push(win([["l2", 14], ["l2+1.5", 900]]))), /2 a frame opens in 1\.5 seconds/);
  assert.match(g((v) => v[1].view.layers!.push(win([["l2", 900], ["l2+1.5", 14]]))), /2 a frame closes in 1\.5 seconds/);
  assert.doesNotMatch(g((v) => v[1].view.layers!.push(win([["l2", 14], ["l2.end", 900]]))), /frame/);
  assert.match(g((v) => { v[1].view.layers!.push(win([["l2", 14], ["l2.end", 900]])); v[2].view.layers!.push(win([["l3", 14], ["l3.end", 900]])); }), /grows out of a point 2 times/);
  assert.match(g((v) => { delete v[1].fade; delete v[2].fade; }), /2 views cut in hard/);
  assert.doesNotMatch(g((v) => { delete v[2].fade; }), /cut in hard/, "one may");
  assert.match(g((v) => { v[1].from = "l3-1"; }), /2 it is on for only 1\.0 seconds/);
  assert.match(says({ views: [{ from: "start", view: PHOTO }, { from: "l2", fade: 9, view: PHOTO }] })[0], /comes up over 0 to 5 seconds/);
});

test("it is shown the photographs it is offered, by name, and one that can't be had is known by its words", async () => {
  const seen: string[][] = [], find = async () => [{ id: "a", title: "A", credit: "NASA", thumb: "t/a", size: [2000, 1500] as [number, number] }, { id: "b", title: "B", credit: "NASA", thumb: "t/b" }];
  const ask: Ask = async (what, _s, user, images) => { if (what === "scene") { seen.push((images ?? []).map((i) => i.name)); assert.match(user, /n1 \(photo, at close 1/); assert.match(user, /n2 \(photo\): B/); } return asks({ scene: GOOD() })(what, _s, user); };
  await writeScene(ask, q, held(), { ...SHELF }, find, undefined, async (p) => (p.thumb === "t/a" ? { mime: "image/jpeg", base64: "AA" } : Promise.reject(new Error("gone"))));
  assert.deepEqual(seen, [["n1"]]);
  const llm = readFileSync(new URL("../src/llm.ts", import.meta.url).pathname, "utf8");
  assert.ok(llm.includes('{ type: "image", source: { type: "base64", media_type: p.mime, data: p.base64 } }') && llm.includes("{ type: \"text\", text: `${p.name}:` }"));
});

test("edits go where they say, counted as the list was; what still can't play is left out, and a scene with nothing left is none", () => {
  const raw = { told: ["l1"], views: ["a", "b", "c"].map((n) => ({ from: "start", n, view: { layers: [1, 2, 3].map((k) => n + k) } })) };
  const out = applyEdits(raw, { edits: [{ view: 1, layer: 1, now: null }, { view: 1, layer: 3, now: "new" }, { view: 2, now: null }, { after: 3, now: { from: "end", n: "d" } }, { told: [] }, "junk", { view: 9, now: null }] }) as { told?: unknown; views: Array<{ n: string; view?: { layers: string[] } }> };
  assert.deepEqual(out.views.map((v) => v.n), ["a", "c", "d"]);
  assert.deepEqual([out.views[0].view!.layers, out.told], [["a2", "new"], undefined]);
  const bad = withLayer({ kind: "body", img: "venus", x: 1, y: 1, w: 9 }), kept = leaveOut(bad, held());
  assert.deepEqual([says(kept.scene), kept.out.length], [[], 1]);
  assert.equal(leaveOut({ views: [{ from: "nowhere", view: PHOTO }] }, held()).scene, null);
  assert.equal(leaveOut(GOOD(), held({ clips: ["l2"] })).scene, null, "a clip that has to be there isn't something to leave out");
  assert.deepEqual(says(leaveOut({ ...GOOD(), told: ["l9"] }, held()).scene), []);
});

test("credits are written from where each picture came from, once while the same picture stays", () => {
  const g = GOOD() as { views: unknown[] }; g.views.splice(1, 0, { from: "l1.pad", fade: 1, view: PHOTO });
  const v = (withCredits(g, held().pictures).views as Array<{ credit?: unknown }>).map((x) => x.credit);
  assert.deepEqual(v, [{ text: "Liftoff. NASA", from: "start", to: "l1.pad" }, undefined, undefined, undefined]);
  readScene(withCredits(GOOD(), held().pictures), held().lines, 20, new Set(Object.keys(held().pictures)));
  assert.deepEqual(bare(withCredits(GOOD(), held().pictures)), GOOD(), "and are taken off again before it is shown to a model");
});

const answer = (o: unknown): unknown => ({ content: [{ type: "text", text: JSON.stringify(o) }] });
const asks = (o: { scene: unknown; mend?: unknown; searches?: string[] }, log: string[] = []): Ask => async (what, _s, user) => { log.push(`${what}:${user}`); return answer(what === "pictures" ? { searches: o.searches ?? ["rocket pad"] } : what === "scene" ? o.scene : (o.mend ?? { edits: [] })); };
const q = { title: "Liftoff", claim: "They went.", lines: held().lines, dur: 20, clips: [] };

test("it is asked once, and once more only when something is wrong, with every fault; a mend that makes it worse isn't taken", async () => {
  const find = async () => [{ id: "as11", title: "Apollo 11 on the pad", description: "1969", credit: "NASA/KSC" }];
  let log: string[] = [];
  let w = await writeScene(asks({ scene: GOOD(), searches: ["rocket pad", "Apollo launch"] }, log), q, held(), { ...SHELF }, find);
  assert.deepEqual([log.map((x) => x.split(":")[0]), w.out, Object.keys(w.pictures).sort()], [["pictures", "scene"], [], ["moon", "n1"]]);
  assert.ok(!log[1].includes("n2 (photo)"), "found by two searches, it is offered once");
  assert.match(log[1], /n1 \(photo\): Apollo 11 on the pad\. 1969/);
  assert.deepEqual([w.pictures.n1.credit, w.pictures.n1.nasa], ["Apollo 11 on the pad. NASA/KSC", "as11"]);
  log = [];
  const bad = withLayer({ kind: "body", img: "venus", x: 1, y: 1, w: 9 });
  w = await writeScene(asks({ scene: bad, mend: { edits: [{ view: 2, layer: 3, now: null }] } }, log), q, held(), { ...SHELF }, find);
  assert.deepEqual([log.map((x) => x.split(":")[0]), w.out, says(w.scene, held())], [["pictures", "scene", "mend"], [], []]);
  assert.match(log[2], /WHAT IS WRONG:\n- view 2, layer 3: .*venus/);
  w = await writeScene(asks({ scene: bad, mend: { edits: [{ view: 1, now: 7 }, { view: 3, now: 7 }] } }), q, held(), { ...SHELF }, find);
  assert.deepEqual([w.views, w.out.length], [3, 1]);
  await assert.rejects(writeScene(asks({ scene: "sorry" }), q, held(), { ...SHELF }, find), (e: Error) => e instanceof NoScene && e.message === SCENE_PROBLEMS.nothing);
  assert.deepEqual(readSearches(answer({ searches: ["a", "a", 3, " ", "b"] })), ["a", "b"]);
});

const fresh = () => { const raw = new DatabaseSync(":memory:"); schema(raw); return { raw, db: fakeD1(raw) as unknown as D1Database }; };
const NASA = { collection: { items: [{ data: [{ nasa_id: "as11", title: "Apollo 11 on the pad", media_type: "image", description: "The rocket", date_created: "1969-07-16T00:00:00Z" }], links: [{ href: "https://images-assets.nasa.gov/image/as11/as11~thumb.jpg", rel: "preview", render: "image" }, { href: "https://images-assets.nasa.gov/image/as11/as11~large.jpg", render: "image", width: 1900, size: 9 }] }] } };
const get = (async (u: string) => (/images-api/.test(u) ? new Response(JSON.stringify(NASA), { headers: { "content-type": "application/json" } }) : new Response(new Uint8Array([1, 2]), { headers: { "content-type": "image/jpeg" } }))) as unknown as typeof fetch;

test("ACCEPTANCE: a press makes the section play as a scene, its picture copied in and credited; made again it is shown what is there and what to change; taken off, the section is its shots, and every one is kept", async () => {
  const { raw, db } = fresh(), files = new Map<string, unknown>(), env = { DB: db, MEDIA: { put: async (k: string, _v: unknown, o: unknown) => void files.set(k, o) } } as never;
  const id = await createFilmFromScript(db, "u1", { title: "Liftoff", script: LINES.join(" ") });
  const plan = (await getFilmPlan(db, id))!, sec = plan.sections[0].id;
  const line = linesOf(shotsNow(await filmNow(db, id, plan))).lines.map((l) => l.text), cue = (word: string): string => `l${line.findIndex((t) => t.includes(word)) + 1}.${word}`;
  const photo = { photo: "n1", at: [[["start", 0.4], ["end", 0.6]], 0.5], close: 0.7 };
  const scene = { views: [{ from: "start", view: photo }, { from: cue("Moon"), view: { layers: [{ kind: "stars" }, { kind: "body", img: "moon", x: 960, y: 480, w: 600 }] } }] };
  raw.prepare("INSERT INTO model_calls (id, user_id, job_id, work, model, provider, paid_by, tokens_in, tokens_out, cache_read, cache_write, unit_prices, cost_usd, at) VALUES ('c1','u1','j1','x','m','anthropic','user',1,1,0,0,'{}',0.314,1)").run();
  const said = await runScene(env, "u1", id, sec, "", "j1", undefined, get, asks({ scene }));
  assert.match(said, /^“.*” is a scene now: 2 views, with 1 picture from the archives\. It cost 31¢ on your Claude key\. Play it, and say what should change\.$/);
  const now = await filmNow(db, id, plan), shot = shotsNow(now)[0], one = now.scenes[0];
  assert.ok(shot.stage, shot.label);
  assert.equal(shot.stage!.scene.views[0].credit!.text, "Apollo 11 on the pad. NASA");
  const key = one.pictures.n1.replace("/media/", "");
  assert.match(key, new RegExp(`^u/u1/films/${id}/scene/[0-9A-Z]+\\.jpg$`));
  assert.deepEqual([[...files], one.pictures.moon, one.about], [[[key, { httpMetadata: { contentType: "image/jpeg" } }]], shelfPath("moon"), { n1: { says: "Apollo 11 on the pad. 1969. The rocket", credit: "Apollo 11 on the pad. NASA", nasa: "as11", thumb: "https://images-assets.nasa.gov/image/as11/as11~thumb.jpg" } }]);
  const log: string[] = [];
  /* The film's style (src/film-style.ts), kept since the first was made: the next one is made to it, in the person's own words. */
  assert.ok(await setStyle(db, id, "Slow and dark, like the opening of Dune"));
  await runScene(env, "u1", id, sec, "More of the Moon", "", undefined, get, asks({ scene }, log));
  assert.match(log[1], /THE FILM'S STYLE, in the words of the person making it\.[^\n]*: Slow and dark, like the opening of Dune\n/);
  assert.match(log[1], /THE SCENE AS IT IS:\n\{"views"/); assert.match(log[1], /WHAT THE PERSON WANTS DIFFERENT: More of the Moon/);
  assert.ok(!log[1].includes('"credit"') && log[1].includes("n1 (photo): Apollo 11 on the pad"));
  assert.equal(files.size, 1, "a picture it has isn't copied in twice");
  assert.equal(await dropFilmScene(db, id, sec), 2);
  assert.deepEqual([(await filmScenes(db, id)).length, raw.prepare("SELECT COUNT(*) AS n FROM film_scenes").get()!.n], [0, 2]);
  assert.ok(!shotsNow(await filmNow(db, id, plan))[0].stage);
  await assert.rejects(runScene(env, "u1", id, "nope", "", "", undefined, get, asks({ scene })), /isn’t in the film/);
});

test("the page offers it with what it costs, on a Claude key; says the step while it is made and why it wasn't; and the route makes one at a time", async () => {
  const { db } = fresh(), id = await openSampleScene(db, "u1"), plan = (await getFilmPlan(db, id))!, n = await filmNow(db, id, plan);
  const NO = { running: false, step: null, pct: 0, failed: null, since: null };
  const html = (o: { can?: boolean; job?: object; scenes?: unknown[] }): string => renderFilm({ projectId: id, title: "t", plan, rules: n.rules, scenes: o.scenes ?? [], sceneMaking: { can: o.can ?? true, job: { ...NO, ...(o.job ?? {}) } } } as never);
  assert.ok(html({}).includes(SCENE_MAKE) && html({}).includes(sceneSays()) && /about \d+¢ on your Claude key/.test(sceneSays()) && !html({}).includes(SCENE_OFF));
  assert.ok(html({ can: false }).includes(SCENE_KEY_ADD) && !html({ can: false }).includes(SCENE_MAKE));
  const has = html({ scenes: n.scenes });
  assert.ok(has.includes(SCENE_AGAIN) && has.includes(SCENE_OFF) && has.includes('name="note"') && !has.includes(SCENE_MAKE));
  assert.ok(html({ job: { running: true, step: "Writing the scene" } }).includes("Writing the scene") && !html({ job: { running: true, step: "x" } }).includes(SCENE_MAKE));
  assert.ok(html({ job: { failed: "The key has no credit." } }).includes("The key has no credit."));
  const src = readFileSync(new URL("../src/index.ts", import.meta.url).pathname, "utf8"), route = src.slice(src.indexOf('app.post("/p/:id/film/scene"'), src.indexOf('app.post("/p/:id/film/talk"'));
  assert.ok(route.includes("const user = await requireUser(c);") && route.includes('else if ((await ownKey(c.env, user.id)) && !(await sceneJob(c.env.DB, project.id)).running)'));
  assert.deepEqual([resolveFor("scene", { OWN_ANTHROPIC_KEY: "k" }).id, resolveFor("scene", { OWN_ANTHROPIC_KEY: "k" }).effort], [ANTHROPIC_BEST, "medium"]);
  assert.ok(sceneSystem().includes('"told"') && !sceneSystem().includes('"credit"') && !/"empty"/.test(sceneSystem()) && mendSystem().includes("edits") && picturesSystem().includes("searches"));
  assert.equal(madeSays({ title: "A", views: 1, found: 0, out: 1, usd: null, again: true }), "“A” has a new scene: 1 view. 1 thing in it couldn’t play and was left out. Play it, and say what should change.");
  assert.ok(OPENING_PICTURE_AT.moon);
});
