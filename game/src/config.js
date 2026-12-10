// Golden Acres — shared tuning + pure rules.
// Pure functions here are imported by the node logic test (test-logic.mjs)
// and by the browser game; they never touch the DOM.

export const DAY_SECONDS = 75; // one in-game day lasts 75 real seconds
export const DAYS_PER_SEASON = 7;
export const SEASONS = ["Spring", "Summer", "Autumn", "Winter"];
export const COLS = 6;
export const ROWS = 4;

// Crops: grow = seconds from planting to mature (while watered; dry soil
// pauses growth). sell = coins on harvest. fav = favourite season (2x sell).
export const CROPS = {
  wheat: {
    name: "Wheat", seed: 4, sell: 12, grow: 25, fav: "Spring",
    color: "#e8b64c", desc: "Fast and friendly. Loves Spring.",
  },
  carrot: {
    name: "Carrot", seed: 9, sell: 25, grow: 40, fav: "Winter",
    color: "#e07830", desc: "Hardy roots. Loves Winter.",
  },
  tomato: {
    name: "Tomato", seed: 16, sell: 45, grow: 55, fav: "Summer",
    color: "#d93b2b", desc: "Sun-hungry vines. Loves Summer.",
  },
  strawberry: {
    name: "Strawberry", seed: 14, sell: 38, grow: 45, fav: "Spring",
    color: "#e84a6f", desc: "Sweet and quick. Loves Spring.",
  },
  pumpkin: {
    name: "Pumpkin", seed: 28, sell: 80, grow: 75, fav: "Autumn",
    color: "#ef7d1a", desc: "Big, slow, worth it. Loves Autumn.",
  },
};
export const CROP_IDS = Object.keys(CROPS);

// Growth stages: 0 seed, 1 sprout, 2 young, 3 mature (ready to harvest).
export function stageFor(cropId, ageSeconds) {
  const grow = CROPS[cropId].grow;
  if (ageSeconds <= 0) return 0;
  const f = ageSeconds / grow;
  if (f < 0.3) return 1;
  if (f < 0.65) return 2;
  return 3;
}

export function seasonFor(day) {
  return SEASONS[Math.floor((day - 1) / DAYS_PER_SEASON) % SEASONS.length];
}

// Winter halves growth speed; every other season is full speed.
export function growthRate(season) {
  return season === "Winter" ? 0.5 : 1;
}

export function sellPrice(cropId, season, golden) {
  let price = CROPS[cropId].sell;
  if (CROPS[cropId].fav === season) price *= 2;
  if (golden) price *= 5;
  return price;
}

export const UPGRADES = {
  sprinkler: {
    name: "Sprinkler", cost: 150,
    desc: "Waters every tilled plot each morning. No more dry soil.",
  },
  goldenHoe: {
    name: "Golden Hoe", cost: 120,
    desc: "Every plot you hoe is tilled AND watered — plant right away.",
  },
  bigCan: {
    name: "Big Watering Can", cost: 100,
    desc: "Holds 20 water instead of 12. Fewer trips to the well.",
  },
  fertilizer: {
    name: "Fertilizer ×5", cost: 60,
    desc: "Your next 5 plantings grow twice as fast.",
  },
  basket: {
    name: "Big Basket", cost: 80,
    desc: "Every harvest pays +25% coins, forever.",
  },
};

// Quest templates: {id, text, target, reward}. Progress is counted live.
export const QUESTS = [
  { id: "harvest6", text: "Harvest 6 crops", target: 6, reward: 30, kind: "harvest" },
  { id: "plant10", text: "Plant 10 seeds", target: 10, reward: 25, kind: "plant" },
  { id: "earn150", text: "Earn 150 coins", target: 150, reward: 40, kind: "earn" },
  { id: "pumpkin1", text: "Harvest a Pumpkin", target: 1, reward: 35, kind: "pumpkin" },
  { id: "day5", text: "Reach Day 5", target: 5, reward: 50, kind: "day" },
  { id: "golden1", text: "Harvest a Golden crop", target: 1, reward: 60, kind: "golden" },
  { id: "water20", text: "Water 20 plots", target: 20, reward: 25, kind: "water" },
  { id: "earn400", text: "Earn 400 coins", target: 400, reward: 70, kind: "earn" },
  { id: "crow1", text: "Shoo a crow away", target: 1, reward: 30, kind: "crow" },
  { id: "upgrade1", text: "Buy a shop upgrade", target: 1, reward: 40, kind: "upgrade" },
  { id: "golden2", text: "Harvest 2 Golden crops", target: 2, reward: 80, kind: "golden" },
];

export const START_COINS = 60;
export const START_SEEDS = { wheat: 3, carrot: 1, tomato: 0, strawberry: 0, pumpkin: 0 };
export const CAN_CAPACITY = 12;
export const GOLDEN_CHANCE = 0.05;
export const CROW_EVERY_SECONDS = [45, 75]; // random interval range
export const CROW_EAT_SECONDS = 12;
