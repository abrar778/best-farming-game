// Golden Acres — game state, loop, input, shop, quests, audio.
// The farm is a 6x4 grid: till, plant, water, harvest. Days last 75s;
// seasons change every 7 days; weather, crows and golden crops keep
// every day different. All art/sound is original and synthesized.

import {
  CROPS, CROP_IDS, DAY_SECONDS, DAYS_PER_SEASON, SEASONS, COLS, ROWS,
  UPGRADES, QUESTS, START_COINS, START_SEEDS, CAN_CAPACITY, GOLDEN_CHANCE,
  CROW_EVERY_SECONDS, CROW_EAT_SECONDS, stageFor, seasonFor, growthRate, sellPrice,
} from "./config.js";
import { draw, renderHud, plotCenter, WELL, W, H } from "./render.js";

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const seedParam = params.get("seed");
const rng = seedParam ? mulberry32(parseInt(seedParam, 10) || 1) : Math.random;

function emptyPlots() {
  return Array.from({ length: ROWS }, () =>
    Array.from({ length: COLS }, () => ({
      tilled: false, watered: false, crop: null, age: 0, stage: 0,
      golden: false, pop: 0, fertilized: false,
    })));
}

function rollWeather() {
  const r = rng();
  if (r < 0.2) return "Rainy";
  if (r < 0.32) return "Cloudy";
  return "Sunny";
}

const game = {
  screen: "title", // title | playing | dayend
  paused: false,
  coins: START_COINS,
  day: 1,
  season: "Spring",
  weather: "Sunny",
  dayTime: 0,
  dayProgress: 0,
  plots: emptyPlots(),
  seeds: { ...START_SEEDS },
  harvested: { wheat: 0, carrot: 0, tomato: 0, strawberry: 0, pumpkin: 0 },
  tool: "hoe",
  canLeft: CAN_CAPACITY,
  canMax: CAN_CAPACITY,
  farmer: { x: 0, y: 0, tx: 0, ty: 0, col: 0, row: 3, moving: false, facing: "right" },
  pendingAction: null,
  actionCooldown: 0,
  particles: [],
  clouds: Array.from({ length: 4 }, (_, i) => ({
    x: rng() * W, y: 18 + rng() * 60, speed: 6 + rng() * 10,
  })),
  crow: null,
  crowTimer: CROW_EVERY_SECONDS[0] + rng() * (CROW_EVERY_SECONDS[1] - CROW_EVERY_SECONDS[0]),
  quests: [],
  counters: { harvest: 0, plant: 0, earn: 0, water: 0, golden: 0, pumpkin: 0, crow: 0 },
  upgrades: { sprinkler: false, goldenHoe: false, basket: false, bigCan: false },
  fertilizerLeft: 0,
  earnedToday: 0,
  harvestedToday: 0,
  plantedToday: 0,
  questsDoneToday: 0,
  crowsToday: 0,
  goldenToday: 0,
  muted: true, // v1: sound off by default (synth blips exist, toggle SOUND to enable)
  best: { coins: 0, day: 0 },
  shopOpen: false,
  dayEndShown: false,
};

try {
  const saved = JSON.parse(localStorage.getItem("goldenAcresBest") || "null");
  if (saved) game.best = saved;
} catch (e) { /* fresh start */ }

function saveBest() {
  game.best.coins = Math.max(game.best.coins, game.coins);
  game.best.day = Math.max(game.best.day, game.day);
  try { localStorage.setItem("goldenAcresBest", JSON.stringify(game.best)); } catch (e) { /* ignore */ }
}

// ---------------------------------------------------------------------------
// Audio: tiny synthesized blips, no audio files. Starts on first gesture.
// ---------------------------------------------------------------------------
let audioCtx = null;
function ensureAudio() {
  if (!audioCtx) {
    try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { audioCtx = null; }
  }
  if (audioCtx && audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
}
function tone(freq, dur, type = "sine", vol = 0.12, slide = 0) {
  if (game.muted || !audioCtx) return;
  try {
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.type = type; o.frequency.value = freq;
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), audioCtx.currentTime + dur);
    g.gain.setValueAtTime(vol, audioCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
    o.connect(g).connect(audioCtx.destination);
    o.start(); o.stop(audioCtx.currentTime + dur);
  } catch (e) { /* sound is garnish */ }
}
const sfx = {
  plant: () => { tone(420, 0.09, "triangle", 0.1, 180); },
  till: () => { tone(180, 0.08, "square", 0.06, -60); },
  water: () => { tone(900, 0.16, "sine", 0.06, -500); tone(1200, 0.1, "sine", 0.04, -400); },
  harvest: () => { tone(660, 0.1, "triangle", 0.1, 220); setTimeout(() => tone(880, 0.12, "triangle", 0.1), 70); },
  coin: () => { tone(1320, 0.09, "sine", 0.09); setTimeout(() => tone(1760, 0.14, "sine", 0.09), 80); },
  quest: () => { [523, 659, 784].forEach((f, i) => setTimeout(() => tone(f, 0.14, "triangle", 0.1), i * 90)); },
  crow: () => { tone(300, 0.12, "sawtooth", 0.05, -120); },
  error: () => { tone(140, 0.12, "square", 0.06, -40); },
  day: () => { [392, 523, 659].forEach((f, i) => setTimeout(() => tone(f, 0.16, "sine", 0.08), i * 110)); },
};

