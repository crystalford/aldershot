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
 * WHAT ISN'T HERE, on purpose: deleting anything; exporting; anything that
 * spends on the person's Claude key. Those stay presses of the person's own.
 * Scout is the one that spends and can be sent from here, as often in a day as
 * they have said in Settings and never before they have (decision 250).
 *
 * AND THE MATERIAL (src/material.ts, decision 89). The owner: "what if
 * Scout maybe finds a clip but my claude session didn't, so i wrote the
 * script without it, like how could both of them be in sync". Both work from
 * one collection: `read_material` gives a chat everything in it and what
 * Scout found for the film, and `add_material` puts a chat's finds where the
 * person and Scout will see them, never the same thing twice.
 *
 * What a tool answers is sentences and the film's own link, short, because a
 * chat pays for every word of it.
 */
import { askOpen } from "./open-fetch.ts";
import { allLeft, type LeftAt, leftAt, lessons, lessonSays, slowPlaces } from "./film-left.ts";
import { askSeen, findSeen, placed, plainAsk, seenLeft, type Eyes, type Placed } from "./seen.ts";
import { filmVideos } from "./film-footage.ts";
import { tellAll } from "./film-delivery.ts";
import { curvesOf } from "./film-studio.ts";
import { listSources } from "./sources.ts";
import { groupsOf, groupWords, library, makeGroup, saidInLibrary } from "./footage-library.ts";
import { dayIn, fileOn, fileText, keepFact, personFile } from "./person-file.ts";
import { newWithFits, uploadsFor } from "./channel-watch.ts";
import { getStory, keepStory, storiesOn, storyText, storyWords, tellingsOf } from "./story.ts";
import { ownBrief } from "./own-style.ts";
import { OVER_SAYS } from "./film-over.ts";
import { toldSays } from "./film-told.ts";
import { askCheck, checkSeen, checksLeft, checksSay } from "./film-check.ts";
import { filmParts } from "./film-parts.ts";
import { askX, postsToRead, readPosts, type AskPost } from "./film-posts.ts";
import { KEEP_SAYS, keepShot, shelfOf, withKept } from "./shelf.ts";
import { createProject, getProject, listProjects } from "./projects.ts";
import { addPieces, already, clipJobs, clockS, clockSays, fileOf, isPieceKind, isVideoLink, materialCounts, materialOf, PIECES_MAX, queueClips, WORDS_MAX, type NewPiece, type Piece } from "./material.ts";
import { meet } from "./material-use.ts";
import { CAPTIONS_MOST, framesAsk, framesOf, seeVideo } from "./see-video.ts";
import { awayOr, fetchable, fetcherStatus, mayFetch, ownFootage, whyOf } from "./home-fetch.ts";
import { footageLink, ownVideos, saidInYours } from "./film-own-footage.ts";
import { filmScript, withPart } from "./film-write.ts";
import { withoutGaps } from "./film-gaps.ts";
import { quoteLost } from "./film-watch.ts";
import { youtubeId } from "./find-embed.ts";
import { HITS_MOST, saidWhere, videosOf, VIDEOS_MOST, waitSays } from "./film-said-where.ts";
import { addOwnChannel, advanceOriginals, askOriginals, channelsIn, clipsIn, isOwn, originalOpen, originalsOf, ownChannels, rowFor } from "./film-original-store.ts";
import { leftSays } from "./ui/pages/film-originals.ts";
import { saidLines } from "./ui/pages/film-shorts.ts";
import { suggestShorts } from "./film-shorts.ts";
import { GRADE_NAME } from "./shorts.ts";
import { tenths } from "./film-cues.ts";
import { askLook, watchUrl, WHOLE_PILE, type Result } from "./home-look.ts";
import type { PictureFinding } from "./film-picture-lints.ts";
import { movesSay, WATCH, watchOf, type Watch, type watchSheet } from "./film-eyes.ts";
import type { PlayShot } from "./film-player.ts";
import { clock, numbered, seeFilm, seeShot, TILES_MOST, type Tile } from "./film-see.ts";
import { checkStorage } from "./storage.ts";
import { createJob } from "./jobs.ts";
import { createRun, writeBeats } from "./scout-store.ts";
import type { JobMessage } from "./queue.ts";
import { askLifts, liftsWrong } from "./film-lift.ts";
import { CLIP_KINDS } from "./film-clips.ts";
import { brokenSays, EMPTY, MEASURES, MOST as TREAT_MOST, nextSteps, readTreatment, saveTreatment, shotsOf, treatmentOf, treatmentShort, treatmentWhole, wouldBreak } from "./film-treatment.ts";
import { askShot, shotState } from "./film-looks.ts";
import { layerName } from "./film-layers.ts";
import { pastOf, pastSays } from "./film-past.ts";
import { oppositesOf, pictureOn } from "./film-opposite.ts";
import { numbersSay } from "./film-numbers.ts";
import { askDrop, DROP_MADE, shotIs } from "./file-drop.ts";
import { askForClips, clipsArriving, clipsSay } from "./home-arriving.ts";
import { getUserById } from "./user.ts";
import { addToFilm, createFilmFromScript, writeOnto, filmNow, getFilmPlan, listFilms, MUSIC_SAYS, type FilmNow } from "./film-store.ts";
import { allFound } from "./film-crew.ts";
import { ScriptError, SCRIPT_MAX } from "./film-script.ts";
import { HANDOFF } from "./film-cues.ts";
import { duplicateProject } from "./library-ops.ts";
import { filmThen, goBackTo, versionsOf } from "./film-versions.ts";
import { putBack, scriptsBefore, seeSwap, swapIn, type SwapSeen } from "./film-swap-store.ts";
import { shotsNow } from "./film-player.ts";
import { countsSay, standing } from "./film-standing.ts";
import { setTold, TOLD_FIRST } from "./film-wide.ts";
import { changeSettings, getSettings, PERSONS_OFF, readSettings, settingsBrief, settingsSay } from "./film-settings.ts";
import { FINISHES } from "./film-finish.ts";
import { ROOMS } from "./film-pace.ts";
import { LOOKS } from "./picture-look.ts";
import { WIDE_RULES, WIDE_TEXT } from "./film-wide.ts";
import { inSet, setNow } from "./film-set.ts";
import { answersFor, answersTold, askTurn, leftIn, settledKeys } from "./turn-store.ts";
import { CHANGES_MOST, OPTIONS_MOST, readOptions, type TurnOption } from "./turn.ts";
import { looseIn } from "./pile.ts";
import { makePile } from "./pile-store.ts";
import { fmt } from "./rules.ts";
import { wrote } from "./connect-auth.ts";
import { findLine } from "./find-line.ts";
import { NAMES_MOST, namesWritten } from "./film-names.ts";
import { addName, askNames, nameRows, namesOut, namesToLook, type NamesAsk } from "./film-names-store.ts";
import { inOrder, plainSubject, searchSaid } from "./said-by-year.ts";
import { aboutsFor, dayOf } from "./video-about.ts";
import { youtubeWords } from "./film-youtube.ts";
import { isKept, keptSays, keptTouched } from "./film-keep-shot.ts";
import { askAgain, FINDER, foundIn, LOUD_MOST, readings, redoNow, saidOf, takeOff, WHY_LETTERS } from "./film-redo.ts";
import type { FilmTake } from "./film-takes.ts";
import { aheadOf, LIBRARIES, LIBRARY_NAMES, lineSays, scoutLeave, searchLibraries } from "./connect-reach.ts";
import { ARCHIVE_PROBLEMS, archiveItem } from "./stock-archive.ts";
import { STOCK_Q_MAX } from "./stock-nasa.ts";
import { askReel, BAND_TEXT, filmReels, judgeShots, REEL_MAX_BYTES, reelNow } from "./film-reels.ts";
import { cantAsk, questionBeat, questionSearches, subjectOf } from "./material-scout.ts";
import { SCOUT_CEILING } from "./scout-stop.ts";
import { allOf, onceEach, PLACES_MOST, SPAN_MOST, SPAN_USUAL, addPiece, askPieces, CODE_MOST, type Drawer, dropPiece, fontAsked, FONTS_MOST, FOR_SAYS, type Piece as Drawn, PIECE_FOR, type PieceFor, piecesLeft, piecesWrong, TheirCode, withPieces } from "./film-pieces.ts";
import { ulid } from "./id.ts";
import { HOW_TO_DRAW } from "./how-to-draw.ts";
import { guideFor, guideText } from "./guide.ts";
import type { McpServer, ToolDef, ToolResult } from "./connect-mcp.ts";

export const INSTRUCTIONS = [
  "Aldershot turns a script into a film: each paragraph becomes a shot, timed by how long it takes to say, with what is seen on it. These tools work on the films of the person who connected.",
  "These tools call what the person is making a film. Aldershot calls it a video on every page, so say video, or your video, when you talk to them, and keep film for a movie or old footage.",
  "To start a film, call start_film with the whole script. Call script_format first to see how to say what is seen under each line (a clip with its link and times, a photo, a drawing, a quiet shot).",
  "Only use links and times the person gave you or that you found and can point to. Never make one up: Aldershot shows every link as the person's own and unchecked.",
  "find_words finds every time something is said in the videos a film links to. Use it for exact quotes and their times instead of guessing.",
  "person_file is everything the person has on somebody, across every project. Read it before you write or change a script about anybody; when you find a fact about them with a source, offer to keep it there with add_to_person_file.",
  "what_they_said lays out everything said about a subject by the day each video went up. Use it when somebody asks what a person has said about something, or how it changed.",
  "manual says everything Aldershot can do and what to write for each: editing moves like freezing somebody or matching faces across cuts, sound, music, rules. Read it when somebody asks what is possible, and before suggesting how a film could be cut better.",
  "Every film has a treatment: what it is about, the moments that have to happen and the two things that make each, its rules, and what was turned down. get_film starts with it. With none, work one out with the person before you write or cut: ask what has to happen and which two things make it happen, and keep it with write_treatment. Change it when what you find changes the film, and say so.",
  "What you make in your own workspace can go on a film: a score, a designed sequence or a picture you drew in code. send_file gives an address to send it to. Don't ask the person to carry a file across for you.",
  "You can see a film: look_at_film shows twelve shots at a time by number, check_film shows the same shots as they will come out and what is wrong with them, watch_film shows twenty seconds of the finished film with its sound drawn under it, watch_shot shows one shot finished, seconds after you change it, look_at_shot shows one shot's video frame by frame with its times, and change_shot changes one shot. Look before you choose a moment in a video, and look at what you changed. look_at_video shows a video that isn't in any film: look before you put a clip in a script, so nobody finds out afterwards that it had somebody else's captions on it.",
  "To change a film that exists, read it with get_film, call preview_script_change to see what would change, and tell the person before calling change_script. The script before is kept and put_script_back restores it; list_versions has every one before that. To try another way of cutting a film, or before replacing part of it with something different, make a copy with copy_film, so nothing the person had is gone.",
  "A quote is what somebody really said. Never shorten one without telling the person, with the words that would go, before you change it. When a clip is too long, a second clip over the end of it, or the quote in two pieces, keeps all of it.",
  "film_style says how the whole film is cut and looks: captions, credits, the music made for it, how much room is left after a line, the finish over it, how generated pictures look. change_film_style changes any of those. When somebody asks for a feeling (tighter, warmer, calmer), read it and choose the settings yourself: say what you will change in plain words, never the names of the switches.",
  "Anything Aldershot doesn't already have, you can make: how_to_draw says how to write a title, a graphic, a whole look or a 3D scene in code, with the line's timing and the shot's own footage in it. When somebody wants something designed, or says a video looks plain or like a template, design it for that video: say what you have in mind in a sentence, look at it with try_drawing until it is good, then put_drawing.",
  "Some decisions are the person's: which clip is better, how it should end, what to leave out. In a chat, ask them there. When they would rather answer later or on their phone, or you are working while they are away, use ask_person. get_film says when they have answered; read_answers has what they said.",
  "When you go through what somebody has recorded, call read_recordings first: it has what Aldershot's own checks found. Put every line you think should be read again on their list with record_again, with the reason, so it is on their page as something to do and not only in this chat.",
  "Everything you change on a film is one set on the film's page until the person keeps it or puts it all back, so make the changes that belong together and then tell them, in plain words, what is different and that it is there to look at.",
  "A project can also be a collection: clips, quotes, figures, notes and questions kept in no order before there is a script. Start one with start_collecting. Before writing or changing any script, call read_material for the project: it has what the person collected and what Aldershot's Scout found, which may not be in your conversation. Say what is there that the script doesn't use, or that disagrees with it. When you find something worth keeping, save it with add_material as you go.",
  "Looking for footage: search_archives looks through the free libraries (the Internet Archive with the American government's own films, the Library of Congress, Wikimedia Commons, NASA, Pixabay) and answers at once. What it finds on the first three is brought into the video by Aldershot itself, in a minute or so, and doesn't wait for their computer, and break_into_shots goes through a film from the Internet Archive and shows every shot in it with its times. Anything from YouTube comes through the person's own computer, slowly, and the answer says how long: believe it, and do the rest meanwhile.",
  "These tools can't delete, export or record. Only send_scout costs money, and it runs only if the person has let connected chats send him, in Settings. For the rest, give the person the film's link.",
].join("\n");

const str = (description: string) => ({ type: "string", description });
const def = (name: string, title: string, description: string, properties: Record<string, unknown>, required: string[], writes: boolean): ToolDef => ({ name, title, description, inputSchema: { type: "object", properties, required, additionalProperties: false }, annotations: { title, readOnlyHint: !writes, destructiveHint: false, idempotentHint: !writes, openWorldHint: false } });
const FILM_ID = str("The film's id, from list_films.");
const SHOT = { type: "integer", minimum: 1, description: "The shot's number, from look_at_film." };
const SCRIPT = str("The whole script, as plain text. A line starting with # names a section. What is seen goes in square brackets under the words it goes with; see script_format.");

/** What a drawing is given as, tried or put in. */
const DRAWING = {
  for: { type: "string", enum: [...PIECE_FOR], description: "What it is for: shot (then give shot, or shots for one thing that carries on over several), cut, the way into a shot from the one before it (then give shot), titles, words, names, captions, or look, the code the others share. Left out, a shot." },
  shot: { type: "integer", minimum: 1, description: "The shot's number, from look_at_film. For try_drawing with titles, words, names, captions or look: which shot to try it on." },
  shots: { type: "array", minItems: 2, maxItems: 40, items: { type: "integer", minimum: 1 }, description: "For one graphic that comes back and grows: every shot it is on." },
  before: { type: "number", minimum: 0, maximum: SPAN_MOST, description: "For a cut: how many seconds of the shot before it takes. 0.5 if left out." },
  after: { type: "number", minimum: 0, maximum: SPAN_MOST, description: "For a cut: and of the shot it goes into." },
  places: { type: "array", maxItems: PLACES_MOST, items: { type: "string" }, description: "Real places to be given the shapes and positions of: a country, a state or province, or a town with what it is in, like Dalhart, Texas." },
  code: str("The whole code, as how_to_draw says: an ES module that exports draw."),
  fonts: { type: "array", maxItems: FONTS_MOST, items: { type: "string" }, description: "Typefaces from Google Fonts, like Abril Fatface or Inter:wght@400;700." },
  through: { type: "boolean", description: "For a shot: what is under it shows wherever nothing is drawn." },
  id: str("One that is in the film already, to change it."),
  edits: { type: "array", maxItems: 40, items: { type: "object", properties: { was: { type: "string" }, now: { type: "string" } }, required: ["was", "now"], additionalProperties: false }, description: "With id: what to change in its code. Each was is in it exactly once." },
};

