// Golden Acres — static game data: crops, seasons, tools, quests, upgrades.
// Every number here is a design decision; the logic that uses it lives in main.js.

export const GRID_COLS = 6;
export const GRID_ROWS = 4;
export const DAY_SECONDS = 75;
export const SEASON_DAYS = 7;
export const SEASONS = ['Spring', 'Summer', 'Autumn', 'Winter'];
export const SEASON_COLORS = {
  Spring: '#7ec850',
  Summer: '#e8b93b',
  Autumn: '#d97b2e',
  Winter: '#8fb8d8',
};

export const CAN_CAPACITY = 12;
export const BIG_CAN_CAPACITY = 20;
export const START_COINS = 120;
export const START_SEEDS = { wheat: 6, carrot: 4, tomato: 3, berry: 2, pumpkin: 1 };

export const CROP_ORDER = ['wheat', 'carrot', 'tomato', 'berry', 'pumpkin'];
export const CROPS = {
  wheat: {
    name: 'Wheat', grow: 25, sell: 12, season: 'Spring', seedPrice: 5,
    sprout: '#9ed65a', mid: '#c8d94a', ripe: '#e8b93b', dark: '#a87f1e',
  },
  carrot: {
    name: 'Carrot', grow: 40, sell: 25, season: 'Winter', seedPrice: 8,
    sprout: '#7ec850', mid: '#e07830', ripe: '#e07830', dark: '#a34d16',
  },
  tomato: {
    name: 'Tomato', grow: 55, sell: 45, season: 'Summer', seedPrice: 12,
    sprout: '#6fae4e', mid: '#d84040', ripe: '#d84040', dark: '#8f1f1f',
  },
  berry: {
    name: 'Berry', grow: 45, sell: 38, season: 'Spring', seedPrice: 10,
    sprout: '#8a6fd0', mid: '#7a4fd0', ripe: '#9a6fe0', dark: '#4e2a86',
  },
  pumpkin: {
    name: 'Pumpkin', grow: 75, sell: 80, season: 'Autumn', seedPrice: 15,
    sprout: '#7ec850', mid: '#e8862a', ripe: '#e8862a', dark: '#9a4d12',
  },
};

export const GOLDEN_CHANCE = 0.05; // 1 in 20 plantings
export const GOLDEN_MULT = 5;
export const BASKET_MULT = 1.25;

export const CROW_MIN_DELAY = 45;
export const CROW_MAX_DELAY = 75;
export const CROW_STAY = 12; // seconds before it eats the crop
export const CROW_REWARD = 2;

export const RAIN_MIN_DELAY = 20;
export const RAIN_MAX_DELAY = 50;
export const RAIN_DURATION = 6;

export const SPRINKLER_PERIOD = 8; // seconds between automatic waterings

export const UPGRADES = {
  sprinkler: { name: 'Sprinkler', desc: 'Waters dry plots by itself', price: 200 },
  goldenHoe: { name: 'Golden Hoe', desc: 'Tills 3 plots in a row', price: 150 },
  bigCan: { name: 'Big Watering Can', desc: 'Can holds 20 water', price: 120 },
  fertilizer: { name: 'Fertilizer ×5', desc: 'Grow a crop one stage instantly', price: 90 },
  bigBasket: { name: 'Big Basket', desc: '+25% on every harvest', price: 110 },
};
export const UPGRADE_ORDER = ['sprinkler', 'goldenHoe', 'bigCan', 'fertilizer', 'bigBasket'];

// 11 quest templates. Each one tracks a single counter; `kind` tells the
// engine which game event feeds it.
export const QUEST_TEMPLATES = [
  { id: 'harvest6', kind: 'harvest', target: 6, reward: 30, text: 'Harvest 6 crops' },
  { id: 'harvest10', kind: 'harvest', target: 10, reward: 50, text: 'Harvest 10 crops' },
  { id: 'wheat4', kind: 'harvestCrop', crop: 'wheat', target: 4, reward: 35, text: 'Harvest 4 Wheat' },
  { id: 'tomato3', kind: 'harvestCrop', crop: 'tomato', target: 3, reward: 45, text: 'Harvest 3 Tomatoes' },
  { id: 'earn150', kind: 'earn', target: 150, reward: 40, text: 'Earn 150 coins' },
  { id: 'plant8', kind: 'plant', target: 8, reward: 30, text: 'Plant 8 seeds' },
  { id: 'water10', kind: 'water', target: 10, reward: 30, text: 'Water 10 plots' },
  { id: 'golden1', kind: 'golden', target: 1, reward: 60, text: 'Harvest a Golden crop' },
  { id: 'crow1', kind: 'crow', target: 1, reward: 40, text: 'Shoo a crow away' },
  { id: 'till8', kind: 'till', target: 8, reward: 25, text: 'Till 8 plots' },
  { id: 'buyUpgrade', kind: 'upgrade', target: 1, reward: 50, text: 'Buy a shop upgrade' },
];

export const TOOL_KEYS = {
  '1': 'hoe', '2': 'water', '3': 'harvest',
  '4': 'seed:wheat', '5': 'seed:carrot', '6': 'seed:tomato',
  '7': 'seed:berry', '8': 'seed:pumpkin', '9': 'fertilizer',
};

export const TOOL_LABELS = {
  hoe: 'Hoe', water: 'Water', harvest: 'Harvest',
  'seed:wheat': 'Wheat', 'seed:carrot': 'Carrot', 'seed:tomato': 'Tomato',
  'seed:berry': 'Berry', 'seed:pumpkin': 'Pumpkin', fertilizer: 'Fertilizer',
};
