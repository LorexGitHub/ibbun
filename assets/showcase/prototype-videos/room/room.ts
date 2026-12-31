// PROTOTYPE. The film: the app's own login scene, then one camera path through a room made of its mat, doors, paper and cards.
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { INNER } from "../../../../slices/account/web/box/art.ts";
import { clamp, lerp, settle, smooth, swing } from "../../../../slices/account/web/box/easing.ts";
import { BOX, LID } from "../../../../slices/account/web/box/ring.ts";
import { createScene } from "../../../../slices/account/web/box/scene.ts";
import { artOf, backOf, faceOf, readPaint } from "../../../../slices/account/web/box/textures.ts";

type Rect = { x: number; y: number; w: number; h: number; width: number; height: number };
type Data = { words: Rect[]; form: Rect; fields: Rect[]; button: Rect; points: { level: string; columns: string[] }[] };
const DATA = (window as unknown as { DATA: Data }).DATA;
const TOTAL = 43;
const LEAVE = 4.4;
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const during = (t: number, from: number, to: number) => clamp((t - from) / (to - from));
const shown = (t: number, from: number, to: number, fade = 0.6) => smooth(during(t, from, from + fade)) * (1 - smooth(during(t, to - fade, to)));
let seed = 5;
const chance = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

const start = async () => {
  await Promise.all([document.fonts.load('600 60px "Klee One"', "ながら"), document.fonts.load('500 18px "Zen Kaku Gothic New"', "a")]);
  await document.fonts.load('600 60px "Klee One"', DATA.points.flatMap((p) => p.columns).join("") + "五四三二一");
  const paint = readPaint(document.documentElement);
  const canvas = document.querySelector<HTMLCanvasElement>("#room")!;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(2);
  renderer.setSize(1920, 1080, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1;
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
    pen.fillRect(0, 0, 44, 2048);
    pen.fillRect(980, 0, 44, 2048);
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
  block(0.14, 0.3, long, edge, WIDE - 0.05, 5.4, middle);
  block(0.14, 0.26, long, dark, WIDE - 0.05, 0.13, middle);
  for (let z = FRONT; z >= FAR; z -= 6) block(0.3, 8, 0.32, dark, WIDE - 0.08, 4, z);
  // The sun side: paper windows with a lattice whose shadow falls on the mats
  for (let z = FRONT; z >= FAR; z -= 6) block(0.3, 8, 0.32, dark, -WIDE, 4, z);
  block(0.24, 0.3, long, edge, -WIDE, 5.4, middle);
  block(0.24, 0.7, long, edge, -WIDE, 0.35, middle);
  for (let z = FRONT; z > FAR; z -= 1) block(0.09, 7.4, 0.07, edge, -WIDE, 4, z);
  for (let y = 1.5; y < 7.6; y += 0.95) block(0.09, 0.07, long, edge, -WIDE, y, middle);
  const glow = mesh(new THREE.PlaneGeometry(long, 8), new THREE.MeshBasicMaterial({ color: "#fff6df", side: THREE.DoubleSide }), -WIDE - 0.1, 4, middle);
  glow.rotation.y = Math.PI / 2;
  glow.castShadow = false;
  const ceiling = mesh(new THREE.PlaneGeometry(WIDE * 2, long), matte("#e9dcbc", { roughness: 1, emissive: new THREE.Color("#e9dcbc"), emissiveIntensity: 0.25 }), 0, 7.6, middle);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.castShadow = false;
  for (let z = FRONT; z > FAR; z -= 3) block(WIDE * 2, 0.22, 0.22, dark, 0, 7.5, z).castShadow = false;

  // The app's paper doors
  const doorPaper = matte("#fff", { map: drawn(1024, 1024, (pen) => { pen.fillStyle = css("card"); pen.fillRect(0, 0, 1024, 1024); pen.fillStyle = "rgba(40,30,10,.05)"; for (let x = 0; x < 1024; x += 12) pen.fillRect(x, 0, 2, 1024); }), emissive: new THREE.Color("#fff2d6"), emissiveIntensity: 0.14 });
  const DOOR = { w: 4.4, h: 5.2 };
  const leaf = (x: number, z: number, pull: -1 | 0 | 1) => {
    const door = new THREE.Group();
    block(DOOR.w, DOOR.h, 0.06, doorPaper, 0, DOOR.h / 2, 0, door);
    for (const s of [-1, 1]) {
      block(0.18, DOOR.h, 0.13, edge, s * (DOOR.w / 2 - 0.09), DOOR.h / 2, 0, door);
      block(DOOR.w, 0.18, 0.13, edge, 0, s > 0 ? DOOR.h - 0.09 : 0.09, 0, door);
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
    block(WIDE * 2, 0.34, 0.42, dark, 0, DOOR.h + 0.17, z - 0.09);
    block(WIDE * 2, 2.2, 0.2, plaster, 0, DOOR.h + 1.4, z - 0.09);
    return (t: number) => { const o = swing(during(t, opens, opens + 1.5)); l.position.x = -2.2 - o * 4.2; r.position.x = 2.2 + o * 4.2; };
  };
  const [D1, D2] = [-18, -40];
  const doors = [doorway(D1, 14.8), doorway(D2, 27.4), doorway(-63, 999)];

  // Light
  const sun = new THREE.DirectionalLight("#ffe3b4", 2.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(8192, 8192);
  sun.shadow.normalBias = 0.03;
  sun.shadow.bias = -0.0003;
  sun.shadow.radius = 3;
  Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 14, bottom: -14, near: 1, far: 60 });
  scene.add(sun, sun.target, new THREE.HemisphereLight("#fffaf0", "#cfc49a", 2.5));
  const fill = new THREE.DirectionalLight("#fff4e0", 1.0);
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
  const wordAt = DATA.words.map(({ x, y, w, h }) => ({ x: (x + w / 2 - 0.5) * STORY.w, y: (0.5 - y - h / 2) * STORY.h, w: w * STORY.w, h: h * STORY.h, order: Math.floor((1 - x - w / 2) * COLUMNS) + y + h }));
  const mark = new THREE.Mesh(new THREE.PlaneGeometry(0.42, wordAt[0]!.h + 0.1), new THREE.MeshBasicMaterial({ color: "#f0d98a", transparent: true, toneMapped: false }));
  mark.position.set(wordAt[0]!.x, wordAt[0]!.y, 0.022);
  sheet.add(mark);
  const used = [["ながら"], ["てしまう"], ["かもしれ", "ない"], ["たほうが", "いい"], ["てみる"]].map((columns, i) => {
    const card = faceCard(...columns);
    return { card, glow: rim(card, 0.58, 0.81), x: -4.75 + i * 0.78, i };
  });

  // 2. The lookup slip
  const slip = new THREE.Group();
  scene.add(slip);
  const slipFace = slab(await load("slip"), 1.75, 1.75 * (430 / 460), 0.05, dark);
  slip.add(slipFace);
  const slipCard = faceCard("ながら");
  slipCard.position.set(-0.47, 0.36, 0.05);
  slipCard.scale.setScalar(0.72);
  slip.add(slipCard);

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

  // 5. The stand: one card for every Grammar Point
  const STAND = { x: 2.75, z: -60, w: 10.2, per: 46 };
  const LEVELS = ["N5", "N4", "N3", "N2", "N1"];
  const KNOWN: Record<string, number> = { N5: 118, N4: 108, N3: 43, N2: 5, N1: 1 };
  const atlasCell = { w: 116, h: 162, across: 34 };
  const byLevel = LEVELS.map((level) => DATA.points.filter((p) => p.level === level));
  const facing = byLevel.flatMap((points, l) => points.slice(0, KNOWN[LEVELS[l]!]!));
  const atlas = drawn(atlasCell.w * atlasCell.across, atlasCell.h * Math.ceil(facing.length / atlasCell.across), (pen) => {
    facing.forEach(({ columns }, i) => pen.drawImage(faceOf(columns, paint).image as HTMLCanvasElement, (i % atlasCell.across) * atlasCell.w, Math.floor(i / atlasCell.across) * atlasCell.h, atlasCell.w, atlasCell.h));
  });
  const atlasFace = matte("#fff", { map: atlas, roughness: 0.75 });
  const small = { w: 0.2, h: 0.28 };
  const body = new THREE.BoxGeometry(small.w, small.h, 0.02);
  const rows = Math.ceil(facing.length / atlasCell.across);
  type Small = { card: THREE.Group; home: THREE.Vector3; turnAt: number; known: boolean; late: number };
  const smalls: Small[] = [];
  const bars: { bar: THREE.Mesh; share: number; at: number }[] = [];
  let [tierY, tierZ, faceNo] = [0.1, STAND.z + 4, 0];
  for (const [l, points] of byLevel.entries()) {
    block(STAND.w + 0.5, 0.46, 0.16, dark, STAND.x, tierY + 0.23, tierZ + 0.1);
    const label = drawn(2000, 90, (pen) => {
      pen.fillStyle = paint.card; pen.textBaseline = "middle";
      pen.font = '700 64px "Shippori Mincho B1"'; pen.fillText(LEVELS[l]!, 10, 48);
      pen.font = '500 40px "Zen Kaku Gothic New"'; pen.textAlign = "right"; pen.fillText(`${KNOWN[LEVELS[l]!]} of ${points.length} known`, 1990, 48);
    });
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(STAND.w, STAND.w * 0.045), new THREE.MeshBasicMaterial({ map: label, transparent: true, toneMapped: false }));
    plate.position.set(STAND.x, tierY + 0.24, tierZ + 0.185);
    scene.add(plate);
    const track = { x: STAND.x - STAND.w / 2 + 0.85, w: STAND.w - 3.3 };
    block(track.w, 0.05, 0.02, matte("#5a6560"), track.x + track.w / 2, tierY + 0.24, tierZ + 0.19);
    const bar = block(1, 0.075, 0.03, red, 0, tierY + 0.24, tierZ + 0.2);
    bars.push({ bar, share: KNOWN[LEVELS[l]!]! / points.length, at: 32.2 + l * 0.35 });
    bar.userData = track;
    tierY += 0.46;
    points.forEach((_, i) => {
      const [col, row] = [i % STAND.per, Math.floor(i / STAND.per)];
      const known = i < KNOWN[LEVELS[l]!]!;
      const card = new THREE.Group();
      const behind = new THREE.Mesh(body, [side, side, side, side, back, back]);
      behind.castShadow = behind.receiveShadow = true;
      card.add(behind);
      if (known) {
        const plane = new THREE.PlaneGeometry(small.w, small.h);
        const [c, r] = [faceNo % atlasCell.across, Math.floor(faceNo / atlasCell.across)];
        const uv = plane.attributes.uv!;
        for (let k = 0; k < 4; k++) uv.setXY(k, (c + uv.getX(k)) / atlasCell.across, 1 - (r + 1 - uv.getY(k)) / rows);
        faceNo += 1;
        const front = new THREE.Mesh(plane, atlasFace);
        front.rotation.y = Math.PI;
        front.position.z = -0.0115;
        front.receiveShadow = true;
        card.add(front);
      }
      const home = V(STAND.x - STAND.w / 2 + (col + 0.5) * (STAND.w / STAND.per), tierY + row * 0.25 + small.h / 2 - 0.03, tierZ - 0.1 - row * 0.14);
      card.position.copy(home);
      scene.add(card);
      smalls.push({ card, home, known, turnAt: 31.9 + l * 0.35 + col * 0.021 + row * 0.09, late: chance() });
    });
    const ranks = Math.ceil(points.length / STAND.per);
    for (let row = 0; row < ranks; row++) block(STAND.w + 0.5, 0.25 * (row + 1), 0.13, edge, STAND.x, tierY + (0.25 * row) / 2 - 0.16, tierZ - 0.18 - row * 0.14);
    tierY += ranks * 0.25 + 0.04;
    tierZ -= ranks * 0.14 + 0.1;
  }

  // 6. The box again
  const lacquer = new THREE.MeshPhysicalMaterial({ color: paint.edge, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.05, envMap, envMapIntensity: 0.7 });
  const inner = matte(INNER, { roughness: 0.75 });
  const art = new THREE.MeshStandardMaterial({ map: artOf(paint), transparent: true, metalness: 0.7, roughness: 0.3, envMap, envMapIntensity: 1.8 });
  const box = new THREE.Group();
  const mid = BOX.height / 2 + 0.05;
  block(BOX.width, BOX.wall, BOX.depth, inner, 0, 0.1, 0, box);
  for (const s of [-1, 1]) {
    mesh(new RoundedBoxGeometry(BOX.width, BOX.height, BOX.wall, 3, 0.03), lacquer, 0, mid, s * 0.85, box);
    mesh(new RoundedBoxGeometry(BOX.wall, BOX.height, BOX.depth, 3, 0.03), lacquer, s * 1.105, mid, 0, box);
    block(2.33, 0.035, 0.03, gold, 0, BOX.height + 0.05, s * 0.885, box);
    block(2.1, 1.05, 0.02, inner, 0, mid, s * 0.79, box);
    block(0.02, 1.05, 1.56, inner, s * 1.05, mid, 0, box);
  }
  mesh(new THREE.PlaneGeometry(2.2, 1.05), art, 0, mid, 0.902, box).castShadow = false;
  const lid = new THREE.Group();
  mesh(new RoundedBoxGeometry(LID.width, LID.height, LID.depth, 4, LID.round), lacquer, 0, 0, 0, lid);
  const top = mesh(new THREE.PlaneGeometry(2.2, 1.6), art, 0, 0.156, 0, lid);
  top.rotation.x = -Math.PI / 2;
  top.castShadow = false;
  box.add(lid);
  const BOX_AT = V(-4.3, 0, -51.5);
  box.position.copy(BOX_AT);
  box.rotation.y = 0.16;
  scene.add(box);

  const caps = {
    stories: await sign("cap-stories", 0.58, -3.2, 3.5, STORY.z + 0.1),
    lookup: await sign("cap-lookup", 0.34, 6.8, 3.43, STORY.z + 0.7),
    lessons: await sign("cap-lessons", 0.55, 3.95, 3.3, -27),
    reps: await sign("cap-reps", 0.58, -3.3, 3.1, MAT_Z - 1.6),
    levels: await sign("cap-levels", 0.7, -5.35, 4.2, STAND.z + 3),
    progress: await sign("cap-progress", 0.7, -5.35, 4.2, STAND.z + 3),
    end: await sign("end", 0.62, -4.35, 3.25, -52.9),
  };

  // The camera: position and what it looks at, joined by one smooth curve
  const KEYS: [number, number, number, number, number, number, number][] = [
    [5, 0.3, 2.6, 5.5, 0.3, 2.6, -9],
    [7.2, 0.35, 2.6, 1.9, 0.35, 2.55, -9],
    [11.0, 0.45, 2.6, 1.2, 0.45, 2.55, -9],
    [12.7, 5.3, 2.4, -2.9, 5.35, 2.36, -9],
    [14.4, 5.35, 2.4, -3.1, 5.4, 2.36, -9],
    [16.4, 0.4, 2.6, -11, 0, 2.55, -20],
    [18.4, 0.35, 2.7, -17.9, 0.35, 2.6, -27],
    [21.4, 0.3, 2.7, -18.4, 0.35, 2.6, -27],
    [23.2, 0.35, 4.2, -21.9, 0.2, 1.45, MAT_Z],
    [26.8, 0.35, 4.1, -22.3, 0.2, 1.45, MAT_Z],
    [28.9, 0.1, 2.9, -36, 0, 2.8, -48],
    [31.2, 0.1, 3.8, -40.2, 0.1, 3.15, -57],
    [35.4, 0.1, 3.8, -40.9, 0.1, 3.15, -57],
    [38, -3.9, 2.5, -42.6, -4.2, 2.2, -51.5],
    [TOTAL, -4.0, 2.45, -43.3, -4.24, 2.2, -51.5],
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
  login.resize(1920, 1080, DATA.form.y / 2 / 720);
  const form = document.querySelector<HTMLElement>("#form")!;
  const [picture] = form.getElementsByTagName("img");
  const [email, password] = [...form.querySelectorAll("span")];
  const press = document.querySelector<HTMLElement>("#press")!;
  const put = (e: HTMLElement, r: Rect) => Object.assign(e.style, { left: `${r.x}px`, top: `${r.y}px`, width: `${r.w ?? r.width}px`, height: `${r.h ?? r.height}px` });
  put(picture!, DATA.form); put(email!, DATA.fields[0]!); put(password!, DATA.fields[1]!); put(press, DATA.button);
  const EMAIL = "you@example.com";
  let [ran, left] = [0, false];
  const runLogin = (t: number) => {
    const on = t < LEAVE + 1.95;
    loginCanvas.style.display = on ? "" : "none";
    form.style.display = t < LEAVE + 0.7 ? "" : "none";
    if (!on) return;
    while (ran < t - 1e-6) {
      if (!left && ran >= LEAVE) { login.leave(); left = true; }
      login.step(1 / 60);
      ran += 1 / 60;
    }
    if (ran === 0) login.step(0);
    email!.textContent = EMAIL.slice(0, Math.floor(during(t, 1.5, 2.6) * EMAIL.length));
    password!.textContent = "•".repeat(Math.floor(during(t, 2.8, 3.6) * 12));
    press.style.opacity = String(0.28 * shown(t, LEAVE - 0.25, LEAVE + 0.15, 0.12));
    const gone = swing(during(t, LEAVE, LEAVE + 0.6));
    form.style.opacity = String(1 - smooth(during(t, LEAVE, LEAVE + 0.35)));
    form.style.top = `${gone * 135}px`;
  };

  const ease3 = (a: THREE.Vector3, b: THREE.Vector3, p: number, lift = 0) => a.clone().lerp(b, p).add(V(0, Math.sin(p * Math.PI) * lift, 0));

  const draw = (t: number) => {
    runLogin(t);
    if (t < LEAVE) return;
    camera.position.set(curve(1, t), curve(2, t), curve(3, t));
    camera.lookAt(curve(4, t), curve(5, t), curve(6, t));
    const z = camera.position.z - 9;
    sun.position.set(-17, 13, z + 7);
    sun.target.position.set(0, 0, z);
    for (const door of doors) door(t);

    // Stories
    const rolled = swing(during(t, 14.3, 15.9));
    sheet.position.set(STORY.x, STORY.y + rolled * 7, STORY.z);
    ink.value = during(t, 6.7, 10.4) * (COLUMNS + 0.2);
    mark.material.opacity = 0.75 * smooth(during(t, 12.5, 12.8)) * (1 - smooth(during(t, 14.2, 14.6)));
    for (const { card, glow, x, i } of used) {
      const come = settle(during(t, 5.9 + i * 0.13, 7.3 + i * 0.13));
      const go = swing(during(t, 14 + i * 0.05, 15.4 + i * 0.05));
      const hit = 6.7 + (wordAt[i]!.order / (COLUMNS + 0.2)) * 3.7;
      const lit = smooth(during(t, hit - 0.25, hit)) * (1 - smooth(during(t, hit + 0.55, hit + 1)));
      card.position.copy(ease3(V(x * 1.6, 5.5, 2), V(x, 1.35 + lit * 0.16, STORY.z + 0.5 + lit * 0.3), come)).add(V(0, go * 8, 0));
      card.rotation.set(-0.05, (1 - come) * 3 + 0.05, (i % 2 ? 0.03 : -0.03) * (1 - lit));
      card.scale.setScalar(1.18);
      card.visible = come > 0 && go < 1;
      glow.opacity = lit;
    }
    caps.stories(t, 6.6, 12);

    // Lookup
    const open = settle(during(t, 12.85, 13.7));
    slip.visible = open > 0 && t < 15.8;
    slip.position.set(lerp(8.4, 6.8, open), 2.05 + rolled * 7, STORY.z + 0.75);
    slip.rotation.y = lerp(-1.1, -0.1, open);
    caps.lookup(t, 12.7, 14.9);

    // Lesson, then onto the mat
    const inn = settle(during(t, 16.3, 17.8));
    const flip = swing(during(t, 19.1, 20.2));
    const down = swing(during(t, 21.3, 22.9));
    const taken = swing(during(t, 24.4, 25.5));
    const laidDown = laidAt(5);
    const slot = V(3.05, 2.86, -30.9);
    const shownAt = V(-3.35, 2.62, -27);
    lesson.position.copy(taken > 0 ? ease3(laidDown, slot, taken, 1.1) : down > 0 ? ease3(shownAt, laidDown, down, 0.8) : ease3(V(-7, 3.4, -25), shownAt, inn));
    lesson.rotation.set(lerp(-0.02, -Math.PI / 2, down) + (Math.PI / 2 - 0.0) * taken, 0, leans[5]! * down * (1 - taken));
    lesson.rotateY(lerp(0.16, 0, down) + (1 - inn) * -1.6 + Math.PI * flip * (1 - down));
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

    // Stand
    for (const { bar, share, at } of bars) {
      const filled = Math.max(0.001, share * swing(during(t, at, at + 1.3)));
      const { x, w } = bar.userData as { x: number; w: number };
      bar.scale.x = w * filled;
      bar.position.x = x + (w * filled) / 2;
    }
    for (const { card, home, known, turnAt, late } of smalls) {
      const over = swing(during(t, turnAt, turnAt + 0.7));
      const fly = known ? swing(during(t, 35.3 + late * 1.6, 36.9 + late * 1.6)) : 0;
      card.visible = fly < 1 && t > 26;
      const swirl = Math.sin(fly * Math.PI);
      card.position.copy(home).lerp(V(BOX_AT.x, 0.7, BOX_AT.z), fly).add(V(Math.sin(late * 40 + fly * 5) * swirl * 1.1, swirl * (1.6 + late * 1.6), Math.cos(late * 40 + fly * 5) * swirl));
      card.rotation.set(-0.28 + fly * (late * 5), (known ? Math.PI * over : 0) + fly * 7 * (late - 0.3), fly * 3 * (late - 0.5));
      if (known && over < 1 && over > 0) card.position.z += Math.sin(over * Math.PI) * 0.22;
      card.scale.setScalar(1 + swirl * 0.5);
    }
    caps.levels(t, 29.8, 32.9);
    caps.progress(t, 32.6, 36.2);

    // Box
    box.visible = t > 28;
    const shut = swing(during(t, 38.3, 39.7));
    lid.position.set(lerp(2.0, 0, shut), lerp(1.02, BOX.height + 0.17, shut) + Math.sin(shut * Math.PI) * 1.2, lerp(0.15, 0, shut));
    lid.rotation.z = lerp(LID.tilt, 0, shut);
    caps.end(t, 39.2, TOTAL + 5);
    renderer.render(scene, camera);
  };
  (window as unknown as { draw: typeof draw }).draw = draw;
  return TOTAL;
};
(window as unknown as { ready: Promise<number> }).ready = start();
