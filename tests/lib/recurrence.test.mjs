import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newItem } from '../../js/lib/model.js';
import {
  duplicateItem, newSeries, expandDates, materializeMissing,
  deleteOneOccurrence, deleteFutureOccurrences, editFutureOccurrences,
} from '../../js/lib/recurrence.js';

const NOW = '2026-12-16T10:00:00Z';

test('duplicateItem creates an independent open copy without done/defer/series metadata', () => {
  const src = {
    ...newItem({ title: 'Read 30m', date: '2026-12-16', startMin: 570, durationMin: 30, category: 'growth', notes: 'Ch 1' }, NOW, 'i1'),
    status: 'done', doneAt: NOW, defers: [{ reason: 'tired' }], seriesId: 'rec-1', occurrenceDate: '2026-12-16',
  };
  const copy = duplicateItem(src, { date: '2026-12-17', startMin: 600 }, NOW, 'i2');
  assert.deepEqual([copy.id, copy.title, copy.date, copy.startMin, copy.durationMin, copy.status, copy.doneAt], ['i2', 'Read 30m', '2026-12-17', 600, 30, 'open', null]);
  assert.deepEqual(copy.defers, []);
  assert.equal(copy.seriesId, undefined);
  assert.equal(copy.occurrenceDate, undefined);
});

test('expandDates and materializeMissing generate daily, weekdays, weekly and custom-day instances without duplicates', () => {
  const daily = newSeries({ title: 'Vocab', startDate: '2026-12-16', startMin: 570, durationMin: 20, category: 'growth', rule: { cadence: 'daily', endDate: '2026-12-18' } }, NOW, 'r1');
  assert.deepEqual(expandDates(daily, '2026-12-16', '2026-12-22'), ['2026-12-16', '2026-12-17', '2026-12-18']);

  const weekdays = newSeries({ title: 'Standup', startDate: '2026-12-17', startMin: 600, durationMin: 15, rule: { cadence: 'weekdays' } }, NOW, 'r2');
  assert.deepEqual(expandDates(weekdays, '2026-12-17', '2026-12-21'), ['2026-12-17', '2026-12-18', '2026-12-21']);

  const custom = newSeries({ title: 'Gym', startDate: '2026-12-16', startMin: 1080, durationMin: 60, rule: { cadence: 'days', days: [1, 3, 5] } }, NOW, 'r3');
  assert.deepEqual(expandDates(custom, '2026-12-16', '2026-12-21'), ['2026-12-16', '2026-12-18', '2026-12-21']);

  let n = 0;
  const first = materializeMissing([daily], [], '2026-12-16', '2026-12-22', NOW, () => `it-${++n}`);
  assert.equal(first.length, 3);
  assert.deepEqual(first.map((i) => [i.seriesId, i.occurrenceDate, i.startMin, i.durationMin]), [
    ['r1', '2026-12-16', 570, 20], ['r1', '2026-12-17', 570, 20], ['r1', '2026-12-18', 570, 20],
  ]);
  const again = materializeMissing([daily], first, '2026-12-16', '2026-12-22', NOW, () => `it-${++n}`);
  assert.equal(again.length, 0);
});

test('deleteOneOccurrence adds exception so the deleted day never reappears; deleteFuture preserves past and done', () => {
  const s = newSeries({ title: 'Read', startDate: '2026-12-16', startMin: 1140, durationMin: 30, rule: { cadence: 'daily' } }, NOW, 'r1');
  let n = 0;
  const items = materializeMissing([s], [], '2026-12-16', '2026-12-19', NOW, () => `it-${++n}`);
  const one = deleteOneOccurrence(s, items[1], NOW);
  assert.deepEqual(one.series.exceptions, ['2026-12-17']);
  assert.equal(materializeMissing([one.series], items.filter((i) => i.id !== one.removeId), '2026-12-16', '2026-12-19', NOW, () => 'x').length, 0);

  const withDone = items.map((i, idx) => (idx === 2 ? { ...i, status: 'done' } : i));
  const fut = deleteFutureOccurrences(s, withDone[1], withDone, NOW);
  assert.equal(fut.series.rule.endDate, '2026-12-16');
  assert.deepEqual(fut.removeIds, ['it-2', 'it-4'], 'skips past it-1 and done it-3');
});

test('editFutureOccurrences updates future open instances while preserving past occurrences', () => {
  const s = newSeries({ title: 'Read', startDate: '2026-12-16', startMin: 1140, durationMin: 30, rule: { cadence: 'daily', endDate: '2026-12-19' } }, NOW, 'r1');
  let n = 0;
  const items = materializeMissing([s], [], '2026-12-16', '2026-12-19', NOW, () => `it-${++n}`);
  const res = editFutureOccurrences(s, items[1], { title: 'Read 45m', startMin: 1170, durationMin: 45, rule: s.rule }, items, '2026-12-19', NOW, (p) => `${p}-${++n}`);
  assert.equal(res.putSeries.length, 2);
  assert.equal(res.putSeries[0].rule.endDate, '2026-12-16');
  assert.equal(res.putSeries[1].startDate, '2026-12-17');
  assert.deepEqual(res.removeIds, ['it-2', 'it-3', 'it-4']);
  assert.deepEqual(res.createItems.map((i) => [i.date, i.title, i.startMin, i.durationMin]), [
    ['2026-12-17', 'Read 45m', 1170, 45], ['2026-12-18', 'Read 45m', 1170, 45], ['2026-12-19', 'Read 45m', 1170, 45],
  ]);
});
