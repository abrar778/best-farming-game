// Golden Acres v9 — game logic: farming sim, fair orders, mill, energy, crow.
// Written fresh for this version. Rendering lives in render.js.

import {
  CROPS, CROP_ORDER, SEASONS, SEASON_NAMES, SEASON_FAV_BONUS, WINTER_GROWTH,
  DAY_LENGTH, DAYS_PER_SEASON, GRID_COLS, GRID_ROWS, PLOT_SPACING, CAN_MAX, ENERGY_MAX,
  ENERGY_COST, UPGRADES, ORDER_TEMPLATES, FISH_COINS, FISH_COOLDOWN, SAUNG_COOLDOWN,
  CROW_INTERVAL, CROW_TIMEOUT, CROW_REWARD, GOLDEN_CHANCE, GOLDEN_MULT,
  WINDMILL_WHEAT_BONUS, FLOUR_SELL, MILL_TIME, FAIR_DAY_BONUS,
} from './config.js';
import { createView, cropMeshes, syncView, pickAt, toScreen } from './render.js';

const THREE = window.THREE;
const $ = (id) => document.getElementById(id);
const NPLOTS = GRID_COLS * GRID_ROWS;

// ---------- seeded rng (for deterministic screenshot presets) ----------
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');
const SEED = parseInt(params.get('seed') || '1', 10);
const rng = mulberry32(SEED * 7919 + 13);

// ---------- state ----------
const S = {
  started: false, paused: false, muted: true,
  coins: 0,
  seeds: { wheat: 6, carrot: 4, tomato: 3, berry: 2, pumpkin: 1 },
  stock: { wheat: 0, flour: 0 },
  water: CAN_MAX, energy: ENERGY_MAX,
  day: 1, dayFrac: 0.08, seasonIdx: 0,
  plots: [],
  orders: [],
  upgrades: new Set(),
  tool: 'hoe',
  weather: 'sunny', raining: false,
  fairDayCrop: 'wheat',
  crowActive: false, crowPlot: -1, crowTimer: CROW_INTERVAL, crowLeft: 0, crowEnabled: true,
  dayFrozen: false,
  milling: false, millTimer: 0, flourReady: false,
  fishCd: 0, saungCd: 0,
  stats: { harvested: 0, earned: 0, orders: 0, golden: 0, crows: 0, fish: 0, planted: 0, flour: 0, watered: 0 },
  ledger: [],
  sprinklerTimer: 0,
  dayEnded: false,
  best: 0,
};
try { S.best = parseInt(localStorage.getItem('ga9_best') || '0', 10) || 0; } catch (e) { /* no storage */ }

function newPlot() {
  return { tilled: false, crop: null, stage: 0, growth: 0, watered: false, golden: false, fert: false };
}
for (let i = 0; i < NPLOTS; i++) S.plots.push(newPlot());

// ---------- audio (off by default) ----------
let actx = null;
function beep(freq, dur = 0.08, type = 'sine', vol = 0.05) {
  if (S.muted) return;
  try {
    if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)();
    const o = actx.createOscillator(), g = actx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(vol, actx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, actx.currentTime + dur);
    o.connect(g); g.connect(actx.destination);
    o.start(); o.stop(actx.currentTime + dur);
  } catch (e) { /* audio unavailable */ }
}

// ---------- view ----------
const view = createView($('scene'));
const canvas = $('scene');

// ---------- helpers ----------
function season() { return SEASONS[S.seasonIdx]; }
function seasonDay() { return ((S.day - 1) % DAYS_PER_SEASON) + 1; }
function clockStr() {
  const mins = 360 + Math.floor(S.dayFrac * 1080); // 06:00 -> 24:00
  const h = Math.floor(mins / 60) % 24, m = mins % 60;
  return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0');
}
function toast(msg, ms = 2200) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.remove('hidden');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.add('hidden'), ms);
}
function addCoins(n, why) {
  S.coins += n;
  S.stats.earned += n;
  if (n > 0) S.ledger.push({ day: S.day, text: `+${n}c ${why}` });
}
function spendEnergy(n) {
  if (S.energy < n) { toast('Too tired — rest at the saung to recover energy'); return false; }
  S.energy -= n;
  return true;
}

