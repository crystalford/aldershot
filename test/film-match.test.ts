/**
 * ONE LOOK OVER EVERYTHING (decision 126).
 *
 * Acceptance in the person's terms: ten clips from ten places are brought to
 * about the same light, each as little as it takes, and only when asked; one
 * finish goes over the whole film, chosen under Rules or said in words, the
 * same in the player and in the file; and both can be taken off again.
 */
import { houseAsks } from "../src/house.ts";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { addFilmClip } from "../src/film-clips.ts";
import { cssTone, eqFor, FINISH, finishAsk, FINISHES, isFinish, setFinish, type Tone } from "../src/film-finish.ts";
import { askLight, lightToFind, matched, MATCH_LEAST, runFilmLight, type AskLight, type Light } from "../src/film-light.ts";
import { playerShots } from "../src/film-player.ts";
import { filmRenderPlan } from "../src/film-render.ts";
import { createFilmFromScript, filmNow, getFilmPlan } from "../src/film-store.ts";
import { filmTalk, sayToFilm } from "../src/film-talk-store.ts";
import { getWide, setWide } from "../src/film-wide.ts";
import { housePlan } from "../src/house.ts";
import { seeSwap, swapIn } from "../src/film-swap-store.ts";
import { filmScript } from "../src/film-write.ts";
import { wantedOf } from "../src/home-fetch.ts";
import { renderFilm } from "../src/ui/pages/film.ts";
import type { JobMessage } from "../src/queue.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

const v = (k: string) => `https://www.youtube.com/watch?v=${k.padEnd(11, "0")}`;
const LIGHT: Record<string, Light> = { night: { mid: 45, low: 18, high: 95, colour: 20 }, day: { mid: 120, low: 30, high: 215, colour: 24 }, paper: { mid: 190, low: 120, high: 235, colour: 22 }, grey: { mid: 118, low: 32, high: 214, colour: 1 } };
const SCRIPT = `# One\n\n${Object.keys(LIGHT).map((k) => `Something happened in the ${k} of it all.\n[clip: The ${k} | ${v(k)} | 0:05-0:15 | A | free]`).join("\n\n")}`;
async function film(script = SCRIPT) {
  const raw = new DatabaseSync(":memory:");
  realSchema(raw);
  raw.exec("PRAGMA foreign_keys = OFF");
  const db = fakeD1(raw) as unknown as D1Database, id = await createFilmFromScript(db, "u1", { title: "One", script });
  const now = async () => filmNow(db, id, (await getFilmPlan(db, id))!);
  const n = await now();
  for (const w of wantedOf(n.film, n.finds, n.clips)) await addFilmClip(db, { projectId: id, ref: w.ref, key: `${/v=([a-z]+)/.exec(w.find.url)![1]}.mp4`, mime: "video/mp4", durMs: 60_000, startMs: w.find.startS * 1000, stock: { credit: "x", url: w.find.url, licence: "free", note: "" } });
  const sent: JobMessage[] = [], asked: Array<{ key: string; from: number; for: number }> = [];
  const machine: AskLight = async (key, _on, spans) => spans.map((s) => { asked.push({ key, ...s }); return LIGHT[key.replace(".mp4", "")]; });
  const shots = async () => { const f = await now(); return playerShots(f.film, f, f.wide).filter((s) => s.section); };
  const say = async (text: string) => { const f = await now(); return sayToFilm(db, id, { film: f.film, targetS: 480, ceilingUsd: 2, busy: f.busy, wide: f.wide }, text, null); };
  return { say, raw, db, id, now, sent, asked, shots, ask: async () => askLight(db, async (m) => { sent.push(m); }, "u1", id, await now()), run: (m = machine) => runFilmLight({ DB: db }, "u1", id, m) };
}
/** Where a clip's middle lands once it is changed, as CSS does it. */
const lands = (l: Light, t: Tone | undefined) => (t ? (l.mid * t.gain - 128) * t.contrast + 128 : l.mid);
const spread = (xs: number[]) => Math.max(...xs) - Math.min(...xs);

test("ACCEPTANCE: switched on, each clip is measured once where it plays and brought toward the rest; off, they are as they were shot", async () => {
  const f = await film();
  assert.equal(await f.ask(), false, "off, nothing is measured");
  await setWide(f.db, f.id, "match", true);
  assert.equal(await f.ask(), true);
  assert.equal(await f.ask(), false, "asked for once");
  assert.equal(f.sent[0].type, "film-light");
  assert.ok((await f.shots()).every((s) => !s.clip!.view?.tone), "not measured yet, it plays as it was shot");
  assert.deepEqual(await f.run(), { done: 4, left: 0 });
  assert.ok(f.asked.every((a) => a.from === 5 && a.for >= 1 && a.for <= 20), `only what plays: ${JSON.stringify(f.asked)}`);
  assert.deepEqual(await f.run(), { done: 0, left: 0 }, "and never again");
  const tones = (await f.shots()).map((s) => s.clip!.view?.tone), ls = Object.values(LIGHT), after = ls.map((l, k) => lands(l, tones[k]));
  assert.ok(spread(after) < spread(ls.map((l) => l.mid)) * 0.6, `brought together: ${after.map(Math.round).join(", ")}`);
  assert.ok(after[0] < after[1] && after[1] < after[2], "a night is still the darkest of them, and the paper the brightest");
  await setWide(f.db, f.id, "match", false);
  assert.ok((await f.shots()).every((s) => !s.clip!.view?.tone));
});

