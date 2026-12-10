#!/usr/bin/env python3
"""Golden Acres v4 — automated feature + playtest checks.

Drives cdp-driver.mjs (headless Chromium over CDP) with a scripted plan:
phase 1 checks the core mechanics with real mouse/keyboard input and reads
the dealt quests (seed=7, deterministic); phase 2 completes one of those
quests for real, shoos a crow with a real click, buys an upgrade in the
shop, ends the day, and captures the four screenshots.

Prints FEATURES PASS / PLAYTEST PASS and exits 0 only when every check
passes, with 0 console errors and 0 off-local requests.
"""

import json
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
DRIVER = HERE / "cdp-driver.mjs"
SHOTS = HERE / "screenshots"
TMP = Path("/tmp/v4-playtest")
TMP.mkdir(parents=True, exist_ok=True)

SEED_URL = "/game/index.html?seed=7"


def run_plan(plan, tag):
    plan_file = TMP / f"plan-{tag}.json"
    plan_file.write_text(json.dumps(plan))
    proc = subprocess.run(
        ["node", str(DRIVER), "--root", str(HERE), "--plan", str(plan_file),
         "--out", str(SHOTS)],
        capture_output=True, text=True, timeout=300,
    )
    results = []
    for line in proc.stdout.splitlines():
        line = line.strip()
        if not line.startswith("{"):
            print("driver:", line)
            continue
        results.append(json.loads(line))
    if proc.returncode != 0:
        print(f"driver exited {proc.returncode} (tag {tag})")
        if proc.stderr:
            print(proc.stderr[-2000:])
    return results, proc.returncode


def failed(results):
    return [r for r in results if not r.get("ok")]


def ev(expr):
    return {"op": "eval", "expr": expr}


def assert_eq(expr, expect, name=""):
    return {"op": "assert", "expr": expr, "expect": expect, "name": name}


def click_plot(col, row):
    return {"op": "clickEval", "expr": f"window.GA.debug.plotCenter({col},{row})"}


def tool(key):
    return {"op": "key", "key": key}


def start_game():
    return [
        {"op": "goto", "url": SEED_URL},
        {"op": "wait", "ms": 900},
        assert_eq("window.GA.state.screen", "title", "title screen"),
        {"op": "clickEval", "expr": "window.GA.debug.titleCenter()"},
        assert_eq("window.GA.state.screen", "play", "game starts"),
    ]


def hoe_plot(col, row):
    return [tool("1"), click_plot(col, row)]


def plant_plot(col, row, key):
    return [tool(key), click_plot(col, row)]


def harvest_plot(col, row):
    return [tool("3"), click_plot(col, row)]


# ---- phase 1: core mechanics --------------------------------------------

plan1 = start_game() + [
    # Hoe tills.
    *hoe_plot(0, 0),
    assert_eq("window.GA.state.plots[0].tilled", True, "hoe tills"),
    # Plant wheat (seed 6 -> 5).
    *plant_plot(0, 0, "4"),
    assert_eq("window.GA.state.plots[0].crop", "wheat", "wheat planted"),
    assert_eq("window.GA.state.seeds.wheat", 5, "seed spent"),
    # Water (can 12 -> 11).
    tool("2"), click_plot(0, 0),
    assert_eq("window.GA.state.plots[0].watered", True, "plot watered"),
    assert_eq("window.GA.state.water", 11, "water spent"),
    # Grow to ripe, harvest: wheat in Spring pays 12 x 2 = 24 (120 -> 144).
    ev("window.GA.debug.growAll()"),
    assert_eq("window.GA.state.plots[0].stage", 3, "crop ripe"),
    *harvest_plot(0, 0),
    assert_eq("window.GA.state.coins", 144, "harvest pays 24 in Spring"),
    assert_eq("window.GA.state.harvested.wheat", 1, "harvest counted"),
    # Golden wheat: 12 x 2 (Spring) x 5 = 120 (144 -> 264).
    ev("window.GA.debug.plantGoldenAt(1,0)"),
    ev("window.GA.debug.growAll()"),
    *harvest_plot(1, 0),
    assert_eq("window.GA.state.coins", 264, "golden harvest pays 120"),
    assert_eq("window.GA.state.dayStats.golden", 1, "golden counted"),
    # Read the dealt quests for phase 2.
    ev("window.GA.state.quests.map(q => ({id:q.id,kind:q.kind,target:q.target}))"),
    {"op": "errors"},
]

results1, rc1 = run_plan(plan1, "features")
bad1 = failed(results1)
quests = None
for r in results1:
    if r.get("op") == "eval" and isinstance(r.get("value"), list):
        quests = r["value"]
print("dealt quests (seed=7):", quests)

if bad1 or rc1 != 0:
    print("FEATURES FAIL")
    for r in bad1:
        print("  failed step:", r)
    sys.exit(1)
print("FEATURES PASS")

# ---- phase 2: quest, crow, upgrade, day end, screenshots ----------------

PRIORITY = ["till", "plant", "water", "harvest", "harvestCrop", "earn", "crow", "upgrade", "golden"]
kind_of = {}
if quests:
    for q in quests:
        kind_of[q["kind"]] = q
chosen = next((k for k in PRIORITY if k in kind_of), None)
if chosen is None:
    print("PLAYTEST FAIL: no completable quest dealt")
    sys.exit(1)
print("completing quest kind:", chosen, kind_of[chosen])

plan2 = start_game()
ROW0 = [(c, 0) for c in range(6)]
ROW1 = [(c, 1) for c in range(4)]

