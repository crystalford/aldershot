/**
 * A NAME KEPT OUT OF A FILM (decision 166).
 *
 * Acceptance in the person's terms: I give a name once. Every time it is said
 * in a clip, and every time it is on the screen, is listed for me. Nothing is
 * touched until I say yes. A yes bleeps it, or covers it for as long as it is
 * there, in the player and in the export, and still does when the clip moves.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
// @ts-expect-error The encoder's own file, plain JavaScript.
import { namesOn, near, wordIs, wordsOf } from "../container/names.mjs";
import { shotCues } from "../src/film-captions.ts";
import { addFilmClip } from "../src/film-clips.ts";
import { filmChecks } from "../src/film-export.ts";
import { COVER_GREY, markSvg } from "../src/film-mark.ts";
import { addName, answerNames, askNames, dropName, nameRows, namesAgain, namesOut, namesToLook, namesWaiting, readHeard, runFilmNames, type AskNamesOf } from "../src/film-names-store.ts";
import { joined, namesWritten, NAME_OUT, readName, saidHits, saysName, seenHits, withoutNames, type NamesHeard } from "../src/film-names.ts";
import { shotsNow } from "../src/film-player.ts";
import { filmRenderPlan } from "../src/film-render.ts";
import { wantedOf } from "../src/home-fetch.ts";
import { createFilmFromScript, filmNow, getFilmPlan } from "../src/film-store.ts";
import type { JobMessage } from "../src/queue.ts";
import { renderNames } from "../src/ui/pages/film-names.ts";
import { copyFilm } from "../src/film-versions.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

const url = (k: string) => `https://www.youtube.com/watch?v=${k.padEnd(11, "0")}`;
const heard = (o: Partial<NamesHeard> = {}): NamesHeard => ({ frames: 20, tall: 0.5625, fps: 2, seen: [], said: [], ...o });
/** He is heard for ten seconds from 0:05 of his video; she isn't, over a line of the narrator's. */
const SCRIPT = `# One\n\n"I told Janice she could go home, and that was the last anybody heard of it."\n[clip: Him | ${url("him")} | 0:05-0:15 | A | free | own sound | exact]\n\nNobody said a word to him about it after that day, and nobody has since.\n[clip: Her | ${url("her")} | 0:30-0:38 | B | free]`;
async function film(script = SCRIPT) {
  const raw = new DatabaseSync(":memory:"); realSchema(raw); raw.exec("PRAGMA foreign_keys = OFF");
  raw.exec("INSERT INTO v2_users (id, email, created_at) VALUES ('u1', 'a@b.c', 0)");
  const db = fakeD1(raw) as unknown as D1Database, id = await createFilmFromScript(db, "u1", { title: "One", script }), now = async (of = id) => filmNow(db, of, (await getFilmPlan(db, of))!), n = await now();
  for (const w of wantedOf(n.film, n.finds, n.clips)) {
    await addFilmClip(db, { projectId: id, ref: w.ref, key: `${/v=([a-z]+)/.exec(w.find.url)![1]}.mp4`, mime: "video/mp4", durMs: 60_000, startMs: w.find.startS * 1000, stock: { credit: "x", url: w.find.url, licence: "free", note: "" }, ...(w.find.look ? { look: w.find.look } : {}) } as never);
    if (w.spoken) raw.prepare("UPDATE film_clips SET own_sound = 1 WHERE project_id = ? AND section = ? AND block = ?").run(id, w.ref.section, w.ref.i);
  }
  const sent: JobMessage[] = [];
  return { raw, db, id, now, sent, shots: async (of = id) => shotsNow(await now(of)), ask: async () => askNames(db, async (m) => { sent.push(m); }, "u1", id, await now(), Date.now() + sent.length * 9e6), look: (m: AskNamesOf) => runFilmNames({ DB: db }, "u1", id, m) };
}

