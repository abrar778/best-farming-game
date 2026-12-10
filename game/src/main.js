// Golden Acres 3D — game logic (fresh for v6).
// 2D-style farming rules on a readable 3D farm: tools, seasons, quests,
// crow, golden crops, upgrades, pond, windmill, saung.

import { GRID_COLS, GRID_ROWS, PLOT, GAP, DAY_LEN, SEASON_LEN, CAN_BASE, FISH_COINS, FISH_COOLDOWN, SAUNG_COOLDOWN, CROW_TIME, GOLDEN_CHANCE, CROPS, CROP_KEYS, SEASONS, UPGRADES, UPGRADE_KEYS, QUEST_TEMPLATES, START, makeRng } from './config.js';
import { createRenderer } from './render.js';

const params = new URLSearchParams(location.search);
const SEED = params.get('seed') ? parseInt(params.get('seed'), 10) : null;
const SHOT = params.get('shot') || '';
const AUTO = params.get('auto') === '1' || !!SHOT;
const rng = SEED !== null ? makeRng(SEED) : Math.random;
const rand = (a, b) => a + rng() * (b - a);

const canvas = document.getElementById('scene');
const R = createRenderer(canvas);
R.resize();
window.addEventListener('resize', () => R.resize());

// ---------- state ----------
const N = GRID_COLS * GRID_ROWS;
const state = {
  started: false, paused: false, over: false,
  coins: START.coins,
  seeds: { ...START.seeds },
  water: CAN_BASE, canMax: CAN_BASE,
  day: 1, dayT: 0.12, // 0..1 through the day (starts morning)
  seasonIdx: 0,
  plots: Array.from({ length: N }, () => ({ tilled: false, water: 0, crop: null, growth: 0, stage: -1, golden: false, fert: false })),
  tool: 'hoe',
  quests: [],
  owned: {}, fertCharges: 0,
  stats: { harvested: 0, earned: 0, planted: 0, watered: 0, golden: 0, crows: 0, fish: 0, rested: 0, questsDone: 0, wheat: 0, pumpkin: 0, upgrades: 0, dayReached: 1 },
  dayStats: { harvested: 0, earned: 0, golden: 0, crows: 0, fish: 0, planted: 0 },
  crow: { active: false, plot: -1, timer: 0, flying: 0, from: null, to: null },
  crowNext: 50,
  raining: false, rainT: 0, rainNext: rand(28, 45),
  fishCd: 0, saungCd: 0,
  farmer: { x: 0, z: 6.4, tx: 0, tz: 6.4, moving: false, dir: 0, walkPhase: 0 },
  queue: [], // queued actions: {kind:'plot',plot,tool} | {kind:'fish'} | {kind:'saung'}
  restT: 0,
  best: parseInt(localStorage.getItem('ga6_best') || '0', 10),
  soundOn: false,
};
const season = () => SEASONS[state.seasonIdx];
window.GA = { state, R };

// ---------- audio (off by default) ----------
let actx = null;
function beep(freq, dur, type, vol) {
  if (!state.soundOn) return;
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    const o = actx.createOscillator(), g = actx.createGain();
    o.type = type || 'sine'; o.frequency.value = freq;
    g.gain.setValueAtTime(vol || 0.08, actx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, actx.currentTime + dur);
    o.connect(g); g.connect(actx.destination);
    o.start(); o.stop(actx.currentTime + dur);
  } catch { /* no audio */ }
}
const sfx = {
  plant: () => beep(420, 0.09, 'triangle', 0.07),
  water: () => beep(620, 0.12, 'sine', 0.06),
  harvest: () => { beep(880, 0.1, 'sine', 0.08); setTimeout(() => beep(1320, 0.12, 'sine', 0.07), 70); },
  coin: () => beep(1560, 0.08, 'square', 0.04),
  crow: () => { beep(300, 0.15, 'sawtooth', 0.05); setTimeout(() => beep(240, 0.15, 'sawtooth', 0.05), 120); },
  fish: () => beep(980, 0.14, 'triangle', 0.07),
  error: () => beep(160, 0.15, 'sawtooth', 0.05),
};

