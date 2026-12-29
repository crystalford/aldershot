/**
 * EVERYTHING IT CAN DO, ONE THING AT A TIME (decision 115).
 *
 * The owner, 27 Dec 2026: "we should have some sort of manual or something
 * that mcps can read (and users) that go through all this stuff all the
 * capabilities". The Manual (src/ui/pages/manual.ts) says what the product is
 * and how it thinks. This is the other half: each thing it can do, what it is
 * for, and exactly what to write or press.
 *
 * ONE TEXT, READ THREE WAYS. The page at /manual/all, the same as plain text
 * at /manual/all.md, and the `manual` tool a connected chat calls
 * (src/connect-tools.ts). None of them has words of its own, so they can't
 * come to disagree.
 *
 * IT CAN'T FALL BEHIND. What the app already says of itself is read from
 * where it says it: the film's rules, a still's camera moves and a chat's
 * tools. Everything else has an entry here, `covers` names what it is an
 * entry for, and test/guide.test.ts fails when a cue, a way of showing a
 * clip or a way of telling a shot has none. Every example is read by the
 * thing that reads scripts, and has to come out clean.
 */
import { MUSIC_WORDS } from "./film-cues.ts";
import { CAMERA_MOVES, type CameraMove } from "./film-plan.ts";
import { FINISH, FINISHES } from "./film-finish.ts";
import { WIDE_RULES, WIDE_TEXT } from "./film-wide.ts";

export interface Ability {
  id: string;
  name: string;
  /** What it does, in a sentence or two. */
  what: string;
  /** When it is worth using, and when it isn't. */
  when?: string;
  /** What to write in the script, as an example that works. */
  write?: string;
  /** Where to press it. */
  press?: string;
  /** A short loop of it, under /assets/moves. */
  see?: string;
  /** What in the code this is the entry for (test/guide.test.ts). */
  covers?: string[];
}
export interface AbilityGroup { id: string; name: string; line: string; items: Ability[] }

const V = "https://www.youtube.com/watch?v=abcdefghijk", W = "https://www.youtube.com/watch?v=lmnopqrstuv";
const MOVE_SAYS: Record<CameraMove, [string, string]> = {
  in: ["Slow push in", "Closes in on the middle over the whole shot. What a still does when nobody says."],
  left: ["Drift left", "The view slides left."],
  right: ["Drift right", "The view slides right."],
  punch: ["Punch in to a detail", "Holds wide, then moves in on the point you click."],
  still: ["Still", "Nothing moves."],
  parallax: ["Parallax", "The near parts move more than the far ones, so a flat picture has depth."],
  rack: ["Rack focus", "The focus goes from one distance to another. Click what it should end on."],
  read: ["Read it", "For a page or a screenshot: click the lines to read, and everything else is dimmed."],
  reveal: ["Pull back from a detail", "Starts close on the point you click and pulls back to the whole picture."],
  table: ["On a table, lit", "The photo lies on a table under a light and the camera drifts over it. What a real photo does when nobody says."],
};

const WRITE: AbilityGroup = {
  id: "write", name: "Write a film", line: "A film is a script: what you say, and under each line, what is seen. You can paste a whole one, or change it on the Script tab.",
  items: [
    { id: "sections", name: "Sections and lines", what: "A line starting with # names a section. Each paragraph after it is something you say, and becomes a shot as long as it takes to say.", write: "# The first day\n\nHe walked in at nine and nobody looked up." },
    { id: "clip", name: "A clip under a line", what: "Real footage seen while you talk: what is in it, its link, the part to use, whose it is, and on what terms.", when: "Under nearly every line. The person, the place, the page itself.", write: `He walked in at nine and nobody looked up.\n[clip: Him at the door | ${V} | 1:02-1:08 | A channel | needs permission]`, press: "Click the shot, then choose what it shows.", covers: ["cue:clip", "cue:video", "cue:footage", "cue:film", "cue:archive"] },
    { id: "then", name: "Several clips under one line", what: "The line cuts from one clip to the next where its phrases start, so the cuts follow what you're saying.", when: "About one clip for every three to five seconds of talking, and no more than eight.", write: `He tried the door, and then the window, and then he sat down on the step.\n[clip: The door | ${V} | 0:10-0:14 | A | free]\n[then: The step | ${W} | 0:40-0:44 | B | free]`, covers: ["cue:then"] },
    { id: "photo", name: "A photo, a page or a post", what: "A still, lit and filmed like something lying on a table, or with the lines you choose picked out and the rest dimmed.", write: "She kept the letter for forty years.\n[photo: The letter, folded | https://example.org/letter.jpg | A museum | public domain]", press: "Click the shot and upload a photo. Its camera moves are on the same page.", covers: ["cue:photo", "cue:picture", "cue:image"] },
    { id: "post", name: "A post on X", what: "Give its address and it comes up as it was written: who, what and the day are read from the post itself, so nobody can get it wrong. One that has been taken down says so.", when: "When you talk about something somebody posted.", write: "That night she wrote one more thing.\n[post: https://x.com/name/status/123456789]", covers: ["cue:post", "cue:tweet"] },
    { id: "draw", name: "A map, a chart or a diagram", what: "Drawn in code from what you describe, and animated.", when: "For numbers, places and dates. Show a real thing when there is one.", write: "It went from forty people to four thousand in a year.\n[draw: A line rising from 40 in 1990 to 4,000 in 1991]", covers: ["cue:draw", "cue:drawing", "cue:diagram", "cue:map", "cue:chart", "cue:animation"] },
    { id: "title", name: "A title card", what: "Words on the screen with nobody talking. What comes after the slash is set smaller, under the title.", write: "[title: 29 October 2026 / Six days earlier | 3 seconds]", covers: ["cue:title", "cue:card", "cue:text"] },
    { id: "me", name: "You on camera", what: "Keeps a place for you to say the line to camera. Record it in the browser or upload it.", write: "I was there that morning.\n[me: At my desk]", covers: ["cue:me", "cue:camera"] },
    { id: "quiet", name: "A shot with nothing said", what: "A clip or an empty moment, for as long as you say.", when: "To let something land.", write: `[quiet: The empty street | ${V} | 0:05-0:09 | A | free | 4 seconds]`, covers: ["cue:quiet", "cue:silence", "cue:pause", "cue:music"] },
  ],
};