test("a name is one person and every way they are called", () => {
  assert.deepEqual(readName(" Janice,  Jan , janice, x, Janice  Weir "), { name: "Janice", ways: ["Janice", "Jan", "Janice Weir"] });
  assert.equal(readName(" , !! , a"), null);
  const n = [readName("Jan, Janice Weir, O'Neil")!];
  assert.equal(withoutNames("Jan said January was Jan's. JANICE  WEIR, O’Neil's friend, met janitors and a trojan.", n), `${NAME_OUT} said January was ${NAME_OUT}'s. ${NAME_OUT}, ${NAME_OUT}'s friend, met janitors and a trojan.`);
  assert.ok(!saysName("In January", n) && saysName("(Jan)", n));
});

test("words off a screen: a name in a longer name, one letter misread, two words on one line; and short ones only as they are", () => {
  assert.deepEqual([wordIs("janice_w:", "Janice"), wordIs("@JANICE!!", "Janice"), wordIs("Jan1ce", "Janice"), wordIs("Janlce", "Janice"), wordIs("Janke", "Janice"), wordIs("and", "Ann"), wordIs("Anna", "Ann"), wordIs("Ann:", "Ann"), wordIs("Banice", "Janice")], [1, 1, 1, 1, 0, 0, 0, 1, 0.6]);
  assert.ok(near("abc", "abd") && near("abc", "ab") && near("bc", "abc") && !near("abc", "bca"));
  const w = (t: string, line: string, x: number) => ({ t, line, box: [x, 0.1, x + 0.05, 0.13] });
  const got = namesOn([w("Betty", "1", 0.1), w("Lou", "1", 0.16), w("Betty", "1", 0.3), w("Lou", "2", 0.1), w("bettylou99", "3", 0.5)], ["Betty Lou"]);
  assert.deepEqual(got.map((g: { box: number[]; text: string }) => [g.text, g.box[0], Math.round(g.box[2] * 100) / 100]), [["Betty Lou", 0.1, 0.21], ["bettylou99", 0.5, 0.55]]);
  const tsv = "level\n5\t1\t1\t1\t2\t1\t192\t108\t96\t54\t91.2\tJanice\n5\t1\t1\t1\t2\t2\t300\t108\t96\t54\t3\tnoise\n4\t1\t1\t1\t2\t0\t0\t0\t9\t9\t-1\t";
  assert.deepEqual(wordsOf(tsv, 1920, 1080), [{ t: "Janice", line: "1.1.1.2", box: [0.1, 0.1, 0.15, 0.15] }]);
});

test("what is heard: two spellings of one moment are one; a short name has to be nearly certain, and one that isn't very sure says so", () => {
  const asked = [{ name: "Janice", way: "Janice" }, { name: "Janice", way: "Jan" }, { name: "Ann", way: "Ann" }];
  const hits = saidHits([{ n: 0, from: 5, till: 5.5, cost: 0.5 }, { n: 1, from: 4.95, till: 5.2, cost: 0.1 }, { n: 0, from: 9, till: 9.4, cost: 0.8 }, { n: 2, from: 12, till: 12.2, cost: 0.5 }, { n: 2, from: 14, till: 14.2, cost: 0.1 }, { n: 7, from: 1, till: 2, cost: 0 }], asked);
  assert.deepEqual(hits.map((h) => [h.name, h.from, h.till, h.unsure]), [["Janice", 4.95, 5.5, false], ["Janice", 9, 9.4, true], ["Ann", 14, 14.2, false]]);
  assert.deepEqual(joined([[3, 4], [1, 2], [1.9, 2.5]]), [[1, 2.5], [3, 4]]);
});