// ---------------------------------------------------------------------------
// Toasts
// ---------------------------------------------------------------------------
function toast(msg, good = true) {
  const wrap = $("toast-wrap");
  const el = document.createElement("div");
  el.className = "toast" + (good ? "" : " bad");
  el.textContent = msg;
  wrap.appendChild(el);
  requestAnimationFrame(() => el.classList.add("show"));
  setTimeout(() => { el.classList.remove("show"); setTimeout(() => el.remove(), 250); }, 2600);
  while (wrap.children.length > 3) wrap.firstChild.remove();
}

// ---------------------------------------------------------------------------
// Particles + floating text
// ---------------------------------------------------------------------------
function burst(x, y, kind, n = 8, color) {
  for (let i = 0; i < n; i++) {
    const a = rng() * Math.PI * 2;
    const sp = 30 + rng() * 70;
    game.particles.push({
      kind, x, y,
      vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40,
      life: 0.7 + rng() * 0.4, maxLife: 1.1, size: 2 + rng() * 3, color,
    });
  }
}
function floatText(x, y, text, color = "#ffd23f") {
  game.particles.push({ kind: "text", x, y, vx: 0, vy: -46, life: 1.2, maxLife: 1.2, text, color, size: 20 });
}
function updateParticles(dt) {
  for (const p of game.particles) {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 60 * dt;
  }
  game.particles = game.particles.filter((p) => p.life > 0);
}

// ---------------------------------------------------------------------------
// Quests
// ---------------------------------------------------------------------------
function pickQuests() {
  const pool = [...QUESTS];
  game.quests = [];
  while (game.quests.length < 3 && pool.length) {
    const q = pool.splice(Math.floor(rng() * pool.length), 1)[0];
    game.quests.push({ ...q, progress: 0, done: false });
  }
}
function questProgress(kind, n = 1) {
  for (const q of game.quests) {
    if (q.done || q.kind !== kind) continue;
    if (kind === "day") q.progress = game.day;
    else q.progress += n;
    if (q.progress >= q.target) {
      q.done = true;
      game.coins += q.reward;
      game.counters.earn += q.reward;
      game.questsDoneToday += 1;
      toast(`Quest complete: ${q.text}  +${q.reward} coins!`);
      sfx.quest();
      floatText(game.farmer.x, game.farmer.y - 40, `+${q.reward}`, "#7CFC00");
      setTimeout(() => {
        const next = QUESTS.find((t) => !game.quests.some((g) => g.id === t.id));
        if (next) game.quests[game.quests.indexOf(q)] = { ...next, progress: 0, done: false };
      }, 4000);
    }
  }
}

// ---------------------------------------------------------------------------
// Core actions
// ---------------------------------------------------------------------------
function plotAt(col, row) { return game.plots[row][col]; }

function doAction(col, row) {
  const plot = plotAt(col, row);
  const c = plotCenter(col, row);
  const tool = game.tool;
  if (tool === "hoe") {
    if (plot.tilled) { toast("Already tilled.", false); sfx.error(); return false; }
    plot.tilled = true;
    if (game.upgrades.goldenHoe) {
      plot.watered = true; // Golden Hoe tills AND waters in one swing.
      burst(c.x, c.y, "drop", 6);
    }
    burst(c.x, c.y + 10, "leaf", 6, "#8a5a33");
    sfx.till();
    return true;
  }
  if (tool === "water") {
    if (!plot.tilled) { toast("Till the soil first.", false); sfx.error(); return false; }
    if (!plot.crop) { toast("Nothing planted here.", false); sfx.error(); return false; }
    if (plot.watered) { toast("Already watered.", false); sfx.error(); return false; }
    if (game.canLeft <= 0) { toast("Can is empty — visit the well!", false); sfx.error(); return false; }
    game.canLeft -= 1;
    plot.watered = true;
    game.counters.water += 1;
    questProgress("water");
    burst(c.x, c.y, "drop", 10);
    sfx.water();
    return true;
  }
  if (tool === "harvest") {
    if (!plot.crop || plot.stage < 3) { toast("Nothing ripe here.", false); sfx.error(); return false; }
    harvestPlot(col, row);
    return true;
  }
  if (tool.startsWith("seed:")) {
    const id = tool.slice(5);
    if (!plot.tilled) { toast("Till the soil first.", false); sfx.error(); return false; }
    if (plot.crop) { toast("Something already grows here.", false); sfx.error(); return false; }
    if (game.seeds[id] <= 0) { toast(`No ${CROPS[id].name} seeds — buy some in the shop!`, false); sfx.error(); return false; }
    game.seeds[id] -= 1;
    plot.crop = id;
    plot.age = 0;
    plot.stage = 0;
    plot.pop = 1;
    plot.golden = rng() < GOLDEN_CHANCE; // rare golden seed: worth 5x
    plot.fertilized = game.fertilizerLeft > 0;
    if (plot.fertilized) game.fertilizerLeft -= 1;
    game.counters.plant += 1;
    game.plantedToday += 1;
    questProgress("plant");
    burst(c.x, c.y, "leaf", 6, "#8fd07a");
    if (plot.golden) { toast("A GOLDEN seed! Worth 5x!", true); burst(c.x, c.y - 10, "spark", 12); }
    sfx.plant();
    return true;
  }
  return false;
}

