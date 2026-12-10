# Golden Acres v2 — Make the best farming game

[![make.fun · best-farming-game-20261210-0800](https://make.fun/badge/best-farming-game-20261210-0800.svg)](https://make.fun/bounty/best-farming-game-20261210-0800?utm_source=github&utm_medium=readme&utm_campaign=best-farming-game-20261210-0800)
[![rank](https://make.fun/badge/best-farming-game-20261210-0800/abrar778/best-farming-game/rank.svg)](https://make.fun/bounty/best-farming-game-20261210-0800/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-farming-game-20261210-0800)
[![reward](https://make.fun/badge/best-farming-game-20261210-0800/abrar778/best-farming-game/reward.svg)](https://make.fun/bounty/best-farming-game-20261210-0800?utm_source=github&utm_medium=readme&utm_campaign=best-farming-game-20261210-0800)

A complete farming game for the make.fun bounty
`best-farming-game-20261210-0800`. Runs in a desktop browser from static
files, no network requests, all original art (canvas-drawn) and synthesized
sound (off by default).

## The game

A 6×4 field. Till wild grass into soil with the hoe, plant one of five
crops, water them, watch them grow through four visible stages, harvest
ripe crops for coins, and buy more seeds in the shop. Days last 75 seconds;
every 7 days the season changes (Spring → Summer → Autumn → Winter) with
new palettes and slower winter growth. Rain waters every plot for free, the
well refills your watering can, and each crop pays double in its favourite
season.

Crops: Wheat (fast), Carrot (hardy), Tomato (sun-loving), Berry (sweet),
Pumpkin (slow, big payout).

## What v2 adds

- **📜 Quests** — three live objectives on the board below the field
  (harvest 6 crops, earn 150 coins, shoo a crow, buy an upgrade…), each
  with a progress bar and a coin reward, auto-replaced on completion.
- **🐦 Crow events** — about once a minute a crow lands on a crop and
  you have 12 seconds to click it away (+2 coins) or it eats the crop.
- **✨ Golden crops** — about 1 in 20 seeds grows golden, sparkling at
  every stage, and pays 5× at harvest.
- **⬆ Shop upgrades** — five lasting boosts: **Sprinkler** (waters every
  tilled plot each morning, with posts spraying in the field),
  **Golden Hoe** (hoe tills AND waters in one swing), **Big Watering Can**
  (12 → 20), **Fertilizer ×5** (next 5 seeds grow twice as fast),
  **Big Basket** (+25% on every harvest forever).
- **Polish** — harvest coin-burst particles, crops that visibly swell as
  they age within a stage, stars and a moon as night falls, and a rich
  day-end summary (harvest, earnings, quests, golden crops, crows shooed,
  a season tip, and your best day so far).

## Controls

- **Mouse:** click a plot to work it with the current tool; click the crow
  to shoo it; click the Well to refill your can.
- **1** Hoe · **2** Water · **3** Harvest · **4–8** Seeds · **B** Shop ·
  **N** Sleep (next day) · **P** Pause · **M** Sound on/off
- **WASD / arrows** move the farmer, **Space** works the plot underfoot.

## Files

- `game/` — the playable game (`index.html`, `style.css`, `src/`)
- `screenshots/` — 4 real renders (900×1280, each under 256 KiB)
- `main.ts` — the hand-in program (copies game + screenshots, writes the
  dossier): `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`
- `playtest.py` — serves the game, plays it for real (mouse + keyboard),
  checks features, takes the screenshots: `python3 playtest.py`
- `vendor/makefun-game.ts` — the kit library, unchanged

## Verification

`python3 playtest.py` — FEATURES PASS + PLAYTEST PASS, 0 console errors,
0 off-local requests. Dossier builds and fits its cap (see `main.ts` run).