test("never far, never on two, and black and white is given no colour", () => {
  const all = Object.entries(LIGHT).map(([id, light]) => ({ id, light })), m = matched(all);
  for (const t of m.values()) assert.ok(t.gain * t.contrast >= 0.699 && t.gain * t.contrast <= 1.601 && t.contrast >= 0.9 && t.contrast <= 1.32 && t.colour >= 0.7 && t.colour <= 1.45, JSON.stringify(t));
  assert.equal(m.get("grey")?.colour ?? 1, 1);
  assert.equal(matched(all.slice(0, MATCH_LEAST - 1)).size, 0, "two clips have no middle");
  assert.equal(matched(["a", "b", "c", "d"].map((id) => ({ id, light: LIGHT.day }))).size, 0, "clips that match already are left alone");
  assert.equal(matched([...all, { id: "lost", light: null }]).has("lost"), false, "one that couldn't be measured is left alone");
});

test("ACCEPTANCE: one clip put in, taken out or changed leaves what is done to the others as it was, so a long film's other parts are used again", () => {
  /* A hundred clips as a real film's are: no two alike, and the middle of them different with every one put in. */
  const r = (k: number, n: number) => ((k * 7919 + n * 104729) % 1000) / 1000, clip = (k: number) => ({ id: `c${k}`, light: { mid: 60 + 70 * r(k, 1), low: 10 + 30 * r(k, 2), high: 170 + 70 * r(k, 3), colour: 12 + 30 * r(k, 4) } }), all = Array.from({ length: 110 }, (_, k) => clip(k)), was = JSON.stringify([...matched(all)].filter(([id]) => id !== "c5"));
  let same = 0;
  for (let k = 0; k < 40; k++) same += Number(JSON.stringify([...matched([...all.filter((c) => c.id !== "c5"), ...Array.from({ length: k % 4 }, (_, n) => clip(200 + k * 4 + n))])].filter(([id]) => /^c\d{1,2}$|^c1[01]\d$/.test(id) && id !== "c5")) === was);
  assert.ok(same >= 36, `the same ${same} times in 40`);
});

test("a clip whose time in its file is moved is measured again, and one failing leaves the others measured", async () => {
  const f = await film();
  await setWide(f.db, f.id, "match", true);
  await assert.rejects(f.run(async () => { throw new Error("gone"); }));
  await f.run();
  assert.equal(lightToFind((await f.now()).film, (await f.now()).clips, (await f.now()).finds).length, 0);
  f.raw.prepare("UPDATE film_clips SET start_ms = 30000 WHERE r2_key = 'night.mp4'").run();
  assert.deepEqual(lightToFind((await f.now()).film, (await f.now()).clips, (await f.now()).finds).map((t) => [t.clip.key, t.from]), [["night.mp4", 30]]);
  f.raw.prepare("UPDATE film_clips SET start_ms = 0 WHERE r2_key = 'night.mp4'").run();
  assert.equal(lightToFind((await f.now()).film, (await f.now()).clips, (await f.now()).finds).length, 1, "to before where it was looked at, too");
});

test("the file is given the same change the page is, in both programs' words for it", async () => {
  const f = await film();
  await setWide(f.db, f.id, "match", true);
  await f.run();
  const shots = await f.shots(), cuts = filmRenderPlan(shots, {}, undefined).cuts.filter((c) => c.clipKey);
  assert.ok(shots.some((s) => s.clip!.view?.tone));
  assert.deepEqual(cuts.map((c) => c.clip?.view?.tone ?? null), shots.map((s) => s.clip!.view?.tone ?? null));
  /* CSS and ffmpeg write one change differently: put through both by hand, a grey comes out the same. */
  const t = { gain: 1.2, contrast: 0.9, colour: 1.1 }, x = 0.4, css = (x * t.gain - 0.5) * t.contrast + 0.5, [c, b] = /contrast=([\d.]+):brightness=([-\d.]+)/.exec(eqFor(t))!.slice(1).map(Number);
  assert.ok(Math.abs(css - ((x - 0.5) * c + 0.5 + b)) < 0.002);
  assert.match(eqFor(t), /saturation=1\.188$/);
  assert.match(cssTone(t), /brightness\(1\.2\) contrast\(0\.9\) saturate\(1\.1\)/);
  /* The machine works its own from the three numbers, by the same sum. */
  const mjs = readFileSync("container/render.mjs", "utf8");
  assert.match(mjs, /contrast=\$\{\(g \* c\)\.toFixed\(3\)\}:brightness=\$\{\(0\.5 \* c \* \(g - 1\)\)\.toFixed\(3\)\}:saturation=\$\{\(k \* g \* c\)\.toFixed\(3\)\}/);
  assert.match(mjs, /return seen \? toneOf\(view\) \+ seen : seen;/);
});

