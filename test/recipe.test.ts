/**
 * THE SAME RULES ON ANOTHER VIDEO (src/recipe.ts).
 *
 * In the person's terms: from a cut's Rules, pick another video and a new
 * cut of it opens with those rules; the cut they came from is untouched;
 * fixes made by hand about this video's moments don't come along; and a
 * video with nothing to cut from makes no empty project.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { carryRules, NO_MOMENTS, NO_RULES, NOTHING_KEPT, useRulesOn } from "../src/recipe.ts";
import { loadRules, saveRules } from "../src/rule-store.ts";
import type { Rule } from "../src/rules.ts";
import type { Env } from "../src/env.ts";
import { COPY_RULES, renderCut, rulesAsText, USE_RULES, USE_RULES_GO, USE_RULES_SAYS } from "../src/ui/pages/cut.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

const RULES: Rule[] = [
  { id: "r-keep", kind: "keep", on: true, words: ["road", "noon", "sponsor"], text: "Keep the journey." },
  { id: "r-order", kind: "order", order: "time", on: true, text: "Run it as it happened." },
  { id: "r-drop", kind: "drop", on: true, words: ["sponsor"], text: "Take out the sponsor read." },
  { id: "r-off", kind: "drop", on: false, words: ["maybe"], text: "Take out the maybes." },
  { id: "r-hand", kind: "keep", on: true, hand: true, cid: "old-1", text: "Keep this one." },
  { id: "r-tied", kind: "must_keep", on: true, cids: ["old-1", "old-2"], text: "Keep these together." } as Rule,
];

test("what travels: every rule about footage in general, as it was; none by hand, none that names a moment", () => {
  const got = carryRules(RULES);
  assert.deepEqual(got.map((r) => r.id), ["r-keep", "r-order", "r-drop", "r-off"]);
  assert.deepEqual(got.map((r) => r.on), [true, true, true, false]);
  assert.deepEqual(got[2].words, ["sponsor"]);
  /* Copies: changing what travelled doesn't change the cut it came from. */
  got[0].on = false;
  assert.equal(RULES[0].on, true);
  assert.deepEqual(carryRules([RULES[4], RULES[5]]), []);
  /* Each reason alone is enough: by hand with no moment named, and a moment named by a rule that isn't by hand. */
  assert.deepEqual(carryRules([{ id: "h", kind: "drop", on: true, hand: true, words: ["x"], text: "By hand." }]), []);
  assert.deepEqual(carryRules([{ id: "c", kind: "keep", on: true, cid: "old-9", text: "Keep that one." }]), []);
  assert.deepEqual(carryRules([{ id: "cs", kind: "keep", on: true, cids: ["old-9"], text: "Keep those." }]), []);
  /* A retired rule arrives retired. */
  assert.equal(carryRules([{ id: "x", kind: "drop", on: false, retired: true, words: ["a"], text: "T." } as Rule])[0].retired, true);
});

const open = () => {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  /* The rules table, as src/schema.ts has it; the helper's schema stops short of it. */
  raw.exec("CREATE TABLE IF NOT EXISTS rules (id TEXT PRIMARY KEY, project_id TEXT NOT NULL, key TEXT NOT NULL, idx INTEGER NOT NULL, kind TEXT NOT NULL, on_ INTEGER NOT NULL, text TEXT, tag TEXT, clip_ids TEXT, ord TEXT, secs REAL, params TEXT, hand INTEGER, wins INTEGER, created_at INTEGER)");
  raw.exec("CREATE TABLE IF NOT EXISTS takes (id TEXT PRIMARY KEY, beat_id TEXT NOT NULL, r2_key TEXT NOT NULL, created_at INTEGER NOT NULL)");
  const db = fakeD1(raw) as unknown as D1Database;
  const env = { DB: db } as unknown as Env;
  raw.prepare("INSERT INTO sources (id, user_id, title, r2_key, transcript_state, created_at) VALUES ('next','u1','Next week','k/next.mp4','ready',1)").run();
  raw.prepare("INSERT INTO sources (id, user_id, title, r2_key, transcript_state, created_at) VALUES ('empty','u1','Nothing read','k/e.mp4','pending',1)").run();
  raw.prepare("INSERT INTO sources (id, user_id, title, r2_key, transcript_state, created_at) VALUES ('ads','u1','All adverts','k/a.mp4','ready',1)").run();
  const moment = (id: string, source: string, at: number, quote: string) =>
    raw.prepare("INSERT INTO v2_clips (id, user_id, source_id, start_ms, end_ms, quote, kept, origin, created_at, deleted_at) VALUES (?,?,?,?,?,?,1,'read',?,NULL)").run(id, "u1", source, at, at + 30_000, quote, at);
  moment("n1", "next", 0, "We set off at six and the road was empty.");
  moment("n2", "next", 30_000, "This week's sponsor is a kettle company.");
  moment("n3", "next", 60_000, "By noon we had reached the falls.");
  moment("a1", "ads", 0, "A word from our sponsor before anything else.");
  return { raw, db, env };
};

