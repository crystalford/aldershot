/**
 * The room, and the two crashes found by opening it.
 *
 * It is the front door now, so the things it reads have to survive data that
 * is not quite what the code expected — a column written by an older build, a
 * state renamed, a row seeded by hand. The failure mode on this surface is
 * not a wrong number, it is a 500 on the page everything else starts from.
 */
import { libCard } from "../src/ui/pages/footage-library.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ATTACH_SAYS, NEW_ASKS, NO_FOOTAGE, PODCAST_HEAD, renderRoom, STARTS, type RoomData } from "../src/ui/pages/room.ts";
import { renderSettings, PREFS_HEAD } from "../src/ui/pages/settings.ts";
import { BOX_ASK, BOX_MAKE, BOX_PLACEHOLDER, workingRow } from "../src/ui/pages/home.ts";
import { ASKS, doorOf, DOOR_SAYS, DOOR_SCRIPT } from "../src/door.ts";
import { DEFAULT_PREF, nextPref, prefOf } from "../src/outside.ts";

const base: RoomData = {
  tab: "videos",
  outsidePref: "ask",
  askMode: "rec",
  attached: [],
  threads: [],
  mode: "meaning" as const,
  who: "all" as const,
  ext: [],
  q: "",
  meaningUnavailable: false,
  working: [],
  finished: [],
  sources: [],
  moments: [],
  projects: [],
  switch: [],
  counts: { sources: 0, moments: 0, external: 0 },
};

test("an unknown transcript state renders rather than crashing the page", () => {
  /*
   * Footage's card destructured map[state] directly, so a value
   * outside the four threw on undefined and took the WHOLE page down — one
   * unexpected string in one column and the library is unreachable. Found by
   * seeding a row with 'done'. The room reads the same column, so it is
   * pinned on both sides.
   */
  const card = libCard({ id: "s:s1", kind: "mine", title: "Tuesday", who: null, day: null, dated: false, secs: null, url: null, picture: null, frame: null, films: [], edits: 0, coming: false, added: 0, groups: [] }, { id: "s1", title: "Tuesday", filename: null, duration_s: null, transcript_state: "something-new" as never, poster_r2_key: null, created_at: 0 });
  assert.ok(card.includes("Tuesday") && !card.includes("undefined"));

  const html = renderRoom({
    ...base,
    sources: [{ id: "s1", title: "Tuesday", poster_r2_key: null, transcript_state: "something-new", duration_s: null, clips: 0 }],
    counts: { sources: 1, moments: 0, external: 0 },
  });
  assert.match(html, /Tuesday/);
});

