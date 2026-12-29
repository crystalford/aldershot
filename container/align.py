"""
FORCED ALIGNMENT, one window at a time, over a model loaded once.

The recogniser (Whisper) says roughly where a word is — about 110 ms, which
at 25fps is a three-frame window, which is the difference between a cut on
the breath and a cut through the start of the next word. This reads the
audio against the words the recogniser already found and says where they
actually are, to about one frame.

IT NEVER DECIDES WHAT WAS SAID. The transcript is an input. Forced alignment
is a search for the best path through an audio that produces a GIVEN
sequence, so the words that come out are the words that went in, and this
cannot invent, drop or reorder one. That is why it is here rather than a
second recognition pass: a second pass would disagree with the first, and
then the product would have two transcripts and no way to choose.

A PROCESS, NOT A SCRIPT. The model is 1.26 GB and takes about ten seconds to
load; a source is tens of windows. So this loads once and then reads one JSON
job per line from stdin, writing one JSON result per line to stdout. Anything
it says on stderr is a log and is ignored by the caller.

  in   {"wav": "/tmp/w12.wav", "words": ["i", "had", "that"]}
  out  {"ok": true, "timings": [[0.644, 0.664, 1.0], ...]}
  out  {"ok": false, "error": "..."}

A QUOTE is asked for with "quote": true (src/clip-words.ts): the words are
somewhere in the audio with other speech round them. They are aligned with
the model's wildcard on either side, which is any sound at all, and what
comes back beside their times is when the speech before them ends, when the
speech after them starts, and how loud each hundredth of a second is.

Times are SECONDS from the start of that wav, which the caller offsets.
"""
import json
import sys

import numpy as np
import torch
import torchaudio
import torchaudio.functional as AF
import soundfile as sf

# MMS_FA: an alignment model, not an ASR model repurposed, and multilingual.
# See decision 43 in docs/handoff/13-DECISIONS.md, including why the smaller
# English model is one line away if cold starts ever matter.
BUNDLE = torchaudio.pipelines.MMS_FA
SAMPLE_RATE = BUNDLE.sample_rate


def log(msg):
    print(f"align: {msg}", file=sys.stderr, flush=True)


log("loading the model")
MODEL = BUNDLE.get_model()
MODEL.eval()
DICT = BUNDLE.get_dict()
log(f"ready — {len(DICT)} tokens, {SAMPLE_RATE} Hz")


def tokenise(words):
    """
    Each word as its token ids, and the words that have none.

    A word with no token in the dictionary — a number, an emoji, a script the
    model has no letters for — cannot be aligned and must not silently take
    its neighbour's span. It is reported as unalignable and the caller leaves
    the recogniser's own timing in place.
    """
    toks, missing = [], []
    for i, w in enumerate(words):
        ids = [DICT[c] for c in w.lower() if c in DICT]
        toks.append(ids)
        if not ids:
            missing.append(i)
    return toks, missing


def align(wav_path, words):
    data, sr = sf.read(wav_path, dtype="float32", always_2d=True)
    wav = torch.from_numpy(data.T)
    if sr != SAMPLE_RATE:
        wav = AF.resample(wav, sr, SAMPLE_RATE)
    wav = wav.mean(0, keepdim=True)

    toks, missing = tokenise(words)
    flat = [t for w in toks for t in w]
    if not flat:
        return {"ok": False, "error": "no alignable words in this window"}

    with torch.inference_mode():
        emission, _ = MODEL(wav)

    """
    MORE LETTERS THAN FRAMES IS NOT AN ERROR TO CRASH ON.

    forced_align needs at least one frame per token. A window whose audio is
    shorter than its words — a seam, a bad recogniser timing — would raise,
    and one raise in the middle of a source would lose every window after it.
    It is reported instead, and those words keep the timing they had.
    """
    if emission.shape[1] < len(flat):
        return {"ok": False, "error": "window too short for its words"}

    targets = torch.tensor([flat], dtype=torch.int32)
    aligned, scores = AF.forced_align(emission, targets, blank=0)
    spans = AF.merge_tokens(aligned[0], scores[0].exp())

    # Seconds per emission frame, measured off this window rather than
    # assumed: the model's stride is a property of the model, and a hard
    # 20 ms here would be wrong the day the model changes.
    ratio = wav.shape[1] / emission.shape[1] / SAMPLE_RATE

    out, at = [], 0
    for ids in toks:
        if not ids:
            out.append(None)
            continue
        seg = spans[at:at + len(ids)]
        at += len(ids)
        if not seg:
            out.append(None)
            continue
        score = sum(s.score for s in seg) / len(seg)
        out.append([seg[0].start * ratio, seg[-1].end * ratio, score])
    return {"ok": True, "timings": out, "missing": missing}


