// Goal progress and pace (T7, SPEC §6 Tracking): done vs expected from week targets; on track / behind N h / at risk.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { goalProgress, paceLabel } from '../../js/lib/progress.js';
import { CTX } from './roadmap.fixtures.mjs';

const GOAL = { id: 'g1', title: 'LLM evals', startDate: '2026-12-07', targetDate: '2027-02-28', weeklyBudgetHours: 10 };
const MILESTONES = [{ id: 'm1', goalId: 'g1', month: '2026-12', effortHours: 20 }, { id: 'm2', goalId: 'g1', month: '2027-01', effortHours: 30 }];
const PURSUITS = [{ id: 'p1', goalId: 'g1', milestoneId: 'm1', effortHours: 20 }];
const TARGETS = [{ weekKey: '2026-W50', pursuitId: 'p1', hours: 4 }, { weekKey: '2026-W51', pursuitId: 'p1', hours: 7 }, { weekKey: '2026-W52', pursuitId: 'p1', hours: 9 }];
const done = (hours, date = '2026-12-10') => ({ id: `i${hours}${date}`, pursuitId: 'p1', date, slot: 19, hours, status: 'done' });
const data = (items) => ({ milestones: MILESTONES, pursuits: PURSUITS, weekTargets: TARGETS, items });

test('expected = targets of past weeks + this week pro rata by days before today (Wed = 2/7); 2h short is "behind 2h"', () => {
  const p = goalProgress(GOAL, data([done(3), done(1, '2026-12-15')]), CTX);
  assert.deepEqual([p.done, p.expected, p.planned, p.status, p.behind], [4, 6, 50, 'behind', 2]);
  assert.equal(paceLabel(p), 'behind 2h');
});

test('at least 90% of expected is on track; open or unlinked items do not count as done', () => {
  const p = goalProgress(GOAL, data([done(3), done(4, '2026-12-15'), { ...done(5), status: 'open' }, { ...done(6), pursuitId: 'other' }]), CTX);
  assert.deepEqual([p.done, p.status], [7, 'on_track']);
  assert.equal(paceLabel(p), 'on track');
});

test('more effort left than budget × weeks before the target is at risk, whatever the pace', () => {
  const tight = { ...GOAL, targetDate: '2027-01-06', weeklyBudgetHours: 5 };
  const p = goalProgress(tight, data([done(3), done(4, '2026-12-15')]), CTX);
  assert.equal(p.status, 'at_risk');
  assert.match(paceLabel(p), /^at risk: 43h left, about 15h of time/);
});

test('burn-up: cumulative planned effort by month end, and cumulative done hours up to this month', async () => {
  const { burnup } = await import('../../js/lib/progress.js');
  const series = burnup(GOAL, data([done(3), done(2, '2026-12-15')]), CTX);
  assert.deepEqual(series, [{ month: '2026-12', planned: 20, done: 5 }, { month: '2027-01', planned: 50, done: null }, { month: '2027-02', planned: 50, done: null }]);
});

test('a goal that starts today expects nothing yet: on track on day one (J12 grade-prep)', () => {
  const fresh = { ...GOAL, startDate: '2026-12-16' };
  const p = goalProgress(fresh, { ...data([]), weekTargets: [{ weekKey: '2026-W51', pursuitId: 'p1', hours: 5 }] }, CTX);
  assert.deepEqual([p.expected, p.status], [0, 'on_track']);
  const later = goalProgress(fresh, { ...data([]), weekTargets: [{ weekKey: '2026-W51', pursuitId: 'p1', hours: 5 }] }, { ...CTX, today: '2026-12-18' });
  assert.equal(later.expected, 2, '2 of the 5 days from Wed to Sun have passed');
});

test('T7 grade S7: a milestone rolls up the done hours of its pursuits\' blocks and its doneWhen box', async () => {
  const { milestoneProgress } = await import('../../js/lib/progress.js');
  const data = { pursuits: [{ id: 'pa', milestoneId: 'ms1' }, { id: 'pb', milestoneId: 'ms2' }],
    items: [{ pursuitId: 'pa', status: 'done', hours: 2 }, { pursuitId: 'pa', status: 'open', hours: 1 }, { pursuitId: 'pb', status: 'done', hours: 5 }] };
  assert.deepEqual(milestoneProgress({ id: 'ms1', effortHours: 8, status: 'open' }, data), { done: 2, effort: 8, checked: false });
  assert.deepEqual(milestoneProgress({ id: 'ms2', effortHours: 4, status: 'done' }, data), { done: 5, effort: 4, checked: true });
});

test('T7 grade S4: hours accepted goals still hold, by month and by week; done or finished goals hold none', async () => {
  const { committedOf } = await import('../../js/lib/roadmap-load.js');
  const data = { goals: [{ id: 'a', kind: 'outcome', done: false }, { id: 'b', kind: 'outcome', done: true }, { id: 'c', title: 'period goal' }],
    milestones: [{ id: 'm1', goalId: 'a', month: '2026-12', effortHours: 10, status: 'open' }, { id: 'm2', goalId: 'a', month: '2027-01', effortHours: 6, status: 'done' },
      { id: 'm3', goalId: 'b', month: '2026-12', effortHours: 9, status: 'open' }],
    pursuits: [{ id: 'p1', goalId: 'a', status: 'active' }, { id: 'p2', goalId: 'a', status: 'done' }, { id: 'p3', goalId: 'b', status: 'active' }],
    weekTargets: [{ pursuitId: 'p1', weekKey: '2026-W52', hours: 3 }, { pursuitId: 'p1', weekKey: '2026-W52', hours: 1 }, { pursuitId: 'p2', weekKey: '2026-W52', hours: 5 }, { pursuitId: 'p3', weekKey: '2026-W52', hours: 7 }] };
  assert.deepEqual(committedOf(data), { months: { '2026-12': 10 }, weeks: { '2026-W52': 4 } });
});
