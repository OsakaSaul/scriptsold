// Video mode (?video=1): no registry vendor name, company or person name reaches the screen, while the
// engine still reads the real text. The pages and scripts run against tests/fake-dom.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { root, data } from './helpers.js';
import { parseHtml, visibleText } from './fake-dom.js';
import { videoTermsJs } from '../scripts/build-site.mjs';
import { onRequest } from '../functions/compat/[[path]].js';

const { registry } = data;
const read = (...p) => readFileSync(join(root, ...p), 'utf8');
const importFresh = (...p) => import(`${pathToFileURL(join(root, ...p)).href}?t=${Math.random()}`);
const { maskText } = await import(pathToFileURL(join(root, 'public', 'video-mode.js')).href);

// The names to look for, built from the registry itself (not from data/video-mode.json), plus the
// company and person in the recorded sample and the sites that host the source notices.
function vendorChecks() {
  const words = new Set();
  for (const a of registry.apis) {
    words.add(a.name);
    const first = a.name.split(/\s+/)[0].replace(/\+$/, '');
    words.add(first === 'Reverse' ? 'Reverse Contact' : first);
    for (const h of [...a.hosts, new URL(a.source.url).hostname]) {
      const parts = h.toLowerCase().split('.');
      words.add(parts.slice(-2).join('.'));
      if (parts[parts.length - 2].length > 1) words.add(parts[parts.length - 2]);
    }
  }
  for (const x of ['Satya', 'Nadella', 'Microsoft', 'SimilarWeb', 'HubSpot', 'ZipRecruiter', 'Facebook', 'Twitter', 'Amazon', 'Nubela', 'SecurityWeek', 'The Next Web', 'Computerworld', 'GitHub']) words.add(x);
  const checks = [...words].filter((w) => w.length > 1).map((w) => ({ w, re: new RegExp(`(?<![A-Za-z])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![A-Za-z])`, 'i') }));
  // short or common words: whole word, exact case
  for (const w of ['Meta', 'Indeed', 'Monster', 'BOSS']) checks.push({ w, re: new RegExp(`(?<![A-Za-z0-9])${w}(?![A-Za-z0-9])`) });
  checks.push({ w: 'X', re: /(?<![A-Za-z0-9_-])X(?![A-Za-z0-9_-])/ });
  return checks;
}
const CHECKS = vendorChecks();
function namesIn(text) {
  return CHECKS.filter((c) => c.re.test(text)).map((c) => `${c.w}: ...${(text.match(c.re).index > 30 ? text.slice(text.match(c.re).index - 30, text.match(c.re).index + 30) : text.slice(0, 60)).replace(/\s+/g, ' ')}...`);
}
const assertNoNames = (text, where) => assert.deepEqual(namesIn(text), [], `${where} shows names`);

function setGlobals(doc, search) {
  globalThis.document = doc;
  globalThis.location = { search };
  globalThis.window = { matchMedia: () => ({ matches: false }), location: globalThis.location };
  delete globalThis.__resurrectVideoMask;
}

async function bootHome(search) {
  const doc = parseHtml(read('public', 'index.html'));
  setGlobals(doc, search);
  const fetched = [];
  globalThis.fetch = async (u) => {
    fetched.push(u);
    const body = read('public', u);
    return { json: async () => JSON.parse(body), text: async () => body };
  };
  await importFresh('public', 'app.js');
  await new Promise((r) => setTimeout(r, 50));
  return { doc, fetched };
}

async function pasteAndResurrect(doc, file) {
  const text = read('examples', 'video', file);
  const box = doc.getElementById('paste');
  const e = await box.dispatch('paste', { clipboardData: { getData: () => text } });
  return { e, box, text, run: () => doc.getElementById('go').click() };
}

// ---- the mask itself ------------------------------------------------------------------

test('maskText: addresses, names, identifiers; FoxAPIs and the sample header untouched', () => {
  assert.equal(maskText('api_endpoint = "https://nubela.co/proxycurl/api/v2/linkedin"'), 'api_endpoint = "https://[old service address]"');
  assert.equal(maskText('Proxycurl shut down: working replacement'), 'The old people-data API shut down: working replacement');
  assert.equal(maskText('It replaces the Proxycurl "Person Profile" call'), 'It replaces the old people-data API "Person Profile" call');
  assert.equal(maskText('in profile.linkedin_url'), 'in profile.social_url');
  assert.equal(maskText('slugFromLinkedin'), 'slugFromSocial');
  assert.equal(maskText('"summary": "Satya Nadella works at Microsoft."'), '"summary": "A sample person works at the vendor."');
  assert.equal(maskText('Follow Microsoft\'s own notice'), 'Follow the vendor\'s own notice');
  assert.equal(maskText('POST https://api.foxapis.com/v1/enrich_person'), 'POST https://api.foxapis.com/v1/enrich_person');
  assert.equal(maskText('X-Resurrect-Sample: 1'), 'X-Resurrect-Sample: 1');
  assert.equal(maskText('combining the metadata'), 'combining the metadata');
  assert.equal(maskText('see api.instagram.com/v1 for details'), 'see [old service address] for details');
});

