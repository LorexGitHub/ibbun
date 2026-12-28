import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { INNER } from "./art.ts";
import { cardAt } from "./cards.ts";
import { damp, lerp, smooth, swing } from "./easing.ts";
import { BOX, CARD, cardInRing, LID, frameOf, LID_REST, LOOK_AT, spinToFront } from "./ring.ts";
import { artOf, backOf, faceOf, type Paint } from "./textures.ts";
import { wallOf } from "./wall.ts";

export const LEAVE_S = 1.7;
const WALL_SHUT_S = 1.12;
const WALL_AWAY = 5;
const NEAR_PACE = 4.5;
const NEAR_FORWARD = 1.2;
const NEAR_FILLS = 0.86;
const NEAR_SHARP = 3;
const RIM = BOX.height + 0.05;
const LEVEL = -Math.PI / 2;

type Lights = { sky: number; sun: number; lamp: number; room: number; shine: number };
const DAY: Lights = { sky: 1, sun: 3, lamp: 8, room: 0.32, shine: 0.8 };
const NIGHT: Lights = { sky: 0.45, sun: 2.2, lamp: 11, room: 0.18, shine: 0.55 };

const place = <T extends THREE.Object3D>(thing: T, x: number, y: number, z: number) => {
  thing.position.set(x, y, z);
  return thing;
};

const solid = (shape: THREE.BufferGeometry, material: THREE.Material | THREE.Material[]) => {
  const thing = new THREE.Mesh(shape, material);
  thing.castShadow = thing.receiveShadow = true;
  return thing;
};

const materialsOf = (paint: Paint, shine: number, envMap: THREE.Texture) => ({
  lacquer: new THREE.MeshPhysicalMaterial({ color: paint.edge, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.05, envMap, envMapIntensity: shine }),
  gold: new THREE.MeshStandardMaterial({ color: paint.gold, metalness: 0.85, roughness: 0.28, envMap, envMapIntensity: 1.8 }),
  inner: new THREE.MeshStandardMaterial({ color: INNER, roughness: 0.75 }),
  art: new THREE.MeshStandardMaterial({ map: artOf(paint), transparent: true, metalness: 0.7, roughness: 0.3, envMap, envMapIntensity: 1.8 }),
});
type Materials = ReturnType<typeof materialsOf>;

const tray = ({ lacquer, gold, inner, art }: Materials) => {
  const { width, height, depth, wall } = BOX;
  const middle = height / 2 + 0.05;
  const box = new THREE.Group();
  box.add(place(solid(new THREE.BoxGeometry(width, wall, depth), inner), 0, 0.1, 0));
  for (const side of [-1, 1]) {
    box.add(
      place(solid(new RoundedBoxGeometry(width, height, wall, 3, 0.03), lacquer), 0, middle, side * 0.85),
      place(solid(new RoundedBoxGeometry(wall, height, depth, 3, 0.03), lacquer), side * 1.105, middle, 0),
      place(solid(new THREE.BoxGeometry(2.33, 0.035, 0.03), gold), 0, RIM, side * 0.885),
      place(solid(new THREE.BoxGeometry(2.1, 1.05, 0.02), inner), 0, middle, side * 0.79),
      place(solid(new THREE.BoxGeometry(0.02, 1.05, 1.56), inner), side * 1.05, middle, 0),
    );
  }
  box.add(place(new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.05), art), 0, middle, 0.902));
  return box;
};

const lidOf = ({ lacquer, inner, art }: Materials) => {
  const lid = new THREE.Group();
  const top = place(new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.6), art), 0, 0.156, 0);
  top.rotation.x = LEVEL;
  lid.add(solid(new RoundedBoxGeometry(LID.width, LID.height, LID.depth, 4, LID.round), lacquer), top, place(solid(new THREE.BoxGeometry(BOX.width, 0.02, BOX.depth), inner), 0, -0.152, 0));
  return lid;
};

const floorOf = (paint: Paint) => {
  const floor = new THREE.Mesh(new THREE.CircleGeometry(22, 64), new THREE.MeshStandardMaterial({ color: paint.lacquer, roughness: 1, envMapIntensity: 0, transparent: true, opacity: 0.84 }));
  floor.receiveShadow = true;
  floor.rotation.x = LEVEL;
  return floor;
};

const cardsOf = (paint: Paint, count: number) => {
  const shape = new RoundedBoxGeometry(CARD.width, CARD.height, 0.034, 2, 0.014);
  const paper = (map: THREE.Texture) => new THREE.MeshStandardMaterial({ map, roughness: 0.75, envMapIntensity: 0.35 });
  const side = new THREE.MeshStandardMaterial({ color: paint.edge, roughness: 0.85, envMapIntensity: 0.35 });
  const back = paper(backOf(paint));
  const patterns = Array.from({ length: count }, (_, i) => cardAt(i).pattern);
  const faces = new Map([...new Set(patterns)].map((pattern) => [pattern, paper(faceOf(pattern, paint))]));
  const sharpened = new Set<number>();
  const sharpen = (place: number) => {
    const face = faces.get(patterns[place]!)!;
    if (sharpened.has(face.id)) return;
    sharpened.add(face.id);
    face.map!.dispose();
    face.map = faceOf(patterns[place]!, paint, NEAR_SHARP);
  };
  return { cards: patterns.map((pattern) => solid(shape, [side, side, side, side, faces.get(pattern)!, back])), sharpen };
};