// ---------- fair orders ----------
function orderLabel(o) {
  switch (o.kind) {
    case 'deliver': return o.crop === 'flour' ? `Deliver ${o.n} Flour` : `Deliver ${o.n} ${CROPS[o.crop].name}`;
    case 'harvest': return `Harvest ${o.n} crops`;
    case 'water': return `Water ${o.n} plots`;
    case 'golden': return 'Harvest a Golden crop';
    case 'crow': return 'Shoo a crow away';
    case 'saung': return 'Rest at the saung';
    default: return 'Order';
  }
}
function orderProgress(o) {
  switch (o.kind) {
    case 'deliver': return o.crop === 'flour' ? S.stock.flour : S.stock[o.crop] || 0;
    case 'harvest': return S.stats.harvested;
    case 'water': return S.stats.watered;
    case 'golden': return S.stats.golden;
    case 'crow': return S.stats.crows;
    case 'saung': return S._saungRests || 0;
    default: return 0;
  }
}
function orderBase(o) {
  switch (o.kind) {
    case 'deliver': return o.n;
    case 'harvest': return S._orderStartHarvest || 0;
    case 'water': return S._orderStartWater || 0;
    default: return 0;
  }
}
function newOrder(exclude) {
  const pool = ORDER_TEMPLATES.filter((t) => !exclude.includes(t.kind + ':' + (t.crop || '')));
  const t = pool[Math.floor(rng() * pool.length)] || ORDER_TEMPLATES[0];
  const o = { ...t, done: false };
  if (o.kind === 'harvest') o._base = S.stats.harvested;
  if (o.kind === 'water') o._base = S.stats.watered;
  return o;
}
function refreshOrders() {
  while (S.orders.length < 3) S.orders.push(newOrder(S.orders.map((o) => o.kind + ':' + (o.crop || ''))));
  const box = $('orders');
  box.innerHTML = '';
  for (const o of S.orders) {
    const cur = Math.max(0, orderProgress(o) - (o._base || 0));
    const done = cur >= o.n;
    const div = document.createElement('div');
    div.className = 'panel order';
    div.innerHTML = `<div class="order-title">📋 ${orderLabel(o)}</div>
      <div class="order-bar"><div class="order-fill" style="width:${Math.min(100, (cur / o.n) * 100)}%"></div></div>
      <div class="order-sub"><span>${Math.min(cur, o.n)}/${o.n} · Reward +${o.reward} coins</span>
      <button ${done ? '' : 'disabled'}>Deliver</button></div>`;
    div.querySelector('button').addEventListener('click', () => deliverOrder(o));
    box.appendChild(div);
  }
}
function deliverOrder(o) {
  const cur = Math.max(0, orderProgress(o) - (o._base || 0));
  if (cur < o.n) return;
  if (o.kind === 'deliver') {
    if (o.crop === 'flour') S.stock.flour -= o.n;
    else S.stock[o.crop] -= o.n;
  }
  addCoins(o.reward, 'fair order');
  S.stats.orders++;
  S.orders = S.orders.filter((x) => x !== o);
  S.orders.push(newOrder(S.orders.map((x) => x.kind + ':' + (x.crop || ''))));
  beep(880, 0.12, 'triangle', 0.06);
  toast(`Fair order delivered! +${o.reward} coins`);
  refreshOrders();
  updateHUD();
}

// ---------- plot actions ----------
function plotPos(i) {
  const ox = -((GRID_COLS - 1) * PLOT_SPACING) / 2;
  const oz = -((GRID_ROWS - 1) * PLOT_SPACING) / 2;
  return { x: ox + (i % GRID_COLS) * PLOT_SPACING, z: oz + Math.floor(i / GRID_COLS) * PLOT_SPACING };
}
function applyTool(i, tool) {
  const p = S.plots[i];
  tool = tool || S.tool;
  if (tool === 'hoe') {
    if (p.tilled) { toast('Already tilled'); return; }
    if (!spendEnergy(ENERGY_COST.hoe)) return;
    p.tilled = true;
    beep(220, 0.06, 'square', 0.04);
  } else if (tool === 'water') {
    if (!p.crop) { toast('Nothing to water'); return; }
    if (p.watered) { toast('Already watered'); return; }
    if (S.water <= 0) { toast('Can is empty — refill at the well'); return; }
    if (!spendEnergy(ENERGY_COST.water)) return;
    S.water--;
    p.watered = true;
    S.stats.watered++;
    beep(520, 0.08, 'sine', 0.05);
  } else if (tool === 'harvest') {
    if (!p.crop || p.stage < 3) { toast('Not ripe yet'); return; }
    if (!spendEnergy(ENERGY_COST.harvest)) return;
    harvestPlot(i);
  } else if (CROPS[tool]) {
    if (!p.tilled) { toast('Hoe the plot first'); return; }
    if (p.crop) { toast('Already planted'); return; }
    if (S.seeds[tool] <= 0) { toast(`No ${CROPS[tool].name} seeds — buy more in the Shop`); return; }
    if (!spendEnergy(ENERGY_COST.plant)) return;
    S.seeds[tool]--;
    p.crop = tool;
    p.stage = 0; p.growth = 0; p.watered = false;
    p.golden = Math.random() < GOLDEN_CHANCE;
    p.fert = (S._fertLeft || 0) > 0;
    if (p.fert) S._fertLeft--;
    S.stats.planted++;
    beep(440, 0.07, 'sine', 0.05);
  }
  updateHUD();
}
function harvestPlot(i) {
  const p = S.plots[i];
  const cfg = CROPS[p.crop];
  let pay = cfg.sell;
  if (season() === cfg.fav) pay *= SEASON_FAV_BONUS;
  if (S.fairDayCrop === p.crop) pay = Math.round(pay * FAIR_DAY_BONUS);
  if (p.golden) pay *= GOLDEN_MULT;
  if (p.crop === 'wheat') pay += WINDMILL_WHEAT_BONUS;
  if (S.upgrades.has('bigBasket')) pay = Math.round(pay * 1.25);
  S.stock[p.crop] = (S.stock[p.crop] || 0) + 1;
  addCoins(pay, `harvest ${cfg.name}${p.golden ? ' (golden!)' : ''}`);
  S.stats.harvested++;
  if (p.golden) S.stats.golden++;
  if (p.golden) toast(`Golden ${cfg.name}! +${pay} coins`);
  p.crop = null; p.stage = 0; p.growth = 0; p.watered = false; p.golden = false; p.fert = false;
  beep(660, 0.09, 'triangle', 0.05);
  refreshOrders();
}

