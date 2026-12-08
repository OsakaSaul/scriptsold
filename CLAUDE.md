# CLAUDE.md

No sub-agents (Agent tool) for building, research sweeps or parallel work: they multiply usage against Saul's weekly limit. Read a page or two directly (WebFetch) instead. A single small read-only fetch is not a violation; do not file bug reports for it. Stay on Sonnet unless the task says otherwise.

## Versions

Versions: bump by .1 (0.1.0 -> 0.1.1), never .5 or .05.

## SAUL'S DESKTOP: FILES HE USES GO THERE (Saul 2026-11-28, T3315; every repo)
Files Saul must open, upload or load (store zips, screenshots, listing text, anything he acts on) go on his Desktop
(C:\Users\ritekit\Desktop) in ONE clearly named folder per deliverable, e.g. "GetFoxChat Store Upload". Reports (cc_reports),
scratch files and logs never go on the Desktop. Never move or delete Saul's own Desktop files.

## OUR SITES (Saul 2026-12-07, T4024; the same list in every repo)
mentionfox.com (MentionFox), foxplug.com (FoxPlug), getfoxchat.com (GetFoxChat, never "FoxChat"), foxapis.com (FoxAPIs), groupfinds.com (GroupFinds), chatsrat.com (ChatsRat), scriptsold.com (Scriptsold). These seven are our sites. lcncagents.com is NOT one of our sites (it redirects to foxplug.com); "lcncagents" survives only as the FoxPlug repo name and old Supabase project.

## SCRIPTSOLD (scriptsold.com; T4024)
- Repo: `C:\Users\ritekit\scriptsold` = OsakaSaul/scriptsold, PUBLIC (MIT): never commit keys, ids or private notes there. On the page it is "Resurrect": paste code that calls a shut-down API, get the replacement call on FoxAPIs (Kiroween 2026 entry).
- Hosting: Cloudflare Pages project `scriptsold` (static public/ plus Pages functions in functions/); also https://scriptsold.pages.dev.
- Database: none; its data are files in data/ (registry.json, catalog.snapshot.json).
- Deploy: `npm run deploy` (scripts/deploy-preview.ps1: tests, build, wrangler pages deploy; wrangler must be logged in). Mail goes through Amazon SES.
- Status: live since 2026-11-30; answered 200 on 2026-12-07.

## CC QUEUE: STOP WHEN EMPTY (Saul 2026-12-08, T4063; every repo)
When no claimable row exists (status queued, created_at <= now), write nothing, say QUEUE EMPTY - STOPPED in one line, and stop.
Do not poll, sleep, or schedule re-checks. Saul or Claude restarts you. Dated future rows are not a reason to wait.
Why: idle windows were spending weekly usage by re-checking an empty queue every few minutes.
