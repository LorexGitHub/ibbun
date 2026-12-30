// Plays the demo Learner through the app and writes assets/demo.mp4 and assets/demo.gif.
// Loading is left out: only what happens inside scene() is filmed.
// Run: EMAIL=<from seed-demo.mjs> node assets/showcase/demo/record.mjs   (BASE_URL and FFMPEG are optional)
import { chromium } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const { EMAIL, BASE_URL: BASE = "http://localhost:5173", FFMPEG = "ffmpeg", PASSWORD = "ibbun-promo-demo-2026" } = process.env;
if (!EMAIL) throw new Error("EMAIL is not set (run seed-demo.mjs first)");
const assets = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const frames = mkdtempSync(join(tmpdir(), "ibbun-demo-"));

// why: a screencast ignores Playwright's deviceScaleFactor, so the browser itself draws 1280x720 at 1080p
const browser = await chromium.launch({ args: ["--force-device-scale-factor=1.5"] });
const visitor = await browser.newContext({ viewport: null, colorScheme: "light" });
const learner = await browser.newContext({ viewport: null, colorScheme: "light" });
const login = await learner.request.post(`${BASE}/api/auth/sign-in/email`, { data: { email: EMAIL, password: PASSWORD }, headers: { origin: BASE } });
if (!login.ok()) throw new Error(`login failed: ${login.status()}`);

const overlay = () => {
  const mount = () => {
    const style = document.createElement("style");
    style.textContent = `
      #demo-cursor{position:fixed;z-index:2147483647;left:0;top:0;width:22px;height:22px;margin:-11px 0 0 -11px;border-radius:50%;background:rgba(178,42,26,.35);border:2px solid #b22a1a;pointer-events:none;opacity:0;transition:left .45s cubic-bezier(.5,0,.2,1),top .45s cubic-bezier(.5,0,.2,1),scale .15s,opacity .2s}
      #demo-caption{position:fixed;z-index:2147483646;left:50%;bottom:40px;translate:-50% 0;padding:14px 34px;background:#1d2622;color:#f8f1df;opacity:0;font:600 30px/1.3 "Shippori Mincho B1","Shippori Mincho",Georgia,serif;border-bottom:5px solid #1f6143;pointer-events:none;white-space:nowrap;transition:opacity .35s}`;
    const cursor = Object.assign(document.createElement("div"), { id: "demo-cursor" });
    const caption = Object.assign(document.createElement("div"), { id: "demo-caption" });
    document.documentElement.append(style, cursor, caption);
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount);
  else mount();
};
for (const context of [visitor, learner]) await context.addInitScript(overlay);

const shots = [];
const keep = ({ data, metadata }) => {
  const file = join(frames, `${String(shots.length).padStart(5, "0")}.jpg`);
  writeFileSync(file, Buffer.from(data, "base64"));
  shots.push({ file, at: metadata.timestamp });
};
const open = async (context) => {
  const page = await context.newPage();
  page.setDefaultTimeout(90_000);
  const cdp = await context.newCDPSession(page);
  const { windowId } = await cdp.send("Browser.getWindowForTarget");
  await cdp.send("Browser.setWindowBounds", { windowId, bounds: { width: 1280, height: 720 } });
  await cdp.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 720, deviceScaleFactor: 0, mobile: false });
  let filming = false;
  cdp.on("Page.screencastFrame", (frame) => {
    void cdp.send("Page.screencastFrameAck", { sessionId: frame.sessionId }).catch(() => {});
    if (filming) keep(frame);
  });
  const hold = (ms) => page.waitForTimeout(ms);
  const film = async () => {
    filming = true;
    await cdp.send("Page.startScreencast", { format: "jpeg", quality: 95, maxWidth: 1920, maxHeight: 1080 });
  };
  const stop = async () => {
    filming = false;
    shots.at(-1).until = Date.now() / 1000;
    await cdp.send("Page.stopScreencast");
  };
  const loading = async (wait) => {
    await stop();
    await wait();
    await film();
  };
  const caption = (text, opacity) => page.evaluate(([t, o]) => Object.assign(document.getElementById("demo-caption"), { textContent: t }).style.setProperty("opacity", o), [text, opacity]);
  const scene = async (text, play) => {
    await caption(text, 1);
    await hold(450);
    await film();
    await hold(1500);
    await caption(text, 0);
    await play();
    await stop();
  };
  const point = async (target) => {
    const box = await target.boundingBox();
    await page.evaluate(([x, y]) => Object.assign(document.getElementById("demo-cursor").style, { left: `${x}px`, top: `${y}px`, opacity: 1 }), [box.x + box.width / 2, box.y + box.height / 2]);
    await hold(550);
  };
  const click = async (target, after) => {
    await point(target);
    await page.evaluate(() => (document.getElementById("demo-cursor").style.scale = "0.6"));
    await target.click();
    await page.evaluate(() => (document.getElementById("demo-cursor").style.scale = "1")).catch(() => {});
    await hold(after);
  };
  const go = async (path, ready) => {
    await page.goto(`${BASE}${path}`);
    await ready(page).first().waitFor();
    await page.evaluate(() => document.fonts.ready);
  };
  return { page, hold, scene, loading, click, go };
};

