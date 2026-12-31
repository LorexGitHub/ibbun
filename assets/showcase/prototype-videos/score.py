# PROTOTYPE. Synthesised music, no samples: python score.py <seconds> <out.wav> <piano|lofi|strings|ambient>
import sys, wave
import numpy as np

SR = 48000
secs, out, style = float(sys.argv[1]), sys.argv[2], sys.argv[3]
N = int(secs * SR)
rng = np.random.default_rng(7)
dry, wet = np.zeros((N + SR * 8, 2)), np.zeros((N + SR * 8, 2))
hz = lambda m: 440 * 2 ** ((m - 69) / 12)

def lowpass(x, cut, width=0.5):
    f = np.fft.rfftfreq(len(x), 1 / SR)
    return np.fft.irfft(np.fft.rfft(x) / (1 + (f / cut) ** (2 / width)), len(x))

def put(x, t, gain, pan=0.0, send=0.3):
    i = max(0, int(t * SR))
    if i >= N: return
    x = x[: len(dry) - i]
    lr = np.stack([x * np.sqrt((1 - pan) / 2), x * np.sqrt((1 + pan) / 2)], 1) * gain
    dry[i : i + len(x)] += lr
    wet[i : i + len(x)] += lr * send

def piano(m, dur=4.0, soft=1.0):
    t = np.arange(int(dur * SR)) / SR
    f = hz(m)
    x = np.zeros_like(t)
    for k in range(1, 9):
        fk = k * f * np.sqrt(1 + 0.0004 * k * k)
        if fk > 9000: break
        amp = np.exp(-0.62 * soft * (k - 1)) / k ** 0.4
        decay = (0.55 + 0.35 * k) * (f / 260) ** 0.45
        for d in (-0.0004, 0.0004):
            x += amp * np.sin(2 * np.pi * fk * (1 + d) * t + k) * (0.75 * np.exp(-decay * t * 1.6) + 0.25 * np.exp(-decay * t * 0.45))
    felt = lowpass(rng.normal(size=len(t)), 500) * np.exp(-t * 70) * 0.25
    x = (x + felt) * np.minimum(1, t / 0.006)
    return x * np.minimum(1, (dur - t) / 0.3) * 0.3

def rhodes(m, dur):
    t = np.arange(int((dur + 0.4) * SR)) / SR
    f = hz(m)
    mod = 1.1 * np.exp(-t * 3.5) * np.sin(2 * np.pi * f * t)
    x = np.sin(2 * np.pi * f * t + mod) + 0.12 * np.sin(2 * np.pi * 4 * f * t) * np.exp(-t * 9)
    return x * np.exp(-t * 0.9) * np.minimum(1, t / 0.008) * np.clip((dur + 0.4 - t) / 0.4, 0, 1) * (1 + 0.12 * np.sin(2 * np.pi * 4.2 * t))

def pluck(m, dur=3.5, bright=0.5):
    f = hz(m)
    # why: the averaging loop delays by half a sample, so the period is shortened to stay in tune
    period = SR / f - 0.5
    n = int(period)
    frac = period - n
    total = int(dur * SR)
    burst = lowpass(np.concatenate([rng.uniform(-1, 1, n + 1), np.zeros(256)]), 1500 + 5000 * bright)[: n + 1]
    burst -= burst.mean()
    y = np.zeros(total + n + 2)
    y[: n + 1] = burst
    loss = 0.5 ** (1 / (f * 0.9))
    for s in range(n + 2, len(y), n - 1):
        e = min(len(y), s + n - 1)
        a = np.arange(s, e)
        line = lambda i: (1 - frac) * y[i - n] + frac * y[np.maximum(0, i - n - 1)]
        prev = np.empty(e - s)
        cur = line(a)
        prev[1:] = cur[:-1]
        prev[0] = (1 - frac) * y[s - 1 - n] + frac * y[max(0, s - 2 - n)]
        y[s:e] = loss * 0.5 * (cur + prev)
    t = np.arange(total) / SR
    x = y[:total] * np.clip((dur - t) / 0.3, 0, 1)
    return x / (np.abs(x).max() + 1e-9)

def pad(ms, dur, cut=900):
    t = np.arange(int(dur * SR)) / SR
    x = np.zeros_like(t)
    for m in ms:
        for d in (-0.07, 0.0, 0.06):
            f = hz(m + d)
            for k in range(1, 7):
                x += np.sin(2 * np.pi * f * k * t + rng.uniform(0, 6)) / k ** 1.5
    env = np.sin(np.pi * np.clip(t / dur, 0, 1)) ** 0.8
    return lowpass(x, cut) * env / (3 * len(ms))

tail = 2.4
if style == "piano":
    beat = 60 / 76
    chords = [(38, [57, 61, 66, 69]), (43, [57, 59, 62, 66]), (47, [57, 62, 66, 69]), (45, [55, 59, 61, 64])]
    tune = [(0, 78), (2, 76), (3, 73), (4, 74), (7, 71), (8, 73), (10, 74), (11, 78), (12, 76), (15, 73)]
    for bar in range(int(secs / (4 * beat)) + 1):
        b0 = bar * 4 * beat
        root, notes = chords[bar % 4]
        put(piano(root, 5), b0, 0.75, -0.2, 0.35)
        for i, n in enumerate([notes[0], notes[1], notes[2], notes[3], notes[2], notes[1], notes[2], notes[1]]):
            put(piano(n, 3.5, 1.3), b0 + i * beat / 2 + rng.uniform(0, 0.012), 0.34 + 0.05 * (i == 0), -0.1 + 0.05 * i, 0.4)
    for loop in range(int(secs / (16 * beat)) + 1):
        for b, n in tune:
            if loop or b >= 4: put(piano(n, 4.5, 0.9), (loop * 16 + b) * beat + 0.01, 0.6, 0.15, 0.5)
