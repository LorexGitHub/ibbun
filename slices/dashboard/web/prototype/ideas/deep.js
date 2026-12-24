// PROTOTYPE, throwaway. Ideas 14 to 25, real 3D scenes built from code, no model files.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { kan } from "./shell.js";

const still = matchMedia("(prefers-reduced-motion:reduce)").matches;
const range = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const rnd = (s) => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...o });
const mesh = (g, m, p, o = {}) => { const x = new THREE.Mesh(g, m); if (p) x.position.set(...p); x.castShadow = o.cast ?? true; x.receiveShadow = o.receive ?? true; if (o.r) x.rotation.set(...o.r); return x; };
const box = (w, h, d, m, p, o) => mesh(new THREE.BoxGeometry(w, h, d), m, p, o);
const cyl = (a, b, h, m, p, o = {}) => mesh(new THREE.CylinderGeometry(a, b, h, o.n ?? 24), m, p, o);
const group = (...c) => { const g = new THREE.Group(); g.add(...c); return g; };
const near = (v, to, dt, k = 5) => v + (to - v) * (1 - Math.exp(-k * dt));
const tex = (w, h, draw, ...first) => {
  const c = Object.assign(document.createElement("canvas"), { width: w, height: h }), g = c.getContext("2d"), t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  t.re = (...a) => { g.clearRect(0, 0, w, h); draw(g, w, h, ...a); t.needsUpdate = true; };
  t.re(...first);
  return t;
};
const down = (g, s, x, y, size, color, font = `"Yuji Syuku"`) => { g.font = `${size}px ${font}`; g.fillStyle = color; g.textAlign = "center"; g.textBaseline = "middle"; [...s].forEach((c, i) => g.fillText(c, x, y + size * 0.5 + i * size * 1.04)); };
const grad = (stops, w = 64, h = 512) => tex(w, h, (g) => { const l = g.createLinearGradient(0, 0, 0, h); stops.forEach(([a, c]) => l.addColorStop(a, c)); g.fillStyle = l; g.fillRect(0, 0, w, h); });
const glow = (color, size, p, opacity = 1) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, color); r.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = r; g.fillRect(0, 0, 128, 128); }), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity })); s.scale.setScalar(size); s.position.set(...p); return s; };

const stage = (root, act, o) => {
  const canvas = document.createElement("canvas");
  canvas.className = "gl";
  root.prepend(canvas);
  const r = new THREE.WebGLRenderer({ canvas, antialias: true });
  r.setPixelRatio(Math.min(devicePixelRatio, 2));
  r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
  r.toneMapping = o.tone ?? THREE.NoToneMapping;
  const scene = new THREE.Scene();
  scene.background = typeof o.bg === "string" ? new THREE.Color(o.bg) : o.bg;
  if (o.fog) scene.fog = new THREE.Fog(...o.fog);
  const cam = new THREE.PerspectiveCamera(o.fov ?? 40, 1, 0.1, 200);
  if (o.hemi) scene.add(new THREE.HemisphereLight(...o.hemi));
  if (o.sun) {
    const [color, power, p, s = 8] = o.sun, l = new THREE.DirectionalLight(color, power);
    l.position.set(...p); l.castShadow = true; l.shadow.mapSize.set(2048, 2048); l.shadow.bias = -0.0004; l.shadow.normalBias = 0.02; l.shadow.radius = 4;
    Object.assign(l.shadow.camera, { left: -s, right: s, top: s, bottom: -s, far: 60 });
    scene.add(l);
  }
  const S = { r, scene, cam, at: V(...o.cam), look: V(...o.look), sway: o.sway ?? 0.5, drag: 0, tall: false, on: null, fit: null };
  const base = { at: S.at.clone(), look: S.look.clone() };
  const size = () => {
    const w = root.clientWidth, h = root.clientHeight, t = (S.tall = h > w), v = t && o.tall ? o.tall : o;
    r.setSize(w, h, false); cam.aspect = w / h; cam.fov = v.fov ?? o.fov ?? 40;
    S.at.copy(v.cam ? V(...v.cam) : base.at); S.look.copy(v.look ? V(...v.look) : base.look);
    const [sx, sy] = v.shift ?? [0, 0];
    cam.setViewOffset(w, h, sx * w, sy * h, w, h);
    S.fit?.(t);
  };
  let mx = 0, my = 0, cx = 0, cy = 0, press = null, raf = 0, last = performance.now();
  const ray = new THREE.Raycaster();
  const hit = (e) => {
    const b = canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - b.left) / b.width) * 2 - 1, 1 - ((e.clientY - b.top) / b.height) * 2), cam);
    for (let x = ray.intersectObjects(scene.children, true)[0]?.object; x; x = x.parent) if (x.userData.act || x.userData.pick) return x;
    return null;
  };
  canvas.addEventListener("pointermove", (e) => { mx = (e.offsetX / canvas.clientWidth) * 2 - 1; my = (e.offsetY / canvas.clientHeight) * 2 - 1; if (press) S.drag += e.movementX * 0.006; else canvas.style.cursor = hit(e) ? "pointer" : o.grab ? "grab" : ""; });
  canvas.addEventListener("pointerdown", (e) => (press = [e.clientX, e.clientY]));
  const up = (e) => { if (press && e.target === canvas && Math.hypot(e.clientX - press[0], e.clientY - press[1]) < 6) { const x = hit(e); if (x?.userData.act) act(x.userData.act); x?.userData.pick?.(); } press = null; };
  addEventListener("pointerup", up);
  const ro = new ResizeObserver(size);
  ro.observe(root);
  const right = V(0, 0, 0), up3 = V(0, 1, 0);
  const frame = (now) => {
    const dt = Math.min((now - last) / 1000, 0.05); last = now;
    S.on?.(still ? 0 : now / 1000, dt);
    cx = near(cx, still ? 0 : mx, dt, 3); cy = near(cy, still ? 0 : my, dt, 3);
    right.copy(S.look).sub(S.at).cross(up3).normalize();
    cam.position.copy(S.at).addScaledVector(right, cx * S.sway).addScaledVector(up3, -cy * S.sway * 0.4);
    cam.lookAt(S.look);
    r.render(scene, cam);
    raf = requestAnimationFrame(frame);
  };
  S.start = () => { size(); raf = requestAnimationFrame(frame); };
  S.dispose = () => {
    cancelAnimationFrame(raf); ro.disconnect(); removeEventListener("pointerup", up);
    scene.traverse((x) => { x.geometry?.dispose(); for (const m of [x.material].flat()) if (m) { m.map?.dispose(); m.dispose(); } });
    r.dispose(); r.forceContextLoss();
  };
  return S;
};

const tatamiTex = () => tex(1024, 512, (g, w, h) => {
  g.fillStyle = "#b9b27a"; g.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 3) { g.fillStyle = `rgba(${y % 2 ? "255,250,200" : "70,70,20"},${0.08 + ((y * 7919) % 10) / 90})`; g.fillRect(0, y, w, 1.6); }
  for (let x = 0; x < w; x += 16) { g.fillStyle = "rgba(80,78,30,.13)"; g.fillRect(x, 0, 1.4, h); }
  for (const y of [0, h - 34]) { g.fillStyle = "#26382f"; g.fillRect(0, y, w, 34); g.fillStyle = "#8a7a3c"; for (let x = 8; x < w; x += 32) g.fillRect(x, y + 13, 9, 9); }
});
const wood = (c = "#7a5230", seed = 3) => { const r = rnd(seed); return tex(512, 512, (g) => { g.fillStyle = c; g.fillRect(0, 0, 512, 512); for (let i = 0; i < 120; i++) { g.strokeStyle = `rgba(30,14,4,${0.05 + r() * 0.16})`; g.lineWidth = 0.6 + r() * 2.4; const y = r() * 512; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(170, y + r() * 16 - 8, 340, y + r() * 16 - 8, 512, y); g.stroke(); } }); };

