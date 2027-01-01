/**
 * THE FILM'S STYLE, AND THE CONVERSATION ACTING ON IT (src/film-style.ts).
 *
 * The owner, 22 Dec: "how to tell it to, you know, change the style… could
 * you tell it to make it professional… it's almost like it needs… an LLM to
 * kind of direct it".
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { getStyle, SCENE_OFFER, sceneDirection, setStyle, STYLE_MAX, STYLE_NO_KEY, STYLE_RULE, tidyStyle, type SceneRoom } from "../src/film-style.ts";
import { addToFilm, filmNow, getFilmPlan, openSampleScene, saveFilmScene } from "../src/film-store.ts";
import { answerOffer, filmTalk, sayToFilm } from "../src/film-talk-store.ts";
import { sceneUser } from "../src/scene-write.ts";
import { OPENING_PICTURE_AT, OPENING_SCENE } from "../src/sample-scene2.ts";
import { renderFilm } from "../src/ui/pages/film.ts";
import { CAN_SAY } from "../src/film-chat.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

const DUNE = "Make it feel like the opening of Dune: slow, dark, long dissolves";
const src = (f: string): string => readFileSync(f, "utf8");

/** The scene film, and the same with a second part: told as shots, then as a scene. */
async function films() {
  const raw = new DatabaseSync(":memory:"); schema(raw);
  const db = fakeD1(raw) as unknown as D1Database, id = await openSampleScene(db, "u1");
  const now = async () => filmNow(db, id, (await getFilmPlan(db, id))!);
  return { raw, db, id, now, room: async (o: Partial<SceneRoom> = {}): Promise<SceneRoom> => ({ told: new Set((await now()).scenes.map((s) => s.section)), can: true, cents: 50, ...o }) };
}
const say = async (w: Awaited<ReturnType<typeof films>>, text: string, scope: string | null, o: { room?: Partial<SceneRoom>; route?: "direction" | "note" } = {}) => {
  const n = await w.now();
  return sayToFilm(w.db, w.id, { film: n.film, targetS: 90, ceilingUsd: 1.5, busy: n.busy, wide: n.wide, scenes: await w.room(o.room), ...(o.route ? { route: async () => ({ intent: o.route!, scene: null }) } : {}) }, text, scope);
};
const last = async (w: Awaited<ReturnType<typeof films>>) => (await filmTalk(w.db, w.id)).at(-1)!;

test("said with a scene open, it is what should be different about that scene: an offer to make it again in those words, at what it costs", async () => {
  const w = await films(), film = (await w.now()).film, s1 = film.sections[0];
  const a = sceneDirection(film, DUNE, s1.id, await w.room())!;
  assert.deepEqual(a.offer, { kind: "scene", scene: s1.id, head: `Make “${s1.title}” again that way?`, yes: SCENE_OFFER.yes, no: SCENE_OFFER.no, diff: "about 50¢ on your Claude key", sections: [s1.id], note: DUNE });
  assert.equal(a.style, undefined, "one scene's direction isn't the video's style");
  assert.ok(a.says.includes("told as one scene") && a.about === s1.id);
  /* Without the key it says where the key goes, and offers nothing it can't do. */
  assert.deepEqual([sceneDirection(film, DUNE, s1.id, await w.room({ can: false }))!.says, sceneDirection(film, DUNE, s1.id, await w.room({ can: false }))!.offer], [STYLE_NO_KEY, null]);
  /* A scene that is told as shots is directed as it always was. */
  assert.equal(sceneDirection(film, DUNE, s1.id, await w.room({ told: new Set() })), null);
  /* "The whole film", said with a scene open, is about the whole film. */
  assert.equal(sceneDirection(film, `${DUNE}, the whole video`, s1.id, await w.room())!.offer!.scene, null);
});

