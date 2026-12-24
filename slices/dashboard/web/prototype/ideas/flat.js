// PROTOTYPE, throwaway. Ideas 1 to 13, flat.
const rnd = (s) => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
const range = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const LINE = [..."雨がふっているから、今日はうちで本を読みました。"];
const POINTS = ["たい", "まえに", "てから", "つもり", "ほうがいい"];
const D = "〇一二三四五六七八九";
const go = `<button class="go" data-act="review" data-b="go"></button>`;
const rd = `<button class="rd" data-act="read" data-b="read"></button>`;
const ln = `<button class="ln" data-act="learn" data-b="learn"></button>`;
const dots = (id, r) => `<pattern id="${id}" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><circle cx="2.5" cy="2.5" r="${r}" fill="#1a1a1a"/></pattern>`;

const newspaper = {
  id: "newspaper", ja: "新聞", en: "Morning paper", dim: "2D", map: "Today is a front page read right to left. Reviews are the headline, the text is the serial novel.",
  html: `<div class="np"><header lang="ja"><b>一文新聞</b><span>令和八年十二月二十三日　水曜日　連続六日目</span></header>
  <h1 lang="ja">復習<em data-b="leftK"></em>件</h1>
  <section class="np-a"><h2 data-b="say"></h2><p>Six days in a row so far. The oldest one was due at seven this morning.</p>${go}</section>
  <figure><svg viewBox="0 0 300 330" preserveAspectRatio="xMidYMid slice"><defs>${dots("ht", 1.2)}${dots("ht2", 2.1)}</defs><rect width="300" height="330" fill="url(#ht)"/><path d="M0 250 60 190 110 215 170 160 230 205 300 170V330H0Z" fill="url(#ht2)"/>${range(60, (i) => `<path d="M${(i * 53) % 320} ${(i * 97) % 330}l-7 26" stroke="#f1eee6" stroke-width="1.6"/>`).join("")}<path d="M52 176C60 96 130 74 156 74s100 22 106 102c-14-12-28-12-38 0-12-12-28-12-38 0-10-12-30-12-40 0-10-12-28-12-40 0-12-12-34-12-54 0Z" fill="#141414"/><path d="M156 64v150c0 22-28 22-28 2" fill="none" stroke="#141414" stroke-width="6"/><path d="M156 74C130 90 116 130 116 176M156 74c26 16 40 56 40 102" fill="none" stroke="#f1eee6" stroke-width="2"/></svg><figcaption lang="ja">雨がふっているから、今日はうちにいます。</figcaption></figure>
  <section class="np-b"><h3 lang="ja">新しい文法</h3><ul lang="ja">${POINTS.map((p) => `<li>〜${p}</li>`).join("")}</ul>${ln}</section>
  <section class="np-c"><h3 lang="ja">連載小説<small>第三回</small></h3><p lang="ja">駅に着いたとき、雨はもうやんでいた。田中さんは傘をたたんで、空を見た。電車はまだ来ない。ベンチに小さい猫がすわっている。</p>${rd}</section>
  <section class="np-d"><h3 lang="ja">進み具合</h3><dl><dt>N5</dt><dd><i style="width:44%"></i></dd><dt>N4</dt><dd></dd><dt>N3</dt><dd></dd><dt>N2</dt><dd></dd><dt>N1</dt><dd></dd></dl><p>52 of 118 N5 points Known</p></section></div>`,
};

const manuscript = {
  id: "manuscript", ja: "原稿用紙", en: "Manuscript paper", dim: "2D", map: "Every Review inks one character. Finish all 24 and the sentence is written, and the teacher draws a flower circle.",
  html: `<div class="gk"><div class="gk-page" lang="ja"><div class="gk-cols"></div><svg class="gk-hana" viewBox="0 0 200 200"><path d="M100 100c6-10 22-4 20 10s-26 20-38 6-4-46 22-46 46 24 42 52-34 44-62 38-46-36-40-66 34-50 64-46" fill="none"/><path d="M52 40c-14-26 22-34 30-14 6-24 40-22 38 4 20-16 44 8 28 28 26-2 32 34 8 40 20 16 2 44-22 34 4 26-30 34-42 12-12 22-44 12-40-12-26 8-42-22-22-38-24-10-14-44 12-40" fill="none"/></svg></div>
  <aside><p class="gk-n"><b data-b="left"></b> Reviews left</p>${go}${rd}${ln}<p class="gk-s">N5: 52 of 118 Known<br>6 days in a row</p></aside></div>`,
  mount(root) {
    const rows = root.clientHeight > root.clientWidth ? 8 : 6;
    const cols = [[..."今日の復習"], ...range(24 / rows, (i) => LINE.slice(i * rows, i * rows + rows)), []];
    root.querySelector(".gk").style.setProperty("--rows", rows);
    let k = 0;
    const cell = (ch, ink) => `<span class="${ink ? "s" : "t"} ${ch && "、。".includes(ch) ? "p" : ""}" ${ink ? `data-k="${k++}"` : ""}>${ch}</span>`;
    root.querySelector(".gk-cols").innerHTML = cols.map((c, ci) => `<div class="gk-col">${range(rows, (r) => cell(c[r] ?? "", ci > 0 && !!c[r])).join("")}</div>`).join("");
    return { set: (s) => root.querySelectorAll("[data-k]").forEach((e) => { e.dataset.on = Number(e.dataset.k) < s.done; e.dataset.now = Number(e.dataset.k) === s.done; }) };
  },
};

