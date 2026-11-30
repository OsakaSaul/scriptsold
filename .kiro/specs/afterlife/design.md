# Design: Afterlife

Stage 2 of 3 (requirements approved and committed as 0f65961; this design, then tasks). Approved on 2026-11-30 with defaults DD1 to DD8. The G1 result and decisions DD9 and DD10 were added the same day, after reading FoxAPIs's openapi.json. Plain JavaScript, ES modules, `node --test`, no runtime dependencies, as in .kiro/steering/tech.md.

## Overview

Two parts, built in this order. If time runs short, Part B waits and Part A must stand on its own.

- **Part A, pages.** A build step writes 22 static pages at /dead/<id>/, a sitemap and a robots.txt. Every page is generated from data already in the repository plus the rewrite engine. One page (Proxycurl) gets a working try-it box.
- **Part B, routes.** Two live-only pass-through compat routes (Crunchbase v3 and FullContact v2 company), built on a shared handler that also serves the existing Proxycurl routes. The third, Alexa, is dropped because its FoxAPIs endpoint is not in FoxAPIs's published contract (see "G1 result").

Submission closes December 4, 2026, 2:00 pm Pacific (December 5, 7:00 am in Japan), per submission/devpost.md. The work order below puts a deployable stopping point after Part A.

## What I checked before designing

| Question | Finding |
|---|---|
| Can a call built only from registry fields be found by the engine? | Prototype over all 39 endpoints in JavaScript, Python and curl: 117 of 117 detected exactly once, as the right entry and endpoint, with the right mapped flag. |
| Does the engine replace it in place and give the standalone code? | For the 10 mapped endpoints in 3 languages: 30 of 30 replaced in place, each with a FoxAPIs URL and one standalone snippet. For an unmapped endpoint: code kept, marker added, no FoxAPIs URL, reason carried. |
| Platform limits (D7) | Cloudflare's Workers limits page (modified 2026-11-25): no hard wall-clock limit on an HTTP request while the client stays connected; Free plan: 50 subrequests per invocation; 6 simultaneous open connections. The Pages-specific limits page returned nothing I could read, so "Pages Functions follow the Workers limits" is an assumption. |
| FoxAPIs contract for the three target endpoints | Settled from https://foxapis.com/openapi.json on 2026-11-30 for two of the three; see "G1 result". The docs page alone could not settle it. |
| Dead code | src/compat/fixtures.js is a Node-only loader that nothing imports any more. It would violate requirement 10.8. |
| Existing tests the new pages touch | landing.test.js (a `<link>` with an https href counts as loading from another site; every https `href` in index.html must be in an allowed list), a11y.test.js and site.test.js (fixed page lists), ui.test.js (unaffected, it loads only app.js). |

## Data and files

New data files, both small and committed:

- `data/site.json`: `{ "origin": "https://scriptsold.com" }`. The one place the origin lives (D5). Used by the sitemap, robots.txt, canonical links and the no-JavaScript curl command.
- `data/compat-routes.json`: the route table, read by the page build, the function bundle and the tests, so a page can never say something different from the route.

```json
{ "routes": [
  { "apiId": "proxycurl", "endpointId": "person_profile", "prefix": "", "sample": true },
  { "apiId": "proxycurl", "endpointId": "work_email",     "prefix": "", "sample": true },
  { "apiId": "crunchbase-v3", "endpointId": "organizations", "prefix": "/crunchbase-v3", "sample": false }
] }
```

The route path is `/compat` + `prefix` + the registry's `oldPath`. Proxycurl keeps an empty prefix because its `oldPath` already starts with `/proxycurl/`, which keeps today's `/compat/proxycurl/api/v2/linkedin` working. New routes use `/compat/<id>/...`. Part A ships the file with the two Proxycurl rows; Part B adds two rows (Crunchbase v3 and FullContact v2 company).

New and changed code:

| File | Part | Purpose |
|---|---|---|
| scripts/page-parts.mjs | A | Shared helpers moved out of build-site.mjs without a change in behaviour: `esc`, `rich`, `loadLinkCheck`, the link-flag wording. Avoids a circular import. |
| scripts/dead-pages.mjs | A | `exampleCall`, `titleFor`, `pageModel`, `renderPage`, `buildDeadPages`. Pure functions plus one writer. |
| scripts/sitemap.mjs | A | `pageUrls`, `sitemapXml`, `robotsTxt`. |
| scripts/build-site.mjs | A | Calls the above; graveyard cards link to their pages; the three existing pages get a canonical link. |
| public/dead/try-it.js | A | Hand-written, committed, about 40 lines. |
| public/dead/<id>/index.html (22), public/sitemap.xml, public/robots.txt | A | Generated, committed. |
| tests/pages.js | A | Helper: the list of built pages with their URLs, used by several tests. |
| tests/dead-pages.test.js, tests/sitemap.test.js, tests/try-it.test.js | A | New. |
| src/compat/handler.js, src/compat/routes.js | B | The shared handler and the route descriptors. |
| functions/compat/[[path]].js | B | Becomes a thin wiring file. |
| src/compat/bundle-data.js | B | Still generated; now holds the route table, the API entries it needs and the fixtures. |
| tests/compat-routes.test.js, tests/functions-imports.test.js | B | New. tests/compat.test.js stays unchanged as the regression guard. |
| src/compat/fixtures.js | B | Deleted (unused). |

## Part A: the pages

### A1. The example call (requirement 4.3)

One fixed template per language, filled only from `api.hosts[0]`, `endpoint.method`, `endpoint.oldPath` and `endpoint.oldParams`. A `{name}` in the path becomes `${name}` (JavaScript), `{name}` (Python f-string) or `$NAME` (curl); each `oldParams` name becomes a query parameter with the same variable. No header, no key, no value.

```
JavaScript                                              Python
async function oldCall(<vars>) {                        def old_call(<vars>):
  const res = await fetch(`https://<host><path><query>`,    response = requests.<verb>(f"https://<host><path><query>")
    { method: "<METHOD>" });                                return response.json()
  return res.json();
}
curl:  curl -X <METHOD> "https://<host><path><query>"
```

The build fails, with the entry and endpoint named, if the engine does not find the call as the same entry and endpoint (requirement 5.4). The page labels the block "Example call built from the registry".

### A2. Page model and layout

`pageModel(entry, ctx)` returns plain data; `renderPage(model)` turns it into HTML. `ctx` holds the registry, the catalog snapshot, link-check, foxapis-links, the route table and the origin. Sections, in order:

1. `<h1>` and title from `titleFor` (requirement 2 table). Meta description is the registry `summary`.
2. Partial notice, only when a mapping is partial: the registry's `rawNote` or `oldShapeNote`, unchanged, before any code.
3. What ended and when: status word, date, summary, source link with `read_on`, link-check flag, ambiguity warning.
4. Old call and revived code, one `<details>` per endpoint (open for the first mapped endpoint, closed for the rest, so the Proxycurl page with 17 endpoints stays readable):
   - method, host, path, parameter names, and the provenance sentence (`oldPathStatus` or "The registry records no provenance for this path.");
   - the example call in three languages;
   - mapped: the engine's rewritten example per language, and the standalone JavaScript and Python from `result.snippets`, the credits line, the verified FoxAPIs link if there is one;
   - unmapped: the reason unchanged, the example with the engine's marker, no FoxAPIs URL.
5. Fields: per mapped endpoint, the `fieldRows` table with the null reasons and a counted line, or the `rawNote` plus "No field table is claimed."
6. Try it, or the statement that replaces it.
7. Footer with the exact disclaimer and the repository link.

The engine output is escaped as text. Registry strings go through `esc`, and identifiers containing underscores go through `rich` so they sit in code elements (the visible-copy rule).

### A3. Titles

`titleFor(entry)` implements the table in requirement 2: `mapped` is true when any endpoint has a mapping; "shut down" appears only for `ended`; scheduled uses the date; moved uses no date. Counts today: 4 ended and mapped, 11 ended and unmapped, 1 + 1 scheduled, 2 + 3 moved. The Partial notice is shown for any entry whose mappings are not `old-shape` or have null rows. Today that is all 7 mapped entries, Proxycurl included (19 null fields), so no mapped page claims completeness.

### A4. The try-it box

- Build side: for an entry with a route row where `sample` is true, the page holds one `<button data-try-route="/compat/proxycurl/api/v2/linkedin">`, the "recorded sample, not live data" text, an output region (`aria-live="polite"`), and a `<noscript>` curl command using the origin from data/site.json. Every other entry gets the statement from requirement 7.6, chosen from the route table: no equivalent (the reason), mapped without a route, or live-only.
- Script side (`public/dead/try-it.js`): on click, reads the route from the attribute, refuses anything that does not start with `/compat/` or contains `//` or `:`, sends one `fetch(route, { headers: { "X-Resurrect-Sample": "1" } })`, and prints the status and the body with `textContent`. No retry, no other request, no input read. This is the only network request on any of the new pages (D4).
- Only the Proxycurl page has a box. The sample request counts against the shared per-IP limit.

