import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { data, root } from './helpers.js';
import { buildDeadPages, renderPage, titleFor, partialNotice, DISCLAIMER } from '../scripts/dead-pages.mjs';
import { esc, rich, loadLinkCheck, loadSite } from '../scripts/page-parts.mjs';

const { registry, catalog } = data;
const origin = loadSite().origin;
const linkCheck = loadLinkCheck();
const deadDir = join(root, 'public', 'dead');
const built = buildDeadPages({ write: false, registry, catalog, linkCheck, origin });

const visibleText = (html) => html
  .replace(/<head>[\s\S]*?<\/head>/, '')
  .replace(/<code>[\s\S]*?<\/code>/g, '')
  .replace(/<[^>]*>/g, ' ');

test('there is one page per registry entry and nothing else under public/dead', () => {
  assert.equal(registry.apis.length, 22);
  const dirs = readdirSync(deadDir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort();
  assert.deepEqual(dirs, registry.apis.map((a) => a.id).sort());
});

test('committed pages equal what the build produces (stale-page test)', () => {
  for (const [id, html] of built) {
    const p = join(deadDir, id, 'index.html');
    assert.ok(existsSync(p), `${p} is missing (run npm run build)`);
    assert.equal(readFileSync(p, 'utf8'), html, `public/dead/${id}/index.html is stale (run npm run build)`);
  }
});

for (const entry of registry.apis) {
  const html = built.get(entry.id);
  const title = titleFor(entry);

  test(`${entry.id}: head, title, heading, description, canonical`, () => {
    assert.match(html, /^<!doctype html>\n<html lang="en">/);
    assert.ok(html.includes('<meta name="viewport" content="width=device-width, initial-scale=1">'));
    assert.ok(html.includes(`<title>${esc(title)}</title>`));
    assert.ok(html.includes(`<h1>${esc(title)}</h1>`));
    assert.equal((html.match(/<h1>/g) || []).length, 1);
    assert.ok(html.includes(`<meta name="description" content="${esc(entry.summary)}">`));
    assert.ok(html.includes(`<link rel="canonical" href="${origin}/dead/${entry.id}/">`));
    assert.ok(html.includes('<link rel="stylesheet" href="/styles.css">'));
    assert.ok(html.includes("default-src 'self'; style-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'none'"));
  });

  test(`${entry.id}: status word, date, summary, source link, read date`, () => {
    const date = entry.date ? ` ${esc(entry.date)}` : '';
    assert.ok(html.includes(`<span class="badge ${entry.status}">${entry.status}${date}</span>`));
    if (entry.status === 'moved') assert.ok(html.includes('no end date published'));
    assert.ok(html.includes(rich(entry.summary)));
    const a = html.match(/<a href="([^"]*)" target="_blank" rel="noopener noreferrer"[^>]*>Source notice<\/a>, read ([0-9-]+)\./);
    assert.ok(a, 'source link with new tab and rel');
    assert.equal(a[1], esc(entry.source.url));
    assert.equal(a[2], entry.source.read_on);
    assert.ok(/aria-label="Source notice for [^"]*, opens in a new tab"/.test(html));
  });

  test(`${entry.id}: notices, ambiguity, disclaimer, structure`, () => {
    const partial = html.indexOf('id="h-partial"');
    const unverified = html.indexOf('id="h-unverified"');
    const status = html.indexOf('id="h-status"');
    assert.ok(status > 0);
    const mapped = entry.endpoints.some((e) => e.mapping);
    assert.equal(partial > 0, mapped, 'Partial notice exactly for entries with a mapping');
    assert.equal(partial > 0, partialNotice(entry) !== null);
    const marked = entry.endpoints.some((e) => e.mapping && e.mapping.verification);
    assert.equal(unverified > 0, marked, 'Unverified notice only where the registry marks it');
    if (partial > 0) assert.ok(partial < status);
    if (unverified > 0) { assert.ok(partial < unverified); assert.ok(unverified < status); }
    assert.equal(html.includes('are also used by a live product'), entry.ambiguous === true);
    assert.ok(html.includes(`<p class="disclaimer">${DISCLAIMER}</p>`));
    // skip link is the first link and points at an existing id
    const firstLink = html.match(/<a [^>]*>/)[0];
    assert.match(firstLink, /^<a class="skip" href="#main-content"/);
    assert.ok(html.includes('id="main-content"'));
    assert.equal((html.match(/<main[ >]/g) || []).length, 1);
    const scripts = html.match(/<script[^>]*>/gi) || [];
    // the video-mode gate and entry on every page; the try-it file only on a page with the box
    assert.deepEqual(scripts, ['<script src="/video-gate.js">', '<script type="module" src="/video-page.js">', ...(html.includes('data-try-route') ? ['<script src="/dead/try-it.js" defer>'] : [])]);
    assert.ok(!/<script[^>]*>\s*[^<\s]/i.test(html), 'no inline script');
    assert.ok(!/\son[a-z]+=/i.test(html), 'no inline event handlers');
    assert.ok(html.includes('<a href="/" '), 'link home');
    assert.ok(html.includes('<a href="/graveyard" '), 'link to the graveyard');
  });

  test(`${entry.id}: visible copy has no underscores outside code and no key shape`, () => {
    assert.ok(!visibleText(html).includes('_'), `${entry.id} shows a bare underscore`);
    assert.ok(!/Bearer\s+[A-Za-z0-9]{12}/.test(html));
  });
}