const CLIPS: AbilityGroup = {
  id: "clips", name: "Work on a clip", line: "Each of these is a few words added to a clip's own line, or a button on the shot's page.",
  items: [
    { id: "own-sound", name: "Hear what they say", what: "The clip plays with its own sound. Put their words in quotation marks above it and the cut lands on their first word and their last, whatever times you gave. To have your own times instead, add “exact”.", write: `"I have never once been wrong about this."\n[clip: Him at the desk | ${V} | 0:48-0:53 | A channel | needs permission | own sound]\n\n"You weirdo losers."\n[clip: Him at the desk | ${V} | 1:18.2-1:21.6 | A channel | needs permission | own sound | exact]`, press: "The shot's page: Use its own sound.", covers: ["look:stop", "look:exact"] },
    { id: "crop", name: "Crop it", what: "Keeps one part of the picture: left, top, right and bottom, in hundredths of the frame.", when: "To lose somebody's logo, or a face in the corner.", write: `He said it again.\n[clip: Him | ${V} | 0:10-0:14 | A | free | crop 0 10 70 90]` },
    { id: "slow", name: "Slow it down", what: "Runs a quiet clip at part of its speed, in hundredths.", write: `Nobody stopped him.\n[clip: The door closing | ${V} | 0:10-0:13 | A | free | slow 60]`, covers: ["look:rate"] },
    { id: "corner", name: "A year or a place in the corner", what: "A few words in the corner while the clip is on.", write: `It started here.\n[clip: The old shop | ${V} | 0:10-0:14 | A | free | corner 2013]`, covers: ["look:corner"] },
    { id: "place", name: "Put it in one part of a black screen", what: "The clip sits where you say and the rest is black.", write: `Look at his face when she says it.\n[clip: Him listening | ${V} | 0:10-0:14 | A | free | on black 60 20 95 80]`, covers: ["look:place"] },
    { id: "cover", name: "Cover names", what: "A plain grey bar over part of the screen, for the names in a chat. With “follow” it goes where what is under it goes: a name on a shirt, a number plate. If that is lost sight of, the bar stays where it last was.", write: `The chat turned on him.\n[clip: The stream | ${V} | 0:10-0:14 | A | free | cover 0 50 20 100]\n\nHis name was on it.\n[clip: The badge | ${V} | 0:20-0:24 | A | free | cover 40 30 55 42 | follow]`, covers: ["look:cover", "look:follow"] },
    { id: "bleep", name: "Bleep a word", what: "A tone over a word in a clip that is heard, from when it starts to when it ends in the video.", write: `"Get out of my shop."\n[clip: The owner | ${V} | 20:44-20:47 | A | free | own sound | bleep 20:45.2-20:45.7]`, covers: ["look:bleep"] },
    { id: "names", name: "Keep a name out", what: "Give a name once. Every clip in the film is listened to and looked at for it, on our own machine, and each place it is said or on the screen is listed with a way to hear or see it. You say yes or no to each. A yes puts a tone over it, or a grey bar for as long as it is there, and it stays with that part of the clip wherever the clip goes. In captions the name is written as [name].", when: "For somebody who isn't who the film is about. It can miss one that is shouted over or hard to read, so listen through before the film goes out.", press: "Rules, under Room to breathe: Keep a name out of the film. Or say “bleep the name Janice” under the film." },
  ],
};

