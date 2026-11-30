# Requirements: Afterlife (one page per dead API, three more compat routes)

Stage 1 of 3 (requirements, then design, then tasks). Approved on 2026-11-30 with the changes listed under "Approved decisions". The steering files in .kiro/steering apply to everything below. Requirement ids are new; the older spec keeps its own (.kiro/specs/resurrect).

## Introduction

Resurrect already finds dead API calls in pasted code. Afterlife adds two things:

1. A static page for every entry in data/registry.json, at /dead/<id>/, that says what ended and when, what the old call looked like, the revived code from the rewrite engine, which fields come back and which come back null and why, and a box that tries the compat route in sample mode.
2. Compat routes for three more dead APIs (Crunchbase v3, Alexa, FullContact v2 company), live mode only for now, with the same error shapes and limits as the Proxycurl route. Sample mode for them is added later, once real FoxAPIs responses have been captured.

Delivery order: Part A (all 22 pages) first, then Part B (the three routes). If time runs short, Part B waits, and Part A must stand on its own.

Pages are generated at build time from data already in the repository. Nothing on a page is written by hand per entry.

## What the repository holds today (these facts shape the requirements)

Read from data/registry.json, data/catalog.snapshot.json, fixtures/ and public/ on 2026-11-30.

| Fact | Value |
|---|---|
| Registry entries | 22: 15 ended, 2 scheduled, 5 moved |
| Endpoints | 39: 10 mapped to FoxAPIs, 29 with a written reason for having no equivalent |
| Entries with at least one mapped endpoint | 7 (proxycurl, clearbit-enrichment, lusha-person-v2, crunchbase-v3, alexa-awis, fullcontact-v2-company, linkedin-open-apis). The other 15 have none. |
| Mapped endpoints with an old-response field map | 1 of 10: Proxycurl person profile (10 fields that come back, 19 that come back null, each with a reason). Clearbit company is a snapshot with 11 null fields and none that come back. The other 8 are `raw`: the FoxAPIs answer is returned unchanged and the registry says no field table is claimed. |
| Old paths with a provenance label | 12 of 39 carry `oldPathStatus`; only 1 of those says "confirmed". 11 say "as remembered", "as commonly called" or "not re-verified". 27 carry no label. 9 of 39 list `oldParams`. |
| Compat routes built | Proxycurl person profile and work email (functions/compat/[[path]].js). Sample mode, live path, 100 KB limit, 30 requests per 10 minutes per IP held in memory per server instance. Error body `{detail, _resurrect: {source, error: true}}`. |
| Recorded real FoxAPIs responses | Two: enrich_person and find_email. None for get_company_snapshot or brand/similarweb/domain. |
| Catalog snapshot credits | enrich_person holds a number (200, edited by hand and marked amended). get_company_snapshot and brand/similarweb/domain hold none. |
| Sitemap, robots.txt | Neither exists in public/. |
| Dead APIs that are ended and mapped | proxycurl (has routes), crunchbase-v3, alexa-awis, fullcontact-v2-company. |

## Glossary

- Entry: one object in `registry.apis` (an API or a group of its endpoints).
- Mapped endpoint: an endpoint in an entry that has a `mapping` to a FoxAPIs endpoint. Unmapped: it has `noEquivalentReason` instead.
- Old call: a call to the dead API, as an example assembled by the build from registry fields.
- Revived code: what the rewrite engine in src/ returns for the old call.
- Compat route: a Pages Function that accepts the old request and answers from FoxAPIs data, described in the older spec (requirement 4).
- Sample mode: the request header `X-Resurrect-Sample: 1`, which answers from a recorded fixture, needs no key and says so in `_resurrect.sample`.
- Partial: a mapping the registry itself marks PARTIAL, or one where fields come back null.

## Requirement 1: One page per registry entry

**User story:** As a developer searching for a dead API's name, I want a page for it, so that I can see what to do.

1.1 WHEN the site is built THE SYSTEM SHALL write public/dead/<id>/index.html for every entry in data/registry.json, served at /dead/<id>/, with `<id>` the registry id unchanged (22 pages today).
1.2 THE BUILD SHALL generate each page only from data/registry.json, data/catalog.snapshot.json, data/link-check.json, data/foxapis-links.json, the recorded fixtures and the engine in src/. No per-entry text is written by hand.
1.3 WHEN an entry is added to or removed from the registry THE BUILD SHALL add or remove its page with no other change.
1.4 THE graveyard page SHALL link every entry to its page. Every dead-API page SHALL link back to the graveyard and the home page.
1.5 THE built pages SHALL be committed, and a test SHALL fail when a committed page differs from what the build produces (as for docs/examples).

