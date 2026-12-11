// Golden Acres v9 — Three.js scene: soft pastel pastoral valley, low contrast.
// All geometry is built fresh here with plain Three.js primitives.

import { CROPS, CROP_ORDER, PALETTE, GRID_COLS, GRID_ROWS, PLOT_SPACING, SEASONS } from './config.js';

const THREE = window.THREE;

function lam(color, extra = {}) {
  return new THREE.MeshLambertMaterial({ color, ...extra });
}
function box(w, h, d, color, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), lam(color));
  m.position.set(x, y, z);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}
function cyl(rt, rb, h, color, x = 0, y = 0, z = 0, seg = 10) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), lam(color));
  m.position.set(x, y, z);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}
function sph(r, color, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), lam(color));
  m.position.set(x, y, z); m.scale.set(sx, sy, sz);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}
function cone(r, h, color, x = 0, y = 0, z = 0, seg = 10) {
  const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, seg), lam(color));
  m.position.set(x, y, z);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}

export function createView(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputEncoding = THREE.sRGBEncoding;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(PALETTE.sky);
  scene.fog = new THREE.Fog(PALETTE.fog, 34, 62);

  const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 120);
  camera.position.set(0.5, 32, 26);
  camera.lookAt(0, 0, 0.5);

  // ---- soft, low-contrast lighting: strong hemisphere fill, gentle sun ----
  const hemi = new THREE.HemisphereLight(0xdceaf2, 0xb8c4a8, 0.95);
  scene.add(hemi);
  const dir = new THREE.DirectionalLight(0xfff2dd, 0.72);
  dir.position.set(10, 18, 8);
  dir.castShadow = true;
  dir.shadow.mapSize.set(1024, 1024);
  dir.shadow.camera.left = -22; dir.shadow.camera.right = 22;
  dir.shadow.camera.top = 22; dir.shadow.camera.bottom = -22;
  dir.shadow.bias = -0.0005;
  scene.add(dir);
  const sun = sph(1.1, 0xf5e6b8, 16, 15, -14); sun.material = new THREE.MeshBasicMaterial({ color: 0xf5e6b8 });
  scene.add(sun);
  const moon = sph(0.9, 0xe8e4d8, -14, 15, -12); moon.material = new THREE.MeshBasicMaterial({ color: 0xe8e4d8 });
  moon.visible = false; scene.add(moon);

  const view = {
    renderer, scene, camera, hemi, dir, sun, moon,
    plots: [], farmer: null, cowPair: null, crow: null, fish: [],
    windmillBlades: null, millWheel: null, sheep: [], chickens: [],
    clouds: [], butterflies: [], birds: [], rain: null, stars: null,
    sprinklerPosts: [], goldenRings: [],
  };

  resize();
  window.addEventListener('resize', resize);
  function resize() {
    const w = canvas.clientWidth || 900, h = canvas.clientHeight || 1280;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  buildGround(view);
  buildFarm(view);
  buildRiver(view);
  buildWatermill(view);
  buildHouses(view);
  buildWindmill(view);
  buildSaung(view);
  buildWell(view);
  buildPond(view);
  buildNature(view);
  buildOrnaments(view);
  buildAnimals(view);
  buildCowPair(view);
  buildPlayerFarmer(view);
  buildCrow(view);
  buildSkyExtras(view);
  return view;
}

// ---------- ground ----------
function buildGround(view) {
  const { scene } = view;
  const g = new THREE.Mesh(new THREE.PlaneGeometry(70, 60), lam(PALETTE.ground));
  g.rotation.x = -Math.PI / 2; g.receiveShadow = true;
  scene.add(g);
  // soft patches so the grass is not one flat colour
  const patchCols = [PALETTE.groundPatchA, PALETTE.groundPatchB];
  for (let i = 0; i < 26; i++) {
    const r = 2 + Math.random() * 4;
    const p = new THREE.Mesh(new THREE.CircleGeometry(r, 14), lam(patchCols[i % 2]));
    p.rotation.x = -Math.PI / 2;
    p.position.set(-26 + Math.random() * 52, 0.01, -24 + Math.random() * 44);
    p.receiveShadow = true;
    scene.add(p);
  }
}

// ---------- farm beds ----------
function buildFarm(view) {
  const { scene } = view;
  const ox = -((GRID_COLS - 1) * PLOT_SPACING) / 2;
  const oz = -((GRID_ROWS - 1) * PLOT_SPACING) / 2;
  for (let r = 0; r < GRID_ROWS; r++) {
    for (let c = 0; c < GRID_COLS; c++) {
      const x = ox + c * PLOT_SPACING;
      const z = oz + r * PLOT_SPACING;
      const group = new THREE.Group();
      group.position.set(x, 0, z);
      // wooden frame
      const frame = box(2.1, 0.22, 2.1, PALETTE.bedFrame, 0, 0.11, 0);
      frame.material = lam(PALETTE.bedFrame);
      group.add(frame);
      const soil = box(1.9, 0.18, 1.9, PALETTE.soil, 0, 0.14, 0);
      soil.name = 'soil';
      group.add(soil);
      const cropGroup = new THREE.Group();
      cropGroup.position.y = 0.24;
      group.add(cropGroup);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.07, 8, 24), lam(0xd9b96a, { emissive: 0x8a6f2a }));
      ring.rotation.x = Math.PI / 2; ring.position.y = 0.3; ring.visible = false;
      group.add(ring);
      scene.add(group);
      view.plots.push({ group, soil, cropGroup, ring, x, z, crop: null, stage: 0, golden: false });
    }
  }
  // fence around the farm with a gate at the front
  const fenceMat = lam(PALETTE.fence);
  const fx0 = ox - 1.6, fx1 = ox + (GRID_COLS - 1) * PLOT_SPACING + 1.6;
  const fz0 = oz - 1.6, fz1 = oz + (GRID_ROWS - 1) * PLOT_SPACING + 1.6;
  function fenceRun(x0, z0, x1, z1) {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const n = Math.floor(len / 1.1);
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const px = x0 + (x1 - x0) * t, pz = z0 + (z1 - z0) * t;
      const post = box(0.12, 0.7, 0.12, PALETTE.fence, px, 0.35, pz);
      post.material = fenceMat; view.scene.add(post);
    }
    const rail = box(len, 0.09, 0.09, PALETTE.fence, (x0 + x1) / 2, 0.55, (z0 + z1) / 2);
    rail.material = fenceMat;
    rail.rotation.y = -Math.atan2(z1 - z0, x1 - x0);
    view.scene.add(rail);
  }
  fenceRun(fx0, fz0, fx1, fz0);
  fenceRun(fx0, fz0, fx0, fz1);
  fenceRun(fx1, fz0, fx1, fz1);
  fenceRun(fx0, fz1, -1.2, fz1);
  fenceRun(1.2, fz1, fx1, fz1);
  // stone path from the gate down to the front lane
  for (let i = 0; i < 6; i++) {
    const s = box(1.1, 0.06, 0.9, PALETTE.pathStone, (Math.random() - 0.5) * 0.3, 0.03, fz1 + 0.7 + i * 0.85);
    view.scene.add(s);
  }
}