const room = (root, { act }) => {
  const S = stage(root, act, { bg: "#2a2018", fov: 42, cam: [0.35, 1.45, 6.6], look: [0.1, 1.15, -1], hemi: ["#fff3dc", "#8a7850", 1.9], sun: ["#ffe2b0", 2.6, [5.5, 6.2, -9], 8], sway: 0.35, tall: { cam: [-1.1, 1.7, 8.8], look: [-0.9, 0.7, -1], fov: 50 } });
  const { scene } = S, tt = tatamiTex(), dark = mat("#3b2415", { map: wood("#5b3a22") }), pale = mat("#b98f5e", { map: wood("#c79d68", 9) }), clay = mat("#c9b48a");
  for (const [x, z, w, d] of [[0, 0, 4, 2], [4, 0, 4, 2], [0, 2, 2, 4], [2, 2, 4, 2], [6, 2, 2, 4], [2, 4, 4, 2]]) {
    const v = d > w, m = mesh(new THREE.PlaneGeometry(v ? d : w, v ? w : d), mat("#fff", { map: tt }), [x + w / 2 - 4, 0, z + d / 2 - 3], { r: [-Math.PI / 2, 0, v ? Math.PI / 2 : 0], cast: false });
    scene.add(m);
  }
  scene.add(box(0.12, 3.6, 7, clay, [-4.05, 1.8, 0.2]), box(0.12, 3.6, 7, clay, [4.05, 1.8, 0.2], { cast: false }), box(8.2, 0.1, 7, pale, [0, 3.4, 0.4], { cast: false }));
  for (let i = 0; i < 6; i++) scene.add(box(0.05, 0.07, 7, dark, [-3.4 + i * 1.36, 3.32, 0.4], { cast: false }));
  scene.add(box(0.12, 3.6, 1.4, clay, [-4.05, 1.8, -3.6]), box(3.1, 3.6, 0.1, clay, [-2.6, 1.8, -4]), box(0.1, 3.6, 1, clay, [-1.12, 1.8, -3.5]), box(2.9, 0.16, 1, dark, [-2.6, 0.08, -3.5]), box(2.9, 0.75, 0.1, clay, [-2.6, 3.1, -3]), cyl(0.085, 0.095, 3.6, pale, [-1.1, 1.8, -3]));
  scene.add(box(5.2, 0.12, 0.16, dark, [1.5, 2.5, -3]), box(5.2, 0.85, 0.1, clay, [1.5, 2.98, -3.02]), box(5.2, 0.05, 0.34, dark, [1.5, 0.02, -3]));
  const scroll = tex(400, 1100, (g, w, h, n) => { g.fillStyle = "#59665c"; g.fillRect(0, 0, w, h); g.fillStyle = "#b8974f"; g.fillRect(34, 150, w - 68, 780); g.fillStyle = "#f6f1e2"; g.fillRect(34, 168, w - 68, 744); const s = [...n].length > 2 ? 200 : 236; down(g, n, w / 2, 540 - ([...n].length * s * 1.04) / 2, s, "#171412"); g.fillStyle = "#bd2c1c"; g.fillRect(292, 846, 42, 42); }, "二十四");
  const sc = group(box(0.86, 2.3, 0.02, new THREE.MeshStandardMaterial({ map: scroll, roughness: 0.9 }), [0, 0, 0]), cyl(0.035, 0.035, 1.02, dark, [0, -1.16, 0.02], { r: [0, 0, Math.PI / 2] }));
  sc.position.set(-2.85, 1.72, -3.88); sc.userData.act = "review"; scene.add(sc);
  const pot = mesh(new THREE.LatheGeometry([[0, 0], [0.13, 0], [0.19, 0.14], [0.16, 0.3], [0.07, 0.4], [0.09, 0.45]].map((p) => new THREE.Vector2(...p)), 32), mat("#39505a", { roughness: 0.35 }), [-1.75, 0.16, -3.5]);
  scene.add(pot);
  const rr = rnd(5), br = mat("#3d2a1e");
  for (let i = 0; i < 3; i++) { const c = new THREE.CatmullRomCurve3([V(-1.75, 0.55, -3.5), V(-1.75 + (i - 1) * 0.12, 0.95, -3.45), V(-1.75 + (i - 1.2) * 0.32, 1.45 + i * 0.14, -3.4)]); scene.add(mesh(new THREE.TubeGeometry(c, 12, 0.012, 6), br)); for (let k = 0; k < 9; k++) { const p = c.getPoint(0.3 + rr() * 0.7); scene.add(mesh(new THREE.IcosahedronGeometry(0.035 + rr() * 0.02, 1), mat(k % 3 ? "#d9545f" : "#f6e3e0"), [p.x + rr() * 0.08 - 0.04, p.y, p.z + rr() * 0.08])); } }
  const paper = new THREE.MeshStandardMaterial({ color: "#fff6e0", emissive: "#ffe9c0", emissiveIntensity: 0.55, roughness: 1, side: THREE.DoubleSide, transparent: true, opacity: 0.96 });
  const shoji = () => { const g = group(mesh(new THREE.PlaneGeometry(1.24, 2.36), paper, null, { cast: false })); for (const x of [-0.6, 0.6]) g.add(box(0.05, 2.4, 0.05, dark, [x, 0, 0])); for (const y of [-1.17, 1.17]) g.add(box(1.24, 0.06, 0.05, dark, [0, y, 0])); g.add(box(1.2, 0.42, 0.03, pale, [0, -0.96, 0.01])); for (const x of [-0.3, 0, 0.3]) g.add(box(0.018, 1.95, 0.025, dark, [x, 0.2, 0.01])); for (let i = 0; i < 6; i++) g.add(box(1.2, 0.018, 0.025, dark, [0, -0.6 + i * 0.32, 0.01])); return g; };
  const doors = range(4, (i) => { const d = shoji(); d.position.set(-0.4 + i * 1.24, 1.23, -3 + (i % 3 ? 0.06 : -0.04)); scene.add(d); return d; });
  scene.add(mesh(new THREE.PlaneGeometry(16, 7), new THREE.MeshBasicMaterial({ map: tex(1600, 700, (g, w, h) => { const l = g.createLinearGradient(0, 0, 0, h); l.addColorStop(0, "#b7cfd6"); l.addColorStop(0.6, "#f3e3cd"); g.fillStyle = l; g.fillRect(0, 0, w, h); const r = rnd(4); g.fillStyle = "#7e97a0"; g.beginPath(); g.moveTo(0, 400); for (let x = 0; x <= w; x += 40) g.lineTo(x, 330 + Math.sin(x * 0.006) * 60 + r() * 14); g.lineTo(w, h); g.lineTo(0, h); g.fill(); g.fillStyle = "#f7f7f3"; g.fillRect(0, 500, w, 200); for (let i = 0; i < 15; i++) { const x = 60 + i * 110, y = 480 + r() * 30; g.fillStyle = "#4b3426"; g.fillRect(x - 7, y - 120, 14, 130); for (let k = 0; k < 3; k++) { g.fillStyle = "#3f6048"; g.beginPath(); g.ellipse(x + (k - 1) * 30, y - 90 - k * 42, 62 - k * 8, 24, 0, 0, 7); g.fill(); g.fillStyle = "#fbfbf8"; g.beginPath(); g.ellipse(x + (k - 1) * 30, y - 102 - k * 42, 52 - k * 8, 13, 0, 0, 7); g.fill(); } } }) }), [1, 1.7, -8], { cast: false, receive: false }));
  scene.add(mesh(new RoundedBoxGeometry(2.3, 0.09, 1.3, 3, 0.03), mat("#4a2413", { roughness: 0.3, map: wood("#7c4526", 21) }), [0.55, 0.62, 0.1]));
  for (const [x, z] of [[-0.45, -0.4], [1.55, -0.4], [-0.45, 0.6], [1.55, 0.6]]) scene.add(box(0.09, 0.6, 0.09, dark, [x, 0.3, z]));
  for (const x of [-0.95, 2.1]) scene.add(mesh(new RoundedBoxGeometry(0.9, 0.15, 0.9, 4, 0.07), mat(x < 0 ? "#8c2f2a" : "#2f4a6b"), [x, 0.08, 0.25]));
  const book = group(box(0.62, 0.05, 0.44, mat("#f5efdd"), [0, 0, 0]), box(0.64, 0.012, 0.46, mat("#24466e"), [0, 0.03, 0]), box(0.09, 0.006, 0.34, mat("#f5efdd"), [0.2, 0.039, 0]));
  book.position.set(0, 0.7, 0.15); book.rotation.y = 0.25; book.userData.act = "read"; scene.add(book);
  const fruit = group(mesh(new THREE.CylinderGeometry(0.3, 0.2, 0.08, 32), mat("#6b3a20", { roughness: 0.4 }), [0, 0.03, 0]), ...[[0.13, 0.12, 0.08], [-0.13, 0.12, 0.08], [0.12, 0.12, -0.12], [-0.12, 0.12, -0.12], [0, 0.29, 0]].map((p) => mesh(new THREE.SphereGeometry(0.125, 24, 16), mat("#ee8a22", { roughness: 0.55 }), p)));
  fruit.position.set(1.05, 0.68, 0.05); fruit.userData.act = "learn"; scene.add(fruit);
  scene.add(mesh(new THREE.CylinderGeometry(0.075, 0.06, 0.13, 24), mat("#5f7b6c", { roughness: 0.4 }), [0.55, 0.73, 0.42]));
  const lamp = group(box(0.42, 0.75, 0.42, new THREE.MeshStandardMaterial({ color: "#fff0cf", emissive: "#ffc56e", emissiveIntensity: 0.85 }), [0, 0.5, 0], { cast: false })); for (const x of [-0.22, 0.22]) for (const z of [-0.22, 0.22]) lamp.add(box(0.03, 1, 0.03, dark, [x, 0.5, z])); lamp.position.set(3.3, 0, -1.7); scene.add(lamp);
  const pl = new THREE.PointLight("#ffb765", 5, 6); pl.position.set(3.1, 0.8, -1.4); scene.add(pl);
  let open = 0, to = 0;
  S.on = (t, dt) => { open = near(open, to, dt); doors[1].position.x = 0.84 - open * 1.18; doors[2].position.x = 2.08 + open * 1.18; };
  S.start();
  return { set(s, left) { to = 0.12 + (0.88 * s.done) / 24; scroll.re(left ? kan(left) : "完"); book.rotation.y = s.read ? -0.5 : 0.25; fruit.children.slice(1).forEach((x) => (x.visible = !s.learned)); }, dispose: S.dispose };
};

const torii = (root, { act }) => {
  const S = stage(root, act, { bg: "#4d6b56", fog: ["#4d6b56", 6, 44], fov: 58, cam: [0, 1.5, 0], look: [0, 1.6, -6], hemi: ["#eef5dc", "#6a5a38", 2.3], sun: ["#ffdca0", 2.2, [7, 13, 5], 12], sway: 0.25, tall: { fov: 72, shift: [0, 0.08] } });
  const { scene } = S, red = mat("#e2401c", { roughness: 0.55 }), black = mat("#1c1512");
  const P = (i) => V(Math.sin(i * 0.2) * 1.5, i * 0.17, -i * 1.95);
  const kasagi = new THREE.Shape(); kasagi.moveTo(-2.3, 0.2); kasagi.quadraticCurveTo(0, -0.06, 2.3, 0.2); kasagi.lineTo(2.42, 0.46); kasagi.quadraticCurveTo(0, 0.18, -2.42, 0.46); kasagi.closePath();
  const kg = new THREE.ExtrudeGeometry(kasagi, { depth: 0.34, bevelEnabled: false }).translate(0, 0, -0.17), pg = new THREE.CylinderGeometry(0.15, 0.17, 3.1, 18), bg = new THREE.CylinderGeometry(0.2, 0.21, 0.42, 18);
  const sun = scene.children.find((x) => x.isDirectionalLight); scene.add(sun.target);
  for (let i = 1; i <= 40; i++) {
    const g = group(mesh(pg, red, [-1.45, 1.55, 0]), mesh(pg, red, [1.45, 1.55, 0]), mesh(bg, black, [-1.45, 0.2, 0]), mesh(bg, black, [1.45, 0.2, 0]), box(3.7, 0.2, 0.15, red, [0, 2.62, 0]), mesh(kg, red, [0, 3.0, 0]), mesh(kg, black, [0, 3.16, 0]));
    g.children[6].scale.set(1.03, 0.5, 1.15); g.children[6].position.y = 3.3;
    const p = P(i), q = P(i + 0.5); g.position.copy(p); g.rotation.y = Math.atan2(p.x - q.x, p.z - q.z); if (i < 25 || i > 27) scene.add(g);
    for (let k = 0; k < 2; k++) { const s = P(i - k * 0.5); scene.add(box(2.6, 0.16, 0.94, mat(k ? "#8d8a7c" : "#7c7a6e"), [s.x, s.y - 0.08, s.z], { r: [0, g.rotation.y, 0] })); }
  }
  const r = rnd(12), trunk = mat("#5a4330"), leaf = [mat("#2f5a39"), mat("#3f6b3c"), mat("#244a35")], tg = new THREE.CylinderGeometry(0.2, 0.32, 14, 9), lg = new THREE.IcosahedronGeometry(1, 1);
  for (let i = -3; i < 46; i++) for (const sd of [-1, 1]) for (let k = 0; k < 2; k++) { const p = P(i + r()), x = p.x + sd * (4 + k * 2.6 + r() * 2); scene.add(mesh(tg, trunk, [x, p.y + 6, p.z])); const b = mesh(lg, leaf[(i + k + 9) % 3], [x + r(), p.y + 0.2 + r() * 0.5, p.z + r()]); b.scale.set(0.7 + r() * 0.8, 0.4 + r() * 0.4, 0.8 + r() * 0.7); scene.add(b); }
  for (let i = -2; i < 44; i += 1) { const p = P(i); scene.add(mesh(new THREE.PlaneGeometry(26, 2.1), mat("#3e5230"), [p.x, p.y - 0.17, p.z], { r: [-Math.PI / 2 + 0.085, 0, 0], cast: false })); }
  const plaqueT = tex(200, 280, (g, w, h, n) => { g.fillStyle = "#1c1512"; g.fillRect(0, 0, w, h); g.strokeStyle = "#d9a93c"; g.lineWidth = 10; g.strokeRect(9, 9, w - 18, h - 18); const s = [...n].length > 2 ? 78 : 104; down(g, n, w / 2, h / 2 - ([...n].length * s * 1.04) / 2, s, "#f2c65a"); }, "二十四");
  const plaque = box(0.6, 0.84, 0.08, new THREE.MeshStandardMaterial({ map: plaqueT }), [0, 0, 0]); plaque.userData.act = "review"; scene.add(plaque);
  const e = P(26), shrine = group(box(3.2, 0.5, 2.6, mat("#77756a"), [0, 0.25, 0]), box(2.2, 1.7, 1.7, mat("#ffd58a", { emissive: "#ffb347", emissiveIntensity: 0.9 }), [0, 1.35, 0]), ...[-1.15, -0.4, 0.4, 1.15].map((x) => box(0.13, 1.8, 0.13, red, [x, 1.4, 0.9])), box(3.3, 0.14, 2.7, mat("#33433b"), [0, 2.3, 0]));
  const rf = mesh(new THREE.ConeGeometry(2.5, 1.2, 4), mat("#33433b"), [0, 2.95, 0], { r: [0, Math.PI / 4, 0] }); shrine.add(rf, glow("rgba(255,190,90,.8)", 7, [0, 1.6, 1.4])); shrine.position.copy(e); scene.add(shrine);
  let at = 0, to = 0;
  S.on = (t, dt) => { at = near(at, to, dt, 3.5); const a = P(at - 1.1), b = P(at + 4.2); S.at.set(a.x * 0.8, a.y + 1.5 + Math.sin(at * 6.28) * 0.03, a.z + 1); S.look.set(b.x, b.y + 1.55, b.z); sun.position.set(a.x + 7, a.y + 13, a.z); sun.target.position.set(a.x, a.y, a.z - 8); };
  S.start();
  return { set(s, left) { to = Math.min(s.done, 23.4); plaqueT.re(left ? kan(left) : "完"); const i = Math.min(s.done + 1, 24), p = P(i); plaque.position.set(p.x, p.y + 2.28, p.z + 0.2); }, dispose: S.dispose };
};

