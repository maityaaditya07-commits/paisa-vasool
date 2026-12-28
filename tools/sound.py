"""Sound for the demo video, made from nothing but arithmetic: coins landing, keys, clicks and one soft chord.
    .venv/bin/python tools/sound.py sounds.json out.wav"""
import json, sys, wave
import numpy as np

S = json.load(open(sys.argv[1])); SR = 48000; N = int(S["length"] * SR); mix = np.zeros((N + SR * 3, 2)); rng = np.random.default_rng(4)

def add(t, x, gain, pan=0.0):
    i = max(0, int(t * SR)); j = min(len(mix), i + len(x)); a = (pan + 1) * np.pi / 4
    mix[i:j, 0] += gain * np.cos(a) * x[: j - i]; mix[i:j, 1] += gain * np.sin(a) * x[: j - i]

def tone(parts, dur, attack=0.0006):
    """Sum of (frequency, loudness, decay time)."""
    t = np.arange(int(dur * SR)) / SR; x = sum(a * np.sin(2 * np.pi * f * t + rng.uniform(0, 6.28)) * np.exp(-t / d) for f, a, d in parts)
    return x * np.clip(t / attack, 0, 1) * np.clip((dur - t) / 0.01, 0, 1)

# a struck metal disc rings at uneven intervals, which is what makes it a coin and not a bell
def coin(base):
    return tone([(base * r, a, d) for r, a, d in ((1, 1, .055), (1.71, .7, .04), (2.36, .55, .03), (3.18, .35, .02), (4.4, .22, .012))], 0.22)
COINS = [coin(b) for b in np.linspace(2100, 3300, 24)]
lands = np.sort(np.array(S["coins"])); last = -1.0
bins = np.round(lands / 0.012).astype(int)                       # many coins in one instant are one louder clink
for b, n in zip(*np.unique(bins, return_counts=True)):
    if rng.random() < min(1, 0.30 + n * 0.12): add(b * 0.012 + rng.uniform(0, .01), COINS[rng.integers(24)], 0.012 * min(3.2, n ** 0.6) * rng.uniform(.5, 1), rng.uniform(-.7, .7))
KEY = [np.convolve(rng.normal(0, 1, int(.012 * SR)) * np.exp(-np.arange(int(.012 * SR)) / (.0024 * SR)), np.ones(9) / 9, "same") for _ in range(8)]
for k, t in enumerate(S["keys"]):
    if k % 2 == 0: add(t, KEY[rng.integers(8)], 0.030 * rng.uniform(.6, 1), -0.35)
for t in S["clicks"]: add(t, tone([(1500, 1, .006), (420, .8, .012)], .06), 0.10); add(t + .07, tone([(1900, 1, .004)], .03), 0.05)
for t in S["replies"]: add(t, tone([(660, 1, .16), (990, .45, .12)], .5, .008), 0.030, -.2)
def swell(notes, dur, attack): return tone([(f * m, a / m ** 1.6, dur / 3.2) for f in notes for m, a in ((1, 1), (2, .5), (3, .22))], dur, attack)
t0, t1 = S["hold"]; tt = np.arange(int((t1 - t0) * SR)) / SR; rise = np.sin(2 * np.pi * (150 * tt + 60 * tt ** 2)) * (tt / tt[-1]) ** 1.5; add(t0, rise, 0.045)
add(t1, swell([293.7, 440, 587.3, 740], 3.0, .012), 0.045); add(0.9, swell([146.8, 220, 293.7, 440], 4.5, .5), 0.030); add(S["panels"][1] + 1.6, swell([146.8, 220, 293.7, 370, 440], 7.5, .8), 0.034)
# a touch of room
d = int(.029 * SR); e = int(.047 * SR); wet = np.zeros_like(mix); wet[d:, 0] += .22 * mix[:-d, 1]; wet[e:, 1] += .18 * mix[:-e, 0]; mix = (mix + wet)[:N]
fade = np.clip((S["length"] - np.arange(N) / SR) / 1.2, 0, 1)[:, None]; mix = np.tanh(mix * fade * 1.4); peak = np.abs(mix).max(); mix *= 0.5 / peak
with wave.open(sys.argv[2], "wb") as w: w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((mix * 32767).astype("<i2").tobytes())
print(f"{len(lands)} coins, {len(S['keys'])} keys, peak before levelling {peak:.2f}, loudness {20 * np.log10(np.sqrt((mix ** 2).mean())):.1f} dB")
