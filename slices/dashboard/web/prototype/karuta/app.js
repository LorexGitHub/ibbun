// PROTOTYPE, throwaway. The whole app as karuta: sentences are reading cards, Grammar Points are grab cards.
import { BATCH, DECOYS, P, POINTS, QUIZ_DECOYS, REVIEWS, TEXTS, TRUST } from "./data.js";

const $ = (s, r = document) => r.querySelector(s), app = $("#app"), rail = $("#rail"), host = $("#table");
const still = matchMedia("(prefers-reduced-motion:reduce)").matches;
const fresh = () => ({ left: [...REVIEWS], missed: [], began: false, down: false, learned: false, mastery: Object.fromEntries(POINTS.map((p) => [p.id, p.m])), read: new Set(TEXTS.filter((t) => t.read).map((t) => t.n)), written: false, marks: {} });
let S = fresh(), furigana = true, upright = true, table = null, G = null, timers = [];
const later = (f, ms) => timers.push(setTimeout(f, ms));

const TOKEN = /<([^:>]+):([^|>]*)(?:\|([^|>]*)\|([^>]*))?>|\[(\w+)\|([^\]]+)\]/g;
const ruby = (k, y) => (y ? `<ruby>${k}<rt>${y}</rt></ruby>` : k);
const tail = (s) => s.replace(/([ぁ-んァ-ン]{0,3}。)$/, `<span class="nb">$1</span>`);
const jp = (s) => s.replace(TOKEN, (_, k, y, rest = "", gloss, id, text) => (id ? text : ruby(k, y) + rest));
const text = (s, batch) => { const seen = []; return s.replace(TOKEN, (_, k, y, rest = "", gloss, id, t) => { if (!id) return gloss ? `<span class="w" role="button" tabindex="0" data-word="${k}${rest}" data-yomi="${y ? y + rest : ""}" data-gloss="${gloss}">${ruby(k, y)}${rest}</span>` : ruby(k, y) + rest; seen.push(id); return `<span class="g ${batch.includes(id) ? "batch" : ""}" role="button" tabindex="0" data-point="${id}">${t}</span>`; }); };
const full = (id, k, cls = "") => { const [a, t, b] = P[id].s[k]; return `${jp(a)}<b class="fit ${cls}">${jp(t)}</b>${tail(jp(b))}`; };
const tori = (id, cls = "") => `<span class="tori ${cls} c${P[id].card.length} n${Math.max(...P[id].card.map((c) => c.length))}" lang="ja">${P[id].card.map((c) => `<i>${c}</i>`).join("")}</span>`;
const yomi = (inner, en, o = {}) => `<article class="yomi ${o.cls ?? ""}"><p class="ja" lang="ja">${inner}</p>${en ? `<p class="en">${en}</p>` : ""}</article>`;
const known = () => Object.values(S.mastery).filter((m) => !["New", "Learning"].includes(m)).length;
const texts = () => TEXTS.filter((t) => t.n < 4 || S.written);
const unread = () => texts().find((t) => !S.read.has(t.n));
const go = (h) => (location.hash === `#${h}` ? route() : (location.hash = h));
const foot = `<footer>Prototype with sample data. <button class="ln" data-go-reset>Start the day over</button> Dictionary data: JMdict and KANJIDIC, EDRDG.</footer>`;