## Requirement 2: Honest titles

**User story:** As a reader, I want the title to tell me the truth about the entry, so that I am not told something is shut down, or replaced, when it is not.

Your brief asks for "<API name> shut down: working replacement" on every page. Applied to every entry it would be false for 18 of the 22 (see decision D1). The proposed titles:

| Entry status | Has a mapped endpoint | `<title>` and `<h1>` |
|---|---|---|
| ended | yes (3 entries) | `<API name> shut down: working replacement` |
| ended | yes, and every mapping is marked unverified (1 entry: Alexa) | `<API name> shut down: replacement unverified` |
| ended | no (11 entries) | `<API name> shut down: no FoxAPIs equivalent` |
| scheduled | yes (1) / no (1) | `<API name> ending <date>: working replacement` / `<API name> ending <date>: no FoxAPIs equivalent` |
| moved | yes (2) / no (3) | `<API name> moved: working replacement` / `<API name> moved: no FoxAPIs equivalent` |

2.1 THE SYSTEM SHALL set the page title and heading from this table, with `<API name>` and `<date>` taken from the registry.
2.1a WHEN every mapped endpoint of an entry carries `mapping.verification` THE SYSTEM SHALL end the title with "replacement unverified" instead of "working replacement", because "working" would contradict the Unverified notice (2.5). Added in A2 for the owner to confirm; reverting it is one line in `titleFor`.
2.2 THE SYSTEM SHALL use "shut down" only for entries with status `ended`, because the product rule is never to call something shut down unless its own vendor notice says so.
2.3 WHEN any mapping on the page is Partial THE SYSTEM SHALL show a "Partial replacement" notice before the code, using the registry's own `rawNote` or `oldShapeNote` text, so that "working replacement" is never read as "complete".
2.4 THE meta description SHALL be the entry's registry `summary`.
2.5 WHEN a mapping carries `mapping.verification` (today only alexa-awis/url_info, "unverified: endpoint not in the published contract") THE SYSTEM SHALL show an Unverified notice before the code with the note, a link to `verification.source` and the `checked_on` date, so that no reader takes the replacement as confirmed.

## Requirement 3: What ended and when

3.1 THE SYSTEM SHALL show the entry's status word exactly as the registry has it (ended, scheduled, moved), its date when it has one, and its `summary` text unchanged.
3.2 THE SYSTEM SHALL link the entry's `source.url` in a new tab with `rel="noopener noreferrer"`, and show `source.read_on` as the date the notice was read.
3.3 WHEN data/link-check.json records the entry's link as anything other than ok THE SYSTEM SHALL show the same flag line the graveyard page shows (check date and read date).
3.4 WHEN the entry has `ambiguous: true` THE SYSTEM SHALL show the warning that the same hosts are used by a live product.
3.5 THE SYSTEM SHALL NOT state a reason for the shutdown beyond what the summary says.

## Requirement 4: What the old call looked like

4.1 FOR each endpoint of the entry THE SYSTEM SHALL show the method, the first registry host, the `oldPath`, and the names in `oldParams` when the list exists. Nothing else about the call is shown as fact.
4.2 THE SYSTEM SHALL show the endpoint's `oldPathStatus` text unchanged when it exists, and otherwise the sentence "The registry records no provenance for this path." (27 of 39 endpoints today). It SHALL NOT present an unverified path as confirmed.
4.3 THE SYSTEM SHALL show the example call in curl, JavaScript and Python, assembled by one fixed template per language from the fields in 4.1, and label it "Example call built from the registry". It SHALL NOT contain a key or any parameter value the registry does not hold.

## Requirement 5: Revived code

5.1 FOR a mapped endpoint THE SYSTEM SHALL run the rewrite engine on the example call at build time and show its output: the call replaced in place, and the standalone JavaScript, Python and curl replacement the engine returns.
5.2 FOR an unmapped endpoint THE SYSTEM SHALL show the endpoint's `noEquivalentReason` unchanged, the example call left as it is with the engine's marker comment, and no FoxAPIs URL.
5.3 THE code SHALL read the key from the environment variable FOXAPIS_KEY and SHALL NOT contain a key.
5.4 THE BUILD SHALL fail if the engine does not detect the example call as the same entry and endpoint it was built from.
5.5 WHEN a verified FoxAPIs page exists for the mapped endpoint in data/foxapis-links.json THE SYSTEM SHALL link it; otherwise it SHALL show no link.

