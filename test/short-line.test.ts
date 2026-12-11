/**
 * A SHORT FROM A LINE OF THE CUT.
 *
 * In the person's terms: press "Make a short" on a line and a short is
 * made. Where that line is part of a moment the library already has, the
 * short is of that moment, and the moment keeps its reason.
 *
 * What was wrong: a line that overlapped an existing moment was not saved
 * (it is the same footage), and then there was nothing to render: the press
 * answered 500, "couldn't make that one". Before a video's moments had
 * their reasons it "worked" by writing "You picked this one." over the
 * moment, which then could never be given its reason by a pass.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { momentForLine } from "../src/projects.ts";

const R = (id: string, a: number, b: number) => ({ id, start_ms: a * 1000, end_ms: b * 1000 });

test("the moment a line belongs to: the one that is the same footage, nearest the line's own size", () => {
  const moments = [R("long", 0, 60), R("tight", 10, 15), R("other", 100, 110)];
  assert.equal(momentForLine(R("line", 10, 14), moments)!.id, "tight", "inside both; the tight one is nearer its size");
  assert.equal(momentForLine(R("line", 20, 50), moments)!.id, "long");
  assert.equal(momentForLine(R("line", 9, 16), moments)!.id, "tight", "a line a little wider than a moment is still that moment");
  assert.equal(momentForLine(R("line", 101, 109), moments)!.id, "other");
  /* Not the same footage: nothing. */
  assert.equal(momentForLine(R("line", 70, 80), moments), undefined);
  assert.equal(momentForLine(R("line", 55, 75), moments), undefined, "a quarter of it overlaps, which is not the same footage");
  assert.equal(momentForLine(R("line", 10, 14), []), undefined);
  /* Two that share as much: the earlier. */
  assert.equal(momentForLine(R("line", 10, 20), [R("b", 10, 20), R("a", 10, 20)])!.id, "b");
  assert.equal(momentForLine(R("line", 10, 20), [R("late", 11, 21), R("early", 9, 19)])!.id, "early");
});

test("the route: a short it made before, then the moment the line belongs to, and only then a new moment; never a 500 for a line", () => {
  const index = readFileSync(join(import.meta.dirname, "..", "src", "index.ts"), "utf8");
  const route = index.slice(index.indexOf('app.post("/api/projects/:id/blocks/short"'), index.indexOf("createShortRender(", index.indexOf('app.post("/api/projects/:id/blocks/short"')));
  const order = ["hit ??", "momentForLine(block, existing) ??", "await saveClips("].map((x) => route.indexOf(x));
  assert.ok(order.every((i) => i > 0) && order[0]! < order[1]! && order[1]! < order[2]!, "in that order");
  assert.ok(route.includes('if (!clip) return c.json({ error: "That line couldn’t be made into a short. Make it from its moment, in Footage." }, 422);'));
  assert.doesNotMatch(route, /, 500\)/);
});

/*
 * SEND SCOUT, FROM A CUT WITH NO SENTENCE OF ITS OWN.
 *
 * In the person's terms: on a cut of one video, the Scout panel asks what
 * the video argues before it will send him. It used to send a form the
 * route could not read, and the press landed on a blank page of JSON.
 */
test("the Scout panel asks for a sentence when the cut has none, and the route reads a form as well as JSON", async () => {
  const { renderCut } = await import("../src/ui/pages/cut.ts");
  const base = { projectId: "p1", title: "t", sourceId: null, sourceTitle: null, sourceKey: null, posterKey: null, cuts: [], runtimeMs: 359000, keptCount: 0, plan: "", windowSize: 120, cleanups: { fillers: { found: 0, savedMs: 0 }, pauses: { found: 0, savedMs: 0 } }, beats: [], job: null, addable: [], blockRule: {}, cutLine: "", rules: [], moments: [], passes: [], blocks: [{ id: "s:0", origin: "footage", start_ms: 0, end_ms: 4000, struck: false, text: "a line", words: [], score: null, why: null }] };
  const panel = (html: string) => html.slice(html.indexOf('class="asst-scout"')).split("</section>")[0]!;
  const none = panel(renderCut({ ...base, hasBrief: false } as never));
  assert.match(none, /<form method="post" action="\/api\/projects\/p1\/scout\/runs"[^>]*><input name="brief" required maxlength="300" aria-label="What does this video argue\?" placeholder="What does this video argue\?"/);
  assert.ok(none.indexOf('name="brief"') < none.indexOf('type="submit"'), "the sentence is inside the form its button sends");
  for (const has of [{ hasBrief: true }, {}]) assert.doesNotMatch(panel(renderCut({ ...base, ...has } as never)), /name="brief"/);
  const index = readFileSync(join(import.meta.dirname, "..", "src", "index.ts"), "utf8");
  const route = index.slice(index.indexOf('app.post("/api/projects/:id/scout/runs"'), index.indexOf('app.get("/api/projects/:id/scout/runs/:rid"'));
  assert.ok(route.includes(': await c.req.parseBody().catch(() => ({}));'), "a form's fields are read");
  assert.ok(route.includes("const brief = said(b.brief) || said(project.brief);"));
  assert.ok(route.includes('return asksJson ? c.json({ error: "Scout needs a sentence about what the video argues." }, 400) : c.redirect(`/p/${project.id}/cut`, 303);'), "a person is never shown the JSON");
  assert.ok(index.includes('hasBrief: Boolean((project.brief ?? "").trim()),'));
});