const MOVES: AbilityGroup = {
  id: "moves", name: "Editing moves", line: "Use each one because the words call for it. The same effect every few seconds is what makes an edit look automatic.",
  items: [
    { id: "face-lock", name: "Face Lock", what: "When you cut from one person's face to another, the new face normally lands somewhere else on the screen and your eye has to go and find it. Face Lock moves and sizes each clip so everybody's eyes land in the same place and stay there, across every cut.", when: "For a run of faces: the same person over ten years, or a lot of people one after another. The face has to be clear and fairly large. A clip that can't be matched plays as it was shot, and its page says why.", write: `He said it every year for ten years.\n[clip: Him in 2016 | ${V} | 0:10-0:14 | A | free]\n[then: Him in 2020 | ${W} | 0:30-0:34 | A | free]\n[face lock]`, press: "The shot's page: Lock their face.", see: "face-lock", covers: ["look:face", "bare:face lock"] },
    { id: "best-face", name: "Best face", what: "A clip that is on for a moment is only as good as the frame it lands on, and plenty land on a blink. This looks through the video round the time you gave and starts the clip where they face the camera with their eyes open. On the shot's page you see the frame each clip starts on, and can have the next best of any one.", when: "For faces that go by quickly: one person over the years, or a lot of people one after another. Put Face Lock on them too. Only on clips nobody is heard in.", write: `He said it every year for ten years.\n[clip: Him in 2016 | ${V} | 0:10-0:11 | A | free]\n[then: Him in 2020 | ${W} | 0:30-0:31 | A | free | best face 2]\n[best face]\n[face lock]`, press: "The shot's page: Find the best of their face.", see: "best-face", covers: ["look:best", "bare:best face"] },
    { id: "beside", name: "Side by side", see: "beside", what: "The clips under a line are all on at once, for the whole of it: two or three in a row, and up to eight as a wall. With Face Lock as well, everybody’s eyes are level.", when: "When the line is a comparison: then and now, what he said and what he did, the same thing said in eight places.", write: `He looks at the camera the same way he did ten years ago.\n[clip: Him in 2016 | ${V} | 0:10-0:16 | A | free | corner 2016]\n[then: Him in 2026 | ${W} | 0:30-0:36 | A | free | corner 2026]\n[side by side]\n[face lock]`, press: "On a line with several clips, the shot’s page: Put them side by side.", covers: ["look:beside", "bare:side by side"] },
    { id: "freeze", name: "Freeze", what: "The clip before it stops on its last frame, the colour drains out, and it moves in slowly while you talk. The next clip brings them back.", when: "To stop somebody and say something about what they just said.", write: `"Nobody has said one word to me in here."\n[clip: Him in the shop | ${V} | 0:03-0:07 | A | free | own sound]\n\nThree people had, and he walked away from every one of them.\n[freeze]`, press: "The shot's page: Freeze it.", see: "freeze", covers: ["look:freeze", "bare:freeze"] },
    { id: "cut-in", name: "Cut-in", see: "cut-in", what: "A line out of a film or a show answers what you just said. It comes in on your last word with its own sound and the music out, and cuts straight back to you. The app finds their first and last word, so there is no gap either side.", when: "For a joke, or to say what you think of something without saying it. It has to answer the line before it: finish your sentence, disagree with you, or say what everybody is thinking. One to three seconds, a line people know or one that needs no explaining, and no more than one or two a minute. YouTube can still claim a clip that short, so keep it brief and keep talking about something.", write: `He told the whole chat he has never been wrong about anything.\n[clip: Him at the desk | ${V} | 0:48-0:53 | A channel | needs permission]\n[cut in: "I'll allow it." | ${W} | 0:03-0:04.5 | A sitcom | needs permission]\n\nAnyway, here is the list.`, press: "On a clip that is heard, the shot's page: Make it a cut-in. A connected chat can find a line and its time with find_line.", covers: ["cue:cut in", "look:cutin"] },
    { id: "on-screen", name: "Words over their clip", what: "A few words of yours come up on the screen while somebody else is talking, on the word you say, and stay until the shot ends or the next ones come. Low in the middle, in one plain style, and readable with the sound off.", when: "To correct what they are saying as they say it, or to say what it means. Short: nobody reads twelve words over somebody talking. Only what the film can back up.", write: `"I have never missed a vote on this."\n[clip: Him at the desk | ${V} | 0:48-0:53 | A channel | needs permission | own sound]\n[on screen: He missed eleven. | on "never"]`, press: "The shot's page, under Over the picture.", covers: ["cue:on screen"] },
    { id: "behind", name: "Words behind them", see: "behind", what: "A few words, large, with the person in the clip standing in front of them, the way a title does in a film. The app finds where they are in every frame, and puts the words where they are partly hidden and can still be read. Where there is no such place, the words go over the picture as usual, and the shot's page says why.", when: "For a title, a date or a verdict. One to four words, over one clip with room round the person. Once or twice in a film.", write: `He was never late again.\n[clip: Him at the desk | ${V} | 0:10-0:14 | A | free]\n[on screen: Eleven years | behind them]`, press: "The shot's page, under Over the picture: Put it behind them.", covers: ["cue:on screen"] },
    { id: "in-colour", name: "Only them in colour", see: "in-colour", what: "The person in the clip stays in colour, and everything round them goes grey.", when: "To pick one person out, once or twice in a film. It does nothing in footage that is already black and white.", write: `She was the only one who said no.\n[clip: Her in the meeting | ${V} | 0:10-0:14 | A | free]\n[them in colour]`, press: "The shot's page, under Over the picture: Keep only them in colour.", covers: ["bare:them in colour", "bare:them in color"] },
    { id: "outline", name: "A line round them", see: "outline", what: "A line is drawn round the person in the clip, from the ground up, and moves as they do. The rest of the picture is taken down a little.", when: "To say “this is who I mean” with more weight than a ring. Once or twice in a film.", write: `She had an answer for all of it.\n[clip: Her in the hall | ${V} | 0:10-0:14 | A | free]\n[outline: them | on "answer"]`, press: "The shot's page, under Over the picture: Pick them out.", covers: ["cue:outline"] },
    { id: "lift", name: "Lifted off the picture", see: "lift", what: "The person comes forward a little with a shadow behind them, and everything else goes dark and soft.", when: "When the line turns to one person in a busy picture. Once or twice in a film.", write: `One of them had known the whole time.\n[clip: The meeting | ${V} | 0:10-0:14 | A | free]\n[lift: them | on "known"]`, press: "The shot's page, under Over the picture: Pick them out.", covers: ["cue:lift"] },
    { id: "label", name: "A name on them", see: "label", what: "A dot on somebody, a thin line out from it, and who they are written on the line. It goes where they go. After a slash, a few smaller words go under the name. It works on a place in the picture too.", when: "The first time somebody is on the screen, or to say which one of them you mean.", write: `It was the woman next door who told them.\n[clip: Her in the hall | ${V} | 0:10-0:14 | A | free]\n[label: the face | "Her neighbour / said she saw nothing" | on "woman"]`, press: "The shot's page, under Over the picture: Point at something, then Name them.", covers: ["cue:label"] },
    { id: "wall", name: "A wall that fills up", see: "wall", what: "Clips that are side by side, each arriving in its place on the word you say. The first is there from the start.", when: "When the line is a list, and the point is how long the list is.", write: `They tried the door, and then the window, and then the roof.\n[clip: The door | ${V} | 0:10-0:14 | A | free]\n[then: The window | ${W} | 0:40-0:44 | B | free | on "the window"]\n[then: The roof | ${V} | 0:50-0:54 | A | free | on "the roof"]\n[side by side]`, press: "Written in the script, or from a connected chat.", covers: [] },
    { id: "swing", name: "Swing", see: "swing", what: "Two clips, one on the left and then the other on the right, back and forth, faster each time. Never more than three changes a second.", when: "For two things that answer each other, or can't both be true. Once in a film.", write: `He said one thing at home and another at work.\n[clip: Him at home | ${V} | 0:10-0:16 | A | free]\n[then: Him at work | ${W} | 0:40-0:46 | B | free]\n[swing]`, press: "On a line with two clips, the shot's page: Swing between them.", covers: ["bare:swing", "look:swing"] },
    { id: "point", name: "Ring or arrow", see: "point", what: "A ring round something in a clip, or an arrow to it, with a few words beside it. It goes where that goes: round a face, or on anything else you point at. When the thing goes out of sight, so does the ring. “stays” keeps it on one place of the screen, and “after 3 seconds” brings it up then when there is no word to.", when: "When a viewer would miss the thing you are talking about. One or two in a film.", write: `He was standing right behind her.\n[clip: The party | ${V} | 0:10-0:14 | A | free]\n[circle: 70 40 14 | "Him, that night" | on "behind"]\n\nLook at him when she says it.\n[clip: Him listening | ${V} | 0:20-0:24 | A | free]\n[arrow: the face]`, press: "The shot's page, under Over the picture: press the picture where it goes.", covers: ["cue:circle", "cue:arrow"] },
    { id: "closer", name: "Closer on a word", see: "closer", what: "The picture jumps in, all at once, on the word you name, and stays there until the next cut.", when: "On the one word that matters. Once in half a minute at the most: a jump every few seconds is how an automatic edit looks.", write: `"I have never missed a vote on this."\n[clip: Him at the desk | ${V} | 0:48-0:53 | A channel | needs permission | own sound]\n[closer: "never"]`, press: "The shot's page, under Over the picture.", covers: ["cue:closer"] },
    { id: "hold", name: "Hold on them", what: "Somebody finishes, and the picture stays on them: nothing said, the music out. A second and a half, or as long as you say with “hold 2” on the clip. “hold 2” on a clip under a line of yours keeps the picture on after you finish.", when: "After something so bad it needs no answer. It stops working the second time.", write: `"Everybody loves me in there."\n[clip: Him in the shop | ${V} | 0:03-0:07 | A | free | own sound]\n[hold]`, press: "On a clip that is heard, the shot's page: Hold on them.", covers: ["bare:hold", "look:linger"] },
    { id: "run-back", name: "Run it back", see: "run-back", what: "The picture runs backwards for half a second and somebody says it again, closer in, with the words on the screen. All of it, or the words you name.", when: "When what they said went by too fast, or can't be believed.", write: `"I got fifty dollars off and everybody in there knew my name."\n[clip: Him in the car | ${V} | 0:03-0:09 | A | free | own sound]\n\n[run it back: "everybody in there knew my name"]`, press: "On a clip that is heard, the shot's page: Run it back.", covers: ["bare:run it back", "look:again"] },
    { id: "cold-open", name: "Cold open", what: "The film starts inside its strongest moment: somebody in it says the words you choose, with no music and no introduction, and then the title comes up. The clip and the title are written in for you.", when: "When one line would make somebody stay to find out. Five to twenty seconds, and the film has to come back to it.", write: `[cold open: "everybody in there knew my name"]\n\n# The shop\n\n"I got fifty dollars off and everybody in there knew my name."\n[clip: Him in the car | ${V} | 0:03-0:09 | A | free | own sound]`, press: "On a clip that is heard, the shot's page: Open the film on it." },
    { id: "stutter", name: "Stutter", see: "stutter", what: "A clip catches as it starts: its first quarter second plays three times, then it goes on. For a clip nobody is heard in.", when: "On one hard moment, once or twice in a film.", write: `He dropped it.\n[clip: The cup falling | ${V} | 0:10-0:14 | A | free]\n[stutter]`, press: "The shot's page, under Over the picture: Make it catch as it starts.", covers: ["bare:stutter"] },
    { id: "running-count", name: "Running count", what: "A number in the corner through the whole film, with a few words saying what it counts. It starts at 0 and goes up on the shots you choose, on a word if you say one, and it is added up for you wherever the shots are moved to.", when: "Something the film shows happening again and again: how many times a story changed, how many people left.", write: `[running count: Times his story changes]\n\n"I was never there."\n[clip: Him at the desk | ${V} | 0:48-0:53 | A channel | needs permission | own sound]\n[count up: on "never"]`, press: "Rules, then A running count. Each shot’s page has The count goes up here, under Over the picture.", covers: ["bare:count up"] },
    { id: "light-sweep", name: "Light sweep", see: "light-sweep", what: "A band of light goes across the cut into a shot, and hides it.", when: "For one big change of place or time. A plain cut is nearly always better.", write: `And then it was spring.\n[clip: The street in spring | ${V} | 0:10-0:14 | A | free]\n[light sweep]`, press: "The shot's page, under Over the picture: Light across the cut.", covers: ["bare:light sweep"] },
    { id: "montage", name: "Montage", what: "One shot that cuts through its pictures and clips, each for the same time, or on the beat of your music. It can glitch, count or beep as it goes.", when: "When there are several of something and the point is how many.", write: `They opened eleven of them that year.\n[clip: The first one | ${V} | 0:10-0:12 | A | free]\n[then: The second | ${W} | 0:40-0:42 | B | free]\n[then: The third | ${V} | 0:50-0:52 | A | free]\n[montage: on the music]`, press: "The shot's page, under how it's told: Montage on a beat.", covers: ["device:montage", "bare:montage"] },
    { id: "edges", name: "Pull the edges by hand", what: "On the timeline, press a shot and pull. Its end: how long it is on, or which word somebody stops on, or how long the picture stays after they finish. Its start: where in the clip it comes in. The joins between clips under a line: which word each is cut to on. The clip itself slides, to show another part of it. The player shows the frame you are on, and Undo is beside the strip.", when: "When it is nearly right and you can see by how much it isn't. Plus and minus show the strip closer, until you can read the words.", press: "The timeline. With the keyboard: the arrow keys on a handle, a second at a time with Shift, and Ctrl or Cmd with Z to undo." },
    { id: "on-word", name: "Cut on a word", what: "Several clips under one line change where its phrases start. Any of them can change on a word you choose instead.", when: "When the clip shows the thing the word is: cut to the window on “window”.", write: `He tried the door, and then the window, and then he sat down on the step.\n[clip: The door | ${V} | 0:10-0:14 | A | free]\n[then: The window | ${W} | 0:40-0:44 | B | free | on "the window"]`, press: "On the timeline, press the line and drag the join between two of its clips.", covers: ["look:on"] },
    { id: "ramp", name: "Speed ramp", what: "Races through a long stretch of time on a clock, then slows to normal on the moment that matters.", when: "“Five months later”, when the five months are the point.", write: "Five months later, somebody finally asked.\n[speed ramp: five months | from 2023-11-14]", press: "The shot's page, under how it's told: Speed ramp.", covers: ["device:ramp"] },
    { id: "words", name: "Words that move", what: "The line you're saying, large over the picture, each word lighting up as it is said.", when: "For the one line a viewer should leave with. It reads with the sound off.", write: "Nobody had checked.\n[words that move]", press: "The shot's page, under how it's told: Words that move.", covers: ["device:kinetic", "bare:words that move"] },
    { id: "plain", name: "Plain", what: "The picture plays and you talk over it.", when: "Most shots.", covers: ["device:held"] },
    { id: "supercut", name: "Every time they said it", what: "Finds every time a word or a phrase is said in a set of videos, with the time of each, to cut them together.", press: "Ask a connected chat: it uses find_words.", covers: [] },
    { id: "by-year", name: "What they said, by year", what: "Give a subject, and everything said about it in the videos you’ve collected is laid out by the day each video went up, with the clip. It can look by meaning as well, on your own Claude key, and mark the parts that don’t seem to agree.", when: "A film about somebody whose story changes.", press: "Material, then What they said about something. Or ask a connected chat: it uses what_they_said.", covers: [] },
  ],
};