const KANA = (() => {
  const t = { a: "あ", i: "い", u: "う", e: "え", o: "お", nn: "ん", shi: "し", chi: "ち", tsu: "つ", fu: "ふ", ji: "じ", sha: "しゃ", shu: "しゅ", sho: "しょ", cha: "ちゃ", chu: "ちゅ", cho: "ちょ", ja: "じゃ", ju: "じゅ", jo: "じょ", ya: "や", yu: "ゆ", yo: "よ", wa: "わ", wo: "を" };
  for (const [c, r] of Object.entries({ k: "かきくけこ", s: "さしすせそ", t: "たちつてと", n: "なにぬねの", h: "はひふへほ", m: "まみむめも", r: "らりるれろ", g: "がぎぐげご", z: "ざじずぜぞ", d: "だぢづでど", b: "ばびぶべぼ", p: "ぱぴぷぺぽ" })) [..."aiueo"].forEach((v, i) => (t[c + v] ??= r[i]));
  return t;
})();
const kana = (s, end) => {
  let out = "", i = 0; s = s.toLowerCase();
  while (i < s.length) {
    if (s[i] === s[i + 1] && /[kstpgdbzjcf]/.test(s[i])) { out += "っ"; i++; continue; }
    const k = [3, 2, 1].map((n) => s.slice(i, i + n)).find((x) => KANA[x]);
    if (k && !(k === "nn" && KANA[s.slice(i + 1, i + 3)])) { out += KANA[k]; i += k.length; } else if (s[i] === "n" && (end || (s[i + 1] && !/[aiueoyn]/.test(s[i + 1])) || s[i + 1] === "n")) { out += "ん"; i++; } else out += s[i++];
  }
  return out;
};

const shuffle = (a) => { const b = [...a]; let s = 77; for (let i = b.length - 1; i > 0; i--) { s = (s * 16807) % 2147483647; const j = s % (i + 1); [b[i], b[j]] = [b[j], b[i]]; } return b; };