// ---------- landmarks ----------
function fishPond() {
  if (S.fishCd > 0) { toast(`Fishing rod resting (${Math.ceil(S.fishCd)}s)`); return; }
  if (!spendEnergy(ENERGY_COST.fish)) return;
  S.fishCd = FISH_COOLDOWN;
  addCoins(FISH_COINS, 'fishing');
  S.stats.fish++;
  toast(`Caught a fish! +${FISH_COINS} coins`);
  beep(760, 0.1, 'sine', 0.05);
  updateHUD();
}
function restSaung() {
  if (S.saungCd > 0) { toast(`Saung resting (${Math.ceil(S.saungCd)}s)`); return; }
  S.saungCd = SAUNG_COOLDOWN;
  S.water = S.upgrades.has('bigCan') ? 20 : CAN_MAX;
  S.energy = ENERGY_MAX;
  S._saungRests = (S._saungRests || 0) + 1;
  toast('Rested at the saung — water and energy refilled');
  beep(520, 0.15, 'sine', 0.05);
  refreshOrders();
  updateHUD();
}
function refillWell() {
  S.water = S.upgrades.has('bigCan') ? 20 : CAN_MAX;
  toast('Water can refilled at the well');
  updateHUD();
}

// ---------- crow ----------
function spawnCrow() {
  const grown = S.plots.map((p, i) => (p.crop ? i : -1)).filter((i) => i >= 0);
  if (!grown.length) return;
  S.crowPlot = grown[Math.floor(Math.random() * grown.length)];
  S.crowActive = true;
  S.crowLeft = CROW_TIMEOUT;
  toast('A crow is eyeing your crops! Click it to shoo it away');
}
function shooCrow() {
  if (!S.crowActive) return;
  S.crowActive = false;
  S.crowPlot = -1;
  addCoins(CROW_REWARD, 'shooing the crow');
  S.stats.crows++;
  toast(`Crow shooed! +${CROW_REWARD} coins`);
  beep(980, 0.1, 'square', 0.05);
  refreshOrders();
  updateHUD();
}
function crowEats() {
  const p = S.plots[S.crowPlot];
  if (p && p.crop) {
    p.crop = null; p.stage = 0; p.growth = 0; p.watered = false; p.golden = false;
    toast('The crow ate a crop!');
  }
  S.crowActive = false;
  S.crowPlot = -1;
  updateHUD();
}

