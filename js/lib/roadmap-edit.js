// Editing the breakdown tree (pure, T7, D10). Every edited or added row is pinned: regenerate keeps it.
// After any edit, recompute() re-plans the week targets around pinned ones; validateRoadmap re-runs in the view.
import { planWeekTargets } from './roadmap-weeks.js';

const NUMBERS = ['effortHours', 'weeklyBudgetHours', 'minSession', 'maxSession', 'hours'];
const coerce = (patch) => Object.fromEntries(Object.entries(patch).map(([k, val]) => [k, NUMBERS.includes(k) ? Number(val) : val]));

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

export const setWeekTarget = (tree, pursuitKey, weekKey, hours) => ({ ...tree,
  weekTargets: [...(tree.weekTargets ?? []).filter((t) => !(t.pursuitKey === pursuitKey && t.weekKey === weekKey)), { weekKey, pursuitKey, hours: Number(hours), pinned: true }] });

// Regenerate: the new answer, with every row the user pinned put back over it (same key) or added.
const keep = (fresh, old) => [...fresh.filter((r) => !old.some((o) => o.pinned && o.key === r.key)), ...old.filter((o) => o.pinned)];
export const mergePins = (fresh, old) => ({ ...fresh, goals: keep(fresh.goals, old.goals), milestones: keep(fresh.milestones, old.milestones),
  pursuits: keep(fresh.pursuits, old.pursuits), weekTargets: (old.weekTargets ?? []).filter((t) => t.pinned) });

export const pinnedRows = (tree) => ({ goals: tree.goals.filter((r) => r.pinned), milestones: tree.milestones.filter((r) => r.pinned), pursuits: tree.pursuits.filter((r) => r.pinned) });
