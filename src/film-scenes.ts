/**
 * SCENE BY SCENE — the canvas's second view of the same film
 * (design/canvas/Scenes.dc.html; doc 22, row 10): one scene at a time, a
 * strip of every scene saying how far each has come, and for the open scene
 * one card per shot with the one next thing to press, and the five steps a
 * scene goes through — written, proven, voiced, pictured, watched.
 *
 * Everything here is worked out from the computed film each time, as the
 * canvas works it out: nothing about a scene's progress is kept except that
 * it was watched through, which is a thing that happened rather than a thing
 * the film says (`film_watched`, src/film-store.ts).
 *
 * The canvas's words throughout. Its record button that records in place
 * isn't here: a line is recorded in the booth, which the button opens at
 * that line.
 *
 * "GENERATE A DEPICTION" is, on a shot that is a drawing still to make: the
 * canvas's third button beside Keep it drawn, with what one costs this
 * account on it, because it is the one button on this page that spends.
 * Pressed, the shot becomes a generated shot by its own rule and is sent to
 * be made, as a direction's Go does it. In a film set to Strict, over a
 * claim, the canvas dims it; here the card says why in the canvas's
 * sentence in its place, because this build shows no button that can't be
 * pressed. When no picture can be had for the account it isn't offered:
 * the shot's own page says what would be needed.
 */

import { hasWords, ownLine } from "./film-plan.ts";
import type { ComputedBlock, ComputedFilm, ComputedSection } from "./film-plan.ts";
import { pictureNeed, whoFills, type BlockRef } from "./film-needs.ts";
import { fmt } from "./rules.ts";
import type { PlayShot } from "./film-player.ts";

/** In: the picture is made, as the canvas's `madeP` — kept, approved, or there from the start. */
export const made = (b: Pick<ComputedBlock, "picture">): boolean => pictureNeed(b) === "done";
/** The canvas's `voiceDone`: not a line of yours, or recorded. */
export const voiced = (b: Pick<ComputedBlock, "sound">): boolean => b.sound.mode !== "vo" || b.sound.status === "rec";

/** Finished: every shot made and every line of yours in your voice (the canvas's `sceneDone`). */
export const sceneDone = (s: Pick<ComputedSection, "blocks">): boolean => s.blocks.every((b) => made(b) && voiced(b));

export type SceneState = "finished" | "on its way" | "rough";

/** A scene in the strip: finished, on its way (something has happened to it), or rough as planned. */
export function sceneState(s: ComputedSection, touched: ReadonlySet<string>): SceneState {
  return sceneDone(s) ? "finished" : touched.has(s.id) ? "on its way" : "rough";
}

/**
 * Which scenes something has happened to since the plan was laid out: a rule
 * on one of its shots, a find, a take, a drawing. The canvas's `touched`,
 * read off what is stored rather than a list of overrides.
 */
export function touchedScenes(now: { rules: Array<{ section?: string }>; finds: Array<{ ref: BlockRef }>; takes: Array<{ ref: BlockRef }>; drawings: Array<{ ref: BlockRef }> }): Set<string> {
  const out = new Set<string>();
  for (const r of now.rules) if (r.section) out.add(r.section);
  for (const x of [...now.finds, ...now.takes, ...now.drawings]) out.add(x.ref.section);
  return out;
}

/** What a card's button does: a form that changes the shot here, or a page that does it. */
export type ShotAct =
  | { label: string; kind: "go"; href: "fill" | "booth" | "claim" | "link"; primary: boolean }
  /* `price` is what the press costs this account, said on the button; `title` is the canvas's line under the pointer. */
  | { label: string; kind: "post"; act: "use" | "another" | "generate"; primary: boolean; price?: string; title?: string }
  /* What can't be had on this shot, and why (`title`): said where its button would be, never a button that can't be pressed. */
  | { label: string; kind: "off"; primary: false; title: string };

/**
 * What Scene by scene needs to offer a generated picture on a drawing: what
 * one costs this account ("7¢", "on your key") when one can be had, the
 * shots a strict film keeps them off, and the film's look, which the
 * canvas's line names.
 */
