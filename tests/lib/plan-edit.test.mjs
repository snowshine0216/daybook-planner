// T6 manual editing (pure): every hand edit pins the block; effort is re-accounted; free time edits per day or per date.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { moveBlock, resizeBlock, addBlock, removeBlock, pinsOf, toggleFreeHour, templateByDay, freeHoursOn } from '../../js/lib/plan-edit.js';
import { validateSchedule, llmViolations } from '../../js/lib/schedule.js';
import * as F from './schedule.fixtures.mjs';

const P = { blocks: F.GOOD_A.blocks.map((b) => ({ ...b })), unscheduled: [] };

test('moving a block pins it at its new place; the rest is untouched; the input is not mutated', () => {
  const next = moveBlock(F.CASE_A, P, 1, { date: '2026-12-18', slot: 20 });
  assert.deepEqual(next.blocks[1], { pursuitId: 'p1', date: '2026-12-18', slot: 20, hours: 2, pinned: true });
  assert.deepEqual(pinsOf(next), [{ pursuitId: 'p1', date: '2026-12-18', slot: 20, hours: 2 }]);
  assert.equal(P.blocks[1].date, '2026-12-16');
});

test('a move onto a busy hour is a pin-caused violation: shown to the user, not blamed on the model', () => {
  const next = moveBlock(F.CASE_A, P, 1, { date: '2026-12-17', slot: 19 });
  const v = validateSchedule(F.CASE_A, next, pinsOf(next));
  assert.ok(v.some((x) => x.code === 'overlap' && x.pin));
  assert.ok(llmViolations(v).every((x) => x.code !== 'overlap'));
});

test('resize clamps to 1..12 and the day end, and pins', () => {
  const r = resizeBlock(F.CASE_A, P, 0, 30);
  assert.deepEqual([r.blocks[0].hours, r.blocks[0].pinned], [12, true]);
  assert.equal(resizeBlock(F.CASE_A, { blocks: [{ pursuitId: 'p1', date: '2026-12-16', slot: 22, hours: 1 }], unscheduled: [] }, 0, 5).blocks[0].hours, 2);
});

test('adding and removing blocks re-accounts effort, so a hand edit never reads as "effort unaccounted"', () => {
  const removed = removeBlock(F.CASE_A, P, 0);
  assert.equal(removed.blocks.length, P.blocks.length - 1);
  assert.deepEqual(removed.unscheduled, [{ pursuitId: 'p2', hours: 1, reason: 'left out by you' }]);
  const codes = validateSchedule(F.CASE_A, removed, pinsOf(removed)).map((x) => x.code);
  assert.ok(!codes.includes('effort_unaccounted'), codes.join());
  const added = addBlock(F.CASE_A, removed, { pursuitId: 'p2', date: '2026-12-20', slot: 9, hours: 1 });
  assert.deepEqual(added.unscheduled, []);
  assert.equal(added.blocks.at(-1).pinned, true);
});

test('removing a pinned block drops its pin', () => {
  const pinned = moveBlock(F.CASE_A, P, 1, { date: '2026-12-18', slot: 20 });
  assert.deepEqual(pinsOf(removeBlock(F.CASE_A, pinned, 1)), []);
});

test('free time: a weekday/weekend template becomes per-day; toggling an hour adds or removes it, merging windows', () => {
  const byDay = templateByDay(F.EVENINGS);
  assert.deepEqual(byDay[3], [[7, 8], [19, 22]]);
  assert.deepEqual(byDay[0], [[9, 12], [14, 18]]);
  const wedOn = toggleFreeHour(byDay[3], 8);
  assert.deepEqual(wedOn, [[7, 9], [19, 22]]);
  assert.deepEqual(toggleFreeHour(wedOn, 20), [[7, 9], [19, 20], [21, 22]]);
  assert.deepEqual(toggleFreeHour([[7, 8]], 7), []);
});

test('freeHoursOn reads overrides first, then the per-day template', () => {
  const input = { availability: { byDay: templateByDay(F.EVENINGS) }, overrides: { '2026-12-19': [[10, 12]] } };
  assert.deepEqual(freeHoursOn(input, '2026-12-19'), [10, 11]);
  assert.deepEqual(freeHoursOn(input, '2026-12-16'), [7, 19, 20, 21]);
});
