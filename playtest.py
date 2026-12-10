#!/usr/bin/env python3
"""Golden Acres 3D — playtest (fresh, written for v5).
Serves game/ over HTTP, drives headless Chromium via cdp-driver.mjs and
checks every mechanic with real mouse/keyboard input where it matters.
Prints FEATURES PASS / PLAYTEST PASS, exits non-zero on any failure.
"""
import json
import os
import subprocess
import sys
import time

ROOT = os.path.dirname(os.path.abspath(__file__))
GAME_DIR = os.path.join(ROOT, 'game')
SHOT_DIR = os.path.join(ROOT, 'screenshots')
PORT_HTTP = 8765
PORT_CDP = 9333
CHROME = os.path.expanduser('~/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome')

failures = []


def check(name, cond, detail=''):
    print(('  ok  ' if cond else ' FAIL ') + name + ((' — ' + str(detail)) if detail and not cond else ''))
    if not cond:
        failures.append(name + ' ' + str(detail))


class Driver:
    def __init__(self):
        self.p = subprocess.Popen(
            ['node', os.path.join(ROOT, 'cdp-driver.mjs'), '--port', str(PORT_CDP),
             '--width', '900', '--height', '1280'],
            stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True, bufsize=1)

    def cmd(self, obj, timeout=30):
        self.p.stdin.write(json.dumps(obj) + '\n')
        self.p.stdin.flush()
        line = self.p.stdout.readline()
        if not line:
            raise RuntimeError('driver died on ' + json.dumps(obj))
        return json.loads(line)

    def ev(self, expr):
        r = self.cmd({'cmd': 'eval', 'expr': expr})
        if not r.get('ok'):
            raise RuntimeError('eval failed: ' + r.get('error', '?') + ' :: ' + expr[:120])
        return r.get('value')

    def click(self, x, y):
        r = self.cmd({'cmd': 'click', 'x': x, 'y': y})
        assert r.get('ok'), r

    def key(self, k):
        r = self.cmd({'cmd': 'key', 'key': k})
        assert r.get('ok'), r

    def shot(self, path):
        r = self.cmd({'cmd': 'shot', 'file': path})
        assert r.get('ok'), r
        return r.get('bytes')

    def wait(self, ms):
        self.cmd({'cmd': 'wait', 'ms': ms})

    def errors(self):
        return self.cmd({'cmd': 'errors'})

    def quit(self):
        try:
            self.cmd({'cmd': 'quit'})
        except Exception:
            pass
        self.p.terminate()


def wait_for(d, expr, timeout=20):
    t0 = time.time()
    while time.time() - t0 < timeout:
        try:
            if d.ev(expr):
                return True
        except Exception:
            pass
        time.sleep(0.4)
    return False


def wait_cond(d, expr, timeout=25):
    """Poll until an eval expression is truthy (farmer walks are slow under SwiftShader)."""
    return wait_for(d, expr, timeout)