// ---------- mill ----------
function openMill() {
  const m = $('modal');
  m.innerHTML = `<h2>🌾 Market &amp; Mill</h2>
    <div class="row"><span>Wheat in stock</span><b>${S.stock.wheat}</b></div>
    <div class="row"><span>Flour in stock (sells ${FLOUR_SELL}c)</span><b>${S.stock.flour}</b></div>
    <div class="row"><span>Mill status</span><b>${S.milling ? `Milling… ${Math.ceil(S.millTimer)}s left` : S.flourReady ? 'Flour ready!' : 'Idle'}</b></div>
    <h3>Watermill</h3>
    <div class="row"><span>Put 1 wheat in the mill (ready in ${MILL_TIME}s)</span>
      <button class="buy" id="mill-put" ${S.stock.wheat > 0 && !S.milling && !S.flourReady ? '' : 'disabled'}>Put wheat</button></div>
    <div class="row"><span>Collect the milled flour</span>
      <button class="buy" id="mill-collect" ${S.flourReady ? '' : 'disabled'}>Collect</button></div>
    <h3>Market</h3>
    <div class="row"><span>Sell 1 flour for ${FLOUR_SELL}c</span>
      <button class="buy" id="mill-sell" ${S.stock.flour > 0 ? '' : 'disabled'}>Sell flour</button></div>
    <button class="close-btn" id="modal-close">Close</button>`;
  $('modal-backdrop').classList.remove('hidden');
  $('modal-close').addEventListener('click', closeModal);
  $('mill-put').addEventListener('click', () => {
    if (S.stock.wheat <= 0 || S.milling || S.flourReady) return;
    S.stock.wheat--;
    S.milling = true; S.millTimer = MILL_TIME;
    toast('Wheat is milling…');
    closeModal(); updateHUD();
  });
  $('mill-collect').addEventListener('click', () => {
    if (!S.flourReady) return;
    S.flourReady = false;
    S.stock.flour++;
    S.stats.flour++;
    $('mill-badge').classList.add('hidden');
    toast('Flour collected!');
    closeModal(); updateHUD();
  });
  $('mill-sell').addEventListener('click', () => {
    if (S.stock.flour <= 0) return;
    S.stock.flour--;
    addCoins(FLOUR_SELL, 'selling flour');
    closeModal(); updateHUD();
  });
}
function closeModal() { $('modal-backdrop').classList.add('hidden'); }

// ---------- shop ----------
function openShop() {
  const m = $('modal');
  let seedsHtml = CROP_ORDER.map((k) => `
    <div class="row"><span>${CROPS[k].name} seed</span>
      <span>${CROPS[k].seed}c · have ${S.seeds[k]}</span>
      <button class="buy" data-seed="${k}" ${S.coins >= CROPS[k].seed ? '' : 'disabled'}>Buy</button></div>`).join('');
  let upHtml = Object.entries(UPGRADES).map(([k, u]) => `
    <div class="row"><span><b>${u.name}</b><br><span class="desc">${u.desc}</span></span>
      <span>${u.price}c</span>
      <button class="buy" data-up="${k}" ${S.upgrades.has(k) ? 'disabled' : S.coins >= u.price ? '' : 'disabled'}>${S.upgrades.has(k) ? 'Owned ✓' : 'Buy'}</button></div>`).join('');
  m.innerHTML = `<h2>🛒 Shop</h2><div class="row"><span>Coins</span><b>${S.coins}</b></div>
    <h3>Seeds</h3>${seedsHtml}<h3>Upgrades</h3>${upHtml}
    <button class="close-btn" id="modal-close">Close (B)</button>`;
  $('modal-backdrop').classList.remove('hidden');
  $('modal-close').addEventListener('click', closeModal);
  m.querySelectorAll('[data-seed]').forEach((b) => b.addEventListener('click', () => {
    const k = b.dataset.seed;
    if (S.coins < CROPS[k].seed) return;
    S.coins -= CROPS[k].seed;
    S.seeds[k]++;
    beep(700, 0.07, 'sine', 0.05);
    openShop(); updateHUD();
  }));
  m.querySelectorAll('[data-up]').forEach((b) => b.addEventListener('click', () => {
    const k = b.dataset.up;
    if (S.upgrades.has(k) || S.coins < UPGRADES[k].price) return;
    S.coins -= UPGRADES[k].price;
    S.upgrades.add(k);
    if (k === 'bigCan') S.water = 20;
    if (k === 'fertilizer') S._fertLeft = 5;
    toast(`${UPGRADES[k].name} bought!`);
    beep(880, 0.1, 'triangle', 0.06);
    openShop(); updateHUD();
  }));
}

