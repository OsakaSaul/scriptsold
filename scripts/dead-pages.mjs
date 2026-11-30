// Model for the /dead/<id>/ pages: example calls, titles, notices and the engine check.
// Pure functions. Nothing here reads a file; callers pass the registry and the catalog.
import { readFileSync, writeFileSync, mkdirSync, readdirSync, rmSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { resurrect } from '../src/resurrect.js';
import { statusPhrase } from '../src/emit.js';
import { loadData } from '../src/node.js';
import { esc, rich, loadLinkCheck, loadSite, linkFlagMap, linkFlagParagraph } from './page-parts.mjs';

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

// Page title and heading (requirement 2). "shut down" only for ended entries.
export function titleFor(entry) {
  const name = entry.name;
  const mapped = isMapped(entry);
  const tail = !mapped ? 'no FoxAPIs equivalent' : isUnverified(entry) ? 'replacement unverified' : 'working replacement';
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
    const text = m.result.rawNote || m.result.oldShapeNote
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
        if (r.matches[0].mapped !== Boolean(ep.mapping)) {
          throw new Error(`${where}: the engine says mapped=${r.matches[0].mapped}, the registry says ${Boolean(ep.mapping)}`);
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

export function renderPage(entry, { origin, linkCheck }) {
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
  for (const entry of registry.apis) pages.set(entry.id, renderPage(entry, { origin, linkCheck }));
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
