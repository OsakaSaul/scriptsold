# Task 18 run log (accessibility pass)

What this file is: a log written by the coding agent at the end of the run, from the commands it ran and their output. It is not an export of the Kiro chat and not a Kiro-generated transcript; that export has to come from the Kiro IDE itself. The two PNG files next to it are real renders made during the run.

Date: 2026-11-30. Repository: scriptsold, branch main.

## Order of work

1. `git stash`, `git pull --rebase`, `git stash pop`: the unfinished task 18 edits survived. Note: the skip-link edit in `scripts/build-site.mjs` was swept into the earlier "Kiro: deploy fix" commit (3a93969), because that commit staged the whole file.
2. Wrote `tests/a11y.test.js` before changing any CSS. It failed on: no `--ctl`, `--on-purple`, `--orange-hover`; no light theme; no skip link on `examples.html`.
3. Computed the real contrast ratios of the existing dark palette. All text pairs passed (5.32:1 to 17.71:1). The control border failed: 1.96:1 on the field background, 1.89:1 on the page (needs 3:1).
4. Added the light theme, the `--ctl` colour, theme variables for the step number and button hover, and the skip link on `examples.html`. a11y tests passed.
5. First screenshot attempt (headless Edge, `--window-size=360`) was discarded: the "light" capture was identical to the dark one, and the page looked cut off at the right edge. Headless windows have a minimum layout width, so the capture could not be trusted.
6. Built a harness (`scripts/layout-harness.mjs`) that loads each page in an iframe exactly 360 px wide and reads `scrollWidth` against `clientWidth`.
   - Measured before the fix: `index.html` scrollWidth 355 vs clientWidth 345 (iframe scrollbar included), page scrolls sideways. `examples.html` and `graveyard.html`: no overflow.
   - Cause: `div.ground` in the hero scene (`left: -6%; right: -6%`).
7. Fix: `.hero { overflow-x: clip }` inside the `max-width: 760px` block. Measured again: no page-level overflow on all three pages, in the browser's own scheme (dark) and with the light palette forced, including after resurrecting an example.
8. Added a regression test for the clip rule. Rewrote `docs/accessibility.md` from the measured numbers; the first draft had estimated contrast values and a wrong "no sideways scrolling" claim.
9. `npm run build`: clean. `npm test`: 150 tests, 150 pass, 0 fail.

## Evidence files

- `task18-index-360px-after-resurrect-dark.png` and `task18-index-360px-after-resurrect-light-forced.png`: `index.html` in a 360 px iframe after "Resurrect" was pressed on the first example, scrolled to the result. The measurement text at the top right of each image comes from the harness and reads `PAGE_OVERFLOW=false`.
- The light image uses a test server that rewrites `@media (prefers-color-scheme: light)` to `@media all`. The test browser's own preference is dark, so the real media query match was not exercised.

## Not done

Screen reader check, hand keyboard walk-through, reduced-motion run, zoom and touch checks. See section 4 of `docs/accessibility.md`.
