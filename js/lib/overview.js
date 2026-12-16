// Overview (T13, pure): one page over everything — KPIs, goal + pursuit progress, every task with filters, the notes timeline.
// Goal filter values: '' any · 'none' no goal · a goal id. A task's goal comes through its pursuit; a note's through filterNotebook.
import { periodRange, inRange } from './dates.js';
import { weekKeyOf } from './roadmap-weeks.js';
import { goalProgress } from './progress.js';
import { pursuitProgress } from './pursuits.js';
import { KINDS, kindOf, filterNotebook, newestFirst } from './notebook.js';

const hoursOf = (list) => list.reduce((a, i) => a + (Number(i.hours) || 0), 0);
const isOverdue = (i, today) => Boolean(i.date) && i.date < today && i.status === 'open';
const outcomeGoals = (goals) => goals.filter((g) => g.kind === 'outcome');

// Goal hours count only tasks whose pursuit belongs to a goal (T13 grade M1): Plan-flow pursuits may have none.
export const overviewKpis = (data, today) => {
  const { items, notes, weekTargets } = data;
  const week = periodRange('week', today);
  const inWeek = items.filter((i) => inRange(i.date, week));
  const goalOf = taskGoal(data);
  const goalDone = inWeek.filter((i) => i.status === 'done' && goalOf(i));
  return {
    week: { done: inWeek.filter((i) => i.status === 'done').length, total: inWeek.length },
    goalHours: { done: hoursOf(goalDone), target: hoursOf(weekTargets.filter((t) => t.weekKey === weekKeyOf(today) && goalOf({ pursuitId: t.pursuitId }))) },
    open: { overdue: items.filter((i) => isOverdue(i, today)).length, inbox: items.filter((i) => !i.date && i.status === 'open').length },
    notes: { total: notes.length, ...Object.fromEntries(KINDS.map((k) => [k, notes.filter((n) => kindOf(n) === k).length])) },
  };
};

const withProgress = (pursuits, items) => pursuits.map((pursuit) => ({ pursuit, progress: pursuitProgress(pursuit, items) }));
// One row per outcome goal, then a goal: null group for pursuits that belong to no goal (Plan flow), if any.
export const goalRows = (data, ctx) => {
  const goals = outcomeGoals(data.goals);
  const rows = goals.map((goal) => ({ goal, progress: goalProgress(goal, data, ctx), pursuits: withProgress(data.pursuits.filter((p) => p.goalId === goal.id), data.items) }));
  const loose = data.pursuits.filter((p) => !goals.some((g) => g.id === p.goalId));
  return loose.length ? [...rows, { goal: null, progress: null, pursuits: withProgress(loose, data.items) }] : rows;
};

export const taskGoal = ({ goals, pursuits }) => {
  const byPursuit = new Map(pursuits.map((p) => [p.id, goals.find((g) => g.id === p.goalId) ?? null]));
  return (i) => byPursuit.get(i.pursuitId) ?? null;
};

const STATUS = { open: (i) => i.status === 'open', done: (i) => i.status === 'done', all: () => true };
const whenTest = (when, today) => {
  const week = periodRange('week', today);
  if (when === 'week') return (i) => inRange(i.date, week);
  if (when === 'overdue') return (i) => isOverdue(i, today);
  if (when === 'inbox') return (i) => !i.date;
  if (when === 'later') return (i) => Boolean(i.date) && i.date > week.end;
  return () => true;
};
// A goal id that no longer exists (undo, plan REPLACE) acts as All goals, which is what its select then shows (T13 re-grade n2).
const known = (goal, goals) => (goal === 'none' || outcomeGoals(goals).some((g) => g.id === goal) ? goal : '');
const goalTest = (goal, goalOf) => (!goal ? () => true : goal === 'none' ? (i) => !goalOf(i) : (i) => goalOf(i)?.id === goal);
const byWhen = (a, b) => (!a.date || !b.date ? Number(!a.date) - Number(!b.date) : a.date.localeCompare(b.date))
  || (a.slot ?? 99) - (b.slot ?? 99) || String(a.createdAt).localeCompare(String(b.createdAt));

export const filterTasks = (items, { status = 'open', goal = '', when = '', query = '' } = {}, data, today) => {
  const q = String(query).trim().toLowerCase();
  const tests = [STATUS[status] ?? STATUS.open, whenTest(when, today), goalTest(known(goal, data.goals), taskGoal(data)), (i) => !q || String(i.title).toLowerCase().includes(q)];
  return items.filter((i) => tests.every((t) => t(i))).toSorted(byWhen);
};

// A note's goal: the goal it links to, or the goal of the pursuit or task it links to (T13 grade M2: 'none' = belongs to no goal).
const noteGoal = (data) => {
  const goalOf = taskGoal(data);
  const byType = { goal: (id) => data.goals.find((g) => g.id === id), pursuit: (id) => goalOf({ pursuitId: id }), item: (id) => goalOf(data.items.find((i) => i.id === id) ?? {}) };
  return (n) => byType[n.link?.type]?.(n.link.id) ?? null;
};

export const filterTimeline = (notes, { goal = '', query = '' } = {}, data) =>
  filterNotebook(notes, { query }, data).filter(goalTest(known(goal, data.goals), noteGoal(data))).toSorted(newestFirst);

export const goalOptions = (goals) => [['', 'All goals'], ['none', 'No goal'], ...outcomeGoals(goals).map((g) => [g.id, g.title])];