function harvestPlot(col, row) {
  const plot = plotAt(col, row);
  const c = plotCenter(col, row);
  let price = sellPrice(plot.crop, game.season, plot.golden);
  if (game.upgrades.basket) price = Math.round(price * 1.25);
  game.coins += price;
  game.earnedToday += price;
  game.counters.earn += price;
  game.harvested[plot.crop] += 1;
  game.harvestedToday += 1;
  game.counters.harvest += 1;
  if (plot.golden) { game.counters.golden += 1; game.goldenToday += 1; questProgress("golden"); }
  if (plot.crop === "pumpkin") questProgress("pumpkin");
  questProgress("harvest");
  questProgress("earn", price);
  burst(c.x, c.y, "leaf", 12, CROPS[plot.crop].color);
  burst(c.x, c.y - 8, "spark", 6);
  if (plot.golden) {
    burst(c.x, c.y, "coin", 10, "#ffd23f");
    burst(c.x, c.y - 10, "spark", 10);
  }
  floatText(c.x, c.y - 24, `+${price}`, plot.golden ? "#ffd23f" : "#fff");
  plot.crop = null;
  plot.watered = false;
  plot.age = 0;
  plot.stage = 0;
  plot.golden = false;
  sfx.harvest();
  sfx.coin();
}

function refillCan() {
  if (game.canLeft === game.canMax) { toast("Can is already full.", false); return; }
  game.canLeft = game.canMax;
  burst(WELL.x, WELL.y, "drop", 10);
  toast("Can refilled!");
  sfx.water();
}

// ---------------------------------------------------------------------------
// Day cycle
// ---------------------------------------------------------------------------
function endDay() {
  const summary = {
    day: game.day, harvested: game.harvestedToday, earned: game.earnedToday,
    quests: game.questsDoneToday, golden: game.goldenToday, crows: game.crowsToday,
    planted: game.plantedToday, coins: game.coins,
  };
  game.day += 1;
  game.season = seasonFor(game.day);
  game.weather = rollWeather();
  game.dayTime = 0;
  game.dayProgress = 0;
  game.earnedToday = 0;
  game.harvestedToday = 0;
  game.plantedToday = 0;
  game.questsDoneToday = 0;
  game.crowsToday = 0;
  game.goldenToday = 0;
  // Overnight: watered crops grow a little, then the soil dries.
  for (const row of game.plots) {
    for (const plot of row) {
      if (plot.crop && plot.watered) plot.age += 6 * growthRate(game.season);
      plot.watered = false;
      plot.stage = plot.crop ? stageFor(plot.crop, plot.age) : 0;
    }
  }
  if (game.upgrades.sprinkler) {
    for (const row of game.plots) for (const plot of row) if (plot.tilled) plot.watered = true;
  }
  if (game.weather === "Rainy") {
    for (const row of game.plots) for (const plot of row) if (plot.tilled) plot.watered = true;
    toast("Rain overnight — every plot is watered!");
  }
  questProgress("day");
  saveBest();
  game.screen = "dayend";
  const seasonTip = {
    Spring: "Wheat and Berry pay double in Spring — plant them early!",
    Summer: "Tomatoes love the Summer sun — double pay all week!",
    Autumn: "Pumpkins pay double in Autumn — the big payout season.",
    Winter: "Winter growth is slow — Carrots pay double, and rain is rare.",
  }[game.season];
  $("day-title").textContent = `Day ${summary.day} complete!`;
  $("day-stats").innerHTML =
    `🌾 Harvested <b>${summary.harvested}</b> crops · planted <b>${summary.planted}</b> seeds<br>` +
    `🪙 Earned <b>${summary.earned}</b> coins · purse now <b>${summary.coins}</b> coins<br>` +
    `📜 Quests finished <b>${summary.quests}</b>` +
    (summary.golden ? ` · ✨ Golden crops <b>${summary.golden}</b>` : "") +
    (summary.crows ? ` · 🐦 Crows shooed <b>${summary.crows}</b>` : "") + "<br>" +
    `Tomorrow: <b>Day ${game.day} · ${game.season} · ${game.weather}</b><br>` +
    `<span class="day-tip">💡 ${seasonTip}</span>` +
    (game.weather === "Rainy" ? "<br>🌧 Rain will water everything!" : "") +
    (game.best.day > 0 ? `<br><span class="day-best">Best so far: Day ${game.best.day} · ${game.best.coins} coins</span>` : "");
  $("overlay-day").style.display = "flex";
  sfx.day();
}

