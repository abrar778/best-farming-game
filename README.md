# Golden Acres 3D — Make the best farming game

[![make.fun · best-farming-game-20261210-0800](https://make.fun/badge/best-farming-game-20261210-0800.svg)](https://make.fun/bounty/best-farming-game-20261210-0800?utm_source=github&utm_medium=readme&utm_campaign=best-farming-game-20261210-0800)
[![rank](https://make.fun/badge/best-farming-game-20261210-0800/abrar778/best-farming-game/rank.svg)](https://make.fun/bounty/best-farming-game-20261210-0800/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-farming-game-20261210-0800)
[![reward](https://make.fun/badge/best-farming-game-20261210-0800/abrar778/best-farming-game/reward.svg)](https://make.fun/bounty/best-farming-game-20261210-0800?utm_source=github&utm_medium=readme&utm_campaign=best-farming-game-20261210-0800)

A readable 3D farming game (Three.js, vendored locally, zero network requests): a 6×4 farm with five crops in four growth stages, seasons, rain, a well, quests, crow events, golden crops, five shop upgrades — plus a fish pond, a windmill and a traditional saung hut.

## How to play

- **Hoe** a plot, **plant** a seed, **water** it, **harvest** when ripe. Crops only grow while watered.
- Favourite-season crops pay double; Winter grows at half speed. 75-second days, seasons change every 7 days.
- 🌧️ Rain waters every tilled plot · 🐦 Click crows away before they eat a crop · ✨ Golden crops (1-in-20) pay 5×
- 🎣 Click the pond to fish (+8 coins) · 🌬️ The windmill pays +2 on every wheat harvest · 🛖 Rest at the saung to refill your water can
- Quests pay coins; the shop sells seeds and five upgrades (Sprinkler, Golden Hoe, Big Watering Can, Fertilizer ×5, Big Basket).

Keys: **1–8** tools · **B** shop · **N** sleep · **P** pause · **M** sound · **WASD/Space** walk & work.

## Run it

Serve this directory and open `game/index.html` (plain static files, no build step):

```sh
python3 -m http.server
```

## Verify

```sh
python3 playtest.py   # FEATURES PASS + PLAYTEST PASS, 0 console errors, 0 off-local requests
```
