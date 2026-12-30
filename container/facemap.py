"""
WHERE A FACE'S EYES ARE, all through a clip: what Face Lock holds still
(src/face-lock.ts, decision 114).

  python facemap.py '{"url": "...", "spans": [{"from": 12.4, "for": 5.0, "use": [12.9, 3.3], "best": false}]}'
  prints  {"ok": true, "spans": [{"w", "h", "fps", "from", "held", "turned", "tall", "sure", "cuts", "x": [...], "y": [...]}, null, ...]}
  or      {"ok": false, "error": "..."}   and exits 1

`x` and `y` are the point between the eyes, `tall` the face from hairline to
chin, all as parts of the frame. `use` is the part of the
span that is on screen, the rest being there so its times can be changed a
little: the face is the largest in that part, and where the picture cuts to
something else (`cuts`, in seconds into the file) only the shot it is in is
read. `sure` has a 1 for every reading that was sure, `held` how much of the
part on screen they are, from 0 to 1. A span with no face in it is null.

faces.py says which boxes have faces in them, which is enough to follow a
speaker with a crop. Holding eyes to one point across a cut is not: a box's
middle wanders by a tenth of a face as a head turns.

TWO MODELS. The box detector already here says where to look. Then the 478
points of MediaPipe's face landmarks (Google, Apache 2.0) are read from a
square cut round the face and enlarged, so a face in the corner of a stream
is read as well as one that fills the frame. The square follows the last
reading, and is tilted with the head. The points model is the one file out of
Google's face_landmarker.task, turned from tflite to ONNX once and kept in
this folder (models/README.md), so it runs on the onnxruntime already here
rather than bringing a second machine-learning library in.

HOW GOOD A MOMENT IT IS (`best` on a span; decision 161). A clip that is on
for a fraction of a second as somebody ages is only as good as the frame it
lands on, and one in five lands on a blink. With `best`, every reading also
says how open the eyes are, how far the head is turned and tipped, how far off
the middle they are looking, how open the mouth is, how sharp the face is, and
how far apart its own readings were: a hand across a face pulls them apart.
Those are measurements and nothing is chosen here: src/face-best.ts chooses.

WHERE AN EYE IS (`eye` on a span; decision 162), for a picture that goes in
through one: the middle of the iris, half how wide it is and how open the lids
are beside it, of whichever eye is nearer the camera and the same one
throughout.

A FRAME IT ISN'T SURE OF IS LEFT OUT. Each is read twice from two squares, and
five times where those two disagree; where the readings put the eyes further
apart than AGREE, none is believed. What is left is smoothed, and the frames
left out are filled from the ones around them. `held` says how much of it was
filled, and the plan that uses this turns a clip down that was mostly filled.
"""
import json
import math
import subprocess
import sys
import os

import numpy as np
import onnxruntime as ort
import cv2

HERE = os.path.dirname(os.path.abspath(__file__))
DETECTOR = os.environ.get("FACES_MODEL", "/opt/faces/rfb320.onnx")
LANDMARKS = os.environ.get("MARKS_MODEL", os.path.join(HERE, "models", "face-marks.onnx"))
SIDE = 256
# Readings a second. A head doesn't turn faster than this can follow, and what is between two is drawn between them.
FPS = 15
# How long after a face is lost its place is still looked in.
LOST_S = 0.5
# How far the smoothing reaches, in readings: enough to take the shiver out, little enough to keep a nod.
SMOOTH = 0.9
# The longest span read.
MOST_S = 40.0
# How different two frames of a reading's distance are, in levels of a small copy of them, when the picture has cut.
CUT = 22
# How far apart the two readings of a frame may put the eyes, as a part of the distance between them.
AGREE = 0.12
# Corners, lids and the iris of each eye; averaged, so one that wanders doesn't move the eye.
RIGHT = [33, 133, 159, 145, 468]
LEFT = [263, 362, 386, 374, 473]


def detector():
    o = ort.SessionOptions()
    o.log_severity_level = 3
    o.intra_op_num_threads = 2
    s = ort.InferenceSession(DETECTOR, o, providers=["CPUExecutionProvider"])
    return s, s.get_inputs()[0].name