// ---------- river, bridge, dock ----------
function buildRiver(view) {
  const { scene } = view;
  const water = new THREE.Mesh(new THREE.PlaneGeometry(7, 46), lam(PALETTE.water));
  water.rotation.x = -Math.PI / 2;
  water.position.set(14.5, 0.05, 0);
  water.receiveShadow = true;
  scene.add(water);
  const deep = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 46), lam(PALETTE.waterDeep));
  deep.rotation.x = -Math.PI / 2;
  deep.position.set(14.5, 0.06, 0);
  scene.add(deep);
  // banks
  const bankL = box(1.2, 0.25, 46, 0xb3c6a4, 10.6, 0.12, 0);
  scene.add(bankL);
  // wooden bridge across the river (front)
  const bridge = new THREE.Group();
  bridge.position.set(14.5, 0, 9);
  for (let i = 0; i < 7; i++) {
    bridge.add(box(6.4, 0.12, 0.8, 0x9a7d5a, 0, 0.5 + Math.sin((i / 6) * Math.PI) * 0.25, -2.6 + i * 0.85));
  }
  bridge.add(box(0.14, 0.7, 6.2, 0x9a7d5a, -3.1, 0.9, 0));
  bridge.add(box(0.14, 0.7, 6.2, 0x9a7d5a, 3.1, 0.9, 0));
  scene.add(bridge);
  // dock planks
  for (let i = 0; i < 4; i++) scene.add(box(2.2, 0.12, 0.7, 0x9a7d5a, 12.2, 0.3, 3.5 + i * 0.8));
  // lily pads + reeds
  for (let i = 0; i < 9; i++) {
    const pad = new THREE.Mesh(new THREE.CircleGeometry(0.35 + Math.random() * 0.25, 10), lam(0x7fae72));
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(12.5 + Math.random() * 4, 0.09, -18 + Math.random() * 36);
    scene.add(pad);
  }
  for (let i = 0; i < 12; i++) {
    const x = 11.2 + Math.random() * 1.2, z = -16 + Math.random() * 32;
    scene.add(cyl(0.03, 0.05, 0.9 + Math.random() * 0.5, 0x7a9a6a, x, 0.5, z, 5));
    scene.add(sph(0.12, 0x8a6a4e, x, 1.0 + Math.random() * 0.3, z, 0.6, 1.4, 0.6));
  }
  // fish under the surface
  for (let i = 0; i < 4; i++) {
    const f = cone(0.16, 0.55, 0xe8a34e, 0, 0.12, 0);
    f.rotation.z = Math.PI / 2;
    f.userData = { a: Math.random() * Math.PI * 2, r: 1 + Math.random() * 1.6, cx: 14.5, cz: -6 + i * 4, sp: 0.25 + Math.random() * 0.2 };
    scene.add(f);
    view.fish.push(f);
  }
}

// ---------- watermill ----------
function buildWatermill(view) {
  const { scene } = view;
  const g = new THREE.Group();
  g.position.set(10.8, 0, -6.5);
  g.add(box(3.2, 2.6, 2.8, PALETTE.wall, 0, 1.3, 0));
  g.add(box(3.5, 0.3, 3.1, PALETTE.roof, 0, 2.75, 0));
  const roof = cone(2.2, 1.2, PALETTE.roof, 0, 3.5, 0, 4);
  roof.rotation.y = Math.PI / 4;
  g.add(roof);
  g.add(box(0.7, 1.2, 0.1, 0x6b4a34, 0, 0.6, 1.45));
  g.add(box(0.6, 0.6, 0.08, 0xf5e6b8, -0.9, 1.6, 1.42));
  g.add(box(0.6, 0.6, 0.08, 0xf5e6b8, 0.9, 1.6, 1.42));
  g.add(cyl(0.1, 0.14, 1.6, 0x8a6a4e, 0, 3.9, -0.6, 6));
  // waterwheel on the river side
  const wheel = new THREE.Group();
  wheel.position.set(2.2, 1.0, 0.4);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const spoke = box(0.12, 1.9, 0.1, 0x8a6a4e, Math.cos(a) * 0.95, Math.sin(a) * 0.95, 0);
    spoke.rotation.z = a + Math.PI / 2;
    wheel.add(spoke);
    wheel.add(box(0.28, 0.5, 0.12, 0x7d6248, Math.cos(a) * 1.05, Math.sin(a) * 1.05, 0));
  }
  const rim = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.07, 8, 20), lam(0x8a6a4e));
  wheel.add(rim);
  g.add(wheel);
  view.millWheel = wheel;
  // flour sacks
  for (let i = 0; i < 3; i++) {
    const s = sph(0.42, PALETTE.flour, -1.4 + i * 0.5, 0.35, 1.7, 1, 0.8, 1);
    g.add(s);
  }
  scene.add(g);
  view.millGroup = g;
}

