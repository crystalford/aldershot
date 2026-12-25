/**
 * THE SCOUT JOB: one phase per message.
 *
 * `scout-run.ts` is a planner over rows and `scout-store.ts` can ask it the
 * question. This is the loop that was deliberately not written as a loop —
 * each delivery does ONE phase, writes what it found, and re-dispatches
 * itself. The queue is the retry mechanism, the dead-letter queue is the
 * backstop, and the planner decides what happens next.
 *
 * ONE PHASE PER MESSAGE, which is not an optimisation. A run is minutes of
 * frontier calls, adapter fetches and transcript scans; done inside one
 * invocation it would hit a worker's lifetime and die halfway, leaving the
 * row on "running" with no error — which is the exact failure the dead-letter
 * queue and the item table exist to stop, arriving through the front door.
 * One phase is seconds, and a phase that dies is one message redelivered
 * rather than a run lost.
 *
 * AND IT IS WHY A DEAD RUN RESUMES. The next message asks the planner the
 * same question, and the planner reads rows. There is no state in this file
 * between deliveries, on purpose: anything held here would be the thing that
 * does not survive a restart.
 *
 * WHAT IT DOES NOT DO YET. Three adapters need keys that do not exist
 * (YouTube's search.list, Twitch, Brave), so a v0 run finds what channel
 * feeds and podcast feeds give it and records honest failures for the rest.
 * That is the right behaviour rather than a stub: the board says "no YouTube
 * Data API key" and the diligence log counts the refusal, which is true and
 * is what a person needs to see.
 */

import { quiet, type Say } from "./job-steps.ts";
import type { Env } from "./env.ts";
import { traceRun } from "./scout-trace.ts";
import { QuotaLedger, d1QuotaStore, runSearches, type ScoutAdapter, type SearchRequest, type SourceCandidate } from "./scout-adapters.ts";
import { decompose } from "./scout-decompose.ts";
import { scanSource } from "./scout-scan-run.ts";
import { verifyRun } from "./scout-verify-run.ts";
import { expandQueries, type Term } from "./scout-expand.ts";
import { podcastAdapter } from "./scout-podcast.ts";
import { gdeltShare } from "./gdelt-turn.ts";
import { gdeltAdapter, NEWS_FAMILIES } from "./scout-gdelt.ts";
import { librariesOff } from "./libraries.ts";
import { LOC_FAMILIES, locAdapter, locShare } from "./scout-loc.ts";
import { ARTICLE_FAMILIES, newsAdapter } from "./scout-news.ts";
import { youtubeAdapter } from "./scout-youtube.ts";
import { nextStep, rowFor, type RunSnapshot } from "./scout-run.ts";
import { DEFAULT_BUDGET, coverageOf, recapture, type Point } from "./scout-stop.ts";
import { fallbackOrder, reduce } from "./scout-reduce.ts";
import { topPerBeat, triage } from "./scout-triage.ts";
import { sourcesToScan,
  sourcesToTriage,
  setTriage,
  SET_ASIDE,
  beatProgress,
  markScanned,
  writeRanks,
  getBeats,
  queriesTried,
  searchesTried,
  closeRound,
  runCounters,
  searchCurve,
  seedsRaised,
  snapshot,
  verifiedRows,
  writeBeats,
  writeRunRow,
  writeSearches,
  writeSeeds,
  writeSourceFamilies,
  writeSources,
  recaptureCounts,
} from "./scout-store.ts";
import { snowball } from "./scout-snowball.ts";

/** Every adapter that works without a key. The rest refuse with a sentence. */
export function adapters(env: Env): Map<string, ScoutAdapter> {
  void env;
  return new Map<string, ScoutAdapter>([
    ["youtube", youtubeAdapter()],
    ["podcast", podcastAdapter()],
    /* Television news, searched by what was said (src/scout-gdelt.ts). Free and keyless; its clips come with their captions. */
    ["gdelt_tv", gdeltAdapter()],
    /* News articles, searched by their words and read for quotes (src/scout-news.ts). Free and keyless; one search every five seconds. */
    ["gdelt_news", newsAdapter()],
    /* Recordings of people talking, from the Library of Congress (src/scout-loc.ts). Free and keyless; nobody has written down what is said in them, so they are never a quote. */
    ["loc", locAdapter()],
  ]);
}

