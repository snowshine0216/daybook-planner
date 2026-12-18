import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseCorrectionIds, verifyCorrections } from '../../scripts/corrections.mjs';

const sampleLedger = '| Id | Date | Mistake | Check |\n|---|---|---|---|\n| C1 | 2026-12-15 | m1 | r1 |\n| C2 | 2026-12-15 | m2 | r2 |\n';
const sampleRegistry = {
  C1: { rules: ['docs-placement'], unit: [{ file: 'tests/a.test.mjs', name: 'check a' }], journeys: [] },
  C2: { rules: [], unit: [{ file: 'tests/b.test.mjs', name: 'check b' }], journeys: ['J15'] },
};
const goodUnits = [
  { file: 'tests/a.test.mjs', name: 'check a', status: 'passed' },
  { file: 'tests/b.test.mjs', name: 'check b', status: 'passed' },
];
const goodVerdict = { journeys: { J15: { ok: true, checks: 10 } } };

test('parseCorrectionIds reads every C-row from verification/corrections.md', () => {
  assert.deepEqual(parseCorrectionIds(sampleLedger), ['C1', 'C2']);
  const realIds = parseCorrectionIds(readFileSync('verification/corrections.md', 'utf8'));
  assert.deepEqual(realIds, Array.from({ length: 16 }, (_, i) => 'C' + (i + 1)));
});

test('verifyCorrections passes when every ledger row has executed passing checks (C02)', () => {
  const res = verifyCorrections({
    ledgerIds: ['C1', 'C2'], registry: sampleRegistry,
    unitResults: goodUnits, verdict: goodVerdict, rulesPassed: true, executedRules: ['docs-placement'],
  });
  assert.equal(res.ok, true);
  assert.deepEqual(res.problems, []);
  assert.equal(res.checked, 2);
});

test('verifyCorrections rejects skipped or failed unit tests (C02)', () => {
  const skipped = verifyCorrections({
    ledgerIds: ['C1', 'C2'], registry: sampleRegistry,
    unitResults: [{ file: 'tests/a.test.mjs', name: 'check a', status: 'skipped' }, goodUnits[1]],
    verdict: goodVerdict, rulesPassed: true, executedRules: ['docs-placement'],
  });
  assert.equal(skipped.ok, false);
  assert.ok(skipped.problems.some((p) => p.includes('C1') && p.includes('skipped')));
});

test('verifyCorrections rejects unlinked ledger rows, failing rules and failed journeys (C02)', () => {
  const missing = verifyCorrections({
    ledgerIds: ['C1', 'C2', 'C3'], registry: sampleRegistry,
    unitResults: goodUnits, verdict: goodVerdict, rulesPassed: true, executedRules: ['docs-placement'],
  });
  assert.equal(missing.ok, false);
  assert.ok(missing.problems.some((p) => p.includes('C3')));
  const badJourney = verifyCorrections({
    ledgerIds: ['C1', 'C2'], registry: sampleRegistry,
    unitResults: goodUnits, verdict: { journeys: { J15: { ok: false, checks: 10 } } }, rulesPassed: false,
  });
  assert.equal(badJourney.ok, false);
  assert.ok(badJourney.problems.some((p) => p.includes('J15')));
  assert.ok(badJourney.problems.some((p) => p.includes('docs-placement')));
});

test('repository correction-checks registry matches verification/corrections.md one to one (C02)', () => {
  const ledgerIds = parseCorrectionIds(readFileSync('verification/corrections.md', 'utf8'));
  const registry = JSON.parse(readFileSync('verification/correction-checks.json', 'utf8'));
  assert.deepEqual(Object.keys(registry).sort(), [...ledgerIds].sort());
  for (const [id, entry] of Object.entries(registry)) {
    const total = (entry.rules?.length ?? 0) + (entry.unit?.length ?? 0) + (entry.journeys?.length ?? 0);
    assert.ok(total > 0, `${id} must declare at least one executable check`);
  }
});
