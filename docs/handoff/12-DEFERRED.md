# 12 · Deferred — decided, parked, in order

None of these blocks launch. Each has been decided far enough that it can be picked up without re-litigating.

## Direct integrations (the user wants these; build in this order)

**Prototyped 15 Oct 2026:** items 1, 2, 3 and 5 exist in the prototype — pictures as Home's **Stock** tab (search by tag, source filter, licence and credit per asset, attach writes the credit); podcasts as a **source you add** behind + Add footage, whose episodes become External moments searchable by what was said and as Settings → Connected services (keyless sources on by default; Pixabay on a shared key with your own optional). Build these first; they need no agreements.

**Built 11 Dec 2026, out of this order: item 2, for stills, on a film's shot** (`src/stock-nasa.ts`). NASA's library needs no key, and Pixabay's shared key is a secret nobody has set. On a shot's page: search NASA's pictures by words, each result with whose it is; "Use this picture" copies the still into the film's storage and puts it on the shot as a photo, with its credit, the item's own page and the terms on the same row (`film_clips.credit`, `from_url`, `licence`). It is credited where the film's credits go. An item whose own text says "©" or "copyright" is never offered or copied. *What it is not:* Home's Stock tab (it is on the shot it is for, and nowhere else); sound from the library; a tag search or a source filter; a response cache (each search asks the library, on a press); or checked by anything but that filter on words. The two limits in NASA's terms that nothing here can check (it may not be made to look like an endorsement; a recognisable person can need their own permission in a commercial film) are said on the page. Worth a line to the lawyer with the rest.

**Its video, the same day.** That paragraph first said video "comes in the front door". The counter-argument that changed it: a file uploaded to a shot is already not read, plays from a start the person can move and is capped at 95 MB, so a clip from the library copied to a shot is that same upload without the person downloading the file and sending it back. The same search now lists video under the stills, and "Use this clip" copies the largest MP4 NASA keeps for the item that a shot's clip may be, with its credit, page and terms on its row. Only video that can be used is offered: each of the first eight answers is asked how big its smallest copy is, the ones over 95 MB are left out, and the page says how many were. *What it is not:* trimmed or re-encoded on the way in (the copy is NASA's file as it is); read for its words (nothing in it backs a claim); a way to bring in an hour's broadcast (that is footage, downloaded by the person and added at the front door); or, until 18 Dec, video in a montage (a montage now takes a video as one of its cuts). Its length isn't known to the film until the page has played it, so "this clip runs out before the shot ends" can't be said for it yet.

1. **Pixabay** — images and video, free, no credit required; 24 h response cache; copy assets to storage.
2. **NASA Image & Video Library** — images, video, audio, captions; credit NASA, no endorsement.
3. **Internet Archive / Prelinger** — PD, CC0 and CC-BY items only, checked per item. **Built 20 Dec, for video** (`src/stock-archive.ts`): the shot's same search asks the Archive for moving pictures under those licences, and "Use this clip" reads the item again by its id, licence and all, and copies its largest MP4 under 95 MB with credit, page and licence on its row. BY-SA, NC and ND are left out, and so is any item that states no licence. Not built: the Archive's stills and sound, and any check beyond the item's own word for its licence. **And gone through shot by shot, 23 Dec** (`src/film-reels.ts`, decision 63): "Find its shots" takes a film up to 700 MB and its first ninety minutes. **And it fills the frame and drifts, 23 Dec** (`src/film-player.ts`, `reelView`): a shot of an old film is cropped to its picture, the black at its sides gone, and pushed in slowly to the shot's end, in the player and in the file. Not built: a switch for the push, a drift sideways, and choosing by hand which part of the picture is kept. Not built: what a shot is of, going through a file of the person's own, and the Library of Congress's films. **One search over every library, and Settings lists them with a switch each, 23 Dec** (`src/libraries.ts`, decision 66). Not built: the Library of Congress's photographs and films, the Internet Archive's sound, Wikimedia Commons on a shot (it is asked for scenes only, and has no switch), and the libraries that need a free key (Smithsonian, Europeana, Freesound, Openverse). Not built either: YouTube searched by words, which needs a Google key, and with it videos their makers put under Creative Commons. **Its recordings of people talking are built, 23 Dec** (`src/film-voices.ts`, decision 65). Not built there: the later parts of an interview kept in several files (the first is what is listened to), moving a line's start or end by hand, telling the interviewer from the person interviewed, a pass that offers the best line for every shot at once, and any other archive of oral history.
4. **Epidemic Sound Partner API** — music and SFX, licensed in perpetuity once used. **Apply now; onboarding has lead time.**
5. **Podcast RSS** — public audio by design; transcribe where no transcript ships (~$0.03/hr); short excerpts with credit. **Built 20 Dec as a source you add** (`src/podcast-feeds.ts`): the Videos tab's "A podcast" card takes a show's feed; its five newest episodes that publish a transcript (VTT or SRT, `<podcast:transcript>`) are read into lines — a sentence each, fifteen seconds at most — and an episode with none is counted and said, not transcribed. The lines are searched by every word under Highlights → External (they show only for a search: an hour of an episode is hundreds of lines), each linking to the audio at its second. Attached to a cut, a line becomes a verified find on it (a `podcast` run, its source `native`), with its credit and a pointer in the shared index, and rides in as a ghost. The audio is never downloaded. Not built: transcribing episodes that publish no transcript, reading new episodes as they come out, older episodes, and a show found by name rather than by its feed.
6. **GDELT TV** — the one legitimately word-searchable news source; quote and link. **Tested and built 20 Dec** (`src/scout-gdelt.ts`): the test call from CI answered (37 clips for "climate change", 45 for "interest rates", CNN, Fox News, MSNBC and BBC News, 2010 on). Scout now sends each query in the subject's own words, the words around it and its counter to it as well as to YouTube. Each clip comes with the broadcast's captions for about thirty-five seconds around the words, which the scan reads for quotes and the check verifies against, as it does a podcast's transcript; its words are timed across that stretch, so a find is placed to within it, and reading it first gives its real second. Links open the Archive's player at the find. Seen on a live run 24 Dec 2026: he searched, read what came back and finished, with nothing found for that shot.
7. **Connected accounts** — your YouTube uploads and captions, your Twitch clips (including clip-from-VOD), your Vimeo; read-only, own content.
8. **Pexels** — only if a key is already held (new keys paused).

**A line half remembered, found on the web. Built 23 Dec** (`src/said-find.ts`, decision 67): on a shot of something real, what was said and who said it, looked for by Claude with its web search on, on the person's own key; only links the search itself returned are kept, each asked for, and what the search cost is shown. Not run against a live key from here: the owner said not to test it, so the first real search is his. Not built: a search over YouTube's captions (Filmot has one with an API; it needs an account and a price nobody has seen), which would find a clip whose words are written nowhere else and give the moment from the caption; the moment itself, which the person still finds by opening the link; asking from Scout's board instead of from a shot; and the same search on OpenParliament's Hansard for a line said in the Commons.

Every stored asset carries licence, source URL and credit beside its file. Searchable by words: GDELT, podcasts, the user's own captures. Everything else by title and tag. Corrections to earlier assumptions: C-SPAN forbids all unlicensed commercial use (floor proceedings excepted); Freesound and Jamendo free APIs are non-commercial; X is paid per call with no reuse; Canadian legislative footage is non-commercial without permission.

## Built, measured, and not wired (28 Oct 2026)

Two of Scout's stopping inputs were computed by code that works and fed
numbers that are not the truth; the first is wired now. Both are written here rather than estimated,
because an estimate in a stopping rule is a run that stops for a reason
nobody can check.

- **Capture–recapture.** *Wired, 3 Dec 2026.* `recapture()` was called with
  `(0, 0, 0, 0)` because nothing recorded which family of queries found a
  source: a source both families found was stored once and the second find,
  which is the overlap, was dropped. `scout_source_families` keeps one row
  per (source, family), written beside the sources on every search round,
  and `recaptureCounts` reads n1, n2 and m off it in verified moments. It
  still only ever refuses a stop, below the budget, so a run can look longer
  and never past its ceiling. `scout_ledger.found_by_family` is still
  written by nothing: the count joins through the source, so the column has
  no reader. Not yet seen on a live run.

- **Reframe: built 20 Dec**, as the canvas has it (design/canvas/Cut.dc.html): "Follow the speaker" and "Whole frame" on a short, beside Shape. Follow the speaker crops a wide recording where the face is instead of from the middle: two frames a second are read for faces in the container (`container/faces.py`, Ultra-Light-Fast-Generic-Face-Detector RFB-320, MIT, 1.2 MB, pinned and hash-checked in the Dockerfile, run by the onnxruntime already there for depth), the largest face is followed and held through frames with none, and the crop pans to it no faster than a camera operator would and only once it drifts from the middle (`container/follow.mjs`). A part with no face is cropped from the middle, and the encoder says how many parts it followed (`x-reframe`). Whole frame shows all of the picture, with bars. Measured on a drawn face walking across a 16:9 recording made 9:16: following kept it between 0.50 and 0.60 of the frame's width for all ten seconds; the middle crop lost it for six. Not yet tried on a real person or on the live encoder. The capability decision this entry used to hold is made: the container has a face model now, and nothing else. The Editor canvas's third choice, "Split screen" (two people, one above the other), is not built; the newer Cut canvas dropped it.

