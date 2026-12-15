// Roadmap loads (pure, T7): effort per milestone and per month, and the free hours a month can hold.
import { daysInMonth, addDays } from './dates.js';
import { dayCapacity } from './roadmap-weeks.js';

// A milestone with pursuits is the sum of their effort; without (later months, D8) it keeps its own estimate.
export const milestoneEffort = (tree, m) => {
  const own = tree.pursuits.filter((p) => p.milestoneKey === m.key);
  return own.length ? own.reduce((a, p) => a + p.effortHours, 0) : m.effortHours;
};

// Free hours a month can hold from today on: per day the smaller of free time and the daily cap.
export const monthCapacity = (ctx, month) => Array.from({ length: daysInMonth(`${month}-01`) }, (_, i) => addDays(`${month}-01`, i))
  .reduce((a, d) => a + dayCapacity(ctx, d), 0);
// Hours other accepted goals already hold in a month are not free for this roadmap (T7 grade S4).
const monthFree = (ctx, month) => Math.max(0, monthCapacity(ctx, month) - (ctx.committed?.months?.[month] ?? 0));

export const monthLoads = (tree, ctx) => [...new Set(tree.milestones.map((m) => m.month))].sort()
  .map((month) => ({ month, hours: tree.milestones.filter((m) => m.month === month).reduce((a, m) => a + milestoneEffort(tree, m), 0), free: monthFree(ctx, month) }));

// Hours accepted goals still hold (T7 grade S4): open milestones by month and week targets of active pursuits by week,
// for outcome goals not done. A new roadmap checks against what is left.
const add = (acc, key, h) => ({ ...acc, [key]: (acc[key] ?? 0) + (Number(h) || 0) });
export const committedOf = ({ goals = [], milestones = [], pursuits = [], weekTargets = [] }) => {
  const live = new Set(goals.filter((g) => g.kind === 'outcome' && !g.done).map((g) => g.id));
  const active = new Set(pursuits.filter((p) => live.has(p.goalId) && p.status === 'active').map((p) => p.id));
  return {
    months: milestones.filter((m) => live.has(m.goalId) && m.status !== 'done').reduce((a, m) => add(a, m.month, m.effortHours), {}),
    weeks: weekTargets.filter((t) => active.has(t.pursuitId)).reduce((a, t) => add(a, t.weekKey, t.hours), {}),
  };
};
