/**
 * THE MANUAL (src/ui/pages/manual.ts), held to the canvas's two live examples
 * and to what the build does.
 *
 * "Two of the examples below are live — the same engine as the Studio." So
 * the rules example is cut by src/rules.ts and checked here against the
 * canvas's own engine (design/canvas/footage.js) for every way the four
 * switches can be set, and the search against the canvas's searchLines. And
 * the page says less than the canvas wherever the build does less: no prices
 * for pictures nothing generates, no cue sheet, no ledger, Planned where a
 * chapter or a state isn't built.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { askAnswer, askTerms, renderManual, rulesState } from "../src/ui/pages/manual.ts";
import { SAMPLE_CLIPS, SAMPLE_SEED, SAMPLE_TRANSCRIPTS } from "../src/sample-vlogs.ts";

type Canvas = {
  compute: (rules: unknown[]) => { secs: number; rows: Array<{ kind: string; voice?: boolean }> };
  fmt: (n: number) => string;
  SEED: Array<Record<string, unknown>>;
  CLIPS: unknown[];
  TRANSCRIPTS: unknown;
  searchLines: (q: string, mode: string) => Array<{ src: string; line: { t: string }; mid: string }>;
};
/* By URL, so the typechecker doesn't go looking for the prototype's types: it has none. */
const canvas = (await import(new URL("../design/canvas/footage.js", import.meta.url).href)) as Canvas;

const page = (signedIn = false, limitUsd = 50) => renderManual({ signedIn, email: signedIn ? "sam@example.com" : null, limitUsd });

test("the sample vlogs are the canvas's, verbatim", () => {
  assert.deepEqual(SAMPLE_CLIPS, canvas.CLIPS);
  assert.deepEqual(SAMPLE_SEED, canvas.SEED);
  assert.deepEqual(SAMPLE_TRANSCRIPTS, canvas.TRANSCRIPTS);
});

test("Rules make the cut: every setting of the four switches cuts as the canvas's engine does", () => {
  for (let off = 0; off < 16; off++) {
    const ours = rulesState(off);
    const R = canvas.compute(canvas.SEED.map((r, i) => ({ ...r, on: !(off & (1 << i)) })));
    assert.equal(ours.len, canvas.fmt(R.secs), `off=${off}`);
    const clips = R.rows.filter((r) => r.kind === "clip").length, gaps = R.rows.filter((r) => r.voice).length;
    assert.equal(ours.what, `${clips} of 14 moments${gaps ? ` · ${gaps} spaces to camera` : ""}`, `off=${off}`);
    assert.equal(ours.strip.length, R.rows.length, `off=${off}`);
    assert.deepEqual(ours.rules.map((r) => r.on), [0, 1, 2, 3].map((i) => !(off & (1 << i))));
  }
  /* All on is the sample cut, and that's what the page shows before anything is pressed. */
  const all = rulesState(0);
  assert.equal(all.len, "5:59");
  assert.equal(all.what, "8 of 14 moments · 4 spaces to camera");
  assert.deepEqual(all.rules.map((r) => r.effect), ["Keeps 8 moments", "Takes out 3", "Runs one thread at a time", "4 spaces for you"]);
  const html = page();
  assert.ok(html.includes(">5:59<") && html.includes("8 of 14 moments · 4 spaces to camera"));
  assert.equal(rulesState(1).rules[0].effect, "Off — doing nothing");
  /* All sixteen go to the page, so a switch only chooses among cuts the engine made. */
  const data = JSON.parse(/<script type="application\/json" id="mn-data">([\s\S]*?)<\/script>/.exec(html)![1]);
  assert.equal(data.states.length, 16);
  assert.deepEqual(data.states[5], JSON.parse(JSON.stringify(rulesState(5))));
});