// The game. Today and the Learn quiz are the same table with different cards.
const begin = (o) => {
  const slots = shuffle([...o.queue, ...o.decoys].slice(0, 8));
  G = { ...o, slots, spare: o.decoys.filter((d) => !slots.includes(d)), queue: o.queue.map((id) => ({ id, k: 0 })), total: o.queue.length, taken: 0, missed: [], phase: "ask", note: "", k: 0, again: false };
  table?.deal(slots.map((id) => P[id]));
  table?.faceDown(S.down);
};
const cur = () => G.queue[0];
const say = (s) => { G.note = s; const n = $("#note"); if (n) { n.innerHTML = s; n.classList.remove("idle"); place(); } };
const pick = (i) => {
  if (!G || G.phase !== "ask" || S.down || !G.slots[i]) return;
  answer(G.slots[i], i);
};
const answer = (id, i) => {
  const q = cur(), alt = P[q.id].s[q.k][4] ?? [];
  if (id !== q.id && alt.includes(id)) { table?.shake(i); return say(`<b lang="ja">${P[id].title}</b> is good Japanese here too, but it means “${P[id].en}”. Look at the English and try again.`); }
  G.phase = id === q.id ? "right" : "miss"; G.wrong = id === q.id ? null : id; G.k = q.k;
  settle(i);
};
const settle = (i) => {
  const q = cur(), at = G.slots.indexOf(q.id);
  S.began ||= G.kind === "reviews";
  if (G.phase === "right") {
    G.taken++; if (G.kind === "reviews") S.left = G.queue.slice(1).map((x) => x.id);
    if (at >= 0) { const next = G.spare.shift() ?? null; G.slots[at] = next; table?.replace(at, next && P[next]); }
    if (G.kind === "reviews" && !q.again) S.mastery[q.id] = S.mastery[q.id] === "Mature" ? "Mature" : "Young";
  } else { if (i >= 0) table?.shake(i); table?.show(at); if (!q.again) { G.missed.push(q.id); if (G.kind === "reviews") S.mastery[q.id] = "Relearning"; } }
  G.draw(); nav();
  $("#next")?.focus({ preventScroll: true });
};
const next = () => {
  const q = G.queue.shift();
  if (G.phase !== "right") { table?.show(G.slots.indexOf(q.id), false); G.queue.push({ id: q.id, k: (q.k + 1) % P[q.id].s.length, again: true }); }
  if (G.kind === "reviews") S.left = G.queue.map((x) => x.id);
  Object.assign(G, { phase: "ask", note: "" });
  if (!G.queue.length) { const g = G; G = null; return g.done(g); }
  G.draw();
};
const reading = () => {
  const q = cur(), p = P[q.id], ask = G.phase === "ask", k = ask ? q.k : G.k, [a, , b, en] = p.s[k];
  const card = yomi(ask ? `${jp(a).replace(/([ぁ-んァ-ン]{0,2})$/, `<span class="nb">$1<span class="gap" role="img" aria-label="blank"></span>${/^[。、]/.test(b) ? b[0] : ""}</span>`)}${tail(jp(b.replace(/^[。、]/, "")))}` : full(q.id, k, k === q.k ? G.phase : ""), en, { cls: ask ? "" : "done" });
  const tools = ask
    ? S.down
      ? `<form id="typed"><input id="answer" aria-label="Answer" lang="ja" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Type it, romaji works"><button class="go">Check</button></form><p id="note" class="${G.note ? "" : "idle"}" role="status">${G.note || "The cards are face down. Type the missing part."}</p><div class="row"><button class="ln" data-hint>Hint</button><button class="ln" data-show>Show answer</button></div>`
      : `<p id="note" class="${G.note ? "" : "idle"}" role="status">${G.note || (q.again ? "Once more, in a new sentence." : "Take the card that fits the gap.")}</p><div class="row"><button class="ln" data-hint>Hint</button><button class="ln" data-show>Show answer</button></div>`
    : `<p id="note" role="status">${G.phase === "right" ? `<b lang="ja">${p.title}</b> ${p.en}` : `${G.wrong ? `<b lang="ja">${P[G.wrong].title}</b> means “${P[G.wrong].en}”. ` : ""}This one needs <b lang="ja">${p.title}</b>, “${p.en}”. It comes back in a new sentence.`}</p><div class="row"><button class="go" id="next">Next</button><button class="ln" data-more>Another sentence <small>${G.k + 1} of ${p.s.length}</small></button><button class="ln" data-why>Explanation</button></div><p class="why" id="why" lang="ja" hidden>${p.ja}</p>`;
  return `<section class="reader" aria-label="Reading card">${card}<div class="say ${G.phase}">${tools}</div></section>`;
};
const hands = () => `<div class="hands ${table ? "sr" : ""}" role="group" aria-label="Cards on the mat">${G.slots.map((id, i) => (id ? `<button data-slot="${i}" ${S.down ? "disabled" : ""}>${table ? P[id].title : tori(id)}</button>` : "")).join("")}</div>`;
const wide = () => innerWidth > 860 || innerHeight <= 500;
const place = () => {
  const r = $(".reader")?.getBoundingClientRect(), top = $(".top")?.getBoundingClientRect(), low = $(".after")?.getBoundingClientRect(), rl = rail.getBoundingClientRect();
  if (!r) return;
  if (!wide()) {
    const y = $(".reader .yomi").getBoundingClientRect().bottom, s = $(".say").getBoundingClientRect(), under = s.top < y + 40 ? s.bottom : y, end = low?.height ? low.top : s.top >= y + 40 ? s.top : innerHeight, h = $(".hands:not(.sr)");
    if (h) { h.style.top = `${under + 8}px`; h.style.setProperty("--h", `${(end - under - 24) / 2}px`); }
    return table?.region({ l: 8, r: 8, t: under, b: innerHeight - end });
  }
  table?.region(wide() ? { l: rl.right + 10, r: innerWidth - r.left + 10, t: top?.bottom ?? 0, b: low?.height ? innerHeight - low.top : innerHeight > 500 ? 30 : 6 } : { l: 6, r: 6, t: r.bottom, b: innerHeight - (low?.top ?? rl.top) });
};
const view = (html, cls, on3d) => { app.className = cls; document.body.classList.toggle("session", /deep|reading/.test(cls)); document.body.classList.toggle("typing", !!G && S.down && G.phase === "ask" && on3d); app.innerHTML = html; document.body.classList.toggle("no-fg", !furigana); table?.active(on3d); app.scrollTop = 0; if (on3d) requestAnimationFrame(place); };