test("the room names the four real transcript states", () => {
  /*
   * The first version checked for "done" and "error", which the column never
   * holds (src/sources.ts: pending · running · ready · failed), so every
   * video would have read "reading" for ever — a wrong label that nothing
   * would ever have reported, because it never crashes.
   */
  const say = (state: string) =>
    renderRoom({
      ...base,
      sources: [{ id: "s1", title: "T", poster_r2_key: null, transcript_state: state, duration_s: null, clips: 0 }],
      counts: { sources: 1, moments: 0, external: 0 },
    });
  /* One that has been read says nothing about it: that is the usual thing, and it wore a green badge for it. */
  assert.doesNotMatch(say("ready"), /READ · WORDS|>read<|being read|waiting to be read/);
  assert.match(say("running"), />being read</);
  assert.match(say("failed"), /couldn&#39;t read it|couldn't read it/);
  assert.match(say("pending"), />waiting to be read</);
});

test("counts are what was counted, and a zero is not mentioned", () => {
  /* A number that cannot be computed honestly is not shown — the same rule
     the clean-up chips follow. A library with no threads says nothing about
     threads rather than claiming nought. */
  const none = renderRoom({ ...base, counts: { sources: 2, moments: 9, external: 0 } });
  assert.match(none, />2 videos</);
  assert.match(none, /Highlights<span[^>]*>9</, "the moments are counted on their tab");
  assert.ok(!/\d+ threads?\b/.test(none), "and no count of threads there aren't");

  const some = renderRoom({
    ...base,
    counts: { sources: 1, moments: 1, external: 0 },
    threads: [
      { name: "the house", moments: 4 },
      { name: "what it costs", moments: 3 },
      { name: "landing it", moments: 2 },
    ],
  });
  assert.match(some, />1 video</, "and it counts singulars properly");
  /* The threads are counted once, in the paragraph that names them. A second count beside the title (in mono: "0 videos read · 0 moments · 8 threads") was noise, and said eight threads to somebody with no videos. */
  assert.match(some, /3 threads run through 1 video/);
  assert.equal((some.match(/3 threads/g) ?? []).length, 1);
});

test("a search that matched nothing is not an empty library", () => {
  /*
   * Two different facts with two different answers. Telling somebody with
   * four hundred moments to "add a clip back" because their search missed is
   * the kind of wrong that reads as broken.
   */
  const searched = renderRoom({ ...base, tab: "highlights", q: "turpentine" });
  assert.match(searched, /No footage yet/);
  assert.ok(!/add a clip back/.test(searched));

  const untouched = renderRoom({ ...base, tab: "highlights" });
  assert.match(untouched, /Nothing kept yet — add a clip back/);
});

test("the working row appears only when something is working", () => {
  /* It polls, so rendering it with nothing in it would leave a progress line
     that never moves — worse than showing none. */
  assert.ok(!/id="workingRow"/.test(renderRoom(base)));
  const busy = renderRoom({
    ...base,
    working: [{ label: "Tuesday · kitchen", type: "transcribe", stage: "reading it", pct: 42 }],
  });
  assert.match(busy, /id="workingRow"/);
  assert.match(busy, /transcribing Tuesday · kitchen \(42%\)/);
});

test("the composer is the room's, not a copy of it", () => {
  /*
   * client.ts wires the ask box by id. Two renderings of those ids that
   * drifted would leave one surface silently dead, and no check would catch
   * it because every id would still exist somewhere. So the room imports
   * Home's composer, and this is what says so.
   */
  const html = renderRoom(base);
  for (const id of ["composer", "brief", "filePick", "dropHint", "attached", "clearFile"]) {
    assert.match(html, new RegExp(`id="${id}"`), `the room must render #${id}`);
  }
  const room = readFileSync(join(import.meta.dirname, "..", "src", "ui", "pages", "room.ts"), "utf8");
  assert.match(room, /import \{[^}]*composer[^}]*\} from "\.\/home\.ts"/, "imported, not reimplemented");
});

/**
 * THE SCOUT ROW, AND WHY ITS WORDS ARE NOT IN THE CLIENT.
 *
 * The prototype's MAKE column ends with it; the build's did not, which meant
 * the preference for whether Scout may go outside your own footage could only
 * be set inside a project — a place you reach by having already decided.
 */
/* The Scout row and the dial are on Settings since 22 Dec: they are defaults, and they were two more controls on the screen for starting something. */
const settings = (pref: "always" | "ask" | "never", mode: "ask" | "rec" | "auto" = "rec"): string => prefsOnly(renderSettings({ name: null, email: "a@example.com", plan: "free", isOwner: false, meters: [], billingReady: false, limit: { usd: 0, spent: 0 }, connections: [], trash: [], prefs: { askMode: mode, outsidePref: pref } } as never));
const prefsOnly = (html: string): string => { const at = html.indexOf(`data-content>${PREFS_HEAD}</span>`); assert.ok(at > 0, "Settings has the block"); const end = html.indexOf("</details>", at); return html.slice(at, end); };

