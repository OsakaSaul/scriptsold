import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { spawnSync } from 'node:child_process';
import { data, havePython } from './helpers.js';
import { exampleCall, titleFor, partialNotice, assertDetected, LANGS } from '../scripts/dead-pages.mjs';

const { registry, catalog } = data;
const proxycurl = registry.apis.find((a) => a.id === 'proxycurl');
const personProfile = proxycurl.endpoints.find((e) => e.id === 'person_profile');
const clone = () => structuredClone(registry);

test('example call for Proxycurl person_profile, golden strings in three languages', () => {
  const host = proxycurl.hosts[0];
  assert.equal(
    exampleCall(proxycurl, personProfile, 'js'),
    `async function oldCall(${personProfile.oldParams.join(', ')}) {\n  const res = await fetch(\`https://${host}${personProfile.oldPath}?${personProfile.oldParams.map((p) => `${p}=\${${p}}`).join('&')}\`, { method: "GET" });\n  return res.json();\n}\n`,
  );
  assert.equal(
    exampleCall(proxycurl, personProfile, 'py'),
    `def old_call(${personProfile.oldParams.join(', ')}):\n    response = requests.get(f"https://${host}${personProfile.oldPath}?${personProfile.oldParams.map((p) => `${p}={${p}}`).join('&')}")\n    return response.json()\n`,
  );
  assert.equal(
    exampleCall(proxycurl, personProfile, 'curl'),
    `curl -X GET "https://${host}${personProfile.oldPath}?${personProfile.oldParams.map((p) => `${p}=$${p.toUpperCase()}`).join('&')}"\n`,
  );
});

test('example calls hold no header, key or value', () => {
  for (const api of registry.apis) for (const ep of api.endpoints) for (const lang of LANGS) {
    const code = exampleCall(api, ep, lang);
    assert.ok(!/authorization|bearer|api[_-]?key|headers/i.test(code), `${api.id}/${ep.id} ${lang}`);
  }
});

test('titleFor follows the table for all 22 entries', () => {
  assert.equal(registry.apis.length, 22);
  const count = {};
  for (const e of registry.apis) {
    const t = titleFor(e);
    const mapped = e.endpoints.some((x) => x.mapping);
    const unverified = mapped && e.endpoints.filter((x) => x.mapping).every((x) => x.mapping.verification);
    const tail = !mapped ? 'no FoxAPIs equivalent' : unverified ? 'replacement unverified' : 'working replacement';
    const head = e.status === 'ended' ? `${e.name} shut down` : e.status === 'scheduled' ? `${e.name} ending ${e.date}` : `${e.name} moved`;
    assert.equal(t, `${head}: ${tail}`);
    assert.equal(t.includes('shut down'), e.status === 'ended', `"shut down" only for ended: ${t}`);
    const key = `${e.status}/${mapped ? (unverified ? 'unverified' : 'mapped') : 'unmapped'}`;
    count[key] = (count[key] || 0) + 1;
  }
  assert.deepEqual(count, {
    'ended/mapped': 3,
    'ended/unverified': 1,
    'ended/unmapped': 11,
    'scheduled/mapped': 1,
    'scheduled/unmapped': 1,
    'moved/mapped': 2,
    'moved/unmapped': 3,
  });
  const alexa = registry.apis.find((a) => a.id === 'alexa-awis');
  assert.equal(titleFor(alexa), `${alexa.name} shut down: replacement unverified`);
});

test('titles are unique', () => {
  const titles = registry.apis.map(titleFor);
  assert.equal(new Set(titles).size, titles.length);
});

test('partialNotice: every mapped entry has one, unmapped entries have none, text is the registry words', () => {
  for (const e of registry.apis) {
    const n = partialNotice(e);
    if (!e.endpoints.some((x) => x.mapping)) { assert.equal(n, null, e.id); continue; }
    assert.ok(n && n.length > 0, `${e.id} should show a Partial notice`);
    for (const item of n) {
      const ep = e.endpoints.find((x) => x.name === item.endpoint);
      const r = ep.mapping.result;
      assert.ok([r.pageNote, r.rawNote, r.oldShapeNote].includes(item.text) || /come back null/.test(item.text));
    }
  }
});

test('the engine finds all 117 example calls exactly once as the right entry and endpoint', () => {
  const endpoints = registry.apis.reduce((n, a) => n + a.endpoints.length, 0);
  assert.equal(endpoints, 39);
  assert.equal(assertDetected(registry, catalog), 117);
});

test('a registry change that breaks detection fails with the entry and endpoint named', () => {
  const r = clone();
  const api = r.apis.find((a) => a.id === 'proxycurl');
  api.endpoints.find((e) => e.id === 'person_profile').pathPattern = '^/never-matches$';
  assert.throws(() => assertDetected(r, catalog), /proxycurl\/person_profile/);
});

test('a parameter name that is not a valid identifier fails with its name', () => {
  const api = structuredClone(proxycurl);
  const ep = api.endpoints.find((e) => e.id === 'person_profile');
  ep.oldParams = ['good', 'bad-name'];
  assert.throws(() => exampleCall(api, ep, 'js'), /bad-name/);
  ep.oldParams = ['class'];
  assert.throws(() => exampleCall(api, ep, 'py'), /class/);
});

test('every JavaScript example parses', () => {
  for (const api of registry.apis) for (const ep of api.endpoints) {
    assert.doesNotThrow(() => new vm.Script(exampleCall(api, ep, 'js')), `${api.id}/${ep.id}`);
  }
});

test('every Python example compiles (one process)', { skip: !havePython() }, () => {
  const sources = [];
  for (const api of registry.apis) for (const ep of api.endpoints) sources.push({ id: `${api.id}/${ep.id}`, code: exampleCall(api, ep, 'py') });
  const script = 'import sys, json\nbad = []\nfor s in json.load(sys.stdin):\n    try:\n        compile(s["code"], s["id"], "exec")\n    except SyntaxError as e:\n        bad.append(s["id"] + ": " + str(e))\nprint(json.dumps(bad))\n';
  const t0 = Date.now();
  const r = spawnSync('python', ['-c', script], { input: JSON.stringify(sources), encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(JSON.parse(r.stdout), []);
  console.log(`# python compile of ${sources.length} examples: ${Date.now() - t0} ms`);
});
