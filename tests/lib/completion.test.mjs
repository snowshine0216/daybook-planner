import test from 'node:test';
import assert from 'node:assert/strict';
import { newItem, toggleDone, editItem } from '../../js/lib/model.js';
import { duplicateItem, newSeries, materializeMissing } from '../../js/lib/recurrence.js';
import { periodStats } from '../../js/lib/stats.js';
import { hasCompletion, setCompletion, clearCompletion, completionDateOf, completedSummariesIn } from '../../js/lib/completion.js';

const NOW = '2026-12-18T10:00:00.000Z';

const savedDoneTask = () => setCompletion(
  toggleDone(newItem({ title: '准备评审', date: '2026-12-17', slot: 9, hours: 2 }, NOW, 't1'), '2026-12-18T02:00:00.000Z'),
  { accomplished: '写完两个方案', unfinished: '还没确认指标' }, '2026-12-18T02:05:00.000Z',
);

test('R2/R3: setCompletion, clearCompletion, and reopen preservation keep hours and hide while open', () => {
  const saved = savedDoneTask();
  assert.equal(hasCompletion(saved), true);
  assert.equal(saved.status, 'done');
  assert.equal(saved.hours, 2);
  const reopened = toggleDone(saved, '2026-12-18T03:00:00.000Z');
  assert.equal(reopened.status, 'open');
  assert.equal(reopened.completion.accomplished, '写完两个方案');
  assert.equal(completedSummariesIn([reopened], { start: '2026-12-18', end: '2026-12-18' }).length, 0);
  assert.equal(hasCompletion(clearCompletion(saved, '2026-12-18T04:00:00.000Z')), false);
  assert.equal(editItem(saved, { notes: 'keep' }, NOW).completion.accomplished, '写完两个方案');
});

test('R3: duplicate and recurring materialization start without inherited completion text', () => {
  const saved = savedDoneTask();
  const copy = duplicateItem(saved, { date: '2026-12-19' }, NOW, 't2');
  assert.equal(hasCompletion(copy), false);
  const series = newSeries({ ...saved, startDate: '2026-12-18', rule: { cadence: 'daily' } }, NOW, 'rec-1');
  const mats = materializeMissing([series], [{ ...saved, seriesId: 'rec-1', occurrenceDate: '2026-12-18' }], '2026-12-18', '2026-12-20', NOW, (p) => `${p}-${Math.random()}`);
  assert.ok(mats.length >= 2);
  assert.ok(mats.every((m) => !hasCompletion(m)));
});

test('R3: late and Inbox completions appear on completion date; legacy missing doneAt labels fallback', () => {
  const late = savedDoneTask();
  const inbox = setCompletion(toggleDone(newItem({ title: 'Inbox task', date: null }, NOW, 'i2'), '2026-12-18T09:00:00.000Z'), { accomplished: 'Cleared inbox', unfinished: '' }, '2026-12-18T09:01:00.000Z');
  const legacy = { ...newItem({ title: 'Legacy', date: '2026-12-18' }, NOW, 'i3'), status: 'done', doneAt: null, completion: { accomplished: 'Old note', unfinished: '' } };
  assert.deepEqual(completionDateOf(late), { date: '2026-12-18', fallback: false });
  assert.deepEqual(completionDateOf(legacy), { date: '2026-12-18', fallback: true });
  const list = completedSummariesIn([late, inbox, legacy], { start: '2026-12-18', end: '2026-12-18' });
  assert.deepEqual(list.map((x) => x.item.id).sort(), ['i2', 'i3', 't1']);
  assert.equal(list.find((x) => x.item.id === 'i3').fallback, true);
  assert.equal(periodStats([late, inbox, legacy], { start: '2026-12-18', end: '2026-12-18' }).done, 1);
  assert.equal(periodStats([late, inbox, legacy], { start: '2026-12-17', end: '2026-12-17' }).done, 1);
});
