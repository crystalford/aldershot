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
|   | *And to camera (18 Dec):* "Camera + mic" or "Mic only" beside Record, kept by the browser. With the camera on, the picture shows before anything is recorded, mirrored, with the count-in over it, the line under it as a prompter lit at the film's pace, and REC with the time. The take is sent as the video the browser made (`film_takes.mime`) and is the shot's picture, its own sound the voice, in the player and the render; a file of yours put on the shot later wins. *19 Dec:* how it sits — Just you, You over the footage, Side by side — chosen before a take or changed after, in the player and the render; cut out is not built (12-DEFERRED). |
|   | *Then, aligned:* each film take is measured in the background by the cut's own aligner and verdict (`src/film-take-run.ts`, a `film-take` message on the `take` job), against the line the plan says it is of. The newest take of a line is the one in use: once it is measured and reads its line, its shot follows the voice by the canvas's own `fitDur` (`fitSecs`, pinned number for number against the prototype) — the read plus the room the shot was planned with after the words. A take that reads another line stays recorded, sizes nothing and says why in the booth; an unmeasured newest take never inherits an older one's fit; the browser's timing is kept and never used. The booth says what a take did, in the canvas's words ("4.2s — the shot tightens to 9s around it."). Still not built: the count-in and the words lighting up as you read, and a switch for "Shots follow my voice" (it is always on). | | | |
|   | *Row 9c, the last of it, as built — Sketch draws:* a drawing is a design and a few words (`src/sketch.ts`), never a picture: the canvas's fourteen designs in its words, and its `mgDraw` ported line for line and drawn as SVG on demand — a test runs the prototype's own function beside the port over every design and checks they place the same marks. The one departure is type: the canvas sets some words in Instrument Serif, the product is one face. **A drawn shot is a ghost until Sketch has drawn it**, the canvas's `DRAWN` rule: a sketch or a card with no drawing in `film_drawings` is empty whatever the plan's status says, so the sample film's eleven drawings and two moods are now Sketch's to fill. Fill writes one 'drawing' row per shot, then a `film-draw` message (the `draw` job): a card is drawn from its own words, a sketch by a new `draw` capability (`src/sketch-draw.ts`) that picks one of eleven motion designs and its words under a closed schema. What comes back is refused, and the shot's row says why, when it doesn't fit its design, has no words, or holds a number the shot, its line and its scene don't have. A finished drawing is derived into a picture rule (`drafted`, waiting for your eye) by time, like finds and takes, through one composition, `filmFrom`, that the film page and `filmNow` share. The walk-through shows the drawing as it stands at the shot's end; Draw another names the drawings already tried, so it is a different question to the model rather than a re-roll of a cached one. A row still 'drawing' after fifteen minutes is read as failed, and every failure is said on the film page. The moments made to be felt are drawn too: generation isn't built, and drawing them is the canvas's free default. `whoFills` now makes only a drawing a mood, as the canvas does, so a title card under a breath is Sketch's. A drawing's words can be changed by hand on the shot's page (4 Dec: the design's name and a box for each thing it draws, under the canvas's labels; saved as a new drawing of the shot, the one before kept among its versions; what a person types isn't checked for numbers the script doesn't have, as Sketch's words are). The design itself can't be changed by hand yet: Draw another asks Sketch. Not built: the receipt / side by side / just the words as ways a person picks. Not tested against a live model here: the prompt, the schema and the checks are, with a stand-in for the call. | | | |
|   | *Row 9c, the drawing moves:* in the walk-through a drawing plays as the canvas plays it — from nothing when the shot opens, looping over the shot's length (`(now - edT0) / 1000 % max(1, dur)`). The page runs the same drawing code the server drew the still with: `drawingEngine` in `src/sketch.ts` closes over nothing, the server calls it once, and the page is sent its source (`drawingMotion`), with a pass-through for the `__name` helper the bundler wraps inner functions in. Tests run that source with nothing else in scope, bundle the module with esbuild the way Wrangler does and run the result, and play the page script against a stand-in browser frame by frame against the server's drawing. The still stays for anyone who asked for less motion, and is what the page shows before the script runs. The fixture draws the sample's title card so the gate's walk opens the walk-through on a drawing in a real browser, with the shipped bundle. | | | |
|   | *Row 9d, as built — the conversation that follows you:* the film page has the canvas's left column (`src/ui/pages/film-talk.ts`): what you said, what Aldershot said under its three bars, an offer as a card with the recommended answer marked, the tag "About “scene”" with its ×, the suggestions for there, and the box with Run it. Open a scene card and the conversation is about that scene; close it, press the ×, or say "the whole film" to go wider — the Manual's paragraph, and the canvas's `focusSid`. Without script, the scene in the address (`?scene=`) is the scope; the page's own small script does the following, choosing between tags and suggestions the server already drew. **Every answer is worked out from the film** (`src/film-talk.ts`, the canvas's `ask` in its order and its sentences): "fill it" opens Fill for the scene or the film; "what does this scene need?" says it with the one thing to press; "record the whole script" opens the booth at the next line; "look through what came back" starts the walk-through; "how much is left to record?" and "make it shorter" say the voice still to do and the length against the plan. Anything else is pinned as a note, on the open scene (or the film, when it was said about the whole film), shown on the scene as the canvas marks a note on a block, and the reply says only that it was pinned. Kept in `film_talk`, both sides, nothing deleted; an answered offer settles to the canvas's line. Left out on purpose: directions and their plan of steps (the Manual's next paragraph — a direction is pinned like a note for now, and the canvas's two direction suggestions aren't offered), the canvas's promise that a pinned note will be acted on or "folded in", its two sample-only answers, and the Talk button and its "at 0:00" (no microphone or playhead on this page). One departure: the canvas pins a note on the scene under the playhead even when the conversation is about another; here it goes on the scene being talked about. The wiring check now counts a page's own script bodies as code that reads a control, alongside client.ts, never the markup around them. | | | |
|   | *Row 9e, as built — directions:* the Manual's second paragraph on the conversation. A direction ("make act two feel like an old documentary, NASA footage wherever it exists") is answered with a plan (`src/film-direction.ts`, the canvas's `planDirection` read with its patterns): where it applies — the open scene, an act it names, or the whole film — and only steps the crew can do here, each with its shots: Scout looking for the real shots, and Sketch drawing the shots still empty, taken from what Fill would send there, so a shot already done or with the crew is never planned. The offer says the shots and the most it can cost (Scout's ceiling, as Fill shows it), with Go. **What isn't made here is said, never dropped and never stood in for**: a look ("painted"), dissolves, captions, generated pictures and telling scenes another way are named as left out; the canvas's fallback of drawing is kept only for a direction that names nothing else, so "make it look like a painting" isn't answered with line drawings; a direction with no steps is pinned as a note so what was said isn't lost. Go (`src/film-direction-store.ts`, `goDirection`) sends the crew through the same `sendCrew` as Fill's press, for what in the plan is still waiting when it's pressed, and keeps the direction with the ids of what it sent. **The list beside the conversation** (the canvas's `rm-dir`) reads where it's up to off those — drawing rows finished, finds since the run began, a run that has stopped — never ticked by hand. When every step is finished, the next read of the film says "Done with …" once (a guarded update), with pictures to approve, finds to check, what couldn't be found or drawn, and the walk-through offered. Found on the way and fixed: nothing ever closed a Scout run that died, so its shots stayed "with the crew" for good; a run still unfinished after an hour is now read as failed (`RUN_STALE_MS`, src/film-crew.ts), which the Fill button's news and a direction's list both use. Not built: the canvas's rule steps (look, budget, captions, dissolves) and treatment steps, which wait for the film-wide rules and for scenes told another way; generation; and a live list — it says where things are each time the film is opened. | | | |
|   | *Row 9f, as built — asking the film:* the Manual's section 5 ("ask it anything and it answers with the lines themselves, timed, so you can jump straight to them. It searches by meaning") in the film's conversation. A question none of the counted answers covers is asked (`src/film-ask.ts`) of three places at once, in one judging call: **the film** (your narration, at its scene, shot and time in the film), **Scout's finds** for the film (the verified words, with the source and the moment in it), and **your footage** (Ask's own retrieval, at the moment's time). The film's lines are found by words and by meaning, fused by rank; a shot "in their words" isn't a line until Scout finds the words, because the plan only describes them. The judging is Ask's, shared now (`judgeAll` in `src/ask.ts`): what backs the question first, what is only near it apart and labelled, and "couldn't check" never read as "nothing says that" — the four lead sentences Ask has in the room. No prose, and no time from a model: the answering sentence is rebuilt from our text and lit inside its moment, and each line links where it can be heard — its scene, the source at its moment, the video at its time. Found and fixed on the way: Ask's answer lines in the room linked to `/source/:id`, a route that has never existed; they go to `/sources/:id?t=` now, and that page starts the player at the time. | | | |
|   | *Row 9g, as built — the player:* the canvas's Now column, the Studio's third: the film, start to finish, so every scene's last need — "Play it once, start to finish" — has its button, the canvas's **Watch it**, which plays the scene from its start. What it plays is built on the server from the computed film (`src/film-player.ts`), so it can't play a different film from the page beside it. Each shot is shown the canvas's way: a drawing drawn as it plays by the server's own drawing code, a title card from its own words, a shot nobody has made yet as a faint ghost and said so, something real framed with what it shows — a find with its source and "Open it at", linked and never played or downloaded (invariant 9) — and you on camera as the canvas's line-drawn figure. Your newest take plays under your line from where the clock is; a line the plan calls recorded with no take behind it says so ("marked recorded — no take here to play") rather than "recorded" over silence; a line not yet recorded shows its words arriving at the canvas's pace. Controls: previous (to the shot's start, or the one before), play, next, the clock, where you are, Space, and a `?play=` address. The page is a grid now: conversation, film, player; narrower, the player goes over the film; on a phone everything stacks. The drawing engine, `shotAt` and `fmt` are sent as their own source and tested after bundling, as the walk-through's drawing is. Not built: the canvas's "Edit this block" under the player, the rules that shape playback (dissolves, captions, credits) — next, now that there is playback to shape — and treatments (montage, words that move). | | | |
|   | *Row 9h, as built — the film-wide rules:* the canvas's Rules lens, the three of its seven the player can obey: credit every found shot on screen (on; off, the credits roll together after the last shot, so none is lost), dissolve into each new section and cut within it (on), captions on every spoken line (off). They are rules, not settings on a shot (`src/film-wide.ts`): a switch is a new row in `film_wide_rules`, the newest row of each is where it stands, and `playerShots` works out every shot's way in, credit and captions from them each time. The lens bar (Film, Rules — the two built lenses) sits beside the film's name; a switch is a plain form. The conversation switches them too ("captions on", "credit them at the end", "no dissolves") and says what changed, or that it already stood; in a direction a rule is a step in the canvas's words ("Captions on every spoken line", "Dissolve between sections, like a broadcast documentary"), switched by Go, with "Rule changes only" as the plan's head and "1 change to the rules" in its Done. Within a section a shot now cuts in — the player's own small fade on every shot is gone, so the dissolve rule is the only thing that fades. *Not built:* Check the facts, a breath after every claim, the look and "Generated pictures and the facts" (they wait for claims and for generation), and the budget card. A single shot keeping its own choice against a rule is on the shot page now (item 2 below). The captions line leaves out the canvas's "exports always carry a caption file either way" until a film exports. |
| 10 | **Scene by scene** | `Scenes.dc.html` | none | A second view of the same project. |
| 11 | **The footage-led Studio** | `Cut.dc.html` | `src/ui/pages/cut.ts`, One Take's engine | The lenses and the undoable conversation. |
| 12 | The Manual and the landing copy | `Manual.dc.html`, `Landing.dc.html` | `src/ui/pages/landing.ts` | Copy, last, when the things it describes are real. |

