import { test } from 'node:test';
import assert from 'node:assert/strict';
import { overviewKpis, goalRows, taskGoal, filterTasks, filterTimeline, goalOptions } from '../../js/lib/overview.js';

// 2026-12-16 is a Wednesday: this week is Mon 12-14 … Sun 12-20 (ISO 2026-W51).
const TODAY = '2026-12-16';
const CTX = { today: TODAY, nowHour: 10, availability: { byDay: {} }, overrides: {}, dailyCapHours: 3, committed: [] };
const item = (id, fields) => ({ id, title: `task ${id}`, date: null, slot: null, hours: 1, status: 'open', defers: [], createdAt: `2026-12-01T00:00:0${id.length}Z`, ...fields });
const data = {
  goals: [
    { id: 'g1', kind: 'outcome', title: 'Thesis', startDate: '2026-12-01', targetDate: '2027-03-31', weeklyBudgetHours: 6 },
    { id: 'g2', kind: 'outcome', title: 'Spanish A2', startDate: '2026-12-01', targetDate: '2027-06-30', weeklyBudgetHours: 3 },
    { id: 'wk', period: 'week', key: '2026-12-14', title: 'old week goal' },
  ],
  milestones: [],
  pursuits: [
    { id: 'p1', goalId: 'g1', milestoneId: null, title: 'Write chapter 1', effortHours: 12, status: 'active' },
    { id: 'p2', goalId: 'g2', milestoneId: null, title: 'Grammar drills', effortHours: 10, status: 'active' },
  ],
  weekTargets: [{ weekKey: '2026-W51', pursuitId: 'p1', hours: 4 }, { weekKey: '2026-W51', pursuitId: 'p2', hours: 2 }, { weekKey: '2026-W52', pursuitId: 'p1', hours: 9 }],
  items: [
    item('a', { title: 'Draft intro', date: '2026-12-14', slot: 9, hours: 2, status: 'done', pursuitId: 'p1' }),
    item('b', { title: 'Draft methods', date: '2026-12-17', slot: 9, hours: 2, pursuitId: 'p1' }),
    item('c', { title: 'Verb drill', date: '2026-12-15', slot: 20, hours: 1, status: 'done', pursuitId: 'p2' }),
    item('d', { title: 'Groceries', date: '2026-12-16', slot: 18, hours: 1 }),
    item('e', { title: 'Old report', date: '2026-12-10', slot: 10, hours: 1, defers: [{ reason: 'tired' }, { reason: 'busy' }] }),
    item('f', { title: 'Book dentist' }),
    item('g', { title: 'Spanish podcast', date: '2026-12-23', slot: 8, hours: 1, pursuitId: 'p2' }),
    item('h', { title: 'Last week done', date: '2026-12-09', slot: 8, hours: 3, status: 'done', pursuitId: 'p1' }),
  ],
  notes: [
    { id: 'n1', date: '2026-12-15', kind: 'learning', text: 'Outlines save rewrites', link: { type: 'goal', id: 'g1' }, createdAt: '2026-12-15T09:00:00Z' },
    { id: 'n2', date: '2026-12-16', kind: 'question', text: 'How long is a chapter?', link: { type: 'pursuit', id: 'p1' }, createdAt: '2026-12-16T09:00:00Z' },
    { id: 'n3', date: '2026-12-16', text: 'Library is quiet', link: null, createdAt: '2026-12-16T08:00:00Z' },
    { id: 'n4', date: '2026-12-12', kind: 'thought', text: 'Ser vs estar again', link: { type: 'item', id: 'c' }, createdAt: '2026-12-12T08:00:00Z' },
  ],
};
const ids = (list) => list.map((x) => x.id);

test('KPIs: tasks this week, goal hours this week against the week targets, overdue and inbox, notes by kind', () => {
  assert.deepEqual(overviewKpis(data, TODAY), {
    week: { done: 2, total: 4 },
    goalHours: { done: 3, target: 6 },
    open: { overdue: 1, inbox: 1 },
    notes: { total: 4, thought: 2, learning: 1, question: 1 },
  });
});

test('KPIs on an empty store are all zero', () => {
  const empty = { goals: [], milestones: [], pursuits: [], weekTargets: [], items: [], notes: [] };
  assert.deepEqual(overviewKpis(empty, TODAY), { week: { done: 0, total: 0 }, goalHours: { done: 0, target: 0 }, open: { overdue: 0, inbox: 0 }, notes: { total: 0, thought: 0, learning: 0, question: 0 } });
});

test('goal rows: one per outcome goal with its pace and its pursuits with done / effort / scheduled hours', () => {
  const rows = goalRows(data, CTX);
  assert.deepEqual(rows.map((r) => r.goal.id), ['g1', 'g2']);
  assert.equal(rows[0].progress.done, 5);
  assert.deepEqual(rows[0].pursuits.map((p) => [p.pursuit.id, p.progress.done, p.progress.planned, p.pursuit.effortHours]), [['p1', 5, 2, 12]]);
  assert.deepEqual(rows[1].pursuits.map((p) => [p.pursuit.id, p.progress.done, p.progress.planned]), [['p2', 1, 1]]);
});

test('taskGoal finds the goal through the pursuit, or null', () => {
  const goalOf = taskGoal(data);
  assert.equal(goalOf(data.items[0]).id, 'g1');
  assert.equal(goalOf(data.items[3]), null);
  assert.equal(goalOf({ pursuitId: 'missing' }), null);
});

