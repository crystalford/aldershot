# The look

The piece the owner called "almost like amazing quality" on 22 Dec 2026: 66
seconds of the NASA essay's McLuhan section. It is the standard the app's films
are held against, side by side. It was made by hand; nothing here is used by
the app.

- `reel.html` draws any moment of it: `seek(t)`, `t` from 0 to 66. Open it from
  a local server and call `seek` in the console.
- `CHROME=/path/to/chrome node cap.cjs stills 3 25 33` saves those moments as
  pictures; `film 0 1980 out.mp4` renders it.
- `snd.py` makes the whole sound track from nothing.

## What makes it look like that

1. **Real pictures.** NASA's own, before anything drawn.
2. **Pictures are things in a room.** Tilted, lit, in and out of focus, dust in
   the light. In the app: `src/photo-table.ts`.
3. **Words are whole sentences**, each word brighter as it is said. In the app:
   `kineticAt` in `src/film-player.ts`.
4. **One thing turns into the next.** The picture shrinks to a point, the point
   opens into a frame, "rear-view mirror" becomes a mirror. In the app:
   `src/scene.ts`, a section told as one scene. `src/sample-scene.ts` is this
   piece written in its language. Home opens `src/sample-scene2.ts`, the opening
   of the essay.
5. **Fast moves blur**, the way a shutter blurs them. In the app, in a scene.
6. **Every sound belongs to something seen**, and the loudest moment is followed
   by the quietest. Not in the app yet.

## Where the pictures are from

NASA, public domain: PIA14033 (the first TV image of Mars, hand coloured,
NASA/JPL-Caltech/Dan Goods), P4835Ac (it being coloured in), AS11-40-5877 (the
bootprint), GRC-1964-C-70182 (the Mariner model), PIA00302, PIA00407, PIA22946.