const STILLS: AbilityGroup = {
  id: "stills", name: "Move a camera over a still", line: "Chosen on the shot's page, for a photo or a drawn or generated picture.",
  items: CAMERA_MOVES.map((m) => ({ id: `camera-${m}`, name: MOVE_SAYS[m][0], what: MOVE_SAYS[m][1], covers: [`camera:${m}`] })),
};

const SOUND: AbilityGroup = {
  id: "sound", name: "Voice, sound and music", line: "Your voice sets the timing. Everything else makes room for it.",
  items: [
    { id: "record", name: "Record your lines", what: "One line at a time in the browser, with the line before and after on screen. The pictures then follow your reading. Every take is kept.", press: "Record on any line, or Record the whole script." },
    { id: "music-line", name: "Say what the music does", what: "Up, down or out under one line.", write: `And then it all stopped.\n[${MUSIC_WORDS.none}]\n\nFor a while, anyway.\n[${MUSIC_WORDS.up}]`, press: "The shot's page: Music.", covers: ["music:up", "music:down", "music:none"] },
    { id: "sound-out", name: "Stops dead", what: "Everything playing stops at once on the last word before a line. There is nothing at all for just under a second, and the line is said into that.", when: "Before the one line the film is for. Once: the second time it is a habit.", write: `He told them he had never met her.\n\nThey were married for six years.\n[${MUSIC_WORDS.out}]`, press: "The shot's page: Music, Stops dead before this shot.", covers: ["music:out"] },
    { id: "hold-music", name: "Hold music", what: "A cheerful telephone tune from this line to the end of the section, or until the music comes back.", when: "For a joke about waiting.", write: `He stood in the queue for an hour.\n[${MUSIC_WORDS.hold}]\n\nThen he was at the front.\n[${MUSIC_WORDS.film}]`, covers: ["music:hold", "music:film"] },
    { id: "own-track", name: "Your own music", what: "Upload a track and it plays under the whole film, dropping under your voice. A montage can cut on its beat.", press: "The film's Rules tab: Music." },
  ],
};

