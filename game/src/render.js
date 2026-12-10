// Golden Acres 3D — Three.js renderer (fresh for v6).
// Readable isometric farm: steep camera, clear plot borders, crops that read
// by size + colour at every growth stage. No external assets, no network.
// three.min.js (r128, UMD) is loaded by a classic <script> in index.html,
// so the renderer uses the global THREE here.

const THREE = window.THREE;
import { GRID_COLS, GRID_ROWS, PLOT, GAP, CROPS, SEASON_TINT, SEASON_SKY } from './config.js';

const LAMB = (c, e) => new THREE.MeshLambertMaterial({ color: c, emissive: e || 0x000000 });
const SOIL_TILLED = 0x6b4423, SOIL_WET = 0x4a2c14, SOIL_IDLE = 0x7fae56;
let currentSeason = 'Spring';

export function createRenderer(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(SEASON_SKY.Spring);
  scene.fog = new THREE.Fog(0x8ec9ee, 34, 60);
  const camera = new THREE.PerspectiveCamera(52, 1, 0.1, 120);
  // Steep, readable angle: farm fills the middle band, decorations at the corners.
  camera.position.set(0, 20.5, 13.8);
  camera.lookAt(0, 0, -0.9);

  const hemi = new THREE.HemisphereLight(0xcfe8ff, 0x8a9a6a, 0.95);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff2cc, 1.05);
  sun.position.set(8, 16, 7);
  scene.add(sun);
  const moonLight = new THREE.DirectionalLight(0x9fb8ff, 0);
  moonLight.position.set(-6, 14, -8);
  scene.add(moonLight);

  // ---- ground ----
  const ground = new THREE.Mesh(new THREE.CircleGeometry(26, 48), LAMB(0x86c95e));
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);
  // soft grass patches for depth
  for (let i = 0; i < 26; i++) {
    const a = (i * 2.39996) % (Math.PI * 2), r = 7 + ((i * 37) % 16);
    const p = new THREE.Mesh(new THREE.CircleGeometry(0.9 + ((i * 13) % 10) / 12, 12), LAMB(i % 2 ? 0x7cbc55 : 0x90d166));
    p.rotation.x = -Math.PI / 2;
    p.position.set(Math.cos(a) * r, 0.01, Math.sin(a) * r - 1);
    scene.add(p);
  }
  // dirt path from the bottom edge to the farm
  const path = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 7.5), LAMB(0xd9b380));
  path.rotation.x = -Math.PI / 2;
  path.position.set(0, 0.02, 7.6);
  scene.add(path);

  // ---- farm plots ----
  const gridW = GRID_COLS * PLOT + (GRID_COLS - 1) * GAP;
  const gridD = GRID_ROWS * PLOT + (GRID_ROWS - 1) * GAP;
  const x0 = -gridW / 2 + PLOT / 2, z0 = -gridD / 2 + PLOT / 2;
  const plotMeshes = [], cropGroups = [], wetSheen = [];
  const plotGeo = new THREE.BoxGeometry(PLOT, 0.22, PLOT);
  for (let r = 0; r < GRID_ROWS; r++) {
    for (let c = 0; c < GRID_COLS; c++) {
      const x = x0 + c * (PLOT + GAP), z = z0 + r * (PLOT + GAP);
      const m = new THREE.Mesh(plotGeo, LAMB(SOIL_IDLE));
      m.position.set(x, 0.11, z);
      m.userData = { plot: r * GRID_COLS + c };
      scene.add(m);
      plotMeshes.push(m);
      // wet sheen (hidden unless watered)
      const sheen = new THREE.Mesh(new THREE.PlaneGeometry(PLOT * 0.92, PLOT * 0.92), new THREE.MeshLambertMaterial({ color: 0x3f6fb5, transparent: true, opacity: 0.28 }));
      sheen.rotation.x = -Math.PI / 2;
      sheen.position.set(x, 0.235, z);
      sheen.visible = false;
      scene.add(sheen);
      wetSheen.push(sheen);
      // crop holder
      const g = new THREE.Group();
      g.position.set(x, 0.22, z);
      scene.add(g);
      cropGroups.push(g);
    }
  }
  // crisp plot rims so the 6x4 grid reads at a glance
  const rimMat = LAMB(0x5d3a1a);
  for (let r = 0; r < GRID_ROWS; r++) {
    for (let c = 0; c < GRID_COLS; c++) {
      const x = x0 + c * (PLOT + GAP), z = z0 + r * (PLOT + GAP);
      const rim = new THREE.Mesh(new THREE.BoxGeometry(PLOT + 0.1, 0.06, PLOT + 0.1), rimMat);
      rim.position.set(x, 0.03, z);
      scene.add(rim);
    }
  }

  // ---- pond (bottom-left) ----
  const pond = new THREE.Group();
  pond.position.set(-6.6, 0, 2.8);
  const water = new THREE.Mesh(new THREE.CircleGeometry(1.9, 28), new THREE.MeshLambertMaterial({ color: 0x3f9fd8, emissive: 0x0d3a5c }));
  water.rotation.x = -Math.PI / 2; water.position.y = 0.06;
  pond.add(water);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const stone = new THREE.Mesh(new THREE.SphereGeometry(0.22 + (i % 3) * 0.05, 8, 6), LAMB(0xb9b3a4));
    stone.position.set(Math.cos(a) * 1.95, 0.08, Math.sin(a) * 1.95);
    stone.scale.y = 0.6;
    pond.add(stone);
  }
  for (let i = 0; i < 5; i++) { // reeds
    const reed = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.05, 0.9 + i * 0.08, 5), LAMB(0x3f7a2e));
    const a = 0.6 + i * 0.9;
    reed.position.set(Math.cos(a) * 1.7, 0.5, Math.sin(a) * 1.7);
    reed.rotation.z = (i % 2 ? 0.14 : -0.1);
    pond.add(reed);
  }
  scene.add(pond);
  const fishes = [];
  const fishCols = [0xff8c42, 0xf5f5f5, 0xffd23f];
  for (let i = 0; i < 3; i++) {
    const f = new THREE.Group();
    const body = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.55, 8), LAMB(fishCols[i]));
    body.rotation.x = Math.PI / 2; body.rotation.z = 0;
    body.scale.set(1, 1, 0.55);
    f.add(body);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.25, 4), LAMB(fishCols[i]));
    tail.rotation.x = -Math.PI / 2; tail.position.z = -0.35;
    f.add(tail);
    f.position.y = 0.09;
    pond.add(f);
    fishes.push({ g: f, a: i * 2.1, r: 0.9 + i * 0.28, sp: 0.5 + i * 0.16 });
  }

  // ---- windmill (top-right) ----
  const mill = new THREE.Group();
  mill.position.set(6.4, 0, -3.4);
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.45, 3.4, 10), LAMB(0xf2e8d5));
  tower.position.y = 1.7;
  mill.add(tower);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(1.35, 1.25, 10), LAMB(0x8a4b2a));
  roof.position.y = 4.05;
  mill.add(roof);
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.1, 0.12), LAMB(0x5d3a1a));
  door.position.set(0, 0.55, 1.42);
  mill.add(door);
  const win = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.1), LAMB(0x2c4a6b));
  win.position.set(0, 2.4, 1.28);
  mill.add(win);
  const hub = new THREE.Group();
  hub.position.set(0, 3.1, 1.5);
  for (let i = 0; i < 4; i++) {
    const blade = new THREE.Group();
    const spar = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.3, 0.06), LAMB(0x6b4423));
    spar.position.y = 1.15;
    blade.add(spar);
    const sail = new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.7, 0.03), LAMB(0xf7f3e8));
    sail.position.set(0.32, 1.35, 0.02);
    blade.add(sail);
    blade.rotation.z = (i * Math.PI) / 2;
    hub.add(blade);
  }
  mill.add(hub);
  const millShadow = new THREE.Mesh(new THREE.CircleGeometry(1.9, 20), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.14 }));
  millShadow.rotation.x = -Math.PI / 2; millShadow.position.y = 0.02;
  mill.add(millShadow);
  scene.add(mill);

  // ---- saung (top-left) ----
  const saung = new THREE.Group();
  saung.position.set(-6.6, 0, -3.2);
  const postMat = LAMB(0x6b4423);
  [[-1.1, -0.8], [1.1, -0.8], [-1.1, 0.8], [1.1, 0.8]].forEach(([x, z]) => {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 1.7, 6), postMat);
    p.position.set(x, 0.85, z);
    saung.add(p);
  });
  const floor = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.14, 2.0), LAMB(0x9a6b3f));
  floor.position.y = 0.12;
  saung.add(floor);
  const sRoof = new THREE.Mesh(new THREE.ConeGeometry(2.15, 1.25, 4), LAMB(0xd9a441));
  sRoof.position.y = 2.35; sRoof.rotation.y = Math.PI / 4;
  saung.add(sRoof);
  const bench = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.12, 0.5), LAMB(0x7a4a21));
  bench.position.set(0, 0.55, 0.45);
  saung.add(bench);
  const table = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.08, 0.6), LAMB(0x8a5a2e));
  table.position.set(0, 0.6, -0.35);
  saung.add(table);
  const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.55, 0.12), postMat);
  leg.position.set(0, 0.32, -0.35);
  saung.add(leg);
  const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), new THREE.MeshLambertMaterial({ color: 0xffc94d, emissive: 0xcc7a00 }));
  lantern.position.set(0.9, 1.55, 0.3);
  saung.add(lantern);
  scene.add(saung);

  // ---- well (right) ----
  const well = new THREE.Group();
  well.position.set(6.9, 0, 2.5);
  const wBase = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.85, 0.9, 10), LAMB(0x9a9a92));
  wBase.position.y = 0.45;
  well.add(wBase);
  const wWater = new THREE.Mesh(new THREE.CircleGeometry(0.6, 14), LAMB(0x2c6ea8));
  wWater.rotation.x = -Math.PI / 2; wWater.position.y = 0.92;
  well.add(wWater);
  [[-0.7, 0], [0.7, 0]].forEach(([x]) => {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.5, 6), postMat);
    p.position.set(x, 1.4, 0);
    well.add(p);
  });
  const wRoof = new THREE.Mesh(new THREE.ConeGeometry(1.05, 0.7, 4), LAMB(0x8a4b2a));
  wRoof.position.y = 2.4; wRoof.rotation.y = Math.PI / 4;
  well.add(wRoof);
  scene.add(well);

  // ---- trees (frame the field, kept off the grid) ----
  const treeSpots = [[-10.6, -0.6], [10.7, -0.8], [-5.2, -6.9], [5.4, -6.9], [0.2, -7.6], [-11, 5.6], [11, 5.4], [-9.8, -5.6], [9.9, -5.8]];
  treeSpots.forEach(([x, z], i) => {
    const t = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 1.1, 6), LAMB(0x6b4423));
    trunk.position.y = 0.55;
    t.add(trunk);
    const c1 = new THREE.Mesh(new THREE.SphereGeometry(0.95, 10, 8), LAMB(i % 2 ? 0x4e8f3a : 0x5da244));
    c1.position.y = 1.7;
    t.add(c1);
    const c2 = new THREE.Mesh(new THREE.SphereGeometry(0.6, 9, 7), LAMB(0x6db34e));
    c2.position.set(0.35, 2.35, 0.15);
    t.add(c2);
    const sh = new THREE.Mesh(new THREE.CircleGeometry(1.1, 14), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.12 }));
    sh.rotation.x = -Math.PI / 2; sh.position.y = 0.02;
    t.add(sh);
    t.position.set(x, 0, z);
    scene.add(t);
  });

  // ---- clouds, sun, moon, stars ----
  const clouds = [];
  for (let i = 0; i < 4; i++) {
    const cl = new THREE.Group();
    [[0, 0, 0, 1.4], [1.2, 0.2, 0.3, 1.0], [-1.1, 0.1, -0.2, 0.9]].forEach(([x, y, z, s]) => {
      const b = new THREE.Mesh(new THREE.SphereGeometry(s, 10, 8), new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.92 }));
      b.position.set(x, y, z); b.scale.y = 0.55;
      cl.add(b);
    });
    cl.position.set(-14 + i * 9, 11 + (i % 2), -10 - i * 2);
    scene.add(cl);
    clouds.push(cl);
  }
  const sunBall = new THREE.Mesh(new THREE.SphereGeometry(1.1, 14, 10), new THREE.MeshBasicMaterial({ color: 0xffdf5e }));
  sunBall.position.set(10, 15, -14);
  scene.add(sunBall);
  const moonBall = new THREE.Mesh(new THREE.SphereGeometry(0.85, 14, 10), new THREE.MeshBasicMaterial({ color: 0xf2f0e0 }));
  moonBall.position.set(-11, 14, -13);
  moonBall.visible = false;
  scene.add(moonBall);
  const starGeo = new THREE.BufferGeometry();
  const starPos = [];
  for (let i = 0; i < 220; i++) starPos.push((Math.random() - 0.5) * 60, 9 + Math.random() * 14, -8 - Math.random() * 22);
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3));
  const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.22 }));
  stars.visible = false;
  scene.add(stars);

  // ---- rain ----
  const RAIN_N = 260;
  const rainGeo = new THREE.BufferGeometry();
  const rainPos = new Float32Array(RAIN_N * 6);
  const rainSeeds = [];
  for (let i = 0; i < RAIN_N; i++) {
    rainSeeds.push({ x: (Math.random() - 0.5) * 24, y: Math.random() * 12, z: (Math.random() - 0.5) * 20 - 1 });
  }
  const rain = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({ color: 0x9ec8e8, transparent: true, opacity: 0.55 }));
  rain.visible = false;
  rain.frustumCulled = false;
  scene.add(rain);

  // ---- farmer ----
  const farmer = new THREE.Group();
  const fBody = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.32, 0.62, 10), LAMB(0x3a7bd5));
  fBody.position.y = 0.72;
  farmer.add(fBody);
  const fHead = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), LAMB(0xf2c297));
  fHead.position.y = 1.18;
  farmer.add(fHead);
  const hatBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.05, 14), LAMB(0xe8c95a));
  hatBrim.position.y = 1.36;
  farmer.add(hatBrim);
  const hatTop = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.3, 12), LAMB(0xd9b13c));
  hatTop.position.y = 1.52;
  farmer.add(hatTop);
  const legL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.42, 0.14), LAMB(0x5d3a1a));
  legL.position.set(-0.12, 0.21, 0);
  farmer.add(legL);
  const legR = legL.clone();
  legR.position.x = 0.12;
  farmer.add(legR);
  const armL = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.4, 0.11), LAMB(0x3a7bd5));
  armL.position.set(-0.34, 0.85, 0);
  farmer.add(armL);
  const armR = armL.clone();
  armR.position.x = 0.34;
  farmer.add(armR);
  const fShadow = new THREE.Mesh(new THREE.CircleGeometry(0.42, 14), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.16 }));
  fShadow.rotation.x = -Math.PI / 2; fShadow.position.y = 0.02;
  farmer.add(fShadow);
  farmer.position.set(0, 0, 6.4);
  scene.add(farmer);

  // ---- crow ----
  const crow = new THREE.Group();
  const cBody = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 8), LAMB(0x1a1a22));
  cBody.scale.set(1, 0.85, 1.5);
  crow.add(cBody);
  const cHead = new THREE.Mesh(new THREE.SphereGeometry(0.17, 9, 7), LAMB(0x1a1a22));
  cHead.position.set(0, 0.2, 0.42);
  crow.add(cHead);
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.28, 6), LAMB(0xffa726));
  beak.rotation.x = Math.PI / 2; beak.position.set(0, 0.18, 0.68);
  crow.add(beak);
  const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.04, 0.55), LAMB(0x2c2c38));
  wingL.position.set(-0.3, 0.08, 0);
  crow.add(wingL);
  const wingR = wingL.clone();
  wingR.position.x = 0.3;
  crow.add(wingR);
  // generous invisible hit sphere so the crow is easy to click
  const hit = new THREE.Mesh(new THREE.SphereGeometry(0.85, 8, 6), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
  crow.add(hit);
  crow.visible = false;
  scene.add(crow);

  // ---- sprinkler posts (hidden until bought) ----
  const sprinklers = [];
  [[-gridW / 2 - 0.9, -gridD / 2 - 0.9], [gridW / 2 + 0.9, -gridD / 2 - 0.9]].forEach(([x, z]) => {
    const s = new THREE.Group();
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 1.0, 8), LAMB(0x4a7a3a));
    post.position.y = 0.5;
    s.add(post);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), LAMB(0x2c6ea8));
    head.position.y = 1.05;
    s.add(head);
    s.position.set(x, 0, z);
    s.visible = false;
    scene.add(s);
    sprinklers.push(s);
  });

  // ---- particles (harvest bursts + golden sparkles) ----
  const bursts = [];
  function burst(x, z, color) {
    const g = new THREE.Group();
    for (let i = 0; i < 10; i++) {
      const p = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 5), new THREE.MeshBasicMaterial({ color }));
      const a = (i / 10) * Math.PI * 2;
      p.position.set(Math.cos(a) * 0.2, 0.3, Math.sin(a) * 0.2);
      p.userData = { vx: Math.cos(a) * 1.6, vy: 2.2 + (i % 3) * 0.5, vz: Math.sin(a) * 1.6, life: 0.7 };
      g.add(p);
    }
    g.position.set(x, 0.2, z);
    scene.add(g);
    bursts.push(g);
  }
  const sparkles = [];
  function goldenRing(x, z) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.07, 8, 24), new THREE.MeshBasicMaterial({ color: 0xffd700 }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, 0.26, z);
    scene.add(ring);
    const sp = [];
    for (let i = 0; i < 6; i++) {
      const s = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 5), new THREE.MeshBasicMaterial({ color: 0xffe97a }));
      sp.push(s);
      scene.add(s);
    }
    sparkles.push({ ring, sp, x, z, a: 0 });
    return sparkles[sparkles.length - 1];
  }

  // ---- crop visuals ----
  function cropMesh(key, stage, golden) {
    const g = new THREE.Group();
    const c = CROPS[key];
    const leaf = golden ? 0xffd700 : 0x4e9a35;
    const leafDark = golden ? 0xd9a800 : 0x3c7a28;
    const fruit = golden ? 0xffd700 : c.fruit;
    if (stage === 0) {
      for (let i = -1; i <= 1; i++) {
        const s = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.32, 6), LAMB(leaf));
        s.position.set(i * 0.22, 0.16, (i % 2) * 0.12);
        g.add(s);
      }
    } else if (stage === 1) {
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.5, 6), LAMB(leafDark));
      stem.position.y = 0.25;
      g.add(stem);
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        const lf = new THREE.Mesh(new THREE.SphereGeometry(0.16, 7, 5), LAMB(leaf));
        lf.scale.set(1, 0.45, 0.6);
        lf.position.set(Math.cos(a) * 0.2, 0.42, Math.sin(a) * 0.2);
        g.add(lf);
      }
    } else if (stage === 2) {
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const lf = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 6), LAMB(i % 2 ? leaf : leafDark));
        lf.scale.set(1, 0.6, 0.8);
        lf.position.set(Math.cos(a) * 0.26, 0.42, Math.sin(a) * 0.26);
        g.add(lf);
      }
      const bud = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), LAMB(fruit));
      bud.position.y = 0.62;
      g.add(bud);
    } else {
      if (key === 'wheat') {
        for (let i = 0; i < 7; i++) {
          const a = (i / 7) * Math.PI * 2;
          const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.85, 5), LAMB(0xc99a2e));
          stalk.position.set(Math.cos(a) * 0.28, 0.45, Math.sin(a) * 0.28);
          stalk.rotation.z = Math.cos(a) * 0.12;
          g.add(stalk);
          const head = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.3, 0.12), LAMB(fruit));
          head.position.set(Math.cos(a) * 0.31, 0.92, Math.sin(a) * 0.31);
          g.add(head);
        }
      } else if (key === 'pumpkin') {
        const p = new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 9), LAMB(fruit));
        p.scale.y = 0.75;
        p.position.y = 0.38;
        g.add(p);
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.25, 6), LAMB(0x3c7a28));
        stem.position.y = 0.78;
        g.add(stem);
        for (let i = 0; i < 3; i++) {
          const lf = new THREE.Mesh(new THREE.SphereGeometry(0.2, 7, 5), LAMB(leaf));
          lf.scale.set(1, 0.4, 0.7);
          lf.position.set((i - 1) * 0.4, 0.18, -0.35);
          g.add(lf);
        }
      } else {
        for (let i = 0; i < 4; i++) {
          const a = (i / 4) * Math.PI * 2 + 0.4;
          const lf = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), LAMB(leaf));
          lf.scale.set(1, 0.5, 0.7);
          lf.position.set(Math.cos(a) * 0.3, 0.35, Math.sin(a) * 0.3);
          g.add(lf);
        }
        const n = key === 'berry' ? 5 : 3;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2;
          const f = new THREE.Mesh(new THREE.SphereGeometry(key === 'carrot' ? 0.14 : 0.19, 9, 7), LAMB(fruit));
          f.position.set(Math.cos(a) * 0.24, 0.62, Math.sin(a) * 0.24);
          g.add(f);
        }
        if (key === 'carrot') {
          for (let i = 0; i < 3; i++) {
            const top = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.35, 6), LAMB(leaf));
            top.position.set((i - 1) * 0.2, 0.85, 0);
            g.add(top);
          }
        }
      }
    }
    return g;
  }

  // ---- API ----
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  function plotIndexAt(clientX, clientY) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(plotMeshes, false)[0];
    return hit ? hit.object.userData.plot : -1;
  }
  function pickAt(clientX, clientY, objects) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    return ray.intersectObjects(objects, true).length > 0;
  }
  function screenPos(v3) {
    const v = v3.clone().project(camera);
    const r = canvas.getBoundingClientRect();
    return { x: (v.x * 0.5 + 0.5) * r.width + r.left, y: (-v.y * 0.5 + 0.5) * r.height + r.top, behind: v.z > 1 };
  }
  function screenXYZ(x, y, z) {
    return screenPos(new THREE.Vector3(x, y, z));
  }
  function plotPos(i) {
    const m = plotMeshes[i];
    return new THREE.Vector3(m.position.x, 0.4, m.position.z);
  }

  let time = 0;
  function resize() {
    const w = canvas.clientWidth || window.innerWidth, h = canvas.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  return {
    scene, camera, renderer,
    plotMeshes, cropGroups, wetSheen, pond, mill, saung, well, crow, farmer,
    hub,
    plotPos, plotIndexAt, pickAt, screenPos, screenXYZ, resize,
    setPlot(i, tilled, watered) {
      plotMeshes[i].material.color.setHex(!tilled ? SOIL_IDLE : watered ? SOIL_WET : SOIL_TILLED);
      wetSheen[i].visible = !!watered;
    },
    setCrop(i, key, stage, golden) {
      const g = cropGroups[i];
      while (g.children.length) g.remove(g.children[0]);
      if (!key) return;
      g.add(cropMesh(key, stage, golden));
      if (golden) goldenRing(plotMeshes[i].position.x, plotMeshes[i].position.z);
    },
    clearGoldenRings() {
      sparkles.forEach((s) => { scene.remove(s.ring); s.sp.forEach((p) => scene.remove(p)); });
      sparkles.length = 0;
    },
    burstAt(i, color) { const p = plotMeshes[i].position; burst(p.x, p.z, color); },
    setSprinklers(on) { sprinklers.forEach((s) => { s.visible = on; }); },
    setRain(on) { rain.visible = on; },
    setSeason(s) {
      currentSeason = s;
      scene.background.setHex(SEASON_SKY[s]);
      scene.fog.color.setHex(SEASON_SKY[s]);
      ground.material.color.setHex(SEASON_TINT[s]);
    },
    setDayNight(t, raining) { // t: 0 dawn .. 1 dusk
      const day = Math.sin(Math.min(Math.max(t, 0), 1) * Math.PI); // 0 at edges, 1 midday
      sun.intensity = 0.25 + day * 0.85;
      hemi.intensity = 0.45 + day * 0.55;
      moonLight.intensity = day < 0.15 ? 0.5 : 0;
      sunBall.visible = day > 0.1;
      moonBall.visible = day <= 0.1;
      stars.visible = day < 0.08;
      sunBall.position.set(10 - t * 20, 6 + day * 11, -14);
      if (raining) scene.background.setHex(0x7d99ad);
      else scene.background.setHex(SEASON_SKY[currentSeason]);
    },
    update(dt, state) {
      time += dt;
      hub.rotation.z -= dt * 0.9;
      fishes.forEach((f) => {
        f.a += dt * f.sp;
        f.g.position.set(Math.cos(f.a) * f.r, 0.09, Math.sin(f.a) * f.r);
        f.g.rotation.y = -f.a - Math.PI / 2;
      });
      clouds.forEach((c, i) => { c.position.x += dt * (0.12 + i * 0.03); if (c.position.x > 18) c.position.x = -18; });
      // crop sway
      for (let i = 0; i < cropGroups.length; i++) {
        const g = cropGroups[i];
        if (g.children.length) g.rotation.z = Math.sin(time * 1.6 + i * 1.7) * 0.03;
      }
      // rain fall
      if (rain.visible) {
        for (let i = 0; i < RAIN_N; i++) {
          const s = rainSeeds[i];
          s.y -= dt * 9;
          if (s.y < 0) { s.y = 12; s.x = (Math.random() - 0.5) * 24; s.z = (Math.random() - 0.5) * 20 - 1; }
          rainPos[i * 6] = s.x; rainPos[i * 6 + 1] = s.y; rainPos[i * 6 + 2] = s.z;
          rainPos[i * 6 + 3] = s.x; rainPos[i * 6 + 4] = s.y - 0.7; rainPos[i * 6 + 5] = s.z;
        }
        rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
      }
      // bursts
      for (let i = bursts.length - 1; i >= 0; i--) {
        const g = bursts[i];
        let alive = false;
        g.children.forEach((p) => {
          p.userData.life -= dt;
          if (p.userData.life > 0) {
            alive = true;
            p.position.x += p.userData.vx * dt;
            p.position.y += p.userData.vy * dt;
            p.position.z += p.userData.vz * dt;
            p.userData.vy -= 6 * dt;
          } else p.visible = false;
        });
        if (!alive) { scene.remove(g); bursts.splice(i, 1); }
      }
      // golden sparkles orbit
      sparkles.forEach((s) => {
        s.a += dt * 1.8;
        s.sp.forEach((p, j) => {
          const a = s.a + (j / s.sp.length) * Math.PI * 2;
          p.position.set(s.x + Math.cos(a) * 0.7, 0.6 + Math.sin(time * 3 + j) * 0.15, s.z + Math.sin(a) * 0.7);
        });
      });
      // farmer walk bob is driven by main.js via farmer position; keep shadow glued
      renderer.render(scene, camera);
    },
  };
}