test('the Alexa page says unverified, with the note, the source and the date', () => {
  const html = built.get('alexa-awis');
  const v = registry.apis.find((a) => a.id === 'alexa-awis').endpoints[0].mapping.verification;
  assert.ok(html.includes(v.note));
  assert.ok(html.includes(`href="${v.source}"`));
  assert.ok(html.includes(v.checked_on));
  assert.ok(html.includes('replacement unverified'));
  assert.ok(!html.includes('working replacement'));
});

test('only entries with a mapping and no verification say working replacement', () => {
  for (const [id, html] of built) {
    const e = registry.apis.find((a) => a.id === id);
    const unverified = e.endpoints.some((x) => x.mapping && x.mapping.verification);
    const says = html.includes('working replacement');
    assert.equal(says, e.endpoints.some((x) => x.mapping) && !unverified, id);
  }
});

test('the title and heading say "shut down" only for ended entries (registry summaries may quote the vendor)', () => {
  for (const e of registry.apis) assert.equal(titleFor(e).includes('shut down'), e.status === 'ended');
  for (const [id, html] of built) {
    const e = registry.apis.find((a) => a.id === id);
    const ours = html.match(/<title>(.*)<\/title>/)[1] + html.match(/<h1>(.*)<\/h1>/)[1];
    assert.equal(ours.includes('shut down'), e.status === 'ended', id);
  }
});

test('a link-check flag shows the same line as the graveyard, only for flagged entries', () => {
  const id = 'proxycurl';
  const e = registry.apis.find((a) => a.id === id);
  const lc = { checked_on: '2026-01-02', results: [{ id, status: 'dead', http: 404 }, { id: 'clearbit-logo', status: 'ok' }] };
  const html = renderPage(e, { origin, linkCheck: lc });
  assert.ok(html.includes(`Link check 2026-01-02: the page no longer answers (HTTP 404). The notice was read on ${e.source.read_on}; what is stated above rests on that reading.`));
  const other = renderPage(registry.apis.find((a) => a.id === 'clearbit-logo'), { origin, linkCheck: lc });
  assert.ok(!other.includes('Link check'));
  assert.ok(!renderPage(e, { origin, linkCheck: null }).includes('Link check'));
});

test('registry text is escaped', () => {
  const r = structuredClone(registry);
  r.apis[0].name = 'A<b>"&';
  r.apis[0].summary = 'S<script>x</script>';
  const html = renderPage(r.apis[0], { origin, linkCheck: null });
  assert.ok(!html.includes('<script>x'));
  assert.ok(!html.includes('A<b>'));
  assert.ok(html.includes('A&lt;b&gt;&quot;&amp;'));
});

test('adding or removing an entry adds or removes its page and nothing else changes', () => {
  const dir = mkdtempSync(join(tmpdir(), 'dead-pages-'));
  try {
    buildDeadPages({ write: true, registry, catalog, linkCheck, origin, outDir: dir });
    assert.equal(readdirSync(dir).length, 22);
    const r = structuredClone(registry);
    const gone = r.apis.pop();
    buildDeadPages({ write: true, registry: r, catalog, linkCheck, origin, outDir: dir });
    assert.ok(!existsSync(join(dir, gone.id)));
    assert.equal(readdirSync(dir).length, 21);
    for (const a of r.apis) assert.equal(readFileSync(join(dir, a.id, 'index.html'), 'utf8'), built.get(a.id));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('no dead page names the traffic-data vendor or the endpoint that is not in the contract', () => {
  for (const [id, html] of built) {
    assert.ok(!/similarweb/i.test(html), `${id} names the vendor`);
    assert.ok(!html.includes('/v1/brand/'), `${id} shows the dropped path`);
  }
});
