# 13 · Decisions

The decisions that shaped the product, with the reasoning — so nobody re-opens them by accident. Each is a sentence you can quote back.

## Shape

1. **One room and Settings.** Nine surfaces became three, then two, then one. Home and the Editor were the same object at two depths; they are now one room with two states — no project, and a project. Footage is the first tab; Projects is a tab; Shorts is a tab; there are no rooms or workspaces. *Every extra place was a place to get lost.*
2. **The merge forked the Editor; it did not rebuild it.** Three attempts that rebuilt or re-navigated lost what the Editor already did well. The fourth kept Editor X whole, swapped the useless Overview for Footage, moved status into the conversation, and put Home's front door in the empty state. *Fold, don't rebuild.*
3. **Home is footage-first.** Attach, then say what you want; or say what you want and let it find the footage. *The product is the material plus a sentence.*
4. **The nav names states, not pages.** Home = no project; Editor = the project; the wordmark closes it. *Three pages that looked like three sites was the first thing the founder noticed.*

## Language

5. **Rules, not scores.** Rule numbers on blocks; Strong / Worth a look / Long shot with reasons, never percentages. *A number without a reason is a black box.*
6. **Sentences, not labels.** Every string someone would say out loud. *Copy is the quality signal people skip.*
7. **Observable, never psychological.** The Read, the plan and Scout describe behaviour; the planner refuses diagnoses. *A fairness defence survives "he berated chat"; it does not survive "he's a narcissist".*
8. **The product's vocabulary is fixed** (`14-GLOSSARY.md`). Moments, blocks, beats, rules, ghosts, missions, receipts. *Code, copy and commits use the same words.*

## Engine

9. **Rules are the source of truth; a cut is a view.** *Timeline tools store outcomes; we store reasons.*
10. **The model directs, a solver places; the model never outputs a timestamp.** *Agents resolve ~27% of real editing tasks and claim success 93% of the time.*
11. **Validate and measure before showing.** The model's own report of success is never trusted. *Quality-only failures were most of the failures.*
12. **One footage file, one engine** (`footage.js`) shared by Home and the Editor. *Two copies of the sample drifted within a week.*
13. **Edits as policies.** "Tighten 10%" is one setting; Shorts and the cut are two profiles of one rule set. *Re-solve, don't rebuild.*
14. **Direct manipulation stays as the door.** *The one user study: people succeed because they can refine by hand.*

## Writing

15. **The genre word never reaches the writer.** Intent parse → brief → plain register; genre applied afterwards as an edit profile. *A genre word is a costume; the model performs it.*
16. **Drafting from a thesis is allowed.** What failed was drafting from a genre with no plan. The founder was right; the earlier "never from a brief" line was withdrawn. *The interview is for when there is no material.*
17. **The voice profile is tabled.** *Light editing of a plain draft is enough when the material is facts and argument.*
18. **Pre-production stops once** — at the beats. *Ten gates is a research pipeline with a UI on it.*

## Footage

19. **Read once; editing is free.** Hours are charged at first read. *The processing-minute model, confirmed by the cost research.*
20. **Match on utterances, give context from topic spans. Retrieve by words and by meaning independently; fuse by rank.** *On transcripts a keyword search is a peer, not a re-scorer.*
21. **"Nothing backs this" is engineered.** Three-way label, our threshold, near-miss negatives. *Models alone never abstain or always do.*
22. **Threads are labels, not the index.** *"Everything tagged DSP" is a scope filter.*
23. **Visual reading is a tier, not a default.** *It's most of the cost and mostly serves B-roll search.*
24. **The eval set is the highest-leverage asset.** *It routes every model and is the only thing a model release can't give us.*

## Pictures

