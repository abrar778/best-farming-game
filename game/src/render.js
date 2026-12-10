// Golden Acres 3D — Three.js scene (fresh, written for v5).
// Low-poly 3D farm: soil plots, crops, farmer, pond with fish, windmill, saung,
// well, trees, sky/sun/moon/stars, rain, crow, coin bursts and sparkles.
// No external assets: every mesh is built from Three.js primitives.
(function () {
  'use strict';

  var CFG = window.GA_CONFIG;
  var THREE = window.THREE;

  var scene, camera, renderer, clock;
  var sunLight, ambLight, sunMesh, moonMesh, stars, rainPts, rainVel;
  var plotGroups = [];      // [r][c] -> {soil, furrows, cropGroup}
  var farmer, farmerParts = {};
  var crowGroup = null, crowWings = [], crowMark = null;
  var pondMesh, fishes = [], windmillBlades = null, saungGroup, wellGroup;
  var sprinklerPosts = [], sprayPts = null, sprayVel = [];
  var bursts = [], sparkles = [];
  var highlightRing;
  var clickables = [];
  var timeOfDay = 0.3;     // 0..1 across the day
  var raining = false;
  var season = 'Spring';
  var elapsed = 0;

  function mat(color, opts) {
    var o = opts || {};
    return new THREE.MeshLambertMaterial({ color: color, transparent: !!o.transparent, opacity: o.opacity !== undefined ? o.opacity : 1, emissive: o.emissive || 0x000000 });
  }

  function box(w, h, d, color, x, y, z) {
    var m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color));
    m.position.set(x, y, z);
    return m;
  }

  function cyl(rt, rb, h, color, x, y, z, seg) {
    var m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg || 8), mat(color));
    m.position.set(x, y, z);
    return m;
  }

  function sph(r, color, x, y, z, sx, sy, sz) {
    var m = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), mat(color));
    m.position.set(x, y, z);
    if (sx) m.scale.set(sx, sy, sz);
    return m;
  }

  function cone(r, h, color, x, y, z, seg) {
    var m = new THREE.Mesh(new THREE.ConeGeometry(r, h, seg || 8), mat(color));
    m.position.set(x, y, z);
    return m;
  }

  // ---- plot / crop building -------------------------------------------------

  function plotWorld(r, c) {
    return { x: (c - (CFG.COLS - 1) / 2) * 2.0, z: (r - (CFG.ROWS - 1) / 2) * 2.0 };
  }

  function buildCropMesh(type, stage) {
    // stage 0..3 (float). Returns a group scaled by growth.
    var g = new THREE.Group();
    var def = CFG.CROPS[type];
    var s = 0.35 + Math.min(stage, 3) * 0.22;
    if (type === 'wheat') {
      for (var i = 0; i < 5; i++) {
        var a = (i / 5) * Math.PI * 2;
        var stalk = cyl(0.03, 0.045, 0.95, stage >= 3 ? 0xe8c832 : 0x8fbf5a, Math.cos(a) * 0.22, 0.48, Math.sin(a) * 0.22, 5);
        var tip = cone(0.07, 0.28, stage >= 3 ? 0xd9a41f : 0xa8d06a, Math.cos(a) * 0.22, 1.05, Math.sin(a) * 0.22, 5);
        g.add(stalk); g.add(tip);
      }
    } else if (type === 'carrot') {
      for (var j = 0; j < 3; j++) {
        var leaf = cone(0.09, 0.5, def.leaf, (j - 1) * 0.18, 0.42, (j % 2) * 0.14 - 0.07, 5);
        leaf.rotation.z = (j - 1) * 0.35;
        g.add(leaf);
      }
      g.add(cone(0.16, 0.35, def.color, 0, 0.12, 0, 6));
    } else if (type === 'tomato') {
      g.add(sph(0.34, def.leaf, 0, 0.28, 0, 1, 0.75, 1));
      g.add(sph(0.16, def.color, -0.16, 0.5, 0.1));
      g.add(sph(0.16, def.color, 0.18, 0.52, -0.08));
      g.add(sph(0.14, def.color, 0.02, 0.48, 0.2));
    } else if (type === 'berry') {
      g.add(cyl(0.05, 0.07, 0.55, 0x3d6b2a, 0, 0.28, 0, 5));
      var offs = [[-0.16, 0.55, 0.05], [0.16, 0.58, -0.05], [0, 0.66, 0.12], [-0.05, 0.6, -0.16], [0.12, 0.52, 0.14]];
      for (var k = 0; k < offs.length; k++) g.add(sph(0.13, def.color, offs[k][0], offs[k][1], offs[k][2]));
    } else if (type === 'pumpkin') {
      var p = sph(0.42, def.color, 0, 0.3, 0, 1, 0.72, 1);
      g.add(p);
      g.add(cyl(0.05, 0.07, 0.22, 0x4e7a2a, 0, 0.6, 0, 5));
      g.add(box(0.5, 0.04, 0.1, 0x4e7a2a, 0.1, 0.62, 0));
    }
    g.scale.setScalar(s);
    return g;
  }

  function makePlot(r, c) {
    var p = plotWorld(r, c);
    var g = new THREE.Group();
    g.position.set(p.x, 0, p.z);
    var soil = box(1.7, 0.22, 1.7, 0x6b4a2b, 0, 0.11, 0);
    soil.userData = { kind: 'plot', r: r, c: c };
    g.add(soil);
    var furrows = new THREE.Group();
    for (var i = -1; i <= 1; i++) furrows.add(box(1.5, 0.03, 0.14, 0x54371f, 0, 0.23, i * 0.5));
    furrows.visible = false;
    g.add(furrows);
    var cropGroup = new THREE.Group();
    cropGroup.position.y = 0.22;
    g.add(cropGroup);
    var water = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.6), new THREE.MeshLambertMaterial({ color: 0x3f7fd2, transparent: true, opacity: 0.45 }));
    water.rotation.x = -Math.PI / 2;
    water.position.y = 0.24;
    water.visible = false;
    g.add(water);
    var goldRing = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.05, 6, 20), new THREE.MeshBasicMaterial({ color: 0xffd700 }));
    goldRing.rotation.x = Math.PI / 2;
    goldRing.position.y = 0.28;
    goldRing.visible = false;
    g.add(goldRing);
    scene.add(g);
    clickables.push(soil);
    return { group: g, soil: soil, furrows: furrows, cropGroup: cropGroup, water: water, goldRing: goldRing };
  }

  // ---- landmarks ------------------------------------------------------------

  function makePond() {
    var g = new THREE.Group();
    g.position.set(-8.6, 0, 4.2);
    var rim = new THREE.Mesh(new THREE.CircleGeometry(2.9, 24), mat(0x8a7a5a));
    rim.rotation.x = -Math.PI / 2; rim.position.y = 0.02;
    g.add(rim);
    pondMesh = new THREE.Mesh(new THREE.CircleGeometry(2.6, 24), new THREE.MeshLambertMaterial({ color: 0x2f7fc9, transparent: true, opacity: 0.88 }));
    pondMesh.rotation.x = -Math.PI / 2; pondMesh.position.y = 0.06;
    pondMesh.userData = { kind: 'pond' };
    g.add(pondMesh);
    for (var i = 0; i < 10; i++) {
      var a = (i / 10) * Math.PI * 2;
      g.add(sph(0.22, 0x9a938a, Math.cos(a) * 2.75, 0.12, Math.sin(a) * 2.75));
    }
    // reeds
    for (var j = 0; j < 4; j++) {
      var rx = Math.cos(j * 1.7) * 2.4, rz = Math.sin(j * 1.7) * 2.4;
      g.add(cyl(0.03, 0.05, 0.9, 0x4e9a3d, rx, 0.45, rz, 5));
      g.add(cone(0.07, 0.3, 0x8a6b3a, rx, 0.95, rz, 5));
    }
    scene.add(g);
    clickables.push(pondMesh);
    // fish: 3 swimmers
    var colors = [0xff8c42, 0xffffff, 0xffd23f];
    for (var f = 0; f < 3; f++) {
      var fish = new THREE.Group();
      var body = sph(0.22, colors[f], 0, 0, 0, 1.6, 0.7, 0.7);
      var tail = cone(0.14, 0.3, colors[f], -0.42, 0, 0, 4);
      tail.rotation.z = Math.PI / 2;
      fish.add(body); fish.add(tail);
      fish.position.y = 0.1;
      scene.add(fish);
      fishes.push({ group: fish, angle: (f / 3) * Math.PI * 2, radius: 1.1 + f * 0.45, speed: 0.5 + f * 0.12, wiggle: 0 });
    }
  }

  function makeWindmill() {
    var g = new THREE.Group();
    g.position.set(8.6, 0, -5.2);
    g.add(cyl(1.0, 1.5, 5.0, 0xe8dcc0, 0, 2.5, 0, 10));
    g.add(cyl(1.05, 1.05, 0.3, 0x8a6b3a, 0, 0.4, 0, 10));
    g.add(cone(1.35, 1.6, 0xb05a2a, 0, 5.8, 0, 10));
    var door = box(0.9, 1.5, 0.15, 0x6b4a2b, 0, 0.75, 1.45);
    g.add(door);
    var win = box(0.5, 0.5, 0.12, 0xffe9a8, 0, 3.2, 1.42);
    win.userData = {};
    g.add(win);
    // blades on the +z face (toward the camera)
    var hub = new THREE.Group();
    hub.position.set(0, 4.6, 1.15);
    hub.add(sph(0.28, 0x6b4a2b, 0, 0, 0));
    windmillBlades = new THREE.Group();
    for (var i = 0; i < 4; i++) {
      var blade = new THREE.Group();
      var arm = box(0.16, 2.3, 0.1, 0x8a6b3a, 0, 1.15, 0);
      var sail = box(0.85, 1.5, 0.05, 0xf5e9c8, 0.42, 1.35, 0.02);
      blade.add(arm); blade.add(sail);
      blade.rotation.z = (i / 4) * Math.PI * 2;
      windmillBlades.add(blade);
    }
    hub.add(windmillBlades);
    g.add(hub);
    scene.add(g);
  }

  function makeSaung() {
    var g = new THREE.Group();
    g.position.set(-8.6, 0, -5.0);
    g.add(box(3.0, 0.18, 2.6, 0x9a7a4a, 0, 0.35, 0));
    var postPos = [[-1.3, -1.1], [1.3, -1.1], [-1.3, 1.1], [1.3, 1.1]];
    for (var i = 0; i < 4; i++) g.add(cyl(0.11, 0.13, 2.3, 0x7a5a30, postPos[i][0], 1.5, postPos[i][1], 6));
    // thatched pyramid roof (4-sided cone, straw colour)
    var roof = cone(2.5, 1.5, 0xd9b95a, 0, 3.4, 0, 4);
    roof.rotation.y = Math.PI / 4;
    roof.scale.set(1, 1, 0.85);
    g.add(roof);
    var ridge = box(0.25, 0.12, 1.6, 0xa8833a, 0, 4.15, 0);
    g.add(ridge);
    // bench + table
    g.add(box(1.6, 0.12, 0.45, 0x8a6b3a, -0.4, 0.75, 0.4));
    g.add(box(0.12, 0.4, 0.4, 0x6b4a2b, -1.1, 0.55, 0.4));
    g.add(box(0.12, 0.4, 0.4, 0x6b4a2b, 0.3, 0.55, 0.4));
    g.add(box(0.9, 0.1, 0.7, 0x8a6b3a, 0.8, 0.9, -0.5));
    g.add(box(0.1, 0.55, 0.1, 0x6b4a2b, 0.55, 0.6, -0.5));
    g.add(box(0.1, 0.55, 0.1, 0x6b4a2b, 1.05, 0.6, -0.5));
    // hanging lantern
    var lamp = sph(0.16, 0xffb347, 0, 2.5, 0.9);
    lamp.material = new THREE.MeshBasicMaterial({ color: 0xffc65c });
    g.add(lamp);
    g.add(cyl(0.02, 0.02, 0.5, 0x333333, 0, 2.8, 0.9, 4));
    g.userData = { kind: 'saung' };
    g.traverse(function (o) { o.userData.kind = 'saung'; });
    scene.add(g);
    saungGroup = g;
    clickables.push(g);
  }

  function makeWell() {
    var g = new THREE.Group();
    g.position.set(8.2, 0, 4.4);
    g.add(cyl(0.7, 0.8, 0.9, 0x9a9a9a, 0, 0.45, 0, 10));
    g.add(cyl(0.62, 0.62, 0.15, 0x2f7fc9, 0, 0.92, 0, 10));
    g.add(cyl(0.07, 0.07, 1.6, 0x7a5a30, -0.75, 1.2, 0, 5));
    g.add(cyl(0.07, 0.07, 1.6, 0x7a5a30, 0.75, 1.2, 0, 5));
    g.add(box(1.9, 0.12, 0.9, 0xb05a2a, 0, 2.05, 0));
    g.add(cyl(0.16, 0.16, 0.4, 0x8a6b3a, 0, 1.35, 0, 6));
    g.userData = { kind: 'well' };
    g.traverse(function (o) { o.userData.kind = 'well'; });
    scene.add(g);
    wellGroup = g;
    clickables.push(g);
  }

  function makeTrees() {
    var spots = [[-11.5, -1], [11.5, 0.5], [-11, 8], [11, 8.5], [0, -8.5], [-6, -8.8], [6.5, -8.5]];
    for (var i = 0; i < spots.length; i++) {
      var t = new THREE.Group();
      t.position.set(spots[i][0], 0, spots[i][1]);
      t.add(cyl(0.22, 0.3, 1.4, 0x6b4a2b, 0, 0.7, 0, 6));
      t.add(cone(1.3, 2.2, 0x3d7a3a, 0, 2.3, 0, 7));
      t.add(cone(0.95, 1.8, 0x4e9a3d, 0, 3.5, 0, 7));
      scene.add(t);
    }
  }

  function makeFarmer() {
    farmer = new THREE.Group();
    var legL = box(0.22, 0.5, 0.22, 0x3a4a6b, -0.14, 0.25, 0);
    var legR = box(0.22, 0.5, 0.22, 0x3a4a6b, 0.14, 0.25, 0);
    var body = box(0.62, 0.7, 0.4, 0x4a7ec2, 0, 0.85, 0);
    var armL = box(0.16, 0.55, 0.16, 0xf0c8a0, -0.4, 0.85, 0);
    var armR = box(0.16, 0.55, 0.16, 0xf0c8a0, 0.4, 0.85, 0);
    var head = sph(0.3, 0xf0c8a0, 0, 1.5, 0);
    var hatTop = cone(0.34, 0.35, 0xd9b95a, 0, 1.78, 0, 8);
    var hatBrim = cyl(0.55, 0.55, 0.05, 0xd9b95a, 0, 1.66, 0, 10);
    farmer.add(legL); farmer.add(legR); farmer.add(body); farmer.add(armL); farmer.add(armR);
    farmer.add(head); farmer.add(hatTop); farmer.add(hatBrim);
    farmerParts = { legL: legL, legR: legR, armL: armL, armR: armR };
    farmer.position.set(0, 0, 5.2);
    scene.add(farmer);
  }

  function makeSky() {
    // sun + moon + stars + rain
    sunMesh = sph(0.9, 0xffd23f, -14, 12, -14);
    sunMesh.material = new THREE.MeshBasicMaterial({ color: 0xffd23f });
    scene.add(sunMesh);
    moonMesh = sph(0.6, 0xe8ecf0, 12, 13, -12);
    moonMesh.material = new THREE.MeshBasicMaterial({ color: 0xdfe6ee });
    moonMesh.visible = false;
    scene.add(moonMesh);
    var starGeo = new THREE.BufferGeometry();
    var pos = [];
    for (var i = 0; i < 220; i++) {
      var a = Math.random() * Math.PI * 2, e = Math.random() * Math.PI * 0.45 + 0.08;
      pos.push(Math.cos(a) * Math.cos(e) * 60, Math.sin(e) * 60, Math.sin(a) * Math.cos(e) * 60);
    }
    starGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.35, transparent: true, opacity: 0 }));
    scene.add(stars);
    // rain
    var rGeo = new THREE.BufferGeometry();
    var rp = [];
    rainVel = [];
    for (var j = 0; j < 320; j++) {
      rp.push((Math.random() - 0.5) * 30, Math.random() * 16 + 2, (Math.random() - 0.5) * 24);
      rainVel.push(9 + Math.random() * 5);
    }
    rGeo.setAttribute('position', new THREE.Float32BufferAttribute(rp, 3));
    rainPts = new THREE.Points(rGeo, new THREE.PointsMaterial({ color: 0x7fb8e8, size: 0.14, transparent: true, opacity: 0.8 }));
    rainPts.visible = false;
    scene.add(rainPts);
  }

  function makeSprinklers() {
    var spots = [[-6.2, -4.2], [6.2, 4.2]];
    for (var i = 0; i < spots.length; i++) {
      var post = cyl(0.09, 0.12, 1.1, 0x888888, spots[i][0], 0.55, spots[i][1], 6);
      var head = sph(0.14, 0x3f7fd2, spots[i][0], 1.15, spots[i][1]);
      scene.add(post); scene.add(head);
      sprinklerPosts.push({ x: spots[i][0], z: spots[i][1], head: head });
    }
    var sGeo = new THREE.BufferGeometry();
    var sp = [];
    for (var k = 0; k < 90; k++) sp.push(0, 0, 0);
    sGeo.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
    sprayPts = new THREE.Points(sGeo, new THREE.PointsMaterial({ color: 0x9fd0ff, size: 0.12, transparent: true, opacity: 0.9 }));
    sprayPts.visible = false;
    scene.add(sprayPts);
    for (var m = 0; m < 90; m++) sprayVel.push({ a: Math.random() * Math.PI * 2, r: 0.5 + Math.random() * 2.2, h: 0 });
  }

  // ---- public API -----------------------------------------------------------

  function init(container) {
    clock = new THREE.Clock();
    renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.shadowMap.enabled = false;
    container.appendChild(renderer.domElement);

    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x9fd8ef);
    scene.fog = new THREE.Fog(0x9fd8ef, 34, 70);

    camera = new THREE.PerspectiveCamera(50, container.clientWidth / container.clientHeight, 0.1, 200);
    camera.position.set(0, 24, 21);
    camera.lookAt(0, 0, -1);

    ambLight = new THREE.AmbientLight(0xffffff, 0.75);
    scene.add(ambLight);
    sunLight = new THREE.DirectionalLight(0xfff2cc, 0.9);
    sunLight.position.set(10, 18, 8);
    scene.add(sunLight);

    // ground
    var ground = new THREE.Mesh(new THREE.PlaneGeometry(46, 34), mat(0x6db35a));
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.01;
    scene.add(ground);
    // dirt path to the farm
    var path = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 8), mat(0xc9a86a));
    path.rotation.x = -Math.PI / 2;
    path.position.set(0, 0.0, 7.2);
    scene.add(path);

    plotGroups = [];
    for (var r = 0; r < CFG.ROWS; r++) {
      plotGroups[r] = [];
      for (var c = 0; c < CFG.COLS; c++) plotGroups[r][c] = makePlot(r, c);
    }
    highlightRing = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.07, 6, 24), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    highlightRing.rotation.x = Math.PI / 2;
    highlightRing.position.y = 0.3;
    highlightRing.visible = false;
    scene.add(highlightRing);

    makePond();
    makeWindmill();
    makeSaung();
    makeWell();
    makeTrees();
    makeFarmer();
    makeSky();
    makeSprinklers();

    window.addEventListener('resize', function () {
      camera.aspect = container.clientWidth / container.clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(container.clientWidth, container.clientHeight);
    });
  }

  function setSeason(s) {
    season = s;
    var col = CFG.SEASON_COLORS[s];
    scene.traverse(function (o) {
      if (o.isMesh && o.userData && o.userData.ground) return;
    });
    scene.children.forEach(function (o) {
      if (o.geometry && o.geometry.type === 'PlaneGeometry' && o.position.y === -0.01) {
        o.material.color.setHex(col.grass);
      }
    });
    scene.background = new THREE.Color(col.sky);
    scene.fog.color = new THREE.Color(col.sky);
  }

  function setTimeOfDay(t) {
    timeOfDay = t; // 0 = dawn, 0.5 = noon, 1 = night
    var dayF = Math.sin(Math.min(t, 1) * Math.PI); // 0 at dawn/dusk, 1 at noon
    var nightF = t > 0.82 ? (t - 0.82) / 0.18 : 0;
    ambLight.intensity = 0.75 * (0.35 + 0.65 * dayF) * (1 - nightF * 0.6);
    sunLight.intensity = 0.9 * dayF * (1 - nightF);
    sunLight.position.set(-14 + 28 * t, 6 + 14 * dayF, 6);
    sunMesh.position.set(-16 + 32 * t, 5 + 12 * dayF, -14);
    sunMesh.visible = nightF < 0.9;
    moonMesh.visible = nightF > 0.1;
    moonMesh.position.set(10 - 20 * nightF, 10 + 4 * nightF, -12);
    stars.material.opacity = nightF * 0.9;
    if (nightF > 0.1) {
      scene.background = new THREE.Color(0x1c2a4a);
      scene.fog.color = new THREE.Color(0x1c2a4a);
    } else {
      var col = CFG.SEASON_COLORS[season];
      scene.background = new THREE.Color(col.sky);
      scene.fog.color = new THREE.Color(col.sky);
    }
  }

  function setRaining(v) {
    raining = v;
    rainPts.visible = v;
  }

  function updatePlot(r, c, plot) {
    var pg = plotGroups[r][c];
    pg.furrows.visible = !!plot.tilled;
    pg.soil.material.color.setHex(plot.tilled ? 0x5a3a22 : 0x6b4a2b);
    pg.water.visible = !!plot.watered;
    pg.goldRing.visible = !!plot.golden;
    while (pg.cropGroup.children.length) pg.cropGroup.remove(pg.cropGroup.children[0]);
    if (plot.crop) {
      var mesh = buildCropMesh(plot.crop, plot.stage);
      if (plot.golden) {
        mesh.traverse(function (o) {
          if (o.isMesh) o.material = new THREE.MeshLambertMaterial({ color: 0xffd700, emissive: 0x8a6d00 });
        });
      }
      pg.cropGroup.add(mesh);
    }
  }

  function setHighlight(r, c) {
    if (r === null || r === undefined) { highlightRing.visible = false; return; }
    var p = plotWorld(r, c);
    highlightRing.position.set(p.x, 0.3, p.z);
    highlightRing.visible = true;
  }

  function farmerPos() { return { x: farmer.position.x, z: farmer.position.z }; }
  function setFarmer(x, z, walking, bob) {
    farmer.position.x = x;
    farmer.position.z = z;
    if (walking) {
      var s = Math.sin(elapsed * 14);
      farmerParts.legL.rotation.x = s * 0.6;
      farmerParts.legR.rotation.x = -s * 0.6;
      farmerParts.armL.rotation.x = -s * 0.5;
      farmerParts.armR.rotation.x = s * 0.5;
      farmer.position.y = Math.abs(Math.sin(elapsed * 14)) * 0.08;
    } else {
      farmerParts.legL.rotation.x = 0; farmerParts.legR.rotation.x = 0;
      farmerParts.armL.rotation.x = 0; farmerParts.armR.rotation.x = 0;
      farmer.position.y = 0;
    }
  }
  function setFarmerFacing(angle) { farmer.rotation.y = angle; }

  // ---- crow -----------------------------------------------------------------
  function spawnCrow(r, c) {
    removeCrow();
    var p = plotWorld(r, c);
    crowGroup = new THREE.Group();
    var body = sph(0.32, 0x1a1a1a, 0, 0.5, 0, 1.4, 0.9, 1);
    var head = sph(0.2, 0x1a1a1a, 0.28, 0.72, 0);
    var beak = cone(0.07, 0.3, 0xe8a13a, 0.55, 0.7, 0, 5);
    beak.rotation.z = -Math.PI / 2;
    var tail = box(0.5, 0.08, 0.2, 0x1a1a1a, -0.45, 0.42, 0);
    crowGroup.add(body); crowGroup.add(head); crowGroup.add(beak); crowGroup.add(tail);
    crowWings = [];
    for (var i = 0; i < 2; i++) {
      var wing = box(0.5, 0.05, 0.55, 0x222222, i === 0 ? 0 : 0, 0.62, i === 0 ? 0.32 : -0.32);
      wing.position.x = -0.05;
      crowGroup.add(wing);
      crowWings.push(wing);
    }
    crowGroup.position.set(p.x, 0.25, p.z);
    crowGroup.userData = { kind: 'crow' };
    crowGroup.traverse(function (o) { o.userData.kind = 'crow'; });
    scene.add(crowGroup);
    clickables.push(crowGroup);
    crowMark = document.createElement('div');
    crowMark.textContent = '!';
    crowMark.style.cssText = 'position:absolute;color:#fff;background:#d92b2b;border-radius:50%;width:26px;height:26px;line-height:26px;text-align:center;font-weight:900;font-size:18px;pointer-events:none;z-index:30;transform:translate(-50%,-100%);box-shadow:0 2px 6px rgba(0,0,0,.4)';
    document.getElementById('gameWrap').appendChild(crowMark);
  }
  function removeCrow() {
    if (crowGroup) {
      scene.remove(crowGroup);
      var ix = clickables.indexOf(crowGroup);
      if (ix >= 0) clickables.splice(ix, 1);
      crowGroup = null;
    }
    if (crowMark) { crowMark.remove(); crowMark = null; }
  }
  function crowScreenPos() {
    if (!crowGroup) return null;
    // Body centre — the clickable spot (the "!" marker floats above it).
    return project(crowGroup.position.x, crowGroup.position.y + 0.55, crowGroup.position.z);
  }

  // ---- effects ---------------------------------------------------------------
  function burst(x, z, color) {
    for (var i = 0; i < 14; i++) {
      var m = sph(0.09, color || 0xffd700, x, 0.5, z);
      m.material = new THREE.MeshBasicMaterial({ color: color || 0xffd700 });
      scene.add(m);
      bursts.push({ mesh: m, vx: (Math.random() - 0.5) * 2.4, vy: 2.5 + Math.random() * 2.5, vz: (Math.random() - 0.5) * 2.4, life: 0.9 });
    }
  }
  function sparkle(x, z) {
    for (var i = 0; i < 6; i++) {
      var m = sph(0.06, 0xfff2a8, x + (Math.random() - 0.5) * 0.9, 0.6 + Math.random() * 0.7, z + (Math.random() - 0.5) * 0.9);
      m.material = new THREE.MeshBasicMaterial({ color: 0xfff2a8, transparent: true, opacity: 1 });
      scene.add(m);
      sparkles.push({ mesh: m, life: 0.7 + Math.random() * 0.5, phase: Math.random() * 6 });
    }
  }
  function fishSplash() {
    burst(-8.6, 4.2, 0x9fd0ff);
    for (var i = 0; i < 8; i++) sparkle(-8.6 + (Math.random() - 0.5) * 2, 4.2 + (Math.random() - 0.5) * 2);
  }
  function sprinklerSpray(on) {
    if (sprayPts) sprayPts.visible = !!on;
  }

  // ---- picking / projection ---------------------------------------------------
  function pick(clientX, clientY) {
    var rect = renderer.domElement.getBoundingClientRect();
    var nx = ((clientX - rect.left) / rect.width) * 2 - 1;
    var ny = -((clientY - rect.top) / rect.height) * 2 + 1;
    var rc = new THREE.Raycaster();
    rc.setFromCamera({ x: nx, y: ny }, camera);
    var hits = rc.intersectObjects(clickables, true);
    for (var i = 0; i < hits.length; i++) {
      var o = hits[i].object;
      while (o) {
        if (o.userData && o.userData.kind) return o.userData;
        o = o.parent;
      }
    }
    return null;
  }

  function project(x, y, z) {
    var v = new THREE.Vector3(x, y, z).project(camera);
    var rect = renderer.domElement.getBoundingClientRect();
    return { x: (v.x * 0.5 + 0.5) * rect.width + rect.left, y: (-v.y * 0.5 + 0.5) * rect.height + rect.top, behind: v.z > 1 };
  }

  function plotScreenPos(r, c) {
    var p = plotWorld(r, c);
    return project(p.x, 0.3, p.z);
  }

  function pondScreenPos() { return project(-8.6, 0.3, 4.2); }
  function saungScreenPos() { return project(-8.6, 1.2, -5.0); }
  function windmillScreenPos() { return project(8.6, 4.6, -5.2); }
  function crowWorldPos() { return crowGroup ? { x: crowGroup.position.x, z: crowGroup.position.z } : null; }

  function canvasNonBlank() {
    var gl = renderer.getContext();
    var px = new Uint8Array(4 * 16);
    gl.readPixels(0, 0, 4, 4, gl.RGBA, gl.UNSIGNED_BYTE, px);
    var sum = 0;
    for (var i = 0; i < px.length; i++) sum += px[i];
    return sum > 0;
  }

  function debugState() {
    return {
      windmill: windmillBlades ? windmillBlades.rotation.z : 0,
      fish: fishes.map(function (f) { return { x: +f.group.position.x.toFixed(3), z: +f.group.position.z.toFixed(3) }; }),
      crow: !!crowGroup,
      pond: !!pondMesh,
      saung: !!saungGroup,
    };
  }

  // ---- per-frame ---------------------------------------------------------------
  function tick(dt) {
    elapsed += dt;
    // fish swim in circles
    for (var f = 0; f < fishes.length; f++) {
      var fi = fishes[f];
      fi.angle += dt * fi.speed;
      var fx = -8.6 + Math.cos(fi.angle) * fi.radius;
      var fz = 4.2 + Math.sin(fi.angle) * fi.radius * 0.8;
      fi.group.position.set(fx, 0.1 + Math.sin(elapsed * 2 + f) * 0.03, fz);
      fi.group.rotation.y = -fi.angle - Math.PI / 2 + Math.sin(elapsed * 3 + f * 2) * 0.25;
    }
    // windmill blades turn
    if (windmillBlades) windmillBlades.rotation.z += dt * 0.9;
    // pond shimmer
    if (pondMesh) pondMesh.material.opacity = 0.82 + Math.sin(elapsed * 1.5) * 0.06;
    // crow flap + bob
    if (crowGroup) {
      crowWings[0].rotation.x = Math.sin(elapsed * 10) * 0.5;
      crowWings[1].rotation.x = -Math.sin(elapsed * 10) * 0.5;
      crowGroup.position.y = 0.25 + Math.abs(Math.sin(elapsed * 3)) * 0.08;
      if (crowMark) {
        var sp = project(crowGroup.position.x, crowGroup.position.y + 1.5, crowGroup.position.z);
        if (sp && !sp.behind) { crowMark.style.left = sp.x + 'px'; crowMark.style.top = sp.y + 'px'; crowMark.style.display = 'block'; }
        else if (crowMark) crowMark.style.display = 'none';
      }
    }
    // rain fall
    if (raining) {
      var pos = rainPts.geometry.attributes.position;
      for (var i = 0; i < pos.count; i++) {
        var y = pos.getY(i) - rainVel[i] * dt;
        if (y < 0) { y = 14 + Math.random() * 4; pos.setX(i, (Math.random() - 0.5) * 30); pos.setZ(i, (Math.random() - 0.5) * 24); }
        pos.setY(i, y);
      }
      pos.needsUpdate = true;
    }
    // sprinkler spray arcs
    if (sprayPts && sprayPts.visible) {
      var sp2 = sprayPts.geometry.attributes.position;
      for (var j = 0; j < sp2.count; j++) {
        var v = sprayVel[j];
        v.h += dt * 3;
        if (v.h > 1) { v.h = 0; v.a = Math.random() * Math.PI * 2; v.r = 0.5 + Math.random() * 2.2; }
        var src = sprinklerPosts[j % sprinklerPosts.length];
        sp2.setXYZ(j, src.x + Math.cos(v.a) * v.r * v.h, 1.15 + Math.sin(v.h * Math.PI) * 1.1, src.z + Math.sin(v.a) * v.r * v.h);
      }
      sp2.needsUpdate = true;
    }
    // coin bursts
    for (var b = bursts.length - 1; b >= 0; b--) {
      var bu = bursts[b];
      bu.life -= dt;
      bu.mesh.position.x += bu.vx * dt;
      bu.mesh.position.y += bu.vy * dt;
      bu.mesh.position.z += bu.vz * dt;
      bu.vy -= 6 * dt;
      if (bu.life <= 0 || bu.mesh.position.y < 0) { scene.remove(bu.mesh); bursts.splice(b, 1); }
    }
    // sparkles
    for (var s = sparkles.length - 1; s >= 0; s--) {
      var sp3 = sparkles[s];
      sp3.life -= dt;
      sp3.mesh.material.opacity = Math.max(0, sp3.life);
      sp3.mesh.position.y += Math.sin(elapsed * 4 + sp3.phase) * dt * 0.4;
      if (sp3.life <= 0) { scene.remove(sp3.mesh); sparkles.splice(s, 1); }
    }
    renderer.render(scene, camera);
  }

  window.GA_RENDER = {
    init: init, tick: tick, setSeason: setSeason, setTimeOfDay: setTimeOfDay,
    setRaining: setRaining, updatePlot: updatePlot, setHighlight: setHighlight,
    farmerPos: farmerPos, setFarmer: setFarmer, setFarmerFacing: setFarmerFacing,
    spawnCrow: spawnCrow, removeCrow: removeCrow, crowScreenPos: crowScreenPos,
    crowWorldPos: crowWorldPos, burst: burst, sparkle: sparkle, fishSplash: fishSplash,
    sprinklerSpray: sprinklerSpray, pick: pick, project: project,
    plotScreenPos: plotScreenPos, pondScreenPos: pondScreenPos,
    saungScreenPos: saungScreenPos, windmillScreenPos: windmillScreenPos,
    canvasNonBlank: canvasNonBlank, plotWorld: plotWorld, debugState: debugState,
  };
})();
