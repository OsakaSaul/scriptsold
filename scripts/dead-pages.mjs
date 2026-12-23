// Model for the /dead/<id>/ pages: example calls, titles, notices and the engine check.
// Pure functions. Nothing here reads a file; callers pass the registry and the catalog.
import { readFileSync, writeFileSync, mkdirSync, readdirSync, rmSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { resurrect } from '../src/resurrect.js';
import { statusPhrase } from '../src/emit.js';
import { fieldRows } from '../src/fieldtable.js';
import { creditsText, isUnverified as mappingUnverified } from '../src/registry.js';
import { loadData } from '../src/node.js';
import { esc, rich, loadLinkCheck, loadSite, loadCompatRoutes, linkFlagMap, linkFlagParagraph, signupParagraph } from './page-parts.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

export const LANGS = ['js', 'py', 'curl'];

// Words that cannot be used as a parameter name in the generated JavaScript or Python.
const RESERVED = new Set([
  'break', 'case', 'catch', 'class', 'const', 'continue', 'debugger', 'default', 'delete', 'do', 'else', 'enum', 'export',
  'extends', 'false', 'finally', 'for', 'function', 'if', 'import', 'in', 'instanceof', 'new', 'null', 'return', 'super',
  'switch', 'this', 'throw', 'true', 'try', 'typeof', 'var', 'void', 'while', 'with', 'yield', 'let', 'static', 'await',
  'async', 'implements', 'interface', 'package', 'private', 'protected', 'public', 'arguments', 'eval',
  'and', 'as', 'assert', 'def', 'del', 'elif', 'except', 'from', 'global', 'is', 'lambda', 'nonlocal', 'not', 'or', 'pass',
  'raise', 'None', 'True', 'False',
]);

const IDENT = /^[A-Za-z_][A-Za-z0-9_]*$/;

function check(api, ep, name) {
  if (!IDENT.test(name) || RESERVED.has(name)) {
    throw new Error(`${api.id}/${ep.id}: "${name}" is not usable as a parameter name in the example call`);
  }
}

const placeholders = (p) => [...p.matchAll(/\{([^}]*)\}/g)].map((m) => m[1]);

// The example old call for one endpoint, from the registry fields only: the first host, the old
// path and the parameter names. No header, key or value is written.
export function exampleCall(api, ep, lang) {
  if (!LANGS.includes(lang)) throw new Error(`unknown language "${lang}"`);
  const host = api.hosts[0];
  const inPath = placeholders(ep.oldPath);
  const params = ep.oldParams || [];
  const vars = [...new Set([...inPath, ...params])];
  for (const v of vars) check(api, ep, v);
  const method = (ep.method || 'GET').toUpperCase();
  const q = (fn) => (params.length ? '?' + params.map((p) => `${p}=${fn(p)}`).join('&') : '');
  if (lang === 'js') {
    const path = ep.oldPath.replace(/\{(\w+)\}/g, '${$1}');
    const query = q((p) => '${' + p + '}');
    return `async function oldCall(${vars.join(', ')}) {\n  const res = await fetch(\`https://${host}${path}${query}\`, { method: "${method}" });\n  return res.json();\n}\n`;
  }
  if (lang === 'py') {
    const query = q((p) => '{' + p + '}');
    return `def old_call(${vars.join(', ')}):\n    response = requests.${method.toLowerCase()}(f"https://${host}${ep.oldPath}${query}")\n    return response.json()\n`;
  }
  const path = ep.oldPath.replace(/\{(\w+)\}/g, (_, n) => '$' + n.toUpperCase());
  const query = q((p) => '$' + p.toUpperCase());
  return `curl -X ${method} "https://${host}${path}${query}"\n`;
}

const isMapped = (entry) => entry.endpoints.some((e) => e.mapping);
const isUnverified = (entry) => {
  const mapped = entry.endpoints.filter((e) => e.mapping);
  return mapped.length > 0 && mapped.every((e) => e.mapping.verification && e.mapping.verification.status === 'unverified');
};

// The replacement in three words, as the page title says it (also the graveyard's More detail, T3538).
export function replacementWord(entry) {
  return !isMapped(entry) ? 'no FoxAPIs equivalent' : isUnverified(entry) ? 'replacement unverified' : 'working replacement';
}

