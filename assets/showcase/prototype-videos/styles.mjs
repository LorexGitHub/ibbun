// PROTOTYPE. The commercial's copy in three visual styles: close-up, studio and wall.
import { readFileSync } from "node:fs";

const icon = `data:image/svg+xml;base64,${readFileSync("assets/icon.svg").toString("base64")}`;
const end = `<div class="end"><img src="${icon}"><h1>ibbun</h1><p>Learn Japanese by reading</p></div>`;
const basis = "<small>Based on grammar points</small>";
const still = { cursor: false };

const chip = (text) => `<div class="g-cap">${text}</div>`;
const at = (x, y, w) => ({ x, y, w });
const top = at(640, 0, 1280);
const near = (take, from, dur, label, cam, more = {}) => ({ take, from, to: more.to ?? 1e9, dur, cam, html: chip(label), ...more });
const closeUp = {
  file: "g-close-up.mp4",
  win: { x: 0, y: 0, w: 1920, h: 950 },
  music: "strings",
  shots: [
    { dur: 2, html: end },
    near("learn", "ready-0.05", 4, `Generated stories${basis}`, [[0, at(680, 300, 760)], [1.8, top]], { speed: 1.5, ...still }),
    near("practice", "pick:Passage type-0.4", 2.5, "Custom texts", [[0, at(480, 230, 760)]], { speed: 1.95 }),
    near("practice", "text-0.05", 2.5, "Custom texts", [[0, top], [0.3, at(640, 300, 860)]], still),
    near("learn", "story-card:ながら-0.7", 3, "Instant lookup", [[0, at(700, 400, 760)], [0.9, at(860, 350, 820)]]),
    near("learn", "quiz-take-1-0.7", 2.5, "Lessons", [[0, at(400, 420, 800)], [0.8, top]]),
    near("today", "take1-0.8", 2.5, "Spaced repetition", [[0, top], [1.1, at(860, 260, 860)]]),
    near("search", "found-0.1", 2, "686 grammar points", [[0, at(900, 260, 760)], [0.3, top]], { ...still, to: "found+1.2" }),
    near("cards", "way-shown+0.3", 2, "Progress by level", [[0, top], [0.2, at(520, 420, 860)]], still),
    near("shelf", "shelf+0.2", 2.5, "Library", [[0, at(480, 330, 800)], [0.7, top]], still),
    { dur: 3, html: end },
  ],
};

const LIGHT = { bg: "#ece9e2", fg: "#17201c" };
const float = "box-shadow:0 70px 110px -20px rgba(40,34,20,.42),0 0 0 1px rgba(23,32,28,.18);transform-origin:50% 50%";
const rightWin = { x: 660, y: 200, w: 1180, h: 664, r: 22, css: float };
const leftWin = { ...rightWin, x: 80 };
const handset = { x: 1090, y: 70, w: 460, h: 920, r: 56, css: `${float};outline:12px solid #17201c` };
const onRight = [{ ry: -24, rx: 9, rz: 2, s: 0.96 }, { ry: -14, rx: 5, rz: 0.5, s: 1.01 }];
const onLeft = [{ ry: 24, rx: 9, rz: -2, s: 0.96 }, { ry: 14, rx: 5, rz: -0.5, s: 1.01 }];
let flip = false;
const float3d = (take, from, dur, label, more = {}) => {
  flip = !flip;
  const text = `<div class="h-cap" style="${flip ? "left:80px" : "left:1360px"}"><div>${label}</div></div>`;
  return { take, from, to: 1e9, dur, win: flip ? rightWin : leftWin, fly: flip ? onRight : onLeft, punch: 0, enter: flip ? 160 : -160, html: text, ...LIGHT, ...more };
};
const studio = {
  file: "h-studio.mp4",
  win: rightWin,
  music: "piano",
  shots: [
    { dur: 2, html: end, ...LIGHT },
    float3d("learn", "ready-0.05", 3.5, `Generated<br>stories${basis}`, { speed: 1.7, ...still }),
    float3d("practice", "pick:Passage type-0.5", 2.5, "Custom<br>texts", { speed: 1.95 }),
    { ...float3d("practice", "text-0.05", 2, "Custom<br>texts", still), ...{ win: leftWin, html: `<div class="h-cap" style="left:1360px">Custom<br>texts</div>`, fly: [onLeft[1], { ry: 8, rx: 3, rz: 0, s: 1.03 }], enter: 0 } },
    { ...float3d("learn", "story-card:ながら-0.7", 2.5, "Instant<br>lookup") },
    { ...float3d("learn", "quiz-take-1-0.7", 2.5, "Lessons") },
    { ...float3d("today", "take1-0.9", 2.5, "Spaced<br>repetition") },
    { ...float3d("search", "found-0.1", 2, "686<br>grammar<br>points", { ...still, to: "found+1.2" }) },
    { ...float3d("cards", "way-shown+0.3", 2, "Progress<br>by level", still) },
    { ...float3d("phone-later", "typing-3+0", 2.5, "Mobile", { speed: 1.4 }), win: handset, fly: [{ ry: -24, rx: 6, rz: 4 }, { ry: -10, rx: 3, rz: 1 }], enter: 160, html: `<div class="h-cap" style="left:420px">Mobile</div>` },
    { ...float3d("shelf", "shelf+0.2", 2.5, "Library", still), win: leftWin, fly: onLeft, enter: -160, html: `<div class="h-cap" style="left:1360px">Library</div>` },
    { dur: 3, html: end, ...LIGHT },
  ],
};

const cell = (col, row, label, hold, ...parts) => ({ col, row, label, hold, parts: parts.map(([take, from, dur, speed = 1, cursor = true]) => ({ take, from, dur, speed, cursor })) });
const wall = {
  file: "i-wall.mp4",
  music: "lofi",
  intro: { dur: 2, html: end },
  outro: { dur: 3, html: end },
  overview: 2,
  move: 0.9,
  cells: [
    cell(0, 0, `Generated stories${basis}`, 2.6, ["learn", "ready-0.05", 3.2, 1.8, false]),
    cell(1, 0, "Custom texts", 3.2, ["practice", "pick:Passage type-0.2", 2, 2.35], ["practice", "text-0.05", 1.8, 1, false]),
    cell(2, 0, "Instant lookup", 1.8, ["learn", "story-card:ながら-0.9", 2.5]),
    cell(2, 1, "Reading aids", 1.8, ["read", "furigana-off-0.8", 2.5]),
    cell(1, 1, "Lessons", 1.8, ["learn", "quiz-take-1-0.9", 2.5]),
    cell(0, 1, "Spaced repetition", 1.8, ["today", "take1-0.9", 2.5]),
    cell(0, 2, "686 grammar points", 1.4, ["search", "found-0.1", 1.2, 1, false]),
    cell(1, 2, "Progress by level", 1.4, ["cards", "way-shown+0.3", 2, 1, false]),
    cell(2, 2, "Library", 1.6, ["shelf", "shelf+0.2", 2.4, 1.2, false]),
  ],
};

export const STYLES = { g: closeUp, h: studio, i: wall };