// ---------- HUD ----------
const $ = (id) => document.getElementById(id);
const TOOL_NAMES = { hoe: 'Hoe', water: 'Water', harvest: 'Harvest', wheat: 'Wheat', carrot: 'Carrot', tomato: 'Tomato', berry: 'Berry', pumpkin: 'Pumpkin' };
function fmtClock() {
  const h = 6 + state.dayT * 16;
  const hh = Math.floor(h), mm = Math.floor((h - hh) * 60);
  return String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0');
}
function updateHUD() {
  $('coins').textContent = Math.floor(state.coins);
  $('water').textContent = state.water + ' / ' + state.canMax;
  $('day').textContent = 'Day ' + state.day;
  $('season').textContent = season() + (state.raining ? ' · Rain' : ' · Sunny');
  $('clock').textContent = fmtClock();
  $('daybar').style.width = (state.dayT * 100).toFixed(1) + '%';
  $('seeds').textContent = 'SEEDS ' + CROP_KEYS.map((k) => CROPS[k].name + ' ' + state.seeds[k]).join('  ');
  $('harvested').textContent = 'HARVESTED ' + state.stats.harvested + ' crops · Best day: ' + state.best + ' coins';
  document.querySelectorAll('#toolbar button').forEach((b) => b.classList.toggle('active', b.dataset.tool === state.tool));
  $('questlist').innerHTML = state.quests.map((q) => {
    const pct = Math.min(100, (q.progress / q.goal) * 100);
    return '<div class="quest"><div class="qtext">📜 ' + q.text + '</div><div class="qbar"><div style="width:' + pct + '%"></div></div><div class="qmeta">' + Math.min(q.progress, q.goal) + '/' + q.goal + ' · Reward +' + q.reward + ' coins</div></div>';
  }).join('');
  $('fishcd').textContent = state.fishCd > 0 ? '🎣 pond (' + Math.ceil(state.fishCd) + 's)' : '🎣 Click the pond to fish (+8c)';
  $('saungcd').textContent = state.saungCd > 0 ? '🛖 saung (' + Math.ceil(state.saungCd) + 's)' : '🛖 Click the saung to rest (refills water)';
  $('sndbtn').textContent = state.soundOn ? '🔊' : '🔇';
}

// ---------- quests ----------
function questProgress(kind, n) {
  state.quests.forEach((q) => {
    if (q.kind === kind || (kind === 'harvest' && (q.kind === 'wheat' || q.kind === 'pumpkin'))) {
      if (kind === 'harvest' && q.kind !== 'harvest') {
        // crop-specific quest counts only its own crop; handled by caller via kind
      }
      q.progress = Math.min(q.goal, q.progress + n);
    }
  });
  checkQuests();
}
function bump(kind, n) {
  state.quests.forEach((q) => { if (q.kind === kind) q.progress = Math.min(q.goal, q.progress + (n || 1)); });
  checkQuests();
}
function checkQuests() {
  state.quests.forEach((q) => {
    if (!q.done && q.progress >= q.goal) {
      q.done = true;
      state.coins += q.reward;
      state.stats.questsDone++;
      state.dayStats.quests = (state.dayStats.quests || 0) + 1;
      toast('Quest complete: ' + q.text + ' (+' + q.reward + ' coins)');
      sfx.coin();
      setTimeout(() => replaceQuest(q), 600);
    }
  });
  updateHUD();
}
function replaceQuest(old) {
  const used = new Set(state.quests.map((q) => q.id));
  const pool = QUEST_TEMPLATES.filter((t) => !used.has(t.id));
  const t = pool.length ? pool[Math.floor(rng() * pool.length)] : QUEST_TEMPLATES[Math.floor(rng() * QUEST_TEMPLATES.length)];
  const idx = state.quests.indexOf(old);
  if (idx >= 0) state.quests[idx] = { ...t, progress: t.kind === 'day' ? state.day : 0, done: false };
  updateHUD();
}
function seedQuests() {
  const pool = [...QUEST_TEMPLATES];
  state.quests = [];
  for (let i = 0; i < 3; i++) {
    const t = pool.splice(Math.floor(rng() * pool.length), 1)[0];
    state.quests.push({ ...t, progress: t.kind === 'day' ? state.day : 0, done: false });
  }
}

