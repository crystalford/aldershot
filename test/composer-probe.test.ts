/**
 * THE PROBE MUST NOT BE THE ACTION.
 *
 * The composer has one field and one key. Enter sends, and only the server
 * knows whether what you typed was "what do I have about the gym" or "cut the
 * hedges" — src/intent.ts owns that rule, deliberately, so there is one copy
 * of it and it is not in the untypechecked client.
 *
 * So the client has to ASK the server which it was. The first version asked
 * /api/begin, because /api/begin already applies the rule. /api/begin also
 * ASSEMBLES: every instruction typed with no video picked built a project,
 * returned it, was read as "not a question", and then had "Which video?" put
 * up over the top of it. A project per press of Enter, made behind the
 * person's back and never mentioned. Caught by counting rows either side of
 * one keypress in a browser — 4 before, 5 after.
 *
 * The fix was to probe a route that reads and never writes. These tests pin
 * that it stays one, because the failure is silent: the product works, and
 * the only symptom is a library filling up with projects nobody made.
 *
 * SOURCE-LEVEL, because src/index.ts cannot be imported by a test — its
 * import graph reaches the Workers bindings (see test/receipt-json.test.ts,
 * which says the same thing and builds a miniature app instead). A wiring
 * claim is what the `reachable` and `wired` fidelity rules are, and this is
 * one of those: it asks which door a sentence goes through, not what comes
 * back when it gets there.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dirname, "..");
const client = readFileSync(join(root, "src/ui/client.ts"), "utf8");
const index = readFileSync(join(root, "src/index.ts"), "utf8");

/** The body of `window.tryAnswering`, which is the probe and nothing else. */
function probe(): string {
  const open = client.indexOf("window.tryAnswering = async function");
  assert.notEqual(open, -1, "window.tryAnswering is gone — the composer no longer asks before it acts");
  /* To the end of the function expression: the assignment ends at `};` on its
     own indentation, which is the first one at two spaces after `open`. */
  const end = client.indexOf("\n  };", open);
  assert.ok(end > open, "could not find the end of tryAnswering");
  return client.slice(open, end);
}

/** A route handler's body, from its registration to the next one. */
function handler(path: string): string {
  const open = index.indexOf(`app.post("${path}"`);
  assert.notEqual(open, -1, `${path} is not registered any more`);
  const next = index.indexOf("\napp.", open + 1);
  assert.ok(next > open, `could not find the end of the ${path} handler`);
  return index.slice(open, next);
}

test("ACCEPTANCE: the composer's probe does not go to the route that assembles", () => {
  const p = probe();
  assert.ok(p.includes('"/api/ask"'), "the probe should ask /api/ask, which reads and never writes");
  assert.ok(
    !p.includes("/api/begin"),
    "the probe must not go through /api/begin: that route assembles, so probing it makes a project out of every instruction",
  );
});

test("ACCEPTANCE: the probe says it only wants an answer if it was a question", () => {
  /*
   * Without the flag the route answers everything, which is right for search
   * in Footage ("gym" is no question) and wrong here: the composer needs to
   * be told "that was an instruction" so it can get on with it.
   */
  assert.ok(probe().includes("onlyIfQuestion"), "the probe must send onlyIfQuestion");
});

test("ACCEPTANCE: /api/ask refuses a non-question under the flag, before it spends anything", () => {
  const h = handler("/api/ask");
  const guard = h.indexOf("onlyIfQuestion && !asksAQuestion");
  assert.notEqual(guard, -1, "/api/ask no longer applies src/intent.ts's rule when asked to");
  const answers = h.indexOf("await ask(");
  assert.notEqual(answers, -1, "/api/ask no longer answers anything");
  assert.ok(
    guard < answers,
    "the flag is checked after the question has already been answered, so the probe costs a retrieval every time somebody types an instruction",
  );
});

test("ACCEPTANCE: /api/ask writes nothing", () => {
  /*
   * The whole reason it is safe to offer a half-finished sentence to this
   * route. If it ever starts writing, the probe is an action again and the
   * bug above comes back wearing a different route's name.
   */
  const h = handler("/api/ask");
  for (const write of ["INSERT ", "insert into", "UPDATE ", "update ", "DELETE ", "delete from"]) {
    assert.ok(
      !h.toLowerCase().includes(write.toLowerCase()),
      `/api/ask contains "${write.trim()}" — a route the composer probes with every sentence must not write`,
    );
  }
});

test("ACCEPTANCE: Footage search is not caught by the flag", () => {
  /*
   * Invariant-adjacent: search is the other half of the owner's own split —
   * "either I should request that, or use the search tool in the footage."
   * A search term is not a question and must still be answered, so the gate
   * is on the REQUEST and never on the route.
   */
  const h = handler("/api/ask");
  assert.ok(
    /body\?\.onlyIfQuestion/.test(h),
    "the gate must read the flag off the request, so a caller that does not send it still gets an answer",
  );
});

test("the composer has one send, not a choice between two", () => {
  /* The owner's words: the Ask / Run it split "is wrong". Ask is gone, and
     with it the handler that was the only thing left referring to it. */
  assert.ok(!client.includes("askBtn"), "client.ts still binds askBtn, a button no page renders");
  const home = readFileSync(join(root, "src/ui/pages/home.ts"), "utf8");
  assert.ok(!home.includes('id="askBtn"'), "the home composer still renders an Ask button");
});

test("Enter sends, and Shift+Enter does not", () => {
  /*
   * "like and if i write something and press enter it should send." The pair
   * matters: a composer that sends on every Enter cannot be typed into in
   * more than one line, and this one is a textarea.
   */
  /* The composer's own binding, not one of the five other `$("#brief")`s:
     anchored on the comment above the handler, which names the behaviour. */
  const open = client.indexOf("ENTER SENDS. Shift+Enter writes a new line.");
  assert.notEqual(open, -1, "the composer's Enter handler and its reason are both gone");
  const key = client.indexOf('brief?.addEventListener("keydown"', open);
  assert.ok(key > open && key - open < 1200, "the comment is no longer above a keydown on #brief");
  const block = client.slice(key, key + 400);
  assert.ok(/Enter/.test(block), "the composer's keydown does not look at Enter");
  assert.ok(
    /shiftKey/.test(block),
    "the composer sends on Enter without checking Shift, so the textarea cannot hold a second line",
  );
});