// Page title and heading (requirement 2). "shut down" only for ended entries.
export function titleFor(entry) {
  const name = entry.name;
  const tail = replacementWord(entry);
  if (entry.status === 'ended') return `${name} shut down: ${tail}`;
  if (entry.status === 'scheduled') return `${name} ending ${entry.date}: ${tail}`;
  if (entry.status === 'moved') return `${name} moved: ${tail}`;
  throw new Error(`${entry.id}: unknown status "${entry.status}"`);
}

// The "Partial replacement" notice (requirement 2.3). Returns null when every mapping is complete,
// otherwise one item per partial endpoint with the registry's own words.
export function partialNotice(entry) {
  const items = [];
  for (const ep of entry.endpoints) {
    const m = ep.mapping;
    if (!m) continue;
    const rows = m.result.fieldMap || [];
    const nulls = rows.filter((r) => r.rule === 'null').length;
    const oldShape = m.result.kind === 'old-shape';
    if (oldShape && nulls === 0) continue;
    const text = m.result.pageNote || m.result.rawNote || m.result.oldShapeNote
      || `${nulls} of ${rows.length} old fields come back null because FoxAPIs has no value for them.`;
    items.push({ endpoint: ep.name, text });
  }
  return items.length ? items : null;
}

// Every example call must be found by the engine as the entry and endpoint it was built from,
// exactly once, with the right mapped flag. Throws with the entry and endpoint named.
export function assertDetected(registry, catalog) {
  let cases = 0;
  for (const api of registry.apis) {
    for (const ep of api.endpoints) {
      for (const lang of LANGS) {
        const code = exampleCall(api, ep, lang);
        const where = `${api.id}/${ep.id} (${lang})`;
        const r = resurrect(code, { registry, catalog, language: lang });
        const found = r.matches.map((m) => `${m.api}/${m.endpoint}`);
        if (found.length !== 1 || found[0] !== `${api.id}/${ep.id}`) {
          throw new Error(`${where}: the engine found ${found.length ? found.join(', ') : 'nothing'} in the example call`);
        }
        const want = Boolean(ep.mapping) && !mappingUnverified(ep.mapping);
        if (r.matches[0].mapped !== want) {
          throw new Error(`${where}: the engine says mapped=${r.matches[0].mapped}, the registry says ${want}`);
        }
        cases++;
      }
    }
  }
  return cases;
}

// ---- Page model and renderer (head, title, notices, status, source) ----

const CSP = "default-src 'self'; style-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'none'";
export const DISCLAIMER = 'Not affiliated with, endorsed by or sponsored by the services named here. Names are used only to say which service your code calls.';
const AMBIGUOUS = 'The same hosts are also used by a live product, so check that your code really calls the ended one.';

// The unverified mark of the entry, or null. Today only Alexa carries one.
function verificationOf(entry) {
  for (const ep of entry.endpoints) if (ep.mapping && ep.mapping.verification) return { endpoint: ep.name, ...ep.mapping.verification };
  return null;
}

// Everything the page shows, as plain data. Nothing here is written by hand per entry.
export function pageModel(entry, { origin, linkCheck }) {
  const flags = linkFlagMap(linkCheck);
  return {
    id: entry.id,
    title: titleFor(entry),
    description: entry.summary,
    canonical: `${origin}/dead/${entry.id}/`,
    statusWord: entry.status,
    statusDate: entry.date || null,
    statusText: statusPhrase(entry),
    summary: entry.summary,
    source: { url: entry.source.url, readOn: entry.source.read_on },
    flag: flags.get(entry.id) || null,
    ambiguous: entry.ambiguous === true,
    partial: partialNotice(entry),
    unverified: verificationOf(entry),
  };
}

let foxLinksCache;
function loadFoxLinks() {
  if (!foxLinksCache) foxLinksCache = JSON.parse(readFileSync(join(root, 'data', 'foxapis-links.json'), 'utf8'));
  return foxLinksCache;
}

const LANG_LABEL = { js: 'JavaScript', py: 'Python', curl: 'curl' };
const PROVENANCE_NONE = 'The registry records no provenance for this path.';

const block = (label, text) => `<p class="dead-label">${esc(label)}</p>\n<pre tabindex="0"><code>${esc(text)}</code></pre>`;

