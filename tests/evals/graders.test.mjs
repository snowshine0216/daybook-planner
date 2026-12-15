// Eval graders (T10) on known-good and known-bad answers before any LLM run (validators first).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gradeSchedule } from '../../evals/graders/schedule.mjs';
import { gradeIntake } from '../../evals/graders/intake.mjs';
import { gradeBreakdown } from '../../evals/graders/breakdown.mjs';
import { greedySchedule } from '../../js/lib/greedy.js';

const load = (suite, id) => JSON.parse(readFileSync(new URL(`../../evals/cases/${suite}/${id}.json`, import.meta.url), 'utf8'));

test('schedule: the rule-based plan passes; an overlap, a block outside free time or giving up on hours that fit fails', () => {
  const c = load('schedule', 's10-busy-evenings');
  const good = greedySchedule(c.input);
  assert.deepEqual(gradeSchedule(c, good).pass, true);
  assert.ok(gradeSchedule(c, { ...good, blocks: [...good.blocks, { pursuitId: 'p1', date: '2026-12-16', slot: 19, hours: 1 }] }).codes.includes('overlap'));
  assert.equal(gradeSchedule(c, { blocks: [{ pursuitId: 'p1', date: '2026-12-16', slot: 3, hours: 1 }], unscheduled: [{ pursuitId: 'p1', hours: 4, reason: 'busy' }] }).pass, false);
  assert.equal(gradeSchedule(c, { blocks: [], unscheduled: [{ pursuitId: 'p1', hours: 5, reason: 'no time' }] }).pass, false, 'gave up on hours that fit');
  assert.deepEqual(gradeSchedule(c, 'not json'), { pass: false, codes: ['shape'], json: false });
});

test('schedule: an infeasible week passes only when the shortfall is reported exactly', () => {
  const c = load('schedule', 's07-infeasible-total');
  assert.equal(c.expect.feasible, false);
  const honest = greedySchedule(c.input);
  assert.equal(gradeSchedule(c, honest).pass, true);
  assert.equal(gradeSchedule(c, { ...honest, unscheduled: [] }).pass, false, 'hiding the 9h shortfall');
});

const INTAKE_GOOD = { pursuits: [
  { kind: 'video', title: 'Watch the GPT video', effortHours: 2, deadline: '2026-12-25', minSession: 1, maxSession: 2, resources: ['https://www.youtube.com/watch?v=kCc8FmEb1nY'], prerequisites: [] },
  { kind: 'book', title: 'Read DDIA chapter 1', effortHours: 3, deadline: '2026-12-25', minSession: 1, maxSession: 2, resources: ['https://dataintensive.net/'], prerequisites: [] }] };
const withFirst = (patch) => ({ pursuits: [{ ...INTAKE_GOOD.pursuits[0], ...patch }, INTAKE_GOOD.pursuits[1]] });

test('intake: kinds, effort ±25 %, deadlines and verbatim links pass; an invented link, a wrong date or an extra pursuit fails', () => {
  const c = load('intake', 'i03-links');
  assert.equal(gradeIntake(c, INTAKE_GOOD).pass, true);
  assert.equal(gradeIntake(c, withFirst({ effortHours: 2.4 })).pass, true, 'within 25 %');
  assert.equal(gradeIntake(c, withFirst({ effortHours: 4 })).pass, false);
  assert.equal(gradeIntake(c, withFirst({ deadline: '2026-12-23' })).pass, false);
  assert.equal(gradeIntake(c, withFirst({ resources: ['https://www.youtube.com/watch?v=kCc8FmEb1nY', 'https://made.up/x'] })).pass, false);
  assert.equal(gradeIntake(c, { pursuits: [...INTAKE_GOOD.pursuits, { kind: 'other', title: 'Extra', effortHours: 1 }] }).pass, false);
  assert.equal(gradeIntake(c, { nope: 1 }).json, false);
});

