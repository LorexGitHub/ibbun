// PROTOTYPE. Cuts the takes into a video: node render.mjs <a|b|c> [second ...]   (seconds: write stills instead)
import { chromium } from "@playwright/test";
import { execFileSync, spawn } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { VIDEOS as LESSONS } from "./edits.mjs";
import { ADS } from "./ads.mjs";
import { STYLES } from "./styles.mjs";

const VIDEOS = { ...LESSONS, ...ADS, ...STYLES };
const FPS = 30;
const FADE = 0.3;
const [name, ...stills] = process.argv.slice(2);
const video = VIDEOS[name];
const takes = {};
const takeOf = (n) => (takes[n] ??= (() => {
  const t = JSON.parse(readFileSync(`target/video/takes/${n}/take.json`));
  const zero = t.frames[0].at;
  for (const x of [...t.frames, ...t.events]) x.at -= zero;
  return { ...t, dir: resolve(`target/video/takes/${n}`) };
})());
const timeIn = (take, at) => {
  if (at === 1e9) return take.frames.at(-1).at;
  if (typeof at === "number") return at;
  const [, label, plus] = at.match(/^(.*?)([+-][\d.]+)?$/);
  const event = take.events.find((e) => e.mark === label || e.click === label);
  if (!event) throw new Error(`no "${label}" in take`);
  return event.at + Number(plus ?? 0);
};
const ease = (p) => ((p = Math.min(1, Math.max(0, p))), p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2);
const mix = (a, b, p) => a + (b - a) * p;

