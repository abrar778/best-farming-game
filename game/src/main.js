// Golden Acres — game logic. Owns the state, the loop, input and every
// system (farming, days/seasons, rain, crow, golden crops, quests, shop,
// sound). render.js only paints what lives here.

import { CANVAS_W, CANVAS_H, FIELD, DAY_LENGTH_S, DAYS_PER_SEASON, SEASONS, SEASON_LABEL, SEASON_TIP, WINTER_GROWTH, CAN_BASE, CAN_BIG, START_COINS, START_SEEDS, CROPS, CROP_ORDER, UPGRADES, UPGRADE_ORDER, QUEST_TEMPLATES, CROW_FIRST_S, CROW_EVERY_S, CROW_ACT_S, CROW_REWARD, GOLDEN_CHANCE, GOLDEN_MULT, RAIN_CHANCE } from './config.js';
import { render, LAYOUT, plotAt, plotCenter, toolAt, toolbarRect } from './render.js';

// ---- seeded RNG (mulberry32): ?seed= in the URL makes runs deterministic ----
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---- state ----
function freshState() {
  const plots = [];
  for (let i = 0; i < FIELD.cols * FIELD.rows; i++) plots.push({ state: 'grass', wet: false, crop: null });
  return {
    screen: 'title',
    time: 0,
    day: 1,
    season: 'spring',
    dayT: 0,
    coins: START_COINS,
    seeds: { ...START_SEEDS },
    harvested: { wheat: 0, carrot: 0, tomato: 0, berry: 0, pumpkin: 0 },
    plots,
    farmer: { col: 2, row: 1, px: 0, py: 0, tx: 0, ty: 0, dir: 1, moving: false },
    tool: 'hoe',
    seedSel: 'wheat',
    water: CAN_BASE,
    waterMax: CAN_BASE,
    quests: [],
    crow: null,
    crowTimer: CROW_FIRST_S,
    rain: { active: false, t: 0, today: false },
    shopOpen: false,
    shopRects: [],
    owned: { sprinkler: false, goldenHoe: false, bigCan: false, fertilizerCharges: 0, bigBasket: false },
    particles: [],
    floats: [],
    stats: {
      harvestedToday: 0, earnedToday: 0, questsToday: 0, goldenToday: 0,
      crowsToday: 0, wateredToday: 0, bestDay: 0, bestTotal: 0,
    },
    summary: null,
    muted: true,
    msg: null,
    msgT: 0,
    rng: mulberry32((Math.random() * 1e9) | 0),
  };
}

const G = freshState();

// best record survives reloads
try {
  const saved = JSON.parse(localStorage.getItem('golden-acres-best') || '{}');
  if (saved.bestDay) G.stats.bestDay = saved.bestDay;
  if (saved.bestTotal) G.stats.bestTotal = saved.bestTotal;
} catch { /* fresh start */ }
function saveBest() {
  try {
    localStorage.setItem('golden-acres-best', JSON.stringify({ bestDay: G.stats.bestDay, bestTotal: G.stats.bestTotal }));
  } catch { /* storage unavailable */ }
}

// ---- sound: tiny synthesized WebAudio blips, off by default ----
let audioCtx = null;
function beep(freq, dur, type = 'sine', vol = 0.12, slideTo = null) {
  if (G.muted) return;
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, audioCtx.currentTime);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, audioCtx.currentTime + dur);
    g.gain.setValueAtTime(vol, audioCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
    o.connect(g).connect(audioCtx.destination);
    o.start();
    o.stop(audioCtx.currentTime + dur);
  } catch { /* no audio in this browser */ }
}
const sfx = {
  till: () => beep(130, 0.09, 'square', 0.1),
  plant: () => beep(420, 0.12, 'sine', 0.12, 640),
  water: () => beep(760, 0.22, 'sine', 0.09, 320),
  harvest: () => { beep(880, 0.1, 'sine', 0.12); setTimeout(() => beep(1320, 0.14, 'sine', 0.12), 70); },
  coin: () => beep(1320, 0.08, 'sine', 0.1),
  crow: () => beep(320, 0.25, 'sawtooth', 0.08, 140),
  golden: () => { [880, 1108, 1318].forEach((f, i) => setTimeout(() => beep(f, 0.14, 'sine', 0.11), i * 80)); },
  quest: () => { [660, 880, 990].forEach((f, i) => setTimeout(() => beep(f, 0.12, 'triangle', 0.1), i * 70)); },
  buy: () => beep(520, 0.1, 'triangle', 0.12, 780),
  deny: () => beep(180, 0.15, 'square', 0.08),
};