function continueDay() {
  $("overlay-day").style.display = "none";
  game.screen = "playing";
}

// ---------------------------------------------------------------------------
// Crow event
// ---------------------------------------------------------------------------
function maybeSpawnCrow(dt) {
  game.crowTimer -= dt;
  if (game.crowTimer > 0 || game.crow) return;
  const spots = [];
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      const p = game.plots[row][col];
      if (p.crop) spots.push({ col, row, ripe: p.stage === 3 });
    }
  }
  if (!spots.length) { game.crowTimer = 20; return; }
  spots.sort((a, b) => (b.ripe ? 1 : 0) - (a.ripe ? 1 : 0));
  const s = spots[0];
  const c = plotCenter(s.col, s.row);
  game.crow = { col: s.col, row: s.row, x: c.x, y: c.y - 30, until: CROW_EAT_SECONDS };
  game.crowTimer = CROW_EVERY_SECONDS[0] + rng() * (CROW_EVERY_SECONDS[1] - CROW_EVERY_SECONDS[0]);
  toast("A crow is eyeing your crops! Click it to shoo it away!", false);
  sfx.crow();
}
function updateCrow(dt) {
  const c = game.crow;
  if (!c) return;
  c.until -= dt;
  if (c.until <= 0) {
    const plot = plotAt(c.col, c.row);
    if (plot.crop) {
      toast(`A crow ate your ${CROPS[plot.crop].name}!`, false);
      plot.crop = null; plot.age = 0; plot.stage = 0; plot.golden = false;
    }
    game.crow = null;
  }
}
function shooCrow() {
  const c = game.crow;
  if (!c) return;
  game.coins += 2;
  game.counters.crow += 1;
  game.crowsToday += 1;
  questProgress("crow");
  floatText(c.x, c.y - 20, "+2", "#fff");
  burst(c.x, c.y, "leaf", 8, "#33363e");
  toast("Shooed! +2 coins.");
  sfx.coin();
  game.crow = null;
}

// ---------------------------------------------------------------------------
// Farmer movement
// ---------------------------------------------------------------------------
function moveFarmerTo(col, row) {
  const c = plotCenter(col, row);
  game.farmer.col = col;
  game.farmer.row = row;
  game.farmer.tx = c.x;
  game.farmer.ty = c.y;
  game.farmer.facing = c.x < game.farmer.x ? "left" : "right";
  game.farmer.moving = true;
}
function updateFarmer(dt) {
  const f = game.farmer;
  const dx = f.tx - f.x, dy = f.ty - f.y;
  const d = Math.hypot(dx, dy);
  if (d < 4) {
    f.x = f.tx; f.y = f.ty;
    f.moving = false;
    if (game.pendingAction) {
      const a = game.pendingAction;
      game.pendingAction = null;
      doAction(a.col, a.row);
    }
    return;
  }
  const speed = 260;
  f.x += (dx / d) * speed * dt;
  f.y += (dy / d) * speed * dt;
  f.moving = true;
}

