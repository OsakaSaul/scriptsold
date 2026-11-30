# Afterlife run log (2026-11-30)

Written by the agent from the commands it ran and their output. Not a chat export. Commit ids are from `git log`; see submission/kiro-usage.md, "The afterlife spec".

## Test counts after each commit (`npm test`, all passing)

| After | Tests |
|---|---|
| 71b6b4a (before A1) | 164 |
| 6b22e50 A1 | 169 |
| a5a713c A2 | 179 |
| db9bf34 A3 | 275 |
| b77366f A4 | 282 |
| 1d9e26d A5 | 291 |
| 62a5a7f A6 | 302 |
| fe791ff copy | 303 |
| 6ee65ca A7 | 311 |
| 07a21e6 A8 | 311 |
| be05edc 404, copy, sign-up links | 319 |

Failures seen on the way, before the commit that fixed them:
- A1: the browser copy of the engine was stale after a registry edit (fixed by `npm run build`).
- A2: a test meant to show a mapped-flag mismatch could not fail, because the engine reads the same registry; the test was removed.
- A3: "shut down" was found in a moved entry's page; it came from the registry summary quoting the vendor. The test was narrowed to the title and heading, where the rule applies.
- A4: four pages showed a bare underscore; engine notes were escaped without the code-element rule. Fixed.
- A6: a test stripped `//` inside a string literal as if it were a comment. Fixed.
- A7: the graveyard summary showed a bare underscore, and a path test assumed forward slashes on Windows. Fixed.

## Engine checks (A2, A4)

- 117 example calls (39 endpoints, 3 languages), each found by the engine exactly once as the right entry and endpoint with the right mapped flag.
- Code blocks on the pages: 88 JavaScript blocks import cleanly and 88 Python blocks compile (A4). After the Alexa page stopped showing revived code (fe791ff): 86 and 86. Python batch: about 150 to 400 ms per run in one process.

## 360 px layout (A8, scripts/layout-harness.mjs in headless Microsoft Edge)

- First run: Proxycurl, x-v11-help-configuration and instagram-legacy-api scrolled sideways (scrollWidth 385, 380 and 451 against clientWidth 345).
- After the fix: 25 pages x 2 colour schemes = 50 runs, 0 with page-level overflow. The home page reports its hero ground strip, which is clipped on purpose.

## Sizes and times (A8)

- The Proxycurl page is 108,281 bytes, and the 22 pages total 296,169 bytes.
- The full `npm test` took about 5.4 s (duration_ms 5420), and `npm run build` about 1.5 s.

## Deploys

- 06:12 UTC (A9), then 06:24 UTC (404, copy, sign-up links). Both were run with `npm run deploy`, and the script's own check passed on https://scriptsold.pages.dev.
- Live checks on https://scriptsold.com and https://scriptsold.pages.dev are in afterlife-a9-live-check.md. After the second deploy, on both addresses:
  - /dead/nope/, /nope and /dead/proxycurl/nope.html answered 404 with the new page.
  - The site pages answered 200.
  - The sample route answered 200 with `"sample": true`.
  - A real pointer click on the Proxycurl try-it button sent one sample request and showed "Status 200. Recorded sample, not live data."
  - The FoxAPIs sign-up link answered 302 to /trial/ and the sign-in link 308 to /login/, both ending at 200 with `from` and `return` kept.