// ---- helpers ----
function seasonForDay(day) { return SEASONS[Math.floor((day - 1) / DAYS_PER_SEASON) % 4]; }
function plotPos(i) { return plotCenter(i); }
function farmerPlotIndex() { return G.farmer.row * FIELD.cols + G.farmer.col; }
function showMsg(s, secs = 2.5) { G.msg = s; G.msgT = secs; }
function addFloat(x, y, text, color = '#ffd94d') {
  G.floats.push({ x, y, text, color, life: 1.4, maxLife: 1.4 });
}
function burst(x, y, n = 12, color = '#ffd94d') {
  for (let i = 0; i < n; i++) {
    const a = G.rng() * Math.PI * 2;
    const sp = 40 + G.rng() * 120;
    G.particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60, life: 0.8, maxLife: 0.8, color, size: 3 + G.rng() * 4 });
  }
}
function plotOf(farmerCol, farmerRow) { return G.plots[farmerRow * FIELD.cols + farmerCol]; }

// ---- quests ----
function pickQuest(excludeIds) {
  const pool = QUEST_TEMPLATES.filter((q) => !excludeIds.includes(q.id));
  const tpl = pool[Math.floor(G.rng() * pool.length)];
  return { id: tpl.id, label: tpl.label, target: tpl.target, reward: tpl.reward, kind: tpl.kind, progress: 0, done: false, replaceIn: 0 };
}
function initQuests() {
  G.quests = [];
  const used = [];
  for (let i = 0; i < 3; i++) {
    const q = pickQuest(used);
    used.push(q.id);
    G.quests.push(q);
  }
}
function questEvent(kind, amount = 1) {
  for (const q of G.quests) {
    if (q.done || q.kind !== kind) continue;
    if (kind === 'day') q.progress = G.day;
    else q.progress += amount;
    if (q.progress >= q.target) {
      q.progress = q.target;
      q.done = true;
      q.replaceIn = 2.5;
      G.coins += q.reward;
      G.stats.questsToday++;
      addFloat(CANVAS_W / 2, 240, `Quest done! +${q.reward} coins`, '#7fae5a');
      sfx.quest();
    }
  }
}
function updateQuests(dt) {
  for (let i = 0; i < G.quests.length; i++) {
    const q = G.quests[i];
    if (q.done) {
      q.replaceIn -= dt;
      if (q.replaceIn <= 0) {
        const used = G.quests.map((x) => x.id);
        G.quests[i] = pickQuest(used);
      }
    }
  }
}

// ---- farming actions ----
function actOnPlot(index, silent = false) {
  const p = G.plots[index];
  if (!p) return false;
  const c = plotCenter(index);
  if (G.tool === 'hoe') {
    if (p.state === 'grass') {
      p.state = 'soil';
      if (G.owned.goldenHoe && G.water > 0) { p.wet = true; G.water--; }
      sfx.till();
      return true;
    }
    return false;
  }
  if (G.tool === 'water') {
    if (p.state === 'soil' && !p.wet) {
      if (G.water <= 0) { if (!silent) showMsg('Can is empty — visit the Well!'); sfx.deny(); return false; }
      p.wet = true;
      G.water--;
      G.stats.wateredToday++;
      questEvent('water');
      sfx.water();
      return true;
    }
    return false;
  }
  if (G.tool === 'harvest') {
    if (p.crop && p.crop.growth >= 1) {
      harvestCrop(index, p);
      return true;
    }
    return false;
  }
  if (G.tool === 'seed') {
    const id = G.seedSel;
    if (p.state === 'soil' && !p.crop && (G.seeds[id] || 0) > 0) {
      const golden = G.rng() < GOLDEN_CHANCE;
      let fert = false;
      if (G.owned.fertilizerCharges > 0) { G.owned.fertilizerCharges--; fert = true; }
      p.crop = { type: id, growth: 0, golden, fert };
      G.seeds[id]--;
      questEvent('plant');
      sfx.plant();
      if (golden) showMsg('A golden seed! It will pay 5×');
      return true;
    }
    if ((G.seeds[id] || 0) <= 0 && !silent) { showMsg(`No ${CROPS[id].name} seeds — buy more in the Shop (B)`); sfx.deny(); }
    return false;
  }
  return false;
}

