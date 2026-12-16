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

export const overviewKpis = ({ items, notes, weekTargets }, today) => {
  const week = periodRange('week', today);
  const inWeek = items.filter((i) => inRange(i.date, week));
  const goalDone = inWeek.filter((i) => i.pursuitId && i.status === 'done');
  return {
    week: { done: inWeek.filter((i) => i.status === 'done').length, total: inWeek.length },
    goalHours: { done: hoursOf(goalDone), target: hoursOf(weekTargets.filter((t) => t.weekKey === weekKeyOf(today))) },
    open: { overdue: items.filter((i) => isOverdue(i, today)).length, inbox: items.filter((i) => !i.date && i.status === 'open').length },
    notes: { total: notes.length, ...Object.fromEntries(KINDS.map((k) => [k, notes.filter((n) => kindOf(n) === k).length])) },
  };
};

export const goalRows = (data, ctx) => outcomeGoals(data.goals).map((goal) => ({
  goal,
  progress: goalProgress(goal, data, ctx),
  pursuits: data.pursuits.filter((p) => p.goalId === goal.id).map((pursuit) => ({ pursuit, progress: pursuitProgress(pursuit, data.items) })),
}));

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
const goalTest = (goal, goalOf) => (!goal ? () => true : goal === 'none' ? (i) => !goalOf(i) : (i) => goalOf(i)?.id === goal);
const byWhen = (a, b) => (!a.date || !b.date ? Number(!a.date) - Number(!b.date) : a.date.localeCompare(b.date))
  || (a.slot ?? 99) - (b.slot ?? 99) || String(a.createdAt).localeCompare(String(b.createdAt));

export const filterTasks = (items, { status = 'open', goal = '', when = '', query = '' } = {}, data, today) => {
  const q = String(query).trim().toLowerCase();
  const tests = [STATUS[status] ?? STATUS.open, whenTest(when, today), goalTest(goal, taskGoal(data)), (i) => !q || String(i.title).toLowerCase().includes(q)];
  return items.filter((i) => tests.every((t) => t(i))).toSorted(byWhen);
};

export const filterTimeline = (notes, { goal = '', query = '' } = {}, data) => {
  const link = !goal ? '' : goal === 'none' ? 'none' : `goal:${goal}`;
  return filterNotebook(notes, { link, query }, data).toSorted(newestFirst);
};

export const goalOptions = (goals) => [['', 'All goals'], ['none', 'No goal'], ...outcomeGoals(goals).map((g) => [g.id, g.title])];
