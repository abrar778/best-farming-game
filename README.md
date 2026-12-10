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

## What v2 adds

- **Quests** — three live objectives with progress bars and coin rewards,
  replaced automatically when completed (11 templates).
- **Crow event** — a crow lands on a crop about once a minute; click it
  away within 12 seconds for +2 coins or it eats the crop.
- **Golden crops** — 1 in 20 plantings is golden: sparkles, and pays 5×
  on harvest (stacks with the season bonus).
- **Shop upgrades** — Sprinkler (waters dry plots by itself, with visible
  spraying posts), Golden Hoe (tills 3 plots in a row), Big Watering Can
  (12 → 20 water), Fertilizer ×5 (grow a crop one stage instantly), and
  Big Basket (+25% on every harvest).
- **Polish** — harvest coin-burst particles, crops swelling as they grow,
  stars and a moon at night, and a rich day-end summary (harvested,
  earned, quests, golden crops, crows shooed).

## Controls

Mouse or keyboard: `1–9` select tools, `B` shop, `N` sleep (end the day),
`P` pause, `M` sound, `WASD`/arrows move the farmer, `Space` uses the
tool on the farmer's plot. Click a plot to use the current tool on it;
click the crow to shoo it away.

## Run it

Open `game/index.html` in a desktop browser, or serve the folder:

```sh
python3 -m http.server --directory game 8080
```

Build the dossier the judge reads:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Files

- `game/index.html`, `game/style.css` — page and layout
- `game/src/config.js` — crops, seasons, quests, upgrades
- `game/src/main.js` — state, rules, input, sound, day cycle
- `game/src/render.js` — all canvas drawing
- `main.ts` — dossier builder (`out/dossier.json`)
- `playtest.py` — automated feature + playtest checks (drives
  `cdp-driver.mjs` against a headless Chromium)
- `shots.json` — the four screenshot scenes
