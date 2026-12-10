# Golden Acres 3D — Make the best farming game

[![make.fun · best-farming-game-20261210-0800](https://make.fun/badge/best-farming-game-20261210-0800.svg)](https://make.fun/bounty/best-farming-game-20261210-0800?utm_source=github&utm_medium=readme&utm_campaign=best-farming-game-20261210-0800)
[![rank](https://make.fun/badge/best-farming-game-20261210-0800/abrar778/best-farming-game/rank.svg)](https://make.fun/bounty/best-farming-game-20261210-0800/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-farming-game-20261210-0800)
[![reward](https://make.fun/badge/best-farming-game-20261210-0800/abrar778/best-farming-game/reward.svg)](https://make.fun/bounty/best-farming-game-20261210-0800?utm_source=github&utm_medium=readme&utm_campaign=best-farming-game-20261210-0800)

A complete 3D farming game for the make.fun bounty
`best-farming-game-20261210-0800`. Runs in a desktop browser from static
files, no network requests: Three.js is vendored under `game/vendor/`, all
art is low-poly shapes built in code, sound is synthesized (off by default).

## The game

A 6×4 farm in real 3D. Click a plot and the farmer walks over and works it:
till wild grass into soil with the hoe, plant one of five crops, water them,
watch them grow through four visible stages, harvest ripe crops for coins,
and buy more seeds in the shop. Days last 75 seconds; every 7 days the
season changes (Spring → Summer → Autumn → Winter) with new palettes and
slower winter growth. Rain waters every plot for free, the well refills your
watering can, and each crop pays double in its favourite season.

Around the farm: a **fish pond** (click it to fish for coins), a **windmill**
(blades turn, +2 coins on every wheat harvest), and a traditional **saung**
hut (rest there to refill your can). Crows fly in and try to eat a crop —
click one to shoo it away. Golden crops (1 in 20) pay 5×. A quest board
tracks three live objectives with coin rewards, and the shop sells five
upgrades: Sprinkler, Golden Hoe, Big Watering Can, Fertilizer ×5, Big Basket.

## Controls

- Mouse: click a plot, the pond, the crow, the saung, or the well
- 1–9: tools & seeds · B: shop · N: sleep · P: pause · M: sound
- WASD: move the farmer · Space: use the selected tool · F: fertilizer

## Run it

Serve the `game/` folder over HTTP (for example `python3 -m http.server`
inside `game/`) and open `index.html`. Build the dossier with
`MAKEFUN_OUTPUT_DIR=out node main.ts`.
