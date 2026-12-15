// Week level (T7): ISO week keys, free capacity per week (cap per day, days left this week), even-spread week targets.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { weekKeyOf, mondayOf, weekCapacity, horizonEnd, planWeekTargets } from '../../js/lib/roadmap-weeks.js';
import { GOOD, CTX, TODAY } from './roadmap.fixtures.mjs';

const of = (targets, key) => targets.filter((t) => t.pursuitKey === key).map((t) => [t.weekKey, t.hours]);

test('week keys are ISO weeks; mondayOf inverts weekKeyOf', () => {
  assert.equal(weekKeyOf('2026-12-16'), '2026-W51');
  assert.equal(weekKeyOf('2027-01-01'), '2026-W53');
  assert.equal(weekKeyOf('2027-01-04'), '2027-W01');
  assert.equal(mondayOf('2027-W01'), '2027-01-04');
  assert.equal(mondayOf('2026-W53'), '2026-12-28');
});

test('weekly capacity = Σ min(free hours, cap) per day; the current week counts only days from today', () => {
  assert.equal(weekCapacity(CTX, '2026-W52'), 21);
  assert.equal(weekCapacity(CTX, '2026-W51'), 15);
  assert.equal(weekCapacity({ ...CTX, overrides: { '2026-12-26': [] } }, '2026-W52'), 18);
});

test('the target horizon is the current and next month (rolling, D8)', () => {
  assert.equal(horizonEnd(TODAY), '2027-01-31');
});

test('week targets spread each pursuit evenly from its start week to its deadline week, earlier weeks first', () => {
  const t = planWeekTargets(GOOD, CTX);
  assert.deepEqual(of(t, 'p1'), [['2026-W51', 4], ['2026-W52', 4]]);
  assert.deepEqual(of(t, 'p3'), [['2026-W51', 2], ['2026-W52', 1], ['2026-W53', 1]]);
  assert.deepEqual(of(t, 'p4'), [['2026-W53', 8], ['2027-W01', 7], ['2027-W02', 7], ['2027-W03', 7], ['2027-W04', 7]]);
  assert.ok(t.every((x) => x.hours > 0 && !x.pinned));
});

test('a pinned week target is kept as typed; the rest of the effort spreads over the other weeks', () => {
  const tree = { ...GOOD, weekTargets: [{ weekKey: '2026-W51', pursuitKey: 'p1', hours: 1, pinned: true }] };
  assert.deepEqual(of(planWeekTargets(tree, CTX), 'p1'), [['2026-W51', 1], ['2026-W52', 7]]);
});
