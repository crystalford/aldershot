/** KEEP THIS (decision 219): a shot somebody is happy with isn't changed by asking for something else, in the app or from a chat; it can be moved, and their own hand still changes it. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { connectServer } from "../src/connect-tools.ts";
import { editFilm, KEPT_SAYS } from "../src/film-edit-run.ts";
import { isKept, keptTouched } from "../src/film-keep-shot.ts";
import { moveScript } from "../src/film-move.ts";
import { changeOver } from "../src/film-over-change.ts";
import { filmNow, getFilmPlan } from "../src/film-store.ts";
import { swapIn } from "../src/film-swap-store.ts";
import { filmScript, partsOf } from "../src/film-write.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

const SCRIPT = "# One\n\nThe grass held the soil.\n[clip: Grass | https://example.org/a | 0:01-0:05 | A | public domain]\n\nThen came the plough.\n[clip: Plough | https://example.org/b | 0:01-0:05 | A | public domain]\n\n[quiet: The road | https://example.org/c | 0:01-0:05 | A | public domain | 4 seconds]";
async function world() {
  const raw = new DatabaseSync(":memory:");
  realSchema(raw);
  raw.exec("PRAGMA foreign_keys = OFF");
  const db = fakeD1(raw) as unknown as D1Database, s = connectServer(db, "u1", "g1", "https://aldershot.test");
  await s.call("start_film", { title: "Kept", script: SCRIPT });
  const id = (raw.prepare("SELECT project_id AS id FROM film_plans").get() as { id: string }).id, now = async () => filmNow(db, id, (await getFilmPlan(db, id))!), sec = (await now()).film.sections[0].id;
  const press = async (does: string, i: number) => changeOver(db, { id, title: "Kept" }, (await getFilmPlan(db, id))!, { section: sec, i }, { does, text: "", on: "", k: 0 });
  const chat = async (tool: string, a: Record<string, unknown>) => { const r = await s.call(tool, { film_id: id, ...a }); return { bad: Boolean(r.isError), text: (r.content[0] as { text: string }).text }; };
  const say = async (said: string, i: number) => editFilm(db, { userId: "u1", project: { id, title: "Kept" }, said, at: `${sec}:${i}`, quick: true });
  return { db, id, sec, now, press, chat, say, script: async () => filmScript(await now()) };
}

test("pressed, it is in the script and nowhere else, on a quiet shot as well; pressed again, it is gone", async () => {
  const w = await world(), was = await w.script();
  await w.press("keep", 1); await w.press("keep", 2);
  assert.deepEqual(partsOf(await w.now()).map((p) => isKept(p.text)), [false, true, true]);
  /* Laid out again from its own script, they are still kept. */
  await swapIn(w.db, w.id, await w.script(), "Kept", Date.now(), true);
  assert.deepEqual(partsOf(await w.now()).map((p) => isKept(p.text)), [false, true, true]);
  await w.press("keep-off", 1); await w.press("keep-off", 2);
  assert.equal(await w.script(), was);
});

test("ACCEPTANCE: a chat can't change it, by the shot or by the whole script, and is told why; the rest it can", async () => {
  const w = await world();
  await w.press("keep", 1);
  const was = await w.script();
  for (const [tool, a] of [
    ["change_shot", { shot: 2, starts: "Then came", text: "Then came the big plough." }],
    ["change_script", { script: was.replace("Then came the plough.", "Then came the big plough.") }],
    ["change_script", { script: was.replace("0:01-0:05 | A | public domain]\n[keep this]", "0:02-0:05 | A | public domain]\n[keep this]") }],
    ["change_script", { script: was.replace("\n[keep this]", "") }],
    ["change_script", { script: "# One\n\nThe grass held the soil." }],
    ["preview_script_change", { script: "# One\n\nThe grass held the soil." }],
  ] as const) {
    const r = await w.chat(tool, a);
    assert.ok(r.bad && /to be kept as it is, so nothing was changed: “Then came the plough\.”/.test(r.text), `${tool}: ${r.text}`);
    assert.equal(await w.script(), was);
  }
  assert.ok(!(await w.chat("change_shot", { shot: 1, starts: "The grass", text: "The grass held it all." })).bad);
  const now = await w.script(), [a, b] = partsOf(await w.now()).map((p) => p.text);
  assert.ok(!(await w.chat("change_script", { script: now.replace(a, "@").replace(b, a).replace("@", b) })).bad, "moved, it is still itself");
});

test("said in the box, it is left and said to be; moved by hand it stays kept; their own hand still changes it", async () => {
  const w = await world();
  await w.press("keep", 1);
  const was = await w.script(), got = await w.say("light sweep", 1) ?? await w.say("let it land", 1);
  assert.deepEqual(got, { says: KEPT_SAYS, did: false });
  assert.equal(await w.script(), was);
  assert.equal((await w.say("let it land", 0))?.did, true);
  const moved = moveScript(await w.now(), `${w.sec}:1`, { before: `${w.sec}:0` }) as string;
  assert.deepEqual(keptTouched(await w.now(), moved), []);
  await w.press("land", 1);
  assert.match(await w.script(), /plough\.[\s\S]*\[let it land\]\n\[keep this\]/);
});
