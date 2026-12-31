"""
WHERE THE FACES ARE IN A PHOTO, AND A PART OF IT CUT OUT (container/frame.mjs).

  python frame.py faces <photo>                     {"ok": true, "w": 800, "h": 1200, "faces": [[l, t, r, b], ...]}
  python frame.py cut <photo> <out.jpg> l t r b     {"ok": true, "w": 1600, "h": 900}

Everything is in parts of the picture as it is seen, turned the way the
camera says it was held. Faces are found the way they are in a clip
(facemap.py): the whole picture, then nine overlapping halves of it, where a
small face is twice the size.
"""
import json
import sys

import numpy as np
from PIL import Image, ImageOps

# The longest side looked at, and the widest a part is kept: a photo's own limit (src/film-clips.ts, PHOTO_EDGE).
LOOK, MOST = 1600, 1920
# How sure the reader has to be, on its own scale: a face is 15 and more, and what isn't one is under 0.
SURE = 1.0


def say(o):
    print(json.dumps(o))
    sys.exit(0 if o["ok"] else 1)


def main():
    if len(sys.argv) not in (3, 8) or sys.argv[1] not in ("faces", "cut"):
        say({"ok": False, "error": "usage: frame.py faces <photo> | cut <photo> <out> l t r b"})
    try:
        img = ImageOps.exif_transpose(Image.open(sys.argv[2])).convert("RGB")
        w, h = img.size
        if sys.argv[1] == "cut":
            l, t, r, b = (min(1.0, max(0.0, float(v))) for v in sys.argv[4:8])
            part = img.crop((round(l * w), round(t * h), max(round(l * w) + 2, round(r * w)), max(round(t * h) + 2, round(b * h))))
            if part.width > MOST:
                part = part.resize((MOST, max(2, round(part.height * MOST / part.width))), Image.LANCZOS)
            part.save(sys.argv[3], "JPEG", quality=92)
            say({"ok": True, "w": part.width, "h": part.height})
        from facemap import Marks, detector, find
        k = min(1.0, LOOK / max(w, h))
        a = np.asarray(img.resize((max(2, round(w * k)), max(2, round(h * k))), Image.LANCZOS) if k < 1 else img)
        H, W = a.shape[:2]
        # The finder takes a round helmet or a badge for a face now and then. The reader of a face's points doesn't, so one has to pass both, and a second box on the same face is that face.
        marks, faces = Marks(), []
        for f in sorted(find(detector(), a), key=lambda f: -(f[2] - f[0]) * (f[3] - f[1])):
            cx, cy = (f[0] + f[2]) / 2, (f[1] + f[3]) / 2
            seen = marks.read(a, cx, cy, max(f[2] - f[0], f[3] - f[1]) * 1.5, 0.0)
            if seen and seen["there"] > SURE and not any(k[0] < cx < k[2] and k[1] < cy < k[3] for k in faces):
                faces.append(f[:4])
        say({"ok": True, "w": w, "h": h, "faces": [[round(float(v), 4) for v in (f[0] / W, f[1] / H, f[2] / W, f[3] / H)] for f in faces]})
    except Exception as e:  # said, not raised: the caller reads one line of JSON
        say({"ok": False, "error": f"the photo could not be read: {e}"})


if __name__ == "__main__":
    main()
