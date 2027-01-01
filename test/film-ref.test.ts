/**
 * A PICTURE TO GO BY (src/film-style.ts, src/scene-write.ts).
 *
 * The owner, 22 Dec: "can you send it like a screenshot of what you want it
 * to look like". One picture a film, kept as a rule beside the style's
 * words; whoever writes a scene is shown it first and told what it is.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { getRef, getStyle, pictureKind, REF_BYTES, REF_PROBLEMS, REF_RULE, REF_SAID, refGiven, refKey, refProblem, SCENE_OFFER, setRef, setStyle, type SceneRoom } from "../src/film-style.ts";
import { filmNow, getFilmPlan, openSampleScene, createFilmFromScript } from "../src/film-store.ts";
import { getWide } from "../src/film-wide.ts";
import { getLook } from "../src/picture-look.ts";
import { MADE_BLIND, madeSays, REF_NAME, REF_SAYS, refLook, runScene, sceneUser, SHELF, writeScene, type Ask, type Look } from "../src/scene-write.ts";
import { renderFilm } from "../src/ui/pages/film.ts";
import { LOOK_LOST, LOOK_SCRIPT, LOOK_SENDING, renderTalk, TALK_LOOK } from "../src/ui/pages/film-talk.ts";
import { CAN_SAY } from "../src/film-chat.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

const src = (f: string): string => readFileSync(f, "utf8");
const bytes = (...b: number[]): ArrayBuffer => new Uint8Array(b).buffer;
const JPEG = bytes(0xff, 0xd8, 0xff, 0xe0, 1, 2, 3), PNG = bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 9), WEBP = bytes(0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x45, 0x42, 0x50, 9);
const fresh = () => { const raw = new DatabaseSync(":memory:"); schema(raw); return { raw, db: fakeD1(raw) as unknown as D1Database }; };

test("what a picture is, is read from how it begins and not from what it is called; why one can't be taken is one of three sentences", () => {
  assert.deepEqual([pictureKind(JPEG), pictureKind(PNG), pictureKind(WEBP)], ["image/jpeg", "image/png", "image/webp"]);
  assert.deepEqual([pictureKind(new TextEncoder().encode("not a picture at all").buffer as ArrayBuffer), pictureKind(bytes(0xff, 0xd8)), pictureKind(bytes(0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x41, 0x56, 0x45)), pictureKind(bytes())], [null, null, null, null]);
  assert.deepEqual([refProblem(JPEG), refProblem(null), refProblem(bytes()), refProblem(bytes(1, 2, 3)), refProblem(new ArrayBuffer(REF_BYTES + 1))], [null, "kind", "empty", "kind", "big"]);
  const most = new Uint8Array(REF_BYTES); most.set([0xff, 0xd8, 0xff]);
  assert.equal(refProblem(most.buffer), null, "as big as it may be is taken");
  assert.deepEqual(Object.keys(REF_PROBLEMS).sort(), ["big", "empty", "kind"]);
  assert.deepEqual([refKey("u1", "p1", "X", "image/png"), refKey("u1", "p1", "X", "image/webp"), refKey("u1", "p1", "X", "image/jpeg")], ["u/u1/films/p1/look/X.png", "u/u1/films/p1/look/X.webp", "u/u1/films/p1/look/X.jpg"]);
});

test("the picture is a rule of its own: the newest given, a new row each time, taken away with nothing, and nothing written where it already stands", async () => {
  const { raw, db } = fresh(), id = await openSampleScene(db, "u1");
  const rows = () => raw.prepare("SELECT COUNT(*) AS n FROM film_wide_rules WHERE project_id = ? AND rule = 'reference'").get(id)!.n;
  const wide = JSON.stringify(await getWide(db, id)), look = await getLook(db, id);
  assert.equal(await getRef(db, id), "");
  assert.deepEqual([await setRef(db, id, "u/u1/a.jpg", 1), await setRef(db, id, "u/u1/a.jpg", 2), await getRef(db, id), rows()], [true, false, "u/u1/a.jpg", 1]);
  assert.deepEqual([await setRef(db, id, "u/u1/b.png", 3), await getRef(db, id), rows()], [true, "u/u1/b.png", 2]);
  assert.ok(await setStyle(db, id, "Slow and dark", 4));
  assert.deepEqual([await getRef(db, id), await getStyle(db, id)], ["u/u1/b.png", "Slow and dark"], "the words and the picture are kept apart");
  assert.deepEqual([await setRef(db, id, "", 5), await getRef(db, id), rows(), await setRef(db, id, "", 6)], [true, "", 3, false]);
  assert.equal(await getStyle(db, id), "Slow and dark");
  assert.deepEqual([await getWide(db, id), await getLook(db, id)], [{ ...JSON.parse(wide), words: "Slow and dark" }, look], "and no other rule of the video is moved by it");
  const other = await openSampleScene(db, "u2");
  await setRef(db, id, "u/u1/c.jpg", 7);
  assert.equal(await getRef(db, other), "", "one video's is not another's");
});

test("given in the conversation it is kept, free; where the film has scenes and they can be made, the offer to make them again with it in view, at what that costs", async () => {
  const { db } = fresh(), id = await openSampleScene(db, "u1"), now = await filmNow(db, id, (await getFilmPlan(db, id))!), s1 = now.film.sections[0];
  const room = (o: Partial<SceneRoom> = {}): SceneRoom => ({ told: new Set([s1.id]), can: true, cents: 50, ...o });
  const a = refGiven(now.film, room());
  assert.match(a.says, /^That picture is what your scenes are made to now: its light, its colour, how much is on screen\. It’s under Rules if you want to change it or take it away\.$/);
  assert.deepEqual(a.offer, { kind: "scene", scene: null, head: `Make “${s1.title}” again with it in view?`, yes: SCENE_OFFER.yes, no: SCENE_OFFER.no, diff: "about 50¢ on your Claude key", sections: [s1.id], note: "" });
  assert.deepEqual([a.go, a.pin, a.ask, a.about], [null, false, false, null]);
  assert.equal(refGiven(now.film, room({ can: false })).offer, null, "no key: kept, and nothing offered that can't be done");
  const none = refGiven(now.film, room({ told: new Set() }));
  assert.ok(none.offer === null && none.says.endsWith("It’s looked at whenever a part is made into a scene."));
  const two = { ...now.film, sections: [s1, { ...s1, id: "s2", title: "The novel" }, { ...s1, id: "s3", title: "Shots" }] };
  const b = refGiven(two as never, room({ told: new Set([s1.id, "s2"]), cents: 65 })).offer!;
  assert.deepEqual([b.head, b.yes, b.diff, b.sections], ["Make the 2 scenes again with it in view?", SCENE_OFFER.yesMany, "about $1.30 on your Claude key", [s1.id, "s2"]], "only the parts told as scenes, and what all of them cost");
  assert.ok(REF_SAID.length > 0 && !/[<>]/.test(REF_SAID));
});

const LINES = ["They built a rocket.", "It went to the Moon."];
const scene = () => ({ views: [{ from: "start", view: { layers: [{ kind: "stars" }, { kind: "body", img: "moon", x: 960, y: 480, w: 600 }] } }] });
const answer = (o: unknown) => ({ content: [{ type: "text", text: JSON.stringify(o) }] });
type Asked = { what: string; user: string; images: Look[] };
const asks = (log: Asked[], o: { scene?: unknown } = {}): Ask => async (what, _s, user, images) => { log.push({ what, user, images: images ?? [] }); return answer(what === "pictures" ? { searches: [] } : what === "scene" ? (o.scene ?? scene()) : { edits: [] }); };
const lines = () => LINES.map((text, i) => ({ text, end: (i + 1) * 5, words: text.replace(/\./g, "").split(" ").map((w, j) => ({ w, t: i * 5 + j * 0.5 })) }));

test("whoever writes the scene is shown it first and told what it is: something to take the look from, never one of the pictures; with none given, nothing is said of one", async () => {
  const q = { title: "Liftoff", claim: "They went.", lines: lines(), dur: 12, clips: [] }, held = { lines: q.lines, dur: 12, clips: [], film: new Set<string>() };
  const ref = { mime: "image/jpeg", base64: "QUJD" };
  let log: Asked[] = [];
  const offered = { ...SHELF, yours1: { says: "the rocket on its pad", credit: "", path: "/media/u/u1/x.jpg" } }, look = async () => ({ mime: "image/jpeg", base64: "WFla" });
  await writeScene(asks(log), { ...q, ref } as never, held as never, offered, async () => [], undefined, look);
  const wrote = log.find((x) => x.what === "scene")!;
  assert.deepEqual(wrote.images, [{ name: REF_NAME, ...ref }, { name: "yours1", mime: "image/jpeg", base64: "WFla" }], "first, before any picture it may use");
  assert.ok(wrote.user.includes(REF_SAYS) && !wrote.user.includes("QUJD"));
  assert.ok(!wrote.user.includes(REF_NAME) && !/\n  [^\n]*go by/i.test(wrote.user), "and it isn't in the list of pictures");
  assert.deepEqual(log.filter((x) => x.what !== "scene").flatMap((x) => x.images), [], "only the writing looks at it");
  assert.match(REF_SAYS, /It is not one of the pictures and nothing of it is shown: never name it in a view\. Where it and the film's style in words disagree, the words win\.$/);
  log = [];
  await writeScene(asks(log), q as never, held as never, { ...SHELF }, async () => []);
  const plain = log.find((x) => x.what === "scene")!;
  assert.ok(!plain.user.includes("PICTURE TO GO BY") && plain.images.every((i) => i.name !== REF_NAME));
  const user = sceneUser({ ...q, pictures: {}, style: "Slow", ref } as never);
  assert.ok(user.indexOf("THE FILM'S STYLE") < user.indexOf("A PICTURE TO GO BY") && user.indexOf("A PICTURE TO GO BY") < user.indexOf("Write the scene."));
});

test("ACCEPTANCE: a scene made in a film with a picture to go by is made with it in view, read out of the person's own storage; one that is gone is said in the scene's message, not passed over", async () => {
  const { db } = fresh(), id = await createFilmFromScript(db, "u1", { title: "Liftoff", script: LINES.join(" ") });
  const sec = (await getFilmPlan(db, id))!.sections[0].id, key = refKey("u1", id, "R1", "image/png");
  const store = new Map<string, { type: string; data: ArrayBuffer }>([[key, { type: "image/png", data: PNG }]]);
  const env = { DB: db, MEDIA: { put: async () => undefined, get: async (k: string) => { const o = store.get(k); return o ? { httpMetadata: { contentType: o.type }, arrayBuffer: async () => o.data } : null; } } } as never;
  const get = (async () => new Response("{}", { headers: { "content-type": "application/json" } })) as unknown as typeof fetch;
  let log: Asked[] = [];
  assert.ok(!(await runScene(env, "u1", id, sec, "", "", undefined, get, asks(log))).includes(MADE_BLIND));
  assert.ok(log.find((x) => x.what === "scene")!.images.every((i) => i.name !== REF_NAME), "a video with none is made as it always was");
  await setRef(db, id, key);
  log = [];
  const said = await runScene(env, "u1", id, sec, "", "", undefined, get, asks(log));
  assert.deepEqual(log.find((x) => x.what === "scene")!.images[0], { name: REF_NAME, mime: "image/png", base64: Buffer.from(PNG).toString("base64") });
  assert.ok(!said.includes(MADE_BLIND));
  store.delete(key);
  log = [];
  const blind = await runScene(env, "u1", id, sec, "", "", undefined, get, asks(log));
  assert.ok(blind.endsWith(`${MADE_BLIND} Play it, and say what should change.`), blind);
  assert.ok(log.find((x) => x.what === "scene")!.images.every((i) => i.name !== REF_NAME) && !log.find((x) => x.what === "scene")!.user.includes("PICTURE TO GO BY"));
  await setRef(db, id, "");
  assert.ok(!(await runScene(env, "u1", id, sec, "", "", undefined, get, asks([]))).includes(MADE_BLIND), "taken away, there is nothing to have missed");
  /* What can be looked at: one of the three kinds, with something in it, no bigger than the writer will take. */
  const media = (type: string, data: ArrayBuffer) => ({ MEDIA: { get: async () => ({ httpMetadata: { contentType: type }, arrayBuffer: async () => data }) } }) as never;
  assert.deepEqual(await refLook(media("image/jpeg; charset=binary", JPEG), "k"), { mime: "image/jpeg", base64: Buffer.from(JPEG).toString("base64") });
  assert.deepEqual([await refLook(media("image/gif", JPEG), "k"), await refLook(media("image/png", bytes()), "k"), await refLook(media("image/png", new ArrayBuffer(REF_BYTES + 1)), "k"), await refLook({ MEDIA: { get: async () => null } } as never, "k"), await refLook({ MEDIA: { get: async () => { throw new Error("away"); } } } as never, "k")], [null, null, null, null, null]);
  assert.ok(madeSays({ title: "T", views: 2, found: 0, out: 0, usd: null, again: false, blind: true }).includes(MADE_BLIND) && !madeSays({ title: "T", views: 2, found: 0, out: 0, usd: null, again: false }).includes(MADE_BLIND));
});

