// PROTOTYPE, throwaway. No tests, no error handling. State lives in memory.
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const root = document.documentElement, stage = $("#stage"), air = $("#air"), q = new URLSearchParams(location.search);
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
let variant = q.get("variant") ?? "A", look = q.get("look") ?? "igusa", mode = q.get("mode") ?? "light", slow = false, find = "", fan = 3;

const ruby = (s) => s.replace(/<([^:>|/]+):([^>|]*)(?:\|([^>|]*))?(?:\|[^>]*)?>/g, (_, w, y, o = "") => (y ? `<ruby>${w}<rt>${y}</rt></ruby>${o}` : w + o));
const jp = (id, k, gap) => { const [a, t, b] = P[id].s[k]; return `${ruby(a)}${gap ? '<span class="gap"></span>' : `<span class="t">${ruby(t)}</span>`}${ruby(b)}`; };
const tori = (id, cls = "") => { const c = P[id].card, n = Math.max(...c.map((x) => x.length)), fs = Math.min(0.4, (c.length > 1 ? 0.92 : 1.12) / n, 0.7 / c.length); return `<span class="tori ${cls}" lang="ja" style="--fs:${fs}"><span class="f">${c.map((x) => `<span>${x}</span>`).join("")}</span><span class="b"></span></span>`; };
const yomi = (id, k, o = {}) => `<article class="yomi"><p class="ja" lang="ja">${jp(id, k, o.gap)}</p>${o.en === false ? "" : `<p class="en">${P[id].s[k][3]}</p>`}</article>`;

const spring = (zeta, hz) => {
  const w = hz * 2 * Math.PI, wd = w * Math.sqrt(1 - zeta * zeta), T = 6.2 / (zeta * w), v = [];
  for (let i = 0; i <= 40; i++) { const t = (i / 40) * T; v.push((1 - Math.exp(-zeta * w * t) * (Math.cos(wd * t) + ((zeta * w) / wd) * Math.sin(wd * t))).toFixed(4)); }
  v[40] = 1; return { easing: `linear(${v.join()})`, duration: T * 1000 };
};
const OUT = "cubic-bezier(.16,1,.3,1)", IO = "cubic-bezier(.65,0,.2,1)", IN = "cubic-bezier(.6,0,.9,.4)";
const calm = { easing: "cubic-bezier(.22,.9,.24,1)", duration: 520 }, snap = spring(0.62, 4.6), bouncy = spring(0.5, 2.5), soft = spring(0.72, 2.4);
const go1 = (el, kf, o) => { const x = still ? 0.001 : slow ? 4 : 1; return el.animate(kf, { fill: "backwards", ...o, duration: (o.duration ?? 300) * x, delay: (o.delay ?? 0) * x }).finished.catch(() => {}); };
const stag = (els, kf, o, step) => Promise.all(els.map((el, i) => go1(el, typeof kf === "function" ? kf(el, i) : kf, { ...o, delay: (o.delay ?? 0) + Math.min(i, 18) * step })));
const rnd = (i, n) => ((Math.sin(i * 12.99) * 43758.5) % 1) * n;
const seen = (els) => els.filter((e) => { const r = e.getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0 && r.right > 0 && r.left < innerWidth; });
const bits = (v) => seen($$(".sec,.held,.slot,.yomi,.txt,.three>*,.sheet,.top>*,.say,.lone", v)).filter((e) => !e.parentElement.closest(".sec,.yomi"));