// ---------- calendar / ledger / help ----------
function openCalendar() {
  const m = $('modal');
  const rows = SEASONS.map((s, i) => `<div class="row"><span>${SEASON_NAMES[s]}</span><span>${i === S.seasonIdx ? '← now' : ''}</span></div>`).join('');
  m.innerHTML = `<h2>📅 Calendar</h2>
    <div class="row"><span>Day</span><b>${S.day} (season day ${seasonDay()} of ${DAYS_PER_SEASON})</b></div>
    <div class="row"><span>Season</span><b>${SEASON_NAMES[season()]}</b></div>
    <div class="row"><span>Fair day crop</span><b>${CROPS[S.fairDayCrop].name} +65%</b></div>${rows}
    <button class="close-btn" id="modal-close">Close</button>`;
  $('modal-backdrop').classList.remove('hidden');
  $('modal-close').addEventListener('click', closeModal);
}
function openLedger() {
  const m = $('modal');
  const rows = S.ledger.slice(-14).reverse().map((e) => `<div class="row"><span>Day ${e.day}</span><span>${e.text}</span></div>`).join('') || '<div class="row"><span>No entries yet</span></div>';
  m.innerHTML = `<h2>📒 Ledger</h2>${rows}<button class="close-btn" id="modal-close">Close</button>`;
  $('modal-backdrop').classList.remove('hidden');
  $('modal-close').addEventListener('click', closeModal);
}
function openHelp() {
  const m = $('modal');
  m.innerHTML = `<h2>❓ How to play</h2>
    <div class="summary-line">Click a plot to hoe, plant, water and harvest. Pick a tool below or press 1–9.</div>
    <div class="summary-line">Crops only grow while watered. Winter grows at half speed.</div>
    <div class="summary-line">Fill Fair Orders (left) for big coin rewards. Mill wheat into flour at the watermill.</div>
    <div class="summary-line">Fish the pond (+8c), rest at the saung (refills water + energy), shoo the crow before it eats a crop.</div>
    <div class="summary-line">Golden crops pay 5×. The windmill adds +2c on every wheat harvest.</div>
    <button class="close-btn" id="modal-close">Close</button>`;
  $('modal-backdrop').classList.remove('hidden');
  $('modal-close').addEventListener('click', closeModal);
}

// ---------- day cycle ----------
function endDay() {
  if (S.dayEnded) return;
  S.dayEnded = true;
  const earned = S.stats.earned;
  if (earned > S.best) {
    S.best = earned;
    try { localStorage.setItem('ga9_best', String(S.best)); } catch (e) { /* no storage */ }
  }
  const m = $('modal');
  m.innerHTML = `<h2>Day ${S.day} Complete</h2>
    <div class="summary-line"><b>${S.stats.harvested}</b> crops harvested</div>
    <div class="summary-line"><b>${earned}</b> coins earned</div>
    <div class="summary-line"><b>${S.stats.orders}</b> fair orders delivered</div>
    <div class="summary-line"><b>${S.stats.golden}</b> golden crops · <b>${S.stats.crows}</b> crows shooed</div>
    <div class="summary-line"><b>${S.stats.fish}</b> fish caught · <b>${S.stats.planted}</b> seeds planted · <b>${S.stats.flour}</b> flour milled</div>
    <div class="summary-line">Best day: <b>${S.best}</b> coins</div>
    <button class="close-btn" id="next-day">▶ Next Day (N)</button>`;
  $('modal-backdrop').classList.remove('hidden');
  $('next-day').addEventListener('click', nextDay);
  beep(660, 0.15, 'triangle', 0.06);
}
function nextDay() {
  closeModal();
  S.day++;
  S.dayFrac = 0.08;
  S.dayEnded = false;
  if ((S.day - 1) % DAYS_PER_SEASON === 0 && S.day > 1) {
    S.seasonIdx = (S.seasonIdx + 1) % SEASONS.length;
    toast(`A new season: ${SEASON_NAMES[season()]}`);
  }
  S.fairDayCrop = CROP_ORDER[Math.floor(Math.random() * CROP_ORDER.length)];
  S.weather = Math.random() < 0.3 ? 'rainy' : 'sunny';
  S.raining = S.weather === 'rainy';
  if (S.raining) {
    for (const p of S.plots) if (p.crop) p.watered = true;
  }
  S.stats = { harvested: 0, earned: 0, orders: 0, golden: 0, crows: 0, fish: 0, planted: 0, flour: 0, watered: 0 };
  S._saungRests = 0;
  updateHUD();
}

