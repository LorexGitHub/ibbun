// PROTOTYPE. The film: the app's own login scene, then one camera path through a room made of its mat, doors, paper and cards.
import * as THREE from "three";
import { FullScreenQuad } from "three/addons/postprocessing/Pass.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { INNER } from "../../../../slices/account/web/box/art.ts";
import { clamp, lerp, settle, smooth, swing } from "../../../../slices/account/web/box/easing.ts";
import { BOX, LID } from "../../../../slices/account/web/box/ring.ts";
import { createScene } from "../../../../slices/account/web/box/scene.ts";
import { artOf, backOf, faceOf, readPaint } from "../../../../slices/account/web/box/textures.ts";

type Rect = { x: number; y: number; w: number; h: number; width: number; height: number };
type Data = { words: Rect[]; looked: Rect[] };
const DATA = (window as unknown as { DATA: Data }).DATA;
const AHEAD = 1.1;
const LOOKING = 3.4;
const TOTAL = 39.4 + LOOKING;
const LOOKS = [12.9, 14.7, 16.3, 17.75];
const LEAVE = 4.4;
const SAMPLES = 32;
const SHUTTER = 0.5 / 30;
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const during = (t: number, from: number, to: number) => clamp((t - from) / (to - from));
const shown = (t: number, from: number, to: number, fade = 0.6) => smooth(during(t, from, from + fade)) * (1 - smooth(during(t, to - fade, to)));
let seed = 5;
const chance = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

