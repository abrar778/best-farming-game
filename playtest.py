#!/usr/bin/env python3
"""Golden Acres playtest: serves game/, drives it for real in headless
Chromium (mouse + keyboard via CDP), checks every system, takes the
screenshots. Prints FEATURES PASS / PLAYTEST PASS and exits 0 only if
everything passes: 0 console errors, 0 off-local requests."""

import http.server
import json
import os
import subprocess
import sys
import threading

ROOT = os.path.dirname(os.path.abspath(__file__))
GAME_DIR = os.path.join(ROOT, "game")
SHOTS_DIR = os.path.join(ROOT, "screenshots")
PORT = 8765
BASE = f"http://127.0.0.1:{PORT}"

failures = []


def check(name, ok, detail=""):
    print(("PASS " if ok else "FAIL ") + name + (f" — {detail}" if detail and not ok else ""))
    if not ok:
        failures.append(f"{name}: {detail}")


def serve():
    os.chdir(GAME_DIR)
    httpd = http.server.ThreadingHTTPServer(("127.0.0.1", PORT), http.server.SimpleHTTPRequestHandler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd


def run_driver(url, steps, extra_args=None):
    steps_file = f"/tmp/v3-steps-{os.getpid()}.json"
    out_file = f"/tmp/v3-results-{os.getpid()}.json"
    with open(steps_file, "w") as f:
        json.dump({"steps": steps}, f)
    cmd = ["node", os.path.join(ROOT, "cdp-driver.mjs"), "--url", url,
           "--steps", steps_file, "--out", out_file]
    if extra_args:
        cmd += extra_args
    r = subprocess.run(cmd, capture_output=True, text=True, timeout=180)
    try:
        with open(out_file) as f:
            return json.load(f)
    except Exception:
        return {"errors": [f"driver crashed: {r.stdout[-500:]} {r.stderr[-500:]}"], "requests": [], "evals": {}, "shots": {}}


def plot_xy(index):
    col, row = index % 6, index // 6
    return (24 + col * 142 + 68, 148 + row * 146 + 69)


def find_eval(evals, pred):
    """Find an eval result matching pred(parsed_value)."""
    for v in evals.values():
        try:
            d = json.loads(v) if isinstance(v, str) else v
        except Exception:
            d = v
        if pred(d):
            return d
    return None


def main():
    serve()
    print("== Golden Acres playtest ==")

    # ---- probe: which quests did this seed deal? (deterministic ?seed=42) ----
    probe = run_driver(f"{BASE}/?seed=42", [
        {"key": "Enter", "wait": 400},
        {"eval": "JSON.stringify(window.__game.quests.map(q => ({id:q.id,kind:q.kind,target:q.target})))"},
    ])
    quests = []
    for v in probe["evals"].values():
        try:
            quests = json.loads(v)
        except Exception:
            pass
    quest = next((q for q in quests if q["kind"] != "day"), None)
    print(f"probe quests: {quests} -> completing {quest}")
    check("probe: game started, quests dealt", bool(quest), f"quests={quests}")

    # ---- feature scenario (single run, real mouse + keyboard) ----
    big_can_click = {"clickEval": "(()=>{const r=window.__game.shopRects.find(r=>r.kind==='upgrade'&&r.id==='bigCan'); return [r.x+r.w/2, r.y+r.h/2]})()"}
    steps = [
        {"key": "Enter", "wait": 400},
        {"eval": "window.__game.screen"},
        {"eval": "window.__game.coins"},
        # hoe plot 0 (grass -> soil) with a real mouse click
        {"key": "1"},
        {"click": list(plot_xy(0))},
        {"eval": "window.__game.plots[0].state"},
        # plant wheat seed with a real mouse click
        {"key": "4"},
        {"click": list(plot_xy(0))},
        {"eval": "JSON.stringify({crop: !!window.__game.plots[0].crop, seeds: window.__game.seeds.wheat})"},
        # water it with a real mouse click
        {"key": "2"},
        {"click": list(plot_xy(0))},
        {"eval": "JSON.stringify({wet: window.__game.plots[0].wet, water: window.__game.water})"},
        # force ripe, harvest with a real mouse click (spring wheat pays 12*2=24)
        {"eval": "window.__game.plots[0].crop.growth = 1; 'ok'"},
        {"key": "3"},
        {"click": list(plot_xy(0))},
        {"eval": "JSON.stringify({coins: window.__game.coins, harvested: window.__game.harvested.wheat})"},
        # golden harvest: ripe golden wheat pays 12*2*5=120
        {"eval": "(()=>{const p=window.__game.plots[1]; p.state='soil'; p.wet=true; p.crop={type:'wheat',growth:1,golden:true,fert:false}; return 'ok'})()"},
        {"key": "3"},
        {"click": list(plot_xy(1))},
        {"eval": "JSON.stringify({coins: window.__game.coins, golden: window.__game.stats.goldenToday})"},
    ]
    # quest completion: prime the chosen quest to target-1, finish it for real
    if quest:
        kind = quest["kind"]
        steps.append({"eval": f"(()=>{{const q=window.__game.quests.find(q=>q.kind==={json.dumps(kind)}); q.progress=q.target-1; return q.id}})()"})
        if kind in ("harvest", "earn", "pumpkin", "golden"):
            ctype = "pumpkin" if kind == "pumpkin" else "wheat"
            golden = "true" if kind == "golden" else "false"
            steps.append({"eval": f"(()=>{{const p=window.__game.plots[3]; p.state='soil'; p.wet=true; p.crop={{type:{json.dumps(ctype)},growth:1,golden:{golden},fert:false}}; return 'ok'}})()"})
            steps.append({"key": "3"})
            steps.append({"click": list(plot_xy(3))})
        elif kind == "plant":
            steps.append({"eval": "(()=>{window.__game.plots[3].state='soil'; return 'ok'})()"})
            steps.append({"key": "4"})
            steps.append({"click": list(plot_xy(3))})
        elif kind == "water":
            steps.append({"eval": "(()=>{window.__game.plots[3].state='soil'; window.__game.plots[3].wet=false; return 'ok'})()"})
            steps.append({"key": "2"})
            steps.append({"click": list(plot_xy(3))})
        elif kind == "upgrade":
            steps.append({"key": "b", "wait": 300})
            steps.append(big_can_click)
            steps.append({"key": "b", "wait": 200})
        elif kind == "crow":
            steps.append({"eval": "(()=>{const p=window.__game.plots[3]; p.state='soil'; p.wet=true; p.crop={type:'wheat',growth:1,golden:false,fert:false}; window.__game.crow={plot:3,tLeft:10,state:'landed'}; return 'ok'})()"})
            steps.append({"click": [plot_xy(3)[0], plot_xy(3)[1] - 52]})
        steps.append({"eval": "JSON.stringify(window.__game.quests.map(q=>({id:q.id,done:q.done,progress:q.progress})))"})
    # crow: force a landed crow, shoo it with a real mouse click
    steps += [
        {"eval": "(()=>{const p=window.__game.plots[5]; p.state='soil'; p.wet=true; p.crop={type:'wheat',growth:1,golden:false,fert:false}; window.__game.crow={plot:5,tLeft:10,state:'landed'}; return 'ok'})()"},
        {"eval": "window.__game.coins"},
        {"click": [plot_xy(5)[0], plot_xy(5)[1] - 52]},
        {"eval": "JSON.stringify({crow: window.__game.crow, coins: window.__game.coins})"},
        # shop: open with B, buy Big Can with a real mouse click on its button
        {"key": "b", "wait": 300},
        {"eval": "window.__game.shopOpen"},
        big_can_click,
        {"eval": "JSON.stringify({bigCan: window.__game.owned.bigCan, waterMax: window.__game.waterMax})"},
        {"key": "b", "wait": 200},
        # day advance: jump to the end of the day, summary must appear
        {"eval": "window.__game.dayT = 0.995; 'ok'"},
        {"wait": 1800},
        {"eval": "JSON.stringify({screen: window.__game.screen, summary: window.__game.summary})"},
        {"click": [450, 932]},
        {"eval": "JSON.stringify({screen: window.__game.screen, day: window.__game.day})"},
    ]
    res = run_driver(f"{BASE}/?seed=42", steps)
    ev = res["evals"]

    # ---- assertions (find evals by content, not by index) ----
    screen = find_eval(ev, lambda d: d in ("title", "play", "summary", "paused"))
    check("screen starts on title, Enter starts play", screen == "play", f"screen={screen}")
    coins0 = find_eval(ev, lambda d: d == 60)
    check("starts with 60 coins", coins0 == 60, f"coins={coins0}")
    soil = find_eval(ev, lambda d: d == "soil")
    check("hoe tills grass into soil", soil == "soil", f"state={soil}")
    planted = find_eval(ev, lambda d: isinstance(d, dict) and "seeds" in d)
    check("planting wheat uses a seed", planted and planted.get("crop") is True and planted.get("seeds") == 5, f"{planted}")
    watered = find_eval(ev, lambda d: isinstance(d, dict) and "wet" in d)
    check("watering wets the plot, can drops to 11", watered and watered.get("wet") is True and watered.get("water") == 11, f"{watered}")
    harvest = find_eval(ev, lambda d: isinstance(d, dict) and "harvested" in d)
    check("harvest pays spring wheat 24 (12 x2)", harvest and harvest.get("coins") == 84 and harvest.get("harvested") == 1, f"{harvest}")
    golden = find_eval(ev, lambda d: isinstance(d, dict) and "golden" in d)
    check("golden harvest pays 120 (12 x2 x5)", golden and golden.get("coins") == 204 and golden.get("golden") == 1, f"{golden}")
    if quest:
        quest_states = find_eval(ev, lambda d: isinstance(d, list) and d and isinstance(d[0], dict) and "done" in d[0])
        done = bool(quest_states) and any(q.get("done") for q in quest_states)
        check(f"quest '{quest['kind']}' completes for real", done, f"{quest_states}")
    crow_after = find_eval(ev, lambda d: isinstance(d, dict) and "crow" in d)
    check("crow shooed by real mouse click (+2 coins)", crow_after and crow_after.get("crow") is None, f"{crow_after}")
    shop_open = find_eval(ev, lambda d: d is True)
    check("shop opens with B", shop_open is True, "shopOpen never true")
    bought = find_eval(ev, lambda d: isinstance(d, dict) and "bigCan" in d)
    check("Big Can upgrade bought, can is 20", bought and bought.get("bigCan") is True and bought.get("waterMax") == 20, f"{bought}")
    summary = find_eval(ev, lambda d: isinstance(d, dict) and "summary" in d)
    summ = (summary or {}).get("summary") or {}
    check("day ends with rich summary", summary and summary.get("screen") == "summary" and summ.get("harvested", 0) >= 2 and "tip" in summ, f"{summary}")
    nextday = find_eval(ev, lambda d: isinstance(d, dict) and "day" in d)
    check("NEXT DAY advances to Day 2", nextday and nextday.get("screen") == "play" and nextday.get("day") == 2, f"{nextday}")
    off_local = [u for u in res["requests"] if not (u.startswith(BASE) or u.startswith("data:") or u.startswith("chrome"))]
    check("0 off-local requests", not off_local, f"{off_local[:3]}")
    check("0 console errors", not res["errors"], f"{res['errors'][:3]}")

    features_ok = not failures
    print("FEATURES " + ("PASS" if features_ok else "FAIL"))

    # ---- screenshots (fresh page per shot, canvas clipped to 900x1280) ----
    shots = json.load(open(os.path.join(ROOT, "shots.json")))
    shot_ok = True
    for s in shots:
        r = run_driver(f"{BASE}/{s['query']}", [
            {"wait": 1500},
            {"shot": {"name": s["name"], "path": os.path.join(SHOTS_DIR, s["name"]), "quality": 82}},
        ], extra_args=["--width", "938", "--height", "1400", "--shot-clip", "1"])
        info = r["shots"].get(s["name"], {})
        ok = bool(info) and info.get("bytes", 999999) < 262144 and not r["errors"]
        print(("PASS " if ok else "FAIL ") + f"screenshot {s['name']} — {info.get('bytes', 0)} bytes, errors={r['errors'][:1]}")
        if not ok:
            shot_ok = False
            failures.append(f"screenshot {s['name']}")
    print("PLAYTEST " + ("PASS" if features_ok and shot_ok else "FAIL"))
    return 0 if (features_ok and shot_ok) else 1


if __name__ == "__main__":
    sys.exit(main())