const sand = (root, { act }) => {
  const S = stage(root, act, { bg: grad([[0, "#a9bfc4"], [0.5, "#e8dcc3"], [1, "#e8dcc3"]]), fov: 36, cam: [0, 6.4, 11.4], look: [0, -0.1, -0.6], hemi: ["#fff6e4", "#8b8064", 0.95], sun: ["#ffe6c0", 2.7, [-9, 4, 4], 10], sway: 0.7, tall: { cam: [2.5, 10, 13.5], look: [1.8, 0, 0.6], fov: 48 } });
  const { scene } = S, W = 14, H = 8, geo = new THREE.PlaneGeometry(W, H, 500, 290).rotateX(-Math.PI / 2), pos = geo.attributes.position, N = pos.count, full = new Float32Array(N), rough = new Float32Array(N), r = rnd(31);
  const isles = [[-3.6, -0.9, 0.95], [2.1, -1.6, 1.15], [4.6, 1.5, 0.62], [-0.8, 1.9, 0.5]];
  for (let i = 0; i < N; i++) { const x = pos.getX(i), z = pos.getZ(i); let best = 9; for (const [a, b, q] of isles) best = Math.min(best, Math.hypot(x - a, (z - b) * 1.15) - q); full[i] = 0.05 * (best < 1.02 ? Math.cos((best * 6.283) / 0.255) : Math.cos((z * 6.283) / 0.255)); rough[i] = (r() - 0.5) * 0.018; }
  scene.add(mesh(geo, mat("#e6dfcd", { roughness: 1 }), null, { cast: true }));
  const rock = (x, z, s, sy, seed) => { const g = new THREE.IcosahedronGeometry(1, 4), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const v = V(p.getX(i), p.getY(i), p.getZ(i)), n = Math.sin(v.x * 3 + seed) * Math.cos(v.y * 4 - seed) * Math.sin(v.z * 3.4 + seed * 2), k = 1 + n * 0.28 + Math.sin(v.x * 11 + seed) * Math.sin(v.y * 9) * 0.045; p.setXYZ(i, v.x * k * s, Math.max(-0.1, v.y * k * sy + sy * 0.35), v.z * k * s * 0.8); } g.computeVertexNormals(); return mesh(g, mat("#5d5f5b", { roughness: 0.95 }), [x, 0, z]); };
  const moss = mat("#6d8040"), stones = [[-3.75, -1, 0.5, 0.95, 1], [-3.05, -0.75, 0.3, 0.34, 2], [1.75, -1.7, 0.62, 0.72, 3], [2.65, -1.5, 0.33, 1.05, 4], [2.3, -1.05, 0.28, 0.24, 5], [4.6, 1.5, 0.38, 0.36, 6], [-0.8, 1.9, 0.32, 0.42, 7]];
  for (const [a, b, q] of isles) { const m = mesh(new THREE.SphereGeometry(1, 40, 20), moss, [a, -0.03, b]); m.scale.set(q * 0.93, 0.13, q * 0.8); scene.add(m); }
  for (const s of stones) scene.add(rock(...s));
  const edge = mat("#6f6a5e"), clay = mat("#c39a63"), tile = mat("#474b4c");
  scene.add(box(W + 0.7, 0.24, 0.32, edge, [0, 0.03, H / 2 + 0.16]), box(W + 0.7, 0.24, 0.32, edge, [0, 0.03, -H / 2 - 0.16]), box(0.32, 0.24, H, edge, [-W / 2 - 0.16, 0.03, 0]), box(0.32, 0.24, H, edge, [W / 2 + 0.16, 0.03, 0]), box(60, 0.1, 40, mat("#8d8f63"), [0, -0.1, 0]), box(30, 1.9, 0.4, clay, [0, 0.9, -H / 2 - 1.3]), box(30, 0.12, 1, tile, [0, 1.9, -H / 2 - 1.3], { r: [0.0, 0, 0] }));
  for (let x = -14; x < 14; x += 0.42) scene.add(cyl(0.09, 0.09, 1.1, tile, [x, 1.97, -H / 2 - 1.3], { r: [Math.PI / 2, 0, 0], n: 8 }));
  const q = rnd(8); for (let i = 0; i < 26; i++) { const b = mesh(new THREE.IcosahedronGeometry(1, 2), mat(["#c4502c", "#d98a34", "#5d7a42", "#48673c", "#a8392b"][i % 5]), [-13 + i * 1.05, 2.4 + q() * 1.2, -H / 2 - 3 - q() * 2]); b.scale.set(1.2 + q(), 0.9 + q() * 0.8, 1); scene.add(b); }
  scene.add(box(30, 0.14, 1.6, mat("#8a6540", { map: wood("#9b7348", 4) }), [0, 0.12, H / 2 + 1.7]));
  const wd = mat("#c59a5e"), rake = group(box(0.1, 0.12, 1.5, wd, [0, 0.12, 0]), ...range(8, (i) => box(0.05, 0.16, 0.05, wd, [0, 0.04, -0.66 + i * 0.19])), cyl(0.032, 0.032, 3.4, wd, [1.4, 0.98, 0], { r: [0, 0, -Math.PI / 2 + 0.54] }));
  rake.position.z = 2.55; rake.userData.act = "review"; scene.add(rake);
  let at = null, to = W / 2;
  const paint = () => { for (let i = 0; i < N; i++) { const k = Math.min(1, Math.max(0, (at - pos.getX(i)) * -5)); pos.setY(i, full[i] * k + rough[i] * (1 - k)); } pos.needsUpdate = true; geo.computeVertexNormals(); rake.position.x = Math.max(at, -W / 2 + 0.3); };
  S.on = (t, dt) => { if (at === null) { at = to; paint(); } else if (Math.abs(at - to) > 0.02) { at = near(at, to, dt, 4); paint(); } };
  S.start();
  return { set(s) { to = W / 2 - 1.1 - ((W - 0.9) * s.done) / 24; }, dispose: S.dispose };
};

const screen = (root, { act }) => {
  const S = stage(root, act, { bg: "#17110d", fov: 34, cam: [0, 1.75, 8.5], look: [0, 1.12, 0], hemi: ["#fff3dc", "#4a3a28", 1.3], sun: ["#ffd9a0", 2.3, [3, 5, 8], 7], sway: 1.1, tall: { cam: [0, 1.9, 24], look: [0, -0.9, 0], fov: 36 } });
  const { scene } = S, PW = 1.24, PH = 2.9, U = 420, HH = 980, r = rnd(17), leaf = range(6 * 4 * 9, () => [r(), r()]);
  const art = tex(U * 6, HH, (g, w, h, n, read, learned) => {
    for (let i = 0; i < 24; i++) for (let j = 0; j < 9; j++) { const [a, b] = leaf[i * 9 + j]; g.fillStyle = `hsl(${40 + a * 6} ${62 + b * 14}% ${54 + a * 9}%)`; g.fillRect(i * 105, j * 109, 104, 108); }
    const q = rnd(6); g.fillStyle = "#e9dcae"; for (const [x, y, s] of [[60, 830, 1], [620, 900, 1.2], [1500, 880, 1.3], [2200, 850, 1]]) for (let k = 0; k < 5; k++) { g.globalAlpha = 0.55; g.beginPath(); g.ellipse(x + k * 70, y + Math.sin(k * 2) * 26, 130 * s, 34 * s, 0, 0, 7); g.fill(); } g.globalAlpha = 1;
    g.strokeStyle = "#3a2418"; g.lineCap = "round"; g.lineWidth = 58; g.beginPath(); g.moveTo(90, HH); g.bezierCurveTo(200, 760, 30, 620, 240, 470); g.stroke(); g.lineWidth = 34; g.beginPath(); g.moveTo(240, 470); g.bezierCurveTo(420, 380, 520, 420, 800, 300); g.stroke(); g.lineWidth = 24; g.beginPath(); g.moveTo(190, 540); g.bezierCurveTo(120, 380, 220, 300, 160, 180); g.stroke();
    for (const [x, y, s] of [[160, 170, 1.15], [60, 300, 0.9], [330, 330, 1], [470, 420, 0.95], [620, 290, 1.1], [800, 270, 0.95], [330, 180, 0.8]]) { g.fillStyle = "#23492f"; for (let k = 0; k < 5; k++) { g.beginPath(); g.ellipse(x + (k - 2) * 44 * s, y + Math.abs(k - 2) * 13 * s, 62 * s, 38 * s, 0, 0, 7); g.fill(); } g.strokeStyle = "#5f8b57"; g.lineWidth = 3; for (let k = 0; k < 24; k++) { const a = Math.PI + q() * Math.PI, X = x + (q() - 0.5) * 210 * s, Y = y + 16; g.beginPath(); g.moveTo(X, Y); g.lineTo(X + Math.cos(a) * 26, Y + Math.sin(a) * 26); g.stroke(); } }
    g.fillStyle = "#c5301d"; g.beginPath(); g.arc(1050, 250, 92, 0, 7); g.fill();
    const crane = (x, y, s, f) => { g.save(); g.translate(x, y); g.scale(s * f, s); g.fillStyle = "#faf7ee"; g.beginPath(); g.moveTo(-10, 0); g.quadraticCurveTo(-90, -120, -190, -150); g.quadraticCurveTo(-120, -40, -30, 26); g.quadraticCurveTo(10, 40, 60, 14); g.quadraticCurveTo(120, -90, 210, -100); g.quadraticCurveTo(140, 0, 46, 34); g.quadraticCurveTo(0, 56, -40, 30); g.fill(); g.strokeStyle = "#1b1613"; g.lineWidth = 16; g.beginPath(); g.moveTo(-190, -150); g.lineTo(-120, -70); g.moveTo(210, -100); g.lineTo(140, -28); g.stroke(); g.lineWidth = 11; g.beginPath(); g.moveTo(50, 20); g.quadraticCurveTo(110, 40, 150, -4); g.stroke(); g.fillStyle = "#c5301d"; g.beginPath(); g.arc(152, -10, 10, 0, 7); g.fill(); g.lineWidth = 5; g.beginPath(); g.moveTo(158, -8); g.lineTo(192, 2); g.moveTo(-30, 34); g.lineTo(-120, 84); g.moveTo(-22, 38); g.lineTo(-104, 98); g.stroke(); g.restore(); };
    crane(640, 580, 0.85, 1); crane(560, 780, 0.55, 1);
    const ink = "#1b1613"; down(g, "今日", U * 5.72, 70, 150, ink); down(g, "復習", U * 5.28, 420, 96, "#8d2115"); down(g, n, U * 4.5, 490 - [...n].length * 128, 246, ink); g.fillStyle = "#c5301d"; g.fillRect(U * 4.78, 850, 52, 52);
    g.globalAlpha = read ? 0.35 : 1; down(g, "読み物", U * 3.66, 90, 112, ink); down(g, "第三回", U * 3.26, 130, 66, "#8d2115"); g.globalAlpha = learned ? 0.35 : 1; ["たい", "まえに", "てから", "つもり", "ほうがいい"].forEach((p, i) => down(g, p, U * 2.84 - i * 75, 480, 62, ink)); g.globalAlpha = 1;
    for (let i = 0; i < 6; i++) { g.strokeStyle = "#2a1712"; g.lineWidth = 16; g.strokeRect(i * U + 8, 8, U - 16, h - 16); g.strokeStyle = "#a5281c"; g.lineWidth = 7; g.strokeRect(i * U + 21, 21, U - 42, h - 42); }
  }, "二十四", false, false);
  const front = new THREE.MeshStandardMaterial({ map: art, roughness: 0.5, metalness: 0.12 }), side = mat("#1d100b");
  const make = () => range(6, (i) => { const g = new THREE.BoxGeometry(PW, PH, 0.05), uv = g.attributes.uv; for (let k = 16; k < 20; k++) uv.setX(k, (i + uv.getX(k)) / 6); const m = mesh(g, [side, side, side, side, front, side]); m.userData.act = i > 3 ? "review" : i === 3 ? "read" : i === 2 ? "learn" : undefined; return m; });
  const a = make(), b = make(), up = group(...a), mir = group(...b); up.position.y = PH / 2 + 0.02; mir.position.y = -PH / 2 - 0.02; mir.scale.y = -1; b.forEach((m) => { m.castShadow = m.receiveShadow = false; }); scene.add(up, mir);
  scene.add(mesh(new THREE.PlaneGeometry(60, 40), new THREE.MeshStandardMaterial({ color: "#1a0f0a", transparent: true, opacity: 0.86, roughness: 0.4 }), [0, 0, 0], { r: [-Math.PI / 2, 0, 0], cast: false }));
  for (const x of [-4.9, 4.9]) { scene.add(cyl(0.05, 0.22, 1.5, mat("#2c1710"), [x, 0.75, 1]), mesh(new THREE.CylinderGeometry(0.22, 0.17, 0.5, 20), new THREE.MeshStandardMaterial({ color: "#fff1cf", emissive: "#ffb555", emissiveIntensity: 1 }), [x, 1.75, 1], { cast: false }), glow("rgba(255,170,70,.5)", 3, [x, 1.75, 1.1])); const l = new THREE.PointLight("#ffc98a", 8, 9); l.position.set(x * 0.95, 1.8, 1.6); scene.add(l); }
  let bend = 0.8, to = 0.6;
  S.on = (t, dt) => { bend = near(bend, to, dt, 3); const w = PW * Math.cos(bend); for (const list of [a, b]) list.forEach((m, i) => { m.position.set((i - 2.5) * w, 0, 0); m.rotation.y = (i % 2 ? 1 : -1) * bend; }); };
  S.start();
  return { set(s, left) { to = 0.62 - (0.5 * s.done) / 24; art.re(left ? kan(left) : "完", s.read, s.learned); }, dispose: S.dispose };
};

