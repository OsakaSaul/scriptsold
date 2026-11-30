// Accessibility checks that can be computed (task 18): WCAG 2.1 contrast of the
// CSS colour variables in the dark theme and the light theme, the 360 px layout
// rule, skip links and landmarks on every page, and the live region.
// What cannot be computed (keyboard order in a real browser, screen reader
// speech) is written down in docs/accessibility.md with the date and the method.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { root } from './helpers.js';

const read = (...p) => readFileSync(join(root, ...p), 'utf8');
const css = read('public', 'styles.css');

function vars(block) {
  const out = {};
  for (const m of block.matchAll(/--([a-z0-9-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)) out[m[1]] = m[2];
  return out;
}

function rootBlock(text) {
  const m = text.match(/:root\s*\{([^}]*)\}/);
  assert.ok(m, ':root block not found');
  return m[1];
}

const dark = vars(rootBlock(css));
const lightMedia = css.match(/@media \(prefers-color-scheme: light\)\s*\{\s*:root\s*\{([^}]*)\}/);
const light = { ...dark, ...(lightMedia ? vars(lightMedia[1]) : {}) };

function lum(hex) {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
export function ratio(a, b) {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

// [foreground variable, background variable, minimum ratio, where it is used]
const TEXT = [
  ['fg', 'bg', 4.5, 'body text'],
  ['fg', 'panel', 4.5, 'text in sections'],
  ['fg', 'code-bg', 4.5, 'code, textarea, cards'],
  ['muted', 'bg', 4.5, 'lead and small text'],
  ['muted', 'panel', 4.5, 'small text in sections'],
  ['muted', 'code-bg', 4.5, 'badges, card text'],
  ['orange', 'bg', 4.5, 'links, headings'],
  ['orange', 'panel', 4.5, 'links in sections'],
  ['orange', 'code-bg', 4.5, 'links in cards'],
  ['purple', 'bg', 4.5, 'chip and heading text'],
  ['purple', 'panel', 4.5, 'section headings'],
  ['purple', 'code-bg', 4.5, 'badge text'],
  ['green', 'bg', 4.5, 'resurrected word'],
  ['green', 'panel', 4.5, 'privacy emphasis'],
  ['green', 'code-bg', 4.5, 'alive stamp'],
  ['warn', 'panel', 4.5, 'scheduled badge'],
  ['warn', 'code-bg', 4.5, 'buried stamp'],
  ['stone', 'bg', 4.5, 'struck-through dead word'],
  ['orange-fg', 'orange', 4.5, 'button label'],
  ['on-purple', 'purple', 4.5, 'step number'],
  ['orange-fg', 'orange-hover', 4.5, 'button label on hover'],
];
// non-text: borders that mark a control, and the focus outline (WCAG 1.4.11, 3:1)
const UI = [
  ['ctl', 'code-bg', 3, 'textarea and select border'],
  ['ctl', 'bg', 3, 'ghost button border'],
  ['warn', 'bg', 3, 'focus outline'],
  ['warn', 'panel', 3, 'focus outline in sections'],
];

for (const [name, theme] of [['dark', dark], ['light', light]]) {
  test(`${name} theme: text colours meet 4.5:1`, () => {
    for (const [f, b, min, use] of TEXT) {
      assert.ok(theme[f] && theme[b], `${name}: --${f} or --${b} is not defined`);
      const r = ratio(theme[f], theme[b]);
      assert.ok(r >= min, `${name}: ${use}: --${f} ${theme[f]} on --${b} ${theme[b]} is ${r.toFixed(2)}:1, needs ${min}:1`);
    }
  });
  test(`${name} theme: control borders and focus outline meet 3:1`, () => {
    for (const [f, b, min, use] of UI) {
      assert.ok(theme[f] && theme[b], `${name}: --${f} or --${b} is not defined`);
      const r = ratio(theme[f], theme[b]);
      assert.ok(r >= min, `${name}: ${use}: --${f} ${theme[f]} on --${b} ${theme[b]} is ${r.toFixed(2)}:1, needs ${min}:1`);
    }
  });
}

test('the light theme exists and is chosen by the visitor\'s system setting', () => {
  assert.ok(lightMedia, 'no @media (prefers-color-scheme: light) block with :root variables');
  assert.notEqual(light.bg, dark.bg);
  assert.match(css, /color-scheme:\s*dark light/);
});

test('a 360 px layout rule exists and the textarea and tables cannot force sideways scrolling', () => {
  assert.match(css, /@media \(max-width: 360px\)/);
  assert.match(css, /textarea,\s*select\s*\{[^}]*width:\s*100%/);
  assert.match(css, /table\s*\{[^}]*overflow-x:\s*auto/);
  assert.match(css, /pre\s*\{[^}]*overflow-x:\s*auto/);
});

test('the hero scene is clipped on narrow screens: its ground strip is wider than its box and made index.html scroll sideways at 360 px', () => {
  // Found by measuring in a real browser (scripts/layout-harness.mjs): .ground uses left/right -6%.
  assert.match(css, /\.ground\s*\{[^}]*left:\s*-6%/, 'the rule this test guards has changed; re-measure with scripts/layout-harness.mjs');
  const narrow = css.match(/@media \(max-width: 760px\)\s*\{([\s\S]*?)\n\}/);
  assert.ok(narrow, 'no max-width 760px block');
  assert.match(narrow[1], /\.hero\s*\{[^}]*overflow-x:\s*clip/);
});

test('every page has a language, a skip link that points at an existing id, and a main landmark', () => {
  for (const f of ['index.html', 'examples.html', 'graveyard.html']) {
    const html = read('public', f);
    assert.match(html, /<html lang="en">/, f);
    assert.equal([...html.matchAll(/<main\b/g)].length, 1, `${f}: exactly one main`);
    const skip = html.match(/<a class="skip" href="#([^"]+)"/);
    assert.ok(skip, `${f}: no skip link`);
    assert.ok(new RegExp(`id="${skip[1]}"`).test(html), `${f}: skip target #${skip[1]} does not exist`);
    // the skip link is the first focusable thing in the page
    const firstFocusable = html.slice(html.indexOf('<body>')).search(/<(a|button|input|select|textarea)\b/);
    assert.equal(html.slice(html.indexOf('<body>')).slice(firstFocusable).startsWith('<a class="skip"'), true, `${f}: skip link is not first`);
  }
});

test('the result area is a polite live region that takes focus, and the page shows a focus outline', () => {
  const html = read('public', 'index.html');
  assert.match(html, /<section id="result" aria-live="polite"[^>]*tabindex="-1"/);
  assert.match(read('public', 'app.js'), /res\.focus\(\)/);
  assert.match(css, /:focus-visible[^{]*\{[^}]*outline:\s*3px solid/);
});

test('page order follows the visual order: no positive tabindex anywhere', () => {
  for (const f of ['index.html', 'examples.html', 'graveyard.html']) {
    assert.ok(!/tabindex="[1-9]/.test(read('public', f)), f);
  }
  assert.ok(!/tabindex['"]?\s*[:=]\s*['"]?[1-9]/.test(read('public', 'app.js')));
});