// ---------- toast ----------
let toastTimer = null;
function toast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
}

// ---------- farming actions ----------
function plotXY(i) {
  const gridW = GRID_COLS * PLOT + (GRID_COLS - 1) * GAP;
  const gridD = GRID_ROWS * PLOT + (GRID_ROWS - 1) * GAP;
  const c = i % GRID_COLS, r = Math.floor(i / GRID_COLS);
  return { x: -gridW / 2 + PLOT / 2 + c * (PLOT + GAP), z: -gridD / 2 + PLOT / 2 + r * (PLOT + GAP) };
}
function refreshPlot(i) {
  const p = state.plots[i];
  R.setPlot(i, p.tilled, p.water > 0);
  R.setCrop(i, p.crop, p.crop ? p.stage : -1, p.golden);
}
function hoePlot(i) {
  const p = state.plots[i];
  if (p.tilled) return false;
  const idxs = state.owned.goldhoe ? neighbors3(i) : [i];
  let did = false;
  idxs.forEach((j) => { if (!state.plots[j].tilled) { state.plots[j].tilled = true; refreshPlot(j); did = true; } });
  if (did) sfx.plant();
  return did;
}
function neighbors3(i) {
  const c = i % GRID_COLS, r = Math.floor(i / GRID_COLS), out = [];
  for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
    const cc = c + dc, rr = r + dr;
    if (cc >= 0 && cc < GRID_COLS && rr >= 0 && rr < GRID_ROWS) out.push(rr * GRID_COLS + cc);
  }
  return out;
}
function plantSeed(i, key) {
  const p = state.plots[i];
  if (!p.tilled || p.crop || state.seeds[key] <= 0) return false;
  state.seeds[key]--;
  p.crop = key; p.growth = 0; p.stage = 0;
  p.golden = rng() < GOLDEN_CHANCE;
  p.fert = false;
  if (state.fertCharges > 0) { state.fertCharges--; p.fert = true; }
  state.stats.planted++; state.dayStats.planted++;
  bump('plant', 1);
  refreshPlot(i);
  sfx.plant();
  return true;
}
function waterPlot(i) {
  const p = state.plots[i];
  if (!p.tilled || p.water >= 1 || state.water <= 0) return false;
  state.water--;
  p.water = 1;
  state.stats.watered++;
  bump('water', 1);
  refreshPlot(i);
  sfx.water();
  return true;
}
function harvestPlot(i) {
  const p = state.plots[i];
  if (!p.crop || p.stage < 3) return false;
  const c = CROPS[p.crop];
  let pay = c.sell;
  if (season() === c.season) pay *= 2;
  if (p.golden) pay *= 5;
  if (state.owned.bigbasket) pay *= 1.25;
  pay = Math.round(pay);
  if (p.crop === 'wheat') pay += 2; // windmill bonus
  state.coins += pay;
  state.stats.harvested++; state.dayStats.harvested++;
  state.stats.earned += pay; state.dayStats.earned += pay;
  if (p.golden) { state.stats.golden++; state.dayStats.golden++; bump('golden', 1); }
  if (p.crop === 'wheat') { state.stats.wheat++; bump('wheat', 1); }
  if (p.crop === 'pumpkin') { state.stats.pumpkin++; bump('pumpkin', 1); }
  bump('harvest', 1); bump('earn', pay);
  R.burstAt(i, p.golden ? 0xffd700 : 0xffe97a);
  p.crop = null; p.growth = 0; p.stage = -1; p.golden = false; p.water = 0; p.fert = false;
  R.clearGoldenRings();
  state.plots.forEach((pp, j) => { if (pp.crop && pp.golden) R.setCrop(j, pp.crop, pp.stage, true); });
  refreshPlot(i);
  sfx.harvest();
  return true;
}
function useToolOnPlot(i, toolOverride) {
  const t = toolOverride || state.tool;
  if (t === 'hoe') return hoePlot(i);
  if (t === 'water') return waterPlot(i);
  if (t === 'harvest') return harvestPlot(i);
  return plantSeed(i, t);
}