test("the Scout row says what is true right now, in all three states", () => {
  for (const [pref, pill, line] of [
    ["always", "On", "on for every project"],
    ["ask", "Per project", "bring him into a project"],
    ["never", "Off", "your footage only"],
  ] as const) {
    const html = settings(pref);
    assert.match(html, new RegExp(`id="scoutPref"[^>]*data-pref="${pref}"`));
    assert.match(html, new RegExp(`id="scoutPref"[^>]*>${pill}</span>`));
    assert.match(html, new RegExp(`id="scoutRowLine"[^>]*>[^<]*${line}`));
  }
});

test("the row carries every state, so the client never restates the copy", () => {
  /*
   * src/ui/client.ts is one String.raw template with NO interpolation in it,
   * so a client that repainted the pill would have to hold "On" and "Per
   * project" and all three lines in a second place — and the day one is
   * reworded the two disagree, but only after you press something. Every
   * state rides along on the row; the client reads the one the server names.
   */
  const html = settings("ask");
  for (const p of ["always", "ask", "never"] as const) {
    assert.match(html, new RegExp(`data-pill-${p}="[^"]+"`), `the row must carry ${p}'s pill`);
    assert.match(html, new RegExp(`data-line-${p}="[^"]+"`), `the row must carry ${p}'s line`);
  }
  const client = readFileSync(join(import.meta.dirname, "..", "src", "ui", "client.ts"), "utf8");
  for (const word of ["Per project", "your footage only", "on for every project"]) {
    assert.ok(
      !client.includes(word),
      `client.ts must not restate ${JSON.stringify(word)} — read it off the row`,
    );
  }
  assert.match(client, /getAttribute\("data-pill-" \+ pref\)/);
});