test("on Rules it is under the style's words: what is there, one control that gives or changes it, Take it away only when there is one, and why the last one wasn't taken", async () => {
  const { db } = fresh(), id = await openSampleScene(db, "u1"), plan = (await getFilmPlan(db, id))!;
  const page = (o: object) => renderFilm({ projectId: id, title: "t", plan, rules: [], lens: "rules", style: "", ...o } as never);
  const card = (html: string) => html.slice(html.indexOf('id="style-rule"'), html.indexOf("</noscript>", html.indexOf('id="style-rule"')) + 400);
  const none = card(page({}));
  assert.ok(none.includes(REF_RULE.name) && none.includes(REF_RULE.line) && none.includes(`>${REF_RULE.add}<input type="file" name="picture" accept="image/jpeg,image/png,image/webp" data-look-pick="rules" data-look-to="/p/${id}/film/style/picture"`));
  assert.ok(!none.includes("data-look-shown") && !none.includes(REF_RULE.clear) && !none.includes(REF_RULE.change));
  assert.match(none, new RegExp(`<form method="post" enctype="multipart/form-data" action="/p/${id}/film/style/picture"`));
  const has = card(page({ styleRef: `/media/u/u1/films/${id}/look/R.jpg` }));
  assert.match(has, new RegExp(`<img data-look-shown src="/media/u/u1/films/${id}/look/R\\.jpg" alt="${REF_RULE.shown}"`));
  assert.ok(has.includes(`>${REF_RULE.change}<input`) && !has.includes(`>${REF_RULE.add}<input`) && has.includes(`name="do" value="clear"`) && has.includes(`>${REF_RULE.clear}</button>`));
  for (const why of ["kind", "big", "empty"] as const) assert.ok(card(page({ refWhy: why })).includes(`role="status"`) && page({ refWhy: why }).includes(REF_PROBLEMS[why]));
  assert.ok(!page({}).includes(REF_PROBLEMS.kind));
  assert.ok(!renderFilm({ projectId: id, title: "t", plan, rules: [], lens: "rules", style: null, styleRef: "/media/x.jpg" } as never).includes("data-look-shown"), "a video that can have no scene shows neither");
  assert.ok(page({ styleRef: '/media/"><b>' }).includes('src="/media/&quot;&gt;&lt;b&gt;"'));
});

