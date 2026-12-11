// Golden Acres v9 — game configuration (fresh, written for this version).
// Soft pastel palette: everything desaturated for a calm, low-contrast morning feel.

export const CROPS = {
  wheat:   { name: 'Wheat',   grow: 25, sell: 12, seed: 5,  fav: 'spring', color: 0xd9c26a, sprout: 0x9dbb7e },
  carrot:  { name: 'Carrot',  grow: 40, sell: 25, seed: 8,  fav: 'winter', color: 0xd98a4e, sprout: 0x8fae7c },
  tomato:  { name: 'Tomato',  grow: 55, sell: 45, seed: 12, fav: 'summer', color: 0xcf6a5e, sprout: 0x7fae72 },
  berry:   { name: 'Berry',   grow: 45, sell: 38, seed: 10, fav: 'spring', color: 0x8a6fb0, sprout: 0x86a87e },
  pumpkin: { name: 'Pumpkin', grow: 75, sell: 80, seed: 15, fav: 'autumn', color: 0xd99a4a, sprout: 0x8aa573 },
};

export const CROP_ORDER = ['wheat', 'carrot', 'tomato', 'berry', 'pumpkin'];

export const SEASONS = ['spring', 'summer', 'autumn', 'winter'];
export const SEASON_NAMES = { spring: 'Spring', summer: 'Summer', autumn: 'Autumn', winter: 'Winter' };
export const SEASON_FAV_BONUS = 2; // favourite-season crop pays double
export const WINTER_GROWTH = 0.5;

export const DAY_LENGTH = 75; // seconds per day
export const DAYS_PER_SEASON = 7;
export const GRID_COLS = 6;
export const GRID_ROWS = 4;
export const PLOT_SPACING = 2.2;

export const CAN_MAX = 12;
export const ENERGY_MAX = 100;
export const ENERGY_COST = { hoe: 2, plant: 2, water: 2, harvest: 3, fish: 5 };

export const UPGRADES = {
  sprinkler: { name: 'Sprinkler', desc: 'Waters a plot by itself every few seconds', price: 120 },
  goldenHoe: { name: 'Golden Hoe', desc: 'Hoe tills a 3x3 patch at once', price: 150 },
  bigCan:    { name: 'Big Watering Can', desc: 'Can holds 20 water instead of 12', price: 90 },
  fertilizer:{ name: 'Fertilizer ×5', desc: 'Next 5 plantings grow twice as fast', price: 70 },
  bigBasket: { name: 'Big Basket', desc: '+25% coins on every harvest', price: 140 },
};

export const ORDER_TEMPLATES = [
  { kind: 'deliver', crop: 'wheat',   n: 4, reward: 120 },
  { kind: 'deliver', crop: 'carrot',  n: 3, reward: 140 },
  { kind: 'deliver', crop: 'tomato',  n: 3, reward: 180 },
  { kind: 'deliver', crop: 'berry',   n: 3, reward: 160 },
  { kind: 'deliver', crop: 'pumpkin', n: 2, reward: 200 },
  { kind: 'deliver', crop: 'flour',   n: 2, reward: 180 },
  { kind: 'deliver', crop: 'flour',   n: 1, reward: 100 },
  { kind: 'harvest', n: 6, reward: 30 },
  { kind: 'harvest', n: 9, reward: 50 },
  { kind: 'water',   n: 8, reward: 25 },
  { kind: 'water',   n: 12, reward: 40 },
  { kind: 'golden',  n: 1, reward: 60 },
  { kind: 'crow',    n: 1, reward: 40 },
  { kind: 'saung',   n: 1, reward: 20 },
];

export const FISH_COINS = 8;
export const FISH_COOLDOWN = 20;
export const SAUNG_COOLDOWN = 30;
export const CROW_INTERVAL = 55; // seconds between crow visits (approx)
export const CROW_TIMEOUT = 12;
export const CROW_REWARD = 2;
export const GOLDEN_CHANCE = 0.05;
export const GOLDEN_MULT = 5;
export const WINDMILL_WHEAT_BONUS = 2;
export const FLOUR_SELL = 30;
export const MILL_TIME = 30;

export const FAIR_DAY_BONUS = 1.65; // fair-day crop pays +65%

// Soft, low-contrast palette (muted, desaturated).
export const PALETTE = {
  sky: 0xcfe0ea,
  fog: 0xd8e4ea,
  ground: 0xa9bd97,
  groundPatchA: 0x9db48c,
  groundPatchB: 0xb3c6a4,
  soil: 0x8a6f56,
  soilWet: 0x6f5844,
  bedFrame: 0x7d6248,
  pathStone: 0xcbbfa8,
  water: 0x8fb8c9,
  waterDeep: 0x7ba7bb,
  roof: 0xc08a68,
  roofB: 0xb98a7a,
  wall: 0xe8dcc8,
  wallB: 0xdfd2bd,
  pine: 0x6f8f6a,
  pineDark: 0x5f7f5e,
  blossom: 0xe3b8c4,
  trunk: 0x8a6a4e,
  fence: 0x9a7d5a,
  windmillTower: 0xe3d6c0,
  windmillBlades: 0xd8cbb2,
  saungRoof: 0xc9a86a,
  wellStone: 0xb0a89a,
  flour: 0xefe6d2,
  gold: 0xd9b96a,
};