const sunOf = (power: number) => {
  const sun = place(new THREE.DirectionalLight("#ffe6bd", power), -5, 9, 6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.normalBias = 0.02;
  sun.shadow.bias = -0.0004;
  sun.shadow.radius = 5;
  Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 0.1, far: 40 });
  return sun;
};

const reflectionOf = (things: THREE.Object3D[]) => {
  const deep = new THREE.Group();
  deep.scale.y = -1;
  const pairs = things.map((thing) => {
    const twin = thing.clone();
    twin.traverse((part) => (part.castShadow = part.receiveShadow = false));
    deep.add(twin);
    return [thing, twin] as const;
  });
  const follow = () => {
    for (const [thing, twin] of pairs) {
      twin.position.copy(thing.position);
      twin.quaternion.copy(thing.quaternion);
      twin.scale.copy(thing.scale);
      twin.visible = thing.visible;
    }
  };
  return { deep, follow };
};

const rendererFor = (canvas: HTMLCanvasElement) => {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.05;
  return renderer;
};

const roomLight = (renderer: THREE.WebGLRenderer) => {
  const maker = new THREE.PMREMGenerator(renderer);
  const light = maker.fromScene(new RoomEnvironment(), 0.04).texture;
  maker.dispose();
  return light;
};

type Resting = { position: THREE.Vector3; quaternion: THREE.Quaternion; scale: number };

const wayOut = (cards: THREE.Mesh[], camera: THREE.PerspectiveCamera, zoomed: number, uncover: () => void) => {
  const from: Resting[] = cards.map((card) => ({ position: card.position.clone(), quaternion: card.quaternion.clone(), scale: card.scale.x }));
  camera.updateMatrixWorld();
  const height = 2 * WALL_AWAY * Math.tan((zoomed * Math.PI) / 360);
  const width = height * camera.aspect;
  const wall = wallOf(from.map(({ position }) => camera.worldToLocal(position.clone())), width, height);
  const back = camera.quaternion.clone().multiply(new THREE.Quaternion(0, 1, 0, 0));
  const target = new THREE.Vector3();
  return (seconds: number) => {
    const open = swing((seconds - WALL_SHUT_S) / 0.8);
    if (open !== 0) uncover();
    cards.forEach((card, i) => {
      const { x, y, side, late } = wall.slots[i]!;
      const rest = from[i]!;
      const there = swing((seconds - late) / 0.72);
      target.set(x + side * open * width * 0.56, y, -WALL_AWAY).applyQuaternion(camera.quaternion).add(camera.position);
      card.position.lerpVectors(rest.position, target, there);
      card.quaternion.slerpQuaternions(rest.quaternion, back, there);
      card.scale.setScalar(lerp(rest.scale, wall.scale, there));
      card.castShadow = card.receiveShadow = there === 0;
    });
  };
};

export type BoxScene = {
  resize: (width: number, height: number, clear: number) => void;
  point: (x: number, y: number) => void;
  push: (speed: number) => void;
  stir: () => void;
  cardUnder: (x: number, y: number) => number | undefined;
  look: (place: number | undefined) => void;
  leave: () => void;
  step: (seconds: number) => void;
  left: () => boolean;
  dispose: () => void;
};