test("ACCEPTANCE: a new cut of the other video, produced from these rules; the cut they came from is untouched", async () => {
  const w = open();
  await saveRules(w.db, "old", RULES);
  const made = await useRulesOn(w.env, { userId: "u1", kind: "cut", rules: RULES, source: { id: "next", title: "Next week" } });
  assert.ok("projectId" in made, JSON.stringify(made));
  if (!("projectId" in made)) return;
  assert.deepEqual([made.rules, made.kept], [4, 2]);
  const project = w.raw.prepare("SELECT user_id, title, kind, scope, source_id FROM v2_projects WHERE id = ?").get(made.projectId) as Record<string, unknown>;
  assert.deepEqual({ ...project }, { user_id: "u1", title: "Next week", kind: "cut", scope: '["next"]', source_id: null });
  /* Its rules are the ones that travel, in order, each as it was. */
  const rules = await loadRules(w.db, made.projectId);
  assert.deepEqual(rules.map((r) => [r.id, r.on]), [["r-keep", true], ["r-order", true], ["r-drop", true], ["r-off", false]]);
  /* And the cut is what those rules make of that video: the sponsor read is out, the rest in order. */
  const beats = w.raw.prepare("SELECT clip_id FROM beats WHERE project_id = ? ORDER BY idx").all(made.projectId) as Array<{ clip_id: string }>;
  assert.deepEqual(beats.map((b) => b.clip_id), ["n1", "n3"]);
  /* The cut it came from still has all five rules. */
  assert.equal((await loadRules(w.db, "old")).length, 6);
});

test("nothing to cut from, nothing kept, or nothing that travels: no project is made, and it says which", async () => {
  const w = open();
  const count = () => (w.raw.prepare("SELECT COUNT(*) AS n FROM v2_projects").get() as { n: number }).n;
  assert.deepEqual(await useRulesOn(w.env, { userId: "u1", kind: "cut", rules: RULES, source: { id: "empty", title: "Nothing read" } }), { error: NO_MOMENTS });
  assert.deepEqual(await useRulesOn(w.env, { userId: "u1", kind: "cut", rules: RULES, source: { id: "ads", title: "All adverts" } }), { error: NOTHING_KEPT });
  assert.deepEqual(await useRulesOn(w.env, { userId: "u1", kind: "cut", rules: [RULES[4]], source: { id: "next", title: "Next week" } }), { error: NO_RULES });
  /* Someone else's moments are not this person's footage. */
  assert.deepEqual(await useRulesOn(w.env, { userId: "u2", kind: "cut", rules: RULES, source: { id: "next", title: "Next week" } }), { error: NO_MOMENTS });
  assert.equal(count(), 0);
  assert.deepEqual([NO_MOMENTS, NO_RULES, NOTHING_KEPT], ["That video has no moments to cut from yet. It may still be being read.", "This cut has no rules that would mean anything on another video.", "These rules keep nothing from that video. Switch one off and try again."]);
});