test("said with none open, it is the film's style: kept, free, with an offer to make the scenes there are again; never where a part is still shots", async () => {
  const w = await films(), one = (await w.now()).film;
  const a = sceneDirection(one, `  ${DUNE}\n `, null, await w.room())!;
  assert.equal(a.style, DUNE);
  assert.ok(a.says.startsWith(`That’s the video’s style now: “${DUNE}”.`) && a.says.includes("under Rules"));
  assert.deepEqual([a.offer!.head, a.offer!.yes, a.offer!.diff, a.offer!.sections, a.offer!.note], [`Make “${one.sections[0].title}” again to it?`, SCENE_OFFER.yes, "about 50¢ on your Claude key", ["s1"], ""]);
  /* Kept without a key too: it costs nothing to keep. */
  const nokey = sceneDirection(one, DUNE, null, await w.room({ can: false }))!;
  assert.deepEqual([nokey.style, nokey.offer], [DUNE, null]);
  await addToFilm(w.db, w.id, "A second part.\n\nIt has a line of its own.");
  const two = (await w.now()).film;
  assert.equal(sceneDirection(two, DUNE, null, await w.room()), null, "a part told as shots: the whole video isn't this module's");
  await saveFilmScene(w.db, w.id, { section: "s2", scene: OPENING_SCENE, pictures: OPENING_PICTURE_AT });
  const b = sceneDirection(two, DUNE, null, await w.room())!;
  assert.deepEqual([b.offer!.head, b.offer!.yes, b.offer!.diff, b.offer!.sections], ["Make the 2 scenes again to it?", SCENE_OFFER.yesMany, "about $1.00 on your Claude key", ["s1", "s2"]]);
  assert.equal(tidyStyle("x".repeat(900)).length, STYLE_MAX);
});

test("the style is a rule: the newest thing said, a new row each time, cleared by saying nothing, and nothing written where it already stands", async () => {
  const w = await films(), rows = () => (w.raw.prepare("SELECT COUNT(*) AS n FROM film_wide_rules WHERE rule = 'style'").get() as { n: number }).n;
  assert.equal(await getStyle(w.db, w.id), "");
  assert.deepEqual([await setStyle(w.db, w.id, DUNE, 1), await setStyle(w.db, w.id, ` ${DUNE} `, 2), rows(), await getStyle(w.db, w.id)], [true, false, 1, DUNE]);
  assert.deepEqual([await setStyle(w.db, w.id, "Brighter", 3), await getStyle(w.db, w.id), rows()], [true, "Brighter", 2]);
  assert.deepEqual([await setStyle(w.db, w.id, "", 4), await getStyle(w.db, w.id), rows()], [true, "", 3], "cleared, and the rows before it are still there");
  /* It doesn't disturb the film-wide switches kept in the same table. */
  assert.equal((await w.now()).wide.captions, false);
});

test("ACCEPTANCE: said in the conversation, the style is kept and the offer made; Yes hands back the scenes to make, once; Not now leaves them and keeps the style", async () => {
  const w = await films();
  await say(w, DUNE, null);
  assert.equal(await getStyle(w.db, w.id), DUNE);
  let line = await last(w);
  assert.ok(line.text.startsWith("That’s the video’s style now") && line.offer?.kind === "scene");
  const yes = await answerOffer(w.db, w.id, line.id, true);
  assert.deepEqual(yes!.scene, { sections: ["s1"], note: "" });
  assert.equal((await last(w)).done, SCENE_OFFER.going);
  assert.equal((await answerOffer(w.db, w.id, line.id, true))!.scene, undefined, "pressed again, nothing is made twice");
  /* With the scene open: an offer for that scene in those words, and the film's style left as it was. */
  await say(w, "Make this one brighter and faster, more energy", "s1");
  line = await last(w);
  assert.deepEqual([line.offer!.sections, line.offer!.note, await getStyle(w.db, w.id)], [["s1"], "Make this one brighter and faster, more energy", DUNE]);
  const no = await answerOffer(w.db, w.id, line.id, false);
  assert.deepEqual([no!.scene, (await last(w)).done], [undefined, SCENE_OFFER.left]);
  /* What the patterns don't read as a direction and a model does ("make it more professional") goes the same way. */
  await say(w, "make it more professional", null, { route: "direction" });
  assert.equal(await getStyle(w.db, w.id), "make it more professional");
  /* And a remark stays a remark. */
  await say(w, "I like the bootprint a lot here", null, { route: "note" });
  assert.equal(await getStyle(w.db, w.id), "make it more professional");
});

