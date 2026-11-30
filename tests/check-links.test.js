// Tests for scripts/check-links.mjs (task 19). They use a fake fetch: no network call is made.
// The real run is `npm run check:links`; its saved result is data/link-check.json.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { classify, checkLink, checkRegistry, formatReport } from '../scripts/check-links.mjs';
import { graveyardPage } from '../scripts/build-site.mjs';
import { data, root } from './helpers.js';

const URL1 = 'https://vendor.example/blog/notice';
const reply = (status, url = URL1) => ({ status, url, body: null });

test('classify: 2xx at the same page is ok; a trailing slash or letter case is not a change', () => {
  assert.equal(classify(200, URL1, URL1), 'ok');
  assert.equal(classify(200, URL1, URL1 + '/'), 'ok');
  assert.equal(classify(200, URL1, 'https://vendor.example/Blog/Notice'), 'ok');
  assert.equal(classify(200, URL1, URL1 + '?hl=id'), 'ok');
});

test('classify: a different page is redirected, refusals are blocked (not dead), 404 and 410 are dead, the rest is unreachable', () => {
  assert.equal(classify(200, URL1, 'https://vendor.example/changelog'), 'redirected');
  for (const s of [401, 403, 429, 999]) assert.equal(classify(s, URL1, URL1), 'blocked', String(s));
  for (const s of [404, 410]) assert.equal(classify(s, URL1, URL1), 'dead', String(s));
  for (const s of [500, 502, 503]) assert.equal(classify(s, URL1, URL1), 'unreachable', String(s));
});

test('checkLink: tries HEAD first, and repeats a refused HEAD as GET', async () => {
  const seen = [];
  const doFetch = async (url, init) => {
    seen.push(init.method);
    return init.method === 'HEAD' ? reply(405) : reply(200);
  };
  const r = await checkLink(URL1, doFetch);
  assert.deepEqual(seen, ['HEAD', 'GET']);
  assert.equal(r.status, 'ok');
  assert.equal(r.http, 200);
});

test('checkLink: identifies itself, follows redirects, and reports where it ended up', async () => {
  let init;
  const r = await checkLink(URL1, async (url, i) => { init = i; return reply(200, 'https://vendor.example/changelog'); });
  assert.equal(init.redirect, 'follow');
  assert.match(init.headers['User-Agent'], /^resurrect-link-check\//);
  assert.equal(r.status, 'redirected');
  assert.equal(r.final_url, 'https://vendor.example/changelog');
});

test('checkLink: a missing page is dead, a refusing site is blocked, no answer is unreachable', async () => {
  assert.equal((await checkLink(URL1, async () => reply(404))).status, 'dead');
  assert.equal((await checkLink(URL1, async () => reply(403))).status, 'blocked');
  const none = await checkLink(URL1, async () => { throw Object.assign(new Error('fetch failed'), { cause: { code: 'ENOTFOUND' } }); });
  assert.equal(none.status, 'unreachable');
  assert.equal(none.http, null);
  assert.equal(none.note, 'ENOTFOUND');
});

test('checkRegistry: one row per entry, and an address shared by two entries is requested once', async () => {
  const registry = { apis: [
    { id: 'a', source: { url: 'https://v.example/x', read_on: '2026-11-23' } },
    { id: 'b', source: { url: 'https://v.example/x', read_on: '2026-11-23' } },
    { id: 'c', source: { url: 'https://v.example/y', read_on: '2026-11-22' } },
  ] };
  const asked = [];
  const rows = await checkRegistry(registry, async (url) => { asked.push(url); return reply(url.endsWith('/y') ? 404 : 200, url); });
  assert.equal(rows.length, 3);
  assert.equal(asked.filter((u) => u.endsWith('/x')).length, 1, 'the shared address was requested more than once');
  assert.equal(asked.filter((u) => u.endsWith('/y')).length, 2, 'a failing HEAD is repeated once as GET');
  assert.deepEqual(rows.map((r) => [r.id, r.status, r.read_on]), [['a', 'ok', '2026-11-23'], ['b', 'ok', '2026-11-23'], ['c', 'dead', '2026-11-22']]);
  assert.match(formatReport(rows), /3 entries: 2 ok, 0 redirected, 0 blocked, 1 dead, 0 unreachable/);
});

test('the saved report matches the registry: same addresses, no entry that does not exist', () => {
  const report = JSON.parse(readFileSync(join(root, 'data', 'link-check.json'), 'utf8'));
  assert.match(report.checked_on, /^\d{4}-\d{2}-\d{2}$/);
  const byId = new Map(data.registry.apis.map((a) => [a.id, a]));
  for (const r of report.results) {
    assert.ok(byId.has(r.id), `${r.id} is not in the registry`);
    assert.equal(r.url, byId.get(r.id).source.url, `${r.id}: the registry address changed after the last link check; run npm run check:links`);
    assert.equal(r.read_on, byId.get(r.id).source.read_on, `${r.id}: read date differs from the registry`);
    assert.ok(['ok', 'redirected', 'blocked', 'dead', 'unreachable'].includes(r.status), r.status);
  }
});

test('graveyard page: a clean report adds no flag; a bad one flags that entry with the check date and the read date', () => {
  const clean = { checked_on: '2026-11-30', results: data.registry.apis.map((a) => ({ id: a.id, url: a.source.url, read_on: a.source.read_on, status: 'ok', http: 200 })) };
  assert.ok(!graveyardPage(clean).includes('g-flag'));
  const target = data.registry.apis.find((a) => a.id === 'bing-search');
  const bad = { checked_on: '2026-12-15', results: [{ id: 'bing-search', url: target.source.url, read_on: target.source.read_on, status: 'dead', http: 404 }] };
  const html = graveyardPage(bad);
  assert.equal([...html.matchAll(/class="g-flag"/g)].length, 1);
  assert.match(html, new RegExp(`Link check 2026-12-15: the page no longer answers \\(HTTP 404\\)\\. The notice was read on ${target.source.read_on}`));
  // the claim above the flag is untouched
  assert.ok(html.includes(target.summary.replace(/'/g, '&#39;')) || html.includes(target.summary));
});
