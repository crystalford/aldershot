"""
WHAT SOMEBODY SAYS, MADE INTO THE MUSIC (src/film-rant.ts, decision 259).

  python rant.py ask.json out.f32     writes two channels of 48 kHz floats
  prints {"ok": true, "bpm": 96.5, "hits": {...}}

ask: {"clip": file, "from": s, "to": s, "long": s, "starts": s, "ends": s, "talk": [[a, b], …], "seed": n}

Nothing in it is a drum. The low knock is the heaviest thump in what they did,
a hand on a desk or a hard B; the crack is their sharpest T or K; the ticks are
their S; a word or two of theirs comes back where nobody else is talking; and
the chord under it is one vowel of theirs held for ever. The tempo is the one
they were already talking at, and the beat lands on their own stresses, so it
starts while they are still going and nobody can say when it became music.
"""
import json
import subprocess
import sys

import numpy as np

SR = 48000
HOP = 240
UP, UNDER = 0.72, 0.3


def read(ask):
    a, b = float(ask["from"]), float(ask["to"])
    raw = subprocess.run(["ffmpeg", "-hide_banner", "-nostdin", "-v", "error", "-ss", f"{a:.3f}", "-t", f"{b - a:.3f}", "-i", ask["clip"], "-vn", "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"], capture_output=True, timeout=120).stdout
    x = np.frombuffer(raw, np.float32).astype(np.float64)
    if len(x) < SR * 2:
        raise ValueError("there isn't enough of it")
    return x / max(1e-6, np.percentile(np.abs(x), 99.8))


def band(x, lo, hi):
    f = np.fft.rfft(x)
    hz = np.fft.rfftfreq(len(x), 1 / SR)
    g = 1 / (1 + (np.maximum(lo, 1) / np.maximum(hz, 1e-3)) ** 6) / (1 + (hz / hi) ** 6)
    return np.fft.irfft(f * np.sqrt(g), len(x))


def level(x):
    n = len(x) // HOP
    return np.sqrt((x[: n * HOP].reshape(n, HOP) ** 2).mean(1) + 1e-12)


def rises(e):
    """How much each moment is louder than the forty thousandths of a second before it."""
    l = np.log(e + 1e-3)
    was = np.stack([np.roll(l, k) for k in range(2, 9)]).mean(0)
    r = np.maximum(0, l - was)
    r[:9] = 0
    return r


def peaks(r, gap):
    out = []
    for i in np.argsort(-r):
        if r[i] <= 0:
            break
        if all(abs(i - j) >= gap for j in out):
            out.append(i)
    return out


def tempo(r):
    """Beats a minute, and where a beat falls, by what fits the stresses of the second half of it."""
    n = len(r)
    w = r * np.linspace(0.4, 1, n)
    w = np.convolve(w, np.hanning(9) / 4, "same")
    best = (-1, 96, 0)
    for bpm in np.arange(84, 118.1, 0.5):
        step = 60 / bpm * SR / HOP / 2
        for ph in np.linspace(0, 2 * step, 24, endpoint=False):
            on = np.arange(ph, n - 1, step)
            k = on.astype(int)
            s = w[k[0::2]].mean() + 0.5 * w[k[1::2]].mean()
            if s > best[0]:
                best = (s, bpm, ph * HOP / SR)
    return best[1], best[2]


def cut(x, at, long, fade=0.25, lead=0.004):
    a = max(0, int((at - lead) * SR))
    y = x[a : a + int(long * SR)].copy()
    y = np.pad(y, (0, int(long * SR) - len(y)))
    n = len(y)
    f = int(n * fade)
    y[-f:] *= np.cos(np.linspace(0, np.pi / 2, f)) ** 2
    k = min(n, int(0.002 * SR))
    y[:k] *= np.linspace(0, 1, k)
    return y


def norm(y, to=1.0):
    return y * to / max(1e-9, np.abs(y).max())


def slower(y, k):
    return np.interp(np.arange(0, len(y) - 1, k), np.arange(len(y)), y)


