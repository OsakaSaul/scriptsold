import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { data, havePython, importCheck, tmp, cleanup } from './helpers.js';
import { buildDeadPages, exampleCall, LANGS } from '../scripts/dead-pages.mjs';
import { resurrect } from '../src/resurrect.js';
import { creditsText } from '../src/registry.js';
import { esc, rich, loadLinkCheck, loadSite } from '../scripts/page-parts.mjs';

const { registry, catalog } = data;
const built = buildDeadPages({ write: false, registry, catalog, linkCheck: loadLinkCheck(), origin: loadSite().origin });
const unesc = (s) => s.replace(/&quot;/g, '"').replace(/&gt;/g, '>').replace(/&lt;/g, '<').replace(/&amp;/g, '&');
const NONE = 'The registry records no provenance for this path.';

// The <details> block of one endpoint.
function detailsOf(html, ep) {
  const start = html.indexOf(`<details id="ep-${ep.id}"`);
  assert.ok(start >= 0, `no details for ${ep.id}`);
  return html.slice(start, html.indexOf('</details>', start));
}
// Code blocks in a chunk of html: [{ label, text }]
function blocks(chunk) {
  return [...chunk.matchAll(/<p class="dead-label">([^<]*)<\/p>\n<pre tabindex="0"><code>([\s\S]*?)<\/code><\/pre>/g)].map((m) => ({ label: m[1], text: unesc(m[2]) }));
}
const allEndpoints = registry.apis.flatMap((api) => api.endpoints.map((ep) => ({ api, ep })));

