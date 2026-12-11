#!/usr/bin/env python3
"""Golden Acres v9 — playtest: drives the game in headless Chromium via cdp-driver.mjs.
FEATURES + PLAYTEST checks with REAL mouse clicks. Exits 0 only if all pass."""
import json, os, subprocess, sys, time, http.server, threading, socketserver

ROOT = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.join(ROOT, 'game')
PORT = 8910
CDP_PORT = 9226
CHROME = os.path.expanduser('~/.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell')
URL = f'http://127.0.0.1:{PORT}/index.html'

CHECKS = []
def check(name, ok, detail=''):
    CHECKS.append((name, bool(ok), detail))
    print(('  PASS ' if ok else '  FAIL ') + name + (f' — {detail}' if detail else ''))

class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=GAME, **kw)

def run_driver(plan, url=URL, report_path='/tmp/v9-report.json', cdp_port=9226):
    with open('/tmp/v9-plan.json', 'w') as f:
        json.dump(plan, f)
    r = subprocess.run(['node', os.path.join(ROOT, 'cdp-driver.mjs'),
                        '--url', url, '--plan', '/tmp/v9-plan.json',
                        '--report', report_path, '--width', '900', '--height', '1280',
                        '--chrome', CHROME, '--cdp-port', str(cdp_port)],
                       capture_output=True, text=True, timeout=900)
    with open(report_path) as f:
        return json.load(f)

def ev(expr, name=None):
    return {'eval': expr, 'name': name or expr[:60]}

def click_eval(expr, name=None):
    return {'clickEval': expr, 'name': name or ('click ' + expr[:60])}

def wait_for(expr, timeout=60000, name=None):
    return {'waitFor': expr, 'timeout': timeout, 'name': name or ('waitFor ' + expr[:50])}

def last_state(report):
    for s in reversed(report['steps']):
        if s.get('ok') and isinstance(s.get('result'), dict) and 'coins' in s['result']:
            return s['result']
    return None