// ---------- action queue (farmer walks to each queued job in order) ----------
function queueTarget(a) {
  if (a.kind === 'plot') return plotXY(a.plot);
  if (a.kind === 'fish') return { x: -4.9, z: 2.8 };
  if (a.kind === 'saung') return { x: -5.3, z: -3.2 };
  return { x: 0, z: 0 };
}
function enqueue(a) {
  state.queue.push(a);
}

// ---------- pond / saung / well ----------
function fish() {
  if (state.fishCd > 0) { sfx.error(); return false; }
  state.fishCd = FISH_COOLDOWN;
  state.coins += FISH_COINS;
  state.stats.fish++; state.dayStats.fish++;
  state.stats.earned += FISH_COINS; state.dayStats.earned += FISH_COINS;
  bump('fish', 1); bump('earn', FISH_COINS);
  toast('Caught a fish! +' + FISH_COINS + ' coins');
  sfx.fish();
  updateHUD();
  return true;
}
function rest() {
  if (state.saungCd > 0 || state.restT > 0) { sfx.error(); return false; }
  state.restT = 2.5;
  return true;
}
function finishRest() {
  state.restT = 0;
  state.saungCd = SAUNG_COOLDOWN;
  state.water = state.canMax;
  state.stats.rested++;
  bump('saung', 1);
  toast('Rested at the saung — water can refilled');
  updateHUD();
}
function refillWell() {
  if (state.water >= state.canMax) return false;
  state.water = state.canMax;
  toast('Water can refilled at the well');
  updateHUD();
  return true;
}

// ---------- crow ----------
function spawnCrow() {
  const candidates = state.plots.map((p, i) => (p.crop ? i : -1)).filter((i) => i >= 0);
  if (!candidates.length) { state.crowNext = rand(40, 60); return; }
  const plot = candidates[Math.floor(rng() * candidates.length)];
  const pos = plotXY(plot);
  state.crow = { active: true, plot, timer: CROW_TIME, flying: 0, from: { x: -12, y: 6, z: -8 }, to: { x: pos.x, y: 1.1, z: pos.z } };
  R.crow.visible = true;
  R.crow.position.set(-12, 6, -8);
  sfx.crow();
  toast('A crow is eyeing your crops — click it!');
}
function shooCrow() {
  if (!state.crow.active) return false;
  state.crow.active = false;
  state.crow.flying = 1;
  state.coins += 2;
  state.stats.crows++; state.dayStats.crows++;
  bump('crow', 1); bump('earn', 2);
  toast('Crow shooed! +2 coins');
  sfx.coin();
  state.crowNext = rand(50, 75);
  updateHUD();
  return true;
}
function crowEats() {
  const p = state.plots[state.crow.plot];
  if (p && p.crop) { p.crop = null; p.growth = 0; p.stage = -1; p.golden = false; p.water = 0; refreshPlot(state.crow.plot); }
  state.crow.active = false;
  state.crow.flying = 1;
  toast('The crow ate a crop!');
  state.crowNext = rand(50, 75);
}

