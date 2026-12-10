// Golden Acres — game state, rules, input, sound, and the main loop.
// All art is drawn by render.js; this file owns what the game *does*.

import {
  GRID_COLS, GRID_ROWS, DAY_SECONDS, SEASON_DAYS, SEASONS, CAN_CAPACITY, BIG_CAN_CAPACITY,
  START_COINS, START_SEEDS, CROPS, CROP_ORDER, GOLDEN_CHANCE, GOLDEN_MULT, BASKET_MULT,
  CROW_MIN_DELAY, CROW_MAX_DELAY, CROW_STAY, CROW_REWARD,
  RAIN_MIN_DELAY, RAIN_MAX_DELAY, RAIN_DURATION, SPRINKLER_PERIOD,
  UPGRADES, UPGRADE_ORDER, QUEST_TEMPLATES, TOOL_KEYS,
} from './config.js';
import { render, W, H, LAYOUT, TOOLBAR, plotRect, plotAt, toolbarRect, toolbarAt, shopHitZones, summaryButtonRect, titleButtonRect } from './render.js';

const params = new URLSearchParams(location.search);
const SEED = parseInt(params.get('seed') || `${Math.floor(Math.random() * 1e9)}`, 10);

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function seasonOf(day) {
  return SEASONS[Math.floor((day - 1) / SEASON_DAYS) % 4];
}

function emptyPlot() {
  return { tilled: false, crop: null, stage: 0, progress: 0, watered: false, golden: false, sway: 0 };
}

function dealQuests(rng, excludeIds = []) {
  const pool = QUEST_TEMPLATES.filter((q) => !excludeIds.includes(q.id));
  const picked = [];
  while (picked.length < 3 && pool.length > 0) {
    const i = Math.floor(rng() * pool.length);
    picked.push(pool.splice(i, 1)[0]);
  }
  return picked.map((t) => ({ id: t.id, kind: t.kind, crop: t.crop, target: t.target, reward: t.reward, text: t.text, progress: 0, done: false }));
}

function newGame(seed) {
  const rng = mulberry32(seed);
  const state = {
    seed, rng,
    screen: 'title', // title | play | summary
    time: 0, dayTime: 0, day: 1,
    coins: START_COINS,
    water: CAN_CAPACITY,
    seeds: { ...START_SEEDS },
    harvested: { wheat: 0, carrot: 0, tomato: 0, berry: 0, pumpkin: 0 },
    plots: Array.from({ length: GRID_COLS * GRID_ROWS }, emptyPlot),
    farmer: { col: 2, row: 1 },
    tool: 'hoe',
    quests: dealQuests(rng),
    crow: null,
    crowTimer: CROW_MIN_DELAY + rng() * (CROW_MAX_DELAY - CROW_MIN_DELAY),
    rain: null,
    rainTimer: RAIN_MIN_DELAY + rng() * (RAIN_MAX_DELAY - RAIN_MIN_DELAY),
    sprinklerTimer: SPRINKLER_PERIOD,
    sprinklerSpray: 0,
    upgrades: { sprinkler: false, goldenHoe: false, bigCan: false, fertilizer: 0, bigBasket: false },
    particles: [],
    floats: [],
    dayStats: { harvested: 0, earned: 0, quests: 0, golden: 0, crows: 0 },
    bestDay: parseInt(localStorage.getItem('golden-acres-best') || '0', 10) || 0,
    sound: false,
    shopOpen: false,
    paused: false,
    timeScale: 1,
    audio: null,
  };
  return state;
}

const state = newGame(SEED);

// ---- sound (WebAudio synth, off by default) ---------------------------------

function beep(freq, dur = 0.08, type = 'sine', vol = 0.12, when = 0) {
  if (!state.sound || !state.audio) return;
  try {
    const t0 = state.audio.currentTime + when;
    const o = state.audio.createOscillator();
    const g = state.audio.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    o.connect(g).connect(state.audio.destination);
    o.start(t0);
    o.stop(t0 + dur + 0.02);
  } catch { /* audio is best-effort */ }
}

function ensureAudio() {
  if (!state.audio) {
    try { state.audio = new (window.AudioContext || window.webkitAudioContext)(); } catch { /* no audio */ }
  }
  if (state.audio && state.audio.state === 'suspended') state.audio.resume().catch(() => {});
}

