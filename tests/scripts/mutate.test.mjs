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
