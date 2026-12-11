# Devpost submission draft: Resurrect (scriptsold)

Draft written 2026-11-23, updated 2026-11-30. Not submitted. Fill the form from this file after the checks at the bottom pass. The owner's own words are in the Kiro section and the last Challenges item.

From the official rules (read 2026-11-25): submissions close December 4, 2026, 2:00 pm Pacific (December 5, 7:00 am Japan time). Kiro credit requests close December 1, 12:00 pm Pacific.

## Name

Resurrect (scriptsold)

## Status of the working app

<!-- deploy-status:start -->
Status: LIVE. https://scriptsold.pages.dev returned HTTP 200 with the engine script tag at 2026-12-11 13:13 UTC (checked by scripts/deploy-preview.ps1).
<!-- deploy-status:end -->

Working app address for the form: https://scriptsold.com. The status line above is written by the deploy script, which checks the Cloudflare Pages address of the same deployment; scriptsold.com was checked separately after each deploy (.kiro/logs/afterlife-a9-live-check.md).
Source repository (public, MIT licence, .kiro folder at the root and not ignored): https://github.com/OsakaSaul/scriptsold

## Category

Resurrection.

Why: the whole project is about reviving things that were switched off. Developers have old scripts that still call APIs that have been shut down. The registry in the repository (docs/REGISTRY.md) lists each one by name, with its status and the vendor's own notice. Resurrect finds those calls, brings back the ones that have a living replacement, and gives the rest an honest burial: a tombstone, the date, and the vendor's own notice.

## Tagline

Paste code that calls a dead API. Get it back to life, or an honest tombstone.

## The story

A script worked for years. Then an API behind it was switched off. (Some APIs only moved, with no published end date, and Resurrect says exactly that.) The code still describes a useful job, but its calls lead nowhere or to an uncertain future. Resurrect brings that code back to life by rewriting a call onto a live FoxAPIs endpoint where one matches. The generated code hands back the old field names, with null and a reason where it cannot fill one. Where nothing matches, it says so. A compatibility route also accepts the old Proxycurl request and returns the old response shape, filled from FoxAPIs data, with the unfilled fields listed. Its sample mode (no key) was checked on the published site; its path that forwards a key to FoxAPIs has only been tested against a fake FoxAPIs. Plans and pricing: https://foxapis.com

## What it does

- You paste a curl command or JavaScript, TypeScript or Python code.
- Resurrect matches the host, path, auth style and SDK imports against a registry of dated shutdown notices. Every entry has a link to the vendor's own notice, and the status words are exact: ended, scheduled (still live, end date announced) or moved (no end date published, never called shut down).
- If a matching FoxAPIs endpoint exists in the catalog snapshot with status live, it replaces the call in your file (names and surrounding lines kept) and gives standalone JavaScript, Python and curl, a list of what changed, and a field-mapping table. Fields FoxAPIs cannot fill come back as null with the reason. Each mapped result links to the matching FoxAPIs page.
- If there is no equivalent it says so, leaves your code alone and adds a marker comment. It never invents an endpoint, a parameter or a field.
- The paste box runs entirely in the browser. Nothing you paste is sent anywhere, and tests check that the engine makes no network request.
- A compatibility route (a Pages Function) answers the old Proxycurl person-profile and work-email requests in the old shape. `X-Resurrect-Sample: 1` returns a recorded sample without a key and labels it as a sample; fields FoxAPIs cannot fill come back as null with a reason.
- A page for every dead API in the registry (22 at /dead/<id>/, all generated): what ended and when with the dated source, the old call, the revived code or the honest reason there is none, and which fields come back. The Proxycurl page has a button that fetches the recorded sample from the compat route; the other pages say why there is none. A sitemap lists all 25 pages.
- Halloween look: a tombstone that goes from rest in peace to resurrected, in CSS only, with a reduced-motion version.

## How Kiro was used (honest version)

The full table, with every commit and what it changed, is in submission/kiro-usage.md. Short version:

- Spec-driven development: .kiro/specs/resurrect has requirements.md (EARS acceptance criteria), design.md (architecture, mapping tables and twelve numbered correctness properties) and tasks.md.
- A second spec, .kiro/specs/afterlife (requirements, design, tasks), was written by Kiro in a Kiro IDE chat session, in three stages with the owner's approval between stages (git shows the three stage commits 0f65961, d6b9b37 and 71b6b4a in that order; the chat export is in .kiro/logs/chat-export). The session ran in Kiro's vibe mode with its built-in Spec workflow off, so this was not the Spec workflow. Kiro then built Part A, the 22 dead-API pages, from its tasks. Part B, two more compat routes, was cut by the owner.
- Steering: .kiro/steering/product.md (the honesty rules), tech.md and structure.md. They were present as workspace rules in the Kiro session; no rule is claimed to have changed an output.
- Hooks: two files in .kiro/hooks/. Both had a defect until 2026-11-30: check-secrets-on-save.json used an action type Kiro rejects, and run-tests-on-save.json had a pattern that could never match a Windows path. After the fixes both were seen running: the secrets hook delivered its instruction after six saves, and the test hook ran `npm test` on a matching save (the example files were rewritten 4.8 seconds after the save, and not after a save of a file that does not match).
- MCP: .kiro/settings/mcp.json names one server, fetch. Kiro's log shows it connecting on 2026-11-30. It was never called during tasks 10 to 19; in the evidence update it was called five times (arguments and results in .kiro/logs/mcp-fetch-run.md): four checks that the registry sources moved in task 19 still say what the registry claims, and one read of a FoxAPIs documentation page. Powers and custom agents: not used.
- Property-style tests: tests/properties/ (P1 to P4, P6 to P11) and tests/registry.test.js (P5 and P12). They use a seeded random generator, not the fast-check library. No property test failed during Kiro's tasks.

What Kiro produced and what it did not: the specs, steering and the first hook were drafted by an AI coding agent as inputs, and the engine in src/, the page and the first tests were written by an AI coding agent working from those specs (tasks 1 to 9 in tasks.md). In a Kiro IDE chat session, tasks 10 to 19 were then done one at a time, each ending in a commit starting "Kiro:", plus a deploy fix and a sample-mode fix. Those commits add the graveyard page, the compat route (sample mode, live path, size and rate limits), the translate module, detection of URLs held in variables, an accessibility pass, a link checker, and the evidence files. Some of that work failed first: the first publish to Cloudflare Pages failed because of code written in tasks 13 and 14, and the sample mode answered 401 without a key until it was fixed. The files under .kiro/logs are run logs, not chat exports. See submission/kiro-usage.md for what was not proven.

### What Kiro actually did

- Kiro app: the Kiro IDE (chat session).
- Spec-driven development: tasks 10 to 19 from tasks.md, one commit each (23a948a, 0cc53ac, a454236, ccdad9b, 49dcce4, af65e53, 66aded5, d2e6165, 790c2b4, 7114934), plus a deploy fix (3a93969), a sample-mode fix (43d0745) and the deploy status lines (5ef985b). Compared with vibe coding, each spec task was one sized run with tests and its own commit, so I could check every step against the spec instead of reviewing one large change.
- Afterlife spec: requirements, design and tasks (0f65961, d6b9b37, 71b6b4a), then tasks A1 to A9 (6b22e50, a5a713c, db9bf34, b77366f, 1d9e26d, 62a5a7f, 6ee65ca, 07a21e6, 3aa035b), a copy fix (fe791ff), the 404 page, copy fixes and sign-up links (be05edc), and two deploy status commits (2ef54c9, fae6771). Every one starts with "Kiro:". Table and details: submission/kiro-usage.md, "The afterlife spec".
- Agent hooks: both hooks were broken until 2026-11-30 and both were seen running after the fixes (details in submission/kiro-usage.md). What they caught: The secrets hook ran on saves and found nothing to block. Getting the hooks working was the real lesson: one hook had a type Kiro rejects, and the other had a path pattern that never matched Windows paths, so neither fired until Kiro found and fixed them.
- Steering: No rule is claimed to have changed an output; the rules were in place for every run.
- Property-based testing: no property test failed while Kiro worked.
- Custom agents, MCP, powers: one MCP server, used five times in the evidence update and never before. Powers and custom agents not used.
## Challenges

