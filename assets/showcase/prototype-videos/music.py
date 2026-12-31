# PROTOTYPE. A synthesised 120 bpm track (own work, no samples): python music.py <seconds> <out.wav> <soft|drive> [drop second]
import sys, wave
import numpy as np
SR = 44100
secs, out, mood = float(sys.argv[1]), sys.argv[2], sys.argv[3]
drop = float(sys.argv[4]) if len(sys.argv) > 4 else 4.0
n = int(SR * (secs + 1)); rng = np.random.default_rng(7)
L, R = np.zeros(n), np.zeros(n)
def put(sig, at, gain=1.0, pan=0.0):
    i = int(at * SR)
    if i >= n: return
    sig = sig[: n - i]
    L[i:i+len(sig)] += sig * gain * (1 - max(0, pan)); R[i:i+len(sig)] += sig * gain * (1 + min(0, pan))
def t(d): return np.arange(int(d * SR)) / SR
def hz(m): return 440 * 2 ** ((m - 69) / 12)
def kick(): x = t(.32); return np.sin(2*np.pi*(48*x + 9*(1-np.exp(-x*32)))) * np.exp(-x*11)
def clap(): x = t(.2); s = rng.standard_normal(len(x)); s = s - np.convolve(s, np.ones(12)/12, "same"); return s * np.exp(-x*24) * .5
def hat(): x = t(.05); s = np.diff(rng.standard_normal(len(x)+1)); return s * np.exp(-x*90) * .3
def koto(m, d=1.6):
    p = int(SR / hz(m)); b = rng.uniform(-1, 1, p); y = np.empty(int(d*SR))
    for i in range(0, len(y), p):
        k = min(p, len(y)-i); y[i:i+k] = b[:k]; b = .4975 * (b + np.roll(b, 1))
    return y * np.minimum(1, np.arange(len(y))[::-1] / 2000)
def bass(m, d): x = t(d); return np.tanh(1.6*np.sin(2*np.pi*hz(m)*x)) * np.minimum(1, x*200) * np.exp(-x*3.5)
def pad(ms, d):
    x = t(d); e = np.minimum(1, x/.5) * np.minimum(1, (d-x)/.4)
    return sum(np.sin(2*np.pi*hz(m)*x + k) + .5*np.sin(2*np.pi*hz(m)*1.004*x) for k, m in enumerate(ms)) * e / len(ms)
B = .5
chords = [(38, [62, 65, 69]), (34, [58, 65, 70]), (41, [60, 65, 69]), (36, [60, 64, 67])]
riff = [74, 81, 79, 74, 77, 74, 72, 69, 74, 81, 84, 81, 79, 77, 74, 72]
last = secs - 2.5
for bar in range(int(secs / 2) + 1):
    at = bar * 2; root, ch = chords[bar % 4]
    if at >= last: break
    put(pad(ch, 2.3), at, .13)
    hot = at >= drop
    for q in range(8):
        w = at + q * .25
        if w >= last: break
        if mood == "drive" or q % 2 == 0: put(koto(riff[(bar % 2) * 8 + q]), w, .30 if hot else .2, .35 if q % 2 else -.35)
        if hot:
            put(hat(), w, .5 if q % 2 else .25, .2)
            if q % 2 == 0: put(kick(), w, .85 if mood == "drive" else .5)
            if q in (2, 6) and mood == "drive": put(clap(), w, .55)
            if q in (0, 3, 6): put(bass(root, .45), w, .42)
if drop > 1:
    x = t(1.0); put(rng.standard_normal(len(x)) * (x ** 3) * .12, drop - 1.0)
put(kick(), last, 1.0); put(pad([50, 62, 69, 74], 3), last, .3)
for k, m in enumerate([62, 69, 74, 81]): put(koto(m, 2.8), last + k * .06, .4)
mix = np.stack([L, R], 1)[: int(secs * SR)]
mix[-int(.8*SR):] *= np.linspace(1, 0, int(.8*SR))[:, None]
mix = np.tanh(mix * 1.15); mix *= .89 / np.abs(mix).max()
with wave.open(out, "wb") as f: f.setnchannels(2); f.setsampwidth(2); f.setframerate(SR); f.writeframes((mix * 32767).astype("<i2").tobytes())
