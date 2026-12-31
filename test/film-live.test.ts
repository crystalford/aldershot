/**
 * THE FILM PAGE, LIVE.
 *
 * Acceptance in the person's terms: send the crew, stay on the page, and
 * what comes back shows up by itself — without the page being taken away
 * while you are typing or watching, and back where you were when it does
 * change. Underneath: the page asks only while something is under way,
 * never from a hidden tab, and not for ever; asking writes nothing; and the
 * page that comes back is the server's, not something patched in place.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { filmStamp, filmWaiting, saidOf, TAKE_WAIT_MS, type LiveParts } from "../src/film-live.ts";
import { LIVE, liveMarker, livePage, liveScript } from "../src/ui/pages/film-live.ts";
import { renderFilm } from "../src/ui/pages/film.ts";
import { sampleFilmPlan } from "../src/film-store.ts";
import { WIDE_DEFAULT } from "../src/film-wide.ts";

const base = (): LiveParts => ({
  now: { busy: new Set<string>(), finds: [], takes: [], drawings: [], rules: [], wide: { ...WIDE_DEFAULT }, failed: false, missed: [], drawFailed: [] },
  talk: [],
  directions: [],
});
const take = (id: string, at: number, verdict: "fits" | null = null) => ({ id, ref: { section: "s1", i: 0 }, r2Key: "k", durMs: 1, at, verdict: verdict as never, reason: null, measuredMs: verdict ? 900 : null });
const step = (finished: number) => ({ label: "x", kind: "scout" as const, finished, of: 3, state: "working" as const });

test("the same film gives the same stamp; anything the page shows changing changes it", () => {
  const a = filmStamp(base());
  assert.equal(a, filmStamp(base()));
  assert.match(a, /^[0-9a-f]{8}$/);
  const changes: Array<[string, (p: LiveParts) => void]> = [
    ["the crew goes out", (p) => { p.now.busy = new Set(["s1:0"]); }],
    ["a find comes back", (p) => { p.now.finds = [{ ref: { section: "s1", i: 0 }, ledgerId: "l1", at: 1, url: "u", title: null, channel: null, quote: "q", startS: 0 }]; }],
    ["a drawing starts", (p) => { p.now.drawings = [{ id: "d1", ref: { section: "s1", i: 0 }, state: "drawing", drawing: null, why: null, at: 1 }]; }],
    ["a take is recorded", (p) => { p.now.takes = [take("t1", 1)]; }],
    ["a rule is switched", (p) => { p.now.rules = [{ id: "r1", on: false, kind: "drop", section: "s1" }]; }],
    ["a film-wide rule is switched", (p) => { p.now.wide = { ...WIDE_DEFAULT, captions: true }; }],
    ["a run fails", (p) => { p.now.failed = true; }],
    ["Scout comes back without a shot", (p) => { p.now.missed = [{ section: "s1", i: 0 }]; }],
    ["Sketch can't draw one", (p) => { p.now.drawFailed = [{ ref: { section: "s1", i: 0 }, why: "w" }]; }],
    ["something is said", (p) => { p.talk = [{ id: "m1", done: null }]; }],
    ["a line is written another way", (p) => { p.said = saidOf({ sections: [{ id: "s1", title: "One", blocks: [{ sound: { text: "The wind" } }] }] }); }],
    ["a direction starts", (p) => { p.directions = [{ id: "d", done: false, cleared: false, progress: { done: false, steps: [step(0)] } }]; }],
  ];
  const seen = new Set([a]);
  for (const [name, change] of changes) {
    const p = base();
    change(p);
    const s = filmStamp(p);
    assert.ok(!seen.has(s), name);
    seen.add(s);
  }
  /* And the changes within a thing: a drawing finishing, a take measured, an offer answered, a direction moving on. */
  const pair = (one: (p: LiveParts) => void, two: (p: LiveParts) => void, name: string) => {
    const x = base(), y = base();
    one(x); two(y);
    assert.notEqual(filmStamp(x), filmStamp(y), name);
  };
  pair((p) => { p.now.drawings = [{ id: "d1", ref: { section: "s1", i: 0 }, state: "drawing", drawing: null, why: null, at: 1 }]; }, (p) => { p.now.drawings = [{ id: "d1", ref: { section: "s1", i: 0 }, state: "done", drawing: null, why: null, at: 1 }]; }, "a drawing finishes");
  pair((p) => { p.now.takes = [take("t1", 1)]; }, (p) => { p.now.takes = [take("t1", 1, "fits")]; }, "a take is measured");
  pair((p) => { p.talk = [{ id: "m1", done: null }]; }, (p) => { p.talk = [{ id: "m1", done: "Going." }]; }, "an offer is answered");
  pair((p) => { p.directions = [{ id: "d", done: false, cleared: false, progress: { done: false, steps: [step(1)] } }]; }, (p) => { p.directions = [{ id: "d", done: false, cleared: false, progress: { done: false, steps: [step(2)] } }]; }, "a direction moves on");
  pair((p) => { p.directions = [{ id: "d", done: false, cleared: false, progress: { done: true, steps: [step(3)] } }]; }, (p) => { p.directions = [{ id: "d", done: true, cleared: false, progress: { done: true, steps: [step(3)] } }]; }, "a direction is said done");
  /* The order the busy set happens to be in is not a change. */
  const x = base(), y = base();
  x.now.busy = new Set(["s1:0", "s2:1"]); y.now.busy = new Set(["s2:1", "s1:0"]);
  assert.equal(filmStamp(x), filmStamp(y));
});