elif style == "lofi":
    beat = 60 / 82
    chords = [(41, [57, 60, 64, 67]), (40, [55, 59, 62, 66]), (45, [55, 60, 64, 67]), (43, [53, 57, 60, 64])]
    swing = lambda e: (e // 2 + (0.6 if e % 2 else 0)) * beat
    t = np.arange(int(0.35 * SR)) / SR
    kick = np.sin(2 * np.pi * (48 * t + 5.5 * (1 - np.exp(-t * 28)))) * np.exp(-t * 11)
    noise = rng.normal(size=len(t))
    snare = lowpass(noise, 3200) * np.exp(-t * 24) * 0.5 + np.sin(2 * np.pi * 185 * t) * np.exp(-t * 30) * 0.4
    hat = (noise - lowpass(noise, 3500)) * np.exp(-t * 75)
    for bar in range(int(secs / (4 * beat)) + 1):
        b0 = bar * 4 * beat
        root, notes = chords[bar % 4]
        for at, d, g in ((0, 2.3, 0.2), (2.6, 1.2, 0.14)):
            for i, n in enumerate(notes): put(rhodes(n, d * beat), b0 + at * beat + i * 0.012, g, -0.25 + i * 0.16, 0.35)
        for at, n in ((0, root), (1.6, root), (2.6, root + 7)):
            tt = np.arange(int(1.1 * beat * SR)) / SR
            put(np.sin(2 * np.pi * hz(n) * tt) * np.exp(-tt * 2) * np.minimum(1, tt / 0.01) * np.clip((tt[-1] - tt) / 0.05, 0, 1), b0 + at * beat, 0.5, 0, 0.02)
        if bar:
            for b in (0, 2.6): put(kick, b0 + b * beat, 0.6, 0, 0.03)
            for b in (1, 3): put(snare, b0 + b * beat, 0.42, 0, 0.2)
            for e in range(8): put(hat, b0 + swing(e), 0.14 if e % 2 else 0.2, 0.2, 0.08)
        for at, n in (((1.0, 76), (1.6, 79), (3.0, 74)), ((0.6, 71), (2.0, 74)), ((1.0, 72), (1.6, 76), (2.6, 79)), ((0.6, 76), (3.0, 72)))[bar % 4]:
            if bar > 1: put(rhodes(n, 1.3 * beat), b0 + at * beat, 0.15, 0.3, 0.6)
elif style == "strings":
    beat = 60 / 92
    phrases = [[(0, 74), (1, 76), (1.5, 79), (2, 81), (3.5, 79)], [(0, 76), (1, 74), (1.5, 71), (2, 69)], [(0, 71), (0.5, 74), (1, 76), (2, 79), (3, 76)], [(0, 74), (1.5, 71), (2, 74)]]
    lows = [(50, 57), (45, 52), (43, 50), (50, 57)]
    for bar in range(int(secs / (4 * beat)) + 1):
        b0 = bar * 4 * beat
        lo, hi = lows[bar % 4]
        put(pluck(lo, 4, 0.25), b0, 0.42, -0.3, 0.3)
        for b, n in ((1, hi), (2, lo + 12), (3, hi)): put(pluck(n, 3, 0.25), b0 + b * beat, 0.24, -0.2, 0.35)
        if bar:
            for b, n in phrases[(bar - 1) % 4]:
                put(pluck(n, 3.2, 0.55), b0 + b * beat + rng.uniform(0, 0.01), 0.4, 0.2, 0.5)
        if bar % 2 == 0: put(pad([lo + 12, hi + 12], 8 * beat + 1, 700), b0, 0.22, 0, 0.5)
else:
    tail = 3.5
    step = 5.0
    chords = [[45, 57, 64, 68, 71], [42, 57, 61, 64, 68], [38, 57, 62, 66, 69], [40, 56, 59, 64, 66]]
    bells = [[76, 83], [73, 80], [78, 81], [76, 71]]
    for bar in range(int(secs / step) + 2):
        put(pad(chords[bar % 4], step * 2, 1000), (bar - 0.6) * step, 0.7, 0, 0.6)
        for i, n in enumerate(bells[bar % 4]):
            put(piano(n, 5, 1.6), bar * step + 0.6 + i * 1.9, 0.4, 0.4 - 0.8 * i, 1.0)

length = {"piano": 2.4, "lofi": 1.2, "strings": 2.2, "ambient": 5.0}[style]
t = np.arange(int(length * SR)) / SR
size = 2 ** int(np.ceil(np.log2(len(wet) + len(t))))
mix = dry.copy()
for c in range(2):
    ir = lowpass(rng.normal(size=len(t)), 4200) * np.exp(-6.2 * t / length) * np.minimum(1, t / 0.012)
    ir /= np.sqrt((ir ** 2).sum())
    mix[:, c] += np.fft.irfft(np.fft.rfft(wet[:, c], size) * np.fft.rfft(ir, size), size)[: len(wet)]
mix = mix[:N]
if style == "lofi": mix = np.stack([lowpass(mix[:, c], 9000) for c in range(2)], 1)
t = np.arange(N) / SR
mix *= (np.minimum(1, t / 0.05) * np.sin(np.pi / 2 * np.clip((secs - t) / tail, 0, 1)))[:, None]
mix = np.tanh(mix / np.percentile(np.abs(mix), 99.5) * 0.6)
mix *= 0.85 / np.abs(mix).max()
with wave.open(out, "wb") as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((mix * 32767).astype("<i2").tobytes())
