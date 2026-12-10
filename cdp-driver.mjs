// Golden Acres 3D — CDP playtest driver (fresh for v6).
// Drives Playwright's cached Chromium over CDP with Node's built-in WebSocket:
// real mouse clicks, console/network capture, 4 screenshots. No dependencies.
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(fileURLToPath(import.meta.url));
const CHROME = process.env.CHROME || (process.env.HOME + '/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome');
const PORT = 9222;
const BASE = 'http://127.0.0.1:8907';
const VW = 900, VH = 1280;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const errors = [];
const failedReqs = [];
let fail = null;
function check(cond, name) {
  console.log((cond ? '  ok  ' : ' FAIL ') + name);
  if (!cond && !fail) fail = name;
  return cond;
}
async function poll(fn, timeoutMs, label) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    try { if (await fn()) return true; } catch { /* retry */ }
    await sleep(250);
  }
  check(false, label + ' (timeout)');
  return false;
}

const chrome = spawn(CHROME, [
  '--headless=new', '--no-sandbox', '--disable-dev-shm-usage',
  '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
  '--window-size=' + VW + ',' + VH,
  '--remote-debugging-port=' + PORT, '--remote-debugging-address=127.0.0.1',
  'about:blank',
], { stdio: 'ignore' });

async function getWsUrl() {
  for (let i = 0; i < 40; i++) {
    try {
      const res = await fetch('http://127.0.0.1:' + PORT + '/json/list');
      const list = await res.json();
      const page = list.find((t) => t.type === 'page');
      if (page) return page.webSocketDebuggerUrl;
    } catch { /* not up yet */ }
    await sleep(250);
  }
  throw new Error('chromium devtools did not come up');
}

const ws = new WebSocket(await getWsUrl());
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let mid = 0;
const pending = new Map();
const events = [];
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
  else if (m.method) events.push(m);
};
function send(method, params) {
  return new Promise((resolve) => {
    const id = ++mid;
    pending.set(id, resolve);
    ws.send(JSON.stringify({ id, method, params: params || {} }));
  });
}
async function ev(expr) {
  const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  if (r.result && r.result.exceptionDetails) throw new Error('eval failed: ' + JSON.stringify(r.result.exceptionDetails).slice(0, 300));
  return r.result && r.result.result ? r.result.result.value : undefined;
}
async function click(x, y) {
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
}
async function nav(url) {
  await send('Page.navigate', { url });
  await sleep(2500);
}
async function resetDay() { await ev('GA.state.dayT = 0.05'); }
async function shot(name) {
  const r = await send('Page.captureScreenshot', { format: 'jpeg', quality: 80 });
  const buf = Buffer.from(r.result.data, 'base64');
  writeFileSync(join(ROOT, 'screenshots', name), buf);
  console.log('  shot ' + name + ' ' + buf.length + ' bytes');
  return buf.length;
}

await send('Runtime.enable');
await send('Page.enable');
await send('Network.enable');
await send('Emulation.setDeviceMetricsOverride', { width: VW, height: VH, deviceScaleFactor: 1, mobile: false });

console.log('FEATURES');
// --- load + WebGL ---
await nav(BASE + '/game/index.html?seed=7&auto=1');
check(await ev(`!!window.GA && !!document.querySelector('#scene')`), 'game boots, GA hook present');
check(await ev(`!!document.querySelector('#scene').getContext('webgl') || !!document.querySelector('#scene').getContext('webgl2')`), 'webgl context created');
check(await ev(`GA.state.started === true`), 'auto-start works (title dismissed)');
check(await ev(`GA.state.quests.length === 3`), '3 quests seeded');
await sleep(1500);
check(await ev(`GA.R.scene.children.length > 40`), 'scene populated (farm, pond, mill, saung, trees)');