/** Lines people know, by what they answer (docs/handoff/24-MOVES.md): somewhere to start, each to be found and heard before it is used (src/find-line.ts). */
const said = (...xs: Array<[string, string]>): string => xs.map(([line, from]) => `“${line}” (${from})`).join(". ") + ".";
const LINES: AbilityGroup = {
  id: "lines", name: "Lines to cut in, by what they answer", line: "Somewhere to start for a cut-in. A line works when it is what the viewer was about to say, so pick by what it answers and not by how funny it is. Ask a connected chat to find one: it looks for the words and brings back the link and the time. The ones nobody else uses are better than these.",
  items: [
    { id: "line-untrue", name: "That isn’t true", what: said(["I don’t believe you.", "Anchorman, 2004"], ["That’s not how any of this works.", "an Esurance advert, 2014"], ["You keep using that word.", "The Princess Bride, 1987"]) },
    { id: "line-no", name: "Please, no", what: said(["No, God, please, no!", "The Office, US"], ["Why are you the way that you are?", "The Office, US"]) },
    { id: "line-plan", name: "What a terrible plan", what: said(["That’s a bold strategy, Cotton.", "Dodgeball, 2004"], ["It’s a trap!", "Return of the Jedi, 1983"], ["I’ve made a huge mistake.", "Arrested Development"]) },
    { id: "line-hand", name: "That got out of hand", what: said(["That escalated quickly.", "Anchorman, 2004"], ["Well, there it is.", "Jurassic Park, 1993"]) },
    { id: "line-shock", name: "Nobody is surprised", what: said(["I’m shocked, shocked", "Casablanca, 1942"], ["See, nobody cares.", "Jurassic Park, 1993"]) },
    { id: "line-proud", name: "Somebody thinks a lot of himself", what: said(["I’m kind of a big deal.", "Anchorman, 2004"], ["Are you not entertained?", "Gladiator, 2000"]) },
    { id: "line-truth", name: "They won’t answer the question", what: said(["You can’t handle the truth!", "A Few Good Men, 1992"], ["What we’ve got here is failure to communicate.", "Cool Hand Luke, 1967"]) },
    { id: "line-hope", name: "There is still a little hope", what: said(["So you’re telling me there’s a chance.", "Dumb and Dumber, 1994"], ["Shut up and take my money!", "Futurama"]) },
  ],
};