const TRAIL = "M700 850 L960 806 L735 752 L985 700 L765 645 L972 592 L800 540 L956 488 L838 432 L934 372 L880 300 L902 236";
const fujiArt = () => {
  const r = rnd(7);
  const cloud = (x, y, w) => `<path d="M${x} ${y}q${w * 0.2}-9 ${w * 0.42}-3t${w * 0.58} 1q-${w * 0.3} 9-${w * 0.55} 6t-${w * 0.45}-4Z"/>`;
  const snow = range(17, (i) => { const x = 838 + i * 8.6, y = 246 + Math.abs(i - 8) * 3, l = 40 + r() * 130; return `<path d="M${x} ${y}q${(i - 8) * 1.8} ${l * 0.5} ${(i - 8) * l * 0.055} ${l}l3-${l * 0.4}q-2-${l * 0.3} 2-${l * 0.6}Z"/>`; });
  const trees = range(1700, () => { const x = r() * 1640 - 20, foot = 900 - 95 * Math.max(0, 1 - Math.abs(x - 900) / 800), y = foot - 60 * r() * r() + 30 + r() * 60; return `M${x.toFixed(0)} ${y.toFixed(0)}v-${(8 + r() * 10).toFixed(0)}`; });
  return `<svg class="fj" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="fs" x2="0" y2="1"><stop offset="0" stop-color="#143b6b"/><stop offset=".16" stop-color="#2f6a9b"/><stop offset=".5" stop-color="#8fb7bd"/><stop offset=".85" stop-color="#eadfc2"/></linearGradient><linearGradient id="fm" x2="0" y2="1"><stop offset="0" stop-color="#4b1f1b"/><stop offset=".2" stop-color="#96321f"/><stop offset=".55" stop-color="#c3502c"/><stop offset=".78" stop-color="#b8683a"/><stop offset=".95" stop-color="#4b6b48"/></linearGradient></defs>
  <rect width="1600" height="900" fill="url(#fs)"/><g fill="#f2ead6" opacity=".93">${range(46, () => cloud(r() * 1700 - 150, 130 + r() * 480, 120 + r() * 330)).join("")}</g>
  <path d="M-20 900C330 800 640 560 862 222l22-14 20 12 18-14 26 18C1090 470 1330 740 1640 862V900Z" fill="url(#fm)"/><clipPath id="fc"><path d="M-20 900C330 800 640 560 862 222l22-14 20 12 18-14 26 18C1090 470 1330 740 1640 862V900Z"/></clipPath><g fill="#f5efe0" clip-path="url(#fc)"><path d="M820 180h170v96l-16 10-14-14-12 20-14-22-16 26-14-24-16 18-12-20-18 20-14-16-24 10Z"/>${snow.join("")}</g><path d="${trees.join("")}" stroke="#23452f" stroke-width="3" stroke-linecap="round"/>
  <path d="${TRAIL}" class="fj-t"/><path d="${TRAIL}" class="fj-d" pathLength="100"/><g class="fj-st" lang="ja"></g><g class="fj-me"><path d="M-26 0 0-22 26 0Z" fill="#f0d9a0" stroke="#1d1a17" stroke-width="3"/><path d="M-13 1h26l5 34h-36Z" fill="#f7f1e3" stroke="#1d1a17" stroke-width="3"/><path d="M24-14 30 38" stroke="#1d1a17" stroke-width="4"/></g></svg>`;
};
const fuji = {
  id: "fuji", ja: "富士登山", en: "Fuji climb", dim: "2D", map: "A woodblock Fuji with its ten stations. N5 is the climb, and today's Reviews carry you one station higher.",
  html: `${fujiArt()}<div class="fj-title" lang="ja"><b>今日の一合</b><i>一文</i></div><div class="fj-act"><p><b data-b="left"></b><span>Reviews to the next station</span></p>${go}${rd}${ln}<small>N5: 52 of 118 Known. 6 days in a row.</small></div>`,
  mount(root) {
    const p = root.querySelector(".fj-t"), L = p.getTotalLength(), me = root.querySelector(".fj-me");
    root.querySelector(".fj-st").innerHTML = range(10, (i) => { const q = p.getPointAtLength((L * (i + 1)) / 10 - 1); return `<g transform="translate(${q.x} ${q.y})"><circle r="6"/><text x="${i % 2 ? 16 : -16}" y="7" text-anchor="${i % 2 ? "start" : "end"}">${i === 9 ? "頂" : D[i + 1] + "合"}</text></g>`; }).join("");
    return { set(s) { const f = 0.4 + (0.1 * s.done) / 24, q = p.getPointAtLength(L * f); me.style.transform = `translate(${q.x}px,${q.y - 34}px)`; root.querySelector(".fj-d").style.strokeDasharray = `${f * 100} 100`; } };
  },
};