export interface ScoutJob {
  runId: string;
  projectId: string;
  userId: string;
  subject: string;
  brief: string;
  /** Carried between deliveries because no row holds it. See below. */
  queriesPending?: SearchRequest[];
  snowballed?: boolean;
  /** Where reading each long source has got to, and how many times one's words couldn't be had. */
  reading?: Record<string, { at?: number; tries?: number }>;
  /** Deliveries so far: see MAX_STEPS. */
  steps?: number;
}

/** What a Scout message carries from one delivery to the next, for whoever sends it on (src/queue.ts). One list, so a thing added here can't be dropped there. */
export const carried = (job: ScoutJob): Pick<ScoutJob, "queriesPending" | "snowballed" | "reading" | "steps"> => ({
  queriesPending: job.queriesPending,
  snowballed: job.snowballed,
  reading: job.reading,
  steps: job.steps,
});

/** How often a source's words are asked for before they are let go. */
export const TRIES = 3;
/**
 * More deliveries than any run needs: four rounds of six phases, and forty
 * sources read a few at a time. The planner is what ends a run; this is what
 * ends one the planner can't, so that a phase with nothing to do can never
 * be asked for all night. A run that reaches it has failed, and says so.
 */
export const MAX_STEPS = 200;

/**
 * The two things the message carries, and why they are not rows.
 *
 * `queriesPending` is a round's written queries between `expand` and
 * `search`. They could be a table, and the reason they are not is that a
 * query nobody has issued has no diligence to record: the moment it IS
 * issued a `scout_searches` row is written, refusal included. A table of
 * intentions would be a second place to look for what was tried.
 *
 * `snowballed` is whether this round has closed. It is one bit per round and
 * recomputing it would mean asking "has a seed query been issued since the
 * last expand", which is the same bit by a longer route.
 *
 * BOTH ARE LOST IF THE MESSAGE IS. That is survivable and nothing else is:
 * a dropped message costs a round's queries being rewritten, which is one
 * frontier call. A dropped LEDGER row would cost evidence.
 */
/** What Scout says he is doing, phase by phase, with the counts the run's rows hold (src/job-steps.ts). */
export const SCOUT_STEPS = {
  decompose: () => "Working out what to look for.",
  expand: (things: number) => `Writing searches for ${things} thing${things === 1 ? "" : "s"} to find.`,
  search: (searches: number, read: number) => `Searching: ${searches} search${searches === 1 ? "" : "es"} so far, ${read} source${read === 1 ? "" : "s"} read.`,
  scan: (searches: number, read: number) => `Reading what the searches found: ${read} source${read === 1 ? "" : "s"} read after ${searches} search${searches === 1 ? "" : "es"}.`,
  triage: (found: number) => `Choosing which of ${found} source${found === 1 ? "" : "s"} to read.`,
  reduce: (moments: number) => (moments === 1 ? "Finishing with one checked moment." : `Putting ${moments} checked moments in order.`),
  verify: () => "Checking each quote word for word against its source.",
  snowball: () => "Following where the sources point.",
};

export async function runScoutPhase(env: Env, job: ScoutJob, say: Say = quiet): Promise<ScoutJob | null> {
  const steps = (job.steps ?? 0) + 1;
  if (steps > MAX_STEPS) {
    console.error(`[scout] run ${job.runId}: still going after ${MAX_STEPS} steps, stopped`);
    return null;
  }
  const next = await onePhase(env, job, say);
  return next && { ...next, steps };
}

