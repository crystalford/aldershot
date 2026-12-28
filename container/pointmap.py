"""
WHERE A THING IS, all through a clip, from where somebody pointed at it once:
what a ring, an arrow or a grey bar stays on (src/film-follow.ts, decision 148).

  python pointmap.py '{"url": "...", "spans": [{"from": 12.4, "for": 5.0, "at": [0.41, 0.33, 0.12, 0.2], "box": [0, 0, 1, 1], "frame": 1.7778}]}'
  prints  {"ok": true, "spans": [{"w", "h", "fps", "from", "sure", "x": [...], "y": [...], "z": [...]}, null, ...]}
  or      {"ok": false, "error": "..."}   and exits 1

`at` is the middle of the thing in the first frame of the span and how wide
and tall it is, as somebody sees it: parts of a screen `frame` times as wide as
it is tall, filled by the part `box` of the file. `x` and `y` are its middle
after that, as parts of the file's own picture;
`z` is how much larger it is than it was. `sure` has a 1 for each reading that
is of the same thing. Past the first 0 it stays where it was: what follows a
thing that has gone behind something, or out of the picture, is somebody
else's ring.

NO MODEL. Corners in and just round the thing are followed from each frame to
the next (Lucas and Kanade), and back again, and those that don't come back to
where they were are dropped. The move is the one most of them agree on. A
little of each is lost every frame, so every frame is then held against what
the thing looked like at the start, and at the last time it was sure, and moved
to where that matches best.
"""
import json
import math
import sys

import cv2
import numpy as np

from facemap import CUT, FPS, MOST_S, SMOOTH, frames, smooth

# The least and the most of the picture that is looked at, as a part of its height: a point has nothing in it to follow.
LEAST, MOST = 0.07, 0.42
# How alike the thing has to look to be the thing, and to be taken as what it looks like now.
ALIKE, FRESH = 0.55, 0.8
# How long it can be unsure for before it is taken to have gone, in readings.
LOST = 5
SCALES = (0.94, 1.0, 1.06)


def patch(img, cx, cy, hw, hh):
    return cv2.getRectSubPix(img, (max(8, int(hw * 2)), max(8, int(hh * 2))), (float(cx), float(cy)))


def alike(img, tmpl, cx, cy, reach, k):
    """Where round a place something looks most like it, at one size. The template is what it looked like at size 1."""
    t = cv2.resize(tmpl, None, fx=k, fy=k, interpolation=cv2.INTER_AREA if k < 1 else cv2.INTER_LINEAR) if abs(k - 1) > 0.01 else tmpl
    th, tw = t.shape
    x0, y0 = int(round(cx - tw / 2 - reach)), int(round(cy - th / 2 - reach))
    big = cv2.copyMakeBorder(img, 0, 0, 0, 0, cv2.BORDER_REPLICATE)
    h, w = big.shape
    a, b, c, d = max(0, x0), max(0, y0), min(w, x0 + tw + 2 * reach), min(h, y0 + th + 2 * reach)
    if c - a < tw or d - b < th:
        return -1.0, cx, cy
    r = cv2.matchTemplate(big[b:d, a:c], t, cv2.TM_CCOEFF_NORMED)
    _, s, _, (mx, my) = cv2.minMaxLoc(np.nan_to_num(r))
    # To a part of a pixel, from the readings either side of the best.
    def part(v0, v1, v2):
        e = v0 - 2 * v1 + v2
        return 0.0 if abs(e) < 1e-6 else float(np.clip(0.5 * (v0 - v2) / e, -0.5, 0.5))
    px = part(r[my, mx - 1], r[my, mx], r[my, mx + 1]) if 0 < mx < r.shape[1] - 1 else 0.0
    py = part(r[my - 1, mx], r[my, mx], r[my + 1, mx]) if 0 < my < r.shape[0] - 1 else 0.0
    return float(s), a + mx + px + tw / 2, b + my + py + th / 2


def moved(was, img, cx, cy, hw, hh):
    """How far what is in a place has gone since the last frame, and how much larger it is. None where too few corners agree."""
    h, w = was.shape
    mask = np.zeros_like(was)
    x0, y0, x1, y1 = max(0, int(cx - hw)), max(0, int(cy - hh)), min(w, int(cx + hw)), min(h, int(cy + hh))
    if x1 - x0 < 6 or y1 - y0 < 6:
        return None
    mask[y0:y1, x0:x1] = 255
    p = cv2.goodFeaturesToTrack(was, 80, 0.01, 3, mask=mask)
    if p is None or len(p) < 5:
        return None
    lk = dict(winSize=(21, 21), maxLevel=4, criteria=(cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_COUNT, 20, 0.02))
    q, ok, _ = cv2.calcOpticalFlowPyrLK(was, img, p, None, **lk)
    b, ok2, _ = cv2.calcOpticalFlowPyrLK(img, was, q, None, **lk)
    keep = (ok.ravel() == 1) & (ok2.ravel() == 1) & (np.linalg.norm((p - b).reshape(-1, 2), axis=1) < 1.0)
    p, q = p.reshape(-1, 2)[keep], q.reshape(-1, 2)[keep]
    if len(p) < 5:
        return None
    m, inl = cv2.estimateAffinePartial2D(p, q, method=cv2.RANSAC, ransacReprojThreshold=1.5)
    if m is None or inl.sum() < max(4, len(p) * 0.35):
        return None
    k = math.hypot(m[0, 0], m[1, 0])
    if not 0.8 < k < 1.25:
        return None
    x, y = m @ np.array([cx, cy, 1.0])
    return float(x), float(y), k


