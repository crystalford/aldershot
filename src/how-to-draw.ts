/** What somebody's Claude is told before it writes a drawing from scratch (src/film-pieces.ts). The machine does what this says (drawing/page.js), and test/film-pieces.test.ts holds the two together. */
export const HOW_TO_DRAW = `DRAWING SOMETHING FROM SCRATCH

You write JavaScript. Aldershot runs it on its own machine, one frame at a time, 30 a second, at 1920 by 1080, and puts what it draws in the video. There are no templates and no list of styles: anything a browser can draw, you can make. Design it for this video's subject, and don't reach for what you would make for any other.

THE CODE is an ES module:

export function setup(f) { … }   // once, if you need it; it can be async
export function draw(t, f) { … } // every frame; t is seconds from the start of the shot

draw has to give the same picture for the same t. Several machines each draw part of it, in any order, so keep nothing from the frame before. No timers, no Date. Math.random starts again every frame; for something that stays put use f.rand(n), which is always the same for the same n. CSS animations are wound to t for you.

WHAT f HAS
f.w, f.h           1920 and 1080
f.dur              how long it is on for, in seconds
f.stage            a div the size of the frame: put anything in it
f.canvas()         a canvas the size of the frame, on the stage. Use .getContext("2d") or "webgl2"
f.el(html, css)    an element on the stage, placed by its css
f.THREE            three.js, for a room in 3D: new f.THREE.WebGLRenderer({ canvas: f.canvas(), antialias: true })
f.line             the words said over the shot
f.words            [{ say, from, to }], when each word is said. Timed to the recording once there is one
f.at("the door")   when those words are said, in seconds, or null
f.clips            the shot's videos, each a canvas that already holds the right frame: draw it, cut it up, or make it a texture (new THREE.CanvasTexture(f.clips[0]), and set needsUpdate every frame)
f.pictures         the shot's photos, each an image
f.footage          whether there is anything of the shot's own under this
f.items            [{ text, sub, from, till }]: what to show, when it is for every title, word or name
f.title            for a title card: its words, and under them, after a new line, the smaller ones
f.section          the name of the section it is in
f.cut              between two shots: when the cut is. f.clips[0] is the shot before, still going, and f.clips[1] the one it goes into, both filling the frame as they do in the video; until the cut the second waits on its first frame, and after it the first stays on its last
f.step, f.steps    on several shots as one thing: which of them this is, of how many
f.gone             and how many seconds it was on for before this one, so f.gone + t is a clock that never stops
f.run              all of those shots as one stretch on that clock: f.run.dur, f.run.words as f.words are, and f.run.shots, each with its from, dur and line
f.places           { "Oklahoma": { at: [longitude, latitude], rings: [[[longitude, latitude], …], …], km2 }, … } for each place you name in places. Draw a map from these: never from memory
f.world            every country, [{ name, rings }], the same way
f.credit           whose footage it is, when it has to be said on the screen. If you cover the picture, put this on it, small
f.start, f.total   where the shot starts in the video, and how long the video is
f.n, f.of          which shot this is, of how many
f.shots            every shot: [{ start, dur, line, section }]. With f.start this is how a map, a timeline or a machine carries on growing from one shot to the next: work out how far it is from f.start + t, and use the same code on each
f.look             whatever the video's look exports: your typefaces, colours and ways of moving, in one place
f.over(t, from, seconds, ease)   from 0 to 1. ease: line, in, out, both, snap, back, bounce
f.ease, f.mix(a, b, k), f.clamp(x), f.noise(x, y), f.fit(words, "900 {} Archivo", width)   the last is the size in px that fits

Ask for f.start, f.n, f.of, f.total and f.shots only if you use them: a drawing that does is drawn again whenever anything before it changes.

TYPEFACES. Any on Google Fonts, in fonts: "Abril Fatface", "Inter:wght@400;700", "Archivo:wdth,wght@62..125,100..900". Then use the family's name.

WHERE IT GOES. for: shot is one shot. Give shots, several numbers, for one thing that comes back and carries on: a map that fills in, a timeline, a machine that gains a part each time, with a camera going on through it. The same code is drawn on each, and f.step, f.gone and f.run say how far it is. For a designed sequence over several lines, time everything to words in f.run and draw at f.gone + t: a thing can start on a word in the first shot and land on one in the third, and when the lines are recorded it is drawn again to fit them by itself. cut is the way from one shot into the next: shot is the one it goes into, and before and after are how many seconds of each it takes, half a second unless you say, three at the most. It has to start as the first shot looks and end as the second does, or the join shows. Use one where the place, the time or the argument changes, and leave every other cut a cut. titles, words, names and captions are one piece of code drawn for every one of them in the video. look is code the others share, with setup and anything else it exports. through: true leaves what is under it showing wherever you draw nothing; names, words and captions always are.

IT CAN'T REACH ANYTHING. No addresses, no pictures off the web. What a shot has on it is in f.clips and f.pictures.

WHAT MAKES IT GOOD
- Decide what it is before you write it: what this subject looks like, what the type is made of, how things in that world move. Say that to the person in a sentence.
- Big enough to read on a phone with the sound off. Nothing that matters in the top tenth or the bottom tenth, and words up for as long as it takes to read them twice.
- Land things on the words: f.at is there for that.
- Something should be moving for all of it, if only slowly, and it should end somewhere, not stop.
- No more than three flashes a second.
- Use the real footage and photos on the shot. Don't draw a person who was there, and don't draw anything that looks like a real document, post or screen somebody could take for the real thing.

HOW TO WORK. try_drawing gives you frames and changes nothing: look at them, and at anything the code said. Look more than once. Then put_drawing. A frame that takes longer than a second makes a slow video: draw less, or smaller. When it is in, watch_film shows it moving, in its place.`;
