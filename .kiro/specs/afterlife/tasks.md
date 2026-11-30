# Implementation Plan: Afterlife

Stage 3 of 3. Approved on 2026-11-30: all 16 tasks, the A1 amendment, DD9 and DD10, plus one addition: the Alexa registry mapping is kept and marked "unverified: endpoint not in the published contract" (A1, A3). Requirements: requirements.md (commit 0f65961). Design: design.md (commit d6b9b37, with the G1 result).

Each task is sized for one run and ends the same way: `npm test` and `npm run build` pass, a commit whose message starts "Kiro: afterlife task <id>" (no co-author line for any other tool), a push to main, and the box ticked here. The two hooks in .kiro/hooks run on saves (the secrets scan, and `npm test` on a saved JavaScript file under src, functions, scripts or tests).

Order: Part A (all 22 pages), then Part B (two routes), then Part C (evidence). **After A9 the site is deployed and complete without Part B.** If time runs short, stop there; Part B and C can follow or be cut. The submission closes December 4, 2026, 2:00 pm Pacific (December 5, 7:00 am in Japan).

## Part A: pages (22 pages, sitemap, try-it box)

- [x] A1. Data files and shared helpers, no change in behaviour
  - Add `data/site.json` (`{"origin": "https://scriptsold.com"}`) and `data/compat-routes.json` with two Proxycurl rows (person_profile and work_email, `prefix: ""`, `sample: true`) and a `dropped` list holding one row: alexa-awis/url_info, reason "FoxAPIs's published contract at https://foxapis.com/openapi.json does not list POST /v1/brand/similarweb/domain", source that address, checked 2026-11-30.
  - Move `esc`, `rich`, `loadLinkCheck` and the link-flag wording from scripts/build-site.mjs to `scripts/page-parts.mjs`; build-site.mjs imports them. The graveyard page output must stay byte-identical.
  - Test (tests/compat-routes-data.test.js): the origin is https with no trailing slash; every route row names a registry endpoint that has a mapping; every `sample: true` row has a recorded fixture; every `dropped` row names a registry endpoint with a mapping and has a source URL and a date; no endpoint is both routed and dropped.
  - In data/registry.json add `mapping.verification` to alexa-awis/url_info only: `{ "status": "unverified", "note": "unverified: endpoint not in the published contract", "source": "https://foxapis.com/openapi.json", "checked_on": "2026-11-30" }`. The mapping itself is unchanged. Test: the only mapping that carries `verification` is that one, and it has a note, an https source and a date.
  - Amend requirement 11.1 to list data/compat-routes.json and data/site.json among the allowed sources, plus the `verification` and `dropped` sources, and add requirement 2.5: a mapping that carries `verification` shows its note, source and date before the code (flagged in the commit message).
  - _Requirements: 1.2, 8.1, 10.1, 11.1_

- [x] A2. Example call, titles, and the engine consistency check
  - In `scripts/dead-pages.mjs`: `exampleCall(api, endpoint, lang)` (the fixed templates of design A1), `titleFor(entry)` (requirement 2 table), `partialNotice(entry)`, `assertDetected(registry, catalog)`.
  - Tests (tests/dead-pages-model.test.js): golden strings for Proxycurl person_profile in the three languages; `titleFor` for all 22 entries against the table (4 ended and mapped, 11 ended and unmapped, 1 + 1 scheduled, 2 + 3 moved) and "shut down" appears only for ended; the 117 template cases (39 endpoints, 3 languages) are each found exactly once as the right entry and endpoint with the right mapped flag; a registry change that breaks detection makes the test, and the build, fail with the entry and endpoint named; a parameter name that is not a valid identifier fails with its name.
  - _Requirements: 2.1, 2.2, 2.3, 4.1, 4.3, 5.4, 13.1_

- [x] A3. Page renderer, part 1: head, title, status, source
  - `pageModel` and `renderPage` produce the document head (CSP without inline script, viewport, title, description from `summary`, canonical from data/site.json, stylesheet at `/styles.css`), the skip link, one `<main>`, the `<h1>`, the Partial notice, the Unverified notice (the note, the source link and the date, for any entry whose mapping carries `verification`), "What ended and when" (status word, date, summary, source link with read date in a new tab, link-check flag, ambiguity warning) and the footer with the exact disclaimer.
  - `buildDeadPages()` writes public/dead/<id>/index.html for every entry; build-site.mjs calls it. Commit the 22 pages.
  - Tests (tests/dead-pages.test.js, generated from the registry): file exists; title and heading; description; status word, date, summary; source link attributes and read date; link-check flag when the report has one; disclaimer; `lang`, viewport, skip link first and pointing at an existing id, one `<main>`; no inline script; a stale-page test (committed pages equal the build output).
  - _Requirements: 1.1, 1.2, 1.3, 1.5, 2.1 to 2.4, 3.1 to 3.5, 11.3, 12.1_