function harvestCrop(index, p) {
  const crop = p.crop;
  const c = CROPS[crop.type];
  let pay = c.sell;
  if (G.season === c.fav) pay *= 2;
  if (crop.golden) pay *= GOLDEN_MULT;
  if (G.owned.bigBasket) pay = Math.round(pay * 1.25);
  G.coins += pay;
  G.harvested[crop.type]++;
  G.stats.harvestedToday++;
  G.stats.earnedToday += pay;
  if (crop.golden) G.stats.goldenToday++;
  const pos = plotCenter(index);
  burst(pos.x, pos.y - 20, crop.golden ? 22 : 12, crop.golden ? '#ffd94d' : '#e9b949');
  addFloat(pos.x, pos.y - 40, `+${pay}`, crop.golden ? '#ffd94d' : '#fff');
  if (crop.golden) sfx.golden(); else sfx.harvest();
  questEvent('harvest');
  questEvent('earn', pay);
  if (crop.type === 'pumpkin') questEvent('pumpkin');
  if (crop.golden) questEvent('golden');
  p.crop = null;
}

// ---- day cycle ----
function startDay() {
  G.season = seasonForDay(G.day);
  G.dayT = 0;
  G.rain.today = G.rng() < RAIN_CHANCE;
  G.rain.active = G.rain.today;
  G.rain.t = G.rain.today ? 8 : 0;
  // plots dry out overnight; the sprinkler re-wets every tilled plot
  for (const p of G.plots) {
    p.wet = G.owned.sprinkler && p.state === 'soil';
  }
  if (G.rain.today) {
    for (const p of G.plots) if (p.state === 'soil') p.wet = true;
    showMsg('🌧 Rain! Every plot is watered for free');
  }
  G.stats.harvestedToday = 0;
  G.stats.earnedToday = 0;
  G.stats.questsToday = 0;
  G.stats.goldenToday = 0;
  G.stats.crowsToday = 0;
  G.stats.wateredToday = 0;
  questEvent('day');
}

function endDay() {
  const earned = G.stats.earnedToday;
  if (earned > G.stats.bestDay) G.stats.bestDay = earned;
  if (G.coins > G.stats.bestTotal) G.stats.bestTotal = G.coins;
  saveBest();
  G.summary = {
    day: G.day,
    season: G.season,
    rainy: G.rain.today,
    harvested: G.stats.harvestedToday,
    earned,
    quests: G.stats.questsToday,
    golden: G.stats.goldenToday,
    crows: G.stats.crowsToday,
    watered: G.stats.wateredToday,
    tip: SEASON_TIP[G.season],
  };
  G.screen = 'summary';
  G.shopOpen = false;
}

function nextDay() {
  G.day++;
  G.crow = null;
  G.crowTimer = CROW_EVERY_S * (0.8 + G.rng() * 0.5);
  startDay();
  G.screen = 'play';
}

// ---- crow ----
function spawnCrow() {
  const withCrops = G.plots.map((p, i) => (p.crop ? i : -1)).filter((i) => i >= 0);
  if (withCrops.length === 0) { G.crowTimer = 20; return; }
  const plot = withCrops[Math.floor(G.rng() * withCrops.length)];
  G.crow = { plot, tLeft: CROW_ACT_S, state: 'landed' };
  sfx.crow();
  showMsg('🐦 A crow landed on your crop — click it!');
}
function shooCrow() {
  if (!G.crow) return false;
  G.coins += CROW_REWARD;
  G.stats.crowsToday++;
  addFloat(plotCenter(G.crow.plot).x, plotCenter(G.crow.plot).y - 60, `+${CROW_REWARD}`, '#fff');
  questEvent('crow');
  G.crow = null;
  G.crowTimer = CROW_EVERY_S * (0.8 + G.rng() * 0.5);
  showMsg('Crow shooed away! +2 coins');
  return true;
}

