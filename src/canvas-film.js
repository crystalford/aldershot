/**
 * THE CANVAS'S SAMPLE FILM, AS DATA — design/canvas/Studio.dc.html's SEQ,
 * ACTS, DRAWN and CLAIMS, copied out of the page's script word for word so
 * the server can lay out the film the room opens with (src/film-store.ts,
 * sampleFilmPlan). The page keeps them inside its own script, which the
 * Worker cannot import.
 *
 * test/canvas-film.test.ts reads the page and holds this file to it, entry
 * for entry: when the canvas changes its film, that test fails until this
 * file is copied out again. Nothing here is edited by hand.
 *
 * The rows: [seconds, picture kind, what it is, picture status, sound mode,
 * the words, sound status]. `claims` are rows of CLAIMS by number.
 */
/* eslint-disable */
// prettier-ignore
export const SEQ = [
  // ── ACT 1 · THE LINE ──
  { id: "s1", act: 0, title: "Cold open: the numbers", qk: "raises", q: "What is this picture, and why is it made of numbers?", claims: [10], rows: [
    [20, "found", "Mariner 4’s numbers colouring themselves in, strip by strip", "found", "breathe", "No voice. Just the picture arriving.", ""] ] },
  { id: "s2", act: 0, title: "“Never been through the real course”", qk: "raises", q: "What did McLuhan mean?", claims: [1], rows: [
    [25, "archive", "McLuhan, on camera — your clip", "have", "sync", "McLuhan: “18th-century types… never been through the real course… cheap science fiction”", "have"],
    [5, "hold", "Hold on his face, then black", "have", "silence", "Nothing. Let it sit.", ""],
    [30, "you", "You, on camera", "have", "vo", "He said it like a throwaway. The first time I heard it, I heard “never been there.” That isn’t what he meant.", "rec"] ] },
  { id: "s3", act: 0, title: "What he meant", qk: "answers", q: "NASA lived in Newton’s space; the world had moved into electric space.", claims: [2, 3], rows: [
    [20, "card", "His 1977 letter, typed out line by line", "have", "vo", "In a letter in 1977 he spelled it out. NASA, he wrote, lives in the old visual space of Newton — purely rear-view mirror.", "rec"],
    [30, "sketch", "A straight road with destinations dissolving into a field of signals", "have", "vo", "NASA thought of space as a road with places on it. He thought the electric age had turned space into something else: information, all around us, arriving.", "draft"],
    [20, "card", "1970: “haunted by this obsolete and irrelevant image of space”", "have", "breathe", "Music under the quote", ""] ] },
  { id: "s4", act: 0, title: "A probe about probes", qk: "raises", q: "What kind of belief does a message ask for?", claims: [], rows: [
    [50, "you", "You, on camera, close", "have", "vo", "Keep both readings. Mine was wrong about what he meant and right about where it leads. A space probe leaves, and nobody ever sees it again. All that comes back is its message. That’s McLuhan, made of metal.", "draft"],
    [10, "card", "Title: A probe about probes", "have", "breathe", "Music up under the title", ""],
    [30, "sketch", "A probe drawn leaving the frame; only a dotted signal comes back", "have", "vo", "So this isn’t a film about whether to believe it. It’s about what kind of belief a message asks for — and what you could check with your own eyes.", "draft"] ] },

  // ── ACT 2 · FICTION FIRST, THEN THE SIGNAL ──
  { id: "s5", act: 1, title: "The man who wrote the dream", qk: "answers", q: "Space travel was fiction first — written by the man who did the maths.", claims: [5], rows: [
    [30, "wanted", "Kepler’s Somnium, 1634 — the title page", "wanted", "vo", "Johannes Kepler worked out how planets move. He also spent his life on a story: a journey to the Moon, with the Earth hanging in its sky.", "draft"],
    [20, "sketch", "The Earth from the Moon, “attached to the heavens with a nail”", "have", "breathe", "Music", ""],
    [25, "you", "You, on camera", "have", "vo", "It was published in 1634, after he died. People call it the first science fiction. The man who wrote the maths also wrote the dream.", "draft"] ] },
  { id: "s6", act: 1, title: "One reader of Verne", qk: "answers", q: "The rocket equation came from a reader of Jules Verne.", claims: [6, 32], rows: [
    [25, "found", "Tsiolkovsky’s 1903 paper — the rocket equation", "found", "vo", "A Russian teenager read Jules Verne. Then he worked out that Verne’s cannon would have killed its passengers — and wrote the equation every rocket still obeys.", "draft"],
    [35, "sketch", "Verne’s capsule: fired from Florida, down in the Pacific, the Navy waiting", "have", "vo", "Verne’s three astronauts launched from Florida and splashed down in the Pacific. A century later, Armstrong mentioned it.", "draft"] ] },
  { id: "s7", act: 1, title: "Counting to zero", qk: "answers", q: "The launch ritual is a silent-film editing trick.", claims: [7, 33], rows: [
    [20, "found", "Frau im Mond, 1929 — the countdown intertitles", "found", "silence", "The film’s own silence. Just the numbers.", ""],
    [20, "wanted", "Explorer 1’s broadcast, 1958", "wanted", "sync", "“The countdown reaches zero.”", "wanted"],
    [20, "you", "You, on camera", "have", "vo", "The most famous ritual of the space age is a silent-film editing trick. And the first V-2 to fly wore the film’s logo.", "rec"] ] },
  { id: "s8", act: 1, title: "The beep", qk: "answers", q: "The space age began as a sound anyone could hear.", claims: [4, 8], rows: [
    [12, "wanted", "Sputnik’s beep — the original recording", "wanted", "sync", "The beep, alone", "wanted"],
    [28, "sketch", "Radio rings spreading from a small sphere over a dark globe", "have", "vo", "The space age didn’t begin with a picture. It began with a sound: one watt, on frequencies any radio amateur could hear.", "rec"],
    [20, "card", "McLuhan: “with Sputnik, the world literally became a global theater”", "have", "breathe", "Music under the quote", ""] ] },
  { id: "s9", act: 1, title: "Live, then dead", qk: "answers", q: "The probe was the camera, and the climax was its death.", claims: [9], rows: [
    [40, "archive", "Ranger 9’s last frames, as broadcast, 1965", "have", "vo", "In March 1965 America watched Ranger 9 fall into a crater, live. Five thousand eight hundred pictures in eighteen minutes, each one closer.", "rec"],
    [6, "hold", "The last frame, then black", "have", "silence", "Nothing.", ""],
    [14, "you", "Your line", "have", "vo", "The probe was the camera. The climax was its death.", "draft"] ] },
  { id: "s10", act: 1, title: "McLuhan inside the satellite", qk: "answers", q: "The man who called NASA cheap science fiction was content for a satellite.", claims: [11], rows: [
    [25, "wanted", "McLuhan on “Our World”, 1967 — CBC Toronto", "wanted", "sync", "McLuhan: “Television is an x-ray, not a blueprint.”", "wanted"],
    [20, "you", "Your line", "have", "vo", "The first live broadcast around the world. Forty-five control rooms. And there he was, inside a satellite.", "draft"] ] },
  { id: "s11", act: 1, title: "Printed by a tabloid", qk: "answers", q: "The first pictures from another world were printed by strangers.", claims: [12], rows: [
    [30, "found", "The Daily Express front page, February 1966", "found", "vo", "February 1966. A Soviet probe lands on the Moon and starts sending pictures. At Jodrell Bank in England, they’re listening — and the signal sounds like newspaper fax.", "rec"],
    [30, "sketch", "A fax machine printing the Moon, too wide", "have", "vo", "They borrow the Daily Express’s machine. The first pictures from another world are printed by strangers, on a tabloid’s fax — and they guess the proportions wrong.", "draft"],
    [30, "found", "The stretched print beside the Soviet release", "found", "breathe", "Hold on the two, side by side", ""] ] },
  { id: "s12", act: 1, title: "Five months of noise", qk: "answers", q: "A probe is only ever its message.", claims: [13], rows: [
    [45, "sketch", "Voyager’s data as noise for five months, resolving on 20 April", "drafted", "vo", "November 2023: Voyager 1 starts sending gibberish. One chip has failed. For five months, the farthest thing we ever made exists only as noise.", "draft"],
    [30, "you", "Your line", "have", "vo", "They fixed it from twenty-four billion kilometres away, one command at a time. For those months the probe wasn’t lost. Its message was — and the message was all it ever was.", "draft"] ] },
  { id: "s13", act: 1, title: "Lost in translation", qk: "answers", q: "In a medium made of numbers, a mistranslation is a crash.", claims: [14], rows: [
    [30, "sketch", "A number in pounds, a number in newtons, an orbit that misses", "have", "vo", "1999. Mars Climate Orbiter is lost because one team used English units and the other metric. A spacecraft destroyed by a translation.", "rec"] ] },

  // ── ACT 3 · WHO READS THE MESSAGE ──
  { id: "s14", act: 2, title: "Already landed", qk: "answers", q: "With a probe, the present tense doesn’t exist.", claims: [15], rows: [
    [30, "found", "Perseverance’s own landing video, 2021", "found", "vo", "Mars was eleven minutes away by radio. The landing was over before the first signal of it arrived.", "draft"],
    [15, "sketch", "A clock counting 11:22 while the rover already sits on the ground", "have", "breathe", "The clock ticking", ""] ] },
  { id: "s15", act: 2, title: "A pixel", qk: "answers", q: "The probe’s last picture was of the people receiving it.", claims: [16], rows: [
    [25, "found", "The Pale Blue Dot, 1990", "found", "vo", "In 1990 Voyager 1 turned around and photographed the Earth: about a pixel.", "draft"],
    [20, "hold", "Hold on the dot", "have", "vo", "Thirty-four minutes later its cameras were switched off. The probe’s last picture was of us.", "draft"] ] },
  { id: "s16", act: 2, title: "The face was a hill", qk: "answers", q: "The message becomes whatever its receivers make of it.", claims: [17, 18, 19, 34], rows: [
    [20, "found", "The Face on Mars, 1976, then 2001", "found", "vo", "A Viking picture looked like a face. For twenty-five years it was a myth. In 2001 it was photographed again. It’s a hill.", "draft"],
    [25, "sketch", "Three grey frames combine into one red planet", "have", "vo", "Colour is built afterwards from black-and-white frames. On Juno, the public makes the pictures. These aren’t lies. They’re translations — and the translator is us.", "draft"] ] },
  { id: "s17", act: 2, title: "The doubt came down the same wire", qk: "answers", q: "Disbelief is a medium too.", claims: [20, 21], rows: [
    [20, "archive", "Kaysing’s book, 1976", "have", "vo", "The doubt has a media history too. A self-published book in 1976.", "draft"],
    [25, "wanted", "Capricorn One, 1978 — the faked Mars landing", "wanted", "sync", "The film’s own launch, 20 seconds", "wanted"],
    [15, "you", "Your line", "have", "vo", "NASA lent it the hardware. Belief and disbelief came down the same wire.", "draft"] ] },
  { id: "s18", act: 2, title: "The total hypothesis", qk: "raises", q: "What if every check is part of the template?", claims: [22], rows: [
    [45, "you", "You, on camera", "have", "vo", "Now the strongest version. Suppose the templates were handed out, to every agency since. Then India’s photo, Japan’s samples, a French laser — all part of it. Nothing can count against it. Which makes it a perfect medium: a closed world that turns every message into its own content.", "draft"],
    [15, "card", "“Can’t be settled”", "have", "breathe", "Silence, then music", ""] ] },
  { id: "s19", act: 2, title: "The control experiment", qk: "answers", q: "A probe passed the one test we could grade.", claims: [23], rows: [
    [45, "sketch", "Galileo turning its instruments on Earth, 1990", "have", "vo", "In 1990 Carl Sagan pointed a passing probe at home, as a test: would its data show life? Oxygen. Methane. Plants. Radio. The probe passed the one test we could grade.", "draft"] ] },
  { id: "s20", act: 2, title: "What comes back without a picture", qk: "answers", q: "A few things aren’t messages.", claims: [24, 25, 26, 27], rows: [
    [20, "found", "Hayabusa2’s capsule in the Australian desert, 2020", "found", "vo", "A few things come back without a picture. Asteroid dust, in a capsule you can hold.", "draft"],
    [20, "sketch", "A rock in Antarctic ice; its trapped gas matching a 1976 measurement", "figures", "vo", "A rock that fell in Antarctica, whose trapped gas matches what Viking measured on Mars.", "draft"],
    [20, "sketch", "A laser to the Moon and back", "have", "vo", "A light that goes, and comes back. An amateur’s radio, finding a lost satellite.", "draft"] ] },
  { id: "s21", act: 2, title: "The one you can see", qk: "answers", q: "The real course, run with your own eyes.", claims: [28, 29, 30, 31], rows: [
    [15, "sketch", "Le Verrier’s prediction landing on Neptune, 1846", "have", "vo", "The arithmetic is older than rockets. It found Neptune before anyone had seen it.", "draft"],
    [30, "you", "Your shot: the Space Station crossing the sky over Niagara", "shoot", "vo", "So go outside at the minute NASA predicts. The light moves where it was meant to. Then decide what kind of thing you believe about the ones we can’t see.", "draft"] ] },
];