const flip = () => `<button class="flip" role="switch" aria-checked="${S.down}" data-flip><i></i>Cards face down</button>`;
const quit = `<button class="ln quit" data-quit>Stop</button>`;
const today = () => {
  if (!S.left.length && !G) return ended();
  if (!G || G.kind !== "reviews") begin({ kind: "reviews", queue: S.left, decoys: DECOYS, done: (g) => { S.missed = g.missed; ended(); }, draw: today });
  const t = unread(), n = G.queue.length - (G.phase === "right");
  view(`<header class="top"><h1><b>${n}</b> ${n === 1 ? "card" : "cards"} to take</h1>${flip()}${quit}</header>${reading()}${hands()}
    ${S.began ? "" : `<div class="after">${t ? `<a class="slip" href="#read-${t.n}"><small>Episode ${t.n}, written for you</small><strong lang="ja">${t.title}</strong><span lang="ja">${jp(t.lines[0])}</span></a>` : ""}${S.learned ? "" : `<a class="slip fan" href="#learn"><small>${BATCH.length} new cards</small><span class="minis">${BATCH.map((b) => tori(b, "xs")).join("")}</span><span>Learn them and Episode 4 gets written</span></a>`}</div>`}${foot}`, `play ${S.began ? "deep" : "home"}`, true);
};
const ended = () => {
  table?.deal([]); const t = unread(), again = [...new Set(S.missed)];
  view(`<section class="end"><h1 lang="ja">今日の札、<br>ぜんぶ取りました。</h1><p>Every card is off the mat. ${again.length ? `You saw ${again.map((x) => `<b lang="ja">${P[x].title}</b>`).join(", ")} again in a new sentence.` : "Nothing had to come back."}</p>
    <div class="doors">${t ? `<a class="slip" href="#read-${t.n}"><small>Episode ${t.n}, written for you</small><strong lang="ja">${t.title}</strong><span>${t.en}</span></a>` : ""}${S.learned ? "" : `<a class="slip fan" href="#learn"><small>${BATCH.length} new cards</small><span class="minis">${BATCH.map((b) => tori(b, "xs")).join("")}</span><span>Learn them and Episode 4 gets written</span></a>`}${!t && S.learned ? `<a class="slip" href="#cards"><small>The box</small><strong>See all your cards</strong></a>` : ""}</div></section>${foot}`, "over", true);
};

let L = { i: 0, turned: false };
const learn = () => {
  if (S.learned) return go(S.written ? "read" : "today");
  G = null; const id = BATCH[L.i], p = P[id];
  view(`<header class="top"><h1>New card ${L.i + 1} of ${BATCH.length}</h1><p>${L.turned ? "Read them again with the meaning in mind." : "Read the three sentences. What does the card do?"}</p></header>
    <div class="lesson ${L.turned ? "turned" : ""}"><div class="big"><button class="turn" data-turn aria-label="${L.turned ? p.en : "Turn the card over"}"><span class="side a">${tori(id, "xl")}</span><span class="side b"><strong>${p.en}</strong><em>${p.form}</em><span lang="ja">${p.ja}</span></span></button></div>
    <div class="three">${p.s.map((s, k) => yomi(full(id, k), L.turned ? s[3] : "", { cls: L.turned ? "" : "mute" })).join("")}</div></div>
    <div class="bar">${L.turned ? `<button class="go" data-lnext>${L.i + 1 < BATCH.length ? "Next card" : "Play the three cards"}</button>` : `<button class="go" data-turn>Turn it over</button>`}</div>${foot}`, "learn", false);
};
const quiz = () => {
  if (!G || G.kind !== "quiz") begin({ kind: "quiz", queue: BATCH, decoys: QUIZ_DECOYS, done: () => { S.learned = true; BATCH.forEach((b) => (S.mastery[b] = "Learning")); go("write"); }, draw: quiz });
  view(`<header class="top"><h1><b>${G.queue.length - (G.phase === "right")}</b> new cards</h1>${flip()}${quit}</header>${reading()}${hands()}${foot}`, "play deep", true);
};