const lanterns = (root, { act }) => {
  const S = stage(root, act, { bg: grad([[0, "#0a1030"], [0.55, "#2a2350"], [0.8, "#6b3550"], [1, "#2a1520"]]), fov: 36, cam: [0, 2.4, 13], look: [0, 2.35, 0], hemi: ["#8f95d6", "#3a2030", 0.5], sway: 1, tall: { cam: [0, 4, 21], look: [0, 2.6, 0], fov: 38 } });
  const { scene } = S, IRO = [..."いろはにほへとちりぬるをわかよたれそつねならむう"], wd = mat("#5a2f1c", { map: wood("#7c4427") });
  const pts = range(25, (i) => { const y = (i / 24) * 1.2 - 0.6, R = 0.5 * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(y) / 0.72, 2.6)), 0.5); return new THREE.Vector2(R * (1 + (i % 2 ? 0.025 : -0.01)), y); });
  const body = new THREE.LatheGeometry(pts, 40).rotateY(Math.PI), cap = new THREE.CylinderGeometry(0.27, 0.27, 0.1, 28);
  const all = IRO.map((ch) => {
    const map = tex(1024, 384, (g, w, h) => { g.fillStyle = "#fdf0d2"; g.fillRect(0, 0, w, h); g.fillStyle = "#cf2c1a"; g.fillRect(0, 0, w, 58); g.fillRect(0, h - 58, w, 58); for (const x of [w * 0.5, 0, w]) { g.font = `210px "Yuji Syuku"`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "#191210"; g.fillText(ch, x, h / 2); } g.fillStyle = "rgba(90,40,10,.2)"; for (let y = 0; y < h; y += 16) g.fillRect(0, y, w, 2.5); });
    const m = new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: "#ffcf8a", emissiveIntensity: 0, roughness: 0.9 }), halo = glow("rgba(255,150,50,.75)", 2.9, [0, 0, -0.35], 0), k = mat("#15100e");
    const g = group(mesh(body, m, null, { cast: false }), mesh(cap, k, [0, 0.62, 0]), mesh(cap, k, [0, -0.62, 0]), box(0.03, 0.35, 0.03, k, [0, 0.82, 0]), halo);
    g.userData.act = "review"; scene.add(g);
    return { g, m, halo, v: 0, to: 0 };
  });
  const frame = new THREE.Group(); scene.add(frame);
  S.fit = (tall) => {
    const C = tall ? 4 : 8, R = 24 / C, sx = 1.32, sy = 1.62, top = tall ? 8.1 : 4.6; frame.clear();
    all.forEach((l, i) => l.g.position.set((C / 2 - 0.5 - ((i / R) | 0)) * sx, top - (i % R) * sy, 0));
    for (let j = 0; j < R; j++) frame.add(box(C * sx + 0.8, 0.11, 0.13, wd, [0, top + 0.98 - j * sy, -0.05]));
    for (const x of [-1, 1]) frame.add(box(0.2, top + 2.6, 0.2, wd, [x * (C * sx * 0.5 + 0.28), top / 2 + 0.1, -0.05]));
    const roof = new THREE.Shape(); const w = C * sx * 0.5 + 1; roof.moveTo(-w, 0); roof.quadraticCurveTo(0, 0.55, w, 0); roof.lineTo(w + 0.1, 0.24); roof.quadraticCurveTo(0, 1.05, -w - 0.1, 0.24); frame.add(mesh(new THREE.ExtrudeGeometry(roof, { depth: 1.1, bevelEnabled: false }), mat("#2b2f3c"), [0, top + 1.2, -0.6]));
  };
  scene.add(mesh(new THREE.PlaneGeometry(80, 40), mat("#3a2b38"), [0, -1.1, 0], { r: [-Math.PI / 2, 0, 0], cast: false }));
  const sil = mat("#120d1c"); for (const x of [-11, -8.4, 8.6, 11.4]) scene.add(box(2.2, 3.2, 1, sil, [x, 0.5, -4]), mesh(new THREE.ConeGeometry(2.1, 1.1, 4), sil, [x, 2.6, -4], { r: [0, Math.PI / 4, 0] }));
  const warm = [-3.5, 0, 3.5].map((x) => { const l = new THREE.PointLight("#ff9a45", 0, 14); l.position.set(x, 1.5, 2.6); scene.add(l); return l; });
  S.on = (t, dt) => all.forEach((l, i) => { l.v = near(l.v, l.to, dt, 4); l.m.emissiveIntensity = l.v * (0.9 + Math.sin(t * 7 + i * 2) * 0.03); l.halo.material.opacity = l.v * 0.8; l.g.rotation.z = Math.sin(t * 0.9 + i * 0.7) * 0.03; });
  S.start();
  return { set(s) { all.forEach((l, i) => (l.to = i < s.done ? 1 : 0)); warm.forEach((l) => (l.intensity = s.done * 0.7)); }, dispose: S.dispose };
};

const cranes = (root, { act }) => {
  const S = stage(root, act, { bg: grad([[0, "#cfe0dd"], [1, "#f2ead9"]]), fov: 34, cam: [0, 0.2, 13], look: [0, 0, 0], hemi: ["#ffffff", "#c9b9a0", 1.6], sun: ["#fff0d8", 2.2, [-4, 7, 7], 7], sway: 1.3, tall: { cam: [0, 0.6, 16], look: [0, -1.1, 0], fov: 36 }, shift: [-0.16, 0] });
  const { scene } = S, tri = [];
  const f = (...p) => p.forEach((v) => tri.push(...v));
  const T = [0, 0.17, 0], B = [0, -0.22, 0], F = [0, -0.02, 0.3], K = [0, -0.02, -0.3], L = [-0.12, -0.02, 0], R = [0.12, -0.02, 0];
  f(T, F, R, T, R, K, T, L, F, T, K, L, B, R, F, B, K, R, B, F, L, B, L, K);
  for (const s of [-1, 1]) { const tip = [s * 1.02, 0.5, -0.05], mid = [s * 0.5, 0.33, 0.02]; f([0, 0.04, 0.23], tip, mid, [0, 0.04, 0.23], mid, [0, 0.1, 0], [0, 0.1, 0], mid, [0, 0.04, -0.23], [0, 0.04, -0.23], mid, tip); f([s * 0.055, -0.05, 0.2], [0, 0.62, 0.78], [0, 0.02, 0.32], [s * 0.055, -0.05, 0.2], [0, -0.17, 0.22], [0, 0.62, 0.78], [s * 0.055, -0.05, -0.2], [0, 0.66, -0.86], [0, 0.02, -0.32], [s * 0.055, -0.05, -0.2], [0, -0.17, -0.22], [0, 0.66, -0.86], [0, 0.62, 0.78], [s * 0.035, 0.55, 0.74], [0, 0.44, 1.02]); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute(tri, 3)); geo.computeVertexNormals();
  const cols = ["#cf3a2c", "#e98a2b", "#f0c23f", "#5f9a5a", "#2f7f8f", "#2f4f94", "#7a4a90", "#d8668a"], sheet = new THREE.PlaneGeometry(0.72, 0.72);
  const mats = cols.map((c, i) => new THREE.MeshStandardMaterial({ map: tex(256, 256, (g) => { g.fillStyle = c; g.fillRect(0, 0, 256, 256); g.strokeStyle = "rgba(255,246,220,.75)"; g.lineWidth = 4; for (let a = 0; a < 5; a++) for (let b = 0; b < 5; b++) { const x = a * 64, y = b * 64; g.beginPath(); if (i % 3 === 0) { for (const q of [30, 20, 10]) { g.moveTo(x + q, y + 32); g.arc(x, y + 32, q, 0, Math.PI, true); } } else if (i % 3 === 1) { g.moveTo(x, y); g.lineTo(x + 32, y + 32); g.lineTo(x + 64, y); g.moveTo(x + 32, y + 32); g.lineTo(x + 32, y + 64); } else { g.arc(x + 32, y + 32, 9, 0, 7); } g.stroke(); } }), side: THREE.DoubleSide, roughness: 0.95 }));
  const cm = cols.map((c) => new THREE.MeshStandardMaterial({ color: c, side: THREE.DoubleSide, flatShading: true, roughness: 0.9 })), thread = mat("#8d8577");
  const strings = range(6, (k) => { const g = group(cyl(0.008, 0.008, 9, thread, [0, -1.1, 0], { n: 5 })); scene.add(g); return g; });
  const all = range(24, (i) => { const g = new THREE.Group(), c = mesh(geo, cm[(i * 3) % 8]), p = mesh(sheet, mats[(i * 3) % 8], null, { r: [0, 0, Math.PI / 4] }); g.add(c, p); g.userData.act = "review"; strings[i % 6].add(g); g.position.y = 2.05 - ((i / 6) | 0) * 1.32 + (i % 2) * 0.42; g.rotation.y = 0.7 + i * 1.3; return { g, c, p, v: 0, to: 0 }; });
  const bar = cyl(0.05, 0.05, 1, mat("#a47a4a", { map: wood("#b98f5e") }), [0, 3.15, 0], { r: [0, 0, Math.PI / 2] }); scene.add(bar);
  scene.add(mesh(new THREE.PlaneGeometry(60, 40), mat("#efe7d8"), [0, 0, -3.2], { cast: false }));
  S.fit = (tall) => { const w = tall ? 0.82 : 1.4; strings.forEach((s, k) => s.position.set((k - 2.5) * w, 0, (k % 2) * 0.7 - 0.2)); all.forEach((x) => x.g.scale.setScalar(tall ? 0.62 : 0.92)); bar.scale.y = w * 6; };
  S.on = (t, dt) => { strings.forEach((s, k) => { s.rotation.z = Math.sin(t * 0.6 + k) * 0.012; }); all.forEach((x, i) => { x.v = near(x.v, x.to, dt, 5); x.c.visible = x.v > 0.02; x.c.scale.set(x.v, x.v, x.v); x.p.visible = x.v < 0.98; x.p.scale.setScalar(Math.max(0.001, 1 - x.v)); x.p.rotation.z = Math.PI / 4 + x.v * 3; x.g.rotation.y += dt * (still ? 0 : 0.12 + (i % 3) * 0.05); }); };
  S.start();
  return { set: (s) => all.forEach((x, i) => (x.to = i < s.done ? 1 : 0)), dispose: S.dispose };
};

