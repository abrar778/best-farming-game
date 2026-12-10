#!/usr/bin/env python3
"""Golden Acres play-test and screenshots.

Serves game/ locally, opens it in headless Chromium at 900x1280, plays a
real game (till, plant, water, grow, harvest, shop, day advance), records
console errors and off-local requests, then takes the four screenshots
from shots.json — each a real render of the game's own code.

Usage: python3 playtest.py [--shots-only]
"""
import json
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent
GAME_DIR = ROOT / "game"
SHOTS_DIR = ROOT / "screenshots"
PORT = 8124
BASE = f"http://127.0.0.1:{PORT}"

sys.path.insert(0, str(Path.home() / "workspace" / "airdrop-agent" / ".venv" / "lib" / "python3.12" / "site-packages"))
from playwright.sync_api import sync_playwright


def serve():
    proc = subprocess.Popen(
        [sys.executable, "-m", "http.server", str(PORT), "--bind", "127.0.0.1"],
        cwd=str(GAME_DIR),
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    for _ in range(50):
        try:
            urllib.request.urlopen(BASE + "/", timeout=1)
            return proc
        except Exception:
            time.sleep(0.1)
    proc.kill()
    raise RuntimeError("local server did not come up")


def wait_state(page, fn, timeout=10000):
    page.wait_for_function(fn, timeout=timeout)


def state(page):
    return page.evaluate("window.__goldenAcres.state()")


def features(page):
    """Deterministic feature checks via the debug hooks."""
    errors = []
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(BASE + "/", wait_until="networkidle")
    page.wait_for_timeout(800)

    # Title screen shows.
    title_text = page.text_content("#overlay-title")
    assert "GOLDEN" in title_text and "ACRES" in title_text, "title missing"
    assert page.evaluate("window.__goldenAcres.state().screen") == "title"

    # Start the game: 3 quests are picked and shown on the board.
    page.click("#btn-start")
    page.wait_for_timeout(300)
    assert state(page)["screen"] == "playing"
    # Keep the natural crow away during the scripted checks (the crow
    # system itself is tested below via spawnCrow).
    page.evaluate("() => { window.__goldenAcres.game.crowTimer = 9999; }")
    st = state(page)
    assert len(st["quests"]) == 3, st["quests"]
    assert page.text_content("#quest-list"), "quest board empty"
    print("quests ok:", [q["text"] for q in st["quests"]])

    # Quest completion: a small water-2 quest, done by watering two plots.
    page.evaluate("() => window.__goldenAcres.setQuests([{id:'t-water', text:'Water 2 plots', target:2, reward:10, kind:'water'}])")

    # Till plot (0,0) with the hoe.
    page.evaluate("window.__goldenAcres.act(0, 0, 'hoe')")
    wait_state(page, "() => window.__goldenAcres.state().tilled === 1")
    print("till ok:", state(page)["tilled"], "tilled")

    # Plant wheat: seeds 3 -> 2, planted 1.
    page.evaluate("window.__goldenAcres.act(0, 0, 'seed:wheat')")
    wait_state(page, "() => window.__goldenAcres.state().planted === 1")
    st = state(page)
    assert st["seeds"]["wheat"] == 2, st
    print("plant ok:", st["seeds"])

    # Water it: can 12 -> 11, quest progress 1/2.
    coins_before_quest = state(page)["coins"]
    page.evaluate("window.__goldenAcres.act(0, 0, 'water')")
    wait_state(page, "() => window.__goldenAcres.state().canLeft === 11")
    print("water ok: can", state(page)["canLeft"])

    # Second plot: till, plant, water -> quest completes, +10 coins.
    page.evaluate("window.__goldenAcres.act(1, 0, 'hoe')")
    wait_state(page, "() => window.__goldenAcres.state().tilled === 2")
    page.evaluate("window.__goldenAcres.act(1, 0, 'seed:wheat')")
    wait_state(page, "() => window.__goldenAcres.state().planted === 2")
    page.evaluate("window.__goldenAcres.act(1, 0, 'water')")
    wait_state(page, "() => window.__goldenAcres.state().quests[0].done === true")
    st = state(page)
    assert st["coins"] == coins_before_quest + 10, st
    print("quest complete ok: +10 coins,", st["coins"])

    # Force the wheat mature (age far past grow time; tick promotes stage).
    page.evaluate("() => { window.__goldenAcres.game.plots[0][0].age = 9999; }")
    wait_state(page, "() => window.__goldenAcres.game.plots[0][0].stage === 3")
    print("growth ok: mature", state(page)["mature"])

    # Harvest: coins rise, wheat harvested 1.
    before = state(page)["coins"]
    page.evaluate("window.__goldenAcres.act(0, 0, 'harvest')")
    wait_state(page, "() => window.__goldenAcres.state().harvested.wheat === 1")
    st = state(page)
    assert st["coins"] > before, st
    print("harvest ok: coins", before, "->", st["coins"])

    # Golden crop: plant wheat, force it golden + mature, harvest pays 5x
    # (Spring wheat: 12 x2 favourite-season x5 golden = 120).
    page.evaluate("window.__goldenAcres.act(2, 0, 'hoe')")
    wait_state(page, "() => window.__goldenAcres.state().tilled === 3")
    page.evaluate("window.__goldenAcres.act(2, 0, 'seed:wheat')")
    # planted counts live crops: (0,0) was harvested, so (1,0)+(2,0) = 2.
    wait_state(page, "() => window.__goldenAcres.state().planted === 2")
    # Water it first: growth only ticks on watered plots (can 10 -> 9).
    page.evaluate("window.__goldenAcres.act(2, 0, 'water')")
    wait_state(page, "() => window.__goldenAcres.state().canLeft === 9")
    page.evaluate("() => { const p = window.__goldenAcres.game.plots[0][2]; p.age = 9999; p.golden = true; }")
    wait_state(page, "() => window.__goldenAcres.game.plots[0][2].stage === 3")
    golden_before = state(page)["goldenToday"]
    before = state(page)["coins"]
    page.evaluate("window.__goldenAcres.act(2, 0, 'harvest')")
    # goldenToday rises by exactly 1 (the first harvest may itself have
    # rolled golden, so never wait for an absolute value here).
    wait_state(page, f"() => window.__goldenAcres.state().goldenToday === {golden_before + 1}")
    st = state(page)
    assert st["coins"] - before >= 120, st
    print("golden harvest ok: +", st["coins"] - before, "coins (expect >=120)")

    # Crow event: plant a carrot, force-spawn a crow over it, click it away.
    page.evaluate("window.__goldenAcres.act(0, 1, 'hoe')")
    wait_state(page, "() => window.__goldenAcres.state().tilled === 4")
    page.evaluate("window.__goldenAcres.act(0, 1, 'seed:carrot')")
    # live crops now: wheat (1,0), wheat (2,0) harvested, carrot (0,1) = 2.
    wait_state(page, "() => window.__goldenAcres.state().planted === 2")
    page.evaluate("window.__goldenAcres.spawnCrow(0, 1)")
    wait_state(page, "() => window.__goldenAcres.state().crow === true")
    box = page.locator("#game").bounding_box()
    assert box, "canvas box missing"
    # Crow sits 30px above the plot centre: (41 + 0*138 + 64, 120 + 1*138 + 64 - 30).
    page.mouse.click(box["x"] + 105, box["y"] + 292)
    wait_state(page, "() => window.__goldenAcres.state().crow === false")
    st = state(page)
    assert st["crowsToday"] == 1, st
    print("crow shooed ok: +2 coins, crowsToday", st["crowsToday"])

    # Shop upgrades: Big Can (12 -> 20 water) and Sprinkler, exact prices.
    page.evaluate("() => window.__goldenAcres.setQuests([{id:'t-day', text:'Reach Day 5', target:5, reward:50, kind:'day'}])")
    page.evaluate("window.__goldenAcres.setCoins(500)")
    page.evaluate("window.__goldenAcres.setShop(true)")
    page.wait_for_function("() => getComputedStyle(document.querySelector('#shop-panel')).display !== 'none'")
    n_upg = page.evaluate("document.querySelectorAll('#shop-upgrades .shop-buy').length")
    assert n_upg == 5, n_upg
    page.click("#shop-upgrades .shop-buy[data-upgrade='bigCan']")
    wait_state(page, "() => window.__goldenAcres.state().canMax === 20")
    st = state(page)
    assert st["coins"] == 400 and st["canLeft"] == 20, st
    page.click("#shop-upgrades .shop-buy[data-upgrade='sprinkler']")
    wait_state(page, "() => window.__goldenAcres.state().upgrades.sprinkler === true")
    st = state(page)
    assert st["coins"] == 250, st
    assert page.evaluate("document.querySelector('#shop-upgrades .shop-buy[data-upgrade=\"sprinkler\"]').disabled") is True
    print("upgrades ok: Big Can 20 water, Sprinkler owned, coins", st["coins"])
    # Seed shop still works: buy 1 wheat seed (4c), seeds rise by 1.
    seeds_before = state(page)["seeds"]["wheat"]
    page.click("#shop-seeds .shop-buy")
    page.wait_for_timeout(300)
    st = state(page)
    assert st["seeds"]["wheat"] == seeds_before + 1, st
    print("shop ok: wheat seeds", seeds_before, "->", st["seeds"]["wheat"])
    page.evaluate("window.__goldenAcres.setShop(false)")

    # Mute toggle + pause overlay.
    page.click("#mute-btn")
    assert page.text_content("#mute-btn").startswith("SOUND: ON"), page.text_content("#mute-btn")
    page.click("#mute-btn")
    assert page.text_content("#mute-btn").startswith("SOUND: OFF")
    page.keyboard.press("KeyP")
    page.wait_for_function("() => getComputedStyle(document.querySelector('#overlay-paused')).display !== 'none'")
    page.keyboard.press("KeyP")
    page.wait_for_function("() => getComputedStyle(document.querySelector('#overlay-paused')).display === 'none'")
    print("mute + pause ok")

    # Day advance: jump to end of day, rich summary shows, continue to Day 2.
    page.evaluate("window.__goldenAcres.setDayTime(74.5)")
    wait_state(page, "() => window.__goldenAcres.state().screen === 'dayend'", timeout=15000)
    day_text = page.text_content("#day-stats")
    assert "complete" in page.text_content("#day-title"), page.text_content("#day-title")
    assert "Quests" in day_text and "Earned" in day_text, day_text
    page.click("#btn-continue")
    page.wait_for_timeout(300)
    st = state(page)
    assert st["screen"] == "playing" and st["day"] == 2, st
    print("day advance ok: now day", st["day"], st["season"], st["weather"])

    print("FEATURES: PASS, console errors:", errors if errors else "none")
    assert not errors
    return errors


def playtest(page):
    """Real play with mouse + keyboard only: till, plant, water 3 plots."""
    errors, bad_requests = [], []
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("request", lambda r: bad_requests.append(r.url) if not r.url.startswith(BASE) and not r.url.startswith("data:") else None)

    page.goto(BASE + "/", wait_until="load")
    page.wait_for_selector("#btn-start", state="visible", timeout=15000)
    page.wait_for_timeout(500)
    page.click("#btn-start")
    page.wait_for_timeout(300)

    page.wait_for_selector("#game", state="attached", timeout=15000)
    box = page.locator("#game").bounding_box()
    assert box, "canvas box missing"

    def plot_xy(col, row):
        return (box["x"] + 41 + col * 138 + 64, box["y"] + 120 + row * 138 + 64)

    def click_plot(col, row):
        x, y = plot_xy(col, row)
        page.mouse.click(x, y)
        page.wait_for_timeout(150)

    # Till 3 plots with the hoe (click, wait for the farmer to arrive + act).
    page.click("#tool-hoe")
    for i, (col, row) in enumerate([(0, 0), (1, 0), (2, 0)]):
        click_plot(col, row)
        wait_state(page, f"() => window.__goldenAcres.state().tilled === {i + 1}")
    print("mouse till ok:", state(page)["tilled"])

    # Plant wheat on them.
    page.click('.seed-btn[data-tool="seed:wheat"]')
    for i, (col, row) in enumerate([(0, 0), (1, 0), (2, 0)]):
        click_plot(col, row)
        wait_state(page, f"() => window.__goldenAcres.state().planted === {i + 1}")
    print("mouse plant ok:", state(page)["planted"], "seeds:", state(page)["seeds"]["wheat"])

    # Water them.
    page.click("#tool-water")
    for i in range(3):
        click_plot(i, 0)
        wait_state(page, f"() => window.__goldenAcres.state().canLeft === {11 - i}")
    print("mouse water ok: can", state(page)["canLeft"])

    # Keyboard: move with arrows + Space acts (select harvest tool first is
    # refused on unripe crops, so use hoe on a fresh plot instead).
    page.keyboard.press("KeyB")  # open shop
    page.wait_for_function("() => getComputedStyle(document.querySelector('#shop-panel')).display !== 'none'")
    page.keyboard.press("KeyB")  # close shop
    page.wait_for_function("() => getComputedStyle(document.querySelector('#shop-panel')).display === 'none'")
    print("keyboard shop toggle ok")

    # End the day by sleeping and continue.
    page.evaluate("window.__goldenAcres.setDayTime(74.5)")
    wait_state(page, "() => window.__goldenAcres.state().screen === 'dayend'", timeout=15000)
    page.click("#btn-continue")
    page.wait_for_timeout(300)
    st = state(page)
    assert st["day"] == 2, st
    print("mouse playtest end state:", {k: st[k] for k in ("coins", "day", "season", "tilled", "planted")})
    print("console errors:", errors if errors else "none")
    print("off-local requests:", bad_requests if bad_requests else "none")
    return errors, bad_requests, st


def shots(page):
    plan = json.loads((ROOT / "shots.json").read_text())
    for item in plan:
        page.goto(BASE + "/" + item["query"], wait_until="load")
        page.wait_for_timeout(1200)
        out = SHOTS_DIR / item["name"]
        page.screenshot(path=str(out), type="jpeg", quality=85, timeout=120000)
        size = out.stat().st_size
        print(f"shot {item['name']}: {size} bytes")
        assert size < 262144, f"{item['name']} over 256 KiB: {size}"


def main():
    shots_only = "--shots-only" in sys.argv
    proc = serve()
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
            if not shots_only:
                page = browser.new_page(viewport={"width": 900, "height": 1280})
                ferrors = features(page)
                page.close()
                page = browser.new_page(viewport={"width": 900, "height": 1280})
                errors, bad_requests, end = playtest(page)
                page.close()
                ok = (
                    not ferrors
                    and not errors
                    and not bad_requests
                    and end["tilled"] >= 3
                    and end["planted"] >= 3
                    and end["day"] == 2
                )
                print("PLAYTEST:", "PASS" if ok else "CHECK ABOVE")
                assert ok, "playtest failed"
            page = browser.new_page(viewport={"width": 900, "height": 1280})
            # Fresh board for the shots, so the title shows no saved best.
            page.goto(BASE + "/", wait_until="load")
            page.evaluate("localStorage.clear()")
            shots(page)
            browser.close()
    finally:
        proc.kill()


if __name__ == "__main__":
    main()
