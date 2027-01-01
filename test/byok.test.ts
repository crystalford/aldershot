/**
 * BRING YOUR OWN KEY (the owner's call of 21 Dec: the site never pays for
 * anyone's Claude). With a person's own key, the work the film rests on and
 * the writing work run on Claude; working out what was meant (route), naming
 * and reading long footage stay on the models measured best for them. These
 * pin which is which, that Scout's reasoning upgrade takes a person's key,
 * that no temperature reaches Claude, and that a chat says when the open
 * model answered.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ANTHROPIC_BEST, ANTHROPIC_WORK, CAPABILITIES, ON_KEY, resolveFor, resolveModel, type Capability } from "../src/models.ts";
import { answeredOpen, OPEN_SAYS } from "../src/talk-stream.ts";
import { OWN_KEY_WHAT } from "../src/ui/pages/settings.ts";

const OWN = { OWN_ANTHROPIC_KEY: "sk-ant-x" };

test("with a person's own key, which work runs on Claude and which stays where it measured best", () => {
  const caps = Object.keys(CAPABILITIES) as Capability[];
  const on = caps.filter((c) => resolveFor(c, OWN).provider === "anthropic").sort();
  assert.deepEqual(on, ["arrange", "classify", "direct", "draw", "edit", "judge", "rules", "scene", "stage"]);
  for (const c of ON_KEY) assert.equal(resolveFor(c, OWN).id, c === "scene" ? ANTHROPIC_BEST : ANTHROPIC_WORK, c);
  for (const c of ["judge", "classify", "direct"] as const) assert.equal(resolveFor(c, OWN).id, ANTHROPIC_BEST, c);
  for (const c of ["route", "name", "read"] as const) assert.equal(resolveFor(c, OWN).provider, "workers-ai", `${c} stays`);
  /* Without a key, all of it is the open model's, as before. */
  for (const c of caps) assert.equal(resolveFor(c, {}).provider, "workers-ai", c);
  /* Claude answers a temperature with a 400: none reaches it, whatever the capability asks for. */
  for (const c of caps) {
    const r = resolveFor(c, OWN);
    if (r.provider === "anthropic") assert.equal(r.temperature, undefined, c);
  }
  assert.equal(CAPABILITIES.stage.temperature, 0, "the director asks for one, and still none reaches Claude");
});

test("Scout's reasoning upgrade takes a person's own key, and the plain read stays", () => {
  assert.equal(resolveModel("reason", OWN, "upgrade").provider, "anthropic");
  assert.equal(resolveModel("reason", {}, "upgrade").provider, "workers-ai");
  assert.equal(resolveModel("reason", OWN, "default").provider, "workers-ai");
});

test("a chat says when the open model answered, and not when Claude did; the key's line says what it reaches", () => {
  assert.equal(answeredOpen({} as never), true);
  assert.equal(answeredOpen(OWN as never), false);
  assert.match(OPEN_SAYS, /open model answered this\. With your own Claude key in Settings, Claude answers\./);
  const idx = readFileSync("src/index.ts", "utf8");
  assert.equal(idx.match(/if \((?:said\.trim\(\) && )?answeredOpen\(env\)\) await w\.write\(enc\.encode\(sse\(\{ note: OPEN_SAYS \}\)\)\);/g)?.length, 2, "both conversations");
  assert.match(readFileSync("src/ui/pages/film-talk.ts", "utf8"), /else if \(m\.note && started\) note = m\.note;/);
  assert.match(readFileSync("src/ui/client.ts", "utf8"), /else if \(m\.note && started\) \{/);
  for (const w of ["the drawings", "Scout", "talking to your video", "Working out what you meant", "reading long footage"]) assert.ok(OWN_KEY_WHAT.includes(w), w);
});