const theatre = (root, { act }) => {
  const S = stage(root, act, { bg: "#c9beaa", fov: 33, cam: [0, 0.5, 13], look: [0, 0.05, 0], hemi: ["#fffaf0", "#a89a82", 1.35], sun: ["#fff3da", 2.1, [-5, 7, 9], 8], sway: 2.1, tall: { cam: [0, 0.4, 21], look: [0, -1.4, 0], fov: 38 } });
  const { scene } = S, cut = (pts, color, z, o = {}) => { const s = pts instanceof THREE.Shape ? pts : new THREE.Shape(pts.map((p) => new THREE.Vector2(...p))); return mesh(new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: false, curveSegments: 24 }), mat(color, { roughness: 1 }), [o.x ?? 0, o.y ?? 0, z]); };
  const W = 4.6; scene.add(box(9.4, 5.6, 0.1, mat("#e9dcbc"), [0, 0, -2.6]));
  scene.add(cut(new THREE.Shape().absarc(0, 0, 0.72, 0, Math.PI * 2), "#cf3a24", -2.35, { x: 2.7, y: 1.55 }));
  for (const [x, y, w, z] of [[-2.2, 2, 3.2, -2.2], [0.9, 1.35, 2.6, -2.05], [3.2, 0.7, 2.2, -1.9]]) { const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.quadraticCurveTo(-w / 4, 0.2, 0, 0.1); s.quadraticCurveTo(w / 4, 0.26, w / 2, 0.02); s.quadraticCurveTo(0, -0.1, -w / 2, 0); scene.add(cut(s, "#faf4e4", z, { x, y })); }
  const fj = new THREE.Shape(); fj.moveTo(-3.4, -1.6); fj.quadraticCurveTo(-1, -0.7, -0.42, 0.72); fj.lineTo(-0.2, 0.62); fj.lineTo(0, 0.74); fj.lineTo(0.2, 0.6); fj.lineTo(0.42, 0.72); fj.quadraticCurveTo(1, -0.7, 3.4, -1.6); scene.add(cut(fj, "#5a7d95", -1.75, { x: 1.15 }));
  scene.add(cut([[-0.42, 0.72], [-0.2, 0.62], [0, 0.74], [0.2, 0.6], [0.42, 0.72], [0.66, 0.2], [0.42, 0.02], [0.3, 0.24], [0.12, -0.12], [-0.04, 0.2], [-0.2, -0.06], [-0.36, 0.22], [-0.52, -0.02], [-0.66, 0.2]], "#fbf8ef", -1.66, { x: 1.15 }));
  const wave = (amp, len, ph, y, color, z) => { const s = new THREE.Shape(); s.moveTo(-6, -3); for (let x = -6; x <= 6; x += 0.08) { const k = (((x + ph) / len) % 1 + 1) % 1; s.lineTo(x, y + amp * Math.pow(Math.sin(k * Math.PI), 1.6) + amp * 0.35 * Math.max(0, k - 0.6)); } s.lineTo(6, -3); return cut(s, color, z); };
  const seas = [wave(0.42, 2.3, 0.3, -1.25, "#8fb3bf", -1.3), wave(0.5, 2.9, 1.2, -1.55, "#5c8fa8", -0.85)];
  scene.add(...seas);
  const big = (k, color, z) => { const s = new THREE.Shape(); s.moveTo(-6, -3); s.lineTo(-6, 0.5 * k); s.bezierCurveTo(-4.6, 1.2 * k, -4, 2.5 * k, -2.5, 2.55 * k); s.bezierCurveTo(-1.4, 2.55 * k, -0.7, 1.95 * k, -0.55, 1.15 * k); s.bezierCurveTo(-1, 1.65 * k, -1.75, 1.6 * k, -2.05, 1.0 * k); s.bezierCurveTo(-2.4, 0.2 * k, -1.6, -1.1, 0.6, -1.75); s.lineTo(0.8, -3); return cut(s, color, z); };
  const hero = group(big(1, "#1f4a78", -0.4)), stripes = [[0.86, "#e7efe9", -0.33, -0.5], [0.8, "#2f6595", -0.26, -0.62], [0.64, "#e7efe9", -0.19, -1.0], [0.58, "#1f4a78", -0.12, -1.12]];
  for (const [k, c, z, x] of stripes) { const m = big(k, c, z); m.position.x = x; hero.add(m); }
  const q = rnd(9), foam = "#fbf8ef", fz = -0.02;
  const claw = (x, y, s, a) => { const h = new THREE.Shape(); h.moveTo(0, 0.12); h.bezierCurveTo(0.2, 0.16, 0.36, 0.02, 0.32, -0.2); h.bezierCurveTo(0.24, -0.04, 0.12, -0.04, 0, -0.1); const m = cut(h, foam, fz + q() * 0.05); m.scale.set(s, s, 1); m.position.x = x; m.position.y = y; m.rotation.z = a; return m; };
  const crest = new THREE.CubicBezierCurve(new THREE.Vector2(-4.3, 1.75), new THREE.Vector2(-3.6, 2.75), new THREE.Vector2(-1.1, 2.95), new THREE.Vector2(-0.62, 1.25));
  for (let i = 0; i < 34; i++) { const t = i / 33, p = crest.getPoint(t); hero.add(cut(new THREE.Shape().absarc(0, 0, 0.13 + q() * 0.13, 0, Math.PI * 2), foam, fz + q() * 0.06, { x: p.x + q() * 0.1, y: p.y - 0.06 - q() * 0.12 })); if (t > 0.3) hero.add(claw(p.x + 0.05, p.y - 0.1, 0.75 + q() * 0.7, 0.5 - t * 1.4)); }
  for (let i = 0; i < 26; i++) hero.add(cut(new THREE.Shape().absarc(0, 0, 0.025 + q() * 0.035, 0, Math.PI * 2), foam, 0.05 + q() * 0.4, { x: -0.7 + q() * 1.7, y: 0.6 + q() * 2 }));
  scene.add(hero);
  const hull = new THREE.Shape(); hull.moveTo(-1.05, 0.3); hull.quadraticCurveTo(-0.7, -0.12, 0, -0.14); hull.quadraticCurveTo(0.75, -0.12, 1.25, 0.42); hull.quadraticCurveTo(0.6, 0.12, 0, 0.12); hull.quadraticCurveTo(-0.6, 0.12, -1.05, 0.3);
  const boat = group(cut(hull, "#d9b06a", 0.02), ...range(5, (i) => cut(new THREE.Shape().absarc(0, 0.13, 0.12, 0, Math.PI * 2), i === 2 ? "#cf3a24" : "#24344e", -0.02, { x: -0.55 + i * 0.28, y: 0.12 })), ...range(5, (i) => cut(new THREE.Shape().absarc(0, 0, 0.075, 0, Math.PI * 2), "#efd2aa", 0, { x: -0.52 + i * 0.28, y: 0.36 })));
  boat.userData.act = "review"; scene.add(boat);
  const fore = [wave(0.55, 3.4, 2.1, -2.05, "#2f6595", 0.75), wave(0.4, 2.2, 0.4, -2.35, "#17395e", 1.15)]; scene.add(...fore);
  const fr = mat("#7f2318", { roughness: 0.7 }), gd = mat("#d3a545", { roughness: 0.5 });
  const nc = { cast: false }; scene.add(box(10.4, 0.6, 4.4, fr, [0, -3, -0.5], nc), box(10.4, 0.42, 4.2, fr, [0, 2.9, -0.6], nc), box(0.42, 6, 4.2, fr, [-4.95, 0, -0.6], nc), box(0.42, 6, 4.2, fr, [4.95, 0, -0.6], nc), box(10.4, 0.07, 0.08, gd, [0, 2.68, 1.52]), box(10.4, 0.07, 0.08, gd, [0, -2.68, 1.72]));
  const cur = new THREE.Shape(); cur.moveTo(-W - 0.2, 0.5); cur.lineTo(-W - 0.2, 0); for (let i = 0; i < 8; i++) { const x = -W - 0.2 + (i * (W * 2 + 0.4)) / 8, w = (W * 2 + 0.4) / 8; cur.quadraticCurveTo(x + w / 2, -0.42, x + w, 0); } cur.lineTo(W + 0.2, 0.5); const drape = cut(cur, "#24344e", 1.3, { y: 2.45 }); drape.castShadow = false; scene.add(drape);
  scene.add(mesh(new THREE.PlaneGeometry(60, 30), mat("#b5a78e"), [0, -3.3, 0], { r: [-Math.PI / 2, 0, 0], cast: false }));
  let x = 3.6, to = 3.6;
  S.on = (t, dt) => { x = near(x, to, dt, 3); boat.position.set(x, -1.42 + Math.sin(t * 1.3) * 0.09, 0.42); boat.rotation.z = Math.sin(t * 1.3 + 1) * 0.07; hero.position.y = Math.sin(t * 0.7) * 0.06; hero.position.x = Math.sin(t * 0.5) * 0.08; seas.forEach((s, i) => (s.position.x = Math.sin(t * 0.5 + i * 2) * 0.2)); fore.forEach((s, i) => (s.position.x = Math.sin(t * 0.6 + i * 2 + 1) * 0.28)); };
  S.start();
  return { set(s) { to = 3.5 - (7 * s.done) / 24; }, dispose: S.dispose };
};

