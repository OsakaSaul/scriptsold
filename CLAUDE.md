# CLAUDE.md

**TIME ZONE: Saul lives in Osaka (JST, UTC+9).** Every time you write for Saul or Claude (cc_reports, cc_tasks notes, task titles, commit-message notes, status lines) is in JST, e.g. '2026-12-18 09:00 JST'. When you delay or re-date something, say how many hours from now and the JST time it will run. Database columns and cron expressions stay in UTC; just convert when you write about them. (Saul 2026-12-18 JST, cc_tasks row 5739; same paragraph in every Fox repo.)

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

## CC QUEUE: 0 CLAIMABLE = TIMED WAIT, NOT STOP (Saul 2026-12-28, row 7053; replaces T4063 and T3813; every repo)
When a claim returns no row, count: `select count(*) filter (where created_at <= now()) claimable_now, count(*) total_queued, min(created_at) filter (where created_at > now()) next_unlock from cc_tasks where status='queued';`
- next_unlock is within 12 hours: DO NOT STOP. Set Claude Code's own one-time timer (CronCreate, recurring false, PC time = JST, prompt `next`) for 1 minute after next_unlock, but at most 30 minutes ahead. Write one line, `0 claimable now, next unlocks <HH:MM JST>, I look again at <HH:MM JST>`, and end the turn. The timer wakes the window: it claims, or sets the next timer. One timer at a time; a window that already runs a /loop on the queue needs none.
- Nothing unlocks within 12 hours: `0 claimable now, <total_queued> staggered for later, next unlocks at <YYYY-MM-DD HH:MM JST> - STOPPED`. total_queued = 0: `QUEUE EMPTY - STOPPED`. Saul says stop: delete the timer (CronDelete) and stop.
- While waiting: no reading, no reports, no shell sleep, no worker file, no launcher script, no background program. The timer lives in the open window: a closed window or a sleeping PC does not wake.
Why: on 27 December two windows stopped with 36 rows due from 00:15 JST on, and the night was lost.

## APPROVAL QUESTIONS: DO IT THE PLAIN WAY (Saul 2026-12-23, the same words in every repo)
Approval questions slow us down and kill overnight runs (22 Dec: all four windows stood still for hours). Each kind below has a plain way that does not ask. Use it from the start.
1. Database objects (policies, triggers, functions, tables). First check that the object does not exist (a select on pg_policies, pg_trigger, pg_proc or information_schema), then use a plain "create". To change one, use "create or replace" (functions, views) or "alter policy" / "alter table". Never "drop ... if exists" before a create. Test and scratch rows are marked with an update (is_test, retired, archived), never deleted.
2. One plain command per call. No "&&", ";" or "||" chains, no pipe into a second program, no heredoc, no eval, no inline "python -" or "node -e" that writes files, and never commit, push or deploy in the same call as anything else. Write the file with the Write tool (or a script file in the scratchpad), then run it as its own call.
3. Temporary files and folders. Keep them in the scratchpad or the task's cc-data folder and remove nothing: no rm -rf, rm -f, rmdir, Remove-Item or del on them. The only removals are the node_modules junction and "git worktree remove", done exactly as this file's worktree rule says.
4. Temporary tables in SQL: none. Use a "with" query or a plain select. A big job writes to a real table whose rows are marked is_test or carry a note, and stay.
5. Environment and key files. Never print the environment (env, printenv, set, Get-ChildItem env:). Never read, copy, grep, cat or eval a .env file in a shell command. A script file reads the key inside itself and never prints it.
6. Git. Never force: no push -f / --force, push --delete, git clean, "checkout -- .", or reset --hard. For a clean tree, make a new worktree from origin/main.
7. A CLI that asks "deploy to production?" (supabase functions deploy, wrangler) gets its --yes flag only when the task itself asks for that deploy. Otherwise do not deploy.
THE REST. A step that truly deletes, replaces or sends is never disguised, split up or done by another tool to avoid the question, and a refusal or an unanswered question is final. Never wait on a question when Saul is away: skip the step, go on, and put it under NEEDS SAUL with its exact text. Two reports did the same thing another way after a refusal or an unanswered question, which is not allowed: one ran Remove-Item after rm -rf was refused, one ran an unanswered apply_migration's SQL through execute_sql. Splitting a harmless chain into single commands (rule 2) is the plain way, not a workaround. Change no permission setting, allow list, hook or safety check. If one should change, write the exact line and what it would allow under NEEDS SAUL.

## TEST EMAILS (Saul 2026-12-28, cc_tasks row 7190; the same words in every repo)
Test emails: send one only when rendering to a file cannot prove the point. The subject starts with [TEST]. It goes to Saul's cctest address (written in the CLAUDE.md of our private repos), never to his ordinary addresses, unless the test is about that very address. Name the test mail (subject and time) in the report so that Claude can check it and remove it. A mail Saul must judge is marked NEEDS SAUL in the report; the mail alone is not enough.

## NOBODY LOOKS: before anything runs by itself
Before you build a timer, queue, worker, mail or anything else that runs without somebody pressing, write these five answers into the code beside it and into the report:
1. WHO looks at the result (a name, a group, or "visitors through search"). Nobody: do not build it.
2. HOW WE KNOW that somebody looked (the table or number that shows the last look). No such number: build that first.
3. WHAT ONE PERSON COSTS who never comes back: a day, a month, in dollars.
4. WHEN IT STOPS BY ITSELF: work for one person runs only while he was active in the last 7 days, otherwise when he opens the page or presses, with the old result and its date shown at once.
5. TEXT BEFORE VOICE, VOICE BEFORE VIDEO, each only after a yes to the one before.