### A5. Sitemap and canonical links

`pageUrls()` returns, in order: the origin with `/`, `/examples`, `/graveyard` (the forms Pages serves without a redirect; `/examples.html` answers 308 to `/examples`), then `/dead/<id>/` for each entry. That is 25 URLs. `sitemapXml` writes a plain `urlset` with no `lastmod`; `robotsTxt` writes `User-agent: *`, `Allow: /` and one `Sitemap:` line. Every page gets `<link rel="canonical">` equal to its sitemap URL. The existing index, examples and graveyard pages are included.

### A6. Tests adapted, tests added

Adapted (small, listed so nothing is a surprise):

- landing.test.js line 89 to 93: a `<link rel="canonical">` is not "loading from another site". Line 129 to 132: the allowed set gains the origin URL.
- site.test.js (lines 71, 82, 93) and a11y.test.js (lines 111, 132): the fixed page lists come from `tests/pages.js`, so the 22 pages get the disclaimer, copy, performance-claim, skip-link, main, `lang` and `tabindex` checks.

Added, all driven by the registry so a new entry is tested without editing a test:

- dead-pages.test.js, per entry: file exists; title and heading from the table; status word, date, summary; source link with read date and new-tab attributes; provenance sentence per endpoint; the engine finds the example call as the same entry and endpoint; code blocks parse (JavaScript import check, Python compile in one batched process to keep the run short); the fields section equals `fieldRows` or the `rawNote`; the credits line equals `creditsText`; no typed credit or currency amount; every date and every outbound link on the page appears in registry, snapshot, link-check, foxapis-links or the origin; the box or the statement matches the route table; linked from the graveyard; the page is in the sitemap.
- sitemap.test.js: URL set equals the built pages; well-formed; no `lastmod`; every URL's file exists; robots.txt content; canonical equals sitemap URL.
- try-it.test.js: the script contains exactly one `fetch(`, only a `/compat/` path, only the sample header, no XHR, beacon or WebSocket; run against the fake DOM from ui.test.js it prints a 200 sample, a 429 and a network error, and never retries.
- A stale-page test: committed pages equal what the build produces.

### A7. Edge cases

An endpoint name or parameter that is not a valid identifier fails the build with its name. `moved` entries have no date and the page says so. Entries with several hosts use the first and the page lists the others. The Proxycurl page is the largest, around 100 KB estimated; I will measure it and report. Pages use absolute `/styles.css` and `/dead/try-it.js` paths because they sit one level down.

## Part B: two live-only pass-through routes

### B0. Gates (nothing in Part B starts before these)

- **G1, the FoxAPIs contract.** For get_company_snapshot (Crunchbase and FullContact) and brand/similarweb/domain (Alexa): the required request fields (is `domain` enough, or is a decision field also required?), whether the answer is synchronous or 202 with a job, the job body and statuses, and whether polling is free. Sources: the FoxAPIs reference pages, or a capture with the owner's key. An API whose contract cannot be verified gets no route, and its page says so. Nothing is invented. Result of 2026-11-30: see "G1 result" below.
- **G2, the platform page.** Read the Pages-specific Functions limits, or keep the stated assumption in the README.

### G1 result (2026-11-30, from https://foxapis.com/openapi.json)

Read from the contract itself (OpenAPI 3.1.0, FoxAPIs version 1.5.0, Bearer auth, 75 paths). The docs pages were used only as a backup.

| Route | Verdict | Evidence |
|---|---|---|
| crunchbase-v3 and fullcontact-v2-company, to POST /v1/get_company_snapshot | Built | In the contract and tagged "FoxAPIs Async". Its description: "Async: 202 + poll GET /v1/jobs/{job_id}. Free when the company cannot be found." The request schema (CompanyReportReq) has `name`, `domain`, `angle`, `caller_company_url`, `deal_size_usd`, `term_months` and `country`. All are optional and none is listed as required. The jobs endpoint exists: "Poll an async job. Returns the sanitized result only when status='done'." |
| alexa-awis, to POST /v1/brand/similarweb/domain | Dropped (DD6) | Not in the contract: "similarweb" does not occur in it, and the only /v1/brand path is /v1/brand/record. The docs page names Similarweb only as one source among several brand and review sources priced at 2 credits, with no path and no fields. The catalog snapshot lists the endpoint as live. Its contract cannot be verified, so no route is built and its page says so. |

