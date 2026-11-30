# 22 · From the canvas to the code

`design/canvas/` is the prototype as of 30 November 2026, version 77 of the
owner's canvas (first copied at version 73, 21 November). It is the latest word on what the product is, which puts it at
the top of CLAUDE.md's order of precedence, above `design/next/` (doc 21) and
`design/one-take/`. Render it before reading anything about it:
`cd design && python3 -m http.server 8791`, then open
`http://localhost:8791/canvas/Start here.dc.html`. The changelog at the bottom
of that page explains entries 1 to 31 in order. `Map.dc.html` lists every
feature, where it lives in the canvas, and whether it's there.

This document is the plan for porting it: one PR per row below, each behind
`npm run check`, each stacked on the one before so it can be reviewed alone.
Where a row changes a decision or an invariant, the PR that changes the code
changes the document too (CLAUDE.md, "Repo etiquette").

## What the canvas is

Two kinds of project in one room, the **Studio**:

- **Led by a script** (the essay, `Studio.dc.html`). The whole film top to
  bottom, playable from the first minute, every empty shot a drawn sketch.
  Lenses: Film, To do, Script, Argument, Rules. A shot panel on the right.
- **Led by footage** (`Cut.dc.html`). One Take's engine (`footage.js`) on the
  same room: Cut, Words, Footage, Shorts, Rules.

Around it: Home, Library, Settings (one spending limit), the Manual, the
landing page, and **Scene by scene** (`Scenes.dc.html`), the same film one
scene at a time.

## The ports, in order