// prettier-ignore
export const ACTS = ["ACT 1 · THE LINE", "ACT 2 · FICTION FIRST, THEN THE SIGNAL", "ACT 3 · WHO READS THE MESSAGE"];

/** Slots Sketch has already drawn. Every other drawing or card starts as a ghost: described, not made. */
// prettier-ignore
export const DRAWN = new Set(["s3:1", "s4:2", "s8:1", "s13:0"]);

/** The fact-check: [row, claim, verdict, source]. Verdict: c confirmed · a attributed · s secondary only · u unsourced. */
// prettier-ignore
export const CLAIMS = [
  [1, "McLuhan: “18th-century types… never been through the real course… cheap science fiction”", "a", "Your clip; programme and date unknown"],
  [2, "1977 letter: NASA “concerned with the old visual space of Newton”", "c", "Letters of Marshall McLuhan, p. 531"],
  [3, "1970: “haunted by this obsolete and irrelevant image of space”", "c", "“The concept of space in art”"],
  [4, "“With Sputnik, the world literally became a global theater”", "c", "“The End of the Work Ethic”, 1972"],
  [5, "Kepler’s Somnium, published 1634, “the first proper work of science fiction”", "c", "Astronomy"],
  [6, "Tsiolkovsky read Verne; rocket equation, 1903", "c", "Space.com"],
  [7, "Frau im Mond’s countdown; Explorer 1’s “the countdown reaches zero”", "s", "Atlas Obscura"],
  [8, "Sputnik: 1 W on 20 and 40 MHz, within range of nearly any amateur", "c", "ARRL"],
  [9, "Ranger 9, March 1965: live on TV, 5,800 images in 18 minutes", "c", "NASA Photojournal"],
  [10, "Mariner 4’s first picture was coloured in by hand", "c", "NASA History; Caltech"],
  [11, "McLuhan on Our World, 1967: “Television is an x-ray, not a blueprint”", "s", "Broadcast transcript"],
  [12, "Luna 9 printed at Jodrell Bank on the Daily Express’s fax, wrong proportions", "c", "Air & Space / Smithsonian"],
  [13, "Voyager 1 unreadable Nov 2023 – Apr 2024; one chip; code moved", "c", "NASA JPL"],
  [14, "Mars Climate Orbiter lost to English vs metric units", "c", "NASA JPL"],
  [15, "Perseverance: 11 min 22 s delay; landed before the data arrived", "c", "The Register"],
  [16, "Pale Blue Dot: Earth about a pixel; cameras off 34 minutes later", "c", "NASA"],
  [17, "Face on Mars: Viking 1976; a hill at 2 m a pixel in 2001", "c", "NASA JPL"],
  [18, "Raw images are black-and-white; colour comes later", "c", "NASA"],
  [19, "The 2002 Blue Marble is a four-month mosaic", "c", "NASA Earth Observatory"],
  [20, "Kaysing self-published We Never Went to the Moon, 1976", "s", "Wikipedia"],
  [21, "Capricorn One: NASA lent equipment; footage reused by hoaxers", "s", "Wikipedia"],
  [22, "New imagery: LRO 2009, Chandrayaan-2 2021, Perseverance video 2021", "c", "LROC; Spaceflight Now"],
  [23, "Galileo’s Earth flyby found the signs of life (Sagan, 1993)", "s", "Summary of the Nature paper"],
  [24, "Hayabusa2 returned asteroid samples to Woomera, 2020", "c", "Scientific American"],
  [25, "EETA79001’s trapped gas matches Viking’s Mars measurements", "c", "Science, 1983"],
  [26, "Laser ranging at four observatories; Jodrell Bank and Bochum recorded Apollo", "s", "Wikipedia"],
  [27, "An amateur found NASA’s lost IMAGE satellite, 2018", "c", "NPR"],
  [28, "Neptune found one degree from Le Verrier’s prediction, 1846", "c", "NASA History"],
  [29, "The ISS is visible to the eye; Spot the Station gives the minute", "c", "The Planetary Society"],
  [30, "7.8 km/s to orbit, 11.2 km/s to escape", "c", "ESA"],
  [31, "Mars every 26 months, about 259 days; BepiColombo’s nine flybys", "c", "JPL; NASA Goddard; ESA"],
  [32, "Verne’s crew: Florida launch, Pacific splashdown, Navy recovery", "c", "Space.com"],
  [33, "Frau im Mond banned 1933–45; the first V-2 wore its logo", "s", "Wikipedia"],
  [34, "JunoCam is “really the public’s camera”", "c", "NASA JPL"],
];