// ---- shop ----
function buySeed(id) {
  const c = CROPS[id];
  if (G.coins < c.seedPrice) { sfx.deny(); showMsg('Not enough coins!'); return false; }
  G.coins -= c.seedPrice;
  G.seeds[id] = (G.seeds[id] || 0) + 1;
  sfx.buy();
  return true;
}
function buyUpgrade(id) {
  const u = UPGRADES[id];
  if (id === 'fertilizer') {
    if (G.coins < u.price) { sfx.deny(); showMsg('Not enough coins!'); return false; }
    G.coins -= u.price;
    G.owned.fertilizerCharges += 5;
    questEvent('upgrade');
    sfx.buy();
    showMsg('Fertilizer ready — next 5 seeds grow 2× faster');
    return true;
  }
  if (G.owned[id]) return false;
  if (G.coins < u.price) { sfx.deny(); showMsg('Not enough coins!'); return false; }
  G.coins -= u.price;
  G.owned[id] = true;
  if (id === 'bigCan') { G.waterMax = CAN_BIG; G.water = Math.min(G.waterMax, G.water + 8); }
  questEvent('upgrade');
  sfx.buy();
  showMsg(`${u.name} bought!`);
  return true;
}

// ---- input ----
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

function canvasPos(e) {
  const r = canvas.getBoundingClientRect();
  return { x: (e.clientX - r.left) * (CANVAS_W / r.width), y: (e.clientY - r.top) * (CANVAS_H / r.height) };
}

canvas.addEventListener('click', (e) => {
  const { x, y } = canvasPos(e);
  if (G.screen === 'title') {
    const b = LAYOUT.titleStart;
    if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) startGame();
    return;
  }
  if (G.screen === 'summary') {
    const b = LAYOUT.summaryBtn;
    if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) nextDay();
    return;
  }
  if (G.screen !== 'play') return;
  if (G.shopOpen) {
    const s = LAYOUT.shop;
    const inside = x >= s.x && x <= s.x + s.w && y >= s.y && y <= s.y + s.h;
    if (!inside) { G.shopOpen = false; return; }
    for (const r of G.shopRects || []) {
      if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) {
        if (r.kind === 'seed') buySeed(r.id);
        else buyUpgrade(r.id);
        return;
      }
    }
    return;
  }
  // crow first: clicking near a landed crow shoos it
  if (G.crow && G.crow.state === 'landed') {
    const c = plotCenter(G.crow.plot);
    if (Math.hypot(x - c.x, y - (c.y - 52)) < 60) { shooCrow(); return; }
  }
  const tool = toolAt(x, y);
  if (tool) {
    if (tool === 'well') {
      G.water = G.waterMax;
      showMsg('Can refilled at the well!');
      sfx.water();
      return;
    }
    if (tool === 'shop') { G.shopOpen = true; return; }
    if (tool.startsWith('seed:')) { G.tool = 'seed'; G.seedSel = tool.slice(5); return; }
    G.tool = tool;
    return;
  }
  const plot = plotAt(x, y);
  if (plot) {
    // walk the farmer there, then work the plot
    moveFarmerTo(plot.col, plot.row);
    actOnPlot(plot.index);
  }
});

function moveFarmerTo(col, row) {
  G.farmer.col = col;
  G.farmer.row = row;
  const c = plotCenter(row * FIELD.cols + col);
  G.farmer.tx = c.x;
  G.farmer.ty = c.y + 46;
  G.farmer.dir = c.x >= G.farmer.px ? 1 : -1;
  G.farmer.moving = true;
}

