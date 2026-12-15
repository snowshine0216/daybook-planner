// `npm run traces -- --report` text (T9): KPIs, cost by job × model, labels; --since parsing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { traceReport, sinceDate } from '../../js/lib/trace-report.js';

const T = (id, extra = {}) => ({ type: 'trace', id, ts: '2026-12-16T02:00:00.000Z', job: 'schedule.propose', model: 'deepseek-flash', status: 'ok',
  timing: { totalMs: 1200 }, cost: { currency: 'CNY', amount: 0.0123 }, outcome: null, labels: [], ...extra });

test('report lists calls, total cost in CNY, p50/p95, error rate, cost by job × model and labels', () => {
  const text = traceReport([T('a', { labels: ['cap-violation'] }), T('b', { status: 'timeout', timing: { totalMs: 60000 }, cost: { amount: null } })], '2026-12-16', '2026-12-10');
  assert.match(text, /^Traces 2026-12-10 → 2026-12-16: 2 calls · ¥0\.0123 · p50 1\.2s · p95 60\.0s · errors 50%$/m);
  assert.match(text, /schedule\.propose\s+deepseek-flash\s+2\s+¥0\.0123/);
  assert.match(text, /cap-violation\s+1\s+schedule\.propose · deepseek-flash/);
});

test('--since takes Nd or a date; default 7 days', () => {
  assert.equal(sinceDate('7d', '2026-12-16'), '2026-12-10');
  assert.equal(sinceDate('1d', '2026-12-16'), '2026-12-16');
  assert.equal(sinceDate('2026-12-01', '2026-12-16'), '2026-12-01');
  assert.equal(sinceDate(undefined, '2026-12-16'), '2026-12-10');
});