// ---------- HUD ----------
const TOOLS = [
  { id: 'hoe', ico: '🪓', label: 'Hoe', key: '1' },
  { id: 'water', ico: '💧', label: 'Water', key: '2' },
  { id: 'harvest', ico: '🧺', label: 'Harvest', key: '3' },
  ...CROP_ORDER.map((k, i) => ({ id: k, ico: { wheat: '🌾', carrot: '🥕', tomato: '🍅', berry: '🫐', pumpkin: '🎃' }[k], label: CROPS[k].name, key: String(4 + i) })),
  { id: 'shop', ico: '🛒', label: 'Shop', key: '8' },
  { id: 'well', ico: '🪣', label: 'Well', key: '9' },
];
function buildToolbar() {
  const tb = $('toolbar');
  tb.innerHTML = '';
  for (const t of TOOLS) {
    const b = document.createElement('button');
    b.className = 'tool' + (S.tool === t.id ? ' active' : '');
    b.innerHTML = `<span class="t-ico">${t.ico}</span>${t.label}<span class="t-key"> ${t.key}</span>`;
    b.addEventListener('click', () => {
      if (t.id === 'shop') { openShop(); return; }
      if (t.id === 'well') { refillWell(); return; }
      S.tool = t.id;
      buildToolbar();
    });
    tb.appendChild(b);
  }
}
function buildGuide() {
  $('guide-list').innerHTML = CROP_ORDER.map((k) => {
    const c = CROPS[k];
    return `<div>● ${c.name} ${c.grow}s · ${c.sell}c · ×2 ${SEASON_NAMES[c.fav]}</div>`;
  }).join('');
}
function updateHUD() {
  $('coins').textContent = S.coins.toLocaleString();
  const canMax = S.upgrades.has('bigCan') ? 20 : CAN_MAX;
  $('water').textContent = `${S.water} / ${canMax}`;
  $('energy-fill').style.width = `${S.energy}%`;
  $('energy-num').textContent = `${Math.round(S.energy)} / ${ENERGY_MAX}`;
  $('day-line').textContent = `Day ${S.day} · ${SEASON_NAMES[season()]} · ${S.weather === 'rainy' ? 'Rainy' : 'Sunny'}`;
  $('day-fill').style.width = `${Math.round(S.dayFrac * 100)}%`;
  $('clock-line').textContent = clockStr();
  $('fairday-panel').textContent = `FAIR DAY: ${CROPS[S.fairDayCrop].name} +65%`;
  $('seeds-line').textContent = `SEEDS ${CROP_ORDER.map((k) => `${CROPS[k].name} ${S.seeds[k]}`).join(' ')}`;
  $('harvest-line').textContent = `HARVESTED ${S.stats.harvested} crops · Best day: ${S.best} coins · Flour: ${S.stock.flour} · Wheat: ${S.stock.wheat}`;
  $('sound-btn').textContent = S.muted ? '🔇' : '🔊';
  $('pause-btn').textContent = S.paused ? '▶' : '⏸';
  $('mill-badge').classList.toggle('hidden', !S.flourReady);
}

// ---------- input ----------
canvas.addEventListener('click', (e) => {
  if (!S.started || S.paused) return;
  if (!$('modal-backdrop').classList.contains('hidden')) return;
  const hit = pickAt(view, e.clientX, e.clientY);
  if (!hit) return;
  if (hit.type === 'crow') { shooCrow(); return; }
  if (hit.type === 'pond') { fishPond(); return; }
  if (hit.type === 'saung') { restSaung(); return; }
  if (hit.type === 'mill') { openMill(); return; }
  if (hit.type === 'well') { refillWell(); return; }
  if (hit.type === 'windmill') { toast('The windmill adds +2c on every wheat harvest'); return; }
  if (hit.type === 'plot') {
    const pos = plotPos(hit.index);
    view.farmer.queue.push([pos.x, pos.z, hit.index, S.tool]);
  }
});
window.addEventListener('keydown', (e) => {
  if (!S.started) return;
  const k = e.key.toLowerCase();
  if (k === 'b') { openShop(); return; }
  if (k === 'n') { if (!S.dayEnded) endDay(); return; }
  if (k === 'p') { S.paused = !S.paused; updateHUD(); return; }
  if (k === 'm') { S.muted = !S.muted; updateHUD(); return; }
  if (k === 'escape') { closeModal(); return; }
  const t = TOOLS.find((x) => x.key === k);
  if (t) {
    if (t.id === 'shop') { openShop(); return; }
    if (t.id === 'well') { refillWell(); return; }
    S.tool = t.id;
    buildToolbar();
    return;
  }
  // WASD / space: walk the player farmer
  const step = 2.2;
  const f = view.farmer;
  if (k === 'w') f.queue.push([f.x, f.z - step, -1]);
  if (k === 's') f.queue.push([f.x, f.z + step, -1]);
  if (k === 'a') f.queue.push([f.x - step, f.z, -1]);
  if (k === 'd') f.queue.push([f.x + step, f.z, -1]);
  if (k === ' ') { e.preventDefault(); f.queue.push([f.x, f.z + step, -1]); }
});
$('sound-btn').addEventListener('click', () => { S.muted = !S.muted; updateHUD(); });
$('pause-btn').addEventListener('click', () => { S.paused = !S.paused; updateHUD(); });
$('mill-badge').addEventListener('click', openMill);
document.querySelectorAll('#menu-row button').forEach((b) => b.addEventListener('click', () => {
  const m = b.dataset.menu;
  if (m === 'shop') openShop();
  if (m === 'mill') openMill();
  if (m === 'calendar') openCalendar();
  if (m === 'endday') { if (!S.dayEnded) endDay(); }
  if (m === 'ledger') openLedger();
  if (m === 'help') openHelp();
}));
$('start-btn').addEventListener('click', () => {
  $('title-screen').style.display = 'none';
  S.started = true;
  beep(660, 0.1, 'triangle', 0.05);
});