const daruma = (root, { act }) => {
  const S = stage(root, act, { bg: "#d9a441", fov: 32, cam: [0, 1.75, 8.6], look: [0, 1.15, 0], hemi: ["#fff6e0", "#a06a2c", 1.5], sun: ["#fff0d2", 2.3, [-4, 7, 7], 6], sway: 1.2, shift: [-0.13, 0], tall: { cam: [0, 2, 12.5], look: [0, 0.6, 0], fov: 36, shift: [0, 0] } });
  const { scene } = S, face = (g, w, h, left, right) => {
    g.fillStyle = "#c9281a"; g.fillRect(0, 0, w, h);
    const X = w * 0.25, Y = h * 0.4, k = w / 2048; g.save(); g.translate(X, Y); g.scale(k, k); g.lineCap = "round";
    g.strokeStyle = "#e2b24a"; g.lineWidth = 11; for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(s * (300 + i * 40), -130 + i * 20); g.quadraticCurveTo(s * (390 + i * 40), 90, s * (250 + i * 48), 330); g.stroke(); }
    g.fillStyle = "#7d130c"; g.beginPath(); g.ellipse(0, 0, 268, 192, 0, 0, 7); g.fill(); g.fillStyle = "#f6e3c4"; g.beginPath(); g.ellipse(0, 4, 246, 172, 0, 0, 7); g.fill(); g.fillStyle = "#eab79a"; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(s * 172, 80, 48, 36, 0, 0, 7); g.fill(); }
    for (const [s, v] of [[-1, left], [1, right]]) { g.fillStyle = "#fffdf6"; g.strokeStyle = "#181210"; g.lineWidth = 9; g.beginPath(); g.arc(s * 102, -4, 66, 0, 7); g.fill(); g.stroke(); if (v > 0) { g.fillStyle = "#181210"; g.beginPath(); g.arc(s * 102, -2, 44 * v, 0, 7); g.fill(); } }
    g.strokeStyle = "#181210"; for (const s of [-1, 1]) for (let i = 0; i < 9; i++) { g.lineWidth = 15 - i; g.beginPath(); g.moveTo(s * (26 + i * 5), -76 - i * 3); g.quadraticCurveTo(s * (110 + i * 8), -150 - i * 4, s * (214 + i * 3), -84 + i * 11); g.stroke(); }
    g.lineWidth = 8; g.beginPath(); g.moveTo(-22, 66); g.quadraticCurveTo(0, 84, 22, 66); g.stroke(); g.lineWidth = 12; g.beginPath(); g.moveTo(-56, 126); g.quadraticCurveTo(0, 104, 56, 126); g.stroke();
    for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { g.lineWidth = 11 - i; g.beginPath(); g.moveTo(s * (40 + i * 4), 96 + i * 5); g.quadraticCurveTo(s * 140, 92 + i * 17, s * (208 - i * 9), 128 + i * 9); g.stroke(); }
    down(g, "文", 0, 206, 150, "#f0c765"); for (const s of [-1, 1]) down(g, s > 0 ? "合" : "格", s * 215, 226, 92, "#f0c765"); g.restore();
  };
  const geo = new THREE.SphereGeometry(1, 72, 52), p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) { let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const wide = 1.06 - 0.1 * Math.max(0, y) + 0.05 * Math.max(0, -y); x *= wide; z *= wide * (1 - 0.09 * Math.exp(-((x * x) / 0.16 + (y - 0.3) ** 2 / 0.09)) * (z > 0 ? 1 : 0)); y = Math.max(y * 1.08, -0.86); p.setXYZ(i, x, y, z); }
  geo.computeVertexNormals();
  const skin = tex(2048, 1024, face, 1, 0), M = (t) => new THREE.MeshStandardMaterial({ map: t, roughness: 0.72 });
  const hero = mesh(geo, M(skin), [-0.2, 1.38, 0]); hero.scale.setScalar(1.35); hero.userData.act = "review"; scene.add(hero);
  const blank = tex(1024, 512, face, 0, 0); ["N4", "N3", "N2", "N1"].forEach((n, i) => { const s = 0.36 - i * 0.02, m = mesh(geo, M(blank), [1.75 + i * 0.68, s * 0.86, -1.1 - i * 0.12]); m.scale.setScalar(s); m.rotation.y = -0.25; scene.add(m); });
  scene.add(mesh(new RoundedBoxGeometry(3.3, 0.32, 3, 6, 0.15), mat("#5b2a6e"), [0, 0.08, 0]), box(60, 0.4, 30, mat("#b98f5e", { map: wood("#c79a5e", 14) }), [0, -0.24, -6]));
  for (const [x, z] of [[-1.6, 1.45], [1.6, 1.45]]) scene.add(mesh(new THREE.ConeGeometry(0.09, 0.36, 12), mat("#e2b24a"), [x, 0.08, z], { r: [1.4, 0, x > 0 ? -0.6 : 0.6] }));
  scene.add(mesh(new THREE.PlaneGeometry(60, 30), mat("#d9a441"), [0, 8, -12], { cast: false }));
  let v = 0, to = 0, drawn = -1, hop = 0;
  S.on = (t, dt) => { v = near(v, to, dt, 5); if (Math.abs(v - drawn) > 0.008) { drawn = v; skin.re(1, v); } hop = Math.max(0, hop - dt * 1.6); hero.rotation.z = Math.sin(hop * 14) * hop * 0.16 + Math.sin(t * 0.8) * 0.012; };
  S.start();
  return { set(s) { const n = s.done / 24; if (n > to) hop = n === 1 ? 1.2 : 0.55; to = n; }, dispose: S.dispose };
};

const ROUNDS = [["雨がふって", "から、うちにいます。", "いる", "It's raining, so I'm staying in."], ["日本へ行き", "です。", "たい", "I want to go to Japan."], ["家から駅", "歩きます。", "まで", "I walk from home to the station."], ["ここに名前を書いて", "。", "ください", "Please write your name here."], ["犬", "猫のほうが好きです。", "より", "I like cats more than dogs."], ["音楽を聞き", "勉強します。", "ながら", "I study while listening to music."]];
const karuta = (root, { act }) => {
  const S = stage(root, act, { bg: "#6c6a3c", fov: 36, cam: [0, 6.9, 5.6], look: [0, 0, 0.35], hemi: ["#fff8e6", "#7a7040", 1.35], sun: ["#ffecc8", 2.3, [-6, 8, 2], 8], sway: 0.6, shift: [-0.13, 0], tall: { cam: [0, 12.5, 7.2], look: [0, 0, 0.7], fov: 40, shift: [0, 0] } });
  const { scene } = S, tt = tatamiTex();
  for (let i = -3; i < 3; i++) for (let j = -2; j < 3; j++) scene.add(mesh(new THREE.PlaneGeometry(6, 3), mat("#fff", { map: tt }), [i * 6 + 3 + (j % 2 ? 3 : 0), 0, j * 3], { r: [-Math.PI / 2, 0, 0], cast: false }));
  const words = ["いる", "より", "まで", "たい", "ください", "ながら"], say = root.querySelector(".ka-y p"), en = root.querySelector(".ka-y span"), note = root.querySelector(".sb"), cg = new RoundedBoxGeometry(1.16, 0.07, 1.62, 3, 0.03);
  let round = 0, free = true;
  const cards = words.map((w) => {
    const t = tex(464, 648, (g, W, H) => { g.fillStyle = "#2f6b4c"; g.fillRect(0, 0, W, H); g.fillStyle = "#f8f1de"; g.fillRect(24, 24, W - 48, H - 48); const n = [...w].length, s = n === 2 ? 220 : n === 3 ? 176 : 136; down(g, w, W / 2, H / 2 - (n * s * 1.04) / 2, s, "#1a1714", `"Klee One"`); });
    const g = group(mesh(cg, mat("#2f6b4c")), mesh(new THREE.PlaneGeometry(1.14, 1.6), new THREE.MeshStandardMaterial({ map: t, roughness: 0.8 }), [0, 0.037, 0], { r: [-Math.PI / 2, 0, 0], cast: false }));
    const c = { g, w, home: V(0, 0.05, 0), rot: 0, fly: 0, shake: 0 };
    g.userData.pick = () => { if (!free) return; if (w === ROUNDS[round % 6][2]) { free = false; c.fly = 0.001; note.textContent = "Taken. That one fits."; const d = root.querySelector(".ka-y"); d.dataset.right = true; say.querySelector("u").textContent = w; setTimeout(() => { act("review"); free = true; c.fly = 0; delete d.dataset.right; note.textContent = "Tap the card that fits."; }, 1100); } else { c.shake = 1; note.textContent = `Not ${w}. Try another card.`; } };
    scene.add(g);
    return c;
  });
  S.fit = (tall) => { const q = rnd(41), C = tall ? 2 : 3; cards.forEach((c, i) => { c.home.set(((i % C) - (C - 1) / 2) * (tall ? 1.6 : 1.62) + (q() - 0.5) * 0.14, 0.05, (((i / C) | 0) - (6 / C - 1) / 2) * 1.98 + (q() - 0.5) * 0.12 + (tall ? 1.15 : 0)); c.rot = (q() - 0.5) * 0.2; }); };
  S.on = (t, dt) => cards.forEach((c) => { if (c.fly) c.fly += dt; c.shake = Math.max(0, c.shake - dt * 2.4); const f = c.fly; c.g.position.set(c.home.x + f * 9 + Math.sin(c.shake * 26) * c.shake * 0.07, c.home.y + Math.sin(Math.min(f * 2.4, Math.PI)) * 1.3, c.home.z - f * 4); c.g.rotation.set(0, c.rot + f * 7, f * 3); });
  S.start();
  return { set(s, left) { round = s.done; const [a, b, , e] = ROUNDS[round % 6]; say.innerHTML = left ? `${a}<u></u>${b}` : "今日はおしまい。"; en.textContent = left ? e : "That's all for today."; free = left > 0; }, dispose: S.dispose };
};