const RED = "#d5301e", BG = "#efe6d0", INK = "#17110f", LEAF = "#2f5b34";
const card = (inner) => `<svg class="hf-c" viewBox="0 0 200 320"><rect width="200" height="320" rx="9" fill="${INK}"/><g clip-path="url(#hfc)"><rect width="200" height="320" fill="${BG}"/>${inner}</g></svg>`;
const flower = (x, y, s, c) => `<g transform="translate(${x} ${y}) scale(${s})">${range(5, (i) => `<ellipse rx="9" ry="13" cy="-13" transform="rotate(${i * 72})" fill="${c}"/>`).join("")}<circle r="5" fill="#f4c33b"/></g>`;
const mum = (x, y, s, c) => `<g transform="translate(${x} ${y}) scale(${s})">${range(16, (i) => `<ellipse rx="5" ry="15" cy="-19" transform="rotate(${i * 22.5})" fill="${c}" stroke="${INK}" stroke-width="1.4"/>`).join("")}<circle r="9" fill="${RED}"/></g>`;
const cherry = card(`${range(22, (i) => flower((i * 47) % 200, 20 + ((i * 31) % 120), 0.95 + (i % 3) * 0.2, i % 4 ? "#e8536a" : "#f6d5d4")).join("")}<path d="M0 170q50 30 100 0t100 0v150H0Z" fill="#5a2a6b"/>${range(4, (i) => `<path d="M${i * 50 + 8} 184v140h20V190Z" fill="${i % 2 ? "#e9b93c" : RED}"/>`).join("")}<circle cx="100" cy="246" r="34" fill="${BG}"/><path d="M100 226v40M78 232q14-8 22 0 8-8 22 0v32q-14-8-22 0-8-8-22 0Z" fill="none" stroke="${INK}" stroke-width="4"/>`);
const moon = card(`<rect width="200" height="320" fill="${RED}"/><circle cx="100" cy="112" r="76" fill="#8f1c12"/><path class="hf-lit" fill="#fbf4df"/><path d="M0 230Q100 130 200 230V320H0Z" fill="${INK}"/>${range(26, (i) => `<path d="M${i * 8} ${228 - Math.sin((i / 25) * 3.14) * 44}q${i % 2 ? 6 : -6}-14 ${i % 2 ? 12 : -10}-24" stroke="${INK}" stroke-width="2.4" fill="none"/>`).join("")}<text x="100" y="292" class="hf-n" data-b="leftK" lang="ja"></text>`);
const mums = card(`${[[52, 62, 1.25], [142, 90, 1.35], [60, 150, 1.3], [146, 186, 1.2], [52, 238, 1.2]].map(([x, y, s], i) => `<path d="M${x} ${y}q${100 - x} 60 ${100 - x} 240" stroke="${LEAF}" stroke-width="6" fill="none"/>${mum(x, y, s, i % 2 ? "#f0bb35" : "#fbf4df")}`).join("")}${[[20, 280], [120, 268], [150, 304], [70, 310]].map(([x, y]) => `<path d="M${x} ${y}q14-26 36-14 10 22-12 28-20 4-24-14Z" fill="${LEAF}"/>`).join("")}`);
const TAKEN = [
  ["N5", `<circle cx="130" cy="90" r="46" fill="${RED}"/>${range(5, (i) => `<path d="M${30 + i * 34} ${200 + (i % 2) * 40}q26-50 52 0Z" fill="${LEAF}"/>`).join("")}<path d="M20 320 80 200 100 320Z" fill="${INK}"/>`],
  ["N4", `<path d="M20 320Q60 160 180 60" stroke="${INK}" stroke-width="16" fill="none"/>${flower(80, 170, 1.5, RED)}${flower(140, 90, 1.7, RED)}${flower(50, 250, 1.3, RED)}`],
  ["N3", range(5, (i) => range(7, (j) => `<circle cx="${30 + i * 35}" cy="${40 + j * 27}" r="${17 - j}" fill="#6a3d8f"/>`).join("")).join("")],
  ["N2", range(4, (i) => `<path d="M${40 + i * 40} 320V120" stroke="${LEAF}" stroke-width="10"/><path d="M${40 + i * 40} 130q-30-30 0-60 30 30 0 60Z" fill="#33489c"/>`).join("")],
  ["N1", range(9, (i) => `<path transform="translate(${40 + (i % 3) * 60} ${60 + ((i / 3) | 0) * 90}) rotate(${i * 40})" d="M0-34 8-10 32-16 14 4 22 28 0 14-22 28-14 4-32-16-8-10Z" fill="${i % 2 ? RED : "#e98b2a"}"/>`).join("")],
];
const hanafuda = {
  id: "hanafuda", ja: "花札", en: "Hanafuda hand", dim: "2D", map: "The day is a hand of flower cards on cloth. The moon fills as Reviews get done, and Levels are the cards you have taken.",
  html: `<svg width="0" height="0" style="position:absolute"><clipPath id="hfc"><rect x="9" y="9" width="182" height="302" rx="3"/></clipPath></svg><div class="hf"><div class="hf-hand">
  <div class="hf-s hf-read">${cherry}${rd}<p>One text, about six minutes</p></div><div class="hf-s hf-moon">${moon}${go}<p data-b="say"></p></div><div class="hf-s hf-learn">${mums}${ln}<p lang="ja">たい、まえに、てから、つもり、ほうがいい</p></div></div>
  <div class="hf-took">${TAKEN.map(([n, a], i) => `<div data-off="${i > 0}">${card(a)}<b>${n}</b><span>${i ? "later" : "52 of 118"}</span></div>`).join("")}</div></div>`,
  mount(root) {
    const m = root.querySelector(".hf-lit"), R = 76;
    return { set(s) { const k = 0.06 + (0.94 * s.done) / 24, rx = Math.abs(1 - 2 * k) * R; m.setAttribute("d", `M100 36A${R} ${R} 0 0 1 100 188A${rx} ${R} 0 0 ${k > 0.5 ? 1 : 0} 100 36Z`); } };
  },
};

const station = {
  id: "station", ja: "駅", en: "Station platform", dim: "2D", map: "Today is a stop on the line. The departure board lists what leaves next, the sign says where you are.",
  html: `<div class="ek"><div class="ek-led" lang="ja"><div><span>種別</span><span>行先</span><span>時間</span><span>のりば</span></div>
  <div class="r1"><span>各停</span><span>復習<small>Reviews</small></span><span><b data-b="left"></b>件</span><span>1</span></div><div class="r2"><span>快速</span><span>読み物<small>Episode 3</small></span><span>6分</span><span>2</span></div><div class="r3"><span>特急</span><span>新文法<small>New points</small></span><span>5件</span><span>3</span></div></div>
  <div class="ek-sign"><div class="ek-main"><i class="ek-lv">N5<b>52</b></i><h1 lang="ja">復習</h1><p lang="ja" class="k">ふくしゅう</p><p class="ro">Fukushū</p></div><div class="ek-band"><i></i></div><div class="ek-nx"><div><b lang="ja">昨日</b><span>Kinō, day 5</span></div><div><b lang="ja">読み物</b><span>Yomimono</span></div></div></div>
  <div class="ek-line"><svg viewBox="0 0 1000 60" preserveAspectRatio="none"><path d="M20 30H980"/></svg><ol>${range(25, (i) => `<li data-i="${i}">${i % 6 ? "" : `<span>${i === 0 ? "Start" : i === 24 ? "Done" : i}</span>`}</li>`).join("")}</ol><i class="ek-tr"></i></div><div class="ek-edge">${go}${rd}${ln}</div></div>`,
  mount: (root) => ({ set(s) { root.querySelector(".ek-tr").style.left = `${2 + (96 * s.done) / 24}%`; root.querySelectorAll(".ek-line li").forEach((e) => (e.dataset.on = Number(e.dataset.i) <= s.done)); } }),
};

const cat = `<svg class="cat" viewBox="0 0 200 180"><path d="M30 180C8 120 22 62 40 14c16 12 30 20 38 30q22-6 44 0c8-10 22-18 38-30 18 48 32 106 10 166Z" fill="#fff" stroke="#000" stroke-width="6" stroke-linejoin="round"/><path d="M40 14c16 12 30 20 38 30-20 8-34 24-42 44-6-20-4-48 4-74Z"/><ellipse cx="72" cy="96" rx="11" ry="17"/><ellipse cx="130" cy="96" rx="11" ry="17"/><circle cx="76" cy="89" r="5" fill="#fff"/><circle cx="134" cy="89" r="5" fill="#fff"/><path d="M95 118h12l-6 7Zm6 7q-3 14-17 11m17-11q3 14 17 11M12 106l34 6M10 130l36-4M190 106l-34 6M192 130l-36-4" fill="none" stroke="#000" stroke-width="4" stroke-linecap="round"/></svg>`;
const manga = {
  id: "manga", ja: "漫画", en: "Manga page", dim: "2D", map: "A page read right to left. The first panel shouts the count, and the cat asks your first Review out loud.",
  html: `<div class="mg"><div class="p p1"><div class="mg-rays"></div><span class="sfx a" lang="ja">ドドド</span><span class="sfx b" lang="ja">ドン</span><h1><b data-b="left"></b><span lang="ja">件！</span></h1><p class="cap" data-b="say"></p></div>
  <div class="p p2"><div class="tone"></div>${cat}<div class="bub" lang="ja"><p>雨がふって<u></u>から、うちにいます。</p></div>${go}</div>
  <div class="p p3"><div class="tone t2"></div><svg viewBox="0 0 200 120"><path d="M100 24C70 4 30 8 10 20v88c24-12 60-14 90 6 30-20 66-18 90-6V20C170 8 130 4 100 24Z" fill="#fff" stroke="#000" stroke-width="5"/><path d="M100 24v90M26 36q32-8 60 6M26 54q32-8 60 6M26 72q32-8 60 6M174 36q-32-8-60 6M174 54q-32-8-60 6M174 72q-32-8-60 6" fill="none" stroke="#000" stroke-width="4"/></svg><span class="sfx c" lang="ja">パラッ</span>${rd}</div>
  <div class="p p4"><ul lang="ja">${POINTS.map((p, i) => `<li style="--i:${i}">${p}</li>`).join("")}</ul><p class="cap">Five newcomers</p>${ln}</div>
  <div class="p p5"><p><b>N5</b> 52 of 118 Known</p><i><s></s></i><p>Day 6 in a row. To be continued.</p><span lang="ja">つづく</span></div></div>`,
};

const noren = {
  id: "noren", ja: "暖簾", en: "Shop front", dim: "2D", map: "You arrive at a small shop. The curtain parts as you work, and each wooden plaque is something to order.",
  html: `<div class="nr"><div class="nr-sign" lang="ja"><b>一文</b></div><div class="nr-in"><i></i><div class="nr-greet"><p lang="ja">いらっしゃいませ</p><p>Come in. <span data-b="say"></span></p></div></div><div class="nr-rod"></div><div class="nr-c" lang="ja">${["", "文", "", "", "法", ""].map((c, i) => `<div class="nr-p ${c && "m"}" style="--i:${i}">${c && `<b>${c}</b>`}</div>`).join("")}</div>
  <div class="nr-lat l"></div><div class="nr-lat r"></div><div class="nr-fuda"><button data-act="review"><b lang="ja">復習</b><em data-b="leftK" lang="ja"></em><span data-b="go"></span></button><button data-act="read"><b lang="ja">読み物</b><em lang="ja">一</em><span data-b="read"></span></button><button data-act="learn"><b lang="ja">新文法</b><em lang="ja">五</em><span data-b="learn"></span></button></div>
  <div class="nr-lamp" lang="ja">営業中</div><div class="nr-step"><span>N5: 52 of 118 Known</span><span>6 days in a row</span></div></div>`,
  mount: (root) => ({ set(s) { root.style.setProperty("--open", s.done / 24); } }),
};

const enso = {
  id: "enso", ja: "円相", en: "Ink circle", dim: "2D", map: "One hanging scroll and nothing else. The brush circle closes as Reviews get done.",
  html: `<div class="en"><div class="en-wall"></div><div class="en-scroll"><div class="en-silk"><div class="en-paper"><canvas></canvas><b lang="ja" data-b="leftK"></b><i lang="ja">一文</i></div></div></div><div class="en-l"><h1 data-b="say"></h1>${go}${rd}${ln}</div><p class="en-r" lang="ja">雨がふっているから、今日はうちで本を読みました。</p><p class="en-f">N5: 52 of 118 Known. 6 days in a row.</p></div>`,
  mount(root) {
    const c = root.querySelector("canvas"), g = c.getContext("2d"), FULL = Math.PI * 1.93, from = Math.PI * 0.62;
    c.width = c.height = 900;
    const hairs = range(170, (i) => { const r = rnd(i * 97 + 11); r(); return { o: (i / 170 - 0.5) * 100 + r() * 4, w: 0.8 + r() * 2.6, a: 0.35 + r() * 0.6, dry: 0.45 + r() * 0.8 }; });
    let cur = 0, want = 0, raf = 0;
    const ring = (alpha, end) => {
      for (const b of hairs) {
        g.beginPath();
        for (let t = 0; t <= Math.min(end, b.dry * FULL); t += 0.035) {
          const R = 330 + b.o * (1 - (0.38 * t) / 6) + Math.sin(t * 1.7 + 1) * 9, a = from + t;
          g[t ? "lineTo" : "moveTo"](450 + Math.cos(a) * R, 450 + Math.sin(a) * R * 0.97);
        }
        g.lineWidth = b.w; g.strokeStyle = `rgba(22,20,19,${b.a * alpha})`; g.stroke();
      }
    };
    const draw = () => { g.clearRect(0, 0, 900, 900); ring(0.07, FULL); if (cur > 0) ring(1, FULL * cur); };
    const tick = () => { cur += (want - cur) * 0.12; if (Math.abs(want - cur) < 0.002) cur = want; draw(); if (cur !== want) raf = requestAnimationFrame(tick); };
    return { set(s) { want = s.done / 24; cancelAnimationFrame(raf); tick(); }, dispose: () => cancelAnimationFrame(raf) };
  },
};

const OLD = [["二十二", "語"], ["二十一", "言"], ["二十", "習"], ["十九", "学"], ["十八", "読"], ["十七", "書"]];
const seal = `<i class="seal"><span lang="ja">一文<br>合格</span></i>`;
const goshuin = {
  id: "goshuin", ja: "御朱印帳", en: "Shrine stamp book", dim: "2D", map: "A temple stamp book that unfolds one page a day. Finish today and the red seal comes down on today's page.",
  html: `<div class="gs"><div class="gs-book"><section class="gs-now"><p class="d" lang="ja">十二月二十三日</p><b class="k" lang="ja">文</b>${seal}<div class="gs-n"><b data-b="left"></b><span>Reviews until the seal</span></div></section>${OLD.map(([d, k]) => `<section class="gs-old"><p class="d" lang="ja">十二月${d}日</p><b class="k" lang="ja">${k}</b>${seal}</section>`).join("")}</div>
  <div class="gs-desk"><h1>Six seals in a row</h1><p>N5: 52 of 118 Known</p><div>${go}${rd}${ln}</div></div></div>`,
};

const matchbox = {
  id: "matchbox", ja: "燐寸", en: "Showa matchbox", dim: "2D", map: "Loud 1950s matchbox print. There are 24 matches in the tray, and each Review strikes one.",
  html: `<div class="mt"><div class="mt-label"><div class="mt-sun"></div><p class="mt-top">GRAMMAR SAFETY MATCHES</p><svg viewBox="0 0 200 190"><circle cx="100" cy="96" r="82" fill="#f4e6c1"/><path d="M40 160C30 110 44 70 60 36c12 10 22 16 28 22q12-4 24 0c6-8 16-14 28-22 14 34 30 74 20 124-34 22-86 22-120 0Z" fill="#1c1a18"/><ellipse cx="82" cy="98" rx="13" ry="16" fill="#f3b62d"/><ellipse cx="120" cy="98" rx="13" ry="16" fill="#f3b62d"/><ellipse cx="82" cy="98" rx="4" ry="14"/><ellipse cx="120" cy="98" rx="4" ry="14"/><path d="M95 118h12l-6 7Z" fill="#d9331f"/><path d="M58 146q43 16 86 0" stroke="#d9331f" stroke-width="10" fill="none"/><circle cx="101" cy="160" r="9" fill="#f3b62d"/></svg><h1 lang="ja">文法燐寸</h1><p class="mt-bot"><span>N5</span><b lang="ja">火の用心</b><span>52/118</span></p></div>
  <div class="mt-tray"><div class="mt-ms">${range(24, (i) => `<button data-act="review" data-i="${i}" style="--r:${(((i * 37) % 7) - 3) * 0.5}deg" aria-label="Strike a match"><i></i></button>`).join("")}</div><div class="mt-count"><b data-b="left"></b><span>matches left<br>Day 6 in a row</span></div></div>
  <div class="mt-strike">${go}${rd}${ln}</div></div>`,
  mount: (root) => ({ set(s) { root.querySelectorAll(".mt-ms button").forEach((e) => { e.dataset.burnt = Number(e.dataset.i) < s.done; e.dataset.lit = Number(e.dataset.i) === s.done - 1; }); } }),
};

const LN = "#231c15";
const walker = (i) => {
  const c = ["#2c4a6e", "#8c3322", "#3f5b3b", "#5b4a6e", "#b5832c"][i % 5];
  const load = i % 4 === 0 ? `<path d="M15-54V50" stroke="${LN}" stroke-width="3"/><path d="M15-54h15v36H15Z" fill="#b13322" stroke="${LN}" stroke-width="1.5"/>` : i % 4 === 2 ? `<path d="M-30 6H28" stroke="${LN}" stroke-width="3"/><rect x="-38" y="6" width="14" height="14" fill="#7a5230" stroke="${LN}"/><rect x="22" y="6" width="14" height="14" fill="#7a5230" stroke="${LN}"/>` : "";
  return `<g class="wk" data-i="${i}" style="--d:${(i % 5) * 0.13}s"><g class="wb"><path d="M-9 0-12 44H12L9 0Z" fill="${c}" stroke="${LN}" stroke-width="2"/><path d="M-10 18h20" stroke="#efe3c2" stroke-width="4"/><path d="M-7 44v13M7 44v13" stroke="${LN}" stroke-width="4"/><circle cy="-6" r="8" fill="#eed3ac" stroke="${LN}" stroke-width="1.6"/><path d="M-20-8Q0-30 20-8Z" fill="#d9b566" stroke="${LN}" stroke-width="2"/>${load}</g></g>`;
};
const kumo = (x, y, w, n = 3) => `<g fill="#d8b45a" stroke="#a98430" stroke-width="2.5">${range(n, (i) => `<rect x="${x + i * 46 - (i % 2) * 90}" y="${y + i * 30}" width="${w - i * 70}" height="36" rx="18"/>`).join("")}</g>`;
const pine = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M0 0C-14-50 22-80 4-150" stroke="#4d3626" stroke-width="13" fill="none"/>${[[-46, -70, 1], [40, -100, 1.1], [-30, -128, 0.9], [10, -160, 1.1]].map(([a, b, k]) => `<path transform="translate(${a} ${b}) scale(${k})" d="M-44 10q6-22 26-20 16-18 36 0 20 0 26 20Z" fill="#3e5e3c" stroke="#223a26" stroke-width="2"/>`).join("")}</g>`;
const arch = (x) => { const k = (x - 1480) / 620; return k > 0 && k < 1 ? 340 * k * (1 - k) : 0; };
const house = `<g transform="translate(860 250)" stroke="${LN}" stroke-width="4"><path d="M0 60 180 0 440 90 260 160Z" fill="#c9ad74"/><path d="M0 60V200L260 300V160Z" fill="#e9dcb8"/><path d="M260 160V300L440 226V90Z" fill="#d5c090"/>${range(4, (i) => `<path d="M${52 + i * 52} ${80 + i * 20}v140" stroke-width="3"/>`).join("")}<g stroke-width="3"><path d="M150 66 230 40 300 64 216 92Z" fill="#7a5230"/><path d="M196 58 222 50 246 58 220 68Z" fill="#fbf5e2"/><path d="M142 86q18-52 38 0l6 22h-52Z" fill="#6b4a7e"/><circle cx="160" cy="42" r="14" fill="#eed3ac"/><path d="M146 40q14-26 28 0Z" fill="${LN}"/></g></g>`;
const emaki = {
  id: "emaki", ja: "絵巻", en: "Picture scroll", dim: "2D", map: "A handscroll you pull from right to left. Your 24 Reviews are travellers crossing a bridge, one per answer.",
  html: `<div class="em"><div class="em-roll l"></div><div class="em-win" tabindex="0"><div class="em-long"><svg viewBox="0 0 3200 620"><rect width="3200" height="620" fill="#e6d6ae"/><path d="M0 470Q500 430 1000 470T2000 460 3200 470V620H0Z" fill="#a9b07a"/><path d="M1560 440C1660 500 1500 560 1640 640H2040C1900 580 2050 500 1930 440Z" fill="#7fa3ad"/>${range(9, (i) => `<path d="M${1600 + (i % 3) * 90} ${460 + i * 18}q24-12 48 0t48 0" fill="none" stroke="#dfe9e2" stroke-width="3"/>`).join("")}
  <path d="M1480 474Q1790 304 2100 474" fill="none" stroke="${LN}" stroke-width="30"/><path d="M1480 474Q1790 304 2100 474" fill="none" stroke="#b5482d" stroke-width="23"/>${pine(2330, 470, 1)}${pine(1420, 480, 1.1)}${pine(560, 470, 1.3)}<g class="em-w">${range(24, walker).join("")}</g>
  ${range(9, (i) => { const x = 1480 + (620 * (i + 0.5)) / 9; return `<path d="M${x} ${480 - arch(x)}v-46" stroke="#8c3322" stroke-width="9"/>`; }).join("")}<path d="M1480 436Q1790 266 2100 436" fill="none" stroke="#8c3322" stroke-width="9"/>${house}
  <g class="em-sap">${range(5, (i) => `<g transform="translate(${250 + (i % 3) * 110 + (i > 2 ? 50 : 0)} ${i > 2 ? 560 : 490})"><path d="M0 0v-52" stroke="#4d3626" stroke-width="6"/><circle class="bl" cy="-66" r="26" fill="#e7a5a8" stroke="#a8565c" stroke-width="2"/></g>`).join("")}</g><path d="M-10 330 90 150 150 220 220 120 330 330Z" fill="#7c93a0" stroke="#3e5560" stroke-width="3"/>${kumo(2380, 40, 760)}${kumo(2300, 560, 700, 2)}${kumo(1240, 30, 560)}${kumo(1180, 566, 420, 2)}${kumo(420, 40, 520)}${kumo(-60, 90, 340)}${kumo(620, 566, 420, 2)}</svg>
  <div class="em-t t1"><b lang="ja">今日</b><p data-b="say"></p>${go}</div><div class="em-t t2"><b lang="ja">読</b>${rd}</div><div class="em-t t3"><b lang="ja">新</b>${ln}</div><div class="em-t t4"><p>N5: 52 of 118 Known.<br>N4 is over the mountain.</p></div></div></div><div class="em-roll r"></div></div>`,
  mount(root) {
    const w = root.querySelector(".em-win"), start = () => (w.scrollLeft = w.scrollWidth);
    start();
    const t = setTimeout(start, 60);
    w.addEventListener("wheel", (e) => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { w.scrollLeft -= e.deltaY; e.preventDefault(); } }, { passive: false });
    return {
      set(s) {
        root.querySelectorAll(".wk").forEach((e) => {
          const i = Number(e.dataset.i), x = i < s.done ? 1794 - (s.done - i) * 48 : 2150 + (i - s.done) * 44;
          e.style.transform = `translate(${x}px,${408 - arch(x) + (i % 2) * (x > 2110 || x < 1470 ? 34 : 6)}px)`;
          e.style.opacity = x < 1300 ? 0 : 1;
        });
      },
      dispose: () => clearTimeout(t),
    };
  },
};

