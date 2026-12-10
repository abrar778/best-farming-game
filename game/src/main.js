// Golden Acres 3D — game logic (fresh, written for v5).
// State, input (mouse raycast + keyboard), day/season cycle, quests, shop,
// crow event, fishing, saung rest, windmill bonus, sprinklers, sound, save.
(function () {
  'use strict';

  var CFG = window.GA_CONFIG;
  var R = window.GA_RENDER;

  // ---- seeded RNG -----------------------------------------------------------
  var params = new URLSearchParams(location.search);
  var SEED = parseInt(params.get('seed') || '7', 10) || 7;
  var SHOT = params.get('shot') || '';
  var rngState = SEED >>> 0;
  function rng() {
    rngState = (rngState + 0x6D2B79F5) >>> 0;
    var t = rngState;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function pick(arr) { return arr[Math.floor(rng() * arr.length)]; }

  // ---- state ----------------------------------------------------------------
  var state = {
    coins: CFG.START_COINS,
    seeds: Object.assign({}, CFG.START_SEEDS),
    water: CFG.CAN_CAPACITY,
    canCap: CFG.CAN_CAPACITY,
    day: 1,
    dayTimer: CFG.DAY_SECONDS,
    raining: false,
    rainTimer: 0,
    tool: 'hoe',
    upgrades: {},
    fertUses: 0,
    paused: false,
    over: false,
    freeze: false,
    started: false,
    sound: false,
    stats: { harvested: 0, earned: 0, quests: 0, golden: 0, crows: 0, fish: 0, planted: 0, watered: 0, tilled: 0, wheatBonus: 0 },
    quests: [],
    crow: null,          // {r, c, t}
    crowTimer: CFG.CROW_FIRST_AFTER,
    fishCooldown: 0,
    fishCasting: 0,
    restCooldown: 0,
    resting: 0,
    sprinklerTimer: 0,
    sprayTimer: 0,
    best: { day: 0, coins: 0 },
  };
  var plots = [];
  for (var r = 0; r < CFG.ROWS; r++) {
    plots[r] = [];
    for (var c = 0; c < CFG.COLS; c++) plots[r][c] = { tilled: false, crop: null, growth: 0, stage: 0, watered: false, golden: false, fert: false };
  }
  var farmer = { x: 0, z: 5.2, tx: 0, tz: 5.2, walking: false, facing: 0, pending: null };
  var selected = null; // {r, c} highlighted plot

  try {
    var saved = JSON.parse(localStorage.getItem('ga3d-best') || 'null');
    if (saved) state.best = saved;
  } catch (e) { /* ignore */ }

  // ---- sound ------------------------------------------------------------------
  var audioCtx = null;
  function beep(freq, dur, type, vol) {
    if (!state.sound) return;
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      var o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.type = type || 'sine'; o.frequency.value = freq;
      g.gain.setValueAtTime(vol || 0.08, audioCtx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + (dur || 0.12));
      o.connect(g); g.connect(audioCtx.destination);
      o.start(); o.stop(audioCtx.currentTime + (dur || 0.12));
    } catch (e) { /* ignore */ }
  }

  // ---- DOM --------------------------------------------------------------------
  var el = {};
  ['coins', 'water', 'dayLabel', 'seasonLabel', 'clockLabel', 'clockBar', 'seedsLine',
   'harvLine', 'questBoard', 'toast', 'titleScreen', 'shopModal', 'summaryModal',
   'summaryBody', 'shopSeeds', 'shopUpgrades', 'startBtn', 'shopClose', 'nextDayBtn',
   'titleBest', 'pauseBtn', 'soundBtn', 'toolRow'].forEach(function (id) { el[id] = document.getElementById(id); });

  function toast(msg) {
    el.toast.textContent = msg;
    el.toast.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { el.toast.classList.remove('show'); }, 2200);
  }

  function seasonName() { return CFG.SEASONS[Math.floor((state.day - 1) / CFG.DAYS_PER_SEASON) % 4]; }

  function clockText() {
    var frac = 1 - state.dayTimer / CFG.DAY_SECONDS;
    var mins = 6 * 60 + Math.floor(frac * 16 * 60);
    var h = Math.floor(mins / 60), m = mins % 60;
    return (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m;
  }

  function updateHUD() {
    el.coins.textContent = state.coins;
    el.water.textContent = state.water + ' / ' + state.canCap;
    el.dayLabel.textContent = 'Day ' + state.day;
    el.seasonLabel.textContent = seasonName() + (state.raining ? ' · Rain' : ' · Sunny');
    el.clockLabel.textContent = clockText();
    el.clockBar.style.width = ((1 - state.dayTimer / CFG.DAY_SECONDS) * 100) + '%';
    var s = CFG.CROP_ORDER.map(function (k) { return CFG.CROPS[k].name + ' ' + state.seeds[k]; }).join('   ');
    el.seedsLine.textContent = 'SEEDS   ' + s;
    var h = state.stats.harvested;
    el.harvLine.textContent = 'HARVESTED   ' + h + ' crops   ·   Best day: ' + (state.best.coins || 0) + ' coins';
    // quests
    var html = '';
    state.quests.forEach(function (q) {
      var pct = Math.min(100, Math.round(100 * q.progress / q.target));
      html += '<div class="quest"><div class="qtext">📜 ' + q.text + '</div>' +
        '<div class="qbar"><div class="qfill" style="width:' + pct + '%"></div><span>' + Math.min(q.progress, q.target) + ' / ' + q.target + '</span></div>' +
        '<div class="qreward">Reward +' + q.reward + ' coins</div></div>';
    });
    el.questBoard.innerHTML = html;
    // toolbar active state
    var btns = el.toolRow.querySelectorAll('button');
    btns.forEach(function (b) { b.classList.toggle('active', b.dataset.tool === state.tool); });
  }

  // ---- quests -----------------------------------------------------------------
  function dealQuests(n) {
    var pool = CFG.QUEST_TEMPLATES.slice();
    var out = [];
    while (out.length < n && pool.length) {
      var i = Math.floor(rng() * pool.length);
      var t = pool.splice(i, 1)[0];
      out.push({ kind: t.kind, target: t.target, text: t.text, reward: t.reward, progress: 0 });
    }
    return out;
  }

  function questEvent(kind, amount) {
    amount = amount || 1;
    state.quests.forEach(function (q) {
      if (q.kind === kind && q.progress < q.target) {
        q.progress = Math.min(q.target, q.progress + amount);
        if (q.progress >= q.target) {
          state.coins += q.reward;
          state.stats.quests++;
          toast('Quest complete: ' + q.text + '  +' + q.reward + ' coins!');
          beep(880, 0.15, 'sine', 0.1); setTimeout(function () { beep(1174, 0.2, 'sine', 0.1); }, 120);
          setTimeout(function () {
            var pool = CFG.QUEST_TEMPLATES.filter(function (t) { return !state.quests.some(function (x) { return x.kind === t.kind && x.text === t.text; }); });
            if (pool.length) {
              var t = pick(pool);
              var ix = state.quests.indexOf(q);
              state.quests[ix] = { kind: t.kind, target: t.target, text: t.text, reward: t.reward, progress: 0 };
              updateHUD();
            }
          }, 800);
        }
      }
    });
    updateHUD();
  }

  // ---- tools ------------------------------------------------------------------
  var TOOL_KEYS = { '1': 'hoe', '2': 'water', '3': 'harvest', '4': 'wheat', '5': 'carrot', '6': 'tomato', '7': 'berry', '8': 'pumpkin' };

  function selectTool(t) {
    state.tool = t;
    updateHUD();
  }

  function plotAt(r, c) { return plots[r][c]; }

  function applyTool(r, c, tool) {
    tool = tool || state.tool;
    var p = plotAt(r, c);
    if (!p) return false;
    if (tool === 'hoe') {
      if (p.tilled) return false;
      var targets = [[r, c]];
      if (state.upgrades.goldenHoe) {
        for (var dr = -1; dr <= 1; dr++) for (var dc = -1; dc <= 1; dc++) {
          var rr = r + dr, cc = c + dc;
          if (rr >= 0 && rr < CFG.ROWS && cc >= 0 && cc < CFG.COLS && !plots[rr][cc].tilled) targets.push([rr, cc]);
        }
      }
      targets.forEach(function (t) { plots[t[0]][t[1]].tilled = true; state.stats.tilled++; R.updatePlot(t[0], t[1], plots[t[0]][t[1]]); });
      questEvent('till', targets.length);
      beep(220, 0.08, 'triangle', 0.07);
      return true;
    }
    if (tool === 'water') {
      if (!p.tilled || p.watered) return false;
      if (state.water <= 0) { toast('Can is empty — click the Well!'); beep(150, 0.15, 'square', 0.06); return false; }
      state.water--;
      p.watered = true;
      state.stats.watered++;
      R.updatePlot(r, c, p);
      questEvent('water');
      beep(320, 0.1, 'sine', 0.06);
      return true;
    }
    if (tool === 'harvest') {
      if (!p.crop || p.growth < 1) return false;
      var def = CFG.CROPS[p.crop];
      var pay = def.price;
      if (def.season === seasonName()) pay *= 2;
      if (p.golden) pay *= 5;
      if (state.upgrades.bigBasket) pay = Math.round(pay * 1.25);
      if (p.crop === 'wheat') { pay += CFG.WINDMILL_WHEAT_BONUS; state.stats.wheatBonus += CFG.WINDMILL_WHEAT_BONUS; }
      state.coins += pay;
      state.stats.harvested++;
      state.stats.earned += pay;
      if (p.golden) { state.stats.golden++; questEvent('golden'); }
      questEvent('harvest');
      if (p.crop === 'wheat') questEvent('harvestWheat');
      questEvent('earn', pay);
      var w = R.plotWorld(r, c);
      R.burst(w.x, w.z, 0xffd700);
      if (p.golden) R.sparkle(w.x, w.z);
      p.crop = null; p.growth = 0; p.stage = 0; p.watered = false; p.golden = false; p.fert = false;
      R.updatePlot(r, c, p);
      beep(660, 0.1, 'sine', 0.09); setTimeout(function () { beep(990, 0.14, 'sine', 0.09); }, 90);
      updateHUD();
      return true;
    }
    // seeds
    if (CFG.CROPS[tool]) {
      if (!p.tilled || p.crop) return false;
      if (state.seeds[tool] <= 0) { toast('No ' + CFG.CROPS[tool].name + ' seeds — buy more in the Shop (B)'); beep(150, 0.15, 'square', 0.06); return false; }
      state.seeds[tool]--;
      p.crop = tool;
      p.growth = 0; p.stage = 0;
      p.golden = rng() < CFG.GOLDEN_CHANCE;
      if (p.golden) toast('✨ A Golden ' + CFG.CROPS[tool].name + ' sprouted! (5x payout)');
      state.stats.planted++;
      questEvent('plant');
      R.updatePlot(r, c, p);
      beep(440, 0.09, 'sine', 0.07);
      updateHUD();
      return true;
    }
    return false;
  }

  function applyFertilizer(r, c) {
    var p = plotAt(r, c);
    if (!p || !p.crop || p.fert || state.fertUses <= 0) return false;
    state.fertUses--;
    p.fert = true;
    toast('Fertilizer applied — grows 2x faster');
    return true;
  }

  // ---- farmer movement ----------------------------------------------------------
  function farmerGoTo(x, z, pending) {
    farmer.tx = x; farmer.tz = z; farmer.pending = pending || null;
    farmer.walking = true;
    farmer.facing = Math.atan2(x - farmer.x, z - farmer.z);
    R.setFarmerFacing(farmer.facing);
  }

  function farmerStep(dt) {
    if (!farmer.walking) { R.setFarmer(farmer.x, farmer.z, false); return; }
    var dx = farmer.tx - farmer.x, dz = farmer.tz - farmer.z;
    var d = Math.sqrt(dx * dx + dz * dz);
    var speed = 5.0;
    if (d < 0.15) {
      farmer.x = farmer.tx; farmer.z = farmer.tz; farmer.walking = false;
      R.setFarmer(farmer.x, farmer.z, false);
      if (farmer.pending) { var pd = farmer.pending; farmer.pending = null; pd(); }
      return;
    }
    farmer.x += (dx / d) * speed * dt;
    farmer.z += (dz / d) * speed * dt;
    R.setFarmer(farmer.x, farmer.z, true);
  }

  // ---- click handling ------------------------------------------------------------
  function onCanvasClick(clientX, clientY) {
    if (!state.started || state.paused || state.over) return;
    var hit = R.pick(clientX, clientY);
    if (!hit) return;
    if (hit.kind === 'crow') { shooCrow(); return; }
    if (hit.kind === 'pond') { castLine(); return; }
    if (hit.kind === 'saung') { goRest(); return; }
    if (hit.kind === 'well') { refillWell(); return; }
    if (hit.kind === 'plot') {
      var w = R.plotWorld(hit.r, hit.c);
      selected = { r: hit.r, c: hit.c };
      R.setHighlight(hit.r, hit.c);
      var tool = state.tool;
      farmerGoTo(w.x, w.z + 1.3, function () { applyTool(hit.r, hit.c, tool); });
    }
  }

  function refillWell() {
    state.water = state.canCap;
    toast('Well refilled the can (' + state.canCap + ')');
    beep(500, 0.1, 'sine', 0.07);
    updateHUD();
  }

  // ---- fishing ---------------------------------------------------------------------
  function castLine() {
    if (state.fishCooldown > 0) { toast('Fishing… wait ' + Math.ceil(state.fishCooldown) + 's'); return; }
    if (state.fishCasting > 0) return;
    state.fishCasting = 1.4;
    toast('🎣 Casting a line…');
    beep(300, 0.2, 'sine', 0.06);
  }
  function fishCaught() {
    state.fishCooldown = CFG.FISH_COOLDOWN;
    state.coins += CFG.FISH_COINS;
    state.stats.fish++;
    state.stats.earned += CFG.FISH_COINS;
    questEvent('fish');
    questEvent('earn', CFG.FISH_COINS);
    R.fishSplash();
    toast('🐟 Caught a fish! +' + CFG.FISH_COINS + ' coins');
    beep(700, 0.12, 'sine', 0.09); setTimeout(function () { beep(1050, 0.15, 'sine', 0.09); }, 100);
    updateHUD();
  }

  // ---- saung rest --------------------------------------------------------------------
  function goRest() {
    if (state.restCooldown > 0) { toast('Saung rest… wait ' + Math.ceil(state.restCooldown) + 's'); return; }
    if (state.resting > 0) return;
    farmerGoTo(-8.6, -3.2, function () {
      state.resting = 2.5;
      toast('😌 Resting at the saung…');
    });
  }
  function restDone() {
    state.restCooldown = CFG.REST_COOLDOWN;
    state.water = state.canCap;
    questEvent('rest');
    toast('Rested! Water can refilled ☕');
    beep(520, 0.15, 'sine', 0.08);
    updateHUD();
  }

  // ---- crow ----------------------------------------------------------------------------
  function spawnCrow() {
    var candidates = [];
    for (var r = 0; r < CFG.ROWS; r++) for (var c = 0; c < CFG.COLS; c++) {
      if (plots[r][c].crop && plots[r][c].growth >= 0.5) candidates.push([r, c]);
    }
    if (!candidates.length) { state.crowTimer = 20; return; }
    var t = pick(candidates);
    state.crow = { r: t[0], c: t[1], t: CFG.CROW_TIME_LIMIT };
    R.spawnCrow(t[0], t[1]);
    toast('🐦 A crow landed! Click it to shoo it away!');
    beep(200, 0.2, 'square', 0.06);
  }
  function shooCrow() {
    if (!state.crow) return;
    R.removeCrow();
    state.coins += CFG.CROW_REWARD;
    state.stats.crows++;
    questEvent('crow');
    questEvent('earn', CFG.CROW_REWARD);
    toast('Crow shooed! +' + CFG.CROW_REWARD + ' coins');
    beep(800, 0.1, 'sine', 0.08);
    state.crow = null;
    state.crowTimer = CFG.CROW_INTERVAL;
    updateHUD();
  }
  function crowEats() {
    var cr = state.crow;
    R.removeCrow();
    if (cr) {
      var p = plots[cr.r][cr.c];
      if (p.crop) { p.crop = null; p.growth = 0; p.stage = 0; p.golden = false; p.fert = false; R.updatePlot(cr.r, cr.c, p); }
      toast('🐦 The crow ate a crop!');
    }
    state.crow = null;
    state.crowTimer = CFG.CROW_INTERVAL;
  }

  // ---- shop ------------------------------------------------------------------------------
  function openShop() {
    var sHtml = '';
    CFG.CROP_ORDER.forEach(function (k) {
      var d = CFG.CROPS[k];
      sHtml += '<div class="shopItem"><span class="sname">' + d.name + ' seed</span><span class="sprice">' + d.cost + 'c</span><button data-seed="' + k + '">Buy</button></div>';
    });
    el.shopSeeds.innerHTML = sHtml;
    var uHtml = '';
    Object.keys(CFG.UPGRADES).forEach(function (k) {
      var u = CFG.UPGRADES[k];
      var owned = state.upgrades[k];
      var fertLine = (k === 'fertilizer') ? ' (' + state.fertUses + ' left)' : '';
      uHtml += '<div class="shopItem"><span class="sname">' + u.name + fertLine + '<br><small>' + u.desc + '</small></span><span class="sprice">' + u.cost + 'c</span><button data-upg="' + k + '"' + (owned && k !== 'fertilizer' ? ' disabled' : '') + '>' + (owned && k !== 'fertilizer' ? 'Owned' : 'Buy') + '</button></div>';
    });
    el.shopUpgrades.innerHTML = uHtml;
    el.shopModal.classList.add('show');
  }
  function closeShop() { el.shopModal.classList.remove('show'); }

  function buySeed(k) {
    var d = CFG.CROPS[k];
    if (state.coins < d.cost) { toast('Not enough coins!'); beep(150, 0.15, 'square', 0.06); return false; }
    state.coins -= d.cost;
    state.seeds[k]++;
    beep(760, 0.1, 'sine', 0.08);
    openShop(); updateHUD();
    return true;
  }
  function buyUpgrade(k) {
    var u = CFG.UPGRADES[k];
    if (state.coins < u.cost) { toast('Not enough coins!'); beep(150, 0.15, 'square', 0.06); return false; }
    if (state.upgrades[k] && k !== 'fertilizer') return false;
    state.coins -= u.cost;
    if (k === 'fertilizer') { state.fertUses += 5; }
    else {
      state.upgrades[k] = true;
      if (k === 'bigCan') { state.canCap = 20; state.water = Math.min(state.water, 20); }
    }
    questEvent('upgrade');
    toast('Bought ' + u.name + '!');
    beep(880, 0.12, 'sine', 0.09);
    openShop(); updateHUD();
    return true;
  }

  // ---- day cycle ---------------------------------------------------------------------------
  function startDay() {
    state.dayTimer = CFG.DAY_SECONDS;
    state.raining = rng() < CFG.RAIN_CHANCE_PER_DAY;
    state.rainTimer = state.raining ? 20 : 0;
    R.setRaining(state.raining);
    if (state.raining) {
      for (var r = 0; r < CFG.ROWS; r++) for (var c = 0; c < CFG.COLS; c++) {
        if (plots[r][c].tilled) { plots[r][c].watered = true; R.updatePlot(r, c, plots[r][c]); }
      }
      toast('🌧️ Rain! All plots watered for free');
    }
    R.setSeason(seasonName());
  }

  function endDay() {
    state.over = true;
    var s = state.stats;
    el.summaryBody.innerHTML =
      '<div class="sumRow"><span>Day ' + state.day + ' complete</span><b>' + seasonName() + '</b></div>' +
      '<div class="sumRow"><span>🌾 Crops harvested</span><b>' + s.harvested + '</b></div>' +
      '<div class="sumRow"><span>🪙 Coins earned today</span><b>' + s.earned + '</b></div>' +
      '<div class="sumRow"><span>📜 Quests completed</span><b>' + s.quests + '</b></div>' +
      '<div class="sumRow"><span>✨ Golden crops</span><b>' + s.golden + '</b></div>' +
      '<div class="sumRow"><span>🐦 Crows shooed</span><b>' + s.crows + '</b></div>' +
      '<div class="sumRow"><span>🐟 Fish caught</span><b>' + s.fish + '</b></div>' +
      '<div class="sumRow"><span>🌱 Seeds planted</span><b>' + s.planted + '</b></div>' +
      '<div class="sumRow total"><span>💰 Coins now</span><b>' + state.coins + '</b></div>';
    el.summaryModal.classList.add('show');
    if (state.coins > state.best.coins) {
      state.best = { day: state.day, coins: state.coins };
      try { localStorage.setItem('ga3d-best', JSON.stringify(state.best)); } catch (e) { /* ignore */ }
    }
    beep(660, 0.15, 'sine', 0.09); setTimeout(function () { beep(880, 0.2, 'sine', 0.09); }, 140);
  }

  function nextDay() {
    el.summaryModal.classList.remove('show');
    state.day++;
    state.over = false;
    state.stats.earned = 0;
    startDay();
    updateHUD();
  }

  // ---- growth ------------------------------------------------------------------------------
  function grow(dt) {
    var winter = seasonName() === 'Winter';
    for (var r = 0; r < CFG.ROWS; r++) for (var c = 0; c < CFG.COLS; c++) {
      var p = plots[r][c];
      if (!p.crop || p.growth >= 1) continue;
      if (!p.watered) continue;
      var rate = dt / CFG.CROPS[p.crop].time;
      if (winter) rate *= 0.5;
      if (p.fert) rate *= 2;
      p.growth = Math.min(1, p.growth + rate);
      var stage = Math.min(3, Math.floor(p.growth * 4));
      if (stage !== p.stage) { p.stage = stage; R.updatePlot(r, c, p); }
    }
  }

  // ---- main loop -------------------------------------------------------------------------------
  var lastT = 0;
  function loop(t) {
    requestAnimationFrame(loop);
    var dt = Math.min(0.25, (t - lastT) / 1000 || 0.016);
    lastT = t;
    if (!state.started || state.paused || state.freeze) {
      // Scene keeps animating behind the title / pause / frozen shot scenes.
      R.tick(dt);
      return;
    }
    if (!state.over) {
      state.dayTimer -= dt;
      if (state.dayTimer <= 0) { state.dayTimer = 0; updateHUD(); endDay(); }
      // rain
      if (state.rainTimer > 0) {
        state.rainTimer -= dt;
        if (state.rainTimer <= 0) { state.raining = false; R.setRaining(false); }
      }
      // crow
      if (!state.crow) {
        state.crowTimer -= dt;
        if (state.crowTimer <= 0) spawnCrow();
      } else {
        state.crow.t -= dt;
        if (state.crow.t <= 0) crowEats();
      }
      // fishing cast
      if (state.fishCasting > 0) {
        state.fishCasting -= dt;
        if (state.fishCasting <= 0) fishCaught();
      }
      if (state.fishCooldown > 0) state.fishCooldown -= dt;
      if (state.restCooldown > 0) state.restCooldown -= dt;
      // rest
      if (state.resting > 0) {
        state.resting -= dt;
        if (state.resting <= 0) restDone();
      }
      // sprinklers
      if (state.upgrades.sprinkler) {
        state.sprinklerTimer -= dt;
        if (state.sprinklerTimer <= 0) {
          state.sprinklerTimer = 6;
          state.sprayTimer = 1.2;
          R.sprinklerSpray(true);
          [[-6.2, -4.2], [6.2, 4.2]].forEach(function (sp) {
            for (var r = 0; r < CFG.ROWS; r++) for (var c = 0; c < CFG.COLS; c++) {
              var w = R.plotWorld(r, c);
              var d = Math.sqrt((w.x - sp[0]) * (w.x - sp[0]) + (w.z - sp[1]) * (w.z - sp[1]));
              if (d < 3.6 && plots[r][c].tilled && !plots[r][c].watered) { plots[r][c].watered = true; R.updatePlot(r, c, plots[r][c]); }
            }
          });
        }
      }
      if (state.sprayTimer > 0) {
        state.sprayTimer -= dt;
        if (state.sprayTimer <= 0) R.sprinklerSpray(false);
      }
      grow(dt);
      farmerStep(dt);
      R.setTimeOfDay(1 - state.dayTimer / CFG.DAY_SECONDS);
    }
    R.tick(dt);
    updateHUD();
  }

  // ---- shot scenes -------------------------------------------------------------------------------
  function presetPlot(r, c, crop, growth, golden) {
    var p = plots[r][c];
    p.tilled = true; p.crop = crop; p.growth = growth; p.stage = Math.min(3, Math.floor(growth * 4));
    p.watered = growth < 1; p.golden = !!golden;
    R.updatePlot(r, c, p);
  }

  function applyShot() {
    state.started = true;
    state.freeze = true;
    el.titleScreen.classList.add('hidden');
    state.day = 3;
    state.coins = 248;
    state.water = 12;
    state.upgrades.sprinkler = true;
    state.quests = [
      { kind: 'harvest', target: 6, text: 'Harvest 6 crops', reward: 30, progress: 4 },
      { kind: 'golden', target: 1, text: 'Harvest a Golden crop', reward: 60, progress: 0 },
      { kind: 'crow', target: 1, text: 'Shoo a crow away', reward: 40, progress: 0 },
    ];
    presetPlot(0, 0, 'wheat', 0.3, false);
    presetPlot(0, 1, 'wheat', 0.55, false);
    presetPlot(0, 2, 'tomato', 0.6, false);
    presetPlot(0, 3, 'wheat', 1, true);
    presetPlot(0, 4, 'berry', 0.6, false);
    presetPlot(0, 5, 'pumpkin', 1, false);
    presetPlot(1, 0, 'wheat', 0.3, false);
    presetPlot(1, 2, 'wheat', 0.5, false);
    presetPlot(1, 3, 'tomato', 0.7, false);
    presetPlot(1, 5, 'berry', 0.6, false);
    presetPlot(2, 1, 'pumpkin', 1, false);
    presetPlot(2, 2, 'wheat', 0.35, false);
    presetPlot(2, 3, 'wheat', 0.5, false);
    presetPlot(2, 4, 'tomato', 1, false);
    presetPlot(2, 5, 'tomato', 0.7, false);
    presetPlot(3, 1, 'berry', 0.6, false);
    presetPlot(3, 2, 'pumpkin', 1, false);
    presetPlot(3, 4, 'wheat', 0.3, false);
    plots[1][1].tilled = true; R.updatePlot(1, 1, plots[1][1]);
    plots[1][4].tilled = true; R.updatePlot(1, 4, plots[1][4]);
    plots[2][0].tilled = true; R.updatePlot(2, 0, plots[2][0]);
    plots[3][0].tilled = true; R.updatePlot(3, 0, plots[3][0]);
    plots[3][3].tilled = true; R.updatePlot(3, 3, plots[3][3]);
    plots[3][5].tilled = true; R.updatePlot(3, 5, plots[3][5]);
    R.setSeason('Spring');
    R.setTimeOfDay(0.35);
    farmer.x = 1; farmer.z = 2.5;
    R.setFarmer(1, 2.5, false);
    if (SHOT === 'crow') {
      state.crow = { r: 2, c: 4, t: 12 };
      R.spawnCrow(2, 4);
    } else if (SHOT === 'shop') {
      openShop();
    } else if (SHOT === 'summary') {
      state.stats = { harvested: 9, earned: 214, quests: 2, golden: 1, crows: 1, fish: 1, planted: 12, watered: 14, tilled: 18, wheatBonus: 4 };
      state.coins = 462;
      endDay();
      state.freeze = true;
    }
    updateHUD();
  }

  // ---- start / input -------------------------------------------------------------------------------
  function start() {
    state.started = true;
    el.titleScreen.classList.add('hidden');
    state.quests = dealQuests(3);
    startDay();
    updateHUD();
    requestAnimationFrame(loop);
  }

  function bindInput() {
    var wrap = document.getElementById('gameWrap');
    wrap.addEventListener('click', function (e) {
      if (e.target.closest('button') || e.target.closest('.modal') || e.target.closest('#titleScreen')) return;
      onCanvasClick(e.clientX, e.clientY);
    });
    el.toolRow.addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.tool) selectTool(b.dataset.tool);
      else if (b.dataset.act === 'shop') openShop();
      else if (b.dataset.act === 'well') refillWell();
    });
    el.startBtn.addEventListener('click', start);
    el.shopClose.addEventListener('click', closeShop);
    el.nextDayBtn.addEventListener('click', nextDay);
    el.shopSeeds.addEventListener('click', function (e) {
      var b = e.target.closest('button[data-seed]');
      if (b) buySeed(b.dataset.seed);
    });
    el.shopUpgrades.addEventListener('click', function (e) {
      var b = e.target.closest('button[data-upg]');
      if (b) buyUpgrade(b.dataset.upg);
    });
    el.pauseBtn.addEventListener('click', function () {
      state.paused = !state.paused;
      el.pauseBtn.textContent = state.paused ? '▶' : '⏸';
      toast(state.paused ? 'Paused' : 'Resumed');
    });
    el.soundBtn.addEventListener('click', function () {
      state.sound = !state.sound;
      el.soundBtn.textContent = state.sound ? '🔊' : '🔇';
    });
    document.addEventListener('keydown', function (e) {
      if (!state.started) return;
      var k = e.key.toLowerCase();
      if (TOOL_KEYS[e.key]) { selectTool(TOOL_KEYS[e.key]); return; }
      if (k === 'b') { openShop(); return; }
      if (k === 'n') { if (!state.over) { state.dayTimer = 0.01; } return; }
      if (k === 'p') { state.paused = !state.paused; return; }
      if (k === 'm') { state.sound = !state.sound; el.soundBtn.textContent = state.sound ? '🔊' : '🔇'; return; }
      if (k === 'f') { if (selected) applyFertilizer(selected.r, selected.c); return; }
      // WASD moves the farmer
      var step = 1.0;
      var nx = farmer.x, nz = farmer.z;
      if (k === 'w') nz -= step;
      else if (k === 's') nz += step;
      else if (k === 'a') nx -= step;
      else if (k === 'd') nx += step;
      else if (e.key === ' ') {
        e.preventDefault();
        if (selected) applyTool(selected.r, selected.c, state.tool);
        return;
      } else return;
      nx = Math.max(-11, Math.min(11, nx));
      nz = Math.max(-8, Math.min(9, nz));
      farmerGoTo(nx, nz, null);
    });
  }

  // ---- boot -------------------------------------------------------------------------------------------
  function boot() {
    R.init(document.getElementById('gameWrap'));
    R.setSeason('Spring');
    R.setTimeOfDay(0.15);
    bindInput();
    if (SHOT) {
      applyShot();
      requestAnimationFrame(loop);
    } else {
      el.titleBest.textContent = state.best.coins ? ('Best: Day ' + state.best.day + ' · ' + state.best.coins + ' coins') : '';
      updateHUD();
      requestAnimationFrame(loop);
    }
  }

  // ---- playtest hooks -----------------------------------------------------------------------------------
  window.GAME = {
    version: '3d-v5',
    state: state,
    plots: plots,
    farmer: farmer,
    selectTool: selectTool,
    applyTool: applyTool,
    applyFertilizer: applyFertilizer,
    clickAt: onCanvasClick,
    start: start,
    nextDay: nextDay,
    buySeed: buySeed,
    buyUpgrade: buyUpgrade,
    castLine: castLine,
    goRest: goRest,
    refillWell: refillWell,
    spawnCrow: spawnCrow,
    shooCrow: shooCrow,
    openShop: openShop,
    closeShop: closeShop,
    getState: function () {
      return {
        coins: state.coins, water: state.water, day: state.day, season: seasonName(),
        tool: state.tool, quests: state.quests.map(function (q) { return { text: q.text, progress: q.progress, target: q.target }; }),
        stats: Object.assign({}, state.stats), crow: state.crow ? { r: state.crow.r, c: state.crow.c, t: Math.round(state.crow.t) } : null,
        fishCooldown: Math.round(state.fishCooldown), restCooldown: Math.round(state.restCooldown),
        upgrades: Object.keys(state.upgrades), fertUses: state.fertUses,
        started: state.started, over: state.over,
      };
    },
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