const vending = (root, { act }) => {
  const S = stage(root, act, { bg: "#0b1220", fog: ["#0b1220", 12, 34], fov: 32, cam: [1.4, 2.1, 10.4], look: [0, 1.95, 0], hemi: ["#5a77b0", "#1a1c2c", 0.7], sun: ["#8fb0ff", 0.55, [-6, 9, 6], 8], sway: 1.2, shift: [0.16, 0], tall: { cam: [1.2, 2.2, 13.5], look: [0, 1.35, 0], fov: 36, shift: [0, 0] } });
  const { scene } = S, white = mat("#e9eef0", { roughness: 0.35 }), red = mat("#d4291d", { roughness: 0.35 }), black = mat("#10151c", { roughness: 0.4 }), cols = ["#d4291d", "#2b6fb5", "#e7b52c", "#3d8d55", "#7a3f9a", "#e46f2c", "#f0ede2", "#1f2f4d"], cg = new THREE.CylinderGeometry(0.105, 0.105, 0.42, 20), lid = new THREE.CylinderGeometry(0.085, 0.1, 0.03, 20), silver = mat("#c8ced2", { metalness: 0.6, roughness: 0.3 });
  const build = (mirror) => {
    const g = group(mesh(new RoundedBoxGeometry(3, 4.5, 1.1, 5, 0.09), red, [0, 2.3, 0]), box(2.74, 2.72, 0.06, white, [0, 3, 0.54]), box(2.56, 2.36, 0.08, new THREE.MeshBasicMaterial({ color: "#eaf6ff" }), [0, 3.06, 0.56], { cast: false }), box(2.74, 1.35, 0.06, red, [0, 0.93, 0.54]), box(1.5, 0.42, 0.12, black, [-0.4, 0.5, 0.55]), box(0.42, 0.62, 0.05, black, [1, 1.12, 0.6]), box(0.2, 0.05, 0.03, silver, [1, 1.28, 0.64]));
    const sign = mesh(new THREE.PlaneGeometry(1.7, 0.62), new THREE.MeshStandardMaterial({ map: tex(680, 248, (c, w, h) => { c.fillStyle = "#d4291d"; c.fillRect(0, 0, w, h); c.font = `170px "Dela Gothic One"`; c.fillStyle = "#fff"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("文法", w / 2, h / 2); }) }), [-0.42, 1.14, 0.58], { cast: false }); g.add(sign);
    const slots = range(24, (i) => {
      const x = -1.08 + (i % 8) * 0.31, y = 3.96 - ((i / 8) | 0) * 0.77, col = cols[(i * 5) % 8], can = group(mesh(cg, mat(col, { roughness: 0.3 })), mesh(lid, silver, [0, 0.22, 0]), box(0.12, 0.17, 0.02, mat(col === "#f0ede2" ? "#d4291d" : "#f7f3e6"), [0, 0, 0.1])); can.position.set(x, y - 0.12, 0.72);
      const lamp = new THREE.MeshBasicMaterial({ color: "#3aa0ff" }), b = box(0.2, 0.065, 0.05, lamp, [x, y - 0.44, 0.66], { cast: false }); g.add(can, b);
      for (const o of [can, b]) o.userData.act = "review"; return { can, lamp };
    });
    for (let k = 0; k < 3; k++) g.add(box(2.56, 0.045, 0.32, silver, [0, 3.61 - k * 0.77, 0.66]));
    if (!mirror) for (const y of [4.27, 1.86]) g.add(box(2.6, 0.04, 0.34, white, [0, y, 0.68]));
    const drop = group(mesh(cg, mat("#d4291d", { roughness: 0.3 }), null, { r: [0, 0, Math.PI / 2] })); drop.position.set(-0.4, 0.45, 0.68); g.add(drop);
    return { g, slots, drop };
  };
  const a = build(false), b = build(true); b.g.scale.y = -1; b.g.traverse((x) => { x.castShadow = false; }); scene.add(a.g, b.g);
  scene.add(mesh(new THREE.PlaneGeometry(60, 40), new THREE.MeshStandardMaterial({ color: "#1b2230", transparent: true, opacity: 0.84, roughness: 0.35 }), null, { r: [-Math.PI / 2, 0, 0], cast: false }));
  const wall = tex(1024, 512, (g, w, h) => { g.fillStyle = "#3c4557"; g.fillRect(0, 0, w, h); const r = rnd(3); for (let y = 0; y < 16; y++) for (let x = -1; x < 17; x++) { g.fillStyle = `rgba(${r() > 0.5 ? "255,255,255" : "0,0,0"},${r() * 0.09})`; g.fillRect(x * 64 + (y % 2) * 32, y * 32, 62, 30); } });
  scene.add(box(34, 7, 0.4, mat("#fff", { map: wall }), [0, 3.5, -1.2]), box(34, 0.3, 0.9, mat("#29303f"), [0, 7.1, -1.1]));
  const pole = mat("#4b5262"); scene.add(cyl(0.16, 0.19, 12, pole, [-4.6, 6, 0.4])); for (const y of [6.4, 6.9]) for (let k = -1; k < 2; k++) { const c = new THREE.CatmullRomCurve3([V(-12, y + 0.5, k * 0.3), V(-4.6, y, 0.4 + k * 0.2), V(3, y - 0.45, k * 0.3), V(14, y + 0.6, k * 0.3)]); scene.add(mesh(new THREE.TubeGeometry(c, 40, 0.018, 5), mat("#0c1018"), null, { cast: false })); }
  scene.add(mesh(new THREE.CylinderGeometry(0.32, 0.27, 0.8, 24), mat("#2e6a8c"), [2.35, 0.4, 0.3]), box(3.4, 0.1, 1.5, mat("#56606e"), [0, 0.03, 0.05]));
  const light = new THREE.PointLight("#d9efff", 11, 12); light.position.set(0, 3, 2.6); const warm = new THREE.PointLight("#ff6a4a", 2.5, 8); warm.position.set(-1, 0.9, 2.2); scene.add(light, warm, glow("rgba(150,200,255,.22)", 9, [0, 3, 0.9]));
  let fall = 9, first = true;
  S.on = (t, dt) => { fall += dt; const y = 0.45 + Math.max(0, 1 - fall * 3.2) * 0.5 + Math.abs(Math.sin(fall * 16)) * 0.06 * Math.max(0, 1 - fall * 1.4); a.drop.position.y = b.drop.position.y = y; light.intensity = 11 + (Math.sin(t * 40) > 0.985 ? -4 : 0); };
  S.start();
  return { set(s) { for (const m of [a, b]) { m.slots.forEach((x, i) => { x.can.visible = i >= s.done; x.lamp.color.set(i >= s.done ? "#3aa0ff" : "#ff3b2a"); }); m.drop.visible = s.done > 0; if (s.done) m.drop.children[0].material.color.set(cols[((s.done - 1) * 5) % 8]); } if (!first) fall = 0; first = false; }, dispose: S.dispose };
};

const chimes = (root, { act }) => {
  const sky = tex(1600, 1000, (g, w, h) => { const l = g.createLinearGradient(0, 0, 0, h * 0.7); l.addColorStop(0, "#2f86c4"); l.addColorStop(1, "#cfe9ee"); g.fillStyle = l; g.fillRect(0, 0, w, h); const r = rnd(22); for (const [cx, cy, s] of [[1180, 560, 1.25], [320, 610, 0.8]]) for (let k = 0; k < 90; k++) { const a = r(), b = r(); g.fillStyle = b > 0.6 ? "#dbeaf0" : "#ffffff"; g.beginPath(); g.arc(cx + (a - 0.5) * 520 * s * (1.05 - b * 0.55), cy - b * 330 * s, (34 + r() * 44) * s, 0, 7); g.fill(); } const m = g.createLinearGradient(0, 640, 0, h); m.addColorStop(0, "#2c7fa6"); m.addColorStop(1, "#1a5a80"); g.fillStyle = m; g.fillRect(0, 640, w, h); g.fillStyle = "rgba(255,255,255,.5)"; for (let i = 0; i < 160; i++) { const y = 650 + r() * r() * 340; g.fillRect(r() * w, y, 10 + r() * 60 * (y / 700), 2); } g.fillStyle = "#4d7f63"; g.beginPath(); g.moveTo(0, 645); g.quadraticCurveTo(140, 560, 330, 645); g.fill(); });
  const S = stage(root, act, { bg: sky, fov: 34, cam: [0, 0, 10], look: [0, 0, 0], hemi: ["#ffffff", "#9cc4d0", 1.8], sun: ["#fff6de", 1.8, [-4, 6, 6], 7], sway: 0.9, shift: [-0.14, 0.02], tall: { cam: [0, 0, 13.5], look: [0, -1, 0], fov: 36, shift: [0, 0] } });
  const { scene } = S, wd = mat("#7a5230", { map: wood("#8a5f39", 6) });
  scene.add(box(20, 0.42, 0.7, wd, [0, 2.95, 0]), box(20, 0.3, 3, wd, [0, 3.5, 0.5])); for (let i = -9; i < 10; i++) scene.add(box(0.16, 0.2, 2.6, wd, [i * 1.1, 3.25, 0.9]));
  const blind = mat("#b9b06a"); for (let i = 0; i < 9; i++) scene.add(cyl(0.035, 0.035, 20, blind, [0, 2.7 - i * 0.075, -0.45], { r: [0, 0, Math.PI / 2], n: 8 }));
  const pts = [[0.02, 0.62], [0.2, 0.6], [0.42, 0.48], [0.56, 0.24], [0.58, 0], [0.5, -0.26], [0.4, -0.4]].map((p) => new THREE.Vector2(...p)), bell = new THREE.LatheGeometry(new THREE.SplineCurve(pts).getPoints(30), 56), dummy = "二十四";
  const spec = [["review", "復習", "#c9281a", -1.75], ["read", "読み物", "#2b5c9a", 0], ["learn", "新文法", "#3b7d4b", 1.75]];
  const all = spec.map(([a, label, c, x], i) => {
    const paintT = tex(1024, 512, (g, w, h) => { g.fillStyle = "rgba(255,255,255,.16)"; g.fillRect(0, 0, w, h); for (let k = 0; k < 5; k++) { const X = 100 + k * 205, Y = 250 + (k % 2) * 90; g.save(); g.translate(X, Y); g.fillStyle = c; if (i === 0) { g.rotate((k % 2 ? 1 : -1) * 0.4); g.beginPath(); g.ellipse(0, 0, 58, 29, 0, 0, 7); g.fill(); g.beginPath(); g.moveTo(48, 0); g.quadraticCurveTo(110, -62, 128, -26); g.quadraticCurveTo(96, 0, 128, 34); g.quadraticCurveTo(98, 56, 48, 0); g.fill(); g.fillStyle = "#111"; g.beginPath(); g.arc(-36, -7, 6, 0, 7); g.fill(); } else if (i === 1) { for (let q = 0; q < 14; q++) { const A = (q * 6.283) / 14; g.beginPath(); g.ellipse(Math.cos(A) * 54, Math.sin(A) * 54, 25, 6, A, 0, 7); g.fill(); g.beginPath(); g.arc(Math.cos(A) * 92, Math.sin(A) * 92, 6, 0, 7); g.fill(); } } else for (let q = 0; q < 5; q++) { g.rotate(1.2566); g.beginPath(); g.ellipse(0, -44, 18, 42, 0, 0, 7); g.fill(); } g.restore(); } });
    const strip = tex(180, 620, (g, w, h, n) => { g.fillStyle = "#fbf6e8"; g.fillRect(0, 0, w, h); g.fillStyle = c; g.fillRect(0, 0, w, 30); g.fillRect(0, h - 30, w, 30); const s = label.length > 2 ? 100 : 112; down(g, label, w / 2, 62, s, "#1a1714"); const m = [...n].length > 2 ? 66 : 82; down(g, n, w / 2, 570 - [...n].length * m * 1.04, m, c); }, i === 0 ? dummy : i === 1 ? "一" : "五");
    const top = new THREE.Group(), low = new THREE.Group();
    top.add(cyl(0.012, 0.012, 1, mat("#f4f0e2"), [0, -0.5, 0], { n: 5 }), mesh(bell, new THREE.MeshPhongMaterial({ map: paintT, transparent: true, side: THREE.DoubleSide, shininess: 160, specular: "#ffffff", depthWrite: false }), [0, -1.5, 0], { cast: false }), mesh(new THREE.TorusGeometry(0.4, 0.014, 8, 48), new THREE.MeshPhongMaterial({ color: c, shininess: 120 }), [0, -1.9, 0], { r: [Math.PI / 2, 0, 0] }), low);
    low.position.y = -1.3; low.add(cyl(0.01, 0.01, 1.1, mat("#f4f0e2"), [0, -0.55, 0], { n: 5 }), mesh(new THREE.SphereGeometry(0.07, 16, 12), mat(c), [0, -0.55, 0]), box(0.5, 1.72, 0.012, new THREE.MeshStandardMaterial({ map: strip, roughness: 0.95 }), [0, -1.95, 0]));
    top.position.set(x, 2.75 + (i % 2) * 0.1, 0.35); top.userData.act = a; scene.add(top);
    return { top, low, strip, hit: 0, done: false, x };
  });
  S.fit = (tall) => all.forEach((c, i) => { c.top.position.x = (i - 1) * (tall ? 1.45 : 1.75); c.top.scale.setScalar(tall ? 0.95 : 1.12); });
  let prev = null;
  S.on = (t, dt) => all.forEach((c, i) => { c.hit = Math.max(0, c.hit - dt * 0.5); const w = Math.sin(t * 1.1 + i * 1.7) * 0.05 + Math.sin(t * 0.43 + i) * 0.04, k = Math.sin(c.hit * 18) * c.hit * 0.35; c.top.rotation.z = w * 0.4 + k * 0.3; c.low.rotation.z = w * 1.5 + k; c.low.rotation.y = Math.sin(t * 0.7 + i * 2) * 0.35 + k; });
  S.start();
  return { set(s, left) { const now = [s.done, s.read, s.learned]; if (prev) now.forEach((v, i) => { if (v !== prev[i]) all[i].hit = 1; }); prev = now; all[0].strip.re(left ? kan(left) : "完"); all[1].strip.re(s.read ? "完" : "一"); all[2].strip.re(s.learned ? "完" : "五"); }, dispose: S.dispose };
};

