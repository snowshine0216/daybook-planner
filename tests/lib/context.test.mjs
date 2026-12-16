// Coach context (T12): what the model sees. Goal pace with real hours, pursuits, tasks 7 days back to 7 ahead plus inbox
// and overdue; note text only with the D4 opt-in (default off).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildCoachContext } from '../../js/lib/context.js';

const TODAY = '2026-12-16';
const PACE = { today: TODAY, nowHour: 10, availability: { byDay: {} }, overrides: {}, dailyCapHours: 3, committed: {} };
const it = (id, date, extra = {}) => ({ id, title: `t ${id}`, date, slot: date ? 9 : null, hours: 2, category: 'growth', status: 'open', defers: [], notes: 'private task note', ...extra });
const data = {
  goals: [{ id: 'g1', kind: 'outcome', title: 'Thesis', startDate: '2026-12-01', targetDate: '2027-03-31', weeklyBudgetHours: 6 }, { id: 'w', period: 'week', title: 'old' }],
  milestones: [{ id: 'm1', goalId: 'g1', month: '2026-12', title: 'Ch 1', effortHours: 20 }],
  pursuits: [{ id: 'p1', goalId: 'g1', milestoneId: 'm1', title: 'Write chapter 1', kind: 'project', effortHours: 20, deadline: '2026-12-31', status: 'active' }],
  weekTargets: [{ weekKey: '2026-W50', pursuitId: 'p1', hours: 6 }, { weekKey: '2026-W51', pursuitId: 'p1', hours: 6 }],
  items: [
    it('d1', '2026-12-09', { status: 'done', pursuitId: 'p1' }), it('d2', '2026-12-14', { status: 'done', pursuitId: 'p1' }),
    it('next', '2026-12-18', { pursuitId: 'p1' }), it('far', '2027-01-20'), it('ancient', '2026-11-01', { status: 'done' }),
    it('late', '2026-11-30'), it('inbox', null),
    it('moved', '2026-12-17', { defers: [{ reason: 'Low energy', fromDate: '2026-12-16', toDate: '2026-12-17' }] }),
  ],
  notes: [{ id: 'n1', date: TODAY, kind: 'learning', text: 'SECRET learning text', link: { type: 'goal', id: 'g1' }, tags: [] }],
};

test('goal pace carries the real hours from progress (done, expected, effort) and the pace label; one meaning per hour name', () => {
  const c = buildCoachContext(data, PACE);
  assert.equal(c.today, TODAY);
  assert.equal(c.goals.length, 1, 'only outcome goals');
  const g = c.goals[0];
  assert.deepEqual([g.id, g.title, g.doneHours, g.effortHours, g.remainingHours], ['g1', 'Thesis', 4, 20, 16]);
  assert.ok(!JSON.stringify(c).includes('plannedHours'), 'T12 grade S1: no field called planned with two meanings');
  assert.equal(typeof g.expectedHours, 'number');
  assert.match(g.pace, /on track|behind \d+h|at risk/);
  assert.deepEqual(c.pursuits.map((p) => [p.id, p.effortHours, p.doneHours, p.scheduledHours, p.remainingHours, p.deadline]), [['p1', 20, 4, 2, 16, '2026-12-31']]);
});

test('tasks: 7 days back to 7 ahead, the inbox and overdue open ones; no task notes; last defer reason kept', () => {
  const c = buildCoachContext(data, PACE);
  const ids = c.tasks.map((t) => t.id);
  assert.deepEqual(ids.toSorted(), ['d1', 'd2', 'inbox', 'late', 'moved', 'next'].toSorted());
  assert.ok(!JSON.stringify(c).includes('private task note'));
  assert.equal(c.tasks.find((t) => t.id === 'moved').lastDeferReason, 'Low energy');
  assert.equal(c.tasks.find((t) => t.id === 'late').overdue, true);
  const pinnedCtx = buildCoachContext({ ...data, items: [it('pin', TODAY, { pinned: true })] }, PACE);
  assert.equal(pinnedCtx.tasks[0].pinned, true, 'T12 grade D2: the model is told which tasks are pinned');
});

test('D4: note text is left out by default and included only with the opt-in', () => {
  const off = buildCoachContext(data, PACE);
  assert.equal(off.notesShared, false);
  assert.equal(off.notes, undefined);
  assert.ok(!JSON.stringify(off).includes('SECRET'));
  const on = buildCoachContext(data, PACE, { notesOptIn: true });
  assert.equal(on.notesShared, true);
  assert.deepEqual(on.notes.map((n) => [n.kind, n.text, n.link]), [['learning', 'SECRET learning text', 'goal:g1']]);
});

test('the context is capped so a big planner still fits', () => {
  const many = { ...data, items: Array.from({ length: 400 }, (_, i) => it(`x${i}`, TODAY)) };
  assert.ok(buildCoachContext(many, PACE).tasks.length <= 150);
});