const sfx = {
  till() { beep(140, 0.09, 'triangle', 0.16); },
  plant() { beep(420, 0.07, 'sine', 0.1); beep(560, 0.07, 'sine', 0.08, 0.06); },
  water() { beep(900, 0.05, 'sine', 0.05); beep(700, 0.06, 'sine', 0.05, 0.05); },
  harvest() { beep(880, 0.07, 'square', 0.08); beep(1174, 0.09, 'square', 0.08, 0.07); },
  golden() { beep(880, 0.08, 'square', 0.1); beep(1174, 0.08, 'square', 0.1, 0.07); beep(1568, 0.14, 'square', 0.1, 0.14); },
  quest() { beep(660, 0.1, 'sine', 0.12); beep(880, 0.1, 'sine', 0.12, 0.09); beep(1320, 0.16, 'sine', 0.12, 0.18); },
  crow() { beep(300, 0.12, 'sawtooth', 0.1); beep(220, 0.14, 'sawtooth', 0.1, 0.1); },
  click() { beep(600, 0.05, 'sine', 0.08); },
  error() { beep(160, 0.14, 'sawtooth', 0.1); },
  buy() { beep(520, 0.07, 'sine', 0.1); beep(780, 0.12, 'sine', 0.1, 0.06); },
};

// ---- helpers -----------------------------------------------------------------

function plotAtRC(col, row) {
  return state.plots[row * GRID_COLS + col];
}

function payoutFor(plot) {
  const crop = CROPS[plot.crop];
  let mult = 1;
  if (crop.season === seasonOf(state.day)) mult *= 2;
  if (plot.golden) mult *= GOLDEN_MULT;
  if (state.upgrades.bigBasket) mult *= BASKET_MULT;
  return Math.round(crop.sell * mult);
}

function addCoins(n, x, y) {
  state.coins += n;
  state.dayStats.earned += n;
  feedQuest('earn', n);
  if (x !== undefined) addFloat(`+${n}`, x, y, '#e8b93b');
}

function addFloat(txt, x, y, color, size = 20) {
  state.floats.push({ text: txt, x, y, color, size, life: 1 });
}

function burst(x, y, kind, n = 10) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 30 + Math.random() * 70;
    state.particles.push({ x, y, vx: Math.cos(a) * sp, vy: -40 - Math.random() * 70, life: 0.7 + Math.random() * 0.4, kind });
  }
}

function feedQuest(kind, n = 1, crop = null) {
  for (const q of state.quests) {
    if (q.done) continue;
    if (q.kind !== kind) continue;
    if (q.kind === 'harvestCrop' && q.crop !== crop) continue;
    q.progress = Math.min(q.target, q.progress + n);
    if (q.progress >= q.target) completeQuest(q);
  }
}

function completeQuest(q) {
  q.done = true;
  state.coins += q.reward;
  state.dayStats.quests += 1;
  sfx.quest();
  addFloat(`Quest done! +${q.reward}`, W / 2, 620, '#5da244', 24);
  // Replace it with a fresh template (not the same id, not live already).
  const liveIds = state.quests.map((x) => x.id);
  const [next] = dealQuests(state.rng, [...liveIds, q.id]);
  if (next) {
    const i = state.quests.indexOf(q);
    state.quests[i] = next;
  }
}

// ---- tools -------------------------------------------------------------------

