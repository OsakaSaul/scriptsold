# Afterlife A9: deploy and live check (2026-11-30)

Deploy: `npm run deploy` at 2026-11-30 06:12 UTC. Wrangler uploaded 30 files (15 already uploaded) plus the Functions bundle; deployment https://bdfd5d65.scriptsold.pages.dev. The script's own check: https://scriptsold.pages.dev answered HTTP 200 with the engine script tag.

The first deploy attempt stopped before uploading anything: the "project already exists" answer from wrangler came back hard-wrapped mid-word ("already exist" / "s."), so the script's text match missed it and it threw. scripts/deploy-preview.ps1 now compares with whitespace removed. The second run deployed.

## Status codes (curl, both hosts checked separately)

| Path | scriptsold.pages.dev | scriptsold.com |
|---|---|---|
| `/` | 200 text/html | 200 text/html |
| `/graveyard` | 200 text/html | 200 text/html |
| `/examples` | 200 text/html | 200 text/html |
| `/dead/proxycurl/` | 200 text/html | 200 text/html |
| `/dead/proxycurl` | 308 to `/dead/proxycurl/` | 308 to `/dead/proxycurl/` |
| `/dead/alexa-awis/` | 200 text/html | 200 text/html |
| `/dead/bing-search/` | 200 text/html | 200 text/html |
| `/dead/try-it.js` | 200 application/javascript | 200 application/javascript |
| `/sitemap.xml` | 200 application/xml, 25 URLs | 200 application/xml, 25 URLs |
| `/robots.txt` | 200 text/plain | 200 text/plain |
| `GET /compat/proxycurl/api/v2/linkedin` with `X-Resurrect-Sample: 1` | 200 application/json, `"sample": true`, Cache-Control: no-store | same |
| `/dead/nope/` (no such page) | 200, serves the home page | same |

The last row is Cloudflare Pages' default when a site has no 404.html: an unknown path gets the home page with HTTP 200. Its canonical link points at `/`. Not changed here.

Page content on scriptsold.com, read from the served HTML: the Alexa page has the title "... shut down: replacement unverified", the Unverified notice and the dropped-route reason, no try-it button, and does not name the traffic-data vendor. The Bing page shows "No FoxAPIs equivalent." and no button. The Proxycurl page has the button and the script tag.

## The try-it box in a real browser

Method: `scripts/check-try-it-browser.mjs` starts headless Microsoft Edge with a throwaway profile, opens the page over the DevTools protocol, scrolls the button into view, and sends real pointer events (move, press, release) at the button's centre. It records every network request and reads the status line and the output box.

| Run | Element under the pointer | Requests on click | Status line | Body |
|---|---|---|---|---|
| https://scriptsold.com/dead/proxycurl/, 1000 px | the button | 1: GET https://scriptsold.com/compat/proxycurl/api/v2/linkedin, `X-Resurrect-Sample: 1`, no Authorization | "Status 200. Recorded sample, not live data." | 3334 characters of JSON with `"sample": true` |
| https://scriptsold.pages.dev/dead/proxycurl/, 1000 px | the button | 1, same request on pages.dev | same | same |
| https://scriptsold.com/dead/proxycurl/, 360 px | the button | 1, same | same | same |

On load the page requested only its own files: the document, /styles.css, /dead/try-it.js and /favicon.ico (the browser's own request). No script exceptions, no console errors. Screenshots: afterlife-try-it-360.png and afterlife-try-it-1000.png in this folder.

Two early runs of the check script clicked nothing. The page was not at fault: the script read the button position while the page's smooth scroll was still moving it, so the pointer landed outside the window. Those runs fell back to `element.click()`, which worked. The script now scrolls instantly and waits before clicking. All three rows above are real pointer clicks.

Not checked: browsers other than Edge, a visible (non-headless) window, a touch device, a screen reader, and the 429 path live (it is covered by tests/try-it.test.js against a fake DOM only).
