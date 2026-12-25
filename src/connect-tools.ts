/**
 * WHAT A CONNECTED CHAT CAN DO IN ALDERSHOT (decision 80).
 *
 * The owner works a film out in a Claude chat and wants Aldershot to hold it
 * and make it. So a chat can see the person's films, start one from a script,
 * add to one, change its script, put the last script back, and leave notes.
 *
 * EVERY ONE OF THESE IS SOMETHING THE PERSON DOES ON A PAGE ALREADY, done here
 * by the same function the page calls. A script is laid out by rule
 * (src/film-script.ts); nothing a chat sends is a timeline, and a clip it
 * names is a link the person can open, marked as not checked by Aldershot,
 * exactly as one pasted by hand is (decision 77). That is how this lives with
 * the earlier decision that an agent's door is read-only
 * (docs/decisions/claude-skill.md): what that feared was a model editing a
 * cut, and no tool here edits one.
 *
 * WHAT ISN'T HERE, on purpose: deleting anything; anything that spends on the
 * person's Claude key or sends Scout; exporting. Those stay presses of the
 * person's own.
 *
 * What a tool answers is sentences and the film's own link, short, because a
 * chat pays for every word of it.
 */
import { getProject } from "./projects.ts";
import { addToFilm, createFilmFromScript, filmNow, getFilmPlan, listFilms, type FilmNow } from "./film-store.ts";
import { ScriptError, SCRIPT_MAX } from "./film-script.ts";
import { HANDOFF } from "./film-cues.ts";
import { putBack, scriptsBefore, seeSwap, swapIn, type SwapSeen } from "./film-swap-store.ts";
import { shotsNow } from "./film-player.ts";
import { countsSay, standing } from "./film-standing.ts";
import { setTold, TOLD_FIRST } from "./film-wide.ts";
import { looseIn } from "./pile.ts";
import { makePile } from "./pile-store.ts";
import { fmt } from "./rules.ts";
import { wrote } from "./connect-auth.ts";
import type { McpServer, ToolDef, ToolResult } from "./connect-mcp.ts";

export const INSTRUCTIONS = [
  "Aldershot turns a script into a film: each paragraph becomes a shot, timed by how long it takes to say, with what is seen on it. These tools work on the films of the person who connected.",
  "To start a film, call start_film with the whole script. Call script_format first to see how to say what is seen under each line (a clip with its link and times, a photo, a drawing, a quiet shot).",
  "Only use links and times the person gave you or that you found and can point to. Never make one up: Aldershot shows every link as the person's own and unchecked.",
  "To change a film that exists, read it with get_film, call preview_script_change to see what would change, and tell the person before calling change_script. The script before is kept and put_script_back restores it.",
  "These tools can't delete, export, record, or run anything that costs money. For those, give the person the film's link.",
].join("\n");

const str = (description: string) => ({ type: "string", description });
const def = (name: string, title: string, description: string, properties: Record<string, unknown>, required: string[], writes: boolean): ToolDef => ({ name, title, description, inputSchema: { type: "object", properties, required, additionalProperties: false }, annotations: { title, readOnlyHint: !writes, destructiveHint: false, idempotentHint: !writes, openWorldHint: false } });
const FILM_ID = str("The film's id, from list_films.");
const SCRIPT = str("The whole script, as plain text. A line starting with # names a section. What is seen goes in square brackets under the words it goes with; see script_format.");

