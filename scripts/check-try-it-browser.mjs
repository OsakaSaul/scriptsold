// Real-browser check of the try-it box. Drives headless Edge over the DevTools protocol.
// Usage: node browser-tryit.mjs <page-url> <screenshot-path>
import http from 'node:http';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const [pageUrl, shotPath] = process.argv.slice(2);
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const PORT = 9333;
const profile = mkdtempSync(join(tmpdir(), 'edge-tryit-'));
const edge = spawn(EDGE, ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, '--window-size=1000,1400', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const getJson = (path) => new Promise((resolve, reject) => {
  http.get({ host: '127.0.0.1', port: PORT, path }, (res) => { let b = ''; res.on('data', (d) => (b += d)); res.on('end', () => { try { resolve(JSON.parse(b)); } catch (e) { reject(e); } }); }).on('error', reject);
});

function wsConnect(url) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const key = crypto.randomBytes(16).toString('base64');
    const req = http.request({ host: u.hostname, port: u.port, path: u.pathname, headers: { Connection: 'Upgrade', Upgrade: 'websocket', 'Sec-WebSocket-Key': key, 'Sec-WebSocket-Version': '13' } });
    req.on('upgrade', (res, socket, head) => {
      let buf = Buffer.from(head);
      let parts = [];
      const handlers = [];
      const onData = () => {
        for (;;) {
          if (buf.length < 2) return;
          const fin = (buf[0] & 0x80) !== 0;
          const op = buf[0] & 0x0f;
          let len = buf[1] & 0x7f;
          let off = 2;
          if (len === 126) { if (buf.length < 4) return; len = buf.readUInt16BE(2); off = 4; }
          else if (len === 127) { if (buf.length < 10) return; len = Number(buf.readBigUInt64BE(2)); off = 10; }
          if (buf.length < off + len) return;
          const payload = buf.subarray(off, off + len);
          buf = buf.subarray(off + len);
          if (op === 8) { socket.end(); return; }
          if (op === 1 || op === 0) {
            parts.push(payload);
            if (fin) { const text = Buffer.concat(parts).toString('utf8'); parts = []; for (const h of handlers) h(text); }
          }
        }
      };
      socket.on('data', (d) => { buf = Buffer.concat([buf, d]); onData(); });
      const send = (text) => {
        const p = Buffer.from(text, 'utf8');
        const mask = crypto.randomBytes(4);
        let header;
        if (p.length < 126) header = Buffer.from([0x81, 0x80 | p.length]);
        else if (p.length < 65536) { header = Buffer.alloc(4); header[0] = 0x81; header[1] = 0x80 | 126; header.writeUInt16BE(p.length, 2); }
        else { header = Buffer.alloc(10); header[0] = 0x81; header[1] = 0x80 | 127; header.writeBigUInt64BE(BigInt(p.length), 2); }
        const masked = Buffer.from(p.map((b, i) => b ^ mask[i % 4]));
        socket.write(Buffer.concat([header, mask, masked]));
      };
      resolve({ send, on: (h) => handlers.push(h), close: () => socket.end() });
      onData();
    });
    req.on('error', reject);
    req.end();
  });
}