function applyTool(col, row) {
  if (state.screen !== 'play' || state.shopOpen) return;
  const plot = plotAtRC(col, row);
  const p = plotRect(col, row);
  const cx = p.x + p.w / 2;
  const cy = p.y + p.h / 2;

  if (state.tool === 'hoe') {
    if (plot.tilled) { sfx.error(); return; }
    const targets = [{ col, row }];
    if (state.upgrades.goldenHoe) {
      if (col > 0) targets.push({ col: col - 1, row });
      if (col < GRID_COLS - 1) targets.push({ col: col + 1, row });
    }
    for (const t of targets) {
      const pl = plotAtRC(t.col, t.row);
      if (!pl.tilled) {
        pl.tilled = true;
        const pr = plotRect(t.col, t.row);
        burst(pr.x + pr.w / 2, pr.y + pr.h / 2, 'dirt', 6);
      }
    }
    feedQuest('till', targets.filter((t) => plotAtRC(t.col, t.row).tilled).length);
    sfx.till();
  } else if (state.tool === 'water') {
    if (!plot.tilled || plot.watered) { sfx.error(); return; }
    if (state.water <= 0) { addFloat('Can is empty — use the Well!', cx, p.y - 8, '#d84040'); sfx.error(); return; }
    state.water -= 1;
    plot.watered = true;
    burst(cx, cy, 'water', 8);
    feedQuest('water', 1);
    sfx.water();
  } else if (state.tool === 'harvest') {
    if (!plot.crop || plot.stage < 3) { sfx.error(); return; }
    const pay = payoutFor(plot);
    const cropId = plot.crop;
    const golden = plot.golden;
    plot.crop = null;
    plot.stage = 0;
    plot.progress = 0;
    plot.golden = false;
    state.harvested[cropId] += 1;
    state.dayStats.harvested += 1;
    if (golden) state.dayStats.golden += 1;
    addCoins(pay, cx, p.y - 6);
    burst(cx, cy, 'coin', golden ? 18 : 10);
    feedQuest('harvest', 1);
    feedQuest('harvestCrop', 1, cropId);
    if (golden) feedQuest('golden', 1);
    if (golden) sfx.golden(); else sfx.harvest();
  } else if (state.tool.startsWith('seed:')) {
    const id = state.tool.split(':')[1];
    if (!plot.tilled || plot.crop) { sfx.error(); return; }
    if (state.seeds[id] <= 0) { addFloat(`No ${CROPS[id].name} seeds — buy in the shop (B)`, cx, p.y - 8, '#d84040'); sfx.error(); return; }
    state.seeds[id] -= 1;
    plot.crop = id;
    plot.stage = 0;
    plot.progress = 0;
    plot.golden = state.rng() < GOLDEN_CHANCE;
    burst(cx, cy, 'dirt', 5);
    feedQuest('plant', 1);
    sfx.plant();
  } else if (state.tool === 'fertilizer') {
    if (!plot.crop || plot.stage >= 3) { sfx.error(); return; }
    if (state.upgrades.fertilizer <= 0) { addFloat('No fertilizer left — buy in the shop (B)', cx, p.y - 8, '#d84040'); sfx.error(); return; }
    state.upgrades.fertilizer -= 1;
    plot.progress = Math.min(1, plot.progress + 0.25);
    plot.stage = Math.min(3, Math.floor(plot.progress * 4));
    burst(cx, cy, 'spark', 10);
    sfx.plant();
  }
}

function buySeed(id) {
  const c = CROPS[id];
  if (state.coins < c.seedPrice) { sfx.error(); return false; }
  state.coins -= c.seedPrice;
  state.seeds[id] += 1;
  sfx.buy();
  return true;
}

function buyUpgrade(id) {
  const u = UPGRADES[id];
  if (id === 'fertilizer') {
    if (state.coins < u.price) { sfx.error(); return false; }
    state.coins -= u.price;
    state.upgrades.fertilizer += 5;
    feedQuest('upgrade', 1);
    sfx.buy();
    return true;
  }
  if (state.upgrades[id]) return false;
  if (state.coins < u.price) { sfx.error(); return false; }
  state.coins -= u.price;
  state.upgrades[id] = true;
  if (id === 'bigCan') state.water = BIG_CAN_CAPACITY;
  feedQuest('upgrade', 1);
  sfx.buy();
  return true;
}

// ---- day cycle, crow, rain, sprinkler ----------------------------------------

function endDay() {
  if (state.screen !== 'play') return;
  state.screen = 'summary';
  state.shopOpen = false;
  state.bestDay = Math.max(state.bestDay, state.dayStats.earned);
  try { localStorage.setItem('golden-acres-best', `${state.bestDay}`); } catch { /* storage unavailable */ }
  sfx.quest();
}

function nextDay() {
  state.day += 1;
  state.dayTime = 0;
  for (const plot of state.plots) plot.watered = false;
  state.water = state.upgrades.bigCan ? BIG_CAN_CAPACITY : CAN_CAPACITY;
  state.dayStats = { harvested: 0, earned: 0, quests: 0, golden: 0, crows: 0 };
  state.crow = null;
  state.crowTimer = CROW_MIN_DELAY + state.rng() * (CROW_MAX_DELAY - CROW_MIN_DELAY);
  state.rain = null;
  state.rainTimer = RAIN_MIN_DELAY + state.rng() * (RAIN_MAX_DELAY - RAIN_MIN_DELAY);
  state.screen = 'play';
}

function spawnCrow() {
  const withCrop = [];
  for (let r = 0; r < GRID_ROWS; r++) {
    for (let c = 0; c < GRID_COLS; c++) {
      if (plotAtRC(c, r).crop) withCrop.push({ col: c, row: r });
    }
  }
  if (withCrop.length === 0) {
    state.crowTimer = 10 + state.rng() * 10;
    return;
  }
  const spot = withCrop[Math.floor(state.rng() * withCrop.length)];
  state.crow = { col: spot.col, row: spot.row, left: CROW_STAY };
  sfx.crow();
}