export const TOOLS: readonly ToolDef[] = [
  def("list_films", "List your videos", "The person's films, newest first: each one's id, name, link, length and where it stands.", {}, [], false),
  def("get_film", "Read a video's script", "One film: where it stands, what to do next, whether its clips are in yet, and its whole script as it is now, with what is seen on each line.", { film_id: FILM_ID }, ["film_id"], false),
  def("look_at_film", "See a video's shots", "A picture of twelve shots of a film as they are on screen, each with its number, and what is said and seen on each. Use the numbers with look_at_shot and change_shot. Look before changing what is seen, and again after.", { film_id: FILM_ID, from_shot: { type: "integer", minimum: 1, description: "The number of the first shot to show. 1 when it is left out." } }, ["film_id"], false),
  def("check_film", "Check how a video came out", "The film as it will come out: a frame of twelve shots from a small copy of it, with their titles, words, rings and finish on them, and what is wrong with the sound of all of it: where nothing can be heard, where somebody is cut off, and where music covers a voice; and which clips have somebody else's cuts in them already. The first call after a change starts the copy, which takes a few minutes; call it again for the answer. Do it once a round of changes is done, not after each one.", { film_id: FILM_ID, from_shot: { type: "integer", minimum: 1, description: "The number of the first shot to show. 1 when it is left out." } }, ["film_id"], false),
  def("watch_film", "Watch and listen to a video", "Twenty seconds of the film as it will come out, as one picture read like a timeline: two frames a second, and under them the sound (the voice in blue, music and everything else in grey), how much is moving (green), the words where they are said, and a red line where each cut is. With it, in seconds: how long after each cut the voice starts and how long it stops before the next, where music plays alone, where there is nothing to hear, and where the picture stands still. Use it to judge pace, cuts and sound, which still frames can't show. close gives five seconds at eight frames a second, for one cut or one move. It reads the same small copy as check_film, so the first call after a change starts that copy and takes a few minutes.", { film_id: FILM_ID, from: str("Where to start, like 1:12. The start when it is left out."), shot: { type: "integer", minimum: 1, description: "Or start a second before this shot, by its number from look_at_film." }, close: { type: "boolean", description: "Five seconds close up instead of twenty." } }, ["film_id"], false),
  def("watch_shot", "See one shot as it comes out", "One shot finished as the export makes it, with everything on it: its cuts, what is written over it, its crop, its finish. Frames up to eight a second, each with its time. It takes seconds, so use it after every change to a shot, and look before you say how it turned out. It has no sound: watch_film has that, of the whole video.", { film_id: FILM_ID, shot: SHOT }, ["film_id", "shot"], false),
  def("look_at_shot", "Look at one shot's video", "Twelve frames of the video on one shot, across the part it uses and a few seconds either side, each with its time in the video. For choosing a better moment, or checking what is in one. Under a line with several clips, a few frames of each.", { film_id: FILM_ID, shot: SHOT, clip: { type: "integer", minimum: 1, description: "Under a line with several clips, which one to look at closer: 1 for the first. Optional." } }, ["film_id", "shot"], false),
  def("look_at_video", "Look at a video before using it", "Up to twenty-four frames of any YouTube video, spread across it or across a part of it, each with its time; and its name, channel, date, length and captions for that part. Nothing has to be in a film. Look at the whole of it first, then at the part that looks right, before putting a clip in a script. The person's own computer fetches YouTube's small preview pictures, so the first call asks and the next, a minute later, has them.", { url: str("The video's link."), from: str("Where to start looking, like 2:14. Optional."), to: str("Where to stop, like 3:00. Optional."), film_id: str("The film or collection it might be for. Optional.") }, ["url"], false),
  def("search_archives", "Search the free libraries", "Looks for photographs, video and old films that are free to use: the Internet Archive, with over thirteen thousand films the American government made, the Library of Congress, Wikimedia Commons, NASA and Pixabay, all at once. Old newsreels, industrial and training films are the richest of it: try the words of their time. Each comes with its page, whose it is and its terms. Needs no script and no YouTube, and answers straight away. Use a few plain words for the thing itself, and try other words when little comes back.", { words: str("What to look for, in a few plain words: “Toshiba factory”, “wheat harvest 1930s”."), where: { type: "array", maxItems: 5, items: { type: "string", enum: [...LIBRARIES] }, description: "Which libraries. All of them when it is left out." } }, ["words"], false),
  def("break_into_shots", "Break old footage into its shots", "Goes through a film from the Internet Archive and finds every shot in it: where each starts and ends, how it moves, and a picture of twelve of them at a time. The first call copies the film in and starts; call again in a few minutes for the shots, then with from_shot for more. Use it on a film search_archives found, before choosing a moment.", { film_id: str("The video or collection it is for, from list_films."), link: str("The film's page on the Internet Archive, like https://archive.org/details/…"), from_shot: { type: "integer", minimum: 1, description: "The number of the first shot to show. 1 when it is left out." } }, ["film_id", "link"], true),
  def("send_scout", "Send Scout to look", "Sends Scout, Aldershot's researcher, to look for footage of something, or for people on record who answer a question. No script is needed. It takes a few minutes and costs the person money on their own Claude key, so it runs only if they have let connected chats send him, in Settings; if they haven't, the question is saved and they can send him from the page. Call it again with the same question for what he found.", { film_id: str("The video or collection it is for, from list_films."), question: str("What he should look for, as one question: “Who has filmed inside a Toshiba memory plant in the 1980s?”"), note: str("Anything that helps: names, dates, where you have already looked. Optional.") }, ["film_id", "question"], true),
  def("find_words", "Find every time words are said", "Every time a word or a phrase is said in the videos a film links to, with its time and the words round it: for a supercut, or for finding a quote. Their own computer reads the videos' captions, so the first time takes a few minutes; call it again for the rest. Works for a film or a collection.", { film_id: str("The project's id, from list_films."), words: str("The word or the phrase, as it is said."), videos: { type: "array", maxItems: 40, items: { type: "string" }, description: "Links to the videos to look in, when it isn't the ones the film links to." } }, ["film_id", "words"], false),
  def("what_they_said", "What was said about a subject, by date", "Every part of the videos a project links to where a subject comes up, oldest first, with the day each video went up, its time and the words themselves: for how somebody's story changed over the years. Think of the ways it gets said out loud, not only its name, and give them all in words: for driving, also car, licence, behind the wheel. Read what comes back before saying two parts disagree, and give both with their dates and links. Their own computer reads the videos' captions, so the first time takes a while; call it again for the rest.", { film_id: str("The project's id, from list_films."), subject: str("What it is about, in a word or a few."), words: { type: "array", maxItems: 40, items: { type: "string" }, description: "Other words and short phrases people use when they talk about it." }, videos: { type: "array", maxItems: 40, items: { type: "string" }, description: "Links to the videos to look in, when it isn't the ones the project links to." } }, ["film_id", "subject"], false),
  def("person_file", "Read the file on a person", "Everything the person you are helping has on somebody, across all their projects: what that somebody has said with the day each video went up, its link and times, and which projects used it already; facts and notes with their dates; what is new on the channels that are watched, and which video each may fit; and every line of the person's own that names them. Read it before writing or changing a script about anybody, so nothing is said twice and the dates are right. Give about to also find where a word or phrase is said in all of that somebody's videos that have been read.", { name: str("Who it is about, as the person says it."), about: str("A word or phrase to look for in everything they have said. Leave it out for the file alone.") }, ["name"], false),
  def("track_story", "Every telling of a story", "One story somebody tells, every time they told it: each telling in full from the captions of all their videos that have been read, by the day it went up, with its link and time, and the numbers that aren't the same in every telling. Give words the first time, or to look with others: the story is kept in the person's file under its name and its words, so the next time the name alone is enough. It is found by rule and costs nothing.", { name: str("Whose story, as in person_file."), story: str("A short name for it, such as The day the shop burned."), words: { type: "array", items: { type: "string" }, description: "Words that come up whenever it is told: three to ten, a place, a thing, a name. A telling has at least two of them close together." } }, ["name", "story"], true),
  def("add_to_person_file", "Keep a fact in a person's file", "Keeps one fact about somebody in their file, where every video about them will have it: what happened or what is true, its day, and the link it is from. Only what a source says, with its link; never a guess, and nothing about anybody's health, family or home that isn't what the video is about.", { name: str("Whose file."), fact: str("One thing, in a sentence."), day: str("When, as 2014, 2014-06 or 2014-06-02. Leave it out when nobody knows."), url: str("Where it is from."), names: { type: "array", items: { type: "string" }, description: "Only when there is no file on them yet and the person wants one: the names that would be in their videos' titles or channel. The file is made, and every video with one of them is in it." } }, ["name", "fact"], true),
  def("where_people_leave", "See where a video loses people", "Before a video is posted: its slow places, each with what makes it slow, and how the person's own viewers took places like that in the videos they have given YouTube's numbers for. After: the shots people left at and went back to, from YouTube's own numbers. Slow can be right, so ask before taking a long look at somebody out. Use it when somebody asks if a video drags, what to tighten, or how the last one did.", { film_id: FILM_ID }, ["film_id"], false),
  def("youtube_description", "Write what goes under it on YouTube", "The chapter list and every source in the order it appears, for the film as it is now, ready for YouTube's description box. What the film is about is for the person to say, above it: offer to help with that. YouTube's times and links in it are worked out from the film: never change them.", { film_id: FILM_ID }, ["film_id"], false),
  def("suggest_shorts", "Suggest shorts from a video", "The exchanges in a film that would make sense by themselves as a vertical short of fifteen seconds to a minute: somebody in a clip says something and it is answered. Each has everything said in it, by whom, how long it is and why it was picked, in the film's order. Read the words and say which you think are strongest and why: what was picked was picked by rules, and you can read. Making one is the person's to press, on the page it links to.", { film_id: FILM_ID }, ["film_id"], false),
  def("find_originals", "Find the originals of the clips", "For a film about somebody made from other people's uploads of them: each clip, and the same moment in the person's own videos, found by what is said in both, with its link and times and anything the upload left out of the middle. Their own computer does the reading and the searching and it costs nothing, but a whole film can take hours, so call it again later for the rest. Give channel the first time: ask whose channel it is, or choose from the ones it names, and never guess an address. Tell the person what was left out of a clip: it changes what the clip is. They press Use the original on the page, or ask you to change the shot with change_shot.", { film_id: FILM_ID, channel: str("The person's own channel: its address or @name. Leave it out once it has been given.") }, ["film_id"], true),
  def("find_line", "Find a line from a film or a show", "Where a line can be found on YouTube, and when it is said in it: for a cut-in, where somebody else's line answers what was just said. Their own computer does the searching and the reading, so the first call starts it; call again in a minute or two for the answer. Never guess a link or a time instead.", { film_id: str("The project's id, from list_films."), line: str("The line, word for word."), from: str("What it is from, and who says it, like: Community, Chang.") }, ["film_id", "line"], false),
  def("list_footage", "List their own videos", "The person's own videos on Footage: recordings, files they put in, and what came from an archive they connected, each with the link that puts it in a script. Any clip can use one: [clip: what is seen | the link | 4:10.37-4:16.02 | me | free]. Times can be to the hundredth. Use find_in_footage to find a moment by what is said.", { name: str("Only the ones with these words in their name. Optional.") }, [], false),
  def("find_opposite", "Find what answers a shot", "For a moment made of two things, such as the crowd leaving and the floor with nobody on it. Look at the shot first and think what it says. Then say what would say the contrary, as things that would be seen, a few different ways: turn one thing round and keep the rest (the same gates with nobody there, one pair of hands, the same street now). Only you can know which contrary the moment is about. It finds those in all the footage they have and puts first the ones that look most like the shot they would sit beside, with a picture of them together. It costs nothing.", { film_id: FILM_ID, shot: SHOT, would_show: { type: "array", items: { type: "string" }, minItems: 1, maxItems: 5, description: "What would be seen, each in a few plain words." } }, ["film_id", "shot", "would_show"], true),
  def("find_in_footage", "Find words in their own videos", "Every time some words are said in the person's own videos, with the link and the times the first word starts and the last one ends, to the hundredth: ready to put in a script. It costs nothing.", { words: str("The words, as they were said. A few in a row that would only be said there."), video: str("The link of one video from list_footage, to look only in that. Optional.") }, ["words"], false),
  def("find_by_picture", "Find footage by what is seen", "Finds moments in the person's footage by what is in the picture: somebody laughing, holding up a card, an empty street. It looks at the clips and photos in their projects and at their own videos, not at videos known only by a link. Say what would be seen, in a few plain words, and not who it is: it knows no faces. Each find says how close it is, where it is used, and its link and time where there is one. Look at a find with look_at_shot or look_at_video before it goes in a script. The first time, their footage has to be looked at once; call it again later for the rest.", { what: str("What is in the picture, in a few plain words.") }, ["what"], true),
  def("read_shelf", "Read their shelf", "The clips and moves the person keeps to use again in any film, each with its name, what it is, and how to use it in a script: [kept: name]. Look here before hunting for something they may already have.", {}, [], false),
  def("keep_on_shelf", "Keep a shot for other videos", "Puts what is on a shot (its clips and what is done with them: a cut-in, a run of matched faces, a crop) on the person's shelf under a name, to use in any film. Its words stay with the film.", { film_id: FILM_ID, shot: SHOT, name: str("What to call it. Short, and what somebody would ask for it by.") }, ["film_id", "shot", "name"], true),
  def("read_treatment", "Read the plan for a video", "The treatment: what the film is about, what the viewer should feel, the moments and the two things that make each one, its look, its sound, its set pieces, its rules with which are kept, what is left out, and what the person has turned down already. After it comes what they chose, and turned down, in their other videos. Read it before you plan a new one. get_film gives the short of it every time.", { film_id: FILM_ID }, ["film_id"], false),
  def("write_treatment", "Write or change the plan for a video", "The treatment is the director's plan, worked out with the person before the cutting and changed when what is found changes the film. Give only the parts that change: each part given takes the place of that part, and turned_down is added to. Keep it short, and never as a list of effects. A moment is something that has to happen, and the two things, side by side, that make it happen: a picture and its answer. A rule that can be measured is checked after every change you make: no_section_titles, no_credits_on_screen, no_captions, longest_hold (seconds a picture stays), no_talking (over the shots named), nothing_twice, longest_video (seconds), most_narration (words). Say it back to the person in your own words and ask if it is right; they press the button on its page to agree.", { film_id: FILM_ID, why: str("What changed it, in a sentence: “found the 1895 crowd”."), about: str("What the film is about, in a sentence or two."), feel: str("What the viewer feels, stage by stage."), moments: { type: "array", maxItems: TREAT_MOST.moments, items: { type: "object", properties: { name: str("What to call it."), one: str("The first thing seen or heard."), two: str("What answers it. Leave it empty when it hasn't been found."), words: str("Only the words the pictures can't carry. Empty for none."), shots: { type: "array", items: { type: "integer", minimum: 1 }, description: "Its shots, by number, once it is in the script." } }, required: ["name"], additionalProperties: false } }, look: str("Frame, colour, type and texture, made for this film."), sound: str("Where the music starts, turns and stops."), set_pieces: { type: "array", maxItems: TREAT_MOST.sets, items: { type: "object", properties: { name: str("What to call it."), shows: str("What it shows that footage can't.") }, required: ["name", "shows"], additionalProperties: false } }, rules: { type: "array", maxItems: TREAT_MOST.rules, items: { type: "object", properties: { says: str("The rule, in a sentence."), measure: { type: "string", enum: MEASURES, description: "How it is checked. Leave it out when it can't be." }, most: { type: "number", description: "For longest_hold and longest_video, seconds. For most_narration, words." }, shots: { type: "array", items: { type: "integer", minimum: 1 }, description: "The shots it holds for. Leave it out for all of them." } }, required: ["says"], additionalProperties: false } }, leave_out: str("What this film won't use."), promise: str("What its title and thumbnail say will be in it."), turned_down: { type: "array", items: { type: "object", properties: { what: str("What was tried or suggested."), why: str("The person's reason.") }, required: ["what"], additionalProperties: false } } }, ["film_id", "why"], true),
  def("send_file", "Put a file on your video", "For something you made or have in your own workspace: a score, one layer of it, a designed sequence, a picture. It gives an address to send one file to, good for half an hour and for one file, and says how. Music goes under the whole video, in place of any there is. A layer is one part of a score under a name, like strings: the script says on which word it comes in, how loud and when it goes ([layer: strings | in | on \"shoes\"]), so it moves when the narration is recorded. A clip or a picture goes on one shot, which has to be one of real footage: write its cue as [clip: what is seen], with no link. Music can be 40 MB, a clip 95 MB and a picture 3 MB. Real footage needs who made it and its link. A picture a model made is not for this.", { film_id: FILM_ID, as: { type: "string", enum: ["music", "layer", "shot"], description: "music: under the whole film. layer: one part of its music, by name. shot: on one shot." }, shot: { ...SHOT, description: "With shot: its number, from look_at_film." }, name: str("What it is, in a few words, as the person would know it."), seconds: { type: "number", minimum: 0, description: "How long it runs. Leave it out for a picture." }, made: { type: "string", enum: DROP_MADE, description: "Where it came from." }, credit: str("For real footage: who made it."), link: str("For real footage: the page it is from.") }, ["film_id", "as", "name", "made"], true),
  def("change_shot", "Change one shot", "Changes one shot and leaves the rest of the film alone. Give its whole part of the script as it should be: the words said, then what is seen under them, as in script_format. Tell the person what will change first. put_script_back undoes it.", { film_id: FILM_ID, shot: SHOT, starts: str("The first few words said on the shot as it is now, or of what is seen when nothing is said, so the right one is changed."), text: str("The shot's whole part of the script as it should be. Several paragraphs make several shots.") }, ["film_id", "shot", "starts", "text"], true),
  def("film_style", "Read how a video is cut", "Everything set for the whole film: each switch and whether it is on, the finish, the room after a line, how generated pictures look. What each one does is said beside it.", { film_id: FILM_ID }, ["film_id"], false),
  def("change_film_style", "Change how a video is cut", "Changes settings for the whole film. Give only the ones to change. The answer says what each was before, so it can be put back by calling this again. It costs nothing, and pictures already made stay as they are. Read film_style first, and tell the person what will change.", {
    film_id: FILM_ID,
    switches: { type: "object", additionalProperties: false, description: "The switches to change, each true for on or false for off.", properties: Object.fromEntries(WIDE_RULES.map((r) => [r, { type: "boolean", description: `${WIDE_TEXT[r].name}.${PERSONS_OFF.includes(r) ? " Can only be turned on from here." : ""}` }])) },
    finish: { type: "string", enum: [...FINISHES], description: "The one look over the whole film." },
    room: { type: "string", enum: [...ROOMS], description: "How long the picture stays after each line." },
    generated_look: { type: "string", enum: [...LOOKS], description: "How generated pictures look from now on. photo is photoreal." },
    running_count: str("What a number in the corner counts, in a few words. Empty takes it off."),
    signature: str("A small faint name in the bottom corner of the whole video, when they ask for one. Empty takes it off."),
    captions_look: { type: "string", enum: ["usual", "quiet"], description: "usual is big, on a dark bar; quiet is small and low with nothing behind it." },
    scene_words: str("How parts told as one scene should look and move, in the person's own words. Empty clears it."),
  }, ["film_id"], true),
  def("ask_person", "Ask the person to decide", "Puts a question on their Your turn page, for a decision that is theirs: which of two clips, how to end, whether something stays. They answer from their computer or phone when they like. Give two or three real choices with one recommended. Decide for me, and saying something else, are there already. Where a choice is a change to the film, give the change with it: pressing the choice then makes it at once, without you. A choice with changes is played: the page shows that stretch of the video as it is now and as each choice would leave it, side by side, and they press the one they like. So to offer two or three versions of a scene, ask which they prefer and give each version as an option whose changes are the scene’s shots cut another way: another order, other clips, fewer shots, other pacing. Make them differ in one thing they can see, name each by that, and use clips the video has where you can, since those play at once. Ask one thing at a time, in words anybody would use, and never about something you can see the answer to.", {
    film_id: FILM_ID,
    question: str("The question, as one sentence. 160 letters at most."),
    why: str("What they need to know to answer it, in a sentence. Optional."),
    shots: { type: "array", maxItems: 2, items: SHOT, description: "The shots to show beside it. Optional." },
    options: { type: "array", minItems: 2, maxItems: OPTIONS_MOST, items: { type: "object", additionalProperties: false, required: ["label"], properties: {
      label: str("The choice, in a few words."), says: str("What it would mean, in a few more. Optional."), recommended: { type: "boolean", description: "True on the one you would pick." }, leave: { type: "boolean", description: "True when it means nothing changes." },
      changes: { type: "array", maxItems: CHANGES_MOST, description: "What it does to the film, as in change_shot. One shot may become several: part them with a blank line. Leave it out for a choice you will act on yourself.", items: { type: "object", additionalProperties: false, required: ["shot", "starts", "text"], properties: { shot: SHOT, starts: str("The first few words of the shot as it is now."), text: str("The shot's whole part of the script as it should be. Empty takes the shot out.") } } },
    } } },
  }, ["film_id", "question", "options"], true),
  def("read_answers", "Read what they decided", "What the person answered on their Your turn page that you haven't dealt with: what was asked, what they chose or said, and whether it is on the film already. Do what isn't, then call this with those ids in done.", { film_id: FILM_ID, done: { type: "array", maxItems: 40, items: { type: "string" }, description: "The ids of answers you have dealt with. Optional." } }, ["film_id"], true),
  def("read_recordings", "Read how the recordings came out", "Every line the person has recorded for a film: the words, and what Aldershot's own checks found in the recording (whether the words match, whether part is missing, whether it is distorted), how it was read where that stands out from how they usually read (rushed, flat, trailing off; it can be right for the line, so offer it and never call it a mistake), whether it is on their Record again list and who put it there, and whether they have listened and kept it. Read this before saying a line should be recorded again.", { film_id: FILM_ID }, ["film_id"], false),
  def("record_again", "Ask for a line to be recorded again", "Puts a line on the person's Record again list, at the top of the video's page and on Your turn, with your reason beside it. Whenever you tell somebody to read a line again, put it here too: a line you only name in the chat isn't on their page. Say what is wrong in one plain sentence they can listen for. Never for a recording they have listened to and kept.", { film_id: FILM_ID, shot: SHOT, starts: str("The first few words of the line, so the right one is put on."), reason: str("What is wrong with the recording, in one plain sentence.") }, ["film_id", "shot", "starts", "reason"], true),
  def("take_off_record_again", "Take a line off Record again", "Takes off what you put on the Record again list for a line. What Aldershot's own checks found stays until the line is recorded again or the person says it's fine.", { film_id: FILM_ID, shot: SHOT, starts: str("The first few words of the line, so the right one is taken off.") }, ["film_id", "shot", "starts"], true),
  def("how_to_draw", "Read how to draw from scratch", "How to make a look, a title, a graphic, a 3D scene or anything else that Aldershot doesn't already have: you write the code, and it is drawn into the video with the line's timing, the shot's own footage and any typeface. Read it before try_drawing and put_drawing. Read it whenever somebody wants something designed, special, advanced, or of its own.", {}, [], false),
  def("list_drawings", "Read what was drawn for a video", "What has been drawn from scratch for a film: each one's id, name and what it is for, and whether it is in yet or what is wrong with its code. Give id to read one's code.", { film_id: FILM_ID, id: str("One drawing's id, to read its code.") }, ["film_id"], false),
  def("try_drawing", "Try a drawing", "Draws your code for a shot and gives you frames of it, with anything the code said or got wrong. Nothing in the film is changed. Use it until it looks right, then put_drawing. To change one that is in the film, give its id and edits instead of the whole code.", { film_id: FILM_ID, ...DRAWING, at: { type: "array", maxItems: 12, items: { type: "number" }, description: "The seconds to see, from the start of the shot. Left out, six across all of it. Ask for a few close together to see how something moves." } }, ["film_id"], false),
  def("put_drawing", "Put a drawing in a video", "Puts your code in the film: on one shot, or for every title, all words on the screen, every name or the captions, or as the look the others share. It is drawn in the next minute or two, and again by itself whenever the line or the clip changes. What was there before is kept under it. To change one that is there, give its id and edits.", { film_id: FILM_ID, ...DRAWING, name: str("What it is, in a few words, as the person will see it: Scoreboard falling apart.") }, ["film_id"], true),
  def("take_off_drawing", "Take a drawing off", "Takes off something that was drawn from scratch. What was there before it comes back.", { film_id: FILM_ID, id: str("The drawing's id, from list_drawings.") }, ["film_id", "id"], true),
  def("manual", "Read what Aldershot can do", "The manual: everything Aldershot can do, what each thing is for, and what to write in a script to get it. With no topic it lists the names. Read it before saying something can't be done, and before suggesting how a film could be cut.", { topic: str("A thing's name or a part of one, like face lock, music or clips. “all” for the whole manual.") }, [], false),
  def("script_format", "How to write a script", "How a script says what is seen under each line. Read this before writing a script for start_film, add_to_film or change_script.", {}, [], false),
  def("start_film", "Start a video", "Makes a new film from a script and returns its link. The words are laid out as shots exactly as written; nothing is rewritten.", { title: str("What the film is called."), script: SCRIPT, claim: str("What the film argues, in one sentence. Optional.") }, ["title", "script"], true),
  def("add_to_film", "Add to a video", "Adds new sections to the end of a film from more script. What is there already is not touched.", { film_id: FILM_ID, script: str("The new sections only, in the same form as a whole script.") }, ["film_id", "script"], true),
  def("preview_script_change", "Preview a script change", "Shows what replacing a film's whole script would do, without doing it: which lines stay, which are reworded, which are new, and what would be set aside.", { film_id: FILM_ID, script: SCRIPT }, ["film_id", "script"], false),
  def("change_script", "Change a video's script", "Replaces a film's whole script. Lines that stay keep their clips, pictures and recordings. The script before is kept, and put_script_back restores it. Call preview_script_change first and tell the person what will change.", { film_id: FILM_ID, script: SCRIPT }, ["film_id", "script"], true),
  def("put_script_back", "Put the last script back", "Undoes the most recent change of script on a film, with everything that was on it.", { film_id: FILM_ID }, ["film_id"], true),
  def("list_versions", "Every version of a video", "The film as it was before each change of its script, newest first: when, how long, its sections. Give version to read the whole script of one. Look here when the person asks where something went.", { film_id: FILM_ID, version: str("A version's id from this list, to read its script. Optional.") }, ["film_id"], false),
  def("go_back_to", "Go back to a version", "Makes the film what it was in one of its versions, with the clips and pictures that were on it. The film as it is now is kept as a version too. Tell the person which one first.", { film_id: FILM_ID, version: str("The version's id, from list_versions.") }, ["film_id", "version"], true),
  def("copy_film", "Copy a video", "Makes a separate film that starts as a copy of this one, clips and all, so another way of cutting it can be tried and this one stays as it is. Do this before replacing something the person may want to keep. Give version to copy an earlier one.", { film_id: FILM_ID, title: str("What to call the copy. Optional."), version: str("A version's id from list_versions. Optional.") }, ["film_id"], true),
  def("keep_name_out", "Keep a name out of a video", "Looks for a person's name in every clip of a film, said or on the screen, so it can be bleeped and covered. The person says yes or no to each place on the film's own page: nothing is touched until they do, and you can't answer for them. The first call starts the looking, which takes some minutes in a long film. Call it again with the same name for what has been found.", { film_id: FILM_ID, name: str("The name, with a comma between the ways one person is said or written: Janice, Jan, Janice Weir.") }, ["film_id", "name"], true),
  def("start_collecting", "Start collecting", "Makes a new project with no script, to collect material in. add_to_film writes its first part of a script when there is one.", { title: str("What it is called, for now.") }, ["title"], true),
  def("read_material", "Read what has been collected", "Everything collected for a project, newest first (clips, quotes, figures, links, notes, questions), and what Aldershot's Scout found for it. Read this before writing or changing its script.", { film_id: str("The project's id, from list_films.") }, ["film_id"], false),
  def("add_material", "Save to a project's material", "Saves clips, quotes, figures, links, notes or questions to a project, for the person and Scout to see. A piece that is there already isn't saved again. Give a quote whole and exactly as it was said or written.", {
    film_id: str("The project's id, from list_films."),
    pieces: { type: "array", minItems: 1, maxItems: 40, description: "The pieces.", items: { type: "object", additionalProperties: false, required: ["kind"], properties: {
      kind: { type: "string", enum: ["quote", "clip", "link", "figures", "note", "question"], description: "What it is. A clip is part of a video." },
      words: str("The quote, the note or the question. For figures, one a line, like 1990: 40."), who: str("Who said it and when, or whose the clip or page is. For figures, what they are figures of."),
      note: str("Why it matters, or what is seen. Optional."), url: str("The web address it is from. Needed for a clip and a link."), title: str("What the page or video calls itself. Optional."),
      from: str("For a clip, where the part starts, like 2:14."), to: str("For a clip, where it ends, like 2:31."), goes_with: str("A short name for the group it belongs with. Use one the project has where it fits. Optional."),
    } } },
  }, ["film_id", "pieces"], true),
  def("add_notes", "Leave notes", "Leaves notes, research or links in Aldershot as a pile, for a film or for a new one. The person can have a pile sorted into a script there; that is their press, since it costs them money.", { text: str("The notes, as plain text. Links can be anywhere in it."), title: str("A short name for the pile. Optional."), film_id: str("The film these are for. Optional.") }, ["text"], true),
];

