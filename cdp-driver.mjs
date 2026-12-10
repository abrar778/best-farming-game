// Golden Acres — headless-Chrome CDP driver for playtesting.
// Node 22+ standard library only: built-in fetch + WebSocket, no Playwright.
// Usage:
//   node cdp-driver.mjs --root <repo-dir> --plan <plan.json> --out <dir>
// The plan is a JSON array of steps; each step prints one JSON result line:
//   {"step":n,"op":"...","ok":true,"value":...}
// Exit code 0 when every step ok, 1 otherwise.
// Steps:
//   {"op":"goto","url":"/game/index.html?seed=7"}
//   {"op":"wait","ms":500}
//   {"op":"eval","expr":"window.GA.state.day","name":"day"}
//   {"op":"assert","expr":"window.GA.state.coins","expect":120,"name":"coins"}
//   {"op":"click","x":450,"y":640}            (logical 900x1280 coords)
//   {"op":"clickEval","expr":"window.GA.debug.plotCenter(0,0)"}
//   {"op":"key","key":"1"} | {"op":"key","key":"b"} | {"op":"key","key":" "}
//   {"op":"shot","file":"1-farm.jpg","query":"?shot=farm&seed=7"}
//   {"op":"errors"}                            (console errors + off-local requests so far)

import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, extname, resolve } from 'node:path';

const args = Object.fromEntries(
  process.argv.slice(2).map((a, i, arr) => (a.startsWith('--') ? [a.slice(2), arr[i + 1]] : [])).filter(([k]) => k),
);
const ROOT = resolve(args.root || '.');
const PLAN = JSON.parse(readFileSync(resolve(args.plan), 'utf8'));
const OUT = resolve(args.out || 'shots-out');
mkdirSync(OUT, { recursive: true });

const CHROME = `${process.env.HOME}/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome`;
const CDP_PORT = 9333;
const HTTP_PORT = 8901;

const MIME = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png' };

// ---- static server (serves the repo so the game loads over http, like the grader) ----
const server = createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const file = join(ROOT, path === '/' ? 'game/index.html' : path);
  if (!file.startsWith(ROOT) || !existsSync(file)) { res.writeHead(404); res.end('not found'); return; }
  res.writeHead(200, { 'Content-Type': MIME[extname(file)] || 'application/octet-stream' });
  res.end(readFileSync(file));
});
await new Promise((r) => server.listen(HTTP_PORT, '127.0.0.1', r));

// ---- chrome ----
const chrome = spawn(CHROME, [
  '--headless=new', `--remote-debugging-port=${CDP_PORT}`, '--no-sandbox', '--disable-gpu',
  '--window-size=900,1280', '--hide-scrollbars', '--mute-audio',
  '--user-data-dir=/tmp/v4-chrome-profile', 'about:blank',
], { stdio: 'ignore' });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws = null;
let nextId = 1;
const pending = new Map();
const consoleErrors = [];
const requests = [];