def held(x, at, long, seed, semis=0.0):
    """A vowel held: its own colours, over and over, never twice the same way round."""
    n = 8192
    a = int(np.clip(at * SR - n / 2, 0, len(x) - n))
    m = np.abs(np.fft.rfft(x[a : a + n] * np.hanning(n)))
    k = 2 ** (semis / 12)
    m = np.interp(np.arange(len(m)) / k, np.arange(len(m)), m, right=0)
    rng, out, h = np.random.default_rng(seed), np.zeros(int(long * SR) + 2 * n), n // 4
    w = np.hanning(n)
    for i in range(0, int(long * SR) + n, h):
        out[i : i + n] += np.fft.irfft(m * np.exp(2j * np.pi * rng.random(len(m))), n) * w
    return out[n // 2 : n // 2 + int(long * SR)]


def made(ask):
    x = read(ask)
    rng = np.random.default_rng(int(ask.get("seed", 1)))
    low, mid, high = band(x, 35, 180), band(x, 250, 3000), band(x, 4500, 14000)
    el, em, eh, ea = level(low), level(mid), level(high), level(x)
    m = min(len(el), len(em), len(eh), len(ea))
    el, em, eh, ea = el[:m], em[:m], eh[:m], ea[:m]
    bpm, ph = tempo(rises(ea))
    t = lambda i: i * HOP / SR
    last = (len(x) / SR) - 0.45
    ok = lambda l: [i for i in l if 0.05 < t(i) < last]
    # The knock: most of the low in it, and sharp.
    knock = max(ok(peaks(rises(el), 20))[:40] or [20], key=lambda i: el[i : i + 16].max() * min(1.5, rises(el)[i]) / (0.2 + eh[i : i + 16].max()))
    crack = max(ok(peaks(rises(eh), 20))[:40] or [20], key=lambda i: rises(eh)[i] * (eh[i : i + 10].max() + 0.5 * em[i : i + 10].max()))
    ticks = [i for i in ok(peaks(rises(eh), 24))[:30] if abs(i - crack) > 40][:4] or [crack]
    stress = [i for i in ok(peaks(rises(em) * em, 70))[:8]]
    kick = norm(slower(band(np.pad(cut(x, t(knock), 0.2, 0.7), (0, SR // 10)), 30, 900), 0.55))
    n = len(kick)
    tt = np.arange(n) / SR
    kick = norm(0.75 * kick + 0.8 * np.sin(2 * np.pi * (46 * tt + 3.2 * (1 - np.exp(-tt * 34)))) * np.exp(-tt * 13) * np.minimum(1, tt / 0.002))
    snare = norm(band(np.pad(cut(x, t(crack), 0.15, 0.85), (0, SR // 20)), 180, 13000))
    hats = [norm(band(cut(x, t(i), 0.055, 0.8), 5000, 15000)) for i in ticks]
    words = [norm(band(cut(x, t(i), 0.26, 0.3), 140, 7000)) for i in stress] or [snare]
    # The vowel: loud, in the middle, steady, with little hiss.
    steady = np.array([em[i : i + 30].mean() / (0.05 + em[i : i + 30].std() * 4 + eh[i : i + 30].mean() * 3) if t(i) < last else 0 for i in range(m)])
    v = t(int(np.argmax(steady))) + 0.07

    L = float(ask["long"])
    N = int(L * SR)
    beats, chops, pad = np.zeros((2, N + SR)), np.zeros((2, N + SR)), np.zeros((2, N))
    starts, ends = float(ask["starts"]), float(ask["ends"])

    def put(to, y, at, gain, pan=0.0):
        a = int(round(at * SR))
        if a < 0 or a + len(y) > to.shape[1]:
            return
        to[0, a : a + len(y)] += y * gain * np.cos((pan + 1) * np.pi / 4) * 1.414
        to[1, a : a + len(y)] += y * gain * np.sin((pan + 1) * np.pi / 4) * 1.414

    six = 60 / bpm / 4
    # The first bar line: on the beat nearest to where it is asked to start.
    first = ph + np.ceil((starts - ph) / (six * 4) - 0.25) * six * 4
    bars = max(1, int((L - first) / (six * 16)) + 1)
    pick = rng.permutation(len(words))
    riff = [(3, 0), (6, 1), (11, 0), (14, 2)]
    for b in range(bars):
        t0 = first + b * six * 16
        over = t0 - ends
        full = min(1.0, max(0.0, (b + 0.5) / 4)) if over < 0 else 1.0
        for s in range(16):
            at = t0 + s * six + (six * 0.14 if s % 2 else 0)
            if at > L:
                break
            hard = 1.0 if s % 4 == 0 else 0.78
            if s in (0, 10) or (s == 7 and b % 2 == 1):
                put(beats, kick, at, 0.95 * hard * (0.35 + 0.65 * full))
            if s in (4, 12):
                put(beats, snare, at, 0.8 * (0.25 + 0.75 * full))
            if s % 2 == 0 or (b % 4 == 3 and s > 11):
                put(beats, hats[(s // 2 + b) % len(hats)], at, 0.2 * (1.0 if s % 4 == 2 else 0.6), 0.35 if s % 4 else -0.35)
        for s, k in riff[: 2 if b % 2 == 0 else 4]:
            y = words[pick[(k + (b // 2)) % len(pick)]]
            if b % 4 == 3 and s == 14:
                for j in range(4):
                    put(chops, y[: int(six / 2 * SR)] * np.linspace(1, 0.2, int(six / 2 * SR)), t0 + 14 * six + j * six / 2, 0.3 + 0.07 * j, 0.25 * (-1) ** j)
            else:
                put(chops, y, t0 + s * six, 0.42, 0.3 * (-1) ** k)
    for k, (semi, gain, pan) in enumerate([(-12, 0.5, 0), (0, 0.42, -0.5), (7, 0.24, 0.5), (-5, 0.2, 0.15)]):
        y = norm(band(held(x, v, L, k + 7, semi), 60, 1100))
        put2 = np.stack([y * np.cos((pan + 1) * np.pi / 4), y * np.sin((pan + 1) * np.pi / 4)]) * 1.414
        pad += put2[:, :N] * gain
    u = np.arange(N) / SR
    pad *= 0.3 * np.clip((u - starts) / max(2.0, ends - starts + 2), 0, 1) ** 1.5
    # Their own words are only heard again where nobody is talking: two people at once is a noise.
    talk = np.zeros(N)
    for a, b in ask.get("talk", []):
        talk[int(max(0, a - 0.05) * SR) : int(max(0, b + 0.05) * SR)] = 1
    k = int(0.25 * SR)
    talk = np.convolve(talk, np.ones(k) / k, "same")
    # It breathes with the knock.
    hits = np.convolve(np.abs(beats[:, :N]).max(0), np.exp(-np.arange(int(0.12 * SR)) / (0.04 * SR)) / 900, "full")[:N]
    out = beats[:, :N] + chops[:, :N] * (1 - talk) + pad * (1 - np.clip(hits, 0, 0.5))
    come = np.clip((u - first + 0.02) / max(0.5, ends - first), 0, 1)
    out *= 0.25 + 0.75 * come ** 0.8
    out[:, : int(max(0, first - 0.01) * SR)] = pad[:, : int(max(0, first - 0.01) * SR)]
    out = np.tanh(out * 1.15) / 1.15
    out *= 10 ** (-16 / 20) / max(1e-6, np.sqrt((out[:, int(min(ends, L * 0.6) * SR) :] ** 2).mean()))
    # Under somebody talking it is low enough to hear every word, and up where nobody is.
    out = np.clip(out, -0.97, 0.97) * (UP - (UP - UNDER) * talk)
    # It stops dead: nothing rings on.
    f = int(0.012 * SR)
    out[:, -f:] *= np.linspace(1, 0, f)
    return out.astype(np.float32), {"bpm": round(float(bpm), 1), "first": round(float(first), 3), "knock": round(t(knock), 2), "crack": round(t(crack), 2), "vowel": round(v, 2), "words": [round(t(i), 2) for i in stress]}


if __name__ == "__main__":
    try:
        with open(sys.argv[1]) as f:
            out, said = made(json.load(f))
        out.T.reshape(-1).tofile(sys.argv[2])
        print(json.dumps({"ok": True, **said}))
    except Exception as e:  # said to the caller, which says it to the job
        print(json.dumps({"ok": False, "error": str(e)[:200]}))
        sys.exit(1)