test('one details element per endpoint, the first mapped one open', () => {
  for (const api of registry.apis) {
    const html = built.get(api.id);
    assert.equal((html.match(/<details id="ep-/g) || []).length, api.endpoints.length, api.id);
    const opens = (html.match(/<details id="ep-[^"]*" open>/g) || []).length;
    assert.equal(opens, 1, `${api.id}: exactly one open details`);
    const firstMapped = api.endpoints.find((e) => e.mapping) || api.endpoints[0];
    assert.ok(html.includes(`<details id="ep-${firstMapped.id}" open>`), api.id);
  }
});

test('facts and provenance sentence for every endpoint (27 of 39 use the fixed sentence)', () => {
  let fixed = 0;
  for (const { api, ep } of allEndpoints) {
    const d = detailsOf(built.get(api.id), ep);
    assert.ok(d.includes(`<dt>Method</dt><dd>${(ep.method || 'GET').toUpperCase()}</dd>`));
    assert.ok(d.includes(`<dd><code>${esc(api.hosts[0])}</code>`));
    assert.ok(d.includes(`<dt>Path</dt><dd><code>${esc(ep.oldPath)}</code></dd>`));
    for (const q of ep.oldParams || []) assert.ok(d.includes(`<code>${esc(q)}</code>`), `${api.id}/${ep.id} ${q}`);
    for (const h of api.hosts.slice(1)) assert.ok(d.includes(`<code>${esc(h)}</code>`), `other host ${h}`);
    if (ep.oldPathStatus) assert.ok(d.includes(`<p>${rich(ep.oldPathStatus)}</p>`), `${api.id}/${ep.id} provenance`);
    else { assert.ok(d.includes(`<p>${NONE}</p>`)); fixed++; }
    assert.ok(d.includes('Example call built from the registry'));
  }
  assert.equal(allEndpoints.length, 39);
  assert.equal(fixed, allEndpoints.filter(({ ep }) => !ep.oldPathStatus).length);
  assert.equal(fixed, 27);
});

test('the code on every page is exactly what the engine returns', () => {
  for (const { api, ep } of allEndpoints) {
    const d = detailsOf(built.get(api.id), ep);
    const bl = blocks(d);
    const example = bl.filter((b, i) => i < 3);
    if (ep.mapping && ep.mapping.verification) {
      assert.equal(bl.length, 3, `${api.id}/${ep.id}: an unverified mapping shows the example call only`);
      assert.ok(d.includes('Not shown. The replacement endpoint is not confirmed'));
      assert.ok(!d.includes('FOXAPIS_KEY') && !/api\.foxapis\.com/.test(d));
      assert.deepEqual(example.map((b) => b.text), LANGS.map((l) => exampleCall(api, ep, l)));
      continue;
    }
    assert.deepEqual(example.map((b) => b.text), LANGS.map((l) => exampleCall(api, ep, l)), `${api.id}/${ep.id} example calls`);
    const outs = LANGS.map((l) => resurrect(exampleCall(api, ep, l), { registry, catalog, language: l }));
    assert.deepEqual(bl.slice(3, 6).map((b) => b.text), outs.map((o) => o.code), `${api.id}/${ep.id} engine output`);
    if (ep.mapping) {
      assert.equal(bl.length, 8, `${api.id}/${ep.id}: 3 example, 3 rewritten, 2 standalone`);
      assert.equal(bl[6].text, outs[0].snippets[0].js);
      assert.equal(bl[7].text, outs[0].snippets[0].py);
    } else {
      assert.equal(bl.length, 6);
    }
  }
});

test('mapped endpoints: credits line equals creditsText, key from FOXAPIS_KEY, verified link only when one exists', () => {
  const links = JSON.parse(JSON.stringify(data.registry && require_links()));
  for (const { api, ep } of allEndpoints.filter((x) => x.ep.mapping && !x.ep.mapping.verification)) {
    const d = detailsOf(built.get(api.id), ep);
    assert.ok(d.includes(esc(creditsText(ep.mapping.foxapis, catalog))), `${api.id}/${ep.id} credits`);
    assert.ok(d.includes('FOXAPIS_KEY'));
    const hit = links.endpoints.find((e) => e.path === ep.mapping.foxapis.path);
    const anchor = /href="https:\/\/foxapis\.com\//.test(d);
    assert.equal(anchor, Boolean(hit), `${api.id}/${ep.id} link`);
    if (anchor) assert.ok(d.includes(`href="${esc(hit.url)}"`));
  }
});

test('unmapped endpoints: reason unchanged, marker present, no FoxAPIs address or link', () => {
  for (const { api, ep } of allEndpoints.filter((x) => !x.ep.mapping)) {
    const d = detailsOf(built.get(api.id), ep);
    assert.ok(d.includes(rich(ep.noEquivalentReason)), `${api.id}/${ep.id} reason`);
    assert.ok(d.includes('RESURRECT: no FoxAPIs equivalent'), `${api.id}/${ep.id} marker`);
    assert.ok(!/foxapis\.com/i.test(d.replace('RESURRECT: no FoxAPIs equivalent', '')), `${api.id}/${ep.id} shows a FoxAPIs address`);
    assert.ok(!d.includes('FOXAPIS_KEY'));
    assert.ok(!d.includes('Revived code'));
  }
});

test('no key appears in any page, and no Authorization value', () => {
  for (const [id, html] of built) {
    assert.ok(!/Bearer\s+[A-Za-z0-9._-]{12,}/.test(html), id);
    assert.ok(!/api[_-]?key\s*[:=]\s*["'][A-Za-z0-9]{8,}/i.test(html), id);
  }
});

test('every JavaScript block imports cleanly and every Python block compiles', { skip: !havePython() }, async () => {
  const js = [];
  const py = [];
  for (const { api, ep } of allEndpoints) {
    const bl = blocks(detailsOf(built.get(api.id), ep));
    bl.forEach((b, i) => {
      if (b.label === 'JavaScript') js.push({ id: `${api.id}/${ep.id} #${i}`, code: b.text });
      if (b.label === 'Python') py.push({ id: `${api.id}/${ep.id} #${i}`, code: b.text });
    });
  }
  const t0 = Date.now();
  const dir = tmp();
  let n = 0;
  for (const j of js) {
    // example calls in the page are fragments; wrapping is not needed because they are plain functions
    const f = join(dir, `page_${(n += 1)}.mjs`);
    writeFileSync(f, j.code);
    await importCheck(f).catch((e) => assert.fail(`${j.id}: ${e.message}`));
  }
  const tJs = Date.now() - t0;
  const script = 'import sys, json\nbad = []\nfor s in json.load(sys.stdin):\n    try:\n        compile(s["code"], s["id"], "exec")\n    except SyntaxError as e:\n        bad.append(s["id"] + ": " + str(e))\nprint(json.dumps(bad))\n';
  const t1 = Date.now();
  const r = spawnSync('python', ['-c', script], { input: JSON.stringify(py), encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(JSON.parse(r.stdout), []);
  assert.ok(js.length >= 39 && py.length >= 39);
  console.log(`# page code check: ${js.length} JavaScript imports ${tJs} ms, ${py.length} Python compiles in one process ${Date.now() - t1} ms`);
  cleanup();
});

import { readFileSync } from 'node:fs';
import { root } from './helpers.js';
function require_links() {
  return JSON.parse(readFileSync(join(root, 'data', 'foxapis-links.json'), 'utf8'));
}
