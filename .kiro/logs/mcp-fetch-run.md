# MCP fetch run (2026-11-30)

What this file is: a record of five tool calls the agent made through Kiro's MCP client to the `fetch` server in `.kiro/settings/mcp.json` (`npx -y @kazuph/mcp-fetch`), written by the agent straight after the calls. The arguments are exact. The results are short excerpts of what came back, with the character position in the returned text. It is not a chat export. The full results are saved by Kiro in its own session folder on the machine and are not committed here.

Server and tool: server `fetch`, tool `imageFetch`. Kiro's mcp.log shows the server connected (`mcp.connect.ok`, `mcp.listTools.ok`) at 2026-11-30 03:30 UTC. Defaults kept: robots.txt is obeyed. Images were not fetched and nothing was saved to disk (`enableFetchImages: false`, `saveImages: false`).

Purpose: after task 19 changed four registry sources to new addresses, check that each page still says what its registry entry claims. Two entries (reversecontact-legacy, reversecontact-activities) share one address, so there are three distinct addresses for the four entries.

## Call 1: Clearbit Logo API (entry clearbit-logo)
Arguments: `{"enableFetchImages": false, "url": "https://clearbit.com/changelog", "maxLength": 30000, "saveImages": false}`

Result: 30,265 characters, cut off by the 30,000 limit (the tool reported 263,409 more characters). Registry claim: the vendor's release notes say the public Logo API address is no longer available after 8 December 2025.

Found at position 106: the heading "November 24, 2025", then "December 8: Clearbit Logo API Sunset", then "We are sunsetting the Clearbit Logo API (logo.clearbit.com): After December 8, 2025, the public Logo API URL will no longer be available for use."

Verdict: confirmed.

## Call 2: Reverse Contact, first 30,000 characters
Arguments: `{"enableFetchImages": false, "url": "https://docs.reversecontact.com/changes", "maxLength": 30000, "saveImages": false}`

Result: 30,228 characters, cut off. The text searched for ("October 13, 2026", "July 1, 2026", "Activities") does not appear in this part.

Verdict: inconclusive. The page is longer than one call returns by default, and the newest entries come first.

## Call 3: Reverse Contact, whole page (entries reversecontact-legacy and reversecontact-activities)
Arguments: `{"enableFetchImages": false, "url": "https://docs.reversecontact.com/changes", "maxLength": 1000000, "saveImages": false}`

Result: 107,772 characters, the whole page (the last release in it is the oldest one).

Registry claim, legacy: the legacy person routes return 410 Gone from 13 October 2026.
- Position 53329: the release "v2.33.0, October 13, 2026", "Resolve and persons search retired": "The previous persons search and Resolve endpoints are retired and now return 410 Gone".
- Position 53747: "/v2/resolve/persons/email and /v2/resolve/persons/name now return 410 Gone".
- Position 59856, an earlier notice: the same two routes "are retired on October 13, 2026".

Registry claim, activities: posts, comments and reactions discontinued on 1 July 2026.
- Position 87466 gives the release "v2.7.0, June 1, 2026". Position 87773: "the Activities endpoints are discontinued on July 1, 2026".
- Position 88940: "The Activities endpoints (person and company posts, comments, and reactions) are discontinued on July 1, 2026".

Verdict: both confirmed.

## Call 4: Lusha Person API v2 (entry lusha-person-v2)
Arguments: `{"enableFetchImages": false, "url": "https://docs.lusha.com/tutorials/v3-migration-guide", "maxLength": 30000, "saveImages": false}`

Result: the guide's text came back in full, followed by the tool's note that more text remained on the page. Registry claim: the v2 person call carries a Sunset header since 18 May 2026 and is retired after a six-month overlap; end date 2026-11-30.

Found: "Starting May 18, 2026, all V2 responses will include a Sunset header"; "Sunset Period - The 6-month window where V2 and V3 run in parallel before V2 is retired."; "V2 stays fully live until November 30, 2026. You have six months to migrate."; "What happens if I don't migrate by November 30? V2 endpoints will stop responding."

Verdict: the Sunset header, the six-month overlap and the end date are confirmed. Not confirmed: the registry summary also says "It is still live today". No documentation page can show that, and today (2026-11-30) is the end date the page gives. That sentence was true when written on 2026-11-23 and cannot be checked from this page.

## Call 5: FoxAPIs documentation (beyond the four requested)
Arguments: `{"enableFetchImages": false, "url": "https://foxapis.com/api/research/enrich_person/", "maxLength": 60000, "saveImages": false}`

Why: the description in mcp.json also says the server reads FoxAPIs endpoint documentation, and the compat route depends on this endpoint.

Result: the page text came back in full. Found: "One request, one key: POST /v1/enrich_person." The sample request has `name` and `company`; "This call takes a name and company and returns an enriched person profile"; "A call that comes back empty is not charged."

Verdict:
- Endpoint and method match the registry (POST /v1/enrich_person). Confirmed.
- The page does not say that `name` is required. It shows `name` in the example request only. The "required" rule in the registry comes from the request model recorded earlier, not from this page. Not confirmed by this page.
- Credits differ. The page says "200 credits a call". The catalog snapshot (generated 2026-11-23, source "measured") says 100, and so do the recorded sample (run.credits and credits_used) and the README sentence about the Person Profile call. Not resolved: the page may reflect a price change after 2026-11-23 or a different mode. `npm run snapshot:catalog` would show what the catalog says now. Nothing in the repository was changed for this.

## Summary
- Four registry claims checked through the MCP tool: three confirmed in full; for Lusha the part about the Sunset header and end date is confirmed, and "still live today" cannot be checked from a page.
- One extra documentation read: endpoint matches, `name` required not stated on the page, credits differ (200 on the page, 100 in the snapshot and fixture).
- Both uses named in mcp.json's description (verify registry source links, read FoxAPIs endpoint documentation) have now happened once each. Before this run the server had been connected but never called.
