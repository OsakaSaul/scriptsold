// Layout harness (task 18). Not part of npm test, because it needs Microsoft Edge.
// It serves public/ and a page that loads each site page inside a 360 px wide
// iframe, so the layout width and media queries are exactly those of a 360 px
// phone, then reports whether the page scrolls sideways (WCAG 2.1 SC 1.4.10).
//
//   node scripts/layout-harness.mjs                       (port 8099, browser's own colour scheme)
//   FORCE_LIGHT=1 PORT=8098 node scripts/layout-harness.mjs   (light palette applied unconditionally)
//
// Then, in another shell (use a throwaway profile directory):
//   msedge --headless --user-data-dir=%TEMP%\edge-a11y --window-size=1000,1700 ^
//     --virtual-time-budget=8000 --dump-dom "http://localhost:8099/__h.html?p=index&click=1"
// and read the text inside <pre id="out">. PAGE_OVERFLOW=false is a pass.
// Pages: p=index, p=examples, p=graveyard, p=dead/<id> (for example p=dead/proxycurl). click=1 resurrects the first example first.
// Run it from the repository root. It writes nothing and sends nothing anywhere.
import http from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { join, extname } from 'node:path';
const root = join(process.cwd(), 'public');
const port = Number(process.env.PORT || 8099);
const forceLight = process.env.FORCE_LIGHT === '1';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.py': 'text/plain' };

const harness = (page, click) => `<!doctype html><meta charset="utf-8"><title>harness</title>
<body style="margin:0;background:#888"><iframe id="f" src="${page.startsWith('dead/') ? '/' + page + '/' : '/' + page + '.html'}" width="360" height="1700" style="border:0;display:block;background:#fff"></iframe>
<pre id="out" style="position:absolute;left:380px;top:0;width:600px;background:#fff;color:#000;font:12px monospace;white-space:pre-wrap;margin:0;padding:6px">pending</pre>
<script>
const f = document.getElementById('f');
function measure(tag) {
  const d = f.contentDocument, w = f.contentWindow, de = d.documentElement;
  const off = [];
  for (const el of d.querySelectorAll('body *')) {
    if (el.closest('pre,table,.skip')) continue;
    const r = el.getBoundingClientRect();
    if (r.right > de.clientWidth + 0.5 && r.width > 0) off.push(el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (el.className && typeof el.className === 'string' ? '.' + el.className.split(' ')[0] : '') + ' right=' + Math.round(r.right));
  }
  // elements whose own content is wider than their box (text that cannot wrap)
  const wide = [];
  for (const el of d.querySelectorAll('body *')) {
    if (el.closest('pre,table,.skip')) continue;
    if (el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 0) wide.push(el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (el.className && typeof el.className === 'string' ? '.' + el.className.split(' ')[0] : '') + ' scroll=' + el.scrollWidth + '>' + el.clientWidth);
  }
  return tag + ': innerWidth=' + w.innerWidth + ' clientWidth=' + de.clientWidth + ' scrollWidth=' + de.scrollWidth +
    ' PAGE_OVERFLOW=' + (de.scrollWidth > de.clientWidth) +
    ' prefersLight=' + w.matchMedia('(prefers-color-scheme: light)').matches +
    ' bodyBg=' + w.getComputedStyle(d.body).backgroundColor + ' fg=' + w.getComputedStyle(d.body).color +
    ' offenders=' + (off.length ? off.slice(0, 6).join(', ') : 'none') + ' wideContent=' + (wide.length ? wide.slice(0, 6).join(', ') : 'none');
}
f.addEventListener('load', () => setTimeout(() => {
  const lines = [measure('loaded')];
  ${click ? `const b = f.contentDocument.querySelector('[data-example]'); if (b) b.click();
  setTimeout(() => { lines.push(measure('after-example-click')); f.contentDocument.getElementById('result').scrollIntoView({ behavior: 'instant', block: 'start' }); document.getElementById('out').textContent = lines.join('\\n'); }, 1500);` : `document.getElementById('out').textContent = lines.join('\\n');`}
}, 1500));
</script>`;

http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  let p = decodeURIComponent(u.pathname);
  if (p === '/__h.html') {
    res.writeHead(200, { 'Content-Type': 'text/html' });
    return res.end(harness(u.searchParams.get('p') || 'index', u.searchParams.get('click') === '1'));
  }
  if (p === '/') p = '/index.html';
  if (p.endsWith('/')) p += 'index.html';
  const f = join(root, p);
  if (!f.startsWith(root) || !existsSync(f) || statSync(f).isDirectory()) { res.writeHead(404); return res.end('no'); }
  let body = readFileSync(f);
  if (forceLight && p === '/styles.css') body = Buffer.from(body.toString('utf8').replace('@media (prefers-color-scheme: light)', '@media all'));
  res.writeHead(200, { 'Content-Type': types[extname(f)] || 'text/plain', 'Cache-Control': 'no-store' });
  res.end(body);
}).listen(port, () => console.log('serving public on ' + port + (forceLight ? ' (light forced)' : '')));





