// PROTOTYPE, throwaway. 25 ways Today could be Japanese, one hash per idea.
import { FLAT } from "./flat.js";
import { DEEP } from "./deep-list.js";

const DUE = 24;
const IDEAS = [...FLAT, ...DEEP].map((x, i) => ({ ...x, n: i + 1 }));
const $ = (s, r = document) => r.querySelector(s);
const D = "〇一二三四五六七八九";
export const kan = (n) => (n < 10 ? D[n] : (n < 20 ? "" : D[(n / 10) | 0]) + "十" + (n % 10 ? D[n % 10] : ""));
let stars = new Set();
try { stars = new Set(JSON.parse(localStorage.getItem("ibbun-ideas") ?? "[]")); } catch {}
const saveStars = () => { try { localStorage.setItem("ibbun-ideas", JSON.stringify([...stars])); } catch {} };
const S = { done: 0, read: false, learned: false };
let live = null, filter = "all", token = 0;

const gallery = () => {
  const shown = IDEAS.filter((x) => filter === "all" || filter === x.dim || (filter === "star" && stars.has(x.id)));
  const tools = [["all", "All 25"], ["2D", "2D"], ["3D", "3D"], ["star", `Starred ${stars.size}`]];
  $("#gallery").innerHTML = `<header class="g-head"><div><h1>25 Japanese Todays</h1><p>The same sample day in every sketch: 24 Reviews, one text to read, 5 new Grammar Points. Open one, then drag the slider to play the day forward.</p></div>
  <div class="g-tools">${tools.map(([k, l]) => `<button data-f="${k}" aria-pressed="${filter === k}">${l}</button>`).join("")}</div></header>
  <ol class="g-grid">${shown.map((x) => `<li class="g-card"><a href="#${x.id}"><img loading="lazy" src="thumbs/${x.id}.jpg" alt=""><h2><b>${x.n}</b>${x.en}<span lang="ja">${x.ja}</span><i>${x.dim}</i></h2><p>${x.map}</p></a><button data-star="${x.id}" aria-pressed="${stars.has(x.id)}">${stars.has(x.id) ? "★ Starred" : "☆ Star"}</button></li>`).join("") || "<li>Nothing starred yet.</li>"}</ol>`;
};

const paint = () => {
  if (!live) return;
  const left = DUE - S.done, root = live.root;
  Object.assign(root.dataset, { clear: left === 0, read: S.read, learned: S.learned });
  const v = {
    left, leftK: left ? kan(left) : "完", done: S.done,
    go: left === 0 ? "Reviews done" : S.done ? "Next Review" : "Start Reviews",
    say: left === 0 ? "No Reviews left today." : left === 1 ? "1 Review is waiting." : `${left} Reviews are waiting.`,
    read: S.read ? "Episode 3 read" : "Read episode 3",
    learn: S.learned ? "5 points learned" : "Learn 5 new",
  };
  for (const e of root.querySelectorAll("[data-b]")) if (e.textContent !== String(v[e.dataset.b])) e.textContent = v[e.dataset.b];
  live.set?.(S, left);
  $("#b-done").value = S.done;
  $("#b-n").textContent = `${S.done} of ${DUE}`;
};

const act = (a) => {
  if (a === "review") S.done = Math.min(DUE, S.done + 1);
  if (a === "read") S.read = !S.read;
  if (a === "learn") S.learned = !S.learned;
  paint();
};

const open = async (x) => {
  const t = ++token;
  live?.dispose?.();
  live = null;
  Object.assign(S, { done: Number(new URLSearchParams(location.search).get("done") ?? 0), read: false, learned: false });
  $("#gallery").hidden = true;
  $("#stage").hidden = $("#bar").hidden = false;
  document.title = `${x.n} ${x.en}`;
  $("#bar").innerHTML = `<button data-go="all">All 25</button><button data-go="-1" aria-label="Previous idea">←</button><div class="b-name">${x.n} ${x.en}<span lang="ja">${x.ja}</span></div><button data-go="1" aria-label="Next idea">→</button><div class="b-map">${x.map}</div><label><span class="b-lab">Reviews done</span><input id="b-done" type="range" min="0" max="24" value="0" aria-label="Reviews done"><span id="b-n"></span></label><button data-star="${x.id}" aria-label="Star this idea">${stars.has(x.id) ? "★" : "☆"}</button>`;
  const root = document.createElement("div");
  root.className = `idea i-${x.id}`;
  root.innerHTML = x.html ?? "";
  $("#stage").replaceChildren(root);
  if (x.fonts) await Promise.all(x.fonts.map(([f, s]) => document.fonts.load(f, s).catch(() => {})));
  const mount = x.dim === "3D" ? (await import("./deep.js")).SCENES[x.id] : x.mount;
  if (t !== token) return;
  live = { root, ...(mount?.(root, { S, act }) ?? {}) };
  paint();
  root.dataset.ready = "1";
};

const route = () => {
  const x = IDEAS.find((i) => i.id === location.hash.slice(1));
  if (x) return open(x);
  token++;
  live?.dispose?.();
  live = null;
  document.title = "25 Japanese Todays";
  $("#stage").replaceChildren();
  $("#stage").hidden = $("#bar").hidden = true;
  $("#gallery").hidden = false;
  gallery();
};
const step = (d) => {
  const i = IDEAS.findIndex((x) => x.id === location.hash.slice(1));
  location.hash = IDEAS[(i + d + IDEAS.length) % IDEAS.length].id;
};

document.addEventListener("click", (e) => {
  const b = e.target.closest?.("[data-act],[data-go],[data-star],[data-f]");
  if (!b) return;
  const d = b.dataset;
  if (d.act) act(d.act);
  if (d.f) { filter = d.f; gallery(); }
  if (d.go) d.go === "all" ? (location.hash = "") : step(Number(d.go));
  if (d.star) {
    stars.has(d.star) ? stars.delete(d.star) : stars.add(d.star);
    saveStars();
    live ? (b.textContent = stars.has(d.star) ? "★" : "☆") : gallery();
  }
});
document.addEventListener("input", (e) => { if (e.target.id === "b-done") { S.done = Number(e.target.value); paint(); } });
document.addEventListener("keydown", (e) => {
  if (!live || e.target.matches?.("input")) return;
  if (e.key === "ArrowLeft") step(-1);
  if (e.key === "ArrowRight") step(1);
  if (e.key === "Escape") location.hash = "";
});
addEventListener("hashchange", route);
queueMicrotask(route);