// One <details> per endpoint: the old call, and either the revived code or the reason there is none.
function endpointSection(entry, ep, open, ctx) {
  const { registry, catalog } = ctx;
  const method = (ep.method || 'GET').toUpperCase();
  const [host, ...otherHosts] = entry.hosts;
  const params = ep.oldParams || [];
  const revived = {};
  for (const lang of LANGS) revived[lang] = resurrect(exampleCall(entry, ep, lang), { registry, catalog, language: lang });
  const out = [];
  out.push(`<details id="ep-${esc(ep.id)}"${open ? ' open' : ''}>
<summary>${rich(ep.name)}: <code>${esc(method)} ${esc(ep.oldPath)}</code></summary>
<h3>The old call</h3>
<dl class="dead-facts">
<dt>Method</dt><dd>${esc(method)}</dd>
<dt>Host</dt><dd><code>${esc(host)}</code>${otherHosts.length ? `; the registry also lists ${otherHosts.map((h) => `<code>${esc(h)}</code>`).join(', ')}` : ''}</dd>
<dt>Path</dt><dd><code>${esc(ep.oldPath)}</code></dd>
<dt>Parameters</dt><dd>${params.length ? params.map((x) => `<code>${esc(x)}</code>`).join(', ') : 'none listed'}</dd>
</dl>
<p>${ep.oldPathStatus ? rich(ep.oldPathStatus) : PROVENANCE_NONE}</p>
<h4>Example call built from the registry</h4>
${LANGS.map((l) => block(LANG_LABEL[l], exampleCall(entry, ep, l))).join('\n')}`);
  if (ep.mapping && ep.mapping.verification) {
    out.push(`<h3>Revived code</h3>
<p>Not shown. The replacement endpoint is not confirmed (see the notice at the top of the page), so this page does not publish code that calls it.</p>`);
  } else if (ep.mapping) {
    const mp = ep.mapping;
    const snip = revived.js.snippets[0];
    const link = !mp.verification && (ctx.links.endpoints || []).find((e) => e.path === mp.foxapis.path);
    out.push(`<h3>Revived code</h3>
<p>Replaces the call with FoxAPIs <code>${esc(mp.foxapis.method)} ${esc(mp.foxapis.path)}</code>. ${esc(creditsText(mp.foxapis, catalog))}.${mp.async ? ' This call is asynchronous: it answers with a job id and the code polls until the job is done.' : ''}${mp.verification ? ' Unverified: see the notice at the top of the page.' : ''} The key is read from the environment variable <code>FOXAPIS_KEY</code>.</p>${link ? `
<p><a href="${esc(link.url)}" target="_blank" rel="noopener noreferrer" title="${esc(link.label)} (opens in a new tab)" aria-label="${esc(link.label)}, opens in a new tab">${esc(link.label)}</a></p>` : ''}
<h4>Your example call, rewritten in place</h4>
${LANGS.map((l) => block(LANG_LABEL[l], revived[l].code)).join('\n')}
<h4>Standalone code</h4>
${block('JavaScript', snip.js)}
${block('Python', snip.py)}`);
    const notes = revived.js.notes;
    if (notes.length) out.push(`<h4>Notes from the rewrite engine</h4>\n<ul>\n${notes.map((n) => `<li>${rich(n)}</li>`).join('\n')}\n</ul>`);
  } else {
    out.push(`<h3>No FoxAPIs equivalent</h3>
<p>${rich(ep.noEquivalentReason)}</p>
<p>The example call is left as it is, with the engine's marker.</p>
${LANGS.map((l) => block(LANG_LABEL[l], revived[l].code)).join('\n')}`);
  }
  out.push('</details>');
  return out.join('\n');
}

// ---- Fields, compat route statements, try-it box ----

// The compat route for one endpoint, from data/compat-routes.json: 'sample', 'live-only', 'dropped' or 'none'.
export function routeFor(entry, ep, routes) {
  const row = routes.routes.find((r) => r.apiId === entry.id && r.endpointId === ep.id);
  if (row) return { kind: row.sample ? 'sample' : 'live-only', path: `/compat${row.prefix}${ep.oldPath}` };
  const dropped = routes.dropped.find((d) => d.apiId === entry.id && d.endpointId === ep.id);
  if (dropped) return { kind: 'dropped', dropped };
  return { kind: 'none' };
}