- [x] A4. Page renderer, part 2: old call and revived code
  - One `<details>` per endpoint (open for the first mapped endpoint): method, host, path, parameter names, provenance sentence (`oldPathStatus` or "The registry records no provenance for this path."), the example call in three languages labelled "Example call built from the registry"; for a mapped endpoint the engine's rewritten example per language plus the standalone JavaScript and Python snippets, the credits line and the verified FoxAPIs link when one exists; for an unmapped endpoint the reason unchanged, the example with the engine's marker and no FoxAPIs URL.
  - Tests: provenance text per endpoint (27 of 39 use the fixed sentence); code in the page equals what the engine returns; no key and no FoxAPIs URL on unmapped endpoints; `$FOXAPIS_KEY` used and no key shown; every JavaScript block passes an import check and every Python block compiles (one batched Python process; report the run time).
  - _Requirements: 4.1 to 4.3, 5.1 to 5.5, 13.1_

- [x] A5. Page renderer, part 3: fields, price, route statement, try-it markup
  - Fields section per mapped endpoint: the `fieldRows` table with null reasons and a counted line, or the `rawNote` with "No field table is claimed." plus any null rows. Credits only through `creditsText` on the snapshot; no typed amounts.
  - A "Compat route" line per mapped endpoint, chosen from data/compat-routes.json: routed with sample, live-only, mapped but no route built, or dropped (the sourced reason from `dropped`). Entries whose routed endpoint has a sample get the try-it section (button with `data-try-route`, the "recorded sample, not live data" text, an `aria-live` output region, a `<noscript>` curl command on the origin from data/site.json); every other entry gets the matching statement (requirement 7.6).
  - Minimal `.dead-*` rules in public/styles.css using only existing colour variables.
  - Tests: fields section equals `fieldRows` or `rawNote`; counted line is right; credits text equals `creditsText`; no currency amount and no typed credit amount on any page; only Proxycurl has the box (1 of 22); the statement matches the route table for every entry; the Alexa page carries the dropped reason and its source and date; underscores appear only inside code elements; a11y contrast tests still pass.
  - _Requirements: 6.1 to 6.4, 7.1, 7.3, 7.5, 7.6, 11.2, 11.4_

- [x] A6. The try-it script
  - `public/dead/try-it.js`, about 40 lines: reads `data-try-route`, refuses anything not starting with `/compat/` or containing `//` or `:`, sends one GET with `X-Resurrect-Sample: 1` and no other header, prints the status and the body with `textContent`, shows the `detail` on an error including 429, never retries. Wire it into pages that have the box only.
  - Tests (tests/try-it.test.js): the file holds exactly one `fetch(`, no XHR, beacon, WebSocket or EventSource; run against the fake DOM used in tests/ui.test.js it prints a 200 sample (with the sample label), a 429 and a network error, makes exactly one request per click, and sends no visitor text; the CSP on the page stays without inline script and third-party loads.
  - _Requirements: 7.1 to 7.4, 7.7, 7.8, 12.2, 12.3_

- [x] A7. Sitemap, robots.txt, canonical links, graveyard links; adapt existing tests
  - `scripts/sitemap.mjs`: `pageUrls`, `sitemapXml` (no `lastmod`), `robotsTxt` (`User-agent: *`, `Allow: /`, one `Sitemap:` line). URLs: `/`, `/examples`, `/graveyard`, then `/dead/<id>/` for every entry (25 today), on the origin from data/site.json. Add `rel="canonical"` to index, examples and graveyard (generated and static). Graveyard cards link to `/dead/<id>/`; every dead page links back to the graveyard and home.
  - Adapt, minimally: tests/landing.test.js (a `<link rel="canonical">` is not loading from another site; the origin joins the allowed https links), tests/site.test.js and tests/a11y.test.js (page lists come from `tests/pages.js`, so the 22 pages get the disclaimer, copy, performance-claim, skip-link, `main`, `lang` and `tabindex` checks).
  - Tests (tests/sitemap.test.js): the URL set equals the built pages; well-formed XML; no `lastmod`; every URL's file exists; robots.txt content; every canonical equals its sitemap URL; every entry is linked from the graveyard.
  - _Requirements: 1.4, 8.1 to 8.4, 11.4, 12.1_

