/**
 * WHAT A PERSON MAKES HERE IS A VIDEO (decision 215). The owner, 31 Dec:
 * "even calling it a film i think is problematic too". The code says film
 * (film plans, /film, film_id) and nobody sees that; every sentence a person
 * reads says video. "Film" is left for a film: an old one from an archive, a
 * line out of one, and filming yourself.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";
import { wideAsk } from "../src/film-wide.ts";
import { filmAsks, asksWritten } from "../src/film-finish.ts";

const root = join(import.meta.dirname, "..", "src");
/** Said to a model or a connected chat and not to a person, or kept as a name: which is told to say video. */
const NOT_SAID = /(?:^|\/)(?:connect-tools|schema|models|film-edit|film-director|film-route|film-hunt|film-reel-see|scene-write|said-find|said-by-year|said-clash|sketch-draw|picture-makers|pile|scene-ref)\.ts$/;
const SAYS = /\b(?:the|this|that|your|a|whole|any|every|new|one|our) films?\b(?![-_/]|\.\w|\()/gi;
/** A film that is a film. */
const A_FILM = /old films?|film or a show|does in a film\.|behind somebody in a film|film on the Internet Archive|film from the Internet Archive|that film (?:under|in your storage)|start of the film\. To use a shot|an Archive film|copying the|isn't here any more|public domain films|1936 film|no such film|\[\w+\] |loop \(it\|/i;

function walk(d: string): string[] {
  return readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : e.name.endsWith(".ts") ? [join(d, e.name)] : []));
}
export function filmsSaid(text: string, name = "x.ts"): string[] {
  const sf = ts.createSourceFile(name, text, ts.ScriptTarget.Latest, true), out: string[] = [];
  const see = (n: ts.Node): void => {
    if (ts.isStringLiteralLike(n) || ts.isTemplateHead(n) || ts.isTemplateMiddle(n) || ts.isTemplateTail(n)) {
      /* A page's own script has comments of its own; nobody is shown those. */
      const said = n.text.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/(^|\n)\s*(?:\*|\/\/).*/g, " ");
      for (const m of said.matchAll(SAYS)) {
        const near = said.slice(Math.max(0, m.index - 45), m.index + 60).replace(/\s+/g, " ");
        if (!A_FILM.test(near)) out.push(`${name}:${sf.getLineAndCharacterOfPosition(n.getStart()).line + 1} ${near.trim()}`);
      }
    }
    ts.forEachChild(n, see);
  };
  see(sf);
  return out;
}

test("no sentence a person reads calls their video a film", () => {
  const files = walk(root).map((f) => f.replaceAll("\\", "/"));
  assert.ok(files.length > 300, "it reads the source");
  assert.deepEqual(files.filter((f) => !NOT_SAID.test(f)).flatMap((f) => filmsSaid(readFileSync(f, "utf8"), f.slice(f.lastIndexOf("/src/") + 5))), []);
  /* And it does find one. */
  assert.equal(filmsSaid('const a = "Back to the film"; const b = `${n} left in your film`; const c = "Old films, newsreels"; // the film').length, 2);
});

test("typed either way, it is the same thing", () => {
  for (const w of ["film", "video"]) {
    assert.deepEqual(wideAsk(`let the ${w} breathe`), { rule: "pace", on: true }, w);
    const got = filmAsks(`[loop the ${w}]\n\nIt ends here.`);
    assert.ok(!("problem" in got) && got.asks.loop === true && !got.script.includes("loop"), w);
  }
  assert.deepEqual(asksWritten({ loop: true }), ["[loop the video]"]);
});

test("a connected chat is told which word to use", () => {
  const s = readFileSync(join(root, "connect-tools.ts"), "utf8");
  assert.match(s, /Aldershot calls it a video on every page, so say video/);
  for (const m of s.matchAll(/^ {2}def\("\w+", "([^"]+)"/gm)) assert.ok(!/\bfilms?\b/i.test(m[1]) || /a film or a show/.test(m[1]), m[1]);
});