- Dating each shutdown from a linked notice, and keeping ended, scheduled and moved apart, so nothing still running is called dead.
- Never inventing a field: where FoxAPIs has no value, the old field comes back as null with a reason.
- Replacing a whole call inside a file without touching the lines around it.
- Testing generated code without spending credits: it runs against recorded responses.
- Both agent hooks looked registered but never ran. Kiro traced it through its own logs to a wrong hook type and a slash pattern that never matched Windows paths, fixed both, and proved the fix with a control save.

## What is next

Ideas, not built yet:

- Run the compat route's key-forwarding path once against the real FoxAPIs API with a free key.
- Run a full catalog snapshot once a local FoxAPIs catalog.json is at hand; the Enrich person price in the current snapshot was edited by hand.
- More dead APIs in the registry, each with a dated source.
- In-place replacement for more languages.
## Built with

JavaScript (no dependencies), HTML, CSS, Node test runner, Cloudflare Pages and one Pages Function, Kiro specs, steering and hooks.

## Honest limits

- Some old response field lists could not be re-read (a vendor's reference is gone or behind a login); those tables say so.
- The person-profile replacement was checked against a recorded real FoxAPIs response, not live, because each call costs credits. The work-email call was run live through the generated JavaScript and Python (no match, nothing charged).
- Only whole calls that can be located are replaced in place (JavaScript, TypeScript, Python, curl). Other languages get the snippets and a note.
- Detection reads URLs; a URL assembled from several variables may be missed.
- No compat route for Crunchbase or FullContact: that part of the plan (Part B of the afterlife spec) was cut by the owner. Their FoxAPIs replacement answers asynchronously with a written snapshot, not the old fields; the pages say so.
- The revived code on the 22 dead-API pages is the engine's output, checked by tests and syntax checks; it was not run against the real FoxAPIs API.
- The compatibility route covers two Proxycurl calls (person profile and work email). Its sample mode was checked on the published site. Its path that forwards a key to FoxAPIs was tested only against a fake FoxAPIs, never the real one, and its timeout path has no test. The generated replacement code also returns the old field names itself.
- Accessibility: contrast and the 360 px layout were measured; no screen reader or hand keyboard check was done (docs/accessibility.md).
- All 22 source links answered on 2026-11-30; only the four that had moved were read in full.
- The price shown for the person-profile call (200 credits) was set by hand in the catalog snapshot, from the FoxAPIs pricing page read on 2026-11-30, because the snapshot script needs a local catalog file that was not available. The recorded sample from 2026-11-22 cost 100 at that time and still says so.

## Names and affiliation

Names of dead APIs are used only to say which service your code calls. Not affiliated with, endorsed by or sponsored by the services named.

## Testing instructions for judges

No account or key is needed to try the rewrite. Open https://scriptsold.com, click an example chip or paste code, press Resurrect. To run the replacement code for real, a free FoxAPIs key is at https://foxapis.com/trial; set it as FOXAPIS_KEY.

To see the compatibility route answer without a key: curl -H "X-Resurrect-Sample: 1" "https://scriptsold.com/compat/proxycurl/api/v2/linkedin?url=https://www.linkedin.com/in/example". The body says `"sample": true`; it is a recorded sample, not live data.

A dead-API page with a working sample button: https://scriptsold.com/dead/proxycurl/. The full list is on https://scriptsold.com/graveyard.
Locally: npm test, then open public/index.html through any static server (npx serve public).

## Checks before submitting

- [ ] Status line above says LIVE (deploy script ran and its curl check passed)
- [ ] Kiro has really implemented work from tasks.md, and submission/kiro-usage.md and the section above were updated to say exactly what
- [ ] Demo video is under 3 minutes, public on YouTube, no unlicensed music (script: submission/demo-script.md)
- [ ] Third-party names in the video: the rules forbid third-party trademarks without permission. The script speaks none, and it is recorded on https://scriptsold.com/?video=1, where the pages show neutral labels instead of names (tests/video-mode.test.js). Video mode does not cover the editor, the terminal or the address bar; step through the finished video and check that no name is readable
- [ ] The working application address in the form is https://scriptsold.com (the rules require a functional application URL)
- [ ] New-project rule: the first commit here is dated 2026-11-23, inside the submission period that began October 30; disclose any earlier code brought in
- [ ] Repository is public on GitHub with the MIT licence visible and .kiro at the root (git check-ignore -v .kiro prints nothing)
- [ ] Every statement in this file still matches the repository