test("the page asks only while something is under way", () => {
  assert.equal(filmWaiting(base(), 1000), false, "a film at rest is never asked about");
  const busy = base(); busy.now.busy = new Set(["s1:0"]);
  assert.equal(filmWaiting(busy, 1000), true);
  const dir = base(); dir.directions = [{ id: "d", done: false, cleared: true, progress: { done: false, steps: [step(0)] } }];
  assert.equal(filmWaiting(dir, 1000), true, "a direction hidden from the list is still working");
  const done = base(); done.directions = [{ id: "d", done: true, cleared: false, progress: { done: true, steps: [step(3)] } }];
  assert.equal(filmWaiting(done, 1000), false);
  const fresh = base(); fresh.now.takes = [take("t1", 1000)];
  assert.equal(filmWaiting(fresh, 1000 + TAKE_WAIT_MS - 1), true, "a take being measured");
  assert.equal(filmWaiting(fresh, 1000 + TAKE_WAIT_MS), false, "one not measured after ten minutes isn't going to be");
  const measured = base(); measured.now.takes = [take("t1", 1000, "fits")];
  assert.equal(filmWaiting(measured, 1001), false);
});

/* ── the script, against a stand-in page ─────────────────────────────── */

function stage(opts: { waiting?: boolean; saved?: string | null; /** The film's own page, which says where its clips are. */ way?: string } = {}) {
  const marker = /data-stamp="([^"]+)" data-waiting="([01])" data-url="([^"]+)"/.exec(liveMarker("p1", "aaaa1111", opts.waiting ?? true))!;
  const attrs: Record<string, string> = { "data-stamp": marker[1], "data-waiting": marker[2], "data-url": marker[3], ...(opts.way === undefined ? {} : { "data-way": opts.way }) };
  const sent: string[] = [];
  const fns: Record<string, Array<(e: unknown) => void>> = {};
  const showFns: Array<(e: unknown) => void> = [];
  const live = { hidden: true, getAttribute: (k: string) => attrs[k] ?? null, hasAttribute: (k: string) => k in attrs, setAttribute: (k: string, v: string) => { attrs[k] = v; }, querySelector: () => ({ addEventListener: (_: string, f: (e: unknown) => void) => showFns.push(f) }) };
  const box = { value: "" };
  const state = { textContent: "paused" };
  /* The booth's recorder, and a box on the page (the shot page's, the link box). */
  const rec = { on: false };
  const field = { value: "", defaultValue: "" };
  const scenes = ["s1", "s2", "s3"].map((id) => ({ id, open: false, getAttribute: () => id }));
  const store = new Map<string, string>(opts.saved ? [[`film-live:${attrs["data-url"]}`, opts.saved]] : []);
  const doc = {
    hidden: false,
    getElementById: (id: string) => (id === "film-live" ? live : null),
    querySelector: (q: string) => (q === '.blk-rec[data-recording="1"], #rec-room:not([hidden])' || q === "#rec-room:not([hidden])" ? (rec.on ? {} : null) : q.includes("textarea") ? box : q === ".now-state" ? state : null),
    querySelectorAll: (q: string) => (q.includes("input") ? [field] : q.includes("data-card") ? cards : scenes),
    createElement: () => made(), body: { append: (n: ReturnType<typeof made>) => { told.push(n); } },
    addEventListener: (k: string, f: (e: unknown) => void) => (fns[k] ??= []).push(f),
    dispatchEvent: (e: { type: string }) => { sent.push(e.type); },
  };
  /* The film's cards, by what they say, and what the page puts up about a change. */
  const made = () => { const kids: Array<{ textContent: string }> = []; return { textContent: "", setAttribute() {}, append: (...x: Array<{ textContent: string }>) => { kids.push(...x); }, addEventListener() {}, remove() {}, kids }; };
  const told: Array<ReturnType<typeof made>> = [], card = (t: string) => { const on = new Set<string>(); return { lit: on, classList: { add: (c: string) => on.add(c), remove: (c: string) => on.delete(c) }, querySelector: () => ({ textContent: t }), querySelectorAll: () => [] }; };
  let cards = ["The wind", "The grass"].map(card), pulse = "1", by: string | null = null;
  let now = 0, reloads = 0;
  const timers: Array<{ at: number; f: () => void }> = [];
  const asked: string[] = [], pulsed: string[] = [];
  let answer: { stamp: string; waiting: boolean } | "fail" = { stamp: "aaaa1111", waiting: true };
  const scrolled: number[] = [];
  const loadFns: Array<() => void> = [];
  const body = /^<script type="module">\n([\s\S]*)<\/script>$/.exec(liveScript())![1];
  new Function("document", "sessionStorage", "location", "fetch", "setTimeout", "Date", "addEventListener", "scrollTo", "scrollY", body)(
    doc,
    { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) },
    { reload: () => { reloads += 1; } },
    async (url: string) => { if (url.endsWith("/pulse")) { pulsed.push(url); if (answer === "fail") throw new Error("offline"); return { ok: true, json: async () => ({ pulse, by }) }; } asked.push(url); if (answer === "fail") throw new Error("offline"); return { ok: true, json: async () => answer }; },
    (f: () => void, ms: number) => { timers.push({ at: now + ms, f }); return timers.length; },
    { now: () => now },
    (k: string, f: () => void) => { if (k === "load") loadFns.push(f); },
    (_x: number, y: number) => scrolled.push(y),
    777,
  );
  return {
    /** What it told the rest of the page, and what the rest of the page told it. */
    sent, pulsed, told, cards: () => cards,
    /** Something is done to the film somewhere else. */
    changed(who: string | null = null) { pulse += "1"; by = who; }, draws(...t: string[]) { cards = t.map(card); },
    redrawn(stamp: string) { attrs["data-stamp"] = stamp; (fns["film-redrawn"] ?? []).forEach((f) => f({})); }, askNow() { (fns["film-ask-now"] ?? []).forEach((f) => f({})); },
    live, box, state, scenes, store, doc, asked, scrolled, rec, field,
    reloads: () => reloads,
    says(a: typeof answer) { answer = a; },
    /** Move the clock on, running each timer that comes due, and let its fetch settle. */
    async run(ms: number) {
      const until = now + ms;
      for (;;) {
        const due = timers.filter((t) => t.at <= until).sort((a, b) => a.at - b.at)[0];
        if (!due) break;
        timers.splice(timers.indexOf(due), 1);
        now = due.at;
        due.f();
        for (let i = 0; i < 6; i++) await Promise.resolve();
      }
      now = until;
    },
    show() { (fns.click ?? []).forEach((f) => f({ preventDefault() {}, target: { closest: (q: string) => (q === ".film-live-show" ? {} : null) } })); },
    visible(v: boolean) { doc.hidden = !v; (fns.visibilitychange ?? []).forEach((f) => f({})); },
    loaded() { loadFns.forEach((f) => f()); },
    pending: () => timers.length,
  };
}