STAR = "*"


def quote(wav_path, words):
    """
    WHERE THESE WORDS ARE, IN AUDIO THAT SAYS OTHER THINGS TOO.

    A wildcard already at an end of the words isn't doubled: two of the same
    token in a row need a blank between them, and would take one from the
    speech.
    """
    data, sr = sf.read(wav_path, dtype="float32", always_2d=True)
    wav = torch.from_numpy(data.T)
    if sr != SAMPLE_RATE:
        wav = AF.resample(wav, sr, SAMPLE_RATE)
    wav = wav.mean(0, keepdim=True)

    lead = [] if words and words[0] == STAR else [STAR]
    tail = [] if words and words[-1] == STAR else [STAR]
    toks, missing = tokenise(lead + words + tail)
    flat = [t for w in toks for t in w]
    if len(flat) <= len(lead) + len(tail):
        return {"ok": False, "error": "no alignable words in this quote"}
    with torch.inference_mode():
        emission, _ = MODEL(wav)
    if emission.shape[1] < len(flat):
        return {"ok": False, "error": "window too short for its words"}
    aligned, scores = AF.forced_align(emission, torch.tensor([flat], dtype=torch.int32), blank=0)
    spans = AF.merge_tokens(aligned[0], scores[0].exp())
    ratio = wav.shape[1] / emission.shape[1] / SAMPLE_RATE

    out, at = [], 0
    for ids in toks:
        seg = spans[at:at + len(ids)]
        at += len(ids)
        out.append([seg[0].start * ratio, seg[-1].end * ratio, sum(s.score for s in seg) / len(seg)] if seg and len(seg) == len(ids) else None)
    out = out[len(lead):len(out) - len(tail)]
    here = [t for t, w in zip(out, words) if t and w != STAR]
    if not here:
        return {"ok": False, "error": "none of the words could be placed"}

    # What the model hears by itself, letter by letter: the last letter that
    # isn't ours before the quote, and the first after it.
    star = DICT[STAR]
    best = emission[0].clone()
    best[:, star] = float("-inf")
    best = best.argmax(-1).tolist()
    said = []  # each letter's own run of frames: which, from, to
    for i, b in enumerate(best):
        if b and i and best[i - 1] == b:
            said[-1][2] = i + 1
        elif b:
            said.append([b, i, i + 1])
    first, last = here[0][0], here[-1][1]
    before = [x for x in said if x[2] * ratio <= first + 0.005]
    after = [x for x in said if x[1] * ratio >= last - 0.005]
    within = said[len(before):len(said) - len(after)]
    # A letter of the quote's own can be heard a frame or two outside where it
    # was placed. It is the quote's, and the word is as long as it says.
    ours = [ids for ids, w in zip(toks[len(lead):len(toks) - len(tail)], words) if ids and w != STAR]
    if before and before[-1][0] == ours[0][0] and before[-1][1] * ratio > first - 0.15 and not (within and within[0][0] == ours[0][0]):
        here[0][0] = first = before.pop()[1] * ratio
    if after and after[0][0] == ours[-1][-1] and after[0][1] * ratio < last + 0.15 and not (within and within[-1][0] == ours[-1][-1]):
        here[-1][1] = last = after.pop(0)[2] * ratio

    # Decibels, a hundredth of a second at a time.
    step = SAMPLE_RATE // 100
    x = wav[0].numpy()
    n = len(x) // step
    levels = 10 * np.log10((x[:n * step].reshape(n, step) ** 2).mean(1) + 1e-10)
    return {
        "ok": True,
        "timings": out,
        "missing": [m - len(lead) for m in missing],
        "before": before[-1][2] * ratio if before else None,
        "after": after[0][1] * ratio if after else None,
        "levels": [round(float(v), 1) for v in levels],
    }


# Letters that are taken for one another, by people and by the model: a name is
# spelled one way and said another (Janice comes out "jannus").
ALIKE = ["td", "cs", "ck", "kq", "gj", "bp", "fv", "mn", "sz", "iey", "aeou", "wu"]
ALIKE_COSTS = 0.9
# The most one letter can count against a name, so one said wrong doesn't lose it.
LETTER_MOST = 3.5
SPOT_WINDOW_S, SPOT_OVER_S = 30, 2