const STITCH = [
  `<path d="M0 0 100 100M100 0 0 100M50 0v100M0 50h100M50 0 100 50 50 100 0 50Z"/>`,
  `<circle r="50"/><circle cx="100" r="50"/><circle cy="100" r="50"/><circle cx="100" cy="100" r="50"/><circle cx="50" cy="50" r="50"/>`,
  `<path d="M0 100a50 50 0 0 1 100 0M12 100a38 38 0 0 1 76 0M26 100a24 24 0 0 1 48 0M-50 50a50 50 0 0 1 100 0a50 50 0 0 1 100 0M-38 50a38 38 0 0 1 76 0M62 50a38 38 0 0 1 76 0"/>`,
  range(25, (k) => `<path d="M${(k % 5) * 20 + 10} ${((k / 5) | 0) * 20 + 3}v14M${(k % 5) * 20 + 3} ${((k / 5) | 0) * 20 + 10}h14"/>`).join(""),
  `<path d="M50 0v36L20 50 50 64v36M50 36 80 50 50 64M0 25 20 50 0 75M100 25 80 50 100 75M20 50h60"/>`,
  range(4, (i) => `<rect x="${8 + i * 12}" y="${8 + i * 12}" width="${84 - i * 24}" height="${84 - i * 24}"/>`).join(""),
];
const sashiko = {
  id: "sashiko", ja: "刺し子", en: "Sashiko cloth", dim: "2D", map: "Your whole Level as mended indigo cloth. One patch per Grammar Point, and today's Reviews are 24 stitches.",
  html: `<div class="sk"><svg preserveAspectRatio="xMidYMid slice"></svg><div class="sk-tag"><h1><b data-b="left"></b> stitches today</h1>${go}<div>${rd}${ln}</div></div><p class="sk-f">N5 cloth: 52 of 118 patches sewn. 6 days in a row.</p></div>`,
  mount(root) {
    const svg = root.querySelector("svg"), port = root.clientHeight > root.clientWidth, C = port ? 8 : 17, R = port ? 15 : 7;
    svg.setAttribute("viewBox", `0 0 ${C * 100} ${R * 100}`);
    const tones = ["#1d2f52", "#21365e", "#182844", "#2a4270", "#1a2c4c"];
    const patch = (i) => {
      const col = port ? i % C : C - 1 - ((i / R) | 0), row = port ? (i / C) | 0 : i % R, at = `transform="translate(${col * 100} ${row * 100})"`;
      const base = `<rect width="100" height="100" fill="${i < 118 ? tones[(i * 7 + row) % 5] : "#131f36"}"/>`;
      if (i < 52) return `<g ${at}>${base}<g clip-path="url(#pk)" class="st ${i % 11 === 3 ? "red" : ""}">${STITCH[(i * 7 + row * 3) % 6]}</g></g>`;
      if (i === 52) return `<g ${at}><rect x="3" y="3" width="94" height="94" fill="#efe9da"/>${range(24, (k) => { const a = (k * Math.PI) / 12; return `<path class="nw" data-i="${k}" d="M${50 + Math.cos(a) * 12} ${50 + Math.sin(a) * 12}L${50 + Math.cos(a) * 40} ${50 + Math.sin(a) * 40}"/>`; }).join("")}</g>`;
      return `<g ${at}>${base}${i < 118 ? `<rect x="6" y="6" width="88" height="88" class="un"/>` : ""}</g>`;
    };
    svg.innerHTML = `<defs><clipPath id="pk"><rect x="5" y="5" width="90" height="90"/></clipPath></defs>${range(C * R, patch).join("")}`;
    return { set: (s) => svg.querySelectorAll(".nw").forEach((e) => (e.dataset.on = Number(e.dataset.i) < s.done)) };
  },
};