const V = {
  A: { ja: "箱", name: "Box", says: "calm and heavy",
    nav: (o, n) => { go1(o, { opacity: [1, 0], transform: ["none", "translateY(-16px)"] }, { duration: 200, easing: IN, fill: "both" }); return stag(bits(n), { opacity: [0, 1], transform: ["translateY(34px)", "none"] }, { ...calm, delay: 90 }, 45); },
    list: (v) => stag($$(".row", v), { opacity: [0, 1] }, { duration: 300 }, 90).then(() => 0) && seen($$(".held .tori", v)).forEach((e, i) => go1(e, { translate: ["0 120px", "0 0"] }, { ...calm, delay: 160 + i * 26 })),
    fly: { ...calm, duration: 640, mid: (a) => ({ y: -Math.min(90, a.top - 10), z: 160 }) },
    right: async (el, gap) => { await toGap(el, gap, { duration: 620, easing: IO, lift: -46 }); }, wrong: { transform: ["none", "translateX(-5px)", "translateX(4px)", "none"], duration: 380 },
    deal: (els) => stag(els, (e, i) => ({ opacity: [0, 1, 1], transform: ["translateY(60px)", "none", "none"] }), calm, 45), sweep: (els) => stag(els, { opacity: [1, 0], transform: ["none", "translateY(24px)"] }, { duration: 200, fill: "both" }, 14) },
  B: { ja: "畳", name: "Table", says: "fast, like a real match",
    nav: (o, n) => { const c = seen($$(".held,.slot,.yomi", o)); stag(c, (e, i) => ({ transform: ["none", `translate(${innerWidth * 0.9}px,${-120 + rnd(i, 240)}px) rotate(${50 + rnd(i, 80)}deg)`] }), { duration: 300, easing: IN, fill: "both" }, 9); go1(o, { opacity: [1, 1, 0] }, { duration: 330, fill: "both" });
      return stag(bits(n), (e, i) => ({ opacity: [0, 1, 1], transform: [`translate(${-innerWidth * 0.5}px,${-160 + rnd(i, 200)}px) rotate(${-50 + rnd(i, 50)}deg)`, "none", "none"].slice(0, 3), offset: [0, 0.7, 1] }), { duration: 360, easing: OUT, delay: 150 }, 20); },
    list: () => {}, fly: { ...snap, mid: () => ({ y: 0, z: 0 }), thud: true },
    right: async (el, gap) => { const r = ghost(el); el.style.visibility = "hidden"; thud(5); fill(gap, { scale: [1.9, 1], opacity: [0, 1] }, { ...snap }); await go1(r, { transform: ["none", "translate(-14px,8px) rotate(-7deg)", `translate(${innerWidth * 0.75}px,-${innerHeight * 0.5}px) rotateY(500deg) rotate(120deg)`], offset: [0, 0.14, 1] }, { duration: 460, easing: "cubic-bezier(.3,0,.5,1)", fill: "both" }); r.remove(); },
    wrong: { transform: ["none", "translateX(-13px) rotate(-3deg)", "translateX(11px) rotate(2deg)", "translateX(-6px)", "none"], duration: 260 },
    deal: (els) => stag(els, (e, i) => ({ opacity: [0, 1, 1], transform: [`translate(${innerWidth * 0.6}px,-260px) rotate(70deg)`, "none", "none"], offset: [0, 0.8, 1] }), { duration: 330, easing: OUT }, 32), sweep: (els) => stag(els, (e, i) => ({ transform: ["none", `translate(${innerWidth}px,${rnd(i, 300)}px) rotate(80deg)`] }), { duration: 260, easing: IN, fill: "both" }, 12) },
  C: { ja: "襖", name: "Screens", says: "quiet, like sliding doors",
    nav: async (o, n) => { n.style.visibility = "hidden"; const l = door("l"), r = door("r"); await Promise.all([go1(l, { transform: ["translateX(-101%)", "none"] }, { duration: 330, easing: "cubic-bezier(.5,0,.3,1)" }), go1(r, { transform: ["translateX(101%)", "none"] }, { duration: 330, easing: "cubic-bezier(.5,0,.3,1)" })]); o.remove(); n.style.visibility = ""; stag(bits(n), { opacity: [0, 1] }, { duration: 700, easing: "ease-out", delay: 120 }, 30); await Promise.all([go1(l, { transform: ["none", "translateX(-101%)"] }, { duration: 560, easing: IO, fill: "both" }), go1(r, { transform: ["none", "translateX(101%)"] }, { duration: 560, easing: IO, fill: "both" })]); l.remove(); r.remove(); },
    list: () => {}, fly: null,
    right: async (el, gap) => { go1(el, { opacity: [1, 0], filter: ["none", "blur(5px)"] }, { duration: 420, fill: "both" }); $$(".slot").filter((e) => e !== el).forEach((e) => go1(e, { opacity: [1, 0.35] }, { duration: 500, fill: "both" })); fill(gap, { clipPath: ["inset(0 0 100% 0)", "inset(-5%)"] }, { duration: 720, easing: IO }); await wait(620); },
    wrong: { opacity: [1, 0.25, 0.55], duration: 600, fill: "forwards" },
    deal: (els) => stag(els, { opacity: [0, 1] }, { duration: 620, easing: "ease-out" }, 60), sweep: (els) => stag(els, { opacity: [1, 0] }, { duration: 260, fill: "both" }, 0) },
  D: { ja: "手", name: "Hand", says: "springy and playful",
    nav: (o, n, dir) => { go1(o, { transform: ["none", `translateX(${-dir * 60}%) rotate(${-dir * 7}deg)`], opacity: [1, 0] }, { duration: 260, easing: IN, fill: "both" }); go1(n, { transform: [`translateX(${dir * 46}%) rotate(${dir * 6}deg)`, "none"], opacity: [0, 1] }, { ...soft, delay: 60 }); return stag(bits(n), { scale: [0.8, 1] }, { ...bouncy, delay: 100 }, 34); },
    list: () => {}, fly: { ...soft, mid: () => ({ y: -60, z: 0 }), spin: true },
    right: async (el, gap) => { await toGap(el, gap, { duration: 640, easing: "cubic-bezier(.5,-.3,.3,1)", lift: -120, spin: 360 }); go1($(".play .yomi"), { rotate: ["-1.6deg", "0deg"], scale: [1.03, 1] }, bouncy); },
    wrong: { transform: ["none", "rotate(-9deg) scale(.94)", "rotate(7deg)", "rotate(-4deg)", "rotate(2deg)", "none"], duration: 520 },
    deal: (els) => stag(els, (e, i) => ({ transform: [`translate(${(1.5 - (i % 4)) * 90}px,${innerHeight * 0.5}px) rotate(${(i - 4) * 14}deg) scale(.6)`, "none"], opacity: [0, 1] }), { ...soft }, 42), sweep: (els) => stag(els, (e, i) => ({ transform: ["none", `translate(${(1.5 - (i % 4)) * 80}px,${innerHeight * 0.6}px) scale(.6)`] }), { duration: 260, easing: IN, fill: "both" }, 14) },
};
const wait = (ms) => new Promise((r) => setTimeout(r, still ? 0 : slow ? ms * 4 : ms));
const door = (s) => { const d = document.createElement("div"); d.className = `door ${s}`; stage.append(d); return d; };
const thud = (n) => go1(stage, { transform: ["none", `translateY(${n}px)`, "translateY(-2px)", "none"] }, { duration: 170, delay: 30 });
const ghost = (el, at) => { const t = el.matches(".tori") ? el : $(".tori", el), r = at ?? t.getBoundingClientRect(), g = t.cloneNode(true); g.style.cssText += `;--w:${r.width}px;left:${r.left}px;top:${r.top}px;visibility:visible`; g.classList.remove("hero", "down"); air.append(g); return g; };
const fill = (gap, kf, o) => { const s = document.createElement("span"); s.className = "t"; s.style.display = "inline-block"; s.innerHTML = ruby(P[R.q[R.i]].s[0][1]); gap.replaceWith(s); return go1(s, kf, o); };
const toGap = async (el, gap, { lift, spin = 0, ...o }) => { const g = ghost(el), a = g.getBoundingClientRect(), b = gap.getBoundingClientRect(); el.style.visibility = "hidden"; const x = b.left + b.width / 2 - a.left - a.width / 2, y = b.top + b.height / 2 - a.top - a.height / 2; await go1(g, { transform: ["none", `translate(${x * 0.12}px,${lift + y * 0.05}px) scale(1.12) rotateY(${spin * 0.3}deg)`, `translate(${x}px,${y}px) scale(${b.height / a.height}) rotateY(${spin}deg)`], opacity: [1, 1, 0.2], offset: [0, 0.35, 1] }, { ...o, fill: "both" }); g.remove(); fill(gap, { opacity: [0, 1] }, { duration: 260 }); };

