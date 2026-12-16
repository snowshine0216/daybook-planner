import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newItem, moveItem, editItem, parseZone, placementFor, compareItems } from '../../js/lib/model.js';
import { parseQuickAdd } from '../../js/lib/quickadd.js';
import { layoutDay } from '../../js/lib/timeline.js';
import { validateProposal, applyProposal, describeOp } from '../../js/lib/proposals.js';

const NOW = '2026-12-16T10:00:00Z';

test('model supports exact startMin and durationMin while syncing slot and hours', () => {
  const item = newItem({ title: 'Read', date: '2026-12-17', startMin: 570, durationMin: 30, category: 'growth' }, NOW, 'i1');
  assert.deepEqual([item.startMin, item.durationMin, item.slot, item.hours], [570, 30, 9, 0.5]);
  const moved = moveItem(item, { date: '2026-12-18', startMin: 855 }, NOW);
  assert.deepEqual([moved.startMin, moved.slot, moved.durationMin, moved.hours], [855, 14, 30, 0.5]);
  const resized = editItem(moved, { durationMin: 45 }, NOW);
  assert.deepEqual([resized.durationMin, resized.hours], [45, 0.75]);
  const inbox = moveItem(resized, { date: null, slot: null }, NOW);
  assert.deepEqual([inbox.slot, inbox.startMin], [null, null]);
});

test('parseZone and placementFor preserve minute-level drop zones and legacy hour slots', () => {
  const zMin = parseZone({ drop: 'slot', date: '2026-12-17', min: '585' });
  assert.deepEqual(zMin, { kind: 'slot', date: '2026-12-17', slot: 9, startMin: 585 });
  const zHour = parseZone({ drop: 'slot', date: '2026-12-17', slot: '16' });
  assert.deepEqual(zHour, { kind: 'slot', date: '2026-12-17', slot: 16, startMin: 960 });

  const item = newItem({ title: 'A', date: '2026-12-17', startMin: 570, durationMin: 30 }, NOW, 'i1');
  assert.deepEqual(placementFor(item, { kind: 'day', date: '2026-12-18', slot: null, startMin: null }), { date: '2026-12-18', slot: 9, startMin: 570 });
  assert.deepEqual(placementFor(item, zMin), { date: '2026-12-17', slot: 9, startMin: 585 });
});

test('compareItems orders by startMin within the same hour', () => {
  const a = newItem({ title: 'Late', date: '2026-12-17', startMin: 585, durationMin: 15 }, NOW, 'i1');
  const b = newItem({ title: 'Early', date: '2026-12-17', startMin: 555, durationMin: 15 }, NOW, 'i2');
  assert.deepEqual([a, b].sort(compareItems).map((i) => i.id), ['i2', 'i1']);
});

test('parseQuickAdd parses minute times, ranges and duration tokens', () => {
  assert.deepEqual(parseQuickAdd('Read book @9:30 #growth'), { title: 'Read book', slot: 9, startMin: 570, hours: null, durationMin: null, category: 'growth' });
  assert.deepEqual(parseQuickAdd('Read book @9:30-10:00'), { title: 'Read book', slot: 9, startMin: 570, hours: 0.5, durationMin: 30, category: null });
  assert.deepEqual(parseQuickAdd('Vocab @14:15 25m #growth'), { title: 'Vocab', slot: 14, startMin: 855, hours: 0.42, durationMin: 25, category: 'growth' });
  assert.deepEqual(parseQuickAdd('Deep work @9:30 1h30m'), { title: 'Deep work', slot: 9, startMin: 570, hours: 1.5, durationMin: 90, category: null });
  assert.deepEqual(parseQuickAdd('Standup @14 30m'), { title: 'Standup', slot: 14, startMin: 840, hours: 0.5, durationMin: 30, category: null });
  // Legacy still works identically
  assert.deepEqual(parseQuickAdd('Draft plan @14 #work'), { title: 'Draft plan', slot: 14, startMin: 840, hours: null, durationMin: null, category: 'work' });
  assert.deepEqual(parseQuickAdd('Block @9-12'), { title: 'Block', slot: 9, startMin: 540, hours: 3, durationMin: 180, category: null });
});

test('layoutDay computes overlaps at minute precision', () => {
  const a = newItem({ title: 'A', date: '2026-12-17', startMin: 540, durationMin: 30 }, NOW, 'a');
  const b = newItem({ title: 'B', date: '2026-12-17', startMin: 570, durationMin: 30 }, NOW, 'b');
  const c = newItem({ title: 'C', date: '2026-12-17', startMin: 555, durationMin: 30 }, NOW, 'c');
  const nonOverlap = layoutDay([a, b]);
  assert.deepEqual(nonOverlap.map((x) => x.lanes), [1, 1]);
  const overlap = layoutDay([a, c]);
  assert.deepEqual(overlap.map((x) => [x.item.id, x.lane, x.lanes]), [['a', 0, 2], ['c', 1, 2]]);
});

test('Coach proposals accept minute-level time and durationMin without false overlaps', () => {
  const existing = newItem({ title: 'Read', date: '2026-12-17', startMin: 540, durationMin: 30 }, NOW, 'a');
  const data = { items: [existing], pursuits: [] };
  const ok = validateProposal({ ops: [{ op: 'add', title: 'Vocab', date: '2026-12-17', time: '09:30', durationMin: 30 }] }, data, { today: '2026-12-16' });
  assert.deepEqual(ok.errors, []);
  assert.equal(ok.ok, true);
  assert.equal(describeOp(ok.ops[0], {}), 'Add “Vocab” to 2026-12-17 09:30');
  const { writes } = applyProposal(ok.ops, data.items, NOW, () => 'new-1');
  assert.equal(writes[0].startMin, 570);
  assert.equal(writes[0].durationMin, 30);

  const clash = validateProposal({ ops: [{ op: 'add', title: 'Clash', date: '2026-12-17', time: '09:15', durationMin: 30 }] }, data, { today: '2026-12-16' });
  assert.equal(clash.ok, false);
  assert.match(clash.errors[0], /overlap.*09:15/);
});
