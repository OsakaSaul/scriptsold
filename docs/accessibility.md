# Accessibility record (task 18)

Checked 2026-11-30 on `index.html`, `examples.html`, `graveyard.html` and the 22 pages under `/dead/<id>/` (added by the afterlife spec, task A8). Target: WCAG 2.1 AA (requirements 7.4 to 7.6). This page separates what a test asserts, what was measured in a real browser, and what was not checked.

## 1. Asserted by `npm test` (tests/a11y.test.js, tests/landing.test.js)

- Contrast, computed from the CSS variables in `public/styles.css`, for the dark theme and the light theme: 21 text pairs at 4.5:1 or more, and the control-border and focus-outline pairs at 3:1 or more.
  - Dark: text pairs range from 5.32:1 (stone on page background) to 17.71:1. Control border on the field background 5.07:1, on the page background 4.88:1.
  - Light: text pairs range from 5.18:1 (orange link on a card) to 17.77:1. Control border 4.82:1 and 5.31:1.
- A light theme exists, chosen by the visitor's system setting (`prefers-color-scheme: light`), and `color-scheme: dark light` is declared.
- A 360 px layout rule exists, the textarea is full width, and tables and code blocks scroll inside their own box.
- The hero scene is clipped on narrow screens (see finding 4).
- Every page has `lang="en"`, exactly one `<main>`, and a skip link that is the first focusable element and points at an id that exists.
- The result area is `aria-live="polite"` with `tabindex="-1"`, and `app.js` moves focus to it.
- No positive `tabindex` anywhere. A visible 3 px focus outline is defined.
- Every control and link has a title and an aria-label that contains its visible text (tests/landing.test.js).
- The same page-level checks (language, one main, skip link first and pointing at an existing id, no positive tabindex, title and aria-label on every control and link, the disclaimer, copy rules) run on all 25 pages, with the 22 dead pages taken from the registry (tests/pages.js). `<summary>` elements are not covered by the title and aria-label test.
- Dead pages: every canonical link equals its sitemap URL, the try-it script makes one kind of request, and field tables carry a caption and column headers (tests/dead-pages*.test.js, tests/try-it.test.js, tests/sitemap.test.js).

## 2. Measured in a real browser (Microsoft Edge, headless, Windows)

Method: `scripts/layout-harness.mjs` loads each page in an iframe exactly 360 px wide and reads `scrollWidth` against `clientWidth` (sideways scrolling is a fail under SC 1.4.10). Not part of `npm test` because it needs Edge. Screenshots are in `.kiro/logs/`.

| Page | Dark (browser's own preference) | Light palette (forced) |
|---|---|---|
| index.html, loaded | no page scroll | no page scroll |
| index.html, after resurrecting an example | no page scroll | no page scroll |
| examples.html | no page scroll | no page scroll |
| graveyard.html | no page scroll | no page scroll |
| all 22 `/dead/<id>/` pages, loaded | no page scroll | no page scroll |

The dead pages were run on 2026-11-30 at 360 px (25 pages, two schemes, 50 runs: 0 page-level overflows). Their largest page, Proxycurl, is 108 KB. Code blocks and tables scroll sideways inside their own box, which SC 1.4.10 allows for code and data tables.

## 3. Findings and fixes

1. Control borders used the decorative line colour: 1.96:1 against the field background in the dark theme. WCAG 1.4.11 asks for 3:1 on the edge of an input. Added `--ctl` (5.07:1 dark, 4.82:1 light) for the textarea, select, ghost buttons and inactive tabs.
2. Requirement 7.5 asks for a light theme; none existed. Added one. Step numbers and the button hover colour were hard-coded and would have failed in it, so they now use variables.
3. `examples.html` had no skip link. Added one.
4. `index.html` scrolled sideways by 10 px at 360 px. The cause was the decorative ground strip in the hero scene (`left: -6%; right: -6%`). It is now clipped under 760 px. The earlier draft of this page said there was no sideways scrolling; that was an assumption and it was wrong.
5. The earlier draft quoted approximate contrast ratios that had not been computed. They are replaced by the computed values above.
6. The first run of the dead pages scrolled sideways on 3 of 22. On the Proxycurl page one inline `<code>` (a long compat path) could not wrap; on `x-v11-help-configuration` and `instagram-legacy-api` the heading held a long unbreakable word. Inline code and the page heading now wrap anywhere (`overflow-wrap: anywhere`). The harness now also reports elements whose content is wider than their box, which is how the heading cause was found.

## 4. Not checked

- Screen reader use (NVDA, JAWS, VoiceOver). No speech output was heard. It is not known whether a polite live region plus a focus move to the same region is announced once or twice.
- A real keyboard walk-through with Tab and Shift+Tab. Order was reasoned from the page source (skip link first, then the page in reading order, no positive tabindex), not tried by hand.
- The real `prefers-color-scheme: light` match. The test browser prefers dark. The light palette was verified by serving the stylesheet with that media query switched to `all`, so the palette is measured but the switch itself is not.
- `prefers-reduced-motion`. The CSS rule exists and is asserted; no browser run with the setting on.
- 200 percent zoom, text-spacing overrides, a touch device, or any browser other than Edge.
- The new `.dead-*` styles only use the existing colour variables, so their text pairs are the ones already asserted. The warning colour on the notice background is not a pair the contrast test lists separately.
- The try-it box in a real browser. Its script is tested against a fake DOM only; the live check is recorded separately (task A9).
- Contrast of text over the hero gradients and the glow around the tombstone. Pairs are checked against flat variable colours only.