/* A card leaves its place in the list and becomes the page's card, or goes back. */
const flight = async (from, down, to) => {
  const f = V[variant].fly, b = to.getBoundingClientRect(), a = from; if (!f || !b.width) return;
  to.style.visibility = "hidden"; const g = ghost(to, b), s = a.width / b.width, x = a.left - b.left + (a.width - b.width) / 2, y = a.top - b.top + (a.height - b.height) / 2, turn = down[0], end = down[1] ? 180 : 0, m = f.mid(a);
  const k = [{ transform: `translate(${x}px,${y}px) scale(${s}) rotateY(${turn}deg)` }, { transform: `translate(0,0) scale(1) rotateY(${end + (f.spin ? 360 : 0)}deg)` }];
  if (m.y) k.splice(1, 0, { offset: 0.34, transform: `translate(${x * 0.86}px,${y + m.y}px) scale(${s + (1 - s) * 0.25}) rotateY(${turn + (end - turn) * 0.2 + (f.spin ? 60 : 0)}deg)` });
  await go1(g, k, { duration: f.duration, easing: f.easing, fill: "both" }); g.remove(); to.style.visibility = ""; if (f.thud) thud(4);
};

const ORDER = ["today", "read", "cards", "card"];
const shown = () => POINTS.filter((p) => !find || p.card.join("").includes(find) || p.en.includes(find.toLowerCase()));
const held = (p, i) => `<button class="held ${p.m}" data-open="${p.id}" aria-label="${p.card.join("")}, ${p.en}, ${p.m}" style="--lean:${rnd(i, 4).toFixed(1)}deg"><span class="lift" style="display:block">${variant === "C" ? "" : tori(p.id, p.m === "New" ? "down" : "")}</span>${variant === "C" ? `<strong lang="ja">${p.card.join("")}</strong>` : ""}<small>${p.en}</small></button>`;
const LISTS = {
  A: (ps) => [["Learning", ["Learning", "Relearning"]], ["Young", ["Young"]], ["Mature", ["Mature"]], ["New, still face down", ["New"]]].map(([t, ms]) => { const x = ps.filter((p) => ms.includes(p.m)); return x.length ? `<section class="sec"><h2>${t} <b>${x.length}</b></h2><div class="row">${x.map(held).join("")}</div></section>` : ""; }).join(""),
  B: (ps) => `<div class="shelf">${ps.map(held).join("")}</div>`, C: (ps) => `<div class="strips">${ps.map(held).join("")}</div>`,
  D: (ps) => `<div class="face"></div><div class="hand">${ps.map(held).join("")}</div>`,
};
const none = `<p class="lone">No card matches. Clear the search to see them all.</p>`;
const SCREENS = {
  cards: () => ["box", `<header class="top"><h1>Your cards</h1><div class="lv">${["N5", "N4", "N3", "N2", "N1"].map((l) => `<button aria-pressed="${l === "N5"}">${l}</button>`).join("")}</div><input id="find" type="search" aria-label="Search" placeholder="Pattern or meaning" value="${find}"></header><div class="list" style="display:contents">${LISTS[variant](shown()) || none}</div>`],
  card: (id) => { const p = P[id]; return ["one", `<a class="ln" href="#cards">Back to your cards</a>${tori(id, "hero")}<div class="txt"><h1>${p.en}</h1><p><strong>${p.m}</strong></p><p>${p.form}</p>${p.ja ? `<p class="jx" lang="ja">${p.ja}</p>` : ""}</div><h2>Sentences with this card</h2><div class="three">${p.s.map((_, k) => yomi(id, k)).join("")}</div>`]; },
  read: () => { const t = TEXTS[0]; return ["book", `<header class="top"><h1 lang="ja">${ruby(t.title)}</h1></header><div class="sheet" lang="ja" tabindex="0">${t.lines.map((l) => `<p>${ruby(l.replace(/\[\w+\|([^\]]*)\]/g, "«$1»")).replace(/«/g, '<span class="g">').replace(/»/g, "</span>")}</p>`).join("")}</div>`]; },
  today: () => (R.i >= R.q.length ? ["done", `<h1 class="lone">${R.q.length} cards taken</h1><div class="won lone">${R.q.map((x) => tori(x)).join("")}</div><button class="go lone" data-again>Play again</button>`] : ["play", `<header class="top"><h1><span class="count">${R.q.length - R.i}</span>due</h1></header>${yomi(R.q[R.i], 0, { gap: true, en: false })}<div class="mat">${hand().map((x) => `<button class="slot" data-take="${x}" aria-label="${P[x].card.join("")}">${tori(x)}</button>`).join("")}</div><div class="panel"><p class="msg">Take the card that fits.</p></div>`]),
};
const Q = ["nagara", "node", "yori", "takoto"], fresh = () => ({ i: 0, q: Q, busy: false }); let R = fresh();
const hand = () => { const t = R.q[R.i], pool = ["made", "kotoga", "tsumori", "hoshii", "shika", "mashou", "atode", "teiru", "yori", "nagara"].filter((x) => x !== t && P[x]).slice(0, 7); pool.splice((R.i * 3 + 2) % 8, 0, t); return pool; };