test("while something is under way it asks every few seconds, and loads the page again when the stamp has changed", async () => {
  const p = stage();
  await p.run(LIVE.everyMs - 1);
  assert.deepEqual(p.asked, [], "not before the first few seconds are up");
  await p.run(1);
  assert.deepEqual(p.asked, ["/p/p1/film/stamp"]);
  assert.equal(p.reloads(), 0, "the same stamp: nothing to do");
  await p.run(LIVE.everyMs * 3);
  assert.equal(p.asked.length, 4);
  /* Something came back. The scenes that were open and where the page was scrolled are kept for the way back. */
  p.scenes[1].open = true;
  p.says({ stamp: "bbbb2222", waiting: false });
  await p.run(LIVE.everyMs);
  assert.equal(p.reloads(), 1);
  assert.deepEqual(JSON.parse(p.store.get("film-live:/p/p1/film/stamp")!), { open: ["s2"], y: 777, stamp: "bbbb2222" });
});

test("a heard clip that has come in says what its line said: its landing is not a change of script", () => {
  const f = (sound: { text: string; under?: string }) => saidOf({ sections: [{ id: "s1", title: "One", blocks: [{ sound }] }] });
  assert.equal(f({ text: "", under: "You suck." }), f({ text: "You suck." }));
  assert.notEqual(f({ text: "", under: "You suck." }), f({ text: "You rule." }));
});

