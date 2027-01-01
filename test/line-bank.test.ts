/**
 * YOUR BEST LINES (decision 234), in the person's terms: whole sentences that
 * stand by themselves, from the good parts of my own videos, by idea; which I
 * have used; which are about me; and the ones I tick are a video.
 */
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { scriptToFilm } from "../src/film-script.ts";
import { createFilmFromScript } from "../src/film-store.ts";
import { aboutYou, bankScript, bankView, byIdea, lineBank, linesIn, NO_IDEA } from "../src/line-bank.ts";
import { renderBank } from "../src/ui/pages/line-bank.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

const A = "Every greenhouse in this town was a peach orchard forty years ago.", B = "My father never once told me what he did at work.", C = "The trucks leave before anybody in the offices has woken up.";
function world() {
  const raw = new DatabaseSync(":memory:");
  realSchema(raw);
  raw.exec("PRAGMA foreign_keys = OFF");
  const video = (id: string, who = "me") => raw.prepare("INSERT INTO sources (id, user_id, title, origin, r2_key, created_at) VALUES (?, ?, ?, 'upload', 'k', 1)").run(id, who, `Drive ${id}`);
  const part = (id: string, src: string, quote: string, o: { score?: number; who?: string; at?: number } = {}) => raw.prepare("INSERT INTO v2_clips (id, user_id, source_id, start_ms, end_ms, quote, score, frame_r2_key, origin, created_at) VALUES (?, ?, ?, ?, 9999, ?, ?, 'f', 'auto', 1)").run(id, o.who ?? "me", src, o.at ?? 60_000, quote, o.score ?? 90);
  const words = (src: string, text: string, from: number) => raw.prepare("INSERT INTO segments (id, source_id, idx, start_ms, end_ms, text, words) VALUES (?, ?, 0, 0, 1, ?, ?)").run(`g-${src}`, src, text, JSON.stringify(text.split(" ").map((w, i) => ({ w, s: from + i * 0.5, e: from + i * 0.5 + 0.4 }))));
  return { raw, db: fakeD1(raw) as unknown as D1Database, video, part, words };
}

test("a line is a whole sentence that needs nothing before it, says something, and isn't a question, a hedge or about the recording", () => {
  assert.deepEqual(linesIn(`Okay. ${A} He said that to me once in the truck on the way home. And that is why the whole place smells like it. What would you even do with a place like that now? I was there.`), [A]);
  assert.deepEqual(linesIn("so it was the thing that it was and it was like that for"), []);
  assert.equal(linesIn(`${A} ${B} ${C}`).length, 2, "two from one stretch at most");
  assert.deepEqual([aboutYou(A), aboutYou(B), aboutYou("It told me the truth about the town.")], [false, true, false]);
});

test("ACCEPTANCE: from the good parts of my own videos only, once each, by idea, with what is used and what is about me", async () => {
  const w = world();
  w.video("s1"); w.video("s2", "her");
  w.part("c1", "s1", A); w.part("c2", "s1", B); w.part("c3", "s1", C); w.part("c4", "s1", A, { at: 90_000 }); w.part("dull", "s1", "Nothing in this stretch of the road was worth the gas money.", { score: 30 }); w.part("hers", "s2", "The harbour lights stay on all night for boats that never come.", { who: "her" });
  w.raw.exec("INSERT INTO v2_threads (id, user_id, name, created_at) VALUES ('t1', 'me', 'What the town was', 1); INSERT INTO v2_clip_threads (clip_id, thread_id, confidence) VALUES ('c1', 't1', 0.9), ('c3', 't1', 0.8)");
  await createFilmFromScript(w.db, "me", { title: "Used", claim: "", script: `# One\n\n${C}` });
  const { lines } = await lineBank(w.db, "me");
  assert.deepEqual(lines.map((l) => [l.text, l.idea, l.you, l.used]), [[A, "What the town was", false, false], [B, NO_IDEA, true, false], [C, "What the town was", false, true]]);
  const see = (show?: string, about?: string) => byIdea(lines, bankView(show, about)).map((g) => [g.idea, g.lines.map((l) => l.text)]);
  assert.deepEqual(see(), [["What the town was", [A, C]], [NO_IDEA, [B]]]);
  assert.deepEqual(see("unused", "noticed"), [["What the town was", [A]]]);
  assert.deepEqual(see("used"), [["What the town was", [C]]]);
  assert.deepEqual(see("x", "you"), [[NO_IDEA, [B]]]);
  const more = (n: number) => lines.concat(Array.from({ length: n }, (_, i) => ({ ...lines[1], id: `x${i}` })));
  assert.deepEqual(byIdea(more(5), bankView("all", "all")).map((g) => g.idea), ["What the town was", NO_IDEA], "what has no idea is last, however much of it there is");
  const html = renderBank(lines, bankView("all", "all"));
  assert.ok(html.includes("/sources/s1?t=60") && html.split('name="line"').length - 1 === 3);
  assert.ok(renderBank([], bankView("all", "all")).includes("There are none yet."));
});

test("the ones ticked are a script that can be laid out, each the clip it was said in from its first word to its last; words that can't be found are left out", async () => {
  const w = world();
  w.video("s1"); w.part("c1", "s1", A); w.part("c2", "s1", B);
  w.words("s1", `Well anyway. ${A} And then we left.`, 58);
  const { lines } = await lineBank(w.db, "me"), { script, lost } = await bankScript(w.db, "me", lines, "https://aldershot.io");
  assert.equal(lost, 1);
  const m = /https:\/\/aldershot\.io\/sources\/s1 \| (\d+):([\d.]+)-(\d+):([\d.]+) \|/.exec(script)!;
  assert.ok(m, script);
  const a = Number(m[1]) * 60 + Number(m[2]), b = Number(m[3]) * 60 + Number(m[4]);
  assert.ok(Math.abs(a - 59) < 0.2 && Math.abs(b - (59 + 11 * 0.5 + 0.4)) < 0.3, `${a} ${b}`);
  const film = scriptToFilm({ title: "My lines", script });
  assert.equal(film.plan.sections[0].blocks[0].sound.mode, "sync");
  assert.equal((await bankScript(w.db, "me", lines.slice(1), "https://aldershot.io")).script, "");
});