// ---------------------------------------------------------------------------
// Shop
// ---------------------------------------------------------------------------
function buildShop() {
  const seedsEl = $("shop-seeds");
  seedsEl.innerHTML = "";
  for (const id of CROP_IDS) {
    const c = CROPS[id];
    const row = document.createElement("div");
    row.className = "shop-row";
    row.innerHTML =
      `<span class="shop-name">${c.name} <span class="shop-desc">${c.desc} · sells ${c.sell}${c.fav === game.season ? " (×2 in " + game.season + "!)" : ""}</span></span>` +
      `<span class="shop-own">have ${game.seeds[id]}</span>` +
      `<button class="shop-buy" data-crop="${id}" data-n="1">Buy 1 · ${c.seed}c</button>` +
      `<button class="shop-buy" data-crop="${id}" data-n="5">Buy 5 · ${c.seed * 5}c</button>`;
    seedsEl.appendChild(row);
  }
  seedsEl.querySelectorAll(".shop-buy").forEach((b) => {
    b.addEventListener("click", () => {
      const id = b.dataset.crop, n = parseInt(b.dataset.n, 10);
      const cost = CROPS[id].seed * n;
      if (game.coins < cost) { toast("Not enough coins!", false); sfx.error(); return; }
      game.coins -= cost;
      game.seeds[id] += n;
      toast(`Bought ${n}× ${CROPS[id].name} seed${n > 1 ? "s" : ""}.`);
      sfx.coin();
      buildShop();
    });
  });
  // Upgrades: lasting boosts. Each one visibly changes how the farm plays.
  const upEl = $("shop-upgrades");
  upEl.innerHTML = "";
  const owned = (id) => (id === "fertilizer" ? game.fertilizerLeft > 0 : !!game.upgrades[id]);
  for (const id of Object.keys(UPGRADES)) {
    const u = UPGRADES[id];
    const isOwned = owned(id);
    const row = document.createElement("div");
    row.className = "shop-row upg-row";
    const stateLabel = id === "fertilizer"
      ? (isOwned ? `active (${game.fertilizerLeft} left)` : "")
      : (isOwned ? "OWNED ✓" : "");
    const btnLabel = (isOwned && id !== "fertilizer") ? "✓ Owned"
      : `${id === "fertilizer" && isOwned ? "Top up · " : "Buy · "}${u.cost}c`;
    row.innerHTML =
      `<span class="shop-name">${u.name} <span class="shop-desc">${u.desc}</span></span>` +
      `<span class="shop-own">${stateLabel}</span>` +
      `<button class="shop-buy" data-upgrade="${id}" ${isOwned && id !== "fertilizer" ? "disabled" : ""}>` +
      `${btnLabel}</button>`;
    upEl.appendChild(row);
  }
  upEl.querySelectorAll(".shop-buy").forEach((b) => {
    b.addEventListener("click", () => buyUpgrade(b.dataset.upgrade));
  });
}
function buyUpgrade(id) {
  const u = UPGRADES[id];
  if (!u) return false;
  if (id !== "fertilizer" && game.upgrades[id]) { toast(`${u.name} is already yours!`, false); return false; }
  if (game.coins < u.cost) { toast("Not enough coins!", false); sfx.error(); return false; }
  game.coins -= u.cost;
  if (id === "fertilizer") game.fertilizerLeft += 5;
  else if (id === "bigCan") { game.upgrades.bigCan = true; game.canMax = 20; game.canLeft = 20; }
  else game.upgrades[id] = true;
  questProgress("upgrade");
  toast(`Upgrade bought: ${u.name}!`);
  sfx.quest();
  buildShop();
  return true;
}
function setShop(open) {
  game.shopOpen = open;
  $("shop-panel").style.display = open ? "flex" : "none";
  if (open) buildShop();
}

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------
function selectTool(tool) {
  game.tool = tool;
  document.querySelectorAll("[data-tool]").forEach((b) => {
    b.classList.toggle("active", b.dataset.tool === tool);
  });
  document.querySelectorAll(".seed-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.tool === tool);
  });
}

function canvasPos(evt) {
  const r = $("game").getBoundingClientRect();
  return { x: (evt.clientX - r.left) * (W / r.width), y: (evt.clientY - r.top) * (H / r.height) };
}
function plotFromPos(x, y) {
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      const px = 41 + col * (128 + 10), py = 120 + row * (128 + 10);
      if (x >= px && x <= px + 128 && y >= py && y <= py + 128) return { col, row };
    }
  }
  return null;
}

function bindInput() {
  const canvas = $("game");
  canvas.addEventListener("pointerdown", (evt) => {
    ensureAudio();
    if (game.screen !== "playing" || game.paused || game.shopOpen) return;
    const { x, y } = canvasPos(evt);
    if (game.crow && Math.hypot(x - game.crow.x, y - game.crow.y) < 34) { shooCrow(); return; }
    if (Math.hypot(x - WELL.x, y - WELL.y) < 34) { refillCan(); return; }
    const plot = plotFromPos(x, y);
    if (!plot) return;
    moveFarmerTo(plot.col, plot.row);
    game.pendingAction = { col: plot.col, row: plot.row };
  });

  document.querySelectorAll("[data-tool]").forEach((b) => {
    b.addEventListener("click", () => { ensureAudio(); selectTool(b.dataset.tool); });
  });
  $("tool-shop").addEventListener("click", () => { ensureAudio(); setShop(true); });
  $("shop-close").addEventListener("click", () => setShop(false));
  $("mute-btn").addEventListener("click", () => { game.muted = !game.muted; updateMuteBtn(); });
  $("pause-btn").addEventListener("click", togglePause);
  $("end-day-btn").addEventListener("click", () => {
    if (game.screen === "playing" && !game.shopOpen) { game.dayTime = DAY_SECONDS; }
  });
  $("btn-start").addEventListener("click", startGame);
  $("btn-continue").addEventListener("click", continueDay);

  document.addEventListener("keydown", (evt) => {
    ensureAudio();
    if (game.screen === "title") {
      if (evt.key === "Enter") startGame();
      return;
    }
    if (game.screen === "dayend") {
      if (evt.key === "Enter" || evt.key === " ") continueDay();
      return;
    }
    if (evt.key === "p" || evt.key === "P" || evt.key === "Escape") { togglePause(); return; }
    if (evt.key === "m" || evt.key === "M") { game.muted = !game.muted; updateMuteBtn(); return; }
    if (evt.key === "b" || evt.key === "B") { setShop(!game.shopOpen); return; }
    if (evt.key === "n" || evt.key === "N") { game.dayTime = DAY_SECONDS; return; }
    if (game.paused || game.shopOpen) return;
    const keys = { 1: "hoe", 2: "water", 3: "harvest" };
    if (keys[evt.key]) { selectTool(keys[evt.key]); return; }
    const seedIdx = parseInt(evt.key, 10);
    if (seedIdx >= 4 && seedIdx <= 8) {
      const id = CROP_IDS[seedIdx - 4];
      if (id) selectTool("seed:" + id);
      return;
    }
    const f = game.farmer;
    let dc = 0, dr = 0;
    if (evt.key === "ArrowLeft" || evt.key === "a") dc = -1;
    if (evt.key === "ArrowRight" || evt.key === "d") dc = 1;
    if (evt.key === "ArrowUp" || evt.key === "w") dr = -1;
    if (evt.key === "ArrowDown" || evt.key === "s") dr = 1;
    if (dc || dr) {
      evt.preventDefault();
      const nc = Math.max(0, Math.min(COLS - 1, f.col + dc));
      const nr = Math.max(0, Math.min(ROWS - 1, f.row + dr));
      moveFarmerTo(nc, nr);
      return;
    }
    if (evt.key === " " || evt.key === "Enter") {
      evt.preventDefault();
      doAction(f.col, f.row);
    }
  });
}

