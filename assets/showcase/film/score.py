import sys, wave
import numpy as np

SR = 48000
secs, out = float(sys.argv[1]), sys.argv[2]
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

length = 2.4
t = np.arange(int(length * SR)) / SR
size = 2 ** int(np.ceil(np.log2(len(wet) + len(t))))
mix = dry.copy()
for c in range(2):
    ir = lowpass(rng.normal(size=len(t)), 4200) * np.exp(-6.2 * t / length) * np.minimum(1, t / 0.012)
    ir /= np.sqrt((ir ** 2).sum())
    mix[:, c] += np.fft.irfft(np.fft.rfft(wet[:, c], size) * np.fft.rfft(ir, size), size)[: len(wet)]
mix = mix[:N]
t = np.arange(N) / SR
mix *= (np.minimum(1, t / 0.05) * np.sin(np.pi / 2 * np.clip((secs - t) / 2.4, 0, 1)))[:, None]
mix = np.tanh(mix / np.percentile(np.abs(mix), 99.5) * 0.6)
mix *= 0.85 / np.abs(mix).max()
with wave.open(out, "wb") as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((mix * 32767).astype("<i2").tobytes())
