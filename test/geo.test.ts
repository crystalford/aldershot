/**
 * REAL MAPS (src/geo.ts, src/geo-places.ts, decision 202): true shapes at true
 * sizes, places where they are, and nothing drawn that couldn't be found. A
 * stand-in answers for Wikipedia.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { connectServer } from "../src/connect-tools.ts";
import { COUNTRIES, INSIDE } from "../src/geo-data.ts";
import { areaCalled, equalEarth, kmOf, lambert, mapLines, pinsOf, ringsOf, sizeLines, withGeo } from "../src/geo.ts";
import { mapReads, mapSaid, mapWhy, NO_MAP, NO_SIZE, notOnMap, placed, whereIs } from "../src/geo-places.ts";
import { mapsToDraw, runFilmDraw, filmDrawings, rewordDrawing, startDrawings } from "../src/film-drawings.ts";
import { filmNow, getFilmPlan } from "../src/film-store.ts";
import { pictureLints } from "../src/film-picture-lints.ts";
import { shotsNow } from "../src/film-player.ts";
import { drawingSvg, parseDrawing, type Drawing } from "../src/sketch.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

type P = [number, number];
const size = (r: P[]): number => { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j][0] * r[i][1] - r[i][0] * r[j][1]; return a / 2; };
/* A shape's area once it is projected, holes taken off: the first ring's way round is the outside's. */
const km2 = (name: string, f: (p: P) => P): number => { const rs = ringsOf(areaCalled(name)!.outline).map((r) => size(r.map(f))), way = Math.sign(rs[0]); return rs.reduce((n, a) => n + a * way, 0); };
const atlas = (w: object): Drawing => parseDrawing({ design: "atlas", words: w }), scale = (w: object): Drawing => parseDrawing({ design: "scale", words: w });

test("a place is drawn the size it is, on both projections", () => {
  for (const [n, lon, lat] of [["Texas", -99, 31], ["Ontario", -86, 50], ["Greenland", -41, 74], ["Brazil", -53, -11]] as const) {
    const real = areaCalled(n)!.km2, near = km2(n, lambert(lon, lat));
    assert.ok(Math.abs(near / real - 1) < 0.04, `${n}: ${Math.round(near)} of ${real}`);
    if (n !== "Greenland") assert.ok(Math.abs(km2(n, equalEarth) / real - 1) < 0.04, `${n} on the world`);
  }
  /* The real figures, to a few percent: Texas 695,000, Brazil 8.5 million, Ontario 1.08 million with its lakes and 990,000 without. */
  assert.ok(Math.abs(areaCalled("Texas")!.km2 / 690_000 - 1) < 0.03); assert.ok(Math.abs(areaCalled("Brazil")!.km2 / 8_510_000 - 1) < 0.02);
  assert.equal(INSIDE.filter((x) => x[0].startsWith("US:")).length, 51); assert.equal(INSIDE.filter((x) => x[0].startsWith("CA:")).length, 13); assert.ok(COUNTRIES.length > 190);
});

test("called what people call them, and Georgia is a country unless it is said to be the state", () => {
  for (const [said, name, inside] of [["USA", "United States"], ["the UK", "United Kingdom"], ["Ivory Coast", "Côte d'Ivoire"], ["Georgia", "Georgia", undefined], ["Georgia, USA", "Georgia", "US"], ["Ontario, Canada", "Ontario", "CA"], ["quebec", "Quebec", "CA"], ["State of New York", "New York", "US"]] as Array<[string, string, string?]>) {
    const a = areaCalled(said); assert.equal(a?.name, name, said); assert.equal(a?.in, inside, said);
  }
  for (const no of ["Atlantis", "", "Ontario, France", "Paris"]) assert.equal(areaCalled(no), null, no);
});

test("areas are read in the units people use", () => {
  const near = (t: string, n: number) => assert.ok(Math.abs(kmOf(t)! / n - 1) < 0.001, t);
  near("5 million acres", 20_234.3); near("8,722 square miles", 22_590); near("2.5 million hectares", 25_000); near("300 sq km", 300); near("1 km²", 1);
  for (const no of ["5 million", "acres", "0 acres", "5 miles"]) assert.equal(kmOf(no), null, no);
});