// ---------- day cycle ----------
function endDay() {
  const earned = state.dayStats.earned;
  if (earned > state.best) { state.best = earned; localStorage.setItem('ga6_best', String(earned)); }
  state.dayStats.quests = state.dayStats.quests || 0;
  $('sum-title').textContent = 'Day ' + state.day + ' Complete';
  $('sum-body').innerHTML =
    '<div><b>' + state.dayStats.harvested + '</b> crops harvested</div>' +
    '<div><b>' + earned + '</b> coins earned</div>' +
    '<div><b>' + state.dayStats.quests + '</b> quests completed</div>' +
    '<div><b>' + state.dayStats.golden + '</b> golden crops · <b>' + state.dayStats.crows + '</b> crows shooed</div>' +
    '<div><b>' + state.dayStats.fish + '</b> fish caught · <b>' + state.dayStats.planted + '</b> seeds planted</div>' +
    '<div class="sumbest">Best day: ' + state.best + ' coins</div>';
  $('summary').classList.remove('hidden');
  state.paused = true;
}
function nextDay() {
  $('summary').classList.add('hidden');
  state.day++;
  state.dayT = 0.08;
  state.seasonIdx = Math.floor((state.day - 1) / SEASON_LEN) % 4;
  state.dayStats = { harvested: 0, earned: 0, golden: 0, crows: 0, fish: 0, planted: 0, quests: 0 };
  state.plots.forEach((p, i) => { if (p.crop) { p.water = 0; refreshPlot(i); } });
  state.stats.dayReached = state.day;
  state.quests.forEach((q) => { if (q.kind === 'day') q.progress = state.day; });
  checkQuests();
  R.setSeason(season());
  state.paused = false;
  updateHUD();
}
function sleepDay() {
  if (!state.started || state.paused) return;
  endDay();
}

// ---------- shop ----------
function openShop() { renderShop(); $('shop').classList.remove('hidden'); }
function closeShop() { $('shop').classList.add('hidden'); }
function renderShop() {
  $('shop-seeds').innerHTML = CROP_KEYS.map((k) => {
    const c = CROPS[k];
    return '<div class="shoprow"><span>' + c.name + ' seed</span><span>' + c.seedCost + 'c</span><button data-seed="' + k + '" ' + (state.coins < c.seedCost ? 'disabled' : '') + '>Buy</button></div>';
  }).join('');
  $('shop-upgrades').innerHTML = UPGRADE_KEYS.map((k) => {
    const u = UPGRADES[k];
    const owned = state.owned[k] && k !== 'fertilizer';
    const can = !owned && state.coins >= u.cost;
    const label = k === 'fertilizer' ? 'Buy (' + state.fertCharges + ' left)' : owned ? 'Owned ✓' : 'Buy';
    return '<div class="shoprow"><span>' + u.icon + ' ' + u.name + '<small>' + u.desc + '</small></span><span>' + u.cost + 'c</span><button data-upg="' + k + '" ' + (!can ? 'disabled' : '') + '>' + label + '</button></div>';
  }).join('');
  document.querySelectorAll('#shop [data-seed]').forEach((b) => b.onclick = () => {
    const k = b.dataset.seed, c = CROPS[k];
    if (state.coins < c.seedCost) return;
    state.coins -= c.seedCost; state.seeds[k]++;
    sfx.coin(); renderShop(); updateHUD();
  });
  document.querySelectorAll('#shop [data-upg]').forEach((b) => b.onclick = () => {
    const k = b.dataset.upg, u = UPGRADES[k];
    if (state.coins < u.cost) return;
    if (k !== 'fertilizer' && state.owned[k]) return;
    state.coins -= u.cost;
    if (k === 'fertilizer') state.fertCharges += 5;
    else { state.owned[k] = true; if (k === 'bigcan') { state.canMax = 20; state.water = Math.min(state.water, 20); } if (k === 'sprinkler') R.setSprinklers(true); }
    state.stats.upgrades++; bump('upgrade', 1);
    toast(u.name + ' bought!');
    sfx.coin(); renderShop(); updateHUD();
  });
}