What this changes in the design:

- The registry's "domain is required" is our rule, not FoxAPIs's. The two routes require at least one of `domain` or `name` and answer 422 before any upstream call when both are missing. The README says the rule is ours.
- Asynchronous handling is required, not conditional (B3).
- Not verified, because the contract declares only 200 and 422 for these operations and `{}` for the job body: the key name of the job id in the 202 body, the names of the failure statuses, and whether polling costs credits. B3 is built to fail closed on these, and the README and the pages say they are assumptions until one real call confirms them (DD10).
- The contract lists 55 of the 153 endpoints in our catalog snapshot; the 98 others include admin, login and billing routes and some public tools. So "not in the contract" does not prove an endpoint does not exist. The registry's Alexa mapping rests on the catalog snapshot alone and is left as it is; whether it should stay is the owner's decision.
- FoxAPIs's own docs page disagrees with its pricing page: the docs table says enrich_person costs "100 light, 150 deep" and find_email 100, while the pricing page says 200 and 10. The repository follows the pricing page, as instructed.
- The docs page lists the upstream statuses: 400 (missing required field), 401, 402 (no credits or plan not active), 403 (welcome credits used up or expired), 404 (not found at the source, not charged), 422, 429, 500, 503 (with Retry-After). Today's route maps 403 to 401 and every other unlisted 4xx to 502. See DD9.
### B1. One handler, many routes

The Proxycurl route is rewritten as a descriptor, not copied three times. `src/compat/routes.js` builds descriptors from data/compat-routes.json and the registry:

```
{ id, apiId, endpointId, pattern, sample: null | { body, credits },
  requiredParams, extractParams, toFoxBody, mode: "translate" | "passthrough", async }
```

`pattern` is `^/compat` + prefix + the registry `oldPath` (special characters escaped, `{x}` becoming `[^/]+`, optional trailing slash). Proxycurl keeps its two existing lenient patterns as an override so tests/compat.test.js passes unchanged.

`src/compat/handler.js` exports `createHandler(deps)` with `deps = { fetch, limiter, routes, timeoutMs }`. The order of checks stays what it is today and is applied to every route: OPTIONS, route match (404), body size (413), rate limit (429), sample header, auth (401), required inputs (422), forward, map the answer. The function file only wires the dependencies.

### B2. Behaviour per route

- **Sample header, route with a sample:** the fixture answer, `_resurrect.sample: true`, no key, no upstream call (as today).
- **Sample header, live-only route (requirement 10.2a):** 501 with `{detail: "No recorded sample exists for this route yet. Call it with your own FoxAPIs key, without X-Resurrect-Sample.", _resurrect: {source: "foxapis", error: true, sample: false}}`, before the key check and before any upstream call, even if a key is present.
- **Live path:** bearer key from `Authorization` only (never a query string, even where the old API used `user_key`). Inputs: `domain` or `name`, forwarded as given, and nothing else. For Crunchbase the old `{permalink}` cannot be turned into a domain, so both are extension parameters. FullContact's old `domain` parameter is used as is. When both are missing the answer is 422 with no upstream call; that rule is ours, because FoxAPIs marks every field optional. Upstream statuses: 401 to 401, 429 passed on with Retry-After, 5xx or timeout to 502 with Retry-After, empty result to 404, and the extended mapping of DD9 for 400, 402, 403, 404 and 503.
- **Success:** the FoxAPIs body unchanged with `_resurrect: {source: "foxapis", credits_used}` added; a body that is not an object becomes a 502.
- **Shared limiter:** one limiter for all compat routes, 30 requests per 10 minutes per IP, held in memory per instance (requirement 10.5). A shared limit is safer for credits than one per route, and the README already says it is per instance.
- **Timeout:** `deps.timeoutMs` defaults to 25 000 and tests inject 5, which finally covers the timeout path.

### B3. Asynchronous endpoints (D7), required

G1 confirmed that get_company_snapshot is asynchronous, so both routes need this. When upstream answers 202 the route reads `job_id` (a string) from the body; without one it answers 502 ("FoxAPIs answered 202 without a job id") and never guesses. It then polls `GET /v1/jobs/{job_id}` every 2 seconds within a total budget of 25 seconds (at most 13 subrequests, under the documented Free plan limit of 50). When the job body has `status` equal to `done`, the one status the contract names, the route returns that body unchanged with `_resurrect` added, so nothing depends on the name of the result field. A `status` of `failed` or `error` gives 502. Any other status keeps polling. If the budget runs out the route answers 202 with `Retry-After: 5` and the job id in `_resurrect`, and the same route accepts `GET ...?job=<id>` to poll once. The id must match `^[A-Za-z0-9_-]{1,64}$` and is URL-encoded; no URL is built from any other input. The route never repeats the POST, so it cannot start a second job. The unverified points are listed in "G1 result"; tests use SYNTHETIC bodies built on those assumptions.
### B4. Function bundle and the node-import rule

