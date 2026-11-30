// The try-it script, read as text and run against a small fake DOM.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { root } from './helpers.js';

const file = join(root, 'public', 'dead', 'try-it.js');
const src = readFileSync(file, 'utf8');
const stripComments = (s) => s.replace(/\/\/[^\n]*/g, '');
const code = stripComments(src);

test('the script has exactly one request call, and none of the other ways to send data', () => {
  assert.equal((code.match(/\bfetch\(/g) || []).length, 1);
  for (const bad of ['XMLHttpRequest', 'sendBeacon', 'WebSocket', 'EventSource', 'importScripts', 'import(', 'eval(', 'Function(', 'innerHTML', 'outerHTML', 'document.write', 'localStorage', 'sessionStorage', 'document.cookie', 'FormData', '.value', 'location', 'navigator']) {
    assert.ok(!code.includes(bad), `the script must not use ${bad}`);
  }
});

test('the only header is the sample header and the only path starts with /compat/', () => {
  assert.deepEqual([...code.matchAll(/'X-Resurrect-Sample': '1'/g)].length, 1);
  assert.ok(!/Authorization/i.test(code));
  assert.ok(!/https?:\/\//.test(code), 'no address in the script');
  assert.ok(code.includes("route.startsWith('/compat/')"));
  assert.ok(src.includes("!route.includes('//')") && src.includes("!route.includes(':')"));
});

class El {
  constructor(attrs = {}) { this.attrs = attrs; this.listeners = {}; this.textContent = ''; this.hidden = true; }
  getAttribute(k) { return this.attrs[k] ?? null; }
  addEventListener(t, f) { (this.listeners[t] ||= []).push(f); }
  async click() { for (const f of this.listeners.click || []) await f(); }
}

async function boot(route, answer) {
  const button = new El({ 'data-try-route': route });
  const status = new El();
  const body = new El();
  const calls = [];
  globalThis.document = {
    querySelectorAll: (sel) => (sel === '[data-try-route]' ? [button] : []),
    querySelector: (sel) => (sel === '[data-try-status]' ? status : sel === '[data-try-body]' ? body : null),
  };
  globalThis.fetch = async (url, opts) => {
    calls.push({ url, opts });
    return answer();
  };
  await import(`${pathToFileURL(file).href}?t=${Math.random()}`);
  return { button, status, body, calls };
}
const reply = (status, json) => async () => ({ status, text: async () => (typeof json === 'string' ? json : JSON.stringify(json)) });
const ROUTE = '/compat/proxycurl/api/v2/linkedin';

test('a 200 sample prints the status, the sample label and the body, with one request per click', async () => {
  const sample = { full_name: 'Example Person', _resurrect: { source: 'foxapis', sample: true } };
  const { button, status, body, calls } = await boot(ROUTE, reply(200, sample));
  assert.equal(calls.length, 0, 'nothing is requested on load');
  await button.click();
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, ROUTE);
  assert.deepEqual(calls[0].opts, { headers: { 'X-Resurrect-Sample': '1' } });
  assert.match(status.textContent, /^Status 200\. Recorded sample, not live data\.$/);
  assert.equal(body.hidden, false);
  assert.deepEqual(JSON.parse(body.textContent), sample);
  await button.click();
  assert.equal(calls.length, 2, 'one request per click');
});

test('a 200 without the sample label says so', async () => {
  const { button, status } = await boot(ROUTE, reply(200, { a: 1 }));
  await button.click();
  assert.match(status.textContent, /did not label itself as a sample/);
});

test('a 429 shows the status and the detail, hides the body and does not retry', async () => {
  const { button, status, body, calls } = await boot(ROUTE, reply(429, { detail: 'Too many requests. Try again later.', _resurrect: { error: true } }));
  await button.click();
  assert.equal(calls.length, 1);
  assert.equal(status.textContent, 'Status 429. Too many requests. Try again later. Nothing was retried.');
  assert.equal(body.hidden, true);
});

test('an error without a detail still shows the status', async () => {
  const { button, status, calls } = await boot(ROUTE, reply(500, 'not json'));
  await button.click();
  assert.equal(calls.length, 1);
  assert.match(status.textContent, /^Status 500\. No detail was given\./);
});

test('a network error is shown plainly and not retried', async () => {
  const { button, status, calls } = await boot(ROUTE, async () => { throw new TypeError('network'); });
  await button.click();
  assert.equal(calls.length, 1);
  assert.equal(status.textContent, 'The request did not go through. Nothing was retried.');
});

test('a route outside /compat/ or with // or : is never requested', async () => {
  for (const bad of ['/other/path', '//evil.example/compat/x', 'https://evil.example/compat/x', '/compat/a:b', '/compat//x', '', null]) {
    const { button, status, calls } = await boot(bad, reply(200, {}));
    await button.click();
    assert.equal(calls.length, 0, `requested ${bad}`);
    assert.match(status.textContent, /will not call/);
  }
});

test('the script sends no visitor text: it reads no field and the request has no body', async () => {
  const { button, calls } = await boot(ROUTE, reply(200, {}));
  await button.click();
  assert.deepEqual(Object.keys(calls[0].opts), ['headers']);
});

test('the Proxycurl page loads only this file as script, with a policy that allows no inline script and no third party', () => {
  const html = readFileSync(join(root, 'public', 'dead', 'proxycurl', 'index.html'), 'utf8');
  assert.deepEqual(html.match(/<script[^>]*>/g), ['<script src="/video-gate.js">', '<script type="module" src="/video-page.js">', '<script src="/dead/try-it.js" defer>']);
  const csp = html.match(/Content-Security-Policy" content="([^"]*)"/)[1];
  assert.ok(!/unsafe-inline|unsafe-eval|https?:/.test(csp));
  assert.ok(/default-src 'self'/.test(csp) && !/script-src/.test(csp));
  assert.equal(html.match(/data-try-route="([^"]*)"/)[1], ROUTE);
});

test('no other dead page loads the try-it script; every page loads only the two video-mode files', () => {
  const reg = JSON.parse(readFileSync(join(root, 'data', 'registry.json'), 'utf8'));
  for (const a of reg.apis.filter((x) => x.id !== 'proxycurl')) {
    assert.deepEqual(readFileSync(join(root, 'public', 'dead', a.id, 'index.html'), 'utf8').match(/<script[^>]*>/g), ['<script src="/video-gate.js">', '<script type="module" src="/video-page.js">'], a.id);
  }
});
