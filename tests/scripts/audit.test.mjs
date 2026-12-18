import test from 'node:test';
import assert from 'node:assert/strict';
import { gradeDetails } from '../../scripts/gate-policy.mjs';
import { verifyCorrections } from '../../scripts/corrections.mjs';
import { checkFile } from '../../scripts/rules.mjs';

const commit = 'a'.repeat(40);
const header = ['Verdict: PASS', 'Task: TRUST', 'Run: 20261217T120000Z', 'Commit: ' + commit,
  'Independent: yes', '', '| Criterion | Result | Evidence |', '|---|---|---|'];
const criteria = ['D1','D2'].map(id => ({id, evidenceType: 'unit'}));
const inspect = (...rows) => gradeDetails({ files: ['verification/verdicts/TRUST.md'], parents: [commit],
  grade: [...header, ...rows, '| J5 | MET | J5/checks.json |'].join('\n'), ids: ['J5'], criteria });

test('each criterion requires its own row and exact evidence token', () => {
  const first = '| D1 | MET | unit.log |';
  const last = '| D2 | MET | unit.log |';
  assert.doesNotThrow(() => inspect(first,last));
  assert.throws(() => inspect('| D1 D2 | MET | unit.log |'));
  assert.throws(() => inspect(first, '| D2 | MET | nonexistent/unit.log |'));
  assert.throws(() => inspect(first, '| D2 | MET | unit.log.bak |'));
  assert.throws(() => inspect(first, last, '| D3 | MET | unit.log |'));
  assert.throws(() => inspect(first, last, '| J5 | MET | J5/checks.json |'));
});

test('a green rules stage cannot prove a nonexistent correction check', () => {
  const run = rules => verifyCorrections({ ledgerIds: ['C1'], registry: { C1: { rules } },
    rulesPassed: true, executedRules: ['docs-placement'] });
  assert.equal(run(['docs-placement']).ok, true);
  assert.equal(run(['invented']).ok, false);
  assert.equal(run(['docs-placement', 'docs-placement']).ok, false);
});

test('computed clock calls and nonliteral import paths cannot bypass the core boundary', () => {
  const rule = text => checkFile({ path: 'js/lib/probe.js', text }).map(r => r.rule);
  for (const text of ["Date['now']()", 'const {now: n} = Date; n()', 'const { now } = Date; now()',
    'const clock = Date; clock.now()', "const p = 'node:fs'; import(p)", "const r = Math['ran'+'dom']"]) {
    assert.ok(rule(text).includes('impure-lib'), text);
  }
  assert.ok(rule("const p = '../prototype/spike/a.js'; import(p)").includes('prototype-import'));
  assert.deepEqual(rule("const note = \"Date['now']()\"; const {now} = settings;"), []);
});

test('computed destructuring and mutable aliases cannot hide a clock', () => {
  for (const text of ["const {['now']: n} = Date; n()", "const k='now'; const {[k]:n}=Date;n()",
    'let clock = Date; clock.now()', 'const {Date: clock}=globalThis;clock.now()', "globalThis['Date']['now']()"]) {
    assert.ok(checkFile({ path: 'js/lib/alias.js', text }).some(x => x.rule === 'impure-lib'), text);
  }
});
