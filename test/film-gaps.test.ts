/**
 * THE QUIET IN THE MIDDLE OF WHAT SOMEBODY SAYS (src/film-gaps.ts, decision
 * 257). In the person's terms: he stops and looks at his chat for two seconds
 * in the middle of a quote. I'm told, I can see it both ways, and one press
 * takes the quiet out with every word still there and no jump.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { cutKey, quoteWords } from "../src/clip-words.ts";
import { connectServer, shortSays } from "../src/connect-tools.ts";
import { addFilmClip, type FilmClip } from "../src/film-clips.ts";
import { GAP_AIR_S, gapsIn, gapSecs, withoutGaps } from "../src/film-gaps.ts";
import { pictureLints } from "../src/film-picture-lints.ts";
import { shotsNow } from "../src/film-player.ts";
import { createFilmFromScript, filmNow, getFilmPlan } from "../src/film-store.ts";
import { filmScript } from "../src/film-write.ts";
import { getProject } from "../src/projects.ts";
import { answerTurn, questionsNow, unanswer } from "../src/turn-store.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

const V = "https://www.youtube.com/watch?v=abcdefghijk", Q = "What a rip-off, a complete rip-off. Everyone must go there and they know it sucks.";
const QUOTE = `"${Q}"\n[clip: After the wash | ${V} | 7:20-7:29 | A | free | crop 10 0 90 80 | own sound]`;
/** Its words in a file that starts three seconds before the part: two seconds of nothing after the first sentence. */
const SAID = quoteWords(Q), FIRST = quoteWords("What a rip-off, a complete rip-off.").length, TIMES = SAID.map((_, i) => (i < FIRST ? 3.2 + i * 0.3 : 7.5 + (i - FIRST) * 0.3));
const QUIET: Array<[number, number]> = [[4.1, 4.3], [5.4, 7.4]];

async function world(extra = "", quiet = QUIET) {
  const raw = new DatabaseSync(":memory:");
  realSchema(raw);
  raw.exec("PRAGMA foreign_keys = OFF");
  const db = fakeD1(raw) as unknown as D1Database, id = await createFilmFromScript(db, "u1", { title: "Wash", script: `# One\n\nHe drives home.\n\n${QUOTE}${extra}\n\nNobody asked.` });
  const now = async () => filmNow(db, id, (await getFilmPlan(db, id))!);
  await addFilmClip(db, { projectId: id, ref: { section: "s1", i: 1 }, key: "u/u1/wash.mp4", mime: "video/mp4", durMs: 60_000, startMs: 3000, ownSound: true, stock: { credit: "A", url: V, licence: "free" } } as unknown as Parameters<typeof addFilmClip>[1]);
  raw.prepare("UPDATE film_clips SET own_sound = 1, quiet = ?, word_cut = ?").run(JSON.stringify(quiet), JSON.stringify({ key: cutKey(Q, 3000, 9), from: 3000, stop: 9, at: Date.now(), in: 3.1, out: 12, heard: TIMES }));
  raw.prepare("UPDATE film_clips SET look = ?").run(JSON.stringify({ stop: 9 }));
  return { raw, db, id, now, project: (await getProject(db, id, "u1"))!, script: async () => filmScript(await now()) };
}

test("a quiet is one between two words that were both found, and long; a breath isn't, nor the silence at either end", () => {
  const c = (more: object = {}, words: object = {}): FilmClip => ({ id: "c", key: "a.mp4", mime: "video/mp4", fromMs: 3000, ownSound: true, quiet: QUIET, look: { stop: 9 }, words: { at: 1, toldMs: 3000, toldStop: null, mid: false, heard: TIMES, ...words }, ...more }) as unknown as FilmClip;
  assert.deepEqual(gapsIn(c(), Q, 9), [{ from: 5.4, to: 7.4, words: FIRST }]);
  assert.equal(gapSecs(gapsIn(c(), Q, 9)), Math.round((2 - 2 * GAP_AIR_S) * 10) / 10);
  assert.deepEqual(gapsIn(c({ quiet: [[1, 3.1], [11.9, 14]] }), Q, 9), [], "before they start and after they finish");
  assert.deepEqual(gapsIn(c({ look: { stop: 3 } }), Q, 9), [], "past where the clip stops");
  assert.deepEqual(gapsIn(c({}, { heard: TIMES.map((t, i) => (i === FIRST - 1 ? null : t)) }), Q, 9), [], "a word that wasn't found could be in it");
  assert.deepEqual(gapsIn(c({}, { guess: true }), Q, 9), []);
  assert.deepEqual(gapsIn(c({ ownSound: false }), Q, 9), []);
  assert.deepEqual(gapsIn(c({ quiet: undefined }), Q, 9), [], "nobody has listened yet");
});

test("ACCEPTANCE: it is found and asked about, one press makes two shots with every word and no quiet, and it can be undone", async () => {
  const w = await world("\n[closer: \"sucks\"]"), before = await w.script(), now = await w.now();
  const f = pictureLints(shotsNow(now)).filter((x) => x.kind === "gap");
  assert.match(f[0]!.text, /^1 clip has a long quiet in the middle/);
  const [q] = await questionsNow(w.db, w.id, now, f, new Set());
  assert.match(q!.ask, /^They stop talking in the middle of this, and 1\.7 seconds could go\.$/);
  assert.deepEqual(q!.options.map((o) => o.label), ["Take the quiet out", "Leave it like this"]);
  const did = (await answerTurn(w.db, w.project, q!, { pick: 0 }))!;
  const after = await w.script();
  assert.ok(after.includes(`"What a rip-off, a complete rip-off."\n[clip: After the wash | ${V} | 7:20-7:22.55 | A | free | crop 10 0 90 80 | own sound]`), after);
  assert.ok(after.includes(`"Everyone must go there and they know it sucks."\n[clip: After the wash | ${V} | 7:24.25-7:29 | A | free | crop 16 4 84 71 | own sound]\n[closer: "sucks"]`), after);
  assert.equal(shortSays(before, after), "", "nothing anybody said has gone");
  assert.equal(pictureLints(shotsNow(await w.now())).filter((x) => x.kind === "gap").length, 0);
  assert.equal(await unanswer(w.db, w.id, did.id), "done");
  assert.equal(await w.script(), before);
});

test("where it can't be put on two shots it isn't offered: several clips under the words", async () => {
  const w = await world(`\n[then: Another | ${V} | 1:00-1:04 | A | free]`);
  assert.equal(withoutGaps(await w.now(), { section: "s1", i: 1 }), null);
});

test("a chat looking at the shot is handed the two shots to put there", async () => {
  const w = await world(), s = connectServer(w.db, "u1", "g1", "https://x.test", async () => new Uint8Array([255, 216])), r = await s.call("look_at_shot", { film_id: w.id, shot: 2 }), said = (r.content[0] as { text: string }).text;
  assert.match(said, /If the person wants 1\.7 seconds of that out, with every word kept, give change_shot this:\n"What a rip-off/);
});
