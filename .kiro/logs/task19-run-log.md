# Task 19 run log (link checker)

What this file is: a log written by the coding agent at the end of the run, from the commands it ran and their output. It is not an export of the Kiro chat and not a Kiro-generated transcript; that export has to come from the Kiro IDE itself. `task19-check-links-output.txt` is the real output of the checker after the fixes.

Date: 2026-11-30.

## What was built

- `scripts/check-links.mjs`: requests every registry source address (HEAD, repeated as GET if refused; follows redirects; each distinct address once, four at a time) and gives each entry one of: ok, redirected, blocked, dead, unreachable. `--write` saves `data/link-check.json`. `npm run check:links` runs it with `--write`. It is not part of `npm test` or `npm run build`, which must work offline.
- `tests/check-links.test.js`: classification, HEAD then GET, redirects, de-duplication and the report format, all against a fake fetch (no network). It also checks that the saved report still matches the registry's addresses and read dates.
- The graveyard page shows a flag (check date, plus the date the notice was read) for any entry whose link is not ok. The flag never changes the claim above it.

## First run against the real links (22 entries)

18 ok, 4 redirected, 0 blocked, 0 dead, 0 unreachable. The four redirects:

| Entry | Recorded address | Now answers at |
|---|---|---|
| clearbit-logo | clearbit.com/changelog/2025-10-22 | clearbit.com/changelog |
| reversecontact-legacy and reversecontact-activities | docs.reversecontact.com/guides/july-2026-platform-update | docs.reversecontact.com/changes |
| lusha-person-v2 | docs.lusha.com/tutorials/person-api-v1-deprecation | docs.lusha.com/tutorials/v3-migration-guide |

## What was read by hand before changing anything

A redirect can hide a removed notice, so each landing page was read for the recorded claim:

- Clearbit `/changelog`: has the entry "December 8: Clearbit Logo API Sunset", public Logo API URL no longer available after December 8, 2025. Claim holds.
- Reverse Contact `/changes`: v2.33.0, October 13, 2026, `/v2/resolve/persons/email` and `/name` "now return 410 Gone"; Activities endpoints "discontinued on July 1, 2026". Both claims hold.
- Lusha v3 migration guide: Sunset header from May 18, 2026; "V2 stays fully live until November 30, 2026"; "six months to migrate". Claim and date hold.

## Fix

The four registry sources now point at those pages, with `read_on` set to 2026-11-30 and the old address kept as `source.moved_from`. No dates, statuses or summaries changed.

## After the fix

Checker: 22 ok, 0 redirected, 0 blocked, 0 dead, 0 unreachable. `npm run build` clean. `npm test`: 158 tests, 158 pass.

## Open points

- `.kiro/specs/resurrect/requirements.md` still lists the old addresses in its draft table. It was left as written.
- The Lusha entry is `scheduled` for 2026-11-30, the date of this run. After today the vendor says V2 stops responding; the entry has not been re-checked against the live API and its status was not changed.
- The 18 links that came back ok were checked only for an answer at the same address. That does not prove each page still says what the registry says. Only the four pages that redirected were read for their claim.