export interface SceneGen { price: string | null; off: ReadonlySet<string>; look: string }

/** The canvas's sentence on the button a strict film won't let be pressed. */
export const STRICT_OFF = "This film is Strict: nothing generated over a claim";

export interface ShotCard {
  ref: BlockRef;
  /** When in the scene it starts, and how long it is. */
  at: string;
  dur: string;
  /** What the picture is. */
  pic: string;
  /** Where it stands, in the canvas's words. */
  state: string;
  /** The words said over it — yours, or someone else's — when there are any. */
  line: string | null;
  lineYours: boolean;
  lineRecorded: boolean;
  /** The dot: in, being made or waiting for you, or still to do. */
  dot: "done" | "work" | "open";
  /** The crew is out for it. */
  busy: string | null;
  acts: ShotAct[];
  why: string;
}

export interface Step {
  name: "Written" | "Proven" | "Voiced" | "Pictured" | "Watched";
  done: boolean;
  detail: string;
}

export interface SceneView {
  tally: string;
  strip: Array<{ id: string; n: number; title: string; dur: number; state: SceneState; current: boolean }>;
  scene: { id: string; n: number; of: number; where: string; title: string; question: { kind: "Raises" | "Answers"; text: string } | null; startS: number; durS: number };
  prev: string | null;
  next: string | null;
  shots: ShotCard[];
  /** Shots made, of how many: the Now player's line. */
  made: number;
  shotsLine: string;
  steps: Step[];
  /** The first step not done, or -1 when the scene is finished. */
  nextStep: number;
  nextLine: string;
  /** Everything made: watching it through is what's left. */
  watchNext: boolean;
  /** When the scene is finished: the next one not finished, to go on to. */
  finished: { head: string; sub: string; next: { id: string; title: string } | null } | null;
}

const REAL = new Set(["found", "wanted", "archive"]);

/** A clip the person chose whose footage isn't here yet. */
export const COMING = "The clip you chose. It plays once the footage is here";