let start = 0;
const shots = (video.shots ?? []).map((s) => {
  const take = s.take && takeOf(s.take);
  const from = take && timeIn(take, s.from);
  const to = take && timeIn(take, s.to);
  const speed = s.speed ?? 1;
  const dur = s.dur ?? (to - from) / speed;
  const shot = { ...s, take, from, to, speed, dur, start, end: start + dur };
  start += dur;
  return shot;
});
const wall = video.cells && (() => {
  let t = video.intro.dur + video.overview;
  const cells = video.cells.map((c) => {
    const arrive = t + video.move;
    t = arrive + c.hold;
    return { ...c, x: c.col * 1460, y: c.row * 960, leave: t, arrive, parts: c.parts.map((p) => ({ ...p, take: takeOf(p.take), from: timeIn(takeOf(p.take), p.from) })) };
  });
  return { cells, out: t, end: t + video.move + 1.6 };
})();
const total = wall ? wall.end + video.outro.dur : start;
const frameAt = (take, t) => {
  let lo = 0, hi = take.frames.length - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (take.frames[m].at <= t) lo = m; else hi = m - 1; }
  return `file://${take.dir}/${take.frames[lo].file}`;
};
const full = (size) => ({ x: size.width / 2, y: size.height / 2, w: size.width });
const camAt = (shot, t) => {
  const size = shot.take.size;
  const keys = (shot.cam ?? [[0, null]]).map(([at, c]) => [at, c ?? full(size)]);
  let cam = keys[0][1];
  for (const [i, [at, to]] of keys.entries()) if (i > 0) { const p = ease((t - at) / 0.9); cam = { x: mix(cam.x, to.x, p), y: mix(cam.y, to.y, p), w: mix(cam.w, to.w, p) }; }
  const box = shot.win ?? video.win;
  const h = (cam.w * box.h) / box.w;
  return { w: cam.w, x: Math.min(size.width - cam.w / 2, Math.max(cam.w / 2, cam.x)), y: Math.min(size.height - h / 2, Math.max(h / 2, cam.y)) };
};
const sourceTime = (shot, t) => Math.min(shot.to, shot.from + t * shot.speed);
const cursorAt = (shot, now) => {
  const clicks = shot.take.events.filter((e) => e.click && e.at > shot.from - 3 && e.at < shot.to + 3);
  if (!clicks.length || shot.cursor === false) return null;
  const mid = ({ box }) => ({ x: box.x + box.w / 2, y: box.y + Math.min(box.h / 2, 60) });
  const next = clicks.find((c) => c.at >= now);
  const last = clicks.filter((c) => c.at < now).at(-1);
  const a = last ? mid(last) : { x: mid(next).x + 120, y: mid(next).y + 160 };
  const b = next ? mid(next) : a;
  const p = next ? ease((now - (next.at - 0.85)) / 0.75) : 0;
  const since = last ? now - last.at : 9;
  const press = Math.max(since < 0.35 ? 1 - since / 0.35 : 0, next && next.at - now < 0.08 ? 1 : 0);
  const alpha = Math.max(since < 1.4 ? 1 : 0, next ? ease((now - (next.at - 1.2)) / 0.4) : 0);
  return { x: mix(a.x, b.x, p), y: mix(a.y, b.y, p), press, alpha, touch: shot.take.size.width < 500 };
};
const flown = (shot, t) => {
  const win = shot.win ?? video.win;
  if (!shot.fly) return win;
  const [a, b] = shot.fly;
  const p = t / shot.dur;
  // why: a hard cut lands with a small push that settles, then the window keeps drifting
  const punch = Math.exp(-t * 9) * (shot.punch ?? 0.06);
  const into = shot.enter ? Math.min(1, t / 0.55) : 1;
  const slide = (shot.enter ?? 0) * (1 - into) ** 3;
  const v = (k, d) => mix(a[k] ?? d, b[k] ?? d, p);
  return { ...win, css: `${win.css ?? ""};opacity:${Math.min(1, into * 2)};transform:perspective(2200px) translate(${v("x", 0) + slide}px,${v("y", 0)}px) rotateX(${v("rx", 0)}deg) rotateY(${v("ry", 0)}deg) rotateZ(${v("rz", 0)}deg) scale(${v("s", 1) * (1 + punch)})` };
};
const layerOf = (shot, t, alpha) => ({ src: frameAt(shot.take, sourceTime(shot, t)), size: shot.take.size, cam: camAt(shot, t), alpha });
const wallAt = (time) => {
  const { cells, out, end } = wall;
  const all = { x: 2100, y: 1350, s: 0.365, rx: 24, rz: -5 };
  const at = (c) => ({ x: c.x + 640, y: c.y + 392, s: 1.24, rx: 0, rz: 0 });
  const stops = [{ t: 0, to: all }, ...cells.map((c) => ({ t: c.arrive - video.move, to: at(c) })), { t: out, to: { ...all, rz: 4 } }];
  const i = stops.findLastIndex((s) => time >= s.t);
  const [a, b] = [stops[Math.max(0, i - 1)].to, stops[i].to];
  const p = ease((time - stops[i].t) / video.move);
  const cam = Object.fromEntries(Object.keys(b).map((k) => [k, mix(a[k], b[k], p)]));
  cam.s = Math.exp(mix(Math.log(a.s), Math.log(b.s), p)) * (a.s === b.s ? 1 - 0.22 * Math.sin(Math.PI * p) : 1);
  if (i === 0) cam.s *= 1 + 0.02 * (time - video.intro.dur);
  const shown = cells.map((c) => {
    let t = Math.min(c.leave, Math.max(0, time - (c.arrive - video.move / 2)));
    let n = 0;
    while (n < c.parts.length - 1 && t >= c.parts[n].dur) t -= c.parts[n++].dur;
    const part = c.parts[n];
    const now = part.from + Math.min(t, part.dur) * part.speed;
    const near = time > c.arrive - video.move / 2 && time < c.leave;
    return { x: c.x, y: c.y, label: c.label, src: frameAt(part.take, now), cursor: near && part.cursor ? cursorAt({ take: part.take, from: part.from, to: part.from + part.dur * part.speed }, now) : null };
  });
  return { layers: [], html: "", key: "wall", textAlpha: 0, textRise: 0, textT: 0, win: null, wall: { cells: shown, cam, alpha: Math.min(ease((time - video.intro.dur) / 0.5), ease((end - time) / 0.4)) } };
};
const cardAt = (card, t, first) => ({ layers: [], html: card.html, key: first ? "intro" : "outro", textAlpha: Math.min(ease((t - 0.1) / 0.4), first ? ease((card.dur - t) / 0.25) : 1), textRise: 0, textT: t, win: null });
const stateAt = (time) => {
  if (wall) return time < video.intro.dur ? cardAt(video.intro, time, true) : time < wall.end ? wallAt(time) : cardAt(video.outro, time - wall.end, false);
  const i = Math.max(0, shots.findIndex((s) => time < s.end));
  const shot = shots[i];
  const t = time - shot.start;
  // why: consecutive shots with the same caption keep it on screen
  const runs = (step) => { let j = i; while (shots[j + step]?.html === shot.html) j += step; return shots[j]; };
  const [first, final] = [runs(-1), runs(1)];
  const textIn = time - first.start - (shot.textAfter ?? 0.1);
  const textAlpha = Math.min(ease(textIn / 0.4), final === shots.at(-1) ? 1 : ease((final.end - time) / 0.25));
  const base = { layers: [], html: shot.html, key: `${first.start}`, textAlpha, textRise: 14 * (1 - ease(textIn / 0.5)), textT: time - first.start, bg: shot.bg, fg: shot.fg, win: null };
  if (video.cuts) Object.assign(base, { textAlpha: 1, textRise: 0 });
  if (!shot.take) return base;
  const before = shots[i - 1];
  const fading = !video.cuts && t < FADE && before?.take && !shot.enter && !(before.take === shot.take && Math.abs(before.to - shot.from) < 0.05);
  const layers = [layerOf(shot, t, 1)];
  if (fading) layers.push(layerOf(before, before.dur, 1 - t / FADE));
  const was = before?.spot?.keep && shot.spot?.keep ? before.spot : null;
  const glide = ease(t / 0.55);
  const place = shot.spot && was ? Object.fromEntries(["x", "y", "w", "h"].map((k) => [k, mix(was[k], shot.spot[k], glide)])) : shot.spot;
  const leaving = shots[i + 1]?.spot?.keep ? 1 : ease((shot.dur - t) / 0.3);
  const spot = shot.spot && { ...place, alpha: Math.min(was ? 1 : ease(t / 0.4), leaving) };
  return { ...base, win: flown(shot, t), layers, spot, cursor: cursorAt(shot, sourceTime(shot, t)) };
};

