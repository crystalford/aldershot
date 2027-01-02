/**
 * The three static fidelity checks from docs/archive/handoff-v2/PROMPTING-NOTES.md.
 * (Check #1, the screenshot diff, is scripts/shoot.cjs — it needs eyes.)
 *
 *   2. Every icon, with its source. If the answer is a library name, it's wrong.
 *   3. Hardcoded hex codes, diffed against the token list.
 *   4. Every user-facing string, diffed against the prototype.
 *
 * These exist because the previous build of this product passed every
 * feature test and still shipped a different-feeling product. Substitution is
 * the failure mode, not omission: a missing feature is obvious in review, a
 * swapped icon set or a rounded font size is invisible.
 *
 *   node scripts/check-fidelity.cjs
 *
 * Exits non-zero on any finding.
 */
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
/*
 * Both prototypes. The app is Aldershot.dc.html; the signed-out marketing site
 * is Landing.dc.html, and it has its own palette (#0C0C0F section grounds) and
 * its own width (1080px, not the app's 960). Checking src/ui/pages/landing.ts
 * against the app prototype alone reported both of those as inventions.
 */
const APP_PROTO = fs.readFileSync(path.join(ROOT, 'design/Aldershot.dc.html'), 'utf8');
/*
 * THE NEW PROTOTYPE, AS A SECOND ACCEPTED SOURCE — which is how this check
 * gets repointed without red-lining the build.
 *
 * One Take is the design authority (see the README), but the shipped surfaces
 * are still the retired design's, so swapping this file for that one fails
 * almost every rendered string at once. Accepting EITHER is the migration:
 * a surface that has not moved keeps passing against the prototype it was
 * built from, anything written for One Take passes against One Take, and copy
 * that exists in neither still fails — which is the only thing this check is
 * actually for.
 *
 * It gets stricter as surfaces move, not looser: when a surface is rebuilt,
 * its strings stop matching the retired file and start matching this one.
 * Drop the retired file from PROTO once nothing needs it.
 */
const ONE_TAKE_PROTO = fs.readFileSync(path.join(ROOT, 'design/one-take/Aldershot One Take.dc.html'), 'utf8');
/*
 * TWO LANDINGS, FOR THE SAME REASON THERE ARE TWO APP PROTOTYPES.
 *
 * design/Landing.dc.html is 16 Oct, the retired batch. design/one-take/
 * Landing.dc.html is 17 Oct and is the current design — and until today
 * NOTHING in this repo had ever read it, so the only page a stranger sees
 * was being checked against a design that had been replaced.
 *
 * That was not a mis-pointed constant so much as an honest report of a
 * surface that never moved: of six strings sampled from the current design
 * the build rendered zero. What it cost is on the page — it named a mode
 * that does not exist (Clips), stated the pricing without the half that is
 * the point, and promised a camera the recorder does not have.
 *
 * Both are accepted while the landing moves across, exactly as APP_PROTO
 * and ONE_TAKE_PROTO are above: a section that has not been rebuilt keeps
 * passing against the file it was built from, anything written for One Take
 * passes against One Take, and copy that exists in neither still fails.
 * Drop the retired one when no section needs it.
 *
 * AS OF THE REBUILD, every section of the landing comes from the current
 * design. Whether the retired file is still load-bearing is a question only
 * `strings` can answer, and `strings` needs a running server — so it is
 * left in, and removing it is a one-line change for whoever next runs the
 * gate with a dev server up. Guessing green here would be the same mistake
 * as the four strings that were "left to CI" twice.
 */
const LANDING_PROTO = fs.readFileSync(path.join(ROOT, 'design/Landing.dc.html'), 'utf8');
const LANDING_NOW = fs.readFileSync(path.join(ROOT, 'design/one-take/Landing.dc.html'), 'utf8');
/*
 * SETTINGS HAS ITS OWN DESIGN AND NOTHING READ THAT EITHER. 30KB of it,
 * mentioned in two sign-off comments below and never once in the haystack.
 */
const SETTINGS_PROTO = fs.readFileSync(path.join(ROOT, 'design/one-take/Aldershot Settings.dc.html'), 'utf8');
/*
 * THE CANVAS STUDIO, from the first page that ports it (doc 22, row 9b).
 *
 * design/canvas is the newest prototype and top of CLAUDE.md's order of
 * precedence, and until the film page nothing in the build drew the Studio
 * led by a script, so nothing needed it here: the two canvas strings that
 * reached the build before it (the spending limit, the XML export) were
 * signed off one by one below. The film page is the Studio's own copy —
 * every scene's need, the voice line, the act headings — so it is checked
 * against the Studio it came from rather than signed off sentence by
 * sentence. The Studio, and Scene by scene since it has a port (src/ui/pages/
 * film-scenes.ts, doc 22 row 10): the other canvas pages have none yet, and
 * adding them would only make it easier for a paraphrase to match something.
 */
const CANVAS_STUDIO = fs.readFileSync(path.join(ROOT, 'design/canvas/Studio.dc.html'), 'utf8');
const CANVAS_SCENES = fs.readFileSync(path.join(ROOT, 'design/canvas/Scenes.dc.html'), 'utf8');
/*
 * AND THE CANVAS'S LANDING, since the signed-out page is ported from it (doc
 * 22, row 12; src/ui/pages/landing.ts). Its copy is in its page script — the
 * forward cards, the promises, the questions — which this haystack reads as
 * text, so the port is checked against the words the canvas holds there.
 */
const CANVAS_LANDING = fs.readFileSync(path.join(ROOT, 'design/canvas/Landing.dc.html'), 'utf8');
/* The front page approved on 23 Dec 2026 (decision 62). The live page is ported from it. */
const CANVAS_FRONT = fs.readFileSync(path.join(ROOT, 'design/canvas/Front page.dc.html'), 'utf8');
/* And the canvas's Manual, which /manual ports (src/ui/pages/manual.ts). */
const CANVAS_MANUAL = fs.readFileSync(path.join(ROOT, 'design/canvas/Manual.dc.html'), 'utf8');
/* The Studio's Cut lens and its conversation (22-CANVAS-TO-CODE.md row 11) are ported from this file. */
const CANVAS_CUT = fs.readFileSync(path.join(ROOT, 'design/canvas/Cut.dc.html'), 'utf8');
const PROTO = [APP_PROTO, LANDING_PROTO, LANDING_NOW, SETTINGS_PROTO, ONE_TAKE_PROTO, CANVAS_STUDIO, CANVAS_SCENES, CANVAS_LANDING, CANVAS_FRONT, CANVAS_MANUAL, CANVAS_CUT].join('\n');
const TOKENS = fs.readFileSync(path.join(ROOT, 'src/ui/tokens.ts'), 'utf8');

let findings = 0;
/** Rules that did not run, and why. Read by the exit code at the bottom. */
const SKIPPED = [];
function skipped(check, why) {
  SKIPPED.push(check);
  console.log(`\n⚠ ${check} — SKIPPED: ${why}.`);
}

function fail(check, msg, detail) {
  findings++;
  console.log(`\n✘ ${check}\n  ${msg}`);
  if (detail) console.log(detail.split('\n').map((l) => '    ' + l).join('\n'));
}
function pass(check, msg) {
  console.log(`✔ ${check} — ${msg}`);
}

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (e.name.endsWith('.ts')) out.push(p);
  }
  return out;
}
const UI_FILES = walk(path.join(ROOT, 'src/ui'));

/* ── 2. Icons ──────────────────────────────────────────────────────────── */
{
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const deps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };
  const LIBS = /icon|lucide|feather|heroicon|phosphor|remix|tabler|font-?awesome|material-symbols/i;
  const offenders = Object.keys(deps).filter((d) => LIBS.test(d));
  if (offenders.length) {
    fail('icons', 'An icon library is installed. The design has eight hand-written SVGs and no library.', offenders.join('\n'));
  }

  // Every <svg> in the UI must originate in icons.ts — nowhere else.
  const strays = [];
  for (const f of UI_FILES) {
    if (f.endsWith('icons.ts')) continue;
    const src = fs.readFileSync(f, 'utf8');
    if (/<svg/.test(src)) strays.push(path.relative(ROOT, f));
  }
  if (strays.length) {
    fail('icons', 'Inline <svg> found outside src/ui/icons.ts. Every icon must come from there.', strays.join('\n'));
  }

  // Each icon's geometry must appear verbatim in the prototype.
  const icons = fs.readFileSync(path.join(ROOT, 'src/ui/icons.ts'), 'utf8');
  const paths = [...icons.matchAll(/<(?:path|circle|rect|line)\b[^>]*\/?>/g)].map((m) => m[0]);
  /* Settings' five rows (decision 195): marks the owner was shown beside each row and kept. In none of the designs, so pinned here as they were shown. */
  const KEPT = [
    '<circle cx="12" cy="12" r="8.5"/>', '<path d="M12 7.5v9M14.5 9.8c-.4-.8-1.3-1.2-2.5-1.2-1.5 0-2.4.7-2.4 1.7 0 2.3 5 1.1 5 3.5 0 1-1 1.7-2.6 1.7-1.3 0-2.2-.5-2.6-1.3"/>',
    '<path d="M5 6.5v11c0 1.5 3.1 2.8 7 2.8s7-1.3 7-2.8v-11M5 12c0 1.5 3.1 2.8 7 2.8s7-1.3 7-2.8"/>', '<path d="M9 3.5v4M15 3.5v4M6.5 7.5h11V11a5.5 5.5 0 0 1-11 0zM12 16.5v4"/>',
    '<circle cx="12" cy="8" r="3.8"/>', '<path d="M4.8 20c.6-3.7 3.5-5.7 7.2-5.7s6.6 2 7.2 5.7"/>', '<path d="m8.5 7-5 5 5 5M15.5 7l5 5-5 5"/>', '<path d="m6 9 6 6 6-6"/>',
  ];
  const missing = paths.filter((p) => {
    if (KEPT.includes(p)) return false;
    const d = p.match(/\sd="([^"]+)"/);
    if (d) return !PROTO.includes(d[1]);
    const cx = p.match(/cx="([^"]+)"[^>]*cy="([^"]+)"[^>]*r="([^"]+)"/);
    if (cx) return !PROTO.includes(`cx="${cx[1]}" cy="${cx[2]}" r="${cx[3]}"`);
    return false;
  });
  if (missing.length) {
    fail('icons', 'Icon geometry not found in the prototype — it was redrawn, not copied.', missing.join('\n'));
  }
  if (!offenders.length && !strays.length && !missing.length) {
    pass('icons', `${paths.length} shapes, all from src/ui/icons.ts, all matching the prototype`);
  }
}

/* ── 3. Hex codes ──────────────────────────────────────────────────────── */
{
  const declared = new Set([...TOKENS.matchAll(/#[0-9A-Fa-f]{6}\b/g)].map((m) => m[0].toUpperCase()));
  const bad = [];
  for (const f of UI_FILES) {
    if (f.endsWith('tokens.ts')) continue;
    const src = fs.readFileSync(f, 'utf8');
    src.split('\n').forEach((line, i) => {
      if (/^\s*\*/.test(line) || /^\s*\/\//.test(line)) return; // comments
      for (const m of line.matchAll(/#[0-9A-Fa-f]{6}\b/g)) {
        const hex = m[0].toUpperCase();
        if (declared.has(hex)) continue;
        // A raw hex is only acceptable if the prototype itself uses it here.
        if (!PROTO.toUpperCase().includes(hex)) {
          bad.push(`${path.relative(ROOT, f)}:${i + 1}  ${m[0]}  (not a token, not in the prototype)`);
        }
      }
    });
  }
  if (bad.length) fail('hex', 'Hardcoded colours that are neither tokens nor in the prototype.', bad.join('\n'));
  else pass('hex', `${declared.size} tokens declared; no invented colours in src/ui`);
}

/* ── 4. Strings ────────────────────────────────────────────────────────── */
/*
 * Checked against RENDERED output, not source. An earlier version of this
 * check scanned double-quoted string literals and missed every paraphrase,
 * because almost all prose in this codebase lives inside template literals.
 * Rendering the real pages and reading their text nodes catches prose no
 * matter how it is written.
 *
 * Needs the dev server. Without it this check is SKIPPED and says so — a
 * silent skip would be worse than no check at all.
 */
/**
 * WIRING — every control reaches code, and every handler reaches a control.
 *
 * The other four checks compare what we render against the design. None of
 * them can see a button that renders perfectly and does nothing, which is the
 * failure that has actually bitten, repeatedly:
 *
 *   - the recorder bound to #build, a surface deleted with the old editor —
 *     twice, so recording a voiceover was impossible for two rebuilds;
 *   - renderEditor, build.ts and script.ts imported and never called, while
 *     the walk drove their selectors and reported "0 blocks" on pages with 24;
 *   - renderFootage, a dead near-copy edited twice instead of the live one.
 *
 * Each was invisible to typecheck, tests and every fidelity check. Both halves
 * below are cheap and would have caught all of them:
 *
 *   ids   — the client looks for an element no page renders  (a dead handler)
 *   classes — a page renders a control the client never reads (a dead button)
 *
 * Presentational classes are exempt by allowlist, because a styling hook is
 * not a control and there is no way to tell from the markup alone.
 */

/**
 * WIRED — a capability that nothing can reach is not a capability.
 *
 * Four things in one day turned out to be this: /enhance-audio, the
 * stream_uid columns, the /edl preview endpoint, and the container's
 * voice-over-footage branch. Every one was written, tested by hand, committed,
 * and then never connected to anything — and every one was found by accident,
 * by a different lens, because somebody happened to ask.
 *
 * The other checks compare what we RENDER against the design. `reachable`
 * covers API routes and tables. Neither can see an endpoint on the container
 * with no caller, or a function nobody imports, which is where all four hid.
 */
function checkWired() {
  const bad = [];
  const rel = (f) => path.relative(ROOT, f);
  /* Comments stripped, so a name surviving only in prose does not read as
     alive — several of these are discussed at length and called nowhere. */
  const decomment = (t) =>
    t.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/^\s*\/\/.*$/gm, ' ');

  /* Every container endpoint must have a caller. This is the exact check that
     would have caught /enhance-audio on the day it was written. */
  const box = fs.readFileSync(path.join(ROOT, 'container/render.mjs'), 'utf8');
  const srcAll = walk(path.join(ROOT, 'src')).map((f) => fs.readFileSync(f, 'utf8')).join('\n');
  for (const m of box.matchAll(/path === '"'"'(\/[a-z/-]+)'"'"'/g)) {
    const route = m[1];
    if (!srcAll.includes('container' + route)) {
      bad.push(`container${route} — the container serves it and nothing in src/ calls it`);
    }
  }

  /* Every export must be named somewhere other than its own definition. Tests
     and scripts count as users: a helper only the tests exercise is alive. */
  const files = [];
  for (const root of ['src', 'test', 'scripts']) {
    const d = path.join(ROOT, root);
    if (fs.existsSync(d)) walkAny(d, files);
  }
  /* MODULE PATHS ARE NOT USES. `scout-decompose.ts` contains the word
     "decompose", so every file that imports anything out of it counted as a
     caller for `decompose()` — which was exported and called nowhere, and
     this check said it was wired. Any export whose name is a word in its own
     filename got the same free pass. */
  const nospec = (t) => t.replace(/(["'])[^"'\n]*\1/g, (m) => (/[./]/.test(m) ? ' ' : m));
  const text = Object.fromEntries(files.map((f) => [f, nospec(decomment(fs.readFileSync(f, 'utf8')))]));
  for (const f of files) {
    if (!f.includes(`${path.sep}src${path.sep}`)) continue;
    for (const m of fs.readFileSync(f, 'utf8').matchAll(/^export (?:async )?(?:function|const) (\w+)/gm)) {
      const name = m[1];
      let uses = 0;
      for (const t of Object.values(text)) uses += (t.match(new RegExp('\\b' + name + '\\b', 'g')) || []).length;
      if (uses <= 1) bad.push(`${rel(f)}: ${name} — exported and referenced nowhere`);
    }
  }

  if (bad.length) {
    fail('wired', 'Built, and nothing can reach it.', bad.join('\n'));
  } else {
    pass('wired', 'every container endpoint has a caller; every export is referenced');
  }
}

/**
 * ROOM — every token budget is watched by something.
 *
 * THREE TIMES. A `max_tokens` sized for the ANSWER cuts a reasoning model
 * off mid-thought, `assistantText` drops the thinking, and what arrives is
 * an empty parse that every caller treats as "the model had nothing to say":
 *
 *   src/naming.ts     32 → every call returned exactly 32, found by hand
 *   src/judge.ts    2000 → two claims of nineteen lost, read as over-caution
 *   src/judge.ts    5300 → the hardest claim spends 4355, failed under load
 *
 * Not one announced itself, and each was found by a different accident. So
 * the rule is structural rather than a number: a file that sets a text
 * budget must route through something that reads the budget back out and
 * says when it was spent — `runRead` or `callReason`, both in src/llm.ts.
 *
 * NO FLOOR IS ASSERTED HERE. A minimum would be a threshold invented against
 * nothing, which is what this codebase refuses everywhere else; the runtime
 * warning is the measurement, and it only exists if the call is wired to it.
 *
 * Comments are stripped first, so the three numbers in the doc comment above
 * each budget do not read as budgets. Embedding, transcription and
 * text-to-speech calls set no `max_tokens` and are therefore not matched —
 * there is nothing to truncate.
 */
function checkRoom() {
  const bad = [];
  const rel = (f) => path.relative(ROOT, f);
  const decomment = (t) =>
    t.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/^\s*\/\/.*$/gm, ' ');

  /*
   * COUNTED, BECAUSE THE FIRST VERSION PASSED WITH ITS MATCHER BROKEN.
   * Replacing the test below with `continue` — so the rule examined nothing
   * at all — printed the same green line as a clean run. That is the fault
   * that let `reachable`'s route check never fire once, arriving in a rule
   * written the day after it was fixed. A check that cannot tell "nothing is
   * wrong" from "I did not look" is decoration.
   */
  let seen = 0;
  for (const f of walk(path.join(ROOT, 'src'))) {
    /*
     * A ONE-TOKEN CALL IS A PROBE, NOT AN ANSWER. src/own-key.ts checks a
     * person's key by using it once with `max_tokens: 1` and reads only the
     * status and the rate-limit headers; the text is never parsed, so there
     * is nothing a truncation could hide. Exactly 1 and nothing else: a 2
     * is a budget for an answer, and is checked like any other.
     */
    const code = decomment(fs.readFileSync(f, 'utf8')).replace(/\bmax_tokens\s*:\s*1(?![\d.])/g, ' ');
    if (!/\bmax_?[Tt]okens\s*:/.test(code)) continue;
    seen += 1;
    /* llm.ts is where both of them live. */
    if (path.basename(f) === 'llm.ts') continue;
    /*
     * `callRouted` COUNTS, because it is callReason with the breaker around
     * it — src/breaker.ts calls through, so the budget is still read back
     * out and still reported. Added when the judge moved onto it and this
     * rule said the budget was unwatched; the rule was right to ask and
     * wrong about the name.
     */
    if (/\brunRead\s*\(/.test(code) || /\bcall(?:Reason|Routed)\s*\(/.test(code)) continue;
    /*
     * A STREAMED REPLY WATCHES ITS OWN STOP. src/talk-stream.ts answers in
     * pieces as they are written, so it can't go through callReason, which
     * waits for the whole answer. It reads the provider's stop reason off the
     * stream instead (`stopOf`) and says the reply was cut off when it was.
     * Both have to be there: the reading and the saying.
     */
    if (/(?<!function\s+)\bstopOf\s*\(/.test(code) && /\byield\s+CUT_SAYS\b/.test(code)) continue;
    /*
     * A CALL WITH A TOOL OF THE PROVIDER'S OWN WATCHES ITS OWN ROOM.
     * src/said-find.ts asks Claude with its web search on, which callReason
     * has no way to send, and a turn can come back paused and be sent again.
     * It hands its count to `reportRoom`, the same line callReason uses, and
     * says to the person that the answer was cut off. Both have to be there:
     * the measuring and the saying.
     */
    if (/\breportRoom\s*\(/.test(code) && /\bfail\(\s*\w+\.cut\s*\)/.test(code)) continue;
    bad.push(
      `${rel(f)} — sets a token budget and reaches none of runRead, callReason or callRouted, ` +
        `so a truncated answer there is indistinguishable from an empty one`,
    );
  }

  if (bad.length) {
    fail('room', 'A token budget nothing is watching.', bad.join('\n'));
  } else if (seen < 2) {
    fail(
      'room',
      'This rule found no token budgets, and src/ has a dozen.',
      `matched ${seen} file(s) — the matcher is broken, not the code`,
    );
  } else {
    pass('room', `${seen} token budgets in src/, all reporting when they are spent`);
  }
}

/**
 * FONTS — the container renders in the same faces the browser approved in.
 *
 * src/ui/fonts is the one source of truth and container/fonts is a copy,
 * because wrangler builds the image with the Dockerfile's own directory as
 * the build context and COPY cannot reach outside it. A symlink does not
 * help — Docker copies the link, not its target.
 *
 * So the copy can fall behind, and this is what stops it. Doc 08 calls the
 * generated still "the approval checkpoint": a picture approved in Instrument
 * Sans and rendered in whatever fontconfig falls back to is not the picture
 * that was approved, and nothing about that failure is visible until somebody
 * compares an export with its preview.
 *
 * Byte-for-byte, not by name: a face replaced upstream keeps its filename.
 */
function checkFonts() {
  const bad = [];
  const from = path.join(ROOT, 'src/ui/fonts');
  const to = path.join(ROOT, 'container/fonts');

  const woff2 = (dir) =>
    fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.woff2')).sort() : [];
  const want = woff2(from);
  const have = woff2(to);

  if (!want.length) {
    fail('fonts', 'src/ui/fonts has no faces in it, which cannot be right.', 'nothing to compare');
    return;
  }

  for (const f of want) {
    if (!have.includes(f)) {
      bad.push(`${f} — the app serves it and the container has never seen it`);
      continue;
    }
    if (!fs.readFileSync(path.join(from, f)).equals(fs.readFileSync(path.join(to, f)))) {
      bad.push(`${f} — the app's copy and the container's differ`);
    }
  }
  for (const f of have) {
    if (!want.includes(f)) bad.push(`${f} — in container/fonts and served by nothing`);
  }

  /* And the Dockerfile has to actually install them, or the copy is a
     directory nobody reads. */
  const docker = fs.readFileSync(path.join(ROOT, 'container/Dockerfile'), 'utf8');
  if (!/COPY\s+fonts\//.test(docker)) bad.push('container/Dockerfile never copies fonts/ in');
  if (!/fc-cache/.test(docker)) bad.push('container/Dockerfile never runs fc-cache, so fontconfig will not see them');
  if (!/librsvg2-bin/.test(docker)) bad.push('container/Dockerfile has no SVG rasteriser, so a generated picture cannot be drawn');

  if (bad.length) {
    fail('fonts', 'The render would set its type in a different face from the one approved. `npm run fonts`.', bad.join('\n'));
  } else {
    pass('fonts', `${want.length} faces shared with the container, byte for byte`);
  }
}

/** Every .ts/.cjs/.mjs under a directory. */
function walkAny(dir, out) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walkAny(p, out);
    else if (/\.(ts|cjs|mjs)$/.test(p)) out.push(p);
  }
  return out;
}

/*
 * A backtick inside client.ts.
 *
 * The file is one String.raw template, so a backtick anywhere in it — in a
 * string, in a comment, quoting a line of code in prose — closes the template
 * early and the build fails with an error pointing at whatever follows. It
 * happened four times in one session, twice in comments, and each time cost a
 * dead dev server and a confusing esbuild message before the cause was
 * obvious. It is one line to check and it can never happen again.
 */
/**
 * A BACKTICK INSIDE A TEMPLATE LITERAL ENDS IT, and a comment in there is
 * not a comment.
 *
 * TWO CHECKS, because they catch different halves of the same mistake.
 *
 * THE PARSER, over every file in src/ui. Inside a template literal a
 * slash-star is text, and the parser does not know you meant to explain
 * something — one backtick in it ends the literal and what follows is read
 * as code. This landed in shell.ts (a note inside the stylesheet) and in
 * home.ts (an HTML comment inside the composer) within an hour of each
 * other; both took the whole page down, and neither file had anything
 * watching it, because the rule below only ever looked at client.ts.
 *
 * `npx tsc` does not catch it — the text after the stray backtick is often
 * still valid TypeScript, and client.ts is not typechecked at all. esbuild
 * does, which is why the check IS esbuild rather than a scanner that
 * approximates it: a hand-written lexer was tried first and reported four
 * false positives on JSDoc that was never inside a template, which is the
 * failure mode of every almost-right parser.
 *
 * THE LINE SCAN, for client.ts alone. The parser only objects when the
 * leftover text happens to be invalid; a backtick that truncates the client
 * and leaves something that still parses is silent, and the client is one
 * String.raw template where any backtick at all is wrong.
 */
function checkTemplateParses() {
  const files = walk(path.join(ROOT, 'src/ui'));
  if (files.length < 5) {
    fail('template', 'This rule found almost no files, and src/ui has a dozen.', 'read ' + files.length);
    return false;
  }
  const r = spawnSync(
    'npx',
    ['esbuild', '--loader:.ts=ts', '--outdir=' + path.join(os.tmpdir(), 'aldershot-parse'), '--log-level=warning', ...files],
    { cwd: ROOT, encoding: 'utf8' },
  );
  if (r.status === 0) return files.length;
  fail(
    'template',
    'A file in src/ui does not parse. A backtick inside a template literal is the usual reason — a comment in there is not a comment.',
    (r.stderr || r.stdout || '').trim().split('\n').slice(0, 12).join('\n'),
  );
  return false;
}

function checkTemplate() {
  const parsed = checkTemplateParses();
  if (parsed === false) return;

  const file = path.join(ROOT, 'src/ui/client.ts');
  const src = fs.readFileSync(file, 'utf8');
  const lines = src.split('\n');
  const open = lines.findIndex((l) => l.includes('String.raw`'));
  if (open < 0) {
    fail('template', 'src/ui/client.ts no longer opens with String.raw` — this check is out of date.');
    return;
  }
  const strays = [];
  for (let i = open + 1; i < lines.length; i++) {
    const line = lines[i];
    if (line.trim() === '`;') break;
    if (line.includes('`')) strays.push((i + 1) + ': ' + line.trim().slice(0, 90));
  }
  if (strays.length) {
    fail(
      'template',
      'A backtick inside client.ts closes its String.raw template early. Comments count.',
      strays.join('\n'),
    );
  } else {
    pass('template', parsed + ' files in src/ui parse, and no backtick escapes the String.raw body of client.ts');
  }
}

function checkWiring() {
  const pageFiles = walk(path.join(ROOT, 'src/ui')).filter((f) => !f.endsWith('client.ts'));
  const pages = pageFiles.map((f) => fs.readFileSync(f, 'utf8')).join('\n');
  /*
   * WHAT COUNTS AS CODE: client.ts, and the small scripts a page ships with
   * itself — the film's conversation follows the open scene with one
   * (src/ui/pages/film-talk.ts, TALK_SCRIPT). Only the BODIES of those
   * scripts, never the page around them: a page's markup declares its
   * classes, and a haystack that includes the declaration matches itself,
   * which is how the reachable check's route rule never fired once.
   */
  const pageScripts = [...pages.matchAll(/<script type="module">([\s\S]*?)<\/script>/g)].map((m) => m[1]).join('\n');
  const client = fs.readFileSync(path.join(ROOT, 'src/ui/client.ts'), 'utf8') + '\n' + pageScripts;

  /* Ids the client hunts for, against ids anything renders. */
  const wanted = [...new Set([...client.matchAll(/(?:\$|document\.querySelector)\("#([A-Za-z0-9_-]+)"\)/g)].map((m) => m[1]))];
  /* Some elements the client builds itself — the upload chip is created on
     first use and appended to the body, so no page renders it and it is not
     orphaned. Anything client.ts assigns an id to counts as rendered. */
  const madeInJs = new Set([...client.matchAll(/\.id\s*=\s*"([A-Za-z0-9_-]+)"/g)].map((m) => m[1]));
  const orphanIds = wanted.filter((id) => !madeInJs.has(id) && !new RegExp(`id="${id}"`).test(pages));

  /* Classes rendered on something interactive, against classes the client
     references. A class on a plain div is styling; a class on a button, a
     form, or something with a role is a control that has to be reachable. */
  const INTERACTIVE = /<(?:button|form|input|textarea|select|a|audio|video)\b[^>]*class="([a-z][a-z0-9 -]*)"|class="([a-z][a-z0-9 -]*)"[^>]*role="button"/g;
  const rendered = new Set();
  for (const m of pages.matchAll(INTERACTIVE)) {
    for (const cls of (m[1] || m[2]).split(/\s+/)) if (cls) rendered.add(cls);
  }
  /* Hooks that exist for CSS or layout only. Each one is a deliberate
     exemption, not a way to quiet the check. */
  /* ln-page, ln-t and ln-s are the front page's type (decision 60): a link or a button there takes its size from one of them and sets none of its own. */
  /* mat-offer, mat-put and mat-line are a row, a form and a line of Material (src/ui/pages/material.ts): each works as the plain form or link it is, and its press is caught by data-swap. */
  /* lib-form and lib-offer are plain forms of Footage's, and a lib-o is pressed by its data-f (src/ui/pages/footage-library.ts). */
  const PRESENTATIONAL = new Set([/* the film's page: presses that are links, and what the page's script finds by attribute */ 'fb-press', 'fb-grip', 'now-say-ok', 'fb-quiet', 'fb-solid', 'fwh-block', 'fp-record', 'fp-turn', 'yt-said', 'yt-opt', 'yt-main', 'yt-quiet', 'yt-pic', 'yt-rec', 'fp-export', 'fp-back', /* the Mail page's links and its box for telling Claude what to say: plain links and a form */ 'ml-row', 'ml-back', 'ml-steer', 'lib-form', 'lib-offer', 'lib-o', 'mat-offer', 'mat-put', 'mat-line', 'chip', 'editor-aside', 'nav-anchor', 'sel-box', 'seg-pill', 'rec-bar', 'blk-frame', 'scn-f', 'ln-page', 'ln-t', 'ln-s', 'hf-in', 'hf-go', 'hf-btn', 'hf-th', 'ph-clean', 'pick', 'pick-ask']);
  const orphanClasses = [...rendered]
    .filter((c) => !PRESENTATIONAL.has(c))
    .filter((c) => !new RegExp(`["'.]${c.replace(/[-]/g, '\\-')}\\b`).test(client));

  /*
   * And the direction that actually caused the worst of these: a class the
   * CLIENT binds that no page renders. The recorder was bound to .record for
   * a whole rebuild while Build rendered .beat-action — the handler and the
   * route both existed and recording a voiceover was impossible.
   */
  const bound = [...new Set([
    ...[...client.matchAll(/querySelectorAll?\("\.([a-z][a-z0-9-]*)"/g)].map((m) => m[1]),
    ...[...client.matchAll(/\.closest\("\.([a-z][a-z0-9-]*)"/g)].map((m) => m[1]),
  ])];
  /* The same exemption the ids get, one line above: some markup the client
     builds itself — a search result, a floating action — so no page renders
     it and it is not orphaned. Anything client.ts puts a class on counts as
     rendered, exactly as anything it puts an id on does. */
  const classedInJs = new Set();
  for (const m of client.matchAll(/class=\\?["']([a-z][a-z0-9 -]*)\\?["']/g)) {
    for (const cls of m[1].split(/\s+/)) if (cls) classedInJs.add(cls);
  }
  const orphanHandlers = bound.filter(
    (c) => !classedInJs.has(c) && !new RegExp(`class="[^"]*\\b${c}\\b`).test(pages),
  );

  if (orphanIds.length || orphanClasses.length || orphanHandlers.length) {
    fail(
      'wiring',
      'A control and its code are not connected. Either it is dead and should go, or it was never wired.',
      [
        ...orphanIds.map((id) => `client.ts looks for #${id} — no page renders it`),
        ...orphanClasses.map((c) => `.${c} is rendered on a control — neither client.ts nor a page's own script reads it`),
        ...orphanHandlers.map((c) => `client.ts binds .${c} — no page renders it`),
      ].join('\n'),
    );
  } else {
    pass('wiring', `${wanted.length} ids and ${bound.length} classes bound, ${rendered.size} controls rendered — all connected`);
  }
}

/*
 * THE COPY MACHINERY, AT MODULE SCOPE.
 *
 * All of this lived inside checkStrings, which needs a running server — so
 * the ability to ask "is this string in a design?" was only available on a
 * machine with one, and the landing page is a PURE FUNCTION that never
 * needed a server at all. Two red CI runs came of that: copy written here,
 * unverifiable here, pushed with "strings is left to CI".
 *
 * checkCopy below uses it without a browser. checkStrings still owns the
 * crawl, which really does need one.
 */
/* The owner's word is video (decision 215); the designs and the sign-offs under them say film. Either is the same word here, and `npm test`'s said-video is what keeps film off the page. */
const oneWord = (s) => s.replace(/\b([Ff])ilm(s?)\b(?![\w-]*=)/g, (_, f, n) => (f === 'F' ? 'Video' : 'video') + n);
const normalise = (s) => oneWord(s.replace(/\s+/g, ' ').replace(/[\u2019']/g, "'").trim());
const proto = normalise(PROTO.replace(/<[^>]+>/g, ' '));
const protoRaw = normalise(PROTO);

/*
 * Exact text nodes from the prototype, so a SHORT string has to match a
 * whole label rather than merely appear somewhere.
 *
 * This exists because "THE WORDS" passed while the prototype says "EDITING
 * THE WORDS" — a substring match, and a real defect that shipped. Long prose
 * still matches by substring, since it is often assembled from fragments,
 * but a short label now has to be a label that exists.
 */
/*
 * A SHORT string has to sit on a real boundary in the prototype — wrapped in
 * quotes, or alone between two tags. Merely appearing somewhere is not
 * enough: "THE WORDS" passed that way while the prototype says "EDITING THE
 * WORDS", and the wrong pill shipped.
 *
 * Boundary matching rather than parsing, because scanning 4,000 lines for
 * quote PAIRS misaligns after any odd quote and silently loses real strings —
 * it dropped every stage-tab label when tried.
 */
/*
 * Deliberate additions, each with the reason it exists.
 *
 * This list is the ONLY sanctioned way to add copy the prototype does not
 * contain, and it is kept tiny on purpose: the whole value of this check is
 * that it fails loudly on invented wording. Loosening the matcher instead
 * would have hidden the next paraphrase along with this one.
 */
const SIGNED_OFF = new Map([
  ["Trim", "Trimming a recorded line (decision 225; the owner, 30 Dec 2026: take words out of the middle, close the gap; shorten long pauses)."],
  ["Shorten the long pauses", "Trimming a recorded line (decision 225; the owner, 30 Dec 2026: take words out of the middle, close the gap; shorten long pauses)."],
  ["In every line you've recorded. Short leaves a quarter of a second, Natural about half, Roomy a little more. Each line's shot gets shorter with it.", "Trimming a recorded line (decision 225; the owner, 30 Dec 2026: take words out of the middle, close the gap; shorten long pauses)."],
  ["Shorten them", "Trimming a recorded line (decision 225; the owner, 30 Dec 2026: take words out of the middle, close the gap; shorten long pauses)."],
  ["It's being trimmed. It comes in here when it's done, in a few seconds.", "Trimming a recorded line (decision 225; the owner, 30 Dec 2026: take words out of the middle, close the gap; shorten long pauses)."],
  ["A small copy of the video is made and measured. It finds where there is nothing to hear, where somebody is cut off, where music covers a voice, where a clip was edited before you got it, and where one shakes or is too dark to see.", "How a clip was filmed, in the check (decision 232; the owner, 30 Dec 2026: shot quality check)."],
  ["Nobody is cut off, nothing covers a voice, there is no stretch with nothing to hear, no clip has somebody else's cuts in it, and none shakes or is too dark to see.", "How a clip was filmed, in the check (decision 232; the owner, 30 Dec 2026: shot quality check)."],
  ["Your best lines", "The line bank (decision 234; the owner, 30 Dec 2026: every strong line in one place, by idea, used and unused)."],
  ["Sentences from your own videos that stand by themselves, under the idea each is about. Tick some to start a video with them.", "The line bank (decision 234; the owner, 30 Dec 2026: every strong line in one place, by idea, used and unused)."],
  ["All", "The line bank (decision 234; the owner, 30 Dec 2026: every strong line in one place, by idea, used and unused)."],
  ["Used", "The line bank (decision 234; the owner, 30 Dec 2026: every strong line in one place, by idea, used and unused)."],
  ["All of them", "The line bank (decision 234; the owner, 30 Dec 2026: every strong line in one place, by idea, used and unused)."],
  ["What you noticed", "The line bank (decision 234; the owner, 30 Dec 2026: every strong line in one place, by idea, used and unused)."],
  ["About you", "The line bank (decision 234; the owner, 30 Dec 2026: every strong line in one place, by idea, used and unused)."],
  ["New video from these", "The line bank (decision 234; the owner, 30 Dec 2026: every strong line in one place, by idea, used and unused)."],
  ["There are none yet. They come from your own videos, once those have been read.", "The line bank (decision 234; the owner, 30 Dec 2026: every strong line in one place, by idea, used and unused)."],
  ["None like that.", "The line bank (decision 234; the owner, 30 Dec 2026: every strong line in one place, by idea, used and unused)."],
  ["Tick a line first.", "The line bank (decision 234; the owner, 30 Dec 2026: every strong line in one place, by idea, used and unused)."],
  ["Those words couldn't be found in the recording, so nothing was made.", "The line bank (decision 234; the owner, 30 Dec 2026: every strong line in one place, by idea, used and unused)."],
  ["Everything else", "The line bank (decision 234; the owner, 30 Dec 2026: every strong line in one place, by idea, used and unused)."],
  ["How the captions look", "How the captions look (decision 233; the owner, 30 Dec 2026: quiet captions, small and low)."],
  ["Big, on a dark bar", "How the captions look (decision 233; the owner, 30 Dec 2026: quiet captions, small and low)."],
  ["Small and low", "How the captions look (decision 233; the owner, 30 Dec 2026: quiet captions, small and low)."],
  ["Into focus, or out of it", "Into focus and out of it (decision 231; the owner, 30 Dec 2026: focus pull on video)."],
  ["The picture starts soft and comes sharp, like a lens being turned. Or it goes soft. It happens on a word, or if you leave the word empty, as the shot starts or ends.", "Into focus and out of it (decision 231; the owner, 30 Dec 2026: focus pull on video)."],
  ["Into focus", "Into focus and out of it (decision 231; the owner, 30 Dec 2026: focus pull on video)."],
  ["Out of focus", "Into focus and out of it (decision 231; the owner, 30 Dec 2026: focus pull on video)."],
  ["It comes into focus", "Into focus and out of it (decision 231; the owner, 30 Dec 2026: focus pull on video)."],
  ["It goes out of focus", "Into focus and out of it (decision 231; the owner, 30 Dec 2026: focus pull on video)."],
  ["Match cuts", "Match cuts (decision 258; the owner, 1 Jan 2027: arms out in one year, and the move finishes in another)."],
  ["Two of your silent clips where somebody is in the same pose. Cut from one to the other on that moment and it looks like one move.", "Match cuts (decision 258; the owner, 1 Jan 2027: arms out in one year, and the move finishes in another)."],
  ["Look for them", "Match cuts (decision 258; the owner, 1 Jan 2027: arms out in one year, and the move finishes in another)."],
  ["Look at the new clips", "Match cuts (decision 258; the owner, 1 Jan 2027: arms out in one year, and the move finishes in another)."],
  ["Nobody has gone through the clips yet. It takes a few seconds a clip, and you can leave the page.", "Match cuts (decision 258; the owner, 1 Jan 2027: arms out in one year, and the move finishes in another)."],
  ["Going through the clips now. This page fills in by itself.", "Match cuts (decision 258; the owner, 1 Jan 2027: arms out in one year, and the move finishes in another)."],
  ["There aren't two silent clips in this video to look between yet.", "Match cuts (decision 258; the owner, 1 Jan 2027: arms out in one year, and the move finishes in another)."],
  ["No two of them match closely enough. It looks for a clear pose, like a hand up or arms out, with one person near the camera.", "Match cuts (decision 258; the owner, 1 Jan 2027: arms out in one year, and the move finishes in another)."],
  ["One after the other already", "Match cuts (decision 258; the owner, 1 Jan 2027: arms out in one year, and the move finishes in another)."],
  ["Brought together", "Match cuts (decision 258; the owner, 1 Jan 2027: arms out in one year, and the move finishes in another)."],
  ["These are apart in your video. The second one comes in halfway through the first one's line, and it stays where it was as well.", "Match cuts (decision 258; the owner, 1 Jan 2027: arms out in one year, and the move finishes in another)."],
  ["Play the cut", "Match cuts (decision 258; the owner, 1 Jan 2027: arms out in one year, and the move finishes in another)."],
  ["Cut on it", "Match cuts (decision 258; the owner, 1 Jan 2027: arms out in one year, and the move finishes in another)."],
  ["Done. The two clips meet on that moment now.", "Match cuts (decision 258; the owner, 1 Jan 2027: arms out in one year, and the move finishes in another)."],
  ["See it in the video", "Match cuts (decision 258; the owner, 1 Jan 2027: arms out in one year, and the move finishes in another)."],
  ["That's put back as it was.", "Match cuts (decision 258; the owner, 1 Jan 2027: arms out in one year, and the move finishes in another)."],
  ["The video has changed since this page was opened, so nothing was cut. Here is what there is now.", "Match cuts (decision 258; the owner, 1 Jan 2027: arms out in one year, and the move finishes in another)."],
  ["Places", "The places in a video (decision 235; the owner, 30 Dec 2026: lots of location changes, doubles, matching by place)."],
  ["See it by place", "The places in a video (decision 235; the owner, 30 Dec 2026: lots of location changes, doubles, matching by place)."],
  ["Your clips, put together by where they look to have been filmed. The other side of the same room can look like somewhere else.", "The places in a video (decision 235; the owner, 30 Dec 2026: lots of location changes, doubles, matching by place)."],
  ["Look at the clips", "The places in a video (decision 235; the owner, 30 Dec 2026: lots of location changes, doubles, matching by place)."],
  ["Look at the new ones", "The places in a video (decision 235; the owner, 30 Dec 2026: lots of location changes, doubles, matching by place)."],
  ["Nobody has looked at them yet. It takes a second or two a clip, and you can leave the page.", "The places in a video (decision 235; the owner, 30 Dec 2026: lots of location changes, doubles, matching by place)."],
  ["Looking at the clips now. This page fills in by itself.", "The places in a video (decision 235; the owner, 30 Dec 2026: lots of location changes, doubles, matching by place)."],
  ["It stopped before it finished. Press it again and it goes on from there.", "The places in a video (decision 235; the owner, 30 Dec 2026: lots of location changes, doubles, matching by place)."],
  ["There are no clips or photos in this video yet.", "The places in a video (decision 235; the owner, 30 Dec 2026: lots of location changes, doubles, matching by place)."],
  ["Seen once", "The places in a video (decision 235; the owner, 30 Dec 2026: lots of location changes, doubles, matching by place)."],
  ["Almost the same picture", "The places in a video (decision 235; the owner, 30 Dec 2026: lots of location changes, doubles, matching by place)."],
  ["These come from different files, but somebody watching may think it is the same clip again.", "The places in a video (decision 235; the owner, 30 Dec 2026: lots of location changes, doubles, matching by place)."],
  ["Keep to a few places", "The places in a video (decision 235; the owner, 30 Dec 2026: lots of location changes, doubles, matching by place)."],
  ["Pick how many, and these are the shots that are somewhere else.", "The places in a video (decision 235; the owner, 30 Dec 2026: lots of location changes, doubles, matching by place)."],
  ["Every shot is in one of them.", "The places in a video (decision 235; the owner, 30 Dec 2026: lots of location changes, doubles, matching by place)."],
  ["Cut there instead", "The places in a video (decision 235; the owner, 30 Dec 2026: lots of location changes, doubles, matching by place)."],
  ["Done. Those sections cut in now. Each one's shot page can put the dissolve back.", "The places in a video (decision 235; the owner, 30 Dec 2026: lots of location changes, doubles, matching by place)."],
  ["‹ Back to Style", "The places in a video (decision 235; the owner, 30 Dec 2026: lots of location changes, doubles, matching by place)."],
  ["Read it all in one go", "The whole script read in one go (decision 241; the owner, 1 Jan 2027: one take, sorted into lines for you)."],
  ["‹ Back to the video", "The whole script read in one go (decision 241; the owner, 1 Jan 2027: one take, sorted into lines for you)."],
  ["Read the script from start to end, the way you would tell it. If you trip, stop, and say that line again: the last time you say it is the one used. Skip a line if you like. When you're done, each line is found in the recording and put where it goes.", "The whole script read in one go (decision 241; the owner, 1 Jan 2027: one take, sorted into lines for you)."],
  ["Record here", "The whole script read in one go (decision 241; the owner, 1 Jan 2027: one take, sorted into lines for you)."],
  ["I'm done", "The whole script read in one go (decision 241; the owner, 1 Jan 2027: one take, sorted into lines for you)."],
  ["Bring in a recording", "The whole script read in one go (decision 241; the owner, 1 Jan 2027: one take, sorted into lines for you)."],
  ["One you made on your phone is fine: a voice memo, or a video, which is only listened to.", "The whole script read in one go (decision 241; the owner, 1 Jan 2027: one take, sorted into lines for you)."],
  ["Throw it away and start again", "The whole script read in one go (decision 241; the owner, 1 Jan 2027: one take, sorted into lines for you)."],
  ["Use this recording", "The whole script read in one go (decision 241; the owner, 1 Jan 2027: one take, sorted into lines for you)."],
  ["Save it as a file", "The whole script read in one go (decision 241; the owner, 1 Jan 2027: one take, sorted into lines for you)."],
  ["Your recording is being listened to. You can leave this page, and it fills in by itself.", "The whole script read in one go (decision 241; the owner, 1 Jan 2027: one take, sorted into lines for you)."],
  ["Found", "The whole script read in one go (decision 241; the owner, 1 Jan 2027: one take, sorted into lines for you)."],
  ["Where you read a line more than once, the last one is used and the others are kept.", "The whole script read in one go (decision 241; the owner, 1 Jan 2027: one take, sorted into lines for you)."],
  ["Not found", "The whole script read in one go (decision 241; the owner, 1 Jan 2027: one take, sorted into lines for you)."],
  ["Skipped, or too far from what is written. Record these by themselves, or read them again in another recording.", "The whole script read in one go (decision 241; the owner, 1 Jan 2027: one take, sorted into lines for you)."],
  ["You also said", "The whole script read in one go (decision 241; the owner, 1 Jan 2027: one take, sorted into lines for you)."],
  ["These aren't in the script. Listen to them: if one is better than what is written, write it in where you want it.", "The whole script read in one go (decision 241; the owner, 1 Jan 2027: one take, sorted into lines for you)."],
  ["Watch it with your voice", "The whole script read in one go (decision 241; the owner, 1 Jan 2027: one take, sorted into lines for you)."],
  ["Record this line", "The whole script read in one go (decision 241; the owner, 1 Jan 2027: one take, sorted into lines for you)."],
  ["There are no lines of yours to read in this video yet.", "The whole script read in one go (decision 241; the owner, 1 Jan 2027: one take, sorted into lines for you)."],
  ["Hear it", "The whole script read in one go (decision 241; the owner, 1 Jan 2027: one take, sorted into lines for you)."],
  ["Stop", "The whole script read in one go (decision 241; the owner, 1 Jan 2027: one take, sorted into lines for you)."],
  ["Before the first line", "The whole script read in one go (decision 241; the owner, 1 Jan 2027: one take, sorted into lines for you)."],
  ["After:", "The whole script read in one go (decision 241; the owner, 1 Jan 2027: one take, sorted into lines for you)."],
  ["That recording is over 95 MB. Save it as an MP3 or an M4A, which is much smaller and sounds the same, and bring that in.", "The whole script read in one go (decision 241; the owner, 1 Jan 2027: one take, sorted into lines for you)."],
  ["That isn't a recording this can open. An M4A, an MP3, a WAV or a video is.", "The whole script read in one go (decision 241; the owner, 1 Jan 2027: one take, sorted into lines for you)."],
  ["See it beside this one", "Two versions side by side (decision 230; the owner, 30 Dec 2026)."],
  ["Its script", "Two versions side by side (decision 230; the owner, 30 Dec 2026)."],
  ["As it was", "Two versions side by side (decision 230; the owner, 30 Dec 2026)."],
  ["As it is now", "Two versions side by side (decision 230; the owner, 30 Dec 2026)."],
  ["What is different", "Two versions side by side (decision 230; the owner, 30 Dec 2026)."],
  ["Press one and both go to it.", "Two versions side by side (decision 230; the owner, 30 Dec 2026)."],
  ["Nothing in the script is different.", "Two versions side by side (decision 230; the owner, 30 Dec 2026)."],
  ["Make a shorter one", "A shorter one of the same video (decision 229; the owner, 30 Dec 2026: short, medium and long cuts of one film from the same lines)."],
  ["A shorter one", "A shorter one of the same video (decision 229; the owner, 30 Dec 2026: short, medium and long cuts of one film from the same lines)."],
  ["The same video with fewer lines. Pick a length and it chooses what stays.", "A shorter one of the same video (decision 229; the owner, 30 Dec 2026: short, medium and long cuts of one film from the same lines)."],
  ["Pick a length. It keeps the start, the end and the lines closest to what the video is about. Tick or untick any line, then make it. It is made as a new video, with your recordings and clips still on their lines. This one isn't changed.", "A shorter one of the same video (decision 229; the owner, 30 Dec 2026: short, medium and long cuts of one film from the same lines)."],
  ["Make this one", "A shorter one of the same video (decision 229; the owner, 30 Dec 2026: short, medium and long cuts of one film from the same lines)."],
  ["This video is too short to make a shorter one of.", "A shorter one of the same video (decision 229; the owner, 30 Dec 2026: short, medium and long cuts of one film from the same lines)."],
  ["Keep at least one line.", "A shorter one of the same video (decision 229; the owner, 30 Dec 2026: short, medium and long cuts of one film from the same lines)."],
  ["That is every line, so it would be the same video. Leave something out first.", "A shorter one of the same video (decision 229; the owner, 30 Dec 2026: short, medium and long cuts of one film from the same lines)."],
  ["It couldn't be made with those lines left out. Nothing was changed.", "A shorter one of the same video (decision 229; the owner, 30 Dec 2026: short, medium and long cuts of one film from the same lines)."],
  ["Nothing said here", "A shorter one of the same video (decision 229; the owner, 30 Dec 2026: short, medium and long cuts of one film from the same lines)."],
  ["In the clip:", "A shorter one of the same video (decision 229; the owner, 30 Dec 2026: short, medium and long cuts of one film from the same lines)."],
  ["Your name in the corner", "A name in the corner (decision 228; the owner, 30 Dec 2026: signature, a faint mark, set once)."],
  ["Small and faint, at the bottom right, over the whole video.", "A name in the corner (decision 228; the owner, 30 Dec 2026: signature, a faint mark, set once)."],
  ["Your name, or your channel's", "A name in the corner (decision 228; the owner, 30 Dec 2026: signature, a faint mark, set once)."],
  ["On every new video too", "A name in the corner (decision 228; the owner, 30 Dec 2026: signature, a faint mark, set once)."],
  ["Change it", "A name in the corner (decision 228; the owner, 30 Dec 2026: signature, a faint mark, set once)."],
  ["How you like your videos", "How you like your videos (decision 227; the owner, 30 Dec 2026: a style that learns from his corrections, each a rule he can see and switch off)."],
  ["Every new video starts this way, and Claude reads these before it writes or changes one for you. The videos you have already made stay as they are.", "How you like your videos (decision 227; the owner, 30 Dec 2026: a style that learns from his corrections, each a rule he can see and switch off)."],
  ["Start every new video this way?", "How you like your videos (decision 227; the owner, 30 Dec 2026: a style that learns from his corrections, each a rule he can see and switch off)."],
  ["Yes, every new one", "How you like your videos (decision 227; the owner, 30 Dec 2026: a style that learns from his corrections, each a rule he can see and switch off)."],
  ["No", "How you like your videos (decision 227; the owner, 30 Dec 2026: a style that learns from his corrections, each a rule he can see and switch off)."],
  ["Write a rule in your own words", "How you like your videos (decision 227; the owner, 30 Dec 2026: a style that learns from his corrections, each a rule he can see and switch off)."],
  ["Never use a whip pan. Keep a clip silent unless somebody is speaking.", "How you like your videos (decision 227; the owner, 30 Dec 2026: a style that learns from his corrections, each a rule he can see and switch off)."],
  ["Remove", "How you like your videos (decision 227; the owner, 30 Dec 2026: a style that learns from his corrections, each a rule he can see and switch off)."],
  ["Every new video will start that way. It's in Settings, where you can switch it off.", "How you like your videos (decision 227; the owner, 30 Dec 2026: a style that learns from his corrections, each a rule he can see and switch off)."],
  ["All right. It will only be asked again if you do the same in two newer videos.", "How you like your videos (decision 227; the owner, 30 Dec 2026: a style that learns from his corrections, each a rule he can see and switch off)."],
  ["That is as many as there is room for. Remove one first.", "How you like your videos (decision 227; the owner, 30 Dec 2026: a style that learns from his corrections, each a rule he can see and switch off)."],
  ["Write the rule first, then add it.", "How you like your videos (decision 227; the owner, 30 Dec 2026: a style that learns from his corrections, each a rule he can see and switch off)."],
  ["Use the style of another video", "The style of another video (decision 224; the owner, 30 Dec 2026: save a look)."],
  ["Its captions, credits, music, pacing, colour and finish, all at once. What each video is about stays its own. You can still change any of them after.", "The style of another video (decision 224; the owner, 30 Dec 2026: save a look)."],
  ["Use its style", "The style of another video (decision 224; the owner, 30 Dec 2026: save a look)."],
  ["Put it back as it was", "The style of another video (decision 224; the owner, 30 Dec 2026: save a look)."],
  ["To white or to black", "To white or to black, on a word (decision 223; the owner, 30 Dec 2026: brighten to white or sink to black on a word)."],
  ["The picture brightens away to white, or sinks to black, and stays gone until the next shot. It starts on a word, or comes at the end if you leave the word empty. Words on the screen stay.", "To white or to black, on a word (decision 223; the owner, 30 Dec 2026: brighten to white or sink to black on a word)."],
  ["Go to white", "To white or to black, on a word (decision 223; the owner, 30 Dec 2026: brighten to white or sink to black on a word)."],
  ["Go to black", "To white or to black, on a word (decision 223; the owner, 30 Dec 2026: brighten to white or sink to black on a word)."],
  ["The picture brightens to white", "To white or to black, on a word (decision 223; the owner, 30 Dec 2026: brighten to white or sink to black on a word)."],
  ["The picture sinks to black", "To white or to black, on a word (decision 223; the owner, 30 Dec 2026: brighten to white or sink to black on a word)."],
  ["Hear it on a phone", "Played through a small speaker before anything is exported (decision 222; the owner, 30 Dec 2026, of a score nobody could hear: nearly all deep bass)."],
  ["See it finished", "A preview that can be trusted (decision 187; the owner, 30 Dec 2026: tell me if I'm seeing the finished look or a rough one)."],
  ["Keep this as it is", "Moving, keeping and watching through (decisions 218 to 220, 31 Dec 2026; from the owner's list). No design has them."],
  ["Let it change", "Moving, keeping and watching through (decisions 218 to 220, 31 Dec 2026; from the owner's list). No design has them."],
  ["Nothing you ask for, here or in Claude, changes its words, its picture or what's done to it. It can still be moved, and you can still change it yourself.", "Moving, keeping and watching through (decisions 218 to 220, 31 Dec 2026; from the owner's list). No design has them."],
  ["Say what's wrong", "Moving, keeping and watching through (decisions 218 to 220, 31 Dec 2026; from the owner's list). No design has them."],
  ["Add it and go on", "Moving, keeping and watching through (decisions 218 to 220, 31 Dec 2026; from the owner's list). No design has them."],
  ["Record yourself or your screen", "Recording yourself or your screen, and the zoom on a screen (decision 217, 31 Dec 2026; from the owner's list). No design has it."],
  ["‹ Back to Footage", "Recording yourself or your screen, and the zoom on a screen (decision 217, 31 Dec 2026; from the owner's list). No design has it."],
  ["Yourself, or your screen with your voice over it. Nothing is sent until you keep it.", "Recording yourself or your screen, and the zoom on a screen (decision 217, 31 Dec 2026; from the owner's list). No design has it."],
  ["Yourself", "Recording yourself or your screen, and the zoom on a screen (decision 217, 31 Dec 2026; from the owner's list). No design has it."],
  ["Your screen", "Recording yourself or your screen, and the zoom on a screen (decision 217, 31 Dec 2026; from the owner's list). No design has it."],
  ["A phone's browser can't record its own screen. Use the phone's screen recorder, then put the video on Footage.", "Recording yourself or your screen, and the zoom on a screen (decision 217, 31 Dec 2026; from the owner's list). No design has it."],
  ["Press the red button and choose a window, a tab or the whole screen. Talk while you work. In the video, it goes in close to where things happen, by itself.", "Recording yourself or your screen, and the zoom on a screen (decision 217, 31 Dec 2026; from the owner's list). No design has it."],
  ["Your camera and your microphone.", "Recording yourself or your screen, and the zoom on a screen (decision 217, 31 Dec 2026; from the owner's list). No design has it."],
  ["Make a video of it", "Recording yourself or your screen, and the zoom on a screen (decision 217, 31 Dec 2026; from the owner's list). No design has it."],
  ["Going in close", "Recording yourself or your screen, and the zoom on a screen (decision 217, 31 Dec 2026; from the owner's list). No design has it."],
  ["This is a recording of a screen, so it goes in to where something is happening, and back out when it's over.", "Recording yourself or your screen, and the zoom on a screen (decision 217, 31 Dec 2026; from the owner's list). No design has it."],
  ["Show the whole screen", "Recording yourself or your screen, and the zoom on a screen (decision 217, 31 Dec 2026; from the owner's list). No design has it."],
  ["Go in where things happen", "Recording yourself or your screen, and the zoom on a screen (decision 217, 31 Dec 2026; from the owner's list). No design has it."],
  /* THE FILM'S PAGE (decision 209; the owner, 31 Dec: "do another major overhaul of the system… just go ahead with it. Let's see how it looks"). */
  ["The page before", "The film's own page (src/ui/pages/film-page.ts, decision 209)."],
  ["Try the new page", "The film's own page (src/ui/pages/film-page.ts, decision 209)."],
  ["Library", "The film's own page (src/ui/pages/film-page.ts, decision 209)."],
  ["Style", "The film's own page (src/ui/pages/film-page.ts, decision 209)."],
  ["Export", "The film's own page (src/ui/pages/film-page.ts, decision 209)."],
  ["Nothing to fix", "The film's own page (src/ui/pages/film-page.ts, decision 209)."],
  ["Back to the film", "The film's own page (src/ui/pages/film-page.ts, decision 209)."],
  ["See the whole film", "The film's own page (src/ui/pages/film-page.ts, decision 209)."],
  ["Record again", "The film's own page (src/ui/pages/film-page.ts, decision 209)."],
  ["Film myself here", "The film's own page (src/ui/pages/film-page.ts, decision 209)."],
  ["More", "The film's own page (src/ui/pages/film-page.ts, decision 209)."],
  ["Voice", "The film's own page (src/ui/pages/film-page.ts, decision 209)."],
  ["Change", "The film's own page (src/ui/pages/film-page.ts, decision 209)."],
  ["The clip isn't here yet", "The film's own page (src/ui/pages/film-page.ts, decision 209)."],
  ["Try this clip again", "The film's own page (src/ui/pages/film-page.ts, decision 209)."],
  ["Use something else", "The film's own page (src/ui/pages/film-page.ts, decision 209)."],
  ["Look at them", "The film's own page (src/ui/pages/film-page.ts, decision 209)."],
  ["They came back and nobody has said yes to them.", "The film's own page (src/ui/pages/film-page.ts, decision 209)."],
  ["Record it", "The film's own page (src/ui/pages/film-page.ts, decision 209)."],
  ["Record them", "The film's own page (src/ui/pages/film-page.ts, decision 209)."],
  ["It's in your library already.", "The film's own page (src/ui/pages/film-page.ts, decision 209)."],
  ["See it", "The film's own page (src/ui/pages/film-page.ts, decision 209)."],
  ["Find them for me", "The film's own page (src/ui/pages/film-page.ts, decision 209)."],
  ["Somebody speaks in these, so they need the real footage.", "The film's own page (src/ui/pages/film-page.ts, decision 209)."],
  ["Something stopped", "The film's own page (src/ui/pages/film-page.ts, decision 209)."],
  ["Everything left, as a plan for today", "The film's own page (src/ui/pages/film-page.ts, decision 209)."],
  ["What the film claims, and what backs it", "The film's own page (src/ui/pages/film-page.ts, decision 209)."],
  ["Everything", "The film's own page (src/ui/pages/film-page.ts, decision 209)."],
  ["Not used yet", "The film's own page (src/ui/pages/film-page.ts, decision 209)."],
  ["Add something", "The film's own page (src/ui/pages/film-page.ts, decision 209)."],
  ["Find a word", "The film's own page (src/ui/pages/film-page.ts, decision 209)."],
  ["Nothing is in it yet. Add a link, a photo, a quote or a note, and it waits here until the film uses it.", "The film's own page (src/ui/pages/film-page.ts, decision 209)."],
  ["Credit", "The film's own page (src/ui/pages/film-page.ts, decision 209)."],
  ["Your note", "The film's own page (src/ui/pages/film-page.ts, decision 209)."],
  ["Quote, not used", "The film's own page (src/ui/pages/film-page.ts, decision 209)."],
  ["Clip, not used", "The film's own page (src/ui/pages/film-page.ts, decision 209)."],
  ["Link, not used", "The film's own page (src/ui/pages/film-page.ts, decision 209)."],
  ["Photo, not used", "The film's own page (src/ui/pages/film-page.ts, decision 209)."],
  ["Figures, not used", "The film's own page (src/ui/pages/film-page.ts, decision 209)."],
  ["Note, not used", "The film's own page (src/ui/pages/film-page.ts, decision 209)."],
  ["Question, not used", "The film's own page (src/ui/pages/film-page.ts, decision 209)."],
  /* THE SITE'S OWN MAILBOX (decision 208; the owner, 31 Dec: "could we build our own little mailbox… in the admin area of the Aldershot system"). */
  ["Mail settings", "The site's own mail, which only the owner has (src/ui/pages/mail.ts, decision 208)."],
  ["New message", "The site's own mail, which only the owner has (src/ui/pages/mail.ts, decision 208)."],
  ["Yours to answer", "The site's own mail, which only the owner has (src/ui/pages/mail.ts, decision 208)."],
  ["Pick a conversation to read it.", "The site's own mail, which only the owner has (src/ui/pages/mail.ts, decision 208)."],
  ["The last message came", "The site's own mail, which only the owner has (src/ui/pages/mail.ts, decision 208)."],
  ["Copies to your own address", "The site's own mail, which only the owner has (src/ui/pages/mail.ts, decision 208)."],
  ["They go to", "The site's own mail, which only the owner has (src/ui/pages/mail.ts, decision 208)."],
  [", the address you sign in with.", "The site's own mail, which only the owner has (src/ui/pages/mail.ts, decision 208)."],
  ["Every message", "The site's own mail, which only the owner has (src/ui/pages/mail.ts, decision 208)."],
  ["Cloudflare passes each one on as it arrives. Keep this on until you trust the Mail page.", "The site's own mail, which only the owner has (src/ui/pages/mail.ts, decision 208)."],
  ["Only the ones that need me", "The site's own mail, which only the owner has (src/ui/pages/mail.ts, decision 208)."],
  ["Money back, anything legal, somebody unhappy, and anything Claude isn't sure about.", "The site's own mail, which only the owner has (src/ui/pages/mail.ts, decision 208)."],
  ["You'll only see mail here.", "The site's own mail, which only the owner has (src/ui/pages/mail.ts, decision 208)."],
  ["Have Claude write a reply to each message", "The site's own mail, which only the owner has (src/ui/pages/mail.ts, decision 208)."],
  ["It needs your Claude key, and there isn't one in", "The site's own mail, which only the owner has (src/ui/pages/mail.ts, decision 208)."],
  [". Nothing is sent until you press Send.", "The site's own mail, which only the owner has (src/ui/pages/mail.ts, decision 208)."],
  ["The name they're from", "The site's own mail, which only the owner has (src/ui/pages/mail.ts, decision 208)."],
  ["How they end", "The site's own mail, which only the owner has (src/ui/pages/mail.ts, decision 208)."],
  ["Drafts are written on your Claude key, and there isn't one in Settings.", "The site's own mail, which only the owner has (src/ui/pages/mail.ts, decision 208)."],
  ["Have Claude write it", "The site's own mail, which only the owner has (src/ui/pages/mail.ts, decision 208)."],
  ["Who wrote", "The site's own mail, which only the owner has (src/ui/pages/mail.ts, decision 208)."],
  ["No account with this address", "The site's own mail, which only the owner has (src/ui/pages/mail.ts, decision 208)."],
  ["What it's about", "The site's own mail, which only the owner has (src/ui/pages/mail.ts, decision 208)."],
  ["Money back", "The site's own mail, which only the owner has (src/ui/pages/mail.ts, decision 208)."],
  ["Mark as done", "The site's own mail, which only the owner has (src/ui/pages/mail.ts, decision 208)."],
  ["Send it to my own address", "The site's own mail, which only the owner has (src/ui/pages/mail.ts, decision 208)."],
  ["It's spam", "The site's own mail, which only the owner has (src/ui/pages/mail.ts, decision 208)."],
  ["What they were answering", "The site's own mail, which only the owner has (src/ui/pages/mail.ts, decision 208)."],
  ["No mail has come yet", "The site's own mail, which only the owner has (src/ui/pages/mail.ts, decision 208)."],
  ["Mail to support@aldershot.io comes here once Cloudflare is told to send it here. It takes about five minutes, once.", "The site's own mail, which only the owner has (src/ui/pages/mail.ts, decision 208)."],
  [".  See how to connect it", "The site's own mail, which only the owner has (src/ui/pages/mail.ts, decision 208)."],
  ["See how to connect it", "The site's own mail, which only the owner has (src/ui/pages/mail.ts, decision 208)."],
  ["Open the Cloudflare dashboard. On the left, open Compute, then Email Service, then Email Routing.", "The site's own mail, which only the owner has (src/ui/pages/mail.ts, decision 208)."],
  ["If it asks which domain, choose aldershot.io.", "The site's own mail, which only the owner has (src/ui/pages/mail.ts, decision 208)."],
  ["Open Destination Addresses. If your own email address isn't there, type it in and submit it, then open the email Cloudflare sends you and press Verify email address. This is so copies can reach you.", "The site's own mail, which only the owner has (src/ui/pages/mail.ts, decision 208)."],
  ["Open Routing Rules. If support@aldershot.io is already in the list, press Edit on it. If it isn't, press Create routing rule and type support as the address.", "The site's own mail, which only the owner has (src/ui/pages/mail.ts, decision 208)."],
  ["Under Action, choose Send to a Worker.", "The site's own mail, which only the owner has (src/ui/pages/mail.ts, decision 208)."],
  ["Choose the Worker called aldershot, and press Save.", "The site's own mail, which only the owner has (src/ui/pages/mail.ts, decision 208)."],
  ["Send an email to support@aldershot.io from any address. It should be here in under a minute.", "The site's own mail, which only the owner has (src/ui/pages/mail.ts, decision 208)."],
  ["Search all mail", "The site's own mail, which only the owner has (src/ui/pages/mail.ts, decision 208)."],
  ["Inbox", "The site's own mail, which only the owner has (src/ui/pages/mail.ts, decision 208)."],
  ["Notices", "The site's own mail, which only the owner has (src/ui/pages/mail.ts, decision 208)."],
  ["Spam", "The site's own mail, which only the owner has (src/ui/pages/mail.ts, decision 208)."],
  ["No mail has come yet.", "The site's own mail, which only the owner has (src/ui/pages/mail.ts, decision 208)."],
  ["Drafts", "The site's own mail, which only the owner has (src/ui/pages/mail.ts, decision 208)."],
  ["Replies", "The site's own mail, which only the owner has (src/ui/pages/mail.ts, decision 208)."],
  ["Tell Claude what to say, or leave this empty", "The site's own mail, which only the owner has (src/ui/pages/mail.ts, decision 208)."],
  ["Delete for good", "The site's own mail, which only the owner has (src/ui/pages/mail.ts, decision 208)."],
  ["Have Claude write another", "The site's own mail, which only the owner has (src/ui/pages/mail.ts, decision 208)."],
  ["Claude wrote this and nobody has sent it. Read it before you do.", "The site's own mail, which only the owner has (src/ui/pages/mail.ts, decision 208)."],
  ["Everything has been answered.", "The site's own mail, which only the owner has (src/ui/pages/mail.ts, decision 208)."],
  ["Something's broken", "The site's own mail, which only the owner has (src/ui/pages/mail.ts, decision 208)."],
  ["A question", "The site's own mail, which only the owner has (src/ui/pages/mail.ts, decision 208)."],
  ["An idea", "The site's own mail, which only the owner has (src/ui/pages/mail.ts, decision 208)."],
  ["Put it back in the inbox", "The site's own mail, which only the owner has (src/ui/pages/mail.ts, decision 208)."],
  ["It isn't spam", "The site's own mail, which only the owner has (src/ui/pages/mail.ts, decision 208)."],
  ["Message", "The site's own mail, which only the owner has (src/ui/pages/mail.ts, decision 208)."],
  ["Subject", "The site's own mail, which only the owner has (src/ui/pages/mail.ts, decision 208)."],
  ["None", "The site's own mail, which only the owner has (src/ui/pages/mail.ts, decision 208)."],
  /* WHAT YOUTUBE REFUSED (decision 183; the owner, 30 Dec: "Write the exact error and the step in downloader.log and on the downloader's page. Right now it only says YouTube asked for a rest"). */
  ["What YouTube refused", "Under Your computer in Settings, the owner's alone: what opens the list of refusals, each with its step and YouTube's own words."],
  /* TRYING A PAYMENT BEFORE ANYBODY ELSE IS OFFERED ONE (decision 182). The owner's own Settings, and only where Stripe's key is in. */
  ["Try a payment", "Its heading."],
  ["Only you see this, and nobody else can pay yet. It is a real payment on a real card, through the page a customer would see. Refund it in Stripe afterwards, and the refund shows here too.", "What it is, before the press that takes money."],
  /* THE FRONT PAGE, ONE THING AT A TIME (decision 60, after 58; the owner, 22 Dec: "the landing page is actually a mess. There's so much text and small text and then fine print… Let's do better", and "i think the copy needs work too"). The canvas's words for this page were rewritten as sentences a person would say; each is signed off here. */
  ["Say what your film is about. Aldershot builds it with you.", "The page's heading. The canvas's was one long line that had to be read twice."],
  ["For video essays and documentaries. You get the whole film on the first day as a rough version you can play, then replace its sketches with real footage, one scene at a time.", "Under it: who it is for and what happens, in two sentences. It is also the page's description."],
  ["Not made yet", "The key to the strip's empty frames, on a wide screen."],
  ["What you can start with", "The heading over the three doors (DOORS), which were a small table inside the hero."],
  ["You can watch the whole film on the first day.", "The rough cut's heading."],
  ["Most AI video tools give you a short clip. Aldershot gives you the whole film as a rough version: every line is in place, and a sketch stands in wherever a picture is missing. Each sketch can then go one of four ways.", "Under it, leading into the four ways a shot can go."],
  ["You ask for a change in a sentence.", "Directing's heading."],
  ["Write the change the way you would say it to an editor. Aldershot lists the steps and what they will cost, then does the work while you do something else. You can also show it. Give the conversation a still from a film you like, and the scenes it makes take their light and colour from it.", "Under it: saying a change, and showing a look (src/film-style.ts, a picture to go by)."],
  ["Slower and darker, like the opening of Dune", "Directing's third thing to say: the film's style in a person's own words. The owner's own example."],
  ["Scout finds the footage and sources you don't have.", "Scout's heading."],
  ["Scout searches NASA's library, public archives, podcasts, the news and your own recordings. It looks for evidence for each claim and for where a clip first came from. It links to what it finds, credits it, and checks whether you are allowed to use it.", "Under it."],
  ["No source was found. The claim stays marked on screen until one is found or you take the claim out.", "Scout's fourth state. The canvas's line turned on a dash."],
  ["Ten things Aldershot will not do", "The promises' heading."],
  ["Each one is checked by an automatic test. A change to Aldershot that breaks one does not ship.", "Under it."],
  ["You get Strong, Worth a look or Long shot, with the reason for it. Tested by failing on any percentage in the app.", "The third promise, opened: what it says and how it is held. The canvas's line turned on a dash."],
  ["What it costs", "The pricing section's heading. The canvas's four monthly plans were here with a button each, and none could be bought (decision 58)."],
  ["Aldershot is free to use with your own Claude key. You pay Anthropic for the thinking and nothing to us. Reading footage and exporting run on our machines, and a free account includes a set amount of both each month. Changing a cut never costs anything.", "Under it: who pays for what."],
  ["On your own keys", "Beside Free."],
  ["Directing, scenes and the conversation run on your own Claude key", "The free card's first line."],
  ["1 hour of footage read each month", "Its second, from PLANS.free: what checkCap refuses past."],
  ["About $1 of exporting each month on our machines", "Its third, from FREE_CAP_USD: what the brake stops at (decision 57)."],
  ["Export at 1080p", "Its fourth."],
  ["Planned, not on sale yet", "Beside Credits: there is nothing to press."],
  ["You buy an amount once, and each job draws it down. Nothing runs when it reaches zero.", "What credits will be."],
  ["For more footage, more exporting and 4K", "What they will be for."],
  ["For voices and pictures made on our account", "And the other thing they will be for."],
  ["Questions people ask", "The heading over the six questions, which had a label and no heading."],
  ["Start with one sentence about your film.", "The line the page closes on, over the box."],
  /* SETTINGS, GONE OVER (the owner, 22 Dec: "go through the entire UI, go through the, you know, settings… upgrade it"). */
  ["Only you see this", "Beside what only the owner is shown. The newest design's own words for it (design/canvas/Settings.dc.html, which this check does not read): a gold badge in capitals was there."],
  ["Whether it is working, and what went wrong", "The one line the two panels about how the product itself is running are folded under: the names of the two, joined."],
  /* THE FILM'S STYLE (src/film-style.ts; the owner, 22 Dec: "how to tell it to, you know, change the style… could you tell it to make it professional"). On Rules, for a film with a part told as a scene. */
  ["How the scenes look and move", "The style card's name, at the top of Rules."],
  ["In your own words: the pace, the mood, a film it should feel like. Every scene made from now on is made to it.", "What it is, under the name."],
  ["Keep it", "The card's button."],
  ["Clear it", "Beside it, when a style is kept: a new row that says nothing, as every rule here is switched."],
  /* THE NEW SCREEN, ONE BOX FIRST (decision 56; the owner, 22 Dec: "you actually have to scroll down to even type… all this noise everywhere… take notes from your own platform"). */
  ["What do you want to make?", "The one heading on the screen for starting something, over the box."],
  ["Add video", "The box's file picker. It said \"+ Video\"."],
  ["Make it", "The box's one button. It said \"Run it\", beside an Ask button; a question is asked by the same press now."],
  ["A video essay", "A way to start, as a name under the box. It was the card \"Essay — a video that argues something\"."],
  ["Tighten a recording", "It was the card \"Cut — tighten a recording\"."],
  ["Shorts from a long video", "It was the card \"Shorts — clips that stand alone\"."],
  ["React to a video", "It was the card \"React — answer someone else's video\"."],
  ["What happened, in order", "It was the card \"Story — what happened, in order\"."],
  ["Every time I say…", "It was the card \"Supercut — every time\"."],
  ["Click a video or a moment to attach it to what you make.", "Over the footage list. It said \"Click a moment to attach it, then say what to make — or pick a type on the left\", and there is no left now."],
  ["What's in your footage", "Over the paragraph about the archive. The canvas has it in capitals: WHAT'S IN YOUR ARCHIVE."],
  ["Search a podcast's episodes too", "The folded line the podcast box is now. The owner: \"i don't understand what the podcast thing is and why that's like in the center\"."],
  ["Paste a podcast's feed address. Its newest episodes that publish a transcript become searchable by what was said, under Highlights. Nothing is downloaded.", "What it does, said plainly, inside the fold."],
  ["Add it", "The fold's button."],
  ["No footage yet", "Where footage would be, for somebody with none."],
  ["Add a video and it's read once. After that, every cut, short and search from it costs nothing more.", "Under it: invariant 5, as a sentence."],
  ["Add a video", "Its button; the same picker the box has."],
  ["Add footage", "The same, once there is some."],
  ["Attach", "On a video's row. It said \"Attach all\"."],
  ["Your recipes", "Before the person's saved recipes, under the ways to start. It was the label YOUR RECIPES."],
  ["Save these rules under a name and any new video can start from them. It becomes a starting point on New.", "A recipe is listed on New, which is what the bar calls that screen; it said Home."],
  ["How it works with you", "Settings, over the two defaults that were controls beside the box."],
  ["When there's a choice to make in a cut", "Over the dial's three meanings, which are the canvas's own words."],
  ["Talk to your film", "Over the conversation on a film's page before anything has been said: it was an empty column with a box at the foot of the window."],
  ["Say what to change, or ask about the film. It answers here.", "Under it."],
  ["Send", "The conversation's button on a film's page. It said \"Run it\"."],
  ["Say it instead of typing", "What the microphone is called, on both boxes; it has no word on it while it waits."],
  /* THE ONCE-OVER, 22 Dec (the owner: "audit it… nice and polished and ready as an SaaS"). */
  ["There's nothing at this address.", "A wrong address, a deleted project or somebody else's: the page a bare \"404 Not Found\" used to be (src/ui/pages/not-found.ts). The design has no such page."],
  ["The link may be wrong, or what it led to has been deleted.", "Under it. The same words for all three cases, so the page never says a thing exists to somebody it isn't for."],
  ["Your projects", "The way off the not-found page for somebody signed in; also the wordmark's title."],
  ["Back to the start", "The same for somebody signed out; the error page already says it."],
  ["How it works", "The manual, in the list the initial opens: nothing in the app led to it once signed in."],
  ["Sign out", "In that list as well as on Settings."],
  ["Your account", "What the initial is called, for a screen reader and on hover."],
  /* THE DOSSIER on the Scout board (src/ui/pages/board.ts, docs/labs/DOSSIER.md): shown once a run has verified finds, which the fixture has only after the presses have run on it, so a second gate on one database met these unsigned. */
  ["The dossier", "The folded record at the foot of the Scout board (DOSSIER_TITLE)."],
  ["When it was said", "The dossier's first table: the finds by the date their source was published."],
  ["Every verified find, by the date its source was published.", "The line under it."],
  ["What each beat has, by year", "The dossier's second table."],
  ["Try again", "On a find the home downloader couldn't fetch, in a cut's Footage (src/ui/pages/cut.ts): asks it again. Shown only after a failed fetch."],
  /* HOME IS YOUR PROJECTS (src/ui/pages/home-projects.ts). The owner, 22 Dec: "hard to navigate. i gotta go back go to footage go to projects… try to make it a more cohesive platform". The design's Home is a list of videos; a film made from a script has none. */
  ["From a script", "Home, the first way to start: a film from words."],
  ["Paste what you'll say. It becomes a film, a part at a time.", "What that does."],
  ["From footage", "Home, the second way: the room at /make."],
  ["A cut, shorts, an essay or a reaction, from videos you've recorded.", "What can be made there."],
  ["Bring videos in now and decide what to make later.", "Home, the third way: the footage page."],
  ["Or open a sample:", "Before the two sample films' names, on Home."],
  /*
   * FROM OUTSIDE YOUR FOOTAGE, where the canvas and the build part.
   *
   * The canvas's section always has its three sample finds, so it never
   * draws one with nothing in it; a cut Scout hasn't looked for has nothing,
   * and a heading over nothing says less than one line saying where to start.
   * And the canvas has no missions: its finds are cleared or not, where here
   * one is in hand when the file a person brought has the scouted words in
   * it, which is what the second line says and all it says.
   */
  ...[
    "Nothing yet. Send Scout from the conversation and what it finds will be here.",
    "In hand: the file you brought has the words in it.",
  ].map((t) => [
    t,
    "Footage's \"From outside your footage\" (src/ui/pages/cut.ts outsideFootage). The canvas " +
      "draws the section only with its sample's finds, and has no state for a find whose file " +
      "was brought and matched (scout_missions, 'matched'). Every other line in the section is the canvas's.",
  ]),
  /*
   * THE SIGN-IN PAGE, which is a page now rather than a jump.
   *
   * The header's "Sign in" used to scroll to the signup form, under a button
   * reading "Start free". The plumbing is the same either way — the emailed
   * link finds an account or makes one — which is why it was built as an
   * anchor; but somebody who already has an account and is shown "Start free"
   * has not been answered, and the owner said so after clicking it.
   *
   * No design draws any of this: the sign-off group below records that every
   * control in both landing designs opens the prototype app directly, with no
   * account and no inbox anywhere in them.
   *
   * The third string is NOT new. It has shipped since the magic-link flow was
   * built and no fixture had ever rendered an error state, so `copy` is seeing
   * it for the first time — the same shape as every other string in this file
   * that turned out to be unchecked rather than wrong.
   */
  ...[
    "We email you a link. There is no password to remember.",
    "No account yet? The same link makes one.",
    "Sign-in isn't switched on yet — email delivery isn't configured. Nothing was sent.",
  ].map((t) => [
    t,
    "The /signin page. Nothing in any design draws a sign-in surface at all. " +
      "The second line is the mirror of the landing's — whichever page you are " +
      "on, the box does both jobs, and the sentence names the one you did not " +
      "come for. The third is the refusal a person meets today, now said on the " +
      "page they asked from instead of on the marketing page they get bounced to.",
  ]),

  /*
   * A WAY BACK IN, which the signed-out page did not have.
   *
   * The header was the wordmark, three section anchors and "Start free";
   * every CTA on the page pointed at the same signup form; and because
   * GOOGLE_CLIENT_ID is unset in production the form's button reads "Start
   * free" rather than "Email me a link", with no "or use your email" line
   * either. The words "sign in" appeared nowhere on the rendered page except
   * inside an error banner after a failed attempt. Somebody who already had
   * an account had nothing to look for and no reason to think the signup
   * field was for them.
   *
   * Both of these are labelling rather than behaviour: the emailed link finds
   * an existing account or creates one, so there is no second route. They are
   * the same gap the group below records — "SIGNING IN HAS NO DESIGN" — named
   * again rather than smuggled in.
   *
   * "Sign in" is also here because `copy` cannot see it: scanCopy skips text
   * shorter than eight characters, so every label of seven or fewer is
   * invisible to that rule. Signed off by hand so the record is complete even
   * where the check cannot reach.
   */
  ...[
    "Sign in",
    "Already have an account? Use the same box. We email you a link.",
  ].map((t) => [
    t,
    "The returning-user path on the signed-out page. No design draws it: " +
      "every control in both landing designs opens the prototype app " +
      "directly, with no account and no inbox anywhere in them. The header " +
      "link deliberately does NOT carry class=\"nav-anchor\", which is " +
      "display:none under 640px — on a phone it would hide the one control a " +
      "returning visitor is looking for.",
  ]),

  /*
   * DECLARING A SECTION, which the plan flow could not take as an answer.
   *
   * The one stop asks whether a model's beats are right and the only replies
   * were yes and cut-one. What somebody with an argument actually says is
   * that the piece needs a section on something, and here is what the footage
   * has to show for it — invariant 10's "the user's own words win where they
   * exist" at the one point where their words are the whole contribution. No
   * prototype draws it: One Take's plan flow has no way to add a beat, and
   * the growth loop this serves did not exist when the design was drawn.
   */
  ...[
    "ADD A SECTION",
    "Go find this one",
  ].map((t) => [
    t,
    "The declared-section loop on the plan page. 'ADD A SECTION' heads the " +
      "two fields a beat is made of, the second of which IS the retrieval " +
      "query. 'Go find this one' fills one section without re-paying for the " +
      "rest, which is the difference between a plan somebody returns to and " +
      "one they run once. Neither is drawn anywhere: the prototype's plan " +
      "flow keeps or cuts the beats it was given and has no notion of adding.",
  ]),

  /*
   * WHAT THE ON-CAMERA STOPLIST MAKES OF SOMEBODY'S WORDING. Advice, not a
   * veto, and the distinction is the sentence.
   *
   * 18-SCOUT-BUILD-SPEC requires a behaviour to be something a viewer could
   * point to on camera, and src/scout-decompose.ts enforces it hard on a
   * MODEL's output: one regeneration, then the beat is dropped. A person's
   * sentence stands — invariant 10 — so this says what it will cost instead.
   * The phrase before it is theirs and is data-content; this half is ours.
   *
   * It was invisible to `copy` when written, because the rule only read text
   * that followed an OPENING tag and this follows a </span>. That hole is
   * fixed in scanCopy; this string is the one that found it.
   */
  [
    "says why, not what a camera saw — this may come back empty.",
    "The advice on a section the person wrote, when their wording names a " +
      "motive or a diagnosis rather than something a camera saw. Nothing in " +
      "any design, because nothing in any design lets somebody write a need.",
  ],

  /*
   * A PRE-EXISTING LANDING STRING, newly visible rather than newly written.
   *
   * It has been served since the magic-link flow was built and no check had
   * ever read it, for the reason above: it follows a </b>. Recorded here
   * rather than reworded — it is a limit stated BEFORE somebody goes looking
   * in their inbox, which is the right moment for it, and signing in has no
   * design at all to compare it with (see the group below on OAuth).
   */
  [
    "&mdash; the link works once and expires in 20 minutes.",
    "The sent-link confirmation on the signed-out page. Sign-in has no " +
      "design: every control in both landing designs opens the prototype app " +
      "directly, with no account, no inbox and no OAuth anywhere in them.",
  ],

  ...[
    "EVERY TAKE IS KEPT",
    "Use this one",
    "in the cut",
  ].map((t) => [
    t,
    "The take list, which the prototype has no UI for at all — its " +
      "recorder is a full-screen stage and the only place it says this is " +
      "a sentence: 'Your take — on camera or voice only. Every take is " +
      "kept.' The build kept that promise (invariant 6: a performance is " +
      "the one thing the engine cannot re-make) and had to invent the " +
      "surface that makes it worth anything — seeing the takes and " +
      "choosing one. New behaviour, flagged rather than paraphrased.",
  ]),
  [
    "Connecting brings the footage in without reading it &mdash; a video is read the first time you cut with it.",
    "The Settings design's own paragraph ends '...On the same Cloudflare " +
      "account it binds the bucket directly, no keys. From Neolog it " +
      "imports the transcripts already there — no transcribing twice.' " +
      "Neither half is true of this build and both would be promises it " +
      "does not keep: a binding is deploy-time configuration and works for " +
      "exactly one account, so every connection uses a read-only key; and " +
      "the owner does not trust Neolog's transcripts (it runs a workflow " +
      "to find hallucinated ones), so footage is read here and the word " +
      "table is deliberately not imported — see src/neolog.ts. This " +
      "sentence says what actually happens instead, including the part " +
      "that costs money.",
  ],
  [
    "Your take goes here — sound only, no camera yet",
    "Both landing designs say 'on camera or voice only'. The recorder asks " +
      "for getUserMedia({ audio: true }) and nothing else, and the beat " +
      "itself says so beside the Record control. A landing page that " +
      "promises a camera the product does not have is not a fidelity gap " +
      "— it is a lie, and a design does not get to overrule that. The " +
      "camera half is deferred with its reasons in " +
      "docs/handoff/12-DEFERRED.md.",
  ],
  [
    "Sound only &mdash; no camera yet",
    "The prototype's recorder is a full-screen stage with camera and mic " +
      "modes, layout options and a teleprompter. The build records audio " +
      "and nothing else — getUserMedia({ audio: true }) — and the camera " +
      "half is deferred with its reasons in 12-DEFERRED.md. A recorder " +
      "that does not say which it is, beside a control called 'Record " +
      "it', is one somebody points a camera at. beforepost.ts makes the " +
      "same move and for the same reason: naming what is not checked " +
      "beats a tick beside it.",
  ],
  [
    "Does nothing now — retire it",
    "The prototype says 'Does nothing now — archive it', and archiving " +
      "there removes the rule from the list. Here a retired rule is not " +
      "removed (invariant 6): it is off, keeps its number, and is listed " +
      "under the others, where it can be brought back. So the sentence is " +
      "the prototype's and the verb is the one for a rule that stays. " +
      "docs/handoff/12-DEFERRED.md.",
  ],
  ["Bring it back", "Beside a retired rule: it goes back among the others, still off."],
  /*
   * THE EMPTY STATES, which this check could not see until today.
   *
   * Both of these render only when the account has nothing in it, and there
   * was always something in it — so a gate that has passed for weeks had
   * never once reached either string. They surfaced the first time a local
   * database was emptied on purpose.
   *
   * Signed off rather than rewritten because the prototype has no empty
   * states at all: every frame of it shows a populated library, which is the
   * normal way a design is drawn and the reason this gap existed. The words
   * say the one thing a person needs at that moment — what to do next, and
   * roughly how long it takes — and neither invents a capability.
   */
  ...[
    "Drop a file or paste a link above. An hour of footage takes a few minutes to transcribe.",
    "Nothing here yet — upload a video and it starts transcribing.",
  ].map((t) => [
    t,
    "An empty state. The prototype draws every surface populated, so it has " +
      "no wording for a library with nothing in it, and these two were " +
      "unreachable by this check until a local database was emptied on " +
      "purpose. Kept as written: each says what to do next and how long it " +
      "takes, and claims nothing the product does not do.",
  ]),
  /*
   * TWO MORE OF THE SAME, and reached for the same reason: a fixture.
   *
   * scripts/seed-fixture.cjs seeds a transcribed source and a project cut
   * from it, and NOTHING ELSE — no scored clips, no passes. That is a state
   * every real account passes through in its first minute and that this
   * check had never crawled, because the crawl always landed on a project
   * somebody had already worked on.
   *
   * Both are empty states, so the reasoning above applies unchanged: the
   * prototype draws every frame populated and has no wording for either.
   */
  [
    "Press one, or say it in your own words.",
    "An empty state: the conversation before anything has been said to it. " +
      "The prototype only ever draws the assistant mid-conversation. The " +
      "verbs beneath it say what it can do better than a sentence would — " +
      "which is the mistake this line replaced — so it points at them and " +
      "promises nothing.",
  ],
  [
    "Nothing in your library yet.",
    "An empty state: a project's Footage tab before any moment has been " +
      "scored. Unreachable by this check until a seeded fixture gave it a " +
      "transcribed project with no clips, which is where every account " +
      "starts. Says what is absent and claims nothing.",
  ],
  ...[
    "NOT SHORTS",
    "Use it anyway",
  ].map((t) => [
    t,
    "The lines problems() measured out of the shortlist — too short, too " +
      "long — with the measurement that did it, and a press to force one " +
      "in. The prototype has the section; these two labels are the build's. " +
      "A measurement is a reason and not a veto: \"this is not a short and " +
      "here is why\" is a different sentence from \"this is a weak short\", " +
      "and the first one can be argued with.",
  ]),
  ...[
    "Back to the cut",
    "Take it away as text &nearr;",
  ].map((t) => [
    t,
    "The Before you post sheet, which the prototype draws as an OVERLAY " +
      "pressed open from Export and the build serves as a page — so it " +
      "needs a way back and the prototype does not. It answered only as a " +
      ".txt download until 28 Oct (content-disposition: attachment), which " +
      "made the most important safety surface in the product the one " +
      "surface with no surface: nobody about to post something opens a " +
      "text file first. The file is still there, because a checklist you " +
      "can hand to somebody else is worth having.",
  ]),
  /*
   * THE SCOUT BOARD'S OWN COPY, signed off 28 Oct 2026 — the first day
   * anything rendered this surface with rows in it.
   *
   * 510 lines that had never been drawn populated: it answered at an /api/
   * URL no crawl reached until this week, and a real run costs YouTube
   * quota and a string of model calls a fixture cannot spend. It is
   * specified by docs/handoff/18-SCOUT-BUILD-SPEC.md, which says what the
   * board must SHOW — gaps first, the balance meter, then the verified rows
   * — and not what it must say. design/one-take/Scout.dc.html does not draw
   * this screen.
   */
  ...[
    /* Entities, not curly quotes: SIGNED_OFF is matched on the RAW rendered
       text, which is what the page actually emits. */
    "what's missing comes first — it's the next thing to do. Each says what was tried, so you can tell &ldquo;doesn't exist&rdquo; from &ldquo;not found yet&rdquo;.",
    "Try an interview",
    "Bring the capture",
    "Make it a mission",
    "AUTO · open feed",
    "COUNTERPOINT",
    "sources &nearr; &nbsp; the ledger &nearr;",
  ].map((t) => [
    t,
    "The Scout board, specified in 18-SCOUT-BUILD-SPEC.md by what it must " +
      "show rather than by what it must say, and drawn by no prototype. " +
      "The three controls are the three things a person can do about a gap, " +
      "and the first sentence is the board's whole argument: what is " +
      "missing comes first, and each gap says what was tried so " +
      "\"doesn't exist\" can be told from \"not found yet\".",
  ]),
  [
    "NOT IN THE SOURCE",
    "The chip a rejected find wears. It used to draw as a CROWD row — the " +
      "words on screen with a timestamp, a credit line and a button " +
      "offering to go and capture a quote the verifier had already searched " +
      "for and failed to find. It is still SHOWN rather than filtered, " +
      "because invariant 4 says \"nothing backs this\" must be reachable and " +
      "because the rejection rate is the measured hallucination rate this " +
      "product gates model swaps on. It just says what it is.",
  ],
  /*
   * THE ORDER CHIPS, and these are the prototype's own words — they are
   * just never ALONE in its source.
   *
   * The prototype builds the three chips at runtime from the same
   * vocabulary the rule sentences use, so the file carries "Run it one
   * thread at a time." and "so it runs one thread at a time." and never the
   * bare label. The rendered prototype shows exactly these three chips; a
   * check that reads the file cannot see that, and the honest answer is to
   * say so here rather than to reword a label the design does have.
   *
   * "as it happened" needs no entry: it happens to appear standalone
   * elsewhere in the same file.
   */
  ...[
    "one thread at a time",
    "sharpest line first",
  ].map((t) => [
    t,
    "An order chip. The prototype RENDERS these three labels and its source " +
      "only ever contains them inside a sentence (\"Run it one thread at a " +
      "time.\"), because it builds the chips at runtime from the same " +
      "vocabulary — so a check that reads the file cannot match the bare " +
      "label. The words are the design's own; src/rules.ts ORDERS is a " +
      "verbatim port of them.",
  ]),
  [
    "Make the short",
    "The Shorts workbench's render control. The prototype's pair is " +
      "\"Skip it\" and \"Add it to the cut\", and the second does not apply " +
      "here: its shorts are pulled from the library, while this shortlist " +
      "IS the cut's own lines, so every one of them is already in it. " +
      "Adding would do nothing, which is the class of control this build " +
      "keeps removing. What there is to do is render it, at the shape and " +
      "with the captions chosen above — which is also what makes those " +
      "chips controls rather than decoration.",
  ],
  [
    "No hashtags: nothing here measures what people are searching for, and a tag is a guess at that.",
    "The same refusal src/shorts.ts makes about Trend, said where the post " +
      "copy is. The prototype shows \"#vlog #deciding #landing\"; a tag is a " +
      "claim about what people are looking for and nothing in this product " +
      "measures that. Worse than Trend, because a hashtag is pasted " +
      "straight into a post. The first draft did invent them, from " +
      "subjectWord — which exists to diagnose an opening, not to name a " +
      "subject — and it produced \"#so\".",
  ],
  [
    "Your monthly limit",
    "The one money setting, from design/canvas/Settings.dc.html, which is " +
      "the newest prototype and not yet in this check's haystack (doc 22). " +
      "It replaced the Save-the-cap form: the canvas has one limit, for what " +
      "is generated, and the cap over all running costs became the brake " +
      "behind it, which follows it (src/spend.ts; the owner's choice, 22 Nov).",
  ],
  [
    "One limit, everywhere. It covers what is generated for you, pictures and voices; reading footage and editing are never counted against it. Nothing generates past it until you raise it.",
    "The canvas's sentence under the limit, made true of this code: it " +
      "generates voices today and pictures later (doc 22, row 8), and it " +
      "drops the canvas's \"the Studio stops recommending generated pictures " +
      "as you get close\", which nothing here does yet.",
  ],
  [
    "Nothing will be generated. Drawings, archives and your own footage only.",
    "The canvas's line for a limit of nothing, word for word.",
  ],
  /*
   * THE RECEIPTS ADMIN PAGE, crawlable from 28 Oct 2026 and not before.
   *
   * Two things had to be fixed to even see these four strings: the page
   * answered at /api/projects/:id/receipts, where no crawl goes, and when
   * it moved to /p/:id/receipts it was registered AFTER /p/:id/:stagePath,
   * which matched first and returned 404. So the surface that puts
   * something on the public web had never been read by anything.
   *
   * No prototype draws it. One Take's export panel has the LINK to it —
   * "Receipts for viewers ↗", which is signed off separately — and no
   * screen behind it. The words carry the one promise that matters on a
   * control like this: nothing is public until you press it.
   */
  ...[
    "Receipts for viewers",
    "Publish a page your viewers can read: every clip in this cut that came from somebody else, the words, the link to the original, and whether it was checked. It does not list your own footage, your rules or anything you cut.",
    "Publish it",
    "Nothing is public until you press this.",
  ].map((t) => [
    t,
    "The receipts admin page. It is the only control in this product that " +
      "puts something on the public web, and no prototype draws the screen " +
      "— One Take has the link to it and nothing behind it. The copy says " +
      "what the published page does and does not contain, and that nothing " +
      "is public until the press.",
  ]),
  /*
   * FIVE SURFACES NO PROTOTYPE DRAWS, signed off on 28 Oct 2026 — the first
   * day anything crawled them.
   *
   * scripts/surfaces.cjs replaced a nine-route literal with the routes
   * derived from src/index.ts, and these surfaced immediately: Documents,
   * Find, the Scout board, the brief compiler's control and the labelling
   * page had never been compared with anything. Each is checked against
   * `design/` and is genuinely absent from all of it, for a reason per
   * surface rather than one blanket excuse.
   *
   * DOCUMENTS and FIND are Footage tabs the One Take prototype does not
   * have: it draws Videos, Highlights and Projects. Both are specified in
   * the handoff instead (a document can stand as the proof on a line that
   * claims it), so there are no drawn words to copy and these are the first.
   * The Find tab's second string is a refusal — captions from a link are not
   * built — and an honest refusal is exactly what belongs there.
   */
  ...[
    "Add a document",
    "A PDF or a photograph — a contract, a letter, a screenshot of the thing itself. Say what it shows and it can carry the line that claims it. Without that it is still a picture, just not proof.",
    "Choose a file",
    "No documents yet — add one and it can stand as the proof on a line that claims it.",
    "Read the captions",
    "Reading captions from a link isn't switched on yet.",
  ].map((t) => [
    t,
    "A Footage tab the One Take prototype does not draw — it has Videos, " +
      "Highlights and Projects. Specified in the handoff rather than drawn, " +
      "so there are no prototype words to copy. Crawled for the first time " +
      "on 28 Oct 2026, when the surface list stopped being nine literals.",
  ]),
  /*
   * AN IMPORT NOBODY HAS READ, which no design draws because no design draws
   * importing. Connecting a bucket is specified in the handoff and in
   * docs/handoff/12-DEFERRED.md's direct-integrations list; the prototype's
   * Footage has Videos, Highlights and Projects and no notion of footage that
   * is in the library and unread.
   *
   * Signed off on 20 Nov 2026, when the state got a branch at all. Until then
   * an imported video rendered the editor's own empty state — "Nothing kept
   * yet — add a clip back" — which says it was read and nothing was worth
   * keeping, the opposite of the truth. These two strings say what is true
   * and offer the read, which /api/sources/:id/retry has always been able to
   * do and nothing had ever asked it for.
   */
  ...[
    "Nobody has read this one yet. Reading it writes down every word, finds the moments, and is charged once.",
    "Read it",
  ].map((t) => [
    t,
    "An imported source in the `unread` state. No design draws importing, " +
      "so there are no prototype words to copy. Signed off 20 Nov 2026 with " +
      "the branch that renders them.",
  ]),
  /*
   * THE SCOUT BOARD. There is a `design/one-take/Scout.dc.html`, and it does
   * not contain these strings: the board was built from
   * docs/handoff/18-SCOUT-BUILD-SPEC.md, which specifies what it must show
   * (gaps first, the balance meter, then the verified rows) and not what it
   * must say. It had never been rendered by any check before 28 Oct, because
   * it answered at /api/projects/:id/scout/board and every crawl skips /api/.
   */
  ...[
    "The Scout board",
    "no brief run yet",
    "Nothing yet. Scout turns the brief into things a viewer could point to on camera — never a diagnosis — then searches for each, and for its opposite.",
  ].map((t) => [
    t,
    "The Scout board, specified in 18-SCOUT-BUILD-SPEC.md by what it must " +
      "show rather than by what it must say. design/one-take/Scout.dc.html " +
      "does not draw this screen. The third string is the empty state and " +
      "carries the refusal the spec insists on: Scout looks for observable " +
      "behaviour, never a diagnosis.",
  ]),
  [
    "Make it rules",
    "The brief compiler's one control: paste a brief and it becomes rules " +
      "you can see and switch off. The prototype has no brief box at all — " +
      "its rules arrive from sentences in the conversation — so there is " +
      "nothing drawn to copy. The words say what pressing it does, which is " +
      "the whole promise of the feature: not 'apply', but that a brief " +
      "BECOMES rules.",
  ],
  /*
   * /eval, WHICH IS NOT IN ANY PROTOTYPE BY DESIGN.
   *
   * It is the labelling surface for Phase 0's set — two labellers answering
   * whether a moment backs a claim — and it is a tool for building the
   * evidence this product's retrieval is measured against, not part of the
   * product a user buys. No prototype draws it because no user sees it.
   * Signed off as a set rather than individually: the whole page is in this
   * category and splitting it would imply some of it was drawn.
   */
  ...[
    "What backs what",
    "Write a claim, then say whether each moment backs it. Nothing about how well search works means anything until this exists.",
    "Answering as",
    "Ask the judge",
    "Take the set away &nearr;",
    "· every answer so far, as the file the runner reads",
    "Find moments",
    "CLAIMS SO FAR",
  ].map((t) => [
    t,
    "The labelling surface at /eval. It builds the ~200-claim set that " +
      "Phase 0's acceptance measures retrieval against; it is a tool for " +
      "the people making the evidence, not part of the product a user buys, " +
      "and no prototype draws it because no user sees it.",
  ]),
  ...[
    "As recorded",
    "Clean it up",
  ].map((t) => [
    t,
    "The export panel's sound choice. The container has had a full denoise, " +
      "de-click, presence, compression and broadcast-loudness chain since it " +
      "was written and NOTHING EVER RAN IT — /enhance-audio had no caller in " +
      "src/ at all. Off by default, like captions and for the same reason: " +
      "it changes how somebody's voice sounds and a finished file cannot be " +
      "un-processed.",
  ]),
  [
    "Talk over it",
    "B-roll with narration. The renderer has mixed a recording over a clip " +
      "with the clip's own audio sidechain-ducked underneath since that " +
      "branch was written, and nothing had ever handed it one \u2014 a beat was " +
      "either a clip OR a recording, so a voiceover became a flat colour " +
      "card and the picture was thrown away. On a voiceover beat the button " +
      "still says \"Record it\"; this is the b-roll wording.",
  ],
  [
    "Watch the cut",
    "The editor has always played the ORIGINAL: striking a line greys it out " +
      "and changes a number, and that is the whole feedback. Whether the cut " +
      "actually flows could only be found out by exporting the file and " +
      "watching it, which is the missing half of editing by text. The " +
      "prototype has no such control because its demo cut is not playable. " +
      "The toggle reads \"Whole video\" while it is on.",
  ],
  [
    "Whole video",
    "The same toggle, pressed. Says what it will do rather than what it is " +
      "doing, like every other control in this product.",
  ],
  [
    "Tell me what to change and I'll go through the whole transcript. Try \u201Ccut the bits where I repeat myself\u201D, \u201Ckeep only the strongest points\u201D, or \u201Cput the punchline first\u201D.",
    "What the assistant says before you have said anything. It replaces " +
      "nine example chips that sat in a wall down a 300px column — nine of " +
      "anything is a list you skip rather than read — and it names the two " +
      "verbs a pass has: selecting (keep or cut) and, now, ordering. The " +
      "prototype has no such control, because its assistant is one input " +
      "with no conversation behind it.",
  ],
  [
    "It reads the whole transcript.",
    "Under the composer, because a pass is not a search: it costs minutes " +
      "and money and reads every window of the source, and the field it " +
      "sits under looks exactly like a box you might expect to filter " +
      "something. Saying what it does is cheaper than a surprised bill.",
  ],
  [
    "Undo this",
    "A pass rewrites the whole cut at once, and the only way back was a toast " +
      "that expired in six seconds or Cmd-Z — which the owner does not press, " +
      "so in practice the one action that changes everything was permanent " +
      "the moment you looked away. Each pass now keeps the cut as it stood " +
      "before it ran and the turn spends that snapshot once. The prototype " +
      "has no such control because its assistant is a single input with no " +
      "conversation behind it and nothing to take back.",
  ],
  ...[
    "Empty the bin",
    "Put it back",
    "Delete for good",
  ].map((t) => [
    t,
    "The deleted pile in Settings. Delete is a soft delete here — an edit or " +
      "a video goes to a bin you can take it back out of — and the " +
      "prototype has no bin at all, because nothing in it can be deleted. " +
      "These have been shipped for a long time and were never CHECKED: the " +
      "controls only render when the bin has something in it, and no check " +
      "had ever put anything there. The editor gate now makes a library edit " +
      "and deletes it again, which is what finally rendered them.",
  ]),
  [
    "THEY CALLED IT NON-LINEAR \u00B7 THEN GAVE YOU A LINE",
    "Replaces the prototype's 'NO TIMELINE \u00B7 NO SCRUBBING \u00B7 NO NLE', " +
      "which sat directly above the headline 'The timeline is gone. Good.' " +
      "and said the same thing twice \u2014 an eyebrow should earn the headline, " +
      "not restate it. The replacement is the owner's own observation: " +
      "'non-linear never made sense, now we make it make sense'. Non-linear " +
      "editing meant random access rather than cutting tape in sequence, and " +
      "the interface the industry shipped for it is a literal horizontal " +
      "line you drag along. Naming that is a sharper claim than listing what " +
      "we left out.",
  ],
  ...[
    "In this cut",
    "Ask the model",
    "More like these",
  ].map((t) => [
    t,
    "The command bar's three groups. The editor had TWO text boxes — 'Find " +
      "a word in this cut' and 'Ask for another pass' — plus nine example " +
      "chips and three counted clean-ups, all stacked down a 300px column " +
      "under a video taking 62vh of it, so the two most powerful things in " +
      "the product were below the fold behind a scrollbar at the narrowest " +
      "width on the page: 'scrollbars to see all the options and shit... " +
      "even without the scroll it wasn't the most elegant solution to begin " +
      "with'. Find and Ask are the same gesture at different precision — " +
      "'sponsor' means the twelve places it is said, 'cut the sponsor read' " +
      "means the model decides — so they are one field, and these name what " +
      "each answer is. The prototype has no such control because it has one " +
      "box and a wall of chips.",
  ]),
  ...[
    "Shorts",
    "Full videos",
  ].map((t) => [
    t,
    "Exports lists both kinds now, under two headings. Clipping was the " +
      "ONLY surface that listed a finished short, so scrapping it while " +
      "Exports asked for cuts alone would have left every short unreachable " +
      "and still paying for its storage. Two headings rather than two tabs, " +
      "because two tabs means two counts, and a count that disagrees with " +
      "its list is the bug this page has already had twice.",
  ]),
  [
    "Drop",
    "Keeping a clip, where the clips are. src/projects.ts has always said " +
      "kept 'means ONE thing: I want this moment. That is what Footage's " +
      "Clips tab shows' — and the only place you could say so was Clipping. " +
      "The handler and the route both outlived it with nothing rendering a " +
      "button. The list is filtered to kept clips, so this always drops and " +
      "undo puts it back.",
  ],
  [
    "Exports",
    "Footage's fourth tab. A finished cut lived only in the Exports strip " +
      "inside the one edit that made it, so finding last week's meant " +
      "remembering which edit that was — 'that should also be saved to a " +
      "place of finished or exported or whatever'. The word is the one the " +
      "export panel already uses.",
  ],
  [
    "Nothing exported yet \u2014 finish a cut and it lands here.",
    "The Exports tab's empty state. Says what fills it, rather than that it " +
      "is empty.",
  ],
  /*
   * THE LANDING PAGE.
   *
   * These are the first strings this check has ever seen from it. `/` is the
   * landing site when signed out and Home when signed in, and the dev server
   * has DEV_LOGIN_EMAIL set — so `/` was always Home and the whole marketing
   * page went unchecked. Adding /landing to ROUTES surfaced thirteen strings
   * at once: five new (the shorts section) and eight that had drifted from
   * design/Landing.dc.html at some point with nothing to notice.
   *
   * Signed off collectively rather than argued line by line: this is authored
   * marketing prose, which is a different thing from UI chrome, and the point
   * of listing it is that from now on changing it is visible.
   */
  ...[
    "VERTICAL, WITHOUT ASKING",
    "Any line in it becomes a vertical short.",
    "It reads the whole thing and scores what would stand alone. Press one and it cuts vertical with the captions burned in, ready to post. No brief, no timeline, no second tool \u2014 the same page you edit in.",
    "THAT'S THE WHOLE",
    "POINT THOUGH",
    "ISN'T IT",
  ].map((t) => [
    t,
    "The shorts half of the product, which this page did not mention at all: " +
      "it sold 'editing is reading now' and nothing else. The pitch is " +
      "Descript AND OpusClip and only one half was on the way in. The claim " +
      "was rewritten when Clipping was scrapped: it used to promise 'One " +
      "long video in. Eight shorts out.' and describe a batch that cut every " +
      "winner unasked. That batch is gone — shorts are made one at a time " +
      "off any line in the editor — and a landing page must not sell a " +
      "surface that no longer exists.",
  ]),
  /*
   * "READING" WAS TWO DIFFERENT THINGS AT ONCE.
   *
   * The prototype's pitch is "editing is reading now" and "EDIT BY READING",
   * and every session since has ALSO used "read" for what the machine does —
   * "reading it", "reading it for meaning", "it starts reading". Same verb,
   * two subjects: you read, and it reads. The owner: "this whole reading, I
   * remember I told the last one to change it — editing is reading now does
   * not make sense."
   *
   * He is right twice. Reading is passive and what you actually do is edit
   * text, and the machine's half of the word is not in the prototype at all
   * — earlier sessions invented it and it collided with the design's own.
   *
   * So the machine transcribes, and the pitch is his: "The timeline is gone.
   * Good." A deliberate departure from design/Landing.dc.html, made by the
   * person whose product it is.
   */
  ...[
    "The timeline is gone.",
    "Good.",
    "CUT BY DELETING WORDS",
    "Delete a sentence, and the shot goes with it.",
    "You edit the words instead.",
    "Go cut it into a video.",
    "It takes the sentence and works out the job.",
    "Drop an hour of video and say what you want out of it. Aldershot transcribes the whole thing and makes the first cut \u2014 you strike what's weak, keep what's good, and it's done.",
    "A file or a link, plus one sentence about what you want. It transcribes the whole thing \u2014 every word, timestamped.",
    "An hour becomes nine minutes. It cuts first; you fix anything by editing the text and striking lines.",
    "It shows you what it found and why. You keep, cut, and reorder in the transcript \u2014 Space plays, arrows step through.",
    "If you can edit a sentence, you can cut a video. The editor is the transcript \u2014 strike what you don't want, keep what you do. There's no timeline to learn, and the first pass is already done when you arrive.",
  ].map((t) => [
    t,
    "The reading pass. The machine transcribes; you edit. One verb each, so " +
      "the product stops using the same word for both, and the hero says " +
      "something rather than asking to be decoded.",
  ]),

  ...[
    "The whole video is text. Strike a line and it's out of the cut. Drag across a phrase and it goes with a count of exactly what you'll lose. Find a word and cut every place it was said \u2014 the sponsor read, the tangent, the tic \u2014 in one go. Nothing is deleted: everything is one undo away.",
    "Every moment you keep stays in one library \u2014 timestamped, playable, and searchable by the words that were said rather than what you named the file. Months later, pull a line from a video you shot in March straight into the cut you are making today. That is how a clip becomes a supercut, and a supercut becomes an essay.",
    /* Trimmed when the Adjust sheet went with Clipping. It used to promise
       "A short is never take-it-or-leave-it — move its in and out points by
       pointing at the words, and see the frame it opens on before you spend
       a render", which was Clipping's trim-by-word sheet and exists nowhere
       now. Shortening a short means striking words in the editor first. */
    "Every render lands ready to leave: download it, or cut a short straight off any line in it at whatever shape the platform wants, captions burned in. Nothing you upload ever expires, and the original is never touched: an edit is a set of decisions about a video, so you can make another one from the same footage tomorrow.",
    "\u201cFine \u2014 yes, we moved the launch before the review came in.\u201d",
    "\u201cThe roadmap slide was aspirational. Very aspirational.\u201d",
    "\u201cWe script the \u2018unscripted' Q&A. Everyone does.\u201d",
    "6 clips from 2 sources \u00b7 2 of your own \u00b7 1080p MP4 \u00b7 9:04",
  ].map((t) => [
    t,
    "Landing copy that already differed from design/Landing.dc.html before " +
      "this check could see the page. Recorded as it stands rather than " +
      "reverted \u2014 it reads better than the prototype's and is what the site " +
      "has been serving; the value of listing it is that the next change to " +
      "it is visible.",
  ]),
  ...[
    "A minute of footage we read. A one-hour video costs roughly its length, once \u2014 and after that, cutting it, re-cutting it and exporting it cost nothing at all.",
    "A processing minute is a minute of footage we read. Cutting, re-cutting and exporting are free, and storage is permanent on every plan.",
  ].map((t) => [
    t,
    "THE PRICING PAGE WAS DESCRIBING A METER THE CODE DOES NOT KEEP. Both " +
      "of these said a processing minute covered rendering cuts and burning " +
      "captions. checkCap (src/plans.ts) sums usage_events WHERE " +
      "job_type = 'transcribe' and nothing else, so a render has never once " +
      "moved that number \u2014 and this is the page a customer reads before " +
      "paying, which makes it the worst possible place to be wrong about " +
      "what they are buying. The copy changed rather than the charge: " +
      "whether a render SHOULD consume minutes is a pricing decision, and " +
      "not one to make by quietly starting to bill for it. Exports being " +
      "free is also the better thing to be true, so it is now said out loud " +
      "instead of being a discrepancy.",
  ]),

  ...[
    "Keep only the strongest points",
    "Where I actually make the point",
    "The funniest moments",
    "Cut the bits where I repeat myself",
    "Cut the false starts",
    "Cut anything I said better later",
    "Just the story, none of the setup",
    "Every question I ask",
  ].map((eg) => [
    eg,
    "An example instruction for the pass field. The prototype's three are " +
      "about its own demo — a podcast with a sponsor read and a guest " +
      "committing logical fallacies — so on a person talking to a camera " +
      "they are instructions about things that are not there, and an " +
      "example you cannot use teaches nothing about what the field takes. " +
      "These are the same gesture against any video, and they show the " +
      "range: selecting, tightening, and shaping by length or structure.",
  ]),
  [
    "Good morning.",
    "The prototype greets 'Good morning, Chris.' because its demo account " +
      "always has a name. A real account may not — an email address with no " +
      "separator yields no usable first name — and greeting someone by a " +
      "mangled surname-mashup, or by the owner's name, is worse than " +
      "dropping the vocative.",
  ],
  [
    "Good morning. One video landed overnight.",
    "The prototype's line is 'Good morning, {who}. Four videos landed " +
      "overnight.' Both halves are interpolated: the name (see above) and " +
      "the count, which is real data and is whatever actually landed. It " +
      "can never match a fixed string, and rounding a real count to the " +
      "prototype's 'four' would be a lie about the user's own library.",
  ],
  [
    "Nothing here yet — upload a video and it starts reading.",
    "The Videos tab is a deliberate departure from the prototype, which " +
      "opens Footage on Clips; the owner's actual use is 'find the video I " +
      "uploaded'. So the prototype has no empty state for a video library, " +
      "and the one being used was its CLIPS line — 'Nothing kept yet, add a " +
      "clip back' — which tells someone with no videos at all to restore a " +
      "clip they never had. Phrased in the prototype's own voice: 'Nothing " +
      "here yet' is its wording on Home.",
  ],
  [
    "New edit",
    "The prototype has no source page at all — clicking footage in it goes " +
      "straight to a scored editor — so it has no word for starting a " +
      "SECOND cut of one video. Its nearest phrasings are a heading (\"Want " +
      "anything else from this footage?\", used verbatim above this button) " +
      "and \"Skip the brief — edit it yourself\", which describes the first " +
      "edit rather than another one. Two words, its own vocabulary.",
  ],
  [
    "Make a short",
    "The prototype puts shorts on a surface of their own and its verb is " +
      "'Cut shorts from it' — a batch, on a whole video. The control this " +
      "labels is one block, in the editor: a 9:16 export of the piece you " +
      "are looking at. Its own word for the result is 'short', and the " +
      "plural batch phrasing is wrong for a single block, so the noun is " +
      "the prototype's and only the number changed. See " +
      "docs/decisions/blocks.md — shorts are an export, not a surface.",
  ],
  [
    "Close account",
    "The prototype is a permanently-signed-in demo with no account lifecycle " +
      "at all, so it has no string for this. It cannot be skipped: you " +
      "cannot sell a subscription to an account nobody can close, and the " +
      "right to erasure is not optional for anyone selling into the EU or UK.",
  ],
  [
    "Keep only the good bits",
    "Was \"Find the strong bits\". Two things were wrong with that name and " +
      "the owner named both — \"the vocabulary and what it actually does\". " +
      "\"Find\" promises annotation and the control DELETES: the pass returns " +
      "action keep, and everything it did not pick is struck. A destructive " +
      "button whose name does not say what disappears is the thing people " +
      "are frightened of pressing, and this one is gold and sits alone. " +
      "\"Strong\" was worse than vague, it was circular — the instruction sent " +
      "the model the word \"strongest\" and asked it to score \"how strongly " +
      "it matches\", with nothing anywhere saying what a good moment is. Now " +
      "fixed in src/score.ts and held by test/strong.test.ts. The prototype " +
      "has no word for any of this because its scoring lived on a separate " +
      "surface — Clipping — rather than being something you ask for while " +
      "editing. Making it an assist INSIDE the editor is the point of " +
      "docs/decisions/blocks.md: the model marking what is strong is a " +
      "property of the blocks you are already reading, not a destination.",
  ],
  [
    "Shape it",
    "The second of two row headings over the verbs, and the two rows are two " +
      "different promises. Clean up is subtractive, counted and instant — " +
      "fillers and silences are found in the transcript by code, so the " +
      "button prints how many there are before you press it. Shape it asks " +
      "the model for a judgement: it costs a pass, it takes minutes, and it " +
      "can come back with nothing. Splitting them by THAT rather than by " +
      "topic is what stops the free ones and the expensive ones reading " +
      "alike. The prototype has no verb list at all — its assist is one field.",
  ],
  ...[
    ["Start where I start", "the mic check and the false start before the first real sentence"],
    ["Cut the tangents", "the bits that go nowhere"],
    ["Lead with the best line", "the one reorder instruction, which the arrange pass already takes"],
    ["Cut the hedges", "\"I think\", \"kind of\", \"if that makes sense\""],
    ["Cut the meta", "\"sorry about the audio\", \"as I said last time\""],
    ["Remove the sponsor read", "the ad read, which the scoring rules already refuse to keep"],
    ["Say it once", "the same point told three times, keeping the best telling"],
    ["Make it half as long", "a length, said as a length"],
    ["Cut where I asked", "\"can we cut that\", \"strike that\", said on camera"],
  ].map(([label, what]) => [
    label,
    "One of the verbs over the composer: " + what + ". THESE WERE REMOVED " +
      "AND THE REMOVAL WAS THE MISTAKE. Nine example prompts were replaced " +
      "with one sentence, on the argument that nine is \"a wall you skip " +
      "rather than read\" — tidiness bought at the cost of the one control " +
      "this product is about. The owner: \"if this is the result i don't " +
      "think you understood the significance i was placing on it\". A chat " +
      "with no suggested prompts is a discoverability failure: after two " +
      "years of Underlord there is still no community prompt library for " +
      "it, only the vendor's own copy, and even the chat-first product " +
      "sells itself with chips. Six are visible and six sit behind More, " +
      "because products converge on three to six in front and everything " +
      "else a layer down. The prototype has none of these words — it draws " +
      "a single field and no examples, which is the state this fixes. Every " +
      "label is an imperative verb plus a concrete noun in the words a " +
      "person would use, \"Cut the tangents\" over \"Edit for Clarity\"; and " +
      "every one carries the sentence it would type, so pressing a button " +
      "and typing it are the same act and no verb does anything the box " +
      "cannot.",
  ]),
  [
    "Duplicate",
    "The prototype offers 'Branch a version', which it renders as an inert " +
      "span — the feature was drawn and never built, and 'branching' is not " +
      "what anyone calls this outside version control. The need is real: an " +
      "edit is its cuts and beats, and there was no way to try a shorter or " +
      "vertical one without destroying the cut you liked. Named the word " +
      "every other editing tool uses for it.",
  ],
  [
    "Sign out",
    "The prototype is a demo that is always signed in, so it has no sign-out " +
      "anywhere and no string for one. Real accounts need to be able to leave; " +
      "'Sign out' is the plainest words for it and matches the voice of the " +
      "controls beside it.",
  ],
  [
    "drafting the acts",
    "A job stage label. The prototype names a few stages ('reading it for " +
      "meaning', 'picking out the moments') but never enumerates them, and " +
      "essay outlining is a stage it does not cover. Written in the same " +
      "voice as the ones it does.",
  ],
  /*
   * SCOUT'S CARD IN THE EDITOR. Four strings the prototype has no words
   * for, because One Take draws Scout in the plan flow and not in the
   * project state — "Scout is how the video gets better than your footage
   * alone" is the Manual's line, and the Manual weights him more heavily
   * than the prototype does.
   *
   * They have rendered since Scout was wired and this check never saw
   * them: /editor shows the most recent project, and no project in the
   * account it runs against had a source until one was seeded. Signed
   * off rather than rewritten — the card says what Scout does in his own
   * terms, and there is nothing to match it against.
   */
  [
    "Look outside this project",
    "The Scout card's heading in the editor. Says where he looks, which is " +
      "the one thing that distinguishes him from the search box above.",
  ],
  [
    /* The entities, not the characters: this check reads the markup and
       does not decode one. Same trap as "Take it elsewhere &nearr;". */
    "Scout finds clips that aren&rsquo;t yours yet &mdash; links, never downloads. He turns the brief into things a viewer could point to on camera, and searches for each and for its opposite.",
    "What Scout is, in the two sentences that matter: invariant 9 (links, " +
      "never downloads) and the behaviour-first decomposition doc 18 asks " +
      "for. Both are promises a person can hold us to.",
  ],
  ["Send Scout", "The press. A verb and a name, like every other control here."],
  ["The board", "Where his findings are. The prototype's own word for it."],
  [
    "Take it elsewhere &nearr;",
    "The OTIO export, in the export panel. The prototype has no interchange " +
      "file at all — it is doc 09's escape hatch and Phase 1's last " +
      "acceptance item, so there was no wording to follow. Says what the " +
      "link does from the person's side rather than naming a format: " +
      "somebody who wants this wants to take the edit somewhere, and the " +
      "line beneath it says what they get. 'Export' was taken, by the " +
      "button six pixels above it that makes a video.\n\n" +
      "The entity rather than the character, because this check reads the " +
      "markup and does not decode one. Said here so the next person to " +
      "paste a signed-off string does not spend an evening on it.",
  ],
  [
    "For Premiere &nearr;",
    "The Final Cut XML export, beside the OTIO link. The canvas (design/canvas, " +
      "doc 22 row 2) carries the same file as edit.xml in its package; this " +
      "page has links rather than a package, so the link says who it is for: " +
      "Premiere is the editor that can't open the .otio above it.",
  ],
  [
    "Resolve&rsquo;s markers &nearr;",
    "Resolve's marker file, beside the XML. Named for whose it is, because " +
      "nobody else needs it: Resolve imports an XML's cuts and leaves its " +
      "markers, and reads them from this file instead.",
  ],
  [
    "The same cuts as Final Cut XML, which Premiere and Resolve both import, with a marker on every clip saying what is said in it, where it came from and what its timings are worth. Resolve leaves an XML&rsquo;s markers behind, so they come separately: Timeline, then Import, then Timeline Markers from EDL.",
    "What the two links above give, and the one step Resolve needs that " +
      "nobody would guess. The menu path is Resolve's own words.",
  ],
  [
    "The cue sheet &nearr;",
    "The cue sheet, in the export panel under the OTIO link. The prototype " +
      "has no Before you post step at all — doc 09 does, and this is the " +
      "first piece of it — so there was no wording to follow.\n\n" +
      "Named rather than described, because 'cue sheet' is what the " +
      "document is called by everyone who will ever ask for one: a " +
      "platform reviewer, a broadcaster, somebody answering a complaint. " +
      "Inventing a friendlier phrase would leave the person unable to say " +
      "what they have. The sentence beside it does the explaining.\n\n" +
      "The entity rather than the character, same trap as the line above.",
  ],
  [
    "The dispute file &nearr;",
    "The dispute file, under the cue sheet. Same reason as the line above: " +
      "the prototype has no Before you post step for it to belong to.\n\n" +
      "'Dispute file' is doc 09's own name for it and the name it would be " +
      "asked for by, so it is named rather than described — but the " +
      "sentence beside it leads on what the person gets, because most " +
      "people reading it have never had a dispute and should still open it.",
  ],
  [
    "Before you post &nearr;",
    "Doc 09's checklist, and the first of the three links because it is the " +
      "one read first. The prototype has no Before you post step at all, " +
      "which is why none of these three can be matched against it.\n\n" +
      "The phrase is doc 09's own heading and is what the step is called " +
      "everywhere else in the handoff, so renaming it here would leave the " +
      "product and its documentation using different words for the same " +
      "screen.",
  ],
  [
    "The drawing has your words now. The one before is kept.",
    "What the shot's page says after a drawing's words are changed by hand. " +
      "The canvas saves as you type and says 'Changes save as you type'; " +
      "here the boxes are saved with the rest of the shot by its one " +
      "button, and the change is a new drawing with the old one kept among " +
      "the shot's versions, which the canvas has no sentence for.",
  ],
  [
    "A drawing needs at least one word, and each has to fit where it’s drawn. Nothing was changed.",
    "Said when the boxes were saved with every word taken out, or with one " +
      "longer than a drawing's line. The canvas's editor can't be emptied " +
      "into a refusal because it has no server; this one has, and a refusal " +
      "that says nothing is a save that looks like it worked.",
  ],
  [
    "It plays as this shot’s picture, from its start, for as long as the shot runs.",
    "Under the canvas's 'Upload a take' and 'Upload a clip' on a shot's " +
      "page. The canvas drops the file into the shot and plays it; it has " +
      "no sentence for what an uploaded clip does. So the page says what " +
      "will happen before a file is chosen.",
  ],
  [
    "Its own sound is off: your line plays over it, or silence.",
    "Under a clip on a shot, beside the canvas's 'Use its own sound'. The " +
      "canvas shows the switch and not what the shot sounds like either " +
      "way; a muted clip with no explanation reads as broken.",
  ],
  [
    "You hear the clip's own sound on this shot. Your line isn't played here and doesn't need recording.",
    "The same place once the switch is on: what changed, including that " +
      "the line has stopped being something to record.",
  ],
  [
    "Use my line instead",
    "The way back from 'Use its own sound'. The canvas's switch is one " +
      "toggle; here it is a button that says what pressing it does.",
  ],
  [
    "The clip's own sound",
    "What the player and the shot's page call that shot's sound, where " +
      "they would say 'Your voice' or 'In their words'. It is neither.",
  ],
  [
    "Already in your footage",
    "A group at the top of To do's 'Everything else': empty shots that a " +
      "moment already in the library says the words of. The canvas's To do " +
      "has no such group because its film has no library behind it; here " +
      "footage keeps arriving, and this is where the film says it noticed.",
  ],
  [
    "Empty shots, and a moment you already have that says the same thing. Look, and use it if it's right.",
    "The line under that group's name, as every group has one.",
  ],
  [
    "Look",
    "That group's one button: to the shot's page, at its matching moments. " +
      "It doesn't use the moment for the person, so it isn't called 'Use it'.",
  ],
  [
    "See them in To do",
    "The link after 'New footage fits N empty shots', on every lens of a " +
      "film but To do. The canvas has no library arriving behind a film, " +
      "so it has nothing to announce.",
  ],
  [
    "New",
    "Beside a fit in To do whose moment arrived since To do was last " +
      "opened. Green, as the group's name is: it is footage the person has.",
  ],
  [
    "It's this shot's picture for as long as the shot runs. How it moves is under Camera.",
    "Under a photo on a shot's page. The canvas's 'Upload a photo' drops " +
      "the photo in and offers how it moves; the page says what the photo " +
      "is doing and where that choice is.",
  ],
  [
    "Music",
    "A card under the film-wide rules. The canvas's film has music in its " +
      "plan ('Music up under the title') and in its Sound line ('music " +
      "ducked under your voice') and no track anywhere; this is where the " +
      "track is given.",
  ],
  [
    "One track of your own, under the whole film. It carries the shots with no words, plays low under every line, and stops for a shot planned as silence.",
    "That card before a track is there: what music will do, so the person " +
      "knows before choosing a file.",
  ],
  [
    "An audio file, up to 40 MB, that you're allowed to use.",
    "Beside the upload. Nothing here licenses music; bringing the file is " +
      "the person's say that it is theirs to use, and the page says so.",
  ],
  [
    "Upload music",
    "The card's one button before a track is there.",
  ],
  [
    "Your line",
    "One of three choices under a shot's words: what is heard on it. The " +
      "canvas's shots have a sound the plan gave them and no way to change " +
      "it from the shot; with a track under the film, a person needs to " +
      "say where it carries a shot and where there is silence.",
  ],
  ["Silence", "The third of those choices."],
  [
    "The film's music carries this shot. The track is under Rules.",
    "Under the choices when Music is chosen: what it means, and where the " +
      "track is given, since this page has no track on it.",
  ],
  [
    "Nothing is heard on this shot, music included.",
    "Under the choices when Silence is chosen. A person could take " +
      "'silence' to mean no voice with the music still running.",
  ],
  [
    "The film so far",
    "On a film's export page, over the list of every finished render. The " +
      "canvas renders a film once; a film made over months is rendered " +
      "many times, and the list is how its maker sees it fill in.",
  ],
  [
    "Every render is kept. This is the film as it stood each time.",
    "The line under that heading.",
  ],
  ["Watch", "Each row's link to that render's file."],
  ["Download", "Each row's link to save that render's file."],
  [
    "Not this",
    "Beside 'Look' on a fit in To do: the moment offered isn't this shot's, " +
      "and shouldn't be offered here again. A match by words or by meaning " +
      "is a guess; without a way to say no, a wrong one sits at the top of " +
      "the list every day.",
  ],
  [
    "Read it",
    "A sixth choice under Camera on a shot with a photo. The canvas has a " +
      "way of telling a scene called 'Read it on screen'; this is that for " +
      "one shot: a page or a screenshot, with the lines to read picked out.",
  ],
  [
    "For a page or a screenshot, choose Read it and click the lines to read: the rest is dimmed.",
    "Under those choices, after the canvas's line about the punch-in. " +
      "Read it needs a point as a punch does, and nothing else says so.",
  ],
  [
    "Keep a copy each week",
    "A switch on a film's export page, over the list of its renders. The " +
      "canvas renders a film once, at the end; a film made over months is " +
      "worth seeing as it was each week, and its maker won't press Render " +
      "every week.",
  ],
  [
    "Once a week, if the film has changed since it was last rendered, it is rendered by itself and kept here. A week with no changes makes no copy.",
    "Under that switch: what turning it on will do, and the one case " +
      "where it does nothing.",
  ],
  [
    "Start at",
    "The label on a box under a clip on a shot's page: where in the clip " +
      "the shot starts. The canvas's clip editor trims on a timeline; this " +
      "is that as one typed time.",
  ],
  ["Set", "The button beside that box."],
  [
    "Start here",
    "Beside that box: take the start from where the clip is playing on " +
      "the page. The canvas trims by dragging on a timeline; this is the " +
      "same choice made with the player's own playhead.",
  ],
  [
    "Email me when new footage fits a film",
    "A switch in Settings, off as it comes. The canvas has no library " +
      "arriving behind a film and so nothing to send; here a film takes " +
      "months and its maker isn't looking most days.",
  ],
  [
    "When a video you add has a moment that fits an empty shot, you get one email naming the film. At most one a day, and only when something is new.",
    "The line under that switch: what is sent, how often, and when.",
  ],
  ["It goes to", "The same line, before the person's own address."],
  ["This copy of Aldershot isn't set up to send email, so nothing will arrive yet.", "Under the switch where no mailer is configured, so switching it on isn't a promise nothing keeps."],
  ["Email", "The heading over that switch in Settings."],
  [
    "Or draw it as",
    "Over three buttons on a drawn shot's page: Receipt, Side by side, " +
      "Just the words. The canvas lists them among the ways to make a shot; " +
      "here they sit with the drawing, because each is a drawing.",
  ],
  ["Drawn now from the shot's own words, free. Change the words after.", "Under those buttons: what pressing one does."],
  ["It opens with these rules applied. Nothing about this cut changes.", "Under 'Use these rules on another video' on a cut's Rules. The canvas's line counts the rules ('all N rules'); a rule made by hand about this video's moments doesn't travel, so the count would be wrong and the line doesn't give one."],
  ["Save these rules under a name and any new video can start from them. It becomes a starting point on Home.", "Under 'Save the recipe' on a cut's Rules: the canvas's two sentences about what saving does, without its count of rules (fixes by hand don't travel) and without 'anything built from it can re-render', which nothing does."],
  ["Take it off the list", "Beside a saved recipe on a cut's Rules. The canvas has no way to remove one; a list that only grows needs one, and nothing is deleted by it."],
  ["YOUR RECIPES", "The heading on Home over the person's saved recipes, in the column's own lettering. The canvas says a saved recipe is 'a starting point on Home' and draws none there."],
  ["RECIPE", "The chip on a recipe's row on Home, where the other rows say CUT, SHORTS, ESSAY."],
  ["Webhook", "A heading in Settings. The design's FAQ promises one ('set a webhook and every finished piece POSTs to it'); this is where it is set."],
  ["When a render of yours finishes, Aldershot sends a short signed message to an address you choose, so something of yours can pick it up: Zapier, Make, n8n, or your own server. It says what finished and where its page is. It doesn't carry the file.", "The line under that heading: what is sent, when, and what isn't. The services are the design's own list."],
  ["Each message is signed with your secret: the header x-aldershot-signature is sha256= and the HMAC-SHA256 of the timestamp header, a full stop, and the body.", "Under the webhook's switch: how the receiving end checks a message is ours. It has to be exact to be any use."],
  ["Nothing has been sent yet.", "Beside 'Send a test', before anything has gone to the address."],
  ["Send a test", "A button on the webhook: one message now, so the address can be checked before a render depends on it."],
  ["Show the secret", "A link on the webhook: the secret is the person's own and is only put on the page when they ask."],
  ["Make a new secret", "Beside it: a new secret for the same address, for when the old one has been somewhere it shouldn't."],
  ["Over a claim, a generated picture is a depiction: it says “Depiction” on screen, and the claim keeps its receipt.", "On a generated shot whose line is a claim (invariant 8, in the words of the film-wide rule's own line). It was on the page before; the crawl first met it once the sample's claims were seeded."],
  ["Write it for me", "On a space to camera in the cut (src/thread-line.ts): asks for a line to be written for it. Five are written, code turns down the ones that do not fit, and the first that does goes in the box. The canvas says what a space is for and has no control for filling one. The label on an empty space."],
  ["Write another", "On a space to camera in the cut (src/thread-line.ts): asks for a line to be written for it. Five are written, code turns down the ones that do not fit, and the first that does goes in the box. The canvas says what a space is for and has no control for filling one. The label once the space has words."],
  ["There's no footage in your library yet, so this starts as a film you write. Press Draft a script, or paste your own below.", "On Start from your script, when an essay sentence typed on Home was sent there because the library has no footage for a plan's beats to find (POST /api/begin). Says why the person is on this page and what to press."],
  ["Send Scout · up to $1.50", "On the film's Argument tab (src/claim-scout.ts): Scout sent to source one claim. The canvas's Argument shows verdicts on a worked example and has no control for sending him. The button on a claim nothing backs, with the most a run may spend (doc 18: shown before Run)."],
  ["Send Scout again · up to $1.50", "On the film's Argument tab (src/claim-scout.ts): Scout sent to source one claim. The canvas's Argument shows verdicts on a worked example and has no control for sending him. The same, once he has been and come back."],
  ["Scout is looking for a source.", "On the film's Argument tab (src/claim-scout.ts): Scout sent to source one claim. The canvas's Argument shows verdicts on a worked example and has no control for sending him. While he is out."],
  ["Scout looked and found nothing that says this.", "On the film's Argument tab (src/claim-scout.ts): Scout sent to source one claim. The canvas's Argument shows verdicts on a worked example and has no control for sending him. Back with nothing."],
  ["Scout found one thing that may say this. Read it and decide.", "On the film's Argument tab (src/claim-scout.ts): Scout sent to source one claim. The canvas's Argument shows verdicts on a worked example and has no control for sending him. Back with one find; whether it backs the line is the person's call."],
  ["Read them", "On the film's Argument tab (src/claim-scout.ts): Scout sent to source one claim. The canvas's Argument shows verdicts on a worked example and has no control for sending him. The link to the claim box when he found something."],
  ["Use one copy of each", "the offer in a cut's conversation column when its footage has copies and no rule about them (src/ui/pages/cut.ts copyOffer)"],
  ["Scenes with no claim", "A check on the film's Argument tab (src/film-argument.ts), the canvas's own name with scene for section: scenes that say something and stand on nothing."],
  ["Resting on attribution", "A check on the film's Argument tab (src/film-argument.ts), the canvas's own name: claims backed by someone's say-so, or by nothing."],
  ["What someone who doesn't believe the film would say. You say which claims answer each one and how it stands; nothing here judges it.", "On the film's Argument tab (src/film-doubts.ts): the doubter's patterns. The canvas shows eight on a worked example, with its three ways of standing, and has no way to write one; this is the form for it."],
  ["The doubt, as someone who doesn't believe the film would say it", "On the film's Argument tab (src/film-doubts.ts): the doubter's patterns. The canvas shows eight on a worked example, with its three ways of standing, and has no way to write one; this is the form for it."],
  ["How it stands", "On the film's Argument tab (src/film-doubts.ts): the doubter's patterns. The canvas shows eight on a worked example, with its three ways of standing, and has no way to write one; this is the form for it."],
  ["Holds up: the doubt is right, and the film says so", "On the film's Argument tab (src/film-doubts.ts): the doubter's patterns. The canvas shows eight on a worked example, with its three ways of standing, and has no way to write one; this is the form for it."],
  ["Turns around: looked at closely, it points the other way", "On the film's Argument tab (src/film-doubts.ts): the doubter's patterns. The canvas shows eight on a worked example, with its three ways of standing, and has no way to write one; this is the form for it."],
  ["Can't be settled: nothing could show it either way", "On the film's Argument tab (src/film-doubts.ts): the doubter's patterns. The canvas shows eight on a worked example, with its three ways of standing, and has no way to write one; this is the form for it."],
  ["The claims that answer it", "On the film's Argument tab (src/film-doubts.ts): the doubter's patterns. The canvas shows eight on a worked example, with its three ways of standing, and has no way to write one; this is the form for it."],
  ["Save the doubt", "On the film's Argument tab (src/film-doubts.ts): the doubter's patterns. The canvas shows eight on a worked example, with its three ways of standing, and has no way to write one; this is the form for it."],
  ["Set it aside", "On the film's Argument tab (src/film-doubts.ts): the doubter's patterns. The canvas shows eight on a worked example, with its three ways of standing, and has no way to write one; this is the form for it."],
  ["Add a doubt", "On the film's Argument tab (src/film-doubts.ts): the doubter's patterns. The canvas shows eight on a worked example, with its three ways of standing, and has no way to write one; this is the form for it."],
  ["Choose one", "On the film's Argument tab (src/film-doubts.ts): the doubter's patterns. The canvas shows eight on a worked example, with its three ways of standing, and has no way to write one; this is the form for it."],
  ["Add the doubt", "On the film's Argument tab (src/film-doubts.ts): the doubter's patterns. The canvas shows eight on a worked example, with its three ways of standing, and has no way to write one; this is the form for it."],
  ["Bring it back", "On the film's Argument tab (src/film-doubts.ts): the doubter's patterns. The canvas shows eight on a worked example, with its three ways of standing, and has no way to write one; this is the form for it."],
  ["Read them on Argument", "At the top of a film's To do (src/film-todo.ts searchNews): what Scout brought back for the film's claims, with the way to the Argument tab where it is read."],
  ["See them on Argument", "At the top of a film's To do (src/film-todo.ts searchNews): what Scout brought back for the film's claims, with the way to the Argument tab where it is read."],
  ["Ways to tell it", "On the scene-by-scene page (src/film-pitch.ts): the canvas's pitches for a scene, \"Ways to tell it\", for the ways that are built."],
  ["Each one changes how a single shot is told. It is a rule like any other, so you can take it back.", "On the scene-by-scene page (src/film-pitch.ts): the canvas's pitches for a scene, \"Ways to tell it\", for the ways that are built."],
  ["Told this way", "On the scene-by-scene page (src/film-pitch.ts): the canvas's pitches for a scene, \"Ways to tell it\", for the ways that are built."],
  ["Tell it this way", "On the scene-by-scene page (src/film-pitch.ts): the canvas's pitches for a scene, \"Ways to tell it\", for the ways that are built."],
  ["As planned", "On the scene-by-scene page (src/film-pitch.ts): the canvas's pitches for a scene, \"Ways to tell it\", for the ways that are built."],
  ["Click the passage on the shot's page to light it.", "On the scene-by-scene page (src/film-pitch.ts): the canvas's pitches for a scene, \"Ways to tell it\", for the ways that are built."],
  ["Click the detail it starts on, on the shot's page.", "On the scene-by-scene page (src/film-pitch.ts): the canvas's pitches for a scene, \"Ways to tell it\", for the ways that are built."],
  ["Words that move", "On the scene-by-scene page (src/film-pitch.ts): the canvas's pitches for a scene, \"Ways to tell it\", for the ways that are built."],
  ["Read it on screen", "On the scene-by-scene page (src/film-pitch.ts): the canvas's pitches for a scene, \"Ways to tell it\", for the ways that are built."],
  ["Archive reveal", "On the scene-by-scene page (src/film-pitch.ts): the canvas's pitches for a scene, \"Ways to tell it\", for the ways that are built."],
  ["Pull back from a detail", "On the scene-by-scene page (src/film-pitch.ts): the canvas's pitches for a scene, \"Ways to tell it\", for the ways that are built."],
  ["A pull back starts there.", "On the scene-by-scene page (src/film-pitch.ts): the canvas's pitches for a scene, \"Ways to tell it\", for the ways that are built."],
  ["Keep it", "On a cut's Footage tab (src/standouts.ts): the standouts the cut left out, from the choosing research (pass 4, question 1, step 7). Not in the prototype, which has no library big enough to miss anything."],
  ["A standout is a moment that is in several of these videos, or is among the most heated in them. Leaving one out can be right; this is so it isn't by accident.", "On a cut's Footage tab (src/standouts.ts): the standouts the cut left out, from the choosing research (pass 4, question 1, step 7). Not in the prototype, which has no library big enough to miss anything."],
  ["I've watched it", "On a cut's Footage tab (src/confirm.ts): confirming each clip before a cut about a named person goes out, from the choosing research's risk question. Not in the prototype."],
  ["Take it back", "On a cut's Footage tab (src/confirm.ts): confirming each clip before a cut about a named person goes out, from the choosing research's risk question. Not in the prototype."],
  ["Watch each one, and confirm it is what it looks like: who is speaking, and that it starts where the thought starts. A moment whose start or end changes has to be confirmed again.", "On a cut's Footage tab (src/confirm.ts): confirming each clip before a cut about a named person goes out, from the choosing research's risk question. Not in the prototype."],
  ["Read it through", "On a film's Script tab (src/film-review.ts): the read-through, the choosing research's review queue (pass 4, question 4). Not in the canvas, whose script has nothing to read against."],
  ["Every line, the ones most worth your eye first. Play a line, read it, and say when you have. A line that changes afterwards comes back.", "On a film's Script tab (src/film-review.ts): the read-through, the choosing research's review queue (pass 4, question 4). Not in the canvas, whose script has nothing to read against."],
  ["Back to the script", "On a film's Script tab (src/film-review.ts): the read-through, the choosing research's review queue (pass 4, question 4). Not in the canvas, whose script has nothing to read against."],
  ["Read", "On a film's Script tab (src/film-review.ts): the read-through, the choosing research's review queue (pass 4, question 4). Not in the canvas, whose script has nothing to read against."],
  ["Not read", "On a film's Script tab (src/film-review.ts): the read-through, the choosing research's review queue (pass 4, question 4). Not in the canvas, whose script has nothing to read against."],
  ["Said twice", "On a film's Script tab (src/film-lints.ts): the script checked by counting, from the choosing research (pass 4, question 4). Not in the canvas."],
  ["Starts the same", "On a film's Script tab (src/film-lints.ts): the script checked by counting, from the choosing research (pass 4, question 4). Not in the canvas."],
  ["Read every line that names someone before it goes out", "A film's rule \"Read every line that names someone before it goes out\" (src/film-wide.ts, src/film-review.ts): the choosing research's rule for a video about a named person (pass 4, the risk question). Not in the canvas."],
  ["For a film about a real person: it can't be rendered or exported until you have read each line that names someone, on the Script tab's read-through. A line that changes has to be read again. Off by default.", "A film's rule \"Read every line that names someone before it goes out\" (src/film-wide.ts, src/film-review.ts): the choosing research's rule for a video about a named person (pass 4, the risk question). Not in the canvas."],
  ["Held until the lines that name someone are read.", "A film's rule \"Read every line that names someone before it goes out\" (src/film-wide.ts, src/film-review.ts): the choosing research's rule for a video about a named person (pass 4, the risk question). Not in the canvas."],
  ["Read through", "A film's rule \"Read every line that names someone before it goes out\" (src/film-wide.ts, src/film-review.ts): the choosing research's rule for a video about a named person (pass 4, the risk question). Not in the canvas."],
  ["Read them", "A film's rule \"Read every line that names someone before it goes out\" (src/film-wide.ts, src/film-review.ts): the choosing research's rule for a video about a named person (pass 4, the risk question). Not in the canvas."],
  ["Read it", "A film's rule \"Read every line that names someone before it goes out\" (src/film-wide.ts, src/film-review.ts): the choosing research's rule for a video about a named person (pass 4, the risk question). Not in the canvas."],
  ["Every line that names someone is read as it now stands.", "A film's rule \"Read every line that names someone before it goes out\" (src/film-wide.ts, src/film-review.ts): the choosing research's rule for a video about a named person (pass 4, the risk question). Not in the canvas."],
  ["Choose the moment it ends on.", "On a cut's Footage tab (src/closer.ts): the person chooses the moment the cut ends on, from the choosing research (pass 4, question 1, \"propose candidates and ask\"). Not in the prototype."],
  ["The order places everything else. The last moment is the one people leave with, and nothing measured here knows which it should be.", "On a cut's Footage tab (src/closer.ts): the person chooses the moment the cut ends on, from the choosing research (pass 4, question 1, \"propose candidates and ask\"). Not in the prototype."],
  ["End on it", "On a cut's Footage tab (src/closer.ts): the person chooses the moment the cut ends on, from the choosing research (pass 4, question 1, \"propose candidates and ask\"). Not in the prototype."],
  ["End on this instead", "On a cut's Footage tab (src/closer.ts): the person chooses the moment the cut ends on, from the choosing research (pass 4, question 1, \"propose candidates and ask\"). Not in the prototype."],
  ["Let the order decide", "On a cut's Footage tab (src/closer.ts): the person chooses the moment the cut ends on, from the choosing research (pass 4, question 1, \"propose candidates and ask\"). Not in the prototype."],
  ["The closer: you chose it to end on.", "On a cut's Footage tab (src/closer.ts): the person chooses the moment the cut ends on, from the choosing research (pass 4, question 1, \"propose candidates and ask\"). Not in the prototype."],
  ["Read as what it's about. Nothing in it says how to cut it, so the usual rules made it.", "The opening line of a cut whose first sentence named a subject and no instruction (src/assemble.ts). Not in the prototype, whose one cut is made from a plan."],
  ["That didn't work, and the fault is ours, not yours. Try it again; if it keeps happening, tell us what you pressed.", "The app's own answer to an error nothing caught (src/index.ts, app.onError). Not in the prototype, which cannot fail."],
  ["Back to the start", "The app's own answer to an error nothing caught (src/index.ts, app.onError). Not in the prototype, which cannot fail."],
  ["That moment isn't in your library any more.", "The app's own answer to an error nothing caught (src/index.ts, app.onError). Not in the prototype, which cannot fail."],
  ["What does this video argue?", "The Scout panel on a cut that has no sentence of its own, a cut of one video (src/ui/pages/cut.ts, scoutPanel). Not in the prototype, whose one cut is made from a plan."],
  ["A long stretch of time raced through on a clock, then slowed to normal on the moment that matters.", "The speed ramp on a shot's page (src/film-ramp.ts, src/ui/pages/film-shot.ts). The canvas names the way (\"Speed ramp\") and draws it; its own line says \"Long footage compressed\", and what is built races a clock over a still and compresses no footage, so the line says what happens."],
  ["How long it races through", "The speed ramp on a shot's page (src/film-ramp.ts, src/ui/pages/film-shot.ts). The canvas names the way (\"Speed ramp\") and draws it; the canvas's ramps are hand-written with their stretch in the data, so it has no field for one. The label on the box the stretch is typed in."],
  ["The day it starts on, if the clock should show dates", "The speed ramp on a shot's page (src/film-ramp.ts, src/ui/pages/film-shot.ts). The canvas names the way (\"Speed ramp\") and draws it; the canvas's date clock is a setting in its data (fmt: \"date\", from). The label on the date field."],
  ["A speed ramp needs the stretch of time it races through, written like “five months” or “11 minutes”. How the shot is told was left as it was.", "The speed ramp on a shot's page (src/film-ramp.ts, src/ui/pages/film-shot.ts). The canvas names the way (\"Speed ramp\") and draws it; what the page says when a ramp was chosen and no stretch could be read from what was typed."],
  ["Lines nobody has marked: ones with a year, a figure, a “first” or someone's words in them, and ones a reading of the script pointed at. Mark the ones that claim something, so the film can show what backs them.", "The script read for claims said in plain words (src/film-claim-read.ts), under To do's \"Might be claims\". Not in the canvas, whose claims are written into its sample. What the list is, once a reading has put lines of its own on it."],
  ["Read them for claims", "The script read for claims said in plain words (src/film-claim-read.ts), under To do's \"Might be claims\". Not in the canvas, whose claims are written into its sample. The press."],
  ["A line can claim something in plain words, with none of those in it. Aldershot can read the script for them. It marks nothing: what it finds is listed here for you to mark or dismiss.", "The script read for claims said in plain words (src/film-claim-read.ts), under To do's \"Might be claims\". Not in the canvas, whose claims are written into its sample. What the press does, said before it is pressed."],
  ["No unmarked line has a year, a figure, a “first” or someone's words in it.", "The script read for claims said in plain words (src/film-claim-read.ts), under To do's \"Might be claims\". Not in the canvas, whose claims are written into its sample. Under the name when the patterns point at nothing and lines are still unread."],
  ["A picture from NASA's library", "A picture from NASA's library on a shot's page (src/stock-nasa.ts). The prototype has stock as Home's Stock tab; this is the first source of it built, on the shot it is for. The section's name."],
  ["Stills NASA has published, free to use in a film when NASA is credited. Use one and it is copied into this film and credited where the film's credits go.", "A picture from NASA's library on a shot's page (src/stock-nasa.ts). The prototype has stock as Home's Stock tab; this is the first source of it built, on the shot it is for. What it is and what using one does."],
  ["NASA asks that nothing suggest it endorses the film. A picture of a person you can recognise can need that person's permission in a film that earns money; nothing here can tell who is in a picture.", "A picture from NASA's library on a shot's page (src/stock-nasa.ts). The prototype has stock as Home's Stock tab; this is the first source of it built, on the shot it is for. The two limits in NASA's terms that nothing here can check, said beside the results."],
  ["NASA's library has no still for those words. Try others.", "A picture from NASA's library on a shot's page (src/stock-nasa.ts). The prototype has stock as Home's Stock tab; this is the first source of it built, on the shot it is for. A search that found nothing."],
  ["NASA's terms", "A picture from NASA's library on a shot's page (src/stock-nasa.ts). The prototype has stock as Home's Stock tab; this is the first source of it built, on the shot it is for. The link to the terms the pictures are used under."],
  ["Use this picture", "A picture from NASA's library on a shot's page (src/stock-nasa.ts). The prototype has stock as Home's Stock tab; this is the first source of it built, on the shot it is for. The press on a result."],
  ["where it was copied from", "A picture from NASA's library on a shot's page (src/stock-nasa.ts). The prototype has stock as Home's Stock tab; this is the first source of it built, on the shot it is for. The link to the item's own page, beside a still that is on the shot."],
  ["The shot's pictures, cut through one after another on a rhythm, each on screen for the same time.", "Montage on a beat on a shot's page (src/film-montage.ts). The canvas names the way and gives glitch and countdown as ways of their own; its own line says \"sources found by Scout\", and Scout's finds are links that can't be cut together, so the line says what happens: the pictures are the ones on the shot."],
  ["Each cut arrives torn, then settles", "Montage on a beat on a shot's page (src/film-montage.ts). The canvas names the way and gives glitch and countdown as ways of their own; here they are two boxes on a montage, as the canvas draws them (beat.glitch). The canvas's line for Glitch, shortened to a label."],
  ["Count down across the cuts, to zero on the last", "Montage on a beat on a shot's page (src/film-montage.ts). The canvas names the way and gives glitch and countdown as ways of their own; here they are two boxes on a montage (beat.count). The canvas's line for Countdown, as a label."],
  ["Earlier", "Moving a still among a shot's stills (src/film-clips.ts, moveStill), on the strip of pictures a montage cuts through. Not in the canvas, whose montages are written into its data. The press that moves a picture one place earlier."],
  ["Later", "Moving a still among a shot's stills (src/film-clips.ts, moveStill), on the strip of pictures a montage cuts through. Not in the canvas, whose montages are written into its data. The press that moves a picture one place later."],
  ["Cut on the bars of the film's music", "The beat of a film's music and a montage cut on it (src/film-tempo.ts, src/film-montage.ts). The canvas has \"Cut to music\" as a way of its own with the tempo written into its data; here it is a box on a montage, offered where the film's music has a beat that was found."],
  ["What are they talking about?", "A real voice in a film (src/film-voices.ts, src/ui/pages/film-voices.ts, decision 65), built at the owner's ask on 23 Dec 2026 (\"would Aldershot be able to do what you just did, which is find out what clips exist out there with someone talking about this subject\", then \"go ahead with the next three pieces\"). Not in the canvas. What the page says."],
  ["Find a recording", "A real voice in a film (src/film-voices.ts, src/ui/pages/film-voices.ts, decision 65), built at the owner's ask on 23 Dec 2026 (\"would Aldershot be able to do what you just did, which is find out what clips exist out there with someone talking about this subject\", then \"go ahead with the next three pieces\"). Not in the canvas. A press."],
  ["Listen to it", "A real voice in a film (src/film-voices.ts, src/ui/pages/film-voices.ts, decision 65), built at the owner's ask on 23 Dec 2026 (\"would Aldershot be able to do what you just did, which is find out what clips exist out there with someone talking about this subject\", then \"go ahead with the next three pieces\"). Not in the canvas. A press."],
  ["Can't be used without permission. Its page says whose it is.", "A real voice in a film (src/film-voices.ts, src/ui/pages/film-voices.ts, decision 65), built at the owner's ask on 23 Dec 2026 (\"would Aldershot be able to do what you just did, which is find out what clips exist out there with someone talking about this subject\", then \"go ahead with the next three pieces\"). Not in the canvas. What the page says."],
  ["The Library knows of no restrictions on using these. It also says a person's privacy can still matter, so think about whose voice it is. Listening to one counts as reading that much footage. Using its lines after that is free.", "A real voice in a film (src/film-voices.ts, src/ui/pages/film-voices.ts, decision 65), built at the owner's ask on 23 Dec 2026 (\"would Aldershot be able to do what you just did, which is find out what clips exist out there with someone talking about this subject\", then \"go ahead with the next three pieces\"). Not in the canvas. What the page says."],
  ["Already listened to", "A real voice in a film (src/film-voices.ts, src/ui/pages/film-voices.ts, decision 65), built at the owner's ask on 23 Dec 2026 (\"would Aldershot be able to do what you just did, which is find out what clips exist out there with someone talking about this subject\", then \"go ahead with the next three pieces\"). Not in the canvas. A press."],
  ["Listening…", "A real voice in a film (src/film-voices.ts, src/ui/pages/film-voices.ts, decision 65), built at the owner's ask on 23 Dec 2026 (\"would Aldershot be able to do what you just did, which is find out what clips exist out there with someone talking about this subject\", then \"go ahead with the next three pieces\"). Not in the canvas. A press."],
  ["‹ All recordings", "A real voice in a film (src/film-voices.ts, src/ui/pages/film-voices.ts, decision 65), built at the owner's ask on 23 Dec 2026 (\"would Aldershot be able to do what you just did, which is find out what clips exist out there with someone talking about this subject\", then \"go ahead with the next three pieces\"). Not in the canvas. A press."],
  ["its page at the Library of Congress", "A real voice in a film (src/film-voices.ts, src/ui/pages/film-voices.ts, decision 65), built at the owner's ask on 23 Dec 2026 (\"would Aldershot be able to do what you just did, which is find out what clips exist out there with someone talking about this subject\", then \"go ahead with the next three pieces\"). Not in the canvas. What the page says."],
  ["The words are a machine's hearing of an old recording. Listen to a line before you use it.", "A real voice in a film (src/film-voices.ts, src/ui/pages/film-voices.ts, decision 65), built at the owner's ask on 23 Dec 2026 (\"would Aldershot be able to do what you just did, which is find out what clips exist out there with someone talking about this subject\", then \"go ahead with the next three pieces\"). Not in the canvas. What the page says."],
  ["Who is talking", "A real voice in a film (src/film-voices.ts, src/ui/pages/film-voices.ts, decision 65), built at the owner's ask on 23 Dec 2026 (\"would Aldershot be able to do what you just did, which is find out what clips exist out there with someone talking about this subject\", then \"go ahead with the next three pieces\"). Not in the canvas. A press."],
  ["This name goes on the picture and in the credits.", "A real voice in a film (src/film-voices.ts, src/ui/pages/film-voices.ts, decision 65), built at the owner's ask on 23 Dec 2026 (\"would Aldershot be able to do what you just did, which is find out what clips exist out there with someone talking about this subject\", then \"go ahead with the next three pieces\"). Not in the canvas. What the page says."],
  ["Everything said", "A real voice in a film (src/film-voices.ts, src/ui/pages/film-voices.ts, decision 65), built at the owner's ask on 23 Dec 2026 (\"would Aldershot be able to do what you just did, which is find out what clips exist out there with someone talking about this subject\", then \"go ahead with the next three pieces\"). Not in the canvas. A press."],
  ["Use this line", "A real voice in a film (src/film-voices.ts, src/ui/pages/film-voices.ts, decision 65), built at the owner's ask on 23 Dec 2026 (\"would Aldershot be able to do what you just did, which is find out what clips exist out there with someone talking about this subject\", then \"go ahead with the next three pieces\"). Not in the canvas. A press."],
  ["Fix the words or the name", "A real voice in a film (src/film-voices.ts, src/ui/pages/film-voices.ts, decision 65), built at the owner's ask on 23 Dec 2026 (\"would Aldershot be able to do what you just did, which is find out what clips exist out there with someone talking about this subject\", then \"go ahead with the next three pieces\"). Not in the canvas. A press."],
  ["This copies the recording in and writes down what is said. A half-hour one takes a minute or two. You can leave this page: it carries on.", "A real voice in a film (src/film-voices.ts, src/ui/pages/film-voices.ts, decision 65), built at the owner's ask on 23 Dec 2026 (\"would Aldershot be able to do what you just did, which is find out what clips exist out there with someone talking about this subject\", then \"go ahead with the next three pieces\"). Not in the canvas. What the page says."],
  ["Recordings of people talking", "One search over every library, and Settings' list of them (src/libraries.ts, decision 66), at the owner's word on 23 Dec 2026 (of \"A real voice\": \"it doesn't make sense to be searching for a voice… is this more like an integrations thing so you can search the integrations that are linked up (what is the list btw)\"). Not in the canvas. A name or a press."],
  ["Interviews, oral histories and speeches kept by the Library of Congress. A recording has no picture, so one sentence from it plays over what the shot shows, in place of the shot's line.", "One search over every library, and Settings' list of them (src/libraries.ts, decision 66), at the owner's word on 23 Dec 2026 (of \"A real voice\": \"it doesn't make sense to be searching for a voice… is this more like an integrations thing so you can search the integrations that are linked up (what is the list btw)\"). Not in the canvas. What the page says."],
  ["Edit this shot", "The film's list made a list you can see (src/ui/pages/film.ts), at the owner's word on 23 Dec 2026 (\"you don't even see little thumbnails per block… it's very hard to figure out what's going on\", and of the middle and the right, \"they're not even named the same\"): each shot's row carries its frame and says in words what it lacks, and the page says shot where it said block."],
  ["No picture yet", "The film's list made a list you can see (src/ui/pages/film.ts), at the owner's word on 23 Dec 2026 (\"you don't even see little thumbnails per block… it's very hard to figure out what's going on\", and of the middle and the right, \"they're not even named the same\"): each shot's row carries its frame and says in words what it lacks, and the page says shot where it said block."],
  ["Waiting for you to look", "The film's list made a list you can see (src/ui/pages/film.ts), at the owner's word on 23 Dec 2026 (\"you don't even see little thumbnails per block… it's very hard to figure out what's going on\", and of the middle and the right, \"they're not even named the same\"): each shot's row carries its frame and says in words what it lacks, and the page says shot where it said block."],
  ["Not recorded", "The film's list made a list you can see (src/ui/pages/film.ts), at the owner's word on 23 Dec 2026 (\"you don't even see little thumbnails per block… it's very hard to figure out what's going on\", and of the middle and the right, \"they're not even named the same\"): each shot's row carries its frame and says in words what it lacks, and the page says shot where it said block."],
  ["One scene", "The film's list made a list you can see (src/ui/pages/film.ts), at the owner's word on 23 Dec 2026 (\"you don't even see little thumbnails per block… it's very hard to figure out what's going on\", and of the middle and the right, \"they're not even named the same\"): each shot's row carries its frame and says in words what it lacks, and the page says shot where it said block."],
  ["Other ways to work on this film", "The other ways to work on a film, each with a line saying what it does (src/ui/pages/film.ts), from the checklist the owner was sent on 23 Dec 2026 and told to work down (\"try to just knock off as much as you can from the checklist\"): the next move is the one solid button, and these were three buttons in a row with nothing saying how they differ."],
  ["See what Scout and Sketch brought back, and keep or pass on each.", "The other ways to work on a film, each with a line saying what it does (src/ui/pages/film.ts), from the checklist the owner was sent on 23 Dec 2026 and told to work down (\"try to just knock off as much as you can from the checklist\"): the next move is the one solid button, and these were three buttons in a row with nothing saying how they differ."],
  ["Aldershot finds or draws a picture for every shot that has none.", "The other ways to work on a film, each with a line saying what it does (src/ui/pages/film.ts), from the checklist the owner was sent on 23 Dec 2026 and told to work down (\"try to just knock off as much as you can from the checklist\"): the next move is the one solid button, and these were three buttons in a row with nothing saying how they differ."],
  ["One section at a time: the rough cut beside what it's becoming.", "The other ways to work on a film, each with a line saying what it does (src/ui/pages/film.ts), from the checklist the owner was sent on 23 Dec 2026 and told to work down (\"try to just knock off as much as you can from the checklist\"): the next move is the one solid button, and these were three buttons in a row with nothing saying how they differ."],
  ["Nobody speaks", "A row of the film's list says what its words are (src/ui/pages/film.ts, HEARD and SEEN), at the owner's word on 24 Dec 2026, of a list reading \"It goes dark\" then \"People hear that and start explaining it.\": \"I don't know what the difference between a title, dialogue, description of the shot is… it's a muddled chaotic mess\"."],
  ["They say", "A row of the film's list says what its words are (src/ui/pages/film.ts, HEARD and SEEN), at the owner's word on 24 Dec 2026, of a list reading \"It goes dark\" then \"People hear that and start explaining it.\": \"I don't know what the difference between a title, dialogue, description of the shot is… it's a muddled chaotic mess\"."],
  ["You say", "A row of the film's list says what its words are (src/ui/pages/film.ts, HEARD and SEEN), at the owner's word on 24 Dec 2026, of a list reading \"It goes dark\" then \"People hear that and start explaining it.\": \"I don't know what the difference between a title, dialogue, description of the shot is… it's a muddled chaotic mess\"."],
  ["On screen", "A row of the film's list says what its words are (src/ui/pages/film.ts, HEARD and SEEN), at the owner's word on 24 Dec 2026, of a list reading \"It goes dark\" then \"People hear that and start explaining it.\": \"I don't know what the difference between a title, dialogue, description of the shot is… it's a muddled chaotic mess\"."],
  ["A recording says", "A row of the film's list says what its words are (src/ui/pages/film.ts, HEARD and SEEN), at the owner's word on 24 Dec 2026, of a list reading \"It goes dark\" then \"People hear that and start explaining it.\": \"I don't know what the difference between a title, dialogue, description of the shot is… it's a muddled chaotic mess\"."],
  ["The clip's own sound", "A row of the film's list says what its words are (src/ui/pages/film.ts, HEARD and SEEN), at the owner's word on 24 Dec 2026, of a list reading \"It goes dark\" then \"People hear that and start explaining it.\": \"I don't know what the difference between a title, dialogue, description of the shot is… it's a muddled chaotic mess\"."],
  ["Nothing written for this shot yet", "A row of the film's list says what its words are (src/ui/pages/film.ts, HEARD and SEEN), at the owner's word on 24 Dec 2026, of a list reading \"It goes dark\" then \"People hear that and start explaining it.\": \"I don't know what the difference between a title, dialogue, description of the shot is… it's a muddled chaotic mess\"."],
  ["Not recorded yet", "A row of the film's list says what its words are (src/ui/pages/film.ts, HEARD and SEEN), at the owner's word on 24 Dec 2026, of a list reading \"It goes dark\" then \"People hear that and start explaining it.\": \"I don't know what the difference between a title, dialogue, description of the shot is… it's a muddled chaotic mess\"."],
  ["Storyboard", "The name of the film's first lens, on the switch, where the canvas says Film. The storyboard (src/ui/pages/film.ts, decision 70): one card for each picture with what is heard over it beside it. Drawn first and shown to the owner on 24 Dec 2026 after five lists he turned down as a code needing a key (\"it seems very coded… there should be a certain language to describe what's going on… things that show instead of tell\"); of this one, \"this is definitely getting better… let's continue in this direction\", then \"go ahead\". The canvas has a list of shots and none of these presses."],
  ["Watchable", "The middle of the three levels, shown as three stops under the player with the film's own lit (src/film-standing.ts, decision 69; the card is decision 70). The canvas has no levels."],
  ["A new picture, waiting for you to check", "Under a picture that Scout or Sketch brought back and nobody has looked at. The storyboard (src/ui/pages/film.ts, decision 70): one card for each picture with what is heard over it beside it. Drawn first and shown to the owner on 24 Dec 2026 after five lists he turned down as a code needing a key (\"it seems very coded… there should be a certain language to describe what's going on… things that show instead of tell\"); of this one, \"this is definitely getting better… let's continue in this direction\", then \"go ahead\". The canvas has a list of shots and none of these presses."],
  ["Change the picture", "Under a picture, to its shot's page. The storyboard (src/ui/pages/film.ts, decision 70): one card for each picture with what is heard over it beside it. Drawn first and shown to the owner on 24 Dec 2026 after five lists he turned down as a code needing a key (\"it seems very coded… there should be a certain language to describe what's going on… things that show instead of tell\"); of this one, \"this is definitely getting better… let's continue in this direction\", then \"go ahead\". The canvas has a list of shots and none of these presses."],
  ["Said in the clip", "Under words somebody says in a clip, where a line of the person's own has its Record. The storyboard (src/ui/pages/film.ts, decision 70): one card for each picture with what is heard over it beside it. Drawn first and shown to the owner on 24 Dec 2026 after five lists he turned down as a code needing a key (\"it seems very coded… there should be a certain language to describe what's going on… things that show instead of tell\"); of this one, \"this is definitely getting better… let's continue in this direction\", then \"go ahead\". The canvas has a list of shots and none of these presses."],
  ["Add a picture", "In the dashed frame of a shot with no picture, to its shot's page. The storyboard (src/ui/pages/film.ts, decision 70): one card for each picture with what is heard over it beside it. Drawn first and shown to the owner on 24 Dec 2026 after five lists he turned down as a code needing a key (\"it seems very coded… there should be a certain language to describe what's going on… things that show instead of tell\"); of this one, \"this is definitely getting better… let's continue in this direction\", then \"go ahead\". The canvas has a list of shots and none of these presses."],
  ["Add the clip", "In the dashed frame of a shot that is a clip somebody speaks in, to its shot's page. The storyboard (src/ui/pages/film.ts, decision 70): one card for each picture with what is heard over it beside it. Drawn first and shown to the owner on 24 Dec 2026 after five lists he turned down as a code needing a key (\"it seems very coded… there should be a certain language to describe what's going on… things that show instead of tell\"); of this one, \"this is definitely getting better… let's continue in this direction\", then \"go ahead\". The canvas has a list of shots and none of these presses."],
  ["Find it for me", "In the dashed frame of a missing picture, where it is the one shot in its section Scout or Sketch can be sent for: the section's Fill, for it. The storyboard (src/ui/pages/film.ts, decision 70): one card for each picture with what is heard over it beside it. Drawn first and shown to the owner on 24 Dec 2026 after five lists he turned down as a code needing a key (\"it seems very coded… there should be a certain language to describe what's going on… things that show instead of tell\"); of this one, \"this is definitely getting better… let's continue in this direction\", then \"go ahead\". The canvas has a list of shots and none of these presses."],
  ["Check the new pictures", "The way to the walk-through, under the film; the canvas says \"Look through what came back\". The owner, 24 Dec 2026, of the list's words: \"the language you're using is hard to understand\"."],
  ["Find pictures for every shot", "The way to Fill, under the film; the canvas says \"Fill the film\". The owner, 24 Dec 2026: \"even fill them? Like, why them?\"."],
  ["Next line, already recorded", "Over the line after the one that is on, where that one is recorded. The Timeline lens (src/ui/pages/film-timeline.ts, decision 70), the third of the three views drawn for the owner on 24 Dec 2026: \"I know that we started off by saying the timeline gone, but obviously that's something inescapable in a way. And some people are used to that, so they probably want that view\". Beside the player it says the line that is on, large, with the line after it. The canvas has no such panel."],
  ["Record it again", "The press on a recorded line beside the player, to the booth at that line. The Timeline lens (src/ui/pages/film-timeline.ts, decision 70), the third of the three views drawn for the owner on 24 Dec 2026: \"I know that we started off by saying the timeline gone, but obviously that's something inescapable in a way. And some people are used to that, so they probably want that view\". Beside the player it says the line that is on, large, with the line after it. The canvas has no such panel."],
  ["This shot is waiting for its clip", "The shot's page in the order a person needs it (src/ui/pages/film-shot.ts, decision 71): what the shot needs first, how it is made as rows, the film's shots beside it. The canvas draws the shot as a panel of every control; the owner, 24 Dec 2026, shown three drawn ways of it: \"do your research, figure it out. What's the most optimal thing, and do it that way\"."],
  ["This shot has no picture yet", "The shot's page in the order a person needs it (src/ui/pages/film-shot.ts, decision 71): what the shot needs first, how it is made as rows, the film's shots beside it. The canvas draws the shot as a panel of every control; the owner, 24 Dec 2026, shown three drawn ways of it: \"do your research, figure it out. What's the most optimal thing, and do it that way\"."],
  ["Bring it in. Pick a way:", "The shot's page in the order a person needs it (src/ui/pages/film-shot.ts, decision 71): what the shot needs first, how it is made as rows, the film's shots beside it. The canvas draws the shot as a panel of every control; the owner, 24 Dec 2026, shown three drawn ways of it: \"do your research, figure it out. What's the most optimal thing, and do it that way\"."],
  ["Only you can bring this one in.", "The shot's page in the order a person needs it (src/ui/pages/film-shot.ts, decision 71): what the shot needs first, how it is made as rows, the film's shots beside it. The canvas draws the shot as a panel of every control; the owner, 24 Dec 2026, shown three drawn ways of it: \"do your research, figure it out. What's the most optimal thing, and do it that way\"."],
  ["Aldershot finds or draws this one for you.", "The shot's page in the order a person needs it (src/ui/pages/film-shot.ts, decision 71): what the shot needs first, how it is made as rows, the film's shots beside it. The canvas draws the shot as a panel of every control; the owner, 24 Dec 2026, shown three drawn ways of it: \"do your research, figure it out. What's the most optimal thing, and do it that way\"."],
  ["Find pictures", "The shot's page in the order a person needs it (src/ui/pages/film-shot.ts, decision 71): what the shot needs first, how it is made as rows, the film's shots beside it. The canvas draws the shot as a panel of every control; the owner, 24 Dec 2026, shown three drawn ways of it: \"do your research, figure it out. What's the most optimal thing, and do it that way\"."],
  ["Or bring one in yourself:", "The shot's page in the order a person needs it (src/ui/pages/film-shot.ts, decision 71): what the shot needs first, how it is made as rows, the film's shots beside it. The canvas draws the shot as a panel of every control; the owner, 24 Dec 2026, shown three drawn ways of it: \"do your research, figure it out. What's the most optimal thing, and do it that way\"."],
  ["A new picture came back for this shot", "The shot's page in the order a person needs it (src/ui/pages/film-shot.ts, decision 71): what the shot needs first, how it is made as rows, the film's shots beside it. The canvas draws the shot as a panel of every control; the owner, 24 Dec 2026, shown three drawn ways of it: \"do your research, figure it out. What's the most optimal thing, and do it that way\"."],
  ["Nobody has looked at it yet. Keep it or pass on it.", "The shot's page in the order a person needs it (src/ui/pages/film-shot.ts, decision 71): what the shot needs first, how it is made as rows, the film's shots beside it. The canvas draws the shot as a panel of every control; the owner, 24 Dec 2026, shown three drawn ways of it: \"do your research, figure it out. What's the most optimal thing, and do it that way\"."],
  ["Check it", "The shot's page in the order a person needs it (src/ui/pages/film-shot.ts, decision 71): what the shot needs first, how it is made as rows, the film's shots beside it. The canvas draws the shot as a panel of every control; the owner, 24 Dec 2026, shown three drawn ways of it: \"do your research, figure it out. What's the most optimal thing, and do it that way\"."],
  ["This line isn’t recorded yet", "The shot's page in the order a person needs it (src/ui/pages/film-shot.ts, decision 71): what the shot needs first, how it is made as rows, the film's shots beside it. The canvas draws the shot as a panel of every control; the owner, 24 Dec 2026, shown three drawn ways of it: \"do your research, figure it out. What's the most optimal thing, and do it that way\"."],
  ["The picture is in. The line is the last thing this shot needs.", "The shot's page in the order a person needs it (src/ui/pages/film-shot.ts, decision 71): what the shot needs first, how it is made as rows, the film's shots beside it. The canvas draws the shot as a panel of every control; the owner, 24 Dec 2026, shown three drawn ways of it: \"do your research, figure it out. What's the most optimal thing, and do it that way\"."],
  ["Its line isn’t recorded yet either.", "The shot's page in the order a person needs it (src/ui/pages/film-shot.ts, decision 71): what the shot needs first, how it is made as rows, the film's shots beside it. The canvas draws the shot as a panel of every control; the owner, 24 Dec 2026, shown three drawn ways of it: \"do your research, figure it out. What's the most optimal thing, and do it that way\"."],
  ["Record this line", "The shot's page in the order a person needs it (src/ui/pages/film-shot.ts, decision 71): what the shot needs first, how it is made as rows, the film's shots beside it. The canvas draws the shot as a panel of every control; the owner, 24 Dec 2026, shown three drawn ways of it: \"do your research, figure it out. What's the most optimal thing, and do it that way\"."],
  ["This shot has everything it needs", "The shot's page in the order a person needs it (src/ui/pages/film-shot.ts, decision 71): what the shot needs first, how it is made as rows, the film's shots beside it. The canvas draws the shot as a panel of every control; the owner, 24 Dec 2026, shown three drawn ways of it: \"do your research, figure it out. What's the most optimal thing, and do it that way\"."],
  ["Anything about how it’s made can still be changed below.", "The shot's page in the order a person needs it (src/ui/pages/film-shot.ts, decision 71): what the shot needs first, how it is made as rows, the film's shots beside it. The canvas draws the shot as a panel of every control; the owner, 24 Dec 2026, shown three drawn ways of it: \"do your research, figure it out. What's the most optimal thing, and do it that way\"."],
  ["Have it made", "The shot's page in the order a person needs it (src/ui/pages/film-shot.ts, decision 71): what the shot needs first, how it is made as rows, the film's shots beside it. The canvas draws the shot as a panel of every control; the owner, 24 Dec 2026, shown three drawn ways of it: \"do your research, figure it out. What's the most optimal thing, and do it that way\"."],
  ["A picture made for this shot.", "The shot's page in the order a person needs it (src/ui/pages/film-shot.ts, decision 71): what the shot needs first, how it is made as rows, the film's shots beside it. The canvas draws the shot as a panel of every control; the owner, 24 Dec 2026, shown three drawn ways of it: \"do your research, figure it out. What's the most optimal thing, and do it that way\"."],
  ["Upload it", "The shot's page in the order a person needs it (src/ui/pages/film-shot.ts, decision 71): what the shot needs first, how it is made as rows, the film's shots beside it. The canvas draws the shot as a panel of every control; the owner, 24 Dec 2026, shown three drawn ways of it: \"do your research, figure it out. What's the most optimal thing, and do it that way\"."],
  ["A video or photo you’re allowed to use.", "The shot's page in the order a person needs it (src/ui/pages/film-shot.ts, decision 71): what the shot needs first, how it is made as rows, the film's shots beside it. The canvas draws the shot as a panel of every control; the owner, 24 Dec 2026, shown three drawn ways of it: \"do your research, figure it out. What's the most optimal thing, and do it that way\"."],
  ["Pictures and film that are free to use.", "The shot's page in the order a person needs it (src/ui/pages/film-shot.ts, decision 71): what the shot needs first, how it is made as rows, the film's shots beside it. The canvas draws the shot as a panel of every control; the owner, 24 Dec 2026, shown three drawn ways of it: \"do your research, figure it out. What's the most optimal thing, and do it that way\"."],
  ["Claude searches the web, on your key.", "The shot's page in the order a person needs it (src/ui/pages/film-shot.ts, decision 71): what the shot needs first, how it is made as rows, the film's shots beside it. The canvas draws the shot as a panel of every control; the owner, 24 Dec 2026, shown three drawn ways of it: \"do your research, figure it out. What's the most optimal thing, and do it that way\"."],
  ["Paste a link", "The shot's page in the order a person needs it (src/ui/pages/film-shot.ts, decision 71): what the shot needs first, how it is made as rows, the film's shots beside it. The canvas draws the shot as a panel of every control; the owner, 24 Dec 2026, shown three drawn ways of it: \"do your research, figure it out. What's the most optimal thing, and do it that way\"."],
  ["It plays from where it lives.", "The shot's page in the order a person needs it (src/ui/pages/film-shot.ts, decision 71): what the shot needs first, how it is made as rows, the film's shots beside it. The canvas draws the shot as a panel of every control; the owner, 24 Dec 2026, shown three drawn ways of it: \"do your research, figure it out. What's the most optimal thing, and do it that way\"."],
  ["How this shot is made", "The shot's page in the order a person needs it (src/ui/pages/film-shot.ts, decision 71): what the shot needs first, how it is made as rows, the film's shots beside it. The canvas draws the shot as a panel of every control; the owner, 24 Dec 2026, shown three drawn ways of it: \"do your research, figure it out. What's the most optimal thing, and do it that way\"."],
  ["Picture", "The shot's page in the order a person needs it (src/ui/pages/film-shot.ts, decision 71): what the shot needs first, how it is made as rows, the film's shots beside it. The canvas draws the shot as a panel of every control; the owner, 24 Dec 2026, shown three drawn ways of it: \"do your research, figure it out. What's the most optimal thing, and do it that way\"."],
  ["Words", "The shot's page in the order a person needs it (src/ui/pages/film-shot.ts, decision 71): what the shot needs first, how it is made as rows, the film's shots beside it. The canvas draws the shot as a panel of every control; the owner, 24 Dec 2026, shown three drawn ways of it: \"do your research, figure it out. What's the most optimal thing, and do it that way\"."],
  ["Sound", "The shot's page in the order a person needs it (src/ui/pages/film-shot.ts, decision 71): what the shot needs first, how it is made as rows, the film's shots beside it. The canvas draws the shot as a panel of every control; the owner, 24 Dec 2026, shown three drawn ways of it: \"do your research, figure it out. What's the most optimal thing, and do it that way\"."],
  ["Text on screen", "The shot's page in the order a person needs it (src/ui/pages/film-shot.ts, decision 71): what the shot needs first, how it is made as rows, the film's shots beside it. The canvas draws the shot as a panel of every control; the owner, 24 Dec 2026, shown three drawn ways of it: \"do your research, figure it out. What's the most optimal thing, and do it that way\"."],
  ["Voiceover, not recorded yet", "The shot's page in the order a person needs it (src/ui/pages/film-shot.ts, decision 71): what the shot needs first, how it is made as rows, the film's shots beside it. The canvas draws the shot as a panel of every control; the owner, 24 Dec 2026, shown three drawn ways of it: \"do your research, figure it out. What's the most optimal thing, and do it that way\"."],
  ["Voiceover, recorded", "The shot's page in the order a person needs it (src/ui/pages/film-shot.ts, decision 71): what the shot needs first, how it is made as rows, the film's shots beside it. The canvas draws the shot as a panel of every control; the owner, 24 Dec 2026, shown three drawn ways of it: \"do your research, figure it out. What's the most optimal thing, and do it that way\"."],
  ["In their words", "The shot's page in the order a person needs it (src/ui/pages/film-shot.ts, decision 71): what the shot needs first, how it is made as rows, the film's shots beside it. The canvas draws the shot as a panel of every control; the owner, 24 Dec 2026, shown three drawn ways of it: \"do your research, figure it out. What's the most optimal thing, and do it that way\"."],
  ["How it’s told", "The shot's page in the order a person needs it (src/ui/pages/film-shot.ts, decision 71): what the shot needs first, how it is made as rows, the film's shots beside it. The canvas draws the shot as a panel of every control; the owner, 24 Dec 2026, shown three drawn ways of it: \"do your research, figure it out. What's the most optimal thing, and do it that way\"."],
  ["Camera", "The shot's page in the order a person needs it (src/ui/pages/film-shot.ts, decision 71): what the shot needs first, how it is made as rows, the film's shots beside it. The canvas draws the shot as a panel of every control; the owner, 24 Dec 2026, shown three drawn ways of it: \"do your research, figure it out. What's the most optimal thing, and do it that way\"."],
  ["The words of this line weren't found in the clip's sound, so it plays the times it was given. If the line isn't word for word what is said, put it right in the script and it is looked for again.", "Where a clip somebody is heard in is cut (src/clip-words.ts, decision 107): the owner, 27 Dec 2026, of a clip that ran on into the next thing said. Not in the prototype."],
  ["Find the best of their face", "The best of somebody's face (src/face-best.ts, decision 161): the button, what it does, and how it went. From the owner, 29 Dec 2026: \"continuing on the list of upgrades and visual professional editing possibilities\". The prototype never chooses which moment of a clip plays."],
  ["Start them where they were", "The best of somebody's face (src/face-best.ts, decision 161): the button, what it does, and how it went. From the owner, 29 Dec 2026: \"continuing on the list of upgrades and visual professional editing possibilities\". The prototype never chooses which moment of a clip plays."],
  ["Try the next best", "The best of somebody's face (src/face-best.ts, decision 161): the button, what it does, and how it went. From the owner, 29 Dec 2026: \"continuing on the list of upgrades and visual professional editing possibilities\". The prototype never chooses which moment of a clip plays."],
  ["Starts each clip where they face you with their eyes open, instead of on a blink.", "The best of somebody's face (src/face-best.ts, decision 161): the button, what it does, and how it went. From the owner, 29 Dec 2026: \"continuing on the list of upgrades and visual professional editing possibilities\". The prototype never chooses which moment of a clip plays."],
  ["They start where they face you with their eyes open.", "The best of somebody's face (src/face-best.ts, decision 161): the button, what it does, and how it went. From the owner, 29 Dec 2026: \"continuing on the list of upgrades and visual professional editing possibilities\". The prototype never chooses which moment of a clip plays."],
  ["It starts where they face you with their eyes open.", "The best of somebody's face (src/face-best.ts, decision 161): the button, what it does, and how it went. From the owner, 29 Dec 2026: \"continuing on the list of upgrades and visual professional editing possibilities\". The prototype never chooses which moment of a clip plays."],
  ["Their best moments are being looked for, and this page shows them the next time you open it.", "The best of somebody's face (src/face-best.ts, decision 161): the button, what it does, and how it went. From the owner, 29 Dec 2026: \"continuing on the list of upgrades and visual professional editing possibilities\". The prototype never chooses which moment of a clip plays."],
  ["Its clips on the best of their face", "The best of somebody's face (src/face-best.ts, decision 161): the button, what it does, and how it went. From the owner, 29 Dec 2026: \"continuing on the list of upgrades and visual professional editing possibilities\". The prototype never chooses which moment of a clip plays."],
  ["Its clips where they were told to start", "The best of somebody's face (src/face-best.ts, decision 161): the button, what it does, and how it went. From the owner, 29 Dec 2026: \"continuing on the list of upgrades and visual professional editing possibilities\". The prototype never chooses which moment of a clip plays."],
  ["Lock their face", "Face Lock on a shot's clips (src/face-lock.ts, decision 114): the button, what it does, and how it went. From the owner, 27 Dec 2026: \"let's start at the top. Let's start with this. Face lock layer\". The prototype has no faces held across a cut."],
  ["Turn Face Lock off", "Face Lock on a shot's clips (src/face-lock.ts, decision 114): the button, what it does, and how it went. From the owner, 27 Dec 2026: \"let's start at the top. Let's start with this. Face lock layer\". The prototype has no faces held across a cut."],
  ["Keeps their eyes on one point while they move. Do it on two shots in a row and the next face lands on the same point.", "Face Lock on a shot's clips (src/face-lock.ts, decision 114): the button, what it does, and how it went. From the owner, 27 Dec 2026: \"let's start at the top. Let's start with this. Face lock layer\". The prototype has no faces held across a cut."],
  ["Face Lock is on. Their eyes stay on one point, and the next face marked for it lands on the same one.", "Face Lock on a shot's clips (src/face-lock.ts, decision 114): the button, what it does, and how it went. From the owner, 27 Dec 2026: \"let's start at the top. Let's start with this. Face lock layer\". The prototype has no faces held across a cut."],
  ["Face Lock is on. Their face is being found, and this page shows it the next time you open it.", "Face Lock on a shot's clips (src/face-lock.ts, decision 114): the button, what it does, and how it went. From the owner, 27 Dec 2026: \"let's start at the top. Let's start with this. Face lock layer\". The prototype has no faces held across a cut."],
  ["Face Lock is on, but no face was found in this part of the clip, so it plays as it was shot.", "Face Lock on a shot's clips (src/face-lock.ts, decision 114): the button, what it does, and how it went. From the owner, 27 Dec 2026: \"let's start at the top. Let's start with this. Face lock layer\". The prototype has no faces held across a cut."],
  ["Face Lock is on, but their face is turned away or hidden for too much of this clip to hold it, so it plays as it was shot.", "Face Lock on a shot's clips (src/face-lock.ts, decision 114): the button, what it does, and how it went. From the owner, 27 Dec 2026: \"let's start at the top. Let's start with this. Face lock layer\". The prototype has no faces held across a cut."],
  ["Face Lock is on, but this clip cuts to something else while it is on, so it plays as it was shot. Change its times to stay in one shot.", "Face Lock on a shot's clips (src/face-lock.ts, decision 114): the button, what it does, and how it went. From the owner, 27 Dec 2026: \"let's start at the top. Let's start with this. Face lock layer\". The prototype has no faces held across a cut."],
  ["Face Lock is on, but matching the others would blow this clip up until it was soft, so it plays as it was shot.", "Face Lock on a shot's clips (src/face-lock.ts, decision 114): the button, what it does, and how it went. From the owner, 27 Dec 2026: \"let's start at the top. Let's start with this. Face lock layer\". The prototype has no faces held across a cut."],
  ["Face Lock on", "Face Lock on a shot's clips (src/face-lock.ts, decision 114): the button, what it does, and how it went. From the owner, 27 Dec 2026: \"let's start at the top. Let's start with this. Face lock layer\". The prototype has no faces held across a cut."],
  ["Face Lock off", "Face Lock on a shot's clips (src/face-lock.ts, decision 114): the button, what it does, and how it went. From the owner, 27 Dec 2026: \"let's start at the top. Let's start with this. Face lock layer\". The prototype has no faces held across a cut."],
  ["Everything it can do", "Everything it can do, at /manual/all (src/guide.ts, decision 115). The owner, 27 Dec 2026: \"we should have some sort of manual or something that mcps can read (and users) that go through all this stuff all the capabilities\". The canvas has only the Manual itself."],
  ["Each thing Aldershot can do, what it's for, and what to write or press. Copy an example into a script and change it.", "Everything it can do, at /manual/all (src/guide.ts, decision 115). The owner, 27 Dec 2026: \"we should have some sort of manual or something that mcps can read (and users) that go through all this stuff all the capabilities\". The canvas has only the Manual itself."],
  ["A chat connected to your account can read all of this, and use it. Ask it what a film could do with.", "Everything it can do, at /manual/all (src/guide.ts, decision 115). The owner, 27 Dec 2026: \"we should have some sort of manual or something that mcps can read (and users) that go through all this stuff all the capabilities\". The canvas has only the Manual itself."],
  ["Find something: faces, music, title…", "Everything it can do, at /manual/all (src/guide.ts, decision 115). The owner, 27 Dec 2026: \"we should have some sort of manual or something that mcps can read (and users) that go through all this stuff all the capabilities\". The canvas has only the Manual itself."],
  ["Nothing here is called that. It may be something Aldershot can't do yet.", "Everything it can do, at /manual/all (src/guide.ts, decision 115). The owner, 27 Dec 2026: \"we should have some sort of manual or something that mcps can read (and users) that go through all this stuff all the capabilities\". The canvas has only the Manual itself."],
  ["When", "Everything it can do, at /manual/all (src/guide.ts, decision 115). The owner, 27 Dec 2026: \"we should have some sort of manual or something that mcps can read (and users) that go through all this stuff all the capabilities\". The canvas has only the Manual itself."],
  ["Where", "Everything it can do, at /manual/all (src/guide.ts, decision 115). The owner, 27 Dec 2026: \"we should have some sort of manual or something that mcps can read (and users) that go through all this stuff all the capabilities\". The canvas has only the Manual itself."],
  ["Make it a cut-in", "A line cut in to answer what was just said (decision 116). The owner, 27 Dec 2026: \"a lot of these youtubers use this kind of editing … play the clip sort of reacting in with what they are saying\". Not in the prototype."],
  ["Play it as a plain clip", "A line cut in to answer what was just said (decision 116). The owner, 27 Dec 2026: \"a lot of these youtubers use this kind of editing … play the clip sort of reacting in with what they are saying\". Not in the prototype."],
  ["It answers the line before it: in on the last word with the music out, and straight back to you.", "A line cut in to answer what was just said (decision 116). The owner, 27 Dec 2026: \"a lot of these youtubers use this kind of editing … play the clip sort of reacting in with what they are saying\". Not in the prototype."],
  ["On your shelf", "The shelf (src/shelf.ts, decision 118). The owner, 27 Dec 2026: \"once you do it, you could maybe save those as assets (essentially clips) that could be reused in later projects\". Not in the prototype."],
  ["Clips and moves you kept. Use one in any film by writing its name, or from a shot's page.", "The shelf (src/shelf.ts, decision 118). The owner, 27 Dec 2026: \"once you do it, you could maybe save those as assets (essentially clips) that could be reused in later projects\". Not in the prototype."],
  ["Take it off", "The shelf (src/shelf.ts, decision 118). The owner, 27 Dec 2026: \"once you do it, you could maybe save those as assets (essentially clips) that could be reused in later projects\". Not in the prototype."],
  ["Rename", "The shelf (src/shelf.ts, decision 118). The owner, 27 Dec 2026: \"once you do it, you could maybe save those as assets (essentially clips) that could be reused in later projects\". Not in the prototype."],
  ["Keep this on your shelf, with everything done to it, to use in any film. Give it a name.", "The shelf (src/shelf.ts, decision 118). The owner, 27 Dec 2026: \"once you do it, you could maybe save those as assets (essentially clips) that could be reused in later projects\". Not in the prototype."],
  ["Kept. It's on your shelf in Footage.", "The shelf (src/shelf.ts, decision 118). The owner, 27 Dec 2026: \"once you do it, you could maybe save those as assets (essentially clips) that could be reused in later projects\". Not in the prototype."],
  ["Use something from your shelf", "The shelf (src/shelf.ts, decision 118). The owner, 27 Dec 2026: \"once you do it, you could maybe save those as assets (essentially clips) that could be reused in later projects\". Not in the prototype."],
  ["Use it here", "The shelf (src/shelf.ts, decision 118). The owner, 27 Dec 2026: \"once you do it, you could maybe save those as assets (essentially clips) that could be reused in later projects\". Not in the prototype."],
  ["Put them side by side", "Clips under one line on at the same time (decision 119), from the owner's list of moves of 27 Dec 2026. Not in the prototype."],
  ["Show them one after another", "Clips under one line on at the same time (decision 119), from the owner's list of moves of 27 Dec 2026. Not in the prototype."],
  ["Clips, side by side", "Clips under one line on at the same time (decision 119), from the owner's list of moves of 27 Dec 2026. Not in the prototype."],
  ["Its clips side by side", "Clips under one line on at the same time (decision 119), from the owner's list of moves of 27 Dec 2026. Not in the prototype."],
  ["Its clips one after another", "Clips under one line on at the same time (decision 119), from the owner's list of moves of 27 Dec 2026. Not in the prototype."],
  ["Over the picture", "Over a shot's picture (src/film-over.ts, decisions 120 to 124), from the research the owner brought on the night of 27 Dec 2026. Not in the prototype."],
  ["Words on the screen", "Over a shot's picture (src/film-over.ts, decisions 120 to 124), from the research the owner brought on the night of 27 Dec 2026. Not in the prototype."],
  ["A few of your own, over whatever is playing. Say which word they come up on, or leave it empty to have them from the start.", "Over a shot's picture (src/film-over.ts, decisions 120 to 124), from the research the owner brought on the night of 27 Dec 2026. Not in the prototype."],
  ["Put it on the screen", "Over a shot's picture (src/film-over.ts, decisions 120 to 124), from the research the owner brought on the night of 27 Dec 2026. Not in the prototype."],
  ["Closer on a word", "Over a shot's picture (src/film-over.ts, decisions 120 to 124), from the research the owner brought on the night of 27 Dec 2026. Not in the prototype."],
  ["The picture jumps in on that word and stays there until the next cut.", "Over a shot's picture (src/film-over.ts, decisions 120 to 124), from the research the owner brought on the night of 27 Dec 2026. Not in the prototype."],
  ["Jump in on it", "Over a shot's picture (src/film-over.ts, decisions 120 to 124), from the research the owner brought on the night of 27 Dec 2026. Not in the prototype."],
  ["Make it the music", "The rant becomes the music (decision 259), from the owner's list, 1 Jan 2027."],
  ["Don't make it the music", "The rant becomes the music (decision 259), from the owner's list, 1 Jan 2027."],
  ["A beat is made out of their own sounds, at the speed they talk. It starts while they are still going, carries on low under the next lines, and stops dead at the end of the section or before a line with the sound out.", "The rant becomes the music (decision 259), from the owner's list, 1 Jan 2027."],
  ["It's being made. It takes a few seconds.", "The rant becomes the music (decision 259), from the owner's list, 1 Jan 2027."],
  ["There isn't enough of them talking here to make a beat from.", "The rant becomes the music (decision 259), from the owner's list, 1 Jan 2027."],
  ["Open the file on them", "Everything on one person (decision 260), from the owner's list, 1 Jan 2027."],
  ["What they've said", "Everything on one person (decision 260), from the owner's list, 1 Jan 2027."],
  ["Every clip of theirs that's heard in your projects, and every quote you've saved, by the day its video went up. Tick some to start a video from them.", "Everything on one person (decision 260), from the owner's list, 1 Jan 2027."],
  ["No clip of theirs is heard in a project yet, and no quote of theirs is saved.", "Everything on one person (decision 260), from the owner's list, 1 Jan 2027."],
  ["Search everything they've said", "Everything on one person (decision 260), from the owner's list, 1 Jan 2027."],
  ["Search", "Everything on one person (decision 260), from the owner's list, 1 Jan 2027."],
  ["Looking…", "Everything on one person (decision 260), from the owner's list, 1 Jan 2027."],
  ["That isn't said in any of them whose words have been read.", "Everything on one person (decision 260), from the owner's list, 1 Jan 2027."],
  ["Start a video with these", "Everything on one person (decision 260), from the owner's list, 1 Jan 2027."],
  ["Save to a project", "Everything on one person (decision 260), from the owner's list, 1 Jan 2027."],
  ["Tick a quote first.", "Everything on one person (decision 260), from the owner's list, 1 Jan 2027."],
  ["They're saved there.", "Everything on one person (decision 260), from the owner's list, 1 Jan 2027."],
  ["Those quotes have no video to play them from.", "Everything on one person (decision 260), from the owner's list, 1 Jan 2027."],
  ["Facts and notes", "Everything on one person (decision 260), from the owner's list, 1 Jan 2027."],
  ["Add a fact", "Everything on one person (decision 260), from the owner's list, 1 Jan 2027."],
  ["What happened, or what's true", "Everything on one person (decision 260), from the owner's list, 1 Jan 2027."],
  ["When, like 2014 or 2014-06-02", "Everything on one person (decision 260), from the owner's list, 1 Jan 2027."],
  ["A link to where it's from", "Everything on one person (decision 260), from the owner's list, 1 Jan 2027."],
  ["Nothing yet. A fact you add here is there for every video about them.", "Everything on one person (decision 260), from the owner's list, 1 Jan 2027."],
  ["What you've said about them", "Everything on one person (decision 260), from the owner's list, 1 Jan 2027."],
  ["Your own lines that name them, so you don't say it twice or disagree with yourself.", "Everything on one person (decision 260), from the owner's list, 1 Jan 2027."],
  ["No line of yours names them yet.", "Everything on one person (decision 260), from the owner's list, 1 Jan 2027."],
  ["Their videos", "Everything on one person (decision 260), from the owner's list, 1 Jan 2027."],
  ["No date", "Everything on one person (decision 260), from the owner's list, 1 Jan 2027."],
  ["Find it by what's seen", "Find it by what's seen (decision 262), from the owner's list, 1 Jan 2027."],
  ["Say what's in the picture, like somebody laughing or holding up a card. It looks at the clips and photos in your projects and at your own videos.", "Find it by what's seen (decision 262), from the owner's list, 1 Jan 2027."],
  ["What you're looking for", "Find it by what's seen (decision 262), from the owner's list, 1 Jan 2027."],
  ["Look", "Find it by what's seen (decision 262), from the owner's list, 1 Jan 2027."],
  ["Nothing looks like that.", "Find it by what's seen (decision 262), from the owner's list, 1 Jan 2027."],
  ["Nothing looks like that in what's been looked at so far.", "Find it by what's seen (decision 262), from the owner's list, 1 Jan 2027."],
  ["That couldn't be looked for just now. Try again in a minute.", "Find it by what's seen (decision 262), from the owner's list, 1 Jan 2027."],
  ["There's nothing here to look at yet. It needs clips in a project, or a video of yours.", "Find it by what's seen (decision 262), from the owner's list, 1 Jan 2027."],
  ["A video you've only kept the link of isn't here to be looked at.", "Find it by what's seen (decision 262), from the owner's list, 1 Jan 2027."],
  ["Play from here", "Find it by what's seen (decision 262), from the owner's list, 1 Jan 2027."],
  ["Open the video", "Find it by what's seen (decision 262), from the owner's list, 1 Jan 2027."],
  ["Your footage has to be looked at once before it can be searched this way. It happens by itself from your first search, and it costs nothing.", "Find it by what's seen (decision 262), from the owner's list, 1 Jan 2027."],
  ["How you read it", "How you read it (decision 261), from the owner's list, 1 Jan 2027."],
  ["Each line you recorded, against how you usually read in this video. These are the ones that stand out. That can be right for the line, so nothing here has to be done.", "How you read it (decision 261), from the owner's list, 1 Jan 2027."],
  ["There aren't enough lines recorded yet to know how you usually read. It takes six.", "How you read it (decision 261), from the owner's list, 1 Jan 2027."],
  ["None of your lines stands out from the rest.", "How you read it (decision 261), from the owner's list, 1 Jan 2027."],
  ["Still listening to some of them. This fills in by itself.", "How you read it (decision 261), from the owner's list, 1 Jan 2027."],
  ["Play it", "How you read it (decision 261), from the owner's list, 1 Jan 2027."],
  ["Lines you've read more than once", "How you read it (decision 261), from the owner's list, 1 Jan 2027."],
  ["The newest is the one in the video.", "How you read it (decision 261), from the owner's list, 1 Jan 2027."],
  ["Take", "How you read it (decision 261), from the owner's list, 1 Jan 2027."],
  ["Back to Style", "How you read it (decision 261), from the owner's list, 1 Jan 2027."],
  ["Look in the picture", "Find it by what's seen (decision 262), from the owner's list, 1 Jan 2027."],
  ["Long shots", "Find it by what's seen (decision 262), from the owner's list, 1 Jan 2027."],
  ["Thumbnail and title", "The thumbnail and the title (decision 265), from the owner's list, 1 Jan 2027."],
  ["Back to the export", "The thumbnail and the title (decision 265), from the owner's list, 1 Jan 2027."],
  ["Every picture here is a real frame of this video. Drag it to move it.", "The thumbnail and the title (decision 265), from the owner's list, 1 Jan 2027."],
  ["There's no clip or photo in this video yet to take a frame from.", "The thumbnail and the title (decision 265), from the owner's list, 1 Jan 2027."],
  ["Words on it", "The thumbnail and the title (decision 265), from the owner's list, 1 Jan 2027."],
  ["Left", "The thumbnail and the title (decision 265), from the owner's list, 1 Jan 2027."],
  ["Right", "The thumbnail and the title (decision 265), from the owner's list, 1 Jan 2027."],
  ["Bottom", "The thumbnail and the title (decision 265), from the owner's list, 1 Jan 2027."],
  ["Size of the words", "The thumbnail and the title (decision 265), from the owner's list, 1 Jan 2027."],
  ["On a white block", "The thumbnail and the title (decision 265), from the owner's list, 1 Jan 2027."],
  ["Darker", "The thumbnail and the title (decision 265), from the owner's list, 1 Jan 2027."],
  ["Two pictures side by side", "The thumbnail and the title (decision 265), from the owner's list, 1 Jan 2027."],
  ["The next one you press goes on the right.", "The thumbnail and the title (decision 265), from the owner's list, 1 Jan 2027."],
  ["Save the picture", "The thumbnail and the title (decision 265), from the owner's list, 1 Jan 2027."],
  ["On a phone", "The thumbnail and the title (decision 265), from the owner's list, 1 Jan 2027."],
  ["Title", "The thumbnail and the title (decision 265), from the owner's list, 1 Jan 2027."],
  ["Lines of yours that could be one", "The thumbnail and the title (decision 265), from the owner's list, 1 Jan 2027."],
  ["Look for faces and hands worth using", "The thumbnail and the title (decision 265), from the owner's list, 1 Jan 2027."],
  ["Your footage is being looked at. Come back in a few minutes for the best of it.", "The thumbnail and the title (decision 265), from the owner's list, 1 Jan 2027."],
  ["Frames", "The thumbnail and the title (decision 265), from the owner's list, 1 Jan 2027."],
  ["Where people leave", "Where people leave (decision 264), from the owner's list, 1 Jan 2027."],
  ["Slow places", "Where people leave (decision 264), from the owner's list, 1 Jan 2027."],
  ["These are counted from the video. Slow can be right: a long look at somebody can be the best thing in it.", "Where people leave (decision 264), from the owner's list, 1 Jan 2027."],
  ["Nothing in it stands out as slow.", "Where people leave (decision 264), from the owner's list, 1 Jan 2027."],
  ["Where they left", "Where people leave (decision 264), from the owner's list, 1 Jan 2027."],
  ["Once it's on YouTube", "Where people leave (decision 264), from the owner's list, 1 Jan 2027."],
  ["YouTube Studio has how many people were still watching at each point. Give it here and it's laid on your shots.", "Where people leave (decision 264), from the owner's list, 1 Jan 2027."],
  ["In YouTube Studio, open the video, then Analytics, then See more.", "Where people leave (decision 264), from the owner's list, 1 Jan 2027."],
  ["Choose the Audience retention report, press the download arrow, and choose the .csv file.", "Where people leave (decision 264), from the owner's list, 1 Jan 2027."],
  ["Choose that file here, or open it and paste what's in it.", "Where people leave (decision 264), from the owner's list, 1 Jan 2027."],
  ["Choose the file", "Where people leave (decision 264), from the owner's list, 1 Jan 2027."],
  ["Or paste it", "Where people leave (decision 264), from the owner's list, 1 Jan 2027."],
  ["Lay it on the video", "Where people leave (decision 264), from the owner's list, 1 Jan 2027."],
  ["That doesn't have how many were watching at each point. It needs the Audience retention table, with a column for the position and one for the retention.", "Where people leave (decision 264), from the owner's list, 1 Jan 2027."],
  ["No one place lost people much faster than the rest.", "Where people leave (decision 264), from the owner's list, 1 Jan 2027."],
  ["Watched again", "Where people leave (decision 264), from the owner's list, 1 Jan 2027."],
  ["Give newer numbers", "Where people leave (decision 264), from the owner's list, 1 Jan 2027."],
  ["Take the numbers off", "Where people leave (decision 264), from the owner's list, 1 Jan 2027."],
  ["This is the video as it was when you gave the numbers.", "Where people leave (decision 264), from the owner's list, 1 Jan 2027."],
  ["Old clips look their age", "Old clips look their age (decision 263), from the owner's list, 1 Jan 2027."],
  ["A clip from 2008 plays small and nearly square in the middle of the screen, the way it was watched. One from 2013 is wider and bigger, and from 2016 on a clip fills it. It goes by the day each video went up, so a clip whose day isn't known fills the screen. Off by default.", "Old clips look their age (decision 263), from the owner's list, 1 Jan 2027."],
  ["Talk back to it", "Talk back to it (decision 266), from the owner's list, 1 Jan 2027."],
  ["Play the clip. When you've got something to say, press the button or the space bar: it stops, and you're being recorded. Press it again and the clip goes on. Each thing you say becomes a line of yours, right there in the clip.", "Talk back to it (decision 266), from the owner's list, 1 Jan 2027."],
  ["Say something", "Talk back to it (decision 266), from the owner's list, 1 Jan 2027."],
  ["Done, go on", "Talk back to it (decision 266), from the owner's list, 1 Jan 2027."],
  ["Put it in the video", "Talk back to it (decision 266), from the owner's list, 1 Jan 2027."],
  ["You haven't said anything yet.", "Talk back to it (decision 266), from the owner's list, 1 Jan 2027."],
  ["That's the end of the clip. You can still say something.", "Talk back to it (decision 266), from the owner's list, 1 Jan 2027."],
  ["Sending it. Stay on this page until it's there.", "Talk back to it (decision 266), from the owner's list, 1 Jan 2027."],
  ["Aldershot can't reach your microphone. Allow it for this page in the browser, and press it again.", "Talk back to it (decision 266), from the owner's list, 1 Jan 2027."],
  ["It didn't send. It's still here: press it again.", "Talk back to it (decision 266), from the owner's list, 1 Jan 2027."],
  ["Listening to what you said and putting it in. This takes about a minute, and you can leave the page.", "Talk back to it (decision 266), from the owner's list, 1 Jan 2027."],
  ["It's in the video.", "Talk back to it (decision 266), from the owner's list, 1 Jan 2027."],
  ["These are the words that were heard. Change any of them in the video, like any line.", "Talk back to it (decision 266), from the owner's list, 1 Jan 2027."],
  ["Nothing could be heard at some of your stops, so those were left out.", "Talk back to it (decision 266), from the owner's list, 1 Jan 2027."],
  ["Back to the shot", "Talk back to it (decision 266), from the owner's list, 1 Jan 2027."],
  ["The words of this clip haven't been found yet, so what you say goes after it and not inside it.", "Talk back to it (decision 266), from the owner's list, 1 Jan 2027."],
  ["Everything this does is one change, and it can be undone on the video's page.", "Talk back to it (decision 266), from the owner's list, 1 Jan 2027."],
  ["Play this clip and answer it out loud. Each thing you say becomes a line of yours, in your voice, right there in the clip.", "Talk back to it (decision 266), from the owner's list, 1 Jan 2027."],
  ["Pull the room away", "The room pulled away behind somebody (src/film-cutout.ts, decision 267), from the list of upgrades the owner asked for on 1 Jan 2027. Not in the prototype."],
  ["The room pulls away behind them", "The room pulled away behind somebody (src/film-cutout.ts, decision 267), from the list of upgrades the owner asked for on 1 Jan 2027. Not in the prototype."],
  ["A line drawn round whoever is in the clip, or they come forward while the rest goes dark and soft, or the room behind them pulls away while they stay the size they are. It moves as they do.", "The room pulled away behind somebody (src/film-cutout.ts, decision 267), from the list of upgrades the owner asked for on 1 Jan 2027. Not in the prototype."],
  ["They move about too much for the room to pull away: you'd see them twice. It works on somebody facing the camera and sitting still.", "The room pulled away behind somebody (src/film-cutout.ts, decision 267), from the list of upgrades the owner asked for on 1 Jan 2027. Not in the prototype."],
  ["Stories they tell", "One story, every time it was told (src/story.ts, decision 268), from the list of upgrades the owner asked for on 1 Jan 2027. Not in the prototype."],
  ["A story somebody has told more than once. Give it a name and a few words that come up when they tell it, and every telling is laid out by date, with the numbers that change.", "One story, every time it was told (src/story.ts, decision 268), from the list of upgrades the owner asked for on 1 Jan 2027. Not in the prototype."],
  ["The story, like “The day the shop burned”", "One story, every time it was told (src/story.ts, decision 268), from the list of upgrades the owner asked for on 1 Jan 2027. Not in the prototype."],
  ["Words that come up in it, like fire, insurance, landlord", "One story, every time it was told (src/story.ts, decision 268), from the list of upgrades the owner asked for on 1 Jan 2027. Not in the prototype."],
  ["Find every telling", "One story, every time it was told (src/story.ts, decision 268), from the list of upgrades the owner asked for on 1 Jan 2027. Not in the prototype."],
  ["What changes", "One story, every time it was told (src/story.ts, decision 268), from the list of upgrades the owner asked for on 1 Jan 2027. Not in the prototype."],
  ["The same thing, with a different number. Listen to both before you call it a change: it can be about two different things, and captions mishear.", "One story, every time it was told (src/story.ts, decision 268), from the list of upgrades the owner asked for on 1 Jan 2027. Not in the prototype."],
  ["No number in it changes, as far as the captions have it.", "One story, every time it was told (src/story.ts, decision 268), from the list of upgrades the owner asked for on 1 Jan 2027. Not in the prototype."],
  ["Every telling", "One story, every time it was told (src/story.ts, decision 268), from the list of upgrades the owner asked for on 1 Jan 2027. Not in the prototype."],
  ["It isn't found in any of their videos whose words have been read. Try other words for it.", "One story, every time it was told (src/story.ts, decision 268), from the list of upgrades the owner asked for on 1 Jan 2027. Not in the prototype."],
  ["No date", "One story, every time it was told (src/story.ts, decision 268), from the list of upgrades the owner asked for on 1 Jan 2027. Not in the prototype."],
  ["Found by these words", "One story, every time it was told (src/story.ts, decision 268), from the list of upgrades the owner asked for on 1 Jan 2027. Not in the prototype."],
  ["Look again", "One story, every time it was told (src/story.ts, decision 268), from the list of upgrades the owner asked for on 1 Jan 2027. Not in the prototype."],
  ["A telling has at least two of these in it, close together.", "One story, every time it was told (src/story.ts, decision 268), from the list of upgrades the owner asked for on 1 Jan 2027. Not in the prototype."],
  ["Take this story off the file", "One story, every time it was told (src/story.ts, decision 268), from the list of upgrades the owner asked for on 1 Jan 2027. Not in the prototype."],
  ["Not this story", "One story, every time it was told (src/story.ts, decision 268), from the list of upgrades the owner asked for on 1 Jan 2027. Not in the prototype."],
  ["Put them back", "One story, every time it was told (src/story.ts, decision 268), from the list of upgrades the owner asked for on 1 Jan 2027. Not in the prototype."],
  ["Start a video with these", "One story, every time it was told (src/story.ts, decision 268), from the list of upgrades the owner asked for on 1 Jan 2027. Not in the prototype."],
  ["Tick a telling first.", "One story, every time it was told (src/story.ts, decision 268), from the list of upgrades the owner asked for on 1 Jan 2027. Not in the prototype."],
  ["Those have no video to play them from.", "One story, every time it was told (src/story.ts, decision 268), from the list of upgrades the owner asked for on 1 Jan 2027. Not in the prototype."],
  ["Play it", "One story, every time it was told (src/story.ts, decision 268), from the list of upgrades the owner asked for on 1 Jan 2027. Not in the prototype."],
  ["New from them", "Their channels, watched (src/channel-watch.ts, decision 269), from the list of upgrades the owner asked for on 1 Jan 2027. Not in the prototype."],
  ["Their channels", "Their channels, watched (src/channel-watch.ts, decision 269), from the list of upgrades the owner asked for on 1 Jan 2027. Not in the prototype."],
  ["Watch a channel and whatever goes up on it next is in your footage by itself, with what's said in it, and with the video of yours it might fit.", "Their channels, watched (src/channel-watch.ts, decision 269), from the list of upgrades the owner asked for on 1 Jan 2027. Not in the prototype."],
  ["Watch it", "Their channels, watched (src/channel-watch.ts, decision 269), from the list of upgrades the owner asked for on 1 Jan 2027. Not in the prototype."],
  ["Stop watching", "Their channels, watched (src/channel-watch.ts, decision 269), from the list of upgrades the owner asked for on 1 Jan 2027. Not in the prototype."],
  ["Looked at twice a day", "Their channels, watched (src/channel-watch.ts, decision 269), from the list of upgrades the owner asked for on 1 Jan 2027. Not in the prototype."],
  ["Watch another channel", "Their channels, watched (src/channel-watch.ts, decision 269), from the list of upgrades the owner asked for on 1 Jan 2027. Not in the prototype."],
  ["The channel's ID, or a link with it in", "Their channels, watched (src/channel-watch.ts, decision 269), from the list of upgrades the owner asked for on 1 Jan 2027. Not in the prototype."],
  ["On the channel's page on YouTube, open its description, press Share channel, then Copy channel ID.", "Their channels, watched (src/channel-watch.ts, decision 269), from the list of upgrades the owner asked for on 1 Jan 2027. Not in the prototype."],
  ["That doesn't say which channel it is. The ID starts with UC.", "Their channels, watched (src/channel-watch.ts, decision 269), from the list of upgrades the owner asked for on 1 Jan 2027. Not in the prototype."],
  ["What's said in it hasn't been read yet.", "Their channels, watched (src/channel-watch.ts, decision 269), from the list of upgrades the owner asked for on 1 Jan 2027. Not in the prototype."],
  ["Might fit", "Their channels, watched (src/channel-watch.ts, decision 269), from the list of upgrades the owner asked for on 1 Jan 2027. Not in the prototype."],
  ["Both talk about", "Their channels, watched (src/channel-watch.ts, decision 269), from the list of upgrades the owner asked for on 1 Jan 2027. Not in the prototype."],
  ["Save it to that project", "Their channels, watched (src/channel-watch.ts, decision 269), from the list of upgrades the owner asked for on 1 Jan 2027. Not in the prototype."],
  ["It's saved there.", "Their channels, watched (src/channel-watch.ts, decision 269), from the list of upgrades the owner asked for on 1 Jan 2027. Not in the prototype."],
  ["Should Claude go by this from now on?", "What somebody keeps and what they put back (src/taste.ts, decision 270), from the list of upgrades the owner asked for on 1 Jan 2027. Not in the prototype."],
  ["Yes, go by it", "What somebody keeps and what they put back (src/taste.ts, decision 270), from the list of upgrades the owner asked for on 1 Jan 2027. Not in the prototype."],
  ["Claude will read that before it cuts anything for you. It's in Settings, where you can switch it off.", "What somebody keeps and what they put back (src/taste.ts, decision 270), from the list of upgrades the owner asked for on 1 Jan 2027. Not in the prototype."],
  ["Go in here", "Into a frame, and a room of old screens (src/film-cross.ts, src/film-screens.ts, decisions 271 and 272), from the list of upgrades the owner asked for on 1 Jan 2027. Not in the prototype."],
  ["Or into something in the shot before: drag a box over a picture on the wall, a screen, a window or a door.", "Into a frame, and a room of old screens (src/film-cross.ts, src/film-screens.ts, decisions 271 and 272), from the list of upgrades the owner asked for on 1 Jan 2027. Not in the prototype."],
  ["Or into one of the clips side by side in the shot before:", "Into a frame, and a room of old screens (src/film-cross.ts, src/film-screens.ts, decisions 271 and 272), from the list of upgrades the owner asked for on 1 Jan 2027. Not in the prototype."],
  ["The end of the shot before. Drag a box over what to go into.", "Into a frame, and a room of old screens (src/film-cross.ts, src/film-screens.ts, decisions 271 and 272), from the list of upgrades the owner asked for on 1 Jan 2027. Not in the prototype."],
  ["Drag a box over it first.", "Into a frame, and a room of old screens (src/film-cross.ts, src/film-screens.ts, decisions 271 and 272), from the list of upgrades the owner asked for on 1 Jan 2027. Not in the prototype."],
  ["The shot before goes into a frame in its picture, and this one is inside it.", "Into a frame, and a room of old screens (src/film-cross.ts, src/film-screens.ts, decisions 271 and 272), from the list of upgrades the owner asked for on 1 Jan 2027. Not in the prototype."],
  ["Put them on old screens", "Into a frame, and a room of old screens (src/film-cross.ts, src/film-screens.ts, decisions 271 and 272), from the list of upgrades the owner asked for on 1 Jan 2027. Not in the prototype."],
  ["That box is too small to go into, or is nearly the whole picture. Drag another.", "Into a frame, and a room of old screens (src/film-cross.ts, src/film-screens.ts, decisions 271 and 272), from the list of upgrades the owner asked for on 1 Jan 2027. Not in the prototype."],
  ["The shot before hasn't that many clips side by side, so it is a plain cut.", "Into a frame, and a room of old screens (src/film-cross.ts, src/film-screens.ts, decisions 271 and 272), from the list of upgrades the owner asked for on 1 Jan 2027. Not in the prototype."],
  ["Nothing there has all of those words. These have some of them.", "The Internet Archive asked again for some of the words when nothing has them all (src/stock-archive.ts, 2 Jan 2027). Not in the prototype."],
  ["Your screen and you", "You in the corner of a screen recording (decision 273, 2 Jan 2027; from the owner's list). No design has it."],
  ["Your screen, with you in the corner. You're kept as a picture of your own, so in the video you can fill the screen with yourself on one shot and be left out of the next.", "You in the corner of a screen recording (decision 273, 2 Jan 2027; from the owner's list). No design has it."],
  ["You, on your screen", "You in the corner of a screen recording (decision 273, 2 Jan 2027; from the owner's list). No design has it."],
  ["You were filmed while you recorded this. You're in the corner.", "You in the corner of a screen recording (decision 273, 2 Jan 2027; from the owner's list). No design has it."],
  ["You were filmed while you recorded this. You fill the picture, and your screen isn't seen.", "You in the corner of a screen recording (decision 273, 2 Jan 2027; from the owner's list). No design has it."],
  ["You were filmed while you recorded this. Only your screen is seen.", "You in the corner of a screen recording (decision 273, 2 Jan 2027; from the owner's list). No design has it."],
  ["Put me in the corner", "You in the corner of a screen recording (decision 273, 2 Jan 2027; from the owner's list). No design has it."],
  ["Just me", "You in the corner of a screen recording (decision 273, 2 Jan 2027; from the owner's list). No design has it."],
  ["Just my screen", "You in the corner of a screen recording (decision 273, 2 Jan 2027; from the owner's list). No design has it."],
  ["Made for this video", "What was made for a video from scratch, in code, by the Claude connected to it (decision 274, 2 Jan 2027; \"I don't really want templates\"). No design has it."],
  ["Titles, graphics and looks written from scratch by your Claude, where you connected it. Ask it for anything: what you want it to feel like is enough.", "What was made for a video from scratch, in code, by the Claude connected to it (decision 274, 2 Jan 2027; \"I don't really want templates\"). No design has it."],
  ["Made for this shot", "What was made for a video from scratch, in code, by the Claude connected to it (decision 274, 2 Jan 2027; \"I don't really want templates\"). No design has it."],
  ["Take it off", "What was made for a video from scratch, in code, by the Claude connected to it (decision 274, 2 Jan 2027; \"I don't really want templates\"). No design has it."],
  ["It's in.", "What was made for a video from scratch, in code, by the Claude connected to it (decision 274, 2 Jan 2027; \"I don't really want templates\"). No design has it."],
  ["Being drawn. Until then the shot is as it was.", "What was made for a video from scratch, in code, by the Claude connected to it (decision 274, 2 Jan 2027; \"I don't really want templates\"). No design has it."],
  ["Nothing in the video uses it now.", "What was made for a video from scratch, in code, by the Claude connected to it (decision 274, 2 Jan 2027; \"I don't really want templates\"). No design has it."],
  ["It couldn't be drawn. Tell your Claude, and it can read what went wrong.", "What was made for a video from scratch, in code, by the Claude connected to it (decision 274, 2 Jan 2027; \"I don't really want templates\"). No design has it."],
  ["Back to", "The one button back to the video, on every page (decision 278; the owner, 2 Jan 2027: \"from every page you can go to\")."],
  ["Section titles", "A rule of its own (decision 279; the owner, 2 Jan 2027)."],
  ["Each section opens with its number and its title, low on the left, for a few seconds. Choosing a finish doesn't change this.", "What it does, and what no longer switches it (decision 279)."],
  ["Export video", "The Export page with one thing to press (decision 280; the owner, 2 Jan 2027)."],
  ["Export the new version", "The Export page with one thing to press (decision 280; the owner, 2 Jan 2027)."],
  ["Download video", "The Export page with one thing to press (decision 280; the owner, 2 Jan 2027)."],
  ["Export your video", "The Export page with one thing to press (decision 280; the owner, 2 Jan 2027)."],
  ["Exporting your video", "The Export page with one thing to press (decision 280; the owner, 2 Jan 2027)."],
  ["Your video is ready", "The Export page with one thing to press (decision 280; the owner, 2 Jan 2027)."],
  ["Your video has changed since you last exported it", "The Export page with one thing to press (decision 280; the owner, 2 Jan 2027)."],
  ["The export didn't finish", "The Export page with one thing to press (decision 280; the owner, 2 Jan 2027)."],
  ["You can close this page. It carries on without you.", "The Export page with one thing to press (decision 280; the owner, 2 Jan 2027)."],
  ["Email me when it's done", "The Export page with one thing to press (decision 280; the owner, 2 Jan 2027)."],
  ["We'll email you when it's done.", "The Export page with one thing to press (decision 280; the owner, 2 Jan 2027)."],
  ["Earlier exports", "The Export page with one thing to press (decision 280; the owner, 2 Jan 2027)."],
  ["The same as the video is now", "The Export page with one thing to press (decision 280; the owner, 2 Jan 2027)."],
  ["An older version", "The Export page with one thing to press (decision 280; the owner, 2 Jan 2027)."],
  ["More options", "The Export page with one thing to press (decision 280; the owner, 2 Jan 2027)."],
  ["Check it, one section, shorts, a copy each week, the YouTube description, files for Premiere", "The Export page with one thing to press (decision 280; the owner, 2 Jan 2027)."],
  ["Already fine", "The Export page with one thing to press (decision 280; the owner, 2 Jan 2027)."],
  ["Files for Premiere and other editors", "The Export page with one thing to press (decision 280; the owner, 2 Jan 2027)."],
  ["Download all of them (.zip)", "The Export page with one thing to press (decision 280; the owner, 2 Jan 2027)."],
  ["The edit itself for Premiere or Resolve, the captions, the script, the credits and where each claim comes from.", "The Export page with one thing to press (decision 280; the owner, 2 Jan 2027)."],
  ["Once a week, if the video has changed since it was last exported, it is exported by itself and kept in the list. A week with no changes makes no copy.", "The Export page with one thing to press (decision 280; the owner, 2 Jan 2027)."],
  ["This is the video as it is now. Exported", "The Export page with one thing to press (decision 280; the owner, 2 Jan 2027)."],
  ["is the old version. Export again to get the video as it is now.", "The Export page with one thing to press (decision 280; the owner, 2 Jan 2027)."],
  ["The last export,", "The Export page with one thing to press (decision 280; the owner, 2 Jan 2027)."],
  ["Coming in from", "What is linked in an open library is brought in by us (decision 281; the owner, 2 Jan 2027)."],
  ["Footage from the Internet Archive", "What is linked in an open library is brought in by us (decision 281; the owner, 2 Jan 2027)."],
  ["Footage from the Library of Congress", "What is linked in an open library is brought in by us (decision 281; the owner, 2 Jan 2027)."],
  ["Footage from Wikimedia Commons", "What is linked in an open library is brought in by us (decision 281; the owner, 2 Jan 2027)."],
  ["A photo from Wikimedia Commons", "What is linked in an open library is brought in by us (decision 281; the owner, 2 Jan 2027)."],
  ["This is coming in now, in a minute or so.", "What is linked in an open library is brought in by us (decision 281; the owner, 2 Jan 2027)."],
  ["For your channels and posts", "The kit on the owner's own page (src/materials.ts, decision 284). The owner, 2 Jan 2027: \"do we have marketing materials on the site, i need logo, i need header image for youtube channel, i need a bunch of stuff to advertise\""],
  ["Press a picture to open it at full size. The pictures in them are from public domain films, so they are free to use anywhere.", "The kit on the owner's own page (src/materials.ts, decision 284). The owner, 2 Jan 2027: \"do we have marketing materials on the site, i need logo, i need header image for youtube channel, i need a bunch of stuff to advertise\""],
  ["Download all of it", "The kit on the owner's own page (src/materials.ts, decision 284). The owner, 2 Jan 2027: \"do we have marketing materials on the site, i need logo, i need header image for youtube channel, i need a bunch of stuff to advertise\""],
  ["The plan for this video", "The plan for a video (src/film-treatment.ts, decision 285). The owner, 2 Jan 2027: \"ok great yeah so include the director upgrade in the list\""],
  ["What it's about, what has to happen in it, and what it never does. Claude reads this every time it works on the video.", "The plan for a video (src/film-treatment.ts, decision 285). The owner, 2 Jan 2027: \"ok great yeah so include the director upgrade in the list\""],
  ["There is no plan yet", "The plan for a video (src/film-treatment.ts, decision 285). The owner, 2 Jan 2027: \"ok great yeah so include the director upgrade in the list\""],
  ["Ask Claude to work one out with you: “Let's plan this video before we cut it.” Or start it here yourself.", "The plan for a video (src/film-treatment.ts, decision 285). The owner, 2 Jan 2027: \"ok great yeah so include the director upgrade in the list\""],
  ["This is the plan", "The plan for a video (src/film-treatment.ts, decision 285). The owner, 2 Jan 2027: \"ok great yeah so include the director upgrade in the list\""],
  ["You agreed to this plan", "The plan for a video (src/film-treatment.ts, decision 285). The owner, 2 Jan 2027: \"ok great yeah so include the director upgrade in the list\""],
  ["It has changed since you last agreed to it.", "The plan for a video (src/film-treatment.ts, decision 285). The owner, 2 Jan 2027: \"ok great yeah so include the director upgrade in the list\""],
  ["Read it through. If it's right, say so.", "The plan for a video (src/film-treatment.ts, decision 285). The owner, 2 Jan 2027: \"ok great yeah so include the director upgrade in the list\""],
  ["What it's about", "The plan for a video (src/film-treatment.ts, decision 285). The owner, 2 Jan 2027: \"ok great yeah so include the director upgrade in the list\""],
  ["What the viewer feels", "The plan for a video (src/film-treatment.ts, decision 285). The owner, 2 Jan 2027: \"ok great yeah so include the director upgrade in the list\""],
  ["What the title and thumbnail promise", "The plan for a video (src/film-treatment.ts, decision 285). The owner, 2 Jan 2027: \"ok great yeah so include the director upgrade in the list\""],
  ["How it looks", "The plan for a video (src/film-treatment.ts, decision 285). The owner, 2 Jan 2027: \"ok great yeah so include the director upgrade in the list\""],
  ["Music and sound", "The plan for a video (src/film-treatment.ts, decision 285). The owner, 2 Jan 2027: \"ok great yeah so include the director upgrade in the list\""],
  ["What it won't use", "The plan for a video (src/film-treatment.ts, decision 285). The owner, 2 Jan 2027: \"ok great yeah so include the director upgrade in the list\""],
  ["What has to happen", "The plan for a video (src/film-treatment.ts, decision 285). The owner, 2 Jan 2027: \"ok great yeah so include the director upgrade in the list\""],
  ["Its rules", "The plan for a video (src/film-treatment.ts, decision 285). The owner, 2 Jan 2027: \"ok great yeah so include the director upgrade in the list\""],
  ["Designed sequences", "The plan for a video (src/film-treatment.ts, decision 285). The owner, 2 Jan 2027: \"ok great yeah so include the director upgrade in the list\""],
  ["Already turned down", "The plan for a video (src/film-treatment.ts, decision 285). The owner, 2 Jan 2027: \"ok great yeah so include the director upgrade in the list\""],
  ["Earlier plans", "The plan for a video (src/film-treatment.ts, decision 285). The owner, 2 Jan 2027: \"ok great yeah so include the director upgrade in the list\""],
  ["Change", "The plan for a video (src/film-treatment.ts, decision 285). The owner, 2 Jan 2027: \"ok great yeah so include the director upgrade in the list\""],
  ["Write this", "The plan for a video (src/film-treatment.ts, decision 285). The owner, 2 Jan 2027: \"ok great yeah so include the director upgrade in the list\""],
  ["Save", "The plan for a video (src/film-treatment.ts, decision 285). The owner, 2 Jan 2027: \"ok great yeah so include the director upgrade in the list\""],
  ["Take this out", "The plan for a video (src/film-treatment.ts, decision 285). The owner, 2 Jan 2027: \"ok great yeah so include the director upgrade in the list\""],
  ["Use this one again", "The plan for a video (src/film-treatment.ts, decision 285). The owner, 2 Jan 2027: \"ok great yeah so include the director upgrade in the list\""],
  ["Add a moment", "The plan for a video (src/film-treatment.ts, decision 285). The owner, 2 Jan 2027: \"ok great yeah so include the director upgrade in the list\""],
  ["Add a rule", "The plan for a video (src/film-treatment.ts, decision 285). The owner, 2 Jan 2027: \"ok great yeah so include the director upgrade in the list\""],
  ["Add something you turned down", "The plan for a video (src/film-treatment.ts, decision 285). The owner, 2 Jan 2027: \"ok great yeah so include the director upgrade in the list\""],
  ["What to call it", "The plan for a video (src/film-treatment.ts, decision 285). The owner, 2 Jan 2027: \"ok great yeah so include the director upgrade in the list\""],
  ["What is seen first", "The plan for a video (src/film-treatment.ts, decision 285). The owner, 2 Jan 2027: \"ok great yeah so include the director upgrade in the list\""],
  ["What answers it", "The plan for a video (src/film-treatment.ts, decision 285). The owner, 2 Jan 2027: \"ok great yeah so include the director upgrade in the list\""],
  ["Words, if the pictures need any", "The plan for a video (src/film-treatment.ts, decision 285). The owner, 2 Jan 2027: \"ok great yeah so include the director upgrade in the list\""],
  ["The rule", "The plan for a video (src/film-treatment.ts, decision 285). The owner, 2 Jan 2027: \"ok great yeah so include the director upgrade in the list\""],
  ["Checked by Aldershot", "The plan for a video (src/film-treatment.ts, decision 285). The owner, 2 Jan 2027: \"ok great yeah so include the director upgrade in the list\""],
  ["How many", "The plan for a video (src/film-treatment.ts, decision 285). The owner, 2 Jan 2027: \"ok great yeah so include the director upgrade in the list\""],
  ["What it was", "The plan for a video (src/film-treatment.ts, decision 285). The owner, 2 Jan 2027: \"ok great yeah so include the director upgrade in the list\""],
  ["Why not", "The plan for a video (src/film-treatment.ts, decision 285). The owner, 2 Jan 2027: \"ok great yeah so include the director upgrade in the list\""],
  ["Kept", "The plan for a video (src/film-treatment.ts, decision 285). The owner, 2 Jan 2027: \"ok great yeah so include the director upgrade in the list\""],
  ["Broken", "The plan for a video (src/film-treatment.ts, decision 285). The owner, 2 Jan 2027: \"ok great yeah so include the director upgrade in the list\""],
  ["Aldershot can't check this one", "The plan for a video (src/film-treatment.ts, decision 285). The owner, 2 Jan 2027: \"ok great yeah so include the director upgrade in the list\""],
  ["The plan changed while this page was open. This is how it is now. Make your change again.", "The plan for a video (src/film-treatment.ts, decision 285). The owner, 2 Jan 2027: \"ok great yeah so include the director upgrade in the list\""],
  ["That couldn't be saved as it was written.", "The plan for a video (src/film-treatment.ts, decision 285). The owner, 2 Jan 2027: \"ok great yeah so include the director upgrade in the list\""],
  ["In the video", "The plan for a video (src/film-treatment.ts, decision 285). The owner, 2 Jan 2027: \"ok great yeah so include the director upgrade in the list\""],
  ["Needs its second half", "The plan for a video (src/film-treatment.ts, decision 285). The owner, 2 Jan 2027: \"ok great yeah so include the director upgrade in the list\""],
  ["Waiting for footage", "The plan for a video (src/film-treatment.ts, decision 285). The owner, 2 Jan 2027: \"ok great yeah so include the director upgrade in the list\""],
  ["Its shots have gone from the script", "The plan for a video (src/film-treatment.ts, decision 285). The owner, 2 Jan 2027: \"ok great yeah so include the director upgrade in the list\""],
  ["Not in the video yet", "The plan for a video (src/film-treatment.ts, decision 285). The owner, 2 Jan 2027: \"ok great yeah so include the director upgrade in the list\""],
  ["No section titles", "The plan for a video (src/film-treatment.ts, decision 285). The owner, 2 Jan 2027: \"ok great yeah so include the director upgrade in the list\""],
  ["No credits on the screen", "The plan for a video (src/film-treatment.ts, decision 285). The owner, 2 Jan 2027: \"ok great yeah so include the director upgrade in the list\""],
  ["No captions", "The plan for a video (src/film-treatment.ts, decision 285). The owner, 2 Jan 2027: \"ok great yeah so include the director upgrade in the list\""],
  ["No picture longer than this many seconds", "The plan for a video (src/film-treatment.ts, decision 285). The owner, 2 Jan 2027: \"ok great yeah so include the director upgrade in the list\""],
  ["Nobody talks over some shots", "The plan for a video (src/film-treatment.ts, decision 285). The owner, 2 Jan 2027: \"ok great yeah so include the director upgrade in the list\""],
  ["No footage used twice", "The plan for a video (src/film-treatment.ts, decision 285). The owner, 2 Jan 2027: \"ok great yeah so include the director upgrade in the list\""],
  ["The video no longer than this many seconds", "The plan for a video (src/film-treatment.ts, decision 285). The owner, 2 Jan 2027: \"ok great yeah so include the director upgrade in the list\""],
  ["No more than this many words of narration", "The plan for a video (src/film-treatment.ts, decision 285). The owner, 2 Jan 2027: \"ok great yeah so include the director upgrade in the list\""],
  ["What it's about, what has to happen in it, and what it never does. Claude reads it every time.", "The plan for a video (src/film-treatment.ts, decision 285). The owner, 2 Jan 2027: \"ok great yeah so include the director upgrade in the list\""],
  ["Not found yet", "The plan for a video (src/film-treatment.ts, decision 285). The owner, 2 Jan 2027: \"ok great yeah so include the director upgrade in the list\""],
  ["In the video", "The plan for a video (src/film-treatment.ts, decision 285). The owner, 2 Jan 2027: \"ok great yeah so include the director upgrade in the list\""],
  ["Needs its second half", "The plan for a video (src/film-treatment.ts, decision 285). The owner, 2 Jan 2027: \"ok great yeah so include the director upgrade in the list\""],
  ["Waiting for footage", "The plan for a video (src/film-treatment.ts, decision 285). The owner, 2 Jan 2027: \"ok great yeah so include the director upgrade in the list\""],
  ["Its shots have gone from the script", "The plan for a video (src/film-treatment.ts, decision 285). The owner, 2 Jan 2027: \"ok great yeah so include the director upgrade in the list\""],
  ["Not in the video yet", "The plan for a video (src/film-treatment.ts, decision 285). The owner, 2 Jan 2027: \"ok great yeah so include the director upgrade in the list\""],
  ["No section titles", "The plan for a video (src/film-treatment.ts, decision 285). The owner, 2 Jan 2027: \"ok great yeah so include the director upgrade in the list\""],
  ["No credits on the screen", "The plan for a video (src/film-treatment.ts, decision 285). The owner, 2 Jan 2027: \"ok great yeah so include the director upgrade in the list\""],
  ["No captions", "The plan for a video (src/film-treatment.ts, decision 285). The owner, 2 Jan 2027: \"ok great yeah so include the director upgrade in the list\""],
  ["No picture longer than this many seconds", "The plan for a video (src/film-treatment.ts, decision 285). The owner, 2 Jan 2027: \"ok great yeah so include the director upgrade in the list\""],
  ["No footage used twice", "The plan for a video (src/film-treatment.ts, decision 285). The owner, 2 Jan 2027: \"ok great yeah so include the director upgrade in the list\""],
  ["The video no longer than this many seconds", "The plan for a video (src/film-treatment.ts, decision 285). The owner, 2 Jan 2027: \"ok great yeah so include the director upgrade in the list\""],
  ["No more than this many words of narration", "The plan for a video (src/film-treatment.ts, decision 285). The owner, 2 Jan 2027: \"ok great yeah so include the director upgrade in the list\""],
  ["The frame, from here on", "One frame for a stretch of the video, on a shot's page (src/film-frame.ts, decision 288). The owner, 2 Jan 2027: \"ok great yeah so include the director upgrade in the list\""],
  ["How the footage sits on the screen from this shot until you say something else. Put old film of every shape in one window, and open the window when the story turns.", "One frame for a stretch of the video, on a shot's page (src/film-frame.ts, decision 288). The owner, 2 Jan 2027: \"ok great yeah so include the director upgrade in the list\""],
  ["In a window", "One frame for a stretch of the video, on a shot's page (src/film-frame.ts, decision 288). The owner, 2 Jan 2027: \"ok great yeah so include the director upgrade in the list\""],
  ["Each at its own shape", "One frame for a stretch of the video, on a shot's page (src/film-frame.ts, decision 288). The owner, 2 Jan 2027: \"ok great yeah so include the director upgrade in the list\""],
  ["Fill the screen", "One frame for a stretch of the video, on a shot's page (src/film-frame.ts, decision 288). The owner, 2 Jan 2027: \"ok great yeah so include the director upgrade in the list\""],
  ["Open the window", "One frame for a stretch of the video, on a shot's page (src/film-frame.ts, decision 288). The owner, 2 Jan 2027: \"ok great yeah so include the director upgrade in the list\""],
  ["In a window from here on", "One frame for a stretch of the video, on a shot's page (src/film-frame.ts, decision 288). The owner, 2 Jan 2027: \"ok great yeah so include the director upgrade in the list\""],
  ["Each at its own shape from here on", "One frame for a stretch of the video, on a shot's page (src/film-frame.ts, decision 288). The owner, 2 Jan 2027: \"ok great yeah so include the director upgrade in the list\""],
  ["It fills the screen from here on", "One frame for a stretch of the video, on a shot's page (src/film-frame.ts, decision 288). The owner, 2 Jan 2027: \"ok great yeah so include the director upgrade in the list\""],
  ["The window opens here", "One frame for a stretch of the video, on a shot's page (src/film-frame.ts, decision 288). The owner, 2 Jan 2027: \"ok great yeah so include the director upgrade in the list\""],
  ["Its layers", "Music in layers (src/film-layers.ts, decision 291). The owner, 2 Jan 2027: \"ok great yeah so include the director upgrade in the list\""],
  ["Parts of the music with a name each. The script says on which word each comes in and goes, so they move when you record.", "Music in layers (src/film-layers.ts, decision 291). The owner, 2 Jan 2027: \"ok great yeah so include the director upgrade in the list\""],
  ["The script calls for it, and there is no file yet.", "Music in layers (src/film-layers.ts, decision 291). The owner, 2 Jan 2027: \"ok great yeah so include the director upgrade in the list\""],
  ["Nothing in the script brings it in yet.", "Music in layers (src/film-layers.ts, decision 291). The owner, 2 Jan 2027: \"ok great yeah so include the director upgrade in the list\""],
  ["The music's layers here", "Music in layers (src/film-layers.ts, decision 291). The owner, 2 Jan 2027: \"ok great yeah so include the director upgrade in the list\""],
  ["What the script has them do on this shot. They move with the words when you record.", "Music in layers (src/film-layers.ts, decision 291). The owner, 2 Jan 2027: \"ok great yeah so include the director upgrade in the list\""],
  ["Upload it", "Music in layers (src/film-layers.ts, decision 291). The owner, 2 Jan 2027: \"ok great yeah so include the director upgrade in the list\""],
  ["Hold on them", "Over a shot's picture (src/film-over.ts, decisions 120 to 124), from the research the owner brought on the night of 27 Dec 2026. Not in the prototype."],
  ["Don't hold on them", "Over a shot's picture (src/film-over.ts, decisions 120 to 124), from the research the owner brought on the night of 27 Dec 2026. Not in the prototype."],
  ["It stays on them after their last word, with nothing said and no music.", "Over a shot's picture (src/film-over.ts, decisions 120 to 124), from the research the owner brought on the night of 27 Dec 2026. Not in the prototype."],
  ["Run it back", "Over a shot's picture (src/film-over.ts, decisions 120 to 124), from the research the owner brought on the night of 27 Dec 2026. Not in the prototype."],
  ["The picture runs back and they say it again, closer. Leave the words empty to hear all of it.", "Over a shot's picture (src/film-over.ts, decisions 120 to 124), from the research the owner brought on the night of 27 Dec 2026. Not in the prototype."],
  ["It holds on them after", "Over a shot's picture (src/film-over.ts, decisions 120 to 124), from the research the owner brought on the night of 27 Dec 2026. Not in the prototype."],
  ["It no longer holds on them", "Over a shot's picture (src/film-over.ts, decisions 120 to 124), from the research the owner brought on the night of 27 Dec 2026. Not in the prototype."],
  ["Words gone before they can be read", "Over a shot's picture (src/film-over.ts, decisions 120 to 124), from the research the owner brought on the night of 27 Dec 2026. Not in the prototype."],
  ["Jumping in too often", "Over a shot's picture (src/film-over.ts, decisions 120 to 124), from the research the owner brought on the night of 27 Dec 2026. Not in the prototype."],
  ["Lines from films close together", "Over a shot's picture (src/film-over.ts, decisions 120 to 124), from the research the owner brought on the night of 27 Dec 2026. Not in the prototype."],
  ["A move used too many times", "Over a shot's picture (src/film-over.ts, decisions 120 to 124), from the research the owner brought on the night of 27 Dec 2026. Not in the prototype."],
  ["Effects on a timer", "Over a shot's picture (src/film-over.ts, decisions 120 to 124), from the research the owner brought on the night of 27 Dec 2026. Not in the prototype."],
  ["A lot going on at once", "Over a shot's picture (src/film-over.ts, decisions 120 to 124), from the research the owner brought on the night of 27 Dec 2026. Not in the prototype."],
  ["Open the film on it", "Opening the film on one of its own moments (src/film-cold-open.ts, decision 125), on the owner's list of 27 Dec 2026. Not in the prototype."],
  ["The film starts on these words of theirs, and then its title comes up. Leave the words empty to use all of it.", "Opening the film on one of its own moments (src/film-cold-open.ts, decision 125), on the owner's list of 27 Dec 2026. Not in the prototype."],
  ["Say the channel and the day each clip was put up", "The film's rule for clip dates (src/video-about.ts, decision 167). The owner, 29 Dec 2026: \"Fill in each clip's channel and upload date, one switch to show them\"."],
  ["The credit on each clip gives the channel it is from and the date it was uploaded, as the video's own page has them. They are filled in as clips are fetched by your computer. Off by default.", "The film's rule for clip dates (src/video-about.ts, decision 167). The owner, 29 Dec 2026: \"Fill in each clip's channel and upload date, one switch to show them\"."],
  ["‹ Back to the material", "The page for what somebody said about a subject by year (src/said-by-year.ts, decision 169). The owner, 29 Dec 2026: \"what somebody said about a subject, by year\"."],
  ["Find what clashes", "What clashes in everything somebody has said (decision 244; the owner, 1 Jan 2027: a contradiction finder, pairs that clash, with dates)."],
  ["No subject needed. Everything they claim in these videos is put beside everything else they claim, and you get the pairs that don't fit: two amounts for one thing, or a never and a when.", "What clashes in everything somebody has said (decision 244; the owner, 1 Jan 2027: a contradiction finder, pairs that clash, with dates)."],
  ["Going through everything they've said. This takes a few minutes, and you can leave the page.", "What clashes in everything somebody has said (decision 244; the owner, 1 Jan 2027: a contradiction finder, pairs that clash, with dates)."],
  ["Nothing in the videos read so far plainly clashes. More videos give it more to compare.", "What clashes in everything somebody has said (decision 244; the owner, 1 Jan 2027: a contradiction finder, pairs that clash, with dates)."],
  ["What clashes", "What clashes in everything somebody has said (decision 244; the owner, 1 Jan 2027: a contradiction finder, pairs that clash, with dates)."],
  ["It needs at least two videos that have been read.", "What clashes in everything somebody has said (decision 244; the owner, 1 Jan 2027: a contradiction finder, pairs that clash, with dates)."],
  ["This runs on your own Claude key. Add it in Settings.", "What clashes in everything somebody has said (decision 244; the owner, 1 Jan 2027)."],
  ["What they said, by year", "The page for what somebody said about a subject by year (src/said-by-year.ts, decision 169). The owner, 29 Dec 2026: \"what somebody said about a subject, by year\"."],
  ["Give a subject. Everything said about it in this project's videos is laid out by the day each video went up, with the clip.", "The page for what somebody said about a subject by year (src/said-by-year.ts, decision 169). The owner, 29 Dec 2026: \"what somebody said about a subject, by year\"."],
  ["Add videos", "The page for what somebody said about a subject by year (src/said-by-year.ts, decision 169). The owner, 29 Dec 2026: \"what somebody said about a subject, by year\"."],
  ["Add them", "The page for what somebody said about a subject by year (src/said-by-year.ts, decision 169). The owner, 29 Dec 2026: \"what somebody said about a subject, by year\"."],
  ["To look by meaning too, add your own Claude key in Settings.", "The page for what somebody said about a subject by year (src/said-by-year.ts, decision 169). The owner, 29 Dec 2026: \"what somebody said about a subject, by year\"."],
  ["Captions don't say who is talking, and they get words wrong. Listen to a part before you use it.", "The page for what somebody said about a subject by year (src/said-by-year.ts, decision 169). The owner, 29 Dec 2026: \"what somebody said about a subject, by year\"."],
  ["Keep this clip", "The page for what somebody said about a subject by year (src/said-by-year.ts, decision 169). The owner, 29 Dec 2026: \"what somebody said about a subject, by year\"."],
  ["These don't seem to agree", "The page for what somebody said about a subject by year (src/said-by-year.ts, decision 169). The owner, 29 Dec 2026: \"what somebody said about a subject, by year\"."],
  ["Claude picked these by reading the captions. Watch both before you say so in a film.", "The page for what somebody said about a subject by year (src/said-by-year.ts, decision 169). The owner, 29 Dec 2026: \"what somebody said about a subject, by year\"."],
  ["What they said about something", "The page for what somebody said about a subject by year (src/said-by-year.ts, decision 169). The owner, 29 Dec 2026: \"what somebody said about a subject, by year\"."],
  ["Keep a name out of the film", "Keeping a name out of a film (src/film-names.ts, decision 166). The owner, 29 Dec 2026: \"Bleep a name everywhere. Give a name once\"."],
  ["Keep a name out", "Keeping a name out of a film (src/film-names.ts, decision 166). The owner, 29 Dec 2026: \"Bleep a name everywhere. Give a name once\"."],
  ["Give the name once. Every clip in the film is listened to and looked at for it, and each place it is found is listed here for you to say yes or no to. A yes puts a tone over it, or a grey bar.", "Keeping a name out of a film (src/film-names.ts, decision 166). The owner, 29 Dec 2026: \"Bleep a name everywhere. Give a name once\"."],
  ["Look for it", "Keeping a name out of a film (src/film-names.ts, decision 166). The owner, 29 Dec 2026: \"Bleep a name everywhere. Give a name once\"."],
  ["Put a comma between the ways one person is said or written.", "Keeping a name out of a film (src/film-names.ts, decision 166). The owner, 29 Dec 2026: \"Bleep a name everywhere. Give a name once\"."],
  ["Stop looking for it", "Keeping a name out of a film (src/film-names.ts, decision 166). The owner, 29 Dec 2026: \"Bleep a name everywhere. Give a name once\"."],
  ["It wasn't found in any clip.", "Keeping a name out of a film (src/film-names.ts, decision 166). The owner, 29 Dec 2026: \"Bleep a name everywhere. Give a name once\"."],
  ["It can miss a name that is shouted over or hard to read, and a short name sounds like other words. Listen through the film before it goes out. In captions the name is written as [name].", "Keeping a name out of a film (src/film-names.ts, decision 166). The owner, 29 Dec 2026: \"Bleep a name everywhere. Give a name once\"."],
  ["Names kept out", "Keeping a name out of a film (src/film-names.ts, decision 166). The owner, 29 Dec 2026: \"Bleep a name everywhere. Give a name once\"."],
  ["See them", "Keeping a name out of a film (src/film-names.ts, decision 166). The owner, 29 Dec 2026: \"Bleep a name everywhere. Give a name once\"."],
  ["A running count", "The running count (src/film-count.ts, decision 171). The owner, 29 Dec 2026: \"a running count on screen through the whole film\"."],
  ["A number in the corner through the whole film. It starts at 0 and goes up on the shots you choose, on each shot's own page under Over the picture.", "The running count (src/film-count.ts, decision 171). The owner, 29 Dec 2026: \"a running count on screen through the whole film\"."],
  ["For the description on YouTube", "The description for YouTube (src/film-youtube.ts, decision 170). The owner, 29 Dec 2026: \"the chapter list plus the sources in order\"."],
  ["The chapters and every source, in the order they appear, as the film is now. Say what it is about above them.", "The description for YouTube (src/film-youtube.ts, decision 170). The owner, 29 Dec 2026: \"the chapter list plus the sources in order\"."],
  ["Carry on from where it last stopped", "A clip that carries on (src/film-carry.ts, decision 172). The owner, 29 Dec 2026: \"one clip that carries on between sections\"."],
  ["The film has used this video before. This picks it up where that shot left it, and still does when the film changes.", "A clip that carries on (src/film-carry.ts, decision 172). The owner, 29 Dec 2026: \"one clip that carries on between sections\"."],
  ["Give it a time of its own", "A clip that carries on (src/film-carry.ts, decision 172). The owner, 29 Dec 2026: \"one clip that carries on between sections\"."],
  ["Match the clips to each other", "One look over the whole film (src/film-finish.ts, src/film-light.ts, decision 126), on the owner's list of 27 Dec 2026. Not in the prototype."],
  ["Clips from different places are brought to about the same brightness, contrast and colour, so a dark one doesn't cut to a washed-out one. Each is changed as little as it takes. Off by default.", "One look over the whole film (src/film-finish.ts, src/film-light.ts, decision 126), on the owner's list of 27 Dec 2026. Not in the prototype."],
  ["The finish", "One look over the whole film (src/film-finish.ts, src/film-light.ts, decision 126), on the owner's list of 27 Dec 2026. Not in the prototype."],
  ["One look over the whole film: its light, colour, glow and grain. The same in the player and in the file.", "One look over the whole film (src/film-finish.ts, src/film-light.ts, decision 126), on the owner's list of 27 Dec 2026. Not in the prototype."],
  ["House", "One look over the whole film (src/film-finish.ts, src/film-light.ts, decision 126), on the owner's list of 27 Dec 2026. Not in the prototype."],
  ["Soft glow", "One look over the whole film (src/film-finish.ts, src/film-light.ts, decision 126), on the owner's list of 27 Dec 2026. Not in the prototype."],
  ["Old print", "One look over the whole film (src/film-finish.ts, src/film-light.ts, decision 126), on the owner's list of 27 Dec 2026. Not in the prototype."],
  ["Black and white", "One look over the whole film (src/film-finish.ts, src/film-light.ts, decision 126), on the owner's list of 27 Dec 2026. Not in the prototype."],
  ["Cold", "One look over the whole film (src/film-finish.ts, src/film-light.ts, decision 126), on the owner's list of 27 Dec 2026. Not in the prototype."],
  ["Vivid", "One look over the whole film (src/film-finish.ts, src/film-light.ts, decision 126), on the owner's list of 27 Dec 2026. Not in the prototype."],
  ["on this film", "One look over the whole film (src/film-finish.ts, src/film-light.ts, decision 126), on the owner's list of 27 Dec 2026. Not in the prototype."],
  ["Clean and a little cool. What every film has unless you choose another.", "One look over the whole film (src/film-finish.ts, src/film-light.ts, decision 126), on the owner's list of 27 Dec 2026. Not in the prototype."],
  ["Light spreads out of the bright parts, as through a soft filter, and the blacks lift a little.", "One look over the whole film (src/film-finish.ts, src/film-light.ts, decision 126), on the owner's list of 27 Dec 2026. Not in the prototype."],
  ["Faded colour, dark corners and a heavy moving grain, like a print that has been shown a lot.", "One look over the whole film (src/film-finish.ts, src/film-light.ts, decision 126), on the owner's list of 27 Dec 2026. Not in the prototype."],
  ["No colour, strong contrast and a fine grain. It makes footage from anywhere look like one film.", "One look over the whole film (src/film-finish.ts, src/film-light.ts, decision 126), on the owner's list of 27 Dec 2026. Not in the prototype."],
  ["Blue in the shadows, little colour, hard contrast. For an investigation.", "One look over the whole film (src/film-finish.ts, src/film-light.ts, decision 126), on the owner's list of 27 Dec 2026. Not in the prototype."],
  ["Full colour, clean, almost no grain.", "One look over the whole film (src/film-finish.ts, src/film-light.ts, decision 126), on the owner's list of 27 Dec 2026. Not in the prototype."],
  ["Point at something", "A ring or an arrow on the picture (src/film-mark.ts, decision 127), first of the big moves left on the owner's list of 27 Dec 2026. Not in the prototype."],
  ["A ring or an arrow on the picture, with a few words beside it if you want them. Press the picture where it goes. One round a face goes where the face goes.", "A ring or an arrow on the picture (src/film-mark.ts, decision 127), first of the big moves left on the owner's list of 27 Dec 2026. Not in the prototype."],
  ["Ring it", "A ring or an arrow on the picture (src/film-mark.ts, decision 127), first of the big moves left on the owner's list of 27 Dec 2026. Not in the prototype."],
  ["Arrow to it", "A ring or an arrow on the picture (src/film-mark.ts, decision 127), first of the big moves left on the owner's list of 27 Dec 2026. Not in the prototype."],
  ["Ring the face", "A ring or an arrow on the picture (src/film-mark.ts, decision 127), first of the big moves left on the owner's list of 27 Dec 2026. Not in the prototype."],
  ["Words beside it", "A ring or an arrow on the picture (src/film-mark.ts, decision 127), first of the big moves left on the owner's list of 27 Dec 2026. Not in the prototype."],
  ["Through the shot", "A ring or an arrow on the picture (src/film-mark.ts, decision 127), first of the big moves left on the owner's list of 27 Dec 2026. Not in the prototype."],
  ["How wide the ring is", "A ring or an arrow on the picture (src/film-mark.ts, decision 127), first of the big moves left on the owner's list of 27 Dec 2026. Not in the prototype."],
  ["The shot. Press where it goes.", "A ring or an arrow on the picture (src/film-mark.ts, decision 127), first of the big moves left on the owner's list of 27 Dec 2026. Not in the prototype."],
  ["Finding the face. It goes on when it's found, usually in a minute or two.", "A ring or an arrow on the picture (src/film-mark.ts, decision 127), first of the big moves left on the owner's list of 27 Dec 2026. Not in the prototype."],
  ["No face was found here, so there is nothing on it. Take it off, and press the place instead.", "A ring or an arrow on the picture (src/film-mark.ts, decision 127), first of the big moves left on the owner's list of 27 Dec 2026. Not in the prototype."],
  ["Stops dead before this shot", "The sound stopping dead and light across a cut (src/film-music.ts, src/film-mark.ts, decisions 128 and 129), on the owner's list of 27 Dec 2026. Not in the prototype."],
  ["Light across the cut", "The sound stopping dead and light across a cut (src/film-music.ts, src/film-mark.ts, decisions 128 and 129), on the owner's list of 27 Dec 2026. Not in the prototype."],
  ["Take the light off", "The sound stopping dead and light across a cut (src/film-music.ts, src/film-mark.ts, decisions 128 and 129), on the owner's list of 27 Dec 2026. Not in the prototype."],
  ["A band of light goes over the cut into this shot. For one big change of place or time.", "The sound stopping dead and light across a cut (src/film-music.ts, src/film-mark.ts, decisions 128 and 129), on the owner's list of 27 Dec 2026. Not in the prototype."],
  ["A post on X, being read", "A real post on a shot (src/film-posts.ts, decision 130), the owner's ask of 26 Dec 2026: \"if we're talking about a tweet, then a tweet comes up\". Not in the prototype."],
  ["A post on X that couldn't be read", "A real post on a shot (src/film-posts.ts, decision 130), the owner's ask of 26 Dec 2026: \"if we're talking about a tweet, then a tweet comes up\". Not in the prototype."],
  ["A note to yourself", "A note on a shot, and taking one out (decision 131), both on the owner's list since 26 Dec 2026. Not in the prototype."],
  ["Only you see it: here, in the storyboard, and in the script you take to a chat.", "A note on a shot, and taking one out (decision 131), both on the owner's list since 26 Dec 2026. Not in the prototype."],
  ["Keep the note", "A note on a shot, and taking one out (decision 131), both on the owner's list since 26 Dec 2026. Not in the prototype."],
  ["Take this shot out", "A note on a shot, and taking one out (decision 131), both on the owner's list since 26 Dec 2026. Not in the prototype."],
  ["What is on it is kept, and one press puts it back.", "A note on a shot, and taking one out (decision 131), both on the owner's list since 26 Dec 2026. Not in the prototype."],
  ["That shot is out of the film.", "A note on a shot, and taking one out (decision 131), both on the owner's list since 26 Dec 2026. Not in the prototype."],
  ["This is the film's only shot, so it can't come out.", "A note on a shot, and taking one out (decision 131), both on the owner's list since 26 Dec 2026. Not in the prototype."],
  ["Something after it is made from it, like a freeze or a line run back. Take that out first.", "A note on a shot, and taking one out (decision 131), both on the owner's list since 26 Dec 2026. Not in the prototype."],
  ["Note:", "A note on a shot, and taking one out (decision 131), both on the owner's list since 26 Dec 2026. Not in the prototype."],
  ["A post on X", "A note on a shot, and taking one out (decision 131), both on the owner's list since 26 Dec 2026. Not in the prototype."],
  ["Check it first", "The film checked before it is exported (src/film-check.ts, decision 154), third on the list the owner brought on 28 Dec 2026 from the session that cuts his films. Not in the prototype."],
  ["Check it", "The film checked before it is exported (src/film-check.ts, decision 154), third on the list the owner brought on 28 Dec 2026 from the session that cuts his films. Not in the prototype."],
  ["Check it again", "The film checked before it is exported (src/film-check.ts, decision 154), third on the list the owner brought on 28 Dec 2026 from the session that cuts his films. Not in the prototype."],
  ["A small copy of the film is made and measured. It finds where there is nothing to hear, where somebody is cut off, where music covers a voice, and where a clip was edited before you got it.", "The film checked before it is exported (src/film-check.ts, decision 154), third on the list the owner brought on 28 Dec 2026 from the session that cuts his films. Not in the prototype."],
  ["Nobody is cut off, nothing covers a voice, there is no stretch with nothing to hear, and no clip has somebody else's cuts in it.", "The film checked before it is exported (src/film-check.ts, decision 154), third on the list the owner brought on 28 Dec 2026 from the session that cuts his films. Not in the prototype."],
  ["The film has changed since this was checked.", "The film checked before it is exported (src/film-check.ts, decision 154), third on the list the owner brought on 28 Dec 2026 from the session that cuts his films. Not in the prototype."],
  ["It couldn't be measured this time.", "The film checked before it is exported (src/film-check.ts, decision 154), third on the list the owner brought on 28 Dec 2026 from the session that cuts his films. Not in the prototype."],
  ["That is as many as can be made in a day. Try again tomorrow.", "The film checked before it is exported (src/film-check.ts, decision 154), third on the list the owner brought on 28 Dec 2026 from the session that cuts his films. Not in the prototype."],
  ["Swing between them", "Two clips from side to side, and a wall that fills (src/film-montage.ts, swingFor; decision 156), from the list the owner brought on 28 Dec 2026. Not in the prototype."],
  ["Pick them out", "Somebody picked out of the picture, or named (src/film-cutout.ts, PICKED; decision 155): the owner on 28 Dec 2026, of the ring and the arrow, wanted it \"even more advanced than that… really push it to the next level\". Not in the prototype."],
  ["A line drawn round whoever is in the clip, or they come forward while the rest goes dark and soft. It moves as they do.", "Somebody picked out of the picture, or named (src/film-cutout.ts, PICKED; decision 155): the owner on 28 Dec 2026, of the ring and the arrow, wanted it \"even more advanced than that… really push it to the next level\". Not in the prototype."],
  ["Draw a line round them", "Somebody picked out of the picture, or named (src/film-cutout.ts, PICKED; decision 155): the owner on 28 Dec 2026, of the ring and the arrow, wanted it \"even more advanced than that… really push it to the next level\". Not in the prototype."],
  ["Lift them off the picture", "Somebody picked out of the picture, or named (src/film-cutout.ts, PICKED; decision 155): the owner on 28 Dec 2026, of the ring and the arrow, wanted it \"even more advanced than that… really push it to the next level\". Not in the prototype."],
  ["A line round them", "Somebody picked out of the picture, or named (src/film-cutout.ts, PICKED; decision 155): the owner on 28 Dec 2026, of the ring and the arrow, wanted it \"even more advanced than that… really push it to the next level\". Not in the prototype."],
  ["Lifted off the picture", "Somebody picked out of the picture, or named (src/film-cutout.ts, PICKED; decision 155): the owner on 28 Dec 2026, of the ring and the arrow, wanted it \"even more advanced than that… really push it to the next level\". Not in the prototype."],
  ["Name it", "Somebody picked out of the picture, or named (src/film-cutout.ts, PICKED; decision 155): the owner on 28 Dec 2026, of the ring and the arrow, wanted it \"even more advanced than that… really push it to the next level\". Not in the prototype."],
  ["Name them", "Somebody picked out of the picture, or named (src/film-cutout.ts, PICKED; decision 155): the owner on 28 Dec 2026, of the ring and the arrow, wanted it \"even more advanced than that… really push it to the next level\". Not in the prototype."],
  ["A ring, an arrow or a name on the picture. Press the picture where it goes. One on a face goes where the face goes. In a name, what you write after a slash is smaller, on a line of its own.", "Somebody picked out of the picture, or named (src/film-cutout.ts, PICKED; decision 155): the owner on 28 Dec 2026, of the ring and the arrow, wanted it \"even more advanced than that… really push it to the next level\". Not in the prototype."],
  ["A name needs something to say. Write it in the box beside the buttons first.", "Somebody picked out of the picture, or named (src/film-cutout.ts, PICKED; decision 155): the owner on 28 Dec 2026, of the ring and the arrow, wanted it \"even more advanced than that… really push it to the next level\". Not in the prototype."],
  ["Put it behind them", "Whoever is in a clip cut out of it (src/film-cutout.ts, decision 149), number five of the improvements the owner agreed to on 28 Dec 2026. Not in the prototype."],
  ["behind them", "Whoever is in a clip cut out of it (src/film-cutout.ts, decision 149), number five of the improvements the owner agreed to on 28 Dec 2026. Not in the prototype."],
  ["Keep only them in colour", "Whoever is in a clip cut out of it (src/film-cutout.ts, decision 149), number five of the improvements the owner agreed to on 28 Dec 2026. Not in the prototype."],
  ["Put all of it in colour", "Whoever is in a clip cut out of it (src/film-cutout.ts, decision 149), number five of the improvements the owner agreed to on 28 Dec 2026. Not in the prototype."],
  ["Whoever is in the clip stays in colour and everything round them goes grey.", "Whoever is in a clip cut out of it (src/film-cutout.ts, decision 149), number five of the improvements the owner agreed to on 28 Dec 2026. Not in the prototype."],
  ["Put it behind them: large, with whoever is in the clip standing in front. A few words, up to 40 letters.", "Whoever is in a clip cut out of it (src/film-cutout.ts, decision 149), number five of the improvements the owner agreed to on 28 Dec 2026. Not in the prototype."],
  ["Finding where they are in every frame, usually in a minute or two. Until then the picture stays as it was, with any words over it.", "Whoever is in a clip cut out of it (src/film-cutout.ts, decision 149), number five of the improvements the owner agreed to on 28 Dec 2026. Not in the prototype."],
  ["Nobody was found in this part of the clip, so the picture is as it was and any words are over it.", "Whoever is in a clip cut out of it (src/film-cutout.ts, decision 149), number five of the improvements the owner agreed to on 28 Dec 2026. Not in the prototype."],
  ["This shot is longer than somebody can be cut out of, which is 28 seconds. Make it shorter.", "Whoever is in a clip cut out of it (src/film-cutout.ts, decision 149), number five of the improvements the owner agreed to on 28 Dec 2026. Not in the prototype."],
  ["This works where one clip fills the screen for the whole shot. Here the words are over the picture.", "Whoever is in a clip cut out of it (src/film-cutout.ts, decision 149), number five of the improvements the owner agreed to on 28 Dec 2026. Not in the prototype."],
  ["There isn't room behind them for words that could still be read, so these are over the picture. Fewer words, or a clip with more space round them, would fit.", "Whoever is in a clip cut out of it (src/film-cutout.ts, decision 149), number five of the improvements the owner agreed to on 28 Dec 2026. Not in the prototype."],
  ["Earlier versions", "Every version of a film, and a copy of one (src/film-versions.ts, decision 151), from the list the owner brought on 28 Dec 2026. Not in the prototype."],
  ["Go back to it", "Every version of a film, and a copy of one (src/film-versions.ts, decision 151), from the list the owner brought on 28 Dec 2026. Not in the prototype."],
  ["The film as it was before each change of its script, with the clips and pictures that were on it. The film as it is now is kept too, so you can come back to it.", "Every version of a film, and a copy of one (src/film-versions.ts, decision 151), from the list the owner brought on 28 Dec 2026. Not in the prototype."],
  ["Make a separate film of it", "Every version of a film, and a copy of one (src/film-versions.ts, decision 151), from the list the owner brought on 28 Dec 2026. Not in the prototype."],
  ["Older ones", "Every version of a film, and a copy of one (src/film-versions.ts, decision 151), from the list the owner brought on 28 Dec 2026. Not in the prototype."],
  ["Before the last change", "Every version of a film, and a copy of one (src/film-versions.ts, decision 151), from the list the owner brought on 28 Dec 2026. Not in the prototype."],
  ["The film until", "Every version of a film, and a copy of one (src/film-versions.ts, decision 151), from the list the owner brought on 28 Dec 2026. Not in the prototype."],
  ["‹ Back to the script", "Every version of a film, and a copy of one (src/film-versions.ts, decision 151), from the list the owner brought on 28 Dec 2026. Not in the prototype."],
  ["The words to hear again haven't been found in the clip's sound yet, so it plays about where they should be, with a little either side.", "Every version of a film, and a copy of one (src/film-versions.ts, decision 151), from the list the owner brought on 28 Dec 2026. Not in the prototype."],
  ["One section at a time", "One section exported or checked by itself (src/ui/pages/film-export.ts, decision 163): the owner, 29 Dec 2026, \"Let me export or check a single section too.\" Not in the prototype."],
  ["Export or check one section by itself. In a film over ten minutes, a section made here is used again when you export the whole film, so it isn't made twice.", "The same."],
  ["Export this section", "The same."],
  ["Check this section", "The same."],
  ["Bigger player", "The film's page, the player as the biggest thing on it (src/ui/film-room.ts, decision 207)."],
  ["Smaller player", "And back to the three columns."],
  ["Open the timeline", "Under the player, by the strip of the whole film (decision 207)."],
  ["Let it land", "A shot's page (src/film-pace.ts, decision 206)."],
  ["Don't hold for it", "Taking it off."],
  ["For your biggest line. Everything stops just before it, it's said with nothing under it, and the picture stays for a moment after.", "What it does, said before it is pressed."],
  ["Black and white", "A shot's page (src/film-tone.ts, decision 204)."],
  ["For a picture that has colour in it. Leave it black and white all through, or have the colour come in: on a word, or slowly if you leave the word empty.", "What it does, said before it is pressed."],
  ["Make it black and white", "The press."],
  ["Let the colour come in", "The press."],
  ["Black and white all through", "What is on the shot now."],
  ["The colour comes in", "What is on the shot now."],
  ["Each for the same time", "A montage with nothing said of what it is for (src/film-montage.ts, decision 205)."],
  ["Building up: each picture is on for less time than the one before it", "What a montage is for."],
  ["A list: each picture comes up as the thing it shows is named", "What a montage is for."],
  ["Time passing: each picture melts into the next", "What a montage is for."],
  ["Then and now: a line crosses the screen, and the same place later is behind it", "What a montage is for."],
  ["The shot's pictures, cut through one after another. Say what it's for and it paces itself.", "How a shot is told (src/ui/pages/film-shot.ts, decision 205)."],
  ["Make it catch as it starts", "A stutter on a shot's page (src/film-stutter.ts, decision 139)."],
  ["Take the catch off", "And taking it off."],
  ["Its first quarter second plays three times, then it goes on. For one hard moment.", "What it does, said before it is pressed."],
  ["Say how you want it cut.", "The landing page (src/ui/pages/landing.ts, decision 144), from the rough the owner said \"Go ahead\" to on 28 Dec 2026. What it says works is checked in test/landing.test.ts."],
  ["Write the script and paste the clips you want to use. Aldershot cuts them together, and you change the film by telling it what to do.", "The landing page (src/ui/pages/landing.ts, decision 144), from the rough the owner said \"Go ahead\" to on 28 Dec 2026. What it says works is checked in test/landing.test.ts."],
  ["The picture stops where he had got to and the colour drains out of it, for as long as you're talking.", "The landing page (src/ui/pages/landing.ts, decision 144), from the rough the owner said \"Go ahead\" to on 28 Dec 2026. What it says works is checked in test/landing.test.ts."],
  ["Freeze him there", "The landing page (src/ui/pages/landing.ts, decision 144), from the rough the owner said \"Go ahead\" to on 28 Dec 2026. What it says works is checked in test/landing.test.ts."],
  ["Line their faces up", "The landing page (src/ui/pages/landing.ts, decision 144), from the rough the owner said \"Go ahead\" to on 28 Dec 2026. What it says works is checked in test/landing.test.ts."],
  ["Run back “exactly as you judge it”", "The landing page (src/ui/pages/landing.ts, decision 144), from the rough the owner said \"Go ahead\" to on 28 Dec 2026. What it says works is checked in test/landing.test.ts."],
  ["Put a ring round his face that says “Howard”", "The landing page (src/ui/pages/landing.ts, decision 144), from the rough the owner said \"Go ahead\" to on 28 Dec 2026. What it says works is checked in test/landing.test.ts."],
  ["Make her stutter", "The landing page (src/ui/pages/landing.ts, decision 144), from the rough the owner said \"Go ahead\" to on 28 Dec 2026. What it says works is checked in test/landing.test.ts."],
  ["Every clip here was cut in Aldershot, from films made around 1950, in the Prelinger Archives. They are in the public domain.", "The landing page (src/ui/pages/landing.ts, decision 144), from the rough the owner said \"Go ahead\" to on 28 Dec 2026. What it says works is checked in test/landing.test.ts."],
  ["Everything you can say is in the manual", "The landing page (src/ui/pages/landing.ts, decision 144), from the rough the owner said \"Go ahead\" to on 28 Dec 2026. What it says works is checked in test/landing.test.ts."],
  ["You see every change it makes.", "The landing page (src/ui/pages/landing.ts, decision 144), from the rough the owner said \"Go ahead\" to on 28 Dec 2026. What it says works is checked in test/landing.test.ts."],
  ["When you ask for something, each change plays on the shot it was made to. Keep the ones you like and undo the rest.", "The landing page (src/ui/pages/landing.ts, decision 144), from the rough the owner said \"Go ahead\" to on 28 Dec 2026. What it says works is checked in test/landing.test.ts."],
  ["Jumps in on “exactly”", "The landing page (src/ui/pages/landing.ts, decision 144), from the rough the owner said \"Go ahead\" to on 28 Dec 2026. What it says works is checked in test/landing.test.ts."],
  ["Moves “She has been on the telephone since dinner.” to after “This is Howard.”", "The landing page (src/ui/pages/landing.ts, decision 144), from the rough the owner said \"Go ahead\" to on 28 Dec 2026. What it says works is checked in test/landing.test.ts."],
  ["Takes out “Then it is morning.”", "The landing page (src/ui/pages/landing.ts, decision 144), from the rough the owner said \"Go ahead\" to on 28 Dec 2026. What it says works is checked in test/landing.test.ts."],
  ["Start with whatever you have.", "The landing page (src/ui/pages/landing.ts, decision 144), from the rough the owner said \"Go ahead\" to on 28 Dec 2026. What it says works is checked in test/landing.test.ts."],
  ["nothing backs this yet", "The landing page (src/ui/pages/landing.ts, decision 144), from the rough the owner said \"Go ahead\" to on 28 Dec 2026. What it says works is checked in test/landing.test.ts."],
  ["A sentence", "The landing page (src/ui/pages/landing.ts, decision 144), from the rough the owner said \"Go ahead\" to on 28 Dec 2026. What it says works is checked in test/landing.test.ts."],
  ["Say what it's about. Aldershot researches it and writes the script with you.", "The landing page (src/ui/pages/landing.ts, decision 144), from the rough the owner said \"Go ahead\" to on 28 Dec 2026. What it says works is checked in test/landing.test.ts."],
  ["a clip of a field, 1936", "The landing page (src/ui/pages/landing.ts, decision 144), from the rough the owner said \"Go ahead\" to on 28 Dec 2026. What it says works is checked in test/landing.test.ts."],
  ["find something for this", "The landing page (src/ui/pages/landing.ts, decision 144), from the rough the owner said \"Go ahead\" to on 28 Dec 2026. What it says works is checked in test/landing.test.ts."],
  ["Wheat paid.", "The landing page (src/ui/pages/landing.ts, decision 144), from the rough the owner said \"Go ahead\" to on 28 Dec 2026. What it says works is checked in test/landing.test.ts."],
  ["Each paragraph becomes a shot, as long as it takes to say.", "The landing page (src/ui/pages/landing.ts, decision 144), from the rough the owner said \"Go ahead\" to on 28 Dec 2026. What it says works is checked in test/landing.test.ts."],
  ["youtube.com, 12:04 to 12:19", "The landing page (src/ui/pages/landing.ts, decision 144), from the rough the owner said \"Go ahead\" to on 28 Dec 2026. What it says works is checked in test/landing.test.ts."],
  ["“I saw it coming across the field”", "The landing page (src/ui/pages/landing.ts, decision 144), from the rough the owner said \"Go ahead\" to on 28 Dec 2026. What it says works is checked in test/landing.test.ts."],
  ["Who took this photograph?", "The landing page (src/ui/pages/landing.ts, decision 144), from the rough the owner said \"Go ahead\" to on 28 Dec 2026. What it says works is checked in test/landing.test.ts."],
  ["A pile of links and notes", "The landing page (src/ui/pages/landing.ts, decision 144), from the rough the owner said \"Go ahead\" to on 28 Dec 2026. What it says works is checked in test/landing.test.ts."],
  ["Collect first. Write the script from it when you're ready.", "The landing page (src/ui/pages/landing.ts, decision 144), from the rough the owner said \"Go ahead\" to on 28 Dec 2026. What it says works is checked in test/landing.test.ts."],
  ["A long recording", "The landing page (src/ui/pages/landing.ts, decision 144), from the rough the owner said \"Go ahead\" to on 28 Dec 2026. What it says works is checked in test/landing.test.ts."],
  ["It finds the parts worth keeping and tells you why it picked each one.", "The landing page (src/ui/pages/landing.ts, decision 144), from the rough the owner said \"Go ahead\" to on 28 Dec 2026. What it says works is checked in test/landing.test.ts."],
  ["Photograph by Dorothea Lange, 1938. Library of Congress.", "The landing page (src/ui/pages/landing.ts, decision 144), from the rough the owner said \"Go ahead\" to on 28 Dec 2026. What it says works is checked in test/landing.test.ts."],
  ["It finds real footage, and keeps where it came from.", "The landing page (src/ui/pages/landing.ts, decision 144), from the rough the owner said \"Go ahead\" to on 28 Dec 2026. What it says works is checked in test/landing.test.ts."],
  ["Scout looks through public archives, old films, the news and podcasts for what a line needs. The source stays with the shot, on screen and in the credits. When nothing backs a line, he says so.", "The landing page (src/ui/pages/landing.ts, decision 144), from the rough the owner said \"Go ahead\" to on 28 Dec 2026. What it says works is checked in test/landing.test.ts."],
  ["Take the film with you.", "The landing page (src/ui/pages/landing.ts, decision 144), from the rough the owner said \"Go ahead\" to on 28 Dec 2026. What it says works is checked in test/landing.test.ts."],
  ["Finish it here, or carry on in your own editor.", "The landing page (src/ui/pages/landing.ts, decision 144), from the rough the owner said \"Go ahead\" to on 28 Dec 2026. What it says works is checked in test/landing.test.ts."],
  ["The video", "The landing page (src/ui/pages/landing.ts, decision 144), from the rough the owner said \"Go ahead\" to on 28 Dec 2026. What it says works is checked in test/landing.test.ts."],
  ["1080p, with captions if you want them.", "The landing page (src/ui/pages/landing.ts, decision 144), from the rough the owner said \"Go ahead\" to on 28 Dec 2026. What it says works is checked in test/landing.test.ts."],
  ["As files, ready to paste.", "The landing page (src/ui/pages/landing.ts, decision 144), from the rough the owner said \"Go ahead\" to on 28 Dec 2026. What it says works is checked in test/landing.test.ts."],
  ["The sources", "The landing page (src/ui/pages/landing.ts, decision 144), from the rough the owner said \"Go ahead\" to on 28 Dec 2026. What it says works is checked in test/landing.test.ts."],
  ["A list of what backs each line.", "The landing page (src/ui/pages/landing.ts, decision 144), from the rough the owner said \"Go ahead\" to on 28 Dec 2026. What it says works is checked in test/landing.test.ts."],
  ["You pay Anthropic for the thinking, at their price, and nothing to us. Plain changes to a film use no thinking and cost nothing.", "The landing page (src/ui/pages/landing.ts, decision 144), from the rough the owner said \"Go ahead\" to on 28 Dec 2026. What it says works is checked in test/landing.test.ts."],
  ["A free account comes with", "The landing page (src/ui/pages/landing.ts, decision 144), from the rough the owner said \"Go ahead\" to on 28 Dec 2026. What it says works is checked in test/landing.test.ts."],
  ["Writing, directing and the conversation, on your key", "The landing page (src/ui/pages/landing.ts, decision 144), from the rough the owner said \"Go ahead\" to on 28 Dec 2026. What it says works is checked in test/landing.test.ts."],
  ["will buy more footage, more exporting and 4K.", "The landing page (src/ui/pages/landing.ts, decision 144), from the rough the owner said \"Go ahead\" to on 28 Dec 2026. What it says works is checked in test/landing.test.ts."],
  ["No. You choose how the film is told: with words on screen, with your voice over the pictures, or with you on camera.", "The landing page (src/ui/pages/landing.ts, decision 144), from the rough the owner said \"Go ahead\" to on 28 Dec 2026. What it says works is checked in test/landing.test.ts."],
  ["No. Say what you want in a sentence. If you do know how to edit, every shot also has its own page, with every setting on it.", "The landing page (src/ui/pages/landing.ts, decision 144), from the rough the owner said \"Go ahead\" to on 28 Dec 2026. What it says works is checked in test/landing.test.ts."],
  ["Scout looks for it. Until there is something real, a sketch stands in, so the film always plays from beginning to end.", "The landing page (src/ui/pages/landing.ts, decision 144), from the rough the owner said \"Go ahead\" to on 28 Dec 2026. What it says works is checked in test/landing.test.ts."],
  ["Your own, anything in the public domain or openly licensed, and other people's clips by link and credit, the way commentary videos use them. You're told when something isn't cleared.", "The landing page (src/ui/pages/landing.ts, decision 144), from the rough the owner said \"Go ahead\" to on 28 Dec 2026. What it says works is checked in test/landing.test.ts."],
  ["Can I work on it from Claude?", "The landing page (src/ui/pages/landing.ts, decision 144), from the rough the owner said \"Go ahead\" to on 28 Dec 2026. What it says works is checked in test/landing.test.ts."],
  ["Yes. Connect your own Claude chat and it can write a film, look at it and change it with you.", "The landing page (src/ui/pages/landing.ts, decision 144), from the rough the owner said \"Go ahead\" to on 28 Dec 2026. What it says works is checked in test/landing.test.ts."],
  ["Can it publish to YouTube?", "The landing page (src/ui/pages/landing.ts, decision 144), from the rough the owner said \"Go ahead\" to on 28 Dec 2026. What it says works is checked in test/landing.test.ts."],
  ["Not yet. You export the video and upload it yourself.", "The landing page (src/ui/pages/landing.ts, decision 144), from the rough the owner said \"Go ahead\" to on 28 Dec 2026. What it says works is checked in test/landing.test.ts."],
  ["What's your film about?", "The landing page (src/ui/pages/landing.ts, decision 144), from the rough the owner said \"Go ahead\" to on 28 Dec 2026. What it says works is checked in test/landing.test.ts."],
  ["Photographs by Dorothea Lange and Arthur Rothstein, 1936 to 1938, Library of Congress.", "The landing page (src/ui/pages/landing.ts, decision 144), from the rough the owner said \"Go ahead\" to on 28 Dec 2026. What it says works is checked in test/landing.test.ts."],
  ["What Scout found", "What Scout found, in plain words (src/ui/pages/board.ts, decision 142). The owner of Aldershot's language: \"the language you're using is hard to understand\" and \"it seems very coded\". The lab board's words were codes: SOURCED, BALANCE, CROWD, TRACE, GAPS."],
  ["You have", "What Scout found, in plain words (src/ui/pages/board.ts, decision 142). The owner of Aldershot's language: \"the language you're using is hard to understand\" and \"it seems very coded\". The lab board's words were codes: SOURCED, BALANCE, CROWD, TRACE, GAPS."],
  ["For and against", "What Scout found, in plain words (src/ui/pages/board.ts, decision 142). The owner of Aldershot's language: \"the language you're using is hard to understand\" and \"it seems very coded\". The lab board's words were codes: SOURCED, BALANCE, CROWD, TRACE, GAPS."],
  ["Does this change your point?", "What Scout found, in plain words (src/ui/pages/board.ts, decision 142). The owner of Aldershot's language: \"the language you're using is hard to understand\" and \"it seems very coded\". The lab board's words were codes: SOURCED, BALANCE, CROWD, TRACE, GAPS."],
  ["Still missing", "What Scout found, in plain words (src/ui/pages/board.ts, decision 142). The owner of Aldershot's language: \"the language you're using is hard to understand\" and \"it seems very coded\". The lab board's words were codes: SOURCED, BALANCE, CROWD, TRACE, GAPS."],
  ["What Scout couldn't find comes first, because it is the next thing to do.", "What Scout found, in plain words (src/ui/pages/board.ts, decision 142). The owner of Aldershot's language: \"the language you're using is hard to understand\" and \"it seems very coded\". The lab board's words were codes: SOURCED, BALANCE, CROWD, TRACE, GAPS."],
  ["Your point", "What Scout found, in plain words (src/ui/pages/board.ts, decision 142). The owner of Aldershot's language: \"the language you're using is hard to understand\" and \"it seems very coded\". The lab board's words were codes: SOURCED, BALANCE, CROWD, TRACE, GAPS."],
  ["The other side", "What Scout found, in plain words (src/ui/pages/board.ts, decision 142). The owner of Aldershot's language: \"the language you're using is hard to understand\" and \"it seems very coded\". The lab board's words were codes: SOURCED, BALANCE, CROWD, TRACE, GAPS."],
  ["Background", "What Scout found, in plain words (src/ui/pages/board.ts, decision 142). The owner of Aldershot's language: \"the language you're using is hard to understand\" and \"it seems very coded\". The lab board's words were codes: SOURCED, BALANCE, CROWD, TRACE, GAPS."],
  ["People point to it", "What Scout found, in plain words (src/ui/pages/board.ts, decision 142). The owner of Aldershot's language: \"the language you're using is hard to understand\" and \"it seems very coded\". The lab board's words were codes: SOURCED, BALANCE, CROWD, TRACE, GAPS."],
  ["A copy", "What Scout found, in plain words (src/ui/pages/board.ts, decision 142). The owner of Aldershot's language: \"the language you're using is hard to understand\" and \"it seems very coded\". The lab board's words were codes: SOURCED, BALANCE, CROWD, TRACE, GAPS."],
  ["Not in the source", "What Scout found, in plain words (src/ui/pages/board.ts, decision 142). The owner of Aldershot's language: \"the language you're using is hard to understand\" and \"it seems very coded\". The lab board's words were codes: SOURCED, BALANCE, CROWD, TRACE, GAPS."],
  ["You have it", "What Scout found, in plain words (src/ui/pages/board.ts, decision 142). The owner of Aldershot's language: \"the language you're using is hard to understand\" and \"it seems very coded\". The lab board's words were codes: SOURCED, BALANCE, CROWD, TRACE, GAPS."],
  ["Put it in the cut", "What Scout found, in plain words (src/ui/pages/board.ts, decision 142). The owner of Aldershot's language: \"the language you're using is hard to understand\" and \"it seems very coded\". The lab board's words were codes: SOURCED, BALANCE, CROWD, TRACE, GAPS."],
  ["In the cut", "What Scout found, in plain words (src/ui/pages/board.ts, decision 142). The owner of Aldershot's language: \"the language you're using is hard to understand\" and \"it seems very coded\". The lab board's words were codes: SOURCED, BALANCE, CROWD, TRACE, GAPS."],
  ["Have it read", "What Scout found, in plain words (src/ui/pages/board.ts, decision 142). The owner of Aldershot's language: \"the language you're using is hard to understand\" and \"it seems very coded\". The lab board's words were codes: SOURCED, BALANCE, CROWD, TRACE, GAPS."],
  ["It can be fetched for you", "What Scout found, in plain words (src/ui/pages/board.ts, decision 142). The owner of Aldershot's language: \"the language you're using is hard to understand\" and \"it seems very coded\". The lab board's words were codes: SOURCED, BALANCE, CROWD, TRACE, GAPS."],
  ["You would have to bring it in", "What Scout found, in plain words (src/ui/pages/board.ts, decision 142). The owner of Aldershot's language: \"the language you're using is hard to understand\" and \"it seems very coded\". The lab board's words were codes: SOURCED, BALANCE, CROWD, TRACE, GAPS."],
  ["Everything he found, by date", "What Scout found, in plain words (src/ui/pages/board.ts, decision 142). The owner of Aldershot's language: \"the language you're using is hard to understand\" and \"it seems very coded\". The lab board's words were codes: SOURCED, BALANCE, CROWD, TRACE, GAPS."],
  ["Every quote he checked, by the date its source came out.", "What Scout found, in plain words (src/ui/pages/board.ts, decision 142). The owner of Aldershot's language: \"the language you're using is hard to understand\" and \"it seems very coded\". The lab board's words were codes: SOURCED, BALANCE, CROWD, TRACE, GAPS."],
  ["What each part has, by year", "What Scout found, in plain words (src/ui/pages/board.ts, decision 142). The owner of Aldershot's language: \"the language you're using is hard to understand\" and \"it seems very coded\". The lab board's words were codes: SOURCED, BALANCE, CROWD, TRACE, GAPS."],
  ["Open one, record or save it, and add the file: the words are found in it and lined up.", "What Scout found, in plain words (src/ui/pages/board.ts, decision 142). The owner of Aldershot's language: \"the language you're using is hard to understand\" and \"it seems very coded\". The lab board's words were codes: SOURCED, BALANCE, CROWD, TRACE, GAPS."],
  ["Scout looks again each night, and says here in the morning what is new.", "What Scout found, in plain words (src/ui/pages/board.ts, decision 142). The owner of Aldershot's language: \"the language you're using is hard to understand\" and \"it seems very coded\". The lab board's words were codes: SOURCED, BALANCE, CROWD, TRACE, GAPS."],
  ["Scout hasn't looked for anything here yet. When he has, what he found is on this page: every video and page he read, what each one shows, and what says the opposite.", "What Scout found, in plain words (src/ui/pages/board.ts, decision 142). The owner of Aldershot's language: \"the language you're using is hard to understand\" and \"it seems very coded\". The lab board's words were codes: SOURCED, BALANCE, CROWD, TRACE, GAPS."],
  ["What changed", "Watching what was changed in a film (src/ui/pages/film-watch.ts, decision 141), from a mock the owner approved 28 Dec 2026: \"yes this looks good\". Not in the prototype."],
  ["Keep it", "Watching what was changed in a film (src/ui/pages/film-watch.ts, decision 141), from a mock the owner approved 28 Dec 2026: \"yes this looks good\". Not in the prototype."],
  ["See it before", "Watching what was changed in a film (src/ui/pages/film-watch.ts, decision 141), from a mock the owner approved 28 Dec 2026: \"yes this looks good\". Not in the prototype."],
  ["Put it all back", "Watching what was changed in a film (src/ui/pages/film-watch.ts, decision 141), from a mock the owner approved 28 Dec 2026: \"yes this looks good\". Not in the prototype."],
  ["Play this again", "Watching what was changed in a film (src/ui/pages/film-watch.ts, decision 141), from a mock the owner approved 28 Dec 2026: \"yes this looks good\". Not in the prototype."],
  ["Open this when the film is changed", "Watching what was changed in a film (src/ui/pages/film-watch.ts, decision 141), from a mock the owner approved 28 Dec 2026: \"yes this looks good\". Not in the prototype."],
  ["Press a shot, then pull its edges.", "The edges of a shot, pulled by hand on the timeline (src/ui/pages/film-edges.ts, decision 147). Number four of the improvements the owner agreed to, 28 Dec 2026. Not in the prototype, whose timeline is only looked at."],
  ["Undo", "The edges of a shot, pulled by hand on the timeline (src/ui/pages/film-edges.ts, decision 147). Number four of the improvements the owner agreed to, 28 Dec 2026. Not in the prototype, whose timeline is only looked at."],
  ["\u2212", "The edges of a shot, pulled by hand on the timeline (src/ui/pages/film-edges.ts, decision 147). Number four of the improvements the owner agreed to, 28 Dec 2026. Not in the prototype, whose timeline is only looked at."],
  ["+", "The edges of a shot, pulled by hand on the timeline (src/ui/pages/film-edges.ts, decision 147). Number four of the improvements the owner agreed to, 28 Dec 2026. Not in the prototype, whose timeline is only looked at."],
  ["How much room after each line", "A film cut like a video somebody gives it (src/ui/pages/film-rhythm.ts, decision 146). Number three of the improvements the owner agreed to, 28 Dec 2026: \"Cut it like this one\", \"Yeah. Go ahead.\" Not in the prototype."],
  ["Cut it like another video", "A film cut like a video somebody gives it (src/ui/pages/film-rhythm.ts, decision 146). Number three of the improvements the owner agreed to, 28 Dec 2026: \"Cut it like this one\", \"Yeah. Go ahead.\" Not in the prototype."],
  ["Give it a video whose rhythm you like. It measures how long each picture stays and how much quiet is left after somebody speaks, and cuts yours the same way where it can.", "A film cut like a video somebody gives it (src/ui/pages/film-rhythm.ts, decision 146). Number three of the improvements the owner agreed to, 28 Dec 2026: \"Cut it like this one\", \"Yeah. Go ahead.\" Not in the prototype."],
  ["Measure it", "A film cut like a video somebody gives it (src/ui/pages/film-rhythm.ts, decision 146). Number three of the improvements the owner agreed to, 28 Dec 2026: \"Cut it like this one\", \"Yeah. Go ahead.\" Not in the prototype."],
  ["or choose a file", "A film cut like a video somebody gives it (src/ui/pages/film-rhythm.ts, decision 146). Number three of the improvements the owner agreed to, 28 Dec 2026: \"Cut it like this one\", \"Yeah. Go ahead.\" Not in the prototype."],
  ["A YouTube link is fetched by your own computer. An Internet Archive link and a file of yours work too.", "A film cut like a video somebody gives it (src/ui/pages/film-rhythm.ts, decision 146). Number three of the improvements the owner agreed to, 28 Dec 2026: \"Cut it like this one\", \"Yeah. Go ahead.\" Not in the prototype."],
  ["A link to a film on the Internet Archive, or a video file of yours up to 95 MB. A few minutes is enough.", "A film cut like a video somebody gives it (src/ui/pages/film-rhythm.ts, decision 146). Number three of the improvements the owner agreed to, 28 Dec 2026: \"Cut it like this one\", \"Yeah. Go ahead.\" Not in the prototype."],
  ["Theirs, the first minute", "A film cut like a video somebody gives it (src/ui/pages/film-rhythm.ts, decision 146). Number three of the improvements the owner agreed to, 28 Dec 2026: \"Cut it like this one\", \"Yeah. Go ahead.\" Not in the prototype."],
  ["A picture is usually on for", "A film cut like a video somebody gives it (src/ui/pages/film-rhythm.ts, decision 146). Number three of the improvements the owner agreed to, 28 Dec 2026: \"Cut it like this one\", \"Yeah. Go ahead.\" Not in the prototype."],
  ["In the first half minute", "A film cut like a video somebody gives it (src/ui/pages/film-rhythm.ts, decision 146). Number three of the improvements the owner agreed to, 28 Dec 2026: \"Cut it like this one\", \"Yeah. Go ahead.\" Not in the prototype."],
  ["What this changes", "A film cut like a video somebody gives it (src/ui/pages/film-rhythm.ts, decision 146). Number three of the improvements the owner agreed to, 28 Dec 2026: \"Cut it like this one\", \"Yeah. Go ahead.\" Not in the prototype."],
  ["Cut mine like it", "A film cut like a video somebody gives it (src/ui/pages/film-rhythm.ts, decision 146). Number three of the improvements the owner agreed to, 28 Dec 2026: \"Cut it like this one\", \"Yeah. Go ahead.\" Not in the prototype."],
  ["Yours is cut much like it already.", "A film cut like a video somebody gives it (src/ui/pages/film-rhythm.ts, decision 146). Number three of the improvements the owner agreed to, 28 Dec 2026: \"Cut it like this one\", \"Yeah. Go ahead.\" Not in the prototype."],
  ["Still one picture for a long time", "A film cut like a video somebody gives it (src/ui/pages/film-rhythm.ts, decision 146). Number three of the improvements the owner agreed to, 28 Dec 2026: \"Cut it like this one\", \"Yeah. Go ahead.\" Not in the prototype."],
  ["There is nothing on these to cut to. Put another clip under the line.", "A film cut like a video somebody gives it (src/ui/pages/film-rhythm.ts, decision 146). Number three of the improvements the owner agreed to, 28 Dec 2026: \"Cut it like this one\", \"Yeah. Go ahead.\" Not in the prototype."],
  ["Only these measurements are kept. The video itself is deleted.", "A film cut like a video somebody gives it (src/ui/pages/film-rhythm.ts, decision 146). Number three of the improvements the owner agreed to, 28 Dec 2026: \"Cut it like this one\", \"Yeah. Go ahead.\" Not in the prototype."],
  ["Measured before:", "A film cut like a video somebody gives it (src/ui/pages/film-rhythm.ts, decision 146). Number three of the improvements the owner agreed to, 28 Dec 2026: \"Cut it like this one\", \"Yeah. Go ahead.\" Not in the prototype."],
  ["There is sound all the way through theirs, so the quiet after a line couldn't be measured.", "A film cut like a video somebody gives it (src/ui/pages/film-rhythm.ts, decision 146). Number three of the improvements the owner agreed to, 28 Dec 2026: \"Cut it like this one\", \"Yeah. Go ahead.\" Not in the prototype."],
  ["Freeze it", "A clip stopped where he had got to while the narrator talks (src/film-player.ts, decision 108). From the same list: \"Phil stops mid-word, his sound drops away, the colour drains, and it slowly pushes in on his face while you talk\". Not in the prototype."],
  ["Let it play", "A clip stopped where he had got to while the narrator talks (src/film-player.ts, decision 108). From the same list: \"Phil stops mid-word, his sound drops away, the colour drains, and it slowly pushes in on his face while you talk\". Not in the prototype."],
  ["It is stopped on the last frame of the clip before it. The colour goes out of it and it moves in slowly while you talk.", "A clip stopped where he had got to while the narrator talks (src/film-player.ts, decision 108). From the same list: \"Phil stops mid-word, his sound drops away, the colour drains, and it slowly pushes in on his face while you talk\". Not in the prototype."],
  ["As the film has it", "What the music does on one shot, or from it on (src/film-underscore.ts, decision 109), chosen on the shot's page as it is said in a script. From the owner's list of 27 Dec 2026: \"If I could write 'freeze here' or 'bring the music up' on a line, I could direct it from here\". Not in the prototype."],
  ["Up on this shot", "What the music does on one shot, or from it on (src/film-underscore.ts, decision 109), chosen on the shot's page as it is said in a script. From the owner's list of 27 Dec 2026: \"If I could write 'freeze here' or 'bring the music up' on a line, I could direct it from here\". Not in the prototype."],
  ["Down on this shot", "What the music does on one shot, or from it on (src/film-underscore.ts, decision 109), chosen on the shot's page as it is said in a script. From the owner's list of 27 Dec 2026: \"If I could write 'freeze here' or 'bring the music up' on a line, I could direct it from here\". Not in the prototype."],
  ["None on this shot", "What the music does on one shot, or from it on (src/film-underscore.ts, decision 109), chosen on the shot's page as it is said in a script. From the owner's list of 27 Dec 2026: \"If I could write 'freeze here' or 'bring the music up' on a line, I could direct it from here\". Not in the prototype."],
  ["Hold music from here, to the end of the section", "What the music does on one shot, or from it on (src/film-underscore.ts, decision 109), chosen on the shot's page as it is said in a script. From the owner's list of 27 Dec 2026: \"If I could write 'freeze here' or 'bring the music up' on a line, I could direct it from here\". Not in the prototype."],
  ["Back to the film's own from here", "What the music does on one shot, or from it on (src/film-underscore.ts, decision 109), chosen on the shot's page as it is said in a script. From the owner's list of 27 Dec 2026: \"If I could write 'freeze here' or 'bring the music up' on a line, I could direct it from here\". Not in the prototype."],
  ["Comes in", "The shot's page in the order a person needs it (src/ui/pages/film-shot.ts, decision 71): what the shot needs first, how it is made as rows, the film's shots beside it. The canvas draws the shot as a panel of every control; the owner, 24 Dec 2026, shown three drawn ways of it: \"do your research, figure it out. What's the most optimal thing, and do it that way\"."],
  ["On a cut", "The shot's page in the order a person needs it (src/ui/pages/film-shot.ts, decision 71): what the shot needs first, how it is made as rows, the film's shots beside it. The canvas draws the shot as a panel of every control; the owner, 24 Dec 2026, shown three drawn ways of it: \"do your research, figure it out. What's the most optimal thing, and do it that way\"."],
  ["On a dissolve", "The shot's page in the order a person needs it (src/ui/pages/film-shot.ts, decision 71): what the shot needs first, how it is made as rows, the film's shots beside it. The canvas draws the shot as a panel of every control; the owner, 24 Dec 2026, shown three drawn ways of it: \"do your research, figure it out. What's the most optimal thing, and do it that way\"."],
  ["Length", "The shot's page in the order a person needs it (src/ui/pages/film-shot.ts, decision 71): what the shot needs first, how it is made as rows, the film's shots beside it. The canvas draws the shot as a panel of every control; the owner, 24 Dec 2026, shown three drawn ways of it: \"do your research, figure it out. What's the most optimal thing, and do it that way\"."],
  ["Save changes", "The shot's page in the order a person needs it (src/ui/pages/film-shot.ts, decision 71): what the shot needs first, how it is made as rows, the film's shots beside it. The canvas draws the shot as a panel of every control; the owner, 24 Dec 2026, shown three drawn ways of it: \"do your research, figure it out. What's the most optimal thing, and do it that way\"."],
  ["Give this shot a different picture", "The shot's page in the order a person needs it (src/ui/pages/film-shot.ts, decision 71): what the shot needs first, how it is made as rows, the film's shots beside it. The canvas draws the shot as a panel of every control; the owner, 24 Dec 2026, shown three drawn ways of it: \"do your research, figure it out. What's the most optimal thing, and do it that way\"."],
  ["‹ Back to the film", "The shot's page in the order a person needs it (src/ui/pages/film-shot.ts, decision 71): what the shot needs first, how it is made as rows, the film's shots beside it. The canvas draws the shot as a panel of every control; the owner, 24 Dec 2026, shown three drawn ways of it: \"do your research, figure it out. What's the most optimal thing, and do it that way\"."],
  ["Scout hasn’t looked for this one yet. He searches for the real thing and brings back what he finds for you to check.", "Where Scout stands on a shot of something real, on the shot's own page (src/ui/pages/film-shot.ts, decision 71). The owner, 24 Dec 2026, of a row that said \"Found by Scout\" over an empty shot: \"where does Scout come in then?… why would it say that the shot is waiting for a clip if down below it says that it found a clip via Scout?\"."],
  ["Scout is looking for this one now. What he finds comes back here for you to check.", "Where Scout stands on a shot of something real, on the shot's own page (src/ui/pages/film-shot.ts, decision 71). The owner, 24 Dec 2026, of a row that said \"Found by Scout\" over an empty shot: \"where does Scout come in then?… why would it say that the shot is waiting for a clip if down below it says that it found a clip via Scout?\"."],
  ["Scout looked and came back without it.", "Where Scout stands on a shot of something real, on the shot's own page (src/ui/pages/film-shot.ts, decision 71). The owner, 24 Dec 2026, of a row that said \"Found by Scout\" over an empty shot: \"where does Scout come in then?… why would it say that the shot is waiting for a clip if down below it says that it found a clip via Scout?\"."],
  ["Have Scout look for it", "Where Scout stands on a shot of something real, on the shot's own page (src/ui/pages/film-shot.ts, decision 71). The owner, 24 Dec 2026, of a row that said \"Found by Scout\" over an empty shot: \"where does Scout come in then?… why would it say that the shot is waiting for a clip if down below it says that it found a clip via Scout?\"."],
  ["Send Scout again", "Where Scout stands on a shot of something real, on the shot's own page (src/ui/pages/film-shot.ts, decision 71). The owner, 24 Dec 2026, of a row that said \"Found by Scout\" over an empty shot: \"where does Scout come in then?… why would it say that the shot is waiting for a clip if down below it says that it found a clip via Scout?\"."],
  ["Or bring it in yourself now:", "Where Scout stands on a shot of something real, on the shot's own page (src/ui/pages/film-shot.ts, decision 71). The owner, 24 Dec 2026, of a row that said \"Found by Scout\" over an empty shot: \"where does Scout come in then?… why would it say that the shot is waiting for a clip if down below it says that it found a clip via Scout?\"."],
  ["Something real, not found yet", "Where Scout stands on a shot of something real, on the shot's own page (src/ui/pages/film-shot.ts, decision 71). The owner, 24 Dec 2026, of a row that said \"Found by Scout\" over an empty shot: \"where does Scout come in then?… why would it say that the shot is waiting for a clip if down below it says that it found a clip via Scout?\"."],
  ["Something real, Scout is looking", "Where Scout stands on a shot of something real, on the shot's own page (src/ui/pages/film-shot.ts, decision 71). The owner, 24 Dec 2026, of a row that said \"Found by Scout\" over an empty shot: \"where does Scout come in then?… why would it say that the shot is waiting for a clip if down below it says that it found a clip via Scout?\"."],
  ["Aldershot draws this one for you.", "Where Scout stands on a shot of something real, on the shot's own page (src/ui/pages/film-shot.ts, decision 71). The owner, 24 Dec 2026, of a row that said \"Found by Scout\" over an empty shot: \"where does Scout come in then?… why would it say that the shot is waiting for a clip if down below it says that it found a clip via Scout?\"."],
  ["This shot", "The panel a shot opens in beside the film (src/ui/pages/film-player.ts, decision 72), from the drawn way the owner chose on 24 Dec 2026 (\"Shot beside the film\"): its name, the way to its own page, and the way out."],
  ["Open as a full page", "The panel a shot opens in beside the film (src/ui/pages/film-player.ts, decision 72), from the drawn way the owner chose on 24 Dec 2026 (\"Shot beside the film\"): its name, the way to its own page, and the way out."],
  ["Close", "The panel a shot opens in beside the film (src/ui/pages/film-player.ts, decision 72), from the drawn way the owner chose on 24 Dec 2026 (\"Shot beside the film\"): its name, the way to its own page, and the way out."],
  ["A clip", "What a shot's Picture row says when a clip or a photo is on it (src/ui/pages/film-shot.ts, decision 73): it said \"Found by Scout\" over a clip from NASA's library that the person chose, with a recommendation of something else under it, on the first real clip put on \"The moon child\" (24 Dec 2026)."],
  ["A photo", "What a shot's Picture row says when a clip or a photo is on it (src/ui/pages/film-shot.ts, decision 73): it said \"Found by Scout\" over a clip from NASA's library that the person chose, with a recommendation of something else under it, on the first real clip put on \"The moon child\" (24 Dec 2026)."],
  ["Until it has one, this section’s scene plays here.", "A shot changed after its section's scene was made, still empty (src/ui/pages/film-shot.ts, decision 73): the scene goes on playing in its place, and its page says so. Found on \"The moon child\", 24 Dec 2026: a shot changed to something real inside a scene said \"the picture is in\" over an empty frame."],
  ["Over the same picture", "On a shot in the list beside a shot's page that plays over the same picture as the one above it (src/ui/pages/film-shot.ts, decision 71). The owner, 24 Dec 2026, of the same words four times down the list: \"why is the text all the same here?\"."],
  ["Scout couldn’t look. Something broke on our side, and it’s been written down for us to fix.", "Where Scout stands on a shot when his run broke (src/ui/pages/film-shot.ts, decision 71). His first real run on an account with its own key died in two minutes and the shot said he was looking for an hour (24 Dec 2026)."],
  ["What Scout found", "What Scout found for a shot and can't check himself, for the person to hear (src/scout-unheard.ts, decision 74), put as the quote search puts its own. The owner, 24 Dec 2026, told ten of his eleven sources had no transcript and would be thrown away: \"go ahead\"."],
  ["Nobody has listened to these. Scout found them and can't hear what's in them. Open one and hear it before you keep it.", "What Scout found for a shot and can't check himself, for the person to hear (src/scout-unheard.ts, decision 74), put as the quote search puts its own. The owner, 24 Dec 2026, told ten of his eleven sources had no transcript and would be thrown away: \"go ahead\"."],
  ["Scout found some that could be it, and can't listen to them himself. Open one and hear it.", "What Scout found for a shot and can't check himself, for the person to hear (src/scout-unheard.ts, decision 74), put as the quote search puts its own. The owner, 24 Dec 2026, told ten of his eleven sources had no transcript and would be thrown away: \"go ahead\"."],
  ["See what Scout found", "What Scout found for a shot and can't check himself, for the person to hear (src/scout-unheard.ts, decision 74), put as the quote search puts its own. The owner, 24 Dec 2026, told ten of his eleven sources had no transcript and would be thrown away: \"go ahead\"."],
  ["Links nobody has listened to yet.", "What Scout found for a shot and can't check himself, for the person to hear (src/scout-unheard.ts, decision 74), put as the quote search puts its own. The owner, 24 Dec 2026, told ten of his eleven sources had no transcript and would be thrown away: \"go ahead\"."],
  ["Change the script", "Changing a film's whole script (src/film-swap.ts, decision 75), which the canvas has no page for: its film has one script for good. The owner, 25 Dec 2026: \"Could you change the entire script and maybe utilize certain video clips that you've already got here and certain text\", and, asked if he wanted it built: \"go ahead\"."],
  ["This is the script as it is now. Change it here, or paste a new one over it. You'll see what it does to the film before anything changes.", "Changing a film's whole script (src/film-swap.ts, decision 75), which the canvas has no page for: its film has one script for good. The owner, 25 Dec 2026: \"Could you change the entire script and maybe utilize certain video clips that you've already got here and certain text\", and, asked if he wanted it built: \"go ahead\"."],
  ["See what changes", "Changing a film's whole script (src/film-swap.ts, decision 75), which the canvas has no page for: its film has one script for good. The owner, 25 Dec 2026: \"Could you change the entire script and maybe utilize certain video clips that you've already got here and certain text\", and, asked if he wanted it built: \"go ahead\"."],
  ["Use this script", "Changing a film's whole script (src/film-swap.ts, decision 75), which the canvas has no page for: its film has one script for good. The owner, 25 Dec 2026: \"Could you change the entire script and maybe utilize certain video clips that you've already got here and certain text\", and, asked if he wanted it built: \"go ahead\"."],
  ["Nothing is deleted. You can put the old script back with one press.", "Changing a film's whole script (src/film-swap.ts, decision 75), which the canvas has no page for: its film has one script for good. The owner, 25 Dec 2026: \"Could you change the entire script and maybe utilize certain video clips that you've already got here and certain text\", and, asked if he wanted it built: \"go ahead\"."],
  ["That's the script the film has now. Nothing would change.", "Changing a film's whole script (src/film-swap.ts, decision 75), which the canvas has no page for: its film has one script for good. The owner, 25 Dec 2026: \"Could you change the entire script and maybe utilize certain video clips that you've already got here and certain text\", and, asked if he wanted it built: \"go ahead\"."],
  ["Set aside", "Changing a film's whole script (src/film-swap.ts, decision 75), which the canvas has no page for: its film has one script for good. The owner, 25 Dec 2026: \"Could you change the entire script and maybe utilize certain video clips that you've already got here and certain text\", and, asked if he wanted it built: \"go ahead\"."],
  ["The new script has no place for these. They're kept, and their clips can go on another shot.", "Changing a film's whole script (src/film-swap.ts, decision 75), which the canvas has no page for: its film has one script for good. The owner, 25 Dec 2026: \"Could you change the entire script and maybe utilize certain video clips that you've already got here and certain text\", and, asked if he wanted it built: \"go ahead\"."],
  ["Nothing changes here", "Changing a film's whole script (src/film-swap.ts, decision 75), which the canvas has no page for: its film has one script for good. The owner, 25 Dec 2026: \"Could you change the entire script and maybe utilize certain video clips that you've already got here and certain text\", and, asked if he wanted it built: \"go ahead\"."],
  ["Told as one scene until now, and not any more, because its lines changed. It goes back to separate shots, and you can make it a scene again:", "Changing a film's whole script (src/film-swap.ts, decision 75), which the canvas has no page for: its film has one script for good. The owner, 25 Dec 2026: \"Could you change the entire script and maybe utilize certain video clips that you've already got here and certain text\", and, asked if he wanted it built: \"go ahead\"."],
  ["The script before this one", "Changing a film's whole script (src/film-swap.ts, decision 75), which the canvas has no page for: its film has one script for good. The owner, 25 Dec 2026: \"Could you change the entire script and maybe utilize certain video clips that you've already got here and certain text\", and, asked if he wanted it built: \"go ahead\"."],
  ["Put it back", "Changing a film's whole script (src/film-swap.ts, decision 75), which the canvas has no page for: its film has one script for good. The owner, 25 Dec 2026: \"Could you change the entire script and maybe utilize certain video clips that you've already got here and certain text\", and, asked if he wanted it built: \"go ahead\"."],
  ["With everything that was on it. This one is kept too, so you can come back to it.", "Changing a film's whole script (src/film-swap.ts, decision 75), which the canvas has no page for: its film has one script for good. The owner, 25 Dec 2026: \"Could you change the entire script and maybe utilize certain video clips that you've already got here and certain text\", and, asked if he wanted it built: \"go ahead\"."],
  ["Clips set aside", "Changing a film's whole script (src/film-swap.ts, decision 75), which the canvas has no page for: its film has one script for good. The owner, 25 Dec 2026: \"Could you change the entire script and maybe utilize certain video clips that you've already got here and certain text\", and, asked if he wanted it built: \"go ahead\"."],
  ["These were on lines the script no longer has. Put one on a shot and it plays there.", "Changing a film's whole script (src/film-swap.ts, decision 75), which the canvas has no page for: its film has one script for good. The owner, 25 Dec 2026: \"Could you change the entire script and maybe utilize certain video clips that you've already got here and certain text\", and, asked if he wanted it built: \"go ahead\"."],
  ["Put it on", "Changing a film's whole script (src/film-swap.ts, decision 75), which the canvas has no page for: its film has one script for good. The owner, 25 Dec 2026: \"Could you change the entire script and maybe utilize certain video clips that you've already got here and certain text\", and, asked if he wanted it built: \"go ahead\"."],
  ["Edit all of it at once, or paste a new one. Every line that's still there keeps its clip, its picture and its recording.", "Changing a film's whole script (src/film-swap.ts, decision 75), which the canvas has no page for: its film has one script for good. The owner, 25 Dec 2026: \"Could you change the entire script and maybe utilize certain video clips that you've already got here and certain text\", and, asked if he wanted it built: \"go ahead\"."],
  ["New", "Changing a film's whole script (src/film-swap.ts, decision 75), which the canvas has no page for: its film has one script for good. The owner, 25 Dec 2026: \"Could you change the entire script and maybe utilize certain video clips that you've already got here and certain text\", and, asked if he wanted it built: \"go ahead\"."],
  ["Reworded", "Changing a film's whole script (src/film-swap.ts, decision 75), which the canvas has no page for: its film has one script for good. The owner, 25 Dec 2026: \"Could you change the entire script and maybe utilize certain video clips that you've already got here and certain text\", and, asked if he wanted it built: \"go ahead\"."],
  ["The last one you worked on", "The Projects page in each project's own colour (src/ui/pages/home-projects.ts, decision 76). The owner, 25 Dec 2026: \"all the projects look the same, some are labeled similar so its like i dont even know which one is which or what is new or anything\"; shown three rough versions, \"you decide\"."],
  ["Keep going", "The Projects page in each project's own colour (src/ui/pages/home-projects.ts, decision 76). The owner, 25 Dec 2026: \"all the projects look the same, some are labeled similar so its like i dont even know which one is which or what is new or anything\"; shown three rough versions, \"you decide\"."],
  ["Older", "The Projects page in each project's own colour (src/ui/pages/home-projects.ts, decision 76). The owner, 25 Dec 2026: \"all the projects look the same, some are labeled similar so its like i dont even know which one is which or what is new or anything\"; shown three rough versions, \"you decide\"."],
  ["Use this shot as the project's picture", "The Projects page in each project's own colour (src/ui/pages/home-projects.ts, decision 76). The owner, 25 Dec 2026: \"all the projects look the same, some are labeled similar so its like i dont even know which one is which or what is new or anything\"; shown three rough versions, \"you decide\"."],
  ["This shot is the project's picture.", "The Projects page in each project's own colour (src/ui/pages/home-projects.ts, decision 76). The owner, 25 Dec 2026: \"all the projects look the same, some are labeled similar so its like i dont even know which one is which or what is new or anything\"; shown three rough versions, \"you decide\"."],
  ["Worked it out with Claude?", "Pasting a finished package from Claude (src/film-cues.ts, decision 77). The owner, 25 Dec 2026: \"i'm going to be doing most of the heavy lifting with claude in those sessions… and then give the final script, with all the links and everything already done\"."],
  ["Copy this into that chat. It gives you back the whole film, with every clip, its link and its times, ready to paste into the box. Each clip lands on the line it was found for.", "Pasting a finished package from Claude (src/film-cues.ts, decision 77). The owner, 25 Dec 2026: \"i'm going to be doing most of the heavy lifting with claude in those sessions… and then give the final script, with all the links and everything already done\"."],
  ["Copy the instructions", "Pasting a finished package from Claude (src/film-cues.ts, decision 77). The owner, 25 Dec 2026: \"i'm going to be doing most of the heavy lifting with claude in those sessions… and then give the final script, with all the links and everything already done\"."],
  ["Copied", "Pasting a finished package from Claude (src/film-cues.ts, decision 77). The owner, 25 Dec 2026: \"i'm going to be doing most of the heavy lifting with claude in those sessions… and then give the final script, with all the links and everything already done\"."],
  ["What is seen goes in square brackets under the words it goes with, like this:", "Pasting a finished package from Claude (src/film-cues.ts, decision 77). The owner, 25 Dec 2026: \"i'm going to be doing most of the heavy lifting with claude in those sessions… and then give the final script, with all the links and everything already done\"."],
  ["[clip: what is seen | https://link | 1:02-1:20 | who owns it]", "Pasting a finished package from Claude (src/film-cues.ts, decision 77). The owner, 25 Dec 2026: \"i'm going to be doing most of the heavy lifting with claude in those sessions… and then give the final script, with all the links and everything already done\"."],
  ["Your script says:", "Pasting a finished package from Claude (src/film-cues.ts, decision 77). The owner, 25 Dec 2026: \"i'm going to be doing most of the heavy lifting with claude in those sessions… and then give the final script, with all the links and everything already done\"."],
  ["New clip", "A clip the pasted script brings, on the page that says what a new script does (src/film-cues.ts, decision 77)."],
  ["Sort a pile into a film", "Sorting a pile of notes, documents and links into a script (src/pile.ts, decision 78). The owner, 25 Dec 2026: \"what if i have a bunch of documents etc could it sort it all out as you would\"."],
  ["Put in everything you have for one film: research, notes, old drafts, a storyboard, a list of links. Claude sorts it into a script, with each clip on the line it goes with, and keeps the rest beside it.", "Sorting a pile of notes, documents and links into a script (src/pile.ts, decision 78). The owner, 25 Dec 2026: \"what if i have a bunch of documents etc could it sort it all out as you would\"."],
  ["Drop files here", "Sorting a pile of notes, documents and links into a script (src/pile.ts, decision 78). The owner, 25 Dec 2026: \"what if i have a bunch of documents etc could it sort it all out as you would\"."],
  ["Choose files", "Sorting a pile of notes, documents and links into a script (src/pile.ts, decision 78). The owner, 25 Dec 2026: \"what if i have a bunch of documents etc could it sort it all out as you would\"."],
  ["Word, PDF, text, web pages and spreadsheets", "Sorting a pile of notes, documents and links into a script (src/pile.ts, decision 78). The owner, 25 Dec 2026: \"what if i have a bunch of documents etc could it sort it all out as you would\"."],
  ["Or paste anything", "Sorting a pile of notes, documents and links into a script (src/pile.ts, decision 78). The owner, 25 Dec 2026: \"what if i have a bunch of documents etc could it sort it all out as you would\"."],
  ["Put it in the pile", "Sorting a pile of notes, documents and links into a script (src/pile.ts, decision 78). The owner, 25 Dec 2026: \"what if i have a bunch of documents etc could it sort it all out as you would\"."],
  ["Add more", "Sorting a pile of notes, documents and links into a script (src/pile.ts, decision 78). The owner, 25 Dec 2026: \"what if i have a bunch of documents etc could it sort it all out as you would\"."],
  ["Your piles", "Sorting a pile of notes, documents and links into a script (src/pile.ts, decision 78). The owner, 25 Dec 2026: \"what if i have a bunch of documents etc could it sort it all out as you would\"."],
  ["Sort it", "Sorting a pile of notes, documents and links into a script (src/pile.ts, decision 78). The owner, 25 Dec 2026: \"what if i have a bunch of documents etc could it sort it all out as you would\"."],
  ["Your words stay as you wrote them. Claude only says where each piece goes. Anything it can't place is shown to you.", "Sorting a pile of notes, documents and links into a script (src/pile.ts, decision 78). The owner, 25 Dec 2026: \"what if i have a bunch of documents etc could it sort it all out as you would\"."],
  ["Sorting runs on your own Claude key, and there isn't one on your account yet.", "Sorting a pile of notes, documents and links into a script (src/pile.ts, decision 78). The owner, 25 Dec 2026: \"what if i have a bunch of documents etc could it sort it all out as you would\"."],
  ["Add it in Settings", "Sorting a pile of notes, documents and links into a script (src/pile.ts, decision 78). The owner, 25 Dec 2026: \"what if i have a bunch of documents etc could it sort it all out as you would\"."],
  ["This one is already a finished script:", "Sorting a pile of notes, documents and links into a script (src/pile.ts, decision 78). The owner, 25 Dec 2026: \"what if i have a bunch of documents etc could it sort it all out as you would\"."],
  ["It can be used as it is. There's nothing to sort and nothing to pay.", "Sorting a pile of notes, documents and links into a script (src/pile.ts, decision 78). The owner, 25 Dec 2026: \"what if i have a bunch of documents etc could it sort it all out as you would\"."],
  ["Use it as it is", "Sorting a pile of notes, documents and links into a script (src/pile.ts, decision 78). The owner, 25 Dec 2026: \"what if i have a bunch of documents etc could it sort it all out as you would\"."],
  ["Claude is sorting it", "Sorting a pile of notes, documents and links into a script (src/pile.ts, decision 78). The owner, 25 Dec 2026: \"what if i have a bunch of documents etc could it sort it all out as you would\"."],
  ["Claude is writing a first draft", "Sorting a pile of notes, documents and links into a script (src/pile.ts, decision 78). The owner, 25 Dec 2026: \"what if i have a bunch of documents etc could it sort it all out as you would\"."],
  ["A big pile takes a few minutes. You can close this page and come back.", "Sorting a pile of notes, documents and links into a script (src/pile.ts, decision 78). The owner, 25 Dec 2026: \"what if i have a bunch of documents etc could it sort it all out as you would\"."],
  ["The script", "Sorting a pile of notes, documents and links into a script (src/pile.ts, decision 78). The owner, 25 Dec 2026: \"what if i have a bunch of documents etc could it sort it all out as you would\"."],
  ["There's no script in here yet, only notes", "Sorting a pile of notes, documents and links into a script (src/pile.ts, decision 78). The owner, 25 Dec 2026: \"what if i have a bunch of documents etc could it sort it all out as you would\"."],
  ["Claude can write a first draft from them, for you to change. It uses what's in your notes and nothing else, and marks what still needs checking.", "Sorting a pile of notes, documents and links into a script (src/pile.ts, decision 78). The owner, 25 Dec 2026: \"what if i have a bunch of documents etc could it sort it all out as you would\"."],
  ["Write a first draft", "Sorting a pile of notes, documents and links into a script (src/pile.ts, decision 78). The owner, 25 Dec 2026: \"what if i have a bunch of documents etc could it sort it all out as you would\"."],
  ["Write a new draft from the notes instead", "Sorting a pile of notes, documents and links into a script (src/pile.ts, decision 78). The owner, 25 Dec 2026: \"what if i have a bunch of documents etc could it sort it all out as you would\"."],
  ["Your own words stay here too, and you can switch between the two.", "Sorting a pile of notes, documents and links into a script (src/pile.ts, decision 78). The owner, 25 Dec 2026: \"what if i have a bunch of documents etc could it sort it all out as you would\"."],
  ["Your own words", "Sorting a pile of notes, documents and links into a script (src/pile.ts, decision 78). The owner, 25 Dec 2026: \"what if i have a bunch of documents etc could it sort it all out as you would\"."],
  ["Claude's draft", "Sorting a pile of notes, documents and links into a script (src/pile.ts, decision 78). The owner, 25 Dec 2026: \"what if i have a bunch of documents etc could it sort it all out as you would\"."],
  ["Claude wrote this from your notes. Anything marked [check: …] isn't in them. Fix or remove each mark before you make the film.", "Sorting a pile of notes, documents and links into a script (src/pile.ts, decision 78). The owner, 25 Dec 2026: \"what if i have a bunch of documents etc could it sort it all out as you would\"."],
  ["Make it a film", "Sorting a pile of notes, documents and links into a script (src/pile.ts, decision 78). The owner, 25 Dec 2026: \"what if i have a bunch of documents etc could it sort it all out as you would\"."],
  ["What it's called", "Sorting a pile of notes, documents and links into a script (src/pile.ts, decision 78). The owner, 25 Dec 2026: \"what if i have a bunch of documents etc could it sort it all out as you would\"."],
  ["Or put it into a film you have", "Sorting a pile of notes, documents and links into a script (src/pile.ts, decision 78). The owner, 25 Dec 2026: \"what if i have a bunch of documents etc could it sort it all out as you would\"."],
  ["See what changes", "Sorting a pile of notes, documents and links into a script (src/pile.ts, decision 78). The owner, 25 Dec 2026: \"what if i have a bunch of documents etc could it sort it all out as you would\"."],
  ["Everything in the pile is in the script.", "Sorting a pile of notes, documents and links into a script (src/pile.ts, decision 78). The owner, 25 Dec 2026: \"what if i have a bunch of documents etc could it sort it all out as you would\"."],
  ["Add to the script", "Sorting a pile of notes, documents and links into a script (src/pile.ts, decision 78). The owner, 25 Dec 2026: \"what if i have a bunch of documents etc could it sort it all out as you would\"."],
  ["Added", "Sorting a pile of notes, documents and links into a script (src/pile.ts, decision 78). The owner, 25 Dec 2026: \"what if i have a bunch of documents etc could it sort it all out as you would\"."],
  ["Start again with the same pile", "Sorting a pile of notes, documents and links into a script (src/pile.ts, decision 78). The owner, 25 Dec 2026: \"what if i have a bunch of documents etc could it sort it all out as you would\"."],
  ["Makes a new pile with the same things in it, so you can add to it or sort it again. This one stays.", "Sorting a pile of notes, documents and links into a script (src/pile.ts, decision 78). The owner, 25 Dec 2026: \"what if i have a bunch of documents etc could it sort it all out as you would\"."],
  ["Put this pile away", "Sorting a pile of notes, documents and links into a script (src/pile.ts, decision 78). The owner, 25 Dec 2026: \"what if i have a bunch of documents etc could it sort it all out as you would\"."],
  ["Put away. Bring it back", "Sorting a pile of notes, documents and links into a script (src/pile.ts, decision 78). The owner, 25 Dec 2026: \"what if i have a bunch of documents etc could it sort it all out as you would\"."],
  ["Leave out", "Sorting a pile of notes, documents and links into a script (src/pile.ts, decision 78). The owner, 25 Dec 2026: \"what if i have a bunch of documents etc could it sort it all out as you would\"."],
  ["Put back", "Sorting a pile of notes, documents and links into a script (src/pile.ts, decision 78). The owner, 25 Dec 2026: \"what if i have a bunch of documents etc could it sort it all out as you would\"."],
  ["What each paragraph comes from", "Sorting a pile of notes, documents and links into a script (src/pile.ts, decision 78). The owner, 25 Dec 2026: \"what if i have a bunch of documents etc could it sort it all out as you would\"."],
  ["Nothing in your notes", "Sorting a pile of notes, documents and links into a script (src/pile.ts, decision 78). The owner, 25 Dec 2026: \"what if i have a bunch of documents etc could it sort it all out as you would\"."],
  ["To check", "Sorting a pile of notes, documents and links into a script (src/pile.ts, decision 78). The owner, 25 Dec 2026: \"what if i have a bunch of documents etc could it sort it all out as you would\"."],
  ["Your notes say these need checking, or two of them disagree.", "Sorting a pile of notes, documents and links into a script (src/pile.ts, decision 78). The owner, 25 Dec 2026: \"what if i have a bunch of documents etc could it sort it all out as you would\"."],
  ["Not placed", "Sorting a pile of notes, documents and links into a script (src/pile.ts, decision 78). The owner, 25 Dec 2026: \"what if i have a bunch of documents etc could it sort it all out as you would\"."],
  ["Claude couldn't tell where these go.", "Sorting a pile of notes, documents and links into a script (src/pile.ts, decision 78). The owner, 25 Dec 2026: \"what if i have a bunch of documents etc could it sort it all out as you would\"."],
  ["Clips without a line", "Sorting a pile of notes, documents and links into a script (src/pile.ts, decision 78). The owner, 25 Dec 2026: \"what if i have a bunch of documents etc could it sort it all out as you would\"."],
  ["Add one, then move it under the words it goes with.", "Sorting a pile of notes, documents and links into a script (src/pile.ts, decision 78). The owner, 25 Dec 2026: \"what if i have a bunch of documents etc could it sort it all out as you would\"."],
  ["Facts and sources", "Sorting a pile of notes, documents and links into a script (src/pile.ts, decision 78). The owner, 25 Dec 2026: \"what if i have a bunch of documents etc could it sort it all out as you would\"."],
  ["Where things in the film come from.", "Sorting a pile of notes, documents and links into a script (src/pile.ts, decision 78). The owner, 25 Dec 2026: \"what if i have a bunch of documents etc could it sort it all out as you would\"."],
  ["Your plans", "Sorting a pile of notes, documents and links into a script (src/pile.ts, decision 78). The owner, 25 Dec 2026: \"what if i have a bunch of documents etc could it sort it all out as you would\"."],
  ["Notes on how to make it. None of this is said in the film.", "Sorting a pile of notes, documents and links into a script (src/pile.ts, decision 78). The owner, 25 Dec 2026: \"what if i have a bunch of documents etc could it sort it all out as you would\"."],
  ["Other versions", "Sorting a pile of notes, documents and links into a script (src/pile.ts, decision 78). The owner, 25 Dec 2026: \"what if i have a bunch of documents etc could it sort it all out as you would\"."],
  ["Earlier wording of lines that are in the script.", "Sorting a pile of notes, documents and links into a script (src/pile.ts, decision 78). The owner, 25 Dec 2026: \"what if i have a bunch of documents etc could it sort it all out as you would\"."],
  ["Not sorted yet", "Sorting a pile of notes, documents and links into a script (src/pile.ts, decision 78). The owner, 25 Dec 2026: \"what if i have a bunch of documents etc could it sort it all out as you would\"."],
  ["Being sorted", "Sorting a pile of notes, documents and links into a script (src/pile.ts, decision 78). The owner, 25 Dec 2026: \"what if i have a bunch of documents etc could it sort it all out as you would\"."],
  ["Sorted", "Sorting a pile of notes, documents and links into a script (src/pile.ts, decision 78). The owner, 25 Dec 2026: \"what if i have a bunch of documents etc could it sort it all out as you would\"."],
  ["Draft written", "Sorting a pile of notes, documents and links into a script (src/pile.ts, decision 78). The owner, 25 Dec 2026: \"what if i have a bunch of documents etc could it sort it all out as you would\"."],
  ["From a pile of notes", "Sorting a pile of notes, documents and links into a script (src/pile.ts, decision 78). The owner, 25 Dec 2026: \"what if i have a bunch of documents etc could it sort it all out as you would\"."],
  ["Documents, links and scraps, sorted into a script.", "Sorting a pile of notes, documents and links into a script (src/pile.ts, decision 78). The owner, 25 Dec 2026: \"what if i have a bunch of documents etc could it sort it all out as you would\"."],
  ["Got notes, documents and links and no script yet?", "Sorting a pile of notes, documents and links into a script (src/pile.ts, decision 78). The owner, 25 Dec 2026: \"what if i have a bunch of documents etc could it sort it all out as you would\"."],
  ["Got more notes, documents and links for it?", "Sorting a pile of notes, documents and links into a script (src/pile.ts, decision 78). The owner, 25 Dec 2026: \"what if i have a bunch of documents etc could it sort it all out as you would\"."],
  ["Sort them into a script first", "Sorting a pile of notes, documents and links into a script (src/pile.ts, decision 78). The owner, 25 Dec 2026: \"what if i have a bunch of documents etc could it sort it all out as you would\"."],
  ["Sort it for me", "A paste into a script box that isn't a script yet is said, with the offer to sort it (src/pile.ts looseIn, decision 78). The owner, 25 Dec 2026: \"aren't we using Claude too, so Claude can reason\"; a format is a recommendation and never a requirement."],
  ["Claude keeps your words and puts each clip on the line it goes with. You see what it costs first.", "A paste into a script box that isn't a script yet is said, with the offer to sort it (src/pile.ts looseIn, decision 78). The owner, 25 Dec 2026: \"aren't we using Claude too, so Claude can reason\"; a format is a recommendation and never a requirement."],
  ["Lay it out as it is", "A paste into a script box that isn't a script yet is said, with the offer to sort it (src/pile.ts looseIn, decision 78). The owner, 25 Dec 2026: \"aren't we using Claude too, so Claude can reason\"; a format is a recommendation and never a requirement."],
  ["See what changes as it is", "A paste into a script box that isn't a script yet is said, with the offer to sort it (src/pile.ts looseIn, decision 78). The owner, 25 Dec 2026: \"aren't we using Claude too, so Claude can reason\"; a format is a recommendation and never a requirement."],
  ["Claude", "Connecting Claude to Aldershot (src/connect-auth.ts, decision 80). The owner, 25 Dec 2026, asked what to build next, chose the Claude connector: \"almost kind of like a satellite where they could leverage the Aldershot technology\"."],
  ["Connect Claude to your Aldershot, and any Claude chat can start a film from a script you worked out there, add to it, or change its script. It can't delete, export, or spend on your Claude key.", "Connecting Claude to Aldershot (src/connect-auth.ts, decision 80). The owner, 25 Dec 2026, asked what to build next, chose the Claude connector: \"almost kind of like a satellite where they could leverage the Aldershot technology\"."],
  ["The address to give Claude", "Connecting Claude to Aldershot (src/connect-auth.ts, decision 80). The owner, 25 Dec 2026, asked what to build next, chose the Claude connector: \"almost kind of like a satellite where they could leverage the Aldershot technology\"."],
  ["Copy", "Connecting Claude to Aldershot (src/connect-auth.ts, decision 80). The owner, 25 Dec 2026, asked what to build next, chose the Claude connector: \"almost kind of like a satellite where they could leverage the Aldershot technology\"."],
  ["Copied", "Connecting Claude to Aldershot (src/connect-auth.ts, decision 80). The owner, 25 Dec 2026, asked what to build next, chose the Claude connector: \"almost kind of like a satellite where they could leverage the Aldershot technology\"."],
  ["In Claude, open Customize, then Connectors.", "Connecting Claude to Aldershot (src/connect-auth.ts, decision 80). The owner, 25 Dec 2026, asked what to build next, chose the Claude connector: \"almost kind of like a satellite where they could leverage the Aldershot technology\"."],
  ["Press Add, then Add custom connector.", "Connecting Claude to Aldershot (src/connect-auth.ts, decision 80). The owner, 25 Dec 2026, asked what to build next, chose the Claude connector: \"almost kind of like a satellite where they could leverage the Aldershot technology\"."],
  ["Paste the address above and press Continue. If it asks how to sign in, choose OAuth. Then press Add.", "Connecting Claude to Aldershot (src/connect-auth.ts, decision 80). The owner, 25 Dec 2026, asked what to build next, chose the Claude connector: \"almost kind of like a satellite where they could leverage the Aldershot technology\"."],
  ["Press Connect. Aldershot opens and asks whether to allow it.", "Connecting Claude to Aldershot (src/connect-auth.ts, decision 80). The owner, 25 Dec 2026, asked what to build next, chose the Claude connector: \"almost kind of like a satellite where they could leverage the Aldershot technology\"."],
  ["Nothing is connected.", "Connecting Claude to Aldershot (src/connect-auth.ts, decision 80). The owner, 25 Dec 2026, asked what to build next, chose the Claude connector: \"almost kind of like a satellite where they could leverage the Aldershot technology\"."],
  ["Disconnect", "Connecting Claude to Aldershot (src/connect-auth.ts, decision 80). The owner, 25 Dec 2026, asked what to build next, chose the Claude connector: \"almost kind of like a satellite where they could leverage the Aldershot technology\"."],
  ["Disconnected. Its keys no longer work.", "Connecting Claude to Aldershot (src/connect-auth.ts, decision 80). The owner, 25 Dec 2026, asked what to build next, chose the Claude connector: \"almost kind of like a satellite where they could leverage the Aldershot technology\"."],
  ["What it has done", "Connecting Claude to Aldershot (src/connect-auth.ts, decision 80). The owner, 25 Dec 2026, asked what to build next, chose the Claude connector: \"almost kind of like a satellite where they could leverage the Aldershot technology\"."],
  ["wants to connect to your Aldershot", "The page that asks before Claude is connected (src/ui/pages/connect.ts, decision 80). The owner, 25 Dec 2026, chose the Claude connector as the next thing to build."],
  ["Whichever you choose, you go back to", "The page that asks before Claude is connected (src/ui/pages/connect.ts, decision 80). The owner, 25 Dec 2026, chose the Claude connector as the next thing to build."],
  ["It will be able to", "The page that asks before Claude is connected (src/ui/pages/connect.ts, decision 80). The owner, 25 Dec 2026, chose the Claude connector as the next thing to build."],
  ["See your films and where each one stands.", "The page that asks before Claude is connected (src/ui/pages/connect.ts, decision 80). The owner, 25 Dec 2026, chose the Claude connector as the next thing to build."],
  ["Start a film from a script, and add sections to one.", "The page that asks before Claude is connected (src/ui/pages/connect.ts, decision 80). The owner, 25 Dec 2026, chose the Claude connector as the next thing to build."],
  ["Change a film's script. The script before is kept, and you can put it back.", "The page that asks before Claude is connected (src/ui/pages/connect.ts, decision 80). The owner, 25 Dec 2026, chose the Claude connector as the next thing to build."],
  ["Leave notes and links for a film.", "The page that asks before Claude is connected (src/ui/pages/connect.ts, decision 80). The owner, 25 Dec 2026, chose the Claude connector as the next thing to build."],
  ["It won't be able to delete anything, export, send Scout, or spend on your Claude key. You can disconnect it in Settings at any time.", "The page that asks before Claude is connected (src/ui/pages/connect.ts, decision 80). The owner, 25 Dec 2026, chose the Claude connector as the next thing to build."],
  ["Allow", "The page that asks before Claude is connected (src/ui/pages/connect.ts, decision 80). The owner, 25 Dec 2026, chose the Claude connector as the next thing to build."],
  ["Don't allow", "The page that asks before Claude is connected (src/ui/pages/connect.ts, decision 80). The owner, 25 Dec 2026, chose the Claude connector as the next thing to build."],
  ["This app is running on your own computer. Only allow it if you started connecting from an app you trust a moment ago.", "The page that asks before Claude is connected (src/ui/pages/connect.ts, decision 80). The owner, 25 Dec 2026, chose the Claude connector as the next thing to build."],
  ["How it looks", "The picture, checked by counting (src/film-picture-lints.ts, decision 81). The owner, 25 Dec 2026: \"how did we set the bar for quality… what are the limitations? I don't even know.\""],
  ["One picture for a long time", "The picture, checked by counting (src/film-picture-lints.ts, decision 81). The owner, 25 Dec 2026: \"how did we set the bar for quality… what are the limitations? I don't even know.\""],
  ["A long time without hearing them", "The picture, checked by counting (src/film-picture-lints.ts, decision 111)."],
  ["Out of order", "The picture, checked by counting (src/film-picture-lints.ts, decision 185)."],
  ["Clips with no date", "The picture, checked by counting (src/film-picture-lints.ts, decision 185)."],
  ["Every video and photo your films use, and which film each one is in.", "The films' own footage, by video (src/ui/pages/footage-films.ts, decision 188). The owner, 30 Dec 2026: \"it makes sense that you could maybe see where the footage is used in different projects\"."],
  ["All films", "The films' own footage, by video (src/ui/pages/footage-films.ts, decision 188). The owner, 30 Dec 2026: \"it makes sense that you could maybe see where the footage is used in different projects\"."],
  ["Open this shot", "The films' own footage, by video (src/ui/pages/footage-films.ts, decision 188). The owner, 30 Dec 2026: \"it makes sense that you could maybe see where the footage is used in different projects\"."],
  ["Where it’s used", "The films' own footage, by video (src/ui/pages/footage-films.ts, decision 188). The owner, 30 Dec 2026: \"it makes sense that you could maybe see where the footage is used in different projects\"."],
  ["Its page", "The films' own footage, by video (src/ui/pages/footage-films.ts, decision 188). The owner, 30 Dec 2026: \"it makes sense that you could maybe see where the footage is used in different projects\"."],
  ["Play this part", "The films' own footage, by video (src/ui/pages/footage-films.ts, decision 188). The owner, 30 Dec 2026: \"it makes sense that you could maybe see where the footage is used in different projects\"."],
  ["Show more", "The films' own footage, by video (src/ui/pages/footage-films.ts, decision 188). The owner, 30 Dec 2026: \"it makes sense that you could maybe see where the footage is used in different projects\"."],
  ["What’s said in it", "What is said in a video, and parts of it clipped (src/ui/pages/footage-films.ts, decision 189). The owner, 30 Dec 2026: \"what about the transcripts for the videos, like those should be accessible too… so you can edit or clip from footage, no?\"."],
  ["Tick what you want. Parts next to each other become one clip.", "What is said in a video, and parts of it clipped (src/ui/pages/footage-films.ts, decision 189). The owner, 30 Dec 2026: \"what about the transcripts for the videos, like those should be accessible too… so you can edit or clip from footage, no?\"."],
  ["Find in this", "What is said in a video, and parts of it clipped (src/ui/pages/footage-films.ts, decision 189). The owner, 30 Dec 2026: \"what about the transcripts for the videos, like those should be accessible too… so you can edit or clip from footage, no?\"."],
  ["Nobody has read what’s said in this one yet.", "What is said in a video, and parts of it clipped (src/ui/pages/footage-films.ts, decision 189). The owner, 30 Dec 2026: \"what about the transcripts for the videos, like those should be accessible too… so you can edit or clip from footage, no?\"."],
  ["Your computer is reading what’s said in it. It’s one of the things it asks YouTube for, so it takes its turn.", "What is said in a video, and parts of it clipped (src/ui/pages/footage-films.ts, decision 189). The owner, 30 Dec 2026: \"what about the transcripts for the videos, like those should be accessible too… so you can edit or clip from footage, no?\"."],
  ["This one has no captions, so there are no words to show.", "What is said in a video, and parts of it clipped (src/ui/pages/footage-films.ts, decision 189). The owner, 30 Dec 2026: \"what about the transcripts for the videos, like those should be accessible too… so you can edit or clip from footage, no?\"."],
  ["What’s said in it couldn’t be read. You can ask again.", "What is said in a video, and parts of it clipped (src/ui/pages/footage-films.ts, decision 189). The owner, 30 Dec 2026: \"what about the transcripts for the videos, like those should be accessible too… so you can edit or clip from footage, no?\"."],
  ["New film from these", "What is said in a video, and parts of it clipped (src/ui/pages/footage-films.ts, decision 189). The owner, 30 Dec 2026: \"what about the transcripts for the videos, like those should be accessible too… so you can edit or clip from footage, no?\"."],
  ["Save them to", "What is said in a video, and parts of it clipped (src/ui/pages/footage-films.ts, decision 189). The owner, 30 Dec 2026: \"what about the transcripts for the videos, like those should be accessible too… so you can edit or clip from footage, no?\"."],
  ["Saved. They’re in that film’s material, and your computer fetches the clips.", "What is said in a video, and parts of it clipped (src/ui/pages/footage-films.ts, decision 189). The owner, 30 Dec 2026: \"what about the transcripts for the videos, like those should be accessible too… so you can edit or clip from footage, no?\"."],
  ["Tick a part first.", "What is said in a video, and parts of it clipped (src/ui/pages/footage-films.ts, decision 189). The owner, 30 Dec 2026: \"what about the transcripts for the videos, like those should be accessible too… so you can edit or clip from footage, no?\"."],
  ["Drawings in a row", "The picture, checked by counting (src/film-picture-lints.ts, decision 81). The owner, 25 Dec 2026: \"how did we set the bar for quality… what are the limitations? I don't even know.\""],
  ["The same design again", "The picture, checked by counting (src/film-picture-lints.ts, decision 81). The owner, 25 Dec 2026: \"how did we set the bar for quality… what are the limitations? I don't even know.\""],
  ["Too much to read", "The picture, checked by counting (src/film-picture-lints.ts, decision 81). The owner, 25 Dec 2026: \"how did we set the bar for quality… what are the limitations? I don't even know.\""],
  ["Our own materials", "The owner's own page at /house (src/materials.ts, decision 82). The owner, 25 Dec 2026: \"a page for just our own like back end or marketing materials… the large logo… the manual and stuff like that. Like I should be able to access that online.\""],
  ["The logo, how Aldershot explains itself, the design it was built from, and what we wrote down. Only you can open this page.", "The owner's own page at /house (src/materials.ts, decision 82). The owner, 25 Dec 2026: \"a page for just our own like back end or marketing materials… the large logo… the manual and stuff like that. Like I should be able to access that online.\""],
  ["The logo", "The owner's own page at /house (src/materials.ts, decision 82). The owner, 25 Dec 2026: \"a page for just our own like back end or marketing materials… the large logo… the manual and stuff like that. Like I should be able to access that online.\""],
  ["For a dark ground", "The owner's own page at /house (src/materials.ts, decision 82). The owner, 25 Dec 2026: \"a page for just our own like back end or marketing materials… the large logo… the manual and stuff like that. Like I should be able to access that online.\""],
  ["For a light ground", "The owner's own page at /house (src/materials.ts, decision 82). The owner, 25 Dec 2026: \"a page for just our own like back end or marketing materials… the large logo… the manual and stuff like that. Like I should be able to access that online.\""],
  ["The print sheet", "The owner's own page at /house (src/materials.ts, decision 82). The owner, 25 Dec 2026: \"a page for just our own like back end or marketing materials… the large logo… the manual and stuff like that. Like I should be able to access that online.\""],
  ["Every lockup and mark, for capturing at high resolution.", "The owner's own page at /house (src/materials.ts, decision 82). The owner, 25 Dec 2026: \"a page for just our own like back end or marketing materials… the large logo… the manual and stuff like that. Like I should be able to access that online.\""],
  ["How it explains itself", "The owner's own page at /house (src/materials.ts, decision 82). The owner, 25 Dec 2026: \"a page for just our own like back end or marketing materials… the large logo… the manual and stuff like that. Like I should be able to access that online.\""],
  ["The Manual", "The owner's own page at /house (src/materials.ts, decision 82). The owner, 25 Dec 2026: \"a page for just our own like back end or marketing materials… the large logo… the manual and stuff like that. Like I should be able to access that online.\""],
  ["How Aldershot works, as a person reads it.", "The owner's own page at /house (src/materials.ts, decision 82). The owner, 25 Dec 2026: \"a page for just our own like back end or marketing materials… the large logo… the manual and stuff like that. Like I should be able to access that online.\""],
  ["The landing page", "The owner's own page at /house (src/materials.ts, decision 82). The owner, 25 Dec 2026: \"a page for just our own like back end or marketing materials… the large logo… the manual and stuff like that. Like I should be able to access that online.\""],
  ["The story told to a stranger.", "The owner's own page at /house (src/materials.ts, decision 82). The owner, 25 Dec 2026: \"a page for just our own like back end or marketing materials… the large logo… the manual and stuff like that. Like I should be able to access that online.\""],
  ["The design canvas", "The owner's own page at /house (src/materials.ts, decision 82). The owner, 25 Dec 2026: \"a page for just our own like back end or marketing materials… the large logo… the manual and stuff like that. Like I should be able to access that online.\""],
  ["The prototype the app was built from. Each screen opens as it was drawn.", "The owner's own page at /house (src/materials.ts, decision 82). The owner, 25 Dec 2026: \"a page for just our own like back end or marketing materials… the large logo… the manual and stuff like that. Like I should be able to access that online.\""],
  ["Written down", "The owner's own page at /house (src/materials.ts, decision 82). The owner, 25 Dec 2026: \"a page for just our own like back end or marketing materials… the large logo… the manual and stuff like that. Like I should be able to access that online.\""],
  ["The words we use", "The owner's own page at /house (src/materials.ts, decision 82). The owner, 25 Dec 2026: \"a page for just our own like back end or marketing materials… the large logo… the manual and stuff like that. Like I should be able to access that online.\""],
  ["Moment, block, beat, rule, ghost, receipt: what each one means, and the words we turned down.", "The owner's own page at /house (src/materials.ts, decision 82). The owner, 25 Dec 2026: \"a page for just our own like back end or marketing materials… the large logo… the manual and stuff like that. Like I should be able to access that online.\""],
  ["What we decided, and why", "The owner's own page at /house (src/materials.ts, decision 82). The owner, 25 Dec 2026: \"a page for just our own like back end or marketing materials… the large logo… the manual and stuff like that. Like I should be able to access that online.\""],
  ["Every decision that shaped Aldershot, each a sentence you can quote back.", "The owner's own page at /house (src/materials.ts, decision 82). The owner, 25 Dec 2026: \"a page for just our own like back end or marketing materials… the large logo… the manual and stuff like that. Like I should be able to access that online.\""],
  ["The design language", "The owner's own page at /house (src/materials.ts, decision 82). The owner, 25 Dec 2026: \"a page for just our own like back end or marketing materials… the large logo… the manual and stuff like that. Like I should be able to access that online.\""],
  ["Colour, type, spacing, how copy is written, the wordmark.", "The owner's own page at /house (src/materials.ts, decision 82). The owner, 25 Dec 2026: \"a page for just our own like back end or marketing materials… the large logo… the manual and stuff like that. Like I should be able to access that online.\""],
  ["What it can draw", "The owner's own page at /house (src/materials.ts, decision 82). The owner, 25 Dec 2026: \"a page for just our own like back end or marketing materials… the large logo… the manual and stuff like that. Like I should be able to access that online.\""],
  ["Every design a drawing can be, and every look a generated picture can have. This list is read from the code that draws them.", "The owner's own page at /house (src/materials.ts, decision 82). The owner, 25 Dec 2026: \"a page for just our own like back end or marketing materials… the large logo… the manual and stuff like that. Like I should be able to access that online.\""],
  ["Drawing designs", "The owner's own page at /house (src/materials.ts, decision 82). The owner, 25 Dec 2026: \"a page for just our own like back end or marketing materials… the large logo… the manual and stuff like that. Like I should be able to access that online.\""],
  ["Looks for a generated picture", "The owner's own page at /house (src/materials.ts, decision 82). The owner, 25 Dec 2026: \"a page for just our own like back end or marketing materials… the large logo… the manual and stuff like that. Like I should be able to access that online.\""],
  ["The logo, the Manual, the design canvas, and what we decided. Only you see this.", "The owner's own page at /house (src/materials.ts, decision 82). The owner, 25 Dec 2026: \"a page for just our own like back end or marketing materials… the large logo… the manual and stuff like that. Like I should be able to access that online.\""],
  ["‹ Our own materials", "The owner's own page at /house (src/materials.ts, decision 82): the way back from a document to it."],
  ["End by running back into the start", "The loop rule (src/film-wide.ts, decision 83). The owner's own standing ask for what goes on social media: his videos replay by themselves there, so the ending should flow back into the start, with room to breathe and no abrupt stop."],
  ["For a film that replays by itself, the way a short does. The last picture holds for a breath, then turns into the film's first frame, so the replay carries on from where the end left off. It adds two seconds. Off by default.", "The loop rule (src/film-wide.ts, decision 83). The owner's own standing ask for what goes on social media: his videos replay by themselves there, so the ending should flow back into the start, with room to breathe and no abrupt stop."],
  ["Everything you have to make a film from.", "Footage as one page with no tabs (decision 88). The owner, 25 Dec 2026: \"when you hit up footage you are always greeted with blank… all those little tabs.. it's confusing and empty always bugged me\""],
  ["In your films", "Footage as one page with no tabs (decision 88). The owner, 25 Dec 2026: \"when you hit up footage you are always greeted with blank… all those little tabs.. it's confusing and empty always bugged me\""],
  ["Finished videos", "Footage as one page with no tabs (decision 88). The owner, 25 Dec 2026: \"when you hit up footage you are always greeted with blank… all those little tabs.. it's confusing and empty always bugged me\""],
  ["Nothing here yet", "Footage as one page with no tabs (decision 88). The owner, 25 Dec 2026: \"when you hit up footage you are always greeted with blank… all those little tabs.. it's confusing and empty always bugged me\""],
  ["Add a video of yours. What is said in it becomes words you can search and cut. Clips and photos you put in a film show up here too.", "Footage as one page with no tabs (decision 88). The owner, 25 Dec 2026: \"when you hit up footage you are always greeted with blank… all those little tabs.. it's confusing and empty always bugged me\""],
  ["Add a document", "Footage as one page with no tabs (decision 88). The owner, 25 Dec 2026: \"when you hit up footage you are always greeted with blank… all those little tabs.. it's confusing and empty always bugged me\""],
  ["‹ Footage", "Footage as one page with no tabs (decision 88). The owner, 25 Dec 2026: \"when you hit up footage you are always greeted with blank… all those little tabs.. it's confusing and empty always bugged me\""],
  ["No clips or photos in a film yet.", "Footage as one page with no tabs (decision 88). The owner, 25 Dec 2026: \"when you hit up footage you are always greeted with blank… all those little tabs.. it's confusing and empty always bugged me\""],
  ["Documents", "The heading of the documents on Footage, which was a tab with a count beside it (decision 88)."],
  ["Start collecting", "Material: a project that starts before its script (decision 89). The owner, 25 Dec 2026: his script is never done, editors force a linear structure at once, and he wants to collect clips, notes and quotes first."],
  ["No script yet. Clips, quotes and notes as you find them, in any order.", "Material: a project that starts before its script (decision 89). The owner, 25 Dec 2026: his script is never done, editors force a linear structure at once, and he wants to collect clips, notes and quotes first."],
  ["For a film with no script yet. Put in clips, quotes, figures, photos, notes and questions as you find them, in any order. The script comes later, a part at a time.", "Material: a project that starts before its script (decision 89). The owner, 25 Dec 2026: his script is never done, editors force a linear structure at once, and he wants to collect clips, notes and quotes first."],
  ["What it's called, for now", "Material: a project that starts before its script (decision 89). The owner, 25 Dec 2026: his script is never done, editors force a linear structure at once, and he wants to collect clips, notes and quotes first."],
  ["Add a file", "Material: a project that starts before its script (decision 89). The owner, 25 Dec 2026: his script is never done, editors force a linear structure at once, and he wants to collect clips, notes and quotes first."],
  ["Question", "Material: a project that starts before its script (decision 89). The owner, 25 Dec 2026: his script is never done, editors force a linear structure at once, and he wants to collect clips, notes and quotes first."],
  ["Script, so far", "Material: a project that starts before its script (decision 89). The owner, 25 Dec 2026: his script is never done, editors force a linear structure at once, and he wants to collect clips, notes and quotes first."],
  ["Open the film", "Material: a project that starts before its script (decision 89). The owner, 25 Dec 2026: his script is never done, editors force a linear structure at once, and he wants to collect clips, notes and quotes first."],
  ["Add a part", "Material: a project that starts before its script (decision 89). The owner, 25 Dec 2026: his script is never done, editors force a linear structure at once, and he wants to collect clips, notes and quotes first."],
  ["Write what you'll say. A line starting with # names the part. It goes after what's there, and you can change it later.", "Material: a project that starts before its script (decision 89). The owner, 25 Dec 2026: his script is never done, editors force a linear structure at once, and he wants to collect clips, notes and quotes first."],
  ["Add it to the script", "Material: a project that starts before its script (decision 89). The owner, 25 Dec 2026: his script is never done, editors force a linear structure at once, and he wants to collect clips, notes and quotes first."],
  ["Put away", "Material: a project that starts before its script (decision 89). The owner, 25 Dec 2026: his script is never done, editors force a linear structure at once, and he wants to collect clips, notes and quotes first."],
  ["Nothing yet, and it can wait. Keep collecting, and add a part here when you have one.", "Material: a project that starts before its script (decision 89). The owner, 25 Dec 2026: his script is never done, editors force a linear structure at once, and he wants to collect clips, notes and quotes first."],
  ["Who said it, and when", "Material: a project that starts before its script (decision 89). The owner, 25 Dec 2026: his script is never done, editors force a linear structure at once, and he wants to collect clips, notes and quotes first."],
  ["Your note on it", "Material: a project that starts before its script (decision 89). The owner, 25 Dec 2026: his script is never done, editors force a linear structure at once, and he wants to collect clips, notes and quotes first."],
  ["Where it's from (a link)", "Material: a project that starts before its script (decision 89). The owner, 25 Dec 2026: his script is never done, editors force a linear structure at once, and he wants to collect clips, notes and quotes first."],
  ["What it goes with", "Material: a project that starts before its script (decision 89). The owner, 25 Dec 2026: his script is never done, editors force a linear structure at once, and he wants to collect clips, notes and quotes first."],
  ["What it is", "Material: a project that starts before its script (decision 89). The owner, 25 Dec 2026: his script is never done, editors force a linear structure at once, and he wants to collect clips, notes and quotes first."],
  ["Whose it is", "Material: a project that starts before its script (decision 89). The owner, 25 Dec 2026: his script is never done, editors force a linear structure at once, and he wants to collect clips, notes and quotes first."],
  ["Starts at", "Material: a project that starts before its script (decision 89). The owner, 25 Dec 2026: his script is never done, editors force a linear structure at once, and he wants to collect clips, notes and quotes first."],
  ["Open the page", "Material: a project that starts before its script (decision 89). The owner, 25 Dec 2026: his script is never done, editors force a linear structure at once, and he wants to collect clips, notes and quotes first."],
  ["Start with anything you have.", "Material: a project that starts before its script (decision 89). The owner, 25 Dec 2026: his script is never done, editors force a linear structure at once, and he wants to collect clips, notes and quotes first."],
  ["Put quotation marks around a quote and a dash before who said it, and it's drawn as a graphic you can use.", "Material: a project that starts before its script (decision 89). The owner, 25 Dec 2026: his script is never done, editors force a linear structure at once, and he wants to collect clips, notes and quotes first."],
  ["Paste a video's link with the part you want, like 2:14 to 2:31, and your computer fetches it.", "Material: a project that starts before its script (decision 89). The owner, 25 Dec 2026: his script is never done, editors force a linear structure at once, and he wants to collect clips, notes and quotes first."],
  ["Nothing has to be in order, and there's no script to write first.", "Material: a project that starts before its script (decision 89). The owner, 25 Dec 2026: his script is never done, editors force a linear structure at once, and he wants to collect clips, notes and quotes first."],
  ["Material", "Material: a project that starts before its script (decision 89). The owner, 25 Dec 2026: his script is never done, editors force a linear structure at once, and he wants to collect clips, notes and quotes first."],
  ["choose files", "The pile's own page (decision 78), which the crawl had never opened until it followed a handler written as a function (scripts/surfaces.cjs)."],
  ["‹ Your piles", "The pile's own page (decision 78), which the crawl had never opened until it followed a handler written as a function (scripts/surfaces.cjs)."],
  ["See what you've collected for a film and what Scout found, and save clips, quotes and notes to it. If your home downloader is on, it fetches those clips.", "The connector reads and adds to a project's material (decision 90). The owner, 25 Dec 2026: Scout finds a clip his Claude session didn't, \"how could both of them be in sync\"."],
  ["Connect Claude to your Aldershot, and any Claude chat can start a film from a script you worked out there, add to it, or change its script. It can read what you've collected and what Scout found, and save clips, quotes and notes to it. It can't delete, export, or spend on your Claude key.", "The connector reads and adds to a project's material (decision 90). The owner, 25 Dec 2026: Scout finds a clip his Claude session didn't, \"how could both of them be in sync\"."],
  ["Nothing here fits it yet.", "The material and the script meeting line by line (decision 91): what fits a line, putting a piece on a shot, and what the film isn't using."],
  ["Not in the film yet", "The material and the script meeting line by line (decision 91): what fits a line, putting a piece on a shot, and what the film isn't using."],
  ["No line says anything close to these. They may be a part you haven't written.", "The material and the script meeting line by line (decision 91): what fits a line, putting a piece on a shot, and what the film isn't using."],
  ["Put it on a line", "The material and the script meeting line by line (decision 91): what fits a line, putting a piece on a shot, and what the film isn't using."],
  ["Use", "The material and the script meeting line by line (decision 91): what fits a line, putting a piece on a shot, and what the film isn't using."],
  ["Use what you collected", "The material and the script meeting line by line (decision 91): what fits a line, putting a piece on a shot, and what the film isn't using."],
  ["Clips, quotes and photos for this film.", "The material and the script meeting line by line (decision 91): what fits a line, putting a piece on a shot, and what the film isn't using."],
  ["These fit the line", "The material and the script meeting line by line (decision 91): what fits a line, putting a piece on a shot, and what the film isn't using."],
  ["The rest of your material", "The material and the script meeting line by line (decision 91): what fits a line, putting a piece on a shot, and what the film isn't using."],
  ["Your material", "The material and the script meeting line by line (decision 91): what fits a line, putting a piece on a shot, and what the film isn't using."],
  ["Open your material", "The material and the script meeting line by line (decision 91): what fits a line, putting a piece on a shot, and what the film isn't using."],
  ["Scout can look for footage of this, or somebody on record who answers it. What he finds waits here for you.", "Scout sent for a saved question (decision 92). The owner, 26 Dec 2026: \"build it\"."],
  ["Scout runs on your own Claude key.", "Scout sent for a saved question (decision 92). The owner, 26 Dec 2026: \"build it\"."],
  ["Scout is looking. It takes a few minutes, and you can leave this page.", "Scout sent for a saved question (decision 92). The owner, 26 Dec 2026: \"build it\"."],
  ["Scout is back.", "Scout sent for a saved question (decision 92). The owner, 26 Dec 2026: \"build it\"."],
  ["The question", "Scout sent for a saved question (decision 92): the label over the question's own words."],
  ["He checked the words of these", "Scout sent for a saved question (decision 92). The owner, 26 Dec 2026: \"build it\"."],
  ["Nobody has listened to these yet", "Scout sent for a saved question (decision 92). The owner, 26 Dec 2026: \"build it\"."],
  ["Keep it", "Scout sent for a saved question (decision 92). The owner, 26 Dec 2026: \"build it\"."],
  ["In your material.", "Scout sent for a saved question (decision 92). The owner, 26 Dec 2026: \"build it\"."],
  ["You put this away.", "Scout sent for a saved question (decision 92). The owner, 26 Dec 2026: \"build it\"."],
  ["Your own Claude key", "The heading over a person's own key, called what the rest of the product calls it: the ease pass at the owner's word on 26 Dec 2026 (\"go through the system, make sure everything's labeled and it's easy\"; decision 93)."],
  ["Your key pays for the writing, the drawings, Scout's searches, checking claims, and talking to your film. Working out what you meant and reading long footage stay on the models measured best for them, and rendering stays on ours. A key that fails never falls back to our bill.", "What the key pays for, in plain words: the ease pass at the owner's word on 26 Dec 2026 (\"go through the system, make sure everything's labeled and it's easy\"; decision 93)."],
  ["that failed. You pay for those too, so watch this number.", "Beside failed work, to the owner: the ease pass at the owner's word on 26 Dec 2026 (\"go through the system, make sure everything's labeled and it's easy\"; decision 93)."],
  ["No picture yet", "Over a shot with no picture: the ease pass at the owner's word on 26 Dec 2026 (\"go through the system, make sure everything's labeled and it's easy\"; decision 93)."],
  ["You, on camera. Not filmed yet", "Over a shot of you not filmed yet: the ease pass at the owner's word on 26 Dec 2026 (\"go through the system, make sure everything's labeled and it's easy\"; decision 93)."],
  ["Working from your own recordings?", "New, with no footage: the ease pass at the owner's word on 26 Dec 2026 (\"go through the system, make sure everything's labeled and it's easy\"; decision 93)."],
  ["Add a video. It is read once, and every cut you make from it after that is free.", "Under it: the ease pass at the owner's word on 26 Dec 2026 (\"go through the system, make sure everything's labeled and it's easy\"; decision 93)."],
  ["You can look in the free libraries, or have it drawn.", "Under the shots Scout found nothing for: the ease pass at the owner's word on 26 Dec 2026 (\"go through the system, make sure everything's labeled and it's easy\"; decision 93)."],
  ["See where he looked", "The link beside them: the ease pass at the owner's word on 26 Dec 2026 (\"go through the system, make sure everything's labeled and it's easy\"; decision 93)."],
  ["What a doubter would say", "The Argument tab: the ease pass at the owner's word on 26 Dec 2026 (\"go through the system, make sure everything's labeled and it's easy\"; decision 93)."],
  ["Objections somebody could raise. You say which of your claims answers each one, and whether it holds.", "The Argument tab: the ease pass at the owner's word on 26 Dec 2026 (\"go through the system, make sure everything's labeled and it's easy\"; decision 93)."],
  ["Your first version is kept, so you can always go back.", "Beside Save on a shot: the ease pass at the owner's word on 26 Dec 2026 (\"go through the system, make sure everything's labeled and it's easy\"; decision 93)."],
  ["Speak", "The microphone's label: the ease pass at the owner's word on 26 Dec 2026 (\"go through the system, make sure everything's labeled and it's easy\"; decision 93)."],
  ["Picture", "The picture button's label: the ease pass at the owner's word on 26 Dec 2026 (\"go through the system, make sure everything's labeled and it's easy\"; decision 93)."],
  ["The picture plays, and you talk over it.", "The plain way a shot is told, on its page, at the owner's word on 26 Dec 2026 (make sure everything's labeled and it's easy; decision 93)."],
  ["Claims that need a better source", "Said more plainly at the owner's word on 26 Dec 2026 (\"make sure everything's labeled and it's easy\"; decision 93)."],
  ["Has a point", "Said more plainly at the owner's word on 26 Dec 2026 (\"make sure everything's labeled and it's easy\"; decision 93)."],
  ["Has a point: looked at closely, it points the other way", "Said more plainly at the owner's word on 26 Dec 2026 (\"make sure everything's labeled and it's easy\"; decision 93)."],
  ["No voice", "Said more plainly at the owner's word on 26 Dec 2026 (\"make sure everything's labeled and it's easy\"; decision 93)."],
  ["Parts that make no claim", "Said more plainly at the owner's word on 26 Dec 2026 (\"make sure everything's labeled and it's easy\"; decision 93)."],
  ["No script yet?", "The fold over the ways in without one, on Start from your script, so the script's own box comes first, at the owner's word on 26 Dec 2026 (decision 93)."],
  ["Start from a sentence", "Inside it: the drafting box (decision 93)."],
  ["The clip you chose isn't here yet", "Real things first, and a clip you chose is yours. At the owner's word on 26 Dec 2026 (\"the more real photos, real clips that we can get, the better\"; decision 94)."],
  ["It plays here once the footage is in. You can also bring the file in yourself.", "Real things first, and a clip you chose is yours. At the owner's word on 26 Dec 2026 (\"the more real photos, real clips that we can get, the better\"; decision 94)."],
  ["Or keep it as a link", "Real things first, and a clip you chose is yours. At the owner's word on 26 Dec 2026 (\"the more real photos, real clips that we can get, the better\"; decision 94)."],
  ["The clip you chose. It plays once the footage is here", "Real things first, and a clip you chose is yours. At the owner's word on 26 Dec 2026 (\"the more real photos, real clips that we can get, the better\"; decision 94)."],
  ["Photographs from Wikimedia Commons", "Real things first, and a clip you chose is yours. At the owner's word on 26 Dec 2026 (\"the more real photos, real clips that we can get, the better\"; decision 94)."],
  ["Real people, places and things. Each is free to use in a film, credited to who made it.", "Real things first, and a clip you chose is yours. At the owner's word on 26 Dec 2026 (\"the more real photos, real clips that we can get, the better\"; decision 94)."],
  ["Commons has no photograph for that. Try just the name.", "Real things first, and a clip you chose is yours. At the owner's word on 26 Dec 2026 (\"the more real photos, real clips that we can get, the better\"; decision 94)."],
  ["Wikimedia Commons", "Real things first, and a clip you chose is yours. At the owner's word on 26 Dec 2026 (\"the more real photos, real clips that we can get, the better\"; decision 94)."],
  ["Photographs of people, places and things: portraits, buildings, old engravings, book pages.", "Real things first, and a clip you chose is yours. At the owner's word on 26 Dec 2026 (\"the more real photos, real clips that we can get, the better\"; decision 94)."],
  ["Only the ones in the public domain or under a licence that lets a film use them, credited to who made them.", "Real things first, and a clip you chose is yours. At the owner's word on 26 Dec 2026 (\"the more real photos, real clips that we can get, the better\"; decision 94)."],
  ["That shot isn't in the film any more. Its script was changed, so nothing was saved to it. This is the film as it is now.", "What is changed somewhere else shows here, and an older page can't undo it (src/film-moved.ts, decision 105). At the owner's word on 27 Dec 2026: \"it could cause problem too if i save it, when it is on the previous save, and lets say claude has made a change, and i save.\""],
  ["The film has changed since you opened this", "What is changed somewhere else shows here, and an older page can't undo it (src/film-moved.ts, decision 105). At the owner's word on 27 Dec 2026: \"it could cause problem too if i save it, when it is on the previous save, and lets say claude has made a change, and i save.\""],
  ["See the script as it is now", "What is changed somewhere else shows here, and an older page can't undo it (src/film-moved.ts, decision 105). At the owner's word on 27 Dec 2026: \"it could cause problem too if i save it, when it is on the previous save, and lets say claude has made a change, and i save.\""],
  ["Try it again", "The home downloader always says what it is doing, and every shot says where its clip is (src/home-arriving.ts, src/home-now.ts, decision 104). At the owner's word on 27 Dec 2026: \"the blocks dont show whether they are loading with that footage from home downloader or not.\""],
  ["Try them again", "What is going on, said while it goes on (src/home-arriving.ts, src/background.ts, decision 96). At the owner's word on 26 Dec 2026: \"i have no idea what is happening... there should probably be indicators on aldershot of what is actually going on, loading, even if it is in the background.\""],
  ["Nothing is looking for this yet.", "Every shot says what it is (src/film-title.ts, decision 97). At the owner's word on 26 Dec 2026: \"it doesnt say what it is, which makes it confusing. and is the text card done?... it also says 4 seconds of quiet.\""],
  ["Change the words", "Every shot says what it is (src/film-title.ts, decision 97). At the owner's word on 26 Dec 2026: \"it doesnt say what it is, which makes it confusing. and is the text card done?... it also says 4 seconds of quiet.\""],
  ["Find it from what was said", "Find it from what was said (src/said-find.ts, decision 67), at the owner's word on 23 Dec 2026 (\"I ask Gemini, what was the quote by this guy and what's the video when he says this. I kind of paraphrase it and it'll give me the video. So why don't we have a way to do that?\"; offered it on his own Claude key, \"whatever you recommend, go ahead\")."],
  ["Type what you remember someone saying, and who said it if you know. Claude searches the web for the video or recording it is in.", "Find it from what was said (src/said-find.ts, decision 67), at the owner's word on 23 Dec 2026 (\"I ask Gemini, what was the quote by this guy and what's the video when he says this. I kind of paraphrase it and it'll give me the video. So why don't we have a way to do that?\"; offered it on his own Claude key, \"whatever you recommend, go ahead\")."],
  ["This runs on your own Claude key, and there isn't one on your account.", "Find it from what was said (src/said-find.ts, decision 67), at the owner's word on 23 Dec 2026 (\"I ask Gemini, what was the quote by this guy and what's the video when he says this. I kind of paraphrase it and it'll give me the video. So why don't we have a way to do that?\"; offered it on his own Claude key, \"whatever you recommend, go ahead\")."],
  ["Add a key in Settings", "Find it from what was said (src/said-find.ts, decision 67), at the owner's word on 23 Dec 2026 (\"I ask Gemini, what was the quote by this guy and what's the video when he says this. I kind of paraphrase it and it'll give me the video. So why don't we have a way to do that?\"; offered it on his own Claude key, \"whatever you recommend, go ahead\")."],
  ["Search the libraries", "One search over every library, and Settings' list of them (src/libraries.ts, decision 66), at the owner's word on 23 Dec 2026 (of \"A real voice\": \"it doesn't make sense to be searching for a voice… is this more like an integrations thing so you can search the integrations that are linked up (what is the list btw)\"). Not in the canvas. A name or a press."],
  ["Pictures, film and recordings of people that a film is free to use. What you use is copied into this film and credited.", "One search over every library, and Settings' list of them (src/libraries.ts, decision 66), at the owner's word on 23 Dec 2026 (of \"A real voice\": \"it doesn't make sense to be searching for a voice… is this more like an integrations thing so you can search the integrations that are linked up (what is the list btw)\"). Not in the canvas. What the page says."],
  ["Which libraries", "One search over every library, and Settings' list of them (src/libraries.ts, decision 66), at the owner's word on 23 Dec 2026 (of \"A real voice\": \"it doesn't make sense to be searching for a voice… is this more like an integrations thing so you can search the integrations that are linked up (what is the list btw)\"). Not in the canvas. A name or a press."],
  ["Collections a film can copy from, free. A shot's search asks every one that is on.", "One search over every library, and Settings' list of them (src/libraries.ts, decision 66), at the owner's word on 23 Dec 2026 (of \"A real voice\": \"it doesn't make sense to be searching for a voice… is this more like an integrations thing so you can search the integrations that are linked up (what is the list btw)\"). Not in the canvas. What the page says."],
  ["Pictures and video of space, the Earth and NASA's own history.", "One search over every library, and Settings' list of them (src/libraries.ts, decision 66), at the owner's word on 23 Dec 2026 (of \"A real voice\": \"it doesn't make sense to be searching for a voice… is this more like an integrations thing so you can search the integrations that are linked up (what is the list btw)\"). Not in the canvas. What the page says."],
  ["Free to use in a film when NASA is credited.", "One search over every library, and Settings' list of them (src/libraries.ts, decision 66), at the owner's word on 23 Dec 2026 (of \"A real voice\": \"it doesn't make sense to be searching for a voice… is this more like an integrations thing so you can search the integrations that are linked up (what is the list btw)\"). Not in the canvas. What the page says."],
  ["The Internet Archive", "One search over every library, and Settings' list of them (src/libraries.ts, decision 66), at the owner's word on 23 Dec 2026 (of \"A real voice\": \"it doesn't make sense to be searching for a voice… is this more like an integrations thing so you can search the integrations that are linked up (what is the list btw)\"). Not in the canvas. A name or a press."],
  ["Old films, newsreels and home movies. One can be gone through shot by shot.", "One search over every library, and Settings' list of them (src/libraries.ts, decision 66), at the owner's word on 23 Dec 2026 (of \"A real voice\": \"it doesn't make sense to be searching for a voice… is this more like an integrations thing so you can search the integrations that are linked up (what is the list btw)\"). Not in the canvas. What the page says."],
  ["Only the ones in the public domain, or under a licence that lets a film use and change them.", "One search over every library, and Settings' list of them (src/libraries.ts, decision 66), at the owner's word on 23 Dec 2026 (of \"A real voice\": \"it doesn't make sense to be searching for a voice… is this more like an integrations thing so you can search the integrations that are linked up (what is the list btw)\"). Not in the canvas. What the page says."],
  ["The Library of Congress", "One search over every library, and Settings' list of them (src/libraries.ts, decision 66), at the owner's word on 23 Dec 2026 (of \"A real voice\": \"it doesn't make sense to be searching for a voice… is this more like an integrations thing so you can search the integrations that are linked up (what is the list btw)\"). Not in the canvas. A name or a press."],
  ["Recordings of people talking: interviews, oral histories and speeches. Scout looks here too.", "One search over every library, and Settings' list of them (src/libraries.ts, decision 66), at the owner's word on 23 Dec 2026 (of \"A real voice\": \"it doesn't make sense to be searching for a voice… is this more like an integrations thing so you can search the integrations that are linked up (what is the list btw)\"). Not in the canvas. What the page says."],
  ["Only the ones whose record says there are no known restrictions on using them.", "One search over every library, and Settings' list of them (src/libraries.ts, decision 66), at the owner's word on 23 Dec 2026 (of \"A real voice\": \"it doesn't make sense to be searching for a voice… is this more like an integrations thing so you can search the integrations that are linked up (what is the list btw)\"). Not in the canvas. What the page says."],
  ["Where Scout looks", "One search over every library, and Settings' list of them (src/libraries.ts, decision 66), at the owner's word on 23 Dec 2026 (of \"A real voice\": \"it doesn't make sense to be searching for a voice… is this more like an integrations thing so you can search the integrations that are linked up (what is the list btw)\"). Not in the canvas. A name or a press."],
  ["The newest videos of a channel he already knows. Searching all of YouTube by words needs a key from Google that isn't set up yet, and he can't read what is said in a video.", "One search over every library, and Settings' list of them (src/libraries.ts, decision 66), at the owner's word on 23 Dec 2026 (of \"A real voice\": \"it doesn't make sense to be searching for a voice… is this more like an integrations thing so you can search the integrations that are linked up (what is the list btw)\"). Not in the canvas. What the page says."],
  ["Episodes of a show whose feed he has, and their words when the show publishes them.", "One search over every library, and Settings' list of them (src/libraries.ts, decision 66), at the owner's word on 23 Dec 2026 (of \"A real voice\": \"it doesn't make sense to be searching for a voice… is this more like an integrations thing so you can search the integrations that are linked up (what is the list btw)\"). Not in the canvas. What the page says."],
  ["Television news", "One search over every library, and Settings' list of them (src/libraries.ts, decision 66), at the owner's word on 23 Dec 2026 (of \"A real voice\": \"it doesn't make sense to be searching for a voice… is this more like an integrations thing so you can search the integrations that are linked up (what is the list btw)\"). Not in the canvas. A name or a press."],
  ["What was said on American news channels since 2010, by its words.", "One search over every library, and Settings' list of them (src/libraries.ts, decision 66), at the owner's word on 23 Dec 2026 (of \"A real voice\": \"it doesn't make sense to be searching for a voice… is this more like an integrations thing so you can search the integrations that are linked up (what is the list btw)\"). Not in the canvas. What the page says."],
  ["News articles", "One search over every library, and Settings' list of them (src/libraries.ts, decision 66), at the owner's word on 23 Dec 2026 (of \"A real voice\": \"it doesn't make sense to be searching for a voice… is this more like an integrations thing so you can search the integrations that are linked up (what is the list btw)\"). Not in the canvas. A name or a press."],
  ["Articles from around the world, by their words.", "One search over every library, and Settings' list of them (src/libraries.ts, decision 66), at the owner's word on 23 Dec 2026 (of \"A real voice\": \"it doesn't make sense to be searching for a voice… is this more like an integrations thing so you can search the integrations that are linked up (what is the list btw)\"). Not in the canvas. What the page says."],
  ["With a key of your own", "One search over every library, and Settings' list of them (src/libraries.ts, decision 66), at the owner's word on 23 Dec 2026 (of \"A real voice\": \"it doesn't make sense to be searching for a voice… is this more like an integrations thing so you can search the integrations that are linked up (what is the list btw)\"). Not in the canvas. A name or a press."],
  ["Look at every shot and pick for each line", "Looking at an old film's shots (src/film-reel-see.ts, decision 64), built at the owner's ask on 23 Dec 2026 (of how it chooses footage: \"it does pose a problem no\"). Not in the canvas. The press."],
  ["Pick again", "Looking at an old film's shots (src/film-reel-see.ts, decision 64), built at the owner's ask on 23 Dec 2026 (of how it chooses footage: \"it does pose a problem no\"). Not in the canvas. The press once every shot has been looked at."],
  ["Claude looks at one still from each shot, says what is in it, and picks some for each line of your film. Nothing goes in the film until you press it.", "Looking at an old film's shots (src/film-reel-see.ts, decision 64), built at the owner's ask on 23 Dec 2026 (of how it chooses footage: \"it does pose a problem no\"). Not in the canvas. What the press does."],
  ["Aldershot can look at every shot and pick some for each line. It runs on your own Claude key.", "Looking at an old film's shots (src/film-reel-see.ts, decision 64), built at the owner's ask on 23 Dec 2026 (of how it chooses footage: \"it does pose a problem no\"). Not in the canvas. The same with no key."],
  ["Add your key in Settings", "Looking at an old film's shots (src/film-reel-see.ts, decision 64), built at the owner's ask on 23 Dec 2026 (of how it chooses footage: \"it does pose a problem no\"). Not in the canvas. The way to add one."],
  ["Picked for this line", "Looking at an old film's shots (src/film-reel-see.ts, decision 64), built at the owner's ask on 23 Dec 2026 (of how it chooses footage: \"it does pose a problem no\"). Not in the canvas. The heading over the picks."],
  ["Use it", "What was picked out of an old film, put on in one press (src/film-reel-use.ts, decision 191), 30 Dec 2026: the first film made the way a customer makes one had thirty-three presses of \"Use this shot\", and a line with three picks showed only the last. Not in the canvas."],
  ["Use these, cut to in this order", "What was picked out of an old film, put on in one press (src/film-reel-use.ts, decision 191), 30 Dec 2026: the first film made the way a customer makes one had thirty-three presses of \"Use this shot\", and a line with three picks showed only the last. Not in the canvas."],
  ["Put every line’s shots on the film", "What was picked out of an old film, put on in one press (src/film-reel-use.ts, decision 191), 30 Dec 2026: the first film made the way a customer makes one had thirty-three presses of \"Use this shot\", and a line with three picks showed only the last. Not in the canvas."],
  ["Only on lines with no picture yet. Where a line has two or more, it cuts from one to the next.", "What was picked out of an old film, put on in one press (src/film-reel-use.ts, decision 191), 30 Dec 2026: the first film made the way a customer makes one had thirty-three presses of \"Use this shot\", and a line with three picks showed only the last. Not in the canvas."],
  ["waiting.", "What was picked out of an old film, put on in one press (src/film-reel-use.ts, decision 191), 30 Dec 2026: the first film made the way a customer makes one had thirty-three presses of \"Use this shot\", and a line with three picks showed only the last. Not in the canvas."],
  ["Every line is recorded", "The pages agree and nothing is called free that isn't (decision 194), 30 Dec 2026, from the first film made the way a customer makes one. Not in the canvas. The canvas says \"in your voice\", which a page can't know."],
  ["Almost nothing", "The pages agree and nothing is called free that isn't (decision 194), 30 Dec 2026, from the first film made the way a customer makes one. Not in the canvas. The canvas says \"Nothing\"; a drawing is Claude on the person's own key."],
  ["Drawn in code on your own Claude key for under 1¢ each, words on screen, sound made visible, archives and free stock. No generating at all.", "The pages agree and nothing is called free that isn't (decision 194), 30 Dec 2026, from the first film made the way a customer makes one. Not in the canvas. What that choice takes."],
  ["Drawings are chosen by Claude on your own key, for under 1¢ each.", "The pages agree and nothing is called free that isn't (decision 194), 30 Dec 2026, from the first film made the way a customer makes one. Not in the canvas. Under the plan for a film's empty shots."],
  ["Here is the last one that finished.", "The pages agree and nothing is called free that isn't (decision 194), 30 Dec 2026, from the first film made the way a customer makes one. Not in the canvas. Over the last good export, while another is made or after one failed."],
  ["every shot made, every line recorded", "The pages agree and nothing is called free that isn't (decision 194), 30 Dec 2026, from the first film made the way a customer makes one. Not in the canvas. Beside a finished section."],
  ["The voice", "The pages agree and nothing is called free that isn't (decision 194), 30 Dec 2026, from the first film made the way a customer makes one. Not in the canvas. The check before a film goes out."],
  ["Every line is recorded.", "The pages agree and nothing is called free that isn't (decision 194), 30 Dec 2026, from the first film made the way a customer makes one. Not in the canvas. The same."],
  ["On your Claude key", "What a drawing takes, in the manual (decision 194), 30 Dec 2026. The canvas says \"Free\"; it is Claude choosing a design on the person's own key."],
  ["Have a voice read it", "A voice that isn't yours, reading the film, and how it says the names (src/film-voiced.ts, decision 199), 30 Dec 2026, asked for by the owner after the first film made the way a customer makes one. Not in the canvas. The page, and the way to it from the film's Script."],
  ["Every line you haven't recorded, read out. Put right how the names are said first, since a name said wrong is wrong in every line it's in. Lines you've recorded stay as they are unless you ask for the voice there, and your recording can always be put back.", "A voice that isn't yours, reading the film, and how it says the names (src/film-voiced.ts, decision 199), 30 Dec 2026, asked for by the owner after the first film made the way a customer makes one. Not in the canvas. What the page is for."],
  ["Who reads it", "A voice that isn't yours, reading the film, and how it says the names (src/film-voiced.ts, decision 199), 30 Dec 2026, asked for by the owner after the first film made the way a customer makes one. Not in the canvas. The voice."],
  ["You can also use a voice from your own ElevenLabs account, your own cloned voice among them.", "A voice that isn't yours, reading the film, and how it says the names (src/film-voiced.ts, decision 199), 30 Dec 2026, asked for by the owner after the first film made the way a customer makes one. Not in the canvas. Under it, with no key on."],
  ["Add your key in Settings", "A voice that isn't yours, reading the film, and how it says the names (src/film-voiced.ts, decision 199), 30 Dec 2026, asked for by the owner after the first film made the way a customer makes one. Not in the canvas. The way to put one on."],
  ["How to say the names", "A voice that isn't yours, reading the film, and how it says the names (src/film-voiced.ts, decision 199), 30 Dec 2026, asked for by the owner after the first film made the way a customer makes one. Not in the canvas. The names found in the script."],
  ["These are the names in your script. Listen to each, and where it's wrong, write it the way it sounds. Coble might be “KOH-bull”. Only the voice sees what you write here: the words on screen stay as they are.", "A voice that isn't yours, reading the film, and how it says the names (src/film-voiced.ts, decision 199), 30 Dec 2026, asked for by the owner after the first film made the way a customer makes one. Not in the canvas. Above them."],
  ["There are no names in this script. Add any word the voice gets wrong.", "A voice that isn't yours, reading the film, and how it says the names (src/film-voiced.ts, decision 199), 30 Dec 2026, asked for by the owner after the first film made the way a customer makes one. Not in the canvas. When none were found."],
  ["Save the voice and the names", "A voice that isn't yours, reading the film, and how it says the names (src/film-voiced.ts, decision 199), 30 Dec 2026, asked for by the owner after the first film made the way a customer makes one. Not in the canvas. The button."],
  ["The lines", "A voice that isn't yours, reading the film, and how it says the names (src/film-voiced.ts, decision 199), 30 Dec 2026, asked for by the owner after the first film made the way a customer makes one. Not in the canvas. The lines, and the button that reads them."],
  ["Not read yet", "A voice that isn't yours, reading the film, and how it says the names (src/film-voiced.ts, decision 199), 30 Dec 2026, asked for by the owner after the first film made the way a customer makes one. Not in the canvas. Under a line."],
  ["Read before you changed the line, the voice or a name", "A voice that isn't yours, reading the film, and how it says the names (src/film-voiced.ts, decision 199), 30 Dec 2026, asked for by the owner after the first film made the way a customer makes one. Not in the canvas. Under a line read another way."],
  ["Your recording", "A voice that isn't yours, reading the film, and how it says the names (src/film-voiced.ts, decision 199), 30 Dec 2026, asked for by the owner after the first film made the way a customer makes one. Not in the canvas. Under a line they read themselves."],
  ["Read it again", "A voice that isn't yours, reading the film, and how it says the names (src/film-voiced.ts, decision 199), 30 Dec 2026, asked for by the owner after the first film made the way a customer makes one. Not in the canvas. On a line that has been read."],
  ["A film's lines read in a voice from your ElevenLabs account, your own cloned voice among them. ElevenLabs charges your account for what it reads. When you make the key there, allow it Text to Speech and to read Voices.", "A voice that isn't yours, reading the film, and how it says the names (src/film-voiced.ts, decision 199), 30 Dec 2026, asked for by the owner after the first film made the way a customer makes one. Not in the canvas. Settings, Connections: the person's own ElevenLabs key."],
  ["Drag the photo to choose the part that's seen. The photo itself isn't changed.", "The part of a photo that fills the frame (src/photo-frame.ts, decision 200), 30 Dec 2026, asked for by the owner after photos of people came out cut at the chin. Not in the canvas. On the shot's page, under the photo."],
  ["Closer", "The part of a photo that fills the frame (src/photo-frame.ts, decision 200), 30 Dec 2026, asked for by the owner after photos of people came out cut at the chin. Not in the canvas. The slider."],
  ["Use this part", "The part of a photo that fills the frame (src/photo-frame.ts, decision 200), 30 Dec 2026, asked for by the owner after photos of people came out cut at the chin. Not in the canvas. Keeps it."],
  ["Find the face", "The part of a photo that fills the frame (src/photo-frame.ts, decision 200), 30 Dec 2026, asked for by the owner after photos of people came out cut at the chin. Not in the canvas. Has it looked at again."],
  ["Looking for the face. This page will show it.", "The part of a photo that fills the frame (src/photo-frame.ts, decision 200), 30 Dec 2026, asked for by the owner after photos of people came out cut at the chin. Not in the canvas. While it is."],
  ["Use this voice", "Putting the voice on a line that was recorded, and taking it off again (src/film-voiced.ts, decision 201), 30 Dec 2026, asked for by the owner. Not in the canvas. On a line they recorded."],
  ["Put my recording back", "Putting the voice on a line that was recorded, and taking it off again (src/film-voiced.ts, decision 201), 30 Dec 2026, asked for by the owner. Not in the canvas. On a line the voice is on."],
  ["Put all my recordings back", "Putting the voice on a line that was recorded, and taking it off again (src/film-voiced.ts, decision 201), 30 Dec 2026, asked for by the owner. Not in the canvas. Above the lines."],
  ["Countries, states or provinces to fill in, one a line", "Real maps (src/geo.ts, decision 202), 30 Dec 2026, asked for by the owner. Not in the canvas. A map's words, on its shot."],
  ["Places to pin, one a line", "Real maps (src/geo.ts, decision 202), 30 Dec 2026, asked for by the owner. Not in the canvas. The same."],
  ["Join the places in order (yes or no)", "Real maps (src/geo.ts, decision 202), 30 Dec 2026, asked for by the owner. Not in the canvas. The same."],
  ["An area (5 million acres) or a place", "Real maps (src/geo.ts, decision 202), 30 Dec 2026, asked for by the owner. Not in the canvas. Two sizes at one scale: its words, on its shot."],
  ["A country, state or province", "Real maps (src/geo.ts, decision 202), 30 Dec 2026, asked for by the owner. Not in the canvas. The same."],
  ["Words on this page", "Words on a photo of a page (src/page-words.ts, decision 203), 30 Dec 2026, asked for by the owner. Not in the canvas. On a photo's shot."],
  ["If it's a photo of a page, type some words that are on it, exactly as printed. The film goes in to them and lights them up as they're said.", "Words on a photo of a page (src/page-words.ts, decision 203), 30 Dec 2026, asked for by the owner. Not in the canvas. Under it."],
  ["Find them", "Words on a photo of a page (src/page-words.ts, decision 203), 30 Dec 2026, asked for by the owner. Not in the canvas. The button."],
  ["Take them off", "Words on a photo of a page (src/page-words.ts, decision 203), 30 Dec 2026, asked for by the owner. Not in the canvas. Once there are some."],
  ["Those words weren't found on this page. Check them against it, a few words at a time.", "Words on a photo of a page (src/page-words.ts, decision 203), 30 Dec 2026, asked for by the owner. Not in the canvas. When they aren't on it."],
  ["Found. The film goes in to them.", "Words on a photo of a page (src/page-words.ts, decision 203), 30 Dec 2026, asked for by the owner. Not in the canvas. When they are."],
  ["Reading the page. This will show when it's done.", "Words on a photo of a page (src/page-words.ts, decision 203), 30 Dec 2026, asked for by the owner. Not in the canvas. While it is read."],
  ["Listen to the words", "Listening to the words (src/film-hear.ts, decision 193), 30 Dec 2026, asked for by the owner: \"Play the whole film as voice and pauses only, before any picture. Cut and reorder lines there.\" Not in the canvas. The page, and the way to it from the film's Script."],
  ["The whole film as voice and pauses, with nothing to look at. Move a line or take it out, and listen again. The film changes when you save, and every line that stays keeps its pictures and its recording.", "Listening to the words (src/film-hear.ts, decision 193), 30 Dec 2026, asked for by the owner: \"Play the whole film as voice and pauses only, before any picture. Cut and reorder lines there.\" Not in the canvas. What the page is for."],
  ["Play it all", "Listening to the words (src/film-hear.ts, decision 193), 30 Dec 2026, asked for by the owner: \"Play the whole film as voice and pauses only, before any picture. Cut and reorder lines there.\" Not in the canvas. Starts it."],
  ["Save this order", "Listening to the words (src/film-hear.ts, decision 193), 30 Dec 2026, asked for by the owner: \"Play the whole film as voice and pauses only, before any picture. Cut and reorder lines there.\" Not in the canvas. Saves it."],
  ["Start over", "Listening to the words (src/film-hear.ts, decision 193), 30 Dec 2026, asked for by the owner: \"Play the whole film as voice and pauses only, before any picture. Cut and reorder lines there.\" Not in the canvas. Puts the list back as it was."],
  ["Take it out", "Listening to the words (src/film-hear.ts, decision 193), 30 Dec 2026, asked for by the owner: \"Play the whole film as voice and pauses only, before any picture. Cut and reorder lines there.\" Not in the canvas. On each line."],
  ["A line you haven't recorded is quiet for as long as it takes to say.", "Listening to the words (src/film-hear.ts, decision 193), 30 Dec 2026, asked for by the owner: \"Play the whole film as voice and pauses only, before any picture. Cut and reorder lines there.\" Not in the canvas. Said once, while there is one."],
  ["Nothing is said", "Listening to the words (src/film-hear.ts, decision 193), 30 Dec 2026, asked for by the owner: \"Play the whole film as voice and pauses only, before any picture. Cut and reorder lines there.\" Not in the canvas. Under a shot nobody speaks on."],
  ["From their clip", "Listening to the words (src/film-hear.ts, decision 193), 30 Dec 2026, asked for by the owner: \"Play the whole film as voice and pauses only, before any picture. Cut and reorder lines there.\" Not in the canvas. Under somebody else's words."],
  ["Saved.", "Listening to the words (src/film-hear.ts, decision 193), 30 Dec 2026, asked for by the owner: \"Play the whole film as voice and pauses only, before any picture. Cut and reorder lines there.\" Not in the canvas. Said once it is."],
  ["The film as it was is kept with its earlier versions.", "Listening to the words (src/film-hear.ts, decision 193), 30 Dec 2026, asked for by the owner: \"Play the whole film as voice and pauses only, before any picture. Cut and reorder lines there.\" Not in the canvas. The way back."],
  ["The voice is from a video of yours:", "A line whose voice is out of one of the person's own videos (src/film-lift.ts, decision 192), 30 Dec 2026, asked for by the owner: \"I want to hear only that sentence, while the picture shows vlog B, C and D.\" Not in the canvas. Over the part of the video it is from, on the shot's page."],
  ["Nothing in this film fits this line.", "Looking at an old film's shots (src/film-reel-see.ts, decision 64), built at the owner's ask on 23 Dec 2026 (of how it chooses footage: \"it does pose a problem no\"). Not in the canvas. The answer when there is none."],
  ["Every line", "Looking at an old film's shots (src/film-reel-see.ts, decision 64), built at the owner's ask on 23 Dec 2026 (of how it chooses footage: \"it does pose a problem no\"). Not in the canvas. Opens the film's lines."],
  ["The description is Claude's, from one still. The rest is measured: how long, how sharp and how steady a shot is.", "Looking at an old film's shots (src/film-reel-see.ts, decision 64), built at the owner's ask on 23 Dec 2026 (of how it chooses footage: \"it does pose a problem no\"). Not in the canvas. Who says what on a card."],
  ["Find its shots", "An old film's shots (src/film-reels.ts, src/ui/pages/film-reel.ts, decision 63), built at the owner's ask on 23 Dec 2026 (\"we need to make that system capable of doing something like that (and better)\"). Not in the canvas, which has no way into a film Scout found. The press on an Internet Archive film."],
  ["Cut through them as a montage", "An old film's shots (src/film-reels.ts, src/ui/pages/film-reel.ts, decision 63), built at the owner's ask on 23 Dec 2026 (\"we need to make that system capable of doing something like that (and better)\"). Not in the canvas, which has no way into a film Scout found. The press once two or more are on the shot."],
  ["See the shot", "An old film's shots (src/film-reels.ts, src/ui/pages/film-reel.ts, decision 63), built at the owner's ask on 23 Dec 2026 (\"we need to make that system capable of doing something like that (and better)\"). Not in the canvas, which has no way into a film Scout found. The way to the shot they are on."],
  ["Old films you've gone through", "An old film's shots (src/film-reels.ts, src/ui/pages/film-reel.ts, decision 63), built at the owner's ask on 23 Dec 2026 (\"we need to make that system capable of doing something like that (and better)\"). Not in the canvas, which has no way into a film Scout found. The heading over the way back to each."],
  ["Being gone through…", "An old film's shots (src/film-reels.ts, src/ui/pages/film-reel.ts, decision 63), built at the owner's ask on 23 Dec 2026 (\"we need to make that system capable of doing something like that (and better)\"). Not in the canvas, which has no way into a film Scout found. What the way back says while one is still working."],
  ["Nothing here knows what a shot is of. This sorts them by how they will hold up on screen: how long, how sharp and how steady they are, and how they move.", "An old film's shots (src/film-reels.ts, src/ui/pages/film-reel.ts, decision 63), built at the owner's ask on 23 Dec 2026 (\"we need to make that system capable of doing something like that (and better)\"). Not in the canvas, which has no way into a film Scout found. What the sorting is and isn't."],
  ["Press a picture to play that shot.", "An old film's shots (src/film-reels.ts, src/ui/pages/film-reel.ts, decision 63), built at the owner's ask on 23 Dec 2026 (\"we need to make that system capable of doing something like that (and better)\"). Not in the canvas, which has no way into a film Scout found. Beside the player."],
  ["Only the first ninety minutes were gone through.", "An old film's shots (src/film-reels.ts, src/ui/pages/film-reel.ts, decision 63), built at the owner's ask on 23 Dec 2026 (\"we need to make that system capable of doing something like that (and better)\"). Not in the canvas, which has no way into a film Scout found. A very long film, said plainly."],
  ["Use this shot", "An old film's shots (src/film-reels.ts, src/ui/pages/film-reel.ts, decision 63), built at the owner's ask on 23 Dec 2026 (\"we need to make that system capable of doing something like that (and better)\"). Not in the canvas, which has no way into a film Scout found. The press on a shot."],
  ["On your shot", "An old film's shots (src/film-reels.ts, src/ui/pages/film-reel.ts, decision 63), built at the owner's ask on 23 Dec 2026 (\"we need to make that system capable of doing something like that (and better)\"). Not in the canvas, which has no way into a film Scout found. On a shot already used."],
  ["Show the long shots", "An old film's shots (src/film-reels.ts, src/ui/pages/film-reel.ts, decision 63), built at the owner's ask on 23 Dec 2026 (\"we need to make that system capable of doing something like that (and better)\"). Not in the canvas, which has no way into a film Scout found. Opens the last group."],
  ["‹ Back to the shot", "An old film's shots (src/film-reels.ts, src/ui/pages/film-reel.ts, decision 63), built at the owner's ask on 23 Dec 2026 (\"we need to make that system capable of doing something like that (and better)\"). Not in the canvas, which has no way into a film Scout found. The way back."],
  ["its page on the Internet Archive", "An old film's shots (src/film-reels.ts, src/ui/pages/film-reel.ts, decision 63), built at the owner's ask on 23 Dec 2026 (\"we need to make that system capable of doing something like that (and better)\"). Not in the canvas, which has no way into a film Scout found. The link to the item."],
  ["Shorter than your shot: its last frame holds.", "An old film's shots (src/film-reels.ts, src/ui/pages/film-reel.ts, decision 63), built at the owner's ask on 23 Dec 2026 (\"we need to make that system capable of doing something like that (and better)\"). Not in the canvas, which has no way into a film Scout found. What happens when a found shot is shorter than the film's."],
  ["This is copying the whole film in and going through it. A half-hour film takes a few minutes. You can leave this page: it carries on.", "An old film's shots (src/film-reels.ts, src/ui/pages/film-reel.ts, decision 63), built at the owner's ask on 23 Dec 2026 (\"we need to make that system capable of doing something like that (and better)\"). Not in the canvas, which has no way into a film Scout found. While it works."],
  ["Listen for its beat", "The beat of a film's music and a montage cut on it (src/film-tempo.ts, src/film-montage.ts). The canvas has \"Cut to music\" as a way of its own with the tempo written into its data; the press on the music card that listens again, after a listening that failed or for a track put on before beats were listened for."],
  ["No limit", "How fast the home downloader may go (src/home-one.ts, decision 179), the owner's alone. Not in the canvas."],
  ["Pause the downloader", "The home downloader held back (src/home-one.ts, decision 179), the owner's alone: under Your computer in Settings. Not in the canvas, which has no downloader."],
  ["How fast it may go", "The home downloader held back (src/home-one.ts, decision 179), the owner's alone: under Your computer in Settings. Not in the canvas, which has no downloader."],
  ["One downloader for Aldershot and Canopticon", "The one downloader for Aldershot and Canopticon (src/home-one-agent.ts, decision 174), the owner's alone: under Your computer in Settings. Not in the canvas."],
  ["One program that asks both sites for work, at one pace, instead of two that don’t know about each other. It uses the keys already on your computer.", "The one downloader for Aldershot and Canopticon (src/home-one-agent.ts, decision 174), the owner's alone: under Your computer in Settings. Not in the canvas."],
  ["Both older downloaders are still on your computer and are given nothing while this one runs. They are turned off once it has sent a file to each site.", "The one downloader for Aldershot and Canopticon (src/home-one-agent.ts, decision 174), the owner's alone: under Your computer in Settings. Not in the canvas."],
  ["It has sent files to both sites, and the two older downloaders are turned off.", "The one downloader for Aldershot and Canopticon (src/home-one-agent.ts, decision 174), the owner's alone: under Your computer in Settings. Not in the canvas."],
  ["It fetches for Canopticon too, with that site’s own key.", "The one downloader for Aldershot and Canopticon (src/home-one-agent.ts, decision 174), the owner's alone: under Your computer in Settings. Not in the canvas."],
  ["On your Windows computer, open the Start menu, type PowerShell, and open Windows PowerShell. You don’t need to run it as administrator.", "The one downloader for Aldershot and Canopticon (src/home-one-agent.ts, decision 174), the owner's alone: under Your computer in Settings. Not in the canvas."],
  ["Copy the line below, paste it in (right-click pastes in PowerShell) and press Enter.", "The one downloader for Aldershot and Canopticon (src/home-one-agent.ts, decision 174), the owner's alone: under Your computer in Settings. Not in the canvas."],
  ["It says when it’s installed, and which keys it found. You can close the window.", "The one downloader for Aldershot and Canopticon (src/home-one-agent.ts, decision 174), the owner's alone: under Your computer in Settings. Not in the canvas."],
  ["Shorts from the film", "Shorts out of a finished film (src/film-shorts.ts, decision 175). Not in the canvas."],
  ["Make shorts from it", "Shorts out of a finished film (src/film-shorts.ts, decision 175). Not in the canvas."],
  ["Shorts", "Shorts out of a finished film (src/film-shorts.ts, decision 175). Not in the canvas."],
  ["The strongest exchanges in the film, and vertical versions of the ones you pick.", "Shorts out of a finished film (src/film-shorts.ts, decision 175). Not in the canvas."],
  ["Made", "Shorts out of a finished film (src/film-shorts.ts, decision 175). Not in the canvas."],
  ["Exchanges worth a short", "Shorts out of a finished film (src/film-shorts.ts, decision 175). Not in the canvas."],
  ["Nothing in the film is somebody in a clip and an answer to them in 15 seconds to a minute. You can still pick a stretch yourself.", "Shorts out of a finished film (src/film-shorts.ts, decision 175). Not in the canvas."],
  ["Make it vertical", "Shorts out of a finished film (src/film-shorts.ts, decision 175). Not in the canvas."],
  ["Make it again", "Shorts out of a finished film (src/film-shorts.ts, decision 175). Not in the canvas."],
  ["Download", "Shorts out of a finished film (src/film-shorts.ts, decision 175). Not in the canvas."],
  ["See it in the film", "Shorts out of a finished film (src/film-shorts.ts, decision 175). Not in the canvas."],
  ["Pick a stretch yourself", "Shorts out of a finished film (src/film-shorts.ts, decision 175). Not in the canvas."],
  ["Starts with", "Shorts out of a finished film (src/film-shorts.ts, decision 175). Not in the canvas."],
  ["Ends with", "Shorts out of a finished film (src/film-shorts.ts, decision 175). Not in the canvas."],
  ["You", "Shorts out of a finished film (src/film-shorts.ts, decision 175). Not in the canvas."],
  ["In the clip", "Shorts out of a finished film (src/film-shorts.ts, decision 175). Not in the canvas."],
  ["A short can be a minute and a half at most. Pick a later start or an earlier end.", "Shorts out of a finished film (src/film-shorts.ts, decision 175). Not in the canvas."],
  ["That is under five seconds. Pick a later end.", "Shorts out of a finished film (src/film-shorts.ts, decision 175). Not in the canvas."],
  ["It has to end after it starts.", "Shorts out of a finished film (src/film-shorts.ts, decision 175). Not in the canvas."],
  ["Three are being made already. Ask for this one when one of them is done.", "Shorts out of a finished film (src/film-shorts.ts, decision 175). Not in the canvas."],
  ["This takes a few minutes. You can leave this page.", "Shorts out of a finished film (src/film-shorts.ts, decision 175). Not in the canvas."],
  ["It stopped part way. Make it again.", "Shorts out of a finished film (src/film-shorts.ts, decision 175). Not in the canvas."],
  ["The exchanges that would make sense by themselves, with the reason for each. The ones you pick are made vertical, with the words underneath. Somebody talking fills the frame and is followed. Anything with writing, a drawing or a mark on it is shown whole. The film isn't changed.", "Shorts out of a finished film (src/film-shorts.ts, decision 175). Not in the canvas."],
  ["‹ Back to the export", "Shorts out of a finished film (src/film-shorts.ts, decision 175). Not in the canvas."],
  ["Find the originals", "Finding the original of a clip in the person's own videos (src/film-original.ts, decision 173). Not in the canvas."],
  ["Find the originals of the clips", "Finding the original of a clip in the person's own videos (src/film-original.ts, decision 173). Not in the canvas."],
  ["Clips that came from somebody else's upload are matched to the same moment in the person's own videos, by what is said in both.", "Finding the original of a clip in the person's own videos (src/film-original.ts, decision 173). Not in the canvas."],
  ["Whose own videos should the clips come from?", "Finding the original of a clip in the person's own videos (src/film-original.ts, decision 173). Not in the canvas."],
  ["Pick their channel, or paste a link to it.", "Finding the original of a clip in the person's own videos (src/film-original.ts, decision 173). Not in the canvas."],
  ["Their channel", "Finding the original of a clip in the person's own videos (src/film-original.ts, decision 173). Not in the canvas."],
  ["youtube.com/@name", "Finding the original of a clip in the person's own videos (src/film-original.ts, decision 173). Not in the canvas."],
  ["Use this channel", "Finding the original of a clip in the person's own videos (src/film-original.ts, decision 173). Not in the canvas."],
  ["Take it off", "Finding the original of a clip in the person's own videos (src/film-original.ts, decision 173). Not in the canvas."],
  ["Add another channel of theirs", "Finding the original of a clip in the person's own videos (src/film-original.ts, decision 173). Not in the canvas."],
  ["That isn't a YouTube channel. Paste its address, like youtube.com/@name.", "Finding the original of a clip in the person's own videos (src/film-original.ts, decision 173). Not in the canvas."],
  ["Four channels is the most.", "Finding the original of a clip in the person's own videos (src/film-original.ts, decision 173). Not in the canvas."],
  ["It costs nothing. Your computer reads the captions, in turn with everything else it fetches, so a whole film can take hours. You can leave this page.", "Finding the original of a clip in the person's own videos (src/film-original.ts, decision 173). Not in the canvas."],
  ["This is done by your own computer, and none is connected. Connect it in Settings, under Your computer.", "Finding the original of a clip in the person's own videos (src/film-original.ts, decision 173). Not in the canvas."],
  ["Your computer is off, asleep or offline. It starts when the computer is back on.", "Finding the original of a clip in the person's own videos (src/film-original.ts, decision 173). Not in the canvas."],
  ["This film has no clips from YouTube yet.", "Finding the original of a clip in the person's own videos (src/film-original.ts, decision 173). Not in the canvas."],
  ["Every clip whose channel is known is from their own videos already.", "Finding the original of a clip in the person's own videos (src/film-original.ts, decision 173). Not in the canvas."],
  ["Use the original", "Finding the original of a clip in the person's own videos (src/film-original.ts, decision 173). Not in the canvas."],
  ["In the film", "Finding the original of a clip in the person's own videos (src/film-original.ts, decision 173). Not in the canvas."],
  ["Look for it", "Finding the original of a clip in the person's own videos (src/film-original.ts, decision 173). Not in the canvas."],
  ["Look again", "Finding the original of a clip in the person's own videos (src/film-original.ts, decision 173). Not in the canvas."],
  ["In the film now", "Finding the original of a clip in the person's own videos (src/film-original.ts, decision 173). Not in the canvas."],
  ["Their own video", "Finding the original of a clip in the person's own videos (src/film-original.ts, decision 173). Not in the canvas."],
  ["The words are the same but the pace isn't, so this may be another time they said it. Play both.", "Finding the original of a clip in the person's own videos (src/film-original.ts, decision 173). Not in the canvas."],
  ["It went up after the other one, so it may not be the first.", "Finding the original of a clip in the person's own videos (src/film-original.ts, decision 173). Not in the canvas."],
  ["It is said in other videos of theirs too", "Finding the original of a clip in the person's own videos (src/film-original.ts, decision 173). Not in the canvas."],
  ["Channel not known yet", "Finding the original of a clip in the person's own videos (src/film-original.ts, decision 173). Not in the canvas."],
  ["Using the original changes the clip's link, its time and whose it is. A crop, and anything pointing at a place in the picture, is taken off, because the picture is laid out differently.", "Finding the original of a clip in the person's own videos (src/film-original.ts, decision 173). Not in the canvas."],
  ["Reading what is said in this clip…", "Finding the original of a clip in the person's own videos (src/film-original.ts, decision 173). Not in the canvas."],
  ["Searching their channel…", "Finding the original of a clip in the person's own videos (src/film-original.ts, decision 173). Not in the canvas."],
  ["Reading the likeliest of their videos…", "Finding the original of a clip in the person's own videos (src/film-original.ts, decision 173). Not in the canvas."],
  ["This video has no captions, so there is nothing to find it by.", "Finding the original of a clip in the person's own videos (src/film-original.ts, decision 173). Not in the canvas."],
  ["Too little is said in this clip to find it by.", "Finding the original of a clip in the person's own videos (src/film-original.ts, decision 173). Not in the canvas."],
  ["Nothing on the channel came up for it.", "Finding the original of a clip in the person's own videos (src/film-original.ts, decision 173). Not in the canvas."],
  ["It isn't in the likeliest videos on the channel. It may be in one that has been taken down, or on another site.", "Finding the original of a clip in the person's own videos (src/film-original.ts, decision 173). Not in the canvas."],
  ["Your computer couldn't read what is said in this video.", "Finding the original of a clip in the person's own videos (src/film-original.ts, decision 173). Not in the canvas."],
  ["Your computer couldn't search the channel.", "Finding the original of a clip in the person's own videos (src/film-original.ts, decision 173). Not in the canvas."],
  ["Your computer", "The home downloader (src/home-fetch.ts, decision 51), the owner's alone: Settings, Your computer, and the page a new key is shown on once. Not in the canvas, whose Scout finds and links and never fetches; built at the owner's ask on 16 Dec 2026 (\"for it to be all these placeholders instead of actual videos ruins the workflow\"), on the pattern of Canopticon's Settings, Home downloader."],
  ["Scout finds moments on YouTube and other sites, and a shot with one of his finds plays a placeholder until the footage is here. Sites like YouTube refuse downloads from a server, and let an ordinary home connection through. With this on, a small program on your Windows computer fetches the stretch each shot needs and sends it here, and the shot plays it.", "The home downloader (src/home-fetch.ts, decision 51), the owner's alone: Settings, Your computer, and the page a new key is shown on once. Not in the canvas, whose Scout finds and links and never fetches; built at the owner's ask on 16 Dec 2026 (\"for it to be all these placeholders instead of actual videos ruins the workflow\"), on the pattern of Canopticon's Settings, Home downloader."],
  ["Only you have this. What it fetches is for your own use: it is credited to its channel and linked, and it isn't cleared for publishing.", "The home downloader (src/home-fetch.ts, decision 51), the owner's alone: Settings, Your computer, and the page a new key is shown on once. Not in the canvas, whose Scout finds and links and never fetches; built at the owner's ask on 16 Dec 2026 (\"for it to be all these placeholders instead of actual videos ruins the workflow\"), on the pattern of Canopticon's Settings, Home downloader."],
  ["Make a key and the line to install it", "The home downloader (src/home-fetch.ts, decision 51), the owner's alone: Settings, Your computer, and the page a new key is shown on once. Not in the canvas, whose Scout finds and links and never fetches; built at the owner's ask on 16 Dec 2026 (\"for it to be all these placeholders instead of actual videos ruins the workflow\"), on the pattern of Canopticon's Settings, Home downloader."],
  ["Make a new key", "The home downloader (src/home-fetch.ts, decision 51), the owner's alone: Settings, Your computer, and the page a new key is shown on once. Not in the canvas, whose Scout finds and links and never fetches; built at the owner's ask on 16 Dec 2026 (\"for it to be all these placeholders instead of actual videos ruins the workflow\"), on the pattern of Canopticon's Settings, Home downloader."],
  ["Turn it off", "The home downloader (src/home-fetch.ts, decision 51), the owner's alone: Settings, Your computer, and the page a new key is shown on once. Not in the canvas, whose Scout finds and links and never fetches; built at the owner's ask on 16 Dec 2026 (\"for it to be all these placeholders instead of actual videos ruins the workflow\"), on the pattern of Canopticon's Settings, Home downloader."],
  ["A new key turns the old one off. Paste its line again and the program carries on with the new one.", "The home downloader (src/home-fetch.ts, decision 51), the owner's alone: Settings, Your computer, and the page a new key is shown on once. Not in the canvas, whose Scout finds and links and never fetches; built at the owner's ask on 16 Dec 2026 (\"for it to be all these placeholders instead of actual videos ruins the workflow\"), on the pattern of Canopticon's Settings, Home downloader."],
  ["Waiting", "The home downloader (src/home-fetch.ts, decision 51), the owner's alone: Settings, Your computer, and the page a new key is shown on once. Not in the canvas, whose Scout finds and links and never fetches; built at the owner's ask on 16 Dec 2026 (\"for it to be all these placeholders instead of actual videos ruins the workflow\"), on the pattern of Canopticon's Settings, Home downloader."],
  ["Getting it now", "The home downloader (src/home-fetch.ts, decision 51), the owner's alone: Settings, Your computer, and the page a new key is shown on once. Not in the canvas, whose Scout finds and links and never fetches; built at the owner's ask on 16 Dec 2026 (\"for it to be all these placeholders instead of actual videos ruins the workflow\"), on the pattern of Canopticon's Settings, Home downloader."],
  ["On its shot", "The home downloader (src/home-fetch.ts, decision 51), the owner's alone: Settings, Your computer, and the page a new key is shown on once. Not in the canvas, whose Scout finds and links and never fetches; built at the owner's ask on 16 Dec 2026 (\"for it to be all these placeholders instead of actual videos ruins the workflow\"), on the pattern of Canopticon's Settings, Home downloader."],
  ["Couldn't get it", "The home downloader (src/home-fetch.ts, decision 51), the owner's alone: Settings, Your computer, and the page a new key is shown on once. Not in the canvas, whose Scout finds and links and never fetches; built at the owner's ask on 16 Dec 2026 (\"for it to be all these placeholders instead of actual videos ruins the workflow\"), on the pattern of Canopticon's Settings, Home downloader."],
  ["Nothing asked for yet. Open a film whose shots have Scout's finds, or a cut with ghosts in it, and they go on its list.", "The home downloader (src/home-fetch.ts, decision 51), the owner's alone: Settings, Your computer, and the page a new key is shown on once. Not in the canvas, whose Scout finds and links and never fetches; built at the owner's ask on 16 Dec 2026 (\"for it to be all these placeholders instead of actual videos ruins the workflow\"), on the pattern of Canopticon's Settings, Home downloader."],
  ["Install it on your computer", "The home downloader (src/home-fetch.ts, decision 51), the owner's alone: Settings, Your computer, and the page a new key is shown on once. Not in the canvas, whose Scout finds and links and never fetches; built at the owner's ask on 16 Dec 2026 (\"for it to be all these placeholders instead of actual videos ruins the workflow\"), on the pattern of Canopticon's Settings, Home downloader."],
  ["This line has your new key in it. It's shown once: copy it now.", "The home downloader (src/home-fetch.ts, decision 51), the owner's alone: Settings, Your computer, and the page a new key is shown on once. Not in the canvas, whose Scout finds and links and never fetches; built at the owner's ask on 16 Dec 2026 (\"for it to be all these placeholders instead of actual videos ruins the workflow\"), on the pattern of Canopticon's Settings, Home downloader."],
  ["Select the whole line above and copy it. One click on it selects it all.", "The home downloader (src/home-fetch.ts, decision 51), the owner's alone: Settings, Your computer, and the page a new key is shown on once. Not in the canvas, whose Scout finds and links and never fetches; built at the owner's ask on 16 Dec 2026 (\"for it to be all these placeholders instead of actual videos ruins the workflow\"), on the pattern of Canopticon's Settings, Home downloader."],
  ["On your Windows computer, open the Start menu, type", "The home downloader (src/home-fetch.ts, decision 51), the owner's alone: Settings, Your computer, and the page a new key is shown on once. Not in the canvas, whose Scout finds and links and never fetches; built at the owner's ask on 16 Dec 2026 (\"for it to be all these placeholders instead of actual videos ruins the workflow\"), on the pattern of Canopticon's Settings, Home downloader."],
  ["and open", "The home downloader (src/home-fetch.ts, decision 51), the owner's alone: Settings, Your computer, and the page a new key is shown on once. Not in the canvas, whose Scout finds and links and never fetches; built at the owner's ask on 16 Dec 2026 (\"for it to be all these placeholders instead of actual videos ruins the workflow\"), on the pattern of Canopticon's Settings, Home downloader."],
  ["You don't need to run it as administrator.", "The home downloader (src/home-fetch.ts, decision 51), the owner's alone: Settings, Your computer, and the page a new key is shown on once. Not in the canvas, whose Scout finds and links and never fetches; built at the owner's ask on 16 Dec 2026 (\"for it to be all these placeholders instead of actual videos ruins the workflow\"), on the pattern of Canopticon's Settings, Home downloader."],
  ["Paste the line (right-click pastes in PowerShell) and press Enter. It says when it's installed. The first run downloads yt-dlp, ffmpeg and Deno into its own folder, about 200 MB, so the first clip takes a few minutes.", "The home downloader (src/home-fetch.ts, decision 51), the owner's alone: Settings, Your computer, and the page a new key is shown on once. Not in the canvas, whose Scout finds and links and never fetches; built at the owner's ask on 16 Dec 2026 (\"for it to be all these placeholders instead of actual videos ruins the workflow\"), on the pattern of Canopticon's Settings, Home downloader."],
  ["That's all. It starts by itself whenever you sign in to Windows, runs hidden, and asks for work once a minute. It runs beside Canopticon's downloader without either getting in the other's way.", "The home downloader (src/home-fetch.ts, decision 51), the owner's alone: Settings, Your computer, and the page a new key is shown on once. Not in the canvas, whose Scout finds and links and never fetches; built at the owner's ask on 16 Dec 2026 (\"for it to be all these placeholders instead of actual videos ruins the workflow\"), on the pattern of Canopticon's Settings, Home downloader."],
  ["If Windows asks whether to allow PowerShell through the firewall or SmartScreen warns about the download, allow it: the program only talks to this site and to GitHub, where its tools come from.", "The home downloader (src/home-fetch.ts, decision 51), the owner's alone: Settings, Your computer, and the page a new key is shown on once. Not in the canvas, whose Scout finds and links and never fetches; built at the owner's ask on 16 Dec 2026 (\"for it to be all these placeholders instead of actual videos ruins the workflow\"), on the pattern of Canopticon's Settings, Home downloader."],
  ["Back to Settings", "The home downloader (src/home-fetch.ts, decision 51), the owner's alone: Settings, Your computer, and the page a new key is shown on once. Not in the canvas, whose Scout finds and links and never fetches; built at the owner's ask on 16 Dec 2026 (\"for it to be all these placeholders instead of actual videos ruins the workflow\"), on the pattern of Canopticon's Settings, Home downloader."],
  ["Turned off. Its key no longer works. To take the program off your computer too, paste this into PowerShell:", "The home downloader (src/home-fetch.ts, decision 51), the owner's alone: Settings, Your computer, and the page a new key is shown on once. Not in the canvas, whose Scout finds and links and never fetches; built at the owner's ask on 16 Dec 2026 (\"for it to be all these placeholders instead of actual videos ruins the workflow\"), on the pattern of Canopticon's Settings, Home downloader."],
  ["One line at a time", "Recording over the film (src/ui/pages/film-record.ts, decision 103). The canvas's booth is a sheet over the Studio that reads a line at a time; the owner asked on 27 Dec 2026 for the flow, look and speed of recording to be better, was shown a clickable version with these words on it, and said \"looks good\"."],
  ["Keep rolling", "Recording over the film (src/ui/pages/film-record.ts, decision 103). The canvas's booth is a sheet over the Studio that reads a line at a time; the owner asked on 27 Dec 2026 for the flow, look and speed of recording to be better, was shown a clickable version with these words on it, and said \"looks good\"."],
  ["Voice only", "Recording over the film (src/ui/pages/film-record.ts, decision 103). The canvas's booth is a sheet over the Studio that reads a line at a time; the owner asked on 27 Dec 2026 for the flow, look and speed of recording to be better, was shown a clickable version with these words on it, and said \"looks good\"."],
  ["On camera", "Recording over the film (src/ui/pages/film-record.ts, decision 103). The canvas's booth is a sheet over the Studio that reads a line at a time; the owner asked on 27 Dec 2026 for the flow, look and speed of recording to be better, was shown a clickable version with these words on it, and said \"looks good\"."],
  [
    "A key for an agent you run, such as Claude with a skill or a script of your own, to search your moments, read why a cut is what it is, and fetch a cut's published receipts. It can read; it can't change, download or publish anything.",
    "Settings → Agents (src/agent.ts; docs/decisions/claude-skill.md, " +
      "second amendment). The prototype has no agent endpoint. The line " +
      "says what the key reaches and, as plainly, what it can't do, because " +
      "a key is a front door and the person making it should know which " +
      "rooms it opens. Signed off 20 Dec with the endpoint.",
  ],
  [
    "Make a key",
    "The Agents section's one button (src/agent.ts). The home downloader's " +
      "button says the same with more words because it also makes a line " +
      "to paste; an agent's key is only a key. Signed off 20 Dec.",
  ],
  ["Each thread in four moments: three like it, and one that isn't", "The thread map (src/thread-map.ts), folded under the archive sentence on the room's archive card. The canvas draws no thread map; the research (pass 4) names it as each thread with three typical moments and one outlier to play, and this is the fold that holds them. Signed off 20 Dec."],
  ["The one unlike the rest:", "Over a thread's one moment apart, in the thread map (src/thread-map.ts). Signed off 20 Dec."],
  ["Keep looking for a better angle", "The loop (src/loop.ts) on a plan, from the research's pass 4, Question 6, whose own rule is \"Keep looking for a better angle until two rounds change nothing, and ask me before switching.\" No canvas draws it. Signed off 20 Dec."],
  ["Keeps three other angles alive beside yours. Each round prices them again against your footage and rewrites the weakest, and it asks before switching. It stops after two rounds that change nothing.", "The loop (src/loop.ts) on a plan, from the research's pass 4, Question 6, whose own rule is \"Keep looking for a better angle until two rounds change nothing, and ask me before switching.\" No canvas draws it. Signed off 20 Dec."],
  ["Run a round", "The loop (src/loop.ts) on a plan, from the research's pass 4, Question 6, whose own rule is \"Keep looking for a better angle until two rounds change nothing, and ask me before switching.\" No canvas draws it. Signed off 20 Dec."],
  ["Switch to this angle", "The loop (src/loop.ts) on a plan, from the research's pass 4, Question 6, whose own rule is \"Keep looking for a better angle until two rounds change nothing, and ask me before switching.\" No canvas draws it. Signed off 20 Dec."],
  ["Starting: your plan and three others are being read against your footage. It takes a few minutes; come back to this page to see them.", "The loop's job (src/loop-run.ts), said on the plan while a step runs: on the real models a step took minutes, so it runs as a job and the page says so. Signed off 20 Dec."],
  ["A round is running. It takes a few minutes; come back to this page to see what changed.", "The loop's job (src/loop-run.ts), said on the plan while a step runs: on the real models a step took minutes, so it runs as a job and the page says so. Signed off 20 Dec."],
  ["The round stopped before it finished. Run it again.", "The loop's job (src/loop-run.ts), said on the plan while a step runs: on the real models a step took minutes, so it runs as a job and the page says so. Signed off 20 Dec."],
  ["A show's feed — its newest episodes that publish a transcript become searchable by what was said. Search under Highlights → External.", "The canvas's Add footage row says \"A show's feed — every episode becomes searchable by what was said. Lands under Highlights → External.\" Here only the newest episodes that publish their own transcript are read (src/podcast-feeds.ts): transcribing the rest costs money per hour and nothing has asked to spend it, and the lines show only for a search. Said as it is, on Videos."],
  ["What went wrong", "Owner-only, under Whether it is working in Settings: the site's own error log (src/site-errors.ts), the launch list's error tracking."],
  ["The last week of errors that reached the site: requests that failed, jobs that failed, and pages that threw in someone's browser. One mistake made many times is one row, with how many times.", "What the owner's error panel holds, and that one mistake is one row with a count."],
  ["Nothing has gone wrong in the last week that reached the site's log.", "The owner's error panel when it is empty."],
  ["SCENE", "The badge on the scene film on Home, beside the sample film's ESSAY (src/ui/pages/room.ts)."],
  ["The moon child", "The scene film's name (src/sample-scene2.ts): the opening of the owner's NASA essay, 22 Dec, told as one scene."],
  ["A section told as one scene, about a minute", "What the scene film on Home is, in the place the sample film says Video essay, 20 minutes (src/ui/pages/room.ts)."],
  ["The download stopped partway", "Settings, Your computer: why a fetch failed whose computer went to sleep on it (src/home-fetch.ts, claimNext)."],
  ["Full screen", "The film player's button, 22 Dec: the owner's \"there's no way to play the video full screen and just play it with audio\"."],
  ["Add the next part", "The box under a film's sections, 22 Dec: the owner's \"why is it a different project\". Pastes more of the script into the film it belongs to (src/film-script.ts, addToPlan)."],
  ["Paste more of what you'll say. It's laid out as the next section, and nothing already in the film changes. Start it with a line like “# The novel” to name it.", "What that box does."],
  ["Add it", "Its press."],
  ["Make this a scene", "A section's press, 22 Dec: the owner's \"can we build the moon thing out more\". Has the section written as one scene by a model on the person's own key (src/scene-write.ts). Not the canvas's."],
  ["Make it again", "The same press on a section that has a scene, beside the box that says what should be different."],
  ["Take the scene off", "The way back: the section plays as its shots again, and the scene is kept."],
  ["One picture that moves with your words, made for you. It runs on your own Claude key.", "What a scene is, for somebody with no Claude key, whose press is the link after it."],
  ["Add your key in Settings", "That link: to the Claude key's own row in Settings."],
  ["Music made for the film", "A film-wide rule of the owner's, 22 Dec: \"code sound should be ambient and like cinematic sound track\", then \"more of a soundtrack that's underscored\" (src/scene-score.ts). Not the canvas's; the Rules lens lists it after the house look."],
  ["A section told as one scene gets its own quiet synthesiser music under it, written from what is on screen: a chord turns as a line starts, and what arrives or opens out swells up from it and goes back. It drops under your voice and under a clip. Your own track takes its place. Off, the scene is silent but for its voices.", "The music rule's line on the Rules lens: what it does, when it gives way, and what switching it off leaves."],
  ["Film real photos like a documentary", "A film-wide rule of the owner's, 22 Dec, after the look in design/look: \"let's just see it through the ALDERSHOT system\". Not the canvas's; the Rules lens lists it after the joins (src/photo-table.ts, src/film-wide.ts)."],
  ["A photo or a scan lies on a table under a light, and the camera drifts over it, sharp where it's looking, with dust in the air. Choose another camera on any shot's page. Off, a photo fills the frame and pushes in slowly.", "The photo rule's line on the Rules lens: what it does, where one shot is changed, and what off means."],
  ["On a table, lit", "The name of that camera among a still's on the shot's page (src/ui/pages/film-shot.ts, MOVE_TEXT)."],
  ["A pull back starts there, and a photo on a table is lit and sharpest there.", "Under a still's cameras: what clicking the picture does for the two of ours that are aimed."],
  ["Sign in and your film starts there.", "Decision 62: over the sign-in on the front page, once a sentence has been given to its box. The design goes straight to an email field; the app has Google too, so the step says what it is."],
  ["“Make act two slower, and use real photographs wherever they exist”", "Decision 62, the front page: the design (design/canvas/Front page.dc.html) holds this in its script, joined to its quotation marks or full stop as it is drawn."],
  ["“Keep it free, and add captions”", "Decision 62, the front page: the design (design/canvas/Front page.dc.html) holds this in its script, joined to its quotation marks or full stop as it is drawn."],
  ["“Make every scene look like this still”", "Decision 62, the front page: the design (design/canvas/Front page.dc.html) holds this in its script, joined to its quotation marks or full stop as it is drawn."],
  ["Make act two slower, and use real photographs wherever they exist.", "Decision 62, the front page: the design (design/canvas/Front page.dc.html) holds this in its script, joined to its quotation marks or full stop as it is drawn."],
  ["Told in your voice", "Decision 61 (the owner, 23 Dec: a film with no places kept for him on camera, \"maybe it's just voiceover\"): how a film is told, chosen when it is started and kept as two film-wide rules (src/film-wide.ts, TOLD_WAYS)."],
  ["You read the script and your reading sets the timing. Off, every line you would say is words on the picture instead, and nothing waits to be recorded.", "Decision 61 (the owner, 23 Dec: a film with no places kept for him on camera, \"maybe it's just voiceover\"): how a film is told, chosen when it is started and kept as two film-wide rules (src/film-wide.ts, TOLD_WAYS)."],
  ["You appear on camera", "Decision 61 (the owner, 23 Dec: a film with no places kept for him on camera, \"maybe it's just voiceover\"): how a film is told, chosen when it is started and kept as two film-wide rules (src/film-wide.ts, TOLD_WAYS)."],
  ["The film keeps a place for each line you say to camera. Off, those shots are footage Scout looks for, and nothing waits for you to film it.", "Decision 61 (the owner, 23 Dec: a film with no places kept for him on camera, \"maybe it's just voiceover\"): how a film is told, chosen when it is started and kept as two film-wide rules (src/film-wide.ts, TOLD_WAYS)."],
  ["Told with", "Decision 61 (the owner, 23 Dec: a film with no places kept for him on camera, \"maybe it's just voiceover\"): how a film is told, chosen when it is started and kept as two film-wide rules (src/film-wide.ts, TOLD_WAYS)."],
  ["Words on screen", "Decision 61 (the owner, 23 Dec: a film with no places kept for him on camera, \"maybe it's just voiceover\"): how a film is told, chosen when it is started and kept as two film-wide rules (src/film-wide.ts, TOLD_WAYS)."],
  ["My voice", "Decision 61 (the owner, 23 Dec: a film with no places kept for him on camera, \"maybe it's just voiceover\"): how a film is told, chosen when it is started and kept as two film-wide rules (src/film-wide.ts, TOLD_WAYS)."],
  ["Me on camera", "Decision 61 (the owner, 23 Dec: a film with no places kept for him on camera, \"maybe it's just voiceover\"): how a film is told, chosen when it is started and kept as two film-wide rules (src/film-wide.ts, TOLD_WAYS)."],
  ["You can change this later under Rules.", "Decision 61 (the owner, 23 Dec: a film with no places kept for him on camera, \"maybe it's just voiceover\"): how a film is told, chosen when it is started and kept as two film-wide rules (src/film-wide.ts, TOLD_WAYS)."],
  ["Words on the picture", "Decision 61 (the owner, 23 Dec: a film with no places kept for him on camera, \"maybe it's just voiceover\"): how a film is told, chosen when it is started and kept as two film-wide rules (src/film-wide.ts, TOLD_WAYS)."],
  ["Room to breathe", "A film-wide rule of the owner's, 26 Dec, on the first film cut from real clips: \"the pacing needs to be a bit better\" (decision 100)."],
  ["The picture stays a moment after a line and after somebody's own words, and longer at the end of a section. Where a line runs through several clips, each comes in where a phrase starts. Off, one thing follows the last with no pause, and clips under a line are all the same length.", "A film-wide rule of the owner's, 26 Dec, on the first film cut from real clips: \"the pacing needs to be a bit better\" (decision 100)."],
  ["Small sounds and slow moves", "A film-wide rule of the owner's, 26 Dec, on the first film cut from real clips: \"the pacing needs to be a bit better\" (decision 100)."],
  ["A low hit as a title lands, air rising into it and into each new section, and a slow push in on clips nobody is heard in. Off, there are none.", "A film-wide rule of the owner's, 26 Dec, on the first film cut from real clips: \"the pacing needs to be a bit better\" (decision 100)."],
  ["A clip's sound starts on its first word and stops as its last one ends. A title comes up over the next line's picture, and that picture stays. A still drifts the way the shot before it was moving. Each shot's page says what crosses its cuts. Off, every cut is clean.", "A film-wide rule of the owner's, 26 Dec, on the first film cut from real clips: \"the pacing needs to be a bit better\" (decision 100)."],
  ["Low, dark synthesiser music written from the film itself, so a pause is never dead air. It comes up into a title, turns as a line starts, drops under your voice and stops while somebody in a clip is talking. Your own track takes its place. Off, the film is silent but for its voices.", "A film-wide rule of the owner's, 26 Dec, on the first film cut from real clips: \"the pacing needs to be a bit better\" (decision 100)."],
  ["Smooth the cuts", "A film-wide rule of the owner's, 21 Dec: \"each shot looked great ... but the full video had no flow\". Not the canvas's; the Rules lens lists it beside the house look (src/film-joins.ts, src/film-wide.ts)."],
  ["A clip's own sound comes in a moment before its picture and runs on a moment after it, fading, and a still drifts the way the shot before it was moving. Each shot's page says what crosses its cuts. Off, every cut is clean.", "The joins rule's line on the Rules lens: what it does (a J-cut, an L-cut, motion carried), where it is said, and what off means."],
  ["From a rule: smooth the cuts. It switches off under Rules.", "Under a shot's joins on its page (src/ui/pages/film-shot.ts, JOINS_FROM): where they come from, as the credit and captions lines say theirs."],
  ["Its own sound comes in 1.5 seconds early, under the shot before.", "A J-cut said on the shot's page (src/film-joins.ts, joinSays)."],
  ["Pixabay's photos and videos come with your own key, in Settings under Connections.", "On a shot's page under the Archive's films, with no Pixabay key (src/ui/pages/film-shot.ts, pixabayBlock): bring your own key, said where the library would be, with the way to Settings."],
  ["Photos and video from Pixabay", "The heading over Pixabay's results on a shot's page (src/stock-pixabay.ts), on the person's own key."],
  ["On your own Pixabay key. Free to use in a film, credit or not; the credit is kept beside it anyway. Only what you use is copied.", "Under Pixabay's heading: whose key, the Pixabay Content License in a sentence, and that only what is used is copied (Pixabay's terms ask that files aren't linked from elsewhere)."],
  ["Pixabay has nothing for that. Try fewer words.", "Pixabay's empty result on a shot's page."],
  ["Connections", "Settings as five rows that say how things stand, and money in credits (decision 195, 30 Dec 2026; the owner agreed the rows from a sketch)."],
  ["Running the site", "Settings as five rows that say how things stand, and money in credits (decision 195, 30 Dec 2026; the owner agreed the rows from a sketch)."],
  ["Upload videos", "Footage as one library: searched, narrowed, gathered, grouped and grown (decision 197, 30 Dec 2026; the owner: a database of footage people want to grow and find things in)."],
  ["Or paste links to videos", "Footage as one library: searched, narrowed, gathered, grouped and grown (decision 197, 30 Dec 2026; the owner: a database of footage people want to grow and find things in)."],
  ["One or many. They're kept here with their title and channel, ready to use in any project.", "Footage as one library: searched, narrowed, gathered, grouped and grown (decision 197, 30 Dec 2026; the owner: a database of footage people want to grow and find things in)."],
  ["Keep them", "Footage as one library: searched, narrowed, gathered, grouped and grown (decision 197, 30 Dec 2026; the owner: a database of footage people want to grow and find things in)."],
  ["Groups and filters", "Footage as one library: searched, narrowed, gathered, grouped and grown (decision 197, 30 Dec 2026; the owner: a database of footage people want to grow and find things in)."],
  ["New group", "Footage as one library: searched, narrowed, gathered, grouped and grown (decision 197, 30 Dec 2026; the owner: a database of footage people want to grow and find things in)."],
  ["Names to look for", "Footage as one library: searched, narrowed, gathered, grouped and grown (decision 197, 30 Dec 2026; the owner: a database of footage people want to grow and find things in)."],
  ["With commas between them. Any video with one in its title or channel goes in by itself, now and later.", "Footage as one library: searched, narrowed, gathered, grouped and grown (decision 197, 30 Dec 2026; the owner: a database of footage people want to grow and find things in)."],
  ["Make the group", "Footage as one library: searched, narrowed, gathered, grouped and grown (decision 197, 30 Dec 2026; the owner: a database of footage people want to grow and find things in)."],
  ["Make a group", "Footage as one library: searched, narrowed, gathered, grouped and grown (decision 197, 30 Dec 2026; the owner: a database of footage people want to grow and find things in)."],
  ["Where it stands", "Footage as one library: searched, narrowed, gathered, grouped and grown (decision 197, 30 Dec 2026; the owner: a database of footage people want to grow and find things in)."],
  ["Channels", "Footage as one library: searched, narrowed, gathered, grouped and grown (decision 197, 30 Dec 2026; the owner: a database of footage people want to grow and find things in)."],
  ["Also here", "Footage as one library: searched, narrowed, gathered, grouped and grown (decision 197, 30 Dec 2026; the owner: a database of footage people want to grow and find things in)."],
  ["Look in what's said", "Footage as one library: searched, narrowed, gathered, grouped and grown (decision 197, 30 Dec 2026; the owner: a database of footage people want to grow and find things in)."],
  ["Edit this group", "Footage as one library: searched, narrowed, gathered, grouped and grown (decision 197, 30 Dec 2026; the owner: a database of footage people want to grow and find things in)."],
  ["Delete the group", "Footage as one library: searched, narrowed, gathered, grouped and grown (decision 197, 30 Dec 2026; the owner: a database of footage people want to grow and find things in)."],
  ["Gather by", "Footage as one library: searched, narrowed, gathered, grouped and grown (decision 197, 30 Dec 2026; the owner: a database of footage people want to grow and find things in)."],
  ["Recently added", "Footage as one library: searched, narrowed, gathered, grouped and grown (decision 197, 30 Dec 2026; the owner: a database of footage people want to grow and find things in)."],
  ["Newest video", "Footage as one library: searched, narrowed, gathered, grouped and grown (decision 197, 30 Dec 2026; the owner: a database of footage people want to grow and find things in)."],
  ["Oldest video", "Footage as one library: searched, narrowed, gathered, grouped and grown (decision 197, 30 Dec 2026; the owner: a database of footage people want to grow and find things in)."],
  ["Most used", "Footage as one library: searched, narrowed, gathered, grouped and grown (decision 197, 30 Dec 2026; the owner: a database of footage people want to grow and find things in)."],
  ["Nothing matches that.", "Footage as one library: searched, narrowed, gathered, grouped and grown (decision 197, 30 Dec 2026; the owner: a database of footage people want to grow and find things in)."],
  ["Take something off, or look for the words in what's said.", "Footage as one library: searched, narrowed, gathered, grouped and grown (decision 197, 30 Dec 2026; the owner: a database of footage people want to grow and find things in)."],
  ["Put them in…", "Footage as one library: searched, narrowed, gathered, grouped and grown (decision 197, 30 Dec 2026; the owner: a database of footage people want to grow and find things in)."],
  ["A new group…", "Footage as one library: searched, narrowed, gathered, grouped and grown (decision 197, 30 Dec 2026; the owner: a database of footage people want to grow and find things in)."],
  ["Take out of this group", "Footage as one library: searched, narrowed, gathered, grouped and grown (decision 197, 30 Dec 2026; the owner: a database of footage people want to grow and find things in)."],
  ["Kept to use again", "Footage as one library: searched, narrowed, gathered, grouped and grown (decision 197, 30 Dec 2026; the owner: a database of footage people want to grow and find things in)."],
  ["Nothing kept yet. On a shot with a clip, keep it to use in other films.", "Footage as one library: searched, narrowed, gathered, grouped and grown (decision 197, 30 Dec 2026; the owner: a database of footage people want to grow and find things in)."],
  ["No film uses this yet. To use it, tick it on Footage and put it in a film.", "Footage as one library: searched, narrowed, gathered, grouped and grown (decision 197, 30 Dec 2026; the owner: a database of footage people want to grow and find things in)."],
  ["This one plays on its own site.", "Footage as one library: searched, narrowed, gathered, grouped and grown (decision 197, 30 Dec 2026; the owner: a database of footage people want to grow and find things in)."],
  ["A group", "Footage as one library: searched, narrowed, gathered, grouped and grown (decision 197, 30 Dec 2026; the owner: a database of footage people want to grow and find things in)."],
  ["A film", "Footage as one library: searched, narrowed, gathered, grouped and grown (decision 197, 30 Dec 2026; the owner: a database of footage people want to grow and find things in)."],
  ["What it is", "Footage as one library: searched, narrowed, gathered, grouped and grown (decision 197, 30 Dec 2026; the owner: a database of footage people want to grow and find things in)."],
  ["Add pictures", "Pictures up on a word, in the cut's box (decision 198, 30 Dec 2026)."],
  ["Take off", "Pictures up on a word, in the cut's box (decision 198, 30 Dec 2026)."],
  ["Use this key", "Settings as five rows that say how things stand, and money in credits (decision 195, 30 Dec 2026; the owner agreed the rows from a sketch)."],
  ["‹ Settings", "Settings as five rows that say how things stand, and money in credits (decision 195, 30 Dec 2026; the owner agreed the rows from a sketch)."],
  ["Only you see this.", "Settings as five rows that say how things stand, and money in credits (decision 195, 30 Dec 2026; the owner agreed the rows from a sketch)."],
  ["For developers", "Settings as five rows that say how things stand, and money in credits (decision 195, 30 Dec 2026; the owner agreed the rows from a sketch)."],
  ["Integrations", "Settings' Integrations section (src/ui/pages/settings.ts, integrationsBlock): the upgrade list's tenth swing and the owner's 21 Dec call that every outside service is connected per person, on their own account. The section's heading, in place of the canvas's Connected: it holds the Claude key, the picture makers and the libraries."],
  ["Libraries", "Settings' Integrations section (src/ui/pages/settings.ts, integrationsBlock): the upgrade list's tenth swing and the owner's 21 Dec call that every outside service is connected per person, on their own account. The sub-heading over Pixabay and Epidemic Sound."],
  ["Free photos and videos for your shots, beside NASA's and the Internet Archive's, under Pixabay's own licence. Your key is used for searching only.", "Settings' Integrations section (src/ui/pages/settings.ts, integrationsBlock): the upgrade list's tenth swing and the owner's 21 Dec call that every outside service is connected per person, on their own account. What Pixabay's row connects (src/service-keys.ts)."],
  ["Epidemic Sound", "Settings' Integrations section (src/ui/pages/settings.ts, integrationsBlock): the upgrade list's tenth swing and the owner's 21 Dec call that every outside service is connected per person, on their own account. The row for Epidemic, which can't be connected."],
  ["Epidemic Sound gives its API to approved partners only, so a personal key can't connect here. A track you've downloaded from your Epidemic account goes on a film as your own music file.", "Settings' Integrations section (src/ui/pages/settings.ts, integrationsBlock): the upgrade list's tenth swing and the owner's 21 Dec call that every outside service is connected per person, on their own account. Why Epidemic can't be connected, and the route that works (a film's own music file, src/film-music.ts)."],
  ["YouTube, Twitch and Vimeo", "Settings' Integrations section (src/ui/pages/settings.ts, integrationsBlock): the upgrade list's tenth swing and the owner's 21 Dec call that every outside service is connected per person, on their own account. Listed as coming later, so nobody looks for a box that isn't there."],
  ["Your own channels, to bring your videos in and send finished ones out. Coming later.", "Settings' Integrations section (src/ui/pages/settings.ts, integrationsBlock): the upgrade list's tenth swing and the owner's 21 Dec call that every outside service is connected per person, on their own account. What connecting the channels will do, said as not built yet."],
  ["Picture to video", "Settings' Integrations section (src/ui/pages/settings.ts, integrationsBlock): the upgrade list's tenth swing and the owner's 21 Dec call that every outside service is connected per person, on their own account. Listed as coming later (the owner chose to build it on each person's own key)."],
  ["One provider that turns a still into a few seconds of motion, on your own key. Coming later.", "Settings' Integrations section (src/ui/pages/settings.ts, integrationsBlock): the upgrade list's tenth swing and the owner's 21 Dec call that every outside service is connected per person, on their own account. What it will do, said as not built yet."],
  ["Each of these runs on your own account, at its own rates, with nothing added. Aldershot pays for none of them, and a key that fails never falls back to ours.", "Settings' Integrations section (src/ui/pages/settings.ts, integrationsBlock): the upgrade list's tenth swing and the owner's 21 Dec call that every outside service is connected per person, on their own account. The section's first line: bring your own key, said once for every row."],
  ["Then direct it and fill it: every shot is decided, Scout looks for the real things and Sketch draws the rest.", "The choice under the script on New film (src/ui/pages/film-new.ts, MAKE_IT): the upgrade list's ninth swing, an essay from one sentence. Ticked for a draft, offered for your own script; the director's job sends the crew after it (src/film-crew-send.ts)."],
  ["Writing a first draft of the script from your sentence. It takes a few seconds, and you read it before anything is made.", "Said on New film while the first draft is asked for from the room's essay door (src/ui/pages/film-new.ts, DRAFTING)."],
  ["A long video", "The landing page's three doors (src/ui/pages/landing.ts, DOORS): the owner's choice of 21 Dec, one box that reads what you bring. What you bring, as the room's box reads it (src/door.ts)."],
  ["your ten best shorts, ranked, captioned and vertical", "The landing page's first door: what a long video with nothing typed comes back as (src/door-run.ts), made in one press of Make these."],
  ["A script", "The landing page's second door (src/door.ts: pasted text that reads as a script)."],
  ["a film, filled and directed scene by scene", "The landing page's second door: what a script comes back as (Fill the film, and Direct the film)."],
  ["A subject", "The landing page's third door (src/door.ts: a subject, by the essay words begin reads)."],
  ["a researched essay, with its sources", "The landing page's third door: a plan, with Scout's finds and their links as receipts."],
  ["Vertical, captioned, following the speaker. They land in Footage, under Exports.", "Beside Make these on the Shorts list (src/ui/pages/cut.ts, makeAll): the owner's choice of 21 Dec, one box with three doors, where a video with nothing typed opens on its best shorts; this says what one press makes and where they go."],
  ["The house look", "The owner's ask of 20 Dec (src/house.ts): a look every film has from the start, without anyone choosing it. Not the canvas's; a film-wide rule like its others, on by default, so it can be switched off."],
  ["A cool light and soft edges over every shot, a fine grain, a rush of air into each new section, and a quiet bed under the voice when there's no music. Off, the film is its shots and nothing over them.", "The house look's line under Rules (src/house.ts), saying what it lays over the film and what switching it off leaves."],
  ["Or start from a sentence", "On Start from your script (src/film-draft.ts): a sentence in, a first draft of the script out, into the same box a pasted script goes in. The canvas's Home takes a sentence and opens its one planned essay; this is the part of that which exists. The label on the sentence box."],
  ["Say what the film is about and a first draft of the script is written into the box below, for you to read and change. Nothing becomes a film until you lay it out.", "On Start from your script (src/film-draft.ts): a sentence in, a first draft of the script out, into the same box a pasted script goes in. The canvas's Home takes a sentence and opens its one planned essay; this is the part of that which exists. What pressing the button does and does not do."],
  ["Draft a script", "On Start from your script (src/film-draft.ts): a sentence in, a first draft of the script out, into the same box a pasted script goes in. The canvas's Home takes a sentence and opens its one planned essay; this is the part of that which exists. The button."],
  ["The source, as a link if it has one", "How a source stands to its claim (src/film-claims.ts). The canvas shows the three verdicts on a worked example; here the person says which their source is when they give it, so the question and its answers need words. A page of a book is a source and has no link, so the link is asked for and not demanded."],
  ["What kind of source it is", "How a source stands to its claim (src/film-claims.ts). The canvas shows the three verdicts on a worked example; here the person says which their source is when they give it, so the question and its answers need words. The question."],
  ["Not said", "How a source stands to its claim (src/film-claims.ts). The canvas shows the three verdicts on a worked example; here the person says which their source is when they give it, so the question and its answers need words. The answer when nobody has said."],
  ["The thing itself: the document, the recording, the data", "How a source stands to its claim (src/film-claims.ts). The canvas shows the three verdicts on a worked example; here the person says which their source is when they give it, so the question and its answers need words. Shown afterwards as the canvas's 'Confirmed'."],
  ["Someone else reporting it", "How a source stands to its claim (src/film-claims.ts). The canvas shows the three verdicts on a worked example; here the person says which their source is when they give it, so the question and its answers need words. Shown afterwards as the canvas's 'Secondary only'."],
  ["Only that somebody said so", "How a source stands to its claim (src/film-claims.ts). The canvas shows the three verdicts on a worked example; here the person says which their source is when they give it, so the question and its answers need words. Shown afterwards as the canvas's 'Attributed'."],
  ["Named with no link, not checked by Aldershot.", "How a source stands to its claim (src/film-claims.ts). The canvas shows the three verdicts on a worked example; here the person says which their source is when they give it, so the question and its answers need words. Under a source given by name: the same plain line a linked source gets about nobody here having checked it."],
  ["Say where the source is: its link, or its name if it has no link.", "How a source stands to its claim (src/film-claims.ts). The canvas shows the three verdicts on a worked example; here the person says which their source is when they give it, so the question and its answers need words. What a source with neither is told."],
  [
    "End at",
    "Under 'Start at' on a shot's clip: where the clip stops, which is the " +
      "shot's length. The canvas trims by dragging on a timeline; this is " +
      "the same choice as a time.",
  ],
  ["End here", "Beside that box: take the end from where the clip is playing on the page."],
  ["This sets the shot's length, to the nearest second.", "The line beside 'End here': a clip has no out-point of its own, so ending it is setting how long the shot runs."],
  [
    "Fits this shot",
    "On the shot's page, on the moments at the head of 'From your footage' " +
      "that To do offered for it, so the ones chosen for the shot are told " +
      "from the ones that only share a word.",
  ],
  [
    "Might be claims",
    "A group at the foot of To do, only while the film checks its facts: " +
      "lines with a year, a figure, someone's words or a superlative that " +
      "nobody has marked. The canvas marks claims by hand; this points at " +
      "the lines worth the look and decides nothing.",
  ],
  [
    "Lines with a year, a figure, a “first” or someone's words in them, which nobody has marked. Mark the ones that claim something, so the film can show what backs them.",
    "The line under that heading: what put a line on the list, and what " +
      "marking one gets you.",
  ],
  ["Mark it", "Beside a line that might be a claim: opens its shot at the claim box."],
  ["Not a claim", "Beside the same line: the suggestion goes and stays gone while the line keeps these words."],
  ["It has a year in it.", "Why a line was offered as a possible claim."],
  ["It has a figure in it.", "Why a line was offered as a possible claim."],
  ["It says what someone said.", "Why a line was offered as a possible claim."],
  ["It says first, only, most or never.", "Why a line was offered as a possible claim."],
  [
    "Upload the file",
    "On the page of a found shot, or one asked of Scout. The canvas's " +
      "uploads are 'Upload a take' and 'Upload a clip', for footage that " +
      "is yours; this is somebody else's footage that you have as a file, " +
      "and neither of those names it.",
  ],
  [
    "The footage itself",
    "The heading over that upload, where a shot of you says 'You, on " +
      "camera' and an archive shot says 'Your archive'.",
  ],
  [
    "If you have this footage as a file you're allowed to use, upload it and it plays on this shot. Nothing is downloaded for you. Where the shot has a credit, the credit stays.",
    "Under that heading before a file is there. The canvas links found " +
      "footage and never plays it; here a file the person brings does " +
      "play, so the page has to say that it is their file, on their say " +
      "that they may use it, and that nothing fetches it for them.",
  ],
  [
    "Found footage, from your file",
    "The player's label on such a shot. 'Scout’s find, preview' is no " +
      "longer true once the file plays, and 'Checked' would say someone " +
      "here checked it.",
  ],
  [
    "From your footage",
    "The heading over the moments offered for a shot of you or of your " +
      "archive. The canvas fills such a shot from 'Your archive' without " +
      "showing how one is chosen; here the person chooses, from footage " +
      "they have already had read, so the list needs a name.",
  ],
  [
    "Search your footage",
    "The box over that list, and its label. The list starts with the " +
      "moments that say the shot's own words; the box finds anything else.",
  ],
  [
    "Use this",
    "On each moment offered: puts it on the shot. 'Use this one' is " +
      "already signed off for a take; a moment isn't one of several of the " +
      "same thing, so it drops the 'one'.",
  ],
  [
    "Nothing in your footage yet. Add a video from the front door and its moments can be used here.",
    "Where the list would be when the library is empty: what would make " +
      "it not empty, and where. A heading over nothing is a dead end.",
  ],
  [
    "Nothing in your footage says that. Try other words.",
    "When a search, or the shot's own words, match no moment. Said rather " +
      "than showing moments that have nothing to do with the shot.",
  ],
  [
    "A video file, up to 95 MB, or a photo.",
    "Beside the upload button. One request carries the file, and a bigger " +
      "one is refused; saying the limit first saves choosing a file to find " +
      "out. The canvas uploads nothing, so it has no limit to state.",
  ],
  [
    "Upload another",
    "On a shot that already has a clip: the same upload, named for what it " +
      "does now. The canvas's button for this state is the same 'Upload a " +
      "clip', which on a shot showing a clip reads as if none were there.",
  ],
  [
    "Take it out",
    "On each video of a cut that names more than one, in Footage's Videos " +
      "tab. No prototype has a way to take a video out of a cut: attaching " +
      "only adds, in all of them. The video stays in the library, is " +
      "offered again under 'Add footage', and the pass that took it out can " +
      "be undone, so nothing is deleted (invariant 6). 'Remove' would read " +
      "as deleting the video.",
  ],
  [
    "The ledger &nearr;",
    "The canvas's package lists 'The ledger' ('What was left out, and the " +
      "rule that left it out', Manual.dc.html) as a file in a zip. The cut's " +
      "export here is a panel of links, each ending in the same arrow, so " +
      "the ledger is one more link with the canvas's name and its sentence " +
      "beside it. The arrow is the only part that isn't the canvas's.",
  ],
  [
    "The whole record &nearr;",
    "The provenance manifest, last of the four export documents because it " +
      "is the only one written for a machine as much as for a person.\n\n" +
      "Not called 'the provenance manifest' on the link, because nobody " +
      "asks for one by that name until they already know what it is. It " +
      "says what you get — the whole record — and the sentence beside it " +
      "says what that means and what it leaves out.",
  ],
  [
    "Whether it is working",
    "Phase 8's SLO dashboard, on Settings and owner-only. Four readings, and the hard part is what is left out: a dashboard of everything measurable is one nobody reads, and the thing somebody needs at 2am is \"is it broken, and which part\" rather than a percentile.\n\nNamed as the question rather than as \"Status\" or \"Health\", because those are nouns a reader has to decode and this is the sentence they already have in their head. The prototype has no such panel and could not: it predates there being providers to watch.",
  ],
  [
    "The judge, checked",
    "The canary's reading. One synthetic claim goes through the REAL judge every sweep, with the right answer known in advance \u2014 so a provider that answers with nonsense fails it, which a liveness probe would not notice. Never checked shows a dash and asks for attention, because reporting the absence of a check as the success of one is the failure this panel exists to avoid.",
  ],
  [
    "Jobs finished",
    "Finished against died, over a day. One failed job is Tuesday \u2014 a user cancels, a provider blips \u2014 so this asks for attention only when failures are a real share of the day, unlike the row below it.",
  ],
  [
    "Pieces accounted for",
    "The reading with teeth: items that failed inside jobs which reported finishing. Invariant 7 \u2014 \"a job is complete only when every item is terminal and none failed silently. Silent partial failure is a P1.\" The completion invariant exists to make it impossible; this counts whether it is happening anyway, because a rule nobody measures is a rule that can stop applying without telling you.\n\nNo acceptable rate, so no share to clear: one piece in twenty asks for attention. \"Pieces\" rather than \"items\" because a person reading this did not write the item state machine.",
  ],
  [
    "Providers answering",
    "The breaker's state, summarised, with the shut pool named underneath. A shut pool does not stop a job \u2014 the capability falls to the model that runs without an external key \u2014 so the summary is a count and the rows beneath it carry the sentence that shut one.",
  ],
  [
    "Model providers",
    "The breaker's state, on Settings and owner-only. Phase 8 accepts on " +
      "\"kill a provider mid-job in staging and the job completes on another " +
      "pool\" \u2014 and a pool that is shut routes its capability to the model " +
      "that runs without an external key, which works and is not as good.\n\n" +
      "So the state has to be visible or the degradation is silent: a job " +
      "that quietly finished on the free model is a job whose receipts are " +
      "tagged with a different model, and the sentence that shut the better " +
      "pool is the only answer to why. Invariant 3 \u2014 the reason, not a " +
      "score. The prototype has no panel for this, and could not: it " +
      "predates there being more than one pool.",
  ],
  [
    "Answering normally.",
    "What a healthy pool says, and a sentence rather than a blank. An " +
      "empty line beside a pool name reads as missing information \u2014 the " +
      "same reason \"nothing backs this\" is a sentence and not an empty " +
      "list.",
  ],
  [
    "anthropic/user",
    "A pool is a way IN to a model, not a model: the same Claude is reached " +
      "through the user's own key or through ours, and those fail " +
      "separately. Named as the route rather than prettified, because the " +
      "person reading this panel is the owner deciding whether a provider " +
      "is down or a key is wrong, and \"Your Claude key\" would hide which " +
      "of the two shut.",
  ],
  [
    "anthropic/platform",
    "Our own Claude key, as a pool. See anthropic/user \u2014 the split is the " +
      "point: a 429 on somebody's own key is their account's limit and must " +
      "never shut this one.",
  ],
  [
    "workers-ai",
    "The pool that needs no external key, and the one a shut Anthropic pool " +
      "falls to. Listed beside the others because it can fail too, and " +
      "because its being healthy is what makes the fallback honest.",
  ],
  [
    "What goes here",
    "Invariant 8's other half, on every line of the cut that has words.\n\n" +
      "src/pictures.ts has been complete and half-reachable since Phase 5: " +
      "`allowed()` refuses a generated card over a claim at the beat " +
      "insert, so the refusal bites, and nothing in the product ever " +
      "OFFERED a picture — so `place()` and `reasonFor()` chose between " +
      "candidates only in their own tests. There was no surface to match " +
      "against, because the prototype's block row has no picture control " +
      "at all.\n\n" +
      "Three words rather than 'Suggest a picture', because the question " +
      "the panel answers is doc 08's: not 'what noun did the sentence " +
      "contain' but 'why am I seeing this'. The panel leads with what was " +
      "chosen and why, then what was refused and why, then the sources " +
      "that have nothing behind them yet — naming documents and generated " +
      "rather than omitting them, since an empty list and an unbuilt " +
      "source look identical and are not.",
  ],
  /*
   * ELEVEN STRINGS THAT WERE NEVER CHECKED, because they wore the mark
   * that means "the user's footage wrote this".
   *
   * data-content exempts an element from this rule, for a good reason: a
   * transcript line, a filename or a model's sentence cannot be in the
   * prototype and must not be flagged. It had spread by copy-paste onto 46
   * pieces of STATIC copy, so a whole row could be added to the front door
   * and paraphrased and this check stayed green — which is what happened
   * while the Scout row was being built. The mark is off all 46 now, 35 of
   * them turned out to be the prototype's own words, and these eleven are
   * the ones that genuinely are not. `content` (below) is the rule that
   * stops it spreading again.
   *
   * All eleven are on two surfaces the prototype does not draw at all: the
   * record panel after a render, and the two Settings panels about ending
   * things. Both exist because the product sells and must be leaveable.
   */
  [
    "In the editor",
    "The nav anchor back to an open project. The prototype has one room " +
      "and no second place to be, so it has no word for 'where you were' " +
      "— the build does, because the editor is a route you can navigate " +
      "away from and come back to.",
  ],
  [
    "Seven things worth knowing before this goes out, and a straight answer about the ones nothing here can check.",
    "The Before you post step, which the prototype has no equivalent of " +
      "(the same gap already signed off for \"Before you post &nearr;\").\n\n" +
      "The second clause is the load-bearing one and is deliberately not " +
      "softened: of the seven, some are measured and some cannot be, and a " +
      "pre-flight that implied it had checked all seven would be the one " +
      "kind of lie this product cannot tell.",
  ],
  [
    "The cuts as a timeline (.otio) for Resolve or Premiere, each clip named by what is said in it and carrying its quote, its source and where its timings came from. Captions come on a track of their own, switched off, the duck under a voice as a curve on its clip, and cards as clips with their words; the loudness pass is rendered rather than described, so that stays here.",
    "The OTIO escape hatch (doc 11, Phase 7). The prototype shows no " +
      "export panel at all.\n\n" +
      "Reworded 20 Dec: captions, the duck and cards are in the file now " +
      "(src/otio.ts), so the limit names only what is still rendered.\n\n" +
      "The second sentence is a limit, said before the download rather " +
      "than discovered in Resolve: OTIO carries the cuts, and the caption " +
      "burn-in and the ducking are baked into the rendered file. Somebody " +
      "who opens the timeline expecting their captions would otherwise " +
      "find out by looking for them. It names graphics as well now, because " +
      "the file's own metadata note names them and two sentences about the " +
      "same file disagreeing is how somebody loses an afternoon.\n\n" +
      "THE FIRST SENTENCE SAYS WHAT ARRIVES, which it did not before, and " +
      "that half was the more useful one. src/otio.ts has written a receipt " +
      "into every clip since the day the export existed \\u2014 the quote it " +
      "contains, the source key it came from, and whether its word timings " +
      "are forced-aligned or the recogniser's own \\u2014 and nothing in the " +
      "product mentioned it at the moment somebody chose whether to use the " +
      "file. Three competitors assessed this autumn hand over a project " +
      "file (Pause makes it the entire product, at $15 to $200 a month) and " +
      "not one of them puts provenance in it. Describing it where the " +
      "decision is made costs a clause.",
  ],
  [
    "Every picture in here that isn't your own footage — what it shows, how it was made, when. It ships with the file already.",
    "Invariant 8's paper trail. The prototype's block row has no picture " +
      "control, so there was nothing to match.\n\n" +
      "\"already\" is the point: the manifest is written as the cut is " +
      "made, not generated when somebody asks, so there is no window in " +
      "which a picture is in the video and absent from the record.",
  ],
  [
    "Everything in here that came from somebody else — where from, how much of it, and what the credit said. Written as you cut, not when somebody asks.",
    "The cue sheet, for the same reason as the line above and with the " +
      "same clause doing the same work. \"how much of it\" rather than a " +
      "duration because the question a rights holder asks is proportion, " +
      "not seconds.",
  ],
  [
    "Every source, every rule, and what each rule left out — as a file another tool can read. It says what it doesn't cover, too.",
    "The dispute file (doc 09). Invariant 4 is that every claim keeps its " +
      "receipt and \"nothing backs this\" must be reachable — so the file " +
      "has to state its own gaps, and the sentence that says so is the " +
      "last one rather than a footnote.",
  ],
  [
    "A page your audience can read: what you quoted, where from, and whether it was checked. Nothing is public until you publish it.",
    "The public receipts page, already signed off as a link (\"Receipts " +
      "for viewers &nearr;\"); this is the sentence under it.\n\n" +
      "The second sentence is there because the other four links in the " +
      "panel give the reader a document and this one gives somebody else " +
      "a page. Nobody should be able to press it and wonder afterwards " +
      "whether it went out.",
  ],
  [
    "Close this account",
    "The prototype has no Settings surface and nothing that ends. The " +
      "right to erasure is not optional for anyone selling into the EU or " +
      "UK (docs/LAUNCH.md), so the product needs this and the design never " +
      "drew it.",
  ],
  [
    "Removes every video, edit and export, and the storage they hold. There is no bin behind this one.",
    "The one place invariant 6 does not hold, said in the plainest words " +
      "available. Everything else in the product switches off, waits 30 " +
      "days, or is one undo away; this does not, and the sentence has to " +
      "be the exception rather than sound like the rest of them.",
  ],
  [
    "Deleting is reversible until you delete for good — that removes the video and every render made from it, and gives the storage back.",
    "Invariant 6, stated where somebody acts on it. \"and every render " +
      "made from it\" is the clause that earns the sign-off: a person " +
      "purging a source to free space will not guess that the exports " +
      "they kept go with it, and finding out afterwards is unrecoverable.",
  ],
  [
    "The last day, from rows the product already writes. A dash means nothing happened, which is not the same as nothing going wrong.",
    "The owner-only spend panel. No prototype equivalent — the design has " +
      "no operator surface.\n\n" +
      "The second sentence exists because a dashboard of dashes reads as " +
      "healthy and is also what a stopped writer looks like. Saying which " +
      "it cannot tell you is the honest version, and it is the same rule " +
      "the SLO page follows.",
  ],
  ...[
    "Four rules, sixteen cuts. Every one of them is what these rules produce from these moments — the cut is never stored, it is worked out.",
  ].map((x) => [
    x,
    "THE DEMO IS LIVE AND THE DESIGN'S IS NOT, which is the whole reason this line exists." +
    "\n\n" +
    "The design's rules column has no caption under it. The build's resolves every combination of the four rules on the server and ships all sixteen, so clicking a rule picks a cut the rules produced rather than animating a mock-up. A stranger cannot tell those apart by looking, and the difference is invariant 1 — which is the one thing on this page neither competitor has."
  ]),
  ...[
    "ONE CONVERSATION · SIX THINGS OUT",
  ].map((x) => [
    x,
    "The design's eyebrow says FOUR THINGS OUT and its own card list, in the same file, has six: Cuts, Shorts, Reactions, Essays, Stories, Supercuts. The room offers all six. Rendering six cards under a label that says four would be reproducing a design bug on the only page a stranger reads, so the count follows the cards."
  ]),
  ...[
    "Rules, the archive, and search by what was said",
    "No, and it doesn't pretend to: you download the finished file, or export the edit to Resolve, Premiere or Final Cut and take it from there. Every export carries a provenance record, and a cut can have a public link that lists every source and every edit it used.",
  ].map((x) => [
    x,
    "THE DESIGN PROMISES SOMETHING THIS BUILD DOES NOT HAVE, and the pricing table and the FAQ are the two places where that costs money or trust." +
    "\n\n" +
    "The design's Free bullet is \"Rules, recipes, and the archive\" and its FAQ answer is \"set a webhook and every finished piece POSTs to it — Zapier, Make, n8n, or your own endpoint\". Recipes do not exist: rules are keyed by project and nothing carries a set anywhere. The only webhook in this codebase is Stripe's, inbound. Both replacements say what the product does instead, and both are in 12-DEFERRED.md with what it would take to build them."
  ]),
  ...[
    "Continue with Google",
    "or use your email",
    "Email me a link",
    "One more tap.",
    "Confirm it was you who asked for this link.",
    "If you didn't ask for this, close this page — nothing has happened yet.",
  ].map((x) => [
    x,
    "SIGNING IN HAS NO DESIGN. Every control in both landing designs opens the prototype app directly — there is no account, no link in an inbox and no OAuth anywhere in them, so there was nothing to match against." +
    "\n\n" +
    "These six strings had never been checked by anything either: the crawl's dev server is always signed in, so the sent-a-link branch never renders, and the confirmation page needs a one-time token that visiting it would spend. The copy rule reaches them because it renders the functions rather than fetching the routes." +
    "\n\n" +
    "The confirmation page is deliberately a form rather than an automatic sign-in: the token is spent by the POST, so a mail scanner that fetches the URL cannot burn it. That is what \"One more tap\" is apologising for."
  ]),
  ...[
    "Every clip in this video is the maker's own footage.",
    "This page lists what this video quoted and where from. It does not list the maker's own footage, and it cannot tell you whether a quote is fair — only whether the words are there, at that time, in that source.",
  ].map((x) => [
    x,
    "The public receipts page, which no prototype draws — the same gap already signed off below for the link that opens it. Doc 09: \"the edit you can interrogate is a promise to the audience, not just the maker\"." +
    "\n\n" +
    "The second sentence is the one that matters and it is a refusal: this page can say the words were said, at that time, in that source, and it cannot say the quote is fair. A receipts page that let a reader believe otherwise would be worse than none, which is invariant 4 read the strict way."
  ]),
  ...[
    "How much of each video the rules are using. Press Only this to cut from one of them alone.",
    "This cut is narrowed to one video. The others are still attached — press Only this ✓ again and they all come back.",
    "This cut has no videos attached yet.",
    "This is your only project so far.",
  ].map((x) => [
    x,
    "FOOTAGE'S VIDEOS TAB, INSIDE A PROJECT. The prototype has the tab and the \"Only this\" control on each video; it has no hint line above them and no empty states anywhere, because a prototype always has data." +
    "\n\n" +
    "The second sentence is the one that had to be written. The prototype's narrowing is page state and it never tells you it is reversible — and \"only\" is a word people have been burned by, so a control that looks like it might throw the rest of the cut away needs to say that it does not. It does not: the narrowing is its own column and the project's record of what it is made of never moves (invariant 6)." +
    "\n\n" +
    "The two empty states are the same gap one level down. A cut with nothing attached and an account with one project are both states the product reaches on its first day and no design draws."
  ]),
  ...[
    "of that bought nothing &mdash;",
    "that failed. Absorbed rather than charged on, which is what makes it worth watching.",
  ].map((x) => [
    x,
    "WHAT THE MONTH SPENT AND GOT NOTHING FOR \u2014 one line on the " +
      "owner-only cost panel, which no prototype draws because the design has " +
      "no operator surface. Same gap already signed off for the spend panel's " +
      "other copy below.\n\n" +
      "Decision 38 is \"charge for what drives cost; absorb the failed " +
      "attempts\". The business therefore eats every failure, and nothing " +
      "anywhere said how much: `usage_events.outcome` was written by five " +
      "call sites and read by none, and 9,702 of the 9,703 rows in the " +
      "development database have no outcome at all. The second sentence is " +
      "the one that earns its place \u2014 absorbing a cost is a choice, and a " +
      "choice nobody can see the price of is not being made on purpose.\n\n" +
      "The figures beside these words are `data-content`; the words are not, " +
      "which is why they are here. Marking the whole sentence would have " +
      "exempted the wording from every check in the gate, and splitting it " +
      "so the words follow a closing tag hides them just as well \u2014 the " +
      "extractor only reads text that follows an opening tag.",
  ]),
  [
    "Nothing cut from this yet. An edit never changes the footage \u2014 you can make as many as you like.",
    "A READ VIDEO WITH NOTHING MADE FROM IT \u2014 a state no design draws, " +
      "because a prototype's library always has work in it.\n\n" +
      "The sentence is invariant 5 said out loud on the page where somebody " +
      "would doubt it: footage is read once and charged once, and an edit is " +
      "a set of decisions ABOUT a video rather than a consumption of it. " +
      "This is the one page where a person can see a video they paid to read " +
      "and nothing yet to show for it, so it is where that has to be said.\n\n" +
      "Found by CI, by accident: the fixture grew a second video, the crawl " +
      "picked it, and this half of /sources/:id rendered for the first time " +
      "ever. The first source has had a project since the fixture existed, " +
      "so on every machine that has run the gate the empty branch was " +
      "unreachable. scripts/render-pages.mjs renders both now.",
  ],
  [
    "Does this change the claim?",
    "THE LOOP, which PASS-4-BRIEF says the architecture cannot run: " +
      "\"Scout fills a plan's gaps; it cannot change the plan's mind.\" The " +
      "board reports coverage against the beats a run was given, and this " +
      "is the one question it could never ask \u2014 whether what was found " +
      "argues for a different claim than the one the plan was written " +
      "with. No prototype draws it, because no prototype has the object.\n\n" +
      "A question rather than a verdict, and on demand, because the honest " +
      "answer is usually no and a control that only speaks when it " +
      "disagrees is one people learn to dread. It renders only where " +
      "something has been VERIFIED: a paraphrase may not have been said " +
      "and a rejection is a fabrication, and neither is a reason to change " +
      "what a video argues.",
  ],
  [
    "Other ways to build this",
    "THE THIRD ANSWER AT THE ONE STOP, which the prototype has no control " +
      "for because it has no object for one.\n\n" +
      "The plan flow stops to ask whether the beats are right, and the only " +
      "two answers it could take were yes and edit-the-beats. The third \u2014 " +
      "\"this is the wrong video, and here is a better one from the same " +
      "material\" \u2014 needs a representation of A VIDEO THAT COULD BE MADE, " +
      "and docs/research/PASS-4-BRIEF.md records that the product has none: " +
      "\"no way to have several, compare them, or rank them\". The word " +
      "survives in docs/design/ only, which is marked superseded, so angles " +
      "fell out of the product rather than being argued away.\n\n" +
      "src/angles.ts is the object. The control is deliberately quiet and " +
      "deliberately on demand \u2014 a slate costs three plans' worth of " +
      "direction plus retrieval per beat, and nobody should pay that for a " +
      "page they already agreed with.",
  ],
  [
    "Bring the footage in",
    "THE IMPORT CONTROL, which the Settings design has no equivalent for " +
      "because in the design there is nothing to press: it says a bucket on " +
      "the same Cloudflare account binds directly and that Neolog's " +
      "transcripts come across with it. Neither is true here (see the " +
      "sign-off for the paragraph above this one), so footage is listed " +
      "when you connect and READ when you ask \u2014 which needs a button, " +
      "and a button needs words.\n\n" +
      "It had never been checked by anything either. `strings` only renders " +
      "what an account HAS, and no account on any machine that runs the " +
      "gate has a connected bucket, so the whole connected state of this " +
      "page \u2014 the bucket row, its import date and this control \u2014 was " +
      "invisible to every check until `copy` rendered it from a fixture.",
  ],
  [
    "Receipts for viewers &nearr;",
    "Doc 09's receipts page: \"the edit you can interrogate is a promise to " +
      "the audience, not just the maker\". The prototype has no Before you " +
      "post step and no public surface at all, so there was nothing to " +
      "match.\n\n" +
      "\"for viewers\" is doing the work in that phrase. The other four " +
      "links in this panel give the reader a document; this one gives " +
      "somebody else a page, and that difference has to land before the " +
      "press, not after it.",
  ],
  [
    "THE SAMPLE FILM",
    "The heading over the one way into the film page (doc 22, row 9b). " +
      "The canvas opens with the sample film already there — it is the " +
      "Studio's starting state, so no design draws a control for reaching " +
      "it. The build starts from nothing, and the Studio led by a script is " +
      "only drawn for a project with a film plan, which nothing makes from a " +
      "sentence yet; without this the page is reachable by typing its " +
      "address. The card under it is the canvas's own words: the project's " +
      "name and \"Video essay, 20 minutes\".",
  ],
  [
    "Look through it",
    "The canvas's button on a scene with one shot back (doc 22, row 9c). The " +
      "canvas assembles it — \"Look through \" + (one ? \"it\" : \"them\") " +
      "— so the whole label is in no prototype as written.",
  ],
  [
    "Look through them",
    "The same button with more than one shot back; see \"Look through it\".",
  ],
  [
    "Scout's find",
    "The canvas's label for a picture Scout brought back, word for word " +
      "(\"Scout’s find\"). Short labels are matched on their boundaries in " +
      "the raw prototype, where the apostrophe is curly and the rendered text " +
      "has been straightened, so it can't match there.",
  ],  [
    "Linked where they came from — nothing downloaded.",
    "Fill's line for Scout (doc 22, row 9c). The canvas's is \"Linked where " +
      "they came from and credited — nothing downloaded.\" Credits on screen " +
      "aren't built for a film, so that half is left off rather than promised.",
  ],
  [
    "In the film ·",
    "Where an answer's line is, in the film's conversation (src/ui/pages/film-talk.ts): " +
      "the Manual says Ask answers \"with the lines themselves, timed, so you can jump straight " +
      "to them\", and the canvas draws no answer to a question in the Studio. Each line says " +
      "which of the three places it came from, then the scene, shot and time.",
  ],
  [
    "Your footage ·",
    "The same receipt for a line from the person's own library — the room's Ask shows the " +
      "video's title and time, and this says first that it is their footage rather than the film.",
  ],
  [
    "Scout’s find for",
    "The same receipt for a line Scout verified in a real source, before the source and the " +
      "\"Open it at\" link the walk-through already uses for a find.",
  ],
  [
    "Also on the subject",
    "Above the lines that are only near a question, when some lines do answer it: Ask keeps " +
      "the two groups apart and never interleaved, and in a conversation the second group needs " +
      "saying, or a near miss reads as an answer.",
  ],
  [
    "Diagrams, maps and words on screen, in code.",
    "Fill's line for Sketch's drawings. The canvas's goes on \", so they can " +
      "change later.\" Changing a drawing's words isn't built yet, so the line " +
      "stops where it is true rather than promising it.",
  ],
  [
    "Left for you.",
    "The first sentence of the canvas's line for shots only you can film. " +
      "The second (\"I'll show you which, after\") is a follow-up message " +
      "nothing here sends.",
  ],
  [
    "Nothing is spent until you press it. Scout stops by himself at",
    "The price before the press, which the owner chose on 30 Nov and spec 18 " +
      "section 1 asks for (\"max spend, shown before Run\"). The canvas shows " +
      "Scout as free; the figure is his run's own ceiling, src/scout-stop.ts.",
  ],
  [
    "and says what he couldn't find.",
    "The second half of the sentence above, after the ceiling. True of a " +
      "run: a shot he came back without is said on the film page, with the board.",
  ],
  [
    "Start from your own script",
    "A film from your own script (src/film-script.ts, src/ui/pages/film-new.ts). The canvas's Home takes a sentence and opens its one planned essay, and says so; laying a pasted script out by rule is the part of that which needs no model, and no design draws its form.",
  ],
  [
    "Start from your script",
    "A film from your own script (src/film-script.ts, src/ui/pages/film-new.ts). The canvas's Home takes a sentence and opens its one planned essay, and says so; laying a pasted script out by rule is the part of that which needs no model, and no design draws its form.",
  ],
  [
    "Paste the words you'll say. They're laid out as scenes and shots, each timed by how long it takes to say, and nothing in them is changed.",
    "A film from your own script (src/film-script.ts, src/ui/pages/film-new.ts). The canvas's Home takes a sentence and opens its one planned essay, and says so; laying a pasted script out by rule is the part of that which needs no model, and no design draws its form.",
  ],
  [
    "What it's called",
    "A film from your own script (src/film-script.ts, src/ui/pages/film-new.ts). The canvas's Home takes a sentence and opens its one planned essay, and says so; laying a pasted script out by rule is the part of that which needs no model, and no design draws its form.",
  ],
  [
    "What it argues, in a sentence",
    "A film from your own script (src/film-script.ts, src/ui/pages/film-new.ts). The canvas's Home takes a sentence and opens its one planned essay, and says so; laying a pasted script out by rule is the part of that which needs no model, and no design draws its form.",
  ],
  [
    "(you can leave this)",
    "A film from your own script (src/film-script.ts, src/ui/pages/film-new.ts). The canvas's Home takes a sentence and opens its one planned essay, and says so; laying a pasted script out by rule is the part of that which needs no model, and no design draws its form.",
  ],
  [
    "A line starting with # names a scene. A line like “Act 2: The bill” starts an act. With neither, scenes are made about a minute and a half long.",
    "A film from your own script (src/film-script.ts, src/ui/pages/film-new.ts). The canvas's Home takes a sentence and opens its one planned essay, and says so; laying a pasted script out by rule is the part of that which needs no model, and no design draws its form.",
  ],
  [
    "Lay it out",
    "A film from your own script (src/film-script.ts, src/ui/pages/film-new.ts). The canvas's Home takes a sentence and opens its one planned essay, and says so; laying a pasted script out by rule is the part of that which needs no model, and no design draws its form.",
  ],
  [
    "Found by Scout",
    "The shot page (src/ui/pages/film-shot.ts), the built part of the canvas's shot panel. The canvas saves as you type and names Scout's ways by where he looks (\"Public archive\", \"Free stock\"); here the edit is a form with one button, and Scout's way is named for what he does, since he looks wherever the real thing is.",
  ],
  [
    "Something real. Scout finds it and links it where it came from; nothing is downloaded.",
    "The shot page (src/ui/pages/film-shot.ts), the built part of the canvas's shot panel. The canvas saves as you type and names Scout's ways by where he looks (\"Public archive\", \"Free stock\"); here the edit is a form with one button, and Scout's way is named for what he does, since he looks wherever the real thing is.",
  ],
  [
    "What it shows — for a title card, the words on it",
    "The shot page (src/ui/pages/film-shot.ts), the built part of the canvas's shot panel. The canvas saves as you type and names Scout's ways by where he looks (\"Public archive\", \"Free stock\"); here the edit is a form with one button, and Scout's way is named for what he does, since he looks wherever the real thing is.",
  ],
  [
    "Change the shot",
    "The shot page (src/ui/pages/film-shot.ts), the built part of the canvas's shot panel. The canvas saves as you type and names Scout's ways by where he looks (\"Public archive\", \"Free stock\"); here the edit is a form with one button, and Scout's way is named for what he does, since he looks wherever the real thing is.",
  ],
  [
    "Previous shot",
    "The shot page (src/ui/pages/film-shot.ts), the built part of the canvas's shot panel. The canvas saves as you type and names Scout's ways by where he looks (\"Public archive\", \"Free stock\"); here the edit is a form with one button, and Scout's way is named for what he does, since he looks wherever the real thing is.",
  ],
  [
    "Empty shots. Or let “Fill the film” do the lot.",
    "The To do and Script lenses (src/film-todo.ts, src/ui/pages/film-lenses.ts). The canvas's line for empty shots names generated pictures and \"Develop the film\", which here is Fill the film; its last group offers pasting a link, which isn't built, so the crew's shots and the shots only the person can film are said for what they are. The Script lens's first sentence is the canvas's, which runs on into the count.",
  ],
  [
    "The whole film as sound.",
    "The To do and Script lenses (src/film-todo.ts, src/ui/pages/film-lenses.ts). The canvas's line for empty shots names generated pictures and \"Develop the film\", which here is Fill the film; its last group offers pasting a link, which isn't built, so the crew's shots and the shots only the person can film are said for what they are. The Script lens's first sentence is the canvas's, which runs on into the count.",
  ],
  [
    "He's out for these now. They come back to check.",
    "The To do and Script lenses (src/film-todo.ts, src/ui/pages/film-lenses.ts). The canvas's line for empty shots names generated pictures and \"Develop the film\", which here is Fill the film; its last group offers pasting a link, which isn't built, so the crew's shots and the shots only the person can film are said for what they are. The Script lens's first sentence is the canvas's, which runs on into the count.",
  ],
  [
    "These come back to approve.",
    "The To do and Script lenses (src/film-todo.ts, src/ui/pages/film-lenses.ts). The canvas's line for empty shots names generated pictures and \"Develop the film\", which here is Fill the film; its last group offers pasting a link, which isn't built, so the crew's shots and the shots only the person can film are said for what they are. The Script lens's first sentence is the canvas's, which runs on into the count.",
  ],
  [
    "Yours to film",
    "The To do and Script lenses (src/film-todo.ts, src/ui/pages/film-lenses.ts). The canvas's line for empty shots names generated pictures and \"Develop the film\", which here is Fill the film; its last group offers pasting a link, which isn't built, so the crew's shots and the shots only the person can film are said for what they are. The Script lens's first sentence is the canvas's, which runs on into the count.",
  ],
  [
    "Shots of you. Nobody else can make them.",
    "The To do and Script lenses (src/film-todo.ts, src/ui/pages/film-lenses.ts). The canvas's line for empty shots names generated pictures and \"Develop the film\", which here is Fill the film; its last group offers pasting a link, which isn't built, so the crew's shots and the shots only the person can film are said for what they are. The Script lens's first sentence is the canvas's, which runs on into the count.",
  ],
  [
    "New work is in.",
    "The film page keeping itself up to date (src/ui/pages/film-live.ts): said only when the crew's work has come back while the person is typing or the film is playing, so the page waits for them. The canvas's jobs are timers in the page and finish in front of you; it has nothing to say here.",
  ],
  [
    "How it's told",
    "The heading over the two ways of telling a shot on the shot page (Held, Words that move — the canvas's DEVICES, in its words). The canvas offers ways of telling a whole scene, as pitches; choosing for one shot is the part that is built, and it needs a heading of its own.",
  ],
  [
    "What the film stands on.",
    "Check the facts (src/film-claims.ts): a line marked as a claim on its shot, what backs it, and the Argument lens that lists them. The canvas's Argument is a worked example whose claims and verdicts are written into the prototype; here a claim is a line the person marks and a receipt is a link with the words that back it, so the form and its states need words of their own. \"What the film stands on.\" is the canvas's first sentence there; its second is about an essay the film is drawn from, which a film from a script doesn't have.",
  ],
  [
    "Your source, not checked by Aldershot.",
    "Check the facts (src/film-claims.ts): a line marked as a claim on its shot, what backs it, and the Argument lens that lists them. The canvas's Argument is a worked example whose claims and verdicts are written into the prototype; here a claim is a line the person marks and a receipt is a link with the words that back it, so the form and its states need words of their own. \"What the film stands on.\" is the canvas's first sentence there; its second is about an essay the film is drawn from, which a film from a script doesn't have.",
  ],
  [
    "Scout checked the words are there.",
    "Check the facts (src/film-claims.ts): a line marked as a claim on its shot, what backs it, and the Argument lens that lists them. The canvas's Argument is a worked example whose claims and verdicts are written into the prototype; here a claim is a line the person marks and a receipt is a link with the words that back it, so the form and its states need words of their own. \"What the film stands on.\" is the canvas's first sentence there; its second is about an essay the film is drawn from, which a film from a script doesn't have.",
  ],
  [
    "Nothing backs this yet.",
    "Check the facts (src/film-claims.ts): a line marked as a claim on its shot, what backs it, and the Argument lens that lists them. The canvas's Argument is a worked example whose claims and verdicts are written into the prototype; here a claim is a line the person marks and a receipt is a link with the words that back it, so the form and its states need words of their own. \"What the film stands on.\" is the canvas's first sentence there; its second is about an essay the film is drawn from, which a film from a script doesn't have.",
  ],
  [
    "This line claims something",
    "Check the facts (src/film-claims.ts): a line marked as a claim on its shot, what backs it, and the Argument lens that lists them. The canvas's Argument is a worked example whose claims and verdicts are written into the prototype; here a claim is a line the person marks and a receipt is a link with the words that back it, so the form and its states need words of their own. \"What the film stands on.\" is the canvas's first sentence there; its second is about an essay the film is drawn from, which a film from a script doesn't have.",
  ],
  [
    "The words in it that back the line",
    "Check the facts (src/film-claims.ts): a line marked as a claim on its shot, what backs it, and the Argument lens that lists them. The canvas's Argument is a worked example whose claims and verdicts are written into the prototype; here a claim is a line the person marks and a receipt is a link with the words that back it, so the form and its states need words of their own. \"What the film stands on.\" is the canvas's first sentence there; its second is about an essay the film is drawn from, which a film from a script doesn't have.",
  ],
  [
    "Who or what it is",
    "Check the facts (src/film-claims.ts): a line marked as a claim on its shot, what backs it, and the Argument lens that lists them. The canvas's Argument is a worked example whose claims and verdicts are written into the prototype; here a claim is a line the person marks and a receipt is a link with the words that back it, so the form and its states need words of their own. \"What the film stands on.\" is the canvas's first sentence there; its second is about an essay the film is drawn from, which a film from a script doesn't have.",
  ],
  [
    "Save the claim",
    "Check the facts (src/film-claims.ts): a line marked as a claim on its shot, what backs it, and the Argument lens that lists them. The canvas's Argument is a worked example whose claims and verdicts are written into the prototype; here a claim is a line the person marks and a receipt is a link with the words that back it, so the form and its states need words of their own. \"What the film stands on.\" is the canvas's first sentence there; its second is about an essay the film is drawn from, which a film from a script doesn't have.",
  ],
  [
    "No line is marked as a claim yet. Open a shot and say its line claims something.",
    "Check the facts (src/film-claims.ts): a line marked as a claim on its shot, what backs it, and the Argument lens that lists them. The canvas's Argument is a worked example whose claims and verdicts are written into the prototype; here a claim is a line the person marks and a receipt is a link with the words that back it, so the form and its states need words of their own. \"What the film stands on.\" is the canvas's first sentence there; its second is about an essay the film is drawn from, which a film from a script doesn't have.",
  ],
  [
    "Claims with nothing behind them",
    "Check the facts (src/film-claims.ts): a line marked as a claim on its shot, what backs it, and the Argument lens that lists them. The canvas's Argument is a worked example whose claims and verdicts are written into the prototype; here a claim is a line the person marks and a receipt is a link with the words that back it, so the form and its states need words of their own. \"What the film stands on.\" is the canvas's first sentence there; its second is about an essay the film is drawn from, which a film from a script doesn't have.",
  ],
  [
    "Lines you marked as claims. Give each its source, or say it isn't one.",
    "Check the facts (src/film-claims.ts): a line marked as a claim on its shot, what backs it, and the Argument lens that lists them. The canvas's Argument is a worked example whose claims and verdicts are written into the prototype; here a claim is a line the person marks and a receipt is a link with the words that back it, so the form and its states need words of their own. \"What the film stands on.\" is the canvas's first sentence there; its second is about an essay the film is drawn from, which a film from a script doesn't have.",
  ],
  [
    "Back it",
    "Check the facts (src/film-claims.ts): a line marked as a claim on its shot, what backs it, and the Argument lens that lists them. The canvas's Argument is a worked example whose claims and verdicts are written into the prototype; here a claim is a line the person marks and a receipt is a link with the words that back it, so the form and its states need words of their own. \"What the film stands on.\" is the canvas's first sentence there; its second is about an essay the film is drawn from, which a film from a script doesn't have.",
  ],
  [
    "Back them",
    "Check the facts (src/film-claims.ts): a line marked as a claim on its shot, what backs it, and the Argument lens that lists them. The canvas's Argument is a worked example whose claims and verdicts are written into the prototype; here a claim is a line the person marks and a receipt is a link with the words that back it, so the form and its states need words of their own. \"What the film stands on.\" is the canvas's first sentence there; its second is about an essay the film is drawn from, which a film from a script doesn't have.",
  ],
  [
    "Change",
    "Check the facts (src/film-claims.ts): a line marked as a claim on its shot, what backs it, and the Argument lens that lists them. The canvas's Argument is a worked example whose claims and verdicts are written into the prototype; here a claim is a line the person marks and a receipt is a link with the words that back it, so the form and its states need words of their own. \"What the film stands on.\" is the canvas's first sentence there; its second is about an essay the film is drawn from, which a film from a script doesn't have.",
  ],
  [
    "What backs it",
    "Check the facts (src/film-claims.ts): a line marked as a claim on its shot, what backs it, and the Argument lens that lists them. The canvas's Argument is a worked example whose claims and verdicts are written into the prototype; here a claim is a line the person marks and a receipt is a link with the words that back it, so the form and its states need words of their own. \"What the film stands on.\" is the canvas's first sentence there; its second is about an essay the film is drawn from, which a film from a script doesn't have.",
  ],
  [
    "A source of my own",
    "Check the facts (src/film-claims.ts): a line marked as a claim on its shot, what backs it, and the Argument lens that lists them. The canvas's Argument is a worked example whose claims and verdicts are written into the prototype; here a claim is a line the person marks and a receipt is a link with the words that back it, so the form and its states need words of their own. \"What the film stands on.\" is the canvas's first sentence there; its second is about an essay the film is drawn from, which a film from a script doesn't have.",
  ],
  [
    "Scout's find ·",
    "Check the facts (src/film-claims.ts): a line marked as a claim on its shot, what backs it, and the Argument lens that lists them. The canvas's Argument is a worked example whose claims and verdicts are written into the prototype; here a claim is a line the person marks and a receipt is a link with the words that back it, so the form and its states need words of their own. \"What the film stands on.\" is the canvas's first sentence there; its second is about an essay the film is drawn from, which a film from a script doesn't have.",
  ],
  [
    "Claim",
    "Check the facts (src/film-claims.ts): a line marked as a claim on its shot, what backs it, and the Argument lens that lists them. The canvas's Argument is a worked example whose claims and verdicts are written into the prototype; here a claim is a line the person marks and a receipt is a link with the words that back it, so the form and its states need words of their own. \"What the film stands on.\" is the canvas's first sentence there; its second is about an essay the film is drawn from, which a film from a script doesn't have.",
  ],
  [
    "The film itself isn't rendered here yet. This is the check before it goes out, and everything that goes with it.",
    "The film's export page (src/film-export.ts, src/ui/pages/film-export.ts). The canvas's export is a sheet over the Studio that also offers a render and timeline files; here it is a page, it says first that the film isn't rendered, and its lines stop where the thing is built — the canvas's sentence about claims promises a mark burned into the picture, and this one says what the receipts file does.",
  ],
  [
    "Before it goes out",
    "The film's export page (src/film-export.ts, src/ui/pages/film-export.ts). The canvas's export is a sheet over the Studio that also offers a render and timeline files; here it is a page, it says first that the film isn't rendered, and its lines stop where the thing is built — the canvas's sentence about claims promises a mark burned into the picture, and this one says what the receipts file does.",
  ],
  [
    "The package",
    "The film's export page (src/film-export.ts, src/ui/pages/film-export.ts). The canvas's export is a sheet over the Studio that also offers a render and timeline files; here it is a page, it says first that the film isn't rendered, and its lines stop where the thing is built — the canvas's sentence about claims promises a mark burned into the picture, and this one says what the receipts file does.",
  ],
  [
    "Take all of it (.zip)",
    "The film's export page (src/film-export.ts, src/ui/pages/film-export.ts). The canvas's export is a sheet over the Studio that also offers a render and timeline files; here it is a page, it says first that the film isn't rendered, and its lines stop where the thing is built — the canvas's sentence about claims promises a mark burned into the picture, and this one says what the receipts file does.",
  ],
  [
    "Your voice",
    "The film's export page (src/film-export.ts, src/ui/pages/film-export.ts). The canvas's export is a sheet over the Studio that also offers a render and timeline files; here it is a page, it says first that the film isn't rendered, and its lines stop where the thing is built — the canvas's sentence about claims promises a mark burned into the picture, and this one says what the receipts file does.",
  ],
  [
    "Pictures",
    "The film's export page (src/film-export.ts, src/ui/pages/film-export.ts). The canvas's export is a sheet over the Studio that also offers a render and timeline files; here it is a page, it says first that the film isn't rendered, and its lines stop where the thing is built — the canvas's sentence about claims promises a mark burned into the picture, and this one says what the receipts file does.",
  ],
  [
    "Claims",
    "The film's export page (src/film-export.ts, src/ui/pages/film-export.ts). The canvas's export is a sheet over the Studio that also offers a render and timeline files; here it is a page, it says first that the film isn't rendered, and its lines stop where the thing is built — the canvas's sentence about claims promises a mark burned into the picture, and this one says what the receipts file does.",
  ],
  [
    "Captions",
    "The film's export page (src/film-export.ts, src/ui/pages/film-export.ts). The canvas's export is a sheet over the Studio that also offers a render and timeline files; here it is a page, it says first that the film isn't rendered, and its lines stop where the thing is built — the canvas's sentence about claims promises a mark burned into the picture, and this one says what the receipts file does.",
  ],
  [
    "Other people's footage",
    "The film's export page (src/film-export.ts, src/ui/pages/film-export.ts). The canvas's export is a sheet over the Studio that also offers a render and timeline files; here it is a page, it says first that the film isn't rendered, and its lines stop where the thing is built — the canvas's sentence about claims promises a mark burned into the picture, and this one says what the receipts file does.",
  ],
  [
    "Export",
    "The film's export page (src/film-export.ts, src/ui/pages/film-export.ts). The canvas's export is a sheet over the Studio that also offers a render and timeline files; here it is a page, it says first that the film isn't rendered, and its lines stop where the thing is built — the canvas's sentence about claims promises a mark burned into the picture, and this one says what the receipts file does.",
  ],
  [
    "Keep it as a note",
    "The conversation saying it didn't follow something (src/film-talk.ts). The canvas pins whatever it can't route as a note; on the live site a typo was pinned on the film as though it meant something. A word or two that matches nothing now gets the truth and the offer to keep it anyway.",
  ],
  [
    "Leave it",
    "The conversation saying it didn't follow something (src/film-talk.ts). The canvas pins whatever it can't route as a note; on the live site a typo was pinned on the film as though it meant something. A word or two that matches nothing now gets the truth and the offer to keep it anyway.",
  ],
  [
    "Keep it as a note on the film?",
    "The conversation saying it didn't follow something (src/film-talk.ts). The canvas pins whatever it can't route as a note; on the live site a typo was pinned on the film as though it meant something. A word or two that matches nothing now gets the truth and the offer to keep it anyway.",
  ],
  [
    "These use your own account, at its own rates, with nothing added.",
    "The canvas's Connected section heading line (design/canvas/Settings.dc.html) without its first sentence, which names archives and podcasts that aren't on this page.",
  ],
  [
    "Your own Anthropic key",
    "The canvas's Connected row for your own key (design/canvas/Settings.dc.html), made true: it says \"Anthropic or Bedrock\" and Bedrock isn't wired, and \"reading and directing\" where reading footage stays on the 1M-window model; the opt-out clause is dropped because there is no switch to opt in. src/own-key.ts.",
  ],
  [
    "With your key, the writing and directing, checking what your footage backs, Sketch's drawings, Scout's research and both conversations run on Claude. Working out what you meant and reading long footage stay on the models measured best for them, and rendering stays on ours. A key that fails never falls back to our bill.",
    "The canvas's Connected row for your own key (design/canvas/Settings.dc.html), made true: it says \"Anthropic or Bedrock\" and Bedrock isn't wired, and \"reading and directing\" where reading footage stays on the 1M-window model; the opt-out clause is dropped because there is no switch to opt in. src/own-key.ts. Widened on 21 Dec when bring your own key became the plan: the director, Sketch, arranging, rules and Scout's reasoning move to Claude on a key (src/models.ts, ON_KEY); route, name and read stay.",
  ],
  [
    "Check and save",
    "The canvas's Connected row for your own key (design/canvas/Settings.dc.html, SERVICES \"byok\"), built (src/own-key.ts). The canvas holds it inside its own script, which this check does not read.",
  ],
  [
    "Shown here only as its last four characters once saved.",
    "The canvas's Connected row for your own key (design/canvas/Settings.dc.html, SERVICES \"byok\"), built (src/own-key.ts). The canvas holds it inside its own script, which this check does not read.",
  ],
  /* YOUR TURN (31 Dec 2026, decision 214): a page no canvas draws, from the owner's words and the drawing he was shown: "Cool, looks good." */
  ...["Your turn", "Decide for me", "Or say what you want", "Send it", "Start recording", "Nothing needs you right now", "Watch it", "See everything left as a list", "The video has changed since, so that can't be undone by itself.", "The video changed while you were looking. Here is what's different now.", "Look at them", "Say yes or no to each.", "See what changed", "Keep it", "Put it all back"].map((t) => [t, "Decision 214: Your turn, which the owner asked for and was shown."]),
  ...["Use this one", "As it is now", "Leave it like this", "Recommended"].map((t) => [t, "Decision 245: three versions of a scene, tap one, from the owner's list of 1 Jan 2027."]),
  ...["Change the words", "Save the words"].map((t) => [t, "Decision 246: a line's words changed in the recorder, from the owner's words of 1 Jan 2027."]),
  ...["Volume", "Level with the rest", "Louder", "Quieter"].map((t) => [t, "Decision 252: one clip turned by hand, which the owner asked for on 1 Jan 2027."]),
  ...["Let a connected chat send Scout", "Connect Claude to your Aldershot, and any Claude chat can start a video from a script you worked out there, add to it, or change its script. It can read what you've collected and what Scout found, and save clips, quotes and notes to it. It can't delete, export, or spend on your Claude key, except to send Scout, and only if you let it here.", "It won't be able to delete anything, export, or spend on your Claude key. Scout is the one exception, and only if you let it in Settings. You can disconnect it in Settings at any time.", "Up to 3 a day", "Up to 10 a day"].map((t) => [t, "Decision 250: what a connected chat can look for by itself, from the owner's words of 1 Jan 2027."]),
  ...["Record again", "Record it again", "It’s fine, keep it", "It's fine, keep it", "I changed the words", "This is what I hear in it. Put it right, and it becomes the line.", "Make this the line", "I couldn’t make out what you said, so this is the line as it is. Change it to what you said.", "See which", "Something is wrong with the recording. Each says what, and who found it.", "Kept as it is.", "The line says what you said now.", "That line has changed since. Here is the list as it is now."].map((t) => [t, "Decision 249: the Record again list, from the owner's words of 1 Jan 2027."]),
  ...["Studio sound", "Your recorded lines are cleaned up, so there's no room, hiss or tinny edge in them, and every line and every clip is brought to about the same loudness, yours a little over theirs. What you recorded is kept. Off, you hear the recordings as they are."].map((t) => [t, "Decision 247: Studio sound, from the owner's words of 1 Jan 2027, and the way it is done he heard and chose in Canopticon."]),
  /* ONE PAGE, AND ONE PRESS TO RECORD (31 Dec 2026, decision 213). The owner: "calling it a film i think is problematic too", "it also needs to be easier to just record all my voiceover stuff". */
  ...["Back to the video", "See it all at once", "Read straight through"].map((t) => [t, "Decision 213: the owner's words over the prototype's, on a page he said was confusing."]),
  /* PHOTOREAL, a sixth look (31 Dec 2026, decision 210). The canvas says "never photoreal"; the owner: "this is wrong… someone should be able to do photoreal stuff". */
  ...[
    "This sets the style for the whole film. Whichever you choose, a generated picture is labelled, and never shows a real person.",
    "Photoreal",
    "For moments made to be felt, or to depict what's being said. Drawn, painted or photoreal, and always labelled. Over a claim, labelled a depiction.",
    "Then your documents, then what Scout finds, then generated pictures, always labelled, and labelled as a depiction next to a claim.",
  ].map((t) => [t, "Decision 210: a generated picture can be photoreal, because the owner said the rule against it was wrong."]),
  /*
   * GENERATED PICTURES IN SETTINGS, signed off 3 Dec 2026. New behaviour the
   * owner asked for by name, on a surface the canvas has no version of. The
   * paragraph's last sentence is the one rule a person needs and can't see:
   * with two keys on, which one makes the picture.
   */
  ...[
    "A generated picture can be drawn, painted or photoreal, and is always labelled. Your key is used for those pictures only, at the maker's own rates. A key that fails never falls back to our bill. With more than one key on, the one you connected last makes them.",
    "Nano Banana Pro",
    "Black Forest Labs",
  ].map((t) => [
    t,
    "Settings → Generated pictures (src/ui/pages/settings.ts picturesBlock), which no canvas draws: the canvas prices generated work and names no maker. The owner chose the makers on 3 Dec 2026 (13-DECISIONS.md, 45): ours on a paid plan, or a key of your own from one of three, each a row here in the shape of the canvas's own-key row beside it. The names are the makers' and their models' own.",
  ]),
  /*
   * A GENERATED PICTURE SHOWN AS A GLOBE, signed off 3 Dec 2026. New
   * behaviour, and the owner's own idea that day: a generated picture is
   * cheap and code can move it, so for something round the picture is the
   * surface and code turns it (src/globe.ts). No canvas draws the choice.
   * The globe's line is the one thing a person has to know to use it: the
   * maker is asked for a surface, so say what the surface is.
   */
  ...[
    "Shown as",
    "A picture",
    "Fills the frame, with the camera moving on it.",
    "A globe",
    "Wrapped on a ball that turns slowly. For a planet, a moon, anything round: say what its surface is.",
  ].map((t) => [
    t,
    "The shot's page → Shown as (src/ui/pages/film-shot.ts shapeForm), on a generated shot. The canvas has no globe: it moves a still with the camera and makes video with a model. This is the owner's idea of 3 Dec 2026 — the picture as the surface of a ball that code turns — built as he described it.",
  ]),
  /*
   * PARALLAX AND RACK FOCUS, signed off 4 Dec 2026. New behaviour: the
   * second step of the owner's idea of 3 Dec, moving a cheap generated
   * still with compute (13-DECISIONS.md, 47). The render machine reads how
   * deep the picture is, once, and code moves it (src/depth-move.ts). The
   * canvas has five camera moves and neither of these. They are named as
   * people who shoot name them, and "rack focus" is the owner's own word
   * for the move he likes. The one line says what the two cost: a few
   * seconds, once.
   */
  ...[
    "Parallax",
    "Rack focus",
    "Parallax and rack focus read how deep the picture is first. That takes a few seconds, once.",
    "A rack focus ends up sharp there too.",
  ].map((t) => [
    t,
    "The shot's page → Camera (src/ui/pages/film-shot.ts cameraForm), on a generated shot shown as a picture. The canvas's five moves come first, in its words; these two follow them and need the picture's depth, which the canvas has no version of. The click sentence before the last of these is the canvas's own, unchanged.",
  ]),
  /*
   * WHAT ALDERSHOT RECOMMENDS FOR A SHOT, signed off 4 Dec 2026. The
   * canvas's own sentence on the shot panel — "Aldershot recommends
   * {{ ed.recName }}. {{ ed.recWhy }}" — whose name and reason are filled
   * in per shot, so the words before the name never appear in the prototype
   * as text by themselves. The reasons are the canvas's `recFor`, sentence
   * for sentence (test/film-budget.test.ts holds them to it).
   */
  [
    "Generate a depiction",
    "Scene by scene, on a drawing still to make (src/film-scenes.ts): the canvas's button \"Generate a depiction · \" + its price (design/canvas/Scenes.dc.html). The price that follows is the account's own, so the words before it never appear in the prototype as text by themselves. Found by CI's crawl, whose account can make pictures; a laptop's can't, and never showed the button.",
  ],
  [
    "Aldershot recommends",
    "The shot's page, over the ways (src/ui/pages/film-shot.ts): the canvas's \"Aldershot recommends {{ ed.recName }}.\" on its shot panel (design/canvas/Studio.dc.html). The way's name and the reason follow it as the shot's own.",
  ],
  [
    "The link",
    "The canvas's Paste a link (design/canvas/Studio.dc.html, the To do group \"Wanted, Scout’s looking\"), built as a box on the shot (src/film-crew.ts, linkFinds). The canvas opens its edit panel for the link and draws no fields of its own; these name the two the build takes.",
  ],
  [
    "Where it starts, like 2:13 (you can leave this)",
    "The canvas's Paste a link (design/canvas/Studio.dc.html, the To do group \"Wanted, Scout’s looking\"), built as a box on the shot (src/film-crew.ts, linkFinds). The canvas opens its edit panel for the link and draws no fields of its own; these name the two the build takes.",
  ],
  [
    "Linked at its source. Look at it before you keep it.",
    "Paste a link, said back (src/ui/pages/film-shot.ts). The canvas says \"Linked at its source — Scout will check it’s the right second.\"; nothing here checks a pasted link, so it says to look at it before keeping it.",
  ],
  [
    "A link needs its web address, starting with http.",
    "The canvas's Paste a link (design/canvas/Studio.dc.html, the To do group \"Wanted, Scout’s looking\"), built as a box on the shot (src/film-crew.ts, linkFinds). The canvas opens its edit panel for the link and draws no fields of its own; these name the two the build takes.",
  ],
  [
    "Say the moment as minutes and seconds, like 2:13.",
    "The canvas's Paste a link (design/canvas/Studio.dc.html, the To do group \"Wanted, Scout’s looking\"), built as a box on the shot (src/film-crew.ts, linkFinds). The canvas opens its edit panel for the link and draws no fields of its own; these name the two the build takes.",
  ],
  [
    "Your link, not checked by Aldershot",
    "A pasted link wherever it shows (src/film-crew.ts, findFrom; the walk-through and the player). The canvas has no pasted link to show; the build says whose it is and that nobody here has checked it, the same words a claim's own source carries.",
  ],
  [
    "Your link, preview",
    "A pasted link wherever it shows (src/film-crew.ts, findFrom; the walk-through and the player). The canvas has no pasted link to show; the build says whose it is and that nobody here has checked it, the same words a claim's own source carries.",
  ],
  [
    "Your link",
    "A pasted link wherever it shows (src/film-crew.ts, findFrom; the walk-through and the player). The canvas has no pasted link to show; the build says whose it is and that nobody here has checked it, the same words a claim's own source carries.",
  ],
  [
    "You linked this for",
    "A pasted link wherever it shows (src/film-crew.ts, findFrom; the walk-through and the player). The canvas has no pasted link to show; the build says whose it is and that nobody here has checked it, the same words a claim's own source carries.",
  ],
  [
    "Today's sitting",
    "The canvas's own heading for its sitting card (design/canvas/Studio.dc.html, the To do lens's markup: <span ...>Today’s sitting</span>), built (src/film-sitting.ts). It is in the page's template, which this check does not read as a whole string.",
  ],
  [
    "You pay to process footage. Editing is free.",
    "The canvas's pricing heading and paragraph (design/canvas/Landing.dc.html, #pricing), with the paragraph's last sentence — generated pictures charged by the second — left off, because nothing here generates pictures yet, and the build's own storage sentence kept.",
  ],
  [
    "A video is processed once, when you first add it. After that, every edit, short and change is free, and so is a second video cut from the same footage. Storage is permanent on every plan.",
    "The canvas's pricing heading and paragraph (design/canvas/Landing.dc.html, #pricing), with the paragraph's last sentence — generated pictures charged by the second — left off, because nothing here generates pictures yet, and the build's own storage sentence kept." +
      "\n\nThe second video added 20 Dec, the owner's call (plan counts footage read): the argument the 12-DEFERRED pricing note says the page has to make, that a second cut from the same footage costs nothing.",
  ],
  [
    "1 footage-hour a month to try it",
    "Free, which the canvas doesn't price and the owner chose to keep (2 Dec 2026, \"decide for me\"): one footage-hour a month, from PLANS (src/plans.ts).",
  ],
  [
    "Choose Starter",
    "The canvas's pricing (design/canvas/Landing.dc.html, `out.plans`, and Settings.dc.html, `PLANS`), built from src/plans.ts. The canvas holds it in its page script, which this check does not read.",
  ],
  [
    "Choose Studio",
    "The canvas's pricing (design/canvas/Landing.dc.html, `out.plans`, and Settings.dc.html, `PLANS`), built from src/plans.ts. The canvas holds it in its page script, which this check does not read.",
  ],
  [
    "Most people start here",
    "The canvas's pricing (design/canvas/Landing.dc.html, `out.plans`, and Settings.dc.html, `PLANS`), built from src/plans.ts. The canvas holds it in its page script, which this check does not read.",
  ],
  [
    "Start with Creator",
    "The canvas's pricing (design/canvas/Landing.dc.html, `out.plans`, and Settings.dc.html, `PLANS`), built from src/plans.ts. The canvas holds it in its page script, which this check does not read.",
  ],
  [
    "Your own keys",
    "The canvas's pricing (design/canvas/Landing.dc.html, `out.plans`, and Settings.dc.html, `PLANS`), built from src/plans.ts. The canvas holds it in its page script, which this check does not read.",
  ],
  [
    "Use your own keys",
    "The canvas's pricing (design/canvas/Landing.dc.html, `out.plans`, and Settings.dc.html, `PLANS`), built from src/plans.ts. The canvas holds it in its page script, which this check does not read.",
  ],
  [
    "10 footage-hours of rendering and checks",
    "The canvas's pricing (design/canvas/Landing.dc.html, `out.plans`, and Settings.dc.html, `PLANS`), built from src/plans.ts. The canvas holds it in its page script, which this check does not read.",
  ],
  [
    "Never falls back to our bill",
    "The canvas's pricing (design/canvas/Landing.dc.html, `out.plans`, and Settings.dc.html, `PLANS`), built from src/plans.ts. The canvas holds it in its page script, which this check does not read.",
  ],
  [
    "Directing and checking on your own key",
    "The canvas's pricing line (design/canvas/Landing.dc.html), made true: the canvas's says reading and directing, and reading footage stays on the 1M-window model; directing and checking is what a key carries (src/own-key.ts).",
  ],
  [
    "Change plan",
    "The canvas's Settings plan panel (design/canvas/Settings.dc.html: plansLabel, the plans' tags), built (src/ui/pages/settings.ts). The canvas holds it in its page script, which this check does not read.",
  ],
  [
    "Switch to this",
    "The canvas's Settings plan panel (design/canvas/Settings.dc.html: plansLabel, the plans' tags), built (src/ui/pages/settings.ts). The canvas holds it in its page script, which this check does not read.",
  ],
  [
    "Your plan",
    "The canvas's Settings plan panel (design/canvas/Settings.dc.html: plansLabel, the plans' tags), built (src/ui/pages/settings.ts). The canvas holds it in its page script, which this check does not read.",
  ],
  [
    "Manage billing",
    "Settings' plan panel for an account that pays (src/ui/pages/settings.ts): billing and cancelling are Stripe's own portal, which the canvas — where a plan is picked with no money moving — has no need of.",
  ],
  [
    "Cancel in billing",
    "Settings' plan panel for an account that pays (src/ui/pages/settings.ts): billing and cancelling are Stripe's own portal, which the canvas — where a plan is picked with no money moving — has no need of.",
  ],
  [
    "Each shot as it stands, held for its length, with your recorded lines under it. Drawings move as they do in the player, a shot not made yet says so on screen, and someone else's footage is a card with its credit: it's linked, never downloaded.",
    "The film's render on its export page (src/ui/pages/film-export.ts, src/film-render.ts): the canvas has the button and fakes the rest with one sentence (\"the built app renders it on its own machines, in pieces, and tells you when it's ready\"); this is that, built.",
  ],
  [
    "It renders on our machines. This page shows the film when it's ready, and you can close it until then.",
    "The film's render on its export page (src/ui/pages/film-export.ts, src/film-render.ts): the canvas has the button and fakes the rest with one sentence (\"the built app renders it on its own machines, in pieces, and tells you when it's ready\"); this is that, built.",
  ],
  [
    "Download the film (.mp4)",
    "The film's render on its export page (src/ui/pages/film-export.ts, src/film-render.ts): the canvas has the button and fakes the rest with one sentence (\"the built app renders it on its own machines, in pieces, and tells you when it's ready\"); this is that, built.",
  ],
  [
    "Render it again · ",
    "The film's render on its export page (src/ui/pages/film-export.ts, src/film-render.ts): the canvas has the button and fakes the rest with one sentence (\"the built app renders it on its own machines, in pieces, and tells you when it's ready\"); this is that, built.",
  ],
  [
    "The film",
    "The film's render on its export page (src/ui/pages/film-export.ts, src/film-render.ts): the canvas has the button and fakes the rest with one sentence (\"the built app renders it on its own machines, in pieces, and tells you when it's ready\"); this is that, built.",
  ],
  [
    "Brought to −14 LUFS with peaks under −1 dB, and measured on the render itself once the film is rendered.",
    "The film's render on its export page (src/ui/pages/film-export.ts, src/film-render.ts): the canvas has the button and fakes the rest with one sentence (\"the built app renders it on its own machines, in pieces, and tells you when it's ready\"); this is that, built.",
  ],
  [
    "Scout finds and Sketch draws, while you keep going.",
    "The Manual's \"It works\" step (design/canvas/Manual.dc.html, `directSteps`) without its middle — \"generated pictures are made — two at a time per crew member\" — because nothing here generates a picture yet.",
  ],
  [
    "Fill them",
    "The canvas's button for more than one shot. It assembles it — \"Fill \" " +
      "+ (one ? \"it\" : \"them\") — so only \"Fill it\" is written out anywhere.",
  ],
  ["Fill again to send him back.", "The second sentence of the line below, which the check reads on its own when the page shows it (seen 10 Dec on a film whose last Scout run had failed; the fixture walk has no such film)."],
  [
    "Scout's last look failed before he finished. Fill again to send him back.",
    "A failed fill run, said on the film page (invariant 7: a run that failed " +
      "is never left to look like one that found nothing). The canvas's jobs " +
      "never fail.",
  ],
  [
    "Open it at",
    "The link from a find to the moment in its source, before the time. The " +
      "canvas has the link (\"stays linked where it came from\") and no words on it.",
  ],
  [
    "The way into this shot",
    "A whip pan or going in through an eye, on the shot's page (decision 162). The prototype has no moves between shots.",
  ],
  [
    "The picture itself moves from the shot before to this one. For one change of place, or into somebody's head.",
    "The same part, saying what it is for.",
  ],
  [
    "Whip across to it",
    "The press for the whip pan (decision 162).",
  ],
  [
    "Go in through their eye",
    "The press for going in through an eye (decision 162).",
  ],
  ["From an idea to a finished film.", "The signed-out page as the owner approved it (decision 168): \"Looks great\", 29 Dec 2026."],
  ["Say what it's about. Aldershot writes the script with you, finds real footage and cuts it together. You tell it what to change in plain words.", "The signed-out page as the owner approved it (decision 168): \"Looks great\", 29 Dec 2026."],
  ["No card needed.", "The signed-out page as the owner approved it (decision 168): \"Looks great\", 29 Dec 2026."],
  ["The Dust Bowl, a short film cut in Aldershot from a 1936 film and a photograph, both in the public domain.", "The signed-out page as the owner approved it (decision 168): \"Looks great\", 29 Dec 2026."],
  ["Cut in Aldershot, from public domain films made around 1950 (Prelinger Archives). There's a lot more you can say, and", "The signed-out page as the owner approved it (decision 168): \"Looks great\", 29 Dec 2026."],
  ["it's all in the manual", "The signed-out page as the owner approved it (decision 168): \"Looks great\", 29 Dec 2026."],
  ["Every change is shown to you", "The signed-out page as the owner approved it (decision 168): \"Looks great\", 29 Dec 2026."],
  ["It plays on the shot it was made to. Keep the ones you like and undo the rest.", "The signed-out page as the owner approved it (decision 168): \"Looks great\", 29 Dec 2026."],
  ["Hold each picture longer in act two", "The signed-out page as the owner approved it (decision 168): \"Looks great\", 29 Dec 2026."],
  ["Keep a drawing on the 2 that have none", "The signed-out page as the owner approved it (decision 168): \"Looks great\", 29 Dec 2026."],
  ["Ask for something big and you see the plan first", "The signed-out page as the owner approved it (decision 168): \"Looks great\", 29 Dec 2026."],
  ["What it will do and what that costs. Say go, and it works through it while you do something else.", "The signed-out page as the owner approved it (decision 168): \"Looks great\", 29 Dec 2026."],
  ["The Dust Bowl", "The signed-out page as the owner approved it (decision 168): \"Looks great\", 29 Dec 2026."],
  ["Say what it's about. It looks into it and writes the script with you.", "The signed-out page as the owner approved it (decision 168): \"Looks great\", 29 Dec 2026."],
  ["Links and notes", "The signed-out page as the owner approved it (decision 168): \"Looks great\", 29 Dec 2026."],
  ["Throw them in a pile. Turn it into a script when you're ready.", "The signed-out page as the owner approved it (decision 168): \"Looks great\", 29 Dec 2026."],
  ["Then watch it come together.", "The signed-out page as the owner approved it (decision 168): \"Looks great\", 29 Dec 2026."],
  ["Then the rain stopped.", "The signed-out page as the owner approved it (decision 168): \"Looks great\", 29 Dec 2026."],
  ["A script with its pictures beside it", "The signed-out page as the owner approved it (decision 168): \"Looks great\", 29 Dec 2026."],
  ["Change a line and the film changes with it. Tell it in words on screen, in your own voice, or on camera.", "The signed-out page as the owner approved it (decision 168): \"Looks great\", 29 Dec 2026."],
  ["Real footage, found for you", "The signed-out page as the owner approved it (decision 168): \"Looks great\", 29 Dec 2026."],
  ["It looks through public archives, old films, NASA's library, the news and your own recordings. A drawing holds the place until the real thing turns up.", "The signed-out page as the owner approved it (decision 168): \"Looks great\", 29 Dec 2026."],
  ["Drawn from the figures", "The signed-out page as the owner approved it (decision 168): \"Looks great\", 29 Dec 2026."],
  ["Still looking", "The signed-out page as the owner approved it (decision 168): \"Looks great\", 29 Dec 2026."],
  ["The whole film, playable the day you start", "The signed-out page as the owner approved it (decision 168): \"Looks great\", 29 Dec 2026."],
  ["Every scene is in place from the beginning, so you're always watching a film and never a list of things to do.", "The signed-out page as the owner approved it (decision 168): \"Looks great\", 29 Dec 2026."],
  ["One film, and the shorts that come out of it.", "The signed-out page as the owner approved it (decision 168): \"Looks great\", 29 Dec 2026."],
  ["Ready for YouTube, and for a phone", "The signed-out page as the owner approved it (decision 168): \"Looks great\", 29 Dec 2026."],
  ["Export the film at any length. Then it finds the best exchanges in it and makes the ones you pick vertical: whoever is talking stays in the frame, and the words go underneath.", "The signed-out page as the owner approved it (decision 168): \"Looks great\", 29 Dec 2026."],
  ["The words,", "The signed-out page as the owner approved it (decision 168): \"Looks great\", 29 Dec 2026."],
  ["as they're", "The signed-out page as the owner approved it (decision 168): \"Looks great\", 29 Dec 2026."],
  ["On the film, or as a file of their own.", "The signed-out page as the owner approved it (decision 168): \"Looks great\", 29 Dec 2026."],
  ["Footage: a 1936 film, public domain", "The signed-out page as the owner approved it (decision 168): \"Looks great\", 29 Dec 2026."],
  ["The description", "The signed-out page as the owner approved it (decision 168): \"Looks great\", 29 Dec 2026."],
  ["Chapters and credits, written out to paste under the video.", "The signed-out page as the owner approved it (decision 168): \"Looks great\", 29 Dec 2026."],
  ["Your own editor", "The signed-out page as the owner approved it (decision 168): \"Looks great\", 29 Dec 2026."],
  ["Take the timeline into Premiere or Resolve and carry on there.", "The signed-out page as the owner approved it (decision 168): \"Looks great\", 29 Dec 2026."],
  ["Look at my film and tell me where it drags", "The signed-out page as the owner approved it (decision 168): \"Looks great\", 29 Dec 2026."],
  ["Shot 12 is on for nine seconds with nothing said. Shall I cut it to four?", "The signed-out page as the owner approved it (decision 168): \"Looks great\", 29 Dec 2026."],
  ["From Claude", "The signed-out page as the owner approved it (decision 168): \"Looks great\", 29 Dec 2026."],
  ["Connect your own Claude chat and work on the film from there.", "The signed-out page as the owner approved it (decision 168): \"Looks great\", 29 Dec 2026."],
  ["No. Say what you want in a sentence. If you do know how to edit, every shot has its own page with every setting on it.", "The signed-out page as the owner approved it (decision 168): \"Looks great\", 29 Dec 2026."],
  ["No. Tell it with words on screen, with your voice over the pictures, or on camera if you like.", "The signed-out page as the owner approved it (decision 168): \"Looks great\", 29 Dec 2026."],
  ["You can watch a rough version of the whole film the day you start it. Finishing one is usually a week of short sittings.", "The signed-out page as the owner approved it (decision 168): \"Looks great\", 29 Dec 2026."],
  ["What if I don't have any footage?", "The signed-out page as the owner approved it (decision 168): \"Looks great\", 29 Dec 2026."],
  ["It looks for some. Until there is something real, a drawing stands in, so the film always plays from beginning to end.", "The signed-out page as the owner approved it (decision 168): \"Looks great\", 29 Dec 2026."],
  ["Your own, anything in the public domain or openly licensed, and other people's clips with credit, the way commentary videos use them.", "The signed-out page as the owner approved it (decision 168): \"Looks great\", 29 Dec 2026."],
]);

const SHORT = 24;
const escapeRe = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/*
 * A word's apostrophe is matched either way. Short strings are found in the
 * raw files, not the normalised text, so "Ten things it won't do." — the
 * canvas's own heading, typed with a curly apostrophe — was missed while
 * every longer string was normalised and found. Only an apostrophe between
 * two letters is made straight: a curly quote at a string's edge is still
 * not a boundary.
 */
const PROTO_WORDS = PROTO.replace(/(?<=\w)\u2019(?=\w)/g, "'");
const PROTO_VIDEO = oneWord(PROTO_WORDS);
const SIGNED_WORDS = new Set([...SIGNED_OFF.keys()].map(oneWord));
const onBoundary = (t) => {
  const re = new RegExp(`(?:"|'|>)\\s*${escapeRe(t)}\\s*(?:"|'|<)`);
  return re.test(PROTO) || re.test(PROTO_WORDS) || re.test(PROTO_VIDEO);
};

/* The arrow is a glyph; the prototype assembles these as "← " + surface name. */
const strip = (t) => t.replace(/^[\u2190]\s*/, "");
const known = (t) => {
  if (SIGNED_OFF.has(t.trim()) || SIGNED_WORDS.has(oneWord(t.trim()))) return true;
  const v = strip(t);
  return v.length <= SHORT ? onBoundary(v) : proto.includes(v) || protoRaw.includes(v);
};

/**
 * EVERY PIECE OF UI COPY IN ONE DOCUMENT, CHECKED AGAINST THE DESIGNS.
 *
 * Lifted out of checkStrings so that a page which is a pure function can
 * be checked with no server: same extraction, same haystack, same
 * sign-off list. `label` is what a finding is reported against — a route
 * for the crawl, a function name for the offline pass.
 *
 * `seen` is shared across documents by the caller, so a string that
 * appears on six surfaces is reported once.
 */
function scanCopy(html, label, seen, suspect) {
  const body = html
    .replace(/<script[\s\S]*?<\/script>/g, ' ')
    .replace(/<style[\s\S]*?<\/style>/g, ' ')
    .replace(/<title>[\s\S]*?<\/title>/g, ' ');
/*
 * AFTER A CLOSING TAG TOO, and that was a hole.
 *
 * This matched text only where it followed an OPENING tag, so a sentence
 * after </em> or </span> was invisible to this rule anywhere in the product.
 * Eight strings were getting through when it was found — seven of them on the
 * signed-out page, which is the most-read surface there is, and all seven
 * sentence-halves after an emphasis tag.
 *
 * A closing tag has no attributes, so `data-content` cannot exempt text that
 * follows one — which is right: the data is INSIDE the marked element, and
 * what comes after it is copy somebody wrote.
 */
for (const m of body.matchAll(/<(?:([a-z]+)([^>]*)|\/[a-z]+)>([^<>]+)(?=<)/g)) {
  if (m[2] && /\bdata-content\b/.test(m[2])) continue;
  const text = normalise(m[3]);
  if (text.length < 8) continue;
  // Three LETTERS, either case. This was /[a-z]{3}/, which skipped every
  // all-caps label in the product — so the stage pills were never checked
  // and an invented "SHORTS FROM THIS" pill shipped on a surface where the
  // prototype has no pill at all. Timecodes and counts are still skipped,
  // which is all the filter was ever for.
  if (!/[A-Za-z]{3}/.test(text)) continue;
  if (seen.has(text)) continue;
  seen.add(text);
  if (known(text)) continue;
  // Strings that interpolate a value ("Welcome, Chris. …") can never match
  // whole, because the prototype holds them as templates. Fall back to
  // sentence fragments: every fragment long enough to carry real wording
  // must still be found verbatim. Short fragments (a name, a count, a
  // greeting stub) are allowed through — they are the interpolated part.
  const fragments = text.split(/(?<=[.!?])\s+/).map((x) => x.trim()).filter(Boolean);
  /*
   * Fragments of an interpolated string are deliberately partial, so they
   * match by substring. The fallback below is gated so this looseness
   * cannot also excuse a short wrong label.
   */
  const has = (fr) => proto.includes(fr) || protoRaw.includes(fr);

  /*
   * Only strings that plausibly interpolate get the fallback: more than
   * one sentence, or a digit somewhere. Without this gate, a single short
   * label like "THE WORDS" slips through by being under the fragment
   * length threshold — which is exactly how it shipped once already.
   */
  const looksInterpolated = /\d/.test(text) || text.split(/(?<=[.!?])\s+/).filter(Boolean).length > 1;
  if (!looksInterpolated) {
    suspect.push(`${label}  "${text}"`);
    continue;
  }

  /*
   * Two acceptable reasons a fragment won't match whole, both distinct
   * from paraphrasing — which is what this check exists to catch:
   *
   *  - INTERPOLATION. "Welcome, Chris." can never match, because the
   *    prototype holds it as a template. Short fragments are allowed
   *    through on the assumption that they are the interpolated part.
   *  - TRUNCATION. The prototype's greeting is "Good morning, {who}. Four
   *    videos landed overnight." When nothing landed overnight, rendering
   *    only the first sentence is honest; rendering the second would be a
   *    lie. Dropping a clause that isn't true is not rewording, so a
   *    fragment whose stem (up to its interpolated value) appears in the
   *    prototype is accepted.
   */
  /*
   * The invariant core: strip the interpolated value from either end. A
   * count or a name can sit at the front ("5 videos landed overnight",
   * against the prototype's "Four videos landed overnight") or the back
   * ("Good evening, Chris."). What must survive verbatim is the wording in
   * between — that is the part a paraphrase would change.
   */
  const LEAD = /^[A-Z0-9][\w'\u2019-]*[,]?\s+/;   // "5 ", "Good "
  const TAIL = /\s+[A-Z0-9][\w'\u2019-]*[.!?]?$/;   // " Chris."
  const trimPunct = (x) => x.replace(/[.!?]+$/, "").trim();

  /*
   * Try dropping the interpolated value from the front, the back, or both,
   * and require what remains to appear in the prototype verbatim. Whichever
   * end the value sits at, the WORDING between is what a paraphrase would
   * change, so that is what must survive. 8 characters is enough to be a
   * real phrase and not a coincidence.
   */
  const cores = (fr) =>
    [fr.replace(LEAD, ""), fr.replace(TAIL, ""), fr.replace(LEAD, "").replace(TAIL, "")]
      .map(trimPunct)
      .filter((x) => x.length >= 8);

  const unmatched = fragments.filter(
    (fr) => fr.length >= 18 && !has(fr) && !cores(fr).some(has),
  );
  if (unmatched.length === 0) continue;
  suspect.push(`${label}  "${text}"`);
  }
}

async function checkStrings() {
  const BASE = process.env.BASE || 'http://localhost:8787';
  /*
   * '/landing' as well as '/'.
   *
   * `/` is the landing site when signed out and Home when signed in — and the
   * dev server this check talks to has DEV_LOGIN_EMAIL set, so it is ALWAYS
   * signed in and `/` is always Home. The landing page has therefore never
   * once been string-checked, and a whole section could be added to it without
   * this noticing. It has its own prototype (design/Landing.dc.html) and the
   * check already reads it; only the route was missing.
   */
  /*
   * THE SURFACES, DERIVED. See scripts/surfaces.cjs.
   *
   * This was nine route literals — and '/projects' and '/clipping' among them,
   * both of which are redirects, so two of the nine checked the same page
   * twice under a URL nobody uses. Between that list and walk.cjs's six, TEN
   * surfaces had never been crawled by anything: Words, Shorts, five of
   * Footage's seven tabs, /eval, /plan/:id, /r/:token, the Scout board, /home
   * and /sources/:id. Every defect the prototype comparison found this month
   * was on a page one of those lists had simply never mentioned.
   *
   * A hand-kept list goes stale the first time somebody adds a route and does
   * not think of it, so the list is now read out of src/index.ts.
   */
  const SURFACES = require('./surfaces.cjs');

  let up = false;
  try {
    const r = await fetch(BASE + '/api/health');
    up = r.ok;
  } catch { up = false; }
  if (!up) {
    skipped('strings', `no dev server at ${BASE}. Run \`npx wrangler dev --local --port 8787 --enable-containers=false\` and re-run`);
    return;
  }

  /*
   * TEXT THAT PROMISES A CLICK MUST BE ON SOMETHING CLICKABLE.
   *
   * "out · rule 02 · click to keep" shipped on a plain div — a sentence on
   * screen telling somebody to do something that did nothing. The second of
   * these in two commits, after six MAKE cards linking to a query nobody
   * read, and neither was caught: the strings were the prototype's own, the
   * colours were tokens, and nothing anywhere asked whether a promise was
   * kept.
   *
   * Checked on the RENDERED page rather than in the source, which is the
   * mistake the first version of this rule made: it scanned src/ui and the
   * promise is assembled in index.ts, so it found nothing and passed the very
   * bug it was written for. What matters is what reaches the browser.
   *
   * A promise is kept when the text sits inside a button or a link. That is
   * deliberately narrow — those are the two things a person can press — and
   * it cannot be satisfied by rewording, because the words come from the
   * prototype and the strings check holds them there.
   */
  const promises = [];
  const scanPromises = async (list) => {
  for (const route of list) {
    let html = '';
    try {
      html = await (await fetch(BASE + route)).text();
    } catch {
      continue;
    }
    for (const m of html.matchAll(/click to \w+/g)) {
      const before = html.slice(0, m.index);
      const openBtn = Math.max(before.lastIndexOf('<button'), before.lastIndexOf('<a '));
      const closeBtn = Math.max(before.lastIndexOf('</button>'), before.lastIndexOf('</a>'));
      if (openBtn < 0 || closeBtn > openBtn) {
        promises.push(route + ': "' + m[0] + '" — promised on something nothing can press');
      }
    }
  }
  };


  const suspect = [];
  const seen = new Set();

  /*
   * The editor and a read source only exist once there is data, so their
   * routes are discovered rather than hardcoded. Leaving them out would put a
   * blind spot over the surfaces with the most copy on them.
   */
  const inventory = await SURFACES.expand({
    base: BASE,
    fetchJson: async (u) => (await fetch(u)).json(),
  });
  const routes = inventory.urls;

  /*
   * EVERY SURFACE REACHED, OR SAID TO BE OUT OF REACH AND WHY.
   *
   * The point of deriving the list is that a page cannot go missing from it
   * silently. So a declared surface with no URL to visit is a FINDING unless
   * surfaces.cjs says why — and the two that say why are both genuine:
   * /auth/callback needs a one-time token and visiting it spends somebody's
   * link, and /r/:token needs a published receipt token, which exists only
   * once a person has published one and is deliberately not listed anywhere.
   */
  const REACH_OK = new Set([
    'needs a one-time sign-in token, and visiting it spends one',
    'a receipt page needs a published token; pass receiptToken to include it',
  ]);
  for (const sf of inventory.surfaces) {
    if (sf.urls.length) continue;
    if (sf.why && REACH_OK.has(sf.why)) continue;
    suspect.push(
      'coverage: ' + sf.route + ' renders a page and the crawl could not reach it' +
        (sf.why ? ' — ' + sf.why : ''),
    );
  }

  /*
   * AND NO PAGE AT A MACHINE URL. This is where the Scout board (510 lines,
   * never once rendered by a check) and the receipts admin page both hid: the
   * crawl skips /api/ because everything else under it answers with JSON, so a
   * page there has no checks on it at all. Both moved to /p/:id/... on 28 Oct;
   * this is what stops the next one.
   */
  for (const route of inventory.htmlUnderApi) {
    suspect.push('page-url: ' + route + ' returns a document from an /api/ path, where no crawl reaches it');
  }

  /*
   * AND NO ROUTE A CATCH-ALL HAS ALREADY SWALLOWED.
   *
   * Hono matches in registration order. `/p/:id/:stagePath` matches
   * `/p/<id>/receipts` too and answers notFound for anything not in
   * EDITOR_PATHS, so a literal sibling registered after it 404s on every
   * request — and the route looks completely correct where it is written.
   *
   * Twice in one week: the receipts admin page and the Before you post sheet.
   * /p/:id/scout escaped only by being declared further up the file, which is
   * not a thing to rely on.
   */
  for (const sh of inventory.shadowed) {
    suspect.push(`shadowed: ${sh.route} is registered after ${sh.by}, which already matches it — it will 404`);
  }

  /*
   * READING THE USER BEFORE THE TABLES EXIST.
   *
   * On a database with no schema, every page in the product answered 200 and
   * `/` answered 500 — the front door, and the first URL anybody visits,
   * including on a fresh deployment. It was the one route that had to read
   * the database to decide WHICH handler to call, so it queried before
   * anything had run ensureV2Schema.
   *
   * It cannot be found on a machine that has ever run the app once, which is
   * every machine this was written on. CI found it on a clean runner, at the
   * cost of a whole red run, and a convention that every caller remembers is
   * what let it happen. So it is a rule now.
   *
   * ensureV2Schema is memoised, so the fix is free everywhere it is applied.
   */
  const idx = fs.readFileSync(path.join(ROOT, 'src/index.ts'), 'utf8').split('\n');
  const OPENS = /^(app\.(?:get|post|put|patch|delete|all|on|use)\(|const \w+\s*=\s*async|async function |function )/;
  idx.forEach((line, i) => {
    if (!/\bcurrentUser\(/.test(line)) return;
    let open = i;
    while (open > 0 && !OPENS.test(idx[open])) open -= 1;
    const before = idx.slice(open, i).join('\n');
    if (/ensureV2Schema\(/.test(before)) return;
    suspect.push(
      `cold start: src/index.ts:${i + 1} reads currentUser before ensureV2Schema — ` +
        `on a database with no tables this 500s instead of answering`,
    );
  });

  /*
   * NO SIGNED-OUT PASS, AND IT WOULD PROVE NOTHING HERE.
   *
   * The dev server needs DEV_LOGIN_EMAIL or every page is a 302, and
   * currentUser returns that user whatever cookie it is sent — so clearing
   * the cookie locally does not produce a signed-out visitor, it produces the
   * same signed-in one. What a stranger actually sees is `/landing`, which is
   * the branch homeHandler takes when there is no visitor, and that is in the
   * list above and checked like everything else.
   */

  await scanPromises(routes);

  for (const route of routes) {
    const html = await (await fetch(BASE + route)).text();
    /*
     * Only UI COPY is checked. Text the user's own footage produced — a
     * transcript line, a filename, a duration, or a reason the model wrote —
     * cannot be in the prototype and must not be flagged.
     *
     * The render marks those with data-content. Marking is required rather
     * than inferred, so the failure mode is safe: forget to mark a piece of
     * chrome and it still gets checked, which is the direction that catches
     * paraphrases.
     */
    // The terminating `<` is a LOOKAHEAD, not consumed. Matching it directly
    // eats the next element's opening bracket, so the scan silently sees only
    // every other element — which is how "Ask for another pass" slipped past a
    // check that reported all-clear.
    scanCopy(html, route, seen, suspect);
  }

  if (suspect.length) {
    fail('strings', 'Rendered text not found in the prototype. Either a paraphrase (fix it) or new behaviour (flag it and get sign-off).', suspect.concat(promises).join('\n'));
  } else if (promises.length) {
    fail('strings', 'A promise on screen that nothing can keep. Make it pressable or stop saying it.', promises.join('\n'));
  } else {
    const used = [...SIGNED_OFF.keys()].filter((k) => seen.has(k) || seen.has(oneWord(k)));
    pass(
      'strings',
      `${seen.size} rendered strings across ${routes.length} surfaces, all verbatim from the prototype, every promised click pressable` +
        (used.length ? ` (+${used.length} signed off: ${used.map((u) => JSON.stringify(u)).join(', ')})` : ''),
    );
  }
}

/* ── Layout law ────────────────────────────────────────────────────────── */
{
  const shell = fs.readFileSync(path.join(ROOT, 'src/ui/shell.ts'), 'utf8');
  const ok = shell.includes('LAYOUT.width') && TOKENS.includes('width: "min(1440px,100%)"') && !/LAYOUT\.room/.test(shell);
  if (!ok) fail('layout', 'The one width is not enforced in the shell.');
  else {
    // No page module may set its own PAGE width. `min-width:min(200px,100%)`
    // on a flex child is fine and appears throughout the prototype — what is
    // banned is a surface declaring its own column or a wide max-width.
    // landing.ts is the signed-out marketing site, not an app surface. It is a
    // full standalone document with its own 1080px column, straight out of
    // Landing.dc.html — the 960 law governs the app shell. manual.ts is the
    // same kind of page: the public Manual, a full document with the canvas's
    // own 1080px column and its 620px measure (Manual.dc.html), and guide.ts
    // is its other half, in the same column. legal.ts is the terms, privacy,
    // refunds and contact pages: public documents too, in one reading column.
    const rogue = UI_FILES.filter((f) => !f.endsWith('shell.ts') && !f.endsWith('tokens.ts') && !f.endsWith('landing.ts') && !f.endsWith('manual.ts') && !f.endsWith('pages/guide.ts') && !f.endsWith('pages/legal.ts'))
      .filter((f) => {
        const src = fs.readFileSync(f, 'utf8');
        if (/(?<!min-)width:\s*min\(9\d\dpx/.test(src)) return true;
        // A wide max-width is a page column UNLESS the prototype uses that
        // exact measure itself — it sets prose measures (max-width:640px on a
        // paragraph, 600px on the empty-state card) that are not columns. Same
        // rule the hex check uses: the prototype is the authority, not a
        // number chosen here.
        const wide = [...src.matchAll(/max-width:\s*(\d+)px/g)].some(
          (m) => Number(m[1]) >= 600 && !PROTO.includes(`max-width:${m[1]}px`),
        );
        return wide;
      });
    /* A page that stops short of the others (the owner, 30 Dec 2026: "every page has to be matching"): the first thing a page returns has no width of its own. Prose of ours to read (materials.ts) and the key pages keep a line's length. */
    for (const f of UI_FILES) if (!/(?:materials|settings|legal|landing|manual|guide)\.ts$/.test(f) && /`<div(?: id="[a-z]+"| class="[a-z]+")? style="max-width:[789]\d\dpx"/.test(fs.readFileSync(f, 'utf8'))) rogue.push(f);
    if (rogue.length) fail('layout', 'A page sets its own width. Every surface uses the shell column.', rogue.map((f) => path.relative(ROOT, f)).join('\n'));
    else pass('layout', 'one width for every page, set in the shell; no page overrides it');
  }
}

/*
 * The rules this codebase already states, enforced instead of described.
 *
 * Every bug fixed in the sweep had its own correct rule written in a comment
 * two functions above it. "A tab you can never fill is a lie" was stated in
 * the function that renders the tabs, applied to Threads, and not applied to
 * Find in the same expression. A score of 0 was fixed in the editor with a
 * paragraph explaining why, and left wrong in Clipping. Prose does not stop
 * the sixth instance; a grep does.
 *
 * Only rules that are genuinely mechanical live here. Anything needing
 * judgement belongs in review, not in a regex that will one day be wrong.
 */
function checkConventions() {
  const pages = walk(path.join(ROOT, 'src/ui')).filter((f) => !f.endsWith('client.ts'));
  const client = fs.readFileSync(path.join(ROOT, 'src/ui/client.ts'), 'utf8');
  const bad = [];
  const rel = (f) => path.relative(ROOT, f);

  /* Comments are stripped first. Every fix in this codebase explains itself by
     quoting the code it replaced — "this was ${s.score ?? 0} in green" — and a
     check that flags the explanation punishes the documentation. */
  const decomment = (t) =>
    t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/<!--[\s\S]*?-->/g, '');

  for (const file of pages) {
    const src = decomment(fs.readFileSync(file, 'utf8'));

    /* Chrome's own player in a designed dark page — replaced three times
       before the last instance went. wirePlayer is the one player. */
    for (const m of src.matchAll(/<video\b[^>]*\bcontrols\b/g)) {
      bad.push(rel(file) + ': a <video> with native controls — use the player in client.ts');
    }

    /*
     * A PIXEL MAX in a card grid strands the leftover.
     *
     * This rule used to ban auto-fill and it was aimed at the wrong half. The
     * problem is the max: repeat(auto-fit, minmax(200px, 240px)) across a
     * 960px column fits three cards and leaves 208px dead on every row, which
     * is what "it looks weird having only 3 and then blank space" was. 1fr
     * shares the row out instead, and auto-fill keeps the track count stable
     * so two items do not balloon to half the page each.
     */
    for (const m of src.matchAll(/repeat\(\s*auto-(?:fit|fill)\s*,\s*minmax\([^)]*?,\s*\d+px\s*\)/g)) {
      bad.push(rel(file) + ': a grid capped in px leaves dead space at the end of every row — use 1fr');
    }

    /* "A zero is not a verdict, it is the absence of one." saveClips writes
       score 0 for anything unrated, and rendering it says the model looked
       and found nothing. */
    for (const m of src.matchAll(/score\s*\?\?\s*0/g)) {
      bad.push(rel(file) + ': score ?? 0 renders an unscored item as a verdict of zero');
    }

    /*
     * A SCORE ON SCREEN. Invariant 3.
     *
     *   "Reasons, not scores. No percentage reaches a user. Strong / Worth
     *    a look / Long shot, with the line that caused it."
     *
     * The editor rendered a bare 70 in a green badge on every judged block
     * for as long as blocks have had scores, with an invariant forbidding
     * it in CLAUDE.md the whole time. Prose does not stop the next one.
     *
     * Interpolating a score into markup is the mechanical shape of it:
     * `${b.score}` inside a template. Reading one to DECIDE something —
     * gradeForScore, a sort, a filter — is not, which is why this looks for
     * the interpolation and not the word.
     */
    /*
     * THE EXPRESSION ITSELF MUST BE THE SCORE, not merely contain one.
     *
     * The first version matched any interpolation with "score" in it and
     * flagged `${b.score != null ? ... : "none"}` — a score deciding a
     * border, which is reading it rather than printing it. gradeForScore
     * and a sort would have gone the same way. So this is a bare member
     * expression: `${b.score}`, `${s?.score}`, `${m.score ?? 0}`. Anything
     * with a call, a comparison or a ternary in it is a decision.
     */
    for (const m of src.matchAll(/\$\{\s*[A-Za-z_$][\w$]*(?:\??\.[A-Za-z_$][\w$]*)*\.score\s*(?:\?\?\s*\d+\s*)?\}/g)) {
      bad.push(
        rel(file) + ': ' + m[0] + ' puts a score on screen — invariant 3 wants Strong / Worth a look / Long shot',
      );
    }

    /* A control that is disabled in the markup itself can never become
       enabled — it is a promise the product cannot keep. Disabled by a
       condition is fine; that is a control with a reason. */
    for (const m of src.matchAll(/<(?:button|input|select|textarea)\b[^>]*?\sdisabled(?=[\s>])/g)) {
      const before = src.slice(Math.max(0, m.index - 200), m.index + m[0].length);
      if (!/\$\{|\?/.test(before.slice(-120))) {
        bad.push(rel(file) + ': a control hardcoded disabled — make it conditional or leave it out');
      }
    }
  }

  if (bad.length) fail('conventions', 'A rule this codebase already states, broken again.', [...new Set(bad)].join('\n'));
  else pass('conventions', 'no native players, empty grid tracks, scores on screen or permanently disabled controls');
}

/*
 * THE RECURRING BUG, as a check.
 *
 * Not a broken feature — a feature that exists on the server, had a UI built
 * for it once, and is no longer connected to it. Ten of them this session:
 * the recorder twice, renderFootage, the AI controls, the clip picker,
 * buildSummary, the passes log, /api/begin with an existing source.
 *
 * Two directions, because the failure has two shapes.
 */
function checkReachable() {
  const index = fs.readFileSync(path.join(ROOT, 'src/index.ts'), 'utf8');
  const client = fs.readFileSync(path.join(ROOT, 'src/ui/client.ts'), 'utf8');
  const pages = walk(path.join(ROOT, 'src/ui'))
    .map((f) => fs.readFileSync(f, 'utf8'))
    .join('\n');
  const server = walk(path.join(ROOT, 'src'))
    .filter((f) => !f.includes('/ui/'))
    .map((f) => fs.readFileSync(f, 'utf8'))
    .join('\n');
  const problems = [];

  /*
   * 1. AN API ROUTE NOTHING CAN REACH.
   *
   * THE HAYSTACK DOES NOT INCLUDE src/index.ts, which is where the routes are
   * DECLARED. `server` is everything under src/ outside ui/, index.ts among
   * it, so until this line every route matched its own `app.get("…")` and the
   * rule had never once fired. The MAKE cards it is credited with catching
   * were caught by the query-parameter rule below, which is a different
   * check. Three Scout routes were added with nothing calling any of them and
   * it passed.
   *
   * WHAT THIS RULE CANNOT SEE. The haystack is file TEXT, so a path literal
   * sitting in a function nobody calls satisfies it — delete a button's call
   * site but leave the function that renders it, and the route still reads as
   * reachable. That is the `wired` rule's shape of problem, and `wired` only
   * sees exports. Said out loud rather than implied away, because a check
   * that is believed to guarantee more than it does is how this one went a
   * year without firing.
   *
   * MATCHED ON THE LAST LITERAL SEGMENT, not the whole path, because the
   * client builds these by concatenation — `"/api/" + kind + "/" + id +
   * "/restore"` — so no pattern over the whole route can match a real call.
   * The tail is weak on its own and strong enough once the declarations are
   * out of the haystack, which is what this rule was always supposed to be.
   */
  const ROUTE = /app\.(?:get|post|put|delete)\("(\/api\/[^"]+)"/g;
  /*
   * Called by something that is not this codebase: an uptime check, a
   * platform probe, a browser's own <img src>. Each is listed rather than
   * pattern-matched, because an exemption that can be earned by accident is
   * the hole this rule just spent a week having.
   */
  const CALLED_FROM_OUTSIDE = new Set([
    '/api/health',
    '/api/sources/:id/poster',
  ]);
  /*
   * Reached by a caller that builds the LAST segment, so the tail never
   * appears as a literal: `fetch("/api/billing/" + mode)`. Each carries the
   * literal that must be present, so the exemption still checks something —
   * delete the caller and `/api/billing/` goes with it and the rule fires.
   */
  const BUILT_BY_CONCATENATION = {
    '/api/billing/portal': '/api/billing/',
    '/api/billing/checkout': '/api/billing/',
  };
  /*
   * ROUTES THAT SHIPPED WITH NO CALLER, found on 18 Oct 2026 the moment this
   * rule was fixed and could fire for the first time. Both are from flows the
   * plan flow replaced. They are listed rather than silently exempted so they
   * stay visible on every run, and the rule still fails for anything NEW —
   * which is the whole point of writing them down instead of widening the
   * check. Wire them or take them out; a list like this earns its keep only
   * by getting shorter.
   */
  /*
   * EMPTY, AND IT IS MEANT TO STAY THAT WAY.
   *
   * It held /api/projects/:id/outline and /api/projects/:id/reactions, both
   * surfaced on 21 Oct 2026 when this rule stopped accepting a comment as a
   * caller. Neither was ever reachable, and both were deleted on 28 Oct: they
   * were second doors to work `begin()` already dispatches from the composer,
   * so the capabilities stayed and the routes went.
   *
   * A list like this earns its keep only by getting shorter. Adding to it is
   * how a route nothing asks for becomes permanent furniture, so an entry
   * needs a reason written beside it saying what will make it reachable.
   */
  const KNOWN_DEAD = [];
  const callers = server
    .split('\n')
    .filter((line) => !/app\.(?:get|post|put|delete)\("\/api\//.test(line))
    .join('\n');
  /*
   * AN IMPORT PATH IS NOT A CALLER.
   *
   * The tail test below asks whether '/<last segment>' appears anywhere, and a
   * relative module specifier contains exactly that: `/api/projects/:id/cuesheet`
   * was satisfied by `from "./cuesheet.ts"` in the same file that declared the
   * route. So a route implemented in a module named after it reached this check
   * already reachable, and the one thing it had to notice — a route nothing
   * asks for — it could not notice at all. The sibling bug in this same rule
   * (a haystack that included the file being checked) is in CLAUDE.md under
   * "Things that bite"; this is the same mistake one layer down.
   *
   * Module paths are stripped rather than the whole import line, so an import
   * that happens to sit beside a real fetch is not thrown away with it.
   */
  const MODULE_PATH = /\bfrom\s+["'][.~/]|^\s*import\s+["'][.~/]/;
  /*
   * NOR IS A COMMENT A CALLER, and this is the half that had real teeth.
   *
   * `server` is every file under src/, so the haystack contained the prose of
   * the whole codebase. Any comment mentioning a path — "see src/cuesheet.ts",
   * "src/reactions.ts does this" — contains '/<tail>' and marked that route
   * reachable. A route was therefore reachable if anyone had ever written its
   * module name down, which is nearly the opposite of what this rule claims.
   *
   * Line comments are only stripped where '//' does not follow a colon, quote
   * or backslash, so a URL in a real fetch survives.
   */
  const stripComments = (src) =>
    src
      .replace(/\/\*[\s\S]*?\*\//g, ' ')
      .split('\n')
      .map((line) => line.replace(/(^|[^:"'`\\])\/\/.*$/, '$1'))
      .join('\n');
  const asksForThings = (src) =>
    stripComments(src)
      .split('\n')
      .filter((line) => !MODULE_PATH.test(line))
      .join('\n');
  /*
   * A SCRIPT IN THIS REPO IS A CALLER.
   *
   * The rule asks whether anything can reach a route. scripts/ is how the
   * owner reaches several — the eval runner scores models through
   * /api/eval/score, and there is no screen for that and should not be. A
   * route called only by a script is reachable by the person who runs it,
   * which is the question being asked; counting it as dead would push
   * somebody to build a page nobody wants so a check goes green.
   *
   * It does not weaken the rule for the routes it was written for: a UI
   * route still needs a caller, and if the only caller is a script then a
   * script is genuinely what reaches it.
   */
  const runners = walkAny(path.join(ROOT, 'scripts'), [])
    .filter((f) => /\.(c?js|ts)$/.test(f))
    /*
     * NOT THIS FILE. It holds KNOWN_DEAD, which is a list of route literals —
     * so including it made the gate's own record of dead routes mark them
     * alive, and the "still unreachable and known" line vanished on the first
     * run. CLAUDE.md has the general form under "Things that bite": a
     * fidelity rule whose haystack includes the file it is checking is a rule
     * that matches its own declarations. Third time this session.
     */
    .filter((f) => !f.endsWith('check-fidelity.cjs'))
    .map((f) => fs.readFileSync(f, 'utf8'))
    .join('\n');

  const haystack =
    asksForThings(client) + '\n' + asksForThings(pages) + '\n' + asksForThings(callers) + '\n' + asksForThings(runners);

  const deadStill = [];
  for (const m of index.matchAll(ROUTE)) {
    const route = m[1];
    if (CALLED_FROM_OUTSIDE.has(route)) continue;

    const literal = BUILT_BY_CONCATENATION[route];
    if (literal) {
      if (!haystack.includes(literal)) {
        problems.push('route ' + route + ' — its caller built "' + literal + '" and that is gone now');
      }
      continue;
    }

    const parts = route.split('/').filter((seg) => seg && !seg.startsWith(':') && seg !== '*' && seg !== 'api');
    if (!parts.length) continue;
    const tail = parts[parts.length - 1];
    if (haystack.includes('/' + tail)) continue;

    if (KNOWN_DEAD.includes(route)) {
      deadStill.push(route);
      continue;
    }
    problems.push('route ' + route + ' — nothing anywhere asks for it');
  }
  /* Named on every run, so the list cannot quietly become furniture. */
  if (deadStill.length) {
    console.log('  … ' + deadStill.length + ' route(s) still unreachable and known: ' + deadStill.join(', '));
  }

  /* 2. A table written and never read. This is the passes log exactly: every
        pass has written a row since the feature shipped, its own comment says
        "shown as the Passes log", and the only other statement about it in
        the codebase was a DELETE. */
  /* READ WHAT ACTUALLY RUNS. This read migrations/0006_v2_core.sql, which
     src/schema.ts's own header calls "a checked-in mirror ... kept for
     readability; THESE are what actually run". Nine Scout tables added to
     schema.ts were therefore invisible to this rule, and so would any table
     added the way every table in this repo is added. */
  const schema = walk(path.join(ROOT, 'src')).map((f) => fs.readFileSync(f, 'utf8')).join('\n');
  const all = fs.readFileSync(path.join(ROOT, 'src/index.ts'), 'utf8') + '\n' + server + '\n' + pages;
  for (const m of schema.matchAll(/CREATE TABLE IF NOT EXISTS (\w+)/g)) {
    const table = m[1];
    const written = new RegExp('(INSERT INTO|UPDATE)\\s+' + table + '\\b', 'i').test(all);
    /* A JOIN reads a table as surely as a FROM: scout_attributions is read only by the dispute file's LEFT JOIN, and was called unread the day something first wrote it. */
    const read = new RegExp('(?:FROM|JOIN)\\s+' + table + '\\b', 'i').test(all.replace(new RegExp('DELETE FROM\\s+' + table + '\\b', 'gi'), ''));
    if (written && !read) problems.push('table ' + table + ' — written, and nothing ever reads it back');
  }

  /*
   * A LINK TO A QUERY NOBODY READS IS A DEAD CONTROL.
   *
   * Six MAKE cards shipped as <a href="/?make=cut">. The server never reads
   * `make`, so pressing one reloaded the page unchanged — and every other
   * check passed it: the strings were real, the colours were tokens, and
   * `wiring` only looks at classes the client binds, which a plain link has
   * no business having. A control that looks like it does something and does
   * nothing is the exact failure this file exists for, and it walked straight
   * through.
   *
   * So: every query parameter a page LINKS to must be one the server asks
   * for. Cheap, total, and it cannot be satisfied by anything but wiring the
   * parameter up or taking the link out.
   */
  const asked = new Set([...all.matchAll(/\.query\(\s*["'`](\w+)["'`]/g)].map((m) => m[1]));
  const linked = new Map();
  for (const m of pages.matchAll(/href="[^"]*\?([^"]+)"/g)) {
    for (const pair of m[1].split('&')) {
      const key = pair.split('=')[0].replace(/^\$\{[^}]*\}/, '').trim();
      /* Skip an interpolated key — it is computed and cannot be read here. */
      if (/^\w+$/.test(key) && !asked.has(key)) linked.set(key, m[0].slice(0, 60));
    }
  }
  for (const [key, where] of linked) {
    problems.push('link ?' + key + '= — nothing on the server reads it (' + where + '…)');
  }

  /*
   * NOTHING FETCHES VIDEO FROM A PLATFORM THAT FORBIDS IT.
   *
   * Invariant 9, and Scout v0's first acceptance test: "No code path fetches
   * audiovisual content from YouTube or Twitch (a test greps for media-fetch
   * calls on those adapters)."
   *
   * WRITTEN BEFORE THE ADAPTERS, which is the whole point. The rule is easy
   * to hold while nobody has tried, and the moment somebody is three hours
   * into a YouTube adapter and wants one video file for one test, it is a
   * judgement call made alone at the wrong time. A check that already exists
   * is not a judgement call. It also outlives whoever writes the adapter,
   * which a comment does not.
   *
   * It looks for a FETCH whose URL names one of those hosts' media. Searching
   * for the host alone would fire on every honest thing Scout does — storing
   * an id, writing a watch link, reading an RSS feed — and a check that fires
   * on correct code gets switched off.
   */
  const MEDIA_HOSTS = [
    'googlevideo\\.com',
    'ytimg\\.com/vi/[^"\']*\\.mp4',
    'youtube\\.com/get_video',
    'youtube\\.com/watch\\?[^"\']*&?format=',
    'ttvnw\\.net',
    'twitch\\.tv/[^"\']*\\.m3u8',
    'cloudfront\\.net/[^"\']*twitch',
    'yt-dlp',
    'youtube-dl',
    'ytdl',
  ];
  const MEDIA = new RegExp('(' + MEDIA_HOSTS.join('|') + ')', 'i');
  for (const f of walk(path.join(ROOT, 'src'))) {
    const src = fs.readFileSync(f, 'utf8');
    /* Comments are where the rule gets EXPLAINED, so they are stripped — a
       paragraph naming yt-dlp to say we do not use it must not trip it. The
       line is blanked rather than removed so the number still points at the
       right line of the real file. */
    const code = src
      .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
      .replace(/^(\s*)\/\/.*$/gm, '$1');
    code.split('\n').forEach((line, i) => {
      if (MEDIA.test(line) && /fetch\(|axios|request\(|exec|spawn/.test(line)) {
        problems.push(
          path.relative(ROOT, f) + ':' + (i + 1) +
            ' — fetches audiovisual content from a platform that forbids it (invariant 9): ' +
            line.trim().slice(0, 70),
        );
      }
    });
  }

  if (problems.length) {
    fail(
      'reachable',
      'Something on the server has no way to reach a person, or reaches somewhere it may not. Wire it up, take it out, or stop fetching it.',
      problems.join('\n'),
    );
  } else {
    pass('reachable', 'every API route is asked for, every table written is read back, every linked query is read, nothing downloads footage it may not');
  }
}

/* ── 10. Schema document ───────────────────────────────────────────────────
 *
 * THE SCHEMA DOCUMENT HAD NOT BEEN TRUE FOR A LONG TIME.
 *
 * src/schema.ts's header calls migrations/ "a checked-in mirror of the
 * statements below, kept for readability; THESE are what actually run". When
 * this check was written the mirror disagreed with the running schema about
 * twelve tables and had never heard of thirteen more — and the table rule in
 * checkReachable was reading it, so it had been reporting on a schema that
 * stopped existing some time in the summer.
 *
 * A wrong schema document is worse than no schema document: it is the thing
 * somebody reads to find out what a column means, at exactly the moment they
 * have decided not to read the code.
 *
 * So migrations/schema.sql is GENERATED — `npm run schema` — and this check
 * fails if it has fallen behind. The numbered files beside it stay as
 * history; nothing here is deleted, and nothing reads them.
 *
 * Compared on whitespace-flattened statement text, so indentation and line
 * breaks are free and a renamed column is not.
 */
function checkSchema() {
  /* Block comments are stripped before anything else: they are not schema,
     and one of them contains a semicolon ("presigned URLs; \"worker\" = …"),
     which split that table in half when the document was read statement by
     statement and reported it as drift. */
  const nocomment = (t) => t.replace(/\/\*[\s\S]*?\*\//g, ' ');
  const flat = (t) =>
    nocomment(t).replace(/\s+/g, ' ').replace(/\s*([(),])\s*/g, '$1').trim().toLowerCase();
  /* `(?:UNIQUE )?` on both sides, because without it a unique index is
     invisible to this check AND to scripts/schema-doc.cjs — blind in the
     same place on both sides, so the two agreed about a statement neither
     had seen. The first one in src/ is scout_missions_one_per_cut; it was
     written, generated nothing, and the gate stayed green. */
  const name = (t) => (t.match(/create (?:table|(?:unique )?index) if not exists (\w+)/i) || [])[1];

  const live = new Map();
  for (const f of walk(path.join(ROOT, 'src'))) {
    /*
     * EITHER QUOTE STYLE. The DDL in STATEMENTS is in backticks and the
     * entries in ADDED_INDEXES are in double quotes, because they are a
     * plain string array rather than a template — and this regex matched
     * only backticks, so the one index created after the ALTERs read as
     * "in the schema document and created by nothing". The check was right
     * to complain; it just could not see the creation.
     */
    const text = fs.readFileSync(f, 'utf8');
    /*
     * MATCHING DELIMITERS, via the backreference. Written first as
     * `[`"]...[`"]`, which let a statement open on a backtick and close on
     * the first double quote INSIDE it — so every multi-line DDL containing
     * a quoted default came back truncated and v2_users and rules read as
     * "the code and the document disagree about its shape". A widened
     * matcher that silently shortens what it matches is worse than the
     * narrow one it replaced.
     */
    const ddl = /([`"])(CREATE (?:TABLE|(?:UNIQUE )?INDEX) IF NOT EXISTS [\s\S]*?)\1/g;
    for (const m of text.matchAll(ddl)) {
      const n = name(m[2]);
      if (n) live.set(n, flat(m[2]));
    }
  }

  const doc = path.join(ROOT, 'migrations/schema.sql');
  const bad = [];
  if (!fs.existsSync(doc)) {
    bad.push('migrations/schema.sql is missing — run `npm run schema`');
  } else {
    const written = new Map();
    const sql = nocomment(fs.readFileSync(doc, 'utf8')).replace(/^\s*--.*$/gm, '');
    for (const stmt of sql.split(';')) {
      const n = name(stmt);
      if (n && !written.has(n)) written.set(n, flat(stmt));
    }
    for (const [n, stmt] of live) {
      if (!written.has(n)) bad.push(n + ' — runs, and the schema document has never heard of it');
      else if (written.get(n) !== stmt) bad.push(n + ' — the code and the schema document disagree about its shape');
    }
    /* And the other way: a table in the document that nothing creates is a
       table a reader will look for and not find. */
    for (const n of written.keys()) {
      if (!live.has(n)) bad.push(n + ' — in the schema document and created by nothing');
    }
  }

  /*
   * EVERY QUEUE CONSUMER HAS A DEAD-LETTER QUEUE.
   *
   * labs/OPERATIONS.md: "Queues delete on retry exhaustion unless a
   * dead-letter queue exists — that is exactly how '300 processed, 200
   * didn't' happens. Every consumer gets a DLQ." A consumer declared without
   * one throws away whatever it cannot process, and the job row goes on
   * saying "running" — invariant 7's silent partial failure, arriving through
   * a config file nobody thinks of as code.
   *
   * Read by regex rather than by parsing, for the reason
   * test/queue-retries.test.ts gives at length: this file contains a comment
   * opener inside a string ("globs": ["**\/*.woff2"]), so a comment stripper
   * swallows the rest of the file and a parser that handles it correctly is a
   * parser with its own bugs, in a check.
   *
   * A dead-letter queue is itself exempt, because a DLQ with a DLQ is turtles.
   * The rule is that the chain terminates, not that it never does.
   */
  const wranglerRaw = fs.readFileSync(path.join(ROOT, 'wrangler.jsonc'), 'utf8');
  const consumersBlock = wranglerRaw.match(/"consumers"\s*:\s*\[([\s\S]*?)\n\s*\]/);
  if (!consumersBlock) {
    bad.push('wrangler.jsonc declares no queue consumers — no job runs on the queue at all');
  } else {
    for (const m of consumersBlock[1].matchAll(/\{[^{}]*\}/g)) {
      const entry = m[0];
      const name = (entry.match(/"queue"\s*:\s*"([^"]+)"/) || [])[1];
      if (!name) {
        bad.push('a queue consumer in wrangler.jsonc names no queue');
        continue;
      }
      if (/-dlq$/.test(name)) continue;
      if (!/"dead_letter_queue"\s*:\s*"[^"]+"/.test(entry)) {
        bad.push(
          name + ' — a consumer with no dead_letter_queue: whatever it cannot process is deleted ' +
            'and the job row goes on saying "running"',
        );
      }
    }
  }

  /*
   * EVERY QUEUE NAMED IN wrangler.jsonc IS PROVISIONED BY THE DEPLOY.
   *
   * `wrangler deploy` fails outright on a queue that does not exist —
   * "Queue \"aldershot-jobs-dlq\" does not exist" — so adding a consumer to
   * that file is a deploy-breaking change unless the workflow creates it
   * first. That is exactly what happened the day the dead-letter queue
   * landed: the gate was green, the tests passed, and the next deploy died.
   *
   * D1 was already created-if-missing in deploy.yml and queues were not, so
   * nothing connected the two files. This is the connection.
   */
  /* COMMENTS STRIPPED FIRST. The comment explaining this rule names the
     dead-letter queue, so the rule was satisfied by its own explanation — a
     break that removed the queue from the provisioning list went uncaught. */
  const deploy = fs
    .readFileSync(path.join(ROOT, '.github/workflows/deploy.yml'), 'utf8')
    .replace(/^\s*#.*$/gm, '');
  const named = new Set();
  const wrangler = fs.readFileSync(path.join(ROOT, 'wrangler.jsonc'), 'utf8');
  for (const m of wrangler.matchAll(/"(?:queue|dead_letter_queue)"\s*:\s*"([^"]+)"/g)) named.add(m[1]);
  for (const q of named) {
    if (!deploy.includes(q)) {
      bad.push(
        q + ' — named in wrangler.jsonc and never created by .github/workflows/deploy.yml, ' +
          'so the next deploy fails on it',
      );
    }
  }

  if (bad.length) {
    fail('schema', 'The schema that runs and the schema a person reads have come apart. `npm run schema`.', bad.join('\n'));
  } else {
    pass('schema', live.size + ' tables and indexes mirrored in migrations/schema.sql; every queue has a dead-letter queue and a deploy that creates it');
  }
}

/**
 * CONTENT — the exemption from `strings` may only cover text the data wrote.
 *
 * `data-content` tells checkStrings to skip an element, because a transcript
 * line, a filename, a duration or a model's sentence cannot be in the
 * prototype and flagging it would make the rule unusable. It is an opt-out
 * from the strictest check in this file, and it spreads the way opt-outs do:
 * by being on the card somebody copies.
 *
 * MEASURED, NOT FEARED. It had reached 46 pieces of static copy — a quarter
 * of every marked element in src/ui. The Scout row was added to the front
 * door carrying it, and paraphrasing the row's heading to "Scout improves
 * your video" passed the gate green, which is the exact failure the strings
 * rule was written to make impossible. With the mark removed, 35 of the 46
 * were the prototype's own words all along and 11 needed sign-off.
 *
 * So: the mark is for INTERPOLATED text. An element whose text is a literal
 * is chrome, and chrome gets checked.
 */
/* The terminating `<` is a LOOKAHEAD for the same reason checkStrings makes
   it one: consuming it eats the next element's bracket, so the scan sees only
   every other element. */
const MARKED = /<([a-z]+)([^>]*\bdata-content\b[^>]*)>([^<>]*)(?=<)/g;

/**
 * Does this marked element's own text come from the source, rather than data?
 *
 * A wrapper whose children carry the text is fine — its own text node is
 * empty, and each child is checked on its own terms.
 */
const marksStatic = (text) =>
  text.trim().length >= 8 && !text.includes('${') && !text.includes('`');

function checkContent() {
  const rel = (f) => path.relative(ROOT, f);

  /*
   * ONE SCAN, used on the real files and on a fixture.
   *
   * The first version had a predicate with its own positive control beside a
   * loop that called it, and replacing the call with `continue` — so the rule
   * looked at 149 elements and decided nothing about any of them — left the
   * control green and the tally green and the gate passing. A control that
   * does not go through the same code as the real run proves nothing about
   * the real run.
   */
  const scan = (src, label) => {
    const out = [];
    let n = 0;
    for (const m of src.matchAll(MARKED)) {
      n += 1;
      if (!marksStatic(m[3])) continue;
      out.push(
        /* m.index, not m.start() — which is not a function, and which meant
           the first version of this rule crashed the gate the moment it
           found anything. It was written, run green, and only breaking it on
           purpose made it find something to report. */
        `${label}:${src.slice(0, m.index).split('\n').length} — data-content on static copy: ` +
          `"${m[3].trim().slice(0, 60)}"`,
      );
    }
    return { out, n };
  };

  /*
   * THE CONTROL: three marked elements whose verdicts are known. Static copy
   * is a finding; interpolated text is not; an empty wrapper is not.
   */
  const FIXTURE = '<div data-content style="x">A line of static copy here</div>' +
    '<span data-content>${esc(m.quote)}</span><span data-content></span>';
  const control = scan(FIXTURE, 'fixture');
  if (control.n !== 3 || control.out.length !== 1 || !control.out[0].includes('static copy here')) {
    fail(
      'content',
      'This rule cannot tell marked copy from marked data any more, so it is not checking anything.',
      `its own fixture gave ${control.n} element(s) and ${control.out.length} finding(s) — expected 3 and 1`,
    );
    return;
  }

  const bad = [];
  let seen = 0;
  for (const f of walk(path.join(ROOT, 'src/ui')).filter((x) => !x.endsWith('client.ts'))) {
    const { out, n } = scan(fs.readFileSync(f, 'utf8'), rel(f));
    bad.push(...out);
    seen += n;
  }

  if (bad.length) {
    fail(
      'content',
      'data-content exempts text from the strings rule. It is for text the data wrote; this is copy, and copy gets checked.',
      bad.join('\n'),
    );
  } else if (seen < 100) {
    /* src/ui carries about 150 of these. A matcher that found a handful
       found nothing, and would print the same green line as a clean run —
       which is how `reachable`'s route check never fired once. */
    fail('content', 'This rule found almost no marked elements, and src/ui has hundreds.', `matched ${seen} — the matcher is broken, not the code`);
  } else {
    pass('content', `${seen} data-content elements in src/ui, every one of them text the data wrote`);
  }
}

/**
 * A CAPABILITY THE PUBLIC PAGE SELLS MUST EXIST SOMEWHERE ELSE IN src/.
 *
 * `strings` compares the landing page against the DESIGN, so a feature the
 * design promises and the code has never had passes it twice over: the words
 * match, and nothing anywhere asks whether they are true. Two were shipping
 * when this rule was written, both in the pricing table and the FAQ —
 * "Review links and webhook handoff", and an answer explaining that every
 * finished piece POSTs to a webhook you set. The only webhook in the
 * codebase is Stripe's, inbound. "Recipes" — a saved rule set that starts
 * next week's video — is promised three times by the current design and
 * rules are project-scoped with no way to carry them anywhere.
 *
 * The test is deliberately crude, because a precise one is not possible: for
 * each noun below, if the landing page says it, something in src/ that is
 * NOT a signed-out page has to say it too. That catches a bullet point with
 * no implementation, which is the whole failure, and it says nothing about
 * whether the implementation is any good.
 *
 * The haystack excludes the pages being checked. A rule that reads the file
 * it is checking matches its own declarations — `reachable` did exactly that
 * and never fired once.
 */
function checkClaims() {
  /*
   * Capability nouns, not adjectives. Each one names a thing a stranger
   * would expect to be able to use after reading it, and each one is a word
   * the implementation would have to use somewhere if it existed.
   */
  const NOUNS = [
    /*
     * The noun as the page says it, and what counts as evidence it exists.
     *
     * The evidence defaults to the noun. It is spelled out where the word
     * alone is ambiguous: "webhook" passed this rule on its first run
     * because Stripe's INBOUND webhook uses it, while the thing being sold
     * is an outbound POST per finished piece, which would need somewhere to
     * keep the endpoint. A rule that green-lights a promise on an unrelated
     * use of the same word is the kind of check this repo keeps catching.
     */
    ['webhook', /webhook_url|webhook_endpoint|deliverWebhook/i],
    ['recipe'],
    ['review link'],
    /* The flag exists; nothing ever sets it. Evidence is a caller. */
    ['overnight queue', /overnight:\s*true/],
    ['storage add-on'],
    ['teleprompter'],
    /* 4K is genuinely plan-gated, which is what makes it a Studio line
       rather than a feature everybody already has. A bucket is not gated at
       all — it is implemented for every plan, so this rule passes it and the
       pricing table stops calling it a Studio feature. */
    ['4K render', /mp4_4k/],
    ['bucket you own', /presignFromBucket|importFromBucket/],
  ];

  /*
   * The signed-out page, and Settings — the other surface that tells
   * somebody what their money buys. Adding Settings here found the overnight
   * queue being sold to accounts that had already paid for it.
   */
  const PAGES = ['src/ui/pages/landing.ts', 'src/ui/pages/settings.ts'];
  /*
   * THE COPY, NOT THE COMMENTS.
   *
   * Explaining in a comment why a promise was REMOVED must not count as
   * making it: the first run of this rule reported webhooks, recipes and
   * storage add-ons against a page whose only remaining mention of all
   * three was the note saying they had been cut and why. Block comments,
   * HTML comments and //-lines go; a line with a URL in it stays, which is
   * why this does not just cut everything after a double slash.
   */
  const page = PAGES.map((f) => fs.readFileSync(path.join(ROOT, f), 'utf8'))
    .join('\n')
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .split('\n')
    .filter((l) => !/^\s*\/\//.test(l))
    .join('\n');

  /*
   * Everything in src/ EXCEPT the pages above, which is where an
   * implementation would have to live — and with the comments stripped,
   * because a note is not an implementation.
   *
   * "Overnight queue — it works while you sleep" passed this rule on its
   * first run, vouched for by src/ui/pages/editor-intake.ts explaining that
   * the overnight queue is NOT provisioned and that a button which looks
   * like it queues and does not is worse than no button. A comment saying a
   * thing does not exist is the worst possible evidence that it does.
   */
  const impl = walk(path.join(ROOT, 'src'))
    .filter((f) => !PAGES.some((p) => f.endsWith(p.replace('src/', ''))))
    .map((f) => fs.readFileSync(f, 'utf8'))
    .join('\n')
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .split('\n')
    .filter((l) => !/^\s*\/\//.test(l))
    .join('\n');

  const bad = [];
  let claimed = 0;
  for (const [noun, evidence] of NOUNS) {
    const re = new RegExp(noun.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&'), 'i');
    if (!re.test(page)) continue;
    claimed += 1;
    if (!(evidence || re).test(impl)) {
      bad.push(
        `"${noun}" is sold on the signed-out page and nothing else in src/ mentions it — ` +
          'either build it or stop promising it',
      );
    }
  }

  if (bad.length) {
    fail(
      'claims',
      'The public page sells something the product does not have. The design saying it too is not a defence.',
      bad.join('\n'),
    );
  } else {
    pass('claims', `${claimed} of ${NOUNS.length} capability nouns claimed publicly, every one of them implemented`);
  }
}

/**
 * NO DEVELOPMENT NOTE REACHES A BROWSER.
 *
 * src/ui keeps 66 HTML comments inside its template literals and they are
 * worth keeping: each one sits beside the markup it explains. They are also
 * shipped, and anyone can press view-source. The signed-out page carried
 * one saying its most prominent button used to be a div that did nothing
 * when clicked.
 *
 * src/ui/shell.ts exports noDevNotes for exactly this, and the only way it
 * can be relied on is if every document goes through it. So: every template
 * literal in src/ that opens a document has to be the argument to a
 * noDevNotes call. Five of them do; a sixth written next week would not,
 * and this is what says so.
 *
 * It checks the call rather than the output because the output needs a
 * running server, and this has to hold on a machine with none.
 */
function checkNotes() {
  const bad = [];
  let seen = 0;

  for (const f of walkAny(path.join(ROOT, 'src'), [])) {
    if (!f.endsWith('.ts')) continue;
    const src = fs.readFileSync(f, 'utf8');
    /* The backtick plus doctype is what opens a document, however the
       statement around it is written — a return, a const, an argument. */
    for (const m of src.matchAll(/`<!doctype html>/gi)) {
      seen += 1;
      const before = src.slice(Math.max(0, m.index - 40), m.index);
      if (!/noDevNotes\(\s*$/.test(before)) {
        bad.push(
          `${path.relative(ROOT, f)}:${src.slice(0, m.index).split('\n').length} — ` +
            'a document that does not go through noDevNotes, so its HTML comments ship',
        );
      }
    }
  }

  if (!seen) {
    fail('notes', 'This rule found no documents at all, and src/ renders five.', 'the matcher is broken, not the code');
    return;
  }
  if (bad.length) {
    fail('notes', 'An HTML comment in a template literal is a note to the next reader of the code, not to the public.', bad.join('\n'));
  } else {
    pass('notes', `${seen} documents rendered, every one of them stripped of development notes`);
  }
}

/**
 * THE COPY ON EVERY PAGE THAT NEEDS NO SERVER.
 *
 * `strings` crawls a running app, so it skips — correctly — on a machine
 * without one, and on that machine nothing checked copy at all. The landing
 * site is a pure function of four fields. It could always have been checked
 * here, and twice it was not: copy was written, pushed with "strings is left
 * to CI", and CI found four strings that a single local run would have.
 *
 * Same extraction, same haystack, same sign-off list as the crawl — they
 * share scanCopy. This rule covers four documents; `strings` still covers
 * the thirty-odd that need data behind them.
 */
function checkCopy() {
  const r = spawnSync('node', ['--experimental-strip-types', 'scripts/render-pages.mjs'], {
    cwd: ROOT,
    encoding: 'utf8',
    maxBuffer: 32 * 1024 * 1024,
  });
  if (r.status !== 0) {
    fail('copy', 'The pages that need no server could not be rendered at all.', (r.stderr || '').trim().split('\n').slice(0, 10).join('\n'));
    return;
  }

  let pages;
  try {
    pages = JSON.parse(r.stdout);
  } catch {
    fail('copy', 'scripts/render-pages.mjs printed something that is not the page list.', r.stdout.slice(0, 300));
    return;
  }
  if (!Array.isArray(pages) || pages.length < 3) {
    fail('copy', 'This rule found almost no pages, and four are serverless.', `read ${Array.isArray(pages) ? pages.length : 0}`);
    return;
  }

  /*
   * The renderer counts its own pages.
   *
   * This rule used to count `label:` in render-pages.mjs and compare — which
   * was wrong twice, because the fixtures in that file carry labels of their
   * own. scripts/render-pages.mjs declares an EXPECTED count and exits
   * non-zero when it does not match, so a page that was never added or one
   * that threw is a failure above, with its own message, rather than a
   * quietly shorter list here.
   */

  const seen = new Set();
  const suspect = [];
  for (const p of pages) scanCopy(p.html, p.label, seen, suspect);

  if (!seen.size) {
    fail('copy', 'No copy was extracted from any page, so this rule decided nothing.', 'the matcher is broken, not the pages');
    return;
  }
  if (suspect.length) {
    fail(
      'copy',
      'Copy on a signed-out page that is in none of the designs. Either a paraphrase (fix it) or new behaviour (flag it in SIGNED_OFF with the reason).',
      suspect.join('\n'),
    );
  } else {
    pass('copy', `${seen.size} strings across ${pages.length} serverless pages, every one of them a design's own`);
  }
}

/**
 * ONE CONSTRUCTION OF WHAT A RECEIPT CONTAINS.
 *
 * A published receipt has two readers — the page a stranger reads and the JSON
 * a machine reads — and the only reason the second one is safe is that it is
 * the SAME OBJECT as the first. `receiptsPage` decides what a receipt contains;
 * `publishedReceipt` is the only thing that calls it; both routes render what
 * that returns.
 *
 * The way this breaks is not somebody printing a score on a public page. It is
 * somebody adding a second builder for the machine reader — a slightly wider
 * SELECT, "since a machine can handle the raw rows" — and the two drifting
 * until the data says more than the page. That has a name in this repo: the
 * cut that is stored as an outcome instead of re-produced. Same mistake,
 * different table.
 *
 * So the rule is structural and blunt: exactly one call site, and both routes
 * hand the builder's own value out without reshaping it.
 */
function checkReceiptJson() {
  const src = walk(path.join(ROOT, 'src'))
    .map((f) => [f, fs.readFileSync(f, 'utf8')])
    /* Comments stripped, for the reason `claims` learned the hard way: a note
       describing a construction is not a construction. */
    .map(([f, t]) => [
      f,
      t
        .replace(/\/\*[\s\S]*?\*\//g, ' ')
        .split('\n')
        .filter((l) => !/^\s*\/\//.test(l))
        .join('\n'),
    ]);

  const bad = [];

  const builders = src.filter(([, t]) => /\breceiptsPage\s*\(/.test(t)).map(([f]) => path.relative(ROOT, f));
  if (builders.length !== 1 || !builders[0].endsWith('receipts.ts')) {
    bad.push(
      `receiptsPage() is called in ${builders.length} file(s) (${builders.join(', ') || 'none'}) — ` +
        'it must be called in src/receipts.ts and nowhere else, or two readers can be served ' +
        'two different ideas of what a receipt contains',
    );
  }

  const index = (src.find(([f]) => f.endsWith(path.join('src', 'index.ts'))) || [, ''])[1];

  /* Both routes, and both reading the one builder. */
  const json = index.match(/app\.get\("\/r\/:file\{[^"]*\}",[\s\S]*?\n\}\);/);
  const html = index.match(/app\.get\("\/r\/:token",[\s\S]*?\n\}\);/);
  if (!json) bad.push('no .json receipts route in src/index.ts — the machine-readable receipt is gone');
  if (!html) bad.push('no /r/:token receipts page route in src/index.ts');

  for (const [name, body] of [
    ['the .json route', json && json[0]],
    ['the page route', html && html[0]],
  ]) {
    if (!body) continue;
    if (!/\bpublishedReceipt\s*\(/.test(body)) {
      bad.push(`${name} does not call publishedReceipt — it is building a receipt of its own`);
    }
    /* It must hand that value out whole. A key from the receipt's own shape
       appearing inside the handler means it was taken apart and reassembled. */
    const reshaped = /\b(receipts|pictures|checked)\s*:/.exec(body);
    if (reshaped) {
      bad.push(
        `${name} mentions "${reshaped[1]}:" — it is reshaping the receipt instead of serving it, ` +
          'which is how the page and the data start to disagree',
      );
    }
  }

  if (bad.length) {
    fail(
      'receipt-json',
      'The receipt a machine reads and the receipt a person reads must be the same object.',
      bad.join('\n'),
    );
  } else {
    pass('receipt-json', 'one receipt builder, two renderings of it, neither reshaping the other');
  }
}

/**
 * EVERY PUBLISHED REFUSAL IS ENFORCED BY SOMETHING THAT RUNS.
 *
 * /.well-known/aldershot.json says what this product will not do. A list of
 * refusals nobody checks is marketing, and marketing in a document called
 * "refuses" is worse than silence: it claims a spine the product does not
 * have, to a reader who has no way to tell.
 *
 * So each refusal in src/refusals.ts names an anchor — a file and a string
 * that must appear in it — and that string has to be a FAILURE MESSAGE or a
 * TEST NAME. Both of those are code that runs. The haystack has its comments
 * stripped, because `claims` passed on its first run vouched for by a comment
 * explaining that the feature did not exist, and this rule would fail exactly
 * the same way: every invariant in this repository is described in prose
 * somewhere, so a rule that accepted prose would accept all ten and check none.
 *
 * It also refuses to be satisfied by src/refusals.ts itself. A rule whose
 * haystack includes the file it is checking matches its own declarations —
 * `reachable`'s route check did precisely that and never fired once.
 */
function checkRefusals() {
  const r = spawnSync('node', ['--experimental-strip-types', 'scripts/refusals.mjs'], {
    cwd: ROOT,
    encoding: 'utf8',
  });
  if (r.status !== 0) {
    return fail('refusals', 'The refusals could not be read at all.', (r.stderr || '').trim().split('\n').slice(0, 8).join('\n'));
  }

  let data;
  try {
    data = JSON.parse(r.stdout);
  } catch {
    return fail('refusals', 'scripts/refusals.mjs said something that is not JSON.', r.stdout.slice(-300));
  }

  const bad = [];
  const { refusals, document: doc } = data;

  if (!refusals.length) bad.push('there are no refusals at all — the document would be an empty boast');

  /* Comments out, and the declaring file out, for the two reasons above. */
  const strip = (t) =>
    t
      .replace(/\/\*[\s\S]*?\*\//g, ' ')
      .split('\n')
      .filter((l) => !/^\s*(\/\/|\*|#)/.test(l))
      .join('\n');

  const seen = new Set();
  for (const ref of refusals) {
    if (seen.has(ref.id)) bad.push(`two refusals share the id "${ref.id}"`);
    seen.add(ref.id);

    const { file, find } = ref.anchor || {};
    if (!file || !find) {
      bad.push(`"${ref.id}" names nothing that enforces it`);
      continue;
    }
    if (/^src[\\/]refusals\.ts$/.test(file)) {
      bad.push(`"${ref.id}" is vouched for by the file that declares it, which proves nothing`);
      continue;
    }

    const full = path.join(ROOT, file);
    if (!fs.existsSync(full)) {
      bad.push(`"${ref.id}" points at ${file}, which does not exist`);
      continue;
    }
    if (!strip(fs.readFileSync(full, 'utf8')).includes(find)) {
      bad.push(
        `"${ref.id}" claims ${file} enforces it, and that file has no such code — ` +
          `looked for ${JSON.stringify(find.slice(0, 60))}. A comment describing the rule does not count.`,
      );
    }

    /* The published line must actually be about the refusal: a sentence that
       says what the product DOES is a feature, not a refusal. */
    if (!/\bnever\b|\bno\b|\bnot\b|\bnothing\b|\brefus/i.test(ref.says)) {
      bad.push(`"${ref.id}" does not read as a refusal: ${JSON.stringify(ref.says.slice(0, 60))}`);
    }
  }

  /* And the anchors must not reach the reader. They are paths inside a
     private repository: no use to anyone outside, and structure given away
     for nothing. */
  if (JSON.stringify(doc).includes('anchor')) {
    bad.push('the published document carries the internal anchors — those are not for readers');
  }

  if (bad.length) {
    fail('refusals', 'The product publishes a refusal that nothing enforces.', bad.join('\n'));
  } else {
    pass(
      'refusals',
      `${refusals.length} published refusals, every one of them enforced by a check or a test that runs`,
    );
  }
}

/**
 * NO WRITER IS HANDED A COSTUME.
 *
 * Invariant 10: "the genre word never reaches the writer; the user's own words
 * win where they exist." Decision 15 gives the reason in six words — "a genre
 * word is a costume; the model performs it" — and labs/FORMATS.md specifies
 * the enforcement as "a deterministic lint, not a model".
 *
 * It was enforced by nothing, and broken by us rather than by any user:
 * src/plan.ts opened with "You are planning a video essay" and src/essay.ts
 * with "You are outlining a video essay", so the first sentence the writer
 * read was the costume. A user's topic went in verbatim underneath it.
 *
 * This reads the body of every `systemPrompt` in src/ and fails on a costume
 * in any of them. src/intent.ts is exempt and that exemption is doc 05's, not
 * mine: "an intent parse decides the flow; it is the only place a genre word
 * is read." src/register.ts is exempt because it declares the list — a rule
 * whose haystack includes its own declarations is the mistake `reachable`
 * made and never fired once.
 */
function checkRegister() {
  const r = spawnSync('node', ['--experimental-strip-types', '-e',
    'import("./src/register.ts").then(m => console.log(JSON.stringify(m.COSTUMES)))'],
    { cwd: ROOT, encoding: 'utf8' });
  if (r.status !== 0) {
    return fail('register', 'The costume list could not be read.', (r.stderr || '').trim().split('\n').slice(0, 6).join('\n'));
  }
  const costumes = JSON.parse(r.stdout.trim().split('\n').pop());

  /* Longest first, so "video essay" is reported rather than "essay". */
  const ordered = [...costumes].sort((a, b) => b.length - a.length);
  const EXEMPT = ['src/intent.ts', 'src/register.ts'];

  const bad = [];
  let checked = 0;
  for (const file of walk(path.join(ROOT, 'src'))) {
    const rel = path.relative(ROOT, file);
    if (EXEMPT.includes(rel)) continue;

    const text = fs.readFileSync(file, 'utf8');
    /*
     * THE WRITER IS THE `direct` CAPABILITY, and this product already says so.
     *
     * Checking every systemPrompt was too wide: Scout's expand and reduce say
     * "compilation" because `scout_ledger.is_compilation_only` is a fact about
     * somebody else's video, not a costume for a writer, and the judge and the
     * classifier are not writing anything either. Invariant 10 names the
     * writer, and resolveFor("direct") is who that is — angles, essay, plan,
     * reactions, revise.
     */
    if (!/resolveFor\(\s*["']direct["']/.test(text)) continue;

    /* Comments stripped: a comment explaining that a genre word must not
       appear here is not a genre word appearing here, and the comments added
       alongside this rule say exactly that. */
    const clean = (t) =>
      t
        .replace(/\/\*[\s\S]*?\*\//g, ' ')
        .split('\n')
        .filter((l) => !/^\s*\/\//.test(l))
        .join('\n');

    /*
     * BOTH TURNS, not just the system prompt.
     *
     * src/essay.ts said "Outline the essay: ${topic}" in the USER message
     * while its system prompt was clean, so a rule reading only systemPrompt
     * would have passed it. The costume does not care which role wears it.
     */
    const parts = [];
    const from = text.indexOf('function systemPrompt');
    if (from >= 0) parts.push(text.slice(from, text.indexOf('\n}\n', from) + 1));
    for (const m of text.matchAll(/content:\s*(`[^`]*`|"[^"]*")/g)) parts.push(m[1]);
    if (!parts.length) continue;

    const body = clean(parts.join('\n'));
    checked += 1;

    for (const costume of ordered) {
      /* Word boundaries, so "docuseries" is not found inside another word and
         "commentary" in "commentaries" still is. */
      const re = new RegExp(`\\b${costume.replace(/[.*+?^${}()|[\\]\\\\]/g, '\\\\$&')}\\b`, 'i');
      const hit = re.exec(body);
      if (hit) {
        bad.push(
          `${rel}: a writing prompt says "${hit[0]}" — invariant 10, and decision 15: ` +
            'a genre word is a costume and the model performs it. Say what the video has to DO.',
        );
        break;
      }
    }
  }

  if (!checked) {
    bad.push('nothing in src/ resolves the direct capability, so this rule checked no writer at all');
  }

  if (bad.length) fail('register', 'A writing prompt names a genre.', bad.join('\n'));
  else pass('register', `${checked} writing prompts, none of them naming a genre`);
}

/*
 * ── Invariant 2, read off the schemas ──────────────────────────────────────
 *
 * "The model never outputs a timestamp. It directs; a deterministic solver
 * places." Everything else in this product leans on it: a cut is re-derived
 * from rules and moments, timestamps derive from word ids, and an export can
 * carry a receipt — all of which assume the model never got to place
 * anything.
 *
 * It was enforced by prose. Two schemas declare a time field —
 * src/score.ts and src/reactions.ts, both `start_ms`/`end_ms` — and what
 * actually holds them is `groundClips`, which drops a range the transcript
 * does not contain and snaps the rest to segment edges. reactions.ts says so
 * only in its PROMPT: "start_ms and end_ms MUST come from the ranges shown.
 * Never invent a timecode." A prompt is a request. Delete the groundClips
 * call and every test in the repo still passed.
 *
 * So the rule is the pair, not the field: a model schema may declare a
 * time-shaped property only in a file that grounds what comes back. The
 * field is where the model answers; grounding is where the answer stops
 * being believed.
 *
 * WHY A WORD ID IS NOT A TIME, and passes. scout-scan's `first_word_id` is
 * positional and deliberate — "it decides WHICH, never WHEN"
 * (src/scout-verify.ts) — and the number is thrown away outright if it falls
 * outside the window we sent. Word ids are the sanctioned currency of
 * invariant 2 rather than a hole in it, so this names them and counts them
 * instead of failing them: a positional field nobody has noticed is the
 * thing to avoid, not a positional field with a reason.
 */
const TIME_WORDS = new Set([
  'ms', 's', 'sec', 'secs', 'second', 'seconds',
  'time', 'times', 'timestamp', 'timestamps', 'timecode', 'timecodes', 'tc',
  'start', 'end', 'begin', 'at', 'dur', 'duration',
  'offset', 'span', 'position', 'clock', 'when', 'cue',
]);
/** Positional but not temporal — reported, never failed. See above. */
const PLACE_WORDS = new Set(['word', 'words']);
/** The deterministic solver. A schema with a time field needs one of these. */
const GROUNDS = /\bground(?:Clips|Traced)\s*\(/;
/* JSON Schema's own keywords, which are not property names. */
const JSON_SCHEMA_KEYS = new Set([
  'type', 'properties', 'items', 'required', 'enum', 'description', 'format',
  'additionalProperties', 'minimum', 'maximum', 'minItems', 'maxItems',
  'anyOf', 'oneOf', 'allOf', 'const', 'default', 'nullable', 'pattern',
  'json_schema', 'schema', 'name', 'strict',
]);

/** foo_barBaz → ['foo', 'bar', 'baz'] */
function wordsOf(key) {
  return key
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

function checkTimes() {
  const bad = [];
  const place = [];
  let schemas = 0;
  let grounded = 0;

  for (const file of walk(path.join(ROOT, 'src'))) {
    const rel = path.relative(ROOT, file);
    const text = fs.readFileSync(file, 'utf8');

    /*
     * THE SCHEMA REGION, not the file.
     *
     * Reading the whole file would flag `clip.start_ms` on the grounded
     * object, which is our own number and the correct thing to use. The
     * claim is about what the MODEL may answer with, so the haystack is the
     * declaration it answers into.
     *
     * Any const whose name ends in SCHEMA, to the `} as const;` that closes
     * it. All thirteen are plain `const SCHEMA`, and a second one in the
     * same file, or one called ANGLE_SCHEMA, is read the same way — a rule
     * that reads only the name in use today passes the next file silently.
     * The count is checked against the call sites regardless.
     */
    const regions = [];
    for (const m of text.matchAll(/const ([A-Za-z_$][\w$]*)\s*=\s*\{/g)) {
      if (!/schema$/i.test(m[1])) continue;
      const to = text.indexOf('} as const;', m.index);
      if (to < 0) {
        bad.push(rel + ': ' + m[1] + ' has no `} as const;` — this rule could not read it, so it checked nothing');
        continue;
      }
      regions.push(text.slice(m.index, to));
    }
    if (!regions.length) continue;
    schemas += regions.length;
    const grounds = GROUNDS.test(text);
    if (grounds) grounded += 1;

    for (const region of regions) {
      /*
       * BOTH WAYS A PROPERTY IS NAMED. `start_ms: { type: "number" }` is the
       * declaration; `required: ["start_ms", "end_ms"]` names the same
       * property as a string, and a schema written on one line has only the
       * first. Neither anchor to the start of a line, because a one-line
       * schema was the first thing this rule was broken with and it passed.
       */
      const keys = [...region.matchAll(/([A-Za-z_$][\w$]*)\s*:\s*\{/g)].map((m) => m[1]);
      for (const req of region.matchAll(/required:\s*\[([^\]]*)\]/g)) {
        for (const q of req[1].matchAll(/["']([^"']+)["']/g)) keys.push(q[1]);
      }

      for (const key of keys) {
        if (JSON_SCHEMA_KEYS.has(key)) continue;
        const words = wordsOf(key);
        if (words.some((w) => TIME_WORDS.has(w))) {
          if (!grounds) {
            bad.push(
              rel + ': the model may answer with `' + key + '` and nothing here grounds it — invariant 2, ' +
                'and a prompt asking it not to invent a timecode is a request. ' +
                'Either take the field out of the schema (see src/scout-reduce.ts: short ids out, short ids back) ' +
                'or pass what comes back through groundClips.',
            );
          }
          continue;
        }
        if (words.some((w) => PLACE_WORDS.has(w)) && !place.includes(rel + ': ' + key)) {
          place.push(rel + ': ' + key);
        }
      }
    }
  }

  /*
   * THE COUNT IS PART OF THE CLAIM. A rule that silently reads nine of
   * fourteen schemas reports green about the five it never opened, which is
   * the `reachable` mistake in a different coat. Every response_format call
   * site in src/ has to be a schema this rule read.
   */
  const sites = [];
  for (const file of walk(path.join(ROOT, 'src'))) {
    /* Comments stripped: src/models.ts documents the capability in prose
       ("Supports `response_format: { type: \"json_schema\" }`") and declares
       no schema, and a rule that reads prose as a call site is the `reachable`
       mistake again. */
    const text = fs
      .readFileSync(file, 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, ' ')
      .split('\n')
      .filter((l) => !/^\s*\/\//.test(l))
      .join('\n');
    /*
     * A CALL SITE IS NOT ONLY A `response_format`. src/judge.ts and
     * src/classify.ts hand their schema to callReason/callRouted, which
     * writes the response_format one layer down — so renaming judge.ts's
     * const made the rule read twelve schemas instead of thirteen and print
     * a green tick about it. That is the `reachable` failure exactly, and
     * this is the line that stops it.
     */
    const asks =
      /response_format:\s*\{\s*type:\s*["']json_schema["']/.test(text) ||
      /\bcall(?:Reason|Routed)\s*\(/.test(text) ||
      /\bcall\.schema\b/.test(text);
    const declares = [...text.matchAll(/const ([A-Za-z_$][\w$]*)\s*=\s*\{/g)].some((m) => /schema$/i.test(m[1]));
    if (asks && !declares) {
      sites.push(path.relative(ROOT, file));
    }
  }
  /* src/llm.ts and src/breaker.ts pass a caller's schema through and declare
     none of their own; they are the transport, not a schema. */
  const TRANSPORT = ['src/llm.ts', 'src/breaker.ts'];
  for (const s of sites) {
    if (!TRANSPORT.includes(s)) {
      bad.push(s + ': asks a model for structured output and declares no `const SCHEMA` this rule can read');
    }
  }

  if (!schemas) {
    bad.push('no model schema was found in src/ at all, so this rule checked nothing');
  }

  if (bad.length) fail('times', 'A model can answer with a time.', bad.join('\n'));
  else {
    pass(
      'times',
      schemas + ' model schemas, ' + grounded + ' of them grounded' +
        (place.length ? ' — positional, by word id and bounded: ' + place.join(', ') : ''),
    );
  }
}

/*
 * ── A personal address in a public repository ──────────────────────────────
 *
 * This repository went public on 15 Nov 2026 to get out of an Actions minutes
 * limit, which is a sound trade and changes what a committed string costs.
 * The owner's own address was a literal in src/user.ts, in eight test
 * fixtures and in two documents — harmless while only collaborators could
 * read it, and a personal address published in plain text at the top of a
 * file afterwards. Plain text at HEAD is exactly what an address harvester
 * reads; it does not brute-force anything.
 *
 * Removing it from HEAD does NOT un-publish it — it is in the commit history
 * for good, and anyone who has cloned has it. What this stops is the next
 * one, which is the only part still available to us.
 *
 * THE RULE IS NARROW ON PURPOSE. Not "no email addresses": this repo is full
 * of them and should be. `someone@example.com` is a fixture, `me@x.com` is
 * shorthand in a test, `podcast@darknetdiaries.com` and `help@prx.org` are
 * contact addresses those organisations publish themselves and are Scout
 * research material. What none of them is, is somebody's personal mailbox at
 * a consumer mail provider — and that is the whole list below. A rule wide
 * enough to catch every address would have been switched off within a week.
 */
const CONSUMER_MAIL = [
  'gmail.com', 'googlemail.com', 'outlook.com', 'hotmail.com', 'hotmail.co.uk',
  'live.com', 'msn.com', 'yahoo.com', 'yahoo.co.uk', 'ymail.com',
  'icloud.com', 'me.com', 'mac.com', 'aol.com',
  'proton.me', 'protonmail.com', 'pm.me', 'gmx.com', 'gmx.de', 'yandex.ru',
  'zoho.com', 'fastmail.com', 'mail.com', 'inbox.com', 'hey.com',
];

function checkAddresses() {
  const bad = [];
  let scanned = 0;

  /*
   * EVERY TRACKED TEXT FILE, not only src/. The address was in two documents
   * and six test fixtures as well, and a rule that reads one directory would
   * have reported green about the other nine occurrences.
   *
   * This file declares the provider list, so it excludes itself — a rule
   * whose haystack includes its own declarations is the mistake `reachable`
   * made and never once fired.
   */
  const dirs = ['src', 'test', 'docs', 'scripts', 'container', 'migrations', '.github'];
  const SELF = path.relative(ROOT, __filename);

  for (const dir of dirs) {
    const full = path.join(ROOT, dir);
    if (!fs.existsSync(full)) continue;
    for (const file of walkText(full)) {
      const rel = path.relative(ROOT, file);
      if (rel === SELF) continue;
      scanned += 1;
      const text = fs.readFileSync(file, 'utf8');
      for (const m of text.matchAll(/[A-Za-z0-9._%+-]+@([A-Za-z0-9.-]+\.[A-Za-z]{2,})/g)) {
        const domain = m[1].toLowerCase();
        if (!CONSUMER_MAIL.includes(domain)) continue;
        const line = text.slice(0, m.index).split('\n').length;
        bad.push(
          `${rel}:${line}: ${m[0]} — a personal mailbox, committed to a public repository. ` +
            'Addresses that identify a person belong in a secret (see OWNER_EMAIL in src/env.ts) ' +
            'or in a fixture at example.com.',
        );
      }
    }
  }

  /* Also the two root documents a stranger reads first. */
  for (const name of ['README.md', 'CLAUDE.md', 'wrangler.jsonc', 'package.json']) {
    const full = path.join(ROOT, name);
    if (!fs.existsSync(full)) continue;
    scanned += 1;
    const text = fs.readFileSync(full, 'utf8');
    for (const m of text.matchAll(/[A-Za-z0-9._%+-]+@([A-Za-z0-9.-]+\.[A-Za-z]{2,})/g)) {
      if (!CONSUMER_MAIL.includes(m[1].toLowerCase())) continue;
      bad.push(`${name}: ${m[0]} — a personal mailbox, committed to a public repository.`);
    }
  }

  if (!scanned) bad.push('no files were scanned at all, so this rule checked nothing');

  if (bad.length) fail('addresses', "Somebody's personal address is in the repository.", bad.join('\n'));
  else pass('addresses', `${scanned} files, no personal mailbox at any of ${CONSUMER_MAIL.length} consumer providers`);
}

/** Text files worth reading for an address. Skips binaries and lock files. */
function walkText(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walkText(p, out);
    else if (/\.(ts|tsx|js|cjs|mjs|json|jsonc|md|sql|yml|yaml|sh|py|html|css|txt)$/.test(e.name)) out.push(p);
  }
  return out;
}

checkTemplate();
checkContent();
checkWired();
checkRoom();
checkFonts();
checkConventions();
checkReachable();
checkSchema();
checkWiring();
checkClaims();
checkNotes();
checkCopy();
checkReceiptJson();
checkRefusals();
checkRegister();
checkTimes();
checkAddresses();

checkStrings().then(() => {
  /* "All checks passed" having skipped one is the same lie as check.sh's
   * used to be, one level down. Name the skips here too, so the line is true
   * whichever output a person happens to be reading. */
  console.log(
    findings
      ? `\n${findings} finding(s)`
      : SKIPPED.length
        ? `\nAll checks passed except ${SKIPPED.join(', ')} — SKIPPED, not run`
        : '\nAll checks passed',
  );
  /*
   * 78 MEANS "PASSED, BUT SOMETHING WENT UNCHECKED".
   *
   * `strings` returns early with no dev server — correctly, because a check
   * that goes red for an absent dependency teaches people to ignore red.
   * But it returned 0, so `scripts/check.sh` could print ALL CHECKS PASSED
   * having checked no rendered HTML at all: the one rule that reads the
   * running product was the one rule that could quietly not run.
   *
   * A finding still beats a skip — a wrong answer is worse news than no
   * answer, so 1 wins over 78. check.sh names every skip in its summary and
   * fails on one under --strict, which is what CI runs.
   */
  process.exit(findings ? 1 : SKIPPED.length ? 78 : 0);
});