test("the conversation takes one beside the microphone only where a scene can be made to it, or pasted into the box; the page's script makes it small, sends it, and says when it didn't arrive", async () => {
  const { db } = fresh(), id = await openSampleScene(db, "u1"), plan = (await getFilmPlan(db, id))!, now = await filmNow(db, id, plan);
  const talk = (takesLook: boolean) => renderTalk({ projectId: id, film: now.film, busy: new Set(), talk: [], scope: null, takesLook });
  assert.ok(talk(true).includes(`<label title="${TALK_LOOK}"`) && talk(true).includes(`data-look-pick="talk" data-look-to="/p/${id}/film/style/picture" aria-label="${TALK_LOOK}"`));
  assert.ok(!talk(false).includes("data-look-pick"));
  for (const lens of ["film", "rules"] as const) {
    const html = renderFilm({ projectId: id, title: "t", plan, rules: [], lens, takesLook: true } as never);
    assert.ok(html.includes(LOOK_SCRIPT) && html.includes('data-look-pick="talk" data-look-to='), lens);
  }
  assert.ok(!renderFilm({ projectId: id, title: "t", plan, rules: [] } as never).includes('data-look-pick="talk" data-look-to'));
  assert.ok(!LOOK_SCRIPT.includes("`") && !LOOK_SCRIPT.includes("\\"), "a plain string: a backslash would be lost on the way to the page");
  assert.ok(LOOK_SCRIPT.includes(`say(where, "${LOOK_SENDING}")`) && LOOK_SCRIPT.includes(`out.error || "${LOOK_LOST}"`) && !LOOK_SENDING.includes('"') && !LOOK_LOST.includes('"'));
  assert.ok(LOOK_SCRIPT.includes('const MOST = 1568') && LOOK_SCRIPT.includes('cv.toBlob((b) => ok(b || file), "image/jpeg", 0.88)'));
  assert.ok(LOOK_SCRIPT.includes('fetch(to + (where === "talk" ? "?from=talk" : ""), { method: "POST", headers: { "content-type": body.type || "application/octet-stream" }, body })'));
  assert.ok(CAN_SAY.some((x) => x.includes("the plus beside this box") && x.includes("never shown in the video")), "and the conversation's own voice can say where one is given");
  assert.ok(LOOK_SCRIPT.includes('document.addEventListener("paste"') && LOOK_SCRIPT.includes('e.target.closest("#talk form.film-say textarea")') && LOOK_SCRIPT.includes('if (!file) return;\n  e.preventDefault();'), "text pasted into the box is still text");
});