// ---------- houses ----------
function buildHouses(view) {
  const { scene } = view;
  function house(x, z, roofCol, rotY) {
    const g = new THREE.Group();
    g.position.set(x, 0, z); g.rotation.y = rotY;
    g.add(box(3.4, 2.4, 3.0, PALETTE.wall, 0, 1.2, 0));
    const roof = cone(2.6, 1.5, roofCol, 0, 3.1, 0, 4);
    roof.rotation.y = Math.PI / 4;
    g.add(roof);
    g.add(box(0.7, 1.3, 0.1, 0x6b4a34, 0, 0.65, 1.52));
    g.add(box(0.65, 0.65, 0.08, 0xf5e6b8, -1.0, 1.5, 1.52));
    g.add(box(0.65, 0.65, 0.08, 0xf5e6b8, 1.0, 1.5, 1.52));
    g.add(box(0.4, 1.0, 0.4, 0xa89a8a, 1.1, 3.2, -0.6));
    const smoke = sph(0.3, 0xf0ece2, 1.1, 4.0, -0.6, 1, 1, 1);
    smoke.material = new THREE.MeshBasicMaterial({ color: 0xf0ece2, transparent: true, opacity: 0.55 });
    smoke.name = 'smoke';
    g.add(smoke);
    g.userData.smoke = smoke;
    scene.add(g);
    return g;
  }
  view.houses = [house(-6.5, -10.5, PALETTE.roof, 0.15), house(4.5, -11.5, PALETTE.roofB, -0.2)];
  // market stall with striped awning
  const stall = new THREE.Group();
  stall.position.set(7.5, 0, -8.5); stall.rotation.y = -0.4;
  stall.add(box(2.6, 0.9, 1.4, 0x9a7d5a, 0, 0.45, 0));
  const awn = box(3.0, 0.1, 1.8, 0xd8a0a0, 0, 1.9, 0);
  stall.add(awn);
  for (const dx of [-1.2, -0.4, 0.4, 1.2]) stall.add(cyl(0.05, 0.05, 1.9, 0x8a6a4e, dx, 0.95, -0.7, 6));
  stall.add(sph(0.3, 0xd99a4a, -0.8, 1.05, 0.2));
  stall.add(sph(0.28, 0xcf6a5e, 0, 1.05, 0.2));
  stall.add(sph(0.28, 0x8a6fb0, 0.8, 1.05, 0.2));
  stall.add(box(0.5, 0.4, 0.4, 0xc9a86a, -0.4, 1.1, -0.3));
  scene.add(stall);
  // clothesline
  const cl = new THREE.Group();
  cl.position.set(-2.5, 0, -9.5);
  cl.add(cyl(0.05, 0.05, 1.8, 0x8a6a4e, -1.4, 0.9, 0, 6));
  cl.add(cyl(0.05, 0.05, 1.8, 0x8a6a4e, 1.4, 0.9, 0, 6));
  cl.add(box(0.7, 0.8, 0.04, 0xe8dcc8, -0.6, 1.35, 0));
  cl.add(box(0.7, 0.8, 0.04, 0xa8b8c9, 0.2, 1.35, 0));
  cl.add(box(0.7, 0.8, 0.04, 0xd8a0a0, 0.9, 1.35, 0));
  scene.add(cl);
}

// ---------- windmill ----------
function buildWindmill(view) {
  const { scene } = view;
  const g = new THREE.Group();
  g.position.set(-11.5, 0, -7);
  g.add(cyl(1.5, 2.0, 4.6, PALETTE.windmillTower, 0, 2.3, 0, 8));
  g.add(cone(1.9, 1.6, PALETTE.roof, 0, 5.4, 0, 8));
  const blades = new THREE.Group();
  blades.position.set(0, 4.4, 1.9);
  for (let i = 0; i < 4; i++) {
    const b = box(0.55, 3.4, 0.08, PALETTE.windmillBlades, 0, 1.9, 0);
    const holder = new THREE.Group();
    holder.rotation.z = (i / 4) * Math.PI * 2;
    holder.add(b);
    blades.add(holder);
  }
  g.add(blades);
  view.windmillBlades = blades;
  g.add(box(0.6, 1.0, 0.1, 0x6b4a34, 0, 0.5, 2.0));
  scene.add(g);
}

// ---------- saung ----------
function buildSaung(view) {
  const { scene } = view;
  const g = new THREE.Group();
  g.position.set(-11.5, 0, 2.5);
  for (const [px, pz] of [[-1.1, -1.1], [1.1, -1.1], [-1.1, 1.1], [1.1, 1.1]]) {
    g.add(cyl(0.09, 0.11, 2.2, 0x8a6a4e, px, 1.1, pz, 6));
  }
  const roof = cone(2.1, 1.1, PALETTE.saungRoof, 0, 2.7, 0, 4);
  roof.rotation.y = Math.PI / 4;
  g.add(roof);
  g.add(box(2.2, 0.18, 1.6, 0x9a7d5a, 0, 0.55, 0));
  g.add(box(1.8, 0.5, 0.5, 0x8a6a4e, 0, 0.35, -0.5));
  const lantern = sph(0.16, 0xf5d98a, 0.9, 1.9, 0.9);
  lantern.material = new THREE.MeshBasicMaterial({ color: 0xf5d98a });
  g.add(lantern);
  scene.add(g);
  view.saungGroup = g;
}

// ---------- well ----------
function buildWell(view) {
  const { scene } = view;
  const g = new THREE.Group();
  g.position.set(11, 0, 5);
  g.add(cyl(0.9, 1.0, 1.0, PALETTE.wellStone, 0, 0.5, 0, 10));
  const w = new THREE.Mesh(new THREE.CircleGeometry(0.75, 12), lam(PALETTE.waterDeep));
  w.rotation.x = -Math.PI / 2; w.position.y = 0.95;
  g.add(w);
  g.add(cyl(0.07, 0.07, 1.6, 0x8a6a4e, -0.8, 1.6, 0, 6));
  g.add(cyl(0.07, 0.07, 1.6, 0x8a6a4e, 0.8, 1.6, 0, 6));
  const roof = cone(1.2, 0.7, PALETTE.roof, 0, 2.6, 0, 4);
  roof.rotation.y = Math.PI / 4;
  g.add(roof);
  scene.add(g);
}

// ---------- pond ----------
function buildPond(view) {
  const { scene } = view;
  const pond = new THREE.Mesh(new THREE.CircleGeometry(2.4, 18), lam(PALETTE.water));
  pond.rotation.x = -Math.PI / 2;
  pond.position.set(-11.5, 0.06, 8);
  pond.receiveShadow = true;
  scene.add(pond);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    scene.add(sph(0.32, 0xd8d2c2, -11.5 + Math.cos(a) * 2.4, 0.15, 8 + Math.sin(a) * 2.4, 1, 0.7, 1));
  }
  for (let i = 0; i < 3; i++) {
    const f = cone(0.14, 0.45, 0xe8a34e, 0, 0.12, 0);
    f.rotation.z = Math.PI / 2;
    f.userData = { a: Math.random() * Math.PI * 2, r: 0.8 + Math.random() * 0.9, cx: -11.5, cz: 8, sp: 0.4 };
    scene.add(f);
    view.fish.push(f);
  }
  view.pondPos = new THREE.Vector3(-11.5, 0.3, 8);
}

