import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateSchedule, checkSummary } from '../../js/lib/schedule.js';
import { greedySchedule } from '../../js/lib/greedy.js';
import * as F from './schedule.fixtures.mjs';

const codes = (vs) => vs.map((v) => v.code);
const block = (pursuitId, date, slot, hours = 1) => ({ pursuitId, date, slot, hours });
const withBlocks = (blocks, unscheduled = []) => ({ blocks, unscheduled });
const swap = (i, b) => withBlocks(F.GOOD_A.blocks.map((x, j) => (j === i ? b : x)));

test('known-good: real spike output passes', () => {
  assert.deepEqual(validateSchedule(F.CASE_A, F.GOOD_A), []);
});

test('known-bad: real qwen output with 3h on a 2h-cap day is caught', () => {
  const v = validateSchedule(F.CASE_D, F.BAD_QWEN_D);
  assert.deepEqual(codes(v), ['daily_cap']);
  assert.equal(v[0].date, '2026-12-17');
  assert.match(v[0].message, /3h > 2h/);
});

test('known-bad: one violation per hard rule', () => {
  assert.deepEqual(codes(validateSchedule(F.CASE_A, { nope: 1 })), ['shape']);
  assert.deepEqual(codes(validateSchedule(F.CASE_A, withBlocks([{ pursuitId: 'p1', date: '2026-12-16', slot: 19.5, hours: 1 }]))), ['shape']);
  assert.deepEqual(codes(validateSchedule(F.CASE_A, swap(1, block('p1', '2026-12-17', 19, 2)))), ['overlap', 'daily_cap']);
  assert.deepEqual(codes(validateSchedule(F.CASE_A, swap(1, block('p1', '2026-12-16', 12, 2)))), ['outside_availability']);
  assert.deepEqual(codes(validateSchedule(F.CASE_A, swap(1, block('p1', '2026-12-16', 18, 2)))), ['outside_availability']);
  assert.deepEqual(codes(validateSchedule(F.CASE_A, swap(5, block('p2', '2026-12-22', 19, 2)))), ['deadline']);
  assert.deepEqual(codes(validateSchedule(F.CASE_A, swap(5, block('p2', '2026-12-23', 19, 2)))), ['horizon', 'deadline']);
  assert.deepEqual(codes(validateSchedule(F.CASE_A, swap(1, block('p1', '2026-12-16', 19, 3)))), ['daily_cap', 'session_length', 'overscheduled']);
  assert.deepEqual(codes(validateSchedule(F.CASE_A, swap(0, block('zz', '2026-12-16', 7, 1)))), ['unknown_pursuit', 'effort_unaccounted', 'gave_up']);
  assert.deepEqual(codes(validateSchedule(F.CASE_A, withBlocks(F.GOOD_A.blocks.slice(1)))), ['effort_unaccounted', 'gave_up']);
  assert.deepEqual(codes(validateSchedule(F.CASE_A, withBlocks([...F.GOOD_A.blocks, block('p1', '2026-12-16', 19, 1)]))), ['overlap', 'daily_cap', 'overscheduled']);
});

test('a shortfall must be reported exactly, and on a feasible case it is giving up (T3 grade D4)', () => {
  const partial = F.GOOD_A.blocks.slice(1);
  assert.deepEqual(codes(validateSchedule(F.CASE_A, withBlocks(partial, [{ pursuitId: 'p2', hours: 1, reason: 'no time' }]))), ['gave_up']);
  assert.deepEqual(codes(validateSchedule(F.CASE_A, withBlocks(partial, [{ pursuitId: 'p2', hours: 2 }]))), ['effort_unaccounted', 'gave_up']);
  const honest = greedySchedule(F.CASE_C_INFEASIBLE);
  assert.ok(honest.unscheduled.length > 0);
  assert.deepEqual(validateSchedule(F.CASE_C_INFEASIBLE, honest), []);
});

test('free-time overrides replace the template for that date', () => {
  assert.deepEqual(codes(validateSchedule(F.CASE_OVERRIDE, F.GOOD_A)), ['outside_availability', 'outside_availability', 'outside_availability', 'outside_availability']);
});

test('prerequisites: ch.2 may not start before ch.1 has finished', () => {
  const ok = withBlocks([block('c1', '2026-12-16', 19, 2), block('c1', '2026-12-17', 7, 1), block('c2', '2026-12-17', 19, 2)]);
  assert.deepEqual(validateSchedule(F.CASE_PREREQ, ok), []);
  const bad = withBlocks([block('c2', '2026-12-16', 7, 1), block('c1', '2026-12-16', 19, 2), block('c1', '2026-12-17', 7, 1), block('c2', '2026-12-17', 19, 1)]);
  assert.deepEqual(codes(validateSchedule(F.CASE_PREREQ, bad)), ['prerequisite']);
});