test("pins are where the places are, and what is filled in and pinned is on the frame", () => {
  const m = mapLines({ lit: "Oklahoma\nKansas", places: "Boise City, Oklahoma = 36.73, -102.51\nNew York City = 40.71, -74\nNowhere" })!;
  assert.deepEqual(m.pin.map((p) => p.n), ["Boise City", "New York City"]); assert.deepEqual(m.lit.map((l) => l.n), ["Oklahoma", "Kansas"]);
  const [b, n] = m.pin; assert.ok(n.x > b.x + 300 && n.y < b.y, "New York is east and north of it");
  const ok = m.lit[0], ks = m.lit[1]; assert.ok(ks.y < ok.y && b.x < ok.x, "Kansas is over Oklahoma, and Boise City at its west end");
  for (const p of [...m.pin, ...m.lit]) assert.ok(p.x > 40 && p.x < 920 && p.y > 40 && p.y < 480, p.n);
  /* France is France, without half the Atlantic for Guiana; and a map of the world has its edge in the Pacific. */
  assert.ok(mapLines({ lit: "France" })!.lit[0].w > 200);
  const w = mapLines({ places: "London = 51.5, -0.1\nSydney = -33.9, 151.2" })!; assert.ok(w.pin[1].x > w.pin[0].x + 200 && w.pin[1].y > w.pin[0].y + 100);
  assert.equal(mapLines({ lit: "Atlantis", places: "Nowhere" }), null);
  assert.deepEqual(pinsOf("A = 91, 0\nB = 1, 2\nC = x"), [{ name: "A", at: null }, { name: "B", at: [2, 1] }, { name: "C", at: null }]);
  assert.ok(JSON.stringify(mapLines({ lit: "Canada" })).length < 110_000, "what a page is sent stays small");
});

test("two sizes are at one scale, whichever is larger", () => {
  const s = sizeLines({ a: "5 million acres", b: "New Jersey" })!, side = Math.sqrt(kmOf("5 million acres")!);
  assert.ok(Math.abs(s.a.w - s.a.h) < 0.2, "an area is a square");
  /* New Jersey is 268 km from top to bottom. */
  assert.ok(Math.abs(s.b.h / s.a.h - 268 / side) < 0.05, `${s.b.h / s.a.h}`);
  const t = sizeLines({ a: "New Jersey", b: "Texas" })!; assert.ok(t.b.h > t.a.h * 3 && t.b.h <= 300.1);
  assert.equal(sizeLines({ a: "a lot", b: "Texas" }), null);
});

const WIKI: Record<string, { lat: number; lon: number; globe?: string }> = { "Boise City, Oklahoma": { lat: 36.7295, lon: -102.5131 }, "New York City": { lat: 40.7128, lon: -74.006 }, Paris: { lat: 48.8567, lon: 2.3522 }, Tycho: { lat: -43.3, lon: -11.4, globe: "moon" } };
const wiki = (asked: string[] = []) => (async (u: string) => { const t = new URL(u).searchParams.get("titles")!; asked.push(t); const c = WIKI[t]; return new Response(JSON.stringify({ query: { pages: [{ title: t, ...(c ? { coordinates: [{ ...c, globe: c.globe ?? "earth" }] } : {}) }] } })); }) as unknown as typeof fetch;

test("a place is looked up, has to be where it was said to be, and is never guessed", async () => {
  assert.deepEqual(await whereIs("Boise City, Oklahoma", wiki()), [-102.513, 36.73]);
  const asked: string[] = []; assert.deepEqual(await whereIs("New York", wiki(asked)), [-74.006, 40.713]); assert.deepEqual(asked, ["New York City"]);
  assert.equal(await whereIs("Paris, Texas", wiki()), null, "the one in France isn't in Texas"); assert.deepEqual(await whereIs("Paris, France", wiki()), [2.352, 48.857]);
  assert.equal(await whereIs("Tycho", wiki()), null, "nor is a crater on the moon"); assert.equal(await whereIs("X", (async () => { throw new Error("down"); }) as never), null);
  const d = await placed(atlas({ lit: "Oklahoma\nAtlantis", places: "Boise City, Oklahoma\nNowhere\nHere = 10, 20" }), wiki());
  assert.equal(d.words.places, "Boise City, Oklahoma = 36.73, -102.513\nNowhere\nHere = 10, 20"); assert.deepEqual(notOnMap(d), ["Atlantis", "Nowhere"]);
  assert.equal(mapWhy(d), null); assert.equal(mapWhy(atlas({ places: "Nowhere" })), NO_MAP); assert.equal(mapWhy(scale({ a: "x", b: "Texas" })), NO_SIZE);
});

