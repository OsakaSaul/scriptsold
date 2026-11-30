// Model for the /dead/<id>/ pages: example calls, titles, notices and the engine check.
// Pure functions. Nothing here reads a file; callers pass the registry and the catalog.
import { resurrect } from '../src/resurrect.js';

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
