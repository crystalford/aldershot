/**
 * THE ESCAPE HATCH: this cut, as a timeline somebody else's editor can open.
 *
 * Doc 09 calls OTIO "the escape hatch to Resolve or Premiere — lossy for
 * kinetic type and ducking curves, and that is fine", and Phase 1's
 * acceptance asks that it open in Resolve with the cuts intact. It is the
 * promise that this product is not a trap: the edit is data, and the data
 * leaves.
 *
 * PURE, like the rest of src/edl.ts. What goes in an export is decided here
 * and is therefore testable without a container, an encoder or a video file.
 *
 * WHAT THE TIMELINE CARRIES BESIDES THE CUTS. `metadata.aldershot` on every
 * clip: which source it came from, which words, and where those words' times
 * came from. That is invariant 4 at the edge of the product — a cut opened
 * in somebody else's editor and finished there still knows what it is made
 * of. An NLE ignores metadata it does not recognise, so it costs nothing.
 */

import { captionCues, type Edl, type EdlCut } from "./edl.ts";
import { DUCK_DB, envelope, speechRuns } from "./ducking.ts";
import type { TimingSource } from "./align.ts";

/**
 * MILLISECONDS ARE THE TIME BASE, and that is a statement about what we know.
 *
 * OTIO counts in RationalTime(value, rate), so a timeline has to declare one.
 * This product has never measured a source's frame rate — there is no column
 * for it and nothing probes for it — so declaring 25 would be inventing a
 * number, which is the thing this codebase refuses to do everywhere else.
 *
 * A rate of 1000 says exactly what is true: every boundary is known to the
 * millisecond. An NLE conforms on import to whatever timeline rate it is set
 * to, rounding each edit to its nearest frame — a maximum error of 20 ms at
 * 25fps, which is the same 20 ms a forced timing is worth (src/align.ts).
 * Asserting the wrong rate would move every cut; this moves none and lets
 * the tool that knows the footage do the rounding.
 */
export const RATE = 1000;

const time = (ms: number) => ({ OTIO_SCHEMA: "RationalTime.1", rate: RATE, value: Math.round(ms) });

const range = (startMs: number, durationMs: number) => ({
  OTIO_SCHEMA: "TimeRange.1",
  start_time: time(startMs),
  duration: time(durationMs),
});

export interface MediaInfo {
  /** What the file is called, so an editor can relink it. */
  name: string;
  /** How long the whole source is, when it is known. */
  durationMs?: number | null;
}

export interface OtioOpts {
  /** The timeline's name, which is the project's. */
  name: string;
  /** Source key → what to call its file. Anything missing falls back to the key. */
  media: Map<string, MediaInfo>;
  /** Where this cut's word timings came from, for the receipt on every clip. */
  timing: TimingSource;
}

/*
 * A CLIP IS NAMED AFTER WHAT IS SAID IN IT.
 *
 * An NLE shows clip names in the timeline, and "u_7f3a/2024-03-tuesday.mp4"
 * in forty consecutive slots tells an editor nothing. The first few words do,
 * and they are the only thing on that strip of timeline a person could use to
 * find their place.
 */
export function clipName(text: string, max = 48): string {
  const one = text.replace(/\s+/g, " ").trim();
  if (!one) return "clip";
  return one.length <= max ? one : one.slice(0, max).replace(/\s+\S*$/, "") + "…";
}

function mediaReference(key: string, info: MediaInfo | undefined) {
  return {
    OTIO_SCHEMA: "ExternalReference.1",
    metadata: {},
    name: info?.name ?? key,
    /*
     * A RELATIVE NAME, not a URL into our storage.
     *
     * Every link this product could put here is presigned and expires, so an
     * .otio carrying one would open correctly today and relink to nothing
     * next week — which is worse than not opening, because the failure
     * arrives after the person has moved on. A bare filename is what an NLE
     * relinks against the folder it was pointed at, which is the workflow
     * somebody taking an edit elsewhere is already in.
     */
    target_url: info?.name ?? key,
    available_range: info?.durationMs ? range(0, info.durationMs) : null,
    available_image_bounds: null,
  };
}

/*
 * Clip.1, not Clip.2, and on purpose.
 *
 * Clip.2 replaced `media_reference` with `media_references` plus an active
 * key. OTIO upgrades a 1 to a 2 when it reads one, and cannot downgrade a 2
 * for an older reader — so writing 1 is understood by everything that
 * understands either, and writing 2 is understood by the half that is new.
 */
/**
 * A PICTURE THAT IS DRAWN, NOT FILMED (a card: src/graphics.ts sets its words
 * as type in the render). On the timeline it is a generated clip carrying
 * its words, so an editor can see them, retype them or replace the card with
 * their own title, instead of a hole or a link to a file that doesn't exist.
 */
