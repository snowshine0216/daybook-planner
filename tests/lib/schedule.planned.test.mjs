// T5 grade B1: hours already planned for pursuits on a date (open linked blocks) count toward the daily cap,
// in the validator, the rule-based scheduler and the prompt.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateSchedule, checkSummary } from '../../js/lib/schedule.js';
import { greedySchedule } from '../../js/lib/greedy.js';
import { inputErrors } from '../../js/lib/schedule-input.js';
import { buildScheduleMessages, SCHEDULE_VERSION } from '../../js/lib/schedule-prompt.js';
import * as F from './schedule.fixtures.mjs';

const WITH_PLANNED = { ...F.CASE_A, planned: { '2026-12-16': 2 } };

test('planned hours plus new blocks over the cap is a daily_cap violation, named with both parts', () => {
  const p = { blocks: [{ pursuitId: 'p1', date: '2026-12-16', slot: 19, hours: 2 }], unscheduled: [{ pursuitId: 'p1', hours: 4, reason: 'x' }, { pursuitId: 'p2', hours: 4, reason: 'x' }] };
  const v = validateSchedule(WITH_PLANNED, p).filter((x) => x.code === 'daily_cap');
  assert.equal(v.length, 1);
  assert.match(v[0].message, /2026-12-16: 2h \+ 2h already planned > 3h cap/);
  assert.equal(validateSchedule(F.CASE_A, p).filter((x) => x.code === 'daily_cap').length, 0);
});

test('the rule-based scheduler leaves room for planned hours', () => {
  const out = greedySchedule(WITH_PLANNED);
  const on16 = out.blocks.filter((b) => b.date === '2026-12-16').reduce((a, b) => a + b.hours, 0);
  assert.ok(on16 <= 1, `${on16}h on 2026-12-16`);
  assert.deepEqual(validateSchedule(WITH_PLANNED, out).filter((x) => x.code === 'daily_cap'), []);
});

test('planned must map real dates to whole hours; bad values are input errors', () => {
  assert.deepEqual(inputErrors(WITH_PLANNED), []);
  assert.ok(inputErrors({ ...F.CASE_A, planned: { '2026-13-01': 1 } }).length);
  assert.ok(inputErrors({ ...F.CASE_A, planned: { '2026-12-16': -1 } }).length);
  assert.ok(inputErrors({ ...F.CASE_A, planned: [] }).length);
});

test('the cap check text counts planned hours; the prompt explains planned, per-day free time and later hours', () => {
  const ok = checkSummary(WITH_PLANNED, { blocks: [], unscheduled: [] }, []).find((c) => c.id === 'cap');
  assert.match(ok.text, /including hours already planned/);
  const system = buildScheduleMessages(WITH_PLANNED)[0].content;
  assert.match(system, /planned\[date\]/);
  assert.match(system, /byDay/);
  assert.match(system, /laterHours/);
  assert.equal(SCHEDULE_VERSION, 'schedule@3');
});