test("a film told as shots is directed as it always was: a plan or a note, and no style kept", async () => {
  const w = await films();
  await say(w, DUNE, null, { room: { told: new Set() } });
  assert.equal(await getStyle(w.db, w.id), "");
  assert.notEqual((await last(w)).offer?.kind, "scene");
});

test("the writer is given the style in the person's own words, every time a scene of that film is made; one job makes several parts, one after another", () => {
  const q = { title: "T", claim: "C.", lines: [], dur: 10, clips: [], pictures: {} };
  assert.ok(!sceneUser(q as never).includes("STYLE"));
  assert.ok(sceneUser({ ...q, style: DUNE } as never).includes(`THE FILM'S STYLE, in the words of the person making it. Every scene of this film is made to it, as far as the language above allows: ${DUNE}`));
  const write = src("src/scene-write.ts");
  assert.match(write, /const style = await getStyle\(env\.DB, projectId\);\n[^]*?const w = await writeScene\(ask, \{[^\n]*\.\.\.\(style \? \{ style \} : \{\}\), /);
  const queue = src("src/queue.ts");
  assert.match(queue, /const all = \[msg\.section, \.\.\.\(msg\.more \?\? \[\]\)\];\s*for \(const \[i, section\] of all\.entries\(\)\) await runScene\(env, msg\.userId, msg\.projectId, section, msg\.note \?\? "", msg\.jobId,/);
  const index = src("src/index.ts");
  assert.ok(index.includes('if (!todo.length || !key || key.unreadable || (await sceneJob(c.env.DB, projectId)).running) return;'), "nothing without the key, or while one is being made");
  assert.ok(index.includes('...(todo.length > 1 ? { more: todo.slice(1) } : {}) });'));
  assert.match(index, /if \(out\.scene\) \{\s*await remakeScenes\(c, user\.id, project\.id, out\.scene\.sections, out\.scene\.note\);/);
  assert.equal((index.match(/scenes: await sceneRoom\(c\.env, user\.id, now\.scenes\)/g) ?? []).length, 2, "both ways of saying something to a video know about its scenes");
  assert.ok(index.includes('await setStyle(c.env.DB, project.id, f.do === "clear" ? "" : typeof f.style === "string" ? f.style : "");'));
  assert.ok(CAN_SAY.some((x) => x.includes("kept as the video’s style")), "and the conversation's own voice knows it can be said");
});

test("the style is on Rules, to read, change and clear; a film that can have no scene doesn't show it", async () => {
  const w = await films(), plan = (await getFilmPlan(w.db, w.id))!;
  const page = (style: string | null) => renderFilm({ projectId: w.id, title: "t", plan, rules: [], lens: "rules", style } as never);
  const set = page(DUNE), card = set.slice(set.indexOf('id="style-rule"'), set.indexOf("</form>", set.indexOf('id="style-rule"')));
  assert.ok(card.includes(STYLE_RULE.name) && card.includes(STYLE_RULE.line));
  assert.match(card, new RegExp(`<form method="post" action="/p/${w.id}/film/style"`));
  assert.match(card, new RegExp(`<textarea name="style" rows="2" maxlength="${STYLE_MAX}"[^>]*>${DUNE}</textarea>`));
  assert.ok(card.includes(`>${STYLE_RULE.save}</button>`) && card.includes(`name="do" value="clear"`));
  const empty = page("");
  assert.ok(empty.includes('id="style-rule"') && !empty.includes('name="do" value="clear"'), "nothing to clear when nothing is kept");
  assert.ok(!page(null).includes('id="style-rule"'));
  assert.ok(page("<b>x</b>").includes("&lt;b&gt;x&lt;/b&gt;"));
});