test('pins must be kept exactly; violations caused only by a pin are marked pin (the user, not the LLM)', () => {
  const pinned = { ...F.CASE_A, pins: [F.PIN_OK] };
  assert.deepEqual(codes(validateSchedule(pinned, F.GOOD_A)), ['pin_moved']);
  const onBusy = { ...F.CASE_A, pins: [F.PIN_ON_BUSY] };
  const proposal = withBlocks([F.PIN_ON_BUSY, ...F.GOOD_A.blocks.filter((b) => !(b.pursuitId === 'p1' && b.date === '2026-12-19'))]);
  const v = validateSchedule(onBusy, proposal);
  assert.deepEqual(v.map((x) => [x.code, x.pin]), [['overlap', true]]);
});

test('greedy output passes the validator on every fixture (with and without pins)', () => {
  [F.CASE_A, F.CASE_B, F.CASE_D, F.CASE_PREREQ, F.CASE_OVERRIDE, F.CASE_BIG, { ...F.CASE_A, pins: [F.PIN_OK] }].forEach((input, i) => {
    const out = greedySchedule(input);
    assert.deepEqual(validateSchedule(input, out), [], `fixture ${i}`);
  });
});

test('greedy schedules everything on feasible cases and is deterministic', () => {
  [F.CASE_A, F.CASE_B, F.CASE_D, F.CASE_PREREQ, F.CASE_BIG].forEach((input) => assert.deepEqual(greedySchedule(input).unscheduled, []));
  assert.deepEqual(greedySchedule(F.CASE_BIG), greedySchedule(F.CASE_BIG));
});

test('greedy reports the exact shortfall on the infeasible case', () => {
  const out = greedySchedule(F.CASE_C_INFEASIBLE);
  assert.deepEqual(validateSchedule(F.CASE_C_INFEASIBLE, out), []);
  assert.deepEqual(out.unscheduled.map((u) => [u.pursuitId, u.hours]), [['p1', 6]]);
});

test('greedy keeps a pin where the user put it, even on a busy hour, and only that is flagged', () => {
  const input = { ...F.CASE_A, pins: [F.PIN_ON_BUSY] };
  const out = greedySchedule(input);
  assert.ok(out.blocks.some((b) => b.date === '2026-12-17' && b.slot === 19 && b.pursuitId === 'p1'));
  assert.deepEqual(validateSchedule(input, out).map((v) => [v.code, v.pin]), [['overlap', true]]);
});

test('greedy spreads sessions across days instead of stacking one day', () => {
  const days = new Set(greedySchedule(F.CASE_A).blocks.filter((b) => b.pursuitId === 'p1').map((b) => b.date));
  assert.ok(days.size >= 3, [...days].join(','));
});

test('checkSummary turns violations into the UI checks list', () => {
  const ok = checkSummary(F.CASE_A, F.GOOD_A, []);
  assert.deepEqual(ok.map((c) => [c.id, c.ok]), [['input', true], ['busy', true], ['free', true], ['cap', true], ['deadline', true], ['effort', true], ['order', true], ['pins', true]]);
  assert.match(ok.find((c) => c.id === 'effort').text, /10\/10 hours/);
  const bad = checkSummary(F.CASE_D, F.BAD_QWEN_D, validateSchedule(F.CASE_D, F.BAD_QWEN_D));
  assert.equal(bad.find((c) => c.id === 'cap').ok, false);
  assert.match(bad.find((c) => c.id === 'cap').text, /2026-12-17/);
});

test('validateSchedule rejects duplicate recurring sessions on the same day and wrong recurring days (C09)', () => {
  const input = {
    start: '2026-12-14', days: 3, dailyCapHours: 4,
    availability: { weekday: [['09:00', '12:00']], weekend: [] },
    pursuits: [{ id: 'r1', scheduleType: 'recurring', cadence: 'daily', requiredDates: ['2026-12-14', '2026-12-15'], sessionMinutes: 30 }],
  };
  const dup = withBlocks([
    { pursuitId: 'r1', date: '2026-12-14', startMin: 540, durationMin: 30 },
    { pursuitId: 'r1', date: '2026-12-14', startMin: 600, durationMin: 30 },
  ]);
  assert.ok(codes(validateSchedule(input, dup)).includes('recurring_duplicate'));
  const wrongDay = withBlocks([
    { pursuitId: 'r1', date: '2026-12-14', startMin: 540, durationMin: 30 },
    { pursuitId: 'r1', date: '2026-12-16', startMin: 540, durationMin: 30 },
  ]);
  assert.ok(codes(validateSchedule(input, wrongDay)).includes('recurring_date'));
});
