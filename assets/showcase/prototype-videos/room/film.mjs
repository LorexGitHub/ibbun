// PROTOTYPE. One shot through ibbun's room. node film.mjs [seconds…]   (seconds: stills; none: the whole film).
import { chromium } from "@playwright/test";
import { execFileSync, spawn } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const D = "assets/showcase/prototype-videos/room";
const OUT = "target/video/room";
const FPS = 30;
const args = process.argv.slice(2);
mkdirSync(`${OUT}/tex`, { recursive: true });
const browser = await chromium.launch({ args: ["--allow-file-access-from-files", "--enable-gpu", "--use-angle=gl-egl", "--ignore-gpu-blocklist"] });

if (!process.env.KEEP) {
  const sheets = await browser.newPage({ viewport: { width: 2100, height: 1000 }, deviceScaleFactor: 2 });
  await sheets.goto(`file://${resolve(`${D}/sheets.html`)}`);
  await sheets.evaluate(() => document.fonts.ready);
  await sheets.waitForTimeout(800);
  const ids = await sheets.$$eval("[id]:not(u):not(ruby)", (all) => all.map((e) => e.id));
  for (const id of ids) await sheets.locator(`#${id}`).screenshot({ path: `${OUT}/tex/${id}.png`, omitBackground: true });
  const placesOf = (which) => sheets.$$eval(which, (all) => {
    const s = document.querySelector("#story").getBoundingClientRect();
    return all.map((u) => { const b = [...u.getClientRects()].sort((p, q) => q.width * q.height - p.width * p.height)[0]; return { x: (b.x - s.x) / s.width, y: (b.y - s.y) / s.height, w: b.width / s.width, h: b.height / s.height }; });
  });
  const [words, looked] = [await placesOf("#story u"), await placesOf("#story ruby[id]")];
  writeFileSync(`${OUT}/data.js`, `window.DATA=${JSON.stringify({ words, looked })}`);
}
execFileSync("node_modules/.bin/esbuild", [`${D}/room.ts`, "--bundle", "--format=iife", "--log-level=error", `--outfile=${OUT}/room.js`], { env: { ...process.env, NODE_PATH: resolve("slices/account/node_modules") } });
writeFileSync(`${OUT}/index.html`, readFileSync(`${D}/page.html`));
writeFileSync(`${OUT}/icon.svg`, readFileSync("assets/icon.svg"));

const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
page.on("console", (m) => m.type() === "error" && console.error(m.text()));
page.on("pageerror", (e) => console.error(e.message));
await page.goto(`file://${resolve(`${OUT}/index.html`)}`);
const total = await page.evaluate(() => window.ready);
console.log(`room: ${total} s`);
if (args.length) {
  mkdirSync(`${OUT}/stills`, { recursive: true });
  for (const s of args.map(Number)) { await page.evaluate((t) => window.draw(t), s); await page.screenshot({ path: `${OUT}/stills/${s.toFixed(1).padStart(4, "0")}.png` }); }
} else {
  const wav = `${OUT}/music.wav`;
  execFileSync(readFileSync("target/video/python.path", "utf8").trim(), ["assets/showcase/prototype-videos/score.py", String(total), wav, "piano"]);
  const out = "target/video/l-room.mp4";
  const ffmpeg = spawn("ffmpeg", ["-v", "error", "-y", "-f", "image2pipe", "-c:v", "mjpeg", "-r", String(FPS), "-i", "-", "-i", wav, "-c:a", "aac", "-b:a", "192k", "-af", "loudnorm=I=-16:TP=-1.5", "-ar", "48000", "-shortest", "-c:v", "libx264", "-preset", "slow", "-crf", "19", "-pix_fmt", "yuv420p", "-movflags", "+faststart", out], { stdio: ["pipe", "inherit", "inherit"] });
  for (let n = 0; n < total * FPS; n++) {
    await page.evaluate((t) => window.draw(t), n / FPS);
    if (!ffmpeg.stdin.write(await page.screenshot({ type: "jpeg", quality: 96 }))) await new Promise((r) => ffmpeg.stdin.once("drain", r));
  }
  ffmpeg.stdin.end();
  await new Promise((r) => ffmpeg.on("close", r));
  console.log(out);
}
await browser.close();