// ---------- nature ----------
function buildNature(view) {
  const { scene } = view;
  // pine forest edge at the back
  for (let i = 0; i < 16; i++) {
    const x = -20 + i * 2.6 + (Math.random() - 0.5);
    const z = -15.5 - Math.random() * 3;
    const h = 3.2 + Math.random() * 2.2;
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.add(cyl(0.22, 0.3, 1.2, PALETTE.trunk, 0, 0.6, 0, 6));
    g.add(cone(1.5, h, i % 3 ? PALETTE.pine : PALETTE.pineDark, 0, 1.2 + h / 2, 0, 8));
    g.add(cone(1.1, h * 0.7, i % 3 ? PALETTE.pineDark : PALETTE.pine, 0, 1.2 + h * 0.85, 0, 8));
    scene.add(g);
  }
  // scattered pines + blossom trees
  const spots = [[-8, -13, 1], [9, -13.5, 1], [13, -2, 0.8], [-14, 6, 0.9], [7, 9.5, 0.8]];
  for (const [x, z, s] of spots) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(s);
    g.add(cyl(0.2, 0.28, 1.1, PALETTE.trunk, 0, 0.55, 0, 6));
    g.add(cone(1.4, 3.0, PALETTE.pine, 0, 2.4, 0, 8));
    scene.add(g);
  }
  for (const [x, z] of [[-4.5, -8.5], [2.5, -9]]) {
    const g = new THREE.Group(); g.position.set(x, 0, z);
    g.add(cyl(0.22, 0.3, 1.4, PALETTE.trunk, 0, 0.7, 0, 6));
    g.add(sph(1.5, PALETTE.blossom, 0, 2.4, 0, 1, 0.85, 1));
    g.add(sph(0.9, 0xecc4cf, 0.9, 2.0, 0.4));
    g.add(sph(0.8, 0xdbaebc, -0.9, 2.1, -0.3));
    scene.add(g);
  }
  // bushes, flowers, grass tufts, rocks, mushrooms, fallen leaves
  for (let i = 0; i < 14; i++) {
    const b = sph(0.5 + Math.random() * 0.4, i % 2 ? 0x7fae72 : 0x8fae7c, -18 + Math.random() * 36, 0.3, -14 + Math.random() * 28, 1, 0.75, 1);
    scene.add(b);
  }
  const flowerCols = [0xd8a0a0, 0xe8c86a, 0xc9a8d8, 0xe8e0f0, 0xdbaebc];
  for (let i = 0; i < 42; i++) {
    const x = -16 + Math.random() * 32, z = -13 + Math.random() * 26;
    if (Math.abs(x) < 8.5 && Math.abs(z) < 5.5) continue; // keep beds clear
    const f = new THREE.Group();
    f.position.set(x, 0, z);
    f.add(cyl(0.02, 0.02, 0.35, 0x7a9a6a, 0, 0.17, 0, 4));
    f.add(sph(0.13, flowerCols[i % flowerCols.length], 0, 0.38, 0));
    scene.add(f);
  }
  for (let i = 0; i < 36; i++) {
    const x = -18 + Math.random() * 36, z = -14 + Math.random() * 28;
    const t = cone(0.12, 0.5, 0x8aa573, x, 0.25, z, 4);
    scene.add(t);
  }
  for (let i = 0; i < 10; i++) {
    const r = sph(0.3 + Math.random() * 0.35, 0xb0a89a, -17 + Math.random() * 34, 0.18, -13 + Math.random() * 26, 1, 0.6, 1);
    scene.add(r);
  }
  for (let i = 0; i < 8; i++) {
    const m = new THREE.Group();
    m.position.set(-14 + Math.random() * 28, 0, -12 + Math.random() * 24);
    m.add(cyl(0.07, 0.09, 0.3, 0xe8dcc8, 0, 0.15, 0, 6));
    m.add(sph(0.22, 0xd8a0a0, 0, 0.34, 0, 1, 0.6, 1));
    scene.add(m);
  }
  for (let i = 0; i < 20; i++) {
    const l = box(0.22, 0.03, 0.14, [0xc9a86a, 0xd8a0a0, 0xb0a89a][i % 3], -12 + Math.random() * 24, 0.03, -12 + Math.random() * 22);
    l.rotation.y = Math.random() * Math.PI;
    scene.add(l);
  }
}

// ---------- ornaments ----------
function buildOrnaments(view) {
  const { scene } = view;
  // hay bales
  for (const [x, z] of [[-8.5, 5.5], [8.8, 6.5], [-13, -4]]) {
    const h = cyl(0.55, 0.55, 0.9, 0xd9c26a, x, 0.45, z, 10);
    h.rotation.z = Math.PI / 2;
    scene.add(h);
  }
  // barrels + crates
  for (const [x, z] of [[6.8, -6.2], [7.4, -6.0], [-9.5, -6.5]]) {
    scene.add(cyl(0.35, 0.4, 0.8, 0x9a7d5a, x, 0.4, z, 10));
  }
  for (const [x, z, ry] of [[-7.8, -6.8, 0.3], [8.2, 7.8, 0.9], [3.2, 8.6, 0.1]]) {
    const c = box(0.7, 0.7, 0.7, 0xa88a62, x, 0.35, z);
    c.rotation.y = ry;
    scene.add(c);
  }
  // scarecrow in the field corner
  const sc = new THREE.Group();
  sc.position.set(-7.2, 0, 3.6);
  sc.add(cyl(0.07, 0.07, 2.0, 0x8a6a4e, 0, 1.0, 0, 6));
  sc.add(box(1.1, 0.08, 0.08, 0x8a6a4e, 0, 1.45, 0));
  sc.add(cone(0.42, 0.6, 0xd9c26a, 0, 2.15, 0, 8));
  sc.add(box(0.7, 0.8, 0.3, 0x7a93b5, 0, 1.45, 0));
  sc.add(sph(0.28, 0xe0b890, 0, 1.95, 0));
  scene.add(sc);
  // signpost near the gate
  const sp = new THREE.Group();
  sp.position.set(2.6, 0, 6.8);
  sp.add(cyl(0.07, 0.09, 1.7, 0x8a6a4e, 0, 0.85, 0, 6));
  sp.add(box(0.9, 0.28, 0.06, 0x9a7d5a, 0, 1.55, 0));
  scene.add(sp);
  // lantern posts (glow softly at night)
  view.lanterns = [];
  for (const [x, z] of [[-6.5, 5.8], [6.5, 5.8], [-6.5, -5.2], [6.5, -5.2]]) {
    const p = new THREE.Group();
    p.position.set(x, 0, z);
    p.add(cyl(0.06, 0.08, 1.7, 0x6b4a34, 0, 0.85, 0, 6));
    const lamp = sph(0.16, 0xf5d98a, 0, 1.8, 0);
    lamp.material = new THREE.MeshBasicMaterial({ color: 0xf5d98a });
    p.add(lamp);
    view.lanterns.push(lamp);
    scene.add(p);
  }
  // stone path along the front lane (the cow-pair walk)
  for (let i = 0; i < 14; i++) {
    const s = box(1.15, 0.06, 0.95, PALETTE.pathStone, -9 + i * 1.4 + (Math.random() - 0.5) * 0.2, 0.03, 8.6 + (Math.random() - 0.5) * 0.25);
    scene.add(s);
  }
  // compost heap + wheelbarrow
  scene.add(sph(0.7, 0x6f5a42, -9.8, 0.3, -5.5, 1.3, 0.55, 1));
  const wb = new THREE.Group();
  wb.position.set(9.2, 0, 7.6); wb.rotation.y = 0.6;
  wb.add(box(0.9, 0.35, 0.6, 0x8a6a4e, 0, 0.45, 0));
  wb.add(cyl(0.25, 0.25, 0.1, 0x5a4a38, 0.3, 0.25, 0.35, 10));
  wb.children[1].rotation.x = Math.PI / 2;
  scene.add(wb);
}