const write = () => {
  if (!S.learned) return go("learn");
  G = null; const t = TEXTS[3], uses = t.uses;
  table?.faceDown(false); table?.deal(uses.map((u) => P[u]), { cols: 3 });
  view(`<header class="top"><h1>Episode 4 is being written</h1><p>From the cards of your last 3 batches</p>${quit}</header><section class="reader wide"><article class="yomi sheet"><h2 lang="ja">${t.title}</h2><div class="ja" lang="ja">${t.lines.map((l, i) => `<p style="--i:${i}">${text(l, t.batch)}</p>`).join("")}</div></article><div class="say"><ol class="steps"><li>Writing</li><li>Checking grammar and words</li><li>Second model reads it</li></ol><div class="row"><a class="go off" id="open" href="#read-4">Read Episode 4</a></div></div></section>${foot}`, "play deep write", true);
  const steps = app.querySelectorAll(".steps li"), ps = app.querySelectorAll(".sheet p"), pace = still ? 0 : 620;
  steps[0].className = "now";
  ps.forEach((el, i) => later(() => { el.classList.add("in"); uses.forEach((_, k) => table?.show(k, false)); const used = [...el.querySelectorAll(".g")].map((g) => uses.indexOf(g.dataset.point)); used.forEach((k) => k >= 0 && table?.show(k)); if (!still && i) el.scrollIntoView({ inline: "end", block: "nearest", behavior: "smooth" }); }, 500 + i * pace));
  const end = 500 + ps.length * pace;
  later(() => { steps[0].className = "ok"; steps[1].className = "now"; uses.forEach((_, k) => table?.show(k, false)); }, end);
  later(() => { steps[1].className = "ok"; steps[2].className = "now"; }, end + (still ? 0 : 900));
  later(() => { steps[2].className = "ok"; S.written = true; $("h1", app).textContent = "Episode 4 is ready"; $("#open").classList.remove("off"); nav(); }, end + (still ? 0 : 1900));
};

