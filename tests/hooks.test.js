// Checks on the Kiro hook files in .kiro/hooks (task 20).
//
// Two hooks were useless for a week and nothing said so:
//  - check-secrets-on-save.json used action type "prompt". Kiro only accepts "command" or
//    "agent", so it rejected the whole file at every session start.
//  - run-tests-on-save.json had a matcher whose separator class, written [\\/] in JSON, compiled
//    to [\/] (a forward slash only). Kiro tests the matcher against the absolute path it passes
//    to the hook, which on Windows has backslashes, so the pattern could never match.
//
// The rules below are copied from Kiro's own hook schema (the u6e and VDa definitions in
// kiro.kiro-agent/dist/extension.js, read 2026-11-30): a file is { version: "v1", hooks: [...] },
// a hook has name, trigger, optional matcher string (compiled with new RegExp and tested against
// the file path for file triggers), and an action that is { type: "command", command } or
// { type: "agent", prompt }. If Kiro changes its schema, this test will not know; the check that
// matters is the Kiro log line "registered" count at session start.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { root } from './helpers.js';

const dir = join(root, '.kiro', 'hooks');
const files = readdirSync(dir).filter((f) => f.endsWith('.json')).sort();

const TRIGGERS = ['PostFileCreate', 'PostFileSave', 'PostFileDelete', 'PreToolUse', 'PermissionRequest', 'PostToolUse', 'UserPromptSubmit', 'SessionStart', 'Stop', 'PreCompact', 'PostCompact', 'PreTaskExec', 'PostTaskExec', 'Manual'];
const FILE_TRIGGERS = ['PostFileCreate', 'PostFileSave', 'PostFileDelete'];
const HOOK_KEYS = ['name', 'description', 'trigger', 'matcher', 'action', 'timeout', 'enabled', 'confirm'];

const load = (f) => JSON.parse(readFileSync(join(dir, f), 'utf8'));

test('there is at least one hook file', () => {
  assert.ok(files.length >= 2, `found ${files.length} hook file(s)`);
});

for (const f of files) {
  test(`${f} follows Kiro's hook schema`, () => {
    const doc = load(f);
    assert.equal(doc.version, 'v1');
    assert.ok(Array.isArray(doc.hooks) && doc.hooks.length >= 1, 'hooks[] must have at least one entry');
    for (const h of doc.hooks) {
      for (const k of Object.keys(h)) assert.ok(HOOK_KEYS.includes(k), `unknown key "${k}" (Kiro would drop it silently)`);
      assert.ok(typeof h.name === 'string' && h.name.length > 0, 'name is required');
      assert.ok(TRIGGERS.includes(h.trigger), `unknown trigger ${h.trigger}`);
      if (h.matcher !== undefined) {
        assert.equal(typeof h.matcher, 'string');
        assert.doesNotThrow(() => new RegExp(h.matcher), 'matcher must compile as a regular expression');
      }
      if (h.timeout !== undefined) assert.ok(Number.isInteger(h.timeout) && h.timeout >= 0, 'timeout must be an integer >= 0 (seconds)');
      if (h.enabled !== undefined) assert.equal(typeof h.enabled, 'boolean');
      assert.ok(h.action && typeof h.action === 'object', 'action is required');
      if (h.action.type === 'command') {
        assert.deepEqual(Object.keys(h.action).sort(), ['command', 'type']);
        assert.ok(typeof h.action.command === 'string' && h.action.command.length > 0, 'command must be non-empty');
      } else if (h.action.type === 'agent') {
        assert.deepEqual(Object.keys(h.action).sort(), ['prompt', 'type']);
        assert.ok(typeof h.action.prompt === 'string' && h.action.prompt.length > 0, 'prompt must be non-empty');
      } else {
        assert.fail(`action.type "${h.action.type}" is not "command" or "agent"`);
      }
    }
  });
}

// What each file-trigger matcher must and must not match. Kiro passes an absolute path, with
// backslashes on Windows, so both styles are tried, and a relative path as well.
const WIN = 'C:\\Users\\dev\\repo\\';
const POSIX = '/home/dev/repo/';
const EXPECT = {
  'run-tests-on-save.json': {
    yes: ['tests\\a.test.js', 'scripts\\check-links.mjs', 'functions\\compat\\[[path]].js', 'src\\detect.js', 'src\\compat\\translate.js'],
    no: ['public\\engine\\detect.js', 'public\\app.js', 'submission\\kiro-usage.md', 'node_modules\\x\\src\\a.js', 'tests\\notes.txt', 'mysrc\\a.js'],
  },
  'check-secrets-on-save.json': {
    yes: ['submission\\kiro-usage.md', 'tests\\a.test.js', 'data\\registry.json', 'public\\app.js', 'src\\detect.js'],
    no: ['public\\engine\\detect.js', 'node_modules\\x\\a.js', 'public\\styles.css', 'LICENSE'],
  },
};

for (const f of files) {
  test(`${f}: its matcher matches the paths it should, as Kiro passes them`, () => {
    const exp = EXPECT[f];
    assert.ok(exp, `add expectations for ${f} to tests/hooks.test.js`);
    const h = load(f).hooks[0];
    assert.ok(FILE_TRIGGERS.includes(h.trigger) && h.matcher, 'this check is for file-trigger hooks with a matcher');
    const re = new RegExp(h.matcher);
    for (const [prefix, sep] of [[WIN, '\\'], [POSIX, '/']]) {
      for (const p of exp.yes) assert.ok(re.test(prefix + p.replaceAll('\\', sep)), `should match ${prefix}${p.replaceAll('\\', sep)}`);
      for (const p of exp.no) assert.ok(!re.test(prefix + p.replaceAll('\\', sep)), `should not match ${prefix}${p.replaceAll('\\', sep)}`);
    }
    for (const p of exp.yes.filter((x) => /^(tests|scripts|src|functions|submission|data|public)/.test(x))) {
      if (f === 'run-tests-on-save.json' && !/^(tests|scripts|src|functions)/.test(p)) continue;
      assert.ok(re.test(p.replaceAll('\\', '/')), `should match the relative path ${p.replaceAll('\\', '/')}`);
    }
  });
}
