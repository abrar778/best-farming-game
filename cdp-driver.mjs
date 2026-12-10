// Golden Acres 3D — minimal CDP bridge (fresh, written for v5).
// Usage: node cdp-driver.mjs --port 9222 --width 900 --height 1280
// Reads one JSON command per line on stdin, writes one JSON reply per line
// on stdout. Commands:
//   {"cmd":"navigate","url":"..."}            -> {"ok":true}
//   {"cmd":"eval","expr":"..."}               -> {"ok":true,"value":...} or {"ok":false,"error":...}
//   {"cmd":"click","x":N,"y":N}               -> real mouse click at viewport coords
//   {"cmd":"key","key":"1"}                   -> key press (key name, e.g. "1","b","Enter")
//   {"cmd":"shot","file":"/path.jpg"}         -> {"ok":true,"bytes":N}
//   {"cmd":"wait","ms":N}
//   {"cmd":"errors"}                          -> {"console":[...],"requests":[...]}
//   {"cmd":"quit"}
import { readFileSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2);
function arg(name, def) {
  const i = args.indexOf(name);
  return i >= 0 && i + 1 < args.length ? args[i + 1] : def;
}
const PORT = parseInt(arg('--port', '9222'), 10);
const WIDTH = parseInt(arg('--width', '900'), 10);
const HEIGHT = parseInt(arg('--height', '1280'), 10);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getPageTarget() {
  for (let i = 0; i < 40; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
      const page = list.find((t) => t.type === 'page');
      if (page) return page;
    } catch (e) { /* retry */ }
    await sleep(250);
  }
  throw new Error('no page target on port ' + PORT);
}

const target = await getPageTarget();
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });

let nextId = 0;
const pending = new Map();
const consoleMsgs = [];
const failedReqs = [];
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
  if (m.method === 'Runtime.consoleAPICalled' && (m.params.type === 'error' || m.params.type === 'warning')) {
    consoleMsgs.push(m.params.type + ': ' + m.params.args.map((a) => a.value || a.description || '').join(' '));
  }
  if (m.method === 'Runtime.exceptionThrown') {
    consoleMsgs.push('exception: ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text || ''));
  }
  if (m.method === 'Network.loadingFailed') {
    failedReqs.push(m.params.errorText || 'loadingFailed');
  }
  if (m.method === 'Network.responseReceived' && m.params.response.status >= 400) {
    failedReqs.push(m.params.response.status + ' ' + m.params.response.url);
  }
};
const send = (method, params = {}) => new Promise((res) => {
  const id = ++nextId;
  pending.set(id, res);
  ws.send(JSON.stringify({ id, method, params }));
});

await send('Page.enable');
await send('Runtime.enable');
await send('Network.enable');
await send('Emulation.setDeviceMetricsOverride', { width: WIDTH, height: HEIGHT, deviceScaleFactor: 1, mobile: false });
await send('Emulation.setTouchEmulationEnabled', { enabled: false });

function reply(obj) { process.stdout.write(JSON.stringify(obj) + '\n'); }

let buf = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', async (chunk) => {
  buf += chunk;
  let nl;
  while ((nl = buf.indexOf('\n')) >= 0) {
    const line = buf.slice(0, nl).trim();
    buf = buf.slice(nl + 1);
    if (!line) continue;
    let cmd;
    try { cmd = JSON.parse(line); } catch (e) { reply({ ok: false, error: 'bad json' }); continue; }
    try {
      if (cmd.cmd === 'navigate') {
        await send('Page.navigate', { url: cmd.url });
        reply({ ok: true });
      } else if (cmd.cmd === 'eval') {
        const r = await send('Runtime.evaluate', { expression: cmd.expr, returnByValue: true, awaitPromise: !!cmd.awaitPromise });
        if (r.result && r.result.exceptionDetails) reply({ ok: false, error: r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text });
        else reply({ ok: true, value: r.result?.result?.value });
      } else if (cmd.cmd === 'click') {
        await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: cmd.x, y: cmd.y, button: 'left', clickCount: 1 });
        await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: cmd.x, y: cmd.y, button: 'left', clickCount: 1 });
        reply({ ok: true });
      } else if (cmd.cmd === 'key') {
        const key = cmd.key;
        const code = key.length === 1 ? 'Key' + key.toUpperCase() : key;
        await send('Input.dispatchKeyEvent', { type: 'keyDown', key, code, text: key.length === 1 ? key : undefined });
        await send('Input.dispatchKeyEvent', { type: 'keyUp', key, code });
        reply({ ok: true });
      } else if (cmd.cmd === 'shot') {
        const r = await send('Page.captureScreenshot', { format: 'jpeg', quality: 80 });
        const bytes = Buffer.from(r.result.data, 'base64');
        writeFileSync(cmd.file, bytes);
        reply({ ok: true, bytes: bytes.length });
      } else if (cmd.cmd === 'wait') {
        await sleep(cmd.ms || 500);
        reply({ ok: true });
      } else if (cmd.cmd === 'errors') {
        reply({ ok: true, console: consoleMsgs, requests: failedReqs });
      } else if (cmd.cmd === 'quit') {
        reply({ ok: true });
        process.exit(0);
      } else reply({ ok: false, error: 'unknown cmd ' + cmd.cmd });
    } catch (e) {
      reply({ ok: false, error: String(e && e.message || e) });
    }
  }
});