const redoSays = (n: number): string => (n ? `${count(n, "recorded line")} ${n === 1 ? "needs" : "need"} recording again: read_recordings says which and why.` : "");
/** What a find is called (src/seen.ts). */
const SEEN_SAYS = { strong: "Strong", worth: "Worth a look", long: "Long shot" } as const;
/** How a line was read, where it stands out from how they usually read (src/film-delivery.ts). */
const howSays = (t: { notes: string[]; takes: Array<{ says: string }> } | undefined): string => { const all = t ? [...t.notes, t.takes.at(-1)?.says ?? ""].filter(Boolean) : []; return all.length ? ` How it was read: ${all.join(" ")}` : ""; };
/** One recorded line by its shot's number, checked against how it starts. A string is why not. */
function readingAt(now: FilmNow, a: Record<string, unknown>): { n: number; line: string; take: FilmTake } | string {
  const x = numbered(now).find((s) => s.n === Number(a.shot)), b = x ? now.film.sections.find((s) => s.id === x.section)?.blocks[x.i] : undefined, flat = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim(), starts = flat(given(a, "starts", 200));
  if (!x || !b) return `There is no shot ${Number(a.shot) || 0}. read_recordings has every recorded line by its number.`;
  const line = b.sound.mode === "vo" ? b.sound.text : "";
  if (!starts || !flat(line).startsWith(starts)) return `Shot ${x.n} isn't the one that starts like that, so nothing was changed. ${line ? `It is now: “${line}”` : "Nothing is read on it."}`;
  const take = readings(now).get(`${x.section}:${x.i}`)?.at(-1);
  return take ? { n: x.n, line, take } : `Shot ${x.n} hasn't been recorded yet, so there is nothing to record again.`;
}
const answeredSays = (n: number): string => (n ? `They have answered ${count(n, "question")} you haven't read: call read_answers.` : "");
/** The tools that change a film that is there already. */
export const CHANGES: ReadonlySet<string> = new Set(["change_shot", "change_film_style", "add_to_film", "change_script", "put_script_back", "go_back_to"]);
const waitingSays = (s: { n: number } | null): string => (s ? `${count(s.n, "thing")} changed from a chat ${s.n === 1 ? "is" : "are"} waiting on the film's page for them to keep or put back.` : "");

const say = (text: string): ToolResult => ({ content: [{ type: "text", text }] });
const no = (text: string): ToolResult => ({ content: [{ type: "text", text }], isError: true });
const given = (a: Record<string, unknown>, k: string, max: number): string => (typeof a[k] === "string" ? (a[k] as string).slice(0, max) : "");
const count = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;


/** What is worth another look in how it is cut and drawn (src/film-picture-lints.ts), each with its shots by the numbers a chat knows them by. */
function findingsSay(now: FilmNow, found: PictureFinding[]): string {
  if (!found.length) return "";
  const n = new Map(numbered(now).map((x) => [`${x.section}:${x.i}`, x.n]));
  return `Worth another look:\n${found.map((f) => `- ${f.text} ${f.items.map((i) => `Shot ${n.get(i.ref) ?? "?"} at ${fmt(i.startS)}: ${i.note}.`).join(" ")}`).join("\n")}`;
}

/** A piece of material, whole, in a line or two. */
function pieceSays(p: Piece, here: boolean): string {
  const part = p.from_s === null ? "" : p.to_s === null ? ` from ${clockSays(p.from_s)}` : ` ${clockSays(p.from_s)} to ${clockSays(p.to_s)}`, name = { quote: "Quote", clip: "Clip", link: "Link", photo: "Photo", figures: "Figures", note: "Note", question: "Question" }[p.kind];
  const what = p.kind === "quote" ? `“${p.words}”${p.who ? `, ${p.who}` : ""}` : p.kind === "figures" ? `${p.who ? `${p.who}: ` : ""}${p.words.split("\n").join("; ")}` : p.kind === "clip" || p.kind === "link" ? [p.title, p.who].filter(Boolean).join(", ") : p.words;
  return `- ${name}${p.part_of ? ` [${p.part_of}]` : ""}: ${[what, p.url ? `${p.url}${part}` : "", p.note ? `Their note: ${p.note}` : "", p.kind === "clip" ? (here ? "The footage is here." : "Linked, footage not here yet.") : ""].filter(Boolean).join(" | ")}`;
}