/** One shot's card: where it stands and the one thing to press. */
export function shotCard(s: ComputedSection, i: number, busy: ReadonlySet<string>, unbacked: ReadonlySet<string>, gen?: SceneGen | null): ShotCard {
  const b = s.blocks[i];
  const key = `${s.id}:${i}`;
  const need = pictureNeed(b);
  const pic = need === "done";
  const check = need === "waiting";
  const out = need === "empty" && busy.has(key);
  const voNeed = b.sound.mode === "vo" && b.sound.status !== "rec";
  const found = b.picture.status === "found";
  const state = need === "coming" ? COMING : pic ? (voNeed ? "Pictured · your line to record" : "Done") : check ? (found ? "Scout found it — is it right?" : "A draft — is it right?") : out ? "Being made" : "Still rough";
  let acts: ShotAct[] = [];
  let why = "";
  if (out || need === "coming") {
    /* Nothing to press while the crew is out for it. */
  } else if (check) {
    acts = [
      { label: "Use it", kind: "post", act: "use", primary: true },
      { label: found ? "Find another" : b.picture.kind === "gen" ? "Generate another" : "Draw it again", kind: "post", act: "another", primary: false },
    ];
    why = found ? "Linked at its source, credited on screen." : "";
  } else if (!pic) {
    const who = whoFills(b);
    const real = REAL.has(b.picture.kind);
    if (who === "you") {
      why = "Only you can shoot this.";
    } else if (real) {
      acts = [
        { label: "Find the real thing", kind: "go", href: "fill", primary: true },
        { label: "Paste a link", kind: "go", href: "link", primary: false },
      ];
      why = "Something real goes here.";
    } else if (who === "gen") {
      /* The canvas's route for it (`ROUTE.gen`), name and line. */
      acts = [{ label: "Generate it", kind: "go", href: "fill", primary: true }];
      why = "Drawn style, never photoreal, and labelled as generated wherever it plays.";
    } else {
      acts = [{ label: "Keep it drawn", kind: "go", href: "fill", primary: true }];
      why = "Drawn in code from a design and a few words.";
      /* The canvas's third button on a drawing (its second, finding the real thing for a drawing, isn't offered: a drawing isn't Scout's). */
      if (gen?.off.has(key)) acts.push({ label: "Generate", kind: "off", primary: false, title: STRICT_OFF });
      else if (gen?.price) acts.push({ label: "Generate a depiction", kind: "post", act: "generate", primary: false, price: gen.price, title: `From the sketch, ${gen.look}, labelled` });
    }
  } else if (voNeed) {
    acts = [{ label: "Record this line", kind: "go", href: "booth", primary: true }];
    why = `${b.dur} seconds`;
  } else if (unbacked.has(key)) {
    acts = [{ label: "Back it", kind: "go", href: "claim", primary: true }];
    why = "Nothing backs this yet.";
  }
  const spoken = hasWords(b) && b.sound.text.trim() ? b.sound.text : null;
  return {
    ref: { section: s.id, i },
    at: fmt(Math.floor(b.startS - s.startS)),
    dur: fmt(Math.round(b.dur)),
    pic: b.picture.what,
    state,
    line: spoken,
    lineYours: ownLine(b),
    lineRecorded: b.sound.mode === "vo" && b.sound.status === "rec",
    dot: pic && !voNeed ? "done" : out || check ? "work" : "open",
    busy: out ? (whoFills(b) === "scout" ? "Scout is looking" : whoFills(b) === "gen" ? "Generating" : "Sketch is drawing") : null,
    acts,
    why,
  };
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** The scene page, worked out from the film. `sid` that isn't a scene opens the first one not finished. */
export function sceneView(film: ComputedFilm, sid: string | null, o: { touched: ReadonlySet<string>; watched: ReadonlySet<string>; busy: ReadonlySet<string>; unbacked: ReadonlySet<string>; facts: boolean; gen?: SceneGen | null }): SceneView | null {
  const F = film.sections;
  if (!F.length) return null;
  const s = F.find((x) => x.id === sid) ?? F.find((x) => !sceneDone(x)) ?? F[0];
  const k = F.indexOf(s);
  const doneN = F.filter(sceneDone).length;
  const shots = s.blocks.map((_, i) => shotCard(s, i, o.busy, o.unbacked, o.gen));
  const madeN = s.blocks.filter(made).length;
  const vo = s.blocks.filter((b) => b.sound.mode === "vo");
  const rec = vo.filter((b) => b.sound.status === "rec").length;
  const claims = o.facts ? s.blocks.map((_, i) => `${s.id}:${i}`).filter((key) => o.unbacked.has(key)) : [];
  const watched = o.watched.has(s.id);
  const steps: Step[] = [
    { name: "Written", done: true, detail: vo.length ? "Every line drafted." : "No words — the pictures carry it." },
    { name: "Proven", done: !claims.length, detail: !o.facts ? "Your own argument." : claims.length ? `${plural(claims.length, "claim still needs its", "claims still need their")} receipt.` : "Every claim sourced." },
    { name: "Voiced", done: rec === vo.length, detail: vo.length ? `${rec} of ${vo.length} lines.` : "Nothing to record." },
    { name: "Pictured", done: madeN === s.blocks.length, detail: `${madeN} of ${s.blocks.length} shots.` },
    { name: "Watched", done: watched, detail: watched ? "You watched it through." : "Play it once, start to finish." },
  ];
  const nextStep = steps.findIndex((x) => !x.done);
  const fin = sceneDone(s);
  const nextScene = F.find((x) => x.n > s.n && !sceneDone(x)) ?? F.find((x) => !sceneDone(x) && x.id !== s.id) ?? null;
  return {
    tally: `${doneN} of ${F.length} scenes finished`,
    strip: F.map((x) => ({ id: x.id, n: x.n, title: x.title, dur: x.durS, state: sceneState(x, o.touched), current: x.id === s.id })),
    scene: {
      id: s.id,
      n: s.n,
      of: F.length,
      where: `Scene ${s.n} of ${F.length} · Act ${s.act + 1} · ${fmt(Math.round(s.durS))}`,
      title: s.title,
      question: s.question?.text?.trim() ? { kind: s.question.kind === "answers" ? "Answers" : "Raises", text: s.question.text } : null,
      startS: s.startS,
      durS: s.durS,
    },
    prev: k > 0 ? F[k - 1].id : null,
    next: k < F.length - 1 ? F[k + 1].id : null,
    shots,
    made: madeN,
    shotsLine: `${madeN} of ${s.blocks.length} made · ${rec} of ${vo.length} lines recorded`,
    steps,
    nextStep,
    nextLine: nextStep < 0 ? "This scene is finished." : nextStep === 4 ? "Everything’s made. Watch it once, start to finish, and it’s done." : `Next: ${steps[nextStep].name.toLowerCase()} — the first card on the left with a blue button.`,
    watchNext: nextStep === 4,
    finished: fin ? { head: `“${s.title}” is finished.`, sub: `${doneN} of ${F.length} scenes done.`, next: nextScene ? { id: nextScene.id, title: nextScene.title } : null } : null,
  };
}

// ── the two players ─────────────────────────────────────────────────────

/**
 * One scene's shots for a player of its own: the film's, from the scene's
 * start, so the clock reads the scene's time.
 */
export function sceneShots(shots: PlayShot[], sid: string): PlayShot[] {
  const mine = shots.filter((s) => s.section === sid);
  const t0 = mine[0]?.startS ?? 0;
  return mine.map((s) => ({ ...s, startS: s.startS - t0 }));
}

/**
 * THE ROUGH: the same shots on day one, every gap a sketch (the canvas's
 * "Rough — day one — every gap a sketch"). A drawing stays — it is drawn in
 * code, and that is what day one has; anything else is a sketch of what goes
 * there. Nothing recorded, nothing found, nothing credited. Same timings, so
 * it plays in step with the film as it stands.
 */
export function roughShots(shots: PlayShot[]): PlayShot[] {
  return shots.map((s) => {
    /* A find drawn as what it says was found: on day one nothing was. */
    const drawn = s.look === "drawing" && s.drawing && !s.cited && !s.bare;
    return {
      ...s,
      /* Nor is there a scene yet (src/film-staged.ts). */
      scene: undefined,
      stage: undefined,
      cited: false,
      bare: undefined,
      drawing: drawn ? s.drawing : null,
      look: drawn ? "drawing" : "ghost",
      label: drawn ? "Drawn in code" : "A sketch of what goes here",
      faint: !drawn,
      /* Day one has nothing generated: the shot is a sketch of what goes there. */
      image: null,
      made: null,
      camera: null,
      find: null,
      credit: null,
      sound: { ...s.sound, take: null, says: s.sound.mode === "vo" ? "Your voice, not recorded yet" : s.sound.says },
    };
  });
}

// ── today ────────────────────────────────────────────────────────────────

/**
 * Where today began, in the person's own time zone (Cloudflare says which,
 * from where the request came: `request.cf.timezone`). An unknown zone is UTC.
 */
export function dayStart(now: number, tz: string | null | undefined): number {
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = new Intl.DateTimeFormat("en-GB", { timeZone: tz || "UTC", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).formatToParts(new Date(now));
  } catch {
    parts = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).formatToParts(new Date(now));
  }
  const n = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  return now - ((n("hour") * 60 + n("minute")) * 60 + n("second")) * 1000 - (now % 1000);
}

/** What the person did to the film since `since`: every rule they made, every take, every scene watched through. */
export function doneSince(now: { rules: Array<{ at?: number }>; takes: Array<{ at: number }> }, watchedTimes: number[], since: number): number {
  return now.rules.filter((r) => (r.at ?? 0) >= since).length + now.takes.filter((t) => t.at >= since).length + watchedTimes.filter((t) => t >= since).length;
}

/** The canvas's Today card: how much got done, and the squares for it — six at least. */
export function todayCard(n: number): { line: string; dots: boolean[] } {
  return {
    line: n ? `${n} ${n === 1 ? "thing" : "things"} done today. Stop whenever you like — the film keeps everything.` : "Nothing yet today. Each card’s blue button is the one thing to do next.",
    dots: Array.from({ length: Math.max(6, n) }, (_, i) => i < n),
  };
}