function togglePause() {
  if (game.screen !== "playing") return;
  game.paused = !game.paused;
  $("overlay-paused").style.display = game.paused ? "flex" : "none";
}

function updateMuteBtn() {
  $("mute-btn").textContent = game.muted ? "SOUND: OFF" : "SOUND: ON";
}

// ---------------------------------------------------------------------------
// Start / reset
// ---------------------------------------------------------------------------
function startGame() {
  ensureAudio();
  $("overlay-title").style.display = "none";
  game.screen = "playing";
  game.dayTime = 0;
  pickQuests();
  toast("Welcome to Golden Acres! Till a plot with the hoe (1).");
  setTimeout(() => toast("📜 Quests pay coins — check the quest board below the field!"), 3200);
}

function resetForShots() {
  game.screen = "title";
  game.coins = START_COINS;
  game.day = 1;
  game.season = "Spring";
  game.weather = "Sunny";
  game.dayTime = 0;
  game.dayProgress = 0;
  game.plots = emptyPlots();
  game.seeds = { ...START_SEEDS };
  game.harvested = { wheat: 0, carrot: 0, tomato: 0, strawberry: 0, pumpkin: 0 };
  game.tool = "hoe";
  game.canLeft = CAN_CAPACITY;
  game.particles = [];
  game.crow = null;
  game.quests = [];
  game.counters = { harvest: 0, plant: 0, earn: 0, water: 0, golden: 0, pumpkin: 0, crow: 0 };
  game.upgrades = { sprinkler: false, goldenHoe: false, basket: false, bigCan: false };
  game.fertilizerLeft = 0;
  game.canMax = CAN_CAPACITY;
  game.earnedToday = 0;
  game.harvestedToday = 0;
  game.plantedToday = 0;
  game.questsDoneToday = 0;
  game.crowsToday = 0;
  game.goldenToday = 0;
  game.shopOpen = false;
  setShop(false);
  $("overlay-day").style.display = "none";
  $("overlay-paused").style.display = "none";
  $("overlay-title").style.display = "flex";
  const c = plotCenter(0, 3);
  game.farmer.x = c.x; game.farmer.y = c.y; game.farmer.tx = c.x; game.farmer.ty = c.y;
  game.farmer.col = 0; game.farmer.row = 3; game.farmer.moving = false;
}