/** What a script would do to a film, in sentences. */
/** The quotes somebody is heard saying in a script, as they are written. */
const quotesIn = (script: string): string[] => script.split(/\n\s*\n/).map((p) => p.trim()).filter((p) => /^["“]/.test(p) && /\|\s*own sound\b/i.test(p)).map((p) => p.split("\n").filter((l) => !l.trim().startsWith("[")).join(" "));
/** What people in clips no longer get to say, where a quote is still there and shorter (decision 256). */
export function shortSays(was: string, now: string): string {
  const after = quotesIn(now), cut = (t: string): string => (t.length > 200 ? `${t.slice(0, 199)}…` : t), short = quotesIn(was).flatMap((q) => { const lost = quoteLost(q, after); return lost?.length ? [`- “${cut(q.replace(/^["“\s]+|["”\s]+$/g, ""))}” loses ${lost.map((t) => `“${cut(t)}”`).join(" and ")}`] : []; });
  return short.length ? `${short.length === 1 ? "One quote is" : `${count(short.length, "quote")} are`} cut short by this. Tell them which, and the words that go:\n${short.slice(0, 20).join("\n")}${short.length > 20 ? `\n- and ${short.length - 20} more` : ""}` : "";
}
export function swapSays(s: SwapSeen): string {
  const lines = s.sections.flatMap((x) => x.lines), said = lines.filter((l) => l.words), aside = s.aside.filter((l) => l.words || l.has.clip);
  const stay = said.filter((l) => l.how === "same").length, re = said.filter((l) => l.how === "reworded"), fresh = said.filter((l) => l.how === null).length, clips = lines.filter((l) => l.link).length, again = re.filter((l) => l.again).length;
  const cut = (t: string) => (t.length > 90 ? `${t.slice(0, 89)}…` : t);
  return [
    `${count(stay, "line")} ${stay === 1 ? "stays" : "stay"} as ${stay === 1 ? "it is" : "they are"}, ${re.length} ${re.length === 1 ? "is" : "are"} reworded, ${fresh} ${fresh === 1 ? "is" : "are"} new, and ${clips === 1 ? "1 new clip is" : `${clips} new clips are`} linked.`,
    ...s.film,
    again ? `${count(again, "reworded line")} had a recording of the old words, which would need recording again.` : "",
    ...lines.filter((l) => l.faces !== undefined).slice(0, 12).map((l) => `On “${cut(l.words || l.what)}” Face Lock ${l.faces ? "comes on" : "goes off"}.`),
    ...lines.filter((l) => l.best !== undefined).slice(0, 12).map((l) => `On “${cut(l.words || l.what)}” ${l.best ? "its clips start on the best of their face" : "its clips start where they were told to again"}.`),
    ...lines.filter((l) => l.stays !== undefined).slice(0, 12).map((l) => `On “${cut(l.words || l.what)}” it ${l.stays ? "holds on them after their last word" : "no longer holds on them"}.`),
    ...lines.filter((l) => l.over).slice(0, 12).map((l) => `On “${cut(l.words || l.what)}” ${OVER_SAYS(l.over!)}.`),
    ...lines.filter((l) => l.told !== undefined).slice(0, 12).map((l) => `“${cut(l.words || l.what)}” ${toldSays(l.told!)}.`),
    ...lines.filter((l) => l.beside !== undefined).slice(0, 12).map((l) => `On “${cut(l.words || l.what)}” the clips are ${l.beside ? "side by side" : "one after another"}.`),
    ...lines.filter((l) => l.music).slice(0, 12).map((l) => `On “${cut(l.words || l.what)}” the music ${MUSIC_SAYS[l.music!]}.`),
    aside.length ? `${count(aside.length, "line")} would be set aside, kept with ${aside.length === 1 ? "its" : "their"} clips:\n${aside.slice(0, 15).map((l) => `- ${cut(l.words || l.what)}`).join("\n")}${aside.length > 15 ? `\n- and ${aside.length - 15} more` : ""}` : "Nothing would be set aside.",
    s.scenes.length ? `Sections told as one scene that would go back to separate shots: ${s.scenes.join(", ")}.` : "",
  ].filter(Boolean).join("\n");
}

/** A drawing as it was given: whole, or one that is there with some of its code changed. */
export function drawingGiven(now: FilmNow, a: Record<string, unknown>): { piece: Omit<Drawn, "id" | "at">; id?: string; name: string; /** Every shot it goes on, for one thing on several. */ refs?: Array<{ section: string; i: number }> } | { problem: string } {
  const id = typeof a.id === "string" ? a.id : "", was = id ? now.pieces?.list.find((p) => p.id === id) : undefined;
  if (id && !was) return { problem: "There is no drawing with that id in that film. list_drawings has them." };
  let code = typeof a.code === "string" && a.code.trim() ? a.code : was?.code ?? "";
  if (!code) return { problem: "It needs the code. how_to_draw says how it is written." };
  for (const [k, e] of (Array.isArray(a.edits) ? (a.edits as Array<{ was?: unknown; now?: unknown }>) : []).entries()) {
    const from = String(e?.was ?? ""), n = from ? code.split(from).length - 1 : 0;
    if (n !== 1) return { problem: `Edit ${k + 1}: what it changes is in the code ${n ? `${n} times, so it isn't clear which is meant. Give more of the line` : "nowhere. Read the code with list_drawings"}.` };
    code = code.replace(from, () => String(e.now ?? ""));
  }
  if (code.length > CODE_MOST) return { problem: `That is more code than one drawing can have, which is ${CODE_MOST.toLocaleString("en-US")} characters.` };
  const for_ = (PIECE_FOR as readonly string[]).includes(String(a.for)) ? (a.for as PieceFor) : was?.for ?? "shot", fonts = Array.isArray(a.fonts) ? a.fonts.map(String).slice(0, FONTS_MOST) : was?.fonts ?? [], odd = fonts.find((x) => !fontAsked(x));
  if (odd) return { problem: `“${odd.slice(0, 60)}” isn't a typeface as Google Fonts names one. Write the family, like Abril Fatface, and after a colon what it should come in, like Inter:wght@400;700.` };
  if (for_ !== "look" && !/export\s+(async\s+)?(function\s+draw|(const|let|var)\s+draw)\b|export\s*\{[^}]*\bdraw\b/.test(code)) return { problem: "The code has to export draw: export function draw(t, f) { … }" };
  const all = numbered(now), had = was?.series ? now.pieces!.list.filter((p) => p.series === was.series).map((p) => p.ref!) : undefined, given = Array.isArray(a.shots) ? [...new Set(a.shots.map(Number))].sort((p, q) => p - q) : [], gone = given.find((n) => !all.some((s) => s.n === n));
  if (gone !== undefined) return { problem: `There is no shot ${gone}. look_at_film has every shot by its number.` };
  const refs = for_ !== "shot" ? undefined : given.length > 1 ? given.map((n) => { const s = all.find((y) => y.n === n)!; return { section: s.section, i: s.i }; }) : a.shot ? undefined : had;
  const here = for_ === "shot" || for_ === "cut";
  const x = refs ? refs[0] : here ? (a.shot ? numbered(now).find((s) => s.n === Number(a.shot)) : was?.ref ? { section: was.ref.section, i: was.ref.i } : undefined) : undefined;
  if (here && !x) return { problem: a.shot ? `There is no shot ${Number(a.shot) || 0}. look_at_film has every shot by its number.` : "Say which shot it is for, by its number from look_at_film." };
  if (for_ === "cut") {
    const k = all.findIndex((s) => s.section === x!.section && s.i === x!.i), s = all[k]?.play, p = all[k - 1]?.play, bare = (y: typeof s): boolean => !y || Boolean(y.scene) || (!(y.pieces ?? []).some((q) => q.for === "shot" && !q.through) && !["clip", "picture"].includes(y.look)) || Boolean(y.montage?.together);
    if (k < 1) return { problem: "That is the first shot, so nothing comes before it to go from." };
    if (bare(s) || bare(p)) return { problem: `Shot ${all[bare(p) ? k - 1 : k]!.n} has no picture filling the frame to ${bare(p) ? "go from" : "go into"}: a clip, a photo or something drawn for it.` };
  }
  const secs = (v: unknown, or: number): number => (Number.isFinite(Number(v)) && v !== undefined && v !== null ? Math.max(0, Math.min(SPAN_MOST, Number(v))) : or), places = Array.isArray(a.places) ? a.places.map((n) => String(n).slice(0, 80)).slice(0, PLACES_MOST) : was?.places ?? [];
  return { ...(refs && refs.length > 1 ? { refs } : {}), piece: { ...(for_ === "cut" ? { span: { before: secs(a.before, was?.span?.before ?? SPAN_USUAL), after: secs(a.after, was?.span?.after ?? SPAN_USUAL) } } : {}), ...(places.length ? { places } : {}), for: for_, ...(x ? { ref: { section: x.section, i: x.i } } : {}), name: was?.name ?? "", code, fonts, through: typeof a.through === "boolean" ? a.through : was?.through ?? false }, ...(was ? { id: was.id } : {}), name: was?.name ?? "" };
}

/** The tools, for one person and one connection. `origin` is the site's own address, for links. */
/** How long a chat is kept while its shot is made, and how often that is looked at: most are done well inside it, and a chat gives up on a tool at about a minute. */
const SHOT_WAIT_MS = 30_000, SHOT_ASK_MS = 700, pause = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
const base64 = (b: Uint8Array): string => { let s = ""; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s); };
export function connectServer(db: D1Database, userId: string, grant: string, origin: string, /** One sheet of frames, from the machine that can read a video (src/film-see.ts). */ look: ((projectId: string, tiles: Tile[]) => Promise<Uint8Array | null>) | null = null, /** Where files are, for keeping a copy of one (src/shelf.ts). */ media: R2Bucket | null = null, /** Reads a post on X (src/film-posts.ts). */ askPost: AskPost = askX(), /** Sets a small copy of a film being made (src/film-check.ts). */ make: ((m: JobMessage) => Promise<void>) | null = null, /** A stretch of that copy as one picture (src/film-eyes.ts). */ watch: ((projectId: string, key: string, w: Watch) => ReturnType<typeof watchSheet>) | null = null, /** The libraries, and the person's own keys for Pixabay and for Scout (src/connect-reach.ts). */ reach: { get: typeof fetch; pixabay: () => Promise<string | null>; claude: () => Promise<boolean>; /** What matches a sentence with a picture (src/seen.ts). */ draw?: Drawer | null; eyes?: Pick<Eyes, "words"> } | null = null): McpServer {
  const link = (id: string) => `${origin}/p/${id}/film`;
  const film = async (a: Record<string, unknown>) => {
    const project = await getProject(db, given(a, "film_id", 64), userId), plan = project ? await getFilmPlan(db, project.id) : null;
    return project && plan ? { project, plan } : null;
  };
  /* A post the script names is read there and then, and what it says is said back: a chat that got the wrong one can see it (src/film-posts.ts). */
  const postsFor = async (id: string): Promise<string> => {
    const plan = await getFilmPlan(db, id), before = plan && (await filmNow(db, id, plan));
    if (!before || !postsToRead(before.film, before.drawings).length) return "";
    await readPosts(db, id, before.film, before.drawings, askPost);
    const urls = new Set(postsToRead(before.film, before.drawings).map((p) => p.url)), after = (await filmNow(db, id, plan)).drawings.filter((d) => d.post && urls.has(d.post));
    return [...new Map(after.map((d) => [d.post, d])).values()].map((d) => (d.drawing ? `The post at ${d.post} is on its shot. ${d.drawing.words.name} (${d.drawing.words.handle})${d.drawing.words.when ? `, ${d.drawing.words.when}` : ""}: “${d.drawing.words.text}”` : `The post at ${d.post} couldn’t be read. ${d.why ?? ""}`)).join("\n");
  };
  /* The film's clips are asked for as it changes, for a person whose computer fetches them, so nothing waits for the page to be opened. The change is made whether or not this works: the page asks again. */
  const fetching = async (id: string): Promise<string> => {
    try {
      const posts = await postsFor(id), user = await getUserById(db, userId), clips0 = await askForClips(db, user, id);
      /* What is in an open library is brought in by us, and is on its way before it is said where things are (src/open-fetch.ts). */
      const clips = make && user && mayFetch(user) && (await askOpen(db, make, userId, id)) ? await askForClips(db, user, id) : clips0;
      const plan = make ? await getFilmPlan(db, id) : null, lifts = plan ? await askLifts(db, make!, userId, id, await filmNow(db, id, plan)) : null;
      return [posts, clips, lifts?.sent ? "The voices it takes from their own videos are being taken out now, a few seconds a line. check_film says if the words of one weren't there." : ""].filter(Boolean).join("\n");
    } catch (e) {
      console.error("[connect] the film's clips weren't asked for", e);
      return "";
    }
  };
  /* What it says and what it looks like. With no picture to be had, what it says is still worth having. */
  const shown = async (text: string, tiles: Tile[], id: string): Promise<ToolResult> => {
    const jpg = look ? await look(id, tiles).catch((e) => { console.error("[connect] the frames couldn't be read", e); return null; }) : null;
    return jpg ? { content: [{ type: "text", text }, { type: "image", data: base64(jpg), mimeType: "image/jpeg" }] } : say(`${text}\n\nThe pictures couldn't be read just now. Try once more in a minute.`);
  };
  /** A moment found by what is seen in it, with where it is and where it is used already. */
  const foundSays = (f: Placed): string => `${SEEN_SAYS[f.word]}: “${f.title}”${f.wholeS === null ? `, ${tenths(f.atS)} into the file on its shot` : `, at ${tenths(f.wholeS)}`}${f.url ? ` of ${f.url}` : f.source ? ` of ${footageLink(origin, f.source)}` : ""}${f.used.length ? ` (on ${f.used.slice(0, 3).map((u) => `a shot of “${u.film}”`).join(", ")})` : ""}`;
  /* What a change broke in the video's treatment (src/film-treatment.ts). The change is made whether or not this can be worked out. */
  const against = async (id: string): Promise<string> => {
    try {
      const k = await treatmentOf(db, id), plan = k?.t.rules.some((r) => r.measure) ? await getFilmPlan(db, id) : null;
      return k && plan ? brokenSays(k.t, await filmNow(db, id, plan)) : "";
    } catch (e) {
      console.error("[connect] the treatment's rules weren't looked at", e);
      return "";
    }
  };
  const NO_FILM = "There's no film of theirs with that id. Call list_films for the ones there are.";
  const script = (a: Record<string, unknown>): string | ToolResult => {
    const s = typeof a.script === "string" ? a.script : "";
    if (!s.trim()) return no("The script is empty.");
    if (s.length > SCRIPT_MAX) return no(`That script is longer than a film can take (${SCRIPT_MAX.toLocaleString("en-US")} characters). Start the film with the first part and use add_to_film for the rest.`);
    const loose = looseIn(s);
    return loose ? no(`This script has ${count(loose, "thing")} in it that would be read out as words: links written into the lines, or rows of a table. Put each link in a cue on its own line under the words it goes with, like [clip: what is seen | https://link | 1:02-1:20 | who owns it], and call this again. script_format has the whole form.`) : s;
  };
  /* The same, with what it asks for from the person's shelf written out (src/shelf.ts). */
  const unshelved = async (s: string): Promise<string | ToolResult> => {
    try {
      return await withKept(db, userId, s);
    } catch (e) {
      if (e instanceof ScriptError) return no(e.message);
      throw e;
    }
  };
  const written = async (a: Record<string, unknown>): Promise<string | ToolResult> => { const s = script(a); return typeof s === "string" ? unshelved(s) : s; };
  const tools: Record<string, (a: Record<string, unknown>) => Promise<ToolResult>> = {
    async list_films() {
      const films = await listFilms(db, userId), counts = await materialCounts(db, userId);
      const collecting = (await listProjects(db, userId)).filter((p) => p.kind === "collection" && !p.archived_at && !films.some((f) => f.id === p.id)).slice(0, 30).map((p) => `- ${p.title || "Untitled"} (id ${p.id}), being collected with no script yet: ${count(counts.get(p.id)?.n ?? 0, "piece")} of material\n  ${origin}/p/${p.id}/material`);
      if (!films.length && collecting.length) return say(collecting.join("\n"));
      if (!films.length) return say("They have no films yet. start_film makes one from a script.");
      const rows = await Promise.all(films.slice(0, 30).map(async (f, i) => {
        /* The newest few are worked out; past those a film is its name and its link. */
        const plan = i < 10 ? await getFilmPlan(db, f.id).catch(() => null) : null, now = plan ? await filmNow(db, f.id, plan) : null;
        if (!now) return `- ${f.title || "Untitled"} (id ${f.id})\n  ${link(f.id)}`;
        const st = standing(now.film, shotsNow(now), now.abouts);
        return `- ${f.title || "Untitled"} (id ${f.id}), ${fmt(now.film.totalS)}. ${st.level}: ${st.why}\n  ${link(f.id)}`;
      }));
      return say(`${[...collecting, ...rows].join("\n")}${films.length > 30 ? `\nAnd ${films.length - 30} older ones.` : ""}`);
    },
    async get_film(a) {
      const f = await film(a);
      if (!f) return no(NO_FILM);
      const now = await filmNow(db, f.project.id, f.plan), st = standing(now.film, shotsNow(now), now.abouts, leftIn(now, (await settledKeys(db, f.project.id)).left)), text = filmScript(now);
      return say([`${f.project.title || "Untitled"}, ${fmt(now.film.totalS)}, ${count(now.film.sections.length, "section")}. ${link(f.project.id)}`, `\n${treatmentShort(await treatmentOf(db, f.project.id), now)}\n`, `${st.level}: ${st.why}`, `${countsSay(st.counts).join(". ")}.`, settingsBrief(await getSettings(db, f.project.id)), waitingSays(await setNow(db, f.project.id, now)), answeredSays((await answersFor(db, f.project.id)).length), redoSays(redoNow(now, [], await saidOf(db, f.project.id)).items.length), st.moves[0] ? `Next: ${st.moves[0].says}` : "", findingsSay(now, st.findings), numbersSay(now), clipsSay(await clipsArriving(db, (await getUserById(db, userId))!, f.project.id, now)), `\nThe script as it is now:\n`, text.length > 60_000 ? `${text.slice(0, 60_000)}\n[the rest is on the film's own page]` : text].filter(Boolean).join("\n"));
    },
    async look_at_film(a) {
      const f = await film(a);
      if (!f) return no(NO_FILM);
      const seen = seeFilm(await filmNow(db, f.project.id, f.plan), Number(a.from_shot) || 1), text = `Shots ${seen.first} to ${seen.last} of ${seen.of} in “${f.project.title || "Untitled"}”.${seen.last < seen.of ? ` For the next ones, from_shot ${seen.last + 1}.` : ""}\n${seen.lines.join("\n")}`;
      return shown(text, seen.tiles, f.project.id);
    },
    async check_film(a) {
      const f = await film(a);
      if (!f) return no(NO_FILM);
      if (!make) return no("A copy of the film can't be made just now. The film's own page plays it.");
      const now = await filmNow(db, f.project.id, f.plan);
      if (!shotsNow(now).length) return no("There is nothing in that film to look at yet.");
      const got = await askCheck(db, userId, f.project.id, now, make);
      if (got === "many") return no("That is as much as can be made again in a day. More comes back hour by hour, as what was made this time yesterday drops off. look_at_film still shows what each shot has on it, and the film's own page plays it.");
      const { check: c, is } = got, left = checksSay(await checksLeft(db, userId), filmParts(shotsNow(now)).length);
      if (c.state === "making") return say(`${got.missed ? `The last copy didn't finish: ${got.missed} Another is being tried; if it stops too, tell them that and leave it. ` : ""}A small copy of the film is being made${c.pct ? `, ${c.pct}% done` : ""}${c.of !== is && c.pct ? ". It is of the film before the last change; the next one will have it" : ""}. It takes about ${count(Math.max(2, Math.round(now.film.totalS / 200)), "minute")}, less when little has changed. Call this again then.${left ? ` ${left}` : ""}`);
      const s = checkSeen(now, c, Number(a.from_shot) || 1), wrong = s.heard, none = await liftsWrong(db, f.project.id, now.film), at = numbered(now);
      return shown([...(left ? [left] : []), numbersSay(now), `Shots ${s.first} to ${s.last} of ${s.of} in “${f.project.title || "Untitled"}”, as they will come out.${s.last < s.of ? ` For the next ones, from_shot ${s.last + 1}.` : ""}`, ...(none.length ? [none.map((l) => `Shot ${at.find((x) => x.section === l.ref.section && x.i === l.ref.i)?.n}: ${l.why}`).join("\n")] : []), wrong === null ? "It couldn't be measured this time." : wrong.length ? `What there is to look at, in all of it:\n${wrong.slice(0, 40).map((w) => `- Shot ${w.n}: ${w.text}`).join("\n")}${wrong.length > 40 ? `\n- and ${wrong.length - 40} more` : ""}` : "In all of it, nobody is cut off, nothing covers a voice, there is no stretch with nothing to hear, no clip has somebody else's cuts in it, no picture stops, and none shakes or is too dark to see.", findingsSay(now, standing(now.film, shotsNow(now), now.abouts, leftIn(now, (await settledKeys(db, f.project.id)).left)).findings), s.told.length ? `What the script says is in these frames. Look at each one, and tell them about any that shows something else:\n${s.told.map((t) => `- Shot ${t.n}: ${t.what}`).join("\n")}` : "", (() => { const left = standing(now.film, shotsNow(now), now.abouts).counts, k = left.lines - left.recorded; return k > 0 ? `${count(k, "line")} of the narrator's ${k === 1 ? "isn't" : "aren't"} recorded yet. There is no voice on ${k === 1 ? "it" : "them"}, and that isn't counted above.` : ""; })(), "This is measured, from how loud it is, when the picture changes or stops, and how much it is thrown about. Whether the words are the right ones is in find_words and the script."].filter(Boolean).join("\n"), s.tiles, f.project.id);
    },
    async watch_film(a) {
      const f = await film(a);
      if (!f) return no(NO_FILM);
      if (!make || !watch) return no("It can't be watched just now. The film's own page plays it.");
      const now = await filmNow(db, f.project.id, f.plan), shots = shotsNow(now), given0 = given(a, "from", 20).trim(), close = a.close === true;
      if (!shots.length) return no("There is nothing in that film to watch yet.");
      const nums = new Map(numbered(now).map((x) => [`${x.section}:${x.i}`, x.n])), nOf = (s: PlayShot): number => nums.get(`${s.section}:${s.shot - 1}`) ?? 0, by = Number(a.shot) ? shots.find((s) => nOf(s) === Number(a.shot)) : undefined;
      if (Number(a.shot) && !by) return no(`There is no shot ${Number(a.shot)}. look_at_film has every shot by its number.`);
      const from = by ? by.startS - 1 : given0 ? clockS(given0) ?? NaN : 0;
      if (Number.isNaN(from)) return no("Give the time like 1:12.");
      const got = await askCheck(db, userId, f.project.id, now, make);
      if (got === "many") return no("That is as much as can be made again in a day. More comes back hour by hour, as what was made this time yesterday drops off. look_at_film still shows what each shot has on it, and the film's own page plays it.");
      const { check: c } = got;
      if (c.state !== "ready" || !c.key) return say(`A small copy of the film is being made to watch${c.pct ? `, ${c.pct}% done` : ""}. Call this again in a few minutes.`);
      const w = watchOf(shots, c.heard, nOf, from, close), drawn = await watch(f.project.id, c.key, w).catch((e) => { console.error("[connect] it couldn't be watched", e); return null; });
      const text = `“${f.project.title || "Untitled"}” from ${clock(w.from)} to ${clock(w.from + w.long)} of ${clock(now.film.totalS)}, as it will come out.\n${w.lines.join("\n")}${drawn ? `\n${movesSay(drawn.moves, w.from, w.cuts.map((x) => x.at)) ?? ""}` : ""}`;
      return drawn ? { content: [{ type: "text", text }, { type: "image", data: base64(drawn.jpg), mimeType: "image/jpeg" }] } : say(`${text}\n\nThe picture couldn't be drawn just now. Try once more in a minute.`);
    },
    async watch_shot(a) {
      const f = await film(a);
      if (!f) return no(NO_FILM);
      if (!make || !watch || !media) return no("It can't be watched just now. The film's own page plays it.");
      const now = await filmNow(db, f.project.id, f.plan), x = numbered(now).find((s) => s.n === Number(a.shot));
      if (!x) return no(`There is no shot ${Number(a.shot) || 0}. look_at_film has every shot by its number.`);
      const play = shotsNow(now).find((s) => s.section === x.section && s.shot - 1 === x.i), who = { userId, projectId: f.project.id }, got = await askShot({ DB: db, MEDIA: media }, who, now, `${x.section}:${x.i}`, make);
      if (!play || !got) return no("There is nothing on that shot to watch yet.");
      if (got.state === "many") return no("That is as many as can be made in a day. look_at_film still shows what each shot has on it.");
      let state = got.state;
      for (let went = 0; state === "making" && went < SHOT_WAIT_MS; went += SHOT_ASK_MS) { await pause(SHOT_ASK_MS); state = await shotState(db, f.project.id, got.name); }
      if (state === "making") return say(`Shot ${x.n} is still being made. Call this again in a few seconds.`);
      if (state !== "ready") return no(`Shot ${x.n} couldn't be made. Something on it may not be here yet: get_film says which clips are missing. Call this again to try once more.`);
      const w = watchOf([{ ...play, startS: 0 }], null, () => x.n, 0, play.dur <= WATCH.close.long), drawn = await watch(f.project.id, got.key, w).catch((e) => { console.error("[connect] the shot couldn't be watched", e); return null; });
      const text = `Shot ${x.n} of “${f.project.title || "Untitled"}”, as it comes out: ${Number(play.dur.toFixed(2))} seconds${play.montage && !play.montage.together ? `, ${count(play.montage.cuts.length, "picture")} one after another` : ""}. The times are into the shot.${drawn ? `\n${movesSay(drawn.moves, 0, w.cuts.map((c) => c.at)) ?? ""}` : ""}${play.dur > w.long ? `\nThis is its first ${w.long} seconds.` : ""}`;
      return drawn ? { content: [{ type: "text", text }, { type: "image", data: base64(drawn.jpg), mimeType: "image/jpeg" }] } : say(`${text}\n\nThe picture couldn't be drawn just now. Try once more in a few seconds.`);
    },
    async look_at_shot(a) {
      const f = await film(a);
      if (!f) return no(NO_FILM);
      const now = await filmNow(db, f.project.id, f.plan), seen = seeShot(now, Number(a.shot) || 0, Number(a.clip) || 0), quiet = seen ? withoutGaps(now, seen) : null;
      return seen ? shown(`${seen.lines.join("\n")}\nThe times under the frames are the video's own.${quiet ? `\nThey stop talking in the middle of it for a while. If the person wants ${quiet.secs} seconds of that out, with every word kept, give change_shot this:\n${quiet.text}` : ""}`, seen.tiles, f.project.id) : no("There is no video on that shot to look at. look_at_film has every shot by its number.");
    },
    async look_at_video(a) {
      const id = youtubeId(given(a, "url", 400)), when = (k: string): number | null | undefined => { const t = given(a, k, 20).trim(); return t ? clockS(t) ?? undefined : null; }, from = when("from"), to = when("to");
      if (!id) return no("That isn't a link to a YouTube video, and those are the only ones with pictures to look at.");
      if (from === undefined || to === undefined || (from !== null && to !== null && to <= from)) return no("Give the times like 2:14 and 3:00, the first before the second.");
      const user = await getUserById(db, userId), st = await fetcherStatus(db, userId);
      if (!user || !mayFetch(user) || !st.on) return no("This looks with the person's own computer, and none is connected. They can connect it in Settings, under Your computer.");
      const got = await seeVideo(db, userId, given(a, "film_id", 64) || "none", id, from, to);
      if (got.state === "failed") return no(`It couldn't be looked at: ${whyOf(got.why)}.`);
      if (got.state === "asked") { const away = awayOr(st); const line = lineSays(await aheadOf(db, userId, framesAsk(id, from, to)), st.pace ?? null, Boolean(st.one)); return say(away && !st.rest ? `Nobody has looked at it yet. ${away}` : line.soon ? "Their computer is getting its pictures now. Call this again in a minute, with the same link and times." : line.says); }
      const s = got.seen, tiles = framesOf(userId, got.look, s, from, to), words = got.words === "waiting" ? "Its captions are still being read: call this again for them." : got.words === "none" ? "It has no captions for this part." : `What is said:\n${got.words.join("\n").slice(0, CAPTIONS_MOST)}${got.words.join("\n").length > CAPTIONS_MOST ? "\n… and more. Give a shorter part to read the rest." : ""}`;
      return shown(`“${s.title}”${s.channel ? `, ${s.channel}` : ""}${s.date ? `, put up ${s.date}` : ""}, ${clock(s.secs)} long. ${watchUrl(id)}\nIts frames are ${s.every < 1 ? "less than a second" : `about ${Math.round(s.every)} second${Math.round(s.every) === 1 ? "" : "s"}`} apart and small: enough to see what is there, and a clip in a film can be seen properly with look_at_shot.\n${words}`, tiles, `video-${id}`);
    },
    async search_archives(a) {
      const q = given(a, "words", STOCK_Q_MAX).replace(/\s+/g, " ").trim(), asked = Array.isArray(a.where) ? LIBRARIES.filter((l) => (a.where as unknown[]).includes(l)) : [], where = asked.length ? asked : [...LIBRARIES];
      if (!/[\p{L}\p{N}]/u.test(q)) return no("It needs the words to look for.");
      if (!reach) return no("The libraries can't be reached from here.");
      const got = await searchLibraries(reach.get, q, where, where.includes("pixabay") ? await reach.pixabay() : null);
      return say([`For “${q}”:`, ...got.map((g) => [`\n${LIBRARY_NAMES[g.library]}: ${g.list.length ? count(g.list.length, "thing") : g.problem ?? "nothing for those words"}${g.list.length && g.problem ? `. ${g.library === "archive" ? "" : "Part of it: "}${g.problem}` : ""}`, ...g.list.map((x) => `- ${x.kind === "film" ? "Film" : x.kind === "video" ? "Video" : "Photo"}: ${x.title}${x.year ? `, ${x.year}` : ""}\n  ${x.page}\n  ${x.credit} | ${x.licence}${x.about ? `\n  ${x.about}` : ""}`)].join("\n")), got.some((g) => g.library === "archive" && g.list.length) ? "\nFor the shots inside a film from the Internet Archive, call break_into_shots with its page." : "", "\nSave the good ones with add_material, each with its page, whose it is and its terms."].filter(Boolean).join("\n"));
    },
    async break_into_shots(a) {
      const p = await getProject(db, given(a, "film_id", 64), userId), item = /^(?:https?:\/\/(?:www\.)?archive\.org\/(?:details|download|embed)\/)?([A-Za-z0-9][\w.-]{0,119})(?:[/?#].*)?$/.exec(given(a, "link", 400).trim())?.[1];
      if (!p) return no(NO_FILM);
      if (!item) return no("That isn't a page on the Internet Archive. Its films are the only ones this goes through: they let anyone copy them.");
      let reel = (await filmReels(db, p.id)).find((r) => r.itemId === item) ?? null;
      const was = reel ? reelNow(reel) : null;
      if (!reel || was!.state === "failed") {
        if (!reach || !make) return no("It can't be gone through from here.");
        const got = await archiveItem(reach.get as never, item, REEL_MAX_BYTES);
        if ("problem" in got) return no(got.problem === "abig" ? "That film is larger than can be copied in." : ARCHIVE_PROBLEMS[got.problem]);
        const user = (await getUserById(db, userId))!, room = await checkStorage(db, userId, user.plan, got.size);
        if (!room.ok) return no("There isn't room for it in their storage. Things can be taken out on the Footage page.");
        const ask = await askReel(db, userId, p.id, got.item);
        if (ask.send) {
          const job = await createJob(db, { user_id: userId, type: "shots", ref_id: ask.id });
          await make({ type: "film-reel", jobId: job.id, userId, projectId: p.id, id: ask.id });
          await wrote(db, userId, grant, "break_into_shots", `Started going through “${got.item.title}” for “${p.title}”`, p.id);
        }
        return say(`“${got.item.title}” is being copied in and gone through, shot by shot. It takes a few minutes: call this again then.${was?.why ? ` It was tried before: ${was.why}` : ""}`);
      }
      if (was!.state === "working") return say(`“${reel.title}” is still being gone through. Call this again in a few minutes.`);
      const all = judgeShots(reel.shots ?? []);
      if (!all.length) return say(`There are no shots to use in “${reel.title}”: it is all dark or blank.`);
      const first = Math.max(1, Math.min(all.length, Math.round(Number(a.from_shot)) || 1)), some = all.slice(first - 1, first - 1 + TILES_MOST), t = (s: number): string => tenths(s);
      const text = [`“${reel.title}” has ${count(all.length, "shot")}${reel.cut ? ", in the part of it that was gone through: the end is left out" : ""}. These are ${first} to ${first + some.length - 1}.${first + some.length <= all.length ? ` For the next ones, from_shot ${first + some.length}.` : ""}`, `${reel.credit} | ${reel.licence} | ${reel.url}`, ...some.map((s) => `${s.n}. ${t(s.from)} to ${t(s.to)}, ${BAND_TEXT[s.band]}. ${s.why}`), `To use one: [clip: what is seen | ${reel.url} | start-end | ${reel.credit} | ${reel.licence}], with times inside one shot.`].join("\n");
      return shown(text, some.map((s) => ({ key: reel!.key, at: s.best, label: `${s.n}` })), p.id);
    },
    async send_scout(a) {
      const p = await getProject(db, given(a, "film_id", 64), userId), question = given(a, "question", 600).replace(/\s+/g, " ").trim(), note = given(a, "note", 2000).trim() || null;
      if (!p) return no(NO_FILM);
      if (question.split(" ").length < 3) return no("It needs the question, in a few words: what footage, or who would know.");
      const at = `${origin}/p/${p.id}/material`, find = async () => (await materialOf(db, p.id)).find((x) => x.kind === "question" && !x.off_at && x.words.trim().toLowerCase() === question.toLowerCase());
      let piece = await find();
      const s = piece ? (await questionSearches(db, p.id, [piece])).get(piece.id) : undefined;
      if (s?.state === "looking") return say("Scout is still looking. It takes a few minutes: call this again with the same question.");
      if (s?.state === "back") return say([`Scout is back on “${question}”.`, s.finds.length ? `\nHe checked the words of these:\n${s.finds.map((f) => `- ${f.title ?? f.url}${f.who ? `, ${f.who}` : ""}\n  ${f.url} at ${clockSays(f.fromS)}: “${f.quote}”`).join("\n")}` : "", s.unheard.length ? `\nNobody has listened to these yet:\n${s.unheard.map((u) => `- ${[u.title, u.who, u.at].filter(Boolean).join(", ")}\n  ${u.url}`).join("\n")}` : "", !s.finds.length && !s.unheard.length ? "He found nothing for it. Another way of asking it may." : "", `\nThey are with the question here: ${at}`].filter(Boolean).join("\n"));
      if (!piece) { if (!(await addPieces(db, p.id, userId, [{ kind: "question", words: question, note } as NewPiece]))) return no("The project holds as many pieces as it can, so the question wasn't saved."); piece = await find(); }
      const leave = await scoutLeave(db, userId), press = `The question is saved, and they can send him with one press: ${at}`;
      if (!leave.a_day) return say(`He wasn't sent: he costs up to ${SCOUT_CEILING} a time on the person's Claude key, and they haven't let connected chats send him. ${press}\nOr they can let you: Settings, under Claude.`);
      if (!leave.left) return say(`He wasn't sent: he has been sent ${count(leave.a_day, "time")} from a chat in the last day, which is as many as they allow. ${press}`);
      const why = cantAsk(piece ?? null, s, Boolean(reach && (await reach.claude())));
      if (why || !piece || !make) return no(why ?? "He can't be sent from here.");
      const runId = await createRun(db, { projectId: p.id, trigger: "question", brief: piece.words });
      await writeBeats(db, { runId, projectId: p.id, beats: [questionBeat(piece)] });
      const job = await createJob(db, { user_id: userId, type: "scout", ref_id: runId });
      await wrote(db, userId, grant, "send_scout", `Sent Scout: “${question}”`, p.id);
      await make({ type: "scout", jobId: job.id, userId, runId, projectId: p.id, subject: subjectOf(piece.words), brief: [piece.words, piece.note].filter(Boolean).join("\n") });
      return say(`Scout is looking, for up to ${SCOUT_CEILING} on the person's Claude key. ${leave.left - 1 ? `${leave.left - 1} more today. ` : "That was the last one today. "}Call this again in a few minutes with the same question.`);
    },
    async find_words(a) {
      const p = await getProject(db, given(a, "film_id", 64), userId), words = given(a, "words", 120).trim();
      if (!p) return no(NO_FILM);
      if (!/[\p{L}\p{N}]/u.test(words)) return no("It needs the words to look for.");
      const user = await getUserById(db, userId);
      const st = await fetcherStatus(db, userId), away = awayOr(st);
      if (!user || !mayFetch(user) || !st.on) return no("This reads captions with the person's own computer, and none is connected. They can connect it in Settings, under Your computer.");
      const plan = await getFilmPlan(db, p.id), now = plan ? await filmNow(db, p.id, plan) : null, given_ = Array.isArray(a.videos) ? a.videos.flatMap((v) => (typeof v === "string" ? [youtubeId(v)] : [])).filter((v): v is string => Boolean(v)) : [];
      const known = videosOf(now, (await materialOf(db, p.id)).filter((x) => !x.off_at)), names = new Map(known.map((v) => [v.id, v.name])), look = given_.length ? [...new Set(given_)] : known.map((v) => v.id);
      if (Array.isArray(a.videos) && a.videos.length && !given_.length) return no("None of those is a YouTube video, and only those have captions to read.");
      if (!look.length) return no("It doesn't link to any YouTube videos yet, and only those have captions to read. Give links in videos.");
      const got = await saidWhere(db, userId, p.id, look, words), name = (id: string) => names.get(id) || watchUrl(id), by = new Map<string, typeof got.hits>();
      for (const h of got.hits.slice(0, HITS_MOST)) by.set(h.video, [...(by.get(h.video) ?? []), h]);
      return say([
        `“${words}” is said ${got.hits.length === 1 ? "once" : `${got.hits.length} times`} in ${count(got.read, "video")} read so far.${got.waiting ? ` ${count(got.waiting, "more is", "more are")} ${away ? `waiting. ${away}` : got.until ? `waiting. ${waitSays(got.until)}` : "being read by their computer now: call this again in a few minutes."}` : ""}`,
        ...[...by].map(([id, hs]) => `\n${name(id)}, ${watchUrl(id)}\n${hs.map((h) => `- ${clock(h.atS)} to ${clock(h.endS)}: …${h.before} [${h.said}] ${h.after}…`).join("\n")}`),
        got.hits.length > HITS_MOST ? `\nAnd ${got.hits.length - HITS_MOST} more. Look for a longer phrase, or in fewer videos.` : "",
        got.silent.length ? `\nNo captions to read: ${got.silent.map(name).join("; ")}.` : "",
        got.failed.length ? `\nTheir computer couldn't read: ${got.failed.map(name).join("; ")}.` : "",
        look.length > VIDEOS_MOST ? `\nOnly the ${VIDEOS_MOST} most used of ${look.length} videos were looked in. Give the others in videos.` : "",
        got.hits.length ? "\nThese times come from captions and are good to a second or two. For a clip of one, give a second either side and put exactly the words in quotation marks over it with own sound: it is found in the sound and cut on the word." : "",
      ].filter(Boolean).join("\n"));
    },
    async what_they_said(a) {
      const p = await getProject(db, given(a, "film_id", 64), userId), subject = plainSubject(given(a, "subject", 200));
      if (!p) return no(NO_FILM);
      if (!/[\p{L}\p{N}]/u.test(subject)) return no("It needs a subject to look for.");
      const user = await getUserById(db, userId), st = await fetcherStatus(db, userId), away = awayOr(st);
      if (!user || !mayFetch(user) || !st.on) return no("This reads captions with the person's own computer, and none is connected. They can connect it in Settings, under Your computer.");
      const links = (k: string): string[] => (Array.isArray(a[k]) ? (a[k] as unknown[]).filter((v): v is string => typeof v === "string") : []), given_ = links("videos").flatMap((v) => { const id = youtubeId(v); return id ? [id] : []; });
      const plan = await getFilmPlan(db, p.id), known = videosOf(plan ? await filmNow(db, p.id, plan) : null, (await materialOf(db, p.id)).filter((x) => !x.off_at)), look = given_.length ? [...new Set(given_)] : known.map((v) => v.id), names = new Map(known.map((v) => [v.id, v.name]));
      if (!look.length) return no("It doesn't link to any YouTube videos yet, and only those have captions to read. Give links in videos.");
      const got = await searchSaid(db, userId, look, subject, links("words").slice(0, 40).map((w) => w.slice(0, 60))), abouts = await aboutsFor(db, p.id), up = (v: string) => abouts.get(v)?.up ?? null, rows = inOrder(got.found.slice(0, 70), up);
      for (const id of got.not) await askLook(db, userId, `${WHOLE_PILE}${p.id}`, "words", id);
      const waiting = got.waiting.length + got.not.length, name = (v: string): string => abouts.get(v)?.title || names.get(v) || watchUrl(v);
      return say([
        `“${subject}”: ${count(got.found.length, "part")} in ${count(got.read.length, "video")} read so far.${waiting ? ` ${count(waiting, "more is", "more are")} ${away ? `waiting. ${away}` : got.until ? `waiting. ${waitSays(got.until)}` : "being read by their computer, after any clips their films are waiting for: call this again later for the rest."}` : ""}`,
        ...rows.map((h, i) => `${i && rows[i - 1].video === h.video ? "" : `\n${dayOf(up(h.video)) ?? "Day not known"}, ${name(h.video)}, ${watchUrl(h.video)}\n`}- ${clock(h.from)} to ${clock(h.to)}: ${h.text}`),
        got.failed.length ? `\nTheir computer couldn't read: ${got.failed.map(name).join("; ")}.` : "",
        got.silent.length ? `\nNo captions to read: ${got.silent.map(name).join("; ")}.` : "",
        got.found.length > rows.length ? `\nAnd ${got.found.length - rows.length} more. Ask about something narrower, or in fewer videos.` : "",
        rows.length ? "\nThese are captions: they don't say who is talking, and they get words wrong. Listen to a part before it is used." : "",
      ].filter(Boolean).join("\n"));
    },
    async person_file(a) {
      const name = given(a, "name", 80), about = given(a, "about", 100), have = await groupsOf(db, userId), g = fileOn(have, name);
      if (!g) return no(`There is no file on “${name}” yet.${have.length ? ` There is one on ${have.map((x) => x.name).join(", ")}.` : ""} To make one, ask the person which names are in their videos' titles or channel, and give them as names to add_to_person_file with the first fact.`);
      const items = (await library(db, userId, await listSources(db, userId))).items, f = await personFile(db, userId, g.id, items);
      if (!f) return no("That file isn't there any more.");
      const by = new Map(f.videos.map((v) => [v.id, v])), got = about ? await saidInLibrary(db, userId, f.videos, about) : null;
      const said = got ? { phrase: about, read: got.read, hits: got.hits.flatMap((h) => { const v = by.get(h.item); return v ? [{ title: v.title, day: v.dated ? v.day : null, url: v.url, atS: h.atS, line: h.line, more: h.more }] : []; }).sort((x, y) => (x.day ?? "9999").localeCompare(y.day ?? "9999")).slice(0, 60) } : undefined;
      return say(fileText(f, origin, said, await newWithFits(db, userId, await uploadsFor(db, userId, g.id), f.films, [g.name, ...g.words])));
    },
    async track_story(a) {
      const g = fileOn(await groupsOf(db, userId), given(a, "name", 80)), name = given(a, "story", 80), words = Array.isArray(a.words) ? storyWords((a.words as unknown[]).filter((v): v is string => typeof v === "string").join(",")) : [];
      if (!g) return no("There is no file on them yet. add_to_person_file makes one: ask which names are in their videos' titles or channel.");
      const have = await storiesOn(db, userId, g.id), was = have.find((s) => s.name.toLowerCase() === name.toLowerCase());
      if (!was && !words.length) return no(`There is no story called that in the file on ${g.name} yet${have.length ? `: it has ${have.map((s) => `“${s.name}”`).join(", ")}` : ""}. Give words that come up when it is told, and it is kept.`);
      const id = words.length ? await keepStory(db, userId, g.id, { id: was?.id, name: was?.name ?? name, words }) : was!.id, story = id ? await getStory(db, userId, id) : null;
      if (!story) return no("That couldn't be kept: it needs a name, or the file has as many stories as it holds.");
      const f = await personFile(db, userId, g.id, (await library(db, userId, await listSources(db, userId))).items);
      return say(storyText(story, await tellingsOf(db, userId, story, f?.videos ?? []), `${origin}/footage/story?id=${story.id}`));
    },
    async add_to_person_file(a) {
      const name = given(a, "name", 80), fact = given(a, "fact", 2000), want = Array.isArray(a.names) ? groupWords((a.names as unknown[]).filter((v): v is string => typeof v === "string").join(",")) : [];
      let g = fileOn(await groupsOf(db, userId), name);
      if (!g && want.length) { const made = await makeGroup(db, userId, name, want); g = (await groupsOf(db, userId)).find((x) => x.id === made) ?? null; }
      if (!g) return no("There is no file on them yet. Ask which names are in their videos' titles or channel, and give them as names.");
      const id = await keepFact(db, userId, g.id, { words: fact, day: given(a, "day", 10), url: given(a, "url", 500) });
      return id ? say(`Kept in the file on ${g.name}${dayIn(given(a, "day", 10)) ? "" : ", with no day"}${given(a, "url", 500) ? "" : " and no link: tell the person it has no source"}. It is at ${origin}/footage/file?g=${g.id}.`) : no("That couldn't be kept: the file is full, or there is nothing to keep.");
    },
    async where_people_leave(a) {
      const f = await film(a);
      if (!f) return no(NO_FILM);
      const all = await allLeft(db, userId), l = all.find((x) => x.projectId === f.project.id), learnt = lessons(all), slow = slowPlaces(shotsNow(await filmNow(db, f.project.id, f.plan))), got = l ? leftAt(l.curve, l.total, l.shots) : null, line = (x: LeftAt, says: string): string => `- ${clock(x.shot.startS)}, shot ${x.shot.n}, “${x.shot.says}”: ${says}`;
      return say([
        got ? `FROM YOUTUBE'S NUMBERS, on the video as it was when they were given:\n${got.opens ? `${got.opens.still} of every 100 were there 30 seconds in, and ` : ""}${got.end} at the end.\n${got.places.map((x) => line(x, `${x.lost} of every 100 who started left here, ${x.times} times as fast as usual for this video.`)).join("\n") || "No one place lost people much faster than the rest."}${got.again.length ? `\nPeople went back to:\n${got.again.map((x) => line(x, "watched again.")).join("\n")}` : ""}` : `No numbers from YouTube have been given for it. The person can give them at ${origin}/p/${f.project.id}/film/left`,
        `SLOW PLACES in it now:\n${slow.map((s) => `- ${clock(s.startS)}, shot ${s.n}${s.says ? `, “${s.says}”` : ""}: ${s.why} ${lessonSays(learnt.get(s.kind))}`.trim()).join("\n") || "None stand out."}`,
      ].join("\n\n"));
    },
    async youtube_description(a) {
      const f = await film(a);
      if (!f) return no(NO_FILM);
      const now = await filmNow(db, f.project.id, f.plan), y = youtubeWords(shotsNow(now), now.finds, now.clips, now.abouts ?? new Map());
      return say([y.text || "It has no sections to make chapters of, and nothing in it has a link.", y.text && y.noChapters ? `\n(${y.noChapters})` : "", y.left ? `\n(YouTube takes 5,000 characters, so the last ${y.left} of ${y.sources.length} sources are left out.)` : ""].filter(Boolean).join("\n"));
    },
    async suggest_shorts(a) {
      const f = await film(a);
      if (!f) return no(NO_FILM);
      const picks = suggestShorts(shotsNow(await filmNow(db, f.project.id, f.plan))), page = `${origin}/p/${f.project.id}/film/shorts`;
      if (!picks.length) return say(`Nothing in the film is somebody in a clip and an answer to them in fifteen seconds to a minute. The person can still pick a stretch themselves: ${page}`);
      return say([...picks.flatMap((p, k) => [`${k + 1}. ${GRADE_NAME[p.grade]}. ${Math.round(p.secs)} seconds, from shot ${p.a + 1} to shot ${p.b}, in “${p.title}”. ${p.reason}${p.missing ? ` ${p.missing} of its clips aren't fetched yet.` : ""}`, ...saidLines(p.said).map((s) => `   ${s.theirs ? s.who : "The narrator"}: ${s.text}`)]), "", `Make them vertical here: ${page}`].join("\n"));
    },
    async find_originals(a) {
      const f = await film(a), said = given(a, "channel", 200).trim();
      if (!f) return no(NO_FILM);
      const now = await filmNow(db, f.project.id, f.plan), clips = clipsIn(now, shotsNow(now)), abouts = await aboutsFor(db, f.project.id), page = `${origin}/p/${f.project.id}/film/originals`;
      if (!clips.length) return say("This film has no clips from YouTube.");
      if (said && "problem" in (await addOwnChannel(db, f.project.id, said, abouts))) return no("That isn't a YouTube channel's address or @name, or there are four already.");
      const own = await ownChannels(db, f.project.id), from = channelsIn(clips, abouts);
      if (!own.length) return say(`Whose own channel should they come from? Ask the person, and call this again with channel.${from.length ? ` The clips in the film are from: ${from.map((c) => `${c.name} (https://www.youtube.com/${c.page}, ${c.n})`).join(", ")}.` : ""}`);
      const user = await db.prepare("SELECT is_owner FROM v2_users WHERE id = ?").bind(userId).first<{ is_owner: number }>(), st = mayFetch(user) ? await fetcherStatus(db, userId) : null, others = clips.filter((c) => isOwn(abouts.get(c.video), own) !== true);
      const before = await originalsOf(db, f.project.id);
      if (st?.on) { const ids = await askOriginals(db, userId, f.project.id, others.filter((c) => rowFor(before, c)?.state !== "none"), true); if (ids.length) { await advanceOriginals(db, f.project.id, ids); await wrote(db, userId, grant, "find_originals", `Started looking for the originals of ${ids.length} clips in “${f.project.title}”`, f.project.id); } }
      const rows = await originalsOf(db, f.project.id), at = (v: string, s: number, t: number): string => `https://www.youtube.com/watch?v=${v} | ${tenths(s)}-${tenths(t)}`, with_ = others.map((c) => ({ c, r: rowFor(rows, c) })), found = with_.filter((x) => x.r?.state === "found"), going = with_.filter((x) => x.r && originalOpen(x.r)), none = with_.filter((x) => x.r?.why);
      return say([
        `${others.length} of ${clips.length} clips aren't from ${own.map((o) => o.name ?? o.page).join(" or ")}. ${found.length} found, ${going.length} being looked for${none.length ? `, ${none.length} not found` : ""}.${!st?.on ? " Their own computer does the looking, and none is connected: Settings, under Your computer." : ""}`,
        ...found.map(({ c, r }) => { const p = r!.places[0], a = abouts.get(p.video); return [`Shot ${c.on.map((o) => o.n).join(", ")}: now ${at(c.video, c.from, c.till)}`, `  Original: ${at(p.video, p.from, p.till)} | ${a?.channel ?? own[0].name ?? "theirs"}${p.title ? ` (“${p.title}”${a?.up ? `, ${a.up}` : ""})` : ""}`, ...leftSays(p).map((t) => `  ${t}`), ...(p.steady ? [] : ["  Said at another pace there, so it may be another time they said it. Somebody has to play both."])].join("\n"); }),
        ...none.map(({ c, r }) => `Shot ${c.on.map((o) => o.n).join(", ")}: ${r!.why}`),
        found.length ? `The person can play both and press Use the original here: ${page}` : page,
      ].join("\n"));
    },
    async find_line(a) {
      const p = await getProject(db, given(a, "film_id", 64), userId), line = given(a, "line", 140).trim(), from = given(a, "from", 80).trim();
      if (!p) return no(NO_FILM);
      if (!/[\p{L}\p{N}]/u.test(line)) return no("It needs the line to look for.");
      const user = await getUserById(db, userId);
      const st = await fetcherStatus(db, userId), away = awayOr(st);
      if (!user || !mayFetch(user) || !st.on) return no("This searches with the person's own computer, and none is connected. They can connect it in Settings, under Your computer.");
      const got = await findLine(db, userId, p.id, line, from), long = (s: number | null) => (s === null ? "" : `, ${clock(s)} long`), about = (v: Result) => `${v.title}${v.channel ? `, ${v.channel}` : ""}${long(v.secs)}\n  ${watchUrl(v.id)}`;
      if (got.state === "searching" && away && !st.rest) return say(`Nobody has looked for “${line}” yet. ${away}`);
      if (got.state === "searching") return say(`Their computer searches YouTube for “${line}”${from ? ` from ${from}` : ""}. ${lineSays(await aheadOf(db, userId, got.ask ?? ""), st.pace ?? null, Boolean(st.one)).says}`);
      if (got.state === "failed") return no(`Their computer couldn't search for it: ${got.why}.`);
      return say([
        got.said.length ? `“${line}” is said in ${count(got.said.length, "video")}:` : got.state === "reading" ? "Not found yet." : got.likely.length ? "None of the videos with captions has those exact words." : `None of the videos it found has those words. Try the line as it is really said, or more of what it is from.`,
        ...got.said.map(({ video, hits }) => `- ${about(video)}\n  ${hits.map((h) => `${clock(h.atS)} to ${clock(h.endS)}: …${h.before} [${h.said}] ${h.after}…`).join("\n  ")}`),
        got.likely.length ? `These have no captions and are short enough to be the clip itself. Give the whole of one and a cut-in finds the line in its sound:\n${got.likely.map((v) => `- ${about(v)}`).join("\n")}` : "",
        got.state === "reading" ? away || waitSays(got.until) || "Their computer is still reading some of them: call this again in a minute for the rest." : "",
        got.said.length || got.likely.length ? `Write it as [cut in: ${line} | link | start-end | what it is from | fair dealing, to check]. A second either side of the time is fine: it is cut to the words. Look at it with look_at_shot once the clip is in, since a copy can be mirrored, cropped or have somebody's face over it.` : "",
      ].filter(Boolean).join("\n"));
    },
    async list_footage(a) {
      const { videos, of } = await ownVideos(db, userId, given(a, "name", 120)), long = (s: number | null): string => (s === null ? "" : `, ${clock(s)} long`);
      if (!videos.length) return say(given(a, "name", 120).trim() ? "None of their videos has those words in its name. Leave the name out for all of them." : "There is nothing on their Footage yet. They can put a video in at Footage, or connect their own archive in Settings.");
      return say(`${videos.map((v) => `- ${v.title}${v.when ? `, recorded ${new Date(v.when).toISOString().slice(0, 10)}` : ""}${long(v.secs)}${v.read ? "" : ". Not read yet, so find_in_footage can't look in it"}${v.plays ? "" : ". A film can't play it until it is read: they press Read it on its page"}\n  ${footageLink(origin, v.id)}`).join("\n")}${of > videos.length ? `\nAnd ${of - videos.length} more. Give part of a name to narrow it.` : ""}`);
    },
    async find_in_footage(a) {
      const words = given(a, "words", 200).trim(), only = given(a, "video", 400).trim(), one = only ? ownFootage(only) ?? only : null;
      if (!/[\p{L}\p{N}]/u.test(words)) return no("It needs the words to look for.");
      const got = await saidInYours(db, userId, words, one);
      if (!got.of) return say(`“${words}” isn't said in any of their videos that have been read${only ? " under that link" : ""}. Try fewer words, or the way it would be said out loud. list_footage says which haven't been read.`);
      return say(`“${words}” is said ${got.of === 1 ? "once" : `${got.of} times`}.${got.hits.length < got.of ? ` The first ${got.hits.length}:` : ""}\n${got.hits.map((h) => `- ${tenths(h.from / 1000)}-${tenths(h.till / 1000)} in ${h.title}\n  … ${h.line} …\n  ${footageLink(origin, h.id)}`).join("\n")}\n\nThose are where the first word starts and the last one ends. With own sound and the words in quotation marks above the clip, Aldershot finds both itself.`);
    },
    async find_by_picture(a) {
      const what = plainAsk(given(a, "what", 200)), at = await seenLeft(db, userId);
      if (!/[\p{L}\p{N}]/u.test(what)) return no("It needs what to look for, in a few plain words.");
      if (!reach?.eyes) return no("Footage can't be looked at from here just now.");
      if (!at.of) return say("There is no footage here to look at yet: no clip in a project, and no video of their own.");
      if (at.left.length && make) await askSeen(db, make, userId);
      const so = at.left.length ? ` ${at.done} of ${at.of} files have been looked at so far; the rest are being looked at now, so call this again in a few minutes.` : "";
      if (!at.done) return say(`Their footage hasn't been looked at yet. It has started, costs nothing, and takes a second or two a clip.${so}`);
      const finds = await findSeen(db, userId, what, reach.eyes).catch(() => null);
      if (!finds) return no("That couldn't be looked for just now. Try again in a minute.");
      const all = (await placed(db, userId, finds.slice(0, 24), await filmVideos(db, userId)));
      return say(`${all.length ? `${count(all.length, "moment")} that might show “${what}”, the closest first:\n${all.map((f) => `- ${foundSays(f)}`).join("\n")}` : `Nothing in their footage looks like “${what}”.`}${so}`);
    },
    async find_opposite(a) {
      const f = await film(a), asks = [...new Set((Array.isArray(a.would_show) ? a.would_show : []).filter((x): x is string => typeof x === "string").map(plainAsk).filter((x) => /[\p{L}\p{N}]/u.test(x)))], at = await seenLeft(db, userId);
      if (!f) return no(NO_FILM);
      if (!asks.length) return no("Say what would answer that shot, in would_show: a few plain descriptions of what would be seen.");
      const x = numbered(await filmNow(db, f.project.id, f.plan)).find((s) => s.n === Number(a.shot));
      if (!x) return no(`There is no shot ${Number(a.shot) || 0}. look_at_film has every shot by its number.`);
      if (!reach?.eyes) return no("Footage can't be looked at from here just now.");
      if (at.left.length && make) await askSeen(db, make, userId);
      const so = at.left.length ? `\n${at.done} of ${at.of} files have been looked at so far; the rest are being looked at now, so call this again in a few minutes.` : "";
      if (!at.done) return say(`Their footage hasn't been looked at yet.${at.of ? ` It has started, costs nothing, and takes a second or two a clip.${so}` : " There is none here to look at: no clip in a project, and no video of their own."}`);
      const own = pictureOn(x.play), got = await oppositesOf(db, userId, own, asks, reach.eyes).catch((e) => { console.error("[connect] the opposite couldn't be looked for", e); return null; });
      if (!got) return no("That couldn't be looked for just now. Try again in a minute.");
      const else_ = "search_archives looks in the free libraries too, and the best pair is often much older or newer than the shot.";
      if (!got.finds.length) return say(`Nothing in their footage looks like ${asks.map((w) => `“${w}”`).join(", or ")}. ${else_}${so}`);
      const tiles: Tile[] = [...(own.key ? [{ key: own.key, at: own.atS, label: `Shot ${x.n}` }] : []), ...got.finds.map((g, k): Tile => ({ key: g.key, at: g.atS, label: `${k + 1}: ${g.ask}` }))];
      return shown(`For shot ${x.n}, ${count(got.finds.length, "moment")}${got.compared ? ", the ones most like it to look at first: a pair lands when one thing has turned and the rest has stayed" : ""}.\n${got.finds.map((g, k) => `${k + 1}. “${g.ask}”. ${foundSays(g)}`).join("\n")}\n\n${own.key ? "The shot is first in the picture, and they follow in order. " : ""}Look before you choose, and ask the person which pair it is. ${else_}${so}`, tiles, f.project.id);
    },
    async read_shelf() {
      const shelf = await shelfOf(db, userId);
      if (!shelf.length) return say("Their shelf is empty. keep_on_shelf puts a shot of a film on it, under a name.");
      return say(`${shelf.map((k) => `- ${k.name}: ${k.what}${k.files.length > 1 ? ` (${k.files.length} clips)` : ""}\n  Use it with [kept: ${k.name}]\n  It is: ${k.cue.replace(/\n+/g, " ").slice(0, 400)}`).join("\n")}\n\nIn a script, [kept: name] goes under the words it is for, on its own line, and is read as what was kept. Its clips are already here.`);
    },
    async keep_on_shelf(a) {
      const f = await film(a);
      if (!f) return no(NO_FILM);
      if (!media) return no("Nothing can be kept from here just now.");
      const now = await filmNow(db, f.project.id, f.plan), x = numbered(now).find((s) => s.n === Number(a.shot));
      if (!x) return no(`There is no shot ${Number(a.shot) || 0}. look_at_film has every shot by its number.`);
      const got = await keepShot({ DB: db, MEDIA: media }, userId, f.project.id, now, x, given(a, "name", 80));
      if ("problem" in got) return no(KEEP_SAYS[got.problem]);
      await wrote(db, userId, grant, "keep_on_shelf", `Kept “${got.kept.name}” on the shelf`, f.project.id);
      return say(`Shot ${x.n} is on their shelf as “${got.kept.name}”. Use it in any film with [kept: ${got.kept.name}].`);
    },
    async read_treatment(a) {
      const f = await film(a);
      if (!f) return no(NO_FILM);
      const k = await treatmentOf(db, f.project.id), now = await filmNow(db, f.project.id, f.plan), past = pastSays(await pastOf(db, userId, f.project.id));
      return say(`${k ? treatmentWhole(k, now) : treatmentShort(null, now)}${past ? `\n\n${past}\n` : ""}\n${origin}/p/${f.project.id}/film/treatment`);
    },
    async write_treatment(a) {
      const f = await film(a), why = given(a, "why", 600).trim();
      if (!f) return no(NO_FILM);
      if (!why) return no("Say what changed it, in a sentence, so the person can follow how it got here.");
      const was = await treatmentOf(db, f.project.id), now = await filmNow(db, f.project.id, f.plan), { leave_out, turned_down, ...rest } = a;
      const got = readTreatment({ ...rest, ...(leave_out !== undefined ? { leave: leave_out } : {}), ...(turned_down !== undefined ? { dropped: turned_down } : {}) }, was?.t ?? EMPTY, shotsOf(now).key);
      if ("problem" in got) return no(got.problem);
      const did = await saveTreatment(db, f.project.id, got.t, "claude", why, was?.id ?? null);
      if (did === "same") return say("That is what it says already, so nothing was changed.");
      if (did === "moved") return no("Somebody changed the treatment while you were writing. Read it again with read_treatment, then make your change to that.");
      await wrote(db, userId, grant, "write_treatment", `${was ? "Changed" : "Wrote"} the plan for “${f.project.title}”`, f.project.id);
      const k = (await treatmentOf(db, f.project.id))!;
      return say(`${treatmentWhole(k, now)}\n\n${nextSteps(k.t, now).length ? `Worth doing next:\n${nextSteps(k.t, now).map((x) => `- ${x}`).join("\n")}\n` : ""}The person reads it and agrees to it here: ${origin}/p/${f.project.id}/film/treatment`);
    },
    async send_file(a) {
      const f = await film(a), as = a.as === "music" || a.as === "layer" || a.as === "shot" ? a.as : null, name = given(a, "name", 120).trim(), made = String(a.made ?? ""), credit = given(a, "credit", 120).trim(), url = given(a, "link", 600).trim(), secs = Number(a.seconds);
      if (!f) return no(NO_FILM);
      if (!as) return no("Say where it goes: music, a layer of it, or a shot.");
      if (as === "layer" && !layerName(name)) return no("A layer's name is the word the script calls it by: a few plain letters, like strings.");
      if (!name) return no("Say what it is, in a few words, so the person knows it when they see it.");
      if (!(DROP_MADE as readonly string[]).includes(made)) return no(`Say where it came from: ${DROP_MADE.join(", ")}.`);
      if (made === DROP_MADE[2] && as === "shot") return no("A picture a model made can't be sent in. Aldershot says on the screen which pictures were made with AI, and makes them itself so that it knows. The person can make one on that shot's page.");
      const real = made === DROP_MADE[1];
      if (real && (!credit || !/^https?:\/\/\S+\.\S+$/.test(url))) return no("Real footage and music by somebody else need who made it and the page it is from.");
      let x: ReturnType<typeof numbered>[number] | undefined, is: string | undefined;
      if (as === "shot") {
        const now = await filmNow(db, f.project.id, f.plan);
        x = numbered(now).find((s) => s.n === Number(a.shot));
        const b = x && now.film.sections.find((s) => s.id === x!.section)?.blocks[x.i];
        if (!x || !b) return no(`There is no shot ${Number(a.shot) || 0}. look_at_film has every shot by its number.`);
        if (!CLIP_KINDS.includes(b.picture.kind)) return no(`Shot ${x.n} isn't one a clip goes on. Change its cue to [clip: what is seen], with no link, using change_shot, and ask again.`);
        is = shotIs(b);
      }
      const word = await askDrop(db, { userId, projectId: f.project.id, grant, as, ...(x ? { ref: { section: x.section, i: x.i }, is } : {}), name, durMs: Number.isFinite(secs) && secs > 0 ? Math.round(secs * 1000) : null, ...(real ? { from: { credit, url } } : {}) });
      await wrote(db, userId, grant, "send_file", x ? `Asked to put “${name}” on shot ${x.n} of “${f.project.title}”` : as === "layer" ? `Asked to put “${layerName(name)}” in the music of “${f.project.title}”` : `Asked to put “${name}” under “${f.project.title}” as its music`, f.project.id);
      return say(`Send the file here within half an hour, as it is:\n\ncurl --fail-with-body --data-binary @FILE ${origin}/drop/${word}\n\nPut the file's own path in place of FILE. The answer says whether it is on. The address is for this one file, so don't show it to anybody. If your workspace can't reach ${origin}, the person can upload the file on the video's page.${as === "music" ? " It takes the place of any music there is now." : ""}`);
    },
    async change_shot(a) {
      const f = await film(a), text = await unshelved(given(a, "text", 20_000).trim());
      if (!f) return no(NO_FILM);
      if (typeof text !== "string") return text;
      if (!text) return no("It needs the shot's part of the script. To take a shot out, send the whole script without it with change_script.");
      const now = await filmNow(db, f.project.id, f.plan), x = numbered(now).find((s) => s.n === Number(a.shot)), part = x ? withPart(now, x, text) : null;
      if (!x || !part) return no(`There is no shot ${Number(a.shot) || 0}. look_at_film has every shot by its number.`);
      const flat = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim(), starts = flat(given(a, "starts", 200));
      if (!starts || !flat(part.was).includes(starts)) return no(`Shot ${x.n} isn't the one that starts like that, so nothing was changed. It is now:\n${part.was}`);
      if (isKept(part.was)) return no(keptSays(keptTouched(now, part.script)));
      const loose = looseIn(text);
      if (loose) return no("There is something in it that would be read out as words: a link written into the line, or a row of a table. Put the link in a cue on its own line under the words, like [clip: what is seen | https://link | 1:02-1:20 | who owns it].");
      const short = shortSays(filmScript(now), part.script), done = await swapIn(db, f.project.id, part.script, f.project.title || "Untitled", Date.now(), true);
      if (!done) return no(NO_FILM);
      await wrote(db, userId, grant, "change_shot", `Changed shot ${x.n} of “${f.project.title}”`, f.project.id);
      return say([`Shot ${x.n} of “${f.project.title}” is changed. It was:\n${part.was}`, short, await fetching(f.project.id), await against(f.project.id), link(f.project.id)].filter(Boolean).join("\n"));
    },
    async ask_person(a) {
      const f = await film(a), ask = given(a, "question", 400).trim(), read = readOptions(a.options);
      if (!f) return no(NO_FILM);
      if (!ask || ask.length > 160) return no("The question is one sentence, 160 letters at most.");
      if ("problem" in read) return no(read.problem);
      const now = await filmNow(db, f.project.id, f.plan), shots = numbered(now), flat = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
      const options: TurnOption[] = [];
      for (const o of read) {
        const changes = [];
        for (const c of o.changes) {
          const x = shots.find((s) => s.n === c.shot), part = x ? withPart(now, x, null)?.was : null, to = await unshelved(c.text.trim());
          if (!x || !part) return no(`There is no shot ${c.shot}. look_at_film has every shot by its number.`);
          if (!flat(c.starts) || !flat(part).includes(flat(c.starts))) return no(`Shot ${c.shot} isn't the one that starts like that. It is now:\n${part}`);
          if (typeof to !== "string") return to;
          if (looseIn(to)) return no(`“${o.label}” has something in it that would be read out as words: put a link in a cue on its own line, as in change_shot.`);
          changes.push({ find: part, text: to });
        }
        options.push({ label: o.label, ...(o.says ? { says: o.says } : {}), ...(o.best ? { best: true as const } : {}), ...(changes.length ? { changes } : o.leave ? { leave: true as const } : { tell: true as const }) });
      }
      const spots = (Array.isArray(a.shots) ? a.shots : []).slice(0, 2).flatMap((n) => { const x = shots.find((s) => s.n === Number(n)); return x ? [withPart(now, x, null)!.was] : []; });
      const got = await askTurn(db, f.project, { ask, why: given(a, "why", 300).trim(), spots, options }, now);
      if ("problem" in got) return no(`${got.problem} Nothing was asked.`);
      await wrote(db, userId, grant, "ask_person", `Asked about “${f.project.title}”: ${ask}`, f.project.id);
      return say(`Asked. It is on their Your turn page: ${origin}/p/${f.project.id}/turn\nread_answers has what they say.`);
    },
    async read_answers(a) {
      const f = await film(a);
      if (!f) return no(NO_FILM);
      const done = Array.isArray(a.done) ? a.done.filter((x): x is string => typeof x === "string").slice(0, 40) : [], n = done.length ? await answersTold(db, f.project.id, done) : 0, left = await answersFor(db, f.project.id);
      return say([n ? `${count(n, "answer")} marked as dealt with.` : "", left.length ? left.map((x) => `- ${x.id}: “${x.ask}” They ${x.how === "said" ? `said: “${x.answer}”` : `chose “${x.answer}”`}. ${x.done ? "It is done." : "It isn't on the film yet."}${x.about.length && !x.done ? `\n  About:\n${x.about.map((t) => `  ${t.replace(/\n/g, "\n  ")}`).join("\n")}` : ""}`).join("\n") : "There are no answers waiting for you."].filter(Boolean).join("\n"));
    },
    async read_recordings(a) {
      const f = await film(a);
      if (!f) return no(NO_FILM);
      const now = await filmNow(db, f.project.id, f.plan), said = await saidOf(db, f.project.id), all = readings(now), items = new Map(redoNow(now, [], said).items.map((x) => [`${x.ref.section}:${x.ref.i}`, x]));
      const how = new Map(tellAll([...all].map(([at, takes]) => { const [s, i] = at.split(":"), b = now.film.sections.find((x) => x.id === s)?.blocks[Number(i)]; return { at, line: b?.sound.mode === "vo" ? b.sound.text : "", takes }; }), await curvesOf(db, f.project.id)).told.map((t) => [t.at, t]));
      const rows = numbered(now).flatMap((x) => {
        const b = now.film.sections.find((s) => s.id === x.section)?.blocks[x.i], takes = all.get(`${x.section}:${x.i}`), t = takes?.at(-1);
        if (!t || b?.sound.mode !== "vo") return [];
        const loud = now.louds?.get(t.r2Key), on = items.get(`${x.section}:${x.i}`), kept = said.some((s) => s.by === "person" && s.key === t.r2Key), found = foundIn(t, loud);
        return [`${x.n}. “${b.sound.text}”\n   Words: ${t.verdict === null ? "not checked yet." : t.verdict === "matches" ? "they match." : found[0]}${t.reason && t.verdict !== "matches" ? ` (${t.reason})` : ""} Sound: ${loud === undefined ? "not checked yet" : loud === null ? "couldn't be checked" : loud >= LOUD_MOST ? "distorted" : "not distorted"}.${takes!.length > 1 ? ` Take ${takes!.length}.` : ""}${howSays(how.get(`${x.section}:${x.i}`))}${kept ? " They listened to it and kept it." : ""}${on ? `\n   On the Record again list: ${on.why.map((w) => `${FINDER[w.by]}: ${w.says}`).join(" ")}` : ""}`];
      });
      return say(rows.length ? [`${count(rows.length, "recorded line")} in “${f.project.title || "Untitled"}”, ${items.size ? `${items.size} on the Record again list` : "none on the Record again list"}. The list: ${origin}/p/${f.project.id}/turn?on=again`, ...rows].join("\n") : "Nothing has been recorded for it yet.");
    },
    async record_again(a) {
      const f = await film(a), why = given(a, "reason", WHY_LETTERS).replace(/\s+/g, " ").trim();
      if (!f) return no(NO_FILM);
      if (!why) return no("It needs the reason: what is wrong with the recording, in one plain sentence.");
      const x = readingAt(await filmNow(db, f.project.id, f.plan), a);
      if (typeof x === "string") return no(x);
      if ((await saidOf(db, f.project.id)).some((s) => s.by === "person" && s.key === x.take.r2Key)) return no(`They have listened to the recording on shot ${x.n} and kept it, so it wasn't put on. Tell them what you hear instead.`);
      await askAgain(db, f.project.id, x.take.r2Key, why);
      return say(`“${x.line}” is on their Record again list, with your reason. They will see it at the top of the video's page and here: ${origin}/p/${f.project.id}/turn?on=again`);
    },
    async take_off_record_again(a) {
      const f = await film(a);
      if (!f) return no(NO_FILM);
      const now = await filmNow(db, f.project.id, f.plan), x = readingAt(now, a);
      if (typeof x === "string") return no(x);
      const n = await takeOff(db, f.project.id, x.take.r2Key), still = redoNow(now, [], await saidOf(db, f.project.id)).items.find((i) => i.key === x.take.r2Key);
      return say(`${n ? "Your reason is off the list." : "You hadn't put that line on the list."}${still ? ` It is still there because Aldershot found something: ${still.why.map((w) => w.says).join(" ")}` : ""}`);
    },
    async film_style(a) {
      const f = await film(a);
      const own = f ? await ownBrief(db, userId) : "";
      return f ? say(`How “${f.project.title || "Untitled"}” is cut and looks.\n\n${await settingsSay(db, f.project.id)}${own ? `\n\n${own}` : ""}`) : no(NO_FILM);
    },
    async change_film_style(a) {
      const f = await film(a), ask = readSettings(a);
      if (!f) return no(NO_FILM);
      if ("problem" in ask) return no(`${ask.problem} Nothing was changed.`);
      const done = await changeSettings(db, f.project.id, ask);
      if (!done.length) return say("It is already that way, so nothing was changed.");
      await wrote(db, userId, grant, "change_film_style", `Changed how “${f.project.title}” is cut`, f.project.id);
      return say(`Changed on “${f.project.title}”:\n${done.map((x) => `- ${x.what}: was ${x.was}, now ${x.now}`).join("\n")}\nTo put it back, call this again with what each one was.\n${((b) => (b ? `${b}\n` : ""))(await against(f.project.id))}${link(f.project.id)}`);
    },
    async how_to_draw() {
      return say(HOW_TO_DRAW);
    },
    async list_drawings(a) {
      const f = await film(a), id = given(a, "id", 40);
      if (!f) return no(NO_FILM);
      const now = await filmNow(db, f.project.id, f.plan), list = now.pieces?.list ?? [];
      if (id) { const p = list.find((x) => x.id === id); return p ? say(`${p.name}. ${FOR_SAYS[p.for]}${p.fonts.length ? `. Typefaces: ${p.fonts.join("; ")}` : ""}.\n\n${p.code}`) : no("There is no drawing with that id in that film. Call list_drawings without one."); }
      if (!list.length) return say("Nothing has been drawn from scratch for it yet. how_to_draw says how.");
      const shots = shotsNow(now), nOf = new Map(numbered(now).map((x) => [`${x.section}:${x.i}`, x.n])), wrong = piecesWrong(shots, now.pieces);
      return say(onceEach(list).map((p) => {
        const rows = allOf(list, p), on = shots.flatMap((s) => (s.pieces ?? []).filter((x) => rows.some((r) => r.id === x.id) && !(x.at && x.at > 0))), bad = wrong.find((w) => on.some((x) => x.name === w.name)), n = rows.flatMap((r) => (r.ref ? [nOf.get(`${r.ref.section}:${r.ref.i}`) ?? 0] : [])).sort((x, y) => x - y).join(", ");
        return `- ${p.name} (id ${p.id}). ${rows.length > 1 ? `On shots ${n}` : `${FOR_SAYS[p.for]}${n ? `, ${p.for === "cut" ? "into " : ""}shot ${n}` : ""}`}. ${p.for === "look" ? "" : bad ? `It couldn't be drawn: ${bad.why}` : !on.length ? "It isn't on anything now." : on.every((x) => x.src) ? `It is in, on ${count(on.length, "shot")}.` : `${on.filter((x) => x.src).length} of ${on.length} drawn so far.`}`.trim();
      }).join("\n"));
    },
    async try_drawing(a) {
      const f = await film(a);
      if (!f) return no(NO_FILM);
      if (!reach?.draw) return no("Nothing can be drawn just now. Try again later.");
      const now = await filmNow(db, f.project.id, f.plan), got = drawingGiven(now, a), shots = shotsNow(now), nums = numbered(now);
      if ("problem" in got) return no(got.problem);
      const { piece } = got, had = now.pieces?.list ?? [], x = nums.find((s) => s.n === Number(a.shot)) ?? (piece.ref ? nums.find((s) => s.section === piece.ref!.section && s.i === piece.ref!.i) : undefined);
      /* On the film as it is, with this put where it would go: what comes back is what it would be handed. */
      const list = [...had.filter((p) => p.id !== got.id && !(p.series && p.series === had.find((y) => y.id === got.id)?.series)), ...(got.refs ? got.refs.map((ref, k) => ({ ...piece, ref, series: "trying", id: k ? `trying${k}` : "trying", at: Date.now() })) : [{ ...piece, id: "trying", at: Date.now() }])], tried = withPieces(shots.map(({ pieces: _p, ...s }) => s as PlayShot), now.film, { list, made: new Map(), failed: new Map() }, now.takes);
      const at = tried.find((s) => s.pieces?.some((p) => (piece.for === "look" ? true : p.id.startsWith("trying"))) && (!x || (s.section === x.section && s.shot - 1 === x.i))), on = at?.pieces?.find((p) => piece.for === "look" || p.id.startsWith("trying"));
      if (!on) return no(piece.for === "look" ? "The look is tried on something that uses it: put a title or a drawing on a shot first, or try that with the look in its code." : x ? `Shot ${x.n} has nothing for that: ${piece.for === "titles" ? "it isn't a title card" : piece.for === "words" ? "there are no words on the screen in it" : piece.for === "names" ? "nobody is named in it" : piece.for === "captions" ? "it has no captions" : "it can't be drawn on"}.` : "There is nothing in the film for that to be drawn for.");
      const look = list.filter((p) => p.for === "look").at(-1), code = piece.for === "look" ? had.find((p) => p.id === on.id)! : piece, want = Array.isArray(a.at) ? a.at.map(Number).filter((n) => Number.isFinite(n) && n >= 0).slice(0, 12) : [], dur = on.ask.film.dur;
      try {
        const r = await reach.draw.look({ code: code.code, ...(look ? { look: look.code } : {}), fonts: [...(look?.fonts ?? []), ...code.fonts], ask: on.ask }, want.length ? want : Array.from({ length: 6 }, (_, k) => Math.round(dur * ((k + 0.5) / 6) * 100) / 100));
        const n = nums.find((s) => s.section === at!.section && s.i === at!.shot - 1)?.n, text = [r.problem ? `It couldn't be drawn. ${r.problem}` : `On shot ${n}, ${Number(dur.toFixed(1))} seconds long, at ${r.at.map((s) => s.toFixed(2)).join(", ")} seconds, left to right and then down.`, r.says.length ? `What the code said:\n${r.says.join("\n")}` : "", r.frameMs && r.frameMs > 900 ? `Each frame takes ${(r.frameMs / 1000).toFixed(1)} seconds to draw. Under a second would be better.` : "", r.problem ? "" : "Nothing in the film is changed."].filter(Boolean).join("\n\n");
        return r.sheet ? { content: [{ type: "text", text }, { type: "image", data: base64(r.sheet), mimeType: "image/jpeg" }] } : no(text);
      } catch (e) {
        if (e instanceof TheirCode) return no(e.message);
        console.error("[connect] it couldn't be tried", e);
        return no("The machine that draws is still starting, which it does when nobody has used it for a while. Call this again in half a minute, the same way.");
      }
    },
    async put_drawing(a) {
      const f = await film(a);
      if (!f) return no(NO_FILM);
      const now = await filmNow(db, f.project.id, f.plan), got = drawingGiven(now, a);
      if ("problem" in got) return no(got.problem);
      const { piece } = got, name = given(a, "name", 80).trim() || got.name;
      if (!name) return no("Give it a name of a few words: it is what the person sees.");
      if (piece.ref) { const s = now.film.sections.find((y) => y.id === piece.ref!.section)?.blocks[piece.ref.i]; if (s?.own?.over?.keep) return no("The person has said that shot is finished, so nothing but their own hand changes it."); }
      /* What it was goes first: one thing on several shots goes as one. */
      if (got.id) await dropPiece(db, f.project.id, got.id);
      const at = Date.now(), series = ulid(at), ids: string[] = [];
      for (const ref of got.refs ?? [piece.ref]) ids.push(await addPiece(db, f.project.id, { ...piece, ...(ref ? { ref } : {}), name, ...(got.refs ? { series } : {}) }, at + ids.length));
      const id = ids[0]!;
      const next = await filmNow(db, f.project.id, f.plan), left = piecesLeft(shotsNow(next), next.pieces), on = shotsNow(next).filter((s) => s.pieces?.some((p) => piece.for === "look" || ids.includes(p.id))).length;
      if (make && left.length) await askPieces(db, make, userId, f.project.id, left);
      await wrote(db, userId, grant, "put_drawing", `Drew “${name}” for “${f.project.title}”`, f.project.id);
      return say(`“${name}” is in, id ${id}. ${piece.for === "cut" && !on ? "It isn't on the cut: one of the two shots has nothing filling the frame, or is too short. " : piece.for === "shot" && !got.refs || piece.for === "cut" ? "" : on ? `It is on ${count(on, "shot")}. ` : "Nothing in the film uses it yet. "}${left.length ? `${count(left.length, "piece")} to draw, which takes a minute or two each; until then the shots are as they were. list_drawings says when.` : ""}\n${link(f.project.id)}`);
    },
    async take_off_drawing(a) {
      const f = await film(a), id = given(a, "id", 40);
      if (!f) return no(NO_FILM);
      if (!(await dropPiece(db, f.project.id, id))) return no("There is no drawing with that id in that film. list_drawings has them.");
      await wrote(db, userId, grant, "take_off_drawing", `Took a drawing off “${f.project.title}”`, f.project.id);
      return say(`It's off, and what was there before is back. ${link(f.project.id)}`);
    },
    async manual(a) {
      const topic = given(a, "topic", 120);
      return say(/^\s*(?:all|everything)\s*$/i.test(topic) ? guideText(TOOLS) : guideFor(topic));
    },
    async script_format() {
      const own = await ownBrief(db, userId);
      return say(own ? `${HANDOFF}\n\n${own}` : HANDOFF);
    },
    async start_film(a) {
      const title = given(a, "title", 140).trim(), s = await written(a);
      if (!title) return no("The film needs a name.");
      if (typeof s !== "string") return s;
      const id = await createFilmFromScript(db, userId, { title, claim: given(a, "claim", 300), script: s });
      await setTold(db, id, TOLD_FIRST);
      const plan = (await getFilmPlan(db, id))!, now = await filmNow(db, id, plan), shots = now.film.sections.reduce((n, x) => n + x.blocks.length, 0);
      await wrote(db, userId, grant, "start_film", `Started “${title}”`, id);
      const coming = await fetching(id);
      return say(`Started “${title}”: ${count(now.film.sections.length, "section")}, ${count(shots, "shot")}, ${fmt(now.film.totalS)}, with ${count(now.finds.length, "clip")} linked.\n${link(id)}\nThe words are as written. Linked clips are shown as the person's own links, not checked by Aldershot. They record their lines ${coming ? "" : "and fetch the clips "}from that page.${coming ? `\n${coming}\nget_film says where the clips are at any time.` : ""}`);
    },
    async add_to_film(a) {
      const f = await film(a), s = await written(a), c = f ? null : await getProject(db, given(a, "film_id", 64), userId);
      /* The first part of a script, onto a project that has been collecting. */
      if (c?.kind === "collection") {
        if (typeof s !== "string") return s;
        await writeOnto(db, c, s);
        await setTold(db, c.id, TOLD_FIRST);
        await wrote(db, userId, grant, "add_to_film", `Wrote the first part of “${c.title}”`, c.id);
        return say(`“${c.title}” has its first part of a script, and is a film now. Its material is still beside it.\n${[await fetching(c.id), link(c.id)].filter(Boolean).join("\n")}`);
      }
      if (!f) return no(NO_FILM);
      if (typeof s !== "string") return s;
      const added = await addToFilm(db, f.project.id, s);
      if (!added.length) return no("Nothing was added: the script had no sections in it.");
      await wrote(db, userId, grant, "add_to_film", `Added ${count(added.length, "section")} to “${f.project.title}”`, f.project.id);
      return say([`Added ${count(added.length, "section")} to the end of “${f.project.title}”.`, await fetching(f.project.id), link(f.project.id)].filter(Boolean).join("\n"));
    },
    async preview_script_change(a) {
      const f = await film(a), s = await written(a);
      if (!f) return no(NO_FILM);
      if (typeof s !== "string") return s;
      const touched = keptTouched(await filmNow(db, f.project.id, f.plan), s);
      if (touched.length) return no(keptSays(touched));
      const seen = await seeSwap(db, f.project.id, s, f.project.title || "Untitled");
      return seen ? say(`If this script replaced the one “${f.project.title}” has:\n${[swapSays(seen), shortSays(filmScript(await filmNow(db, f.project.id, f.plan)), s)].filter(Boolean).join("\n")}${((b) => (b.length ? `\nThe treatment says otherwise:\n${b.map((x) => `- “${x.says}”: ${x.what}.`).join("\n")}` : ""))(wouldBreak((await treatmentOf(db, f.project.id))?.t ?? EMPTY, seen.swap.plan.sections.flatMap((x) => x.blocks)))}\nNothing has been changed.`) : no(NO_FILM);
    },
    async change_script(a) {
      const f = await film(a), s = await written(a);
      if (!f) return no(NO_FILM);
      if (typeof s !== "string") return s;
      const had = await filmNow(db, f.project.id, f.plan), touched = keptTouched(had, s), short = shortSays(filmScript(had), s);
      if (touched.length) return no(keptSays(touched));
      const seen = await swapIn(db, f.project.id, s, f.project.title || "Untitled");
      if (!seen) return no(NO_FILM);
      await wrote(db, userId, grant, "change_script", `Changed the script of “${f.project.title}”`, f.project.id);
      const coming = await fetching(f.project.id);
      return say(`The script of “${f.project.title}” is changed.\n${swapSays(seen).replace(/(\d+ lines?) would be set aside/, (_m, n: string) => `${n} ${n.startsWith("1 ") ? "was" : "were"} set aside`).replace(/would need/g, "need").replace(/would go back/g, "went back").replace("Nothing would be set aside.", "Nothing was set aside.")}${short ? `\n${short}` : ""}\nThe script before is kept: put_script_back restores it.\n${coming ? `${coming}\n` : ""}${((b) => (b ? `${b}\n` : ""))(await against(f.project.id))}${link(f.project.id)}`);
    },
    async put_script_back(a) {
      const f = await film(a);
      if (!f) return no(NO_FILM);
      const before = (await scriptsBefore(db, f.project.id))[0];
      if (!before || !(await putBack(db, f.project.id, before.id))) return no("This film's script hasn't been changed, so there is nothing to put back.");
      await wrote(db, userId, grant, "put_script_back", `Put the script of “${f.project.title}” back`, f.project.id);
      return say(`The script “${f.project.title}” had before is back, with everything that was on it. The one it replaced is kept too.\n${[await fetching(f.project.id), link(f.project.id)].filter(Boolean).join("\n")}`);
    },
    async list_versions(a) {
      const f = await film(a), which = given(a, "version", 64);
      if (!f) return no(NO_FILM);
      const all = await versionsOf(db, f.project.id), when = (t: number) => `${new Date(t).toISOString().slice(0, 16).replace("T", " ")} UTC`;
      if (which) {
        const v = all.find((x) => x.id === which), then = v ? await filmThen(db, f.project.id, v.id) : null;
        return v && then ? say(`“${f.project.title}” as it was until ${when(v.till)}:\n\n${filmScript(then)}`) : no("There's no version with that id. Call this without one for the list.");
      }
      if (!all.length) return say("Its script has never been changed, so this is the only version there is.");
      return say(`${count(all.length, "version")} of “${f.project.title}” before the one it is now, newest first:\n${all.slice(0, 30).map((v) => `- ${v.from === null ? "From the start" : when(v.from)} to ${when(v.till)} (version ${v.id}): about ${fmt(v.secs)}, ${count(v.lines, "line")}. Sections: ${v.titles.slice(0, 12).join("; ")}${v.titles.length > 12 ? `; and ${v.titles.length - 12} more` : ""}`).join("\n")}\nGive a version to read its script. go_back_to makes the film that again; copy_film makes a separate film of it.`);
    },
    async go_back_to(a) {
      const f = await film(a), which = given(a, "version", 64);
      if (!f) return no(NO_FILM);
      const newest = (await scriptsBefore(db, f.project.id))[0]?.id, v = (await versionsOf(db, f.project.id)).find((x) => x.id === which);
      if (!v || !newest || !(await goBackTo(db, f.project.id, v.id, newest))) return no("There's no version with that id. list_versions has them.");
      await wrote(db, userId, grant, "go_back_to", `Went back to an earlier version of “${f.project.title}”`, f.project.id);
      return say(`“${f.project.title}” is what it was, about ${fmt(v.secs)} in ${count(v.sections, "section")}. What it was a moment ago is kept as a version.\n${[await fetching(f.project.id), link(f.project.id)].filter(Boolean).join("\n")}`);
    },
    async copy_film(a) {
      const f = await film(a);
      if (!f) return no(NO_FILM);
      const copy = await duplicateProject(db, f.project.id, userId, { version: given(a, "version", 64) || null, title: given(a, "title", 140) });
      if (!copy) return no("The copy couldn't be made. If you gave a version, check its id with list_versions.");
      await wrote(db, userId, grant, "copy_film", `Copied “${f.project.title}” as “${copy.title}”`, copy.id);
      return say(`“${copy.title}” (id ${copy.id}) is a separate film now, the same as “${f.project.title}”${given(a, "version", 64) ? " was in that version" : ""}, with its clips. Changing one doesn't change the other.\n${[await fetching(copy.id), link(copy.id)].filter(Boolean).join("\n")}`);
    },
    async keep_name_out(a) {
      const f = await film(a);
      if (!f) return no(NO_FILM);
      if (!make) return no("Clips can't be gone through just now.");
      const had = (await namesOut(db, f.project.id)).names, got = await addName(db, f.project.id, given(a, "name", 200));
      if ("problem" in got) return no(got.problem === "none" ? "It needs a name of two letters or more." : `A film can keep ${NAMES_MOST} names out, and this one does already. The person can stop looking for one on its page: ${origin}/p/${f.project.id}/film/names`);
      if (!had.some((n) => n.name === got.name)) await wrote(db, userId, grant, "keep_name_out", `Started looking for a name to keep out of “${f.project.title}”`, f.project.id);
      const now = await filmNow(db, f.project.id, f.plan), out = now.names!, left = namesToLook(now, out).filter((x) => x.names.some((n) => n.name === got.name)).length, rows = nameRows(now).filter((r) => r.hit.name === got.name), mine = namesWritten(shotsNow(now), out.names.filter((n) => n.name === got.name));
      if (left) await askNames(db, (m) => make(m as NamesAsk), userId, f.project.id, now);
      const each = (kind: "said" | "seen", what: string): string => { const rs = rows.filter((r) => r.hit.kind === kind), sure = rs.filter((r) => !r.hit.unsure); return rs.length ? `${what} in ${count(sure.length, "place")}${rs.length > sure.length ? `, and ${rs.length - sure.length} less likely` : ""}:\n${[...sure, ...rs.filter((r) => r.hit.unsure)].slice(0, 40).map((r) => `- Shot ${r.n}, at ${fmt(Math.floor(r.at))}${r.hit.unsure ? ", less likely" : ""}${r.hit.answer === "yes" ? `, ${kind === "said" ? "bleeped" : "covered"}` : r.hit.answer === "no" ? ", left as it is" : ""}`).join("\n")}${rs.length > 40 ? `\n- and ${rs.length - 40} more` : ""}` : ""; };
      return say([
        left ? `${count(left, "clip")} still to go through for “${got.name}”. Call this again in a few minutes.` : rows.length ? `Every clip has been gone through for “${got.name}”.` : `“${got.name}” wasn't found in any clip.`,
        each("said", "Said"), each("seen", "On the screen"),
        mine.length ? `And written by them:\n${mine.slice(0, 20).map((w) => `- Shot ${w.n}: ${w.how === "said" ? "the narrator says it, so the line has to be changed" : "it is in words on the screen"}`).join("\n")}` : "",
        rows.some((r) => !r.hit.answer) ? `The person says yes or no to each here, and nothing is bleeped or covered until they do: ${origin}/p/${f.project.id}/film/names` : "",
        "It can miss one that is shouted over or hard to read, so tell them to listen through before the film goes out.",
      ].filter(Boolean).join("\n\n"));
    },
    async start_collecting(a) {
      const title = given(a, "title", 140).trim();
      if (!title) return no("It needs a name.");
      const p = await createProject(db, { user_id: userId, title, kind: "collection" });
      await wrote(db, userId, grant, "start_collecting", `Started collecting “${title}”`, p.id);
      return say(`Started “${title}” (id ${p.id}). Nothing is in it yet.\n${origin}/p/${p.id}/material`);
    },
    async read_material(a) {
      const p = await getProject(db, given(a, "film_id", 64), userId);
      if (!p) return no(NO_FILM);
      const plan = await getFilmPlan(db, p.id), now = plan ? await filmNow(db, p.id, plan) : null, pieces = (await materialOf(db, p.id)).filter((x) => !x.off_at), jobs = await clipJobs(db, p.id), used = now ? meet(now, pieces, jobs).used : new Set<string>();
      const found = await allFound(db, p.id), where = (r: { section: string; i: number } | null) => { const s = r ? now?.film.sections.find((x) => x.id === r.section) : null; return s ? `for “${s.title}”, shot ${r!.i + 1}: ` : ""; };
      const lines = [
        `“${p.title || "Untitled"}”: ${count(pieces.length, "piece")} of material${found.length ? `, and ${count(found.length, "find")} of Scout's` : ""}. ${plan ? "It has a script: read it with get_film." : "No script yet."}`,
        `${origin}/p/${p.id}/material`,
        ...(pieces.length ? ["", "Collected, newest first:", ...pieces.map((x) => `${pieceSays(x, !!fileOf(x, jobs.get(x.id)))}${used.has(x.id) ? " | In the film already." : ""}`)] : []),
        ...(found.length ? ["", "Found by Scout, newest first, each one's words checked against its source:", ...found.map((x) => `- ${where(x.ref)}${[x.title, x.channel].filter(Boolean).join(", ") || "a clip"}, ${x.url} at ${clockSays(x.startS)}${x.quote ? `. It says: “${x.quote}”` : ""}`)] : []),
      ];
      /* Whole pieces up to what a chat can take, and said plainly when there are more. */
      let out = "", left = 0;
      for (const l of lines) if (out.length + l.length < 60_000) out += `${l}\n`; else left++;
      return say(`${out.trim()}${left ? `\n\n${left} more didn't fit here. They are on the page.` : ""}`);
    },
    async add_material(a) {
      const p = await getProject(db, given(a, "film_id", 64), userId), asked = Array.isArray(a.pieces) ? a.pieces.slice(0, 40) : [];
      if (!p) return no(NO_FILM);
      if (!asked.length) return no("There are no pieces to save.");
      const have = await materialOf(db, p.id), fresh: NewPiece[] = [], twice: string[] = [], wrong: string[] = [];
      asked.forEach((raw, i) => {
        const o = (typeof raw === "object" && raw ? raw : {}) as Record<string, unknown>, t = (k: string, max = 300) => given(o, k, max).trim(), url = t("url", 601), from = clockS(t("from")), to = clockS(t("to")), bad = (why: string) => { wrong.push(`Piece ${i + 1}: ${why}`); };
        if (!isPieceKind(o.kind) || o.kind === "photo") return bad("say what it is: quote, clip, link, figures, note or question.");
        const paged = o.kind === "clip" || o.kind === "link", words = given(o, "words", WORDS_MAX + 1).trim();
        if (url && !fetchable(url)) return bad("its web address can't be used. It has to be a whole one, starting with http.");
        if (paged && !url) return bad("a clip or a link needs its web address.");
        if (!paged && !words) return bad("it has no words.");
        if (words.length > WORDS_MAX) return bad("it is too long for one piece. Split it.");
        if ((t("from") && from === null) || (t("to") && to === null)) return bad("times are written like 2:14.");
        if (to !== null && (from === null || to <= from)) return bad("the part has to end after it starts.");
        const piece: NewPiece = { kind: o.kind, words: paged ? "" : words, who: t("who") || null, note: [t("note", 4000), paged ? words : ""].filter(Boolean).join("\n") || null, url: url || null, title: t("title") || null, from_s: o.kind === "clip" ? from : null, to_s: o.kind === "clip" ? to : null, part_of: t("goes_with", 60) || null };
        /* Against what is kept, put away or not, and against the ones before it in this same call. */
        if (already(piece, have) || already(piece, fresh.map((x) => ({ words: "", url: null, from_s: null, ...x }) as Piece))) twice.push(piece.title ?? piece.url ?? (piece.words ?? "").slice(0, 60));
        else fresh.push(piece);
      });
      if (wrong.length) return no(`Nothing was saved.\n${wrong.join("\n")}`);
      if (!(await addPieces(db, p.id, userId, fresh))) return no(`That is more than one project holds (${PIECES_MAX.toLocaleString("en-US")} pieces). Nothing was saved.`);
      if (fresh.length) await wrote(db, userId, grant, "add_material", `Saved ${count(fresh.length, "piece")} to “${p.title}”`, p.id);
      /* A clip goes on the home downloader's list now, for a person who has it on, so it needn't wait for the page to be opened. */
      const clips = fresh.filter((x) => x.kind === "clip" && isVideoLink(x.url ?? "")).length, user = clips ? await getUserById(db, userId) : null, fetching = !!user && mayFetch(user) && (await fetcherStatus(db, userId)).on;
      if (fetching) await queueClips(db, userId, await materialOf(db, p.id), await clipJobs(db, p.id));
      return say([`Saved ${count(fresh.length, "piece")} to “${p.title}”.`, twice.length ? `Already there, so not saved again: ${twice.join("; ")}.` : "", fetching ? "Their computer will fetch the clips." : "", `${origin}/p/${p.id}/material`].filter(Boolean).join("\n"));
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
        /* What a chat changes on a film is one set for the person to keep or put back, however many calls it takes (src/film-set.ts). */
        const f = CHANGES.has(name) ? await film(args) : null;
        return f ? await inSet(db, f.project.id, () => tools[name](args)) : await tools[name](args);
      } catch (e) {
        /* A script that can't be laid out says why in a sentence, and that sentence is for whoever wrote it. Anything else is ours. */
        if (e instanceof ScriptError) return no(e.message);
        console.error(`[connect] ${name} failed`, e);
        return no("That didn't work, and the fault is Aldershot's. Nothing was changed. Try once more; if it fails again, tell the person.");
      }
    },
  };
}
