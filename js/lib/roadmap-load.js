// Roadmap loads (pure, T7): effort per milestone and per month, and the free hours a month can hold.
import { daysInMonth, addDays } from './dates.js';
import { windowsFor } from './availability.js';

// A milestone with pursuits is the sum of their effort; without (later months, D8) it keeps its own estimate.
export const milestoneEffort = (tree, m) => {
  const own = tree.pursuits.filter((p) => p.milestoneKey === m.key);
  return own.length ? own.reduce((a, p) => a + p.effortHours, 0) : m.effortHours;
};

// Free hours a month can hold from today on: per day the smaller of free time and the daily cap.
export const monthCapacity = (ctx, month) => Array.from({ length: daysInMonth(`${month}-01`) }, (_, i) => addDays(`${month}-01`, i))
  .filter((d) => d >= ctx.today).reduce((a, d) => a + Math.min(windowsFor(ctx, d).reduce((s, [x, y]) => s + y - x, 0), ctx.dailyCapHours), 0);

export const monthLoads = (tree, ctx) => [...new Set(tree.milestones.map((m) => m.month))].sort()
  .map((month) => ({ month, hours: tree.milestones.filter((m) => m.month === month).reduce((a, m) => a + milestoneEffort(tree, m), 0), free: monthCapacity(ctx, month) }));
