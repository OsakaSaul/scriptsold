import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { data, root } from './helpers.js';
import { pageUrls, sitemapXml, robotsTxt, WORKER_PATHS } from '../scripts/sitemap.mjs';
import { graveyardPage } from '../scripts/build-site.mjs';
import { PAGES } from './pages.js';

const { registry } = data;
const origin = JSON.parse(readFileSync(join(root, 'data', 'site.json'), 'utf8')).origin;
const read = (...p) => readFileSync(join(root, ...p), 'utf8');
const xml = read('public', 'sitemap.xml');
const all = [...xml.matchAll(/<loc>([^<]*)<\/loc>/g)].map((m) => m[1]);
// The pages of the Worker on the same host have no file here; everything else must have one.
const worker = WORKER_PATHS.map((p) => origin + p);
const locs = all.filter((u) => !worker.includes(u));

// The public file for a sitemap URL, the way Cloudflare Pages serves it.
function fileFor(url) {
  const path = url.slice(origin.length);
  if (path === '/') return 'index.html';
  if (path.endsWith('/')) return join(path.slice(1), 'index.html');
  return `${path.slice(1)}.html`;
}

test('the committed sitemap equals the build output', () => {
  assert.equal(xml, sitemapXml(origin, registry));
  assert.equal(read('public', 'robots.txt'), robotsTxt(origin));
});

test('the URL set equals the built pages: home, examples, graveyard and one per entry (28 today)', () => {
  assert.equal(registry.apis.length, 25);
  assert.equal(locs.length, 28);
  assert.deepEqual(locs, pageUrls(origin, registry));
  assert.deepEqual(locs.map((u) => fileFor(u).replace(/\\/g, '/')).sort(), [...PAGES].sort());
  assert.equal(new Set(locs).size, locs.length);
});

test('the pages of the Worker stand in the sitemap once, and none of them has a file here', () => {
  assert.deepEqual(all.filter((u) => worker.includes(u)), worker);
  assert.equal(new Set(all).size, all.length);
  for (const u of worker) assert.ok(!existsSync(join(root, 'public', fileFor(u))), `${u} has a file here too`);
});

test('every URL is absolute https on the origin and its file exists', () => {
  for (const u of locs) {
    assert.ok(u.startsWith(`${origin}/`), u);
    assert.ok(existsSync(join(root, 'public', fileFor(u))), `${u} has no file`);
  }
});

test('the sitemap is well-formed, plain, and has no lastmod', () => {
  assert.match(xml, /^<\?xml version="1\.0" encoding="UTF-8"\?>\n<urlset xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9">\n/);
  assert.ok(xml.endsWith('</urlset>\n'));
  assert.ok(!/lastmod|changefreq|priority/.test(xml));
  // every tag opens and closes in order
  const stack = [];
  for (const t of xml.replace(/<\?[^>]*\?>/, '').matchAll(/<(\/?)([a-z]+)[^>]*>/g)) {
    if (t[1]) assert.equal(stack.pop(), t[2], 'tag order');
    else stack.push(t[2]);
  }
  assert.equal(stack.length, 0);
  assert.equal((xml.match(/<url>/g) || []).length, 28 + worker.length);
  assert.ok(!/&(?!amp;|lt;|gt;|quot;|apos;)/.test(xml));
});

test('robots.txt allows everything and names the sitemap once', () => {
  const t = read('public', 'robots.txt');
  assert.equal(t, `User-agent: *\nAllow: /\nSitemap: ${origin}/sitemap.xml\n`);
  assert.ok(!/Disallow/i.test(t));
  assert.equal((t.match(/^Sitemap:/gm) || []).length, 1);
});

test('every page declares a canonical link equal to its sitemap URL', () => {
  for (const u of locs) {
    const f = fileFor(u);
    const html = read('public', f);
    const c = [...html.matchAll(/<link rel="canonical" href="([^"]*)">/g)].map((m) => m[1]);
    assert.deepEqual(c, [u], `${f}: canonical`);
  }
});

test('every entry is linked from the graveyard, and every dead page links back to the graveyard and home', () => {
  const g = graveyardPage();
  assert.equal(read('public', 'graveyard.html'), g);
  for (const a of registry.apis) {
    assert.ok(g.includes(`<a href="/dead/${a.id}/" title=`), `graveyard does not link ${a.id}`);
    const html = read('public', 'dead', a.id, 'index.html');
    assert.ok(html.includes('<a href="/graveyard" '), a.id);
    assert.ok(html.includes('<a href="/" '), a.id);
  }
});

test('every graveyard row has its More link to the page (T3538: rows, not cards)', () => {
  const g = read('public', 'graveyard.html');
  assert.equal((g.match(/class="more g-more"/g) || []).length, registry.apis.length);
});