window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (G.screen === 'title' && (k === 'enter' || k === ' ')) { startGame(); return; }
  if (G.screen === 'summary' && (k === 'enter' || k === ' ')) { nextDay(); return; }
  if (k === 'p' && (G.screen === 'play' || G.screen === 'paused')) {
    G.screen = G.screen === 'play' ? 'paused' : 'play';
    return;
  }
  if (G.screen !== 'play') return;
  if (k === 'm') { G.muted = !G.muted; showMsg(G.muted ? 'Sound off' : 'Sound on'); return; }
  if (k === 'b') { G.shopOpen = !G.shopOpen; return; }
  if (k === 'escape') { G.shopOpen = false; return; }
  if (k === 'n') { endDay(); return; }
  if (k === '1') G.tool = 'hoe';
  else if (k === '2') G.tool = 'water';
  else if (k === '3') G.tool = 'harvest';
  else if (k >= '4' && k <= '8') { G.tool = 'seed'; G.seedSel = CROP_ORDER[Number(k) - 4]; }
  else if (k === ' ' || k === 'spacebar') { actOnPlot(farmerPlotIndex()); e.preventDefault(); }
  else if (k === 'arrowup' || k === 'w') moveFarmerTo(G.farmer.col, Math.max(0, G.farmer.row - 1));
  else if (k === 'arrowdown' || k === 's') moveFarmerTo(G.farmer.col, Math.min(FIELD.rows - 1, G.farmer.row + 1));
  else if (k === 'arrowleft' || k === 'a') moveFarmerTo(Math.max(0, G.farmer.col - 1), G.farmer.row);
  else if (k === 'arrowright' || k === 'd') moveFarmerTo(Math.min(FIELD.cols - 1, G.farmer.col + 1), G.farmer.row);
});

// ---- game start ----
function startGame() {
  const keepBest = { ...G.stats };
  const fresh = freshState();
  fresh.stats.bestDay = keepBest.bestDay;
  fresh.stats.bestTotal = keepBest.bestTotal;
  fresh.rng = G.rng;
  Object.assign(G, fresh);
  initQuests();
  startDay();
  G.screen = 'play';
  const c = plotCenter(farmerPlotIndex());
  G.farmer.px = c.x; G.farmer.py = c.y + 46; G.farmer.tx = c.x; G.farmer.ty = c.y + 46;
  showMsg('Day 1 — hoe the grass, plant seeds, water them!');
}

// ---- update ----
function update(dt) {
  G.time += dt;
  if (G.msg) { G.msgT -= dt; if (G.msgT <= 0) G.msg = null; }
  // particles + floats always animate
  for (const p of G.particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 260 * dt; p.life -= dt; }
  G.particles = G.particles.filter((p) => p.life > 0);
  for (const f of G.floats) { f.y -= 34 * dt; f.life -= dt; }
  G.floats = G.floats.filter((f) => f.life > 0);
  // farmer walks toward target
  const f = G.farmer;
  const dx = f.tx - f.px, dy = f.ty - f.py;
  const d = Math.hypot(dx, dy);
  if (d > 4) {
    const sp = 420 * dt;
    f.px += (dx / d) * Math.min(sp, d);
    f.py += (dy / d) * Math.min(sp, d);
    f.moving = true;
  } else f.moving = false;

  if (G.screen !== 'play') return;

  // day clock
  G.dayT += dt / DAY_LENGTH_S;
  if (G.rain.active) {
    G.rain.t -= dt;
    if (G.rain.t <= 0) G.rain.active = false;
  }
  // crops grow only while their plot is wet
  const winter = G.season === 'winter';
  for (const p of G.plots) {
    if (p.crop && p.wet && p.crop.growth < 1) {
      let rate = dt / CROPS[p.crop.type].growS;
      if (winter) rate *= WINTER_GROWTH;
      if (p.crop.fert) rate *= 2;
      p.crop.growth = Math.min(1, p.crop.growth + rate);
    }
  }
  // crow timer
  if (!G.crow) {
    G.crowTimer -= dt;
    if (G.crowTimer <= 0) spawnCrow();
  } else if (G.crow.state === 'landed') {
    G.crow.tLeft -= dt;
    if (G.crow.tLeft <= 0) {
      const p = G.plots[G.crow.plot];
      if (p.crop) p.crop = null;
      showMsg('A crow ate your crop!');
      G.crow = null;
      G.crowTimer = CROW_EVERY_S * (0.8 + G.rng() * 0.5);
    }
  }
  updateQuests(dt);
  if (G.dayT >= 1) endDay();
}