let cur = null, here = "", run = 0;
const make = ([cls, html]) => { const v = document.createElement("main"); v.className = `view ${cls}`; v.innerHTML = html; return v; };
const route = async (first) => {
  const [s, id] = (location.hash.slice(1) || "cards").split("-"), to = SCREENS[s] ? s : "cards", old = cur, was = here, me = ++run;
  $$(".view.out,.door", stage).forEach((e) => e.remove()); air.replaceChildren();
  let from = null, down = [0, 0];
  if (to === "card" && opened) from = opened;
  if (to === "cards" && was.startsWith("card-") && old) from = $(".hero", old).getBoundingClientRect();
  if (to === "today" && R.i >= R.q.length) R = fresh();
  cur = make(SCREENS[to](id)); here = id ? `${to}-${id}` : to; rail(to, was);
  if (old) { old.classList.add("out"); stage.append(cur); } else stage.replaceChildren(cur);
  if (to === "cards" && variant === "D") { const k = shown().findIndex((p) => `card-${p.id}` === was); if (k >= 0) fan = k; spread(true); }
  const dir = ORDER.indexOf(to) >= ORDER.indexOf(was.split("-")[0]) ? 1 : -1;
  if (from && V[variant].fly) {
    let t = to === "card" ? $(".hero", cur) : $(`[data-open="${was.slice(5)}"]`, cur);
    if (t && to === "cards") { t.scrollIntoView({ block: "center", inline: "center" }); t = $(".tori", t); down = [0, t.classList.contains("down")]; } else down = [opened?.down ? 180 : 0, 0];
    go1(old, { opacity: [1, 0], transform: ["none", variant === "B" ? "scale(1.04)" : "none"] }, { duration: variant === "B" ? 130 : 240, fill: "both" });
    if (to === "card") stag([...$$(".txt>*,.ln,h2", cur), ...$$(".three>*", cur)], variant === "B" ? { opacity: [0, 1], transform: ["translateX(120px) rotate(4deg)", "none"] } : variant === "D" ? { opacity: [0, 1], transform: ["translateY(50px) scale(.86)", "none"] } : { opacity: [0, 1], transform: ["translateY(20px)", "none"] }, { ...(variant === "A" ? calm : variant === "B" ? snap : soft), delay: variant === "B" ? 70 : 200 }, variant === "B" ? 24 : 50);
    else go1(cur, { opacity: [0, 1] }, { duration: 260 });
    if (t) flight(from, down, t).then(() => {});
  } else if (old && first !== true) V[variant].nav(old, cur, dir);
  else if (to === "today") V[variant].deal($$(".slot", cur)); else V[variant].nav(document.createElement("i"), cur, 1);
  if (to === "cards" && !from) V[variant].list(cur);
  opened = null; await wait(900); if (me === run) $$(".view", stage).forEach((e) => e !== cur && e.remove());
};
let opened = null;

