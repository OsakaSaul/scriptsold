import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { data, root } from './helpers.js';
import { buildDeadPages, renderPage, routeFor, NO_TABLE_SAID } from '../scripts/dead-pages.mjs';
import { fieldRows } from '../src/fieldtable.js';
import { creditsText } from '../src/registry.js';
import { esc, rich, loadLinkCheck, loadSite } from '../scripts/page-parts.mjs';

const { registry, catalog } = data;
const origin = loadSite().origin;
const routes = JSON.parse(readFileSync(join(root, 'data', 'compat-routes.json'), 'utf8'));
const built = buildDeadPages({ write: false, registry, catalog, linkCheck: loadLinkCheck(), origin });
const mappedEndpoints = registry.apis.flatMap((api) => api.endpoints.filter((e) => e.mapping).map((ep) => ({ api, ep })));

function fieldsOf(html, ep) {
  const start = html.indexOf(`<h3>${rich(ep.name)}</h3>`, html.indexOf('id="h-fields"'));
  assert.ok(start > 0, `no fields block for ${ep.id}`);
  const next = html.indexOf('<h3>', start + 4);
  const end = html.indexOf('</section>', start);
  return html.slice(start, next > 0 && next < end ? next : end);
}

test('every mapped endpoint has a fields block; unmapped-only entries have no fields section', () => {
  assert.equal(mappedEndpoints.length, 10);
  for (const api of registry.apis) {
    const has = built.get(api.id).includes('id="h-fields"');
    assert.equal(has, api.endpoints.some((e) => e.mapping), api.id);
  }
});

test('a field table equals fieldRows, with the counted line, when the old shape is returned', () => {
  for (const { api, ep } of mappedEndpoints) {
    const f = fieldsOf(built.get(api.id), ep);
    const rows = fieldRows(ep);
    const nulls = rows.filter((r) => r.rule === 'null');
    if (ep.mapping.result.kind === 'old-shape') {
      assert.ok(f.includes(`${rows.length - nulls.length} of ${rows.length} fields are filled from FoxAPIs and ${nulls.length} come back null`), `${ep.id} counted line`);
      assert.equal((f.match(/<tr><td>/g) || []).length, rows.length);
      assert.ok(!f.includes('No field table is claimed.'));
      for (const r of rows) {
        assert.ok(f.includes(`<td><code>${esc(r.old)}</code></td>`), `${ep.id} row ${r.old}`);
        if (r.rule === 'null') assert.ok(f.includes(rich(r.note)), `${ep.id} null reason for ${r.old}`);
        else assert.ok(f.includes(`<code>${esc(r.new)}</code>`));
      }
    } else {
      assert.ok(f.includes(rich(ep.mapping.result.pageNote || ep.mapping.result.rawNote)), `${ep.id} note unchanged`);
      const note = ep.mapping.result.pageNote || ep.mapping.result.rawNote;
      const said = (f.match(/No field table is claimed\./g) || []).length;
      assert.equal(said, NO_TABLE_SAID.test(note) ? 0 : 1, `${api.id}/${ep.id}: the sentence once, not after a note that says it`);
      assert.ok(/field table is claimed/i.test(f), `${api.id}/${ep.id}: the block says no table is claimed`);
      assert.equal((f.match(/<tr><td>/g) || []).length, nulls.length, `${ep.id} shows exactly the null rows`);
      for (const r of nulls) assert.ok(f.includes(rich(r.note)));
    }
  }
});

test('Proxycurl person_profile: 10 of 29 filled, 19 null', () => {
  const html = built.get('proxycurl');
  assert.ok(html.includes('10 of 29 fields are filled from FoxAPIs and 19 come back null'));
});

test('no currency amount and no typed credit amount outside the snapshot text', () => {
  const typed = (html) => {
    let t = html.replace(/<head>[\s\S]*?<\/head>/, '').replace(/<pre[\s\S]*?<\/pre>/g, '');
    for (const { ep } of mappedEndpoints) t = t.split(esc(creditsText(ep.mapping.foxapis, catalog))).join('');
    return t;
  };
  for (const [id, html] of built) {
    const t = typed(html);
    assert.ok(!/[$€£¥]\s?\d/.test(t), `${id} has a currency amount`);
    assert.ok(!/\b\d[\d,.]*\s*(credits?|usd|eur|dollars?|euros?)\b/i.test(t), `${id} has a typed amount`);
  }
});

