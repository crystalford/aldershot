/**
 * THE OPENING LINE SAYS HOW THE SENTENCE WAS READ (src/assemble.ts readBack
 * and the three places it is fed), and the home picker says what it is doing
 * while that happens (src/ui/client.ts).
 *
 * A first sentence is read into rules by patterns, or by a model when the
 * patterns miss. Either reading can be wrong, and until this the only place
 * to find out was the Rules lens. Held: what is said back is only what the
 * sentence added, in the rules' own sentences; the defaults and our own
 * default length are never claimed as the person's; and a sentence with no
 * rule in it still says so.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { readBack } from "../src/assemble.ts";

test("what was taken is said in the rules' sentences, in the order taken; nothing taken says so, or says nothing", () => {
  assert.equal(readBack([], ""), "");
  assert.equal(readBack([], "Nothing in that changes the cut."), " — Nothing in that changes the cut.");
  assert.equal(
    readBack([{ text: "Keep the strong moments." }, { text: "Keep it under 3 minutes." }], ""),
    " — From what you typed: Keep the strong moments. Keep it under 3 minutes.",
  );
  /* Something was read: the "nothing was read" sentence is never added to it. */
  assert.equal(readBack([{ text: "Run it as it happened." }], "Nothing in that changes the cut."), " — From what you typed: Run it as it happened.");
  /* A rule with no sentence isn't said as an empty one. */
  assert.equal(readBack([{ text: "" }, { text: " Lead with the strongest thing. " }], ""), " — From what you typed: Lead with the strongest thing.");
  assert.equal(readBack([{ text: "" }], "Nothing."), " — Nothing.");
});

test("only what the sentence added: not a rule the defaults had, and a length only when the person wrote one", () => {
  const src = readFileSync("src/assemble.ts", "utf8");
  const fn = src.slice(src.indexOf("export async function assembleFromLibrary("));
  assert.match(fn, /if \(!same\) \{\s*rules = applyRule\(rules, \{ \.\.\.r, id: ruleKey\(r\) \}\);\s*took\.push\(r\);\s*\}/);
  assert.match(fn, /rules = applyRule\(rules, cap\);[\s\S]{0,220}if \(target\.said\) took\.push\(cap\);/);
  assert.equal(fn.split("took.push(").length - 1, 2, "nothing else is claimed as theirs");
  /* It rides on the opening line, after where the moments came from. */
  assert.match(fn, /" · your most recent"\) \+[\s\S]*?readBack\(took, /);
});

test("the home picker says what it is doing, stops taking presses, and puts both back when it fails", () => {
  const client = readFileSync("src/ui/client.ts", "utf8");
  const at = client.indexOf("IT SAYS WHAT IT IS DOING");
  assert.ok(at > 0);
  const body = client.slice(at, at + 2200);
  /* By id. "div > div" from the picker matches the card itself, and writing the heading there replaced the whole list. */
  assert.match(body, /const head = box\.querySelector\("#pick-source-head"\);/);
  assert.match(client, /<div id="pick-source-head" [^>]*>Which video\?<\/div>/);
  assert.match(body, /head\.textContent = row\.getAttribute\("data-source"\) \? "Opening it…" : "Reading what you asked for and pulling the moments that match…";/);
  assert.match(body, /list\.style\.pointerEvents = "none";/);
  const fail = body.slice(body.indexOf("} catch (err) {"));
  assert.match(fail, /if \(head\) head\.textContent = asked;\s*list\.style\.pointerEvents = "";/);
  assert.match(fail, /other\.style\.opacity = "";/);
});
