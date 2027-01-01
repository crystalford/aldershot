/**
 * HOW ANYTHING GENERATED LOOKS — the canvas's film-wide rule
 * (Studio.dc.html, the Rules lens, `look`). The canvas has five, in this
 * order and by these names; a film is Drawn until someone says otherwise,
 * as the canvas's is.
 *
 * AND PHOTOREAL, WHICH THE CANVAS REFUSED (decision 210). It said "Never
 * photoreal", and the owner says that is wrong: "someone should be able to
 * do photoreal stuff". So it is a sixth, chosen like the others and never
 * what a film starts as.
 *
 * What every look is still held to (src/picture-makers.ts, `pictureLook`):
 * no words in the picture and nobody real. And wherever one plays it is
 * labelled, which matters most for the one that could be taken for a photo.
 *
 * A SHOT CAN HAVE ITS OWN, by a shot rule (src/film-plan.ts), and then the
 * film's rule doesn't reach it. A picture already made keeps the look it
 * was made in: the rule is for pictures made from now on, and Generate
 * another is how one is seen in the new look.
 *
 * Stored beside the film-wide switches, as a row that carries a value:
 * every change is a new row, and the newest is where the film stands.
 */
import { ulid } from "./id.ts";

export const LOOKS = ["drawn", "painted", "clay", "paper", "abstract", "photo"] as const;
export type Look = (typeof LOOKS)[number];

/** The canvas's names for them. */
export const LOOK_NAME: Record<Look, string> = { drawn: "Drawn", painted: "Painted", clay: "Clay", paper: "Paper cut", abstract: "Abstract", photo: "Photoreal" };

/** The rule: the canvas's name for it, and what decision 210 left of its line. */
export const LOOK_RULE = { name: "How anything generated looks", line: "This sets the style for the whole video. Whichever you choose, a generated picture is labelled, and never shows a real person." } as const;

/** What a film's generated pictures look like until someone chooses: the canvas's default. */
export const LOOK_DEFAULT: Look = "drawn";

export const isLook = (v: unknown): v is Look => typeof v === "string" && (LOOKS as readonly string[]).includes(v);

/**
 * A look named in what someone said, or null — the canvas's own patterns
 * (its direction reader): paint, clay, cut-out or collage or paper,
 * abstract, and ink or line art or hand-drawn for Drawn.
 *
 * ONE IS NARROWER THAN THE CANVAS'S. Its pattern for Paper cut is the bare
 * word "paper", and a film about the news says "the paper" and "newspaper"
 * all the time: "find what the paper printed" would set every generated
 * picture to cut paper. Here paper has to be said as a look — paper cut,
 * cut paper, in paper, a paper look — or by the canvas's other two words.
 *
 * PHOTOREAL IS SAID AS A LOOK TOO, never the bare word "photo": "find a real
 * photo of him" asks Scout for one. And "not photoreal" doesn't ask for it.
 */
export function lookAsked(text: string): Look | null {
  const t = text.toLowerCase();
  const paper = /(cut.?out|collage|paper.?cut|cut.?paper|\b(in|of|as|like) paper\b|\bpaper (look|style|stills?|pictures?|collage)\b)/;
  const photo = /photo.?real|photographic (look|style)|\blooks? like (a )?(real )?photo(graph)?s?\b|\brealistic (look|style|pictures?|images?)\b/;
  const not = /\b(not|never|no|don.?t|without|less|nothing)\b[^.!?,;]{0,40}(photo.?real|photographic|like (a )?(real )?photo|realistic)/;
  if (photo.test(t) && !not.test(t)) return "photo";
  return /paint/.test(t) ? "painted" : /\bclay\b/.test(t) ? "clay" : paper.test(t) ? "paper" : /abstract/.test(t) ? "abstract" : /(\bink\b|line art|hand.?drawn)/.test(t) ? "drawn" : null;
}

/** What a direction's step says when it sets the film's look: the canvas's label, which names the look by its plain word. */
export const lookSays = (look: Look): string => `Anything generated is ${look === "photo" ? "photoreal" : look} from now on`;

/** The look this film's generated pictures are made in. */
export async function getLook(db: D1Database, projectId: string): Promise<Look> {
  const row = await db
    /* The newest row that names one of them: a value that isn't one is no choice, and doesn't hide the choice before it. */
    .prepare(`SELECT value FROM film_wide_rules WHERE project_id = ? AND rule = 'look' AND value IN (${LOOKS.map(() => "?").join(", ")}) ORDER BY created_at DESC, rowid DESC LIMIT 1`)
    .bind(projectId, ...LOOKS)
    .first<{ value: string | null }>();
  return isLook(row?.value) ? row.value : LOOK_DEFAULT;
}

/** Set it. A new row, never an update; setting it to where it stands writes nothing. True when it changed. */
export async function setLook(db: D1Database, projectId: string, look: Look, now = Date.now()): Promise<boolean> {
  if (!isLook(look)) return false;
  if ((await getLook(db, projectId)) === look) return false;
  await db
    .prepare("INSERT INTO film_wide_rules (id, project_id, rule, on_, value, created_at) VALUES (?, ?, 'look', 1, ?, ?)")
    .bind(ulid(now), projectId, look, now)
    .run();
  return true;
}