let targets;
for (let i = 0; i < 40; i++) {
  try { targets = await getJson('/json'); if (targets.some((t) => t.type === 'page')) break; } catch { /* edge still starting */ }
  await sleep(250);
}
const page = targets.find((t) => t.type === 'page');
const ws = await wsConnect(page.webSocketDebuggerUrl);
let id = 0;
const pending = new Map();
const events = [];
ws.on((text) => {
  const m = JSON.parse(text);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } else events.push(m);
});
const call = (method, params = {}) => new Promise((resolve) => { const i = ++id; pending.set(i, resolve); ws.send(JSON.stringify({ id: i, method, params })); });
const evalJs = async (expression) => {
  const r = await call('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (r.result && r.result.exceptionDetails) return { error: r.result.exceptionDetails.text + ' ' + JSON.stringify(r.result.exceptionDetails.exception || {}).slice(0, 200) };
  return r.result.result.value;
};

await call('Network.enable');
await call('Page.enable');
await call('Runtime.enable');
await call('Network.setCacheDisabled', { cacheDisabled: true });
await call('Emulation.setDeviceMetricsOverride', { width: Number(process.env.VW || 1000), height: 1400, deviceScaleFactor: 1, mobile: false });
await call('Page.navigate', { url: pageUrl });
for (let i = 0; i < 60; i++) { if ((await evalJs('document.readyState')) === 'complete') break; await sleep(250); }
await sleep(1500);

const requestsOf = () => events.filter((e) => e.method === 'Network.requestWillBeSent').map((e) => ({ url: e.params.request.url, method: e.params.request.method, headers: e.params.request.headers, type: e.params.type }));
const loadRequests = requestsOf().map((r) => `${r.method} ${r.url} (${r.type})`);
const before = {
  title: await evalJs('document.title'),
  buttons: await evalJs('document.querySelectorAll("[data-try-route]").length'),
  route: await evalJs('document.querySelector("[data-try-route]") && document.querySelector("[data-try-route]").getAttribute("data-try-route")'),
  statusBefore: await evalJs('document.querySelector("[data-try-status]").textContent'),
  bodyHiddenBefore: await evalJs('document.querySelector("[data-try-body]").hidden'),
};
const countBefore = events.filter((e) => e.method === 'Network.requestWillBeSent').length;

// A real click: dispatch mouse events at the button's centre, as a visitor would.
await evalJs('document.querySelector("[data-try-route]").scrollIntoView({ block: "center", behavior: "instant" })');
await sleep(800);
const rect = await evalJs('(() => { const r = document.querySelector("[data-try-route]").getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()');
const hit = await evalJs(`(() => { const e = document.elementFromPoint(${rect.x}, ${rect.y}); return e ? e.tagName + ' ' + (e.getAttribute('data-try-route') || '') + ' viewport=' + innerWidth + 'x' + innerHeight : null; })()`);
await call('Input.dispatchMouseEvent', { type: 'mouseMoved', x: rect.x, y: rect.y });
await call('Input.dispatchMouseEvent', { type: 'mousePressed', x: rect.x, y: rect.y, button: 'left', clickCount: 1 });
await call('Input.dispatchMouseEvent', { type: 'mouseReleased', x: rect.x, y: rect.y, button: 'left', clickCount: 1 });
let status = '';
const waitStatus = async () => { for (let i = 0; i < 40; i++) { await sleep(250); status = await evalJs('document.querySelector("[data-try-status]").textContent'); if (/^Status/.test(status) || /did not go through/.test(status)) break; } };
await waitStatus();
let method = 'mouse events at the button centre';
if (!status) {
  method = 'element.click() after the mouse events did nothing';
  await evalJs('document.querySelector("[data-try-route]").click()');
  await waitStatus();
}
await sleep(500);
const after = {
  status,
  bodyHidden: await evalJs('document.querySelector("[data-try-body]").hidden'),
  bodyStart: (await evalJs('document.querySelector("[data-try-body]").textContent')).slice(0, 160),
  bodyHasSampleTrue: /"sample":\s*true/.test(await evalJs('document.querySelector("[data-try-body]").textContent')),
  bodyChars: (await evalJs('document.querySelector("[data-try-body]").textContent')).length,
};
const clickRequests = requestsOf().slice(countBefore);
const exceptions = events.filter((e) => e.method === 'Runtime.exceptionThrown').map((e) => e.params.exceptionDetails.text);
const consoleErrors = events.filter((e) => e.method === 'Runtime.consoleAPICalled' && e.params.type === 'error').map((e) => JSON.stringify(e.params.args).slice(0, 200));
const shot = await call('Page.captureScreenshot', { format: 'png' });
if (shotPath) writeFileSync(shotPath, Buffer.from(shot.result.data, 'base64'));
console.log(JSON.stringify({
  pageUrl, before, loadRequests, elementAtClick: hit, clickMethod: method,
  clickRequests: clickRequests.map((r) => ({ method: r.method, url: r.url, type: r.type, sampleHeader: r.headers['X-Resurrect-Sample'] || r.headers['x-resurrect-sample'] || null, authorization: r.headers.Authorization || r.headers.authorization || null })),
  after, exceptions, consoleErrors, screenshot: shotPath || null,
}, null, 2));
ws.close();
edge.kill();
process.exit(0);