export const TOOLS: readonly ToolDef[] = [
  def("list_films", "List films", "The person's films, newest first: each one's id, name, link, length and where it stands.", {}, [], false),
  def("get_film", "Read a film", "One film: where it stands, what to do next, and its whole script as it is now, with what is seen on each line.", { film_id: FILM_ID }, ["film_id"], false),
  def("script_format", "How to write a script", "How a script says what is seen under each line. Read this before writing a script for start_film, add_to_film or change_script.", {}, [], false),
  def("start_film", "Start a film", "Makes a new film from a script and returns its link. The words are laid out as shots exactly as written; nothing is rewritten.", { title: str("What the film is called."), script: SCRIPT, claim: str("What the film argues, in one sentence. Optional.") }, ["title", "script"], true),
  def("add_to_film", "Add to a film", "Adds new sections to the end of a film from more script. What is there already is not touched.", { film_id: FILM_ID, script: str("The new sections only, in the same form as a whole script.") }, ["film_id", "script"], true),
  def("preview_script_change", "Preview a script change", "Shows what replacing a film's whole script would do, without doing it: which lines stay, which are reworded, which are new, and what would be set aside.", { film_id: FILM_ID, script: SCRIPT }, ["film_id", "script"], false),
  def("change_script", "Change a film's script", "Replaces a film's whole script. Lines that stay keep their clips, pictures and recordings. The script before is kept, and put_script_back restores it. Call preview_script_change first and tell the person what will change.", { film_id: FILM_ID, script: SCRIPT }, ["film_id", "script"], true),
  def("put_script_back", "Put the last script back", "Undoes the most recent change of script on a film, with everything that was on it.", { film_id: FILM_ID }, ["film_id"], true),
  def("add_notes", "Leave notes", "Leaves notes, research or links in Aldershot as a pile, for a film or for a new one. The person can have a pile sorted into a script there; that is their press, since it costs them money.", { text: str("The notes, as plain text. Links can be anywhere in it."), title: str("A short name for the pile. Optional."), film_id: str("The film these are for. Optional.") }, ["text"], true),
];

const say = (text: string): ToolResult => ({ content: [{ type: "text", text }] });
const no = (text: string): ToolResult => ({ content: [{ type: "text", text }], isError: true });
const given = (a: Record<string, unknown>, k: string, max: number): string => (typeof a[k] === "string" ? (a[k] as string).slice(0, max) : "");
const count = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;

const clock = (s: number): string => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
/**
 * A film's script as it now reads, with each clip the person linked written
 * under its line the way a script says one (src/film-cues.ts). So a chat that
 * reads a film and sends its script back, changed, sends the clips back with
 * it, and a line that didn't change keeps what was on it either way.
 */
export function filmScript(now: Pick<FilmNow, "film" | "rules">): string {
  const acts = now.film.acts.length > 1, out: string[] = [];
  let act = -1;
  for (const s of now.film.sections) {
    const lines = s.blocks.flatMap((b, i) => {
      const words = ["vo", "words", "sync"].includes(b.sound.mode) ? b.sound.text.replace(/\s+/g, " ").trim() : "";
      if (!words) return [];
      const l = now.rules.find((r) => r.on && r.kind === "link" && r.link && r.section === s.id && r.block === i)?.link;
      const cue = l ? `\n[clip: ${[b.picture.what.replace(/[[\]|]/g, " ").replace(/\s+/g, " ").trim(), l.url, l.atS !== undefined ? `${clock(l.atS)}${l.tillS !== undefined ? `-${clock(l.tillS)}` : ""}` : "", l.who ?? "", l.terms ?? "", b.sound.mode === "sync" ? "own sound" : ""].filter(Boolean).join(" | ")}]` : "";
      return [`${words}${cue}`];
    });
    if (!lines.length) continue;
    if (acts && s.act !== act) { act = s.act; const a = now.film.acts[act]; out.push(`# ${typeof a === "string" ? a : a.name}`); }
    out.push(`${acts ? "##" : "#"} ${s.title}`, ...lines);
  }
  return out.join("\n\n");
}

/** What a script would do to a film, in sentences. */
export function swapSays(s: SwapSeen): string {
  const lines = s.sections.flatMap((x) => x.lines), said = lines.filter((l) => l.words), aside = s.aside.filter((l) => l.words || l.has.clip);
  const stay = said.filter((l) => l.how === "same").length, re = said.filter((l) => l.how === "reworded"), fresh = said.filter((l) => l.how === null).length, clips = lines.filter((l) => l.link).length, again = re.filter((l) => l.again).length;
  const cut = (t: string) => (t.length > 90 ? `${t.slice(0, 89)}…` : t);
  return [
    `${count(stay, "line")} ${stay === 1 ? "stays" : "stay"} as ${stay === 1 ? "it is" : "they are"}, ${re.length} ${re.length === 1 ? "is" : "are"} reworded, ${fresh} ${fresh === 1 ? "is" : "are"} new, and ${clips === 1 ? "1 new clip is" : `${clips} new clips are`} linked.`,
    again ? `${count(again, "reworded line")} had a recording of the old words, which would need recording again.` : "",
    aside.length ? `${count(aside.length, "line")} would be set aside, kept with ${aside.length === 1 ? "its" : "their"} clips:\n${aside.slice(0, 15).map((l) => `- ${cut(l.words || l.what)}`).join("\n")}${aside.length > 15 ? `\n- and ${aside.length - 15} more` : ""}` : "Nothing would be set aside.",
    s.scenes.length ? `Sections told as one scene that would go back to separate shots: ${s.scenes.join(", ")}.` : "",
  ].filter(Boolean).join("\n");
}