// ---------- input ----------
function farmerTarget(x, z) { state.farmer.tx = x; state.farmer.tz = z; state.farmer.moving = true; }
function actOnPlot(i) {
  const pos = plotXY(i);
  const d = Math.hypot(state.farmer.x - pos.x, state.farmer.z - pos.z);
  if (d < 1.4) useToolOnPlot(i);
  else enqueue({ kind: 'plot', plot: i, tool: state.tool });
}
canvas.addEventListener('click', (e) => {
  if (!state.started || state.paused || state.restT > 0) return;
  // crow first
  if (state.crow.active && R.crow.visible) {
    const hit = R.pickAt(e.clientX, e.clientY, [R.crow]);
    if (hit) { shooCrow(); return; }
  }
  if (R.pickAt(e.clientX, e.clientY, [R.pond])) {
    enqueue({ kind: 'fish' });
    return;
  }
  if (R.pickAt(e.clientX, e.clientY, [R.saung])) {
    enqueue({ kind: 'saung' });
    return;
  }
  if (R.pickAt(e.clientX, e.clientY, [R.well])) { refillWell(); return; }
  const i = R.plotIndexAt(e.clientX, e.clientY);
  if (i >= 0) actOnPlot(i);
});
document.getElementById('crow-marker').addEventListener('click', () => { if (state.crow.active) shooCrow(); });
window.addEventListener('keydown', (e) => {
  if (!state.started) return;
  const k = e.key.toLowerCase();
  const tools = ['hoe', 'water', 'harvest', 'wheat', 'carrot', 'tomato', 'berry', 'pumpkin'];
  if (k >= '1' && k <= '8') { state.tool = tools[parseInt(k, 10) - 1]; updateHUD(); }
  else if (k === 'b') { $('shop').classList.contains('hidden') ? openShop() : closeShop(); }
  else if (k === 'n') sleepDay();
  else if (k === 'p') { state.paused = !state.paused; toast(state.paused ? 'Paused' : 'Resumed'); }
  else if (k === 'm') { state.soundOn = !state.soundOn; updateHUD(); }
  else if (k === 'w' || k === 'a' || k === 's' || k === 'd') {
    const st = 1.6;
    if (k === 'w') farmerTarget(state.farmer.x, state.farmer.z - st);
    if (k === 's') farmerTarget(state.farmer.x, state.farmer.z + st);
    if (k === 'a') farmerTarget(state.farmer.x - st, state.farmer.z);
    if (k === 'd') farmerTarget(state.farmer.x + st, state.farmer.z);
  } else if (k === ' ') {
    e.preventDefault();
    let best = -1, bd = 1e9;
    state.plots.forEach((p, i) => { const pos = plotXY(i); const d = Math.hypot(state.farmer.x - pos.x, state.farmer.z - pos.z); if (d < bd) { bd = d; best = i; } });
    if (best >= 0) useToolOnPlot(best);
  }
});
document.querySelectorAll('#toolbar button').forEach((b) => b.addEventListener('click', () => {
  if (b.dataset.tool === 'shop') { openShop(); return; }
  if (b.dataset.tool === 'well') { refillWell(); return; }
  state.tool = b.dataset.tool; updateHUD();
}));
$('shopclose').addEventListener('click', closeShop);
$('nextday').addEventListener('click', nextDay);
$('sndbtn').addEventListener('click', () => { state.soundOn = !state.soundOn; updateHUD(); });
$('pausebtn').addEventListener('click', () => { state.paused = !state.paused; toast(state.paused ? 'Paused' : 'Resumed'); });
$('startbtn').addEventListener('click', startGame);
$('fishcd').addEventListener('click', () => enqueue({ kind: 'fish' }));
$('saungcd').addEventListener('click', () => enqueue({ kind: 'saung' }));

function startGame() {
  if (state.started) return;
  state.started = true;
  $('title').classList.add('hidden');
  seedQuests();
  updateHUD();
}

