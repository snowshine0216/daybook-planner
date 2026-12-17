// Editing the breakdown tree (pure, T7, D10). Every edited or added row is pinned: regenerate keeps it.
// After any edit, recompute() re-plans the week targets around pinned ones; validateRoadmap re-runs in the view.
import { planWeekTargets } from './roadmap-weeks.js';
import { addMonths, daysInMonth } from './dates.js';

// Whole, non-negative hours: what the tree shows is what accept stores (T7 grade N7).
const NUMBERS = ['effortHours', 'weeklyBudgetHours', 'minSession', 'maxSession', 'hours'];
const hours = (val) => Math.max(0, Math.round(Number(val) || 0));
const coerce = (patch) => Object.fromEntries(Object.entries(patch).map(([k, val]) => [k, NUMBERS.includes(k) ? hours(val) : val]));

const byMonth = (a, b) => a.goalKey.localeCompare(b.goalKey) || a.month.localeCompare(b.month);
export const recompute = (tree, ctx) => ({ ...tree, milestones: [...tree.milestones].sort(byMonth), weekTargets: planWeekTargets(tree, ctx) });

export const editRow = (tree, kind, key, patch) => ({ ...tree, [kind]: tree[kind].map((r) => (r.key === key ? { ...r, ...coerce(patch), pinned: true } : r)) });

const freshKey = (tree, prefix) => {
  const used = new Set([...tree.goals, ...tree.milestones, ...tree.pursuits].map((r) => r.key));
  const n = Array.from({ length: used.size + 1 }, (_, i) => i + 1).find((i) => !used.has(`${prefix}${i}`));
  return `${prefix}${n}`;
};

export const addMilestone = (tree, goalKey, month) => ({ ...tree,
  milestones: [...tree.milestones, { key: freshKey(tree, `${goalKey}-m`), goalKey, month, title: 'New milestone', doneWhen: '', effortHours: 0, pinned: true }] });

// The first month inside the goal (from this month on) with no milestone yet; all taken → the month after the last.
const monthsOf = (from, to) => (from > to ? [] : [from, ...monthsOf(addMonths(`${from}-01`, 1).slice(0, 7), to)]);
export const freeMonth = (tree, goalKey, today) => {
  const g = tree.goals.find((x) => x.key === goalKey);
  const used = tree.milestones.filter((m) => m.goalKey === goalKey).map((m) => m.month).sort();
  const start = [g.startDate.slice(0, 7), today.slice(0, 7)].sort().at(-1);
  const open = monthsOf(start, g.targetDate.slice(0, 7)).find((x) => !used.includes(x));
  return open ?? (used.length ? addMonths(`${used.at(-1)}-01`, 1).slice(0, 7) : start);
};

// A new pursuit is due at its month's end (or the goal's target if earlier), never before today. The first pursuit of a
// month takes the month's own estimate, since a month with pursuits is their sum (T7 re-grade NEW-4: no quiet scope cut).
export const addPursuit = (tree, milestoneKey, today) => {
  const m = tree.milestones.find((x) => x.key === milestoneKey);
  const effortHours = tree.pursuits.some((x) => x.milestoneKey === milestoneKey) ? 1 : Math.max(1, m.effortHours || 0);
  const g = tree.goals.find((x) => x.key === m.goalKey);
  const end = [`${m.month}-${String(daysInMonth(`${m.month}-01`)).padStart(2, '0')}`, g.targetDate].sort()[0];
  const p = { key: freshKey(tree, 'p'), milestoneKey, kind: 'other', title: 'New pursuit', effortHours, deadline: end < today ? today : end, minSession: 1, maxSession: 2, resources: [], pinned: true };
  return { ...tree, pursuits: [...tree.pursuits, p] };
};

export const addGoal = (tree, today) => ({ ...tree,
  goals: [...tree.goals, { key: freshKey(tree, 'g'), title: 'New goal', why: '', metric: '', startDate: today, targetDate: addMonths(today, 3), weeklyBudgetHours: 3, pinned: true }] });

const dropPursuits = (tree, keys) => ({ ...tree,
  pursuits: tree.pursuits.filter((p) => !keys.includes(p.key)).map((p) => (keys.includes(p.after) ? (({ after, ...rest }) => rest)(p) : p)),
  weekTargets: (tree.weekTargets ?? []).filter((t) => !keys.includes(t.pursuitKey)) });

// Removing a goal or milestone takes everything under it.
export const removeRow = (tree, kind, key) => {
  if (kind === 'pursuits') return dropPursuits(tree, [key]);
  const ms = kind === 'goals' ? tree.milestones.filter((m) => m.goalKey === key).map((m) => m.key) : [key];
  const cut = dropPursuits(tree, tree.pursuits.filter((p) => ms.includes(p.milestoneKey)).map((p) => p.key));
  return { ...cut, milestones: cut.milestones.filter((m) => !ms.includes(m.key)), goals: kind === 'goals' ? cut.goals.filter((g) => g.key !== key) : cut.goals };
};

export const setWeekTarget = (tree, pursuitKey, weekKey, value) => ({ ...tree,
  weekTargets: [...(tree.weekTargets ?? []).filter((t) => !(t.pursuitKey === pursuitKey && t.weekKey === weekKey)), { weekKey, pursuitKey, hours: hours(value), pinned: true }] });