function cardReference(c: EdlCut) {
  return {
    OTIO_SCHEMA: "GeneratorReference.1",
    metadata: { aldershot: { card: c.card, ...(c.label ? { label: c.label } : {}) } },
    name: "card",
    generator_kind: "aldershot.card",
    parameters: { text: c.card },
    available_range: range(0, Math.max(0, c.end_ms - c.start_ms)),
    available_image_bounds: null,
  };
}

/**
 * THE DUCK, DESCRIBED (src/ducking.ts): under a voice mixed over a clip, the
 * clip's own sound goes down to `DUCK_DB` around the words and comes back up
 * between them. The render bakes that into the mix; here it is the curve on
 * the clip, as keyframes in seconds from the clip's start with their level
 * in dB, so an editor sees where the bed was pulled down and by how much and
 * can redraw it. No word times, no curve: the render keys off the voice
 * then, and there is nothing to describe but that it ducks.
 */
export function duckEffect(c: Pick<EdlCut, "voiceKey" | "voiceWords" | "start_ms" | "end_ms">) {
  if (!c.voiceKey) return null;
  const durationS = Math.max(0, (c.end_ms - c.start_ms) / 1000);
  const runs = speechRuns(c.voiceWords ?? []);
  const points = runs.length ? envelope(runs, { durationS }) : [];
  return {
    OTIO_SCHEMA: "Effect.1",
    name: "Duck under the voice",
    effect_name: "AudioVolume",
    metadata: {
      aldershot: {
        duckDb: DUCK_DB,
        voice: c.voiceKey,
        keyframes: points.map((p) => ({ tS: Math.round(p.tS * 1000) / 1000, db: p.gain >= 1 ? 0 : Math.round(20 * Math.log10(p.gain) * 10) / 10 })),
        ...(points.length ? {} : { note: "No word times for this voice: the render ducks by listening to it instead." }),
      },
    },
  };
}

function clip(c: EdlCut, opts: OtioOpts, info: MediaInfo | undefined) {
  const duck = c.audioOnly ? null : duckEffect(c);
  return {
    OTIO_SCHEMA: "Clip.1",
    metadata: {
      aldershot: {
        sourceKey: c.sourceKey,
        /*
         * WHICH BLOCK DECIDED THIS CLIP.
         *
         * The one thing this file could not previously say. It carried the
         * key, the quote and the range — everything about WHAT was cut, and
         * nothing about WHY — so an edit opened in Resolve could not be asked
         * which block, moment or rule put a clip where it is. The receipt
         * travelled; the decision did not.
         */
        blockId: c.blockId,
        /* Which words, and what the times behind them are worth. A receipt
           that travels with the clip. */
        quote: c.text,
        /*
         * THE CUT'S OWN TIMING WHERE IT HAS ONE.
         *
         * This was the project-level value on every clip, which is wrong the
         * moment an edit draws on more than one video — a library cut mixes a
         * forced-aligned source with a caption-timed one, and stamping one
         * answer over both overstates the worse and understates the better.
         * The project value stays as the fallback, for the clips where no
         * timing governed anything (a card, a recording).
         */
        timing: c.timing ?? opts.timing,
        ...(c.voiceKey ? { voiceOver: c.voiceKey } : {}),
      },
    },
    name: c.card ? clipName(c.card) : clipName(c.text),
    source_range: c.card ? range(0, c.end_ms - c.start_ms) : range(c.start_ms, c.end_ms - c.start_ms),
    effects: duck ? [duck] : [],
    markers: [],
    enabled: true,
    media_reference: c.card ? cardReference(c) : mediaReference(c.sourceKey, info),
  };
}

/**
 * THE CAPTIONS, DESCRIBED: one generated clip per cue on a track of their own,
 * named by its words and carrying them, timed on the cut as the render times
 * them (`captionCues`, the same list). The track arrives switched off, because
 * no editor draws a generator it doesn't know and an empty clip over the
 * picture would read as missing media; switched on, retyped or replaced with
 * the editor's own titles, it is the captions as decisions instead of pixels.
 */
function captionTrack(edl: Edl) {
  const cues = captionCues(edl);
  if (!cues.length) return null;
  const children: unknown[] = [];
  let at = 0;
  for (const q of cues) {
    if (q.start_ms > at) children.push(gap(q.start_ms - at, "—"));
    const dur = Math.max(0, q.end_ms - Math.max(at, q.start_ms));
    if (!dur) continue;
    children.push({
      OTIO_SCHEMA: "Clip.1",
      metadata: { aldershot: { caption: q.text } },
      name: clipName(q.text),
      source_range: range(0, dur),
      effects: [],
      markers: [],
      enabled: true,
      media_reference: {
        OTIO_SCHEMA: "GeneratorReference.1",
        metadata: {},
        name: "caption",
        generator_kind: "aldershot.caption",
        parameters: { text: q.text },
        available_range: range(0, dur),
        available_image_bounds: null,
      },
    });
    at = Math.max(at, q.start_ms) + dur;
  }
  return { ...track("Captions", "Video", children), enabled: false };
}