| # | What | Canvas | Code today | The PR |
|---|---|---|---|---|
| 1 | The canvas itself, this plan, and generated-video pricing | everything | `design/next/` (doc 21) | This one. Doc 10 and decision 38 get the clip-based prices. |
| 2 | **A timeline your editor opens** — Final Cut 7 XML beside the `.otio`, every clip carrying a marker with its source, label and receipt; a Resolve marker file beside it | Export → the package | `src/otio.ts`, `/api/projects/:id/timeline.otio` | A pure writer beside `otio.ts`, two routes, a link on the export page, tests, and a reader check like `check:otio`. |
| 3 | **Depictions** — a generated picture may sit over a claim, labelled "Depiction · made with AI", with the claim's receipt kept. Never as the proof. A film can be set to Strict. | Studio → Rules, "Generated pictures and the facts"; shot panel note | `src/pictures.ts` `allowed()` refuses generated on `claim` and `evidence`; the beat insert in `src/index.ts` calls it; `src/cuesheet.ts` and `src/graphics.ts` say "never over a claim" | Invariant 8 and decision 26 change with the code; `evidence` stays refused. Two things to get right: an unclassified line is `claim` (`UNSURE` in `src/classify.ts`) so that a failure refuses, and under Depict that would let a failure through, so a depiction needs a line that was actually classified as a claim; and the label has to be stored with the beat at insert, because nothing downstream knows what line a beat was placed against. The Strict switch needs somewhere to live; until the Rules lens (row 9) it can be a project setting. |
|   | *Row 3 as built:* `allowed(move, c, { depict })` grants a depiction only when the caller says a person chose the picture and the line's move was answered (`Classified.answered`); the beat stores `over_claim`; the label is `DEPICTION_LABEL` on screen (via the block's label) and in the cue sheet. The film-wide Strict switch is not built — it needs the Rules lens to live in (row 9). One thing found and not fixed: moving a generated beat onto a different line is never re-checked against that line, before or after this change. And the canvas labels a plain generated picture "Made with AI" where the code says "Generated"; the depiction label follows the canvas, the plain one is left for its own change. | | | |
| 4 | **One spending limit** — set in Settings, read by everything that spends | Settings → Spending | `src/spend.ts` has the cap and `setCap` | Settings page and the generation path read the same number. |
|   | *Row 4 as built:* the canvas's limit ($50, generated work only, at 3× its running cost) is the one setting, in the canvas's card with its five amounts and a box; it gates the one thing generated today, a voice, which ran in the request and was never checked by anything. The $400 brake over all work stays in `queue.ts`, hidden, and rises with the limit. `/api/spend-cap` became `/api/spend-limit`. Not built: the canvas's "the Studio stops recommending generated pictures as you get close", which needs the Studio's recommendations (row 9). | | | |
| 5 | **Before it goes out** — the export check: pictures, voice, claims, other people's footage, generated pictures, captions, sound, receipts; each line a sentence with the fix that matters first | Export sheet, both kinds of project | `src/beforepost.ts`, `src/ui/pages/beforepost.ts` | Bring the lines and verdicts to the canvas's eight. |
| 6 | **Voice first** — record the whole script line by line before the pictures; each shot follows the reading and keeps its planned pause | Script → "Record the whole script"; To do; the booth | `src/take.ts` checks one take against its line | A booth over `take.ts`, and shot length from the take as a rule (the film plan already derives length from rules). |
| 7 | **Every version kept** — every take of a line and every picture a shot has had, one click from coming back | Shot panel → Versions, Takes | Nothing is deleted (invariant 6), but nothing lists what a shot used to be | An append-only history per block, read by the panel. |
| 8 | **Short generated shots** — clips of up to 8 seconds; a longer shot holds, cuts between clips, or is a moving still; priced per mode | Shot panel → Generate from it | No generated video yet | Lands with generation itself (`08-PICTURES-AND-VOICE.md`), at row 1's prices. |
| 9 | **The room** — Direct it (a sentence becomes a plan of jobs with a cost), the shot ladder (every shot starts as a sketch; four moves), To do and the day's sitting | Studio | `src/ui/pages/room.ts`, `src/film-plan.ts` (doc 21 phase 1) | Doc 21's phases, with the canvas as the picture. |
|   | *Row 9, as the canvas now has it (v77): the Studio is simpler than it was — one need per scene with one button, **Fill the film** (one plan for every empty shot), a **walk-through** of what comes back (keep, another, skip), and a conversation that follows the open scene. None of it can go live before the Studio itself exists in code, and today only doc 21's phase 1 does (the plan object). So row 9 comes in this order: (a) **what the film needs, derived** — `src/film-needs.ts`: a scene's one need, the fill plan and the walk-through order, pure functions of the computed film (doc 21 phase 4's rule, "derived, never hand-kept"); (b) **the film stored per project and drawn** — the plan as rules in the database and a Studio page with the scene cards, read-only; (c) **the buttons** — Fill sends Scout missions and Sketch's code-drawn graphics for the blocks `planFill` lists, Look through walks `reviewOrder`; (d) **the conversation scoped to the open scene**. Each lands live when merged.* | | | |
|   | *Row 9b as built:* a project's plan is a row in `film_plans` (the closed schema in and out; nothing derived stored) and `/p/:id/film` draws it — the developed total, your voice, the acts, and one card per scene with its need, opening on the first scene with work in it. Read-only: the need is said and not offered, because the buttons are 9c. The way in is the sample film, a form in the room's left column that opens the person's one copy of `design/next/film.js`; `/p/:id/cut` sends any project with a film there. The done line is the canvas's "Play it once, start to finish." where 9a had invented one. Rules are not stored yet — `computeFilm` runs with none until something can make one. `design/canvas` is at v77, and its Studio is now in the strings check's haystack. | | | |
|   | *Row 9c, first half, as built — Look through:* the walk-through is `/p/:id/film/look`, its state the page's address (`src/film-look.ts`): the next shot that came back, why it is there, and Keep it / Find another (or Draw another) / Skip as one form. Keep and another are **rules** — a fifth kind, `picture`, that sets one shot's picture status and switches off — stored one per row in `film_rules` and read through a closed `parseSectionRule`; skip lives only in the link. Undo switches the last decision off. The film page's scenes with something back carry "Look through it/them", and the top carries "Look through what came back". The canvas's "stays linked where it came from" and "in code, so the words can change" are left off, because a status in a plan carries neither a link nor a drawing; "another" puts the shot back among the empty ones until Fill exists to send it. | | | |
|   | *Row 9c, second half, as built — Fill:* `/p/:id/film/fill` is the canvas's fill sheet as a page — every empty shot by who would fill it, and Scout's ceiling ($1.50, `DEFAULT_BUDGET`) before anything is spent, the owner's choice of 30 Nov. The press starts one Scout run (trigger `fill`) whose beats are the shots themselves, written before the job so `decompose` is skipped: role `outside`, behaviour the shot's own words, one verified moment each (`src/film-crew.ts`). A find is **derived**: a verified ledger row on a shot's beat becomes a picture rule with status `found`, ordered among the person's rules by time (`at`), so the last word on a shot holds and nothing is written into the film. While a run is out its scenes say "The crew is on N shots." and nothing is sent twice; a failed run and the shots a finished run came back without are said on the film page, with the board. The walk-through shows a find's quote and a link at its moment. `pictureNeed` now reads status first, so a wanted ghost that was found is waiting and a kept one is in. Not built: Sketch's drawings and the moments made to be felt (listed on the sheet, never sent), credits on screen. One limit worth knowing: Scout finds what is *said* in a video and verifies it word for word, so a picture of a thing is found where somebody talks about it — right for archive and interviews, weaker for a silent image. | | | |
|   | *Row 6 for a film, as built — the booth:* `/p/:id/film/booth` is the script one line at a time — the line large, its neighbours small, "N of M lines · m:ss of your voice", a bar with a way to every line — and the cut's own recorder (`record` in `client.ts`, pointed elsewhere by `data-record-to`). Keeping a take stores it (`film_takes`, every take kept, the newest in use) and moves to the next line not yet recorded. A take is read as a derived `sound` rule, like Scout's finds, so the plan is never edited. Each scene whose need is a line carries "Record the next line". Not built: the count-in, the words lighting up as you read, "Shots follow my voice" and the check that the take says the line — the last two need the take aligned to its words rather than timed by the browser, so a recorded line keeps its planned length until then. | | | |
|   | *Then, aligned:* each film take is measured in the background by the cut's own aligner and verdict (`src/film-take-run.ts`, a `film-take` message on the `take` job), against the line the plan says it is of. The newest take of a line is the one in use: once it is measured and reads its line, its shot follows the voice by the canvas's own `fitDur` (`fitSecs`, pinned number for number against the prototype) — the read plus the room the shot was planned with after the words. A take that reads another line stays recorded, sizes nothing and says why in the booth; an unmeasured newest take never inherits an older one's fit; the browser's timing is kept and never used. The booth says what a take did, in the canvas's words ("4.2s — the shot tightens to 9s around it."). Still not built: the count-in and the words lighting up as you read, and a switch for "Shots follow my voice" (it is always on). | | | |
| 10 | **Scene by scene** | `Scenes.dc.html` | none | A second view of the same project. |
| 11 | **The footage-led Studio** | `Cut.dc.html` | `src/ui/pages/cut.ts`, One Take's engine | The lenses and the undoable conversation. |
| 12 | The Manual and the landing copy | `Manual.dc.html`, `Landing.dc.html` | `src/ui/pages/landing.ts` | Copy, last, when the things it describes are real. |

## What the canvas fakes

The canvas runs in a browser with no server. Everything that would be a job is
a timer: Scout's finds, Sketch's drawings, generation, the crew's replies in
the conversation. Takes measure a read's length; with a microphone they keep
the sound for the tab's lifetime only. The export package is real (the canvas
builds the zip in the browser) except the render. Prices are list prices from
the research pass (Veo 3.1 Fast and Veo 3.1, November 2026) and need checking
before launch.

## Two things that disagree on purpose

- `design/next/` still renders doc 21's prototype, and `test/film-plan.test.ts`
  pins `src/film-plan.ts` to its `film.js`. The canvas has since grown the
  sample film (21 sections, not 11). The test stays on `design/next/` until
  row 9 moves the film plan to the canvas's sample in one PR.
- The canvas's `footage.js` is One Take's with one change: its frame paths
  point one folder up, so the copy renders from `design/canvas/`.