const RULES: AbilityGroup = {
  id: "rules", name: "Rules for the whole film", line: "Switched on the film's Rules tab, or by asking in the conversation (“captions on”). Each one can be turned off again.",
  items: [{ id: "finish", name: "The finish", see: "finish", what: `One look over the whole film: its light, its colour, its glow and its grain. Six to choose from. ${FINISHES.map((k) => `${FINISH[k].name}: ${FINISH[k].says}`).join(" ")}`, when: "When the footage is from ten places and should look like one film.", write: "[finish: cold]\n\nIt was the last day anybody saw him.", press: "Rules, under the house look. Or ask in the conversation: “make the film black and white”.", covers: [] }, ...WIDE_RULES.map((r) => ({ id: `rule-${r}`, name: WIDE_TEXT[r].name, what: WIDE_TEXT[r].line, ...(r === "match" ? { write: "[match the clips]\n\nEverybody who worked there says the same thing." } : r === "loop" ? { write: "[loop the film]\n\nIt starts where it ends." } : {}), covers: [`wide:${r}`] }))],
};

const FIND: AbilityGroup = {
  id: "find", name: "Find things and keep them", line: "Before there is a script, and while there is one.",
  items: [
    { id: "note", name: "A note on a shot", what: "Something you want to remember about a shot. It shows on the shot's page, under it in the storyboard, and in the script a chat reads. It is never on the film.", write: "The meeting was on the fourth.\n[note: Is it the fourth? Check the minutes.]", press: "The shot's page: A note to yourself.", covers: ["cue:note"] },
    { id: "take-out", name: "Take a shot out", what: "The shot leaves the film and nothing else moves. Its clip and its recording are kept, and one press puts it back.", press: "The shot's page, at the bottom.", covers: [] },
    { id: "collect", name: "Collect", what: "A project can be clips, quotes, figures, links, notes and questions kept in no order, before there is a script. A connected chat can add to it and read it.", press: "The projects page: Start collecting." },
    { id: "scout", name: "Scout", what: "Looks for what a line needs: the proof behind a claim, the original a clip came from, the other side. He links what he finds, says why it fits, and says so when he finds nothing.", press: "The shot's page, or ask for it in the conversation.", when: "Write the cue with no link and he can look for it." },
    { id: "shelf", name: "Your shelf", what: "Keeps a shot’s clips, and what you did with them, under a name: a line you like to cut to, a run of matched faces, a clip cropped just so. Use it in any film. A run of faces kept from one film stretches to fit the line you put it under in the next.", when: "The second time you go looking for the same clip.", write: "[kept: I’ll allow it]", press: "The shot’s page: Keep it. What you’ve kept is at the top of Footage, and on every shot’s page." },
    { id: "clip-dates", name: "Whose a clip is, and when it was put up", what: "Each clip your computer fetches brings the name of its channel and the day it was uploaded, from the video's own page. A clip the script credits to nobody is credited to its channel. One switch puts the channel and the date on every clip's credit.", when: "When it matters when something was said: somebody's words over ten years, or a claim and what came after it.", write: "[clip dates]\n\nHe said it for the first time in the spring.", press: "Rules: Say the channel and the day each clip was put up. Or say “show the upload dates” under the film." },
    { id: "libraries", name: "Free libraries", what: "Photos and footage from NASA, Wikimedia Commons, the Internet Archive and Pixabay, searched from the shot and credited for you.", press: "The shot's page." },
    { id: "old-films", name: "Old films, shot by shot", what: "Goes through a whole film from the Internet Archive, finds each shot in it, and says which would hold up on a screen.", press: "The shot's page: Find its shots, on an Archive film." },
    { id: "ask", name: "Ask your footage", what: "Ask what you said about something and get the lines themselves, timed, to jump to or use.", press: "The conversation, or Footage." },
  ],
};

