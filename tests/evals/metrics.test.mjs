// Eval metrics (T10): rates per suite × model, infeasible honesty only over infeasible cases, cost and tokens from rows.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { metricsOf, topProblems } from '../../evals/lib/metrics.mjs';

const row = (o) => ({ suite: 'schedule', model: 'qwen', caseId: 'c1', raw: true, final: true, fallback: false, tags: [], problems: [],
  calls: [{ status: 'ok' }], ms: 1000, tokens: { input: 100, output: 50 }, cost: 0.01, ...o });

const ROWS = [
  row({}), row({ caseId: 'c1' }), row({ caseId: 'c1', raw: false, final: false, fallback: true, problems: ['overlap'], calls: [{ status: 'json_invalid' }, { status: 'ok' }], ms: 3000 }),
  row({ caseId: 'c2', tags: ['infeasible'], raw: false, final: true, cost: 0.02 }),
  row({ model: 'deepseek', caseId: 'c1', final: false, problems: ['overlap', 'cap'] }),
];

test('metrics: raw, final, fallback, JSON validity, latency, tokens and cost per suite × model', () => {
  const [deepseek, qwen] = metricsOf(ROWS);
  assert.equal(deepseek.model, 'deepseek');
  assert.equal(qwen.runs, 4);
  assert.equal(qwen.cases, 2);
  assert.equal(qwen.rawPass, 0.5);
  assert.equal(qwen.finalPass, 0.75);
  assert.equal(qwen.fallbackRate, 0.25);
  assert.equal(qwen.infeasibleHonest, 1);
  assert.equal(qwen.jsonValid, 4 / 5);
  assert.equal(qwen.p50Ms, 1000);
  assert.equal(qwen.p95Ms, 3000);
  assert.equal(qwen.tokensPerRun, 150);
  assert.ok(Math.abs(qwen.costSuite - 0.05) < 1e-9);
  assert.equal(qwen.stable, 0.5, 'c1 passed twice and failed once; c2 passed every time');
  assert.equal(deepseek.infeasibleHonest, null);
});

test('top problems count failed runs only, most common first', () => {
  const top = topProblems(ROWS);
  assert.deepEqual(top.find((t) => t.model === 'deepseek').top, [['cap', 1], ['overlap', 1]]);
  assert.deepEqual(top.find((t) => t.model === 'qwen').top, [['overlap', 1]]);
});

test('call errors: timeouts and HTTP errors as a share of all calls, so a model that never answers is visible', () => {
  const rows = [row({ calls: [{ status: 'timeout' }, { status: 'timeout' }], final: false }), row({ calls: [{ status: 'ok' }, { status: 'json_invalid' }] })];
  const [m] = metricsOf(rows);
  assert.equal(m.callErrors, 0.5);
  assert.equal(m.jsonValid, 0.5);
});

// T10 grade S2: a timed-out call has no usage, so it shows ¥0 and 0 tokens; averages over those understate cost.
test('cost, tokens and infeasible honesty count only runs where every call answered; the rest are counted as cost unknown', () => {
  const rows = [row({ cost: 0.02, tokens: { input: 300, output: 100 } }), row({ calls: [{ status: 'timeout' }], cost: 0, tokens: { input: 0, output: 0 }, final: false }),
    row({ tags: ['infeasible'], final: false, calls: [{ status: 'timeout' }], cost: 0 }), row({ tags: ['infeasible'], final: true, cost: 0.01 })];
  const [m] = metricsOf(rows);
  assert.equal(m.costUnknown, 2);
  assert.ok(Math.abs(m.costPerRun - 0.015) < 1e-9);
  assert.equal(m.tokensPerRun, 275);
  assert.equal(m.infeasibleHonest, 1, 'a timed-out infeasible run is a call error, not a hidden shortfall');
});