test("the route: the person's own film, the bytes read for what they are, kept under their own storage, and said in the conversation only when given there", () => {
  const index = src("src/index.ts"), at = index.indexOf('app.post("/p/:id/film/style/picture"'), route = index.slice(at, index.indexOf("\n});", at));
  assert.ok(at > 0);
  assert.match(route, /^app\.post\("\/p\/:id\/film\/style\/picture", async \(c\) => \{\s*await ensureV2Schema\(c\.env\.DB\);\s*const user = await requireUser\(c\);\s*const project = await getProject\(c\.env\.DB, c\.req\.param\("id"\) \?\? "", user\.id\);\s*if \(!project\) return c\.notFound\(\);/);
  assert.ok(route.includes("if (Number(c.req.header(\"content-length\")) > REF_BYTES) return no(\"big\");"), "said before the body is read");
  assert.ok(route.includes("const why = refProblem(bytes);\n  if (why || !bytes) return no(why ?? \"kind\");"));
  assert.ok(route.includes("const mime = pictureKind(bytes)!, key = refKey(user.id, project.id, ulid(), mime);\n  await c.env.MEDIA.put(key, bytes, { httpMetadata: { contentType: mime } });\n  await setRef(c.env.DB, project.id, key);"), "kept as what it is, not as what the browser called it");
  assert.ok(route.includes('if (form?.get("do") === "clear") {\n      await setRef(c.env.DB, project.id, "");'));
  assert.ok(route.includes("const plan = talk ? await getFilmPlan(c.env.DB, project.id) : null;") && route.includes("await addExchange(c.env.DB, project.id, { text: REF_SAID, scene: null, pinned: false }, { text: a.says, scene: null, offer: a.offer });"));
  assert.ok(route.includes("refGiven(now.film, await sceneRoom(c.env, user.id, now.scenes))"));
  assert.ok(index.includes('styleRef: lens === "rules" ? await getRef(c.env.DB, project.id).then((k) => (k ? `/media/${k}` : "")) : "",') && index.includes("takesLook: now.scenes.length > 0 || Boolean(claude && !claude.unreadable),"));
  const write = src("src/scene-write.ts");
  assert.ok(write.includes("const refAt = await getRef(env.DB, projectId), ref = refAt ? await refLook(env, refAt) : null;") && write.includes("...(ref ? { ref } : {}) },") && write.includes("...(refAt && !ref ? { blind: true } : {}) });"));
});