// ---------- animals ----------
function buildAnimals(view) {
  const { scene } = view;
  function sheep(x, z) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.add(sph(0.62, 0xf0ece2, 0, 0.75, 0, 1.25, 0.9, 1));
    g.add(sph(0.3, 0x3a3230, 0.72, 0.85, 0, 0.9, 0.85, 0.9));
    g.add(cone(0.08, 0.25, 0x3a3230, 0.85, 0.9, 0, 6)).rotation.z = -Math.PI / 2;
    for (const [lx, lz] of [[-0.35, -0.3], [0.35, -0.3], [-0.35, 0.3], [0.35, 0.3]]) {
      g.add(cyl(0.07, 0.07, 0.5, 0x3a3230, lx, 0.25, lz, 5));
    }
    g.userData = { a: Math.random() * Math.PI * 2, cx: x, cz: z, r: 1.6, sp: 0.12 + Math.random() * 0.08 };
    scene.add(g);
    view.sheep.push(g);
    return g;
  }
  sheep(-9.5, 6.5);
  sheep(8.5, -3.5);
  function chicken(x, z) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.add(sph(0.26, 0xf0ece2, 0, 0.35, 0, 1, 1.1, 1));
    g.add(sph(0.16, 0xf0ece2, 0.18, 0.62, 0));
    g.add(cone(0.06, 0.16, 0xd98a4e, 0.32, 0.6, 0, 6)).rotation.z = -Math.PI / 2;
    g.add(box(0.05, 0.12, 0.05, 0xd98a4e, 0.1, 0.82, 0));
    g.add(cyl(0.03, 0.03, 0.2, 0xe8a34e, -0.06, 0.1, 0, 4));
    g.add(cyl(0.03, 0.03, 0.2, 0xe8a34e, 0.08, 0.1, 0, 4));
    g.userData = { a: Math.random() * Math.PI * 2, cx: x, cz: z, r: 1.1, sp: 0.35 + Math.random() * 0.2 };
    scene.add(g);
    view.chickens.push(g);
    return g;
  }
  chicken(5.5, -8.8);
  chicken(6.6, -8.2);
  chicken(-5.2, -8.6);
  // cat sitting on the fence
  const cat = new THREE.Group();
  cat.position.set(3.5, 0.75, 5.1);
  cat.add(sph(0.22, 0x8a7a68, 0, 0.15, 0, 1, 1.1, 1));
  cat.add(sph(0.16, 0x8a7a68, 0.05, 0.42, 0));
  cat.add(cone(0.05, 0.12, 0x8a7a68, -0.03, 0.56, 0, 4));
  cat.add(cone(0.05, 0.12, 0x8a7a68, 0.13, 0.56, 0, 4));
  const tail = cyl(0.04, 0.04, 0.4, 0x8a7a68, -0.25, 0.1, 0.1, 5);
  tail.rotation.z = 0.8;
  cat.add(tail);
  scene.add(cat);
}

// ---------- farmer + cow pair (the v9 centrepiece) ----------
function buildCowPair(view) {
  const { scene } = view;
  // Second farmer: blue shirt, flat cap — walks the stone lane, leading the cow.
  const f2 = new THREE.Group();
  f2.add(cyl(0.16, 0.2, 0.55, 0x5a4a38, 0, 0.28, 0, 8)); // legs
  f2.add(box(0.5, 0.55, 0.3, 0x7a93b5, 0, 0.82, 0)); // blue shirt
  f2.add(sph(0.2, 0xe0b890, 0, 1.3, 0)); // head
  const cap = cyl(0.22, 0.24, 0.1, 0x6b5a44, 0, 1.48, 0, 10);
  f2.add(cap);
  f2.add(box(0.24, 0.04, 0.14, 0x6b5a44, 0, 1.44, 0.2)); // cap brim
  // arms: right arm forward holding the rope
  const arm = cyl(0.06, 0.06, 0.5, 0x7a93b5, 0.3, 0.85, 0.25, 6);
  arm.rotation.x = -0.9;
  f2.add(arm);
  f2.add(box(0.12, 0.5, 0.08, 0x7a93b5, -0.3, 0.85, 0)); // left arm
  scene.add(f2);

  // Cow: white body with brown patches, horns, tail, udder.
  const cow = new THREE.Group();
  cow.add(sph(0.62, 0xefe8da, 0, 0.95, 0, 1.5, 0.9, 1)); // body
  // brown patches (large, dark, so the cow reads clearly on pale grass)
  cow.add(sph(0.42, 0x8a5a30, 0.35, 1.15, 0.2, 1, 0.7, 1));
  cow.add(sph(0.34, 0x8a5a30, -0.4, 0.8, -0.35, 1, 0.7, 1));
  cow.add(sph(0.36, 0x8a5a30, 0.1, 1.2, -0.45, 1, 0.7, 1));
  // head
  const head = new THREE.Group();
  head.position.set(0.85, 1.05, 0);
  head.add(box(0.5, 0.4, 0.36, 0xefe8da, 0, 0, 0));
  head.add(box(0.22, 0.2, 0.3, 0xe8c8b8, 0.28, -0.08, 0)); // muzzle
  head.add(cone(0.05, 0.22, 0xe8dcc8, -0.1, 0.3, 0.16, 6));
  head.add(cone(0.05, 0.22, 0xe8dcc8, -0.1, 0.3, -0.16, 6));
  head.add(sph(0.06, 0x3a3230, 0.3, 0.08, 0.14));
  head.add(sph(0.06, 0x3a3230, 0.3, 0.08, -0.14));
  cow.add(head);
  // legs
  for (const [lx, lz] of [[-0.45, -0.25], [0.45, -0.25], [-0.45, 0.25], [0.45, 0.25]]) {
    cow.add(cyl(0.09, 0.09, 0.65, 0xefe8da, lx, 0.32, lz, 6));
  }
  // tail
  const tail = cyl(0.05, 0.04, 0.6, 0xa97a52, -0.9, 0.85, 0, 5);
  tail.rotation.z = 0.25;
  cow.add(tail);
  cow.add(sph(0.08, 0x3a3230, -1.05, 0.55, 0));
  // udder
  cow.add(sph(0.2, 0xe8c8b8, 0, 0.5, 0, 1, 0.7, 1));
  scene.add(cow);

  // rope: thin cylinder stretched farmer-hand -> cow head, updated each frame
  const ropeMat = lam(0x8a6a4e);
  const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1, 5), ropeMat);
  scene.add(rope);

  // walk loop along the front stone lane (z ~ 7.8), out and back
  const path = [];
  for (let x = -8; x <= 8; x += 1.5) path.push(new THREE.Vector3(x, 0, 7.8));
  for (let x = 8; x >= -8; x -= 1.5) path.push(new THREE.Vector3(x, 0, 9.1));

  view.cowPair = { f2, cow, rope, path, t: 0, speed: 0.55, gap: 1.6 }; // gap in path-index units (1.6 x 1.5 = ~2.4 world units behind the farmer)
}