test("ACCEPTANCE: a film at rest on its own page notices what was changed somewhere else, once for each change, and waits while you are typing", async () => {
  const p = stage({ waiting: false, way: "" });
  p.says({ stamp: "aaaa1111", waiting: false });
  await p.run(LIVE.restMs * 10);
  assert.deepEqual([p.pulsed.length, p.asked.length, p.sent.length, p.reloads()], [10, 1, 0, 0], "every few seconds, with the small question, and nothing is done about nothing");
  assert.ok(LIVE.restMs <= 5000, "soon enough after \"done\" to be seen happening");
  /* A connected chat changes the script: the page is brought up to date where it stands, never loaded again. */
  p.says({ stamp: "bbbb2222", waiting: true });
  p.changed("Changed the script of “Dust”");
  p.box.value = "make it shor";
  await p.run(LIVE.restMs);
  assert.deepEqual([p.sent, p.live.hidden, p.reloads()], [[], false, 0], "somebody is typing: said, and left");
  p.box.value = "";
  await p.run(LIVE.everyMs);
  assert.deepEqual([p.sent, p.reloads()], [["film-changed"], 0]);
  /* The page drawn again still has another stamp than the one asked for: it isn't drawn a second time for the same change. */
  p.draws("The wind", "The dust");
  p.redrawn("cccc3333");
  assert.equal(p.told[0].kids[0].textContent, "Claude just changed the script. 1 shot is different.", "and it says so");
  assert.deepEqual(p.cards().map((c) => c.lit.has("sb-fresh")), [false, true], "the one that is different is lit");
  await p.run(LIVE.wholeMs * 3);
  assert.deepEqual([p.sent.length, p.reloads()], [1, 0]);
  /* It never gives up on a film somebody is looking at. */
  await p.run(LIVE.stopAfterMs * 2);
  p.says({ stamp: "dddd4444", waiting: false });
  p.changed();
  await p.run(LIVE.slowMs);
  assert.equal(p.sent.length, 2, "an hour later too");
  p.redrawn("dddd4444");
  /* Something asked for here is seen to at once. */
  const q = stage({ waiting: false, way: "" }), n = q.asked.length;
  q.askNow();
  assert.equal(q.asked.length, n + 1, "the whole of it, without the small question first");
});

