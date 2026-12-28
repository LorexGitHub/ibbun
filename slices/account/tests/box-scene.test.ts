// why: the scene draws on canvases, which need a DOM; @vitest-environment happy-dom
import * as THREE from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createScene, LEAVE_S } from "../web/box/scene.ts";
import { readPaint, type Paint } from "../web/box/textures.ts";
import { drawings, fakeCanvas } from "./fake-canvas.ts";

const drawn = vi.hoisted(() => ({ renderers: [] as Record<string, unknown>[], last: undefined as { scene: unknown; camera: unknown } | undefined, freed: [] as string[], blur: undefined as unknown }));

vi.mock("three", async (original) => {
  const three = await original<typeof import("three")>();
  class WebGLRenderer {
    shadowMap = {};
    constructor(readonly options: object) {
      drawn.renderers.push(this as never);
    }
    setPixelRatio = (ratio: number) => Object.assign(this, { ratio });
    setSize = (...size: unknown[]) => Object.assign(this, { size });
    render = (scene: unknown, camera: unknown) => (drawn.last = { scene, camera });
    dispose = () => drawn.freed.push("renderer");
    forceContextLoss = () => drawn.freed.push("context");
  }
  class PMREMGenerator {
    fromScene = (_: unknown, blur: number) => ((drawn.blur = blur), { texture: new three.Texture() });
    dispose = () => drawn.freed.push("maker");
  }
  return { ...three, WebGLRenderer, PMREMGenerator };
});

const PAINT: Paint = { card: "rgb(240,230,210)", "on-card": "rgb(20,20,20)", edge: "rgb(30,90,60)", gold: "rgb(220,200,120)", lacquer: "rgb(20,30,25)" };
const FRAME_S = 1 / 60;

const short = (numbers: Iterable<number>) => [...numbers].map((n) => (Math.round(n * 1000) / 1000 || 0).toString()).join(" ");
const now = () => drawn.last as { scene: THREE.Scene; camera: THREE.PerspectiveCamera };

const pose = (thing: THREE.Object3D) => `${thing.visible ? "" : "hidden "}at ${short(thing.position)} facing ${short(thing.quaternion)} size ${short(thing.scale)}`;

const look = (material: THREE.MeshPhysicalMaterial) =>
  `${material.type} ${material.color.getHexString()} ${short([material.roughness, material.metalness, material.envMapIntensity, material.opacity, material.clearcoat ?? 0, material.clearcoatRoughness ?? 0])}${material.transparent ? " clear" : ""}${material.map ? " drawn" : ""}${material.envMap ? " shiny" : ""}`;

const about = (thing: THREE.Object3D): string => {
  const shadows = `${thing.castShadow ? " casts" : ""}${thing.receiveShadow ? " receives" : ""}`;
  if (thing instanceof THREE.Light) {
    const light = thing as THREE.PointLight & { groundColor?: THREE.Color };
    return `${light.type} ${light.color.getHexString()} ${light.groundColor?.getHexString() ?? ""} ${short([light.intensity, light.distance ?? 0, light.decay ?? 0])}${shadows}`;
  }
  if (thing instanceof THREE.Mesh) return `${JSON.stringify(thing.geometry.parameters)} ${[thing.material].flat().map(look).join(" | ")}${shadows}`;
  return thing.type;
};

const outline = (thing: THREE.Object3D, depth = 0): string[] => [`${"  ".repeat(depth)}${about(thing)} ${pose(thing)}`, ...thing.children.flatMap((child) => outline(child, depth + 1))];

const cardsOf = (scene: THREE.Scene) => scene.children.filter((thing): thing is THREE.Mesh => thing instanceof THREE.Mesh && Array.isArray(thing.material));

const make = ({ dark = false, tall = false, width = 1280, height = 800, clear = 0.385 } = {}) => {
  const canvas = document.createElement("canvas");
  const box = createScene(canvas, PAINT, dark, tall);
  box.resize(width, height, clear);
  const run = (seconds: number) => {
    for (let frame = 0; frame < Math.round(seconds / FRAME_S); frame++) box.step(FRAME_S);
  };
  return { box, canvas, run };
};

const sight = (camera: THREE.PerspectiveCamera) => [`${pose(camera)} fov ${short([camera.fov, camera.aspect])}`, short(Object.values(camera.view!).map(Number))];