function shooCrow() {
  if (!state.crow) return;
  const p = plotRect(state.crow.col, state.crow.row);
  addCoins(CROW_REWARD, p.x + p.w / 2, p.y - 6);
  state.dayStats.crows += 1;
  feedQuest('crow', 1);
  burst(p.x + p.w / 2, p.y + p.h / 2, 'spark', 8);
  state.crow = null;
  state.crowTimer = CROW_MIN_DELAY + state.rng() * (CROW_MAX_DELAY - CROW_MIN_DELAY);
  sfx.quest();
}

function update(dt) {
  state.time += dt;
  for (let r = 0; r < GRID_ROWS; r++) {
    for (let c = 0; c < GRID_COLS; c++) {
      const plot = plotAtRC(c, r);
      plot.sway = Math.sin(state.time * 1.6 + (r * GRID_COLS + c) * 0.9);
    }
  }
  for (const pt of state.particles) {
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vy += 160 * dt;
    pt.life -= dt * 1.4;
  }
  state.particles = state.particles.filter((pt) => pt.life > 0);
  for (const ft of state.floats) {
    ft.y -= 26 * dt;
    ft.life -= dt * 0.9;
  }
  state.floats = state.floats.filter((ft) => ft.life > 0);
  if (state.sprinklerSpray > 0) state.sprinklerSpray -= dt;

  if (state.screen !== 'play' || state.paused) return;

  state.dayTime += dt;
  if (state.dayTime >= DAY_SECONDS) {
    state.dayTime = DAY_SECONDS;
    endDay();
    return;
  }

  // Growth: only watered crops grow; winter halves the rate.
  const winter = seasonOf(state.day) === 'Winter';
  for (const plot of state.plots) {
    if (!plot.crop || !plot.watered || plot.stage >= 3) continue;
    plot.progress += (dt / CROPS[plot.crop].grow) * (winter ? 0.5 : 1);
    if (plot.progress >= 1) { plot.progress = 1; plot.stage = 3; }
    else plot.stage = Math.min(3, Math.floor(plot.progress * 4));
  }

  // Crow.
  if (state.crow) {
    state.crow.left -= dt;
    if (state.crow.left <= 0) {
      const plot = plotAtRC(state.crow.col, state.crow.row);
      if (plot.crop) {
        plot.crop = null;
        plot.stage = 0;
        plot.progress = 0;
        plot.golden = false;
        const p = plotRect(state.crow.col, state.crow.row);
        addFloat('The crow ate a crop!', p.x + p.w / 2, p.y - 8, '#d84040');
      }
      state.crow = null;
      state.crowTimer = CROW_MIN_DELAY + state.rng() * (CROW_MAX_DELAY - CROW_MIN_DELAY);
    }
  } else {
    state.crowTimer -= dt;
    if (state.crowTimer <= 0) spawnCrow();
  }

  // Rain.
  if (state.rain) {
    state.rain.left -= dt;
    if (state.rain.left <= 0) state.rain = null;
  } else {
    state.rainTimer -= dt;
    if (state.rainTimer <= 0) {
      state.rain = { left: RAIN_DURATION };
      for (const plot of state.plots) if (plot.tilled) plot.watered = true;
      state.rainTimer = RAIN_MIN_DELAY + state.rng() * (RAIN_MAX_DELAY - RAIN_MIN_DELAY);
    }
  }

  // Sprinkler.
  if (state.upgrades.sprinkler) {
    state.sprinklerTimer -= dt;
    if (state.sprinklerTimer <= 0) {
      state.sprinklerTimer = SPRINKLER_PERIOD;
      state.sprinklerSpray = 1.2;
      for (const plot of state.plots) if (plot.tilled && !plot.watered) plot.watered = true;
    }
  }
}

// ---- input -------------------------------------------------------------------

function toLogical(e) {
  const rect = canvas.getBoundingClientRect();
  return { x: (e.clientX - rect.left) * (W / rect.width), y: (e.clientY - rect.top) * (H / rect.height) };
}

function pointIn(r, x, y) {
  return x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
}