- [x] A8. Whole-site checks and measurements
  - Run the layout harness (scripts/layout-harness.mjs, extended to take `p=dead/proxycurl` and `p=dead/bing-search`) at 360 px in both colour schemes: no page-level sideways scroll; report the page size of the Proxycurl page and the total of public/dead; check the Python batch run time and the full `npm test` time. Fix what the measurements show (for example `overflow-x` on code blocks).
  - Add the dead pages to docs/accessibility.md "checked" list with the method and what was not checked.
  - _Requirements: 12.1, 13.4_

- [x] A9. Deploy Part A and check it live, then update the docs. **Safe stopping point.**
  - `npm run deploy`. Then, on https://scriptsold.pages.dev and, reported separately and not assumed, on https://scriptsold.com: `/dead/proxycurl/` answers 200 and `/dead/proxycurl` answers a redirect to it; `/dead/alexa-awis/` answers 200; `/sitemap.xml` and `/robots.txt` answer 200 with sensible content types and 25 URLs; the Proxycurl try-it request (the same GET the button sends) returns 200 with `"sample":true`; the live-only and unrouted pages show their statements. Report the status codes.
  - Update README (pages, sitemap, the try-it box, the origin) and submission/devpost.md "What it does"; commit the deploy status lines separately, as before.
  - _Requirements: 1.1, 7.1, 8.1, 12.2_

## Part B: two live-only pass-through routes (Crunchbase v3, FullContact v2 company)
**Cut on 2026-11-30 by the owner. B1 to B6 will not be done.** The owner's reason, as given: "the replacement endpoint is an asynchronous full report (about 5 minutes, HTML), so an old-shape route cannot be honest; the pages state this".
What the repository's own sources say, recorded so the reason is not read as more than it is: https://foxapis.com/openapi.json (v1.5.0, read 2026-11-30) describes POST /v1/get_company_snapshot as "the short company snapshot" and "Async: 202 + poll GET /v1/jobs/{job_id}". It gives no duration and no HTML field for that endpoint; "about 8 minutes" and `report_html` appear there only for other endpoints. The Crunchbase and FullContact pages state the asynchronous part (the registry note: "a written company snapshot (async: 202, then poll), not ... fields") and say "Mapped, but no compat route has been built." They do not state a duration or HTML.

- [ ] B1. CUT (2026-11-30, see above). One handler, many routes, with Proxycurl unchanged (DD8)
  - Add `src/compat/routes.js` (descriptors built from data/compat-routes.json and the registry; patterns derived from `/compat` + prefix + `oldPath`, Proxycurl keeping its two lenient patterns) and `src/compat/handler.js` (`createHandler({ fetch, limiter, routes, timeoutMs })`, one shared limiter, the check order of design B1). `functions/compat/[[path]].js` becomes thin wiring. Extend the `bundle-data.js` generator to include the route table, the API entries the routes need and the fixtures. Delete src/compat/fixtures.js.
  - Gate: **tests/compat.test.js must pass unchanged** (`git diff tests/compat.test.js` empty). If it cannot, revert the refactor and say so; B3 and B4 are then added in the old style.
  - Tests (tests/functions-imports.test.js): nothing under functions/ or src/compat/ imports from `node:` or from src/node.js.
  - _Requirements: 10.1, 10.8, 10.9, 13.4_

- [ ] B2. CUT (2026-11-30, see above). Shared behaviour: status mapping, timeout test, sample refusal
  - DD9: 400 to 422, 402 and 403 to 402, 404 to 404, 503 to 502 with the upstream Retry-After; 401, 429, 5xx and timeouts as today. Injected `timeoutMs` so the timeout path is tested (it has no test today). For a route without a recorded sample, `X-Resurrect-Sample: 1` answers 501 in the common error shape before the key check and before any upstream call, even with a key.
  - Tests (in tests/compat-routes.test.js, using a descriptor with `sample: null`): each mapped status; the 502 on timeout with Retry-After; the 501 refusal with and without a key and no upstream call; the limiter shared across routes; Cache-Control no-store on every response; only api.foxapis.com contacted; the key never logged (console spied).
  - _Requirements: 10.2a, 10.3, 10.4, 10.5, 13.2_