// ---------------------------------------------------------------------------
// Debug setups for screenshots (deterministic, seeded by ?seed=)
// ---------------------------------------------------------------------------
function setupFarm(shot) {
  resetForShots();
  game.screen = "playing";
  $("overlay-title").style.display = "none";
  game.day = 3;
  game.season = "Summer";
  game.weather = "Sunny";
  game.dayProgress = 0.45;
  game.dayTime = DAY_SECONDS * 0.45;
  game.coins = 248;
  game.seeds = { wheat: 6, carrot: 4, tomato: 3, strawberry: 2, pumpkin: 1 };
  game.harvested = { wheat: 12, carrot: 5, tomato: 3, strawberry: 4, pumpkin: 1 };
  // v1: no quests.
  const plan = [
    // [col, row, crop, stageAgeFraction, watered, golden]
    [0, 0, "wheat", 1, true, false], [1, 0, "wheat", 0.5, true, false],
    [2, 0, "tomato", 0.75, true, false], [3, 0, "tomato", 0.2, false, false],
    [4, 0, "pumpkin", 0.9, true, false], [5, 0, "pumpkin", 0.45, true, false],
    [0, 1, "carrot", 1, true, false], [1, 1, "carrot", 0.35, true, false],
    [2, 1, "strawberry", 0.8, true, false], [3, 1, "strawberry", 0.15, false, false],
    [4, 1, "wheat", 1, true, true], [5, 1, "wheat", 0.6, true, false],
    [0, 2, "tomato", 1, true, false], [1, 2, null, 0, false, false],
    [2, 2, "carrot", 0.7, true, false], [3, 2, "pumpkin", 0.25, false, false],
    [4, 2, "strawberry", 1, true, false], [5, 2, "wheat", 0.1, true, false],
    [0, 3, null, 0, false, false], [1, 3, null, 0, false, false],
    [2, 3, "wheat", 0.85, true, false], [3, 3, "tomato", 0.5, true, false],
    [4, 3, "carrot", 1, true, false], [5, 3, null, 0, false, false],
  ];
  for (const [col, row, crop, frac, watered, golden] of plan) {
    const p = game.plots[row][col];
    p.tilled = true;
    p.watered = watered;
    if (crop) {
      p.crop = crop;
      p.age = CROPS[crop].grow * frac;
      p.stage = stageFor(crop, p.age);
      p.golden = golden;
    }
  }
  const fc = plotCenter(2, 2);
  game.farmer.x = fc.x; game.farmer.y = fc.y; game.farmer.tx = fc.x; game.farmer.ty = fc.y;
  game.farmer.col = 2; game.farmer.row = 2;
  game.tool = "water";
  selectTool("water");
  // v2: quests on the board, a golden pumpkin sparkling, sprinkler owned.
  game.quests = [
    { id: "harvest6", text: "Harvest 6 crops", target: 6, reward: 30, kind: "harvest", progress: 4, done: false },
    { id: "golden1", text: "Harvest a Golden crop", target: 1, reward: 60, kind: "golden", progress: 0, done: false },
    { id: "crow1", text: "Shoo a crow away", target: 1, reward: 30, kind: "crow", progress: 0, done: false },
  ];
  game.upgrades.sprinkler = true;
  if (shot === "crow") {
    // Crow event: a crow perched over a ripe tomato, "!" bubble up, farmer close by.
    const cc = plotCenter(0, 2);
    game.crow = { col: 0, row: 2, x: cc.x, y: cc.y - 30, until: 9 };
    game.farmer.x = cc.x + 138; game.farmer.y = cc.y; game.farmer.tx = cc.x + 138; game.farmer.ty = cc.y;
    game.farmer.col = 1; game.farmer.row = 2;
    game.tool = "hoe";
    selectTool("hoe");
  }
  if (shot === "shop") {
    game.coins = 420;
    game.upgrades.bigCan = true;
    game.canMax = 20;
    game.canLeft = 20;
    setShop(true);
  }
  if (shot === "summary") {
    // Rich day-end summary: a good day's numbers on the board.
    game.earnedToday = 214;
    game.harvestedToday = 9;
    game.plantedToday = 6;
    game.questsDoneToday = 2;
    game.goldenToday = 1;
    game.crowsToday = 1;
    game.coins = 462;
    endDay();
    return;
  }
  if (shot === "harvest") {
    // Harvest moment: farmer on a mature golden pumpkin, coins flying.
    game.tool = "harvest";
    selectTool("harvest");
    const hc = plotCenter(4, 0);
    game.farmer.x = hc.x; game.farmer.y = hc.y + 130; game.farmer.tx = hc.x; game.farmer.ty = hc.y + 130;
    game.farmer.col = 4; game.farmer.row = 1;
    const hp = game.plots[0][4];
    hp.golden = true; hp.stage = 3;
    floatText(hc.x, hc.y - 30, "+160", "#ffd23f");
    floatText(hc.x + 60, hc.y - 10, "+80", "#fff");
    burst(hc.x, hc.y, "leaf", 12, "#ef7d1a");
    burst(hc.x, hc.y - 10, "spark", 8);
    game.coins = 412;
    game.harvested.pumpkin = 3;
  }
  if (shot === "plant") {
    // Early morning, Day 2: young sprouts, fresh tilled soil, can half full.
    game.day = 2;
    game.season = "Spring";
    game.weather = "Sunny";
    game.dayProgress = 0.2;
    game.dayTime = DAY_SECONDS * 0.2;
    game.coins = 86;
    game.canLeft = 6;
    game.seeds = { wheat: 8, carrot: 5, tomato: 2, strawberry: 3, pumpkin: 0 };
    game.harvested = { wheat: 2, carrot: 0, tomato: 0, strawberry: 0, pumpkin: 0 };
    for (const row of game.plots) {
      for (const plot of row) {
        if (plot.crop && plot.stage === 3) {
          plot.age = CROPS[plot.crop].grow * 0.4;
          plot.stage = 2;
        }
      }
    }
    const pc = plotCenter(1, 1);
    game.farmer.x = pc.x; game.farmer.y = pc.y; game.farmer.tx = pc.x; game.farmer.ty = pc.y;
    game.farmer.col = 1; game.farmer.row = 1;
    game.tool = "water";
    selectTool("water");
  }
  if (shot === "shop") {
    game.coins = 320;
    setShop(true);
  }
}

