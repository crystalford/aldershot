/**
 * WHAT IS ASKED FOR IS WHAT IS IN THE FILM. Made-up films, changed at random a
 * step at a time: a shot out, in or moved, a cue put on or taken off, a line
 * said another way. After each, the film's own script says what was asked and
 * nothing else; undone from the panel it is as it was; and put back it is too.
 *
 * Found by it, 28 Dec 2026: a stutter under a quiet shot went on the line
 * above it, where nothing could be edited after; and a clip taken off a line
 * stayed on it, so "Puts a clip on it" could not be undone by itself.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";
import { filmChanges, watchFilm, type WatchStep } from "../src/film-watch.ts";
import { undoOne } from "../src/film-watch-store.ts";
import { createFilmFromScript, filmNow, getFilmPlan } from "../src/film-store.ts";
import { putBack, scriptsBefore, swapIn } from "../src/film-swap-store.ts";
import { scriptToFilm, unquoted } from "../src/film-script.ts";
import type { Redo } from "../src/film-write.ts";

const SAY = ["He told everybody he had never been late.", "Nobody at the desk believed him at all.", "They waited, and then they gave up on him.", "She wrote it down in a small green book.", "It was the third time that week.", "Every one of them had seen it before."];
const HEARD = ["I have never once been late for anything.", "You can't expect other people to judge your work.", "Does she have to do this every morning?"];

/** The same numbers every time, so a failure is one that can be looked at. */
function dice(seed: number) {
  let s = seed, n = 0;
  const R = (k: number): number => { s = (s * 1103515245 + 12345) & 0x7fffffff; return (s >> 8) % k; }, pick = <T>(a: T[]): T => a[R(a.length)];
  const url = (): string => `https://www.youtube.com/watch?v=v${String(++n).padStart(10, "0")}`;
  const word = (w: string, k: number): string => w.split(" ")[k].replace(",", "");
  const shot = (): string => {
    const k = R(10);
    if (k === 8) return `[title: Part ${++n} | 4 seconds]`;
    if (k === 9) return `[quiet: The street ${n} | ${url()} | 0:05-0:09 | A | free]`;
    const heard = k < 3, w = pick(heard ? HEARD : SAY), L = [heard ? `"${w}"` : w, `[clip: It ${n} | ${url()} | 0:10-0:16 | A | free${heard ? `${pick(["", " | hold 1.5"])} | own sound` : pick(["", " | face lock"])}]`];
    if (!heard && !R(3)) L.push(`[then: Two ${n} | ${url()} | 0:20-0:24 | A | free]`);
    if (!R(3)) L.push(`[closer: "${word(w, 1)}"]`);
    if (!heard && !R(3)) L.push(pick(["[stutter]", "[light sweep]"]));
    if (!R(4)) L.push(`[circle: the face | "Howard" | on "${word(w, 1)}"]`);
    if (!R(5)) L.push(pick(["[no music]", "[music up]", "[sound out]"]));
    return L.join("\n");
  };
  return { R, pick, shot };
}
/** Whatever order a shot's cues are written in, they are the same shot. */
const flat = (parts: string[]): string[] => parts.map((p) => p.trim().split("\n").sort().join("\n"));
const lays = (script: string): boolean => { try { scriptToFilm({ script, title: "T" }); return true; } catch { return false; } };
const undoes = (s: WatchStep): Redo => (s.did === "changed" ? { do: "put", find: s.to!, at: s.now!, text: s.from! } : s.did === "new" ? { do: "out", find: s.to!, at: s.now! } : s.did === "out" ? { do: "in", text: s.from!, after: s.after } : { do: "move", find: s.to!, at: s.now!, after: s.after });

test("a quote inside somebody's own words keeps its closing mark, however often it is read back", async () => {
  assert.deepEqual(['"McLuhan: “Television is an x-ray.”"', "“The countdown reaches zero.”", '"He was never late,"', '"He said “no” and left."', '"I was “late'].map(unquoted), ["McLuhan: “Television is an x-ray.”", "The countdown reaches zero.", "He was never late,", "He said “no” and left.", "I was “late"]);
});

test("a film changed at random is what was asked for each time, and each change undone by itself or put back is the film before it", async () => {
  const { R, pick, shot } = dice(7), seen = { asked: 0, undone: 0, back: 0 };
  for (let f = 0; f < 90; f++) {
    const script = Array.from({ length: 4 + R(6) }, shot).join("\n\n");
    if (!lays(script)) continue;
    const raw = new DatabaseSync(":memory:"); realSchema(raw); raw.exec("PRAGMA foreign_keys = OFF");
    const db = fakeD1(raw) as unknown as D1Database, id = await createFilmFromScript(db, "u1", { title: "T", script });
    let t = Date.now();
    const now = async () => watchFilm(await filmNow(db, id, (await getFilmPlan(db, id))!)), parts = async (): Promise<string[]> => (await now()).shots.map((s) => s.t);
    for (let k = 0; k < 5; k++) {
      const was = await now(), S = was.shots.map((s) => s.t), N = [...S], i = R(N.length), act = R(6);
      if (act === 0) { if (N.length < 3) continue; N.splice(i, 1); }
      else if (act === 1) { const [m] = N.splice(i, 1); N.splice(R(N.length + 1), 0, m); }
      else if (act === 2) N.splice(i, 0, shot());
      else if (act === 3) { const c = pick(["[stutter]", "[no music]", "[light sweep]", "[music up]"]); if (N[i].includes(c) || (/music\]|sound out/.test(N[i]) && /music/.test(c)) || /\[music up/.test(N[i])) continue; N[i] += `\n${c}`; }
      else if (act === 4) { const L = N[i].split("\n"); if (L.length < 2) continue; const j = 1 + R(L.length - 1); if (L[0].startsWith('"') && L[j].startsWith("[clip")) continue; L.splice(j, 1); N[i] = L.join("\n"); }
      else N[i] = N[i].replace(/^([A-Z][^\n]*)\n/, () => `${pick(SAY)}\n`);
      const next = N.join("\n\n");
      if (next === S.join("\n\n") || !lays(next)) continue;
      const about = `film ${f}, change ${k}:\n${S.join("\n\n")}\n--- asked for\n${next}\n---`;
      await swapIn(db, id, next, "T", (t += 10), true);
      const is = await now();
      assert.deepEqual(flat(is.shots.map((s) => s.t)), flat(N), about); seen.asked++;
      const { steps } = filmChanges(was, is, 12), how = R(3);
      if (how === 0 && steps.length === 1 && steps[0].did !== "film") {
        assert.equal(await undoOne(db, { id, title: "T" }, undoes(steps[0]), { k: steps[0].was ?? "" }, (t += 10)), true, about);
        assert.deepEqual(flat(await parts()), flat(S), `undone, ${about}`); seen.undone++;
      } else if (how === 1) {
        await putBack(db, id, (await scriptsBefore(db, id))[0].id, (t += 10));
        assert.deepEqual(flat(await parts()), flat(S), `put back, ${about}`); seen.back++;
      }
    }
  }
  assert.ok(seen.asked > 150 && seen.undone > 30 && seen.back > 40, JSON.stringify(seen));
});