def boxes_in(det, img):
    s, name = det
    x = (cv2.resize(img, (320, 240), interpolation=cv2.INTER_AREA).astype(np.float32) - 127.0) / 128.0
    sc, bx = s.run(None, {name: x.transpose(2, 0, 1)[None]})
    sc, bx = sc[0, :, 1], bx[0]
    keep = sc > 0.7
    sc, bx = sc[keep], bx[keep]
    h, w = img.shape[:2]
    out = []
    for i in sc.argsort()[::-1]:
        b = [bx[i][0] * w, bx[i][1] * h, bx[i][2] * w, bx[i][3] * h]
        if all(iou(b, k[:4]) < 0.3 for k in out):
            out.append(b + [float(sc[i])])
    return out


def iou(a, b):
    w = max(0, min(a[2], b[2]) - max(a[0], b[0]))
    h = max(0, min(a[3], b[3]) - max(a[1], b[1]))
    i = w * h
    return i / ((a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - i + 1e-9)


def find(det, img):
    """The whole frame, then nine overlapping halves of it, where a small face is twice the size."""
    h, w = img.shape[:2]
    found = boxes_in(det, img)
    hw, hh = w // 2, h // 2
    for y in (0, hh // 2, hh):
        for x in (0, hw // 2, hw):
            for b in boxes_in(det, img[y:y + hh, x:x + hw]):
                b = [b[0] + x, b[1] + y, b[2] + x, b[3] + y, b[4] - 0.01]
                # A face cut by the edge of a piece is seen whole by another.
                if b[0] < x + 3 and x or b[1] < y + 3 and y or b[2] > x + hw - 3 and x + hw < w or b[3] > y + hh - 3 and y + hh < h:
                    continue
                if all(iou(b, k) < 0.3 for k in found):
                    found.append(b)
    return found


def square(img, cx, cy, side, roll=0.0):
    """A square of the picture round a point, upright whatever way the head is tilted, and how to get back from it."""
    a, k = math.cos(roll), SIDE / side
    s = math.sin(roll)
    m = np.array([[a * k, s * k, SIDE / 2 - (a * cx + s * cy) * k], [-s * k, a * k, SIDE / 2 - (-s * cx + a * cy) * k]], np.float32)
    how = cv2.INTER_AREA if k < 0.8 else cv2.INTER_CUBIC
    return cv2.warpAffine(img, m, (SIDE, SIDE), flags=how, borderMode=cv2.BORDER_REPLICATE), cv2.invertAffineTransform(m)


def cleaned(crop):
    """The same square with its speckle smoothed and its light evened out, for footage too rough to read as it is."""
    l = cv2.cvtColor(cv2.bilateralFilter(crop, 7, 40, 3), cv2.COLOR_RGB2LAB)
    l[..., 0] = cv2.createCLAHE(2.0, (4, 4)).apply(l[..., 0])
    return cv2.cvtColor(l, cv2.COLOR_LAB2RGB)


class Marks:
    def __init__(self):
        o = ort.SessionOptions()
        o.log_severity_level = 3
        o.intra_op_num_threads = 2
        self.s = ort.InferenceSession(LANDMARKS, o, providers=["CPUExecutionProvider"])
        self.name = self.s.get_inputs()[0].name

    def read(self, img, cx, cy, side, roll, clean=False):
        """One reading: the 478 points in the picture's own pixels, or None where there's no face in the square."""
        crop, back = square(img, cx, cy, side, roll)
        if clean:
            crop = cleaned(crop)
        pts, there, _ = self.s.run(None, {self.name: crop[None].astype(np.float32) / 255.0})
        there = float(there.reshape(-1)[0])
        if there < 0:
            return None
        q = pts.reshape(-1, 3)
        p = np.column_stack([q[:, 0], q[:, 1], np.ones(len(q))]) @ back.T
        across, down = q[454] - q[234], q[152] - q[10]
        return {"there": there, "a": p[RIGHT].mean(0), "b": p[LEFT].mean(0), "c": (p.min(0) + p.max(0)) / 2, "p": p,
                "yaw": math.degrees(math.atan2(across[2], across[0])), "pitch": math.degrees(math.atan2(down[2], down[1])),
                "tall": float(np.linalg.norm(p[10] - p[152])), "open": float(np.linalg.norm(p[13] - p[14])), **eyes(p)}


# Each eye: its corners, its upper lid, its lower lid, and the middle of its iris.
EYES = (((33, 133), (160, 159, 158), (144, 145, 153), 468), ((362, 263), (385, 386, 387), (380, 374, 373), 473))


def eyes(p):
    """How open they are, as a part of how wide they are, and how far to a side they look, as a part of the same."""
    lids, look = [], []
    for (a, b), up, low, iris in EYES:
        across = p[b] - p[a]
        wide = max(float(np.linalg.norm(across)), 1e-3)
        lids.append(float(np.mean([np.linalg.norm(p[u] - p[v]) for u, v in zip(up, low)])) / wide)
        look.append(float(np.dot(p[iris] - (p[a] + p[b]) / 2, across / wide)) / wide)
    out = {"lids": float(np.mean(lids)), "look": float(np.mean(look))}
    for name, (_, up, low, iris) in zip(("ir", "il"), EYES):
        # The iris is a middle and four points round it.
        half = float(np.mean([np.linalg.norm(p[iris + k] - p[iris]) for k in (1, 2, 3, 4)]))
        out[name] = np.array([p[iris][0], p[iris][1], half, float(np.mean([np.linalg.norm(p[u] - p[v]) for u, v in zip(up, low)])) / max(2 * half, 1e-3)])
    return out


def sharpness(img, m):
    """How much fine detail there is in the face, at one size whatever size it is in the picture."""
    side = m["tall"] * 0.9
    crop, _ = square(img, float(m["c"][0]), float(m["c"][1]), side)
    return float(cv2.Laplacian(cv2.resize(cv2.cvtColor(crop, cv2.COLOR_RGB2GRAY), (160, 160), interpolation=cv2.INTER_AREA), cv2.CV_32F).std())


def spread(ms):
    """How far apart readings put the eyes, as a part of the distance between them (or of the face, turned side on)."""
    a, b = np.array([m["a"] for m in ms]), np.array([m["b"] for m in ms])
    apart = max(float(np.linalg.norm(np.median(b, 0) - np.median(a, 0))), float(np.median([m["tall"] for m in ms])) * 0.3)
    return float(max(np.linalg.norm(x - np.median(x, 0), axis=1).max() for x in (a, b)) / apart)


def settle(ms):
    return {k: np.median([m[k] for m in ms], 0) for k in ("a", "b", "c", "yaw", "pitch", "tall", "open", "lids", "look", "ir", "il", "p")}


def seek(marks, img, t):
    """Looks round a place for a face the first square missed: a little up and down, nearer and further, rough and cleaned."""
    best = None
    for k in (1.0, 0.78, 1.28):
        for up in (0.0, 0.12, -0.12):
            for c in (False, True):
                m = marks.read(img, t["cx"], t["cy"] - up * t["side"], t["side"] * k, t["roll"], c)
                if m and (best is None or m["there"] > best["there"]):
                    best = m
            if best and best["there"] > 3:
                return best
    return best


def see(marks, img, t):
    """Where the face is in this frame, and how far apart the readings were. Two readings where they agree; five where they don't."""
    at = (t["cx"], t["cy"], t["side"], t["roll"])
    one = marks.read(img, *at) or marks.read(img, *at, True) or seek(marks, img, t)
    if one is None:
        return None
    # From here the square is centred on what was just seen, not on where the face was a frame ago.
    roll = math.atan2(one["b"][1] - one["a"][1], one["b"][0] - one["a"][0])
    x, y, tall = one["c"][0], one["c"][1], one["tall"]
    ms = [one, marks.read(img, x, y, tall * 1.55, roll)]
    ms = [m for m in ms if m]
    if len(ms) < 2 or spread(ms) > AGREE / 2:
        ms += [m for m in (marks.read(img, x, y, tall * k, roll, c) for k, c in ((1.55, True), (1.85, True), (1.85, False))) if m]
    if len(ms) < 2:
        return None
    m = settle(ms)
    m["off"] = spread(ms)
    return m


def frames(url, start, dur):
    """The picture's size, and its frames one at a time. Nothing is gained past 1080, and a 4K file is four times the reading."""
    p = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height:stream_side_data=rotation", "-of", "json", url], capture_output=True, text=True, timeout=60)
    found = json.loads(p.stdout or "{}").get("streams") or []
    if not found:
        raise RuntimeError("the clip couldn't be opened")
    w, h = found[0]["width"], found[0]["height"]
    if any(abs(int(d.get("rotation", 0))) % 180 == 90 for d in found[0].get("side_data_list", [])):
        w, h = h, w
    k = min(1.0, 1920 / max(w, h))
    w, h = int(w * k) // 2 * 2, int(h * k) // 2 * 2
    cmd = ["ffmpeg", "-nostdin", "-v", "error"] + (["-ss", f"{start:.3f}"] if start > 0 else []) + ["-i", url, "-t", f"{dur:.3f}", "-vf", f"fps={FPS},scale={w}:{h}", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"]

    def go():
        p = subprocess.Popen(cmd, stdout=subprocess.PIPE, bufsize=w * h * 3)
        try:
            while True:
                b = p.stdout.read(w * h * 3)
                if len(b) < w * h * 3:
                    return
                yield np.frombuffer(b, np.uint8).reshape(h, w, 3)
        finally:
            p.kill()
            p.wait()

    return w, h, go()


def follow(det, marks, it, best=False):
    """Every face in a run of frames: where it starts, and a reading for each frame after it or None."""
    live, done, cuts, was, n = [], [], [], None, -1
    for n, img in enumerate(it):
        small = cv2.resize(img, (32, 18), interpolation=cv2.INTER_AREA).astype(np.int16)
        if was is not None and np.abs(small - was).mean() > CUT:
            # Whoever comes after a cut is found afresh, though they be the same person.
            cuts.append(n)
            done += live
            live = []
        was = small
        for t in live:
            m = see(marks, img, t)
            if m is None:
                t["lost"] += 1
                t["at"].append(None)
                continue
            # A face doesn't jump by its own height in one frame: that is a cut, or somebody else.
            if t["n"] and math.hypot(m["c"][0] - t["cx"], m["c"][1] - t["cy"]) > m["tall"] * 0.7:
                t["lost"] = 99
                t["at"].append(None)
                continue
            aim(t, m, sharpness(img, m) if best else 0.0)
        # Two tracks on one face are one track: the longer stays.
        for t in sorted(live, key=lambda t: -t["n"]):
            for u in live:
                if u is not t and u["n"] <= t["n"] and u["lost"] < 99 and t["lost"] < 99 and math.hypot(u["cx"] - t["cx"], u["cy"] - t["cy"]) < t["side"] * 0.25:
                    u["lost"] = 99
        gone = [t for t in live if t["lost"] > FPS * LOST_S]
        done += gone
        live = [t for t in live if t["lost"] <= FPS * LOST_S]
        if n % FPS == 0 or gone or (cuts and cuts[-1] == n) or any(t["lost"] for t in live):
            for b in find(det, img):
                cx, cy, side = (b[0] + b[2]) / 2, (b[1] + b[3]) / 2, max(b[2] - b[0], b[3] - b[1])
                near = min((t for t in live if math.hypot(cx - t["cx"], cy - t["cy"]) < side * (1.5 if t["lost"] else 0.7)), key=lambda t: math.hypot(cx - t["cx"], cy - t["cy"]), default=None)
                if near:
                    if near["lost"]:
                        near.update(cx=cx, cy=cy, side=side * 1.7, roll=0.0)
                elif len(live) < 4:
                    t = {"from": n, "cx": cx, "cy": cy, "side": side * 1.7, "roll": 0.0, "lost": 0, "n": 0, "at": []}
                    m = see(marks, img, t)
                    if m is not None:
                        aim(t, m, sharpness(img, m) if best else 0.0)
                        live.append(t)
    return n + 1, done + live, cuts


def aim(t, m, sharp=0.0):
    """Point a track at what was just read, and keep the reading."""
    a, b = m["a"], m["b"]
    t.update(cx=float(m["c"][0]), cy=float(m["c"][1]), side=float(m["tall"] * 1.6), roll=math.atan2(b[1] - a[1], b[0] - a[0]), lost=0, n=t["n"] + 1)
    t["at"].append((float(a[0] + b[0]) / 2, float(a[1] + b[1]) / 2, float(m["tall"]), float(m["yaw"]), m["off"], float(m["lids"]), float(m["pitch"]), float(m["look"]), float(m["open"] / m["tall"]), sharp, *map(float, m["ir"]), *map(float, m["il"])))


def smooth(x, ok, sig):
    """Each value the average of the sure ones near it, the nearest counting most. Where there are none near, the nearest there is."""
    r = int(sig * 3) + 1
    k = np.exp(-0.5 * (np.arange(-r, r + 1) / sig) ** 2)
    n = np.convolve(np.where(ok, x, 0.0), k, "full")[r:r + len(x)]
    d = np.convolve(ok.astype(float), k, "full")[r:r + len(x)]
    have = np.where(d > 0.05)[0]
    return np.interp(np.arange(len(x)), have, n[have] / d[have])


def one(det, marks, url, start, dur, use=None, best=False, eye=False):
    """The face a span is of: the one that is largest for longest in the part of it that is used."""
    w, h, it = frames(url, start, dur)
    n, people, cuts = follow(det, marks, it, best)
    if not n:
        return None
    a0, z0 = (0, n) if not use else (max(0, int((use[0] - start) * FPS)), min(n, int(math.ceil((use[0] + use[1] - start) * FPS)) + 1))
    # The shot most of what is used is in, and who is in it.
    ends = [0] + cuts + [n]
    lo, hi = max(zip(ends, ends[1:]), key=lambda s: min(s[1], z0) - max(s[0], a0))
    people = [t for t in people if t["n"] >= FPS * 0.3 and lo <= t["from"] < hi]
    if not people:
        return None

    def size(t, a, z):
        return sum(v[2] for i, v in enumerate(t["at"]) if v and a <= t["from"] + i < z)

    main = max(people, key=lambda t: (size(t, a0, z0), size(t, 0, n)))
    a = np.full((n, 18), np.nan)

    def lay(t):
        for i, v in enumerate(t["at"]):
            if v and v[4] <= AGREE and t["from"] + i < n:
                a[t["from"] + i] = v

    lay(main)
    if not np.isfinite(a[:, 0]).any():
        return None
    # The same face lost and found again is two tracks: the second goes on from the first where it is as large and near where it was.
    for t in sorted(people, key=lambda t: t["from"]):
        good = [v for v in t["at"] if v and v[4] <= AGREE]
        if t is main or not good or np.isfinite(a[t["from"]:t["from"] + len(t["at"]), 0]).any():
            continue
        i = int(np.argmin(np.where(np.isfinite(a[:, 0]), np.abs(np.arange(n) - t["from"]), 10 ** 6)))
        if math.hypot(good[0][0] - a[i, 0], good[0][1] - a[i, 1]) < a[i, 2] * 0.8 and 0.75 < good[0][2] / a[i, 2] < 1.33:
            lay(t)
    ok = np.isfinite(a[:, 0])
    # A reading that stands off from those either side of it is thrown out.
    for i in np.where(ok)[0]:
        s = slice(max(0, i - 3), i + 4)
        if math.hypot(a[i, 0] - np.nanmedian(a[s, 0]), a[i, 1] - np.nanmedian(a[s, 1])) > 0.12 * np.nanmedian(a[:, 2]):
            ok[i] = False
    if ok.sum() < 3:
        return None
    # Not smoothed: a blink is two readings long, and smoothing is what would hide it. None where it wasn't sure.
    said = {k: [round(float(v), d) if o and np.isfinite(v) else None for v, o in zip(a[:, i], ok)] for k, i, d in (("yaw", 3, 1), ("lids", 5, 3), ("pitch", 6, 1), ("look", 7, 3), ("mouth", 8, 3), ("sharp", 9, 1), ("off", 4, 4))} if best else None
    iris = None
    if eye:
        c = 10 if np.nanmedian(a[ok, 12]) >= np.nanmedian(a[ok, 16]) else 14
        ex, ey, er, eo = (smooth(a[:, c + k], ok, SMOOTH * (1 if k < 2 else 2 if k == 2 else 0.5)) for k in range(4))
        iris = {"x": [round(float(v), 5) for v in ex / w], "y": [round(float(v), 5) for v in ey / h], "r": [round(float(v), 5) for v in er / w], "open": [round(float(v), 3) for v in eo]}
    x, y = smooth(a[:, 0], ok, SMOOTH) / w, smooth(a[:, 1], ok, SMOOTH) / h
    return {"w": w, "h": h, "fps": FPS, "from": round(start, 3), "held": round(float(ok[a0:max(z0, a0 + 1)].mean()), 3), "sure": "".join("1" if k else "0" for k in ok), "cuts": [round(start + c / FPS, 3) for c in cuts], "turned": round(float(np.median(np.abs(a[ok, 3]))), 1), "tall": round(float(np.median(a[ok, 2])) / h, 4), "x": [round(float(v), 5) for v in x], "y": [round(float(v), 5) for v in y], **({"said": said} if said else {}), **({"eye": iris} if iris else {})}


def main():
    ask = json.loads(sys.argv[1])
    det, marks = detector(), Marks()
    out = []
    for s in ask["spans"]:
        out.append(one(det, marks, ask["url"], max(0.0, float(s["from"])), min(MOST_S, float(s["for"])), s.get("use"), bool(s.get("best")), bool(s.get("eye"))))
    print(json.dumps({"ok": True, "spans": out}, separators=(",", ":")))


if __name__ == "__main__":
    try:
        main()
    except Exception as e:  # noqa: BLE001 — whatever it was, the caller is told
        print(json.dumps({"ok": False, "error": str(e)[:300] or type(e).__name__}))
        sys.exit(1)