test("a map written outright is drawn with no model asked; one described is Sketch's", () => {
  assert.deepEqual(mapSaid("Map: fill Oklahoma; Kansas | places Boise City, Oklahoma; New York City | join | caption May 1934"), { design: "atlas", words: { lit: "Oklahoma\nKansas", places: "Boise City, Oklahoma\nNew York City", joined: "yes", caption: "May 1934" } });
  assert.deepEqual(mapSaid("Map: size 5 million acres | of grass plowed | New Jersey"), { design: "scale", words: { a: "5 million acres", aLabel: "grass plowed", b: "New Jersey", caption: "" } });
  assert.deepEqual(mapSaid("Map: size Texas | France | caption Same scale")?.words, { a: "Texas", aLabel: "", b: "France", caption: "Same scale" });
  assert.equal(mapReads("Map: fill Oklahoma; Kansas | places Boise City, Oklahoma; New York City | join"), "A map with Oklahoma and Kansas filled in, and Boise City and New York City pinned and joined"); assert.equal(mapReads("Map: size 5 million acres | of grass plowed | New Jersey"), "5 million acres of grass plowed, laid over New Jersey at the same scale"); assert.equal(mapReads("A barn"), "A barn");
  for (const no of ["The dust leaving the plains", "fill a glass with water", "Map: places", "Map: size 5 acres", "Map: fill Texas | in red", "Map: of the plains"]) assert.equal(mapSaid(no), null, no);
});

test("from a script to the film: found, drawn, on the shot, and found again when a place is changed", async () => {
  const raw = new DatabaseSync(":memory:"); realSchema(raw); raw.exec("PRAGMA foreign_keys = OFF");
  const db = fakeD1(raw) as unknown as D1Database; raw.prepare("INSERT INTO v2_users (id, email, plan, is_owner, created_at) VALUES ('ann', 'ann@example.invalid', 'studio', 0, 1)").run();
  const r = await connectServer(db, "ann", "grant", "https://aldershot.io", null, null, undefined, async () => {}).call("start_film", { title: "F", script: "# One\n\nThe dust reached New York.\n[map: fill Oklahoma | places Boise City, Oklahoma; New York City | join]\n\nIt filled up.\n[draw: fill a glass | with water]\n\nNobody knows where it was.\n[map: places Nowhere]" } as never), id = /\/p\/([^/]+)\/film/.exec((r.content as Array<{ text: string }>)[0].text)![1];
  const now = async () => filmNow(db, id, (await getFilmPlan(db, id))!), f = (await now()).film, refs = mapsToDraw(f, []), ids = await startDrawings(db, id, refs, 5), find = (d: Drawing) => placed(d, wiki());
  const never = async () => { throw new Error("a model was asked"); };
  const out = await runFilmDraw({ DB: db } as never, "ann", id, ids, f, never as never, undefined, undefined, find); assert.deepEqual([out.drawn, out.failed], [1, 1]);
  const [a, b] = await filmDrawings(db, id); assert.equal(a.drawing?.design, "atlas"); assert.match(a.drawing!.words.places, /New York City = 40\.713, -74\.006/); assert.equal(b.state, "failed"); assert.equal(b.why, NO_MAP);
  assert.deepEqual(refs.map((x) => x.i), [0, 2]); assert.equal(mapsToDraw(f, await filmDrawings(db, id)).length, 0, "tried once each");
  const shot = shotsNow(await now()).find((s) => s.drawing?.design === "atlas")!; assert.ok(JSON.parse(shot.drawing!.words._geo).pin.length === 2, "the player is handed the map laid out");
  assert.doesNotMatch(JSON.stringify(pictureLints(shotsNow(await now()))), /\d{3,} characters/, "its lines aren't words to read");
  const said = await rewordDrawing(db, id, refs[0], a.id, { places: "Paris, France" }, 9, find); assert.ok(said && said !== "same"); assert.match((await filmDrawings(db, id)).at(-1)!.drawing!.words.places, /^Paris, France = 48\.857, 2\.352$/);
  const svg = drawingSvg(a.drawing!, 8, 9); assert.ok(svg.includes(">Boise City<") && svg.includes(">New York City<") && !svg.includes("NaN")); assert.equal(withGeo(a.drawing!).words.lit, "Oklahoma"); assert.equal(a.drawing!.words._geo, undefined, "and what is kept is only the words");
});
