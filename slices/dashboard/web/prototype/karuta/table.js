// PROTOTYPE, throwaway. The tatami and the grab cards: one 3D scene shared by Today, the Learn quiz and the writing step.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

const still = matchMedia("(prefers-reduced-motion:reduce)").matches;
const rnd = (s) => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
const ease = (v, to, dt, k) => v + (to - v) * (1 - Math.exp(-k * dt));
const GREEN = "#1f5a41", W = 1.16, H = 1.62, GAP_X = 1.52, GAP_Z = 1.98;

const canvasTex = (w, h, draw) => {
  const c = Object.assign(document.createElement("canvas"), { width: w, height: h }), t = new THREE.CanvasTexture(c);
  draw(c.getContext("2d"), w, h);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
};
const tatami = () => canvasTex(1024, 512, (g, w, h) => {
  g.fillStyle = "#bdb67f"; g.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 3) { g.fillStyle = `rgba(${y % 2 ? "255,250,205" : "70,70,20"},${0.07 + ((y * 7919) % 10) / 100})`; g.fillRect(0, y, w, 1.6); }
  for (let x = 0; x < w; x += 16) { g.fillStyle = "rgba(80,78,30,.12)"; g.fillRect(x, 0, 1.4, h); }
});
const faces = new Map();
const face = (p) => {
  if (!faces.has(p.id)) faces.set(p.id, canvasTex(464, 648, (g, w, h) => {
    g.fillStyle = GREEN; g.fillRect(0, 0, w, h); g.fillStyle = "#f8f1de"; g.fillRect(20, 20, w - 40, h - 40);
    const cols = p.card, n = Math.max(...cols.map((c) => c.length)), s = Math.min(cols.length > 1 ? 150 : 230, (h - 96) / n / 1.02);
    g.font = `600 ${s}px "Klee One"`; g.fillStyle = "#1a1714"; g.textAlign = "center"; g.textBaseline = "middle";
    cols.forEach((c, k) => { const x = w / 2 + ((cols.length - 1) / 2 - k) * s * 1.18, y = h / 2 - (n * s * 1.02) / 2 + (k ? s * 0.25 : 0); [...c].forEach((ch, i) => g.fillText(ch, x, y + s * 0.5 + i * s * 1.02)); });
  }));
  return faces.get(p.id);
};
const back = () => canvasTex(464, 648, (g, w, h) => {
  g.fillStyle = GREEN; g.fillRect(0, 0, w, h);
  g.strokeStyle = "rgba(222,201,130,.5)"; g.lineWidth = 3;
  for (let y = 0; y < 15; y++) for (let x = -1; x < 6; x++) for (const r of [44, 30, 16]) { g.beginPath(); g.arc(x * 92 + (y % 2) * 46 + 46, y * 46 + 46, r, Math.PI, 0); g.stroke(); }
  g.strokeStyle = "#dec982"; g.lineWidth = 5; g.strokeRect(22, 22, w - 44, h - 44);
});