function routeStatement(route) {
  if (route.kind === 'sample') return `A compat route answers the old request: <code>GET ${esc(route.path)}</code>. With the header <code>X-Resurrect-Sample: 1</code> it answers from a recorded sample and needs no key. Without it, it needs your own FoxAPIs key.`;
  if (route.kind === 'live-only') return `A compat route exists at <code>${esc(route.path)}</code>. It works only with your own FoxAPIs key and has no recorded sample yet.`;
  if (route.kind === 'dropped') {
    const d = route.dropped;
    return `No compat route: ${rich(d.pageReason || d.reason)}. Checked ${esc(d.checked_on)}, <a href="${esc(d.source)}" target="_blank" rel="noopener noreferrer" title="Source for this reason (opens in a new tab)" aria-label="Source for this reason, opens in a new tab">source</a>.`;
  }
  return 'Mapped, but no compat route has been built.';
}

// A registry note that already says no field table is claimed (in any wording).
export const NO_TABLE_SAID = /\bno\b[^.]*\bfield table is claimed\b/i;

// True when any endpoint of the entry has a compat route (with or without a sample).
export function hasCompatRoute(entry, routes) {
  return entry.endpoints.some((ep) => ['sample', 'live-only'].includes(routeFor(entry, ep, routes).kind));
}

function fieldsBlock(entry, ep, routes) {
  const m = ep.mapping;
  const rows = fieldRows(ep);
  const nulls = rows.filter((r) => r.rule === 'null');
  const out = [`<h3>${rich(ep.name)}</h3>`];
  const cell = (r) => (r.rule === 'null' ? `none: ${rich(r.note)}${r.basis ? ` (${rich(r.basis)})` : ''}` : r.basis ? rich(r.basis) : '');
  const table = (list) => `<table class="dead-fields">
<caption class="sr">Field table for ${esc(ep.name)}</caption>
<thead><tr><th scope="col">Old field</th><th scope="col">FoxAPIs field</th><th scope="col">Rule</th><th scope="col">Reason or basis</th></tr></thead>
<tbody>
${list.map((r) => `<tr><td><code>${esc(r.old)}</code></td><td>${r.rule === 'null' ? 'none (null)' : `<code>${esc(r.new)}</code>`}</td><td>${esc(r.rule)}</td><td>${cell(r)}</td></tr>`).join('\n')}
</tbody>
</table>`;
  if (m.result.kind === 'old-shape' && rows.length) {
    out.push(`<p>The old field names come back. ${rows.length - nulls.length} of ${rows.length} fields are filled from FoxAPIs and ${nulls.length} come back null, each with its reason below.</p>`);
    out.push(table(rows));
  } else {
    const note = m.result.pageNote || m.result.rawNote;
    out.push(`<p>${rich(note)}</p>`);
    // The sentence once only: skip it when the registry note already says so.
    if (!NO_TABLE_SAID.test(note)) out.push('<p>No field table is claimed.</p>');
    if (nulls.length) {
      out.push(`<p>The registry does list ${nulls.length} old fields that come back null:</p>`);
      out.push(table(nulls));
    }
  }
  out.push(`<p>Compat route: ${routeStatement(routeFor(entry, ep, routes))}</p>`);
  return out.join('\n');
}

// The try-it box, or the statement that replaces it (requirement 7).
function tryItSection(entry, ctx) {
  const { routes, origin } = ctx;
  const sample = entry.endpoints.map((ep) => ({ ep, route: routeFor(entry, ep, routes) })).find((x) => x.route.kind === 'sample');
  if (sample) {
    const path = sample.route.path;
    return `<section aria-labelledby="h-try">
<h2 id="h-try">Try it</h2>
<p>The button sends one request to this site's own compat route for <strong>${rich(sample.ep.name)}</strong>. The answer is a recorded sample, not live data. Nothing you type is sent, and no key is needed.</p>
<p><button type="button" class="button" data-try-route="${esc(path)}" title="Send one sample request (needs JavaScript)" aria-label="Send one sample request to the compat route, needs JavaScript">Send the sample request</button></p>
<div class="dead-output" aria-live="polite">
<p class="dead-status" data-try-status></p>
<pre tabindex="0" data-try-body hidden></pre>
</div>
<p>Whatever appears above is a recorded sample, not live data.</p>
<noscript>
<p>The button needs JavaScript. The same request from a terminal:</p>
<pre tabindex="0"><code>curl -H "X-Resurrect-Sample: 1" "${esc(origin + path)}"</code></pre>
</noscript>
</section>`;
  }
  const items = entry.endpoints.map((ep) => (ep.mapping
    ? `<li><strong>${rich(ep.name)}</strong>: ${routeStatement(routeFor(entry, ep, routes))}</li>`
    : `<li><strong>${rich(ep.name)}</strong>: No FoxAPIs equivalent. ${rich(ep.noEquivalentReason)}</li>`));
  return `<section aria-labelledby="h-try">
<h2 id="h-try">Try it</h2>
<p>There is no sample button on this page, because no compat route with a recorded sample exists for it.</p>
<ul>
${items.join('\n')}
</ul>
</section>`;
}