// ---------- player farmer ----------
function buildPlayerFarmer(view) {
  const { scene } = view;
  const g = new THREE.Group();
  g.add(cyl(0.16, 0.2, 0.55, 0x5a6a8a, 0, 0.28, 0, 8)); // blue overalls
  g.add(box(0.5, 0.55, 0.3, 0xd9c26a, 0, 0.82, 0)); // soft yellow shirt
  g.add(sph(0.2, 0xe0b890, 0, 1.3, 0)); // head
  const hat = new THREE.Group();
  hat.position.y = 1.46;
  hat.add(cyl(0.42, 0.42, 0.04, 0xd9c26a, 0, 0, 0, 12)); // brim
  hat.add(cone(0.24, 0.28, 0xd9c26a, 0, 0.14, 0, 10)); // crown
  g.add(hat);
  g.add(box(0.12, 0.45, 0.08, 0xd9c26a, -0.3, 0.85, 0.1));
  g.add(box(0.12, 0.45, 0.08, 0xd9c26a, 0.3, 0.85, 0.1));
  g.position.set(0, 0, 6.5);
  scene.add(g);
  view.farmer = { group: g, x: 0, z: 6.5, tx: 0, tz: 6.5, queue: [], current: null, moving: false, facing: 0 };
}

// ---------- crow ----------
function buildCrow(view) {
  const { scene } = view;
  const g = new THREE.Group();
  g.add(sph(0.26, 0x2e2a28, 0, 0.3, 0, 1, 0.9, 1.2));
  g.add(sph(0.16, 0x2e2a28, 0.24, 0.42, 0));
  const beak = cone(0.05, 0.18, 0xd9a44e, 0.4, 0.4, 0, 6);
  beak.rotation.z = -Math.PI / 2;
  g.add(beak);
  const w1 = box(0.5, 0.04, 0.22, 0x2e2a28, 0, 0.42, 0.2);
  const w2 = box(0.5, 0.04, 0.22, 0x2e2a28, 0, 0.42, -0.2);
  g.add(w1); g.add(w2);
  // red "!" marker above
  const marker = sph(0.2, 0xcf5a4e, 0, 0.95, 0);
  marker.material = new THREE.MeshBasicMaterial({ color: 0xcf5a4e });
  g.add(marker);
  g.visible = false;
  scene.add(g);
  view.crow = { group: g, marker, active: false, plot: -1, timer: 0, flyT: 0 };
}

// ---------- sky extras: clouds, butterflies, birds, rain, stars ----------
function buildSkyExtras(view) {
  const { scene } = view;
  for (let i = 0; i < 5; i++) {
    const c = new THREE.Group();
    const n = 3 + Math.floor(Math.random() * 2);
    for (let j = 0; j < n; j++) {
      const s = sph(1 + Math.random() * 1.2, 0xf4f6f2, j * 1.4 - n * 0.7, Math.random() * 0.5, 0, 1, 0.55, 1);
      s.material = new THREE.MeshBasicMaterial({ color: 0xf4f6f2, transparent: true, opacity: 0.85 });
      c.add(s);
    }
    c.position.set(-24 + Math.random() * 48, 12 + Math.random() * 5, -18 + Math.random() * 10);
    c.userData = { sp: 0.2 + Math.random() * 0.25 };
    scene.add(c);
    view.clouds.push(c);
  }
  for (let i = 0; i < 5; i++) {
    const b = new THREE.Group();
    const w1 = box(0.22, 0.02, 0.14, i % 2 ? 0xe8c86a : 0xc9a8d8, -0.12, 0, 0);
    const w2 = box(0.22, 0.02, 0.14, i % 2 ? 0xe8c86a : 0xc9a8d8, 0.12, 0, 0);
    b.add(w1); b.add(w2);
    b.userData = { a: Math.random() * Math.PI * 2, cx: -6 + i * 3, cz: 2 + (i % 2) * 4, r: 1.5, sp: 0.5 };
    scene.add(b);
    view.butterflies.push(b);
  }
  for (let i = 0; i < 3; i++) {
    const b = new THREE.Group();
    b.add(box(0.5, 0.04, 0.12, 0x5a4a38, 0, 0, 0));
    b.userData = { a: i * 2.1, cx: 0, cz: -6, r: 10 + i * 3, sp: 0.5 + i * 0.15 };
    scene.add(b);
    view.birds.push(b);
  }
  // rain points
  const N = 240;
  const pos = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    pos[i * 3] = -20 + Math.random() * 40;
    pos[i * 3 + 1] = Math.random() * 16;
    pos[i * 3 + 2] = -16 + Math.random() * 32;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const rain = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0x9db8c9, size: 0.14, transparent: true, opacity: 0.6 }));
  rain.visible = false;
  scene.add(rain);
  view.rain = rain;
  // stars
  const SN = 160;
  const spos = new Float32Array(SN * 3);
  for (let i = 0; i < SN; i++) {
    spos[i * 3] = -30 + Math.random() * 60;
    spos[i * 3 + 1] = 10 + Math.random() * 16;
    spos[i * 3 + 2] = -24 + Math.random() * 20;
  }
  const sgeo = new THREE.BufferGeometry();
  sgeo.setAttribute('position', new THREE.BufferAttribute(spos, 3));
  const stars = new THREE.Points(sgeo, new THREE.PointsMaterial({ color: 0xf0ead8, size: 0.22 }));
  stars.visible = false;
  scene.add(stars);
  view.stars = stars;
}