test("ACCEPTANCE: what is shown is covered from before it was seen to after, and while it moves there is no gap", () => {
  const asked = [{ name: "Janice", way: "Janice" }], see = (at: number, y: number, text = "janice_w:") => ({ at, n: 0, box: [0.7, y, 0.8, y + 0.02] as [number, number, number, number], text, sure: 1 });
  /* A chat: still for a second and a half, up a line, still again; not read once in the middle; and ten seconds later, again. */
  const hits = seenHits({ tall: 0.5625, fps: 2, seen: [see(1, 0.8), see(1.5, 0.8), see(2, 0.8), see(2.5, 0.76), see(3.5, 0.76), see(14, 0.5)] }, asked, 0, 20);
  assert.equal(hits.length, 2, "ten seconds out of sight is another time");
  const on = (t: number, y: number): boolean => hits.some((h) => h.at!.some(([a, b, l, top, r, m]) => t >= a && t < b && l <= 0.7001 && r >= 0.7999 && top <= y + 1e-4 && m >= y + 0.0199));
  for (let t = 0.51; t < 2; t += 0.01) assert.ok(on(t, 0.8), `covered where it was at ${t.toFixed(2)}`);
  for (let t = 2.51; t < 3.99; t += 0.01) assert.ok(on(t, 0.76), `covered where it went at ${t.toFixed(2)}`);
  /* Between the two looks it was somewhere on the way, and all of the way is covered. */
  for (const y of [0.8, 0.78, 0.76]) assert.ok(on(2.25, y));
  assert.ok(!on(5, 0.76) && !on(0.2, 0.8));
  assert.deepEqual([hits[0].text, hits[0].unsure, hits[1].from], ["janice_w:", false, 13.5]);
  /* Not read for a second and a half while it went up three lines: covered all the way. */
  const missed = seenHits({ tall: 0.5625, fps: 2, seen: [see(4, 0.88), see(4.5, 0.88), see(6, 0.8, "JANlCE_W")] }, asked, 0, 20)[0].at!;
  for (const [t, y] of [[4.9, 0.88], [5.2, 0.84], [5.7, 0.84], [5.9, 0.8]]) assert.ok(missed.some(([a, b, , top, , m]) => t >= a && t < b && top <= y + 1e-4 && m >= y + 0.0199), `at ${t}`);
  /* The same name on six lines that all go up one: each is covered on its own way, and nothing else on the screen is. */
  const lines = seenHits({ tall: 0.5625, fps: 2, seen: [0, 1, 2, 3, 4, 5].flatMap((k) => [see(1, 0.5 + k * 0.04), see(1.5, 0.68 - k * 0.04)]) }, asked, 0, 20)[0].at!;
  assert.ok(lines.every(([, , , t, , b]) => b - t <= 0.0601), "no bar taller than the way it went");
  assert.equal(seenHits({ tall: 0.5625, fps: 2, seen: [{ ...see(1, 0.8), sure: 0.6 }] }, asked, 0, 20)[0].unsure, true);
  assert.equal(seenHits({ tall: 0.5625, fps: 2, seen: [see(0, 0.8)] }, asked, 0, 20)[0].from, 0, "never before the start of what was looked at");
});

const HIM: NamesHeard = heard({ said: [{ n: 0, from: 7, till: 7.5, cost: 0.2 }, { n: 0, from: 12, till: 12.4, cost: 0.9 }] }), HER: NamesHeard = heard({ seen: [31, 31.5, 32].map((at) => ({ at, n: 0, box: [0.1, 0.8, 0.2, 0.85] as [number, number, number, number], text: "janice_w", sure: 1 })) });
const both: AskNamesOf = async (key) => (key === "him.mp4" ? HIM : HER);

test("ACCEPTANCE: a name given once is looked for in every clip that plays: heard only where the clip is, its own stretch and no more, and never twice", async () => {
  const f = await film(), asks: unknown[] = [];
  assert.equal(await f.ask(), false, "a film with no name to keep out asks for nothing");
  assert.equal((await f.now()).names, undefined);
  assert.deepEqual(await addName(f.db, f.id, "Janice, Jan"), { name: "Janice" });
  assert.equal(await f.ask(), true);
  assert.deepEqual(f.sent.map((m) => m.type), ["film-names"]);
  assert.deepEqual(await f.look(async (key, _on, a) => { asks.push([key, a.listen, a.names, a.from <= 5 && a.from >= 3, a.till >= 15 && a.till < 60]); return both(key, _on, a); }), { done: 2, left: 0 });
  assert.deepEqual(asks.sort(), [["her.mp4", false, ["Janice", "Jan"], false, true], ["him.mp4", true, ["Janice", "Jan"], true, true]]);
  assert.equal(await f.ask(), false, "gone through once");
  /* Another way of saying it is looked for; what was found is kept. */
  await addName(f.db, f.id, "janice, Jan, Jannie");
  const names = (await f.now()).names!;
  assert.deepEqual([names.names, names.hits.length, namesToLook(await f.now(), names).length], [[{ name: "Janice", ways: ["Janice", "Jan", "Jannie"] }], 3, 2]);
});