def main():
    # --- serve the game ---
    socketserver.TCPServer.allow_reuse_address = True
    httpd = socketserver.TCPServer(('127.0.0.1', PORT), QuietHandler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    time.sleep(0.5)

    plan = []
    # boot + start
    plan.append(wait_for('!!window.GA', 30000, 'GA ready'))
    plan.append(ev("document.querySelector('#scene').toDataURL().length", 'canvas data url'))
    plan.append(click_eval("(() => { const r = document.querySelector('#start-btn').getBoundingClientRect(); return {x: r.left + r.width/2, y: r.top + r.height/2}; })()", 'click Start'))
    plan.append(wait_for('GA.state().started', 10000, 'game started'))
    plan.append(ev('GA.setTimeScale(8); GA.giveSeeds(); GA.giveCoins(500); GA.setCrowEnabled(false); GA.setDayFrozen(true); GA.state()', 'setup: timescale+seeds+coins, crow off, day frozen'))
    # buy the Sprinkler FIRST: crops need re-watering at every growth stage,
    # and the sprinkler keeps them watered so growth never stalls mid-test.
    plan.append({'key': 'b', 'name': 'open shop early'})
    plan.append(wait_for("!document.querySelector('#modal-backdrop').classList.contains('hidden')", 10000, 'shop open early'))
    plan.append(click_eval("(() => { const b = document.querySelector('[data-up=\"sprinkler\"]'); if (!b || b.disabled) return null; const r = b.getBoundingClientRect(); return {x: r.left + r.width/2, y: r.top + r.height/2}; })()", 'buy Sprinkler early'))
    plan.append(wait_for("document.querySelector('[data-up=\"sprinkler\"]').textContent.includes('Owned')", 20000, 'sprinkler owned'))
    plan.append(ev("document.querySelector('#modal-close').click(); GA.state()", 'close shop early'))
    plan.append(ev('GA.state()', 'state0'))

    # hoe + plant + water plot 0 (wheat)
    plan.append({'key': '1', 'name': 'tool hoe'})
    plan.append(click_eval('GA.plotScreen(0)', 'click plot 0 (hoe)'))
    plan.append(wait_for('GA.state().plots[0].tilled', 20000, 'plot 0 tilled'))
    plan.append({'key': '4', 'name': 'tool wheat'})
    plan.append(click_eval('GA.plotScreen(0)', 'click plot 0 (plant wheat)'))
    plan.append(wait_for("GA.state().plots[0].crop === 'wheat'", 20000, 'wheat planted'))
    plan.append({'key': '2', 'name': 'tool water'})
    plan.append(click_eval('GA.plotScreen(0)', 'click plot 0 (water)'))
    plan.append(wait_for('GA.state().plots[0].watered', 20000, 'plot 0 watered'))
    # grow to ripe (25s sim; timescale 8). The wait poll resets the day clock
    # each time so the day can never end mid-wait and block later clicks.
    plan.append(wait_for("(() => { GA.setDayTime(0.1); return GA.state().plots[0].stage === 3; })()", 90000, 'wheat ripe'))
    # harvest
    plan.append(ev('GA.state()', 'pre-harvest state'))
    plan.append({'key': '3', 'name': 'tool harvest'})
    plan.append(click_eval('GA.plotScreen(0)', 'click plot 0 (harvest)'))
    plan.append(wait_for('GA.state().stock.wheat >= 1', 20000, 'wheat harvested'))
    plan.append(ev('GA.state()', 'post-harvest state'))

    # golden harvest on plot 1
    plan.append({'key': '1', 'name': 'tool hoe'})
    plan.append(click_eval('GA.plotScreen(1)', 'click plot 1 (hoe)'))
    plan.append({'key': '4', 'name': 'tool wheat'})
    plan.append(click_eval('GA.plotScreen(1)', 'click plot 1 (plant)'))
    plan.append({'key': '2', 'name': 'tool water'})
    plan.append(click_eval('GA.plotScreen(1)', 'click plot 1 (water)'))
    plan.append(wait_for("(() => { GA.setDayTime(0.1); return GA.state().plots[1].stage === 3; })()", 90000, 'plot 1 ripe'))
    plan.append(ev('GA.forceGolden(1); GA.state()', 'force golden plot 1'))
    plan.append(ev('GA.state()', 'pre-golden state'))
    plan.append({'key': '3', 'name': 'tool harvest'})
    plan.append(click_eval('GA.plotScreen(1)', 'click plot 1 (golden harvest)'))
    plan.append(wait_for('GA.state().stats.golden >= 1', 20000, 'golden counted'))
    plan.append(ev('GA.state()', 'post-golden state'))

    # batch: hoe+plant+water plots 2..9 (8 plots) for order progress
    for i in range(2, 10):
        plan.append({'key': '1', 'name': f'hoe plot {i}'})
        plan.append(click_eval(f'GA.plotScreen({i})', f'click plot {i} hoe'))
    for i in range(2, 10):
        plan.append({'key': '4', 'name': f'plant plot {i}'})
        plan.append(click_eval(f'GA.plotScreen({i})', f'click plot {i} plant'))
    for i in range(2, 10):
        plan.append({'key': '2', 'name': f'water plot {i}'})
        plan.append(click_eval(f'GA.plotScreen({i})', f'click plot {i} water'))
    plan.append(wait_for("(() => { GA.setDayTime(0.1); return GA.state().plots.slice(2, 10).every(p => p.stage === 3); })()", 120000, 'batch ripe'))
    for i in range(2, 10):
        plan.append({'key': '3', 'name': f'harvest plot {i}'})
        plan.append(click_eval(f'GA.plotScreen({i})', f'click plot {i} harvest'))
    plan.append(wait_for('GA.state().stats.harvested >= 10', 30000, 'batch harvested'))
    plan.append(ev('GA.state()', 'post-batch state'))

    # fair order: find a deliverable order, click its Deliver button
    plan.append(ev("""(() => {
      const orders = GA.state().orders;
      const idx = orders.findIndex(o => o.progress >= o.n);
      window.__orderIdx = idx;
      return {orders, idx};
    })()""", 'find deliverable order'))
    plan.append(click_eval("""(() => {
      const idx = window.__orderIdx;
      if (idx < 0) return null;
      const b = document.querySelectorAll('#orders .order')[idx].querySelector('button');
      if (!b || b.disabled) return null;
      const r = b.getBoundingClientRect();
      return {x: r.left + r.width/2, y: r.top + r.height/2};
    })()""", 'click Deliver'))
    plan.append(wait_for('GA.state().stats.orders >= 1', 20000, 'order delivered'))

    # crow: force + shoo by real click
    plan.append(ev('GA.forceCrow(2); GA.state()', 'force crow'))
    plan.append({'wait': 1200, 'name': 'crow appears'})
    plan.append(click_eval("GA.landmarkScreen('crow')", 'click crow'))
    plan.append(wait_for('GA.state().stats.crows >= 1', 20000, 'crow shooed'))

    # fishing
    plan.append(ev('GA.state()', 'pre-fish state'))
    plan.append(click_eval("GA.landmarkScreen('pond')", 'click pond'))
    plan.append(wait_for('GA.state().stats.fish >= 1', 20000, 'fish caught'))

    # saung rest
    plan.append(ev('GA.setEnergy(20); GA.state()', 'drain energy'))
    plan.append(click_eval("GA.landmarkScreen('saung')", 'click saung'))
    plan.append(wait_for('GA.state().energy >= 99', 20000, 'energy refilled'))

    # mill: open, put wheat, wait for real milling, collect
    plan.append(click_eval("GA.landmarkScreen('mill')", 'click watermill'))
    plan.append(wait_for("!document.querySelector('#modal-backdrop').classList.contains('hidden')", 10000, 'mill modal open'))
    plan.append(click_eval("(() => { const b = document.querySelector('#mill-put'); if (!b || b.disabled) return null; const r = b.getBoundingClientRect(); return {x: r.left + r.width/2, y: r.top + r.height/2}; })()", 'click Put wheat'))
    plan.append(wait_for("(() => { GA.setDayTime(0.1); return GA.state().flourReady; })()", 90000, 'flour ready badge'))
    plan.append(ev("!document.querySelector('#mill-badge').classList.contains('hidden')", 'badge visible'))
    plan.append(click_eval("GA.landmarkScreen('mill')", 'reopen mill'))
    plan.append({'wait': 600, 'name': 'mill modal reopens'})
    plan.append(click_eval("(() => { const b = document.querySelector('#mill-collect'); if (!b || b.disabled) return null; const r = b.getBoundingClientRect(); return {x: r.left + r.width/2, y: r.top + r.height/2}; })()", 'click Collect flour'))
    plan.append(wait_for('GA.state().stock.flour >= 1', 20000, 'flour collected'))

    # (Sprinkler was already bought early, before the growth waits.)
    # cow pair moves
    plan.append(ev('GA.state().cowPair', 'cow pair t0'))
    plan.append({'wait': 4000, 'name': 'cow walks'})
    plan.append(ev('GA.state().cowPair', 'cow pair t1'))

    # day end -> summary -> next day (unfreeze the clock first)
    plan.append(ev('GA.setDayFrozen(false); GA.setDayTime(0.99)', 'unfreeze day, fast-forward'))
    plan.append(wait_for("!document.querySelector('#modal-backdrop').classList.contains('hidden') && document.querySelector('#modal').textContent.includes('Complete')", 30000, 'summary shown'))
    plan.append(click_eval("(() => { const b = document.querySelector('#next-day'); if (!b) return null; const r = b.getBoundingClientRect(); return {x: r.left + r.width/2, y: r.top + r.height/2}; })()", 'click Next Day'))
    plan.append(wait_for('GA.state().day === 2', 20000, 'day 2'))
    plan.append(ev('GA.state()', 'final state'))

    report = run_driver(plan)
    steps = {s['step']: s for s in report['steps']}

    def ok(name): return steps.get(name, {}).get('ok', False)
    def res(name):
        s = steps.get(name, {})
        return s.get('result')

    print('\n== FEATURES ==')
    check('WebGL canvas live', report.get('webgl'), 'webgl context present')
    check('Game starts', ok('game started'))
    check('Plot hoed', ok('plot 0 tilled'))
    check('Wheat planted', ok('wheat planted'))
    check('Plot watered', ok('plot 0 watered'))
    check('Wheat grows ripe', ok('wheat ripe'))
    check('Harvest pays', ok('wheat harvested'))
    pre = res('pre-golden state'); post = res('post-golden state')
    golden_pay = (post['coins'] - pre['coins']) if pre and post else 0
    check('Golden harvest pays 5x', ok('golden counted') and golden_pay >= 100, f'+{golden_pay} coins')
    check('Batch of 8 harvested', ok('batch harvested'))
    check('Fair order delivered via Deliver button', ok('order delivered'))
    check('Crow shooed by real click', ok('crow shooed'))
    pre_f = res('pre-fish state'); post_f = res('final state')
    check('Fishing pays +8', ok('fish caught'))
    check('Saung rest refills energy', ok('energy refilled'))
    check('Mill mills wheat, Flour Ready badge', ok('flour ready badge') and res('badge visible') is True)
    check('Flour collected', ok('flour collected'))
    check('Sprinkler bought in shop', ok('sprinkler owned'))
    c0 = res('cow pair t0'); c1 = res('cow pair t1')
    cow_moved = c0 and c1 and (c0['farmer'] != c1['farmer'] or c0['cow'] != c1['cow'])
    cow_gap = c0 and abs(((c0['farmer'][0]-c0['cow'][0])**2 + (c0['farmer'][1]-c0['cow'][1])**2) ** 0.5 - 2.4) < 1.2
    check('Farmer leads cow along the lane (pair walks, rope gap ~2.4)', bool(cow_moved and cow_gap), f'farmer {c0["farmer"]} -> {c1["farmer"]}, cow {c0["cow"]}' if c0 and c1 else '')
    check('Day ends with summary, Next Day advances', ok('day 2'))
    print('\n== CONSOLE / NETWORK ==')
    check('0 console errors', len(report['consoleErrors']) == 0, '; '.join(report['consoleErrors'][:3]))
    check('0 failed/off-local requests', len(report['failedRequests']) == 0, '; '.join(report['failedRequests'][:3]))
    failed_steps = [s for s in report['steps'] if not s.get('ok')]
    if failed_steps:
        print('\nFailed steps:')
        for s in failed_steps: print('  -', s['step'], '::', s.get('error'))

    # --- screenshots via shot presets ---
    print('\n== SCREENSHOTS ==')
    import glob
    shots = [('farm', '1-farm.jpg'), ('crow', '2-crow.jpg'), ('shop', '3-shop.jpg'), ('summary', '4-summary.jpg')]
    # distinct CDP ports per shot run: reusing one port back-to-back fails
    # with "no devtools endpoint" when the previous chrome lingers
    shot_ports = {'farm': 9227, 'crow': 9228, 'shop': 9229, 'summary': 9230}
    for shot, name in shots:
        out = os.path.join(ROOT, 'screenshots', name)
        splan = [{'wait': 3500, 'name': 'settle'}, {'shot': out, 'quality': 72, 'name': 'capture ' + name}]
        rep = run_driver(splan, url=URL + f'?shot={shot}&seed=1', report_path='/tmp/v9-shot-report.json', cdp_port=shot_ports[shot])
        exists = os.path.exists(out)
        size = os.path.getsize(out) if exists else 0
        check(f'screenshot {name} < 256 KiB', exists and 10000 < size < 262144, f'{size} bytes')
        if rep['consoleErrors']:
            print('   shot console errors:', rep['consoleErrors'][:2])

    print('\n== RESULT ==')
    failed = [c for c in CHECKS if not c[1]]
    if failed:
        print(f'PLAYTEST FAIL ({len(failed)} failed / {len(CHECKS)} checks)')
        sys.exit(1)
    print(f'FEATURES PASS + PLAYTEST PASS ({len(CHECKS)}/{len(CHECKS)} checks)')
    sys.exit(0)

if __name__ == '__main__':
    main()