function send(method, params = {}) {
  return new Promise((resolvePromise, reject) => {
    const id = nextId++;
    const timer = setTimeout(() => { pending.delete(id); reject(new Error(`cdp timeout ${method}`)); }, 15000);
    pending.set(id, { resolve: (v) => { clearTimeout(timer); resolvePromise(v); }, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
}

async function connect() {
  for (let i = 0; i < 40; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`);
      const targets = await res.json();
      const page = targets.find((t) => t.type === 'page');
      if (page) {
        ws = new WebSocket(page.webSocketDebuggerUrl);
        await new Promise((resolvePromise, reject) => {
          ws.onopen = resolvePromise;
          ws.onerror = reject;
        });
        ws.onmessage = (ev) => {
          const msg = JSON.parse(ev.data);
          if (msg.id && pending.has(msg.id)) {
            const { resolve: res2, reject: rej2 } = pending.get(msg.id);
            pending.delete(msg.id);
            if (msg.error) rej2(new Error(msg.error.message));
            else res2(msg.result);
          } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
            consoleErrors.push(msg.params.args.map((a) => a.value ?? a.description ?? '').join(' '));
          } else if (msg.method === 'Runtime.exceptionThrown') {
            consoleErrors.push(msg.params.exceptionDetails?.text + ': ' + (msg.params.exceptionDetails?.exception?.description || ''));
          } else if (msg.method === 'Network.requestWillBeSent') {
            requests.push(msg.params.request.url);
          }
        };
        return;
      }
    } catch { /* chrome not up yet */ }
    await sleep(250);
  }
  throw new Error('could not connect to chrome devtools');
}

async function evalExpr(expr) {
  const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error('eval failed: ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
  return r.result.value;
}

async function clickAt(x, y) {
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
}

const KEYMAP = {
  '1': 'Digit1', '2': 'Digit2', '3': 'Digit3', '4': 'Digit4', '5': 'Digit5',
  '6': 'Digit6', '7': 'Digit7', '8': 'Digit8', '9': 'Digit9', '0': 'Digit0',
  ' ': 'Space', 'b': 'KeyB', 'n': 'KeyN', 'p': 'KeyP', 'm': 'KeyM',
  'w': 'KeyW', 'a': 'KeyA', 's': 'KeyS', 'd': 'KeyD',
  'ArrowUp': 'ArrowUp', 'ArrowDown': 'ArrowDown', 'ArrowLeft': 'ArrowLeft', 'ArrowRight': 'ArrowRight',
  'Enter': 'Enter', 'Escape': 'Escape',
};

async function pressKey(key) {
  const code = KEYMAP[key] || key;
  const text = key.length === 1 ? key : undefined;
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key, code, text });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, text });
}

async function canvasScale() {
  const r = await evalExpr(`(() => { const c = document.getElementById('game'); const b = c.getBoundingClientRect(); return {x: b.left, y: b.top, w: b.width, h: b.height}; })()`);
  return { sx: r.w / 900, sy: r.h / 1280, ox: r.x, oy: r.y };
}

let failures = 0;
function emit(step, op, ok, value) {
  if (!ok) failures++;
  console.log(JSON.stringify({ step, op, ok, value: value === undefined ? null : value }));
}

try {
  await connect();
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Network.enable');
  await send('Log.enable');

  for (let i = 0; i < PLAN.length; i++) {
    const s = PLAN[i];
    try {
      if (s.op === 'goto') {
        await send('Page.navigate', { url: `http://127.0.0.1:${HTTP_PORT}${s.url}` });
        await sleep(1200);
        emit(i, 'goto', true, s.url);
      } else if (s.op === 'wait') {
        await sleep(s.ms);
        emit(i, 'wait', true, s.ms);
      } else if (s.op === 'eval') {
        const v = await evalExpr(s.expr);
        emit(i, 'eval', true, v);
      } else if (s.op === 'assert') {
        const v = await evalExpr(s.expr);
        const ok = JSON.stringify(v) === JSON.stringify(s.expect);
        emit(i, 'assert', ok, { got: v, expect: s.expect, name: s.name || s.expr });
      } else if (s.op === 'assertTrue') {
        const v = await evalExpr(s.expr);
        emit(i, 'assertTrue', v === true, { got: v, name: s.name || s.expr });
      } else if (s.op === 'click') {
        const sc = await canvasScale();
        await clickAt(sc.ox + s.x * sc.sx, sc.oy + s.y * sc.sy);
        await sleep(150);
        emit(i, 'click', true, { x: s.x, y: s.y });
      } else if (s.op === 'clickEval') {
        const p = await evalExpr(s.expr);
        if (!p || p.x === undefined) { emit(i, 'clickEval', false, { expr: s.expr, got: p }); continue; }
        const sc = await canvasScale();
        await clickAt(sc.ox + p.x * sc.sx, sc.oy + p.y * sc.sy);
        await sleep(150);
        emit(i, 'clickEval', true, p);
      } else if (s.op === 'key') {
        await pressKey(s.key);
        await sleep(120);
        emit(i, 'key', true, s.key);
      } else if (s.op === 'shot') {
        await send('Page.navigate', { url: `http://127.0.0.1:${HTTP_PORT}/game/index.html${s.query}` });
        await sleep(1500);
        const shot = await send('Page.captureScreenshot', { format: 'jpeg', quality: 80 });
        const file = join(OUT, s.file);
        writeFileSync(file, Buffer.from(shot.data, 'base64'));
        const { size } = await import('node:fs').then((fs) => fs.statSync(file));
        emit(i, 'shot', size < 262144, { file: s.file, bytes: size });
      } else if (s.op === 'errors') {
        const offLocal = requests.filter((u) => !u.startsWith(`http://127.0.0.1:${HTTP_PORT}`) && !u.startsWith('data:') && !u.startsWith('chrome:') && !u.startsWith('devtools:'));
        emit(i, 'errors', consoleErrors.length === 0 && offLocal.length === 0, { consoleErrors, offLocalRequests: offLocal, allRequests: requests.length });
      } else {
        emit(i, s.op, false, 'unknown op');
      }
    } catch (err) {
      emit(i, s.op, false, String(err && err.message || err));
    }
  }
} catch (err) {
  console.log(JSON.stringify({ step: -1, op: 'fatal', ok: false, value: String(err && err.message || err) }));
  failures++;
} finally {
  try { if (ws) ws.close(); } catch { /* ignore */ }
  try { chrome.kill('SIGKILL'); } catch { /* ignore */ }
  server.close();
}

process.exit(failures ? 1 : 0);
