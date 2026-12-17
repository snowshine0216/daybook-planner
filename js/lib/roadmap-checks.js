// Roadmap checks list for the UI (pure, T7): one row per kind of rule, green text that states what was proven.
import { monthLoads } from './roadmap-load.js';
import { horizonEnd } from './roadmap-weeks.js';

const busiest = (tree, ctx) => monthLoads(tree, ctx).filter((l) => l.free > 0)
  .reduce((b, l) => (!b || l.hours / l.free > b.hours / b.free ? l : b), null);

const capacityText = (tree, ctx) => {
  const b = busiest(tree, ctx);
  return b ? `Fits your free time (busiest month: ${b.month}, ${b.hours}h of ${b.free}h free)` : 'Fits your free time';
};

const GROUPS = [
  ['shape', ['shape'], () => 'The breakdown is complete: goals, months and pursuits all link up'],
  ['dates', ['goal_dates', 'month_outside', 'pursuit_late'], () => 'Every month and pursuit is inside its goal’s dates'],
  ['budget', ['goal_over_budget', 'month_over_budget'], () => 'Every goal and month fits its weekly budget'],
  ['capacity', ['month_over_capacity', 'week_over_capacity'], capacityText],
  ['order', ['pursuit_after'], () => 'Prerequisites come first'],
  ['targets', ['target_short'], (tree, ctx) => `Weekly targets cover every pursuit due by ${horizonEnd(ctx.today)}`],
];

// While a row is incomplete the rules did not run: say so instead of a ✓ (T7 grade S2). ok: true | false | null (not run).
const NOT_RUN = 'Not checked yet: complete the red rows first';
export const roadmapChecks = (tree, ctx, violations) => GROUPS.map(([id, codes, okText]) => {
  const hits = violations.filter((x) => codes.includes(x.code));
  if (id !== 'shape' && violations.some((x) => x.code === 'shape')) return { id, ok: null, text: NOT_RUN };
  return { id, ok: hits.length === 0, text: hits.length ? hits.map((x) => x.message.replace(/\.$/, '')).join('; ') : okText(tree, ctx) };
});
