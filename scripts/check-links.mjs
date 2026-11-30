// Requests every source link in data/registry.json and reports what came back.
// Run by hand when you want to know; it is not part of npm test or npm run build,
// because those must work offline.
//
//   node scripts/check-links.mjs            print the report
//   node scripts/check-links.mjs --write    also write data/link-check.json (used by the graveyard page)
//
// Result words:
//   ok           answered 2xx at the same address (a trailing slash or letter case does not count as a change)
//   redirected   answered 2xx, but at a different page. Look at it by hand: it may be a moved page or a home page.
//   blocked      the site answered 401, 403, 429 or 999: it refuses automated requests. This is NOT a dead link.
//   dead         404 or 410
//   unreachable  no answer (DNS, timeout, connection) or a 5xx. Try again later before calling it dead.
//
// A dead link does not change what the registry says. The shutdown claim rests on the notice as it was
// read on source.read_on; the graveyard page shows that date next to the flag.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
export const USER_AGENT = 'resurrect-link-check/1.0 (+https://github.com/OsakaSaul/scriptsold)';
const TIMEOUT_MS = 20000;

export function normalisePath(u) {
  return new URL(u).pathname.replace(/\/+$/, '').toLowerCase();
}

// Turns one answer into a result word. `finalUrl` is the address after redirects.
export function classify(status, requestedUrl, finalUrl) {
  if (status >= 200 && status < 300) {
    if (finalUrl && normalisePath(finalUrl) !== normalisePath(requestedUrl)) return 'redirected';
    return 'ok';
  }
  if (status === 401 || status === 403 || status === 429 || status === 999) return 'blocked';
  if (status === 404 || status === 410) return 'dead';
  return 'unreachable';
}

// Asks for one address. HEAD first; some servers refuse HEAD, so a failed HEAD is repeated as GET.
// `doFetch` is passed in so tests never touch the network.
export async function checkLink(url, doFetch = fetch) {
  const attempt = async (method) => {
    const res = await doFetch(url, { method, redirect: 'follow', headers: { 'User-Agent': USER_AGENT, Accept: 'text/html,*/*' }, signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (res.body && res.body.cancel) await res.body.cancel().catch(() => {});
    return res;
  };
  let res;
  try {
    res = await attempt('HEAD');
    if (res.status >= 400) res = await attempt('GET');
  } catch {
    try {
      res = await attempt('GET');
    } catch (e) {
      return { status: 'unreachable', http: null, final_url: null, note: String((e && e.cause && e.cause.code) || (e && e.name) || 'no answer') };
    }
  }
  const final = res.url && res.url !== url ? res.url : null;
  const status = classify(res.status, url, res.url || url);
  const out = { status, http: res.status, final_url: final };
  if (status === 'redirected') out.note = 'answered at a different page; check by hand';
  if (status === 'blocked') out.note = 'the site refuses automated requests; open it in a browser to confirm';
  return out;
}

// Checks each distinct address once, a few at a time, and returns one row per registry entry.
export async function checkRegistry(registry, doFetch = fetch, concurrency = 4) {
  const urls = [...new Set(registry.apis.map((a) => a.source.url))];
  const byUrl = new Map();
  let next = 0;
  async function worker() {
    while (next < urls.length) {
      const u = urls[next++];
      byUrl.set(u, await checkLink(u, doFetch));
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, urls.length) }, worker));
  return registry.apis.map((a) => ({ id: a.id, url: a.source.url, read_on: a.source.read_on, ...byUrl.get(a.source.url) }));
}

export function formatReport(rows) {
  const lines = rows.map((r) => `${r.status.padEnd(11)} ${String(r.http ?? '-').padEnd(4)} ${r.id.padEnd(28)} ${r.url}${r.final_url ? `\n${' '.repeat(45)}-> ${r.final_url}` : ''}${r.note ? `\n${' '.repeat(45)}(${r.note})` : ''}`);
  const count = (w) => rows.filter((r) => r.status === w).length;
  lines.push('', `${rows.length} entries: ${count('ok')} ok, ${count('redirected')} redirected, ${count('blocked')} blocked, ${count('dead')} dead, ${count('unreachable')} unreachable`);
  return lines.join('\n');
}

if (process.argv[1] && resolve(fileURLToPath(import.meta.url)) === resolve(process.argv[1])) {
  const registry = JSON.parse(readFileSync(join(root, 'data', 'registry.json'), 'utf8'));
  const rows = await checkRegistry(registry);
  console.log(formatReport(rows));
  if (process.argv.includes('--write')) {
    const report = { about: 'Result of scripts/check-links.mjs. A dead link does not change a shutdown claim: the claim rests on the notice as read on read_on.', checked_on: new Date().toISOString().slice(0, 10), results: rows };
    writeFileSync(join(root, 'data', 'link-check.json'), JSON.stringify(report, null, 2) + '\n');
    console.log('wrote data/link-check.json');
  }
  process.exitCode = rows.some((r) => r.status === 'dead' || r.status === 'unreachable') ? 1 : 0;
}