const rail = (to, was) => {
  const at = to === "card" ? "cards" : to, i0 = $("#rail i")?.getBoundingClientRect();
  $("#rail").innerHTML = [["today", "今日", "Today"], ["read", "読む", "Read"], ["cards", "札箱", "Cards"]].map(([h, ja, en]) => `<a href="#${h}" ${h === at ? 'aria-current="page"' : ""}><span lang="ja">${ja}</span><small>${en}</small>${h === at ? "<i style='inset:-1px;width:auto;height:auto'></i>" : ""}</a>`).join("");
  const i = $("#rail i"), b = i.getBoundingClientRect();
  if (i0 && was) go1(i, { transform: [`translate(${i0.left - b.left}px,${i0.top - b.top}px)`, "none"] }, { A: calm, B: snap, C: { duration: 600, easing: IO }, D: bouncy }[variant]);
};

/* the hand: a fan you drag */
const spread = (now) => {
  const hs = $$(".hand .held", cur), n = Math.max(0, Math.min(hs.length - 1, Math.round(fan)));
  hs.forEach((h, i) => { const d = i - fan, near = Math.max(0, 1 - Math.abs(d)); h.style.transition = now || still ? "none" : `transform ${soft.duration * (slow ? 4 : 1)}ms ${soft.easing}`; h.style.transform = `rotate(${d * 7.5}deg) translateY(${26 * near}px) scale(${1 + 0.1 * near})`; h.style.zIndex = 50 - Math.round(Math.abs(d)); h.style.visibility = Math.abs(d) > 9 ? "hidden" : ""; });
  const p = shown()[n], face = $(".face", cur); if (!p || !face || face.dataset.id === p.id) return;
  face.dataset.id = p.id; face.innerHTML = `${yomi(p.id, 0)}<div class="say"><h1>${p.en}</h1><p>${p.form}</p><button class="go" data-lift="${p.id}">Open this card</button></div>`;
  go1($(".yomi", face), { rotate: ["2.5deg", "0deg"], scale: [0.94, 1], opacity: [0.3, 1] }, { ...bouncy });
};
let drag = null;
stage.addEventListener("pointerdown", (e) => { if (e.target.closest(".hand")) drag = { x: e.clientX, f: fan, moved: false }; });
addEventListener("pointermove", (e) => { if (!drag) return; const dx = e.clientX - drag.x; if (Math.abs(dx) > 5) drag.moved = true; if (drag.moved) { fan = Math.max(-0.4, Math.min(shown().length - 0.6, drag.f - dx / 85)); spread(true); } });
addEventListener("pointerup", () => { if (drag?.moved) { fan = Math.max(0, Math.min(shown().length - 1, Math.round(fan))); spread(); setTimeout(() => (drag = null), 0); } else drag = null; });
stage.addEventListener("wheel", (e) => {
  if (e.target.closest(".hand")) { fan = Math.max(0, Math.min(shown().length - 1, fan + Math.sign(e.deltaY || e.deltaX) * 0.5)); spread(); }
  const s = e.target.closest(".strips,.sheet"); if (s && Math.abs(e.deltaY) > Math.abs(e.deltaX)) s.scrollLeft -= e.deltaY;
}, { passive: true });