## What is left, in order (30 Nov 2026)

The owner asked for one list of everything still to do, so the work stops
being decided a step at a time. One PR per line, top to bottom.

**The film room (row 9)**

1. **Start a film from your own essay.** *Built, the half that needs no
   model:* `/film/new` takes a name and a pasted script and lays it out by
   rule (`src/film-script.ts`) — headings name scenes, "Act 2: …" lines or a
   top level of headings start acts, paragraphs with no headings are gathered
   into scenes of about ninety seconds, sentences into shots of up to about
   eighteen, each shot's length its words at the plan's pace. Not a word is
   changed, dropped or moved (a test holds it to that); every line is yours
   and unrecorded, every picture a sketch still to draw, described only as
   being for its line; a scene's question is one it asks, or none. *From a
   sentence, as far as a script* (10 Dec, `src/film-draft.ts`): the same
   page takes a sentence and the director model writes a first draft into
   the script box — scenes of narration, a title, what it argues — for the
   person to read and change before the same "Lay it out". Its contract is
   a closed schema; it is given no length and no genre word; it may not
   supply a fact, and writes [check: …] where one is needed, which the
   layout refuses until each is filled or removed. *Still to do:* its eval
   set (12-DEFERRED has why the draft shipped without one), and a sentence
   typed on Home going there.
