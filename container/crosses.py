"""
A CUT GOT ACROSS BY MOVING THE PICTURE (src/film-cross.ts, decision 162): the
frames of one part of the film that a whip pan or a way in through an eye
changes, or into a frame in the picture, drawn; the rest passed on as they are.

  python crosses.py plan.json
  plan.json  {"part": "in.mp4", "out": "out.mp4", "w": 1920, "h": 1080,
              "next": "the part after it.mp4", "frames": [{"n": 41, "ax": …}]}
  prints     {"ok": true, "drawn": 26}  or  {"ok": false, "error": "…"} and exits 1

Every number is the page's own: this only puts pixels where it is told. The
part is as long as it was, its sound is copied, and it is read and written in
the colours it is kept in, so a frame that isn't changed isn't touched.
"""
import json
import subprocess
import sys

import cv2
import numpy as np

# How much of the hole's edge is soft, as a part of how wide it is.
SOFT = 0.24


def reader(path, w, h):
    return subprocess.Popen(["ffmpeg", "-hide_banner", "-loglevel", "error", "-nostdin", "-i", path, "-map", "0:v:0", "-vf", f"fps=30,scale={w}:{h},format=yuv420p", "-f", "rawvideo", "-"], stdout=subprocess.PIPE)


def frame(p, size):
    raw = p.stdout.read(size)
    return raw if raw and len(raw) == size else None


def seen(raw, w, h):
    return cv2.cvtColor(np.frombuffer(raw, np.uint8).reshape(h * 3 // 2, w), cv2.COLOR_YUV2BGR_I420)


def drawn(img, f, w, h, inside):
    if f["blur"] * w >= 1:
        # Three narrow smears, one over another, are the soft one the page has.
        k = max(1, int(round(f["blur"] * w * 0.58))) | 1
        for _ in range(3):
            img = cv2.blur(img, (k, 1), borderType=cv2.BORDER_REPLICATE)
    ax, bx, ay, by = f["ax"], f["bx"] * w, f["ay"], f["by"] * h
    out = cv2.warpAffine(img, np.float32([[ax, 0, bx], [0, ay, by]]), (w, h), flags=cv2.INTER_CUBIC if ax > 1.5 else cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    if f["lit"] < 1:
        out = cv2.convertScaleAbs(out, alpha=f["lit"])
    hole = f.get("hole")
    if hole and inside is not None and hole[3] > 0:
        x, y, r, much = ax * hole[0] * w + bx, ay * hole[1] * h + by, ax * hole[2] * w, hole[3]
        z, cx, cy = f["behind"]
        near = cv2.warpAffine(inside, np.float32([[z, 0, (cx - z / 2) * w], [0, z, (cy - z / 2) * h]]), (w, h), flags=cv2.INTER_AREA, borderMode=cv2.BORDER_REFLECT_101)
        yy, xx = np.ogrid[:h, :w]
        a = np.clip((r - np.sqrt((xx - x) ** 2 + (yy - y) ** 2)) / max(1.0, r * SOFT), 0, 1).astype(np.float32)
        a = (a * a * (3 - 2 * a) * much)[..., None]
        out = np.clip(out * (1 - a) + near * a + 0.5, 0, 255).astype(np.uint8)
    box = f.get("box")
    if box and inside is not None and box[4] > 0:
        z, cx, cy = f["behind"]
        near = cv2.warpAffine(inside, np.float32([[z, 0, (cx - z / 2) * w], [0, z, (cy - z / 2) * h]]), (w, h), flags=cv2.INTER_AREA if z < 0.5 else cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
        # Its edges fall where they fall, a part of a pixel at a time, or it would be seen to step as it grows.
        across = np.clip(np.minimum(np.arange(w) + 1 - box[0] * w, box[2] * w - np.arange(w)), 0, 1)
        down = np.clip(np.minimum(np.arange(h) + 1 - box[1] * h, box[3] * h - np.arange(h)), 0, 1)
        a = np.outer(down, across).astype(np.float32)
        rad = box[5] * w if len(box) > 5 else 0
        if rad >= 1:
            yy, xx = np.ogrid[:h, :w]
            dx = np.maximum(np.maximum(box[0] * w + rad - xx - 0.5, xx + 0.5 - (box[2] * w - rad)), 0)
            dy = np.maximum(np.maximum(box[1] * h + rad - yy - 0.5, yy + 0.5 - (box[3] * h - rad)), 0)
            a = a * np.clip(rad + 0.5 - np.sqrt(dx * dx + dy * dy), 0, 1).astype(np.float32)
        a = (a * box[4])[..., None]
        out = np.clip(out * (1 - a) + near * a + 0.5, 0, 255).astype(np.uint8)
    return out


def main():
    p = json.load(open(sys.argv[1]))
    w, h, size = int(p["w"]), int(p["h"]), int(p["w"]) * int(p["h"]) * 3 // 2
    todo, inside = {int(f["n"]): f for f in p["frames"]}, None
    if p.get("next"):
        r = reader(p["next"], w, h)
        raw = frame(r, size)
        r.kill()
        r.wait()
        inside = seen(raw, w, h) if raw else None
    a = reader(p["part"], w, h)
    b = subprocess.Popen(["ffmpeg", "-hide_banner", "-loglevel", "error", "-nostdin", "-f", "rawvideo", "-pix_fmt", "yuv420p", "-s", f"{w}x{h}", "-r", "30", "-i", "-", "-i", p["part"], "-map", "0:v", "-map", "1:a?", "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p", "-c:a", "copy", "-avoid_negative_ts", "make_zero", "-y", p["out"]], stdin=subprocess.PIPE)
    n = done = 0
    while (raw := frame(a, size)) is not None:
        if n in todo:
            raw = cv2.cvtColor(drawn(seen(raw, w, h), todo[n], w, h, inside), cv2.COLOR_BGR2YUV_I420).tobytes()
            done += 1
        b.stdin.write(raw)
        n += 1
    b.stdin.close()
    if a.wait() or b.wait() or not n:
        raise RuntimeError("the part couldn't be read or written")
    print(json.dumps({"ok": True, "drawn": done}))


if __name__ == "__main__":
    try:
        main()
    except Exception as e:
        print(json.dumps({"ok": False, "error": str(e)[:300] or type(e).__name__}))
        sys.exit(1)
