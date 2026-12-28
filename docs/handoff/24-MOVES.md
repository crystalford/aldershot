# 24 — The library of moves

Kept from 27 Dec 2026, when the owner asked for "really advanced editing
techniques" for every film, and then: "let's just keep making a list … let's
start at the top". Two research reports are folded in: ours of that day, and
one the owner brought. What they say of other people's prices, limits and
licences has not been checked here; check it before building on it.

**What a move has to be before it goes in the app**

- Something a script can say in a few plain words, and a page can switch off.
- Worked out from measurements, so it lands to the frame. The model asks for a
  move; it never gives a time (invariant 2).
- Drawn the same by the player and the encoder, and measured in a saved file.
- Able to say no. Where the footage can't carry it, the clip plays plainly and
  the page says why.
- Used for a reason in the words. The same effect on a fixed rhythm is what
  makes an automated edit look like one: a zoom every four seconds, every word
  bouncing, a whoosh on a shot that doesn't move.
- Never a change to a real person's face, body or words, and never somebody
  put where they weren't. No more than three flashes a second.

## In the app

| Move | How it is asked for |
|---|---|
| Face Lock: eyes on one point across cuts | `[face lock]`, decision 114 |
| Somebody stopped as you start talking | `[freeze]`, 108 |
| A line out of something else, answering what you said | `[cut in: …]`, 116 |
| Any of these kept by name and used in another film | `[kept: name]`, 118 |
| Two to eight clips on at once, eyes level with Face Lock | `[side by side]`, 119 |
| Cut on the first and last word of what is said | by itself, 107 |
| Sound carried across a cut, both ways | the rule "joins" |
| Several clips under one line, cut on its phrases | `[then: …]` |
| Pictures cut on the bars of the music | a montage on the shot's page |
| Every time a word is said | `find_words`, 113 |
| The music up, down or out under a line | 109 |
| Slow push in; depth and focus on a still | by itself; a still's camera |
| Slowed, in one part of a black screen, words in the corner | on the clip, 101 |

## Next, in this order

A third report came on the night of 27 Dec: devices YouTube commentary uses,
ranked for this owner's own videos. It put the ones that work on somebody's
own words first, and so does this.

1. **Run it back.** The clip rewinds for a moment and the line plays again.
2. **Words over their clip.** What the narrator would say, on the screen as
   they say theirs: a correction ("He voted against it. Twice."), or what it
   means ("Translation: no."). Few words, and only what the film can back.
3. **The hold.** The clip stays on them after their last word, music out.
4. **A circle or an arrow with a label**, on a freeze or following a face.
5. **Finding the line for a cut-in.** The move and the search are in the app
   (116, 117). A list of lines by what they answer (disbelief, "that's a lie",
   agreement, "no"), and a look through a film's lines for the two or three
   that want one. A silent face from an old film was tried first and the owner
   said it wasn't this; it stays a small thing under Reacting.
6. **Cold open.** The strongest ten seconds first, cut off at the moment it
   matters, then the title. The film has to answer it later.
7. **One look over everything.** Colour, grain, a soft glow and how the film
   joins its shots, chosen once and laid over every source, so ten places look
   like one film. Matches the light and colour of clips to each other first.
8. **Closer on the word that matters.** A small jump in on a stressed word,
   held to the next cut. Never on a timer.
9. **The sound cuts out** before the line that matters, or stops dead.

**Not doing**, because they are what a viewer now reads as a template: meme
sounds, a record scratch over a freeze, bouncing captions a word at a time, an
emoji on a noun, a zoom every few seconds.

**Where the taste check starts from** (rules of thumb, nobody has measured
them): a jump in at most once in thirty seconds; a line from a film at most
once in two minutes; the music cut out at most twice; one effect of any kind in
twenty seconds of commentary.

## The rest of the list

**Reacting.** A literal cutaway · a clip that contradicts what was just said ·
holding on somebody after they stop talking.

**Montage.** A build that gets faster · the same action in many places · a match cut on shape or movement · a stutter, one word or gesture
two or three times · a speed ramp that speeds up (slowing down needs frames
invented) · cutting on a movement, so the movement hides the cut.

**Joins.** A whip pan · through an object · something crossing the camera ·
light sweeping across · film burn. Two kinds in a film at most.

**The picture itself.** A person cut out, with words or depth behind them ·
paper collage · an outline drawn round somebody · a circle or arrow that
follows a face (Face Lock's readings will carry it) · echo trails · worn film
and tape, only on things that would have been on it · a camera flying to one
line of a page.

**Sound.** The quiet of the room kept under a gap · a hit only where something
moves · a sound heard before its picture · music that ends where the film does.

**Pulling it together.** A clip or phrase that comes back · an ending that runs
into the beginning · a pause left in before a line.

**Looking at its own cut.** `src/film-picture-lints.ts` says where a clip is on
too long. The same for taste: an effect used too often, or at even gaps; more
kinds of join than a film should have; the longest stretch with nothing new to
see. Said in sentences with the shots named, never as a score (invariant 3).

## Tools looked at

A cut-out of a person in moving video, and steady depth in moving video, want
a graphics card, which our render machine doesn't have. They would be bought
by the minute from somewhere that does: priced and shown to the owner first.
Licences that keep some out of a paid product: CoTracker3, MatAnyone, Video
Depth Anything Base and Large, Depth Anything V2 Base and Large (all
non-commercial), Robust Video Matting (GPL).