// ---------- sim loop ----------
let lastT = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - lastT) / 1000) * (S.timeScale || 1);
  lastT = now;
  if (!S.started || S.paused) {
    view.renderer.render(view.scene, view.camera);
    return;
  }
  const t = now / 1000;
  // day clock (frozen during playtest phases via GA.setDayFrozen)
  if (!S.dayFrozen) {
    S.dayFrac += dt / DAY_LENGTH;
    if (S.dayFrac >= 1) {
      S.dayFrac = 1;
      endDay();
    }
  }
  // crop growth (only while watered)
  const growRate = season() === 'winter' ? WINTER_GROWTH : 1;
  for (const p of S.plots) {
    if (p.crop && p.watered && p.stage < 3) {
      const rate = (1 / CROPS[p.crop].grow) * growRate * (p.fert ? 2 : 1);
      p.growth += dt * rate;
      if (p.growth >= 1) {
        p.growth = 0;
        p.stage++;
        if (p.stage < 3) p.watered = false; // needs watering again each stage
      }
    }
  }
  // crow timing (random spawns can be disabled by the playtest harness)
  if (S.crowEnabled && !S.crowActive) {
    S.crowTimer -= dt;
    if (S.crowTimer <= 0) {
      S.crowTimer = CROW_INTERVAL + Math.random() * 20;
      spawnCrow();
    }
  } else if (S.crowActive) {
    S.crowLeft -= dt;
    if (S.crowLeft <= 0) crowEats();
  }
  // mill
  if (S.milling) {
    S.millTimer -= dt;
    if (S.millTimer <= 0) {
      S.milling = false;
      S.flourReady = true;
      $('mill-badge').classList.remove('hidden');
      toast('Mill: Flour Ready!');
      updateHUD();
    }
  }
  // cooldowns
  if (S.fishCd > 0) S.fishCd -= dt;
  if (S.saungCd > 0) S.saungCd -= dt;
  // sprinkler
  if (S.upgrades.has('sprinkler')) {
    S.sprinklerTimer -= dt;
    if (S.sprinklerTimer <= 0) {
      S.sprinklerTimer = 4;
      const dry = S.plots.map((p, i) => (p.crop && !p.watered ? i : -1)).filter((i) => i >= 0);
      if (dry.length) {
        const i = dry[Math.floor(Math.random() * dry.length)];
        S.plots[i].watered = true;
        S.stats.watered++;
      }
    }
  }
  // farmer: walk to the queued job first, apply the tool on arrival
  const f = view.farmer;
  if (f.current && !f.moving) {
    const idx = f.current[2];
    const tool = f.current[3];
    f.current = null;
    if (idx >= 0) applyTool(idx, tool);
  }
  if (!f.current && f.queue.length) {
    f.current = f.queue.shift();
    f.tx = f.current[0]; f.tz = f.current[1]; f.moving = true;
  }
  // sync render
  syncView(view, {
    plots: S.plots,
    crowActive: S.crowActive, crowPlot: S.crowPlot,
    raining: S.raining,
    dayFrac: S.dayFrac,
    milling: S.milling,
    sprinklerOwned: S.upgrades.has('sprinkler'),
  }, dt, t);
  view.renderer.render(view.scene, view.camera);
}

