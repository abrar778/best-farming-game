// Golden Acres — configuration. Every number that tunes the game lives here,
// so the loop in main.js and the drawing in render.js stay free of magic numbers.

export const CANVAS_W = 900;
export const CANVAS_H = 1280;

// Field geometry: 6 columns x 4 rows of plots.
export const FIELD = {
  cols: 6,
  rows: 4,
  x: 24,
  y: 148,
  plotW: 136,
  plotH: 138,
  gapX: 6,
  gapY: 8,
};

// A day lasts 75 seconds of play; a season lasts 7 days.
export const DAY_LENGTH_S = 75;
export const DAYS_PER_SEASON = 7;

export const SEASONS = ['spring', 'summer', 'autumn', 'winter'];
export const SEASON_LABEL = {
  spring: 'Spring',
  summer: 'Summer',
  autumn: 'Autumn',
  winter: 'Winter',
};
export const SEASON_TIP = {
  spring: 'Spring rain is coming — keep a few plots spare for fast wheat.',
  summer: 'Summer sun loves tomatoes — plant them now for double coins.',
  autumn: 'Autumn pumpkins pay the most — save seeds for the big harvest.',
  winter: 'Winter is slow — half growth. Carrots pay double, so plant those.',
};

// Winter growth is half speed.
export const WINTER_GROWTH = 0.5;

// Watering can capacity (20 once the Big Can upgrade is owned).
export const CAN_BASE = 12;
export const CAN_BIG = 20;

// Starting purse and seed pouch.
export const START_COINS = 60;
export const START_SEEDS = { wheat: 6, carrot: 4, tomato: 3, berry: 2, pumpkin: 1 };

// Crops: grow seconds at 1x, sell price, favourite season (pays double),
// seed price in the shop, and the colours the renderer uses.
export const CROPS = {
  wheat: {
    name: 'Wheat', growS: 25, sell: 12, fav: 'spring', seedPrice: 5,
    leaf: '#7fae3f', fruit: '#e9b949', stem: '#c9a227',
  },
  carrot: {
    name: 'Carrot', growS: 40, sell: 25, fav: 'winter', seedPrice: 8,
    leaf: '#4d8f3a', fruit: '#e8823a', stem: '#3f7a33',
  },
  tomato: {
    name: 'Tomato', growS: 55, sell: 45, fav: 'summer', seedPrice: 12,
    leaf: '#3f8f3a', fruit: '#d94f3d', stem: '#2f7030',
  },
  berry: {
    name: 'Berry', growS: 45, sell: 38, fav: 'spring', seedPrice: 10,
    leaf: '#5a9e4b', fruit: '#c93a6e', stem: '#437a39',
  },
  pumpkin: {
    name: 'Pumpkin', growS: 75, sell: 80, fav: 'autumn', seedPrice: 15,
    leaf: '#4a8f3f', fruit: '#e07b28', stem: '#2e6b2e',
  },
};
export const CROP_ORDER = ['wheat', 'carrot', 'tomato', 'berry', 'pumpkin'];

// Tools and their hotkeys.
export const TOOLS = {
  hoe: { name: 'Hoe', key: '1' },
  water: { name: 'Water', key: '2' },
  harvest: { name: 'Harvest', key: '3' },
};

// Upgrades: lasting boosts bought with coins in the shop.
export const UPGRADES = {
  sprinkler: {
    name: 'Sprinkler', price: 150,
    desc: 'Waters every tilled plot each morning. Posts spray in the field.',
  },
  goldenHoe: {
    name: 'Golden Hoe', price: 120,
    desc: 'Hoe tills AND waters in one swing.',
  },
  bigCan: {
    name: 'Big Watering Can', price: 80,
    desc: 'Can holds 20 water instead of 12.',
  },
  fertilizer: {
    name: 'Fertilizer x5', price: 60,
    desc: 'Next 5 seeds planted grow twice as fast.',
  },
  bigBasket: {
    name: 'Big Basket', price: 100,
    desc: '+25% coins on every harvest, forever.',
  },
};
export const UPGRADE_ORDER = ['sprinkler', 'goldenHoe', 'bigCan', 'fertilizer', 'bigBasket'];

// Quest templates. A quest is { id, label, target, reward } and the game
// tracks progress per live quest. Rewards are coins.
export const QUEST_TEMPLATES = [
  { id: 'harvest6', label: 'Harvest 6 crops', target: 6, reward: 30, kind: 'harvest' },
  { id: 'harvest12', label: 'Harvest 12 crops', target: 12, reward: 60, kind: 'harvest' },
  { id: 'plant8', label: 'Plant 8 seeds', target: 8, reward: 25, kind: 'plant' },
  { id: 'earn150', label: 'Earn 150 coins', target: 150, reward: 40, kind: 'earn' },
  { id: 'earn300', label: 'Earn 300 coins', target: 300, reward: 80, kind: 'earn' },
  { id: 'pumpkin', label: 'Harvest a pumpkin', target: 1, reward: 50, kind: 'pumpkin' },
  { id: 'day4', label: 'Reach Day 4', target: 4, reward: 40, kind: 'day' },
  { id: 'day7', label: 'Reach Day 7', target: 7, reward: 70, kind: 'day' },
  { id: 'golden', label: 'Harvest a Golden crop', target: 1, reward: 60, kind: 'golden' },
  { id: 'water10', label: 'Water 10 plots', target: 10, reward: 25, kind: 'water' },
  { id: 'crow', label: 'Shoo a crow away', target: 1, reward: 30, kind: 'crow' },
  { id: 'upgrade', label: 'Buy an upgrade', target: 1, reward: 40, kind: 'upgrade' },
];

// Crow: first visit after ~50s, then roughly once a minute, 12s to act.
export const CROW_FIRST_S = 50;
export const CROW_EVERY_S = 58;
export const CROW_ACT_S = 12;
export const CROW_REWARD = 2;

// Golden crops: about 1 in 20 seeds grows golden and pays 5x.
export const GOLDEN_CHANCE = 0.05;
export const GOLDEN_MULT = 5;

// Rain: each morning there is a chance the day is rainy and every plot
// is watered for free.
export const RAIN_CHANCE = 0.25;

// Warm cohesive palette used across the whole game.
export const PALETTE = {
  bg: '#f6e8c8',
  panel: '#fff6dd',
  panelEdge: '#d9b978',
  ink: '#4a3220',
  softInk: '#8a6a44',
  header: '#f2dfae',
  grass: '#86b364',
  grassDark: '#77a355',
  soil: '#8a5a38',
  soilWet: '#6b4226',
  soilEdge: '#5d3a20',
  gold: '#e9b949',
  goldDark: '#b98a1e',
  green: '#5a9e4b',
  red: '#d94f3d',
  skyDay: '#a8d8f0',
  skyDusk: '#f0b070',
  skyNight: '#2c3a5e',
};