beforeEach(() => {
  fakeCanvas();
  vi.stubGlobal("devicePixelRatio", 3);
  drawn.freed.length = drawn.renderers.length = 0;
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("the box as the owner approved it", () => {
  it.each([["day", false], ["night", true]] as const)("has its parts, lights and materials by %s", (_, dark) => {
    const { box } = make({ dark });
    box.step(0);
    const { scene } = now();
    const [card] = cardsOf(scene);
    const parts = scene.children.filter((thing) => thing === card || !(Array.isArray((thing as THREE.Mesh).material) || thing.scale.y === -1));
    expect(parts.flatMap((part) => outline(part))).toMatchSnapshot();
    const { near, far } = scene.fog as THREE.Fog;
    expect([(scene.background as THREE.Color).getHexString(), near, far, scene.environmentIntensity, drawn.blur]).toMatchSnapshot();
  });

  it("casts one soft sun shadow that covers the whole ring", () => {
    make().box.step(0);
    const { shadow } = now().scene.children.find((thing): thing is THREE.DirectionalLight => thing instanceof THREE.DirectionalLight && thing.castShadow)!;
    const { left, right, top, bottom, near, far } = shadow.camera;
    expect([shadow.mapSize.x, shadow.mapSize.y, shadow.normalBias, shadow.bias, shadow.radius, left, right, top, bottom, near, far]).toMatchSnapshot();
    const { shadowMap, toneMapping, toneMappingExposure, options, ratio, size } = drawn.renderers[0]!;
    expect({ shadowMap, toneMapping, toneMappingExposure, options: { ...(options as object), canvas: "" }, ratio, size }).toMatchSnapshot();
  });

  it("draws each face, the back and the pine", () => {
    make();
    expect(drawings).toHaveLength(34);
    const [art, first, , , , , , , , long] = [drawings[0], ...drawings.slice(1)];
    expect([art, first, long, drawings.find((log) => log.some((line) => line.startsWith("arc")))!.slice(0, 40)]).toMatchSnapshot();
    expect(drawings.map((log) => log.length)).toMatchSnapshot();
    expect(drawings.map((log) => log.filter((line) => /^(font|fillText)/.test(line)).join(" "))).toMatchSnapshot();
  });

  it.each([
    ["wide", {}],
    ["tall", { tall: true, width: 390, height: 664, clear: 0.24 }],
  ])("opens, then deals the ring, %s", (_, size) => {
    const { run } = make(size);
    const seen = [0.5, 0.5, 0.6, 3].map((seconds) => {
      run(seconds);
      const { scene, camera } = now();
      const lamp = scene.children.find((thing): thing is THREE.PointLight => thing instanceof THREE.PointLight)!;
      return [pose(scene.children[1]!), lamp.intensity.toFixed(3), ...cardsOf(scene).slice(0, 3).map(pose), ...sight(camera)];
    });
    expect(seen).toMatchSnapshot();
  });

  it.each([false, true])("stands the open lid on the floor, against the box, tall %s", (tall) => {
    make({ tall }).run(5);
    const [box, lid] = now().scene.children as [THREE.Object3D, THREE.Object3D];
    const lowest = new THREE.Box3().setFromObject(lid, true).min.y;
    expect(lowest).toBeGreaterThan(-0.001);
    expect(lowest).toBeLessThan(0.005);
    const { max } = new THREE.Box3().setFromObject(box, true);
    const corner = lid.worldToLocal(new THREE.Vector3(max.x, max.y, lid.position.z));
    expect(corner.y).toBeCloseTo(-0.162, 2);
    expect(Math.abs(corner.x)).toBeLessThan(1.21);
  });

  it("mirrors everything that moves in the floor", () => {
    const { run } = make();
    run(2);
    const { scene } = now();
    const deep = scene.children.find((thing) => thing.scale.y === -1)!;
    expect(deep.children.map(pose)).toEqual([scene.children[0]!, scene.children[1]!, ...cardsOf(scene)].map(pose));
    deep.traverse((part) => expect(part.castShadow || part.receiveShadow).toBe(false));
  });
});

describe("a Learner at the form", () => {
  const first = () => cardsOf(now().scene).map(pose);

  it("spins a card and hurries the ring with each letter, up to a limit", () => {
    const { box, run } = make();
    run(5);
    box.stir();
    run(0.2);
    expect(cardsOf(now().scene).flatMap((card, i) => (card.scale.x > 1.25 ? [i] : []))).toEqual([11]);
    expect(first().slice(10, 13)).toMatchSnapshot();
    for (let letter = 0; letter < 20; letter++) box.stir();
    run(0.1);
    expect(first().slice(0, 2)).toMatchSnapshot();
  });

  it("knows the nearest card under a point", () => {
    const { box, run } = make();
    expect(box.cardUnder(0, 0)).toBeUndefined();
    run(5);
    const { scene, camera } = now();
    scene.updateMatrixWorld(true);
    const cards = cardsOf(scene);
    const nearest = cards.reduce((best, card, i) => (card.position.z > cards[best]!.position.z ? i : best), 0);
    const { x, y } = cards[nearest]!.position.clone().project(camera);
    expect(box.cardUnder(x, -y)).toBe(nearest);
    expect(box.cardUnder(-0.99, 0.99)).toBeUndefined();
  });

  it.each([
    ["wide", { clear: 0.38 }],
    ["tall", { tall: true, width: 390, height: 664, clear: 0.2 }],
  ])("zooms in on any card, straight on and whole above the form, and back out, %s", (_, size) => {
    const { box, run } = make(size);
    run(6);
    const far = now().camera.position.z;
    for (const place of [0, 7, 13, 25]) {
      box.look(place);
      run(3);
      const { scene, camera } = now();
      scene.updateMatrixWorld(true);
      const card = cardsOf(scene)[place]!;
      const [top, bottom] = [0.405, -0.405].map((y) => card.localToWorld(new THREE.Vector3(0, y, 0)).project(camera));
      const [from, to] = [(1 - top!.y) / 2, (1 - bottom!.y) / 2];
      expect(from, `${place}`).toBeGreaterThan(0);
      expect(to, `${place}`).toBeLessThan(size.clear * 2);
      expect(to - from, `${place}`).toBeGreaterThan(size.clear * 2 * 0.8);
      expect(Math.abs(top!.x)).toBeLessThan(0.02);
      expect(box.cardUnder(0, size.clear * 2 - 1)).toBe(place);
    }
    box.look(undefined);
    run(4);
    expect(now().camera.position.z).toBeCloseTo(far, 1);
  });

  it("does not jump when it starts to look, and draws the card sharper only once", () => {
    const { box, run } = make();
    run(6);
    const before = now().camera.position.clone();
    const drawnFaces = drawings.length;
    box.look(3);
    run(FRAME_S);
    expect(now().camera.position.distanceTo(before)).toBeLessThan(1);
    box.look(undefined);
    box.look(3);
    expect(drawings.length).toBe(drawnFaces + 1);
  });

  it("brings the card forward, follows the pointer there, and moves gently on to the next card", () => {
    const { box, run } = make();
    run(6);
    box.point(1, -0.5);
    const seen = [3, 3, 20, 20].flatMap((place) => {
      box.look(place);
      run(0.3);
      return [pose(cardsOf(now().scene)[place]!), ...sight(now().camera)];
    });
    run(4);
    expect([...seen, pose(cardsOf(now().scene)[20]!), ...sight(now().camera)]).toMatchSnapshot();
    expect(now().camera.position.z).toBeGreaterThan(cardsOf(now().scene)[20]!.position.z);
    expect(cardsOf(now().scene)[20]!.position.x).toBeCloseTo(0, 2);
  });

  it("lets the ring turn again from standing still once the card is put back", () => {
    const { box, run } = make();
    run(6);
    box.look(3);
    run(2);
    const held = cardsOf(now().scene)[0]!.rotation.y;
    box.look(undefined);
    box.step(FRAME_S);
    expect(Math.abs(cardsOf(now().scene)[0]!.rotation.y - held)).toBeLessThan(0.001);
  });

  it("draws the card it looks at three times as fine", () => {
    const { box, run } = make();
    run(6);
    const drawnOn = (place: number) => {
      const { width, height } = (cardsOf(now().scene)[place]!.material as unknown as THREE.MeshStandardMaterial[])[4]!.map!.image as HTMLCanvasElement;
      return [width, height];
    };
    expect(drawnOn(3)).toEqual([290, 405]);
    box.look(3);
    expect(drawnOn(3)).toEqual([870, 1215]);
  });

  it("turns the ring by hand, no faster than the limit either way", () => {
    const after = (speed: number) => {
      const { box, run } = make();
      run(5);
      box.push(speed);
      run(0.1);
      return first()[0];
    };
    expect(after(99)).toBe(after(2.6));
    expect(after(-99)).toBe(after(-2.6));
    expect(after(1)).not.toBe(after(-1));
    expect(after(1)).not.toBe(after(2.6));
  });

  it("leans the camera towards the pointer", () => {
    const { box, run } = make();
    box.point(1, -0.5);
    run(0.1);
    expect(sight(now().camera)).toMatchSnapshot();
    run(3);
    expect(sight(now().camera)).toMatchSnapshot();
  });

  it("keeps the box whole above the form, however little room there is", () => {
    const { box, run } = make();
    const fov = (clear: number) => {
      box.resize(780, 340, clear);
      run(5);
      return now().camera.fov;
    };
    expect(fov(0.4)).toBeCloseTo(36);
    expect(fov(0.36)).toBeCloseTo(36);
    expect(fov(0.18)).toBeCloseTo(66.05, 1);
  });

  it("makes room at once for a new window, and gently when only the form grew", () => {
    const { box } = make();
    const fov = (width: number, clear: number) => {
      box.resize(width, 340, clear);
      box.step(FRAME_S);
      return now().camera.fov;
    };
    expect(fov(780, 0.18)).toBeCloseTo(66.05, 1);
    expect(fov(780, 0.36)).toBeGreaterThan(60);
    expect(fov(700, 0.36)).toBeCloseTo(36);
  });

  it("keeps the canvas as it is when only the form grew", () => {
    const { box } = make({ width: 780, height: 340, clear: 0.18 });
    const { size } = drawn.renderers[0]!;
    box.resize(780, 340, 0.36);
    expect(drawn.renderers[0]!.size).toBe(size);
  });
});

describe("the way out", () => {
  it.each([
    ["wide", {}],
    ["tall", { tall: true, width: 390, height: 664, clear: 0.24 }],
  ])("shuts the cards into a wall of backs, then slides it open on Today, %s", (_, size) => {
    const { box, run } = make(size);
    run(5);
    box.leave();
    const seen = [0.3, 0.8, 0.3, 0.29].map((seconds) => {
      run(seconds);
      const { scene, camera } = now();
      return [scene.background === null, ...scene.children.slice(0, 3).map((thing) => thing.visible), ...cardsOf(scene).slice(0, 4).map(pose), cardsOf(scene).some((card) => card.castShadow || card.receiveShadow), ...sight(camera)];
    });
    expect(seen.map(([open]) => open)).toEqual([false, false, true, true]);
    expect(seen).toMatchSnapshot();
  });

  it("covers the screen when the wall is shut", () => {
    const { box, run } = make();
    run(5);
    box.leave();
    run(1.1);
    const { scene, camera } = now();
    expect(scene.background).not.toBeNull();
    const ray = new THREE.Raycaster();
    camera.clearViewOffset();
    scene.updateMatrixWorld(true);
    for (const x of [-0.99, -0.5, 0, 0.5, 0.99])
      for (const y of [-0.99, 0, 0.99]) {
        ray.setFromCamera(new THREE.Vector2(x, y), camera);
        const [hit] = ray.intersectObjects(cardsOf(scene));
        expect(hit?.distance, `${x} ${y}`).toBeLessThan(7);
      }
  });

  it("is over after its time and not before, and leaves only once", () => {
    const { box, run } = make();
    run(4);
    expect(box.left()).toBe(false);
    box.leave();
    run(LEAVE_S - 0.1);
    expect(box.left()).toBe(false);
    box.leave();
    run(0.2);
    expect(box.left()).toBe(true);
  });

  it("is not over at the very end of its time, but right after it", () => {
    const { box } = make();
    box.leave();
    box.step(LEAVE_S);
    expect(box.left()).toBe(false);
    box.step(0.001);
    expect(box.left()).toBe(true);
  });

  it("gives the graphics memory back", () => {
    const { box } = make();
    expect(drawn.freed).toEqual(["maker"]);
    box.dispose();
    expect(drawn.freed).toEqual(["maker", "renderer", "context"]);
  });
});

describe("the look's colours", () => {
  it("are read from the page, as colours the 3D library knows", () => {
    const host = document.createElement("div");
    for (const name of ["card", "on-card", "edge", "gold", "lacquer"]) host.style.setProperty(`--karuta-${name}`, `oklch(50% 0.1 ${name.length})`);
    document.body.append(host);
    expect(readPaint(host)).toEqual(Object.fromEntries(["card", "on-card", "edge", "gold", "lacquer"].map((name) => [name, "rgb(10,20,30)"])));
    expect(drawings.at(-1)!.filter((line) => line.startsWith("fillStyle"))).toEqual([4, 7, 4, 4, 7].map((length) => `fillStyle=oklch(50% 0.1 ${length})`));
    expect(new Set(drawings.at(-1)!.filter((line) => line.startsWith("fillRect")))).toEqual(new Set(["fillRect(0 0 1 1)"]));
    expect(HTMLCanvasElement.prototype.getContext).toHaveBeenCalledWith("2d", { willReadFrequently: true });
    expect(drawings.at(-1)!.filter((line) => line.startsWith("getImageData"))).toEqual(Array(5).fill("getImageData(0 0 1 1)"));
  });
});
