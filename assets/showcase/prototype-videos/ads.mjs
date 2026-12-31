// PROTOTYPE. App-first cuts: a feature tour, a commercial and an AI spot. Copy rule: plain feature names, no slogans.
import { readFileSync } from "node:fs";

const icon = `data:image/svg+xml;base64,${readFileSync("assets/icon.svg").toString("base64")}`;
const end = (line) => `<div class="end"><img src="${icon}"><h1>ibbun</h1><p>${line}</p></div>`;
const side = (title, text = "") => `<div class="t-cap"><h2>${title}</h2>${text && `<p>${text}</p>`}</div>`;
const under = (title, note = "") => `<div class="u-cap"><h2>${title}</h2>${note && `<p>${note}</p>`}</div>`;

const shadow = "box-shadow:0 30px 80px rgba(0,0,0,.5);transform-origin:50% 50%";
const wide = { x: 220, y: 56, w: 1480, h: 833, r: 18, css: shadow };
const beside = { x: 610, y: 178, w: 1286, h: 724, r: 18, css: shadow };
const phone = { x: 1180, y: 70, w: 470, h: 940, r: 54, css: "box-shadow:0 0 0 12px #0c110f,0 30px 80px rgba(0,0,0,.5)" };
const phoneMid = { ...phone, x: 755, y: 40, w: 420, h: 840 };
const drift = [{ s: 1 }, { s: 1.025 }];
const form = [[0, { x: 500, y: 281, w: 1000 }]];
const shot = (take, from, to, more = {}) => ({ take, from, to, ...more });
const still = { cursor: false };

const tour = {
  file: "d-feature-tour.mp4",
  win: beside,
  music: ["soft", 4],
  shots: (() => {
    const stories = side("AI stories", "Written from the grammar you have learned.");
    const custom = side("Custom texts", "Choose the level, type, length and topic.");
    const lookup = side("Instant lookup", "Select a word or grammar point for its meaning.");
    const aids = side("Reading aids", "Show or hide pronunciation.");
    const learn = side("Lessons", "Short batches with example sentences.");
    const reviews = side("Spaced repetition", "Reviews are scheduled before you forget.");
    const library = side("Library", "Every story is saved.");
    const search = side("Search", "686 grammar points, in English or Japanese.");
    const placement = side("Placement", "Skip what you already know.");
    const cram = side("Cram mode", "Extra practice outside the schedule.");
    const way = side("Progress", "Tracked by level, N5 to N1.");
    const mobile = `<div class="t-cap" style="left:420px;width:560px"><h2>Mobile</h2><p>The full app in a phone browser.</p></div>`;
    return [
      { dur: 2.5, html: end("Learn Japanese by reading") },
      shot("learn", "writing+0.2", "writing+1.6", { html: stories, ...still }),
      shot("learn", "ready-0.05", "story-0.6", { speed: 1.7, html: stories, ...still }),
      shot("practice", "form+0.3", "generate+0.6", { speed: 1.5, cam: form, html: custom }),
      shot("practice", "text-0.1", "text+2.4", { html: custom, ...still }),
      shot("learn", "story-card:てしまい-0.9", "story-card:てしまい+1.8", { html: lookup }),
      shot("read", "furigana-off-0.9", "furigana-on+1.1", { speed: 1.2, html: aids }),
      shot("learn", "turn-1-0.8", "turn-1+2", { html: learn }),
      shot("today", "take1-1", "take1+2.2", { html: reviews }),
      shot("shelf", "shelf+0.2", "open-0.6", { speed: 1.2, html: library, ...still }),
      shot("search", "found-0.2", "item-0.8", { html: search, ...still }),
      shot("search", "item-shown+0.2", "end-1.8", { speed: 1.4, html: search, ...still }),
      shot("placement", "known-1-0.8", "mark-known+0.2", { speed: 2, html: placement }),
      shot("menu", "cram-1-0.6", "cram-start+0.2", { speed: 1.8, html: cram }),
      shot("cards", "way-shown+0.3", "way-shown+3", { html: way, ...still }),
      shot("phone-learn", "quiz-take-1-0.8", "quiz-take-1+2.2", { win: phone, html: mobile }),
      { dur: 3, html: end("Learn Japanese by reading") },
    ];
  })(),
};

const custom = under("Custom texts");
const commercial = {
  file: "e-commercial.mp4",
  win: wide,
  music: ["drive", 2],
  shots: [
    { dur: 2, html: end("Learn Japanese by reading") },
    shot("learn", "ready-0.05", "story-0.2", { dur: 3, speed: 1.9, fly: drift, punch: 0, html: under("AI stories"), ...still }),
    shot("practice", "pick:Passage type-0.2", "generate-0.1", { dur: 2, speed: 2.4, cam: form, html: custom }),
    shot("practice", "text-0.05", "text+2", { dur: 2, html: custom, ...still }),
    shot("learn", "story-card:ながら-0.5", "story-card:ながら+1.5", { dur: 2, html: under("Instant lookup") }),
    shot("learn", "quiz-take-1-0.6", "quiz-take-1+1.4", { dur: 2, html: under("Lessons") }),
    shot("today", "take1-0.8", "take1+1.2", { dur: 2, html: under("Spaced repetition") }),
    shot("search", "found-0.1", "found+1.9", { dur: 2, html: under("686 grammar points"), ...still }),
    shot("cards", "way-shown+0.3", "way-shown+2.3", { dur: 2, html: under("Progress by level"), ...still }),
    shot("phone-later", "typing-3+0", "check-3-0.1", { dur: 2, speed: 1.6, win: phoneMid, html: under("Mobile") }),
    shot("shelf", "shelf+0.2", "open-0.8", { dur: 2, speed: 1.3, html: under("Library"), ...still }),
    { dur: 3, html: end("Learn Japanese by reading") },
  ],
};

const request = under("Choose a level, type and topic");
const ai = {
  file: "f-ai-spot.mp4",
  win: wide,
  music: ["soft", 2],
  shots: [
    { dur: 2, html: end("AI reading practice for Japanese") },
    shot("practice", "form+0.3", "generate+0.4", { speed: 1.6, cam: form, html: request }),
    shot("practice", "text-0.05", "text+3", { fly: drift, punch: 0, html: under("AI writes the text", "Sequence shortened"), ...still }),
    shot("learn", "checking-1", "checking+0.6", { html: under("Stories from your lessons", "Sequence shortened"), ...still }),
    shot("learn", "ready-0.05", "story-0.2", { speed: 1.7, html: under("Stories from your lessons", "Sequence shortened"), ...still }),
    shot("read", "grammar:ながら-0.8", "understood:ながら+0.4", { speed: 1.4, html: under("Instant lookup") }),
    shot("read", "furigana-off-0.6", "furigana-on+0.8", { speed: 1.3, html: under("Reading aids") }),
    shot("shelf", "shelf+0.2", "open-0.8", { html: under("Saved to your library"), ...still }),
    { dur: 3, html: end("AI reading practice for Japanese") },
  ],
};

export const ADS = { d: tour, e: commercial, f: ai };