export const createScene = (canvas: HTMLCanvasElement, paint: Paint, dark: boolean, tall: boolean): BoxScene => {
  const renderer = rendererFor(canvas);
  const frame = frameOf(tall);
  const power = dark ? NIGHT : DAY;
  const scene = new THREE.Scene();
  const night = new THREE.Color(paint.lacquer);
  scene.background = night;
  scene.fog = new THREE.Fog(night, 9, 24);
  scene.environment = roomLight(renderer);
  scene.environmentIntensity = power.room;

  const materials = materialsOf(paint, power.shine, scene.environment);
  const [box, lid, floor] = [tray(materials), lidOf(materials), floorOf(paint)];
  const { cards, sharpen } = cardsOf(paint, frame.cards);
  const { deep, follow } = reflectionOf([box, lid, ...cards]);
  const lamp = place(new THREE.PointLight("#ffcf86", undefined, 4.5, 1.3), 0, 0.5, 0);
  scene.add(box, lid, floor, ...cards, deep, lamp, new THREE.HemisphereLight("#fff", night, power.sky), sunOf(power.sun), place(new THREE.DirectionalLight("#ffe2b0", 0.9), 5, 4, -7));

  const camera = new THREE.PerspectiveCamera(frame.fov, undefined, 0.1, 80);
  const pointer = { x: 0, y: 0, toX: 0, toY: 0 };
  const boosts = cards.map(() => 0);
  const sight = new THREE.Raycaster();
  const forward = cards.map(() => 0);
  const [target, away, close] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  let looked: number | undefined;
  let near = 0;
  let [clock, spin, speed, next] = [0, 0, 0.16, 0];
  let clear: number;
  let wanted: number;
  let height: number;
  let out: { since: number; move: (seconds: number) => void } | undefined;

  const uncover = () => {
    for (const thing of [box, lid, floor, deep]) thing.visible = false;
    scene.background = null;
  };

  const lookFrom = (seconds: number) => {
    if (looked !== undefined) {
      const { x, y, z } = cards[looked]!.position;
      const depth = Math.hypot(x, z);
      target.set(0, near < 0.01 ? y : damp(target.y, y, seconds, NEAR_PACE), near < 0.01 ? depth : damp(target.z, depth, seconds, NEAR_PACE));
    }
    near = damp(near, looked === undefined ? 0 : 1, seconds, NEAR_PACE);
    const tallness = (CARD.height * 1.2) / (NEAR_FILLS * 2 * clear);
    const distance = tallness / (2 * Math.tan((camera.fov * Math.PI) / 360));
    away.set(pointer.x * 0.9, frame.eye[0] - pointer.y * 0.4, frame.eye[1]);
    close.set(pointer.x * 0.12, target.y - pointer.y * 0.08, target.z + distance);
    camera.position.lerpVectors(away, close, near);
    camera.lookAt(0, lerp(LOOK_AT, target.y, near), lerp(0, target.z, near));
  };

  const rest = (seconds: number) => {
    if (looked === undefined) {
      speed = damp(speed, 0.16, seconds, 1.1);
      spin += speed * seconds;
    } else spin = damp(spin, spinToFront(looked, frame, spin), seconds, NEAR_PACE);
    const open = swing(clock - 0.35);
    lid.position.set(open * LID_REST.x, lerp(BOX.height + 0.17, LID_REST.y, smooth(open * 1.25 - 0.25)) + Math.sin(open * Math.PI) * 1.5, open * LID_REST.z);
    lid.rotation.z = open * LID.tilt;
    lamp.intensity = open * power.lamp;
    cards.forEach((card, i) => {
      boosts[i] = damp(boosts[i]!, 0, seconds, 2);
      const spot = cardInRing(i, frame, clock, spin, boosts[i]!);
      const out = (forward[i] = damp(forward[i]!, i === looked ? 1 : 0, seconds, NEAR_PACE));
      card.position.set(spot.x + Math.sin(spot.turn) * out * NEAR_FORWARD, spot.y, spot.z + Math.cos(spot.turn) * out * NEAR_FORWARD);
      card.rotation.set(spot.tip * (1 - out), spot.turn, spot.lean * (1 - out));
      card.scale.setScalar(spot.scale);
      card.visible = spot.out;
    });
    lookFrom(seconds);
  };

  const makeRoom = (seconds: number) => {
    clear = damp(clear, wanted, seconds, NEAR_PACE);
    const zoom = Math.max(1, frame.room / clear);
    camera.fov = (Math.atan(Math.tan((frame.fov * Math.PI) / 360) * zoom) * 360) / Math.PI;
  };

  const aim = () => {
    const centred = out ? 1 - swing((clock - out.since) / 0.6) : 1;
    camera.setViewOffset(camera.aspect * height, height, 0, (0.5 - clear) * height * centred, camera.aspect * height, height);
  };

  return {
    resize: (width, tallness, free) => {
      wanted = free;
      if (camera.aspect === width / tallness && height === tallness) return;
      [clear, height] = [free, tallness];
      renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
    },
    point: (x, y) => Object.assign(pointer, { toX: x, toY: y }),
    push: (by) => (speed = Math.min(2.6, Math.max(-2.6, by))),
    stir: () => {
      next = (next + 11) % cards.length;
      boosts[next] = 1;
      speed = Math.min(1.1, speed + 0.2);
    },
    cardUnder: (x, y) => {
      sight.setFromCamera(new THREE.Vector2(x, -y), camera);
      const [hit] = sight.intersectObjects(cards.filter((card) => card.visible), false);
      return hit && cards.findIndex((card) => card === hit.object);
    },
    look: (place) => {
      looked = place === undefined ? undefined : place % cards.length;
      speed = 0;
      if (looked !== undefined) sharpen(looked);
    },
    leave: () => (out ??= { since: clock, move: wayOut(cards, camera, camera.fov, uncover) }),
    step: (seconds) => {
      clock += seconds;
      if (!out) makeRoom(seconds);
      pointer.x = damp(pointer.x, pointer.toX, seconds, 4);
      pointer.y = damp(pointer.y, pointer.toY, seconds, 4);
      if (out) out.move(clock - out.since);
      else rest(seconds);
      follow();
      aim();
      renderer.render(scene, camera);
    },
    left: () => out !== undefined && clock - out.since > LEAVE_S,
    dispose: () => {
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
};
