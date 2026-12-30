/**
 * THE FILM AS VOICE AND PAUSES (src/film-hear.ts, decision 193): its lines are
 * listed as they will be heard, and moved and taken out without a line that
 * stays losing what it had.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { connectServer } from "../src/connect-tools.ts";
import { hearLines, inOrder } from "../src/film-hear.ts";
import { shotsNow } from "../src/film-player.ts";
import { partsOf } from "../src/film-write.ts";
import { filmNow, getFilmPlan } from "../src/film-store.ts";
import { swapIn } from "../src/film-swap-store.ts";
import { renderHear } from "../src/ui/pages/film-hear.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

const SCRIPT = `# The start

The first thing said in the film.
[photo: a farm at dawn | https://example.org/farm]

The second thing said in the film.

# The end

The third thing said in the film.

The last thing said in the film.`;
async function world() {
  const raw = new DatabaseSync(":memory:"); realSchema(raw); raw.exec("PRAGMA foreign_keys = OFF");
  const db = fakeD1(raw) as unknown as D1Database;
  raw.prepare("INSERT INTO v2_users (id, email, plan, is_owner, created_at) VALUES ('ann', 'ann@example.invalid', 'studio', 0, 1)").run();
  const chat = connectServer(db, "ann", "grant", "https://aldershot.io", null, null, undefined, async () => {});
  const r = await chat.call("start_film", { title: "F", script: SCRIPT } as never), id = /\/p\/([^/]+)\/film/.exec((r.content as Array<{ text: string }>)[0].text)![1];
  const now = async () => filmNow(db, id, (await getFilmPlan(db, id))!);
  return { db, id, now };
}
const said = (n: Awaited<ReturnType<Awaited<ReturnType<typeof world>>["now"]>>) => n.film.sections.map((s) => [s.title, ...s.blocks.map((b) => b.sound.text)]);

test("every heading and line is listed in order, with how long it is on for", async () => {
  const { now } = await world(), n = await now(), lines = hearLines(n, shotsNow(n));
  assert.deepEqual(lines.map((l) => l.text), ["The start", "The first thing said in the film.", "The second thing said in the film.", "The end", "The third thing said in the film.", "The last thing said in the film."]);
  assert.ok(lines.filter((l) => !l.k.startsWith("#")).every((l) => l.secs > 0 && !l.src), "nothing recorded, so nothing to play, and time held for it");
  const shots = shotsNow(n);
  shots[1] = { ...shots[1], sound: { ...shots[1].sound, take: "/voice/one", from: 0.4, to: 2.1 } };
  const heard = hearLines(n, shots).filter((l) => l.src);
  assert.deepEqual(heard.map((l) => [l.text, l.src, l.from, l.to]), [["The second thing said in the film.", "/voice/one", 0.4, 2.1]]);
});

test("a line moved into another section, and one taken out, change the film and nothing else on the lines that stay", async () => {
  const { db, id, now } = await world(), n = await now(), k = hearLines(n, shotsNow(n)).map((l) => l.k);
  const script = inOrder(n, [k[0], k[2], k[3], k[4], k[1]]);
  await swapIn(db, id, script, "F", Date.now(), true);
  const after = await now();
  assert.deepEqual(said(after), [["The start", "The second thing said in the film."], ["The end", "The third thing said in the film.", "The first thing said in the film."]]);
  const was = partsOf(n).find((p) => p.text.startsWith("The first"))!.text, is = partsOf(after).find((p) => p.text.startsWith("The first"))!.text;
  assert.match(was, /a farm at dawn \| https:\/\/example\.org\/farm/);
  assert.equal(is, was, "the line took its picture with it");
});

test("a section with every line gone goes too, and the same order gives the same film", async () => {
  const { db, id, now } = await world(), n = await now(), k = hearLines(n, shotsNow(n)).map((l) => l.k);
  await swapIn(db, id, inOrder(n, k), "F", Date.now(), true);
  assert.deepEqual(said(await now()), said(n));
  const m = await now(), k2 = hearLines(m, shotsNow(m)).map((l) => l.k);
  assert.doesNotMatch(inOrder(m, [k2[0], k2[3], k2[4], k2[5]]), /# The start/);
  await swapIn(db, id, inOrder(m, [k2[0], k2[3], k2[4], k2[5]]), "F", Date.now(), true);
  assert.deepEqual(said(await now()).map((s) => s[0]), ["The end"]);
});

test("an order that isn't this film's is refused", async () => {
  const { now } = await world(), n = await now(), k = hearLines(n, shotsNow(n)).map((l) => l.k);
  assert.equal(inOrder(n, [...k, k[1]]), "odd");
  assert.equal(inOrder(n, [k[0], "s9:4"]), "odd");
  assert.equal(inOrder(n, [k[0], k[3]]), "empty");
});

test("the page's own script is one the browser can read, and what a line says can't end it", async () => {
  const html = renderHear({ projectId: "p", title: "F", rev: "r", lines: [{ k: "#s1", text: "A", secs: 0 }, { k: "s1:0", text: "<b>x</b>", secs: 2 }] });
  const js = /<script>([\s\S]*)<\/script>/.exec(html)![1];
  assert.doesNotThrow(() => new Function(js));
  assert.ok(html.includes("&lt;b&gt;x"));
});