// ---------- crop meshes ----------
export function cropMeshes(cropKey, stage, golden) {
  const cfg = CROPS[cropKey];
  const g = new THREE.Group();
  if (stage === 0) {
    // sprouts
    for (const [dx, dz] of [[-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]]) {
      g.add(cone(0.14, 0.4, cfg.sprout, dx, 0.2, dz, 5));
    }
  } else if (stage === 1) {
    for (const [dx, dz] of [[-0.35, 0], [0.35, 0], [0, -0.35], [0, 0.35]]) {
      g.add(sph(0.26, cfg.sprout, dx, 0.2, dz, 1, 0.6, 1));
    }
  } else if (stage === 2) {
    g.add(sph(0.55, cfg.sprout, 0, 0.35, 0, 1, 0.7, 1));
    g.add(sph(0.4, cfg.sprout, -0.45, 0.28, 0.2, 1, 0.7, 1));
    g.add(sph(0.4, cfg.sprout, 0.45, 0.28, -0.2, 1, 0.7, 1));
  } else {
    // ripe: fruit/veg visible
    g.add(sph(0.55, cfg.sprout, 0, 0.3, 0, 1, 0.7, 1));
    const fruitCol = golden ? 0xe8c84e : cfg.color;
    if (cropKey === 'wheat') {
      for (let i = 0; i < 5; i++) {
        const stalk = cyl(0.03, 0.05, 0.9, golden ? 0xe8c84e : 0xd9c26a, -0.5 + i * 0.25, 0.6, (i % 2 ? 0.2 : -0.2), 5);
        g.add(stalk);
        g.add(sph(0.12, fruitCol, -0.5 + i * 0.25, 1.1, (i % 2 ? 0.2 : -0.2)));
      }
    } else {
      for (const [dx, dz] of [[-0.4, -0.3], [0.4, -0.3], [-0.4, 0.3], [0.4, 0.3], [0, 0]]) {
        g.add(sph(0.3, fruitCol, dx, 0.55, dz));
      }
      if (cropKey === 'pumpkin') g.add(sph(0.45, fruitCol, 0, 0.5, 0));
    }
  }
  if (golden) {
    for (let i = 0; i < 6; i++) {
      const s = sph(0.06, 0xf5e6b8, (Math.random() - 0.5) * 1.2, 0.5 + Math.random() * 0.8, (Math.random() - 0.5) * 1.2);
      s.material = new THREE.MeshBasicMaterial({ color: 0xf5e6b8 });
      g.add(s);
    }
  }
  return g;
}