function onClick(e) {
  ensureAudio();
  const { x, y } = toLogical(e);
  if (state.screen === 'title') {
    if (pointIn(titleButtonRect(), x, y) || y > 700) {
      state.screen = 'play';
      sfx.click();
    }
    return;
  }
  if (state.screen === 'summary') {
    if (pointIn(summaryButtonRect(), x, y)) { nextDay(); sfx.click(); }
    return;
  }
  if (state.shopOpen) {
    const zones = shopHitZones(state);
    if (pointIn(zones.close, x, y)) { state.shopOpen = false; sfx.click(); return; }
    for (const id of CROP_ORDER) {
      if (pointIn(zones.seeds[id], x, y)) { buySeed(id); return; }
    }
    for (const id of UPGRADE_ORDER) {
      if (pointIn(zones.upgrades[id], x, y)) { buyUpgrade(id); return; }
    }
    return;
  }
  // Crow first: clicking its plot shoos it.
  if (state.crow) {
    const cp = plotRect(state.crow.col, state.crow.row);
    if (pointIn(cp, x, y)) { shooCrow(); return; }
  }
  const tool = toolbarAt(x, y);
  if (tool) {
    if (tool === 'shop') { state.shopOpen = true; sfx.click(); return; }
    if (tool === 'well') {
      state.water = state.upgrades.bigCan ? BIG_CAN_CAPACITY : CAN_CAPACITY;
      sfx.water();
      return;
    }
    state.tool = tool;
    sfx.click();
    return;
  }
  const plot = plotAt(x, y);
  if (plot) {
    state.farmer.col = plot.col;
    state.farmer.row = plot.row;
    applyTool(plot.col, plot.row);
  }
}

function onKey(e) {
  const k = e.key.toLowerCase();
  if (state.screen === 'title') {
    if (k === 'enter' || k === ' ') { state.screen = 'play'; ensureAudio(); sfx.click(); }
    return;
  }
  if (state.screen === 'summary') {
    if (k === 'enter' || k === ' ' || k === 'n') { nextDay(); sfx.click(); }
    return;
  }
  if (k === 'm') { state.sound = !state.sound; if (state.sound) ensureAudio(); return; }
  if (k === 'p') { state.paused = !state.paused; return; }
  if (k === 'escape') { state.shopOpen = false; return; }
  if (k === 'b') { state.shopOpen = !state.shopOpen; sfx.click(); return; }
  if (k === 'n') { endDay(); return; }
  if (TOOL_KEYS[k]) { state.tool = TOOL_KEYS[k]; sfx.click(); return; }
  const move = { w: [0, -1], a: [-1, 0], s: [0, 1], d: [1, 0], arrowup: [0, -1], arrowleft: [-1, 0], arrowdown: [0, 1], arrowright: [1, 0] }[k];
  if (move) {
    state.farmer.col = Math.max(0, Math.min(GRID_COLS - 1, state.farmer.col + move[0]));
    state.farmer.row = Math.max(0, Math.min(GRID_ROWS - 1, state.farmer.row + move[1]));
    return;
  }
  if (k === ' ') {
    e.preventDefault();
    applyTool(state.farmer.col, state.farmer.row);
  }
}

// ---- screenshot scenes ---------------------------------------------------------

function plantAt(col, row, crop, progress, golden = false, watered = true) {
  const plot = plotAtRC(col, row);
  plot.tilled = true;
  plot.crop = crop;
  plot.progress = progress;
  plot.stage = Math.min(3, Math.floor(progress * 4));
  plot.watered = watered;
  plot.golden = golden;
}