/** Sources whose words couldn't be had again to check a quote against: tried enough, and their quotes left unchecked. */
const leaveOf = (job: ScoutJob): string[] => Object.entries(job.reading ?? {}).filter(([, r]) => (r.tries ?? 0) >= TRIES).map(([id]) => id);
const again = (job: ScoutJob, id: string): ScoutJob["reading"] => ({ ...job.reading, [id]: { ...job.reading?.[id], tries: (job.reading?.[id]?.tries ?? 0) + 1 } });

async function onePhase(env: Env, job: ScoutJob, say: Say): Promise<ScoutJob | null> {
  const beats = await getBeats(env.DB, job.runId);
  const tried = await queriesTried(env.DB, job.runId);
  const triedBy = await searchesTried(env.DB, job.runId);

  /* The curve and the coverage, rebuilt from rows each time. The stopping
     rule is a measurement and a measurement held in a message is a
     measurement that drifts. */
  const { verified: verifiedByBeat, tried: triedByBeat } = await beatProgress(env.DB, job.runId);

  /*
   * THE NUMBERS THE STOPPING RULE READS, and three of them used to be the
   * literal 0.
   *
   * decideStop checks `rounds >= maxRounds`, `sourcesScanned >= maxSources`
   * and `spendUsd >= maxSpendUsd` against DEFAULT_BUDGET's 4 / 40 / $1.50.
   * With all three hardcoded to zero not one of Spec 18's budgets could ever
   * fire, and the curve was a single point, so `knee` had no chord to measure
   * from either. The only way this run could stop was coverage.
   *
   * Every one of them is a count over rows already written — see runCounters
   * and searchCurve. Spend is the searches and the run's model calls.
   */
  const [counters, seen] = await Promise.all([runCounters(env.DB, job.runId), recaptureCounts(env.DB, job.runId)]);
  const stop = {
    rounds: counters.rounds,
    sourcesScanned: counters.sourcesScanned,
    spendUsd: counters.spendUsd,
    queriesIssued: tried.length,
    curve: (await searchCurve(env.DB, job.runId)) as Point[],
    coverage: coverageOf(
      beats.map((b) => ({ id: b.id, role: b.role, needMin: b.needMin })),
      verifiedByBeat,
      triedByBeat,
    ),
    /*
     * THE CROSS-CHECK, from the rows (src/scout-store.ts recaptureCounts):
     * how many verified moments sit in sources the direct queries found, in
     * sources the crowd queries found, and in sources both did. Until 3 Dec
     * this was recapture(0, 0, 0, 0), because nothing recorded which family
     * found a source; scout_source_families does now, written beside the
     * sources on every search round.
     *
     * It only ever PREVENTS a stop — decideStop's
     * `if (state.recapture.moreOutThere) return { stop: false }`, which sits
     * below the budget — so a real estimate can make a run look longer,
     * never stop sooner, and never past what the budget allows.
     */
    recapture: recapture(seen.n1, seen.n2, seen.m, seen.found),
  };

  const snap: RunSnapshot = await snapshot(env.DB, job.runId, {
    queriesPending: job.queriesPending?.length ?? 0,
    snowballed: job.snowballed ?? false,
    leave: leaveOf(job),
    stop,
  });

  const step = nextStep(snap);
  await writeRunRow(env.DB, job.runId, rowFor(snap, Date.now()));
  {
    const searches = tried.length, read = counters.sourcesScanned;
    const p = step.phase;
    const line =
      p === "decompose" ? SCOUT_STEPS.decompose()
      : p === "expand" ? SCOUT_STEPS.expand(beats.length)
      : p === "search" ? SCOUT_STEPS.search(searches, read)
      : p === "triage" ? SCOUT_STEPS.triage(snap.candidatesUntriaged)
      : p === "reduce" ? SCOUT_STEPS.reduce(snap.verifiedRows)
      : p === "scan" ? SCOUT_STEPS.scan(searches, read)
      : p === "verify" ? SCOUT_STEPS.verify()
      : p === "snowball" ? SCOUT_STEPS.snowball()
      : null;
    if (line) await say(line);
  }

  switch (step.phase) {
    case "decompose": {
      const out = await decompose(env, { claim: job.brief, brief: job.brief });
      await writeBeats(env.DB, { runId: job.runId, projectId: job.projectId, beats: out.beats });
      return { ...job, snowballed: false };
    }

    case "expand": {
      const vocabulary: Term[] = [];
      const out = await expandQueries(env, {
        subject: job.subject,
        beats: beats.map((b) => ({ id: b.id, role: b.role, behaviour: b.behaviour })),
        vocabulary,
        alreadyTried: tried,
      });
      /* A library the person has switched off isn't asked (src/libraries.ts). */
      const off = await librariesOff(env.DB, job.userId);
      const requests: SearchRequest[] = out.queries.flatMap((q) => {
        /* Every query goes to every keyless adapter it could suit. A query
           nobody can run is a query that should say so rather than vanish —
           the adapter refuses and the refusal is a row. Television news is
           searched by what was said, so it suits a query in the subject's own
           words and its counter, and not the crowd's or a seed's. */
        const one = { beatId: q.beatId, family: q.family, query: q.query, ...(q.hyde ? { hyde: q.hyde } : {}) };
        return [
          { adapter: "youtube" as const, ...one },
          ...(NEWS_FAMILIES.includes(q.family) ? [{ adapter: "gdelt_tv" as const, ...one }] : []),
          ...(ARTICLE_FAMILIES.includes(q.family) ? [{ adapter: "gdelt_news" as const, ...one }] : []),
          ...(LOC_FAMILIES.includes(q.family) && !off.has("loc") ? [{ adapter: "loc" as const, ...one }] : []),
        ];
      });
      const share = locShare(gdeltShare(requests));
      if (share.length < requests.length) console.log(`[scout] ${requests.length - share.length} searches left for a later round: GDELT takes one every five seconds, and the Library of Congress three a round`);
      return { ...job, queriesPending: share, snowballed: false };
    }

    case "search": {
      /* Whose run it is, so a budget the whole product has is also held to this account's share of it (src/scout-adapters.ts). */
      const ledger = new QuotaLedger(d1QuotaStore(env.DB), Date.now(), job.userId);
      const out = await runSearches(job.queriesPending ?? [], adapters(env) as never, ledger, {
        /* Per adapter: a query asked of YouTube is still unasked of the news. */
        alreadyTried: new Set(triedBy.map((t) => `${t.adapter}\u0000${t.query}`)),
      });

      await writeSearches(
        env.DB,
        out.rows.map((r) => ({
          runId: job.runId,
          beatId: r.beatId,
          family: r.family,
          adapter: r.adapter,
          query: r.query,
          hyde: r.hyde,
          resultsN: r.resultsN,
          quotaUnits: r.quotaUnits,
          outcome: r.outcome,
          failReason: r.failReason,
        })),
      );
      await writeSources(env.DB, job.runId, out.candidates);
      await writeSourceFamilies(env.DB, job.runId, out.families);
      return { ...job, queriesPending: [] };
    }

    /*
     * TRIAGE: WHICH OF WHAT CAME BACK IS WORTH READING.
     *
     * This arm did not exist either, for any run there has ever been: it was
     * put off until there was a harvested vocabulary, which only sharpens
     * one of its six parts. So the first search that found anything ended
     * the run. No model here; it is the metadata, scored (src/scout-triage.ts).
     *
     * A source counts for the beat it suits best. The top few for each beat
     * are read; the other readable ones are set aside; one with no words to
     * read keeps its score, which orders the links a person is shown to
     * listen to themselves (src/scout-unheard.ts).
     */
    case "triage": {
      const waiting = await sourcesToTriage(env.DB, job.runId);
      const all = waiting.map((w) => w.candidate), idOf = new Map(waiting.map((w) => [w.candidate, w.id]));
      const scored = waiting.flatMap((w) => beats.map((b) => triage({ candidate: w.candidate, all, beat: { id: b.id, role: b.role, behaviour: b.behaviour } })));
      const readable = new Set(waiting.filter((w) => w.readable).map((w) => w.candidate));
      const kept = new Set(topPerBeat(scored.filter((t) => readable.has(t.candidate))).map((t) => t.candidate));
      const best = new Map<SourceCandidate, number>();
      for (const t of scored) best.set(t.candidate, Math.max(best.get(t.candidate) ?? 0, t.score));
      await setTriage(env.DB, all.map((c) => ({ sourceId: idOf.get(c)!, score: readable.has(c) && !kept.has(c) ? SET_ASIDE : best.get(c) ?? 0 })));
      return { ...job };
    }

    case "scan": {
      /*
       * READING THE SOURCES THAT HAVE WORDS IN THEM.
       *
       * This arm did not exist, and the comment below said why: "none is
       * reachable until a source arrives with words in it". One had —
       * the podcast adapter marks an episode with a published transcript
       * `native` — but scout_sources recorded THAT a transcript existed and
       * never WHERE, so the run could not reach it. The column is there now.
       *
       * A few sources per invocation, highest triage score first, and the
       * phase returns so the run re-dispatches. A long transcript is read
       * across rounds rather than in one call that times out.
       */
      const ready = await sourcesToScan(env.DB, job.runId, 3);
      if (!ready.length) return { ...job, snowballed: false };

      let reading = job.reading;
      for (const source of ready) {
        const out = await scanSource(env, { runId: job.runId, source, beats, from: reading?.[source.id]?.at });
        if (out.next !== undefined) reading = { ...reading, [source.id]: { ...reading?.[source.id], at: out.next } };
        else if (out.skipped) {
          /* Marked read if it never can be (scanSource says so itself); a bad minute is tried again, and then let go, or the run would ask for it all night. */
          reading = again({ ...job, reading }, source.id);
          if ((reading?.[source.id]?.tries ?? 0) >= TRIES) await markScanned(env.DB, source.id, 0);
        }
        console.log(
          `[scout] scan ${source.id}: ${out.scanned} window(s), ${out.found} quote(s)` +
            `${out.skipped ? ` — skipped: ${out.skipped}` : ""}`,
        );
      }
      return { ...job, reading, snowballed: false };
    }

    case "verify": {
      /*
       * CHECKING THE SCAN'S CLAIMS AGAINST THE RECORDING.
       *
       * The comment below used to say this phase "needs the scan above to
       * have written something". It had been written to — the scan writes
       * every find with `verify: 'rejected'` because nothing has looked yet
       * — and the phase was still never reached, because the planner's
       * count of unchecked finds was looking at the wrong table and was
       * therefore always zero. So every quote Scout found was stored as a
       * rejection, permanently, and nothing could reach the board.
       *
       * Deterministic end to end: no model is called here. Spec 18 §3.6 —
       * the step that checks the model cannot be a model call, or there is
       * nothing underneath it.
       */
      const out = await verifyRun(env, { runId: job.runId, leave: leaveOf(job) });
      const reading = out.unreadable.reduce((r, id) => again({ ...job, reading: r }, id), job.reading);
      /* What was just verified may be the original a compilation was cut
         from, and every verified moment is owed its credit now — spec 18
         §6's "at verify time". src/scout-trace.ts; no model. */
      const trace = await traceRun(env.DB, job.runId);
      if (trace.traced) console.log(`[scout] traced ${trace.traced} cop${trace.traced === 1 ? "y" : "ies"} to where it was first said`);
      console.log(
        `[scout] verify: ${out.checked} checked — ${out.verified} verified, ` +
          `${out.paraphrase} paraphrase, ${out.rejected} rejected` +
          `${out.unreadable.length ? ` — ${out.unreadable.length} source(s) unreadable, rows left for a retry` : ""}`,
      );
      return { ...job, reading, snowballed: false };
    }

    /*
     * SNOWBALL: WHAT WAS VERIFIED DECIDES WHAT TO LOOK FOR NEXT.
     *
     * THIS ARM DID NOT EXIST. src/scout-snowball.ts is 447 lines, fully
     * tested, and nothing in src/ imported it — while nextStep emitted
     * `snowball` as the phase that ENDS a round ("its last act is deciding
     * what the next round should ask"). With no case for it the switch fell to
     * `default: return null`, which does not loop — it ends the chain. So
     * every Scout run there has ever been stopped dead at its first round
     * boundary, and the step the spec calls "the one that made Scout worth
     * building" had never run.
     *
     * The two bugs hid each other: the run died at round one, so the
     * four-round budget being hardcoded to zero never mattered.
     *
     * NO MODEL CALL. Every seed is a count or a match over rows already held
     * — a phrase in two verified quotes, a channel on three sources, three
     * finds inside a fortnight. The convention: if it can be a count, it is
     * not a model call. Asking a model what to search next produces plausible
     * queries about the subject; this produces queries about what the evidence
     * turned out to be.
     */
    case "snowball": {
      const out = snowball({
        rows: await verifiedRows(env.DB, job.runId),
        subject: job.subject,
        alreadyTried: tried,
        alreadySeeded: await seedsRaised(env.DB, job.runId),
      });

      /* The round closes whether or not it raised anything, and that
         distinction is the reason `snowballed` is a boolean rather than a seed
         count — see RunSnapshot. A run on a subject nobody has discussed
         raises no seeds and must still advance, or it snowballs for ever. */
      const round = await closeRound(env.DB, job.runId);
      await writeSeeds(
        env.DB,
        job.runId,
        round,
        out.seeds.map((s) => ({
          kind: s.kind,
          value: s.value,
          support: s.support,
          why: s.why,
          queriesN: s.queries.length,
        })),
      );

      console.log(
        `[scout] snowball round ${round}: ${out.seeds.length} seed(s), ${out.queries.length} query(ies)` +
          `${out.skipped.length ? ` — ${out.skipped.length} set aside` : ""}`,
      );

      /*
       * The seeds become this round's pending queries, so the next dispatch
       * sees `queriesPending > 0` and searches them. A seed's beat is not
       * recoverable: it is derived from rows across several beats by
       * construction, which is the point of it, so the search row records a
       * null beat rather than attributing it to one of them arbitrarily.
       */
      const requests: SearchRequest[] = out.queries.map((q) => ({
        adapter: "youtube",
        beatId: null,
        family: q.family,
        query: q.query,
      }));
      return { ...job, queriesPending: requests, snowballed: true };
    }

    /*
     * REDUCE: WHAT WAS FOUND, STRONGEST FIRST. Once, when the looking is over.
     *
     * A model is asked only where there is an order to have an opinion on:
     * two verified moments for one beat, and money left. Otherwise, and when
     * the ask fails, they stand in the order they were found. They were all
     * checked before this; an opinion about them is not worth losing them.
     */
    case "reduce": {
      const rows = await verifiedRows(env.DB, job.runId), each = new Map<string, number>();
      for (const r of rows) each.set(r.beatId, (each.get(r.beatId) ?? 0) + 1);
      let ranked = fallbackOrder(rows);
      if ([...each.values()].some((n) => n > 1) && stop.spendUsd < DEFAULT_BUDGET.maxSpendUsd) {
        try {
          ranked = (await reduce(env, rows)).ranked;
        } catch (e) {
          console.warn(`[scout] run ${job.runId}: not put in order, left as found: ${e instanceof Error ? e.message : String(e)}`);
        }
      }
      await writeRanks(env.DB, ranked);
      return { ...job };
    }

    /* The budget has stopped the searches still written down: they are let go, and what was found is finished off. */
    case "finishing":
      return job.queriesPending?.length ? { ...job, queriesPending: [] } : null;

    /* DONE, or a phase nothing here can do. The run's own row says which, and whoever sends the messages closes out a run that ends without being done (src/queue.ts). */
    default:
      return null;
  }
}

/** Whether another message is worth sending. The planner's answer, not ours. */
export const hasMoreToDo = (job: ScoutJob | null): job is ScoutJob => job !== null;

export { DEFAULT_BUDGET };
