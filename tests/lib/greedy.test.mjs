// T3 grade findings D5, D7, D9: greedy finds plans its first-fit version missed, and refuses bad input instead of crashing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateSchedule } from '../../js/lib/schedule.js';
import { greedySchedule } from '../../js/lib/greedy.js';
import * as F from './schedule.fixtures.mjs';

const pursuit = (id, effortHours, extra = {}) => ({ id, title: id, effortHours, deadline: '2026-12-17', minSession: 1, maxSession: 2, ...extra });

test('a 1h-max pursuit and a 2h-min pursuit both fit in 2 days at a 2h cap (D5)', () => {
  const input = { start: '2026-12-16', days: 2, availability: { weekday: [[9, 12]], weekend: [] }, dailyCapHours: 2, busy: [],
    pursuits: [pursuit('p1', 2, { maxSession: 1 }), pursuit('p2', 2, { minSession: 2 })] };
  const out = greedySchedule(input);
  assert.deepEqual(out.unscheduled, []);
  assert.deepEqual(validateSchedule(input, out), []);
});

test('a short session uses the smallest window that fits, leaving the long window for the long session (D5)', () => {
  const input = { start: '2026-12-16', days: 1, availability: { weekday: [[7, 9], [19, 20]], weekend: [] }, dailyCapHours: 3, busy: [],
    pursuits: [pursuit('p1', 1, { deadline: '2026-12-16' }), pursuit('p2', 2, { minSession: 2 })] };
  const out = greedySchedule(input);
  assert.deepEqual(out.unscheduled, []);
  assert.deepEqual(validateSchedule(input, out), []);
});

const BAD = {
  'missing effort': { pursuits: [{ ...F.CASE_A.pursuits[0], effortHours: undefined }] },
  'fractional effort': { pursuits: [{ ...F.CASE_A.pursuits[0], effortHours: 2.5 }] },
  'missing deadline': { pursuits: F.CASE_A.pursuits.map((p) => ({ ...p, deadline: undefined })) },
  'null override': { overrides: { '2026-12-16': null } },
  'fractional cap': { dailyCapHours: 2.5 },
  'window past midnight': { availability: { weekday: [[20, 26]], weekend: [] } },
  'fractional window': { availability: { weekday: [[19.5, 22]], weekend: [] } },
  'negative window': { availability: { weekday: [[-2, 3]], weekend: [] } },
  'string window': { availability: { weekday: [['19', '22']], weekend: [] } },
  'prerequisite cycle': { pursuits: [{ ...F.CASE_A.pursuits[0], after: 'p2' }, { ...F.CASE_A.pursuits[1], after: 'p1' }] },
  'self prerequisite': { pursuits: [{ ...F.CASE_A.pursuits[0], after: 'p1' }, F.CASE_A.pursuits[1]] },
  'duplicate ids': { pursuits: [F.CASE_A.pursuits[0], { ...F.CASE_A.pursuits[1], id: 'p1' }] },
  'impossible start': { start: '2026-02-30' },
};

test('bad input is refused with reasons, never a crash or a malformed plan (D7, D9)', () => {
  Object.entries(BAD).forEach(([name, patch]) => {
    const input = { ...F.CASE_A, ...patch };
    const out = greedySchedule(input);
    assert.ok(out.errors?.length > 0, `${name}: expected input errors`);
    assert.deepEqual(out.blocks, [], name);
    const v = validateSchedule(input, F.GOOD_A);
    assert.ok(v.length > 0 && v.every((x) => x.code === 'input'), `${name}: ${JSON.stringify(v)}`);
  });
});

test('good input has no errors', () => {
  assert.equal(greedySchedule(F.CASE_A).errors, undefined);
});

test('a prerequisite goes early enough for what depends on it (T3 re-grade N2)', () => {
  const input = { start: '2026-12-16', days: 1, availability: { weekday: [[8, 11], [12, 13]], weekend: [] }, dailyCapHours: 2, busy: [],
    pursuits: [pursuit('p0', 1, { deadline: '2026-12-16', maxSession: 1 }), pursuit('p1', 1, { deadline: '2026-12-16', maxSession: 1, after: 'p0' })] };
  const out = greedySchedule(input);
  assert.deepEqual(out.unscheduled, []);
  assert.deepEqual(validateSchedule(input, out), []);
});

test('a shortfall caused by a pinned dependent says so (T3 re-grade N7)', () => {
  const input = { ...F.CASE_PREREQ, pins: [{ pursuitId: 'c2', date: '2026-12-16', slot: 7, hours: 1 }] };
  const [short] = greedySchedule(input).unscheduled;
  assert.equal(short.pursuitId, 'c1');
  assert.match(short.reason, /pinned c2/);
});