export const createTable = (host, { onPick }) => {
  const renderer = new THREE.WebGLRenderer({ antialias: true }), canvas = renderer.domElement;
  host.append(canvas);
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  scene.background = new THREE.Color("#8d885a");
  scene.add(new THREE.HemisphereLight("#fff8e6", "#8a8350", 1.5));
  const sun = new THREE.DirectionalLight("#fff4e2", 1.9);
  sun.position.set(-6, 9, 1); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.normalBias = 0.02; sun.shadow.radius = 5;
  Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 7, bottom: -7, far: 30 });
  scene.add(sun);
  const straw = new THREE.MeshStandardMaterial({ map: tatami(), roughness: 0.95 });
  for (let i = -4; i < 4; i++) for (let j = -4; j < 4; j++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(8, 4), straw); m.rotation.x = -Math.PI / 2; m.position.set(i * 8 + 4 + (j % 2 ? 4 : 0), 0, j * 4 + 2.2); m.receiveShadow = true; scene.add(m); }

  const light = new THREE.Mesh(new THREE.PlaneGeometry(17, 12), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, map: canvasTex(1024, 768, (g) => {
    g.filter = "blur(7px)"; g.transform(1, 0, -0.32, 1, 210, 0); g.fillStyle = "rgba(255,246,214,.34)";
    for (const X of [40, 430]) for (let i = 0; i < 4; i++) for (let j = 0; j < 6; j++) g.fillRect(X + i * 86, 40 + j * 116, 76, 104);
  }) }));
  light.rotation.x = -Math.PI / 2; light.position.set(-1, 0.006, -0.4); scene.add(light);

  const body = new RoundedBoxGeometry(W, 0.07, H, 3, 0.03), plane = new THREE.PlaneGeometry(W - 0.02, H - 0.02), edge = new THREE.MeshStandardMaterial({ color: GREEN, roughness: 0.8 }), rear = new THREE.MeshStandardMaterial({ map: back(), roughness: 0.8 });
  const make = (p) => {
    const front = new THREE.MeshStandardMaterial({ map: face(p), roughness: 0.85, emissive: "#ffd98a", emissiveIntensity: 0 });
    const g = new THREE.Group(), b = new THREE.Mesh(body, edge), f = new THREE.Mesh(plane, front), r = new THREE.Mesh(plane, rear);
    b.castShadow = b.receiveShadow = true; f.receiveShadow = true;
    f.rotation.x = -Math.PI / 2; f.position.y = 0.037; r.rotation.x = Math.PI / 2; r.position.y = -0.037;
    g.add(b, f, r); scene.add(g);
    return { g, front, id: p.id };
  };
  const q = rnd(41), jitter = Array.from({ length: 8 }, () => [(q() - 0.5) * 0.12, (q() - 0.5) * 0.1, (q() - 0.5) * 0.16]);
  let slots = [], gone = [], pile = [], down = false, hover = -1, inset = { l: 0, t: 0, r: 0, b: 0 }, active = true, cols = 4, press = null;
  const spot = (i) => { const n = slots.length, c = Math.min(cols, n), rows = Math.ceil(n / c), [jx, jz, jr] = jitter[i % 8]; return [((i % c) - (c - 1) / 2) * GAP_X + jx, (((i / c) | 0) - (rows - 1) / 2) * GAP_Z + jz, jr]; };

  const from = new THREE.Vector3(), look = new THREE.Vector3();
  const size = () => {
    const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return;
    renderer.setSize(w, h, false);
    const fw = Math.max(80, w - inset.l - inset.r), fh = Math.max(80, h - inset.t - inset.b), n = slots.length || 8, c = Math.min(cols, n), rows = Math.ceil(n / c);
    const wide = c * GAP_X + 0.35, deep = rows * GAP_Z + 0.5, pitch = fw < 520 ? 1.36 : 1.08, tan = Math.tan((cam.fov * Math.PI) / 360);
    const d = Math.max((wide * h) / fw, deep * Math.sin(pitch) * 1.06 * (h / fh)) / (2 * tan) + deep * 0.5 * Math.cos(pitch);
    from.set(0, Math.sin(pitch) * d, Math.cos(pitch) * d);
    cam.aspect = w / h;
    cam.setViewOffset(w, h, w / 2 - (inset.l + fw / 2), h / 2 - (inset.t + fh / 2), w, h);
  };
  new ResizeObserver(size).observe(host);

  const ray = new THREE.Raycaster(), hit = (e) => {
    const b = canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - b.left) / b.width) * 2 - 1, 1 - ((e.clientY - b.top) / b.height) * 2), cam);
    const o = ray.intersectObjects(slots.filter(Boolean).map((c) => c.g), true)[0]?.object.parent;
    return slots.findIndex((c) => c && c.g === o);
  };
  canvas.addEventListener("pointermove", (e) => { hover = down ? -1 : hit(e); canvas.style.cursor = hover >= 0 ? "pointer" : ""; });
  canvas.addEventListener("pointerleave", () => (hover = -1));
  canvas.addEventListener("pointerdown", (e) => (press = [e.clientX, e.clientY]));
  canvas.addEventListener("pointerup", (e) => { if (press && Math.hypot(e.clientX - press[0], e.clientY - press[1]) < 10) { const i = hit(e); if (i >= 0) onPick(i); } press = null; });

  const put = (c, i, delay) => Object.assign(c, { t: -delay, x: 7, y: 3, z: -3, rx: 0, ry: 2, lift: 0, up: 0, shake: 0, glow: 0, flip: down ? Math.PI : 0 });
  let last = performance.now();
  const frame = (now) => {
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, 0.05); last = now;
    if (!active) return;
    cam.position.lerp(from, still ? 1 : 1 - Math.exp(-5 * dt)); cam.lookAt(look);
    slots.forEach((c, i) => {
      if (!c) return;
      c.t += dt; if (c.t < 0 && !still) { c.g.visible = false; return; }
      c.g.visible = true;
      const [x, z, r] = spot(i), k = still ? 1e3 : 9;
      c.up = ease(c.up, c.lift || (hover === i ? 0.28 : 0), dt, still ? 1e3 : 12);
      c.x = ease(c.x, x, dt, k); c.z = ease(c.z, z, dt, k); c.y = ease(c.y, 0.045, dt, k); c.ry = ease(c.ry, r, dt, k);
      const to = down && !c.lift ? Math.PI : 0, was = c.flip; c.flip = ease(c.flip, to, dt, still ? 1e3 : 7);
      c.shake = Math.max(0, c.shake - dt * 2.2);
      c.front.emissiveIntensity = ease(c.front.emissiveIntensity, c.glow, dt, 8);
      c.g.position.set(c.x + Math.sin(c.shake * 26) * c.shake * 0.08, c.y + c.up + Math.sin(Math.min(Math.abs(was - to), Math.PI)) * 0.7, c.z);
      c.g.rotation.set(-c.up * 0.25, c.ry, c.flip);
    });
    gone = gone.filter((c) => {
      c.t += dt * (still ? 100 : 1);
      if (c.t > 0.7) { scene.remove(c.g); c.front.dispose(); return false; }
      const f = c.t / 0.7; c.g.position.set(c.x + f * 11, c.y + Math.sin(f * 2.4) * 1.8, c.z - f * 2); c.g.rotation.set(0, c.ry - f * 5, c.flip + f * 2.5);
      return true;
    });
    renderer.render(scene, cam);
  };
  requestAnimationFrame(frame);

  const drop = (c) => { if (c) gone.push(Object.assign(c, { t: 0 })); };
  return {
    deal(points, o = {}) { slots.forEach(drop); cols = o.cols ?? 4; slots = points.map((p, i) => p && put(make(p), i, 0.05 + i * 0.07)); size(); cam.position.copy(from); },
    replace(i, p) { drop(slots[i]); slots[i] = p ? put(make(p), i, 0.45) : null; },
    take(i) { drop(slots[i]); slots[i] = null; },
    shake(i) { if (slots[i]) slots[i].shake = 1; },
    show(i, on = true) { if (slots[i]) Object.assign(slots[i], { lift: on ? 0.6 : 0, glow: on ? 0.09 : 0 }); },
    focus(i) { hover = i; },
    faceDown(v) { down = v; },
    region(r) { inset = { l: 0, t: 0, r: 0, b: 0, ...r }; size(); },
    active(v) { active = v; canvas.style.visibility = v ? "" : "hidden"; },
  };
};