test("it never takes the page away while you are typing or watching: it says new work is in, and waits", async () => {
  const p = stage();
  p.box.value = "make act two";
  p.says({ stamp: "bbbb2222", waiting: true });
  await p.run(LIVE.everyMs);
  assert.equal(p.reloads(), 0);
  assert.equal(p.live.hidden, false, "New work is in");
  const asked = p.asked.length;
  await p.run(5000);
  assert.equal(p.asked.length, asked, "once it knows, it stops asking and only waits for you");
  assert.equal(p.reloads(), 0);
  /* You stop typing: the page changes. */
  p.box.value = "  ";
  await p.run(1000);
  assert.equal(p.reloads(), 1);

  /* Watching the film: the same. And "Show it" shows it now. */
  const q = stage();
  q.state.textContent = "playing";
  q.says({ stamp: "cccc3333", waiting: true });
  await q.run(LIVE.everyMs);
  assert.deepEqual([q.reloads(), q.live.hidden], [0, false]);
  q.show();
  assert.equal(q.reloads(), 1);
});

test("nor in the middle of a take, or with something typed in a box: the walk-through, Fill and the booth are live too", async () => {
  /* Recording: a reload would lose the take. */
  const p = stage();
  p.rec.on = true;
  p.says({ stamp: "bbbb2222", waiting: true });
  await p.run(LIVE.everyMs);
  assert.deepEqual([p.reloads(), p.live.hidden], [0, false], "it says new work is in, and waits");
  p.rec.on = false;
  await p.run(1000);
  assert.equal(p.reloads(), 1, "the take is in: now it loads");
  /* A link half typed on a shot page. */
  const q = stage();
  q.field.value = "https://archive.org/det";
  q.says({ stamp: "cccc3333", waiting: true });
  await q.run(LIVE.everyMs);
  assert.equal(q.reloads(), 0);
  q.field.value = "";
  await q.run(1000);
  assert.equal(q.reloads(), 1);
  /* A box that holds what the page drew it with isn't something you typed. */
  const r = stage();
  r.field.value = r.field.defaultValue = "As drawn";
  r.says({ stamp: "dddd4444", waiting: true });
  await r.run(LIVE.everyMs);
  assert.equal(r.reloads(), 1);
  /* The three pages carry the marker and the script, around the page. */
  const html = livePage("p1", { stamp: "aaaa1111", waiting: true }, "<main>the walk-through</main>");
  assert.ok(html.startsWith('<div id="film-live" data-stamp="aaaa1111" data-waiting="1"') && html.includes("<main>the walk-through</main>") && html.endsWith("</script>"));
});

test("it stops: a film at rest, a hidden tab, a server that says nothing is under way, and after half an hour", async () => {
  const rest = stage({ waiting: false });
  await rest.run(60_000);
  assert.deepEqual([rest.asked.length, rest.pending()], [0, 0], "nothing under way: never asked");

  const hidden = stage();
  hidden.visible(false);
  await hidden.run(60_000);
  assert.equal(hidden.asked.length, 0, "a hidden tab isn't asked about");
  hidden.visible(true);
  await hidden.run(0);
  assert.equal(hidden.asked.length, 1, "and asks as soon as it is looked at again");

  const over = stage();
  over.says({ stamp: "aaaa1111", waiting: false });
  await over.run(LIVE.everyMs);
  await over.run(60_000);
  assert.equal(over.asked.length, 1, "the crew is back and nothing changed: it stops asking");

  const long = stage();
  await long.run(LIVE.slowAfterMs);
  const fast = long.asked.length;
  assert.equal(fast, LIVE.slowAfterMs / LIVE.everyMs);
  await long.run(60_000);
  assert.equal(long.asked.length - fast, 60_000 / LIVE.slowMs, "after two minutes it asks less often");
  await long.run(LIVE.stopAfterMs);
  const end = long.asked.length;
  await long.run(10 * 60_000);
  assert.equal(long.asked.length, end, "and after half an hour not at all");

  /* A request that fails is not a change, and not the end: it asks again. */
  const off = stage();
  off.says("fail");
  await off.run(LIVE.everyMs * 2);
  assert.deepEqual([off.asked.length, off.reloads()], [2, 0]);
});