test('public/video-terms.js is the build output and has a label for every registry entry', () => {
  assert.equal(read('public', 'video-terms.js'), videoTermsJs(registry));
  const r = structuredClone(registry);
  r.apis.push({ ...r.apis[0], id: 'new-entry-without-label' });
  assert.throws(() => videoTermsJs(r), /new-entry-without-label/);
});

test('every page loads the video-mode gate in the head and the masking script', () => {
  const pages = ['index.html', 'examples.html', 'graveyard.html', '404.html', ...registry.apis.map((a) => join('dead', a.id, 'index.html'))];
  for (const p of pages) {
    const html = read('public', p);
    const head = html.slice(0, html.indexOf('</head>'));
    assert.ok(head.includes('<script src="/video-gate.js"></script>'), `${p}: gate`);
    assert.ok(p === 'index.html' ? html.includes('<script type="module" src="app.js"></script>') : html.includes('<script type="module" src="/video-page.js"></script>'), `${p}: masking script`);
  }
  assert.match(read('public', 'app.js'), /applyVideoMode\(/);
  assert.match(read('public', 'styles.css'), /html\.video-pending body \{ visibility: hidden; \}/);
});

// ---- the home page ----------------------------------------------------------------------

test('without ?video=1 the home page shows the names as usual (the check would catch them)', async () => {
  const { doc } = await bootHome('');
  assert.ok(namesIn(visibleText(doc)).length > 0);
});

test('/?video=1: no vendor name on the home page, and links keep video mode', async () => {
  const { doc } = await bootHome('?video=1');
  assertNoNames(visibleText(doc), '/?video=1');
  assert.ok(!doc.documentElement.classList.contains('video-pending'));
  const graveyard = doc.querySelectorAll('a[href]').map((a) => a.getAttribute('href')).filter((h) => /graveyard/.test(h));
  assert.ok(graveyard.length > 0 && graveyard.every((h) => /[?&]video=1/.test(h)), graveyard.join(' '));
});

for (const [file, expect] of [['old-profile-script.py', 'Resurrected'], ['old-search-script.py', 'Stays buried']]) {
  test(`/?video=1 with examples/video/${file}: the paste box and the whole result show no vendor name`, async () => {
    const { doc } = await bootHome('?video=1');
    const { e, box, run } = await pasteAndResurrect(doc, file);
    assert.ok(e.defaultPrevented, 'the paste is taken over');
    assert.ok(box.value.includes('https://[old service address]'), 'the old address line shows the placeholder');
    assertNoNames(box.value, 'the paste box');
    await run();
    const summary = doc.getElementById('summary').textContent;
    assert.match(summary, /^Found 1 call\(s\)/, 'the engine read the real text and found the call');
    assert.ok(visibleText(doc).includes(expect));
    assertNoNames(visibleText(doc), `result for ${file}`);
    // every language tab, too
    for (const tab of doc.querySelectorAll('[data-k]')) {
      await tab.click();
      assertNoNames(visibleText(doc), `result for ${file}, tab ${tab.getAttribute('data-k')}`);
    }
  });
}

// ---- the dead pages ---------------------------------------------------------------------

test('/dead/proxycurl/?video=1: no vendor name on the page or in the sample the button prints', async () => {
  const doc = parseHtml(read('public', 'dead', 'proxycurl', 'index.html'));
  setGlobals(doc, '?video=1');
  const { applyVideoMode } = await import(pathToFileURL(join(root, 'public', 'video-mode.js')).href);
  assert.equal(applyVideoMode(doc), true);
  assertNoNames(visibleText(doc), '/dead/proxycurl/?video=1');
  // the try-it button, answered by the compat route itself in sample mode
  globalThis.fetch = async (url, opts) => onRequest({ request: new Request(`https://scriptsold.com${url}`, opts), env: {}, params: {} });
  await importFresh('public', 'dead', 'try-it.js');
  await doc.querySelector('[data-try-route]').click();
  const body = doc.querySelector('[data-try-body]');
  assert.equal(doc.querySelector('[data-try-status]').textContent, 'Status 200. Recorded sample, not live data.');
  assert.equal(body.hidden, false);
  assert.match(body.textContent, /"full_name": "A sample person"/);
  assertNoNames(visibleText(doc), '/dead/proxycurl/?video=1 after the sample request');
});

test('every /dead/ page with ?video=1 shows no vendor name', async () => {
  const { applyVideoMode } = await import(pathToFileURL(join(root, 'public', 'video-mode.js')).href);
  for (const a of registry.apis) {
    const doc = parseHtml(read('public', 'dead', a.id, 'index.html'));
    setGlobals(doc, '?video=1');
    applyVideoMode(doc);
    assertNoNames(visibleText(doc), `/dead/${a.id}/?video=1`);
  }
});