const browser = await chromium.launch({ args: ["--allow-file-access-from-files", "--enable-gpu", "--use-angle=gl-egl", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
await page.goto(`file://${resolve("assets/showcase/prototype-videos/compose.html")}`);
await page.evaluate(async (all) => {
  const probe = document.body.appendChild(document.createElement("div"));
  probe.innerHTML = all;
  await new Promise((r) => setTimeout(r, 1500));
  await document.fonts.ready;
  probe.remove();
}, shots.map((s) => s.html ?? "").join(""));
const shoot = async (time, options) => { await page.evaluate((f) => window.draw(f), stateAt(time)); return page.screenshot(options); };
console.log(`${name}: ${total.toFixed(1)} s`);
if (stills.length) {
  mkdirSync("target/video/stills", { recursive: true });
  const times = stills[0] === "each" ? (wall ? [3, ...wall.cells.flatMap((c) => [c.arrive - video.move / 2, c.leave - 0.2]), wall.end - 0.8] : shots.map((s) => s.start + s.dur * 0.7)) : stills.map(Number);
  for (const [i, time] of times.entries()) await shoot(time, { path: `target/video/stills/${name}-${String(i).padStart(2, "0")}.png` });
} else {
  const out = `target/video/${video.file}`;
  const wav = `target/video/${name}.wav`;
  if (video.music) execFileSync(readFileSync("target/video/python.path", "utf8").trim(), typeof video.music === "string" ? ["assets/showcase/prototype-videos/score.py", total.toFixed(2), wav, video.music] : ["assets/showcase/prototype-videos/music.py", total.toFixed(2), wav, ...video.music.map(String)]);
  const sound = video.music ? ["-i", wav, "-c:a", "aac", "-b:a", "192k", "-af", "loudnorm=I=-15:TP=-1.5", "-ar", "48000", "-shortest"] : [];
  const ffmpeg = spawn("ffmpeg", ["-v", "error", "-y", "-f", "image2pipe", "-c:v", "mjpeg", "-r", String(FPS), "-i", "-", ...sound, "-c:v", "libx264", "-preset", "slow", "-crf", "20", "-pix_fmt", "yuv420p", "-movflags", "+faststart", out], { stdio: ["pipe", "inherit", "inherit"] });
  for (let n = 0; n < total * FPS; n++) {
    const shot = await shoot(n / FPS, { type: "jpeg", quality: 95 });
    if (!ffmpeg.stdin.write(shot)) await new Promise((r) => ffmpeg.stdin.once("drain", r));
  }
  ffmpeg.stdin.end();
  await new Promise((r) => ffmpeg.on("close", r));
  console.log(out);
}
await browser.close();
