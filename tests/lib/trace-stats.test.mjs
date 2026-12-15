// Trace stats for the Traces screen (T9): filters, KPIs, cost by job × model, label counts, implicit outcome labels.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { outcomeOf, filterTraces, kpis, costByJobModel, labelCounts, percentile, sumCost } from '../../js/lib/trace-stats.js';

const T = (id, extra = {}) => ({ type: 'trace', id, traceId: `pl_${id}`, ts: '2026-12-16T02:00:00.000Z', job: 'schedule.propose', model: 'deepseek-flash',
  status: 'ok', timing: { totalMs: 1000 }, cost: { currency: 'CNY', amount: 0.01 }, outcome: null, labels: [], ...extra });
const LIST = [
  T('a', { outcome: { validator: { ok: true }, user: { action: 'accepted', edited: false } } }),
  T('b', { outcome: { validator: { ok: false }, repairedBy: 'c' }, timing: { totalMs: 3000 }, labels: ['cap-violation'] }),
  T('c', { parentId: 'b', job: 'schedule.repair', outcome: { validator: { ok: true }, user: { action: 'accepted', edited: true, edits: 2 } }, timing: { totalMs: 2000 } }),
  T('d', { model: 'qwen3.8-flash', status: 'timeout', cost: { currency: 'CNY', amount: null }, timing: { totalMs: 60000 }, outcome: { fallback: true } }),
  T('e', { ts: '2026-12-01T02:00:00.000Z', job: 'roadmap.breakdown', cost: { currency: 'CNY', amount: 0.02 }, outcome: { user: { action: 'discarded' } }, labels: ['month-wrong', 'cap-violation'] }),
  T('f', { ts: '2026-11-30T02:00:00.000Z', job: 'intake.understand', outcome: { user: { action: 'regenerated' } } }),
];

test('the implicit label comes from the user action, then fallback / repair / validator', () => {
  assert.deepEqual(LIST.map(outcomeOf), ['accepted', 'repaired', 'accepted_edited', 'fallback', 'discarded', 'regenerated']);
  assert.equal(outcomeOf(T('x')), 'none');
  assert.equal(outcomeOf(T('y', { outcome: { validator: { ok: false } } })), 'invalid');
});

test('filters: job, model, status, outcome, label and local date range (UTC+8 days)', () => {
  const ids = (f) => filterTraces(LIST, f).map((t) => t.id).join('');
  assert.equal(ids({ job: 'schedule.propose' }), 'abd');
  assert.equal(ids({ model: 'qwen3.8-flash' }), 'd');
  assert.equal(ids({ status: 'error' }), 'd', 'error = any status but ok');
  assert.equal(ids({ outcome: 'accepted_edited' }), 'c');
  assert.equal(ids({ label: 'cap-violation' }), 'be');
  assert.equal(ids({ from: '2026-12-01', to: '2026-12-15' }), 'e');
  assert.equal(ids({}), 'abcdef');
});

test('KPIs: calls, cost today and this month (unpriced calls count 0), p50 / p95 latency, error rate', () => {
  const k = kpis(LIST, '2026-12-16');
  assert.deepEqual([k.calls, k.errorRate], [6, 1 / 6]);
  assert.ok(Math.abs(k.costToday - 0.03) < 1e-12);
  assert.ok(Math.abs(k.costMonth - 0.05) < 1e-12);
  assert.ok(Math.abs(k.costTotal - 0.06) < 1e-12);
  assert.deepEqual([k.p50, k.p95], [1000, 60000]);
  assert.deepEqual([percentile([], 50), percentile([5], 95), percentile([1, 2, 3, 4], 50)], [null, 5, 2]);
  assert.ok(Math.abs(sumCost(LIST) - 0.06) < 1e-12);
});

test('cost by job × model, most expensive first; label counts by job × model', () => {
  const rows = costByJobModel(LIST);
  assert.deepEqual(rows.find((r) => r.job === 'schedule.propose' && r.model === 'deepseek-flash'), { job: 'schedule.propose', model: 'deepseek-flash', calls: 2, cost: 0.02, p50: 1000 });
  assert.equal(rows.length, 5);
  assert.ok(rows.every((r, i) => i === 0 || rows[i - 1].cost >= r.cost), 'most expensive first');
  assert.deepEqual(labelCounts(LIST), [
    { job: 'roadmap.breakdown', model: 'deepseek-flash', label: 'cap-violation', count: 1 },
    { job: 'roadmap.breakdown', model: 'deepseek-flash', label: 'month-wrong', count: 1 },
    { job: 'schedule.propose', model: 'deepseek-flash', label: 'cap-violation', count: 1 },
  ]);
});