2. **Edit a shot** — the panel behind "Edit this block". *Built, as a page
   (`/p/:id/film/shot?at=section:index`, `src/ui/pages/film-shot.ts`):* what
   the picture is and who makes it — the five of the canvas's ways the
   product can make or hold (motion graphic, found by Scout, on camera, title
   card, hold) — and the words of your own line. An edit is a `shot` rule,
   applied to the plan before anything reads it (`applyShotRules`;
   `getFilmPlan` returns the plan as it stands, `getPlannedFilm` the one
   stored), so the booth, the crew and the film see the same shot. What was
   made for the shot as it was — a drawing, a find, a keep, a take of the old
   words — is left out of the film (`stillTrue`) and comes back when the edit
   is switched off: "Put it back as planned", "Put the old words back". Every
   shot row and the player's "Edit this block" open it. *Also built* (2
   Dec): every take of the line and every earlier picture, on the shot
   page, in the canvas's words — "Take 2 · 31.0s · 5 min ago · Play · Use
   this one", "Versions · One earlier picture, kept. Pick one to put it
   back." A choice is a `pick` rule; `picked` puts the one chosen where it
   would be had it been made when it was picked, so everything that reads
   "the newest" reads it, and anything made since is newer again. A
   drawing picked is kept. *Also built* (3 Dec): the canvas's Length — a
   shot's length set by hand, 2 to 120 seconds, saved with the rest of the
   shot as a `shot` rule with `secs`, and the canvas's note beside it ("The
   film is 20:07, 0:07 over the 20:00 you asked for."). The last word on a
   shot holds: new words after a length size the shot again and keep the
   room the length left; a take recorded before the length sizes nothing,
   and one recorded after it fits the shot again (`takeRules`, told when
   each length was set). Only a change from what the page showed is
   written, because the page shows the shot as the film has it — fitted to
   a take — and the plan doesn't know that. A number where the canvas has −
   and +, since the page is a form. *And* (3 Dec) the canvas's "On top,
   and in and out" for one shot, the three of its choices the film-wide
   rules decide: the credit line on a found shot, captions on a line of
   yours, and how the shot comes in (cut or dissolve). "Defaults come from
   Rules; change any of them here, for this shot." A choice is a `shot`
   rule's `own`, key by key; a key not set follows the rule, and one set
   holds whatever the rule does afterwards (`playerShots`, so the player
   and the render agree). A credit taken off a picture is never lost: it
   rolls at the end, alone if it is the only one, and `credits.md` and the
   receipts list everyone either way (a shot's `by`, apart from the
   `credit` on its picture). *Still to do:* words on top, the name strap
   and you in a corner (nothing draws them), fade up and dip to black, and
   going out (the player and the render only come in); the canvas's
   "Lengthen the block to fit"; the canvas's other ways (a photo, a
   document, stock, anything generated). *Since built:* a photo, a
   document, a generated still, and stock from one library — a still from
   NASA's, searched and used on the shot's page (`src/stock-nasa.ts`, 11
   Dec), and a clip of its video, copied in the same way.
3. **The To do and Script lenses.** *Built* (`src/film-todo.ts`,
   `src/ui/pages/film-lenses.ts`): To do is the canvas's "Everything else" —
   one thing per shot in its order (fill, record, check, approve), grouped
   under its names, each with the one button, which goes where the film
   page's goes; "N small things between you and the whole film · R of S
   sections ready". Script is the whole film as sound, by act and scene, with
   how much is in your voice and the booth at the next line. Times play the
   film from there; every line opens its shot. *Also built* (2 Dec): the
   canvas's "Paste a link" — on a shot Scout is out for in To do, and on
   any shot whose picture is something real, as a box on the shot page. A
   link is a `link` rule, read as a find for its shot (`linkFinds`), so it
   waits for your eye like anything that comes back; it is linked, never
   downloaded, carries no words because nobody has read them, and says
   "Your link, not checked by Aldershot" wherever it shows. The canvas says
   Scout will check the second; nothing here can check a pasted link yet,
   so the build says to look at it before keeping it. *Also built* (2
   Dec): the canvas's milestones and Today's sitting, at the top of To do
   (`src/film-sitting.ts`). Four milestones counted in things — it plays,
   every line in your voice, every shot has a picture, safe to publish —
   the first not done marked Next. The sitting is about twenty minutes,
   eight things at most, whole scenes, nearest done first, always one line
   to record; planned the first time To do is opened and kept, so it ticks
   off as the work is done, and "Plan a different one" adds a new plan
   beside the old. *Also built* (2 Dec): a pasted link is checked as it's
   pasted (`src/link-check.ts`) — "Scout will check it's the right second" —
   from what the place publishes about itself, never the video or the sound
   (invariant 9): YouTube's oEmbed (its name and channel), the Internet
   Archive's metadata (name, who, length, licence — so the moment you gave
   is checked against the length), or a page's own title, read no further
   than 64 KB; a file is asked what it is and never fetched. Three answers
   kept apart: there, gone ("Not there: … says it doesn't exist or isn't
   public."), or not reached. The shot says what was found under the link,
   and a link that's there goes by its name. Its words are still nobody's
   checked, and the receipts page says so. *And* the canvas's "Watched"
   step is in today's sitting ("Watch it through", a minute a minute of
   scene, one press that keeps it and plays the scene), and counts toward a
   scene being done. *Still to do:* Scout tracing a claim, which waits on
   claim verdicts.