test("the page and the route: the form on the Rules lens when there is a rule to carry and a video to carry it to; the video is the person's own", () => {
  assert.deepEqual([USE_RULES, USE_RULES_GO, USE_RULES_SAYS], ["Use these rules on another video", "Open with these rules", "It opens with these rules applied. Nothing about this cut changes."]);
  const cut = readFileSync("src/ui/pages/cut.ts", "utf8");
  assert.match(cut, /\$\{rulesPanel\(d\.rules, d\.moments\)\}\$\{useRulesForm\(d\)\}/);
  assert.match(cut, /const travel = d\.rules\.filter\(\(r\) => !r\.hand\)\.length;\s*if \(!travel \|\| !d\.addable\.length\) return "";/);
  assert.match(cut, /<form id="use-rules" method="post" action="\/p\/\$\{esc\(d\.projectId\)\}\/rules\/use"/);
  assert.match(cut, /\$\{d\.addable\.map\(\(s\) => `<option data-content value="\$\{esc\(s\.id\)\}">\$\{esc\(s\.title\)\}<\/option>`\)\.join\(""\)\}/);
  assert.match(cut, /\$\{d\.rulesSaid \? `<div data-content class="use-rules-said"/);
  const index = readFileSync("src/index.ts", "utf8");
  const route = index.slice(index.indexOf('app.post("/p/:id/rules/use"'));
  const body = route.slice(0, route.indexOf("\n});"));
  assert.match(body, /if \(!project\) return c\.notFound\(\);/);
  assert.match(body, /await getSource\(c\.env\.DB, f\.source, user\.id\) : null;\s*if \(!source\) return back\("gone"\);/);
  assert.match(body, /useRulesOn\(c\.env, \{ userId: user\.id, kind: project\.kind, rules: await loadRules\(c\.env\.DB, project\.id\), source: \{ id: source\.id, title: source\.title \} \}\);/);
  assert.match(body, /return c\.redirect\(`\/p\/\$\{made\.projectId\}\/cut\?view=rules`, 303\);/);
  /* What it answers comes back as a code, and the page says our sentence for it: nothing typed into an address reaches the page. */
  assert.match(index, /rulesSaid: RULES_SAID\[c\.req\.query\("rules"\) \?\? ""\] \?\? null,/);
  void renderCut;
});

test("Copy as text: the rules as the pane numbers them, a rule that is off saying so, and no fixes by hand", () => {
  const rules = [
    { id: "a", text: "Keep the working out.", on: true, hand: false, effect: "" },
    { id: "h", text: "Keep this one.", on: true, hand: true, effect: "" },
    { id: "b", text: "Take out the sponsor read.", on: false, hand: false, effect: "" },
    { id: "c", text: "Run it as it happened.", on: true, hand: false, effect: "" },
  ];
  assert.equal(rulesAsText(rules), "01 Keep the working out.\n02 Take out the sponsor read. (off)\n03 Run it as it happened.");
  assert.equal(rulesAsText([rules[1]]), "");
  assert.equal(COPY_RULES, "Copy as text");
  const cut = readFileSync("src/ui/pages/cut.ts", "utf8");
  assert.match(cut, /\$\{useRulesForm\(d\)\}\$\{copyRules\(d\)\}/);
  assert.match(cut, /if \(!text\) return "";\s*return `<div style="margin-top:12px"><button type="button" class="rules-copy" data-content data-text="\$\{esc\(text\)\}"/);
  const client = readFileSync("src/ui/client.ts", "utf8");
  const h = client.slice(client.indexOf('document.querySelectorAll(".rules-copy")'));
  const handler = h.slice(0, h.indexOf("\n});") + 5);
  assert.ok(handler.includes('await navigator.clipboard.writeText(btn.getAttribute("data-text") || "");'));
  assert.ok(handler.includes('window.toast("Copied the rules as plain text.");'));
  assert.ok(handler.includes("} catch {") && handler.includes("Couldn't reach the clipboard."));
  assert.ok(!handler.includes("`") && !handler.includes("${"));
});