// Row 6308: no dead page is a dead end. Each one ends with the nearest replacement we can source (the one the vendor's
// own notice names, from data/successors.json), the API's status page when it has one, the Doomsday Check, the code
// scan and the API Sunset Calendar.
export function loadSuccessors() {
  return JSON.parse(readFileSync(join(root, 'data', 'successors.json'), 'utf8'));
}
const ext = (href, text, tip) => `<a href="${esc(href)}" target="_blank" rel="noopener noreferrer" title="${esc(tip)} (opens in a new tab)" aria-label="${esc(text)}: ${esc(tip)}, opens in a new tab">${esc(text)}</a>`;
export function whereNextSection(entry, successors = { apis: {}, service_pages: [] }) {
  const s = successors.apis?.[entry.id];
  const hasService = (successors.service_pages || []).includes(entry.id);
  const items = [];
  if (s && /^https:\/\//.test(s.url)) items.push(`<li>The nearest replacement, named in ${esc(entry.name)}'s own notice: ${ext(s.url, s.name, `${s.name}, the replacement the notice names`)}.</li>`);
  if (hasService) items.push(`<li>${ext(`https://watch.scriptsold.com/service/${entry.id}/`, `${entry.name}: status and replacements`, `Its end date, its notice and every replacement we have recorded`)}.</li>`);
  items.push(`<li>${ext('https://scriptsold.com/doomsday', 'Doomsday Check', 'Type any company you depend on and see its warning signs, free')}: is another company you depend on about to end something?</li>`);
  items.push(`<li>${ext('https://scriptsold.com/scan/', 'Scan your code', 'Find every API and package your code depends on, and which are ending')}: which dead or dying APIs your code still calls.</li>`);
  items.push(`<li>${ext('https://watch.scriptsold.com/calendar/', 'API Sunset Calendar', 'Every recorded end date, with what breaks and what to move to')}: every end date we have recorded.</li>`);
  return `<section aria-labelledby="h-next">
<h2 id="h-next">Where to go now</h2>
${s ? '' : `<p>No replacement for ${esc(entry.name)} is named in its notice. These still help:</p>\n`}<ul>
${items.join('\n')}
</ul>
</section>`;
}

export function renderPage(entry, ctx = {}) {
  if (!ctx.registry) Object.assign(ctx, loadData());
  if (!ctx.links) ctx.links = loadFoxLinks();
  if (!ctx.routes) ctx.routes = loadCompatRoutes();
  const { origin, linkCheck } = ctx;
  const m = pageModel(entry, { origin, linkCheck });
  const name = esc(entry.name);
  const parts = [];
  if (m.partial) {
    parts.push(`<section class="dead-notice dead-partial" aria-labelledby="h-partial">
<h2 id="h-partial">Partial replacement</h2>
<p>The replacement does not give back everything the old call did. In the registry's own words:</p>
<ul>
${m.partial.map((i) => `<li><strong>${rich(i.endpoint)}</strong>: ${rich(i.text)}</li>`).join('\n')}
</ul>
</section>`);
  }
  if (m.unverified) {
    const v = m.unverified;
    parts.push(`<section class="dead-notice dead-unverified" aria-labelledby="h-unverified">
<h2 id="h-unverified">Unverified</h2>
<p>${rich(v.note)}. Checked ${esc(v.checked_on)} against <a href="${esc(v.source)}" target="_blank" rel="noopener noreferrer" title="Published FoxAPIs contract (opens in a new tab)" aria-label="Published FoxAPIs contract, opens in a new tab">the published contract</a>. The registry still lists the mapping, but it has not been confirmed, so do not treat it as working.</p>
</section>`);
  }
  const flagHtml = m.flag ? `\n${linkFlagParagraph(entry, m.flag, linkCheck, 'dead-flag')}` : '';
  const ambiguous = m.ambiguous ? `\n<p class="dead-warning">${esc(AMBIGUOUS)}</p>` : '';
  parts.push(`<section aria-labelledby="h-status">
<h2 id="h-status">What ended and when</h2>
<p><span class="badge ${esc(m.statusWord)}">${esc(m.statusWord)}${m.statusDate ? ' ' + esc(m.statusDate) : ''}</span> ${name} ${esc(m.statusText)}.</p>
<p class="dead-summary">${rich(m.summary)}</p>
<p><a href="${esc(m.source.url)}" target="_blank" rel="noopener noreferrer" title="Source notice for ${name} (opens in a new tab)" aria-label="Source notice for ${name}, opens in a new tab">Source notice</a>, read ${esc(m.source.readOn)}.</p>${flagHtml}${ambiguous}
</section>`);
  const firstMapped = entry.endpoints.findIndex((e) => e.mapping);
  parts.push(`<section aria-labelledby="h-calls">
<h2 id="h-calls">Old call and revived code</h2>
${entry.endpoints.map((ep, i) => endpointSection(entry, ep, i === (firstMapped >= 0 ? firstMapped : 0), ctx)).join('\n')}
</section>`);
  const mapped = entry.endpoints.filter((e) => e.mapping);
  if (mapped.length) {
    parts.push(`<section aria-labelledby="h-fields">
<h2 id="h-fields">Fields that come back, and fields that do not</h2>
${mapped.map((ep) => fieldsBlock(entry, ep, ctx.routes)).join('\n')}
</section>`);
  }
  const tryIt = tryItSection(entry, ctx);
  parts.push(tryIt);
  if (hasCompatRoute(entry, ctx.routes)) {
    parts.push(`<section aria-labelledby="h-key">\n<h2 id="h-key">Your own FoxAPIs key</h2>\n<p>Live answers from the compat route and the revived code need a FoxAPIs key.</p>\n${signupParagraph(origin, `/dead/${entry.id}/`)}\n</section>`);
  }
  parts.push(whereNextSection(entry, ctx.successors || (ctx.successors = loadSuccessors())));
  const script = tryIt.includes('data-try-route') ? '\n<script src="/dead/try-it.js" defer></script>' : '';
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="${CSP}">
<meta name="referrer" content="no-referrer">
<title>${esc(m.title)}</title>
<meta name="description" content="${esc(m.description)}">
<link rel="canonical" href="${esc(m.canonical)}">
<link rel="stylesheet" href="/styles.css">
<script src="/video-gate.js"></script>
</head>
<body>
<a class="skip" href="#main-content" title="Skip to the page content" aria-label="Skip to the page content">Skip to the page</a>
<header class="top">
<h1>${esc(m.title)}</h1>
<p class="lead"><a href="/" title="Back to the paste box" aria-label="Back to the paste box">Back to the paste box</a> or <a href="/graveyard" title="Back to the graveyard" aria-label="Back to the graveyard">back to the graveyard</a>.</p>
</header>
<main id="main-content">
${parts.join('\n')}
</main>
<footer>
<p class="disclaimer">${esc(DISCLAIMER)}</p>
<p>Built for Kiroween 2026. Source and licence (MIT): <a href="https://github.com/OsakaSaul/scriptsold" target="_blank" rel="noopener noreferrer" title="Source code on GitHub (opens in a new tab)" aria-label="Source code on GitHub, opens in a new tab">github.com/OsakaSaul/scriptsold</a>.</p>
</footer>
<script type="module" src="/video-page.js"></script>${script}
</body>
</html>
`;
}

// Renders every page. With write: true, writes public/dead/<id>/index.html and removes
// directories under public/dead/ that no entry owns. Returns Map id -> html.
export function buildDeadPages({ write = true, registry, catalog, linkCheck, origin, outDir = join(root, 'public', 'dead') } = {}) {
  if (!registry) ({ registry, catalog } = loadData());
  if (linkCheck === undefined) linkCheck = loadLinkCheck();
  if (!origin) origin = loadSite().origin;
  assertDetected(registry, catalog);
  const pages = new Map();
  for (const entry of registry.apis) pages.set(entry.id, renderPage(entry, { origin, linkCheck, registry, catalog }));
  if (write) {
    mkdirSync(outDir, { recursive: true });
    for (const d of readdirSync(outDir, { withFileTypes: true })) {
      if (d.isDirectory() && !pages.has(d.name)) rmSync(join(outDir, d.name), { recursive: true, force: true });
    }
    for (const [id, html] of pages) {
      mkdirSync(join(outDir, id), { recursive: true });
      writeFileSync(join(outDir, id, 'index.html'), html);
    }
  }
  return pages;
}
