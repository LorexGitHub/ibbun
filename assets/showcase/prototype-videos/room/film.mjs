// PROTOTYPE. One shot through ibbun's room. node film.mjs [seconds…]   (seconds: stills; none: the whole film). Needs the web app on :5183 for the login form.
import { chromium } from "@playwright/test";
import { execFileSync, spawn } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { patternOf } from "../../../../core/content-graph/src/pattern/index.ts";
import { columnsOf } from "../../../../platform/ui/src/columns.ts";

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
  const ids = await sheets.$$eval("[id]:not(u)", (all) => all.map((e) => e.id));
  for (const id of ids) await sheets.locator(`#${id}`).screenshot({ path: `${OUT}/tex/${id}.png`, omitBackground: true });
  const words = await sheets.$$eval("#story u", (all) => {
    const s = document.querySelector("#story").getBoundingClientRect();
    return all.map((u) => { const b = u.getBoundingClientRect(); return { x: (b.x - s.x) / s.width, y: (b.y - s.y) / s.height, w: b.width / s.width, h: b.height / s.height }; });
  });
  const login = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 });
  await login.goto("http://localhost:5183/login");
  await login.waitForTimeout(4000);
  const form = login.locator(".account-paper");
  await login.addStyleTag({ content: ".account-paper{box-shadow:none!important}" });
  const f = await form.boundingBox();
  await form.screenshot({ path: `${OUT}/tex/form.png` });
  const fields = await login.$$eval(".account-paper .input", (all) => all.map((i) => { const b = i.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; }));
  const button = await login.locator(".account-paper .btn--primary").boundingBox();
  const points = JSON.parse(readFileSync(`${OUT}/points.raw`, "utf8")).map(({ title, level }) => ({ level, columns: columnsOf(patternOf(title)) }));
  writeFileSync(`${OUT}/data.js`, `window.DATA=${JSON.stringify({ words, form: f, fields, button, points })}`);
}
execFileSync("node_modules/.bin/esbuild", [`${D}/room.ts`, "--bundle", "--format=iife", "--log-level=error", `--outfile=${OUT}/room.js`], { env: { ...process.env, NODE_PATH: resolve("slices/account/node_modules") } });
writeFileSync(`${OUT}/index.html`, readFileSync(`${D}/page.html`));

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
  const out = "target/video/j-room.mp4";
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