- **Word-by-word captions: built** (10 Dec). "Word by word" is a caption
  style beside Bold, Clean and None: a few words on screen at a time, each
  lighting as it is said (`wordCues` in `src/captions.ts`; the lighting is
  ASS's karaoke tag, written by `container/captions.mjs`). A group is four
  words at most and never runs across a sentence's end or a half-second
  pause. A cut with no word timings is captioned as a line, since there is
  nothing to light a word by. Looked at as frames from the encoder's own
  caption writer and ffmpeg; not yet as a short rendered end to end on the
  live site. **And a fault it turned up:** every burned caption with a
  comma in it was drawn with a backslash before the comma ("kitchen\,
  and"). The comma was being escaped, and in the last field of an ASS
  event an escaped comma is drawn as written. Fixed for all three styles.
  The prototype's other name, "Two lines", is still Bold and Clean here,
  which say what differs.

- **A short's kept/skipped state, persisted.** Skip it / Keep it on the
  workbench is a decision held in the page. Persisting it means a row per
  short per project, and the question of what a "short" IS as a stored object
  — today it is a line of the cut, graded on the fly, with no identity of its
  own beyond its block id. Worth doing with the export fan, not before it.

- **Footage-hours, generated seconds, and the plan set.** A PRICING decision,
  and the owner's: the design and the build denominate differently and neither
  contradicts itself.
  `design/one-take/Aldershot Settings.dc.html` prices in **footage-hours**
  (Starter $39 for 3 h), meters **generated seconds** as top-up-only, and shows
  a monthly spend cap. The build is consistently in **processing minutes**
  (Free 300 / Studio $29 for 1,200) with no generated-second metering anywhere
  in `src/` — landing, Settings and `PLANS` all agree with each other, and
  `checkCap` enforces the same figure Settings displays, which is the property
  that actually matters.
  What re-denominating would take: `PLANS` in `src/plans.ts`, the cap check
  that reads it, the two meters and their notes in `/settings`, four strings on
  the landing page, and a decision about whether a generated second is billed
  at all — `usage_events` has no row kind for one. It is not a refactor to do
  on a hunch about what the price should be.
  The spend cap itself IS now built and settable (28 Oct); it was enforced and
  unraisable before that.

  **Evidence from the market, 4 Nov: both denominators are in use and ours is
  the one that reads worse at a glance.** pausevfx.com ($15–$200/mo) counts
  the OUTPUT — "1 video is about 10 minutes of final edited footage" and
  "Only the finished edited video counts, not the hours of raw footage". We
  count the INPUT. Three hours of raw footage making one ten-minute cut is
  1 video to them and 180 of a free 300 to us.
  Ours is better over time and only ours can say "every re-cut, short and
  search from it costs nothing" — a second video from the same footage costs
  them another video and costs us nothing. But that comparison is doing no
  work anywhere: the landing page states our denominator and never contrasts
  it. Whichever way the pricing decision goes, the page has to make the
  argument, because input-metering looks like the worse deal until somebody
  explains the second cut.

- **Decisions that are rendered rather than described: mostly described since
  20 Dec** (src/otio.ts). The .otio now carries the captions as a track of
  their own, one generated clip per cue with its words, switched off so no
  editor draws an empty generator over the picture; the duck under a voice as
  an AudioVolume effect on the clip, keyframed from the same envelope the
  render uses; and a card as a generated clip carrying its words instead of a
  link to a file that doesn't exist. Still only in the render: the loudness
  pass and the levels matched across videos, and the .xml for Premiere, which
  says so in its marker. The history, kept: the .otio carried two
  tracks — V1 the cuts, A1 a voiceover — and the captions, the sound chain and
  the generated graphics are baked into the rendered file. The export panel
  and the file's own metadata both say so, which is honest and is not the same
  as being right.
  **It is invariant 1 applied to the cut and nowhere else.** "A cut is
  re-produced from rules + moments, never stored as an outcome" — and a
  caption burn-in, a ducking curve and a composited graphic are outcomes,
  stored. pausevfx.com, which has no invariants at all, applies the principle
  more widely than we do because its deliverable forces it to: the product IS
  a Premiere project, every zoom and SFX and caption arriving as its own
  adjustable track, so nothing it decides is allowed to be unexpressible.
  That is the lesson worth keeping: **the output format decides whether your
  decisions have to be describable.**
  What parity would take, roughly in order of cost: captions as a described
  text track rather than a burn-in (the container composites them today);
  the ducking as a curve on A1 rather than a finished mix (`src/loudness.ts`
  normalises the programme, once, after the mix); and generated pictures as
  referenced media with their cue-sheet entry attached rather than frames.
  All three are render-pipeline changes and the first one is the only one with
  a clear OTIO home, so this is a big item rather than a tidy one.
  Not urgent, and the reason is a real one: our export's advantage is not
  layer count, it is that every clip in it carries its quote, its source and
  its timing provenance — which no competitor's project file does, and which
  the panel now says out loud.

- **Per-source loudness matching: built 19 Dec** (container/levels.mjs). A
  cut playing footage from two or more videos (`matchLevels`, src/edl.ts)
  has each footage part measured after it is encoded; the parts of one video
  are taken together (energy-weighted by seconds) and every part of that
  video gets its one gain toward where all of them sit, held within ±12 dB
  and ignored under 0.5 dB; the programme pass still follows. Measured at
  render time rather than at read, because what matters is the stretch of
  each video the cut uses. The cut's note is the prototype's line again.
  The history, kept: the prototype's cut carries a note
  reading "Levels matched across 3 sources". The build says "Loudness set for
  the platform" instead, because the first is a claim this render cannot keep:
  `LOUDNORM` in `src/loudness.ts` normalises the PROGRAMME, applied once to the
  finished mix in `container/render.mjs`, whose own comment explains why
  normalising each part separately is the wrong thing to do. "Matched across 3
  sources" asserts a per-source pass that does not exist.
  To restore the stronger line: measure each source's loudness during the read,
  stage per-source gain in the EDL, and keep the programme pass after it. That
  is a render-pipeline change plus a new measurement, and it was not the thing
  to do immediately before building a container for the first time. Changing
  the sentence cost a line; invariant 4 cuts both ways, and a status line is a
  claim like any other.

- **Footage in a film: a clip you upload plays; the rest doesn't yet**
  (9 Dec 2026, `src/film-clips.ts`). Until this a film had no moving footage
  in it: a shot of you was a line-drawn figure and a shot from your archive
  was a card. Now a video uploaded on the page of a shot of you ("Upload a
  take") or of your archive ("Upload a clip") is that shot's picture: it
  plays in the player in step with the clock, and in the rendered file from
  its start for the shot's length, holding its last frame if it is shorter.
  The film reads the shot as filled. Taking it off deletes nothing. What
  isn't built, in the order it matters:
  - **A moment from your library as a shot: built** (9 Dec). The shot's page
    lists your moments that say the shot's words, with a search over their
    words and their videos' titles, and "Use this" puts one on the shot. It
    plays from where the moment starts, from the video's editing copy;
    nothing is copied or read again. Three limits. The match counts shared
    words, whole and exact, so "packed" doesn't find "pack" and a moment
    about the same thing in other words isn't offered; the meaning search
    the library already has would do better and isn't used here. Only the
    newest 600 moments are looked through. And only moments are offered, so
    a stretch of a video that wasn't laid down as a moment can't be picked.
  - **The clip's own sound: built** (9 Dec). "Use its own sound" on the
    shot's page: the clip is heard in the player and in the rendered file,
    the shot's line isn't played there and nothing asks for it to be
    recorded, and "Use my line instead" puts the line back as it was. Three
    limits. Its level is whatever the file's is: nothing brings it to the
    level of your recorded lines. What is said in it hasn't been read, so
    it has no captions and no claim can be checked against it. And the shot
    keeps its planned length: it isn't fitted to how long the clip talks,
    the way a recorded take fits its shot.
  - **Where in the clip: built** (9 Dec). "Start at" on the shot's page
    takes seconds, or minutes and seconds, and the player, the render and
    the page's preview start there. The clip on the page has the one
    player's bar, and "Start here" takes the start from where it is
    playing, so the moment is chosen by eye; the box is for typing it.
    **Where it stops: built** (9 Dec). "End at" and "End here" set where
    the clip stops, which is the shot's length: the time picked, less the
    start, to the nearest second, saved as the same rule the Length box
    writes. An end that isn't a second after the start changes nothing.
    When the shot is longer than what is left of the clip the page says
    so, and that its last frame holds. What it doesn't do: a shot is whole
    seconds, so the end can be half a second off the frame picked; and on
    a shot with a recorded line, a take recorded afterwards fits the shot
    to the voice again, as it does after any length set by hand.
  - **A cleared find plays in the cut: built** (9 Dec, `src/find-embed.ts`).
    A found shot that has been cleared, with no file of the person's on
    it, plays in YouTube's own player while the film plays: from the
    find's moment, for the shot's length, muted unless the shot's sound is
    the find's own words. Nothing is downloaded (invariant 9); the player
    header used to say nothing is played from a find, and now says why
    showing it in the platform's player is a different thing from taking
    it. The player is made only while the film is playing on that shot, on
    the no-cookie host, and sits above everything on the stage so nothing
    of ours is drawn in front of it. What it doesn't do: YouTube only (an
    Internet Archive or Vimeo link stays a card with a link); the film's
    clock doesn't wait for the player to load, so the first second of the
    shot can be black; a video whose owner switched embedding off shows
    YouTube's own message; the made film can't contain it, so the shot
    still needs a file to render; and it has been driven in a browser
    against a stand-in for YouTube, never the real player, which this
    session can't reach. Whether it should wait for the lawyer's read is
    the owner's call: it embeds, which YouTube's terms allow, and stores
    nothing.
  - **A shot can't be made "your archive" from its page.** Only shots the
    plan already calls archive, and shots of you, take a clip.
  - **95 MB a file**, in one request. A larger one is refused with where to
    put it instead.
  - **The file of footage from somewhere else: built** (9 Dec). A found
    shot, or one asked of Scout, takes a file on its page ("Upload the
    file") and plays it like any clip, labelled "Found footage, from your
    file". A found shot keeps its credit; a shot asked of Scout is credited
    to its find when it has one. Nothing is fetched (invariant 9): the
    person brings the file, and the page says it rests on their being
    allowed to use it. Three limits. Nothing checks the file is the footage
    the find links to: no match-back of its words, the way the one-video cut
    does for a brought capture. A shot asked of Scout with a file and no
    find has no credit and nothing says it should have one. And the To do
    list still sends such a shot to Scout or to the link box; it doesn't
    offer the upload.
  - **The film so far: built** (9 Dec). Every finished render of a film
    was already kept; the export page now lists them, newest first, each
    with its day, its length and what the film was when it was rendered
    (shots made, lines recorded: counted then and kept on the row). **And a
    kept copy each week** (9 Dec, `src/film-keep.ts`): a switch on the
    export page, off until turned on. The hourly sweep renders a film with
    it on when a week has passed since its last render AND something in it
    has changed since, one film a sweep. An untouched film is never
    rendered again. Not decided: whether this belongs to a paid plan; today
    anyone can switch it on, and each copy is an encoder run we pay for.
    The sweep's part has not run on the live site. Two renders can't be played side by side. And a
    render's file is never cleared, so storage for a long film grows with
    every render.
  - **Music under a film: built** (9 Dec, `src/film-music.ts`). One track
    of the person's own, uploaded under Rules. It is heard where the plan
    says: full on a shot with no words ("breathe") and over the credits,
    low under any line, not at all in a shot planned as silence; the level
    moves over half a second. The player plays it on the film's clock and
    the encoder lays it under the finished timeline from the same levels;
    it comes round again if the film outlasts it. Limits. One track for
    the whole film: no track per scene, no choosing where it starts. It
    fades out over the film's last two seconds, and the package's manifest
    names the file. It is mixed after the voice is brought to −14
    LUFS, with a limiter, so the file's loudness with music is measured
    and shown but not brought back to the target. The low level is a fixed
    share of the track's own, not a duck keyed to the voice, so it stays
    low through a pause in a line. A shot's page can now say what is heard on it —
    "Your line", "Music" or "Silence" — as a rule, with the line kept to
    put back (`HEARS` in `src/film-plan.ts`); what it can't do is give a
    line to a shot the plan made music, or say how long the music holds
    before the next line. Nothing
    cuts picture to the beat. And a
    library to choose music from waits on a licence.
  - **What happens between shots: built** (26 Dec, decision 100). **Next:**
    pictures judged against each other (two shots of the same face in the
    same place cut badly, and nothing sees it), breaths timed to a recorded
    line's own words where a take has been aligned, a short lone shot
    anywhere holding over into the next line as a title's does, and the
    same for cuts made from footage.
  - **A scene's own music: built** (22 Dec, `src/scene-score.ts`). A
    section told as one scene has slow synthesiser music written from its
    picture, in code: no model, no licence, no cost. Every sound is a thing
    seen or a line starting, and says which. The page and the encoder run
    the same source. A rule, on by default ("Music made for the film", and since decision 100 every section has it);
    the person's own track takes its place. Limits. One sound world and one
    set of chords for every scene; only sections that have a scene get it;
    it can't be downloaded on its own. A film that is one scene goes round:
    its music carries over the join. **Next:** music from a model, on the
    person's own key or through Cloudflare (Lyria, MiniMax and ElevenLabs
    are all in its catalogue, checked 22 Dec), as "Make music" beside the
    upload, with the price said before it runs.
  - **A photo as a shot: built** (9 Dec). "Upload a photo" on the page of
    any shot a clip can go on. It is the shot's picture as a still, with
    the slow push in a generated still gets, in the player and in the
    render; it is the person's own, so it carries no "Made with AI" label
    and the rule about generated pictures over claims doesn't touch it.
    The page uploads a copy no more than 1920 across, because the render
    sets a still into every frame. How it moves is chosen under Camera on
    the shot's page: slow push in, drift left or right, punch in to a point
    clicked on the photo, or still. Limits. Parallax and rack focus aren't
    offered: they need the picture's depth, and depth is only read for a
    generated picture. A photo that isn't 16:9 is cropped to fill the
    frame, from its middle, with no way to say where. A document (a page,
    a screenshot to read) is the same upload, and has **"Read it"** under
    Camera (9 Dec): click the lines to read, the camera moves in on them a
    little and everything above and below a band across them is dimmed, in
    the player and the render. The band is one fixed height (a sixth of
    the frame) and runs the full width: it can't be made taller for a
    paragraph, or narrowed to a phrase. Nothing reads the page's words, so
    it has no captions and backs no claim by itself. HEIC opens only where the
    browser can open it. Stock is a source of one library now (NASA's,
    below).
  - **Footage that already fits an empty shot: built** (9 Dec), the first
    piece of the collector. Each time To do is opened, the film's empty
    shots that a clip could fill are looked at against the library's
    moments, and a shot that a moment says at least two words of is listed
    first, under "Already in your footage", with the moment and a "Look"
    button to where it can be used. Nothing is put on a shot for the
    person. And "Yours to film" now has "Upload a take", to the upload on
    the shot's page. **And the film says when footage arrived** (9 Dec):
    a fit whose moment was laid down since To do was last opened (or since
    the film was made) is marked "New" in To do, and every other lens says
    "New footage fits N empty shots" with a way there. Opening To do is
    what stops it being said. **And when footage is read, every film is checked**
    (9 Dec, `checkFilms` in `src/film-fits.ts`): the twelve films most
    lately worked on are looked at against it, and a film it fits says so
    on its row in the projects menu until that film's To do is opened. The
    line lives in `v2_projects.next_action`, which had been null on every
    row. **And by email, for someone who asks** (9 Dec,
    `src/arrival-mail.ts`): a switch in Settings, off as it comes; one
    email when a read finds something new, naming each film still waiting
    with a link to its To do; at most one a day; the address never logged.
    What the collector still lacks: the check and the email have run in
    tests and never at the end of a real read, which needs the transcriber
    and the live mailer; the email is plain text; a read inside the day's
    window sends nothing and isn't queued (the next news lists everything
    still waiting); and the word match looks through the newest 600
    moments only.
  - **"Not this": built** (9 Dec). A fit in To do can be refused: that
    moment isn't offered for that shot again, the next best by words takes
    its place, and the read-time check doesn't announce it. For that shot
    only. What it doesn't do: nothing undoes a refusal from the page.
  - **Up to three moments for a shot: built** (9 Dec). A shot's choices
    are the moments near in meaning first, then the ones that share its
    words: three at most, each near enough by itself, none twice, none
    refused. To do names the first and says "and N more to choose from";
    the shot's page leads its footage with them, tagged "Fits this shot",
    so "Look" lands on the moment it named (before, a fit by meaning was
    often not on that page at all). Refusing the nearest by meaning now
    leaves the next nearest. What it doesn't do: a moment can't be played
    on the shot's page before it is used, so the choice is made on its
    words; and the three by meaning have never come from a real index.
  - **Fits by meaning: built** (9 Dec, `src/film-fits.ts`). Each empty
    shot is also looked up in the library's vector index, and the moment
    nearest in meaning is offered when it is near enough; it wins the shot
    over a word match. The answer is kept per shot and asked again only
    when the shot's words change or footage arrives, at most 24 shots an
    opening. **Not measured:** how near is near enough (`MEANT_NEAR`,
    0.68 cosine) was chosen, not set against labelled pairs, because there
    is no labelled set yet; it is strict on purpose. It has only run
    against faked machines: this session has no index to ask. The first
    run on the live site should look at what it offers.
  - **The length is the browser's word** until the render, which plays what
    the file really is. A clip the browser can't time shows no length.

- **A receipt, side by side, just the words: built** (9 Dec,
  `HAND_DESIGNS` in `src/film-drawings.ts`). A drawn shot's page has "Or
  draw it as": one press draws the shot in that design from its own line,
  with no model asked, and the one before is kept. A receipt takes its
  source and what backs it from the claim as it stands, and when that
  changes the page says the receipt on screen is out of date. What it
  doesn't do: side by side starts with its two sides empty, for the
  person to fill; a stale receipt is said on the shot's page only, so
  To do and the render don't stop for it; and "attributed" is a word only
  a person types.

- **Recording over the film: built** (27 Dec, decision 103), in place of the
  booth's own page; the two entries on the booth here say what it was. What
  it doesn't do yet: say a line reads differently from what is written and
  offer to change the line to it (the canvas's "You said it your own way");
  bring a quiet take up to the level of the others; and take a recording
  made on a phone's own recorder.
- **After the first voiceover: two things the first film taught** (asked for
  27 Dec: "upgrade the system in whatever we've learned here today"). A
  check that says where one person talks too long, or the film goes too long
  without you. And a long clip cut down by proposal: the pieces to keep and
  where your lines go between them, to accept, as the car wash was by hand.
- **The film showing its work** (the owner, 27 Dec: "like it is working with
  you… on all pages it is very flat"). Talked through and not decided: a
  change watched as it happens on the film; pointing at a shot and talking;
  proposals drawn where they would go.
- **The booth's count-in and its words: built** (9 Dec). Record counts
  three beats before the take starts, and the line's words light up at
  the pace the film plans with while it runs. What it doesn't do: the
  words follow a pace, and nothing listens for where the voice has got
  to (the canvas's follows the read); and the canvas's switch for shots
  following your voice isn't on this page, though a measured take
  already fits its shot (`src/film-take-run.ts`).

- **A machine's own words on a row** (found by the first real run, 9 Dec
  2026): fixed for renders, shorts, the two passes and Sketch
  (`src/plain-why.ts`). What is shown is a sentence someone wrote; the
  machine's account goes to the log as `[why] <where>: …`. **And the
  three routes that answered `{ error: err.message }` to the page** (9
  Dec): speech not heard, a voice not made, an upload that wouldn't close;
  a test fails if a route answers that way again. **And failed jobs**
  (9 Dec, `shownWhy`): a job's failure is stored as "ours: the
  machine's", and the stored text is read by `requeueTransientReads` to
  tell a busy machine from a broken file, so the row keeps it. The page
  doesn't show it: the cut page, a video's page, the room's finished list
  and the jobs the client polls show ours and what to do, or the whole
  text when all of it reads as a sentence. Scout's adapters write
  `fail_reason`, which no page shows.

- **NOT SO, 10 Dec: the pass does leave its reasons on the library's
  moments.** The note below was the first run's own mistake. Its step asked
  for a reason the instant the first moment existed, which is when the
  video has been read and before any pass has run; reading lays moments
  down with no reason by design. Asked after the pass that makes the cut
  (run `first-run/3`, real models), 2 of the 5 moments carried the pass's
  reason, which is `saveClips` annotating the span as it says it does. The
  step is in the right place now and nothing is listed as known. What is
  still true: a pass gives reasons to the moments it picked, so the three
  it didn't pick have none, and that is what "no reason yet" means on
  Highlights. The original note, kept because the 20-and-25-second
  observation in it stands:
- **A moment in the library has no reason after a pass over its video**
  (found by the first real run, 9 Dec 2026, `scripts/first-run.cjs`). A
  video is read and its moments are laid down by rule, with no score and no
  reason (`src/moments.ts`), on the understanding that a scoring pass fills
  them in (`saveClips`, "the pass annotates the span"). The real run uploaded
  a video with a sentence: the pass found two moments, cut four lines, and
  the cut's own lines carry the band and the reason ("Strong: both sides of
  the decision laid out"). The library's two moments for that video still
  had neither. A pass over one video writes to the cut's lines and never
  reaches `saveClips`, so Highlights and a later cut from the library see
  moments with nothing said about them. It belongs with "what a cut of one
  video is": if that cut becomes moments in the engine's order, this goes
  with it. The run lists it as known, and fails the day it starts working
  so the line gets taken off.
  A second thing the same run showed: the two moments laid down by rule were
  20 and 25 seconds, five and six sentences each, for a 45-second video.
  That is the whole video in two halves. The spans were sized off the
  prototype's sample (29 to 47 seconds a moment); on short footage that
  made a moment out of everything. **Fixed 9 Dec** (`momentSizes` in
  `src/moments.ts`): under three minutes of talk the least a moment runs
  is an eighth of it, never under six seconds, and the most is three
  times that; the same 45 seconds is five moments. Footage already read
  keeps the moments it has until it is read again.

- **A video's sound is measured; its fingerprint is now read, the rest
  isn't** (4 Dec 2026, decision 49; matching 10 Dec). The pass that makes the
  editing copy also keeps the video's loudness, pitch and audio fingerprint
  (`src/sound.ts`), and `spanSound` reads any span's loudness and pitch range
  off them. *Built 10 Dec:* when a video's sound is kept it is compared with
  the same person's other videos (`src/same-sound.ts`,
  `src/same-sound-store.ts`), each shared stretch of five seconds or more is
  a row, and a video's card on Footage says "Shares 0:38 with …". What is
  not built:
  - *Built 10 Dec, the rule:* "Use one copy of each moment: the one with
    the most lead-in" (`src/copies.ts`). The lesser copies in a cut's
    footage carry a tag, worked out each time the cut is computed, and an
    ordinary drop rule names it; a new cut starts with the rule when its
    footage holds a moment twice, and typing it adds it to any cut. Also
    built 10 Dec: the moment's Footage row says why ("“The stream” has 14
    seconds more before this.", `copySays`), and a cut whose footage has
    copies and no rule about them offers the rule in the conversation's
    column as a sentence it types (`copyOffer` in `src/ui/pages/cut.ts`;
    a rule that is switched off counts as an answer, so it is not offered
    again). Still to do there: the research's "starts after he explains why" flag
    for a clip kept on purpose; and its second and third tie-breaks
    (cleanest, the subject's own channel), which need things nothing
    measures. A one-video cut has no copies by definition;
  - **the fallback for a clip with someone talking over it**: word shingles
    over the transcripts (the research's step 2). Audio alone misses those;
  - **an index.** A read is compared with the 300 newest other videos, one
    small file each. Past that it needs the fingerprints indexed;
  - **the thresholds are choices.** Set on made-up sound. The research's
    Experiment 3 (200 hand-labelled pairs) sets them and hasn't been run,
    and the matcher has never seen a real re-encode;
  - **the same sound is not the same picture**: two cameras on one moment
    match, and so does one song under two videos. The research's "keep both
    when the video differs" needs a picture hash at read time;
  - *Built 10 Dec:* the calm-to-heated order, as a cut's order ("calmest
    first", `src/intensity.ts`), with the sentence on each moment for where
    it sits; and the standouts a cut left out (`src/standouts.ts`), two of
    the research's three kinds. *Built 20 Dec:* **kinds** without a model or
    vectors (`src/kinds.ts`): moments grouped by the rare words they share,
    named by the words most of each kind says, for up to 200 moments of a
    cut's footage; "One of each kind" keeps the hottest of each and takes
    out the rest, as a rule; and **the closer** proposes two of the
    research's three, each with its reason (the one unlike the rest, the
    latest recorded). What that leaves of Question 1: kinds by the
    transcript *before* each moment and by meaning (vectors), named by a
    model; the closer's third proposal (another voice answers), which needs
    who is speaking; the "adjacent moments may not share a kind" rule; and
    standouts **furthest from every thread**. *The thread map, built 20
    Dec* (`src/thread-map.ts`): the five biggest threads on the room's
    archive card, folded, each as the three moments most like the rest of
    it and the one least like them, each playing at its second. Measured by
    words (`typicalOf`), like kinds. Plans are not yet made from it (the
    research's Experiment 2 compares the two). The order is by a voice's
    loudness, range and pace and says so; whether a viewer feels that as
    escalation is the research's Experiment 1 and hasn't been run.
  Three things to know before building on it:
  - **Footage read before 4 Dec has no sound measured**, and one thing asks
    for it now (10 Dec): telling a cut to run calmest first sends that
    cut's unmeasured videos to be measured, eight at a time, as a job
    (`measureVideos` in `src/moment-sound.ts`). Nothing else does. Before
    that, nothing asked for
    it. `measureSound` measures such a video from its editing copy and is
    called by nothing; whatever first needs a library's sound has to ask, and
    has to say what it costs, because each one starts a machine.
  - **It has never run on the live machine.** CI builds the image and has it
    measure two tones (`scripts/check-sound.cjs`); real speech was measured
    only on a laptop, on synthetic voices.
  - **The per-source measurement the item above asks for is this one**: each
    second's level is now on file. The gain staging is still unbuilt.

- **Retiring a rule: built** (9 Dec). The prototype's rules pane offers
  "Does nothing now — archive it" on a rule that is on and matching
  nothing, and archiving there removes it from the list. A rule gone from
  the pane is a cut with an unexplained shape, so here it is retired: off,
  keeping its number, and listed under the others in "Retired rules",
  where "Bring it back" puts it among them again, still off. The verb on
  the offer is "retire it". What it doesn't do: only a rule that does
  nothing is offered the press (any rule can be retired through the
  route); and an explanation of why a moment is where it is doesn't name
  retired rules, since a rule that is off decided nothing.

- **Which recorded takes a revision would strand: counted, by deriving it**
  (10 Dec). This note asked for a `plan_beat_id` column on the cut's beats,
  written when a plan is cut. The counter-argument, and what was built
  instead: the cut's beats are re-produced from rules, so a column on them
  has to be kept in step on every recompute and is wrong the first time it
  isn't. What a plan beat owns is already stored and doesn't move — the
  moments it found. `takesByPlanBeat` (src/revise.ts) reads the cut as it
  stands: a moment belongs to the beat that found it, a line of the
  person's own goes with the moment before it, and a moment put in by hand
  belongs to none. The revise route now passes the real number to
  `priceRevision`, and takes on lines the plan didn't ask for are said
  beside the cost. Not done: a moment two beats both found is counted to
  the first; and nothing shows *which* takes, only how many.

- **The loop's second turn: built, one turn at a time** (10 Dec). A
  proposed claim is kept when it is made and can be taken
  (`src/revise-store.ts`): a new plan with the claim and the beats it
  keeps, the old plan left as it was; the moments only the dropped beats
  found leave the plan's keep rule and the cut is re-produced, as a pass
  that can be undone; the project's sentence becomes the claim; and Scout
  is sent again, briefed with it. Not done, and worth knowing:
  - **nothing stops the loop, because nothing runs it.** Each turn is a
    press. PASS-4's Q6 stopping rule ("two rounds with no change",
    Experiment 6) is for a loop that runs by itself;
  - **undo puts the moments back and nothing else.** The new plan and the
    project's sentence stay changed. Undoing a claim is its own act and
    isn't built: the old plan is in the table and nothing reads it;
  - **the new claim writes no new beats.** It keeps some of the old ones.
    What Scout finds for the new claim is on the board, not in the plan;
  - **the second run's price isn't shown before the press.** The button
    says Scout is sent; the first run's control doesn't show the ceiling
    either, and the spec says it should;
  - **a cut whose plan rule was replaced by hand is left alone**, and the
    board says the cut is as it was;
  - taking a proposal has run for real only where the cut was left alone.
    The path that changes the cut is tested and not yet seen in a browser,
    and no real proposal has been taken on the live site.

- **A video taken out of a cut** (built 4 Dec, more simply than this note
  used to ask). "Take it out" on each video in Footage's Videos tab, when
  the cut names more than one. The video leaves `scope`, the cut is
  re-produced from the rules over what is left, and the pass records the
  scope it had so undoing it puts the video back. The video is offered again
  under Add footage, and decisions made by hand about its moments stay as
  rules and apply again if it comes back.
  This note used to say the honest version was an `unattached_at` beside the
  scope, the video's moments shown struck through in Highlights, and the
  chips dropping a letter rather than renumbering. What was built doesn't do
  the last two, and the argument for shipping it anyway: invariant 6 is about
  not losing things, and nothing is lost here; a struck-through list of a
  video someone has just said they don't want in this cut is the thing they
  asked not to see. What it costs is real and is this: **the letters move.**
  Take out A and B becomes A, on all three surfaces at once, so they still
  agree with each other, but a note someone wrote saying "B 12:04" now
  points at another video. If that bites, the fix is the letter stored per
  video on the cut rather than derived from its place in the list.
  A cut with no scope (made from the whole library) has no video to take
  out, and says so.

- **The frame on a video row, and on a moment: built** (9 Dec). A moment
  in the room's Highlights is painted from its own second of the video
  (`paintMoments` in the client, the painter the Footage page already
  used): before, every moment of a video wore the video's poster, or
  nothing. A video's row shows its poster, and a frame of itself a second
  in when it has none. An external moment is never painted: there is no
  file of it to read, and there must not be (invariant 9). The painter
  also passes over a file it can't read at once, where each of its rows
  used to wait four seconds and hold back every picture after it. What it
  doesn't do: the frames are read in the browser each time the page
  opens, one at a time, and nothing is kept; a stored still per moment
  would be faster and is the encoder's job at read time, not built.

- **The film's booth films you: built** (18 Dec). "Camera + mic" beside
  Record turns the camera on before anything is recorded (the browser keeps
  the choice for the next line); the count-in is drawn over the picture, the
  line runs under it as a prompter lit at the film's pace, and REC counts the
  take. A filmed take is sent as the video the browser made
  (`src/film-takes.ts`, `takeFile`, `film_takes.mime`) and is its shot's
  picture, the same file heard as the voice, in the player and in the render
  (`src/film-player.ts`; the encoder's clip branch with the take as both). A
  file of yours put on the shot after the take wins, as the later choice; a
  newer sound take puts the planned picture back. Proven by a press with the
  browser's stand-in camera and a first-run step that compares the rendered
  frame with the take's own. *Layouts built 19 Dec:* "HOW IT SITS IN THE
  CUT" under the controls — Just you, You over the footage (the canvas's
  default: boxed top right, 30% wide at 4:3), Side by side (the picture's
  middle on the left, you on the right). Chosen before a take and sent with
  it, or changed after on a line with a filmed take, without recording again
  (`film_takes.layout`, `setTakeLayout`). The player draws it over the shot;
  the encoder lays it over the finished part (`inset`). Still not built: "Cut
  me out, over the clip", which needs a model to cut a person out; the
  film page's shot rows and counts still describe the planned picture under a
  filmed take; and the cut's own beat recorder below is still sound only.

- **The recorder's camera half, and every take kept.** `getUserMedia({ audio:
  true })` is what the build records with, and the beat now says so beside the
  control ("Sound only — no camera yet"). The prototype's recorder is a
  full-screen stage: camera or mic, a teleprompter, a countdown, layout
  options ("HOW IT SITS IN THE CUT" — full, corner, side by side), generated
  script drafts, and **every take kept with one picked**. The build stores one
  `media_r2_key` per beat, so a second take replaces the first — which breaks
  invariant 6 for the one thing in the product that cannot be re-made by
  pressing something. What it needs: a `takes` table keyed on the beat with
  the chosen one marked, the recorder writing a row rather than a column, and
  `runTake` aligning per take rather than per beat. The layout options need a
  compositor the render container does not have; the teleprompter and the
  countdown are client work on top of the bar that exists.

- ~~**An order rule over a cut of one video.**~~ Built 20 Dec 2026 (decision 53). A cut of one video with rules is its moments in the engine's order, as a cut from the library is: its rules' clip beats are the cut (`blocksForProject`, src/projects.ts), this video's moments come back the way another video's do, and the transcript is not drawn. Its rules run over its own video unless more is attached (`scopeOf`); before, they ran over the whole library and filled the cut with other videos' moments. A cut whose rules have never made it, or made it from the whole library, is made once from them when its page opens (`settleOneVideo`, src/assemble.ts). The kitchen fixture now runs one thread at a time with its headings showing, and the opening counts its moments and names the order. A cut of one video with no rules is still its transcript, struck by hand; the fixture has one of those too, for the editor's word checks. Still left: a hand move and an order rule on the same cut. Moving a block writes `block_order`, which holds over the rules' order, as it does on a cut from the library; nothing yet says so beside the order rule.

- **The reel is built for a direction, not yet for a sitting** (10 Dec). A
  finished direction's line has "Watch what it did": up to eight seconds of
  each shot that came back, in the film's order, then the canvas's closing
  line (`reelItems` in src/film-player.ts, `directionReel`). The canvas
  had two more reels: "Watch what you made today" at the end of a sitting,
  still not here, and "While you were away", built 20 Dec (src/film-away.ts). A direction that
  finished before this has no reel on its line. With two players paired on
  one page, only the first plays it. The Manual doesn't mention it yet.

- **What the Manual doesn't say yet.** `/manual` (src/ui/pages/manual.ts)
  ports design/canvas/Manual.dc.html with its two live examples, and says
  less than the canvas where the build does less: no prices or budgets for
  generated pictures, no cue sheet or ledger in the package, and the whole of "Ways to tell a scene"
  marked Planned (Scout's Traced was marked Planned too until 20 Dec; it is built) (a held shot, words that move, the speed ramp and the
  montage, with its glitch and countdown, are built; a montage is made of
  stills the person put on the shot, is pitched on a scene's page and not
  by a film-wide direction, and makes no sound; cut on the music it
  follows a tempo measured from clicks and noise and never yet from a
  real track; the ramp races a clock over a still and does not yet speed up a
  clip of the person's own under it, and it is pitched only where a
  shot's words name the stretch, so "since November" is missed. A
  motion graphic told as a ramp is the ramp, but To do still counts the
  drawing under it as not made). Each
  comes back into the Manual's copy when the thing it describes is real.

- **A generated shot: what it doesn't do yet, and what nothing checks.**
  (src/film-drawings.ts, doc 22 item 8.) Built: a still, chosen by a person
  on the shot's page, made by the account's maker, moved by the camera's
  five moves or, with its depth read, by parallax or a rack focus, and kept
  off claims and real shots in a film set to Strict.
  Fill offers the moments made to be felt as generated stills, and a
  direction that asks for generated pictures plans them. Not built, in the
  canvas: generated clips (Fill's third choice, and a direction's video),
  and a section named in a direction by its title. Known limits, said here so nobody finds them by surprise:
  - **The budget recommends; it never spends.** "A little" changes which
    of Fill's two ways is chosen to begin with and what a shot's page
    recommends. Nothing is made until Fill is pressed, and the limit is
    checked again then. The sum under the card prices stills at what one
    costs the account now; on the person's own key it says they are on
    that key and counts nothing. The canvas's "12¢" is its list price and
    is nowhere in the build. Its note's second half ("and where a licensed
    copy of something real is sharper") is left off, because licensed
    stock isn't built; "Where it shows" isn't offered for the same reason.
    The canvas's "Show me" beside the recommendation isn't built: the ways
    are listed right under it.
  - **Scene by scene offers a depiction on a drawing only.** The canvas
    puts three buttons on every shot still to make: keep it drawn, find the
    real thing, generate. Here a drawing gets the first and the third, and
    a shot meant to show something real gets Find the real thing and Paste
    a link, as before: a generated picture over a real shot can be chosen
    on the shot's own page, where the note about depictions is.
  - **A look is a sentence, and nothing checks what comes back.** Each of
    the five looks is one sentence to the maker (src/picture-makers.ts).
    Ours was asked for each once, from CI, and the pictures looked at by
    hand. Whether a keyed maker draws "clay" as an illustration or as a
    photograph of clay is unproven. Changing the film's look doesn't remake
    pictures already made: they keep theirs, the shot's page says which,
    and Generate another is how one is seen in the new look. A look said
    inside a scene with nothing there to generate changes nothing, and the
    conversation says so. One word is read more narrowly than the canvas:
    "paper" alone is not a look, because a film about the news says it all
    the time.
  - **Nothing here can see whether a globe's picture is a surface.** The
    maker is asked for the whole surface laid flat, edge to edge. If it
    draws a ball, or a scene, that is what gets wrapped, and it will look
    wrong; the person's eye in the walk-through is the check, and Generate
    another the fix. One shape only: a ball. A ring, a cylinder, a tilted
    axis and a full turn (which needs a picture whose edges meet) are not
    built.
  - **Nothing here can see whether a picture's depth was read right.** The
    reader (container/depth.py) is checked against one real still, in CI,
    inside the image: its shape, near as white, the Earth in front of the
    moon. For any other picture the check is the person's eye when the shot
    plays. A flat drawing with no depth in it reads as nearly flat, and then
    parallax does little and a rack focus brings the whole picture into
    focus at once.
  - **Parallax shows nothing behind a near thing.** The picture is one
    layer. The slide is small and the background beside a near thing
    stretches; on a busy background that can be seen. Layers — the near
    thing and what is behind it as two pictures — are not built, and
    cutting them from the depth alone was tried and was worse (decision
    48).
  - **Depth has never been read on the live machine.** The engine is
    tested, the real encoder has rendered both moves on a laptop, and CI
    reads a real still inside the built image. The live container has not
    been asked. A reading that fails there says so on the shot's page.
  - **The shot's page doesn't play the move.** It shows the still, the move
    chosen and the point; the move is seen in the player. A direction can't
    ask for parallax or a rack focus yet, and the cue sheet doesn't say
    which move a generated shot has.
  - **Nothing here can see whether a picture looks like a photograph.**
    Every maker is sent the house look, which asks for a flat illustration
    and says it must not look like one. Whether the maker obeyed is the
    person's eye in the walk-through. The export check therefore does not
    repeat the canvas's "none photoreal".
  - **The limit counts a picture when it is made.** The canvas says
    generated pictures are "only charged if they're still in the film when
    you export". That is a billing rule with nothing behind it yet, so Fill
    doesn't say it.
  - **A WebP picture in the render is unproven.** The encoder's SVG
    rasteriser draws PNG and JPEG set into a frame; whether the container's
    build reads WebP hasn't been tried. No maker sends WebP today — ours
    sends JPEG — and `sniff` would accept one if a maker started to.
  - **The acceptance render (`scripts/check-film-render.cjs`) has no
    generated shot in it.** The push was run through the real encoder by
    hand — a test card, 6 seconds, the first and last frames compared — and
    the plan it is given is pinned by test/film-generated.test.ts. A
    generated shot in that script needs a picture in local storage first.

- **Recipes: built** (9 and 10 Dec, `src/recipe.ts`). On a cut's Rules,
  "Save the recipe" keeps the rules that travel under a name, and "Use
  these rules on another video" takes them straight to one. A saved recipe
  is a row on Home under what to make; pressing it opens a new cut of
  whatever footage is attached, produced from those rules. Fixes by hand
  and rules that name moments don't travel; a video with nothing to cut
  from, or of which the rules keep nothing, makes no project and says
  which. Saving under a name already used replaces what it held, and a
  recipe can be taken off the list (the row stays). What it doesn't do:
  the canvas's "Change a rule later and anything built from it can
  re-render" (a cut made from a recipe is its own from then on); a recipe
  can't be renamed or looked into, only saved again; and the landing
  page's three mentions of recipes are still cut, so nothing public
  promises this yet. That is the owner's to put back.

- **Webhook handoff: built** (10 Dec, `src/webhook.ts`). One address per
  person, set in Settings. When a render of theirs comes out ready (a cut,
  a film, a short), a short JSON message is POSTed there: what finished,
  which project, how long it runs, where its page is. It is signed
  (HMAC-SHA256 over the timestamp and the body, under a secret made here
  and kept sealed), sent only to a public https site by name, and
  redirects aren't followed. Settings has a switch, "Send a test", the
  last thing that happened, and the secret on request. What it doesn't do:
  it says a piece is done and does not carry the file, and the page it
  links to asks who is asking, so "it posts for me" still needs a download
  the receiver can fetch; two tries and no queue of its own, so a receiver
  down for both misses that event (the DEFERRED note before this asked for
  the queue's retry and dead-letter rules, and that is still the stronger
  thing); one address, one kind of event; and no real receiver has had one
  yet, only a stand-in in tests and a name that doesn't exist in a
  browser. The landing page's FAQ still says you download the file. The
  `claims` check would now let it say "webhook" again; that is the
  owner's to put back.

- **The overnight queue.** Sold as a Studio feature by both the landing page
  and Settings, and never built: no caller sets a job's `overnight` flag,
  `queued_overnight` has never held a 1, and `editor-intake.ts` deliberately
  omits the button with the reason written beside it. Both pages stopped
  claiming it. Studio's honest list is three bullets, and that is the point —
  the pitch is that you pay for the minutes it reads.
  *What it became, built 20 Dec* (src/film-away.ts), as doc 21 part 9 says
  it would: the "While you were away" message. Opening a film after half an
  hour or more away, the conversation says "While you were away:" and a line
  for each shot something landed on since the last visit — Scout's finds
  (the night shift's, above all) and finished drawings and pictures, in the
  film's order, one line a shot — with one button, "Watch what changed", a
  reel of only those shots ending "That’s what changed. The rest of the film
  is as you left it." A shot a direction is working on or just finished is
  left to the direction's own "Done"; a link the person pasted is not news.
  Said once: the visit is noted on every load. Not built: the cut room's
  version, and the jobs-queued-for-later half (`overnight` is still never
  set).

- **Storage add-ons.** The design's line under the pricing table is "Need
  more room? Storage add-ons, or point sources at a bucket you own." There
  is no add-on: no price, no Stripe product, nothing that grants more room.
  The bucket half shipped and is the whole of what is true, so that is what
  the line says.

- **Stories and Supercuts as project kinds.** Both are on the landing page
  now and both are real things to ask for — the room offers them under "as
  your archive grows" and the intent parser routes them — but `ProjectKind`
  is `cut | reaction | essay | idea`, so a Story becomes a cut whose order
  rule happens to be time. That is the right first version and it means
  neither has a surface of its own: no date band down a Story, no count on
  screen for a Supercut, both of which the landing page's own cards promise.
  *What they show: built 19 Dec* (src/cut-marks.ts), as two rules rather than
  two kinds, so each is read and switched off in the rules pane like any
  other. "Put the day on screen when it changes." (made by "what happened",
  "as it happened", "a story") puts the recording's day lower left at the
  first moment and wherever the next was recorded on another day, in the
  zone the person asked from, the year only when the cut spans two. "Count
  them on screen." (made by "supercut", "every time", "all the times") puts
  "3 of 14" top right on each moment. The preview draws both over the video
  from the EDL route; the encoder draws them into the file. Still not a
  project kind of its own: a Story and a Supercut are cuts with these rules.

- **A public sample cut: it is in the Manual, and the landing page links
  there** (looked at again 10 Dec). This note was written against an older
  hero that had "Open the sample cut". The canvas's landing page (v77) has
  no such control: its hero is the sample film, and it ends on a link to
  the Manual. The Manual is public, and its "Rules make the cut" section
  is the sample cut made live by the product's own engine: three vlogs,
  four rules, a switch on each, sixteen cuts. So a signed-out visitor can
  already try a real cut, one link from the landing page. Putting that
  demo on the landing page itself would add a section the owner's canvas
  doesn't have, which is his to decide and not a port.

- **Finding the claims in a script: pointed at, not decided** (9 Dec).
  `src/film-claims.ts` said finding claims is a model's job and left it
  unbuilt. The counter-argument: most of what a script claims shows on its
  face. A year, a figure, someone's words, a "first", "only", "most" or
  "never" can be read with a pattern, for free, and the pattern can say why
  it pointed. So while a film checks its facts, To do lists those lines
  under "Might be claims" with the reason, "Mark it" and "Not a claim"
  (`src/film-claim-looks.ts`). It marks nothing by itself, and a refusal
  holds for the line in those words. What it cannot see is a claim in plain
  words ("the river used to run clear"). Nor does it read a clip's own
  sound, which has no words.

- **The script read for claims in plain words: shipped with sixteen
  labelled lines and no gate** (11 Dec). `src/film-claim-read.ts` is the
  other half: on a press under "Might be claims", the lines no pattern
  points at are read once by the classifying model, which answers with line
  numbers and one of four kinds; what it points at joins the list under a
  sentence of ours for the kind. CLAUDE.md asks that a model call be gated
  by an eval set. The counter-argument is the one the draft-in-a-box
  made: this answer isn't acted on. It marks nothing; a wrong pointer costs
  one "Not a claim" and a miss leaves the film exactly where the patterns
  left it. So it has a contract (closed answer, refused whole when it isn't
  the shape asked for, nothing of the model's words shown) and sixteen
  invented lines (`eval/claim-read.jsonl`) that the first run reads on the
  real model and reports, gating nothing. What is owed before anything
  ever marks a claim from this without a person: a real labelled set from
  real scripts, and the count on it. Also not done: it runs in the request
  (a script over 450 lines takes more than one press); the prompt has been
  read by one model; and "Check the facts" switched on doesn't start it,
  because it spends and nobody asked.

- **A film from a sentence shipped without its eval set** (10 Dec). Doc 22
  said a plan from a sentence "needs its contract and eval set first". The
  contract is there (`src/film-draft.ts`). The counter-argument on the eval
  set: an eval gates a model whose answer is acted on. This answer isn't.
  It lands in a text box as a draft the person reads and rewrites, no
  project exists until they press "Lay it out", the layout is the same
  rule-only code a pasted script goes through, and a fact the writer
  didn't have is a [check: …] the layout refuses. A bad draft costs a
  read. What an eval would still buy, and is owed before the draft is
  ever turned into a film without that read: whether drafts keep to the
  no-facts rule (a figure stated plainly, with no mark, is the failure
  nothing here catches), and which model writes them best. A first look,
  10 Dec (`scripts/probe-writers.ts`, three sentences on glm-5.3): at 8000
  tokens one draft in three came back cut off, so it is 16000 now; with
  room, three of three came back in the shape, 570 to 860 words in seven
  or eight scenes, each with three to five [check: …] marks, and none
  stated a figure or a quotation without one. A draft takes 35 to 45
  seconds. Three sentences is a look. Also not done: the writing gates
  are not run over a draft's lines. *Home, 10 Dec:* an essay sentence
  typed on Home with nothing attached and no footage in the library is
  sent to this page with the sentence in the box, because a plan's beats
  would have nothing to find. With footage, an essay sentence still makes
  a plan from the library first, which is where the build and the canvas
  differ: the canvas's Home answers every essay with the film.
- **The writing gates: five of eight, and one place they are used** (10 Dec).
  The research's Q8 mechanism is built for a space to camera
  (`src/line-gates.ts`, `src/thread-line.ts`): a word budget from the space
  and a pace, five candidates, code gates, one retry with the failing gate
  named, then "needs you". Not built:
  - **the three gates that are a model's**: "would fit over any picture"
    (the reranker against twenty other moments), the receipt (the judge
    answering that the footage backs the line), and the counterpoint count.
    Without the first two a line can pass and still be about nothing in
    particular, or say what the footage doesn't. So a written line goes in
    the box to be read, and is never placed or recorded for anybody;
  - **the person's own pace.** It is 150 words a minute for everyone. The
    booth and the takes know how fast someone reads and nothing carries it
    here;
  - **the shortening pass after a take** (the research's step 6), and each
    gate's pass rate being kept;
  - **run against the real model once** (10 Dec, `scripts/probe-writers.ts`,
    the sample vlogs' five threads on glm-5.3). The first run found the
    feature didn't work at all: the model spent its whole 2000-token budget
    thinking and every answer came back cut off, which a person would have
    seen as "the writer couldn't be reached". With room (now 16000): four
    threads of five got a line on the first go, 24 of the 25 candidates
    seen passed the gates, and the one failure was length. One thread was
    still cut off at 8000. It is slow: 21 to 72 seconds a press. Five
    threads is a look, not a measurement, and no other model was tried;
  - the gates are not yet run over lines written anywhere else (a film's
    script, a plan's beats).
- **The essay kit: built** (20 Dec, src/sketch.ts `ESSAY_KIT`; the upgrade
  list's second swing). Six designs of Sketch's own beside the canvas's
  fourteen, drawn in the same engine, moving, inside the frame: a post (who,
  what they wrote, typed in, when and how far it went), a headline (the
  outlet, the headline with a highlighter laid under its first line, the
  line under it, the date), a document (a page with the passage lit, then
  read out large), a map (pins dropped in order and joined: a diagram of the
  order, said to be not to scale), a name card, and two numbers counting up
  with bars. Sketch reaches for all six. A post's text, a headline and a
  passage read as somebody's words, so four in five of their words must
  already be in the shot, its line or its scene, or the drawing is refused
  as a made-up number is (`unbackedQuote`). A real post is
  read from its address now (decision 130). Not built: filling the others from
  Scout's finds, a map of real places, a picture in the name card, and the canvas's
  own drawings of any of them.

- **Finishing for everyone: first half built** (20 Dec, `citedDrawing` in
  src/film-player.ts; the upgrade list's fourth swing). A shot Scout found
  whose footage isn't here was a card saying what it shows and "Linked, not
  downloaded"; for anyone without the home downloader that was most of a
  film. It is now drawn as what it says: Scout's checked words, typed out as
  a quote, and whose they are under them, with its label and its credit as
  before, in the player and the file alike. A link the person pasted (nothing
  checked) and a find with no words stay cards.
- **Finishing for everyone: second half built** (21 Dec, src/scout-news.ts,
  src/find-card.ts). Scout searched only things said, so nothing could fill
  a headline card. News articles are a source now: GDELT's DOC API (free,
  keyless, the last three months, one search every five seconds, one more
  try after a 429), each article read from its own page where its
  robots.txt allows, headline first, as VTT through the same scan and
  word-for-word check as every transcript, and never kept. A find is drawn
  by where its words came from: an article's headline as the headline card,
  a passage as the document with it lit, words said as the quote with whose
  and when. Where Scout came back without a shot, the film page offers the
  libraries (searched already) or a drawing; a depiction is chosen on the
  shot's page. Tried live from CI on 21 Dec: 25 articles for a search, two
  of five read (one site turns bots away). Not built: posts (X's API is
  paid; Reddit's terms), a site's proper name in place of its address
  ("theguardian.com"), and a find from an article older than three months.
- **Database backups: checked** (21 Dec; the launch list). D1's own Time
  Travel is the backup; each deploy asks it for a restore point a minute old
  and one 29 days old and says only whether it answered
  (`scripts/check-restore.sh`). How to restore, and what it costs, is in
  doc 10. Not done: a practice restore, which overwrites a live database
  and so needs one made for it; a copy of the files in R2.
- **Long films: rendered** (21 Dec; the launch list's "render ten- and
  twenty-minute films"). The sample film, twenty minutes and forty-nine
  shots, was rendered whole on a two-core run of the encoder: 1200.07 s,
  the right length, in 56 minutes (11 to cut and join, 45 to finish the
  look). Two things it found, both fixed. A queue job gets fifteen minutes
  and the film's render waited up to twenty-five inside one, so a long
  render was cut off and started again from nothing: a job now hands the
  render on after eleven minutes (`StillEncoding`, src/encode.ts) to a new
  job that waits on the same render, within an hour in all. And the grade
  was most of the finishing time, because colorbalance goes through RGB:
  it is YUV now, the shadows' blue through a mask of how dark each pixel is
  and the grain on brightness only (src/house.ts), the same frame within
  one level in 255, the finishing pass 40% quicker. Not built: finishing
  each part as it is first encoded, which would take the second encode of
  the whole film away (the rest of the finishing time); a cut's export,
  which waits the same twenty-five minutes inside one job and is usually
  far shorter.
- **What went wrong: built** (21 Dec, src/site-errors.ts; the launch list's
  "add error tracking"). Every error that reaches the site's code is kept in
  `site_errors`, grouped by where it happened and its message with ids,
  numbers and references taken out, and counted: a request that threw
  (`app.onError`), a job that failed however it failed (`failJob`, the
  queue's catch, the dead-letter queue), and a page that threw in a browser
  (`/api/page-error`, five a page load, thirty an hour a person; a
  ResizeObserver settling and another site's "Script error." are not sent).
  No address, token, key or query string is kept; closing an account takes
  its id off its rows. The owner sees the last week under "What went wrong"
  in Settings. Not built: an alert when something new or loud appears (it
  is read, not pushed), and workerd's own "internal error; reference"
  lines, which are printed by the runtime and never reach the code.
- **The joins: built** (21 Dec, src/film-joins.ts; the upgrade list's
  twelfth swing, from the owner's "each shot looked great … but the full
  video had no flow"). A film-wide rule, on by default: a clip heard in its
  own sound comes in 1.5 s before its picture (the labs' Exhibit), rising
  under the shot before, and runs on after it, fading, 0.8 s under a picture
  with nothing said over it and 0.4 s under a voice; each only as long as
  the file has sound for and never more than half the shot it crosses into;
  none between two clips' own sounds, or into the credits. A still with no
  camera of its own drifts the way the shot before it was drifting. The
  player plays the carried sound from the clip's own file on the film's
  clock; the encoder lays it before the clean-up and loudness pass (laid
  after, it came in 10 dB under the clip; measured on the encoder locally,
  21 Dec). Each shot's page says its joins. Not built: a J-cut between two
  of the person's own lines (one voice, so the research's "on speaker
  change" doesn't call for one), match cuts (the research's "frame
  embeddings as suggestions"), a sound bridge of music across a section's
  cut, and cutting on motion within a clip.
- **The house look: built** (20 Dec, src/house.ts; the first swing of the
  upgrade list, "a level of quality that is just there from the start"). A
  film-wide rule, on by default: a cool light from the top left, a fainter
  violet one from the bottom right and the edges taken down, laid over every
  frame as one SVG (the encoder rasterises it once; the player lays the same
  SVG over its stage); a grade (a touch more contrast, a touch less colour,
  shadows nudged blue, highlights left alone, no amber) and a fine moving
  grain; each section opening with its number and title, low on the left,
  for 3.2 seconds, faded in and out (not on a section shorter than that);
  a rush of air into each section after the first, 0.35 s before its cut;
  and, when the film has no music, a quiet low bed of four sine waves that
  ducks under the voice. The sounds are made by the encoder from noise and
  sines, so nothing is licensed. Switched off in Rules or in words ("drop
  the house look", "no grain"). Not built: the player plays neither the
  rush nor the bed; the frames under the finish are still drawn on flat
  near-black (the finish lights them); the cut room's renders and shorts
  don't get it; and no one has watched a long film with it.
- **The director: built** (20 Dec, src/film-director.ts; the upgrade list's
  third swing). "Direct the film", beside Fill, reads every line of the
  script at once (forty shots a call, each part told what the parts before
  it decided) and says for every shot still the script's "A drawing for …"
  what is on screen: a graphic Sketch draws, something real Scout goes out
  for, a labelled depiction (only where the film may have one: a maker, a
  budget that spends, not Strict) or the line itself as words that move.
  Its answer is read closed (known ids, a known choice, a sentence, and no
  quotation the line doesn't have), then held to rules in code: words only
  for a line of sixteen words or fewer, once a section, never twice
  running; a depiction at most one shot in four; something to find at most
  one in three, spread. Each decision is a shot rule, as the shot's page
  writes it; shots the person changed are left alone. It runs as a job and
  says what it did in the film's conversation. Not built: shorter shots
  (a script's shot is still up to eighteen seconds), music cues, a
  direction from the conversation ("direct the film"), and doing it when a
  film is made from a script without a press.
- **Integrations, in one place: built** (21 Dec, src/service-keys.ts; the
  tenth swing). Settings has one Integrations section: Claude's key first,
  then the picture makers, then the libraries (Pixabay, a new key per
  person, checked with Pixabay before it is saved and sealed like the
  rest), then what can't connect and why: Epidemic Sound gives its API to
  approved partners only, so it says to bring a downloaded track as your
  own music; YouTube, Twitch, Vimeo and a picture-to-video provider say
  "coming later". Every key that is on has Test it, which asks the
  provider again and saves nothing. Pixabay is a third library on a
  shot's page, on the person's own key (src/stock-pixabay.ts): photos and
  videos from the same search box, only Pixabay's own hosts shown or taken,
  what is used read again by its id and copied with its credit and the
  Pixabay Content License beside it; with no key, one line says where to
  add one. Not built: the picture-to-video provider, the channels.
- **Bring your own key, reaching the writing work: built** (21 Dec,
  src/models.ts ON_KEY; the owner's call that the site never pays for
  anyone's Claude, so there is no production key). With a person's own key,
  the director's pass, Sketch's choices, arranging and rules run on Claude
  Sonnet 5.5, beside the load-bearing judge, classify and direct on Opus;
  Scout's reasoning upgrade takes the key too. Route, name and read stay on
  the models measured best for them. Not measured against the eval sets on
  Claude: CI has no key (an EVAL_ANTHROPIC_KEY secret would let it). A chat
  reply the open model wrote says so under it, not kept with it.
- **An essay from one sentence: built** (21 Dec, src/film-crew-send.ts;
  the upgrade list's ninth swing). A subject typed in the room's box goes
  straight to a film's first draft, asked for as the page opens (no "Which
  video?", no second press); the person reads it. "Lay it out" with "Then
  direct it and fill it" (ticked for a draft, offered for your own script)
  makes the film, has the director decide every shot, and once that job is
  finished sends the crew out exactly as Fill does with nothing chosen:
  drawings and Scout, never a generated picture. Sending the crew moved to
  its own module so the queue and the routes share it. Not built: a subject
  with footage in the library still goes to the plan and its loop, as
  before; the claims are read and backed only as the film's own steps do.
- **One box, three doors: built** (21 Dec, src/door.ts, src/door-run.ts;
  the upgrade list's eighth swing, as the owner chose it: "one box that
  reads what you bring", over clipping as the only front door). Under the
  room's box a line says what it will make as you type or attach: a video
  with nothing typed is your shorts, a script is a film, a subject is an
  essay. A script goes straight to a film, with no "Which video?". A video
  with nothing typed is marked on its source; when it has been read a cut
  is opened from it, and its page goes once to that cut's Shorts at the
  best ten, where "Make these" renders the shortlist in one press (still
  nothing renders until it is pressed). The page reads the box with the
  server's own reading, built from the same words. The landing page says
  the same three doors under its heading, before anyone signs in
  (src/ui/pages/landing.ts, DOORS). Not built: a box on the landing page
  itself that carries what was typed through signing in.
- **The cut's conversation, in words: built** (21 Dec, src/cut-chat.ts;
  the sixth swing's second part). The cut's box used to send every
  sentence to a pass, so "what do you think of the opening?" ran as an
  instruction and came back "no matches" after a reload. What asks for a
  change still runs as a pass, exactly as before: a sentence the cut's own
  patterns read as a rule, a request ("can you…"), or one that starts with
  or holds a change ("cut", "keep", "lead with"). A question, an opinion or
  a remark is answered in words, streamed into the conversation as it is
  written, and kept beside the passes in the order it was said (table
  cut_talk, cleared when an account closes). The reply is told the cut's
  kept lines, its rules, its length and the conversation so far, passes
  included; a quote in it that isn't in the cut word for word is said not
  to be. Not built: a reply can't offer a button, and the room's Ask
  (questions to the whole library, answered with timed lines) is its own
  path still, by design, because its answers carry receipts.
- **Progress you can watch: built** (21 Dec, src/job-steps.ts,
  src/ui/pages/at-work.ts; the upgrade list's seventh swing). Every slow
  job says its step as it goes, with a measured count where there is one:
  a loop round ("Looking for each beat in your footage: 7 of 24"), the
  director ("40 of 120 shots chosen"), Sketch ("Drawing: 7 of 15 shots
  done"), Scout phase by phase ("Searching: 14 searches so far, 6 sources
  read"), and measuring sound. The film page says who is at work and the
  step each is on, with a bar for a counted step and how long it has been
  at it; the plan page and the Scout board now keep themselves live the way
  the film page does, where before they said "come back to this page".
  Sketch draws four shots at once; generated pictures stay one at a time,
  because the month's limit is checked before each is made. A test fails
  when a job in the queue neither says its steps nor says why it is quick.
  Not built: the loop's rounds are not run in parallel with each other (a
  round's beats already are); partial results of a round aren't shown
  until it ends; and the cut room's own jobs were already stepped and are
  as they were.
- **The conversation, streamed: built** (20 Dec, src/talk-stream.ts,
  src/film-chat.ts; the upgrade list's sixth swing, first part). What the
  film's conversation catches still goes its own way — a rule switches, a
  direction is planned, a question about the footage is answered with timed
  lines. What it doesn't catch, which used to get "I didn't follow" or
  "Noted", is answered in words, streamed into the conversation as the
  model writes them (POST /p/:id/film/chat, server-sent events), then kept
  with what was said (a remark still kept as a note). The model is told the
  film as it stands (claim, scenes and lines up to about 9,000 characters,
  shots made, voice recorded), the last ten lines of the conversation, and
  the words and buttons that act here; it can't change anything itself.
  Claude on the person's own key or ours, otherwise glm-5.3 with its
  thinking kept low (the reasoning default took 250 seconds to say one reply
  on the first real run); a stream quiet for 30 seconds is called stopped. A
  reply that ran out of budget says so at its end. The form without script
  still posts to /film/talk as before. Not built: the cut room's
  conversation (`/api/ask`) is still the old one; a reply can't propose an
  action as a button (it says the words); and the reply isn't told the
  Scout board or the finds.

- **Traced: built** (20 Dec, src/scout-trace.ts). After each verify step a
  quote verified in a compilation or a re-upload is matched against the
  other verified quotes of the run — the same unbroken run of at least five
  words, and six tenths of the shorter quote — and linked (`original_of`) to
  where it was first said: past another copy to its original, a non-copy
  over a copy, then the earliest. No model. The same step writes every
  verified moment's credit (`scout_attributions`), which nothing had
  written, so Before you post said "No credit written" for every Scout clip;
  a traced copy's credit is the chain ("Source: the stream · via the
  compilation", linked to the original) and is rewritten when its original
  turns up later, with a removal left standing. The board draws a copy not
  yet traced with the gold TRACE chip and says so, and a traced one with
  where it was first said and "Open the original at". Across runs and
  people, the shared index below does the matching. Not built: the reduce step's model-proposed duplicates (`parseReduction` is
  still not called by the run), a person's own edit to a credit (nothing
  edits one yet, so the rewrite overwrites only automatic text), and the
  traced compilation's lower originality in triage (`originality`'s
  `traced` flag is never passed).

- **Scout sent to source a claim: built; what he finds is offered, not
  judged** (10 Dec, `src/claim-scout.ts`). An unbacked claim on the
  Argument tab has "Send Scout", with the run's ceiling on the button. One
  run of its own kind for one line; what he verifies is listed in that
  line's claim box to pick from. Not done:
  - **nobody says whether a find backs the line.** He verifies that the
    words are in the source. Whether they support the claim is the
    judge's, and here it is the person reading them;
  - **one line a run.** Sending him for every unbacked claim at once is
    not offered, since each run may spend up to its ceiling;
  - **never run for real.** Pressed locally, where the run queues and
    nothing answers it; no claim has been sourced on the live site;
  - *Built 10 Dec:* To do says when he came back. Once at the top,
    counted across the film ("Scout came back with something to read for
    2 claims. He looked for 1 more and found nothing."), with the way to
    the Argument; and on a claim's own row, where its button becomes
    "Read them". The top line is there because a claim's row is in To do
    only when its shot needs nothing else. Not seen with finds for real:
    locally a run never answers, so only "found nothing" was looked at.
- **Scout's ceiling is on every button that sends him** (10 Dec, doc 18
  §1: "max spend (default $1.50, shown before Run)"). The cut's Send Scout,
  the Argument's, and "Take this claim and send Scout again" all read one
  string off the budget the runner is held to (`SCOUT_CEILING` in
  `src/scout-stop.ts`). Not done: it is the ceiling, not an estimate. What
  a run is likely to cost, from what earlier runs on this library did
  cost, is not said anywhere; and a direction on a film already says its
  own cost, by its own route.
- **How a source stands: said, not judged** (10 Dec). Doc 22 said the
  canvas's verdicts "wait on the verdicts, which nothing here has yet", and
  meant a judge. The counter-argument: the canvas's three words describe
  the source, and the person giving a source knows what it is. So a receipt
  can carry Confirmed, Secondary only or Attributed because whoever gave it
  said so ("What kind of source it is" on the claim's form), and the line
  about who checked stands under it unchanged. A drawn receipt on a
  viewer's screen reads "Attributed" from it and never "Checked": that word
  is still only Scout's. Left for later:
  - a verdict the build works out (it opened the source, the words are
    there, and it is the original). Judge's, with Scout's fetch;
  - the public receipts page (`/r/:token`) doesn't print the standing.
    "Confirmed" beside "Nobody checked this against the source" reads as a
    contradiction to a viewer who doesn't know whose word each is, and
    that page needs its own sentence for it;
  - a source may now be a name with no link (a page of a book). Nothing
    looks the name up.
- **The sample's nine unplaced fact-check rows** (10 Dec). The canvas hangs
  its 34 rows on scenes; a claim here is a line. Twenty-five rows are a
  line and are seeded (`src/sample-claims.ts`). Nine aren't said by any one
  line (3, 4, 10, 19, 22, 26, 30, 31, 34) and wait on a claim that belongs
  to a scene, or to more than one line. And a sample that was already
  checking its facts before this gets the seeds only if the rule is
  switched off and on again, and only if no claim was ever marked on it.

## The two model numbers nothing re-measures (15 Nov 2026)

Found by the invariant 2 audit and left deliberately, because the fix is a
design decision rather than a hole to patch.

Nearly every number in the product is measured on our side: `matchScore`
against the word-level transcript, `triage_score` from six locally computed
components, `coverage` rebuilt from rows on every read, loudness and length off
the finished file. Two are the model's own.

- **`score` (0–100)** — asked for in `src/score.ts`, clamped for range in
  `src/grounding.ts`, stored on `v2_clips.score`, and never recomputed. No
  percentage reaches a person, so invariant 3 holds — the comment in
  `src/ui/pages/cut.ts` records that it used to be `${b.score}` in a badge —
  but the WORD somebody reads (Strong / Worth a look / Long shot) is a direct
  function of an unverified model integer against thresholds `src/shorts.ts`
  says in its own comment are "not tuned".
- **`heat` (0–2)** — same call, never rendered, and it has teeth. `heat >= 2`
  is the `strong` tag, and `src/rules.ts` forbids the cap rule from dropping a
  strong moment. An unverified model integer decides which moments a rule may
  not remove.

**Why this is not fixed in passing.** A band has to come from something, and
every honest alternative is larger than a patch: derive it from retrieval's own
agreement (the judge already answers backs / related / unrelated, and
`src/plan.ts` already derives "thin" from exactly that), or from Phase 0's
labelled set, which is the thing that would let the thresholds be tuned rather
than asserted. Both are the same piece of work — the band stops being the
model's opinion and becomes a measurement — and the second one is already on
this list as the gate for everything else about retrieval.

**What leaving it costs.** A moment a model liked for no reason reads as Strong,
and the cap rule protects it. The receipt beside it is still true, because the
receipt is the line that caused it rather than the number — so a person can
read the reason and disagree with it, which is the whole point of invariant 3.

## Scout v2 and v3

- **Companion desktop app** (the founder's earlier Windows tool reborn) and a **browser extension**: open the source at the in-point, tab-capture to the out-point plus a handle, upload with the moment id attached. Positioned as capture for the user's own lawful use, never as a downloader.
  *Half built 16 Dec 2026, for the owner (decision 51): the home downloader* (`src/home-fetch.ts`, `src/home-fetch-agent.ts`), ported from Canopticon's. Settings → Your computer makes a key and shows one line to paste into PowerShell; the program then asks for work each minute. Every shot of a film that wants something real and has a find (Scout's, or a pasted link) but no footage goes on its list when the film or the shot is opened; the program fetches the stretch from three seconds before the find's words to four past the shot's length (at least 15 s, at most 3 min) with yt-dlp, and uploads it in 20 MB parts; it lands on that shot only if the shot is still waiting for that find, playing from the words, credited to the channel, labelled "Footage fetched by your computer" and "not cleared for publishing". *The cut room's missions, 17 Dec:* opening a cut puts its open ghosts on the same list; a finished fetch becomes a source in the library (`origin 'fetched'`, `starts_at_s` where the stretch starts in the video) and is read like an upload, and the match-back allows for that start before it calls the ghost in hand. The ghost's row on the Footage lens says where the fetch is, with Try again. *What it is not yet:* the browser extension; a Mac or Linux program; a way to see the program's log from the site; opened to anyone but the owner. The PowerShell itself has not been run by any test here: the auto-mode check refused downloading PowerShell into this workspace, so its protocol was proved with a stand-in that speaks it, and the script was compared line by line with Canopticon's, which runs.
- **Standing queries and the night shift**: saved beats run on a schedule against new uploads, clips (timed to VOD expiry) and episodes; a morning briefing that also reports "nothing found"; a hard nightly budget per user. "She contradicted her March statement today — here's the clip." **Built 20 Dec for a cut** (`src/scout-night.ts`): "Look again every night" on a cut's Scout board runs its sentence again in the hourly sweep that falls at 08:00 UTC, three cuts a person a night at most, the longest waiting first. The board opens with what the night found that no earlier run of the cut had (sources it hadn't seen), or says it found nothing new; a night that found nothing doesn't replace the board's last finds. A film's night look is Fill's, for the shots still waiting for a find, so what Scout finds lands on those shots as it does when Fill is pressed; a film with none waiting is left until the next night. Still left: a nightly money budget per person beyond each adapter's own daily cap, uploads and Twitch clips as things to watch, and the briefing anywhere but the board.
- **Expiry rescue**: "a moment matching your thread is in a VOD expiring in 3 days."
- A shared index of public-source pointers (quote hashes → original) as the network effect; never briefs, conclusions or which entity a user is investigating. **Built 20 Dec** (`src/quote-index.ts`). After each verify step every quote verified in an original public source (not a compilation or re-upload, never a source whose transcript is the person's own) is filed as a pointer — platform, video id, second, channel, title, date — and its five-word stretches, hashed (16 hex of SHA-256). The two tables have no column for a user, project, run, beat or brief. A copy no row of its own run traces is looked up: the pointer sharing at least six tenths of the shorter quote's stretches (an unbroken run of n words is n − 4 stretches), never the copy's own video, most stretches then earliest. The find is traced to it (`scout_traces`, never `original_of`, which would point at another person's row), its credit becomes the chain and the board draws it as Traced. Not built: "Dossier first, internet second" — Scout does not yet ask the index before searching; the stretches are exact, so a transcript that words the same speech differently (two caption tracks) does not match; and nothing is ever taken out of the index.
- ~~**A mission from a row nobody could read**~~ Built 20 Dec 2026 (decision 54). "Make it a mission" on a crowd or trace row asks the owner's computer to fetch the stretch around where the crowd points (`queueRead`, src/home-fetch.ts); the file goes into the library like an upload and is read, and then the row's quote is checked against those words, shifted to where the stretch starts (`verifyReads`, called from src/ingest.ts). A quote that is there makes the row verified, and Attach then puts it in the cut; one that isn't makes the row say NOT IN THE SOURCE. The board says where each read is and offers it again only when the fetch failed. Still left: everyone but the owner gets a line saying the video publishes no transcript, until the home downloader is open to others (decision 51).
- **Risk tiers for a cut about a named person** (the research's risk
  question). *Built 10 Dec, Tier 1 for clips* (`src/confirm.ts`): say "I
  confirm every clip before it goes out" and it is a rule; the Footage tab
  lists each moment in the cut with "I've watched it"; the render, the
  .otio and the XML are refused, with the count, while one is unconfirmed;
  a moment whose span changes is unconfirmed again. *Not built:* the lines
  ("every line that says something about him" needs something to say which
  narration characterises a person); the context lint (starts at a
  sentence boundary, includes the sentence before); right of reply (a "his
  side" beat proposed from the library); Tier 2 (lint and sample thirty of
  the pool behind "constantly") and the frequency sentence, which wait on
  frequency claims existing; the cap of forty characterising lines. A
  short's own render and the film room don't ask: the rule is a cut's.
- **"internal error; reference = …" in the dev server's log** (seen since
  the first real runs; looked at 10 Dec on two more). Not found, narrowed.
  The lines are the dev server's own, with no stack and none of our tags,
  and nothing in `src/` prints a bare error. They come in a burst straight
  after a queue job that called a model, and never after one that didn't:
  three after a video is read, three after Fill made two drawings and one
  picture, three after a take was measured. Every job still finished, every
  file checked out, and no page threw. That pattern fits the remote proxy
  `wrangler dev` opens to serve `env.AI` (the first run is the one place
  the dev server runs without `--local`), which would make it noise from
  the test rig and not something the live site does. It is not proven:
  proving it needs the live site's own log for one model-using job, which
  nothing here can read. The workflow now prints what was happening around
  each one.
- **A ghost that plays, and one placed by what it means.** A find put in a cut is drawn in its thread (src/ghost-place.ts, 3 Dec 2026): after the last line of the thread in the cut that says the most of what it says, with the shared words as the reason, and after the cut when nothing can choose. Three things the canvas has that this doesn't. **It doesn't play**: the canvas's cleared clip plays from its own link with the show's name on screen; here nothing plays a find, a render is refused while one is in the cut (`ghostRefusal`), and so are the timelines for another editor (.otio, XML, the markers EDL). Playing one needs the player taught an embedded source at a moment, per platform, and the render taught what to do where it sits. **It isn't in the length**: the canvas counts a clip from outside in its thread's moments and in the cut's time; here the heading's count and the cut's length are the person's own footage. **It is placed by words**: a find that makes a thread's point in other words shares none with it and stays after the cut. Placing by meaning is the library's other retriever (`searchMeaning`) asked about the cut's threads; it wants the find's words embedded, which nothing does yet, and a way to say the reason that isn't a score.

## The Dossier, further

Living timelines with event extraction (only as suggestions the user accepts); the discourse map ("who else quoted this"); coverage maps as the completeness game; a persisted community-vocabulary lexicon per subject.

*First slice built 20 Dec* (`src/dossier.ts`), on a cut's Scout board, folded at its foot as "The dossier": **When it was said** lists every verified find by its source's publication date, a month to a heading, undated last (labs/DOSSIER.md's "v1 as a derived view", no event extraction); **What each beat has, by year** is beats × years with a count a cell, empty years kept, at most eight years across with earlier ones folded into the first, and a beat with nothing says "Searched N times, nothing found" or "Not searched yet"; and an original's row says who else carried its words ("Also carried by …"), from the copies this run traced to it — never another person's. Not built: an entity page (there are no entities — this is per cut), event extraction, the coverage cell that launches a scoped Scout run, threads with counts, open loops, the growth line, and *Check consistency*.

## Elastic length and liquid video

*The one control: built 19 Dec* for a cut made by rules — "How long" at the
top of the Rules tab, a slider from 15 seconds to the cut's full length in
fives. Letting go sets the cut's length rule (the one "keep it under two
minutes" makes, same words, same name) and the cut is made again from its
rules; the end switches the rule off. The rest of this paragraph is not
built: no pre-rendered variants. (A cut of one video with rules is re-solved
like any other since 20 Dec, decision 53.)

One control from 15 s to full length, re-solved from the stored policy; canonical variants pre-rendered; locale and reading-level variants with type and captions composited client-side; packaging personalisation (hook, thumbnail, length) before any change to substance; a publish kit (transcript, chapters, clip markup, provenance manifest, cut ledger); an agent endpoint exposing `search_moments`, `get_clip`, `get_receipts` with the integrity envelope enforced server-side (*built 20 Dec without `get_clip`*: src/agent.ts, a key from Settings → Agents, read-only GETs under `/agent/v1`, receipts only as a published page's link — see docs/decisions/claude-skill.md's second amendment) (spiked 28 Oct — see `docs/decisions/claude-skill.md`, which recommends dropping `render_variant` and never exposing an edit tool: an agent that should change a cut should propose a RULE, the way the product does). An open "liquid video package" spec is the big swing.

## Generation

Real-time generated inserts (always labelled), explainable reconstructions quarantined as illustration, a style LoRA on the user's approved frames (never on reference artists), a generation marketplace routed per shot to the cheapest provider that passes the critic.

## Notes intake (parked, 16 Oct 2026)

Paste your own research — notes, links, an article — before an Essay's plan, and it pulls out possible points, quotes and fetchable clips, each with Add / Skip; what you add seeds the claim and the beats. Useful for essays, optional for everything else. It existed on the retired Home (`archive/rooms/`) and was deliberately not carried into the room.

## Tabled — not the direction

- **A voice profile, style profile, preference-trained "voice" model, or voice clone.** Light editing of a plain-register draft is enough when the material is facts plus argument. Revisit only as a per-account feature if the SaaS needs it.
- An always-on contradiction engine (the scoped, human-confirmed report stays).
- Viewer-driven branching; thumbnails and titles beyond promise-checking from the claim (no evidence worth building on yet).

## Research still worth commissioning

1. **A legal and policy pack** — fair dealing (Canada) and fair use (US) for react and commentary; privacy and consent for footage of other people; provider terms on calling APIs with a customer's own key; EU labelling in practice. Read by a media lawyer.
2. **Audio ingest measured on speech under game audio and crosstalk** — denoise, de-reverb, intelligibility scoring, ducking tools.
3. **The pre-production ladder, observed** — ten real briefs through the plan flow, watching where people actually stop.
4. **Competitor pricing** — Opus Clip, Captions, Kapwing, CapCut, InVideo, HeyGen, Synthesia, Pictory — before prices are final. *Read 10 Dec: `docs/research/COMPETITOR-PRICES.md`. Seven of the eight came from other people's write-ups; each company's own page still has to be opened before a price is set.* Three read since (produce.so, kino.ai, pausevfx.com) and the pattern is worth more than the numbers: each one counts OUTPUT, keeps the NLE, and ships no provenance of any kind. Pause's terms are the sharpest version — it adds music "picked for the vibe", names no licence for it, and says "You are responsible for the content you edit and for any music, footage, or fonts you use". It adds the asset; you carry the claim. Invariants 4, 8 and 9 are the whole differentiator and nothing in this list competes on them.

Already answered; do not commission again: retrieval, the gavel problem, visual supply, formats, the edit engine, strategy, Scout, the Dossier, sources, operations.

## What a cut takes, in sentences (10 Dec 2026)

Built: `src/cut-takes.ts`. A cut with missions in it says, at the top of
"From outside your footage", how many of its clips are footage in hand and
how long that runs, how many files are still to bring and from how many
places, which can only be linked because the source's offer has passed, what
the cut runs if it stops here, and the person's own record once they have
five missions behind them. Counted, no model.

Left: the research writes these about an **angle** (a video that could be
made). The slate exists (`src/angles.ts`, "Other ways to build this" on a
plan), and since 20 Dec it is ordered as the research has it: yours first
(the plan as it stands, priced like the others), then up to three others by
how much of each is already your own footage (`slateOrder`). What it says
per angle is the band and its line, not yet these sentences.

**The loop: built 20 Dec** (`src/loop.ts`; research pass 4, Question 6). On
a plan, "Keep looking for a better angle" keeps three others alive beside
yours. Each "Run a round" prices every live angle again against your
footage, rewrites the weakest (a model reads it again; the first new reading
that isn't already live takes its place, the old one retired, not deleted),
and proposes a new lead only when one now has more of your footage behind
it, with what switching costs: beats kept, beats asked again, your own beats
now arguing the old claim, recorded takes that would need recording again.
It never switches on its own; switching is a new plan carrying the loop, the
old plan kept. Each step runs as a job (`src/loop-run.ts`): on the real models
starting the loop and one round took about ten minutes, most of it pricing
four angles beat by beat, now asked six at a time. It stops after two rounds in a row that change no grade and
no proposal, and won't propose a lead you left within three rounds. Not
built from the research: Scout filling gaps across every live angle each
round (a round prices against what is already found), lines' input hashes
on a film's script (the cost is counted on a plan's beats and takes), and
the semantic early cutoff. Whether two quiet rounds is when a person calls
an angle done is the research's Experiment 6. "Needs reading" (how much audio a brought file is to
transcribe) is not said, because a file's length isn't known before it comes.
A brought file's own running time is not added to "you can cut today".

## Read it through: the script review queue (10 Dec 2026)

Built: `src/film-review.ts`, on the Script tab. Every line of a film, the
ones most worth a person's eye first, each with its reason; Read on a line
keeps the words that were read, and a line whose words change comes back.
Counted in lines, and in sittings of 80.

Where it is not the research's queue (pass 4, Question 4):

- Tier 1 is "names someone", told by capitalised words, where the research
  has "characterises a named person". Code can't tell what a line says about
  someone. It is wider, it catches a two-word place, and it misses a person
  only ever called by one name. The judge could narrow it.
- Tier 2 is a claim with nothing behind it or a source called secondary or
  attributed. A film's receipts have no Strong / Worth a look / Long shot.
- The receipt is named under the line; it is not played inline.
- A sitting is the next 80 unread lines. It isn't a plan that is kept and
  ticked off, as To do's sitting is.
- A film can be held until its named lines are read: the rule "Read every
  line that names someone before it goes out" (`src/film-wide.ts`, off by
  default) stops the render, the package and the weekly copy, and the export
  page says why. Its tier is "names someone", so it holds for a line that
  names a place too, and not for a line about a person it never names. The
  research's cap of 40 characterising lines is not enforced.
- Of the script lints beside it, two are built (`src/film-lints.ts`, on the
  Script tab when they find something): a run of four words that comes back
  two scenes on or further, and sentences within ten lines that open on the
  same three words. Not built: a scene that never uses its claim's words (a
  scene has no claim of its own), and a last line the judge doesn't rate as
  backing the film's claim. "Two words that carry something" in a run is
  this build's bar, not the research's.

## Where a clip to confirm starts (10 Dec 2026)

Built: `src/context.ts`. In a cut whose clips are confirmed before it goes
out, each clip still to confirm says how it starts: the sentence that came
just before it, or that it starts part-way through a sentence, with the words
it leaves out. Read from the transcript's punctuation.

Left, and known:

- A transcript with fewer than one full stop in 25 words says nothing at all,
  because every clip of it would read as starting mid-sentence. The local
  fixture's transcripts are like that. The real model's transcript of the
  first run's sample has one stop in 11 words (run 48715868236), so on real
  footage it speaks; one sample is all that has been looked at.
- It tells; it does not move the start, and it does not stop a mid-sentence
  clip being confirmed.
- "A count only counts what you confirmed" (the research's frequency claims):
  built 20 Dec. "Count them on screen" (19 Dec) is the cut's one count of
  instances, and on a cut whose rules say each moment is confirmed first it
  counts only the confirmed moments, in the preview and the file alike
  (`marksFor`, src/cut-marks.ts). The cut can't go out until every moment is
  confirmed, so a finished file counts them all; the preview says "2 of 5"
  while three wait.

## The closer (10 Dec 2026)

Built: `src/closer.ts`, rule kind `close`. The Footage tab asks which moment
the cut ends on; the choice is a rule, that moment goes last whatever the
order makes of the rest, and "Let the order decide" switches it off.

Left:

- The research proposes up to three closers (the instance furthest from every
  kind, the latest by date, one where another voice answers). None is
  proposed: the cut room has no kinds, no date for a video, and no speakers.
  The person picks from the cut's own moments.
- It can't be typed. "End on the hard lines" in the conversation is still a
  keep rule for a tag, as it was.
- The closer moves a moment and keeps nothing, so a length cap can still take
  the chosen moment out. The block says when that has happened.

Found while building it: a cut as first made from a sentence is not the cut
its own rules re-produce. See "A cut and its footage" below.

## A cut and its footage (11 Dec 2026)

Three faults, found by pressing an order chip on a fresh cut and reading the
exported timeline before and after.

**Fixed: a cut of attached videos lost its footage as the library grew.**
Every re-make of a cut read "the library's newest sixty moments, then the
ones from the attached videos". A video read before the library's last sixty
moments had none in that list, so its cut was made once (the search looks
everywhere) and the first press of anything answered "there is no footage left
to cut from", or re-made it from the part that was still recent. Now one
function, `cutPool` (`src/assemble.ts`), is asked by everything that computes a
cut, and a cut of attached videos reads all of them (up to 400 moments). A
plan's cut found its moments the same way and is fixed the same way.

**Fixed: over a hundred of anything.** D1 takes a hundred bound values in one
statement; the test database took thousands, so nothing caught a query that
binds one value an item. The test database now refuses what D1 refuses. Read
in parts now: a cut's clips and their words (a cut of 34 clips or more
silently had no words: the read threw and a catch swallowed it), how clips to
confirm start, moments by id, a plan's standing, Scout's finds off a form.
Not changed, and binding one value an item: the jobs list's titles
(`src/index.ts`, `refTitles`), which a long jobs page would overflow.

**Fixed, by a decision made unattended (13-DECISIONS, 50): the subject of
the sentence was lost at the first press.** A cut was first made from what the
sentence's search found ("the kettle": two moments). Nothing kept that, so any
press re-made the cut from all of its footage through its rules: eight moments
about everything, in another order. What the search found is now a rule,
"Only what's about “the kettle”.", and the first cut and every re-make of it
are computed from the same footage in the same order. The other way to settle
it (attached footage is the footage, and the search is used only when nothing
is attached) is in the decision, for the owner to overrule.

Known about the rule as built:

- A sentence with no subject ("make it punchy") still gets a rule from
  whatever the search returned, when that is less than all of the footage.
  It is visible and one switch from off, and it is odd.
- It names moments. Footage read later is out by it until kept by hand; the
  search is not run again.
- Cuts made before 11 Dec have no such rule and behave as they did.
- On live the search goes by meaning and returns the nearest sixty with no
  floor, so in a small library the rule is rarely made. Never seen on live.


## Every button on every tab of a cut, pressed (11 Dec 2026)

A sweep pressed each button on each tab of a fresh cut, one a page load, and
wrote down page errors, refusals and buttons that couldn't be reached. Four
things were wrong and are fixed; the sweep itself is not in the gate (it
changes the account as it goes), but each fix has a check that is.

- The strip under the player and the conversation's "Show me" threw
  "goToBlock is not a function" on Footage, Shorts and Rules, where there is
  no editor. They now go to the Cut tab at that line.
- In a window under 1320 wide and tall enough to scroll, the sticky
  conversation lay over the player at the bottom of the page: the composer
  covered Play and "Watch the cut".
- "Cut the tangents", "Lead with the best line" and "Cut the meta" send
  sentences the rule patterns did not read, so on a cut made by rules they
  answered "Nothing in that changes the cut" wherever no model was there.
- The presses check depended on where the account's Ask / Recommend / Auto
  dial had been left.

Left:

- "Make it half as long" is a length rule at half of what the rules make
  now (20 Dec), on a cut from the library and on a cut of one video with
  rules, which since decision 53 is made the same way and takes a sentence
  the same way. "Keep only the good bits" keeps
  only the strong moments, as a rule beside the subject's (decision 55).
  "Say it once" is a rule too (20 Dec, `src/retold.ts`): a moment that says
  most of what a hotter one says, word for word, is taken out. It reads
  words, so the same point in other words stays twice. "Cut where I asked"
  takes out the moments that hold a spoken instruction to cut ("strike
  that", "can we cut that", "let's do that again"; `REDO` in
  src/moment-tags.ts). It takes the whole moment, not the stretch before
  the words, since a moment is the unit a cut made by rules is made of. A model reads them where there is one; without one
  they say so.
- (Fixed the same day.) A first sentence that is only a subject used to open
  the conversation with "Nothing in that changes the cut. What does: …" and a
  long list. It is now told it was read as what the cut is about; the long
  reply is kept for a sentence the search found nothing for.
- The film's pages have not been swept this way yet.

## Every phrase the conversation offers, said to a cut (11 Dec 2026)

Found by saying each phrase on the conversation's own "What does:" list, and
some odd ones, to fresh cuts.

**Fixed: asking again for a rule that was switched off deleted every rule of
the cut.** Switch "Take out the hellos" off, type "take out the hellos": the
answer was a 500, and the cut had no rules afterwards. The sentence made a
second rule with the same name; the save deleted the old rows and then could
not write the new ones. Now saying a rule again is that rule switched back on
where it was; a list with a name twice is refused before anything is touched;
and the delete and the inserts are one batch, so a save that fails leaves the
rules that were there. A pasted brief with two "no X" clauses hit the same
fault (both were named "r-drop"); a rule that keeps a subject out by its words
is now named by those words.

**Fixed: four phrases on the list were answered with the list.** "hooks in
2s", "no politics" and "we need 8" were read only in a pasted brief; "end on
where you land it" by nothing. The conversation reads the first three now
(`src/brief.ts`, `editShapes`), narrowly: a count that is followed by a length
of time is a length, and "no" is a subject to keep out only at the start of a
clause, with one to three words after it, and not the "no" of talk ("no
idea"). The fourth is off the list. A test says every phrase on the list to
the patterns.

Left:

- "20–40s" in the conversation is still a length for the whole cut (40
  seconds), where in a pasted brief it is each moment's length. Which it
  should be in conversation is the owner's.
- "No kettle" keeps out moments that say the word. It goes by words, as a
  pasted brief's "no politics" does, not by meaning.
- Rules already saved under the old name "r-drop" keep it.

## Every write route, sent odd bodies (11 Dec 2026)

144 requests to the write routes of a cut and the account: empty bodies,
wrong types, things that aren't there. Eight answered 500. Fixed:

- A first sentence with one word longer than 48 bytes in it (an id, a hash).
  D1 takes a LIKE pattern of 50 bytes; the words search threw and no cut was
  made. Such a word is no longer looked for. The test database refuses a
  longer pattern now, as it refuses over a hundred bound values.
- Pulling a moment into a cut by an id that is no longer there broke a
  foreign key (500); it also took any id without asking whose it was. It is
  checked to be one of the person's own.
- Fifteen places trimmed a posted field without asking whether it was a
  string.
- Nothing answered an error that no route caught. A model that doesn't answer
  where a route has no catch (drafting a plan is one) went out as the
  framework's "Internal Server Error". The app now answers in its own words,
  as JSON to a script and as a page to a person, and logs what was thrown.

Left: which routes should catch a model that doesn't answer and say something
more useful than the general sentence. Drafting a plan is the one found.

## Every button on a cut of one video, pressed (11 Dec 2026)

637 presses on the fixture's one-video cut and its video's pages.

- **Fixed: "Make a short" on a line answered 500.** The line was saved as a
  moment and rendered; a line that overlaps a moment the library already has
  is not saved twice, and then there was nothing to render ("couldn't make
  that one"). Where it "worked" (a moment with no reason yet) it wrote "You
  picked this one." over the moment, which no pass could then give its
  reason. The short is now made from the moment the line belongs to, asked
  for before anything is saved (`momentForLine`).
- **Fixed: Send Scout on a cut with no sentence landed on a page of JSON.**
  The button is a form and the route read only JSON. The panel asks "What
  does this video argue?" when the cut has no sentence, and the route reads a
  form.

Left, seen and not changed:

- A short made from a line is the whole moment the line is in, which can be
  longer than the line.
- The sentence typed for Scout is used for that run and not kept as the
  cut's own.
- Recording and writing a line to camera answer 402 without a plan that
  allows them; the page says so. Not looked at further.
- A film shot's "moments that say this" are looked for among the library's
  newest moments only, and the clip picker lists the newest sixty with no
  search: fine for a small library, short-sighted for a large one.

## From the chat that cuts the owner's films (28 Dec 2026)

A list it wrote after using the connector on two long films. What was wrong or
missing and small is decision 150. The rest, in the order to build it:

- **Look at a video before it is in a film.** A link in, and a sheet of small
  frames with their times and its captions out. The thing that slows it down
  most, on this list and the one before.
- **A preview it can check.** Finished frames, with title cards, posts, the
  finish and the moves on them, and a plain reading of the sound: where it is
  silent, where somebody is cut off, where music covers a voice.
- **Copy a film, and every version of it by its date.** Only the script before
  is easy to get back now.
- **A time-lapse maker.** A channel and "one a month": a clear, straight face
  from each, the eyes matched, and a grid to swap a bad one.
- **Footage somebody else edited.** Sudden changes of picture, added words and
  other sound inside a clip, said before it is used as if it were the original.
- **Every move from the script.** Montage on a beat, Words that move, Speed
  ramp and running back into the start have no cue.
- **Three moves.** Two clips taking turns on the left and right, faster each
  time; a wall that fills up a clip at a time; and one clip that carries on
  from where it stopped at each chapter.

And from decision 149: words behind somebody, and only them in colour, under a
line with several clips, or on a title card.