## Requirement 6: Fields, and price from the snapshot

6.1 WHEN the mapped endpoint has an old-response field map THE SYSTEM SHALL show every row (old field, FoxAPIs field, rule, basis), with the reason for each null, and a line saying how many fields come back and how many come back null, counted from the rows.
6.2 WHEN the mapped endpoint has no field map THE SYSTEM SHALL show its `rawNote` unchanged and the sentence "No field table is claimed.", and any null rows the registry holds.
6.3 THE SYSTEM SHALL show credits per call only through the same function the result page uses (`creditsText`) on data/catalog.snapshot.json, including its source text. WHEN the snapshot holds no credits THE SYSTEM SHALL say so and point to the pricing page.
6.4 THE pages SHALL contain no typed credit amount and no currency amount.

## Requirement 7: The try-it box

**User story:** As a visitor, I want to see the compat route answer without a key, so that I can judge it before changing my code.

7.1 WHEN the entry has a compat route with a recorded sample (today only Proxycurl) THE SYSTEM SHALL show a button that sends one GET to that route with `X-Resurrect-Sample: 1` and no Authorization header, and show the status, the `_resurrect.sample` label and the JSON body.
7.2 THE request URL SHALL be fixed by the build. THE SYSTEM SHALL NOT send any text, key or address typed or pasted by the visitor, and SHALL NOT fetch any address that is not a fixed path on this site.
7.3 THE box SHALL say before and after the request that the answer is a recorded sample, not live data.
7.4 WHEN the route answers with an error (including 429) THE SYSTEM SHALL show the status and the `detail` text and SHALL NOT retry.
7.5 WITHOUT JavaScript THE page SHALL show the same request as a curl command and say that the button needs JavaScript.
7.6 WHEN the entry has no compat route with a recorded sample THE SYSTEM SHALL replace the box with a statement of why: the `noEquivalentReason`; or "mapped, but no compat route has been built"; or, for a live-only route, a plain statement that the route works only with the visitor's own FoxAPIs key and has no recorded sample yet. It SHALL NOT show a disabled button. With the decisions below, 21 of the 22 pages show a statement and only the Proxycurl page shows the box.
7.7 THE page script SHALL be a separate same-origin file. The content security policy SHALL stay without inline script and without third-party loads.
7.8 THE try-it script SHALL make exactly one kind of request: a GET to a fixed path under /compat/ on its own origin, in sample mode. A test SHALL fail if the script contains any other request (decision D4, confirmed). The content security policy SHALL stay without inline script and without third-party loads.

## Requirement 8: Sitemap

8.1 THE BUILD SHALL write public/sitemap.xml listing the home page, the examples page, the graveyard page and every /dead/<id>/ page, as absolute URLs on the origin https://scriptsold.com (decision D5), kept in one place in the repository, in the form the host serves without a redirect.
8.2 THE sitemap SHALL contain no `lastmod`, because the repository holds no date for when a page last changed.
8.3 THE BUILD SHALL write public/robots.txt with one `Sitemap:` line and no Disallow rule, and each page SHALL declare a `rel="canonical"` link equal to its sitemap URL (decision D5).
8.4 A test SHALL fail when the sitemap's URL set differs from the set of built pages, when it is not well-formed XML, or when a listed URL has no file.
8.5 THE agent SHALL NOT attach the domain or touch DNS (a test already forbids it in the deploy script). WHEN the owner confirms the domain is attached, the README and Devpost wording that says it is not attached SHALL be updated.

## Requirement 9: Choosing three more APIs

**User story:** As the owner, I want the three dead APIs with the best field coverage, so that the extra routes are worth building.

9.1 THE candidate pool SHALL be entries with status `ended` and at least one mapped endpoint that have no compat route yet. Today that is exactly crunchbase-v3, alexa-awis and fullcontact-v2-company.
9.2 THE coverage of a candidate SHALL be the number of old-response fields its field map takes from FoxAPIs (copy, derived, passthrough) over all fields in that map, computed by a script from the registry and printed in the design.
9.3 TODAY none of the three has a field map, so coverage is 0 of 0 for all of them and cannot rank them; the pool equals the number to choose, so all three are chosen (decision D2). WHEN the pool holds more than three entries THE three with the highest coverage SHALL be chosen, and ties SHALL be listed for the owner to break.
9.4 A route SHALL offer sample mode only if a recorded real FoxAPIs response exists for its target endpoint. None exists for the three chosen, so their routes ship live-only now and gain sample mode later, when real responses have been captured (decision D6). Their pages and the README say so plainly.
9.5 THE routes SHALL return the FoxAPIs answer unchanged under `_resurrect`, as work_email does, and SHALL NOT claim an old response shape, unless a sourced field map is first added to the registry.