const button = (page, name, exact = true) => page.getByRole("button", { name, exact }).first();

const front = await open(visitor);
await front.go("/", (page) => button(page, "Try the whole app"));
await front.hold(3500);
await front.scene("Japanese grammar for the JLPT, N5 to N1", () => front.hold(2200));
await front.page.close();

const { page, hold, scene, loading, click, go } = await open(learner);

const due = await (await learner.request.get(`${BASE}/api/reviews/due`, { timeout: 90_000 })).json();
const spelled = (texts) => texts.map((text) => text.replace(/\s/g, "")).sort().join(" ");
const onTheMat = async () => {
  const laid = spelled(await page.locator(".laid-card").allInnerTexts());
  const prompt = due.reviews.find(({ cards }) => spelled(cards.map(({ pattern }) => pattern)) === laid);
  if (!prompt) throw new Error(`no due Review has the cards on the mat: ${laid}`);
  const { pattern } = prompt.cards.find(({ studyItemId }) => studyItemId === prompt.studyItemId);
  return button(page, pattern);
};
await go("/", (p) => p.locator(".laid-card"));
await hold(1500);
await scene("Grab the card that is missing", async () => {
  await hold(500);
  await click(await onTheMat(), 2400);
  await click(button(page, "Next"), 1400);
  await click(await onTheMat(), 2200);
});

await go("/learn", (p) => button(p, "Start", false));
await hold(1200);
await scene("Meet new grammar in real sentences", async () => {
  await click(button(page, "Start", false), 1700);
  await click(button(page, "Turn it over", false), 3000);
});

await go("/reading", (p) => p.getByRole("link", { name: /Unread$/ }));
await hold(1200);
await scene("Then read it in a story", async () => {
  await click(page.getByRole("link", { name: /Unread$/ }).first(), 0);
  await loading(async () => {
    await button(page, "Words in this text").waitFor();
    await hold(700);
  });
  await hold(1500);
  await click(page.locator("main").getByRole("button", { name: /先輩/ }).first(), 150);
  await loading(() => page.getByText("senior (at school", { exact: false }).first().waitFor());
  await hold(2600);
});

await go("/browse", (p) => p.getByRole("heading", { name: "Your cards" }));
await hold(2500);
await scene("Every grammar card, N5 to N1", async () => {
  for (const level of ["N3", "N2", "N1"]) {
    await click(page.getByRole("tab", { name: level, exact: true }), 0);
    await loading(async () => {
      await page.getByText(new RegExp(`Grammar Points? at ${level}`)).waitFor();
      await hold(500);
    });
    await hold(1200);
  }
});

await go("/", (p) => p.locator(".laid-card"));
await hold(1500);
await scene("Four looks, light and dark", async () => {
  for (const [palette, mode] of [["indigo", "light"], ["felt", "light"], ["snow", "light"], ["snow", "dark"], ["indigo", "dark"], ["tatami", "dark"]]) {
    await page.evaluate(([p, m]) => {
      const root = document.documentElement;
      root.style.setProperty("--reveal-x", "50vw");
      root.style.setProperty("--reveal-y", "50vh");
      document.startViewTransition(() => Object.assign(root.dataset, { palette: p, mode: m }));
    }, [palette, mode]);
    await hold(1300);
  }
});
await browser.close();

const lasts = ({ at, until }, i) => Math.max(0.001, (until ?? shots[i + 1].at) - at);
const list = join(frames, "frames.txt");
writeFileSync(list, `${shots.map((shot, i) => `file '${shot.file}'\nduration ${lasts(shot, i).toFixed(4)}`).join("\n")}\nfile '${shots.at(-1).file}'\n`);
const ffmpeg = (...args) => execFileSync(FFMPEG, ["-v", "error", "-y", ...args], { stdio: "inherit" });
const mp4 = join(assets, "demo.mp4");
ffmpeg("-f", "concat", "-safe", "0", "-i", list, "-vf", "fps=30,scale=1920:1080:flags=lanczos", "-c:v", "libx264", "-preset", "slow", "-crf", "23", "-pix_fmt", "yuv420p", "-movflags", "+faststart", mp4);
ffmpeg("-i", mp4, "-vf", "fps=10,scale=880:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=128:stats_mode=diff[p];[b][p]paletteuse=dither=none:diff_mode=rectangle", join(assets, "demo.gif"));
rmSync(frames, { recursive: true });
console.log(`${shots.length} frames`);