function applyShot(name) {
  if (name === 'farm') {
    state.screen = 'play';
    state.day = 3;
    state.coins = 248;
    state.water = 12;
    state.upgrades.sprinkler = true;
    plantAt(0, 0, 'wheat', 0.1);
    plantAt(1, 0, 'wheat', 0.45);
    plantAt(2, 0, 'tomato', 0.6);
    plantAt(3, 0, 'wheat', 1, true);
    plantAt(4, 0, 'berry', 0.7);
    plantAt(5, 0, 'pumpkin', 1);
    plantAt(0, 1, 'wheat', 0.2);
    plantAt(2, 1, 'wheat', 0.5);
    plantAt(3, 1, 'tomato', 0.8);
    plantAt(5, 1, 'berry', 0.6);
    plantAt(1, 2, 'pumpkin', 1);
    plantAt(2, 2, 'wheat', 0.15);
    plantAt(3, 2, 'wheat', 0.4);
    plantAt(4, 2, 'tomato', 1);
    plantAt(5, 2, 'tomato', 0.75);
    plantAt(1, 3, 'berry', 0.55);
    plantAt(2, 3, 'pumpkin', 1);
    plantAt(4, 3, 'wheat', 0.3);
    plotAtRC(1, 1).tilled = true;
    plotAtRC(1, 1).watered = true;
    plotAtRC(4, 1).tilled = true;
    plotAtRC(0, 2).tilled = true;
    plotAtRC(0, 2).watered = true;
    plotAtRC(0, 3).tilled = true;
    plotAtRC(3, 3).tilled = true;
    plotAtRC(3, 3).watered = true;
    plotAtRC(5, 3).tilled = true;
    plotAtRC(5, 3).watered = true;
    state.quests[0].progress = 4;
    state.quests[1].progress = 0;
    state.quests[2].progress = 0;
    state.dayTime = 40;
  } else if (name === 'crow') {
    state.screen = 'play';
    state.day = 2;
    state.coins = 186;
    state.water = 9;
    plantAt(2, 1, 'tomato', 1);
    plantAt(1, 1, 'wheat', 0.5);
    plantAt(3, 1, 'berry', 0.7);
    plantAt(2, 2, 'carrot', 0.8);
    plantAt(4, 2, 'pumpkin', 0.4);
    plotAtRC(0, 0).tilled = true;
    plotAtRC(1, 0).tilled = true;
    state.crow = { col: 2, row: 1, left: 8 };
    state.farmer = { col: 0, row: 3 }; // keep the farmer off the crow's plot
    state.dayTime = 30;
  } else if (name === 'shop') {
    state.screen = 'play';
    state.day = 4;
    state.coins = 350;
    state.water = 20;
    state.upgrades.sprinkler = true;
    state.upgrades.bigCan = true;
    state.shopOpen = true;
    plantAt(1, 1, 'wheat', 0.6);
    plantAt(3, 1, 'tomato', 1);
    state.dayTime = 20;
  } else if (name === 'summary') {
    state.screen = 'summary';
    state.day = 3;
    state.coins = 462;
    state.dayStats = { harvested: 9, earned: 214, quests: 2, golden: 1, crows: 1 };
  }
}

// ---- boot ----------------------------------------------------------------------

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.addEventListener('click', onClick);
window.addEventListener('keydown', onKey);

if (params.get('shot')) applyShot(params.get('shot'));

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000) * state.timeScale;
  last = now;
  update(dt);
  render(ctx, state);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// ---- test hooks (used by playtest.py; harmless in normal play) -----------------

window.GA = {
  state,
  version: 'v4',
  debug: {
    setTimeScale(n) { state.timeScale = n; },
    growAll() {
      for (const plot of state.plots) {
        if (plot.crop) { plot.progress = 1; plot.stage = 3; }
      }
    },
    plantGoldenAt(col, row) {
      const plot = plotAtRC(col, row);
      plot.tilled = true;
      plot.crop = 'wheat';
      plot.progress = 0;
      plot.stage = 0;
      plot.watered = true;
      plot.golden = true;
    },
    spawnCrow() { spawnCrow(); },
    endDay() { endDay(); },
    setCoins(n) { state.coins = n; },
    start() { state.screen = 'play'; },
    plotCenter(col, row) {
      const p = plotRect(col, row);
      return { x: p.x + p.w / 2, y: p.y + p.h / 2 };
    },
    crowCenter() {
      if (!state.crow) return null;
      const p = plotRect(state.crow.col, state.crow.row);
      return { x: p.x + p.w / 2, y: p.y + p.h / 2 };
    },
    toolbarCenter(tool) {
      const i = TOOLBAR.indexOf(tool);
      if (i < 0) return null;
      const r = toolbarRect(i);
      return { x: r.x + r.w / 2, y: r.y + r.h / 2 };
    },
    shopSeedCenter(id) {
      const z = shopHitZones(state).seeds[id];
      return z ? { x: z.x + z.w / 2, y: z.y + z.h / 2 } : null;
    },
    shopUpgradeCenter(id) {
      const z = shopHitZones(state).upgrades[id];
      return z ? { x: z.x + z.w / 2, y: z.y + z.h / 2 } : null;
    },
    summaryCenter() {
      const r = summaryButtonRect();
      return { x: r.x + r.w / 2, y: r.y + r.h / 2 };
    },
    titleCenter() {
      const r = titleButtonRect();
      return { x: r.x + r.w / 2, y: r.y + r.h / 2 };
    },
  },
};