const pagoda = (root, { act }) => {
  const S = stage(root, act, { bg: grad([[0, "#101c3a"], [0.6, "#3a4a72"], [1, "#a78a9a"]]), fog: ["#5b6386", 16, 46], fov: 34, cam: [0, 4.2, 20], look: [0, 4.75, 0], hemi: ["#c3cff5", "#6b6a86", 1.25], sun: ["#cfdcff", 1.5, [-8, 12, 8], 10], sway: 0.6, grab: true, shift: [-0.15, 0], tall: { cam: [0, 4.4, 23], look: [0, 2.9, 0], fov: 36, shift: [0, 0] } });
  const { scene } = S, spin = new THREE.Group(); scene.add(spin);
  const red = mat("#c5371f"), plaster = mat("#f2e9d8"), tile = mat("#4a5563", { map: tex(512, 256, (g, w, h) => { g.fillStyle = "#8d97a5"; g.fillRect(0, 0, w, h); for (let x = 0; x < w; x += 16) { g.fillStyle = "#5c6675"; g.fillRect(x, 0, 6, h); } }) }), snow = mat("#f4f6fb", { roughness: 1 }), dark = mat("#4c2a1a"), line = new THREE.LineBasicMaterial({ color: "#dfe6ff", transparent: true, opacity: 0.55 }), ghost = new THREE.MeshStandardMaterial({ color: "#aebbe6", transparent: true, opacity: 0.13, depthWrite: false, side: THREE.DoubleSide });
  const roofGeo = (w, c, h, lift, dy = 0, reach = 1) => { const P = [], U = [], I = [], n = 22, m = 8; for (let k = 0; k < 4; k++) { const base = P.length / 3, ca = Math.cos((k * Math.PI) / 2), sa = Math.sin((k * Math.PI) / 2); for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) { const v = (j / m) * reach, t = (i / n) * 2 - 1, half = c + (w - c) * v, x = t * half, z = half, y = h * Math.pow(1 - v, 1.7) + lift * Math.pow(Math.abs(t), 4) * v * v + dy; P.push(x * ca + z * sa, y, -x * sa + z * ca); U.push((x / w + 1) / 2, v); } for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const a = base + j * (n + 1) + i, b = a + n + 1; I.push(a, b, a + 1, b, b + 1, a + 1); } } const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); return g; };
  spin.add(box(4.6, 0.36, 4.6, mat("#83828c"), [0, 0.18, 0]), box(3.9, 0.24, 3.9, mat("#96959e"), [0, 0.46, 0]), box(4.7, 0.05, 4.7, snow, [0, 0.37, 0], { cast: false }));
  for (let i = 0; i < 4; i++) for (let k = 0; k < 4; k++) { const a = (k * Math.PI) / 2, d = 2.05 + i * 0.2; const m = box(1.1, 0.13, 0.24, mat("#a3a2aa"), [Math.sin(a) * (d + 0.1), 0.48 - i * 0.13, Math.cos(a) * (d + 0.1)], { r: [0, a, 0] }); spin.add(m); }
  const wins = [], tags = []; let y = 0.58;
  for (let L = 0; L < 5; L++) {
    const s = 1 - L * 0.13, b = 1.42 * s, h = L ? 0.86 : 1.18, w = 2.75 * s, built = L === 0;
    if (built) {
      spin.add(box(b * 2, h, b * 2, plaster, [0, y + h / 2, 0]));
      for (let k = 0; k < 4; k++) {
        const a = (k * Math.PI) / 2, face = new THREE.Group(); face.rotation.y = a; face.position.y = y; spin.add(face);
        for (let i = 0; i < 4; i++) face.add(box(0.13, h, 0.13, red, [-b + (i * b * 2) / 3, h / 2, b]));
        for (const yy of [0.06, h - 0.06, h * 0.5]) face.add(box(b * 2 + 0.1, 0.09, 0.12, red, [0, yy, b]));
        for (let i = 0; i < 6; i++) { const m = new THREE.MeshStandardMaterial({ color: "#3a3440", emissive: "#ffb347", emissiveIntensity: 0 }), col = i % 3, row = (i / 3) | 0, q = box(0.62, h * 0.32, 0.03, m, [(col - 1) * ((b * 2) / 3), h * (0.28 + row * 0.47), b + 0.01], { cast: false }); face.add(q); for (const dx of [-0.16, 0, 0.16]) face.add(box(0.025, h * 0.32, 0.03, dark, [(col - 1) * ((b * 2) / 3) + dx, h * (0.28 + row * 0.47), b + 0.03], { cast: false })); wins.push(m); }
        for (let i = 0; i < 9; i++) face.add(box(0.1, 0.13, 0.5, red, [-b + (i * b) / 4, h + 0.05, b + 0.2]));
      }
      spin.add(mesh(roofGeo(w, 0.95 * s, 0.72, 0.34), tile, [0, y + h + 0.1, 0]), mesh(roofGeo(w * 0.99, 0.95 * s, 0.55, 0.34, -0.09), red, [0, y + h + 0.1, 0]), mesh(roofGeo(w * 0.97, 0.95 * s, 0.72, 0.34, 0.05, 0.7), snow, [0, y + h + 0.1, 0]));
      spin.children.slice(-2, -1)[0].material = mat("#8f2a19", { side: THREE.DoubleSide });
    } else {
      const bg = new THREE.BoxGeometry(b * 2, h, b * 2), bm = mesh(bg, ghost, [0, y + h / 2, 0], { cast: false, receive: false }), be = new THREE.LineSegments(new THREE.EdgesGeometry(bg), line); be.position.copy(bm.position);
      const rg = roofGeo(w, 0.95 * s, L === 4 ? 1.15 : 0.62, 0.3), rm = mesh(rg, ghost, [0, y + h + 0.1, 0], { cast: false, receive: false }), re = new THREE.LineSegments(new THREE.EdgesGeometry(rg, 24), line), rim = []; for (let k = 0; k < 4; k++) for (let i = 0; i < 22; i++) for (const q of [i, i + 1]) { const t = (q / 22) * 2 - 1, X = t * w, a = (k * Math.PI) / 2; rim.push(X * Math.cos(a) + w * Math.sin(a), 0.3 * t ** 4, -X * Math.sin(a) + w * Math.cos(a)); }
      const ri = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(rim, 3)), line); re.position.copy(rm.position); ri.position.copy(rm.position); spin.add(bm, be, rm, re, ri);
    }
    const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex(160, 90, (g) => { g.font = `700 64px "Zen Kaku Gothic New"`; g.fillStyle = built ? "#ffd58a" : "#dfe6ff"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(`N${5 - L}`, 80, 45); }), depthTest: false })); tag.scale.set(0.95, 0.53, 1); tag.position.set(w + 0.85, y + h * 0.6, 0); scene.add(tag); tags.push(tag);
    y += h + (L ? 0.42 : 0.5);
  }
  const sp = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.CylinderGeometry(0.05, 0.08, 2, 6)), line); sp.position.y = y + 1.35; spin.add(sp); for (let i = 0; i < 6; i++) { const t = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(range(24, (k) => V(Math.cos(k * 0.2618) * (0.3 - i * 0.03), y + 0.75 + i * 0.2, Math.sin(k * 0.2618) * (0.3 - i * 0.03)))), line); spin.add(t); }
  scene.add(mesh(new THREE.CircleGeometry(40, 48), snow, null, { r: [-Math.PI / 2, 0, 0], cast: false }));
  const r = rnd(77), pineM = mat("#2d4a47"); for (let i = 0; i < 26; i++) { const a = r() * 6.283, d = 6.5 + r() * 12, x = Math.cos(a) * d, z = Math.sin(a) * d - 3; if (z > -1 && Math.abs(x) < 10) continue; const k = 0.8 + r() * 0.9; for (let j = 0; j < 3; j++) { const c = mesh(new THREE.ConeGeometry((1.15 - j * 0.28) * k, 1.3 * k, 9), pineM, [x, (0.9 + j * 0.72) * k, z]), n = mesh(new THREE.ConeGeometry((0.95 - j * 0.26) * k, 0.8 * k, 9), snow, [x, (1.2 + j * 0.72) * k, z]); scene.add(c, n); } }
  const N = 700, fp = new Float32Array(N * 3); for (let i = 0; i < N; i++) fp.set([(r() - 0.5) * 26, r() * 13, (r() - 0.5) * 20 + 2], i * 3);
  const flakes = new THREE.Points(new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(fp, 3)), new THREE.PointsMaterial({ color: "#fff", size: 0.075, transparent: true, opacity: 0.9 })); scene.add(flakes);
  const lamp = new THREE.PointLight("#ffa040", 0, 9); lamp.position.set(0, 1.2, 3.4); scene.add(lamp);
  const lit = wins.map(() => 0); let done = 0, turn = 0.5;
  S.on = (t, dt) => { turn += still ? 0 : dt * 0.06; spin.rotation.y = turn + S.drag; wins.forEach((m, i) => { lit[i] = near(lit[i], i < done ? 1 : 0, dt, 5); m.emissiveIntensity = lit[i] * 1.15; }); if (!still) { for (let i = 0; i < N; i++) { let v = fp[i * 3 + 1] - dt * (0.5 + (i % 7) * 0.08); if (v < 0) v = 13; fp[i * 3 + 1] = v; fp[i * 3] += Math.sin(t + i) * dt * 0.12; } flakes.geometry.attributes.position.needsUpdate = true; } };
  spin.userData.act = "review";
  S.start();
  return { set(s) { done = s.done; lamp.intensity = s.done * 0.9; }, dispose: S.dispose };
};

export const SCENES = { "tatami-room": room, "torii-path": torii, "sand-garden": sand, "gold-screen": screen, "lantern-wall": lanterns, "paper-cranes": cranes, "paper-wave": theatre, daruma, karuta, "vending-machine": vending, "wind-chimes": chimes, pagoda };