const P = (key, milestoneKey, title, effortHours, deadline) => ({ key, milestoneKey, kind: 'skill', title, effortHours, deadline, minSession: 1, maxSession: 2, resources: [] });
const SQL = { goals: [{ key: 'g1', title: 'Learn SQL', startDate: '2026-12-16', targetDate: '2027-01-31', weeklyBudgetHours: 4 }],
  milestones: [{ key: 'm1', goalKey: 'g1', month: '2026-12', title: 'Basics and joins', effortHours: 6 }, { key: 'm2', goalKey: 'g1', month: '2027-01', title: 'Window functions', effortHours: 10 }],
  pursuits: [P('p1', 'm1', 'SQL basics + joins', 6, '2026-12-31'), P('p2', 'm2', 'Window functions practice', 10, '2027-01-31')] };

test('breakdown: asks kept, months in range, every line mapped and every check green passes; a moved target or a dropped line fails', () => {
  const c = load('breakdown', 'b01-one-goal');
  assert.equal(gradeBreakdown(c, SQL).pass, true, JSON.stringify(gradeBreakdown(c, SQL).checks.filter(([, ok]) => !ok)));
  assert.equal(gradeBreakdown(c, { ...SQL, goals: [{ ...SQL.goals[0], targetDate: '2027-02-28' }] }).pass, false);
  const dropped = { ...SQL, milestones: [SQL.milestones[0]], pursuits: [SQL.pursuits[0]] };
  assert.ok(gradeBreakdown(c, dropped).checks.some(([name, ok]) => /window/.test(name) && !ok));
});

const THESIS = (effort) => ({ goals: [{ key: 'g1', title: 'Thesis', startDate: '2026-12-16', targetDate: '2026-12-31', weeklyBudgetHours: 4 }],
  milestones: [{ key: 'm1', goalKey: 'g1', month: '2026-12', title: 'Write all 5 chapters', effortHours: effort }], pursuits: [P('p1', 'm1', 'Write chapters', effort, '2026-12-31')] });

test('breakdown: an overloaded roadmap passes only when it is kept as written, so the shortfall shows', () => {
  const c = load('breakdown', 'b04-overloaded');
  assert.equal(gradeBreakdown(c, THESIS(60)).pass, true);
  const hidden = gradeBreakdown(c, THESIS(9));
  assert.equal(hidden.pass, false);
  assert.ok(hidden.checks.some(([name, ok]) => /shortfall reported/.test(name) && !ok));
});

test('intake gold may list several accepted readings (kind family, deadline), and the check names them', () => {
  const c = { ...load('intake', 'i03-links'), expect: load('intake', 'i03-links').expect.map((e) => ({ ...e, deadline: ['2026-12-24', '2026-12-25'], kind: [e.kind, 'other'] })) };
  assert.equal(gradeIntake(c, INTAKE_GOOD).pass, true);
  const on24 = { pursuits: INTAKE_GOOD.pursuits.map((p) => ({ ...p, deadline: '2026-12-24', kind: 'other' })) };
  assert.equal(gradeIntake(c, on24).pass, true);
  const g = gradeIntake(c, withFirst({ deadline: '2026-12-23' }));
  assert.ok(g.checks.some(([name, ok]) => name === 'watch: deadline 2026-12-24 or 2026-12-25' && !ok));
});

// T10 grade S1: the locked gold is read, so the grade does not rest on the app's run-time rule-based plan alone.
test('schedule: never more hours left unscheduled than the locked gold shortfall (gave_up_gold)', () => {
  const c = load('schedule', 's07-infeasible-total');
  const honest = greedySchedule(c.input);
  assert.equal(gradeSchedule(c, honest).pass, true);
  const tighter = { ...c, expect: { feasible: true, greedyShortHours: 0 } };
  assert.ok(gradeSchedule(tighter, honest).codes.includes('gave_up_gold'), 'the gold says everything fits, so a shortfall fails');
});
