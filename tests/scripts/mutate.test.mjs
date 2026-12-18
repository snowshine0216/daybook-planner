import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MUTANTS, applyMutant } from '../../scripts/mutants.mjs';

test('every declared mutant matches live source and alters it cleanly (C09)', () => {
  assert.ok(MUTANTS.some((m) => m.batch === 'scheduling'));
  assert.ok(MUTANTS.some((m) => m.batch === 'gate'));
  for (const m of MUTANTS) {
    const src = readFileSync(m.file, 'utf8');
    const mutated = applyMutant(src, m);
    assert.notEqual(mutated, src, m.id);
  }
  assert.throws(() => applyMutant('const x = 1;', { id: 'bad', file: 'x.js', find: 'missing', replace: 'y' }));
});

test('an unrelated exit, crash or skipped control cannot kill a mutant', async () => {
  const { provedKill } = await import('../../scripts/mutation-proof.mjs');
  const target = { file: 'test.mjs', name: 'daily cap' };
  const failed = { ...target, assertion: true, status: 'failed' };
  const pass = { ...target, status: 'passed' };
  assert.equal(provedKill(target, [pass], [failed], 1), true);
  for (const change of [{ name: 'other' }, { file: 'wrong' }, { assertion: false }, { status: 'skipped' }]) {
    assert.equal(provedKill(target, [pass], [{ ...failed, ...change }], 1), false);
  }
  assert.equal(provedKill(target, [failed], [failed], 1), false);
  assert.equal(provedKill(target, [pass], [failed], null), false);
});