// --- hoe / plant / water / growth (real clicks on center plots) ---
const p9 = await ev('GA.plotScreenPos(9)');
await ev(`GA.state.tool='hoe'`);
await click(p9.x, p9.y);
await poll(() => ev('GA.state.plots[9].tilled === true'), 8000, 'hoe tills plot 9 (farmer walks over)');
await ev(`GA.state.tool='wheat'`);
await click(p9.x, p9.y);
await poll(() => ev(`GA.state.plots[9].crop === 'wheat'`), 8000, 'plant wheat uses a seed');
check(await ev('GA.state.seeds.wheat === 5'), 'seed count drops 6 -> 5');
await ev(`GA.state.tool='water'`);
await click(p9.x, p9.y);
await poll(() => ev('GA.state.plots[9].water > 0'), 8000, 'water wets the plot');
const g0 = await ev('GA.state.plots[9].growth');
await sleep(3000);
const g1 = await ev('GA.state.plots[9].growth');
check(g1 > g0, 'crop grows while watered (' + g0.toFixed(3) + ' -> ' + g1.toFixed(3) + ')');

// --- harvest pays correctly (wheat, Spring x2 + windmill +2 = 12*2+2 = 26) ---
await ev(`GA.state.plots[9].growth = 0.99; GA.state.plots[9].water = 1;`);
await poll(() => ev('GA.state.plots[9].stage === 3'), 8000, 'wheat reaches stage 3');
const coinsBefore = await ev('GA.state.coins');
await ev(`GA.state.tool='harvest'`);
await click(p9.x, p9.y);
await poll(() => ev('GA.state.plots[9].crop === null'), 8000, 'harvest clears the plot');
const coinsAfter = await ev('GA.state.coins');
check(coinsAfter - coinsBefore === 26, 'harvest pays 26 (12 x2 Spring + 2 windmill), got ' + (coinsAfter - coinsBefore));

// --- golden harvest pays 5x (12*2*5+2 = 122) ---
await ev(`GA.state.tool='hoe'; GA.state.plots[10].tilled = true;`);
await ev(`GA.state.tool='wheat'`);
const p10 = await ev('GA.plotScreenPos(10)');
await click(p10.x, p10.y);
await poll(() => ev(`GA.state.plots[10].crop === 'wheat'`), 8000, 'plant wheat on plot 10');
await ev(`GA.state.plots[10].growth = 0.99; GA.state.plots[10].water = 1; GA.state.plots[10].golden = true;`);
await poll(() => ev('GA.state.plots[10].stage === 3'), 8000, 'golden wheat ripe');
const c0 = await ev('GA.state.coins');
await ev(`GA.state.tool='harvest'`);
await click(p10.x, p10.y);
await poll(() => ev('GA.state.plots[10].crop === null'), 8000, 'golden harvest clears plot');
const c1 = await ev('GA.state.coins');
check(c1 - c0 === 122, 'golden harvest pays 122 (12 x2 x5 + 2), got ' + (c1 - c0));
check(await ev('GA.state.stats.golden === 1'), 'golden counter increments');

// --- quest completes for real (plant 8 seeds across plots) ---
await resetDay();
await ev(`GA.state.tool='hoe'`);
for (const i of [0, 1, 2, 3, 4, 5, 6, 7]) {
  const p = await ev('GA.plotScreenPos(' + i + ')');
  await click(p.x, p.y);
  await sleep(350);
}
await poll(() => ev('GA.state.plots.slice(0,8).every(p=>p.tilled)'), 12000, 'hoe 8 plots');
const seedsBefore = await ev('JSON.stringify(GA.state.seeds)');
await ev(`GA.state.tool='carrot'`);
for (const i of [0, 1, 2, 3]) {
  const p = await ev('GA.plotScreenPos(' + i + ')');
  await click(p.x, p.y);
  await sleep(350);
}
await ev(`GA.state.tool='wheat'`);
for (const i of [4, 5, 6, 7]) {
  const p = await ev('GA.plotScreenPos(' + i + ')');
  await click(p.x, p.y);
  await sleep(350);
}
await poll(() => ev('GA.state.plots.slice(0,8).every(p=>p.crop)'), 15000, 'plant 8 seeds by real clicks');
check(await ev('GA.state.stats.planted >= 8'), 'plant counter >= 8');

// --- crow shooed by a real click ---
await resetDay();
await ev('GA.state.crowNext = 0.01');
await poll(() => ev('GA.state.crow.active === true && GA.state.crow.flying === 0.5'), 10000, 'crow flies in and perches');
const cp = await ev('GA.crowPos()');
await click(cp.x, cp.y);
await poll(() => ev('GA.state.stats.crows === 1'), 8000, 'crow shooed by real click (+2 coins)');