- [ ] B3. CUT (2026-11-30, see above). Crunchbase v3 route (live-only, asynchronous)
  - Route row (`prefix: "/crunchbase-v3"`, `sample: false`) for `GET /compat/crunchbase-v3/v3.1/organizations/{permalink}`. Inputs `domain` or `name` forwarded to POST /v1/get_company_snapshot; neither present gives 422 with no upstream call (our rule, stated in the README). Key from `Authorization: Bearer` only.
  - Async per design B3: read `job_id` from the 202 body (502 if absent); poll GET /v1/jobs/{job_id} every 2 s within 25 s; `status` `done` returns the job body unchanged with `_resurrect`; `failed` or `error` gives 502; other statuses keep polling; budget exhausted gives 202 with `Retry-After: 5` and the job id in `_resurrect`; `?job=<id>` polls once, id checked against `^[A-Za-z0-9_-]{1,64}$`; the POST is never repeated.
  - Tests with SYNTHETIC bodies (named as such): 202 then done; 202 without a job id; failed; unknown status until budget; 202 on budget exhaustion with a short injected budget; `?job=` with a valid and an invalid id (no upstream call for the invalid one); 422 with no upstream call; the result equals the upstream body plus `_resurrect`; no second POST.
  - _Requirements: 9.5, 10.1, 10.4 to 10.7, 10.9, 13.2, 13.3_

- [ ] B4. CUT (2026-11-30, see above). FullContact v2 company route
  - Route row (`prefix: "/fullcontact-v2-company"`, `sample: false`) for `GET /compat/fullcontact-v2-company/v2/company/lookup`; the old `domain` parameter is used as is, `name` also accepted. Same behaviour and tests as B3 through the shared handler.
  - Regenerate the pages: the Crunchbase and FullContact pages now carry the live-only statement and the `Compat route` line from the table; page tests are updated for the new rows (1 box of 22 still).
  - _Requirements: 7.6, 9.1, 9.4, 10.1, 13.1, 13.2_

- [ ] B5. CUT (2026-11-30, see above). README and the pages' plain statements
  - README: the routes and their paths, the limits (100 KB, 30 per 10 minutes per IP held per server instance, shared across routes), the two inputs rule, "live-only: no sample until real responses are captured", Alexa dropped and why (with source and date), and the assumptions: the job id key name `job_id`, the failure status names, whether polling costs credits, and that Pages Functions follow the Workers limits. The live path has not been run against the real FoxAPIs API.
  - _Requirements: 9.4, 10.5, 10.6, Out of scope_

- [ ] B6. CUT (2026-11-30, see above). Deploy Part B and check it live
  - `npm run deploy`. On the published site check, without sending a real key to any complete request: the sample header on each live-only route answers 501; no Authorization answers 401; a fake bearer with neither `domain` nor `name` answers 422 (no upstream call is made); an unknown path answers 404; every response has `Cache-Control: no-store`. Report the status codes. Commit the deploy status lines.
  - _Requirements: 10.2a, 10.3, 10.4_

## Part C: evidence

- [x] C1. Kiro evidence for the afterlife spec
  - Update submission/kiro-usage.md (commits table for this spec, what the openapi.json read settled and what it did not, the Alexa mapping that rests on the catalog snapshot alone, the unverified job-body names, the pages and routes that were not run against real FoxAPIs), submission/devpost.md, and the run logs under .kiro/logs (written by the agent, not chat exports, as before). Keep tests/submission.test.js passing, including the check that every commit id cited exists and starts with "Kiro:".
  - _Requirements: 13.4_

## Follow-up outside this spec (needs the owner)

- Capture one real response from get_company_snapshot (and its 202 body) with your own key, to confirm the unverified job-body names and to record fixtures, so the two live-only routes can gain sample mode. Not scheduled here.
- Decide whether the registry's Alexa mapping should stay, since the published contract does not list its endpoint.

## Requirement coverage

| Requirement | Tasks |
|---|---|
| 1 One page per entry | A1, A3, A7, A9 |
| 2 Honest titles | A2, A3 |
| 3 What ended and when | A3 |
| 4 Old call | A2, A4 |
| 5 Revived code | A2, A4 |
| 6 Fields and price | A5 |
| 7 Try-it box | A5, A6 (B4 cut) |
| 8 Sitemap | A1, A7, A9 |
| 9 Choosing routes | A1 (B3 to B5 cut) |
| 10 Route behaviour | none: B1 to B6 cut |
| 11 Facts and copy | A1, A3, A5, A7 |
| 12 Accessibility, privacy | A3, A6, A7, A8 |
| 13 Tests | every task |