test("Ask what you said: the canvas's search, the same lines in the same order", () => {
  for (const q of ["money", "the house", "Tuesday nights", "mum", "what did I say about rent", "zebra"]) {
    const ours = askAnswer(q);
    /* The canvas's own stop words (Manual.dc.html), not ours: a change to ours shows up here. */
    const SW = new Set("the a an and of to in on it my me i about what when where did do you your is was".split(" "));
    const q2 = q.trim().split(/\s+/).filter((w) => !SW.has(w.toLowerCase())).join(" ");
    assert.equal(askTerms(q), q2, q);
    const theirs = q2 ? canvas.searchLines(q2, "meaning") : [];
    assert.deepEqual(ours.hits.map((h) => [h.when, h.mid]), theirs.slice(0, 6).map((h) => [`${({ A: "Tuesday", B: "Thursday", C: "Sunday" } as Record<string, string>)[h.src]} ${h.line.t}`, h.mid]), q);
  }
  assert.equal(askAnswer("zebra").line, "Nothing close to that in the three vlogs.");
  assert.equal(askAnswer("  ").line, "Type anything you might have said.");
  assert.match(askAnswer("money").line, /^\d+ times across the three vlogs:$/);
  /* "money" also finds the rent, as the chapter says. */
  assert.ok(askAnswer("money").hits.some((h) => /rent/i.test(h.mid)));
});

test("the page's script parses, and searches with the server's own function", () => {
  const html = page();
  const scripts = [...html.matchAll(/<script type="module">([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  assert.equal(scripts.length, 1);
  const f = join(mkdtempSync(join(tmpdir(), "manual-")), "manual.mjs");
  writeFileSync(f, scripts[0]);
  execFileSync(process.execPath, ["--check", f]);
  assert.ok(scripts[0].includes("const searchLines = function searchLines("), "the search sent as its source");
});

test("twelve chapters, and every one the list names is on the page", () => {
  const html = page();
  const links = [...html.matchAll(/<nav class="mn-nav"[\s\S]*?<\/nav>/g)][0][0].match(/href="#([a-z]+)"/g)!.map((h) => h.slice(7, -1));
  assert.equal(links.length, 12);
  for (const id of links) assert.match(html, new RegExp(`<section id="${id}" class="mn-ch">`), id);
});

test("it says less than the canvas wherever the build does less", () => {
  const html = page();
  assert.doesNotMatch(html, /¢|\$1\.20|per second|Fast\)|Full quality/, "no price for a picture nothing generates");
  assert.doesNotMatch(html, /could be generated|generated pictures are made/);
  assert.doesNotMatch(html, /cue sheet|The ledger/i, "no file the package doesn't have");
  assert.doesNotMatch(html, /a reel of what it did|A reel of everything/);
  assert.doesNotMatch(html, /Where it shows|A little<|what the pictures can cost/, "no budget for pictures");
  assert.doesNotMatch(html, /what was generated and how it’s labelled/);
  assert.match(html, />Generated<\/span><span[^>]*>Planned</);
  assert.match(html, /<section id="tell" class="mn-ch">[\s\S]{0,300}>Planned</, "Ways to tell a scene is planned");
  /* Traced is built (src/scout-trace.ts). */
  assert.match(html, />Traced</);
  assert.doesNotMatch(html, />Traced<span[^>]*>Planned</);
  /* Of the canvas's fifteen devices, the ones the player plays are built. */
  assert.deepEqual([...html.matchAll(/title="Built"[^>]*>([^<]+)</g)].map((m) => m[1]), ["Held", "Montage", "Words that move", "Read it on screen", "Speed ramp", "Cut to music", "Cutaways", "Let it breathe"]);
});

test("the bar and the limit: a visitor is offered the way in, and someone signed in their own number", () => {
  const out = page(false, 50);
  assert.match(out, /href="\/signin"[^>]*>Sign in</);
  assert.match(out, /href="\/#start"[^>]*>Start a video</);
  assert.match(out, />\$50</);
  assert.doesNotMatch(out, /href="\/make"/);
  const none = page(true, 0);
  /* The app's own bar, once, and the visitor's not there as well (decision 186). */
  assert.equal([...none.matchAll(/class="bar-row/g)].length, 1, "the app's own bar");
  for (const [to, name] of [["/", "Projects"], ["/footage", "Footage"], ["/make", "New"]]) assert.match(none, new RegExp(`<a[^>]*href="${to}"[^>]*>\\s*(?:<[^>]+>\\s*)*${name}\\s*<`), `${name} is in it`);
  assert.doesNotMatch(out, /class="bar-row/, "a visitor has the public one");
  assert.doesNotMatch(none, />Sign in</);
  assert.match(none, />None</);
  assert.ok(none.includes("You’ve set no generated pictures at all."));
  assert.match(none, /href="\/settings"[^>]*>Change it in Settings</);
});

test("no development note reaches the page, and the notes stay in the source", () => {
  assert.ok(!page().includes("<!--"));
  assert.ok(readFileSync("src/ui/pages/manual.ts", "utf8").includes("<!--"));
});
