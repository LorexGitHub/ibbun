import { chromium } from "@playwright/test";
import { execFileSync, spawn } from "node:child_process";
import { copyFileSync, mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const here = import.meta.dirname;
const root = resolve(here, "../../..");
const out = join(root, "target/film");
const fps = 30;
const [mode, ...seconds] = process.argv.slice(2);
if (!["film", "poster", "stills"].includes(mode)) throw new Error("Usage: node assets/showcase/film/render.mjs film | poster | stills <seconds…>");
mkdirSync(join(out, "tex"), { recursive: true });

const browser = await chromium.launch({ args: ["--allow-file-access-from-files", "--enable-gpu", "--use-angle=gl-egl", "--ignore-gpu-blocklist"] });
const sheets = await browser.newPage({ viewport: { width: 2100, height: 1000 }, deviceScaleFactor: 2 });
await sheets.goto(`file://${join(here, "sheets.html")}`);
await sheets.evaluate(() => document.fonts.ready);
await sheets.waitForTimeout(800);
for (const id of await sheets.$$eval("body > [id]", (all) => all.map((e) => e.id))) await sheets.locator(`#${id}`).screenshot({ path: join(out, `tex/${id}.png`), omitBackground: true });
const placesOf = (which) =>
  sheets.$$eval(which, (all) => {
    const s = document.querySelector("#story").getBoundingClientRect();
    return all.map((u) => {
      const b = [...u.getClientRects()].sort((p, q) => q.width * q.height - p.width * p.height)[0];
      return { x: (b.x - s.x) / s.width, y: (b.y - s.y) / s.height, w: b.width / s.width, h: b.height / s.height };
    });
  });
writeFileSync(join(out, "data.js"), `window.DATA=${JSON.stringify({ words: await placesOf("#story u"), looked: await placesOf("#story ruby[id]") })}`);
if (mode === "poster") copyFileSync(join(out, "tex/cap-title.png"), join(out, "tex/cap-stories.png"));

execFileSync(join(root, "node_modules/.bin/esbuild"), [join(here, "film.ts"), "--bundle", "--format=iife", "--log-level=error", `--outfile=${join(out, "room.js")}`], { env: { ...process.env, NODE_PATH: join(root, "slices/account/node_modules") } });
copyFileSync(join(here, "page.html"), join(out, "index.html"));
copyFileSync(join(root, "assets/icon.svg"), join(out, "icon.svg"));

const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
page.on("pageerror", (e) => console.error(e.message));
await page.goto(`file://${join(out, "index.html")}`);
const total = await page.evaluate(() => window.ready);
const still = async (t, path) => {
  await page.evaluate((at) => window.draw(at), t);
  await page.screenshot({ path });
  console.log(path);
};

if (mode === "poster") await still(9.4, join(root, "assets/showcase/poster-film.png"));
if (mode === "stills") for (const s of seconds) await still(Number(s), join(out, `${s}.png`));
if (mode === "film") {
  const [wav, mp4, webp] = [join(out, "music.wav"), join(root, "assets/demo.mp4"), join(root, "assets/demo.webp")];
  execFileSync(process.env.PYTHON ?? "python3", [join(here, "score.py"), String(total), wav]);
  const ffmpeg = spawn("ffmpeg", ["-v", "error", "-y", "-f", "image2pipe", "-c:v", "mjpeg", "-r", String(fps), "-i", "-", "-i", wav, "-c:a", "aac", "-b:a", "160k", "-af", "loudnorm=I=-16:TP=-1.5", "-ar", "48000", "-shortest", "-c:v", "libx264", "-preset", "slow", "-crf", "26", "-pix_fmt", "yuv420p", "-movflags", "+faststart", mp4], { stdio: ["pipe", "inherit", "inherit"] });
  const closed = new Promise((done) => ffmpeg.on("close", done));
  for (let n = 0; n < total * fps; n++) {
    await page.evaluate((t) => window.draw(t), n / fps);
    if (!ffmpeg.stdin.write(await page.screenshot({ type: "jpeg", quality: 96 }))) await new Promise((r) => ffmpeg.stdin.once("drain", r));
  }
  ffmpeg.stdin.end();
  if ((await closed) !== 0) throw new Error("ffmpeg failed");
  execFileSync("ffmpeg", ["-v", "error", "-y", "-i", mp4, "-vf", "fps=10,scale=880:-1:flags=lanczos", "-c:v", "libwebp_anim", "-lossless", "0", "-q:v", "35", "-loop", "0", "-an", webp]);
}
await browser.close();
