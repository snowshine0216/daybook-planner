// Span waterfall (T9): LLM calls start at their ts; deterministic and user spans end at theirs. Bars as % of the pipeline.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { waterfall } from '../../js/lib/trace-waterfall.js';

const at = (ms) => new Date(Date.parse('2026-12-16T02:00:00.000Z') + ms).toISOString();

test('calls and spans on one time axis, in start order, as offset and width percentages', () => {
  const calls = [{ id: 'tr_1', job: 'schedule.propose', model: 'm', ts: at(0), timing: { totalMs: 6000 }, status: 'ok' },
    { id: 'tr_2', job: 'schedule.repair', model: 'm', ts: at(6100), timing: { totalMs: 3000 }, status: 'ok' }];
  const spans = [{ spanId: 'sp_1', name: 'schedule.validate', kind: 'det', ts: at(6050), totalMs: 50 },
    { spanId: 'sp_2', name: 'schedule.apply', kind: 'user', ts: at(10000), totalMs: 900 }];
  const w = waterfall(calls, spans);
  assert.equal(w.totalMs, 10000);
  assert.deepEqual(w.rows.map((r) => [r.name, r.kind, r.atMs, r.ms]), [
    ['schedule.propose', 'llm', 0, 6000], ['schedule.validate', 'det', 6000, 50], ['schedule.repair', 'llm', 6100, 3000], ['schedule.apply', 'user', 9100, 900]]);
  assert.deepEqual([w.rows[0].offsetPct, w.rows[0].widthPct, w.rows[3].offsetPct, w.rows[3].widthPct], [0, 60, 91, 9]);
});

test('a zero-length span still gets a visible sliver; an empty pipeline is empty', () => {
  const w = waterfall([{ id: 'tr_1', job: 'j', ts: at(0), timing: { totalMs: 1000 } }], [{ spanId: 's', name: 'x', kind: 'det', ts: at(1000), totalMs: 0 }]);
  assert.equal(w.rows[1].widthPct, 0.5);
  assert.deepEqual(waterfall([], []), { totalMs: 0, rows: [] });
});