def placed(at, box, frame, w, h):
    """A place on the screen, in the file: the picture fills the screen, and what is over is cut from its sides, or more from its foot than its head (src/film-mark.ts, shown)."""
    bw, bh, file = box[2] - box[0], box[3] - box[1], w / h
    wide = bw * file / bh > frame
    pw, ph = (bh * frame / file, bh) if wide else (bw, bw * file / frame)
    return [box[0] + (bw - pw) / 2 + at[0] * pw, box[1] + (bh - ph) * 0.4 + at[1] * ph, at[2] * pw, at[3] * ph]


def one(url, start, dur, at, box=(0, 0, 1, 1), frame=None):
    w, h, it = frames(url, start, dur)
    at = placed(at, box, frame or w / h, w, h)
    # Followed in a copy no more than 960 across: enough to be right to a pixel of the film, and four times as quick.
    f = min(1.0, 960 / w)
    out, was, small0, first, last = [], None, None, None, None
    lost, gone = 0, False
    cx = cy = hw = hh = z = 0.0
    for img in it:
        g = cv2.cvtColor(cv2.resize(img, None, fx=f, fy=f, interpolation=cv2.INTER_AREA) if f < 1 else img, cv2.COLOR_RGB2GRAY)
        small = cv2.resize(img, (32, 18), interpolation=cv2.INTER_AREA).astype(np.int16)
        H, W = g.shape
        if was is None:
            cx, cy, z = at[0] * W, at[1] * H, 1.0
            hw, hh = (float(np.clip(n, LEAST * H, MOST * H)) / 2 for n in (at[2] * W, at[3] * H))
            first = last = patch(g, cx, cy, hw, hh)
            if first.std() < 4:
                return None
            out.append((cx, cy, z, 1))
        elif gone:
            out.append((*out[-1][:3], 0))
        elif np.abs(small - small0).mean() > CUT:
            # Something else is on now.
            gone = True
            out.append((*out[-1][:3], 0))
        else:
            m = moved(was, g, cx, cy, hw * z * 1.15, hh * z * 1.15)
            nx, ny, nz = (m[0], m[1], float(np.clip(z * m[2], 0.35, 3.0))) if m else (cx, cy, z)
            reach = int(max(4, (0.12 if m else 0.5) * max(hw, hh) * z))
            # Against the start, at about the size it is; and against when it was last sure, which has the light and the turn it has now.
            best = max(((*alike(g, first, nx, ny, reach, nz * k), nz * k, 0) for k in ((1.0,) if m else SCALES)), key=lambda r: r[0])
            near = alike(g, last[0] if isinstance(last, tuple) else last, nx, ny, reach, nz / (last[1] if isinstance(last, tuple) else 1.0))
            s, x, y = (best[0], best[1], best[2]) if best[0] >= FRESH or best[0] >= near[0] else near
            if s >= ALIKE:
                # The corners say how it moves; the look of it says where it is.
                pull = 0.6 if m else 1.0
                cx, cy, z = nx + (x - nx) * pull, ny + (y - ny) * pull, nz if m else best[3]
                lost = 0
                if s >= FRESH:
                    last = (patch(g, cx, cy, hw * z, hh * z), z)
            elif m:
                cx, cy, z = nx, ny, nz
                lost += 1
            else:
                lost += 1
            out_of = not (0 <= cx < W and 0 <= cy < H)
            out.append((cx, cy, z, 0 if lost or out_of else 1))
            if lost > LOST or out_of:
                gone = True
        was, small0 = g, small
    if not out:
        return None
    a = np.array(out, float)
    # Not seen again after its last sure reading: it stays where that was.
    end = int(np.max(np.where(a[:, 3] > 0)[0])) + 1
    a[end:, :3] = a[end - 1, :3]
    ok = np.ones(len(a), bool)
    x, y, zz = (smooth(a[:, i], ok, SMOOTH) for i in range(3))
    return {"w": w, "h": h, "fps": FPS, "from": round(start, 3), "sure": "".join("1" if i < end else "0" for i in range(len(a))),
            "x": [round(float(v) / (w * f), 4) for v in x], "y": [round(float(v) / (h * f), 4) for v in y], "z": [round(float(v), 3) for v in zz]}


def main():
    ask = json.loads(sys.argv[1])
    print(json.dumps({"ok": True, "spans": [one(ask["url"], max(0.0, float(s["from"])), min(MOST_S, float(s["for"])), [float(n) for n in s["at"]], [float(n) for n in s["box"]], float(s["frame"])) for s in ask["spans"]]}, separators=(",", ":")))


if __name__ == "__main__":
    try:
        main()
    except Exception as e:  # noqa: BLE001 — whatever it was, the caller is told
        print(json.dumps({"ok": False, "error": str(e)[:300] or type(e).__name__}))
        sys.exit(1)