def main():
    os.makedirs(SHOT_DIR, exist_ok=True)
    server = subprocess.Popen(
        [sys.executable, '-m', 'http.server', str(PORT_HTTP), '--bind', '127.0.0.1'],
        cwd=GAME_DIR, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    chrome = subprocess.Popen(
        [CHROME, '--headless=new', '--no-sandbox', '--disable-dev-shm-usage',
         '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
         '--remote-debugging-port=%d' % PORT_CDP, '--window-size=900,1280', 'about:blank'],
        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    d = Driver()
    try:
        d.cmd({'cmd': 'navigate', 'url': 'http://127.0.0.1:%d/index.html?seed=7' % PORT_HTTP})
        ok = wait_for(d, "window.GAME && window.THREE && window.GAME.version === '3d-v5'")
        check('game boots (THREE + GAME present)', ok)
        if not ok:
            raise SystemExit(1)
        d.wait(1500)
        check('WebGL canvas renders (non-blank)', d.ev('window.GA_RENDER.canvasNonBlank()'))
        check('title screen shown', d.ev("!document.getElementById('titleScreen').classList.contains('hidden')"))

        # ---- windmill + fish animate -------------------------------------
        w1 = d.ev('window.GA_RENDER.debugState().windmill')
        f1 = d.ev('JSON.stringify(window.GA_RENDER.debugState().fish)')
        d.wait(1300)
        w2 = d.ev('window.GA_RENDER.debugState().windmill')
        f2 = d.ev('JSON.stringify(window.GA_RENDER.debugState().fish)')
        check('windmill blades rotate', w2 != w1, (w1, w2))
        check('fish swim (positions change)', f2 != f1, (f1, f2))
        check('pond + saung exist in 3D', d.ev('window.GA_RENDER.debugState().pond && window.GA_RENDER.debugState().saung'))

        # ---- start + real-click tool chain --------------------------------
        d.ev('window.GAME.start()')
        d.wait(600)
        check('game started, quests dealt', d.ev('window.GAME.getState().started && window.GAME.getState().quests.length === 3'))

        def plot_pos(r, c):
            return d.ev('window.GA_RENDER.plotScreenPos(%d, %d)' % (r, c))

        # hoe plot (0,0) with a REAL mouse click (farmer walks over)
        d.key('1')
        p = plot_pos(0, 0)
        d.click(p['x'], p['y'])
        check('hoe tills via real click', wait_cond(d, 'window.GAME.plots[0][0].tilled'))
        # plant wheat via real click
        d.key('4')
        p = plot_pos(0, 0)
        d.click(p['x'], p['y'])
        check('plant wheat via real click', wait_cond(d, "window.GAME.plots[0][0].crop === 'wheat'"), d.ev('window.GAME.getState().seeds'))
        check('seed count drops', d.ev('window.GAME.state.seeds.wheat') == 5)
        # water via real click
        d.key('2')
        p = plot_pos(0, 0)
        d.click(p['x'], p['y'])
        check('water wets plot via real click', wait_cond(d, 'window.GAME.plots[0][0].watered'))
        check('can drains by 1', d.ev('window.GAME.state.water') == 11)
        # harvest ripe wheat via real click (spring wheat 12x2 + windmill 2 = 26)
        d.ev("window.GAME.plots[0][0].growth = 1; window.GAME.plots[0][0].stage = 3; window.GA_RENDER.updatePlot(0, 0, window.GAME.plots[0][0])")
        coins0 = d.ev('window.GAME.state.coins')
        d.key('3')
        p = plot_pos(0, 0)
        d.click(p['x'], p['y'])
        check('harvest clears plot via real click', wait_cond(d, "window.GAME.plots[0][0].crop === null"))
        coins1 = d.ev('window.GAME.state.coins')
        check('harvest pays spring wheat 24 + windmill 2 = 26', coins1 - coins0 == 26, (coins0, coins1))
        # golden harvest 5x: 12x2x5 + 2 = 122
        d.ev("window.GAME.applyTool(0, 1, 'hoe'); window.GAME.applyTool(0, 1, 'wheat'); window.GAME.plots[0][1].golden = true; window.GAME.plots[0][1].growth = 1; window.GAME.plots[0][1].stage = 3; window.GA_RENDER.updatePlot(0, 1, window.GAME.plots[0][1])")
        coins0 = d.ev('window.GAME.state.coins')
        d.ev("window.GAME.applyTool(0, 1, 'harvest')")
        coins1 = d.ev('window.GAME.state.coins')
        check('golden harvest pays 5x (122)', coins1 - coins0 == 122, (coins0, coins1))
        check('golden counted in stats', d.ev('window.GAME.state.stats.golden') == 1)

        # ---- a quest completes for real -----------------------------------
        st = d.ev('window.GAME.getState()')
        live = [q['text'] for q in st['quests']]
        print('  live quests:', live)
        # drive harvests until some quest completes (harvest/plant/water/till/earn)
        q0 = d.ev('window.GAME.state.stats.quests')
        for i, (r, c) in enumerate([(0, 2), (0, 3), (0, 4), (0, 5), (1, 0), (1, 1), (1, 2), (1, 3)]):
            d.ev("window.GAME.applyTool(%d, %d, 'hoe'); window.GAME.applyTool(%d, %d, 'wheat'); window.GAME.plots[%d][%d].growth = 1; window.GAME.applyTool(%d, %d, 'harvest')" % (r, c, r, c, r, c, r, c))
            if d.ev('window.GAME.state.stats.quests') > q0:
                break
        check('a quest completes for real', d.ev('window.GAME.state.stats.quests') > q0,
              d.ev('window.GAME.getState()'))

        # ---- crow shooed by a REAL mouse click ------------------------------
        d.ev("window.GAME.applyTool(2, 0, 'hoe'); window.GAME.applyTool(2, 0, 'tomato'); window.GAME.plots[2][0].growth = 0.8; window.GAME.spawnCrow()")
        d.wait(600)
        crow = d.ev('window.GA_RENDER.crowScreenPos()')
        check('crow spawned with screen pos', bool(crow and crow.get('x')), crow)
        crows0 = d.ev('window.GAME.state.stats.crows')
        if crow:
            d.click(crow['x'], crow['y'])
        check('crow shooed by real mouse click', wait_cond(d, 'window.GAME.state.stats.crows == %d' % (crows0 + 1), 10))

        # ---- fishing by a REAL mouse click -----------------------------------
        pond = d.ev('window.GA_RENDER.pondScreenPos()')
        fish0 = d.ev('window.GAME.state.stats.fish')
        coins0 = d.ev('window.GAME.state.coins')
        d.click(pond['x'], pond['y'])
        d.wait(2500)
        check('fishing catches a fish (+8 coins)', d.ev('window.GAME.state.stats.fish') == fish0 + 1 and d.ev('window.GAME.state.coins') == coins0 + 8,
              d.ev('window.GAME.getState()'))

        # ---- saung rest by a REAL mouse click --------------------------------
        d.ev('window.GAME.state.water = 3')
        saung = d.ev('window.GA_RENDER.saungScreenPos()')
        d.click(saung['x'], saung['y'])
        check('saung rest refills can', wait_cond(d, 'window.GAME.state.water == window.GAME.state.canCap', 30),
              d.ev('window.GAME.getState()'))

        # ---- upgrade purchase --------------------------------------------------
        ok = d.ev("window.GAME.buyUpgrade('bigCan')")
        check('Big Watering Can bought (cap 20)', ok and d.ev('window.GAME.state.canCap') == 20)

        # ---- day end + NEXT DAY -------------------------------------------------
        d.ev('window.GAME.state.dayTimer = 0.4')
        d.wait(1500)
        check('day-end summary shows', d.ev("document.getElementById('summaryModal').classList.contains('show')"))
        check('summary lists stats', d.ev("document.getElementById('summaryBody').textContent.includes('Crops harvested')"))
        rect = d.ev("JSON.stringify(document.getElementById('nextDayBtn').getBoundingClientRect())")
        rect = json.loads(rect)
        d.click(rect['x'] + rect['width'] / 2, rect['y'] + rect['height'] / 2)
        d.wait(800)
        check('NEXT DAY advances to Day 2', d.ev('window.GAME.state.day') == 2)

        # ---- console errors + off-local requests --------------------------------
        errs = d.errors()
        console_errs = [m for m in errs.get('console', []) if m.startswith('exception') or m.startswith('error')]
        check('0 console errors', len(console_errs) == 0, console_errs[:3])
        res = d.ev("JSON.stringify(performance.getEntriesByType('resource').map(function(e){return e.name}))")
        names = json.loads(res)
        off = [n for n in names if not n.startswith('http://127.0.0.1:%d' % PORT_HTTP)]
        check('0 off-local requests', len(off) == 0, off[:3])

        print('FEATURES ' + ('PASS' if not failures else 'FAIL'))

        # ---- screenshots ---------------------------------------------------------
        shots = [
            ('1-farm.jpg', '?shot=farm&seed=7'),
            ('2-crow.jpg', '?shot=crow&seed=7'),
            ('3-shop.jpg', '?shot=shop&seed=7'),
            ('4-summary.jpg', '?shot=summary&seed=7'),
        ]
        for name, q in shots:
            d.cmd({'cmd': 'navigate', 'url': 'http://127.0.0.1:%d/index.html%s' % (PORT_HTTP, q)})
            wait_for(d, "window.GAME && window.GA_RENDER.canvasNonBlank()", 15)
            d.wait(3500)
            path = os.path.join(SHOT_DIR, name)
            n = d.shot(path)
            check('screenshot %s < 256 KiB' % name, n < 262144, n)
            print('  shot %s: %d bytes' % (name, n))

        print('PLAYTEST ' + ('PASS' if not failures else 'FAIL'))
        return 0 if not failures else 1
    finally:
        d.quit()
        chrome.terminate()
        server.terminate()


if __name__ == '__main__':
    sys.exit(main())