def spot(wav_path, names, most):
    """
    EVERY TIME EACH OF THESE IS SAID, IN AUDIO NOBODY HAS WRITTEN DOWN.

    The model says, fifty times a second, how likely each letter is. A name's
    letters are run through that from every moment, and what it costs is how
    much less likely they are than whatever the model itself would have
    written there: nothing for a name heard as it is spelled, about one a
    letter for something else entirely. The caller says how much is too much.
    """
    data, sr = sf.read(wav_path, dtype="float32", always_2d=True)
    wav = torch.from_numpy(data.T)
    if sr != SAMPLE_RATE:
        wav = AF.resample(wav, sr, SAMPLE_RATE)
    wav = wav.mean(0, keepdim=True)
    found = []
    step, size = (SPOT_WINDOW_S - SPOT_OVER_S) * SAMPLE_RATE, SPOT_WINDOW_S * SAMPLE_RATE
    for at in range(0, max(1, wav.shape[1] - SPOT_OVER_S * SAMPLE_RATE), step):
        piece = wav[:, at:at + size]
        if piece.shape[1] < SAMPLE_RATE // 5:
            continue
        with torch.inference_mode():
            emission, _ = MODEL(piece)
        ratio = piece.shape[1] / emission.shape[1] / SAMPLE_RATE
        heard = emission[0].numpy().astype("float64")
        heard[:, DICT[STAR]] = -1e9
        alike = heard.copy()
        for group in ALIKE:
            ids = [DICT[c] for c in group]
            best = heard[:, ids].max(1) - ALIKE_COSTS
            for i in ids:
                alike[:, i] = np.maximum(alike[:, i], best)
        for n, name in enumerate(names):
            for a, b, cost in spot_one(heard, alike, name, most, ratio):
                found.append([n, at / SAMPLE_RATE + a * ratio, at / SAMPLE_RATE + b * ratio, cost])
    # One in the overlap of two windows is heard in both.
    out = []
    for f in sorted(found, key=lambda x: x[3]):
        if not any(f[0] == o[0] and f[1] < o[2] + 0.1 and f[2] > o[1] - 0.1 for o in out):
            out.append(f)
    return {"ok": True, "found": [[n, round(a, 3), round(b, 3), round(float(c), 3)] for n, a, b, c in sorted(out, key=lambda x: x[1])]}


def spot_one(heard, alike, name, most, ratio):
    letters = [DICT[c] for c in name.lower() if c in DICT and c not in ("-", STAR)]
    if len(letters) < 2:
        return []
    blank = 0
    # Each letter, with a gap allowed between any two and needed between two of the same.
    states, needed = [letters[0]], [False]
    for was, now in zip(letters, letters[1:]):
        states += [blank, now]
        needed += [was == now, False]
    cost = np.minimum(heard.max(1)[:, None] - alike[:, states], LETTER_MOST)
    # No longer than somebody takes to say it slowly.
    longest = int((0.25 + 0.12 * len(letters)) / ratio)
    T, S = cost.shape
    so_far, since = np.full(S, np.inf), np.zeros(S, dtype=int)
    ends, starts = np.full(T, np.inf), np.zeros(T, dtype=int)
    for t in range(T):
        nxt, frm = so_far.copy(), since.copy()
        if so_far[0] > 0:
            nxt[0], frm[0] = 0.0, t
        for j in range(1, S):
            if so_far[j - 1] < nxt[j]:
                nxt[j], frm[j] = so_far[j - 1], since[j - 1]
            if j >= 2 and j % 2 == 0 and not needed[j - 1] and so_far[j - 2] < nxt[j]:
                nxt[j], frm[j] = so_far[j - 2], since[j - 2]
        nxt = nxt + cost[t]
        nxt[t - frm > longest] = np.inf
        so_far, since = nxt, frm
        ends[t], starts[t] = so_far[-1] / len(letters), since[-1]
    out = []
    while True:
        t = int(ends.argmin())
        if not ends[t] <= most:
            return out
        a = starts[t]
        out.append((a, t + 1, ends[t]))
        # Every other way of hearing the same one goes with it.
        ends[(np.arange(T) >= a) & (starts <= t)] = np.inf


for line in sys.stdin:
    line = line.strip()
    if not line:
        continue
    try:
        job = json.loads(line)
        result = spot(job["wav"], job["spot"], job.get("most", 1.0)) if job.get("spot") else quote(job["wav"], job["words"]) if job.get("quote") else align(job["wav"], job["words"])
    except Exception as e:  # noqa: BLE001 — one bad window must not end the process
        result = {"ok": False, "error": f"{type(e).__name__}: {e}"}
    print(json.dumps(result), flush=True)
