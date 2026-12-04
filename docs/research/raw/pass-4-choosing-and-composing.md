# Aldershot: choosing and composing — research answers to the eight questions and the risk question

Build the Pattern selector first. It collapses duplicates by audio fingerprint, groups the remaining instances into kinds, keeps one of each kind, orders them from calmest to most heated by measured loudness, pitch range and speech rate, and asks the person which instance closes. For composing, keep several angles alive at once, give every written line a record of the inputs it was written from so a thesis change marks exactly which lines are stale, and write narration by generating many candidates and letting code reject them. Models cannot count words reliably, so code has to.

## TL;DR

- **Choosing:** no diversity algorithm has been shown to beat a person picking from a ranked list by a margin people notice. Build the cheap, explainable version, "one of each kind, calmest first, you pick the closer", and test it against person-picking on a real 1,000-clip library before making it the default.
- **Composing:** a model that writes lines needs code gates for length, for repeating the picture's words and for the fit-anywhere check. Measured length-following failure rates are high (GPT-4o broke a maximum-word instruction in 39% of cases in one 2024 benchmark), so code does the counting. When the thesis changes, a build-system-style dependency record marks lines stale and leaves them in place.
- **Risk:** in a Pattern cut about a named living person, the person should confirm every narration line that characterises him and every instance that enters the cut. Sampling fits only the large pool behind a frequency claim, and even there the product should count only what was confirmed. The cut uses 8 to 20 instances, so the duty is workable.

## Summary: the nine answers and how sure each is

| # | Handle | The answer | How sure |
| --- | --- | --- | --- |
| 1 | Cover the kinds, climb by intensity, ask for the closer | Deduplicate, cluster into kinds, keep the most typical of each, order by measured arousal, ask for the closer, and report missed standouts. | Medium. Parts have evidence; the whole is untested against person-picking. |
| 2 | Cluster once, name with receipts, show three and an outlier | A thread tree built at read time, labelled from exemplars, handed to the planner as a bounded map; corrections stored as rules. | Medium-low. No head-to-head evidence; costs are solid. |
| 3 | Fingerprint the audio, keep the fullest, link the rest | Audio fingerprints first, transcript shingles as fallback; keep the copy with most setup, then cleanest, then earliest. | High on detection; low on the choice rule. |
| 4 | Lines sit under beats, read in sittings | Script after selection, before the cut; the person edits beats and lines in a risk-ordered queue, 60 to 100 lines per sitting. | Medium. |
| 5 | The person's angle first, two or three of a different kind beside it | An angle object with claim, kind, backed beats, gaps and cost; ordered by footage already held. | Medium. |
| 6 | Keep rivals alive, mark what goes stale, write last | Revise the weakest of several angles each round; input hashes mark stale lines; stop after two unchanged rounds. | Medium on mechanism; low on stopping. |
| 7 | Count the missions, say what may never come | Sentences for what plays now, missions, link-only clips, transcription, the fallback cut and the person's record. | Medium. |
| 8 | Budget by the clock, generate many, let code reject | Word budget from slot and pace; five candidates; code gates; two failures go to the person. | Medium-high on length; medium on picture rules. |
| Risk | Confirm every claim, sample only the pool, count what was confirmed | Confirm every characterising line and on-screen instance; frequency claims count only confirmed instances; offer a right-of-reply beat. | Medium as practice; needs a media lawyer. |

Grades: **[Measured]** is a number from a study, with dataset and year. **[Practice]** is a handbook, standard or practitioner account. **[Inference]** is my reasoning from the evidence.

---

## Question 1. From two hundred instances of one behaviour, which eight, and in what order?

### 1. The answer in a line
**Cover the kinds, climb by intensity, ask for the closer.**

### 2. What the evidence says

**Selection**
- [Measured] Lin and Bilmes (2011, "A Class of Submodular Functions for Document Summarization", ACL) combine a coverage term with a diversity reward and report ROUGE-1 F of 38.90 on DUC-04, against 37.9 for the best DUC-04 system, as tabulated in a later ACL 2013 paper ("Summarization Through Submodularity and Dispersion").\[1\]\[2\] The gain is about one ROUGE point on news text.
- [Measured] Otani, Nakashima, Rahtu and Heikkilä (2019, "Rethinking the Evaluation of Video Summaries", CVPR) found that random importance scores with KTS segmentation reached a maximum F1 of 0.41 on SumMe.\[3\] That equals DR-DSN (0.41) and Summary Transfer (0.41) and is close to the determinantal-point-process method dppLSTM (0.43). On TVSum, random scores reached an average F1 of 0.57 against 0.58 to 0.60 for published methods. Human leave-one-out reached 0.54 on SumMe.\[3\]\[4\]
- [Measured] In Otani's human comparison of random scores against DR-DSN, 46% of answers judged the two summaries equally good. Otani traced F1 mainly to the distribution of segment lengths.\[3\]\[4\]
- [Inference] Published gains for DPP and submodular selection on video sit inside the noise of the benchmarks that measure them. I found no comparison against a person picking from a ranked list, so "a method beats the baseline by enough to pay for itself" is unestablished.