test("both halves of the Scout row are bound, and the pill is the inner one", () => {
  /*
   * TWO CONTROLS IN ONE ROW. The row seeds the composer; the pill cycles the
   * preference. The gate cannot see this: `wiring` checks that an id the
   * client looks up is rendered by a page, which is true of a control with
   * no listener at all — and "six controls that looked like they started
   * something and reloaded the page unchanged" is a thing that already
   * shipped here once.
   *
   * stopPropagation is load-bearing, not tidiness: without it, pressing the
   * pill also fires the row, so turning Scout off would retype the composer
   * on the way past.
   */
  const client = readFileSync(join(import.meta.dirname, "..", "src", "ui", "client.ts"), "utf8");
  const block = client.slice(client.indexOf('const scoutRow = $("#scoutRow")'));
  assert.ok(block, "the client must look the row up");
  /*
   * ON THE SAME LINE as the registration, not merely somewhere after it. The
   * first version of this sliced from the click handler to the seed function
   * and looked for stopPropagation anywhere inside — and the KEYDOWN handler
   * sits in that window, so deleting it from the click handler left the
   * assertion green. Caught by breaking it.
   */
  assert.match(
    block,
    /pill\.addEventListener\("click",[^\n]*stopPropagation/,
    "the pill must cycle on click, without also firing the row",
  );
  assert.match(block, /pill\.addEventListener\("keydown"/, "and on a key, since it carries role=button");
  assert.match(block, /scoutRow\.addEventListener\("click"/, "the row must seed the composer");
  /* And the same on the key, for the same reason. */
  assert.match(block, /e\.stopPropagation\(\);\n\s*cycle\(\);/);
});

test("the cycle runs down, and comes back round", () => {
  /* On → Per project → Off → On. Down first, because a person turning Scout
     off should press once and see it go down, not up. */
  assert.equal(nextPref("always"), "ask");
  assert.equal(nextPref("ask"), "never");
  assert.equal(nextPref("never"), "always");
  /* Three presses is where you started, which is what makes it a cycle and
     not a dead end at Off. */
  assert.equal(nextPref(nextPref(nextPref("always"))), "always");
});

test("an unreadable preference is the cautious one, not a throw", () => {
  /*
   * Going outside somebody's own footage is opt-in per project, so a null
   * column — every account that existed before this shipped — must read as
   * "ask" rather than "always". A migration that defaulted the other way
   * would switch Scout on for everyone who had never been asked.
   */
  assert.equal(prefOf(null), "ask");
  assert.equal(prefOf(undefined), "ask");
  assert.equal(prefOf("yes please"), "ask");
  assert.equal(DEFAULT_PREF, "ask");
  assert.notEqual(DEFAULT_PREF, "always");
});

/**
 * WHAT FINISHED WHILE YOU WERE AWAY — the bell's one unique job, rehoused.
 *
 * One Take's bar is the wordmark and the avatar, so the bell went. Its
 * running jobs were already in this row; its finished ones are here now,
 * because a product that stops saying what happened while you were gone is
 * one you have to go and check.
 */
test("the row says what is running or has failed; what merely finished is on Projects and isn't said over the box", () => {
  assert.doesNotMatch(renderRoom({ ...base, finished: [{ label: "Tuesday", failed: false }] }), /id="workingRow"/);
  const going = renderRoom({ ...base, working: [{ type: "transcribe", state: "running", label: "Tuesday", progress: null } as never] });
  assert.match(going, /id="workingRow"/);
  assert.match(workingRow([], [{ label: "Tuesday", failed: false }]), /Tuesday finished\./, "the row itself still can, for the pages that show it");
});

test("a failure is named, not counted among the successes", () => {
  /* "3 finished" over a failed read is the product being cheerful about bad
     news. Coming back to a silent gap is worse than coming back to this. */
  const html = renderRoom({
    ...base,
    finished: [
      { label: "Tuesday", failed: true },
      { label: "Thursday", failed: false },
      { label: "Sunday", failed: false },
    ],
  });
  /* esc() escapes &, <, > and " — not an apostrophe, so it is literal here. */
  assert.match(html, /Tuesday didn't finish — 2 others did\./);
});

test("the same thing six times is one thing", () => {
  /*
   * Seen by rendering it: six failed reads of one video filled the row with
   * its own title six times over. The same rule `collapse` applies to the
   * feed — a repeated failure is one problem you have hit repeatedly.
   */
  const six = Array.from({ length: 6 }, () => ({ label: "Tuesday", failed: true }));
  const html = renderRoom({ ...base, finished: six });
  assert.match(html, /Tuesday \(6 times\) didn't finish\./);
  assert.equal((html.match(/Tuesday/g) ?? []).length, 1, "named once, counted once");
});

test("running work wins the row, because it is the thing still happening", () => {
  const html = renderRoom({
    ...base,
    working: [{ label: "Tuesday", type: "transcribe", stage: "reading it", pct: 42 }],
    finished: [{ label: "Thursday", failed: false }],
  });
  assert.match(html, /transcribing Tuesday \(42%\)/);
  assert.ok(!/Thursday finished/.test(html));
});

test("per-item progress beats the job's own percentage", () => {
  /*
   * pct is written by whatever stage is running, so a stage that reported
   * most of the way and then died leaves a job claiming work that never
   * happened. A count of item rows cannot. This used to be shown only by the
   * bell, which is gone.
   */
  const html = renderRoom({
    ...base,
    working: [{ label: "Tuesday", type: "scout", stage: "looking", pct: 90, says: "6 of 14 done" }],
  });
  assert.match(html, /Tuesday \(6 of 14 done\)/);
  assert.ok(!/90%/.test(html), "the item count replaces the percentage, it does not sit beside it");
});


/*
 * THE NEW SCREEN, REBUILT AROUND ONE BOX (22 Dec).
 *
 * The owner, with a screenshot: "you actually have to scroll down to even
 * type… you have +video, recommend, say it, ask, run it.. like ? wtf… take
 * notes from your own platform… i don't understand what the podcast thing is
 * and why that's like in the center".
 */
const between = (html: string, a: string, b: string): string => html.slice(html.indexOf(a), html.indexOf(b, html.indexOf(a)));
const withFootage = { ...base, sources: [{ id: "s1", title: "Tuesday", poster_r2_key: null, transcript_state: "ready", duration_s: 61, clips: 2 }], counts: { sources: 1, moments: 2, external: 0 } };

test("the box is the first thing on the screen, under the question and nothing else", () => {
  const html = renderRoom(withFootage as never);
  const order = [`>${NEW_ASKS}</h1>`, 'id="composer"', 'class="starters"', ">Your footage</h2>", "Tuesday"].map((x) => html.indexOf(x));
  assert.ok(order.every((n, i) => n > 0 && (i === 0 || n > order[i - 1])), String(order));
  assert.equal(html.indexOf("<h1"), html.indexOf(`<h1 style="margin:0 0 22px;`), "and there is one heading over it");
  assert.match(html, new RegExp(`<textarea name="brief" id="brief" rows="3" autofocus[^>]*placeholder="${BOX_PLACEHOLDER}"`), "ready to be typed in");
  for (const gone of ["MAKE", "AS YOUR ARCHIVE GROWS", "THE SAMPLE FILM", "Scout makes it better", "videos read", "Pick what to make"]) assert.ok(!html.includes(gone), gone);
});

test("the box has three things on it: add a video, say it, and one button; nothing else in it can be pressed", () => {
  const form = /<form id="composer"[\s\S]*?<\/form>/.exec(renderRoom(base as never))![0];
  /* How a film is told (decision 61) is in the form and hidden: it shows only once what is typed will be made into a film. Everything a person sees on arriving is still three things. */
  const told = /<div id="toldRow" hidden [\s\S]*?<\/div><\/div>/.exec(form)?.[0] ?? "";
  assert.equal((told.match(/<input type="radio" name="told"/g) ?? []).length, 3, "hidden until it is needed");
  const controls = [...form.replace(told, "").matchAll(/<(button|label|textarea)\b[^>]*>/g)].map((m) => m[0]);
  assert.equal(controls.length, 4, controls.join("\n"));
  assert.match(form, /<label style="[^"]*">[\s\S]*?<span>Add video<\/span>\s*<input type="file" accept="video\/\*" multiple id="filePick"/);
  assert.match(form, /<button type="button" class="asst-mic" aria-label="Say it instead of typing"/);
  assert.match(form, new RegExp(`<button type="submit" data-make="${BOX_MAKE}" data-ask="${BOX_ASK}"[^>]*>${BOX_MAKE}</button>`));
  for (const gone of ['id="askMode"', 'id="askBtn"', "Recommend", "Run it", "Say it<"]) assert.ok(!form.includes(gone), gone);
  /* What it carries hasn't changed: what is attached rides with the sentence, finds in their own field. */
  const carrying = /<form id="composer"[\s\S]*?<\/form>/.exec(renderRoom({ ...base, attached: ["a"], ext: ["g1"] } as never))![0];
  assert.ok(carrying.includes('name="sourceIds" value="a"') && carrying.includes('name="ledgerIds" value="g1"'));
});

test("the one button does what the words are: a question is asked, anything else is made, and the line under the box says which", () => {
  assert.equal(doorOf({ text: "where do I talk about money?", video: false }), "ask");
  assert.equal(doorOf({ text: "where do I talk about money? ", video: false }), "ask");
  assert.equal(doorOf({ text: "what happened, in order", video: false }), "cut", "a way to start that begins with a question word isn't a question");
  assert.equal(doorOf({ text: "is this any good?", video: true }), "cut", "with a video added it is about that video, and is made");
  assert.equal(doorOf({ text: "x".repeat(700) + "?", video: false }), "film", "a script that ends on a question is still a script");
  assert.ok(DOOR_SAYS.ask.startsWith("A question:"));
  /* The page's own copy of the rule is the same rule. */
  assert.ok(DOOR_SCRIPT.includes(`if (/${ASKS.source}/.test(t)) return "ask";`));
  const client = readFileSync(join(import.meta.dirname, "..", "src", "ui", "client.ts"), "utf8");
  assert.ok(client.includes('if (go && !go.disabled) go.textContent = door === "ask" ? go.getAttribute("data-ask") : go.getAttribute("data-make");'));
  assert.ok(client.includes("window.askFootage = async (q, askBtn) => {") && !client.includes('getElementById("askBtn")'));
  const html = renderRoom(base as never);
  assert.ok(html.includes('id="doorSays"') && html.includes('id="askPanel"') && html.includes('id="askLines"'), "and the answer has somewhere to land");
});

test("the ways to start are a row of names under the box; each writes its sentence in it, and the script one is a page", () => {
  const row = between(renderRoom(base as never), 'class="starters"', "</div>");
  assert.match(row, new RegExp(`<a href="/film/new" title="[^"]+"[^>]*>From a script</a>`));
  /* The pages, and in Projects' own words: the two offer the same ways to start. */
  assert.deepEqual([...row.matchAll(/<a href="([^"]+)" title="[^"]+"[^>]*>([^<]+)<\/a>/g)].map((m) => [m[1], m[2]]), [["/collect", "Start collecting"], ["/film/new", "From a script"], ["/pile", "From a pile of notes"]]);
  assert.deepEqual([...row.matchAll(/<button class="make-card" type="button" data-make="([^"]*)" title="([^"]+)"[^>]*>([^<]+)<\/button>/g)].map((m) => [m[3], m[1]]), STARTS.map((v) => [v.name.replace(/&/g, "&amp;"), v.say]));
  assert.equal(STARTS.length, 6);
  for (const v of STARTS) assert.ok(v.what.endsWith(".") && !/·|—/.test(v.name + v.what), `${v.name}: a sentence somebody would say`);
});

test("somebody with no footage is shown one thing to do; the tabs, the search and the podcast box wait until there is some", () => {
  const none = renderRoom(base as never), foot = none.slice(none.indexOf(NO_FOOTAGE.head));
  assert.ok(foot.includes(NO_FOOTAGE.head) && foot.includes(NO_FOOTAGE.line));
  assert.match(foot, new RegExp(`<label for="filePick"[^>]*>${NO_FOOTAGE.press}</label>`), "and it opens the same picker the box has");
  for (const gone of ['type="search"', "tab=highlights", ATTACH_SAYS, "Add footage<"]) assert.ok(!foot.includes(gone), gone);
  assert.match(foot, new RegExp(`<details id="podcasts" [^>]*>\\s*<summary[^>]*>${PODCAST_HEAD}</summary>`), "the podcast box is one folded line");
  assert.ok(!/<details id="podcasts" open/.test(foot));
  const some = renderRoom(withFootage as never), has = some.slice(some.indexOf(">Your footage</h2>"));
  for (const there of ['type="search"', "tab=highlights", ATTACH_SAYS, '<label for="filePick"', ">Add footage</label>", ">1 video<"]) assert.ok(has.includes(there), there);
  assert.ok(!has.includes(NO_FOOTAGE.head));
  /* It opens by itself when it has something to say or to show. */
  assert.match(renderRoom({ ...base, podcastSaid: "Added." } as never), /<details id="podcasts" open/);
  assert.match(renderRoom({ ...base, podcasts: [{ title: "A show", episodes: 2 }] } as never), /<details id="podcasts" open/);
});

test("how much it decides is a default, on Settings, worked by the same control it always was", () => {
  const html = settings("ask", "auto");
  assert.ok(PREFS_HEAD === "How it works with you" && html.includes(PREFS_HEAD));
  assert.match(html, /<button type="button" id="askMode" data-mode="auto"/);
  for (const says of ["Ask: it proposes each rule and waits for Add", "Recommend: it adds the rule and tells you, with Undo", "Auto: it adds the rule and reports"]) assert.ok(html.includes(says), says);
  assert.match(readFileSync(join(import.meta.dirname, "..", "src", "index.ts"), "utf8"), /prefs: \{ askMode: await readMode\(c\.env\.DB, user\.id\), outsidePref: await readPref\(c\.env\.DB, user\.id\) \},/);
});