// ---------- screenshot presets ----------
function applyShotPreset() {
  if (!SHOT) return;
  S.started = true;
  $('title-screen').style.display = 'none';
  S.day = 3;
  S.dayFrac = 0.32;
  S.coins = 1480;
  S.best = 214;
  S.stock.wheat = 4;
  // pre-grown farm: varied stages, one golden wheat
  const layout = [
    ['wheat', 3, true], ['carrot', 2, false], ['tomato', 3, false], ['berry', 2, false], ['wheat', 1, false], ['carrot', 0, false],
    ['berry', 1, false], ['carrot', 2, false], ['tomato', 2, false], ['berry', 3, false], ['pumpkin', 3, false], ['wheat', 3, false],
    [null, 0, false], ['wheat', 3, false], ['carrot', 1, false], ['berry', 1, false], ['tomato', 1, false], ['carrot', 0, false],
    ['carrot', 0, false], ['berry', 2, false], [null, 0, false], ['wheat', 3, false], ['tomato', 3, false], ['carrot', 1, false],
  ];
  S.plots.forEach((p, i) => {
    const [crop, stage, golden] = layout[i];
    if (crop) {
      p.tilled = true; p.crop = crop; p.stage = stage; p.watered = stage < 3; p.golden = golden;
    } else {
      p.tilled = i % 3 !== 0;
    }
  });
  S.stats.harvested = 9;
  if (SHOT === 'crow') {
    S.crowActive = true; S.crowPlot = 2; S.crowLeft = 10;
  }
  if (SHOT === 'shop') {
    S.coins = 1480;
    S.upgrades.add('sprinkler');
    setTimeout(openShop, 300);
  }
  if (SHOT === 'summary') {
    S.stats.earned = 214; S.stats.orders = 2; S.stats.golden = 1; S.stats.crows = 1;
    S.stats.fish = 1; S.stats.planted = 6; S.stats.flour = 1;
    setTimeout(endDay, 300);
  }
  S.orders = [];
  refreshOrders();
  updateHUD();
}

// ---------- debug API for the playtest harness ----------
window.GA = {
  state: () => ({
    coins: S.coins, water: S.water, energy: S.energy, day: S.day, dayFrac: S.dayFrac,
    season: season(), started: S.started,
    plots: S.plots.map((p) => ({ tilled: p.tilled, crop: p.crop, stage: p.stage, watered: p.watered, golden: p.golden })),
    orders: S.orders.map((o) => ({ label: orderLabel(o), progress: Math.max(0, orderProgress(o) - (o._base || 0)), n: o.n })),
    stats: { ...S.stats },
    crowActive: S.crowActive, crowPlot: S.crowPlot,
    flourReady: S.flourReady, milling: S.milling, stock: { ...S.stock },
    farmerQueue: view.farmer.queue.length, farmerMoving: view.farmer.moving,
    cowPair: {
      farmer: [view.cowPair.f2.position.x, view.cowPair.f2.position.z],
      cow: [view.cowPair.cow.position.x, view.cowPair.cow.position.z],
    },
  }),
  setDayTime: (f) => { S.dayFrac = f; },
  setTimeScale: (n) => { S.timeScale = n; },
  setCrowEnabled: (b) => { S.crowEnabled = !!b; },
  setDayFrozen: (b) => { S.dayFrozen = !!b; },
  giveCoins: (n) => { S.coins += n; updateHUD(); },
  giveSeeds: () => { for (const k of CROP_ORDER) S.seeds[k] += 20; updateHUD(); },
  setEnergy: (n) => { S.energy = n; updateHUD(); },
  setWater: (n) => { S.water = n; updateHUD(); },
  forceCrow: (plot) => { S.crowPlot = plot; S.crowActive = true; S.crowLeft = 11; },
  forceGolden: (i) => { const p = S.plots[i]; if (p.crop) { p.golden = true; } },
  millReady: () => { S.milling = false; S.flourReady = true; $('mill-badge').classList.remove('hidden'); updateHUD(); },
  plotScreen: (i) => {
    const pos = plotPos(i);
    return toScreen(view, new THREE.Vector3(pos.x, 0.5, pos.z));
  },
  landmarkScreen: (type) => {
    const map = {
      pond: [-11.5, 0.3, 8], saung: [-11.5, 1.2, 2.5], mill: [10.8, 1.5, -6.5],
      well: [11, 1, 5], windmill: [-11.5, 2.5, -7],
      crow: view.crow.group.visible ? [view.crow.group.position.x, 1, view.crow.group.position.z] : [0, 1, 0],
      cow: [view.cowPair.cow.position.x, 1, view.cowPair.cow.position.z],
      cowfarmer: [view.cowPair.f2.position.x, 1, view.cowPair.f2.position.z],
    };
    const p = map[type];
    return p ? toScreen(view, new THREE.Vector3(p[0], p[1], p[2])) : null;
  },
  start: () => {
    $('title-screen').style.display = 'none';
    S.started = true;
  },
};

// ---------- boot ----------
buildToolbar();
buildGuide();
refreshOrders();
updateHUD();
$('title-best').textContent = S.best > 0 ? `Best day: ${S.best} coins` : '';
applyShotPreset();
requestAnimationFrame(frame);