const start = async () => {
  await Promise.all([document.fonts.load('600 60px "Klee One"', "ながら"), document.fonts.load('500 18px "Zen Kaku Gothic New"', "a")]);
  await Promise.all([document.fonts.load('600 60px "Klee One"', "五四三二一"), document.fonts.load('700 60px "Shippori Mincho B1"', "ibbunN12345")]);
  const paint = readPaint(document.documentElement);
  const canvas = document.querySelector<HTMLCanvasElement>("#room")!;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(1);
  renderer.setSize(1920, 1080, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.2;
  const scene = new THREE.Scene();
  const air = new THREE.Color("#efe6cf");
  scene.background = air;
  scene.fog = new THREE.Fog(air, 24, 70);
  const envMap = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
  const camera = new THREE.PerspectiveCamera(36, 16 / 9, 0.1, 120);

  const load = async (name: string) => {
    const map = await new THREE.TextureLoader().loadAsync(`tex/${name}.png`);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 16;
    return map;
  };
  const drawn = (w: number, h: number, draw: (pen: CanvasRenderingContext2D) => void) => {
    const sheet = Object.assign(document.createElement("canvas"), { width: w, height: h });
    draw(sheet.getContext("2d")!);
    const map = new THREE.CanvasTexture(sheet);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 16;
    return map;
  };
  const css = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(`--karuta-${name}`);

  const matte = (color: string | THREE.Color, more: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...more });
  const edge = matte(paint.edge, { roughness: 0.55 });
  const dark = matte(paint.lacquer, { roughness: 0.4 });
  const grain = drawn(512, 512, (pen) => {
    pen.fillStyle = "#b79a6c"; pen.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 512; y += 2) { pen.fillStyle = `rgba(92,62,28,${0.03 + chance() * 0.09})`; pen.fillRect(0, y, 512, 1 + chance() * 2); }
  });
  const wood = matte("#fff", { map: grain, roughness: 0.75 });
  const gold = matte(paint.gold, { metalness: 0.6, roughness: 0.35, envMap });
  const red = matte(new THREE.Color("#b22a1a"), { roughness: 0.6 });
  const mesh = (shape: THREE.BufferGeometry, material: THREE.Material | THREE.Material[], x = 0, y = 0, z = 0, parent: THREE.Object3D = scene) => {
    const thing = new THREE.Mesh(shape, material);
    thing.castShadow = thing.receiveShadow = true;
    thing.position.set(x, y, z);
    parent.add(thing);
    return thing;
  };
  const block = (w: number, h: number, d: number, material: THREE.Material, x: number, y: number, z: number, parent?: THREE.Object3D) => mesh(new THREE.BoxGeometry(w, h, d), material, x, y, z, parent);

  // The room
  const WIDE = 9;
  const [FRONT, FAR] = [8, -70];
  const straw = drawn(1024, 2048, (pen) => {
    pen.fillStyle = css("mat");
    pen.fillRect(0, 0, 1024, 2048);
    for (let y = 0; y < 2048; y += 4) { pen.fillStyle = `rgba(60,58,20,${0.05 + chance() * 0.08})`; pen.fillRect(0, y, 1024, 1.6); }
    for (let x = 0; x < 1024; x += 26) { pen.fillStyle = "rgba(60,58,20,.09)"; pen.fillRect(x, 0, 2, 2048); }
    pen.fillStyle = paint.edge;
    pen.fillRect(0, 0, 26, 2048);
    pen.fillRect(998, 0, 26, 2048);
    pen.fillStyle = "rgba(20,25,20,.6)";
    pen.fillRect(0, 0, 1024, 4);
  });
  const mat = new THREE.PlaneGeometry(3, 6);
  const straws = matte("#fff", { map: straw, roughness: 0.95 });
  for (let x = -7.5; x <= 7.5; x += 3) for (let z = FRONT; z > FAR; z -= 6) mesh(mat, straws, x, 0, z).rotation.x = -Math.PI / 2;

  const plaster = matte("#f3ead3", { roughness: 1 });
  const paperLit = matte("#fbf3df", { emissive: new THREE.Color("#fff0cf"), emissiveIntensity: 0.3, side: THREE.DoubleSide });
  const long = FRONT - FAR;
  const middle = (FRONT + FAR) / 2;
  block(0.3, 8, long, plaster, WIDE + 0.15, 4, middle);
  block(0.14, 0.3, long, wood, WIDE - 0.05, 5.4, middle);
  block(0.14, 0.26, long, wood, WIDE - 0.05, 0.13, middle);
  for (let z = FRONT; z >= FAR; z -= 6) block(0.22, 8, 0.24, wood, WIDE - 0.08, 4, z);
  // The sun side: paper windows with a lattice whose shadow falls on the mats
  for (let z = FRONT; z >= FAR; z -= 6) block(0.22, 8, 0.24, wood, -WIDE, 4, z);
  block(0.24, 0.3, long, wood, -WIDE, 5.4, middle);
  block(0.24, 0.7, long, wood, -WIDE, 0.35, middle);
  for (let z = FRONT; z > FAR; z -= 1) block(0.06, 7.4, 0.045, wood, -WIDE, 4, z);
  for (let y = 1.5; y < 7.6; y += 0.95) block(0.06, 0.045, long, wood, -WIDE, y, middle);
  const glow = mesh(new THREE.PlaneGeometry(long, 8), new THREE.MeshBasicMaterial({ color: "#fff6df", side: THREE.DoubleSide }), -WIDE - 0.1, 4, middle);
  glow.rotation.y = Math.PI / 2;
  glow.castShadow = false;
  const ceiling = mesh(new THREE.PlaneGeometry(WIDE * 2, long), matte("#e9dcbc", { roughness: 1, emissive: new THREE.Color("#fff3da"), emissiveIntensity: 0.42 }), 0, 7.6, middle);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.castShadow = false;
  for (let z = FRONT - 3; z > FAR; z -= 6) block(WIDE * 2, 0.16, 0.18, wood, 0, 7.5, z).castShadow = false;

  // The app's paper doors
  const doorPaper = matte("#fff", { map: drawn(1024, 1024, (pen) => { pen.fillStyle = css("card"); pen.fillRect(0, 0, 1024, 1024); pen.fillStyle = "rgba(40,30,10,.05)"; for (let x = 0; x < 1024; x += 12) pen.fillRect(x, 0, 2, 1024); }), emissive: new THREE.Color("#fff2d6"), emissiveIntensity: 0.14 });
  const DOOR = { w: 4.4, h: 5.2 };
  const leaf = (x: number, z: number, pull: -1 | 0 | 1) => {
    const door = new THREE.Group();
    block(DOOR.w, DOOR.h, 0.06, doorPaper, 0, DOOR.h / 2, 0, door);
    for (const s of [-1, 1]) {
      block(0.12, DOOR.h, 0.12, edge, s * (DOOR.w / 2 - 0.06), DOOR.h / 2, 0, door);
      block(DOOR.w, 0.12, 0.12, edge, 0, s > 0 ? DOOR.h - 0.06 : 0.06, 0, door);
    }
    if (pull) {
      const grip = (r: number, m: THREE.Material, d: number) => { const g = mesh(new THREE.CylinderGeometry(r, r, 0.16 + d, 40), m, pull * (DOOR.w / 2 - 0.55), 2.5, 0, door); g.rotation.x = Math.PI / 2; };
      grip(0.24, edge, 0); grip(0.19, gold, 0.01); grip(0.14, edge, 0.02);
    }
    door.position.set(x, 0, z);
    scene.add(door);
    return door;
  };
  const doorway = (z: number, opens: number) => {
    leaf(-6.7, z - 0.18, 0); leaf(6.7, z - 0.18, 0);
    const [l, r] = [leaf(-2.2, z, 1), leaf(2.2, z, -1)];
    block(WIDE * 2, 0.24, 0.4, wood, 0, DOOR.h + 0.17, z - 0.09);
    block(WIDE * 2, 2.2, 0.2, plaster, 0, DOOR.h + 1.4, z - 0.09);
    return (t: number) => { const o = swing(during(t, opens, opens + 1.5)); l.position.x = -2.2 - o * 4.2; r.position.x = 2.2 + o * 4.2; };
  };
  const [D1, D2] = [-18, -40];
  const doors = [doorway(D1, 14.8), doorway(D2, 27.4)];
  block(WIDE * 2, 8, 0.3, plaster, 0, 4, -58);
  block(WIDE * 2, 0.16, 0.36, wood, 0, 5.2, -58);
  block(WIDE * 2, 0.24, 0.36, wood, 0, 0.12, -58);

  // Light
  const sun = new THREE.DirectionalLight("#ffe3b4", 2.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(8192, 8192);
  sun.shadow.normalBias = 0.03;
  sun.shadow.bias = -0.0003;
  sun.shadow.radius = 2;
  Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 14, bottom: -14, near: 1, far: 60 });
  scene.add(sun, sun.target, new THREE.HemisphereLight("#fffaf0", "#cfc49a", 1.15));
  const sky = new THREE.DirectionalLight("#fffaf0", 2.0);
  sky.castShadow = true;
  sky.shadow.mapSize.set(2048, 2048);
  sky.shadow.normalBias = 0.05;
  sky.shadow.bias = -0.0006;
  Object.assign(sky.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, near: 1, far: 60 });
  scene.add(sky, sky.target);
  const fill = new THREE.DirectionalLight("#fff4e0", 0.7);
  fill.position.set(3, 4, 12);
  scene.add(fill);

  // Cards
  const cardShape = new RoundedBoxGeometry(0.58, 0.81, 0.034, 2, 0.014);
  const side = matte(paint.edge);
  const back = matte("#fff", { map: backOf(paint), roughness: 0.75 });
  const cardOf = (face: THREE.Material, behind: THREE.Material = back) => mesh(cardShape, [side, side, side, side, face, behind]);
  const faceCard = (...columns: string[]) => cardOf(matte("#fff", { map: faceOf(columns, paint, 3), roughness: 0.75 }));
  const rim = (parent: THREE.Object3D, w: number, h: number) => {
    const halo = new THREE.Mesh(new RoundedBoxGeometry(w + 0.05, h + 0.05, 0.03, 2, 0.014), new THREE.MeshStandardMaterial({ color: paint.gold, emissive: paint.gold, emissiveIntensity: 0.35, transparent: true, opacity: 0 }));
    parent.add(halo);
    return halo.material as THREE.MeshStandardMaterial;
  };
  const sign = async (name: string, scale: number, x: number, y: number, z: number) => {
    const map = await load(name);
    const { width, height } = map.image as HTMLImageElement;
    const [w, h] = [(width * scale) / 200, (height * scale) / 200];
    const board = slab(map, w, h, 0.04);
    for (const s of [-1, 1]) block(0.018, 6, 0.018, dark, s * w * 0.36, h / 2 + 3, 0, board);
    board.position.set(x, y, z);
    return (t: number, from: number, to: number) => {
      const [came, gone] = [settle(during(t, from, from + 1.1)), swing(during(t, to - 0.9, to))];
      board.visible = came > 0 && gone < 1;
      board.position.y = y + (1 - came) * 5 + gone * 6;
      board.rotation.x = (1 - came) * 0.5;
    };
  };
  const slab = (map: THREE.Texture, w: number, h: number, d = 0.05, edges: THREE.Material = side) => mesh(new THREE.BoxGeometry(w, h, d), [edges, edges, edges, edges, matte("#fff", { map, roughness: 0.8 }), edges]);

  // 1. The story sheet
  const STORY = { w: 5.7, h: 5.7 * (690 / 924), x: 2.55, y: 2.78, z: -9 };
  const sheet = new THREE.Group();
  scene.add(sheet);
  block(STORY.w + 0.7, STORY.h + 0.5, 0.03, matte(css("card") ? new THREE.Color().setStyle(paint.card) : "#fff"), 0, 0, 0, sheet);
  for (const s of [-1, 1]) block(STORY.w + 0.95, 0.15, 0.13, edge, 0, s * (STORY.h / 2 + 0.3), 0, sheet);
  for (const s of [-1, 1]) block(0.02, 5, 0.02, dark, s * 2.2, STORY.h / 2 + 2.8, 0, sheet);
  const COLUMNS = 11;
  const ink = { value: 0 };
  const inked = new THREE.MeshBasicMaterial({ map: await load("story"), transparent: true, toneMapped: false });
  inked.onBeforeCompile = (shader) => {
    shader.uniforms.ink = ink;
    shader.fragmentShader = `uniform float ink;\n${shader.fragmentShader}`.replace("#include <map_fragment>", `#include <map_fragment>
      float c = (1.0 - vMapUv.x) * ${COLUMNS}.0; float at = floor(c) + (1.0 - vMapUv.y);
      diffuseColor.a *= smoothstep(0.0, 0.07, ink - at);`);
  };
  const text = new THREE.Mesh(new THREE.PlaneGeometry(STORY.w, STORY.h), inked);
  text.position.z = 0.03;
  sheet.add(text);
  const onSheet = ({ x, y, w, h }: Rect) => ({ x: (x + w / 2 - 0.5) * STORY.w, y: (0.5 - y - h / 2) * STORY.h, w: w * STORY.w, h: h * STORY.h, order: Math.floor((1 - x - w / 2) * COLUMNS) + y + h });
  const wordAt = DATA.words.map(onSheet);
  const marks = DATA.looked.map(onSheet).map(({ x, y, w, h }) => {
    const mark = new THREE.Mesh(new THREE.PlaneGeometry(Math.max(w, 0.36) + 0.1, h + 0.1), new THREE.MeshBasicMaterial({ color: "#f0d078", transparent: true }));
    mark.position.set(x, y, 0.022);
    sheet.add(mark);
    return mark.material;
  });
  const used = [["ながら"], ["てしまう"], ["かもしれ", "ない"], ["たほうが", "いい"], ["てみる"]].map((columns, i) => {
    const card = faceCard(...columns);
    return { card, glow: rim(card, 0.58, 0.81), x: -4.75 + i * 0.78, i };
  });

  // 2. The lookup slip
  const slip = new THREE.Group();
  scene.add(slip);
  const LOOK = { w: 2.2, h: 2.2 * (440 / 560) };
  block(LOOK.w, LOOK.h, 0.05, dark, 0, 0, 0, slip);
  const looks = await Promise.all([0, 1, 2].map(async (i) => {
    const face = new THREE.Mesh(new THREE.PlaneGeometry(LOOK.w, LOOK.h), new THREE.MeshStandardMaterial({ map: await load(`look${i}`), roughness: 0.8, transparent: true }));
    face.position.z = 0.027 + i * 0.002;
    face.receiveShadow = true;
    slip.add(face);
    return face.material;
  }));

  // 3. The lesson
  const lesson = new THREE.Mesh(new RoundedBoxGeometry(0.58, 0.81, 0.034, 2, 0.014), [side, side, side, side, matte("#fff", { map: faceOf(["ながら"], paint, 5), roughness: 0.75 }), matte("#fff", { map: await load("turned"), roughness: 0.75 })]);
  lesson.castShadow = lesson.receiveShadow = true;
  scene.add(lesson);
  const lessonGlow = rim(lesson, 0.58, 0.81);
  const examples = await Promise.all([0, 1].map(async (i) => {
    const card = slab(await load(`s${i}`), 1.95, 1.95 * (760 / 460));
    const lit = new THREE.Mesh(new THREE.PlaneGeometry(1.95, 1.95 * (760 / 460)), new THREE.MeshStandardMaterial({ map: await load(`s${i}en`), roughness: 0.8, transparent: true }));
    lit.position.z = 0.028;
    lit.receiveShadow = true;
    card.add(lit);
    return { card, lit: lit.material };
  }));

  // 4. The mat
  const MAT_Z = -31.5;
  const laidAt = (i: number) => V(-1.62 + (i % 4) * 1.12, 0.03, MAT_Z + 0.2 + Math.floor(i / 4) * 1.5);
  const leans = [-1.6, 1.2, -0.7, 1.8, 1.4, -1.9, 0.9, -1.1].map((d) => (d * Math.PI) / 180);
  const laid = [["てくる"], ["そんな"], ["のために"], ["ばかり"], ["てみる"], ["ながら"], ["かもしれ", "ない"], ["てもらう"]].map((columns, i) => ({ card: i === 5 ? undefined : faceCard(...columns), i }));
  const asked = slab(await load("gap"), 2.35, 2.35 * (760 / 460));
  const answered = new THREE.Mesh(new THREE.PlaneGeometry(2.35, 2.35 * (760 / 460)), new THREE.MeshStandardMaterial({ map: await load("filled"), roughness: 0.8, transparent: true }));
  answered.position.z = 0.028;
  answered.receiveShadow = true;
  asked.add(answered);

  // 5. One card for each JLPT Level
  const TABLE = { x: 1.35, z: -53, top: 1.0, step: 1.62 };
  block(TABLE.step * 5 + 0.3, 0.1, 1.3, wood, TABLE.x, TABLE.top - 0.05, TABLE.z);
  for (const s of [-1, 1]) block(0.12, TABLE.top - 0.1, 1.1, wood, TABLE.x + s * TABLE.step * 2.45, (TABLE.top - 0.1) / 2, TABLE.z);
  const levels = ["五", "四", "三", "二", "一"].map((kanji, i) => {
    const x = TABLE.x + (i - 2) * TABLE.step;
    const card = cardOf(matte("#fff", { map: faceOf([kanji], paint, 4), roughness: 0.75 }));
    card.scale.setScalar(2.3);
    const name = drawn(360, 130, (pen) => { pen.fillStyle = paint["on-card"]; pen.font = '700 104px "Shippori Mincho B1"'; pen.textAlign = "center"; pen.textBaseline = "middle"; pen.fillText(`N${5 - i}`, 180, 70); });
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.325), new THREE.MeshBasicMaterial({ map: name, transparent: true }));
    plate.position.set(x, TABLE.top + 2.42, TABLE.z);
    scene.add(plate);
    block(1.34, 0.15, 0.05, matte("#d9cda9"), x, TABLE.top + 0.1, TABLE.z + 0.45);
    const bar = block(1, 0.152, 0.06, red, x, TABLE.top + 0.1, TABLE.z + 0.452);
    return { card, x, bar, share: [1, 1, 0.42, 0.08, 0][i]!, at: 30.4 + i * 0.42 };
  });
  const closing = [leaf(-7, -47.4, 1), leaf(7, -47.4, -1)];

  const caps = {
    stories: await sign("cap-stories", 0.58, -3.2, 3.5, STORY.z + 0.1),
    lookup: await sign("cap-lookup", 0.42, 6.75, 4.5, STORY.z + 0.7),
    lessons: await sign("cap-lessons", 0.55, 3.95, 3.3, -27),
    reps: await sign("cap-reps", 0.58, -3.3, 3.1, MAT_Z - 1.6),
    progress: await sign("cap-progress", 0.58, -4.35, 2.75, TABLE.z),
  };

  // The camera: position and what it looks at, joined by one smooth curve
  const KEYS: [number, number, number, number, number, number, number][] = [
    [5, 0.3, 2.6, 5.5, 0.3, 2.6, -9],
    [7.2, 0.35, 2.6, 1.9, 0.35, 2.55, -9],
    [11.0, 0.45, 2.6, 1.2, 0.45, 2.55, -9],
    [12.7, 4.85, 3.4, -2.0, 4.95, 3.38, -9],
    [17.8, 4.85, 3.4, -2.4, 4.95, 3.38, -9],
    [19.8, 0.4, 2.6, -11, 0, 2.55, -20],
    [21.8, 0.35, 2.7, -17.9, 0.35, 2.6, -27],
    [24.8, 0.3, 2.7, -18.4, 0.35, 2.6, -27],
    [26.6, 0.35, 4.2, -21.9, 0.2, 1.45, MAT_Z],
    [30.2, 0.35, 4.1, -22.3, 0.2, 1.45, MAT_Z],
    [32.3, 0.1, 2.9, -36, 0, 2.8, -48],
    [34.6, 0.0, 2.8, -41.5, 0.0, 2.3, -53],
    [38.0, 0.0, 2.75, -42.0, 0.0, 2.3, -53],
    [45.4, 0.0, 2.6, -42.6, 0.0, 2.45, -53],
  ];
  const curve = (channel: number, t: number) => {
    const k = Math.max(0, Math.min(KEYS.length - 2, KEYS.findLastIndex((key) => key[0] <= t)));
    const slope = (i: number) => {
      const [a, b, c] = [KEYS[i - 1], KEYS[i]!, KEYS[i + 1]];
      if (!a || !c) return 0;
      const [l, r] = [(b[channel]! - a[channel]!) / (b[0] - a[0]), (c[channel]! - b[channel]!) / (c[0] - b[0])];
      return l * r <= 0 ? 0 : (2 * l * r) / (l + r);
    };
    const [a, b] = [KEYS[k]!, KEYS[k + 1]!];
    const span = b[0] - a[0];
    const s = clamp((t - a[0]) / span);
    return (2 * s ** 3 - 3 * s ** 2 + 1) * a[channel]! + (s ** 3 - 2 * s ** 2 + s) * span * slope(k) + (3 * s ** 2 - 2 * s ** 3) * b[channel]! + (s ** 3 - s ** 2) * span * slope(k + 1);
  };

  // The app's login, untouched
  const loginCanvas = document.querySelector<HTMLCanvasElement>("#login")!;
  const login = createScene(loginCanvas, paint, false, false);
  login.resize(1920, 1080, 0.47);
  const ending = document.querySelector<HTMLElement>("#end")!;
  let [ran, left] = [0, false];
  const runLogin = (t: number) => {
    const on = t < LEAVE - AHEAD + 1.95;
    loginCanvas.style.display = on ? "" : "none";
    if (!on) return;
    while (ran < t - 1e-6) {
      if (!left && ran >= LEAVE - AHEAD) { login.leave(); left = true; }
      login.step(1 / 60);
      ran += 1 / 60;
    }
    if (ran === 0) login.step(0);
  };

  const ease3 = (a: THREE.Vector3, b: THREE.Vector3, p: number, lift = 0) => a.clone().lerp(b, p).add(V(0, Math.sin(p * Math.PI) * lift, 0));

  const world = (now: number) => {
    // why: the lookups hold everything else still while the camera keeps moving
    const t = now < 13.9 ? now : Math.max(13.9, now - LOOKING);
    camera.position.set(curve(1, now), curve(2, now), curve(3, now));
    camera.lookAt(curve(4, now), curve(5, now), curve(6, now));
    const z = camera.position.z - 9;
    sun.position.set(-17, 13, z + 7);
    sun.target.position.set(0, 0, z);
    for (const door of doors) door(t);

    // Stories
    const rolled = swing(during(t, 14.3, 15.9));
    sheet.position.set(STORY.x, STORY.y + rolled * 7, STORY.z);
    ink.value = during(t, 6.7, 10.4) * (COLUMNS + 0.2);
    const looking = (i: number) => smooth(during(now, LOOKS[i]! - 0.3, LOOKS[i]!)) * (1 - smooth(during(now, LOOKS[i + 1]! - 0.3, LOOKS[i + 1]!)));
    marks.forEach((mark, i) => (mark.opacity = 0.8 * looking(i)));
    looks.forEach((look, i) => (look.opacity = i === 0 ? 1 : smooth(during(now, LOOKS[i]! - 0.15, LOOKS[i]! + 0.15))));
    for (const { card, glow, x, i } of used) {
      const come = settle(during(t, 5.9 + i * 0.13, 7.3 + i * 0.13));
      const go = swing(during(t, 14 + i * 0.05, 15.4 + i * 0.05));
      const hit = 6.7 + (wordAt[i]!.order / (COLUMNS + 0.2)) * 3.7;
      const lit = smooth(during(t, hit - 0.25, hit)) * (1 - smooth(during(t, hit + 0.55, hit + 1)));
      card.position.copy(ease3(V(x * 1.6, 5.5, 2), V(x, 1.35 + lit * 0.16, STORY.z + 0.5 + lit * 0.3), come)).add(V(0, go * 8, 0));
      card.rotation.set(-0.05, (1 - come) * 0.7 + 0.05, (i % 2 ? 0.03 : -0.03) * (1 - lit));
      card.scale.setScalar(1.18);
      card.visible = come > 0 && go < 1;
      glow.opacity = lit;
    }
    caps.stories(t, 6.6, 12);

    // Lookup
    const open = settle(during(now, 12.85, 13.7));
    slip.visible = open > 0 && t < 15.8;
    slip.position.set(lerp(8.6, 6.75, open), 2.9 + rolled * 7, STORY.z + 0.75);
    slip.rotation.y = lerp(-1.1, -0.1, open);
    caps.lookup(now, 12.7, 14.9 + LOOKING);

    // Lesson, then onto the mat
    const inn = settle(during(t, 16.3, 17.8));
    const flip = swing(during(t, 19.1, 20.2));
    const down = swing(during(t, 21.3, 22.9));
    const taken = swing(during(t, 24.4, 25.5));
    const laidDown = laidAt(5);
    const slot = V(3.05, 2.86, -30.9);
    const shownAt = V(-3.35, 2.62, -27);
    lesson.position.copy(taken > 0 ? ease3(laidDown, slot, taken, 1.1) : down > 0 ? ease3(shownAt, laidDown, down, 0.8) : ease3(V(-3.35, 8.6, -27), shownAt, inn));
    lesson.rotation.set(lerp(-0.02, -Math.PI / 2, down) + (Math.PI / 2 - 0.0) * taken, 0, leans[5]! * down * (1 - taken));
    lesson.rotateY(lerp(0.16, 0, down) + Math.PI * flip * (1 - down));
    const vanish = smooth(during(t, 25.4, 25.7));
    lesson.scale.setScalar(lerp(lerp(4.05, 1.55, down), 0.72, taken) * (1 - vanish * 0.999));
    lesson.visible = t > 16 && vanish < 1;
    lessonGlow.opacity = shown(t, 24.1, 25.7, 0.25);
    examples.forEach(({ card, lit }, i) => {
      const come = settle(during(t, 17.1 + i * 0.25, 18.5 + i * 0.25));
      const away = swing(during(t, 21.2 + i * 0.12, 22.5 + i * 0.12));
      card.position.set(-0.98 + i * 2.18 + (1 - come) * 9 + away * 10, 2.62 + away * 1.2, -27 + (1 - come) * 1.5);
      card.rotation.set(-0.02, (1 - come) * -1.2 - away * 1.2 + 0.03, 0);
      card.visible = t > 16.8 && away < 1;
      lit.opacity = smooth(during(t, 19.7, 20.3));
    });
    caps.lessons(t, 17.6, 21.8);

    // Mat
    for (const { card, i } of laid) {
      if (!card) continue;
      const deal = settle(during(t, 21.9 + i * 0.07, 23 + i * 0.07));
      card.visible = deal > 0 && t < 31;
      card.position.copy(ease3(V(6.5, 3.5, MAT_Z + 3), laidAt(i), deal));
      card.rotation.set(-Math.PI / 2, 0, leans[i]! + (1 - deal) * 2.5);
      card.scale.setScalar(1.55);
    }
    const stand = settle(during(t, 22.1, 23.4));
    asked.visible = stand > 0 && t < 31;
    asked.position.set(lerp(8, 3.6, stand), 2.08, -31.2);
    asked.rotation.set(-0.04, lerp(-1.4, -0.16, stand), 0);
    answered.material.opacity = smooth(during(t, 25.35, 25.65));
    caps.reps(t, 22.9, 27.4);

    // Levels
    for (const { card, x, bar, share, at } of levels) {
      const over = share ? swing(during(t, at, at + 0.9)) : 0;
      card.position.set(x, TABLE.top + 0.25 + 0.93 + Math.sin(over * Math.PI) * 0.18, TABLE.z);
      card.rotation.set(0, Math.PI * (1 - over), 0);
      const filled = Math.max(0.001, share * swing(during(t, at + 0.35, at + 1.5)));
      bar.visible = share > 0;
      bar.scale.x = 1.34 * filled;
      bar.position.x = x - 0.67 + 0.67 * filled;
    }
    caps.progress(t, 29.6, 36.8);
    const shut = swing(during(t, 34.9, 36.3));
    closing.forEach((door, i) => { door.visible = t > 34.5; door.position.x = (i ? 1 : -1) * lerp(7, 2.2, shut); });
  };

  // Every frame is the mean of many: moments within the shutter, points on the sun and directions of the sky
  const target = new THREE.WebGLRenderTarget(1920, 1080, { type: THREE.HalfFloatType, samples: 4 });
  const sum = new THREE.WebGLRenderTarget(1920, 1080, { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  renderer.getContext().getExtension("EXT_float_blend");
  const vertexShader = "varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }";
  const add = new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: { map: { value: target.texture } }, vertexShader, fragmentShader: `uniform sampler2D map; varying vec2 at; void main() { gl_FragColor = vec4(texture2D(map, at).rgb / ${SAMPLES}.0, 1.0); }`, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, depthTest: false, depthWrite: false, toneMapped: false }));
  const show = new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: { map: { value: sum.texture } }, vertexShader, fragmentShader: "uniform sampler2D map; varying vec2 at; void main() { vec2 d = at - 0.5; gl_FragColor = vec4(texture2D(map, at).rgb * (1.0 - 0.22 * dot(d, d)), 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}", depthTest: false, depthWrite: false }));
  renderer.autoClear = false;
  const part = (n: number, base: number) => { let [f, x] = [1, 0]; for (let i = n; i > 0; i = Math.floor(i / base)) x += (f /= base) * (i % base); return x; };
  const render = (t: number) => {
    renderer.setRenderTarget(sum);
    renderer.setClearColor(0, 0);
    renderer.clear();
    for (let i = 0; i < SAMPLES; i++) {
      world(t + (i / SAMPLES) * SHUTTER);
      const [a, b, c] = [part(i + 1, 2), part(i + 1, 3), part(i + 1, 5)];
      sun.position.add(V(0, (a - 0.5) * 2.2, (b - 0.5) * 2.2));
      const [round, up] = [b * Math.PI * 2, 0.35 + 0.65 * Math.sqrt(a)];
      const out = Math.sqrt(1 - up * up);
      sky.target.position.copy(sun.target.position);
      sky.position.copy(sun.target.position).add(V(Math.cos(round) * out * 26, up * 26, Math.sin(round) * out * 26));
      camera.setViewOffset(1920, 1080, c - 0.5, part(i + 1, 7) - 0.5, 1920, 1080);
      renderer.setRenderTarget(target);
      renderer.clear();
      renderer.render(scene, camera);
      renderer.setRenderTarget(sum);
      add.render(renderer);
    }
    renderer.setRenderTarget(null);
    renderer.clear();
    show.render(renderer);
  };

  const [icon, name] = [...ending.children] as HTMLElement[];
  const draw = (seconds: number) => {
    runLogin(seconds);
    const [now, t] = [seconds + AHEAD, seconds + AHEAD - LOOKING];
    const paper = smooth(during(t, 36.4, 37.2));
    ending.style.opacity = String(paper);
    icon!.style.opacity = String(smooth(during(t, 37.1, 37.8)));
    name!.style.opacity = String(smooth(during(t, 37.4, 38.1)));
    if (now >= LEAVE && paper < 1) render(now);
  };
  (window as unknown as { draw: typeof draw }).draw = draw;
  return TOTAL;
};
(window as unknown as { ready: Promise<number> }).ready = start();