const maki = (i) => `<button class="mk" data-i="${i}" data-act="review" aria-label="Eat one"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="47" fill="#182019"/><circle cx="50" cy="50" r="40" fill="#f6f2e6"/>${range(16, (k) => { const x = 50 + Math.cos(k * 0.39) * 29, y = 50 + Math.sin(k * 0.39) * 29; return `<ellipse cx="${x}" cy="${y}" rx="5" ry="3.2" transform="rotate(${k * 67} ${x} ${y})" fill="#fff" stroke="#ddd5bf"/>`; }).join("")}<circle cx="50" cy="50" r="19" fill="${["#e2703a", "#d8b63a", "#c9413a", "#5e8d3f"][i % 4]}"/><path d="M38 44q12-9 24 2" stroke="#fff" stroke-opacity=".45" stroke-width="4" fill="none"/></svg></button>`;
const bento = {
  id: "bento", ja: "弁当", en: "Bento box", dim: "2D", map: "The day is one lacquer box, seen from above. Eat the 24 rolls, then the side dishes.",
  html: `<div class="bt"><div class="bt-box"><div class="bt-r"><div class="bt-g">${range(24, maki).join("")}</div><p class="bt-empty">All eaten.</p></div><button class="bt-s a" data-act="read"><svg viewBox="0 0 200 130">${range(3, (i) => `<g transform="translate(${18 + i * 58} 22)"><rect width="50" height="86" rx="9" fill="#f2c443" stroke="#c98f1e" stroke-width="3"/><path d="M8 18q17-9 34 0M8 36q17-9 34 0M8 54q17-9 34 0M8 70q17-9 34 0" fill="none" stroke="#d99f2a" stroke-width="3"/></g>`).join("")}</svg><b data-b="read"></b></button><button class="bt-s b" data-act="learn"><svg viewBox="0 0 200 130">${range(5, (i) => `<g transform="translate(${34 + (i % 3) * 64 + (i > 2 ? 32 : 0)} ${i > 2 ? 96 : 42})"><circle r="25" fill="#e0452f"/><circle cx="-8" cy="-9" r="6" fill="#f7a08c"/><path d="M-6-25q6-9 13-3-2 7-13 3Z" fill="#6aa04f"/></g>`).join("")}</svg><b data-b="learn"></b></button><div class="bt-s c"><svg viewBox="0 0 200 80">${range(9, (i) => `<path d="M${i * 22} 80 ${i * 22 + 11} ${20 + (i % 2) * 14} ${i * 22 + 22} 80Z" fill="#4f8a4a"/>`).join("")}</svg><b>N5: 52 of 118</b><span>6 days in a row</span></div></div>
  <div class="bt-side"><h1 lang="ja">いただきます</h1><p data-b="say"></p>${go}</div><div class="bt-hashi"></div></div>`,
  mount: (root) => ({ set: (s) => root.querySelectorAll(".mk").forEach((e) => (e.dataset.gone = Number(e.dataset.i) < s.done)) }),
};

export const FLAT = [newspaper, manuscript, fuji, hanafuda, station, manga, noren, enso, goshuin, matchbox, emaki, sashiko, bento];
