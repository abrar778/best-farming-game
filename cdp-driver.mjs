// Minimal Chrome DevTools driver (Node 24 stdlib only): drives
// /opt/meta-chromium/chrome over CDP with the built-in WebSocket client.
// Usage:
//   node cdp-driver.mjs --url <page> --steps <steps.json> --out <results.json>
//     [--shot-name <name> --shot-path <file> --shot-quality <n> --shot-clip]
// Steps JSON: { "steps": [ {eval, click:[gx,gy], key, wait, shot:{...}} ] }
// Click coords are in the game's 900x1280 space; the driver maps them
// through the canvas bounding rect. Results JSON carries console errors,
// every request URL, and each eval's value.

import { writeFileSync } from 'node:fs';

const args = process.argv.slice(2);
const opt = {};
for (let i = 0; i < args.length; i += 2) opt[args[i].replace(/^--/, '')] = args[i + 1];
const steps = JSON.parse((await import('node:fs')).readFileSync(opt.steps, 'utf8')).steps;

const PORT = 9333;
const CHROME = process.env.CHROME_BIN || '/home/hatch/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome';
const USER_DIR = `/tmp/chrome-v3-${process.pid}`;

const { spawn } = await import('node:child_process');
const WIDTH = opt.width || '900';
const HEIGHT = opt.height || '1400';
const chrome = spawn(CHROME, [
  '--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage',
  `--remote-debugging-port=${PORT}`, `--user-data-dir=${USER_DIR}`,
  `--window-size=${WIDTH},${HEIGHT}`, '--force-device-scale-factor=1', '--hide-scrollbars',
  'about:blank',
], { stdio: 'ignore' });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitForVersion() {
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${PORT}/json/version`);
      if (r.ok) return await r.json();
    } catch { /* not up yet */ }
    await sleep(250);
  }
  throw new Error('chrome did not start');
}

const results = { errors: [], requests: [], evals: {}, shots: {} };
let ws = null;
let msgId = 0;
const pending = new Map();
function send(method, params = {}) {
  return new Promise((resolve, reject) => {
    const id = ++msgId;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
    setTimeout(() => { if (pending.has(id)) { pending.delete(id); reject(new Error(`timeout ${method}`)); } }, 20000);
  });
}

try {
  await waitForVersion();
  const targetRes = await fetch(`http://127.0.0.1:${PORT}/json/new?${encodeURIComponent(opt.url)}`, { method: 'PUT' });
  const target = await targetRes.json();
  ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) {
      const { resolve, reject } = pending.get(m.id);
      pending.delete(m.id);
      if (m.error) reject(new Error(JSON.stringify(m.error)));
      else resolve(m.result);
    } else if (m.method === 'Runtime.exceptionThrown') {
      const d = m.params.exceptionDetails;
      results.errors.push(`exception: ${d.text} ${d.exception?.description || ''}`.trim());
    } else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
      results.errors.push(`console.error: ${m.params.args.map((a) => a.value ?? a.description ?? '').join(' ')}`);
    } else if (m.method === 'Network.requestWillBeSent') {
      results.requests.push(m.params.request.url);
    } else if (m.method === 'Network.loadingFailed') {
      results.errors.push(`request failed: ${m.params.errorText}`);
    } else if (m.method === 'Network.responseReceived' && m.params.response.status >= 400) {
      results.errors.push(`http ${m.params.response.status}: ${m.params.response.url}`);
    }
  };
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Network.enable');

  async function evalJs(expr) {
    const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(`eval failed: ${r.exceptionDetails.text} ${r.exceptionDetails.exception?.description || ''}`);
    return r.result.value;
  }
  async function canvasRect() {
    return evalJs(`(() => { const r = document.getElementById('game').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`);
  }
  async function clickGame(gx, gy) {
    const r = await canvasRect();
    const x = r.x + (gx / 900) * r.w;
    const y = r.y + (gy / 1280) * r.h;
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
  }
  const KEYMAP = {
    '1': ['Digit1', 49], '2': ['Digit2', 50], '3': ['Digit3', 51], '4': ['Digit4', 52],
    '5': ['Digit5', 53], '6': ['Digit6', 54], '7': ['Digit7', 55], '8': ['Digit8', 56],
    b: ['KeyB', 66], n: ['KeyN', 78], p: ['KeyP', 80], m: ['KeyM', 77],
    ' ': ['Space', 32], Enter: ['Enter', 13], Escape: ['Escape', 27],
    ArrowUp: ['ArrowUp', 38], ArrowDown: ['ArrowDown', 40], ArrowLeft: ['ArrowLeft', 37], ArrowRight: ['ArrowRight', 39],
  };
  async function pressKey(k) {
    const [code, vk] = KEYMAP[k] || [k, 0];
    const key = k === ' ' ? ' ' : k;
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key, code, windowsVirtualKeyCode: vk });
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: vk });
  }
  async function captureShot(name, path, quality) {
    const clip = opt['shot-clip'] === '1'
      ? await evalJs(`(() => { const r = document.getElementById('game').getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height, scale: 1 }; })()`)
      : undefined;
    const shot = await send('Page.captureScreenshot', { format: 'jpeg', quality, ...(clip ? { clip, captureBeyondViewport: true } : {}) });
    const buf = Buffer.from(shot.data, 'base64');
    (await import('node:fs')).writeFileSync(path, buf);
    results.shots[name] = { path, bytes: buf.length };
    return buf.length;
  }

  // wait for the page + game to be ready
  for (let i = 0; i < 40; i++) {
    const ready = await evalJs(`!!window.__ready`).catch(() => false);
    if (ready) break;
    await sleep(250);
  }
  await sleep(400);

  for (const step of steps) {
    try {
      if (step.eval) {
        const key = step.name || `eval${Object.keys(results.evals).length}`;
        results.evals[key] = await evalJs(step.eval);
      } else if (step.click) {
        await clickGame(step.click[0], step.click[1]);
        await sleep(150);
      } else if (step.clickEval) {
        const xy = await evalJs(step.clickEval);
        await clickGame(xy[0], xy[1]);
        await sleep(150);
      } else if (step.key) {
        await pressKey(step.key);
        await sleep(150);
      } else if (step.shot) {
        let q = step.shot.quality || 82;
        let bytes = await captureShot(step.shot.name, step.shot.path, q);
        while (bytes > 262144 && q > 40) {
          q -= 12;
          bytes = await captureShot(step.shot.name, step.shot.path, q);
        }
        results.shots[step.shot.name].quality = q;
      }
    } catch (err) {
      results.errors.push(`step failed: ${err.message}`);
    }
    if (step.wait) await sleep(step.wait);
  }
} catch (err) {
  results.errors.push(`driver: ${err.message}`);
} finally {
  try { ws?.close(); } catch { /* ignore */ }
  try { chrome.kill(); } catch { /* ignore */ }
}
writeFileSync(opt.out, JSON.stringify(results, null, 2));
console.log(JSON.stringify(results));