25. **The picture answers "why am I seeing this".** Move → job → source order. *The stock gavel is an integrity problem.*
26. **Own → documents → open world → generated; generated never photoreal, never the proof.** *AI imagery lowers trust even when labelled.*

    **And over a claim, as a depiction a person chose** (21 Nov). The rule
    said never over a claim. The owner, making an essay: "I should be able to
    use generative to simulate something, or build a scene that depicts what
    is being discussed." The harm the rule guards against is a picture passed
    off as backing — the gavel problem — and a depiction labelled as one,
    over a claim whose receipt is unchanged, is not that. So a generated
    picture may sit over a line known to be a claim when a person put it
    there, labelled "Depiction · made with AI" on screen and in the cue sheet.
    Still refused: over evidence, photoreal, chosen by the product on its own
    (the offer follows doc 08's order and holds on the speaker), and over a
    line the classifier did not answer, because not knowing is treated as a
    claim precisely so that it refuses. A film-wide Strict switch, back to
    the old rule, arrives with the Rules lens (doc 22, row 9).
27. **Graphics are code, never pixels; bars start at zero; the receipt shot is the house move.** *Pixel models can't draw a word; truncated axes mislead even when explained.*
28. **Style belongs to the user.** Tokens per project; the constructivist look is a preset. *Aldershot is the mechanism, not the style.*

## Outside

29. **Scout finds and links; it never downloads.** *Platform policy, and a SaaS dies from bans.*
30. **Acquisition is hybrid**: auto only where downloads exist by design; missions elsewhere; match-back by words. *YouTube included.*
31. **Ghosts.** The cut is built before anything is fetched; missions are generated from the cut. *The video never ships with a silent hole.*
32. **Counterpoints are mandatory and shown as effort.** *A battle shown from one side is the bias a fairness defence exposes.*
33. **Attribution is automatic and removable only on purpose.** *"The internet" is not a source.*
34. **The outside toggle lives in Settings as a default and per project as an override.** *Always · Ask me · Never; asked once per project when the footage is thin.*
35. **Stock is a direct integration, not Scout.** *Pixabay and NASA are buttons; Scout is for things that have to be found.*

## Operations

36. **Done means every item is accounted for.** *300 processed, 200 didn't, nobody knew — that is the failure to design against.*
37. **Same model, another pool, before another model.** *Same weights, no drift.*
38. **Meter footage-hours and landed generated seconds at ~3× cost; a spend cap.** *Charge for what drives cost; absorb the failed attempts.*

    **The cap became a limit and a brake** (22 Nov, the owner's choice). The
    canvas has one money setting: a limit on what is generated, $50, that
    reading footage and editing never touch. The code had a cap over every
    job's running cost, $400. Both are kept and only the limit is a setting:
    it gates generation at what the person is charged (3× running cost, this
    decision), and the brake over all work rises with it, so the one control
    answers both refusals.

    **And show what is being absorbed** (31 Oct). "Absorb the failed attempts"
    makes every failure the business's, which is right — and for as long as
    nothing counted them, the figure this decision commits to paying was
    invisible. `usage_events.outcome` existed, five call sites wrote it, and
    `monthUsage` — commented as "the cost panel's only source" — grouped by
    `job_type` alone, so no reader existed anywhere. In the development
    database 9,702 of 9,703 rows have no outcome at all, and the one question
    a cost panel is for could not be answered from them.
    The rollup groups by outcome now and the panel carries one line: what the
    month spent and got nothing for. Not deducted from the total, because the
    total is what the bill will say.
    **Generated video, priced from the model** (21 Nov). The meter said $1 a
    second standard and $3.50 premium, set before any model was chosen. The
    research pass found Veo 3.1 Fast at 12¢ a second and Veo 3.1 at 40¢, each
    making clips of about 8 seconds, so $1 was eight times the cost of the
    fast tier while the 3× this decision commits to was the intent. The meter
    now follows the model: about 3× its list price per tier (36¢ and $1.20),
    a still at 12¢, and a long shot priced by the seconds actually generated
    — one clip that holds, a clip every 8 seconds, or a still that moves. The
    3× stays, because drafts stay free and three tries per landed clip is
    exactly what it pays for. The canvas briefly showed 1.5×; at 1.5× a
    person who drafts twice before keeping costs more than they pay.
39. **BYOK covers direction and reading; never falls back to our bill without opt-in.** *Blame attribution is a copy rule.*
40. **Models are rented parts.** Contracts, an eval router, content-addressed invalidation. *Price per capability falls ~50× a year.*
44. **The canvas's four plans, and a free hour** (2 Dec 2026, the owner: "decide for me"). Starter $39 / 3 footage-hours, Creator $99 / 7 and 4K, Studio $249 / 18 and 4K, Your own keys $29 / 10 — and Free, one footage-hour a month, which the canvas doesn't have: without it nobody can see the product work before paying. *Priced inline from `src/plans.ts` (Stripe needs only a secret key), switched in place, and sold only for what exists: the canvas's generated seconds, "first in the queue", "Scout included" and $12 a footage-hour past the plan wait for the things they describe. Billing had never been switched on, so nothing was grandfathered.*

45. **Who makes a generated picture** (3 Dec 2026, the owner: "a few of the best ones, on your own key; and for a default that comes with a paid plan, a Cloudflare model, the best one it has"). Ours is **FLUX.2 [dev]** on Workers AI (`@cf/black-forest-labs/flux-2-dev`), with any paid plan. On your own key: **OpenAI** GPT Image 2.6 (`gpt-image-2.6-flare`), **Google** Nano Banana Pro (`gemini-3-pro-image`), **Black Forest Labs** FLUX.2 [pro] (`flux-2-pro`). The key connected last makes them; with none, the plan's does; on Free with none, nobody does and the page says how to get one. *One capability, `makePicture` (src/picture-makers.ts); a key that fails never falls back to our bill (decision 39). Every maker is sent the house look, which forbids a photograph, words and a real face (invariant 8). Ids and request shapes were read from each maker's own documentation that day: [Workers AI models](https://developers.cloudflare.com/workers-ai/models/) and [pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/) (FLUX.2 [dev]: 37.5 neurons per 512×512 output tile per step, so about 2.3 cents a 1024×576 picture at 25 steps), the [FLUX.2 [dev] changelog](https://developers.cloudflare.com/changelog/2025-11-25-flux-2-dev-workers-ai/), [OpenAI's image reference](https://developers.openai.com/api/reference/resources/images/methods/generate.md), [Google's image generation guide](https://ai.google.dev/gemini-api/docs/generate-content/image-generation) and [Black Forest Labs' reference](https://docs.bfl.ai/api-reference/models/generate-or-edit-an-image-with-flux2-[pro]). Stills only: the canvas's generated clips (Veo) are not part of this. Workers AI lists no video model. None of the three keyed makers has been called with a real key from here; ours is asked from CI (`scripts/probe-picture.ts`).*

46. **A generated picture moves by code, cheapest first; a model moves it only where code can't** (3 Dec 2026, the owner: "what if we can use compute to animate them … leverage compute to animate them"; generated video "should be an option as well"). A still costs about two cents; a generated clip costs about fifteen times that a second. So the picture is made once and code does the moving, in five steps of rising cost: the camera on the still (built: the canvas's five moves); the picture as the surface of a shape code turns (built: a globe); depth from our own render machine, for parallax and rack focus (built: decision 47); the subject and the background as two pictures (not from depth alone: decision 48); and image to video, on the person's own key, for a shot where the subject has to act. *The globe (src/globe.ts): the maker is asked for the whole surface laid flat, the way a world map is; one engine wraps it on a lit ball and turns it, on the page and in the encoder alike. It turns forty degrees over the shot and no more, because a generated picture's two edges don't meet and the join must stay on the far side. Not from the canvas, which has no globe: this is the owner's idea, and its copy is signed off as new. Not yet proved: that every maker returns a surface when asked for one — ours is asked from CI (`scripts/probe-picture.ts`).*

47. **A still's depth is read on our own render machine, once, when a camera move asks for it; code does the rest** (4 Dec 2026; the third step of decision 46). Two moves need it: parallax, where the camera slides and near things move more than far ones, and a rack focus, which pulls the focus to a point the person clicks. *The model is Depth Anything V2, the small one, because it is Apache-2.0 and the larger ones are licensed for non-commercial use only. It runs as ONNX in the render container (container/depth.py): Workers AI had no depth model when this was built (checked 3 Dec), the container already exists, and onnxruntime is a small wheel beside the torch already there. The model file is fetched at a pinned revision when the image is built and its bytes are checked; nothing asks the network at request time. About three seconds a picture on a laptop.* **Read when a move asks, not when the picture is made:** most stills push in or drift and never need it, and a reading starts a machine. **Kept, not recomputed:** the answer is a small grey picture stored beside the still and named on its row (src/film-depth.ts), so the page and the render draw from the same thing and the model is never asked again. **One engine** (src/depth-move.ts) draws both moves from the still and its depth, on the page and frame by frame in the encoder, as the globe's does. **Until the depth is read, the shot plays as the slow push in**, in the player and in the render alike, and the shot's page says so; a reading that fails says why and can be asked for again. *What it can't do: the picture is one layer, so nothing is behind a near thing. The slide is kept small (a little over four hundredths of the frame's width between nearest and farthest), a near thing's outline is widened before it moves so it keeps its shape, and the background beside it stretches. Layers are the next step. The encoder draws these frames at 1280 wide and scales them up: a generated still is about a thousand pixels wide, so a larger frame holds nothing more and takes twice as long. Not from the canvas, which has five camera moves and neither of these; the copy is signed off as new. Proved: the engine in tests, the real encoder on a laptop, and the reader against a real still — which CI repeats inside the image it builds (`scripts/check-depth.cjs`). Not yet proved: a reading on the live machine.*

48. **Layers are not cut out of a still by its depth** (4 Dec 2026; tried and measured, not shipped). The fourth step of decision 46 was the near thing and what is behind it as two pictures. The cheap way is to split the one still where its depth has an edge and fill what the near thing covered from the colours around it, all in code. It was built and compared with decision 47's single picture on real stills, and it was worse in two ways. *The cut follows the depth picture's edge, which is a few pixels off the drawing's and half its sharpness, so the near thing travels with a rim of what was behind it or loses a bite of itself; the single picture moves the near thing together with a margin of its surroundings and never cuts anything. And the fill is a blur: on a plain background nobody can tell, on a busy one it is a soft band beside every edge, where the single picture's stretch is hard to see at this size of move.* So parallax stays one picture. Layers worth having need a clean cut-out and a real background, and both are a model's work: either the maker is asked for the two pictures (the subject alone on a flat colour, keyed out in code, and the setting without it), or a cut-out model and a fill model run on the render machine beside the depth reader. Neither is built. What layers would buy is a subject that moves on its own, and a slide several times larger.

49. **The read step grows: a video's sound is measured once, with its editing copy** (4 Dec 2026; the research on choosing and composing, disagreement 1: "the rule should allow the read step to grow"). Choosing moments in an order needs how loud a moment is, how far its voice ranges and how fast it is spoken; knowing that two videos hold the same moment needs an audio fingerprint. The read step measured none of them. Now the pass that makes the editing copy also measures loudness a second, pitch a tenth of a second (YIN, arithmetic, no model) and Chromaprint's fingerprint, about 40 KB an hour, kept beside the video (`src/sound.ts`, `container/sound.mjs`). Series, because a moment is a span of words and the spans change with every rule; a span's numbers are read off the series. Invariant 5 stands as it is written: the footage is still charged once, and this adds a few seconds to a pass the machine was already awake for. Footage read before this is measured from its editing copy when something asks for its sound, never from the clock (the editing-copy backfill billed by the hour for footage nobody opened). Loudness is only compared within one video: against that video's usual speech. None of the numbers reaches a person (invariant 3). *What this doesn't decide: how prints are matched into groups, and the order itself. Those are the next two changes.*

52. **A plan counts footage read, and the page says a second cut is free** (20 Dec 2026; the owner, choosing the recommended option). The meter stays footage-hours processed, because that is the cost that is real to us (every cut, short and search after the read costs nothing), and the landing page now says so in the sentence that matters against a per-video competitor: "every edit, short and change is free, and so is a second video cut from the same footage." *Counting finished video was the other way: it looks fairer until somebody makes a second video from the same footage and pays twice for work done once.*

53. **A cut of one video is moments in the engine's order, like a cut from the library** (20 Dec 2026; the owner, choosing the recommended option). Its lines were its transcript and its rules only marked moments in or out in Footage, so switching a rule changed nothing you could see. Now its rules decide what is in and in what order, as a library cut's do, and "One thread at a time" and the rules with nothing to become have somewhere to land. *The other way was a transcript you strike by hand, which is what the editor already is for a video you want to cut line by line.*

54. **"Make it a mission" on a row Scout hasn't read asks him to read it first** (20 Dec 2026; the owner, choosing the recommended option). A mission is a clip with checked words, and a row nobody has read has none; pressing it sends Scout to read that video's words, and when the words that match are found it becomes a mission with them. *Making a mission for the whole video would send a person to fetch an hour nobody had looked at; hiding the button would hide the one way to say "that one".*
55. **"Keep only the good bits" is the strong moments and no others, as a rule** (20 Dec 2026; decided while building, under the owner's standing "decide for me"). It narrows the cut the way the subject rule does (kind `about`, tag `strong`: a moment the scorer rated hot), it says how many moments are strong and how many it takes out, and it switches off. A cut can have it and a subject rule at once, and keeps what both allow; the engine used to apply only the first `about` rule. *The other way was a keep rule for the strong ones, which adds them and takes nothing out, so "only" would not have been true; or switching the cut's other keep rules off, which changes rules the person made to answer one sentence.*

57. **A free account can cost us a dollar a month, and has nothing generated on our account** (22 Dec 2026; the owner: "the free version, you know, we shouldn't have these faucets on where they can just use up our resources… there's got to be like some hard caps on whatever the free is. Maybe the free is just BYOK"; and, shown the three that were open, "go ahead"). The brake over all running costs was $400 a month for every account, set above the dearest plan so nobody paying meets it (`src/spend.ts`), and nothing lowered it for somebody paying nothing. A generated voice was held only by a limit the person sets themselves, $50 by default, which nothing collects. YouTube's hundred searches a day are the whole product's, and one account's Scout runs could take all of them. Now: a free account's brake is `FREE_CAP_USD`, a dollar, whatever limit it has set; its limit refuses, saying what does work (a picture key of its own; a picture on our account was already a paid plan's, `src/maker-keys.ts`); and a budget the product shares is also held to each account's share (`Quota.each`, twenty of YouTube's hundred). Settings shows a free account what its work has cost against the dollar, and no limit to set. The owner is never free. *The counter-argument:* invariant 5 says editing is free, and `index.ts` said out loud that exports cost a customer nothing, "the better thing to be true"; a dollar's brake makes a free account's exports stop, and with no credits to buy yet the person stopped has nothing to do but wait for the 1st. It is still right: "free" there was a promise to a customer about what a plan's price covers, and the footage-hours it is priced in; it was never a promise that somebody paying nothing may run our machines without end. A dollar is about an hour of footage read and a couple of hours of exporting at what the machines cost (`src/usage.ts`), which is the whole product tried once. What comes next is prepaid credits, so the stop has something to do about it; until then the sentence says when it starts again, and names no control that isn't there.
56. **The screen for starting something is one box, first** (22 Dec 2026; the owner, with a screenshot: "you actually have to scroll down to even type… all this noise everywhere… you have +video, recommend, say it, ask, run it.. like ? wtf.. that's not user friendly.. take notes from your own platform… i don't understand what the podcast thing is and why that's like in the center.. it's all very confusing"). The prototype's room with no project open is three columns: what you can MAKE as cards on the left with the conversation under them, your footage in the centre. Built, that was ten cards above the box and five controls on it. Now the question and the box are first and centred; the box has add a video, a microphone and one button; the ways to start are names under it; footage is below, and somebody with none sees one thing to do. A question is asked by the same button (`src/door.ts`: a sentence that ends in a question mark). How much the assistant decides, and whether Scout looks outside, are defaults and are on Settings. The samples are on Projects. A film's own page gets the same treatment where it applies: the conversation says what it is and starts at the top, and its button says Send.

**The counter-argument**, since CLAUDE.md puts the rendered prototype first: the prototype is one person's footage with a project already in mind, and its left column reads well there. On an account with no footage, which is every account's first day, the same layout is a wall of things to read before the one thing to do. The owner, who drew the prototype, said so of the build, and the build is what he uses. The three columns are still what a project has.

51. **The person's own computer fetches a find; the servers still never do** (16 Dec 2026; the owner: "for it to be all these placeholders instead of actual videos ruins the workflow of the point of the project", and "we can always have this feature only available to me for now"). Invariant 9 said Scout never downloads, and spec 18 put capture in v2 as "the companion desktop app … for the user's own lawful use, never as a downloader". *The counter-argument:* a mission already asks the person to go and get the footage by hand, and a program on their own computer doing the same errand on their own connection is that capture, made into one press. What the invariant protects is unchanged: nothing on Aldershot's servers downloads from YouTube or any platform that forbids it, and the clip is credited to its channel, linked, and marked "not cleared for publishing". *What was built:* `src/home-fetch.ts`, ported from Canopticon's home downloader with three changes: it fetches only the stretch a shot needs, its key is kept as a hash, and the file lands only on the shot still waiting for that find. *Who has it:* the owner, checked on every door (`mayFetch`), until a media lawyer has read the line it rests on, together with the other questions already waiting for them. Opening it to others is a separate decision.

50. **What a cut is about is a rule** (11 Dec 2026; decided unattended; **confirmed by the owner 20 Dec 2026**, "Keep it as a rule"). A cut's first sentence is searched, and what the search finds is written down as a rule, "Only what's about “the kettle”.", naming those moments; the engine is shown the cut's whole footage and that rule takes the rest out. *Before this the first cut was what the search found and nothing kept that, so the first press of anything re-made the cut from all of its footage: a two-moment cut about the kettle became eight moments about everything, in another order. Invariant 1 could not hold for a cut whose moments were chosen by something written down nowhere.* The other way was to let attached footage be the footage and use the search only when nothing is attached; simpler, and "the kettle" from two attached videos would then mean everything in them. Chosen against because the sentence is the interface. `src/cut-route.ts` still stands: a model never turns a subject into a keep or a drop of a kind of moment; this rule is made by code from what retrieval returned. No rule is made when the search narrowed nothing. See `src/about.ts`.

43. **Forced alignment runs in the render container, on torchaudio's MMS_FA, over ~30-second windows.** *A container because the Worker cannot hold a model or a file; MMS_FA because it is an aligner rather than an ASR model repurposed, and the product will not stay English; windows because a wav2vec2 forward pass over an hour of audio does not fit in any machine we would rent. Measured in the sandbox: a 20.1 ms frame step — the ≈20 ms the handoff claims — and agreement with `WAV2VEC2_ASR_BASE_960H` inside one frame on the same clip.*

**The counter-argument**, since it is a real one: MMS_FA is 1.26 GB against the English model's 378 MB, which is 900 MB of image, of CI, and of cold start for a product whose owner's footage is in English. The answer is that the capability contract in `src/align.ts` makes this a model swap rather than a rewrite, so the cheap model is one line away the day cold starts matter — and the expensive one is the one that does not have to be revisited when somebody uploads a podcast in Portuguese.

## Position

41. **"The edit you can interrogate."** Not "AI that edits your video." *Others already say that; receipts are the opening — frontier models ground an answer with correct evidence 1% of the time.*
42. **Hypermediacy for journalism**: show the joins, the ledger, the receipts. *Visible seams are the aesthetic form of the integrity commitment.*