test("ACCEPTANCE: nothing is touched until a person says yes; then it is bleeped in the player and the file, and covered for as long as it is there", async () => {
  const f = await film(), before = await f.shots();
  await addName(f.db, f.id, "Janice");
  await f.look(both);
  assert.deepEqual((await f.shots()).map((s) => [s.clip?.bleep, s.marks]), before.map((s) => [s.clip?.bleep, s.marks]), "found, and nothing done");
  const rows = nameRows(await f.now());
  assert.deepEqual(rows.map((r) => [r.hit.kind, r.n, Math.round(r.at * 10) / 10, r.hit.unsure]), [["said", 1, 2, false], ["said", 1, 7, true], ["seen", 2, Math.round((before[1].startS + 0.5) * 10) / 10, false]]);
  assert.equal(namesWaiting(await f.now()), 2, "the less likely one isn't waited for");
  await answerNames(f.db, f.id, [rows[0].hit.id, rows[2].hit.id], "yes");
  const [him, her] = await f.shots(), her0 = before[1];
  assert.deepEqual(him.clip!.bleep, [[1.94, 2.59]], "a little either side of it, in the shot's own seconds");
  const bar = her.marks!.find((m) => m.shape === "cover")!;
  assert.ok(Math.abs(bar.at - 0.5) < 0.1 && Math.abs(bar.till - 2.5) < 0.15, `${bar.at} to ${bar.till}`);
  /* Where it is on the screen, with the push that clip has. */
  const push = her0.clip!.view?.push ?? 0, p = 1 + push * (bar.at / her.dur);
  assert.ok(Math.abs(bar.path[0] - (0.5 + (0.15 - 0.5) * p) * 960) < 2 && Math.abs(bar.path[1] - (0.5 + (0.825 - 0.5) * p) * 540) < 2, String(bar.path.slice(0, 3)));
  const end = bar.path.slice(-3), q = 1 + push * ((bar.at + bar.path.length / 3 / 15) / her.dur);
  assert.ok(push > 0.03 && Math.abs(end[0] - (0.5 + (0.15 - 0.5) * q) * 960) < 1 && end[0] < bar.path[0] - 2, `and it goes with the push: ${bar.path[0]} to ${end[0]}`);
  assert.ok(bar.rx >= 0.05 * 960 && bar.ry >= 0.025 * 540, "no smaller than what it covers");
  assert.match(markSvg(her.marks!, 1.5, "x"), /<rect[^>]*#77777C/);
  assert.equal(markSvg(her.marks!, 4, "x"), "");
  /* And the file is made from the same shots. */
  const plan = filmRenderPlan(await f.shots());
  assert.deepEqual([plan.cuts[0].clip!.bleep, plan.cuts[1].marks?.some((m) => m.shape === "cover")], [[[1.94, 2.59]], true]);
  await answerNames(f.db, f.id, [rows[0].hit.id], null);
  assert.equal((await f.shots())[0].clip!.bleep, undefined, "taken back");
  await answerNames(f.db, f.id, [rows[0].hit.id], "yes");
  await dropName(f.db, f.id, "Janice");
  assert.equal((await f.shots())[0].clip!.bleep, undefined, "no longer kept out");
  await addName(f.db, f.id, "Janice");
  assert.deepEqual((await f.shots())[0].clip!.bleep, [[1.94, 2.59]], "put back, with what was answered");
});

test("ACCEPTANCE: a yes is on the clip and not on the shot: moved to another shot, or in a copy of the film, it is still bleeped", async () => {
  const f = await film();
  await addName(f.db, f.id, "Janice");
  await f.look(both);
  await answerNames(f.db, f.id, nameRows(await f.now()).map((r) => r.hit.id), "yes");
  /* The same clip starting a second later in its file. */
  f.raw.prepare("UPDATE film_clips SET start_ms = 6000 WHERE r2_key = 'him.mp4'").run();
  assert.deepEqual((await f.shots())[0].clip!.bleep?.[0], [0.94, 1.59]);
  f.raw.exec("INSERT INTO v2_projects (id, user_id, title, kind, created_at, updated_at) SELECT 'copy', user_id, title, kind, created_at, updated_at FROM v2_projects LIMIT 1");
  assert.ok(await copyFilm(f.db, f.id, "copy"));
  assert.deepEqual((await f.shots("copy"))[0].clip!.bleep?.[0], [0.94, 1.59]);
  await dropName(f.db, "copy", "Janice");
  assert.ok((await f.shots())[0].clip!.bleep, "the first film is as it was");
});

test("a name is never written where it was bleeped: captions and words that move leave it out", async () => {
  const f = await film(), n = await f.now();
  await addName(f.db, f.id, "Janice");
  const out = (await f.now()).names!, line = { ...shotsNow(n)[0], captions: true, sound: { ...shotsNow(n)[0].sound, text: "I told Janice to go." } };
  const { withNamesOut } = await import("../src/film-names.ts"), [s] = withNamesOut([line], out);
  assert.deepEqual(shotCues(s).map((c) => c.text), [`I told ${NAME_OUT} to go.`]);
  assert.equal(withNamesOut([{ ...line, captions: false, kinetic: true }], out)[0].sound.text, `I told ${NAME_OUT} to go.`);
  assert.equal(withNamesOut([{ ...line, captions: false }], out)[0].sound.text, "I told Janice to go.", "what isn't shown is left as it is");
  /* What the person wrote themselves is theirs to change, and is pointed out. */
  const mine = { ...line, sound: { ...line.sound, mode: "vo" as const }, notes: [{ text: "Janice, 1994" }] } as never;
  assert.deepEqual(namesWritten([mine], out.names).map((w) => [w.how, w.text]), [["said", "I told Janice to go."], ["shown", "Janice, 1994"]]);
});

test("its sound isn't carried under the next shot with the name in it, nor its picture held over the next one's start", async () => {
  const f = await film();
  await addName(f.db, f.id, "Janice");
  const { withNamesOut } = await import("../src/film-names.ts"), [him, her] = await f.shots(), hit = (o: object) => ({ id: "1", name: "Janice", key: "him.mp4", kind: "said", from: 15.2, till: 15.6, unsure: false, answer: "yes", ...o }) as never, names = (await f.now()).names!.names;
  const shots = [{ ...him, dur: 10, lead: 0.4, tail: 1.2, under: 0.2 }, { ...her, mix: { src: "/media/him.mp4", from: 15, dur: 0.5 } }];
  const said = withNamesOut(shots, { names, hits: [hit({})] });
  assert.deepEqual([said[0].tail, said[0].under, said[0].lead, said[1].mix?.dur], [undefined, undefined, 0.4, 0.5]);
  assert.equal(withNamesOut(shots, { names, hits: [hit({ from: 4.7, till: 4.9 })] })[0].lead, undefined);
  assert.equal(withNamesOut(shots, { names, hits: [hit({ kind: "seen", at: [[15, 15.4, 0, 0, 1, 1]], tall: 0.5625 })] })[1].mix, undefined);
  assert.equal(withNamesOut(shots, { names, hits: [hit({ from: 30, till: 31 })] })[0].tail, 1.2);
});

test("a clip that can't be gone through is said, and can be tried again; when none can the job fails and says why", async () => {
  const f = await film();
  await addName(f.db, f.id, "Janice");
  await assert.rejects(f.look(async () => { throw new Error("no machine"); }), /no machine/);
  assert.equal(namesToLook(await f.now(), (await f.now()).names!).length, 2, "and nothing is taken for having been looked at");
  await f.look(async (key, on, a) => { if (key === "her.mp4") { await new Promise((r) => setTimeout(r, 20)); throw new Error("broken file"); } return both(key, on, a); });
  const check = async () => { const n = await f.now(), o = n.names!; return filmChecks(n.film, { claims: [], wide: n.wide, shots: shotsNow(n), names: { waiting: namesWaiting(n), left: namesToLook(n, o).length, failed: o.looks.filter((l) => l.error).length } }).find((c) => c.name === "Names kept out")!; };
  assert.deepEqual([(await check()).state, (await check()).line], ["look", "1 place where it was found is waiting for a yes or a no. 1 clip couldn’t be gone through."]);
  await namesAgain(f.db, f.id);
  assert.deepEqual(await f.look(both), { done: 1, left: 0 });
  await answerNames(f.db, f.id, nameRows(await f.now()).map((r) => r.hit.id), "no");
  assert.deepEqual([(await check()).state, (await check()).line], ["ok", "Every place one was found has been answered."]);
});

test("gone through again, what was answered stays answered; an answer that isn't one is refused", async () => {
  const f = await film();
  await addName(f.db, f.id, "Janice");
  await f.look(both);
  await answerNames(f.db, f.id, nameRows(await f.now()).map((r) => r.hit.id), "yes");
  await addName(f.db, f.id, "Janice, Jannie");
  await f.look(both);
  assert.deepEqual((await namesOut(f.db, f.id)).hits.map((h) => h.answer), ["yes", "yes", "yes"]);
  assert.deepEqual([readHeard(null), readHeard({ ...HIM, seen: [{ at: 1, n: 0, box: [0, 0, 3, 1], text: "", sure: 1 }] }), readHeard({ ...HIM, said: [{ n: 0, from: "x" }] })], [null, null, null]);
  assert.ok(readHeard(JSON.parse(JSON.stringify(HIM))));
});

test("the encoder is given every bar and every bleep, however many there are", () => {
  const enc = readFileSync("container/render.mjs", "utf8"), marks = /const drawn = markSvg && Array\.isArray\(cut\.marks\) \? cut\.marks : \[\], marks = (.*);/.exec(enc)![1];
  const cover = (n: number) => ({ shape: "cover", at: n }), of = new Function("drawn", `return ${marks}`) as (d: unknown[]) => Array<{ shape: string }>;
  assert.equal(of([...Array.from({ length: 300 }, (_, n) => cover(n)), ...Array(20).fill({ shape: "circle" })]).filter((m) => m.shape === "cover").length, 300);
  assert.ok(!/cut\.clip\.bleep[^\n]*slice/.test(enc));
});

test("the page: a row for each place with a yes and a no, the less likely folded and none left out", async () => {
  const f = await film();
  await addName(f.db, f.id, "Janice <b>");
  await f.look(both);
  const n = await f.now(), h = renderNames({ projectId: f.id, names: n.names!.names, rows: nameRows(n), written: [], left: 1, of: 2, failed: 1, problem: null });
  assert.equal([...h.matchAll(/class="name-row"/g)].length, 3);
  const fold = h.indexOf("<details"), ids = nameRows(n);
  assert.ok(h.indexOf(ids[1].hit.id) > fold && h.indexOf(ids[0].hit.id) < fold);
  assert.ok(h.includes("1 of 2 clips gone through.") && h.includes("1 clip couldn’t be gone through.") && !h.includes("<b>"));
  assert.match(h, /data-src="\/media\/him\.mp4" data-from="7" data-till="7\.5"/);
});

test("the film's own page plays what every other page and the export do", () => {
  assert.match(readFileSync("src/index.ts", "utf8"), /renderFilm\(\{ big: playerBig\(c\.req\.header\("cookie"\)\), page: isNew, view, \.\.\.lib, rev: filmRev\(now\), playing: shotsNow\(now\),/);
  assert.match(readFileSync("src/ui/pages/film.ts", "utf8"), /const playing = d\.playing \?\? shotsNow\(/);
});

test("the bar on the page is the bar in the film", () => {
  const bar = markSvg([{ shape: "cover", at: 0, till: 2, fps: 1, path: [100, 100, 1, 100, 100, 1], rx: 20, ry: 10, lines: [], side: [1, 1] } as never], 1, "x");
  assert.ok(bar.includes(`fill="${COVER_GREY}"`), bar);
  assert.ok(renderNames({ projectId: "p", names: [], rows: [], written: [], left: 0, of: 0, failed: 0, problem: null }).includes(`background:${COVER_GREY};`));
});