function gap(durationMs: number, name: string) {
  return {
    OTIO_SCHEMA: "Gap.1",
    metadata: {},
    name,
    source_range: range(0, durationMs),
    effects: [],
    markers: [],
    enabled: true,
  };
}

function track(name: string, kind: "Video" | "Audio", children: unknown[]) {
  return {
    OTIO_SCHEMA: "Track.1",
    metadata: {},
    name,
    source_range: null,
    effects: [],
    markers: [],
    enabled: true,
    kind,
    children,
  };
}

/**
 * The timeline.
 *
 * TWO TRACKS, because this product has two kinds of sound that are not the
 * same thing. V1 is the picture, in order, one clip per EDL cut. A1 carries
 * only what is NOT a clip's own audio: a recorded voiceover mixed over a
 * range, and a voiceover that has no picture at all.
 *
 * A1 is therefore mostly gaps, and the gaps are load-bearing: they are what
 * holds each voice clip at the right moment. A track that simply listed the
 * voice clips would stack them at the head of the timeline, which is the
 * failure that looks fine until you press play.
 */
export function buildOtio(edl: Edl, opts: OtioOpts): unknown {
  const video: unknown[] = [];
  const audio: unknown[] = [];
  /* How much A1 is already filled, so a gap can be sized rather than guessed. */
  let audioAt = 0;
  let at = 0;

  for (const c of edl.cuts) {
    const dur = Math.max(0, c.end_ms - c.start_ms);
    const info = opts.media.get(c.sourceKey);

    /*
     * A CUT WITH SOUND BUT NO PICTURE IS A HOLE IN THE PICTURE.
     *
     * The renderer treats it as a special case (src/edl.ts: a .webm of
     * somebody talking has no video stream). A timeline has a place for it
     * already: a gap on V1 and the recording on A1, which is what it is.
     */
    if (c.audioOnly) {
      video.push(gap(dur, clipName(c.text)));
      if (audioAt < at) audio.push(gap(at - audioAt, "—"));
      audio.push(clip(c, opts, opts.media.get(c.voiceKey ?? c.sourceKey)));
      audioAt = at + dur;
    } else {
      video.push(clip(c, opts, info));
      /* A voiceover mixed OVER this range rides on A1 beside the picture. */
      if (c.voiceKey) {
        if (audioAt < at) audio.push(gap(at - audioAt, "—"));
        audio.push(clip(c, opts, opts.media.get(c.voiceKey)));
        audioAt = at + dur;
      }
    }
    at += dur;
  }

  const tracks: unknown[] = [track("V1", "Video", video)];
  /* No voice anywhere means no audio track, rather than an empty one: an
     empty track is a thing an editor has to notice and delete. */
  if (audio.length) tracks.push(track("A1", "Audio", audio));
  /* The captions over the picture, off until an editor turns them on. Last, so they sit above V1. */
  const captions = captionTrack(edl);
  if (captions) tracks.push(captions);

  return {
    OTIO_SCHEMA: "Timeline.1",
    metadata: {
      aldershot: {
        /*
         * WHAT THIS FILE IS NOT.
         *
         * Doc 09 called this format lossy for kinetic type and ducking
         * curves. Since 20 Dec the captions are a track of their own (off
         * until turned on), the duck is a curve on each clip a voice is
         * mixed over, and a card is a generated clip with its words. What is
         * still only in the render is the loudness pass and the levels
         * matched across videos — and a person who opens this in Resolve and
         * wonders where those went should find the answer in the file.
         */
        note:
          "The cuts, in order, from Aldershot. Captions are on their own track, switched off; " +
          "the duck under a voice is a curve on its clip; a card is a generated clip with its words. " +
          "The loudness pass and matched levels are rendered rather than described.",
        timing: opts.timing,
        durationMs: edl.durationMs,
      },
    },
    name: opts.name,
    global_start_time: null,
    tracks: {
      OTIO_SCHEMA: "Stack.1",
      metadata: {},
      name: "tracks",
      source_range: null,
      effects: [],
      markers: [],
      enabled: true,
      children: tracks,
    },
  };
}

/** The file itself. Two-space JSON, which is what otiotool writes. */
export function otioJson(edl: Edl, opts: OtioOpts): string {
  return JSON.stringify(buildOtio(edl, opts), null, 2) + "\n";
}