`bundle-data.js` is regenerated by the build from the route table, the registry entries the routes need, and the recorded fixtures, as the 2026-11-30 deploy fix established. tests/functions-imports.test.js fails if any file under functions/ or src/compat/ imports from `node:` or from src/node.js. Deleting src/compat/fixtures.js is the one change needed for that rule to pass.

### B5. Tests

tests/compat-routes.test.js walks the route table. Per route: pattern matches the registry path and not its neighbours; unknown path 404; 413; the 429 limit with Retry-After; Cache-Control no-store on every response; only api.foxapis.com contacted; the key forwarded and never logged (console is spied); 401 without a key; 422 with no upstream call; 404 for empty; 401, 429 and 5xx from upstream; 502 on timeout; pass-through equality of the body; for live-only routes the 501 refusal even with a key and no upstream call; for Proxycurl the sample answer. Upstream bodies for routes without a recorded sample are named `SYNTHETIC_*`, used only to prove the route's behaviour, and never shown on a page. Async tests cover the 202, poll, done, failed, budget-exhausted and `?job=` paths with SYNTHETIC bodies.

## Order of work, and where to stop

1. A1 to A3: the example call, the model, titles, rendering, the engine consistency check (the build fails if any of the 117 cases breaks).
2. A4, A5: try-it, sitemap, robots, canonical links, graveyard links.
3. A6: tests adapted and added. Build, test, commit, deploy, then check on the live site that /dead/proxycurl/ answers 200, the sitemap answers 200, and the try-it request returns a sample. **Safe stopping point.**
4. B0 (G1, G2), then B1 and B2 with Proxycurl unchanged, then the two routes, then tests and README. Deploy and check the 501 and 401 answers (no real upstream call is made).

## Risks and open items

- G1 removed the Alexa route. The pages already handle a missing route. The job-body names for the other two are assumptions until one real call confirms them (DD10).
- Part B changes a working route (the refactor). tests/compat.test.js, unchanged, is the guard; if it cannot pass unchanged, the refactor stops and the two routes are added in the old style.
- The owner reports scriptsold.com is attached to the Pages project (2026-11-30); Cloudflare showed it as being set up. The sitemap, robots.txt and canonical links use it. The README wording was updated on that report. Pages answer on both hosts, and the agent does not touch DNS (8.5). Whether the domain already answers is checked after the deploy, not assumed.
- Only the Proxycurl page can show a working box. The other 21 show a plain statement.
- The Proxycurl page is large (17 endpoints); measured size reported in the tasks stage.
- Clean-URL behaviour for /dead/<id>/ is the Pages default but will be checked after the first deploy, not assumed.

## Decisions (DD1 to DD8 approved on 2026-11-30; DD9 and DD10 are new)

- **DD1** One shared rate limiter across all compat routes (B2).
- **DD2** The sample header on a live-only route answers 501 and never reaches FoxAPIs (B2).
- **DD3** Async handling as in B3, only if G1 shows an endpoint is async.
- **DD4** Route paths: `/compat/<id>/<oldPath>` for new routes; Proxycurl unchanged (data files section).
- **DD5** (updated by G1) `domain` or `name` is an extension parameter for Crunchbase, FullContact keeps its old `domain`, and the old permalink is ignored (B2). At least one of the two is required by this route, not by FoxAPIs.
- **DD6** A route is dropped if G1 cannot verify its contract (B0).
- **DD7** src/compat/fixtures.js is deleted (B4).
- **DD8** The refactor of the Proxycurl route into descriptors goes ahead only if tests/compat.test.js passes unchanged (Risks).
- **DD9** (new) Map the upstream statuses FoxAPIs documents: 400 to 422, 402 and 403 to 402 ("no credits or plan not active"), 404 to 404, 503 to 502 with the upstream Retry-After; 401, 429, 5xx and timeouts stay as today. This applies to every compat route. The only change to the working Proxycurl route is 403, which now answers 402 instead of 401; no existing test covers 403.
- **DD10** (new) Build the two snapshot routes fail-closed on the unverified job-body names (G1 result), and record those names as assumptions in the README and on the pages.