const dot = (t) => `<span class="trust ${t.trust}" tabindex="0" role="img" aria-label="${TRUST[t.trust][0]} ${TRUST[t.trust][1]}"><i></i><span lang="ja">${TRUST[t.trust][0]}</span></span>`;
const list = () => {
  const all = texts(), t = unread(), old = all.filter((x) => x !== t);
  view(`<div class="page"><header class="top"><h1>Stories written from your cards</h1><p>${S.learned ? "The next one comes after 3 more Learn batches." : "One more Learn batch and Episode 4 gets written."}</p></header>
  ${t ? `<a class="lead" href="#read-${t.n}"><span class="ja" lang="ja">${jp(t.lines[0])}${jp(t.lines[1])}</span><span class="meta"><small>Episode ${t.n}, ${t.genre.toLowerCase()}, N5</small><strong lang="ja">${t.title}</strong><span>${t.en}</span><span class="minis">${t.batch.map((b) => tori(b, "xs")).join("")}</span><span class="go">Read</span></span></a>` : `<p class="none">You have read every story. Learn three more batches for the next one.</p>`}
  <h2>${t ? "Other episodes" : "Read them again"}</h2><div class="eps">${old.map((x) => `<a href="#read-${x.n}" class="yomi"><p class="ja" lang="ja">${x.title}</p><p class="en">Episode ${x.n}. ${x.en}${S.read.has(x.n) ? "" : " (unread)"}</p></a>`).join("")}</div></div>${foot}`, "paper", false);
};
const story = (n) => {
  const t = TEXTS[n - 1]; if (!t || (n === 4 && !S.written)) return go("read");
  const inside = [...new Set([...t.lines.join("").matchAll(/\[(\w+)\|/g)].map((m) => m[1]))];
  view(`<div class="book"><header class="top"><a class="ln" href="#read">All stories</a><h1><span lang="ja">${t.title}</span> ${dot(t)}</h1><p>Episode ${t.n}, ${t.genre.toLowerCase()}, N5</p><div class="sw"><button data-fg aria-pressed="${furigana}">Furigana</button><button data-up aria-pressed="${upright}">Upright</button></div></header>
    <div class="scroll ${upright ? "up" : "side"}" lang="ja" tabindex="0" aria-label="${t.title}"><h2>${t.title}</h2>${t.lines.map((l) => `<p>${text(l, t.batch)}</p>`).join("")}<div class="owari"><p>おわり</p></div></div>
    <aside id="aside" aria-live="polite"></aside></div>${foot}`, "paper reading", false);
  const aside = $("#aside"), sc = $(".scroll");
  const rest = () => { aside.innerHTML = `<h3>Cards in this story</h3><div class="found">${inside.map((id) => `<button data-find="${id}">${tori(id, "sm")}</button>`).join("")}</div><p>Tap an underlined part to see its card. Tap a word for its meaning.</p><div class="row fin"><button class="go" data-finish="${n}">Done reading</button></div><p class="fine">Nothing here is graded.</p>`; };
  rest();
  const card = (el) => { const id = el.dataset.point, key = `${n}:${[...sc.querySelectorAll(".g")].indexOf(el)}`, p = P[id]; sc.querySelectorAll(".on").forEach((x) => x.classList.remove("on")); el.classList.add("on"); aside.innerHTML = `<div class="got">${tori(id, "md")}<div><strong>${p.en}</strong><p>${p.form}</p></div></div><p class="q">Did you understand it here?</p><div class="row"><button class="mark yes" data-mark="yes" aria-pressed="${S.marks[key] === "yes"}">Understood</button><button class="mark no" data-mark="no" aria-pressed="${S.marks[key] === "no"}">Not yet</button></div><div class="row"><a class="ln" href="#card-${id}">${p.s.length > 1 ? `${p.s.length} more sentences` : "Open the card"}</a><button class="ln" data-rest>Close</button></div>`; aside.dataset.key = key; aside.on = el; };
  sc.querySelectorAll(".g").forEach((g, i) => (g.dataset.m = S.marks[`${n}:${i}`] ?? ""));
  sc.onclick = (e) => {
    const g = e.target.closest(".g"), w = e.target.closest(".w");
    if (g) card(g);
    else if (w) { sc.querySelectorAll(".on").forEach((x) => x.classList.remove("on")); w.classList.add("on"); aside.innerHTML = `<div class="word"><strong lang="ja">${w.dataset.word}</strong>${w.dataset.yomi ? `<span lang="ja">${w.dataset.yomi}</span>` : ""}<p>${w.dataset.gloss}</p></div><div class="row"><button class="ln" data-rest>Close</button></div>`; }
  };
  aside.onclick = (e) => {
    const f = e.target.closest("[data-find]"), m = e.target.closest("[data-mark]");
    if (f) { const el = sc.querySelector(`[data-point="${f.dataset.find}"]`); el.scrollIntoView({ inline: "center", block: "center", behavior: still ? "auto" : "smooth" }); card(el); }
    if (m) { S.marks[aside.dataset.key] = m.dataset.mark; aside.on.dataset.m = m.dataset.mark; card(aside.on); }
    if (e.target.closest("[data-rest]")) { sc.querySelectorAll(".on").forEach((x) => x.classList.remove("on")); rest(); }
    if (e.target.closest("[data-finish]")) { S.read.add(n); nav(); go(S.left.length ? "today" : "read"); }
  };
  sc.onwheel = (e) => { if (upright && !e.shiftKey && Math.abs(e.deltaY) > Math.abs(e.deltaX)) { sc.scrollLeft -= e.deltaY; e.preventDefault(); } };
};

let level = "N5", find = "";
const shelf = () => POINTS.filter((p) => !find || p.card.join("").includes(find) || p.en.includes(find.toLowerCase())).map((p) => { const m = S.mastery[p.id]; return `<a class="held ${m}" href="#card-${p.id}">${m === "New" ? `<span class="tori back"></span>` : tori(p.id)}${m === "New" ? `<span lang="ja">${P[p.id].title}</span>` : ""}<small>${p.en}</small></a>`; }).join("") || `<p class="none">No card matches “${find.replace(/[<&]/g, "")}”.</p>`;
const box = () => {
  view(`<div class="page"><header class="top"><h1>Your box of cards</h1><p>${known()} of ${POINTS.length} Known. Face-down cards are still New.</p></header><div class="tools"><div class="lv" role="group" aria-label="Level">${["N5", "N4", "N3", "N2", "N1"].map((l) => `<button data-level="${l}" aria-pressed="${l === level}">${l}</button>`).join("")}</div><input id="find" type="search" aria-label="Find a card" placeholder="Find a card" value="${find.replace(/"/g, "")}"></div>
  <div class="shelf">${level === "N5" ? shelf() : `<p class="none">This sample only holds N5 cards. ${level} would fill the same way.</p>`}</div></div>${foot}`, "paper", false);
  $("#find").oninput = (e) => { find = e.target.value.trim(); level === "N5" && ($(".shelf").innerHTML = shelf()); };
};
const card = (id) => {
  const p = P[id]; if (!p) return go("cards");
  const m = S.mastery[id], met = texts().filter((t) => t.lines.join("").includes(`[${id}|`));
  view(`<div class="page one"><header class="top"><a class="ln" href="#cards">All cards</a></header><div class="hero">${tori(id, "xl")}<div><h1>${p.en}</h1><p class="form">${p.form}</p>${p.ja ? `<p class="jaex" lang="ja">${p.ja}</p>` : ""}<p class="mast ${m}"><i></i>${m}, N5</p>${m === "New" && BATCH.includes(id) ? `<a class="go" href="#learn">Learn now</a>` : ""}</div></div>
  <h2>Sentences with this card</h2><div class="three">${p.s.map((s, k) => yomi(full(id, k), s[3])).join("")}</div>${met.length ? `<h2>Met in your stories</h2><ul class="met">${met.map((t) => `<li><a href="#read-${t.n}"><span lang="ja">${t.title}</span> Episode ${t.n}</a><p lang="ja">${jp(t.lines.find((l) => l.includes(`[${id}|`)))}</p></li>`).join("")}</ul>` : ""}</div>${foot}`, "paper", false);
};

const nav = () => {
  const h = location.hash.slice(1) || "today", u = unread();
  rail.innerHTML = `<a class="logo" href="#today" aria-label="ibbun, Today" lang="ja">一文</a>${[["today", "今日", "Today", S.left.length || ""], ["learn", "習う", "Learn", S.learned ? "" : BATCH.length], ["read", "読む", "Read", u ? 1 : ""], ["cards", "札箱", "Cards", ""]].map(([id, ja, en, n]) => `<a href="#${id === "learn" && S.learned ? "write" : id}" class="tag" ${h.startsWith(id) || (id === "cards" && h.startsWith("card-")) || (id === "learn" && ["quiz", "write"].includes(h)) ? `aria-current="page"` : ""}><span lang="ja">${ja}</span><small>${en}</small>${n ? `<b>${n}</b>` : ""}</a>`).join("")}`;
};
const route = () => {
  timers.forEach(clearTimeout); timers = [];
  const h = location.hash.slice(1) || "today", [a, b] = h.split("-");
  if (a !== "today" && a !== "quiz") G = null;
  nav();
  ({ today, learn, quiz, write, read: () => (b ? story(+b) : list()), cards: box, card: () => card(b) }[a] ?? today)();
};

document.addEventListener("click", (e) => {
  const at = (s) => e.target.closest(s);
  if (at("[data-slot]")) pick(+at("[data-slot]").dataset.slot);
  else if (at("#next")) { next(); nav(); }
  else if (at("[data-quit]")) { S.began = false; location.hash.length > 1 && location.hash !== "#today" ? go("today") : route(); }
  else if (at("[data-hint]")) say(`${P[cur().id].form.replace(/ \+ [^+]*$/, "")} comes before it.`);
  else if (at("[data-show]")) { G.phase = "miss"; G.wrong = null; G.k = cur().k; settle(-1); }
  else if (at("[data-more]")) { G.k = (G.k + 1) % P[cur().id].s.length; G.draw(); $("[data-more]").focus({ preventScroll: true }); }
  else if (at("[data-why]")) { const w = $("#why"); w.hidden = !w.hidden; if (!wide() || innerHeight <= 500) $("#note").hidden = !w.hidden; place(); }
  else if (at("[data-flip]")) { S.down = !S.down; table?.faceDown(S.down); if (G.phase === "ask") G.note = ""; G.draw(); $(S.down ? "#answer" : "[data-flip]")?.focus({ preventScroll: true }); }
  else if (at("[data-turn]")) { L.turned = !L.turned; learn(); }
  else if (at("[data-lnext]")) { if (L.i + 1 < BATCH.length) { L = { i: L.i + 1, turned: false }; learn(); } else { L = { i: 0, turned: false }; go("quiz"); } }
  else if (at("[data-fg]")) { furigana = !furigana; document.body.classList.toggle("no-fg", !furigana); at("[data-fg]").setAttribute("aria-pressed", furigana); }
  else if (at("[data-up]")) { upright = !upright; route(); }
  else if (at("[data-level]")) { level = at("[data-level]").dataset.level; box(); }
  else if (at("[data-go-reset]")) { S = fresh(); G = null; L = { i: 0, turned: false }; go("today"); }
});
document.addEventListener("submit", (e) => {
  if (e.target.id !== "typed") return;
  e.preventDefault();
  const v = kana($("#answer").value.trim(), true).replace(/^[〜~]/, ""), q = cur(); if (!v) return say("Type an answer first.");
  if (/[a-z]/.test(v)) return say("Some letters are not Japanese yet.");
  const same = Object.values(P).find((p) => p.title === v);
  if (same) return answer(same.id, -1);
  G.phase = "miss"; G.wrong = null; G.k = q.k; settle(-1);
});
document.addEventListener("input", (e) => { if (e.target.id === "answer" && !e.isComposing) { const v = kana(e.target.value, false); if (v !== e.target.value) e.target.value = v; } });
document.addEventListener("focusin", (e) => { const s = e.target.closest?.("[data-slot]"); table?.focus(s ? +s.dataset.slot : -1); });
document.addEventListener("keydown", (e) => { if (["Enter", " "].includes(e.key) && e.target.matches?.(".w, .g")) { e.preventDefault(); e.target.click(); } if (G?.phase === "ask" && !S.down && /^[1-8]$/.test(e.key) && e.target.tagName !== "INPUT" && !e.metaKey && !e.ctrlKey) pick(+e.key - 1); });
addEventListener("resize", () => requestAnimationFrame(place));
addEventListener("hashchange", route);

try {
  await Promise.race([Promise.all([document.fonts.load(`600 60px "Klee One"`, POINTS.map((p) => p.card.join("")).join(""))]), new Promise((r) => setTimeout(r, 3000))]);
  table = (await import("./table.js")).createTable(host, { onPick: pick });
} catch (err) { console.warn("No 3D here, flat cards instead.", err); document.body.classList.add("flat"); }
route();
document.body.dataset.ready = "";