if chosen == "till":
    for c, r in ROW0[:4] + ROW1[:4]:
        plan2 += hoe_plot(c, r)
elif chosen == "plant":
    for c, r in ROW0[:4] + ROW1[:4]:
        plan2 += hoe_plot(c, r)
    for c, r in ROW0[:4]:
        plan2 += plant_plot(c, r, "4")
    for c, r in ROW1[:4]:
        plan2 += plant_plot(c, r, "5")
elif chosen == "water":
    for c, r in ROW0 + ROW1:
        plan2 += hoe_plot(c, r)
    for c, r in ROW0 + ROW1:
        plan2 += [tool("2"), click_plot(c, r)]
elif chosen == "harvest":
    for c, r in ROW0:
        plan2 += hoe_plot(c, r)
        plan2 += plant_plot(c, r, "4")
    plan2 += [ev("window.GA.debug.growAll()")]
    for c, r in ROW0:
        plan2 += harvest_plot(c, r)
elif chosen == "harvestCrop":
    crop = kind_of[chosen].get("crop", "wheat")
    key = {"wheat": "4", "tomato": "6"}.get(crop, "4")
    n = kind_of[chosen]["target"]
    for c, r in ROW0[:n]:
        plan2 += hoe_plot(c, r)
        plan2 += plant_plot(c, r, key)
    plan2 += [ev("window.GA.debug.growAll()")]
    for c, r in ROW0[:n]:
        plan2 += harvest_plot(c, r)
elif chosen == "earn":
    for c, r in ROW0 + [(0, 1)]:
        plan2 += hoe_plot(c, r)
    for c, r in ROW0:
        plan2 += plant_plot(c, r, "4")
    plan2 += plant_plot(0, 1, "5")  # carrot: 6x24 + 25 = 169 >= 150
    plan2 += [ev("window.GA.debug.growAll()")]
    for c, r in ROW0 + [(0, 1)]:
        plan2 += harvest_plot(c, r)
elif chosen == "golden":
    plan2 += [ev("window.GA.debug.plantGoldenAt(0,0)"), ev("window.GA.debug.growAll()")]
    plan2 += harvest_plot(0, 0)
elif chosen == "crow":
    pass  # completed by the crow section below
elif chosen == "upgrade":
    pass  # completed by the upgrade section below

if chosen != "crow":
    plan2 += [assert_eq("window.GA.state.dayStats.quests >= 1", True, "quest completed")]

# Crow: plant a crop, force-spawn the crow, shoo it with a real mouse click.
# Seed choice depends on what the quest above spent: the harvest/earn quests
# use up all 6 wheat seeds, so those paths plant a carrot instead.
crow_seed = "5" if chosen in ("harvest", "earn") else "4"
plan2 += [
    *hoe_plot(5, 3),
    *plant_plot(5, 3, crow_seed),
    ev("window.GA.debug.spawnCrow()"),
    assert_eq("window.GA.state.crow !== null", True, "crow appeared"),
    {"op": "clickEval", "expr": "window.GA.debug.crowCenter()"},
    assert_eq("window.GA.state.crow", None, "crow shooed by click"),
    assert_eq("window.GA.state.dayStats.crows", 1, "crow counted"),
]
if chosen == "crow":
    plan2 += [assert_eq("window.GA.state.dayStats.quests >= 1", True, "crow quest completed")]

# Upgrade: buy the Big Watering Can in the shop with a real click.
plan2 += [
    ev("window.GA.debug.setCoins(500)"),
    tool("b"),
    assert_eq("window.GA.state.shopOpen", True, "shop opens"),
    {"op": "clickEval", "expr": "window.GA.debug.shopUpgradeCenter('bigCan')"},
    assert_eq("window.GA.state.upgrades.bigCan", True, "big can bought"),
    assert_eq("window.GA.state.water", 20, "can holds 20"),
    tool("Escape"),
    assert_eq("window.GA.state.shopOpen", False, "shop closes"),
]
if chosen == "upgrade":
    plan2 += [assert_eq("window.GA.state.dayStats.quests >= 1", True, "upgrade quest completed")]

# Day end: summary shows, NEXT DAY advances to Day 2.
plan2 += [
    ev("window.GA.debug.endDay()"),
    assert_eq("window.GA.state.screen", "summary", "summary shows"),
    ev("window.GA.state.dayStats"),
    {"op": "clickEval", "expr": "window.GA.debug.summaryCenter()"},
    assert_eq("window.GA.state.screen", "play", "next day starts"),
    assert_eq("window.GA.state.day", 2, "day 2"),
    {"op": "errors"},
    {"op": "shot", "file": "1-farm.jpg", "query": "?shot=farm&seed=7"},
    {"op": "shot", "file": "2-crow.jpg", "query": "?shot=crow&seed=7"},
    {"op": "shot", "file": "3-shop.jpg", "query": "?shot=shop&seed=7"},
    {"op": "shot", "file": "4-summary.jpg", "query": "?shot=summary&seed=7"},
]

results2, rc2 = run_plan(plan2, "playtest")
bad2 = failed(results2)
if bad2 or rc2 != 0:
    print("PLAYTEST FAIL")
    for r in bad2:
        print("  failed step:", r)
    sys.exit(1)
print("PLAYTEST PASS")
for r in results2:
    if r.get("op") == "eval" and isinstance(r.get("value"), dict):
        print("dayStats:", r["value"])
print("screenshots:", sorted(p.name for p in SHOTS.glob("*.jpg")))