// --- fishing by a real pond click ---
await resetDay();
const pond = await ev('GA.pondPos()');
const fishCoins = await ev('GA.state.coins');
await click(pond.x, pond.y);
await poll(() => ev('GA.state.stats.fish === 1'), 15000, 'fish caught by real pond click');
check((await ev('GA.state.coins')) - fishCoins === 8, 'fishing pays +8 coins');

// --- saung rest by a real click ---
await resetDay();
await ev('GA.state.water = 2');
const saung = await ev('GA.saungPos()');
await click(saung.x, saung.y);
await poll(() => ev('GA.state.stats.rested === 1'), 15000, 'saung rest completes (farmer walks, rests 2.5s)');
check(await ev('GA.state.water === GA.state.canMax'), 'saung rest refills the can');

// --- upgrade bought in the shop ---
await resetDay();
await ev('GA.state.coins = 500');
await ev(`document.querySelector('#toolbar button[data-tool=shop]').click()`);
await sleep(600);
check(await ev(`!document.getElementById('shop').classList.contains('hidden')`), 'shop opens');
await ev(`document.querySelector('#shop [data-upg=sprinkler]').click()`);
await sleep(400);
check(await ev('GA.state.owned.sprinkler === true'), 'Sprinkler bought');
await ev(`document.getElementById('shopclose').click()`);
// quests: seed 7 gives harvest6 / upgrade1 / saung1 — upgrade + saung are done by now
check(await ev('GA.state.stats.questsDone >= 1'), 'a quest completed for real (questsDone >= 1)');

// --- day ends with rich summary, NEXT DAY advances ---
await ev('GA.state.dayT = 0.995');
await poll(() => ev(`!document.getElementById('summary').classList.contains('hidden')`), 10000, 'day-end summary shows');
check(await ev(`document.getElementById('sum-body').textContent.includes('harvested')`), 'summary lists harvests/earnings');
const dayBefore = await ev('GA.state.day');
await ev(`document.getElementById('nextday').click()`);
await sleep(400);
check((await ev('GA.state.day')) === dayBefore + 1, 'NEXT DAY advances to Day ' + (dayBefore + 1));

console.log('PLAYTEST');
// --- console errors / off-local requests ---
for (const m of events) {
  if (m.method === 'Runtime.exceptionThrown') errors.push(JSON.stringify(m.params.exceptionDetails).slice(0, 200));
  if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push(m.params.args.map((a) => a.value || a.description || '').join(' ').slice(0, 200));
  if (m.method === 'Network.loadingFailed') failedReqs.push(m.params.errorText);
  if (m.method === 'Network.responseReceived') {
    const u = m.params.response.url;
    if (!u.startsWith(BASE) && !u.startsWith('data:') && !u.startsWith('blob:')) failedReqs.push('off-local: ' + u);
    if (m.params.response.status >= 400) failedReqs.push(m.params.response.status + ' ' + u);
  }
}
check(errors.length === 0, '0 console errors' + (errors.length ? ' -> ' + errors.slice(0, 3).join(' | ') : ''));
check(failedReqs.length === 0, '0 off-local/failed requests' + (failedReqs.length ? ' -> ' + failedReqs.slice(0, 3).join(' | ') : ''));

// --- screenshots ---
console.log('SHOTS');
for (const [name, query] of [['1-farm.jpg', '?shot=farm&seed=7'], ['2-crow.jpg', '?shot=crow&seed=7'], ['3-shop.jpg', '?shot=shop&seed=7'], ['4-summary.jpg', '?shot=summary&seed=7']]) {
  await nav(BASE + '/game/index.html' + query);
  await sleep(800);
  const n = await shot(name);
  check(n < 262144, name + ' under 256 KiB (' + n + ' B)');
}

console.log(fail ? 'RESULT: FAIL (' + fail + ')' : 'RESULT: FEATURES PASS + PLAYTEST PASS');
ws.close();
chrome.kill();
process.exit(fail ? 1 : 0);