const OUT: AbilityGroup = {
  id: "out", name: "Finish it", line: "The film plays from the first minute. These are for when it leaves.",
  items: [
    { id: "check", name: "The check before it goes out", what: "What is still empty, which lines aren't in your voice, claims with nothing behind them, a clip on too long, the same moment used twice. Each with the shot it is about.", press: "Export." },
    { id: "sound-check", name: "Check it first", what: "A small copy of the film is made and measured before you export it: where there is nothing to hear, where somebody is cut off while they are still talking, where music covers a voice, and where the picture changes inside a clip, which means somebody had edited it before you got it. Each with the shot it is in. It measures loudness and changes of picture, and doesn't listen to the words. A quiet you asked for isn't counted. It takes about half as long as the film.", when: "When the cutting is done, before the video file.", press: "Export: Check it. A connected chat uses check_film, and sees each shot as it will come out too." },
    { id: "video", name: "The video file", what: "The film as it plays, at 1080p, however long it is. A film over ten minutes is made a section at a time: each one is kept, so exporting it again after a change only makes the sections that changed. You can close the page while it works.", press: "Export." },
    { id: "one-section", name: "One section by itself", what: "Export or check one section without the rest of the film. In a film over ten minutes it is used again when you export all of it.", press: "Export, under One section at a time." },
    { id: "youtube", name: "The description for YouTube", what: "The chapter list and every source in the order it appears, with whose each is and the day it went up, ready to paste under the video.", press: "Export, then For the description on YouTube. Or ask a connected chat: it uses youtube_description." },
    { id: "package", name: "The package", what: "A timeline Premiere and Resolve open, captions, credits, and what backs each claim.", press: "Export." },
    { id: "say-it", name: "Say the edit", what: "Type it in the box under the film, or press Speak: “freeze him there”, “run back what he said”, “go closer on “never””, “put them side by side”, “cut the bit about the door”, “tighten the middle”. It is done, and it plays back to you with an Undo. The line under the box says which shot “him” and “this” are: the one the player is on. “Undo that” takes the last one back.", when: "For nearly everything. Short, plain ones are read by rule and cost nothing; a looser one is read by Claude on your key, for a few cents.", press: "The box under the film." },
    { id: "editor", name: "Have an editor go over it", what: "Say “Go over the whole film like an editor” under the film. It reads the script and the times, and makes up to eight changes: somebody held on, a line run back, a stretch that repeats taken out, an effect that has been used too much taken off. It doesn't change your words. Each change plays back with the reason for it, and any of them can be undone.", when: "When the film is all there and you have stopped seeing it. It runs on your own Claude key and costs a few cents.", press: "The suggestion over the box under the film, once every shot has its picture." },
    { id: "rhythm", name: "Cut it like another video", what: "Give it a video whose rhythm you like. It measures how long each picture stays and how much quiet is left after somebody speaks, draws the first minute of theirs over yours, and says what it would change. Press it and yours is cut that way: less or more room after each line, long lines jump in on a word, quiet shots are brought down. Shots that need something new to cut to are listed.", when: "When yours feels slow, or rushed, and you know one that doesn't.", press: "Rules, under Room to breathe. Or say “cut it like this one” and paste the link." },
    { id: "room", name: "How much room after a line", what: "Tight, usual or loose: how long the picture stays after each line. Where somebody is held on, they are held as long as before.", when: "Tight for something quick and argued. Loose for something that should sink in.", write: "[room after lines: tight]\n\nThe lift stops at every floor and nobody gets in.", press: "Rules, under Room to breathe. Or say “less room after each line”." },
    { id: "watch", name: "Watch what was changed", what: "When you ask for a change under the film, or a connected chat changes it, each thing that was done plays on the film in front of you: which shot, what it was, what it is. Undo any one of them and the rest stays, or put it all back. More changes while it is open play on the end.", press: "It opens by itself with the film open. The tick under it stops that, and then the line at the foot of the page has Watch it.", covers: [] },
    { id: "back", name: "Put it back", what: "The script before the last change is kept, with everything that was on it. So is every take, and every clip a shot has had.", press: "Script: Put the last one back." },
  ],
};