// ---- screenshot scenes (?shot=...) ----
function applyShot() {
  const params = new URLSearchParams(location.search);
  const seedParam = params.get('seed');
  // ?seed= alone (no shot) also seeds the RNG, so automated runs are
  // deterministic: quests, rain and crow timing repeat exactly.
  if (seedParam) G.rng = mulberry32(Number(seedParam));
  const shot = params.get('shot');
  const seed = Number(params.get('seed') || '7');
  if (!shot) return;
  G.rng = mulberry32(seed);
  G.screen = 'play';
  initQuests();
  const plant = (index, type, growth, golden = false) => {
    const p = G.plots[index];
    p.state = 'soil'; p.wet = true;
    p.crop = { type, growth, golden, fert: false };
  };
  if (shot === 'farm') {
    G.day = 3; G.season = 'summer'; G.dayT = 0.45;
    G.coins = 248; G.water = 12;
    G.owned.sprinkler = true;
    [0, 1, 2, 4, 5, 6, 8, 9, 11, 13, 14, 15, 17, 19, 20, 22].forEach((i, k) => {
      const type = CROP_ORDER[k % 5];
      plant(i, type, [0.15, 0.4, 0.65, 0.9, 1][k % 5], false);
    });
    plant(3, 'wheat', 1, true); // golden ripe wheat
    plant(10, 'pumpkin', 0.85, false);
    plant(16, 'tomato', 1, false);
    G.quests[0].progress = 4; G.quests[0].target = 6; G.quests[0].label = 'Harvest 6 crops';
    G.quests[1].label = 'Harvest a Golden crop'; G.quests[1].target = 1; G.quests[1].kind = 'golden';
    G.quests[2].label = 'Shoo a crow away'; G.quests[2].target = 1; G.quests[2].kind = 'crow';
    G.seeds = { wheat: 6, carrot: 4, tomato: 3, berry: 2, pumpkin: 1 };
    G.harvested = { wheat: 12, carrot: 5, tomato: 3, berry: 4, pumpkin: 1 };
    const c = plotCenter(10);
    G.farmer.px = c.x; G.farmer.py = c.y + 46; G.farmer.tx = c.x; G.farmer.ty = c.y + 46;
    G.farmer.col = 4; G.farmer.row = 1;
  } else if (shot === 'crow') {
    G.day = 2; G.season = 'spring'; G.dayT = 0.3;
    G.coins = 121; G.water = 9;
    [6, 7, 8, 9, 10, 12, 13, 14, 15].forEach((i, k) => plant(i, CROP_ORDER[k % 5], [0.3, 0.6, 1, 0.8, 0.5][k % 5]));
    plant(8, 'tomato', 1, false);
    G.crow = { plot: 8, tLeft: 10, state: 'landed' };
    const c = plotCenter(9);
    G.farmer.px = c.x; G.farmer.py = c.y + 46; G.farmer.tx = c.x; G.farmer.ty = c.y + 46;
    G.farmer.col = 3; G.farmer.row = 1;
  } else if (shot === 'shop') {
    G.day = 4; G.season = 'autumn'; G.dayT = 0.2;
    G.coins = 260; G.water = 12;
    G.owned.bigCan = true; G.waterMax = CAN_BIG; G.water = 20;
    G.owned.fertilizerCharges = 3;
    G.shopOpen = true;
    [0, 1, 6, 7, 12].forEach((i, k) => plant(i, CROP_ORDER[k % 5], 0.5));
  } else if (shot === 'summary') {
    G.day = 3; G.season = 'summer';
    G.summary = {
      day: 3, season: 'summer', rainy: false, harvested: 9, earned: 214,
      quests: 2, golden: 1, crows: 1, watered: 14, tip: SEASON_TIP.summer,
    };
    G.stats.bestDay = 214;
    G.screen = 'summary';
  }
  window.__shotReady = true;
}

// ---- boot ----
const farmerStart = plotCenter(farmerPlotIndex());
G.farmer.px = farmerStart.x; G.farmer.py = farmerStart.y + 46;
G.farmer.tx = farmerStart.x; G.farmer.ty = farmerStart.y + 46;
initQuests();

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  update(dt);
  render(ctx, G);
  requestAnimationFrame(frame);
}
applyShot();
requestAnimationFrame(frame);

// hooks for the automated playtest (and curious players)
window.__game = G;
window.__actOnPlot = actOnPlot;
window.__buySeed = buySeed;
window.__buyUpgrade = buyUpgrade;
window.__shooCrow = shooCrow;
window.__endDay = endDay;
window.__nextDay = nextDay;
window.__startGame = startGame;
window.__ready = true;