const take = async (el) => {
  if (R.busy) return; R.busy = true; const id = el.dataset.take, want = R.q[R.i], gap = $(".gap", cur), ok = id === want;
  $$(".slot", cur).forEach((s) => (s.disabled = true));
  const msg = (t) => { $(".panel", cur).innerHTML = `<p class="msg"><strong>${t}</strong><br>${P[want].s[0][3]}</p><button class="go" data-next>Next</button>`; $("[data-next]", cur).focus({ preventScroll: true }); };
  if (ok) { msg("Right."); await V[variant].right(el, gap); }
  else { const { duration, fill: keep, ...kf } = V[variant].wrong; go1(el, kf, { duration, fill: keep ?? "backwards" }); const t = $(`[data-take="${want}"]`, cur); t.dataset.gold = ""; go1(t, { transform: ["none", "translateY(-14px)", "none"] }, { duration: 500, easing: OUT, delay: 160 }); msg(`It was ${P[want].card.join("")}.`); fill(gap, { opacity: [0, 1] }, { duration: 300, delay: 200 }); }
};
const next = async () => {
  R.i++; R.busy = false; if (R.i >= R.q.length) { const old = cur; cur = make(SCREENS.today()); old.classList.add("out"); stage.append(cur); const w = $$(".won .tori", cur); await V[variant].nav(old, cur, 1); w.forEach((e, i) => { e.style.transition = `transform 700ms ${soft.easing}`; e.style.transform = `rotate(${(i - 1.5) * 9}deg) translateY(${Math.abs(i - 1.5) * 9}px)`; }); return setTimeout(() => old.remove(), 400); }
  await V[variant].sweep($$(".slot", cur)); const n = make(SCREENS.today()); cur.replaceWith(n); cur = n; V[variant].deal($$(".slot", cur)); go1($(".yomi", cur), variant === "C" ? { opacity: [0, 1] } : { opacity: [0, 1], transform: [variant === "B" ? "translateX(160px) rotate(5deg)" : "translateY(24px)", "none"] }, { A: calm, B: snap, C: { duration: 700 }, D: soft }[variant]); go1($(".count", cur), { transform: ["translateY(-60%)", "none"], opacity: [0, 1] }, calm);
};

