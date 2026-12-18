import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildVerdict } from '../../scripts/verdict.mjs';

const meta = { runId: 'r1', commit: 'abc', dirty: false, task: 'T0' };
const ok = ['rules','typecheck','unit','mutate','e2e'].map(name => ({ name, ok: true }));

test('PASS only when every step and every journey check passed', () => {
  const v = buildVerdict(ok, { J0: [{ name: 'a', ok: true }] }, meta);
  assert.equal(v.verdict, 'PASS');
  assert.deepEqual(v.journeys, { J0: { ok: true, checks: 1, failed: [] } });
});

test('a failed step or check makes it FAIL and names what failed', () => {
  const v = buildVerdict([...ok.slice(0, -1), { name: 'e2e', ok: false }], { J0: [{ name: 'a', ok: true }, { name: 'b', ok: false }] }, meta);
  assert.equal(v.verdict, 'FAIL');
  assert.deepEqual(v.failed, ['step:e2e', 'J0:b']);
});

test('no journeys at all is not a pass (nothing was proven)', () => {
  assert.equal(buildVerdict(ok, {}, meta).verdict, 'FAIL');
});

test('a dirty tree is recorded so the verdict is not mistaken for a commit\'s', () => {
  const v = buildVerdict(ok, { J0: [{ name: 'a', ok: true }] }, { ...meta, dirty: true });
  assert.equal(v.dirty, true);
  assert.equal(v.verdict, 'PASS');
});

test('a journey with zero checks is not proof (T0 grade D2)', () => {
  assert.deepEqual(buildVerdict(ok, { J0: [] }, meta).failed, ['J0:no checks recorded']);
});

test('every step must have run', () => {
  assert.deepEqual(buildVerdict(ok.slice(0, -1), { J0: [{ name: 'a', ok: true }] }, meta).failed, ['step:e2e did not run']);
});

test("the task's own journeys must be in the run, and a --grep run can't close a task", () => {
  const j = { J0: [{ name: 'a', ok: true }] };
  assert.deepEqual(buildVerdict(ok, j, { ...meta, task: 'T1' }, ['J1']).failed, ['missing journey J1']);
  assert.deepEqual(buildVerdict(ok, j, { ...meta, grep: 'J0' }).failed, ['partial run (--grep J0) cannot close a task']);
});

test('a fast check or failed corrections cannot pass verdict (C02/C03)', () => {
  const j = { J0: [{ name: 'a', ok: true }] };
  assert.equal(buildVerdict(ok, j, { ...meta, mode: 'fast' }).verdict, 'FAIL');
  assert.equal(buildVerdict(ok, j, { ...meta, corrections: { ok: false, problems: ['C1 skipped'] } }).verdict, 'FAIL');
  assert.equal(buildVerdict(ok, j, { ...meta, mode: 'full', corrections: { ok: true, problems: [] } }).verdict, 'PASS');
});

test('journeysForTask reads the Task column of verification/feature-map.md', async () => {
  const { journeysForTask } = await import('../../scripts/verdict.mjs');
  const md = '| Id | Journey | Outcome | Task | Status |\n|---|---|---|---|---|\n| J0 | a | b | T0 | built |\n| J10 | c | d | T6 | planned |\n| J11 | e | f | T6 | planned |';
  assert.deepEqual(journeysForTask(md, 'T6'), ['J10', 'J11']);
  assert.deepEqual(journeysForTask(md, 'T2'), []);
});

test('full evidence requires one type check and one mutation run', () => {
  const body = { J0: [{ name: 'test', ok: true }] };
  for (const stage of ['typecheck', 'mutate']) {
    const step = { name: stage, ok: true };
    const without = ok.filter(s => s.name !== stage);
    assert.equal(buildVerdict(without, body, { mode: 'full' }).verdict, 'FAIL');
    assert.equal(buildVerdict([...ok, step], body, { mode: 'full' }).verdict, 'FAIL');
  }
});

test('journey checks require literal boolean true and unique nonempty names (D7)', async () => {
  const { verifyCorrections } = await import('../../scripts/corrections.mjs');
  for (const bad of [[{ name: 'a', ok: 'false' }], [{ name: 'a', ok: 'skipped' }], [{ name: 'a', ok: 1 }], [{ name: ' ', ok: true }], [{ ok: true }], [{ name: 'a', ok: true }, { name: 'a', ok: true }]]) {
    const v = buildVerdict(ok, { J13: bad }, { ...meta, mode: 'full' }, ['J13']);
    assert.equal(v.verdict, 'FAIL', JSON.stringify(bad));
    assert.equal(v.journeys.J13.ok, false, JSON.stringify(bad));
    assert.equal(verifyCorrections({ ledgerIds: ['C20'], registry: { C20: { journeys: ['J13'] } }, verdict: v }).ok, false);
  }
  const forged = { journeys: { J13: { ok: 'false', checks: 1 } } };
  assert.equal(verifyCorrections({ ledgerIds: ['C20'], registry: { C20: { journeys: ['J13'] } }, verdict: forged }).ok, false);
});