// ---------- main loop ----------
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const rawDt = Math.min((now - last) / 1000, 0.25);
  last = now;
  const dt = state.started && !state.paused ? rawDt : 0;
  // farmer movement (always animates, even on title so the scene feels alive)
  const f = state.farmer;
  if (state.restT <= 0) {
    // head of the queue: walk to it, do it, move on
    if (!f.moving && state.queue.length) {
      const head = state.queue[0];
      const t = queueTarget(head);
      if (Math.hypot(f.x - t.x, f.z - t.z) < 0.6) {
        state.queue.shift();
        if (head.kind === 'plot') useToolOnPlot(head.plot, head.tool);
        else if (head.kind === 'fish') fish();
        else if (head.kind === 'saung') rest();
      } else farmerTarget(t.x, t.z);
    }
    if (f.moving) {
      const dx = f.tx - f.x, dz = f.tz - f.z, d = Math.hypot(dx, dz);
      const sp = 4.2 * rawDt;
      if (d <= sp) { f.x = f.tx; f.z = f.tz; f.moving = false; }
      else {
        f.x += (dx / d) * sp; f.z += (dz / d) * sp;
        f.dir = Math.atan2(dx, dz);
        f.walkPhase += rawDt * 11;
      }
    }
  }
  R.farmer.position.set(f.x, 0, f.z);
  R.farmer.rotation.y = f.dir;
  const bob = f.moving ? Math.abs(Math.sin(f.walkPhase)) * 0.09 : 0;
  R.farmer.position.y = bob;

  if (dt > 0) {
    // cooldowns
    if (state.fishCd > 0) state.fishCd -= dt;
    if (state.saungCd > 0) state.saungCd -= dt;
    if (state.restT > 0) {
      state.restT -= dt;
      R.farmer.position.y = 0.35; // sitting
      if (state.restT <= 0) finishRest();
    }
    // day clock
    state.dayT += dt / DAY_LEN;
    if (state.dayT >= 1) { state.dayT = 1; endDay(); }
    // rain
    state.rainNext -= dt;
    if (!state.raining && state.rainNext <= 0) {
      state.raining = true; state.rainT = rand(10, 16);
      R.setRain(true);
      state.plots.forEach((p, i) => { if (p.tilled) { p.water = 1; refreshPlot(i); } });
      toast('Rain! All tilled plots watered');
    }
    if (state.raining) {
      state.rainT -= dt;
      state.plots.forEach((p) => { if (p.tilled) p.water = 1; });
      if (state.rainT <= 0) { state.raining = false; R.setRain(false); state.rainNext = rand(35, 60); }
    }
    // growth (only while watered)
    const seasonSlow = season() === 'Winter' ? 0.5 : 1;
    state.plots.forEach((p, i) => {
      if (p.crop && p.water > 0) {
        p.water = Math.max(0, p.water - dt / 30);
        const rate = (dt / CROPS[p.crop].grow) * seasonSlow * (p.fert ? 2 : 1);
        const before = p.stage;
        p.growth = Math.min(1, p.growth + rate);
        p.stage = Math.min(3, Math.floor(p.growth * 4));
        if (p.stage !== before) refreshPlot(i);
        if (p.water <= 0) refreshPlot(i);
      }
    });
    // sprinkler
    if (state.owned.sprinkler) {
      state._sprT = (state._sprT || 0) - dt;
      if (state._sprT <= 0) {
        state._sprT = 4;
        const dry = state.plots.map((p, i) => (p.tilled && p.water <= 0 ? i : -1)).filter((i) => i >= 0);
        if (dry.length) {
          const j = dry[Math.floor(rng() * dry.length)];
          state.plots[j].water = 1;
          refreshPlot(j);
        }
      }
    }
    // crow
    state.crowNext -= dt;
    if (!state.crow.active && state.crowNext <= 0 && state.crow.flying <= 0) spawnCrow();
    if (state.crow.active) {
      state.crow.timer -= dt;
      const c = state.crow;
      if (c.flying === 0) {
        // fly in
        const t = Math.min(1, (CROW_TIME - c.timer) / 1.2);
        R.crow.position.set(c.from.x + (c.to.x - c.from.x) * t, 6 - 4.9 * t, c.from.z + (c.to.z - c.from.z) * t);
        if (t >= 1) c.flying = 0.5; // perched
      } else if (c.flying === 0.5) {
        R.crow.position.set(c.to.x, 1.1 + Math.sin(now / 300) * 0.05, c.to.z);
        if (c.timer <= 0) crowEats();
      }
    } else if (state.crow.flying === 1) {
      R.crow.position.x += dt * 8;
      R.crow.position.y += dt * 4;
      if (R.crow.position.x > 14) { R.crow.visible = false; state.crow.flying = 0; }
    }
    // crow marker
    const mk = $('crow-marker');
    if (state.crow.active && R.crow.visible) {
      const cp = R.crow.position.clone(); cp.y += 0.8;
      const sp = R.screenPos(cp);
      mk.style.display = 'block';
      mk.style.left = (sp.x - 14) + 'px';
      mk.style.top = (sp.y - 14) + 'px';
    } else mk.style.display = 'none';
    // HUD clock throttle
    state._hudT = (state._hudT || 0) - dt;
    if (state._hudT <= 0) { state._hudT = 0.5; updateHUD(); }
  }
  R.setDayNight(state.dayT, state.raining);
  R.update(rawDt, state);
}
requestAnimationFrame(frame);

