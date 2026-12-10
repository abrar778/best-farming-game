// Golden Acres 3D — configuration (fresh for v6).
// All tuning lives here: crops, seasons, upgrades, quests, timings.

export const GRID_COLS = 6;
export const GRID_ROWS = 4;
export const PLOT = 1.5; // plot size in world units
export const GAP = 0.22; // gap between plots
export const DAY_LEN = 75; // seconds per day
export const SEASON_LEN = 7; // days per season
export const CAN_BASE = 12; // watering-can capacity
export const FISH_COINS = 8;
export const FISH_COOLDOWN = 20; // seconds
export const SAUNG_COOLDOWN = 30; // seconds
export const CROW_TIME = 12; // seconds to shoo the crow
export const GOLDEN_CHANCE = 1 / 20;

export const CROPS = {
  wheat:   { name: 'Wheat',   seedCost: 5,  sell: 12, grow: 25, season: 'Spring', color: 0xe8b93a, dark: 0xb98a1e, fruit: 0xf2c14e },
  carrot:  { name: 'Carrot',  seedCost: 8,  sell: 25, grow: 40, season: 'Winter', color: 0xe8722a, dark: 0xb5541a, fruit: 0xff7f2a },
  tomato:  { name: 'Tomato',  seedCost: 12, sell: 45, grow: 55, season: 'Summer', color: 0xd92626, dark: 0x9e1a1a, fruit: 0xff3b30 },
  berry:   { name: 'Berry',   seedCost: 10, sell: 38, grow: 45, season: 'Spring', color: 0x8a4fd0, dark: 0x5f2f96, fruit: 0xa55eea },
  pumpkin: { name: 'Pumpkin', seedCost: 15, sell: 80, grow: 75, season: 'Autumn', color: 0xe87a12, dark: 0xa85408, fruit: 0xff9500 },
};
export const CROP_KEYS = Object.keys(CROPS);

export const SEASONS = ['Spring', 'Summer', 'Autumn', 'Winter'];
export const SEASON_TINT = { Spring: 0x9ed67a, Summer: 0x86c95e, Autumn: 0xc98a4b, Winter: 0xdfe9f2 };
export const SEASON_SKY = { Spring: 0x8ec9ee, Summer: 0x6fb7f2, Autumn: 0xa8c4d8, Winter: 0xc3d5e5 };

export const UPGRADES = {
  sprinkler: { name: 'Sprinkler', desc: 'Waters a plot by itself every few seconds', cost: 120, icon: '💦' },
  goldhoe:   { name: 'Golden Hoe', desc: 'Hoe tills a 3x3 patch at once', cost: 150, icon: '⛏️' },
  bigcan:    { name: 'Big Watering Can', desc: 'Can holds 20 water instead of 12', cost: 90, icon: '🪣' },
  fertilizer:{ name: 'Fertilizer ×5', desc: 'Next 5 plantings grow twice as fast', cost: 70, icon: '🌱' },
  bigbasket: { name: 'Big Basket', desc: '+25% coins on every harvest', cost: 140, icon: '🧺' },
};
export const UPGRADE_KEYS = Object.keys(UPGRADES);

export const QUEST_TEMPLATES = [
  { id: 'harvest6',  text: 'Harvest 6 crops',        goal: 6,  reward: 30, kind: 'harvest' },
  { id: 'harvest12', text: 'Harvest 12 crops',       goal: 12, reward: 55, kind: 'harvest' },
  { id: 'earn150',   text: 'Earn 150 coins',         goal: 150, reward: 40, kind: 'earn' },
  { id: 'earn300',   text: 'Earn 300 coins',         goal: 300, reward: 70, kind: 'earn' },
  { id: 'plant8',    text: 'Plant 8 seeds',          goal: 8,  reward: 25, kind: 'plant' },
  { id: 'water10',   text: 'Water 10 plots',         goal: 10, reward: 25, kind: 'water' },
  { id: 'golden1',   text: 'Harvest a Golden crop',  goal: 1,  reward: 60, kind: 'golden' },
  { id: 'crow1',     text: 'Shoo a crow away',       goal: 1,  reward: 40, kind: 'crow' },
  { id: 'fish1',     text: 'Catch a fish',           goal: 1,  reward: 35, kind: 'fish' },
  { id: 'saung1',    text: 'Rest at the saung',      goal: 1,  reward: 20, kind: 'saung' },
  { id: 'wheat5',    text: 'Harvest 5 Wheat',        goal: 5,  reward: 30, kind: 'wheat' },
  { id: 'pumpkin2',  text: 'Harvest 2 Pumpkins',     goal: 2,  reward: 50, kind: 'pumpkin' },
  { id: 'day3',      text: 'Reach Day 3',            goal: 3,  reward: 35, kind: 'day' },
  { id: 'upgrade1',  text: 'Buy an upgrade',         goal: 1,  reward: 45, kind: 'upgrade' },
];

export const START = {
  coins: 60,
  seeds: { wheat: 6, carrot: 4, tomato: 3, berry: 2, pumpkin: 1 },
};

// Seeded RNG (mulberry32) so screenshot scenes are deterministic.
export function makeRng(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
