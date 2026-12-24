// PROTOTYPE, throwaway. Ideas 14 to 25: the words over each 3D scene. Scenes are in deep.js.
const go = `<button class="go" data-act="review" data-b="go"></button>`;
const rd = `<button class="rd" data-act="read" data-b="read"></button>`;
const ln = `<button class="ln" data-act="learn" data-b="learn"></button>`;
const foot = `<p class="ft">N5: 52 of 118 Known. 6 days in a row.</p>`;
const hud = (h1, extra = "") => `<div class="hud">${h1}<div class="bs">${go}${rd}${ln}</div>${extra}${foot}</div>`;
const SYUKU = (s) => [`60px "Yuji Syuku"`, s];
const NUM = "〇一二三四五六七八九十完";

export const DEEP = [
  { id: "tatami-room", ja: "和室", en: "Tatami room", dim: "3D", map: "You sit down in a quiet room. The count hangs in the alcove, and the paper doors slide open as you work.", fonts: [SYUKU(NUM)], html: hud(`<h1 data-b="say"></h1>`) },
  { id: "torii-path", ja: "千本鳥居", en: "Torii path", dim: "3D", map: "Each Review is a gate. You walk uphill through 24 of them, and the shrine is at the top.", fonts: [SYUKU(NUM)], html: hud(`<h1><b data-b="left"></b> gates to the shrine</h1>`) },
  { id: "sand-garden", ja: "枯山水", en: "Sand garden", dim: "3D", map: "The garden starts unraked. Every Review pulls the rake a little further, until the whole bed is combed.", html: hud(`<h1 data-b="say"></h1>`) },
  { id: "gold-screen", ja: "屏風", en: "Gold screen", dim: "3D", map: "Today is painted across a six-panel folding screen that opens flatter as you go.", fonts: [SYUKU(NUM + "今日復習読み物新文法たいまえにてからつもりほうがいい第三回一文")], html: hud(`<h1 data-b="say"></h1>`) },
  { id: "lantern-wall", ja: "献灯", en: "Lantern wall", dim: "3D", map: "A festival wall of 24 paper lanterns spelling the old iroha poem. Each Review lights one.", fonts: [SYUKU("いろはにほへとちりぬるをわかよたれそつねならむう")], html: hud(`<h1><b data-b="done"></b> of 24 lit</h1>`) },
  { id: "paper-cranes", ja: "千羽鶴", en: "Paper cranes", dim: "3D", map: "Every Review folds one sheet into a crane. A thousand of them is the old wish, so the strings keep growing.", html: hud(`<h1><b data-b="done"></b> cranes folded today</h1><p class="sb" data-b="say"></p>`) },
  { id: "paper-wave", ja: "立版古", en: "Paper theatre", dim: "3D", map: "A cut-paper stage in real depth, with the great wave. Your boat crosses the scene as Reviews get done.", html: hud(`<h1 data-b="say"></h1>`) },
  { id: "daruma", ja: "達磨", en: "Daruma", dim: "3D", map: "You painted one eye when you started the day. Finish the Reviews and the second eye is filled in.", fonts: [SYUKU("文合格")], html: hud(`<h1><b data-b="left"></b> Reviews until the second eye</h1>`) },
  { id: "karuta", ja: "歌留多", en: "Karuta cards", dim: "3D", map: "The game itself is the home screen. Read the card, then slap the right ending on the mat.", fonts: [[`60px "Klee One"`, "いるたいまでくださりなが"]], html: `<div class="ka-y" lang="ja"><p></p><span></span></div><div class="hud"><h1 data-b="say"></h1><p class="sb" role="status">Tap the card that fits.</p><div class="bs">${rd}${ln}</div>${foot}</div>` },
  { id: "vending-machine", ja: "自販機", en: "Vending machine", dim: "3D", map: "A machine glowing on a night street. Press the button, a can drops, and its slot shows sold out.", fonts: [[`60px "Dela Gothic One"`, "文法つめたい売切復習"]], html: hud(`<h1><b data-b="left"></b> cans left</h1>`) },
  { id: "wind-chimes", ja: "風鈴", en: "Wind chimes", dim: "3D", map: "Three glass chimes under the eaves, one per task. The paper strips carry the words, and they swing when touched.", fonts: [SYUKU(NUM + "復習読み物新文法")], html: hud(`<h1 data-b="say"></h1>`) },
  { id: "pagoda", ja: "五重塔", en: "Five-storey pagoda", dim: "3D", map: "Five storeys for five Levels. N5 is built and its 24 windows light up with today's Reviews. Drag to walk around it.", fonts: [[`700 60px "Zen Kaku Gothic New"`, "N54321"]], html: hud(`<h1><b data-b="done"></b> of 24 windows lit</h1>`) },
];