function applyShot() {
  const shot = params.get("shot");
  if (!shot) return;
  if (shot === "title") {
    resetForShots();
    return;
  }
  setupFarm(shot);
}

// ---------------------------------------------------------------------------
// HUD element cache
// ---------------------------------------------------------------------------
const els = {
  coins: $("hud-coins"), day: $("hud-day"), season: $("hud-season"),
  clock: $("hud-clock"), can: $("hud-can"), dayFill: $("day-fill"),
  questList: $("quest-list"),
  seeds: {}, harvest: {},
};
for (const id of CROP_IDS) {
  els.seeds[id] = $("seeds-" + id);
  els.harvest[id] = $("harvest-" + id);
}

// ---------------------------------------------------------------------------
// Main loop
// ---------------------------------------------------------------------------
const canvas = $("game");
const ctx = canvas.getContext("2d");
let lastT = performance.now();

function tick(now) {
  const dt = Math.min(0.05, (now - lastT) / 1000);
  lastT = now;
  const t = now / 1000;

  if (game.screen === "playing" && !game.paused && !game.shopOpen) {
    game.dayTime += dt;
    game.dayProgress = Math.min(1, game.dayTime / DAY_SECONDS);
    if (game.dayTime >= DAY_SECONDS) { endDay(); }
    const rate = growthRate(game.season);
    for (const row of game.plots) {
      for (const plot of row) {
        if (plot.crop && plot.watered && plot.stage < 3) {
          const before = plot.stage;
          plot.age += dt * rate * (plot.fertilized ? 2 : 1);
          plot.stage = stageFor(plot.crop, plot.age);
          if (plot.stage !== before) plot.pop = 1;
        }
        if (plot.pop > 0) plot.pop = Math.max(0, plot.pop - dt * 2.2);
      }
    }
    // The crow drops by every minute or so — click it before it eats a crop.
    maybeSpawnCrow(dt);
    updateCrow(dt);
    updateFarmer(dt);
    if (game.actionCooldown > 0) game.actionCooldown -= dt;
  }
  updateParticles(dt);
  draw(ctx, game, t);
  renderHud(game, els);
  requestAnimationFrame(tick);
}

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------
{
  const c = plotCenter(0, 3);
  game.farmer.x = c.x; game.farmer.y = c.y; game.farmer.tx = c.x; game.farmer.ty = c.y;
  game.farmer.col = 0; game.farmer.row = 3;
  $("best-line").textContent = game.best.day > 0
    ? `Best: Day ${game.best.day} · ${game.best.coins} coins`
    : "Your first season starts here — good luck, farmer!";
  updateMuteBtn();
  bindInput();
  selectTool("hoe");
  applyShot();
  requestAnimationFrame(tick);
}

// ---------------------------------------------------------------------------
// Debug / test hooks (used by playtest.py and screenshots)
// ---------------------------------------------------------------------------
window.__goldenAcres = {
  game,
  state() {
    let mature = 0, planted = 0, tilled = 0, goldenPlots = 0;
    for (const row of game.plots) for (const p of row) {
      if (p.tilled) tilled++;
      if (p.crop) { planted++; if (p.stage === 3) mature++; if (p.golden) goldenPlots++; }
    }
    return {
      screen: game.screen, coins: game.coins, day: game.day,
      season: game.season, weather: game.weather,
      dayProgress: game.dayProgress, tool: game.tool,
      canLeft: game.canLeft, canMax: game.canMax, seeds: { ...game.seeds },
      harvested: { ...game.harvested }, tilled, planted, mature, goldenPlots,
      crow: !!game.crow, shopOpen: game.shopOpen,
      quests: game.quests.map((q) => ({ text: q.text, progress: q.progress, target: q.target, done: q.done })),
      upgrades: { ...game.upgrades }, fertilizerLeft: game.fertilizerLeft,
      counters: { ...game.counters },
      questsDoneToday: game.questsDoneToday, crowsToday: game.crowsToday, goldenToday: game.goldenToday,
    };
  },
  start: startGame,
  setCoins(n) { game.coins = n; },
  setDayTime(s) { game.dayTime = s; },
  setTool(t) { selectTool(t); },
  act(col, row, tool) {
    if (tool) selectTool(tool);
    moveFarmerTo(col, row);
    game.pendingAction = { col, row };
    return true;
  },
  doAction,
  harvestPlot,
  refillCan,
  endDay,
  continueDay,
  setShop,
  buyUpgrade,
  setupFarm,
  resetForShots,
  spawnCrow(col, row) {
    const c = plotCenter(col, row);
    game.crow = { col, row, x: c.x, y: c.y - 30, until: CROW_EAT_SECONDS };
    return true;
  },
  setQuests(list) { game.quests = list.map((q) => ({ ...q, progress: 0, done: false })); },
};