test("back where you were: after a load it asked for, the scenes you had open are open and the page is where it was", () => {
  const p = stage({ saved: JSON.stringify({ open: ["s1", "s3"], y: 420 }) });
  assert.deepEqual(p.scenes.map((s) => s.open), [true, false, true]);
  assert.equal(p.store.size, 0, "used once");
  p.loaded();
  assert.deepEqual(p.scrolled, [420]);
  /* An ordinary load restores nothing. */
  const q = stage();
  q.loaded();
  assert.deepEqual([q.scenes.map((s) => s.open), q.scrolled], [[false, false, false], []]);
});

test("on the page: the marker carries the stamp, and a page with none has no script", () => {
  const plan = sampleFilmPlan();
  const html = renderFilm({ projectId: "p1", title: "t", plan, rules: [], live: { stamp: "abcd1234", waiting: true } });
  assert.match(html, /<div id="film-live" data-stamp="abcd1234" data-waiting="1" data-url="\/p\/p1\/film\/stamp" hidden/);
  assert.ok(html.includes('document.getElementById("film-live")'));
  for (const lens of ["todo", "script", "rules"] as const) assert.ok(renderFilm({ projectId: "p1", title: "t", plan, rules: [], lens, live: { stamp: "s", waiting: false } }).includes('id="film-live"'), lens);
  for (const lens of ["film", "todo", "script", "rules"] as const) {
    const none = renderFilm({ projectId: "p1", title: "t", plan, rules: [], lens });
    assert.ok(!none.includes('id="film-live"') && !none.includes('getElementById("film-live")'), lens);
  }
  assert.doesNotMatch(liveScript(), /`/, "no backticks in a page script");
});

test("ACCEPTANCE: a page is loaded again once for a change, however long it goes on being told of it", async () => {
  /* It was drawn again with the stamp it had, and is still told of the other: the page and the question disagreed, and it loaded itself every five seconds (30 Dec 2026). */
  const p = stage({ saved: JSON.stringify({ open: [], y: 0, stamp: "bbbb2222" }) });
  p.says({ stamp: "bbbb2222", waiting: true });
  await p.run(LIVE.everyMs * 12);
  assert.ok(p.asked.length >= 5, "it goes on asking");
  assert.equal(p.reloads(), 0, "and leaves the page alone");
  p.says({ stamp: "cccc3333", waiting: true });
  await p.run(LIVE.everyMs);
  assert.equal(p.reloads(), 1, "something else that comes in is still shown");
});

test("ACCEPTANCE: the film's own page is never loaded again while work is under way: it is brought up to date where it stands, once for each change", async () => {
  const p = stage({ way: "w1" });
  p.says({ stamp: "bbbb2222", waiting: true });
  await p.run(LIVE.everyMs * 6);
  assert.deepEqual([p.sent, p.reloads()], [["film-changed"], 0]);
  p.redrawn("aaaa1111");
  await p.run(LIVE.everyMs * 6);
  assert.deepEqual([p.sent.length, p.reloads()], [1, 0], "drawn with the same stamp as before, it isn't asked for again");
  p.says({ stamp: "cccc3333", waiting: true });
  await p.run(LIVE.slowMs);
  assert.deepEqual([p.sent.length, p.reloads(), p.told.length], [2, 0, 0], "the next one is; and work it knew about isn't told as somebody's change");
});

test("the film's page is drawn with the stamp it is then asked about: one function gives both", () => {
  const index = readFileSync("src/index.ts", "utf8");
  assert.equal(index.split("filmStamp(").length - 1, 1, "worked out in one place");
  assert.ok(index.includes("const live = { ...(await liveOf(c.env.DB, project.id, now)), way: arrivingStamp(arriving) };"));
});