export const GUIDE: readonly AbilityGroup[] = [WRITE, CLIPS, MOVES, STILLS, SOUND, LINES, RULES, FIND, OUT];

const md = (a: Ability): string => [`### ${a.name}`, a.what, a.when ?? "", a.press ? `In the app: ${a.press}` : "", a.write ? `In a script:\n\n${a.write.split("\n").map((l) => (l ? `    ${l}` : "")).join("\n")}` : ""].filter(Boolean).join("\n\n");

/** The whole of it as plain text, for a chat or anything else that reads. `tools` is what a connected chat can call, from where that is kept. */
export function guideText(tools: ReadonlyArray<{ name: string; description: string }> = []): string {
  return [
    "# Everything Aldershot can do",
    "Aldershot turns a script into a film: each paragraph is a shot, timed by how long it takes to say, with what is seen on it. In a script, what is seen goes in square brackets under the words it goes with. The links in the examples are made up.",
    ...GUIDE.map((g) => [`## ${g.name}`, g.line, ...g.items.map(md)].join("\n\n")),
    ...(tools.length ? [["## From a connected chat", "Connect Claude or another chat in Settings and it can do these. It can't delete, export, record, or run anything that costs money.", tools.map((t) => `- **${t.name}**: ${t.description}`).join("\n")].join("\n\n")] : []),
  ].join("\n\n");
}

const flat = (t: string): string => t.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
/** What a chat asked to read about: a group's name, a thing's name, or a word in either. Nothing asked for is the list of names. */
export function guideFor(topic: string): string {
  const q = flat(topic);
  if (!q) return ["Everything Aldershot can do. Ask for any of these by name to read about it, or for “all”.", ...GUIDE.map((g) => `${g.name}: ${g.items.map((a) => a.name).join(", ")}.`)].join("\n\n");
  if (q === "all" || q === "everything") return guideText();
  const group = GUIDE.find((g) => flat(g.name) === q || g.id === q);
  if (group) return [`## ${group.name}`, group.line, ...group.items.map(md)].join("\n\n");
  const all = GUIDE.flatMap((g) => g.items), named = all.filter((a) => flat(a.name).includes(q) || q.includes(flat(a.name)) || a.id.replace(/-/g, " ") === q);
  const words = q.split(" ").filter((w) => w.length > 2), some = named.length ? named : all.filter((a) => words.length > 0 && words.every((w) => flat(`${a.name} ${a.what} ${a.when ?? ""}`).includes(w)));
  return some.length ? some.slice(0, 12).map(md).join("\n\n") : `Nothing here is called “${topic.trim().slice(0, 80)}”, which most likely means Aldershot can't do it yet.\n\n${guideFor("")}`;
}
