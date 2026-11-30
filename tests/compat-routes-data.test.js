import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { root } from './helpers.js';

const readJson = (...p) => JSON.parse(readFileSync(join(root, ...p), 'utf8'));
const site = readJson('data', 'site.json');
const routes = readJson('data', 'compat-routes.json');
const registry = readJson('data', 'registry.json');

function endpoint(apiId, endpointId) {
  const api = registry.apis.find((a) => a.id === apiId);
  return api && api.endpoints.find((e) => e.id === endpointId);
}

test('site origin is https with no trailing slash', () => {
  assert.match(site.origin, /^https:\/\/[a-z0-9.-]+$/);
});

test('every route points at a registry endpoint that has a mapping, and none repeats', () => {
  const seen = new Set();
  for (const r of routes.routes) {
    const ep = endpoint(r.apiId, r.endpointId);
    assert.ok(ep, `${r.apiId}/${r.endpointId} is not in the registry`);
    assert.ok(ep.mapping, `${r.apiId}/${r.endpointId} has no mapping`);
    assert.equal(typeof r.prefix, 'string');
    const key = `${r.apiId}/${r.endpointId}`;
    assert.ok(!seen.has(key), `${key} is listed twice`);
    seen.add(key);
  }
});

test('a route marked sample has a recorded fixture for the same FoxAPIs path', () => {
  const dir = join(root, 'fixtures', 'foxapis');
  const fixtures = readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => readJson('fixtures', 'foxapis', f));
  for (const r of routes.routes.filter((x) => x.sample)) {
    const target = endpoint(r.apiId, r.endpointId).mapping.foxapis.path;
    const fx = fixtures.find((f) => f.request && f.request.path === target);
    assert.ok(fx, `no fixture for ${target} (${r.apiId}/${r.endpointId})`);
    assert.ok(fx._about, `fixture for ${target} has no _about`);
  }
});

test('dropped rows are complete, exist in the registry and are not also routed', () => {
  for (const d of routes.dropped) {
    assert.ok(endpoint(d.apiId, d.endpointId), `${d.apiId}/${d.endpointId} is not in the registry`);
    assert.ok(d.reason && d.reason.length > 10);
    assert.ok(d.pageReason && d.pageReason.length > 10, 'a copy-safe reason for the page');
    assert.ok(!/similarweb|\/v1\//i.test(d.pageReason), 'the page reason names no vendor and no endpoint path');
    assert.match(d.source, /^https:\/\//);
    assert.match(d.checked_on, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(!routes.routes.some((r) => r.apiId === d.apiId && r.endpointId === d.endpointId));
  }
});

test('only alexa-awis/url_info carries a verification mark, and it is well formed', () => {
  const marked = [];
  for (const a of registry.apis) for (const e of a.endpoints) {
    if (e.mapping && e.mapping.verification) marked.push(`${a.id}/${e.id}`);
  }
  assert.deepEqual(marked, ['alexa-awis/url_info']);
  const v = endpoint('alexa-awis', 'url_info').mapping.verification;
  assert.equal(v.status, 'unverified');
  assert.ok(v.note.startsWith('unverified:'));
  assert.match(v.source, /^https:\/\//);
  assert.match(v.checked_on, /^\d{4}-\d{2}-\d{2}$/);
});
