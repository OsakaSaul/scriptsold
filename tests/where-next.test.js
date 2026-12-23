// Row 6308: no dead page is a dead end.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { whereNextSection, loadSuccessors } from '../scripts/dead-pages.mjs';

test('row 6308: the named successor leads; without one the page says so; the check, scan and calendar always follow', () => {
  const s = { apis: { a: { name: 'New API', url: 'https://example.com/new' } }, service_pages: ['a'] };
  const withOne = whereNextSection({ id: 'a', name: 'Old API' }, s);
  assert.match(withOne, /named in Old API's own notice: <a href="https:\/\/example\.com\/new"/);
  assert.match(withOne, /watch\.scriptsold\.com\/service\/a\//);
  const none = whereNextSection({ id: 'b', name: 'Gone API' }, s);
  assert.match(none, /No replacement for Gone API is named in its notice/);
  assert.doesNotMatch(none, /service\/b\//);
  for (const h of [withOne, none]) {
    assert.match(h, /scriptsold\.com\/doomsday/);
    assert.match(h, /scriptsold\.com\/scan\//);
    assert.match(h, /watch\.scriptsold\.com\/calendar\//);
  }
});

test('row 6308: every built dead page has "Where to go now"; every successor link is https', () => {
  const dir = new URL('../public/dead/', import.meta.url);
  const ids = readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
  assert.ok(ids.length >= 20);
  for (const id of ids) assert.match(readFileSync(new URL(`${id}/index.html`, dir), 'utf8'), /<h2 id="h-next">Where to go now<\/h2>/, id);
  for (const s of Object.values(loadSuccessors().apis)) assert.match(s.url, /^https:\/\//);
});
