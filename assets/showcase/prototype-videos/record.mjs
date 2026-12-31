// PROTOTYPE. Films the real app into target/video/takes/<take>/: frames plus a log of marks and clicks for compose.mjs.
// Run: node record.mjs <take> <email>
import { chromium } from "@playwright/test";

import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { TAKES } from "./takes.mjs";

const [name, email] = process.argv.slice(2);
const BASE = "http://localhost:5183";
const { size, play } = TAKES[name];
const dir = `target/video/takes/${name}`;
rmSync(dir, { recursive: true, force: true });
mkdirSync(dir, { recursive: true });
const DPR = size.width > 500 ? 2 : 3;
const browser = await chromium.launch({ args: ["--enable-gpu", "--use-angle=gl-egl", "--ignore-gpu-blocklist", `--force-device-scale-factor=${DPR}`] });
const state = `target/video/${email}.state.json`;
const context = await browser.newContext({ viewport: null, colorScheme: "light", hasTouch: size.width < 500, ...(existsSync(state) && { storageState: state }) });
if (!existsSync(state)) {
  const login = await context.request.post(`${BASE}/api/auth/sign-in/email`, { data: { email, password: "ibbun-promo-demo-2026" }, headers: { origin: BASE } });
  if (!login.ok()) throw new Error(`login failed: ${login.status()}`);
  await context.storageState({ path: state });
}
const page = await context.newPage();
page.setDefaultTimeout(60_000);
const cdp = await context.newCDPSession(page);
const { windowId } = await cdp.send("Browser.getWindowForTarget");
await cdp.send("Browser.setWindowBounds", { windowId, bounds: { width: Math.max(size.width, 500), height: size.height } });
await cdp.send("Emulation.setDeviceMetricsOverride", { ...size, deviceScaleFactor: 0, mobile: false });

const frames = [];
const events = [];
const clock = () => Date.now() / 1000;
cdp.on("Page.screencastFrame", ({ data, metadata, sessionId }) => {
  void cdp.send("Page.screencastFrameAck", { sessionId }).catch(() => {});
  const file = `${String(frames.length).padStart(5, "0")}.jpg`;
  writeFileSync(`${dir}/${file}`, Buffer.from(data, "base64"));
  frames.push({ file, at: metadata.timestamp });
});
const hold = (ms) => page.waitForTimeout(ms);
const mark = (label) => void events.push({ mark: label, at: clock() });
const boxOf = async (target) => {
  const b = await target.boundingBox();
  return { x: b.x, y: b.y, w: b.width, h: b.height };
};
const click = async (target, label, after = 1000, press = true) => {
  await target.waitFor();
  await hold(900);
  const box = await boxOf(target);
  events.push({ click: label, box, at: clock() });
  if (press) await target.click();
  await hold(after);
};
const note = async (target, label) => events.push({ box: await boxOf(target), note: label, at: clock() });
const go = async (path) => {
  await page.goto(BASE + path);
  await page.evaluate(() => document.fonts.ready);
};
const api = async (path) => (await context.request.get(BASE + path, { timeout: 90_000 })).json();
const worker = (signal) => process.kill(Number(readFileSync("target/video/worker.pid", "utf8")), `SIG${signal}`);
const button = (label, exact = true) => page.getByRole("button", { name: label, exact }).first();
await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: size.width * DPR, maxHeight: size.height * DPR });
try {
  await play({ page, hold, mark, click, note, go, api, button, worker, email });
} catch (error) {
  await page.screenshot({ path: `${dir}/failed.png` });
  console.error(error);
  process.exitCode = 1;
}
mark("end");
await cdp.send("Page.stopScreencast");
writeFileSync(`${dir}/take.json`, JSON.stringify({ size, frames, events }));
await browser.close();
const span = frames.at(-1).at - frames[0].at;
console.log(name, frames.length, "frames", span.toFixed(1), "s");
