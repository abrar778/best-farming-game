// Golden Acres 3D — game configuration (fresh, written for v5).
// All numbers match the 2D Golden Acres design so the game plays the same.
(function () {
  'use strict';

  var CROPS = {
    wheat:   { name: 'Wheat',   time: 25, price: 12, cost: 4,  season: 'Spring', color: 0xe8c832, leaf: 0x7fb069 },
    carrot:  { name: 'Carrot',  time: 40, price: 25, cost: 8,  season: 'Winter', color: 0xe86a1e, leaf: 0x4e9a3d },
    tomato:  { name: 'Tomato',  time: 55, price: 45, cost: 12, season: 'Summer', color: 0xd92b2b, leaf: 0x2f7d32 },
    berry:   { name: 'Berry',   time: 45, price: 38, cost: 10, season: 'Spring', color: 0x7b2fbe, leaf: 0x3d7a3a },
    pumpkin: { name: 'Pumpkin', time: 75, price: 80, cost: 16, season: 'Autumn', color: 0xf08c1a, leaf: 0x5a8a2a },
  };
  var CROP_ORDER = ['wheat', 'carrot', 'tomato', 'berry', 'pumpkin'];

  var SEASONS = ['Spring', 'Summer', 'Autumn', 'Winter'];
  var SEASON_COLORS = {
    Spring: { grass: 0x6db35a, sky: 0x9fd8ef, leaf: 0x7fb069 },
    Summer: { grass: 0x5da244, sky: 0x7ec8f0, leaf: 0x4e9a3d },
    Autumn: { grass: 0xa8893f, sky: 0xf0c98a, leaf: 0xc97b2d },
    Winter: { grass: 0xcfd8d3, sky: 0xc9d6e2, leaf: 0x8a9a8a },
  };

  var UPGRADES = {
    sprinkler: { name: 'Sprinkler',  cost: 120, desc: 'Auto-waters nearby plots' },
    goldenHoe: { name: 'Golden Hoe', cost: 100, desc: 'Hoe tills a 3x3 patch' },
    bigCan:    { name: 'Big Watering Can', cost: 80, desc: 'Water capacity 12 -> 20' },
    fertilizer:{ name: 'Fertilizer x5', cost: 60, desc: '5 uses, crops grow 2x faster' },
    bigBasket: { name: 'Big Basket', cost: 90, desc: 'Sell prices +25%' },
  };

  // Quest templates: {kind, target, text, reward}. 11 templates.
  var QUEST_TEMPLATES = [
    { kind: 'harvest',    target: 6,  text: 'Harvest 6 crops',        reward: 30 },
    { kind: 'harvest',    target: 10, text: 'Harvest 10 crops',       reward: 50 },
    { kind: 'harvestWheat', target: 4, text: 'Harvest 4 wheat',       reward: 25 },
    { kind: 'golden',     target: 1,  text: 'Harvest a Golden crop',  reward: 60 },
    { kind: 'crow',       target: 1,  text: 'Shoo a crow away',       reward: 40 },
    { kind: 'earn',       target: 150, text: 'Earn 150 coins',        reward: 40 },
    { kind: 'plant',      target: 8,  text: 'Plant 8 seeds',          reward: 30 },
    { kind: 'water',      target: 10, text: 'Water 10 plots',         reward: 25 },
    { kind: 'till',       target: 8,  text: 'Till 8 plots',           reward: 25 },
    { kind: 'upgrade',    target: 1,  text: 'Buy a shop upgrade',     reward: 50 },
    { kind: 'fish',       target: 1,  text: 'Catch a fish',           reward: 35 },
    { kind: 'rest',       target: 1,  text: 'Rest at the saung',      reward: 20 },
  ];

  var CONFIG = {
    COLS: 6,
    ROWS: 4,
    DAY_SECONDS: 75,
    DAYS_PER_SEASON: 7,
    START_COINS: 60,
    START_SEEDS: { wheat: 6, carrot: 4, tomato: 3, berry: 2, pumpkin: 1 },
    CAN_CAPACITY: 12,
    GOLDEN_CHANCE: 0.05,
    CROW_FIRST_AFTER: 55,
    CROW_INTERVAL: 60,
    CROW_TIME_LIMIT: 12,
    CROW_REWARD: 2,
    FISH_COINS: 8,
    FISH_COOLDOWN: 20,
    WINDMILL_WHEAT_BONUS: 2,
    REST_COOLDOWN: 30,
    RAIN_CHANCE_PER_DAY: 0.35,
    CROPS: CROPS,
    CROP_ORDER: CROP_ORDER,
    SEASONS: SEASONS,
    SEASON_COLORS: SEASON_COLORS,
    UPGRADES: UPGRADES,
    QUEST_TEMPLATES: QUEST_TEMPLATES,
  };

  window.GA_CONFIG = CONFIG;
})();