test('task filters: open by default, dated first by date and hour, inbox last', () => {
  assert.deepEqual(ids(filterTasks(data.items, {}, data, TODAY)), ['e', 'd', 'b', 'g', 'f']);
  assert.deepEqual(ids(filterTasks(data.items, { status: 'done' }, data, TODAY)), ['h', 'a', 'c']);
  assert.equal(filterTasks(data.items, { status: 'all' }, data, TODAY).length, data.items.length);
});

test('task filters: goal, no goal, when (week / overdue / inbox / later) and search all combine', () => {
  const f = (filters) => ids(filterTasks(data.items, { status: 'all', ...filters }, data, TODAY));
  assert.deepEqual(f({ goal: 'g1' }), ['h', 'a', 'b']);
  assert.deepEqual(f({ goal: 'none' }), ['e', 'd', 'f']);
  assert.deepEqual(f({ when: 'week' }), ['a', 'c', 'd', 'b']);
  assert.deepEqual(f({ when: 'overdue' }), ['e']);
  assert.deepEqual(f({ when: 'inbox' }), ['f']);
  assert.deepEqual(f({ when: 'later' }), ['g']);
  assert.deepEqual(f({ query: 'DRAFT' }), ['a', 'b']);
  assert.deepEqual(f({ goal: 'g2', when: 'week' }), ['c']);
});

test('notes timeline: newest first; goal covers notes on its pursuits and their tasks; none = belongs to no goal; search on text', () => {
  assert.deepEqual(ids(filterTimeline(data.notes, {}, data)), ['n2', 'n3', 'n1', 'n4']);
  assert.deepEqual(ids(filterTimeline(data.notes, { goal: 'g1' }, data)), ['n2', 'n1']);
  assert.deepEqual(ids(filterTimeline(data.notes, { goal: 'g2' }, data)), ['n4']);
  assert.deepEqual(ids(filterTimeline(data.notes, { goal: 'none' }, data)), ['n3']);
  assert.deepEqual(ids(filterTimeline(data.notes, { query: 'chapter' }, data)), ['n2']);
});

test('goal options: any, no goal, then the outcome goals', () => {
  assert.deepEqual(goalOptions(data.goals), [['', 'All goals'], ['none', 'No goal'], ['g1', 'Thesis'], ['g2', 'Spanish A2']]);
});

test('filters never change their inputs', () => {
  const before = JSON.stringify(data);
  filterTasks(data.items, { status: 'all' }, data, TODAY);
  filterTimeline(data.notes, {}, data);
  goalRows(data, CTX);
  assert.equal(JSON.stringify(data), before);
});

// T13 grade M1 / M2: pursuits from the Plan flow have no goal; notes may link to a task or pursuit with no goal.
const loose = {
  ...data,
  pursuits: [...data.pursuits, { id: 'p9', goalId: null, milestoneId: null, title: 'Side project', effortHours: 6, status: 'active' }],
  items: [...data.items, item('z', { title: 'Side hour', date: '2026-12-15', slot: 14, hours: 2, status: 'done', pursuitId: 'p9' })],
  notes: [...data.notes,
    { id: 'n8', date: '2026-12-16', kind: 'thought', text: 'about groceries', link: { type: 'item', id: 'd' }, createdAt: '2026-12-16T10:00:00Z' },
    { id: 'n9', date: '2026-12-16', kind: 'thought', text: 'side idea', link: { type: 'pursuit', id: 'p9' }, createdAt: '2026-12-16T11:00:00Z' }],
};

test('goal hours count only tasks whose pursuit belongs to a goal (M1)', () => {
  assert.deepEqual(overviewKpis(loose, TODAY).goalHours, { done: 3, target: 6 });
  assert.deepEqual(overviewKpis(loose, TODAY).week, { done: 3, total: 5 });
});

test('"No goal" on notes means the note belongs to no goal, as for tasks (M2)', () => {
  assert.deepEqual(ids(filterTimeline(loose.notes, { goal: 'none' }, loose)), ['n9', 'n8', 'n3']);
  assert.deepEqual(ids(filterTimeline(loose.notes, { goal: 'g1' }, loose)), ['n2', 'n1']);
  assert.ok(ids(filterTasks(loose.items, { status: 'all', goal: 'none' }, loose, TODAY)).includes('d'));
});

test('pursuits with no goal get their own row group so their progress is visible too', () => {
  const rows = goalRows(loose, CTX);
  assert.deepEqual(rows.map((r) => r.goal?.id ?? null), ['g1', 'g2', null]);
  assert.deepEqual(rows.at(-1).pursuits.map((p) => [p.pursuit.id, p.progress.done]), [['p9', 2]]);
  assert.equal(goalRows(data, CTX).length, 2);
});

test('T13 re-grade n1: the goal-hours target leaves out week targets of goal-less pursuits, like the done hours', () => {
  const plan = { ...data, pursuits: [...data.pursuits, { id: 'p9', goalId: null, title: 'Side', effortHours: 6 }],
    weekTargets: [...data.weekTargets, { weekKey: '2026-W51', pursuitId: 'p9', hours: 3 }] };
  assert.deepEqual(overviewKpis(plan, TODAY).goalHours.target, 6);
});

test('T13 re-grade n2: a goal filter for a goal that no longer exists acts as All goals', () => {
  assert.equal(filterTasks(data.items, { status: 'all', goal: 'gone' }, data, TODAY).length, data.items.length);
  assert.equal(filterTimeline(data.notes, { goal: 'gone' }, data).length, data.notes.length);
});