/** The tools, for one person and one connection. `origin` is the site's own address, for links. */
export function connectServer(db: D1Database, userId: string, grant: string, origin: string): McpServer {
  const link = (id: string) => `${origin}/p/${id}/film`;
  const film = async (a: Record<string, unknown>) => {
    const project = await getProject(db, given(a, "film_id", 64), userId), plan = project ? await getFilmPlan(db, project.id) : null;
    return project && plan ? { project, plan } : null;
  };
  const NO_FILM = "There's no film of theirs with that id. Call list_films for the ones there are.";
  const script = (a: Record<string, unknown>): string | ToolResult => {
    const s = typeof a.script === "string" ? a.script : "";
    if (!s.trim()) return no("The script is empty.");
    if (s.length > SCRIPT_MAX) return no(`That script is longer than a film can take (${SCRIPT_MAX.toLocaleString("en-US")} characters). Start the film with the first part and use add_to_film for the rest.`);
    const loose = looseIn(s);
    return loose ? no(`This script has ${count(loose, "thing")} in it that would be read out as words: links written into the lines, or rows of a table. Put each link in a cue on its own line under the words it goes with, like [clip: what is seen | https://link | 1:02-1:20 | who owns it], and call this again. script_format has the whole form.`) : s;
  };
  const tools: Record<string, (a: Record<string, unknown>) => Promise<ToolResult>> = {
    async list_films() {
      const films = await listFilms(db, userId);
      if (!films.length) return say("They have no films yet. start_film makes one from a script.");
      const rows = await Promise.all(films.slice(0, 30).map(async (f, i) => {
        /* The newest few are worked out; past those a film is its name and its link. */
        const plan = i < 10 ? await getFilmPlan(db, f.id).catch(() => null) : null, now = plan ? await filmNow(db, f.id, plan) : null;
        if (!now) return `- ${f.title || "Untitled"} (id ${f.id})\n  ${link(f.id)}`;
        const st = standing(now.film, shotsNow(now));
        return `- ${f.title || "Untitled"} (id ${f.id}), ${fmt(now.film.totalS)}. ${st.level}: ${st.why}\n  ${link(f.id)}`;
      }));
      return say(`${rows.join("\n")}${films.length > 30 ? `\nAnd ${films.length - 30} older ones.` : ""}`);
    },
    async get_film(a) {
      const f = await film(a);
      if (!f) return no(NO_FILM);
      const now = await filmNow(db, f.project.id, f.plan), st = standing(now.film, shotsNow(now)), text = filmScript(now);
      return say([`${f.project.title || "Untitled"}, ${fmt(now.film.totalS)}, ${count(now.film.sections.length, "section")}. ${link(f.project.id)}`, `${st.level}: ${st.why}`, `${countsSay(st.counts).join(". ")}.`, st.moves[0] ? `Next: ${st.moves[0].says}` : "", "", "The script as it is now:", "", text.length > 60_000 ? `${text.slice(0, 60_000)}\n[the rest is on the film's own page]` : text].filter((x, i) => x || i === 4 || i === 6).join("\n"));
    },
    async script_format() {
      return say(HANDOFF);
    },
    async start_film(a) {
      const title = given(a, "title", 140).trim(), s = script(a);
      if (!title) return no("The film needs a name.");
      if (typeof s !== "string") return s;
      const id = await createFilmFromScript(db, userId, { title, claim: given(a, "claim", 300), script: s });
      await setTold(db, id, TOLD_FIRST);
      const plan = (await getFilmPlan(db, id))!, now = await filmNow(db, id, plan), shots = now.film.sections.reduce((n, x) => n + x.blocks.length, 0);
      await wrote(db, userId, grant, "start_film", `Started “${title}”`, id);
      return say(`Started “${title}”: ${count(now.film.sections.length, "section")}, ${count(shots, "shot")}, ${fmt(now.film.totalS)}, with ${count(now.finds.length, "clip")} linked.\n${link(id)}\nThe words are as written. Linked clips are shown as the person's own links, not checked by Aldershot. They record their lines and fetch the clips from that page.`);
    },
    async add_to_film(a) {
      const f = await film(a), s = script(a);
      if (!f) return no(NO_FILM);
      if (typeof s !== "string") return s;
      const added = await addToFilm(db, f.project.id, s);
      if (!added.length) return no("Nothing was added: the script had no sections in it.");
      await wrote(db, userId, grant, "add_to_film", `Added ${count(added.length, "section")} to “${f.project.title}”`, f.project.id);
      return say(`Added ${count(added.length, "section")} to the end of “${f.project.title}”.\n${link(f.project.id)}`);
    },
    async preview_script_change(a) {
      const f = await film(a), s = script(a);
      if (!f) return no(NO_FILM);
      if (typeof s !== "string") return s;
      const seen = await seeSwap(db, f.project.id, s, f.project.title || "Untitled");
      return seen ? say(`If this script replaced the one “${f.project.title}” has:\n${swapSays(seen)}\nNothing has been changed.`) : no(NO_FILM);
    },
    async change_script(a) {
      const f = await film(a), s = script(a);
      if (!f) return no(NO_FILM);
      if (typeof s !== "string") return s;
      const seen = await swapIn(db, f.project.id, s, f.project.title || "Untitled");
      if (!seen) return no(NO_FILM);
      await wrote(db, userId, grant, "change_script", `Changed the script of “${f.project.title}”`, f.project.id);
      return say(`The script of “${f.project.title}” is changed.\n${swapSays(seen).replace(/(\d+ lines?) would be set aside/, (_m, n: string) => `${n} ${n.startsWith("1 ") ? "was" : "were"} set aside`).replace(/would need/g, "need").replace(/would go back/g, "went back").replace("Nothing would be set aside.", "Nothing was set aside.")}\nThe script before is kept: put_script_back restores it.\n${link(f.project.id)}`);
    },
    async put_script_back(a) {
      const f = await film(a);
      if (!f) return no(NO_FILM);
      const before = (await scriptsBefore(db, f.project.id))[0];
      if (!before || !(await putBack(db, f.project.id, before.id))) return no("This film's script hasn't been changed, so there is nothing to put back.");
      await wrote(db, userId, grant, "put_script_back", `Put the script of “${f.project.title}” back`, f.project.id);
      return say(`The script “${f.project.title}” had before is back, with everything that was on it. The one it replaced is kept too.\n${link(f.project.id)}`);
    },
    async add_notes(a) {
      const text = given(a, "text", 300_000).trim(), f = a.film_id ? await film(a) : null;
      if (!/[\p{L}\p{N}]/u.test(text)) return no("The notes are empty.");
      if (a.film_id && !f) return no(NO_FILM);
      const name = given(a, "title", 80).trim() || text.split("\n")[0].replace(/^#+\s*/, "").slice(0, 60) || "Notes", id = await makePile(db, userId, [{ name, text }], f?.project.id ?? null);
      await wrote(db, userId, grant, "add_notes", `Left notes: “${name}”`, f?.project.id ?? null);
      return say(`The notes are in Aldershot as a pile called “${name}”${f ? `, for “${f.project.title}”` : ""}.\n${origin}/pile/${id}\nNothing has been made of them. The person can have them sorted into a script on that page; it shows what that costs first.`);
    },
  };
  return {
    instructions: INSTRUCTIONS,
    tools: TOOLS,
    async call(name, args) {
      try {
        return await tools[name](args);
      } catch (e) {
        /* A script that can't be laid out says why in a sentence, and that sentence is for whoever wrote it. Anything else is ours. */
        if (e instanceof ScriptError) return no(e.message);
        console.error(`[connect] ${name} failed`, e);
        return no("That didn't work, and the fault is Aldershot's. Nothing was changed. Try once more; if it fails again, tell the person.");
      }
    },
  };
}