## Requirement 10: Route behaviour (sample first, then live)

10.1 FOR each chosen API THE SYSTEM SHALL answer under /compat/<id>/ plus the registry's `oldPath`, and answer 404 in the common error shape for any other path.
10.2 FOR an API with a recorded sample, sample mode SHALL be built, tested and published before its live path is started (Proxycurl: done). The three live-only routes have no sample mode.
10.2a WHEN a request to a route without a recorded sample carries `X-Resurrect-Sample: 1` THE SYSTEM SHALL refuse it with an error that says no recorded sample exists, SHALL NOT call FoxAPIs, and SHALL NOT fall through to the live path. A visitor who expects a free answer must never be charged.
10.3 IN sample mode THE SYSTEM SHALL need no key, answer from the recorded fixture, set `_resurrect.sample: true`, `Cache-Control: no-store` and `X-Resurrect-Source: foxapis`, and make no network call.
10.4 ON the live path THE SYSTEM SHALL forward the caller's bearer key to https://api.foxapis.com only, and never store or log it. It SHALL answer, in the Proxycurl route's error shape (`{detail, _resurrect: {source: "foxapis", error: true}}`): 401 for a missing or rejected key, 422 before any call for a missing required input, 404 for an empty result, 429 with Retry-After, and 502 with Retry-After for a timeout or a 5xx.
10.5 THE routes SHALL refuse a body over 100 KB with 413 and limit each IP to 30 requests per 10 minutes with 429 and Retry-After, as the Proxycurl route does. Whether the limiter is shared or per route is decided in the design, and the README states that it is held per server instance.
10.6 WHEN the FoxAPIs endpoint is asynchronous (get_company_snapshot answers 202 and a job to poll; two of the three candidates map to it) THE SYSTEM SHALL NOT keep a request open beyond what the platform allows, SHALL NOT answer 200 for an unfinished job, and SHALL NOT charge twice. How the 202 is returned is a design decision (D7).
10.7 THE response SHALL carry `_resurrect.credits_used` when FoxAPIs reports it.
10.8 THE function code SHALL import only plain data and its own modules, never Node-only loaders (the cause of the failed publish on 2026-11-30). A test SHALL fail when anything under functions/ or src/compat/ imports from `node:` or from src/node.js.
10.9 THE key SHALL be accepted only in `Authorization: Bearer`, never in a query string, even where the old API took it there (for example Crunchbase's `user_key`).

## Requirement 11: Facts, sources and copy

11.1 EVERY statement about an entry's date, status, reason, endpoint, parameter or field SHALL come from a registry field, the catalog snapshot or data/link-check.json. A test SHALL fail when a page holds a date or an outbound link that is not in those files, the repository, or data/foxapis-links.json (plus the two fixed FoxAPIs pages for the free key and pricing). Also allowed as sources: data/compat-routes.json (routes, and the `dropped` rows with their reason, source and date), data/site.json (the origin) and `mapping.verification.source` in the registry.
11.2 NO price SHALL be typed anywhere (see 6.3, 6.4).
11.3 EVERY page SHALL carry the exact disclaimer, no model or data vendor names, no performance figures, no claim that data comes from LinkedIn ("public sources" where needed), and plain spooky wording that never jokes about real people or companies.
11.4 THE existing copy tests (forbidden words, no markdown bold, no underscores in visible copy, no inline script, a title and aria-label on every control and link) SHALL run on the new pages. Identifiers with underscores appear only inside code elements.

## Requirement 12: Accessibility and privacy

12.1 EVERY page SHALL have `lang`, a title, a viewport tag, a skip link as the first focusable element, one `<main>`, working light and dark themes, no sideways scrolling at 360 px, and reduced motion respected.
12.2 EVERY page SHALL make no request when it loads except for its own static files. THE only additional request is the click in 7.1.
12.3 NOTHING typed or pasted by a visitor SHALL be sent, stored or logged.

## Requirement 13: Tests for every page and route

13.1 THE tests SHALL build their list of pages from data/registry.json, so a new entry is tested without editing a test. FOR each page they SHALL check: the file exists; title and heading match the table in 2; status word, date, summary and source link with read date; the old-call section with its provenance text; the engine finds the example call as the same entry; code blocks pass a syntax check (JavaScript import check, Python compile); the fields section matches the registry rows or `rawNote`; the credits text equals `creditsText` on the snapshot; the disclaimer; the page is in the sitemap and linked from the graveyard; the copy and accessibility tests of 11.4 and 12.1.
13.2 FOR each route THE tests SHALL call the handler directly with a fake fetch and check: for a route with a recorded sample, sample mode 200 with `sample: true` and no key, and for a live-only route, the sample header refused (10.2a) with no upstream call; 401 on the live path without a key; 422 for a missing required input with no upstream call; 404 for an unknown path and for an empty result; 401, 429 and 5xx from the upstream; 502 on timeout (the existing route has no test for its timeout path); 413; the 429 limit with Retry-After; `Cache-Control: no-store` on every response; only api.foxapis.com contacted; the key forwarded and not logged.
13.3 THE tests SHALL make no real FoxAPIs call. Each recorded fixture SHALL carry an `_about` line saying when and how it was captured. Upstream bodies used in tests for routes without a recorded sample SHALL be named as synthetic test doubles, SHALL prove only the route's own behaviour (status mapping, headers, pass-through equality), and SHALL never be shown to a visitor.
13.4 `npm test` and `npm run build` SHALL pass before each commit; each commit message starts with "Kiro:" and the task number, as before.

## Out of scope

- Compat routes for entries that are not ended, and for any API beyond the three chosen.
- A claimed old response layout for any API without a sourced field map.
- Sample mode for the three new routes, until real responses are captured.
- Running any live path against the real FoxAPIs API (it needs a key and credits). Live paths are tested against a fake fetch only, and the pages and README say so.
- Server-side rewriting of pasted code, accounts, analytics, a custom domain, new registry entries.

## Approved decisions (2026-11-30)

- **D1, titles.** Approved as proposed (the table in requirement 2).
- **D2, coverage and choice.** Approved. Crunchbase v3, Alexa and FullContact v2 company are chosen as pass-through routes; no field map is claimed for them.
- **D3, boxes without a route.** Approved. A statement replaces the box. With D6 below, only the Proxycurl page has a working box.
- **D4, steering.** Confirmed. The try-it box may call this site's own compat route in sample mode, and nothing else (7.8).
- **D5, origin.** Changed. The sitemap, robots.txt and canonical links use https://scriptsold.com, because the owner is attaching the domain now. The agent does not attach it (8.5).
- **D6, samples.** Changed. The three new routes are live-only. They get sample mode later, after real responses are captured. Their pages say so plainly (7.6, 9.4).
- **D7, asynchronous endpoints.** Open for the design stage, which reads the platform's documented limits first.
- **Delivery order.** Part A (all 22 pages), then Part B (the three routes). If time runs short, Part B waits.
- **G1, FoxAPIs contract check (2026-11-30).** Done against https://foxapis.com/openapi.json. Crunchbase and FullContact map to POST /v1/get_company_snapshot (asynchronous). The Alexa endpoint is not in the published contract, so its route is dropped. Its registry mapping stays, marked "unverified: endpoint not in the published contract", and its page says so (2.5).
- **G2, copy-safe wording (2026-11-30).** Pages never name the traffic-data vendor and never show the endpoint path that is not in the contract. The registry keeps its internal text; entries may carry \esult.pageNote\ and dropped rows \pageReason\, and the page build prefers them. A mapping that carries \erification\ shows no revived code, because the code would call an endpoint that is not confirmed. A copy test bans the vendor name on every page (public/ outside engine/) and in src/.
- **G3, owner requests after Part A (2026-11-30).** (a) public/404.html, generated from the registry, so unknown paths answer HTTP 404 with links home, to the graveyard and to every dead page. (b) Requirement 6.2's sentence "No field table is claimed." is shown once: it is left out when the registry note already says no field table is claimed. Dotted identifiers such as profile.linkedin_url sit in one code element. (c) Same-tab "Get a free key" and "Sign in" links to https://foxapis.com/signup and /login with from=scriptsold and return set at build time to the page's own URL-encoded address on https://scriptsold.com, on the home page and on every dead page that has a compat route (today Proxycurl only).
