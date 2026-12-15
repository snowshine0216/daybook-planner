import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildVerdict } from '../../scripts/verdict.mjs';

const meta = { runId: 'r1', commit: 'abc', dirty: false, task: 'T0' };
const ok = [{ name: 'rules', ok: true }, { name: 'unit', ok: true }, { name: 'e2e', ok: true }];

test('PASS only when every step and every journey check passed', () => {
  const v = buildVerdict(ok, { J0: [{ name: 'a', ok: true }] }, meta);
  assert.equal(v.verdict, 'PASS');
  assert.deepEqual(v.journeys, { J0: { ok: true, checks: 1, failed: [] } });
});

test('a failed step or check makes it FAIL and names what failed', () => {
  const v = buildVerdict([...ok.slice(0, 2), { name: 'e2e', ok: false }], { J0: [{ name: 'a', ok: true }, { name: 'b', ok: false }] }, meta);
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