// ---------- screenshot scenes ----------
function setupScene() {
  if (!SHOT) return;
  startGame();
  // a lively mid-morning farm: crops at mixed stages, one golden wheat
  const layout = [
    ['wheat', 0.95, true], ['carrot', 0.7, false], ['tomato', 0.9, false], ['wheat', 0.55, false], ['berry', 0.8, false], ['pumpkin', 0.35, false],
    ['wheat', 0.4, false], ['carrot', 0.95, false], ['tomato', 0.6, false], ['berry', 0.95, false], ['pumpkin', 0.9, false], ['wheat', 0.75, false],
    [null, 0, false], ['wheat', 0.95, false], ['tomato', 0.3, false], ['berry', 0.5, false], ['pumpkin', 0.65, false], ['carrot', 0.2, false],
    ['wheat', 0.2, false], ['carrot', 0.5, false], [null, 0, false], ['wheat', 0.9, false], ['tomato', 0.85, false], ['berry', 0.15, false],
  ];
  layout.forEach(([key, growth, golden], i) => {
    const p = state.plots[i];
    p.tilled = true;
    if (key) {
      p.crop = key; p.growth = growth; p.stage = Math.min(3, Math.floor(growth * 4)); p.golden = golden;
      p.water = growth < 1 ? 1 : 0;
    }
    refreshPlot(i);
  });
  state.day = 3;
  state.dayT = 0.32;
  state.coins = 248;
  state.water = 12;
  state.stats.harvested = 0;
  state.best = 292;
  state.quests = [
    { id: 'harvest6', text: 'Harvest 6 crops', goal: 6, reward: 30, kind: 'harvest', progress: 4, done: false },
    { id: 'golden1', text: 'Harvest a Golden crop', goal: 1, reward: 60, kind: 'golden', progress: 0, done: false },
    { id: 'crow1', text: 'Shoo a crow away', goal: 1, reward: 40, kind: 'crow', progress: 0, done: false },
  ];
  state.farmer.x = 0.4; state.farmer.z = 1.2; state.farmer.tx = 0.4; state.farmer.tz = 1.2;
  if (SHOT === 'crow') {
    const ripe = state.plots.findIndex((p) => p.crop === 'tomato' && p.stage === 3);
    const plot = ripe >= 0 ? ripe : 2;
    const pos = plotXY(plot);
    state.crow = { active: true, plot, timer: 8, flying: 0.5, from: { x: 0, y: 1.1, z: 0 }, to: { x: pos.x, y: 1.1, z: pos.z } };
    R.crow.visible = true;
    R.crow.position.set(pos.x, 1.1, pos.z);
  } else if (SHOT === 'shop') {
    state.owned.sprinkler = true;
    R.setSprinklers(true);
    openShop();
  } else if (SHOT === 'summary') {
    state.dayStats = { harvested: 9, earned: 214, golden: 1, crows: 1, fish: 1, planted: 6, quests: 2 };
    endDay();
  }
  updateHUD();
}
setupScene();
if (AUTO && !SHOT) startGame();
updateHUD();

// debug hooks for the playtest driver
window.GA.plotScreenPos = (i) => { const p = plotXY(i); return R.screenXYZ(p.x, 0.4, p.z); };
window.GA.pondPos = () => R.screenXYZ(-6.6, 0.3, 2.8);
window.GA.saungPos = () => R.screenXYZ(-6.6, 1.0, -3.2);
window.GA.wellPos = () => R.screenXYZ(6.9, 1.0, 2.5);
window.GA.crowPos = () => R.screenXYZ(R.crow.position.x, R.crow.position.y + 0.4, R.crow.position.z);
window.GA.start = startGame;
