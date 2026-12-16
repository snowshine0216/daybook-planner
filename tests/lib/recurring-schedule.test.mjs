// TDD for V2-3: recurring pursuits (daily/weekdays/days/weekly), 15-min intake & scheduler, greedy fallback, validator.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizePursuit, pursuitProblems, pursuitProgress, toScheduleInput } from '../../js/lib/pursuits.js';
import { parseIntake, buildIntakeMessages } from '../../js/lib/intake.js';
import { validateSchedule } from '../../js/lib/schedule.js';
import { greedySchedule } from '../../js/lib/greedy.js';
import { buildScheduleInput, proposalToItems } from '../../js/lib/plan-flow.js';

const TODAY = '2026-12-16';
const HORIZON = ['2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20', '2026-12-21', '2026-12-22'];

test('recurring pursuit normalizes cleanly, needs no deadline, and reports weekly progress', () => {
  const p = normalizePursuit({ kind: 'book', title: '每日阅读 30min', scheduleType: 'recurring', recurrence: { cadence: 'daily', sessionMinutes: 30 } });
  assert.equal(p.scheduleType, 'recurring');
  assert.deepEqual(p.recurrence, { cadence: 'daily', sessionMinutes: 30 });
  assert.equal(p.deadline, null);
  assert.deepEqual(pursuitProblems(p, TODAY), []);

  const items = [
    { id: 'i1', pursuitId: 'p1', date: '2026-12-16', startMin: 1140, durationMin: 30, hours: 0.5, status: 'done' },
    { id: 'i2', pursuitId: 'p1', date: '2026-12-17', startMin: 1140, durationMin: 30, hours: 0.5, status: 'open' },
  ];
  const g = pursuitProgress({ id: 'p1', ...p }, items, TODAY);
  assert.equal(g.recurring, true);
  assert.equal(g.sessionsDone, 1);
  assert.equal(g.sessionsPlanned, 1);
  assert.equal(g.targetSessions, 7);
});

test('intake parses recurring daily habits without spurious deadline warnings', () => {
  const [sys] = buildIntakeMessages('Every day read 30 min', TODAY);
  assert.match(sys.content, /recurring/i);
  const raw = {
    pursuits: [
      { kind: 'video', title: 'Watch video', effortHours: 2, deadline: '2026-12-18', minSession: 1, maxSession: 2, resources: [], prerequisites: [], assumptions: '2h' },
      { kind: 'book', title: '每日阅读 30min', scheduleType: 'recurring', recurrence: { cadence: 'daily', sessionMinutes: 30 }, deadline: null, resources: [], prerequisites: [], assumptions: '30m/day' },
    ],
  };
  const { drafts, warnings } = parseIntake(raw, { text: 'Watch video by Dec 18\nEvery day read 30 min', today: TODAY });
  assert.deepEqual(warnings, []);
  assert.notEqual(drafts[0].scheduleType, 'recurring');
  assert.equal(drafts[1].scheduleType, 'recurring');
  assert.deepEqual(drafts[1].recurrence, { cadence: 'daily', sessionMinutes: 30 });
});

test('toScheduleInput builds requiredDates for daily/weekdays recurring pursuits and skips already-placed days', () => {
  const daily = { id: 'p-read', status: 'active', ...normalizePursuit({ kind: 'book', title: 'Read', scheduleType: 'recurring', recurrence: { cadence: 'daily', sessionMinutes: 30 } }) };
  const items = [{ id: 'i1', pursuitId: 'p-read', date: '2026-12-16', startMin: 1140, durationMin: 30, status: 'open' }];
  const out = toScheduleInput([daily], items, TODAY, 10, HORIZON);
  assert.equal(out.length, 1);
  assert.equal(out[0].scheduleType, 'recurring');
  assert.equal(out[0].sessionMinutes, 30);
  assert.deepEqual(out[0].requiredDates, HORIZON.slice(1));
});

const WEEK_TPL = { byDay: { 0: [['09:00', '12:00']], 1: [['07:00', '08:00'], ['19:00', '22:00']], 2: [['07:00', '08:00'], ['19:00', '22:00']], 3: [['07:00', '08:00'], ['19:00', '22:00']], 4: [['07:00', '08:00'], ['19:00', '22:00']], 5: [['07:00', '08:00'], ['19:00', '22:00']], 6: [['09:00', '12:00']] }, dailyCapHours: 4 };

test('greedySchedule & validateSchedule place daily 30-min habits on every matching day alongside one-off videos', () => {
  const pursuits = [
    { id: 'v1', status: 'active', ...normalizePursuit({ kind: 'video', title: 'YT video', effortHours: 2, deadline: '2026-12-18', minSession: 1, maxSession: 2 }) },
    { id: 'r1', status: 'active', ...normalizePursuit({ kind: 'book', title: '每日阅读', scheduleType: 'recurring', recurrence: { cadence: 'daily', sessionMinutes: 30 } }) },
    { id: 'r2', status: 'active', ...normalizePursuit({ kind: 'practice', title: '每日百词斩', scheduleType: 'recurring', recurrence: { cadence: 'daily', sessionMinutes: 15 } }) },
  ];
  const input = buildScheduleInput({ today: TODAY, nowHour: 18, pursuits, items: [], template: WEEK_TPL });
  const out = greedySchedule(input);
  assert.deepEqual(out.unscheduled, []);
  assert.deepEqual(validateSchedule(input, out), []);
  assert.deepEqual(out.blocks.filter((b) => b.pursuitId === 'r1').map((b) => b.date), HORIZON);
  assert.deepEqual(out.blocks.filter((b) => b.pursuitId === 'r2').map((b) => b.date), HORIZON);
  assert.ok(out.blocks.filter((b) => b.pursuitId === 'r1').every((b) => b.durationMin === 30));
  assert.ok(out.blocks.filter((b) => b.pursuitId === 'r2').every((b) => b.durationMin === 15));
  const items = proposalToItems(out, pursuits, '2026-12-16T10:00:00Z', () => 'id', 'pl1');
  assert.ok(items.some((i) => i.pursuitId === 'r1' && i.durationMin === 30 && i.hours === 0.5));
});

test('validator catches an LLM that places a daily habit on only one day (Snow bug)', () => {
  const input = {
    start: '2026-12-17', days: 3,
    availability: { weekday: [['19:00', '22:00']], weekend: [['09:00', '12:00']] },
    dailyCapHours: 3, busy: [],
    pursuits: [{ id: 'r1', title: '每日阅读', scheduleType: 'recurring', cadence: 'daily', sessionMinutes: 30, requiredDates: ['2026-12-17', '2026-12-18', '2026-12-19'] }],
  };
  const bad = { blocks: [{ pursuitId: 'r1', date: '2026-12-17', start: '19:00', minutes: 30 }], unscheduled: [] };
  const vs = validateSchedule(input, bad);
  assert.ok(vs.some((v) => v.code === 'recurring_missing' || v.code === 'effort_unaccounted' || v.code === 'gave_up'));
});
