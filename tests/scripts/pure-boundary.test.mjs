import test from 'node:test';
import assert from 'node:assert/strict';
import { builtinModules } from 'node:module';
import { checkFile } from '../../scripts/rules.mjs';

const violations = text => checkFile({ path: 'js/lib/example.js', text }).map(v => v.rule);
test('pure core rejects bare and prefixed Node builtins including literal import aliases', () => {
  for (const name of builtinModules) {
    for (const spec of [name, `node:${name.replace(/^node:/, '')}`]) {
      assert.deepEqual(violations(`import * as api from '${spec}';`), ['impure-lib'], spec);
    }
  }
  for (const text of [
    "export { readFile } from 'fs/promises';",
    "const path = 'fs/promises'; const alias = path; import(alias);",
    "const path = 'fs/' + 'promises'; require(path);",
    "const path = `node:${'fs'}/promises`; import(path);",
  ]) assert.deepEqual(violations(text), ['impure-lib'], text);
  assert.deepEqual(violations("import { value } from './fs/promises.js';"), []);
});

test('pure core rejects Date calls with any arguments while permitting explicit Date construction', () => {
  for (const text of ['Date();', 'Date(0);', '(Date)();', 'const clock = Date; clock();']) {
    assert.ok(violations(text).includes('impure-lib'), text);
  }
  assert.deepEqual(violations('new Date(0); new Date(key); Date.parse(key); Date.UTC(2026, 0, 1);'), []);
});