**Repetition and boredom**
- [Measured] Bornstein (1989, "Exposure and Affect: Overview and Meta-Analysis of Research, 1968–1987", Psychological Bulletin) pooled 208 experiments. Liking rose with exposure, with an effect size of r = 0.26, and typically reached its maximum within 10 to 20 presentations, with some studies showing liking declining after longer series (as summarised in Wikipedia's account of Bornstein 1989, which I did not check against the original). Brief exposures, few exposures and heterogeneous presentation sequences made the effect stronger, which Bornstein read as boredom limiting it. Bornstein, Kale and Cornell (1990, Journal of Personality and Social Psychology) tested boredom directly as a limiting condition.\[5\]\[6\]
- [Inference] These are lab ratings of simple stimuli, so transfer to a documentary is weak. The direction still supports a cap of about a dozen instances per Pattern beat and a rule that adjacent instances differ in kind.

**Variation and intensity in the audio**
- [Measured] Kamiloğlu, Fischer and Sauter (2020, "Good vibrations: A review of vocal expressions of positive emotions", Psychonomic Bulletin & Review) report that higher-arousal expressions tend to have higher pitch, more pitch variability and range, greater loudness and faster speech.\[7\] Speech-rate findings are inconsistent across studies.\[8\]
- [Measured] A 2023 summary ("Going Retro", arXiv 2307.02132) lists high-arousal correlates as higher speech rate, higher intensity mean and variability, higher F0 mean and variability, and more upper-spectrum energy. It states that valence is hard to predict from acoustics alone.\[9\]
- [Inference] Arousal can be ordered from audio; moral severity cannot. The reason sentence should say "louder, higher, faster" and name what was measured.
- [Inference] Speech rate comes free from stored word timings. Loudness and pitch range need one audio pass at read time.

**The closer**
- [Inference] I found no study on choosing a closing instance that reframes a sequence. The product should propose candidates and ask.

### 3. The mechanism to build

**Computed once, at read time (code)**
- Speech rate per moment, in words per second from word timings.
- Loudness per moment: RMS in dBFS, normalised to the median of its own source recording, so one channel's microphone gain does not rank all its clips loud.
- Pitch range per moment: 90th minus 10th percentile of F0, in semitones.
- A situation vector: the embedding of the 20 to 30 seconds of transcript before the moment.
- Duplicate group id and duplicate count, from Question 3.

**Per request**
1. Code takes the pool (moments the existing judge marked "backs" for the behaviour) and collapses each duplicate group to one instance.
2. Code clusters the pool by situation vector (agglomerative, fixed distance threshold). These are the **kinds**.
3. A model names each kind in six words or fewer from three exemplar transcripts. It may return only a label and member ids, and code checks every id belongs to that kind.
4. Code selects with greedy facility location under a budget of eight, which picks the most central instance of each of the largest kinds. Smaller kinds that don't fit are listed as "left out".
5. Code orders by an intensity rank: the mean of each instance's ranks on loudness, pitch range and speech rate. The most typical instance goes first. Adjacent instances may not share a kind.
6. Code holds the last slot and proposes up to three closers: the instance furthest from every kind, the latest by date, and one where another voice answers him. The person chooses.
7. Code builds a library-wide **standouts** list: the five most-duplicated moments (clipped by the most channels), the five highest on intensity, and the five furthest from every thread. Any standout missing from the cut is reported.

### 4. The rule it becomes
**Rule:** "Keep one of each kind, calmest first, and let me choose the last one."
**Reason for one moment:** "Kept: the clearest of 34 moments where he asks during a game. Third-calmest of the eight: slower and quieter than the five after it."
**Standouts line:** "Three moments clipped by four or more channels are not in this cut."

### 5. How a person checks it
- [Inference] They see eight picks, the kinds with counts, the left-out kinds and the standouts. At 200 instances this takes three to five minutes. At 1,000 it takes about the same, because the check scales with kinds.

### 6. What it costs
- [Inference] Audio features on about 12.5 hours of audio (1,000 clips of about 45 seconds) take minutes of one CPU core, well under $0.05 per 1,000 clips.
- [Inference] Per request, clustering is milliseconds and naming kinds is one small-model call of about 3,000 tokens, under $0.01 at GPT-4o mini's listed $0.15 per million input tokens and $0.60 per million output tokens (OpenAI API model page; the model is now listed as deprecated).

### 7. Where it fails
- One kind split in two by a topic word. An embedding check flags near-identical kind labels.
- Game audio or music inflating loudness. Per-source normalisation and a speech/music mask at read time reduce this.
- A competent cut that misses the best moments. The standouts list is how the product notices; it relies on duplicate counts, so it is weaker in case two.
- In case two (Argument spine), Pattern selection does not apply; standouts still do.

### 8. Still unknown
- Whether this beats person-picking, and whether an arousal order reads to viewers as escalation. Experiment E1 tests both.

---

## Question 2. What replaces a one-paragraph summary of the library at a thousand clips?

### 1. The answer in a line
**Cluster once, name with receipts, show three and an outlier.**

### 2. What the evidence says
- [Measured] Optimizing open-domain QA with graph-based RAG (arXiv 2503.02922, 2025) priced indexing on GPT-4o at $2.50 and $10 per million input and output tokens. GraphRAG cost $51.37 against $0.08 for hybrid search on MSMARCO, and $63.27 against $0.10 on a podcast-transcript set.\[10\] That ratio of about 600 to 640 matches the brief's refusal.
- [Measured] Microsoft Research (2024-11-25, "LazyGraphRAG: Setting a new standard for quality and cost", Microsoft Research Blog) reports LazyGraphRAG indexing at the same cost as vector RAG and 0.1% of full GraphRAG.\[11\] It indexes with noun-phrase extraction and co-occurrence, with no model calls. Its answers to global questions were comparable to GraphRAG global search at more than 700 times lower query cost.\[12\]
- [Inference] The refusal holds for a model-extracted graph. A deterministic entity and co-occurrence index costs about what the existing vector index costs.
- [Inference] I found no study comparing clustering against a strong model reading per-moment cards at 100, 1,000 and 10,000 items.
- [Inference] With 40-token cards at $2.50 per million input tokens, card-reading costs about $0.01 per request at 100 moments, $0.10 at 1,000 and $1.00 at 10,000. At 10,000 it also re-reads the library every request, which breaks "read once" in spirit. A tree computed once costs cents.
- [Practice] Mark Litwak's E&O annotation guidelines ask that every script element name its source, with multiple sources where possible and reference materials "cross-indexed by script page and scene numbers".\[13\] A structure is checkable when every node opens onto something a person can inspect.

### 3. The mechanism to build

**Computed once, at read time**
- Code builds a two-level agglomerative clustering over moment embeddings: about 6 to 12 top threads and 30 to 80 sub-threads.
- Code builds a deterministic entity and noun-phrase co-occurrence index (names, channels, recurring phrases).
- For each thread, code stores the three members nearest the centroid, one boundary member, the count and the date range.
- A small model labels each thread from its exemplars and must cite three member ids. The existing judge checks the label is backed. A failed label becomes "Unnamed thread (41 moments)".

**Per request**
- The planner receives a library map of 2,000 to 5,000 tokens: top threads with labels, counts, dates and exemplar ids, plus the Question 1 standouts. It can call a drill-down tool for sub-threads. The map's size stays fixed as the library grows.

**What the person sees and corrects**
- Rows of label, count, dates, three playable exemplars and one playable outlier.
- Corrections are stored as rules that survive re-clustering, for example "Treat 'donation alerts' as part of 'asking for money'" or "Split 'subathon' out of 'streams'".

### 4. The rule it becomes
**Rule:** "Group my library into threads and show me what each one is."
**Reason:** "Asking for money, 212 moments, March 2023 to June 2026. These three are the most typical; this one is the least typical that still belongs."

### 5. How a person checks it
- [Inference] At 1,000 moments with 8 threads, playing 4 clips of about 8 seconds each takes about 4.5 minutes. At 10,000 the top level is still 8 to 12 threads, so the first check takes the same time.

### 6. What it costs
- [Inference] Clustering takes seconds of CPU per 1,000 moments. Labels take 10 to 90 small-model calls, under $0.02 per library. The map adds about $0.01 per planner request.

### 7. Where it fails
- Clusters formed around a catchphrase. Code flags a thread whose members share an n-gram far above chance.
- A label that is backed but misleading. The judge catches unbacked labels; misleading ones need the person.
- Case two may have only 100 to 300 moments. Below about 300, hand the planner the cards directly.

### 8. Still unknown
- Whether the map yields better plans than cards at 1,000 moments. See E2.

---

## Question 3. Near-duplicates inside one library

### 1. The answer in a line
**Fingerprint the audio, keep the fullest, link the rest.**

### 2. What the evidence says
- [Measured] Watermarks and Fingerprints as Soft Bindings for Content Provenance (arXiv 2610.04151, 2026) found that Chromaprint, audfprint and the neural fingerprint NMFP located a 5-second excerpt of a 30-second track in 100%, 92% and 100% of cases. A whole-file hash, ISCC Audio-Code, found it in 10%.\[14\]
- [Measured] In the same benchmark, Chromaprint recovered the offset of excerpts and re-recordings within 0.5 seconds in 98.9% of cases (median error 27 ms). Pooled over all attacks, detection was 86.2% for NMFP, 70.4% for Chromaprint and 66.0% for audfprint. Simulated re-recording was handled well by NMFP (100%) and audfprint (85%) and poorly by the others.\[14\]
- [Measured] A comparison reported in "A Reference-Based Audio Identification System Using Chromaprint and Random Forest Candidate Filtering" (2025, MDPI Engineering Proceedings) found Chromaprint accurate on long enough queries, with accuracy falling under heavy noise and on short segments.\[15\]
- [Inference] Time-aligned fingerprints suit this library because clips are excerpts of longer streams; the 10% figure shows whole-file hashes fail on excerpts.
- [Inference] Compilations with commentary over the original are the weak case for audio. Transcript shingles over the streamer's own words cover it, because an overlaid voice adds words and leaves his in place.
- [Inference] Separate transcriptions of the same audio differ slightly. Word 5-gram shingles compared by Jaccard similarity degrade gradually as words differ; set the threshold from about 100 labelled pairs.
- [Inference] I found no study measuring which copy in a duplicate set is best.

### 3. The mechanism to build

**Computed once, at read time (all code, no model calls)**
1. Compute and index a Chromaprint fingerprint per clip; match each new clip against the index and keep time offsets.
2. Compute word 5-gram shingles on normalised text and run MinHash with LSH banding for pairs the audio missed.
3. Confirm each candidate by aligning the two word sequences with their timings, and record the shared span.
4. Group confirmed pairs into **event groups**, each with its shared span and members.

**Choosing the instance (in this order)**
1. Fullest: the most words of setup before the event span. This serves the risk duty to show context.
2. Cleanest: the least overlaid speech or music.
3. Earliest upload, with the subject's own channel preferred.

**Keep both when**
- The audio matches and the video differs, for example two camera angles. A perceptual video hash at read time detects this.
- The claim is about how a moment spread, so provenance needs the clip and the original.
- A clip starts after the setup that the original contains. Keep both and flag the clip: "This version starts after he explains why."

### 4. The rule it becomes
**Rule:** "Use one copy of each moment: the one with the most lead-in."
**Reason:** "Using the original stream, which has 14 seconds of lead-in. Five other channels clipped this moment; they are linked."

### 5. How a person checks it
- [Inference] Each event group is one row with a "5 copies" badge that opens to show the copies side by side. Spot-checking ten groups takes about three minutes at 200 or 1,000.

### 6. What it costs
- [Inference] Fingerprinting 12.5 hours of audio takes under a minute of CPU, and MinHash over about 150,000 words takes seconds. The total is well under $0.01 per 1,000 clips.

### 7. Where it fails
- Re-recorded or pitch-shifted copies that Chromaprint misses. The text fallback catches them if the words survive.
- Different events with the same words, such as a catchphrase. Requiring a shared span of about 8 seconds or 15 words prevents most false merges.

### 8. Still unknown
- Text-match accuracy across separate transcriptions on this material, and whether editors agree the fullest copy is best. See E3.

---

## Question 4. The script as the part in the middle a person edits

### 1. The answer in a line
**Lines sit under beats, read in sittings.**

### 2. What the evidence says
- [Practice] Documentary editors commonly build a paper edit from transcripts and write narration once picture is close to locked. I could not open a handbook for this report, so treat this as unverified general practitioner knowledge. It agrees with the product's current position.
- [Measured] Shao et al. (2024, "Assisting in Writing Wikipedia-like Articles From Scratch with Large Language Models", NAACL) built STORM, which researches a topic and outlines it before writing. Against an outline-driven retrieval baseline, more of STORM's articles were judged organised (25% absolute increase) and broad in coverage (10%).\[16\]\[17\] Wikipedia editors who reviewed the output named source bias transfer and over-association of unrelated facts as failures.\[18\]\[19\]
- [Inference] Over-association is the failure that matters most here: a line linking two moments the footage does not connect. Running the existing backs/related/unrelated judge on each line against its receipt checks for it.
- [Inference] I found no measured evidence on generated scripts at 40 minutes against 4. Repetition across distant sections and a lost thread are the expected failures, and code can measure both.
- [Practice] SmartBear's study of code review at Cisco (Cohen et al., SmartBear, 2006; 2,500 reviews, 3.2 million lines of code) recommends 200 to 400 lines per session, under 500 lines per hour, for at most 60 to 90 minutes. Reviewers faster than 450 lines per hour had below-average defect density in 87% of cases. SmartBear sells review tools and the study is old.\[20\]\[21\]\[22\]\[23\]
- [Inference] A line with a receipt takes longer to check than a line of code because the receipt is played. At 15 to 30 seconds per line, a 60-minute sitting covers about 60 to 100 lines.

### 3. The mechanism to build

**Where it sits:** angle, then beats, then selected and ordered moments, then **script**, then cut. The cut's timing adapts to the read.

**Generation (model directs, code checks)**
- The script is written beat by beat. The model receives the angle claim, the beat claim, and a running list of what earlier beats said (about one line per beat, kept by code from accepted lines). It returns lines and the moment ids each rests on, and never returns timings.

**Code lints across the whole script**
- Repeated 4-grams between lines more than one beat apart.
- Repeated sentence openings within ten lines.
- Beats whose lines never use the beat's claim words.
- A final line the judge does not rate "backs" for the angle claim, which means the conclusion does not follow.

**What the person edits:** beats (order, claim, drop) and line text. A hand-edited line is **pinned** (Question 6).

**The review surface:** a queue grouped by beat and sorted by risk: (1) lines characterising a named person, (2) lines whose receipt is Worth a look or Long shot, (3) hand-edited lines, (4) lines changed since last read, (5) the rest. Each line shows its receipt clip inline. Progress is counted in lines read and split into sittings of 60 to 100.

### 4. The rule it becomes
**Rule:** "Write the narration after the pictures are chosen, one beat at a time."
**Reason for one line:** "This line rests on moment 412 ('I'm two months behind on rent'), which backs it."

### 5. How a person checks it
- [Inference] At 200 lines, two or three sittings of about an hour, or one if only the risk tiers are read. At 1,000 lines, ten or more sittings, which is a reason to cap Pattern script length (see the risk section).

### 6. What it costs
- [Inference] About 200 lines × 5 candidates × 400 context tokens is roughly 400,000 input and 15,000 output tokens per script: about $1.15 at $2.50 and $10 per million, or about $0.07 on a small model. The lints are free.

### 7. Where it fails
- A thread lost across beats that each read well alone. The claim-word lint and conclusion check catch crude cases; subtle drift needs the person.
- Reviewer fatigue. The product notices when time per line drops sharply below the person's earlier rate and suggests a break.

### 8. Still unknown
- Error-catch rates when reviewing sourced narration lines. See E5.

---

## Question 5. Can a library propose angles a person recognises as good?

### 1. The answer in a line
**The person's angle first, two or three of a different kind beside it.**

### 2. What the evidence says
- [Measured] Dow et al. (2010, "Parallel Prototyping Leads to Better Design Results, More Divergence, and Increased Self-Efficacy", ACM TOCHI) found that novices who made several web ads in parallel before feedback produced ads rated higher than those who iterated serially (24.4 against 21.7 on a 0–50 scale). Their ads drew more visitors (264 against 158) and were judged more diverse. The authors attribute part of the gain to comparison.\[24\]\[25\]\[26\]
- [Measured] Scheibehenne, Greifeneder and Todd (2010, "Can There Ever Be Too Many Options? A Meta-Analytic Review of Choice Overload", Journal of Consumer Research) pooled 63 conditions from 50 experiments (N = 5,036) and found a mean choice-overload effect of virtually zero, with large variance between studies.\[27\]
- [Inference] A slate of three to five angles carries no general overload risk. Its benefit comes from comparison, and only when the angles differ in kind.

### 3. The mechanism to build

**The angle object**
- `claim`: up to 20 words; for angle 1, the person's own sentence.
- `kind`: one of pattern, change over time, cause, effect on others, counter-reading.
- `beats[]`: each with a claim, a grade (Strong / Worth a look / Long shot / nothing backs this) and receipt ids.
- `gaps[]`, `cost` (Question 7), and `risk` (asserts things about a named living person).

**Generation, per request, from the Question 2 map**
1. The person's sentence becomes angle 1.
2. A strong model receives the map and proposes one angle per kind not yet produced, with beats mapped to thread ids.
3. Code grades every beat with existing retrieval and drops angles with fewer than half their beats Strong or Worth a look.
4. Code drops any angle sharing more than half its threads with one already kept, or with a near-identical claim embedding.
5. Code keeps at most three alternatives.

**Ordering without a number:** most beats backed by the person's own footage, then fewest missions, then fewest gaps.

### 4. The rule it becomes
**Rule:** "Show me up to three other ways to make this, each a different kind of video."
**Reason:** "Listed second: 8 of its 11 beats are backed by your own clips, and it needs 2 missions."

### 5. How a person checks it
- [Inference] Each card (claim, kind, backed-beat count with one playable receipt, gap and cost sentences) takes about 30 seconds. Four cards take about two minutes.

### 6. What it costs
- [Inference] One strong-model call of 5,000 to 8,000 tokens, about $0.03, plus retrieval on about 40 beats at the existing measured cost.

### 7. Where it fails
- Alternatives that are worse versions of the person's angle. If people pick angle 1 almost every time, show fewer alternatives.
- The counter-reading may be the angle a person most needs and least wants. Keep it on the slate whenever the risk flag is set.

### 8. Still unknown
- Whether slates improve the final video or only slow people down. See E4.

---

## Question 6. Research-then-write loops that revise the thesis

### 1. The answer in a line
**Keep rivals alive, mark what goes stale, write last.**

### 2. What the evidence says
- [Measured] Qiu et al. (2024, "Phenomenal Yet Puzzling: Testing Inductive Reasoning Capabilities of Language Models with Hypothesis Refinement", ICLR) used iterative refinement (propose, select, refine; 3 iterations, 5 hypotheses), which gave the strongest results on 3 of 4 datasets. The authors note it works best when the model proposes meaningful hypotheses and tracks long context.\[28\]\[29\]
- [Measured] Piriyakulkij, Langenfeld, Le and Ellis (2024, "Doing Experiments and Revising Rules with Natural Language and Probabilistic Reasoning", NeurIPS) keep a population of hypotheses and revise the lowest-likelihood ones after each result. Their online method recovered the true rule more accurately than batch generate-and-refine baselines. In the batch baseline, raising refinements from 2 to 4 gave no improvement.\[30\]
- [Inference] A loop that can change its mind should hold several angles and revise the weakest, with evidence checked outside the model. Both papers test hypotheses against data, and Aldershot's judge already plays that role.
- [Measured] Mokhov, Mitchell and Peyton Jones (2018, "Build Systems à la Carte", ICFP) describe dependency tracking with dirty bits or traces, and **early cutoff**: when a rerun task's result is unchanged, its dependents are skipped. Shake and Bazel support early cutoff; Make and Excel do not.\[31\]\[32\]
- [Inference] Applied here, each line records hashes of its inputs. After a thesis change, lines whose inputs are unchanged stay valid; the rest are marked stale and left in place.

### 3. The mechanism to build

**Loop steps, per round**
1. Hold three to four live angles from Question 5, each with beat grades.
2. Scout fills gaps across all live angles.
3. Code re-grades every beat with the existing judge.
4. If an alternative now outranks the lead under the Question 5 order, code proposes a lead change to the person and does not apply it alone.
5. A model revises the weakest angle, or replaces it with a new kind suggested by the new finds.

**What is invalidated**
- Each line stores `inputs_hash` = hash(angle claim, beat claim, ordered receipt ids, previous-beat summary). After a change, code recomputes beats and hashes. A changed hash marks the line **stale**.
- Hand-edited (**pinned**) lines are never regenerated. They are marked stale with a reason, such as "argues the old claim".
- Lines with a recorded take are marked **stranded**, with the take's length and "re-recording needed if you change this line".

**What the person is shown:** "Changing the lead angle keeps 140 of 200 lines. It rewrites 48. 9 of your edited lines now argue the old claim. 3 recorded lines would need re-recording."

**When it stops:** after two consecutive rounds that change neither the lead nor any beat grade. The knee's axes are rounds (x) against grade changes plus lead changes (y).

**On "write last, always":** it holds for untouched lines, since regeneration is free and the cut is rebuilt from rules. Its cost falls on hand edits and recordings, and the pinned and stranded states show that cost before the person accepts a change.

### 4. The rule it becomes
**Rule:** "Keep looking for a better angle until two rounds change nothing, and ask me before switching."
**Reason for a stale line:** "Stale: written for 'he begs because he is broke'. The lead angle is now 'his audience pays him to beg'."

### 5. How a person checks it
- [Inference] The change summary takes under a minute. After that they read only stale pinned lines and stranded lines, typically tens of lines whether the script has 200 or 1,000.

### 6. What it costs
- [Inference] Per round: Scout's existing budget, one model call of about 8,000 tokens (about $0.03), and re-grading about 40 beats. Hashing is free. Regenerating 48 lines at five candidates is about $0.30 on a strong model.

### 7. Where it fails
- A lead that flips back and forth. Code stops proposing changes after a reversal within three rounds and waits for the person.
- A beat claim reworded with the same meaning, which marks lines stale needlessly. Comparing old and new beat-claim embeddings adds a semantic early cutoff.

### 8. Still unknown
- Whether "two rounds with no change" matches when people judge an angle finished. See E6.

---

## Question 7. Showing what an angle would take

### 1. The answer in a line
**Count the missions, say what may never come.**

### 2. What the evidence says
- [Measured] Buehler, Griffin and Ross (1994, "Exploring the 'Planning Fallacy': Why People Underestimate Their Task Completion Times", Journal of Personality and Social Psychology) studied 37 honours students. Best-guess thesis estimates averaged 33.9 days and worst-case estimates 48.6 days; actual completion took 55.5 days. Only 29.7% finished by their best estimate and 48.7% by their worst case.\[33\]\[34\]
- [Practice] Flyvbjerg's work on reference-class forecasting ("Quality Control and Due Diligence in Project Management: Getting Decisions Right by Taking the Outside View", arXiv 1302.2544) argues forecasts should rest on outcomes of similar past cases, which Kahneman called the outside view.\[35\]
- [Inference] People's own time estimates for hands-on work run late even at worst case. The honest display is counts of things plus the person's own track record.
- [Inference] I could not open sources on how travel planners or build tools present effort. The brief's "3 changes, 1 tight connection" format, counts plus one named risk, is a sound model.

### 3. The mechanism to build
Code computes these from the angle object and shows them as sentences:
1. **Plays now:** "9 of 15 clips are in your library: 6 minutes you can cut today."
2. **Needs you:** "6 missions: 6 files to fetch, from 3 channels."
3. **Link only:** "2 clips can only be linked; the source no longer offers the file."
4. **Needs reading:** "Once fetched, 4 files need transcribing (about 9 minutes of audio)."
5. **If it stops here:** "Without the missions, this cut runs 4 minutes and beats 3 and 7 are empty."
6. **Your record:** "You have finished 4 of your last 11 missions." This appears after about five missions.

### 4. The rule it becomes
**Rule:** "Tell me what each angle needs from me before I choose it."
**Reason:** "This angle needs 6 missions. Your own angle needs 1."

### 5. How a person checks it
- [Inference] Six sentences take about 20 seconds. Each count opens the list of clips it counts.

### 6. What it costs
- [Inference] Nothing beyond data already held, and no model calls.

### 7. Where it fails
- A mission that becomes impossible, such as a deleted video. Scout's verification state should move it to "link only".

### 8. Still unknown
- Whether "if it stops here" changes which angles people choose. It can be one arm of E4.

---

## Question 8. Writing to a picture already chosen, and to a set length

### 1. The answer in a line
**Budget by the clock, generate many, let code reject.**

### 2. What the evidence says

**Length**
- [Measured] Yuan et al. (2024, "Following Length Constraints in Instructions", arXiv 2406.17744) found GPT-4o (2024-05-13) broke a maximum-word instruction in 39.0% of AlpacaEval-LI prompts and 39.2% of MT-Bench-LI prompts. GPT-4 Turbo did so in 44% to 49%.\[36\]
- [Measured] Prompt-Based One-Shot Exact Length-Controlled Generation with LLMs (arXiv 2508.13805, 2025) found eleven models counted words at 95% accuracy or better for up to 2 words, falling below 20% on average at 10. A countdown-marker prompt raised gpt-4.1's strict compliance on MT-Bench-LI from below 30% to above 95%.\[37\]
- [Measured] LIFEBench (Zhang et al., 2025, arXiv 2505.16234, NeurIPS Datasets and Benchmarks) found that under "equal to" length constraints "23 out of 26 models score below 60" on its Length Score, with o3-mini best at 75.4, and that models "deteriorate sharply beyond a certain threshold" (above about 128 words).
- [Measured] The IWSLT 2022 isometric translation task (Anastasopoulos et al., 2022, "Findings of the IWSLT 2022 Evaluation Campaign") counted output as compliant within ±10% of source characters, a threshold taken from dubbing work on synchrony. Most systems used length tokens, and some reranked candidates.\[38\]\[39\]
- [Inference] Code should count, and the product should generate several candidates and filter. That approach does not depend on a model counting.

**Pace and gaps**
- [Practice] The American Council of the Blind's Audio Description Project standards state: "Generally, a rate of 160 wpm (words per minute) is an acceptable pace." Descriptions should fit pauses between dialogue, leave some pauses empty, and describe what is seen in the present tense. This sits close to the product's measured 153 words a minute.

**Words and pictures**
- [Measured] Mayer and Moreno (2003, "Nine Ways to Reduce Cognitive Load in Multimedia Learning", Educational Psychologist) report a median effect size of 1.30 for synchronising narration with the matching animation and 0.90 for removing interesting but extraneous material.\[40\]
- [Measured] Mayer's 2021 summary puts the redundancy principle (printed text repeating narration) at a median d of 0.10, supported in 8 of 12 tests. An earlier summary by Mayer and Fiorella reported 0.86 in 16 of 16 tests.\[41\]\[42\]
- [Inference] Placing each line over the picture it is about matters a great deal, and the beat structure already does it. Burned-in text duplicating the voice-over gains little either way.
- [Inference] I found no direct evidence comparing narration that restates the picture as a proposition with narration that adds to it. The coherence effect supports cutting lines that would fit over any picture, since they are extraneous.

**Register**
- [Inference] I could not open broadcast-writing sources. Whether 200 lines of four to seven words go flat is unmeasured. Code can measure spread of line length, repeated openings and type-token ratio over a window.

### 3. The mechanism to build

**Inputs per line:** beat claim; moment ids under the line and their transcript words; slot length in seconds; the person's measured words per minute and syllables per second.

**Steps**
1. Code sets `max_words = floor(slot_seconds × wpm / 60 × 0.9)`, split into breath groups of 4 to 7 words.
2. The model writes 5 candidates, text only.
3. Code gates each candidate:
   - **Length:** words within budget, and estimated duration (syllables ÷ the person's syllables per second) within 90% of the slot.
   - **Picture's own words:** no 3-gram shared with the transcript under the line.
   - **Openings:** first two words differ from each of the previous 10 lines.
   - **Repetition:** no 4-gram repeated from a line in another beat.
   - **Fit-anywhere:** the reranker scores the line against its own moment and 20 others in the cut; it fails if its own moment is outside the top 3.
   - **Counterpoint budget:** lines the model tags as counterpoint are counted; any over budget fail.
   - **Receipt:** the judge must answer "backs".
4. Code picks the survivor the receipt judge rates highest.
5. If none survive, the model retries once with the failing gate named (for example "too long by 3 words"). A second failure sends the line to the person as "needs you".
6. After a take or preview, forced alignment measures the real duration. Lines more than 10% over the slot get a shortening pass under the same gates.

**Where a person decides:** counterpoint lines, lines about a named person, lines that failed twice, and which slots stay silent.

### 4. The rule it becomes
**Rule:** "Fit every line to its picture at my own pace, and leave some pauses empty."
**Reason:** "Six words, 2.3 seconds, in a 2.6-second gap. It names what he is doing without repeating what he says."

### 5. How a person checks it
- [Inference] They read "needs you" lines and risk-tier lines, each failure with its reason. At 200 lines, assume 10 to 30 need attention, to be measured in E5.

### 6. What it costs
- [Inference] About $1.15 per 200-line script on a strong model or $0.07 on a small one. The fit-anywhere gate uses about 4,200 reranker pairs per script. The other gates are free.

### 7. Where it fails
- Gates too tight leave too many "needs you" lines; the product tracks each gate's pass rate.
- In a Pattern cut, pictures look alike, so fit-anywhere can reject good lines. Draw the 20 comparison moments from other kinds.
- Flat text, shown by the variation metrics reported per script.

### 8. Still unknown
- Whether gated lines sound natural over 200 lines, and how many fail. See E5.

---

## The risk question: review duty at the scale of a Pattern cut

### 1. The answer in a line
**Confirm every claim, sample only the pool, count what was confirmed.**

### 2. What the evidence says

**Newsroom and documentary practice**
- [Practice] BBC Editorial Guidelines, principle 6.2.3: "When our output contains allegations of wrongdoing, iniquity or incompetence or lays out a strong and damaging critique of an individual or organisation, those criticised should normally have a right of reply, unless there is an editorial justification to proceed without it."\[43\]\[44\] I read this through a third-party copy and could not verify it on bbc.com. A secondary paraphrase of guidelines 6.4.43 to 6.4.46 says airing a serious allegation without a reply must go to a senior editorial figure and the Director Editorial Policy and Standards.\[44\]
- [Practice] Brooke Borel (2016; 2nd ed. 2023, "The Chicago Guide to Fact-Checking", University of Chicago Press) describes three models: the magazine model with independent checkers, the newspaper model relying on the journalist, and a hybrid that applies the magazine approach "to long, complex, or legally sensitive pieces".\[45\]\[46\] That is risk-based triage, with legally sensitive work in the full-check tier. Borel notes audio and video pieces were historically not checked under the magazine model.\[46\]
- [Practice] Litwak's E&O annotation guidelines exist to show a court the writer "acted carefully". They require a source for every factual element, multiple sources where possible, and reference materials kept at least five years, cross-indexed by script page.\[13\] Gerdes calls a fact research report "a necessity" for an E&O application.\[47\] A producers' E&O application form (edition 01/23) says: "Special care should be taken to check names of persons… that are negatively portrayed."\[48\]
- [Practice] A broker page gives typical E&O limits of $1 million per occurrence and $3 million aggregate with about a $10,000 deductible, as an indication only.\[49\]

**Content moderation at volume**
- [Measured] Meta's own estimate (Kaplan, 2025, "More Speech and Fewer Mistakes", Meta Newsroom) is that one to two of every 10 removals in December 2024 "may have been mistakes". Meta later reported about a 50% drop in US enforcement mistakes from Q4 2024 to Q1 2025.\[50\]\[51\] Both are self-reported.
- [Measured] The Oversight Board's 2022 annual report says Meta found its original decision wrong in 32 of 50 shortlisted cases; in Q1 2023 it was 17 of 27 (63%). Its 2023 report counts 398,597 appeals, 53 decided cases and about 90% overturned. The Board picks hard cases, so these are no general error rate, and a Harvard Journal of Law & Technology critique argues the overturn figures overstate disagreement.\[52\]\[53\]\[54\]\[55\]
- [Measured] Klonick (2020), cited in arXiv 2202.04617, reports that under 1% of 4.8 billion items Facebook removed in Q2–Q3 2019 were appealed, and 10.1 million were restored.\[56\]
- [Measured] Chatterjee, Gupta and Thomas (2026, New Media & Society) interviewed 16 outsourced moderators, whose quality is scored on a quality-assurance sample; "quality targets are generally above 90 percent in this industry".\[57\] No sampling share is given.
- [Practice] Unaudited vendor claims include audits of 5% to 10% of decisions (Zedtreeo, Catalyst Outsourcing), 5% to 20% configurable sampling (Redeflex) and 99.2% accuracy (Piton-Global).\[58\]\[59\]\[60\]\[61\] The Guardian (Aisha Down, 25 November 2026, "'It's been really a mess': Meta insiders concerned over push to AI content moderation") quotes Meta saying its latest tests show the new AI systems "make 13% fewer mistakes than humans when enforcing against violating content, while finding 10% more actual violations", and reports staff saying some teams were cut to half or two-thirds of their former size; these are Meta's own test figures, read through syndicated copies.

**What sampling can promise**
- [Inference] If n sampled items show no errors, the 95% upper bound on the error rate is about 3/n (the "rule of three"). Twenty clean checks bound it only below about 15%. Bounding it below 1.5% takes about 200 clean checks.
- [Inference] For assertions about a named person, sampling saves little at 200 items. It suits the pool behind a count and fits poorly with what the cut asserts.
- [Inference] A Pattern cut puts 8 to 20 instances on screen. The 200 are the pool. Confirming what enters the cut takes about 5 to 10 minutes.

### 3. The mechanism to build

| Tier | What it covers | What happens |
| --- | --- | --- |
| Tier 1, confirm each | Every narration line characterising his conduct, motive or character; every instance in the cut; every instance whose clip starts after its setup | The person confirms each one. Nothing goes out unread. |
| Tier 2, lint and sample | The pool behind a frequency claim such as "constant" | Lints check provenance, complete sentences, setup present and no quoted second voice. The person checks a random 30. |
| Tier 3, no review | Lines describing only what the picture shows | Routine gates from Question 8. |

- **Frequency claims** count only confirmed instances and say how the rest were found: "He asks for money in at least 30 clips you checked. Search found 212 more that you have not checked."
- **Right of reply:** for risk-flagged angles, code searches the library for moments where the subject answers the criticism and proposes a "his side" beat. If the person drops it, their reason is stored as a rule.
- **Context lint:** every Tier 1 instance starts at a sentence boundary and includes the sentence before.
- **The cap:** a Pattern cut about a named living person may contain zero unread Tier 1 items, and at most 40 characterising lines, so Tier 1 fits one sitting of 60 to 90 minutes.

### 4. The rule it becomes
**Rule:** "Before this goes out, I confirm every line that says something about him and every clip of him in the cut."
**Reason on a frequency line:** "Counted: 30 clips you confirmed. 212 more were found by search and have not been checked."

### 5. How a person checks it
- [Inference] At 200 in the pool, Tier 1 (8 to 20 instances plus up to 40 lines) takes 20 to 40 minutes and Tier 2 about 8. At 1,000 in the pool, Tier 1 is unchanged because the cut is the same size; only the unchecked count grows.

### 6. What it costs
- [Inference] Code only, with no new model calls. The cost is the person's time.

### 7. Where it fails
- Sarcasm or a bit read as sincere. The context lint and the person catch it; no code measure does.
- Misattributed speakers. Scout's provenance check and diarisation at read time are the defences.
- In case two, the risk flag is off and Tier 1 shrinks to lines about third parties.

### 8. Still unknown
- Whether this practice is adequate in law. That needs a media lawyer. No Canadian regulatory analysis is given, as instructed.

---

## Build order

| Order | Item | Status | Depends on |
| --- | --- | --- | --- |
| 1 | Q3 duplicate detection, and audio features added to the read step | Ready now | Nothing |
| 2 | Risk tiers, context lint, "count what you confirmed" | Ready now | Q3 for the setup flag |
| 3 | Q8 gates | Ready now | Existing reranker and judge |
| 4 | Q7 cost sentences | Ready now; works on today's single plan | Q5 for full use |
| 5 | Q1 selector and standouts | Build, then run E1 before making it the default | Q3 |
| 6 | Q2 thread map | Build behind a flag; run E2 | Q3 |
| 7 | Q4 review queue and lints | Ready now; E5 tunes sitting size | Q8 |
| 8 | Q5 angle object and slate | Needs E4 | Q2, Q7 |
| 9 | Q6 loop, line hashes, pinned and stranded states | Hashes ship with Q4; the loop needs E6 | Q4, Q5 |

## The experiments

| ID | Library | What is measured | What decides it |
| --- | --- | --- | --- |
| E1 | About 1,000 short clips of one streamer, plus case two's three vlogs | Five editors make 8-instance beats by (A) picking from the ranked top 50, (B) the selector alone, (C) the selector then editing. Minutes, kinds covered, blind pairwise preference from 30 viewers, including "does it build?" | If B or C wins at least 60% of pairs, or matches A at under half the time, C becomes the default. Otherwise the selector is a suggestion beside the ranked list. |
| E2 | The same library, plus synthetic 100- and 10,000-moment versions | Plans from the map against plans from all cards: beats backed, standouts covered, editor rating, tokens | If the map matches cards at 1,000, use it above about 300 moments. |
| E3 | 200 hand-labelled pairs from the streamer library | Precision and recall of fingerprint, shingles and both; editor agreement with the fullest copy | Set thresholds. Below 70% agreement, ask the person once per library which copy to prefer. |
| E4 | Ten people's own libraries, and the streamer library | Sentence-only against the slate: time to first cut, blind rating of the final video, angle switches | If the slate raises blind ratings without doubling time to first cut, show it by default; otherwise put it behind "show me other ways". |
| E5 | Three 200-line scripts with seeded errors | Errors caught per sitting at 40, 80 and 120 lines; gate pass rates; a "flat" rating from five listeners | Set sitting size where catch rate stays within 10% of the 40-line rate. Relax the 4-to-7 word range if listeners rate the read flat. |
| E6 | The streamer library with Scout live over 6 rounds | When the two-unchanged-rounds stop fires against when editors call the angle done | Keep the rule if it fires within one round of editors in most runs. |

## Disagreements with this brief

1. **"Footage is read and paid for once" needs one re-read.** The Q1 intensity order and Q3 duplicate detection need audio features and fingerprints the current read step lacks. Libraries already read need one backfill pass. It costs cents per 1,000 clips, and the rule should allow the read step to grow.
2. **The knowledge-graph refusal is too broad.** The roughly 600× figure matches full GraphRAG against hybrid search (arXiv 2503.02922). A co-occurrence graph built without model calls costs the same as vector indexing (Microsoft Research, LazyGraphRAG, 2024).\[11\]\[12\] A deterministic entity graph over a person's own library should be allowed.
3. **"Write last, always" understates its cost.** Regeneration is free only for untouched lines. Without the pinned and stranded states from Q6, it silently discards hand edits and recordings.
4. **Four to seven words per line across 200 lines is untested.** Keep it as the target and allow up to a fifth of lines at 2 to 3 or 8 to 9 words, subject to E5. This is inference.
5. **The benchmarks cannot choose between person-picking and the algorithms.** Otani et al. (2019) show standard video-summary metrics reward random selection,\[4\] so E1, judged by people, should settle the selection question.\[4\]

## Sources

1. [Summarization Through Submodularity and Dispersion](https://aclanthology.org/P13-1100.pdf)
2. [\[PDF\] A Class of Submodular Functions for Document Summarization](https://www.semanticscholar.org/paper/A-Class-of-Submodular-Functions-for-Document-Lin-Bilmes/f5ce3e9636bed47b377405cd85d3a4abc3b3a234)
3. [Rethinking the Evaluation of Video Summaries \[Quick Review\]](https://liner.com/review/rethinking-evaluation-video-summaries)
4. [Rethinking the Evaluation of Video Summaries](https://arxiv.org/pdf/1903.11328)
5. [Journal of Personality and Social Psychology 1990, Vol. 58, No. 5, 791-800](https://static1.squarespace.com/static/53a79084e4b01786c921de45/t/53a8656ce4b0222e1cd80ac2/1403544940972/Boredom+as+a+Limiting+Condition+on+the+Mere+Exposure+Effect+%28Bornstein+et+al.%2C+1990%29.pdf)
6. [The Mere Exposure Effect: Familiarity Quietly Becomes Prefer](https://www.mindomax.com/the-mere-exposure-effect)
7. [Good vibrations: A review of vocal expressions of positive emotions](https://link.springer.com/article/10.3758/s13423-019-01701-x)
8. [THEORETICAL REVIEW Good vibrations: A review of vocal expressions of positive](https://ora.ox.ac.uk/objects/uuid:f4e41d27-e190-49f8-b862-2e6433fd86f6/files/rws859h86f)
9. [Going Retro: Astonishingly Simple Yet Effective Rule-based Prosody Modelling for Speech Synthesis Simulating Emotion Dimensions](https://arxiv.org/pdf/2307.02132)
10. [Optimizing open-domain question answering with graph-based retrieval augmented generation](https://arxiv.org/pdf/2503.02922)
11. [LazyGraphRAG: Setting a new standard for quality and cost - Microsoft Research](https://www.microsoft.com/en-us/research/blog/lazygraphrag-setting-a-new-standard-for-quality-and-cost/)
12. [GraphRAG — When Knowledge Graphs Pay Off](https://it-blue.one/blog/graphrag-when-knowledge-graphs-pay-off)
13. <https://www.marklitwak.com/uploads/2/2/1/9/22193936/client_insurance_qs.pdf>
14. [Watermarks and Fingerprints as Soft Bindings for Content Provenance: An Open-Licence Benchmark for Images, Audio and Video](https://arxiv.org/pdf/2610.04151)
15. [A Reference-Based Audio Identification System Using Chromaprint and Random Forest Candidate Filtering](https://www.mdpi.com/2673-4591/164/1/15)
16. [Assisting in Writing Wikipedia-like Articles From Scratch](https://www.ki-insights.com/wp-content/uploads/2024/04/2402.14207.pdf)
17. [STORM: Automating Wikipedia Pre-Writing](https://www.emergentmind.com/papers/2402.14207)
18. [Assisting in Writing Wikipedia-like Articles From Scratch with Large Language Models - ACL Anthology](https://aclanthology.org/2024.naacl-long.347/)
19. [\[PDF\] Assisting in Writing Wikipedia-like Articles From Scratch with Large Language Models](https://www.semanticscholar.org/paper/Assisting-in-Writing-Wikipedia-like-Articles-From-Shao-Jiang/2fcad63cc68ca74acdfafdbc145325ee59952f24)
20. [Using peer code review best practices](https://static1.smartbear.co/support/media/resources/cc/11_best_practices_for_peer_code_review_redirected.pdf)
21. [AI Readiness: Code Ownership and Review Routing](https://jurgendesmet.substack.com/p/ai-readiness-code-ownership-and-review)
22. [Smart Bear, Cisco, and the Largest Study on Code Review Ever](https://mikeconley.ca/blog/2009/09/14/smart-bear-cisco-and-the-largest-study-on-code-review-ever/)
23. [Code Review Statistics: Every Number Worth Citing (2026) - DEV Community](https://dev.to/pyor/code-review-statistics-every-number-worth-citing-2026-889)
24. [Parallel Prototyping Leads to Better Design Results, More ...](https://aaalab.stanford.edu/assets/papers/2010/Parallel_Prototyping_leads_to_better_design_results.pdf)
25. [18 Parallel Prototyping Leads to Better Design Results, More Divergence,](https://scispace.com/pdf/parallel-prototyping-leads-to-better-design-results-more-3e10rkuoif.pdf)
26. [18 Parallel Prototyping Leads to Better Design Results, More Divergence,](https://www.cs.cmu.edu/~spdow/files/PrototypingParallel-TOCHI10.pdf)
27. [Can There Ever Be Too Many Options? A Meta-Analytic Review of Choice Overload](https://academic.oup.com/jcr/article-abstract/37/3/409/1827647)
28. [Published as a conference paper at ICLR 2024 PHENOMENAL YET PUZZLING: TESTING](https://arxiv.org/pdf/2310.08559)
29. [Published as a conference paper at ICLR 2024 PHENOMENAL YET PUZZLING:](https://proceedings.iclr.cc/paper_files/paper/2024/file/05d2175de7ee637588d1b5ced8b15b32-Paper-Conference.pdf)
30. [Doing Experiments and Revising Rules with Natural ...](https://proceedings.neurips.cc/paper_files/paper/2024/file/5f1b350fc0c2affd56f465faa36be343-Paper-Conference.pdf)
31. [79 Build Systems à la Carte ANDREY MOKHOV, Newcastle University, United Kingdom](https://www.microsoft.com/en-us/research/uploads/prod/2018/03/build-systems.pdf)
32. [Build Systems à la Carte](https://www.microsoft.com/en-us/research/wp-content/uploads/2018/03/build-systems-final.pdf)
33. [Planning Fallacy: Why Projects Run Over, and the Fix (Kahneman & Tversky)](https://budgetoverrun.com/planning-fallacy)
34. [Planning fallacy: why projects run late, and what helps](https://lenvanderhof.com/en/blog/planning-fallacy/)
35. [Quality Control and Due Diligence in Project Management: Getting Decisions Right by Taking the Outside View](https://arxiv.org/pdf/1302.2544)
36. [Following Length Constraints in Instructions Weizhe Yuan1,2 Ilia Kulikov1](https://arxiv.org/pdf/2406.17744)
37. [Prompt-Based One-Shot Exact Length-Controlled Generation with LLMs](https://arxiv.org/html/2508.13805v1)
38. [Prompting LLMs: Length Control for Isometric Machine Translation](https://arxiv.org/html/2506.04855)
39. [Isometric Spoken Language Translation - IWSLT](https://iwslt.org/2022/isometric)
40. [MAYER AND MORENO WAYS TO REDUCE COGNITIVE LOAD Nine Ways to Reduce Cognitive](https://www.uky.edu/~gmswan3/544/9_ways_to_reduce_CL.pdf)
41. [143 Research-Based Principles for Designing Multimedia Instruction Richard E.](https://www.unh.edu/teaching-learning-resource-hub/sites/default/files/media/2023-06/itow-research-based-principles-for-designing-multimedia-instruction-mayer.pdf)
42. [279 12 Principles for Reducing Extraneous Processing in Multimedia](https://edtechuvic.ca/wp-content/uploads/sites/11/2022/09/principles-for-reducing-extraneous-processing-in-multimedia-learning-coherence-signaling-redundancy-spatial-contiguity-and-temporal-contiguity-principles.pdf)
43. [BBC Editorial Guidelines Overview](https://www.scribd.com/doc/94959012/BBC-Editorial-Guidelines-in-Full-1)
44. [Right of Reply for UK Journalists: Process, Timing & Templates](https://www.ukjournohub.com/law/right-of-reply)
45. [Brooke Borel—The Chicago Guide to Fact-Checking, Second Edition](https://www.nasw.org/member_article/brooke-borel-chicago-guide-fact-checking-second-edition)
46. [The Chicago Guide to Fact-Checking, Second Edition 9780226817903 - DOKUMEN.PUB](https://dokumen.pub/the-chicago-guide-to-fact-checking-second-edition-9780226817903.html)
47. [Cracking the Code on Your E&O Insurance Application by Ted Gerdes](https://www.gerdeslaw.com/storage/app/media/eoinsurance3.pdf)
48. [Producers’ E&O Application (ed. 01/23) Page 1 of 11](https://static1.squarespace.com/static/622a4aaa3e504b642f94e762/t/63e609af4c3b822e9a3cde98/1676020145420/Producers%27+E%26O+Application+%28ed.+Jan.+23%29.pdf)
49. [Documentary Release Requirements: The Complete Legal Guide](https://thoolie.com/creator_resource/documentary-film-release-checklist/)
50. [More Speech and Fewer Mistakes - About Meta - Facebook](https://about.fb.com/news/2025/01/meta-more-speech-fewer-mistakes/)
51. [A Chatbot Is Not an Appeal: Fixing Account Bans at Meta — SmarterArticles](https://smarterarticles.co.uk/a-chatbot-is-not-an-appeal-fixing-account-bans-at-meta)
52. [1 Oversight Board Q1 2023 transparency report](https://www.oversightboard.com/wp-content/uploads/2023/11/Q1-2023-quarterly-transparency-report.pdf)
53. [3-The-Meta-Oversight-Board-and-the-Empty-Promise-of- ...](https://jolt.law.harvard.edu/assets/articlePDFs/v372/3-The-Meta-Oversight-Board-and-the-Empty-Promise-of-Legitimacy.pdf)
54. [2023 ANNUAL REPORT IMPROVING HOW META TREATS PEOPLE](https://www.oversightboard.com/wp-content/uploads/2024/06/Oversight-Board-2023-Annual-Report.pdf)
55. [2022 Annual Report: Oversight Board Reviews Meta’s Changes to Bring Fairness and Transparency to its Platforms](https://www.oversightboard.com/news/560960906211177-2022-annual-report-oversight-board-reviews-meta-s-changes-to-bring-fairness-and-transparency-to-its-platforms/)
56. [Outside Looking In: Approaches to Content Moderation in End-to-End Encrypted Systems](https://arxiv.org/pdf/2202.04617)
57. [To let content be or not be: Understanding the decision-making process of content moderators on social media platforms - Tania Chatterjee, Agam Gupta, Pradip Ninan Thomas, 2026](https://doi.org/10.1177/14614448251348900)
58. [Content Moderation Outsourcing Philippines](https://www.piton-global.com/service/content-moderation-outsourcing-services-philippines/)
59. [Content Moderation Outsourcing: 24/7 Coverage Guide](https://zedtreeo.com/blog/content-moderation-outsourcing)
60. [Content Moderation Outsourcing: Complete 2026 Guide](https://catalystoutsourcing.com/blog/scaling-efficiency-how-virtual-assistants-streamline-content-moderation-processes)
61. [Content Quality Services](https://www.redeflexsolution.com/content-quality-services)