// ---------- per-frame sync & animation ----------
const _v = new THREE.Vector3();
export function syncView(view, sim, dt, t) {
  const { scene } = view;
  // plots
  for (let i = 0; i < view.plots.length; i++) {
    const p = view.plots[i];
    const s = sim.plots[i];
    p.soil.material.color.setHex(s.watered ? PALETTE.soilWet : PALETTE.soil);
    const key = s.crop ? `${s.crop}|${s.stage}|${s.golden}` : '';
    if (p._key !== key) {
      p._key = key;
      while (p.cropGroup.children.length) p.cropGroup.remove(p.cropGroup.children[0]);
      if (s.crop) p.cropGroup.add(cropMeshes(s.crop, s.stage, s.golden));
    }
    p.ring.visible = !!s.golden && !!s.crop;
    if (s.crop && s.stage >= 2) {
      const sway = Math.sin(t * 1.4 + i) * 0.03;
      p.cropGroup.rotation.z = sway;
    }
  }
  // player farmer movement (queue driven by main.js via f.current; clamped steps so it always arrives)
  const f = view.farmer;
  if (f.moving) {
    const dx = f.tx - f.x, dz = f.tz - f.z;
    const dist = Math.hypot(dx, dz);
    const step = Math.min(dist, 3.2 * dt);
    if (dist < 0.05) {
      f.x = f.tx; f.z = f.tz; f.moving = false;
    } else {
      f.x += (dx / dist) * step;
      f.z += (dz / dist) * step;
      f.facing = Math.atan2(dx, dz);
    }
  }
  f.group.position.set(f.x, 0, f.z);
  f.group.rotation.y = f.facing;
  f.group.position.y = Math.abs(Math.sin(t * 9)) * 0.04 * (f.moving ? 1 : 0);

  // cow pair: slow loop along the lane, cow follows with a gap
  const cp = view.cowPair;
  cp.t += dt * cp.speed;
  const total = cp.path.length;
  const fi = Math.floor(cp.t) % total;
  const ni = (fi + 1) % total;
  const frac = cp.t - Math.floor(cp.t);
  const fp = cp.path[fi].clone().lerp(cp.path[ni], frac);
  const backT = cp.t - cp.gap;
  const bi = ((Math.floor(backT) % total) + total) % total;
  const bni = (bi + 1) % total;
  const bfrac = backT - Math.floor(backT);
  const bp = cp.path[bi].clone().lerp(cp.path[bni], bfrac);
  cp.f2.position.set(fp.x, 0, fp.z);
  cp.f2.rotation.y = Math.atan2(cp.path[ni].x - cp.path[fi].x, cp.path[ni].z - cp.path[fi].z);
  cp.f2.position.y = Math.abs(Math.sin(t * 5)) * 0.03;
  cp.cow.position.set(bp.x, 0, bp.z);
  cp.cow.rotation.y = Math.atan2(fp.x - bp.x, fp.z - bp.z);
  cp.cow.position.y = Math.abs(Math.sin(t * 4 + 1)) * 0.02;
  // rope farmer hand -> cow head
  const hand = new THREE.Vector3(fp.x + 0.3, 1.0, fp.z + 0.3);
  const head = new THREE.Vector3(bp.x + 0.85, 1.05, bp.z);
  const mid = hand.clone().lerp(head, 0.5);
  cp.rope.position.copy(mid);
  const len = hand.distanceTo(head);
  cp.rope.scale.set(1, Math.max(len, 0.01), 1);
  cp.rope.lookAt(head);
  cp.rope.rotateX(Math.PI / 2);

  // crow
  const crow = view.crow;
  if (sim.crowActive && sim.crowPlot >= 0) {
    const p = view.plots[sim.crowPlot];
    crow.group.visible = true;
    crow.group.position.set(p.x, 0.75, p.z);
    crow.marker.position.y = 0.95 + Math.sin(t * 4) * 0.08;
    crow.group.rotation.y = Math.sin(t * 2) * 0.4;
  } else {
    crow.group.visible = false;
  }

  // windmill + watermill
  if (view.windmillBlades) view.windmillBlades.rotation.z += dt * 0.7;
  if (view.millWheel) view.millWheel.rotation.z += dt * (sim.milling ? 1.4 : 0.35);
  // fish
  for (const fsh of view.fish) {
    const u = fsh.userData;
    u.a += dt * u.sp;
    fsh.position.set(u.cx + Math.cos(u.a) * u.r, 0.12, u.cz + Math.sin(u.a) * u.r);
    fsh.rotation.y = -u.a;
  }
  // sheep wander, chickens peck
  for (const s of view.sheep) {
    const u = s.userData;
    u.a += dt * u.sp;
    s.position.set(u.cx + Math.cos(u.a) * u.r, 0, u.cz + Math.sin(u.a) * u.r);
    s.rotation.y = -u.a + Math.PI / 2;
  }
  for (const c of view.chickens) {
    const u = c.userData;
    u.a += dt * u.sp;
    c.position.set(u.cx + Math.cos(u.a) * u.r, 0, u.cz + Math.sin(u.a) * u.r);
    c.rotation.y = -u.a;
    c.position.y = Math.abs(Math.sin(t * 6 + u.a)) * 0.05;
  }
  // clouds, butterflies, birds
  for (const c of view.clouds) {
    c.position.x += dt * c.userData.sp;
    if (c.position.x > 30) c.position.x = -30;
  }
  for (const b of view.butterflies) {
    const u = b.userData;
    u.a += dt * u.sp;
    b.position.set(u.cx + Math.cos(u.a) * u.r, 1.2 + Math.sin(t * 2 + u.a) * 0.3, u.cz + Math.sin(u.a) * u.r);
    b.rotation.y = -u.a;
  }
  for (const b of view.birds) {
    const u = b.userData;
    u.a += dt * u.sp;
    b.position.set(Math.cos(u.a) * u.r, 13 + Math.sin(t + u.a) * 0.5, u.cz + Math.sin(u.a) * u.r);
    b.rotation.y = -u.a;
  }
  // smoke drifts
  for (const h of view.houses || []) {
    const s = h.userData.smoke;
    if (s) { s.position.y = 4.0 + Math.sin(t * 0.7 + h.position.x) * 0.35; s.scale.setScalar(1 + Math.sin(t * 0.5) * 0.15); }
  }
  // rain
  view.rain.visible = !!sim.raining;
  if (sim.raining) {
    const pos = view.rain.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      let y = pos.getY(i) - dt * 9;
      if (y < 0) y = 16;
      pos.setY(i, y);
    }
    pos.needsUpdate = true;
  }
  // day/night: soft light, pale sky by day, gentle dusk at night
  const dayFrac = sim.dayFrac ?? 0.3;
  const night = dayFrac > 0.82 || dayFrac < 0.04;
  view.stars.visible = night;
  view.sun.visible = !night;
  view.moon.visible = night;
  const sunI = night ? 0.18 : 0.72;
  view.dir.intensity += (sunI - view.dir.intensity) * Math.min(1, dt * 2);
  view.hemi.intensity += ((night ? 0.45 : 0.95) - view.hemi.intensity) * Math.min(1, dt * 2);
  const skyDay = new THREE.Color(PALETTE.sky);
  const skyNight = new THREE.Color(0x9aa8b8);
  scene.background.lerpColors(skyDay, skyNight, night ? 0.65 : 0);
  // sprinkler posts
  if (sim.sprinklerOwned && !view.sprinklerPosts.length) {
    for (const [x, z] of [[-4.4, -2.2], [4.4, -2.2], [-4.4, 2.2], [4.4, 2.2]]) {
      const post = cyl(0.08, 0.1, 1.0, 0x8fa8bf, x, 0.5, z, 6);
      scene.add(post);
      view.sprinklerPosts.push(post);
    }
  }
}

// ---------- picking ----------
const _ray = new THREE.Raycaster();
const _ndc = new THREE.Vector2();
export function pickAt(view, clientX, clientY) {
  const rect = view.renderer.domElement.getBoundingClientRect();
  _ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
  _ray.setFromCamera(_ndc, view.camera);
  // crow first: it perches above a plot, and the plot raycast would win otherwise
  if (view.crow.group.visible) {
    const d = _ray.ray.distanceToPoint(view.crow.group.position);
    if (d < 1.4) return { type: 'crow' };
  }
  // plots next
  const plotMeshes = view.plots.map((p) => p.group);
  const hits = _ray.intersectObjects(plotMeshes, true);
  if (hits.length) {
    let o = hits[0].object;
    while (o && o.parent && !view.plots.some((p) => p.group === o)) o = o.parent;
    const idx = view.plots.findIndex((p) => p.group === o);
    if (idx >= 0) return { type: 'plot', index: idx };
  }
  // landmarks: pond / saung / watermill / windmill / well (by proximity of ray to their centres)
  const targets = [
    { type: 'pond', pos: new THREE.Vector3(-11.5, 0.5, 8), r: 2.6 },
    { type: 'saung', pos: new THREE.Vector3(-11.5, 1.2, 2.5), r: 2.2 },
    { type: 'mill', pos: new THREE.Vector3(10.8, 1.5, -6.5), r: 2.6 },
    { type: 'windmill', pos: new THREE.Vector3(-11.5, 2.5, -7), r: 2.4 },
    { type: 'well', pos: new THREE.Vector3(11, 1, 5), r: 1.8 },
  ];
  let best = null, bestD = 1e9;
  for (const tg of targets) {
    const d = _ray.ray.distanceToPoint(tg.pos);
    if (d < tg.r && d < bestD) { best = tg; bestD = d; }
  }
  if (best) return { type: best.type };
  return null;
}

export function toScreen(view, vec3) {
  _v.copy(vec3).project(view.camera);
  const rect = view.renderer.domElement.getBoundingClientRect();
  return {
    x: rect.left + ((_v.x + 1) / 2) * rect.width,
    y: rect.top + ((1 - _v.y) / 2) * rect.height,
    visible: _v.z < 1,
  };
}