document.addEventListener("click", (e) => {
  const at = (s) => e.target.closest(s), o = at("[data-open]"), l = at("[data-lift]");
  if (o || l) {
    if (drag?.moved) return; const id = o?.dataset.open ?? l.dataset.lift;
    if (o && variant === "D") { const k = shown().findIndex((p) => p.id === id); if (Math.round(fan) !== k) { fan = k; return spread(); } }
    const t = $(`[data-open="${id}"] .tori`, cur); if (t) { const r = t.getBoundingClientRect(); opened = { left: r.left, top: r.top, width: t.offsetWidth, height: t.offsetHeight, down: t.classList.contains("down") }; }
    location.hash = `card-${id}`;
  } else if (at("[data-take]")) take(at("[data-take]")); else if (at("[data-next]")) next(); else if (at("[data-again]")) { R = fresh(); route(); }
  else if (at("[data-step]")) step(+at("[data-step]").dataset.step); else if (at("#bar [data-look]")) { look = at("#bar [data-look]").dataset.look; paint(); }
  else if (at("[data-mode-toggle]")) { mode = mode === "dark" ? "light" : "dark"; paint(); } else if (at("[data-slow]")) { slow = !slow; paint(); } else if (at("[data-replay]")) { R = fresh(); cur = null; route(true); }
});
document.addEventListener("input", (e) => { if (e.target.id !== "find") return; find = e.target.value.trim(); fan = 0; $(".list", cur).innerHTML = LISTS[variant](shown()) || none; if (variant === "D" && shown().length) spread(true); });
addEventListener("keydown", (e) => { if (e.target.matches("input,textarea")) return; if (e.key === "ArrowLeft") step(-1); if (e.key === "ArrowRight") step(1); if (e.key === "Escape" && here.startsWith("card-")) location.hash = "cards"; });
const step = (d) => { const k = Object.keys(V); variant = k[(k.indexOf(variant) + d + k.length) % k.length]; R = fresh(); paint(); cur = null; route(true); };
const LOOKS = { igusa: "Tatami", ai: "Indigo", hi: "Red felt", yuki: "Snow" };
const paint = () => {
  root.dataset.look = look; root.dataset.mode = mode; document.body.className = variant; const v = V[variant];
  history.replaceState(null, "", `?variant=${variant}&look=${look}&mode=${mode}${location.hash}`);
  $("#bar").innerHTML = `<button data-step="-1" aria-label="Previous feel">←</button><b title="${v.says}">${variant} ${v.ja} ${v.name}</b><button data-step="1" aria-label="Next feel">→</button><hr>${Object.entries(LOOKS).map(([k, n]) => `<button class="sw" data-look="${k}" data-mode="${mode}" aria-pressed="${k === look}" aria-label="${n}" title="${n}"></button>`).join("")}<button data-mode-toggle>${mode === "dark" ? "Dark" : "Light"}</button><hr><button data-slow aria-pressed="${slow}" title="Play everything 4 times slower">Slow</button><button data-replay title="Play the entrance again">Replay</button>`;
};
addEventListener("hashchange", () => route()); paint(); document.fonts.ready.then(() => route(true));