4. **Live updates.** *Built* (`src/film-live.ts`, `src/ui/pages/film-live.ts`):
   the film page carries a stamp of everything on it that work elsewhere can
   change, asks for it every few seconds while something is under way (a
   shot the crew is out for, a direction working, a take being measured),
   and loads again when it differs — the server's page, never a patch. It
   waits while you type or the film plays ("New work is in. Show it"), comes
   back with your scenes open and the page where it was, and stops asking
   from a hidden tab, when nothing is under way, and after half an hour.
   *Also built* (2 Dec): the same on the walk-through, Fill and the booth
   (`livePage`), with two more ways the page is yours until you stop — a
   take being recorded, and anything typed into a box on the page.
5. **Tell a scene another way** — the canvas's treatments. *Built, one
   device of its fifteen:* **Words that move** ("kinetic"), chosen on the shot
   page for a line of yours, as a shot rule; the player moves the words with
   the canvas's own numbers (`kineticAt` in `src/film-player.ts`, sent to the
   page as its source) over the picture pushed in, and leaves captions off a
   shot whose words are already on screen. *Also built* (10 Dec):
   **Archive reveal**, as a camera move on a still ("Pull back from a
   detail", `stillMove`'s "reveal": a punch in run backwards, from 1.7
   times on the point to the whole picture), since on one picture that is
   all the device is; and **Read it on screen** was already the camera's
   "Read it" on a photo. **The pitches** (`src/film-pitch.ts`, the
   canvas's `pitchesFor`) are on the scene-by-scene page as "Ways to tell
   it": worked out from the scene with no model, best fit first, for the
   four ways that exist, each with the canvas's reason; one press writes
   the shot rule the shot's page writes, and "As planned" takes it back.
   A way is pitched only when the press can do it, so reading and the
   pull back wait for a photo on the shot, where the canvas pitches them
   for a sketch. *Built 11 Dec:* **Montage on a beat**, with the
   canvas's **Glitch** and **Countdown** as two boxes on it
   (`src/film-montage.ts`, the canvas's `beatDraw` for "montage"). This
   row said these "wait on a shot holding a sequence", each cut "a shot
   for Scout". A shot already holds one: every still put on it is a row,
   in order. And Scout's finds are links that play where they live, so
   they can't be cut together; what can are the person's photos and
   stills from a stock library (`src/stock-nasa.ts`). Told as a montage,
   the shot cuts through its stills oldest first, an equal share each,
   every picture under its own credit; one function draws it for the
   player and the encoder. **Cut to music** is a third box on it (11 Dec):
   the render machine listens to the film's track once
   (`container/tempo.mjs`, arithmetic on its onsets, no model) and writes
   its tempo and first beat on the track's row (`src/film-tempo.ts`); a
   montage ticked to cut on the music changes picture on the track's bar
   lines, wherever the shot falls in the film. A track with no steady
   beat says so and offers nothing to cut on. **Telemetry beeps** since 18
   Dec: a box on the montage, a 1 kHz tone as each cut lands in the page's
   player and in the file, and the canvas's dot top right, lit red for the
   first 0.18 s of each cut. **Video in a montage** since 18 Dec: a montage
   cuts through every file on the shot, videos as well as pictures; a video
   cut plays from where it comes in, under the marks, in the page's player
   and in the file (the encoder lays each cut's own picture under the
   montage's frames). The videos' own sound isn't used. *Not known:* which beat
   is the first of a bar (a bar is four beats from the first one heard);
   a track that changes tempo; and how the bar for calling something a
   beat does on real music, which it has only met as made clicks and
   noise. (The pictures can be moved: "Earlier" and "Later" on each, on
   the shot's page.) **Speed ramp** is built as the canvas draws it
   (`src/film-ramp.ts`, the canvas's `beatDraw` for "ramp", number for
   number): a clock racing through the stretch for seven tenths of the
   shot over a held still, then real time on the line. This row used to
   say it "needs the render to change a clip's speed". The canvas never
   changes a clip's speed: its ramp is a clock, a "×" figure and streaks
   over the picture, which is a graphic, and graphics are code. So it is
   one function, drawn by the player and sent to the encoder as the
   shot's `push`. It goes over a generated still, a photo or someone
   else's shot, and takes the place of a motion graphic; it is pitched where a still's own words name a stretch
   of time ("eleven minutes", found by words, so fit 3 where the
   canvas's hand-written ramps are 4). *Not done:* racing the person's
   own long footage under the clock, which is the part that would need
   the render to change a clip's speed, so a shot playing a video of
   theirs isn't offered it;
   and the pass view, where the canvas shows the whole film as a strip
   coloured by how each scene is told. *Built 10 Dec, after the above:*
   the conversation makes the pitch. A direction in the canvas's own words
   ("more energy", "less static", "ways to tell") plans a step, "Tell 3
   scenes differently — words that move, …", from the canvas's `pitchFilm`
   scoring (a way is marked down for repeating the scene before or the one
   before that, and a lighter fit is taken only after two scenes told
   plainly); Go writes each shot's own rule. A montage or a cut to music
   asked for by name is said to be left out.
   *Not built, on purpose:* the canvas's other film-wide rule here, "Leave
   a breath after every claim" (on by default). The canvas declares the
   switch and nothing in it acts on it, and it doesn't say how long a
   breath is or where the seconds come from. A switch that changes nothing
   isn't shown, so it waits for those two answers.
6. **Check the facts.** *Built* (`src/film-claims.ts`): the canvas's first
   rule, off by default. On: a line is marked as a claim on its shot (a
   `claim` rule) and given a receipt — one of Scout's finds in the scene
   ("Scout checked the words are there") or a link of the person's with the
   words that back it ("Your source, not checked by Aldershot"); a claim with
   none says "Nothing backs this yet", is counted, and keeps its scene from
   being done ("One claim has nothing behind it" → Back it). The Argument
   lens, on the bar only while the rule is on, lists every claim with what
   stands behind it. *Verdicts, said and not judged* (10 Dec): a receipt says how
   its source stands in the canvas's three words — Confirmed, Secondary
   only, Attributed — because the person said which when they gave it
   ("What kind of source it is"), and the line under it still says nobody
   here checked. A source can be a name with no link (a page of a book).
   *Scout sent to source a claim* (10 Dec, `src/claim-scout.ts`): "Send
   Scout" on an unbacked claim, his finds offered in the claim box.
   *The film laid against its claims* (10 Dec, `src/film-argument.ts`):
   two of the canvas's three checks with no model in them, above the
   claims: "Scenes with no claim" and "Resting on attribution" (someone's
   word, or nothing), each row a link to the shot where it is put right.
   The third, "Claims with no section", cannot happen here: the canvas
   keeps claims in a table beside the film, and here a claim is a line on
   a shot, so it always has a scene.
   *The doubter's patterns, said and not judged* (10 Dec,
   `src/film-doubts.ts`): under the checks, what someone who doesn't
   believe the film would say, the claims the person ticks as answering
   it, and how they say it stands, in the canvas's three: Holds up, Turns
   around, Can't be settled. The row counts what that comes to: how many
   claims answer it, whether any has nothing behind it, and in red when a
   doubt is said to hold up or turn around with no claim shown for it. A
   doubt is set aside, never deleted. The sample gets the canvas's eight
   the first time its Argument is opened; "Everything comes from the same
   old stock" arrives answered by nothing, because its one row (22) is on
   no line of the film.
   *Built 11 Dec:* the script read for claims said in plain words
   (`src/film-claim-read.ts`): one press under "Might be claims", the
   classifying model answers with line numbers and a kind, and what it
   points at is listed for the person to mark or dismiss. It marks nothing.
   *Still to do:* a verdict the build works out itself; a doubter that writes the doubts and reads the
   claims against them (Judge); a breath after every claim.
7. **Export the film.** *Built, everything but the video*
   (`src/film-export.ts`, `/p/:id/film/export`): the canvas's check before it
   goes out — pictures, your voice, claims (while the film checks its facts;
   one with nothing behind it stops), other people's footage, captions — each
   a sentence with the fix that matters first; and the package, file by file
   or as one stored .zip: `script.md`, `captions.srt` (the canvas's `cues`,
   your lines only), `credits.md`, `receipts.md` (every claim, with what
   backs it or that nothing does), `manifest.json` (every shot, source,
   status and claim) and a README. Computed when asked for; nothing stored.
   *Also built* (2 Dec): the canvas's timeline for an editor
   (`src/film-timeline.ts`) — edit.xml (Final Cut Pro 7 XML, which Premiere
   and Resolve both open), markers.edl (the same markers, for Resolve) and
   edit-list.edl (CMX 3600). The three writers are the canvas's `XP`, and a
   test runs the canvas's own on the same input and holds every byte to
   it. Every shot a clip at the solver's time, offline until relinked; the
   takes in the film on the voice track; a marker on each shot saying where
   it came from, and one per claim saying what backs it or that nothing
   does. *Also built* (2 Dec): the canvas's receipts page viewers can open
   (`src/film-receipts.ts`), the check's last line, "Every source, and what
   backs each of the N claims, goes in the manifest and on a receipts page
   viewers can open.", with Receipts for viewers one press away. It is the
   cut's page (`/r/:token`, published and taken down the same way) with a
   film's contents: every shot on screen that is somebody else's — Scout's
   "Checked word for word against the source.", a pasted link "Nobody
   checked this against the source." — and, while the film checks its
   facts, every claim with what stands behind it or "Nothing backs this.",
   read from the film each time, so a source added after publishing is on
   it. *Also built* (2 Dec): **the render** (`src/film-render.ts`), the
   canvas's "Render the film · 20:00" on the export page. What renders is the
   player's film (`playerShots`), so the file can't be a different film from
   the page: each shot one frame drawn as SVG and held for its length by the
   encoder — a drawing as it stands at the shot's end, a card from its words,
   a ghost faint and labelled, someone else's footage as a card with its
   credit and "Linked, not downloaded", you as the line-drawn figure — with
   the newest take of each line under its shot, captions burned in where the
   captions rule puts them, and the final mix brought to −14 LUFS. 1080p,
   16:9, a new render row every time; the page follows it while it runs and
   then plays it and offers the .mp4. The check's **Sound** line is the
   loudness measured on the newest render. `scripts/check-film-render.cjs`
   (CI, after check:render) starts a film from a script through the real
   form, records a take, renders it and reads the file: its length to the
   frame, every shot changing where the film says, the take under its line.
   Found and fixed on the way, in the encoder: held frames drifted about 21ms
   a shot (a second over the sample film) because each part's sound ends on
   an AAC frame — a held frame now says its length to the concat; and an
   export asking for captions and clean sound got the captions only — the
   two ran as an else-if, for cuts too. *Then* the drawings move: the frame
   goes to the encoder in two halves with the drawing engine's own source
   (`drawingEngine`, as the page is sent it), and the encoder draws twelve
   moments a second with the code the player draws them with; ffmpeg's own
   rasteriser reads the sequence at the film's size. check:film-render gives
   its film a drawing and checks it moves and the shot after holds. *And*
   a section's first shot dissolves in when the rule is on, the player's way
   (black over the picture, 0.55 dark, clearing over 0.8s on its ease) — the
   two numbers now live in `src/film-player.ts` and both read them. *Still to
   do:* someone else's words are on the picture rather than heard.
8. **Generated pictures** (row 8) — with the budget card and the look rule.
   *Begun* (3 Dec): who makes one is decided and built (decision 45,
   src/picture-makers.ts, src/maker-keys.ts): ours is FLUX.2 [dev] on
   Workers AI with any paid plan; on your own key, OpenAI, Google or Black
   Forest Labs, connected in Settings under Generated pictures, checked
   with the maker before saving and sealed. One call, `makePicture`, which
   sends every maker the house look and takes back a picture by its bytes
   or a sentence. Stills only.
   *The generated shot, built* (3 Dec, src/film-drawings.ts): `gen` is a
   picture kind, the canvas's. A person chooses "Generated still" on the
   shot's page and nothing else makes a shot one. It is a ghost until made;
   Fill has a row for them (who makes this account's pictures, where the
   month's limit stands, the price of each) and the shot's own page has
   Generate it. A picture is a row in `film_drawings` beside Sketch's
   drawings, so waiting for your eye, Keep, Generate another, versions and
   picks are the ones a drawing has; its file is kept under the person's own
   prefix. Ours is checked against the limit before each one and metered in
   the maker's dollars (job type `picture`, which the limit now counts); on
   the person's own key it is metered at nothing. Every way it can not
   happen is a sentence on the shot's row, never the maker's words. It
   plays under "Made with AI", or "Depiction · made with AI" over a line
   marked as a claim, on a dark plate so it reads over any picture; the
   export check counts them, and the package has the canvas's cue sheet.
   **The camera on the still** is the canvas's `moveTf`, all five moves
   (`stillMove`, held to the prototype's own function by a test that runs
   the two side by side): slow push in, drift left, drift right, punch in
   to a detail, still. Camera on the shot's page sets it, as a shot rule;
   for a punch you click the picture where it should land. The function is
   sent to the page and to the encoder as its own source, so the rendered
   file moves the picture the way the player does, at every frame, with the
   label still on top.
   **Strict** is the canvas's "Generated pictures and the facts", a choice
   of two in the Rules lens (Depict unless the person says) and in the
   conversation. In a strict film "Generated still" can't be chosen for a
   shot whose line is a claim or that is meant to show something real, and
   the page says why in the canvas's sentence. A shot already generated
   there is back as planned: the rule that made it generated is held
   (`heldByStrict`), which reads as off to everything that reads the film's
   rules — the plan, the player, Fill, the export, the render. Nothing is
   switched off in storage: Depict again, or "not a claim", and it is
   generated again with the picture that was made.
   **Fill's one choice** is the canvas's: "The moments made to be felt" —
   Draw them, free, or Generated stills at the price of that many for the
   account, shown and not pickable when it can't be had. Picked, each
   becomes a generated shot by its own rule and is sent to be made.
   **A direction that asks for them** ("a depiction for Kepler's dream")
   plans the canvas's step: up to three drawings in scope, the moments made
   to be felt first and lines marked as claims last, never where a strict
   film keeps them off, never more than the limit has left, with what they
   come to in the offer. Go makes each a generated shot by its own rule and
   sends them; the list follows them. When they can't be had for the
   account the plan says why. A plain ask ("a depiction here") is a
   direction, which is one clause beyond the canvas's `isDirection`.
   **A globe** (decision 46, not the canvas's): a generated shot is shown
   as a picture or as a globe. As a globe the maker is asked for the whole
   surface laid flat, and one engine (src/globe.ts) wraps it on a lit ball
   and turns it forty degrees over the shot — on the shot's page, in the
   walk-through, in the player, and frame by frame in the encoder, which is
   fed the frames as raw video with the shot's label laid over them.
   Changing the shape is an edit to the picture, so what was made for the
   other shape isn't used.
   **Depth** (decision 47, not the canvas's): two more camera moves on a
   generated shot, Parallax and Rack focus. Choosing one sends the picture
   to the render machine to have its depth read, once
   (container/depth.py, src/film-depth.ts); the shot's page says it is
   being read, and if it couldn't be, why, with Read it again. Until it is
   read the shot plays as the slow push in. One engine (src/depth-move.ts)
   draws both moves from the still and its depth: in the player, and frame
   by frame in the encoder. A rack focus is aimed by clicking the picture,
   as a punch is.
   **The look rule** (the canvas's `look`): under Rules, "How anything
   generated looks" is a choice of five in the canvas's names — Drawn,
   Painted, Clay, Paper cut, Abstract — and a film is Drawn until someone
   chooses. A look is one sentence of what the maker is sent
   (src/picture-makers.ts, `LOOK_STYLE`); the sentences that keep a picture
   from being a photograph, from carrying words and from showing anyone
   real are sent whatever the look. A generated shot can have its own
   (the canvas's "Style — never photoreal" on the shot, a shot rule). A
   picture keeps the look it was made in, on its row, and its page says
   so when the next one would be made in another. In a direction a look
   word sets the film's rule ("Anything generated is painted from now
   on"), or, said inside one scene, goes with the shots that direction
   generates there.
   **The budget card** (the canvas's `budget` and `recFor`,
   src/film-budget.ts): at the top of Rules, "What the pictures can cost"
   with the canvas's first two choices, Nothing and A little; under it the
   shots still to make, what they come to at this budget, what Aldershot
   would make each as, and the canvas's note. Money changes only the
   moments made to be felt. With a little to spend, Fill starts on
   generated stills for them (and marks the one it recommends with the
   canvas's dot), and every shot's page says what Aldershot recommends and
   why, in the canvas's sentences. When a picture can't be had for the
   account, or the month's limit is reached, the recommendation is the
   drawing again and says why. A direction that asks for a free film sets
   it ("Pictures cost nothing — drawn, found and words only"). The canvas's
   third choice, "Where it shows", is generated video and licensed stock:
   neither is made here, so it isn't offered.
   **From Scene by scene** (the canvas's Scenes cards): a drawing still to
   make has the canvas's "Generate a depiction" beside Keep it drawn, with
   what one costs the account on the button. Pressed, the shot becomes a
   generated shot by its own rule and is sent. In a strict film, over a
   claim, the canvas dims the button; here the card says why in the
   canvas's sentence instead, since no control that can't be pressed is
   shown.
   *Still to do:* layers (which need a model to cut the subject out and
   one to fill behind it: decision 48, tried from depth alone and not
   shipped), and image to video on your own key, which is what "Where it
   shows" waits for. What follows was the position before
   the owner chose:
   *Not started, and waiting on the owner:* it needs a provider chosen and
   prices checked (the canvas's are list prices from November 2026), it
   spends money, and nothing about it can be tried from the sandbox the rest
   was built in. The budget card and the look rule are switches over
   generation, and a switch that changes nothing isn't shown — so they land
   with it, not before.
9. **The sample film moves to the canvas's 21 sections.** *Built* (2 Dec):
   the room opens the canvas's own film — twenty-one scenes in three acts,
   "The line", "Fiction first, then the signal", "Who reads the message",
   twenty minutes. Its SEQ, ACTS, DRAWN and CLAIMS are copied out of
   `Studio.dc.html` into `src/canvas-film.js`, and `test/canvas-film.test.ts`
   reads the page and holds the copy to it. Two things the page does to its
   rows are done in `sampleFilmPlan`: a drawing or card Sketch hasn't made
   is a ghost, and the canvas's `shoot` is "wanted" on a shot of yours —
   which is what that already means, so the schema didn't change. Twelve
   test files and the fixture were re-pointed to the canvas's shots by what
   each test needs ("a line of yours with a shot either side" is s3:1, "a
   find with no words of yours" is s1:0). *The canvas's CLAIMS are seeded* (10 Dec,
   `src/sample-claims.ts`): twenty-five of its thirty-four rows, each a
   claim rule on the line that makes it, with the canvas's source by name
   and its verdict. They arrive the first time the sample is told to check
   its facts (`switchWide`), so a film that isn't checking its facts has no
   rules about claims. Nine rows are not seeded because no one line makes
   them; the file lists them and why. *Still to do:* the shot only you can film (s21:1) sits in "Yours to film" with no
   button, where the canvas files it under To fill with an upload. The
   upload itself is built (9 Dec, `src/film-clips.ts`): "Upload a take" on
   that shot's page puts a video on it, and the shot plays it in the player
   and in the rendered file. The To do list doesn't link to it yet.

*Where this list stood on 2 Dec 2026:* 1 to 7 and 9 built and merged, each
with its own "still to do" above; 8 waits on the owner, as said.

**After the room**

10. Scene by scene (row 10). *Built, first half* (2 Dec): `/p/:id/film/scenes`
    (`src/film-scenes.ts`, `src/ui/pages/film-scenes.ts`) — the canvas's
    strip of every scene (rough, on its way, finished, by length; finished is
    the canvas's `sceneDone`, every shot made and every line of yours
    recorded; on its way is anything stored against the scene since the
    plan), the open scene with its question, a card per shot with where it
    stands and the one thing to press ("Use it" / "Find another" / "Draw it
    again" as forms; "Find the real thing", "Keep it drawn", "Record this
    line", "Back it" as the pages that do them), and the five steps —
    written, proven, voiced, pictured, watched — with what's next. Watched is
    a row (`film_watched`), kept every time: "Watch it through" records it
    and plays the scene in the film's player. The film page's buttons carry
    "Scene by scene". *Then* the canvas's two players, in step: the Rough
    ("day one — every gap a sketch": the same shots and timings, anything not
    drawn in code a sketch of what goes there, nothing recorded, found or
    credited) beside Now (or Finished), each the film's own player on the
    scene's shots from the scene's start. The player mounts once per
    `.film-now` now; players sharing a `data-pair` play, pause and step
    together, and "Play the scene" and space drive the pair. *And* the Today
    card: what you did to the film since your own day began (Cloudflare's
    time zone for the request) — every rule you made, every take, every scene
    watched — in the canvas's words and squares. *Still to do:* generating a
    depiction.
11. The footage-led Studio (row 11). *Begun:* the cut room's lenses are the
    canvas's — Cut, Words, Footage, Shorts, Rules — and the rules have left
    the left column for the Rules lens (`/p/:id/rules`), so that column is the
    conversation, with the one decision among the rules (two disagreeing) at
    its top on every lens. The Cut lens names its threads when the cut runs
    one thread at a time — "Thread 1  Why leave  2 moments · 0:00 to 1:27" —
    over the thread's first block, on the page and in every slice a long cut
    loads (src/cut-threads.ts). A cut of one video can't show them yet: its
    order rule doesn't reorder it (12-DEFERRED.md). What is left to record is
    the canvas's band under the cut's line — "2 spaces to camera left. About
    2 minutes, sitting down." and a red Record — whose button goes to the
    first of them and puts you on its own Record rather than starting the
    microphone (recordBand). The canvas's "twelve seconds each, saying what a
    thread adds up to" was left out, a space to camera being whatever line
    you wrote. Since 10 Dec a space has "Write it for me"
    (src/thread-line.ts): five lines about the moments since the last
    space, the ones that don't fit turned down by code (src/line-gates.ts),
    the first that does put in the box with the reason it may stand. The picture per moment was already there, as each block's
    frame. The conversation opens as the canvas's does (src/cut-opening.ts):
    what the footage is about, what was read and what the rules made of it,
    and one thing it would change — a strong moment left out because nothing
    kept it, with "Put it in (Recommended)" keeping it by hand and "Not now"
    deciding nothing. Every number is counted; none is a model call. Undo was
    already there, on every turn. Beside the two buttons, as the canvas's
    `wouldBe` has it, is what yes would make the cut — "Would be 1:19" —
    measured by running the engine with the hand rule added and nothing
    saved. A moment of the cut's own video is never proposed: its blocks
    already have it, and a yes there would change nothing you could see.
    Footage has the canvas's "From outside your footage" under the moments
    (outsideFootage): every find Scout checked for this cut, and every one
    attached to it from the room, with the canvas's line on each, the link at
    its moment, and Put it in / Take it out — a mission row opened or
    dropped, so the find is in the cut as a ghost until its file is brought.
    The board's Open at and Attach, which were buttons with no handler, do
    the same. A find in the cut is a ghost under the Cut lens's blocks —
    outlined in rose, with its link and Take it out — and the cut's notes say
    the canvas's "1 clip from outside isn’t cleared — “…”. It can’t go out as
    it is.", which is also what a render is told: it is refused, rather than
    going out without the ghost and without a word. And the conversation
    has the canvas's second proposal, Scout's (scoutProposal): the first
    find not in the cut, named by what Scout was looking for, offered once
    the first proposal is answered or when there is none, "Put it in
    (Recommended)" making it a ghost and "Not now" remembered for that find.
    Its sentence ends on what yes makes it, a ghost until you bring the file,
    where the canvas's find is cleared and plays from its own link. *And*
    (3 Dec) a ghost sits in its thread (src/ghost-place.ts), as the canvas's
    clip from outside runs with its strand's moments: after the last line of
    the thread, before the space to camera that closes it, outlined in rose,
    with why it is there — "It's with “What it costs” because both say “rent”
    and “flat”." The canvas's finds each name their strand; Scout's don't, so
    the thread is the one in the cut that says the most of what the find
    says, measured by the words retriever (src/bm25.ts) over the cut's
    threads, each time the cut is read. Nothing is stored and a ghost is not
    a beat: reshape the cut and it moves with its thread. Where nothing can
    choose — no thread says any of it, two say it equally, or the cut isn't
    by thread — the ghost stays after the cut, as before. Put it in comes
    back to the ghost where it sits. *Still to do:* a cleared find that
    plays from its own link, a ghost counted in its thread's length, and
    placing by meaning (12-DEFERRED.md).
12. The Manual and the landing copy (row 12). *Done for the landing*
    (src/ui/pages/landing.ts, src/landing-film.ts): the canvas's page, section
    by section and in its words — the hero's sample film developing shot by
    shot, the four ways forward, directing with the plan worked through, the
    five steps, every shot a sketch, Scout's four states, the ten promises,
    pricing from src/plans.ts, the six questions. Its moving pictures are one
    engine: the server draws the still a page without script shows (and keeps
    for anyone who asked for less motion), and the page draws every frame from
    the engine's own source. What isn't built isn't sold: generating a picture
    and Scout's "Traced" say Planned, the painted shot in the hero stays a
    sketch, and the canvas's generation ask, per-second prices and "past your
    plan" line are left out. The `strings` check reads the canvas's landing
    now. *And the Manual* (`/manual`, src/ui/pages/manual.ts): public, its
    twelve chapters in the canvas's words, its two live examples live — the
    four seed rules cut by src/rules.ts for all sixteen ways the switches can
    be set (pinned to the canvas's own footage.js, setting by setting), and
    the canvas's search over the three sample vlogs. Where the build does
    less, it says less (12-DEFERRED.md lists what). The landing's "Read how
    it works" opens it.

**Alongside:** everything since the drawing work has been tested with
stand-ins only, because the sandbox it was built in cannot reach the models —
the judge, the embedder, Sketch and Scout need a pass on the deployed site.
Scout as the centre of the product and the two questions in
`docs/research/PASS-4-BRIEF.md` are still open.

## The models, as measured on 1 Dec 2026 (and what is next)

`scripts/probe-models.ts` asks the live models from CI (push a branch named
`probe/**`, or run "Probe the live models" by hand): the sandbox the code is
written in cannot reach Workers AI, and GitHub's runners can. Use it before
any model change, and extend it when a new job needs measuring.

- Sketch failed on the live site because glm-5.3 thinks at `max` unless told
  otherwise and the call gave it 800 tokens. Now: 6000 tokens, effort sent
  for jobs that aren't load-bearing, cut-off answers never cached.
- Over the sample film's ten drawn shots: glm-5.3 drew 8 (1.9s each),
  inkling-2-small 9 (3.1s), deepseek-v4.1-flash 7 (5.8s), gemma-4-26b 8
  (58.6s). Titles run on inkling-2-small; everything else on glm-5.3.
- The ledger priced every Workers AI text token at a retired model's rate,
  about nine times low. It now prices at glm-5.3's.

Since then:

- Done: the number guard reads numbers written as words ("four and a half"
  is 4.5), and Sketch draws 10 of 10 on glm-5.3 and on inkling-2-small.
- Done: a model behind the film's conversation (src/film-route.ts), on
  inkling-2-small, which routed 30 of 30 sentences, median 1.1s
  (`scripts/probe-route.ts`).
- Done, and the answer was no: the judge at lower effort or on a cheaper
  model (`scripts/probe-judge.ts`, workflow "Probe the judge", push a branch
  named `probe-judge/**`). Over three full runs, glm-5.3 at its default
  backed nothing it shouldn't; at high it was four times faster and backed
  one claim it shouldn't on every run (11%); at low, up to 28.6%;
  inkling-2-small missed most real backs. The judge stays as it is. Run
  five settings one at a time: side by side they measured the account's
  rate limit instead.
- Done: your own Anthropic key (src/own-key.ts). Settings → Connected;
  the load-bearing jobs run on Claude Opus 5.5 on it.

- Done (2 Dec): the four plans, as the canvas prices them, and Free's
  hour (decision 44).
- Done (2 Dec): the ledger is exact per call (`src/call-ledger.ts`). Every
  text model call is a row in `model_calls` as it is made — in `runRead` and
  `callReason`, the only two places a text model is spoken to — with the
  neurons Workers AI says it cost (or, when an answer doesn't say, its own
  model's rate), Anthropic's dollars, whose account, which job, what asked,
  and who paid: a call on the account's own key is `paid_by = 'user'` and
  is never counted as ours. A job's usage row keeps its tokens and no longer
  prices them (`text_priced_per_call` in the price snapshot, so older rows
  keep their price). The brake and the cost panel read the call rows; a
  call's cost joins its job's line. Three things this fixed: titles priced
  at glm-5.3's rate; an own-key account braked on its own key's spend; an
  answer from the call cache metered again by its caller.

## What the canvas fakes

The canvas runs in a browser with no server. Everything that would be a job is
a timer: Scout's finds, Sketch's drawings, generation, the crew's replies in
the conversation. Takes measure a read's length; with a microphone they keep
the sound for the tab's lifetime only. The export package is real (the canvas
builds the zip in the browser) except the render. Prices are list prices from
the research pass (Veo 3.1 Fast and Veo 3.1, November 2026) and need checking
before launch.

## Two things that disagree on purpose

- `test/film-plan.test.ts` still pins the engine (`src/film-plan.ts`) to
  `design/next/film.js`'s own compute, on that film — the engine's sums are
  the same either way, and that file is where they were written. The film
  the room opens is the canvas's (row 9, `src/canvas-film.js`).
- The canvas's `footage.js` is One Take's with one change: its frame paths
  point one folder up, so the copy renders from `design/canvas/`.