test("ACCEPTANCE: one finish over the film, said or pressed, kept as a choice and changed back", async () => {
  const f = await film(), house = housePlan(await f.shots(), { music: true, font: "" });
  assert.equal((await getWide(f.db, f.id)).finish, undefined);
  await f.say("make the whole film black and white");
  assert.equal((await getWide(f.db, f.id)).finish, "mono");
  assert.match((await filmTalk(f.db, f.id)).at(-1)!.text, /Black and white/);
  const mono = housePlan(await f.shots(), { music: true, font: "", finish: "mono" });
  assert.notEqual(mono.grade, house.grade);
  assert.match(mono.css ?? "", /saturate\(0\)/);
  await f.say("make it black and white");
  assert.equal((f.raw.prepare("SELECT COUNT(*) AS n FROM film_wide_rules WHERE rule = 'finish'").get() as { n: number }).n, 1, "the same again writes nothing");
  assert.equal(await setFinish(f.db, f.id, "house", "mono"), true);
  assert.equal(await setFinish(f.db, f.id, "house", "house"), false);
  assert.equal((await getWide(f.db, f.id)).finish ?? "house", "house");
  /* Asked for with the house look off: the look comes on, since the finish is its. */
  await setWide(f.db, f.id, "house", false);
  await f.say("give the film a soft glow");
  const w = await getWide(f.db, f.id);
  assert.deepEqual([w.finish, w.house], ["glow", true]);
});

test("asked for in words: the film's finish, and nothing about one shot or a sound", () => {
  for (const [t, to] of [["make it look like an old print", "film"], ["black and white film please", "mono"], ["give the video a cold look", "cold"], ["make everything more colourful", "vivid"], ["put it back to the normal look", "house"], ["not black and white, take the film out of it", "house"]] as const) assert.equal(finishAsk(t), to, t);
  for (const t of ["make this shot black and white", "the music is cold", "it was a cold day in the film", "is it black", "what is the old film about?"]) assert.equal(finishAsk(t), null, t);
  assert.ok(FINISHES.every((k) => FINISH[k].name && FINISH[k].says) && !isFinish("amber"));
});

test("ACCEPTANCE: a script says it at the top, a chat reads it back, and a script that says neither changes neither", async () => {
  const f = await film(`[finish: Black and white]\n[match the clips]\n\n${SCRIPT}`);
  const w = async () => { const x = await getWide(f.db, f.id); return [x.finish, x.match]; };
  assert.deepEqual(await w(), ["mono", true]);
  const n = await f.now(), said = filmScript(n);
  assert.match(said, /^\[finish: black and white\]\n\n\[match the clips\]\n\n# One/);
  assert.ok(n.film.sections[0].blocks.every((b) => !/finish|match/.test(b.sound.text)), "they aren't words to say");
  assert.equal((await seeSwap(f.db, f.id, said, "One"))!.changes, false, "its own script changes nothing");
  assert.equal((await seeSwap(f.db, f.id, said.replace("black and white", "cold"), "One"))!.changes, true);
  assert.deepEqual((await seeSwap(f.db, f.id, said.replace("black and white", "cold"), "One"))!.film, ["The finish over the whole video becomes Cold."]);
  await swapIn(f.db, f.id, SCRIPT, "One");
  assert.deepEqual(await w(), ["mono", true]);
  await swapIn(f.db, f.id, `[finish: house]\n\n${SCRIPT}`, "One");
  assert.deepEqual(await w(), [undefined, true]);
  await assert.rejects(film(`[finish: sepia]\n\n${SCRIPT}`), /“sepia” isn’t one of the finishes\. There are six: House, Soft glow/);
});

test("Rules shows the six under the house look, the film's own marked, and the render is told which", async () => {
  const f = await film();
  await setFinish(f.db, f.id, "cold", "house");
  const now = await f.now(), html = renderFilm({ projectId: f.id, title: "One", plan: (await getFilmPlan(f.db, f.id))!, talk: [], scope: null, ...now, lens: "rules" } as unknown as Parameters<typeof renderFilm>[0]);
  const at = html.indexOf('id="finish"');
  assert.ok(at > 0);
  assert.deepEqual([...html.slice(at).matchAll(/name="finish" value="(\w+)" aria-pressed="(\w+)"/g)].map((m) => [m[1], m[2]]), FINISHES.map((k) => [k, String(k === "cold")]));
  assert.equal(houseAsks(now.wide)?.finish, "cold");
});

test("no two routes answer one address: the second would never be reached", () => {
  /* Keep, Again and Skip on "check the new pictures" went to Rules and did nothing for weeks, because the look's own press had the same address and came first. */
  const seen = new Set<string>(), twice: string[] = [];
  for (const m of readFileSync("src/index.ts", "utf8").matchAll(/^app\.(get|post|put|delete)\("([^"]+)"/gm)) { const k = `${m[1]} ${m[2]}`; if (seen.has(k)) twice.push(k); seen.add(k); }
  assert.ok(seen.size > 200, `read ${seen.size}`);
  assert.deepEqual(twice, []);
});
