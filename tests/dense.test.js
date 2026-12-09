// T3538: the graveyard rows (public/dense.css, the Sunset Watch palette) meet WCAG 2.1 contrast in both themes,
// and the stylesheet keeps out the decoration the rest of the site uses (no gradients, glows or shadows).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { root } from './helpers.js';

const css = readFileSync(join(root, 'public', 'dense.css'), 'utf8');
const vars = (block) => Object.fromEntries([...block.matchAll(/--(d-[a-z]+):\s*(#[0-9a-fA-F]{6})\s*;/g)].map((m) => [m[1], m[2]]));
const light = vars(css.match(/^\.dense\s*\{([^}]*)\}/m)[1]);
const dark = { ...light, ...vars(css.match(/@media \(prefers-color-scheme: dark\)\s*\{\s*\.dense\s*\{([^}]*)\}/)[1]) };
const lum = (hex) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const PAIRS = [
  ['d-fg', 'd-bg', 4.5, 'text'], ['d-fg', 'd-hover', 4.5, 'text on a hovered row'], ['d-muted', 'd-bg', 4.5, 'status and dates'],
  ['d-muted', 'd-hover', 4.5, 'status on a hovered row'], ['d-amber', 'd-bg', 4.5, 'link-check flag'],
  ['d-red', 'd-bg', 3, 'ended dot'], ['d-amber', 'd-bg', 3, 'scheduled dot'], ['d-blue', 'd-bg', 3, 'moved dot'], ['d-focus', 'd-bg', 3, 'focus outline'],
];
for (const [name, t] of [['light', light], ['dark', dark]]) {
  test(`dense.css ${name} theme: every pair meets its contrast`, () => {
    for (const [f, b, min, use] of PAIRS) {
      assert.ok(t[f] && t[b], `${name}: --${f} or --${b} missing`);
      assert.ok(ratio(t[f], t[b]) >= min, `${name}: ${use}: ${t[f]} on ${t[b]} is ${ratio(t[f], t[b]).toFixed(2)}:1, needs ${min}:1`);
    }
  });
}
test('dense.css has no gradients, glows, shadows or animation', () => {
  const rules = css.replace(/\/\*[\s\S]*?\*\//g, '');
  assert.ok(!/gradient|box-shadow|text-shadow:(?!\s*none)|animation|@keyframes/.test(rules));
});