test('only the Proxycurl page has the try-it box', () => {
  const withBox = [...built].filter(([, html]) => html.includes('data-try-route')).map(([id]) => id);
  assert.deepEqual(withBox, ['proxycurl']);
  assert.equal(registry.apis.length - withBox.length, 21);
});

test('the Proxycurl box: fixed route, labelled button, live region, noscript curl on the origin, no disabled button', () => {
  const html = built.get('proxycurl');
  assert.equal((html.match(/<button/g) || []).length, 1);
  const b = html.match(/<button type="button" class="button" data-try-route="([^"]*)" title="([^"]+)" aria-label="([^"]+)"/);
  assert.ok(b, 'button with title and aria-label');
  assert.equal(b[1], '/compat/proxycurl/api/v2/linkedin');
  assert.ok(html.includes('aria-live="polite"'));
  assert.ok(html.includes('The answer is a recorded sample, not live data.'));
  assert.ok(html.includes('Whatever appears above is a recorded sample, not live data.'));
  assert.ok(html.includes(`<noscript>\n<p>The button needs JavaScript. The same request from a terminal:</p>\n<pre tabindex="0"><code>curl -H "X-Resurrect-Sample: 1" "${origin}/compat/proxycurl/api/v2/linkedin"</code></pre>`));
  assert.ok(!/disabled/.test(html));
  assert.ok(!/<input|<textarea|<select|<form/.test(html), 'nothing for the visitor to type into');
});

test('the statement for every other entry matches the route table', () => {
  for (const api of registry.apis.filter((a) => a.id !== 'proxycurl')) {
    const html = built.get(api.id);
    const section = html.slice(html.indexOf('id="h-try"'));
    for (const ep of api.endpoints) {
      const r = routeFor(api, ep, routes);
      if (!ep.mapping) { assert.ok(section.includes(rich(ep.noEquivalentReason)), `${api.id}/${ep.id} reason`); continue; }
      if (r.kind === 'dropped') {
        assert.ok(section.includes(rich(r.dropped.pageReason || r.dropped.reason)));
        assert.ok(section.includes(r.dropped.checked_on));
        assert.ok(section.includes(`href="${r.dropped.source}"`));
      } else {
        assert.equal(r.kind, 'none', `${api.id}/${ep.id} has no route today`);
        assert.ok(section.includes('Mapped, but no compat route has been built.'), `${api.id}/${ep.id}`);
      }
    }
  }
});

test('the Alexa page carries the dropped reason, its source and its date', () => {
  const html = built.get('alexa-awis');
  const d = routes.dropped.find((x) => x.apiId === 'alexa-awis');
  assert.ok(html.includes(rich(d.pageReason)));
  assert.ok(html.includes(`Checked ${d.checked_on}`));
  assert.ok(html.includes(`href="${d.source}"`));
});

test('a live-only route shows a plain statement and no button; a route with a sample shows the box', () => {
  const api = registry.apis.find((a) => a.id === 'crunchbase-v3');
  const ep = api.endpoints.find((e) => e.mapping);
  const liveOnly = { routes: [{ apiId: api.id, endpointId: ep.id, prefix: '/crunchbase-v3', sample: false }], dropped: [] };
  const html = renderPage(api, { origin, linkCheck: null, registry, catalog, routes: liveOnly });
  assert.ok(!html.includes('<button'));
  assert.ok(html.includes(`<code>/compat/crunchbase-v3${esc(ep.oldPath)}</code>`));
  assert.ok(html.includes('works only with your own FoxAPIs key and has no recorded sample yet'));
  const withSample = { routes: [{ ...liveOnly.routes[0], sample: true }], dropped: [] };
  const html2 = renderPage(api, { origin, linkCheck: null, registry, catalog, routes: withSample });
  assert.ok(html2.includes(`data-try-route="/compat/crunchbase-v3${esc(ep.oldPath)}"`));
});
